import assert from 'node:assert/strict';
import test from 'node:test';
import { createXMemoryTimeResolver } from '../scripts/lib-x-memory-time.mjs';

test('X period interpretation bounds concurrent model calls while ordinary posts bypass them', async () => {
 let active=0,peak=0,calls=0;
 const resolver=createXMemoryTimeResolver({generate:async()=>{
  calls++;active++;peak=Math.max(peak,active);
  await new Promise(resolve=>setTimeout(resolve,5));active--;return '{"state":"none"}';
 }});
 assert.deepEqual(await resolver('こんにちは'),{state:'none'});assert.equal(calls,0);
 const results=await Promise.all(Array.from({length:8},()=>resolver('最近の話は置いておこう')));
 assert.equal(calls,8);assert.equal(peak,2);assert.ok(results.every(result=>result.state==='none'));
});
test('X saturated queue fails explicitly without broadening the search',async()=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 const resolver=createXMemoryTimeResolver({timeoutMs:10,generate:async()=>{await pending;return '{"state":"none"}';}});
 const first=[resolver('最近の話'),resolver('先月の話')];
 assert.deepEqual(await resolver('昨日の話'),{state:'unavailable'});
 release();assert.ok((await Promise.all(first)).every(result=>result.state==='none'));
});
