FM.run(async function () {
  await FMShell.ready;
  const [u, refs] = await Promise.all([FM.api.getUser(), FM.api.getReferrals()]);
  const initials = u.name.split(/\s+/).filter(Boolean).map(s => s[0]).join("").slice(0, 2).toUpperCase() || "?";

  document.getElementById("p-initials").textContent = initials;
  document.getElementById("p-name").textContent = u.name;
  document.getElementById("p-email").textContent = u.email;
  document.getElementById("p-joined").textContent = FM.fmt.dateLong(u.joined);

  document.getElementById("p-stats").innerHTML = [
    ["Total earned",    "$" + FM.fmt.usd(u.totalEarned)],
    ["Total withdrawn", "$" + FM.fmt.usd(u.totalWithdrawn)],
    ["Referrals",       FM.fmt.int(refs.list.length)],
    ["Status",          u.status.charAt(0).toUpperCase() + u.status.slice(1)],
  ].map(([l, v]) => `<div class="card stat"><span class="stat__label">${l}</span><span class="stat__value">${FM.esc(v)}</span></div>`).join("");
});
