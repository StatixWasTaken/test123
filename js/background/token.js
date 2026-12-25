
import { bgState } from './state.js';
import {
  parseRoProRestrictSettingsFromHomeHtml,
  refreshRoProRestrictSettings,
  refreshRoProDiscordVerified13PlusStatus,
} from './ageVerification.js';
import { setLocalStorage, getLocalStorage, getStorage } from './storage.js';
import { requestRoProApiOperationResponse } from './apiOperations.js';
import { stripTags } from './social.js';

export function loadToken() {
  return new Promise((resolve) => {
    async function handleTokenResponse(token, homeHtmlSnapshot) {
      bgState.myToken = token;
      await setLocalStorage("token", token);
      var restrictSettings = parseRoProRestrictSettingsFromHomeHtml(homeHtmlSnapshot);
      if (typeof restrictSettings === "boolean") {
        chrome.storage.sync.set({ restrictSettings: restrictSettings });
      }
      refreshRoProRestrictSettings(homeHtmlSnapshot).catch(function (e) {
        if (typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({ code: "ERR-EX-5005", operation: "refreshRoProRestrictSettings", message: e && e.message ? e.message : "restrict settings refresh failed", impact: "age_verification_degraded" });
        }
      });
      refreshRoProDiscordVerified13PlusStatus().catch(function (e) {
        if (typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({ code: "ERR-EX-5006", operation: "refreshRoProDiscordVerified13PlusStatus", message: e && e.message ? e.message : "discord verified status refresh failed", impact: "discord_verification_degraded" });
        }
      });
      resolve(token);
    }

    try {
      fetch("https://roblox.com/home")
        .then((response) => response.text())
        .then((data) => {
          var token = data
            .split("data-token=")[1]
            .split(">")[0]
            .replace('"', "")
            .replace('"', "")
            .split(" ")[0];
          handleTokenResponse(token, data);
        })
        .catch(function (e) {
          fetch("https://roblox.com")
            .then((response) => response.text())
            .then((data) => {
              var token = data
                .split("data-token=")[1]
                .split(">")[0]
                .replace('"', "")
                .replace('"', "")
                .split(" ")[0];
              handleTokenResponse(token, data);
            })
            .catch(function (e) {
              fetch("https://www.roblox.com/home")
                .then((response) => response.text())
                .then((data) => {
                  var token = data
                    .split("data-token=")[1]
                    .split(">")[0]
                    .replace('"', "")
                    .replace('"', "")
                    .split(" ")[0];
                  handleTokenResponse(token, data);
                })
                .catch(function (e) {
                  fetch("https://web.roblox.com/home")
                    .then((response) => response.text())
                    .then((data) => {
                      var token = data
                        .split("data-token=")[1]
                        .split(">")[0]
                        .replace('"', "")
                        .replace('"', "")
                        .split(" ")[0];
                      handleTokenResponse(token, data);
                    })
                    .catch(function (e) {
                      if (typeof RoProErrorLogger !== "undefined") {
                        RoProErrorLogger.logError({ code: "ERR-EX-5004", operation: "loadToken", message: "All 4 token URLs failed. Last: " + (e && e.message ? e.message : "unknown"), impact: "token_chain_exhausted" });
                      }
                    });
                });
            });
        });
    } catch (e) {
      console.warn("Token fetch failed. Using backup token fetch.");
      fetch("https://catalog.roblox.com/v1/catalog/items/details")
        .then((response) => response.headers.get("x-csrf-token"))
        .then((token) => {
          handleTokenResponse(token, null);
        })
        .catch(function (e) {
          console.warn("loadToken_backup failed:", e && e.message ? e.message : e);
        });
    }
  });
}

export async function sha256(message) {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hashHex;
}

function normalizeStoredAlertAction(rawAction) {
  return rawAction === "modal" ? "modal" : "link";
}

export async function handleAlert() {
  var timestamp = new Date().getTime();
  var operationResult = await requestRoProApiOperationResponse("ropro_handle_alert", {
    timestamp: timestamp,
  });
  var response = operationResult && operationResult.response ? operationResult.response : operationResult;
  if (response == null || (response && response._nullResponse) || !response.ok) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5060",
        operation: "handleAlert",
        message: "Alert fetch failed: " + (response == null ? "null response" : response._nullResponse ? "null response marker" : "HTTP " + (response.status || "unknown")),
        impact: "alerts_degraded",
      });
    }
    throw new Error("handleAlert fetch failed");
  }
  try {
    var data = JSON.parse(atob(await response.text()));
    if (data.alert == true) {
      var validationHash =
        "d6ed8dd6938b1d02ef2b0178500cd808ed226437f6c23f1779bf1ae729ed6804";
      var validation = response.headers.get(
        "validation" + (await sha256(timestamp % 1024)).split("a")[0]
      );
      if ((await sha256(validation)) == validationHash) {
        var alreadyAlertedSync = await getStorage("alreadyAlerted");
        var alreadyAlertedLocal = await getLocalStorage("alreadyAlerted");
        var alertPayload = JSON.stringify({
          message: stripTags(typeof data.message == "string" ? data.message : ""),
          link: stripTags(typeof data.link == "string" ? data.link : ""),
          linkText: stripTags(typeof data.linktext == "string" ? data.linktext : ""),
          alertAction: normalizeStoredAlertAction(data.alertaction),
        });
        if (alreadyAlertedSync != alertPayload && alreadyAlertedLocal != alertPayload) {
          setLocalStorage("rpAlert", alertPayload);
        }
      } else {
        setLocalStorage("rpAlert", "");
      }
    } else {
      setLocalStorage("rpAlert", "");
    }
  } catch (parseErr) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5061",
        operation: "handleAlert",
        message: "Alert response parse/processing failed: " + (parseErr && parseErr.message ? parseErr.message : "unknown"),
        impact: "alerts_degraded",
      });
    }
  }
}
