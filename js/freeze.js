// Phase 6.2: streak freeze shop (Daily bonus page). Loaded after favmoney.js, which provides window.FM.
// Each FM.* below = one future API call; replace the body, keep the returned shape.
(()=>{
if(document.body.dataset.page!='daily'||!window.FM)return;
const {$,$$,S,usd}=FM.u,MAX=2,COST={xp:150,usd:.5}; // mock prices: one place to change them
// Returns {freezes, max, cost, xp, balance}. xp = XP available to spend; spending XP never lowers the level.
FM.freezeShop=()=>{const s=FM.status();return {freezes:s.freezes,max:MAX,cost:COST,xp:FM.progress().xp-S.g('xpspent',0),balance:FM.bal()}};
// method: 'xp' | 'usd'. Returns the shop state plus {method, paid}, or null if the purchase is not allowed.
FM.buyFreeze=m=>{const sh=FM.freezeShop();if(!COST[m]||sh.freezes>=MAX||(m=='xp'?sh.xp<COST.xp:sh.balance<COST.usd))return null;
 if(m=='xp')S.s('xpspent',S.g('xpspent',0)+COST.xp);else FM.add(-COST.usd,'Streak freeze');
 const s=S.g('streak');s.freezes++;S.s('streak',s);FM.sync();return {...FM.freezeShop(),method:m,paid:COST[m]}};

let ask=null;
const why=(m,sh)=>sh.freezes>=sh.max?'You already hold the maximum of '+sh.max+'.':m=='xp'&&sh.xp<COST.xp?'Need '+(COST.xp-sh.xp)+' more XP.':m=='usd'&&sh.balance<COST.usd?'Need '+usd(COST.usd-sh.balance)+' more.':'';
const draw=()=>{const box=$('#shop');try{const sh=FM.freezeShop(),pips=Array.from({length:sh.max},(_,i)=>`<i class="fas fa-shield-alt${i<sh.freezes?' pos':''}" style="${i<sh.freezes?'':'opacity:.3'}"></i>`).join(' ');
 const opt=(m,icon,label,have)=>{const w=why(m,sh),p=m=='xp'?COST.xp+' XP':usd(COST.usd);
  const act=ask==m?`<div class="r"><button class="btn sm" data-ok="${m}">Confirm</button> <button class="btn ghost sm" data-no>Cancel</button></div>`:`<button class="btn sm" data-buy="${m}" ${w?'disabled':''}>Buy</button>`;
  return `<div class="li"><span class="ic"><i class="fas ${icon}"></i></span><div><b>${ask==m?'Spend '+p+' for 1 freeze?':label+' · '+p}</b><small>${w||have}</small></div>${act}</div>`};
 $('#shield').textContent=sh.freezes;
 box.innerHTML=`<h3><i class="fas fa-shield-alt flame"></i> Streak freeze shop</h3><small>A freeze saves your streak if you miss a day. You can hold up to ${sh.max}.</small><p style="margin:10px 0 4px"><b>${sh.freezes} of ${sh.max} stored</b> &nbsp;${pips}</p>
 ${opt('xp','fa-star','Pay with XP','You have '+sh.xp+' XP to spend. Spending XP never lowers your level.')}${opt('usd','fa-wallet','Pay from balance','Your balance is '+usd(sh.balance)+'.')}`;
 }catch(e){console.error(e);box.innerHTML='<h3>Could not load. Try again</h3><button class="btn sm" onclick="location.reload()">Try again</button>'}};
$('#shop').onclick=e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.buy){ask=b.dataset.buy;return draw()}
 if('no' in b.dataset){ask=null;return draw()}
 if(b.dataset.ok){const r=FM.buyFreeze(b.dataset.ok);ask=null;FM.toast(r?'Streak freeze added · you now hold '+r.freezes:'Could not buy a freeze');draw()}};
draw();
})();
