'use strict';
const HuntUI=(()=>{
 const t=I18n.text;
 const monsters=new Map([
  ["Альгуль", "Alghoul"],
  ["Главоглаз", "Gazer"],
  ["Земляной элементаль", "Earth Elemental"],
  ["Огненный элементаль", "Fire Elemental"],
  ["Ледяной элементаль", "Ice Elemental"],
  ["Игоша", "Botchling"],
  ["Голем", "Golem"],
  ["Волколак", "Werewolf"],
  ["Полуденница", "Noonwraith"],
  ["Полуночница", "Nightwraith"],
  ["Тролль", "Troll"],
  ["Хим", "Hym"],
  ["Катакан", "Katakan"],
  ["Брукса", "Bruxa"],
  ["Леший", "Leshen"],
  ["Вилохвост", "Forktail"],
  ["Грифон", "Griffin"]
 ]);
 // A replayed operation receipt may still contain the old monster name.
 const canonicalMonsterName=name=>name==='Ифрит'?'Игоша':name;
 const monsterName=name=>{
  const canonical=canonicalMonsterName(name);
  return t(canonical,monsters.get(canonical)??canonical);
 };
 const monsterArt=info=>info.art??huntPortraits?.[canonicalMonsterName(info.name)];
 const slots=()=>state?.deck??Array(6).fill(null);
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let renderKey='', animating=false, pickerSlot=null, rewardPlaying=false;
 const rewards=[];
 function button(text, run, disabled=false){
  const b=node('button',text);b.type='button';b.disabled=disabled;b.onclick=run;return b;
 }
 function icon(id, cls){
  const svg=document.createElementNS(svgNS,'svg'), use=document.createElementNS(svgNS,'use');
  svg.setAttribute('class',cls);svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  svg.setAttribute('viewBox','0 0 24 24');use.setAttribute('href',`#${id}`);svg.append(use);return svg;
 }
 function forward(text, hash){
  const link=node('a',undefined,'hunt-link hunt-forward');link.href=hash;
  link.append(node('span',text),icon('nav-arrow','deck-arrow'));return link;
 }
 function strength(info, preview){
  const labels=[t('Раненый','Wounded'),t('Обычный','Normal'),t('Матёрый','Seasoned'),t('Ветеран','Veteran')];
  const count=info.stars??info.tier??1;
  const row=node('div',undefined,'hunt-strength');row.append(node('b',labels[count]));
  if(count){
   const stars=node('span',undefined,'hunt-stars');stars.setAttribute('aria-hidden','true');
   for(let i=0;i<count;i++)stars.append(icon('hunt-star','hunt-star'));
   row.append(stars);
  }
  const [hp,atk]=legacyHuntStats?.[info.tier]??[];
  if(preview)row.append(node('span',t(`Здоровье ${info.maxHp??hp} · Атака ${info.atk??atk}`,`Health ${info.maxHp??hp} · Attack ${info.atk??atk}`),'hunt-preview-stats'));
  else row.append(node('span',t(`Атака ${info.atk}`,`Attack ${info.atk}`),'hunt-preview-stats'));
  return row;
 }
 function showRewards(items){
  rewards.push(...(items||[]));
  if(rewardPlaying||!rewards.length)return;
  rewardPlaying=true;
  const toast=$('questToast');
  (async()=>{
   try{
    while(rewards.length){
     const {coins}=rewards.shift(), unit=I18n.crowns(coins);
     toast.textContent=t(`Задание выполнено · +${coins} ${unit}`,`Quest complete · +${coins} ${unit}`);
     toast.classList.add('shown');
     DrawSound.quest();
     await pause(3300);toast.classList.remove('shown');toast.textContent='';
     if(rewards.length)await pause(220);
    }
   }finally{rewardPlaying=false;}
  })();
 }
 function board(blocked){
  $('questHunt').hidden=!state?.contract;
  const titles={draw:t('Открыть карты','Open cards'),craft:t('Выполнить рецепты','Craft recipes'),break:t('Перетасовать колоду','Shuffle the deck')};
  const notices=state?.board?.notices??[];
  const tasks=notices.filter(q=>q.kind!=='hunt');
  const contracts=notices.filter(q=>q.kind==='hunt'&&!q.taken);
  $('questBoard').classList.toggle('busy-day',tasks.length>3);
  const daily=node('div',undefined,'daily-list');
  const heading=(title,summary)=>{
   const h=node('h2',title,'journal-title');h.append(node('small',summary));return h;
  };
  for(const q of tasks){
   const done=q.goal===q.progress;
   const task=node(done?'div':'a',undefined,'daily-task');
   if(!done)task.href={draw:'#home',craft:'#tool-craft',break:'#tool-shuffle'}[q.kind];
   const mark=node('span',done?'✓':'');
   if(!done){
    const source={draw:'nav a[href="#home"]',craft:'nav a[href="#tool-craft"]',break:'.quick-links a[href="#tool-shuffle"]'}[q.kind];
    mark.append(document.querySelector(source+' svg').cloneNode(true));
   }
   const copy=node('div',titles[q.kind]);
   if(done){
    task.classList.add('claimed');
    copy.append(node('small',t('Награда получена','Reward received')));
   }else{
    const line=node('small'),bar=node('progress');
    bar.max=q.goal;bar.value=q.progress;bar.setAttribute('aria-label',titles[q.kind]);
    line.append(bar,q.progress+' / '+q.goal);copy.append(line);
   }
   task.append(mark,copy);
   if(!done)task.append(pay(q.reward));
   daily.append(task);
  }
  const board=$('questBoard');
  board.replaceChildren();
  if(tasks.length)board.append(heading(t('На сегодня','Today'),tasks.filter(q=>q.progress===q.goal).length+' / '+tasks.length),daily);
  if(contracts.length)board.append(heading(t('Заказы на чудовищ','Monster contracts'),state.contract?t('Заказ принят','Accepted'):t('Выбери один','Choose one')));
  for(const q of contracts){
   const poster=node('article',undefined,'job-poster');
   poster.dataset.quest=q.id;
   const id=monsterArt(q);
   if(id&&art.has(id))poster.append(media(id,false,false,true));
   poster.append(pay(q.reward),node('h3',monsterName(q.name)),strength(q,false),
    button(state.contract?t('Заказ уже взят','Already hunting'):t('Взять заказ','Take contract'),()=>transact('take-contract',0,1,{contract:q.id}),blocked||!!state.contract));
   board.append(poster);
  }
 }
 function pay(n){
  const el=node('span','+'+n,'hunt-pay');
  const coin=document.querySelector('.purse summary svg').cloneNode(true);
  coin.querySelector('defs')?.remove();coin.removeAttribute('id');
  el.prepend(coin);el.setAttribute('aria-label',n+' '+I18n.crowns(n));return el;
 }
 function pick(i){
  const selections=slots();pickerSlot=i;
  const choices=$('deckChoices');
  const unset=button(t('Освободить слот','Clear slot'),()=>saveSlot(null),!selections[i]);
  choices.replaceChildren(unset,...catalog.filter(([id])=>qty(id)&&(!selections.includes(id)||selections[i]===id)).map(([id,name,,atk,hp])=>{
   const b=button(`${name} · ⚔ ${atk} · ♥ ${hp}`,()=>saveSlot(id),selections[i]===id);
   b.prepend(media(id,false,false,true));return b;
  }));
  if(!Object.keys(state.owned).length)choices.append(node('p',t('Сначала открой хотя бы одну карту.','Open at least one card first.')));
  $('deckPickerTitle').textContent=i<3?t(`Фронт · слот ${i+1}`,`Front · slot ${i+1}`):t(`Тыл · слот ${i-2}`,`Rear · slot ${i-2}`);
  $('deckPicker').showModal();tg?.BackButton?.show();
 }
 function saveSlot(id){
  const next=slots().slice();next[pickerSlot]=id;$('deckPicker').close();
  transact('save-deck',0,1,{slots:next});
 }
 function auto(){
  const available=catalog.filter(([id])=>qty(id));
  const byAtk=(a,b)=>b[3]-a[3]||b[4]-a[4]||a[0].localeCompare(b[0]);
  const byHp=(a,b)=>b[4]-a[4]||b[3]-a[3]||a[0].localeCompare(b[0]);
  const front=[], rear=[];
  if(available.length===1)rear.push(available[0][0]);
  else if(available.length){
   // Screen the targeted row, then prioritize full damage from the remaining rear slots.
   const defending=contractTactic==='rear'?rear:front;
   defending.push(available.sort(byHp).shift()[0]);
   rear.push(...available.sort(byAtk).splice(0,3-rear.length).map(c=>c[0]));
   front.push(...available.sort(byHp).slice(0,3-front.length).map(c=>c[0]));
  }
  const next=Array.from({length:6},(_,i)=>(i<3?front[i]:rear[i-3])??null);
  transact('save-deck',0,1,{slots:next});
 }
 function stats(power,life,cls){
  const el=node('span',undefined,cls);
  el.append(icon('sword','stat-icon'),power);
  if(life!=null)el.append(icon('heart','stat-icon'),life);
  return el;
 }
 function table(el, units, editable, blocked, target){
  el.replaceChildren(...[t('Фронт · защита','Front · defense'),t('Тыл · атака','Rear · attack')].map((title,row)=>{
   const band=node('div',undefined,'battle-band');
   const label=node('h2',row?t('Тыл','Rear'):t('Фронт','Front'));
   label.title=title;
   const threatened=editable?state?.contract&&row===Number(contractTactic==='rear'):Number.isInteger(target)&&Math.floor(target/3)===row;
   band.classList.toggle('threat',!!threatened);
   label.dataset.emblem=threatened?'◎':row?'⚔︎':'♢';
   if(threatened)label.append(node('small',t('Под ударом','Targeted')));
   let power=0,life=0;
   band.append(label);
   const grid=node('div',undefined,'battle-slots');
   for(let i=row*3;i<row*3+3;i++){
    const unit=units[i], cid=editable?unit:unit?.id, c=cards.get(cid);
    const el=editable?button(undefined,()=>pick(i),blocked):node('div');
    el.classList.add('battle-slot');el.dataset.slot=i;
    if(c){
     const stats=node('small',undefined,'battle-stats');
     const atk=editable?c[3]:unit.atk;
     const hp=editable?c[4]:unit.hp;
     if(hp)power+=row?atk:Math.ceil(atk/2);
     life+=hp;
     const attack=node('span',undefined,'slot-atk');
     attack.append(icon('sword','stat-icon'),i<3?Math.ceil(atk/2):atk);
     const health=node('span',undefined,'slot-hp');health.append(icon('heart','stat-icon'),node('b',editable?c[4]:unit.hp,'unit-hp'));
     stats.append(attack,health);el.append(cardPortrait(cid,true,true),node('b',c[1]),stats);
     if(i===target)el.classList.add('counter-target');
     if(!editable&&!unit.hp)el.classList.add('defeated');
    }else el.append(node('span',editable?'+':'—','slot-empty'));
    if(editable)el.setAttribute('aria-label',t(`${title}, слот ${i%3+1}: ${c?.[1]??'выбрать карту'}`,`${title}, slot ${i%3+1}: ${c?.[1]??'choose a card'}`));
    grid.append(el);
   }
   if(editable)label.append(stats(power,life,'band-total'));
   band.append(grid);return band;
  }));
 }
 function enemy(info){
  const portrait=node('div',undefined,'hunt-portrait');
  const id=monsterArt(info);
  const image=id&&art.has(id)?media(id,false,true).querySelector('img'):null;
  if(image){
   portrait.classList.add('has-art');
   image.className='hunt-image';
   image.onerror=()=>{image.remove();portrait.classList.remove('has-art');};
   portrait.append(image);
  }
  portrait.append(node('span','◇','hunt-sigil'));
  if(id==='WIT_R01'){
   portrait.classList.add('griffin');
   if(image)image.remove();
  }
  if(info.reward)portrait.append(pay(info.reward));
  const title=node('h2',monsterName(info.name)),tier=strength(info,false);
  const stars=tier.querySelector('.hunt-stars');
  if(stars)title.append(stars);
  else title.append(node('small',tier.firstChild.textContent));
  const [hp,atk]=legacyHuntStats?.[info.tier]??[];
  portrait.append(title,stats(info.atk??atk,info.hp===undefined?info.maxHp??hp:null,'foe-stats'));
  if(info.hp!==undefined){
   const health=node('p',t('Здоровье: ','Health: '),'enemy-health');
   health.append(node('b',info.hp,'enemy-hp'),` / ${info.maxHp}`);portrait.append(health);
  }
  return portrait;
 }
 function render(blocked, displayFight=state?.fight){
  if(animating)return;
  const fight=displayFight, contract=state?.contract;
  const signature=JSON.stringify([state?.board,state?.deck,contract,fight,contractTactic,huntTarget,blocked,!!state,Object.keys(state?.owned??{}),art.size,huntPortraits]);
  if(signature===renderKey)return;
  renderKey=signature;
  board(blocked);
  table($('battleDeck'),slots(),true,blocked||!state);
  $('autoDeck').disabled=blocked||!Object.keys(state?.owned??{}).length;
  $('resetDeck').disabled=blocked||!slots().some(Boolean);
  const panel=$('battleContract');
  panel.replaceChildren();
  const hero=$('battleHero');hero.replaceChildren();
  if(!contract){
   const link=forward(t('Выбрать заказ','Choose a contract'),'#tool-quests');
   hero.append(node('h2',t('Охота на чудовищ','Monster hunt')),link);
   if(fight&&fight.status!=='active')panel.append(forward(t('Итог последнего боя','Last battle result'),'#hunt'));
  }else{
   hero.append(enemy(contract));
   if(fight?.status==='active'){
    panel.append(forward(t('Продолжить охоту','Continue hunting'),'#hunt'));
   }else{
    const start=button(t('Начать бой','Start battle'),()=>transact('auto-hunt',0,1,{contract:contract.id}),blocked||!slots().some(Boolean));
    start.classList.add('primary','hunt-wide');panel.append(start);
    if(!slots().some(Boolean))panel.append(node('p',t('Поставь на стол хотя бы одну карту.','Place at least one card on the board.'),'hunt-note'));
   }
  }
  const resume=$('resumeHunt');resume.hidden=!fight||fight.status!=='active'||fight.id!==contract?.id;resume.disabled=blocked||resume.hidden;
  const intent=$('huntIntent');intent.hidden=true;intent.textContent='';
  $('huntReturn').hidden=!fight||fight.status==='active';
  $('huntDeck').replaceChildren();$('huntOutcome').textContent='';$('huntOutcome').className='';
  const monster=$('huntEnemy');
  const portraitKey=fight?JSON.stringify([fight.id,fight.monster.name,monsterArt(fight.monster),art.size]):'';
  if(monster.dataset.portrait!==portraitKey){
   monster.replaceChildren(...(fight?[enemy(fight.monster)]:[]));
   monster.dataset.portrait=portraitKey;
  }
  if(fight){
   monster.querySelector('.enemy-hp').textContent=fight.monster.hp;
   table($('huntDeck'),fight.units,false,true,huntTarget);
   if(Number.isInteger(huntTarget)&&fight.status==='active'){
    const name=cards.get(fight.units[huntTarget]?.id)?.[1]??t('карта','card');
    const tactic=fight.monster.tactic==='rear'?t('Целится в тыл','Targets the rear'):t('Давит на фронт','Targets the front');
    intent.hidden=false;intent.textContent=t(`${tactic} · ответ по ${huntTarget<3?'фронту':'тылу'}: ${name} · ${fight.monster.atk} урона`,`${tactic} · counters the ${huntTarget<3?'front':'rear'}: ${name} · ${fight.monster.atk} damage`);
   }
   if(fight.status!=='active')outcome(fight);
  }else $('huntOutcome').textContent=state?t('Нет начатой охоты.','No hunt in progress.'):t('Загружаем охоту…','Loading the hunt…');
 }
 function outcome(fight){
  const o=$('huntOutcome'), won=fight.status==='won';
  o.className=won?'hunt-victory':'hunt-defeat';
  o.textContent=won?t(`Заказ выполнен · +${fight.monster.reward} ◉`,`Contract complete · +${fight.monster.reward} ◉`):t('Заказ провален','Contract failed');
 }
 function animateOutcome(fight){
  if(fight.status!=='active'&&!motion.matches)$('huntOutcome').animate?.([{opacity:0,transform:'scale(.9)'},{opacity:1,transform:'none'}],{duration:330});
 }
 function impact(target, counter, damage){
  const fx=node('span',undefined,`hunt-impact ${counter?'hunt-impact-counter':''}`);
  fx.setAttribute('aria-hidden','true');fx.append(node('b',`−${damage}`));target.append(fx);
  setTimeout(()=>fx.remove(),440);
 }
 async function animateHit(event, viewing){
  if(!viewing())return;
  const el=$('huntDeck').querySelector(`[data-slot="${event.slot}"]`), monster=$('huntEnemy').firstElementChild;
  if(!el||!monster)return;
  const counter=event.unitHp!==undefined;
  const mover=counter?monster:el, target=counter?(el.querySelector('.card-portrait')||el):monster;
  let contact='none', approach;
  if(!motion.matches){
   const a=mover.getBoundingClientRect(), b=target.getBoundingClientRect();
   const x=b.left+b.width/2-a.left-a.width/2, y=b.top+b.height/2-a.top-a.height/2;
   contact=`translate(${x}px,${y}px) scale(${counter ? .36 : .82})`;
   approach=mover.animate?.([
    {transform:'none',zIndex:6},
    {transform:`translate(${-x*.04}px,${counter?-9:8}px) rotate(${counter?4:-5}deg)`,zIndex:6,offset:.32},
    {transform:contact,zIndex:6}
   ],{duration:counter?235:200,fill:'forwards',easing:'cubic-bezier(.56,.04,.73,.68)'});
   await approach?.finished.catch(()=>{});
  }
  approach?.cancel();
  if(!viewing())return;
  if(counter){el.querySelector('.unit-hp').textContent=event.unitHp;el.classList.toggle('defeated',!event.unitHp);}
  else monster.querySelector('.enemy-hp').textContent=event.monsterHp;
  DrawSound.cue(counter?'hunt-counter':'hunt-hit');
  if(!motion.matches){
   impact(target,counter,event.damage);
   target.animate?.([{transform:'none'},{transform:`translate(${counter?4:-4}px,${counter?5:-3}px) rotate(${counter?4:-2}deg)`,offset:.22},{transform:'none'}],{duration:210});
   await mover.animate?.([{transform:contact,zIndex:6},{transform:'none',zIndex:6}],{duration:counter?240:160,easing:'ease-out'}).finished.catch(()=>{});
  }
 }
 async function playBattle(out, fromNavigation){
  const fight=state.fight, {initial,rounds}=out.battle;
  // A retried receipt may describe an older battle than the current state.
  const current=fight?.id===initial.id;
  try{
   if(!current||fromNavigation!==navigation||!['battle','hunt'].includes(targetPane()))return;
   const replay=!motion.matches;
   render(true,replay?initial:fight);
   animating=replay;
   const version=navigation+Number(targetPane()==='battle');
   if(targetPane()==='battle')await go('hunt');
   const viewing=()=>navigation===version&&targetPane()==='hunt'&&!motion.matches;
   if(!replay||!viewing())return;
   const status=$('huntOutcome');
   status.className='hunt-round';
   for(const [i,events] of rounds.entries()){
    if(!viewing())break;
    status.textContent=t(`Раунд ${initial.turn+i+1}`,`Round ${initial.turn+i+1}`);
    for(const event of events){
     if(!viewing())break;
     await animateHit(event,viewing);
    }
   }
  }finally{
   animating=false;renderKey='';refresh();
   if(current){
    showRewards(out.questRewards);
    if(targetPane()==='hunt'&&!$('hunt').hidden)animateOutcome(fight);
   }
  }
 }
 async function apply(out, op, prior, fromNavigation){
  if(op.kind==='take-contract'){
   const paper=[...$('questBoard').children].find(el=>el.dataset.quest===out.taken);
   if(paper&&!$('tool-quests').hidden){
    DrawSound.cue('paper');
    if(!motion.matches)await paper.animate?.([{transform:'none',opacity:1},{transform:'translate(24px,-28px) rotate(13deg)',opacity:0}],{duration:290,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{});
   }
   if(navigation===fromNavigation&&targetPane()==='tool-quests'&&state.contract?.id===out.taken){
    refresh();await go('battle');
   }
  }else if(op.kind==='auto-hunt'){
   await playBattle(out,fromNavigation);
  }else if(op.kind==='start-hunt'&&targetPane()==='battle'&&state.fight?.status==='active'&&state.fight.id===out.started){
   refresh();await go('hunt');
  }else if(op.kind==='strike'){
   const fight=state.fight, strike=out.strike;
   if(fight?.id!==strike.id||fight.turn!==strike.turn||targetPane()!=='hunt'||$('hunt').hidden){
    showRewards(out.questRewards);return;
   }
   if(prior?.id!==fight.id||prior.turn!==fight.turn-1){
    showRewards(out.questRewards);refresh();animateOutcome(fight);return;
   }
   const version=navigation;
   animating=true;
   try{
    const viewing=()=>navigation===version&&targetPane()==='hunt';
    for(const event of strike.events){
     if(!viewing())break;
     await animateHit(event,viewing);
    }
   }finally{animating=false;renderKey='';refresh();}
   showRewards(out.questRewards);
   if(navigation===version)animateOutcome(fight);
  }
 }
 function bind(){
  $('autoDeck').onclick=auto;
  $('resetDeck').onclick=()=>transact('save-deck',0,1,{slots:Array(6).fill(null)});
  $('resumeHunt').onclick=()=>transact('auto-hunt',0,1,{contract:state.fight.id});
 }
 return {render,apply,showRewards,bind};
})();
