FM.run(async function () {
  await FMShell.ready;
  const [link, countries, series] = await Promise.all([
    FM.api.getDirectLink(), FM.api.getCountries(), FM.api.getSeries(30),
  ]);

  const KINDS = {
    mainstream: {
      name: "Mainstream",
      badge: ["Default", "pill--soft"],
      points: ["For all audiences, no age limit", "Safe to share on any platform or group"],
    },
    adult: {
      name: "Adult (18+)",
      badge: ["High earnings", "pill--hi"],
      points: ["Ads may be adult-oriented"],
      warn: [0],
    },
  };

  const pct = Math.round((link.share || 0.6) * 100);

  /* ---- The two cards ---- */
  const cards = document.getElementById("link-cards");
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-9"/></svg>';

  function drawCards() {
    cards.innerHTML = ["mainstream", "adult"].map((k) => {
      const kind = KINDS[k], on = link.link === k, info = link.links[k];
      return `
        <article class="card link-opt ${on ? "is-selected" : ""}" role="radio" tabindex="0"
                 aria-checked="${on}" data-pick="${k}">
          <div class="link-opt__body">
            <div class="link-opt__head">
              <h3 class="link-opt__name">${kind.name}</h3>
              <span class="pill ${kind.badge[1]}">${kind.badge[0]}</span>
            </div>
            <ul>
              ${kind.points.map((t, i) => `<li class="${(kind.warn || []).includes(i) ? "warn" : ""}">${t}</li>`).join("")}
            </ul>
          </div>
          <span class="link-opt__radio" aria-hidden="true">${CHECK}</span>
          <p class="link-opt__meta">You earn ${pct}% of the link's revenue · ${info.cpm ? `Recent average: $${info.cpm.toFixed(2)} per 1,000 views` : "Average CPM appears after the first reports"}</p>
        </article>`;
    }).join("") + '<p class="link-choice__note">You can switch back to Mainstream anytime.</p>';
  }

  /* ---- The link box, share buttons and QR follow the selected card ---- */
  const input = document.getElementById("direct-link");
  const row = document.getElementById("share-row");
  const qr = document.getElementById("qr");
  let currentUrl = link.url;
  document.getElementById("copy-btn").onclick = () => FM.copy(currentUrl);

  function drawLink() {
    currentUrl = link.links[link.link].url;
    input.value = currentUrl;
    document.getElementById("link-kind").textContent = KINDS[link.link].name;

    const u = encodeURIComponent(currentUrl), t = encodeURIComponent("Check this out");
    const targets = [
      ["Telegram", `https://t.me/share/url?url=${u}&text=${t}`],
      ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
      ["X",        `https://twitter.com/intent/tweet?url=${u}&text=${t}`],
      ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ];
    row.innerHTML = targets.map(([n, h]) =>
      `<a class="btn" target="_blank" rel="noopener" href="${h}">${n}</a>`).join("");
    if (navigator.share) {
      const b = document.createElement("button");
      b.className = "btn"; b.textContent = "Share…";
      b.onclick = () => navigator.share({ title: "FavMoney", url: currentUrl }).catch(() => {});
      row.prepend(b);
    }
    qr.innerHTML = "";
    if (window.QRCode) {
      qr.hidden = false;
      new QRCode(qr, { text: currentUrl, width: 140, height: 140, colorDark: "#0a0d14", colorLight: "#ffffff" });
    }
  }

  /* ---- Picking a card ---- */
  async function pick(card) {
    const kind = card.dataset.pick;
    if (!kind || kind === link.link || card.getAttribute("aria-busy") === "true") return;
    card.setAttribute("aria-busy", "true");
    try {
      await FM.api.setLinkType({ link: kind });
      link.link = kind;
      drawCards(); drawLink();
      FM.toast(kind === "adult" ? "Adult link selected" : "Mainstream link selected", "success");
    } catch (err) {
      card.removeAttribute("aria-busy");
      throw err;   // js/data.js shows the error toast
    }
  }

  cards.onclick = (e) => {
    const card = e.target.closest("[data-pick]");
    if (card) pick(card);
  };
  cards.onkeydown = (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-pick]");
    if (!card) return;
    e.preventDefault();
    pick(card);
  };

  drawCards();
  drawLink();

  /* ---- Numbers ---- */
  const views = series.reduce((a, p) => a + p.views, 0);
  const earned = series.reduce((a, p) => a + p.earned, 0);
  const avgCpm = views ? earned / views * 1000 : link.cpm;
  document.getElementById("link-stats").innerHTML = [
    ["Valid views (30d)", FM.fmt.int(views)],
    ["Earned (30d)",      "$" + FM.fmt.usd(earned)],
    ["Avg CPM",           "$" + avgCpm.toFixed(2)],
    ["Countries",         countries.length],
  ].map(([l, v]) => `<div class="card stat"><span class="stat__label">${l}</span><span class="stat__value">${v}</span></div>`).join("");

  document.getElementById("cpm-table").innerHTML = countries.length ? `
    <thead><tr><th>Country</th><th class="num">Your CPM (per 1,000)</th></tr></thead>
    <tbody>${countries.map(c => `<tr><td>${FM.esc(c.name)}</td><td class="num">$${c.cpm.toFixed(2)}</td></tr>`).join("")}</tbody>`
    : `<tbody><tr><td><div class="empty">CPM rates will appear here.</div></td></tr></tbody>`;

  // Show how fresh Adsterra's numbers are (we follow their reports)
  const fresh = document.getElementById("freshness");
  if (fresh && link.updatedAt) {
    const t = new Date(link.updatedAt);
    if (!isNaN(t)) {
      const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
      fresh.textContent =
        `You earn ${pct}% of what the link makes. Stats updated ${mins < 1 ? "just now" : mins + " min ago"}, following our ad partner's reports.`;
    }
  }
});
