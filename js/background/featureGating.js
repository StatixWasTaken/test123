
import { bgState } from './state.js';
import { getRobloxPremiumMembershipStatus } from './auth.js';
import {
  refreshMissingRoProRestrictSettings,
  refreshRoProDiscordVerified13PlusStatus,
} from './ageVerification.js';
import { getSubscription } from './subscription.js';
import { defaultSettings, initializeSettings } from './settings.js';
import { getStorage, getLocalStorage } from './storage.js';
import { stripTags } from './social.js';
import '../shared/typeGuards.js';
var isPlainObject = globalThis.RoProTypeGuards.isPlainObject;

export var ROPRO_RESTRICTED_SETTINGS = new Set([
  "linkedDiscord",
]);

export var ROPRO_STANDARD_SETTINGS = new Set([
  "themeColorAdjustments",
  "moreMutuals",
  "animatedProfileThemes",
  "morePlaytimeSorts",
  "premiumServerFilters",
  "premiumServerCardInfo",
  "liveLikeDislikeFavoriteCounters",
  "sandboxOutfits",
  "itemInfoCard",
  "tradePanel",
  "tradeValueCalculator",
  "tradeDemandRatingCalculator",
  "tradeItemValue",
  "tradeItemDemand",
  "itemPageValueDemand",
  "tradePageProjectedWarning",
  "embeddedRolimonsItemLink",
  "embeddedRolimonsUserLink",
  "tradeOffersPage",
  "winLossDisplay",
]);

export var ROPRO_PRO_SETTINGS = new Set([
  "profileValue",
  "liveVisits",
  "livePlayers",
  "tradePreviews",
  "quickItemSearch",
  "tradeNotifier",
  "moreTradePanel",
  "tradeProtection",
  "hideTradeBots",
  "autoDeclineTradeBots",
  "suspectedBotBadges",
  "autoDecline",
  "declineThreshold",
  "cancelThreshold",
  "hideDeclinedNotifications",
  "hideOutboundNotifications",
  "tradeOffersPost",
  "tradeOffersValueCalculator",
  "tradeOffersWishlist",
]);

export var ROPRO_ROBLOX_PREMIUM_REQUIRED_SETTINGS = new Set([
  "tradeOffersPage",
  "tradeOffersPost",
  "tradeOffersWishlist",
  "tradeOffersValueCalculator",
]);

export var ROPRO_VISUAL_GATES = {
  trade_offers_view: {
    setting: "tradeOffersPage",
    requiredTier: "standard_tier",
    upgradeTier: "plus",
  },
  trade_offers_post: {
    setting: "tradeOffersPost",
    requiredTier: "pro_tier",
    upgradeTier: "rex",
  },
  trade_offers_wishlist_manage: {
    setting: "tradeOffersWishlist",
    requiredTier: "pro_tier",
    upgradeTier: "rex",
  },
  server_premium_filters_visibility: {
    setting: "premiumServerFilters",
    requiredTier: "standard_tier",
    upgradeTier: "plus",
  },
  server_card_info_visibility: {
    setting: "premiumServerCardInfo",
    requiredTier: "standard_tier",
    upgradeTier: "plus",
  },
};

export function normalizeSubscriptionTier(subscriptionLevel) {
  var normalized = stripTags(
    String(subscriptionLevel == null ? "" : subscriptionLevel)
  )
    .trim()
    .toLowerCase();
  if (normalized === "free" || normalized === "free_tier") {
    return "free_tier";
  }
  if (
    normalized === "plus" ||
    normalized === "standard" ||
    normalized === "standard_tier"
  ) {
    return "standard_tier";
  }
  if (
    normalized === "rex" ||
    normalized === "pro" ||
    normalized === "pro_tier" ||
    normalized === "ultra_tier" ||
    normalized === "ultra"
  ) {
    return "pro_tier";
  }
  return "unknown";
}

export function getSubscriptionTierRank(subscriptionTier) {
  if (subscriptionTier === "free_tier") {
    return 0;
  }
  if (subscriptionTier === "standard_tier") {
    return 1;
  }
  if (subscriptionTier === "pro_tier") {
    return 2;
  }
  return -1;
}

export function normalizeVisualGateKey(gateKey) {
  var normalized = stripTags(String(gateKey == null ? "" : gateKey)).trim();
  if (normalized.length === 0) {
    return "";
  }
  if (!/^[A-Za-z0-9_.-]{1,120}$/.test(normalized)) {
    return "";
  }
  return normalized;
}

