(function (root) {
  "use strict";

  function normalize(value) {
    return String(value === undefined || value === null ? "" : value).toLowerCase();
  }

  function scoreEntry(entry, query) {
    var name = normalize(entry.name);
    var module = normalize(entry.module);
    var kind = normalize(entry.kind);
    var summary = normalize(entry.summary);
    if (!query) return -1;
    if (name === query) return 0;
    if (name.indexOf(query) === 0) return 1;
    if (module.indexOf(query) === 0) return 2;
    if (name.indexOf(query) !== -1) return 3;
    if (module.indexOf(query) !== -1) return 4;
    if (kind.indexOf(query) !== -1) return 5;
    if (summary.indexOf(query) !== -1) return 6;
    if ((module + " " + kind + " " + name + " " + summary).indexOf(query) !== -1) return 7;
    return -1;
  }

  function search(index, query, limit) {
    var q = normalize(query).trim();
    var entries = Array.isArray(index) ? index : [];
    if (!q) return [];
    var hits = [];
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (!entry || typeof entry !== "object") continue;
      var score = scoreEntry(entry, q);
      if (score >= 0) hits.push({ entry: entry, score: score, order: i });
    }
    hits.sort(function (a, b) {
      if (a.score !== b.score) return a.score - b.score;
      var am = String(a.entry.module || "");
      var bm = String(b.entry.module || "");
      if (am !== bm) return am < bm ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return 0;
    });
    var max = typeof limit === "number" && limit > 0 ? limit : 20;
    return hits.slice(0, max).map(function (hit) {
      return hit.entry;
    });
  }

  function loadIndex(options) {
    var opts = options || {};
    if (Array.isArray(root.MENARD_DOC_SEARCH_INDEX)) {
      return Promise.resolve(root.MENARD_DOC_SEARCH_INDEX);
    }
    var url = opts.url || "search.json";
    return fetch(url, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("search index request failed: " + response.status);
      return response.json();
    });
  }

  function createIndex(entries) {
    return Array.isArray(entries) ? entries.slice() : [];
  }

  root.MenardDocSearch = {
    createIndex: createIndex,
    loadIndex: loadIndex,
    search: search,
    normalize: normalize
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
