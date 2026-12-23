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
     await pause(2650);
     await accent(toast,[{opacity:1},{opacity:0,translate:'0 -6px'}],170)?.finished.catch(()=>{});
     toast.classList.remove('shown');toast.textContent='';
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
  $("questBadge").textContent=tasks.length?tasks.filter(q=>q.progress===q.goal).length+" / "+tasks.length:"";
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
    mark.append(relic({draw:'ticket',craft:'anvil',break:'shuffle'}[q.kind]));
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
  const coin=relic('coin');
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
  const figure=node('div',undefined,'hunt-figure');
  figure.setAttribute('aria-hidden','true');
  portrait.append(figure);
  const id=monsterArt(info);
  const image=id!=='WIT_R01'&&art.has(id)?media(id,false,true).querySelector('img'):null;
  if(id)figure.dataset.art=id;
  if(image){
   portrait.classList.add('has-art');
   image.className='hunt-image';
   image.onerror=()=>{image.remove();portrait.classList.remove('has-art');};
   const frame=node('div',undefined,'hunt-crop');
   frame.append(image);figure.append(frame);
  }
  portrait.append(node('span','◇','hunt-sigil'));
  if(id==='WIT_R01'){
   portrait.classList.add('has-art','griffin');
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
   const track=node('span',undefined,'hunt-life');
   track.setAttribute('aria-hidden','true');
   track.append(node('i'));
   health.append(node('b',info.hp,'enemy-hp'),` / ${info.maxHp}`,track);
   portrait.append(health);
   portrait.dataset.maxHp=info.maxHp;
  }
  return portrait;
 }
 function setEnemyHealth(portrait,hp){
  portrait.querySelector('.enemy-hp').textContent=hp;
  portrait.querySelector('.hunt-life i').style.transform='scaleX('+hp/portrait.dataset.maxHp+')';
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
   setEnemyHealth(monster.firstElementChild,fight.monster.hp);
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
  if(fight.status!=='active')accent($('huntOutcome'),[
   {opacity:0,transform:'translateY(7px) scale(.96)'},{opacity:1,transform:'scale(1.015)',offset:.65},{transform:'none'}
  ],390);
 }
 // Damage and targets always come from the server's ordered replay.
 function wound(counter,side){
  const cuts=document.createElementNS(svgNS,'svg');
  cuts.setAttribute('viewBox','0 0 100 100');
  cuts.setAttribute('preserveAspectRatio','none');
  cuts.classList.add('hunt-cuts');
  if(side<0)cuts.style.transform='scaleX(-1)';
  const paths=counter?[
   'M2 19 Q24 40 34 54 L31 52 Q46 74 61 85 Q38 74 24 53 L26 54 Q14 39 2 19Z',
   'M13 1 Q33 27 52 45 L50 41 Q71 67 95 83 Q67 71 50 55 L52 59 Q29 37 13 1Z',
   'M42 3 Q63 31 73 37 L72 34 Q84 48 99 57 Q77 49 67 39 L69 43 Q52 25 42 3Z'
  ]:['M4 86 Q36 48 97 9 Q58 43 48 56 L49 53 Q23 70 4 86Z'];
  for(const d of paths){
   const path=document.createElementNS(svgNS,'path');
   path.setAttribute('d',d);cuts.append(path);
  }
  return cuts;
 }
 async function animateHit(event,viewing){
  if(!viewing())return;
  const slot=$('huntDeck').querySelector('[data-slot="'+event.slot+'"]');
  const monster=$('huntEnemy').firstElementChild;
  if(!slot||!monster)return;
  const counter=event.unitHp!==undefined;
  const figure=monster.querySelector('.hunt-figure');
  const target=counter?slot:monster;
  const attacker=counter?figure:slot;
  const side=event.slot%3===0?-1:1;
  const fatal=counter&&event.unitHp===0;
  const jobs=[],layers=[];
  const cancel=()=>{for(const job of jobs)job.cancel();};
  const move=(el,frames,duration,easing='ease-out')=>{
   const job=el.animate(frames,{duration,easing,fill:'both'});
   jobs.push(job);
   return job.finished.catch(()=>{});
  };
  const enabled=()=>viewing()&&!document.hidden&&!motion.matches&&!motion.lite&&!!slot.animate;
  stopScene=cancel;
  try{
   if(enabled()){
    slot.classList.add(counter?'under-claw':'charging');
    if(counter){
     const aim=(event.slot%3-1)*10;
     await move(figure,[
      {transform:'none',easing:'ease-out'},
      {offset:.56,transform:'translateY(-3px) scale(1.05)',easing:'ease-in'},
      {offset:.7,transform:'translateY(-3px) scale(1.05)',easing:'ease-in'},
      {transform:'translate('+aim+'px,9px) scale(1.19)'}
     ],395,'linear');
    }else{
     // Strike with the leading edge. Both positions are in the same scroll pane.
     const from=slot.getBoundingClientRect(),to=figure.getBoundingClientRect();
     const dx=to.left+to.width*.45-(from.left+from.width/2);
     const dy=to.top+to.height*.49-from.top;
     const windup='translate3d('+Math.max(-9,-dx*.055)+'px,12px,0) scale(1.09)';
     await move(slot,[{transform:'none'},{transform:windup}],210,settleEase);
     if(!enabled())return;
     DrawSound.cue('hunt-rush');
     await move(slot,[{transform:windup},
      {transform:'translate3d('+dx+'px,'+dy+'px,0) scale(.94)'}
     ],175,'cubic-bezier(.58,.01,.85,.5)');
    }
   }
   if(!viewing())return;
   if(counter){
    slot.querySelector('.unit-hp').textContent=event.unitHp;
    slot.classList.toggle('defeated',!event.unitHp);
   }else setEnemyHealth(monster,event.monsterHp);
   if(!enabled())return;
   DrawSound.cue(counter?'hunt-counter':'hunt-hit');
   const duration=counter?(fatal?730:615):515;
   const hit=node('span',undefined,'hunt-impact');
   hit.setAttribute('aria-hidden','true');
   const cuts=wound(counter,side);
   const damage=node('b','−'+event.damage);
   hit.append(cuts,damage);target.append(hit);layers.push(hit);
   // Freeze briefly at contact, rebound, then settle before the next attacker.
   const contact=getComputedStyle(attacker).transform;
   move(attacker,[
    {transform:contact},{offset:.16,transform:contact,easing:'cubic-bezier(.22,.74,.19,1)'},
    {offset:.8,transform:counter?'none':'translateY(4px) scale(.98)'},{transform:'none'}
   ],duration,'linear');
   move(counter?slot:figure,[
    {transform:'none'},
    {offset:.12,transform:counter?'translate('+side*6+'px,11px) scale(.94)':'translate(6px,-7px) scale(1.13)'},
    {offset:.28,transform:'translate(-3px,3px) scale(1.06)'},
    {offset:.48,transform:'translateY(-2px) scale(1.03)'},{transform:'none'}
   ],duration,'ease-out');
   move(cuts,[{clipPath:counter?'inset(0 0 100% 0)':'inset(100% 0 0 0)'},{clipPath:'inset(0 0 0 0)'}],counter?145:90);
   if(fatal){
    // Separate the two sides of the actual portrait along a jagged tear.
    const portrait=slot.querySelector('.card-portrait');
    const seam=side<0?'0 87%,28% 61%,25% 72%,48% 43%,47% 51%,76% 20%,73% 28%,100% 9%':
     '0 9%,27% 28%,24% 20%,53% 51%,52% 43%,75% 72%,72% 61%,100% 87%';
    for(const dir of [-1,1]){
     const torn=portrait.cloneNode(true);
     torn.classList.add('torn');
     const y=dir===1?'100%':'0%';
     torn.style.clipPath='polygon('+seam+',100% '+y+',0 '+y+')';
     slot.append(torn);layers.push(torn);
     move(torn,[{opacity:1,transform:'none',offset:.22},
      {opacity:0,transform:'translate('+(-dir*side*15)+'%,'+dir*27+'%)'}],duration,'ease-in');
    }
   }
   await move(hit,[{opacity:1},{offset:.7,opacity:1},{opacity:0}],duration);
  }finally{
   cancel();
   for(const layer of layers)layer.remove();
   slot.classList.remove('under-claw','charging');
   if(stopScene===cancel)stopScene=null;
  }
 }
 async function playBattle(out, fromNavigation){
  const fight=state.fight, {initial,rounds}=out.battle;
  // A retried receipt may describe an older battle than the current state.
  const current=fight?.id===initial.id,skip=$('skipReplay');
  let skipped=false;
  try{
   if(!current||fromNavigation!==navigation||!['battle','hunt'].includes(targetPane()))return;
   const replay=!motion.matches&&!motion.lite&&!document.hidden;
   render(true,replay?initial:fight);
   animating=replay;
   const version=navigation+Number(targetPane()==='battle');
   if(targetPane()==='battle')await go('hunt');
   const viewing=()=>!skipped&&!document.hidden&&navigation===version&&targetPane()==='hunt'&&!motion.matches;
   if(!replay){
    if(!document.hidden&&navigation===version&&targetPane()==='hunt'){
     DrawSound.cue(fight.status==='won'?'hunt-hit':'hunt-counter');
    }
    return;
   }
   if(!viewing())return;
   skip.hidden=false;
   skip.onclick=()=>{skipped=true;stopScene?.();};
   const status=$('huntOutcome');
   status.className='hunt-round';
   for(const [i,events] of rounds.entries()){
    if(!viewing())break;
    liftIn(status);
    const round=t(`Раунд ${initial.turn+i+1}`,`Round ${initial.turn+i+1}`);
    for(const event of events){
     if(!viewing())break;
     const counter=event.unitHp!==undefined;
     status.classList.toggle('counter',counter);
     status.textContent=round+'  ·  '+(counter?t('Ответ монстра','Monster counters'):t('Ваша атака','Your attack'));
     await animateHit(event,viewing);
    }
   }
  }finally{
   skip.onclick=null;skip.hidden=true;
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
    if(!motion.matches)await paper.animate?.([{transform:'none',opacity:1},{transform:'translateY(-12px) scale(.95)',opacity:0}],{duration:190,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{});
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
