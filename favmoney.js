(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const S={g(k,d){try{const v=localStorage.getItem('fm_'+k);return v===null?d:JSON.parse(v)}catch(e){return d}},s(k,v){try{localStorage.setItem('fm_'+k,JSON.stringify(v))}catch(e){}}};
const usd=n=>{const v=Math.abs(n);return '$'+v.toFixed(Math.round(v*1000)%10?3:2)};
// ---- MOCK DATA: replace with your backend ----
const TX0=[{n:'Survey · Pollfish',a:.85,d:'Today'},{n:'Faucet claim',a:.02,d:'Today'},{n:'Offer · Merge Dragons',a:3.4,d:'Yesterday'},{n:'Referral commission',a:.31,d:'Yesterday'},{n:'Withdrawal · FaucetPay',a:-5,d:'Dec 6'},{n:'Daily bonus',a:.1,d:'Dec 5'}];
const OF=[['Merge Dragons','Reach level 20',3.4,'Games','fa-dragon'],['Pollfish','Opinion survey · 8 min',.85,'Surveys','fa-poll'],['Coin Master','Reach village 5',2.2,'Games','fa-gamepad'],['Trivia Quest','Quick survey · 3 min',.4,'Surveys','fa-question'],['Shortlink pack','Visit 5 links',.12,'Shortlinks','fa-link'],['Cash App','Sign up and verify',5,'Offers','fa-mobile-alt'],['Wild Bingo','Play for 15 minutes',1.1,'Games','fa-dice'],['Daily poll','Answer 1 question',.05,'Surveys','fa-vote-yea']];
const row=t=>`<div class="li"><span class="ic ${t.a<0?'out':''}"><i class="fas fa-${t.a<0?'arrow-up':'plus'}"></i></span><div><b>${t.n}</b><small>${t.d}</small></div><strong class="${t.a<0?'neg':'pos'}">${t.a<0?'−':'+'}${usd(t.a)}</strong></div>`;
const FM={
 bal:()=>S.g('bal',12.48),
 tx:()=>S.g('tx',TX0),
 add(a,n){S.s('bal',+(FM.bal()+a).toFixed(3));S.s('tx',[{n,a,d:'Just now'},...FM.tx()].slice(0,30));FM.sync();FM.checkBadges()},
 sync(){$$('[data-lv]').forEach(e=>e.textContent=FM.level());const pn=FM.profile().name;$$('[data-name]').forEach(e=>e.textContent=pn);$$('[data-av]').forEach(e=>e.textContent=pn[0].toUpperCase());if(FM.hold)return; // games raise FM.hold until the prize is revealed
 $$('[data-bal]').forEach(e=>e.textContent=usd(FM.bal()));const t=$('#txs');if(t)t.innerHTML=FM.tx().slice(0,+t.dataset.n).map(row).join('')},
 _q:[],_pend:[],
 toast(m,k){const q=FM._q;if(q[q.length-1]!==m)q.push(m);if(q.length>4)q.shift();if(!k)FM.flush();if(!FM._on)FM._next()},
 flush(){FM._pend.splice(0).forEach(x=>FM.toast(x,1))},
 _next(){const m=FM._q.shift(),t=$('.toast');if(!m){FM._on=0;t.classList.remove('on');return}FM._on=1;t.textContent=m;t.classList.add('on');clearTimeout(FM._t);FM._t=setTimeout(FM._next,m.length>38?2800:2200)}
};
// ---- Phase 1: daily habit (each FM.* action = one future API call) ----
const day=(o=0)=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const midnight=()=>new Date().setHours(24,0,0,0);
const left=()=>{const m=Math.max(0,Math.ceil((midnight()-Date.now())/6e4));return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m'};
const LAD=[.02,.03,.05,.07,.1,.15,.5];
const reward=n=>Math.round(LAD[(n-1)%7]*(1+.25*Math.floor((n-1)/7))*100)/100; // +25% base each cycle
const miles=()=>{const d=new Date(),last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();return {7:.5,14:.75,21:1,[Math.min(30,last)]:2}};
const seed=()=>{if(S.g('checkins'))return;let x=new Date().getMonth()+7;const rnd=()=>(x=x*16807%2147483647)/2147483647,c=[],e={};
 for(let o=-Math.max(new Date().getDate()-1,4);o<0;o++)if(o>=-3||(o!=-4&&rnd()>.35)){c.push(day(o));e[day(o)]=reward(o>=-3?o+4:1)}
 S.s('checkins',c);S.s('earned',e);S.s('streak',{count:3,lastDay:day(-1),freezes:1});
 S.s('daily',{date:day(),claims:3,surveys:0,links:1,done:[],chest:false})};
FM.status=()=>{seed();const s=S.g('streak'),pm=day().slice(0,7);if(FM.level()>=5&&S.g('pfm','')!=pm){S.s('pfm',pm);s.freezes=Math.min(2,s.freezes+1);S.s('streak',s)} // level 5 perk: +1 freeze a month (max 2)
 const gap=s.lastDay?Math.round((Date.parse(day())-Date.parse(s.lastDay))/864e5)-1:0;
 if(gap>0&&s.count){if(gap<=s.freezes){s.freezes-=gap;s.lastDay=day(-1)}else{s.count=0;s.broke=true}S.s('streak',s)}
 const claimed=s.lastDay==day();return {...s,claimed,nextReward:reward(s.count+1),checkins:S.g('checkins'),resetsAt:midnight()}};
const today=()=>{seed();let d=S.g('daily');if(d.date!=day()){d={date:day(),claims:0,surveys:0,links:0,done:[],chest:false};S.s('daily',d)}return d};
const TASKS=[['claims','Claim the faucet 5 times',5,'bolt','earn.html#faucet'],['surveys','Complete 1 survey',1,'poll','earn.html#surveys'],['links','Visit 3 shortlinks',3,'link','earn.html#shortlinks'],['checkin','Check in today',1,'calendar-check','daily.html']];
FM.dailyTasks=()=>{const s=FM.status(),d=today(),tasks=TASKS.map(([id,title,goal,icon,url])=>{const progress=id=='checkin'?+s.claimed:Math.min(d[id],goal);return {id,title,goal,icon,url,progress,reward:.05,done:progress>=goal}});
 return {tasks,count:tasks.filter(t=>t.done).length,chestReady:tasks.every(t=>t.done)&&!d.chest,chestOpened:d.chest,resetsAt:midnight()}};
// pays each task's reward once; returns the amount just paid
const settle=()=>{const t=FM.dailyTasks().tasks,d=today();let paid=0;t.forEach(x=>{if(x.done&&!d.done.includes(x.id)){d.done.push(x.id);FM.add(x.reward,'Daily task · '+x.title);paid+=x.reward}});S.s('daily',d);return paid};
const bonus=p=>p?' · Task done +'+usd(p):'';
FM.track=id=>{const d=today();d[id]++;S.s('daily',d);if(id=='surveys'){FM.stat('surveys');FM.gainXp('survey')}return settle()};
FM.checkIn=()=>{const s=FM.status();if(s.claimed)return null;const count=s.count+1,m=miles()[new Date().getDate()]||0,r=+(reward(count)+m).toFixed(2),c=[...s.checkins,day()];
 S.s('streak',{count,lastDay:day(),freezes:s.freezes});S.s('checkins',c);S.s('earned',{...S.g('earned',{}),[day()]:r});FM.add(r,'Daily bonus');const xp=FM.gainXp('checkin');
 return {reward:r,streak:count,nextReward:reward(count+1),checkins:c,taskPaid:settle(),xp}};
FM.openChest=()=>{if(!FM.dailyTasks().chestReady)return null;const d=today();d.chest=true;S.s('daily',d);FM.add(.25,'Daily chest');FM.addSpin(1);return {reward:.25,spinsLeft:FM.spinState().free+FM.spinState().extra}};
// ---- Phase 2: faucet ----
const COMBO={10:.05,20:.15,30:.3},WAIT=3e5;
const r3=n=>Math.round(n*1000)/1000;
FM.prefs=()=>({sound:true,tabTimer:true,reduceMotion:false,compact:false,...S.g('prefs',{})});
// Phase 6.4: preferences that change the look are applied as body classes on every page
FM.applyPrefs=()=>{const p=FM.prefs();document.body.classList.toggle('rm',!!p.reduceMotion);document.body.classList.toggle('compact',!!p.compact)};
// Phase 6.4: account data (mock). Savers and validation live in js/settings.js
FM.profile=()=>({name:'Emmanuel',email:'emmanuel@example.com',...S.g('profile',{})});
FM.wallets=()=>({faucetpay:'',paypal:'',usdt:'',...S.g('wallets',{})});
FM.claimValue=()=>{const base=.02,level=r3(base*lvPct(FM.level())/100),streak=r3(base*Math.min(.02*FM.status().count,.2));return {reward:r3(base+level+streak),breakdown:{base,level,streak}}};
// demo=true skips the cooldown (mock button only)
FM.claim=demo=>{if(!demo&&S.g('fend',0)>Date.now())return null;const v=FM.claimValue(),nextClaimAt=Date.now()+WAIT;S.s('fend',nextClaimAt);FM.add(v.reward,'Faucet claim');
 S.s('claims',[{r:v.reward,t:Date.now()},...S.g('claims',[])].slice(0,5));
 const taskPaid=FM.track('claims'),claimsToday=today().claims,comboReached=COMBO[claimsToday]||0;if(comboReached)FM.add(comboReached,'Claim combo · '+claimsToday);
 const h=new Date().getHours();FM.stat('claims');if(h<5)FM.stat('night');else if(h<8)FM.stat('early');if(comboReached)FM.stat('combos');
 const xp=FM.gainXp('claim');
 return {...v,nextClaimAt,claimsToday,comboReached,taskPaid,xp}};
const secs=()=>Math.max(0,Math.ceil((S.g('fend',0)-Date.now())/1e3));
const clock=r=>Math.floor(r/60)+':'+String(r%60).padStart(2,'0');
let ac,prev=secs();
const wake=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}};
addEventListener('pointerdown',wake);addEventListener('keydown',wake);
const chime=()=>{if(!ac||!FM.prefs().sound)return;[880,1320].forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.15;o.frequency.value=f;g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.001,t+.4);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.4)})};
const title0=document.title;
const beat=()=>{const r=secs();if(prev&&!r)chime();prev=r;
 document.title=FM.prefs().tabTimer&&(S.g('fend',0)||document.body.dataset.page=='earn')?(r?'('+clock(r)+') FavMoney':'✅ Claim ready | FavMoney'):title0};
