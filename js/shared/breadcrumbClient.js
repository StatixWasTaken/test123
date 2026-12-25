(function () {
  'use strict';

  var BATCH_INTERVAL_MS = 250;
  var RECENT_MAX = 50;
  var _queue = [];
  var _recent = [];
  var _flushTimeout = null;

  function _flush() {
    _flushTimeout = null;
    if (_queue.length === 0) return;

    var batch = _queue;
    _queue = [];

    try {
      var result = chrome.runtime.sendMessage({
        greeting: 'LogBreadcrumb',
        breadcrumbs: batch
      });
      if (result && typeof result.then === 'function') {
        result.then(function () {}).catch(function () {
          if (chrome.runtime.lastError) {  }
        });
      }
    } catch (e) {
      if (chrome.runtime.lastError) {  }
    }
  }

  function log(category, action, data) {
    var entry = {
      category: category,
      action: action,
      data: data || {},
      ts: Date.now()
    };
    _queue.push(entry);

    _recent.push(entry);
    if (_recent.length > RECENT_MAX) {
      _recent.splice(0, _recent.length - RECENT_MAX);
    }

    if (_flushTimeout === null) {
      _flushTimeout = setTimeout(_flush, BATCH_INTERVAL_MS);
    }
  }

  function getRecentSync(n) {
    var count = (typeof n === 'number' && n > 0) ? n : RECENT_MAX;
    var start = Math.max(0, _recent.length - count);
    return JSON.parse(JSON.stringify(_recent.slice(start)));
  }

  globalThis.RoProBreadcrumb = {
    log: log,
    getRecentSync: getRecentSync
  };
})();
