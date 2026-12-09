export type TestMode = '15s-standard' | '10w-burst' | '15s-ai-drill' | '30s-standard';

export type AIProvider = 'antigravity' | 'gemini' | 'openai';

export interface AISettings {
  provider: AIProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
  autoAnalyze: boolean;
  soundEnabled: boolean;
}

export interface KeystrokeEvent {
  /** Monotonic timestamp in ms relative to test start (0 = first keystroke) */
  t: number;
  /** The key pressed */
  key: string;
  /** Expected character at cursor (null if extra char or backspace) */
  expected: string | null;
  /** Whether the keystroke matched expected */
  correct: boolean;
  /** Index of the word being typed */
  wordIndex: number;
  /** Index of the character in the word */
  charIndex: number;
  /** True if Backspace */
  isBackspace: boolean;
}

export interface BigramStat {
  bigram: string;
  avgMs: number;
  count: number;
  maxMs: number;
  /** Biomechanically expected ms for this bigram at the typist's avg IKI */
  expectedMs?: number;
  /** Positive = slower than expected compared to other typists at your speed */
  excessMs?: number;
}

export interface WordStat {
  word: string;
  wpm: number;
  durationMs: number;
  hadError: boolean;
  /** Biomechanically expected WPM for this word at the typist's avg IKI */
  expectedWpm?: number;
  /** Negative = slower than expected for this word's difficulty */
  wpmDelta?: number;
}

export interface ErrorPair {
  expected: string;
  typed: string;
  count: number;
}

export interface SecondSnapshot {
  second: number;
  wpm: number;
  rawWpm: number;
  errors: number;
}

export interface KeyLatencyStat {
  avgMs: number;
  count: number;
  errors: number;
}

export interface AllTimeWordStat {
  word: string;
  count: number;
  avgWpm: number;
  avgExpectedWpm: number;
  avgDelta: number;
  errors: number;
}

export interface AllTimeBigramStat {
  bigram: string;
  count: number;
  avgMs: number;
  avgExpectedMs: number;
  avgExcessMs: number;
}

export interface RunTelemetry {
  id: string;
  timestamp: number;
  mode: TestMode;
  durationSec: number;
  drillLabel?: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  correctChars: number;
  incorrectChars: number;
  extraChars: number;
  missedChars: number;
  backspaces: number;
  wordsCompleted: number;
  /** Per-second WPM curve (1..durationSec) */
  timeline: SecondSnapshot[];
  /** Slowest bigrams sorted descending by avgMs */
  slowestBigrams: BigramStat[];
  /** Fastest bigrams sorted ascending by avgMs */
  fastestBigrams: BigramStat[];
  /** Slowest completed words */
  slowestWords: WordStat[];
  /** All completed words from this run (used to update all-time word stats) */
  allWords?: WordStat[];
  /** All bigrams from this run (used to update all-time bigram stats) */
  allBigrams?: BigramStat[];
  /** Most frequent substitution mistakes */
  topErrors: ErrorPair[];
  /** Per-key latency & error map for QWERTY speed heatmap */
  keyLatencies?: Record<string, KeyLatencyStat>;
  /** Average inter-keystroke interval (ms) */
  avgIkiMs: number;
  /** Average gap from Space to first letter of next word (measures reading ahead!) */
  avgWordTransitionMs: number;
  /** First 3s vs last 3s WPM to detect ramp-up / fade */
  openingWpm: number;
  closingWpm: number;
}

export interface AICoachAnalysis {
  headline: string;
  bottleneck: string;
  speedDeltaPotential: string;
  tips: string[];
  targetBigrams: string[];
  drillTitle: string;
  drillFocus: string;
  drillWords: string[];
  generatedAt: number;
  provider: AIProvider;
  model: string;
}