beat();setInterval(beat,1000);
// ---- Phase 3: XP, levels, badges (each FM.* = one future API call) ----
const LVMAX=20,need=n=>100+125*n,cum=n=>{let t=0;for(let i=1;i<n;i++)t+=need(i);return t}; // need(n) = XP to go from level n to n+1
const XPS={claim:5,survey:20,offer:50,checkin:30,referral:100};
const PERKS={2:{t:'+5% faucet reward',pct:5},5:{t:'Extra streak freeze each month'},8:{t:'+10% faucet reward and a daily lucky box',pct:10},12:{t:'Lower withdrawal minimum'},20:{t:'Top tier badge and +25% faucet reward',pct:25}};
const lvPct=l=>Object.keys(PERKS).filter(k=>k<=l&&PERKS[k].pct).reduce((a,k)=>PERKS[k].pct,0);
const ST0={claims:62,surveys:0,offers:0,referrals:0,withdrawals:1,night:0,early:0,combos:0,contests:0};
const BD=[
{id:'first-claim',name:'First claim',icon:'bolt',req:'Claim the faucet once',goal:1,rw:.02,get:s=>s.claims},
{id:'claims100',name:'100 claims',icon:'tachometer-alt',req:'Claim 100 times',goal:100,rw:.25,get:s=>s.claims},
{id:'streak10',name:'10-day streak',icon:'fire',req:'Reach a 10-day streak',goal:10,rw:.25,get:()=>S.g('streak',{count:0}).count},
{id:'first-withdrawal',name:'First withdrawal',icon:'wallet',req:'Make your first withdrawal',goal:1,rw:.1,get:s=>s.withdrawals},
{id:'first-referral',name:'First referral',icon:'user-plus',req:'Invite a friend who joins',goal:1,rw:.25,get:s=>s.referrals},
{id:'referrals5',name:'5 referrals',icon:'users',req:'Invite 5 friends who join',goal:5,rw:.5,get:s=>s.referrals},
{id:'survey-starter',name:'Survey starter',icon:'poll',req:'Complete your first survey',goal:1,rw:.1,get:s=>s.surveys},
{id:'offer-hunter',name:'Offer hunter',icon:'bullseye',req:'Complete 5 offers',goal:5,rw:.5,get:s=>s.offers},
{id:'night-owl',name:'Night owl',icon:'moon',req:'Claim the faucet between 00:00 and 05:00',goal:1,rw:.1,get:s=>s.night},
{id:'early-bird',name:'Early bird',icon:'sun',req:'Claim the faucet between 05:00 and 08:00',goal:1,rw:.1,get:s=>s.early},
{id:'big-saver',name:'Big saver',icon:'piggy-bank',req:'Hold a balance of $25',goal:25,rw:.5,money:1,get:()=>FM.bal()},
{id:'contest-winner',name:'Contest winner',icon:'trophy',req:'Win a contest',goal:1,rw:1,get:s=>s.contests},
{id:'combo-master',name:'Combo master',icon:'magic',req:'Reach a claim combo bonus',goal:1,rw:.15,get:s=>s.combos},
{id:'regular',name:'Regular',icon:'calendar-check',req:'Check in on 7 different days',goal:7,rw:.2,get:()=>S.g('checkins',[]).length},
{id:'level5',name:'Level 5',icon:'star',req:'Reach level 5',goal:5,rw:.25,get:()=>FM.level()},
{id:'level10',name:'Level 10',icon:'gem',req:'Reach level 10',goal:10,rw:.5,get:()=>FM.level()}];
FM.cfg={LVMAX,need,cum,XPS,PERKS,lvPct};
FM.progress=()=>{const xp=S.g('xp',785);let l=1;while(l<LVMAX&&xp>=cum(l+1))l++;const max=l>=LVMAX,into=max?0:xp-cum(l),goal=max?0:need(l);return {xp,level:l,into,goal,pct:max?100:into/goal*100,max,next:max?null:l+1}};
FM.level=()=>FM.progress().level;
// server-side only in production. Returns {xp, level, leveledUp, perk} (+ gained for the toast)
FM.gainXp=src=>{const gained=XPS[src]||0,before=FM.level(),xp=S.g('xp',785)+gained;S.s('xp',xp);const level=FM.level(),up=level>before,perks=[];
 for(let i=before+1;i<=level;i++)if(PERKS[i])perks.push(PERKS[i].t);
 FM.sync();FM.checkBadges();if(up){FM.addSpin(level-before);FM.levelUp(level,perks,level-before)}
 return {gained,xp,level,leveledUp:up,perk:perks.join(' · ')||null}};
