import { Trash2, TrendingUp, X } from 'lucide-react';
import type { RunTelemetry } from '../types';

interface HistoryDrawerProps {
  history: RunTelemetry[];
  onClose: () => void;
  onClear: () => void;
}

export function HistoryDrawer({ history, onClose, onClear }: HistoryDrawerProps) {
  const standard15 = history.filter((r) => r.mode === '15s-standard');
  const pb15 =
    standard15.length > 0 ? Math.max(...standard15.map((r) => r.wpm)) : 0;
  const last5 = standard15.slice(0, 5);
  const avgLast5 =
    last5.length > 0
      ? Math.round(last5.reduce((acc, r) => acc + r.wpm, 0) / last5.length)
      : 0;

  // Aggregate persistent slow bigrams across last 15 runs
  const bigramTotals = new Map<string, { sum: number; count: number }>();
  for (const run of history.slice(0, 15)) {
    for (const bg of run.slowestBigrams.slice(0, 5)) {
      const cur = bigramTotals.get(bg.bigram) ?? { sum: 0, count: 0 };
      cur.sum += bg.avgMs;
      cur.count += 1;
      bigramTotals.set(bg.bigram, cur);
    }
  }
  const topWeakBigrams = Array.from(bigramTotals.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      return b[1].sum / b[1].count - a[1].sum / a[1].count;
    })
    .slice(0, 5)
    .map(([bigram, v]) => ({
      bigram,
      avgMs: Math.round(v.sum / v.count),
      hits: v.count,
    }));

  // Chronological 15s WPM series for sparkline (oldest -> newest, up to 25 runs)
  const trendPoints = [...standard15].slice(0, 25).reverse();

  // Multi-day PB summary grouped by calendar day
  const dailyMap = new Map<string, { label: string; pb: number; runs: number }>();
  for (const r of history) {
    const d = new Date(r.timestamp);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const label = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const cur = dailyMap.get(key) ?? { label, pb: 0, runs: 0 };
    cur.runs += 1;
    if (r.mode === '15s-standard' && r.wpm > cur.pb) cur.pb = r.wpm;
    dailyMap.set(key, cur);
  }
  const dailySummary = Array.from(dailyMap.values()).slice(0, 7);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <TrendingUp size={18} color="var(--main)" />
            Progress &amp; History ({history.length})
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {history.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              fontSize: 13,
              color: 'var(--sub-bright)',
            }}
          >
            <div style={{ display: 'flex', gap: 16 }}>
              <span>
                15s PB: <strong style={{ color: 'var(--main)' }}>{pb15 || '—'}</strong>
              </span>
              <span>
                Last 5 (15s): <strong style={{ color: 'var(--text)' }}>{avgLast5 || '—'}</strong>
              </span>
            </div>
            <button
              className="icon-btn"
              onClick={onClear}
              style={{ color: 'var(--error)' }}
            >
              <Trash2 size={14} /> Clear
            </button>
          </div>
        )}

        {trendPoints.length >= 2 && (
          <div className="mini-stat" style={{ padding: '12px 14px' }}>
            <div className="mini-stat-label" style={{ marginBottom: 8 }}>
              15s WPM Trend (Last {trendPoints.length} standard runs)
            </div>
            <TrendSparkline points={trendPoints} />
          </div>
        )}

        {dailySummary.length > 0 && (
          <div>
            <div className="mini-stat-label" style={{ marginBottom: 8 }}>
              Daily Progress
            </div>
            <div className="chip-list">
              {dailySummary.map((d) => (
                <div key={d.label} className="bigram-chip">
                  <span className="ms">{d.label}</span>
                  <span className="pair">{d.pb > 0 ? `${d.pb} wpm` : 'drills'}</span>
                  <span className="ms">· {d.runs} runs</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {topWeakBigrams.length > 0 && (
          <div>
            <div className="mini-stat-label" style={{ marginBottom: 8 }}>
              Persistent Weak Combos (Last 15 runs)
            </div>
            <div className="chip-list">
              {topWeakBigrams.map((b) => (
                <div key={b.bigram} className="bigram-chip">
                  <span className="pair">{b.bigram}</span>
                  <span className="ms">{b.avgMs}ms</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {history.length === 0 ? (
          <div className="field-hint">
            Complete your first 15-second speed test to start tracking your progress.
          </div>
        ) : (
          <div className="history-list">
            {history.slice(0, 20).map((run) => (
              <div key={run.id} className="history-row">
                <div>
                  <div className="history-wpm">
                    {run.wpm} <span style={{ fontSize: 12, fontWeight: 400 }}>wpm</span>
                  </div>
                  <div className="field-hint">
                    {run.mode === '15s-ai-drill'
                      ? `${run.drillLabel || 'Drill'}`
                      : run.mode === '10w-burst'
                        ? `10w burst (${run.durationSec}s)`
                        : `${run.durationSec}s standard`}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                  <div>acc {run.accuracy}% • raw {run.rawWpm}</div>
                  <div className="field-hint">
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
      </div>
    </div>
  );
}

function TrendSparkline({ points }: { points: RunTelemetry[] }) {
  const width = 420;
  const height = 76;
  const padX = 10;
  const padY = 10;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const wpms = points.map((p) => p.wpm);
  const minW = Math.min(...wpms);
  const maxW = Math.max(...wpms);
  const span = Math.max(10, maxW - minW);

  const xFor = (i: number) =>
    padX + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const yFor = (w: number) => padY + plotH - ((w - minW) / span) * plotH;

  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.wpm).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <path
        d={path}
        fill="none"
        stroke="var(--main)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points.map((p, i) => (
        <circle
          key={p.id}
          cx={xFor(i)}
          cy={yFor(p.wpm)}
          r={i === points.length - 1 ? 3.8 : 2.3}
          fill={p.wpm === maxW ? 'var(--text)' : 'var(--main)'}
        />
      ))}
    </svg>
  );
}
