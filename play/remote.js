/* משחק משותף בקישור — צד המטפל.
   מוסיפים לכל משחק שורה אחת לפני הקוד של המשחק:  <script src="remote.js"></script>
   המשחק משודר כוידאו לילד, והלחיצות של הילד מגיעות למשחק כאילו המטפל לחץ. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const SIG=Q.get('sig');                       // שרת היכרות מקומי לבדיקות בלבד
const CS=document.currentScript;
// tab = משתפים את כל הלשונית (רואים הכול, גם כפתורים וחלונות). canvas = רק הציור של המשחק, בלי חלון אישור
let MODE=(Q.get('rpmode')||(CS&&CS.dataset&&CS.dataset.mode)||'tab');
// המשחק רץ בתוך מסגרת בגודל קבוע (1280×720), כדי שאצל הילד הוא תמיד יראה גדול ושלם — גם כשהמטפל מקטין את החלון
let TOPOK=false;try{TOPOK=window.parent===window;}catch(e){}
const INNER=!TOPOK&&Q.has('rpinner');              // אנחנו המשחק שבתוך המסגרת
const FRAME=!!(CS&&CS.dataset&&CS.dataset.frame==='1'); // אנחנו המסגרת
if(!INNER&&!FRAME&&TOPOK&&MODE==='tab'&&!Q.has('noframe')){
  const f=(location.pathname.split('/').pop()||'').replace(/[^A-Za-z0-9_.-]/g,'');
  if(/^[A-Za-z0-9_-]+\.html$/.test(f)){
    try{document.documentElement.style.visibility='hidden';}catch(e){}
    const u=new URL('frame.html',location.href);u.search=location.search;u.searchParams.set('g',f);u.hash=location.hash;
    location.replace(u.href);return;
  }
}
const GW=()=>{if(!FRAME)return window;const f=document.getElementById('gf');return f&&f.contentWindow;};
const GAME=()=>{try{const w=GW();return w&&w.__rpGame;}catch(e){return null;}};
const HOST=()=>{try{return INNER?window.parent.__rpHost:window.__rpHost;}catch(e){return null;}};
function boxRect(){const b=document.getElementById('box');return b?b.getBoundingClientRect():null;}
let cropped=false;
let capMode='';                               // מה שבפועל עובד עכשיו
let tabAudio=false;
let ICE=null,linkKey='',HCT=new Set(),HICE='';
function hrep(o){try{o.turn=(ICE||[]).some(x=>x.username)?1:0;o.side='host';fetch('https://games-relay.itamarlaor-587.workers.dev/?j='+encodeURIComponent(JSON.stringify(o)),{cache:'no-store'}).catch(()=>{});}catch(e){}}
const OUT_W=1280, FPS=30, BITRATE=2000000;

/* ---------- צלילים: כל מה שמתנגן במשחק נשלח גם לילד ---------- */
const AUD=new Map();                          // הקשר שמע -> יעד שידור
const origConnect=AudioNode.prototype.connect;
function sinkFor(ctx){let d=AUD.get(ctx);if(!d){try{d=ctx.createMediaStreamDestination();AUD.set(ctx,d);}catch(e){return null;}
  // צליל חדש נוצר אחרי שהילד כבר מחובר: מחדשים את השידור כדי שיכלול אותו
  setTimeout(()=>{try{if(window.RemotePlay&&window.RemotePlay._renew)window.RemotePlay._renew();}catch(e){}},50);}return d;}
AudioNode.prototype.connect=function(dest,...rest){
  const r=origConnect.call(this,dest,...rest);
  try{if(dest instanceof AudioDestinationNode){const s=sinkFor(dest.context);if(s)origConnect.call(this,s);}}catch(e){}
  return r;
};

/* ---------- עזרים ---------- */
function peerOpts(){
  const o={config:{iceServers:ICE,iceTransportPolicy:window.RP_NET&&RP_NET.forceRelay()?'relay':'all'},debug:0};
  if(SIG){const [h,p]=SIG.split(':');Object.assign(o,{host:h,port:+p||9000,path:'/',secure:false});}
  return o;
}
function rid(){const a='abcdefghjkmnpqrstuvwxyz23456789';let s='';const b=crypto.getRandomValues(new Uint8Array(6));for(const x of b)s+=a[x%a.length];return s;}
function el(t,css,txt){const e=document.createElement(t);if(css)e.style.cssText=css;if(txt!=null)e.textContent=txt;return e;}

/* ---------- אזור המשחק: הקנבס הגדול ביותר וכל מה שמעליו ---------- */
function region(){
  if(capMode==='tab'){if(FRAME&&cropped){const b=boxRect();if(b)return b;}return{left:0,top:0,width:innerWidth,height:innerHeight,right:innerWidth,bottom:innerHeight};}
  let best=null,ba=0;
  for(const c of document.querySelectorAll('canvas')){if(c===comp||c===mark)continue;const r=c.getBoundingClientRect();const a=r.width*r.height;if(a>ba){ba=a;best=r;}}
  return best;
}

