import {resultsMarkup} from './results-view.mjs';
import {TIER_COLORS,normalize,matchAnswer,scoreResults,shareText} from './game-core.mjs';
import {readCatalog,gameForDay,latestDay,gameFingerprint,ORIGINAL_DAY} from './catalog.mjs';
import {mountNavigation} from './navigation.mjs';
import {createDescentEngine,configureTiers,tierIds,preferences,tierBlurb,playSfx} from './vendor/engine-adapter.mjs';

const root=document.querySelector('#scene');
const SAVE='phillionkar-dive-v2', HISTORY='phillionkar-history-v2';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
let storageAvailable=true;
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{storageAvailable=false;}}
let pack,catalog,activeDay,navigation,game,fingerprint,engine,ui,state,clock,candidate,feedbackReady=false;
let history=read(HISTORY,[]);
const today=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const score=(results=state.results)=>scoreResults(results,game);
const maxScore=()=>7*Math.max(...Object.values(game.tiers).map(t=>t.pts));
function persist(){const saved={fingerprint,dayId:activeDay.id,state};write(SAVE,saved);write(`${SAVE}:${activeDay.id}`,saved);}
function dayNumber(){return catalog.days.findIndex(day=>day.id===activeDay.id)+1;}
function outcome(result){return{answerText:result.answer?.t||result.raw||'',tier:result.answer?tierIds[result.answer.k]:null,points:result.answer?game.tiers[result.answer.k].pts:0,sub:result.answer?tierBlurb(result.answer.k):result.reason==='skipped'?'you let this one swim away.':result.raw?'never made it onto the reef.':'the clock beat you to it.'};}
function setPhase(){root.dataset.phase=state.phase;navigation?.setDiving(!['intro','done'].includes(state.phase));}
function homeTitle(){
  const title=root.querySelector('.ds-title');
  title.replaceChildren(...Array.from(game.title.toUpperCase()).map((char,i)=>{const span=document.createElement('span');span.textContent=char;span.style.animationDelay=`${i*.18}s`;return span;}));
}
function render(){
  clearInterval(clock);setPhase();
  if(state.phase==='intro')return renderIntro();
  if(state.phase==='done')return renderResults();
  if(state.phase==='feedback')return renderFeedback();
  if(state.phase==='preview'){
    ui.innerHTML='<div class="ds-preview-pill ds-px">descending · the clock starts in <b id="preview-count">3</b></div>';
  }else{
    ui.innerHTML=`<div id="answer-message" class="ds-reject" aria-live="polite"></div><div id="correction" class="ds-correction" aria-live="polite"></div><form id="answer-form" class="ds-dock"><div class="ds-dock-inner"><div class="ds-sonar-wrap"><div class="ds-sonar-scope"><div class="ds-sweep"></div></div><div class="ds-time-digits" id="timer-value"></div></div><div class="ds-input-col"><input id="answer" class="ds-input" value="${esc(state.draft||'')}" placeholder="type one answer…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="256" aria-label="Your answer"><div class="ds-fuse"><div class="ds-fuse-fill" id="timer-bar"></div></div></div><button id="dive-button" type="submit" class="ds-dive-btn" ${state.draft?.trim()?'':'disabled'}>DIVE</button></div></form>`;
    const input=ui.querySelector('#answer');
    input.oninput=()=>{
      state.draft=input.value;candidate=null;
      ui.querySelector('#correction').innerHTML='';ui.querySelector('#answer-message').textContent='';
      ui.querySelector('#dive-button').disabled=!input.value.trim();persist();
      const box=input.getBoundingClientRect();engine.typeFx(box.left+14+Math.min(11*input.value.length,box.width-28),box.top);
    };
    ui.querySelector('#answer-form').onsubmit=event=>{event.preventDefault();submit();};
    input.focus({preventScroll:true});
  }
  const phase=state.phase;tick();if(state.phase===phase)clock=setInterval(tick,100);
}
function renderIntro(){
  ui.innerHTML=`<div class="ds-intro"><div class="ds-intro-inner"><details class="ds-howto"><summary>how to play</summary><ul><li>7 prompts. same for everyone.</li><li>${game.secs} seconds to name one thing.</li><li>rare answers score big. obvious ones float.</li><li>the pick that feels clever? the school thought of it too.</li><li>every point sinks you 10 metres. ${maxScore()} is the trench.</li><li>replay as often as you like.</li></ul></details><div class="intro-actions"><button class="ds-begin-btn" id="start-button">▼ BEGIN DESCENT ▼</button></div><div class="ds-intro-meta"><span>${esc(activeDay.title)} · ${esc(activeDay.date)}</span><span>REPLAY ANYTIME</span></div>${!storageAvailable?'<p class="local-note">Storage unavailable: keep this tab open to finish your dive.</p>':''}</div></div>`;
  ui.querySelector('#start-button').onclick=begin;
}
function begin(){
  candidate=null;state={phase:'preview',mode:'unlimited',date:activeDay.date,index:0,results:[],untimed:false,deadline:Date.now()+3000,draft:''};
  playSfx('begin');engine.intro();engine.descendToRound(0,game.qs[0].q,2400);persist();render();
}
function next(){
  if(!feedbackReady||state.phase!=='feedback')return;
  if(state.index===6){
    state.phase='done';
    history.unshift({fingerprint,dayId:activeDay.id,finishedAt:Date.now(),state:structuredClone(state)});
    history=history.slice(0,100);write(HISTORY,history);persist();engine.finale();render();return;
  }
  playSfx('descend');
  state.index++;state.phase='preview';state.deadline=Date.now()+3000;state.draft='';candidate=null;
  engine.descendToRound(state.index,game.qs[state.index].q,2400);persist();render();
}
function tick(){
  if(state.pausedAt)return;
  if(state.phase==='preview'){
    const left=state.deadline-Date.now();
    if(left<=0){state.phase='answering';state.deadline=state.untimed?null:state.deadline+game.secs*1000;persist();render();return;}
    ui.querySelector('#preview-count').textContent=Math.ceil(left/1000);
  }else if(state.phase==='answering'){
    const left=state.untimed?game.secs*1000:Math.max(0,state.deadline-Date.now());
    if(left<=0){const input=ui.querySelector('#answer');const match=input?.value.trim()?matchAnswer(game.qs[state.index],input.value):{type:'miss'};finish(match.type==='exact'?match.answer:null,match.type==='exact'?'accepted':'timeout',input?.value||'');return;}
    const hot=!state.untimed&&left<=3050;
    ui.querySelector('#timer-value').textContent=state.untimed?'∞':Math.ceil(left/1000);
    ui.querySelector('#timer-value').classList.toggle('hot',hot);
    ui.querySelector('.ds-dock').classList.toggle('hot',hot);
    ui.querySelector('#timer-bar').style.transform=`scaleX(${left/(game.secs*1000)})`;
    engine.setUrgency(state.untimed?0:1-left/(game.secs*1000));
  }
}
function submit(){
  if(state.phase!=='answering'||state.pausedAt)return;
  if(!state.untimed&&Date.now()>=state.deadline){tick();return;}
  const input=ui.querySelector('#answer'),raw=input.value.trim();if(!raw)return;
  engine.submitFx(input.getBoundingClientRect());
  if(candidate)return finish(candidate,'corrected',raw);
  const match=matchAnswer(game.qs[state.index],raw);
  if(match.type==='exact')return finish(match.answer,'accepted',raw);
  if(match.type==='suggestion'){
    if(!preferences.shouldPreviewAnswerCorrections())return finish(match.answer,'corrected',raw);
    candidate=match.answer;input.value=match.answer.t;state.draft=input.value;persist();
    ui.querySelector('#correction').innerHTML=`<div class="ds-preview-pill ds-correction-panel ds-px">${esc(raw)} <span class="ds-correction-arrow">→</span> <b>${esc(match.answer.t)}</b><span class="ds-correction-hint">press enter or DIVE to confirm</span></div>`;return;
  }
  const message=ui.querySelector('#answer-message');message.textContent=`“${raw}”: no echo. try again`;message.classList.remove('ds-reject-shake');void message.offsetWidth;message.classList.add('ds-reject-shake');engine.rejectFx();
  if(preferences.shouldClearRejectedEntry()){input.value='';state.draft='';ui.querySelector('#dive-button').disabled=true;persist();}input.focus();
}
function finish(answer,reason,raw=''){
  if(state.phase!=='answering')return;
  clearInterval(clock);state.results.push({answer:answer?{t:answer.t,k:answer.k}:null,reason,raw});state.phase='feedback';state.deadline=null;state.draft='';candidate=null;feedbackReady=false;persist();render();
  engine.plunge({...outcome(state.results.at(-1)),newScore:score()},()=>{feedbackReady=true;if(state.phase==='feedback')renderFeedback();});
}
function renderFeedback(){
  setPhase();ui.innerHTML=feedbackReady?`<div class="ds-next-wrap"><button class="ds-next-btn" id="next-button">${state.index===6?'SURFACE ↑':'DESCEND ▼'}</button></div>`:'';
  ui.querySelector('#next-button')?.addEventListener('click',next);
}
function renderResults(){
  ui.innerHTML=resultsMarkup(game,state,dayNumber(),score(),history.filter(entry=>entry.fingerprint===fingerprint));
  ui.querySelector('#result-home').onclick=surface;
  ui.querySelector('#replay-button').onclick=begin;
  ui.querySelector('#native-share').onclick=async()=>{try{await navigator.share({text:shareText(state.results,game,state.untimed,preferences.getPreferences().shareLink?location.href.split('#')[0]:'',{mode:state.mode,number:dayNumber()}).trim()});}catch{}};
  ui.querySelector('#share-button').onclick=async()=>{
    const text=shareText(state.results,game,state.untimed,preferences.getPreferences().shareLink?location.href.split('#')[0]:'',{mode:state.mode,number:dayNumber()}).trim();
    try{await navigator.clipboard.writeText(text);ui.querySelector('#share-status').textContent='copied. send it to the school.';}
    catch{const box=ui.querySelector('#manual-share');box.hidden=false;box.value=text;box.focus();box.select();ui.querySelector('#share-status').textContent='copy your results below.';}
  };
  ui.querySelectorAll('details').forEach(details=>{
    const q=game.qs[Number(details.dataset.question)],search=details.querySelector('input'),list=details.querySelector('.answer-list');
    let tier='all';
    const update=()=>{const term=normalize(search.value);const answers=q.a.filter(a=>(tier==='all'||a.k===tier)&&[a.t,...a.al].some(name=>normalize(name).includes(term))).sort((a,b)=>game.tiers[b.k].pts-game.tiers[a.k].pts||a.t.localeCompare(b.t));list.innerHTML=answers.map(a=>`<div class="answer-entry"><span>${esc(a.t)}</span><small style="color:${TIER_COLORS[a.k]}">${esc(game.tiers[a.k].n)} · ${game.tiers[a.k].pts}</small></div>`).join('')||'<p class="local-note">No matches.</p>';};
    details.ontoggle=()=>{if(details.open)update();};search.oninput=update;
    details.querySelectorAll('[data-tier]').forEach(button=>button.onclick=()=>{tier=button.dataset.tier;details.querySelectorAll('[data-tier]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));update();});
  });
}
function surface(){clearInterval(clock);state={phase:'intro',mode:'unlimited',date:activeDay.date,index:0,results:[],untimed:false};engine.intro();homeTitle();persist();render();}
function pause(){if(state&&['preview','answering'].includes(state.phase)&&!state.pausedAt){state.pausedAt=Date.now();persist();}}
function resume(){if(state?.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;persist();tick();}if(state?.phase==='answering')ui.querySelector('#answer')?.focus({preventScroll:true});}
function chooseDay(id){
  clearInterval(clock);persist();activeDay=catalog.days.find(day=>day.id===id);game=gameForDay(pack,id);configureTiers(game);fingerprint=gameFingerprint(game);candidate=null;
  const saved=read(`${SAVE}:${id}`,null);
  state=saved?.fingerprint===fingerprint&&validSave(saved.state)?saved.state:{phase:'intro',mode:'unlimited',date:activeDay.date,index:0,results:[],untimed:false};
  if(state.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;}
  const url=new URL(location.href);url.searchParams.set('day',id);window.history.replaceState(null,'',url);
  engine.intro();restoreEngine();homeTitle();persist();render();
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state&&['preview','answering'].includes(state.phase))tick();});
document.addEventListener('keydown',event=>{if(event.key==='Enter'&&state?.phase==='feedback'&&feedbackReady&&!document.querySelector('dialog[open]')&&!event.target.closest('button,a,input,textarea,summary')){event.preventDefault();next();}});
function validSave(saved,forGame=game){
  if(!saved||!['intro','preview','answering','feedback','done'].includes(saved.phase)||!['daily','unlimited'].includes(saved.mode)||!Number.isInteger(saved.index)||saved.index<0||saved.index>6||!Array.isArray(saved.results)||typeof saved.untimed!=='boolean')return false;
  const count=saved.phase==='done'?7:saved.index+(saved.phase==='feedback'?1:0);
  if(saved.results.length!==count)return false;
  if((saved.phase==='preview'||saved.phase==='answering'&&!saved.untimed)&&!Number.isFinite(saved.deadline))return false;
  return saved.results.every((r,i)=>r&&(r.answer===null||forGame.qs[i].a.some(a=>a.t===r.answer?.t&&a.k===r.answer?.k)));
}
function restoreEngine(){
  feedbackReady=false;
  if(state.phase==='intro')engine.intro();
  else if(state.phase==='done'){engine.restore(7,'',state.results.map(outcome));engine.finale();}
  else if(state.phase==='feedback'){
    engine.restore(state.index,game.qs[state.index].q,state.results.slice(0,-1).map(outcome));
    engine.showLanded({...outcome(state.results.at(-1)),newScore:score()},()=>{feedbackReady=true;if(state.phase==='feedback')renderFeedback();});
  }else engine.restore(state.index,game.qs[state.index].q,state.results.map(outcome));
}
async function boot(){
  try{
    const response=await fetch('./phillionkar.json');if(!response.ok)throw new Error('Could not load phillionkar.json.');
    pack=await response.json();catalog=readCatalog(pack);
    const requested=new URLSearchParams(location.search).get('day');
    activeDay=catalog.days.find(day=>day.id===requested&&day.date<=today())??latestDay(catalog);
    game=gameForDay(pack,activeDay.id);configureTiers(game);fingerprint=gameFingerprint(game);
    const saved=read(`${SAVE}:${activeDay.id}`,null)??read(SAVE,null);
    state=saved?.fingerprint===fingerprint&&(saved.dayId??ORIGINAL_DAY)===activeDay.id&&validSave(saved.state)?saved.state:{phase:'intro',mode:'unlimited',date:activeDay.date,index:0,results:[],untimed:false};
    if(state.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;}
    history=Array.isArray(history)?history.filter(entry=>{try{const entryGame=gameForDay(pack,entry.dayId??ORIGINAL_DAY);return entry.fingerprint===gameFingerprint(entryGame)&&validSave(entry.state,entryGame)&&entry.state.phase==='done';}catch{return false;}}):[];
    engine=createDescentEngine(root,{tagline:"THE GOONKARIA DIVE",subline:`7 prompts · ${game.secs} seconds each · rarer answers sink deeper`});homeTitle();
    ui=document.createElement('div');ui.className='game-ui';root.appendChild(ui);
    navigation=mountNavigation({catalog,getActiveId:()=>activeDay.id,onChoose:chooseDay,onPause:pause,onResume:resume});
    restoreEngine();
    render();
  }catch(error){root.innerHTML=`<div class="error-screen"><h1>NO SIGNAL</h1><p>${esc(error.message)}</p><p>Serve this folder with npm start or GitHub Pages.</p><button class="ds-next-btn" onclick="location.reload()">RETRY</button></div>`;console.error(error);}
}
boot();


