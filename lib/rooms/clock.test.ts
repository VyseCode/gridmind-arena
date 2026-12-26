import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceClock,sleepingAt,formatClock,lightAt} from './clock.ts';
test('clock wraps and respects sleep boundaries',()=>{
 assert.equal(advanceClock(1439,1000,240),5);
 assert.equal(sleepingAt(21*60+59),false);
 assert.equal(sleepingAt(22*60),true);
 assert.equal(sleepingAt(6*60+59),true);
 assert.equal(sleepingAt(7*60),false);
 assert.equal(formatClock(1234),'20:34');
 assert.equal(lightAt(12*60),1);
 assert.equal(lightAt(0),0);
});
