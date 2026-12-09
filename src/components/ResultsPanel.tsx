import { Activity, AlertTriangle, Clock, Keyboard, Trophy, Zap } from 'lucide-react';
import type { KeyLatencyStat, RunTelemetry } from '../types';
import { getSfbTip } from '../data/sfb';

interface ResultsPanelProps {
  run: RunTelemetry;
  isNewPB: boolean;
  strictAccuracy?: boolean;
}

export function ResultsPanel({ run, isNewPB, strictAccuracy = false }: ResultsPanelProps) {
  const modeLabel =
    run.mode === '15s-ai-drill'
      ? `AI Drill • ${run.drillLabel || 'Targeted 15s'}`
      : run.mode === '10w-burst'
        ? `10-word Burst • ${run.durationSec}s`
        : `${run.durationSec}s English 200`;

  return (
    <>
      <div className="results-hero">
        <div className="primary-stats">
          <div>
            {isNewPB && (
              <div className="new-pb-tag">
                <Trophy size={12} /> NEW 15S PB
              </div>
            )}
            <div className="stat-big-label">wpm</div>
            <div className="stat-big-value">{run.wpm}</div>
          </div>

          <div>
            <div className="stat-big-label">acc</div>
            <div
              className="stat-big-value sub-val"
              style={
                strictAccuracy
                  ? { color: run.accuracy >= 98 ? 'var(--success)' : 'var(--error)' }
                  : undefined
              }
            >
              {run.accuracy}%
            </div>
            {strictAccuracy && (
              <div
                className="mini-stat-sub"
                style={{
                  color: run.accuracy >= 98 ? 'var(--success)' : 'var(--error)',
                  marginTop: 4,
                }}
              >
                {run.accuracy >= 98 ? '✓ 98% goal met' : 'below 98% goal'}
              </div>
            )}
          </div>
        </div>

        <div className="chart-panel">
          <div className="chart-header">
            <span>{modeLabel}</span>
            <div className="chart-legend">
              <span className="legend-dot">
                <i style={{ background: 'var(--main)' }} /> wpm
              </span>
              <span className="legend-dot">
                <i style={{ background: 'var(--sub-bright)' }} /> raw
              </span>
              <span className="legend-dot">
                <i style={{ background: 'var(--error)' }} /> errors
              </span>
            </div>
          </div>

          <WpmChart timeline={run.timeline} />

          <div className="secondary-stats-grid">
            <div className="mini-stat">
              <div className="mini-stat-label">Raw WPM</div>
              <div className="mini-stat-value">{run.rawWpm}</div>
              <div className="mini-stat-sub">
                gap: {Math.max(0, run.rawWpm - run.wpm)} wpm
              </div>
            </div>

            <div className="mini-stat">
              <div className="mini-stat-label">Consistency</div>
              <div className="mini-stat-value">{run.consistency}%</div>
              <div className="mini-stat-sub">
                iki {run.avgIkiMs}ms • gap {run.avgWordTransitionMs ?? run.avgIkiMs}ms
              </div>
            </div>

            <div className="mini-stat">
              <div className="mini-stat-label">Sprint Pace</div>
              <div className="mini-stat-value">
                {run.openingWpm} → {run.closingWpm}
              </div>
              <div className="mini-stat-sub">first 3s vs last 3s</div>
            </div>

            <div className="mini-stat">
              <div className="mini-stat-label">Characters</div>
              <div className="mini-stat-value">
                {run.correctChars}/{run.incorrectChars}/{run.extraChars}/{run.missedChars}
              </div>
              <div className="mini-stat-sub">{run.backspaces} backspaces</div>
            </div>
          </div>
        </div>
      </div>

      <div className="telemetry-grid">
        <div className="card">
          <div className="card-title">
            <Clock size={14} color="var(--main)" />
            Slowest Bigrams
          </div>
          {run.slowestBigrams.length > 0 ? (
            <div className="chip-list">
              {run.slowestBigrams.slice(0, 6).map((b) => {
                const sfbTip = getSfbTip(b.bigram);
                return (
                  <div
                    key={b.bigram}
                    className="bigram-chip"
                    title={sfbTip ?? `${b.bigram}: ${b.avgMs}ms avg`}
                  >
                    <span className="pair">{b.bigram}</span>
                    <span className="ms">{b.avgMs}ms</span>
                    {sfbTip && <span className="sfb-tag">SFB</span>}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="field-hint">Type more words to collect bigram timings.</div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <Activity size={14} color="var(--ai)" />
            Slowest Words
          </div>
          {run.slowestWords.length > 0 ? (
            <div className="chip-list">
              {run.slowestWords.slice(0, 6).map((w, i) => (
                <div
                  key={`${w.word}-${i}`}
                  className={`bigram-chip ${w.hadError ? 'error' : ''}`}
                >
                  <span className="pair">{w.word}</span>
                  <span className="ms">{w.wpm} wpm</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="field-hint">No completed words recorded yet.</div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <AlertTriangle size={14} color="var(--error)" />
            Top Mistyped Keys
          </div>
          {run.topErrors.length > 0 ? (
            <div className="chip-list">
              {run.topErrors.map((err, i) => (
                <div key={`${err.expected}-${err.typed}-${i}`} className="bigram-chip error">
                  <span className="pair">
                    {err.expected}→{err.typed}
                  </span>
                  <span className="ms">×{err.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="chip-list">
              <div className="bigram-chip">
                <Zap size={13} color="var(--success)" />
                <span className="ms" style={{ color: 'var(--success)' }}>
                  Clean run — 0 key substitutions
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
      {run.keyLatencies && Object.keys(run.keyLatencies).length > 0 && (
        <div className="card">
          <div className="card-title">
            <Keyboard size={14} color="var(--main)" />
            Key Speed Heatmap
            <span style={{ marginLeft: 'auto', fontSize: 11, textTransform: 'none', color: 'var(--sub)' }}>
              green = fast · red = slow or missed
            </span>
          </div>
          <QwertyHeatmap keyLatencies={run.keyLatencies} avgIkiMs={run.avgIkiMs} />
        </div>
      )}
    </>
  );
}

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

function QwertyHeatmap({
  keyLatencies,
  avgIkiMs,
}: {
  keyLatencies: Record<string, KeyLatencyStat>;
  avgIkiMs: number;
}) {
  const baseline = Math.max(70, avgIkiMs);
  return (
    <div className="qwerty-map">
      {QWERTY_ROWS.map((row, rIdx) => (
        <div key={rIdx} className="qwerty-row" style={{ paddingLeft: rIdx * 16 }}>
          {row.map((ch) => {
            const stat = keyLatencies[ch];
            let cls = 'qkey';
            if (stat) {
              if (stat.errors > 0 || stat.avgMs > baseline * 1.35) {
                cls += ' slow';
              } else if (stat.avgMs <= baseline * 1.02) {
                cls += ' fast';
              } else {
                cls += ' mid';
              }
            }
            const tooltip = stat
              ? `${ch.toUpperCase()}: ${stat.avgMs}ms avg (${stat.count} hits${
                  stat.errors > 0 ? `, ${stat.errors} missed` : ''
                })`
              : `${ch.toUpperCase()}: not typed`;

            return (
              <div key={ch} className={cls} title={tooltip}>
                <span className="qkey-char">{ch}</span>
                {stat && stat.avgMs > 0 && (
                  <span className="qkey-ms">{stat.avgMs}</span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WpmChart({ timeline }: { timeline: RunTelemetry['timeline'] }) {
  if (timeline.length === 0) return null;

  const width = 620;
  const height = 148;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 22;

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    60,
    ...timeline.map((p) => Math.max(p.wpm, p.rawWpm))
  );
  const yMax = Math.ceil(maxVal / 20) * 20;

  const xFor = (i: number) =>
    padL + (timeline.length === 1 ? plotW / 2 : (i / (timeline.length - 1)) * plotW);
  const yFor = (val: number) => padT + plotH - (val / yMax) * plotH;

  const wpmPath = timeline
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.wpm).toFixed(1)}`)
    .join(' ');
  const rawPath = timeline
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.rawWpm).toFixed(1)}`)
    .join(' ');

  const gridTicks = [0, Math.round(yMax / 2), yMax];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
    >
      {gridTicks.map((tick) => (
        <g key={tick}>
          <line
            x1={padL}
            y1={yFor(tick)}
            x2={width - padR}
            y2={yFor(tick)}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="3 3"
          />
          <text
            x={padL - 6}
            y={yFor(tick) + 4}
            textAnchor="end"
            fontSize="10"
            fill="#646669"
            fontFamily="JetBrains Mono, monospace"
          >
            {tick}
          </text>
        </g>
      ))}

      {/* Raw WPM curve */}
      <path
        d={rawPath}
        fill="none"
        stroke="#646669"
        strokeWidth="2"
        strokeDasharray="4 3"
      />

      {/* Net WPM curve */}
      <path
        d={wpmPath}
        fill="none"
        stroke="var(--main)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Points & errors */}
      {timeline.map((p, i) => (
        <g key={p.second}>
          <circle cx={xFor(i)} cy={yFor(p.wpm)} r="2.8" fill="var(--main)" />
          {p.errors > 0 && (
            <circle
              cx={xFor(i)}
              cy={yFor(p.rawWpm)}
              r="3.8"
              fill="var(--error)"
              stroke="var(--bg-alt)"
              strokeWidth="1.2"
            />
          )}
          {(p.second === 1 || p.second % 3 === 0 || p.second === timeline.length) && (
            <text
              x={xFor(i)}
              y={height - 5}
              textAnchor="middle"
              fontSize="10"
              fill="#646669"
              fontFamily="JetBrains Mono, monospace"
            >
              {p.second}s
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
