import {isLocalHostname,localDate,latestDay} from './catalog.mjs';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountNavigation({catalog,onChoose,onPause,onResume,getActiveId}){
  const shell=document.createElement('div');shell.id='navigation';
  shell.innerHTML=`<button id="menu-button" type="button" class="SiteMenu-module__22gvxa__trigger" data-diving="false" aria-label="Open menu" aria-haspopup="dialog" aria-controls="site-menu" aria-expanded="false"><svg viewBox="0 0 20 20" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 3h16v3H2zm0 6h16v3H2zm0 6h16v3H2z"/></svg></button><dialog id="site-menu" class="SiteMenu-module__22gvxa__dialog" aria-labelledby="menu-title"><div class="SiteMenu-module__22gvxa__panel"><header class="SiteMenu-module__22gvxa__header"><div><p class="SiteMenu-module__22gvxa__eyebrow">PHILLIONKAR</p><h2 id="menu-title">Menu</h2></div><button class="SiteMenu-module__22gvxa__close" aria-label="Close menu" data-close>×</button></header><p class="fathom SiteMenu-module__22gvxa__rule"><span>Dive in</span></p><nav class="SiteMenu-module__22gvxa__nav" aria-label="Main navigation"><button id="archives-button"><span class="SiteMenu-module__22gvxa__icon SiteMenu-module__22gvxa__symbol" aria-hidden="true">⟲</span><span>Archives</span></button>${isLocalHostname(location.hostname)?'<a id="admin-link" href="./admin.html"><span class="SiteMenu-module__22gvxa__icon SiteMenu-module__22gvxa__symbol" aria-hidden="true">⚙</span><span>Admin</span></a>':''}</nav></div></dialog><dialog id="archives-dialog" class="SiteMenu-module__22gvxa__dialog" aria-labelledby="archives-title"><div class="SiteMenu-module__22gvxa__panel"><header class="SiteMenu-module__22gvxa__header"><div><p class="SiteMenu-module__22gvxa__eyebrow">PAST DIVES</p><h2 id="archives-title">Archives</h2></div><button class="SiteMenu-module__22gvxa__close" aria-label="Close archives" data-close>×</button></header><p class="local-note">Choose a day. Every dive can be replayed.</p><div id="archive-days"></div></div></dialog>`;
  document.body.appendChild(shell);
  const menu=shell.querySelector('#site-menu'),archives=shell.querySelector('#archives-dialog'),trigger=shell.querySelector('#menu-button');
  function open(dialog){onPause();for(const other of shell.querySelectorAll('dialog[open]'))other.close();dialog.showModal();trigger.setAttribute('aria-expanded',String(dialog===menu));}
  for(const dialog of shell.querySelectorAll('dialog')){
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.onclose=()=>{trigger.setAttribute('aria-expanded',String(menu.open));if(!shell.querySelector('dialog[open]'))onResume();};
    dialog.onclick=event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();}};
  }
  trigger.onclick=()=>open(menu);
  shell.querySelector('#archives-button').onclick=()=>{
    const latest=latestDay(catalog),active=getActiveId();
    shell.querySelector('#archive-days').innerHTML=catalog.days.filter(day=>day.date<=localDate()).reverse().map(day=>`<button class="archive-day" data-day="${esc(day.id)}" ${day.id===active?'aria-current="page"':''}><span>${esc(day.title)}</span><small>${esc(day.date)} · 7 questions${day.id===latest.id?' · latest':''}${day.id===active?' · selected':''}</small></button>`).join('');
    shell.querySelectorAll('[data-day]').forEach(button=>button.onclick=()=>{archives.close();onChoose(button.dataset.day);});open(archives);
  };
  return {setDiving(value){trigger.dataset.diving=String(value);}};
}
