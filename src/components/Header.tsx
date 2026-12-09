import { History, Keyboard, Settings, Sparkles, Trophy } from 'lucide-react';
import type { AISettings } from '../types';
import { hasConfiguredApiKey } from '../ai/coach';

interface HeaderProps {
  personalBest15s: number;
  runCount: number;
  settings: AISettings;
  onResetHome: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
}

export function Header({
  personalBest15s,
  runCount,
  settings,
  onResetHome,
  onOpenHistory,
  onOpenSettings,
}: HeaderProps) {
  const aiReady = hasConfiguredApiKey(settings);

  return (
    <header className="header">
      <div className="brand" onClick={onResetHome} title="Start a fresh 15s test">
        <div className="brand-icon">
          <Keyboard size={20} />
        </div>
        <div>
          <div className="brand-title">keyspark</div>
          <div className="brand-sub">AI 15s speed trainer</div>
        </div>
      </div>

      <div className="header-actions">
        <div className="pb-pill" title="Your best 15-second speed test WPM">
          <Trophy size={14} color="var(--main)" />
          <span>15s PB</span>
          <strong>{personalBest15s > 0 ? `${personalBest15s} wpm` : '—'}</strong>
        </div>

        <button className="icon-btn" onClick={onOpenHistory} title="Profile stats & run history">
          <History size={15} />
          <span>Stats ({runCount})</span>
        </button>

        <button
          className={`icon-btn ${aiReady ? 'ai-ready' : 'accent'}`}
          onClick={onOpenSettings}
          title="Configure LLM AI Coach API key"
        >
          {aiReady ? <Sparkles size={15} /> : <Settings size={15} />}
          <span>
            {settings.provider === 'antigravity'
              ? 'Coach: Antigravity'
              : aiReady
                ? `AI: ${settings.provider}`
                : 'Setup AI Key'}
          </span>
        </button>
      </div>
    </header>
  );
}
