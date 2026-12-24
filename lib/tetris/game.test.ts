import test from 'node:test';
import assert from 'node:assert/strict';
import { act, cells, fits, HEIGHT, lineClearPreview, newTetris, pieceAt, PIECES, replayPath, rotate, WIDTH } from './game.ts';
import { boardValue, planTetris } from './planner.ts';

test('seven bag is deterministic and contains every piece once', () => {
  for (let bag = 0; bag < 10; bag++) {
    const pieces = Array.from({ length: 7 }, (_,i) => pieceAt(1234,bag*7+i));
    assert.deepEqual([...pieces].sort(), [...PIECES].sort());
    assert.equal(pieceAt(1234,bag*7),pieces[0]);
  }
});
test('hold is once per piece and paths replay exactly', () => {
  const initial = newTetris(42);
  const held = act(initial,'hold');
  assert.equal(held.state.hold,initial.active?.type);
  assert.equal(act(held.state,'hold').changed,false);
  const dropped = act(held.state,'hard-drop');
  assert.equal(dropped.locked,true);
  assert.equal(dropped.state.holdUsed,false);
  assert.deepEqual(replayPath(initial,['hold','hard-drop']),dropped.state);
  assert.equal(replayPath(initial,['hard-drop','left']),null);
});
test('line clear scores and removes a complete row', () => {
  const state = newTetris(1);
  state.active = { type: 'I', rotation: 0, x: 3, y: 0 };
  for (let x = 0; x < WIDTH; x++) if (x < 3 || x > 6) state.board[(HEIGHT-1)*WIDTH+x] = 2;
  const next = act(state,'hard-drop');
  assert.equal(next.cleared,1); assert.equal(next.state.lines,1);
  assert.ok(next.state.score >= 100);
  assert.equal(next.state.board.slice(-WIDTH).filter(Boolean).length,0);
  const preview = lineClearPreview(state,['hard-drop']);
  assert.ok(preview);
  assert.deepEqual(preview.rows,[19]);
  assert.equal(preview.board.slice(-WIDTH).filter(Boolean).length,WIDTH);
  assert.equal(lineClearPreview(newTetris(1),['hard-drop']),null);
});
test('rotations stay legal and planner returns a replayable placement', () => {
  const state = newTetris(17);
  let p = state.active!;
  for (let i=0;i<4;i++) { const next = rotate(state.board,p,1); assert.ok(next); assert.ok(fits(state.board,next)); p = next; }
  assert.equal(cells(p.type,p.rotation).length,4);
  const plan = planTetris(state);
  assert.ok(plan.placements.length > 0);
  for (const placement of plan.placements) assert.deepEqual(replayPath(state,placement.path),placement.state);
  assert.ok(boardValue(state.board) > boardValue([...state.board.slice(0,-WIDTH), ...Array(WIDTH).fill(1)]));
});
