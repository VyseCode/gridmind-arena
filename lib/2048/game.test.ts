import test from 'node:test';
import assert from 'node:assert/strict';
import { addTile, allowedDirections, newBoard, slide, validDirections } from './game.ts';

test('merges each tile once and scores the merged values', () => {
  const board = [2,2,2,2, 4,4,8,0, 0,0,0,0, 0,0,0,0];
  const moved = slide(board, 'left');
  assert.deepEqual(moved.board.slice(0,8), [4,4,0,0, 8,8,0,0]);
  assert.equal(moved.gain, 16);
  assert.equal(moved.changed, true);
  assert.equal(board[0], 2);
});
test('slides in all directions and detects blocked boards', () => {
  const board = [2,0,0,0, 2,0,0,0, 0,0,0,0, 0,0,0,0];
  assert.deepEqual(slide(board,'up').board.slice(0,4), [4,0,0,0]);
  assert.deepEqual(slide(board,'down').board.slice(12), [4,0,0,0]);
  assert.deepEqual(slide(board,'right').board.slice(0,4), [0,0,0,2]);
  const stuck = [2,4,2,4, 4,2,4,2, 2,4,2,4, 4,2,4,2];
  assert.deepEqual(validDirections(stuck), []);
  assert.deepEqual(allowedDirections(stuck, 'hard'), []);
});
test('spawns tiles in empty cells and restricts agents to legal moves', () => {
  const board = newBoard(() => 0);
  assert.equal(board.filter(Boolean).length, 2);
  assert.equal(addTile(Array(16).fill(0), () => .95).filter(v => v === 4).length, 1);
  for (const difficulty of ['easy','medium','hard'] as const) {
    const allowed = allowedDirections(board, difficulty);
    assert.ok(allowed.length > 0);
    assert.ok(allowed.every(d => validDirections(board).includes(d)));
  }
});
