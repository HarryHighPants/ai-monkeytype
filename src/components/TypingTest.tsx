import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MousePointerClick, RotateCcw } from 'lucide-react';
import type { KeystrokeEvent, RunTelemetry, TestMode } from '../types';
import type { FocusGoal } from '../engine/autoCoach';
import { getWordFingering } from '../data/fingering';
import { computeRunTelemetry } from '../engine/telemetry';
import { playKeySound } from '../utils/sound';

interface TypingTestProps {
  words: string[];
  durationSec: number;
  wordLimit?: number;
  strictAccuracy?: boolean;
  stopOnWord?: boolean;
  paceWpm?: number;
  tapeMode?: boolean;
  showFingerGuide?: boolean;
  fingerFixCombo?: string;
  focusGoal?: FocusGoal;
  focusBadge?: string;
  focusCue?: string;
  sessionStep?: string;
  disabled?: boolean;
  mode: TestMode;
  drillLabel?: string;
  soundEnabled: boolean;
  onRunningChange?: (running: boolean) => void;
  onComplete: (telemetry: RunTelemetry) => void;
  onRestart: () => void;
}

export function TypingTest({
  words,
  durationSec,
  wordLimit,
  strictAccuracy = false,
  stopOnWord = false,
  paceWpm,
  tapeMode = true,
  showFingerGuide = false,
  fingerFixCombo,
  focusGoal = 'baseline',
  focusBadge,
  focusCue,
  sessionStep,
  disabled = false,
  mode,
  drillLabel,
  soundEnabled,
  onRunningChange,
  onComplete,
  onRestart,
}: TypingTestProps) {
  const isWordMode = typeof wordLimit === 'number' && wordLimit > 0;
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [typedWords, setTypedWords] = useState<string[]>(() => words.map(() => ''));
  const [status, setStatus] = useState<'idle' | 'running' | 'finished'>('idle');
  const [timeLeftMs, setTimeLeftMs] = useState(durationSec * 1000);
  const [isFocused, setIsFocused] = useState(true);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [caretPos, setCaretPos] = useState({ x: 0, y: 8 });
  const [shakeWordIdx, setShakeWordIdx] = useState<number | null>(null);
  const [showFixHint, setShowFixHint] = useState(false);

  const tapeCurrentXRef = useRef<number | null>(null);
  const tapeTargetXRef = useRef<number>(0);
  const tapeVelocityRef = useRef<number>(0);
  const tapeCaretOffsetRef = useRef<number>(0);
  const tapeSnapNextRef = useRef<boolean>(true);
  const paceCaretRef = useRef<HTMLDivElement>(null);

  const startTimeRef = useRef<number | null>(null);
  const keystrokesRef = useRef<KeystrokeEvent[]>([]);
  const typedWordsRef = useRef<string[]>(typedWords);
  const currentWordIndexRef = useRef<number>(0);
  const statusRef = useRef<'idle' | 'running' | 'finished'>('idle');

  const viewportRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const wordRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Reset internal state whenever words or duration change
  useEffect(() => {
    const fresh = words.map(() => '');
    setCurrentWordIndex(0);
    setTypedWords(fresh);
    setStatus('idle');
    setTimeLeftMs(durationSec * 1000);
    setScrollOffset(0);
    startTimeRef.current = null;
    keystrokesRef.current = [];
    typedWordsRef.current = fresh;
    currentWordIndexRef.current = 0;
    statusRef.current = 'idle';
    tapeSnapNextRef.current = true;
    tapeVelocityRef.current = 0;
    setShowFixHint(false);
    onRunningChange?.(false);
    viewportRef.current?.focus();
  }, [words, durationSec, onRunningChange]);

  useEffect(() => {
    onRunningChange?.(status === 'running');
  }, [status, onRunningChange]);

  const finishTest = useCallback(
    (overrideWordIndex?: number) => {
      if (statusRef.current === 'finished') return;
      statusRef.current = 'finished';
      setStatus('finished');
      setTimeLeftMs(0);

      const actualDurationSec = isWordMode
        ? Math.max(0.25, (performance.now() - (startTimeRef.current ?? performance.now())) / 1000)
        : durationSec;

      const telemetry = computeRunTelemetry({
        words,
        typedWords: typedWordsRef.current,
        currentWordIndex: overrideWordIndex ?? currentWordIndexRef.current,
        keystrokes: keystrokesRef.current,
        durationSec: actualDurationSec,
        mode,
        drillLabel,
      });
      onComplete(telemetry);
    },
    [words, durationSec, isWordMode, mode, drillLabel, onComplete]
  );

  // High-resolution timer (countdown for timed modes, stopwatch for word-burst mode)
  useEffect(() => {
    if (status !== 'running') return;
    let rafId = 0;

    const tick = () => {
      if (startTimeRef.current === null) return;
      const elapsed = performance.now() - startTimeRef.current;

      if (!isWordMode) {
        const remaining = Math.max(0, durationSec * 1000 - elapsed);
        setTimeLeftMs(remaining);
        if (remaining <= 0) {
          finishTest();
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status, durationSec, isWordMode, finishTest]);

  // Position smooth caret & scroll (sub-pixel Tape Mode lock vs. 3-line vertical scroll)
  useLayoutEffect(() => {
    const viewportEl = viewportRef.current;
    const flowEl = flowRef.current;
    const wordEl = wordRefs.current[currentWordIndex];
    if (!viewportEl || !flowEl || !wordEl) return;

    const typed = typedWords[currentWordIndex] ?? '';
    const letters = wordEl.querySelectorAll<HTMLSpanElement>('.letter');

    if (tapeMode) {
      // True sub-pixel measurement relative to flowEl (eliminates integer offsetLeft jitter)
      const flowLeft = flowEl.getBoundingClientRect().left;
      let x = wordEl.getBoundingClientRect().left - flowLeft;

      if (typed.length > 0 && letters.length > 0) {
        const targetIdx = Math.min(typed.length, letters.length) - 1;
        const letterRect = letters[targetIdx].getBoundingClientRect();
        x = letterRect.right - flowLeft;
      }

      tapeCaretOffsetRef.current = x;
      const center = viewportEl.clientWidth / 2;
      const targetX = center - x;
      tapeTargetXRef.current = targetX;

      if (tapeSnapNextRef.current || tapeCurrentXRef.current === null) {
        tapeCurrentXRef.current = targetX;
        tapeVelocityRef.current = 0;
        tapeSnapNextRef.current = false;
        flowEl.style.transform = `translate3d(${targetX.toFixed(3)}px, 0, 0)`;
      }
      setScrollOffset(0);
    } else {
      let x = wordEl.offsetLeft;
      let y = wordEl.offsetTop + 8;

      if (typed.length > 0 && letters.length > 0) {
        const targetIdx = Math.min(typed.length, letters.length) - 1;
        const letterEl = letters[targetIdx];
        x = wordEl.offsetLeft + letterEl.offsetLeft + letterEl.offsetWidth;
        y = wordEl.offsetTop + 8;
      }

      setCaretPos({ x, y });

      const lineHeight = 48;
      const currentLine = Math.floor(wordEl.offsetTop / lineHeight);
      if (currentLine >= 2) {
        setScrollOffset((currentLine - 1) * lineHeight);
      } else {
        setScrollOffset(0);
      }
    }
  }, [currentWordIndex, typedWords, words, tapeMode]);

  // 120fps critically-damped 2nd-order spring glide (preserves velocity across keystrokes — zero stop-start jumpiness)
  useEffect(() => {
    if (!tapeMode) return;
    let rafId = 0;
    let lastTime = performance.now();
    const smoothTime = 0.11; // silky continuous glide without lagging behind fast typing
    const omega = 2 / smoothTime;

    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const flowEl = flowRef.current;
      if (flowEl && tapeCurrentXRef.current !== null) {
        const current = tapeCurrentXRef.current;
        const target = tapeTargetXRef.current;
        const change = current - target;

        if (Math.abs(change) > 0.05 || Math.abs(tapeVelocityRef.current) > 0.5) {
          const x = omega * dt;
          const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
          const temp = (tapeVelocityRef.current + omega * change) * dt;
          tapeVelocityRef.current = (tapeVelocityRef.current - omega * temp) * exp;
          const next = target + (change + temp) * exp;
          tapeCurrentXRef.current = next;
          flowEl.style.transform = `translate3d(${next.toFixed(3)}px, 0, 0)`;
        } else if (current !== target) {
          tapeCurrentXRef.current = target;
          tapeVelocityRef.current = 0;
          flowEl.style.transform = `translate3d(${target.toFixed(3)}px, 0, 0)`;
        }
      }
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [tapeMode]);

  // Ghost pace caret gliding along the word flow at target WPM
  useEffect(() => {
    if (!paceWpm || paceWpm <= 0 || status !== 'running') return;
    let rafId = 0;
    const charsPerSec = (paceWpm * 5) / 60;

    // Precompute cumulative char offsets per word (word length + 1 space)
    const cumStarts: number[] = [];
    let acc = 0;
    for (let i = 0; i < words.length; i++) {
      cumStarts.push(acc);
      acc += words[i].length + 1;
    }

    const updatePace = () => {
      if (startTimeRef.current === null || !paceCaretRef.current) return;
      const elapsedSec = (performance.now() - startTimeRef.current) / 1000;
      const charPos = elapsedSec * charsPerSec;

      // Find word index for charPos
      let wIdx = 0;
      while (wIdx + 1 < cumStarts.length && cumStarts[wIdx + 1] <= charPos) {
        wIdx++;
      }

      const wordEl = wordRefs.current[wIdx];
      if (wordEl) {
        const localChar = charPos - cumStarts[wIdx];
        const wordLen = Math.max(1, words[wIdx].length);
        const frac = Math.min(1, localChar / wordLen);
        const px = wordEl.offsetLeft + frac * wordEl.offsetWidth;
        const py = tapeMode ? 7 : wordEl.offsetTop + 8;
        paceCaretRef.current.style.transform = `translate3d(${px.toFixed(1)}px, ${py}px, 0)`;
      }
      rafId = requestAnimationFrame(updatePace);
    };

    rafId = requestAnimationFrame(updatePace);
    return () => cancelAnimationFrame(rafId);
  }, [paceWpm, status, words, tapeMode]);

  // Global keydown listener: captures every keystroke immediately without ever dropping key #1
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (disabled || statusRef.current === 'finished') return;

    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      return;
    }

    // Tab or Escape instantly restarts (classic Monkeytype muscle memory)
    if (e.key === 'Tab' || e.key === 'Escape') {
      e.preventDefault();
      onRestart();
      return;
    }

    // Modifier shortcuts: Option/Cmd/Ctrl + Backspace or Cmd + D deletes the whole word
    if (e.ctrlKey || e.metaKey || e.altKey) {
      const isWordDelete =
        e.key === 'Backspace' ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd');

      if (isWordDelete) {
        e.preventDefault();
        setShowFixHint(false);
        const now = performance.now();
        const relTime = startTimeRef.current !== null ? now - startTimeRef.current : 0;
        const idx = currentWordIndexRef.current;
        const nextTyped = [...typedWordsRef.current];

        if (nextTyped[idx].length > 0) {
          nextTyped[idx] = '';
          typedWordsRef.current = nextTyped;
          setTypedWords(nextTyped);
          keystrokesRef.current.push({
            t: relTime,
            key: 'Backspace',
            expected: null,
            correct: false,
            wordIndex: idx,
            charIndex: 0,
            isBackspace: true,
          });
          if (soundEnabled) playKeySound(false);
        } else if (idx > 0 && nextTyped[idx - 1] !== words[idx - 1]) {
          nextTyped[idx - 1] = '';
          typedWordsRef.current = nextTyped;
          currentWordIndexRef.current = idx - 1;
          setTypedWords(nextTyped);
          setCurrentWordIndex(idx - 1);
          keystrokesRef.current.push({
            t: relTime,
            key: 'Backspace',
            expected: null,
            correct: false,
            wordIndex: idx - 1,
            charIndex: 0,
            isBackspace: true,
          });
          if (soundEnabled) playKeySound(false);
        }
      }
      return;
    }

    if (e.key.length > 1 && e.key !== 'Backspace') {
      return;
    }

    // Prevent Space/letter from triggering a focused header button
    if (active && active !== viewportRef.current && active.tagName === 'BUTTON') {
      active.blur();
    }

    e.preventDefault();
    setIsFocused(true);

    const now = performance.now();
    if (statusRef.current === 'idle') {
      if (e.key === 'Backspace' || e.key === ' ') return;
      startTimeRef.current = now;
      statusRef.current = 'running';
      setStatus('running');
    }

    const relTime = startTimeRef.current !== null ? now - startTimeRef.current : 0;
    const idx = currentWordIndexRef.current;
    const targetWord = words[idx] ?? '';
    const currentTyped = typedWordsRef.current[idx] ?? '';

    if (e.key === 'Backspace') {
      setShowFixHint(false);
      keystrokesRef.current.push({
        t: relTime,
        key: 'Backspace',
        expected: null,
        correct: false,
        wordIndex: idx,
        charIndex: Math.max(0, currentTyped.length - 1),
        isBackspace: true,
      });

      if (currentTyped.length > 0) {
        const nextTyped = [...typedWordsRef.current];
        nextTyped[idx] = currentTyped.slice(0, -1);
        typedWordsRef.current = nextTyped;
        setTypedWords(nextTyped);
      } else if (idx > 0) {
        const prevTyped = typedWordsRef.current[idx - 1];
        const prevTarget = words[idx - 1];
        if (prevTyped !== prevTarget) {
          currentWordIndexRef.current = idx - 1;
          setCurrentWordIndex(idx - 1);
        }
      }
      if (soundEnabled) playKeySound(false);
      return;
    }

    if (e.key === ' ') {
      if (currentTyped.length === 0) return;
      const wordCorrect = currentTyped === targetWord;

      // Stop-on-Word discipline (used in Accuracy drills): fix word before advancing
      if (stopOnWord && !wordCorrect) {
        setShakeWordIdx(idx);
        setShowFixHint(true);
        window.setTimeout(() => setShakeWordIdx(null), 180);
        if (soundEnabled) playKeySound(true);
        return;
      }

      setShowFixHint(false);
      keystrokesRef.current.push({
        t: relTime,
        key: ' ',
        expected: ' ',
        correct: wordCorrect,
        wordIndex: idx,
        charIndex: currentTyped.length,
        isBackspace: false,
      });

      if (idx + 1 >= words.length) {
        currentWordIndexRef.current = idx + 1;
        setCurrentWordIndex(idx + 1);
        finishTest(idx + 1);
        return;
      }

      currentWordIndexRef.current = idx + 1;
      setCurrentWordIndex(idx + 1);
      if (soundEnabled) playKeySound(!wordCorrect);
      return;
    }

    if (currentTyped.length >= targetWord.length + 8) return;

    const charIdx = currentTyped.length;
    const expectedChar = charIdx < targetWord.length ? targetWord[charIdx] : null;
    const isCorrect = expectedChar !== null && e.key === expectedChar;

    keystrokesRef.current.push({
      t: relTime,
      key: e.key,
      expected: expectedChar,
      correct: isCorrect,
      wordIndex: idx,
      charIndex: charIdx,
      isBackspace: false,
    });

    const nextTyped = [...typedWordsRef.current];
    nextTyped[idx] = currentTyped + e.key;
    typedWordsRef.current = nextTyped;
    setTypedWords(nextTyped);

    if (soundEnabled) playKeySound(!isCorrect);

    if (isWordMode && idx === words.length - 1 && nextTyped[idx] === targetWord) {
      currentWordIndexRef.current = idx + 1;
      setCurrentWordIndex(idx + 1);
      finishTest(idx + 1);
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  // Keep tape centered on window resize
  useEffect(() => {
    if (!tapeMode) return;
    const onResize = () => {
      const viewportEl = viewportRef.current;
      if (!viewportEl) return;
      tapeTargetXRef.current = viewportEl.clientWidth / 2 - tapeCaretOffsetRef.current;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [tapeMode]);

  // Live accuracy calculation during strict-accuracy drills
  const nonBs = keystrokesRef.current.filter((k) => !k.isBackspace);
  const liveCorrect = nonBs.filter((k) => k.correct).length;
  const liveAcc = nonBs.length > 0 ? Math.round((liveCorrect / nonBs.length) * 100) : 100;
  const accColor = strictAccuracy
    ? liveAcc >= 98
      ? 'var(--success)'
      : 'var(--error)'
    : 'var(--text)';

  const isRunning = status === 'running';

  return (
    <section className="typing-stage">
      {(focusBadge || focusCue) && (
        <div className={`focus-cue ${isRunning ? 'is-typing' : ''}`}>
          {sessionStep && (
            <span
              className={`zen-chrome ${isRunning ? 'is-typing' : ''}`}
              style={{
                fontSize: 11,
                fontFamily: 'var(--font-mono)',
                color: 'var(--sub)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
              }}
            >
              {sessionStep}
            </span>
          )}
          {focusBadge && (
            <span className={`focus-pill ${focusGoal}`}>{focusBadge}</span>
          )}
          {focusCue && <span className="focus-text">{focusCue}</span>}
        </div>
      )}

      <div className="live-hud" style={{ justifyContent: 'center', gap: 28 }}>
        <div className="live-timer">
          {isWordMode
            ? `${Math.min(currentWordIndex, wordLimit!)}/${wordLimit}`
            : status === 'idle'
              ? durationSec
              : Math.ceil(timeLeftMs / 1000)}
        </div>

        {isRunning && strictAccuracy && (
          <div className="live-metrics">
            <span>
              acc <strong style={{ color: accColor }}>{liveAcc}%</strong>
            </span>
          </div>
        )}

        {showFixHint && (
          <div className="live-metrics" style={{ fontSize: 12, color: 'var(--error)' }}>
            fix typo (⌘⌫)
          </div>
        )}
      </div>

      <div
        ref={viewportRef}
        className={`words-viewport ${tapeMode ? 'tape-mode' : ''}`}
        tabIndex={0}
        onFocus={() => setIsFocused(true)}
        onClick={() => viewportRef.current?.focus()}
        aria-label="Typing test area"
      >
        {tapeMode && (
          <div className={`caret tape-caret ${status === 'idle' ? 'idle' : ''}`} />
        )}

        <div
          ref={flowRef}
          className="words-flow"
          style={
            tapeMode
              ? undefined
              : { transform: `translateY(-${scrollOffset}px)` }
          }
        >
          {!tapeMode && (
            <div
              className={`caret ${status === 'idle' ? 'idle' : ''}`}
              style={{
                transform: `translate(${caretPos.x}px, ${caretPos.y}px)`,
              }}
            />
          )}

          {paceWpm && paceWpm > 0 && status === 'running' && (
            <div ref={paceCaretRef} className="pace-caret" title={`Pace: ${paceWpm} WPM`}>
              <span className="pace-caret-tag">{paceWpm}</span>
            </div>
          )}

          {words.map((word, wIdx) => {
            const typed = typedWords[wIdx] ?? '';
            const isPast = wIdx < currentWordIndex;
            const hasWordError = isPast && typed !== word;
            const extraChars = typed.length > word.length ? typed.slice(word.length) : '';

            return (
              <div
                key={`${wIdx}-${word}`}
                ref={(el) => {
                  wordRefs.current[wIdx] = el;
                }}
                className={`word ${hasWordError ? 'error-word' : ''} ${
                  shakeWordIdx === wIdx ? 'shake' : ''
                }`}
              >
                {word.split('').map((char, cIdx) => {
                  let cls = 'letter';
                  if (cIdx < typed.length) {
                    cls += typed[cIdx] === char ? ' correct' : ' incorrect';
                  }
                  return (
                    <span key={cIdx} className={cls}>
                      {char}
                    </span>
                  );
                })}
                {extraChars.split('').map((char, eIdx) => (
                  <span key={`extra-${eIdx}`} className="letter extra">
                    {char}
                  </span>
                ))}
              </div>
            );
          })}
        </div>

        {!isFocused && (
          <div
            className="focus-overlay"
            onClick={() => viewportRef.current?.focus()}
          >
            <MousePointerClick size={18} />
            <span>Click here or press any key to focus</span>
          </div>
        )}
      </div>

      {showFingerGuide && words[currentWordIndex] && (
        <div className="finger-guide" aria-label="Finger guide for current word">
          {getWordFingering(words[currentWordIndex], fingerFixCombo).map(
            (item, idx) => {
              const typedLen = (typedWords[currentWordIndex] ?? '').length;
              const isDone = idx < typedLen;
              const isNext = idx === typedLen;
              return (
                <div
                  key={`${currentWordIndex}-${idx}`}
                  className={`finger-card ${isDone ? 'done' : ''} ${
                    isNext ? 'next' : ''
                  } ${item.isAlt ? 'alt' : ''}`}
                  style={
                    !isDone
                      ? { borderColor: isNext ? item.finger.color : undefined }
                      : undefined
                  }
                >
                  {item.isAlt && <span className="finger-alt-tag">ALT</span>}
                  <span className="finger-letter">{item.char}</span>
                  <span
                    className="finger-name"
                    style={{ color: isDone ? 'var(--sub)' : item.finger.color }}
                  >
                    {item.finger.short}
                  </span>
                </div>
              );
            }
          )}
        </div>
      )}

      <div className={`typing-controls zen-chrome ${isRunning ? 'is-typing' : ''}`}>
        <button className="restart-btn" onClick={onRestart} title="Restart test (Tab)">
          <RotateCcw size={16} />
          <span>Restart</span>
        </button>
      </div>

      <div className={`shortcut-hint zen-chrome ${isRunning ? 'is-typing' : ''}`}>
        <span>
          <span className="kbd">tab</span> or <span className="kbd">esc</span> — restart
        </span>
        <span>
          <span className="kbd">ctrl</span> + <span className="kbd">backspace</span> — delete word
        </span>
      </div>
    </section>
  );
}
