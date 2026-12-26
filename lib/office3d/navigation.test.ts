import test from 'node:test';
import assert from 'node:assert/strict';
import {blocked,desks,route} from './navigation.ts';
test('employees can reach both desks from the open floor',()=>{
  for(const desk of desks){
    const path=route({x:0,z:3},desk);
    assert.ok(path.length);
    assert.deepEqual(path.at(-1),desk);
    assert.ok(path.every(p=>!blocked(p)));
  }
});
