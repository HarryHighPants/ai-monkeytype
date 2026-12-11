/**
 * QWERTY biomechanical bigram difficulty model (calibrated to Aalto 136M-keystroke
 * typing research). Estimates the expected inter-keystroke time for any bigram
 * relative to a typist's personal average IKI, so we isolate *your* unique weak
 * spots instead of flagging combos (like "tv" or "ce") that are hard for everyone.
 */

interface KeyCoord {
  row: number; // 0 = top (qwerty), 1 = home (asdf), 2 = bottom (zxcv)
  col: number; // 0..9
  hand: 'L' | 'R';
  finger: number; // 0=L-pinky..3=L-idx, 4=R-idx..7=R-pinky
}

const KEY_COORDS: Record<string, KeyCoord> = {
  q: { row: 0, col: 0, hand: 'L', finger: 0 },
  w: { row: 0, col: 1, hand: 'L', finger: 1 },
  e: { row: 0, col: 2, hand: 'L', finger: 2 },
  r: { row: 0, col: 3, hand: 'L', finger: 3 },
  t: { row: 0, col: 4, hand: 'L', finger: 3 },
  y: { row: 0, col: 5, hand: 'R', finger: 4 },
  u: { row: 0, col: 6, hand: 'R', finger: 4 },
  i: { row: 0, col: 7, hand: 'R', finger: 5 },
  o: { row: 0, col: 8, hand: 'R', finger: 6 },
  p: { row: 0, col: 9, hand: 'R', finger: 7 },

  a: { row: 1, col: 0, hand: 'L', finger: 0 },
  s: { row: 1, col: 1, hand: 'L', finger: 1 },
  d: { row: 1, col: 2, hand: 'L', finger: 2 },
  f: { row: 1, col: 3, hand: 'L', finger: 3 },
  g: { row: 1, col: 4, hand: 'L', finger: 3 },
  h: { row: 1, col: 5, hand: 'R', finger: 4 },
  j: { row: 1, col: 6, hand: 'R', finger: 4 },
  k: { row: 1, col: 7, hand: 'R', finger: 5 },
  l: { row: 1, col: 8, hand: 'R', finger: 6 },

  z: { row: 2, col: 0, hand: 'L', finger: 0 },
  x: { row: 2, col: 1, hand: 'L', finger: 1 },
  c: { row: 2, col: 2, hand: 'L', finger: 2 },
  v: { row: 2, col: 3, hand: 'L', finger: 3 },
  b: { row: 2, col: 4, hand: 'L', finger: 3 },
  n: { row: 2, col: 5, hand: 'R', finger: 4 },
  m: { row: 2, col: 6, hand: 'R', finger: 4 },
};

/**
 * Returns the biomechanical difficulty multiplier for a 2-letter bigram
 * (1.0 = average typist speed on alternating-hand home-row bigrams).
 */
export function getBigramDifficultyMultiplier(bigram: string): number {
  if (bigram.length !== 2) return 1.0;
  const a = KEY_COORDS[bigram[0].toLowerCase()];
  const b = KEY_COORDS[bigram[1].toLowerCase()];
  if (!a || !b) return 1.0;

  // Same key double-tap (e.g. "ll", "ee", "tt")
  if (bigram[0].toLowerCase() === bigram[1].toLowerCase()) {
    return 1.24;
  }

  // Hand alternation (fastest biomechanically)
  if (a.hand !== b.hand) {
    // Slight extra cost if either key is pinky/bottom-row reach
    const reachPenalty =
      (a.row === 2 ? 0.04 : 0) +
      (b.row === 2 ? 0.04 : 0) +
      (a.finger === 0 || a.finger === 7 ? 0.04 : 0) +
      (b.finger === 0 || b.finger === 7 ? 0.04 : 0);
    return Number((0.92 + reachPenalty).toFixed(2));
  }

  const rowDiff = Math.abs(a.row - b.row);
  const colDiff = Math.abs(a.col - b.col);

  // Same-Finger Bigram (SFB)
  if (a.finger === b.finger) {
    if (rowDiff === 2) {
      // Brutal 2-row jump (e.g. "tv", "ce", "ec", "un", "my", "br")
      return colDiff > 0 ? 1.78 : 1.65;
    }
    if (rowDiff === 1) {
      // 1-row SFB (e.g. "de", "ed", "lo", "ol", "ki", "fr", "ju")
      return colDiff > 0 ? 1.48 : 1.38;
    }
    // Lateral same-finger stretch (e.g. "rt", "fg", "hj", "vb")
    return 1.36;
  }

  // Same-hand different fingers: inward rolls are faster than outward/scissors
  const isInwardRoll =
    (a.hand === 'L' && b.finger > a.finger) ||
    (a.hand === 'R' && b.finger < a.finger);

  if (rowDiff === 0) {
    return isInwardRoll ? 0.96 : 1.06;
  }
  if (rowDiff === 1) {
    return isInwardRoll ? 1.08 : 1.18;
  }
  // 2-row scissor on same hand (e.g. "cr", "ex", "mi", "no")
  return isInwardRoll ? 1.26 : 1.35;
}

/**
 * Expected ms for a bigram given a typist's personal average IKI.
 */
export function getExpectedBigramMs(bigram: string, avgIkiMs: number): number {
  const base = Math.max(60, avgIkiMs);
  return Math.round(base * getBigramDifficultyMultiplier(bigram));
}

/**
 * Expected WPM for an entire word using the average expected inter-keystroke
 * interval across all (word.length - 1) consecutive bigrams inside the word.
 * This keeps 2-letter words ("to", "an") and 8-letter words 100% mathematically fair.
 */
export function getExpectedWordWpm(word: string, avgIkiMs: number): number {
  if (word.length < 2) return 0;
  let expectedDurationMs = 0;
  const intervals = word.length - 1;
  for (let i = 0; i < intervals; i++) {
    expectedDurationMs += getExpectedBigramMs(word.slice(i, i + 2), avgIkiMs);
  }
  if (expectedDurationMs <= 0) return 0;
  const avgExpectedIkiMs = expectedDurationMs / intervals;
  return Math.round(60000 / (avgExpectedIkiMs * 5));
}