/* ---------- ציור משולב לשידור ---------- */
let comp=null,cctx=null,mark=null,mctx=null,stream=null,raf=0,lastDraw=0;
const ME={x:-1,y:-1,t:0}, KID={x:-1,y:-1,t:0,down:false,taps:[]};
function startComposite(){
  const r=region(); if(!r) return null;
  comp=document.createElement('canvas');
  comp.width=OUT_W; comp.height=Math.round(OUT_W*r.height/r.width/2)*2;
  cctx=comp.getContext('2d');
  const loop=()=>{
    raf=requestAnimationFrame(loop);
    const tn=performance.now(); if(tn-lastDraw<1000/FPS-4) return; lastDraw=tn;
    const R=region(); if(!R) return;
    const sx=comp.width/R.width, sy=comp.height/R.height;
    cctx.fillStyle=getComputedStyle(document.body).backgroundColor||'#000';
    cctx.fillRect(0,0,comp.width,comp.height);
    for(const c of document.querySelectorAll('canvas')){
      if(c===comp||c===mark)continue;
      const q=c.getBoundingClientRect(); if(q.width<2||q.height<2)continue;
      if(getComputedStyle(c).display==='none'||getComputedStyle(c).visibility==='hidden')continue;
      try{cctx.drawImage(c,(q.left-R.left)*sx,(q.top-R.top)*sy,q.width*sx,q.height*sy);}catch(e){}
    }
    // תיבות טקסט (למשל שם) מצוירות גם הן, כדי שהילד יראה אותן
    for(const inp of document.querySelectorAll('input,textarea')){
      const cs=getComputedStyle(inp);if(cs.display==='none'||cs.visibility==='hidden'||inp.type==='hidden')continue;
      if(inp.closest('.rp-p'))continue;
      const q=inp.getBoundingClientRect();if(q.width<4||q.height<4)continue;
      const x=(q.left-R.left)*sx,y=(q.top-R.top)*sy,w=q.width*sx,h=q.height*sy,rad=Math.min(h/2,(parseFloat(cs.borderTopLeftRadius)||0)*sy);
      const bw=(parseFloat(cs.borderTopWidth)||0)*sy;
      cctx.save();cctx.beginPath();cctx.roundRect?cctx.roundRect(x,y,w,h,rad):cctx.rect(x,y,w,h);
      cctx.fillStyle=cs.backgroundColor;cctx.fill();if(bw){cctx.lineWidth=bw;cctx.strokeStyle=cs.borderTopColor;cctx.stroke();}
      const txt=inp.value||inp.placeholder||'';const fsz=(parseFloat(cs.fontSize)||16)*sy;
      cctx.font=cs.fontWeight+' '+fsz+'px '+cs.fontFamily;cctx.fillStyle=inp.value?cs.color:'#c9a9b6';cctx.textAlign='center';cctx.textBaseline='middle';cctx.direction='rtl';
      cctx.fillText(txt,x+w/2,y+h/2,w-2*bw-8);cctx.restore();
    }
    // הסמן של המטפל, כדי שהילד יראה לאן מצביעים
    if(performance.now()-ME.t<4000&&ME.x>=R.left&&ME.x<=R.right&&ME.y>=R.top&&ME.y<=R.bottom){
      const x=(ME.x-R.left)*sx,y=(ME.y-R.top)*sy;
      cctx.save();cctx.globalAlpha=.85;cctx.lineWidth=5;cctx.strokeStyle='#fff';cctx.fillStyle='rgba(65,140,255,.55)';
      cctx.beginPath();cctx.arc(x,y,16,0,7);cctx.fill();cctx.stroke();cctx.restore();
    }
    drawKidMark(R);
  };
  loop();
  const vs=comp.captureStream(FPS);
  const tracks=[...vs.getVideoTracks()];
  try{tracks[0].contentHint='motion';}catch(e){}
  for(const d of AUD.values())for(const t of d.stream.getAudioTracks())tracks.push(t);
  return new MediaStream(tracks);
}
function ensureAudioTracks(){if(!stream||tabAudio)return;for(const d of AUD.values())for(const t of d.stream.getAudioTracks())if(!stream.getTrackById(t.id))stream.addTrack(t);}

/* ---------- שיתוף הלשונית (כמו בזום, אבל רק המשחק) ---------- */
async function startTab(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia)throw new Error('nosupport');
  const ms=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:{ideal:FPS,max:FPS},width:{max:1920},height:{max:1080}},
    audio:{suppressLocalAudioPlayback:false,echoCancellation:false,noiseSuppression:false,autoGainControl:false},
    preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude',systemAudio:'exclude',monitorTypeSurfaces:'exclude'});
  const vt=ms.getVideoTracks()[0];
  const ds=vt&&vt.getSettings?vt.getSettings().displaySurface:'browser';
  if(!vt||(ds&&ds!=='browser')){for(const t of ms.getTracks())t.stop();throw new Error('notab');}
  try{vt.contentHint='motion';}catch(e){}
  cropped=false;
  if(FRAME&&window.CropTarget&&vt.cropTo){try{await vt.cropTo(await CropTarget.fromElement(document.getElementById('box')));cropped=true;}catch(e){}}
  vt.addEventListener('ended',()=>{if(stream&&stream.getVideoTracks()[0]===vt&&state!=='off'){setState('paused');panel&&(panel.style.display='block');}});
  tabAudio=ms.getAudioTracks().length>0;
  const tracks=[vt,...ms.getAudioTracks()];
  if(!tabAudio)for(const d of AUD.values())for(const t of d.stream.getAudioTracks())tracks.push(t);
  return new MediaStream(tracks);
}
/* ---------- הפנים של המטפל בעיגול קטן אצל הילד (בלי קול) ---------- */
let cam=null,camBusy=false;
function camWanted(){try{return localStorage.getItem('rp-cam')!=='0';}catch(e){return true;}}
async function startCam(){
  if(cam||camBusy||!camWanted()||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return;
  camBusy=true;
  try{
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:320},height:{ideal:240},frameRate:{ideal:15,max:20},facingMode:'user'}});
    if(state==='off'||!camWanted()){for(const t of s.getTracks())t.stop();return;}
    cam=s;const t=s.getVideoTracks()[0];try{t.contentHint='motion';}catch(e){}
    showMe(s);
    t.addEventListener('ended',()=>{if(cam===s){cam=null;render();}});
    if(pc&&conn&&conn.open)makeOffer(true);
  }catch(e){}finally{camBusy=false;render();}
}
function stopCam(){hideMe();if(!cam)return;const s=cam;cam=null;for(const t of s.getTracks())t.stop();
  if(pc)for(const x of pc.getSenders())if(x.track&&s.getTrackById(x.track.id)){try{pc.removeTrack(x);}catch(e){}}
  if(pc&&conn&&conn.open)makeOffer(true);}
