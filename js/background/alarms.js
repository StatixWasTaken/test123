import { getDisabledFeatures } from './settings.js';
import { getTimePlayed } from './playtime.js';
import { handleAlert } from './token.js';
import { refreshRoProLastOnlinePresence } from './subscription.js';
import { loadToken } from './token.js';
import { tradeNotifierCheck } from './tradeNotifier.js';
import { getRoProContractState, generateRoProUuid } from './contractState.js';
import { setLocalStorage } from './storage.js';


function incrementTelemetryFailCount() {
  return new Promise(function (resolve) {
    chrome.storage.local.get(["_telemetryFailCount"], function (s) {
      var failCount = (s._telemetryFailCount || 0) + 1;
      chrome.storage.local.set(
        {
          _telemetryFailCount: failCount,
          _telemetryBackoffUntil: failCount >= 3 ? Date.now() + 2 * 60 * 60 * 1000 : 0,
        },
        resolve
      );
    });
  });
}

function ropro_error_telemetry_attempt() {
  return new Promise(function (resolve, reject) {
    if (typeof RoProErrorLogger === "undefined") { resolve(); return; }

    if (typeof globalThis._errorTelemetryInFlight !== "undefined" && globalThis._errorTelemetryInFlight) {
      if (typeof globalThis._errorTelemetryStarted === "number" && Date.now() - globalThis._errorTelemetryStarted > 30000) {
        globalThis._errorTelemetryInFlight = false;
      } else {
        resolve();
        return;
      }
    }
    globalThis._errorTelemetryInFlight = true;
    globalThis._errorTelemetryStarted = Date.now();

    try {
      chrome.storage.local.get(
        ["_telemetryFailCount", "_telemetryBackoffUntil"],
        function (s) {
          var failCount = s._telemetryFailCount || 0;
          var backoffUntil = s._telemetryBackoffUntil || 0;
          if (failCount >= 3 && Date.now() < backoffUntil) {
            globalThis._errorTelemetryInFlight = false;
            resolve();
            return;
          }

          RoProErrorLogger.getUnsentErrors(function (errors) {
            if (errors.length === 0) {
              globalThis._errorTelemetryInFlight = false;
              resolve();
              return;
            }
            var batch = errors.slice(0, 10);
            var payload = {
              batch_id: generateRoProUuid(),
              install_id: "",
              ext_version: chrome.runtime.getManifest().version || "unknown",
              browser: navigator.userAgent,
              platform: navigator.platform || "unknown",
              batch_timestamp: new Date().toISOString(),
              errors: batch.map(function (e) {
                return {
                  code: e.code,
                  operation: e.operation,
                  message: e.message || null,
                  request_id: e.request_id,
                  backend_code: e.backend_code,
                  feature: e.feature,
                  impact: e.impact,
                  page_url_path: (function() {
                    if (!e.page_url) return null;
                    try { return new URL(e.page_url).pathname; }
                    catch (_) { return null; }
                  })(),
                  timestamp: e.timestamp,
                  count: (typeof e.count === "number" && e.count > 0) ? e.count : 1,
                };
              }),
            };
            getRoProContractState().then(function (state) {
              payload.install_id = state.installId || "unknown";
              fetch("https://telemetry.ropro.io/v1/errors", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              })
                .then(function (resp) {
                  if (resp.ok) {
                    RoProErrorLogger.markSent(
                      batch.map(function (e) {
                        return e.id;
                      })
                    );
                    chrome.storage.local.set({
                      _telemetryFailCount: 0,
                      _telemetryBackoffUntil: 0,
                    });
                    globalThis._errorTelemetryInFlight = false;
                    resolve();
                  } else if (resp.status === 413) {
                    RoProErrorLogger.markSent(
                      batch.map(function (e) {
                        return e.id;
                      })
                    );
                    console.warn('[RoPro telemetry] Batch too large (413), dropping from telemetry');
                    globalThis._errorTelemetryInFlight = false;
                    resolve();
                  } else if (resp.status === 429) {
                    globalThis._errorTelemetryInFlight = false;
                    resolve();
                  } else {
                    globalThis._errorTelemetryInFlight = false;
                    reject(new Error("Telemetry POST returned HTTP " + resp.status));
                  }
                })
                .catch(function (e) {
                  if (typeof RoProErrorLogger !== "undefined") {
                    RoProErrorLogger.logError({ code: "ERR-EX-5041", operation: "errorTelemetry_send", message: "Telemetry POST to telemetry.ropro.io failed: " + (e && e.message ? e.message : "unknown"), impact: "telemetry_degraded" });
                  }
                  globalThis._errorTelemetryInFlight = false;
                  reject(e instanceof Error ? e : new Error(e && e.message ? e.message : "telemetry_send_failed"));
                });
            }).catch(function (e) {
              if (typeof RoProErrorLogger !== "undefined") {
                RoProErrorLogger.logError({ code: "ERR-EX-5042", operation: "errorTelemetry_contractState", message: "Contract state retrieval failed: " + (e && e.message ? e.message : "unknown"), impact: "telemetry_degraded" });
              }
              globalThis._errorTelemetryInFlight = false;
              reject(e instanceof Error ? e : new Error(e && e.message ? e.message : "contract_state_failed"));
            });
          });
        }
      );
    } catch (e) {
      globalThis._errorTelemetryInFlight = false;
      if (typeof RoProErrorLogger !== "undefined") {
        RoProErrorLogger.logError({ code: "ERR-EX-5100", operation: "error_telemetry_alarm", message: e && e.message ? e.message : String(e), impact: "telemetry_loss" });
      }
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

function ropro_error_telemetry_alarm_func() {
  return withAlarmRetry(ropro_error_telemetry_attempt, {
    maxRetries: 2,
    baseMs: 15000,
    maxMs: 60000,
    onExhausted: function () {
      return incrementTelemetryFailCount();
    },
  });
}

export function flushErrorTelemetryNow() {
  ropro_error_telemetry_alarm_func();
}

async function withAlarmRetry(fn, { maxRetries = 2, baseMs = 15000, maxMs = 60000, onExhausted } = {}) {
  try {
    for (var attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await fn();
        return;
      } catch (e) {
        if (attempt === maxRetries) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-EX-5062",
              operation: "withAlarmRetry",
              message: "Alarm retry exhausted after " + (maxRetries + 1) + " attempts: " + (e && e.message ? e.message : "unknown"),
              impact: "feature_degraded",
            });
          }
          if (onExhausted) {
            try {
              await onExhausted(e);
            } catch (onExhaustedErr) {
              if (typeof RoProErrorLogger !== "undefined") {
                RoProErrorLogger.logError({
                  code: "ERR-EX-5063",
                  operation: "withAlarmRetry.onExhausted",
                  message: "onExhausted hook failed: " + (onExhaustedErr && onExhaustedErr.message ? onExhaustedErr.message : "unknown"),
                  impact: "feature_degraded",
                });
              }
            }
          }
          return;
        }
        var delayMs = Math.min(maxMs, baseMs * Math.pow(2, attempt));
        var jitteredMs = Math.round(delayMs * (0.5 + 0.5 * Math.random()));
        await new Promise(function (r) { setTimeout(r, jitteredMs); });
      }
    }
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5063",
        operation: "withAlarmRetry",
        message: "Unexpected wrapper error: " + (e && e.message ? e.message : "unknown"),
        impact: "feature_degraded",
      });
    }
  }
}

