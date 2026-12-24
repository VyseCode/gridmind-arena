export type Mark = 'X' | 'O';
export type Board = (Mark | null)[];
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Mode = 'human' | 'agents';
export type Move = { index: number; mark: Mark; actor: 'human' | 'ollama' | 'engine'; reason?: string; reasonSource?: 'model' | 'rules'; model?: string; durationMs?: number; trace?: import('../persistence/types').ModelTrace };
export type Config = { mode: Mode; difficulty: Difficulty; model: string; opponentModel: string; humanMark?: Mark; extendedThinking?: boolean; playbackDelayMs?: number };
export type Match = { id: string; date: string; config: Config; moves: Move[]; result: Mark | 'draw' };

export const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export const emptyBoard = (): Board => Array(9).fill(null);
export const other = (mark: Mark): Mark => mark === 'X' ? 'O' : 'X';
export function winningLine(board: Board): number[] | null {
  return LINES.find(([a,b,c]) => board[a] && board[a] === board[b] && board[a] === board[c]) ?? null;
}
export function result(board: Board): Mark | 'draw' | null {
  const line = winningLine(board);
  return line ? board[line[0]] : board.every(Boolean) ? 'draw' : null;
}
export function boardFrom(moves: Move[]): Board {
  const board = emptyBoard();
  for (const move of moves) board[move.index] = move.mark;
  return board;
}
export const legalMoves = (board: Board) => board.flatMap((cell, index) => cell === null ? [index] : []);

// Scores are relative to the player choosing the move. Depth favors faster wins.
export function minimax(board: Board, turn: Mark, perspective: Mark, depth = 0): number {
  const outcome = result(board);
  if (outcome) return outcome === 'draw' ? 0 : outcome === perspective ? 10 - depth : depth - 10;
  const scores = legalMoves(board).map(index => {
    const next = [...board]; next[index] = turn;
    return minimax(next, other(turn), perspective, depth + 1);
  });
  return turn === perspective ? Math.max(...scores) : Math.min(...scores);
}
export function candidateMoves(board: Board, mark: Mark, difficulty: Difficulty): number[] {
  const legal = legalMoves(board);
  if (difficulty === 'easy' || !legal.length) return legal;
  const wins = legal.filter(index => {
    const next = [...board]; next[index] = mark; return result(next) === mark;
  });
  if (wins.length) return wins;
  if (difficulty === 'medium') {
    const blocks = legal.filter(index => {
      const next = [...board]; next[index] = other(mark); return result(next) === other(mark);
    });
    return blocks.length ? blocks : legal;
  }
  const scores = legal.map(index => {
    const next = [...board]; next[index] = mark;
    return minimax(next, other(mark), mark);
  });
  const best = Math.max(...scores);
  return legal.filter((_, i) => scores[i] === best);
}

// A short, factual explanation for engine moves or incomplete model responses.
export function explainMove(board: Board, mark: Mark, index: number, difficulty: Difficulty): string {
  const next = [...board]; next[index] = mark;
  if (result(next) === mark) return 'I can complete a winning line with this move.';
  const threat = [...board]; threat[index] = other(mark);
  if (result(threat) === other(mark)) return 'This blocks an immediate opponent win.';
  if (index === 4) return 'The center participates in four possible winning lines.';
  if ([0, 2, 6, 8].includes(index)) return 'This corner gives me access to three winning lines.';
  return difficulty === 'hard' ? 'This square preserves the best achievable outcome.' : 'This square keeps a legal line of play open.';
}
