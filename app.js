import {resultsMarkup} from './results-view.mjs';
import {TIER_ORDER,TIER_COLORS,normalize,validatePack,matchAnswer,scoreResults,shareText} from './game-core.mjs';
import {createDescentEngine,configureTiers,tierIds,preferences,tierBlurb,playSfx} from './vendor/engine-adapter.mjs';

const root=document.querySelector('#scene');
const SAVE='phillionkar-dive-v2', HISTORY='phillionkar-history-v2';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
let storageAvailable=true;
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{storageAvailable=false;}}
let game,fingerprint,engine,ui,state,clock,candidate,ready=false,feedbackReady=false;
let history=read(HISTORY,[]);
let settings=read('phillionkar-settings-v2',{untimed:false});
const today=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const score=(results=state.results)=>scoreResults(results,game);
const maxScore=()=>7*Math.max(...Object.values(game.tiers).map(t=>t.pts));
function persist(){write(SAVE,{fingerprint,state});if(state.phase!=='intro')write(`${SAVE}-${state.mode}`,{fingerprint,state});}
function dayNumber(){return Math.max(1,Math.floor((Date.parse(state.date)-Date.UTC(2026,11,10))/86400000)+1);}
function outcome(result){return{answerText:result.answer?.t||result.raw||'',tier:result.answer?tierIds[result.answer.k]:null,points:result.answer?game.tiers[result.answer.k].pts:0,sub:result.answer?tierBlurb(result.answer.k):result.reason==='skipped'?'you let this one swim away.':result.raw?'never made it onto the reef.':'the clock beat you to it.'};}
function setPhase(){root.dataset.phase=state.phase;document.querySelector('#menu-button').dataset.diving=String(!['intro','done'].includes(state.phase));}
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
  ui.innerHTML=`<button class="quick-settings" aria-label="Settings" id="quick-settings">⚙</button><button class="quick-packs" aria-label="Themed packs" id="quick-packs">▣</button><div class="ds-intro"><div class="ds-intro-inner"><details class="ds-howto"><summary>how to play</summary><ul><li>7 prompts. same for everyone.</li><li>${game.secs} seconds to name one thing.</li><li>rare answers score big. obvious ones float.</li><li>the pick that feels clever? the school thought of it too.</li><li>every point sinks you 10 metres. ${maxScore()} is the trench.</li><li>one daily dive. practice in unlimited.</li></ul></details><div class="intro-actions"><a class="party-promo" href="https://krillion.io/party" target="_blank" rel="noopener"><small>BETA · LIMITED TIME</small><img src="assets/krillion/puffer-0.png" alt=""><span>PUFFER PARTY</span><span class="party-link">krillion.io</span></a><button class="ds-begin-btn" id="start-button">▼ BEGIN DESCENT ▼</button></div><div class="ds-intro-meta"><span>${state.mode==='unlimited'?'UNLIMITED ∞':`DIVE #${dayNumber()}`}</span><div class="meta-links"><button id="intro-archive">ARCHIVE ⟲</button><button id="intro-packs">THEMED PACKS</button><button id="intro-unlimited">UNLIMITED ∞</button></div></div>${!storageAvailable?'<p class="local-note">Storage unavailable: keep this tab open to finish your dive.</p>':''}</div></div>`;
  ui.querySelector('#start-button').onclick=()=>begin(state.mode);
  ui.querySelector('#quick-settings').onclick=()=>openDialog('settings-dialog');
  ui.querySelector('#quick-packs').onclick=showPacks;
  ui.querySelector('#intro-packs').onclick=showPacks;
  ui.querySelector('#intro-archive').onclick=showArchive;
  ui.querySelector('#intro-unlimited').onclick=()=>begin('unlimited');
}
function begin(mode='daily'){
  if(mode==='daily'){
    const completed=history.find(entry=>entry.fingerprint===fingerprint&&entry.state.mode==='daily'&&entry.state.date===today());
    if(completed){state=structuredClone(completed.state);engine.finale();render();return;}
    const daily=read(`${SAVE}-daily`,null);
    if(daily?.fingerprint===fingerprint&&validSave(daily.state)&&daily.state.date===today()&&daily.state.phase!=='done'){
      state=structuredClone(daily.state);
      if(state.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;}
      playSfx('begin');
      restoreEngine();persist();render();return;
    }
  }
  candidate=null;state={phase:'preview',mode,date:today(),index:0,results:[],untimed:mode==='unlimited'&&!!settings.untimed,deadline:Date.now()+3000,draft:''};
  playSfx('begin');engine.intro();engine.descendToRound(0,game.qs[0].q,2400);persist();render();
}
function next(){
  if(!feedbackReady||state.phase!=='feedback')return;
  if(state.index===6){
    state.phase='done';
    history=history.filter(entry=>!(state.mode==='daily'&&entry.fingerprint===fingerprint&&entry.state.date===state.date&&entry.state.mode==='daily'));
    history.unshift({fingerprint,finishedAt:Date.now(),state:structuredClone(state)});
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
  ui.innerHTML=resultsMarkup(game,state,dayNumber(),score(),history);
  ui.querySelector('#result-home').onclick=surface;
  ui.querySelector('#replay-button').onclick=()=>begin('unlimited');
  ui.querySelector('#result-archive').onclick=showArchive;
  ui.querySelector('#result-packs').onclick=showPacks;
  ui.querySelector('#native-share').onclick=async()=>{try{await navigator.share({text:shareText(state.results,game,state.untimed,preferences.getPreferences().shareLink?location.href.split(/[?#]/)[0]:'',{mode:state.mode,number:dayNumber()}).trim()});}catch{}};
  ui.querySelector('#share-button').onclick=async()=>{
    const text=shareText(state.results,game,state.untimed,preferences.getPreferences().shareLink?location.href.split(/[?#]/)[0]:'',{mode:state.mode,number:dayNumber()}).trim();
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
function surface(){clearInterval(clock);state={phase:'intro',mode:'daily',date:today(),index:0,results:[],untimed:false};engine.intro();homeTitle();persist();render();}
function pause(){if(state&&['preview','answering'].includes(state.phase)&&!state.pausedAt){state.pausedAt=Date.now();persist();}}
function resume(){if(document.querySelector('dialog[open]'))return;if(state?.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;persist();tick();}if(state?.phase==='answering')ui.querySelector('#answer')?.focus();}
function openDialog(id){if(!ready)return;pause();document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());document.querySelector('#'+id).showModal();document.querySelector('#menu-button').setAttribute('aria-expanded',id==='site-menu'?'true':'false');}
function showInfo(title,body){document.querySelector('#info-title').textContent=title;document.querySelector('#info-content').innerHTML=`<div class="info-copy">${body}</div>`;openDialog('info-dialog');}
function showHelp(){showInfo('How to play',`<p>7 prompts. ${game.secs} seconds to name one thing. Rare answers score big; obvious ones float. Each point sinks you ten metres.</p><p>Try again after an unlisted answer. When a correction appears, press Enter or DIVE to confirm. At the buzzer, your typed answer is submitted automatically.</p>${TIER_ORDER.map(k=>`<div class="tier-help" style="color:${TIER_COLORS[k]}"><span><img src="assets/krillion/tiers/${tierIds[k]}.png" alt="">${esc(game.tiers[k].n)}</span><span>${game.tiers[k].pts}</span></div>`).join('')}<p class="local-note">Your JSON supplies all seven questions. Daily mode allows one completed dive each day on this browser. Unlimited replays the same pack. Puffer Party opens the original game at krillion.io.</p>`);}
function showArchive(){const runs=history.filter(entry=>entry.fingerprint===fingerprint);showInfo('Archive',runs.length?runs.map((entry,i)=>`<button class="saved-run" data-run="${i}"><strong>${esc(entry.state.date)}</strong> · ${entry.state.mode.toUpperCase()}${entry.state.untimed?' · UNTIMED':''}<br>${score(entry.state.results)} / ${maxScore()} points</button>`).join(''):'<p>No completed dives yet. Your results will appear here.</p>');document.querySelectorAll('[data-run]').forEach(button=>button.onclick=()=>{state=structuredClone(runs[Number(button.dataset.run)].state);closeDialogs();engine.restore(7,'',state.results.map(outcome));engine.finale();persist();render();});}
function showPacks(){showInfo('Themed packs',`<button class="pack-card" id="pack-play">${esc(game.title)}<small>7 prompts · ${game.qs.reduce((n,q)=>n+q.a.length,0)} accepted answers<br>Play your private question pack</small></button>`);document.querySelector('#pack-play').onclick=()=>{closeDialogs();begin('unlimited');};}
function showStats(){const runs=history.filter(entry=>entry.fingerprint===fingerprint&&!entry.state.untimed);const best=runs.length?Math.max(...runs.map(entry=>score(entry.state.results))):0;const average=runs.length?Math.round(runs.reduce((sum,entry)=>sum+score(entry.state.results),0)/runs.length):0;showInfo('My PhillionKar',`<div class="stats-grid"><div><strong>${runs.length}</strong><span>DIVES</span></div><div><strong>${best}</strong><span>BEST</span></div><div><strong>${average}</strong><span>AVERAGE</span></div></div><p>Saved on this browser. Untimed practice is excluded from these scores.</p>`);}
function closeDialogs(){document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());}
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{document.querySelector('#menu-button').setAttribute('aria-expanded','false');resume();};
  dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();}});
});
document.querySelector('#menu-button').onclick=()=>openDialog('site-menu');
document.querySelector('#settings-button').onclick=()=>openDialog('settings-dialog');
document.querySelector('#help-button').onclick=showHelp;
document.querySelector('#archive-button').onclick=showArchive;
document.querySelector('#packs-button').onclick=showPacks;
document.querySelector('#stats-button').onclick=showStats;
document.querySelector('#daily-button').onclick=()=>{closeDialogs();if(state.mode==='daily'&&state.phase!=='intro')render();else surface();};
document.querySelector('#unlimited-button').onclick=()=>{closeDialogs();begin('unlimited');};
document.querySelector('#sound-setting').onclick=()=>root.querySelector('.ds-mute')?.click();
for(const [selector,key,setter] of [['contrast-setting','colorblindMode','setColorblindMode'],['power-setting','lowPowerMode','setLowPowerMode'],['corrections-setting','answerCorrections','setAnswerCorrections'],['clear-setting','clearRejectedEntry','setClearRejectedEntry'],['link-setting','shareLink','setShareLink']]){
  const input=document.querySelector('#'+selector);input.checked=preferences.getPreferences()[key];input.onchange=()=>preferences[setter](input.checked);
}
document.querySelector('#untimed-setting').checked=!!settings.untimed;
document.querySelector('#untimed-setting').onchange=event=>{settings.untimed=event.target.checked;write('phillionkar-settings-v2',settings);};
document.documentElement.classList.toggle('colorblind',preferences.getPreferences().colorblindMode);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&state&&['preview','answering'].includes(state.phase))tick();});
document.addEventListener('keydown',event=>{if(event.key==='Enter'&&state?.phase==='feedback'&&feedbackReady&&!document.querySelector('dialog[open]')&&!event.target.closest('button,a,input,textarea,summary')){event.preventDefault();next();}});
function validSave(saved){
  if(!saved||!['intro','preview','answering','feedback','done'].includes(saved.phase)||!['daily','unlimited'].includes(saved.mode)||!Number.isInteger(saved.index)||saved.index<0||saved.index>6||!Array.isArray(saved.results)||typeof saved.untimed!=='boolean')return false;
  const count=saved.phase==='done'?7:saved.index+(saved.phase==='feedback'?1:0);
  if(saved.results.length!==count)return false;
  if((saved.phase==='preview'||saved.phase==='answering'&&!saved.untimed)&&!Number.isFinite(saved.deadline))return false;
  return saved.results.every((r,i)=>r&&(r.answer===null||game.qs[i].a.some(a=>a.t===r.answer?.t&&a.k===r.answer?.k)));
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
    game=validatePack(await response.json());configureTiers(game);
    let hash=2166136261;for(const char of JSON.stringify(game)){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}fingerprint=(hash>>>0).toString(16);
    const saved=read(SAVE,null);
    state=saved?.fingerprint===fingerprint&&validSave(saved.state)?saved.state:{phase:'intro',mode:'daily',date:today(),index:0,results:[],untimed:false};
    if(state.mode==='daily'&&state.date!==today()&&state.phase!=='done')state={phase:'intro',mode:'daily',date:today(),index:0,results:[],untimed:false};
    if(state.pausedAt){if(state.deadline)state.deadline+=Date.now()-state.pausedAt;delete state.pausedAt;}
    history=Array.isArray(history)?history.filter(entry=>entry.fingerprint===fingerprint&&validSave(entry.state)&&entry.state.phase==='done'):[];
    engine=createDescentEngine(root);homeTitle();
    ui=document.createElement('div');ui.className='game-ui';root.appendChild(ui);ready=true;
    restoreEngine();
    write('phillionkar-settings-v2',settings);render();
  }catch(error){root.innerHTML=`<div class="error-screen"><h1>NO SIGNAL</h1><p>${esc(error.message)}</p><p>Serve this folder with npm start or GitHub Pages.</p><button class="ds-next-btn" onclick="location.reload()">RETRY</button></div>`;console.error(error);}
}
boot();


