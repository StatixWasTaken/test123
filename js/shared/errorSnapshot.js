
var RoProErrorSnapshot = (function () {
  var MAX_STORAGE_DUMP_SIZE = 5242880;

  function _capStorageDump(storageData) {
    var json = JSON.stringify(storageData);
    if (json.length <= MAX_STORAGE_DUMP_SIZE) {
      return storageData;
    }
    var priorityPrefixes = ['rp', 'ropro', 'show', 'cached', 'avatar', 'backdrop', 'foreground', 'color', 'global', 'restrict', 'discord'];
    var keys = Object.keys(storageData);
    var priorityKeys = [];
    var otherKeys = [];
    for (var i = 0; i < keys.length; i++) {
      var isPriority = false;
      for (var j = 0; j < priorityPrefixes.length; j++) {
        if (keys[i].toLowerCase().indexOf(priorityPrefixes[j]) === 0) {
          isPriority = true;
          break;
        }
      }
      if (isPriority) {
        priorityKeys.push(keys[i]);
      } else {
        otherKeys.push(keys[i]);
      }
    }
    var sorted = priorityKeys.concat(otherKeys);
    var result = {};
    var currentSize = 2;
    for (var k = 0; k < sorted.length; k++) {
      var entryJson = JSON.stringify(sorted[k]) + ':' + JSON.stringify(storageData[sorted[k]]);
      var entrySize = entryJson.length + 1;
      if (currentSize + entrySize > MAX_STORAGE_DUMP_SIZE) {
        result['__truncated'] = true;
        result['__included_keys'] = k;
        result['__total_keys'] = sorted.length;
        break;
      }
      result[sorted[k]] = storageData[sorted[k]];
      currentSize += entrySize;
    }
    return result;
  }

  function captureSnapshot(callback) {
    var snapshot = {
      captured_at: new Date().toISOString(),
      storage_local: {},
      storage_sync: {},
      active_alarms: [],
      network_buffer: [],
      breadcrumbs: [],
      rate_limit: null,
    };

    if (typeof globalThis.RoProNetworkBuffer !== 'undefined') {
      snapshot.network_buffer = globalThis.RoProNetworkBuffer.getBuffer();
    }

    if (typeof globalThis.RoProRateLimitMonitor !== 'undefined' &&
        typeof globalThis.RoProRateLimitMonitor.getSnapshot === 'function') {
      try {
        snapshot.rate_limit = globalThis.RoProRateLimitMonitor.getSnapshot();
      } catch (_) {}
    }

    var pending = 3;

    if (typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
      pending++;
      globalThis.RoProBreadcrumbLogger.getBreadcrumbs(function (breadcrumbs) {
        snapshot.breadcrumbs = breadcrumbs;
        done();
      });
    }
    var timedOut = false;
    var timeoutId = setTimeout(function () {
      if (pending > 0) {
        timedOut = true;
        try {
          callback(JSON.parse(JSON.stringify(snapshot)));
        } catch (_) {
          callback(snapshot);
        }
      }
    }, 3000);

    function done() {
      pending--;
      if (pending === 0 && !timedOut) {
        clearTimeout(timeoutId);
        callback(snapshot);
      }
    }

    chrome.storage.local.get(null, function (localData) {
      var filtered = {};
      for (var key in localData) {
        if (key === 'ropro_error_log' || key === 'ropro_breadcrumb_log') continue;
        if (key.indexOf('rpSavedVerificationToken:') === 0) continue;
        filtered[key] = localData[key];
      }
      snapshot.storage_local = _capStorageDump(filtered);
      done();
    });

    chrome.storage.sync.get(null, function (syncData) {
      snapshot.storage_sync = _capStorageDump(syncData || {});
      done();
    });

    chrome.alarms.getAll(function (alarms) {
      snapshot.active_alarms = (alarms || []).map(function (a) {
        return { name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes };
      });
      done();
    });
  }

  return {
    captureSnapshot: captureSnapshot,
  };
})();

if (typeof globalThis !== 'undefined') {
  globalThis.RoProErrorSnapshot = RoProErrorSnapshot;
}
