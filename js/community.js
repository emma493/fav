// Phase 5: competition and community. Loaded after favmoney.js, which provides window.FM.
// Each FM.* below = one future API call; replace the body, keep the returned shape.
(()=>{
if(!window.FM)return;
const {$,$$,S,usd,day}=FM.u,pg=document.body.dataset.page;
const rng=k=>{let s=[...k].reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,7)%2147483646+1;return ()=>(s=s*16807%2147483647)/2147483647};
const FN=['Kwame','Ama','Kofi','Abena','Yaw','Efua','Chinedu','Fatima','Musa','Grace','Daniel','Aisha','Samuel','Joy','Ibrahim','Esi','Tunde','Mary','Kojo','Linda','Ahmed','Priya','Jose','Ana','Rahul','Nana','Akosua','Emeka','Zainab','Peter'];
const nm=r=>FN[Math.floor(r()*FN.length)]+' '+'ABDEFGKMNOPSTY'[Math.floor(r()*14)]+'.'; // names are always shortened
const nextMon=()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+((8-d.getDay())%7||7));return +d};
const nextMonth=()=>{const d=new Date();return +new Date(d.getFullYear(),d.getMonth()+1,1)};
const nextSat=()=>{const d=new Date();d.setHours(20,0,0,0);d.setDate(d.getDate()+(6-d.getDay()+7)%7);if(d<Date.now())d.setDate(d.getDate()+7);return +d};
const todayEarned=()=>FM.tx().filter(t=>t.a>0&&t.d=='Just now').reduce((a,t)=>a+t.a,0);
const friends=()=>4+FM.stats().referrals;
// [label, top value, decay, unit, my value, reset, prizes]
const BOARDS={
 daily:['Daily',6.2,.935,'usd',()=>.35+todayEarned(),()=>new Date().setHours(24,0,0,0),[1,.5,.25]],
 weekly:['Weekly',41,.94,'usd',()=>4.2+todayEarned(),nextMon,[5,3,2]],
 alltime:['All-time',940,.95,'usd',()=>61.3+todayEarned(),null,[]],
 referrers:['Referrers',38,.93,'friends',friends,nextMonth,[25,15,10]],
 race:['Offer race',44,.92,'offers',()=>FM.stats().offers,nextSat,[10,6,4]]};
