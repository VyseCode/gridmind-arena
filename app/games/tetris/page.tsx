'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Box, Check, ChevronDown, Cpu, Grid3X3, Keyboard, MessageSquareText, Pause, Play, RotateCcw, RotateCw, RotateCcw as RotateLeft, Settings2, Trophy, UserRound } from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';
import { SaveStatus } from '@/components/save-status';
import { AgentSettingsGate, LiveSettingsApply } from '@/components/agent-settings-gate';
import { useLiveAgentControls } from '@/lib/persistence/use-live-agent';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { usePersistentSession } from '@/lib/persistence/use-session';
import type { ModelTrace } from '@/lib/persistence/types';
import type { DecisionReport } from '@/lib/2048/planning';
import { act, cells, lineClearPreview, newTetris, pieceAt, PIECES, visibleBoard, type LineClearPreview, type Piece, type TetrisAction, type TetrisState } from '@/lib/tetris/game';

type Settings = { mode: 'manual' | 'agent'; model: string; extendedThinking: boolean; playbackDelayMs?: number };
type Commentary = { reason?: string; actor: 'ollama' | 'engine'; decision?: DecisionReport };
const defaults: Settings = { mode: 'manual', model: 'gemma4:e2b', extendedThinking: false, playbackDelayMs: 500 };
const keyMap: Record<string, TetrisAction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'soft-drop', ArrowUp: 'rotate-cw',
  x: 'rotate-cw', z: 'rotate-ccw', c: 'hold', Shift: 'hold', ' ': 'hard-drop' };
const controls = [
  { action: 'left' as const, icon: ArrowLeft, label: 'Move left' }, { action: 'right' as const, icon: ArrowRight, label: 'Move right' },
  { action: 'soft-drop' as const, icon: ArrowDown, label: 'Soft drop' }, { action: 'rotate-cw' as const, icon: RotateCw, label: 'Rotate clockwise' },
  { action: 'rotate-ccw' as const, icon: RotateLeft, label: 'Rotate counterclockwise' }, { action: 'hard-drop' as const, icon: ArrowUp, label: 'Hard drop' },
];
function seed() { return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]; }
function MiniPiece({ type }: { type: Piece | null }) {
  const points = type ? cells(type) : [];
  const value = type ? PIECES.indexOf(type)+1 : 0;
  return <div className="mini-piece" aria-label={type ?? 'Empty hold'}>{Array.from({length: 16},(_,i) =>
    <span key={i} className={points.some(([x,y]) => x === i%4 && y === Math.floor(i/4)) ? 'tet-color-' + value : ''}/>)}</div>;
}

