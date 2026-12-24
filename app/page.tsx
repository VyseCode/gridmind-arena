'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDownUp, ArrowRight, Bot, Check, ChevronDown, Circle, CircleHelp,
  Cpu, Crosshair, Grid2X2, History, Layers3, Pause, Play, RotateCcw, Settings2,
  Shield, Sparkles, Swords, Undo2, UserRound, X, Zap, MessageSquareText
} from 'lucide-react';
import { boardFrom, result, winningLine, type Config, type Difficulty, type Mark, type Match, type Move } from '@/lib/game';

const initialConfig: Config = { mode: 'human', difficulty: 'hard', model: 'gemma4:e2b', opponentModel: 'qwen3.5:4b', humanMark: 'X' };
const storageKey = 'gridmind-matches-v1';
function createMatchId() { return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(36).slice(2); }
const difficultyLabels: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

function Logo() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36" fill="none"><path d="M7 7h9v9H7zM20 7h9v9h-9zM7 20h9v9H7z" fill="currentColor"/><path d="M20 20h9v9h-9z" stroke="currentColor" strokeWidth="2"/><path d="m22 22 5 5m0-5-5 5" stroke="currentColor" strokeWidth="1.5"/></svg></span>;
}
function MarkIcon({ mark, size = 28 }: { mark: Mark; size?: number }) {
  return mark === 'X' ? <X size={size} strokeWidth={2.7} aria-hidden="true" /> : <Circle size={size * .82} strokeWidth={3} aria-hidden="true" />;
}
function Player({ mark, name, detail, active }: { mark: Mark; name: string; detail: string; active: boolean }) {
  return <div className={'player ' + (active ? 'player-active' : '')}>
    <span className={'player-icon mark-' + mark}><MarkIcon mark={mark} size={29}/></span>
    <span className="player-text"><strong>{name}</strong><small>{detail}</small></span>
    {active && <span className="active-dot" title="Current turn"/>}
  </div>;
}
function ModelSelect({ value, models, onChange, label, disabled }: { value: string; models: string[]; onChange: (v: string) => void; label: string; disabled: boolean }) {
  const options = Array.from(new Set([value, ...models])).filter(Boolean);
  return <label className="field-label">{label}<span className="select-wrap"><Cpu size={17}/><select value={value} onChange={e => onChange(e.target.value)} disabled={disabled}>
    {options.map(m => <option key={m} value={m}>{m}</option>)}
  </select><ChevronDown size={16}/></span></label>;
}

