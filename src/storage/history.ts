import type {
  AISettings,
  AllTimeBigramStat,
  AllTimeWordStat,
  RunTelemetry,
} from '../types';

const HISTORY_KEY = 'keyspark_run_history_v1';
const SETTINGS_KEY = 'keyspark_ai_settings_v1';
const ALLTIME_WORDS_KEY = 'keyspark_alltime_words_v1';
const ALLTIME_BIGRAMS_KEY = 'keyspark_alltime_bigrams_v1';
const WORD_GRIND_BESTS_KEY = 'keyspark_word_grind_bests_v1';

export const DEFAULT_SETTINGS: AISettings = {
  provider: 'antigravity',
  geminiApiKey: import.meta.env.VITE_GEMINI_API_KEY ?? '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: import.meta.env.VITE_OPENAI_API_KEY ?? '',
  openaiModel: 'gpt-4o-mini',
  autoAnalyze: true,
  soundEnabled: false,
};

export function loadHistory(): RunTelemetry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRun(run: RunTelemetry): RunTelemetry[] {
  // Fold full word & bigram arrays into the persistent all-time maps first,
  // then strip those bulky arrays from the run history entry to keep localStorage tiny.
  updateAllTimeStats(run);
  const { allWords: _w, allBigrams: _b, ...compactRun } = run;
  const existing = loadHistory();
  const updated = [compactRun, ...existing].slice(0, 250);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
  localStorage.removeItem(ALLTIME_WORDS_KEY);
  localStorage.removeItem(ALLTIME_BIGRAMS_KEY);
}