/* העיגול מופיע גם אצל המטפל, באותו מקום ובאותו גודל שהילד רואה. המטפל יכול לגרור אותו, ולחיצה מגדילה או מקטינה */
let me=null,meV=null,meSmall=false;
function meLoad(){try{const o=JSON.parse(localStorage.getItem('rp-me')||'null');if(o&&typeof o.x==='number')return o;}catch(e){}return null;}
function area(){if(FRAME){const b=boxRect();if(b)return b;}return{left:0,top:0,width:innerWidth,height:innerHeight};}
function meSize(){const A=area();return Math.round(Math.min(A.height*(meSmall?0.13:0.24),A.width*(meSmall?0.18:0.3)));}
function mePlace(x,y){const w=meSize(),A=area();me.style.width=me.style.height=w+'px';
  x=Math.max(A.left,Math.min(A.left+A.width-w,x));y=Math.max(A.top,Math.min(A.top+A.height-w,y));me.style.left=x+'px';me.style.top=y+'px';}
function meFromSaved(L){const A=area(),w=meSize();mePlace(A.left+L.x*A.width-w/2,A.top+L.y*A.height-w/2);}
function meSave(){try{const r=me.getBoundingClientRect(),A=area();localStorage.setItem('rp-me',JSON.stringify({x:(r.left+r.width/2-A.left)/A.width,y:(r.top+r.height/2-A.top)/A.height,s:meSmall?1:0}));}catch(e){}sendMe();}
function sendMe(){if(!me||!conn||!conn.open||capMode==='tab')return;const R=region();if(!R)return;const r=me.getBoundingClientRect();
  conn.send({t:'cp',x:+((r.left-R.left)/R.width).toFixed(4),y:+((r.top-R.top)/R.height).toFixed(4),w:+(r.width/R.width).toFixed(4)});}
function showMe(s){
  if(!me){
    me=el('div','position:fixed;z-index:99997;border-radius:50%;overflow:hidden;border:4px solid #fff;box-shadow:0 6px 20px rgba(0,0,0,.45);background:#000;cursor:grab;touch-action:none;box-sizing:border-box');
    me.className='rp-me';me.title='אפשר לגרור. לחיצה מגדילה או מקטינה';
    meV=el('video','width:100%;height:100%;object-fit:cover;pointer-events:none');meV.muted=true;meV.playsInline=true;meV.autoplay=true;
    me.appendChild(meV);document.body.appendChild(me);
    const L=meLoad();meSmall=!!(L&&L.s);const w=meSize(),A=area();
    if(L)meFromSaved(L);else mePlace(A.left+A.width-w-16,A.top+A.height-w-16);
    let d=null,moved=false;
    me.addEventListener('pointerdown',e=>{if(!e.isTrusted)return;e.preventDefault();e.stopPropagation();const r=me.getBoundingClientRect();d={dx:e.clientX-r.left,dy:e.clientY-r.top,x0:e.clientX,y0:e.clientY};moved=false;try{me.setPointerCapture(e.pointerId);}catch(_){}});
    me.addEventListener('pointermove',e=>{if(!d)return;e.stopPropagation();if(Math.abs(e.clientX-d.x0)+Math.abs(e.clientY-d.y0)>8)moved=true;if(moved)mePlace(e.clientX-d.dx,e.clientY-d.dy);});
    const up=e=>{if(!d)return;e.stopPropagation();d=null;if(!moved){const r=me.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;meSmall=!meSmall;const w=meSize();mePlace(cx-w/2,cy-w/2);}meSave();};
    me.addEventListener('pointerup',up);me.addEventListener('pointercancel',up);
    for(const t of ['mousedown','mouseup','click'])me.addEventListener(t,e=>{if(e.isTrusted)e.stopPropagation();});
  }
  meV.srcObject=s;meV.play().catch(()=>{});me.style.display='block';sendMe();
}
function hideMe(){if(me){me.style.display='none';if(meV)meV.srcObject=null;}if(conn&&conn.open)conn.send({t:'cp',off:1});}
addEventListener('resize',()=>setTimeout(()=>{if(!me||me.style.display==='none')return;const r=me.getBoundingClientRect();const L=meLoad();
  if(L)meFromSaved(L);else mePlace(r.left,r.top);sendMe();},30));
