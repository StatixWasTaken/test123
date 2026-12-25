
import {
  fetchRoProAuthenticatedAgeBracket,
  refreshRoProDiscordVerified13PlusStatus,
  refreshRoProRestrictSettings,
} from './ageVerification.js';
import { setStorage, getStorage, getLocalStorage, setLocalStorage } from './storage.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { loadGlobalTheme } from './themes.js';
import { loadSettings } from './featureGating.js';

var SUBSCRIPTION_TIER_ALIAS_MAP_SW = {
  free: "free_tier",
  free_tier: "free_tier",
  plus: "standard_tier",
  standard: "standard_tier",
  standard_tier: "standard_tier",
  rex: "pro_tier",
  pro: "pro_tier",
  pro_tier: "pro_tier",
  ultra: "pro_tier",
  ultra_tier: "pro_tier",
};

function canonicalSubscriptionAlias(value) {
  if (typeof value !== "string") return null;
  var normalized = value.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SUBSCRIPTION_TIER_ALIAS_MAP_SW, normalized)
    ? SUBSCRIPTION_TIER_ALIAS_MAP_SW[normalized]
    : null;
}

function isKnownSubscriptionAlias(value) {
  return canonicalSubscriptionAlias(value) !== null;
}

var subscriptionPromise = [];

