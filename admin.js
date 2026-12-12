import {isLocalHostname,localDate,validateQuestion,validateDay} from './catalog.mjs';
import {normalize} from './game-core.mjs';
import {enhanceRaritySelect} from './rarity-picker.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let catalog,editingQuestionId=null;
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
  document.querySelector('#saved-questions').innerHTML=catalog.questions.map(question=>`<div class="admin-question-item"><p>${esc(question.q)} <small>· ${question.a.length} answers</small>${question.a.some(answer=>answer.k==='k')?'':' <small class="admin-question-warning"><span aria-hidden="true">⚠</span> No One in a Krillion answer</small>'}</p><button type="button" class="btn-quiet edit-question" data-question-id="${esc(question.id)}" aria-label="Edit ${esc(question.q)}">Edit</button></div>`).join('');
  document.querySelectorAll('.edit-question').forEach(button=>button.onclick=()=>editQuestion(button.dataset.questionId));
  const container=document.querySelector('#day-questions'),old=[...container.querySelectorAll('select')].map(select=>select.value);
  container.innerHTML=Array.from({length:7},(_,i)=>`<label class="admin-field">Question ${i+1}<select name="question-${i+1}" required>${catalog.questions.map(q=>`<option value="${esc(q.id)}">${esc(q.q)}</option>`).join('')}</select></label>`).join('');
  container.querySelectorAll('select').forEach((select,i)=>select.value=catalog.questions.some(q=>q.id===old[i])?old[i]:catalog.questions[i].id);
}
function addAnswer({name='',tier='p',aliases=[],update=true}={}){
  const row=document.createElement('fieldset');row.className='admin-answer-row';
  row.innerHTML=`<legend>Accepted answer</legend><div class="admin-answer-fields"><label class="admin-field">Answer<input class="answer-name" maxlength="160" required></label><label class="admin-field">Rarity<select class="answer-tier">${Object.entries(catalog.tiers).map(([key,tier])=>`<option value="${key}">${esc(tier.n)} · ${tier.pts} points</option>`).join('')}</select></label><label class="admin-field">Aliases (comma separated)<input class="answer-aliases" placeholder="Nickname, alternative spelling"></label></div><button type="button" class="remove-answer">Remove answer</button>`;
  row.querySelector('.answer-name').value=name;row.querySelector('.answer-tier').value=tier;row.querySelector('.answer-aliases').value=aliases.join(', ');
  enhanceRaritySelect(row.querySelector('.answer-tier'));
  document.querySelector('#answer-rows').appendChild(row);
  row.querySelector('.remove-answer').onclick=()=>{if(document.querySelectorAll('.admin-answer-row').length>1)row.remove();updateRemoveButtons();};
  if(update)updateRemoveButtons();return row;
}
function updateRemoveButtons(){const rows=document.querySelectorAll('.admin-answer-row');rows.forEach(row=>row.querySelector('.remove-answer').disabled=rows.length===1);}
function resetQuestionEditor(){
  editingQuestionId=null;document.querySelector('#question-heading').textContent='Create a question';document.querySelector('#save-question').textContent='Save question';document.querySelector('#cancel-edit').hidden=true;document.querySelector('#edit-notice').hidden=true;
  document.querySelector('#question-prompt').value='';document.querySelector('#answer-rows').replaceChildren();addAnswer();document.querySelector('#bulk-answers').value='';document.querySelector('#bulk-status').textContent='';document.querySelector('#question-status').textContent='';
}
function editQuestion(id){
  const question=catalog.questions.find(question=>question.id===id);if(!question)return;
  editingQuestionId=id;document.querySelector('#question-heading').textContent='Edit question';document.querySelector('#save-question').textContent='Save changes';document.querySelector('#cancel-edit').hidden=false;document.querySelector('#edit-notice').hidden=false;
  document.querySelector('#question-prompt').value=question.q;document.querySelector('#answer-rows').replaceChildren();
  for(const answer of question.a)addAnswer({name:answer.t,tier:answer.k,aliases:answer.al,update:false});updateRemoveButtons();
  document.querySelector('#bulk-answers').value='';document.querySelector('#bulk-status').textContent='';document.querySelector('#question-status').textContent='';document.querySelector('#question-heading').scrollIntoView({block:'start'});document.querySelector('#question-prompt').focus({preventScroll:true});
}
document.querySelector('#cancel-edit').onclick=resetQuestionEditor;
async function save(path,body,method='POST'){
  const response=await fetch(`./api/admin/${path}`,{method,headers:{'Content-Type':'application/json','X-Admin-Token':catalog.token},body:JSON.stringify(body)});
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
  event.preventDefault();const message=document.querySelector('#question-status'),button=event.target.querySelector('[type=submit]');button.disabled=true;document.querySelector('#cancel-edit').disabled=true;document.querySelectorAll('.edit-question').forEach(button=>button.disabled=true);message.textContent='Saving…';
  try{
    const question=validateQuestion({q:document.querySelector('#question-prompt').value,a:[...document.querySelectorAll('.admin-answer-row')].map(row=>({t:row.querySelector('.answer-name').value,k:row.querySelector('.answer-tier').value,al:row.querySelector('.answer-aliases').value.split(',').map(alias=>alias.trim()).filter(Boolean)}))});
    const editing=editingQuestionId!==null;
    await save(editing?`questions/${encodeURIComponent(editingQuestionId)}`:'questions',question,editing?'PUT':'POST');await loadCatalog();resetQuestionEditor();message.textContent=`${editing?'Updated':'Saved'} “${question.q}” in phillionkar.json.${editing?' Existing day references are preserved.':' It is now available in the day builder.'}`;
  }catch(error){message.textContent=error.message;}finally{button.disabled=false;document.querySelector('#cancel-edit').disabled=false;document.querySelectorAll('.edit-question').forEach(button=>button.disabled=false);}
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
  try{await loadCatalog();document.querySelector('#bulk-rarity').innerHTML=Object.entries(catalog.tiers).map(([key,tier])=>`<option value="${key}">${esc(tier.n)} · ${tier.pts} points</option>`).join('');enhanceRaritySelect(document.querySelector('#bulk-rarity'));addAnswer();document.querySelector('#day-date').value=localDate();document.querySelector('#admin-content').hidden=false;status.textContent='Connected to phillionkar.json. Changes save to the local file.';}catch(error){status.textContent=error.message;}
}
boot();