let markRaf=0;
function markLoop(){cancelAnimationFrame(markRaf);const f=()=>{markRaf=requestAnimationFrame(f);if(capMode!=='tab')return;drawKidMark(region(),true);};f();}

/* ---------- סימון של הילד על המסך של המטפל ---------- */
function makeMark(){
  mark=el('canvas','position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:99998');
  document.body.appendChild(mark);mctx=mark.getContext('2d');
}
function drawKidMark(R,withMe){
  if(!mark)return;
  const w=innerWidth,h=innerHeight;if(mark.width!==w||mark.height!==h){mark.width=w;mark.height=h;}
  mctx.clearRect(0,0,w,h);
  const now=performance.now();
  // בשיתוף לשונית הסמן של המטפל לא נראה בוידאו, אז מציירים עיגול כחול קטן כשהילד מחובר
  if(withMe&&conn&&conn.open&&now-ME.t<4000){mctx.save();mctx.globalAlpha=.8;mctx.lineWidth=3;mctx.strokeStyle='#fff';mctx.fillStyle='rgba(65,140,255,.45)';mctx.beginPath();mctx.arc(ME.x,ME.y,11,0,7);mctx.fill();mctx.stroke();mctx.restore();}
  KID.taps=KID.taps.filter(t=>now-t.t<600);
  for(const t of KID.taps){const k=(now-t.t)/600;mctx.save();mctx.globalAlpha=1-k;mctx.lineWidth=6;mctx.strokeStyle='#ff8a00';mctx.beginPath();mctx.arc(t.x,t.y,18+40*k,0,7);mctx.stroke();mctx.restore();}
  if(now-KID.t<4000&&KID.x>=0){
    mctx.save();mctx.lineWidth=5;mctx.strokeStyle='#fff';mctx.fillStyle=KID.down?'rgba(255,138,0,.85)':'rgba(255,138,0,.55)';
    mctx.beginPath();mctx.arc(KID.x,KID.y,KID.down?20:16,0,7);mctx.fill();mctx.stroke();mctx.restore();
  }
}
addEventListener('pointermove',e=>{if(e.isTrusted){ME.x=e.clientX;ME.y=e.clientY;ME.t=performance.now();}},true);
addEventListener('pointerdown',e=>{if(e.isTrusted){ME.x=e.clientX;ME.y=e.clientY;ME.t=performance.now();}},true);

/* ---------- הלחיצות של הילד נכנסות למשחק ---------- */
let kidTarget=null,kidCap=null,KD=false;
// משחקים שתופסים את האצבע (גרירה) — עבור האצבע של הילד מדמים את זה בעצמנו
const KID_PID=77,oSet=Element.prototype.setPointerCapture,oRel=Element.prototype.releasePointerCapture,oHas=Element.prototype.hasPointerCapture;
Element.prototype.setPointerCapture=function(id){if(id===KID_PID){kidCap=this;return;}return oSet.call(this,id);};
Element.prototype.releasePointerCapture=function(id){if(id===KID_PID){if(kidCap===this)kidCap=null;return;}return oRel.call(this,id);};
Element.prototype.hasPointerCapture=function(id){if(id===KID_PID)return kidCap===this;return oHas.call(this,id);};
function ours(t){return !!(t&&t.closest&&t.closest('.rp-b,.rp-p,.rp-me'));}
function fire(type,x,y){
  const R=region();if(!R)return;
  const cx=R.left+x*R.width, cy=R.top+y*R.height;
  KID.x=cx;KID.y=cy;KID.t=performance.now();
  if(type==='d')KID.taps.push({x:cx,y:cy,t:performance.now()});
  KID.down=type==='d'?true:(type==='u'?false:KID.down);
  if(type==='d'&&document.elementsFromPoint(cx,cy).some(e=>e.closest&&e.closest('.rp-b,.rp-p')))return; // הכפתורים של המטפל
  let gx=cx,gy=cy;
  if(FRAME){const B=boxRect(),w=GW();if(!B||!w)return;gx=(cx-B.left)/B.width*w.innerWidth;gy=(cy-B.top)/B.height*w.innerHeight;
    if(type==='d'&&(gx<0||gy<0||gx>w.innerWidth||gy>w.innerHeight))return;
    gx=Math.max(0,Math.min(w.innerWidth-1,gx));gy=Math.max(0,Math.min(w.innerHeight-1,gy));}
  const G=GAME();if(G)G.dispatch(type,gx,gy);
}
function dispatch(type,cx,cy){
  const hit=document.elementsFromPoint(cx,cy).find(e=>!ours(e))||null; // מתחת לעיגול של המטפל — ישר למשחק
  let t=(kidCap&&kidCap.isConnected)?kidCap:((type==='m'&&kidTarget&&KD)?kidTarget:hit);
  if(!t)return;
  if(type==='d'&&ours(t))return;               // הילד לא יכול ללחוץ על הכפתורים של המטפל
  if(type!=='d'&&ours(t)&&!kidTarget)return;
  const base={bubbles:true,cancelable:true,composed:true,clientX:cx,clientY:cy,screenX:cx,screenY:cy,pointerId:KID_PID,pointerType:'mouse',isPrimary:false,view:window};
  if(type==='d'){
    kidCap=null;
    kidTarget=t;KD=true;
    t.dispatchEvent(new PointerEvent('pointerdown',{...base,button:0,buttons:1}));
    t.dispatchEvent(new MouseEvent('mousedown',{...base,button:0,buttons:1}));
    if(t.tagName==='INPUT'||t.tagName==='TEXTAREA'){try{t.focus();}catch(e){}}
  }else if(type==='m'){
    t.dispatchEvent(new PointerEvent('pointermove',{...base,button:-1,buttons:KD?1:0}));
    t.dispatchEvent(new MouseEvent('mousemove',{...base,buttons:KD?1:0}));
  }else if(type==='u'){
    const down=kidTarget;KD=false;kidTarget=null;
    t.dispatchEvent(new PointerEvent('pointerup',{...base,button:0,buttons:0}));
    t.dispatchEvent(new MouseEvent('mouseup',{...base,button:0,buttons:0}));
    const cap=kidCap;kidCap=null;
    if(cap)try{cap.dispatchEvent(new PointerEvent('lostpointercapture',{...base}));}catch(e){}
    const ct=hit||t;
    if(down&&!ours(ct)&&(down===ct||down.contains(ct)||ct.contains(down)))ct.dispatchEvent(new MouseEvent('click',{...base,button:0}));
    else if(down&&cap&&down===cap&&(cap===ct||cap.contains(ct)))cap.dispatchEvent(new MouseEvent('click',{...base,button:0}));
  }
}

