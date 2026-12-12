FM.run(async function () {
  await FMShell.ready;
  const $ = (id) => document.getElementById(id);
  const [u, saved] = await Promise.all([FM.api.getUser(), FM.api.getPayoutWallet()]);

  // ---- Profile
  $("s-name").value = u.name;
  $("s-email").value = u.email;
  $("main").classList.remove("is-loading");
  $("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("s-name").value.trim();
    if (name.length < 2) return FM.toast("Name is too short", "danger");
    await FM.api.updateProfile({ name });
    FM.toast("Profile saved", "success");
  });

  // ---- Default payout wallet (same network rules as Cashout)
  let wnet = "usdt_trc20";
  $("w-net-grid").innerHTML = Object.entries(CASHOUT.networks).map(([key, n]) => `
    <button type="button" class="net" role="radio" data-net="${key}">
      <b>${n.label}</b><span>${n.feeText}</span>
    </button>`).join("");
  const pick = (key) => {
    wnet = key;
    document.querySelectorAll("#w-net-grid .net").forEach(x => {
      const on = x.dataset.net === key;
      x.classList.toggle("is-on", on); x.setAttribute("aria-checked", String(on));
    });
    $("w-address").placeholder = CASHOUT.networks[key].placeholder;
  };
  const check = () => {
    const cfg = CASHOUT.networks[wnet], a = $("w-address").value.trim(), m = $("w-msg");
    let err = "";
    if (a && cfg.notThis && cfg.notThis.test(a)) err = cfg.notThisMsg;
    else if (a && !cfg.pattern.test(a)) err = "Invalid " + cfg.label + " address";
    m.textContent = err || (a ? "Address looks valid" : cfg.hint);
    m.className = "field-msg " + (err ? "err" : a ? "ok" : "");
    return !err && !!a;
  };
  pick(saved && CASHOUT.networks[saved.network] ? saved.network : "usdt_trc20");
  if (saved) $("w-address").value = saved.address;
  check();

  $("w-net-grid").addEventListener("click", (e) => {
    const b = e.target.closest(".net"); if (!b) return;
    pick(b.dataset.net); $("w-address").value = ""; check();
  });
  $("w-address").addEventListener("input", check);
  $("wallet-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!check()) return FM.toast("Enter a valid address first", "danger");
    await FM.api.savePayoutWallet({ network: wnet, address: $("w-address").value.trim() });
    FM.toast("Default wallet saved", "success");
  });
  $("w-clear").onclick = async () => {
    await FM.api.clearPayoutWallet();
    $("w-address").value = ""; check();
    FM.toast("Default wallet removed");
  };

  // ---- Password
  $("pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const a = $("pw-old").value, b = $("pw-new").value, c = $("pw-new2").value, msg = $("pw-msg");
    const err = !a ? "Enter your current password"
              : b.length < 8 ? "New password must be at least 8 characters"
              : b !== c ? "Passwords do not match"
              : b === a ? "New password must be different" : "";
    msg.textContent = err; msg.className = "field-msg " + (err ? "err" : "");
    if (err) return;
    await FM.api.changePassword({ current: a, next: b });
    e.target.reset();
    FM.toast("Password updated", "success");
  });

  // ---- Notifications
  $("n-payout").checked = u.notifyPayout;
  $("n-payout").addEventListener("change", async (e) => {
    await FM.api.updateProfile({ notifyPayout: e.target.checked });
    FM.toast(e.target.checked ? "Payout emails on" : "Payout emails off", "success");
  });

  // ---- Danger zone
  $("delete-btn").onclick = () => {
    if (confirm("Delete your account? This cannot be undone.")) {
      FM.toast("Email support to delete your account");
    }
  };
});
