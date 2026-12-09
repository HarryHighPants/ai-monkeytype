import type { User } from '@supabase/supabase-js';
import {
  Cloud,
  History,
  Keyboard,
  LogIn,
  LogOut,
  Settings,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AISettings } from '../types';
import { hasConfiguredApiKey } from '../ai/coach';
import { isSupabaseConfigured } from '../lib/supabase';

interface HeaderProps {
  personalBest15s: number;
  runCount: number;
  settings: AISettings;
  user: User | null;
  onResetHome: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  personalBest15s,
  runCount,
  settings,
  user,
  onResetHome,
  onOpenHistory,
  onOpenSettings,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const aiReady = hasConfiguredApiKey(settings);
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;
  const displayName =
    (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'Account';

  return (
    <header className="header">
      <div className="brand" onClick={onResetHome} title="Start a fresh 15s test">
        <div className="brand-icon">
          <Keyboard size={20} />
        </div>
        <div>
          <div className="brand-title">type nuts</div>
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
          title="Configure AI Coach & Sound"
        >
          {aiReady ? <Sparkles size={15} /> : <Settings size={15} />}
          <span>
            {settings.provider === 'antigravity'
              ? 'Coach'
              : aiReady
                ? `AI: ${settings.provider}`
                : 'Setup AI'}
          </span>
        </button>

        {isSupabaseConfigured &&
          (user ? (
            <button
              className="icon-btn"
              onClick={onSignOut}
              title={`Signed in as ${user.email ?? displayName} (synced) — Click to sign out`}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    objectFit: 'cover',
                  }}
                />
              ) : (
                <Cloud size={14} color="var(--main)" />
              )}
              <span>{displayName}</span>
              <LogOut size={13} color="var(--sub)" />
            </button>
          ) : (
            <button
              className="icon-btn accent"
              onClick={onSignIn}
              title="Sign in with Google to sync your stats across devices"
            >
              <LogIn size={14} />
              <span>Sign in</span>
            </button>
          ))}
      </div>
    </header>
  );
}
