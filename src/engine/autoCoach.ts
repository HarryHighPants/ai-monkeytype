import { ENGLISH_200, expandDrillWords, generateStandardWords } from '../data/words';
import { getExpectedBigramMs } from '../data/bigramBaseline';
import type { RunTelemetry, TestMode } from '../types';

export type FocusGoal = 'accuracy' | 'burst' | 'flow' | 'read-ahead' | 'pb-hunt' | 'baseline';

export interface DrillPrescription {
  id: string;
  goal: FocusGoal;
  badge: string;
  cue: string;
  reason: string;
  sessionStep?: string;
  mode: TestMode;
  durationSec: number;
  wordLimit?: number;
  strictAccuracy: boolean;
  stopOnWord?: boolean;
  readAheadMode?: boolean;
  showFingerGuide?: boolean;
  fingerFixCombo?: string;
  paceWpm?: number;
  drillLabel?: string;
  words: string[];
  targetBigrams?: string[];
}

export interface FatigueStatus {
  level: 'fresh' | 'breather' | 'stop';
  title: string;
  message: string;
  comeBackAt?: string;
  recommendedRestSec: number;
  sessionRuns: number;
  sessionPeakWpm: number;
}

function formatComeBackTime(minutesFromNow: number): string {
  const target = new Date(Date.now() + minutesFromNow * 60 * 1000);
  if (target.getHours() >= 22 || target.getHours() < 5) {
    return 'tomorrow morning (sleep locks in your speed)';
  }
  return target.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

const UNIQUE_200 = Array.from(new Set(ENGLISH_200));

/**
 * Initial clean 15s baseline prescription when opening the app.
 */
const SESSION_TARGET_RUNS = 12;

/**
 * Generates a crisp, plain-English 1-line review of the run you just finished.
 */
export function summarizeRun(run: RunTelemetry, isNewPB: boolean): string {
  if (isNewPB) {
    return `New 15s PB! ${run.wpm} WPM at ${run.accuracy}% accuracy — locked in.`;
  }

  const rawGap = Math.max(0, run.rawWpm - run.wpm);
  if (rawGap >= 12 || run.backspaces >= 4) {
    return `Raw was ${run.rawWpm} WPM — ${run.backspaces} backspaces and slips cost you ~${rawGap} WPM.`;
  }

  if (run.accuracy < 95) {
    return `Speed was there (${run.rawWpm} raw), but ${run.accuracy}% accuracy dragged down your score.`;
  }

  const wordGap = run.avgWordTransitionMs ?? run.avgIkiMs;
  if (run.avgIkiMs > 0 && wordGap >= run.avgIkiMs * 1.35) {
    return `Clean ${run.accuracy}% run — tiny pauses between words (${wordGap}ms vs ${run.avgIkiMs}ms per key).`;
  }

  if (run.slowestBigrams.length >= 2) {
    const top2 = run.slowestBigrams
      .slice(0, 2)
      .map((b) => `"${b.bigram}" (${b.avgMs}ms)`)
      .join(' & ');
    return `Solid ${run.accuracy}% run — slowest spots were ${top2}.`;
  }

  return `Clean ${run.wpm} WPM at ${run.accuracy}% accuracy — smooth rhythm.`;
}

export function createInitialPrescription(): DrillPrescription {
  return {
    id: `init-${Date.now()}`,
    goal: 'baseline',
    badge: 'Warm Up',
    cue: 'Type normally — stay relaxed',
    reason: 'Waking up your hands before the interleaved drills.',
    sessionStep: `Run 1 of ${SESSION_TARGET_RUNS}`,
    mode: '15s-standard',
    durationSec: 15,
    strictAccuracy: false,
    words: generateStandardWords(75),
  };
}

/**
 * Aggregates persistent slow bigrams across your last 15 runs (multi-day memory)
 * so recurring bottlenecks stay targeted across sessions until they speed up.
 */
export function getPersistentWeakBigrams(history: RunTelemetry[]): string[] {
  const scores = new Map<string, { totalExcess: number; hits: number }>();
  const sample = history.slice(0, 15);
  for (const run of sample) {
    for (const bg of run.slowestBigrams.slice(0, 5)) {
      const expected = bg.expectedMs ?? getExpectedBigramMs(bg.bigram, run.avgIkiMs || 110);
      const excess = bg.excessMs ?? bg.avgMs - expected;
      // Only flag bigrams where YOU are genuinely slower than biomechanical expectation (+20ms)
      if (excess < 20) continue;
      const cur = scores.get(bg.bigram) ?? { totalExcess: 0, hits: 0 };
      cur.totalExcess += excess;
      cur.hits += 1;
      scores.set(bg.bigram, cur);
    }
  }
  return Array.from(scores.entries())
    .sort((a, b) => {
      if (b[1].hits !== a[1].hits) return b[1].hits - a[1].hits;
      return b[1].totalExcess / b[1].hits - a[1].totalExcess / a[1].hits;
    })
    .slice(0, 4)
    .map(([bg]) => bg);
}

/**
 * Detects neural fatigue, error-consolidation slumps, or session-length limits
 * based on runs from the current session (within the last 20 minutes).
 */
export function detectFatigue(history: RunTelemetry[]): FatigueStatus {
  const now = Date.now();
  const SESSION_WINDOW_MS = 30 * 60 * 1000;
  const sessionRuns = history.filter((r) => now - r.timestamp <= SESSION_WINDOW_MS);

  if (sessionRuns.length === 0) {
    return {
      level: 'fresh',
      title: 'Fresh',
      message: '',
      recommendedRestSec: 10,
      sessionRuns: 0,
      sessionPeakWpm: 0,
    };
  }

  const sessionPeakWpm = Math.max(...sessionRuns.map((r) => r.wpm));
  const recentPeakWpm = Math.max(...history.slice(0, 30).map((r) => r.wpm));
  const benchmarkWpm = Math.max(sessionPeakWpm, recentPeakWpm);

  // 1. Optimal daily session cap: 12 focused runs (~10-12 min), then stop & consolidate
  if (sessionRuns.length >= SESSION_TARGET_RUNS) {
    const comeBackAt = formatComeBackTime(30);
    return {
      level: 'stop',
      title: 'Session Complete — Bank Your Gains',
      message: `You finished all ${SESSION_TARGET_RUNS} runs (peak ${benchmarkWpm} WPM). Stopping while sharp lets rest & sleep lock in faster muscle memory.`,
      comeBackAt,
      recommendedRestSec: 0,
      sessionRuns: sessionRuns.length,
      sessionPeakWpm: benchmarkWpm,
    };
  }

  // 2. Two consecutive low-accuracy runs (< 94%): stop encoding sloppy timings
  if (sessionRuns.length >= 2) {
    const [r0, r1] = sessionRuns;
    if (r0.accuracy < 94 && r1.accuracy < 94) {
      return {
        level: 'breather',
        title: 'Take a Break — Accuracy Dropping',
        message: `Two messy runs in a row (${r1.accuracy}% → ${r0.accuracy}%). Practicing while sloppy makes it stick — shake out your hands for 15s or stop until ${formatComeBackTime(25)}.`,
        comeBackAt: formatComeBackTime(25),
        recommendedRestSec: 15,
        sessionRuns: sessionRuns.length,
        sessionPeakWpm: benchmarkWpm,
      };
    }
  }

  // 3. Speed crash on 15s standard runs (don't let short 10w bursts mask 15s endurance fade,
  //    and never penalize deliberately slower Accuracy / Flow / Look-Ahead drills!)
  const standard15Session = sessionRuns.filter((r) => r.mode === '15s-standard');
  const pb15 = Math.max(
    0,
    ...history.filter((r) => r.mode === '15s-standard').map((r) => r.wpm)
  );
  if (standard15Session.length >= 2 && pb15 >= 60) {
    const [s0, s1] = standard15Session;
    const avgLast2 = (s0.wpm + s1.wpm) / 2;
    // Trigger if your last 2 standard 15s runs are both >10% below your 15s PB
    if (s0.wpm < pb15 * 0.9 && s1.wpm < pb15 * 0.9) {
      const comeBackAt = formatComeBackTime(30);
      return {
        level: 'stop',
        title: 'You’re Fatigued — Stop Here',
        message: `Your last two 15s runs (${s1.wpm} & ${s0.wpm} WPM, avg ${Math.round(avgLast2)}) are well below your ${pb15} WPM PB. Stop while sharp so rest locks in your speed.`,
        comeBackAt,
        recommendedRestSec: 15,
        sessionRuns: sessionRuns.length,
        sessionPeakWpm: Math.max(benchmarkWpm, pb15),
      };
    }
  }

  return {
    level: 'fresh',
    title: 'Fresh',
    message: '',
    recommendedRestSec: 10,
    sessionRuns: sessionRuns.length,
    sessionPeakWpm: benchmarkWpm,
  };
}

/**
 * Automatically chooses the highest-leverage next drill using ONLY English 200
 * words so every rep transfers 1-to-1 to Monkeytype's 15s speed test.
 */
export function prescribeNextDrill(
  lastRun: RunTelemetry,
  recentHistory: RunTelemetry[]
): DrillPrescription {
  const now = Date.now();
  const SESSION_WINDOW_MS = 30 * 60 * 1000;
  const sessionCount = recentHistory.filter(
    (r) => now - r.timestamp <= SESSION_WINDOW_MS
  ).length;
  const nextRunNum = Math.min(SESSION_TARGET_RUNS, sessionCount + 1);
  const sessionStep = `Run ${nextRunNum} of ${SESSION_TARGET_RUNS}`;

  const rawGap = Math.max(0, lastRun.rawWpm - lastRun.wpm);
  const needsAccuracy =
    lastRun.accuracy < 96.5 || lastRun.backspaces >= 4 || rawGap >= 14;

  const pb15 = Math.max(
    0,
    ...recentHistory.filter((r) => r.mode === '15s-standard').map((r) => r.wpm)
  );
  const targetPace = pb15 > 0 ? pb15 + 4 : undefined;

  // Phase 1: Warm-up (Run 2) — calm, clean English 200
  if (nextRunNum === 2) {
    return {
      id: `warmup2-${Date.now()}`,
      goal: 'baseline',
      badge: 'Warm Up',
      cue: 'Smooth and clean — wake up your hands',
      reason: 'Second warm-up run before interleaved speed work.',
      sessionStep,
      mode: '15s-standard',
      durationSec: 15,
      strictAccuracy: false,
      words: generateStandardWords(75),
    };
  }

  // Phase 3: PB Peak Window (Runs 10–12) — cash in while primed!
  if (nextRunNum >= 10) {
    return {
      id: `pb-${Date.now()}`,
      goal: 'pb-hunt',
      badge: 'Go For PB',
      cue: targetPace
        ? `Stay ahead of the ghost line (${targetPace} wpm)`
        : 'Go fast and stay smooth',
      reason: 'Final peak window — put your drills to work on 15s.',
      sessionStep,
      mode: '15s-standard',
      durationSec: 15,
      strictAccuracy: false,
      paceWpm: targetPace,
      words: generateStandardWords(75),
    };
  }

  // Phase 2 (Runs 3–9): Interleaved Core Training — never repeat the same drill twice!
  if (needsAccuracy && lastRun.drillLabel !== 'Accuracy' && lastRun.mode !== '10w-burst') {
    const errorChars = lastRun.topErrors.map((e) => e.expected).slice(0, 4);
    const errorWords = lastRun.slowestWords
      .filter((w) => w.hadError && UNIQUE_200.includes(w.word))
      .map((w) => w.word);
    const drillWords = pickEnglish200Drill(errorWords, [], errorChars, 45);

    return {
      id: `acc-${Date.now()}`,
      goal: 'accuracy',
      badge: 'Accuracy',
      cue: 'Slow down a touch — zero mistakes',
      reason: 'Clean hits will make you faster right away.',
      sessionStep,
      mode: '15s-ai-drill',
      durationSec: 15,
      strictAccuracy: true,
      stopOnWord: true,
      drillLabel: 'Accuracy',
      words: expandDrillWords(drillWords, 75),
    };
  }

  // Interleaved rotation across Runs 3–9: Flow -> Burst -> Look Ahead -> PB Check
  const slot = (nextRunNum - 3) % 4;
  const persistentBigrams = getPersistentWeakBigrams(recentHistory);

  if (slot === 0 && persistentBigrams.length > 0) {
    const topBigrams = persistentBigrams.slice(0, 3);
    const drillWords = pickEnglish200Drill([], topBigrams, [], 45);
    return {
      id: `flow-${Date.now()}`,
      goal: 'flow',
      badge: 'Smooth Flow',
      cue: 'Keep an even rhythm — no pauses between letters',
      reason: `Targeting your recurring weak combos (${topBigrams.join(', ')}).`,
      sessionStep,
      mode: '15s-ai-drill',
      durationSec: 15,
      strictAccuracy: false,
      drillLabel: `Flow: ${topBigrams.join(' · ')}`,
      words: expandDrillWords(drillWords, 75),
      targetBigrams: topBigrams,
    };
  }

  if (slot === 1) {
    return {
      id: `burst-${Date.now()}`,
      goal: 'burst',
      badge: 'Burst Speed',
      cue: 'Go all-out fast for 10 words',
      reason: 'Short bursts raise your top speed.',
      sessionStep,
      mode: '10w-burst',
      durationSec: 15,
      wordLimit: 10,
      strictAccuracy: false,
      words: generateStandardWords(10),
    };
  }

  if (slot === 2) {
    return {
      id: `readahead-${Date.now()}`,
      goal: 'read-ahead',
      badge: 'Look Ahead',
      cue: 'Read the next word while typing this one',
      reason: 'Looking ahead removes the tiny pauses between words.',
      sessionStep,
      mode: '15s-ai-drill',
      durationSec: 15,
      strictAccuracy: false,
      readAheadMode: true,
      drillLabel: 'Look Ahead',
      words: generateStandardWords(75),
    };
  }

  return {
    id: `sprint-${Date.now()}`,
    goal: 'pb-hunt',
    badge: 'Go For PB',
    cue: targetPace
      ? `Stay ahead of the ghost line (${targetPace} wpm)`
      : 'Look 1 word ahead — finish strong',
    reason: 'Mid-session 15s check-in.',
    sessionStep,
    mode: '15s-standard',
    durationSec: 15,
    strictAccuracy: false,
    paceWpm: targetPace,
    words: generateStandardWords(75),
  };
}

/**
 * Picks ONLY high-frequency English 200 words (favoring 3–6 letters) that
 * densely contain the target bigrams, slow words, or mistyped characters.
 */
function pickEnglish200Drill(
  seedWords: string[],
  targetBigrams: string[],
  targetChars: string[],
  count: number
): string[] {
  const scored = UNIQUE_200.map((word) => {
    let score = 0;
    if (seedWords.includes(word)) score += 6;
    for (const bg of targetBigrams) {
      if (word.includes(bg)) score += 5;
    }
    for (const ch of targetChars) {
      if (ch.length === 1 && word.includes(ch)) score += 2;
    }
    // Favor punchy 2-6 letter English 200 words for 115+ WPM sprint transfer
    if (word.length <= 6) score += 2;
    return { word, score };
  });

  const matching = scored
    .filter((s) => s.score > 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 32)
    .map((s) => s.word);

  const flowAnchors = generateStandardWords(15);
  const combined = [...seedWords, ...matching];

  if (combined.length < 8) {
    return generateStandardWords(count);
  }

  const out: string[] = [];
  let prev = '';
  for (let i = 0; i < count; i++) {
    const pool = i % 4 === 3 ? flowAnchors : combined;
    let pick = pool[Math.floor(Math.random() * pool.length)];
    let tries = 0;
    while (pick === prev && tries < 6) {
      pick = pool[Math.floor(Math.random() * pool.length)];
      tries++;
    }
    out.push(pick);
    prev = pick;
  }

  return out;
}
