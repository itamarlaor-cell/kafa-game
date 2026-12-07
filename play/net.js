/* הגדרות רשת משותפות למטפל ולילד.
   שרת ממסר חינמי (בלי הרשמה) למקרים שבהם רשת חוסמת חיבור ישיר — למשל אינטרנט סלולרי. */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const STUN=[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
const RELAY_HOST='staticauth.openrelay.metered.ca', RELAY_SECRET='openrelayprojectsecret';
async function hmacB64(secret,msg){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
  const sig=new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg)));
  let s='';for(const b of sig)s+=String.fromCharCode(b);return btoa(s);
}
async function iceServers(){
  const list=[...STUN];
  const t=Q.get('turn'); // לבדיקות: host:port:user:pass
  if(t){const [h,p,u,c]=t.split(':');list.push({urls:['turn:'+h+':'+p,'turn:'+h+':'+p+'?transport=tcp'],username:u,credential:c});return list;}
  if(Q.get('noturn'))return list;
  try{
    const user=Math.floor(Date.now()/1000+24*3600)+':play';
    const cred=await hmacB64(RELAY_SECRET,user);
    list.push({urls:['turn:'+RELAY_HOST+':80','turn:'+RELAY_HOST+':80?transport=tcp','turn:'+RELAY_HOST+':443','turns:'+RELAY_HOST+':443?transport=tcp'],username:user,credential:cred});
  }catch(e){}
  return list;
}
window.RP_NET={iceServers,forceRelay:()=>!!Q.get('relay')};
})();
