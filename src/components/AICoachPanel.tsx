import { useEffect, useState } from 'react';
import { Check, Loader2, Play, RefreshCw, Send, Settings, Sparkles } from 'lucide-react';
import type { AICoachAnalysis, AISettings } from '../types';
import { hasConfiguredApiKey } from '../ai/coach';

interface AICoachPanelProps {
  settings: AISettings;
  analysis: AICoachAnalysis | null;
  loading: boolean;
  error: string | null;
  bridgeSynced: boolean;
  onAnalyze: (customFocus?: string) => void;
  onSyncAntigravity: () => void;
  onSaveAntigravityNote: (note: string) => void;
  onLaunchDrill: (analysis: AICoachAnalysis) => void;
  onOpenSettings: () => void;
}

export function AICoachPanel({
  settings,
  analysis,
  loading,
  error,
  bridgeSynced,
  onAnalyze,
  onSyncAntigravity,
  onSaveAntigravityNote,
  onLaunchDrill,
  onOpenSettings,
}: AICoachPanelProps) {
  const [customRequest, setCustomRequest] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  const isAntigravity = settings.provider === 'antigravity';
  const keyConfigured = hasConfiguredApiKey(settings);

  // Live-poll for a fresh Antigravity coaching plan every 2.5 seconds in local dev
  useEffect(() => {
    if (!import.meta.env.DEV || !isAntigravity) return;
    onSyncAntigravity();
    const timer = window.setInterval(() => {
      onSyncAntigravity();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isAntigravity, onSyncAntigravity]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customRequest.trim();
    if (!trimmed || loading) return;
    if (isAntigravity) {
      onSaveAntigravityNote(trimmed);
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 3000);
    } else {
      onAnalyze(trimmed);
    }
    setCustomRequest('');
  };

  return (
    <section className="ai-card">
      <div className="ai-header">
        <div className="ai-title-group">
          <div className="ai-icon-badge">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="ai-headline">
              {analysis ? analysis.headline : 'Antigravity 15s Speed Coach'}
            </div>
            <div className="field-hint">
              {analysis
                ? `Coached by ${analysis.provider === 'antigravity' ? 'Antigravity' : `${analysis.provider} (${analysis.model})`}`
                : isAntigravity
                  ? bridgeSynced
                    ? 'Telemetry synced to coach-data/runs.json — ask Antigravity in chat to coach you!'
                    : 'Run locally with npm run dev to enable live telemetry sync'
                  : 'Uses your keystroke latencies, slow bigrams & error pairs to craft targeted 15s drills'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {analysis?.speedDeltaPotential && (
            <span className="ai-delta-pill">Potential {analysis.speedDeltaPotential}</span>
          )}
          {isAntigravity ? (
            <button
              className="icon-btn ai-ready"
              onClick={onSyncAntigravity}
              title="Check for updated Antigravity coaching plan"
            >
              <RefreshCw size={14} />
              <span>Check Plan</span>
            </button>
          ) : (
            keyConfigured && (
              <button
                className="icon-btn"
                onClick={() => onAnalyze()}
                disabled={loading}
                title="Re-analyze this run"
              >
                {loading ? <Loader2 size={14} className="spinner" /> : <RefreshCw size={14} />}
                <span>{analysis ? 'Re-analyze' : 'Analyze Run'}</span>
              </button>
            )
          )}
        </div>
      </div>

      {!keyConfigured && !isAntigravity && (
        <div className="ai-drill-box">
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Connect Gemini or OpenAI, or switch to Antigravity (no API key)
            </div>
            <div className="field-hint">
              Open Coach Settings to pick Antigravity mode or add an API key.
            </div>
          </div>
          <button className="primary-btn ai-btn" onClick={onOpenSettings}>
            <Settings size={15} />
            <span>Coach Settings</span>
          </button>
        </div>
      )}

      {isAntigravity && !analysis && (
        <div className="ai-drill-box">
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Ready for Antigravity to analyze your run
            </div>
            <div className="field-hint">
              Your exact keystroke latencies, slow bigrams, and errors were saved automatically.
              Just tell Antigravity in chat: <strong>&quot;coach me&quot;</strong> — your diagnosis
              and custom 15s drill will appear right here automatically.
            </div>
          </div>
        </div>
      )}

      {error && <div className="error-box">{error}</div>}

      {loading && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: '#c5aff5',
            fontSize: 14,
            padding: '10px 0',
          }}
        >
          <Loader2 size={18} className="spinner" />
          <span>Analyzing your bigram timings, sprint curve, and building a custom 15s drill…</span>
        </div>
      )}

      {analysis && !loading && (
        <>
          <div className="ai-bottleneck">{analysis.bottleneck}</div>

          {analysis.tips.length > 0 && (
            <ul className="ai-tips">
              {analysis.tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          )}

          {analysis.drillWords.length > 0 && (
            <div className="ai-drill-box">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="drill-badge">AI Custom 15s Drill</span>
                  <strong>{analysis.drillTitle}</strong>
                </div>
                <div className="field-hint" style={{ marginTop: 4 }}>
                  {analysis.drillFocus}
                </div>
                <div className="ai-drill-words-preview">
                  Preview: {analysis.drillWords.slice(0, 12).join(' ')}…
                </div>
              </div>

              <button
                className="primary-btn ai-btn"
                onClick={() => onLaunchDrill(analysis)}
              >
                <Play size={15} />
                <span>Run AI 15s Drill</span>
              </button>
            </div>
          )}
        </>
      )}

      {(keyConfigured || isAntigravity) && (
        <form className="custom-coach-form" onSubmit={handleCustomSubmit}>
          <input
            className="text-input"
            type="text"
            value={customRequest}
            onChange={(e) => setCustomRequest(e.target.value)}
            placeholder={
              isAntigravity
                ? 'Optional note for Antigravity (e.g. "give me a left-hand roll drill")'
                : 'Ask coach for a custom focus (e.g. "build me a left-hand roll drill")'
            }
          />
          <button
            type="submit"
            className="icon-btn ai-ready"
            disabled={loading || !customRequest.trim()}
          >
            {noteSaved ? <Check size={14} /> : <Send size={14} />}
            <span>{noteSaved ? 'Saved Note' : isAntigravity ? 'Send Note' : 'Ask Coach'}</span>
          </button>
        </form>
      )}
    </section>
  );
}
