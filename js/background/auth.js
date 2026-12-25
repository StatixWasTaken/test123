
import {
  getStorage,
  setStorage,
  getLocalStorage,
  setLocalStorage,
  normalizeVerificationDictionary,
  saveVerificationTokens,
  restoreSavedVerificationToken,
  ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX,
} from './storage.js';
import { stripTags } from './social.js';
import { normalizeRoProBoolean } from './normalization.js';
import { bgState } from './state.js';
import { gameJoinTelemetry_resetCursorWindowState } from './gameJoinTelemetry.js';

var authenticatedUserIdCache = {
  userId: null,
  expiresAt: 0,
  promise: null,
  generation: 0,
  fetchSequence: 0,
  appliedFetchSequence: 0,
  signedOut: false,
};

export function normalizePositiveUserId(value) {
  var parsed = parseInt(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function getCurrentAuthenticatedUserId(forceRefreshOrOptions) {
  var forceRefresh = false;
  var noStorageFallback = false;
  if (forceRefreshOrOptions === true) {
    forceRefresh = true;
  } else if (forceRefreshOrOptions && typeof forceRefreshOrOptions === "object") {
    forceRefresh = forceRefreshOrOptions.forceRefresh === true;
    noStorageFallback = forceRefreshOrOptions.noStorageFallback === true;
  }
  var now = Date.now();
  if (
    !forceRefresh &&
    now < authenticatedUserIdCache.expiresAt &&
    (authenticatedUserIdCache.userId != null || authenticatedUserIdCache.signedOut === true)
  ) {
    return authenticatedUserIdCache.userId;
  }
  if (!forceRefresh && authenticatedUserIdCache.promise != null) {
    return await authenticatedUserIdCache.promise;
  }
  var myGeneration = authenticatedUserIdCache.generation;
  var myFetchSequence = ++authenticatedUserIdCache.fetchSequence;
  authenticatedUserIdCache.promise = (async function () {
    var rawRpUserID = await getStorage("rpUserID");
    var storedUserId = normalizePositiveUserId(rawRpUserID);
    if (
      rawRpUserID !== undefined &&
      rawRpUserID !== null &&
      storedUserId === null &&
      typeof RoProErrorLogger !== "undefined"
    ) {
      try {
        RoProErrorLogger.logError({
          code: "ERR-EX-5314",
          operation: "rp_user_id_invalid_shape_auth",
          message: "rpUserID storage value failed normalize (typeof " + typeof rawRpUserID + ")",
          impact: "user_id_silent_null",
        });
      } catch (_) {
      }
    }
    var fetchedUserId = null;
    var signedOutConfirmed = false;
    try {
      var response = await fetch("https://users.roblox.com/v1/users/authenticated", {
        credentials: "include",
      });
      if (response.ok) {
        var data = await response.json();
        if (data != null && typeof data === "object" && (data.id == null || typeof data.id !== "number")) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({
              code: "ERR-AU-5102",
              operation: "get_current_auth_user_id_contract",
              message: "Authenticated user response missing required id field. Got: " + JSON.stringify(data).substring(0, 200),
              impact: "auth_degraded",
            });
          }
        }
        fetchedUserId = normalizePositiveUserId(data && data.id);
      } else if (response.status === 401) {
        signedOutConfirmed = true;
      }
    } catch (e) {
      console.warn("get_current_auth_user_id fetch failed:", e && e.message ? e.message : e);
    }

    var resolvedUserId;
    if (noStorageFallback) {
      resolvedUserId = fetchedUserId;
    } else {
      resolvedUserId = fetchedUserId != null ? fetchedUserId : storedUserId;
    }
    if (myGeneration !== authenticatedUserIdCache.generation) {
      return resolvedUserId;
    }
    if (fetchedUserId != null || signedOutConfirmed) {
      if (myFetchSequence < authenticatedUserIdCache.appliedFetchSequence) {
        return resolvedUserId;
      }
      authenticatedUserIdCache.appliedFetchSequence = myFetchSequence;
    }
    if (fetchedUserId != null && fetchedUserId !== storedUserId) {
      if (storedUserId != null) {
        await handleAccountChange(fetchedUserId);
      } else {
        var latestStoredUserId = normalizePositiveUserId(await getStorage("rpUserID"));
        if (latestStoredUserId != null && latestStoredUserId !== fetchedUserId) {
          await handleAccountChange(fetchedUserId);
        } else {
          await setStorage("rpUserID", fetchedUserId);
        }
      }
    } else if (signedOutConfirmed && storedUserId != null) {
      await handleAccountChange(null);
      resolvedUserId = null;

      if (typeof RoProErrorLogger !== "undefined") {
        try {
          RoProErrorLogger.logError({
            code: "ERR-AU-4016",
            operation: "roblox_sign_out_detected",
            message: "Roblox returned 401 for authenticated user; cleared account-bound state",
            impact: "session_cleared",
          });
        } catch (_) {
        }
      }
    }
    if (fetchedUserId != null) {
      var restoreGeneration = authenticatedUserIdCache.generation;
      await restoreSavedVerificationToken(fetchedUserId, function () {
        return restoreGeneration === authenticatedUserIdCache.generation;
      });
    }
    authenticatedUserIdCache.userId = resolvedUserId;
    authenticatedUserIdCache.signedOut = signedOutConfirmed;
    bgState.roproSignedOut = signedOutConfirmed;
    authenticatedUserIdCache.expiresAt =
      Date.now() + (resolvedUserId == null && !signedOutConfirmed ? 5000 : 30000);
    return resolvedUserId;
  })();
  try {
    return await authenticatedUserIdCache.promise;
  } finally {
    authenticatedUserIdCache.promise = null;
  }
}

