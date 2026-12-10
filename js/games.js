// Games page. Loaded after favmoney.js, which provides window.FM.
// Every prize is decided by an FM.* call BEFORE any animation starts; the page only plays it back.
(()=>{
if(document.body.dataset.page!='games'||!window.FM)return;
const {$,$$,S,usd}=FM.u,{BOX,WHEEL,SCR,SYM,LUCKY,LIM}=FM.gcfg,{cum}=FM.cfg;
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches,wait=ms=>new Promise(r=>setTimeout(r,ms));
const p2=n=>String(n).padStart(2,'0');
const hms=ms=>{const s=Math.max(0,Math.ceil(ms/1e3)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+p2(m):m)+':'+p2(s%60)};
// the balance in the top bar stays frozen until the prize is revealed
const hold=()=>{FM.hold=(FM.hold||0)+1},release=()=>{FM.hold=Math.max(0,(FM.hold||0)-1);FM.sync()};
const countUp=(el,v)=>new Promise(res=>{const t0=performance.now(),d=still()?0:700,step=t=>{const k=d?Math.min((t-t0)/d,1):1;el.textContent=k<1?'+$'+(v*k).toFixed(3):'+'+usd(v);k<1?requestAnimationFrame(step):res()};step(t0)});
const pct=(w,a)=>String(+(w/a.reduce((t,x)=>t+x[1],0)*100).toFixed(1))+'%';
const odds=a=>[...a].sort((x,y)=>x[0]-y[0]).map(([p,w])=>(p?usd(p):'No match')+' ('+pct(w,a)+')').join(', ');
const busy=new Set();let spinning=false,lkRes=null,rot=0,card=null,done=true,down=false,moves=0;
const G=()=>FM.games();

// ---- rules panels ----
$('#r-box').textContent='Each box has its own timer: hourly every 1 hour ('+usd(BOX.hourly.min)+' to '+usd(BOX.hourly.max)+'), 6-hour every 6 hours ('+usd(BOX.six.min)+' to '+usd(BOX.six.max)+') and daily every 24 hours ('+usd(BOX.daily.min)+' to '+usd(BOX.daily.max)+'). The prize is picked at random inside the range. It is added to your balance when you open the box.';
$('#r-spin').textContent='You get 1 free spin every day. Level-ups (+1 per level) and the daily task chest (+1) add extra spins. Prizes and odds: '+odds(WHEEL)+'. The result is decided before the wheel turns, and the prize is added to your balance.';
$('#r-scr').textContent='You get '+LIM.scratch+' cards a day. Three matching symbols win. Chances: '+odds(SCR)+'. The result is decided when you get the card, so scratching or using Reveal all gives the same outcome. Any prize is added to your balance.';
$('#r-lk').textContent='Unlocked at level '+LIM.luckyLevel+'. You can pick 1 of 3 boxes once a day. Each box holds: '+odds(LUCKY)+'. The prize is added to your balance.';

// ---- timed boxes ----
$('#boxes').innerHTML=Object.entries(BOX).map(([id,b])=>`<div class="card bxc" data-id="${id}"><div class="bxh"><span class="ic"><i class="fas fa-${b.icon}"></i></span><div><h3>${b.name}</h3><small>${usd(b.min)} to ${usd(b.max)}</small></div></div><div class="bx" aria-hidden="true"><span class="bd"></span><span class="lid"></span></div><b class="won" aria-live="polite"></b><button class="btn full">Open</button></div>`).join('');
$('#boxes').onclick=async e=>{const btn=e.target.closest('button');if(!btn||btn.disabled)return;const c=btn.closest('.bxc'),id=c.dataset.id;
 // Deferred hook: run CAPTCHA here, before FM.openBox
 hold();const r=FM.openBox(id);if(!r){release();return tick()}
 busy.add(id);btn.disabled=true;$('.bx',c).classList.add('open');c.classList.add('used');
 await wait(still()?0:600);await countUp($('.won',c),r.prize);busy.delete(id);release();FM.toast('Box opened +'+usd(r.prize));tick()};

// ---- spin wheel ----
const COL=['#F7A600','#11161f','#35D0BA','#1c2330'],TXT=['#1A1200','#E8ECF2','#06201c','#E8ECF2'];
$('#wsvg').innerHTML=WHEEL.map(([p],i)=>{const a=k=>(k*45-90)*Math.PI/180,pt=k=>(150+146*Math.cos(a(k))).toFixed(2)+' '+(150+146*Math.sin(a(k))).toFixed(2);
 return `<path d="M150 150L${pt(i)}A146 146 0 0 1 ${pt(i+1)}Z" fill="${COL[i%4]}" stroke="#0B0E13" stroke-width="2"/><text transform="rotate(${i*45+22.5} 150 150)" x="150" y="46" text-anchor="middle" font-family="Space Grotesk,sans-serif" font-weight="700" font-size="17" fill="${TXT[i%4]}">${usd(p)}</text>`}).join('')+'<circle cx="150" cy="150" r="16" fill="#0B0E13" stroke="#F7A600" stroke-width="3"/>';
$('#spin').onclick=async()=>{if(spinning)return;
 // Deferred hook: run CAPTCHA here, before FM.spin
 hold();const r=FM.spin();if(!r){release();return tick()}
 spinning=true;const res=$('#spinres');res.classList.remove('on');tick();
 const target=(360-(r.index*45+22.5+(Math.random()-.5)*30)+720)%360; // lands inside the segment the server picked
 rot+=(still()?0:1800)+((target-rot%360)+360)%360;$('#wsvg').style.transform='rotate('+rot+'deg)';
 await wait(still()?0:4100);spinning=false;release();res.classList.add('on');await countUp(res,r.prize);res.textContent='You won '+usd(r.prize);FM.toast('Spin wheel +'+usd(r.prize));tick()};

// ---- scratch card ----
const cv=$('#scv'),ctx=cv.getContext('2d',{willReadFrequently:true}),W=cv.width,H=cv.height,NAME=['Lemon','Apple','Star','Gem'];
const paint=()=>{const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#8d98aa');g.addColorStop(.5,'#dfe5ee');g.addColorStop(1,'#8d98aa');
 ctx.globalCompositeOperation='source-over';ctx.fillStyle=g;ctx.fillRect(0,0,W,H);for(let i=0;i<300;i++){ctx.fillStyle='rgba('+(i%2?'255,255,255':'0,0,0')+',.07)';ctx.fillRect(Math.random()*W,Math.random()*H,2,3+Math.random()*12)}cv.classList.remove('gone')};
const show=c=>{$('#sym').innerHTML=[0,1,2].map(i=>c?`<div><i class="fas fa-${SYM[c.symbols[i]]}"></i><small>${NAME[c.symbols[i]]}</small></div>`:'<div><i class="fas fa-question"></i></div>').join('');$('#sym').setAttribute('aria-hidden',c?'true':'false')};
const begin=c=>{card=c;done=false;moves=0;show(c);paint();cv.classList.add('on');$('#schint').textContent='Scratch here';$('#scres').textContent=''};
const cleared=()=>{const d=ctx.getImageData(0,0,W,H).data;let n=0,t=0;for(let i=3;i<d.length;i+=160){t++;if(d[i]<128)n++}return n/t};
const finish=()=>{if(!card||done)return;done=true;const c=card;card=null;cv.classList.add('gone');cv.classList.remove('on');$('#schint').textContent='';$('#sym').setAttribute('aria-hidden','false');
 FM.scratchDone();const r=$('#scres');r.textContent=c.prize?'You won '+usd(c.prize):'No match. Try another card.';r.style.color=c.prize?'':'var(--mut)';release();FM.toast(c.prize?'Scratch card +'+usd(c.prize):'No match this time');tick()};
const xy=e=>{const b=cv.getBoundingClientRect();return [(e.clientX-b.left)*W/b.width,(e.clientY-b.top)*H/b.height]};
cv.onpointerdown=e=>{if(!card||done)return;down=true;cv.setPointerCapture(e.pointerId);$('#schint').textContent='';const [x,y]=xy(e);ctx.globalCompositeOperation='destination-out';ctx.lineWidth=30;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.1,y);ctx.stroke()};
cv.onpointermove=e=>{if(!down||done)return;const [x,y]=xy(e);ctx.lineTo(x,y);ctx.stroke();if(++moves%6==0&&cleared()>.55)finish()};
cv.onpointerup=cv.onpointercancel=()=>{down=false;if(card&&!done&&cleared()>.55)finish()};
$('#sget').onclick=()=>{if(card)return;
 // Deferred hook: run CAPTCHA here, before FM.scratch
 hold();const c=FM.scratch();if(!c){release();return tick()}begin(c);tick()};
$('#sall').onclick=finish;

// ---- lucky box ----
const lk=$('#lucky');lk.innerHTML=[0,1,2].map(i=>`<button class="lkb" data-i="${i}" aria-label="Lucky box ${i+1}"><i class="fas fa-gift"></i><b></b></button>`).join('');
lk.onclick=async e=>{const b=e.target.closest('.lkb');if(!b||b.disabled)return;
 // Deferred hook: run CAPTCHA here, before FM.luckyBox
 hold();const r=FM.luckyBox(+b.dataset.i);if(!r){release();return tick()}
 lkRes=r;$$('.lkb',lk).forEach((x,i)=>{x.disabled=true;x.classList.add('shown');x.classList.toggle('dim',i!=r.pick);x.classList.toggle('win',i==r.pick);$('i',x).className='fas fa-box-open';if(i!=r.pick)$('b',x).textContent=usd(r.boxes[i])});
 await countUp($('b',b),r.prize);$('#lkres').textContent='You won '+usd(r.prize);release();FM.toast('Lucky box +'+usd(r.prize));tick()};

// ---- one timer drives every button, so a locked button always says why ----
function tick(){const g=G(),now=Date.now();
 g.boxes.forEach(b=>{const c=$('.bxc[data-id='+b.id+']'),btn=$('button',c),r=b.readyAt-now;
  if(r<=0&&!busy.has(b.id)&&c.classList.contains('used')){c.classList.remove('used');$('.bx',c).classList.remove('open');$('.won',c).textContent=''}
  btn.disabled=r>0||busy.has(b.id);btn.textContent=r>0?'Ready in '+hms(r):'Open'});
 $('#spinct').textContent='Free spins: '+g.spinsLeft;const sb=$('#spin');sb.disabled=spinning||!g.spinsLeft;sb.textContent=spinning?'Spinning…':g.spinsLeft?'Spin':'Next free spin in '+hms(g.resetsAt-now);
 $('#scleft').textContent='Cards left today: '+g.scratchLeft;const sg=$('#sget');sg.disabled=!!card||!g.scratchLeft;sg.textContent=card?'Scratch the card':g.scratchLeft?'Get a scratch card':'Next cards in '+hms(g.resetsAt-now);$('#sall').disabled=!card;
 const l=g.lucky;if(!l.played&&lkRes){lkRes=null;$('#lkres').textContent='';$$('.lkb',lk).forEach(x=>{x.className='lkb';$('b',x).textContent=''})}
 $$('.lkb',lk).forEach(x=>{x.disabled=!l.unlocked||l.played;if(!lkRes)$('i',x).className='fas fa-'+(l.unlocked?'gift':'lock')});
 $('#lkst').textContent=!l.unlocked?'Unlocks at level '+LIM.luckyLevel+' (you are level '+FM.level()+')':l.played?'Next box in '+hms(g.resetsAt-now):'1 play a day'}

// ---- demo buttons ----
$('#demo').onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;
 if(b.dataset.d=='lv8'){S.s('xp',Math.max(S.g('xp',785),cum(LIM.luckyLevel)));FM.sync();FM.toast('Level '+FM.level()+' reached (demo)')}
 if(b.dataset.d=='spin'){FM.addSpin(1);FM.toast('Added 1 free spin (demo)')}
 if(b.dataset.d=='reset'){['boxes','spins','scratch','scratchActive','lucky'].forEach(k=>localStorage.removeItem('fm_'+k));return location.reload()}
 tick()};

try{const g=G();paint();show(null);$('#schint').textContent='Tap “Get a scratch card” to start';
 if(g.scratchActive){hold();$$('[data-bal]').forEach(x=>x.textContent=usd(FM.bal()-g.scratchActive.prize));begin(g.scratchActive)} // unrevealed card from before a refresh
 tick();setInterval(tick,1000)}
catch(e){$('.wrap').innerHTML='<div class="card"><h3>Could not load</h3><p>Something went wrong. Try again.</p><button class="btn" onclick="location.reload()">Try again</button></div>'}
})();