export default function TetrisPage() {
  const { save, retry, reset, busy, saveError } = usePersistentSession();
  const [settings, setSettings] = useState(defaults), [draft, setDraft] = useState(defaults);
  const [game, setGame] = useState<TetrisState>(() => newTetris(12345));
  const live = useRef(game), base = useRef(game), path = useRef<TetrisAction[]>([]), locking = useRef(false);
  const clearing = useRef(false);
  const [clearPreview, setClearPreview] = useState<LineClearPreview | null>(null);
  const [ready, setReady] = useState(false), [running, setRunning] = useState(false), [thinking, setThinking] = useState(false);
  const [models, setModels] = useState<string[]>([]), [error, setError] = useState('');
  const [comment, setComment] = useState<Commentary | null>(null);
  const [log, setLog] = useState<{ piece: number; lines: number; reason?: string }[]>([]);
  const delay = settings.playbackDelayMs ?? 500;
  const liveControls = useLiveAgentControls({ agentMode: settings.mode === 'agent', ongoing: !game.outcome,
    context: { game: 'tetris', config: settings, seed: game.seed }, save, busy, saveError, setRunning });
  function togglePlayback() {
    if (settings.mode === 'agent') liveControls.toggle();
    else setRunning(v => !v);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = newTetris(seed()); live.current = next; base.current = next; setGame(next); setReady(true); setRunning(true);
      fetch('/api/models').then(r => r.json()).then(data => {
        const list: string[] = Array.isArray(data.models) ? data.models : [];
        setModels(list);
        if (list.length) {
          const choose = (s: Settings) => ({ ...s, model: list.includes(s.model) ? s.model : list[0] });
          setSettings(choose); setDraft(choose);
        }
      }).catch(() => {});
    },0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!clearPreview) return;
    const timer = setTimeout(() => { clearing.current = false; setClearPreview(null); }, 1000);
    return () => clearTimeout(timer);
  }, [clearPreview]);
  const commit = useCallback(async (actions: TetrisAction[], meta: { actor: 'human' | 'ollama' | 'engine'; reason?: string;
    reasonSource?: 'model' | 'rules'; trace?: ModelTrace; decision?: DecisionReport }) => {
    if (locking.current) return;
    locking.current = true;
    const current = live.current;
    const saved = await save({ game: 'tetris', config: settings, seed: current.seed }, { kind: 'move', action: {
      ...meta, path: actions, model: meta.actor === 'human' ? undefined : settings.model,
    } }, (result, retried) => {
      const next = result.event.afterState as TetrisState;
      const preview = lineClearPreview(base.current, actions);
      if (preview) { clearing.current = true; setClearPreview(preview); }
      base.current = next;
      live.current = next; path.current = []; locking.current = false; setGame(next);
      setLog(prev => [...prev, { piece: next.pieces, lines: next.lines-current.lines, reason: meta.reason }].slice(-50));
      if (meta.actor !== 'human') setComment({ actor: meta.actor, reason: meta.reason, decision: meta.decision });
      if (retried && settings.mode === 'agent') setRunning(true);
      setError('');
    });
    if (!saved && settings.mode === 'agent') setRunning(false);
  }, [save, settings]);
  const perform = useCallback((action: TetrisAction) => {
    if (!ready || settings.mode !== 'manual' || !running || locking.current || clearing.current || busy || saveError || live.current.outcome) return;
    const next = act(live.current,action);
    if (!next.changed) return;
    const actions = [...path.current, action];
    if (next.locked) { void commit(actions,{ actor: 'human' }); return; }
    if (actions.length >= 290) { void commit([...actions,'hard-drop'],{ actor: 'human' }); return; }
    path.current = actions; live.current = next.state; setGame(next.state);
  }, [ready, settings.mode, running, busy, saveError, commit]);

  useEffect(() => {
    if (!ready || !running || settings.mode !== 'manual' || game.outcome || clearPreview || busy || saveError) return;
    const timer = setInterval(() => perform('down'), Math.max(90, 800 * .82**(game.level-1)));
    return () => clearInterval(timer);
  }, [ready, running, settings.mode, game.outcome, game.level, clearPreview, busy, saveError, perform]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && (['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable)) return;
      const action = keyMap[e.key] ?? keyMap[e.key.toLowerCase()];
      if (!action || settings.mode !== 'manual') return;
      e.preventDefault();
      if (e.repeat && ['hard-drop','hold','rotate-cw','rotate-ccw'].includes(action)) return;
      perform(action);
    }
    window.addEventListener('keydown',key); return () => window.removeEventListener('keydown',key);
  }, [perform, settings.mode]);
  useEffect(() => {
    if (!ready || !running || settings.mode !== 'agent' || game.outcome || clearPreview || busy || saveError) return;
    const controller = new AbortController(); let cancelled = false;
    const timer = setTimeout(async () => {
      setThinking(true);
      try {
        const response = await fetch('/api/tetris/move', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: controller.signal, body: JSON.stringify({ state: live.current, model: settings.model, extendedThinking: settings.extendedThinking }) });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.path)) throw new Error(data.error || 'Agent could not choose a placement.');
        if (cancelled) return;
        // Validate the complete path before writing it.
        let probe = live.current, locked = false;
        for (const a of data.path as TetrisAction[]) { const step = act(probe,a); probe = step.state; if (step.locked) { locked = true; break; } }
        if (!locked) throw new Error('Agent returned an invalid placement.');
        await commit(data.path, data);
      } catch (e) {
        if (!cancelled) { setError(e instanceof Error ? e.message : 'Agent request failed.'); setRunning(false); }
      } finally { if (!cancelled) setThinking(false); }
    },delay);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); setThinking(false); };
  }, [ready, running, settings, game, clearPreview, busy, saveError, delay, commit]);

  function start(next: Settings = draft) {
    if (!reset()) return;
    liveControls.resetControls();
    const initial = newTetris(seed()); live.current = initial; base.current = initial; path.current = []; locking.current = false;
    clearing.current = false; setClearPreview(null);
    setGame(initial); setSettings({ ...next }); setDraft({ ...next }); setRunning(true); setError(''); setComment(null); setLog([]);
  }
  const board = clearPreview?.board ?? visibleBoard(game,true);
  const dirty = JSON.stringify(settings) !== JSON.stringify(draft);
  return <div className="app-shell"><LabHeader game="tetris"/>
    <main className="workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GAME LAB / ARCADE</div>
        <h1>Tetris arena<span className="heading-dot">.</span></h1><p>Stack, rotate and clear lines. Play yourself or watch a local agent plan placements.</p></div></div>
      <div className="arena-layout">
        <section className="board-card panel">
          <div className="card-heading"><div className="section-title"><span className="section-icon"><Grid3X3 size={19}/></span><div><h2>Playfield</h2><p>10 × 20 · 7-bag sequence</p></div></div>
            <div className="tetris-heading-actions"><span className="turn-pill"><span/>{clearPreview ? 'Clearing lines' : game.outcome ? 'Game over' : !running ? 'Paused' : thinking ? settings.extendedThinking ? 'Agent thinking' : 'Agent playing' : settings.mode === 'agent' ? 'Autoplay' : 'Playing'}</span>
              {!game.outcome && <button className="small-button" disabled={busy || !!saveError} onClick={togglePlayback} aria-label={settings.mode === 'agent' ? liveControls.paused ? 'Resume game' : 'Pause game' : running ? 'Pause game' : 'Resume game'}>{settings.mode === 'agent' ? liveControls.paused ? <Play size={15}/> : <Pause size={15}/> : running ? <Pause size={15}/> : <Play size={15}/>}</button>}
            </div></div>
          <div className="tile-stats tetris-stats"><div><small>Score</small><strong><Trophy size={15}/>{game.score.toLocaleString()}</strong></div>
            <div><small>Lines</small><strong>{game.lines}</strong></div><div><small>Level</small><strong>{game.level}</strong></div></div>
          <div className="tetris-stage">
            <div className="tetris-play-area">
              <div className="tetris-board" role="img" aria-label="Tetris playfield">
                {board.map((v,i) => <span key={i} className={'tet-cell ' + (clearPreview?.rows.includes(Math.floor(i/10)) ? 'tet-line-clear ' : '') + (v > 0 ? 'tet-color-' + v : v < 0 ? 'tet-ghost tet-color-' + -v : '')}/>)}
              </div>
              <div className="tetris-preview"><div><small>Hold</small><MiniPiece type={game.hold}/></div>
                <div><small>Next</small>{[0,1,2].map(i => <MiniPiece key={i} type={pieceAt(game.seed,game.nextIndex+i)}/>)}</div></div>
            </div>
            {settings.mode === 'manual' && <div className="tetris-controls">{controls.map(({ action, icon: Icon, label }) =>
              <button key={action} className="small-button" aria-label={label} title={label} disabled={!running || !!game.outcome || !!clearPreview || busy || !!saveError} onClick={() => perform(action)}><Icon size={16}/></button>)}
              <button className="small-button" disabled={!running || game.holdUsed || !!game.outcome || !!clearPreview || busy} onClick={() => perform('hold')}>Hold</button>
            </div>}
            <div className="board-hint"><Keyboard size={15}/>{settings.mode === 'manual' ? 'Arrows · Z/X rotate · Space drop · C hold' : 'Agent places one piece at a time'}</div>
          </div>
          <div className="board-footer"><span className="move-count"><Activity size={16}/> <b>{game.pieces}</b> {game.pieces === 1 ? 'piece' : 'pieces'}</span>
            <div className="footer-actions">
              {!game.outcome && <button className="small-button" disabled={busy || !!saveError} onClick={togglePlayback}>{(settings.mode === 'agent' ? liveControls.paused : !running) ? <Play size={15}/> : <Pause size={15}/>} {(settings.mode === 'agent' ? liveControls.paused : !running) ? 'Resume' : running ? 'Pause' : 'Pause to edit'}</button>}
              <button className="small-button" disabled={busy} onClick={() => start(settings)}><RotateCcw size={15}/> Restart</button>
            </div></div>
          {comment && <div className="agent-commentary commentary-O"><span className="commentary-icon"><MessageSquareText size={18}/></span>
            <div><div className="commentary-heading"><strong>Placement explanation</strong></div><p>{comment.reason}</p>
              <small>{comment.actor === 'engine' ? 'Search fallback' : settings.model}{comment.decision ? ` · depth ${comment.decision.depth} · ${(comment.decision.elapsedMs/1000).toFixed(2)}s` : ''}</small></div></div>}
          <SaveStatus error={saveError} busy={busy} retry={() => void retry()}/>
          {error && <div className="inline-error">{error}</div>}
        </section>
        <aside className="side-column"><section className="settings-card panel">
          <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Game setup</h2><p>Configure your next run</p></div></div>
          <AgentSettingsGate locked={liveControls.locked} notice={liveControls.notice} onBlocked={liveControls.showNotice}>
          <div className="setting-block"><div className="field-heading">Play mode</div><div className="mode-options">
            {(['manual','agent'] as const).map(mode => <button key={mode} aria-pressed={draft.mode === mode} className={'mode-option ' + (draft.mode === mode ? 'selected' : '')} onClick={() => setDraft(v => ({ ...v, mode }))}>
              <span className="mode-icon">{mode === 'manual' ? <UserRound size={21}/> : <Bot size={21}/>}</span><strong>{mode === 'manual' ? 'Solo play' : 'AI autoplay'}</strong>
              <small>{mode === 'manual' ? 'You control' : 'Agent controls'}</small>{draft.mode === mode && <span className="selected-check"><Check size={11}/></span>}</button>)}
          </div></div>
          {draft.mode === 'agent' && <>
            <div className="setting-block"><ThinkingToggle enabled={draft.extendedThinking} onChange={v => setDraft(s => ({ ...s, extendedThinking: v }))}/>
              <p className="field-note">{draft.extendedThinking ? 'Deeper placement search and longer model reasoning.' : 'Fast placement search with short explanations.'}</p></div>
            <div className="setting-block model-block"><div className="field-heading"><Cpu size={15}/> Local model</div>
              <label className="field-label">Ollama model<span className="select-wrap"><Box size={16}/><select value={draft.model} disabled={!models.length} onChange={e => setDraft(v => ({ ...v, model: e.target.value }))}>
                {Array.from(new Set([draft.model,...models])).map(m => <option key={m}>{m}</option>)}</select><ChevronDown size={16}/></span></label>
              <p className="field-note">A placement search checks legal moves before the model chooses.</p></div>
          </>}
          {draft.mode === 'agent' && <label className="field-label playback-field">Autoplay speed
            <select value={draft.playbackDelayMs ?? 500} onChange={e => setDraft(v => ({ ...v, playbackDelayMs: Number(e.target.value) }))}>
              <option value={150}>Fast</option><option value={500}>Normal</option><option value={1500}>Slow</option>
            </select></label>}
          </AgentSettingsGate>
          <LiveSettingsApply paused={liveControls.paused} canApply={settings.mode === 'agent' && !game.outcome && liveControls.paused}
            dirty={dirty} sameMode={draft.mode === settings.mode} busy={busy || !!saveError}
            onApply={() => liveControls.apply(draft, () => setSettings({ ...draft }))}/>
          <button className="start-button" disabled={busy} onClick={() => start()}><Play size={17} fill="currentColor"/> Start new run <ArrowRight size={17} className="start-arrow"/></button>
          <p className="start-note">{dirty ? liveControls.paused ? 'Apply to this run or start a new one.' : 'Start a new run to apply changes.' : 'Settings apply to the next run.'}</p>
        </section>
        <div className="local-note"><span className="local-note-icon"><Box size={17}/></span><div><strong>Controls</strong><p>Move with ← →, rotate with ↑ or X/Z, drop with Space, and hold with C.</p></div></div>
        </aside>
      </div>
      <section className="activity-card panel"><div className="section-title"><span className="section-icon"><MessageSquareText size={18}/></span><div><h2>Placement log</h2><p>Recent locked pieces and line clears</p></div></div>
        {!log.length ? <div className="log-empty"><span className="log-dash"/> Placements will appear here.</div> :
          <div className="log-list">{log.slice(-12).map((entry,i) => <div className="log-item" key={i}><span><strong>Piece {entry.piece} · {entry.lines} lines</strong>
            {entry.reason && <p className="log-reason">{entry.reason}</p>}</span></div>)}</div>}
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Cpu size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
