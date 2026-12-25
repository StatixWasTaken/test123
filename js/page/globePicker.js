(function () {
  'use strict';

  var IFRAME_SRC_ORIGIN = 'https://ropro.io';
  var SANDBOXED_IFRAME_ORIGIN = 'null';
  var READY_TIMEOUT_MS = 10000;
  var DATA_TIMEOUT_MS = 15000;
  var MAX_LOCATION_LEN = 128;

  var RETRY_STATE_KEY = 'roproGlobePickerRetryState';
  var RETRY_BACKOFF_OPTIONS = { base: 2000, max: 30000, curve: 'exp', jitter: 500 };
  var RETRY_DECAY_INTERVAL_MS = 60000;
  var RETRY_MAX_ATTEMPTS = 5;
  var RETRY_STATE_READ_TIMEOUT_MS = 2000;

  var _retryState = { failureCount: 0, lastFailureAt: 0, lastSuccessAt: 0, retryAt: 0 };

  function _retryNonNegativeNumber(value) {
    return (typeof value === 'number' && Number.isFinite(value) && value >= 0) ? value : 0;
  }

  function _sanitizeRetryStamp(value, now) {
    var stamp = _retryNonNegativeNumber(value);
    var horizon = now + RETRY_BACKOFF_OPTIONS.max + RETRY_BACKOFF_OPTIONS.jitter;
    return stamp > horizon ? 0 : stamp;
  }

  function _sanitizeRetryState(raw) {
    var source = (raw != null && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    var now = Date.now();
    return {
      failureCount: Math.min(RETRY_MAX_ATTEMPTS, Math.floor(_retryNonNegativeNumber(source.failureCount))),
      lastFailureAt: _sanitizeRetryStamp(source.lastFailureAt, now),
      lastSuccessAt: _sanitizeRetryStamp(source.lastSuccessAt, now),
      retryAt: _sanitizeRetryStamp(source.retryAt, now)
    };
  }

  function _loadRetryState() {
    try {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
        return Promise.resolve();
      }
      var read = Promise.resolve(chrome.storage.local.get(RETRY_STATE_KEY)).then(function (data) {
        _retryState = _sanitizeRetryState(data ? data[RETRY_STATE_KEY] : null);
      }).catch(function () {
      });
      var cap = new Promise(function (resolve) {
        setTimeout(resolve, RETRY_STATE_READ_TIMEOUT_MS);
      });
      return Promise.race([read, cap]);
    } catch (e) {
      return Promise.resolve();
    }
  }

  var _retryStateReady = _loadRetryState();

  function _saveRetryState() {
    try {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
      var record = {};
      record[RETRY_STATE_KEY] = _retryState;
      var write = chrome.storage.local.set(record);
      if (write && typeof write.catch === 'function') {
        write.catch(function () {  });
      }
    } catch (e) {
    }
  }

  function _decayedFailureCount(now) {
    if (_retryState.failureCount <= 0) return 0;
    if (_retryState.lastFailureAt <= 0) return _retryState.failureCount;
    var steps = Math.floor((now - _retryState.lastFailureAt) / RETRY_DECAY_INTERVAL_MS);
    if (!Number.isFinite(steps) || steps <= 0) return _retryState.failureCount;
    return Math.max(0, _retryState.failureCount - steps);
  }

  function _computeRetryBackoffMs(attempt) {
    var host = (typeof globalThis !== 'undefined') ? globalThis : window;
    if (host && host.RoProBackoff && typeof host.RoProBackoff.computeBackoffMs === 'function') {
      return host.RoProBackoff.computeBackoffMs(attempt, RETRY_BACKOFF_OPTIONS);
    }
    return RETRY_BACKOFF_OPTIONS.max;
  }

  function _recordRetryAttempt() {
    var now = Date.now();
    var count = Math.min(RETRY_MAX_ATTEMPTS, _decayedFailureCount(now) + 1);
    _retryState = {
      failureCount: count,
      lastFailureAt: now,
      lastSuccessAt: _retryState.lastSuccessAt,
      retryAt: _retryState.retryAt
    };
    _saveRetryState();
    return _retryState;
  }

  function _recordRetryFailure() {
    var now = Date.now();
    var count = _decayedFailureCount(now);
    if (count <= 0) count = 1;
    _retryState = {
      failureCount: count,
      lastFailureAt: now,
      lastSuccessAt: _retryState.lastSuccessAt,
      retryAt: now + _computeRetryBackoffMs(count)
    };
    _saveRetryState();
    return _retryState;
  }

  function _recordRetrySuccess() {
    _retryState = { failureCount: 0, lastFailureAt: 0, lastSuccessAt: Date.now(), retryAt: 0 };
    _saveRetryState();
  }

  function _retryWaitMs() {
    var now = Date.now();
    var count = _decayedFailureCount(now);
    if (count <= 0) return 0;
    var wait = (_retryState.retryAt > now) ? (_retryState.retryAt - now) : 0;
    if (count >= RETRY_MAX_ATTEMPTS && _retryState.lastFailureAt > 0) {
      var elapsedSteps = Math.floor((now - _retryState.lastFailureAt) / RETRY_DECAY_INTERVAL_MS);
      if (!Number.isFinite(elapsedSteps) || elapsedSteps < 0) elapsedSteps = 0;
      var nextStepAt = _retryState.lastFailureAt + ((elapsedSteps + 1) * RETRY_DECAY_INTERVAL_MS);
      if (nextStepAt - now > wait) wait = nextStepAt - now;
    }
    return wait > 0 ? wait : 0;
  }

  function isOpFailure(res) {
    return res == null || res._roproError === true || res.ok !== true;
  }

  function isGlobalPayloadUsable(res) {
    return !isOpFailure(res) && Array.isArray(res.datacenters);
  }

  function isRetryableFailure(res) {
    return !(res != null && res._roproError === true && res.code === 'ERR-GN-503');
  }

  function failureLabel(res) {
    if (res == null) return 'null_response';
    if (res._roproError === true && typeof res.code === 'string') return res.code;
    if (typeof res.error === 'string') return res.error;
    return 'not_ok';
  }

  function isVerificationRefusalAnswer(res) {
    if (typeof roproApiAdapter === 'undefined' || roproApiAdapter == null
        || typeof roproApiAdapter.isVerificationRequired !== 'function') {
      return false;
    }
    return roproApiAdapter.isVerificationRequired(res != null ? res.error : null);
  }

  function logPickerError(code, reason) {
    try {
      var host = (typeof globalThis !== 'undefined') ? globalThis : window;
      if (typeof host.catchAndLog === 'function') {
        host.catchAndLog(code, 'globePicker', reason)(null);
      }
    } catch (e) {
    }
  }

  var __roproPickerTestModeCached = false;
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get('roproPickerTestMode', function (data) {
      __roproPickerTestModeCached = !!(data && data.roproPickerTestMode === true);
    });
    if (chrome.storage.onChanged && chrome.storage.onChanged.addListener) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local' || !changes) return;
        if (changes.roproPickerTestMode) {
          __roproPickerTestModeCached = !!(changes.roproPickerTestMode.newValue === true);
        }
        if (changes[RETRY_STATE_KEY]) {
          _retryState = _sanitizeRetryState(changes[RETRY_STATE_KEY].newValue);
        }
      });
    }
  }

  function _roproI18nT(key, vars) {
    if (typeof window === 'undefined' || !window.I18n || typeof window.I18n.t !== 'function') {
      return '';
    }
    var resolved = window.I18n.t(key, vars);
    if (resolved === key) return '';
    return resolved;
  }

  var _roproI18nReadyPromise = (typeof window !== 'undefined' && window.I18n && window.I18n.ready)
    ? window.I18n.ready.catch(function () {  })
    : Promise.resolve();

  function buildLocaleForIframe() {
    return {
      'globePicker.documentTitle':                 _roproI18nT('globePicker.documentTitle'),
      'globePicker.unavailable':                   _roproI18nT('globePicker.unavailable'),
      'globePicker.tooltip.preferredSuffix':       _roproI18nT('globePicker.tooltip.preferredSuffix'),
      'globePicker.tooltip.preferredHasNoServers': _roproI18nT('globePicker.tooltip.preferredHasNoServers'),
      'globePicker.panel.noPreferredSet':          _roproI18nT('globePicker.panel.noPreferredSet'),
      'globePicker.panel.unknownLabel':            _roproI18nT('globePicker.panel.unknownLabel'),
      'globePicker.panel.preferred':               _roproI18nT('globePicker.panel.preferred'),
      'globePicker.panel.preferredNoServers':      _roproI18nT('globePicker.panel.preferredNoServers'),
      'globePicker.panel.preferredNoMatch':        _roproI18nT('globePicker.panel.preferredNoMatch'),
      'globePicker.panel.fellBackTo':              _roproI18nT('globePicker.panel.fellBackTo'),
      'globePicker.panel.fellBackToNearest':       _roproI18nT('globePicker.panel.fellBackToNearest'),
      'globePicker.panel.pickModeNoPreferred':     _roproI18nT('globePicker.panel.pickModeNoPreferred'),
      'globePicker.panel.pickModeChangePreferred': _roproI18nT('globePicker.panel.pickModeChangePreferred'),
      'globePicker.panel.button.setPreferred':     _roproI18nT('globePicker.panel.button.setPreferred'),
      'globePicker.panel.button.change':           _roproI18nT('globePicker.panel.button.change'),
      'globePicker.panel.button.clear':            _roproI18nT('globePicker.panel.button.clear'),
      'globePicker.error.loadFailed':              _roproI18nT('globePicker.error.loadFailed'),
      'globePicker.error.unavailable':             _roproI18nT('globePicker.error.unavailable'),
      'globePicker.error.retryButton':             _roproI18nT('globePicker.error.retryButton'),
      'common.cancel':                             _roproI18nT('common.cancel'),
    };
  }

  function buildPinLocaleAugmentation(pin, hasPlaceId, perGameCountOverride) {
    if (pin == null || typeof pin !== 'object') return pin;
    var rawCount;
    if (hasPlaceId
        && typeof perGameCountOverride === 'number'
        && Number.isFinite(perGameCountOverride)
        && perGameCountOverride >= 0) {
      rawCount = perGameCountOverride;
    } else {
      rawCount = (typeof pin.count === 'number' && Number.isFinite(pin.count) && pin.count >= 0)
        ? pin.count
        : 0;
    }
    var key = hasPlaceId
      ? 'globePicker.tooltip.serversForGame'
      : 'globePicker.tooltip.liveServers';
    pin.ropro_formattedCountLabel = _roproI18nT(key, { count: rawCount });
    return pin;
  }

  function buildPerPlaceCountMap(arr, idKey) {
    var map = Object.create(null);
    if (!Array.isArray(arr) || typeof idKey !== 'string') return map;
    for (var i = 0; i < arr.length; i++) {
      var entry = arr[i];
      if (entry == null || typeof entry !== 'object') continue;
      var k = entry[idKey];
      if (k == null) continue;
      if (typeof entry.count === 'number' && Number.isFinite(entry.count) && entry.count >= 0) {
        map[k] = entry.count;
      }
    }
    return map;
  }

  function augmentPinArray(arr, hasPlaceId, perPlaceMap, idKey) {
    if (!Array.isArray(arr)) return arr;
    return arr.map(function (p) {
      var copy = Object.assign({}, p);
      var perGameCount;
      if (hasPlaceId && perPlaceMap != null && typeof idKey === 'string') {
        var k = copy[idKey];
        perGameCount = (k != null && perPlaceMap[k] != null) ? perPlaceMap[k] : 0;
      }
      return buildPinLocaleAugmentation(copy, hasPlaceId, perGameCount);
    });
  }

  function roproGlobePicker_openGlobePicker(ctx) {
    var context = ctx || {};
    var placeId = context.placeId;
    var preferredDatacenter = context.preferredDatacenter || null;
    var regionHit = (typeof context.regionHit === "string") ? context.regionHit : null;
    var fallbackEntity = context.fallbackEntity || null;
    var currentMode = (context.initialMode === "preferredPick") ? "preferredPick" : "filter";

    return new Promise(function (resolve) {
      var modal = document.createElement('div');
      modal.className = 'ropro-modal ropro-globe-modal';

      var frame = document.createElement('div');
      frame.className = 'ropro-globe-frame';

      var iframe = document.createElement('iframe');
      var theme = document.body && document.body.classList && document.body.classList.contains('light-theme')
        ? 'light'
        : 'dark';
      var qs = new URLSearchParams();
      qs.set('theme', theme);
      if (__roproPickerTestModeCached) qs.set('test', '1');
      iframe.src = IFRAME_SRC_ORIGIN + '/globe/?' + qs.toString();

      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.setAttribute('title', 'RoPro Server Location Picker');

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ropro-globe-close';
      closeBtn.textContent = '×';
      closeBtn.setAttribute('aria-label', 'Close');

      frame.appendChild(iframe);
      frame.appendChild(closeBtn);
      modal.appendChild(frame);
      document.body.appendChild(modal);

      var settled = false;
      var readyTimer = null;
      var dataTimer = null;
      var timedOutSeq = 0;
      var dataPushInFlight = false;
      var dataPushCompleted = false;
      var fetchSeq = 0;
      var _roproFirstPostDone = false;

      function clearDataTimer() {
        if (dataTimer !== null) {
          clearTimeout(dataTimer);
          dataTimer = null;
        }
      }

      function cleanup() {
        window.removeEventListener('message', onMessage);
        document.removeEventListener('keydown', onKeyDown);
        closeBtn.removeEventListener('click', onCloseClick);
        modal.removeEventListener('click', onBackdropClick);
        if (readyTimer !== null) {
          clearTimeout(readyTimer);
          readyTimer = null;
        }
        clearDataTimer();
        if (modal && modal.parentNode) {
          modal.parentNode.removeChild(modal);
        }
      }

      function finish(value) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      }

      readyTimer = setTimeout(function () {
        logPickerError('ERR-RGN-5002', 'iframe_ready_timeout');
        finish({ error: 'ERR-RGN-5002' });
      }, READY_TIMEOUT_MS);

      function isFiniteInRange(n, lo, hi) {
        return typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;
      }

      function showLockedNotice() {
        try {
          if (
            typeof roproApiAdapter === 'undefined' ||
            roproApiAdapter == null ||
            typeof roproApiAdapter.notifyVisualGateIssue !== 'function'
          ) {
            return;
          }
          roproApiAdapter.notifyVisualGateIssue(
            { reason: 'subscription_unknown' },
            { contextKey: 'server_filters' }
          );
        } catch (e) {
        }
      }

      function _roproPostGlobeData(payloadBuilder) {
        if (typeof payloadBuilder !== 'function') {
          throw new Error('_roproPostGlobeData requires a payload-builder callback');
        }
        if (_roproFirstPostDone) {
          iframe.contentWindow.postMessage(payloadBuilder(), '*');
          return Promise.resolve();
        }
        return _roproI18nReadyPromise.then(function () {
          _roproFirstPostDone = true;
          if (!iframe.contentWindow) return;
          iframe.contentWindow.postMessage(payloadBuilder(), '*');
        });
      }

      function postDataFailure(retryable, retryAfterMs) {
        if (settled || !iframe.contentWindow) return;
        var waitMs = (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0)
          ? Math.floor(retryAfterMs)
          : 0;
        _roproPostGlobeData(function buildFailurePayload() {
          return {
            type: 'ropro_globe_data',
            global: { ok: false },
            perPlace: null,
            placeId: placeId || null,
            mode: currentMode,
            errorRetryable: retryable === true,
            errorRetryAfterMs: waitMs,
            locale: buildLocaleForIframe()
          };
        });
      }

      function handleDataFailure(reason, retryable) {
        clearDataTimer();
        logPickerError('ERR-RGN-5007', reason);
        _recordRetryFailure();
        postDataFailure(retryable === true, _retryState.retryAt - Date.now());
      }

      function fetchAndPushData() {
        if (dataPushInFlight || dataPushCompleted) return;
        dataPushInFlight = true;
        _retryStateReady.then(startFetch);
      }

      function startFetch() {
        if (settled) {
          dataPushInFlight = false;
          return;
        }
        var waitMs = _retryWaitMs();
        if (waitMs > 0) {
          dataPushInFlight = false;
          clearDataTimer();
          postDataFailure(true, waitMs);
          return;
        }
        var mySeq = ++fetchSeq;

        var retryStateBeforeAttempt = _retryState;

        _recordRetryAttempt();

        clearDataTimer();
        dataTimer = setTimeout(function () {
          dataTimer = null;
          if (settled || mySeq !== fetchSeq) return;
          timedOutSeq = mySeq;
          dataPushInFlight = false;
          logPickerError('ERR-RGN-5007', 'data_timeout');
          _recordRetryFailure();
          postDataFailure(true, _retryState.retryAt - Date.now());
        }, DATA_TIMEOUT_MS);

        try {
          var globalReq = chrome.runtime.sendMessage({ greeting: 'GetGlobalServerLocations' });
          var perPlaceReq = placeId
            ? chrome.runtime.sendMessage({ greeting: 'GetServerLocationsForPlace', placeId: placeId })
            : Promise.resolve({ ok: true, datacenters: [] });
          Promise.all([globalReq, perPlaceReq]).then(function (results) {
            if (mySeq !== fetchSeq) {
              return;
            }
            dataPushInFlight = false;
            if (settled) return;

            var globalRes = results[0];
            var perPlaceRes = results[1];

            if (globalRes && globalRes.ok === false && globalRes.error === 'locked') {
              finish(null);
              showLockedNotice();
              return;
            }
            if (perPlaceRes && perPlaceRes.ok === false && perPlaceRes.error === 'locked') {
              finish(null);
              showLockedNotice();
              return;
            }

            if (isVerificationRefusalAnswer(globalRes) || isVerificationRefusalAnswer(perPlaceRes)) {
              clearDataTimer();
              _retryState = retryStateBeforeAttempt;
              _saveRetryState();
              finish({ error: 'verification_required' });
              return;
            }

            if (!isGlobalPayloadUsable(globalRes)) {
              var globalRetryable = isRetryableFailure(globalRes);
              if (timedOutSeq === mySeq) {
                postDataFailure(globalRetryable, _retryState.retryAt - Date.now());
                return;
              }
              handleDataFailure('global_' + failureLabel(globalRes), globalRetryable);
              return;
            }

            if (!iframe.contentWindow) return;

            var availableEntities = [];
            if (perPlaceRes && perPlaceRes.ok !== false) {
              if (Array.isArray(perPlaceRes.datacenters)) {
                for (var adc = 0; adc < perPlaceRes.datacenters.length; adc++) {
                  var dcRow = perPlaceRes.datacenters[adc];
                  if (dcRow && dcRow.count > 0
                      && typeof dcRow.location === "string"
                      && dcRow.location.length > 0
                      && dcRow.location.length <= MAX_LOCATION_LEN) {
                    availableEntities.push({ kind: 'city', id: dcRow.location });
                  }
                }
              }
            }

            var preferredLatLon = null;
            if (preferredDatacenter != null
                && typeof preferredDatacenter.lat === "number"
                && typeof preferredDatacenter.lon === "number"
                && isFinite(preferredDatacenter.lat) && isFinite(preferredDatacenter.lon)) {
              preferredLatLon = { lat: preferredDatacenter.lat, lon: preferredDatacenter.lon };
            }

            var currentlyServingEntity = null;
            if (regionHit === "fallback_match" && fallbackEntity != null
                && fallbackEntity.kind === 'city'
                && typeof fallbackEntity.id === "string"
                && fallbackEntity.id.length > 0) {
              currentlyServingEntity = { kind: 'city', id: fallbackEntity.id };
            } else if (preferredDatacenter != null
                && (regionHit === "preferred_match" || regionHit == null)
                && typeof preferredDatacenter.location === "string"
                && preferredDatacenter.location.length > 0) {
              currentlyServingEntity = { kind: 'city', id: preferredDatacenter.location };
            }

            var hasPlaceId = (placeId != null);
            _roproPostGlobeData(function buildPayload() {
              var perPlaceDcCounts = perPlaceRes
                ? buildPerPlaceCountMap(perPlaceRes.datacenters, 'location')
                : null;
              var aGlobal = globalRes ? Object.assign({}, globalRes, {
                datacenters: augmentPinArray(globalRes.datacenters, hasPlaceId, perPlaceDcCounts, 'location'),
              }) : null;
              var aPerPlace = perPlaceRes ? Object.assign({}, perPlaceRes, {
                datacenters: augmentPinArray(perPlaceRes.datacenters, hasPlaceId),
              }) : null;
              return {
                type: 'ropro_globe_data',
                global: aGlobal,
                perPlace: aPerPlace,
                placeId: placeId || null,
                mode: currentMode,
                availableEntities: availableEntities,
                preferredLatLon: preferredLatLon,
                currentlyServingEntity: currentlyServingEntity,
                preferredDatacenter: preferredDatacenter,
                regionHit: regionHit,
                fallbackEntity: fallbackEntity,
                locale: buildLocaleForIframe()
              };
            }).then(function () {
              if (settled) return;
              dataPushCompleted = true;
              clearDataTimer();
              _recordRetrySuccess();
            }).catch(function () {
            });
          }).catch(function () {
            if (mySeq !== fetchSeq) {
              return;
            }
            dataPushInFlight = false;
            if (settled) return;
            if (timedOutSeq === mySeq) return;
            handleDataFailure('send_message_rejected', true);
          });
        } catch (e) {
          dataPushInFlight = false;
          handleDataFailure('send_message_threw', true);
        }
      }

      function onMessage(event) {
        if (event.origin !== SANDBOXED_IFRAME_ORIGIN && event.origin !== IFRAME_SRC_ORIGIN) return;
        if (event.source !== iframe.contentWindow) return;

        var d = event.data;
        if (!d || typeof d !== 'object' || Array.isArray(d)) return;
        if (typeof d.type !== 'string') return;

        if (d.type === 'ropro_globe_ready') {
          if (readyTimer !== null) {
            clearTimeout(readyTimer);
            readyTimer = null;
          }
          fetchAndPushData();
          return;
        }

        if (d.type === 'ropro_globe_request_data') {
          fetchAndPushData();
          return;
        }

        if (d.type === 'ropro_globe_cancel') {
          finish(null);
          return;
        }

        if (d.type === 'ropro_globe_mode_change') {
          var nextMode = (d.mode === 'preferredPick') ? 'preferredPick' : 'filter';
          currentMode = nextMode;
          dataPushCompleted = false;
          dataPushInFlight = false;
          fetchAndPushData();
          return;
        }

        if (d.type === 'ropro_globe_clear_preferred') {
          roproGlobePicker_clearPreferredDatacenter().then(function (resp) {
            if (!resp || resp.ok !== true) {
              console.warn(
                'RoPro globePicker: ClearPreferredDatacenter refused',
                resp && resp.error
              );
              return;
            }
            preferredDatacenter = null;
            regionHit = null;
            fallbackEntity = null;
            currentMode = 'preferredPick';
            dataPushCompleted = false;
            dataPushInFlight = false;
            fetchAndPushData();
          }).catch(function (err) {
            console.warn('RoPro globePicker: ClearPreferredDatacenter threw', err);
          });
          return;
        }

        if (d.type !== 'ropro_globe_pick') return;

        var sanitized = validatePick(d);
        if (sanitized === null) return;
        finish(sanitized);
      }

      function validatePick(d) {
        if (!d || typeof d !== 'object') return null;
        if (d.datacenterid !== undefined && d.datacenterid !== null) {
          return _emitInvalidPickBreadcrumb(d, 'legacy_dc_pick');
        }
        if (d.location === undefined || d.location === null) {
          return _emitInvalidPickBreadcrumb(d, 'missing_location');
        }
        if (typeof d.location !== 'string' || d.location.length === 0 || d.location.length > MAX_LOCATION_LEN) {
          return _emitInvalidPickBreadcrumb(d, 'bad_location');
        }
        if (!isFiniteInRange(d.lat, -90, 90)) {
          return _emitInvalidPickBreadcrumb(d, 'bad_lat');
        }
        if (!isFiniteInRange(d.lon, -180, 180)) {
          return _emitInvalidPickBreadcrumb(d, 'bad_lon');
        }

        var pickMode = (d.mode === 'filter') ? 'filter' : 'preferredPick';
        return { mode: pickMode, location: d.location.slice(0, MAX_LOCATION_LEN), lat: d.lat, lon: d.lon };
      }

      function _emitInvalidPickBreadcrumb(d, reason) {
        try {
          if (typeof globalThis !== 'undefined'
              && typeof globalThis.RoProBreadcrumbLogger !== 'undefined'
              && typeof globalThis.RoProBreadcrumbLogger.breadcrumb === 'function') {
            globalThis.RoProBreadcrumbLogger.breadcrumb('globePicker', 'invalidPick', { reason: reason });
          }
        } catch (_) {  }
        return null;
      }

      function onBackdropClick(event) {
        if (event.target === modal) finish(null);
      }

      function onCloseClick() {
        finish(null);
      }

      function onKeyDown(event) {
        if (event.key === 'Escape') finish(null);
      }

      window.addEventListener('message', onMessage);
      modal.addEventListener('click', onBackdropClick);
      closeBtn.addEventListener('click', onCloseClick);
      document.addEventListener('keydown', onKeyDown);
    });
  }

  function roproGlobePicker_getPreferredDatacenter() {
    return chrome.runtime.sendMessage({ greeting: 'GetPreferredDatacenter' });
  }

  function roproGlobePicker_setPreferredDatacenter(pick) {
    return chrome.runtime.sendMessage({ greeting: 'SetPreferredDatacenter', pick: pick });
  }

  function roproGlobePicker_clearPreferredDatacenter() {
    return chrome.runtime.sendMessage({ greeting: 'ClearPreferredDatacenter' });
  }

  function roproGlobePicker_showRetryPrompt() {
    return new Promise(function (resolve) {
      var backdrop = document.createElement('div');
      backdrop.className = 'ropro-modal ropro-globe-retry-modal';

      var panel = document.createElement('div');
      panel.className = 'ropro-globe-retry-panel';

      var message = document.createElement('p');
      message.className = 'ropro-globe-retry-message';
      message.textContent = "Couldn't load the location picker. Try again.";

      var buttonRow = document.createElement('div');
      buttonRow.className = 'ropro-globe-retry-buttons';

      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'ropro-globe-retry-button ropro-globe-retry-button-primary';
      retryBtn.textContent = 'Retry';

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'ropro-globe-retry-button ropro-globe-retry-button-secondary';
      cancelBtn.textContent = 'Cancel';

      var settled = false;
      function close(result) {
        if (settled) return;
        settled = true;
        if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
        resolve(result);
      }

      retryBtn.addEventListener('click', function () { close(true); });
      cancelBtn.addEventListener('click', function () { close(false); });
      backdrop.addEventListener('click', function (event) {
        if (event.target === backdrop) close(false);
      });

      buttonRow.appendChild(retryBtn);
      buttonRow.appendChild(cancelBtn);
      panel.appendChild(message);
      panel.appendChild(buttonRow);
      backdrop.appendChild(panel);
      document.body.appendChild(backdrop);
    });
  }

  function roproGlobePicker_openWithRetry(context) {
    return new Promise(function (resolve) {
      function attempt() {
        roproGlobePicker_openGlobePicker(context).then(function (result) {
          if (result && result.error === 'ERR-RGN-5002') {
            roproGlobePicker_showRetryPrompt().then(function (retry) {
              if (!retry) {
                resolve(null);
                return;
              }
              attempt();
            });
            return;
          }
          resolve(result);
        });
      }
      attempt();
    });
  }

  window.roproGlobePicker_openGlobePicker = roproGlobePicker_openGlobePicker;
  window.roproGlobePicker_openWithRetry = roproGlobePicker_openWithRetry;
  window.roproGlobePicker_getPreferredDatacenter = roproGlobePicker_getPreferredDatacenter;
  window.roproGlobePicker_setPreferredDatacenter = roproGlobePicker_setPreferredDatacenter;
  window.roproGlobePicker_clearPreferredDatacenter = roproGlobePicker_clearPreferredDatacenter;
})();