FM.demoXp=k=>{const f={claim:'claims',survey:'surveys',offer:'offers',referral:'referrals'}[k];if(f)FM.stat(f);return FM.gainXp(k)}; // mock buttons only
FM.stats=()=>({...ST0,...S.g('stats',{})});
FM.stat=(k,n=1)=>{const s=FM.stats();s[k]=(s[k]||0)+n;S.s('stats',s);FM.checkBadges()};
FM.badges=()=>{seed();const s=FM.stats(),got=S.g('badges',[]),dt=S.g('bdates',{});
 return BD.map(b=>({id:b.id,name:b.name,icon:b.icon,req:b.req,goal:b.goal,reward:b.rw,money:!!b.money,progress:Math.min(b.get(s),b.goal),done:got.includes(b.id),date:dt[b.id]||null}))};
// unlocks every badge whose goal is met; the first run unlocks existing progress silently (no toast, no reward)
FM.checkBadges=()=>{if(FM._cb)return;FM._cb=1;let again=0;try{const first=S.g('badges',null)===null,got=S.g('badges',[]),dt=S.g('bdates',{}),hit=[];
 FM.badges().forEach(b=>{if(!b.done&&b.progress>=b.goal){got.push(b.id);dt[b.id]=first?day(-9):day();hit.push(b)}});
 S.s('badges',got);S.s('bdates',dt);
 if(!first&&hit.length){again=1;S.s('newb',[...S.g('newb',[]),...hit.map(b=>b.id)]);hit.forEach(b=>{FM.add(b.reward,'Badge · '+b.name);FM._pend.push('Badge unlocked: '+b.name+' +'+usd(b.reward))});FM.dot();setTimeout(FM.flush,0)}
 }finally{FM._cb=0}if(again)FM.checkBadges()};