export default function Arena() {
  const [config, setConfig] = useState<Config>(initialConfig);
  const [draft, setDraft] = useState<Config>(initialConfig);
  const [moves, setMoves] = useState<Move[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [connection, setConnection] = useState<'checking' | 'online' | 'offline'>('checking');
  const [running, setRunning] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [history, setHistory] = useState<Match[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<'arena' | 'history'>('arena');
  const [archived, setArchived] = useState(false);
  const [round, setRound] = useState(1);
  const [error, setError] = useState('');
  const recorded = useRef(false);
  const board = boardFrom(moves);
  const outcome = result(board);
  const line = winningLine(board);
  const turn: Mark = moves.length % 2 === 0 ? 'X' : 'O';
  const humanMark = config.humanMark ?? 'X';
  const humanTurn = config.mode === 'human' && turn === humanMark;
  const lastHumanMove = moves.findLastIndex(move => move.actor === 'human');
  const agentTurn = !outcome && !humanTurn && !archived;
  const latestAgentMove = moves.findLast(move => move.actor !== 'human');

  async function refreshModels() {
    setConnection('checking');
    try {
      const response = await fetch('/api/models', { cache: 'no-store' });
      const data = await response.json();
      if (!data.connected) throw new Error('offline');
      const list: string[] = data.models;
      setModels(list);
      setConnection('online');
      if (list.length) {
        const first = list.includes(initialConfig.model) ? initialConfig.model : list[0];
        const second = list.includes(initialConfig.opponentModel) ? initialConfig.opponentModel : list[1] || first;
        setDraft(prev => ({ ...prev, model: list.includes(prev.model) ? prev.model : first, opponentModel: list.includes(prev.opponentModel) ? prev.opponentModel : second }));
        setConfig(prev => ({ ...prev, model: list.includes(prev.model) ? prev.model : first, opponentModel: list.includes(prev.opponentModel) ? prev.opponentModel : second }));
      }
    } catch { setConnection('offline'); }
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (Array.isArray(saved)) setHistory(saved.slice(0, 100));
      } catch { /* Ignore malformed local storage. */ }
      setLoaded(true);
      void refreshModels();
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (loaded) {
      try { localStorage.setItem(storageKey, JSON.stringify(history)); } catch { /* Storage may be disabled. */ }
    }
  }, [history, loaded]);
  useEffect(() => {
    if (outcome && !recorded.current && !archived) {
      recorded.current = true;
      const match: Match = { id: createMatchId(), date: new Date().toISOString(), config: { ...config }, moves: [...moves], result: outcome };
      setHistory(prev => [match, ...prev].slice(0, 100));
    }
  }, [outcome, moves, config, archived]);
  useEffect(() => {
    if (!agentTurn || !running || view !== 'arena') return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(async () => {
      setThinking(true);
      try {
        const response = await fetch('/api/move', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ board: boardFrom(moves), mark: turn, difficulty: config.difficulty,
            model: turn === 'O' && config.mode === 'agents' ? config.opponentModel : config.model }),
        });
        if (!response.ok) throw new Error('Could not obtain an agent move.');
        const data = await response.json();
        if (cancelled) return;
        if (!Number.isInteger(data.index) || data.index < 0 || data.index > 8 || boardFrom(moves)[data.index]) throw new Error('Invalid agent move.');
        setMoves(prev => [...prev, { index: data.index, mark: turn, actor: data.actor, reason: data.reason, reasonSource: data.reasonSource,
          model: turn === 'O' && config.mode === 'agents' ? config.opponentModel : config.model }]);
        setError('');
      } catch (err) {
        if (!cancelled) { setError(err instanceof Error ? err.message : 'Agent request failed.'); setRunning(false); }
      } finally { if (!cancelled) setThinking(false); }
    }, config.mode === 'agents' ? 650 : 250);
    return () => { cancelled = true; clearTimeout(timer); controller.abort(); setThinking(false); };
  }, [agentTurn, running, view, moves, turn, config]);

  function startMatch(next: Config = draft) {
    setConfig({ ...next }); setDraft({ ...next }); setMoves([]); setArchived(false);
    setRunning(true); setError(''); setView('arena'); recorded.current = false; setRound(n => n + 1);
  }
  function place(index: number) {
    if (!humanTurn || outcome || board[index] || archived) return;
    setMoves(prev => [...prev, { index, mark: humanMark, actor: 'human' }]);
    setError('');
  }
  function undo() {
    if (lastHumanMove < 0 || config.mode !== 'human' || archived || outcome) return;
    setMoves(prev => prev.slice(0, lastHumanMove)); setRunning(true); setError('');
  }
  function openMatch(match: Match) {
    setConfig(match.config); setDraft(match.config); setMoves(match.moves); setArchived(true);
    setRunning(false); setView('arena'); setError(''); recorded.current = true;
  }
  const xName = config.mode === 'human' ? humanMark === 'X' ? 'You' : 'Ollama agent' : 'Agent X';
  const oName = config.mode === 'human' ? humanMark === 'O' ? 'You' : 'Ollama agent' : 'Agent O';
  const turnText = outcome ? outcome === 'draw' ? 'Match drawn' : (outcome === 'X' ? xName : oName) === 'You' ? 'You win' : (outcome === 'X' ? xName : oName) + ' wins'
    : archived ? 'Archived match' : humanTurn ? 'Your turn' : thinking ? 'Agent thinking' : !running ? 'Paused' : 'Agent turn';
  const dirty = JSON.stringify(config) !== JSON.stringify(draft);
  const updateDraft = <K extends keyof Config>(key: K, value: Config[K]) => setDraft(prev => ({ ...prev, [key]: value }));

  return <div className="app-shell">
    <header className="topbar"><div className="topbar-inner">
      <button className="brand" onClick={() => setView('arena')} aria-label="Gridmind Arena home"><Logo/><span>Gridmind<span className="brand-period">.</span></span></button>
      <span className="nav-divider"/>
      <nav aria-label="Main navigation" className="nav">
        <button className={view === 'arena' ? 'nav-active' : ''} onClick={() => setView('arena')}><Grid2X2 size={17}/> Arena</button>
        <button className={view === 'history' ? 'nav-active' : ''} onClick={() => setView('history')}><History size={17}/> Match history</button>
      </nav>
      <button className={'connection ' + connection} onClick={() => void refreshModels()} title="Refresh Ollama connection">
        <span className="connection-dot"/><span>Ollama <b>{connection === 'online' ? 'connected' : connection === 'checking' ? 'connecting' : 'offline'}</b></span>
      </button>
    </div></header>
    <main className="workspace">
      {view === 'arena' ? <>
        <div className="page-heading">
          <div><div className="eyebrow"><span className="eyebrow-line"/> AI PLAYGROUND <span className="eyebrow-slash">/</span> GAME 01</div>
          <h1>Tic-tac-toe arena<span className="heading-dot">.</span></h1>
          <p>Play against a local model or watch two agents go head to head.</p></div>
          <div className="heading-decoration" aria-hidden="true"><span/><span/><span/><span/><span/><span/><span/><span/><span/></div>
        </div>
        <div className="arena-layout">
          <section className="board-card panel" aria-label="Game board">
            <div className="card-heading"><div className="section-title"><span className="section-icon"><Grid2X2 size={19}/></span><div><h2>Game board</h2><p>Match {String(round).padStart(3,'0')}{archived ? ' · Archived' : ' · Live session'}</p></div></div>
              <span role="status" className={'turn-pill ' + (outcome ? 'finished' : '')}><span/>{turnText}</span>
            </div>
            <div className="players">
              <Player mark="X" name={xName} detail={config.mode === 'human' && humanMark === 'X' ? 'Human player' : config.model} active={!outcome && turn === 'X'}/>
              <span className="versus">VS</span>
              <Player mark="O" name={oName} detail={config.mode === 'human' ? humanMark === 'O' ? 'Human player' : config.model : config.opponentModel} active={!outcome && turn === 'O'}/>
            </div>
            <div className="board-stage">
              <div className="board" role="group" aria-label="Tic-tac-toe squares">
                {board.map((cell, index) => <button key={index}
                  className={'square ' + (cell ? 'occupied mark-' + cell : '') + (line?.includes(index) ? ' winning' : '') + (!cell && humanTurn && !outcome && !archived ? ' playable' : '')}
                  disabled={!!cell || !humanTurn || !!outcome || archived}
                  onClick={() => place(index)} aria-label={`Square ${index + 1}${cell ? ', ' + cell : ', empty'}`}>
                  <span className="square-number">{String(index + 1).padStart(2,'0')}</span>
                  {cell ? <span className="square-mark"><MarkIcon mark={cell} size={76}/></span>
                    : index === 4 && !moves.length && humanTurn ? <span className={"ghost-mark ghost-" + humanMark}><MarkIcon mark={humanMark} size={76}/></span>
                    : <span className="cell-cross" aria-hidden="true">+</span>}
                </button>)}
              </div>
              <div className="board-hint"><Crosshair size={15}/>{outcome ? 'Match complete' : archived ? 'Viewing a saved match' : humanTurn ? `Select an empty square to place your ${humanMark}` : thinking ? 'Waiting for the agent’s move' : 'Agent match is paused'}</div>
            </div>
            <div className="board-footer">
              <span className="move-count"><Activity size={16}/> <b>{moves.length}</b> / 9 moves</span>
              <div className="footer-actions">
                {config.mode === 'agents' && !outcome && !archived && <button className="small-button" onClick={() => setRunning(v => !v)}>{running ? <Pause size={15}/> : <Play size={15}/>} {running ? 'Pause' : 'Resume'}</button>}
                {config.mode === 'human' && !archived && <button className="small-button" onClick={undo} disabled={lastHumanMove < 0 || !!outcome}><Undo2 size={15}/> Undo</button>}
                <button className="small-button" onClick={() => startMatch(config)}><RotateCcw size={15}/> Restart</button>
              </div>
            </div>
            {latestAgentMove && <div className={'agent-commentary commentary-' + latestAgentMove.mark}>
              <span className="commentary-icon"><MessageSquareText size={18}/></span>
              <div><div className="commentary-heading"><strong>Move explanation</strong><span>{latestAgentMove.mark} · Square {latestAgentMove.index + 1}</span></div>
                <p>{latestAgentMove.reason || 'No explanation was saved for this move.'}</p>
                <small>{latestAgentMove.actor === 'engine' ? 'Engine fallback' : latestAgentMove.model || 'Ollama'} · {latestAgentMove.reasonSource === 'model' ? 'Agent explanation' : 'Rules-based explanation'}</small>
              </div>
            </div>}
            {moves.some(m => m.actor === 'engine') && <div className="fallback-note"><CircleHelp size={15}/> An engine fallback was used. See the move log for details.</div>}
            {error && <div className="inline-error">{error} <button onClick={() => {setError(''); setRunning(true);}}>Retry</button></div>}
          </section>
          <aside className="side-column">
            <section className="settings-card panel">
              <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Match setup</h2><p>Configure your next game</p></div></div>
              <div className="setting-block"><div className="field-heading">Game mode</div>
                <div className="mode-options">
                  <button aria-pressed={draft.mode === 'human'} className={'mode-option ' + (draft.mode === 'human' ? 'selected' : '')} onClick={() => updateDraft('mode','human')}>
                    <span className="mode-icon"><UserRound size={21}/><span className="mini-plus">+</span></span><strong>Player vs AI</strong><small>Play an agent</small>
                    {draft.mode === 'human' && <span className="selected-check"><Check size={11}/></span>}
                  </button>
                  <button aria-pressed={draft.mode === 'agents'} className={'mode-option ' + (draft.mode === 'agents' ? 'selected' : '')} onClick={() => updateDraft('mode','agents')}>
                    <span className="mode-icon"><Swords size={21}/></span><strong>AI vs AI</strong><small>Watch a match</small>
                    {draft.mode === 'agents' && <span className="selected-check"><Check size={11}/></span>}
                  </button>
                </div>
              </div>
              {draft.mode === 'human' && <div className="setting-block">
                <div className="field-heading">Your symbol</div>
                <div className="symbol-options">
                  {(['X','O'] as Mark[]).map(mark => <button key={mark} aria-pressed={(draft.humanMark ?? 'X') === mark}
                    className={'symbol-option symbol-' + mark + ((draft.humanMark ?? 'X') === mark ? ' chosen' : '')}
                    onClick={() => updateDraft('humanMark', mark)}>
                    <MarkIcon mark={mark} size={22}/><span><strong>Play {mark}</strong><small>{mark === 'X' ? 'You move first' : 'Agent moves first'}</small></span>
                  </button>)}
                </div>
              </div>}
              <div className="setting-block"><div className="field-heading">Difficulty <CircleHelp size={14} className="help-icon" aria-label="Difficulty controls the agent strategy"><title>Easy allows any move, medium handles immediate threats, hard uses minimax.</title></CircleHelp></div>
                <div className="difficulty-options">{(['easy','medium','hard'] as Difficulty[]).map(d =>
                  <button key={d} aria-pressed={draft.difficulty === d} className={draft.difficulty === d ? 'chosen' : ''} onClick={() => updateDraft('difficulty',d)}>{d === 'easy' ? <Sparkles size={14}/> : d === 'medium' ? <Activity size={14}/> : <Shield size={14}/>} {difficultyLabels[d]}</button>)}</div>
                <p className="field-note">{draft.difficulty === 'hard' ? 'Optimal play with minimax-checked moves.' : draft.difficulty === 'medium' ? 'Tactical play with immediate threat checks.' : 'Casual play with room for mistakes.'}</p>
              </div>
              <div className="setting-block model-block">
                <div className="field-heading"><Layers3 size={15}/> Local model</div>
                <ModelSelect label={draft.mode === 'agents' ? 'Agent X' : 'Ollama model'} value={draft.model} models={models} onChange={v => updateDraft('model',v)} disabled={!models.length}/>
                {draft.mode === 'agents' && <ModelSelect label="Agent O" value={draft.opponentModel} models={models} onChange={v => updateDraft('opponentModel',v)} disabled={!models.length}/>}
                <div className="model-status"><span className={connection === 'online' && models.length ? 'tiny-dot' : 'tiny-dot muted'}/>{connection === 'online' ? models.length ? `${models.length} local models available` : 'No local models found' : connection === 'checking' ? 'Checking Ollama…' : 'Ollama offline · engine fallback available'}</div>
              </div>
              <button className="start-button" onClick={() => startMatch()}><Play size={17} fill="currentColor"/> Start new match <ArrowRight size={17} className="start-arrow"/></button>
              <p className="start-note">{dirty ? 'Settings changed. Start a new match to apply.' : 'Settings apply when you start a new match.'}</p>
            </section>
            <div className="local-note"><span className="local-note-icon"><Zap size={17}/></span><div><strong>Local by design</strong><p>Moves run through your Ollama instance. No cloud model required.</p></div></div>
          </aside>
        </div>
        <section className="activity-card panel"><div className="section-title"><span className="section-icon"><ArrowDownUp size={18}/></span><div><h2>Move log</h2><p>Moves and agent explanations, in order</p></div></div>
          {moves.length === 0 ? <div className="log-empty"><span className="log-dash"/> No moves yet. Your match activity will appear here.</div> :
            <div className="log-list">{moves.map((move,i) => <div className="log-item" key={i}><span className={'log-mark mark-' + move.mark}><MarkIcon mark={move.mark} size={18}/></span>
              <span><strong>Move {i+1} · Square {move.index+1}</strong><small>{move.actor === 'human' ? 'You' : move.actor === 'engine' ? 'Engine fallback' : move.model || 'Ollama'}{move.reasonSource === 'rules' ? ' · Rules-based explanation' : ''}</small>
                {move.actor !== 'human' && move.reason && <p className="log-reason">{move.reason}</p>}</span></div>)}</div>}
        </section>
      </> : <section className="history-view">
        <div className="eyebrow"><span className="eyebrow-line"/> SESSION ARCHIVE</div><h1>Match history<span className="heading-dot">.</span></h1>
        <p>Completed matches saved in this browser.</p>
        <div className="panel history-panel">
          {!history.length ? <div className="history-empty"><History size={30}/><h2>No completed matches yet</h2><p>Finish a game in the arena to save it here.</p><button className="small-button" onClick={() => setView('arena')}>Return to arena <ArrowRight size={15}/></button></div> :
            history.map(match => <div className="history-row" key={match.id}><span className="section-icon">{match.config.mode === 'human' ? <UserRound size={18}/> : <Bot size={18}/>}</span>
              <div><strong>{match.result === 'draw' ? 'Draw' : `${match.result} wins`} · {match.config.mode === 'human' ? 'Player vs AI' : 'AI vs AI'}</strong><small>{new Date(match.date).toLocaleString()} · {difficultyLabels[match.config.difficulty]} · {match.moves.length} moves</small></div>
              <button className="small-button" onClick={() => openMatch(match)}>View match <ArrowRight size={15}/></button></div>)}
        </div>
      </section>}
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Cpu size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