export var ROPRO_ROBLOX_PREMIUM_MEMBERSHIP_CACHE_KEY = "rpRobloxPremiumMembershipState";
export var ROPRO_ROBLOX_PREMIUM_MEMBERSHIP_TTL_MS = 30 * 60 * 1000;
var roproRobloxPremiumMembershipCache = {
  hydrated: false,
  userId: null,
  hasPremium: null,
  fetchedAt: 0,
  promise: null,
  promiseUserId: null,
};

export function normalizeRobloxPremiumMembershipResponse(payload) {
  if (payload === true || payload === false) {
    return payload;
  }
  if (typeof payload === "string") {
    var normalizedString = stripTags(payload).trim().toLowerCase();
    if (normalizedString === "true") {
      return true;
    }
    if (normalizedString === "false") {
      return false;
    }
    return null;
  }
  if (payload != null && typeof payload === "object" && !Array.isArray(payload)) {
    var candidateKeys = [
      "isPremium",
      "isPremiumMember",
      "isPremiumMembership",
      "isValidMembership",
      "isMembershipValid",
      "membershipValid",
      "hasPremium",
    ];
    for (var keyIndex = 0; keyIndex < candidateKeys.length; keyIndex++) {
      var key = candidateKeys[keyIndex];
      if (!Object.prototype.hasOwnProperty.call(payload, key)) {
        continue;
      }
      var normalizedBoolean = normalizeRoProBoolean(payload[key]);
      if (normalizedBoolean != null) {
        return normalizedBoolean;
      }
    }
  }
  return null;
}

export function normalizeRobloxPremiumMembershipCacheEntry(rawEntry) {
  if (rawEntry == null || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
    return null;
  }
  var normalizedUserId = normalizePositiveUserId(rawEntry.userId);
  var normalizedHasPremium =
    rawEntry.hasPremium === true || rawEntry.hasPremium === false
      ? rawEntry.hasPremium
      : null;
  var normalizedFetchedAt = Number.isFinite(rawEntry.fetchedAt)
    ? rawEntry.fetchedAt
    : parseInt(rawEntry.fetchedAt, 10);
  if (
    normalizedUserId == null ||
    normalizedHasPremium == null ||
    !Number.isFinite(normalizedFetchedAt) ||
    normalizedFetchedAt <= 0
  ) {
    return null;
  }
  return {
    userId: String(normalizedUserId),
    hasPremium: normalizedHasPremium,
    fetchedAt: Math.floor(normalizedFetchedAt),
  };
}

