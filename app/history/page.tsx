'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BarChart3, Blocks, Bomb, CircleDot, Crown, Database, Grid2X2, Hash, History, Trophy } from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';
import type { GameKind, GameSession } from '@/lib/persistence/types';

type ListItem = Omit<GameSession, 'state' | 'initialState' | 'activeSequences'>;
type Aggregate = { _id: GameKind; sessions: number; completed: number; moves: number; agentMoves: number; bestScore?: number; highestTile?: number; bestLines?: number; whiteWins: number; blackWins: number; mineWins: number; mineLosses: number; leftWins: number; rightWins: number; xWins: number; oWins: number; draws: number };
export default function HistoryPage() {
  const [filter, setFilter] = useState<'all' | GameKind>('all');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<ListItem[]>([]);
  const [stats, setStats] = useState<Aggregate[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      const query = new URLSearchParams({ page: String(page) });
      if (filter !== 'all') query.set('game', filter);
      fetch('/api/sessions?' + query, { signal: controller.signal, cache: 'no-store' })
        .then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error); return data; })
        .then(data => { setItems(data.items); setStats(data.aggregates); setTotal(data.total); })
        .catch(e => { if (!controller.signal.aborted) setError(e.message || 'Could not load history.'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filter, page, refresh]);
  const sum = (key: 'sessions' | 'completed' | 'moves' | 'agentMoves') => stats.reduce((n,s) => n + s[key], 0);
  const best = stats.find(s => s._id === '2048')?.bestScore ?? 0;
  return <div className="app-shell"><LabHeader historyPage/>
    <main className="workspace history-workspace">
      <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> GRIDMIND ARENA / DATABASE</div>
        <h1>Game history<span className="heading-dot">.</span></h1><p>Review saved sessions, moves and agent decisions from MongoDB.</p></div></div>
      <div className="history-stats">
        {[{ label: 'Sessions', value: sum('sessions'), icon: History }, { label: 'Completed', value: sum('completed'), icon: Grid2X2 },
          { label: 'Agent moves', value: sum('agentMoves'), icon: BarChart3 }, { label: '2048 best score', value: best, icon: Trophy }].map(({label,value,icon: Icon}) =>
          <div className="panel history-stat" key={label}><Icon size={18}/><span><small>{label}</small><strong>{value.toLocaleString()}</strong></span></div>)}
      </div>
      <div className="history-insights">
        {stats.find(s => s._id === 'tic-tac-toe') && <span>Tic-tac-toe · X wins {stats.find(s => s._id === 'tic-tac-toe')!.xWins} · O wins {stats.find(s => s._id === 'tic-tac-toe')!.oWins} · Draws {stats.find(s => s._id === 'tic-tac-toe')!.draws}</span>}
        {stats.find(s => s._id === 'minesweeper') && <span>Minesweeper · Won {stats.find(s => s._id === 'minesweeper')!.mineWins} · Lost {stats.find(s => s._id === 'minesweeper')!.mineLosses}</span>}
        {stats.find(s => s._id === 'chess') && <span>Chess · White wins {stats.find(s => s._id === 'chess')!.whiteWins} · Black wins {stats.find(s => s._id === 'chess')!.blackWins} · Draws {stats.find(s => s._id === 'chess')!.draws}</span>}
        {stats.find(s => s._id === 'pong') && <span>Pong · Left wins {stats.find(s => s._id === 'pong')!.leftWins} · Right wins {stats.find(s => s._id === 'pong')!.rightWins}</span>}
        {stats.find(s => s._id === 'tetris') && <span>Tetris · Most lines {stats.find(s => s._id === 'tetris')!.bestLines ?? 0} · Best score {stats.find(s => s._id === 'tetris')!.bestScore ?? 0}</span>}
        {stats.find(s => s._id === '2048') && <span>2048 · Highest tile {stats.find(s => s._id === '2048')!.highestTile ?? 0}</span>}
      </div>
      <section className="panel history-panel">
        <div className="history-toolbar"><div className="section-title"><span className="section-icon"><Database size={18}/></span><div><h2>Saved sessions</h2><p>Stored in your local database</p></div></div>
          <button className="small-button" onClick={() => setRefresh(v => v+1)}>Refresh</button>
          <div className="history-filters">{(['all','tic-tac-toe','2048','tetris','pong','chess','minesweeper'] as const).map(f => <button className={filter === f ? 'chosen' : ''} aria-pressed={filter === f} key={f} onClick={() => {setFilter(f); setPage(0);}}>{f === 'all' ? 'All games' : f === '2048' ? '2048' : f === 'tetris' ? 'Tetris' : f === 'pong' ? 'Pong' : f === 'chess' ? 'Chess' : f === 'minesweeper' ? 'Minesweeper' : 'Tic-tac-toe'}</button>)}</div>
        </div>
        {error ? <div className="history-empty"><p>{error}</p><button className="small-button" onClick={() => setRefresh(v => v+1)}>Retry connection</button></div>
          : loading ? <div className="history-empty">Loading sessions…</div>
          : !items.length ? <div className="history-empty"><History size={28}/><h2>No saved sessions yet</h2><p>Make a move in either game to create a session.</p><Link href="/" className="small-button"><ArrowLeft size={15}/> Game library</Link></div>
          : <div className="session-list">{items.map(item => <Link className="session-row" href={'/history/' + item._id} key={item._id}>
            <span className="section-icon">{item.game === '2048' ? <Hash size={18}/> : item.game === 'tetris' ? <Blocks size={18}/> : item.game === 'pong' ? <CircleDot size={18}/> : item.game === 'chess' ? <Crown size={18}/> : item.game === 'minesweeper' ? <Bomb size={18}/> : <Grid2X2 size={18}/>}</span>
            <span className="session-info"><strong>{item.game === '2048' ? '2048' : item.game === 'tetris' ? 'Tetris' : item.game === 'pong' ? 'Pong' : item.game === 'chess' ? 'Chess' : item.game === 'minesweeper' ? 'Minesweeper' : 'Tic-tac-toe'}</strong>
              <small>{new Date(item.createdAt).toLocaleString()} · {'difficulty' in item.config ? item.config.difficulty + ' · ' : ''}{item.stats.moves} {item.game === 'tetris' ? 'pieces' : item.game === 'pong' ? 'court batches' : item.game === 'chess' ? 'plies' : 'moves'}</small></span>
            <span className="session-result">{item.game === 'pong' ? `${item.stats.leftScore ?? 0} : ${item.stats.rightScore ?? 0}` : item.game === 'chess' || item.game === 'minesweeper' ? item.stats.outcome ?? '—' : item.game !== 'tic-tac-toe' ? `${item.stats.score ?? 0} pts` : item.stats.outcome ? item.stats.outcome === 'draw' ? 'Draw' : `${item.stats.outcome} wins` : '—'}</span>
            <span className={'session-status status-' + item.status}>{item.status}</span><ArrowRight size={16}/>
          </Link>)}</div>}
        {!error && total > 30 && <div className="pagination"><button className="small-button" disabled={page === 0} onClick={() => setPage(p => p-1)}>Previous</button>
          <span>Page {page+1}</span><button className="small-button" disabled={(page+1)*30 >= total} onClick={() => setPage(p => p+1)}>Next</button></div>}
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Database size={14}/> MongoDB archive</span></footer>
    </main>
  </div>;
}
