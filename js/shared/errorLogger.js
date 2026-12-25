
var ROPRO_LOG_ONCE_ERROR_CODES = Object.freeze([
  "ERR-PG-5160",
  "ERR-PG-5177",
  "ERR-PG-5178",
  "ERR-PG-5179",
  "ERR-PG-5180",
  "ERR-PG-5182",
  "ERR-PG-5185",
  "ERR-PG-5190",
  "ERR-PG-5191",
  "ERR-PG-5195",
  "ERR-PG-5197",
  "ERR-PG-5200",
  "ERR-PG-5201",
  "ERR-PG-5204",
]);

var RoProErrorLogger = (function () {
  var STORAGE_KEY = "ropro_error_log";
  var MAX_ENTRIES = 20;
  var EXPIRY_MS = 24 * 60 * 60 * 1000;
  var SNAPSHOT_EXPIRY_MS = 60 * 60 * 1000;
  var FLUSH_COALESCE_MS = 150;
  var RATE_LIMIT_WINDOW_MS = 10000;
  var RATE_LIMIT_MAX_CALLS = 20;
  var SNAPSHOT_BUDGET_WINDOW_MS = 30000;
  var SNAPSHOT_BUDGET_MAX = 3;
  var MAX_LOG_BYTES = 1048576;
  var LOG_ONCE_KEY_PREFIX = "roproLoggedOnce:";
  var LOG_ONCE_VERSION_PATTERN = /^\d+(\.\d+){0,3}$/;

  var _rateLimitCalls = [];

  var _logOnceVersions = {};
  var _logOnceReadStartedAt = {};

  var _snapshotTimestamps = [];

  function _isRateLimited() {
    var now = Date.now();
    while (_rateLimitCalls.length > 0 && now - _rateLimitCalls[0] > RATE_LIMIT_WINDOW_MS) {
      _rateLimitCalls.shift();
    }
    return _rateLimitCalls.length >= RATE_LIMIT_MAX_CALLS;
  }

  function _hasSnapshotBudget() {
    var now = Date.now();
    while (_snapshotTimestamps.length > 0 && now - _snapshotTimestamps[0] > SNAPSHOT_BUDGET_WINDOW_MS) {
      _snapshotTimestamps.shift();
    }
    return _snapshotTimestamps.length < SNAPSHOT_BUDGET_MAX;
  }

  function _currentVersion() {
    try {
      return chrome.runtime.getManifest().version;
    } catch (e) {
      return null;
    }
  }

  function _mayLogOnceCode(entry) {
    var code = String(entry.code);
    if (ROPRO_LOG_ONCE_ERROR_CODES.indexOf(code) === -1) return true;
    var version = _currentVersion();
    if (version === null) return true;
    if (typeof _logOnceVersions[code] !== "string") {
      _readLogOnceVersion(code, entry);
      return false;
    }
    return _logOnceVersions[code] !== version && !_isLogOnceQueued(code);
  }

  function _readLogOnceVersion(code, entry) {
    var startedAt = Date.now();
    if (startedAt - (_logOnceReadStartedAt[code] || 0) < FLUSH_TIMEOUT_MS) return;
    _logOnceReadStartedAt[code] = startedAt;
    var key = LOG_ONCE_KEY_PREFIX + code;
    function finish(value) {
      if (typeof _logOnceVersions[code] !== "string") {
        _logOnceVersions[code] = typeof value === "string" && LOG_ONCE_VERSION_PATTERN.test(value) ? value : "";
      }
      logError(entry);
    }
    try {
      chrome.storage.local.get([key], function (result) {
        finish(chrome.runtime.lastError || !result ? null : result[key]);
      });
    } catch (e) {
      finish(null);
    }
  }

  function _isLogOnceQueued(code) {
    var waiting = _pendingErrors;
    if (_flushInProgress && Date.now() - _flushStartedAt <= FLUSH_TIMEOUT_MS) {
      waiting = waiting.concat(_currentFlush.batch);
    }
    for (var i = 0; i < waiting.length; i++) {
      if (waiting[i].code === code) return true;
    }
    return false;
  }

  function logError(entry) {
    if (!entry || !entry.code) return;

    if (!_mayLogOnceCode(entry)) return;

    if (_isRateLimited()) return;
    _rateLimitCalls.push(Date.now());

    var record = {
      code: String(entry.code || "ERR-GN-5098"),
      operation: String(entry.operation || "unknown"),
      message: entry.message ? String(entry.message).substring(0, 256) : null,
      request_id: entry.request_id || null,
      backend_code: entry.backend_code || null,
      feature: entry.feature || null,
      impact: entry.impact || "unknown",
      page_url: entry.page_url || null,
      breadcrumbs: Array.isArray(entry.breadcrumbs) ? entry.breadcrumbs.slice(-50) : null,
      timestamp: entry.timestamp || Date.now(),
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
      sent: false,
      count: 1,
      first_seen: new Date().toISOString(),
      last_seen: new Date().toISOString(),
      snapshot: null,
    };

    _pendingErrors.push(record);
    if (!_writeTimeout) {
      _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
    }
  }

  var _pendingErrors = [];
  var _currentFlush = null;
  var _pendingMarkSent = [];
  var _pendingClear = false;
  var _writeTimeout = null;
  var _flushInProgress = false;
  var _flushStartedAt = 0;
  var FLUSH_TIMEOUT_MS = 10000;

  function _flushPending() {
    _writeTimeout = null;
    if (_flushInProgress) {
      if (_flushStartedAt > 0 && Date.now() - _flushStartedAt > FLUSH_TIMEOUT_MS) {
        _flushInProgress = false;
      } else {
        if ((_pendingErrors.length > 0 || _pendingMarkSent.length > 0 || _pendingClear) && !_writeTimeout) {
          _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
        }
        return;
      }
    }
    if (_pendingErrors.length === 0 && _pendingMarkSent.length === 0 && !_pendingClear) return;
    _flushInProgress = true;
    _flushStartedAt = Date.now();
    var shouldClear = _pendingClear;
    _pendingClear = false;
    var batch = _pendingErrors.splice(0);
    var flush = { batch: batch, clear: shouldClear, markSent: [], seen: [] };
    _currentFlush = flush;
    chrome.storage.local.get([STORAGE_KEY], function (result) {
      var stored = Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
      var log = shouldClear ? [] : stored;
      flush.batch = _withoutLogOnceRepeats(batch);
      batch = flush.batch;
      flush.seen = stored.concat(batch);
      var now = Date.now();

      log = log.filter(function (e) {
        var lastSeen = e.last_seen ? new Date(e.last_seen).getTime() : (e.timestamp || 0);
        return now - lastSeen < EXPIRY_MS;
      });
      for (var i = 0; i < log.length; i++) {
        var entryLastSeen = log[i].last_seen ? new Date(log[i].last_seen).getTime() : (log[i].timestamp || 0);
        if (log[i].snapshot && now - entryLastSeen > SNAPSHOT_EXPIRY_MS) {
          log[i].snapshot = null;
        }
      }

      var snapshotsNeeded = [];
      for (var j = 0; j < batch.length; j++) {
        var newEntry = batch[j];
        var dupeIndex = -1;
        for (var k = 0; k < log.length; k++) {
          if (log[k].code === newEntry.code && log[k].operation === newEntry.operation) {
            dupeIndex = k;
            break;
          }
        }
        if (dupeIndex !== -1) {
          log[dupeIndex].count = (log[dupeIndex].count || 1) + 1;
          log[dupeIndex].last_seen = newEntry.last_seen;
          if (newEntry.message) {
            log[dupeIndex].message = newEntry.message;
          }
          if (newEntry.request_id) log[dupeIndex].request_id = newEntry.request_id;
          if (newEntry.page_url) log[dupeIndex].page_url = newEntry.page_url;
          if (newEntry.backend_code) log[dupeIndex].backend_code = newEntry.backend_code;
          if (newEntry.feature) log[dupeIndex].feature = newEntry.feature;
        } else {
          if (Array.isArray(newEntry.breadcrumbs) && newEntry.breadcrumbs.length > 0) {
          } else if (typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
            newEntry.breadcrumbs = globalThis.RoProBreadcrumbLogger.getRecentSync(50);
          } else {
            newEntry.breadcrumbs = [];
          }
          log.push(newEntry);
          snapshotsNeeded.push(newEntry.id);
        }
      }

      if (log.length > MAX_ENTRIES) {
        log = log.slice(log.length - MAX_ENTRIES);
      }

      if (_pendingMarkSent.length > 0) {
        var markBatch = _pendingMarkSent.splice(0);
        flush.markSent = markBatch;
        var idSet = new Set(markBatch);
        for (var ms = 0; ms < log.length; ms++) {
          if (idSet.has(log[ms].id)) log[ms].sent = true;
        }
      }

      var snapshotsPending = snapshotsNeeded.length;
      if (snapshotsPending === 0) {
        _persistLog(log, flush);
        return;
      }

      for (var s = 0; s < snapshotsNeeded.length; s++) {
        (function (entryId) {
          var completed = false;
          function snapshotDone(snapshot) {
            if (completed) return;
            completed = true;
            if (snapshot) {
              for (var m = 0; m < log.length; m++) {
                if (log[m].id === entryId) {
                  log[m].snapshot = snapshot;
                  break;
                }
              }
            }
            snapshotsPending--;
            if (snapshotsPending === 0) {
              _persistLog(log, flush);
            }
          }
          if (!_hasSnapshotBudget()) {
            snapshotDone(null);
            return;
          }
          _snapshotTimestamps.push(Date.now());
          if (typeof globalThis.RoProErrorSnapshot !== 'undefined') {
            try {
              globalThis.RoProErrorSnapshot.captureSnapshot(function (snapshot) {
                snapshotDone(snapshot);
              });
            } catch (e) {
              snapshotDone(null);
            }
          } else {
            snapshotDone(null);
          }
        })(snapshotsNeeded[s]);
      }
    });
  }

  function _capLogSize(log) {
    if (JSON.stringify(log).length <= MAX_LOG_BYTES) return;
    for (var i = 0; i < log.length; i++) {
      if (log[i].snapshot) {
        log[i].snapshot = null;
        log[i].__snapshot_shed = true;
      }
      if (JSON.stringify(log).length <= MAX_LOG_BYTES) return;
    }
    for (var j = 0; j < log.length; j++) {
      if (log[j].breadcrumbs && log[j].breadcrumbs.length) {
        log[j].breadcrumbs = [];
        log[j].__breadcrumbs_shed = true;
      }
      if (JSON.stringify(log).length <= MAX_LOG_BYTES) return;
    }
    while (log.length > 1 && JSON.stringify(log).length > MAX_LOG_BYTES) {
      log.shift();
    }
  }

  function _persistLog(log, flush) {
    _capLogSize(log);
    _writeLog(log, true, flush);
  }

  function _requeueFlush(flush) {
    _pendingErrors = flush.batch.concat(_pendingErrors);
    _pendingMarkSent = flush.markSent.concat(_pendingMarkSent);
    if (flush.clear) _pendingClear = true;
    if (!_writeTimeout) {
      _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
    }
  }

  function _withoutLogOnceRepeats(batch) {
    var version = _currentVersion();
    if (version === null) return batch;
    var codes = [];
    return batch.filter(function (record) {
      if (ROPRO_LOG_ONCE_ERROR_CODES.indexOf(record.code) === -1) return true;
      if (codes.indexOf(record.code) !== -1 || _logOnceVersions[record.code] === version) return false;
      codes.push(record.code);
      return true;
    });
  }

  function _logOnceCodesInLog(log, batch, version) {
    var codes = [];
    for (var b = 0; b < batch.length; b++) {
      var record = batch[b];
      if (ROPRO_LOG_ONCE_ERROR_CODES.indexOf(record.code) === -1 || codes.indexOf(record.code) !== -1) continue;
      for (var k = 0; k < log.length; k++) {
        if (log[k].code === record.code && log[k].operation === record.operation) {
          log[k].log_once_version = version;
          codes.push(record.code);
          break;
        }
      }
    }
    return codes;
  }

  function _logOnceCodesDropped(log, flush, version) {
    var unsentCodes = [];
    var sentCodes = [];
    for (var s = 0; s < flush.seen.length; s++) {
      var entry = flush.seen[s];
      if (ROPRO_LOG_ONCE_ERROR_CODES.indexOf(entry.code) === -1 || entry.log_once_version !== version) continue;
      if (entry.sent === true || flush.markSent.indexOf(entry.id) !== -1) {
        sentCodes.push(entry.code);
      } else if (unsentCodes.indexOf(entry.code) === -1) {
        unsentCodes.push(entry.code);
      }
    }
    return unsentCodes.filter(function (code) {
      if (sentCodes.indexOf(code) !== -1) return false;
      for (var k = 0; k < log.length; k++) {
        if (log[k].code === code && log[k].log_once_version === version) return false;
      }
      return true;
    });
  }

  function _writeLog(log, allowRetry, flush) {
    if (_currentFlush !== flush) {
      _requeueFlush(flush);
      return;
    }
    var update = {};
    update[STORAGE_KEY] = log;
    var logOnceVersion = _currentVersion();
    var logOnceCodes = logOnceVersion === null ? [] : _logOnceCodesInLog(log, flush.batch, logOnceVersion);
    var logOnceResets = logOnceVersion === null ? [] : _logOnceCodesDropped(log, flush, logOnceVersion);
    for (var c = 0; c < logOnceCodes.length; c++) {
      update[LOG_ONCE_KEY_PREFIX + logOnceCodes[c]] = logOnceVersion;
    }
    for (var r = 0; r < logOnceResets.length; r++) {
      update[LOG_ONCE_KEY_PREFIX + logOnceResets[r]] = "";
    }
    chrome.storage.local.set(update, function () {
      if (chrome.runtime.lastError && allowRetry) {
        for (var i = 0; i < log.length; i++) {
          if (log[i].snapshot) {
            log[i].snapshot = null;
            log[i].__snapshot_shed = true;
          }
          if (log[i].breadcrumbs && log[i].breadcrumbs.length) {
            log[i].breadcrumbs = [];
            log[i].__breadcrumbs_shed = true;
          }
        }
        _writeLog(log, false, flush);
        return;
      }
      if (chrome.runtime.lastError) {
        console.warn("RoPro errorLogger: error log persist failed: " + chrome.runtime.lastError.message);
      } else {
        for (var w = 0; w < logOnceCodes.length; w++) {
          _logOnceVersions[logOnceCodes[w]] = logOnceVersion;
        }
        for (var x = 0; x < logOnceResets.length; x++) {
          _logOnceVersions[logOnceResets[x]] = "";
        }
      }
      if (_currentFlush !== flush) return;
      _flushInProgress = false;
      _currentFlush = null;
      if ((_pendingErrors.length > 0 || _pendingMarkSent.length > 0 || _pendingClear) && !_writeTimeout) {
        _writeTimeout = setTimeout(_flushPending, FLUSH_COALESCE_MS);
      }
    });
  }

  function getErrors(callback) {
    chrome.storage.local.get([STORAGE_KEY], function (result) {
      var log = Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
      var now = Date.now();
      log = log.filter(function (e) {
        var lastSeen = e.last_seen ? new Date(e.last_seen).getTime() : (e.timestamp || 0);
        return now - lastSeen < EXPIRY_MS;
      });
      callback(log);
    });
  }

  function getUnsentErrors(callback) {
    getErrors(function (log) {
      callback(
        log.filter(function (e) {
          return !e.sent;
        })
      );
    });
  }

  function markSent(ids) {
    _pendingMarkSent = _pendingMarkSent.concat(ids);
    if (!_writeTimeout) {
      _writeTimeout = setTimeout(_flushPending, 0);
    }
  }

  function clearErrors() {
    _pendingClear = true;
    if (!_writeTimeout) {
      _writeTimeout = setTimeout(_flushPending, 0);
    }
  }

  function _i18nT(key, vars, fallback) {
    var scope = typeof globalThis !== "undefined" ? globalThis : null;
    if (scope && scope.I18n && typeof scope.I18n.t === "function") {
      try {
        var translated = scope.I18n.t(key, vars || {});
        if (typeof translated === "string" && translated.length > 0 && translated !== key) {
          return translated;
        }
      } catch (e) {
      }
    }
    return typeof fallback === "string" ? fallback : "";
  }

  function buildDiagnosticReport(callback) {
    getErrors(function (errors) {
      chrome.storage.local.get(null, function (allStorage) {
        var enabledCount = 0;
        var disabledCount = 0;
        for (var key in allStorage) {
          if (
            key !== STORAGE_KEY &&
            key !== "ropro_error_log" &&
            typeof allStorage[key] === "boolean"
          ) {
            if (allStorage[key]) enabledCount++;
            else disabledCount++;
          }
        }

        var installId = "unknown";
        var tier = "unknown";
        var authState = "unknown";

        if (allStorage["rpContractInstallId"]) {
          installId = String(allStorage["rpContractInstallId"]);
        }

        var unknownLabel = _i18nT("shared.diagnosticReport.unknown", null, "unknown");
        var noneLabel = _i18nT("shared.diagnosticReport.none", null, "none");

        var errorLines = errors
          .slice(-50)
          .map(function (e) {
            var ago = formatTimeAgo(e.timestamp);
            var op = e.operation || unknownLabel;
            var reqId = e.request_id
              ? e.request_id
              : noneLabel;
            var msg = e.message ? " | " + e.message : "";
            return (
              "  " +
              e.code +
              " | " +
              op +
              msg +
              " | req:" +
              reqId +
              " | " +
              ago
            );
          })
          .join("\n");

        var extensionVersion = chrome.runtime.getManifest().version || unknownLabel;
        var browserString = navigator.userAgent.replace(/^.*?(Chrome\/[\d.]+).*$/, "$1");
        var timestampString = new Date().toISOString();

        var report =
          _i18nT("shared.diagnosticReport.header", null, "=== RoPro Diagnostic Report ===") +
          "\n" +
          _i18nT("shared.diagnosticReport.extension", { version: extensionVersion }, "Extension: v" + extensionVersion) +
          "\n" +
          _i18nT("shared.diagnosticReport.browser", { browser: browserString }, "Browser: " + browserString) +
          "\n" +
          _i18nT("shared.diagnosticReport.platform", { platform: navigator.platform }, "Platform: " + navigator.platform) +
          "\n" +
          _i18nT("shared.diagnosticReport.timestamp", { timestamp: timestampString }, "Timestamp: " + timestampString) +
          "\n" +
          _i18nT("shared.diagnosticReport.installId", { installId: installId }, "Install ID: " + installId) +
          "\n\n" +
          _i18nT("shared.diagnosticReport.recentErrorsHeading", { count: errors.length }, "Recent Errors (" + errors.length + "):") +
          "\n" +
          (errorLines || "  (" + noneLabel + ")") +
          "\n\n" +
          _i18nT(
            "shared.diagnosticReport.settingsLine",
            { enabled: enabledCount, disabled: disabledCount },
            "Settings: " + enabledCount + " enabled, " + disabledCount + " disabled"
          ) +
          "\n";

        callback(report);
      });
    });
  }

  function formatTimeAgo(timestamp) {
    var diff = Date.now() - timestamp;
    var seconds = Math.floor(diff / 1000);
    if (seconds < 60) {
      return _i18nT("shared.diagnosticReport.timeAgo.seconds", { count: seconds }, seconds + "s ago");
    }
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
      return _i18nT("shared.diagnosticReport.timeAgo.minutes", { count: minutes }, minutes + " min ago");
    }
    var hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return _i18nT("shared.diagnosticReport.timeAgo.hours", { count: hours }, hours + " hr ago");
    }
    var days = Math.floor(hours / 24);
    return _i18nT("shared.diagnosticReport.timeAgo.days", { count: days }, days + "d ago");
  }

  return {
    logError: logError,
    getErrors: getErrors,
    getUnsentErrors: getUnsentErrors,
    markSent: markSent,
    clearErrors: clearErrors,
    buildDiagnosticReport: buildDiagnosticReport,
  };
})();

if (typeof globalThis !== "undefined") {
  globalThis.RoProErrorLogger = RoProErrorLogger;
}