export function getSettingRequiredTier(setting) {
  if (!Object.prototype.hasOwnProperty.call(defaultSettings, setting)) {
    return null;
  }
  if (ROPRO_PRO_SETTINGS.has(setting)) {
    return "pro_tier";
  }
  if (ROPRO_STANDARD_SETTINGS.has(setting)) {
    return "standard_tier";
  }
  return "free_tier";
}

export function normalizeVisualGateRequiredTier(tierName) {
  var normalizedTier = normalizeSubscriptionTier(tierName);
  if (normalizedTier === "unknown") {
    return null;
  }
  return normalizedTier;
}

export function getUpgradeTierFromRequiredTier(requiredTier) {
  if (requiredTier === "pro_tier") {
    return "rex";
  }
  if (requiredTier === "standard_tier") {
    return "plus";
  }
  return null;
}

export function buildVisualGateConfig(gateKey) {
  var normalizedRequestKey = normalizeVisualGateKey(gateKey);
  if (normalizedRequestKey.length === 0) {
    return null;
  }
  var canonicalGateKey = normalizedRequestKey.toLowerCase();
  var gateConfig =
    Object.prototype.hasOwnProperty.call(ROPRO_VISUAL_GATES, canonicalGateKey)
      ? ROPRO_VISUAL_GATES[canonicalGateKey]
      : null;

  var setting = null;
  var requiredTier = null;
  var upgradeTier = null;

  if (gateConfig != null) {
    if (typeof gateConfig.setting === "string" && gateConfig.setting.length > 0) {
      setting = gateConfig.setting;
    }
    requiredTier = normalizeVisualGateRequiredTier(gateConfig.requiredTier);
    if (typeof gateConfig.upgradeTier === "string" && gateConfig.upgradeTier.length > 0) {
      upgradeTier = gateConfig.upgradeTier;
    }
  } else if (Object.prototype.hasOwnProperty.call(defaultSettings, normalizedRequestKey)) {
    setting = normalizedRequestKey;
  } else {
    return null;
  }

  if (requiredTier == null && setting != null) {
    requiredTier = getSettingRequiredTier(setting);
  }
  if (requiredTier == null) {
    requiredTier = "free_tier";
  }
  if (setting != null) {
    var settingRequiredTier = getSettingRequiredTier(setting);
    if (
      settingRequiredTier != null &&
      getSubscriptionTierRank(requiredTier) < getSubscriptionTierRank(settingRequiredTier)
    ) {
      requiredTier = settingRequiredTier;
    }
  }
  if (upgradeTier == null) {
    upgradeTier = getUpgradeTierFromRequiredTier(requiredTier);
  }

  return {
    key: gateConfig == null ? normalizedRequestKey : canonicalGateKey,
    requestKey: normalizedRequestKey,
    setting: setting,
    requiredTier: requiredTier,
    upgradeTier: upgradeTier,
  };
}

export async function getRawSettingValue(setting) {
  var settings = await getStorage("rpSettings");
  if (typeof settings === "undefined") {
    await initializeSettings();
    settings = await getStorage("rpSettings");
  }
  if (settings == null || typeof settings !== "object") {
    return undefined;
  }
  return settings[setting];
}

export function normalizeBooleanSettingValue(setting, value) {
  if (typeof defaultSettings[setting] !== "boolean") {
    return value;
  }
  if (value === true || value === false) {
    return value;
  }
  if (value === 1 || value === "1") {
    return true;
  }
  if (value === 0 || value === "0") {
    return false;
  }
  if (typeof value === "string") {
    var normalizedValue = value.trim().toLowerCase();
    if (normalizedValue === "true") {
      return true;
    }
    if (normalizedValue === "false") {
      return false;
    }
  }
  return defaultSettings[setting];
}

