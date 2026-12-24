import { act, cells, fits, HEIGHT, landing, rotate, WIDTH, type Pose, type TetrisAction, type TetrisState } from './game.ts';

export type Placement = { path: TetrisAction[]; state: TetrisState; value: number };
export type TetrisPlan = { placements: Placement[]; depth: number; nodes: number; elapsedMs: number; timedOut: boolean };

// Favor low, smooth surfaces and fewer buried holes. Clearing lines rewards survival and score.
export function boardValue(board: number[]): number {
  const heights = Array(WIDTH).fill(0) as number[];
  let holes = 0, covered = 0;
  for (let x = 0; x < WIDTH; x++) {
    let blocks = 0;
    for (let y = 0; y < HEIGHT; y++) {
      if (board[y*WIDTH+x]) { if (!blocks) heights[x] = HEIGHT-y; blocks++; }
      else if (blocks) { holes++; covered += blocks; }
    }
  }
  const aggregate = heights.reduce((a,b) => a+b,0);
  const rough = heights.slice(1).reduce((sum,h,i) => sum + Math.abs(h-heights[i]),0);
  const peak = Math.max(...heights);
  const wells = heights.reduce((sum,h,i) => {
    const left = i === 0 ? HEIGHT : heights[i-1], right = i === WIDTH-1 ? HEIGHT : heights[i+1];
    return sum + Math.max(0,Math.min(left,right)-h-2);
  },0);
  return -aggregate*45 - holes*850 - covered*35 - rough*75 - peak*160 - wells*50;
}
const poseKey = (p: Pose) => `${p.x},${p.y},${p.rotation}`;
function reachable(state: TetrisState): { pose: Pose; path: TetrisAction[] }[] {
  if (!state.active) return [];
  const queue: { pose: Pose; path: TetrisAction[] }[] = [{ pose: state.active, path: [] }];
  const seen = new Set([poseKey(state.active)]);
  const landings = new Map<string, { pose: Pose; path: TetrisAction[] }>();
  for (let n = 0; n < queue.length; n++) {
    const { pose, path } = queue[n];
    const end = landing(state.board,pose);
    const key = cells(end.type,end.rotation).map(([x,y]) => `${end.x+x},${end.y+y}`).sort().join(';');
    const candidate = { pose, path };
    if (!landings.has(key)) landings.set(key,candidate);
    const next: [TetrisAction, Pose | null][] = [
      ['left',{ ...pose, x: pose.x-1 }], ['right',{ ...pose, x: pose.x+1 }],
      ['down',{ ...pose, y: pose.y+1 }], ['rotate-cw',rotate(state.board,pose,1)], ['rotate-ccw',rotate(state.board,pose,-1)],
    ];
    for (const [action,p] of next) {
      if (!p || p.y < -3 || !fits(state.board,p)) continue;
      const k = poseKey(p);
      if (seen.has(k)) continue;
      seen.add(k); queue.push({ pose: p, path: [...path,action] });
    }
  }
  return [...landings.values()];
}
function placements(state: TetrisState, thorough: boolean): Placement[] {
  const variants: { state: TetrisState; prefix: TetrisAction[] }[] = [{ state, prefix: [] }];
  if (!state.holdUsed) {
    const held = act(state,'hold');
    if (held.changed && !held.state.outcome) variants.push({ state: held.state, prefix: ['hold'] });
  }
  const result: Placement[] = [];
  for (const variant of variants) {
    let poses: { pose: Pose; path: TetrisAction[] }[];
    if (thorough) poses = reachable(variant.state);
    else {
      poses = [];
      const initial = variant.state.active;
      if (!initial) continue;
      for (let r=0;r<4;r++) {
        let rotated: Pose | null = initial;
        for (let j=0;j<r && rotated;j++) rotated = rotate(variant.state.board,rotated,1);
        if (!rotated) continue;
        for (let x=-4;x<=10;x++) {
          const p = { ...rotated, x };
          if (!fits(variant.state.board,p)) continue;
          const dx = x-rotated.x;
          const path: TetrisAction[] = [...Array<TetrisAction>(r).fill('rotate-cw'),
            ...Array<TetrisAction>(Math.abs(dx)).fill(dx < 0 ? 'left' : 'right')];
          // Replay lateral moves to ensure the straight path is reachable.
          let cursor = initial, valid = true;
          for (const a of path) {
            const step = act({ ...variant.state, active: cursor },a);
            if (!step.changed || !step.state.active) { valid = false; break; }
            cursor = step.state.active;
          }
          if (valid && cursor.x === p.x) poses.push({ pose: cursor, path });
        }
      }
    }
    for (const { pose, path } of poses) {
      const dropped = act({ ...variant.state, active: pose },'hard-drop');
      const next = dropped.state;
      const value = boardValue(next.board) + (next.lines-state.lines)*1000 - (next.outcome ? 1_000_000 : 0);
      result.push({ path: [...variant.prefix,...path,'hard-drop'], state: next, value });
    }
  }
  return result.sort((a,b) => b.value-a.value || a.path.length-b.path.length);
}
export function planTetris(state: TetrisState, extended = false): TetrisPlan {
  const started = performance.now(), deadline = started + (extended ? 1800 : 180);
  const root = placements(state,true);
  let nodes = root.length, depth = root.length ? 1 : 0, timedOut = false;
  let beam = root.slice(0, extended ? 12 : 4).map(p => ({ root: p, state: p.state, value: p.value }));
  let best = beam;
  const target = extended ? 5 : 2;
  for (let d=2;d<=target && beam.length;d++) {
    const expanded: typeof beam = [];
    for (const node of beam) {
      if (performance.now() >= deadline) { timedOut = true; break; }
      if (node.state.outcome) continue;
      const options = placements(node.state,false);
      nodes += options.length;
      for (const option of options) expanded.push({ root: node.root, state: option.state,
        value: boardValue(option.state.board) + (option.state.lines-state.lines)*1000 - (option.state.outcome ? 1_000_000 : 0) });
    }
    if (timedOut || !expanded.length) break;
    expanded.sort((a,b) => b.value-a.value || a.root.path.length-b.root.path.length);
    const unique = new Set<string>();
    beam = [];
    for (const node of expanded) {
      const key = node.state.board.join(',') + ':' + node.state.nextIndex + ':' + node.state.hold;
      if (unique.has(key)) continue;
      unique.add(key); beam.push(node);
      if (beam.length >= (extended ? 12 : 4)) break;
    }
    best = beam; depth = d;
  }
  const roots = new Map<string, Placement>();
  for (const node of best) {
    const key = node.root.path.join(',');
    if (!roots.has(key)) roots.set(key,{ ...node.root, value: node.value });
  }
  return { placements: [...roots.values()].sort((a,b) => b.value-a.value), depth, nodes,
    elapsedMs: Math.round(performance.now()-started), timedOut };
}
