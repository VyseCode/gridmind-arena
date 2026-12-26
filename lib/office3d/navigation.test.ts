import test from 'node:test';
import assert from 'node:assert/strict';
import {blocked,desks,route,workstations} from './navigation.ts';
test('employees can reach both desks from the open floor',()=>{
  for(const desk of desks){
    const path=route({x:0,z:3},desk);
    assert.ok(path.length);
    assert.deepEqual(path.at(-1),desk);
    assert.ok(path.every(p=>!blocked(p)));
  }
});

test('all scattered workstations remain accessible',()=>{
  assert.equal(workstations.length,40);
  for(const station of workstations){
    const seat={x:station.x,z:station.z+1.65};
    assert.equal(blocked(seat),false);
    assert.ok(route({x:0,z:15},seat).length);
  }
});