FM.dot=()=>document.body.classList.toggle('hasnew',S.g('newb',[]).length>0);
FM.seenBadges=()=>{const n=S.g('newb',[]);S.s('newb',[]);FM.dot();return n};
let lastF,hideT;
FM.levelUp=(l,perks,n=1)=>{const m=$('#lvm');if(!m)return;const np=Object.keys(PERKS).find(k=>k>l);
 $('#lvn').textContent=l;$('#lvt').textContent='You reached level '+l;
 $('#lvp').textContent=perks.length?'New perk: '+perks.join(' · '):np?'Next perk at level '+np+': '+PERKS[np].t:'You have unlocked every perk.';$('#lvp').textContent+='. Bonus: +'+n+' free spin'+(n>1?'s':'')+' on the Games page.';
 $('.cf',m).innerHTML=matchMedia('(prefers-reduced-motion:reduce)').matches?'':Array.from({length:26},(_,i)=>`<i style="left:${(i*37+11)%100}%;background:${['#F7A600','#35D0BA','#FFC24D'][i%3]};animation-delay:${(i%9)*.08}s"></i>`).join('');
 clearTimeout(hideT);lastF=document.activeElement;m.hidden=false;requestAnimationFrame(()=>{m.classList.add('on');$('button',m).focus()})};
FM.closeLv=()=>{const m=$('#lvm');if(!m||m.hidden)return;m.classList.remove('on');hideT=setTimeout(()=>m.hidden=true,200);lastF&&lastF.focus&&lastF.focus()};
// ---- Phase 4: games (each FM.* = one future API call; the prize is decided here, before any animation) ----
const BOX={hourly:{name:'Hourly box',cd:36e5,min:.01,max:.03,icon:'gift'},six:{name:'6-hour box',cd:216e5,min:.05,max:.12,icon:'box-open'},daily:{name:'Daily box',cd:864e5,min:.15,max:.4,icon:'archive'}};
const WHEEL=[[.05,12],[.01,30],[.25,5],[.02,24],[1,.5],[.03,18],[.5,2.5],[.1,8]]; // [prize, weight]: one array, change the odds here
const SCR=[[0,70],[.05,16,0],[.1,8,1],[.25,4,2],[.5,2,3]],SYM=['lemon','apple-alt','star','gem']; // [prize, weight, winning symbol]
const LUCKY=[[.02,40],[.05,30],[.1,20],[.25,10]],LIM={scratch:3,luckyLevel:8};
const pickW=a=>{let r=Math.random()*a.reduce((t,x)=>t+x[1],0);for(let i=0;i<a.length;i++)if((r-=a[i][1])<0)return i;return a.length-1};
FM.gcfg={BOX,WHEEL,SCR,SYM,LUCKY,LIM};
FM.spinState=()=>{const s={free:1,extra:0,lastReset:'',...S.g('spins',{})};if(s.lastReset!=day()){s.free=1;s.lastReset=day();S.s('spins',s)}return s}; // 1 free spin a day + earned extras
FM.addSpin=(n=1)=>{const s=FM.spinState();s.extra+=n;S.s('spins',s)};
FM.games=()=>{const n=Date.now(),b=S.g('boxes',{}),sp=FM.spinState(),sc=S.g('scratch',{}),lk=S.g('lucky',{});
 return {boxes:Object.keys(BOX).map(id=>({id,...BOX[id],readyAt:b[id]||0,ready:(b[id]||0)<=n})),spinsLeft:sp.free+sp.extra,
  scratchLeft:LIM.scratch-(sc.date==day()?sc.used:0),scratchActive:S.g('scratchActive',null),lucky:{unlocked:FM.level()>=LIM.luckyLevel,played:lk.date==day()},resetsAt:midnight()}};
