/* הגדרות רשת משותפות למטפל ולילד.
   כשהרשת חוסמת חיבור ישיר (למשל אינטרנט סלולרי), התנועה עוברת דרך שרת ממסר.
   פרטי הכניסה לשרת הממסר מגיעים מכתובת קטנה (TURN_URL) ומתחדשים לבד. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const TURN_URL='https://games-relay.itamarlaor-587.workers.dev/'; // שרת קטן בקלאודפלר שנותן כניסה לשרת הממסר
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
  return [...STUN,...await fetchTurn()];
}
window.RP_NET={iceServers,forceRelay:()=>!!Q.get('relay'),hasTurn:()=>!!TURN_URL};
})();
