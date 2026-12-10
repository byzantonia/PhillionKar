import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TIER_ORDER, normalize, validatePack, matchAnswer, scoreResults, shareText} from '../game-core.mjs';

const pack=JSON.parse(readFileSync(new URL('../phillionkar.json',import.meta.url),'utf8'));
const game=validatePack(pack);

test('the supplied pack has all seven questions and 556 valid answers',()=>{
  assert.equal(game.qs.length,7);
  assert.equal(game.qs.reduce((sum,q)=>sum+q.a.length,0),556);
  assert.equal(game.secs,25);
  assert.deepEqual(TIER_ORDER.map(k=>game.tiers[k].pts),[10,15,30,60,85,100]);
  assert.throws(()=>validatePack({game:{...game,qs:[]}}));
});

test('every canonical answer and alias is accepted in its question',()=>{
  for (const q of game.qs) for (const a of q.a) for (const name of [a.t,...a.al]) {
    const match=matchAnswer(q,name);
    assert.equal(match.type,'exact',`${q.q}: ${name}`);
    // Shared aliases resolve to the first matching entry, consistently with pack order.
    const expected=q.a.find(entry=>[entry.t,...entry.al].some(alias=>normalize(alias)===normalize(name)));
    assert.equal(match.answer.t,expected.t);
  }
});

test('case, accents and punctuation do not reject valid answers',()=>{
  assert.equal(normalize('  BIFRÖST! '),'bifrost');
  assert.equal(matchAnswer(game.qs[0],'LE-CHEESEY!').answer.t,'Cheesey');
  assert.equal(matchAnswer(game.qs[3],"ISH’S STATE").type,'exact');
});

test('typos suggest an answer, while short, distant and ambiguous guesses do not',()=>{
  const q={a:[{t:'Minecraft',al:[],k:'p'},{t:'Mindcraft',al:[],k:'r'}]};
  assert.equal(matchAnswer(q,'minecraf').type,'suggestion');
  assert.equal(matchAnswer(q,'minecraf').answer.t,'Minecraft');
  assert.equal(matchAnswer(q,'min').type,'miss');
  assert.equal(matchAnswer(q,'banana').type,'miss');
  assert.equal(matchAnswer({a:[{t:'bats',al:[],k:'r'},{t:'cats',al:[],k:'p'}]},'hats').type,'miss');
  assert.equal(matchAnswer(q,'  !!! ').type,'miss');
});

test('mixed results use the pack tiers, and skips/timeouts contribute zero',()=>{
  const results=TIER_ORDER.map(k=>({answer:{t:k,k}}));
  results.push({answer:null,reason:'timeout'});
  assert.equal(scoreResults(results,game),300);
  assert.equal(scoreResults(Array.from({length:7},()=>({answer:{t:'gem',k:'k'}})),game),700);
  assert.equal(scoreResults([{answer:null,reason:'skipped'}],game),0);
});

test('Discord sharing is spoiler-free and distinguishes untimed mode',()=>{
  const results=[{answer:{t:'Secret answer',k:'k'}},...Array.from({length:6},()=>({answer:null}))];
  const text=shareText(results,game,true,'https://example.com/PhillionKar/');
  assert.match(text,/PhillionKar 🦐\n100 · untimed/);
  assert.match(text,/🌟⬛⬛⬛⬛⬛⬛/);
  assert.match(text,/https:\/\/example.com\/PhillionKar\//);
  assert.ok(!text.includes('Secret answer'));
  assert.ok(!shareText(results,game,false,'url').includes('untimed'));
  assert.match(shareText(results,game,false,'',{mode:'unlimited',number:2}),/^PhillionKar ∞ #2 🦐\n100\n\n🌟/);
});
