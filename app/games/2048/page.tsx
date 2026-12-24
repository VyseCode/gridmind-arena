'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bot, Check, ChevronDown, Cpu, Hash, Keyboard, MessageSquareText, Pause, Play, RotateCcw, Settings2, Shield, Sparkles, StepForward, Undo2, UserRound, Trophy, Timer, BrainCircuit } from 'lucide-react';
import { usePersistentSession } from '@/lib/persistence/use-session';
import { AgentSettingsGate, LiveSettingsApply } from '@/components/agent-settings-gate';
import { useLiveAgentControls } from '@/lib/persistence/use-live-agent';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { SaveStatus } from '@/components/save-status';
import type { ModelTrace, TileState } from '@/lib/persistence/types';
import { LabHeader, Logo } from '@/components/lab-header';
import { assessPosition, CLASSIC_BUDGET_MS, decisionBudget, DEFAULT_MAX_SECONDS, searchLimits, type AgentStrategy, type DecisionReport } from '@/lib/2048/planning';
import { DIRECTIONS, newBoard, slide, validDirections, type Direction, type TileBoard, type TileDifficulty } from '@/lib/2048/game';

type Settings = { mode: 'manual' | 'agent'; difficulty: TileDifficulty; model: string; maxTimeSeconds: number; strategy: AgentStrategy; extendedThinking: boolean; playbackDelayMs?: number };
type Entry = { direction: Direction; gain: number; actor: 'human' | 'ollama' | 'engine'; reason?: string; reasonSource?: 'model' | 'rules'; decision?: DecisionReport };
type Game = { board: TileBoard; score: number; entries: Entry[] };
const defaultSettings: Settings = { mode: 'manual', difficulty: 'hard', model: 'gemma4:e2b', maxTimeSeconds: DEFAULT_MAX_SECONDS, strategy: 'adaptive', extendedThinking: false, playbackDelayMs: 700 };
const initialBoard = [0,0,0,0,0,2,0,0,0,0,2,0,0,0,0,0];
const arrows = { up: ArrowUp, right: ArrowRight, down: ArrowDown, left: ArrowLeft };
const keyDirections: Record<string, Direction> = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left' };
const makeGame = (): Game => ({ board: newBoard(), score: 0, entries: [] });

