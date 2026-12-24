import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPosition, decisionBudget, searchLimits } from './planning.ts';
import { searchPosition } from './search.ts';
import { newBoard, validDirections } from './game.ts';

const dense = [2,4,8,16, 4,8,16,32, 8,16,32,64, 16,32,64,0];
test('pressure and time budgets scale with board risk', () => {
  const calm = assessPosition(newBoard(() => 0));
  const critical = assessPosition(dense);
  assert.equal(calm.pressure, 'calm');
  assert.equal(critical.pressure, 'critical');
  assert.equal(decisionBudget('critical', 60), 60000);
  assert.ok(decisionBudget('calm', 60) < decisionBudget('elevated', 60));
  assert.ok(decisionBudget('elevated', 60) < decisionBudget('critical', 60));
  assert.ok(searchLimits('critical', 'hard', 60000).depth > searchLimits('calm', 'hard', 15000).depth);
  assert.ok(searchLimits('critical', 'hard', 60000).timeMs > searchLimits('calm', 'hard', 15000).timeMs);
});
test('search returns legal ranked moves and stops on cancellation', async () => {
  const searched = await searchPosition(dense, { depth: 4, timeMs: 500 });
  assert.ok(searched.depth > 0);
  assert.ok(searched.nodes > 0);
  assert.deepEqual(searched.ranks.map(r => r.direction).sort(), validDirections(dense).sort());
  const controller = new AbortController(); controller.abort();
  const cancelled = await searchPosition(dense, { depth: 10, timeMs: 500, signal: controller.signal });
  assert.equal(cancelled.depth, 0);
});