export function registerAlarms() {

const ropro_alarms = {
  disabled_features_alarm: {
    func: function () {
      return withAlarmRetry(getDisabledFeatures, {
        maxRetries: 2, baseMs: 15000, maxMs: 60000,
        onExhausted: function () { return setLocalStorage("disabledFeaturesRetryAt", new Date().getTime() + 30 * 60 * 1000); },
      });
    },
    period: 30,
  },
  experience_playtime_alarm: { func: getTimePlayed, period: 1 },
  ropro_alerts_alarm: {
    func: function () {
      return withAlarmRetry(handleAlert, {
        maxRetries: 2, baseMs: 15000, maxMs: 30000,
        onExhausted: function () { return setLocalStorage("rpAlert", ""); },
      });
    },
    period: 30,
  },
  last_online_presence_alarm: {
    func: function () {
      refreshRoProLastOnlinePresence(false);
    },
    period: 10,
  },
  load_token_alarm: { func: loadToken, period: 5 },
  trade_notifier_alarm: { func: tradeNotifierCheck, period: 1 },
  ropro_error_telemetry_alarm: {
    func: ropro_error_telemetry_alarm_func,
    period: 10,
  },
};

chrome.alarms.onAlarm.addListener((alarm) => {
  if (typeof globalThis.RoProBreadcrumbLogger !== 'undefined') {
    globalThis.RoProBreadcrumbLogger.breadcrumb('lifecycle', 'alarm_fired', { name: alarm.name });
  }
  return ropro_alarms[alarm.name]?.func?.();
});

(function () {
  for (const alarm_name in ropro_alarms) {
    const targetPeriod = ropro_alarms[alarm_name].period;
    const alarmName = alarm_name;
    chrome.alarms.get(alarmName, (existing) => {
      if (!existing) {
        var delay = Math.random() * targetPeriod;
        chrome.alarms.create(alarmName, {
          periodInMinutes: targetPeriod,
          delayInMinutes: delay,
        });
      } else if (existing.periodInMinutes !== targetPeriod) {
        chrome.alarms.create(alarmName, {
          periodInMinutes: targetPeriod,
          delayInMinutes: 0,
        });
      }
    });
  }
})();

}
