import { bgState } from './state.js';
import { getStorage, setStorage, getLocalStorage, setLocalStorage, isCurrentUserVerified } from './storage.js';
import { loadSettings, loadSettingValidity, loadSettingValidityInfo, loadVisualGateState, loadVisualGateStates, is_gate_unlocked, buildUnreadVisualGateState, buildUnreadVisualGateStates } from './featureGating.js';
import { getSubscription, refreshRoProLastOnlinePresence } from './subscription.js';
import { loadToken } from './token.js';
import { getCurrentAuthenticatedUserId } from './auth.js';
import { mutualFriends, mutualFollowers, mutualFollowing, mutualFavorites } from './social.js';
import { mutualGroups } from './social.js';
import { mutualItems, mutualLimiteds } from './mutualInventory.js';
import { getSharedTradableInventory, getSharedQuickEquipInventory, declineBots } from './inventoryLoaders.js';
import { getProfileValue } from './profileValue.js';
import { loadTradesData, loadTradesType, inboundsCache } from './tradeNotifier.js';
import { requestTradeDetailV2, fetchItemValues } from './trades.js';
import { fetchWithRetry, singleFlight } from './robloxRetry.js';
import { recordRateLimit, isHostRateLimited } from './rateLimitMonitor.js';
import { randomServer, serverFilterNotFull, serverFilterRandomShuffle, serverFilterReverseOrder, maxPlayerCount, primeRoProServerFilterSample, getGlobalServerLocations, getServerLocationsForPlace, fetchDatacenterCandidates, roproMapVerificationRefusal } from './serverFiltering.js';
import { loadGlobalTheme, verifyUser } from './themes.js';
import { normalizeRoProString, normalizeRoProInteger, isRoProUrl } from './normalization.js';
import { executeRoProApiOperation, isRoProApiError, isAllowedBackgroundMessageSender, sendInvalidMessageResponse, hasExactMessageKeys, normalizeMessagePayload, normalizeMessageUrl, getUrlActionPolicy, getUrlProxySecurityProbeState, recordUrlProxyProbe, resetUrlProxySecurityProbeState } from './apiOperations.js';
import { flushErrorTelemetryNow } from './alarms.js';
import { gameJoinTelemetry_maybeSample, gameJoinTelemetry_resetCursorWindowState } from './gameJoinTelemetry.js';

function proxyHostOf(url) {
  try {
    return new URL(url).hostname;
  } catch (e) {
    return "";
  }
}

function recordProxyRateLimit(url) {
  var host = proxyHostOf(url);
  if (host.length > 0) {
    recordRateLimit("proxy:" + host, undefined, host);
  }
}

var PROXY_RETRY_PROFILES = {
  avatar_wearing:    { maxAttempts: 3, base: 1200, max: 6000, curve: "linear", retryAfterCapMs: 8000 },
  avatar_cost:       { maxAttempts: 3, base: 1200, max: 6000, curve: "linear", retryAfterCapMs: 8000 },
  trade_item:        { maxAttempts: 4, base: 1200, max: 6000, curve: "linear", retryAfterCapMs: 8000 },
  avatar_thumbnails: { maxAttempts: 2, base: 800,  max: 6000, curve: "linear", retryAfterCapMs: 8000 },
  trade_render:      { maxAttempts: 4, base: 1500, max: 8000, curve: "linear", retryAfterCapMs: 8000 },
};

function governedRetryOptions(rlSurface, host) {
  if (
    typeof rlSurface !== "string" ||
    !Object.prototype.hasOwnProperty.call(PROXY_RETRY_PROFILES, rlSurface)
  ) {
    return null;
  }
  var profile = PROXY_RETRY_PROFILES[rlSurface];
  return {
    maxAttempts: profile.maxAttempts,
    backoff: { base: profile.base, max: profile.max, curve: profile.curve, jitter: 250 },
    retryAfterCapMs: profile.retryAfterCapMs,
    onRateLimited: function () {
      recordRateLimit(rlSurface, undefined, host);
    },
    breakerOpen: function () {
      return isHostRateLimited(host);
    },
  };
}

function ropro_validate_preferred_datacenter(v) {
  if (v === null || v === undefined) return null;
  if (typeof v !== "object") return null;

  if (v.datacenterid !== undefined && v.datacenterid !== null) return _emitRejectBreadcrumb(v, 'legacy_dc_pick');
  if (v.location === undefined || v.location === null) return _emitRejectBreadcrumb(v, 'missing_location');
  if (typeof v.location !== "string" || v.location.length === 0 || v.location.length > 128) return _emitRejectBreadcrumb(v, 'bad_location');
  if (typeof v.lat !== "number" || !Number.isFinite(v.lat) || v.lat < -90 || v.lat > 90) return _emitRejectBreadcrumb(v, 'bad_lat');
  if (typeof v.lon !== "number" || !Number.isFinite(v.lon) || v.lon < -180 || v.lon > 180) return _emitRejectBreadcrumb(v, 'bad_lon');

  return { location: v.location.slice(0, 128), lat: v.lat, lon: v.lon };
}

function _emitRejectBreadcrumb(v, reason) {
  try {
    if (typeof globalThis !== 'undefined'
        && typeof globalThis.RoProBreadcrumbLogger !== 'undefined'
        && typeof globalThis.RoProBreadcrumbLogger.breadcrumb === 'function') {
      globalThis.RoProBreadcrumbLogger.breadcrumb('validator', 'preferredDatacenterRejected', { reason: reason });
    }
  } catch (_) {}
  return null;
}

