// FavMoney analytics beacon. First-party only: it talks to /api/hit on this site and loads nothing else.
// It sends: which page, where you came from, and whether you are signed in (so "online now" can tell
// members from visitors). No IP address, no name, no email. Honors Do Not Track / Global Privacy Control.
(function () {
  "use strict";

  var name = location.pathname.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
  var page = name === "" || name === "index" ? "home" : name;
  var params = new URLSearchParams(location.search);
  var dnt = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  var lastSent = 0, pings = 0;

  // Signed-in members send their login token, guests send nothing
  function token() {
    var auth = window.fb && window.fb.auth;
    if (!auth) return Promise.resolve(null);
    return new Promise(function (resolve) {
      function use(user) {
        if (!user) return resolve(null);
        user.getIdToken().then(resolve, function () { resolve(null); });
      }
      if (auth.currentUser) return use(auth.currentUser);
      var done = false;
      var off = auth.onAuthStateChanged(function (user) { if (done) return; done = true; off(); use(user); });
      setTimeout(function () { if (!done) { done = true; off(); resolve(null); } }, 2500);
    });
  }

  function send(kind) {
    lastSent = Date.now();
    return token().then(function (t) {
      var headers = { "Content-Type": "application/json" };
      if (t) headers.Authorization = "Bearer " + t;
      var payload = { page: page, kind: kind, tp: navigator.maxTouchPoints || 0, dnt: dnt ? 1 : 0 };
      if (kind === "view") {
        payload.ref = document.referrer || "";
        payload.utm = params.get("utm_source") || "";
        payload.inv = /^[a-z0-9]{2,8}$/.test(params.get("ref") || "") ? 1 : 0;      // arrived through an invite link
        payload.pwa = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone ? 1 : 0;
      }
      return fetch("/api/hit", { method: "POST", keepalive: true, credentials: "same-origin", headers: headers, body: JSON.stringify(payload) });
    }).catch(function () { /* analytics must never break a page */ });
  }

  send("view");

  // While the tab is visible, say "still here" once a minute (stops after an hour of one tab)
  setInterval(function () {
    if (document.visibilityState === "visible" && pings < 60) { pings++; send("ping"); }
  }, 60000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && Date.now() - lastSent > 55000) { pings = 0; send("ping"); }
  });
})();
