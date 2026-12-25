(function () {
  'use strict';

  var STORAGE_KEY = 'ropro_breadcrumb_log';
  var MAX_ENTRIES = 100;
  var EXPIRY_MS = 60 * 60 * 1000;
  var FLUSH_COALESCE_MS = 150;
  var RATE_LIMIT_WINDOW_MS = 10000;
  var RATE_LIMIT_MAX_CALLS = 100;
  var MAX_VALUE_LENGTH = 512;
  var MAX_ENTRY_BYTES = 4096;

  var _buffer = [];
  var _pendingBreadcrumbs = [];
  var _writeTimeout = null;
  var _flushInProgress = false;
  var _rateLimitCalls = [];
  var _loaded = false;


  function _isRateLimited() {
    var now = Date.now();
    while (_rateLimitCalls.length > 0 && _rateLimitCalls[0] < now - RATE_LIMIT_WINDOW_MS) {
      _rateLimitCalls.shift();
    }
    return _rateLimitCalls.length >= RATE_LIMIT_MAX_CALLS;
  }


  function _truncateValue(val) {
    if (typeof val === 'string' && val.length > MAX_VALUE_LENGTH) {
      return val.substring(0, MAX_VALUE_LENGTH);
    }
    return val;
  }

  function _truncateData(data) {
    if (!data || typeof data !== 'object') return data || {};
    var result = {};
    var keys = Object.keys(data);
    for (var i = 0; i < keys.length; i++) {
      result[keys[i]] = _truncateValue(data[keys[i]]);
    }
    return result;
  }

  function _enforceEntrySizeCap(entry) {
    var json = JSON.stringify(entry);
    if (json.length <= MAX_ENTRY_BYTES) return entry;
    if (!entry.data || typeof entry.data !== 'object') return entry;
    var dataKeys = Object.keys(entry.data);
    var attempts = 0;
    while (json.length > MAX_ENTRY_BYTES && attempts < dataKeys.length) {
      var longest = null;
      var longestLen = 0;
      for (var i = 0; i < dataKeys.length; i++) {
        var v = entry.data[dataKeys[i]];
        if (typeof v === 'string' && v.length > longestLen) {
          longest = dataKeys[i];
          longestLen = v.length;
        }
      }
      if (longest === null || longestLen <= 32) break;
      entry.data[longest] = entry.data[longest].substring(0, 32);
      json = JSON.stringify(entry);
      attempts++;
    }
    return entry;
  }


  function _matchesLast(buffer, entry) {
    if (buffer.length === 0) return false;
    var last = buffer[buffer.length - 1];
    return last.category === entry.category &&
           last.action === entry.action &&
           JSON.stringify(last.data) === JSON.stringify(entry.data);
  }


  function _loadFromStorage(callback) {
    if (_loaded) { if (callback) callback(); return; }
    try {
      chrome.storage.local.get(STORAGE_KEY, function (result) {
        if (chrome.runtime.lastError) { _loaded = true; if (callback) callback(); return; }
        var stored = result[STORAGE_KEY];
        if (Array.isArray(stored)) {
          _buffer = stored;
        }
        _loaded = true;
        if (callback) callback();
      });
    } catch (e) {
      _loaded = true;
      if (callback) callback();
    }
  }

  function _persistBuffer() {
    var obj = {};
    obj[STORAGE_KEY] = _buffer;
    try {
      chrome.storage.local.set(obj, function () {
        _flushInProgress = false;
        if (_pendingBreadcrumbs.length > 0) {
          _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
        }
      });
    } catch (e) {
      _flushInProgress = false;
    }
  }


  function _schedulePersist() {
    if (_writeTimeout === null) {
      _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
    }
  }

  function _flushPending() {
    _writeTimeout = null;
    if (_flushInProgress) {
      _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
      return;
    }
    _flushInProgress = true;

    for (var i = 0; i < _pendingBreadcrumbs.length; i++) {
      _buffer.push(_pendingBreadcrumbs[i]);
    }
    _pendingBreadcrumbs = [];

    var cutoff = Date.now() - EXPIRY_MS;
    _buffer = _buffer.filter(function (e) { return e.last_seen >= cutoff; });

    if (_buffer.length > MAX_ENTRIES) {
      _buffer = _buffer.slice(_buffer.length - MAX_ENTRIES);
    }

    _persistBuffer();
  }


  function breadcrumb(category, action, data) {
    if (_isRateLimited()) return;
    _rateLimitCalls.push(Date.now());

    var now = Date.now();
    var entry = {
      ts: now,
      last_seen: now,
      count: 1,
      category: category,
      action: action,
      data: _truncateData(data)
    };
    entry = _enforceEntrySizeCap(entry);

    if (_matchesLast(_buffer, entry)) {
      _buffer[_buffer.length - 1].count++;
      _buffer[_buffer.length - 1].last_seen = now;
      _schedulePersist();
      return;
    }

    if (_matchesLast(_pendingBreadcrumbs, entry)) {
      _pendingBreadcrumbs[_pendingBreadcrumbs.length - 1].count++;
      _pendingBreadcrumbs[_pendingBreadcrumbs.length - 1].last_seen = now;
      _schedulePersist();
      return;
    }

    _pendingBreadcrumbs.push(entry);
    _schedulePersist();
  }

  function getBreadcrumbs(callback) {
    _loadFromStorage(function () {
      var cutoff = Date.now() - EXPIRY_MS;
      var result = _buffer.concat(_pendingBreadcrumbs)
        .filter(function (e) { return e.last_seen >= cutoff; });
      callback(JSON.parse(JSON.stringify(result)));
    });
  }

  function getRecentSync(n) {
    var cutoff = Date.now() - EXPIRY_MS;
    var valid = _buffer.concat(_pendingBreadcrumbs)
      .filter(function (e) { return e.last_seen >= cutoff; });
    var start = Math.max(0, valid.length - n);
    return JSON.parse(JSON.stringify(valid.slice(start)));
  }

  function clearBreadcrumbs() {
    _buffer = [];
    _pendingBreadcrumbs = [];
    if (_writeTimeout !== null) {
      clearTimeout(_writeTimeout);
      _writeTimeout = null;
    }
    var obj = {};
    obj[STORAGE_KEY] = [];
    try { chrome.storage.local.set(obj); } catch (e) {  }
  }

  _loadFromStorage();

  globalThis.RoProBreadcrumbLogger = {
    breadcrumb: breadcrumb,
    getBreadcrumbs: getBreadcrumbs,
    getRecentSync: getRecentSync,
    clearBreadcrumbs: clearBreadcrumbs
  };
})();
