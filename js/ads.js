/* FavMoney ads: one file, one place to change zones. Load it LAST, just before </body>. */
(function () {
  "use strict";
  try {

    /* Add ?ads=off to any page address to switch all ads off (for testing and comparing) */
    if (/[?&]ads=off/.test(location.search)) return;

    /* 1. Zones copied from ads.txt (id, class, size). Do not change the class names. */
    var ZONES = {
      mob100:  { id: 6134262, cls: "eas6a97888e10", w: 300, h: 100 },
      mob250:  { id: 6134264, cls: "eas6a97888e10", w: 300, h: 250 },
      mob50:   { id: 6134270, cls: "eas6a97888e10", w: 300, h: 50  },
      rect250: { id: 6134074, cls: "eas6a97888e2",  w: 300, h: 250 },
      rect500: { id: 6134088, cls: "eas6a97888e2",  w: 300, h: 500 },
      sky600:  { id: 6134082, cls: "eas6a97888e2",  w: 160, h: 600 },
      lead90:  { id: 6134092, cls: "eas6a97888e2",  w: 728, h: 90  },
      bill250: { id: 6134094, cls: "eas6a97888e2",  w: 900, h: 250 }
    };

    /* 2. Which zone goes in which slot, per screen tier (missing = no ad, slot stays hidden) */
    var MAP = {
      "banner":  { phone: "mob100", tablet: "lead90", desktop: "lead90", wide: "lead90" },
      "mid":     { phone: "mob250", tablet: "rect250" },
      "end":     { phone: "mob50",  desktop: "bill250", wide: "bill250" },
      "aside":   { ultra: "rect500" },
      "aside-s": { ultra: "rect250" },
      "rail":    { wide: "sky600" }
    };   // ultra falls back to wide, then desktop; wide falls back to desktop

    /* 3. Screen tiers (see section 3 of ads.md) */
    var Q = {
      ultra:   "(min-width:1640px) and (min-height:760px)",
      wide:    "(min-width:1520px) and (min-height:760px)",
      desktop: "(min-width:1200px)",
      tablet:  "(min-width:768px)"
    };
    var tier = function () {
      if (matchMedia(Q.ultra).matches) return "ultra";
      if (matchMedia(Q.wide).matches) return "wide";
      if (matchMedia(Q.desktop).matches) return "desktop";
      if (matchMedia(Q.tablet).matches) return "tablet";
      return "phone";
    };

    var DEBUG = /[?&]adsdebug=1/.test(location.search);  // visible test boxes instead of real ads
    var done = [];                                         // slots already placed: never placed twice

    /* A slot with no ad collapses to nothing (hidden = no gap, no box) */
    var collapse = function (el) {
      el.hidden = true;
      el.setAttribute("data-ad-empty", "1");
    };
    var filled = function (el) {
      var ins = el.querySelector("ins");
      return !!(ins && (ins.querySelector("iframe,img,a,div,video,canvas") || ins.offsetHeight > 20));
    };

    var loadProvider = function () {
      if (DEBUG || document.getElementById("exo-provider")) return;
      var s = document.createElement("script");
      s.id = "exo-provider"; s.async = true; s.type = "application/javascript";
      s.onerror = function () {                           // provider blocked or failed: no empty gaps
        for (var i = 0; i < done.length; i++) collapse(done[i]);
      };
      s.src = "https://a.magsrv.com/ad-provider.js";
      document.head.appendChild(s);
    };

    var fill = function (el, key) {
      var z = ZONES[key], box = el.querySelector(".ad__box");
      if (!z || !box) return;
      box.style.width = z.w + "px";                       // reserve the exact size first
      box.style.height = z.h + "px";
      el.hidden = false;
      el.setAttribute("data-ad-zone", z.id);
      done.push(el);
      if (DEBUG) {
        el.className += " ad--debug";
        box.innerHTML = '<span class="ad__debug">' + el.getAttribute("data-ad-slot") +
          " &middot; zone " + z.id + " &middot; " + z.w + "&times;" + z.h + "</span>";
        return;
      }
      var ins = document.createElement("ins");            // same markup as your ads.txt tags
      ins.className = z.cls;
      ins.setAttribute("data-zoneid", String(z.id));
      box.appendChild(ins);
      (window.AdProvider = window.AdProvider || []).push({ serve: {} });
      setTimeout(function () { if (!filled(el)) collapse(el); }, 10000);   // no ad after 10 s: disappear
    };

    var run = function () {
      var t = tier(), slots = document.querySelectorAll("[data-ad-slot]");
      for (var i = 0; i < slots.length; i++) {
        var el = slots[i];
        if (done.indexOf(el) !== -1) continue;            // already placed: leave it alone
        var rule = MAP[el.getAttribute("data-ad-slot")] || {};
        var key = rule[t] || (t === "ultra" ? (rule.wide || rule.desktop) : t === "wide" ? rule.desktop : undefined);
        if (!key) { el.hidden = true; continue; }         // no ad at this size: hide, no request
        fill(el, key);
      }
      if (done.length) loadProvider();
    };

    run();
    var timer;
    addEventListener("resize", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { try { run(); } catch (e) {} }, 300);
    });

  } catch (e) {
    /* An ad problem must never break the page */
    if (window.console) console.warn("ads.js:", e);
  }
})();
