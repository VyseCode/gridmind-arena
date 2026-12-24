import test from 'node:test';
import assert from 'node:assert/strict';
import { boardFrom, candidateMoves, emptyBoard, minimax, other, result, winningLine, type Board, type Mark } from './game.ts';

test('detects wins, draws and unfinished boards', () => {
  assert.equal(result(emptyBoard()), null);
  const win: Board = ['X','X','X','O','O',null,null,null,null];
  assert.equal(result(win), 'X');
  assert.deepEqual(winningLine(win), [0,1,2]);
  assert.equal(result(['X','O','X','X','O','O','O','X','X']), 'draw');
  assert.deepEqual(boardFrom([{index: 4, mark: 'X', actor: 'human'}]), [null,null,null,null,'X',null,null,null,null]);
});
test('difficulty changes candidate moves and takes wins or blocks', () => {
  const win: Board = ['X','X',null,'O','O',null,null,null,null];
  assert.deepEqual(candidateMoves(win, 'X', 'hard'), [2]);
  assert.deepEqual(candidateMoves(win, 'X', 'medium'), [2]);
  assert.equal(candidateMoves(win, 'X', 'easy').length, 5);
  const block: Board = ['X','X',null,null,'O',null,null,null,null];
  assert.deepEqual(candidateMoves(block, 'O', 'medium'), [2]);
  assert.deepEqual(candidateMoves(block, 'O', 'hard'), [2]);
});
test('hard play cannot lose against any legal opponent from an empty board', () => {
  for (const agent of ['X','O'] as Mark[]) {
    function explore(board: Board, turn: Mark) {
      const outcome = result(board);
      if (outcome) { assert.notEqual(outcome, other(agent)); return; }
      const choices = turn === agent ? candidateMoves(board, turn, 'hard') : board.flatMap((v,i) => v === null ? [i] : []);
      for (const index of choices) {
        const next = [...board]; next[index] = turn;
        explore(next, other(turn));
      }
    }
    explore(emptyBoard(), 'X');
  }
  assert.equal(minimax(emptyBoard(), 'X', 'X'), 0);
});
