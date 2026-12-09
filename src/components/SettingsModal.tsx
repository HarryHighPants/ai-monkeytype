import { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { AIProvider, AISettings } from '../types';

interface SettingsModalProps {
  settings: AISettings;
  onSave: (next: AISettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<AISettings>(settings);

  const setProvider = (provider: AIProvider) => {
    setDraft((prev) => ({ ...prev, provider }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <div className="modal-title">
            <Sparkles size={18} color="var(--ai)" />
            AI Coach Settings
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="field">
          <label>AI Coach Mode</label>
          <div className="provider-toggle" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <button
              type="button"
              className={`provider-opt ${draft.provider === 'antigravity' ? 'selected' : ''}`}
              onClick={() => setProvider('antigravity')}
            >
              Antigravity
            </button>
            <button
              type="button"
              className={`provider-opt ${draft.provider === 'gemini' ? 'selected' : ''}`}
              onClick={() => setProvider('gemini')}
            >
              Gemini API
            </button>
            <button
              type="button"
              className={`provider-opt ${draft.provider === 'openai' ? 'selected' : ''}`}
              onClick={() => setProvider('openai')}
            >
              OpenAI API
            </button>
          </div>
        </div>

        {draft.provider === 'antigravity' ? (
          <div className="ai-bottleneck">
            <strong>No API key needed.</strong> Every completed 15s run is automatically saved to{' '}
            <code>coach-data/runs.json</code>. Just ask Antigravity in chat to coach you, and your
            custom analysis &amp; 15s drill will sync live into the app.
          </div>
        ) : draft.provider === 'gemini' ? (
          <>
            <div className="field">
              <label>Gemini API Key</label>
              <input
                className="text-input"
                type="password"
                value={draft.geminiApiKey}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, geminiApiKey: e.target.value }))
                }
                placeholder="AIza..."
                autoComplete="off"
              />
              <div className="field-hint">
                Stored only in your browser&apos;s localStorage. Never sent anywhere except Google&apos;s Gemini API.
              </div>
            </div>

            <div className="field">
              <label>Gemini Model</label>
              <input
                className="text-input"
                type="text"
                value={draft.geminiModel}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, geminiModel: e.target.value }))
                }
                placeholder="gemini-2.5-flash"
              />
            </div>
          </>
        ) : (
          <>
            <div className="field">
              <label>OpenAI API Key</label>
              <input
                className="text-input"
                type="password"
                value={draft.openaiApiKey}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, openaiApiKey: e.target.value }))
                }
                placeholder="sk-..."
                autoComplete="off"
              />
              <div className="field-hint">
                Stored only in your browser&apos;s localStorage. Sent directly to OpenAI&apos;s API.
              </div>
            </div>

            <div className="field">
              <label>OpenAI Model</label>
              <input
                className="text-input"
                type="text"
                value={draft.openaiModel}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, openaiModel: e.target.value }))
                }
                placeholder="gpt-4o-mini"
              />
            </div>
          </>
        )}

        <label className="checkbox-row">
          <span>Auto-analyze after every completed run</span>
          <input
            type="checkbox"
            checked={draft.autoAnalyze}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, autoAnalyze: e.target.checked }))
            }
          />
        </label>

        <label className="checkbox-row">
          <span>Subtle mechanical keystroke sound</span>
          <input
            type="checkbox"
            checked={draft.soundEnabled}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, soundEnabled: e.target.checked }))
            }
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-btn ai-btn">
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
