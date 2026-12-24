'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, BrainCircuit, Database, FileText, RotateCcw, Trophy } from 'lucide-react';
import { LabHeader } from '@/components/lab-header';
import { MineGrid } from '@/components/mine-grid';
import type { MinesState } from '@/lib/minesweeper/game';
import { ChessReviewBoard } from '@/components/chess-review-board';
import type { ChessState } from '@/lib/chess/game';
import { PongField } from '@/components/pong-field';
import type { PongState, Side } from '@/lib/pong/game';
import { visibleBoard, type TetrisState } from '@/lib/tetris/game';
import type { GameEvent, GameSession, TicState, TileState, ModelTrace } from '@/lib/persistence/types';

async function get(url: string) {
  const r = await fetch(url, { cache: 'no-store' }); const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Could not load session.');
  return data;
}
function BoardView({ session, event }: { session: GameSession; event?: GameEvent }) {
  const state = event?.afterState ?? session.initialState;
  if (session.game === 'minesweeper') return <MineGrid state={state as MinesState}/>;
  if (session.game === 'chess') return <ChessReviewBoard state={state as ChessState}/>;
  if (session.game === 'pong') return <div className="review-pong"><PongField state={(event?.afterState ?? session.initialState) as PongState}/></div>;
  if (session.game === 'tetris') return <div className="tetris-board review-tetris">
    {visibleBoard(state as TetrisState,true).map((v,i) => <span key={i} className={'tet-cell ' + (v > 0 ? 'tet-color-' + v : v < 0 ? 'tet-ghost tet-color-' + -v : '')}/>)}
  </div>;
  return <div className={'review-board ' + (session.game === '2048' ? 'review-tiles' : '')}>
    {(state as TicState | TileState).board.map((value, i) => <div key={i} className={'review-cell ' + (typeof value === 'number' ? 'tile tile-value-' + value : value === 'X' ? 'mark-X' : 'mark-O')}>{value || ''}</div>)}
  </div>;
}
function TraceView({ id, sequence, side }: { id: string; sequence: number; side?: Side }) {
  const [trace, setTrace] = useState<ModelTrace | null>(null);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  async function load() {
    if (loaded) return;
    try { const data = await get('/api/sessions/' + id + '?sequence=' + sequence + (side ? '&side=' + side : '')); setTrace(data.event.action?.trace ?? null); setLoaded(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'Trace unavailable.'); }
  }
  return <details className="trace-view" onToggle={e => { if (e.currentTarget.open) void load(); }}>
    <summary><BrainCircuit size={15}/> Model thinking and request</summary>
    {error ? <p>{error}</p> : !loaded ? <p>Loading trace…</p> : !trace ? <p>No model trace was returned or saved for this move.</p> : <>
      <h4>Thinking returned by Ollama</h4><pre>{typeof trace.response.thinking === 'string' && trace.response.thinking ? trace.response.thinking : 'This model returned no thinking text.'}</pre>
      <h4>Model response</h4><pre>{typeof trace.response.response === 'string' ? trace.response.response : JSON.stringify(trace.response, null, 2)}</pre>
      <h4>Full request</h4><pre>{JSON.stringify(trace.request, null, 2)}</pre>
      <h4>Response metadata</h4><pre>{JSON.stringify(Object.fromEntries(Object.entries(trace.response).filter(([key]) => key !== 'thinking' && key !== 'response')), null, 2)}</pre>
    </>}
  </details>;
}
export default function SessionReview({ id }: { id: string }) {
  const [session, setSession] = useState<GameSession | null>(null);
  const [events, setEvents] = useState<GameEvent[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void get('/api/sessions/' + id).then(data => {
      if (cancelled) return;
      setSession(data.session); setEvents(data.events); setNext(data.next);
      setSelected(data.events.at(-1)?.sequence ?? null);
    }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [id, refresh]);
  async function more() {
    if (next === null) return;
    try { const data = await get('/api/sessions/' + id + '?after=' + next);
      setEvents(prev => [...prev, ...data.events]); setNext(data.next);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load moves.'); }
  }
  const current = events.find(e => e.sequence === selected);
  const average = session?.stats.agentMoves ? (session.stats.decisionTimeMs ?? 0) / session.stats.agentMoves : 0;
  return <div className="app-shell"><LabHeader historyPage/>
    <main className="workspace history-workspace">
      <Link href="/history" className="back-link"><ArrowLeft size={15}/> All sessions</Link>
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> SESSION REVIEW</div>
        <h1>{session ? session.game === '2048' ? '2048 review' : session.game === 'tetris' ? 'Tetris review' : session.game === 'pong' ? 'Pong review' : session.game === 'chess' ? 'Chess review' : session.game === 'minesweeper' ? 'Minesweeper review' : 'Tic-tac-toe review' : 'Session review'}<span className="heading-dot">.</span></h1>
        <p>{session ? `${new Date(session.createdAt).toLocaleString()} · ${session.status}${'difficulty' in session.config ? ' · ' + session.config.difficulty : ''}` : 'Review a saved game and its decisions.'}</p></div></div>
      {error ? <div className="panel history-empty">{error}<button className="small-button" onClick={() => {setError(''); setRefresh(v => v+1);}}>Retry</button></div> : !session ? <div className="panel history-empty">Loading session…</div> : <>
        <div className="history-stats">
          {[[session.game === 'pong' ? 'Court batches' : 'Moves',session.stats.moves],[session.game === 'pong' ? 'Agent decisions' : 'Agent moves',session.stats.agentMoves],[session.game === 'pong' ? 'Human batches' : 'Human moves',session.stats.humanMoves],
            [session.game === 'pong' || session.game === '2048' || session.game === 'tetris' ? 'Score' : 'Result', session.game === 'pong' ? (session.stats.leftScore ?? 0) + ' : ' + (session.stats.rightScore ?? 0) : session.game === '2048' || session.game === 'tetris' ? session.stats.score ?? 0 : session.stats.outcome ?? 'In progress']].map(([label,value]) =>
            <div className="panel history-stat" key={label}><Trophy size={17}/><span><small>{label}</small><strong>{value}</strong></span></div>)}
        </div>
        <div className="review-layout"><section className="panel review-preview">
          <div className="section-title"><span className="section-icon"><Database size={17}/></span><div><h2>Board replay</h2><p>{current ? `Event ${current.sequence} · ${current.kind}` : 'Initial board'}</p></div></div>
          <BoardView session={session} event={current}/>
          <div className="review-buttons"><button className="small-button" onClick={() => setSelected(null)}>Initial board</button>
            <button className="small-button" disabled={!events.length} onClick={() => setSelected(events[events.length-1].sequence)}>Latest loaded</button></div>
          {session.game === 'minesweeper' && <p className="review-note">Revealed {((current?.afterState ?? session.initialState) as MinesState).revealed} · Flags {((current?.afterState ?? session.initialState) as MinesState).flags}</p>}
          {session.game === 'pong' && <p className="review-note">Returns {((current?.afterState ?? session.initialState) as PongState).hits} · Longest rally {((current?.afterState ?? session.initialState) as PongState).longestRally} ticks</p>}
          {session.game === 'tetris' && <p className="review-note">Lines {session.stats.lines ?? 0} · Level {session.stats.level ?? 1}</p>}
          {session.game === '2048' && <p className="review-note">Score {((current?.afterState ?? session.initialState) as TileState).score} · Highest tile {((current?.afterState ?? session.initialState) as TileState).highestTile}</p>}
          {session.stats.agentMoves > 0 && <p className="review-note">Average agent time · {(average/1000).toFixed(2)}s · {session.stats.timedOutMoves ?? 0} timeouts</p>}
          <details className="trace-view"><summary><FileText size={15}/> Session metadata</summary>
            <pre>{JSON.stringify({ id: session._id, source: session.source, appVersion: session.appVersion, schemaVersion: session.schemaVersion,
              createdAt: session.createdAt, updatedAt: session.updatedAt, endedAt: session.endedAt, config: session.config, stats: session.stats }, null, 2)}</pre>
          </details>
          {!!session.stats.models?.length && <div className="model-breakdown"><h3>Agent statistics</h3>
            {session.stats.models.map(m => <p key={m.model}>{m.model} · {m.moves} moves · {(m.decisionTimeMs / 1000).toFixed(1)}s</p>)}</div>}
        </section>
        <section className="panel review-timeline"><div className="section-title"><span className="section-icon"><FileText size={18}/></span><div><h2>Move history</h2><p>Select an event to replay its board</p></div></div>
          {!events.length && <p className="review-note">No events recorded.</p>}
          {events.map(e => <article key={e.sequence} className={'review-event ' + (selected === e.sequence ? 'event-selected' : '')}>
            <button className="event-select" onClick={() => setSelected(e.sequence)}>
              <span><strong>#{e.sequence} · {e.kind === 'undo' ? 'Undo' : e.kind === 'settings' ? 'Agent settings changed' : e.kind === 'playback' ? e.paused ? 'Autoplay paused' : 'Autoplay resumed' : (e.action?.pongRuns ? 'Rally frames' : undefined) ?? (e.action?.uci ? e.action.uci : undefined) ?? (e.action?.mineAction ? e.action.mineAction.type + ' square ' + (e.action.mineAction.index+1) : undefined) ?? e.action?.direction ?? (e.action?.path ? 'Piece placement' : `${e.action?.mark} · square ${(e.action?.index ?? 0)+1}`)}</strong>
                <small>{e.kind === 'undo' ? `${e.count} move(s) undone` : e.kind === 'settings' ? 'Live configuration update' : e.kind === 'playback' ? 'Playback control' : e.action?.pongRuns ? 'Court simulation' : e.action?.actor === 'human' ? 'Human' : e.action?.actor === 'engine' ? 'Engine fallback' : e.action?.model || 'Ollama'}{e.undone ? ' · Undone' : ''}</small></span>
              {e.kind === 'undo' && <RotateCcw size={15}/>}
            </button>
            {e.kind === 'settings' && <details className="trace-view"><summary>View settings change</summary>
              <h4>Previous settings</h4><pre>{JSON.stringify(e.beforeConfig, null, 2)}</pre>
              <h4>Applied settings</h4><pre>{JSON.stringify(e.afterConfig, null, 2)}</pre></details>}
            {e.action?.path && <small>{e.action.path.join(' → ')}</small>}
            {e.action?.reason && <p>{e.action.reason}</p>}
            {e.action?.decision && <small>{e.action.decision.pressure} · {(e.action.decision.elapsedMs/1000).toFixed(1)}s · depth {e.action.decision.depth}</small>}
            {e.action?.pongDecisions?.map((d, i) => <div className="pong-decision" key={i}>
              <small>{d.side} agent · {d.paddleY !== undefined ? 'y=' + d.paddleY : d.paddleAction ?? d.aim} · {d.model}</small><p>{d.reason}</p>
              <TraceView id={id} sequence={e.sequence} side={d.side}/>
            </div>)}
            {e.action && !e.action.pongRuns && e.action.actor !== 'human' && <TraceView id={id} sequence={e.sequence}/>}
          </article>)}
          {next !== null && <button className="small-button" onClick={() => void more()}>Load more events</button>}
        </section></div>
      </>}
    </main>
  </div>;
}
