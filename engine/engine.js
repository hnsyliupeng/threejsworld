/* mechanisms.wiki: page shell and 3D runtime shared by every movement.
   One page, routed by path: / lists the movements, /brown/53 shows No. 53, /brown/index Brown's index, /about the About page.
   The host serves index.html for every path that is not a file (Cloudflare Pages does; locally use scripts/serve.py).
   A movement file calls M507.define({...}); see CLAUDE.md for the contract. */
(function () {
  "use strict";
  /* [threejsworld 适配] 本站把上游观看器放在 /v/ 下以便与本站首页共存：
     首次载入 /v/... 时把地址改为根路径（仅改浏览器地址栏，不改源文件逻辑其余部分）。 */
  try { if (location.pathname.indexOf("/v/") === 0) history.replaceState(null, "", location.pathname.slice(2) + location.search + location.hash); } catch (e) { /* keep path */ }
  var M = window.M507 = {}, defs = {}, pending = 0, current = null;
  var drawingPref = false;   // Brown's drawing shown in place of the model: kept when moving to another movement, until a view button or Reset
  var THUMB = /[?&]thumb\b/.test(location.search);      // scripts/thumbs.py: draw the model on a see-through background
  var popped = false, homeKey = "", homeY = { key: null, y: 0 };   // so Back returns to the same place in the contents
  window.addEventListener("popstate", function () { popped = true; route(); });
  function pad(n) { return ("00" + n).slice(-3); }
  /* Language. English lives at /brown/53; a translation at /pt-br/brown/53, with its words in i18n/pt-br/ (site.js for the
     page, movements/NNN.js for each movement). Every address inside the site keeps the reader's prefix. */
  var LANGS = { "pt-br": { html: "pt-BR", name: "Português" }, de: { html: "de", name: "Deutsch" }, es: { html: "es", name: "Español" }, fr: { html: "fr", name: "Français" },
    nl: { html: "nl", name: "Nederlands" }, ru: { html: "ru", name: "Русский" }, zh: { html: "zh-CN", name: "中文" } };
  var LANG = (new RegExp("^/(" + Object.keys(LANGS).join("|") + ")(?=/|$)").exec(location.pathname) || [])[1] || "", PRE = LANG ? "/" + LANG : "";
  var L = null, trs = {};   // L: the page's words in the reader's language (window.I18N); trs: each movement's translation
  /** The page's own words: the translation of key k, else the English given. {name} in the text is filled from vars. */
  function T(k, en, vars) { var s = (L && L.ui && L.ui[k]) || en, v; for (v in vars || {}) s = s.split("{" + v + "}").join(vars[v]); return s; }
  function mt(m) { return (m && L && L.titles && L.titles[m.n]) || (m && m.title) || ""; }   // a movement's name in the reader's language
  /** Addresses. Brown's movements live under /brown/; another book would get its own prefix. */
  function mPath(n) { return PRE + "/brown/" + n; }
  /* Title, description and canonical address of the page shown, kept the same as the files scripts/pages.py writes
     for search engines and link previews. noindex for numbers with no model. */
  var SITE_URL = "https://mechanisms.wiki", HOME_TITLE = "mechanisms.wiki: Brown's 507 mechanical movements in 3D";
  function lead(t) { var o = ""; (t || "").replace(/\. /g, ".\n").split("\n").some(function (x) { if (o && (o + " " + x).length > 160) return true; o = o ? o + " " + x : x; }); return o; }
  function seo(title, desc, path, noindex) {
    document.title = title;
    var hd = document.head;
    function tag(sel, make) { var e = hd.querySelector(sel); if (!e) { e = make(); hd.appendChild(e); } return e; }
    // the same page in every language, for search engines (bare: the address without a language prefix)
    var bare = path.slice(PRE.length) || "/";
    [["en", ""], ["x-default", ""]].concat(Object.keys(LANGS).map(function (l) { return [LANGS[l].html, "/" + l]; })).forEach(function (a) {
      tag('link[rel="alternate"][hreflang="' + a[0] + '"]', function () { var e = document.createElement("link"); e.rel = "alternate"; e.hreflang = a[0]; return e; }).href = SITE_URL + a[1] + (a[1] && bare === "/" ? "/" : bare);
    });
    tag('meta[name="description"]', function () { var e = document.createElement("meta"); e.name = "description"; return e; }).content = desc;
    tag('link[rel="canonical"]', function () { var e = document.createElement("link"); e.rel = "canonical"; return e; }).href = SITE_URL + path;
    var r = hd.querySelector('meta[name="robots"]');
    if (noindex && !r) { r = document.createElement("meta"); r.name = "robots"; r.content = "noindex"; hd.appendChild(r); }
    if (!noindex && r) r.remove();
  }
  var INDEX_PATH = PRE + "/brown/index", ABOUT_PATH = PRE + "/about", HOME_PATH = PRE + "/";
  /** The 3D library, the camera controls and the parts library are only needed to show a movement, so the
      contents page does not wait for them. They download together and run in order; cb runs once they have. */
  var libsWaiting = null, routeTok = 0;
  function need3d(cb) {
    if (window.THREE && window.THREE.OrbitControls && window.M507Parts) return cb();
    if (libsWaiting) return void libsWaiting.push(cb);
    libsWaiting = [cb];
    var files = ["/vendor/three.min.js", "/vendor/OrbitControls.js", "/engine/parts.js"], left = files.length;
    function done() { if (--left) return; var q = libsWaiting; libsWaiting = null; q.forEach(function (f) { f(); }); }
    files.forEach(function (f) { var s = document.createElement("script"); s.src = f; s.async = false; s.onload = s.onerror = done; document.head.appendChild(s); });
  }
  /** Go to a path inside the site without reloading the page. */
  function go(path, replace) {
    if (path !== location.pathname + location.search) { try { history[replace ? "replaceState" : "pushState"](null, "", path); } catch (e) { location.href = path; return; } }
    route();
  }
  // links inside the site are handled here, so the page and its 3D library load once
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a[href^='/']");
    if (!a || a.target || a.hasAttribute("data-lang") || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault(); go(a.getAttribute("href"));
  });
  function list() { return (window.MOVEMENTS || []).slice().sort(function (a, b) { return a.n - b.n; }); }
  function entry(n) { return list().filter(function (m) { return m.n === n; })[0]; }
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (attrs[k] === null || attrs[k] === undefined) continue;
      if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function app() { return document.getElementById("app"); }
  // Brown's text as a blockquote, with the numbers of other figures he names linked to them ("A modification of 64"). Same rule as scripts/pages.py.
  function brownQuote(text, n) {
    var kids = [], last = 0, re = /\b(\d{1,3})\b(?!\s?(?:years|anos|Jahre|ans|años|jaar|лет|года|年))/g, x, k, skip = ((window.SITE || {}).noRefs || []).indexOf(n) >= 0;
    while (!skip && (x = re.exec(text))) {
      k = +x[1];
      if (k === n || !entry(k)) continue;
      kids.push(text.slice(last, x.index), h("a", { href: mPath(k), title: mt(entry(k)), text: x[1] })); last = re.lastIndex;
    }
    kids.push(text.slice(last));
    return h("blockquote", {}, kids);
  }
  function icon(path, size) { var sp = document.createElement("span"); sp.setAttribute("aria-hidden", "true"); sp.innerHTML = '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>"; return sp; }
  var IC = { search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>', home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>', left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>', up: '<path d="m5 15 7-7 7 7"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>', play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M5.300 18.700 7 17M17 7l1.700-1.700"/>', moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>', shuffle: '<path d="M3 7h3.200c1.700 0 3 .8 3.900 2.200l3.800 5.600c.9 1.400 2.200 2.200 3.900 2.200H21"/><path d="M3 17h3.200c1.300 0 2.400-.5 3.200-1.400"/><path d="M14.400 8.400c.8-.9 1.900-1.400 3.200-1.400H21"/><path d="m18 4 3 3-3 3"/><path d="m18 14 3 3-3 3"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4.6h4.6"/>', layers: '<path d="M12 4 3 8.5l9 4.5 9-4.5z"/><path d="m3 13.5 9 4.5 9-4.5"/>', sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>', picture: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 15.5-4.500-4.500L7 19.500"/>',
    langs: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    cube: '<path d="M12 3 4 7.500v9L12 21l8-4.500v-9z"/><path d="M4 7.500 12 12l8-4.500M12 12v9"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.800v.2"/>', chat: '<path d="M4.500 5.500h15v10.500H10l-5.500 4.500z"/>',
    github: '<path d="M9 19c-4.300 1.400-4.300-2.500-6-3m12 5v-3.500c0-1 .1-1.400-.5-2 2.800-.3 5.500-1.400 5.500-6a4.600 4.600 0 0 0-1.300-3.200 4.200 4.200 0 0 0-.1-3.200s-1.100-.3-3.500 1.300a12.300 12.300 0 0 0-6.200 0C6.500 2.800 5.400 3.100 5.400 3.100a4.200 4.200 0 0 0-.1 3.200A4.600 4.600 0 0 0 4 9.500c0 4.600 2.700 5.700 5.500 6-.6.600-.6 1.200-.5 2V21"/>' };
  var MENU_IC = { About: "info", Feedback: "chat", GitHub: "github" };   // icons beside the menu links on a phone
  // Light or dark, chosen in the menu and remembered on this device. Light is the default.
  function look() { return document.documentElement.getAttribute("data-look") === "dark" ? "dark" : "light"; }
  function setLook(v) {
    if (v === "dark") document.documentElement.setAttribute("data-look", "dark"); else document.documentElement.removeAttribute("data-look");
    try { localStorage.setItem("mw-look", v); } catch (e) { /* not remembered, still applied */ }
  }
  try { if (localStorage.getItem("mw-look") === "dark") setLook("dark"); } catch (e) { /* storage unavailable */ }
  function topStrip(n, title, isHome) {
    var site = window.SITE || { menu: [] };
    var btn = h("button", { "class": "menu-btn", type: "button", "aria-label": T("menu", "Menu"), "aria-expanded": "false", "aria-controls": "site-menu" }, [icon(IC.menu, 24)]);
    var links = site.menu.map(function (m) {
      var lab = T("menu." + m.label, m.label);
      if (!m.href) return h("span", { "class": "off", title: T("notSet", "Link not set yet"), text: lab });
      var ext = /^https?:/.test(m.href);
      var ic = MENU_IC[m.label] ? icon(IC[MENU_IC[m.label]], 20) : null;
      if (ic) ic.className = "mi";
      var gh = m.label === "GitHub";   // GitHub is an icon on wide screens
      return h("a", { href: ext ? m.href : PRE + m.href, target: ext ? "_blank" : null, rel: ext ? "noopener" : null, "class": gh ? "gh" : null, title: gh ? lab : null, "aria-label": gh ? lab : null }, [ic, h("span", { "class": "lbl", text: lab })]);
    });
    // the same page in another language: a picker; choosing loads that page in full, so its words load with it
    var here = location.pathname.slice(PRE.length) || "/";
    var pick = h("select", { "class": "lang-pick", "aria-label": T("language", "Language") }, [["", "English", "en"]].concat(Object.keys(LANGS).map(function (l) { return [l, LANGS[l].name, LANGS[l].html]; })).map(function (x) {
      var op = h("option", { value: x[0], lang: x[2], text: x[1] }); if (x[0] === LANG) op.setAttribute("selected", ""); return op;
    }));
    pick.addEventListener("change", function () { var l = pick.value; location.href = (l ? "/" + l : "") + (l && here === "/" ? "/" : here) + location.search; });
    pick.addEventListener("click", function (ev) { ev.stopPropagation(); });   // choosing must not close the menu first
    // on a phone the languages are a list of large buttons instead, one tap each
    var langList = h("div", { "class": "langs", role: "group", "aria-label": T("language", "Language") }, [h("p", {}, [icon(IC.langs, 18), T("language", "Language")])].concat(
      [["", "English", "en"]].concat(Object.keys(LANGS).map(function (l) { return [l, LANGS[l].name, LANGS[l].html]; })).map(function (x) {
        return h("a", { href: (x[0] ? "/" + x[0] : "") + (x[0] && here === "/" ? "/" : here) + location.search, lang: x[2], "data-lang": x[0] || "en", "aria-current": x[0] === LANG ? "true" : null, text: x[1] });
      })));
    // wide screens: a translate icon with the picker laid over it, so the browser's own list opens
    links = links.concat([h("label", { "class": "lang", title: T("language", "Language") }, [icon(IC.langs, 20), pick]), langList]);
    // the light/dark switch: an icon beside the menu on wide screens, a line in the menu on a phone
    var themeBtn = h("button", { "class": "theme-btn", type: "button", id: "theme" }), themeItem = h("button", { "class": "theme-item", type: "button" });
    function paintTheme() {
      var d = look() === "dark", t = d ? T("light", "Light theme") : T("dark", "Dark theme");
      themeBtn.textContent = ""; themeBtn.appendChild(icon(d ? IC.sun : IC.moon, 20)); themeBtn.setAttribute("aria-label", t); themeBtn.title = t;
      themeItem.textContent = ""; var ti = icon(d ? IC.sun : IC.moon, 20); ti.className = "mi"; themeItem.appendChild(ti); themeItem.appendChild(document.createTextNode(t));
    }
    [themeBtn, themeItem].forEach(function (b) { b.addEventListener("click", function (ev) { ev.stopPropagation(); setLook(look() === "dark" ? "light" : "dark"); paintTheme(); }); });
    paintTheme();
    links.splice(links.length - 2, 0, themeItem);
    // on a phone GitHub sits in the top strip, where the light/dark switch is on wide screens
    var ghm = site.menu.filter(function (m) { return m.label === "GitHub" && m.href; })[0];
    var ghTop = ghm ? h("a", { "class": "gh-top", href: ghm.href, target: "_blank", rel: "noopener", "aria-label": "GitHub", title: "GitHub" }, [icon(IC.github, 22)]) : null;
    var header = h("header", { "class": "top" }, [
      isHome ? h("span") : h("a", { "class": "tophome", href: HOME_PATH, "aria-label": T("homeAll", "Home: all mechanisms") }, [icon(IC.home, 24)]),
      h("a", { "class": "brand", href: HOME_PATH, "aria-label": T("brandHome", "mechanisms.wiki, home") }, [h("b", { text: "mechanisms" }), h("span", { text: ".wiki" })]),
      h("div", { "class": "right" }, [h("nav", { "class": "site-menu", id: "site-menu", "aria-label": T("siteNav", "Site") }, links), themeBtn, ghTop, btn])]);
    btn.addEventListener("click", function (ev) { ev.stopPropagation(); var o = header.classList.toggle("open"); btn.setAttribute("aria-expanded", String(o)); });
    return header;
  }
  document.addEventListener("click", function (ev) {
    var t = document.querySelector(".top.open");
    if (t && !(ev.target.closest && ev.target.closest(".site-menu .off"))) { t.classList.remove("open"); var b = t.querySelector(".menu-btn"); if (b) b.setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") { var t = document.querySelector(".top.open"); if (t) t.classList.remove("open"); } });
  /** Nearest built movement before or after n. */
  function neighbour(n, dir) {
    var b = list().filter(function (m) { return m.built && (dir < 0 ? m.n < n : m.n > n); });
    return dir < 0 ? b[b.length - 1] : b[0];
  }
  function goLink(n, dir) {
    var m = neighbour(n, dir);
    var t = h("span", { "class": "t" }, [h("small", { text: dir < 0 ? T("prev", "Previous") : T("next", "Next") }), h("b", {}, [m ? T("no", "No. ") + m.n : T("noneYet", "None yet"), m ? h("span", { "class": "nm", text: mt(m) }) : null])]);
    return h("a", { "class": "go " + (dir < 0 ? "prev" : "next"), href: m ? mPath(m.n) : null, "aria-disabled": m ? null : "true", title: m ? mt(m) : null },
      dir < 0 ? [icon(IC.left, 26), t] : [t, icon(IC.right, 26)]);
  }

  /** Centre button of the bottom bar: jump to a random built mechanism other than the current one. */
  function randBtn(n) {
    var b = h("button", { "class": "homebtn", id: "random", type: "button", "aria-label": T("randomShow", "Show a random mechanism"), title: T("random", "Random mechanism") }, [icon(IC.shuffle, 30)]);
    b.addEventListener("click", function () {
      var pool = list().filter(function (m) { return m.built && m.n !== n; });
      if (pool.length) go(mPath(pool[Math.floor(Math.random() * pool.length)].n));
    });
    return b;
  }
  function teardown() { if (document.querySelector(".home-wrap")) homeY = { key: homeKey, y: window.scrollY }; if (current) { current(); current = null; } app().textContent = ""; window.scrollTo(0, 0); }

  function route() {
    // old addresses (#m53, #index, #about, #q=...) still work: move them to the new path first
    var old = location.hash, om = /^#m(\d+)$/.exec(old);
    if (om || old === "#index" || old === "#about" || /^#(q|f)=/.test(old)) {
      try { history.replaceState(null, "", om ? mPath(+om[1]) : old === "#index" ? INDEX_PATH : old === "#about" ? ABOUT_PATH : "/?" + old.slice(1)); } catch (e) { /* keep the old address */ }
    }
    var path = (location.pathname.slice(PRE.length) || "/").replace(/\/index\.html$/, "/").replace(/(.)\/$/, "$1");
    var m = /^\/brown\/(\d+)$/.exec(path), n = m ? +m[1] : 0, back = popped;
    popped = false;
    teardown();
    var tok = ++routeTok;
    if (PRE + path === ABOUT_PATH) return about();
    if (PRE + path === INDEX_PATH) return indexPage();
    if (!n) return home(back);
    var e0 = entry(n);
    if (e0 && !e0.built) return notBuilt();
    need3d(function () { if (tok === routeTok) movement(); });   // skip if the reader has gone elsewhere meanwhile
    function movement() {
    if (defs[n] && (!LANG || n in trs)) return start(localize(defs[n], trs[n]));
    pending = n;
    if (LANG && !(n in trs)) {   // the movement's words in the reader's language load beside it; with none, it shows in English
      var tr = document.createElement("script"); tr.src = "/i18n/" + LANG + "/movements/" + pad(n) + ".js";
      tr.onload = tr.onerror = function () { if (!(n in trs)) trs[n] = null; ready(n); };
      document.body.appendChild(tr);
    }
    if (defs[n]) return;
    var s = document.createElement("script");
    s.src = "/movements/" + pad(n) + "/movement.js";
    // the host answers a missing file with the contents page, which loads but defines nothing. Only for numbers
    // with no built entry: a built movement may define itself later, after loading a helper (Nos. 218, 263, 295, 301, 446)
    s.onload = function () { if (pending === n && !(e0 && e0.built)) { pending = 0; notBuilt(); } };
    s.onerror = function () { pending = 0; notBuilt(); };
    function notBuilt() {
      var e = entry(n) || {};
      seo((mt(e) || T("no", "No. ") + n) + " | mechanisms.wiki", T("noModel", "This movement has no model yet."), mPath(n), true);
      app().appendChild(topStrip(n, mt(e)));
      app().appendChild(h("section", { "class": "sheet" }, [h("h1", {}, [h("span", { "class": "n", text: T("no", "No. ") + n }), mt(e) || T("notBuilt", "Not built yet")]), h("p", { "class": "lede", text: T("noModel", "This movement has no model yet.") }), e.text ? brownQuote(e.text, n) : null]));
      app().appendChild(h("nav", { "class": "bar" }, [goLink(n, -1), randBtn(n), goLink(n, 1)]));
    }
    document.body.appendChild(s);
    }
  }
  M.boot = function (first) {
    if (LANG && !L) {   // a translated page: its words first (pages written by scripts/pages.py load them already)
      if (window.I18N && window.I18N.lang === LANG) L = window.I18N;
      else { var s = document.createElement("script"); s.src = "/i18n/" + LANG + "/site.js"; s.onload = s.onerror = function () { L = window.I18N || { ui: {} }; M.boot(first); }; return void document.head.appendChild(s); }
    }
    if (LANG) document.documentElement.lang = LANGS[LANG].html;
    window.addEventListener("hashchange", function () { if (location.hash) route(); });   /* an old #m53 address typed in */ if (first && location.pathname === "/") go(mPath(first), true); else route();
  };
  function ready(n) { if (pending === n && defs[n] && (!LANG || n in trs)) { pending = 0; start(localize(defs[n], trs[n])); } }
  M.define = function (def) { if (!def.number) def.number = pending; defs[def.number] = def; ready(def.number); };
  /** A movement's translation: i18n/<lang>/movements/NNN.js calls M507.tr(NNN, {...}); see CLAUDE.md. */
  M.tr = function (n, t) { trs[n] = t; ready(n); };
  /* Put a translation's words into a movement's definition, once. Anything it leaves out stays in English. */
  function localize(def, t) {
    if (!t || def._loc) return def;
    def._loc = true;
    ["title", "lede", "alt", "note"].forEach(function (k) { if (t[k]) def[k] = t[k]; });
    if (t.how) def.how = t.how;
    if (t.viewLabels) { def.viewLabels = def.viewLabels || {}; for (var v in t.viewLabels) def.viewLabels[v] = t.viewLabels[v]; }
    (def.parts || []).forEach(function (p) { var x = (t.parts || {})[p.key]; if (x) { if (x.name) p.name = x.name; if (x.note) p.note = x.note; } });
    (def.controls || []).forEach(function (c) {
      var x = (t.controls || {})[c.id]; if (!x) return;
      if (x.label) c.label = x.label; if (x.unit !== undefined) c.unit = x.unit;
      (c.options || []).forEach(function (o) { if (x.options && x.options[o[0]]) o[1] = x.options[o[0]]; });
      (c.presets || []).forEach(function (o) { if (x.presets && x.presets[o[0]] !== undefined) o[1] = x.presets[o[0]]; });
    });
    (def.readouts || []).forEach(function (r) { var x = (t.readouts || {})[r.id]; if (x) r.label = x; });
    if (t.speed && def.speed) { if (t.speed.label) def.speed.label = t.speed.label; if (t.speed.unit !== undefined) def.speed.unit = t.speed.unit; }
    if (t.closed && def.closed) def.closed = typeof def.closed === "object" ? Object.assign({}, def.closed, { label: t.closed }) : { label: t.closed };
    def._values = t.values || {}; def._text = t.text || null;
    return def;
  }
  /** Readout values and labels in the scene are made in the movement's code; a translation lists their phrases in `values`. */
  function tv(def, text) {
    if (!L || typeof text !== "string") return text;
    var V = def._values || {};
    if (L && L.decimal === ",") text = text.replace(/(\d)\.(\d)/g, "$1,$2");   // 12.5 kg reads 12,5 kg
    if (V[text] !== undefined) return V[text];
    Object.keys(V).sort(function (a, b) { return b.length - a.length; }).forEach(function (k) {
      var out = "", i = 0, j;
      while ((j = text.indexOf(k, i)) >= 0) {   // whole words only: "in" must not change "spin"
        var a = text.charAt(j - 1), b = text.charAt(j + k.length);
        if (/[A-Za-z]/.test(k.charAt(0)) && /[A-Za-z]/.test(a) || /[A-Za-z]/.test(k.charAt(k.length - 1)) && /[A-Za-z]/.test(b)) { out += text.slice(i, j + k.length); i = j + k.length; continue; }
        out += text.slice(i, j) + V[k]; i = j + k.length;
      }
      text = out + text.slice(i);
    });
    if (L.ui && L.ui.rpm) text = text.replace(/ rpm\b/g, L.ui.rpm);   // the default unit, in the reader's words
    return text;
  }

  function about() {
    var paras = (L && L.about) || (window.SITE || {}).about || [];
    seo(T("aboutTitle", "About") + " | mechanisms.wiki", lead(typeof paras[0] === "string" ? paras[0] : (paras[0] || []).map(function (x) { return typeof x === "string" ? x : x.text; }).join("")), ABOUT_PATH);
    app().appendChild(topStrip(0));
    app().appendChild(h("section", { "class": "sheet" }, [
      h("h1", { text: T("aboutTitle", "About") })].concat(paras.map(function (t) {
        // a paragraph is text, or a list of text and links: ["Find me on ", {text: "LinkedIn", href: "https://..."}, "."]
        if (typeof t === "string") return h("p", { text: t });
        return h("p", {}, t.map(function (x) { return typeof x === "string" ? x : h("a", { href: x.href, target: "_blank", rel: "noopener", text: x.text }); }));
      }))));
    app().appendChild(h("nav", { "class": "bar", "aria-label": T("movementsNav", "Movements") }, [h("span"), randBtn(0), h("span")]));
  }

  /* Contents: a search box, one button per family and a card for every movement.
     The search and the family live in the address (/?q=clutch&f=gears) so Back from a movement returns to them. */
  /** Put Brown's engraving into a card's picture, once; lazy when many are asked for at once. */
  function eng(pic, n, lazy) {
    if (pic.querySelector(".eng")) return;
    var e = h("img", { "class": "eng", alt: "", decoding: "async", loading: lazy ? "lazy" : null });
    e.addEventListener("load", function () { pic.classList.add("eng-ok"); });
    e.src = "/ref/" + pad(n) + ".png"; pic.insertBefore(e, pic.firstChild);
  }
  function home(back) {
    seo(T("homeTitle", HOME_TITLE), T("homeDesc", "See how machines move: every mechanism from Henry T. Brown's 1868 book, rebuilt as a working 3D model you can spin round, run and change."), HOME_PATH);
    var all = list(), site = window.SITE || {}, built = all.filter(function (m) { return m.built; }).length, st = { q: "", f: "", view: "" };
    location.search.replace(/^\?/, "").split("&").forEach(function (kv) {
      var p = kv.split("=");
      if (p[0] === "q" || p[0] === "f" || p[0] === "view") { try { st[p[0]] = decodeURIComponent(p[1] || ""); } catch (e) { /* bad address, ignore */ } }
    });
    // what the search looks through: number, name, both descriptions, the family and Brown's index terms
    var tags = {}, famName = {};
    (window.INDEX || []).forEach(function (e, i) {
      var x = (L && L.index && L.index[i]) || {};   // a translation searches the translated terms as well
      e.n.forEach(function (n) { tags[n] = (tags[n] || "") + " " + (e.of ? e.of + " " : "") + e.t + (x.t ? " " + (x.of || "") + " " + x.t : ""); });
    });
    var fams = (site.families || []).map(function (f) { var x = L && L.families && L.families[f[0]]; return x ? [f[0], x[0], x[1]] : f; });
    fams.forEach(function (f) { famName[f[0]] = f[1]; });
    var hover = window.matchMedia && matchMedia("(hover: hover)").matches;
    var cards = all.map(function (m, k) {
      var pic = h("span", { "class": "pic", "data-n": String(m.n) }, [h("span", { "class": "no", text: String(m.n) })]);   // the number sits in the picture's top-right corner, clear of the number Brown printed top-left
      function img(cls, src) {
        var i = h("img", { "class": cls, src: src, alt: "", loading: k < 6 ? "eager" : "lazy", decoding: "async" });
        i.addEventListener("error", function () {   // with one picture missing there is nothing to swap on hover; with none, the big number fills the box
          i.remove(); pic.classList.remove("has-model");
          if (!pic.querySelector("img")) pic.classList.add("bare");
        });
        return i;
      }
      if (!m.built) pic.appendChild(img("eng", "/ref/" + pad(m.n) + ".png"));
      else {
        // the engraving only shows on hover, so it is fetched on the first hover; until it arrives the model stays
        pic.classList.add("has-model"); var mi = img("model", "/thumbs/" + pad(m.n) + ".webp");
        mi.setAttribute("srcset", "/thumbs/s/" + pad(m.n) + ".webp 240w, /thumbs/" + pad(m.n) + ".webp 480w");
        mi.setAttribute("sizes", "(min-width: 700px) 230px, calc(50vw - 24px)"); pic.appendChild(mi);   // measured: cards are 158 to 228 px wide
        if (hover) pic.addEventListener("mouseenter", function () { eng(pic, m.n, false); });
      }
      var li = h("li", {}, [h("a", { "class": "card" + (m.built ? "" : " todo"), href: mPath(m.n), title: m.built ? null : T("notBuilt", "Not built yet") }, [pic,
        h("span", { "class": "cap" }, [h("b", { text: mt(m) })])])]);
      return { m: m, li: li, pic: pic, hay: (m.n + " " + mt(m) + " " + m.title + " " + (m.text || "") + " " + (m.summary || "") + " " + (famName[m.family] || "") + (tags[m.n] || "")).toLowerCase() };
    });
    var input = h("input", { id: "q", type: "search", placeholder: T("searchPh", "Search: gear, pump, 53..."), "aria-label": T("searchLabel", "Search the movements"), autocomplete: "off" });
    input.value = st.q;
    var form = h("form", { "class": "find", role: "search" }, [icon(IC.search, 20), input]);
    var surprise = h("button", { "class": "surprise", type: "button", id: "surprise", title: T("surpriseTitle", "Open a random movement") }, [icon(IC.shuffle, 22), h("span", { "class": "lbl", text: T("surprise", "Surprise me") })]);
    surprise.addEventListener("click", function () {   // a random built movement, from the ones the search and family show
      var pool = cards.filter(function (c) { return !c.li.hidden && c.m.built; });
      if (!pool.length) pool = cards.filter(function (c) { return c.m.built; });
      if (pool.length) go(mPath(pool[Math.floor(Math.random() * pool.length)].m.n));
    });
    var used = fams.filter(function (f) { return all.some(function (m) { return m.family === f[0]; }); });
    var chips = [["", T("all", "All")]].concat(used).map(function (f) {
      var b = h("button", { type: "button", id: "fam-" + (f[0] || "all"), text: f[2] || f[1], title: f[2] && f[2] !== f[1] ? f[1] : null });
      b.addEventListener("click", function () { st.f = f[0]; apply(); });
      return { id: f[0], b: b };
    });
    var count = h("p", { "class": "count", "aria-live": "polite" });
    // every card shows the 3D model, or Brown's drawing: on a phone there is no hover to swap them
    var views = [["", T("cards3d", "3D"), IC.cube], ["drawings", T("cardsDrawings", "Drawings"), IC.picture]].map(function (o) {
      var b = h("button", { type: "button", id: "cards-" + (o[0] || "3d"), "aria-label": o[1], title: o[1] }, [icon(o[2], 20)]);
      b.addEventListener("click", function () { st.view = o[0]; apply(); });
      return { id: o[0], b: b };
    });
    var grid = h("ul", { "class": "grid" }, cards.map(function (c) { return c.li; }));
    function apply() {
      var q = st.q.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean), num = /^\d+$/.test(q) ? q : null, shown = 0;
      cards.forEach(function (c) {
        var ok = (!st.f || c.m.family === st.f) && (num ? String(c.m.n).indexOf(num) === 0 : words.every(function (w) { return c.hay.indexOf(w) >= 0; }));
        c.li.hidden = !ok; if (ok) shown++;
      });
      chips.forEach(function (c) { c.b.setAttribute("aria-pressed", String(c.id === st.f)); });
      if (st.view !== "drawings") st.view = "";
      views.forEach(function (c) { c.b.setAttribute("aria-pressed", String(c.id === st.view)); });
      grid.classList.toggle("drawings", !!st.view);
      if (st.view) cards.forEach(function (c) { if (c.m.built && !c.li.hidden) eng(c.pic, c.m.n, true); });
      count.textContent = shown ? shown + (shown === 1 ? T("one", " movement") : T("many", " movements")) : T("nothing", "Nothing matches. Try another word, or look in the index.");
      homeKey = [st.q ? "q=" + encodeURIComponent(st.q) : "", st.f ? "f=" + st.f : "", st.view ? "view=" + st.view : ""].filter(Boolean).join("&");
      if (location.search.replace(/^\?/, "") !== homeKey) { try { history.replaceState(null, "", HOME_PATH + (homeKey ? "?" + homeKey : "")); } catch (e) { /* address not updated, filter still works */ } }
    }
    input.addEventListener("input", function () { st.q = input.value; apply(); });
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = st.q.trim(), vis = cards.filter(function (c) { return !c.li.hidden; });
      if (/^\d+$/.test(q) && entry(+q)) go(mPath(+q)); else if (vis.length === 1) go(mPath(vis[0].m.n));
    });
    app().appendChild(topStrip(0, null, true));
    app().appendChild(h("div", { "class": "home-wrap" }, [
      h("h1", { text: T("homeH1", "See how machines move") }),
      h("p", { "class": "lede" }, [T("homeLede", "Henry T. Brown drew {all} mechanisms in 1868. Here they move: spin each one round, run it, and change how it works. ", { all: all.length }) + (built < all.length ? T("readySoFar", "{built} are ready so far. ", { built: built }) : ""), h("a", { href: INDEX_PATH, text: T("browseIndex", "Browse Brown's index") }), "."]),
      h("div", { "class": "findrow" }, [form, surprise]),
      h("div", { "class": "chips fam", role: "group", "aria-label": T("kinds", "Kinds of movement") }, chips.map(function (c) { return c.b; })),
      h("div", { "class": "countrow" }, [count, h("div", { "class": "seg", role: "group", "aria-label": T("cardsShow", "Show on the cards") }, views.map(function (c) { return c.b; }))]),
      grid]));
    apply();
    if (back && homeY.key === homeKey) window.scrollTo(0, homeY.y);
    // fetch the 3D library as soon as the reader shows interest in a card, so the movement opens quickly
    ["mouseover", "touchstart", "focusin"].forEach(function (t) { app().addEventListener(t, function warm(ev) {
      if (!ev.target.closest || !ev.target.closest(".card")) return;
      app().removeEventListener(t, warm); need3d(function () {});
    }, { passive: true }); });
  }

  // first letter of a Chinese term in pinyin: the collator sorts by pinyin, so find which letter's first character it falls after
  var PY = "ABCDEFGHJKLMNOPQRSTWXYZ".split(""), PYC = "阿八嚓哒妸发旮哈讥咔垃妈拏噢妑七呥仨他穵夕丫帀".split(""), pyCol = null;
  function pinyin(t) {
    var ch = t.charAt(0); if (/[A-Za-z0-9]/.test(ch)) return ch.toUpperCase();
    pyCol = pyCol || new Intl.Collator("zh-CN"); var k = 0;
    while (k + 1 < PYC.length && pyCol.compare(ch, PYC[k + 1]) >= 0) k++;
    return PY[k];
  }
  /* Brown's own index, A to Z. Each number is a link; numbers with no model yet are grey. */
  function indexPage() {
    seo(T("indexTitle", "Brown's index of mechanical movements") + " | mechanisms.wiki", T("indexDesc", "Henry T. Brown's own index to his 507 mechanical movements, A to Z, with a link to the working 3D model of each."), INDEX_PATH);
    var have = {}, letters = [], by = {};
    list().forEach(function (m) { have[m.n] = m; });
    // a translation gives each entry's words in the same order; its entries are then sorted again for its own A to Z
    var ents = (window.INDEX || []).map(function (e, i) { var x = (L && L.index && L.index[i]) || {}; return { t: x.t || e.t, of: x.t ? x.of : e.of, n: e.n }; });
    if (L && L.index && L.index.length) ents.sort(function (a, b) { return ((a.of || a.t) + " " + (a.of ? a.t : "")).localeCompare((b.of || b.t) + " " + (b.of ? b.t : ""), L.html || "pt"); });
    ents.forEach(function (e) {
      var c = /^zh/.test(LANGS[LANG] ? LANGS[LANG].html : "") ? pinyin(e.of || e.t) : (e.of || e.t).charAt(0).replace("Æ", "A").normalize("NFD").charAt(0).toUpperCase();
      if (!by[c]) { by[c] = []; letters.push(c); }
      by[c].push(e);
    });
    var secs = letters.map(function (c) {
      return h("section", {}, [h("h2", { text: c }), h("ul", { "class": "ix" }, by[c].map(function (e) {
        return h("li", { "class": e.of ? "sub" : null }, [h("span", { "class": "term", text: e.t })].concat(e.n.map(function (n) {
          var m = have[n];
          return h("a", { href: mPath(n), "class": m && m.built ? null : "todo", title: m ? mt(m) : T("notBuilt", "Not built yet"), text: String(n) });
        })));
      }))]);
    });
    var jump = h("div", { "class": "chips jump", role: "group", "aria-label": T("jump", "Jump to a letter") }, letters.map(function (c, i) {
      var b = h("button", { type: "button", text: c, "aria-label": T("goTo", "Go to ") + c });
      b.addEventListener("click", function () { secs[i].scrollIntoView({ behavior: "smooth", block: "start" }); });
      return b;
    }));
    app().appendChild(topStrip(0));
    app().appendChild(h("section", { "class": "sheet index" }, [
      h("h1", { text: T("indexH1", "Index") }),
      h("p", { text: T("indexIntro", "This is the index from the back of Brown's book. The numbers are movements, not pages. Grey numbers have no model yet.") }),
      jump].concat(secs)));
    app().appendChild(h("nav", { "class": "bar", "aria-label": T("movementsNav", "Movements") }, [h("span"), randBtn(0), h("span")]));
  }

  function start(def) {
    var S = {
      playing: true, rpm: (def.speed && def.speed.value) || 8, w: 0, controls: {}, iso: null,
      set: function (id, t) { var e = document.getElementById("r-" + id); t = tv(def, t); if (e && e.textContent !== t) e.textContent = t; },
      setControl: function (id, v) { S.controls[id] = v; var e = document.getElementById(id); if (e && +e.value !== v) { e.value = v; e.dispatchEvent(new Event("sync")); } }
    };
    seo(T("mvTitle", "{title}: how it works in 3D", { title: def.title }) + " | mechanisms.wiki", lead(def.lede), mPath(def.number));
    var e0 = entry(def.number) || {};

    // ---------- page ----------
    var view = h("div", { id: "view", role: "img", "aria-label": def.alt || def.title });
    var play = h("button", { id: "play", type: "button" });
    function setPlay(v) { S.playing = v; play.textContent = ""; play.appendChild(icon(v ? IC.pause : IC.play, 22)); play.setAttribute("aria-label", v ? T("pause", "Pause the motion") : T("play", "Play the motion")); }
    setPlay(true);
    var resetBtn = h("button", { id: "reset", type: "button", "aria-label": T("resetAll", "Reset the view, the picked part and the controls"), title: T("reset", "Reset"), disabled: "" }, [icon(IC.reset, 22)]);
    var rpm0 = S.rpm, camMoved = false;
    play.addEventListener("click", function () { setPlay(!S.playing); });

    function slider(c, onInput) {
      var out = h("output", { "for": c.id }), inp = h("input", { id: c.id, type: "range", min: c.min, max: c.max, step: c.step || 1, value: c.value });
      var chips = (c.presets || []).map(function (p) {
        var b = h("button", { type: "button", "aria-pressed": "false", text: p[1] });
        b.addEventListener("click", function () { inp.value = p[0]; inp.dispatchEvent(new Event("input")); });
        b._v = p[0]; return b;
      });
      function sync() { out.textContent = tv(def, (c.format ? c.format(+inp.value) : inp.value) + (c.unit || "")); chips.forEach(function (b) { b.setAttribute("aria-pressed", String(+inp.value === b._v)); }); }
      inp.addEventListener("input", function () { onInput(+inp.value); sync(); });
      inp.addEventListener("sync", sync); sync();
      return h("div", { "class": "row" }, [h("label", { "for": c.id }, [c.label, out]), inp, chips.length ? h("div", { "class": "opts" }, chips) : null]);
    }
    var rows = [];
    // A movement whose real machine is closed up (a cylinder, a pump barrel, a clock case) sets `closed`. The page then
    // adds one more choice: Open shows the inside, as now; Closed draws the casing solid, as you would see the machine.
    if (def.closed && !(def.controls || []).some(function (c) { return c.id === "case"; }))
      def.controls = (def.controls || []).concat([{ id: "case", label: (def.closed.label || T("casing", "Casing")), value: "open", options: [["open", T("open", "Open")], ["closed", T("closed", "Closed")]] }]);
    (def.controls || []).forEach(function (c) {
      S.controls[c.id] = c.value;
      if (c.type === "range") { rows.push(slider(c, function (v) { S.controls[c.id] = v; if (c.pauseOnInput) setPlay(false); })); return; }
      var btns = c.options.map(function (o) {
        var b = h("button", { id: c.id + "-" + o[0], type: "button", "aria-pressed": String(o[0] === c.value), text: o[1] });
        b.addEventListener("click", function () { S.controls[c.id] = o[0]; btns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); });
        return b;
      });
      rows.push(h("div", { "class": "row" }, [h("span", { "class": "lab", text: c.label }), h("div", { "class": "opts", role: "group", "aria-label": c.label }, btns)]));
    });
    if (def.speed !== false) {
      var sp = def.speed || {};
      rows.push(slider({ id: "speed", label: sp.label || T("speed", "Speed"), min: sp.min || 1, max: sp.max || 30, value: S.rpm, unit: sp.unit === undefined ? T("rpm", " rpm") : sp.unit }, function (v) { S.rpm = v; }));
    }

    // Every page has the same four views, opening on 3D. Views a movement leaves out are made by looking at the target
    // from straight in front, above or to the right, as far away as its 3D view.
    var VN = ["3d", "front", "top", "side"], VL = { "3d": T("v3d", "3D view"), front: T("vFront", "Front view"), top: T("vTop", "Top view"), side: T("vSide", "Side view") };
    (function () {
      var T = def.target || [0, 0, 0], v = def.views, any = v["3d"] || v.front || v.side || v.top;
      var d = Math.hypot(any[0] - T[0], any[1] - T[1], any[2] - T[2]) || 600;
      if (!v["3d"]) v["3d"] = [T[0] + d * .5, T[1] + d * .35, T[2] + d * .8];
      if (!v.front) v.front = [T[0], T[1], T[2] + d];
      if (!v.top) v.top = [T[0], T[1] + d, T[2] + .001];
      if (!v.side) v.side = [T[0] + d, T[1], T[2]];
    })();
    // Cube icons: the face that view looks at is filled; the 3D icon fills all three.
    var FACES = { top: "M12 3 20 7.5 12 12 4 7.5Z", front: "M4 7.5 12 12 12 21 4 16.5Z", side: "M12 12 20 7.5 20 16.5 12 21Z" };
    function cubeIcon(n) {
      var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", "22"); svg.setAttribute("height", "22"); svg.setAttribute("aria-hidden", "true");
      ["top", "front", "side"].forEach(function (f) {
        var pth = document.createElementNS(NS, "path"); pth.setAttribute("d", FACES[f]);
        pth.setAttribute("fill", "currentColor"); pth.setAttribute("fill-opacity", n === "3d" ? ({ top: ".75", front: ".45", side: ".25" })[f] : (f === n ? ".85" : "0"));
        pth.setAttribute("stroke", "currentColor"); pth.setAttribute("stroke-width", "1.4"); pth.setAttribute("stroke-linejoin", "round");
        svg.appendChild(pth);
      });
      return svg;
    }
    var vbtns = VN.map(function (n, i) {
      var lab = (def.viewLabels && def.viewLabels[n]) || VL[n];
      return h("button", { id: "v-" + n, type: "button", "aria-pressed": String(i === 0), "aria-label": lab, title: lab }, [cubeIcon(n)]);
    });
    var HINT = T("hint", "Tap a part to pick it out in the model.");
    var cap = h("p", { "class": "cap", id: "cap", "aria-live": "polite", text: HINT });
    var pbtns = def.parts.map(function (p) {
      return h("button", { type: "button", id: "part-" + p.key, "data-k": p.key, "aria-pressed": "false" }, [h("span", { "class": "dot", style: "background:" + (/^#e8e2d0$/i.test(p.color || "") ? "#B8975A" : (p.color || "#8A94A0")) }), p.name]);
    });
    pbtns.forEach(function (b, i) {
      b.addEventListener("click", function () {
        var on = b.getAttribute("aria-pressed") !== "true", p = def.parts[i];
        pbtns.forEach(function (o) { o.setAttribute("aria-pressed", "false"); });
        if (on) { b.setAttribute("aria-pressed", "true"); S.iso = p.key; cap.textContent = ""; cap.appendChild(h("b", { text: p.name + ". " })); cap.appendChild(document.createTextNode(p.note || "")); }
        else { S.iso = null; cap.textContent = HINT; }
      });
    });

    // Parts and Controls. On a phone they are two drawers in one row above the navigation; each opens upward over the
    // text, never over the model, and only one is open at a time. On wide screens they are two sections docked under
    // the text in the side column; each opens and closes on its own and the choice is remembered on this device.
    function tab(id, ic, title) {
      var sum = h("span", { "class": "sum" }), chev = icon(IC.up, 18); chev.className = "chev";
      var b = h("button", { "class": "tab", id: "tab-" + id, type: "button", "aria-expanded": "false", "aria-controls": "panel-" + id }, [icon(ic, 22), h("span", { "class": "tx" }, [h("span", { "class": "ttl", text: title }), sum]), chev]);
      b._sum = sum; return b;
    }
    var tabParts = tab("parts", IC.layers, T("parts", "Parts")), tabCtl = tab("ctl", IC.sliders, T("controls", "Controls"));
    var panelParts = h("div", { "class": "panel", id: "panel-parts", role: "region", "aria-labelledby": "tab-parts" }, [h("div", { "class": "chips", id: "parts", role: "group", "aria-label": T("parts", "Parts") }, pbtns), cap]);
    var panelCtl = h("div", { "class": "panel", id: "panel-ctl", role: "region", "aria-labelledby": "tab-ctl" }, rows);
    var drawer = h("div", { "class": "ctl" }, [tabParts, panelParts, rows.length ? tabCtl : null, rows.length ? panelCtl : null]);
    var read = h("div", { "class": "read" });   // the text; on wide screens it scrolls on its own above the docked sections
    var wide = window.matchMedia ? window.matchMedia("(min-width:940px)") : null;
    var openWide = { parts: false, ctl: true }, openPhone = null;   // wide: the control teaches, so it starts open; parts start closed to leave the text room
    try { var sv = JSON.parse(localStorage.getItem("mw-open") || "null"); if (sv) { openWide.parts = !!sv.parts; openWide.ctl = !!sv.ctl; } } catch (e) { /* storage unavailable: use the defaults */ }
    function syncDrawer() {
      var w = !!(wide && wide.matches), op = w ? openWide.parts : openPhone === "parts", oc = w ? openWide.ctl : openPhone === "ctl";
      tabParts.setAttribute("aria-expanded", String(op)); tabCtl.setAttribute("aria-expanded", String(oc));
      panelParts.classList.toggle("open", op); panelCtl.classList.toggle("open", oc);
      if (w) read.setAttribute("tabindex", "0"); else read.removeAttribute("tabindex");   // a scrolling box must be reachable by keyboard
    }
    function openDrawer(which) {
      if (wide && wide.matches) { openWide[which] = !openWide[which]; try { localStorage.setItem("mw-open", JSON.stringify(openWide)); } catch (e) { /* not remembered, still applied */ } }
      else openPhone = openPhone === which ? null : which;
      syncDrawer();
    }
    syncDrawer();
    if (wide && wide.addEventListener) wide.addEventListener("change", syncDrawer);
    tabParts.addEventListener("click", function () { openDrawer("parts"); });
    tabCtl.addEventListener("click", function () { openDrawer("ctl"); });
    function summary() {
      var parts = [];
      (def.controls || []).forEach(function (c) {
        if (c.type === "range") parts.push(S.controls[c.id] + (c.unit || ""));
        else c.options.forEach(function (o) { if (o[0] === S.controls[c.id]) parts.push(o[1]); });
      });
      if (def.speed !== false) parts.push(S.rpm + ((def.speed && def.speed.unit !== undefined) ? def.speed.unit : T("rpm", " rpm")));
      var t = parts.join(", "); if (tabCtl._sum.textContent !== t) tabCtl._sum.textContent = t;
      var pt = T("toPick", "{n} to pick out", { n: def.parts.length });
      def.parts.forEach(function (p) { if (p.key === S.iso) pt = p.name; });
      if (tabParts._sum.textContent !== pt) tabParts._sum.textContent = pt;
    }
    summary();
    // Brown's engraving in place of the model: the button beside the view buttons (under them on a phone) flips between the two,
    // so the drawing and the model can be compared in the same spot. A view button brings the model back. Left out when there is no engraving.
    var drawingOn = false, drawing = h("div", { "class": "drawing", hidden: "" }, [h("img", { src: figSrc(), alt: figAlt(), decoding: "async" })]);
    var engBtn = h("button", { "class": "eng-btn", id: "engraving", type: "button", "aria-pressed": "false" }, [icon(IC.picture, 20)]);
    function showDrawing(on) {
      drawingOn = drawingPref = on; drawing.hidden = !on; engBtn.setAttribute("aria-pressed", String(on));
      var t = on ? T("engHide", "Show the 3D model") : T("engShow", "Show Brown's drawing"); engBtn.setAttribute("aria-label", t); engBtn.title = t;
      if (drawing.parentNode) drawing.parentNode.classList.toggle("show-drawing", on);
    }
    engBtn.addEventListener("click", function () { showDrawing(!drawingOn); });
    // Coming from a movement shown as a drawing: show this one's drawing at once, so the model never flashes up first.
    var keepDrawing = drawingPref; showDrawing(keepDrawing);
    (function () {
      var probe = new Image();
      probe.onerror = function () {   // no engraving: no button, show the model, but keep the choice for the next movement
        if (engBtn.parentNode) engBtn.parentNode.removeChild(engBtn);
        if (drawingOn) showDrawing(false);
        drawingPref = keepDrawing;
      };
      probe.src = figSrc();
    })();
    app().appendChild(topStrip(def.number, def.title));
    app().appendChild(h("main", { "class": "mv" }, [
      h("section", { "class": "stage", "aria-label": T("model3d", "3D model") }, [h("div", { "class": "canvas" }, [view, drawing,
        def.readouts ? h("dl", { "class": "hud" }, def.readouts.map(function (r) { return h("div", {}, [h("dt", { text: r.label }), h("dd", { id: "r-" + r.id, text: "–" })]); })) : null,
        h("div", { "class": "camtools" }, [h("div", { "class": "views", role: "group", "aria-label": T("camera", "Camera view") }, vbtns), engBtn]), resetBtn, play])]),
      h("section", { "class": "sheet" }, [read, drawer])]));
    // Brown's words: in a translation, the translated text, with his English one tap away
    var quote = !e0.text ? null : !def._text ? brownQuote(e0.text, e0.n) : h("div", { "class": "quote-tr" }, [brownQuote(def._text, e0.n),
      h("details", { "class": "orig" }, [h("summary", { text: T("original", "Brown's original English") }), h("div", { lang: "en" }, [brownQuote(e0.text, e0.n)])])]);
    [h("h1", {}, [h("span", { "class": "n" }, [h("small", { text: T("no", "No. ") }), String(def.number)]), def.title]),
      h("p", { "class": "lede", text: def.lede || "" }),
      h("h2", { text: T("how", "How it works") })].concat((def.how || []).map(function (t) { return h("p", { text: t }); }), [
      e0.text ? h("h2", { text: def._text ? T("brownWordsTr", "In Brown's words") : T("brownWords", "In Brown's words") }) : null, figure(), quote,
      def.note ? h("p", { "class": "note", text: def.note }) : null, reportLink()]).forEach(function (k) { if (k) read.appendChild(k); });
    // a way to tell the owner something is wrong: a GitHub issue with the movement's number, address and browser filled in
    function reportLink() {
      var base = (window.SITE || {}).issues; if (!base) return null;
      var ua = navigator.userAgent, br = (/(Edg|Firefox|Chrome|Safari)\/[\d.]+/.exec(ua) || [ua.slice(0, 60)])[0] + (/Mobi/.test(ua) ? ", mobile" : "");
      var q = { template: "movement-problem.yml", title: "No. " + def.number + ": " + def.title, number: String(def.number),
        address: location.origin + location.pathname + (LANG ? " (" + LANGS[LANG].name + ")" : ""), browser: br };
      var href = base + "?" + Object.keys(q).map(function (k) { return k + "=" + encodeURIComponent(q[k]); }).join("&");
      return h("p", { "class": "report" }, [T("reportQ", "Something wrong with this model? "), h("a", { href: href, target: "_blank", rel: "noopener", text: T("report", "Report it") }), "."]);
    }
    app().appendChild(h("nav", { "class": "bar", "aria-label": T("movementsNav", "Movements") }, [goLink(def.number, -1), randBtn(def.number), goLink(def.number, 1)]));
    if (drawingOn) drawing.parentNode.classList.add("show-drawing");   // the drawing was chosen before the page was put together

    // Brown's engraving, shown with his words; a tap opens it full size in a dialog (Escape or a tap closes it).
    function figSrc() { return "/ref/" + ("00" + def.number).slice(-3) + ".png"; }
    function figLab() { return T("fig", "Brown's figure {n}", { n: def.number }); }
    function figAlt() { return T("figAlt", "Brown's engraving for No. {n}, {title}", { n: def.number, title: def.title }); }
    /** The engraving full size in a dialog; a tap or Escape closes it and focus goes back to the button that opened it. */
    function openFig(back) {
      var lab = figLab(), dlg = h("dialog", { "class": "fig-dlg", "aria-label": lab }, [h("img", { src: figSrc(), alt: figAlt() }), h("p", { text: lab + T("figClose", ". Tap anywhere or press Escape to close.") })]);
      document.body.appendChild(dlg);
      dlg.addEventListener("click", function () { dlg.close(); });
      dlg.addEventListener("close", function () { if (dlg.parentNode) dlg.parentNode.removeChild(dlg); if (back) back.focus(); });
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    }
    function figure() {
      var lab = figLab(), img = h("img", { src: figSrc(), alt: figAlt(), loading: "lazy" });
      var btn = h("button", { type: "button", "class": "fig-open", "aria-label": T("figShow", "Show {lab} full size", { lab: lab }) }, [img]);
      var fig = h("figure", { "class": "fig" }, [btn, h("figcaption", { text: lab })]);
      img.addEventListener("error", function () { if (fig.parentNode) fig.parentNode.removeChild(fig); });
      btn.addEventListener("click", function () { openFig(btn); });
      return fig;
    }

    function keys(ev) {
      if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || ev.altKey || ev.ctrlKey || ev.metaKey || document.querySelector("dialog[open]")) return;
      var m = ev.key === "ArrowLeft" ? neighbour(def.number, -1) : ev.key === "ArrowRight" ? neighbour(def.number, 1) : null;
      if (m) go(mPath(m.n));
    }
    window.addEventListener("keydown", keys);

    // ---------- scene ----------
    var THREE = window.THREE;
    if (!THREE) { view.textContent = T("no3d", "The 3D library could not load. Reload the page to try again."); current = function () { window.removeEventListener("keydown", keys); if (wide && wide.removeEventListener) wide.removeEventListener("change", syncDrawer); }; return; }
    var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 10, 8000);
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: THUMB });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    view.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, .72));
    var sun = new THREE.DirectionalLight(0xffffff, .62); sun.position.set(350, 520, 600); scene.add(sun);
    var fill = new THREE.DirectionalLight(0xffffff, .28); fill.position.set(-400, -100, -300); scene.add(fill);

    // Coloured parts with soft shading. Each part keeps its own colour; picking one fades the rest.
    var mats = [], colors = {}, VAR = { mark: "#C0392B", dark: "#2A3540", light: "#EFE7D2" };
    def.parts.forEach(function (p) { colors[p.key] = p.color || "#8A94A0"; if (/^#e8e2d0$/i.test(colors[p.key])) colors[p.key] = "#B8975A"; });   // cream parts read as white on the page; draw them a deeper sand
    var fixed = new THREE.MeshLambertMaterial({ color: 0xA9B1B8, transparent: true, opacity: .45, depthWrite: false });   // see-through supports never hide what is inside them
    // Casing drawn solid in the closed view. It sits a hair behind in depth so a part touching its face always wins.
    var solid = new THREE.MeshLambertMaterial({ color: 0x9BA4AC, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    var shells = [];
    function theme() { scene.background = THUMB ? null : new THREE.Color(css("--paper") || "#fff"); }
    var ctx = {
      THREE: THREE, scene: scene, P: window.M507Parts(THREE), fixed: fixed, ink: "#2A3540", spot: "#3F8FAE",
      // shell(obj, mode): a casing piece for the Open / Closed choice (needs `closed` in the definition). mode "both"
      // (default): drawn in c.fixed when open and solid when closed. "closed": shown only when closed (the half a cut-away
      // leaves out, a lid). "open": shown only when open (a cut-away half, water seen through a cut). Meshes in c.fixed
      // turn solid when closed; meshes in a part material keep it. Picking a part opens the casing so the part shows.
      shell: function (obj, mode) { shells.push({ o: obj, mode: mode || "both" }); return obj; },
      // fluid(obj): marks water, steam or air the movement draws itself. It is drawn as usual: hidden inside a closed
      // casing, seen where it leaves an opening. (Kept as a tag; it changes nothing on its own.)
      fluid: function (obj) { obj.userData.fluid = true; return obj; },
      mat: function (key, variant) {
        for (var i = 0; i < mats.length; i++) if (mats[i].key === key && mats[i].variant === (variant || null)) return mats[i].m;
        var m = new THREE.MeshLambertMaterial({ color: new THREE.Color(variant ? VAR[variant] : colors[key]), transparent: true, side: THREE.DoubleSide });
        mats.push({ key: key, m: m, o: 1, variant: variant || null }); return m;
      }
    };
    theme();
    if (def._values) { var plab = ctx.P.label; ctx.P.label = function (text) { var a = [].slice.call(arguments); a[0] = tv(def, text); return plab.apply(this, a); }; }   // labels drawn in the scene
    var oneSided = function () {};
    def.build(ctx);
    // Part materials are two-sided so open shells (half sections, strips) show both faces. On a closed solid that
    // only lets its hidden back faces fight a neighbour's front face where two solids touch (flicker), so closed
    // solids get a one-sided twin of their material. Geometry rebuilt every frame (userData.live) stays two-sided.
    (function () {
      var seen = {};
      function closed(g) {
        if (seen[g.uuid] !== undefined) return seen[g.uuid];
        var p = g.attributes && g.attributes.position, ix = g.index, n = ix ? ix.count : (p ? p.count : 0), edges = new Map(), ok = !!p && n >= 12;
        function key(i) { var j = ix ? ix.getX(i) : i; return Math.round(p.getX(j) * 50) + "," + Math.round(p.getY(j) * 50) + "," + Math.round(p.getZ(j) * 50); }
        for (var t = 0; ok && t + 2 < n; t += 3) {
          var a = key(t), b = key(t + 1), c = key(t + 2);
          [[a, b], [b, c], [c, a]].forEach(function (e) { if (e[0] === e[1]) return; var k = e[0] < e[1] ? e[0] + "|" + e[1] : e[1] + "|" + e[0]; edges.set(k, (edges.get(k) || 0) + 1); });
        }
        if (ok) edges.forEach(function (v) { if (v % 2) ok = false; });
        if (ok && volume(g) < 0) flip(g);   // wound inside out: drawn one-sided it would show only its far, inner faces
        return (seen[g.uuid] = ok);
      }
      function volume(g) {   // signed volume: positive when the faces look outward
        var p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, v = 0, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        function at(i, out) { var j = ix ? ix.getX(i) : i; return out.set(p.getX(j), p.getY(j), p.getZ(j)); }
        for (var t = 0; t + 2 < n; t += 3) { at(t, a); at(t + 1, b); at(t + 2, c); v += a.dot(b.cross(c)); }
        return v;
      }
      function flip(g) {     // turn every triangle round and its normals with it
        var ix = g.index, k, t, i, s;
        if (ix) { for (t = 0; t + 2 < ix.count; t += 3) { s = ix.getX(t + 1); ix.setX(t + 1, ix.getX(t + 2)); ix.setX(t + 2, s); } ix.needsUpdate = true; }
        else for (k in g.attributes) { var at = g.attributes[k], A = at.array, z = at.itemSize; for (t = 0; t + 2 < at.count; t += 3) for (i = 0; i < z; i++) { s = A[(t + 1) * z + i]; A[(t + 1) * z + i] = A[(t + 2) * z + i]; A[(t + 2) * z + i] = s; } at.needsUpdate = true; }
        var nm = g.attributes.normal; if (nm) { for (i = 0; i < nm.array.length; i++) nm.array[i] = -nm.array[i]; nm.needsUpdate = true; }
      }
      // Run after build and again every frame, because some movements swap a mesh's material in step (to turn a
      // part red, say); a swap would otherwise bring back the two-sided original.
      oneSided = function () {
        scene.traverse(function (o) {
          if (!o.isMesh || o.userData.live || !o.geometry || o.material.side !== THREE.DoubleSide) return;
          for (var i = 0; i < mats.length; i++) if (mats[i].m === o.material) {
            if (!closed(o.geometry)) return;
            var e = mats[i]; if (!e.fm) { e.fm = e.m.clone(); e.fm.side = THREE.FrontSide; }
            o.material = e.fm; return;
          }
        });
      };
      oneSided();
    })();

    var ctl = new THREE.OrbitControls(cam, renderer.domElement);
    ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = .12;
    ctl.minDistance = (def.distance && def.distance[0]) || 320; ctl.maxDistance = (def.distance && def.distance[1]) || 2400;
    ctl.target.fromArray(def.target || [0, 0, 0]);
    cam.position.fromArray(def.views[VN[0]]); ctl.update();
    var fly = null;
    function pressView(name) { VN.forEach(function (n, i) { vbtns[i].setAttribute("aria-pressed", String(n === name)); }); }
    VN.forEach(function (n, i) { vbtns[i].addEventListener("click", function () { if (drawingOn) showDrawing(false); });   // a view button brings the model back
    vbtns[i].addEventListener("click", function () { fly = (function () {   // swing round the target on a sphere instead of cutting straight through the model
      var T = ctl.target, a = new THREE.Spherical().setFromVector3(cam.position.clone().sub(T)), b = new THREE.Spherical().setFromVector3(new THREE.Vector3().fromArray(def.views[n]).sub(T));
      var dth = b.theta - a.theta; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
      return { a: a, b: b, dth: dth, t: 0 };
    })(); pressView(n); }); });
    ctl.addEventListener("start", function () { fly = null; pressView(null); camMoved = true; });
    VN.forEach(function (n, i) { if (i) vbtns[i].addEventListener("click", function () { camMoved = true; }); });
    function isDirty() {
      if (S.iso || camMoved || drawingOn || !S.playing || (def.speed !== false && S.rpm !== rpm0)) return true;
      return (def.controls || []).some(function (c) { return !(c.pauseOnInput && S.playing) && S.controls[c.id] !== c.value; });   // a slider the motion itself sweeps is not a change
    }
    resetBtn.addEventListener("click", function () {
      pbtns.forEach(function (b) { if (b.getAttribute("aria-pressed") === "true") b.click(); });
      (def.controls || []).forEach(function (c) {
        if (c.type === "range") { var e = document.getElementById(c.id); e.value = c.value; e.dispatchEvent(new Event("input")); }
        else document.getElementById(c.id + "-" + c.value).click();
      });
      var sp = document.getElementById("speed"); if (sp) { sp.value = rpm0; sp.dispatchEvent(new Event("input")); }
      setPlay(true); vbtns[0].click(); camMoved = false;
    });

    var lastW = 0, lastH = 0;
    function resize() {
      var w = view.clientWidth, hh = view.clientHeight || w;
      if (w === lastW && hh === lastH) return;   // resizing clears the canvas, so only when the size really changed
      lastW = w; lastH = hh;
      renderer.setSize(w, hh, false); cam.aspect = w / hh;
      cam.fov = 34 * Math.min(1.7, Math.max(.95, 1.3 / cam.aspect));      // keep the model in frame on tall phone stages
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);   // draw again at once, or the cleared canvas shows as a black flash until the next frame
    }
    var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(view); else window.addEventListener("resize", resize);
    resize();
    var mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-look"] });
    var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    if (mq && mq.addEventListener) mq.addEventListener("change", theme);
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlay(false);

    var last = null, raf = 0, alive = true;
    function tick(ts) {
      if (!alive) return;
      if (last === null) last = ts;
      var dt = Math.min(.05, (ts - last) / 1000); last = ts;
      S.w = S.playing ? S.rpm * 2 * Math.PI / 60 : 0;
      def.step(ctx, dt, S); summary();
      if (shells.length) {
        var shut = S.controls["case"] === "closed" && !S.iso;
        shells.forEach(function (sh) {
          sh.o.traverse(function (m) {
            if (sh.mode === "closed") m.visible = shut; else if (sh.mode === "open") m.visible = !shut;
            if (m.isMesh && (m.material === fixed || m.material === solid)) m.material = shut ? solid : fixed;
          });
        });
      }
      var dirty = isDirty(); if (resetBtn.disabled === dirty) resetBtn.disabled = !dirty;
      mats.forEach(function (e) {
        var picked = S.iso === e.key, t = (S.iso && !picked) ? .1 : 1, extra = def.opacity ? def.opacity(e.key, S) : 1;
        t *= (extra === undefined ? 1 : extra);
        var k = Math.min(1, dt * 9);
        e.o += (t - e.o) * k; e.m.opacity = e.o; e.m.depthWrite = e.o > .6;
        e.m.transparent = e.o < .999;   // solid parts draw in the solid pass, so sorting against see-through parts cannot make them blink
        if (e.fm) { e.fm.opacity = e.m.opacity; e.fm.depthWrite = e.m.depthWrite; e.fm.transparent = e.m.transparent; }
      });
      if (fly) {
        fly.t = Math.min(1, fly.t + dt / .9);
        var q = fly.t < .5 ? 4 * fly.t * fly.t * fly.t : 1 - Math.pow(-2 * fly.t + 2, 3) / 2;   // ease in and out
        var sp = new THREE.Spherical(fly.a.radius + (fly.b.radius - fly.a.radius) * q, fly.a.phi + (fly.b.phi - fly.a.phi) * q, fly.a.theta + fly.dth * q);
        sp.makeSafe(); cam.position.setFromSpherical(sp).add(ctl.target);
        if (fly.t >= 1) fly = null;
      }
      oneSided(); ctl.update(); if (!drawingOn) renderer.render(scene, cam);   // hidden under the engraving: keep moving, skip drawing
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    current = function () {
      alive = false; cancelAnimationFrame(raf); window.removeEventListener("keydown", keys);
      if (ro) ro.disconnect(); else window.removeEventListener("resize", resize);
      mo.disconnect(); if (mq && mq.removeEventListener) mq.removeEventListener("change", theme);
      if (wide && wide.removeEventListener) wide.removeEventListener("change", syncDrawer);
      ctl.dispose(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss();
    };
  }
})();
