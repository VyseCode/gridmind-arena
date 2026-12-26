'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Grid2X2, BriefcaseBusiness, MessagesSquare, History, LayoutGrid, Hash, Blocks, CircleDot, Crown, Bomb } from 'lucide-react';

export type Connection = 'checking' | 'online' | 'offline';
export function Logo() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36" fill="none"><path d="M7 7h9v9H7zM20 7h9v9h-9zM7 20h9v9H7z" fill="currentColor"/><path d="M20 20h9v9h-9z" stroke="currentColor" strokeWidth="2"/><path d="m22 22 5 5m0-5-5 5" stroke="currentColor" strokeWidth="1.5"/></svg></span>;
}
export function LabHeader({ game, connection, onRefresh, historyActive, onHistory, historyPage, rooms, office }: {
  game?: 'tic' | '2048' | 'tetris' | 'pong' | 'chess' | 'minesweeper'; connection?: Connection; onRefresh?: () => void; historyActive?: boolean; onHistory?: () => void; historyPage?: boolean; rooms?: boolean; office?: boolean;
}) {
  const [localConnection, setLocalConnection] = useState<Connection>('checking');
  async function refresh() {
    if (onRefresh) { onRefresh(); return; }
    setLocalConnection('checking');
    try {
      const response = await fetch('/api/models', { cache: 'no-store' });
      const data = await response.json();
      setLocalConnection(data.connected ? 'online' : 'offline');
    } catch { setLocalConnection('offline'); }
  }
  useEffect(() => {
    if (connection) return;
    const controller = new AbortController();
    fetch('/api/models', { cache: 'no-store', signal: controller.signal })
      .then(r => r.json()).then(data => setLocalConnection(data.connected ? 'online' : 'offline'))
      .catch(() => { if (!controller.signal.aborted) setLocalConnection('offline'); });
    return () => controller.abort();
  }, [connection]);
  const status = connection ?? localConnection;
  return <header className="topbar"><div className="topbar-inner">
    <Link className="brand" href="/" aria-label="Gridmind Arena game library"><Logo/><span>Gridmind<span className="brand-period">.</span></span></Link>
    <span className="nav-divider"/>
    <nav aria-label="Main navigation" className="nav">
      <Link className={!game && !historyPage && !rooms && !office ? 'nav-active' : ''} href="/"><LayoutGrid size={17}/> Game library</Link>
      {(!game || rooms || office) && <Link href="/rooms" className={rooms ? 'nav-active' : ''}><MessagesSquare size={17}/> Agent rooms</Link>}
      {(!game || rooms || office) && <Link href="/office" className={office ? 'nav-active' : ''}><BriefcaseBusiness size={17}/> Office</Link>}
      {game && <Link className={!historyActive ? 'nav-active' : ''} href={game === 'tic' ? '/games/tic-tac-toe' : game === 'tetris' ? '/games/tetris' : game === 'pong' ? '/games/pong' : game === 'chess' ? '/games/chess' : game === 'minesweeper' ? '/games/minesweeper' : '/games/2048'}>
        {game === 'tic' ? <Grid2X2 size={17}/> : game === 'tetris' ? <Blocks size={17}/> : game === 'pong' ? <CircleDot size={17}/> : game === 'chess' ? <Crown size={17}/> : game === 'minesweeper' ? <Bomb size={17}/> : <Hash size={17}/>} {game === 'tic' ? 'Tic-tac-toe' : game === 'tetris' ? 'Tetris' : game === 'pong' ? 'Pong' : game === 'chess' ? 'Chess' : game === 'minesweeper' ? 'Minesweeper' : '2048'}
      </Link>}
      {!onHistory && <Link className={historyPage ? 'nav-active' : ''} href="/history"><History size={17}/> History</Link>}
      {onHistory && <button className={historyActive ? 'nav-active' : ''} onClick={onHistory}><History size={17}/> Match history</button>}
    </nav>
    <button className={'connection ' + status} onClick={() => void refresh()} title="Refresh Ollama connection">
      <span className="connection-dot"/><span>Ollama <b>{status === 'online' ? 'connected' : status === 'checking' ? 'connecting' : 'offline'}</b></span>
    </button>
  </div></header>;
}
