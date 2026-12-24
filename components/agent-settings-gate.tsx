'use client';

import { Info, Pause, SlidersHorizontal } from 'lucide-react';
import type { ReactNode, SyntheticEvent, KeyboardEvent } from 'react';

export function AgentSettingsGate({ locked, notice, onBlocked, children }: {
  locked: boolean; notice: boolean; onBlocked: () => void; children: ReactNode;
}) {
  function block(e: SyntheticEvent) {
    if (!locked) return;
    e.preventDefault(); e.stopPropagation(); onBlocked();
  }
  function key(e: KeyboardEvent) {
    if (e.key !== 'Tab' && e.key !== 'Escape') block(e);
  }
  return <>
    {locked && notice && <div className="agent-settings-notice" role="status"><Info size={16}/> Pause autoplay before changing agent settings.</div>}
    <div className="agent-settings-fields" onPointerDownCapture={block} onClickCapture={block} onChangeCapture={block} onKeyDownCapture={key}>{children}</div>
  </>;
}
export function LiveSettingsApply({ paused, canApply, dirty, sameMode, busy, onApply }: {
  paused: boolean; canApply: boolean; dirty: boolean; sameMode: boolean; busy: boolean; onApply: () => void;
}) {
  if (!canApply) return null;
  return <div className="live-settings-apply">
    <div><Pause size={14}/> Autoplay paused</div>
    <p>{!sameMode ? 'Changing the play mode or match format requires a new game.' : 'Apply agent settings to this game, then resume.'}</p>
    <button className="small-button" disabled={!paused || !dirty || !sameMode || busy} onClick={onApply}><SlidersHorizontal size={15}/> Apply to current game</button>
  </div>;
}
