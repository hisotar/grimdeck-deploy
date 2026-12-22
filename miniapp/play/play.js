'use strict';
const $=id=>document.getElementById(id);
const rarities={C:[I18n.text('Обычная','Common'),'♠'],R:[I18n.text('Редкая','Rare'),'✧'],E:[I18n.text('Эпическая','Epic'),'☾'],L:[I18n.text('Легендарная','Legendary'),'♜'],M:[I18n.text('Мифическая','Mythic'),'✦']};
const rarityGroups=[['M',I18n.text('Мифические','Mythic')],['L',I18n.text('Легендарные','Legendary')],['E',I18n.text('Эпические','Epic')],['R',I18n.text('Редкие','Rare')],['C',I18n.text('Обычные','Common')]];
const catalog=window.GRIM_CARDS;
const cards=new Map(catalog.map(c=>[c[0],c]));
const drawSize=$('drawSize'), drawNow=$('drawNow'), gameScroll=$('gameScroll');
const grants=[...document.querySelectorAll('[data-grant]')];
const testPanel=$('testPanel'), clearConfirm=$('clearConfirm');
const dustConfirm=$('dustConfirm');
const testerButtons=[...grants,$('clearCollection'),$('resetShuffle'),$('clearDust'),$('renewBoard'),$('grantAllCards')];
const local=document.body.dataset.mode==='local';
const tg=local?null:window.Telegram?.WebApp;
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
const motion={
 get matches(){return systemMotion.matches||SettingsUI.noMotion();},
 get lite(){return document.documentElement.dataset.motion==='lite';}
};
// Short accents never block input. Bound list animations even for a full album or a 50-card pack.
const settleEase='cubic-bezier(.19,.78,.22,1)';
function accent(el,frames,duration=240,delay=0){
 if(!el?.animate||motion.matches||document.hidden)return;
 return el.animate(frames,{duration:motion.lite?135:duration,delay:motion.lite?0:delay,easing:settleEase,fill:'backwards'});
}
function dealIn(container,selector,limit=8){
 if(motion.matches||motion.lite||document.hidden||container.closest('[hidden]'))return;
 const list=container.querySelectorAll(selector);
 for(let i=0;i<Math.min(limit,list.length);i++){
  accent(list[i],[{opacity:.15,transform:'translateY(10px) scale(.975)'},{opacity:1,transform:'none'}],245,22*i);
 }
}
function liftIn(el){
 return accent(el,[{opacity:.25,transform:'translateY(7px)'},{opacity:1,transform:'none'}]);
}
const frameUrl='/art/card-frame.webp';
async function waitForFrame(image){
 // Decode the actual layer that will rotate. A decorative asset must not strand a draw.
 if(!image?.decode)return;
 let timer;
 try{await Promise.race([image.decode().catch(()=>{}),new Promise(resolve=>{timer=setTimeout(resolve,350);})]);}
 finally{clearTimeout(timer);}
}
let state, shuffleReadyAt=0, offset=0, busy=false, pending=null, art=new Set(), key, syncing=false, canGrantSpins=false;
let shuffleMastery, craftRecipes, huntTarget, seasonEndsAt, drawOdds, huntPortraits, contractTactic, legacyHuntStats;
let spinInfluence=1;
const clock=()=>Math.floor(Date.now()/1000)+offset;
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const say=text=>{$('notice').textContent=text;};
const qty=id=>state?.owned[id]||0;