FM.openBox=id=>{const c=BOX[id],b=S.g('boxes',{});if(!c||(b[id]||0)>Date.now())return null;const prize=r3(c.min+Math.random()*(c.max-c.min)),nextAvailableAt=Date.now()+c.cd;
 b[id]=nextAvailableAt;S.s('boxes',b);FM.add(prize,c.name);return {game:id,prize,nextAvailableAt}};
FM.spin=()=>{const s=FM.spinState();if(s.free+s.extra<1)return null;if(s.free)s.free--;else s.extra--;S.s('spins',s);
 const index=pickW(WHEEL),prize=WHEEL[index][0],spinsLeft=s.free+s.extra;FM.add(prize,'Spin wheel');return {game:'spin',prize,index,spinsLeft,nextAvailableAt:spinsLeft?0:midnight()}};
FM.scratch=()=>{if(S.g('scratchActive',null))return null;const sc=S.g('scratch',{}),used=sc.date==day()?sc.used:0;if(used>=LIM.scratch)return null;
 const o=pickW(SCR),prize=SCR[o][0];let symbols;
 if(prize)symbols=[SCR[o][2],SCR[o][2],SCR[o][2]];else do{symbols=[0,0,0].map(()=>Math.floor(Math.random()*SYM.length))}while(symbols[0]==symbols[1]&&symbols[1]==symbols[2]);
 S.s('scratch',{date:day(),used:used+1});S.s('scratchActive',{prize,symbols}); // kept until revealed, so a refresh never gives a new outcome
 if(prize)FM.add(prize,'Scratch card');const cardsLeft=LIM.scratch-used-1;return {game:'scratch',prize,symbols,cardsLeft,spinsLeft:cardsLeft,nextAvailableAt:cardsLeft?0:midnight()}};
FM.scratchDone=()=>S.s('scratchActive',null);
FM.luckyBox=pick=>{if(FM.level()<LIM.luckyLevel||S.g('lucky',{}).date==day()||!(pick>=0&&pick<3))return null;
 const boxes=[0,1,2].map(()=>LUCKY[pickW(LUCKY)][0]),prize=boxes[pick];S.s('lucky',{date:day()});FM.add(prize,'Lucky box');return {game:'lucky',prize,boxes,pick,nextAvailableAt:midnight()}};
// ---- Shared shell: top bar, bottom nav, left menu ----
const pg=document.body.dataset.page;
const NAV=[['dashboard','Dashboard','house'],['earn','Earn','tasks'],['invite','Invite','users'],['cashout','Cashout','wallet']];
const MENU=[['Main'],['dashboard.html','Dashboard','house'],['earn.html','Earn','tasks'],['daily.html','Daily bonus','fire'],['games.html','Games','gamepad'],['earn.html#faucet','Free faucet','bolt'],['invite.html','Invite friends','users'],['cashout.html','Cashout','wallet'],['Progress'],['levels.html','Levels and badges','medal'],['leaderboard.html','Leaderboard','trophy'],['contests.html','Contests','flag-checkered'],['Community'],['proofs.html','Payout proofs','receipt'],['help.html','Help and support','life-ring'],['Account'],['settings.html','Settings','cog'],['index.html','Log out','sign-out-alt']];
document.body.insertAdjacentHTML('afterbegin',`<header class="top"><a href="dashboard.html" class="brand">FavMoney</a><div class="tr"><a class="lvchip" href="levels.html" aria-label="Your level">Lv&nbsp;<span data-lv></span></a><div class="pill"><b data-bal></b> USD</div><a href="index.html" class="ico" aria-label="Log out"><i class="fas fa-sign-out-alt"></i></a></div></header>
<div class="scrim"></div>
<aside class="drawer" aria-label="Menu"><div class="who"><div class="av" data-av>E</div><div><h4 data-name>Emmanuel</h4><small>Level <span data-lv></span> · ID EM4821</small></div><button class="ico x" aria-label="Close menu"><i class="fas fa-times"></i></button></div>
${MENU.map(m=>m.length==1?`<h5>${m[0]}</h5>`:`<a class="dl${m[0]==pg+'.html'?' on':''}" href="${m[0]}"><i class="fas fa-${m[2]}"></i>${m[1]}${m[0]=='levels.html'?'<span class="nd" role="img" aria-label="New badge"></span>':''}</a>`).join('')}</aside>
<nav class="bot" aria-label="Bottom navigation">${NAV.map(n=>`<a href="${n[0]}.html" class="ni${n[0]==pg?' on':''}"><span class="ic"><i class="fas fa-${n[2]}"></i></span>${n[1]}</a>`).join('')}<button class="ni" id="more"><span class="ic"><i class="fas fa-ellipsis-h"></i><span class="nd" role="img" aria-label="New badge"></span></span>More</button></nav><div class="toast" role="status"></div>
<div class="modal" id="lvm" role="dialog" aria-modal="true" aria-labelledby="lvt" hidden><div class="mbox"><div class="cf" aria-hidden="true"></div><span class="lb">Level up</span><div class="mlv" id="lvn"></div><h2 id="lvt"></h2><p id="lvp"></p><button class="btn full" data-x>Keep earning</button><a class="btn ghost full" href="levels.html" style="margin-top:8px">View levels and perks</a></div></div>`);
$('#lvm').onclick=e=>(e.target==e.currentTarget||e.target.closest('button[data-x]'))&&FM.closeLv();
const D=$('.drawer'),Sc=$('.scrim'),op=v=>{D.classList.toggle('open',v);Sc.classList.toggle('open',v)};
$('#more').onclick=()=>op(true);Sc.onclick=$('.x').onclick=()=>op(false);
D.onclick=e=>e.target.closest('a')&&op(false);document.onkeydown=e=>{if(e.key=='Escape'){op(false);FM.closeLv()}
 if(e.key=='Tab'&&!$('#lvm').hidden){const f=$$('#lvm button,#lvm a'),a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement==a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement==z){e.preventDefault();a.focus()}}};
