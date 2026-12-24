'use client';

import { useState } from 'react';
import type { GameConfig } from './types';
import type { usePersistentSession } from './use-session';

type Context = Parameters<ReturnType<typeof usePersistentSession>['save']>[0];
type Save = ReturnType<typeof usePersistentSession>['save'];

export function useLiveAgentControls({ agentMode, ongoing, context, save, busy, saveError, setRunning }: {
  agentMode: boolean; ongoing: boolean; context: Context; save: Save; busy: boolean; saveError: string; setRunning: (v: boolean) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState(false);
  const locked = agentMode && ongoing && !paused;
  function toggle() {
    if (!agentMode || !ongoing || busy || saveError) return;
    setNotice(false);
    if (!paused) setRunning(false);
    void save(context, { kind: 'playback', paused: !paused }, () => {
      setPaused(!paused);
      setRunning(paused);
    });
  }
  function apply(next: GameConfig, onApplied: () => void) {
    if (!agentMode || !ongoing || !paused || busy || saveError || next.mode !== context.config.mode) return;
    void save(context, { kind: 'settings', config: next }, () => { onApplied(); setNotice(false); });
  }
  function resetControls() { setPaused(false); setNotice(false); }
  return { paused, locked, notice, showNotice: () => setNotice(true), apply, toggle, resetControls };
}