export async function loadVisualGateState(gateKey) {
  var gate = buildVisualGateConfig(gateKey);
  if (gate == null) {
    return {
      key: normalizeVisualGateKey(gateKey),
      requestKey: normalizeVisualGateKey(gateKey),
      allowed: false,
      reason: "unknown_gate",
      setting: null,
      settingEnabled: null,
      settingValid: false,
      disabledByMaintenance: false,
      settingInvalidReason: null,
      blockedByRobloxPremium: false,
      currentTier: "unknown",
      requiredTier: null,
      upgradeTier: null,
    };
  }

  var currentTier = normalizeSubscriptionTier(await getSubscription());
  var currentTierRank = getSubscriptionTierRank(currentTier);
  var requiredTierRank = getSubscriptionTierRank(gate.requiredTier);
  var tierAllowed = requiredTierRank <= currentTierRank && currentTierRank >= 0;

  var settingEnabled = true;
  var settingValid = true;
  var disabledByMaintenance = false;
  var settingInvalidReason = null;
  var blockedByRobloxPremium = false;
  if (gate.setting != null) {
    var validityInfo = await loadSettingValidityInfo(gate.setting);
    settingValid =
      Array.isArray(validityInfo) &&
      validityInfo.length > 0 &&
      validityInfo[0] === true;
    disabledByMaintenance =
      Array.isArray(validityInfo) &&
      validityInfo.length > 1 &&
      validityInfo[1] === true;
    settingInvalidReason =
      Array.isArray(validityInfo) &&
      validityInfo.length > 2 &&
      typeof validityInfo[2] === "string" &&
      validityInfo[2].length > 0
        ? validityInfo[2]
        : null;
    blockedByRobloxPremium = settingInvalidReason === "roblox_premium_required";

    if (typeof defaultSettings[gate.setting] === "boolean") {
      settingEnabled =
        normalizeBooleanSettingValue(gate.setting, await getRawSettingValue(gate.setting)) === true;
    }
  }

  var allowed = settingEnabled && settingValid && tierAllowed;
  var reason = "allowed";
  if (!allowed) {
    if (disabledByMaintenance) {
      reason = "disabled_feature";
    } else if (!settingEnabled) {
      reason = "setting_off";
    } else if (currentTier === "unknown") {
      reason = "subscription_unknown";
    } else if (!tierAllowed) {
      reason = "tier";
    } else if (!settingValid) {
      reason = "policy";
    } else {
      reason = "blocked";
    }
  }

  return {
    key: gate.key,
    requestKey: gate.requestKey,
    allowed: allowed,
    reason: reason,
    setting: gate.setting,
    settingEnabled: settingEnabled,
    settingValid: settingValid,
    disabledByMaintenance: disabledByMaintenance,
    settingInvalidReason: settingInvalidReason,
    blockedByRobloxPremium: blockedByRobloxPremium,
    currentTier: currentTier,
    requiredTier: gate.requiredTier,
    upgradeTier: gate.upgradeTier,
  };
}

export async function is_gate_unlocked(gateKey) {
  var state = await loadVisualGateState(gateKey);
  return state != null && state.allowed === true;
}

export async function loadVisualGateStates(gateKeys) {
  var keys = Array.isArray(gateKeys) ? gateKeys : [];
  var response = {};
  for (var i = 0; i < keys.length; i++) {
    var normalizedKey = normalizeVisualGateKey(keys[i]);
    if (normalizedKey.length === 0) {
      continue;
    }
    response[normalizedKey] = await loadVisualGateState(normalizedKey);
  }
  return response;
}

export function buildUnreadVisualGateState(gateKey) {
  var normalizedKey = normalizeVisualGateKey(gateKey);
  return {
    key: normalizedKey,
    requestKey: normalizedKey,
    allowed: false,
    reason: "subscription_unknown",
    setting: null,
    settingEnabled: null,
    settingValid: false,
    disabledByMaintenance: false,
    settingInvalidReason: null,
    blockedByRobloxPremium: false,
    currentTier: "unknown",
    requiredTier: null,
    upgradeTier: null,
  };
}

export function buildUnreadVisualGateStates(gateKeys) {
  var keys = Array.isArray(gateKeys) ? gateKeys : [];
  var response = {};
  for (var i = 0; i < keys.length; i++) {
    var normalizedKey = normalizeVisualGateKey(keys[i]);
    if (normalizedKey.length === 0) {
      continue;
    }
    response[normalizedKey] = buildUnreadVisualGateState(normalizedKey);
  }
  return response;
}

export function tierCanUseSetting(setting, normalizedSubscriptionTier) {
  if (ROPRO_PRO_SETTINGS.has(setting)) {
    return getSubscriptionTierRank(normalizedSubscriptionTier) >= 2;
  }
  if (ROPRO_STANDARD_SETTINGS.has(setting)) {
    return getSubscriptionTierRank(normalizedSubscriptionTier) >= 1;
  }
  return true;
}