/* ---------- מקלדת של הילד ---------- */
function isText(e){return e&&((e.tagName==='INPUT'&&!/^(button|checkbox|radio|range|color|file|submit|reset|image)$/i.test(e.type))||e.tagName==='TEXTAREA'||e.isContentEditable);}
function typeInto(e,txt,del){
  if(!isText(e)||e.readOnly||e.disabled)return;
  if(e.isContentEditable){if(del)document.execCommand('delete');else document.execCommand('insertText',false,txt);return;}
  let a=e.selectionStart,b=e.selectionEnd;if(a==null){a=b=e.value.length;}
  let v=e.value;
  if(del){if(a===b&&a>0)a--;v=v.slice(0,a)+v.slice(b);}else{v=v.slice(0,a)+txt+v.slice(b);a+=txt.length;}
  if(!del&&e.maxLength>0&&v.length>e.maxLength)return;
  const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value');setter&&setter.set?setter.set.call(e,v):(e.value=v);
  try{e.setSelectionRange(a,a);}catch(_){}
  e.dispatchEvent(new InputEvent('input',{bubbles:true,data:del?null:txt,inputType:del?'deleteContentBackward':'insertText'}));
}
function keyIn(m){
  const k=String(m.key||'').slice(0,20),code=String(m.code||'').slice(0,20);if(!k)return;
  const ae=document.activeElement;
  const tgt=ae&&ae!==document.body&&!ours(ae)?ae:document;
  const o={key:k,code,bubbles:true,cancelable:true,composed:true,shiftKey:!!m.s,ctrlKey:false,altKey:false,metaKey:false,repeat:!!m.r};
  if(m.e==='up'){tgt.dispatchEvent(new KeyboardEvent('keyup',o));return;}
  const ok=tgt.dispatchEvent(new KeyboardEvent('keydown',o));
  if(!ok)return;
  if(k.length===1){tgt.dispatchEvent(new KeyboardEvent('keypress',o));typeInto(tgt,k,false);}
  else if(k==='Backspace')typeInto(tgt,'',true);
  else if(k==='Enter'&&tgt.tagName==='INPUT'&&tgt.form){try{tgt.form.requestSubmit();}catch(_){}}
}
function textIn(m){const e=document.activeElement;if(typeof m.s!=='string')return;if(m.del){for(let i=0;i<Math.min(50,+m.del||1);i++)typeInto(e,'',true);}else typeInto(e,m.s.slice(0,200),false);}
function kbNow(){return isText(document.activeElement)&&!ours(document.activeElement);}
function kbReport(){const h=HOST();if(h)h.kb(kbNow());}
addEventListener('focusin',()=>setTimeout(kbReport,0),true);addEventListener('focusout',()=>setTimeout(kbReport,0),true);
// הצד של המשחק: מה שהמטפל (או המסגרת) קורא לו
window.__rpGame={dispatch,keyIn,textIn,kb:kbNow};
if(INNER){
  // הסמן של המטפל בתוך המשחק — מדווחים למסגרת כדי שתצייר אותו לילד
  const mv=e=>{if(!e.isTrusted)return;const h=HOST();if(h)h.me(e.clientX/innerWidth,e.clientY/innerHeight);};
  addEventListener('pointermove',mv,true);addEventListener('pointerdown',mv,true);
  try{document.title&&window.parent.postMessage({rpTitle:document.title},location.origin);}catch(e){}
  return; // בתוך המסגרת אין חיבור ואין כפתורים — הכול אצל המסגרת
}
/* ---------- הצד של המטפל ---------- */
let kbOn=false;
function setKb(on){on=!!on;if(on!==kbOn){kbOn=on;conn&&conn.send({t:'kb',on:on?1:0});}}
function kbState(){const G=GAME();setKb(G&&G.kb());}
window.__rpHost={kb:setKb,me(x,y){const B=FRAME?boxRect():null;if(!B)return;ME.x=B.left+x*B.width;ME.y=B.top+y*B.height;ME.t=performance.now();}};

