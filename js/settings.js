// Phase 6.4: Settings page. Loaded after favmoney.js, which provides window.FM, FM.prefs and the preference switches.
// Each FM.* below = one future API call; replace the body, keep the returned shape.
(()=>{
if(!window.FM||document.body.dataset.page!='settings')return;
const {$,$$,S}=FM.u,esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---- MOCK ACTIONS ----
// Returns {ok:true, profile} or {ok:false, error}
FM.saveProfile=name=>{name=String(name||'').trim().replace(/\s+/g,' ');
 if(name.length<2||name.length>24)return {ok:false,error:'Display name must be 2 to 24 characters.'};
 S.s('profile',{...S.g('profile',{}),name});FM.sync();return {ok:true,profile:FM.profile()}};
// Per-method checks. Returns {ok:true, wallets} or {ok:false, error, field}
const WCHK={faucetpay:v=>/^\S{6,100}$/.test(v)?'':'Enter a valid FaucetPay address or email.',
 paypal:v=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)?'':'Enter a valid PayPal email.',
 usdt:v=>/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(v)?'':'A TRC20 address starts with T and has 34 characters.'};
FM.saveWallets=w=>{const out={};for(const k in WCHK){const v=String(w[k]||'').trim();if(v){const e=WCHK[k](v);if(e)return {ok:false,error:e,field:k}}out[k]=v}
 S.s('wallets',out);return {ok:true,wallets:FM.wallets()}};
// Returns {ok:true, changedAt} or {ok:false, error, field}. The password is never stored in the mock.
FM.changePassword=(cur,next,again)=>{
 if(!cur)return {ok:false,error:'Enter your current password.',field:'pw0'};
 if(next.length<8)return {ok:false,error:'New password must be at least 8 characters.',field:'pw1'};
 if(next==cur)return {ok:false,error:'Choose a password you have not used just now.',field:'pw1'};
 if(next!=again)return {ok:false,error:'The new passwords do not match.',field:'pw2'};
 const changedAt=Date.now();S.s('pwat',changedAt);return {ok:true,changedAt}};
const dev=()=>{const u=navigator.userAgent,b=/edg/i.test(u)?'Edge':/chrome|crios/i.test(u)?'Chrome':/firefox|fxios/i.test(u)?'Firefox':/safari/i.test(u)?'Safari':'Browser',
 o=/android/i.test(u)?'Android':/iphone|ipad|ipod/i.test(u)?'iOS':/windows/i.test(u)?'Windows':/mac/i.test(u)?'macOS':/linux/i.test(u)?'Linux':'this device';return b+' on '+o};
// Returns [{id, device, place, lastActive, current}]. Timestamps come from the server in production.
FM.sessions=()=>{let s=S.g('sessions',null);if(!s){const n=Date.now();s=[{id:'s1',device:'Chrome on Windows',place:'Accra, Ghana',t:n-36e5*30},{id:'s2',device:'Safari on iOS',place:'Kumasi, Ghana',t:n-864e5*5}];S.s('sessions',s)}
 return [{id:'cur',device:dev(),place:'This device',lastActive:Date.now(),current:true},...s.map(x=>({id:x.id,device:x.device,place:x.place,lastActive:x.t,current:false}))]};
FM.endSession=id=>{const s=S.g('sessions',[]),n=s.filter(x=>x.id!=id);if(n.length==s.length)return null;S.s('sessions',n);return {ended:id,left:n.length}};
FM.logoutAll=()=>{S.s('sessions',[]);return {ok:true}};

// ---- UI ----
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<2?'Active now':m<60?m+' min ago':m<1440?Math.round(m/60)+'h ago':Math.round(m/1440)+' days ago'};
const fail=(id,msg,f)=>{$(id).textContent=msg;if(f){const i=$('#'+f);i&&i.focus()}};
const load=fn=>{try{fn()}catch(e){console.error(e);$('.wrap').insertAdjacentHTML('afterbegin','<div class="card" role="alert" style="margin-bottom:16px"><h3>Could not load. Try again</h3><button class="btn sm" onclick="location.reload()">Try again</button></div>')}};

