import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlignLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Flame,
  Hand,
  MoveHorizontal,
  PauseCircle,
  Repeat,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { AICoachAnalysis, AISettings, RunTelemetry, TestMode } from './types';
import { expandDrillWords, generateStandardWords } from './data/words';
import {
  ALT_FINGER_RULES,
  buildFingerFixWords,
  getFingerFixCue,
} from './data/fingering';
import {
  createInitialPrescription,
  detectFatigue,
  getPersistentWeakBigrams,
  prescribeNextDrill,
  summarizeRun,
  type DrillPrescription,
  type FatigueStatus,
} from './engine/autoCoach';
import {
  clearHistory,
  getPersonalBest,
  loadAllTimeWords,
  loadComebackUntil,
  loadConsumedPlanAt,
  loadHistory,
  loadLastCombo,
  loadLastMode,
  loadSettings,
  saveComebackUntil,
  saveConsumedPlanAt,
  saveLastCombo,
  saveLastMode,
  saveRun,
  saveSettings,
} from './storage/history';
import {
  clearCloudHistory,
  hydrateFromCloud,
  signInWithGoogle,
  signOutUser,
  syncRunToCloud,
} from './storage/cloudSync';
import { supabase } from './lib/supabase';
import {
  analyzeRunWithAI,
  fetchAntigravityPlan,
  hasConfiguredApiKey,
  saveCoachRequest,
  syncRunsToBridge,
} from './ai/coach';
import { Header } from './components/Header';
import { TypingTest } from './components/TypingTest';
import { ResultsPanel } from './components/ResultsPanel';
import { AICoachPanel } from './components/AICoachPanel';
import { ProfileStatsPage } from './components/ProfileStatsPage';
import { SettingsModal } from './components/SettingsModal';
import { PbConfetti } from './components/PbConfetti';
import { WordGrind } from './components/WordGrind';

