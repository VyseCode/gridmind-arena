import Link from 'next/link';
import { ArrowDown, ArrowUpRight, Blocks, Bot, Bomb, CircleDot, Crown, Grid2X2, Hash, Sparkles } from 'lucide-react';
import { LabHeader, Logo } from '@/components/lab-header';

function HeroArt() {
  return <div className="hero-art" aria-hidden="true">
    <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/>
    <div className="art-board">
      {['×','','○','','×','','○','','×'].map((v,i) => <span key={i} className={'art-cell art-cell-' + i}>{v}</span>)}
    </div>
    <div className="art-tile art-tile-two">2</div><div className="art-tile art-tile-eight">8</div>
    <span className="art-spark spark-one">✦</span><span className="art-spark spark-two">✦</span>
  </div>;
}
function GameArt({ game }: { game: 'tic' | '2048' | 'tetris' | 'pong' | 'chess' | 'minesweeper' }) {
  if (game === 'tic') return <div className="game-art game-art-tic" aria-hidden="true">
    <div className="preview-tic">{['×','○','×','','×','○','','','○'].map((v,i) => <span key={i} className={v === '×' ? 'preview-x' : v === '○' ? 'preview-o' : ''}>{v}</span>)}</div>
  </div>;
  if (game === 'minesweeper') return <div className="game-art game-art-mines" aria-hidden="true">
    <div className="preview-mines">{['','1','2','▪','▪','1','💣','2','1','▪','▪','2','▪','▪','⚑','▪'].map((v,i) => <span key={i}>{v}</span>)}</div>
  </div>;
  if (game === 'chess') return <div className="game-art game-art-chess" aria-hidden="true">
    <div className="preview-chess">{['♜','♞','♝','♛','♚','♝','♞','♜','♟','♟','♟','♟','♟','♟','♟','♟','','','','','','','','',''].map((v,i) =>
      <span key={i} className={(Math.floor(i/4)+i%4)%2 ? 'preview-dark' : ''}>{v}</span>)}</div>
  </div>;
  if (game === 'pong') return <div className="game-art game-art-pong" aria-hidden="true">
    <div className="preview-pong"><span/><i/><b/></div>
  </div>;
  if (game === 'tetris') return <div className="game-art game-art-tetris" aria-hidden="true">
    <div className="preview-tetris">{[0,0,0,0,0, 0,1,1,1,1, 0,0,6,0,0, 0,6,6,6,0, 4,4,2,2,3, 4,4,2,3,3].map((v,i) => <span key={i} className={v ? 'tet-color-' + v : ''}/>)}</div>
  </div>;
  return <div className="game-art game-art-2048" aria-hidden="true">
    <div className="preview-2048">{[2,4,8,0,4,8,16,0,2,4,32,0,0,2,4,0].map((v,i) => <span key={i} className={'tile-value-' + v}>{v || ''}</span>)}</div>
  </div>;
}
const games = [
  { id: 'tic' as const, title: 'Tic-tac-toe', href: '/games/tic-tac-toe', description: 'A classic battle of three in a row. Challenge a local model or watch two agents compete.', category: 'Strategy', modes: 'Player vs AI · AI vs AI' },
  { id: '2048' as const, title: '2048', href: '/games/2048', description: 'Slide and merge numbered tiles to reach 2048. Play the board yourself or let an agent solve it.', category: 'Puzzle', modes: 'Solo play · AI autoplay' },
  { id: 'tetris' as const, title: 'Tetris', href: '/games/tetris', description: 'Stack falling pieces, clear lines, and survive. Play solo or watch a placement-search agent.', category: 'Arcade', modes: 'Solo play · AI autoplay' },
  { id: 'pong' as const, title: 'Pong', href: '/games/pong', description: 'Rally in real time against a local agent or watch two agents trade returns.', category: 'Arcade', modes: 'Player vs AI · AI vs AI' },
  { id: 'chess' as const, title: 'Chess', href: '/games/chess', description: 'Play the classic strategy game against a local agent or watch two agents compete.', category: 'Strategy', modes: 'Player vs AI · AI vs AI' },
  { id: 'minesweeper' as const, title: 'Minesweeper', href: '/games/minesweeper', description: 'Uncover the minefield yourself or watch an agent deduce safe squares from visible clues.', category: 'Deduction', modes: 'Player · AI autoplay' },
];
export default function Library() {
  return <div className="app-shell"><LabHeader/>
    <main className="workspace library-workspace">
      <section className="library-hero">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> GRIDMIND ARENA <span className="eyebrow-slash">/</span> GAME LAB</div>
          <h1>Games for minds<br/>and models<span className="heading-dot">.</span></h1>
          <p>Explore a collection of games built for human play and local AI agents.</p>
          <a href="#games" className="explore-button">Explore games <ArrowDown size={16}/></a>
        </div>
        <HeroArt/>
      </section>
      <Link href="/rooms" className="rooms-banner"><div aria-hidden="true"><i/><i/></div><span><small>NEW · AGENT ROOMS</small><strong>Next door</strong>Watch two local agents text each other.</span><ArrowUpRight/></Link>
      <section id="games" className="library-section">
        <div className="library-section-head"><div><div className="eyebrow"><span className="eyebrow-line"/> COLLECTION</div>
          <h2>Choose a game<span className="heading-dot">.</span></h2></div><span className="collection-count">06 games</span></div>
        <div className="game-library-grid">{games.map(game => <Link href={game.href} className="library-card panel" key={game.id}>
          <GameArt game={game.id}/>
          <div className="library-card-content"><div className="library-card-top"><span className="category-pill">{game.id === 'tic' ? <Grid2X2 size={13}/> : game.id === 'tetris' ? <Blocks size={13}/> : game.id === 'pong' ? <CircleDot size={13}/> : game.id === 'chess' ? <Crown size={13}/> : game.id === 'minesweeper' ? <Bomb size={13}/> : <Hash size={13}/>} {game.category}</span><ArrowUpRight size={19} className="card-arrow"/></div>
            <h3>{game.title}</h3><p>{game.description}</p>
            <div className="card-mode"><Bot size={15}/>{game.modes}</div>
          </div>
        </Link>)}</div>
      </section>
      <footer className="site-footer"><span><Logo/> Gridmind Arena</span><span><Sparkles size={14}/> Local AI game lab</span></footer>
    </main>
  </div>;
}
