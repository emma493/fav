// Phase 6.1: offer of the day and limited-time boosts. Loaded after favmoney.js, which provides window.FM.
// Each FM.* below = one future API call; replace the body, keep the returned shape.
(()=>{
if(!window.FM)return;
const {$,$$,S,usd,day}=FM.u,pg=document.body.dataset.page,OF=FM.OF,H=36e5;
const ss={g:k=>{try{return sessionStorage.getItem('fm_'+k)}catch(e){return null}},s:(k,v)=>{try{sessionStorage.setItem('fm_'+k,v)}catch(e){}},d:k=>{try{sessionStorage.removeItem('fm_'+k)}catch(e){}}};
const r3=n=>Math.round(n*1000)/1000,midnight=()=>new Date().setHours(24,0,0,0);
const dur=(ms,coarse)=>{const m=Math.max(1,Math.ceil(ms/6e4)),d=Math.floor(m/1440),h=Math.floor(m%1440/60),n=m%60;return d?d+'d '+h+'h':h?h+'h'+(coarse?'':' '+String(n).padStart(2,'0')+'m'):n+'m'};

// ---- MOCK DATA: boosts are timed from one anchor so live, upcoming and ended states can all be tested ----
// First visit: the first boost started 10h ago and has 14h left. Demo buttons on the Earn page move the anchor.
const anchor=()=>{let t=S.g('boostbase',null);if(t===null){t=Date.now()-10*H;S.s('boostbase',t)}return t};
const BOOSTS=()=>{const t=anchor();return [
 {id:'wk-surveys',title:'Weekend boost',cat:'Surveys',pct:20,start:t,end:t+24*H},
 {id:'wk-games',title:'Game night boost',cat:'Games',pct:15,start:t+30*H,end:t+48*H},
 {id:'welcome',title:'Welcome boost',cat:'Shortlinks',pct:10,start:t-72*H,end:t-48*H}]};

// Returns {boosts:[{id,title,cat,pct,start,end,state}], live:[...]}. Timestamps come from the server in production.
FM.boosts=()=>{const n=Date.now(),boosts=BOOSTS().map(b=>({...b,state:n<b.start?'upcoming':n<b.end?'live':'ended'}));return {boosts,live:boosts.filter(b=>b.state=='live')}};
FM.demoBoost=s=>{const t={live:Date.now()-10*H,upcoming:Date.now()+5*H,ended:Date.now()-100*H}[s];if(t===undefined)return null;S.s('boostbase',t);BOOSTS().forEach(b=>ss.d('bdis_'+b.id));return FM.boosts()}; // mock buttons only

// One offer a day, picked from offers the user has not finished. Saved so finishing it does not swap it for another.
// Returns {available, i, name, desc, icon, cat, normal, reward, done, resetsAt}
FM.offerOfDay=()=>{const d=day(),done=S.g('done',[]);let o=S.g('ootd',null);
 if(!o||o.date!=d){const free=OF.map((_,i)=>i).filter(i=>!done.includes(i));o={date:d,i:free.length?free[Math.floor(Date.parse(d)/864e5)%free.length]:-1};S.s('ootd',o)}
 if(o.i<0)return {available:false,resetsAt:midnight()};const x=OF[o.i];
 return {available:true,i:o.i,name:x[0],desc:x[1],cat:x[3],icon:x[4],normal:x[2],reward:r3(x[2]*2),done:done.includes(o.i),resetsAt:midnight()}};
// What an offer pays right now: base x2 if it is the offer of the day, then +pct% from the best live boost for its category.
FM.offerReward=i=>{const base=OF[i][2],o=FM.offerOfDay(),otd=o.available&&o.i==i&&!o.done,pct=Math.max(0,...FM.boosts().live.filter(b=>b.cat==OF[i][3]).map(b=>b.pct));
 return {reward:r3(base*(otd?2:1)*(1+pct/100)),base,otd,pct,tag:(otd?' · <span class="tagx">2× today</span>':'')+(pct?' · <span class="tagx">+'+pct+'% boost</span>':'')}};

// ---- Boost banner: a thin gold strip under the top bar, dismissed for the session only ----
const banner=()=>{let el=$('#boost');const b=FM.boosts().live.filter(x=>ss.g('bdis_'+x.id)!='1').sort((x,y)=>x.end-y.end)[0];
 if(!b){if(el)el.remove();document.body.classList.remove('hasboost');return}
 if(!el){el=document.createElement('div');el.id='boost';el.className='boost';el.setAttribute('role','status');$('.top').after(el);
  el.onclick=e=>{if(e.target.closest('button')){ss.s('bdis_'+el.dataset.id,'1');banner()}}}
 el.dataset.id=b.id;const h='<a href="earn.html#'+b.cat.toLowerCase()+'"><i class="fas fa-bolt"></i> <b>'+b.title+':</b> +'+b.pct+'% on '+b.cat.toLowerCase()+', <span data-end="'+b.end+'" data-c="1">'+dur(b.end-Date.now(),1)+'</span> left</a><button type="button" aria-label="Dismiss boost banner"><i class="fas fa-times"></i></button>';
 if(el.dataset.h!=b.id+b.end){el.dataset.h=b.id+b.end;el.innerHTML=h}document.body.classList.add('hasboost')};

// ---- Offer of the day card (Earn and Dashboard) and boost list (Earn) ----
const fail='<div class="card"><h3>Could not load. Try again</h3><button class="btn sm" onclick="location.reload()">Try again</button></div>';
const paint=()=>{const box=$('#otd'),dash=$('#dotd');
 if(box||dash)try{const o=FM.offerOfDay(),lbl='<span class="lb"><i class="fas fa-star"></i> Offer of the day · 2× reward</span>';let h;
  if(!o.available)h=`<div class="card otd">${lbl}<b>You have finished every offer.</b><small>A new offer of the day appears in <span data-end="${o.resetsAt}">${dur(o.resetsAt-Date.now())}</span>.</small></div>`;
  else{const r=FM.offerReward(o.i),go=o.done?'':box?'<button class="btn sm" id="otdgo">Start</button>':'<a class="btn sm" href="earn.html">Go to Earn</a>';
   h=`<div class="card g otd">${lbl}<div class="li"><span class="ic${o.done?' out':''}"><i class="fas ${o.done?'fa-check':o.icon}"></i></span><div><b>${o.name}</b><small>${o.desc} · ${o.done?'<span class="pos">2× reward claimed</span>':'Normal '+usd(o.normal)+' → <span class="pos">'+usd(r.reward)+'</span>'+(r.pct?' <span class="tagx">+'+r.pct+'% boost</span>':'')}</small></div>${go}</div><small>${o.done?'Completed. A new offer arrives in':'Ends in'} <b data-end="${o.resetsAt}">${dur(o.resetsAt-Date.now())}</b></small></div>`}
  (box||dash).innerHTML=h;const g=$('#otdgo');if(g)g.onclick=()=>FM.startOffer&&FM.startOffer(o.i)}catch(e){console.error(e);(box||dash).innerHTML=fail}
 const bl=$('#boosts');if(bl)try{const all=FM.boosts().boosts,rank={live:0,upcoming:1,ended:2},act=all.filter(b=>b.state!='ended'),old=all.filter(b=>b.state=='ended').sort((a,b)=>b.end-a.end).slice(0,1);
  const st=b=>b.state=='live'?'<span class="st ok">Live · <span data-end="'+b.end+'" data-c="1">'+dur(b.end-Date.now(),1)+'</span> left</span>':b.state=='upcoming'?'<span class="st wait">Starts in <span data-end="'+b.start+'" data-c="1">'+dur(b.start-Date.now(),1)+'</span></span>':'<span class="st off">Ended</span>';
  bl.innerHTML=[...act,...old].sort((a,b)=>rank[a.state]-rank[b.state]||a.start-b.start).map(b=>`<div class="li${b.state=='ended'?' past':''}"><span class="ic"><i class="fas fa-bolt"></i></span><div><b>${b.title}</b><small>+${b.pct}% on ${b.cat.toLowerCase()}</small></div>${st(b)}</div>`).join('');
  if(!act.length)bl.insertAdjacentHTML('afterbegin','<small style="padding:6px 0">No boosts right now. New ones start at weekends, so check back soon.</small>')}catch(e){console.error(e);bl.innerHTML=fail}};
FM.onOffer=paint;

let shown=day();
const tick=()=>{if(day()!=shown){shown=day();paint();FM.redraw&&FM.redraw()}banner();$$('[data-end]').forEach(e=>{const t=dur(+e.dataset.end-Date.now(),e.dataset.c);if(e.textContent!=t)e.textContent=t});
 if($('#boosts')&&FM.boosts().boosts.some(b=>(b.state=='live'&&Math.abs(b.end-Date.now())<1100)||(b.state=='upcoming'&&Math.abs(b.start-Date.now())<1100)))paint()};
const d=$('#demo');if(d)d.addEventListener('click',e=>{const b=e.target.closest('[data-b]');if(!b)return;FM.demoBoost(b.dataset.b);paint();banner();FM.redraw&&FM.redraw();FM.toast('Boost demo: '+b.dataset.b)});
paint();banner();FM.redraw&&FM.redraw();setInterval(tick,1000);
})();
