import { getCurrentAuthenticatedUserId } from './auth.js';
import '../shared/typeGuards.js';
var isPlainObject = globalThis.RoProTypeGuards.isPlainObject;

export function getStorage(key) {
  return new Promise((resolve) => {
    chrome.storage.sync.get(key, function (obj) {
      if (chrome.runtime.lastError) {
        if (typeof RoProErrorLogger !== "undefined") {
          try {
            var lastErr = chrome.runtime.lastError.message || "lastError without message";
            RoProErrorLogger.logError({
              code: "ERR-EX-5320",
              operation: "storage_sync_get",
              message: "chrome.storage.sync.get(" + String(key) + ") failed: " + lastErr,
              impact: "storage_read_failed",
            });
          } catch (_) {
          }
        }
        resolve(undefined);
        return;
      }
      resolve(obj[key]);
    });
  });
}

export function normalizeVerificationUserId(value) {
  var parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return String(parsed);
}

export function normalizeVerificationToken(value) {
  if (typeof value !== "string") {
    return null;
  }
  var normalizedToken = value.trim();
  return normalizedToken.length === 0 ? null : normalizedToken;
}

export function normalizeVerificationDictionary(value) {
  if (typeof value === "undefined") {
    return null;
  }
  if (!isPlainObject(value)) {
    if (typeof RoProErrorLogger !== "undefined") {
      try {
        var shapeLabel = Array.isArray(value)
          ? "array"
          : (value === null ? "null" : typeof value);
        RoProErrorLogger.logError({
          code: "ERR-EX-5312",
          operation: "normalize_verification_dict",
          message: "userVerification shape invalid (typeof " + shapeLabel + ")",
          impact: "verification_silent_off",
        });
      } catch (_) {
      }
    }
    return null;
  }
  return value;
}

export function findVerificationTokenForUser(verificationDict, userID) {
  if (verificationDict == null || userID == null) {
    return null;
  }
  var normalizedUserId = normalizeVerificationUserId(userID);
  if (normalizedUserId == null) {
    return null;
  }

  var directToken = normalizeVerificationToken(verificationDict[normalizedUserId]);
  if (directToken != null) {
    return directToken;
  }

  var keys = Object.keys(verificationDict);
  for (var keyIndex = 0; keyIndex < keys.length; keyIndex++) {
    var key = keys[keyIndex];
    if (normalizeVerificationUserId(key) !== normalizedUserId) {
      continue;
    }
    var tokenForKey = normalizeVerificationToken(verificationDict[key]);
    if (tokenForKey != null) {
      return tokenForKey;
    }
  }
  return null;
}

export async function resolveActiveVerificationUserId(verificationDict) {
  if (verificationDict == null) {
    return null;
  }

  var rawRpUserID = await getStorage("rpUserID");
  var storedUserId = normalizeVerificationUserId(rawRpUserID);
  if (
    rawRpUserID !== undefined &&
    rawRpUserID !== null &&
    storedUserId === null &&
    typeof RoProErrorLogger !== "undefined"
  ) {
    try {
      RoProErrorLogger.logError({
        code: "ERR-EX-5314",
        operation: "rp_user_id_invalid_shape_verification",
        message: "rpUserID storage value failed normalize (typeof " + typeof rawRpUserID + ")",
        impact: "user_id_silent_null",
      });
    } catch (_) {
    }
  }
  if (storedUserId != null) {
    var storedToken = findVerificationTokenForUser(verificationDict, storedUserId);
    if (storedToken != null) {
      return storedUserId;
    }
  }

  var authenticatedUserId = normalizeVerificationUserId(await getCurrentAuthenticatedUserId());
  verificationDict = normalizeVerificationDictionary(await getStorage("userVerification"));
  if (verificationDict == null) {
    return null;
  }
  if (authenticatedUserId != null) {
    var authenticatedToken = findVerificationTokenForUser(
      verificationDict,
      authenticatedUserId
    );
    if (authenticatedToken != null) {
      if (authenticatedUserId !== storedUserId) {
        await setStorage("rpUserID", authenticatedUserId);
      }
      return authenticatedUserId;
    }
  }

  var keys = Object.keys(verificationDict);
  if (keys.length === 1) {
    var fallbackUserId = normalizeVerificationUserId(keys[0]);
    var fallbackToken = findVerificationTokenForUser(verificationDict, fallbackUserId);
    if (fallbackUserId != null && fallbackToken != null) {
      await setStorage("rpUserID", fallbackUserId);
      return fallbackUserId;
    }
  }

  return null;
}