/* ---------- חיבור ---------- */
let sig=null,room=null,conn=null,pc=null,dc=null,kidSess='',hostSess='',latency=0,state='off',joinT=0,joinTO=0,candOut=[],candT=0,remoteSet=false,candIn=[];
function setState(s){state=s;render();}
setInterval(()=>{if(!sig)return;if(!sig.healthy&&state==='waiting')setState('retry');else if(sig.healthy&&state==='retry')setState(conn&&conn.open?'live':'waiting');},2000);
let capBusy=false;
async function getStream(){
  if(MODE==='tab'){
    try{const s=await startTab();capMode='tab';return s;}
    catch(e){if(e&&e.name==='NotAllowedError'||e&&e.message==='notab'){capMode='';return null;}}
  }
  const s=startComposite();capMode=s?'canvas':'';return s;
}
async function openRoom(){
  if(capBusy)return;
  if(sig&&stream&&state!=='paused')return;
  capBusy=true;
  try{
    if(!room){room=sessionStorage.getItem('rp-room')||rid();try{sessionStorage.setItem('rp-room',room);}catch(e){}}
    if(!stream||state==='paused'){
      const old=stream;
      if(state==='off'||state==='paused'||state==='resume'||state==='nocap')setState('asking');
      const s=await getStream();
      if(!s){if(!sig)setState('nocap');else setState('paused');return;}
      stream=s;
      if(old&&old!==s){for(const t of old.getTracks())if(!s.getTrackById(t.id)&&t.kind==='video')t.stop();}
      makeMarkOnce();if(capMode==='tab')markLoop();
      startCam();
      if(pc&&conn&&conn.open){makeOffer(false);} // תמונה חדשה לילד שכבר מחובר
    }
    if(!sig)startSig();else setState(conn&&conn.open?'live':'waiting');
  }finally{capBusy=false;}
}
function makeMarkOnce(){if(!mark)makeMark();}
async function startSig(){
  setState('opening');
  if(!ICE)ICE=window.RP_NET?await RP_NET.iceServers():[{urls:'stun:stun.l.google.com:19302'}];
  if(!linkKey&&window.RP_NET&&RP_NET.packForLink&&!Q.get('turn')&&!Q.get('noturn')){try{linkKey=await RP_NET.packForLink();}catch(e){}}
  if(state==='off')return;
  sig=RP_SIG.channel(room,'host',onSig);
  setState(conn&&conn.open?'live':'waiting');
}
function onSig(m){
  if(!m||typeof m!=='object'||state==='off')return;
  if(m.t==='hello'&&typeof m.ks==='string'){
    if(m.ks===kidSess&&dc&&dc.readyState==='open')return;
    kidSess=m.ks;makeOffer(false);
  }else if(m.t==='answer'&&m.hs===hostSess&&pc){
    pc.setRemoteDescription({type:'answer',sdp:m.sdp}).then(()=>{remoteSet=true;for(const c of candIn.splice(0))pc.addIceCandidate(c).catch(()=>{});}).catch(()=>{});
  }else if(m.t==='cand'&&m.hs===hostSess&&pc&&Array.isArray(m.c)){
    for(const c of m.c){if(remoteSet)pc.addIceCandidate(c).catch(()=>{});else candIn.push(c);}
  }else if(m.t==='again'&&m.ks===kidSess){makeOffer(false);}
}
function closePc(){try{dc&&dc.close();}catch(e){}try{pc&&pc.close();}catch(e){}pc=null;dc=null;conn=null;remoteSet=false;candIn=[];candOut=[];}
async function makeOffer(reneg){
  ensureAudioTracks();
  if(!reneg||!pc){
    closePc();
    hostSess=rid();const my=hostSess,ks=kidSess;
    pc=new RTCPeerConnection({iceServers:ICE,iceTransportPolicy:window.RP_NET&&RP_NET.forceRelay()?'relay':'all'});window.__pc=pc;
    const p=pc;
    for(const t of stream.getTracks())p.addTrack(t,stream);
    if(cam&&capMode!=='tab')for(const t of cam.getTracks())p.addTrack(t,cam);
    dc=p.createDataChannel('d',{ordered:true});const d=dc;
    conn={send:o=>{try{if(d.readyState==='open')d.send(JSON.stringify(o));}catch(e){}},get open(){return d.readyState==='open';},close(){try{d.close();}catch(e){}}};
    d.onopen=()=>{if(pc!==p)return;clearTimeout(joinTO);kbOn=!kbOn;kbState();sendMe();setState('live');sig&&sig.setFast(false);tune(p);setTimeout(()=>{if(state==='live'&&panel)panel.style.display='none';},2500);};
    d.onmessage=e=>{try{onData(JSON.parse(e.data));}catch(_){}};
    d.onclose=()=>{if(pc!==p)return;conn=null;KID.t=0;sig&&sig.setFast(true);if(state==='live')setState('waiting');};
    p.onicecandidate=e=>{if(pc!==p)return;if(e.candidate){HCT.add(e.candidate.type);candOut.push(e.candidate.toJSON());clearTimeout(candT);candT=setTimeout(()=>{if(pc!==p||!candOut.length)return;sig.send({t:'cand',hs:my,ks,c:candOut.splice(0)});},150);}};
    p.oniceconnectionstatechange=()=>{HICE=p.iceConnectionState;};
    if(state!=='live'&&state!=='joining'&&state!=='stuck'){setState('joining');clearTimeout(joinTO);joinTO=setTimeout(()=>{if(state==='joining'){setState('stuck');hrep({ev:'stuck',cand:[...HCT].join(','),ice:HICE});}},25000);}
  }else{
    for(const t of stream.getTracks())if(!pc.getSenders().some(s=>s.track===t))pc.addTrack(t,stream);
    if(cam&&capMode!=='tab')for(const t of cam.getTracks())if(!pc.getSenders().some(s=>s.track===t))pc.addTrack(t,cam);
  }
  const p=pc,my=hostSess;
  try{
    const off=await p.createOffer();off.sdp=sdpBoost(off.sdp);
    await p.setLocalDescription(off);
    if(pc!==p)return;
    sig.send({t:'offer',hs:my,ks:kidSess,gs:stream.id,cs:cam&&capMode!=='tab'?cam.id:'',sdp:p.localDescription.sdp});
    if(reneg)setTimeout(()=>{if(pc===p)tune(p);},1500);
  }catch(e){}
}
function tune(p){
  for(const s of p.getSenders()){if(s.track&&s.track.kind==='video'){const isCam=!!(cam&&cam.getTrackById(s.track.id));const q=s.getParameters();if(!q.encodings||!q.encodings.length)q.encodings=[{}];q.encodings[0].maxBitrate=isCam?350000:BITRATE;q.encodings[0].maxFramerate=isCam?15:FPS;q.degradationPreference='maintain-resolution';s.setParameters(q).catch(()=>{});}}
}
// מתחילים מאיכות גבוהה במקום לטפס לאט מאיכות נמוכה
function sdpBoost(sdp){
  return sdp.replace(/a=fmtp:(\d+) (.*)\r\n/g,(line,pt,params)=>{
    if(!/x-google-start-bitrate/.test(params)&&new RegExp('a=rtpmap:'+pt+' (VP8|VP9|H264|AV1)/').test(sdp))return 'a=fmtp:'+pt+' '+params+';x-google-start-bitrate=2000;x-google-min-bitrate=600\r\n';
    return line;
  }).replace(/a=rtpmap:(\d+) VP8\/90000\r\n(?![\s\S]*a=fmtp:\1 )/g,(l,pt)=>l+'a=fmtp:'+pt+' x-google-start-bitrate=2000;x-google-min-bitrate=600\r\n');
}
function onData(m){
  if(!m||typeof m!=='object')return;
  if(m.t==='d'||m.t==='m'||m.t==='u'){if(typeof m.x==='number'&&typeof m.y==='number')fire(m.t,Math.min(1,Math.max(0,m.x)),Math.min(1,Math.max(0,m.y)));}
  else if(m.t==='ping'){conn&&conn.send({t:'pong',s:m.s});}
  else if(m.t==='lat'){latency=+m.v||0;render();}
  else if(m.t==='again'){makeOffer(false);}
  else if(m.t==='k'){const G=GAME();G&&G.keyIn(m);}
  else if(m.t==='txt'){const G=GAME();G&&G.textIn(m);}
}
function endRoom(){
  state='off';
  try{conn&&conn.send({t:'bye'});}catch(e){}
  try{sig&&sig.send({t:'bye',ks:kidSess});}catch(e){}
  setTimeout(()=>{closePc();try{sig&&sig.stop();}catch(e){}sig=null;},150);
  try{sessionStorage.removeItem('rp-room');}catch(e){}
  room=null;KID.t=0;kidSess='';
  if(raf){cancelAnimationFrame(raf);raf=0;}
  cancelAnimationFrame(markRaf);
  stopCam();
  if(stream){for(const t of stream.getVideoTracks())t.stop();if(tabAudio)for(const t of stream.getAudioTracks())t.stop();stream=null;}
  capMode='';tabAudio=false;
  if(mark){mark.remove();mark=null;}
  render();
}
function link(){
  const base=new URL('join.html',location.href);base.searchParams.set('v','12');
  base.searchParams.set('r',room);
  for(const k of ['sigurl'])if(Q.get(k))base.searchParams.set(k,Q.get(k));
  for(const k of ['turn','relay','noturn'])if(Q.get(k))base.searchParams.set(k,Q.get(k));
  if(linkKey)base.searchParams.set('k',linkKey);
  return base.href;
}