export async function loadSettingValidityDetail(setting) {
  var restrictSettings = await getStorage("restrictSettings");
  if (typeof restrictSettings !== "boolean") {
    var refreshedRestriction = await refreshMissingRoProRestrictSettings();
    if (refreshedRestriction != null) {
      restrictSettings = refreshedRestriction.isUnder13 === true;
    }
  }
  if (typeof restrictSettings !== "boolean") {
    restrictSettings = true;
  }
  var subscriptionLevel = normalizeSubscriptionTier(await getSubscription());
  var valid = true;
  var reason = null;
  function setReason(nextReason) {
    if (typeof nextReason === "string" && nextReason.length > 0) {
      reason = nextReason;
    }
  }

  if (!tierCanUseSetting(setting, subscriptionLevel)) {
    valid = false;
    setReason(subscriptionLevel === "unknown" ? "subscription_unknown" : "tier");
  }
  if (ROPRO_RESTRICTED_SETTINGS.has(setting) && restrictSettings) {
    valid = false;
    setReason("restricted_setting");
  }
  if (setting === "linkedDiscord") {
    var discordVerified13Plus = await getStorage("discordVerified13Plus");
    if (typeof discordVerified13Plus !== "boolean") {
      var refreshedDiscordVerification = await refreshRoProDiscordVerified13PlusStatus();
      if (refreshedDiscordVerification != null) {
        discordVerified13Plus = refreshedDiscordVerification.isVerified13Plus === true;
      }
    }
    if (typeof discordVerified13Plus === "boolean" && discordVerified13Plus !== true) {
      valid = false;
      setReason("discord_verified_13_plus_required");
    }
  }
  var hasRobloxPremium = null;
  if (ROPRO_ROBLOX_PREMIUM_REQUIRED_SETTINGS.has(setting)) {
    var premiumStatus = await getRobloxPremiumMembershipStatus();
    hasRobloxPremium = premiumStatus.hasPremium === true;
    if (!hasRobloxPremium) {
      valid = false;
      setReason("roblox_premium_required");
    }
  }
  if (bgState.disabledFeatures == null || typeof bgState.disabledFeatures == "undefined") {
    bgState.disabledFeatures = await getLocalStorage("disabledFeatures");
  }
  var disabled = false;
  if (
    bgState.disabledFeatures?.includes(setting) ||
    (setting === "privateServerToggleEnabled" &&
      bgState.disabledFeatures?.includes("hidePrivateServers"))
  ) {
    valid = false;
    disabled = true;
    setReason("disabled_feature");
  }
  return {
    valid: valid === true,
    disabled: disabled,
    reason: reason,
    hasRobloxPremium: hasRobloxPremium,
  };
}

export async function loadSettingValidity(setting) {
  var detail = await loadSettingValidityDetail(setting);
  return new Promise((resolve) => {
    resolve(detail.valid === true);
  });
}

export async function loadSettings(setting) {
  var settings = await getStorage("rpSettings");
  if (typeof settings === "undefined") {
    await initializeSettings();
    settings = await getStorage("rpSettings");
  }
  if (!isPlainObject(settings)) {
    if (typeof RoProErrorLogger !== "undefined") {
      try {
        var shapeLabel = Array.isArray(settings)
          ? "array"
          : (settings === null ? "null" : typeof settings);
        RoProErrorLogger.logError({
          code: "ERR-EX-5310",
          operation: "load_settings_invalid_shape",
          message: "rpSettings shape invalid (typeof " + shapeLabel + ")",
          impact: "feature_silent_off",
        });
      } catch (_) {
      }
    }
    await initializeSettings();
    settings = await getStorage("rpSettings");
    if (!isPlainObject(settings)) {
      settings = {};
    }
  }
  var valid = await loadSettingValidity(setting);
  var settingValue = settings[setting];
  settingValue = normalizeBooleanSettingValue(setting, settingValue);
  if (typeof defaultSettings[setting] === "boolean") {
    settingValue = settingValue && valid;
  } else if (
    valid !== true &&
    Object.prototype.hasOwnProperty.call(defaultSettings, setting)
  ) {
    settingValue = defaultSettings[setting];
  }
  return new Promise((resolve) => {
    resolve(settingValue);
  });
}

export async function loadSettingValidityInfo(setting) {
  var detail = await loadSettingValidityDetail(setting);
  return new Promise((resolve) => {
    resolve([
      detail.valid === true,
      detail.disabled === true,
      typeof detail.reason === "string" ? detail.reason : null,
      detail.hasRobloxPremium === true || detail.hasRobloxPremium === false
        ? detail.hasRobloxPremium
        : null,
    ]);
  });
}
