import type { KeyLatencyStat } from '../types';

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

interface QwertyHeatmapProps {
  keyLatencies: Record<string, KeyLatencyStat>;
  avgIkiMs: number;
  compact?: boolean;
}

export function QwertyHeatmap({
  keyLatencies,
  avgIkiMs,
  compact = false,
}: QwertyHeatmapProps) {
  const baseline = Math.max(70, avgIkiMs);

  return (
    <div className={`qwerty-map ${compact ? 'compact' : ''}`}>
      {QWERTY_ROWS.map((row, rIdx) => (
        <div
          key={rIdx}
          className="qwerty-row"
          style={{ paddingLeft: rIdx * (compact ? 11 : 16) }}
        >
          {row.map((ch) => {
            const stat = keyLatencies[ch];
            let cls = 'qkey';
            if (stat && (stat.count > 0 || stat.errors > 0)) {
              const errorRate = stat.count > 0 ? stat.errors / (stat.count + stat.errors) : 1;
              if (errorRate >= 0.08 || stat.avgMs > baseline * 1.32) {
                cls += ' slow';
              } else if (stat.avgMs <= baseline * 1.03 && stat.errors === 0) {
                cls += ' fast';
              } else {
                cls += ' mid';
              }
            }
            const tooltip =
              stat && (stat.count > 0 || stat.errors > 0)
                ? `${ch.toUpperCase()}: ${stat.avgMs}ms avg (${stat.count} hits${
                    stat.errors > 0 ? `, ${stat.errors} missed` : ''
                  })`
                : `${ch.toUpperCase()}: not typed yet`;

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
