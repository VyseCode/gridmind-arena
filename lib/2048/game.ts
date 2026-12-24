export type Direction = 'up' | 'right' | 'down' | 'left';
export type TileBoard = number[];
export type TileDifficulty = 'easy' | 'medium' | 'hard';
export const DIRECTIONS: Direction[] = ['up', 'right', 'down', 'left'];

export function addTile(board: TileBoard, random: () => number = Math.random): TileBoard {
  const empty = board.flatMap((v, i) => v === 0 ? [i] : []);
  if (!empty.length) return [...board];
  const next = [...board];
  const index = empty[Math.min(empty.length - 1, Math.floor(random() * empty.length))];
  next[index] = random() < .9 ? 2 : 4;
  return next;
}
export function newBoard(random: () => number = Math.random): TileBoard {
  return addTile(addTile(Array(16).fill(0), random), random);
}
function lineIndices(direction: Direction, line: number): number[] {
  return Array.from({ length: 4 }, (_, n) => {
    if (direction === 'left') return line * 4 + n;
    if (direction === 'right') return line * 4 + 3 - n;
    if (direction === 'up') return n * 4 + line;
    return (3 - n) * 4 + line;
  });
}
export function slide(board: TileBoard, direction: Direction): { board: TileBoard; gain: number; changed: boolean } {
  const next = [...board];
  let gain = 0;
  for (let line = 0; line < 4; line++) {
    const indices = lineIndices(direction, line);
    const values = indices.map(i => board[i]).filter(Boolean);
    const merged: number[] = [];
    for (let i = 0; i < values.length; i++) {
      if (values[i] === values[i+1]) {
        const value = values[i] * 2;
        merged.push(value); gain += value; i++;
      } else merged.push(values[i]);
    }
    indices.forEach((index, n) => { next[index] = merged[n] || 0; });
  }
  return { board: next, gain, changed: next.some((v, i) => v !== board[i]) };
}
export function validDirections(board: TileBoard): Direction[] {
  return DIRECTIONS.filter(direction => slide(board, direction).changed);
}

// Reward open space, neighboring values and keeping the largest tile in a corner.
export function evaluate(board: TileBoard): number {
  const logs = board.map(v => v ? Math.log2(v) : 0);
  let score = board.filter(v => !v).length * 250;
  const max = Math.max(...board);
  if ([0,3,12,15].some(i => board[i] === max)) score += Math.log2(max || 1) * 65;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = r * 4 + c;
    if (!board[i]) continue;
    for (const j of [c < 3 ? i+1 : -1, r < 3 ? i+4 : -1]) {
      if (j < 0 || !board[j]) continue;
      score -= Math.abs(logs[i] - logs[j]) * 12;
      if (board[i] === board[j]) score += 35;
    }
  }
  return score;
}
export function rankDirections(board: TileBoard, difficulty: TileDifficulty): { direction: Direction; value: number }[] {
  return validDirections(board).map(direction => {
    const next = slide(board, direction);
    let value = next.gain + evaluate(next.board);
    if (difficulty === 'hard') {
      const empty = next.board.flatMap((v,i) => !v ? [i] : []);
      let expected = 0;
      for (const i of empty) for (const [tile, probability] of [[2,.9],[4,.1]]) {
        const spawned = [...next.board]; spawned[i] = tile;
        const replies = validDirections(spawned).map(d => {
          const reply = slide(spawned, d);
          return reply.gain + evaluate(reply.board);
        });
        expected += probability * (replies.length ? Math.max(...replies) : evaluate(spawned) - 1000);
      }
      if (empty.length) value = next.gain + expected / empty.length;
    }
    return { direction, value };
  }).sort((a,b) => b.value - a.value);
}
export function allowedDirections(board: TileBoard, difficulty: TileDifficulty): Direction[] {
  const ranked = rankDirections(board, difficulty);
  if (difficulty === 'easy') return ranked.map(r => r.direction);
  if (difficulty === 'medium') return ranked.slice(0, Math.min(2, ranked.length)).map(r => r.direction);
  return ranked.filter(r => r.value >= (ranked[0]?.value ?? 0) - 0.01).map(r => r.direction);
}
