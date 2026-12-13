window.FM = window.FM || {};

FM.config = {
  siteName: "FavMoney",
  currency: "USD",
  requireAuth: false,        // front end only; flip to true when the backend exists
  loginUrl: "login.html",
};

FM.fmt = {
  usd: (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  int: (n) => Number(n).toLocaleString("en-US"),
  // UTC so "2026-12-09" never shows as Dec 8 in timezones behind UTC
  date: (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  dateLong: (iso) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }),
};

FM.toast = (msg, type = "info") => {
  const t = document.createElement("div");
  t.className = `toast toast--${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 2400);
};

FM.copy = async (text) => {
  try { await navigator.clipboard.writeText(text); FM.toast("Copied", "success"); }
  catch { FM.toast("Copy failed", "danger"); }
};

// Fill every [data-bind="x"] with the value from mock data
FM.bind = (obj) => {
  document.querySelectorAll("[data-bind]").forEach(el => {
    const v = obj[el.dataset.bind];
    if (v !== undefined) el.textContent = v;
  });
};

// Logout stub (login.html is untouched, so we simply navigate there)
document.addEventListener("click", (e) => {
  if (e.target.closest("#logout-link, [data-logout]")) {
    e.preventDefault();
    const out = window.fb ? window.fb.auth.signOut() : Promise.resolve();
    out.finally(() => { location.href = FM.config.loginUrl; });
  }
});

// After shell loads, show the balance in the top bar
(window.FMShell ? FMShell.ready : Promise.resolve()).then(async () => {
  if (!FM.api) return;
  const user = await FM.api.getUser();
  FM.bind({ balance: FM.fmt.usd(user.balance) });
});

// Escape text before putting it into innerHTML (names, labels from the API)
FM.esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Shared by the Cashout and Settings pages. Keep every placeholder here so it is easy to change later.
const CASHOUT = {
  min: 10.00,                      // must match MIN_WITHDRAWAL in src/index.js
  networks: {
    usdt_trc20: {
      label: "USDT (TRC20)",
      fee: 1.00,
      feeText: "1 USDT fee",
      // Tron address: starts with T, 34 chars, base58
      pattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
      placeholder: "T… (34 characters)",
      hint: "Send only to a TRON (TRC20) address.",
    },
    solana: {
      label: "Solana (SOL)",
      fee: 0,
      feeText: "No fee",
      // Solana address: base58, 32 to 44 chars
      pattern: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
      // A TRON address is also valid base58, so catch that mix-up explicitly
      notThis: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
      notThisMsg: "That looks like a TRON address, not Solana",
      placeholder: "Your Solana wallet address",
      hint: "Send only to a Solana address.",
    },
  },
};

/* Run a page's init. If anything throws, show a toast and a Retry card
   instead of leaving a blank page. */
FM.run = async function (init, attempt = 0) {
  document.getElementById("load-error")?.remove();
  try { await init(); }
  catch (e) {
    console.error(e);
    if (attempt < 2) {                       // two silent retries before showing the card
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      return FM.run(init, attempt + 1);
    }
    FM.toast("Something went wrong", "danger");
    const box = document.createElement("section");
    box.id = "load-error"; box.className = "card empty";
    box.innerHTML = '<p>We could not load this page.</p><button type="button" class="btn btn--primary">Retry</button>';
    box.querySelector("button").onclick = () => FM.run(init);
    document.getElementById("main")?.prepend(box);
  }
};

// Service worker (only on https or localhost)
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