export function App() {
  const [history, setHistory] = useState<RunTelemetry[]>(() => loadHistory());
  const [settings, setSettings] = useState<AISettings>(() => loadSettings());

  const [prescription, setPrescription] = useState<DrillPrescription>(() => {
    const savedMode = loadLastMode();
    const recent = loadHistory();
    if (savedMode === '10w-burst') {
      return {
        id: `init-burst-${Date.now()}`,
        goal: 'burst',
        badge: 'Burst Speed',
        cue: 'Go all-out fast for 10 words',
        reason: 'Short bursts raise your top speed.',
        mode: '10w-burst',
        durationSec: 15,
        wordLimit: 10,
        strictAccuracy: false,
        words: generateStandardWords(10),
      };
    }
    if (savedMode === '30s-standard') {
      return {
        id: `init-30s-${Date.now()}`,
        goal: 'accuracy',
        badge: '30s Flow',
        cue: 'Stay relaxed — zero mistakes',
        reason: 'Builds calm stamina for 15s sprints.',
        mode: '30s-standard',
        durationSec: 30,
        strictAccuracy: true,
        words: generateStandardWords(120),
      };
    }
    if (savedMode === 'finger-fix') {
      const targetCombo = loadLastCombo() || getPersistentWeakBigrams(recent)[0] || 'lo';
      const drillWords = buildFingerFixWords(targetCombo, 7);
      return {
        id: `init-ff-${Date.now()}`,
        goal: 'flow',
        badge: `Finger Fix: ${targetCombo}`,
        cue: getFingerFixCue(targetCombo),
        reason: `Unscored practice — won't affect your stats or averages.`,
        mode: '15s-ai-drill',
        durationSec: 60,
        wordLimit: drillWords.length,
        strictAccuracy: true,
        stopOnWord: true,
        showFingerGuide: true,
        fingerFixCombo: targetCombo,
        drillLabel: `Finger Fix: ${targetCombo}`,
        words: drillWords,
        targetBigrams: [targetCombo],
      };
    }
    if (savedMode === 'weak-words') {
      const weakest = Object.values(loadAllTimeWords())
        .sort((a, b) => a.avgDelta - b.avgDelta)
        .slice(0, 14)
        .map((w) => w.word);
      const pool = weakest.length > 0 ? [...weakest, ...generateStandardWords(6)] : generateStandardWords(20);
      return {
        id: `init-weak-${Date.now()}`,
        goal: 'flow',
        badge: 'Weak Words',
        cue: 'Untimed — smooth, even pace on your slowest words',
        reason: 'Practicing your slowest words vs expected.',
        mode: '15s-ai-drill',
        durationSec: 60,
        wordLimit: 25,
        strictAccuracy: false,
        drillLabel: 'Weak Words (vs expected)',
        words: expandDrillWords(pool, 25),
      };
    }
    const initial = createInitialPrescription();
    const now = Date.now();
    const sessionCount = recent.filter((r) => now - r.timestamp <= 30 * 60 * 1000).length;
    const stepNum = Math.min(12, sessionCount + 1);
    return { ...initial, sessionStep: `Run ${stepNum} of 12` };
  });
  const [nextPrescription, setNextPrescription] = useState<DrillPrescription | null>(null);
  const [tapeMode, setTapeMode] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [runKey, setRunKey] = useState(0);

  const [lastRun, setLastRun] = useState<RunTelemetry | null>(null);
  const [isNewPB, setIsNewPB] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [fatigue, setFatigue] = useState<FatigueStatus | null>(null);
  const [restRemaining, setRestRemaining] = useState(0);
  const [sessionWrapped, setSessionWrapped] = useState(false);
  const [comebackUntil, setComebackUntil] = useState<number>(() => loadComebackUntil());

  const [analysis, setAnalysis] = useState<AICoachAnalysis | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [bridgeSynced, setBridgeSynced] = useState(false);
  const [consumedPlanAt, setConsumedPlanAt] = useState<number>(() =>
    loadConsumedPlanAt()
  );

  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#stats'
  );
  const [wordGrindMode, setWordGrindMode] = useState<boolean>(
    () => loadLastMode() === 'word-grind'
  );
  const [user, setUser] = useState<User | null>(null);

  // Sync Stats page with URL hash (#stats) so refreshing & browser Back keep you on Stats
  useEffect(() => {
    const targetHash = showHistory ? '#stats' : '';
    if (window.location.hash !== targetHash) {
      window.history.replaceState(
        null,
        '',
        targetHash || window.location.pathname + window.location.search
      );
    }
  }, [showHistory]);

  useEffect(() => {
    const onHashChange = () => setShowHistory(window.location.hash === '#stats');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Persist whichever top-level mode you're on so refreshing keeps you there
  useEffect(() => {
    if (wordGrindMode) {
      saveLastMode('word-grind');
    } else if (prescription.showFingerGuide) {
      saveLastMode('finger-fix');
      if (prescription.fingerFixCombo) saveLastCombo(prescription.fingerFixCombo);
    } else if (prescription.drillLabel === 'Weak Words (vs expected)') {
      saveLastMode('weak-words');
    } else if (
      prescription.mode === '10w-burst' ||
      prescription.mode === '30s-standard' ||
      prescription.mode === '15s-standard'
    ) {
      saveLastMode(prescription.mode);
    }
  }, [
    wordGrindMode,
    prescription.showFingerGuide,
    prescription.fingerFixCombo,
    prescription.drillLabel,
    prescription.mode,
  ]);

  // Listen for Supabase Google auth session & hydrate cloud stats on login
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user ?? null;
      setUser(u);
      if (u) {
        void hydrateFromCloud(u).then((merged) => {
          if (active) setHistory(merged);
        });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) {
        void hydrateFromCloud(u).then((merged) => {
          if (active) setHistory(merged);
        });
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const personalBest15s = useMemo(() => getPersonalBest(history, 15), [history]);

  const launchPrescription = useCallback((next: DrillPrescription) => {
    if (next.id.startsWith('ag-plan-')) {
      const ts = Number(next.id.replace('ag-plan-', ''));
      if (!Number.isNaN(ts)) {
        setConsumedPlanAt(ts);
        saveConsumedPlanAt(ts);
      }
    }
    setPrescription(next);
    setWordGrindMode(false);
    setLastRun(null);
    setIsNewPB(false);
    setShowDetails(false);
    setFatigue(null);
    setRestRemaining(0);
    setSessionWrapped(false);
    setAiError(null);
    setIsTyping(false);
    setRunKey((k) => k + 1);
  }, []);

  const startManualMode = useCallback(
    (nextMode: TestMode) => {
      if (nextMode === '10w-burst') {
        launchPrescription({
          id: `manual-burst-${Date.now()}`,
          goal: 'burst',
          badge: 'Burst Speed',
          cue: 'Go all-out fast for 10 words',
          reason: 'Short bursts raise your top speed.',
          mode: '10w-burst',
          durationSec: 15,
          wordLimit: 10,
          strictAccuracy: false,
          words: generateStandardWords(10),
        });
      } else if (nextMode === '30s-standard') {
        launchPrescription({
          id: `manual-30s-${Date.now()}`,
          goal: 'accuracy',
          badge: '30s Flow',
          cue: 'Stay relaxed — zero mistakes',
          reason: 'Builds calm stamina for 15s sprints.',
          mode: '30s-standard',
          durationSec: 30,
          strictAccuracy: true,
          words: generateStandardWords(120),
        });
      } else {
        launchPrescription({
          id: `manual-15s-${Date.now()}`,
          goal: 'pb-hunt',
          badge: '15s Sprint',
          cue: 'Go fast and stay smooth',
          reason: 'Standard 15-second English 200 test.',
          mode: '15s-standard',
          durationSec: 15,
          strictAccuracy: false,
          words: generateStandardWords(75),
        });
      }
    },
    [launchPrescription]
  );

  const fingerFixCombos = useMemo(() => {
    const weak = getPersistentWeakBigrams(history);
    const defaults = Object.keys(ALT_FINGER_RULES);
    return Array.from(new Set([...weak, ...defaults])).slice(0, 10);
  }, [history]);

  const startFingerFix = useCallback(
    (combo?: string) => {
      let targetCombo = combo;
      if (!targetCombo) {
        const current = prescription.fingerFixCombo;
        if (current && fingerFixCombos.length > 1) {
          const curIdx = fingerFixCombos.indexOf(current);
          targetCombo = fingerFixCombos[(curIdx + 1) % fingerFixCombos.length];
        } else {
          targetCombo = fingerFixCombos[0] || 'lo';
        }
      }
      const drillWords = buildFingerFixWords(targetCombo, 7);
      setShowHistory(false);
      launchPrescription({
        id: `finger-fix-${targetCombo}-${Date.now()}`,
        goal: 'flow',
        badge: `Finger Fix: ${targetCombo}`,
        cue: getFingerFixCue(targetCombo),
        reason: `Unscored practice — won't affect your stats or averages.`,
        mode: '15s-ai-drill',
        durationSec: 60,
        wordLimit: drillWords.length,
        strictAccuracy: true,
        stopOnWord: true,
        showFingerGuide: true,
        fingerFixCombo: targetCombo,
        drillLabel: `Finger Fix: ${targetCombo}`,
        words: drillWords,
        targetBigrams: [targetCombo],
      });
    },
    [fingerFixCombos, prescription.fingerFixCombo, launchPrescription]
  );

  const startWeakWordsDrill = useCallback(
    (weakWords: string[]) => {
      const anchors = generateStandardWords(6);
      const pool = [...weakWords, ...anchors];
      setShowHistory(false);
      launchPrescription({
        id: `weak-words-${Date.now()}`,
        goal: 'flow',
        badge: 'Weak Words',
        cue: 'Untimed — smooth, even pace on your slowest words',
        reason: `Practicing your ${weakWords.length} slowest words vs expected.`,
        mode: '15s-ai-drill',
        durationSec: 60,
        wordLimit: 25,
        strictAccuracy: false,
        drillLabel: 'Weak Words (vs expected)',
        words: expandDrillWords(pool, 25),
      });
    },
    [launchPrescription]
  );

  const restartCurrent = useCallback(() => {
    if (prescription.showFingerGuide && prescription.fingerFixCombo) {
      startFingerFix(prescription.fingerFixCombo);
      return;
    }
    const wordCount =
      prescription.wordLimit ?? (prescription.durationSec === 30 ? 120 : 75);
    const freshWords =
      prescription.mode === '15s-ai-drill'
        ? expandDrillWords(prescription.words, wordCount)
        : prescription.mode === '10w-burst'
          ? generateStandardWords(10)
          : generateStandardWords(wordCount);
    launchPrescription({
      ...prescription,
      id: `retry-${Date.now()}`,
      words: freshWords,
    });
  }, [prescription, launchPrescription, startFingerFix]);

  const runAIAnalysis = useCallback(
    async (
      run: RunTelemetry,
      historySnapshot: RunTelemetry[],
      currentSettings: AISettings,
      customFocus?: string
    ) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const result = await analyzeRunWithAI(
          run,
          historySnapshot,
          currentSettings,
          customFocus
        );
        setAnalysis(result);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Failed to reach AI coach.');
      } finally {
        setAiLoading(false);
      }
    },
    []
  );

  const handleSyncAntigravity = useCallback(async () => {
    const plan = await fetchAntigravityPlan();
    if (!plan) return;
    setAnalysis((prev) => {
      if (prev && prev.generatedAt === plan.generatedAt) return prev;
      return plan;
    });
    // Only auto-promote fresh plans (within 2 hours) that we haven't already run
    const isFresh = Date.now() - plan.generatedAt < 2 * 60 * 60 * 1000;
    if (isFresh && plan.generatedAt > consumedPlanAt && plan.drillWords.length > 0) {
      setNextPrescription({
        id: `ag-plan-${plan.generatedAt}`,
        goal: 'flow',
        badge: plan.drillTitle || 'Coach Drill',
        cue: plan.drillFocus || plan.headline,
        reason: plan.bottleneck,
        mode: '15s-ai-drill',
        durationSec: 15,
        strictAccuracy: false,
        drillLabel: plan.drillTitle,
        words: expandDrillWords(plan.drillWords, 75),
        targetBigrams: plan.targetBigrams,
      });
    }
  }, [consumedPlanAt]);

  // Poll for fresh Antigravity coach plans only in local dev (where Vite bridge runs)
  useEffect(() => {
    if (!import.meta.env.DEV || !lastRun || settings.provider !== 'antigravity') return;
    void handleSyncAntigravity();
    const id = window.setInterval(() => {
      void handleSyncAntigravity();
    }, 2500);
    return () => window.clearInterval(id);
  }, [lastRun, settings.provider, handleSyncAntigravity]);

  const handleRunComplete = useCallback(
    (telemetry: RunTelemetry) => {
      // Finger Fix is unscored deliberate practice: stay in Finger Fix (never boot back to 15s)
      if (prescription.showFingerGuide) {
        const combo = prescription.fingerFixCombo || 'lo';
        const nextWords = buildFingerFixWords(combo, 7);
        setLastRun(telemetry);
        setIsNewPB(false);
        setFatigue(null);
        setRestRemaining(0);
        setSessionWrapped(false);
        setShowDetails(false);
        setIsTyping(false);
        setAiError(null);
        setNextPrescription({
          ...prescription,
          id: `finger-fix-next-${Date.now()}`,
          wordLimit: nextWords.length,
          words: nextWords,
        });
        return;
      }

      const prevPB15 = getPersonalBest(history, 15);
      const beatPB =
        telemetry.mode === '15s-standard' &&
        telemetry.wpm > 0 &&
        telemetry.wpm > prevPB15;

      const updatedHistory = saveRun(telemetry);

      // Keep the user in their chosen standalone mode (Weak Words, manual 30s, manual 10w burst)
      // instead of booting them back into the main 12-run training loop.
      let autoNext: DrillPrescription;
      if (prescription.drillLabel === 'Weak Words (vs expected)') {
        const weakest = Object.values(loadAllTimeWords())
          .sort((a, b) => a.avgDelta - b.avgDelta)
          .slice(0, 14)
          .map((w) => w.word);
        const pool =
          weakest.length > 0
            ? [...weakest, ...generateStandardWords(6)]
            : generateStandardWords(20);
        autoNext = {
          ...prescription,
          id: `weak-words-next-${Date.now()}`,
          words: expandDrillWords(pool, 25),
        };
      } else if (!prescription.sessionStep && prescription.mode === '30s-standard') {
        autoNext = {
          ...prescription,
          id: `manual-30s-next-${Date.now()}`,
          words: generateStandardWords(120),
        };
      } else if (!prescription.sessionStep && prescription.mode === '10w-burst') {
        autoNext = {
          ...prescription,
          id: `manual-burst-next-${Date.now()}`,
          words: generateStandardWords(10),
        };
      } else {
        autoNext = prescribeNextDrill(telemetry, updatedHistory);
      }

      const fatigueCheck = detectFatigue(updatedHistory);

      setHistory(updatedHistory);
      setLastRun(telemetry);
      setIsNewPB(beatPB);
      setNextPrescription(autoNext);
      setFatigue(fatigueCheck);
      setRestRemaining(fatigueCheck.recommendedRestSec);
      if (fatigueCheck.level === 'stop') {
        const until = Date.now() + 30 * 60 * 1000;
        setComebackUntil(until);
        saveComebackUntil(until);
      }
      setSessionWrapped(false);
      setShowDetails(false);
      setIsTyping(false);
      setAiError(null);

      // Sync run + all-time stats to Supabase if signed in
      if (user) {
        void syncRunToCloud(user, telemetry, updatedHistory);
      }

      // Sync telemetry to local Antigravity coach bridge in dev mode
      if (import.meta.env.DEV) {
        void syncRunsToBridge(telemetry, updatedHistory).then((ok) => {
          setBridgeSynced(ok);
        });
      }

      if (settings.provider === 'antigravity') {
        if (import.meta.env.DEV) void handleSyncAntigravity();
      } else {
        setAnalysis(null);
        if (settings.autoAnalyze && hasConfiguredApiKey(settings)) {
          void runAIAnalysis(telemetry, updatedHistory, settings);
        }
      }
    },
    [prescription, user, history, settings, runAIAnalysis, handleSyncAntigravity]
  );

  // Countdown for 10s waking-rest consolidation or 15s fatigue breather
  useEffect(() => {
    if (!lastRun || restRemaining <= 0) return;
    const id = window.setInterval(() => {
      setRestRemaining((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lastRun, restRemaining]);

  // Instant keyboard flow on the post-run screen: Enter = Next Auto Drill, Tab = Repeat
  useEffect(() => {
    if (!lastRun || showSettings || showHistory || sessionWrapped) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      // During a fatigue stop/breather, don't accidentally mash Enter into another sloppy rep while timer > 0
      if (e.key === 'Enter' && nextPrescription) {
        if (fatigue && fatigue.level !== 'fresh' && restRemaining > 0) return;
        e.preventDefault();
        launchPrescription(nextPrescription);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        restartCurrent();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    lastRun,
    nextPrescription,
    fatigue,
    restRemaining,
    sessionWrapped,
    showSettings,
    showHistory,
    launchPrescription,
    restartCurrent,
  ]);

  const handleLaunchCoachDrill = (coachAnalysis: AICoachAnalysis) => {
    launchPrescription({
      id: `ai-${Date.now()}`,
      goal: 'flow',
      badge: coachAnalysis.drillTitle || 'AI Custom Drill',
      cue: coachAnalysis.drillFocus || 'Smooth rhythm on your weak bigrams',
      reason: coachAnalysis.headline,
      mode: '15s-ai-drill',
      durationSec: 15,
      strictAccuracy: false,
      drillLabel: coachAnalysis.drillTitle,
      words: expandDrillWords(coachAnalysis.drillWords, 75),
      targetBigrams: coachAnalysis.targetBigrams,
    });
  };

  const handleSaveSettings = (next: AISettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleClearHistory = () => {
    clearHistory();
    setHistory([]);
    if (user) {
      void clearCloudHistory(user);
    }
  };

  return (
    <div className="app-shell">
      <div className={`zen-chrome ${isTyping ? 'is-typing' : ''}`}>
        <Header
          personalBest15s={personalBest15s}
          runCount={history.length}
          settings={settings}
          user={user}
          onResetHome={() => {
            setShowHistory(false);
            setWordGrindMode(false);
            startManualMode('15s-standard');
          }}
          onOpenHistory={() => setShowHistory((v) => !v)}
          onOpenSettings={() => setShowSettings(true)}
          onSignIn={() => void signInWithGoogle()}
          onSignOut={() => void signOutUser()}
        />
      </div>

      {showHistory ? (
        <ProfileStatsPage
          history={history}
          onBack={() => setShowHistory(false)}
          onClear={handleClearHistory}
          onStartFingerFix={startFingerFix}
          onStartWeakWords={startWeakWordsDrill}
        />
      ) : (
        <>
          {/* Mode Bar — fades out completely while typing */}
      <div
        className={`mode-bar zen-chrome ${isTyping ? 'is-typing' : ''}`}
        role="tablist"
        aria-label="Test mode"
      >
        <button
          className={`mode-btn ${!wordGrindMode && prescription.mode === '15s-standard' ? 'active' : ''}`}
          onClick={() => startManualMode('15s-standard')}
        >
          <Zap size={14} />
          <span>15s</span>
        </button>

        <button
          className={`mode-btn ${!wordGrindMode && prescription.mode === '10w-burst' ? 'active' : ''}`}
          onClick={() => startManualMode('10w-burst')}
        >
          <Flame size={14} />
          <span>10w burst</span>
        </button>

        <button
          className={`mode-btn ${!wordGrindMode && prescription.mode === '30s-standard' ? 'active' : ''}`}
          onClick={() => startManualMode('30s-standard')}
        >
          <Clock size={14} />
          <span>30s</span>
        </button>

        <button
          className={`mode-btn ai-mode ${!wordGrindMode && prescription.showFingerGuide ? 'active' : ''}`}
          onClick={() => startFingerFix()}
          title="Guided finger placement drill for your weakest combos"
        >
          <Hand size={14} />
          <span>finger fix</span>
        </button>

        <button
          className={`mode-btn ai-mode ${wordGrindMode ? 'active' : ''}`}
          onClick={() => {
            saveLastMode('word-grind');
            setLastRun(null);
            setIsTyping(false);
            setWordGrindMode(true);
          }}
          title="Endless single-word speed grind with per-word PBs"
        >
          <Repeat size={14} />
          <span>word grind</span>
        </button>

        <span
          style={{
            width: 1,
            height: 18,
            background: 'var(--border)',
            margin: '0 4px',
          }}
        />

        <button
          className={`mode-btn ${tapeMode ? 'active' : ''}`}
          onClick={() => setTapeMode((v) => !v)}
          title="Toggle between centered Tape Mode and 3-line mode"
        >
          {tapeMode ? <MoveHorizontal size={14} /> : <AlignLeft size={14} />}
          <span>{tapeMode ? 'tape' : 'lines'}</span>
        </button>

        <button
          className={`mode-btn ${prescription.strictAccuracy ? 'active' : ''}`}
          onClick={() =>
            setPrescription((p) => ({ ...p, strictAccuracy: !p.strictAccuracy }))
          }
          title="Highlight 98%+ accuracy target"
          style={prescription.strictAccuracy ? { color: 'var(--success)' } : undefined}
        >
          <Target size={14} />
          <span>98% acc</span>
        </button>
      </div>

      {!lastRun && comebackUntil > Date.now() && (
        <div className={`drill-banner zen-chrome ${isTyping ? 'is-typing' : ''}`}>
          <div className="drill-banner-left">
            <Coffee size={15} color="var(--main)" />
            <span>
              Resting until{' '}
              <strong>
                {new Date(comebackUntil).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </strong>{' '}
              — taking a break locks in your speed
            </span>
          </div>
          <button
            className="drill-exit"
            onClick={() => {
              setComebackUntil(0);
              saveComebackUntil(0);
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {!wordGrindMode && !lastRun && prescription.showFingerGuide && (
        <div
          className={`chip-list zen-chrome ${isTyping ? 'is-typing' : ''}`}
          style={{ justifyContent: 'center', marginTop: -12 }}
        >
          {fingerFixCombos.map((c) => {
            const active = prescription.fingerFixCombo === c;
            return (
              <button
                key={c}
                className="bigram-chip clickable"
                onClick={() => startFingerFix(c)}
                style={
                  active
                    ? {
                        borderColor: 'var(--ai)',
                        background: 'var(--ai-dim)',
                      }
                    : undefined
                }
              >
                <span className="pair" style={active ? { color: '#c5bbf0' } : undefined}>
                  {c}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {wordGrindMode ? (
        <WordGrind
          personalBest15s={personalBest15s}
          soundEnabled={settings.soundEnabled}
          disabled={showSettings || showHistory}
        />
      ) : !lastRun ? (
        <TypingTest
          key={runKey}
          words={prescription.words}
          durationSec={prescription.durationSec}
          wordLimit={prescription.wordLimit}
          strictAccuracy={prescription.strictAccuracy}
          stopOnWord={prescription.stopOnWord}
          paceWpm={prescription.paceWpm}
          tapeMode={tapeMode}
          showFingerGuide={prescription.showFingerGuide}
          fingerFixCombo={prescription.fingerFixCombo}
          focusGoal={prescription.goal}
          focusBadge={prescription.badge}
          focusCue={prescription.cue}
          sessionStep={prescription.sessionStep}
          disabled={showSettings || showHistory}
          mode={prescription.mode}
          drillLabel={prescription.drillLabel}
          soundEnabled={settings.soundEnabled}
          onRunningChange={setIsTyping}
          onComplete={handleRunComplete}
          onRestart={restartCurrent}
        />
      ) : (
        <main className="results-layout">
          {isNewPB && <PbConfetti key={lastRun.id} />}
          {/* Clean, distraction-free post-run summary */}
          <section className="post-run-minimal">
            {isNewPB && (
              <div className="new-pb-tag">
                <Trophy size={12} /> NEW 15S PB
              </div>
            )}

            <div className="post-run-numbers">
              <div className="post-run-metric">
                <span className="label">wpm</span>
                <span className="val">{lastRun.wpm}</span>
                {(() => {
                  const prevStandard = history
                    .filter((r) => r.id !== lastRun.id && r.mode === lastRun.mode)
                    .slice(0, 5);
                  if (prevStandard.length < 2) return null;
                  const avg = Math.round(
                    prevStandard.reduce((s, r) => s + r.wpm, 0) / prevStandard.length
                  );
                  const delta = lastRun.wpm - avg;
                  if (delta === 0) return null;
                  return (
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        marginTop: 4,
                        color: delta > 0 ? 'var(--main)' : 'var(--sub-bright)',
                      }}
                    >
                      {delta > 0 ? `+${delta}` : delta} vs avg
                    </span>
                  );
                })()}
              </div>
              <div className="post-run-metric">
                <span className="label">acc</span>
                <span
                  className="val secondary"
                  style={
                    prescription.strictAccuracy
                      ? {
                          color:
                            lastRun.accuracy >= 98 ? 'var(--success)' : 'var(--error)',
                        }
                      : undefined
                  }
                >
                  {lastRun.accuracy}%
                </span>
              </div>
              <div className="post-run-metric">
                <span className="label">raw</span>
                <span className="val secondary" style={{ color: 'var(--sub-bright)' }}>
                  {lastRun.rawWpm}
                </span>
              </div>
            </div>

            {sessionWrapped ? (
              (() => {
                const now = Date.now();
                const sessionRuns = history.filter(
                  (r) => now - r.timestamp <= 30 * 60 * 1000
                );
                const runCount = sessionRuns.length || 1;
                const peakWpm =
                  sessionRuns.length > 0
                    ? Math.max(...sessionRuns.map((r) => r.wpm))
                    : lastRun.wpm;
                const avgAcc =
                  sessionRuns.length > 0
                    ? (
                        sessionRuns.reduce((s, r) => s + r.accuracy, 0) /
                        sessionRuns.length
                      ).toFixed(1)
                    : String(lastRun.accuracy);

                const modeCounts = new Map<string, number>();
                for (const r of sessionRuns) {
                  const label =
                    r.mode === '15s-standard'
                      ? '15s Sprint'
                      : r.mode === '10w-burst'
                        ? '10w Burst'
                        : r.mode === '30s-standard'
                          ? '30s Flow'
                          : r.drillLabel?.split(':')[0] || 'Drill';
                  modeCounts.set(label, (modeCounts.get(label) ?? 0) + 1);
                }
                const drillBreakdown = Array.from(modeCounts.entries());
                const nextFocus = getPersistentWeakBigrams(history).slice(0, 3);

                return (
                  <div className="fatigue-card stop" style={{ maxWidth: 600 }}>
                    <div className="fatigue-title">
                      <Coffee size={18} color="var(--main)" />
                      <span>Session Banked — Great Work</span>
                    </div>

                    {fatigue?.comeBackAt && (
                      <div className="fatigue-timer" style={{ fontSize: 20 }}>
                        Come back {fatigue.comeBackAt.startsWith('tomorrow') ? '' : 'at '}
                        {fatigue.comeBackAt}
                      </div>
                    )}

                    <div
                      className="secondary-stats-grid"
                      style={{ width: '100%', gridTemplateColumns: 'repeat(3, 1fr)' }}
                    >
                      <div className="mini-stat">
                        <div className="mini-stat-label">Runs</div>
                        <div className="mini-stat-value">{runCount}</div>
                      </div>
                      <div className="mini-stat">
                        <div className="mini-stat-label">Peak WPM</div>
                        <div className="mini-stat-value" style={{ color: 'var(--main)' }}>
                          {peakWpm}
                        </div>
                      </div>
                      <div className="mini-stat">
                        <div className="mini-stat-label">Avg Acc</div>
                        <div className="mini-stat-value">{avgAcc}%</div>
                      </div>
                    </div>

                    {drillBreakdown.length > 0 && (
                      <div className="chip-list" style={{ justifyContent: 'center' }}>
                        {drillBreakdown.map(([label, count]) => (
                          <div key={label} className="bigram-chip">
                            <span className="pair">{count}×</span>
                            <span className="ms">{label}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {nextFocus.length > 0 && (
                      <div className="next-drill-reason">
                        Next session focus: <strong style={{ color: 'var(--text)' }}>{nextFocus.join(' · ')}</strong>
                      </div>
                    )}

                    <div className="next-drill-actions">
                      <button
                        className="icon-btn"
                        onClick={() => setShowHistory(true)}
                      >
                        <span>View Profile Stats</span>
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => startManualMode('15s-standard')}
                      >
                        <Zap size={14} />
                        <span>Start Fresh Later</span>
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : fatigue && fatigue.level !== 'fresh' ? (
              <div className={`fatigue-card ${fatigue.level === 'stop' ? 'stop' : ''}`}>
                <div className="fatigue-title">
                  <PauseCircle size={18} color="var(--text)" />
                  <span>{fatigue.title}</span>
                </div>

                {fatigue.comeBackAt && (
                  <div className="fatigue-timer" style={{ fontSize: 22 }}>
                    Come back at {fatigue.comeBackAt}
                  </div>
                )}

                <div className="next-drill-reason">{fatigue.message}</div>

                {fatigue.level === 'breather' && restRemaining > 0 && (
                  <div className="rest-bar">
                    <Clock size={12} />
                    <span>or shake hands for {restRemaining}s</span>
                  </div>
                )}

                <div className="next-drill-actions">
                  <button
                    className="primary-btn"
                    onClick={() => setSessionWrapped(true)}
                  >
                    <Coffee size={15} />
                    <span>Stop Here &amp; Bank Gains</span>
                  </button>

                  {nextPrescription && (
                    <button
                      className="icon-btn"
                      onClick={() =>
                        launchPrescription({
                          id: `reset-${Date.now()}`,
                          goal: 'pb-hunt',
                          badge: 'Light Speed Reset',
                          cue: 'Zero tension — effortless, light taps on English 200',
                          reason: 'Post-breather reset.',
                          mode: '15s-standard',
                          durationSec: 15,
                          strictAccuracy: false,
                          words: generateStandardWords(75),
                        })
                      }
                    >
                      <span>
                        {restRemaining > 0
                          ? `Continue Anyway`
                          : `Light 15s Reset`}
                      </span>
                      <ArrowRight size={14} />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              nextPrescription && (
                <div className="next-drill-card">
                  <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text)', lineHeight: 1.5 }}>
                    {summarizeRun(lastRun, isNewPB)}
                  </div>

                  <div className={`rest-bar ${restRemaining === 0 ? 'ready' : ''}`}>
                    <Clock size={12} />
                    <span>
                      {restRemaining > 0
                        ? `rest ${restRemaining}s — shake out your hands`
                        : `ready — hit enter`}
                    </span>
                  </div>

                  <div className="next-drill-actions">
                    <button
                      className="primary-btn"
                      onClick={() => launchPrescription(nextPrescription)}
                    >
                      <span>Continue</span>
                      <ArrowRight size={15} />
                    </button>

                    <button className="icon-btn" onClick={restartCurrent}>
                      <RotateCcw size={14} />
                      <span>Repeat</span>
                    </button>
                  </div>

                  <div className="shortcut-hint" style={{ marginTop: 4 }}>
                    <span>
                      <span className="kbd">enter</span> next cue
                    </span>
                    <span>
                      <span className="kbd">tab</span> repeat
                    </span>
                  </div>
                </div>
              )
            )}

            <button
              className="details-toggle-btn"
              onClick={() => setShowDetails((v) => !v)}
            >
              {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              <span>{showDetails ? 'Hide Details' : 'View Details & AI Coach'}</span>
              {analysis && !showDetails && (
                <Sparkles size={13} color="var(--ai)" />
              )}
            </button>
          </section>

          {/* Deep-dive telemetry & AI Coach (hidden until requested) */}
          {showDetails && (
            <>
              <ResultsPanel
                run={lastRun}
                isNewPB={isNewPB}
                strictAccuracy={prescription.strictAccuracy}
              />

              <AICoachPanel
                settings={settings}
                analysis={analysis}
                loading={aiLoading}
                error={aiError}
                bridgeSynced={bridgeSynced}
                onAnalyze={(customFocus) =>
                  void runAIAnalysis(lastRun, history, settings, customFocus)
                }
                onSyncAntigravity={() => void handleSyncAntigravity()}
                onSaveAntigravityNote={(note) => void saveCoachRequest(note, lastRun.id)}
                onLaunchDrill={handleLaunchCoachDrill}
                onOpenSettings={() => setShowSettings(true)}
              />
            </>
          )}
        </main>
      )}
        </>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
