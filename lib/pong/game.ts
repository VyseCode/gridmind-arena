export const FIELD_W = 800, FIELD_H = 480, PADDLE_H = 84, PADDLE_W = 12, PADDLE_X = 28, BALL_R = 6;
export type Side = 'left' | 'right';
export type Aim = 'top' | 'center' | 'bottom';
export type PaddleAction = 'up' | 'down' | 'hold';
export const ACTION_TICKS = 12;
export type PongDifficulty = 'easy' | 'medium' | 'hard';
export const BALL_SPEEDS = ['slowest','slow','normal','fast'] as const;
export type BallSpeed = typeof BALL_SPEEDS[number];
export const ballSpeedScale = (speed: BallSpeed = 'normal') => ({ slowest: .125, slow: .5, normal: 1, fast: 1.5 })[speed];
export type PongConfig = {
  mode: 'human' | 'agents'; model: string; opponentModel: string; difficulty: PongDifficulty;
  extendedThinking?: boolean; pureLlm?: boolean; ballSpeed?: BallSpeed; targetScore: number;
};
export type PongState = {
  seed: number; tick: number; left: number; right: number; ball: { x: number; y: number; vx: number; vy: number };
  leftScore: number; rightScore: number; serveTicks: number; hits: number; rallyTicks: number; longestRally: number;
  outcome: Side | null;
};
export type PongRun = { left: number; right: number; ticks: number };
export const clamp = (n: number, low: number, high: number) => Math.max(low,Math.min(high,n));
const center = FIELD_H/2;
function serve(seed: number, point: number, direction: 1 | -1) {
  return { x: FIELD_W/2, y: center, vx: direction*7, vy: ((seed + Math.imul(point+1, 17)) % 2 ? 3 : -3) };
}
export function newPong(seed: number): PongState {
  return { seed: seed >>> 0, tick: 0, left: center, right: center, ball: serve(seed,0,seed % 2 ? 1 : -1),
    leftScore: 0, rightScore: 0, serveTicks: 45, hits: 0, rallyTicks: 0, longestRally: 0, outcome: null };
}
function toward(current: number, target: number, speed: number) {
  return clamp(current + clamp(target-current,-speed,speed), PADDLE_H/2, FIELD_H-PADDLE_H/2);
}
export function tickPong(state: PongState, leftTarget: number, rightTarget: number, config: PongConfig): PongState {
  if (state.outcome) return state;
  const aiSpeed = { easy: 3, medium: 4, hard: 6 }[config.difficulty];
  const left = toward(state.left, leftTarget, config.mode === 'human' ? 12 : aiSpeed);
  const right = toward(state.right, rightTarget, aiSpeed);
  const next = { ...state, tick: state.tick+1, left, right, ball: { ...state.ball } };
  if (state.serveTicks > 0) { next.serveTicks--; return next; }
  const b = next.ball; const oldX = b.x;
  // Keep base velocity for consistent bounces. Scale displacement for the selected speed.
  const speed = ballSpeedScale(config.ballSpeed);
  b.x += b.vx * speed; b.y += b.vy * speed; next.rallyTicks++;
  if (b.y < BALL_R) { b.y = BALL_R + (BALL_R-b.y); b.vy = Math.abs(b.vy); }
  if (b.y > FIELD_H-BALL_R) { b.y = FIELD_H-BALL_R - (b.y-(FIELD_H-BALL_R)); b.vy = -Math.abs(b.vy); }
  const leftFace = PADDLE_X+PADDLE_W+BALL_R, rightFace = FIELD_W-PADDLE_X-PADDLE_W-BALL_R;
  const hitLeft = b.vx < 0 && oldX >= leftFace && b.x <= leftFace && Math.abs(b.y-left) <= PADDLE_H/2+BALL_R;
  const hitRight = b.vx > 0 && oldX <= rightFace && b.x >= rightFace && Math.abs(b.y-right) <= PADDLE_H/2+BALL_R;
  if (hitLeft || hitRight) {
    const offset = b.y - (hitLeft ? left : right);
    b.x = hitLeft ? leftFace : rightFace;
    b.vx = (hitLeft ? 1 : -1) * Math.min(32,Math.abs(b.vx)+2);
    b.vy = Math.round(clamp(offset/(PADDLE_H/2)*16,-16,16)) || (b.vy < 0 ? -1 : 1);
    next.hits++;
  }
  if (b.x < -BALL_R || b.x > FIELD_W+BALL_R) {
    const winner: Side = b.x < 0 ? 'right' : 'left';
    if (winner === 'left') next.leftScore++; else next.rightScore++;
    next.longestRally = Math.max(next.longestRally,next.rallyTicks); next.rallyTicks = 0;
    if (Math.max(next.leftScore,next.rightScore) >= config.targetScore) next.outcome = winner;
    else {
      next.ball = serve(state.seed,next.leftScore+next.rightScore,winner === 'left' ? 1 : -1);
      next.serveTicks = 45;
    }
  }
  return next;
}
export function replayPong(state: PongState, runs: PongRun[], config: PongConfig): PongState | null {
  if (!Array.isArray(runs) || runs.length > 600) return null;
  let current = state, ticks = 0;
  for (const run of runs) {
    if (!run || !Number.isInteger(run.left) || !Number.isInteger(run.right) || !Number.isInteger(run.ticks) ||
      run.left < 0 || run.left > FIELD_H || run.right < 0 || run.right > FIELD_H || run.ticks < 1 || (ticks += run.ticks) > 600) return null;
    for (let i=0;i<run.ticks;i++) {
      if (current.outcome) return null;
      current = tickPong(current,run.left,run.right,config);
    }
  }
  return current;
}
// Predict the reflected landing point at the paddle, including top and bottom wall bounces.
export function intercept(state: PongState, side: Side): number {
  const b = state.ball;
  if (state.serveTicks || (side === 'left' ? b.vx >= 0 : b.vx <= 0)) return center;
  const face = side === 'left' ? PADDLE_X+PADDLE_W+BALL_R : FIELD_W-PADDLE_X-PADDLE_W-BALL_R;
  const time = Math.max(0,(face-b.x)/b.vx);
  const span = FIELD_H-2*BALL_R;
  const raw = ((b.y-BALL_R+b.vy*time) % (2*span) + 2*span) % (2*span);
  return BALL_R + (raw <= span ? raw : 2*span-raw);
}
export function paddleTarget(state: PongState, side: Side, aim: Aim, difficulty: PongDifficulty): number {
  const incoming = side === 'left' ? state.ball.vx < 0 : state.ball.vx > 0;
  const y = intercept(state,side);
  const error = difficulty === 'easy' ? 22*Math.sin(state.tick/19) : difficulty === 'medium' ? 7*Math.sin(state.tick/23) : 0;
  const offset = incoming && !state.serveTicks ? (aim === 'top' ? 38 : aim === 'bottom' ? -38 : 0) : 0;
  return Math.round(clamp(y+offset+error, PADDLE_H/2, FIELD_H-PADDLE_H/2));
}
export function preferredAim(state: PongState, side: Side): Aim {
  const opponent = side === 'left' ? state.right : state.left;
  return opponent < center-35 ? 'bottom' : opponent > center+35 ? 'top' : state.tick % 2 ? 'top' : 'bottom';
}
export function appendRun(runs: PongRun[], left: number, right: number) {
  const last = runs.at(-1);
  if (last && last.left === left && last.right === right && last.ticks < 600) last.ticks++;
  else runs.push({ left, right, ticks: 1 });
}

// Direct paddle input only. No trajectory prediction is used in pure LLM mode.
export function directTarget(state: PongState, side: Side, action: PaddleAction): number {
  return action === 'up' ? 0 : action === 'down' ? FIELD_H : state[side];
}

export function paddlePosition(y: number): number {
  return Math.round(clamp(y, PADDLE_H/2, FIELD_H-PADDLE_H/2));
}
