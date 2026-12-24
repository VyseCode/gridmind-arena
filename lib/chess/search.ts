import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { chessFromState, type ChessDifficulty, type ChessState } from './game.ts';

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const MATE = 100000;
const TIMEOUT = Symbol('search timeout');
function evaluate(chess: Chess): number {
  let score = 0, bishopsW = 0, bishopsB = 0;
  for (const row of chess.board()) for (const p of row) {
    if (!p) continue;
    const file = p.square.charCodeAt(0)-97, rank = Number(p.square[1])-1;
    const center = 3.5 - (Math.abs(file-3.5)+Math.abs(rank-3.5))/2;
    const advance = p.color === 'w' ? rank : 7-rank;
    let positional = 0;
    if (p.type === 'p') positional = advance*7 + center*5;
    if (p.type === 'n') positional = center*15;
    if (p.type === 'b') { positional = center*8; if (p.color === 'w') bishopsW++; else bishopsB++; }
    if (p.type === 'r') positional = advance*2;
    if (p.type === 'q') positional = center*3;
    if (p.type === 'k') positional = advance === 0 && (file === 6 || file === 2) ? 24 : 0;
    score += (p.color === 'w' ? 1 : -1) * (VALUE[p.type]+positional);
  }
  if (bishopsW >= 2) score += 25;
  if (bishopsB >= 2) score -= 25;
  return chess.turn() === 'w' ? score : -score;
}
function priority(m: Move): number {
  return (m.captured ? 10*VALUE[m.captured]-VALUE[m.piece] : 0) +
    (m.promotion ? VALUE[m.promotion] : 0) + (m.san.includes('+') ? 25 : 0) +
    (m.isKingsideCastle() || m.isQueensideCastle() ? 35 : 0);
}
function make(chess: Chess, m: Move) { chess.move({ from: m.from, to: m.to, promotion: m.promotion }); }
function ordered(chess: Chess): Move[] {
  return chess.moves({ verbose: true }).sort((a,b) => priority(b)-priority(a));
}
function uci(m: Move) { return m.from+m.to+(m.promotion || ''); }

export function searchChess(state: ChessState, difficulty: ChessDifficulty, extended = false) {
  const loaded = chessFromState(state);
  if (!loaded || loaded.isGameOver()) return null;
  const chess: Chess = loaded;
  const start = performance.now(), deadline = start + (extended ? 1600 : 300);
  const root = ordered(chess);
  let nodes = 0, depth = 0;
  let ranks = root.map(m => {
    make(chess,m);
    const value = chess.isCheckmate() ? MATE-1 : chess.isDraw() ? 0 : -evaluate(chess);
    chess.undo();
    return { uci: uci(m), value, move: m };
  }).sort((a,b) => b.value-a.value);
  function negamax(d: number, alpha: number, beta: number, ply: number): number {
    nodes++;
    if ((nodes & 15) === 0 && performance.now() >= deadline) throw TIMEOUT;
    if (chess.isCheckmate()) return -MATE + ply;
    if (chess.isDraw()) return 0;
    if (d <= 0) return evaluate(chess);
    let best = -Infinity;
    // Selective breadth keeps deeper local searches responsive.
    for (const move of ordered(chess).slice(0, extended ? 14 : 10)) {
      make(chess,move);
      let value: number;
      try { value = -negamax(d-1,-beta,-alpha,ply+1); } finally { chess.undo(); }
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return best;
  }
  const maxDepth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : extended ? 4 : 3;
  for (let d=1; d<=maxDepth; d++) {
    const next: typeof ranks = [];
    try {
      for (const r of ranks) {
        if (performance.now() >= deadline) throw TIMEOUT;
        make(chess,r.move);
        let value: number;
        try { value = -negamax(d-1,-Infinity,Infinity,1); } finally { chess.undo(); }
        next.push({ ...r, value });
      }
      ranks = next.sort((a,b) => b.value-a.value);
      depth = d;
    } catch (error) {
      if (error !== TIMEOUT) throw error;
      break;
    }
  }
  const max = ranks[0].value;
  const choices = difficulty === 'hard' ? ranks.filter(r => r.value === max).slice(0,4)
    : difficulty === 'medium' ? ranks.slice(0,3) : ranks.slice(0,6);
  return {
    choices: choices.map(({ uci, value, move }) => ({ uci, value, san: move.san })),
    depth: depth || 1, nodes, elapsedMs: Math.round(performance.now()-start), timedOut: performance.now() >= deadline,
  };
}
