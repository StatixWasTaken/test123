
import { getStorage, setStorage, getLocalStorage, setLocalStorage } from './storage.js';
import { singleFlight } from './robloxRetry.js';
import { stripTags } from './social.js';
import { normalizeRoProInteger } from './normalization.js';

export function parseRoProRestrictSettingsFromHomeHtml(data) {
  if (typeof data !== "string" || data.length === 0) {
    return null;
  }
  return !(
    data.includes("data-isunder13=false") ||
    data.includes('data-isunder13="false"') ||
    data.includes("data-isunder13='false'")
  );
}

export function normalizeRoProAgeBracketValue(value) {
  if (value == null) {
    return null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.floor(value);
  }
  if (typeof value === "string") {
    var normalized = stripTags(value).trim();
    if (normalized.length === 0) {
      return null;
    }
    if (/^-?\d+$/.test(normalized)) {
      return parseInt(normalized, 10);
    }
    return normalized.toLowerCase();
  }
  return null;
}

export function isRoProAgeGroupKeyUnder13(ageGroupKey) {
  if (typeof ageGroupKey !== "string" || ageGroupKey.length === 0) {
    return null;
  }
  var lower = ageGroupKey.toLowerCase();
  if (
    lower.includes("under9") ||
    lower.includes("9to12") ||
    lower.includes("under13")
  ) {
    return true;
  }
  if (
    lower.includes("13to") ||
    lower.includes("16to") ||
    lower.includes("18to") ||
    lower.includes("over21") ||
    lower.includes("over13") ||
    lower.includes("over18") ||
    lower.includes("under18")
  ) {
    return false;
  }
  return null;
}

export function isRoProAgeBracketUnder13(ageBracket) {
  if (ageBracket == null) {
    return null;
  }
  if (typeof ageBracket === "number") {
    if (!Number.isFinite(ageBracket) || ageBracket < 0) {
      return null;
    }
    if (ageBracket === 1) {
      return true;
    }
    return false;
  }
  if (typeof ageBracket === "string") {
    if (ageBracket.includes("under")) {
      return true;
    }
    if (
      ageBracket.includes("13") ||
      ageBracket.includes("17") ||
      ageBracket.includes("18") ||
      ageBracket.includes("over")
    ) {
      return false;
    }
  }
  return null;
}

export async function fetchRoProAuthenticatedAgeBracket() {
  try {
    var response = await fetch("https://users.roblox.com/v1/users/authenticated/age-bracket", {
      credentials: "include",
    });
    if (!response.ok) {
      return null;
    }
    var payload = await response.json();
    var rawAgeBracket = payload;
    if (payload != null && typeof payload === "object" && payload.hasOwnProperty("ageBracket")) {
      rawAgeBracket = payload.ageBracket;
    }
    var ageBracket = normalizeRoProAgeBracketValue(rawAgeBracket);
    var isUnder13 = isRoProAgeBracketUnder13(ageBracket);
    if (isUnder13 == null && payload != null && typeof payload === "object") {
      if (typeof payload.isUnder13 === "boolean") {
        isUnder13 = payload.isUnder13;
      }
    }
    if (isUnder13 == null) {
      return null;
    }
    return {
      ageBracket: ageBracket,
      isUnder13: isUnder13 === true,
    };
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5121",
        operation: "parse_ropro_restrict_settings",
        message: e && e.message ? e.message : String(e),
        impact: "feature_degraded",
      });
    }
    return null;
  }
}

export function normalizeRoProVerifiedAge(value) {
  var verifiedAge = normalizeRoProInteger(value, { min: 0, max: 150 });
  if (verifiedAge == null) {
    return null;
  }
  return verifiedAge;
}

export async function fetchRoProVerifiedAgeStatus() {
  try {
    var response = await fetch(
      "https://apis.roblox.com/age-verification-service/v1/age-verification/verified-age",
      { credentials: "include" }
    );
    if (!response.ok) {
      return null;
    }
    var payload = await response.json();
    if (payload == null || typeof payload !== "object") {
      return null;
    }
    var isVerified = payload.isVerified === true;
    var verifiedAge = normalizeRoProVerifiedAge(payload.verifiedAge);
    var isSeventeenPlus = payload.isSeventeenPlus === true;
    return {
      isVerified: isVerified,
      verifiedAge: verifiedAge,
      isSeventeenPlus: isSeventeenPlus,
    };
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5122",
        operation: "fetch_ropro_verified_age",
        message: e && e.message ? e.message : String(e),
        impact: "feature_degraded",
      });
    }
    return null;
  }
}

