import { evaluate, slide, validDirections, type Direction, type TileBoard } from './game.ts';

type Rank = { direction: Direction; value: number };
type Context = { nodes: number; deadline: number; signal?: AbortSignal; cache: Map<string, number> };
class SearchStopped extends Error {}

function* visit(ctx: Context): Generator<void, void> {
  ctx.nodes++;
  if ((ctx.nodes & 127) === 0) {
    if (performance.now() >= ctx.deadline || ctx.nodes >= 25_000_000 || ctx.signal?.aborted) throw new SearchStopped();
    yield;
  }
}
function hasMove(board: TileBoard): boolean {
  if (board.includes(0)) return board.some(Boolean);
  return board.some((v, i) => (i % 4 < 3 && v === board[i+1]) || (i < 12 && v === board[i+4]));
}
function* player(board: TileBoard, depth: number, ctx: Context): Generator<void, number> {
  yield* visit(ctx);
  if (depth <= 0) return evaluate(board) - (hasMove(board) ? 0 : 10000);
  const key = depth + ':' + board.join(',');
  const cached = ctx.cache.get(key);
  if (cached !== undefined) return cached;
  let best = -Infinity;
  for (const direction of validDirections(board)) {
    const move = slide(board, direction);
    const value = move.gain + (yield* chance(move.board, depth - 1, ctx));
    best = Math.max(best, value);
  }
  if (best === -Infinity) best = evaluate(board) - 10000;
  if (ctx.cache.size < 50_000) ctx.cache.set(key, best);
  return best;
}
function* chance(board: TileBoard, depth: number, ctx: Context): Generator<void, number> {
  yield* visit(ctx);
  const empty = board.flatMap((v,i) => v === 0 ? [i] : []);
  if (!empty.length) return yield* player(board, depth, ctx);
  // Sample evenly when many cells are empty. Dense, critical boards use every spawn.
  const cells = empty.length <= 6 ? empty : Array.from({ length: 6 }, (_, i) => empty[Math.floor(i * empty.length / 6)]);
  let total = 0;
  for (const i of cells) for (const [tile, probability] of [[2,.9],[4,.1]]) {
    const spawned = [...board]; spawned[i] = tile;
    total += probability * (yield* player(spawned, depth, ctx));
  }
  return total / cells.length;
}
function* root(board: TileBoard, depth: number, ctx: Context): Generator<void, Rank[]> {
  const ranks: Rank[] = [];
  for (const direction of validDirections(board)) {
    const move = slide(board, direction);
    ranks.push({ direction, value: move.gain + (yield* chance(move.board, depth - 1, ctx)) });
  }
  return ranks.sort((a,b) => b.value - a.value);
}

// Complete each depth before accepting its scores. Yield regularly to keep the API responsive.
export async function searchPosition(board: TileBoard, options: { depth: number; timeMs: number; signal?: AbortSignal }) {
  const start = performance.now();
  const ctx: Context = { nodes: 0, deadline: start + options.timeMs, signal: options.signal, cache: new Map() };
  let ranks: Rank[] = validDirections(board).map(direction => {
    const move = slide(board, direction);
    return { direction, value: move.gain + evaluate(move.board) };
  }).sort((a,b) => b.value - a.value);
  let depth = 0;
  for (let d = 1; d <= options.depth; d++) {
    if (performance.now() >= ctx.deadline || options.signal?.aborted) break;
    ctx.cache.clear();
    const iteration = root(board, d, ctx);
    try {
      let item = iteration.next();
      while (!item.done) {
        await new Promise<void>(resolve => setImmediate(resolve));
        item = iteration.next();
      }
      ranks = item.value;
      depth = d;
    } catch (error) {
      if (!(error instanceof SearchStopped)) throw error;
      break;
    }
  }
  return { ranks, depth, nodes: ctx.nodes, elapsedMs: Math.round(performance.now() - start) };
}
