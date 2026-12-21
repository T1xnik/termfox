// TermFox — терминальный интерфейс и «нири-подобное» листание вкладок.
// Загружается fx-autoconfig (chrome/JS/*.uc.js) в каждое окно браузера.
(function () {
  "use strict";

  if (window.__termfoxLoaded) return;
  window.__termfoxLoaded = true;

  const Svc = window.Services || ChromeUtils.importESModule("resource://gre/modules/Services.sys.mjs").Services;
  const XHTML = "http://www.w3.org/1999/xhtml";
  const XUL = "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul";
  const DDG = "https://duckduckgo.com/?q=";

  // ------------------------------------------------------------------ лог
  function tfLog(...args) {
    try {
      if (!Svc.prefs.getBoolPref("termfox.debug", false)) return;
      const prof = Svc.dirsvc.get("ProfD", Ci.nsIFile).path;
      const line = "[" + new Date().toISOString().slice(11, 23) + "] " +
        args.map(a => (typeof a === "string" ? a : (() => { try { return JSON.stringify(a); } catch (e) { return String(a); } })())).join(" ") + "\n";
      const f = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      f.initWithPath(prof);
      f.append("termfox.log");
      const fo = Cc["@mozilla.org/network/file-output-stream;1"].createInstance(Ci.nsIFileOutputStream);
      fo.init(f, 0x02 | 0x08 | 0x10, 0o644, 0); // WRONLY | CREATE | APPEND
      const conv = Cc["@mozilla.org/intl/converter-output-stream;1"].createInstance(Ci.nsIConverterOutputStream);
      conv.init(fo, "UTF-8");
      conv.writeString(line);
      conv.close();
      fo.close();
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ DOM-хелпер
  function h(tag, attrs, ...children) {
    const el = document.createElementNS(XHTML, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        if (k === "class") el.className = attrs[k];
        else if (k === "text") el.textContent = attrs[k];
        else el.setAttribute(k, attrs[k]);
      }
    }
    for (const c of children) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }
  const root = document.documentElement;
  const sysPrincipal = () => Svc.scriptSecurityManager.getSystemPrincipal();
  const tfTabs = () => Array.from(gBrowser.tabs || []);

  // ------------------------------------------------------------------ тема
  const THEMES = ["green", "amber", "ice", "violet"];
  function applyTheme(name) {
    let t = String(name || "").trim().toLowerCase();
    if (!t) {
      const cur = root.getAttribute("data-tf-theme") || "green";
      t = THEMES[(Math.max(0, THEMES.indexOf(cur)) + 1) % THEMES.length];
    }
    if (t === "phosphor" || t === "default" || t === "emerald") t = "green";
    if (!THEMES.includes(t)) return "неизвестная тема: " + t + " (green, amber, ice, violet)";
    if (t === "green") root.removeAttribute("data-tf-theme");
    else root.setAttribute("data-tf-theme", t);
    try { Svc.prefs.setStringPref("termfox.theme", t); } catch (e) {}
    tfLog("theme", t);
    return "тема: " + t;
  }
  try { applyTheme(Svc.prefs.getStringPref("termfox.theme", "green")); } catch (e) {}

  // ================================================================== HUD / статусная строка
  const hud = h("div", { id: "tf-hud" });
  let hudTimer = 0;
  function hudShow(idxText, text) {
    hud.textContent = "";
    if (idxText) hud.appendChild(h("span", { class: "tf-hud-idx", text: idxText }));
    hud.appendChild(h("span", { text: text }));
    hud.classList.add("tf-show");
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => hud.classList.remove("tf-show"), 1500);
  }
  function toast(text) { if (text) hudShow("", text); }

  // ---------- верхняя полоса окна: заголовок терминала ----------
  const tbMark = h("span", { class: "tf-tb-mark", text: "▍TERMFOX" });
  const tbDot1 = h("span", { class: "tf-tb-dot", text: "│" });
  const tbTitle = h("span", { class: "tf-tb-title", text: "" });
  const tbUrl = h("span", { class: "tf-tb-url", text: "" });
  const topbar = h("div", { id: "tf-topbar" }, tbMark, tbDot1, tbTitle, tbUrl);
  topbar.addEventListener("dblclick", (e) => {
    e.preventDefault();
    try {
      if (window.windowState === window.STATE_MAXIMIZED) window.restore();
      else window.maximize();
    } catch (err) {}
  });
  topbar.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    try { document.getElementById("toolbar-context-menu") || document.getElementById("tabContextMenu"); } catch (err) {}
  });

  const statusEl = h("div", { id: "tf-status" });
  const sMode = h("span", { class: "tf-s-mode", text: " TERMFOX " });
  const sIdx = h("span", { class: "tf-s-idx", text: "01" });
  const sSep1 = h("span", { class: "tf-s-sep", text: "/" });
  const sTotal = h("span", { class: "tf-s-total", text: "01" });
  const sTitle = h("span", { class: "tf-s-title", text: "" });
  const sTab = h("span", { class: "tf-s-seg tf-s-tab" }, sIdx, sSep1, sTotal, h("span", { class: "tf-s-sep", text: "  ·  " }), sTitle);
  const sSpacer = h("span", { class: "tf-s-spacer" });
  const sUrl = h("span", { class: "tf-s-seg tf-s-url", text: "" });
  const sZoom = h("span", { class: "tf-s-seg tf-s-zoom", text: "100%" });
  const sClock = h("span", { class: "tf-s-seg tf-s-clock", text: "--:--" });
  statusEl.append(sMode, sTab, sSpacer, sUrl, sZoom, sClock);

  const pad2 = n => String(n).padStart(2, "0");

  function getZoomPct() {
    try {
      const b = gBrowser.selectedBrowser;
      const zm = window.ZoomManager;
      if (zm && typeof zm.getZoomForBrowser === "function") {
        const z = zm.getZoomForBrowser(b);
        if (typeof z === "number" && z > 0) return Math.round(z * 100);
      }
      if (typeof b.fullZoom === "number" && b.fullZoom > 0) return Math.round(b.fullZoom * 100);
    } catch (e) {}
    return 100;
  }

  function updateStatus() {
    try {
      const tabs = tfTabs();
      const tab = gBrowser.selectedTab;
      const i = tabs ? tabs.indexOf(tab) : 0;
      sIdx.textContent = pad2(i + 1);
      sTotal.textContent = pad2(tabs ? tabs.length : 1);
      let title = "";
      try { title = tab.label || ""; } catch (e) {}
      if (!title) title = "Новая вкладка";
      sTitle.textContent = title;
      tbTitle.textContent = title;
      let url = "";
      try { url = gBrowser.currentURI ? gBrowser.currentURI.spec : ""; } catch (e) {}
      if (url === "about:newtab" || url === "about:home") url = "";
      tbUrl.textContent = url ? "— " + url : "";
      sUrl.textContent = url;
      sUrl.style.display = url ? "" : "none";
      sZoom.textContent = getZoomPct() + "%";
      const d = new Date();
      sClock.textContent = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
      statusEl.title = "";
    } catch (e) { tfLog("updateStatus error", String(e)); }
  }
  function tickClock() {
    try {
      const d = new Date();
      sClock.textContent = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    } catch (e) {}
  }

  // ================================================================== Команды
  let history = [];
  try { history = JSON.parse(Svc.prefs.getStringPref("termfox.history", "[]")) || []; } catch (e) { history = []; }
  function saveHistory() {
    try { Svc.prefs.setStringPref("termfox.history", JSON.stringify(history.slice(-80))); } catch (e) {}
  }
  function pushHistory(line) {
    if (!line) return;
    history = history.filter(x => x !== line).concat([line]);
    if (history.length > 80) history = history.slice(-80);
    saveHistory();
  }

  function looksLikeURL(t) {
    if (/\s/.test(t)) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return true;
    if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(t)) return true;
    if (/^[^\s\/]+\.[a-zа-яё]{2,}(:\d+)?(\/.*)?$/i.test(t)) return true;
    return false;
  }
  function toURL(t) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
    if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(t)) return "http://" + t;
    return "https://" + t;
  }
  function loadInCurrentTab(text) {
    const t = String(text || "").trim();
    if (!t) return "";
    let url;
    if (looksLikeURL(t)) url = toURL(t);
    else url = DDG + encodeURIComponent(t);
    gBrowser.fixupAndLoadURIString(url, { triggeringPrincipal: sysPrincipal() });
    return url;
  }
  function selectTabIndex(i) {
    const tabs = tfTabs();
    if (!tabs || !tabs.length) return false;
    i = Math.max(0, Math.min(tabs.length - 1, i));
    if (tabs[i] === gBrowser.selectedTab) return true;
    pendingDir = i > tabs.indexOf(gBrowser.selectedTab) ? "next" : "prev";
    gBrowser.selectedTab = tabs[i];
    pendingDir = null;
    return true;
  }

  const COMMANDS = [
    {
      name: "help", aliases: ["h", "?", "помощь"], args: "", desc: "показать список команд",
      run() { return { help: true }; },
    },
    {
      name: "open", aliases: ["o", "go", "открой"], args: "<url | запрос>", desc: "открыть сайт или найти в DuckDuckGo в текущей вкладке",
      run(arg) { if (!arg) return "использование: open <url | запрос>"; loadInCurrentTab(arg); return ""; },
    },
    {
      name: "search", aliases: ["s", "ddg", "найди"], args: "<запрос>", desc: "поиск в DuckDuckGo",
      run(arg) {
        if (!arg) return "использование: search <запрос>";
        gBrowser.fixupAndLoadURIString(DDG + encodeURIComponent(arg), { triggeringPrincipal: sysPrincipal() });
        return "";
      },
    },
    {
      name: "newtab", aliases: ["t", "tabnew", "tabe", "nt"], args: "[url | запрос]", desc: "открыть новую вкладку (с сайтом или поиском)",
      run(arg) {
        try { if (typeof BrowserOpenTab === "function") BrowserOpenTab(); else gBrowser.selectedTab = gBrowser.addTab("about:newtab", { triggeringPrincipal: sysPrincipal() }); }
        catch (e) { gBrowser.selectedTab = gBrowser.addTab("about:newtab", { triggeringPrincipal: sysPrincipal() }); }
        if (arg) loadInCurrentTab(arg);
        return "";
      },
    },
    {
      name: "next", aliases: ["n", "вперёд", "вперед"], args: "", desc: "следующая вкладка (как листание в niri)  ·  Alt+J",
      run() { switchTab(1); return ""; },
    },
    {
      name: "prev", aliases: ["p", "назад-вкладка"], args: "", desc: "предыдущая вкладка  ·  Alt+K",
      run() { switchTab(-1); return ""; },
    },
    {
      name: "tab", aliases: ["goto", "g"], args: "<номер | текст>", desc: "перейти к вкладке по номеру или названию",
      run(arg) {
        if (!arg) return "использование: tab <номер | текст>";
        const tabs = tfTabs();
        if (/^\d+$/.test(arg)) {
          const i = parseInt(arg, 10) - 1;
          if (i < 0 || i >= tabs.length) return "нет вкладки " + arg + " (всего " + tabs.length + ")";
          selectTabIndex(i);
          return "";
        }
        const q = arg.toLowerCase();
        const i = tabs.findIndex(t => {
          let u = "";
          try { u = t.linkedBrowser.currentURI.spec; } catch (e) {}
          return (t.label || "").toLowerCase().includes(q) || u.toLowerCase().includes(q);
        });
        if (i < 0) return "вкладка не найдена: " + arg;
        selectTabIndex(i);
        return "";
      },
    },
    {
      name: "close", aliases: ["q", "tabclose", "bc", "закрой"], args: "", desc: "закрыть текущую вкладку",
      run() { gBrowser.removeCurrentTab({ animate: false }); return ""; },
    },
    {
      name: "back", aliases: ["b"], args: "", desc: "назад по истории",
      run() { try { gBrowser.goBack(); } catch (e) { window.BrowserBack(); } return ""; },
    },
    {
      name: "forward", aliases: ["fw"], args: "", desc: "вперёд по истории",
      run() { try { gBrowser.goForward(); } catch (e) { window.BrowserForward(); } return ""; },
    },
    {
      name: "reload", aliases: ["r", "rl"], args: "", desc: "обновить страницу",
      run() { try { if (typeof BrowserReload === "function") BrowserReload(); else gBrowser.reload(); } catch (e) {} return ""; },
    },
    {
      name: "stop", aliases: [], args: "", desc: "остановить загрузку",
      run() { try { if (typeof BrowserStop === "function") BrowserStop(); else gBrowser.stop(); } catch (e) {} return ""; },
    },
    {
      name: "home", aliases: [], args: "", desc: "домашняя страница",
      run() { try { if (typeof BrowserHome === "function") BrowserHome(); else loadInCurrentTab("about:newtab"); } catch (e) {} return ""; },
    },
    {
      name: "find", aliases: ["/", "f"], args: "<текст>", desc: "поиск по тексту страницы (Ctrl+F)",
      run(arg) {
        if (!arg) { try { goDoCommand("cmd_find"); } catch (e) {} return ""; }
        (async () => {
          try {
            const fb = await gBrowser.getFindBar();
            if (!fb) return;
            fb._findField.value = arg;
            if (typeof fb.startFind === "function") fb.startFind(fb.FIND_TYPE_SEARCH);
            else if (typeof fb._find === "function") fb._find(arg);
          } catch (e) { tfLog("find error", String(e)); }
        })();
        return "поиск: " + arg;
      },
    },
    {
      name: "zoom", aliases: ["z"], args: "<in | out | reset | 100%>", desc: "масштаб страницы",
      run(arg) {
        const a = (arg || "reset").toLowerCase();
        try {
          if (a === "in" || a === "+" || a === "enlarge") { if (window.FullZoom && FullZoom.enlarge) FullZoom.enlarge(); else gBrowser.selectedBrowser.fullZoom = getZoomPct() / 100 + 0.1; }
          else if (a === "out" || a === "-" || a === "reduce") { if (window.FullZoom && FullZoom.reduce) FullZoom.reduce(); else gBrowser.selectedBrowser.fullZoom = Math.max(0.3, getZoomPct() / 100 - 0.1); }
          else if (a === "reset" || a === "0" || a === "100" || a === "100%") { if (window.FullZoom && FullZoom.reset) FullZoom.reset(); else gBrowser.selectedBrowser.fullZoom = 1; }
          else if (/^\d{2,3}%?$/.test(a)) {
            const v = parseInt(a, 10) / 100;
            const zm = window.ZoomManager;
            if (zm && typeof zm.setZoomForBrowser === "function") zm.setZoomForBrowser(gBrowser.selectedBrowser, v);
            else gBrowser.selectedBrowser.fullZoom = v;
          } else return "использование: zoom <in | out | reset | 100%>";
        } catch (e) { tfLog("zoom error", String(e)); return "не удалось изменить масштаб"; }
        setTimeout(updateStatus, 120);
        return "";
      },
    },
    {
      name: "fullscreen", aliases: ["fs"], args: "", desc: "полноэкранный режим",
      run() { window.fullScreen = !window.fullScreen; return ""; },
    },
    {
      name: "mute", aliases: ["m"], args: "", desc: "выключить / включить звук вкладки",
      run() {
        const t = gBrowser.selectedTab;
        try { t.toggleMuteAudio(); } catch (e) { return "не удалось переключить звук"; }
        setTimeout(() => { try { toast(t.muted ? "звук вкладки выключен" : "звук вкладки включён"); } catch (e) {} }, 150);
        return "";
      },
    },
    {
      name: "pin", aliases: [], args: "", desc: "закрепить / открепить вкладку",
      run() {
        const t = gBrowser.selectedTab;
        try { if (t.pinned) gBrowser.unpinTab(t); else gBrowser.pinTab(t); } catch (e) {}
        return "";
      },
    },
    {
      name: "copy", aliases: ["y", "url", "copyurl"], args: "", desc: "скопировать адрес страницы в буфер обмена",
      run() {
        let spec = "";
        try { spec = gBrowser.currentURI.spec; } catch (e) {}
        if (!spec) return "нечего копировать";
        try { Svc.clipboard.copyString(spec, window); } catch (e) { return "не удалось скопировать"; }
        return "скопировано: " + spec;
      },
    },
    {
      name: "theme", aliases: ["th", "цвет"], args: "[green | amber | ice | violet]", desc: "сменить цветовую схему терминала",
      run(arg) { return applyTheme(arg); },
    },
    {
      name: "prefs", aliases: ["settings", "настройки"], args: "", desc: "открыть настройки Firefox",
      run() { gBrowser.fixupAndLoadURIString("about:preferences", { triggeringPrincipal: sysPrincipal() }); return ""; },
    },
    {
      name: "addons", aliases: ["ext"], args: "", desc: "открыть страницу дополнений",
      run() { gBrowser.fixupAndLoadURIString("about:addons", { triggeringPrincipal: sysPrincipal() }); return ""; },
    },
    {
      name: "downloads", aliases: ["dl"], args: "", desc: "открыть загрузки",
      run() { gBrowser.fixupAndLoadURIString("about:downloads", { triggeringPrincipal: sysPrincipal() }); return ""; },
    },
    {
      name: "about", aliases: [], args: "<страница>", desc: "открыть служебную страницу about:*",
      run(arg) { if (!arg) return "использование: about <страница>  (например: about newtab)"; gBrowser.fixupAndLoadURIString("about:" + arg.replace(/^about:/, ""), { triggeringPrincipal: sysPrincipal() }); return ""; },
    },
    {
      name: "clear", aliases: ["cls"], args: "", desc: "очистить историю команд",
      run() { history = []; saveHistory(); return "история команд очищена"; },
    },
    {
      name: "quit", aliases: ["exit", "qa"], args: "", desc: "закрыть браузер",
      run() {
        setTimeout(() => {
          try { if (typeof goQuitApplication === "function") goQuitApplication(); else Svc.startup.quit(Ci.nsIAppStartup.eAttemptQuit); }
          catch (e) { try { Svc.startup.quit(Ci.nsIAppStartup.eAttemptQuit); } catch (e2) {} }
        }, 150);
        return "";
      },
    },
  ];

  function findCommand(name) {
    const n = String(name || "").toLowerCase();
    return COMMANDS.find(c => c.name === n || (c.aliases || []).includes(n)) || null;
  }

  // ================================================================== Палитра команд (Ctrl+K)
  const cmdPrompt = h("span", { id: "tf-cmd-prompt", text: ":" });
  const cmdInput = h("input", {
    id: "tf-cmd-input", type: "text", spellcheck: "false", autocomplete: "off", placeholder: "команда…   help — список команд",
  });
  const cmdKind = h("span", { id: "tf-cmd-kind", text: "cmd" });
  const cmdList = h("div", { id: "tf-cmd-list" });
  const cmdBody = h("div", { id: "tf-cmd-body" }, cmdList);
  const cmdFoot = h("div", { id: "tf-cmd-foot" },
    h("span", null,
      h("span", { class: "tf-k", text: "Tab" }), " дополнить  ·  ",
      h("span", { class: "tf-k", text: "↑↓" }), " выбрать  ·  ",
      h("span", { class: "tf-k", text: "Enter" }), " выполнить  ·  ",
      h("span", { class: "tf-k", text: "Esc" }), " закрыть"),
    h("span", null, h("span", { class: "tf-k", text: "Alt+J/K" }), " — листать вкладки")
  );
  const cmdBox = h("div", { id: "tf-cmd-box" }, h("div", { id: "tf-cmd-head" }, cmdPrompt, cmdInput, cmdKind), cmdBody, cmdFoot);
  const cmdEl = h("div", { id: "tf-cmd" }, cmdBox);

  let cmdVisible = false;
  let cmdItems = [];      // видимые команды
  let cmdSel = -1;        // выбранный индекс в cmdItems
  let cmdHistoryPos = -1; // позиция в истории (для ArrowUp при пустом поле)

  function cmdIsOpen() { return cmdVisible; }

  function cmdRenderList() {
    const raw = cmdInput.value.replace(/^\s*:?\s*/, "");
    const first = raw.split(/\s+/)[0] || "";
    const hasArg = /\s/.test(raw.trim());
    const q = first.toLowerCase();
    let items;
    if (!q) items = COMMANDS.slice();
    else if (hasArg) {
      const c = findCommand(first);
      items = c ? [c] : [];
    } else {
      items = COMMANDS.filter(c => c.name.startsWith(q) || (c.aliases || []).some(a => a.startsWith(q)));
      // сначала точные/начинающиеся по имени
      items.sort((a, b) => (b.name.startsWith(q) ? 1 : 0) - (a.name.startsWith(q) ? 1 : 0));
    }
    cmdItems = items;
    if (cmdSel >= cmdItems.length) cmdSel = cmdItems.length - 1;
    cmdList.textContent = "";
    if (!cmdItems.length) {
      cmdKind.textContent = "cmd";
      cmdBody.classList.add("tf-empty");
      cmdBody.textContent = q ? "ничего не найдено — Enter выполнит как есть…" : "пусто";
      return;
    }
    cmdBody.classList.remove("tf-empty");
    if (cmdBody.firstChild !== cmdList) { cmdBody.textContent = ""; cmdBody.appendChild(cmdList); }
    cmdItems.forEach((c, i) => {
      const row = h("div", { class: "tf-cmd-item" + (i === cmdSel ? " tf-sel" : ""), "data-i": String(i) },
        h("span", { class: "tf-cmd-key", text: ":" + c.name }),
        h("span", { class: "tf-cmd-args", text: c.args || "" }),
        h("span", { class: "tf-cmd-desc", text: c.desc || "" }));
      cmdList.appendChild(row);
    });
  }

  function cmdOpen(initialText) {
    if (cmdVisible) { cmdInput.focus(); return; }
    cmdVisible = true;
    cmdSel = -1;
    cmdHistoryPos = -1;
    cmdInput.value = initialText || "";
    cmdEl.classList.add("tf-open");
    cmdRenderList();
    setTimeout(() => { try { cmdInput.focus(); cmdInput.select(); } catch (e) {} }, 0);
    tfLog("cmd open");
  }

  function cmdClose() {
    if (!cmdVisible) return;
    cmdVisible = false;
    cmdEl.classList.remove("tf-open");
    cmdInput.blur();
    tfLog("cmd close");
  }

  function cmdComplete() {
    if (!cmdItems.length) return;
    if (cmdSel < 0 || cmdSel >= cmdItems.length) cmdSel = 0;
    const c = cmdItems[cmdSel];
    cmdInput.value = ":" + c.name + " ";
    cmdSel = -1;
    cmdRenderList();
  }

  function cmdMoveSel(delta) {
    if (!cmdItems.length) return;
    if (cmdSel < 0) cmdSel = delta > 0 ? 0 : cmdItems.length - 1;
    else cmdSel = (cmdSel + delta + cmdItems.length) % cmdItems.length;
    cmdRenderList();
    const selEl = cmdList.querySelector(".tf-sel");
    if (selEl && selEl.scrollIntoView) selEl.scrollIntoView({ block: "nearest" });
  }

  async function execLine(line) {
    let text = String(line || "").trim();
    if (text.startsWith(":")) text = text.slice(1).trim();
    if (!text) return;
    pushHistory(text);
    const m = text.match(/^(\S+)(?:\s+([\s\S]*))?$/);
    const name = m[1].toLowerCase();
    const arg = (m[2] || "").trim();
    const cmd = findCommand(name);
    tfLog("exec", text);
    if (!cmd) { toast("неизвестная команда: " + name + "  ·  help — список"); return; }
    try {
      const res = await cmd.run(arg);
      if (res && res.help) { cmdOpen(""); setTimeout(() => { cmdSel = -1; cmdRenderList(); }, 0); return; }
      if (typeof res === "string" && res) toast(res);
    } catch (err) {
      tfLog("cmd error", name, String(err), err && err.stack ? String(err.stack) : "");
      toast("ошибка: " + (err && err.message ? err.message : err));
    }
  }

  async function cmdSubmit() {
    let text = cmdInput.value.trim();
    if (!text && cmdSel >= 0 && cmdSel < cmdItems.length) text = cmdItems[cmdSel].name;
    if (!text) { cmdClose(); return; }
    if (text.startsWith(":")) text = text.slice(1).trim();
    cmdClose();
    await execLine(text);
  }

  cmdInput.addEventListener("input", () => {
    cmdSel = -1;
    cmdHistoryPos = -1;
    cmdRenderList();
  });
  cmdInput.addEventListener("keydown", (e) => {
    const key = e.key;
    if (key === "Escape") { e.preventDefault(); e.stopPropagation(); cmdClose(); return; }
    if (key === "Enter") { e.preventDefault(); e.stopPropagation(); cmdSubmit(); return; }
    if (key === "Tab") { e.preventDefault(); e.stopPropagation(); cmdComplete(); return; }
    if (key === "ArrowDown") {
      e.preventDefault(); e.stopPropagation();
      if (cmdInput.value === "" && cmdHistoryPos !== 0) {
        // навигация по истории: вниз — к более новым
        if (cmdHistoryPos === -1) return;
        cmdHistoryPos++;
        if (cmdHistoryPos >= history.length) { cmdHistoryPos = -1; cmdInput.value = ""; }
        else cmdInput.value = history[cmdHistoryPos];
        cmdSel = -1; cmdRenderList(); return;
      }
      cmdMoveSel(1); return;
    }
    if (key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      if (cmdInput.value === "" && history.length) {
        if (cmdHistoryPos === -1) cmdHistoryPos = history.length;
        cmdHistoryPos = Math.max(0, cmdHistoryPos - 1);
        cmdInput.value = history[cmdHistoryPos];
        cmdSel = -1; cmdRenderList(); return;
      }
      cmdMoveSel(-1); return;
    }
    // не даём клавишам уходить в браузер (кроме служебных с модификаторами)
    if (!e.ctrlKey && !e.altKey && !e.metaKey) e.stopPropagation();
  });
  // клики по списку
  cmdList.addEventListener("mousedown", (e) => {
    const row = e.target && e.target.closest ? e.target.closest(".tf-cmd-item") : null;
    if (!row) return;
    e.preventDefault();
    const i = parseInt(row.getAttribute("data-i"), 10);
    if (!(i >= 0 && i < cmdItems.length)) return;
    const c = cmdItems[i];
    const raw = cmdInput.value.replace(/^\s*:?\s*/, "").trim();
    if (/\s/.test(raw)) { cmdSubmit(); return; }
    if (raw.toLowerCase() === c.name || raw === "") { cmdClose(); execLine(c.name); return; }
    cmdInput.value = ":" + c.name + " ";
    cmdSel = -1; cmdRenderList(); cmdInput.focus();
  });
  cmdEl.addEventListener("mousedown", (e) => {
    if (e.target === cmdEl) { e.preventDefault(); cmdClose(); }
  });
  cmdEl.addEventListener("contextmenu", (e) => { e.preventDefault(); e.stopPropagation(); });

  // ================================================================== Niri-листание вкладок
  let pendingDir = null;   // "next" | "prev" — задаётся при переключении по клавише/команде
  let lastTabIdx = 0;
  let niriEnabled = true;
  try { niriEnabled = Svc.prefs.getBoolPref("termfox.niri", true); } catch (e) {}

  function playNiriAnim(tab, dir) {
    if (!niriEnabled || !dir) return;
    try {
      const browser = gBrowser.getBrowserForTab(tab);
      const panel = browser && (browser.closest(".browserSidebarContainer") || browser.parentElement);
      if (!panel) { tfLog("niri: no panel"); return; }
      panel.removeAttribute("data-tf-niri");
      // перезапуск CSS-анимации
      void panel.getBoundingClientRect();
      panel.setAttribute("data-tf-niri", dir);
      const clear = () => panel.removeAttribute("data-tf-niri");
      panel.addEventListener("animationend", clear, { once: true });
      setTimeout(clear, 900);
      setTimeout(() => {
        try {
          const cs = getComputedStyle(panel);
          const anims = panel.getAnimations ? panel.getAnimations() : [];
          tfLog("niri anim", panel.tagName, String(panel.className).slice(0, 40), "name=" + cs.animationName, "dur=" + cs.animationDuration, "anims=" + anims.length +
            (anims[0] ? " state=" + anims[0].playState + " t=" + Math.round(anims[0].currentTime || 0) : ""));
        } catch (e) {}
      }, 90);
    } catch (e) { tfLog("niri error", String(e)); }
  }

  function switchTab(delta) {
    const tabs = tfTabs();
    const n = tabs ? tabs.length : 0;
    if (n < 2) { toast("открыта одна вкладка"); return; }
    const cur = tabs.indexOf(gBrowser.selectedTab);
    const next = (cur + delta + n) % n;
    pendingDir = delta > 0 ? "next" : "prev";
    gBrowser.selectedTab = tabs[next];
    // если по какой-то причине событие не сработало синхронно — сбрасываем
    setTimeout(() => { pendingDir = null; }, 0);
  }

  // ================================================================== обработчики вкладок
  function onTabSelect() {
    try {
      const tabs = tfTabs();
      const tab = gBrowser.selectedTab;
      const idx = tabs ? tabs.indexOf(tab) : 0;
      let dir = pendingDir;
      if (!dir && idx !== lastTabIdx) dir = idx > lastTabIdx ? "next" : "prev";
      lastTabIdx = idx;
      tfLog("TabSelect", idx, "dir", dir);
      if (dir) {
        playNiriAnim(tab, dir);
        hudShow(pad2(idx + 1) + "/" + pad2(tabs.length), tab.label || "Новая вкладка");
      }
      updateStatus();
    } catch (e) { tfLog("TabSelect error", String(e)); }
  }

  // ================================================================== горячие клавиши
  // XUL <key key="j"> сравнивает символ с event.key, поэтому для русской раскладки
  // добавляем дубли с кириллическими буквами на тех же физических клавишах (J→о, K→л).
  function addKey(id, attrs, fn) {
    try {
      const k = document.createXULElement ? document.createXULElement("key") : document.createElementNS(XUL, "key");
      k.id = id;
      for (const a of Object.keys(attrs)) k.setAttribute(a, attrs[a]);
      k.addEventListener("command", (ev) => {
        try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
        fn(ev);
      });
      return k;
    } catch (e) { tfLog("addKey error", id, String(e)); return null; }
  }

  function setupKeys() {
    const keyset = document.getElementById("mainKeyset");
    if (!keyset) { tfLog("no mainKeyset"); return; }
    // освобождаем Ctrl+K у встроенного поиска
    for (const kid of ["key_search", "key_search2"]) {
      const el = document.getElementById(kid);
      if (el) {
        try { el.removeAttribute("data-l10n-id"); el.setAttribute("key", "VK_F24"); } catch (e) {}
      }
    }
    const onNext = () => switchTab(1);
    const onPrev = () => switchTab(-1);
    const onMoveNext = () => moveTab(1);
    const onMovePrev = () => moveTab(-1);
    const defs = [
      ["tf-key-cmd", { key: "k", modifiers: "accel" }, () => { cmdVisible ? cmdClose() : cmdOpen(""); }],
      ["tf-key-next", { key: "j", modifiers: "alt" }, onNext],
      ["tf-key-next-ru", { key: "о", modifiers: "alt" }, onNext],
      ["tf-key-prev", { key: "k", modifiers: "alt" }, onPrev],
      ["tf-key-prev-ru", { key: "л", modifiers: "alt" }, onPrev],
      ["tf-key-move-next", { key: "j", modifiers: "alt,shift" }, onMoveNext],
      ["tf-key-move-next-ru", { key: "о", modifiers: "alt,shift" }, onMoveNext],
      ["tf-key-move-prev", { key: "k", modifiers: "alt,shift" }, onMovePrev],
      ["tf-key-move-prev-ru", { key: "л", modifiers: "alt,shift" }, onMovePrev],
    ];
    for (const [id, attrs, fn] of defs) {
      const k = addKey(id, attrs, fn);
      if (k) keyset.appendChild(k);
    }
    tfLog("keys added");
  }

  // резервный обработчик для ситуации, когда фокус внутри интерфейса браузера (chrome),
  // а не на странице: срабатывает по физическому коду клавиши (e.code), независимо от раскладки
  function onChromeKeydown(e) {
    try {
      if (e.key === "Escape" && cmdVisible) { e.preventDefault(); e.stopPropagation(); cmdClose(); return; }
      const code = e.code;
      const inCmd = e.target && e.target.closest && e.target.closest("#tf-cmd");
      if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && code === "KeyK") {
        if (inCmd) return;
        e.preventDefault(); e.stopPropagation();
        cmdVisible ? cmdClose() : cmdOpen("");
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !inCmd && (code === "KeyJ" || code === "KeyK")) {
        e.preventDefault(); e.stopPropagation();
        const dir = code === "KeyJ" ? 1 : -1;
        if (e.shiftKey) moveTab(dir); else switchTab(dir);
      }
    } catch (err) {}
  }

  // Alt+Shift+J/K — переставить текущую вкладку в списке (влево/вправо)
  function moveTab(delta) {
    try {
      const tab = gBrowser.selectedTab;
      const tabs = tfTabs();
      const cur = tabs.indexOf(tab);
      const to = cur + delta;
      if (to < 0 || to >= tabs.length) { toast("вкладка уже на краю"); return; }
      gBrowser.moveTabTo(tab, { tabIndex: to });
      tfLog("moveTab", cur, "->", to);
      hudShow("⇄", "вкладка " + pad2(to + 1));
      updateStatus();
    } catch (e) { tfLog("moveTab error", String(e)); }
  }

  // ================================================================== поиск по умолчанию — DuckDuckGo
  async function ensureDuckDuckGo() {
    try {
      const { SearchService } = ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs");
      if (!SearchService) { tfLog("DDG: no SearchService"); return; }
      try {
        const p = SearchService.promiseInitialized || (SearchService.init && SearchService.init());
        if (p && typeof p.then === "function") await p;
      } catch (e) { tfLog("DDG init wait", String(e)); }
      let eng = SearchService.getEngineByName("DuckDuckGo");
      if (!eng && SearchService.getEngineByAlias) {
        for (const al of ["ddg", "duckduckgo"]) {
          try { eng = await Promise.resolve(SearchService.getEngineByAlias(al)); } catch (e) {}
          if (eng) break;
        }
      }
      if (!eng) {
        try {
          const all = await SearchService.getEngines();
          eng = all.find(x => /duckduckgo/i.test(x.name || "") || (x.aliases || []).some(a => /ddg|duckduckgo/i.test(a))) || null;
        } catch (e) {}
      }
      if (!eng) { tfLog("DDG engine not found"); return; }
      const reason = SearchService.CHANGE_REASON ? SearchService.CHANGE_REASON.USER : "user";
      const cur = await SearchService.getDefault();
      if (!cur || cur.name !== "DuckDuckGo") {
        await SearchService.setDefault(eng, reason);
        tfLog("DDG set as default");
      } else {
        tfLog("DDG already default");
      }
      // движок по умолчанию для приватных окон — тоже DDG
      try {
        const pcur = await SearchService.getDefaultPrivate();
        if (!pcur || pcur.name !== "DuckDuckGo") await SearchService.setDefaultPrivate(eng, reason);
      } catch (e) { tfLog("private default skip", String(e)); }
    } catch (e) { tfLog("ensureDDG error", String(e)); }
  }

  // ================================================================== запуск
  function init() {
    // кнопки окна переносим в корень документа, чтобы они были поверх #tf-topbar
    try {
      const btns = document.querySelector(".titlebar-buttonbox-container");
      if (btns && btns.parentNode !== root) root.appendChild(btns);
    } catch (e) { tfLog("btns move error", String(e)); }
    root.appendChild(topbar);
    root.appendChild(cmdEl);
    root.appendChild(hud);
    root.appendChild(statusEl);
    // вкладки
    try {
      lastTabIdx = tfTabs().indexOf(gBrowser.selectedTab);
      const tabsEl = document.getElementById("tabbrowser-tabs") || gBrowser.tabContainer;
      tfLog("tabsEl", tabsEl && tabsEl.tagName, "tabsType", Object.prototype.toString.call(gBrowser.tabs), "len", tfTabs().length, "tabContainer", gBrowser.tabContainer && gBrowser.tabContainer.tagName);
      tabsEl.addEventListener("TabSelect", onTabSelect);
      tabsEl.addEventListener("TabOpen", () => setTimeout(updateStatus, 0));
      tabsEl.addEventListener("TabClose", () => setTimeout(updateStatus, 0));
      tabsEl.addEventListener("TabAttrModified", () => setTimeout(updateStatus, 0));
      tabsEl.addEventListener("TabMove", () => setTimeout(updateStatus, 0));
      gBrowser.addTabsProgressListener({
        onLocationChange() { setTimeout(updateStatus, 0); },
        onStateChange() { setTimeout(updateStatus, 60); },
      });
    } catch (e) { tfLog("tabs init error", String(e)); }
    setupKeys();
    // подстраховка на случай, если локализация перезапишет клавиши после нас
    setTimeout(() => {
      for (const kid of ["key_search", "key_search2"]) {
        const el = document.getElementById(kid);
        if (el && el.getAttribute("key") !== "VK_F24") { try { el.removeAttribute("data-l10n-id"); el.setAttribute("key", "VK_F24"); } catch (e) {} }
      }
    }, 1500);

    // клик по статус-бару открывает палитру? Статус не интерактивен (pointer-events:none).
    updateStatus();
    setInterval(() => { tickClock(); }, 1000);
    setInterval(() => { updateStatus(); }, 5000);
    // периодически обновлять данные вкладок (заголовки)
    ensureDuckDuckGo();

    // резервные горячие клавиши для фокуса внутри chrome (страница — через XUL <key>)
    window.addEventListener("keydown", onChromeKeydown, true);

    tfLog("init done", "version=162");
  }

  // публичный API (консоль браузера / тесты)
  window.TermFox = {
    cmdOpen, cmdClose, execLine, switchTab, applyTheme, toast,
    cmdInput, cmdRenderList,
    get cmdVisible() { return cmdVisible; },
  };

  init();

  // ---------- тестовый прогон (только если задана переменная окружения TERMFOX_TEST) ----------
  try {
    const seq = Svc.env.get("TERMFOX_TEST") || "";
    if (seq) {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      (async () => {
        await sleep(2200);
        for (const rawStep of seq.split(";")) {
          const step = rawStep.trim();
          if (!step) continue;
          tfLog("TEST step", step);
          try {
            if (step === "next") switchTab(1);
            else if (step === "prev") switchTab(-1);
            else if (step === "cmdopen") cmdOpen("");
            else if (step.startsWith("type:")) { cmdInput.value = step.slice(5); cmdInput.dispatchEvent(new Event("input", { bubbles: true })); }
            else if (step.startsWith("key:")) { cmdInput.dispatchEvent(new KeyboardEvent("keydown", { key: step.slice(4), bubbles: true, cancelable: true })); }
            else if (step.startsWith("exec:")) await execLine(step.slice(5));
            else if (step.startsWith("wait:")) await sleep(parseInt(step.slice(5), 10) || 500);
            else if (step.startsWith("urlbar:")) {
              const txt = step.slice(7);
              gURLBar.focus();
              gURLBar.value = txt;
              const inp = document.querySelector("#urlbar .urlbar-input");
              if (inp) { inp.value = txt; inp.dispatchEvent(new Event("input", { bubbles: true })); }
            }
            else if (step.startsWith("bar:")) {
              const txt = step.slice(4);
              gURLBar.focus();
              const inp = document.querySelector("#urlbar .urlbar-input");
              if (inp) { inp.value = txt; inp.dispatchEvent(new Event("input", { bubbles: true })); }
            }
            else if (step === "blur") { try { gURLBar.blur(); } catch (e) {} }
          } catch (e) { tfLog("TEST error", step, String(e)); }
          await sleep(650);
        }
        tfLog("TEST done");
      })();
    }
  } catch (e) { /* ignore */ }
})();
