/* ==========================================================================
   histty.in — Shared Tools JS
   Theme sync, live-input wiring, formatting, copy, and tooltip helpers
   shared by every standalone tool under /tools/. Vanilla JS, no deps.
   ========================================================================== */
(function () {
  "use strict";

  /* ---- Theme: mirror the site's body[theme] convention ----------------- */
  function applyTheme() {
    var query = window.matchMedia("(prefers-color-scheme: dark)");
    var stored = null;
    try { stored = window.localStorage && window.localStorage.getItem("theme"); } catch (e) {}
    var theme = stored || "dark";
    var isDark = theme === "dark" || (theme === "auto" && query.matches);
    document.body.setAttribute("theme", isDark ? "dark" : "light");
    document.body.setAttribute("cfg-theme", theme);
  }
  applyTheme();
  try {
    window.matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", applyTheme);
  } catch (e) {}

  /* ---- Number formatting (locale-aware: global vs Indian) -------------- */
  var LS_FORMAT = "tool:format";
  function getFormat() {
    var v = null;
    try { v = window.localStorage && window.localStorage.getItem(LS_FORMAT); } catch (e) {}
    return v === "en-IN" ? "en-IN" : "en-US";
  }
  function setFormat(locale) {
    try { window.localStorage.setItem(LS_FORMAT, locale === "en-IN" ? "en-IN" : "en-US"); } catch (e) {}
    // Re-run every registered live compute so displayed numbers update.
    computes.forEach(function (fn) { try { fn(); } catch (e) {} });
    document.dispatchEvent(new CustomEvent("toolformatchange"));
  }

  var nfCache = {};
  function nf(locale, decimals) {
    var key = locale + "|" + decimals;
    if (!nfCache[key]) {
      nfCache[key] = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals });
    }
    return nfCache[key];
  }

  /** Format a number for display. `decimals` = max fraction digits. */
  function fmt(value, decimals) {
    if (value === null || value === undefined || !isFinite(value)) return "—";
    if (decimals === undefined) decimals = 2;
    return nf(getFormat(), decimals).format(value);
  }

  /** Parse an input value as a finite number, or NaN. */
  function num(el) {
    if (typeof el === "string") el = { value: el };
    var v = parseFloat(String(el.value).replace(/,/g, ""));
    return v;
  }

  /** Set result text; adds .is-empty when there is no value. */
  function set(el, text) {
    if (!el) return;
    el.textContent = text === "" || text === null || text === undefined ? "—" : text;
    el.classList.toggle("is-empty", text === "" || text === null || text === undefined || text === "—");
  }

  /* ---- Live-input wiring ----------------------------------------------- */
  var computes = [];

  /**
   * Recompute `fn` whenever any element in `els` fires input/change.
   * Also persists every wired element's value to localStorage (keyed by the
   * page path) so inputs survive a reload, and restores them before the
   * first compute. Returns the compute function so callers can trigger it.
   */
  function live(els, fn) {
    restoreInputs(els);
    if (computes.indexOf(fn) === -1) computes.push(fn);
    var handler = function () { fn(); saveInputs(els); };
    els.forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });
    fn();
    return fn;
  }

  /** Wire every [data-tool-input] inside a container and run the compute once. */
  function liveAll(container, fn) {
    var els = Array.prototype.slice.call(
      container.querySelectorAll("input, select, textarea")
    );
    return live(els, fn);
  }

  /* ---- Input persistence (localStorage, per page) ---------------------- */
  function storageKey() {
    return "tool:inputs:" + location.pathname;
  }
  function idOf(el) {
    return el.id || el.name || "";
  }
  function saveInputs(els) {
    try {
      var store = {};
      els.forEach(function (el) {
        if (!el) return;
        var id = idOf(el);
        if (id) store[id] = el.value;
      });
      localStorage.setItem(storageKey(), JSON.stringify(store));
    } catch (e) {}
  }
  function restoreInputs(els) {
    var store = null;
    try { store = JSON.parse(localStorage.getItem(storageKey()) || "null"); } catch (e) {}
    if (!store) return;
    els.forEach(function (el) {
      if (!el) return;
      var id = idOf(el);
      if (id && Object.prototype.hasOwnProperty.call(store, id)) el.value = store[id];
    });
  }

  /* ---- Clipboard -------------------------------------------------------- */
  function copy(text, btn) {
    function done() {
      if (!btn) return;
      var original = btn.dataset.label || btn.textContent;
      btn.dataset.label = original;
      btn.textContent = "Copied!";
      btn.classList.add("is-done");
      setTimeout(function () {
        btn.textContent = original;
        btn.classList.remove("is-done");
      }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text); done(); });
    } else {
      fallback(text);
      done();
    }
  }
  function fallback(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* ---- Info tooltips --------------------------------------------------- */
  /* Tooltips are CSS-driven (hover + :focus). This adds keyboard toggling
     for elements that are not natively focusable, and keeps them inside
     the viewport. Markup convention:
       <span class="tool-info" tabindex="0" role="note"
             aria-label="More info">i<span class="tool-info-text">…</span></span>
  */
  function initTooltips(root) {
    (root || document).querySelectorAll(".tool-info").forEach(function (info) {
      // Tooltips are hover-only and must never interrupt keyboard Tab order, so we
      // deliberately do NOT make them focusable (no tabindex). Keep them out of the
      // tab sequence and remove any tabindex that markup may have set.
      info.removeAttribute("tabindex");
      if (!info.hasAttribute("role")) info.setAttribute("role", "note");
      info.addEventListener("blur", function () { info.classList.remove("is-open"); });

      // Keep the bubble inside the viewport: near a horizontal edge, anchor it to
      // that side; if it would spill off the top, flip it below. Measured on hover
      // because the bubble is display:none until then.
      info.addEventListener("mouseenter", function () { positionTooltip(info); });
    });
  }

  function positionTooltip(info) {
    var text = info.querySelector(".tool-info-text");
    if (!text) return;
    text.classList.remove("tool-info--left", "tool-info--right", "tool-info--flip");
    info.classList.remove("tool-info--left", "tool-info--right", "tool-info--flip");
    var pad = 8;
    var r = info.getBoundingClientRect();
    var w = text.offsetWidth || 240;
    var vw = document.documentElement.clientWidth;
    var vh = document.documentElement.clientHeight;
    // Horizontal: prefer centered; if centered overflows, anchor to the nearer edge.
    if (r.left - w / 2 < pad) {
      info.classList.add("tool-info--right");
    } else if (r.right + w / 2 > vw - pad) {
      info.classList.add("tool-info--left");
    }
    // Vertical: bubble sits above by default; flip below if it would clip the top.
    var aboveTop = r.top - (text.offsetHeight || 60) - 8;
    if (aboveTop < pad) info.classList.add("tool-info--flip");
  }

  /* ---- Misc ------------------------------------------------------------- */
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /** Escape HTML for safe innerHTML insertion. */
  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---- Site navigation + format toggle (injected into every tool page) -- */
  // Mirrors the site's real header: logo + HISTTY, menu items, archive icon,
  // delimiter, and theme toggle — so tool pages feel like the rest of histty.in.
  var NAV_ITEMS = [
    { name: "Home", url: "/" },
    { name: "Projects", url: "/projects/" },
    { name: "Blog", url: "/blog/" },
    { name: "Logs", url: "/logs/" },
    { name: "Now", url: "/now/" },
    { name: "Tools", url: "/tools/" }
  ];

  function currentPath() {
    var p = location.pathname.replace(/\/index\.html$/, "/");
    if (p.charAt(p.length - 1) !== "/") p += "/";
    return p;
  }

  function buildNav() {
    var path = currentPath();
    var links = NAV_ITEMS.map(function (item) {
      var active = item.url === path || (item.url !== "/" && path.indexOf(item.url) === 0);
      return '<a class="tool-nav-link' + (active ? " is-active" : "") + '" href="' + item.url + '">' + esc(item.name) + "</a>";
    }).join("");
    var archive = '<a class="tool-nav-link tool-nav-icon" href="/archive/" title="Archive" aria-label="Archive">&#128451;</a>';
    return '<nav class="tool-nav" aria-label="Site">' +
      '<div class="tool-nav-inner">' +
      '<a class="tool-nav-brand" href="/"><img class="tool-nav-logo" src="/images/title.png" alt="HISTTY" width="30" height="30"/>HISTTY</a>' +
      '<div class="tool-nav-links">' + links + archive +
      '<span class="tool-nav-delimiter" aria-hidden="true"></span>' +
      '<button type="button" class="tool-nav-theme" id="toolThemeToggle" title="Toggle theme" aria-label="Toggle theme"></button>' +
      "</div></div></nav>";
  }

  function buildFormatSeg() {
    return '<div class="tool-field tool-format-field">' +
      '<span class="tool-label">Number format' +
      '<span class="tool-info">i<span class="tool-info-text">Group large numbers the way you read them — global (1,000,000) or Indian (10,00,000 = 1 Cr).</span></span>' +
      "</span>" +
      '<div class="tool-seg tool-format-seg" role="group" aria-label="Number format">' +
      '<button type="button" class="tool-seg-btn" data-format="en-US" title="Global grouping (1,000,000)">Global</button>' +
      '<button type="button" class="tool-seg-btn" data-format="en-IN" title="Indian grouping (10,00,000 = 1 Cr)">Indian</button>' +
      "</div></div>";
  }

  function injectNav() {
    if (document.querySelector(".tool-nav")) return;
    var topbar = document.querySelector(".tool-topbar");
    if (topbar) {
      topbar.insertAdjacentHTML("beforebegin", buildNav());
    } else {
      document.body.insertAdjacentHTML("afterbegin", buildNav());
    }
    // Format toggle lives inside the form card, as the last field.
    var form = document.querySelector(".tool-col-form");
    var card = form ? form.querySelector(".tool-card") : null;
    if (card) {
      card.insertAdjacentHTML("beforeend", buildFormatSeg());
    } else if (form) {
      form.insertAdjacentHTML("beforeend", buildFormatSeg());
    }
    var seg = document.querySelector(".tool-format-seg");
    if (seg) {
      seg.addEventListener("click", function (ev) {
        var btn = ev.target.closest("[data-format]");
        if (btn) setFormat(btn.getAttribute("data-format"));
      });
    }
    syncFormatUI();
    document.addEventListener("toolformatchange", syncFormatUI);
    wireThemeToggle();
    wireNavAutoHide();
  }

  // Auto-hide the nav exactly like the site header (data-header-desktop="auto"):
  // slide up when scrolling down, slide back when scrolling up. Uses the same
  // 20px accuracy threshold as theme.js so the motion matches the rest of histty.in.
  function wireNavAutoHide() {
    var nav = document.querySelector(".tool-nav");
    if (!nav) return;
    // The nav is position:fixed, so reserve its height on the body. Measure it
    // (it can wrap to two lines on narrow viewports) and keep the offset in sync.
    function syncNavOffset() {
      document.body.style.paddingTop = nav.getBoundingClientRect().height + "px";
    }
    syncNavOffset();
    window.addEventListener("resize", syncNavOffset);
    var ACCURACY = 20;
    var last = window.pageYOffset;
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var current = window.pageYOffset;
        var delta = current - last;
        // Only act once the accumulated movement crosses the threshold, then reset
        // the reference. Accumulating (instead of resetting `last` every frame)
        // means gentle/trackpad scrolling still toggles the nav.
        if (delta > ACCURACY) {
          nav.classList.add("is-hidden");
          last = current;
        } else if (delta < -ACCURACY) {
          nav.classList.remove("is-hidden");
          last = current;
        }
        ticking = false;
      });
    }, { passive: true });
  }

  function syncFormatUI() {
    var cur = getFormat();
    document.querySelectorAll(".tool-format-seg [data-format]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-format") === cur);
    });
  }

  // Cycle auto -> light -> dark, matching the site header's theme switch.
  function wireThemeToggle() {
    var btn = document.getElementById("toolThemeToggle");
    if (!btn) return;
    var update = function () {
      var cfg = document.body.getAttribute("cfg-theme") || "dark";
      var isDark = document.body.getAttribute("theme") !== "light";
      btn.setAttribute("data-icon", isDark ? "moon" : "sun");
      btn.setAttribute("data-cfg", cfg);
    };
    btn.addEventListener("click", function () {
      var cfg = document.body.getAttribute("cfg-theme") || "dark";
      var themes = ["auto", "light", "dark"];
      var next = themes[(themes.indexOf(cfg) + 1) % themes.length];
      try { window.localStorage.setItem("theme", next); } catch (e) {}
      var isDark = next === "dark" || (next === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.body.setAttribute("theme", isDark ? "dark" : "light");
      document.body.setAttribute("cfg-theme", next);
      update();
    });
    update();
  }

  // Site-consistent footer, matching the main site's footer line.
  function injectFooter() {
    if (document.querySelector(".tool-footer")) return;
    var year = new Date().getFullYear();
    var el = document.createElement("footer");
    el.className = "tool-footer";
    el.innerHTML = 'All content \u00A9 ' + year + ' Himalaya Ghimire. All rights reserved.';
    document.body.appendChild(el);
  }

  /* Expose a small global namespace for tool pages. */
  window.ToolKit = {
    fmt: fmt,
    num: num,
    set: set,
    live: live,
    liveAll: liveAll,
    copy: copy,
    esc: esc,
    qs: qs,
    qsa: qsa,
    initTooltips: initTooltips,
    getFormat: getFormat,
    setFormat: setFormat
  };

  document.addEventListener("DOMContentLoaded", function () {
    injectNav();
    injectFooter();
    initTooltips(document);
  });
})();
