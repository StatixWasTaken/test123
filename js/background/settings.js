
import { bgState } from './state.js';
import { getStorage, setStorage, getLocalStorage, setLocalStorage, normalizeVerificationDictionary } from './storage.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { stripTags } from './social.js';
import { refreshRoProRestrictSettings, refreshRoProDiscordVerified13PlusStatus } from './ageVerification.js';
import { loadSettings } from './featureGating.js';
import { loadGlobalTheme } from './themes.js';
import { refreshRoProLastOnlinePresence } from './subscription.js';
import '../shared/typeGuards.js';
var isPlainObject = globalThis.RoProTypeGuards.isPlainObject;

export var defaultSettings = {
  embeddedRolimonsItemLink: true,
  embeddedRolimonsUserLink: true,
  genreFilters: true,
  itemPageValueDemand: true,
  linkedDiscord: true,
  liveLikeDislikeFavoriteCounters: true,
  livePlayers: true,
  liveVisits: true,
  premiumServerFilters: true,
  premiumServerCardInfo: true,
  serverInviteLinks: true,
  serverFilters: true,
  mostRecentServer: true,
  randomServer: true,
  tradeAge: true,
  itemInfoCard: true,
  profileThemes: true,
  globalThemes: true,
  profileThemeVisible: true,
  lastOnlinePrivacy: false,
  lastOnlineTimezone: "local",
  profileValue: true,
  projectedWarningItemPage: true,
  quickItemSearch: true,
  quickTradeResellers: true,
  hideSerials: true,
  popularToday: true,
  reputation: true,
  reputationVote: true,
  sandbox: true,
  sandboxOutfits: true,
  showErrorNotifications: false,
  tradeDemandRatingCalculator: true,
  tradeItemDemand: true,
  tradeItemValue: true,
  tradeNotifier: true,
  tradeOffersPage: true,
  tradeOffersPost: true,
  tradeOffersValueCalculator: true,
  tradeOffersWishlist: true,
  tradePageProjectedWarning: true,
  tradePreviews: true,
  tradeProtection: true,
  autoDecline: true,
  declineThreshold: 50,
  cancelThreshold: 50,
  tradeValueCalculator: true,
  moreTradePanel: true,
  hideTradeBots: true,
  autoDeclineTradeBots: true,
  suspectedBotBadges: true,
  hideDeclinedNotifications: true,
  hideOutboundNotifications: false,
  tradePanel: true,
  quickDecline: true,
  quickCancel: true,
  roproIcon: true,
  winLossDisplay: true,
  mostPlayedGames: true,
  roproShuffle: true,
  experienceQuickSearch: true,
  experienceQuickPlay: true,
  avatarEditorChanges: true,
  playtimeTracking: true,
  morePlaytimeSorts: true,
  roproBadge: true,
  mutualFriends: true,
  moreMutuals: true,
  animatedProfileThemes: true,
  hidePrivateServers: false,
  privateServerToggleEnabled: true,
  themeColorAdjustments: true,
  userLanguage: "en",
  rpI18nEnabled: true,
};

export const getDisabledFeatures = async (force) => {
  if (!force) {
    var lastFetch = await getLocalStorage("disabledFeaturesLastFetch");
    if (typeof lastFetch === "number" && new Date().getTime() - lastFetch < 30 * 60 * 1000) {
      return;
    }
    var retryAt = await getLocalStorage("disabledFeaturesRetryAt");
    if (typeof retryAt === "number" && new Date().getTime() < retryAt) {
      return;
    }
  }
  var disabledFeaturesString = await executeRoProApiOperation(
    "ropro_get_disabled_features",
    {}
  );
  if (typeof disabledFeaturesString === "string" && !isRoProApiError(disabledFeaturesString)) {
    var parsed = disabledFeaturesString
      .split(",")
      .map(function (featureName) {
        return stripTags(String(featureName == null ? "" : featureName)).trim();
      })
      .filter(function (featureName) {
        return featureName.length > 0;
      });
    bgState.disabledFeatures = parsed;
    await setLocalStorage("disabledFeatures", bgState.disabledFeatures);
    await setLocalStorage("disabledFeaturesLastFetch", new Date().getTime());
    await setLocalStorage("disabledFeaturesRetryAt", 0);
  } else {
    throw new Error("disabledFeatures fetch failed");
  }
};

export async function initializeSettings() {
  return new Promise((resolve) => {
    async function checkSettings() {
      var initialSettings = await getStorage("rpSettings");
      var settingsChanged = false;
      if (typeof initialSettings === "undefined" || !isPlainObject(initialSettings)) {
        initialSettings = Object.assign({}, defaultSettings);
        settingsChanged = true;
      } else {
        Object.keys(defaultSettings).forEach(function (settingKey) {
          if (!(settingKey in initialSettings)) {
            initialSettings[settingKey] = defaultSettings[settingKey];
            settingsChanged = true;
          }
        });
      }
      var didFlipLastOnlinePrivacy = false;
      if (initialSettings.lastOnlinePrivacyDefaultOffMigrated !== true) {
        didFlipLastOnlinePrivacy = initialSettings.lastOnlinePrivacy !== false;
        initialSettings.lastOnlinePrivacy = false;
        initialSettings.lastOnlinePrivacyDefaultOffMigrated = true;
        settingsChanged = true;
      }
      if (settingsChanged) {
        await setStorage("rpSettings", initialSettings);
      }
      if (didFlipLastOnlinePrivacy) {
        refreshRoProLastOnlinePresence(true);
      }
      var userVerification = normalizeVerificationDictionary(await getStorage("userVerification"));
      if (userVerification == null) {
        await setStorage("userVerification", {});
      }
    }
    checkSettings()
      .then(function () {
        resolve();
      })
      .catch(function (e) {
        if (typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({ code: "ERR-EX-5013", operation: "checkSettings", message: "Settings check failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
        }
        resolve();
      });
  });
}

export async function initializeRoPro() {
  initializeSettings();
  refreshRoProRestrictSettings(null).catch(function (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5010", operation: "initializeRoPro_restrictSettings", message: "Restrict settings init failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
    }
  });
  refreshRoProDiscordVerified13PlusStatus().catch(function (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5011", operation: "initializeRoPro_discordVerified", message: "Discord verified init failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
    }
  });
  getDisabledFeatures().catch(function (e) {
    setLocalStorage("disabledFeaturesRetryAt", new Date().getTime() + 30 * 60 * 1000);
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5012", operation: "initializeRoPro_disabledFeatures", message: "Disabled features init failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
    }
  });
  var avatarBackground = await getStorage("avatarBackground");
  if (typeof avatarBackground === "undefined") {
    await setStorage("avatarBackground", "default");
  }
  var globalTheme = await getStorage("globalTheme");
  if (typeof globalTheme === "undefined") {
    await setStorage("globalTheme", "");
  }
  try {
    var myId = await getStorage("rpUserID");
    if (
      typeof myId != "undefined" &&
      (await loadSettings("globalThemes")) &&
      (!(await getLocalStorage("themeCheck")) ||
        new Date().getTime() - (await getLocalStorage("themeCheck")) >
          600 * 1000)
    ) {
      setLocalStorage("themeCheck", new Date().getTime());
      loadGlobalTheme();
    }
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5014", operation: "initializeRoPro_globalThemeCheck", message: "Global theme check failed: " + (e && e.message ? e.message : "unknown"), impact: "feature_degraded" });
    }
  }
}
