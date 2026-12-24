'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, Bot, Check, Cpu, Gamepad2, MousePointer2, Pause, Play, RotateCcw, Settings2, Swords, UserRound } from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';
import { PongField } from '@/components/pong-field';
import { SaveStatus } from '@/components/save-status';
import { PureLlmToggle } from '@/components/pure-llm-toggle';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { AgentSettingsGate, LiveSettingsApply } from '@/components/agent-settings-gate';
import { usePersistentSession } from '@/lib/persistence/use-session';
import { useLiveAgentControls } from '@/lib/persistence/use-live-agent';
import type { PongDecision } from '@/lib/persistence/types';
import { BALL_SPEEDS, appendRun, clamp, FIELD_H, paddlePosition, newPong, paddleTarget, preferredAim, tickPong, type Aim, type BallSpeed, type PongConfig, type PongRun, type PongState, type Side } from '@/lib/pong/game';

const defaults: PongConfig = { mode: 'human', model: 'gemma4:e2b', opponentModel: 'qwen3.5:4b', difficulty: 'hard', extendedThinking: false, pureLlm: false, ballSpeed: 'normal', targetScore: 5 };
const newSeed = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
export default function PongPage() {
  const { save, retry, reset, busy, saveError } = usePersistentSession();
  const [config, setConfig] = useState(defaults), [draft, setDraft] = useState(defaults);
  const [state, setState] = useState<PongState>(() => newPong(12345));
  const live = useRef(state), runs = useRef<PongRun[]>([]), decisions = useRef<PongDecision[]>([]);
  const aims = useRef<Record<Side,Aim>>({ left: 'center', right: 'center' });
  const direct = useRef<Record<Side,number>>({ left: FIELD_H/2, right: FIELD_H/2 });
  const [pureStatus, setPureStatus] = useState<Partial<Record<Side, 'updating' | 'offline'>>>({});
  const target = useRef(FIELD_H/2), keys = useRef(new Set<string>());
  const flushTask = useRef<Promise<boolean> | null>(null), transitioning = useRef(false);
  const [running, setRunning] = useState(false), [ready, setReady] = useState(false), [transition, setTransition] = useState(false);
  const [models, setModels] = useState<string[]>([]), [error, setError] = useState('');
  const [latest, setLatest] = useState<Partial<Record<Side,PongDecision>>>({});
  const liveControls = useLiveAgentControls({ agentMode: config.mode === 'agents', ongoing: !state.outcome,
    context: { game: 'pong', config, seed: state.seed }, save, busy: busy || transition, saveError, setRunning });
  const dirty = JSON.stringify(config) !== JSON.stringify(draft);

  useEffect(() => {
    const timer = setTimeout(() => {
      const initial = newPong(newSeed()); live.current = initial; setState(initial); setReady(true); setRunning(true);
      fetch('/api/models').then(r => r.json()).then(data => {
        const list: string[] = Array.isArray(data.models) ? data.models : [];
        setModels(list);
        if (list.length) {
          const choose = (c: PongConfig) => ({ ...c, model: list.includes(c.model) ? c.model : list[0],
            opponentModel: list.includes(c.opponentModel) ? c.opponentModel : list[1] || list[0] });
          setConfig(choose); setDraft(choose);
        }
      }).catch(() => {});
    },0);
    return () => clearTimeout(timer);
  }, []);

  const flush = useCallback(async function flushPending(): Promise<boolean> {
    if (flushTask.current) {
      const ok = await flushTask.current;
      return ok ? flushPending() : false;
    }
    if (!runs.current.length && !decisions.current.length) return true;
    const batch = runs.current, choices = decisions.current;
    runs.current = []; decisions.current = [];
    const task = save({ game: 'pong', config, seed: live.current.seed }, { kind: 'move', action: {
      actor: config.mode === 'human' ? 'human' : 'engine', pongRuns: batch, pongDecisions: choices,
    } }, () => {});
    flushTask.current = task;
    const ok = await task;
    flushTask.current = null;
    if (!ok) setRunning(false);
    return ok;
  }, [save, config]);
  useEffect(() => {
    if (!ready || !running || state.outcome || saveError || transition) return;
    let raf = 0, last = 0, accumulator = 0, cancelled = false;
    function frame(now: number) {
      if (cancelled) return;
      if (!last) last = now;
      accumulator += Math.min(100,now-last); last = now;
      if (!transitioning.current) {
        let changed = false;
        while (accumulator >= 1000/60 && !live.current.outcome) {
          accumulator -= 1000/60;
          const current = live.current;
          if (config.mode === 'human') {
            if (keys.current.has('w') || keys.current.has('ArrowUp')) target.current -= 11;
            if (keys.current.has('s') || keys.current.has('ArrowDown')) target.current += 11;
          }
          const left = config.mode === 'human' ? Math.round(clamp(target.current,0,FIELD_H))
            : config.pureLlm ? direct.current.left : paddleTarget(current,'left',aims.current.left,config.difficulty);
          const right = config.pureLlm ? direct.current.right : paddleTarget(current,'right',aims.current.right,config.difficulty);
          const next = tickPong(current,left,right,config);
          appendRun(runs.current,left,right); live.current = next; changed = true;
          const ticks = runs.current.reduce((n,r) => n+r.ticks,0);
          if (next.outcome || next.leftScore !== current.leftScore || next.rightScore !== current.rightScore || ticks >= 120) {
            if (!flushTask.current || next.outcome) void flush();
            break;
          }
        }
        if (changed) setState(live.current);
        if (live.current.outcome) { setRunning(false); return; }
      } else accumulator = 0;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => { cancelled = true; cancelAnimationFrame(raf); };
  }, [ready, running, state.outcome, saveError, transition, config, flush]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return;
      if (['w','s','ArrowUp','ArrowDown'].includes(e.key)) { keys.current.add(e.key); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key);
    const blur = () => keys.current.clear();
    window.addEventListener('keydown',down); window.addEventListener('keyup',up); window.addEventListener('blur',blur);
    return () => { window.removeEventListener('keydown',down); window.removeEventListener('keyup',up); window.removeEventListener('blur',blur); };
  }, []);
  useEffect(() => {
    if (!running || !ready || state.outcome || config.pureLlm) return;
    const controller = new AbortController();
    const requestSide = async (side: Side) => {
      const model = side === 'left' ? config.model : config.mode === 'human' ? config.model : config.opponentModel;
      const current = live.current;
      aims.current[side] = preferredAim(current,side);
      try {
        const response = await fetch('/api/pong/strategy', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: controller.signal, body: JSON.stringify({ state: current, side, model, extendedThinking: config.extendedThinking, ballSpeed: config.ballSpeed ?? 'normal' }) });
        const data = await response.json();
        if (controller.signal.aborted || !response.ok || !['top','center','bottom'].includes(data.aim)) return;
        const decision = data as PongDecision;
        aims.current[side] = decision.aim!; decisions.current.push(decision);
        setLatest(prev => ({ ...prev, [side]: decision }));
      } catch { /* Predictive paddle control continues while the model is unavailable. */ }
    };
    const requestBoth = () => { if (config.mode === 'agents') void requestSide('left'); void requestSide('right'); };
    requestBoth();
    // Avoid overlapping slow thinking requests. Each cycle has its own cancellation scope.
    const interval = setInterval(requestBoth, config.extendedThinking ? 90000 : 8500);
    return () => { clearInterval(interval); controller.abort(); };
  }, [running, ready, state.outcome, config]);
  useEffect(() => {
    if (!ready || !running || !config.pureLlm || state.outcome) return;
    const controller = new AbortController();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const sides: Side[] = config.mode === 'agents' ? ['left','right'] : ['right'];
    async function updatePosition(side: Side) {
      if (controller.signal.aborted) return;
      const model = side === 'left' || config.mode === 'human' ? config.model : config.opponentModel;
      setPureStatus(prev => ({ ...prev, [side]: 'updating' }));
      try {
        const response = await fetch('/api/pong/action', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: controller.signal, body: JSON.stringify({ state: live.current, side, model, extendedThinking: config.extendedThinking, ballSpeed: config.ballSpeed ?? 'normal' }) });
        const data = await response.json();
        if (!response.ok || !Number.isInteger(data.paddleY)) throw new Error(data.error || 'Model position unavailable.');
        if (controller.signal.aborted) return;
        direct.current[side] = paddlePosition(data.paddleY);
        setPureStatus(prev => ({ ...prev, [side]: 'updating' }));
        const decision = data as PongDecision;
        decisions.current.push(decision);
        setLatest(prev => ({ ...prev, [side]: decision }));
      } catch {
        if (!controller.signal.aborted) setPureStatus(prev => ({ ...prev, [side]: 'offline' }));
      } finally {
        if (!controller.signal.aborted) {
          const timer = setTimeout(() => { timers.delete(timer); void updatePosition(side); }, 300);
          timers.add(timer);
        }
      }
    }
    for (const side of sides) void updatePosition(side);
    return () => { controller.abort(); for (const timer of timers) clearTimeout(timer); };
  }, [ready, running, config, state.outcome]);

  function resetPure() {
    direct.current = { left: live.current.left, right: live.current.right };
    setPureStatus({});
  }
  async function toggle() {
    if (transitioning.current || busy || saveError || state.outcome) return;
    if (!running) {
      setError('');
      if (config.mode === 'agents' && !liveControls.paused) {
        transitioning.current = true; setTransition(true);
        const ok = await flush();
        transitioning.current = false; setTransition(false);
        if (ok) liveControls.toggle();
        return;
      }
      if (config.mode === 'agents') liveControls.toggle(); else setRunning(true);
      return;
    }
    transitioning.current = true; setTransition(true); setRunning(false); resetPure();
    const ok = await flush();
    transitioning.current = false; setTransition(false);
    if (ok && config.mode === 'agents') liveControls.toggle();
  }
  async function start(next: PongConfig) {
    if (transitioning.current || busy) return;
    transitioning.current = true; setTransition(true); setRunning(false);
    const ok = await flush();
    if (!ok || !reset()) { transitioning.current = false; setTransition(false); return; }
    liveControls.resetControls(); resetPure();
    const initial = newPong(newSeed()); live.current = initial; runs.current = []; decisions.current = [];
    aims.current = { left: 'center', right: 'center' }; direct.current = { left: initial.left, right: initial.right }; target.current = FIELD_H/2;
    setState(initial); setConfig({ ...next }); setDraft({ ...next }); setLatest({}); setError('');
    transitioning.current = false; setTransition(false); setRunning(true);
  }
  function point(e: React.PointerEvent<HTMLDivElement>) {
    if (config.mode !== 'human') return;
    const rect = e.currentTarget.getBoundingClientRect();
    target.current = clamp((e.clientY-rect.top)/rect.height*FIELD_H,0,FIELD_H);
  }
  const agentLabel = (side: Side) => config.mode === 'human' ? side === 'left' ? 'You' : 'Ollama agent' : side === 'left' ? 'Agent left' : 'Agent right';
  return <div className="app-shell"><LabHeader game="pong"/>
    <main className="workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GAME LAB / ARCADE</div>
        <h1>Pong arena<span className="heading-dot">.</span></h1><p>Rally against a local agent or watch two agents compete in real time.</p></div></div>
      <div className="arena-layout">
        <section className="board-card panel">
          <div className="card-heading"><div className="section-title"><span className="section-icon"><Gamepad2 size={19}/></span><div><h2>Rally court</h2><p>First to {config.targetScore} points · {config.ballSpeed ?? 'normal'} ball</p></div></div>
            <span className="turn-pill"><span/>{state.outcome ? state.outcome === 'left' && config.mode === 'human' ? 'You win' : agentLabel(state.outcome) + ' wins' : running ? 'Playing' : 'Paused'}</span></div>
          <div className="pong-stage">
            <div className="pong-players"><span className="mark-X">{agentLabel('left')}</span><span>VS</span><span className="mark-O">{agentLabel('right')}</span></div>
            <div className="pong-court" onPointerMove={point} onPointerDown={point}><PongField state={state}/>
              {(!running || state.outcome) && <div className="pong-overlay">{state.outcome ? 'Match complete' : 'Paused'}</div>}</div>
            <div className="board-hint"><MousePointer2 size={15}/>{config.mode === 'human' ? 'Move with W/S, arrow keys, or pointer' : 'Both paddles are controlled by agents'}</div>
          </div>
          <div className="board-footer"><span className="move-count"><Activity size={16}/> {state.hits} returns · {Math.round(Math.max(state.longestRally,state.rallyTicks)/60)}s longest rally</span>
            <div className="footer-actions"><button className="small-button" disabled={!ready || busy || transition || !!saveError || !!state.outcome} onClick={() => void toggle()}>
              {(config.mode === 'agents' ? liveControls.paused : !running) ? <Play size={15}/> : <Pause size={15}/>} {config.mode === 'agents' && !running && !liveControls.paused ? 'Pause to edit' : (config.mode === 'agents' ? liveControls.paused : !running) ? 'Resume' : 'Pause'}</button>
              <button className="small-button" disabled={busy || transition} onClick={() => void start(config)}><RotateCcw size={15}/> Restart</button></div></div>
          <SaveStatus error={saveError} busy={busy} retry={() => void retry()}/>
          {error && <div className="inline-error">{error}</div>}
        </section>
        <aside className="side-column"><section className="settings-card panel">
          <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Match setup</h2><p>Configure the next match</p></div></div>
          <AgentSettingsGate locked={liveControls.locked} notice={liveControls.notice} onBlocked={liveControls.showNotice}>
            <div className="setting-block"><div className="field-heading">Play mode</div><div className="mode-options">
              {(['human','agents'] as const).map(mode => <button key={mode} className={'mode-option ' + (draft.mode === mode ? 'selected' : '')} aria-pressed={draft.mode === mode} onClick={() => setDraft(v => ({ ...v, mode }))}>
                <span className="mode-icon">{mode === 'human' ? <UserRound size={21}/> : <Swords size={21}/>}</span><strong>{mode === 'human' ? 'Player vs AI' : 'AI vs AI'}</strong>
                <small>{mode === 'human' ? 'Play left' : 'Watch both'}</small>{draft.mode === mode && <span className="selected-check"><Check size={11}/></span>}</button>)}
            </div></div>
            <div className="setting-block"><div className="field-heading">Agent difficulty</div><div className="difficulty-options">
              {(['easy','medium','hard'] as const).map(d => <button key={d} className={draft.difficulty === d ? 'chosen' : ''} aria-pressed={draft.difficulty === d} onClick={() => setDraft(v => ({ ...v, difficulty: d }))}>{d[0].toUpperCase()+d.slice(1)}</button>)}
            </div><p className="field-note">Controls paddle speed and interception accuracy.</p></div>
            <label className="field-label playback-field">Ball speed
              <select value={draft.ballSpeed ?? 'normal'} onChange={e => setDraft(c => ({ ...c, ballSpeed: e.target.value as BallSpeed }))}>
                {BALL_SPEEDS.map(speed => <option key={speed} value={speed}>{({ slowest: 'Slowest · ⅛×', slow: 'Slow · ½×', normal: 'Normal · 1×', fast: 'Fast · 1.5×' })[speed]}</option>)}
              </select>
              <small className="field-note">Slowest gives the LLM more time to update its paddle position.</small>
            </label>
            <div className="setting-block"><PureLlmToggle enabled={!!draft.pureLlm} onChange={v => setDraft(c => ({ ...c, pureLlm: v, ballSpeed: v ? 'slowest' : c.ballSpeed }))}/>
              <p className="field-note">{draft.pureLlm ? 'The court stays live. The model updates paddle positions in the background without explanations.' : 'Paddles use real-time prediction with model-selected shot strategy.'}</p></div>
            <div className="setting-block"><ThinkingToggle enabled={!!draft.extendedThinking} onChange={v => setDraft(c => ({ ...c, extendedThinking: v }))}/>
              <p className="field-note">{draft.pureLlm ? 'Longer reasoning can make position updates less frequent. The court keeps moving.' : 'Longer reasoning runs in the background. Rallies continue.'}</p></div>
            <div className="setting-block model-block"><div className="field-heading"><Cpu size={15}/> Local models</div>
              <label className="field-label">{draft.mode === 'agents' ? 'Left agent' : 'Ollama model'}<select className="pong-select" value={draft.model} disabled={!models.length} onChange={e => setDraft(v => ({ ...v, model: e.target.value }))}>
                {Array.from(new Set([draft.model,...models])).map(m => <option key={m}>{m}</option>)}</select></label>
              {draft.mode === 'agents' && <label className="field-label">Right agent<select className="pong-select" value={draft.opponentModel} disabled={!models.length} onChange={e => setDraft(v => ({ ...v, opponentModel: e.target.value }))}>
                {Array.from(new Set([draft.opponentModel,...models])).map(m => <option key={m}>{m}</option>)}</select></label>}
            </div>
            <label className="field-label playback-field">Winning score<select value={draft.targetScore} onChange={e => setDraft(v => ({ ...v, targetScore: Number(e.target.value) }))}>
              {[3,5,7,11].map(n => <option key={n} value={n}>First to {n}</option>)}</select></label>
          </AgentSettingsGate>
          <LiveSettingsApply paused={liveControls.paused} canApply={config.mode === 'agents' && !state.outcome && liveControls.paused}
            dirty={dirty} sameMode={draft.mode === config.mode && draft.targetScore === config.targetScore} busy={busy || transition || !!saveError}
            onApply={() => liveControls.apply(draft, () => { resetPure(); setConfig({ ...draft }); })}/>
          <button className="start-button" disabled={busy || transition} onClick={() => void start(draft)}><Play size={17} fill="currentColor"/> Start new match <ArrowRight size={17} className="start-arrow"/></button>
          <p className="start-note">{dirty ? 'Apply while paused or start a new match.' : 'Settings apply when you start a new match.'}</p>
        </section></aside>
      </div>
      <section className="activity-card panel"><div className="section-title"><span className="section-icon"><Bot size={18}/></span><div><h2>{config.pureLlm ? 'LLM paddle control' : 'Agent strategy'}</h2><p>{config.pureLlm ? 'Latest model-selected positions' : 'Latest return decisions'}</p></div></div>
        <div className="log-list">{(['left','right'] as const).filter(side => config.mode === 'agents' || side === 'right').map(side =>
          <div className="log-item" key={side}><span><strong>{agentLabel(side)} · {latest[side]?.paddleY !== undefined ? 'y=' + latest[side]?.paddleY : latest[side]?.paddleAction ?? latest[side]?.aim ?? (config.pureLlm ? 'Holding position' : 'Predictive tracking')}</strong>
            <small>{latest[side]?.actor === 'engine' ? 'Engine fallback' : latest[side]?.model ?? 'Awaiting decision'}</small>
            {config.pureLlm && pureStatus[side] === 'offline' && <p className="log-reason">Model unavailable. Holding the last target and retrying.</p>}
            {latest[side]?.reason && <p className="log-reason">{latest[side]?.reason}</p>}</span></div>)}</div>
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Cpu size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