export default function Game2048() {
  const { save, retry, reset, busy, saveError } = usePersistentSession();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [draft, setDraft] = useState<Settings>(defaultSettings);
  const [game, setGame] = useState<Game>({ board: initialBoard, score: 0, entries: [] });
  const [past, setPast] = useState<Game[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [best, setBest] = useState(0);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const delay = settings.playbackDelayMs ?? 700;
  const [error, setError] = useState('');
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const legal = validDirections(game.board);
  const over = legal.length === 0;
  const latest = game.entries.findLast(e => e.actor !== 'human');
  const maxTile = Math.max(...game.board);
  const dirty = JSON.stringify(settings) !== JSON.stringify(draft);
  const liveControls = useLiveAgentControls({ agentMode: settings.mode === 'agent', ongoing: !over,
    context: { game: '2048', config: settings, board: game.board }, save, busy, saveError, setRunning });
  const position = useMemo(() => settings.mode === 'agent' && settings.strategy === 'adaptive' ? assessPosition(game.board) : null, [settings.mode, settings.strategy, game.board]);
  const budgetMs = position && settings.extendedThinking ? decisionBudget(position.pressure, settings.maxTimeSeconds) : settings.mode === 'agent' ? CLASSIC_BUDGET_MS : 0;
  const depthLimit = position && settings.extendedThinking ? searchLimits(position.pressure, settings.difficulty, budgetMs).depth : settings.difficulty === 'hard' ? 2 : 1;

  useEffect(() => {
    if (!thinking) return;
    const start = performance.now();
    const timer = setInterval(() => setElapsedMs(Math.round(performance.now() - start)), 250);
    return () => clearInterval(timer);
  }, [thinking]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setGame(makeGame());
      try {
        const legacyBest = Number(localStorage.getItem('gridmind-2048-best') || 0);
        if (Number.isSafeInteger(legacyBest) && legacyBest > 0) void fetch('/api/sessions/import-score', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ score: legacyBest }),
        }).catch(() => {});
      } catch { /* Browser storage unavailable. */ }
      fetch('/api/sessions?game=2048', { cache: 'no-store' }).then(r => r.json()).then(data => {
        const score = data.aggregates?.[0]?.bestScore;
        if (typeof score === 'number') setBest(prev => Math.max(prev, score));
      }).catch(() => {});
      setReady(true);
      fetch('/api/models').then(r => r.json()).then(data => {
        const list: string[] = Array.isArray(data.models) ? data.models : [];
        setModels(list);
        if (list.length) {
          const choose = (s: Settings) => ({ ...s, model: list.includes(s.model) ? s.model : list[0] });
          setSettings(choose); setDraft(choose);
        }
      }).catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!ready || game.score <= best) return;
    const timer = setTimeout(() => {
      setBest(game.score);

    }, 0);
    return () => clearTimeout(timer);
  }, [game.score, best, ready]);

  useEffect(() => {
    if (!ready || settings.mode !== 'agent' || over || (!running && !step)) return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(async () => {
      setElapsedMs(0); setThinking(true);
      try {
        const response = await fetch('/api/2048/move', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ board: game.board, difficulty: settings.difficulty, model: settings.model, maxTimeSeconds: settings.maxTimeSeconds, strategy: settings.strategy, extendedThinking: settings.extendedThinking }),
        });
        if (!response.ok) throw new Error('Could not get an agent move.');
        const data = await response.json() as { direction: Direction; actor: 'ollama' | 'engine'; reason?: string; reasonSource?: 'model' | 'rules'; decision?: DecisionReport; trace?: ModelTrace };
        if (cancelled) return;
        const moved = slide(game.board, data.direction);
        if (!DIRECTIONS.includes(data.direction) || !moved.changed) throw new Error('Agent returned an invalid move.');
        const saved = await save({ game: '2048', config: settings, board: game.board }, {
          kind: 'move', action: { direction: data.direction, actor: data.actor, reason: data.reason,
            reasonSource: data.reasonSource, decision: data.decision, trace: data.trace, model: settings.model, stepped: step },
        }, (result, retried) => {
          const state = result.event.afterState as TileState;
          setPast(prev => [...prev, game].slice(-100));
          setGame({ board: state.board, score: state.score, entries: [...game.entries, {
            direction: data.direction, gain: result.event.gain ?? 0, actor: data.actor, reason: data.reason,
            reasonSource: data.reasonSource, decision: data.decision,
          }].slice(-500) });
          if (retried && !step) setRunning(true);
        });
        if (!saved) setRunning(false);
        setStep(false); setError('');
      } catch (err) {
        if (!cancelled) { setError(err instanceof Error ? err.message : 'Agent request failed.'); setRunning(false); setStep(false); }
      } finally { if (!cancelled) setThinking(false); }
    }, step ? 0 : delay);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); setThinking(false); };
  }, [ready, settings, over, running, step, delay, game, save]);

  const moveHuman = useCallback((direction: Direction) => {
    if (!ready || settings.mode !== 'manual' || over || busy || saveError || !slide(game.board, direction).changed) return;
    void save({ game: '2048', config: settings, board: game.board }, { kind: 'move', action: { direction, actor: 'human' } }, result => {
      const state = result.event.afterState as TileState;
      setPast(prev => [...prev, game].slice(-100));
      setGame({ board: state.board, score: state.score, entries: [...game.entries, { direction, gain: result.event.gain ?? 0, actor: 'human' as const }].slice(-500) });
    });
  }, [ready, settings, over, busy, saveError, game, save]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && (['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName) || event.target.isContentEditable)) return;
      const direction = keyDirections[event.key] ?? keyDirections[event.key.toLowerCase()];
      if (!direction || settings.mode !== 'manual') return;
      event.preventDefault(); moveHuman(direction);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.mode, moveHuman]);

  function start(next: Settings = draft) {
    if (!reset()) return;
    liveControls.resetControls();
    setSettings({ ...next }); setDraft({ ...next }); setGame(makeGame()); setPast([]);
    setRunning(next.mode === 'agent'); setStep(false); setError(''); setReady(true);
  }
  function undo() {
    if (!past.length || busy || saveError) return;
    void save({ game: '2048', config: settings, board: game.board }, { kind: 'undo', count: 1 }, result => {
      const state = result.event.afterState as TileState;
      setRunning(false); setStep(false);
      setGame({ ...past[past.length - 1], board: state.board, score: state.score });
      setPast(prev => prev.slice(0,-1)); setError('');
    });
  }
  function endTouch(x: number, y: number) {
    if (!touchStart.current) return;
    const dx = x - touchStart.current.x, dy = y - touchStart.current.y;
    touchStart.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    moveHuman(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up');
  }

  return <div className="app-shell"><LabHeader game="2048"/>
    <main className="workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GAME LAB <span className="eyebrow-slash">/</span> PUZZLE</div>
        <h1>2048 arena<span className="heading-dot">.</span></h1><p>Slide, merge and plan ahead. Play solo or watch a local agent solve the board.</p></div></div>
      <div className="arena-layout">
        <section className="board-card panel">
          <div className="card-heading"><div className="section-title"><span className="section-icon"><Hash size={19}/></span><div><h2>Tile board</h2><p>4 × 4 sliding puzzle</p></div></div>
            <span className="turn-pill"><span/>{over ? 'Game over' : settings.mode === 'manual' ? 'Your turn' : thinking ? settings.extendedThinking ? 'Agent thinking' : 'Agent playing' : running ? 'Autoplay' : 'Paused'}</span>
          </div>
          <div className="tile-stats"><div><small>Score</small><strong>{game.score.toLocaleString()}</strong></div><div><small>Best score</small><strong><Trophy size={15}/>{best.toLocaleString()}</strong></div><div><small>Highest tile</small><strong>{maxTile}</strong></div></div>
          <div className="board-stage tile-stage">
            <div className="tile-board" role="group" aria-label="2048 tile board"
              onTouchStart={e => { touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
              onTouchEnd={e => endTouch(e.changedTouches[0].clientX, e.changedTouches[0].clientY)}>
              {game.board.map((value, i) => <div key={i} className={'tile tile-value-' + value} aria-label={value ? String(value) : 'Empty'}>{value || ''}</div>)}
            </div>
            {settings.mode === 'manual' ? <div className="tile-controls">
              {DIRECTIONS.map(d => { const Icon = arrows[d]; return <button key={d} className="small-button" aria-label={'Move ' + d} disabled={!ready || !legal.includes(d) || busy || !!saveError} onClick={() => moveHuman(d)}><Icon size={17}/></button>; })}
            </div> : <div className="board-hint"><Bot size={15}/>{thinking ? 'Agent is choosing a direction' : running ? 'Agent autoplay is running' : 'Autoplay paused'}</div>}
            {settings.mode === 'manual' && <div className="board-hint"><Keyboard size={15}/> Use arrow keys, WASD, or swipe the board</div>}
            {maxTile >= 2048 && <div className="milestone">2048 reached! Keep playing for a higher score.</div>}
          </div>
          <div className="board-footer"><span className="move-count"><Activity size={16}/> <b>{game.entries.length}</b> moves</span>
            <div className="footer-actions">
              {settings.mode === 'agent' && !over && <><button className="small-button" disabled={!!saveError || busy} onClick={() => { setStep(false); liveControls.toggle(); }}>{liveControls.paused ? <Play size={15}/> : <Pause size={15}/>} {liveControls.paused ? 'Resume' : running ? 'Pause' : 'Pause to edit'}</button>
                {liveControls.paused && <button className="small-button" disabled={thinking || step || busy || !!saveError} onClick={() => setStep(true)}><StepForward size={15}/> Step</button>}</>}
              <button className="small-button" disabled={!past.length || busy || !!saveError || (settings.mode === 'agent' && !liveControls.paused)} onClick={undo}><Undo2 size={15}/> Undo</button>
              <button className="small-button" disabled={busy} onClick={() => start(settings)}><RotateCcw size={15}/> Restart</button>
            </div>
          </div>
          {latest && <div className="agent-commentary commentary-O"><span className="commentary-icon"><MessageSquareText size={18}/></span>
            <div><div className="commentary-heading"><strong>Move explanation</strong><span>{latest.direction}</span></div><p>{latest.reason}</p>
              <small>{latest.actor === 'engine' ? 'Engine fallback' : settings.model} · {latest.reasonSource === 'model' ? 'Agent explanation' : 'Rules-based explanation'}</small>
              {latest.decision && <small className="decision-meta">{latest.decision.pressure} · {(latest.decision.elapsedMs / 1000).toFixed(1)}s / {(latest.decision.budgetMs / 1000).toFixed(1)}s budget · depth {latest.decision.depth}{latest.decision.timedOut ? ' · Time limit reached' : ''}{latest.decision.modelThinking ? ' · Model thinking enabled' : ''}</small>}
            </div></div>}
          <SaveStatus error={saveError} busy={busy} retry={() => void retry()}/>
          {error && <div className="inline-error">{error}</div>}
        </section>
        <aside className="side-column"><section className="settings-card panel">
          <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Game setup</h2><p>Configure your next board</p></div></div>
          <AgentSettingsGate locked={liveControls.locked} notice={liveControls.notice} onBlocked={liveControls.showNotice}>
          <div className="setting-block"><div className="field-heading">Play mode</div><div className="mode-options">
            {(['manual','agent'] as const).map(mode => <button key={mode} aria-pressed={draft.mode === mode} className={'mode-option ' + (draft.mode === mode ? 'selected' : '')} onClick={() => setDraft(v => ({ ...v, mode }))}>
              <span className="mode-icon">{mode === 'manual' ? <UserRound size={21}/> : <Bot size={21}/>}</span><strong>{mode === 'manual' ? 'Solo play' : 'AI autoplay'}</strong><small>{mode === 'manual' ? 'You control' : 'Agent controls'}</small>
              {draft.mode === mode && <span className="selected-check"><Check size={11}/></span>}</button>)}
          </div></div>
          {draft.mode === 'agent' && <>
            <div className="setting-block"><div className="field-heading">Difficulty</div><div className="difficulty-options">
              {(['easy','medium','hard'] as const).map(d => <button key={d} aria-pressed={draft.difficulty === d} className={draft.difficulty === d ? 'chosen' : ''} onClick={() => setDraft(v => ({ ...v, difficulty: d }))}>
                {d === 'easy' ? <Sparkles size={14}/> : d === 'medium' ? <Activity size={14}/> : <Shield size={14}/>} {d[0].toUpperCase()+d.slice(1)}</button>)}
            </div><p className="field-note">{draft.difficulty === 'hard' ? 'Looks ahead across possible tile spawns.' : draft.difficulty === 'medium' ? 'Favors strong immediate positions.' : 'Allows any legal direction.'}</p></div>
            <div className="setting-block">
              <div className="field-heading"><BrainCircuit size={15}/> Decision strategy</div>
              <div className="strategy-options">
                {(['adaptive','classic'] as const).map(strategy => <button key={strategy} aria-pressed={draft.strategy === strategy}
                  className={'strategy-option ' + (draft.strategy === strategy ? 'chosen' : '')} onClick={() => setDraft(v => ({ ...v, strategy }))}>
                  <strong>{strategy === 'adaptive' ? 'Adaptive' : 'Classic'}</strong>
                  <small>{strategy === 'adaptive' ? 'Risk-based search' : 'v0.2-style play'}</small>
                </button>)}
              </div>
              <p className="field-note">{draft.strategy === 'adaptive' ? 'With extended thinking, adjusts search depth and time to board pressure.' : 'Uses the original shallow heuristic and fixed 120s timeout.'}</p>
            </div>
            <div className="setting-block">
              <ThinkingToggle enabled={draft.extendedThinking} onChange={v => setDraft(s => ({ ...s, extendedThinking: v }))}/>
              <p className="field-note">{draft.extendedThinking ? 'Allows longer reasoning and deeper adaptive search.' : 'Uses shallow search and a short model response.'}</p>
            </div>
            {draft.strategy === 'adaptive' && draft.extendedThinking && <div className="setting-block model-block">
              <div className="field-heading"><Timer size={15}/> Maximum move time <strong className="time-value">{draft.maxTimeSeconds}s</strong></div>
              <input className="time-range" type="range" min="10" max="180" step="5" value={draft.maxTimeSeconds}
                aria-label="Maximum move time in seconds" onChange={e => setDraft(v => ({ ...v, maxTimeSeconds: Number(e.target.value) }))}/>
              <div className="range-labels"><span>10s</span><span>180s</span></div>
              <p className="field-note">Calm boards use a shorter budget. Critical boards can use the full limit.</p>
            </div>}
            <div className="setting-block model-block"><div className="field-heading">Local model</div>
              <label className="field-label">Ollama model<span className="select-wrap"><Cpu size={17}/><select value={draft.model} disabled={!models.length} onChange={e => setDraft(v => ({ ...v, model: e.target.value }))}>
                {Array.from(new Set([draft.model,...models])).map(m => <option key={m}>{m}</option>)}</select><ChevronDown size={16}/></span></label>
              <div className="model-status"><span className={'tiny-dot ' + (!models.length ? 'muted' : '')}/>{models.length ? `${models.length} local models available` : 'No local model available · fallback enabled'}</div>
            </div>
          </>}
          {draft.mode === 'agent' && <label className="field-label playback-field">Autoplay speed
            <select value={draft.playbackDelayMs ?? 700} onChange={e => setDraft(v => ({ ...v, playbackDelayMs: Number(e.target.value) }))}>
              <option value={250}>Fast</option><option value={700}>Normal</option><option value={1800}>Slow</option>
            </select></label>}
          </AgentSettingsGate>
          <LiveSettingsApply paused={liveControls.paused} canApply={settings.mode === 'agent' && !over && liveControls.paused}
            dirty={dirty} sameMode={draft.mode === settings.mode} busy={busy || !!saveError}
            onApply={() => liveControls.apply(draft, () => { setStep(false); setSettings({ ...draft }); })}/>
          <button className="start-button" disabled={busy} onClick={() => start()}><Play size={17} fill="currentColor"/> Start new board <ArrowRight size={17} className="start-arrow"/></button>
          <p className="start-note">{dirty ? liveControls.paused ? 'Apply to this board or start a new one.' : 'Start a new board to apply changes.' : 'Your current settings are selected.'}</p>
        </section>
        {settings.mode === 'agent' && <div className={'decision-panel pressure-' + (!settings.extendedThinking ? 'classic' : position?.pressure ?? 'classic')}>
          <div className="decision-panel-head"><BrainCircuit size={18}/><strong>Decision monitor</strong><span className="pressure-badge">{!settings.extendedThinking ? 'fast' : position?.pressure ?? 'classic'}</span></div>
          <p>{!settings.extendedThinking ? 'Fast play uses shallow search and short explanations.' : position?.description ?? 'Original heuristic with a fixed time limit.'}</p>
          <div className="decision-stats"><span>Time budget <b>{(budgetMs / 1000).toFixed(1)}s</b></span><span>Search depth <b>up to {depthLimit}</b></span></div>
          <div className="budget-track"><span style={{ width: thinking ? `${Math.min(100, elapsedMs / budgetMs * 100)}%` : '0%' }}/></div>
          <small>{thinking ? `${(elapsedMs / 1000).toFixed(1)}s elapsed` : !settings.extendedThinking ? 'Fast play · fixed 120s timeout.' : settings.strategy === 'classic' ? 'Classic uses a fixed 120s limit.' : 'Budget adjusts with the board position.'}</small>
        </div>}
        </aside>
      </div>
      <section className="activity-card panel"><div className="section-title"><span className="section-icon"><MessageSquareText size={18}/></span><div><h2>Move log</h2><p>Directions, points and agent explanations</p></div></div>
        {!game.entries.length ? <div className="log-empty"><span className="log-dash"/> Moves will appear here.</div> :
          <div className="log-list">{game.entries.slice(-30).map((entry,i) => <div className="log-item" key={i}>
            <span className="log-mark mark-O">{(() => { const Icon = arrows[entry.direction]; return <Icon size={17}/>; })()}</span>
            <span><strong>{entry.direction} · +{entry.gain} points</strong><small>{entry.actor === 'human' ? 'You' : entry.actor === 'engine' ? 'Engine fallback' : 'Ollama'}{entry.reasonSource === 'rules' ? ' · Rules-based explanation' : ''}</small>
              {entry.reason && <p className="log-reason">{entry.reason}</p>}
              {entry.decision && <small>{entry.decision.pressure} · {(entry.decision.elapsedMs / 1000).toFixed(1)}s · depth {entry.decision.depth}{entry.decision.timedOut ? ' · Timeout' : ''}</small>}</span></div>)}</div>}
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Cpu size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