export async function isCurrentUserVerified() {
  var userID = await resolveActiveVerificationUserId(
    normalizeVerificationDictionary(await getStorage("userVerification"))
  );
  if (userID == null) {
    return false;
  }
  var verificationDict = normalizeVerificationDictionary(await getStorage("userVerification"));
  return findVerificationTokenForUser(verificationDict, userID) != null;
}

export var ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX = "rpSavedVerificationToken:";

export async function saveVerificationTokens(verificationDict) {
  if (!isPlainObject(verificationDict)) {
    return true;
  }
  var allSaved = true;
  var keys = Object.keys(verificationDict);
  for (var keyIndex = 0; keyIndex < keys.length; keyIndex++) {
    var userId = normalizeVerificationUserId(keys[keyIndex]);
    var token = normalizeVerificationToken(verificationDict[keys[keyIndex]]);
    if (userId != null && token != null) {
      if ((await setLocalStorage(ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX + userId, token)) !== true) {
        allSaved = false;
      }
    }
  }
  return allSaved;
}

export async function restoreSavedVerificationToken(userId, isStillCurrent) {
  var normalizedUserId = normalizeVerificationUserId(userId);
  if (normalizedUserId == null) {
    return;
  }
  var savedValue = await getLocalStorage(ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX + normalizedUserId);
  if (savedValue === undefined) {
    return;
  }
  var savedToken = normalizeVerificationToken(savedValue);
  if (savedToken == null) {
    if (typeof RoProErrorLogger !== "undefined") {
      try {
        RoProErrorLogger.logError({
          code: "ERR-EX-5328",
          operation: "restore_saved_verification_token",
          message: "Saved verification token has a bad shape (typeof " + typeof savedValue + ")",
          impact: "verification_silent_off",
        });
      } catch (_) {
      }
    }
    return;
  }
  if (normalizeVerificationUserId(await getStorage("rpUserID")) !== normalizedUserId) {
    return;
  }
  var verificationDict = normalizeVerificationDictionary(await getStorage("userVerification"));
  if (findVerificationTokenForUser(verificationDict, normalizedUserId) != null) {
    return;
  }
  if ((await saveVerificationTokens(verificationDict)) !== true || !isStillCurrent()) {
    return;
  }
  await setStorage("userVerification", { [normalizedUserId]: savedToken });
}

export function setStorage(key, value) {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ [key]: value }, function () {
      if (chrome.runtime.lastError) {
        if (typeof RoProErrorLogger !== "undefined") {
          try {
            var lastErr = chrome.runtime.lastError.message || "lastError without message";
            RoProErrorLogger.logError({
              code: "ERR-EX-5321",
              operation: "storage_sync_set",
              message: "chrome.storage.sync.set(" + String(key) + ") failed: " + lastErr,
              impact: "storage_write_failed",
            });
          } catch (_) {
          }
        }
        resolve();
        return;
      }
      resolve();
    });
  });
}

function storageKeyForLog(key) {
  var keyText = String(key);
  return keyText.indexOf(ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX) === 0
    ? ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX + "*"
    : keyText;
}

export function getLocalStorage(key) {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, function (obj) {
      if (chrome.runtime.lastError) {
        if (typeof RoProErrorLogger !== "undefined") {
          try {
            var lastErr = chrome.runtime.lastError.message || "lastError without message";
            RoProErrorLogger.logError({
              code: "ERR-EX-5322",
              operation: "storage_local_get",
              message: "chrome.storage.local.get(" + storageKeyForLog(key) + ") failed: " + lastErr,
              impact: "storage_read_failed",
            });
          } catch (_) {
          }
        }
        resolve(undefined);
        return;
      }
      resolve(obj[key]);
    });
  });
}

export function setLocalStorage(key, value) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [key]: value }, function () {
      if (chrome.runtime.lastError) {
        if (typeof RoProErrorLogger !== "undefined") {
          try {
            var lastErr = chrome.runtime.lastError.message || "lastError without message";
            RoProErrorLogger.logError({
              code: "ERR-EX-5323",
              operation: "storage_local_set",
              message: "chrome.storage.local.set(" + storageKeyForLog(key) + ") failed: " + lastErr,
              impact: "storage_write_failed",
            });
          } catch (_) {
          }
        }
        resolve(false);
        return;
      }
      resolve(true);
    });
  });
}

export async function getCsrfTokenFromStorage() {
  var localToken = await getLocalStorage("token");
  if (localToken != null) {
    return localToken;
  }
  return getStorage("token");
}
