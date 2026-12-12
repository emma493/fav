// Admin page. Every request goes to /api/admin/* with your login token; the Worker decides who is an admin.
// All text is added with textContent (never innerHTML), so nothing a user typed can run as code.
(() => {
  "use strict";
  const app = document.getElementById("app");
  const TABS = ["withdrawals", "users", "analytics", "log", "overview"];

  /* ---------- tiny helpers ---------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }
  // Like replaceChildren, but accepts lists and skips empty values
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
  const money = (n) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (n) => (n > 0 ? "+" : n < 0 ? "-" : "") + money(Math.abs(n));
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? String(iso || "") : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); };
  const short = (s, n = 10) => (s && s.length > n + 2 ? s.slice(0, n) + "…" : s || "");

  function toast(msg, type = "ok") {
    const t = h("div", { class: "toast " + type, role: "status" }, msg);
    document.body.append(t);
    setTimeout(() => t.remove(), 2800);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Copy failed", "err"); }
  }

  async function api(path, method = "GET", payload) {
    const res = await fetch("/api/admin/" + path, {
      method, credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { location.replace("/favadmins/login"); const e = new Error("Please log in"); e.status = 401; throw e; }
    if (!res.ok) { const e = new Error(data.error || "Request failed"); e.status = res.status; throw e; }
    return data;
  }

  // Run an action from a button: disables it while working and shows errors as a toast.
  async function run(btn, fn) {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (e) { toast(e.message, "err"); }
    finally { if (btn) btn.disabled = false; }
  }

  /* ---------- pop-up form ---------- */
  // fields: [{ name, label, type, required, hint, maxlength, pattern, placeholder, step }]
  // onConfirm(values) runs while the pop-up stays open; if it throws, the message shows inside the pop-up.
  function ask({ title, intro, fields = [], confirm = "Confirm", danger = false, onConfirm }) {
    return new Promise((resolve) => {
      const err = h("p", { class: "hint", style: "color:var(--danger)", role: "alert" });
      const okBtn = h("button", { class: "btn " + (danger ? "btn-danger" : "btn-gold"), type: "submit" }, confirm);
      const form = h("form", { novalidate: true });
      const inputs = {};
      for (const f of fields) {
        const el = f.type === "textarea"
          ? h("textarea", { rows: 3, maxlength: f.maxlength })
          : h("input", { type: f.type || "text", step: f.step, maxlength: f.maxlength, pattern: f.pattern, autocomplete: "off", inputmode: f.inputmode });
        el.name = f.name; el.required = !!f.required; if (f.placeholder) el.placeholder = f.placeholder;
        inputs[f.name] = el;
        form.append(h("label", { for: "f-" + f.name }, f.label), el, f.hint ? h("div", { class: "hint" }, f.hint) : null);
        el.id = "f-" + f.name;
      }
      const dlg = h("dialog", {}, h("div", { class: "dlg-in" },
        h("h3", {}, title), intro ? h("p", { class: "muted" }, intro) : null, form, err,
        h("div", { class: "actions" }, okBtn, h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, "Cancel"))));
      // the confirm button lives outside <form>, so wire it to the form
      okBtn.setAttribute("form", "ask-form"); form.id = "ask-form";
      let done = false;
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        err.textContent = ""; okBtn.disabled = true;
        const values = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
        try { await onConfirm(values); done = true; dlg.close(); }
        catch (ex) { err.textContent = ex.message; okBtn.disabled = false; }
      });
      dlg.addEventListener("close", () => { dlg.remove(); resolve(done); });
      document.body.append(dlg);
      dlg.showModal();
      const first = Object.values(inputs)[0]; if (first) first.focus();
    });
  }

  /* ---------- screens before login ---------- */
  function gate(title, text, ...extra) {
    document.getElementById("tabs").hidden = true;
    app.replaceChildren(h("div", { class: "center" }, h("h2", {}, title), h("p", { class: "muted" }, text), ...extra));
  }

  /* ---------- withdrawals ---------- */
  let seq = 0;                // ignore slow answers from a tab you already left
  let wFilter = "pending";

  function setBadge(n) {
    const b = document.getElementById("pending-badge");
    b.textContent = n; b.hidden = !n;
  }

  async function viewWithdrawals() {
    const mine = ++seq;
    const list = h("div", {}, h("div", { class: "empty" }, "Loading..."));
    const chips = h("div", { class: "row" },
      ["pending", "paid", "rejected", "all"].map((s) =>
        h("button", { class: "chip" + (s === wFilter ? " on" : ""), type: "button", onclick: () => { wFilter = s; viewWithdrawals(); } }, s[0].toUpperCase() + s.slice(1))),
      h("span", { class: "grow" }),
      h("button", { class: "btn btn-sm", type: "button", onclick: viewWithdrawals }, h("i", { class: "fas fa-sync-alt" }), "Refresh"));
    app.replaceChildren(h("h2", {}, "Withdrawals"), chips, list);
    try {
      const rows = await api("withdrawals?status=" + wFilter);
      if (mine !== seq) return;
      if (wFilter === "pending") setBadge(rows.length);
      list.replaceChildren(...(rows.length ? rows.map(withdrawalCard) : [h("div", { class: "empty" }, "Nothing here.")]));
    } catch (e) { if (mine === seq) list.replaceChildren(h("div", { class: "empty" }, e.message)); }
  }

  function withdrawalCard(w) {
    const actions = w.status !== "pending" ? null : h("div", { class: "actions" },
      h("button", { class: "btn btn-gold", type: "button", onclick: () => payDialog(w) }, h("i", { class: "fas fa-check" }), "Mark paid"),
      h("button", { class: "btn btn-danger", type: "button", onclick: () => rejectDialog(w) }, h("i", { class: "fas fa-times" }), "Reject"));
    const result = w.status === "paid" ? h("div", { class: "muted" }, "Transaction: ", h("span", { class: "mono" }, w.txHash || "-"))
      : w.status === "rejected" ? h("div", { class: "muted" }, "Reason: " + (w.reason || "-")) : null;
    return h("div", { class: "card" },
      h("div", { class: "split" },
        h("div", {},
          h("div", { class: "muted" }, w.network),
          h("div", { class: "big" }, "Send " + money(w.send)),
          h("div", { class: "muted" }, `Requested ${money(w.amount)} · fee ${money(w.fee)}`)),
        h("div", { class: "right" }, h("span", { class: "pill " + w.status }, w.status), h("div", { class: "muted" }, when(w.at)))),
      h("div", {}, h("button", { class: "linklike", type: "button", onclick: () => openUser(w.uid) }, w.email)),
      h("div", { class: "box" }, h("span", { class: "mono" }, w.address),
        h("button", { class: "btn btn-sm", type: "button", onclick: () => copy(w.address) }, "Copy")),
      result, actions);
  }

  const afterChange = () => { if (location.hash.slice(1) === "withdrawals" || !location.hash) viewWithdrawals(); };

  function payDialog(w) {
    return ask({
      title: "Mark as paid",
      intro: `Do this only after you have sent ${money(w.send)} (${w.network}) to the address on the card.`,
      fields: [{ name: "txHash", label: "Transaction ID", required: true, maxlength: 128, pattern: "[A-Za-z0-9]{8,128}",
                 hint: "Paste the transaction hash from your wallet or exchange (letters and numbers only)." }],
      confirm: "Mark paid",
      onConfirm: async (v) => { await api("withdrawals/" + w.id, "POST", { status: "paid", txHash: v.txHash }); toast("Marked as paid"); afterChange(); },
    });
  }
  function rejectDialog(w) {
    return ask({
      title: "Reject withdrawal",
      intro: `${money(w.amount)} goes back to the user's balance, and they will see your reason.`,
      fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, maxlength: 200, hint: "3 to 200 characters, for example: Wallet address looks wrong." }],
      confirm: "Reject and refund", danger: true,
      onConfirm: async (v) => { await api("withdrawals/" + w.id, "POST", { status: "rejected", reason: v.reason }); toast("Rejected and refunded"); afterChange(); },
    });
  }

  /* ---------- users ---------- */
  async function viewUsers() {
    const mine = ++seq;
    const results = h("div", { class: "card" }, h("div", { class: "empty" }, "Loading..."));
    const input = h("input", { type: "search", placeholder: "Exact email, invite code or user ID", autocomplete: "off", "aria-label": "Search users" });
    const search = async () => {
      results.replaceChildren(h("div", { class: "empty" }, "Searching..."));
      try {
        const rows = await api("users?q=" + encodeURIComponent(input.value.trim()));
        if (mine !== seq) return;
        results.replaceChildren(...(rows.length ? rows.map(userLine) : [h("div", { class: "empty" }, "No user found. Search needs the exact email.")]));
      } catch (e) { results.replaceChildren(h("div", { class: "empty" }, e.message)); }
    };
    const form = h("form", { class: "search", onsubmit: (e) => { e.preventDefault(); search(); } },
      input, h("button", { class: "btn btn-gold", type: "submit" }, h("i", { class: "fas fa-search" }), "Search"));
    app.replaceChildren(h("h2", {}, "Users"), form, h("p", { class: "muted" }, "Leave empty to see the newest signups."), results);
    search();
  }

  function userLine(u) {
    return h("div", { class: "list-row" },
      h("div", {}, h("button", { class: "linklike", type: "button", onclick: () => openUser(u.uid) }, u.email),
        h("div", { class: "muted" }, `${money(u.balance)} · joined ${when(u.joined)}`)),
      h("span", { class: "pill " + u.status }, u.status));
  }

  async function openUser(uid) {
    const body = h("div", { class: "dlg-in" }, h("div", { class: "empty" }, "Loading..."));
    const dlg = h("dialog", {}, body);
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg); dlg.showModal();
    const load = async () => {
      try { renderUser(await api("users/" + encodeURIComponent(uid)), body, dlg, load); }
      catch (e) { body.replaceChildren(h("p", {}, e.message), h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, "Close")); }
    };
    load();
  }

  function renderUser(d, body, dlg, reload) {
    const banned = d.status === "banned";
    const adjust = () => {
      const opId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()) + Date.now()).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 24).padEnd(12, "0");
      return ask({
        title: "Adjust balance",
        intro: `${d.email} · current balance ${money(d.balance)}`,
        fields: [
          { name: "amount", label: "Amount in USD", type: "number", step: "0.01", required: true, inputmode: "decimal", hint: "Use a minus sign to take money away, for example -2.50. Maximum $1,000 each time." },
          { name: "reason", label: "Reason (only you see this)", required: true, maxlength: 200 },
          { name: "note", label: "Note shown to the user (optional)", maxlength: 60, hint: "Appears in their activity list. Empty shows \"Balance adjustment\"." },
        ],
        confirm: "Apply",
        onConfirm: async (v) => { await api(`users/${d.uid}/adjust`, "POST", { opId, amount: v.amount, reason: v.reason, note: v.note || undefined }); toast("Balance updated"); reload(); },
      });
    };
    const ban = () => ask({
      title: banned ? "Unban user" : "Ban user",
      intro: banned ? `${d.email} will be able to log in and use the site again.` : `${d.email} can no longer use the site. Their balance is kept.`,
      fields: banned ? [] : [{ name: "reason", label: "Reason", type: "textarea", required: true, maxlength: 200 }],
      confirm: banned ? "Unban" : "Ban", danger: !banned,
      onConfirm: async (v) => { await api(`users/${d.uid}/status`, "POST", { status: banned ? "active" : "banned", reason: v.reason }); toast(banned ? "User unbanned" : "User banned"); reload(); afterUsersChange(); },
    });

    const kv = (k, v) => h("tr", {}, h("th", {}, k), h("td", { style: "white-space:normal" }, v));
    fill(body,
      h("div", { class: "split" },
        h("div", {}, h("h3", {}, d.email), h("div", { class: "muted" }, d.name + " · joined " + when(d.joined))),
        h("span", { class: "pill " + d.status }, d.status)),
      banned && d.banReason ? h("p", { class: "muted" }, "Ban reason: " + d.banReason) : null,
      h("div", { class: "stats", style: "margin:14px 0" },
        h("div", { class: "stat" }, "Balance", h("b", {}, money(d.balance))),
        h("div", { class: "stat" }, "Total earned", h("b", {}, money(d.totalEarned))),
        h("div", { class: "stat" }, "Withdrawn", h("b", {}, money(d.totalWithdrawn)))),
      h("div", { class: "scroll" }, h("table", {},
        kv("User ID", h("span", { class: "mono" }, d.uid)),
        kv("Invite code", h("span", { class: "mono" }, d.code)),
        kv("Invited by", d.referredBy ? h("button", { class: "linklike", type: "button", onclick: () => openUser(d.referredBy.uid) }, d.referredBy.email) : "Nobody"),
        kv("Friends invited", String(d.referrals)),
        kv("Last seen", d.lastSeen || "Not yet"),
        kv("Wallet", d.wallet ? h("span", { class: "mono" }, d.wallet.network + ": " + d.wallet.address) : "Not saved"),
        kv("Pending withdrawal", d.pendingWithdrawal ? "Yes" : "No"))),
      h("div", { class: "actions" },
        h("button", { class: "btn btn-gold", type: "button", onclick: adjust }, h("i", { class: "fas fa-plus-minus" }), "Adjust balance"),
        h("button", { class: "btn " + (banned ? "" : "btn-danger"), type: "button", onclick: ban }, h("i", { class: "fas fa-ban" }), banned ? "Unban" : "Ban"),
        h("button", { class: "btn", type: "button", onclick: () => dlg.close() }, "Close")),
      h("h3", { style: "margin-top:20px" }, "Withdrawals"),
      d.withdrawals.length
        ? h("div", { class: "scroll" }, h("table", {},
            h("tr", {}, ["Date", "Network", "Amount", "Status", "Detail"].map((x) => h("th", {}, x))),
            d.withdrawals.map((w) => h("tr", {}, h("td", {}, when(w.at)), h("td", {}, w.network), h("td", {}, money(w.amount)),
              h("td", {}, h("span", { class: "pill " + w.status }, w.status)),
              h("td", { class: "mono" }, w.status === "paid" ? short(w.txHash, 14) : w.status === "rejected" ? (w.reason || "") : "")))))
        : h("p", { class: "muted" }, "None."),
      h("h3", { style: "margin-top:20px" }, "Recent activity"),
      d.activity.length
        ? d.activity.map((a) => h("div", { class: "list-row" }, h("div", {}, a.label, h("div", { class: "muted" }, when(a.at))), h("b", {}, signed(a.amount))))
        : h("p", { class: "muted" }, "None."));
  }
  const afterUsersChange = () => { if (location.hash.slice(1) === "users") viewUsers(); };

  /* ---------- audit log ---------- */
  const ACTIONS = {
    "withdrawal.paid": "Paid withdrawal", "withdrawal.rejected": "Rejected withdrawal",
    "user.ban": "Banned user", "user.unban": "Unbanned user", "user.adjust": "Adjusted balance",
  };
  function logDetail(r) {
    const d = r.detail || {};
    if (r.action === "user.adjust") return `${signed((d.amountCents || 0) / 100)} (${money((d.balanceBefore || 0) / 100)} → ${money((d.balanceAfter || 0) / 100)})`;
    if (r.action.startsWith("withdrawal.")) return `${money((d.amountCents || 0) / 100)} · ${d.network || ""}${d.txHash ? " · tx " + short(d.txHash, 12) : ""}`;
    return "";
  }
  async function viewLog() {
    const mine = ++seq;
    const box = h("div", { class: "card" }, h("div", { class: "empty" }, "Loading..."));
    app.replaceChildren(h("h2", {}, "Audit log"), h("p", { class: "muted" }, "Every money or account change you make is recorded here. Newest first, last 50."), box);
    try {
      const rows = await api("log");
      if (mine !== seq) return;
      box.replaceChildren(...(rows.length ? rows.map((r) => h("div", { class: "list-row" },
        h("div", {},
          h("b", {}, ACTIONS[r.action] || r.action),
          h("div", { class: "muted" }, logDetail(r)),
          r.reason ? h("div", { class: "muted" }, "Reason: " + r.reason) : null,
          h("div", { class: "muted" }, when(r.at) + " · by " + (r.via === "key" ? "admin key" : short(r.by, 8)))),
        r.targetUid ? h("button", { class: "btn btn-sm", type: "button", onclick: () => openUser(r.targetUid) }, "User") : null))
        : [h("div", { class: "empty" }, "Nothing yet.")]));
    } catch (e) { box.replaceChildren(h("div", { class: "empty" }, e.message)); }
  }


  /* ---------- analytics ---------- */
  let aDays = 30;
  let liveTimer = null;
  const stopLive = () => { clearInterval(liveTimer); liveTimer = null; };

  const NS = "http://www.w3.org/2000/svg";
  function sv(tag, attrs, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    for (const kid of kids.flat()) if (kid != null) el.append(kid);
    return el;
  }
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  const pct = (a, b) => (b ? (Math.round((a / b) * 1000) / 10) + "%" : "–");
  const dshort = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const flagOf = (code) => (/^[A-Z]{2}$/.test(code) && code !== "ZZ" ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : "🌐");
  const NAMES = {
    facebook_app: "Facebook app", instagram_app: "Instagram app", tiktok_app: "TikTok app", webview: "Android WebView",
    x: "X (Twitter)", macos: "macOS", ios: "iOS", chromeos: "ChromeOS", direct: "Direct / typed", invite: "Invite links",
    app: "Other apps", uc: "UC Browser", duckduckgo: "DuckDuckGo", whatsapp: "WhatsApp", youtube: "YouTube", tiktok: "TikTok",
    home: "Home page", ptp: "Direct Link page", signup: "Sign up", login: "Log in", other: "Other",
  };
  const nice = (k) => NAMES[k] || String(k).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const COLORS = { gold: "#F7A600", mint: "#35D0BA", blue: "#60a5fa" };

  // Round the top of a chart to a friendly number whose quarters (or fifths) are whole
  function niceMax(v) {
    if (v <= 4) return Math.max(1, Math.ceil(v));
    const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }
  const stepsFor = (max) => (max % 4 === 0 ? 4 : max % 5 === 0 ? 5 : max % 3 === 0 ? 3 : max);

  // kind: "line" | "bars" | "stack". series: [{ name, color, values }]
  function chart({ labels, series, kind }) {
    const W = 480, H = 200, L = 40, R = 8, T = 10, B = 24, pw = W - L - R, ph = H - T - B, n = labels.length;
    const columns = labels.map((_, i) => series.map((s) => s.values[i] || 0));
    const high = columns.map((c) => (kind === "stack" ? c.reduce((a, b) => a + b, 0) : Math.max(...c)));
    const max = niceMax(Math.max(1, ...high));
    const y = (v) => T + ph - (v / max) * ph;
    const x = (i) => L + (kind === "line" ? (n === 1 ? pw / 2 : (i * pw) / (n - 1)) : ((i + 0.5) * pw) / n);
    const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": series.map((s) => s.name).join(", ") + " per day" });

    const steps = stepsFor(max);
    for (let t = 0; t <= steps; t++) {
      const v = (max * t) / steps;
      svg.append(sv("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }),
        sv("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end" }, num(v)));
    }
    [...new Set([0, Math.floor((n - 1) / 2), n - 1])].forEach((i) =>
      svg.append(sv("text", { x: x(i), y: H - 6, "text-anchor": i === 0 ? "start" : i === n - 1 ? "end" : "middle" }, dshort(labels[i]))));

    if (kind === "line") {
      series.forEach((s, k) => {
        const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
        if (k === 0 && n > 1) svg.append(sv("polygon", { points: `${x(0)},${y(0)} ${pts.join(" ")} ${x(n - 1)},${y(0)}`, fill: s.color, opacity: ".12" }));
        svg.append(sv("polyline", { points: pts.join(" "), fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      });
    } else {
      const bw = Math.max(2, (pw / n) * 0.7);
      columns.forEach((c, i) => {
        let acc = 0;
        series.forEach((s, k) => {
          const v = c[k], base = kind === "stack" ? acc : 0;
          if (v > 0) svg.append(sv("rect", { x: x(i) - bw / 2, y: y(base + v), width: bw, height: Math.max(1, y(base) - y(base + v)), rx: 2, fill: s.color }));
          acc += v;
        });
      });
    }
    // Invisible hover columns: the browser shows the <title> as a tooltip
    labels.forEach((d, i) => svg.append(sv("rect", { class: "hov", x: x(i) - pw / n / 2, y: T, width: pw / n, height: ph, fill: "transparent" },
      sv("title", {}, dshort(d) + "\n" + series.map((s, k) => `${s.name}: ${num(columns[i][k])}`).join("\n")))));

    const legend = series.length > 1 ? h("div", { class: "legend" }, series.map((s) => h("span", {}, h("i", { style: "background:" + s.color }), s.name))) : null;
    return h("div", {}, legend, svg);
  }

  // Rows of: label, bar, number. rows: [{ label, value, note? }]
  function barList(rows, total, mint) {
    if (!rows.length || !rows.some((r) => r.value)) return h("p", { class: "muted" }, "No data yet.");
    const max = Math.max(1, ...rows.map((r) => r.value));
    return rows.map((r) => h("div", { class: "bl" },
      h("span", { class: "bl-l", title: r.label }, r.label),
      h("span", { class: "bar" + (mint ? " mint" : "") }, h("i", { style: `width:${Math.max(2, (r.value / max) * 100)}%` })),
      h("span", { class: "bl-v" }, num(r.value) + (total ? " · " + pct(r.value, total) : "") + (r.note ? " · " + r.note : ""))));
  }

  const card = (title, ...kids) => h("div", { class: "card" }, h("h3", { style: "margin-bottom:8px" }, title), ...kids);
  const tile = (label, value, sub, warn) => h("div", { class: "stat" + (warn ? " warn" : "") }, label, h("b", {}, value), sub ? h("small", {}, sub) : null);

  function liveCard(o) {
    return h("div", { class: "card live", id: "live-card" },
      h("span", { class: "live-dot", "aria-hidden": "true" }),
      h("div", {}, h("div", { class: "muted" }, "Online now (last " + Math.round(o.windowSeconds / 60) + " minutes)"),
        h("div", { class: "big" }, num(o.members + o.guests))),
      h("div", { class: "muted" }, `${num(o.members)} signed-in members · ${num(o.guests)} visitors`));
  }

  async function viewAnalytics() {
    const mine = ++seq;
    stopLive();
    const body = h("div", {}, h("div", { class: "empty" }, "Loading..."));
    const chips = h("div", { class: "row" },
      [7, 30, 90].map((n) => h("button", { class: "chip" + (n === aDays ? " on" : ""), type: "button", onclick: () => { aDays = n; viewAnalytics(); } }, n + " days")),
      h("span", { class: "grow" }),
      h("button", { class: "btn btn-sm", type: "button", onclick: viewAnalytics }, h("i", { class: "fas fa-sync-alt" }), "Refresh"));
    app.replaceChildren(h("h2", {}, "Analytics"), chips, body);

    let d;
    try { d = await api("analytics?days=" + aDays); }
    catch (e) { if (mine === seq) body.replaceChildren(h("div", { class: "empty" }, e.message)); return; }
    if (mine !== seq) return;

    const t = d.totals, days = d.series.map((r) => r.date), col = (f) => d.series.map((r) => r[f]);
    const empty = !t.visitors && !t.signups && !t.linkViews;

    fill(body,
      liveCard(d.online),
      empty ? h("p", { class: "muted" }, "No data in this period yet. Numbers start counting from the moment this update is live, and appear as people visit.") : null,

      h("div", { class: "stats", style: "margin-bottom:12px" },
        tile("Visitors", num(t.visitors), "unique per day, added up"),
        tile("New visitors", num(t.newVisitors), pct(t.newVisitors, t.visitors)),
        tile("Returning visitors", num(t.returningVisitors), pct(t.returningVisitors, t.visitors) + " of visitors"),
        tile("Page views", num(t.pageviews), t.visitors ? (t.pageviews / t.visitors).toFixed(1) + " per visitor" : ""),
        tile("Signups", num(t.signups), `${num(t.signupsReferred)} invited · ${num(t.signupsOrganic)} organic`),
        tile("Visitor → signup", pct(t.signups, t.visitors)),
        tile("Direct Link views", num(t.linkViews)),
        tile("Installed-app visitors", num(t.pwaVisitors), pct(t.pwaVisitors, t.visitors) + " of visitors")),

      h("div", { class: "stats", style: "margin-bottom:12px" },
        tile("Active members today", num(d.active.today)),
        tile("Active, last 7 days", num(d.active.week)),
        tile("Active, last 30 days", num(d.active.month)),
        tile("Withdrawals asked", num(t.withdrawals), money(t.withdrawalUsd) + " requested"),
        tile("Paid out", num(t.withdrawalsPaid), money(t.paidUsd) + " sent"),
        tile("Rejected", num(t.withdrawalsRejected))),

      h("div", { class: "grid2" },
        card("Visitors and page views", chart({ labels: days, kind: "line", series: [
          { name: "Page views", color: COLORS.blue, values: col("pageviews") }, { name: "Visitors", color: COLORS.gold, values: col("visitors") }] })),
        card("New and returning visitors", chart({ labels: days, kind: "stack", series: [
          { name: "New", color: COLORS.gold, values: col("newVisitors") }, { name: "Returning", color: COLORS.mint, values: col("returningVisitors") }] })),
        card("Signups per day", chart({ labels: days, kind: "stack", series: [
          { name: "Invited", color: COLORS.mint, values: col("signupsReferred") }, { name: "Organic", color: COLORS.gold, values: col("signupsOrganic") }] })),
        card("Direct Link views per day", chart({ labels: days, kind: "bars", series: [{ name: "Views", color: COLORS.gold, values: col("linkViews") }] })),
        card("Active members per day", chart({ labels: days, kind: "bars", series: [{ name: "Active members", color: COLORS.mint, values: col("activeUsers") }] })),
        card("Withdrawals asked per day", chart({ labels: days, kind: "bars", series: [{ name: "Withdrawals", color: COLORS.blue, values: col("withdrawals") }] }))),

      h("div", { style: "height:12px" }),
      card("Countries",
        d.countries.length ? h("div", { class: "scroll" }, h("table", {},
          h("tr", {}, h("th", {}, "Country"), h("th", { class: "num" }, "Visitors"), h("th", { class: "num" }, "Link views"), h("th", { class: "num" }, "Signups")),
          d.countries.map((c) => h("tr", {}, h("td", {}, flagOf(c.code) + "  " + c.name),
            h("td", { class: "num" }, num(c.visitors)), h("td", { class: "num" }, num(c.linkViews)), h("td", { class: "num" }, num(c.signups)))))) : h("p", { class: "muted" }, "No data yet.")),

      h("div", { style: "height:12px" }),
      h("div", { class: "grid2" },
        card("Device type", barList(d.devices.map((x) => ({ label: nice(x.name), value: x.count, note: x.signups ? num(x.signups) + " signups" : "" })), t.visitors)),
        card("Browsers", barList(d.browsers.map((x) => ({ label: nice(x.name), value: x.count })), t.visitors)),
        card("Operating systems", barList(d.os.map((x) => ({ label: nice(x.name), value: x.count })), t.visitors)),
        card("Where visitors come from", barList(d.sources.map((x) => ({ label: nice(x.name), value: x.count })), t.visitors)),
        card("Pages", barList(d.pages.map((x) => ({ label: nice(x.name), value: x.views, note: num(x.visitors) + " visitors" })))),
        card("Signup funnel", barList(d.funnel.map((f, i) => ({ label: f.label, value: f.count, note: i ? pct(f.count, d.funnel[i - 1].count) + " of previous" : "" })), 0, true))),

      h("div", { style: "height:12px" }),
      h("div", { class: "grid2" },
        card("Top earners", d.earners.length ? d.earners.map((u, i) => h("div", { class: "list-row" },
          h("button", { class: "linklike", type: "button", onclick: () => openUser(u.uid) }, `${i + 1}. ${u.email}`), h("b", {}, money(u.amount)))) : h("p", { class: "muted" }, "None yet.")),
        card("Top inviters", d.inviters.length ? d.inviters.map((u, i) => h("div", { class: "list-row" },
          h("button", { class: "linklike", type: "button", onclick: () => openUser(u.uid) }, `${i + 1}. ${u.email}`), h("b", {}, num(u.count) + " friends"))) : h("p", { class: "muted" }, "None yet. Counted from the day this update went live.")),
        card("Traffic watch (Direct Links today)",
          h("p", { class: "muted", style: "margin-top:0" }, "Busiest links today. A flag means the traffic looks unusual and is worth checking before paying out."),
          d.watch.length ? d.watch.map((w) => h("div", { class: "list-row", style: "align-items:flex-start" },
            h("div", {}, h("button", { class: "linklike", type: "button", onclick: () => openUser(w.uid) }, w.email || w.uid),
              w.reasons.map((r) => h("div", { class: "muted" }, "⚠ " + r))),
            h("div", { class: "right" }, h("b", {}, num(w.views)), h("div", {}, h("span", { class: "pill " + (w.reasons.length ? "flag" : "ok") }, w.reasons.length ? "check" : "normal")))))
            : h("p", { class: "muted" }, "No link traffic today."))),

      h("p", { class: "muted", style: "margin-top:14px" }, "All days are UTC. Visitors are counted once per day; the same person on two days counts twice in the totals. Returning means the browser was first seen on an earlier day (needs the analytics cookie; visitors who block it count as new). Generated " + when(d.generatedAt) + "."));

    // Keep the "online now" card fresh while this tab is open
    liveTimer = setInterval(async () => {
      const old = document.getElementById("live-card");
      if (!old || mine !== seq) return stopLive();
      try { old.replaceWith(liveCard(await api("online"))); } catch { /* try again next time */ }
    }, 20000);
  }

  /* ---------- overview ---------- */
  async function viewOverview() {
    const mine = ++seq;
    const box = h("div", { class: "stats" }, h("div", { class: "empty" }, "Loading..."));
    app.replaceChildren(h("h2", {}, "Overview"), box);
    try {
      const s = await api("stats");
      if (mine !== seq) return;
      const tile = (label, value, warn) => h("div", { class: "stat" + (warn ? " warn" : "") }, label, h("b", {}, value));
      box.replaceChildren(
        tile("Pending withdrawals", String(s.pendingCount), s.pendingCount > 0),
        tile("To send now", money(s.pendingToSend), s.pendingCount > 0),
        tile("Users", String(s.users)),
        tile("Signups today (UTC)", String(s.signupsToday)),
        tile("Owed to users", money(s.owedToUsers)),
        tile("Paid out so far", money(s.paidOut)),
        tile("Views today (UTC)", String(s.viewsToday)),
        tile("Banned users", String(s.banned)));
      setBadge(s.pendingCount);
      if (s.capped) app.append(h("p", { class: "muted" }, "Some numbers are capped at 500 rows."));
    } catch (e) { box.replaceChildren(h("div", { class: "empty" }, e.message)); }
  }

  /* ---------- start up ---------- */
  function route() {
    const tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "withdrawals";
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    stopLive();
    ({ withdrawals: viewWithdrawals, users: viewUsers, analytics: viewAnalytics, log: viewLog, overview: viewOverview })[tab]();
  }

  async function boot() {
    let me;
    try { me = await api("me"); }
    catch (e) { return e.status === 401 ? undefined : gate("Something went wrong", e.message); }
    document.getElementById("who-email").textContent = me.email || "";
    document.getElementById("who").hidden = false;
    document.getElementById("tabs").hidden = false;
    document.getElementById("signout").addEventListener("click", async () => {
      await fetch("/api/admin/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" } }).catch(() => {});
      location.replace("/favadmins/login");
    });
    window.addEventListener("hashchange", route);
    route();
    if (location.hash.slice(1) && location.hash.slice(1) !== "withdrawals") api("withdrawals?status=pending").then((r) => setBadge(r.length)).catch(() => {});
  }
  boot();
})();