const fmt=(v,u)=>u=='usd'?usd(v):v+(u=='friends'?(v==1?' friend':' friends'):(v==1?' offer':' offers'));
const relT=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?m+' min ago':Math.floor(m/60)+' h ago'};
const cd=t=>{const m=Math.max(0,Math.ceil((t-Date.now())/6e4)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return d?d+'d '+h+'h':h+'h '+String(m%60).padStart(2,'0')+'m'};
const fail=e=>{console.error(e);$('.wrap').insertAdjacentHTML('beforeend','<div class="card"><h3>Could not load. Try again</h3><button class="btn" onclick="location.reload()">Try again</button></div>')};

FM.leaderboard=period=>{const b=BOARDS[period];if(!b)return null;const[label,top,dec,unit,mine,reset,prizes]=b,
 r=rng(period+(reset?reset():'')),int=unit!='usd',me={name:'You',level:FM.level(),amount:+mine().toFixed(int?0:2),me:true};
 const others=Array.from({length:60},(_,i)=>{const v=top*dec**i*(.92+r()*.16);return {name:nm(r),level:Math.max(1,Math.min(20,Math.round(18-i/4+r()*4))),amount:int?Math.max(1,Math.round(v)):+v.toFixed(2)}}).sort((a,b)=>b.amount-a.amount);
 const rank=others.filter(o=>o.amount>me.amount).length+1;others.splice(rank-1,0,me);
 return {period,label,unit,rows:others.slice(0,50).map((o,i)=>({...o,rank:i+1})),me:{rank,amount:me.amount,level:me.level},resetsAt:reset?reset():null,prizes}};
FM.contests=()=>{const C=[['weekly','Top earner of the week','chart-line',10,'Earn the most this week'],['referrers','Top referrer of the month','user-plus',50,'Invite the most friends who join'],['race','Offerwall race','flag-checkered',20,'Complete the most offers before Saturday 20:00']];
 return {active:C.map(([board,title,icon,pool,desc])=>{const l=FM.leaderboard(board);return {id:board,title,icon,pool,desc,board,endsAt:l.resetsAt,myRank:l.me.rank,myScore:fmt(l.me.amount,l.unit),leader:l.rows[0].name,prizes:l.prizes}}),
 past:[['Top earner of the week','Kofi M.',10,'Dec 7'],['Offerwall race','Aisha B.',20,'Dec 5'],['Top referrer of the month','Grace N.',50,'Nov 30'],['Top earner of the week','Tunde F.',10,'Nov 30']].map(([title,winner,prize,ended])=>({title,winner,prize,ended}))}};
const MTH={faucetpay:['FaucetPay','fas fa-bolt',.5,8],paypal:['PayPal','fab fa-paypal',5,40],usdt:['USDT','fas fa-coins',10,120]};
FM.proofs=method=>{const r=rng('proofs'+day()),now=Date.now(),keys=Object.keys(MTH);let t=now-6e4;
 const all=Array.from({length:40},()=>{const m=keys[Math.floor(r()**1.4*3)],[,,lo,hi]=MTH[m];t-=r()*35*6e4;return {name:nm(r),method:m,amount:+(lo+r()**2*(hi-lo)).toFixed(2),at:t}});
 const rows=method?all.filter(x=>x.method==method):all,share={faucetpay:.38,paypal:.34,usdt:.28};
 return {rows,paid24h:+(1284.4*(method?share[method]:1)).toFixed(2),count24h:Math.round(312*(method?share[method]:1))}};
const TIERS=[[0,10],[5,12],[15,15]];
FM.referrals=()=>{const n=friends(),i=TIERS.filter(t=>n>=t[0]).length-1,r=rng('ref'),chart=Array.from({length:30},(_,k)=>+(r()*.35*(k>20?1.4:1)).toFixed(2));
 return {friends:n,active:Math.min(n,3+Math.floor(FM.stats().referrals/2)),earned:+(9.1+FM.stats().referrals*.15).toFixed(2),rate:TIERS[i][1],tier:i,tiers:TIERS,next:TIERS[i+1]||null,needed:TIERS[i+1]?TIERS[i+1][0]-n:0,chart,chartTotal:+chart.reduce((a,b)=>a+b,0).toFixed(2)}};
FM.sendHelp=f=>({ok:true,ticket:'FM-'+Math.floor(1e4+Math.random()*9e4),topic:f.topic});

const LB=()=>{let p=location.hash.slice(1);if(!BOARDS[p])p='weekly';
 $('#tabs').innerHTML=Object.keys(BOARDS).map(k=>`<button class="chip" role="tab" data-p="${k}">${BOARDS[k][0]}</button>`).join('');
 const tick=d=>$('#resets').textContent=d.resetsAt?'Resets in '+cd(d.resetsAt):'Never resets';let d;
 const draw=()=>{d=FM.leaderboard(p);$$('#tabs .chip').forEach(c=>{const on=c.dataset.p==p;c.classList.toggle('on',on);c.setAttribute('aria-selected',on)});
  $('#prizes').textContent=d.prizes.length?d.prizes.map((x,i)=>['1st','2nd','3rd'][i]+' '+usd(x)).join(', '):'Hall of fame, no prizes';tick(d);
  const pod=d.rows.slice(0,3);$('#podium').innerHTML=[1,0,2].map(i=>pod[i]&&`<div class="pd p${i+1}${pod[i].me?' mine':''}"><span class="av">${pod[i].name[0]}</span><b>${pod[i].name}</b><small>${fmt(pod[i].amount,d.unit)}</small><div class="st">${i+1}</div></div>`).join('');
  const rows=d.rows.slice(3);$('#rows').innerHTML=rows.length?rows.map(o=>`<div class="li${o.me?' mine':''}" role="listitem"><span class="rk">#${o.rank}</span><div><b>${o.name}</b></div><span class="lvchip sm">Lv ${o.level}</span><strong class="pos">${fmt(o.amount,d.unit)}</strong></div>`).join(''):'<p class="empty">No rankings yet for this period. Earn now to take first place.</p>';
  $('#me').innerHTML=`<span>You: <b>#${d.me.rank}</b>, ${fmt(d.me.amount,d.unit)}</span>`+(d.me.rank==1?'<small>You are in first place</small>':(()=>{const t=d.me.rank>50?d.rows[49]:d.rows[d.me.rank-2];return `<small>${fmt(+(t.amount-d.me.amount+(d.unit=='usd'?.01:1)).toFixed(2),d.unit)} to ${d.me.rank>50?'reach the top 50':'pass #'+t.rank}</small>`})())};
 $('#tabs').onclick=e=>{const c=e.target.closest('.chip');if(c){p=c.dataset.p;history.replaceState(null,'','#'+p);draw()}};
 onhashchange=()=>{if(BOARDS[location.hash.slice(1)]){p=location.hash.slice(1);draw()}};
 draw();setInterval(()=>tick(d),3e4)};

const CT=()=>{const draw=()=>{const c=FM.contests();
 $('#active').innerHTML=c.active.length?c.active.map(x=>`<div class="card ct"><div class="cbn"><i class="fas fa-${x.icon}"></i><span class="lb">Prize pool</span><b>${usd(x.pool)}</b></div><h3>${x.title}</h3><small>${x.desc}</small>
  <div class="cst"><div><span class="lb">Time left</span><b data-end="${x.endsAt}">${cd(x.endsAt)}</b></div><div><span class="lb">Your position</span><b>#${x.myRank}</b></div><div><span class="lb">Your score</span><b>${x.myScore}</b></div></div>
  <small>Leader: ${x.leader} · Prizes ${x.prizes.map(usd).join(' / ')}</small><a class="btn full" href="leaderboard.html#${x.board}">View ranking</a></div>`).join(''):'<p class="empty">No contests running right now. New ones start every Monday.</p>';
 $('#past').innerHTML=c.past.length?c.past.map(x=>`<div class="li"><span class="ic"><i class="fas fa-trophy"></i></span><div><b>${x.winner}</b><small>${x.title} · ended ${x.ended}</small></div><strong class="pos">${usd(x.prize)}</strong></div>`).join(''):'<p class="empty">Winners appear here after the first contest ends.</p>'};
 draw();setInterval(()=>$$('[data-end]').forEach(b=>b.textContent=cd(+b.dataset.end)),3e4)};

const PF=()=>{let m='',seen=0;const ico=k=>`<i class="${MTH[k][1]}"></i>`;
 $('#pchips').innerHTML=[['','All methods'],...Object.keys(MTH).map(k=>[k,MTH[k][0]])].map(([k,l],i)=>`<button class="chip${i?'':' on'}" data-m="${k}">${l}</button>`).join('');
 const draw=()=>{const d=FM.proofs(m);$('#paid').textContent='$'+d.paid24h.toLocaleString('en',{minimumFractionDigits:2});$('#pcount').textContent=d.count24h+' paid';
  $('#feed').innerHTML=d.rows.length?d.rows.map(x=>`<div class="li"><span class="ic">${ico(x.method)}</span><div><b>${x.name}</b><small>${MTH[x.method][0]} · ${relT(x.at)}</small></div><div class="r"><strong class="pos">${usd(x.amount)}</strong><span class="st ok">Paid</span></div></div>`).join(''):'<p class="empty">No payouts with this method yet. Try another filter.</p>'};
 const mine=FM.tx().filter(t=>t.a<0&&t.n.startsWith('Withdrawal'));
 $('#mine').innerHTML=mine.length?mine.map((t,i)=>{const p=t.d=='Just now';return `<div class="li"><span class="ic out"><i class="fas fa-arrow-up"></i></span><div><b>${t.n.replace('Withdrawal · ','')}</b><small>${t.d}</small></div><div class="r"><strong>${usd(t.a)}</strong>${p?'<span class="st wait">Pending</span>':`<button class="btn sm" data-s="${i}">Share my proof</button>`}</div></div>`}).join(''):'<p class="empty">No withdrawals yet. <a href="cashout.html">Cash out</a> to get your first proof.</p>';
 const M=$('#pm'),close=()=>{M.classList.remove('on');setTimeout(()=>M.hidden=true,200);seen&&seen.focus()};
 $('#mine').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;const t=mine[+b.dataset.s];seen=b;
  $('#pcard').innerHTML=`<span class="brand">FavMoney</span><span class="lb" id="pmt">Payment received</span><b class="big">${usd(t.a)}</b><small>${t.n.replace('Withdrawal · ','')} · ${t.d}</small><small>Emmanuel · Level ${FM.level()}</small><span class="st ok">Paid</span>`;
  M.hidden=false;requestAnimationFrame(()=>{M.classList.add('on');$('button',M).focus()})};
 M.onclick=e=>(e.target==M||e.target.closest('[data-x]'))&&close();addEventListener('keydown',e=>e.key=='Escape'&&!M.hidden&&close());
 $('#pchips').onclick=e=>{const c=e.target.closest('.chip');if(!c)return;$$('#pchips .chip').forEach(x=>x.classList.toggle('on',x==c));m=c.dataset.m;draw()};
 draw();setInterval(draw,6e4)};

