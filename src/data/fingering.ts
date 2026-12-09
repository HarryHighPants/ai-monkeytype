import { ENGLISH_200, ENGLISH_DRILL_POOL } from './words';

export type FingerId =
  | 'L-pinky'
  | 'L-ring'
  | 'L-mid'
  | 'L-idx'
  | 'R-idx'
  | 'R-mid'
  | 'R-ring'
  | 'R-pinky';

export interface FingerInfo {
  id: FingerId;
  short: string;
  label: string;
  hand: 'L' | 'R';
  color: string;
}

export const FINGERS: Record<FingerId, FingerInfo> = {
  'L-pinky': { id: 'L-pinky', short: 'L Pky', label: 'Left Pinky', hand: 'L', color: '#e08e99' },
  'L-ring': { id: 'L-ring', short: 'L Rng', label: 'Left Ring', hand: 'L', color: '#f0b68a' },
  'L-mid': { id: 'L-mid', short: 'L Mid', label: 'Left Middle', hand: 'L', color: '#e8d48b' },
  'L-idx': { id: 'L-idx', short: 'L Idx', label: 'Left Index', hand: 'L', color: '#99b898' },
  'R-idx': { id: 'R-idx', short: 'R Idx', label: 'Right Index', hand: 'R', color: '#88c0d0' },
  'R-mid': { id: 'R-mid', short: 'R Mid', label: 'Right Middle', hand: 'R', color: '#a799e0' },
  'R-ring': { id: 'R-ring', short: 'R Rng', label: 'Right Ring', hand: 'R', color: '#d89ec4' },
  'R-pinky': { id: 'R-pinky', short: 'R Pky', label: 'Right Pinky', hand: 'R', color: '#e08e99' },
};

const STANDARD_KEY_FINGER: Record<string, FingerId> = {
  q: 'L-pinky', a: 'L-pinky', z: 'L-pinky',
  w: 'L-ring', s: 'L-ring', x: 'L-ring',
  e: 'L-mid', d: 'L-mid', c: 'L-mid',
  r: 'L-idx', f: 'L-idx', v: 'L-idx', t: 'L-idx', g: 'L-idx', b: 'L-idx',
  y: 'R-idx', h: 'R-idx', n: 'R-idx', u: 'R-idx', j: 'R-idx', m: 'R-idx',
  i: 'R-mid', k: 'R-mid',
  o: 'R-ring', l: 'R-ring',
  p: 'R-pinky',
};

interface AltRule {
  /** Override finger for index 0 and/or index 1 of the 2-letter combo */
  first?: FingerId;
  second?: FingerId;
  cue: string;
}

/**
 * Elite 130+ WPM QWERTY alt-fingering rules that convert vertical Same-Finger Bigrams
 * into smooth adjacent-finger rolls.
 */
export const ALT_FINGER_RULES: Record<string, AltRule> = {
  lo: { second: 'R-mid', cue: 'Use Right Ring on L → Right Middle on O (smooth roll)' },
  ol: { first: 'R-mid', cue: 'Use Right Middle on O → Right Ring on L (smooth roll)' },
  de: { first: 'L-idx', cue: 'Use Left Index on D → Left Middle on E (no vertical hop)' },
  ed: { second: 'L-idx', cue: 'Use Left Middle on E → Left Index on D (no vertical hop)' },
  ce: { first: 'L-idx', cue: 'Use Left Index on C → Left Middle on E (clean split)' },
  ec: { second: 'L-idx', cue: 'Use Left Middle on E → Left Index on C (clean split)' },
  un: { first: 'R-mid', cue: 'Use Right Middle on U → Right Index on N (smooth roll)' },
  nu: { second: 'R-mid', cue: 'Use Right Index on N → Right Middle on U (smooth roll)' },
  mu: { second: 'R-mid', cue: 'Use Right Index on M → Right Middle on U (split the tap)' },
  um: { first: 'R-mid', cue: 'Use Right Middle on U → Right Index on M (split the tap)' },
  rt: { first: 'L-mid', cue: 'Use Left Middle on R → Left Index on T (no stretch)' },
  tr: { second: 'L-mid', cue: 'Use Left Index on T → Left Middle on R (no stretch)' },
  ki: { second: 'R-ring', cue: 'Use Right Middle on K → Right Ring on I (avoid double-tap)' },
  ik: { first: 'R-ring', cue: 'Use Right Ring on I → Right Middle on K (avoid double-tap)' },
  ny: { second: 'R-mid', cue: 'Use Right Index on N → Right Middle on Y' },
  yn: { first: 'R-mid', cue: 'Use Right Middle on Y → Right Index on N' },
  my: { second: 'R-mid', cue: 'Use Right Index on M → Right Middle on Y' },
  gr: { second: 'L-mid', cue: 'Use Left Index on G → Left Middle on R' },
  rg: { first: 'L-mid', cue: 'Use Left Middle on R → Left Index on G' },
  fr: { second: 'L-mid', cue: 'Use Left Index on F → Left Middle on R' },
  rf: { first: 'L-mid', cue: 'Use Left Middle on R → Left Index on F' },
};

export interface LetterFingering {
  char: string;
  finger: FingerInfo;
  isAlt: boolean;
}

/**
 * Elite 3-letter left-hand roll overrides: when 'e' sits next to a left-index SFB
 * (like e-r-g in "energy", e-r-t in "certain", g-r-e in "great", f-r-e in "free"),
 * shifting 'e' to Left Ring frees Left Middle for 'r' — turning it into a 3-finger roll!
 */
