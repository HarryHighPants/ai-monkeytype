import type { AISettings, RunTelemetry } from '../types';

const HISTORY_KEY = 'keyspark_run_history_v1';
const SETTINGS_KEY = 'keyspark_ai_settings_v1';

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
  const existing = loadHistory();
  const updated = [run, ...existing].slice(0, 250);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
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
