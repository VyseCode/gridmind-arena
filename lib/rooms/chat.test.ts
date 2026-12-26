import test from 'node:test';
import assert from 'node:assert/strict';
import { promptFor, readReply, type TextMessage } from './chat.ts';

test('alternates personalities and passes recent texts to the other phone', () => {
  const messages:TextMessage[] = [];
  for(let i=0;i<40;i++){
    const prompt = promptFor('Sock dragon',messages.slice(i%2 ? -15 : -16));
    assert.match(prompt,i%2 ? /^You are Nori/ : /^You are Lumi/);
    if(i) assert.ok(prompt.includes('text-'+(i-1)));
    if(i>16) assert.ok(!prompt.includes('text-0'));
    messages.push({from:i%2,text:'text-'+i,reaction:'laugh',model:'local',at:i,ms:1});
  }
});
test('validates model text and reactions',()=>{
  assert.deepEqual(readReply('{"text":"  hey!  ","reaction":"love"}'),{text:'hey!',reaction:'love'});
  for(const bad of ['{}','{"reaction":"love","text":""}','{"reaction":"invalid","text":"hi"}',JSON.stringify({text:'x'.repeat(161),reaction:'laugh'})]) assert.throws(()=>readReply(bad));
});