export async function fetchRoProAgeGroupStatus() {
  try {
    var response = await fetch(
      "https://apis.roblox.com/user-settings-api/v1/account-insights/age-group",
      { credentials: "include" }
    );
    if (!response.ok) {
      return null;
    }
    var payload = await response.json();
    if (payload == null || typeof payload !== "object") {
      return null;
    }
    var isChecked = null;
    if (payload.isChecked === true || payload.isChecked === false) {
      isChecked = payload.isChecked;
    }
    var ageGroupTranslationKey =
      typeof payload.ageGroupTranslationKey === "string"
        ? payload.ageGroupTranslationKey
        : null;
    return {
      isChecked: isChecked,
      ageGroupTranslationKey: ageGroupTranslationKey,
    };
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5123",
        operation: "fetch_ropro_age_group",
        message: e && e.message ? e.message : String(e),
        impact: "feature_degraded",
      });
    }
    return null;
  }
}

export async function refreshRoProDiscordVerified13PlusStatus() {
  var verifiedAgeInfo = await fetchRoProVerifiedAgeStatus();
  var ageGroupInfo = await fetchRoProAgeGroupStatus();
  if (verifiedAgeInfo == null && ageGroupInfo == null) {
    return null;
  }
  var isVerified13Plus =
    verifiedAgeInfo != null &&
    verifiedAgeInfo.isVerified === true &&
    typeof verifiedAgeInfo.verifiedAge === "number" &&
    verifiedAgeInfo.verifiedAge >= 13;
  if (ageGroupInfo != null && ageGroupInfo.isChecked === false) {
    isVerified13Plus = false;
  }
  var ageGroupIsUnder13 = null;
  if (ageGroupInfo != null && ageGroupInfo.isChecked === true) {
    ageGroupIsUnder13 = isRoProAgeGroupKeyUnder13(
      ageGroupInfo.ageGroupTranslationKey
    );
  }
  if (ageGroupIsUnder13 === false) {
    isVerified13Plus = true;
  }
  if (ageGroupIsUnder13 === true) {
    isVerified13Plus = false;
  }
  var bothApisSucceeded = verifiedAgeInfo != null && ageGroupInfo != null;
  if (isVerified13Plus === true && ageGroupIsUnder13 !== false && (await getStorage("discordVerified13Plus")) === false) {
    isVerified13Plus = false;
  } else if (isVerified13Plus === true || bothApisSucceeded || ageGroupIsUnder13 === true) {
    await setStorage("discordVerified13Plus", isVerified13Plus === true);
  }
  return {
    isVerified13Plus: isVerified13Plus === true,
    verifiedAgeInfo: verifiedAgeInfo,
    ageGroupInfo: ageGroupInfo,
    ageGroup13Plus: ageGroupIsUnder13 == null ? null : ageGroupIsUnder13 === false,
  };
}

export async function refreshRoProRestrictSettings(homeHtmlSnapshot) {
  var ageBracketInfo = await fetchRoProAuthenticatedAgeBracket();
  if (ageBracketInfo != null) {
    await setStorage("restrictSettings", ageBracketInfo.isUnder13 === true);
    return ageBracketInfo;
  }
  var fallbackRestrictSettings = parseRoProRestrictSettingsFromHomeHtml(homeHtmlSnapshot);
  if (typeof fallbackRestrictSettings === "boolean") {
    await setStorage("restrictSettings", fallbackRestrictSettings);
    return {
      ageBracket: null,
      isUnder13: fallbackRestrictSettings,
    };
  }
  return null;
}

export function refreshMissingRoProRestrictSettings() {
  return singleFlight("restrictSettingsRefresh", async function () {
    var retryAt = await getLocalStorage("restrictSettingsRetryAt");
    if (typeof retryAt === "number" && Date.now() < retryAt) {
      return null;
    }
    var restriction = await refreshRoProRestrictSettings(null);
    if (restriction != null && typeof (await getStorage("restrictSettings")) === "boolean") {
      await setLocalStorage("restrictSettingsRetryAt", 0);
      await setLocalStorage("restrictSettingsFailCount", 0);
      return restriction;
    }
    var storedFailCount = await getLocalStorage("restrictSettingsFailCount");
    var failCount = (Number.isInteger(storedFailCount) && storedFailCount > 0 ? storedFailCount : 0) + 1;
    var delayMs = globalThis.RoProBackoff.computeBackoffMs(failCount, {
      base: 120 * 1000,
      max: 900 * 1000,
      curve: "exp",
      jitter: 60 * 1000,
    });
    await setLocalStorage("restrictSettingsRetryAt", Date.now() + delayMs);
    await setLocalStorage("restrictSettingsFailCount", failCount);
    console.warn("restrictSettings refresh failed. Next try after " + Math.round(delayMs / 1000) + " s.");
    return restriction;
  });
}