export async function hydrateRobloxPremiumMembershipCache() {
  if (roproRobloxPremiumMembershipCache.hydrated === true) {
    return;
  }
  roproRobloxPremiumMembershipCache.hydrated = true;
  var rawCacheEntry = await getLocalStorage(ROPRO_ROBLOX_PREMIUM_MEMBERSHIP_CACHE_KEY);
  var normalizedEntry = normalizeRobloxPremiumMembershipCacheEntry(rawCacheEntry);
  if (normalizedEntry == null) {
    return;
  }
  roproRobloxPremiumMembershipCache.userId = normalizedEntry.userId;
  roproRobloxPremiumMembershipCache.hasPremium = normalizedEntry.hasPremium;
  roproRobloxPremiumMembershipCache.fetchedAt = normalizedEntry.fetchedAt;
}

export async function persistRobloxPremiumMembershipCache() {
  await setLocalStorage(ROPRO_ROBLOX_PREMIUM_MEMBERSHIP_CACHE_KEY, {
    userId: roproRobloxPremiumMembershipCache.userId,
    hasPremium: roproRobloxPremiumMembershipCache.hasPremium,
    fetchedAt: roproRobloxPremiumMembershipCache.fetchedAt,
  });
}

export function hasFreshRobloxPremiumMembershipCache(userId, now) {
  return (
    typeof userId === "string" &&
    userId.length > 0 &&
    roproRobloxPremiumMembershipCache.userId === userId &&
    (roproRobloxPremiumMembershipCache.hasPremium === true ||
      roproRobloxPremiumMembershipCache.hasPremium === false) &&
    Number.isFinite(roproRobloxPremiumMembershipCache.fetchedAt) &&
    now <
      roproRobloxPremiumMembershipCache.fetchedAt +
        ROPRO_ROBLOX_PREMIUM_MEMBERSHIP_TTL_MS
  );
}

export async function fetchRobloxPremiumMembershipFromApi(userId) {
  try {
    var response = await fetch(
      "https://premiumfeatures.roblox.com/v1/users/" + userId + "/validate-membership",
      {
        credentials: "include",
      }
    );
    if (!response.ok) {
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        return { resolved: true, hasPremium: false };
      }
      return { resolved: false, hasPremium: null };
    }
    var text = "";
    try {
      text = await response.text();
    } catch (e) {}
    var parsedResponse = text;
    if (typeof text === "string" && text.trim().length > 0) {
      try {
        parsedResponse = JSON.parse(text);
      } catch (e) {}
    }
    var normalizedMembership = normalizeRobloxPremiumMembershipResponse(parsedResponse);
    if (normalizedMembership == null) {
      return { resolved: false, hasPremium: null };
    }
    return { resolved: true, hasPremium: normalizedMembership };
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-AU-5101",
        operation: "fetch_roblox_premium_membership",
        message: e && e.message ? e.message : String(e),
        impact: "auth_degraded",
      });
    }
    return { resolved: false, hasPremium: null };
  }
}