/* ---------- לוח קטן אצל המטפל ---------- */
let btn,panel,stTxt,linkTxt,copyB,endB,camB;
function ui(){
  const css=document.createElement('style');
  css.textContent=`.rp-b{position:fixed;z-index:99999;left:10px;bottom:10px;font:700 15px "Noto Sans Hebrew",Arial,sans-serif;direction:rtl;border:0;border-radius:999px;padding:9px 16px;background:rgba(74,38,56,.82);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.rp-b:hover{background:rgba(74,38,56,.95)}
.rp-p{position:fixed;z-index:99999;left:10px;bottom:60px;width:310px;max-width:calc(100vw - 20px);box-sizing:border-box;background:#fffaf3;color:#4a2638;border-radius:18px;padding:14px;font:600 15px "Noto Sans Hebrew",Arial,sans-serif;direction:rtl;box-shadow:0 6px 24px rgba(0,0,0,.3);display:none}
.rp-p input{width:100%;box-sizing:border-box;font:14px monospace;direction:ltr;padding:8px;border:2px solid #e2c9d4;border-radius:10px;margin:8px 0;user-select:text;-webkit-user-select:text}
.rp-p button{font:700 15px "Noto Sans Hebrew",Arial,sans-serif;border:0;border-radius:12px;padding:9px 12px;cursor:pointer;margin-left:6px}
.rp-c{background:#f2477a;color:#fff}.rp-e{background:#eee;color:#4a2638}
.rp-p .rp-cam{display:block;margin:10px 0 0;width:100%;background:#f3e6ec}
.rp-dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-left:6px;vertical-align:middle}`;
  document.head.appendChild(css);
  btn=el('button');btn.className='rp-b';btn.textContent='הזמן ילד';
  btn.onclick=()=>{try{btn.blur();}catch(e){}if(state==='off'||state==='resume'||state==='paused'||state==='nocap'){panel.style.display='block';openRoom();render();return;}panel.style.display=panel.style.display==='block'?'none':'block';render();};
  panel=el('div');panel.className='rp-p';
  stTxt=el('div');linkTxt=el('input');linkTxt.readOnly=true;
  copyB=el('button',null,'העתק קישור');copyB.className='rp-c';
  copyB.onclick=async()=>{try{await navigator.clipboard.writeText(linkTxt.value);copyB.textContent='הועתק ✓';}catch(e){linkTxt.select();document.execCommand('copy');copyB.textContent='הועתק ✓';}setTimeout(()=>copyB.textContent='העתק קישור',1500);};
  camB=el('button');camB.className='rp-e rp-cam';
  camB.onclick=()=>{const on=!camWanted();try{localStorage.setItem('rp-cam',on?'1':'0');}catch(e){}if(on)startCam();else stopCam();render();};
  endB=el('button',null,'סיום שיתוף');endB.className='rp-e';
  endB.onclick=()=>{endRoom();panel.style.display='none';};
  panel.append(stTxt,linkTxt,copyB,endB,camB);
  document.body.append(btn,panel);
  linkTxt.onclick=()=>linkTxt.select();
}
function render(){
  if(!btn)return;
  if(state==='stuck'&&panel)panel.style.display='block';
  const map={asking:['#f5b301','בחלון שנפתח בדפדפן — לאשר את השיתוף של הלשונית הזאת'],nocap:['#e04848','השיתוף לא אושר, אז הילד לא יראה את המשחק. לוחצים שוב על "הזמן ילד" ומאשרים (עובד בכרום).'],resume:['#f5b301','לחץ על הכפתור למטה כדי להמשיך את השיתוף'],paused:['#e04848','השיתוף נעצר. לחץ על הכפתור למטה כדי להמשיך.'],off:['#bbb','לא משותף'],opening:['#f5b301','פותח חדר…'],waiting:['#f5b301','ממתין שהילד ייכנס לקישור'],live:['#2bb673','הילד מחובר'],joining:['#f5b301','הילד מתחבר…'],stuck:['#e04848','הילד לא מצליח להתחבר מהרשת שלו — כדאי לעבור לשיתוף מסך רגיל'],retry:['#e04848','החיבור נפל — מתחבר מחדש…']};
  const [c,t]=map[state]||map.off;
  stTxt.textContent='';const d=el('span');d.className='rp-dot';d.style.background=c;stTxt.append(d,document.createTextNode(t+(state==='live'&&latency?`  ·  השהיה ${(latency/1000).toFixed(2)} שנ׳`:'')));
  linkTxt.value=room&&sig&&state!=='opening'?link():'';
  const showLink=!!linkTxt.value;linkTxt.style.display=copyB.style.display=showLink?'':'none';
  btn.textContent=state==='off'||state==='nocap'?'הזמן ילד':(state==='resume'||state==='paused'?'▶ המשך שיתוף':(state==='live'?'● ילד מחובר':'● שיתוף פתוח'));
  camB.textContent=!camWanted()?'📷 הפנים שלי אצל הילד: כבוי':(cam?'📷 הפנים שלי אצל הילד: פועל':'📷 הפנים שלי אצל הילד: מחכה לאישור מצלמה');
  btn.style.background=state==='live'?'rgba(43,150,100,.9)':'';
}
if(document.readyState==='loading')addEventListener('DOMContentLoaded',ui);else ui();

// כשהמטפל מרענן, החדר נפתח מחדש עם אותו קוד והילד חוזר לבד
addEventListener('load',()=>{if(!sessionStorage.getItem('rp-room'))return;
  // שיתוף לשונית צריך לחיצה של המטפל אחרי רענון
  if(MODE==='tab'){room=sessionStorage.getItem('rp-room');setTimeout(()=>{setState('resume');panel&&(panel.style.display='block');},300);}
  else setTimeout(openRoom,300);});
addEventListener('pagehide',()=>{try{pc&&pc.close();}catch(e){}try{cam&&cam.getTracks().forEach(t=>t.stop());}catch(e){}});

window.RemotePlay={open:openRoom,end:endRoom,get state(){return state;},get link(){return room?link():'';},get latency(){return latency;},_renew(){if(stream&&!tabAudio&&pc&&conn&&conn.open){makeOffer(true);}},get mode(){return capMode;}};
})();
