'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowRight, Bot, Check, ChevronDown, Cpu, Crown, Flag, Lightbulb,
  Pause, Play, RotateCcw, Settings2, Shield, Sparkles, Swords, Undo2, UserRound,
} from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';
import { SaveStatus } from '@/components/save-status';
import { ThinkingToggle } from '@/components/thinking-toggle';
import { AgentSettingsGate, LiveSettingsApply } from '@/components/agent-settings-gate';
import { usePersistentSession } from '@/lib/persistence/use-session';
import { useLiveAgentControls } from '@/lib/persistence/use-live-agent';
import { applyChessMove, legalChessMoves, newChessState, type ChessConfig } from '@/lib/chess/game';
import styles from './chess.module.css';

const initial: ChessConfig = {
  mode: 'human', model: 'gemma4:e2b', opponentModel: 'qwen3.5:4b',
  difficulty: 'hard', humanColor: 'w', extendedThinking: false, playbackDelayMs: 650,
};
type Entry = { uci: string; actor: 'human' | 'ollama' | 'engine'; reason?: string; reasonSource?: 'model' | 'rules'; model?: string };
const files = 'abcdefgh';
const glyphs: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const pieceNames: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
function parseBoard(fen: string) {
  const squares: Record<string, string> = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, rank) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else { squares[files[file] + (8 - rank)] = ch; file++; }
    }
  });
  return squares;
}
function Piece({ piece }: { piece: string }) {
  const white = piece === piece.toUpperCase();
  return <span aria-hidden="true" className={white ? styles.whitePiece : styles.blackPiece}>{glyphs[piece.toLowerCase()]}</span>;
}
function ModelSelect({ label, value, models, onChange }: { label: string; value: string; models: string[]; onChange: (v: string) => void }) {
  return <label className="field-label">{label}<span className="select-wrap"><Cpu size={16}/>
    <select value={value} disabled={!models.length} onChange={e => onChange(e.target.value)}>
      {Array.from(new Set([value, ...models])).filter(Boolean).map(m => <option key={m}>{m}</option>)}
    </select><ChevronDown size={15}/></span></label>;
}
function nameForColor(config: ChessConfig, color: 'w' | 'b') {
  return config.mode === 'human' ? (config.humanColor ?? 'w') === color ? 'You' : 'Ollama agent'
    : color === 'w' ? 'White agent' : 'Black agent';
}

