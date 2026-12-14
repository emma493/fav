function lineChart(el, points) {
  const W = 600, H = 200, P = 24;
  const max = Math.max(...points.map(p => p.earned), 0.01);
  const x = i => P + (i * (W - P * 2)) / Math.max(points.length - 1, 1);
  const y = v => H - P - (v / max) * (H - P * 2);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.earned).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`;

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f59e0b" stop-opacity=".35"/>
          <stop offset="1" stop-color="#f59e0b" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#fill)"/>
      <path d="${line}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>`;
}

FM.run(async function () {
  await FMShell.ready;

  const [user, series, countries, activity, refs, link] = await Promise.all([
    FM.api.getUser(), FM.api.getSeries(30), FM.api.getCountries(), FM.api.getActivity(),
    FM.api.getReferrals(), FM.api.getDirectLink(),
  ]);

  FM.bind({ balance: FM.fmt.usd(user.balance), pending: FM.fmt.usd(user.pending) });
  document.getElementById("first-name").textContent = user.name.split(" ")[0];

  const sum = (arr, k = "earned") => arr.reduce((a, p) => a + p[k], 0);
  const tile = (label, value) => `
    <div class="card stat">
      <span class="stat__label">${label}</span>
      <span class="stat__value">${value}</span>
    </div>`;
  const usd = (n) => "$" + FM.fmt.usd(n);

  // 2. Stat tiles
  const drawTiles = (series) => {
    document.getElementById("tiles").innerHTML = [
      ["Today",        usd(sum(series.slice(-1)))],
      ["Yesterday",    usd(sum(series.slice(-2, -1)))],
      ["Last 7 days",  usd(sum(series.slice(-7)))],
      ["Last 30 days", usd(sum(series))],
    ].map(([l, v]) => tile(l, v)).join("");
  };
  drawTiles(series);

  // 3. Chart (or empty state for a user with no data)
  const chartEl = document.getElementById("chart");
  if (sum(series, "views") === 0) {
    chartEl.style.height = "auto";
    chartEl.innerHTML = `
      <div class="empty">
        <p>No earnings yet. Share your Direct Link to start earning.</p>
        <a class="btn btn--primary" href="ptp.html">Get my link</a>
      </div>`;
    document.getElementById("range").hidden = true;
  } else {
    const draw = (days) => lineChart(chartEl, series.slice(-days));
    draw(7);
    document.getElementById("range").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      document.querySelectorAll("#range button").forEach(x => x.classList.toggle("is-on", x === b));
      draw(+b.dataset.days);
    });
  }

  // 4. Quick stats
  const inviteEarned = refs.list.reduce((a, r) => a + r.earnedYou, 0);
  const drawQuick = (series) => {
    const views30 = sum(series, "views");
    document.getElementById("quick").innerHTML = [
      ["Valid views (30d)", FM.fmt.int(views30)],
      ["Avg CPM",           usd(views30 ? sum(series) / views30 * 1000 : link.cpm)],
      ["Invite earnings",   usd(inviteEarned)],
      ["Total withdrawn",   usd(user.totalWithdrawn)],
    ].map(([l, v]) => tile(l, v)).join("");
  };
  drawQuick(series);

  // 5. Top countries: real earnings from Adsterra's reports. Refreshes by itself every minute.
  const estText = (n) => n >= 0.01 ? "$" + n.toFixed(2) : n >= 0.0001 ? "$" + n.toFixed(4) : n > 0 ? "<$0.0001" : "$0.00";
  const drawCountries = (list) => {
    document.getElementById("countries").innerHTML = list.length ? `
      <thead><tr><th>Country</th><th class="num">Views</th><th class="num">Est.</th></tr></thead>
      <tbody>${list.map(c => `
        <tr><td>${FM.esc(c.name)}</td><td class="num">${FM.fmt.int(c.views)}</td>
            <td class="num est">${estText(c.est)}</td></tr>`).join("")}</tbody>`
      : `<tbody><tr><td><div class="empty">No traffic yet.</div></td></tr></tbody>`;
  };
  drawCountries(countries);

  // Live refresh: only while the tab is visible, only one timer even if FM.run retries
  if (!window.__dashTimer) {
    window.__dashTimer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const [c, s] = await Promise.all([FM.api.getCountries(), FM.api.getSeries(30)]);
        drawCountries(c); drawTiles(s); drawQuick(s);
      } catch { /* try again next minute */ }
    }, 60000);
  }

  // 6. Recent activity
  document.getElementById("activity").innerHTML = activity.length ? activity.map(a => `
    <li><span>${FM.esc(a.label)}<br><small class="stat__sub">${FM.fmt.date(a.at)}</small></span>
        <b class="${a.amount >= 0 ? "up" : "down"}">${a.amount >= 0 ? "+" : "-"}$${FM.fmt.usd(Math.abs(a.amount))}</b></li>`).join("")
    : `<li><div class="empty" style="width:100%">Nothing here yet.</div></li>`;
});
