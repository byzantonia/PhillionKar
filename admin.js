import {isLocalHostname,localDate,validateQuestion,validateDay} from './catalog.mjs';
import {normalize} from './game-core.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let catalog;
const status=document.querySelector('#admin-status');
async function loadCatalog(){
  const response=await fetch('./api/admin/catalog',{cache:'no-store'});
  if(!response.ok)throw new Error('Start the local server with npm start, then open http://localhost:4173/admin.html.');
  catalog=await response.json();renderLibrary();
}
function renderLibrary(){
  document.querySelector('#library-count').textContent=`${catalog.questions.length} questions · ${catalog.days.length} days`;
  document.querySelector('#saved-days').innerHTML=[...catalog.days].reverse().map(day=>`<div class="admin-library-row"><span>${esc(day.title)}</span><span>${esc(day.date)}${day.date>localDate()?' · scheduled':''}</span><a href="./?day=${encodeURIComponent(day.id)}">${day.date>localDate()?'Available on this date':'Play day'}</a></div>`).join('');
  // Future days are listed for planning; they are not linked as playable dives.
  document.querySelectorAll('#saved-days a').forEach((link,i)=>{if([...catalog.days].reverse()[i].date>localDate())link.removeAttribute('href');});
  document.querySelector('#saved-questions').innerHTML=catalog.questions.map(question=>`<p>${esc(question.q)} <small>· ${question.a.length} answers</small></p>`).join('');
  const container=document.querySelector('#day-questions'),old=[...container.querySelectorAll('select')].map(select=>select.value);
  container.innerHTML=Array.from({length:7},(_,i)=>`<label class="admin-field">Question ${i+1}<select name="question-${i+1}" required>${catalog.questions.map(q=>`<option value="${esc(q.id)}">${esc(q.q)}</option>`).join('')}</select></label>`).join('');
  container.querySelectorAll('select').forEach((select,i)=>select.value=catalog.questions.some(q=>q.id===old[i])?old[i]:catalog.questions[i].id);
}
function addAnswer({name='',tier='p',update=true}={}){
  const row=document.createElement('fieldset');row.className='admin-answer-row';
  row.innerHTML=`<legend>Accepted answer</legend><div class="admin-answer-fields"><label class="admin-field">Answer<input class="answer-name" maxlength="160" required></label><label class="admin-field">Rarity<select class="answer-tier">${Object.entries(catalog.tiers).map(([key,tier])=>`<option value="${key}">${esc(tier.n)} · ${tier.pts} points</option>`).join('')}</select></label><label class="admin-field">Aliases (comma separated)<input class="answer-aliases" placeholder="Nickname, alternative spelling"></label></div><button type="button" class="remove-answer">Remove answer</button>`;
  row.querySelector('.answer-name').value=name;row.querySelector('.answer-tier').value=tier;
  document.querySelector('#answer-rows').appendChild(row);
  row.querySelector('.remove-answer').onclick=()=>{if(document.querySelectorAll('.admin-answer-row').length>1)row.remove();updateRemoveButtons();};
  if(update)updateRemoveButtons();return row;
}
function updateRemoveButtons(){const rows=document.querySelectorAll('.admin-answer-row');rows.forEach(row=>row.querySelector('.remove-answer').disabled=rows.length===1);}
async function save(path,body){
  const response=await fetch(`./api/admin/${path}`,{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':catalog.token},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'The save failed. Your form has been kept.');return result;
}
document.querySelector('#add-answer').onclick=()=>addAnswer().querySelector('input').focus();
document.querySelector('#import-answers').onclick=()=>{
  const input=document.querySelector('#bulk-answers'),message=document.querySelector('#bulk-status');
  const names=input.value.split(/\r\n?|\n/).map(name=>name.trim()).filter(Boolean);
  if(!names.length){message.textContent='Paste at least one answer, one per line.';return;}
  if(names.some(name=>name.length>160||!normalize(name))){message.textContent='Each answer must contain letters or numbers and be at most 160 characters. Your list has been kept.';return;}
  const rows=[...document.querySelectorAll('.admin-answer-row')],seen=new Set(rows.map(row=>normalize(row.querySelector('.answer-name').value)).filter(Boolean));
  const added=[];let skipped=0;
  for(const name of names){const key=normalize(name);if(seen.has(key)){skipped++;continue;}seen.add(key);added.push(name);}
  const placeholders=rows.filter(row=>!row.querySelector('.answer-name').value.trim()&&!row.querySelector('.answer-aliases').value.trim());
  if(rows.length-placeholders.length+added.length>2000){message.textContent='A question can have at most 2,000 answers. Your list has been kept.';return;}
  if(added.length){placeholders.forEach(row=>row.remove());const tier=document.querySelector('#bulk-rarity').value;for(const name of added)addAnswer({name,tier,update:false});updateRemoveButtons();}
  input.value='';message.textContent=`Added ${added.length} answer${added.length===1?'':'s'}.${skipped?` Skipped ${skipped} duplicate${skipped===1?'':'s'}.`:''}`;
};
document.querySelector('#question-form').onsubmit=async event=>{
  event.preventDefault();const message=document.querySelector('#question-status'),button=event.target.querySelector('[type=submit]');button.disabled=true;message.textContent='Saving…';
  try{
    const question=validateQuestion({q:document.querySelector('#question-prompt').value,a:[...document.querySelectorAll('.admin-answer-row')].map(row=>({t:row.querySelector('.answer-name').value,k:row.querySelector('.answer-tier').value,al:row.querySelector('.answer-aliases').value.split(',').map(alias=>alias.trim()).filter(Boolean)}))});
    await save('questions',question);await loadCatalog();document.querySelector('#question-prompt').value='';document.querySelector('#answer-rows').replaceChildren();addAnswer();document.querySelector('#bulk-answers').value='';document.querySelector('#bulk-status').textContent='';message.textContent=`Saved “${question.q}” to phillionkar.json. It is now available in the day builder.`;
  }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
};
document.querySelector('#day-form').onsubmit=async event=>{
  event.preventDefault();const message=document.querySelector('#day-status'),button=event.target.querySelector('[type=submit]');button.disabled=true;message.textContent='Saving…';
  try{
    const day=validateDay({title:document.querySelector('#day-title').value,date:document.querySelector('#day-date').value,questionIds:[...document.querySelectorAll('#day-questions select')].map(select=>select.value)},catalog.questions,catalog.days);
    await save('days',day);await loadCatalog();message.textContent=`Saved “${day.title}” for ${day.date} to phillionkar.json. Push the JSON to publish this day.`;
  }catch(error){message.textContent=error.message;}finally{button.disabled=false;}
};
async function boot(){
  if(!isLocalHostname(location.hostname)){status.textContent='Admin is available only on localhost. Open the game locally with npm start.';return;}
  try{await loadCatalog();document.querySelector('#bulk-rarity').innerHTML=Object.entries(catalog.tiers).map(([key,tier])=>`<option value="${key}">${esc(tier.n)} · ${tier.pts} points</option>`).join('');addAnswer();document.querySelector('#day-date').value=localDate();document.querySelector('#admin-content').hidden=false;status.textContent='Connected to phillionkar.json. Saves append to the local file.';}catch(error){status.textContent=error.message;}
}
boot();
