'use strict';
// Decorative effects never own game state or delay a transaction.
const Effects=(()=>{
 const full=()=>!document.hidden&&!motion.matches&&!motion.lite&&!!Element.prototype.animate;
 let flight,hold,sky,scrollOrigin,heldCard;
 const payouts=new Map();
 function stop(){
  flight?.cancel();
  sky?.cancel();
  release();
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
  const copy=source.cloneNode(true);
  copy.querySelector('.mini-card-mark')?.remove();
  copy.className='card-portrait traveling-card';
  copy.setAttribute('aria-hidden','true');
  const image=copy.querySelector('img');
  if(image)image.loading='eager';
  return {view,returning,start,copy};
 }
 function transfer(snapshot){
  const {view,returning,start,copy}=snapshot;
  const target=portrait(view,!returning),end=visibleRect(target);
  if(!end||!full())return;
  Object.assign(copy.style,{left:end.left+'px',top:end.top+'px',width:end.width+'px',height:end.height+'px'});
  // Keep the already decoded thumbnail under the full portrait on slow connections.
  const preview=copy.querySelector('.media img'),image=target.querySelector('.media img');
  if(!returning&&preview&&image&&!image.complete){
   const underlay=preview.cloneNode();
   underlay.loading='eager';
   image.before(underlay);
   image.addEventListener('load',()=>underlay.remove(),{once:true});
  }
  document.body.append(copy);
  const offset='translate('+(start.left-end.left)+'px,'+(start.top-end.top)+'px) scale('+(start.width/end.width)+','+(start.height/end.height)+')';
  const options={duration:returning?300:385,easing:'cubic-bezier(.2,.74,.22,1)'};
  const fade=target.animate([{opacity:0},{offset:.78,opacity:0},{opacity:1}],options);
  scrollOrigin=gameScroll.scrollTop;
  const move=flight=copy.animate([{transform:offset,opacity:1},{offset:.82,opacity:1},{transform:'none',opacity:0}],options);
  const finish=()=>{fade.cancel();copy.remove();if(flight===move)flight=null;};
  move.finished.then(finish,finish);
 }

 // Keep ordinary taps and native vertical scrolling. The browser cancels a hold when a pan starts.
 function release(){
  if(!hold)return;
  clearTimeout(hold.timer);cancelAnimationFrame(hold.frame);
  hold.el.classList.remove('tilting');
  hold.el.style.removeProperty('--pitch');
  hold.el.style.removeProperty('--yaw');
  hold.el.style.removeProperty('--shine');
  hold=null;
 }
 function tilt(){
  const {el,box,x,y}=hold;
  const unit=v=>Math.max(-1,Math.min(1,v*2-1));
  const dx=unit((x-box.left)/box.width),dy=unit((y-box.top)/box.height);
  el.style.setProperty('--pitch',(-dy*8)+'deg');
  el.style.setProperty('--yaw',(dx*10)+'deg');
  el.style.setProperty('--shine',(50+dx*38+dy*10)+'%');
  el.classList.add('tilting');
  hold.frame=0;
 }
 function bind(){
  gameScroll.addEventListener('pointerdown',event=>{
   release();heldCard=null;
   if(!full()||!event.isPrimary||event.button!==0||flight)return;
   const el=event.target.closest('#detailArt .card-portrait,.front .card-portrait,.tile .card-portrait');
   if(!el||el.closest('[inert]'))return;
   hold={el,box:el.getBoundingClientRect(),id:event.pointerId,x:event.clientX,y:event.clientY};
   hold.timer=setTimeout(()=>{
    heldCard=el.closest('[data-card-id]');
    tilt();
   },185);
  });
  // The click synthesized on release must not open a card the player was just tilting.
  gameScroll.addEventListener('click',event=>{
   if(event.detail&&heldCard?.contains(event.target)){
    event.preventDefault();event.stopPropagation();
   }
   heldCard=null;
  },true);
  window.addEventListener('pointermove',event=>{
   if(!hold||event.pointerId!==hold.id)return;
   hold.x=event.clientX;hold.y=event.clientY;
   if(hold.el.classList.contains('tilting')&&!hold.frame)hold.frame=requestAnimationFrame(tilt);
  },{passive:true});
  for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,release);
  gameScroll.addEventListener('scroll',()=>{release();if(gameScroll.scrollTop!==scrollOrigin)flight?.cancel();finishPayouts();},{passive:true});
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
   field.textContent=end.toLocaleString(I18n.locale);
   payouts.delete(id);
  };
  function count(now){
   const t=Math.min(1,Math.max(0,(now-epoch-410)/285));
   const value=start+Math.floor((end-start)*t);
   if(value!==shown){shown=value;field.textContent=value.toLocaleString(I18n.locale);}
   if(t<1){frame=requestAnimationFrame(count);return;}
   finish();
   accent(icon,[{transform:'scale(1.19)'},{transform:'none'}],255);
  }
  payouts.set(id,finish);
  field.textContent=start.toLocaleString(I18n.locale);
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
