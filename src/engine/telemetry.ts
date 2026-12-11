import type {
  BigramStat,
  ErrorPair,
  KeystrokeEvent,
  RunTelemetry,
  SecondSnapshot,
  TestMode,
  WordStat,
} from '../types';
import { getExpectedBigramMs, getExpectedWordWpm } from '../data/bigramBaseline';

export interface ComputeTelemetryInput {
  words: string[];
  typedWords: string[];
  currentWordIndex: number;
  keystrokes: KeystrokeEvent[];
  durationSec: number;
  mode: TestMode;
  drillLabel?: string;
}

/**
 * Computes Monkeytype-accurate WPM, Raw WPM, Accuracy, Consistency,
 * per-second timeline, bigram latencies, slowest words, and error pairs.
 */
export function computeRunTelemetry(input: ComputeTelemetryInput): RunTelemetry {
  const {
    words,
    typedWords,
    currentWordIndex,
    keystrokes,
    durationSec,
    mode,
    drillLabel,
  } = input;

  let correctChars = 0;
  let incorrectChars = 0;
  let extraChars = 0;
  let missedChars = 0;
  let wordsCompleted = 0;

  // Score all words up to and including the active word
  for (let i = 0; i <= currentWordIndex && i < words.length; i++) {
    const target = words[i];
    const typed = typedWords[i] ?? '';
    const isCompleted = i < currentWordIndex;

    if (isCompleted) {
      let wordCorrect = typed.length === target.length;
      for (let c = 0; c < Math.max(target.length, typed.length); c++) {
        if (c < target.length && c < typed.length) {
          if (typed[c] === target[c]) {
            correctChars++;
          } else {
            incorrectChars++;
            wordCorrect = false;
          }
        } else if (c >= target.length) {
          extraChars++;
          wordCorrect = false;
        } else {
          missedChars++;
          wordCorrect = false;
        }
      }
      // Award +1 correct char for Space after a completed word ONLY when Space was actually typed
      // (word-count modes like 10w burst or 20w Finger Fix end on the final letter without a trailing space)
      const endedWithoutTrailingSpace =
        i === words.length - 1 &&
        keystrokes.length > 0 &&
        keystrokes[keystrokes.length - 1].key !== ' ';
      if (wordCorrect) {
        if (!endedWithoutTrailingSpace) correctChars++;
        wordsCompleted++;
      } else {
        wordsCompleted++;
      }
    } else if (typed.length > 0) {
      // Partial active word at time-up: count matching prefix characters
      for (let c = 0; c < typed.length; c++) {
        if (c < target.length) {
          if (typed[c] === target[c]) {
            correctChars++;
          } else {
            incorrectChars++;
          }
        } else {
          extraChars++;
        }
      }
    }
  }

  const safeDurationSec = Math.max(0.25, durationSec);
  const minutes = safeDurationSec / 60;
  const wpm = Math.max(0, Math.round(correctChars / 5 / minutes));

  const nonBackspaceKeystrokes = keystrokes.filter((k) => !k.isBackspace);
  const totalKeystrokes = nonBackspaceKeystrokes.length;
  const correctKeystrokes = nonBackspaceKeystrokes.filter((k) => k.correct).length;
  const backspaces = keystrokes.filter((k) => k.isBackspace).length;

  const rawWpm = Math.max(0, Math.round(totalKeystrokes / 5 / minutes));
  const accuracy =
    totalKeystrokes > 0
      ? Math.round((correctKeystrokes / totalKeystrokes) * 1000) / 10
      : 100;

  // Per-second timeline
  const timeline: SecondSnapshot[] = [];
  const rawPerSec: number[] = [];
  const totalSeconds = Math.max(1, Math.ceil(safeDurationSec));

  for (let sec = 1; sec <= totalSeconds; sec++) {
    const windowStart = (sec - 1) * 1000;
    const windowEnd = Math.min(sec * 1000, safeDurationSec * 1000);
    const windowSec = Math.max(0.15, (windowEnd - windowStart) / 1000);
    const inSec = nonBackspaceKeystrokes.filter(
      (k) => k.t >= windowStart && k.t <= windowEnd
    );
    const secRawWpm = Math.round((inSec.length / 5) / (windowSec / 60));
    rawPerSec.push(secRawWpm);

    // Cumulative WPM up to this second
    const cumCorrect = nonBackspaceKeystrokes.filter(
      (k) => k.t <= windowEnd && k.correct
    ).length;
    const cumElapsedSec = Math.min(sec, safeDurationSec);
    const cumWpm = Math.round((cumCorrect / 5) / (cumElapsedSec / 60));
    const secErrors = inSec.filter((k) => !k.correct).length;

    timeline.push({
      second: sec,
      wpm: cumWpm,
      rawWpm: secRawWpm,
      errors: secErrors,
    });
  }

  // Consistency (Monkeytype-style: 100 - coefficient of variation of per-second raw WPM, clamped)
  const consistency = computeConsistency(rawPerSec);

  // Opening (first 3s) vs closing (last 3s) raw WPM
  const openingSlice = rawPerSec.slice(0, Math.min(3, rawPerSec.length));
  const closingSlice = rawPerSec.slice(Math.max(0, rawPerSec.length - 3));
  const openingWpm = averageRounded(openingSlice);
  const closingWpm = averageRounded(closingSlice);

  // Bigram latencies (within-word) + word-transition latencies + per-key latencies
  const bigramMap = new Map<string, number[]>();
  const keyTimesMap = new Map<string, number[]>();
  const keyErrorsMap = new Map<string, number>();
  const allIkis: number[] = [];
  const wordTransitionIkis: number[] = [];

  for (let i = 0; i < nonBackspaceKeystrokes.length; i++) {
    const curr = nonBackspaceKeystrokes[i];
    if (!curr.correct && curr.expected && /^[a-z]$/i.test(curr.expected)) {
      const ch = curr.expected.toLowerCase();
      keyErrorsMap.set(ch, (keyErrorsMap.get(ch) ?? 0) + 1);
    }
    if (i === 0) continue;

    const prev = nonBackspaceKeystrokes[i - 1];
    const dt = curr.t - prev.t;
    if (dt <= 0 || dt > 2500) continue; // ignore outliers / pauses
    allIkis.push(dt);

    if (curr.correct && /^[a-z]$/i.test(curr.key)) {
      const ch = curr.key.toLowerCase();
      const list = keyTimesMap.get(ch) ?? [];
      list.push(dt);
      keyTimesMap.set(ch, list);
    }

    // Measure reading-ahead gap: Space -> first keystroke of the next word
    if (prev.key === ' ' && curr.key !== ' ' && curr.wordIndex === prev.wordIndex + 1) {
      wordTransitionIkis.push(dt);
    }

    if (
      prev.correct &&
      curr.correct &&
      prev.key.length === 1 &&
      curr.key.length === 1 &&
      prev.key !== ' ' &&
      curr.key !== ' ' &&
      prev.wordIndex === curr.wordIndex
    ) {
      const pair = `${prev.key}${curr.key}`.toLowerCase();
      const list = bigramMap.get(pair) ?? [];
      list.push(dt);
      bigramMap.set(pair, list);
    }
  }

  const keyLatencies: Record<string, { avgMs: number; count: number; errors: number }> = {};
  const allKeys = new Set([...keyTimesMap.keys(), ...keyErrorsMap.keys()]);
  for (const ch of allKeys) {
    const times = keyTimesMap.get(ch) ?? [];
    const avgMs =
      times.length > 0
        ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
        : 0;
    keyLatencies[ch] = {
      avgMs,
      count: times.length,
      errors: keyErrorsMap.get(ch) ?? 0,
    };
  }

  const avgIkiMs =
    allIkis.length > 0
      ? Math.round(allIkis.reduce((a, b) => a + b, 0) / allIkis.length)
      : 0;

  const bigramStats: BigramStat[] = Array.from(bigramMap.entries()).map(
    ([bigram, times]) => {
      const avgMs = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      const expectedMs = getExpectedBigramMs(bigram, avgIkiMs);
      return {
        bigram,
        avgMs,
        count: times.length,
        maxMs: Math.round(Math.max(...times)),
        expectedMs,
        excessMs: avgMs - expectedMs,
      };
    }
  );

  // Rank slowest bigrams by excess ms ABOVE biomechanical expectation (isolates YOUR real weaknesses)
  const slowestBigrams = [...bigramStats]
    .sort((a, b) => (b.excessMs ?? b.avgMs) - (a.excessMs ?? a.avgMs))
    .slice(0, 8);
  const fastestBigrams = [...bigramStats]
    .sort((a, b) => (a.excessMs ?? a.avgMs) - (b.excessMs ?? b.avgMs))
    .slice(0, 5);

  // Per-word speed stats
  const wordKeystrokes = new Map<number, KeystrokeEvent[]>();
  for (const k of keystrokes) {
    const list = wordKeystrokes.get(k.wordIndex) ?? [];
    list.push(k);
    wordKeystrokes.set(k.wordIndex, list);
  }

  const wordStats: WordStat[] = [];
  for (let i = 0; i < currentWordIndex && i < words.length; i++) {
    const ks = wordKeystrokes.get(i);
    if (!ks) continue;
    // Measure strictly across the word's own letters (exclude trailing Space so 2-letter words aren't penalized)
    const letterKs = ks.filter((k) => !k.isBackspace && k.key !== ' ');
    if (letterKs.length < 2) continue;
    const durationMs = letterKs[letterKs.length - 1].t - letterKs[0].t;
    if (durationMs <= 10) continue;
    const word = words[i];
    const intervals = Math.max(1, letterKs.length - 1);
    const avgLetterIkiMs = durationMs / intervals;
    const wordWpm = Math.min(350, Math.round(60000 / (avgLetterIkiMs * 5)));
    const expectedWpm = getExpectedWordWpm(word, avgIkiMs);
    const hadError = ks.some((k) => !k.correct || k.isBackspace);
    wordStats.push({
      word,
      wpm: wordWpm,
      durationMs: Math.round(durationMs),
      hadError,
      expectedWpm,
      wpmDelta: expectedWpm > 0 ? wordWpm - expectedWpm : 0,
    });
  }

  // Rank slowest words by WPM deficit vs. biomechanical expectation (most negative first)
  const slowestWords = [...wordStats]
    .sort((a, b) => (a.wpmDelta ?? a.wpm) - (b.wpmDelta ?? b.wpm))
    .slice(0, 6);

  // Top error pairs (expected -> typed)
  const errorPairMap = new Map<string, number>();
  for (const k of nonBackspaceKeystrokes) {
    if (!k.correct && k.expected) {
      const pairKey = `${k.expected}→${k.key === ' ' ? '␣' : k.key}`;
      errorPairMap.set(pairKey, (errorPairMap.get(pairKey) ?? 0) + 1);
    }
  }

  const topErrors: ErrorPair[] = Array.from(errorPairMap.entries())
    .map(([key, count]) => {
      const [expected, typed] = key.split('→');
      return { expected, typed, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const avgWordTransitionMs =
    wordTransitionIkis.length > 0
      ? Math.round(
          wordTransitionIkis.reduce((a, b) => a + b, 0) / wordTransitionIkis.length
        )
      : avgIkiMs;

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    mode,
    durationSec: Math.round(safeDurationSec * 10) / 10,
    drillLabel,
    wpm,
    rawWpm,
    accuracy,
    consistency,
    correctChars,
    incorrectChars,
    extraChars,
    missedChars,
    backspaces,
    wordsCompleted,
    timeline,
    slowestBigrams,
    fastestBigrams,
    slowestWords,
    allWords: wordStats,
    allBigrams: bigramStats,
    topErrors,
    keyLatencies,
    avgIkiMs,
    avgWordTransitionMs,
    openingWpm,
    closingWpm,
  };
}

function computeConsistency(values: number[]): number {
  const nonZero = values.filter((v) => v > 0);
  if (nonZero.length < 2) return 100;
  const mean = nonZero.reduce((a, b) => a + b, 0) / nonZero.length;
  if (mean === 0) return 0;
  const variance =
    nonZero.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / nonZero.length;
  const sd = Math.sqrt(variance);
  const cv = sd / mean;
  // Monkeytype maps CV to a 0-100 score smoothly
  const score = Math.max(0, Math.min(100, Math.round((1 - cv * 0.75) * 100)));
  return score;
}

function averageRounded(arr: number[]): number {
  if (arr.length === 0) return 0;
  return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
}
