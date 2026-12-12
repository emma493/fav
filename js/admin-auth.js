// Admin signup, login and two-factor pages. The Worker decides everything; this only shows the right screen.
// Text is added with textContent, never innerHTML.
(() => {
  "use strict";
  const page = document.body.dataset.page;
  const $ = (id) => document.getElementById(id);
  const form = $("form"), err = $("err"), go = $("go"), note = $("note");
  const LOGIN = "/favadmins/login", SIGNUP = "/favadmins/signup", TWOFA = "/favadmins/2fa", HOME = "/favadmins";

  async function call(path, method = "GET", payload) {
    const res = await fetch("/api/admin/auth/" + path, {
      method, credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }
  const say = (text) => { err.textContent = text || ""; };
  const linkNote = (text, href, label) => {
    const a = document.createElement("a"); a.href = href; a.textContent = label;
    note.replaceChildren(text + " ", a); note.hidden = false;
  };
  const disable = (message) => { if (form) form.hidden = true; say(""); note.textContent = message; note.hidden = false; };

  // Runs the button while a request is in flight and shows any error under the form
  function onSubmit(fn) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); say(""); go.disabled = true;
      try { await fn(Object.fromEntries(new FormData(form))); }
      catch (ex) { say(ex.message); go.disabled = false; }
    });
  }

  async function start() {
    let s;
    try { s = await call("status"); } catch (e) { return disable(e.message); }
    if (!s.configured) return disable("Admin is not set up on the server yet. Add the ADMIN_SECRET secret in Cloudflare, then reload.");

    if (page === "login") {
      if (s.stage === "full") return location.replace(HOME);
      if (s.stage === "2fa" || s.stage === "setup") return location.replace(TWOFA);
      if (!s.adminExists) linkNote("No admin account yet.", SIGNUP, "Create it");
      form.hidden = false;
      onSubmit(async (v) => {
        await call("login", "POST", { email: v.email, password: v.password });
        location.assign(TWOFA);
      });
    }

    if (page === "signup") {
      if (s.stage === "full") return location.replace(HOME);
      if (s.stage === "setup") return location.replace(TWOFA);
      if (s.adminExists) { $("title").textContent = "Admin already exists"; $("sub").textContent = ""; return linkNote("There can only be one admin.", LOGIN, "Go to login"); }
      $("key-row").hidden = !s.setupKeyRequired;
      form.hidden = false;
      onSubmit(async (v) => {
        if (v.password.length < 12) throw new Error("Password must be at least 12 characters");
        if (v.password !== v.confirm) throw new Error("The two passwords do not match");
        await call("signup", "POST", { email: v.email, password: v.password, confirm: v.confirm, setupKey: v.setupKey || undefined });
        location.assign(TWOFA);
      });
    }

    if (page === "2fa") {
      if (s.stage === "full") return location.replace(HOME);
      if (s.stage !== "setup" && s.stage !== "2fa") return location.replace(s.adminExists ? LOGIN : SIGNUP);
      const setup = s.stage === "setup";
      if (setup) {
        let d;
        try { d = await call("2fa/setup"); } catch (e) { return disable(e.message); }
        const q = qrcode(0, "M"); q.addData(d.uri); q.make();
        $("qr").src = q.createDataURL(5, 2);
        $("secret").textContent = d.secret.replace(/(.{4})/g, "$1 ").trim();
        $("copy").addEventListener("click", async (e) => {
          try { await navigator.clipboard.writeText(d.secret); e.target.textContent = "Copied"; } catch { e.target.textContent = "Select and copy"; }
        });
        $("setup").hidden = false;
        $("title").textContent = "Set up Google Authenticator";
        $("sub").textContent = "Step 2 of 2: link your phone, then confirm with a code.";
        go.textContent = "Confirm and finish";
      } else {
        $("title").textContent = "Two-factor login";
        $("sub").textContent = "Step 2 of 2: enter the 6-digit code from Google Authenticator.";
      }
      form.hidden = false;
      const code = $("code");
      code.addEventListener("input", () => { code.value = code.value.replace(/[^\d\s]/g, ""); });
      code.focus();
      onSubmit(async (v) => {
        await call(setup ? "2fa/enable" : "2fa/verify", "POST", { code: v.code });
        location.replace(HOME);
      });
      linkNote("Wrong account?", LOGIN, "Start again");
      note.querySelector("a").addEventListener("click", () => { call("logout", "POST").catch(() => {}); });
    }
  }
  start();
})();
