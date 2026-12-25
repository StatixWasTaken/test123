(function () {
  'use strict';

  function computeBackoffMs(attempt, options) {
    var opts = options || {};
    var base = Number.isFinite(opts.base) ? opts.base : 1000;
    var max = Number.isFinite(opts.max) ? opts.max : 15000;
    var curve = opts.curve || "linear";
    var jitter = Number.isFinite(opts.jitter) ? opts.jitter : 250;
    var n = Math.max(1, parseInt(attempt, 10) || 1);
    var raw;
    if (curve === "quadratic") {
      raw = base * n * n;
    } else if (curve === "exp") {
      raw = base * Math.pow(2, n - 1);
    } else {
      raw = base * n;
    }
    return Math.min(max, raw) + Math.floor(Math.random() * jitter);
  }

  var api = Object.freeze({ computeBackoffMs: computeBackoffMs });

  if (typeof globalThis !== 'undefined') globalThis.RoProBackoff = api;
  if (typeof window !== 'undefined') window.RoProBackoff = api;
  if (typeof self !== 'undefined') self.RoProBackoff = api;
})();
