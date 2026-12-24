'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowRight, Bomb, Bot, Check, Cpu, Flag, Grid3X3, Lightbulb, Pause, Play, RotateCcw, Settings2, Shield, StepForward, UserRound } from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';
import { MineGrid } from '@/components/mine-grid';
import { SaveStatus } from '@/components/save-status';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { AgentSettingsGate, LiveSettingsApply } from '@/components/agent-settings-gate';
import { usePersistentSession } from '@/lib/persistence/use-session';
import { useLiveAgentControls } from '@/lib/persistence/use-live-agent';
import { applyMineAction, newMines, observation, PRESETS, type MineAction, type MinesConfig, type MineDifficulty } from '@/lib/minesweeper/game';
import type { ModelTrace } from '@/lib/persistence/types';
import type { DecisionReport } from '@/lib/2048/planning';

const defaults: MinesConfig = { mode: 'human', difficulty: 'beginner', model: 'gemma4:e2b', extendedThinking: false, pureLlm: false, playbackDelayMs: 500 };
const seed = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
type Entry = { action: MineAction; actor: 'human' | 'ollama' | 'engine'; reason?: string; risk?: number };

export default function MinesweeperPage() {
  const { save, retry, reset, busy, saveError } = usePersistentSession();
  const [config, setConfig] = useState(defaults), [draft, setDraft] = useState(defaults);
  const [state, setState] = useState(() => newMines(12345,'beginner'));
  const [ready, setReady] = useState(false), [running, setRunning] = useState(false), [step, setStep] = useState(false);
  const [thinking, setThinking] = useState(false), [flagMode, setFlagMode] = useState(false);
  const [models, setModels] = useState<string[]>([]), [error, setError] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const live = useLiveAgentControls({ agentMode: config.mode === 'agent', ongoing: !state.outcome,
    context: { game: 'minesweeper', config, seed: state.seed }, save, busy, saveError, setRunning });
  const dirty = JSON.stringify(config) !== JSON.stringify(draft);
  useEffect(() => {
    const timer = setTimeout(() => {
      setState(newMines(seed(),'beginner')); setReady(true);
      fetch('/api/models', { cache: 'no-store' }).then(r => r.json()).then(data => {
        const list: string[] = Array.isArray(data.models) ? data.models : [];
        setModels(list);
        if (list.length) {
          const choose = (c: MinesConfig) => ({ ...c, model: list.includes(c.model) ? c.model : list[0] });
          setConfig(choose); setDraft(choose);
        }
      }).catch(() => {});
    },0);
    return () => clearTimeout(timer);
  }, []);
  const commit = useCallback(async (action: MineAction, meta: { actor: 'human' | 'ollama' | 'engine'; reason?: string;
    reasonSource?: 'model' | 'rules'; trace?: ModelTrace; decision?: DecisionReport; risk?: number }, stepped = false) => {
    if (busy || saveError || !applyMineAction(state,action)) return false;
    return save({ game: 'minesweeper', config, seed: state.seed }, { kind: 'move', action: {
      ...meta, mineAction: action, model: meta.actor === 'human' ? undefined : config.model, stepped,
    } }, (result, retried) => {
      setState(result.event.afterState as typeof state);
      setEntries(prev => [...prev,{ action, actor: meta.actor, reason: meta.reason, risk: meta.risk }].slice(-100));
      if (retried && config.mode === 'agent' && !stepped) setRunning(true);
      setError('');
    });
  }, [busy, saveError, state, save, config]);
  useEffect(() => {
    if (!ready || config.mode !== 'agent' || state.outcome || busy || saveError || (!running && !step)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setThinking(true);
      try {
        const response = await fetch('/api/minesweeper/move', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: controller.signal, body: JSON.stringify({ view: observation(state), model: config.model, extendedThinking: config.extendedThinking, pureLlm: config.pureLlm ?? false }) });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !data.mineAction) throw new Error(data.error || 'Agent could not choose a square.');
        const ok = await commit(data.mineAction, data, step);
        setStep(false); if (!ok) setRunning(false);
      } catch (e) {
        if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Agent failed.'); setRunning(false); setStep(false); }
      } finally { if (!controller.signal.aborted) setThinking(false); }
    }, step ? 0 : config.playbackDelayMs ?? 500);
    return () => { clearTimeout(timer); controller.abort(); setThinking(false); };
  }, [ready, config, state, busy, saveError, running, step, commit]);
  function start(next: MinesConfig = draft) {
    if (!reset()) return;
    live.resetControls(); setConfig({ ...next }); setDraft({ ...next }); setState(newMines(seed(),next.difficulty));
    setEntries([]); setFlagMode(false); setStep(false); setRunning(next.mode === 'agent'); setError('');
  }
  function human(action: MineAction) {
    if (!ready || config.mode !== 'human' || busy || saveError || state.outcome) return;
    void commit(action,{ actor: 'human' });
  }
  function toggle() { setStep(false); live.toggle(); }
  const last = entries.at(-1);
  const status = state.outcome === 'won' ? 'Board cleared' : state.outcome === 'lost' ? 'Mine hit'
    : config.mode === 'human' ? 'Your turn' : !running ? 'Paused' : thinking ? 'Agent playing' : 'Autoplay';
  return <div className="app-shell"><LabHeader game="minesweeper"/>
    <main className="workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GAME LAB / DEDUCTION</div>
        <h1>Minesweeper arena<span className="heading-dot">.</span></h1><p>Reveal safe squares, flag mines, and reason from the clues.</p></div></div>
      <div className="arena-layout">
        <section className="board-card panel">
          <div className="card-heading"><div className="section-title"><span className="section-icon"><Grid3X3 size={19}/></span>
            <div><h2>Minefield</h2><p>{state.rows} × {state.cols} · {state.mineCount} mines</p></div></div>
            <span className="turn-pill" role="status"><span/>{status}</span></div>
          <div className="mine-stats"><span><Bomb size={16}/> Mines <b>{state.mineCount-state.flags}</b></span>
            <span><Flag size={16}/> Flags <b>{state.flags}</b></span><span><Shield size={16}/> Revealed <b>{state.revealed}</b></span></div>
          <div className="mine-stage"><MineGrid state={state} onAction={config.mode === 'human' && !state.outcome && !busy && !saveError ? human : undefined}
            flagMode={flagMode} highlight={config.mode === 'agent' ? last?.action.index : undefined}/>
            {config.mode === 'human' && <div className="mine-tools"><button aria-pressed={!flagMode} className={'small-button ' + (!flagMode ? 'mine-tool-active' : '')} onClick={() => setFlagMode(false)}>Reveal</button>
              <button aria-pressed={flagMode} className={'small-button ' + (flagMode ? 'mine-tool-active' : '')} onClick={() => setFlagMode(true)}><Flag size={15}/> Flag</button></div>}
            <p className="board-hint">{config.mode === 'human' ? 'Click to reveal · right-click to flag · click a number to chord' : config.pureLlm ? 'Pure LLM sees the visible grid and chooses independently' : 'Agent sees only revealed clues and flags'}</p>
          </div>
          <div className="board-footer"><span className="move-count"><Activity size={16}/> <b>{state.moves}</b> actions</span>
            <div className="footer-actions">{config.mode === 'agent' && !state.outcome && <>
              <button className="small-button" disabled={busy || !!saveError} onClick={toggle}>{live.paused ? <Play size={15}/> : <Pause size={15}/>} {live.paused ? 'Resume' : running ? 'Pause' : 'Pause to edit'}</button>
              {live.paused && <button className="small-button" disabled={busy || thinking || step || !!saveError} onClick={() => setStep(true)}><StepForward size={15}/> Step</button>}</>}
              <button className="small-button" disabled={busy} onClick={() => start(config)}><RotateCcw size={15}/> Restart</button></div></div>
          {last && last.actor !== 'human' && <div className="agent-commentary commentary-O"><span className="commentary-icon"><Lightbulb size={18}/></span>
            <div><div className="commentary-heading"><strong>Agent explanation</strong><span>{last.action.type} · {last.action.index+1}</span></div>
              <p>{last.reason}</p><small>{last.actor === 'engine' ? 'Solver fallback' : config.model}{last.risk !== undefined ? ` · ${Math.round(last.risk*100)}% estimated risk` : ''}</small></div></div>}
          <SaveStatus error={saveError} busy={busy} retry={() => void retry()}/>
          {error && <div className="inline-error">{error} <button onClick={() => {setError(''); setRunning(true);}}>Retry</button></div>}
        </section>
        <aside className="side-column"><section className="settings-card panel">
          <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Game setup</h2><p>Configure your next board</p></div></div>
          <AgentSettingsGate locked={live.locked} notice={live.notice} onBlocked={live.showNotice}>
            <div className="setting-block"><div className="field-heading">Play mode</div><div className="mode-options">
              {(['human','agent'] as const).map(mode => <button key={mode} aria-pressed={draft.mode === mode} className={'mode-option ' + (draft.mode === mode ? 'selected' : '')}
                onClick={() => setDraft(c => ({ ...c, mode }))}><span className="mode-icon">{mode === 'human' ? <UserRound size={21}/> : <Bot size={21}/>}</span>
                <strong>{mode === 'human' ? 'Player' : 'Agent'}</strong><small>{mode === 'human' ? 'Play yourself' : 'Watch autoplay'}</small>
                {draft.mode === mode && <span className="selected-check"><Check size={11}/></span>}</button>)}
            </div></div>
            <div className="setting-block"><div className="field-heading">Board difficulty</div><div className="difficulty-options mine-difficulties">
              {(Object.keys(PRESETS) as MineDifficulty[]).map(d => <button key={d} aria-pressed={draft.difficulty === d} className={draft.difficulty === d ? 'chosen' : ''}
                onClick={() => setDraft(c => ({ ...c, difficulty: d }))}>{d[0].toUpperCase()+d.slice(1)}</button>)}</div>
              <p className="field-note">{PRESETS[draft.difficulty].rows} × {PRESETS[draft.difficulty].cols} · {PRESETS[draft.difficulty].mines} mines. First reveal is safe.</p></div>
            {draft.mode === 'agent' && <>
              <div className="setting-block"><label className="thinking-toggle">
                <span className="thinking-toggle-icon"><Bot size={18}/></span>
                <span className="thinking-toggle-text"><strong>Pure LLM</strong><small>{draft.pureLlm ? 'Model chooses from the visible grid' : 'Deduction-assisted play'}</small></span>
                <input type="checkbox" role="switch" aria-label="Pure LLM" checked={!!draft.pureLlm}
                  onChange={e => setDraft(c => ({ ...c, pureLlm: e.target.checked }))}/><span className="switch-track" aria-hidden="true"/>
              </label>
                <p className="field-note">{draft.pureLlm ? 'No solver suggestions or fallback. An invalid move pauses play.' : 'The solver narrows choices before Ollama selects a move.'}</p></div>
              <div className="setting-block"><ThinkingToggle enabled={!!draft.extendedThinking} onChange={v => setDraft(c => ({ ...c, extendedThinking: v }))}/>
                <p className="field-note">{draft.pureLlm ? 'Allow longer Ollama reasoning without solver assistance.' : 'Extended thinking searches larger clue groups and allows longer Ollama reasoning.'}</p></div>
              <div className="setting-block model-block"><div className="field-heading"><Cpu size={15}/> Local model</div>
                <label className="field-label">Ollama model<select className="pong-select" value={draft.model} disabled={!models.length}
                  onChange={e => setDraft(c => ({ ...c, model: e.target.value }))}>
                  {Array.from(new Set([draft.model,...models])).map(m => <option key={m}>{m}</option>)}</select></label>
                <label className="field-label playback-field">Autoplay speed<select value={draft.playbackDelayMs ?? 500}
                  onChange={e => setDraft(c => ({ ...c, playbackDelayMs: Number(e.target.value) }))}>
                  <option value={250}>Fast</option><option value={500}>Normal</option><option value={1500}>Slow</option></select></label></div>
            </>}
          </AgentSettingsGate>
          <LiveSettingsApply paused={live.paused} canApply={config.mode === 'agent' && !state.outcome && live.paused}
            dirty={dirty} sameMode={draft.mode === config.mode && draft.difficulty === config.difficulty} busy={busy || !!saveError}
            onApply={() => live.apply(draft, () => { setStep(false); setConfig({ ...draft }); })}/>
          <button className="start-button" disabled={busy} onClick={() => start()}><Play size={17} fill="currentColor"/> Start new board <ArrowRight size={17} className="start-arrow"/></button>
          <p className="start-note">{dirty ? 'Apply while paused or start a new board.' : 'Settings apply to the next board.'}</p>
        </section></aside>
      </div>
      <section className="activity-card panel"><div className="section-title"><span className="section-icon"><Lightbulb size={18}/></span><div><h2>Action log</h2><p>Recent reveals, flags and agent decisions</p></div></div>
        {!entries.length ? <div className="log-empty"><span className="log-dash"/> Actions will appear here.</div> :
          <div className="log-list">{entries.slice(-20).map((e,i) => <div className="log-item" key={i}><span><strong>{e.action.type} · Square {e.action.index+1}</strong>
            <small>{e.actor === 'human' ? 'You' : e.actor === 'engine' ? 'Solver fallback' : 'Ollama'}</small>{e.reason && <p className="log-reason">{e.reason}</p>}</span></div>)}</div>}
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Cpu size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