export function registerMessageHandler() {

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  if (!isAllowedBackgroundMessageSender(sender)) {
    sendInvalidMessageResponse(sendResponse, "forbidden", "invalid_sender");
    return true;
  }

  if (request.greeting === 'LogBreadcrumb') {
    if (Array.isArray(request.breadcrumbs) && typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
      for (var bc = 0; bc < request.breadcrumbs.length; bc++) {
        var b = request.breadcrumbs[bc];
        globalThis.RoProBreadcrumbLogger.breadcrumb(b.category, b.action, b.data);
      }
    }
    return;
  }

  var _breadcrumbSkipGreetings = {
    'GetSetting': true,
    'GetSettingValidity': true,
    'GetSettingValidityInfo': true
  };
  if (request.greeting && request.greeting !== 'LogBreadcrumb' &&
      !_breadcrumbSkipGreetings[request.greeting] &&
      typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
    globalThis.RoProBreadcrumbLogger.breadcrumb('message', 'ContentToSW', {
      greeting: request.greeting,
      sender_origin: (sender && sender.tab && sender.tab.url) ?
        (function () { try { return new URL(sender.tab.url).origin; } catch (e) { return ''; } })() : ''
    });
  }

  var requestAction =
    request != null &&
    typeof request === "object" &&
    !Array.isArray(request) &&
    typeof request.greeting === "string"
      ? normalizeRoProString(request.greeting, 64)
      : null;
  if (requestAction == null) {
    sendInvalidMessageResponse(sendResponse, "unknown", "missing_or_invalid_greeting");
    return true;
  }

  switch (requestAction) {
    case "RoProApiRequest":
      if (
        !hasExactMessageKeys(request, ["greeting", "operation", "payload"], [
          "greeting",
          "operation",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "operation"], [
          "greeting",
          "operation",
        ])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var operationName = normalizeRoProString(request.operation, 128);
      var operationPayload =
        request.payload == null ? {} : request.payload;
      if (operationName == null || typeof operationPayload !== "object") {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_request");
        break;
      }
      executeRoProApiOperation(operationName, operationPayload, {
        pageUrl: sender && sender.tab && sender.tab.url,
      })
        .then(function (data) {
          sendResponse(data);
        })
        .catch(function () {
          sendResponse({ _roproError: true, code: "ERR-NW-4003", operation: operationName });
        });
      break;
    case "GetURL":
      if (
        !hasExactMessageKeys(request, ["greeting", "url", "rlSurface"], ["greeting", "url"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var messageUrl = normalizeMessageUrl(request.url, "GetURL");
      if (messageUrl == null) {
        sendResponse("ERROR");
        break;
      }
      if (isRoProUrl(messageUrl)) {
        recordUrlProxyProbe("GetURL", "deny", messageUrl, "self_call_blocked", null, getUrlActionPolicy("GetURL"));
        sendResponse("ERROR");
        break;
      }
      var getRetryOptions = governedRetryOptions(request.rlSurface, proxyHostOf(messageUrl));
      if (getRetryOptions != null) {
        singleFlight("get:" + request.rlSurface + ":" + messageUrl, async function () {
          var result = await fetchWithRetry(function (signal) {
            return fetch(messageUrl, { signal: signal });
          }, getRetryOptions);
          if (result.status !== "ok") {
            return "ERROR";
          }
          var governedText = "";
          try {
            governedText = await result.response.text();
          } catch (e) {
            return "ERROR";
          }
          try {
            return JSON.parse(governedText);
          } catch (e) {
            return governedText;
          }
        })
          .then(function (value) {
            sendResponse(value);
          })
          .catch(function (e) {
            console.warn("GetURL (governed) failed:", e && e.message ? e.message : e);
            sendResponse("ERROR");
          });
        break;
      }
      fetch(messageUrl)
        .then(async (response) => {
          if (response.ok) {
            var data = await response.text();
            return data;
          } else {
            if (response.status === 429) {
              recordProxyRateLimit(messageUrl);
            }
            throw new Error("Get failed");
          }
        })
        .then((data) => {
          try {
            var json_data = JSON.parse(data);
            sendResponse(json_data);
          } catch (e) {
            sendResponse(data);
          }
        })
        .catch(function (e) {
          console.warn("GetURL failed:", e && e.message ? e.message : e);
          sendResponse("ERROR");
        });
      break;
    case "GetURLCached":
      if (
        !hasExactMessageKeys(request, ["greeting", "url"], ["greeting", "url"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var messageCachedUrl = normalizeMessageUrl(request.url, "GetURLCached");
      if (messageCachedUrl == null) {
        sendResponse("ERROR");
        break;
      }
      if (isRoProUrl(messageCachedUrl)) {
        recordUrlProxyProbe("GetURLCached", "deny", messageCachedUrl, "self_call_blocked", null, getUrlActionPolicy("GetURLCached"));
        sendResponse("ERROR");
        break;
      }
      fetch(messageCachedUrl, {
        headers: {
          "Cache-Control": "public, max-age=604800",
          Pragma: "public, max-age=604800",
        },
      })
        .then(async (response) => {
          if (response.ok) {
            var data = await response.text();
            return data;
          } else {
            if (response.status === 429) {
              recordProxyRateLimit(messageCachedUrl);
            }
            throw new Error("Get with cache failed");
          }
        })
        .then((data) => {
          try {
            var json_data = JSON.parse(data);
            sendResponse(json_data);
          } catch (e) {
            sendResponse(data);
          }
        })
        .catch(function (e) {
          console.warn("GetURLCached failed:", e && e.message ? e.message : e);
          sendResponse("ERROR");
        });
      break;
    case "PostURL":
      if (
        !hasExactMessageKeys(request, ["greeting", "url", "jsonData"], [
          "greeting",
          "url",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "url"], ["greeting", "url"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var postUrl = normalizeMessageUrl(request.url, "PostURL");
      if (postUrl == null) {
        sendResponse("ERROR");
        break;
      }
      if (isRoProUrl(postUrl)) {
        recordUrlProxyProbe("PostURL", "deny", postUrl, "self_call_blocked", null, getUrlActionPolicy("PostURL"));
        sendResponse("ERROR");
        break;
      }
      var postBody = normalizeMessagePayload(request.jsonData);
      if (postBody == null) {
        sendResponse("ERROR");
        break;
      }
      fetch(postUrl, {
        method: "POST",
        body: postBody,
      })
        .then(async (response) => {
          if (response.status === 429) {
            recordProxyRateLimit(postUrl);
          }
          if (!response.ok) {
            return "ERROR";
          }
          var postText = await response.text();
          try {
            var postParsed = JSON.parse(postText);
            if (
              postParsed != null &&
              typeof postParsed === "object" &&
              Array.isArray(postParsed.errors) &&
              postParsed.errors.length > 0
            ) {
              return "ERROR";
            }
          } catch (parseErr) {
          }
          return postText;
        })
        .then((data) => {
          sendResponse(data);
        })
        .catch(function (e) {
          console.warn("PostURL failed:", e && e.message ? e.message : e);
          sendResponse("ERROR");
        });
      break;
    case "CaptureErrorSnapshot":
      if (typeof globalThis.RoProErrorSnapshot !== 'undefined') {
        globalThis.RoProErrorSnapshot.captureSnapshot(function (snapshot) {
          sendResponse(snapshot);
        });
        return true;
      }
      sendResponse({});
      return true;
    case "NotifyGameLaunch":
      if (!hasExactMessageKeys(request, ["greeting", "placeId"], ["greeting", "placeId"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var launchPlaceId = normalizeRoProInteger(request.placeId, { min: 1 });
      if (launchPlaceId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_place_id");
        break;
      }
      gameJoinTelemetry_maybeSample(launchPlaceId).then(function (outcome) {
        try {
          if (typeof globalThis !== 'undefined'
              && typeof globalThis.RoProBreadcrumbLogger !== 'undefined'
              && typeof globalThis.RoProBreadcrumbLogger.breadcrumb === 'function') {
            globalThis.RoProBreadcrumbLogger.breadcrumb('gjt', 'launchSample', {
              placeId: launchPlaceId, outcome: outcome,
            });
          }
        } catch (_) {}
      }).catch(function () {  });
      sendResponse({ ok: true });
      break;
    case "PostValidatedURL":
      if (
        !hasExactMessageKeys(request, ["greeting", "url", "jsonData", "rlSurface"], [
          "greeting",
          "url",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "url", "rlSurface"], ["greeting", "url"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var validatedUrl = normalizeMessageUrl(request.url, "PostValidatedURL");
      var validatedBody = normalizeMessagePayload(request.jsonData);
      if (validatedUrl == null || validatedBody == null) {
        sendResponse(null);
        break;
      }
      if (isRoProUrl(validatedUrl)) {
        recordUrlProxyProbe("PostValidatedURL", "deny", validatedUrl, "self_call_blocked", null, getUrlActionPolicy("PostValidatedURL"));
        sendResponse(null);
        break;
      }
      function hasErrorEntries(data) {
        return (
          data != null &&
          typeof data === "object" &&
          Array.isArray(data.errors) &&
          data.errors.length > 0
        );
      }
      function isXsrfTokenErrorPayload(data) {
        if (!hasErrorEntries(data)) {
          return false;
        }
        for (var i = 0; i < data.errors.length; i++) {
          var error = data.errors[i];
          if (error == null || typeof error !== "object") {
            continue;
          }
          var message = typeof error.message === "string" ? error.message.toLowerCase() : "";
          if (
            message.includes("xsrf token invalid") ||
            message.includes("token validation failed")
          ) {
            return true;
          }
        }
        return false;
      }
      async function postValidatedUrlWithRetry(hasRetried) {
        if (bgState.myToken == null && !hasRetried) {
          try {
            await loadToken();
          } catch (e) {
            if (typeof RoProErrorLogger !== "undefined") {
              RoProErrorLogger.logError({ code: "ERR-MH-5100", operation: "post_validated_url_load_token", message: e && e.message ? e.message : String(e), impact: "auth_retry" });
            }
          }
        }
        try {
          var response = await fetch(validatedUrl, {
            method: "POST",
            headers: {
              "X-CSRF-TOKEN": bgState.myToken,
              "Content-Type": "application/json",
            },
            contentType: "application/json",
            body: validatedBody,
          });
          if (response.status === 429) {
            recordProxyRateLimit(validatedUrl);
          }
          var data = null;
          try {
            data = await response.json();
          } catch (e) {}
          if (response.ok) {
            if (data == null) {
              return { success: true };
            }
            if (typeof data !== "object" || data == null || !hasErrorEntries(data)) {
              return data;
            }
          }
          var hasXsrfError = isXsrfTokenErrorPayload(data);
          if (!hasRetried && (response.status === 403 || hasXsrfError)) {
            var headerToken = response.headers.get("x-csrf-token");
            if (typeof headerToken === "string" && headerToken.length > 0) {
              bgState.myToken = headerToken;
              await setLocalStorage("token", headerToken);
            } else {
              try {
                await loadToken();
              } catch (e) {
                if (typeof RoProErrorLogger !== "undefined") {
                  RoProErrorLogger.logError({ code: "ERR-MH-5101", operation: "post_validated_url_xsrf_retry_token", message: e && e.message ? e.message : String(e), impact: "auth_retry" });
                }
              }
            }
            return await postValidatedUrlWithRetry(true);
          }
          return null;
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5102", operation: "post_validated_url_fetch", message: e && e.message ? e.message : String(e), impact: "proxy_fetch_failed" });
          }
          return null;
        }
      }
      var validatedRetryOptions = governedRetryOptions(request.rlSurface, proxyHostOf(validatedUrl));
      if (validatedRetryOptions != null) {
        async function governedValidatedFetch(signal, hasRefreshed) {
          if (bgState.myToken == null && !hasRefreshed) {
            try {
              await loadToken();
            } catch (e) {
              if (typeof RoProErrorLogger !== "undefined") {
                RoProErrorLogger.logError({ code: "ERR-MH-5100", operation: "post_validated_url_load_token", message: e && e.message ? e.message : String(e), impact: "auth_retry" });
              }
            }
          }
          var response = await fetch(validatedUrl, {
            method: "POST",
            headers: {
              "X-CSRF-TOKEN": bgState.myToken,
              "Content-Type": "application/json",
            },
            body: validatedBody,
            signal: signal,
          });
          if (!hasRefreshed && response.status !== 429 && response.status < 500) {
            var needsRefresh = response.status === 403;
            if (!needsRefresh && response.ok) {
              try {
                needsRefresh = isXsrfTokenErrorPayload(await response.clone().json());
              } catch (e) {}
            }
            if (needsRefresh) {
              var headerToken = response.headers.get("x-csrf-token");
              if (typeof headerToken === "string" && headerToken.length > 0) {
                bgState.myToken = headerToken;
                await setLocalStorage("token", headerToken);
              } else {
                try {
                  await loadToken();
                } catch (e) {
                  if (typeof RoProErrorLogger !== "undefined") {
                    RoProErrorLogger.logError({ code: "ERR-MH-5101", operation: "post_validated_url_xsrf_retry_token", message: e && e.message ? e.message : String(e), impact: "auth_retry" });
                  }
                }
              }
              return await governedValidatedFetch(signal, true);
            }
          }
          return response;
        }
        var PV_GOVERNED_EMPTY = { success: true };
        singleFlight("pv:" + request.rlSurface + ":" + validatedUrl + ":" + validatedBody, async function () {
          var result = await fetchWithRetry(function (signal) {
            return governedValidatedFetch(signal, false);
          }, validatedRetryOptions);
          if (result.status !== "ok") {
            return null;
          }
          var governedData = null;
          try {
            governedData = await result.response.json();
          } catch (e) {
            return PV_GOVERNED_EMPTY;
          }
          if (governedData == null) {
            return PV_GOVERNED_EMPTY;
          }
          if (hasErrorEntries(governedData)) {
            return null;
          }
          return governedData;
        })
          .then(function (value) {
            sendResponse(value);
          })
          .catch(function (e) {
            if (typeof RoProErrorLogger !== "undefined") {
              RoProErrorLogger.logError({ code: "ERR-MH-5004", operation: "PostValidatedURL", message: "PostValidatedURL (governed) failed: " + (e && e.message ? e.message : "unknown"), impact: "proxy_fetch_failed" });
            }
            sendResponse(null);
          });
        break;
      }
      postValidatedUrlWithRetry(false)
        .then(function (data) {
          sendResponse(data);
        })
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5004", operation: "PostValidatedURL", message: "PostValidatedURL failed: " + (e && e.message ? e.message : "unknown"), impact: "proxy_fetch_failed" });
          }
          sendResponse(null);
        });
      break;
    case "GetExperiencesList":
      if (
        !hasExactMessageKeys(request, ["greeting", "page", "order", "seed"], ["greeting"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getExperiencesListHandler() {
        var expListResult = await executeRoProApiOperation("ropro_get_experiences_list", {
          page: request.page,
          order: request.order,
          seed: request.seed,
        });
        if (isRoProApiError(expListResult)) {
          sendResponse("ERROR");
          return;
        }
        sendResponse(expListResult);
      }
      getExperiencesListHandler();
      break;
    case "GetStatusCode":
      if (
        !hasExactMessageKeys(request, ["greeting", "url"], ["greeting", "url"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var statusUrl = normalizeMessageUrl(request.url, "GetStatusCode");
      if (statusUrl == null) {
        sendResponse("ERROR");
        break;
      }
      if (isRoProUrl(statusUrl)) {
        recordUrlProxyProbe("GetStatusCode", "deny", statusUrl, "self_call_blocked", null, getUrlActionPolicy("GetStatusCode"));
        sendResponse("ERROR");
        break;
      }
      fetch(statusUrl)
        .then((response) => sendResponse(response.status))
        .catch(function (e) {
          console.warn("GetStatusCode failed:", e && e.message ? e.message : e);
          sendResponse(null);
        });
      break;
    case "ValidateLicense":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      getSubscription().then(sendResponse);
      break;
    case "DeclineTrade":
      if (!hasExactMessageKeys(request, ["greeting", "tradeId"], ["greeting", "tradeId"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var tradeId = normalizeRoProInteger(request.tradeId, {
        min: 1,
      });
      if (tradeId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_trade_id");
        break;
      }
      fetch("https://trades.roblox.com/v1/trades/" + tradeId + "/decline", {
          method: "POST",
          headers: { "X-CSRF-TOKEN": bgState.myToken },
        })
        .then((response) => {
        if (response.ok) {
          sendResponse(response.status);
        } else {
          if (response.status == 403) {
            return fetch(
              "https://trades.roblox.com/v1/trades/" +
                parseInt(request.tradeId) +
                "/decline",
              {
                method: "POST",
                headers: {
                  "X-CSRF-TOKEN": response.headers.get("x-csrf-token"),
                },
              }
            ).then((response) => {
              sendResponse(response.status);
            });
          } else {
            sendResponse(response.status);
          }
        }
      })
        .catch(function (e) {
          console.warn("DeclineTrade failed:", e && e.message ? e.message : e);
          sendResponse({ ok: false, error: "fetch_failed" });
        });
      break;
    case "GetUserIDFresh":
    case "GetUserID":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      getCurrentAuthenticatedUserId(requestAction === "GetUserIDFresh")
        .then((userId) => {
          sendResponse(userId);
        })
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5007", operation: "GetUserID", message: "GetUserID failed: " + (e && e.message ? e.message : "unknown"), impact: "auth_degraded" });
          }
          sendResponse(null);
        });
      break;
    case "GetCachedTrades":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      sendResponse(inboundsCache);
      break;
    case "DoCacheTrade":
      if (!hasExactMessageKeys(request, ["greeting", "tradeId"], ["greeting", "tradeId"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var tradeIdToCache = normalizeRoProInteger(request.tradeId, {
        min: 1,
      });
      if (tradeIdToCache == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_trade_id");
        break;
      }
      function loadInbound(id) {
        if (id in inboundsCache && inboundsCache[id] != null) {
          sendResponse([inboundsCache[id], 1]);
        } else {
          async function loadTradeDetails() {
            var myUserId = await getCurrentAuthenticatedUserId();
            var result = await requestTradeDetailV2(id, myUserId);
            if (result.ok) {
              var normalizedTrade = result.trade;
              inboundsCache[normalizedTrade.id] = normalizedTrade;
              sendResponse([normalizedTrade, 0]);
            } else {
              sendResponse(result.status);
            }
          }
          loadTradeDetails();
        }
      }
      loadInbound(tradeIdToCache);
      break;
    case "GetUsername":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getUsername() {
        var username = await getStorage("rpUsername");
        sendResponse(username);
      }
      getUsername();
      break;
    case "GetUserTradableInventory":
      if (
        !hasExactMessageKeys(request, ["greeting", "userID", "allowStale", "prewarm"], [
          "greeting",
          "userID",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var tradableUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (tradableUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function getTradableInventory() {
        var result = await getSharedTradableInventory(tradableUserId, {
          allowStale: request.allowStale !== false,
          refreshStale: true,
        });
        if (request.prewarm === true) {
          sendResponse({
            ok: result.ok === true,
            data: [],
            cacheStatus:
              result != null && typeof result === "object" ? result.cacheStatus : null,
          });
          return;
        }
        if (result.ok) {
          var inventory = result.data;
          sendResponse({
            ok: true,
            data: inventory,
            cacheStatus: result.cacheStatus || "network",
          });
        } else {
          sendResponse({
            ok: false,
            code: result.code || "failed",
            error: result.error || "Failed to load tradable inventory.",
            data: [],
          });
        }
      }
      getTradableInventory();
      break;
    case "GetUserQuickEquipInventory":
      if (
        !hasExactMessageKeys(request, ["greeting", "userID", "allowStale", "prewarm"], [
          "greeting",
          "userID",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var quickEquipUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (quickEquipUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function getQuickEquipInventory() {
        var result = await getSharedQuickEquipInventory(quickEquipUserId, {
          allowStale: request.allowStale !== false,
          refreshStale: true,
        });
        if (request.prewarm === true) {
          sendResponse({
            ok: result.ok === true,
            data: [],
            cacheStatus:
              result != null && typeof result === "object" ? result.cacheStatus : null,
          });
          return;
        }
        if (result.ok) {
          sendResponse({
            ok: true,
            data: result.data,
            cacheStatus: result.cacheStatus || "network",
          });
        } else {
          sendResponse({
            ok: false,
            code: result.code || "failed",
            error: result.error || "Failed to load quick equip inventory.",
            data: [],
          });
        }
      }
      getQuickEquipInventory();
      break;
    case "ServerFilterReverseOrder":
      if (!hasExactMessageKeys(request, ["greeting", "gameID"], ["greeting", "gameID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var reverseGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      if (reverseGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      async function getServerFilterReverseOrder() {
        var serverList = await serverFilterReverseOrder(reverseGameId);
        sendResponse(serverList);
      }
      getServerFilterReverseOrder();
      break;
    case "ServerFilterNotFull":
      if (!hasExactMessageKeys(request, ["greeting", "gameID"], ["greeting", "gameID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var notFullGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      if (notFullGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      async function getServerFilterNotFull() {
        var serverList = await serverFilterNotFull(notFullGameId);
        sendResponse(serverList);
      }
      getServerFilterNotFull();
      break;
    case "ServerFilterRandomShuffle":
      if (
        !hasExactMessageKeys(
          request,
          ["greeting", "gameID", "minServers", "refresh"],
          ["greeting", "gameID"]
        )
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var randomShuffleGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      var randomMinServers = normalizeRoProInteger(request.minServers, { min: 1 });
      if (randomShuffleGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      if (request.minServers != null && randomMinServers == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_min_servers");
        break;
      }
      async function getServerFilterRandomShuffle() {
        var serverList = await serverFilterRandomShuffle(
          randomShuffleGameId,
          randomMinServers,
          request.refresh === true
        );
        sendResponse(serverList);
      }
      getServerFilterRandomShuffle();
      break;
    case "PrimeServerFilterCache":
      if (!hasExactMessageKeys(request, ["greeting", "gameID", "refresh"], ["greeting", "gameID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var primeGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      if (primeGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      async function primeServerFilterCache() {
        var cacheStatus = await primeRoProServerFilterSample(
          primeGameId,
          request.refresh === true
        );
        sendResponse(cacheStatus);
      }
      primeServerFilterCache();
      break;
    case "GetGlobalServerLocations":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getGlobalServerLocationsHandler() {
        try {
          var gateUnlocked = await is_gate_unlocked("server_premium_filters_visibility");
          if (gateUnlocked !== true) {
            sendResponse({ ok: false, error: "locked" });
            return;
          }
        } catch (gateErr) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5027",
              operation: "GetGlobalServerLocations",
              message: "Region-selector broker gate check threw: " + (gateErr && gateErr.message ? gateErr.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "locked" });
          return;
        }
        try {
          var locations = await getGlobalServerLocations();
          sendResponse(roproMapVerificationRefusal(locations));
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5020",
              operation: "GetGlobalServerLocations",
              message: "GetGlobalServerLocations failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "fetch_failed" });
        }
      }
      getGlobalServerLocationsHandler();
      break;
    case "GetServerLocationsForPlace":
      if (!hasExactMessageKeys(request, ["greeting", "placeId"], ["greeting", "placeId"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var getServerLocationsPlaceId = normalizeRoProInteger(request.placeId, { min: 1 });
      if (getServerLocationsPlaceId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_place_id");
        break;
      }
      async function getServerLocationsForPlaceHandler() {
        try {
          var gateUnlocked = await is_gate_unlocked("server_premium_filters_visibility");
          if (gateUnlocked !== true) {
            sendResponse({ ok: false, error: "locked" });
            return;
          }
        } catch (gateErr) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5027",
              operation: "GetServerLocationsForPlace",
              message: "Region-selector broker gate check threw: " + (gateErr && gateErr.message ? gateErr.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "locked" });
          return;
        }
        try {
          var locations = await getServerLocationsForPlace(getServerLocationsPlaceId);
          sendResponse(roproMapVerificationRefusal(locations));
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5021",
              operation: "GetServerLocationsForPlace",
              message: "GetServerLocationsForPlace failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "fetch_failed" });
        }
      }
      getServerLocationsForPlaceHandler();
      break;
    case "GetPreferredDatacenter":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getPreferredDatacenterHandler() {
        try {
          if (Array.isArray(bgState.disabledFeatures) && bgState.disabledFeatures.includes("preferredRegionPicker")) {
            sendResponse({ ok: false, error: "disabled_feature" });
            return;
          }
          var result = await chrome.storage.sync.get("preferredDatacenter");
          var stored = result != null ? result.preferredDatacenter : null;
          sendResponse(ropro_validate_preferred_datacenter(stored));
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5022",
              operation: "GetPreferredDatacenter",
              message: "GetPreferredDatacenter failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse(null);
        }
      }
      getPreferredDatacenterHandler();
      break;
    case "SetPreferredDatacenter":
      if (!hasExactMessageKeys(request, ["greeting", "pick"], ["greeting", "pick"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function setPreferredDatacenterHandler() {
        try {
          if (Array.isArray(bgState.disabledFeatures) && bgState.disabledFeatures.includes("preferredRegionPicker")) {
            sendResponse({ ok: false, error: "disabled_feature" });
            return;
          }
          var pick = ropro_validate_preferred_datacenter(request.pick);
          if (pick === null && request.pick !== null) {
            if (typeof RoProErrorLogger !== "undefined") {
              RoProErrorLogger.logError({
                code: "ERR-RGN-5003",
                operation: "SetPreferredDatacenter",
                message: "SetPreferredDatacenter rejected invalid pick payload",
                impact: "input_rejected",
              });
            }
            sendResponse({ ok: false, error: "ERR-RGN-5003" });
            return;
          }
          await chrome.storage.sync.set({ preferredDatacenter: pick });
          sendResponse({ ok: true, pick: pick });
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5023",
              operation: "SetPreferredDatacenter",
              message: "SetPreferredDatacenter failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "storage_write_failed" });
        }
      }
      setPreferredDatacenterHandler();
      break;
    case "ClearPreferredDatacenter":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function clearPreferredDatacenterHandler() {
        try {
          if (Array.isArray(bgState.disabledFeatures) && bgState.disabledFeatures.includes("preferredRegionPicker")) {
            sendResponse({ ok: false, error: "disabled_feature" });
            return;
          }
          await chrome.storage.sync.remove("preferredDatacenter");
          sendResponse({ ok: true });
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5028",
              operation: "ClearPreferredDatacenter",
              message: "ClearPreferredDatacenter failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "storage_write_failed" });
        }
      }
      clearPreferredDatacenterHandler();
      break;
    case "GetDisabledFeatures":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      sendResponse(Array.isArray(bgState.disabledFeatures) ? bgState.disabledFeatures.slice() : []);
      break;
    case "FetchDatacenterCandidates":
      if (
        !hasExactMessageKeys(
          request,
          ["greeting", "placeId", "preferredLocation", "sortBy", "limit"],
          ["greeting", "placeId"]
        )
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var fetchCandidatesPlaceId = normalizeRoProInteger(request.placeId, { min: 1 });
      if (fetchCandidatesPlaceId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_place_id");
        break;
      }
      async function fetchDatacenterCandidatesHandler() {
        try {
          var gateUnlocked = await is_gate_unlocked("server_premium_filters_visibility");
          if (gateUnlocked !== true) {
            sendResponse({ ok: false, error: "locked" });
            return;
          }
        } catch (gateErr) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5027",
              operation: "FetchDatacenterCandidates",
              message: "Region-selector broker gate check threw: " + (gateErr && gateErr.message ? gateErr.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "locked" });
          return;
        }
        try {
          var options = {};
          if (
            typeof request.preferredLocation === "string" &&
            request.preferredLocation.length > 0
          ) {
            options.preferredLocation = request.preferredLocation.slice(0, 128);
          }
          if (request.sortBy !== undefined) options.sortBy = request.sortBy;
          if (request.limit !== undefined) options.limit = request.limit;
          var candidates = await fetchDatacenterCandidates(fetchCandidatesPlaceId, options);
          sendResponse(roproMapVerificationRefusal(candidates));
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5025",
              operation: "FetchDatacenterCandidates",
              message: "FetchDatacenterCandidates failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ ok: false, error: "fetch_failed" });
        }
      }
      fetchDatacenterCandidatesHandler();
      break;
    case "RandomServer":
      if (!hasExactMessageKeys(request, ["greeting", "placeId"], ["greeting", "placeId"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var randomServerPlaceId = normalizeRoProInteger(request.placeId, { min: 1 });
      if (randomServerPlaceId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_place_id");
        break;
      }
      async function randomServerHandler() {
        try {
          var result = await randomServer(randomServerPlaceId);
          sendResponse(result);
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5026",
              operation: "RandomServer",
              message: "RandomServer failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          sendResponse({ joined: false, regionHit: null, error: "random_server_failed" });
        }
      }
      randomServerHandler();
      break;
    case "ServerFilterMaxPlayers":
      if (
        !hasExactMessageKeys(request, ["greeting", "gameID", "count"], [
          "greeting",
          "gameID",
          "count",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "gameID"], [
          "greeting",
          "gameID",
        ])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var maxPlayerGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      var maxPlayerCountValue = normalizeRoProInteger(request.count, { min: 1 });
      if (maxPlayerGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      if (request.count != null && maxPlayerCountValue == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_count");
        break;
      }
      async function getServerFilterMaxPlayers() {
        var servers = await maxPlayerCount(maxPlayerGameId, maxPlayerCountValue);
        sendResponse(servers);
      }
      getServerFilterMaxPlayers();
      break;
    case "GetRandomServer":
      if (!hasExactMessageKeys(request, ["greeting", "gameID"], ["greeting", "gameID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var randomServerGameId = normalizeRoProInteger(request.gameID, { min: 1 });
      if (randomServerGameId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_game_id");
        break;
      }
      async function getRandomServer() {
        var randomServerElement = await randomServer(randomServerGameId);
        sendResponse(randomServerElement);
      }
      getRandomServer();
      break;
    case "GetProfileValue":
      if (
        !hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var profileUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (profileUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      getProfileValue(profileUserId)
        .then(sendResponse)
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5008", operation: "GetProfileValue", message: "GetProfileValue failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
          }
          sendResponse({ value: "Unavailable" });
        });
      break;
    case "GetSetting":
      if (!hasExactMessageKeys(request, ["greeting", "setting"], ["greeting", "setting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getSettings() {
        var setting = await loadSettings(request.setting);
        sendResponse(setting);
      }
      getSettings();
      break;
    case "GetVisualGate":
      if (
        !hasExactMessageKeys(request, ["greeting", "gateKey"], [
          "greeting",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "gate"], [
          "greeting",
        ])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getVisualGate() {
        var gate = normalizeRoProString(request.gateKey != null ? request.gateKey : request.gate, 128);
        if (gate == null) {
          sendInvalidMessageResponse(sendResponse, requestAction, "invalid_visual_gate_key");
          return;
        }
        var gateState = null;
        try {
          gateState = await loadVisualGateState(gate);
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5029",
              operation: "GetVisualGate",
              message: "GetVisualGate failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          gateState = buildUnreadVisualGateState(gate);
        }
        sendResponse(gateState);
      }
      getVisualGate();
      break;
    case "GetVisualGates":
      if (!hasExactMessageKeys(request, ["greeting", "gates"], ["greeting", "gates"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getVisualGates() {
        if (!Array.isArray(request.gates)) {
          sendResponse({});
          return;
        }
        var gates = null;
        try {
          gates = await loadVisualGateStates(request.gates);
        } catch (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-MH-5029",
              operation: "GetVisualGates",
              message: "GetVisualGates failed: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          gates = buildUnreadVisualGateStates(request.gates);
        }
        sendResponse(gates);
      }
      getVisualGates();
      break;
    case "GetUrlProxySecurityProbeState":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      sendResponse(getUrlProxySecurityProbeState());
      break;
    case "ResetUrlProxySecurityProbeState":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      sendResponse(resetUrlProxySecurityProbeState());
      break;
    case "GetTrades":
      if (!hasExactMessageKeys(request, ["greeting", "type"], ["greeting", "type"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getTradesType(type) {
        if (type == null || type.length === 0) {
          sendInvalidMessageResponse(sendResponse, requestAction, "invalid_trade_type");
          return;
        }
        var tradesType = await loadTradesType(type);
        if (tradesType == null) {
          sendResponse({ ok: false, error: "fetch_failed" });
          return;
        }
        sendResponse(tradesType);
      }
      getTradesType(normalizeRoProString(request.type, 45));
      break;
    case "GetTradesData":
      if (!hasExactMessageKeys(request, ["greeting", "type"], ["greeting", "type"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getTradesData(type) {
        if (type == null || type.length === 0) {
          sendInvalidMessageResponse(sendResponse, requestAction, "invalid_trade_type");
          return;
        }
        var tradesData = await loadTradesData(type);
        if (tradesData == null) {
          sendResponse({ ok: false, error: "fetch_failed" });
          return;
        }
        sendResponse(tradesData);
      }
      getTradesData(normalizeRoProString(request.type, 45));
      break;
    case "GetSettingValidity":
      if (!hasExactMessageKeys(request, ["greeting", "setting"], ["greeting", "setting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getSettingValidity() {
        var valid = await loadSettingValidity(request.setting);
        sendResponse(valid);
      }
      getSettingValidity();
      break;
    case "GetSettingValidityInfo":
      if (!hasExactMessageKeys(request, ["greeting", "setting"], ["greeting", "setting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getSettingValidityInfo() {
        var valid = await loadSettingValidityInfo(request.setting);
        sendResponse(valid);
      }
      getSettingValidityInfo();
      break;
    case "CheckVerification":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function getUserVerification() {
        sendResponse(await isCurrentUserVerified());
      }
      getUserVerification();
      return true;
      break;
    case "HandleUserVerification":
      if (
        !hasExactMessageKeys(request, ["greeting", "verification_code"], [
          "greeting",
          "verification_code",
        ])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function doUserVerification() {
        if (typeof request.verification_code !== "string") {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_verification_code");
        return;
      }
        const verifyResult = await verifyUser(request.verification_code);
        sendResponse(verifyResult === "success");
      }
      doUserVerification();
      return true;
      break;
    case "SyncSettings":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      setLocalStorage("rpSubscriptionFreshness", 0);
      setLocalStorage("rpSubscriptionRetryAt", 0);
      getSubscription().then(async function () {
        sendResponse("sync");
      });
      break;
    case "SyncLastOnlinePresence":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      refreshRoProLastOnlinePresence(true)
        .then(sendResponse)
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5009", operation: "SyncLastOnlinePresence", message: "SyncLastOnlinePresence failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
          }
          sendResponse("ERROR");
        });
      break;
    case "OpenOptions":
      if (!hasExactMessageKeys(request, ["greeting", "openBugReport"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      chrome.tabs.create({ url: chrome.runtime.getURL("/options.html" + (request.openBugReport === true ? "?openBugReport=true" : "")) })
        .then(function () {
          sendResponse({ ok: true });
        })
        .catch(function (e) {
          console.warn("OpenOptions failed:", e && e.message ? e.message : e);
          sendResponse({ ok: false, error: "tab_create_failed" });
        });
      break;
    case "GetSubscription":
      if (!hasExactMessageKeys(request, ["greeting", "setting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      getSubscription().then(sendResponse);
      break;
    case "DeclineBots":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function doDeclineBots() {
        var tradesDeclined = await declineBots();
        sendResponse(tradesDeclined);
      }
      doDeclineBots();
      break;
    case "GetMutualFriends":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var mutualUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (mutualUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualFriends() {
        var mutuals = await mutualFriends(mutualUserId);
        sendResponse(mutuals);
      }
      doGetMutualFriends();
      break;
    case "GetMutualFollowers":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var followerUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (followerUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualFollowers() {
        var mutuals = await mutualFollowers(followerUserId);
        sendResponse(mutuals);
      }
      doGetMutualFollowers();
      break;
    case "GetMutualFollowing":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var followingUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (followingUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualFollowing() {
        var mutuals = await mutualFollowing(followingUserId);
        sendResponse(mutuals);
      }
      doGetMutualFollowing();
      break;
    case "GetMutualFavorites":
      if (
        !hasExactMessageKeys(request, ["greeting", "userID", "assetType"], [
          "greeting",
          "userID",
        ]) &&
        !hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])
      ) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var favoritesUserId = normalizeRoProInteger(request.userID, { min: 1 });
      var favoriteAssetType = normalizeRoProInteger(request.assetType, { min: 1 });
      if (favoritesUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      if (request.assetType != null && favoriteAssetType == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_asset_type");
        break;
      }
      async function doGetMutualFavorites() {
        var mutuals = await mutualFavorites(favoritesUserId, favoriteAssetType);
        sendResponse(mutuals);
      }
      doGetMutualFavorites();
      break;
    case "GetMutualBadges":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var badgeUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (badgeUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualBadges() {
        var mutuals = await mutualFavorites(badgeUserId, request.assetType);
        sendResponse(mutuals);
      }
      doGetMutualBadges();
      break;
    case "GetMutualGroups":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var groupUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (groupUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualGroups() {
        var mutuals = await mutualGroups(groupUserId);
        sendResponse(mutuals);
      }
      doGetMutualGroups();
      break;
    case "GetMutualLimiteds":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var limitedUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (limitedUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualLimiteds() {
        var mutuals = await mutualLimiteds(limitedUserId);
        sendResponse(mutuals);
      }
      doGetMutualLimiteds();
      break;
    case "GetMutualItems":
      if (!hasExactMessageKeys(request, ["greeting", "userID"], ["greeting", "userID"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var itemUserId = normalizeRoProInteger(request.userID, { min: 1 });
      if (itemUserId == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_user_id");
        break;
      }
      async function doGetMutualItems() {
        var mutuals = await mutualItems(itemUserId);
        sendResponse(mutuals);
      }
      doGetMutualItems();
      break;
    case "GetItemValues":
      if (!hasExactMessageKeys(request, ["greeting", "assetIds"], ["greeting", "assetIds"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      fetchItemValues(request.assetIds).then(sendResponse);
      break;
    case "CreateInviteTab":
      if (!hasExactMessageKeys(request, ["greeting", "placeid", "key"], ["greeting", "placeid", "key"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var invitePlaceId = normalizeRoProInteger(request.placeid, { min: 1 });
      var inviteKey = normalizeRoProString(request.key, 64);
      if (invitePlaceId == null || inviteKey == null) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_invite_payload");
        break;
      }
      inviteKey = inviteKey.substring(0, 6).replace(/[^0-9a-z-]/gi, "");
      if (inviteKey.length === 0) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_invite_payload");
        return;
      }
      chrome.tabs.create(
        {
          url: "https://www.roblox.com/games/" + invitePlaceId,
          active: true,
        },
        function (tab) {
          if (chrome.runtime.lastError != null || tab == null) {
            console.warn("CreateInviteTab failed:", chrome.runtime.lastError != null ? chrome.runtime.lastError.message : "no tab");
            sendResponse({ ok: false, error: "tab_create_failed" });
            return;
          }
          function removeInviteTabListeners() {
            chrome.tabs.onUpdated.removeListener(tempListener);
            chrome.tabs.onRemoved.removeListener(inviteTabRemovedListener);
          }
          function inviteTabRemovedListener(tabId) {
            if (tabId === tab.id) {
              removeInviteTabListeners();
              sendResponse({ ok: false, error: "tab_closed" });
            }
          }
          function tempListener(tabId, info) {
            if (tabId == tab.id && info.status === "complete") {
              function sendInvitePayload(retriesLeft) {
                if (typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
                  globalThis.RoProBreadcrumbLogger.breadcrumb('message', 'SWToContent', {
                    type: 'invite',
                    tab_id: String(tabId)
                  });
                }
                chrome.tabs.sendMessage(tabId, {
                  type: "invite",
                  key: inviteKey,
                }, function () {
                  if (chrome.runtime.lastError != null && retriesLeft > 0) {
                    setTimeout(function () {
                      sendInvitePayload(retriesLeft - 1);
                    }, 600);
                  }
                });
              }
              sendInvitePayload(4);
              removeInviteTabListeners();
              setTimeout(function () {
                sendResponse(tab);
              }, 2000);
            }
          }
          chrome.tabs.onUpdated.addListener(tempListener);
          chrome.tabs.onRemoved.addListener(inviteTabRemovedListener);
        }
      );
      break;
    case "UpdateGlobalTheme":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      async function doLoadGlobalTheme() {
        await loadGlobalTheme();
        sendResponse();
      }
      doLoadGlobalTheme();
      break;
    case "ClearExtensionCache":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      (async function () {
        try {
          var isPlainObject = globalThis.RoProTypeGuards.isPlainObject;
          var isFilledString = function (value) { return typeof value === "string" && value.length > 0; };
          var isFiniteNumber = function (value) { return typeof value === "number" && Number.isFinite(value); };
          var KEEP_SYNC_KEYS = {
            subscriptionKey: isFilledString,
            rpSettings: isPlainObject,
            preferredDatacenter: function (value) { return ropro_validate_preferred_datacenter(value) != null; },
            foregroundOpacity: isFiniteNumber,
            backdropBlur: isFiniteNumber,
          };
          var KEEP_LOCAL_KEYS = {
            rpContractInstallId: isFilledString,
            timePlayed: isPlainObject,
            mostRecentServers: isPlainObject,
            showErrorNotifications: function (value) { return typeof value === "boolean"; },
          };
          var keysToRemove = function (items, keep) {
            return Object.keys(items).filter(function (key) {
              return !(Object.prototype.hasOwnProperty.call(keep, key) && keep[key](items[key]));
            });
          };

          gameJoinTelemetry_resetCursorWindowState();
          var localKeysToRemove = keysToRemove(await chrome.storage.local.get(null), KEEP_LOCAL_KEYS);
          var syncKeysToRemove = keysToRemove(await chrome.storage.sync.get(null), KEEP_SYNC_KEYS);

          if (syncKeysToRemove.length > 0) {
            await chrome.storage.sync.remove(syncKeysToRemove);
          }
          if (localKeysToRemove.length > 0) {
            await chrome.storage.local.remove(localKeysToRemove);
          }
          gameJoinTelemetry_resetCursorWindowState();

          console.log("[RoPro] ClearExtensionCache: done");
          sendResponse({success: true});
        } catch (e) {
          console.error("[RoPro] ClearExtensionCache: error", e);
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-MH-5103", operation: "clear_extension_cache", message: e && e.message ? e.message : String(e), impact: "cache_clear_failed" });
          }
          sendResponse({success: false});
        }
      })();
      break;
    case "GetErrorLog":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      if (typeof RoProErrorLogger !== "undefined") {
        RoProErrorLogger.getErrors(function (errors) {
          sendResponse(errors);
        });
      } else {
        sendResponse([]);
      }
      break;
    case "ClearErrorLog":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      if (typeof RoProErrorLogger !== "undefined") {
        RoProErrorLogger.clearErrors();
      }
      sendResponse({ ok: true });
      break;
    case "GetDiagnosticReport":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      if (typeof RoProErrorLogger !== "undefined") {
        RoProErrorLogger.buildDiagnosticReport(function (report) {
          sendResponse(report);
        });
      } else {
        sendResponse("Error logging not available.");
      }
      break;
    case "LogError":
      if (
        !hasExactMessageKeys(request, ["greeting", "error"], ["greeting", "error"])
      ) {
        sendResponse({ ok: false, reason: "invalid_message_shape" });
        break;
      }
      if (typeof RoProErrorLogger !== "undefined" && request.error && typeof request.error.code === "string") {
        RoProErrorLogger.logError({
          code: normalizeRoProString(request.error.code, 32) || "ERR-GN-5098",
          operation: normalizeRoProString(request.error.operation, 128) || "unknown",
          message: request.error.message ? normalizeRoProString(request.error.message, 256) : null,
          impact: normalizeRoProString(request.error.impact, 64) || "page_error",
          feature: request.error.feature ? normalizeRoProString(request.error.feature, 64) : null,
          page_url: request.error.page_url ? normalizeRoProString(request.error.page_url, 256) : null,
          breadcrumbs: Array.isArray(request.error.breadcrumbs) ? request.error.breadcrumbs.slice(0, 50) : null,
        });
      }
      sendResponse({ ok: true });
      break;
    case "I18nLanguageChanged":
      if (!hasExactMessageKeys(request, ["greeting", "code"], ["greeting", "code"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      var I18N_ALLOWED_CODES = {
        'en':1,'sq':1,'am':1,'ar':1,'bn':1,'bs':1,'bg':1,'my':1,'zh-CN':1,'zh-TW':1,
        'hr':1,'cs':1,'da':1,'nl':1,'et':1,'fil':1,'fi':1,'fr':1,'ka':1,'de':1,'el':1,
        'gu':1,'ha':1,'hi':1,'hu':1,'ig':1,'id':1,'it':1,'ja':1,'jv':1,'kn':1,'kk':1,
        'km':1,'ko':1,'ku':1,'lv':1,'lt':1,'ms':1,'ml':1,'mr':1,'nb':1,'or':1,'ps':1,
        'fa':1,'pl':1,'pt':1,'pa':1,'ro':1,'ru':1,'sr':1,'si':1,'sk':1,'sl':1,'es':1,
        'sw':1,'sv':1,'ta':1,'te':1,'th':1,'tr':1,'uk':1,'ur':1,'uz':1,'vi':1,'yo':1
      };
      if (typeof request.code !== 'string' || !I18N_ALLOWED_CODES[request.code]) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_language_code");
        break;
      }
      try {
        chrome.tabs.query({}, function (tabs) {
          for (var ti = 0; ti < tabs.length; ti++) {
            var tab = tabs[ti];
            try {
              chrome.tabs.sendMessage(tab.id, { greeting: 'I18nLanguageChanged', code: request.code }, function () {
                if (chrome.runtime.lastError) {  }
              });
            } catch (_) {  }
          }
        });
      } catch (_) {  }
      sendResponse({ ok: true });
      break;
    case "FlushErrorTelemetryNow":
      if (!hasExactMessageKeys(request, ["greeting"], ["greeting"])) {
        sendInvalidMessageResponse(sendResponse, requestAction, "invalid_message_shape");
        break;
      }
      flushErrorTelemetryNow();
      sendResponse({ ok: true });
      break;
    default:
      sendInvalidMessageResponse(sendResponse, requestAction, "invalid_action");
      break;
  }

  return true;
});

}
