// Phase 6.3: PWA install (front end only). Loaded after favmoney.js, which provides window.FM.
// Registers the service worker, shows the Install app banner after the second visit, adds the menu item,
// and shows an offline message instead of running actions when there is no connection.
// Push notifications are NOT included (see "Deferred hooks" in features.md).
(()=>{
if(!window.FM)return;
const {$,$$,S}=FM.u,DAYS7=6048e5;
const ss={g:k=>{try{return sessionStorage.getItem('fm_'+k)}catch(e){return null}},s:(k,v)=>{try{sessionStorage.setItem('fm_'+k,v)}catch(e){}}};

// ---- Service worker (needs https or localhost) ----
if('serviceWorker' in navigator&&(location.protocol=='https:'||location.hostname=='localhost'||location.hostname=='127.0.0.1'))
 addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Service worker not registered',e)));

// ---- Visits: counted once per browser session, so the 2nd visit means the 2nd time the user comes back ----
if(ss.g('visit')!='1'){ss.s('visit','1');S.s('visits',S.g('visits',0)+1)}

// ---- Install state ----
const standalone=()=>matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream;
let evt=null;
// Returns {installed, canPrompt, ios, visits, online}. canPrompt = the browser offered its install prompt.
FM.pwa=()=>({installed:standalone()||S.g('installed',false),canPrompt:!!evt,ios,visits:S.g('visits',0),online:navigator.onLine});
// Opens the browser's install prompt. Returns {outcome:'accepted'|'dismissed'|'unavailable'}
FM.installApp=async()=>{if(!evt)return {outcome:'unavailable'};const e=evt;evt=null;try{e.prompt();const r=await e.userChoice;if(r.outcome=='accepted')S.s('installed',true);return {outcome:r.outcome}}catch(x){return {outcome:'unavailable'}}};

// ---- Message area: install banner and offline note, stacked above the bottom nav ----
document.body.insertAdjacentHTML('beforeend','<div class="pwa" id="pwa"></div>');
const box=$('#pwa');
const offline=()=>{let o=$('#pwaoff');if(navigator.onLine){if(o)o.remove();return}
 if(!o){box.insertAdjacentHTML('afterbegin','<div class="pwab off" id="pwaoff" role="status"><i class="fas fa-wifi" aria-hidden="true"></i><span>You are offline. You can browse, but claims, games and withdrawals are paused until you reconnect.</span></div>')}};
const banner=()=>{const b=$('#pwain'),m=FM.pwa(),dis=S.g('pwadis',0),ok=!m.installed&&m.visits>=2&&Date.now()-dis>DAYS7&&(m.canPrompt||m.ios);
 if(!ok){if(b)b.remove();return}if(b)return;
 box.insertAdjacentHTML('beforeend',`<div class="pwab" id="pwain" role="region" aria-label="Install FavMoney"><img src="icons/icon-192.png" alt="" width="40" height="40"><div><b>Install the FavMoney app</b><small>${m.ios&&!m.canPrompt?'Tap the Share button, then Add to Home Screen.':'Opens faster and sits on your home screen.'}</small></div>${m.canPrompt?'<button type="button" class="btn sm" data-i>Install</button>':''}<button type="button" class="x" data-n aria-label="Not now"><i class="fas fa-times"></i></button></div>`);
 $('#pwain').onclick=async e=>{if(e.target.closest('[data-n]')){S.s('pwadis',Date.now());banner();return}
  if(e.target.closest('[data-i]')){const r=await FM.installApp();if(r.outcome=='accepted')FM.toast('FavMoney installed');else S.s('pwadis',Date.now());banner()}}};

addEventListener('beforeinstallprompt',e=>{e.preventDefault();evt=e;setTimeout(banner,1200);menu()});
addEventListener('appinstalled',()=>{evt=null;S.s('installed',true);banner();menu();FM.toast('FavMoney installed')});
addEventListener('online',()=>{offline();FM.toast('Back online')});addEventListener('offline',()=>{offline();FM.toast('You are offline')});

// ---- Permanent "Install app" item in the left menu (Account section) ----
const menu=()=>{let a=$('#pwamenu');const m=FM.pwa(),h=m.installed?'<i class="fas fa-check-circle"></i>App installed':'<i class="fas fa-download"></i>Install app';
 if(!a){const s=$('.drawer a[href="settings.html"]');if(!s)return;s.insertAdjacentHTML('beforebegin','<a class="dl" id="pwamenu" role="button" href="#install"></a>');a=$('#pwamenu');
  a.onclick=async e=>{e.preventDefault();const m=FM.pwa();if(m.installed)return FM.toast('FavMoney is already installed on this device');
   if(m.canPrompt){const r=await FM.installApp();if(r.outcome=='accepted')FM.toast('FavMoney installed');menu();return}
   FM.toast(m.ios?'Tap the Share button, then Add to Home Screen':'Open your browser menu and choose Install app')}}
 if(a.dataset.h!=h){a.dataset.h=h;a.innerHTML=h}};

// ---- Offline guard: actions show a message instead of running ----
// UI-only controls stay usable offline (filters, tabs, copy, tooltips, reload); every other button and every form is paused.
const UI='.chip,.mc,[role=tab],[aria-pressed],#max,#copy,[onclick],.d:not(.now),summary';
const msg='You are offline. Reconnect to do this.';
document.addEventListener('click',e=>{if(navigator.onLine)return;const b=e.target.closest('main button');
 if(b&&!b.disabled&&!b.matches(UI)){e.preventDefault();e.stopImmediatePropagation();FM.toast(msg)}},true);
document.addEventListener('submit',e=>{if(navigator.onLine)return;e.preventDefault();e.stopImmediatePropagation();FM.toast(msg)},true);

menu();offline();banner();
})();
