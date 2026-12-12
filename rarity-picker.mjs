let activePicker=null;
let nextId=0;

// Native select popups can be dismissed by a wheel event that scrolls the page.
// Keep the select as the form value, with an inline, scrollable picker for the UI.
document.addEventListener('pointerdown',event=>{
  if(activePicker&&!activePicker.root.contains(event.target))activePicker.close();
});
document.addEventListener('focusin',event=>{
  if(activePicker&&!activePicker.root.contains(event.target))activePicker.close();
});

export function enhanceRaritySelect(select){
  const root=document.createElement('div');root.className='rarity-picker';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='rarity-trigger';trigger.id=`rarity-trigger-${++nextId}`;
  trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');
  const label=select.closest('label');
  trigger.setAttribute('aria-label',label?.firstChild?.textContent.trim()||'Rarity');
  if(label)label.htmlFor=trigger.id;
  const menu=document.createElement('div');menu.className='rarity-options';menu.id=`rarity-options-${nextId}`;menu.hidden=true;menu.setAttribute('role','listbox');menu.setAttribute('aria-label','Rarity options');
  trigger.setAttribute('aria-controls',menu.id);
  const options=[...select.options],buttons=[];let index=0,search='',lastKeyAt=0;
  function sync(){
    trigger.textContent=select.selectedOptions[0]?.textContent||'Choose rarity';
    buttons.forEach((button,i)=>button.setAttribute('aria-selected',String(options[i].value===select.value)));
  }
  function highlight(value,scroll=true){
    index=Math.max(0,Math.min(value,buttons.length-1));
    buttons.forEach((button,i)=>button.classList.toggle('is-active',i===index));
    trigger.setAttribute('aria-activedescendant',buttons[index].id);
    if(scroll){const button=buttons[index],top=button.offsetTop,bottom=top+button.offsetHeight;if(top<menu.scrollTop)menu.scrollTop=top;else if(bottom>menu.scrollTop+menu.clientHeight)menu.scrollTop=bottom-menu.clientHeight;}
  }
  const picker={root,close(){
    menu.hidden=true;root.classList.remove('is-open');trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');search='';if(activePicker===picker)activePicker=null;
  }};
  function open(){
    if(select.disabled)return;
    activePicker?.close();activePicker=picker;sync();
    const box=trigger.getBoundingClientRect(),below=innerHeight-box.bottom-12,above=box.top-12,up=below<220&&above>below;
    root.classList.toggle('opens-above',up);menu.style.maxHeight=`${Math.max(96,Math.min(220,up?above:below))}px`;
    root.classList.add('is-open');menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    highlight(Math.max(0,options.findIndex(option=>option.value===select.value)));
  }
  function commit(value){
    const changed=select.value!==options[value].value;select.value=options[value].value;sync();picker.close();trigger.focus({preventScroll:true});
    if(changed){select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}
  }
  options.forEach((option,i)=>{
    const button=document.createElement('button');button.type='button';button.className='rarity-option';button.id=`rarity-option-${nextId}-${i}`;button.tabIndex=-1;button.setAttribute('role','option');button.textContent=option.textContent;
    button.addEventListener('pointerdown',event=>event.preventDefault());
    button.addEventListener('pointermove',()=>highlight(i,false));button.onclick=()=>commit(i);
    buttons.push(button);menu.appendChild(button);
  });
  trigger.onclick=()=>menu.hidden?open():picker.close();
  trigger.onkeydown=event=>{
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();const wasOpen=!menu.hidden;if(!wasOpen)open();
      if(event.key==='Home')highlight(0);else if(event.key==='End')highlight(buttons.length-1);else if(wasOpen)highlight(index+(event.key==='ArrowDown'?1:-1));
    }else if(event.key==='Enter'||event.key===' '){event.preventDefault();if(menu.hidden)open();else commit(index);}
    else if(event.key==='Escape'&&!menu.hidden){event.preventDefault();picker.close();}
    else if(event.key==='Tab')picker.close();
    else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      event.preventDefault();const now=Date.now();search=now-lastKeyAt<700?search+event.key.toLowerCase():event.key.toLowerCase();lastKeyAt=now;if(menu.hidden)open();const match=options.findIndex(option=>option.textContent.toLowerCase().startsWith(search));if(match>=0)highlight(match);
    }
  };
  select.addEventListener('change',sync);select.hidden=true;select.after(root);root.append(trigger,menu);sync();
}
