'use strict';
// Decorative effects never own game state or delay a transaction.
const Effects=(()=>{
 const full=()=>!document.hidden&&!motion.matches&&!motion.lite&&!!Element.prototype.animate;
 let flight,sky,scrollOrigin;
 const payouts=new Map();
 function stop(){
  flight?.cancel();
  sky?.cancel();
  finishPayouts();
  for(const fx of document.querySelectorAll('.reveal-fx'))fx.remove();
 }
 function drift(direction){
  if(full()&&direction)sky=$('valleyAir').animate([{transform:'translateX('+direction*14+'px)'},{transform:'none'}],{duration:640,easing:settleEase});
 }

 // Measure the source before changing panes. A detached copy bridges the two scroll positions.
 function portrait(view,detail){
  if(detail)return $('detailArt').firstElementChild;
  const trigger=detailTriggers(view.from,view.id)[view.index];
  return trigger?.querySelector('.card-portrait,.mini-card-art');
 }
 function visibleRect(el){
  const box=el?.getBoundingClientRect();
  if(!box?.width||!box.height||box.bottom<=0||box.top>=gameScroll.getBoundingClientRect().bottom)return;
  return box;
 }
 function capture(view,returning){
  if(!view||!full())return;
  const source=portrait(view,returning),start=visibleRect(source);
  if(!start)return;
  return {view,returning,start,source};
 }
 function transfer({view,returning,start,source}){
  const target=portrait(view,!returning),end=visibleRect(target);
  if(!end||!full())return;
  const options={duration:returning?225:270,easing:'cubic-bezier(.22,.72,.24,1)'};
  const offset='translate3d('+(start.left-end.left)+'px,'+(start.top-end.top)+'px,0) scale('+(start.width/end.width)+','+(start.height/end.height)+')';
  // Open the real reading view directly. Only the return needs a layer outside
  // the grid, where the destination tile clips its contents.
  let actor=target;
  if(returning){
   actor=source.cloneNode(true);
   actor.className='card-portrait traveling-card';
   actor.setAttribute('aria-hidden','true');
   Object.assign(actor.style,{left:end.left+'px',top:end.top+'px',width:end.width+'px',height:end.height+'px'});
   document.body.append(actor);
   target.style.visibility='hidden';
  }else{
   const preview=source.querySelector('.media img'),image=target.querySelector('.media img');
   if(preview?.naturalWidth&&image&&!image.complete){
    const underlay=preview.cloneNode();
    underlay.loading='eager';
    image.before(underlay);
    image.addEventListener('load',()=>{
     if(image.decode)image.decode().then(()=>underlay.remove(),()=>{});
     else underlay.remove();
    },{once:true});
   }
  }
  scrollOrigin=gameScroll.scrollTop;
  const move=flight=actor.animate([{transform:offset},{transform:'none'}],options);
  const finish=()=>{
   if(returning){actor.remove();target.style.removeProperty('visibility');}
   if(flight===move)flight=null;
  };
  move.finished.then(finish,finish);
 }
 function bind(){
  gameScroll.addEventListener('scroll',()=>{
   if(gameScroll.scrollTop!==scrollOrigin)flight?.cancel();
   finishPayouts();
  },{passive:true});
  window.addEventListener('resize',stop);
 }

 // Only a fresh reveal creates these elements. Revisiting a card never repeats the burst.
 // Draw the marks as paths so mobile WebViews don't need a Runic font.
 const runes=['M3 17V1L10 5 3 10 11 17','M2 17L11 7 6 1 1 7 10 17','M6 17V1M1 3L6 9 11 3','M1 2L11 16M11 2L1 16'];
 function rune(index){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 12 18');
  path.setAttribute('d',runes[index%runes.length]);
  svg.append(path);
  return svg;
 }
 function reveal(stage,r){
  if(!full()||r==='C')return;
  const layer=node('div',undefined,'reveal-fx');
  layer.setAttribute('aria-hidden','true');
  if(r==='M'){
   const seal=node('div',undefined,'arcane-seal');
   for(let i=0;i<3;i++){
    const square=node('i');square.style.rotate=(i*30)+'deg';seal.append(square);
   }
   layer.append(seal);
  }
  if(r==='L')layer.append(node('i',undefined,'gilded-rim'));
  const count={R:4,E:8,L:10,M:12}[r];
  for(let i=0;i<count;i++){
   const side=i%2?1:-1,fraction=(Math.floor(i/2)+.5)/(count/2);
   const spark=node('i',undefined,'mote');
   if(r==='E')spark.append(rune(i));
   Object.assign(spark.style,{left:(side<0?'0':'100%'),top:(fraction*94)+'%',animationDelay:(i%5*47)+'ms'});
   spark.style.setProperty('--out',side*(22+i*13%39)+'px');
   layer.append(spark);
  }
  stage.append(layer);
  setTimeout(()=>layer.remove(),1550);
 }

 // Use the same icons as the wallet. Cap the particle count even for a large reward.
 function payout(id,start,end,source){
  const field=$(id),icon=field.previousElementSibling;
  const a=visibleRect(source),b=visibleRect(icon);
  if(!a||!b||!full()||end<=start)return;
  const x=a.left+a.width/2,y=a.top+a.height*.3;
  const dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
  const jobs=[];
  for(let i=0;i<Math.min(4,end-start);i++){
   const token=icon.cloneNode(true);
   token.removeAttribute('id');
   token.querySelector('defs')?.remove();
   token.classList.add('flying-token');
   token.setAttribute('aria-hidden','true');
   Object.assign(token.style,{left:x+'px',top:y+'px'});
   document.body.append(token);
   const arc=(i%2?-1:1)*(24+i*7);
   const job=token.animate([
    {opacity:0,transform:'scale(.4)'},
    {offset:.22,opacity:1,transform:'translate('+arc+'px,-18px) scale(1.16)'},
    {offset:.6,transform:'translate('+(dx*.46+arc)+'px,'+(dy*.55)+'px) scale(1)'},
    {opacity:1,transform:'translate('+dx+'px,'+dy+'px) scale(.7)'}
   ],{duration:535,delay:45*i,easing:'ease-in-out',fill:'backwards'});
   jobs.push({token,job});
  }
  const epoch=performance.now();
  let frame,shown=start;
  const finish=()=>{
   cancelAnimationFrame(frame);
   for(const {token,job} of jobs){job.cancel();token.remove();}
   field.textContent=shortBalance(end);
   payouts.delete(id);
  };
  function count(now){
   const t=Math.min(1,Math.max(0,(now-epoch-410)/285));
   const value=start+Math.floor((end-start)*t);
   if(value!==shown){shown=value;field.textContent=shortBalance(value);}
   if(t<1){frame=requestAnimationFrame(count);return;}
   finish();
   accent(icon,[{transform:'scale(1.19)'},{transform:'none'}],255);
  }
  payouts.set(id,finish);
  field.textContent=shortBalance(start);
  frame=requestAnimationFrame(count);
 }
 function reward(before,pane){
  if(!full()||pane!==targetPane())return;
  const source=({
   'tool-shuffle':$('shuffleScene'),'tool-collections':document.querySelector('.mini-celebrate .mini-stamp'),
   hunt:$('huntOutcome'),home:$('card'),pack:$('pack-card'),'tool-craft':$('tool-craft').querySelector('.craft-list:not([hidden])')
  })[pane];
  if(!source)return;
  for(const id of ['coins','dust'])if(state[id]>before[id])payout(id,before[id],state[id],source);
 }
 function finishPayouts(){for(const finish of payouts.values())finish();}
 return {bind,stop,drift,capture,transfer,reveal,reward,finishPayouts};
})();
