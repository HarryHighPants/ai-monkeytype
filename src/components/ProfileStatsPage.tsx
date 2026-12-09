import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  Flame,
  Keyboard,
  Trash2,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { KeyLatencyStat, RunTelemetry } from '../types';
import { getSfbTip } from '../data/sfb';
import { getExpectedBigramMs } from '../data/bigramBaseline';
import { loadAllTimeBigrams, loadAllTimeWords } from '../storage/history';
import { QwertyHeatmap } from './QwertyHeatmap';

interface ProfileStatsPageProps {
  history: RunTelemetry[];
  onBack: () => void;
  onClear: () => void;
  onStartFingerFix: (combo: string) => void;
  onStartWeakWords: (words: string[]) => void;
}

export function ProfileStatsPage({
  history,
  onBack,
  onClear,
  onStartFingerFix,
  onStartWeakWords,
}: ProfileStatsPageProps) {
  const [wordTab, setWordTab] = useState<'weakest' | 'fastest'>('weakest');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const standard15 = history.filter((r) => r.mode === '15s-standard');
  const pb15 =
    standard15.length > 0 ? Math.max(...standard15.map((r) => r.wpm)) : 0;
  const last5 = standard15.slice(0, 5);
  const avgLast5 =
    last5.length > 0
      ? Math.round(last5.reduce((acc, r) => acc + r.wpm, 0) / last5.length)
      : 0;
  const avgAcc =
    history.length > 0
      ? (
          history.reduce((acc, r) => acc + r.accuracy, 0) / history.length
        ).toFixed(1)
      : '—';

  // Today's run count
  const todayStr = new Date().toDateString();
  const todayRuns = history.filter(
    (r) => new Date(r.timestamp).toDateString() === todayStr
  ).length;

  // Aggregate all-time per-key latency & errors
  const aggKeyMap = new Map<
    string,
    { weightedMs: number; count: number; errors: number }
  >();
  let ikiSum = 0;
  let ikiRuns = 0;
  for (const run of history) {
    if (run.avgIkiMs > 0) {
      ikiSum += run.avgIkiMs;
      ikiRuns += 1;
    }
    if (!run.keyLatencies) continue;
    for (const [ch, stat] of Object.entries(run.keyLatencies)) {
      const cur = aggKeyMap.get(ch) ?? { weightedMs: 0, count: 0, errors: 0 };
      cur.weightedMs += stat.avgMs * stat.count;
      cur.count += stat.count;
      cur.errors += stat.errors;
      aggKeyMap.set(ch, cur);
    }
  }
  const allTimeKeyLatencies: Record<string, KeyLatencyStat> = {};
  for (const [ch, v] of aggKeyMap.entries()) {
    allTimeKeyLatencies[ch] = {
      avgMs: v.count > 0 ? Math.round(v.weightedMs / v.count) : 0,
      count: v.count,
      errors: v.errors,
    };
  }
  const overallAvgIki = ikiRuns > 0 ? Math.round(ikiSum / ikiRuns) : 110;
  const hasHeatmapData = Object.keys(allTimeKeyLatencies).length > 0;

  // All-time bigram & word stores (combines full persistent store + fallback to run history)
  const storedBigrams = Object.values(loadAllTimeBigrams());
  const storedWords = Object.values(loadAllTimeWords());

  let topWeakBigrams: {
    bigram: string;
    avgMs: number;
    expectedMs: number;
    excessMs: number;
    hits: number;
  }[] = [];

  if (storedBigrams.length > 0) {
    topWeakBigrams = storedBigrams
      .filter((b) => b.avgExcessMs >= 15)
      .sort((a, b) => b.avgExcessMs - a.avgExcessMs)
      .slice(0, 10)
      .map((b) => ({
        bigram: b.bigram,
        avgMs: b.avgMs,
        expectedMs: b.avgExpectedMs,
        excessMs: b.avgExcessMs,
        hits: b.count,
      }));
  } else {
    const bigramTotals = new Map<
      string,
      { sumMs: number; sumExpected: number; sumExcess: number; count: number }
    >();
    for (const run of history.slice(0, 20)) {
      for (const bg of run.slowestBigrams.slice(0, 5)) {
        const expected =
          bg.expectedMs ?? getExpectedBigramMs(bg.bigram, run.avgIkiMs || overallAvgIki);
        const excess = bg.excessMs ?? bg.avgMs - expected;
        if (excess < 15) continue;
        const cur = bigramTotals.get(bg.bigram) ?? {
          sumMs: 0,
          sumExpected: 0,
          sumExcess: 0,
          count: 0,
        };
        cur.sumMs += bg.avgMs;
        cur.sumExpected += expected;
        cur.sumExcess += excess;
        cur.count += 1;
        bigramTotals.set(bg.bigram, cur);
      }
    }
    topWeakBigrams = Array.from(bigramTotals.entries())
      .sort((a, b) => {
        if (b[1].count !== a[1].count) return b[1].count - a[1].count;
        return b[1].sumExcess / b[1].count - a[1].sumExcess / a[1].count;
      })
      .slice(0, 8)
      .map(([bigram, v]) => ({
        bigram,
        avgMs: Math.round(v.sumMs / v.count),
        expectedMs: Math.round(v.sumExpected / v.count),
        excessMs: Math.round(v.sumExcess / v.count),
        hits: v.count,
      }));
  }

  const displayedWords =
    wordTab === 'weakest'
      ? [...storedWords].sort((a, b) => a.avgDelta - b.avgDelta).slice(0, 14)
      : [...storedWords].sort((a, b) => b.avgWpm - a.avgWpm).slice(0, 14);

  // Multi-day PB summary
  const dailyMap = new Map<
    string,
    { label: string; pb: number; runs: number }
  >();
  for (const r of history) {
    const d = new Date(r.timestamp);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const label = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const cur = dailyMap.get(key) ?? { label, pb: 0, runs: 0 };
    cur.runs += 1;
    if (r.mode === '15s-standard' && r.wpm > cur.pb) cur.pb = r.wpm;
    dailyMap.set(key, cur);
  }
  const dailySummary = Array.from(dailyMap.values()).slice(0, 10);

  // Chronological 15s WPM series (oldest -> newest, up to 30 runs)
  const trendPoints = [...standard15].slice(0, 30).reverse();

  return (
    <main className="profile-page">
      <div className="profile-topbar">
        <button className="icon-btn" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Back to Typing</span>
        </button>

        <div className="profile-heading">Profile Stats</div>

        {history.length > 0 ? (
          <button
            className="icon-btn"
            onClick={onClear}
            style={{ color: 'var(--error)' }}
            title="Clear all local history"
          >
            <Trash2 size={14} />
            <span>Clear Data</span>
          </button>
        ) : (
          <div style={{ width: 90 }} />
        )}
      </div>

      {/* Hero Stats */}
      <section className="profile-hero-grid">
        <div className="profile-stat-card">
          <div className="mini-stat-label">
            <Trophy size={12} style={{ marginRight: 5, verticalAlign: -1 }} />
            15s Personal Best
          </div>
          <div className="profile-stat-big" style={{ color: 'var(--main)' }}>
            {pb15 > 0 ? pb15 : '—'}
          </div>
          <div className="mini-stat-sub">english 200 standard</div>
        </div>

        <div className="profile-stat-card">
          <div className="mini-stat-label">Last 5 Avg (15s)</div>
          <div className="profile-stat-big">{avgLast5 > 0 ? avgLast5 : '—'}</div>
          <div className="mini-stat-sub">recent sprint pace</div>
        </div>

        <div className="profile-stat-card">
          <div className="mini-stat-label">Avg Accuracy</div>
          <div className="profile-stat-big">
            {avgAcc === '—' ? '—' : `${avgAcc}%`}
          </div>
          <div className="mini-stat-sub">avg iki {overallAvgIki}ms</div>
        </div>

        <div className="profile-stat-card">
          <div className="mini-stat-label">Total Sprints</div>
          <div className="profile-stat-big">{history.length}</div>
          <div className="mini-stat-sub">{todayRuns} today</div>
        </div>
      </section>

      {/* Full-Width All-Time Key Speed Heatmap */}
      <section className="card">
        <div className="card-title">
          <Keyboard size={15} color="var(--main)" />
          All-Time Key Speed Heatmap
          <span
            style={{
              marginLeft: 'auto',
              fontSize: 11,
              textTransform: 'none',
              color: 'var(--sub)',
            }}
          >
            green = fast · peach = mid · red = slow or missed · hover any key
          </span>
        </div>

        {hasHeatmapData ? (
          <div style={{ padding: '10px 0 6px' }}>
            <QwertyHeatmap
              keyLatencies={allTimeKeyLatencies}
              avgIkiMs={overallAvgIki}
            />
          </div>
        ) : (
          <div className="field-hint">
            Finish a run to start building your all-time keyboard heatmap.
          </div>
        )}
      </section>

      {/* 2-Column Analytics: WPM Trend + Weak Combos & Daily Log */}
      <section className="profile-two-col">
        <div className="card">
          <div className="card-title">
            <TrendingUp size={15} color="var(--main)" />
            15s WPM Progression
            {trendPoints.length > 0 && (
              <span
                style={{
                  marginLeft: 'auto',
                  fontSize: 11,
                  textTransform: 'none',
                  color: 'var(--sub)',
                }}
              >
                last {trendPoints.length} standard runs
              </span>
            )}
          </div>
          {trendPoints.length >= 2 ? (
            <FullTrendChart points={trendPoints} />
          ) : (
            <div className="field-hint">
              Complete at least 2 standard 15s runs to see your progression curve.
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div className="card-title">
              <Flame size={15} color="var(--text)" />
              Your Weak Combos (vs expected)
              <span
                style={{
                  marginLeft: 'auto',
                  fontSize: 11,
                  textTransform: 'none',
                  color: 'var(--sub)',
                }}
              >
                click any to train fingering
              </span>
            </div>
            {topWeakBigrams.length > 0 ? (
              <div className="chip-list">
                {topWeakBigrams.map((b) => {
                  const sfbTip = getSfbTip(b.bigram);
                  const compareText = `You: ${b.avgMs}ms vs ~${b.expectedMs}ms expected (+${b.excessMs}ms slower than peers at your speed)`;
                  return (
                    <button
                      key={b.bigram}
                      className="bigram-chip clickable"
                      onClick={() => onStartFingerFix(b.bigram)}
                      title={
                        sfbTip
                          ? `${compareText} · ${sfbTip} — Click to train`
                          : `${compareText} — Click to train`
                      }
                    >
                      <span className="pair">{b.bigram}</span>
                      <span className="ms">+{b.excessMs}ms</span>
                      {sfbTip && <span className="sfb-tag">SFB</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="field-hint">No slow combo data yet.</div>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              <Calendar size={15} color="var(--ai)" />
              Daily Progress
            </div>
            {dailySummary.length > 0 ? (
              <div className="chip-list">
                {dailySummary.map((d) => (
                  <div key={d.label} className="bigram-chip">
                    <span className="ms">{d.label}</span>
                    <span className="pair">
                      {d.pb > 0 ? `${d.pb} wpm` : 'drills'}
                    </span>
                    <span className="ms">· {d.runs} runs</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="field-hint">No daily sessions recorded yet.</div>
            )}
          </div>
        </div>
      </section>

      {/* All-Time Word Speed Tracker */}
      <section className="card">
        <div className="card-title">
          <Activity size={15} color="var(--ai)" />
          All-Time Word Speed ({storedWords.length} words tracked)
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
            {storedWords.length > 0 && (
              <button
                className="icon-btn accent"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => {
                  const weakest = [...storedWords]
                    .sort((a, b) => a.avgDelta - b.avgDelta)
                    .slice(0, 14)
                    .map((w) => w.word);
                  onStartWeakWords(weakest);
                }}
              >
                Practice Weak Words
              </button>
            )}
            <button
              className={`mode-btn ${wordTab === 'weakest' ? 'active' : ''}`}
              style={{ padding: '3px 10px', fontSize: 11 }}
              onClick={() => setWordTab('weakest')}
            >
              Weakest (vs expected)
            </button>
            <button
              className={`mode-btn ${wordTab === 'fastest' ? 'active' : ''}`}
              style={{ padding: '3px 10px', fontSize: 11 }}
              onClick={() => setWordTab('fastest')}
            >
              Fastest
            </button>
          </div>
        </div>

        {displayedWords.length > 0 ? (
          <div className="chip-list">
            {displayedWords.map((w) => (
              <div
                key={w.word}
                className={`bigram-chip ${w.errors > 0 && wordTab === 'weakest' ? 'error' : ''}`}
                title={`You: ${w.avgWpm} wpm vs ~${w.avgExpectedWpm} wpm expected (${
                  w.avgDelta >= 0 ? `+${w.avgDelta}` : w.avgDelta
                } wpm) · ${w.count} reps${w.errors > 0 ? ` · ${w.errors} errors` : ''}`}
              >
                <span className="pair">{w.word}</span>
                <span className="ms">
                  {wordTab === 'weakest'
                    ? `${w.avgWpm} wpm (${w.avgDelta >= 0 ? `+${w.avgDelta}` : w.avgDelta})`
                    : `${w.avgWpm} wpm`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="field-hint">
            Finish a speed run to start building your all-time per-word database.
          </div>
        )}
      </section>

      {/* Recent Runs */}
      <section className="card">
        <div className="card-title">Recent Runs ({Math.min(history.length, 30)})</div>
        {history.length === 0 ? (
          <div className="field-hint">
            Complete your first 15-second sprint to start tracking your progress.
          </div>
        ) : (
          <div className="profile-runs-grid">
            {history.slice(0, 30).map((run) => (
              <div key={run.id} className="history-row">
                <div>
                  <div className="history-wpm">
                    {run.wpm}{' '}
                    <span style={{ fontSize: 12, fontWeight: 400 }}>wpm</span>
                  </div>
                  <div className="field-hint">
                    {run.mode === '15s-ai-drill'
                      ? run.drillLabel || 'Drill'
                      : run.mode === '10w-burst'
                        ? `10w burst (${run.durationSec}s)`
                        : `${run.durationSec}s standard`}
                  </div>
                </div>
                <div
                  style={{
                    textAlign: 'right',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                  }}
                >
                  <div>
                    acc {run.accuracy}% • raw {run.rawWpm}
                  </div>
                  <div className="field-hint">
                    {new Date(run.timestamp).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    {new Date(run.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function FullTrendChart({ points }: { points: RunTelemetry[] }) {
  const width = 520;
  const height = 180;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const wpms = points.map((p) => p.wpm);
  const minW = Math.max(0, Math.floor((Math.min(...wpms) - 10) / 10) * 10);
  const maxW = Math.ceil((Math.max(...wpms) + 10) / 10) * 10;
  const span = Math.max(20, maxW - minW);

  const xFor = (i: number) =>
    padL + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yFor = (w: number) => padT + plotH - ((w - minW) / span) * plotH;

  const path = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.wpm).toFixed(1)}`
    )
    .join(' ');

  const ticks = [minW, Math.round((minW + maxW) / 2), maxW];
  const peak = Math.max(...wpms);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={padL}
            y1={yFor(t)}
            x2={width - padR}
            y2={yFor(t)}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 3"
          />
          <text
            x={padL - 7}
            y={yFor(t) + 4}
            textAnchor="end"
            fontSize="10"
            fill="#6d6d6d"
            fontFamily="JetBrains Mono, monospace"
          >
            {t}
          </text>
        </g>
      ))}

      <path
        d={path}
        fill="none"
        stroke="var(--main)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {points.map((p, i) => (
        <circle
          key={p.id}
          cx={xFor(i)}
          cy={yFor(p.wpm)}
          r={p.wpm === peak ? 4.2 : 2.8}
          fill={p.wpm === peak ? 'var(--text)' : 'var(--main)'}
        >
          <title>{`${p.wpm} WPM · ${p.accuracy}% acc`}</title>
        </circle>
      ))}
    </svg>
  );
}