// ---- Page logic ----
const P={
daily(){
 let shown=day();
 const claim=()=>{const r=FM.checkIn();if(r){FM.toast('Claimed +'+usd(r.reward)+bonus(r.taskPaid)+' · +'+r.xp.gained+' XP');draw()}};
 const cal=s=>{const n=new Date(),y=n.getFullYear(),mo=n.getMonth(),len=new Date(y,mo+1,0).getDate(),pre=(new Date(y,mo,1).getDay()+6)%7,e=S.g('earned',{}),M=miles();let h=['M','T','W','T','F','S','S'].map(x=>`<small>${x}</small>`).join('')+'<span></span>'.repeat(pre),hit=0;
  for(let i=1;i<=len;i++){const k=day(i-n.getDate()),ok=s.checkins.includes(k),past=i<n.getDate(),now=i==n.getDate();hit+=ok;
   const tip=ok?'Earned '+usd(e[k]||0):past?'Missed':now?'Tap to claim':M[i]?'Milestone +'+usd(M[i]):'Not yet';
   h+=`<button class="d${ok?' ok':past?' miss':''}${now?' now':''}${M[i]?' gift':''}" data-tip="${tip}" aria-label="Day ${i}: ${tip}"><span>${i}</span>${ok?'<i class="fas fa-check"></i>':M[i]?`<i class="fas fa-gift"></i><em>${usd(M[i])}</em>`:''}</button>`}
  $('#month').textContent=n.toLocaleString('en',{month:'long'});$('#hits').textContent=hit?hit+' of '+len+' days':'No check-ins yet. Claim today’s bonus to start.';$('#cal').innerHTML=h};
 const draw=()=>{const s=FM.status(),t=FM.dailyTasks();
  $('#days').textContent=s.count?'Day '+s.count+' streak':'No streak yet';$('#shield').textContent=s.freezes;
  $('#next').textContent=s.broke?'Streak reset. Start a new one today.':(s.claimed?'Tomorrow: ':'Today: ')+usd(s.nextReward);
  cal(s);
  $('#tasks').innerHTML=[...t.tasks].sort((a,b)=>a.done-b.done).map(x=>`<div class="li${x.done?' fin':''}"><span class="ic${x.done?' out':''}"><i class="fas fa-${x.done?'check':x.icon}"></i></span><div><b>${x.title}</b><div class="bar"><i style="width:${x.progress/x.goal*100}%"></i></div><small>${x.progress}/${x.goal} · <span class="pos">+${usd(x.reward)}</span></small></div>${x.done?'':x.id=='checkin'?'<button class="btn sm" data-in>Claim</button>':`<a class="btn sm" href="${x.url}">Go</a>`}</div>`).join('');
  const c=$('#chest');c.disabled=!t.chestReady;c.innerHTML=t.chestOpened?'<i class="fas fa-check"></i>Chest opened +$0.25':t.chestReady?'<i class="fas fa-box-open"></i>Open chest +$0.25':`<i class="fas fa-lock"></i>Finish all 4 for +$0.25 (${4-t.count} left)`;
  tick()};
 const tick=()=>{if(day()!=shown){shown=day();return draw()}const b=$('#checkin'),s=FM.status();b.disabled=s.claimed;b.textContent=s.claimed?'Come back in '+left():'Claim today’s bonus';$('#reset').textContent='Resets in '+left()};
 $('#checkin').onclick=claim;
 $('#tasks').onclick=e=>e.target.closest('[data-in]')&&claim();
 $('#chest').onclick=()=>{const r=FM.openChest();if(r){FM.toast('Chest opened +'+usd(r.reward)+' · +1 free spin');draw()}};
 $('#cal').onclick=e=>{const b=e.target.closest('.d');if(!b)return;if(b.classList.contains('now')&&!b.classList.contains('ok'))return claim();$$('.d.tip').forEach(x=>x!=b&&x.classList.remove('tip'));b.classList.toggle('tip')};
 try{draw();setInterval(tick,1000)}catch(e){$('.wrap').innerHTML='<div class="card"><h3>Could not load</h3><button class="btn" onclick="location.reload()">Try again</button></div>'}
},
dashboard(){
 const s=FM.status(),t=FM.dailyTasks();
 $('#dstreak').textContent=s.count?'Day '+s.count+' streak':'Start a streak today';
 $('#dtasks').textContent=t.count+' of 4 tasks done';
 const lp=FM.progress(),bd=FM.badges();const gm=FM.games(),rb=gm.boxes.filter(x=>x.ready).length;$('#dgames').textContent=rb+(rb==1?' box':' boxes')+' ready · '+gm.spinsLeft+(gm.spinsLeft==1?' free spin':' free spins');
 $('#dlv').textContent='Level '+lp.level;$('#dxp').textContent=lp.max?'Max level reached':lp.into+' / '+lp.goal+' XP to level '+lp.next;$('#dxbar').style.width=lp.pct+'%';$('#dbd').textContent=bd.filter(x=>x.done).length+' of '+bd.length+' badges unlocked';$('#dbar').style.width=t.count*25+'%';
 $('#dgo').textContent=s.claimed?'View daily bonus':'Claim '+usd(s.nextReward);
 const d=[['Fri',.55],['Sat',.8],['Sun',.45],['Mon',1],['Tue',.65],['Wed',.9],['Thu',.7]];
 $('#chart').innerHTML=d.map(x=>`<div><i data-h="${x[1]*100}"></i><small>${x[0]}</small></div>`).join('');
 setTimeout(()=>{$$('#chart i').forEach(i=>i.style.height=i.dataset.h+'%');$('#goal').style.width='62%'},100)
},
earn(){
 const done=new Set(S.g('done',[]));let f='All';
 const rw=i=>FM.offerReward?FM.offerReward(i).reward:OF[i][2],tg=i=>FM.offerReward?FM.offerReward(i).tag:'';
 const draw=()=>$('#offers').innerHTML=OF.map((o,i)=>[o,i]).filter(([o])=>f=='All'||o[3]==f).map(([o,i])=>`<div class="li"><span class="ic"><i class="fas ${o[4]}"></i></span><div><b>${o[0]}</b><small>${o[1]} · <span class="pos">+${usd(rw(i))}</span>${tg(i)}</small></div><button class="btn sm" data-i="${i}" ${done.has(i)?'disabled':''}>${done.has(i)?'Done':'Start'}</button></div>`).join('');
 $('#chips').innerHTML=['All','Games','Surveys','Offers','Shortlinks'].map(c=>`<button class="chip${c=='All'?' on':''}">${c}</button>`).join('');
 $('#chips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;$$('.chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');f=b.textContent;draw()};
 const route=()=>{const c=$$('.chip').find(x=>x.textContent.toLowerCase()==location.hash.slice(1));if(c){c.click();$('#chips').scrollIntoView({block:'center'})}};
 const go=i=>{if(done.has(i))return;const r=rw(i);done.add(i);S.s('done',[...done]);FM.add(r,OF[i][0]);const c=OF[i][3],k={Surveys:'surveys',Shortlinks:'links'}[c],pay=k?FM.track(k):0,xg=k=='surveys'?20:(c=='Games'||c=='Offers')?(FM.stat('offers'),FM.gainXp('offer').gained):0;FM.toast('Completed +'+usd(r)+bonus(pay)+(xg?' · +'+xg+' XP':''));info();draw();FM.onOffer&&FM.onOffer()};
 FM.startOffer=go;FM.redraw=()=>draw();$('#offers').onclick=e=>{const b=e.target.closest('button[data-i]');b&&go(+b.dataset.i)};
 draw();route();onhashchange=route;
 const btn=$('#claim'),num=$('#cnum'),ring=$('.ring'),bar=$('#combo');
 const tick=()=>{const r=secs();num.textContent=r?clock(r):'Ready';ring.style.setProperty('--p',r?(1-r/(WAIT/1e3))*100:100);btn.disabled=!!r;btn.classList.toggle('ready',!r);btn.innerHTML='<i class="fas fa-bolt"></i>'+(r?'Ready in '+clock(r):'Claim now')};
 const info=()=>{const v=FM.claimValue(),b=v.breakdown,f=n=>'$'+n.toFixed(3),n=today().claims,next=Object.keys(COMBO).find(t=>t>n);
  $('#value').textContent=`${f(b.base)} base + ${f(b.level)} level bonus + ${f(b.streak)} streak bonus = ${f(v.reward)}`;
  $('#fill').style.width=Math.min(n/30,1)*100+'%';$$('#combo b').forEach(m=>m.classList.toggle('hit',n>=+m.textContent));
  $('#ctext').textContent=n+(n==1?' claim':' claims')+' today. '+(next?(next-n)+' more for +'+usd(COMBO[next])+'.':'All combo bonuses earned.');
  const h=S.g('claims',[]);$('#last').innerHTML=h.length?h.map(c=>{const d=new Date(c.t),t=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});return `<div class="li"><span class="ic"><i class="fas fa-bolt"></i></span><div><b>Faucet claim</b><small>${d.toDateString()==new Date().toDateString()?t:d.toLocaleDateString([],{month:'short',day:'numeric'})+', '+t}</small></div><strong class="pos">+${usd(c.r)}</strong></div>`}).join(''):'<small>No claims yet. Claim now to start your history.</small>'};
 const countUp=v=>{const el=$('#won'),still=matchMedia('(prefers-reduced-motion:reduce)').matches,t0=performance.now();
  const step=t=>{const k=still?1:Math.max(0,Math.min((t-t0)/700,1));el.textContent='+$'+(v*k).toFixed(3);if(k<1)requestAnimationFrame(step)};step(t0)};
 const claim=demo=>{const c=FM.claim(demo);if(!c)return;countUp(c.reward);
  FM.toast((c.comboReached?'Combo reached! +'+usd(c.comboReached):'Claimed +'+usd(c.reward)+bonus(c.taskPaid))+' · +'+c.xp.gained+' XP');
  if(c.comboReached){bar.classList.remove('flash');void bar.offsetWidth;bar.classList.add('flash')}
  info();tick();beat()};
 btn.onclick=()=>claim();
 $('#demo').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;const t=b.dataset.t;if(t=='claims')return claim(true);if(t=='offer'||t=='referral'){const x=FM.demoXp(t);FM.toast('Mock '+t+' counted · +'+x.gained+' XP');return info()}const p=FM.track(t);FM.toast('Mock action counted'+bonus(p)+(t=='surveys'?' · +20 XP':''));info()};
 info();tick();setInterval(tick,1000)
},
settings(){
 const p=FM.prefs();
 $$('[data-pref]').forEach(i=>{i.checked=p[i.dataset.pref];i.onchange=()=>{S.s('prefs',{...FM.prefs(),[i.dataset.pref]:i.checked});beat();if(i.dataset.pref=='sound'){wake();chime()}FM.applyPrefs();FM.toast('Saved')}})
},
invite(){
 const L='https://favmoney.site/?ref=EM4821',m='Earn money online with FavMoney. Join free: ',e=encodeURIComponent;
 $('#ref').value=L;
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(L)}catch(x){$('#ref').select();document.execCommand('copy')}FM.toast('Link copied')};
 $('#share').innerHTML=[['WhatsApp','fab fa-whatsapp','https://wa.me/?text='+e(m+L)],['Telegram','fab fa-telegram-plane','https://t.me/share/url?url='+e(L)+'&text='+e(m)],['X','fab fa-twitter','https://twitter.com/intent/tweet?text='+e(m+L)],['Facebook','fab fa-facebook-f','https://www.facebook.com/sharer/sharer.php?u='+e(L)]].map(s=>`<a class="btn ghost" target="_blank" rel="noopener" href="${s[2]}"><i class="${s[1]}"></i>${s[0]}</a>`).join('');
 $('#refs').innerHTML=[['Kwame A.','Active today',4.2],['Ama S.','Active yesterday',1.9],['Yaw B.','Idle for 12 days',.3],['Efua O.','Active today',2.7]].map(r=>`<div class="li"><span class="ic">${r[0][0]}</span><div><b>${r[0]}</b><small>${r[1]}</small></div><strong class="pos">+${usd(r[2])}</strong></div>`).join('');
},
cashout(){
 const M=[['FaucetPay (BTC)','fas fa-bolt',1,'Wallet address','Instant'],['PayPal','fab fa-paypal',5,'PayPal email','1–2 days'],['USDT (TRC20)','fas fa-coins',10,'TRC20 address','Within 24h']];let m=0;
 $('#meth').innerHTML=M.map((x,i)=>`<button type="button" class="mc" data-i="${i}"><i class="${x[1]}"></i><b>${x[0]}</b><small>Min ${usd(x[2])} · ${x[4]}</small></button>`).join('');
 const WK=['faucetpay','paypal','usdt'];
 const pick=i=>{m=i;$$('.mc').forEach((b,j)=>b.classList.toggle('on',j==i));$('#alb').textContent=M[i][3];$('#addr').value=FM.wallets()[WK[i]]||''}; // 6.4: saved wallet fills the address
 $('#meth').onclick=e=>{const b=e.target.closest('.mc');b&&pick(+b.dataset.i)};
 $('#max').onclick=()=>$('#amt').value=(Math.floor(FM.bal()*100+1e-6)/100).toFixed(2);
 const hist=()=>{const h=FM.tx().filter(t=>t.a<0&&t.n.startsWith('Withdrawal'));$('#hist').innerHTML=h.length?h.map(t=>{const p=t.d=='Just now';return `<div class="li"><span class="ic out"><i class="fas fa-arrow-up"></i></span><div><b>${t.n}</b><small>${t.d}</small></div><div class="r"><strong>${usd(t.a)}</strong><span class="st ${p?'wait':'ok'}">${p?'Pending':'Paid'}</span></div></div>`}).join(''):'<small>No withdrawals yet.</small>'};
 $('#cf').onsubmit=e=>{e.preventDefault();const a=+$('#amt').value,ad=$('#addr').value.trim(),er=$('#err');
  er.textContent=!ad?'Enter your '+M[m][3].toLowerCase()+'.':!(a>=M[m][2])?'Minimum for '+M[m][0]+' is '+usd(M[m][2])+'.':a>FM.bal()?'You only have '+usd(FM.bal())+' available.':'';
  if(er.textContent)return;
  FM.add(-a,'Withdrawal · '+M[m][0]);FM.stat('withdrawals');FM.toast('Withdrawal requested');e.target.reset();pick(m);hist()};
 pick(0);hist()
}};
FM.u={$,$$,S,usd,day};FM.OF=OF;window.FM=FM;FM.applyPrefs();FM.checkBadges();FM.dot();FM.sync();P[pg]&&P[pg]();
})();
