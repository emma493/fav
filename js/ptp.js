FM.run(async function () {
  await FMShell.ready;
  const [link, countries, series] = await Promise.all([
    FM.api.getDirectLink(), FM.api.getCountries(), FM.api.getSeries(30),
  ]);

  const KINDS = {
    mainstream: {
      name: "Mainstream",
      points: ["For all audiences, no age limit", "Safe to share on any platform or group", "Selected by default"],
    },
    adult: {
      name: "Adult (18+)",
      points: ["Ads may be adult-oriented", "Switch back to Mainstream anytime"],
      warn: [0],
    },
  };
  const pct = Math.round((link.share || 0.6) * 100);

  /* ---- The two cards ---- */
  const cards = document.getElementById("link-cards");
  function drawCards() {
    cards.innerHTML = ["mainstream", "adult"].map((k) => {
      const kind = KINDS[k], on = link.link === k, info = link.links[k];
      return `
        <article class="card link-opt ${on ? "is-selected" : ""}" data-kind="${k}">
          <div class="link-opt__head">
            <h3 class="link-opt__name">${kind.name}</h3>
            ${on ? '<span class="pill pill--paid">Selected</span>' : ""}
          </div>
          <ul>
            ${kind.points.map((t, i) => `<li class="${(kind.warn || []).includes(i) ? "warn" : ""}">${t}</li>`).join("")}
            <li>You earn ${pct}% of the link's revenue</li>
            <li>${info.cpm ? `Recent average: $${info.cpm.toFixed(2)} per 1,000 views` : "Average CPM appears after the first reports"}</li>
          </ul>
          <button class="btn ${on ? "" : "btn--primary"}" data-pick="${k}" ${on ? "disabled" : ""}>${on ? "Selected" : "Select " + kind.name}</button>
        </article>`;
    }).join("");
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
  cards.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-pick]");
    if (!btn) return;
    const kind = btn.dataset.pick;
    btn.disabled = true;
    try {
      await FM.api.setLinkType({ link: kind });
      link.link = kind;
      drawCards(); drawLink();
      FM.toast(kind === "adult" ? "Adult link selected" : "Mainstream link selected", "success");
    } catch (err) {
      btn.disabled = false;
      throw err;
    }
  });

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
  if (link.updatedAt) {
    const t = new Date(link.updatedAt);
    if (!isNaN(t)) {
      const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
      document.getElementById("freshness").textContent =
        `You earn ${pct}% of what the link makes. Stats updated ${mins < 1 ? "just now" : mins + " min ago"}, following our ad partner's reports.`;
    }
  }
});
