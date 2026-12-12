FM.run(async function () {
  await FMShell.ready;

  let user = await FM.api.getUser();
  FM.bind({ balance: FM.fmt.usd(user.balance) });

  let net = "usdt_trc20";
  const $ = (id) => document.getElementById(id);

  // Network picker
  $("net-grid").innerHTML = Object.entries(CASHOUT.networks).map(([key, n]) => `
    <button type="button" class="net ${key === net ? "is-on" : ""}" role="radio"
            aria-checked="${key === net}" data-net="${key}">
      <b>${n.label}</b><span>${n.feeText}</span>
    </button>`).join("");
  $("address").placeholder = CASHOUT.networks[net].placeholder;

  function selectNet(key) {
    net = key;
    document.querySelectorAll(".net").forEach(x => {
      x.classList.toggle("is-on", x.dataset.net === key);
      x.setAttribute("aria-checked", String(x.dataset.net === key));
    });
    $("address").placeholder = CASHOUT.networks[net].placeholder;
  }

  $("net-grid").addEventListener("click", (e) => {
    const b = e.target.closest(".net"); if (!b) return;
    selectNet(b.dataset.net);
    $("address").value = ""; // an address from another network is invalid
    update();
  });

  // Default payout wallet from Settings (if the user saved one)
  const wallet = await FM.api.getPayoutWallet();
  if (wallet && CASHOUT.networks[wallet.network]) {
    selectNet(wallet.network);
    $("address").value = wallet.address;
  }

  $("max-btn").onclick = () => { $("amount").value = user.balance.toFixed(2); update(); };
  ["input", "change"].forEach(ev => {
    $("address").addEventListener(ev, update);
    $("amount").addEventListener(ev, update);
  });

  // Strict amount: digits with up to 2 decimals (parseFloat would accept "5abc")
  const parseAmount = (s) => /^\d+(\.\d{1,2})?$/.test(s.trim()) ? parseFloat(s) : NaN;

  function update() {
    const cfg = CASHOUT.networks[net];
    const addr = $("address").value.trim();
    const raw = $("amount").value;
    const amt = parseAmount(raw);
    const fee = cfg.fee;

    // Address
    let addrOk = false;
    if (!addr) { $("address-msg").textContent = cfg.hint; $("address-msg").className = "field-msg"; }
    else if (cfg.notThis && cfg.notThis.test(addr)) { $("address-msg").textContent = cfg.notThisMsg; $("address-msg").className = "field-msg err"; }
    else if (!cfg.pattern.test(addr)) { $("address-msg").textContent = "Invalid " + cfg.label + " address"; $("address-msg").className = "field-msg err"; }
    else { $("address-msg").textContent = "Address looks valid"; $("address-msg").className = "field-msg ok"; addrOk = true; }

    // Amount
    let amtOk = false, msg = "";
    if (raw.trim() !== "") {
      if (isNaN(amt)) msg = "Enter a number with up to 2 decimals";
      else if (amt <= fee) msg = "Amount must be higher than the fee";
      else if (amt < CASHOUT.min) msg = `Minimum is $${FM.fmt.usd(CASHOUT.min)}`;
      else if (amt > user.balance) msg = "Amount is higher than your balance";
      else amtOk = true;
    }
    $("amount-msg").textContent = msg;
    $("amount-msg").className = "field-msg " + (msg ? "err" : "");

    // Summary
    const netAmt = amtOk ? amt - fee : 0;
    $("s-amount").textContent = "$" + FM.fmt.usd(isNaN(amt) ? 0 : amt);
    $("s-fee").textContent    = "$" + FM.fmt.usd(fee);
    $("s-net").textContent    = "$" + FM.fmt.usd(netAmt);
    $("min-note").textContent = `Minimum withdrawal $${FM.fmt.usd(CASHOUT.min)}. ${cfg.feeText}.`;

    $("submit").disabled = !(addrOk && amtOk);
  }
  update();

  // Submit (front end only: simulate). The address is never stored or logged.
  $("cashout-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("submit").disabled) return;
    $("submit").disabled = true;
    await FM.api.requestWithdrawal({
      network: net,
      address: $("address").value.trim(),
      amount: parseAmount($("amount").value),
    });
    FM.toast("Withdrawal requested", "success");
    $("cashout-form").reset();
    user = await FM.api.getUser();                       // balance changed
    FM.bind({ balance: FM.fmt.usd(user.balance) });      // hero + top bar
    update();
    loadHistory();
  });

  // History
  async function loadHistory() {
    const rows = await FM.api.getWithdrawals();
    $("history-empty").hidden = rows.length > 0;
    $("history-table").hidden = rows.length === 0;
    if (!rows.length) return;
    $("history-table").innerHTML = `
      <thead><tr><th>Date</th><th>Network</th><th class="num">Amount</th><th class="num">Fee</th><th>Status</th></tr></thead>
      <tbody>${rows.map(r => `
        <tr><td>${FM.fmt.date(r.at)}</td><td>${FM.esc(r.network)}</td>
            <td class="num">$${FM.fmt.usd(r.amount)}</td><td class="num">$${FM.fmt.usd(r.fee)}</td>
            <td><span class="pill pill--${r.status}">${r.status}</span>${r.note ? `<div class="stat__sub">${FM.esc(r.note)}</div>` : ""}</td></tr>`).join("")}</tbody>`;
  }
  loadHistory();
});
