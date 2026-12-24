import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMineAction, FLAG, HIDDEN, neighbors, newMines, observation, validVisibleAction } from './game.ts';
import { solveMines } from './solver.ts';

test('first reveal and its neighbors are safe and layouts are reproducible', () => {
  const initial = newMines(123,'beginner');
  const next = applyMineAction(initial,{type:'reveal',index:40});
  assert.ok(next);
  assert.equal(next.cells[40],0);
  const safe = [40,...neighbors(40,9,9)];
  assert.ok(safe.every(i => !next.mines.includes(i)));
  assert.deepEqual(applyMineAction(newMines(123,'beginner'),{type:'reveal',index:40}),next);
  assert.equal('seed' in observation(next),false);
  assert.equal('mines' in observation(next),false);
});
test('flags toggle and cannot be revealed', () => {
  const initial = newMines(1,'beginner');
  const flagged = applyMineAction(initial,{type:'flag',index:0})!;
  assert.equal(flagged.cells[0],FLAG);
  assert.equal(applyMineAction(flagged,{type:'reveal',index:0}),null);
  assert.equal(applyMineAction(flagged,{type:'flag',index:0})?.cells[0],HIDDEN);
});
test('mine hit ends the game and reveals mines', () => {
  const state = applyMineAction(newMines(7,'beginner'),{type:'reveal',index:40})!;
  if (state.outcome) return;
  const mine = state.mines[0];
  const next = applyMineAction(state,{type:'reveal',index:mine})!;
  assert.equal(next.outcome,'lost');
  assert.equal(applyMineAction(next,{type:'flag',index:mine}),null);
});
test('deductions use only visible clues and never flag a safe square', () => {
  for (const seed of [1,2,3,4,5]) {
    let state = newMines(seed,'beginner');
    for (let turn=0;turn<120 && !state.outcome;turn++) {
      const plan = solveMines(observation(state));
      assert.ok(plan.choices.length);
      const choice = plan.choices[0];
      if (choice.certainty === 'safe') assert.ok(!state.mines.includes(choice.action.index));
      if (choice.certainty === 'mine') assert.ok(state.mines.includes(choice.action.index));
      const next = applyMineAction(state,choice.action); assert.ok(next); state = next;
    }
    assert.ok(state.outcome);
  }
});
test('visible constraints identify safe and mined squares', () => {
  const view = { rows:9, cols:9, mineCount:10, cells:Array(81).fill(HIDDEN) as number[], started:true, outcome:null };
  view.cells[0] = 0;
  const safe = solveMines(view).choices;
  assert.ok(safe.every(c => c.certainty === 'safe'));
  assert.ok(safe.every(c => neighbors(0,9,9).includes(c.action.index)));
  view.cells[0] = 3;
  const mines = solveMines(view).choices;
  assert.ok(mines.every(c => c.certainty === 'mine' && c.action.type === 'flag'));
});

test('pure LLM actions are validated using only visible cells', () => {
  const view = observation(newMines(8,'beginner'));
  assert.equal(validVisibleAction(view,{ type:'reveal', index:0 }),true);
  assert.equal(validVisibleAction(view,{ type:'flag', index:0 }),true);
  assert.equal(validVisibleAction(view,{ type:'chord', index:0 }),false);
  assert.equal(validVisibleAction(view,{ type:'reveal', index:81 }),false);
  view.cells[0] = FLAG;
  assert.equal(validVisibleAction(view,{ type:'reveal', index:0 }),false);
  assert.equal(validVisibleAction(view,{ type:'flag', index:0 }),true);
});
