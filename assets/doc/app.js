(function (root, doc) {
  "use strict";

  var THEME_KEY = "menard-doc-theme";
  var searchIndex = null;
  var searchLoading = null;
  var activeResult = -1;
  var currentResults = [];
  var searchInput = null;
  var searchResults = null;

  function storageGet(key) {
    try {
      return root.localStorage ? root.localStorage.getItem(key) : null;
    } catch (err) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      if (root.localStorage) root.localStorage.setItem(key, value);
    } catch (err) {
      /* ignore storage failures */
    }
  }

  function applyTheme(theme) {
    if (theme === "dark" || theme === "light") {
      doc.documentElement.setAttribute("data-theme", theme);
    } else {
      doc.documentElement.removeAttribute("data-theme");
    }
  }

  function initTheme() {
    var button = doc.getElementById("theme-toggle");
    var stored = storageGet(THEME_KEY);
    if (stored === "dark" || stored === "light") applyTheme(stored);
    if (!button) return;
    button.addEventListener("click", function () {
      var current = doc.documentElement.getAttribute("data-theme");
      var prefersDark = root.matchMedia && root.matchMedia("(prefers-color-scheme: dark)").matches;
      var next;
      if (current === "dark") next = "light";
      else if (current === "light") next = "dark";
      else next = prefersDark ? "light" : "dark";
      applyTheme(next);
      storageSet(THEME_KEY, next);
    });
  }

  function hideResults() {
    if (!searchResults || !searchInput) return;
    searchResults.hidden = true;
    searchResults.textContent = "";
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
    activeResult = -1;
    currentResults = [];
  }

  function setActive(index) {
    if (!searchResults || !searchInput) return;
    var items = searchResults.querySelectorAll("li[role='option']");
    if (items.length === 0) {
      activeResult = -1;
      searchInput.removeAttribute("aria-activedescendant");
      return;
    }
    if (index < 0) index = items.length - 1;
    if (index >= items.length) index = 0;
    activeResult = index;
    for (var i = 0; i < items.length; i++) {
      var selected = i === activeResult;
      items[i].setAttribute("aria-selected", selected ? "true" : "false");
      items[i].classList.toggle("active", selected);
    }
    var active = items[activeResult];
    var link = active.querySelector("a");
    if (active.id) searchInput.setAttribute("aria-activedescendant", active.id);
    if (active.scrollIntoView) active.scrollIntoView({ block: "nearest" });
    if (link && link.getAttribute("href")) {
      /* Keep href visible for assistive tech and tests. */
    }
  }

  function resolveEntryUrl(url) {
    var value = String(url === undefined || url === null ? "" : url);
    if (value === "") return "#";
    var body = doc.body;
    var root = (body && body.getAttribute("data-doc-root")) || "";
    var suffix = (body && body.getAttribute("data-doc-suffix")) || "";
    if (!suffix && root === "/") return "/" + value.replace(/^\/+/, "");
    if (!suffix) return root + value;
    var hashAt = value.indexOf("#");
    var path = hashAt === -1 ? value : value.slice(0, hashAt);
    var hash = hashAt === -1 ? "" : value.slice(hashAt);
    if (suffix && path.slice(-suffix.length) !== suffix) path = path + suffix;
    return root + path + hash;
  }

  function renderResults(entries) {
    if (!searchResults || !searchInput) return;
    currentResults = entries || [];
    searchResults.textContent = "";
    activeResult = -1;
    if (currentResults.length === 0) {
      hideResults();
      return;
    }
    for (var i = 0; i < currentResults.length; i++) {
      var entry = currentResults[i];
      var li = doc.createElement("li");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.id = "doc-search-option-" + i;
      var link = doc.createElement("a");
      link.setAttribute("href", resolveEntryUrl(entry.url));
      var name = doc.createElement("span");
      name.className = "result-name";
      name.textContent = entry.name || entry.module || "";
      link.appendChild(name);
      var meta = doc.createElement("span");
      meta.className = "result-meta";
      meta.textContent = (entry.kind || "decl") + " · " + (entry.module || "");
      link.appendChild(meta);
      if (entry.summary) {
        var summary = doc.createElement("p");
        summary.className = "result-summary";
        summary.textContent = entry.summary;
        link.appendChild(summary);
      }
      li.appendChild(link);
      searchResults.appendChild(li);
    }
    searchResults.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
    searchInput.removeAttribute("aria-activedescendant");
  }

  function ensureIndex(url) {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (searchLoading) return searchLoading;
    var api = root.MenardDocSearch;
    if (!api) return Promise.reject(new Error("search module not loaded"));
    searchLoading = api.loadIndex({ url: url }).then(function (entries) {
      searchIndex = api.createIndex(entries);
      return searchIndex;
    });
    return searchLoading;
  }

  function updateSearch() {
    if (!searchInput || !searchResults) return;
    var api = root.MenardDocSearch;
    var query = searchInput.value || "";
    if (!api || query.trim() === "") {
      hideResults();
      return;
    }
    var body = doc.body;
    var url = (body && body.getAttribute("data-search-url")) || "search.json";
    ensureIndex(url)
      .then(function (index) {
        if ((searchInput.value || "") !== query) return;
        renderResults(api.search(index, query, 20));
      })
      .catch(function () {
        hideResults();
      });
  }

  function initSearch() {
    searchInput = doc.getElementById("doc-search");
    searchResults = doc.getElementById("doc-search-results");
    if (!searchInput || !searchResults) return;
    searchInput.addEventListener("input", updateSearch);
    searchInput.addEventListener("keydown", function (event) {
      if (event.key === "ArrowDown") {
        if (currentResults.length === 0) return;
        event.preventDefault();
        setActive(activeResult + 1);
      } else if (event.key === "ArrowUp") {
        if (currentResults.length === 0) return;
        event.preventDefault();
        setActive(activeResult - 1);
      } else if (event.key === "Enter") {
        if (activeResult >= 0 && searchResults.querySelectorAll("li[role='option']").length > 0) {
          event.preventDefault();
          var item = searchResults.querySelectorAll("li[role='option']")[activeResult];
          var link = item && item.querySelector("a");
          if (link && link.getAttribute("href")) root.location.href = link.getAttribute("href");
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        searchInput.value = "";
        hideResults();
      }
    });
    doc.addEventListener("keydown", function (event) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      var target = event.target;
      var tag = target && target.tagName ? target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable)) return;
      event.preventDefault();
      searchInput.focus();
    });
  }

  function initVersion() {
    var body = doc.body;
    if (!body) return;
    var versionUrl = body.getAttribute("data-version-url");
    if (!versionUrl) return;
    var currentVersion = body.getAttribute("data-version") || "";
    var interval = root.setInterval(function () {
      fetch(versionUrl, { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("version request failed");
          return response.text();
        })
        .then(function (text) {
          var next = String(text || "").trim();
          if (next && next !== currentVersion) {
            currentVersion = next;
            root.location.reload();
          }
        })
        .catch(function () {
          /* keep polling; the next tick may recover */
        });
    }, 1000);
    if (root.addEventListener) {
      root.addEventListener("beforeunload", function () {
        root.clearInterval(interval);
      });
    }
  }

  function boot() {
    initTheme();
    initSearch();
    initVersion();
  }

  root.MenardDocApp = {
    boot: boot,
    initTheme: initTheme,
    initSearch: initSearch,
    initVersion: initVersion,
    hideResults: hideResults,
    resolveEntryUrl: resolveEntryUrl,
    setActive: setActive
  };

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, typeof document !== "undefined" ? document : {});
