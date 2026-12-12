import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCatalog,gameForDay,gameFingerprint,latestDay,validateQuestion,validateDay,isLocalHostname} from '../catalog.mjs';
const supplied=JSON.parse(readFileSync(new URL('../phillionkar.json',import.meta.url),'utf8'));
const pack={format:supplied.format,version:supplied.version,game:supplied.game};
test('the current JSON catalog is valid, including any appended content',()=>{assert.ok(readCatalog(supplied).days.length>=1);});
test('legacy JSON remains playable and retains its existing save fingerprint',()=>{
  const catalog=readCatalog(pack);
  assert.equal(catalog.days.length,1);assert.equal(catalog.questions.length,7);
  assert.deepEqual(gameForDay(pack,'original'),pack.game);
  assert.equal(gameFingerprint(gameForDay(pack,'original')),gameFingerprint(pack.game));
});
test('days can reuse base questions and appended questions without changing original content',()=>{
  const extended=structuredClone(pack),original=structuredClone(pack.game);
  extended.questions=[{id:'new-question',q:'Name a test fish',a:[{t:'Herring',al:['Hër ring'],k:'r'}]}];
  const questionIds=['new-question',...Array.from({length:6},(_,i)=>`base-${i+1}`)];
  extended.days=[{id:'second',title:'The next dive',date:'2026-12-12',questionIds},{id:'future',title:'Future dive',date:'2026-12-20',questionIds}];
  const catalog=readCatalog(extended);
  assert.equal(gameForDay(extended,'second').qs[0].a[0].t,'Herring');assert.deepEqual(extended.game,original);
  assert.equal(latestDay(catalog).id,'future');
  assert.equal(latestDay({...catalog,days:[...catalog.days].reverse()}).id,'future');
  assert.equal(latestDay(readCatalog(pack)).id,'original');
});
test('invalid or duplicate day selections and malformed questions are rejected',()=>{
  const catalog=readCatalog(pack),ids=catalog.questions.map(q=>q.id),day={date:'2026-12-12',title:'New day',questionIds:ids};
  assert.throws(()=>validateDay({...day,date:'2026-02-30'},catalog.questions,catalog.days));
  assert.throws(()=>validateDay({...day,date:catalog.days[0].date},catalog.questions,catalog.days));
  assert.throws(()=>validateDay({...day,questionIds:ids.map(()=>'base-1')},catalog.questions,catalog.days));
  assert.throws(()=>validateDay({...day,questionIds:['missing',...ids.slice(1)]},catalog.questions,catalog.days));
  assert.throws(()=>validateQuestion({q:'',a:[]}));assert.throws(()=>validateQuestion({q:'Prompt',a:[{t:'Fish',al:[],k:'unknown'}]}));
  assert.throws(()=>validateQuestion({q:'Prompt',a:[{t:'Fish',al:[],k:'r'},{t:'FISH!',al:[],k:'s'}]}));
  assert.equal(isLocalHostname('localhost'),true);assert.equal(isLocalHostname('127.0.0.1'),true);assert.equal(isLocalHostname('localhost.evil.example'),false);assert.equal(isLocalHostname('byzantonia.github.io'),false);
});
