// Install App: side menu item + pop-up card. Loaded in <head> so the browser's install signal is never missed.
(function () {
  "use strict";
  const SNOOZE_KEY = "fm_install_snooze";
  const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isInApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram|; wv\)/i.test(ua);
  const isPhone = isIOS || /android/i.test(ua);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  if (standalone) { document.documentElement.classList.add("is-installed"); return; }

  let deferred = null;   // the browser's saved install prompt
  let autoTimer = null;

  const snoozed = () => {
    try { return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) || 0) < SNOOZE_MS; }
    catch { return false; }
  };
  const snooze = () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now())); } catch {} };
  const closeCard = () => document.getElementById("install-card")?.remove();

  function helpText() {
    if (isInApp) return "Open favmoney.site in Chrome or Safari, then install from there.";
    if (isIOS) return "Tap the Share button, then \"Add to Home Screen\".";
    if (isPhone) return "Open your browser menu, then tap \"Install app\" or \"Add to Home screen\".";
    return "Use the install icon in the address bar, or your browser menu. No option there? Open this site in Chrome or Edge. Already installed? Open FavMoney from your apps.";
  }

  function showCard(showHelp) {
    closeCard();
    const card = document.createElement("div");
    card.id = "install-card";
    card.className = "install-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Install FavMoney");
    card.innerHTML =
      '<img src="/icons/coin-192.png" alt="" width="44" height="44">' +
      '<div class="install-card__text"><strong>Install FavMoney</strong><span></span></div>' +
      '<button type="button" class="btn btn--primary" data-card-action></button>' +
      '<button type="button" class="install-card__close" aria-label="Dismiss">&times;</button>';
    const help = showHelp || !deferred;
    card.querySelector("span").textContent = help ? helpText() : "One tap to your dashboard.";
    const action = card.querySelector("[data-card-action]");
    action.textContent = help ? "OK" : "Install";
    action.onclick = () => { if (help) { snooze(); closeCard(); } else install(); };
    card.querySelector(".install-card__close").onclick = () => { snooze(); closeCard(); };
    document.body.appendChild(card);
  }

  async function install() {
    if (!deferred) { showCard(true); return; }
    const event = deferred;
    deferred = null;                       // a prompt can only be used once
    event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome !== "accepted") snooze();
    closeCard();
  }

  // Pop-up card: only when we can really help, and not if dismissed in the last 7 days
  function autoShow() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => {
      if (!snoozed() && (deferred || isIOS) && !document.getElementById("install-card")) showCard(false);
    }, 3000);
  }

  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    if (document.readyState === "complete") autoShow();
  });
  addEventListener("load", autoShow);
  addEventListener("appinstalled", () => {
    deferred = null;
    closeCard();
    document.documentElement.classList.add("is-installed");
  });

  // The side menu is loaded later by shell.js, so listen on the whole document
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-install]")) return;
    document.getElementById("drawer-close")?.click();
    install();
  });
})();