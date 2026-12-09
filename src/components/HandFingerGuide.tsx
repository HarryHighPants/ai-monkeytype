import { getWordFingering, type FingerId } from '../data/fingering';

interface HandFingerGuideProps {
  word: string;
  typedLength: number;
  targetCombo?: string;
}

const LEFT_FINGERS: { id: FingerId; h: number }[] = [
  { id: 'L-pinky', h: 36 },
  { id: 'L-ring', h: 48 },
  { id: 'L-mid', h: 54 },
  { id: 'L-idx', h: 46 },
];

const RIGHT_FINGERS: { id: FingerId; h: number }[] = [
  { id: 'R-idx', h: 46 },
  { id: 'R-mid', h: 54 },
  { id: 'R-ring', h: 48 },
  { id: 'R-pinky', h: 36 },
];

export function HandFingerGuide({
  word,
  typedLength,
  targetCombo,
}: HandFingerGuideProps) {
  const letters = getWordFingering(word, targetCombo);
  const current = letters[typedLength] ?? null;
  const upcoming = letters[typedLength + 1] ?? null;

  const renderHand = (
    fingers: { id: FingerId; h: number }[],
    label: string
  ) => (
    <div className="hand-group">
      <div className="hand-fingers">
        {fingers.map((f) => {
          const isActive = current?.finger.id === f.id;
          const isNext = !isActive && upcoming?.finger.id === f.id;
          const isAlt = isActive && current?.isAlt;
          const activeColor = isAlt ? 'var(--ai)' : 'var(--main)';

          return (
            <div
              key={f.id}
              className={`finger-bar ${isActive ? 'active' : ''} ${
                isNext ? 'upcoming' : ''
              } ${isAlt ? 'alt' : ''}`}
              style={{
                height: f.h,
                borderColor: isActive
                  ? activeColor
                  : isNext
                    ? 'rgba(254, 206, 168, 0.35)'
                    : undefined,
                background: isActive
                  ? isAlt
                    ? 'rgba(167, 153, 224, 0.28)'
                    : 'rgba(153, 184, 152, 0.25)'
                  : undefined,
              }}
            >
              {isActive && current && (
                <span className="finger-bar-key">{current.char}</span>
              )}
              {isNext && upcoming && (
                <span className="finger-bar-next">{upcoming.char}</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="hand-palm">{label}</div>
    </div>
  );

  return (
    <div className="hands-guide" aria-label="Visual hand finger guide">
      {renderHand(LEFT_FINGERS, 'LEFT')}
      <div className="hands-center-info">
        {current ? (
          <>
            <div className="hands-target-key">
              {current.char.toUpperCase()}
              {current.isAlt && <span className="sfb-tag">ALT</span>}
            </div>
            <div className="hands-target-label">{current.finger.label}</div>
          </>
        ) : (
          <div className="hands-target-label">Space</div>
        )}
      </div>
      {renderHand(RIGHT_FINGERS, 'RIGHT')}
    </div>
  );
}
