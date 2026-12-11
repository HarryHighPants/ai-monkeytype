import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Check,
  Hand,
  Trophy,
} from 'lucide-react';
import { ENGLISH_200 } from '../data/words';
import {
  getBigramDifficultyMultiplier,
  getExpectedWordWpm,
} from '../data/bigramBaseline';
import {
  loadAllTimeWords,
  loadLastGrindWord,
  loadWordGrindBests,
  saveLastGrindWord,
  saveWordGrindBest,
} from '../storage/history';
import { playKeySound } from '../utils/sound';
import { HandFingerGuide } from './HandFingerGuide';

interface WordGrindProps {
  personalBest15s: number;
  soundEnabled: boolean;
  disabled?: boolean;
}

interface RepRecord {
  wpm: number;
  isPB: boolean;
}

export function WordGrind({
  personalBest15s,
  soundEnabled,
  disabled = false,
}: WordGrindProps) {
  // Queue starts with your weakest words vs expected, followed by English 200 (3+ letters)
  const wordQueue = useMemo(() => {
    const allTime = Object.values(loadAllTimeWords())
      .filter((w) => w.word.length >= 3)
      .sort((a, b) => a.avgDelta - b.avgDelta)
      .map((w) => w.word);
    const e200 = Array.from(new Set(ENGLISH_200)).filter((w) => w.length >= 3);
    return Array.from(new Set([...allTime, ...e200]));
  }, []);

  const [wordIdx, setWordIdx] = useState(() => {
    const saved = loadLastGrindWord();
    if (!saved) return 0;
    const found = wordQueue.indexOf(saved);
    return found >= 0 ? found : 0;
  });
  const [customWord, setCustomWord] = useState<string | null>(() => {
    const saved = loadLastGrindWord();
    if (!saved) return null;
    return wordQueue.includes(saved) ? null : saved;
  });
  const [customInput, setCustomInput] = useState('');
  const [typed, setTyped] = useState('');
  const [repsByWord, setRepsByWord] = useState<Record<string, RepRecord[]>>({});
  const [swapMode, setSwapMode] = useState(true);
  const [swapSlot, setSwapSlot] = useState<0 | 1>(0);
  const [wordBests, setWordBests] = useState<Record<string, number>>(() =>
    loadWordGrindBests()
  );
  const [showHands, setShowHands] = useState(false);
  const [shaking, setShaking] = useState(false);

  const startRef = useRef<number | null>(null);
  const typedRef = useRef('');

  const primaryWord = customWord ?? wordQueue[wordIdx % wordQueue.length] ?? 'because';
  const partnerWord = wordQueue[(wordIdx + 1) % wordQueue.length] ?? 'through';
  const word = swapMode && swapSlot === 1 ? partnerWord : primaryWord;
  const nextPreviewWord = swapMode ? (swapSlot === 0 ? partnerWord : primaryWord) : null;
  const reps = repsByWord[word] ?? [];

  useEffect(() => {
    saveLastGrindWord(primaryWord);
  }, [primaryWord]);

  // Target IKI derived from your 15s PB (or 105ms default ~114 WPM)
  const baseWpm = personalBest15s > 0 ? personalBest15s : 114;
  const targetIkiMs = Math.max(65, Math.round(60000 / (baseWpm * 5)));
  const targetWpm = getExpectedWordWpm(word, targetIkiMs);
  const targetBreakdown = useMemo(() => {
    const parts: string[] = [];
    for (let i = 0; i < word.length - 1; i++) {
      const bg = word.slice(i, i + 2);
      const mult = getBigramDifficultyMultiplier(bg);
      parts.push(`${bg} (${mult}×)`);
    }
    return `Calculated from your ${baseWpm} WPM PB (${targetIkiMs}ms/key) × "${word}" bigram difficulty: ${parts.join(' · ')} → ${targetWpm} WPM. Hit ${targetWpm}+ avg over 3+ reps to unlock ✓.`;
  }, [word, baseWpm, targetIkiMs, targetWpm]);
  const currentBest = wordBests[word.toLowerCase()] ?? 0;
  const lastRep = reps[reps.length - 1] ?? null;
  const avgRepWpm =
    reps.length > 0
      ? Math.round(reps.reduce((sum, r) => sum + r.wpm, 0) / reps.length)
      : 0;
  // Require at least 3 reps so target lights up on a real average, not 1 lucky rep
  const hitTarget = reps.length >= 3 && avgRepWpm >= targetWpm && targetWpm > 0;

  const resetAttempt = () => {
    typedRef.current = '';
    setTyped('');
    startRef.current = null;
  };

  const goNextWord = () => {
    setCustomWord(null);
    const step = swapMode ? 2 : 1;
    setWordIdx((i) => (i + step) % wordQueue.length);
    setSwapSlot(0);
    setRepsByWord({});
    resetAttempt();
  };

  const goPrevWord = () => {
    setCustomWord(null);
    const step = swapMode ? 2 : 1;
    setWordIdx((i) => (i - step + wordQueue.length) % wordQueue.length);
    setSwapSlot(0);
    setRepsByWord({});
    resetAttempt();
  };

  // Global keyboard handler (zero-drop, instant repeat on final letter)
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (disabled) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }

    if (e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      goNextWord();
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      if (active && active.tagName === 'BUTTON') active.blur();
      goPrevWord();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      resetAttempt();
      return;
    }

    // Whole-word wipe
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (
        e.key === 'Backspace' ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd')
      ) {
        e.preventDefault();
        resetAttempt();
        if (soundEnabled) playKeySound(false);
      }
      return;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      if (typedRef.current.length > 0) {
        const next = typedRef.current.slice(0, -1);
        typedRef.current = next;
        setTyped(next);
        if (next.length === 0) startRef.current = null;
        if (soundEnabled) playKeySound(false);
      }
      return;
    }

    // Space finishes the rep (just like real Monkeytype!) — or resets if mistyped
    if (e.key === ' ') {
      e.preventDefault();
      if (typedRef.current.length === 0) return;

      if (typedRef.current === word) {
        const now = performance.now();
        const elapsedMs = Math.max(40, now - (startRef.current ?? now));
        // Include Space cleanly by dividing by word.length intervals (letter 1 -> Space)
        const perKeyMs = elapsedMs / Math.max(1, word.length);
        const repWpm = Math.min(350, Math.round(60000 / (perKeyMs * 5)));

        const prevBest = wordBests[word.toLowerCase()] ?? 0;
        const isPB = repWpm > prevBest;
        if (isPB) {
          setWordBests(saveWordGrindBest(word, repWpm));
        }
        setRepsByWord((prev) => ({
          ...prev,
          [word]: [...(prev[word] ?? []).slice(-9), { wpm: repWpm, isPB }],
        }));
        if (soundEnabled) playKeySound(false);
        resetAttempt();
        if (swapMode) {
          setSwapSlot((s) => (s === 0 ? 1 : 0));
        }
      } else {
        // Don't wipe on early Space — gently shake so you can fix with Backspace or ⌘⌫
        setShaking(true);
        window.setTimeout(() => setShaking(false), 180);
        if (soundEnabled) playKeySound(true);
      }
      return;
    }

    if (e.key.length !== 1) return;
    e.preventDefault();

    if (active && active.tagName === 'BUTTON') {
      active.blur();
    }

    const now = performance.now();
    if (typedRef.current.length === 0) {
      startRef.current = now;
    }

    const next = typedRef.current + e.key;
    if (next.length > word.length + 4) return;

    const charIdx = typedRef.current.length;
    const isCorrect = charIdx < word.length && e.key === word[charIdx];
    if (soundEnabled) playKeySound(!isCorrect);

    typedRef.current = next;
    setTyped(next);
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customInput.trim().toLowerCase().replace(/[^a-z'-]/g, '');
    if (cleaned.length < 2) return;
    setCustomWord(cleaned);
    setCustomInput('');
    setSwapSlot(0);
    setRepsByWord({});
    resetAttempt();
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const extraChars = typed.length > word.length ? typed.slice(word.length) : '';

  return (
    <section className="word-grind-stage">
      {/* Top focus cue */}
      <div className="focus-cue">
        <span className="focus-pill flow">
          {swapMode ? 'Word Swap' : 'Word Grind'}
        </span>
        <span className="focus-text">
          {swapMode
            ? 'Alternates 2 words so your brain stays on fresh autopilot — Enter for next pair'
            : 'Repeat cleanly until smooth, then hit Enter for next word'}
        </span>
      </div>

      {/* Live stats strip for THIS word */}
      <div className="word-grind-stats">
        <div className="wg-stat">
          <span className="wg-label">last</span>
          <span
            className="wg-val"
            style={{
              color:
                lastRep && targetWpm > 0 && lastRep.wpm >= targetWpm
                  ? 'var(--success)'
                  : 'var(--text)',
            }}
          >
            {lastRep ? `${lastRep.wpm}` : '—'}
          </span>
        </div>

        <div className="wg-stat">
          <span className="wg-label">avg</span>
          <span
            className="wg-val"
            style={{ color: hitTarget ? 'var(--success)' : 'var(--text)' }}
          >
            {avgRepWpm > 0 ? `${avgRepWpm}` : '—'}
          </span>
          {currentBest > 0 && (
            <span className="mini-stat-sub" style={{ marginTop: 2 }}>
              <Trophy size={10} style={{ marginRight: 3, verticalAlign: -1 }} />
              best {currentBest}
            </span>
          )}
        </div>

        <div className="wg-stat wg-target-wrap">
          <span className="wg-label">target</span>
          <span
            className="wg-val"
            style={{
              color: hitTarget ? 'var(--success)' : 'var(--sub-bright)',
            }}
          >
            {targetWpm > 0 ? `${targetWpm}` : '—'}
            {hitTarget && <Check size={16} style={{ marginLeft: 4, verticalAlign: -2 }} />}
          </span>
          <div className="wg-tooltip" role="tooltip">
            {targetBreakdown}
          </div>
        </div>
      </div>

      {/* Giant centered single word (+ subtle next-word preview in Swap mode) */}
      <div className="wg-word-row">
        <div
          className={`word-grind-display ${shaking ? 'word shake' : ''}`}
          aria-label="Word to repeat"
        >
          <div className="word-grind-word">
            {word.split('').map((char, i) => {
              let cls = 'letter';
              if (i < typed.length) {
                cls += typed[i] === char ? ' correct' : ' incorrect';
              } else if (i === typed.length) {
                cls += ' wg-cursor';
              }
              return (
                <span key={i} className={cls}>
                  {char}
                </span>
              );
            })}
            {extraChars.split('').map((char, i) => (
              <span key={`ex-${i}`} className="letter extra">
                {char}
              </span>
            ))}
            <span
              className={`letter ${typed === word ? 'wg-cursor' : ''}`}
              style={{
                display: 'inline-block',
                minWidth: '0.55em',
                opacity: typed === word ? 0.85 : 0.25,
              }}
              aria-label="space"
            >
              ␣
            </span>
          </div>
        </div>

        {nextPreviewWord && (
          <div className="wg-next-preview" title="Next word in swap pair">
            <span className="wg-label">next</span>
            <span className="wg-next-word">{nextPreviewWord}</span>
          </div>
        )}
      </div>

      {/* Optional visual hand guide */}
      {showHands && (
        <HandFingerGuide word={word} typedLength={typed.length} />
      )}

      {/* Live rep progression strip */}
      <div className="wg-reps-strip">
        {reps.length > 0 ? (
          reps.map((r, i) => (
            <span
              key={i}
              className={`wg-rep-pill ${targetWpm > 0 && r.wpm >= targetWpm ? 'pb' : ''}`}
            >
              {r.wpm}
            </span>
          ))
        ) : (
          <span className="field-hint">
            type &quot;{word}&quot; + Space to log each rep
          </span>
        )}
      </div>

      {/* Controls: Prev / Next / Hands / Custom Word */}
      <div className="wg-controls">
        <button className="icon-btn" onClick={goPrevWord} title="Previous word (←)">
          <ArrowLeft size={14} />
          <span>Prev</span>
        </button>

        <button className="primary-btn" onClick={goNextWord} title="Next (Enter or →)">
          <span>{swapMode ? 'Next Pair' : 'Next Word'}</span>
          <ArrowRight size={14} />
        </button>

        <button
          className={`icon-btn ${swapMode ? 'ai-ready' : ''}`}
          onClick={() => {
            setSwapMode((v) => !v);
            setSwapSlot(0);
            resetAttempt();
          }}
          title="Alternate between 2 words to prevent single-word overthinking"
        >
          <ArrowLeftRight size={14} />
          <span>Swap 2</span>
        </button>

        <button
          className={`icon-btn ${showHands ? 'ai-ready' : ''}`}
          onClick={() => setShowHands((v) => !v)}
          title="Toggle visual finger guide"
        >
          <Hand size={14} />
          <span>Hands</span>
        </button>

        <form onSubmit={handleCustomSubmit} style={{ display: 'flex', gap: 6 }}>
          <input
            className="text-input"
            style={{ width: 140, padding: '7px 10px', fontSize: 12 }}
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="type any word…"
          />
        </form>
      </div>

      <div className="shortcut-hint">
        <span>
          <span className="kbd">enter</span> or <span className="kbd">→</span> next word
        </span>
        <span>
          <span className="kbd">tab</span> or <span className="kbd">←</span> prev word
        </span>
        <span>
          <span className="kbd">esc</span> reset word
        </span>
      </div>
    </section>
  );
}