export default function ChessArena() {
  const [config, setConfig] = useState<ChessConfig>(initial);
  const [draft, setDraft] = useState<ChessConfig>(initial);
  const [state, setState] = useState(newChessState);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<string[] | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [running, setRunning] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const { save, retry, reset, busy, saveError } = usePersistentSession();
  const live = useLiveAgentControls({ agentMode: config.mode === 'agents', ongoing: !state.outcome,
    context: { game: 'chess', config }, save, busy, saveError, setRunning });
  const turn = state.fen.split(' ')[1] as 'w' | 'b';
  const humanTurn = config.mode === 'human' && turn === (config.humanColor ?? 'w');
  const legal = useMemo(() => legalChessMoves(state), [state]);
  const board = useMemo(() => parseBoard(state.fen), [state.fen]);
  const orientation = config.mode === 'human' && config.humanColor === 'b' ? 'b' : 'w';
  const fileOrder = orientation === 'w' ? [...files] : [...files].reverse();
  const rankOrder = orientation === 'w' ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
  const squares = rankOrder.flatMap(rank => fileOrder.map(file => file + rank));
  const destinations = new Set(legal.filter(m => m.slice(0, 2) === selected).map(m => m.slice(2, 4)));
  const latestAgent = entries.findLast(m => m.actor !== 'human');
  const dirty = JSON.stringify(config) !== JSON.stringify(draft);
  const lastHuman = entries.findLastIndex(m => m.actor === 'human');

  useEffect(() => {
    const timer = setTimeout(() => {
      setReady(true);
      fetch('/api/models', { cache: 'no-store' }).then(r => r.json()).then(data => {
        const list: string[] = Array.isArray(data.models) ? data.models : [];
        setModels(list);
        if (list.length) {
          const choose = (c: ChessConfig) => ({ ...c,
            model: list.includes(c.model) ? c.model : list[0],
            opponentModel: list.includes(c.opponentModel) ? c.opponentModel : list[1] || list[0],
          });
          setConfig(choose); setDraft(choose);
        }
      }).catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || state.outcome || humanTurn || !running || busy || saveError) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setThinking(true);
      try {
        const model = config.mode === 'agents' && turn === 'b' ? config.opponentModel : config.model;
        const response = await fetch('/api/chess/move', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: controller.signal, body: JSON.stringify({ state, model, difficulty: config.difficulty, extendedThinking: config.extendedThinking ?? false }) });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.error || 'Agent could not choose a move.');
        const next = applyChessMove(state, data.uci);
        if (!next || !legal.includes(data.uci)) throw new Error('Agent returned an illegal move.');
        const entry: Entry = { uci: data.uci, actor: data.actor, reason: data.reason, reasonSource: data.reasonSource, model };
        const saved = await save({ game: 'chess', config }, { kind: 'move', action: { ...entry, trace: data.trace, durationMs: data.durationMs } }, (_result, retried) => {
          setState(next); setEntries(prev => [...prev, entry]);
          if (retried) setRunning(true);
        });
        if (!saved) setRunning(false);
        setError('');
      } catch (e) {
        if (!controller.signal.aborted) { setError(e instanceof Error ? e.message : 'Agent request failed.'); setRunning(false); }
      } finally { if (!controller.signal.aborted) setThinking(false); }
    }, config.mode === 'agents' ? config.playbackDelayMs ?? 650 : 250);
    return () => { clearTimeout(timer); controller.abort(); setThinking(false); };
  }, [ready, state, humanTurn, running, busy, saveError, config, turn, save, legal]);

  function start(next: ChessConfig = draft) {
    if (!reset()) return;
    live.resetControls();
    setConfig({ ...next }); setDraft({ ...next }); setState(newChessState());
    setEntries([]); setSelected(null); setPromotion(null); setError(''); setRunning(true);
  }
  function moveHuman(uci: string) {
    if (!ready || !humanTurn || state.outcome || busy || saveError || !legal.includes(uci)) return;
    const next = applyChessMove(state, uci);
    if (!next) return;
    const entry: Entry = { uci, actor: 'human' };
    void save({ game: 'chess', config }, { kind: 'move', action: entry }, () => {
      setState(next); setEntries(prev => [...prev, entry]); setSelected(null); setPromotion(null);
    });
  }
  function selectSquare(square: string) {
    if (!humanTurn || state.outcome || busy || saveError) return;
    if (selected === square) { setSelected(null); return; }
    if (selected) {
      const options = legal.filter(m => m.slice(0, 2) === selected && m.slice(2, 4) === square);
      if (options.length === 1) { moveHuman(options[0]); return; }
      if (options.length > 1) { setPromotion(options); return; }
    }
    setSelected(legal.some(m => m.slice(0, 2) === square) ? square : null);
  }
  function undo() {
    if (lastHuman < 0 || config.mode !== 'human' || busy || saveError || state.outcome) return;
    const count = entries.length - lastHuman;
    const kept = entries.slice(0, -count);
    let next = newChessState();
    for (const item of kept) { const applied = applyChessMove(next, item.uci); if (!applied) return; next = applied; }
    void save({ game: 'chess', config }, { kind: 'undo', count }, () => {
      setState(next); setEntries(kept); setSelected(null); setPromotion(null); setRunning(true);
    });
  }
  const update = <K extends keyof ChessConfig>(key: K, value: ChessConfig[K]) => setDraft(prev => ({ ...prev, [key]: value }));
  const status = state.outcome ? state.outcome === 'draw' ? 'Draw' : (state.outcome === 'white' ? 'White' : 'Black') + ' wins'
    : !running ? 'Paused' : humanTurn ? 'Your turn' : thinking ? config.extendedThinking ? 'Agent thinking' : 'Agent playing' : 'Agent turn';

  return <div className="app-shell"><LabHeader game="chess"/>
    <main className="workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GAME LAB / STRATEGY</div>
        <h1>Chess arena<span className="heading-dot">.</span></h1>
        <p>Play a classic game of chess against Ollama or watch two agents compete.</p></div></div>
      <div className="arena-layout">
        <section className="board-card panel">
          <div className="card-heading"><div className="section-title"><span className="section-icon"><Crown size={19}/></span>
            <div><h2>Chessboard</h2><p>{Math.floor(entries.length / 2) + 1} · Move {entries.length + 1}</p></div></div>
            <span role="status" className="turn-pill"><span/>{status}</span></div>
          <div className="players">
            {(['w', 'b'] as const).map((color, i) => <div key={color} className={styles.playerSlot}>
              {i === 1 && <span className="versus">VS</span>}
              <div className={'player ' + (!state.outcome && turn === color ? 'player-active' : '')}>
                <span className={'player-icon ' + (color === 'w' ? styles.whiteBadge : styles.blackBadge)}><Crown size={23}/></span>
                <span className="player-text"><strong>{nameForColor(config, color)}</strong>
                  <small>{color === 'w' ? 'White' : 'Black'} · {config.mode === 'human' ? (config.humanColor ?? 'w') === color ? 'Human' : config.model : color === 'w' ? config.model : config.opponentModel}</small>
                </span>
              </div>
            </div>)}
          </div>
          <div className={styles.stage}>
            <div className={styles.board} role="group" aria-label="Chessboard">
              {squares.map(square => {
                const piece = board[square], light = (files.indexOf(square[0]) + Number(square[1])) % 2 === 0;
                const available = destinations.has(square), chosen = selected === square;
                return <button key={square} type="button" aria-label={square + (piece ? ' ' + (piece === piece.toUpperCase() ? 'white ' : 'black ') + pieceNames[piece.toLowerCase()] : ' empty') + (available ? ', legal destination' : '')}
                  aria-pressed={chosen} className={[styles.square, light ? styles.light : styles.dark, chosen ? styles.selected : '', available ? styles.legal : ''].join(' ')}
                  onClick={() => selectSquare(square)} disabled={!humanTurn || !!state.outcome || busy || !!saveError}>
                  {piece && <Piece piece={piece}/>}
                  {available && !piece && <span className={styles.dot}/>}
                  {(square[1] === (orientation === 'w' ? '1' : '8')) && <small className={styles.file}>{square[0]}</small>}
                  {(square[0] === fileOrder[0]) && <small className={styles.rank}>{square[1]}</small>}
                </button>;
              })}
            </div>
            {promotion && <div className={styles.promotion} role="dialog" aria-label="Choose promotion piece">
              <strong>Promote pawn</strong><p>Choose a piece to complete your move.</p>
              <div>{promotion.map(uci => <button key={uci} onClick={() => moveHuman(uci)} disabled={busy} aria-label={'Promote to ' + pieceNames[uci[4]]}>
                <Piece piece={turn === 'w' ? uci[4].toUpperCase() : uci[4]}/><small>{pieceNames[uci[4]]}</small></button>)}</div>
              <button className="small-button" onClick={() => setPromotion(null)}>Cancel</button>
            </div>}
            <p className="board-hint"><Lightbulb size={15}/>{state.outcome ? 'Game complete' : humanTurn ? 'Select a piece, then a highlighted square' : 'Agent plays the next legal move'}</p>
          </div>
          <div className="board-footer"><span className="move-count"><Activity size={16}/> {entries.length} half-moves</span>
            <div className="footer-actions">
              {config.mode === 'agents' && !state.outcome && <button className="small-button" disabled={busy || !!saveError} onClick={live.toggle}>
                {live.paused ? <Play size={15}/> : <Pause size={15}/>} {live.paused ? 'Resume' : running ? 'Pause' : 'Pause to edit'}</button>}
              {config.mode === 'human' && <button className="small-button" disabled={lastHuman < 0 || busy || !!saveError || !!state.outcome} onClick={undo}><Undo2 size={15}/> Undo</button>}
              <button className="small-button" disabled={busy} onClick={() => start(config)}><RotateCcw size={15}/> Restart</button>
            </div></div>
          {latestAgent && <div className="agent-commentary commentary-O"><span className="commentary-icon"><Lightbulb size={18}/></span>
            <div><div className="commentary-heading"><strong>Move explanation</strong><span>{latestAgent.uci}</span></div>
              <p>{latestAgent.reason || 'No explanation returned.'}</p><small>{latestAgent.model ?? 'Ollama'} · {latestAgent.actor === 'engine' ? 'Engine fallback' : latestAgent.reasonSource === 'rules' ? 'Rules-based explanation' : 'Agent explanation'}</small></div></div>}
          <SaveStatus error={saveError} busy={busy} retry={() => void retry()}/>
          {error && <div className="inline-error">{error} <button onClick={() => { setError(''); setRunning(true); }}>Retry</button></div>}
        </section>
        <aside className="side-column"><section className="settings-card panel">
          <div className="section-title settings-title"><span className="section-icon"><Settings2 size={19}/></span><div><h2>Match setup</h2><p>Configure your next game</p></div></div>
          <AgentSettingsGate locked={live.locked} notice={live.notice} onBlocked={live.showNotice}>
            <div className="setting-block"><div className="field-heading">Play mode</div>
              <div className="mode-options">{(['human','agents'] as const).map(mode => <button key={mode} aria-pressed={draft.mode === mode}
                className={'mode-option ' + (draft.mode === mode ? 'selected' : '')} onClick={() => update('mode', mode)}>
                <span className="mode-icon">{mode === 'human' ? <UserRound size={21}/> : <Swords size={21}/>}</span>
                <strong>{mode === 'human' ? 'Player vs AI' : 'AI vs AI'}</strong><small>{mode === 'human' ? 'Play a match' : 'Watch a match'}</small>
                {draft.mode === mode && <span className="selected-check"><Check size={11}/></span>}</button>)}</div></div>
            {draft.mode === 'human' && <div className="setting-block"><div className="field-heading">Your color</div><div className="symbol-options">
              {(['w','b'] as const).map(color => <button key={color} className={'symbol-option ' + ((draft.humanColor ?? 'w') === color ? 'chosen' : '')}
                aria-pressed={(draft.humanColor ?? 'w') === color} onClick={() => update('humanColor', color)}>
                <Crown size={20}/><span><strong>{color === 'w' ? 'White' : 'Black'}</strong><small>{color === 'w' ? 'Move first' : 'Move second'}</small></span></button>)}</div></div>}
            <div className="setting-block"><div className="field-heading">Difficulty</div><div className="difficulty-options">
              {(['easy','medium','hard'] as const).map(d => <button key={d} aria-pressed={draft.difficulty === d} className={draft.difficulty === d ? 'chosen' : ''}
                onClick={() => update('difficulty', d)}>{d === 'easy' ? <Sparkles size={14}/> : d === 'medium' ? <Activity size={14}/> : <Shield size={14}/>} {d[0].toUpperCase()+d.slice(1)}</button>)}</div>
              <p className="field-note">Controls the depth of the agent’s move search.</p></div>
            <div className="setting-block"><ThinkingToggle enabled={!!draft.extendedThinking} onChange={v => update('extendedThinking', v)}/>
              <p className="field-note">Allow longer model reasoning when supported.</p></div>
            <div className="setting-block model-block"><div className="field-heading"><Cpu size={15}/> Local models</div>
              <ModelSelect label={draft.mode === 'agents' ? 'White agent' : 'Ollama model'} value={draft.model} models={models} onChange={v => update('model', v)}/>
              {draft.mode === 'agents' && <ModelSelect label="Black agent" value={draft.opponentModel} models={models} onChange={v => update('opponentModel', v)}/>}
              <div className="model-status"><span className={'tiny-dot ' + (!models.length ? 'muted' : '')}/>{models.length ? models.length + ' local models available' : 'No local models available'}</div></div>
            {draft.mode === 'agents' && <label className="field-label playback-field">Autoplay speed
              <select value={draft.playbackDelayMs ?? 650} onChange={e => update('playbackDelayMs', Number(e.target.value))}>
                <option value={250}>Fast</option><option value={650}>Normal</option><option value={1500}>Slow</option>
              </select></label>}
          </AgentSettingsGate>
          <LiveSettingsApply paused={live.paused} canApply={config.mode === 'agents' && !state.outcome && live.paused}
            dirty={dirty} sameMode={draft.mode === config.mode} busy={busy || !!saveError} onApply={() => live.apply(draft, () => setConfig({ ...draft }))}/>
          <button className="start-button" disabled={busy} onClick={() => start()}><Play size={17} fill="currentColor"/> Start new match <ArrowRight size={17} className="start-arrow"/></button>
          <p className="start-note">{dirty ? live.paused ? 'Apply to this game or start a new match.' : 'Start a new match to apply changes.' : 'Settings apply when you start a new match.'}</p>
        </section></aside>
      </div>
      <section className="activity-card panel"><div className="section-title"><span className="section-icon"><Bot size={18}/></span>
        <div><h2>Move history</h2><p>Moves and agent explanations</p></div></div>
        {!entries.length ? <div className="log-empty"><span className="log-dash"/> Moves will appear here.</div> :
          <div className="log-list">{entries.map((entry, i) => <div className="log-item" key={i}><span className="log-mark mark-X">{i+1}</span>
            <span><strong>{entry.uci.slice(0,2)} → {entry.uci.slice(2,4)}{entry.uci[4] ? ' = ' + entry.uci[4].toUpperCase() : ''}</strong>
              <small>{entry.actor === 'human' ? 'You' : entry.actor === 'engine' ? 'Engine fallback' : entry.model || 'Ollama'}</small>
              {entry.reason && <p className="log-reason">{entry.reason}</p>}</span></div>)}</div>}
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Flag size={14}/> Local AI workspace</span></footer>
    </main>
  </div>;
}