export function loadAllTimeWords(): Record<string, AllTimeWordStat> {
  try {
    const raw = localStorage.getItem(ALLTIME_WORDS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, AllTimeWordStat>;
  } catch {
    return {};
  }
}

export function loadAllTimeBigrams(): Record<string, AllTimeBigramStat> {
  try {
    const raw = localStorage.getItem(ALLTIME_BIGRAMS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, AllTimeBigramStat>;
  } catch {
    return {};
  }
}

export function loadWordGrindBests(): Record<string, number> {
  try {
    const raw = localStorage.getItem(WORD_GRIND_BESTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}

export function saveWordGrindBest(word: string, wpm: number): Record<string, number> {
  const map = loadWordGrindBests();
  const key = word.toLowerCase();
  if (!map[key] || wpm > map[key]) {
    map[key] = wpm;
    try {
      localStorage.setItem(WORD_GRIND_BESTS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
  return map;
}

function updateAllTimeStats(run: RunTelemetry): void {
  if (run.allWords && run.allWords.length > 0) {
    const map = loadAllTimeWords();
    for (const w of run.allWords) {
      const key = w.word.toLowerCase();
      const prev = map[key];
      const expected = w.expectedWpm ?? w.wpm;
      const delta = w.wpmDelta ?? w.wpm - expected;
      if (!prev) {
        map[key] = {
          word: key,
          count: 1,
          avgWpm: w.wpm,
          avgExpectedWpm: expected,
          avgDelta: delta,
          errors: w.hadError ? 1 : 0,
        };
      } else {
        const nextCount = prev.count + 1;
        const avgWpm = Math.round((prev.avgWpm * prev.count + w.wpm) / nextCount);
        const avgExpectedWpm = Math.round(
          (prev.avgExpectedWpm * prev.count + expected) / nextCount
        );
        map[key] = {
          word: key,
          count: nextCount,
          avgWpm,
          avgExpectedWpm,
          avgDelta: avgWpm - avgExpectedWpm,
          errors: prev.errors + (w.hadError ? 1 : 0),
        };
      }
    }
    try {
      localStorage.setItem(ALLTIME_WORDS_KEY, JSON.stringify(map));
    } catch {
      // ignore quota errors
    }
  }

  if (run.allBigrams && run.allBigrams.length > 0) {
    const map = loadAllTimeBigrams();
    for (const b of run.allBigrams) {
      const key = b.bigram.toLowerCase();
      const prev = map[key];
      const expected = b.expectedMs ?? b.avgMs;
      if (!prev) {
        map[key] = {
          bigram: key,
          count: b.count,
          avgMs: b.avgMs,
          avgExpectedMs: expected,
          avgExcessMs: b.avgMs - expected,
        };
      } else {
        const nextCount = prev.count + b.count;
        const avgMs = Math.round(
          (prev.avgMs * prev.count + b.avgMs * b.count) / nextCount
        );
        const avgExpectedMs = Math.round(
          (prev.avgExpectedMs * prev.count + expected * b.count) / nextCount
        );
        map[key] = {
          bigram: key,
          count: nextCount,
          avgMs,
          avgExpectedMs,
          avgExcessMs: avgMs - avgExpectedMs,
        };
      }
    }
    try {
      localStorage.setItem(ALLTIME_BIGRAMS_KEY, JSON.stringify(map));
    } catch {
      // ignore quota errors
    }
  }
}

export function getPersonalBest(history: RunTelemetry[], durationSec = 15): number {
  const matching =
    durationSec === 15
      ? history.filter((r) => r.mode === '15s-standard')
      : history.filter((r) => r.durationSec === durationSec);
  if (matching.length === 0) return 0;
  return Math.max(...matching.map((r) => r.wpm));
}

const CONSUMED_PLAN_KEY = 'keyspark_consumed_plan_at_v1';

export function loadConsumedPlanAt(): number {
  try {
    return Number(localStorage.getItem(CONSUMED_PLAN_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

export function saveConsumedPlanAt(ts: number): void {
  try {
    localStorage.setItem(CONSUMED_PLAN_KEY, String(ts));
  } catch {
    // ignore
  }
}

const COMEBACK_UNTIL_KEY = 'keyspark_comeback_until_v1';
const LAST_MODE_KEY = 'keyspark_last_mode_v1';
const LAST_COMBO_KEY = 'keyspark_last_combo_v1';
const LAST_GRIND_WORD_KEY = 'keyspark_last_grind_word_v1';

export type PersistedMode =
  | '15s-standard'
  | '10w-burst'
  | '30s-standard'
  | 'finger-fix'
  | 'word-grind'
  | 'weak-words';

export function loadLastMode(): PersistedMode {
  try {
    const val = localStorage.getItem(LAST_MODE_KEY);
    if (
      val === '15s-standard' ||
      val === '10w-burst' ||
      val === '30s-standard' ||
      val === 'finger-fix' ||
      val === 'word-grind' ||
      val === 'weak-words'
    ) {
      return val;
    }
    return '15s-standard';
  } catch {
    return '15s-standard';
  }
}

export function saveLastMode(mode: PersistedMode): void {
  try {
    localStorage.setItem(LAST_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadLastCombo(): string {
  try {
    return localStorage.getItem(LAST_COMBO_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastCombo(combo: string): void {
  try {
    localStorage.setItem(LAST_COMBO_KEY, combo);
  } catch {
    // ignore
  }
}

export function loadLastGrindWord(): string {
  try {
    return localStorage.getItem(LAST_GRIND_WORD_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastGrindWord(word: string): void {
  try {
    localStorage.setItem(LAST_GRIND_WORD_KEY, word);
  } catch {
    // ignore
  }
}

export function loadComebackUntil(): number {
  try {
    const val = Number(localStorage.getItem(COMEBACK_UNTIL_KEY) || '0') || 0;
    return val > Date.now() ? val : 0;
  } catch {
    return 0;
  }
}

export function saveComebackUntil(ts: number): void {
  try {
    if (ts <= 0) {
      localStorage.removeItem(COMEBACK_UNTIL_KEY);
    } else {
      localStorage.setItem(COMEBACK_UNTIL_KEY, String(ts));
    }
  } catch {
    // ignore
  }
}

export function loadSettings(): AISettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      // Fall back to env vars if user hasn't saved keys in localStorage yet
      geminiApiKey: parsed.geminiApiKey || DEFAULT_SETTINGS.geminiApiKey,
      openaiApiKey: parsed.openaiApiKey || DEFAULT_SETTINGS.openaiApiKey,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AISettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}
