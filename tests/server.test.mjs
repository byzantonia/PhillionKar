import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {request} from 'node:http';
import {createGameServer} from '../scripts/server.mjs';
import {gameForDay} from '../catalog.mjs';

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'phillionkar-server-')),dataPath=join(directory,'phillionkar.json');
  const baseline=JSON.parse(await readFile(new URL('../phillionkar.json',import.meta.url),'utf8'));delete baseline.questions;delete baseline.days;
  const original=JSON.stringify(baseline,null,2)+'\n';await writeFile(dataPath,original);
  const server=createGameServer({dataPath});server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin=`http://127.0.0.1:${server.address().port}`;
  t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  const catalog=await fetch(`${origin}/api/admin/catalog`).then(response=>response.json());
  const post=(path,value,headers={})=>fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-Admin-Token':catalog.token,...headers},body:JSON.stringify(value)});
  const put=(path,value,headers={})=>fetch(origin+path,{method:'PUT',headers:{'Content-Type':'application/json',Origin:origin,'X-Admin-Token':catalog.token,...headers},body:JSON.stringify(value)});
  return {dataPath,original,origin,catalog,post,put};
}
const question={q:'Name a fish 🐟',a:[{t:'Herring',al:['Hër ring'],k:'r'}]};
test('admin appends questions and days atomically without replacing the existing pack',async t=>{
  const f=await fixture(t),baseline=JSON.parse(f.original);
  const responses=await Promise.all([f.post('/api/admin/questions',question),f.post('/api/admin/questions',{...question,q:'Name another fish'})]);
  assert.deepEqual(responses.map(r=>r.status),[201,201]);
  const saved=JSON.parse(await readFile(f.dataPath,'utf8'));assert.deepEqual(saved.game,baseline.game);assert.equal(saved.questions.length,2);assert.equal(saved.questions[0].a[0].al[0],'Hër ring');
  const day={title:'A new dive',date:'2026-12-12',questionIds:[saved.questions[0].id,...f.catalog.questions.slice(0,6).map(q=>q.id)]};
  assert.equal((await f.post('/api/admin/days',day)).status,201);
  const updated=JSON.parse(await readFile(f.dataPath,'utf8'));assert.deepEqual(updated.game,baseline.game);assert.equal(updated.days.length,1);assert.equal(updated.days[0].questionIds[0],saved.questions[0].id);
  const text=await readFile(f.dataPath,'utf8');assert.equal((await f.post('/api/admin/days',day)).status,400);assert.equal(await readFile(f.dataPath,'utf8'),text);
});
test('invalid data, cross-origin writes and non-local hostnames cannot modify the JSON',async t=>{
  const f=await fixture(t);
  assert.equal((await f.post('/api/admin/questions',question,{'X-Admin-Token':'invalid'})).status,403);
  assert.equal((await f.post('/api/admin/questions',question,{Origin:'https://example.com'})).status,403);
  assert.equal((await f.post('/api/admin/questions',{q:'Missing answers',a:[]})).status,400);
  assert.equal((await f.post('/api/admin/days',{title:'Invalid',date:'2026-12-12',questionIds:['missing']})).status,400);
  const hostileHostStatus=await new Promise((resolve,reject)=>{const req=request(f.origin+'/api/admin/catalog',{headers:{Host:'evil.example'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});
  assert.equal(hostileHostStatus,403);
  assert.equal((await fetch(f.origin+'/.git/config')).status,403);
  assert.equal(await readFile(f.dataPath,'utf8'),f.original);
});
test('editing base and added questions keeps IDs, other questions and day references intact',async t=>{
  const f=await fixture(t),baseline=JSON.parse(f.original);
  const {question:created}=await (await f.post('/api/admin/questions',question)).json();
  const {day}=await (await f.post('/api/admin/days',{title:'Linked day',date:'2026-12-12',questionIds:[created.id,...f.catalog.questions.slice(0,6).map(q=>q.id)]})).json();
  const revised={q:'Name an edited fish',a:[{t:'Salmon',al:['Atlantic salmon','Salmo salar'],k:'d'}]};
  assert.equal((await f.put(`/api/admin/questions/${created.id}`,revised)).status,200);
  let pack=JSON.parse(await readFile(f.dataPath,'utf8'));
  assert.equal(pack.questions.length,1);assert.deepEqual(pack.questions[0],{...revised,id:created.id});assert.deepEqual(pack.days,[day]);assert.deepEqual(pack.game,baseline.game);
  assert.deepEqual(gameForDay(pack,day.id).qs[0],revised);
  assert.equal((await f.put('/api/admin/questions/base-1',revised)).status,200);
  pack=JSON.parse(await readFile(f.dataPath,'utf8'));
  assert.deepEqual(pack.game.qs[0],revised);assert.deepEqual(pack.game.qs.slice(1),baseline.game.qs.slice(1));assert.deepEqual(pack.days,[day]);assert.equal(pack.questions[0].id,created.id);assert.deepEqual(gameForDay(pack,day.id).qs[1],revised);
});
test('failed or unauthorized edits leave the JSON unchanged',async t=>{
  const f=await fixture(t);
  assert.equal((await f.put('/api/admin/questions/base-1',question,{'X-Admin-Token':'invalid'})).status,403);
  assert.equal((await f.put('/api/admin/questions/base-1',question,{Origin:'https://example.com'})).status,403);
  assert.equal((await f.put('/api/admin/questions/missing',question)).status,404);
  assert.equal((await f.put('/api/admin/questions/base-1',{q:'No answers',a:[]})).status,400);
  assert.equal(await readFile(f.dataPath,'utf8'),f.original);
});
