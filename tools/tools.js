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

  /* ---- Number formatting ---------------------------------------------- */
  var nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var nf2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

  /** Format a number for display. `decimals` = max fraction digits. */
  function fmt(value, decimals) {
    if (value === null || value === undefined || !isFinite(value)) return "—";
    if (decimals === 0) return nf0.format(value);
    if (decimals === undefined || decimals === 2) return nf2.format(value);
    var f = new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals });
    return f.format(value);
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
  /**
   * Recompute `fn` whenever any element in `els` fires input/change.
   * Also persists every wired element's value to localStorage (keyed by the
   * page path) so inputs survive a reload, and restores them before the
   * first compute. Returns the compute function so callers can trigger it.
   */
  function live(els, fn) {
    restoreInputs(els);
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
      if (!info.hasAttribute("tabindex")) info.setAttribute("tabindex", "0");
      if (!info.hasAttribute("role")) info.setAttribute("role", "note");
      info.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          info.classList.toggle("is-open");
        }
        if (ev.key === "Escape") info.classList.remove("is-open");
      });
      info.addEventListener("blur", function () { info.classList.remove("is-open"); });
    });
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
    initTooltips: initTooltips
  };

  document.addEventListener("DOMContentLoaded", function () {
    initTooltips(document);
  });
})();
