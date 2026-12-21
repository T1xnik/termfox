// TermFox — пользовательские настройки (user.js)
// Firefox перезаписывает user.js только при запуске: меняйте значения здесь
// (или через about:config), а не в prefs.js.

// ---------- кастомизация интерфейса ----------
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("userChromeJS.firstRunShown", true);
user_pref("userChromeJS.enabled", true);

// ---------- TermFox ----------
// Цветовая схема терминала хранится в prefs.js (команда :theme в Ctrl+K), не здесь.
user_pref("termfox.debug", false);   // true — писать отладочный лог в profile\termfox.log
user_pref("termfox.niri", true);     // анимация перелистывания вкладок
user_pref("layout.css.backdrop-filter.enabled", true);

// ---------- вертикальные вкладки слева ----------
user_pref("sidebar.revamp", true);
user_pref("sidebar.verticalTabs", true);
user_pref("sidebar.position_start", true);
user_pref("sidebar.visibility", "always-show");
user_pref("sidebar.expandOnHover", false);
user_pref("sidebar.animation.enabled", true);
user_pref("sidebar.main.tools", "");

// ---------- тёмная тема для сайтов и интерфейса ----------
user_pref("layout.css.prefers-color-scheme.content-override", 0);
user_pref("browser.theme.content-theme", 0);
user_pref("devtools.theme", "dark");

// ---------- старт / новая вкладка ----------
user_pref("browser.startup.page", 1);
user_pref("browser.startup.homepage", "about:newtab");
user_pref("browser.newtabpage.enabled", true);
user_pref("browser.newtabpage.activity-stream.showSponsored", false);
user_pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
user_pref("browser.newtabpage.activity-stream.feeds.topsites", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.highlights", false);
user_pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
user_pref("browser.newtabpage.activity-stream.telemetry", false);
user_pref("browser.newtabpage.activity-stream.showSearch", false);
user_pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
user_pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.aboutwelcome.screens", "");
user_pref("trailhead.firstrun.didSeeAboutWelcome", true);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("browser.startup.upgradeDialog.enabled", false);
user_pref("browser.uitour.enabled", false);
user_pref("browser.messaging-system.whatsNewPanel.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.shell.didSkipDefaultBrowserCheckOnFirstRun", true);
user_pref("browser.shell.skipDefaultBrowserCheckOnFirstRun", true);
user_pref("default-browser-agent.enabled", false);
user_pref("browser.startup.windowsLaunchOnLogin.enabled", false);
user_pref("browser.tabs.hoverPreview.enabled", false);
user_pref("browser.tabs.groups.enabled", false);
user_pref("browser.tabs.groups.smart.enabled", false);
user_pref("browser.tabs.groups.smart.userEnabled", false);
user_pref("browser.tabs.groups.smart.optin", false);

// ---------- телеметрия / исследования / реклама ----------
user_pref("datareporting.healthreport.uploadEnabled", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.enabled", false);
user_pref("toolkit.telemetry.unified", false);
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("browser.ping-centre.telemetry", false);
user_pref("browser.discovery.enabled", false);
user_pref("browser.urlbar.quicksuggest.enabled", false);
user_pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
user_pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
user_pref("browser.urlbar.trending.featureGate", false);
user_pref("browser.urlbar.suggest.trending", false);
user_pref("browser.urlbar.weather.featureGate", true);
user_pref("browser.ml.chat.enabled", false);
user_pref("browser.ml.chat.sidebar", false);
user_pref("browser.ml.chat.page", false);
user_pref("browser.smartwindow.enabled", false);
user_pref("browser.smartwindow.sidebar.openByDefault", false);
user_pref("browser.sidebar.revamp", true);

// ---------- поиск ----------
user_pref("browser.search.openintab", true);
user_pref("browser.search.separatePrivateDefault", false);
user_pref("browser.urlbar.suggest.searches", true);
user_pref("browser.urlbar.suggest.history", true);
user_pref("browser.urlbar.suggest.bookmark", true);
user_pref("browser.urlbar.suggest.openpage", true);
user_pref("browser.urlbar.suggest.topsites", false);
user_pref("browser.urlbar.suggest.engines", false);
user_pref("browser.urlbar.suggest.quickactions", true);
user_pref("browser.urlbar.suggest.recentsearches", false);
user_pref("browser.urlbar.suggest.calculator", true);
user_pref("browser.urlbar.showSearchTerms.featureGate", true);
user_pref("browser.urlbar.trimURLs", true);
user_pref("browser.urlbar.update2.engineAliasRefresh", true);

// ---------- вкладки ----------
user_pref("browser.tabs.closeWindowWithLastTab", false);
user_pref("browser.tabs.warnOnClose", false);
user_pref("browser.tabs.loadInBackground", true);
user_pref("browser.tabs.insertRelatedAfterCurrent", true);
user_pref("browser.tabs.allowTabDetach", true);
user_pref("browser.tabs.tooltipsShowPidAndActiveness", false);
user_pref("browser.tabs.min_inactive_duration_before_unload", 600000);

// ---------- прочее ----------
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.download.useDownloadDir", true);
user_pref("browser.aboutConfig.showWarning", false);
user_pref("devtools.chrome.enabled", true);
user_pref("devtools.debugger.remote-enabled", true);
user_pref("extensions.autoDisableScopes", 0);
user_pref("app.update.auto", false);
user_pref("app.update.enabled", false);
user_pref("full-screen-api.warning.timeout", 0);
user_pref("general.smoothScroll.msdPhysics.enabled", true);
user_pref("widget.windows.mica", true);
user_pref("browser.tabs.searchclipboardfor.middleclick", true);
user_pref("browser.toolbars.bookmarks.visibility", "never");
user_pref("browser.toolbars.bookmarks.showOtherBookmarks", false);
user_pref("browser.urlbar.suggest.quicksuggest.all", false);
user_pref("extensions.pocket.enabled", false);
