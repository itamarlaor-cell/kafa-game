/* הגדרות רשת משותפות למטפל ולילד.
   כשהרשת חוסמת חיבור ישיר (למשל אינטרנט סלולרי), התנועה עוברת דרך שרת ממסר.
   פרטי הכניסה לשרת הממסר מגיעים מכתובת קטנה (TURN_URL) ומתחדשים לבד. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const TURN_URL='https://games-relay.itamarlaor-587.workers.dev/'; // שרת קטן בקלאודפלר שנותן כניסה לשרת הממסר
const CF_URLS=['turn:turn.cloudflare.com:3478?transport=udp','turn:turn.cloudflare.com:3478?transport=tcp','turns:turn.cloudflare.com:5349?transport=tcp','turn:turn.cloudflare.com:443?transport=udp','turn:turn.cloudflare.com:80?transport=tcp','turns:turn.cloudflare.com:443?transport=tcp'];
const STUN=[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
async function fetchTurn(){
  if(!TURN_URL)return [];
  try{const c=JSON.parse(sessionStorage.getItem('rp-turn')||'null');if(c&&c.exp>Date.now())return c.list;}catch(e){}
  try{
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),4000);
    const r=await fetch(TURN_URL,{signal:ctl.signal,cache:'no-store'});clearTimeout(to);
    if(!r.ok)return [];
    const j=await r.json();let list=j.iceServers||[];if(!Array.isArray(list))list=[list];
    list=list.filter(s=>s&&s.username);
    try{sessionStorage.setItem('rp-turn',JSON.stringify({exp:Date.now()+6*3600e3,list}));}catch(e){}
    return list;
  }catch(e){return [];}
}
async function iceServers(){
  const t=Q.get('turn'); // לבדיקות: host:port:user:pass
  if(t){const [h,p,u,c]=t.split(':');return [...STUN,{urls:['turn:'+h+':'+p,'turn:'+h+':'+p+'?transport=tcp'],username:u,credential:c}];}
  if(Q.get('noturn'))return STUN;
  // הילד: פרטי הכניסה לשרת הממסר מגיעים בתוך הקישור, כך שלא צריך לפנות לשום כתובת נוספת
  const k=packedFromLink();if(k)return [...STUN,k];
  return [...STUN,...await fetchTurn()];
}
function packedFromLink(){
  const t=Q.get('k');if(!t)return null;
  try{const j=JSON.parse(atob(t.replace(/-/g,'+').replace(/_/g,'/')));if(!j.u||!j.c)return null;return {urls:j.l||CF_URLS,username:j.u,credential:j.c};}catch(e){return null;}
}
// המטפל: אורז את פרטי הכניסה לתוך הקישור לילד
async function packForLink(){
  const list=await fetchTurn();const s=list.find(x=>x.username);if(!s)return '';
  return btoa(JSON.stringify({u:s.username,c:s.credential})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
window.RP_NET={iceServers,packForLink,forceRelay:()=>!!Q.get('relay'),hasTurn:()=>!!TURN_URL};
})();
