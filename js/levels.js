// Levels and badges page. Loaded after favmoney.js, which provides window.FM.
(()=>{
if(document.body.dataset.page!='levels'||!window.FM)return;
const {$,$$,S,usd}=FM.u,{LVMAX,cum,XPS,PERKS,lvPct}=FM.cfg;
let f='All',pick=null,first=true;const fresh=[];
const num=n=>n.toLocaleString('en');
const when=d=>d?new Date(d+'T00:00').toLocaleDateString('en',{month:'short',day:'numeric'}):'';
const SRC=[['claim','Faucet claim','bolt'],['survey','Survey','poll'],['offer','Offer','bullseye'],['checkin','Daily check-in','calendar-check'],['referral','Friend signs up','user-plus']];
const hero=()=>{const p=FM.progress(),r=$('#lring');
 $('#lnum').textContent=p.level;$('#lhead').textContent='Level '+p.level;
 $('#lxp').textContent=p.max?'Max level reached · '+num(p.xp)+' XP':num(p.into)+' / '+num(p.goal)+' XP to level '+p.next;
 $('#lbonus').textContent='Faucet bonus from your level: +'+lvPct(p.level)+'%';
 r.setAttribute('aria-label','Level '+p.level+', '+Math.round(p.pct)+'% to the next level');
 if(first)setTimeout(()=>r.style.setProperty('--p',p.pct),100);else r.style.setProperty('--p',p.pct)};
const lists=()=>{const p=FM.progress();let h='';
 if(p.max)h='<small>You are at level '+LVMAX+'. Nothing left to unlock.</small>';
 else for(let n=p.level+1;n<=Math.min(p.level+3,LVMAX);n++){const pk=PERKS[n];
  h+=`<div class="li"><span class="ic${pk?'':' dim'}"><i class="fas fa-lock"></i></span><div><b>Level ${n}</b><small>${pk?pk.t:'No new perk. Keeps your XP climbing.'}</small></div><small>${num(cum(n)-p.xp)} XP to go</small></div>`}
 $('#lnext').innerHTML=h;
 $('#lperks').innerHTML=Object.entries(PERKS).map(([n,k])=>{const ok=p.level>=n;return `<div class="li${ok?' fin':''}"><span class="ic${ok?' out':''}"><i class="fas fa-${ok?'check':'lock'}"></i></span><div><b>Level ${n}</b><small>${k.t}</small></div></div>`}).join('');
 $('#lsrc').innerHTML=SRC.map(([k,t,i])=>`<div class="li"><span class="ic"><i class="fas fa-${i}"></i></span><div><b>${t}</b></div><strong class="pos">+${XPS[k]} XP</strong></div>`).join('')};
const badges=()=>{const all=FM.badges();$('#bcount').textContent=all.filter(b=>b.done).length+' of '+all.length+' unlocked';
 const L=all.filter(b=>f=='All'||(f=='Unlocked'?b.done:!b.done&&b.progress>0));
 $('#bgrid').innerHTML=L.length?L.map(b=>`<button class="bt${b.done?' on':''}${pick==b.id?' sel':''}${fresh.includes(b.id)?' fresh':''}" data-id="${b.id}" aria-pressed="${pick==b.id}" aria-label="${b.name}, ${b.done?'unlocked':'locked'}"><span class="bi"><i class="fas fa-${b.icon}"></i></span><b>${b.name}</b>${b.done?`<small>${when(b.date)}</small>`:`<div class="bar"><i style="width:${b.progress/b.goal*100}%"></i></div>`}</button>`).join(''):`<div class="empty">${f=='Unlocked'?'No badges unlocked yet. Claim the faucet to earn your first.':'Nothing in progress. Start a task and your next badge shows up here.'}</div>`;
 const b=all.find(x=>x.id==pick),fmt=v=>b.money?usd(v):v;
 $('#bdet').textContent=b?(b.done?b.name+' · unlocked '+when(b.date)+' · reward '+usd(b.reward):b.req+', '+fmt(b.progress)+'/'+fmt(b.goal)+' · reward '+usd(b.reward)):'Tap a badge to see what it takes.'};
const all=()=>{fresh.push(...FM.seenBadges());hero();lists();badges()};
$('#bchips').innerHTML=['All','Unlocked','In progress'].map(c=>`<button class="chip${c==f?' on':''}">${c}</button>`).join('');
$('#bchips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;$$('#bchips .chip').forEach(x=>x.classList.toggle('on',x==b));f=b.textContent;badges()};
$('#bgrid').onclick=e=>{const b=e.target.closest('.bt');if(!b)return;pick=pick==b.dataset.id?null:b.dataset.id;badges();const n=$('.bt.sel');n&&n.focus()};
$('#demo').onclick=e=>{const b=e.target.closest('[data-x]');if(!b)return;
 if(b.dataset.x=='reset'){['xp','badges','bdates','stats','newb','pfm'].forEach(k=>localStorage.removeItem('fm_'+k));return location.reload()}
 const r=FM.demoXp(b.dataset.x);FM.toast('+'+r.gained+' XP');first=false;all()};
try{all()}catch(e){$('.wrap').innerHTML='<div class="card"><h3>Could not load</h3><p>Something went wrong. Try again.</p><button class="btn" onclick="location.reload()">Try again</button></div>'}
})();
