/* תקשורת היכרות בין המטפל לילד — בקשות רגילות לאתר (בלי חיבור רציף), כדי לעבור גם ברשתות מחמירות */
(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const BASE=Q.get('sigurl')||'https://games-relay.itamarlaor-587.workers.dev';
function channel(room,me,onMsg){
  let after=-1,stopped=false,fast=true,timer=0,okAt=Date.now();
  async function poll(){
    if(stopped)return;
    try{
      const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),8000);
      const r=await fetch(BASE+'/sig?room='+room+'&me='+me+'&after='+after,{cache:'no-store',signal:ctl.signal});clearTimeout(to);
      if(r.ok){const j=await r.json();okAt=Date.now();
        const first=after<0;
        for(const m of j.msgs||[]){if(m.id>after||first){try{onMsg(JSON.parse(m.body));}catch(e){}}}
        const mx=Math.max(after,...(j.msgs||[]).map(m=>m.id));after=first?Math.max(mx,typeof j.last==='number'?j.last:mx):mx;}
    }catch(e){}
    if(!stopped)timer=setTimeout(poll,fast?350:1500);
  }
  poll();
  return{
    async send(o){for(let i=0;i<4;i++){try{const r=await fetch(BASE+'/sig?room='+room+'&me='+me,{method:'POST',body:JSON.stringify(o),headers:{'content-type':'text/plain'},cache:'no-store'});if(r.ok)return true;}catch(e){}await new Promise(r=>setTimeout(r,600));}return false;},
    setFast(v){fast=v;if(v&&!stopped){clearTimeout(timer);timer=setTimeout(poll,50);}},
    stop(){stopped=true;clearTimeout(timer);},
    get healthy(){return Date.now()-okAt<12000;}
  };
}
window.RP_SIG={channel};
})();
