import { useCallback, useEffect, useMemo, useState } from 'react';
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
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { AICoachAnalysis, AISettings, RunTelemetry, TestMode } from './types';
import { expandDrillWords, generateStandardWords } from './data/words';
import { buildFingerFixWords, getFingerFixCue } from './data/fingering';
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
  loadComebackUntil,
  loadConsumedPlanAt,
  loadHistory,
  loadSettings,
  saveComebackUntil,
  saveConsumedPlanAt,
  saveRun,
  saveSettings,
} from './storage/history';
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

export function App() {
  const [history, setHistory] = useState<RunTelemetry[]>(() => loadHistory());
  const [settings, setSettings] = useState<AISettings>(() => loadSettings());

  const [prescription, setPrescription] = useState<DrillPrescription>(() => {
    const initial = createInitialPrescription();
    const recent = loadHistory();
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
  const [showHistory, setShowHistory] = useState(false);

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

  const startFingerFix = useCallback(
    (combo?: string) => {
      const targetCombo =
        combo || getPersistentWeakBigrams(history)[0] || 'lo';
      setShowHistory(false);
      launchPrescription({
        id: `finger-fix-${targetCombo}-${Date.now()}`,
        goal: 'flow',
        badge: `Finger Fix: ${targetCombo}`,
        cue: getFingerFixCue(targetCombo),
        reason: `Rewiring finger movement on "${targetCombo}" at a calm pace.`,
        mode: '15s-ai-drill',
        durationSec: 60,
        wordLimit: 20,
        strictAccuracy: true,
        stopOnWord: true,
        showFingerGuide: true,
        fingerFixCombo: targetCombo,
        drillLabel: `Finger Fix: ${targetCombo}`,
        words: buildFingerFixWords(targetCombo, 20),
        targetBigrams: [targetCombo],
      });
    },
    [history, launchPrescription]
  );

  const restartCurrent = useCallback(() => {
    if (prescription.showFingerGuide && prescription.fingerFixCombo) {
      startFingerFix(prescription.fingerFixCombo);
      return;
    }
    const freshWords =
      prescription.mode === '15s-ai-drill'
        ? expandDrillWords(prescription.words, 75)
        : prescription.mode === '10w-burst'
          ? generateStandardWords(10)
          : generateStandardWords(prescription.durationSec === 30 ? 120 : 75);
    launchPrescription({
      ...prescription,
      id: `retry-${Date.now()}`,
      words: freshWords,
    });
  }, [prescription, launchPrescription]);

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
      const prevPB15 = getPersonalBest(history, 15);
      const beatPB =
        telemetry.mode === '15s-standard' &&
        telemetry.wpm > 0 &&
        telemetry.wpm > prevPB15;

      const updatedHistory = saveRun(telemetry);
      const autoNext = prescribeNextDrill(telemetry, updatedHistory);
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
    [history, settings, runAIAnalysis, handleSyncAntigravity]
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
  };

  return (
    <div className="app-shell">
      <div className={`zen-chrome ${isTyping ? 'is-typing' : ''}`}>
        <Header
          personalBest15s={personalBest15s}
          runCount={history.length}
          settings={settings}
          onResetHome={() => {
            setShowHistory(false);
            startManualMode('15s-standard');
          }}
          onOpenHistory={() => setShowHistory((v) => !v)}
          onOpenSettings={() => setShowSettings(true)}
        />
      </div>

      {showHistory ? (
        <ProfileStatsPage
          history={history}
          onBack={() => setShowHistory(false)}
          onClear={handleClearHistory}
          onStartFingerFix={startFingerFix}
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
          className={`mode-btn ${prescription.mode === '15s-standard' ? 'active' : ''}`}
          onClick={() => startManualMode('15s-standard')}
        >
          <Zap size={14} />
          <span>15s</span>
        </button>

        <button
          className={`mode-btn ${prescription.mode === '10w-burst' ? 'active' : ''}`}
          onClick={() => startManualMode('10w-burst')}
        >
          <Flame size={14} />
          <span>10w burst</span>
        </button>

        <button
          className={`mode-btn ${prescription.mode === '30s-standard' ? 'active' : ''}`}
          onClick={() => startManualMode('30s-standard')}
        >
          <Clock size={14} />
          <span>30s</span>
        </button>

        <button
          className={`mode-btn ai-mode ${prescription.showFingerGuide ? 'active' : ''}`}
          onClick={() => startFingerFix()}
          title="Guided 20-word finger placement drill for your weakest combo"
        >
          <Hand size={14} />
          <span>finger fix</span>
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

      {!lastRun ? (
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
              <div className="fatigue-card stop">
                <div className="fatigue-title">
                  <Coffee size={18} color="var(--main)" />
                  <span>Great session — banked {fatigue?.sessionPeakWpm ?? lastRun.wpm} WPM peak</span>
                </div>
                {fatigue?.comeBackAt && (
                  <div className="fatigue-timer" style={{ fontSize: 22 }}>
                    Come back at {fatigue.comeBackAt}
                  </div>
                )}
                <div className="next-drill-reason">
                  Your brain keeps locking in these patterns while you rest. Step away and come
                  back fresh—you&apos;ll feel noticeably faster.
                </div>
                <div className="next-drill-actions">
                  <button
                    className="icon-btn"
                    onClick={() => startManualMode('15s-standard')}
                  >
                    <Zap size={14} />
                    <span>Start Fresh 15s Later</span>
                  </button>
                </div>
              </div>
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