const HP=()=>{const Q=[['How do I earn?','Claim the faucet every few minutes, complete surveys and offers on the Earn page, check in daily, play the games and invite friends. Every reward goes straight to your balance.'],['How long do withdrawals take?','FaucetPay is usually instant. USDT is paid within 24 hours and PayPal in 1 to 2 business days. You can follow the status on the Cashout page.'],['What are levels?','You earn XP for every action. Higher levels raise your faucet reward and unlock perks such as extra streak freezes, a daily lucky box and a lower withdrawal minimum.'],['How do contests work?','Each contest ranks members for a set period. When it ends, the top places win a share of the prize pool, added to their balance.'],['Why is my name shortened on the leaderboard?','To protect your privacy, other members only see your first name and the first letter of your last name.']];
 $('#faq').innerHTML=Q.map(q=>`<details class="why"><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join('');
 $('#hf').onsubmit=e=>{e.preventDefault();const m=$('#hmail').value.trim(),t=$('#hmsg').value.trim(),er=$('#herr');
  er.textContent=!/^\S+@\S+\.\S+$/.test(m)?'Enter a valid email so we can reply.':t.length<10?'Write at least 10 characters so we can help.':'';if(er.textContent)return;
  const r=FM.sendHelp({topic:$('#htopic').value,email:m,message:t});if(r.ok){FM.toast('Message sent. Ticket '+r.ticket);e.target.reset()}}};

const INV=()=>{const draw=()=>{const r=FM.referrals();
 $('#rhead').textContent='Earn '+r.rate+'% of everything your friends make, for life.';$('#rf').textContent=r.friends;$('#ra').textContent=r.active;$('#re').textContent=usd(r.earned);
 $('#tiers').innerHTML=r.tiers.map((t,i)=>`<div class="tr${i==r.tier?' on':i<r.tier?' past':''}"><b>${t[1]}%</b><small>${t[0]}${r.tiers[i+1]?'–'+(r.tiers[i+1][0]-1):'+'} friends</small>${i==r.tier?'<span class="st ok">Current</span>':''}</div>`).join('');
 $('#tnext').textContent=r.next?'Invite '+r.needed+' more friend'+(r.needed>1?'s':'')+' to reach '+r.next[1]+'%.':'You are on the top tier.';
 const lo=r.tiers[r.tier][0];$('#tbar').style.width=(r.next?(r.friends-lo)/(r.next[0]-lo)*100:100)+'%';
 const mx=Math.max(...r.chart,.01);$('#rtot').textContent='Last 30 days: +'+usd(r.chartTotal);$('#rchart').setAttribute('aria-label','Referral earnings, last 30 days, total '+usd(r.chartTotal));
 $('#rchart').innerHTML=r.chart.map(v=>`<i style="height:${Math.max(3,v/mx*100)}%" title="${usd(v)}"></i>`).join('');
 const ms=Math.min(r.friends,10);$('#ms').style.width=ms*10+'%';$('#msl').textContent=r.friends>=10?'Milestone reached':ms+' of 10 friends';
 const c=FM.leaderboard('referrers');$('#cbt').textContent='You are #'+c.me.rank+' in the referrer contest. Prize pool $50.'};
 $('#addf').onclick=()=>{const x=FM.demoXp('referral');FM.toast('Mock friend joined · +'+x.gained+' XP');draw()};draw()};

try{({leaderboard:LB,contests:CT,proofs:PF,help:HP,invite:INV})[pg]?.()}catch(e){fail(e)}
})();
