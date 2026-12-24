import type { ChessState } from '@/lib/chess/game';
const glyphs: Record<string,string> = { K:'♔', Q:'♕', R:'♖', B:'♗', N:'♘', P:'♙', k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟' };
export function ChessReviewBoard({ state }: { state: ChessState }) {
  const squares = state.fen.split(' ')[0].split('/').flatMap(row => [...row].flatMap(c =>
    /[1-8]/.test(c) ? Array<string>(Number(c)).fill('') : [c]));
  return <div className="chess-review-board" role="img" aria-label="Chess position">
    {squares.map((piece,i) => <span key={i} className={((Math.floor(i/8)+i%8)%2 ? 'chess-dark' : 'chess-light') +
      (piece && piece === piece.toUpperCase() ? ' chess-white-piece' : '')}>{glyphs[piece] || ''}</span>)}
  </div>;
}
