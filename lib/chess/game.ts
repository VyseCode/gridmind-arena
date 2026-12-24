import { Chess } from 'chess.js';

export type ChessDifficulty = 'easy' | 'medium' | 'hard';
export type ChessColor = 'w' | 'b';
export type ChessConfig = {
  mode: 'human' | 'agents';
  model: string;
  opponentModel: string;
  difficulty: ChessDifficulty;
  humanColor?: ChessColor;
  extendedThinking?: boolean;
  playbackDelayMs?: number;
};
export type ChessState = { fen: string; moves: string[]; outcome: 'white' | 'black' | 'draw' | null };

function outcomeOf(chess: Chess): ChessState['outcome'] {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 'black' : 'white';
  if (chess.isDraw()) return 'draw';
  return null;
}
export function newChessState(): ChessState {
  return { fen: new Chess().fen(), moves: [], outcome: null };
}
/** Replay from the starting position so repetition and fifty-move history are retained. */
export function chessFromState(state: ChessState): Chess | null {
  if (!state || typeof state.fen !== 'string' || !Array.isArray(state.moves) || state.moves.length > 1024) return null;
  const chess = new Chess();
  try {
    for (const uci of state.moves) {
      if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci) || chess.isGameOver()) return null;
      const move = chess.move({ from: uci.slice(0,2), to: uci.slice(2,4), ...(uci[4] ? { promotion: uci[4] } : {}) });
      if (move.from + move.to + (move.promotion || '') !== uci) return null;
    }
    if (chess.fen() !== state.fen || outcomeOf(chess) !== state.outcome) return null;
    return chess;
  } catch { return null; }
}
export function legalChessMoves(state: ChessState): string[] {
  const chess = chessFromState(state);
  if (!chess || chess.isGameOver()) return [];
  return chess.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
}
export function applyChessMove(state: ChessState, uci: string): ChessState | null {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const chess = chessFromState(state);
  if (!chess || chess.isGameOver()) return null;
  try {
    const move = chess.move({ from: uci.slice(0,2), to: uci.slice(2,4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    const canonical = move.from + move.to + (move.promotion || '');
    if (canonical !== uci) return null;
    return { fen: chess.fen(), moves: [...state.moves, canonical], outcome: outcomeOf(chess) };
  } catch { return null; }
}
