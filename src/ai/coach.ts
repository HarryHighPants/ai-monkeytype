import type { AICoachAnalysis, AISettings, RunTelemetry } from '../types';

const SYSTEM_PROMPT = `You are an elite competitive speed-typing coach specializing in the Monkeytype 15-second English 200 speed test.
Your goal is to help the user break their 15-second WPM personal best by analyzing their exact millisecond keystroke telemetry.

You understand:
- 15-second sprint dynamics: fast opening burst (seconds 1-3), sustaining rhythm without mid-run panic, and avoiding backspace spirals.
- Bigram fluidity: same-finger bigrams (SFBs like "ed", "de", "ce", "lo", "un"), awkward hand alternations, and slow transitions above the user's average IKI.
- Accuracy vs. raw speed tradeoffs: when raw WPM is much higher than net WPM, backspace discipline and precision unlock huge immediate WPM gains.
- Word-level transfer: drills should use real, high-frequency English words (heavy overlap with Monkeytype English 200/1k) that densely pack the user's weak bigrams and mistyped patterns so improvements immediately transfer to standard 15s tests.

Always respond with VALID JSON matching this exact schema (no markdown fences, no extra text):
{
  "headline": "Short punchy 5-10 word summary of this run",
  "bottleneck": "2-3 sentence diagnosis of the #1 factor holding back their 15s WPM, citing their exact numbers/bigrams",
  "speedDeltaPotential": "e.g. +7 to +11 WPM",
  "tips": [
    "Specific actionable tip 1 referencing their telemetry",
    "Specific actionable tip 2",
    "Specific actionable tip 3"
  ],
  "targetBigrams": ["th", "er", "in"],
  "drillTitle": "Short 2-4 word drill name",
  "drillFocus": "One sentence explaining what this custom 15s drill targets",
  "drillWords": ["40 lowercase real English words targeting those exact weak bigrams and words"]
}`;

function buildTelemetryPrompt(
  run: RunTelemetry,
  recentHistory: RunTelemetry[],
  customFocus?: string
): string {
  const recentRuns = recentHistory.slice(0, 6).map((r) => ({
    wpm: r.wpm,
    rawWpm: r.rawWpm,
    accuracy: r.accuracy,
    consistency: r.consistency,
    backspaces: r.backspaces,
    mode: r.mode,
    slowBigrams: r.slowestBigrams.slice(0, 4).map((b) => `${b.bigram}(${b.avgMs}ms)`),
  }));

  const payload = {
    currentRun: {
      mode: run.mode,
      durationSec: run.durationSec,
      wpm: run.wpm,
      rawWpm: run.rawWpm,
      accuracy: run.accuracy,
      consistency: run.consistency,
      avgIkiMs: run.avgIkiMs,
      opening3sWpm: run.openingWpm,
      closing3sWpm: run.closingWpm,
      backspaces: run.backspaces,
      correctChars: run.correctChars,
      incorrectChars: run.incorrectChars,
      extraChars: run.extraChars,
      missedChars: run.missedChars,
      wordsCompleted: run.wordsCompleted,
      slowestBigrams: run.slowestBigrams,
      fastestBigrams: run.fastestBigrams,
      slowestWords: run.slowestWords,
      topErrors: run.topErrors,
      perSecondRawWpm: run.timeline.map((s) => s.rawWpm),
    },
    recentHistory: recentRuns,
    ...(customFocus ? { userRequest: customFocus } : {}),
  };

  return `Analyze this 15-second Monkeytype typing run and generate a targeted coaching report + 40-word custom speed drill.\n\nTelemetry JSON:\n${JSON.stringify(payload, null, 2)}`;
}