export async function getRobloxPremiumMembershipStatus() {
  await hydrateRobloxPremiumMembershipCache();
  var authenticatedUserId = normalizePositiveUserId(await getCurrentAuthenticatedUserId());
  if (authenticatedUserId == null) {
    return {
      hasPremium: false,
      source: "no_user",
      fresh: true,
    };
  }
  var normalizedUserId = String(authenticatedUserId);
  var now = Date.now();
  if (hasFreshRobloxPremiumMembershipCache(normalizedUserId, now)) {
    return {
      hasPremium: roproRobloxPremiumMembershipCache.hasPremium === true,
      source: "cache",
      fresh: true,
    };
  }

  if (
    roproRobloxPremiumMembershipCache.promise != null &&
    roproRobloxPremiumMembershipCache.promiseUserId === normalizedUserId
  ) {
    return await roproRobloxPremiumMembershipCache.promise;
  }
  roproRobloxPremiumMembershipCache.promiseUserId = normalizedUserId;
  var requestPromise = (async function () {
    var refreshedMembership = await fetchRobloxPremiumMembershipFromApi(normalizedUserId);
    if (refreshedMembership.resolved === true) {
      if (roproRobloxPremiumMembershipCache.promiseUserId === normalizedUserId) {
        roproRobloxPremiumMembershipCache.userId = normalizedUserId;
        roproRobloxPremiumMembershipCache.hasPremium = refreshedMembership.hasPremium === true;
        roproRobloxPremiumMembershipCache.fetchedAt = Date.now();
        await persistRobloxPremiumMembershipCache();
      }
      return {
        hasPremium: refreshedMembership.hasPremium === true,
        source: "network",
        fresh: true,
      };
    }
    return {
      hasPremium: false,
      source: "network_error",
      fresh: false,
    };
  })();
  roproRobloxPremiumMembershipCache.promise = requestPromise;
  try {
    return await requestPromise;
  } finally {
    if (roproRobloxPremiumMembershipCache.promise === requestPromise) {
      roproRobloxPremiumMembershipCache.promise = null;
      roproRobloxPremiumMembershipCache.promiseUserId = null;
    }
  }
}

function removeLocalStorageExceptSavedTokens() {
  return new Promise(function (resolve) {
    chrome.storage.local.get(null, function (items) {
      if (chrome.runtime.lastError || items == null) {
        chrome.storage.local.clear(resolve);
        return;
      }
      var keysToRemove = Object.keys(items).filter(function (key) {
        return key.indexOf(ROPRO_SAVED_VERIFICATION_TOKEN_PREFIX) !== 0;
      });
      chrome.storage.local.remove(keysToRemove, function () {
        if (chrome.runtime.lastError) {
          chrome.storage.local.clear(resolve);
          return;
        }
        resolve();
      });
    });
  });
}

async function handleAccountChange(newValue) {
  console.log(
    newValue == null
      ? "[RoPro] Roblox sign-out detected, clearing session state"
      : "[RoPro] Account change detected, resetting session for user: " + newValue
  );

  authenticatedUserIdCache.userId = null;
  authenticatedUserIdCache.expiresAt = 0;
  authenticatedUserIdCache.promise = null;
  authenticatedUserIdCache.signedOut = false;
  bgState.roproSignedOut = false;
  authenticatedUserIdCache.generation++;
  roproRobloxPremiumMembershipCache.userId = null;
  roproRobloxPremiumMembershipCache.hasPremium = null;
  roproRobloxPremiumMembershipCache.fetchedAt = 0;
  roproRobloxPremiumMembershipCache.promise = null;
  roproRobloxPremiumMembershipCache.promiseUserId = null;
  bgState.roproContractStateCache = null;
  bgState.roproContractStatePromise = null;

  var settings = await getStorage("rpSettings");
  var installId = await getLocalStorage("rpContractInstallId");
  var signingKey = await getLocalStorage("rpContractSigningKey");
  var keyId = await getLocalStorage("rpContractKeyId");

  await saveVerificationTokens(normalizeVerificationDictionary(await getStorage("userVerification")));

  gameJoinTelemetry_resetCursorWindowState();

  await removeLocalStorageExceptSavedTokens();
  await new Promise(function (resolve) { chrome.storage.sync.clear(resolve); });

  gameJoinTelemetry_resetCursorWindowState();

  if (typeof installId === "string" && installId.length > 0) {
    await setLocalStorage("rpContractInstallId", installId);
  }
  if (typeof signingKey === "string" && signingKey.length > 0) {
    await setLocalStorage("rpContractSigningKey", signingKey);
    await setLocalStorage("rpContractKeyId", keyId);
  }
  if (typeof settings !== "undefined") {
    await setStorage("rpSettings", settings);
  }
  if (newValue != null) {
    await setStorage("rpUserID", newValue);
  }
}
