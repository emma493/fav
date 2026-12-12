// The ONLY place the pages get data from. Every function calls the Worker.
window.FM = window.FM || {};

(() => {
  const signedIn = new Promise((resolve) => {
    if (!window.fb) return resolve(null);
    const off = window.fb.auth.onAuthStateChanged((user) => { off(); resolve(user); });
  });

  const toLogin = () => { location.replace("login.html"); return new Promise(() => {}); };

  async function call(path, method = "GET", body) {
    const user = await signedIn;
    if (!window.fb) throw new Error("Could not load login service");
    if (!user) return toLogin();
    const res = await fetch("/api/" + path, {
      method,
      headers: { Authorization: "Bearer " + (await user.getIdToken()), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { await window.fb.auth.signOut(); return toLogin(); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  FM.api = {
    getUser:           () => call("me"),
    updateProfile:     (patch) => call("me", "PATCH", patch),
    getDirectLink:     () => call("direct-link"),
    setLinkType:       (body) => call("direct-link", "PUT", body),
    getSeries:         (days = 30) => call("stats/series?days=" + days),
    getCountries:      () => call("stats/countries"),
    getActivity:       () => call("activity"),
    getReferrals:      () => call("referrals"),
    getWithdrawals:    () => call("withdrawals"),
    requestWithdrawal: (w) => call("withdrawals", "POST", w),
    getPayoutWallet:   () => call("payout-wallet"),
    savePayoutWallet:  (w) => call("payout-wallet", "PUT", w),
    clearPayoutWallet: () => call("payout-wallet", "DELETE"),
    changePassword: async ({ current, next }) => {
      const user = await signedIn;
      try {
        await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, current));
      } catch { throw new Error("Current password is wrong"); }
      await user.updatePassword(next);
    },
  };

  // Show server messages (for example "Verify your email first") as a toast
  addEventListener("unhandledrejection", (e) => {
    if (FM.toast && e.reason?.message) FM.toast(e.reason.message, "danger");
  });
})();