function parseCoachJson(
  rawText: string,
  provider: AISettings['provider'],
  model: string
): AICoachAnalysis {
  // Strip accidental markdown code fences if a model emits them
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);

  const drillWords: string[] = Array.isArray(parsed.drillWords)
    ? parsed.drillWords
        .map((w: unknown) => String(w).trim().toLowerCase().replace(/[^a-z'-]/g, ''))
        .filter((w: string) => w.length > 0)
    : [];

  return {
    headline: String(parsed.headline || '15s Sprint Analysis'),
    bottleneck: String(parsed.bottleneck || 'Focus on smoother bigram transitions and cleaner accuracy.'),
    speedDeltaPotential: String(parsed.speedDeltaPotential || '+5 to +10 WPM'),
    tips: Array.isArray(parsed.tips)
      ? parsed.tips.map((t: unknown) => String(t)).slice(0, 4)
      : [],
    targetBigrams: Array.isArray(parsed.targetBigrams)
      ? parsed.targetBigrams.map((b: unknown) => String(b).toLowerCase()).slice(0, 6)
      : [],
    drillTitle: String(parsed.drillTitle || 'Targeted Speed Drill'),
    drillFocus: String(parsed.drillFocus || 'Targets your slowest transitions from this run.'),
    drillWords,
    generatedAt: Date.now(),
    provider,
    model,
  };
}

export function hasConfiguredApiKey(settings: AISettings): boolean {
  if (settings.provider === 'antigravity') {
    return true;
  }
  if (settings.provider === 'gemini') {
    return settings.geminiApiKey.trim().length > 0;
  }
  return settings.openaiApiKey.trim().length > 0;
}

export async function syncRunsToBridge(
  latestRun: RunTelemetry,
  history: RunTelemetry[]
): Promise<boolean> {
  try {
    const res = await fetch('/api/runs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        updatedAt: Date.now(),
        latestRun,
        recentRuns: history.slice(0, 15),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAntigravityPlan(): Promise<AICoachAnalysis | null> {
  try {
    const res = await fetch(`/api/coach-plan?t=${Date.now()}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.plan) return null;
    const p = data.plan;
    return {
      headline: String(p.headline || 'Antigravity 15s Coaching Plan'),
      bottleneck: String(p.bottleneck || ''),
      speedDeltaPotential: String(p.speedDeltaPotential || '+5 to +10 WPM'),
      tips: Array.isArray(p.tips) ? p.tips.map(String) : [],
      targetBigrams: Array.isArray(p.targetBigrams) ? p.targetBigrams.map(String) : [],
      drillTitle: String(p.drillTitle || 'Antigravity Custom 15s Drill'),
      drillFocus: String(p.drillFocus || ''),
      drillWords: Array.isArray(p.drillWords) ? p.drillWords.map(String) : [],
      generatedAt: Number(p.generatedAt || Date.now()),
      provider: 'antigravity',
      model: 'Antigravity Coach',
    };
  } catch {
    return null;
  }
}

export async function saveCoachRequest(note: string, runId: string): Promise<boolean> {
  try {
    const res = await fetch('/api/coach-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note, runId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function analyzeRunWithAI(
  run: RunTelemetry,
  recentHistory: RunTelemetry[],
  settings: AISettings,
  customFocus?: string
): Promise<AICoachAnalysis> {
  const userPrompt = buildTelemetryPrompt(run, recentHistory, customFocus);

  if (settings.provider === 'gemini') {
    const apiKey = settings.geminiApiKey.trim();
    if (!apiKey) {
      throw new Error('Missing Gemini API key. Click "AI Settings" to add your key.');
    }
    const model = settings.geminiModel.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `Gemini API error (${res.status}): ${extractErrorMessage(errBody) || res.statusText}`
      );
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return parseCoachJson(text, 'gemini', model);
  }

  // OpenAI path
  const apiKey = settings.openaiApiKey.trim();
  if (!apiKey) {
    throw new Error('Missing OpenAI API key. Click "AI Settings" to add your key.');
  }
  const model = settings.openaiModel.trim() || 'gpt-4o-mini';

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(
      `OpenAI API error (${res.status}): ${extractErrorMessage(errBody) || res.statusText}`
    );
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenAI returned an empty response.');
  }
  return parseCoachJson(text, 'openai', model);
}

function extractErrorMessage(body: string): string {
  try {
    const parsed = JSON.parse(body);
    return parsed?.error?.message || parsed?.message || '';
  } catch {
    return body.slice(0, 180);
  }
}