export async function validateUser() {
  var response = await fetch("https://users.roblox.com/v1/users/authenticated", {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to validate user");
  }
  var data = await response.json();
  var userID = data.id;
  var ageBracketInfo = await fetchRoProAuthenticatedAgeBracket();
  var verifiedAgeStatus = await refreshRoProDiscordVerified13PlusStatus();
  if (ageBracketInfo != null) {
    await setStorage("restrictSettings", ageBracketInfo.isUnder13 === true);
    await setStorage("cachedIsUnder13", ageBracketInfo.isUnder13 === true);
    if (ageBracketInfo.ageBracket != null) {
      await setStorage("cachedAgeBracket", ageBracketInfo.ageBracket);
    }
  }
  var validationPayload = {
    userId: data.id,
    username: data.name,
  };
  if (ageBracketInfo != null) {
    if (ageBracketInfo.ageBracket != null) {
      validationPayload.ageBracket = ageBracketInfo.ageBracket;
    }
    validationPayload.isUnder13 = ageBracketInfo.isUnder13 === true;
  } else {
    var cachedIsUnder13 = await getStorage("cachedIsUnder13");
    var cachedAgeBracket = await getStorage("cachedAgeBracket");
    if (typeof cachedIsUnder13 === "boolean") {
      validationPayload.isUnder13 = cachedIsUnder13;
    }
    if (typeof cachedAgeBracket === "number") {
      validationPayload.ageBracket = cachedAgeBracket;
    }
  }
  if (verifiedAgeStatus != null && verifiedAgeStatus.verifiedAgeInfo != null) {
    validationPayload.ageVerified = verifiedAgeStatus.verifiedAgeInfo.isVerified === true;
    if (typeof verifiedAgeStatus.verifiedAgeInfo.verifiedAge === "number") {
      validationPayload.verifiedAge = verifiedAgeStatus.verifiedAgeInfo.verifiedAge;
    }
  }
  if (verifiedAgeStatus != null && verifiedAgeStatus.ageGroupInfo != null) {
    if (
      verifiedAgeStatus.ageGroupInfo.isChecked === true ||
      verifiedAgeStatus.ageGroupInfo.isChecked === false
    ) {
      validationPayload.ageChecked = verifiedAgeStatus.ageGroupInfo.isChecked;
    }
    if (
      verifiedAgeStatus.ageGroup13Plus === true ||
      verifiedAgeStatus.ageGroup13Plus === false
    ) {
      validationPayload.ageGroup13Plus = verifiedAgeStatus.ageGroup13Plus;
    }
  }
  var validationData = await executeRoProApiOperation(
    "ropro_validate_user",
    validationPayload
  );
  if (isRoProApiError(validationData) || validationData == "err") {
    throw new Error("User validation failed.");
  }
  if (typeof validationData === "string" && validationData.includes(",")) {
    userID = parseInt(validationData.split(",")[0]);
    var username = validationData.split(",")[1].split(",")[0];
    await setStorage("rpUserID", userID);
    await setStorage("rpUsername", username);
    var existingGlobalTheme = await getStorage("globalTheme");
    if (typeof existingGlobalTheme !== "string" || existingGlobalTheme.length === 0) {
      loadGlobalTheme();
    }
  }
}

export async function fetchSubscription() {
  var subscriptionResponse = await executeRoProApiOperation(
    "ropro_get_subscription_with_key",
    {}
  );
  if (isRoProApiError(subscriptionResponse)) {
    throw new Error("Failed to fetch subscription.");
  }
  if (typeof subscriptionResponse !== "string" || subscriptionResponse.length === 0) {
    throw new Error("Subscription response shape invalid.");
  }
  return subscriptionResponse;
}

export async function getCachedSubscription() {
  var cachedSubscription = await getLocalStorage("rpSubscription");
  var canonical = canonicalSubscriptionAlias(cachedSubscription);
  if (canonical !== null) {
    if (canonical !== cachedSubscription) {
      await setLocalStorage("rpSubscription", canonical);
    }
    return canonical;
  }
  if (cachedSubscription === undefined || cachedSubscription === null) {
    return null;
  }
  if (typeof RoProErrorLogger !== "undefined") {
    try {
      RoProErrorLogger.logError({
        code: "ERR-EX-5311",
        operation: "get_cached_subscription_invalid_shape",
        message: "rpSubscription shape invalid (typeof " + typeof cachedSubscription + ")",
        impact: "tier_unknown_fail_closed",
      });
    } catch (_) {
    }
  }
  await setLocalStorage("rpSubscription", null);
  return null;
}

export async function getSubscription() {
  if (subscriptionPromise.length == 0) {
    subscriptionPromise.push(
      new Promise(async (resolve) => {
        getLocalStorage("rpSubscriptionFreshness").then(async (freshness) => {
          var retryAt = await getLocalStorage("rpSubscriptionRetryAt");
          var retryDue = typeof retryAt !== "number" || Date.now() >= retryAt;
          if ((!freshness || Date.now() >= freshness + 300 * 1000) && retryDue) {
            try {
              await validateUser();
              var subscription = await fetchSubscription();
              var canonical = canonicalSubscriptionAlias(subscription);
              if (canonical !== null) {
                await setLocalStorage("rpSubscription", canonical);
                subscription = canonical;
              } else {
                subscription = await getCachedSubscription();
              }
              await setLocalStorage("rpSubscriptionFreshness", Date.now());
              await setLocalStorage("rpSubscriptionRetryAt", 0);
              try { await setLocalStorage("_rpSubFailCount", 0); } catch (_) {}
              resolve(subscription);
            } catch (e) {
              var failCount = 0;
              try {
                var stored = await getLocalStorage("_rpSubFailCount");
                if (typeof stored === "number" && stored > 0) failCount = stored;
              } catch (_) {}
              failCount++;
              var baseMs = 120 * 1000;
              var maxMs = 900 * 1000;
              var exponentialMs = Math.min(baseMs * Math.pow(2, failCount - 1), maxMs);
              var jitteredMs = Math.round(exponentialMs * (0.5 + 0.5 * Math.random()));
              try { await setLocalStorage("rpSubscriptionRetryAt", Date.now() + jitteredMs); } catch (_) {}
              try { await setLocalStorage("_rpSubFailCount", failCount); } catch (_) {}
              resolve(await getCachedSubscription());
            }
          } else {
            resolve(await getCachedSubscription());
          }
        });
      })
    );
    var myPromise = await subscriptionPromise[0];
    subscriptionPromise = [];
    return myPromise;
  } else {
    var myPromise = await subscriptionPromise[0];
    subscriptionPromise = [];
    return myPromise;
  }
}

export async function getRoProLastOnlinePresencePayload() {
  var visibilitySetting = await loadSettings("lastOnlinePrivacy");
  return {
    isVisible: visibilitySetting === true,
    timezone: "local",
  };
}

export async function refreshRoProLastOnlinePresence(forceSync) {
  try {
    var nextPayload = await getRoProLastOnlinePresencePayload();
    var cachedState = await getLocalStorage("rpLastOnlinePresenceState");
    var now = Date.now();
    var minIntervalMs = nextPayload.isVisible ? 10 * 60 * 1000 : 60 * 60 * 1000;
    var cachedLastSentAt =
      cachedState != null && Number.isFinite(cachedState.lastSentAt)
        ? cachedState.lastSentAt
        : 0;
    var shouldSync =
      forceSync === true ||
      cachedState == null ||
      cachedState.isVisible !== nextPayload.isVisible ||
      cachedState.timezone !== nextPayload.timezone ||
      now >= cachedLastSentAt + minIntervalMs;
    if (!shouldSync) {
      return "SKIPPED";
    }
    var response = await executeRoProApiOperation(
      "ropro_update_last_online_presence",
      nextPayload
    );
    if (isRoProApiError(response)) {
      return "ERROR";
    }
    await setLocalStorage("rpLastOnlinePresenceState", {
      isVisible: nextPayload.isVisible,
      timezone: nextPayload.timezone,
      lastSentAt: now,
    });
    return response;
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5124",
        operation: "refresh_last_online_presence",
        message: e && e.message ? e.message : String(e),
        impact: "feature_degraded",
      });
    }
    return "ERROR";
  }
}
