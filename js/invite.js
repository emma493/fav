FM.run(async function () {
  await FMShell.ready;
  const { link, rate, list } = await FM.api.getReferrals();
  const pct = Math.round(rate * 100) + "%";
  document.getElementById("rate-big").textContent = pct;
  document.getElementById("rate-step").textContent = pct;

  document.getElementById("invite-link").value = link;
  document.getElementById("invite-copy").onclick = () => FM.copy(link);

  const u = encodeURIComponent(link);
  const t = encodeURIComponent("Earn money by sharing a link on FavMoney");
  const icons = {
    Telegram: "fa-brands fa-telegram",
    WhatsApp: "fa-brands fa-whatsapp",
    X: "fa-brands fa-x-twitter",
  };
  document.getElementById("invite-share").innerHTML = [
    ["Telegram", `https://t.me/share/url?url=${u}&text=${t}`],
    ["WhatsApp", `https://wa.me/?text=${t}%20${u}`],
    ["X",        `https://twitter.com/intent/tweet?url=${u}&text=${t}`],
  ].map(([n, h]) => `<a class="btn" target="_blank" rel="noopener" href="${h}"><i class="${icons[n]}" aria-hidden="true"></i>${n}</a>`).join("");
  if (navigator.share) {
    const b = document.createElement("button");
    b.className = "btn"; b.type = "button";
    b.innerHTML = '<i class="fa-solid fa-share-nodes" aria-hidden="true"></i>Share…';
    b.onclick = () => navigator.share({ title: "FavMoney", url: link }).catch(() => {});
    document.getElementById("invite-share").prepend(b);
  }

  const active = list.filter(r => r.status === "active").length;
  const total  = list.reduce((a, r) => a + r.earnedYou, 0);

  document.getElementById("invite-stats").innerHTML = [
    ["Invited",           list.length],
    ["Active",            active],
    ["Commission rate",   pct],
    ["Commission earned", "$" + FM.fmt.usd(total)],
  ].map(([l, v]) => `<div class="card stat"><span class="stat__label">${l}</span><span class="stat__value">${v}</span></div>`).join("");

  if (!list.length) {
    document.getElementById("ref-empty").hidden = false;
    return;
  }
  // Names arrive already masked (j***n). Keep that rule when real data arrives.
  document.getElementById("ref-table").innerHTML = `
    <thead><tr><th>User</th><th>Joined</th><th class="num">You earned</th><th>Status</th></tr></thead>
    <tbody>${list.map(r => `
      <tr><td>${FM.esc(r.name)}</td><td>${FM.fmt.date(r.joined)}</td>
          <td class="num">$${FM.fmt.usd(r.earnedYou)}</td>
          <td><span class="pill ${r.status === "active" ? "pill--paid" : "pill--pending"}">${FM.esc(r.status)}</span></td></tr>`).join("")}</tbody>`;
});
