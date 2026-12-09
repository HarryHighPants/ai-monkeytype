/**
 * Known QWERTY Same-Finger Bigrams (SFBs) and proven 130+ WPM alt-fingering tips.
 */
export const QWERTY_SFB_TIPS: Record<string, string> = {
  de: 'SFB (left middle): try left index on D or a light upward slide',
  ed: 'SFB (left middle): try left index on D or a light downward slide',
  ce: 'SFB (left middle): slide middle finger smoothly down from E to C',
  ec: 'SFB (left middle): slide middle finger smoothly down from E to C',
  dc: 'SFB (left middle): light glancing slide instead of full lift',
  cd: 'SFB (left middle): light glancing slide instead of full lift',
  lo: 'SFB (right ring): borrow right middle for O to turn it into a roll',
  ol: 'SFB (right ring): borrow right middle for O to turn it into a roll',
  ki: 'SFB (right middle): shift right hand slightly so index helps on I/K',
  ik: 'SFB (right middle): shift right hand slightly so index helps on I/K',
  rt: 'SFB (left index): reach left middle to R or flatten angle to T',
  tr: 'SFB (left index): reach left middle to R or flatten angle to T',
  fr: 'SFB (left index): keep finger low and roll instead of lifting',
  rf: 'SFB (left index): keep finger low and roll instead of lifting',
  un: 'SFB (right index): borrow right middle for U to make it a smooth roll',
  nu: 'SFB (right index): borrow right middle for U to make it a smooth roll',
  ju: 'SFB (right index): light vertical roll — avoid lifting off home row',
  uj: 'SFB (right index): light vertical roll — avoid lifting off home row',
  my: 'SFB (right index): borrow right middle for Y on fast words',
  ym: 'SFB (right index): borrow right middle for Y on fast words',
  mu: 'SFB (right index): borrow right middle for U to split the tap',
  um: 'SFB (right index): borrow right middle for U to split the tap',
  sw: 'SFB (left ring): keep left ring curved low between W and S',
  ws: 'SFB (left ring): keep left ring curved low between W and S',
  gr: 'SFB (left index): micro-shift left hand slightly inward',
  rg: 'SFB (left index): micro-shift left hand slightly inward',
  ft: 'SFB (left index): light diagonal roll from F to T',
  tf: 'SFB (left index): light diagonal roll from T to F',
  ny: 'SFB (right index): borrow right middle on Y when sprinting',
  yn: 'SFB (right index): borrow right middle on Y when sprinting',
  br: 'SFB (left index): keep left index hovering low over G/B',
  rb: 'SFB (left index): keep left index hovering low over G/B',
  gt: 'SFB (left index): light vertical tap without lifting wrist',
  tg: 'SFB (left index): light vertical tap without lifting wrist',
};

export function getSfbTip(bigram: string): string | null {
  return QWERTY_SFB_TIPS[bigram.toLowerCase()] ?? null;
}
