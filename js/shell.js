(function () {
  "use strict";

  const mounts = {
    "topbar-mount":    "partials/topbar.html",
    "drawer-mount":    "partials/drawer.html",
    "bottomnav-mount": "partials/bottom-nav.html",
  };

  async function inject() {
    await Promise.all(Object.entries(mounts).map(async ([id, url]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const res = await fetch(url);
      el.innerHTML = await res.text();
    }));
  }

  function markActive() {
    const page = document.body.dataset.page;
    document.querySelectorAll(`[data-nav="${page}"]`).forEach(a =>
      a.setAttribute("aria-current", "page"));
  }

  function wireDrawer() {
    const drawer = document.getElementById("drawer");
    const scrim  = document.getElementById("scrim");
    const more   = document.getElementById("more-btn");
    const close  = document.getElementById("drawer-close");
    if (!drawer) return;
    const openers = [more, document.getElementById("menu-btn")].filter(Boolean);
    let opener;                                   // the button that opened the menu

    const set = (open) => {
      const was = drawer.classList.contains("is-open");
      drawer.classList.toggle("is-open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      drawer.inert = !open;               // closed drawer links are not tabbable
      openers.forEach(b => b.setAttribute("aria-expanded", String(open)));
      scrim.hidden = !open;
      document.body.classList.toggle("no-scroll", open);
      if (open && !was) close.focus();          // keyboard users land inside the menu
      if (!open && was) opener.focus();         // ...and return to the button that opened it
    };

    set(false);
    openers.forEach(b => b.addEventListener("click", () => {
      opener = b;
      set(!drawer.classList.contains("is-open"));
    }));
    close.addEventListener("click", () => set(false));
    scrim.addEventListener("click", () => set(false));
    document.addEventListener("keydown", e => { if (e.key === "Escape") set(false); });
  }

  // Keep the coin on screen long enough to finish drawing, even when the page is ready sooner.
  // Counted from the start of navigation. Lower it for a quicker loader, raise it to show more of the animation.
  const LOADER_MIN_MS = 1700;
  const hideLoader = () => {
    const l = document.getElementById("page-loader");
    if (!l) return;
    const wait = Math.max(0, LOADER_MIN_MS - performance.now());
    setTimeout(() => {
      l.classList.add("is-done");
      setTimeout(() => l.remove(), 400);
    }, wait);
  };

  window.FMShell = { ready: inject().then(() => { markActive(); wireDrawer(); }).finally(hideLoader) };
})();
