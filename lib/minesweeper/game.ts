export type MineDifficulty = 'beginner' | 'intermediate' | 'expert';
export type MinesConfig = { mode: 'human' | 'agent'; difficulty: MineDifficulty; model: string; extendedThinking?: boolean; pureLlm?: boolean; playbackDelayMs?: number };
export const PRESETS: Record<MineDifficulty, { rows: number; cols: number; mines: number }> = {
  beginner: { rows: 9, cols: 9, mines: 10 }, intermediate: { rows: 16, cols: 16, mines: 40 }, expert: { rows: 16, cols: 30, mines: 99 },
};
export const HIDDEN = -1, FLAG = -2, MINE = -3, EXPLODED = -4, WRONG_FLAG = -5;
export type MineAction = { type: 'reveal' | 'flag' | 'chord'; index: number };
export type MinesState = {
  seed: number; rows: number; cols: number; mineCount: number; cells: number[]; mines: number[];
  started: boolean; outcome: 'won' | 'lost' | null; revealed: number; flags: number; moves: number;
};
export type MineObservation = Pick<MinesState, 'rows' | 'cols' | 'mineCount' | 'cells' | 'started' | 'outcome'>;
export function neighbors(index: number, rows: number, cols: number): number[] {
  const r = Math.floor(index/cols), c = index%cols, result: number[] = [];
  for (let y = Math.max(0,r-1); y <= Math.min(rows-1,r+1); y++)
    for (let x = Math.max(0,c-1); x <= Math.min(cols-1,c+1); x++)
      if (y !== r || x !== c) result.push(y*cols+x);
  return result;
}
export function newMines(seed: number, difficulty: MineDifficulty): MinesState {
  const p = PRESETS[difficulty];
  return { seed: seed >>> 0, rows: p.rows, cols: p.cols, mineCount: p.mines, cells: Array(p.rows*p.cols).fill(HIDDEN),
    mines: [], started: false, outcome: null, revealed: 0, flags: 0, moves: 0 };
}
function placeMines(state: MinesState, first: number): number[] {
  const excluded = new Set([first,...neighbors(first,state.rows,state.cols)]);
  const available = state.cells.flatMap((_,i) => excluded.has(i) ? [] : [i]);
  let seed = (state.seed ^ Math.imul(first+1,0x9e3779b9)) >>> 0;
  function random() { seed = (seed+0x6D2B79F5) >>> 0; let t = Math.imul(seed ^ seed >>> 15, 1|seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61|t); return ((t ^ t >>> 14) >>> 0)/4294967296; }
  for (let i=available.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [available[i],available[j]]=[available[j],available[i]]; }
  return available.slice(0,state.mineCount).sort((a,b) => a-b);
}
export function observation(state: MinesState): MineObservation {
  // The solver and model only receive visible cells, never the seed or mine positions.
  return { rows: state.rows, cols: state.cols, mineCount: state.mineCount, cells: [...state.cells], started: state.started, outcome: state.outcome };
}
export function applyMineAction(state: MinesState, action: MineAction): MinesState | null {
  if (!action || !['reveal','flag','chord'].includes(action.type) || !Number.isInteger(action.index) ||
    action.index < 0 || action.index >= state.cells.length || state.outcome) return null;
  const i = action.index, cell = state.cells[i];
  const next: MinesState = { ...state, cells: [...state.cells], mines: [...state.mines], moves: state.moves+1 };
  if (action.type === 'flag') {
    if (cell !== HIDDEN && cell !== FLAG) return null;
    next.cells[i] = cell === FLAG ? HIDDEN : FLAG;
    next.flags += cell === FLAG ? -1 : 1;
    return next;
  }
  if (action.type === 'reveal' && cell !== HIDDEN) return null;
  if (action.type === 'chord' && (cell < 0 || !state.started)) return null;
  if (!next.started) { next.mines = placeMines(next,i); next.started = true; }
  const mines = new Set(next.mines);
  let targets = [i];
  if (action.type === 'chord') {
    const adjacent = neighbors(i,next.rows,next.cols);
    if (adjacent.filter(n => next.cells[n] === FLAG).length !== cell) return null;
    targets = adjacent.filter(n => next.cells[n] === HIDDEN);
    if (!targets.length) return null;
  }
  const queue = [...targets], seen = new Set<number>();
  while (queue.length) {
    const n = queue.pop()!;
    if (seen.has(n) || next.cells[n] !== HIDDEN) continue;
    seen.add(n);
    if (mines.has(n)) { next.cells[n] = EXPLODED; next.outcome = 'lost'; break; }
    const adjacent = neighbors(n,next.rows,next.cols);
    const count = adjacent.filter(a => mines.has(a)).length;
    next.cells[n] = count; next.revealed++;
    if (!count) queue.push(...adjacent.filter(a => next.cells[a] === HIDDEN));
  }
  if (next.outcome === 'lost') {
    next.cells = next.cells.map((v,n) => v === EXPLODED ? EXPLODED : mines.has(n) ? (v === FLAG ? FLAG : MINE) : v === FLAG ? WRONG_FLAG : v);
  } else if (next.revealed === next.cells.length-next.mineCount) {
    next.outcome = 'won'; next.cells = next.cells.map((v,n) => mines.has(n) ? FLAG : v); next.flags = next.mineCount;
  }
  return next;
}

// Validate an agent's action using visible information only.
export function validVisibleAction(view: MineObservation, action: MineAction): boolean {
  if (!action || view.outcome || !Number.isInteger(action.index) || action.index < 0 || action.index >= view.cells.length) return false;
  const cell = view.cells[action.index];
  if (action.type === 'reveal') return cell === HIDDEN;
  if (action.type === 'flag') return cell === HIDDEN || cell === FLAG;
  if (action.type !== 'chord' || !view.started || cell <= 0) return false;
  const adjacent = neighbors(action.index,view.rows,view.cols);
  return adjacent.filter(i => view.cells[i] === FLAG).length === cell && adjacent.some(i => view.cells[i] === HIDDEN);
}
