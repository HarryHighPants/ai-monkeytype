import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  AllTimeBigramStat,
  AllTimeWordStat,
  RunTelemetry,
} from '../types';
import {
  getPersonalBest,
  loadAllTimeBigrams,
  loadAllTimeWords,
  loadHistory,
} from './history';

const HISTORY_KEY = 'keyspark_run_history_v1';
const ALLTIME_WORDS_KEY = 'keyspark_alltime_words_v1';
const ALLTIME_BIGRAMS_KEY = 'keyspark_alltime_bigrams_v1';

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

function toCloudRow(userId: string, run: RunTelemetry) {
  const { allWords: _w, allBigrams: _b, ...compact } = run;
  return {
    id: compact.id,
    user_id: userId,
    created_at: new Date(compact.timestamp).toISOString(),
    mode: compact.mode,
    duration_sec: compact.durationSec,
    drill_label: compact.drillLabel ?? null,
    wpm: compact.wpm,
    raw_wpm: compact.rawWpm,
    accuracy: compact.accuracy,
    consistency: compact.consistency,
    backspaces: compact.backspaces,
    avg_iki_ms: compact.avgIkiMs,
    avg_word_transition_ms: compact.avgWordTransitionMs ?? compact.avgIkiMs,
    opening_wpm: compact.openingWpm,
    closing_wpm: compact.closingWpm,
    telemetry: {
      correctChars: compact.correctChars,
      incorrectChars: compact.incorrectChars,
      extraChars: compact.extraChars,
      missedChars: compact.missedChars,
      wordsCompleted: compact.wordsCompleted,
      timeline: compact.timeline,
      slowestBigrams: compact.slowestBigrams,
      fastestBigrams: compact.fastestBigrams,
      slowestWords: compact.slowestWords,
      topErrors: compact.topErrors,
      keyLatencies: compact.keyLatencies,
    },
  };
}

function fromCloudRow(row: Record<string, unknown>): RunTelemetry {
  const t = (row.telemetry ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id),
    timestamp: new Date(String(row.created_at)).getTime(),
    mode: String(row.mode) as RunTelemetry['mode'],
    durationSec: Number(row.duration_sec),
    drillLabel: row.drill_label ? String(row.drill_label) : undefined,
    wpm: Number(row.wpm),
    rawWpm: Number(row.raw_wpm),
    accuracy: Number(row.accuracy),
    consistency: Number(row.consistency),
    backspaces: Number(row.backspaces ?? 0),
    avgIkiMs: Number(row.avg_iki_ms ?? 0),
    avgWordTransitionMs: Number(row.avg_word_transition_ms ?? row.avg_iki_ms ?? 0),
    openingWpm: Number(row.opening_wpm ?? 0),
    closingWpm: Number(row.closing_wpm ?? 0),
    correctChars: Number(t.correctChars ?? 0),
    incorrectChars: Number(t.incorrectChars ?? 0),
    extraChars: Number(t.extraChars ?? 0),
    missedChars: Number(t.missedChars ?? 0),
    wordsCompleted: Number(t.wordsCompleted ?? 0),
    timeline: (t.timeline as RunTelemetry['timeline']) ?? [],
    slowestBigrams: (t.slowestBigrams as RunTelemetry['slowestBigrams']) ?? [],
    fastestBigrams: (t.fastestBigrams as RunTelemetry['fastestBigrams']) ?? [],
    slowestWords: (t.slowestWords as RunTelemetry['slowestWords']) ?? [],
    topErrors: (t.topErrors as RunTelemetry['topErrors']) ?? [],
    keyLatencies: t.keyLatencies as RunTelemetry['keyLatencies'],
  };
}

/**
 * Saves a newly completed run and updated all-time stats to Supabase in the background.
 */
export async function syncRunToCloud(
  user: User,
  run: RunTelemetry,
  allHistory: RunTelemetry[]
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('runs').upsert(toCloudRow(user.id, run), {
      onConflict: 'id',
    });

    await supabase.from('user_stats').upsert(
      {
        user_id: user.id,
        pb_15s: getPersonalBest(allHistory, 15),
        all_time_words: loadAllTimeWords(),
        all_time_bigrams: loadAllTimeBigrams(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Non-blocking: localStorage always has the run safely stored
  }
}

/**
 * On login: pulls cloud runs + user_stats, merges with any local-only runs
 * (so existing browser history is preserved and uploaded), and returns merged history.
 */
export async function hydrateFromCloud(user: User): Promise<RunTelemetry[]> {
  if (!supabase) return loadHistory();

  try {
    const [runsRes, statsRes] = await Promise.all([
      supabase
        .from('runs')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(250),
      supabase
        .from('user_stats')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    const cloudRuns: RunTelemetry[] = Array.isArray(runsRes.data)
      ? runsRes.data.map((r) => fromCloudRow(r as Record<string, unknown>))
      : [];
    const localRuns = loadHistory();

    // Deduplicate by run id
    const byId = new Map<string, RunTelemetry>();
    for (const r of cloudRuns) byId.set(r.id, r);
    const localOnly: RunTelemetry[] = [];
    for (const r of localRuns) {
      if (!byId.has(r.id)) {
        byId.set(r.id, r);
        localOnly.push(r);
      }
    }

    const mergedRuns = Array.from(byId.values())
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 250);

    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(mergedRuns));
    } catch {
      // ignore
    }

    // Merge all-time words & bigrams (cloud + local)
    const localWords = loadAllTimeWords();
    const cloudWords = (statsRes.data?.all_time_words ?? {}) as Record<
      string,
      AllTimeWordStat
    >;
    const mergedWords: Record<string, AllTimeWordStat> = {
      ...cloudWords,
      ...localWords,
    };
    for (const key of Object.keys(cloudWords)) {
      if (localWords[key] && cloudWords[key].count > localWords[key].count) {
        mergedWords[key] = cloudWords[key];
      }
    }

    const localBigrams = loadAllTimeBigrams();
    const cloudBigrams = (statsRes.data?.all_time_bigrams ?? {}) as Record<
      string,
      AllTimeBigramStat
    >;
    const mergedBigrams: Record<string, AllTimeBigramStat> = {
      ...cloudBigrams,
      ...localBigrams,
    };
    for (const key of Object.keys(cloudBigrams)) {
      if (localBigrams[key] && cloudBigrams[key].count > localBigrams[key].count) {
        mergedBigrams[key] = cloudBigrams[key];
      }
    }

    try {
      localStorage.setItem(ALLTIME_WORDS_KEY, JSON.stringify(mergedWords));
      localStorage.setItem(ALLTIME_BIGRAMS_KEY, JSON.stringify(mergedBigrams));
    } catch {
      // ignore
    }

    // Upload any local-only runs into the cloud so nothing is lost
    if (localOnly.length > 0) {
      await supabase
        .from('runs')
        .upsert(
          localOnly.map((r) => toCloudRow(user.id, r)),
          { onConflict: 'id' }
        );
    }

    await supabase.from('user_stats').upsert(
      {
        user_id: user.id,
        pb_15s: getPersonalBest(mergedRuns, 15),
        all_time_words: mergedWords,
        all_time_bigrams: mergedBigrams,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    return mergedRuns;
  } catch {
    return loadHistory();
  }
}

export async function clearCloudHistory(user: User): Promise<void> {
  if (!supabase) return;
  try {
    await Promise.all([
      supabase.from('runs').delete().eq('user_id', user.id),
      supabase.from('user_stats').delete().eq('user_id', user.id),
    ]);
  } catch {
    // ignore
  }
}