load(()=>{
 const p=FM.profile(),w=FM.wallets();$('#pname').value=p.name;$('#pmail').value=p.email;
 for(const k in w)$('#w-'+k).value=w[k];
 const at=S.g('pwat',0);$('#pwdate').textContent=at?'Password changed '+ago(at)+'.':'';
});

$('#pf').onsubmit=e=>{e.preventDefault();$('#perr').textContent='';const r=FM.saveProfile($('#pname').value);
 if(!r.ok)return fail('#perr',r.error,'pname');$('#pname').value=r.profile.name;FM.toast('Profile saved')};

$('#wf').onsubmit=e=>{e.preventDefault();$('#werr').textContent='';
 const r=FM.saveWallets({faucetpay:$('#w-faucetpay').value,paypal:$('#w-paypal').value,usdt:$('#w-usdt').value});
 if(!r.ok)return fail('#werr',r.error,'w-'+r.field);
 for(const k in r.wallets)$('#w-'+k).value=r.wallets[k];FM.toast('Wallets saved')};

$('#cpwf').onsubmit=e=>{e.preventDefault();$('#serr').textContent='';
 const r=FM.changePassword($('#pw0').value,$('#pw1').value,$('#pw2').value);
 if(!r.ok)return fail('#serr',r.error,r.field);
 e.target.reset();$('#pwshow').onchange();$('#pwdate').textContent='Password changed just now.';FM.toast('Password updated')};
$('#pwshow').onchange=()=>['pw0','pw1','pw2'].forEach(i=>$('#'+i).type=$('#pwshow').checked?'text':'password');

const drawSess=()=>{const s=FM.sessions(),o=s.filter(x=>!x.current);
 $('#sess').innerHTML=s.map(x=>`<div class="li"><span class="ic"><i class="fas fa-${/iOS|Android/.test(x.device)?'mobile-alt':'laptop'}" aria-hidden="true"></i></span><div><b>${esc(x.device)}${x.current?' <span class="st ok">This device</span>':''}</b><small>${esc(x.place)} · ${x.current?'Active now':ago(x.lastActive)}</small></div>${x.current?'':`<button type="button" class="btn ghost sm" data-end="${x.id}" aria-label="Sign out ${esc(x.device)}">Sign out</button>`}</div>`).join('')
 +(o.length?'':'<small style="display:block;padding-top:8px">No other devices are signed in.</small>')};
$('#sess').onclick=e=>{const b=e.target.closest('[data-end]');if(!b)return;if(FM.endSession(b.dataset.end)){FM.toast('Device signed out');drawSess()}};
drawSess();

let ask=false;
const drawDz=()=>{$('#dz').innerHTML=`<h3><i class="fas fa-exclamation-triangle" aria-hidden="true"></i> Log out of all devices</h3><small>Signs you out everywhere, including this device. Your earnings and settings are kept.</small>
 <div style="margin-top:12px">${ask?'<p style="margin:0 0 10px"><b>Log out of every device?</b></p><button type="button" class="btn danger" data-ok>Yes, log out everywhere</button> <button type="button" class="btn ghost" data-no>Cancel</button>':'<button type="button" class="btn ghost danger" data-ask>Log out of all devices</button>'}</div>`;
 const f=$('#dz button');ask&&f&&f.focus()};
$('#dz').onclick=e=>{const b=e.target.closest('button');if(!b)return;
 if('ask' in b.dataset){ask=true;return drawDz()}
 if('no' in b.dataset){ask=false;return drawDz()}
 if('ok' in b.dataset){FM.logoutAll();FM.toast('Logged out of all devices');setTimeout(()=>location.href='index.html',900)}};
drawDz();
})();