async function api(path,data,signal){
 const options=data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};
 const res=await fetch(`/api/${path}`,{...options,signal});
 const out=await res.json();
 if(!res.ok)throw Object.assign(new Error(I18n.serverError(out.error)),{status:res.status});
 return out;
}
function accept(out){
 const seasonChanged=!!state&&state.season!==out.state.season;
 state=out.state;seasonEndsAt=out.seasonEndsAt;huntTarget=out.huntTarget;
 if(seasonChanged){
  resetTable(table(''));resetTable(table('pack-'));
  hasPack=false;$('packRest').hidden=true;$('packGrid').replaceChildren();
  hideShuffleReveal();$('breakResult').hidden=true;
  if(['#hunt','#pack','#detail'].includes(location.hash))history.replaceState(null,'','#home');
  void route();
 }
 offset=out.now-Math.floor(Date.now()/1000);
 shuffleReadyAt=out.shuffleReadyAt??(state.lastBreak?state.lastBreak+7200:0);
 drawOdds=out.drawOdds??drawOdds;huntPortraits=out.huntPortraits??huntPortraits;spinInfluence=out.spinInfluence??spinInfluence;
 contractTactic=out.contractTactic;legacyHuntStats=out.legacyHuntStats;
 warmAlbum();
 if(out.shuffleMastery)shuffleMastery=out.shuffleMastery;
 if(out.craftRecipes)craftRecipes=out.craftRecipes;
 if(out.maxCraftBatch)craftLimit=out.maxCraftBatch;
 if(typeof out.canGrantSpins==='boolean')canGrantSpins=out.canGrantSpins;
}
function remember(){try{if(pending)sessionStorage.setItem(key,JSON.stringify(pending));else sessionStorage.removeItem(key);}catch{}}
// Revise only the substituted artwork, including previews cached on phones.
const artRevision='d30eba3-1';
const cardArtUrl=(id,preview=false)=>`/art/${preview?'album/':'mobile/'}${id}.webp?v=${artRevision}`;
const albumArtUrl=id=>cardArtUrl(id,true);
function media(id,locked=false,eager=false,preview=false){
 const el=node('span',locked?'◇':rarities[id[4]][1],'media');el.setAttribute('aria-hidden','true');
 if(!locked&&art.has(id)){
  const original=cardArtUrl(id), img=new Image();img.alt='';img.loading=eager?'eager':'lazy';img.decoding='async';
  if(eager&&!preview)img.fetchPriority='high';
  img.onerror=()=>{
   img.onerror=()=>img.remove();
   img.src=preview?original:`/art/${id}.webp`;
  };
  img.src=preview?albumArtUrl(id):original;el.append(img);
 }
 return el;
}
function cardPortrait(id,eager=false,preview=false){
 const portrait=node('span',undefined,'card-portrait');
 portrait.dataset.r=id[4];
 portrait.append(media(id,false,eager,preview));
 if(art.has(id))return portrait;
 const frame=node('img',undefined,'card-frame');
 frame.alt='';frame.loading=eager?'eager':'lazy';frame.onerror=()=>frame.remove();frame.src=frameUrl;
 portrait.append(frame);
 return portrait;
}
function renderDetail(id){
 const [,name,lore,atk,hp]=cards.get(id), [rarity,mark]=rarities[id[4]];
 $('detail').dataset.r=id[4];
 $('detailArt').replaceChildren(cardPortrait(id,true));
 $('detailTitle').textContent=name;
 $('detailRarity').textContent=`${mark} ${rarity}`;
 $('detailLore').textContent=lore;
 $('detailStats').replaceChildren(...[[I18n.text('Атака','Attack'),atk],[I18n.text('Здоровье','Health'),hp],[I18n.text('Влияние','Influence'),I18n.text(`+${spinInfluence} за крутку`,`+${spinInfluence} per spin`)]].map(([label,value])=>{
  const stat=node('div');stat.append(node('dt',label),node('dd',value));return stat;
 }));
}
function bindDetail(button,id){
 button.dataset.cardId=id;
 button.onclick=()=>{
  const from=targetPane();
  if(activePane!==from||from==='detail'||!$(from).contains(button))return;
  const index=detailTriggers(from,id).indexOf(button);
  history.pushState({cardView:{stamp:pageStamp,id,from,top:gameScroll.scrollTop,index}},'','#detail');
  route();
 };
}
function roman(n){
 let text='';
 for(const [value,glyph] of [[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]){
  while(n>=value){text+=glyph;n-=value;}
 }
 return text;
}
function paint(button,id,eager=false,preview=false){
 const [,name]=cards.get(id), r=id[4], portrait=cardPortrait(id,eager,preview);
 button.dataset.r=r;
 portrait.append(node('span',name,'tarot-title'));
 button.replaceChildren(portrait);
 button.setAttribute('aria-label',`${name} · ${rarities[r][0]}`);
 bindDetail(button,id);
}
function tile(id,eager,preview){const b=node('button',undefined,'tile');b.type='button';paint(b,id,eager,preview);return b;}
const albumWarmLimit=9;
const albumWarm=new Map();
function warmAlbum(){
 if(targetPane()==='album')return;
 const ids=rarityGroups.flatMap(([r])=>catalog.filter(([id])=>id[4]===r&&qty(id)).map(([id])=>id)).slice(0,albumWarmLimit);
 for(const id of albumWarm.keys())if(!ids.includes(id))albumWarm.delete(id);
 for(const id of ids){
  if(!art.has(id)||albumWarm.has(id))continue;
  const img=new Image();img.decoding='async';img.fetchPriority='low';img.src=albumArtUrl(id);
  albumWarm.set(id,img);void img.decode().catch(()=>{});
 }
}
const raritySelect=$('filterRarity');
for(const [value,label] of rarityGroups)raritySelect.add(new Option(label,value));
raritySelect.onchange=album;
let albumKey;
function album(){
 if(!state)return;
 const collected=catalog.filter(([id])=>qty(id)>0);
 const filter=raritySelect.value;
 const key=filter+collected.map(([id])=>`${id}:${qty(id)}:${art.has(id)}`).join(',');
 // Keep the existing image nodes and their loaded artwork on return from detail.
 if(key===albumKey)return;
 let tiles=0;
 $('albumProgress').max=catalog.length;
 $('albumProgress').value=collected.length;
 $('albumCount').textContent=`${collected.length} / ${catalog.length}`;
 const sections=rarityGroups.filter(([r])=>!filter||filter===r).map(([r,name])=>{
  const all=catalog.filter(([id])=>id[4]===r);
  const owned=collected.filter(([id])=>id[4]===r);
  const section=node('section',undefined,'album-category');
  const header=node('h2',undefined,'album-category-title');
  header.dataset.r=r;
  header.append(node('span',name),node('span',`${owned.length} / ${all.length}`,'album-category-count'));
  section.append(header);
  if(owned.length){
   const grid=node('div',undefined,'grid');
   grid.append(...owned.map(([id])=>{
    const card=tile(id,tiles++<albumWarmLimit,true);
    if(qty(id)>1){
     const count='×'+qty(id);
     card.append(node('span',count,'copies'));
     card.setAttribute('aria-label',card.getAttribute('aria-label')+' '+count);
    }
    return card;
   }));
   section.append(grid);
  }
  return section;
 });
 if(!collected.length&&!filter){
  const start=node('a',I18n.text('Открыть первую карту','Draw your first card'),'album-start');
  start.href='#home';
  sections.unshift(start);
 }
 $('albumGrid').replaceChildren(...sections);
 dealIn($('albumGrid'),'.tile',9);
 albumKey=key;
}
const loot=[
 ['dust',I18n.text('1–5 пыли','1–5 dust'),'M12 3l4 9-4 9-4-9zM3 12h2m14 0h2'],
 ['dust2',I18n.text('Пыль ×2','Dust ×2'),'M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5Z'],
 ['spins',I18n.text('3 крутки','3 spins'),'M5 9a7 7 0 0 1 12-3l2 2m0-5v5h-5M19 15a7 7 0 0 1-12 3l-2-2m0 5v-5h5'],
 ['dust10',I18n.text('Пыль ×10','Dust ×10'),'M12 2l2 7 7-2-4 5 4 5-7-2-2 7-2-7-7 2 4-5-4-5 7 2Z'],
 ['legendary',I18n.text('Легендарная карта','Legendary card'),'M6 3h12v18H6zM9 12l3-4 3 4-3 4z'],
 ['mythic',I18n.text('Мифическая карта','Mythic card'),'M5 3h14v18H5zM12 6l1.4 4.6L17 12l-3.6 1.4L12 18l-1.4-4.6L7 12l3.6-1.4z']
];
const percent=new Intl.NumberFormat(I18n.locale,{maximumFractionDigits:2});
const svgNS='http://www.w3.org/2000/svg';
// Separate silhouettes and two metal tones keep the emblems readable at 32 px.
const craftIcons={
 spins:['M4 10 11 4l17 14-6 8Z M3 13h26v4a2.5 2.5 0 0 0 0 5v5H3v-5a2.5 2.5 0 0 0 0-5Z','M5 15h22M5 25h22M11 16v8M20 16l1.2 2.8L24 20l-2.8 1.2L20 24l-1.2-2.8L16 20l2.8-1.2Z'],
 draw:['M13 7V5a3 3 0 0 1 6 0v2M16 6 27 14l-3 12-8 4-8-4-3-12Z','M8 15l8-6 8 6-2 9-6 3-6-3Z M16 12l2 5 4 2-4 2-2 4-2-4-4-2 4-2Z'],
 shuffle:['M16 2 20 5l5 1 1 5 4 5-4 4-1 5-5 1-4 4-4-4-5-1-1-5-4-4 4-5 1-5 5-1Z','M8 15a8 8 0 0 1 13-5l2 2m0-5v5h-5m6 5a8 8 0 0 1-13 5l-2-2m0 5v-5h5m2-7v6m-3-3h6'],
 arena:['M5 6 16 3l11 3v9c0 6-4 11-11 15C9 26 5 21 5 15Z','M8 8l8-2 8 2v7c0 5-3 9-8 12-5-3-8-7-8-12Z M13 21l8-11-4 1-6 8m-1-2 5 4m-3-2-2 3'],
 arenaHealth:['M5 6 16 3l11 3v9c0 6-4 11-11 15C9 26 5 21 5 15Z','M8 8l8-2 8 2v7c0 5-3 9-8 12-5-3-8-7-8-12Z M16 21l-5-5c-3-4 2-7 5-3 3-4 8-1 5 3Z']
};
function rewardIcon(kind,d){
 const svg=document.createElementNS(svgNS,'svg');
 svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('class','loot-icon');svg.dataset.kind=kind;svg.setAttribute('aria-hidden','true');
 if(kind.startsWith('dust')){
  const stones=kind==='dust'?[]:kind==='dust2'?[-32,32]:[-58,58,-28,28];
  for(const angle of [...stones,0]){
   const stone=materialIcon('dust');
   const group=document.createElementNS(svgNS,'g');
   group.setAttribute('transform',`rotate(${angle} 16 28) translate(0 ${angle?7:0}) scale(1 ${angle ? .76 : 1})`);
   group.append(...stone.children);svg.append(group);
  }
 }else{
  const path=document.createElementNS(svgNS,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  path.setAttribute('d',d);path.setAttribute('fill',kind==='legendary'?'#533b18':'#4e1414');
  path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.35');svg.append(path);
 }
 return svg;
}
const lootRows=loot.map(([kind,label,d])=>{
 const icon=kind==='spins'?craftIcon('spins'):rewardIcon(kind,d);
 const item=node('li'), chance=node('b','—');item.dataset.kind=kind;
 const short={dust:'1–5',dust2:'×2',dust10:'×10',spins:'×3',legendary:I18n.text('Лег.','Leg.'),mythic:I18n.text('Миф.','Myth.')};
 item.title=label;
 item.append(icon,node('span',short[kind]),chance);$('shuffleLoot').append(item);
 return [kind,chance];
});
const boostInfo={draw:[I18n.text('Талисман удачи','Lucky Talisman'),I18n.text('×1,5 к шансу легендарных и мифических · 10 круток','×1.5 legendary and mythic odds · 10 spins')],shuffle:[I18n.text('Печать мастерства','Seal of Mastery'),I18n.text('Повышает мастерство на 1 уровень на следующие 4 перетасовки','Raises mastery by 1 level for the next 4 shuffles')],arena:[I18n.text('Руна атаки','Attack Rune'),I18n.text('+1 к атаке на арене','+1 attack in the arena')],arenaHealth:[I18n.text('Руна здоровья','Health Rune'),I18n.text('+1 к здоровью на арене','+1 health in the arena')]};
const arenaRunes=new Set(['arena','arenaHealth']);
const materialNames={C:['обычная','обычные','обычных'],R:['редкая','редкие','редких'],E:['эпическая','эпические','эпических'],L:['легендарная','легендарные','легендарных'],M:['мифическая','мифические','мифических']};
function craftIcon(kind){
 const icon=document.createElementNS(svgNS,'svg');
 icon.setAttribute('viewBox','0 0 32 32');icon.setAttribute('class','craft-icon');icon.setAttribute('aria-hidden','true');icon.dataset.kind=kind;
 for(const [i,d] of craftIcons[kind].entries()){
  const path=document.createElementNS(svgNS,'path');path.setAttribute('d',d);
  path.setAttribute('class',i?'craft-engraving':'craft-metal');icon.append(path);
 }
 return icon;
}
const plural=(n,one,few,many)=>n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many;
const spinLabel=n=>I18n.text(`${n} ${plural(n,'крутка','крутки','круток')}`,`${n} ${n===1?'spin':'spins'}`);
const craftTitle=(recipe,n=1)=>recipe.boost?`${boostInfo[recipe.boost][0]}${n>1?` ×${n}`:''}`:`+${spinLabel(recipe.spins*n)}`;
function materialIcon(kind){
 if(kind==='dust'){
  const icon=$('dustIcon').cloneNode(true);icon.removeAttribute('id');
  icon.setAttribute('class','craft-material-icon');return icon;
 }
 const icon=document.createElementNS(svgNS,'svg'), path=document.createElementNS(svgNS,'path');
 icon.setAttribute('viewBox','0 0 32 32');icon.setAttribute('class','craft-material-icon');
 icon.setAttribute('aria-hidden','true');icon.dataset.r=kind;
 path.setAttribute('d','M6 23V8l10-4m10 4v16l-10 5-8-4m2-17 7-4 6 3v15l-9 4-4-2Zm5 5 2-3 2 2-2 4Z');
 icon.append(path);return icon;
}
const recipeRows=[], inventoryRows=[];
let craftLimit=1;
function buildCraft(){
 const t=I18n.text;
 const select=node('div',undefined,'material-list');
 select.setAttribute('role','group');
 select.setAttribute('aria-label',t('Материал','Material'));
 const spinList=$('craftSpinList'), boostList=$('craftBoostList'), store=$('craftInventory');
 const recipes=node('div',undefined,'work-list'), items=node('div',undefined,'work-list');
 boostList.append(recipes);store.append(items);
 spinList.append(select);
 select.append(node('span',t('Материал','Material')),node('span',t('Есть / нужно','Stock / cost')),node('span',t('Крутки','Spins')));
 function choice(list,box,boost){
  const pick=node('button'),summary=node('small');
  pick.append(craftIcon(boost),node('span',boostInfo[boost][0]),summary);
  pick.type='button';
  pick.onclick=()=>{
   for(const other of list.children)other.setAttribute('aria-pressed',String(other===pick));
   for(const sibling of list.parentElement.children)if(sibling!==list)sibling.hidden=sibling!==box;
   liftIn(box);
  };
  const first=!list.childElementCount;
  pick.setAttribute('aria-pressed',String(first));box.hidden=!first;
  list.append(pick);return summary;
 }
 for(const [key,recipe] of Object.entries(craftRecipes)){
  const id=Number(key), {boost}=recipe, row=node('div',undefined,'craft-row craft-recipe');
  const copy=node('div'), title=node('strong',craftTitle(recipe)), amount=node('span');
  const material=node('small',undefined,'craft-material');material.append(materialIcon(recipe.material),amount);
  copy.append(title);if(boost)copy.append(node('small',boostInfo[boost][1]));
  const controls=node('div',undefined,'craft-quantity');
  const count=node('input'), max=node('button',I18n.text('Макс.','Max')), reset=node('button',I18n.text('Сброс','Reset'));
  count.type='range';count.min='1';count.max='1';count.step='1';count.value='1';
  const quantity=node('output','×1','craft-batch');
  count.setAttribute('aria-label',I18n.text(`Количество выполнений: ${title.textContent}`,`Crafting quantity: ${title.textContent}`));
  max.type='button';max.setAttribute('aria-label',I18n.text(`Максимальное количество: ${title.textContent}`,`Set maximum quantity: ${title.textContent}`));
  reset.type='button';reset.setAttribute('aria-label',I18n.text(`Сбросить количество до 1: ${title.textContent}`,`Reset quantity to 1: ${title.textContent}`));
  const button=node('button',I18n.text('Создать','Craft'),'primary craft-submit');button.type='button';
  button.setAttribute('aria-label',I18n.text(`Создать: ${title.textContent}`,`Craft: ${title.textContent}`));
  const receipt=node('small',undefined,'craft-receipt');receipt.setAttribute('role','status');
  const entry={recipe,id,row,amount,material,title,count,quantity,max,reset,button,receipt,limit:0};
  count.oninput=()=>updateRecipe(entry,busy||!!pending);
  count.onkeydown=e=>{if(e.key==='Enter'&&!button.disabled){e.preventDefault();button.click();}};
  max.onclick=()=>{count.value=entry.limit;updateRecipe(entry,busy||!!pending);};
  reset.onclick=()=>{count.value='1';updateRecipe(entry,busy||!!pending);};
  button.onclick=()=>{const n=Number(count.value);count.blur();transact('craft',id,n);};
  const step=delta=>{
   const control=node('button',delta>0?'+':'−');control.type='button';
   control.setAttribute('aria-label',delta>0?t('Увеличить','Increase'):t('Уменьшить','Decrease'));
   control.onclick=()=>{count.value=Number(count.value)+delta;count.oninput();};
   return control;
  };
  entry.less=step(-1);entry.more=step(1);
  const slider=node('div');slider.append(quantity,count);
  controls.append(entry.less,slider,entry.more,max,reset);
  const remaining=node('small',undefined,'craft-left');
  entry.remaining=remaining;
  row.append(controls,material,craftIcon(boost||'spins'),copy,remaining,button,receipt);
  if(boost)choice(recipes,row,boost).textContent=t(recipe.cost+' пыли',recipe.cost+' dust');
  else{
   const pick=node('button'), stock=node('span'), bar=node('progress');
   pick.type='button';
   bar.max=recipe.cost;
   bar.setAttribute('aria-hidden','true');
   const label=recipe.material==='dust'?t('Пыль','Dust'):rarities[recipe.material][0];
   const name=node('span',label);
   name.prepend(materialIcon(recipe.material));
   pick.append(name,stock,node('b','+'+recipe.spins),bar);
   row.hidden=!!select.querySelector('button');
   pick.setAttribute('aria-pressed',String(!row.hidden));
   pick.onclick=()=>{
    for(const other of recipeRows)if(other.option){
     other.row.hidden=other!==entry;
     other.option.pick.setAttribute('aria-pressed',String(other===entry));
    }
    liftIn(row);
   };
   entry.option={stock,bar,pick};
   select.append(pick);
  }
  $(boost?'craftBoostList':'craftSpinList').append(row);recipeRows.push(entry);
  if(boost){
   const item=node('div',undefined,'craft-row'), info=node('div'), status=node('small');
   const activate=node('button',I18n.text('Применить','Activate'),'primary');activate.type='button';activate.setAttribute('aria-label',I18n.text(`Активировать: ${boostInfo[boost][0]}`,`Activate: ${boostInfo[boost][0]}`));activate.onclick=()=>transact('activate-boost',id);
   info.append(node('strong',boostInfo[boost][0]),node('small',boostInfo[boost][1]),status);item.append(craftIcon(boost),info,activate);$('craftInventory').append(item);
   inventoryRows.push({boost,status,button:activate,summary:choice(items,item,boost)});
  }
 }
}
function updateRecipe({option,less,more,remaining,recipe,amount,material,title,count,quantity,max,reset,button,limit,have},blocked){
 const n=Number(count.value), cost=recipe.cost*n, adjectives=materialNames[recipe.material];
 title.textContent=craftTitle(recipe,n);
 if(option){
  option.stock.textContent=have+' / '+recipe.cost;
  option.bar.value=Math.min(have,recipe.cost);
 }
 less.disabled=blocked||n<=1;more.disabled=blocked||n>=limit;
 remaining.textContent=limit?I18n.text('Останется ','Remaining ')+(have-cost):I18n.text('Не хватает ресурсов','Insufficient materials');
 button.textContent=recipe.boost?I18n.text('Создать','Craft')+(n>1?' ×'+n:''):I18n.text('Создать '+spinLabel(n*recipe.spins).replace('крутка','крутку'),'Craft '+spinLabel(n*recipe.spins));
 const name=adjectives?`${plural(cost,...adjectives)} ${plural(cost,'повторка','повторки','повторок')}`:'пыли';
 const materialEn=adjectives?`${rarities[recipe.material][0].toLowerCase()} ${cost===1?'duplicate':'duplicates'}`:'dust';
 amount.textContent=I18n.text(`Стоимость: ${cost} ${name}`,`Cost: ${cost} ${materialEn}`);
 material.classList.toggle('insufficient',!limit);
 quantity.value=limit?`${n} / ${limit}`:'—';
 count.disabled=blocked||limit<=1;
 reset.disabled=blocked||n===1;max.disabled=blocked||n>=limit;
 button.disabled=blocked||!limit;
 button.setAttribute('aria-label',button.textContent+' · '+title.textContent+' · '+amount.textContent);
}
function refreshCraft(blocked){
 if(craftRecipes&&!recipeRows.length)buildCraft();
 const stock={dust:state.dust};
 for(const [id,n] of Object.entries(state.owned))if(cards.has(id))stock[id[4]]=(stock[id[4]]||0)+Math.max(0,n-1);
 const active=state.activeBoosts||{}, inventory=state.boostInventory||{};
 for(const entry of recipeRows){
  entry.have=stock[entry.recipe.material]||0;
  const limit=Math.min(craftLimit,Math.floor(entry.have/entry.recipe.cost));
  if(limit!==entry.limit){
   const previous=Number(entry.count.value);
   entry.count.max=Math.max(1,limit);
   entry.count.value=Math.max(1,Math.min(previous,limit));
  }
  entry.limit=limit;
  updateRecipe(entry,blocked);
 }
 for(const {boost,status,button,summary} of inventoryRows){
  const n=inventory[boost]||0, left=active[boost]||0;
  summary.textContent='× '+n;
  summary.parentElement.classList.toggle('depleted',!n&&!left);
  status.textContent=I18n.text(`В запасе: ${n}${arenaRunes.has(boost)?' · Арена ещё не открыта':left?` · Осталось применений: ${left}`:''}`,`In stock: ${n}${arenaRunes.has(boost)?' · Arena not open yet':left?` · Uses left: ${left}`:''}`);
  button.disabled=blocked||!n||!!left||arenaRunes.has(boost);
 }
 const percent=new Intl.NumberFormat(I18n.lang==='en'?'en-GB':'ru-RU',{style:'percent',maximumFractionDigits:2});
 const fmt=bp=>percent.format(bp/10000).replace(/\s+%/,'%');
 const boosted=drawOdds?.boosted;
 const drawBoost=boosted?I18n.text(`Усиленные шансы: легендарная ${fmt(boosted.L)} · мифическая ${fmt(boosted.M)}`,`Boosted odds: legendary ${fmt(boosted.L)} · mythic ${fmt(boosted.M)}`):I18n.text('×1,5 к шансу легендарных и мифических','×1.5 legendary and mythic odds');
 for(const [id,kind,text] of [['drawBoost','draw',drawBoost],['shuffleBoost','shuffle',I18n.text('+1 к мастерству перетасовки','+1 shuffle mastery')]]){
  const el=$(id), left=active[kind]||0;
  el.hidden=!left;if(left)el.textContent=I18n.text(`${text} · Осталось: ${left}`,`${text} · Uses left: ${left}`);
 }
 const chances=$('drawChances');
 chances.replaceChildren();
 if(drawOdds){
  const list=weights=>Object.entries(rarities).map(([r,[label]])=>`${label} ${fmt(weights[r])}`).join(' · ');
  chances.append(node('span',list(drawOdds.base)));
  if(active.draw)chances.append(node('span',I18n.text(`С усилителем (следующие ${active.draw}): `,`With a booster (next ${active.draw}): `)+list(drawOdds.boosted)));
  chances.append(node('span',I18n.text('Внутри редкости шансы карт равны.','All cards of the same rarity are equally likely.')));
 }
 chances.hidden=!drawOdds;
}
const workTabs=['craftSpinTab','craftBoostTab','craftStoreTab'].map(id=>$(id));
for(const tab of workTabs)tab.onclick=()=>{
 if(tab.getAttribute('aria-pressed')==='true')return;
 for(const other of workTabs)other.setAttribute('aria-pressed',String(tab===other));
 $('craftSpinList').hidden=tab!==workTabs[0];
 $('craftBoostList').hidden=tab!==workTabs[1];
 $('craftInventory').parentElement.hidden=tab!==workTabs[2];
 liftIn($(tab.getAttribute('aria-controls')));
};
const lootToggle=node('button',I18n.text('Возможные награды','Possible rewards')+'  ›');
lootToggle.setAttribute('aria-expanded','false');
lootToggle.setAttribute('aria-controls','shuffleLoot');
lootToggle.onclick=()=>{
 const expanded=$('shuffleLoot').classList.toggle('expanded');
 lootToggle.setAttribute('aria-expanded',String(expanded));
 dealIn($('shuffleLoot'),'li');
 for(const li of $('shuffleLoot').children){
  const text=li.querySelector('span');
  text.dataset.short??=text.textContent;
  text.textContent=expanded?li.title:text.dataset.short;
 }
};
$('shuffleLootTitle').replaceChildren(lootToggle);
function refreshShuffle(blocked){
 const now=clock(), wait=Math.ceil(Math.max(0,shuffleReadyAt-now)/60);
 $("shuffleBadge").textContent=!state?"":wait?Math.floor(wait/60)+":"+String(wait%60).padStart(2,"0"):I18n.text("Готово","Ready");
 $('breakInfo').textContent=wait?I18n.text(`Следующая через ${Math.floor(wait/60)} ч ${wait%60} мин.`,`Next in ${Math.floor(wait/60)}h ${wait%60}m.`):I18n.text('Раз в 2 часа  ·  Повторы не нужны','Every 2 hours  ·  No duplicates needed');
 $('break').disabled=blocked||!!wait;
 if(!shuffleMastery)return;
 const expired=now>=shuffleMastery.resetsAt, count=expired?0:shuffleMastery.count, level=expired?1:shuffleMastery.level;
 [...$('masterySteps').children].forEach((step,i)=>{if(i+1===level)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');});
 const boosted=(state.activeBoosts?.shuffle||0)>0, effective=level+Number(boosted);
 $('masteryInfo').textContent=I18n.text(`Сегодня: ${count} · Сброс в 03:00 МСК`,`Today: ${count} · Resets 00:00 UTC`);
 $('masteryTitle').textContent=I18n.text('Мастерство','Mastery')+(boosted?' '+roman(effective):'');
 const {weights}=shuffleMastery, total=Object.values(weights).reduce((sum,weight)=>sum+weight,0);
 for(const [kind,chance] of lootRows){
  const points=kind==='dust'?10000-total*effective:weights[kind]*effective;
  chance.textContent=`${percent.format(points/100)}%`;
 }
}
let shuffleRevealTimer=0;
function hideShuffleReveal(){
 clearTimeout(shuffleRevealTimer);
 const reveal=$('shuffleReveal');
 reveal.hidden=true;reveal.replaceChildren();reveal.style.removeProperty('--reveal-hold');
}
function showShuffleReveal(out,title,extra,cardName){
 hideShuffleReveal();
 const reveal=$('shuffleReveal'), hold=out.rewardCard?5000:3000;
 reveal.dataset.kind=out.bonus||'';
 reveal.style.setProperty('--reveal-hold',`${hold}ms`);
 const copy=node('div',undefined,'shuffle-reveal-copy');
 copy.append(node('span',I18n.text('НАГРАДА','REWARD'),'shuffle-reveal-label'),node('strong',title));
 if(extra)copy.append(node('span',extra,'shuffle-reveal-extra'));
 if(cardName)copy.append(node('b',cardName,'shuffle-reveal-name'));
 const crest=out.rewardCard?cardPortrait(out.rewardCard.id):node('span','✦','shuffle-reveal-mark');
 reveal.append(crest,copy);
 reveal.hidden=false;
 shuffleRevealTimer=setTimeout(hideShuffleReveal,hold+440);
}
function showShuffleReward(out){
 const result=$('breakResult');
 result.dataset.kind=out.bonus||'';
 const isSidePrize=out.rewardCard||out.bonus==='spins';
 const title=out.rewardCard?(out.bonus==='mythic'?I18n.text('Мифическая карта','Mythic card'):I18n.text('Легендарная карта','Legendary card')):
  out.bonus==='spins'?I18n.text('+3 крутки','+3 spins'):I18n.text(`+${out.gain} пыли`,`+${out.gain} dust`);
 const notes=[];
 if(out.rewardCard?.new)notes.push(I18n.text('Новая карта','New card'));
 if(out.bonus==='dust2'||out.bonus==='dust10')notes.push(I18n.text(`${out.baseDust} пыли ×${out.bonus==='dust2'?2:10}`,`${out.baseDust} dust ×${out.bonus==='dust2'?2:10}`));
 // Saved receipts from before the change keep their original dust award on retry.
 if(isSidePrize&&out.gain>0)notes.push(I18n.text(`+${out.gain} пыли по старым правилам`,`+${out.gain} dust under the previous rules`));
 const extra=notes.join(' · ');
 result.replaceChildren(node('strong',title));
 if(extra)result.append(node('div',extra));
 const cardName=out.rewardCard&&cards.get(out.rewardCard.id)[1];
 if(out.rewardCard){
  const {id}=out.rewardCard, card=node('button',cardName);card.type='button';bindDetail(card,id);result.append(card);
 }
 result.hidden=false;
 const onShuffle=targetPane()==='tool-shuffle'&&!$('tool-shuffle').hidden;
 if(onShuffle)showShuffleReveal(out,title,extra,cardName);
 say(onShuffle?'':[title,extra,cardName].filter(Boolean).join(' · '));
}
const collectionPane='tool-collections';
let collectionRenderKey;
const collectionPayout=({influence,coins})=>I18n.text(`+${influence} влияния · +${coins} ${I18n.crowns(coins)}`,`+${influence} influence · +${coins} ${I18n.crowns(coins)}`);
function collectionCard(id,owned){
 const name=cards.get(id)[1];
 const card=node(owned?'button':'div',undefined,`mini-card ${owned?'is-owned':'is-missing'}`);
 card.dataset.r=id[4];
 if(owned){card.type='button';bindDetail(card,id);}
 else card.setAttribute('role','img');
 card.setAttribute('aria-label',I18n.text(`${name} · ${owned?'в коллекции':'не получена'}`,`${name} · ${owned?'owned':'missing'}`));
 card.title=name;
 const image=node('span',undefined,'mini-card-art');
 image.append(media(id,!owned,false,true));
 const mark=node('span',owned?'✓':'◇','mini-card-mark');mark.setAttribute('aria-hidden','true');
 image.append(mark);
 card.append(image,node('span',name,'mini-card-name'));
 return card;
}
const covers={necrophages:'R04',relicts:'R03',winged:'R01',constructs:'C17',beasts:'C21',specters:'C33',velen:'R24'};
const pageSize=6;
let setPage=1, setFilter='all', announcementTimer;
const setPath=()=>location.hash.match(/^#tool-collections\/([a-z-]+)$/)?.[1];
const refreshSets=()=>renderCollections(busy||!!pending||!state);
function claimButton(set,compact){
 const b=node('button',compact?I18n.text('Забрать','Claim'):I18n.text('Забрать награду','Claim reward'),'primary mini-claim');
 b.type='button';
 b.setAttribute('aria-label',I18n.text(`Забрать награду за набор «${set.ru}»`,`Claim reward for ${set.en}`));
 b.onclick=()=>transact('claim-collection',0,1,{collection:set.id});
 return b;
}
function setPanel({set,count,ready}){
 const panel=node('article',undefined,'mini-set');panel.dataset.collection=set.id;
 const title=node('h1',I18n.text(set.ru,set.en));title.id='setTitle';title.tabIndex=-1;
 panel.setAttribute('aria-labelledby',title.id);
 const top=node('div',undefined,'mini-set-top');
 top.append(title,node('span',`${count} / ${set.cards.length}`,'mini-count'));
 const grid=node('div',undefined,'mini-cards');
 grid.append(...set.cards.map(id=>collectionCard(id,qty(id)>0)));
 const footer=node('div',undefined,'mini-set-footer');
 footer.append(node('p',collectionPayout(set),'mini-payout'));
 if(set.claimed){
  const stamp=node('p',I18n.text('✓ Награда получена','✓ Reward claimed'),'mini-stamp');
  stamp.tabIndex=-1;footer.append(stamp);
 }else if(ready)footer.append(claimButton(set,false));
 else footer.append(node('p',I18n.text('Собери все карты набора, чтобы забрать награду.','Collect every card in this set to claim its reward.'),'mini-hint'));
 panel.append(top,grid,footer);
 return panel;
}
function setCover({set,count,ready}){
 const box=node('div',undefined,'set-cover');box.dataset.collection=set.id;
 const link=node('a');link.href='#'+collectionPane+'/'+set.id;
 const preferred=covers[set.id]&&'WIT_'+covers[set.id];
 const id=art.has(preferred)?preferred:set.cards.find(id=>art.has(id));
 if(id){
  const img=new Image();img.alt='';img.decoding='async';img.src=albumArtUrl(id);
  img.onerror=()=>img.remove();link.append(img);
 }
 const progress=node('span',undefined,'collection-progress'),bar=node('span',undefined,'progress-bar'),fill=node('i');
 fill.style.width=100*count/set.cards.length+'%';
 bar.append(fill);progress.append(bar,node('span',`${count} / ${set.cards.length}`));
 link.append(node('strong',I18n.text(set.ru,set.en)),progress);
 if(set.claimed)link.append(node('span',I18n.text('✓ Получено','✓ Claimed'),'claimed-badge'));
 box.append(link);
 if(ready)box.append(claimButton(set,true));
 return box;
}
function pageButton(label,page,description){
 const b=node('button',label);b.type='button';
 b.setAttribute('aria-label',description);
 if(page===setPage)b.setAttribute('aria-current','page');
 b.onclick=()=>{
  if(setPage===page)return;
  setPage=page;refreshSets();
  $('setPages').querySelector('[aria-current]')?.focus({preventScroll:true});
 };
 return b;
}
function renderSetPage(items){
 const query=$('setQuery').value.trim().toLowerCase(), searching=!$('setQuery').hidden;
 const filtered=items.filter(({set,count,ready})=>{
  if(searching)return !query||[set.ru,set.en,...set.cards.map(id=>cards.get(id)[1])].some(label=>label.toLowerCase().includes(query));
  if(setFilter==='ready')return ready;
  if(setFilter==='started')return count>0&&count<set.cards.length;
  return true;
 });
 filtered.sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(a.set.claimed)-Number(b.set.claimed)||b.count/b.set.cards.length-a.count/a.set.cards.length);
 const pages=Math.ceil(filtered.length/pageSize);
 setPage=Math.max(1,Math.min(setPage,pages));
 $('setTotal').textContent=items.length;
 $('setReady').textContent=items.filter(item=>item.ready).length;
 const list=$('collectionsList'),pager=$('setPages'),start=(setPage-1)*pageSize;
 list.replaceChildren(...filtered.slice(start,start+pageSize).map(setCover));
 if(!searching)dealIn(list,'.set-cover');
 const empty=searching?I18n.text('Ничего не найдено','No matches'):setFilter==='ready'?I18n.text('Пока нет наград для получения','No rewards to claim yet'):setFilter==='started'?I18n.text('Пока нет начатых наборов','No sets in progress'):I18n.text('Наборы пока недоступны','Sets unavailable');
 if(!pages)list.append(node('p',empty));
 $('collectionsSummary').textContent=pages?I18n.text(`Наборов: ${filtered.length}. Страница ${setPage} из ${pages}`,`${filtered.length} sets. Page ${setPage} of ${pages}`):empty;
 pager.replaceChildren();pager.hidden=pages<2;
 if(pages<2)return;
 const prev=pageButton('‹',setPage-1,I18n.text('Предыдущая страница','Previous page'));
 const next=pageButton('›',setPage+1,I18n.text('Следующая страница','Next page'));
 prev.disabled=setPage===1;next.disabled=setPage===pages;
 pager.append(prev);
 for(let n=1;n<=pages;n++)pager.append(pageButton(n,n,I18n.text(`Страница ${n}`,`Page ${n}`)));
 pager.append(next);
}
function renderCollections(blocked){
 const sets=state?.collections??[], selected=setPath();
 const key=JSON.stringify([selected,setFilter,setPage,$('setQuery').hidden,$('setQuery').value,
  sets.map(set=>[set.id,set.ru,set.en,set.influence,set.coins,set.claimed,set.cards.map(id=>[id,qty(id)>0,art.has(id)])])]);
 if(key!==collectionRenderKey){
  collectionRenderKey=key;
  const items=sets.map(set=>{
   const count=set.cards.filter(id=>qty(id)>0).length;
   return {set,count,ready:!set.claimed&&count===set.cards.length};
  });
  const current=items.find(item=>item.set.id===selected);
  $('setCatalog').hidden=!!current;
  $('setBack').hidden=$('setDetail').hidden=!current;
  $('setDetail').replaceChildren(...(current?[setPanel(current)]:[]));
  if(!current)renderSetPage(items);
  else liftIn($('setDetail'));
 }
 for(const claim of $(collectionPane).querySelectorAll('.mini-claim'))claim.disabled=blocked;
}
for(const button of $('setFilters').children)button.onclick=()=>{
 setFilter=button.dataset.sets;setPage=1;
 for(const b of $('setFilters').children)b.setAttribute('aria-pressed',String(b===button));
 refreshSets();
};
$('setSearch').onclick=()=>{
 const input=$('setQuery'),open=input.hidden;
 $('setFilters').hidden=open;input.hidden=!open;
 $('setSearch').setAttribute('aria-expanded',String(open));
 $('setSearch').setAttribute('aria-label',open?I18n.text('Закрыть поиск','Close search'):I18n.text('Поиск','Search'));
 $('setSearch').querySelector('svg').toggleAttribute('hidden',open);
 $('setSearch').querySelector('span').hidden=!open;
 input.value='';setPage=1;refreshSets();
 if(open)input.focus();
};
$('setQuery').oninput=()=>{setPage=1;refreshSets();};
$('setQuery').onkeydown=e=>{
 if(e.key==='Escape'){$('setSearch').click();$('setSearch').focus();}
 if(e.key==='Enter')e.target.blur();
};
function celebrateCollection(reward,op,fromNavigation,replayed){
 if(!reward||reward.id!==op.collection)return;
 const text=I18n.text('Награда получена: ','Reward claimed: ')+collectionPayout(reward);
 if(activePane!==collectionPane||targetPane()!==collectionPane||navigation!==fromNavigation){if(!replayed)say(text);return;}
 renderCollections(true);
 const panel=[...$(collectionPane).querySelectorAll('[data-collection]')].find(el=>el.dataset.collection===reward.id&&el.offsetWidth);
 $('collectionAnnouncement').textContent=text;
 clearTimeout(announcementTimer);
 announcementTimer=setTimeout(()=>{$('collectionAnnouncement').textContent='';},3200);
 panel?.querySelector('.mini-stamp')?.focus({preventScroll:true});
 if(panel&&!motion.matches)panel.classList.add('mini-celebrate');
}
function updateDrawControls(total,blocked){
 const price=size=>Math.max(0,size-total);
 for(const option of drawSize.options){
  const cost=price(Number(option.value));
  const label='×'+option.value;
  const message=cost?`${cost} ${I18n.crowns(cost)}`:I18n.text('Без крон','No crowns');
  const text=`${label} · ${message}`;
  if(option.textContent!==text)option.textContent=text;
  if(option.disabled!==(cost>state.coins))option.disabled=cost>state.coins;
 }
 // A change in balance can make a previously selected pack unaffordable.
 if(drawSize.selectedOptions[0]?.disabled)drawSize.value='1';
 const cost=price(Number(drawSize.value)),missing=cost-state.coins;
 const note=missing>0?I18n.text(`Не хватает ${missing} ◉`,`Need ${missing} more ◉`)
  :cost?`${cost} ${I18n.crowns(cost)}`
  :total>state.freeSpins?I18n.text(`Доступно: ${total}`,`Available: ${total}`):'';
 $('drawCost').textContent=note;
 $('drawCost').hidden=!note;
 $('drawAmount').textContent='×'+drawSize.value;
 drawNow.disabled=blocked||missing>0;
 drawSize.disabled=blocked||total+state.coins<1;
}
let rewardStart=null;
function refresh(){
 if(!state)return;
 const left=state.freeSpins, spins=state.spins??0, rewardSpins=state.rewardSpins??0, blocked=busy||!!pending;
 const total=left+spins+rewardSpins;
 $('totalSpins').textContent=total;
 $('influence').textContent=state.influence??0;
 for(const [id,wallet] of [['coins','walletCoins'],['dust','walletDust']]){
  const field=$(id),value=state[id].toLocaleString(I18n.locale);
  if(field.dataset.balance===value)continue;
  if(rewardStart&&state[id]>rewardStart[id])continue;
  Effects.finishPayouts();
  field.dataset.balance=value;
  field.textContent=$(wallet).textContent=value;
  if(!main.inert)accent(field,[{color:'#ffdc91',transform:'translateY(-3px)'},{transform:'none'}],360);
 }
 const freeMinutes=Math.ceil(Math.max(0,state.freeNextAt-clock())/60);
 $('free').textContent=I18n.text(`Бесплатные крутки: ${left} / 5`,`Free spins: ${left} / 5`);
 $('freeTimer').textContent=left===5?I18n.text('Запас полный · +1 каждые 3 часа','Full · +1 every 3 hours'):freeMinutes?I18n.text(`Следующая через ${Math.floor(freeMinutes/60)} ч ${freeMinutes%60} мин`,`Next in ${Math.floor(freeMinutes/60)}h ${freeMinutes%60}m`):I18n.text('Обновляем крутки…','Refilling spins…');
 $('testSpins').textContent=I18n.text(`Тестовые крутки: ${spins}`,`Test spins: ${spins}`);
 if(testPanel)testPanel.hidden=!canGrantSpins;
 for(const b of grants)b.disabled=blocked||!canGrantSpins;
 updateDrawControls(total,blocked);
 $('clearCollection').disabled=blocked||!canGrantSpins||!Object.keys(state.owned).length;
 $('resetShuffle').disabled=blocked||!canGrantSpins||shuffleReadyAt<=clock();
 $('clearDust').disabled=blocked||!canGrantSpins||!state.dust;
 $('renewBoard').disabled=blocked||!canGrantSpins;
 $('grantAllCards').disabled=blocked||!canGrantSpins||catalog.every(([id])=>qty(id)>0);
 if(activePane===collectionPane)renderCollections(blocked);
 refreshShuffle(blocked);refreshCraft(blocked);HuntUI.render(blocked);
 $('retry').hidden=!pending||busy;SeasonUI.block(blocked);
}
const panes=['home','album','tool-shuffle','tool-craft','tool-quests','tool-rank',collectionPane,'profile','glory','pack','detail','battle','hunt',...SettingsUI.screens];
const rarityRank=new Map(rarityGroups.map(([r],i)=>[r,i]));
let activePane=null, activeDetail=null, transition=null, navigation=0, hasPack=false, stopScene=null;
const main=document.querySelector('main'), pageStamp=crypto.randomUUID();
const detailTriggers=(pane,id)=>[...$(pane).querySelectorAll('[data-card-id]')].filter(b=>b.dataset.cardId===id);
// Settle a running sequence when Telegram goes into the background or reduced motion turns on.
function settleMotion(){
 if(!document.hidden&&!motion.matches&&!motion.lite)return;
 Effects.stop();
 stopScene?.();
 transition?.cancel();
}
document.addEventListener('visibilitychange',settleMotion);
systemMotion.addEventListener?.('change',settleMotion);
const returnFromDetail=()=>{if(targetPane()==='detail')history.back();};
// The router restores the card's source after it is visible, not during history traversal.
if('scrollRestoration' in history)history.scrollRestoration='manual';
function targetPane(){
 const id=location.hash.slice(1);
 if(setPath())return collectionPane;
 if(/^profile(?:\/[0-9a-f]{24})?$/.test(id))return 'profile';
 if(id==='detail')return history.state?.cardView?.stamp===pageStamp?'detail':'home';
 return panes.includes(id)&&(id!=='pack'||hasPack)?id:'home';
}
function go(id){
 if(location.hash!==`#${id}`)history.pushState(id==='profile'?{profileFrom:targetPane()}:null,'',`#${id}`);
 return route();
}
// Commit the route immediately. Only the incoming pane moves, never the dock.
function dockIndex(pane){
 const parent={hunt:'battle',glory:'battle','tool-quests':'battle',[collectionPane]:'album',pack:'home','tool-shuffle':'home'};
 return [...document.querySelectorAll('nav a')].findIndex(a=>a.hash==='#'+(parent[pane]??pane));
}
async function route(){
 ++navigation;
 transition?.cancel();
 const id=targetPane();
 if(id==='home'&&['#pack','#detail'].includes(location.hash))history.replaceState(null,'','#home');
 const returning=activeDetail?.from===id?activeDetail:null;
 Effects.stop();
 const opening=id==='detail'&&history.state.cardView.from===activePane?history.state.cardView:null;
 const trip=Effects.capture(returning||opening,!!returning);
 if(activePane!==id){
  // Only the automatic handoff to a pack or fight carries the pending reward.
  if(!((activePane==='home'&&id==='pack')||(activePane==='battle'&&id==='hunt')))rewardStart=null;
  stopScene?.();
  if(activePane==='home'&&drawSize.value!=='1'){drawSize.value='1';refresh();}
  if(activePane===collectionPane){
   $('collectionAnnouncement').textContent='';
   $(collectionPane).querySelectorAll('.mini-celebrate').forEach(panel=>panel.classList.remove('mini-celebrate'));
  }
 }
 if(id!=='tool-shuffle')hideShuffleReveal();
 const previous=activePane;
 const from=dockIndex(previous),to=dockIndex(id);
 if(returning&&(id==='home'||id==='pack'))$(id).classList.add('draw-resumed');
 activeDetail=id==='detail'?history.state.cardView:null;
 if(activeDetail)renderDetail(activeDetail.id);
 main.classList.toggle('viewing-card',id==='detail');
 for(const p of panes)$(p).hidden=p!==id;
 activePane=id;
 document.body.dataset.pane=id;
 $('purse').open=false;
 if(!main.inert&&previous&&previous!==id){
  const dx=from>=0&&to>=0?Math.sign(to-from)*13:0;
  Effects.drift(Math.sign(dx));
  const start=id==='detail'?'translateY(12px) scale(.965)':dx?'translateX('+dx+'px)':'translateY(7px)';
  if(!trip)transition=accent($(id),[{opacity:.28,transform:start},{opacity:1,transform:'none'}],id==='detail'?285:205);
 }
 for(const [i,a] of document.querySelectorAll('nav a').entries()){
  if(i===to)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 }
 for(const a of document.querySelectorAll('.album-tabs a')){
  if(a.hash==='#'+id)a.setAttribute('aria-current','page');
  else a.removeAttribute('aria-current');
 }
 if(id==='album')album();
 if(previous!==id&&!returning){
  if(id==='tool-quests')dealIn($(id),'.daily-task,.job-poster');
  if(id==='settings')dealIn($(id),'.settings-group,.premium-banner');
  if(id==='battle')dealIn($('battleDeck'),'.battle-slot');
  if(id==='home')liftIn($('stage'));
 }
 if(id===collectionPane)renderCollections(busy||!!pending||!state);
 void SeasonUI.open(id);
 SettingsUI.open(id);
 if(id==='pack'&&$('notice').querySelector('.notice-link'))say('');
 if(id==='home'&&!clearConfirm.open&&!dustConfirm.open)tg?.BackButton?.hide();else tg?.BackButton?.show();
 gameScroll.scrollTop=returning?.top??0;
 if(trip){
  Effects.transfer(trip);
  if(opening)liftIn($('detail').querySelector('.card-view-copy'));
 }
 if(activeDetail)$('detailTitle').focus({preventScroll:true});
 if(!main.inert&&id===collectionPane&&!returning)($('setTitle')||$('collections-title')).focus({preventScroll:true});
 if(!main.inert&&SettingsUI.screens.includes(id)&&!returning)$(`${id}-title`).focus({preventScroll:true});
 if(returning)detailTriggers(id,returning.id)[returning.index]?.focus({preventScroll:true});
}
function table(prefix){
 return {face:$(`${prefix}face`),holder:$(`${prefix}card`),stage:$(`${prefix}stage`),label:$(`${prefix}newCardPanel`),rarity:$(`${prefix}drawRarity`)};
}
function resetTable({face,holder,stage,label,rarity}){
 stage.querySelector('.reveal-fx')?.remove();
 stage.closest('section').classList.remove('draw-resumed');
 face.hidden=true;face.inert=true;face.replaceChildren();face.removeAttribute('data-r');
 label.hidden=true;rarity.textContent='';rarity.parentElement.classList.remove('shown');stage.removeAttribute('data-r');holder.classList.remove('open');
}
async function flip(entry,{face,holder,stage,label,rarity},pane){
 // Mount the inert face before turning; backface culling hides it until the edge.
 paint(face,entry.id,true);face.setAttribute('aria-hidden','true');face.hidden=false;
 if(!motion.matches)await waitForFrame(face.querySelector('img'));
 let turn,frame,exposed=false;
 const visible=()=>!$(pane).hidden&&targetPane()===pane;
 const expose=()=>{
  if(exposed)return;
  const r=entry.id[4];
  exposed=true;stage.dataset.r=r;
  rarity.textContent=I18n.text(`Выпала ${rarities[r][0].toLowerCase()}`,`${rarities[r][0]} card drawn`);
  label.hidden=!entry.new;rarity.parentElement.classList.add('shown');
  if(visible()&&!document.hidden){DrawSound.reveal(r);Effects.reveal(stage,r);}
 };
 try{
  if(!document.hidden&&!motion.matches&&visible()&&holder.animate){
   // A brief lift, edge-on reveal, then a weighted landing. The sound follows the actual edge.
   const duration=motion.lite?345:({C:680,R:760,E:840,L:940,M:1000})[entry.id[4]]||760;
   stage.style.setProperty('--turn-time',duration+'ms');
   const pose=(angle,lift,depth,tilt)=>`translate3d(0,${lift}px,${depth}px) rotateZ(${tilt}deg) rotateY(${angle}deg)`;
   turn=holder.animate([
    {transform:pose(0,0,0,0),easing:'ease-out'},
    {offset:.17,transform:pose(-7,-4,14,-1.5),easing:'cubic-bezier(.52,0,.82,.54)'},
    {offset:.5,transform:pose(90,-13,45,2),easing:'cubic-bezier(.18,.48,.27,1)'},
    {offset:.84,transform:pose(183,-2,9,-.6),easing:'ease-in-out'},
    {transform:pose(180,0,0,0)}
   ],{duration,fill:'both'});
   stopScene=()=>turn.cancel();
   stage.classList.add('turning');
   const watchEdge=()=>{
    if(turn.effect.getComputedTiming().progress>=0.5)expose();
    else frame=requestAnimationFrame(watchEdge);
   };
   frame=requestAnimationFrame(watchEdge);
   await turn.finished.catch(()=>{});
  }
 }finally{
  stopScene=null;cancelAnimationFrame(frame);holder.classList.add('open');turn?.cancel();stage.classList.remove('turning');
  expose();face.removeAttribute('aria-hidden');face.inert=false;
 }
}
async function reveal(out){
 const list=out.cards;
 if(list.length===1){
  const [entry]=list;
  await flip(entry,table(''),'home');
  return;
 }
 const featured=list.reduce((best,{id},i)=>rarityRank.get(id[4])<rarityRank.get(list[best].id[4])?i:best,0);
 const scene=table('pack-');
 resetTable(scene);
 $('packTitle').textContent=I18n.text(`Результаты ×${list.length}`,`Results ×${list.length}`);
 $('packRest').hidden=true;
 $('packGrid').replaceChildren(...list.flatMap(({id,new:isNew},i)=>{
  if(i===featured)return [];
  const item=node('div',undefined,'pack-entry');item.append(tile(id,false,true));
  if(isNew){const slot=node('div',undefined,'pack-new-slot');slot.append(node('span',I18n.text('Новая','New'),'new-card-label'));item.append(slot);}
  return [item];
 }));
 $('summary').textContent=I18n.text(`Новых карт: ${out.newCount} из ${list.length}`,`New cards: ${out.newCount} of ${list.length}`);
 hasPack=true;
 say('');
 if(targetPane()==='home')await go('pack');
 try{await flip(list[featured],scene,'pack');}
 finally{
  $('packRest').hidden=false;
  dealIn($('packGrid'),'.pack-entry',9);
  if(targetPane()!=='pack'){
   const link=node('a',I18n.text(`Смотреть результаты ×${list.length}`,`View results ×${list.length}`),'notice-link');link.href='#pack';$('notice').replaceChildren(link);
  }
 }
}

async function shuffleDeck(){
 const scene=$('shuffleScene');
 if($('tool-shuffle').hidden||targetPane()!=='tool-shuffle'||motion.matches||document.hidden||!scene.animate)return;
 if(motion.lite){liftIn(scene.querySelector('.shuffle-stack'));return;}
 const jobs=[],timers=[];
 const play=(el,frames,options)=>jobs.push(el.animate(frames,options));
 const cue=(ms,name)=>timers.push(setTimeout(()=>DrawSound.cue(name),ms));
 const cancel=()=>{jobs.forEach(job=>job.cancel());timers.forEach(clearTimeout);};
 stopScene=cancel;
 try{
  // Animate the five displayed cards in place. Both ends use the exact resting fan geometry.
  const spread=Math.min(88,scene.clientWidth*.215);
  for(const [i,card] of scene.querySelectorAll('.shuffle-stack i').entries()){
   const side=i%2?1:-1;
   const rest=getComputedStyle(card).transform;
   const pose=(x,y,depth,roll,yaw)=>`perspective(640px) translate3d(${x}px,${y}px,${depth}px) rotateY(${yaw}deg) rotateZ(${roll}deg)`;
   const pile=pose(0,0,i*2,0,0);
   play(card,[
    {transform:rest,easing:settleEase},
    {offset:.18,transform:pile,easing:'ease-in-out'},
    {offset:.37,transform:pose(side*spread,-14+i*3,20+i*3,side*9,-side*20),easing:'ease-in'},
    {offset:.53,transform:pose(0,-6,26-i*4,0,0),easing:'ease-out'},
    {offset:.66,transform:pose(-side*spread*.78,-9+i*2,i*4,-side*6,side*15),easing:'ease-in'},
    {offset:.77,transform:pile,easing:settleEase},
    {transform:rest}
   ],{duration:1380,delay:i*28,fill:'backwards'});
  }
  play($('shuffleRing'),[{opacity:0,transform:'scale(.65)'},{opacity:.55,offset:.48},{opacity:0,transform:'scale(1.08)'}],{duration:980,delay:140});
  play($('shuffleContact'),[{opacity:0},{offset:.27,opacity:.8},{opacity:0,transform:'scale(1.2)'}],{duration:360,delay:1080});
  cue(60,'shuffle-lift');cue(415,'shuffle-orbit');cue(710,'paper');cue(1020,'paper');cue(1170,'shuffle-fan');
  await Promise.allSettled(jobs.map(job=>job.finished));
 }finally{cancel();stopScene=null;}
}

async function craftAtBench(id,quantity){
 const recipe=craftRecipes[id], title=craftTitle(recipe,quantity);
 const onBench=()=>targetPane()==='tool-craft'&&!$('tool-craft').hidden;
 const overlay=$('craftOverlay'), table=$('craftBench'), hammer=$('craftHammer'), bag=$('craftBag'), stack=$('craftStack'), air=$('craftParticles'), item=$('craftItem');
 const receipt=recipeRows.find(row=>row.id===id)?.receipt;
 const confirm=()=>{if(receipt)receipt.textContent=I18n.text(`Создано: ${title}`,`Crafted: ${title}`);};
 if(!onBench()){confirm();say(I18n.text(`Создано: ${title}`,`Crafted: ${title}`));return;}
 say('');
 if(document.hidden||motion.matches||motion.lite||!table.animate){confirm();DrawSound.cue('forge-ready');return;}
 item.hidden=true;overlay.hidden=false;
 const tempo=.75;
 const jobs=[], timers=[], epoch=document.timeline.currentTime, duration=1890, strikes=[815,1165,1515];
 const animate=(el,frames,options)=>{
  const a=el.animate(frames,{...options,duration:options.duration*tempo,delay:(options.delay||0)*tempo});jobs.push(a);if(epoch!=null)a.startTime=epoch;a.finished.catch(()=>{});return a;
 };
 const cleanup=()=>{jobs.forEach(a=>a.cancel());timers.forEach(clearTimeout);air.replaceChildren();};
 stopScene=cleanup;
 for(const [i,ms] of strikes.entries())timers.push(setTimeout(()=>DrawSound.cue('hammer',i),ms*tempo));
 try{
  const dust=recipe.material==='dust';
  const at=(ms,frame)=>({...frame,offset:ms/duration});
  const pose=(x,y,angle,scale=1)=>`translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`;
  if(dust){
   const pour=pose(-58,-49,115);
   animate(bag,[at(0,{opacity:0,transform:pose(-125,-32,-12)}),at(165,{opacity:1,transform:pose(-65,-45,-6)}),at(310,{opacity:1,transform:pour}),at(555,{opacity:1,transform:pour}),at(735,{opacity:0,transform:pose(-128,-35,38)}),at(duration,{opacity:0})],{duration,fill:'both'});
   for(let i=0;i<17;i++){
    const grain=node('i',undefined,'bench-dust');air.append(grain);
    const start=320+12*i, theta=i*2.4, ring=.24+(i%7)*.12;
    const x=Math.cos(theta)*21*ring, y=Math.sin(theta)*11*ring;
    const frames=[at(0,{opacity:0}),at(start,{opacity:0,transform:pose(-40,-40,0)}),at(start+16,{opacity:1,transform:pose(-36,-35,15)}),at(start+145,{opacity:1,transform:pose(x,y,i*35)})];
    for(const [idx,ms] of strikes.entries()){
     const f=1-idx*.24;
     frames.push(at(ms,{opacity:1,transform:pose(x*f,y*f,i*35)}),at(ms+55,{opacity:1,transform:pose(x*(f+.3),y*f-7-i%6,i*51)}),at(ms+135,{opacity:idx===2?0:1,transform:pose(x*(f-.24),y*(f-.24),i*35,idx===2?.2:1)}));
    }
    frames.push(at(duration,{opacity:0}));animate(grain,frames,{duration,fill:'both'});
   }
  }else{
   const first=strikes[0];
   animate(stack,[at(0,{opacity:0,transform:pose(-140,0,-8)}),at(155,{opacity:1,transform:pose(-95,0,-8)}),at(455,{opacity:1,transform:pose(0,0,0),easing:'ease-out'}),at(first,{opacity:1,transform:pose(0,0,0)}),at(first+70,{opacity:0,transform:pose(0,0,0,.65)}),at(duration,{opacity:0})],{duration,fill:'both'});
   for(let i=0;i<14;i++){
    const bit=node('i',undefined,'bench-scrap');bit.dataset.r=recipe.material;air.append(bit);
    const theta=i*2.4, x=Math.cos(theta)*(24+i%6*6), y=Math.sin(theta)*(12+i%5*5);
    const frames=[at(0,{opacity:0}),at(first,{opacity:0,transform:pose(0,0,i*32,.65)}),at(first+52,{opacity:1,transform:pose(x*.86,y*.75-10,i*64)}),at(first+145,{opacity:1,transform:pose(x,y,i*72)})];
    for(const [idx,ms] of strikes.entries())if(idx){
     const f=idx===1?1:.55;
     frames.push(at(ms,{opacity:1,transform:pose(x*f,y*f,i*72)}),at(ms+56,{opacity:1,transform:pose(x*f*.8,y*f-10,i*72+19)}),at(ms+145,{opacity:idx===2?0:1,transform:pose(x*(f-.45),y*(f-.45),i*72,idx===2?.2:1)}));
    }
    frames.push(at(duration,{opacity:0}));animate(bit,frames,{duration,fill:'both'});
   }
  }
  const rest='translate(66px,15px) rotate(-49deg)', raised='translate(62px,-32px) rotate(-60deg)', hit='translate(34px,-4px) rotate(-96deg)';
  const motionFrames=[at(0,{transform:rest})];
  for(const ms of strikes)motionFrames.push(at(ms-205,{transform:raised,easing:'cubic-bezier(.72,0,.9,.42)'}),at(ms,{transform:hit,easing:'ease-out'}),at(ms+105,{transform:raised}));
  motionFrames.push(at(duration,{transform:rest}));
  const finish=animate(hammer,motionFrames,{duration,fill:'both'});
  const impact=$('craftImpact');
  for(const [i,ms] of strikes.entries()){
   animate(impact,[
    {opacity:.88+i*.06,transform:'scale(.42,.6)'},{offset:.23,opacity:.68,transform:'scale(.86)'},
    {opacity:0,transform:'scale(1.27,1.12)'}
   ],{duration:290,delay:ms,easing:'ease-out'});
   animate(table,[{transform:'translateY(0)'},{offset:.12,transform:'translateY(2px)'},{offset:.32,transform:'translateY(-1px)'},{transform:'translateY(0)'}],{duration:145,delay:ms});
  }
  const spread=Math.min(102,table.clientWidth*.31);
  for(const [idx,ms] of strikes.entries())for(let i=0;i<12;i++){
   const ember=i>=8, spark=node('i',undefined,ember?'bench-ember':'bench-spark');air.append(spark);
   const theta=ember?(i-8+.4)*Math.PI/4:(i+.35)*Math.PI/8;
   const x=Math.cos(theta)*spread*(.57+i%5*.11+idx*.09), y=-Math.sin(theta)*(35+i%7*6+idx*6);
   const turn=-theta*180/Math.PI;
   animate(spark,[
    {transform:`translate(0,0) rotate(${turn}deg) scale(.62)`,opacity:1},
    {offset:.54,transform:`translate(${x*.72}px,${y}px) rotate(${turn}deg) scale(${ember?1:.83})`,opacity:.84},
    {transform:`translate(${x}px,${y+(ember?22:7)}px) rotate(${turn}deg) scale(.2)`,opacity:0}
   ],{duration:(ember?332:235)+i%4*10,delay:ms+(ember?23:0),easing:'cubic-bezier(.2,.6,.25,1)'});
  }
  await finish.finished;
 }catch{}finally{
  cleanup();confirm();
  if(onBench()&&!motion.matches&&!document.hidden){
   item.dataset.kind=recipe.boost||'spins';
   item.replaceChildren(craftIcon(item.dataset.kind),node('small',I18n.text('СОЗДАНО','CRAFTED')),node('b',title));item.hidden=false;
   DrawSound.cue('forge-ready');
   await new Promise(resolve=>{
    const hold=setTimeout(resolve,560);
    stopScene=()=>{clearTimeout(hold);resolve();};
   });
  }else say(I18n.text(`Создано: ${title}`,`Crafted: ${title}`));
  overlay.hidden=true;stopScene=null;
 }
}

// A background read must never overwrite a newer operation's state.
let operationVersion=0;
async function sync(){
 if(!state||busy||syncing)return;
 const version=operationVersion;
 syncing=true;
 try{const out=await api('state');if(version===operationVersion){accept(out);refresh();if(!$('album').hidden)album();}}
 catch(e){if(version===operationVersion&&e.status===401){state=null;canGrantSpins=false;if(testPanel)testPanel.hidden=true;for(const b of [drawNow,drawSize,...testerButtons,$('break')])b.disabled=true;if(activePane===collectionPane)renderCollections(true);say(e.message);}}
 finally{syncing=false;}
}
const huntActions=new Set(['take-contract','save-deck','start-hunt','strike','auto-hunt']);
async function transact(kind,size,quantity=1,params){
 if(!state||busy)return;
 if(pending&&kind)return;
 if(!pending){pending={kind,op:crypto.randomUUID(),size,season:state.season,...(kind==='craft'?{quantity}:{}),...params};remember();}
 operationVersion++;
 busy=true;refresh();
 const op=pending, fromNavigation=navigation;
 const before={coins:state.coins,dust:state.dust,season:state.season};
 if(op.kind==='draw'){if(op.size===1)resetTable(table(''));DrawSound.play();}
 if(op.kind!=='edit-profile')DrawSound.prepareQuest();
 if(op.kind==='break'||op.kind==='craft'||huntActions.has(op.kind))DrawSound.unlock();
 if(op.kind==='break'){hideShuffleReveal();$('breakResult').hidden=true;}
 say('');
 let conflict=false;
 try{
  const {kind:action,...payload}=op;
  const out=await api(action,payload);
  const prior=state.fight;
  accept(out);
  if(!out.replayed&&before.season===state.season&&fromNavigation===navigation&&
     !motion.matches&&!motion.lite&&!document.hidden&&(state.coins>before.coins||state.dust>before.dust)){
   rewardStart=before;
  }
  pending=null;remember();
  if(!['strike','auto-hunt','edit-profile'].includes(op.kind))HuntUI.showRewards(out.questRewards);
  if(huntActions.has(op.kind))await HuntUI.apply(out,op,prior,fromNavigation);
  else if(op.kind==='edit-profile'){SeasonUI.saved(out.profileIdentity);say(I18n.text('Профиль сохранён.','Profile saved.'));}
  else if(op.kind==='draw'){SettingsUI.drawRecorded();await reveal(out);}
  else if(op.kind==='craft')await craftAtBench(out.crafted,out.craftedQuantity??1);
  else if(op.kind==='activate-boost')say(I18n.text(`Активировано: ${boostInfo[out.activated][0]}`,`Activated: ${boostInfo[out.activated][0]}`));
  else if(op.kind==='grant')say(I18n.text(`Начислено тестовых круток: ${out.granted}`,`Test spins granted: ${out.granted}`));
  else if(op.kind==='claim-collection')celebrateCollection(out.collectionReward,op,fromNavigation,out.replayed);
  else if(op.kind==='test-grant-all')say(I18n.text(`Добавлено карт: ${out.cardsGranted}`,`Cards added: ${out.cardsGranted}`));
  else if(op.kind==='clear-collection'){
   resetTable(table(''));resetTable(table('pack-'));
   hasPack=false;$('packRest').hidden=true;$('packGrid').replaceChildren();
   if(location.hash==='#pack')await route();
   say(I18n.text(`Коллекция очищена · удалено видов карт: ${out.removed}`,`Collection cleared · card types removed: ${out.removed}`));
  } else if(op.kind==='reset-shuffle'){
   hideShuffleReveal();$('breakResult').hidden=true;
   say(I18n.text('Таймер перетасовки сброшен.','Shuffle timer reset.'));
  }else if(op.kind==='clear-dust')say(I18n.text(`Пыль обнулена · удалено: ${out.dustRemoved}`,`Dust cleared · removed: ${out.dustRemoved}`));
  else if(op.kind==='renew-board')say(I18n.text('На доске новый комплект объявлений.','New notices are up on the board.'));
  else {
   try{await shuffleDeck();}catch{} // A visual failure must not undo a confirmed operation.
   if(targetPane()==='tool-shuffle')DrawSound.cue('shuffle-ready',!!out.bonus);
   showShuffleReward(out);
  }
 }catch(e){
  if(!pending)say(I18n.text('Операция сохранена, но результат не удалось показать.','The operation was saved, but its result could not be displayed.'));
  else if(e.status===400||e.status===409){conflict=e.status===409;pending=null;remember();say(e.message);}
  else say(e.status===401?I18n.text('Открой игру заново. Запрос сохранён.','Reopen the game. Your request was saved.'):I18n.text('Ответ не получен. Повтори тот же запрос: двойного списания не будет.','No response was received. Retry the same request; you will not be charged twice.'));
 }finally{
  const payout=rewardStart;
  rewardStart=null;busy=false;refresh();
  if(!$('album').hidden)album();
  if(payout)Effects.reward(payout,activePane);
 }
 if(conflict)sync();
}
function sound(){ $('sound').setAttribute('aria-checked',String(DrawSound.enabled)); }
$('sound').onclick=()=>{DrawSound.toggle();if(DrawSound.enabled)DrawSound.unlock();sound();};sound();
drawSize.onchange=refresh;
drawNow.onclick=()=>transact('draw',Number(drawSize.value));
for(const b of grants)b.onclick=()=>{if(canGrantSpins)transact('grant',Number(b.dataset.grant));};
for(const [id,dialog,action] of [['clearCollection',clearConfirm,'clear-collection'],['clearDust',dustConfirm,'clear-dust']]){
 $(id).onclick=()=>{dialog.returnValue='';dialog.showModal();tg?.BackButton?.show();};
 dialog.addEventListener('close',()=>{
  if(targetPane()==='home')tg?.BackButton?.hide();
  if(canGrantSpins&&dialog.returnValue==='clear')transact(action,0);
 });
}
$('grantAllCards').onclick=()=>{if(canGrantSpins)transact('test-grant-all',0);};
$('renewBoard').onclick=()=>{if(canGrantSpins)transact('renew-board',0);};
$('resetShuffle').onclick=()=>{if(canGrantSpins)transact('reset-shuffle',0);};
$('break').onclick=()=>transact('break',0);$('retry').onclick=()=>transact();
document.addEventListener('click',e=>{if(!$('purse').contains(e.target))$('purse').open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('purse').open=false;});
main.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"]');
 if(!link||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();go(link.hash.slice(1));
});
window.addEventListener('hashchange',route);window.addEventListener('focus',sync);
setInterval(()=>{if(!busy)refresh();if((state?.freeNextAt&&clock()>=state.freeNextAt)||state?.board?.resetsAt<=clock()||seasonEndsAt<=clock())sync();},5000);
$('detailBack').onclick=returnFromDetail;
tg?.BackButton?.onClick(()=>{if(clearConfirm.open)clearConfirm.close('cancel');else if(dustConfirm.open)dustConfirm.close('cancel');else if($('deckPicker').open)$('deckPicker').close();else if(['hunt','glory'].includes(targetPane()))go('battle');else if(targetPane()===collectionPane)go(setPath()?collectionPane:'album');else if(targetPane()==='profile')go($('profileBack').hash.slice(1));else if(targetPane()==='detail')returnFromDetail();else if(SettingsUI.screens.slice(1).includes(targetPane()))go('settings');else go('home');});
Effects.bind();
HuntUI.bind();
SettingsUI.bind();

function gameStyleReady(signal){
 const style=$('gameStyle');
 if(style.media==='all')return Promise.resolve();
 if(style.dataset.failed)return Promise.reject(new Error('game stylesheet unavailable'));
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{
   style.removeEventListener('load',ready);style.removeEventListener('error',failed);
   signal.removeEventListener('abort',failed);
  };
  const ready=()=>{cleanup();resolve();};
  const failed=()=>{cleanup();reject(new Error('game stylesheet unavailable'));};
  style.addEventListener('load',ready);style.addEventListener('error',failed);
  signal.addEventListener('abort',failed,{once:true});
 });
}
async function optionalStartup(promise,fallback,ms){
 let timer;
 try{return await Promise.race([promise.catch(()=>fallback),new Promise(resolve=>{timer=setTimeout(resolve,ms,fallback);})]);}
 finally{clearTimeout(timer);}
}
async function firstScreenArt(){
 const pane=$(activePane), images=[...pane.querySelectorAll('img')].filter(img=>{
  const box=img.getBoundingClientRect();return box.width>0&&box.height>0&&box.bottom>0&&box.top<innerHeight;
 });
 const hasBack=activePane==='home'||activePane==='tool-shuffle';
 const back=hasBack?new Image():null;
 if(back){back.src='/art/mobile/wolf.webp';images.push(back);}
 // Wait only for images in the first viewport. Failed or slow art keeps its styled placeholder.
 await optionalStartup(Promise.allSettled(images.map(img=>{
  img.loading='eager';return img.decode();
 })),null,250);
}
(async()=>{
 if(!grimBoot.start())return;
 const {signal}=grimBoot;
 try{
  tg?.ready();tg?.expand();
  // Keep drags inside the game instead of resizing the Telegram sheet.
  if(tg?.isVersionAtLeast?.('7.7'))tg.disableVerticalSwipes?.();
  const artRequest=api('art',undefined,signal).catch(()=>null);
  const [session]=await Promise.all([api('session',local?{}:{initData:tg?.initData||''},signal),gameStyleReady(signal)]);
  if(signal.aborted)return;
  key=`grimdeck.pending.${session.player}`;
  try{pending=JSON.parse(sessionStorage.getItem(key));}catch{}
  const [out,images]=await Promise.all([api('state',undefined,signal),optionalStartup(artRequest,null,400)]);
  if(signal.aborted)return;
  art=new Set(images??[]);accept(out);refresh();await route();
  if(!images)void artRequest.then(late=>{
   if(signal.aborted||!late)return;
   art=new Set(late);warmAlbum();refresh();
   if(activePane==='album')album();
   if(activeDetail)renderDetail(activeDetail.id);
  }).catch(()=>{});
  say(pending?I18n.text('Предыдущий запрос не завершён. Можно повторить.','The previous request did not finish. You can retry it.'):'');
  $('localMode').hidden=!local;
  await firstScreenArt();
  if(signal.aborted)return;
  grimBoot.show(main);
 }catch(e){grimBoot.fail(e.status?e.message:undefined);}
})();
