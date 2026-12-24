export const WIDTH = 10;
export const HEIGHT = 22;
export const HIDDEN = 2;
export const PIECES = ['I','J','L','O','S','T','Z'] as const;
export type Piece = typeof PIECES[number];
export type TetrisAction = 'left' | 'right' | 'rotate-cw' | 'rotate-ccw' | 'down' | 'soft-drop' | 'hard-drop' | 'hold';
export type Pose = { type: Piece; rotation: number; x: number; y: number };
export type TetrisState = {
  board: number[]; active: Pose | null; hold: Piece | null; holdUsed: boolean; seed: number; nextIndex: number;
  score: number; lines: number; level: number; pieces: number; outcome: 'game-over' | null;
};
export type Cell = [number, number];
const base: Record<Piece, Cell[]> = {
  I: [[0,1],[1,1],[2,1],[3,1]], J: [[0,0],[0,1],[1,1],[2,1]],
  L: [[2,0],[0,1],[1,1],[2,1]], O: [[1,0],[2,0],[1,1],[2,1]],
  S: [[1,0],[2,0],[0,1],[1,1]], T: [[1,0],[0,1],[1,1],[2,1]], Z: [[0,0],[1,0],[1,1],[2,1]],
};
const shapeCache = new Map<string, Cell[]>();
export function cells(type: Piece, rotation = 0): Cell[] {
  const key = type + rotation;
  const cached = shapeCache.get(key);
  if (cached) return cached;
  let points = base[type].map(([x,y]) => [x,y] as Cell);
  if (type === 'O') { shapeCache.set(key, points); return points; }
  const size = type === 'I' ? 4 : 3;
  for (let n = 0; n < (rotation + 4) % 4; n++) points = points.map(([x,y]) => [size - 1 - y, x]);
  shapeCache.set(key, points);
  return points;
}
const jl: Record<string, Cell[]> = {
  '0>1': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]], '1>0': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  '1>2': [[0,0],[1,0],[1,1],[0,-2],[1,-2]], '2>1': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  '2>3': [[0,0],[1,0],[1,-1],[0,2],[1,2]], '3>2': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  '3>0': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]], '0>3': [[0,0],[1,0],[1,-1],[0,2],[1,2]],
};
const ik: Record<string, Cell[]> = {
  '0>1': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]], '1>0': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '1>2': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]], '2>1': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '2>3': [[0,0],[2,0],[-1,0],[2,-1],[-1,2]], '3>2': [[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '3>0': [[0,0],[1,0],[-2,0],[1,2],[-2,-1]], '0>3': [[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
};
export function fits(board: number[], pose: Pose): boolean {
  return cells(pose.type, pose.rotation).every(([dx,dy]) => {
    const x = pose.x + dx, y = pose.y + dy;
    return x >= 0 && x < WIDTH && y >= -4 && y < HEIGHT && (y < 0 || !board[y*WIDTH+x]);
  });
}
export function rotate(board: number[], pose: Pose, delta: 1 | -1): Pose | null {
  const rotation = (pose.rotation + delta + 4) % 4;
  if (pose.type === 'O') return { ...pose, rotation };
  const kicks = (pose.type === 'I' ? ik : jl)[pose.rotation + '>' + rotation];
  for (const [dx,dy] of kicks) {
    const next = { ...pose, rotation, x: pose.x + dx, y: pose.y + dy };
    if (fits(board, next)) return next;
  }
  return null;
}
export function landing(board: number[], pose: Pose): Pose {
  let p = { ...pose };
  while (fits(board, { ...p, y: p.y+1 })) p = { ...p, y: p.y+1 };
  return p;
}
function random(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function pieceAt(seed: number, index: number): Piece {
  const bag = Math.floor(index / 7);
  const rng = random((seed ^ Math.imul(bag + 1, 0x9e3779b9)) >>> 0);
  const pieces: Piece[] = [...PIECES];
  for (let i = 6; i > 0; i--) { const j = Math.floor(rng() * (i+1)); [pieces[i],pieces[j]] = [pieces[j],pieces[i]]; }
  return pieces[index % 7];
}
export const spawn = (type: Piece): Pose => ({ type, rotation: 0, x: 3, y: 0 });
export function newTetris(seed: number): TetrisState {
  return { board: Array(WIDTH*HEIGHT).fill(0), active: spawn(pieceAt(seed,0)), hold: null, holdUsed: false,
    seed: seed >>> 0, nextIndex: 1, score: 0, lines: 0, level: 1, pieces: 0, outcome: null };
}
function lock(state: TetrisState, pose: Pose, dropPoints: number): { state: TetrisState; cleared: number } {
  const board = [...state.board];
  let topOut = false;
  for (const [dx,dy] of cells(pose.type,pose.rotation)) {
    const x = pose.x+dx, y = pose.y+dy;
    if (y < 0) topOut = true;
    else board[y*WIDTH+x] = PIECES.indexOf(pose.type)+1;
  }
  const rows: number[][] = [];
  for (let y = 0; y < HEIGHT; y++) rows.push(board.slice(y*WIDTH,(y+1)*WIDTH));
  const kept = rows.filter(row => row.some(v => v === 0));
  const cleared = HEIGHT - kept.length;
  while (kept.length < HEIGHT) kept.unshift(Array(WIDTH).fill(0));
  const nextBoard = kept.flat();
  const lines = state.lines + cleared;
  const active = spawn(pieceAt(state.seed,state.nextIndex));
  topOut ||= !fits(nextBoard,active);
  return { cleared, state: { ...state, board: nextBoard, active: topOut ? null : active, holdUsed: false,
    nextIndex: state.nextIndex+1, score: state.score + dropPoints + [0,100,300,500,800][cleared] * state.level,
    lines, level: Math.floor(lines/10)+1, pieces: state.pieces+1, outcome: topOut ? 'game-over' : null } };
}
export function act(state: TetrisState, action: TetrisAction): { state: TetrisState; changed: boolean; locked: boolean; cleared: number } {
  const unchanged = { state, changed: false, locked: false, cleared: 0 };
  const p = state.active;
  if (!p || state.outcome) return unchanged;
  if (action === 'hold') {
    if (state.holdUsed) return unchanged;
    const next = spawn(state.hold ?? pieceAt(state.seed,state.nextIndex));
    const ok = fits(state.board,next);
    return { state: { ...state, active: ok ? next : null, hold: p.type, holdUsed: true,
      nextIndex: state.nextIndex + Number(!state.hold), outcome: ok ? null : 'game-over' }, changed: true, locked: !ok, cleared: 0 };
  }
  if (action === 'hard-drop') {
    const end = landing(state.board,p);
    const result = lock(state,end,Math.max(0,end.y-p.y)*2);
    return { ...result, changed: true, locked: true };
  }
  if (action === 'rotate-cw' || action === 'rotate-ccw') {
    const next = rotate(state.board,p,action === 'rotate-cw' ? 1 : -1);
    return next ? { ...unchanged, state: { ...state, active: next }, changed: true } : unchanged;
  }
  const next = { ...p, x: p.x + (action === 'left' ? -1 : action === 'right' ? 1 : 0),
    y: p.y + (action === 'down' || action === 'soft-drop' ? 1 : 0) };
  if (fits(state.board,next)) return { ...unchanged, state: { ...state, active: next,
    score: state.score + Number(action === 'soft-drop') }, changed: true };
  if (action === 'down' || action === 'soft-drop') return { ...lock(state,p,0), changed: true, locked: true };
  return unchanged;
}
export function replayPath(state: TetrisState, path: TetrisAction[]): TetrisState | null {
  if (!Array.isArray(path) || path.length < 1 || path.length > 300) return null;
  let current = state;
  const valid: TetrisAction[] = ['left','right','rotate-cw','rotate-ccw','down','soft-drop','hard-drop','hold'];
  for (let i = 0; i < path.length; i++) {
    if (!valid.includes(path[i])) return null;
    const next = act(current,path[i]);
    if (!next.changed || (next.locked && i !== path.length-1) || (next.state.outcome && !next.locked)) return null;
    current = next.state;
    if (next.locked) return current;
  }
  return null;
}
export function visibleBoard(state: TetrisState, ghost = false): number[] {
  const board = [...state.board];
  if (state.active) {
    if (ghost) {
      const p = landing(state.board,state.active);
      for (const [dx,dy] of cells(p.type,p.rotation)) {
        const x=p.x+dx,y=p.y+dy;
        if (y >= 0 && y < HEIGHT && !board[y*WIDTH+x]) board[y*WIDTH+x] = -(PIECES.indexOf(p.type)+1);
      }
    }
    for (const [dx,dy] of cells(state.active.type,state.active.rotation)) {
      const x=state.active.x+dx,y=state.active.y+dy;
      if (y >= 0 && y < HEIGHT) board[y*WIDTH+x] = PIECES.indexOf(state.active.type)+1;
    }
  }
  return board.slice(HIDDEN*WIDTH);
}

export type LineClearPreview = { board: number[]; rows: number[] };
// Capture the locked board before rows are removed for the line-clear animation.
export function lineClearPreview(state: TetrisState, path: TetrisAction[]): LineClearPreview | null {
  let current = state;
  for (const action of path) {
    const next = act(current, action);
    if (!next.changed) return null;
    if (next.locked) {
      if (!next.cleared || !current.active) return null;
      const pose = action === 'hard-drop' ? landing(current.board, current.active) : current.active;
      const board = [...current.board];
      for (const [dx,dy] of cells(pose.type, pose.rotation)) {
        const x = pose.x + dx, y = pose.y + dy;
        if (y >= 0 && y < HEIGHT) board[y * WIDTH + x] = PIECES.indexOf(pose.type) + 1;
      }
      const rows: number[] = [];
      for (let y = HIDDEN; y < HEIGHT; y++) {
        if (board.slice(y * WIDTH, (y + 1) * WIDTH).every(Boolean)) rows.push(y - HIDDEN);
      }
      return { board: board.slice(HIDDEN * WIDTH), rows };
    }
    current = next.state;
  }
  return null;
}
