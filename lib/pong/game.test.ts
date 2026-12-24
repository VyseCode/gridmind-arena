import test from 'node:test';
import assert from 'node:assert/strict';
import { appendRun, BALL_R, FIELD_H, FIELD_W, intercept, newPong, PADDLE_X, PADDLE_W, PADDLE_H, paddleTarget, replayPong, tickPong, type PongConfig } from './game.ts';
const config: PongConfig = { mode: 'agents', model: 'a', opponentModel: 'b', difficulty: 'hard', targetScore: 3 };

test('fixed tick replay matches live simulation and compresses targets', () => {
  const initial = newPong(42);
  let state = initial;
  const runs: { left: number; right: number; ticks: number }[] = [];
  for (let i=0;i<120;i++) {
    const left = paddleTarget(state,'left','top','hard'), right = paddleTarget(state,'right','bottom','hard');
    appendRun(runs,left,right); state = tickPong(state,left,right,config);
  }
  assert.deepEqual(replayPong(initial,runs,config),state);
  assert.equal(replayPong(initial,[{left: 0,right: 0,ticks: 601}],config),null);
});
test('paddle collisions return the ball and points end the match', () => {
  const initial = { ...newPong(1), serveTicks: 0, ball: { x: PADDLE_X+PADDLE_W+BALL_R+2, y: FIELD_H/2, vx: -7, vy: 1 } };
  const hit = tickPong(initial,FIELD_H/2,FIELD_H/2,config);
  assert.ok(hit.ball.vx > 0); assert.equal(hit.hits,1);
  const nearEnd = { ...newPong(1), serveTicks: 0, leftScore: 2, ball: { x: FIELD_W+BALL_R-1, y: 10, vx: 8, vy: 1 } };
  const ended = tickPong(nearEnd,FIELD_H/2,FIELD_H/2,config);
  assert.equal(ended.outcome,'left'); assert.equal(ended.leftScore,3);
});
test('interception reflects off walls and targets remain on the court', () => {
  const state = { ...newPong(2), serveTicks: 0, ball: { x: 400, y: 12, vx: 7, vy: -8 } };
  const y = intercept(state,'right');
  assert.ok(y >= BALL_R && y <= FIELD_H-BALL_R);
  assert.ok(paddleTarget(state,'right','top','hard') >= PADDLE_H/2);
});

test('hard agents can complete a match without an LLM', () => {
  let state = newPong(42);
  for (let i=0;i<20000 && !state.outcome;i++) {
    state = tickPong(state,paddleTarget(state,'left','center','hard'),paddleTarget(state,'right','center','hard'),config);
  }
  assert.ok(state.outcome);
  assert.equal(Math.max(state.leftScore,state.rightScore),config.targetScore);
});

test('direct paddle actions do not depend on ball prediction', async () => {
  const { directTarget, paddlePosition, ACTION_TICKS } = await import('./game.ts');
  const state = newPong(9);
  assert.equal(directTarget(state,'left','up'),0);
  assert.equal(directTarget(state,'right','down'),FIELD_H);
  assert.equal(directTarget(state,'left','hold'),state.left);
  assert.equal(ACTION_TICKS,12);
  assert.equal(paddlePosition(-100),42);
  assert.equal(paddlePosition(999),438);
  assert.equal(paddlePosition(240.6),241);
});

test('ball speeds scale displacement and replay consistently', () => {
  const state = { ...newPong(42), serveTicks: 0, ball: { x: 400, y: 240, vx: 8, vy: 4 } };
  for (const [ballSpeed, factor] of [['slowest', .125], ['slow', .5], ['normal', 1], ['fast', 1.5]] as const) {
    const settings = { ...config, ballSpeed };
    const next = tickPong(state,240,240,settings);
    assert.equal(next.ball.x, 400 + 8*factor);
    assert.equal(next.ball.y, 240 + 4*factor);
    assert.deepEqual(replayPong(state,[{left:240,right:240,ticks:1}],settings),next);
  }
});