const ALT_TRIGRAM_RULES: Record<string, [FingerId, FingerId, FingerId]> = {
  // Left-hand 3-finger rolls (Ring -> Middle -> Index)
  erg: ['L-ring', 'L-mid', 'L-idx'],
  ert: ['L-ring', 'L-mid', 'L-idx'],
  erf: ['L-ring', 'L-mid', 'L-idx'],
  erv: ['L-ring', 'L-mid', 'L-idx'],
  gre: ['L-idx', 'L-mid', 'L-ring'],
  tre: ['L-idx', 'L-mid', 'L-ring'],
  fre: ['L-idx', 'L-mid', 'L-ring'],
  // Right-hand mirror rolls (Index -> Middle -> Ring)
  uni: ['R-mid', 'R-idx', 'R-ring'],
  inu: ['R-ring', 'R-idx', 'R-mid'],
  ium: ['R-ring', 'R-mid', 'R-idx'],
};

/**
 * Computes per-letter fingering for a word, applying elite alt-fingering overrides
 * for 3-letter rolls and 2-letter SFBs without creating adjacent finger collisions.
 */
export function getWordFingering(word: string, targetCombo?: string): LetterFingering[] {
  const lower = word.toLowerCase();
  const fingerIds: FingerId[] = lower.split('').map(
    (ch) => STANDARD_KEY_FINGER[ch] ?? 'R-idx'
  );
  const isAlt: boolean[] = lower.split('').map(() => false);

  // 1. Apply 3-letter roll overrides first (e.g. e-r-g in "energy": L-ring -> L-mid -> L-idx)
  for (let i = 0; i < lower.length - 2; i++) {
    const tri = lower.slice(i, i + 3);
    const triRule = ALT_TRIGRAM_RULES[tri];
    if (!triRule) continue;
    // Check outer boundaries so we don't collide with letters outside the trigram
    if (i > 0 && fingerIds[i - 1] === triRule[0]) continue;
    if (i + 3 < lower.length && fingerIds[i + 3] === triRule[2]) continue;

    for (let k = 0; k < 3; k++) {
      if (fingerIds[i + k] !== triRule[k]) {
        fingerIds[i + k] = triRule[k];
        isAlt[i + k] = true;
      }
    }
  }

  // 2. Apply 2-letter SFB alt-fingering rules with neighbor collision guards
  for (let i = 0; i < lower.length - 1; i++) {
    if (isAlt[i] || isAlt[i + 1]) continue;
    const pair = lower.slice(i, i + 2);
    const rule = ALT_FINGER_RULES[pair];
    if (!rule) continue;

    // Ergonomic guard: skip Pinky(P) -> Middle(O) claw stretch (e.g. "polish", "policy")
    if (pair === 'ol' && i > 0 && lower[i - 1] === 'p') continue;
    if (pair === 'lo' && i + 2 < lower.length && lower[i + 2] === 'p') continue;

    const tryApply = (pos: number, nextFinger: FingerId) => {
      // Never apply an alt-finger if it creates a NEW same-finger bigram with an adjacent key
      // (e.g. R-ring on 'i' in "like" would collide with 'l'; L-mid on 'r' in "there" collides with 'e')
      if (pos > 0 && fingerIds[pos - 1] === nextFinger) return;
      if (pos + 1 < lower.length && fingerIds[pos + 1] === nextFinger) return;
      fingerIds[pos] = nextFinger;
      isAlt[pos] = true;
    };

    const isTarget = !targetCombo || pair === targetCombo.toLowerCase();
    if (isTarget || rule) {
      if (rule.first) tryApply(i, rule.first);
      if (rule.second) tryApply(i + 1, rule.second);
    }
  }

  return word.split('').map((char, idx) => ({
    char,
    finger: FINGERS[fingerIds[idx]],
    isAlt: isAlt[idx],
  }));
}

export function getFingerFixCue(combo: string): string {
  const rule = ALT_FINGER_RULES[combo.toLowerCase()];
  if (rule) return rule.cue;
  const f1 = FINGERS[STANDARD_KEY_FINGER[combo[0]?.toLowerCase()] ?? 'L-idx'];
  const f2 = FINGERS[STANDARD_KEY_FINGER[combo[1]?.toLowerCase()] ?? 'R-idx'];
  return `Go slow & clean: ${f1.label} on ${combo[0]?.toUpperCase()} → ${f2.label} on ${combo[1]?.toUpperCase()}`;
}

/**
 * Builds a focused Finger Fix drill where each real high-frequency word
 * repeats 3 times in a row (e.g. "old old old look look look") so you can
 * nail the new finger motion consecutively before moving to the next word.
 */
export function buildFingerFixWords(combo: string, uniqueWords = 7): string[] {
  const target = combo.toLowerCase();
  const from200 = Array.from(new Set(ENGLISH_200)).filter((w) => w.includes(target));
  const fromPool = ENGLISH_DRILL_POOL.filter(
    (w) => w.includes(target) && w.length <= 7 && !from200.includes(w)
  );
  const pool = [...from200, ...fromPool];
  const source = pool.length > 0 ? pool : Array.from(new Set(ENGLISH_200));

  // Shuffle source slightly for variety while favoring short English 200 words
  const picked: string[] = [];
  const used = new Set<string>();
  for (let i = 0; i < uniqueWords && picked.length < uniqueWords; i++) {
    const candidates = source.filter((w) => !used.has(w));
    const list = candidates.length > 0 ? candidates : source;
    const word = list[Math.floor(Math.random() * Math.min(list.length, 16))];
    used.add(word);
    picked.push(word);
  }

  // Repeat each word 3x in a row for consecutive muscle-memory reps
  const out: string[] = [];
  for (const w of picked) {
    out.push(w, w, w);
  }
  return out;
}
