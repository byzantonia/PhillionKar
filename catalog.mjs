import {normalize, TIER_ORDER, validatePack} from './game-core.mjs';

export const ORIGINAL_DAY='original';
export const isLocalHostname=host=>['localhost','127.0.0.1','[::1]','::1'].includes(host);
export function localDate(){return new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function validateQuestion(question){
  if(typeof question?.q!=='string'||!question.q.trim()||question.q.length>500)throw new Error('Enter a question of 1–500 characters.');
  if(!Array.isArray(question.a)||!question.a.length||question.a.length>2000)throw new Error('Add between 1 and 2,000 accepted answers.');
  const names=new Set();
  for(const answer of question.a){
    if(typeof answer.t!=='string'||!normalize(answer.t)||answer.t.length>160||!TIER_ORDER.includes(answer.k)||!Array.isArray(answer.al)||answer.al.some(alias=>typeof alias!=='string'||!normalize(alias)||alias.length>160))throw new Error('Each answer needs a name, a valid rarity tier, and valid aliases.');
    const key=normalize(answer.t);if(names.has(key))throw new Error(`Duplicate answer: ${answer.t}`);names.add(key);
  }
  return {q:question.q.trim(),a:question.a.map(answer=>({t:answer.t.trim(),k:answer.k,al:answer.al.map(alias=>alias.trim())}))};
}
function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function validateDay(day,questions,days){
  if(!validDate(day?.date))throw new Error('Choose a valid day date.');
  if(days.some(existing=>existing.date===day.date))throw new Error('A day already exists for this date.');
  if(typeof day.title!=='string'||!day.title.trim()||day.title.length>120)throw new Error('Enter a day title of 1–120 characters.');
  if(!Array.isArray(day.questionIds)||day.questionIds.length!==7||new Set(day.questionIds).size!==7)throw new Error('Select seven different questions for the day.');
  if(day.questionIds.some(id=>!questions.some(question=>question.id===id)))throw new Error('A selected question no longer exists. Reload the editor.');
  return {date:day.date,title:day.title.trim(),questionIds:[...day.questionIds]};
}
export function readCatalog(pack){
  validatePack(pack);
  const base=pack.game.qs.map((question,i)=>({...question,id:`base-${i+1}`}));
  if(pack.questions!==undefined&&!Array.isArray(pack.questions))throw new Error('The question library must be an array.');
  if(pack.days!==undefined&&!Array.isArray(pack.days))throw new Error('The day archive must be an array.');
  const questions=[...base];
  for(const question of pack.questions??[]){
    if(typeof question.id!=='string'||!question.id||questions.some(q=>q.id===question.id))throw new Error('Question IDs must be unique.');
    questions.push({...validateQuestion(question),id:question.id});
  }
  const days=[{id:ORIGINAL_DAY,date:pack.game.date??'2026-12-10',title:pack.game.title,questionIds:base.map(q=>q.id)}];
  for(const day of pack.days??[]){
    if(typeof day.id!=='string'||!day.id||days.some(d=>d.id===day.id))throw new Error('Day IDs must be unique.');
    days.push({...validateDay(day,questions,days),id:day.id});
  }
  return {questions,days:days.sort((a,b)=>a.date.localeCompare(b.date))};
}
export function gameForDay(pack,dayId){
  const catalog=readCatalog(pack),day=catalog.days.find(d=>d.id===dayId);
  if(!day)throw new Error('This day could not be found.');
  return {...pack.game,qs:day.questionIds.map(id=>{const {id:ignored,...question}=catalog.questions.find(q=>q.id===id);return question;})};
}
export function latestDay(catalog){return catalog.days.reduce((latest,day)=>!latest||day.date>latest.date?day:latest,undefined);}
export function gameFingerprint(game){let hash=2166136261;for(const char of JSON.stringify(game)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);}
