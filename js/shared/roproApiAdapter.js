(function (globalScope) {
  if (globalScope.roproApiAdapter) {
    return;
  }

  var API_BASE_URL = "https://api.ropro.io";
  var STAGING_BASE_URL = "https://ropro.io";

  function i18nText(key, vars, fallback) {
    var scope = typeof globalScope !== "undefined" ? globalScope : (typeof window !== "undefined" ? window : null);
    if (scope && scope.I18n && typeof scope.I18n.t === "function") {
      try {
        var translated = scope.I18n.t(key, vars || {});
        if (typeof translated === "string" && translated.length > 0 && translated !== key) {
          return translated;
        }
      } catch (e) {
      }
    }
    return typeof fallback === "string" ? fallback : "";
  }

  var TRUSTED_URL_HOSTS = Object.freeze({
    upgrade: Object.freeze({
      exactHosts: Object.freeze([
        "ropro.io",
        "www.ropro.io",
      ]),
      suffixHosts: Object.freeze([".ropro.io"]),
      allowedPathPrefixes: Object.freeze(["/", "/upgrade", "/render", "/terms", "/terms/", "/dances/", "/render/"]),
    }),
    robloxProfile: Object.freeze({
      exactHosts: Object.freeze(["roblox.com", "www.roblox.com"]),
      suffixHosts: Object.freeze([".roblox.com"]),
      allowedPathPrefixes: Object.freeze(["/users/"]),
    }),
    robloxGame: Object.freeze({
      exactHosts: Object.freeze(["roblox.com", "www.roblox.com"]),
      suffixHosts: Object.freeze([".roblox.com"]),
      allowedPathPrefixes: Object.freeze(["/games/"]),
    }),
    themeFrame: Object.freeze({
      exactHosts: Object.freeze([
        "api.ropro.io",
        "ropro.io",
        "www.ropro.io",
        "cdn.ropro.io",
        "node.ropro.io",
      ]),
      suffixHosts: Object.freeze([".ropro.io"]),
      allowedPathPrefixes: Object.freeze([
        "/itemGraph.php",
        "/themeFrame.php",
        "/themeFrameVideo.php",
      ]),
    }),
    image: Object.freeze({
      exactHosts: Object.freeze([
        "cdn.ropro.io",
        "node.ropro.io",
        "assetdelivery.roblox.com",
      ]),
      suffixHosts: Object.freeze([".ropro.io", ".roblox.com", ".rbxcdn.com"]),
      allowedPathPrefixes: Object.freeze([
        "/",
        "/v1/asset",
        "/v1/asset-delivery/",
        "/v1/asset-thumbnail/",
      ]),
    }),
  });

  var URL_SECURITY_SCHEME_ALLOWLIST = Object.freeze(["https:"]);
  var URL_SECURITY_EVENT_LIMIT = 64;
  var URL_SECURITY_MAX_LENGTH = 2048;
  var URL_SECURITY_SCHEME_BLOCKLIST = Object.freeze([
    "javascript",
    "data",
    "vbscript",
    "file",
    "chrome",
    "chrome-extension",
    "safari-web-extension",
    "moz-extension",
    "moz",
    "app",
  ]);
  var urlSecurityProbeLog = [];

  function normalizeRawUrl(value) {
    if (typeof value !== "string") {
      return null;
    }
    var normalized = value.trim().slice(0, URL_SECURITY_MAX_LENGTH);
    if (normalized.length === 0) {
      return "";
    }
    return normalized;
  }

  function stripUrlControlChars(value) {
    return String(value == null ? "" : value).replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  }

  function resolveUrlPolicy(policy) {
    if (policy == null) {
      return TRUSTED_URL_HOSTS.upgrade;
    }
    if (typeof policy === "string") {
      return TRUSTED_URL_HOSTS[policy];
    }
    return policy;
  }

  function isLikelySchemeEncoded(rawUrl) {
    var decoded = rawUrl;
    for (var i = 0; i < 3; i++) {
      try {
        var nextDecoded = decodeURIComponent(decoded);
        if (nextDecoded === decoded) {
          break;
        }
        decoded = nextDecoded;
      } catch (e) {
        break;
      }
    }
    return decoded;
  }

  function getPolicyName(policy) {
    if (policy == null) {
      return "unknown";
    }
    if (policy.policyName != null) {
      return policy.policyName;
    }
    for (var policyKey in TRUSTED_URL_HOSTS) {
      if (TRUSTED_URL_HOSTS[policyKey] === policy) {
        return policyKey;
      }
    }
    return "custom";
  }

  function recordUrlSecurityEvent(status, rawUrl, policy, reason, parsedUrl) {
    urlSecurityProbeLog.push({
      status: status,
      reason: reason,
      policy: getPolicyName(policy),
      host: parsedUrl == null ? null : parsedUrl.hostname,
      path: parsedUrl == null ? null : parsedUrl.pathname,
      url: rawUrl,
      timestamp: Date.now(),
    });
    if (urlSecurityProbeLog.length > URL_SECURITY_EVENT_LIMIT) {
      urlSecurityProbeLog.shift();
    }
  }

  function hasBlockedUrlScheme(rawUrl, parsedProtocol) {
    var normalizedProtocol =
      typeof parsedProtocol === "string" ? parsedProtocol.toLowerCase() : "";
    if (URL_SECURITY_SCHEME_ALLOWLIST.indexOf(normalizedProtocol) === -1) {
      return true;
    }
    var normalizedUrl = String(rawUrl == null ? "" : rawUrl).trim().toLowerCase();
    var normalizedUrlControlFree = stripUrlControlChars(normalizedUrl);
    var decodedUrl = isLikelySchemeEncoded(normalizedUrlControlFree);
    var checkedUrls = [normalizedUrlControlFree, decodedUrl];
    for (var i = 0; i < URL_SECURITY_SCHEME_BLOCKLIST.length; i++) {
      var blockedScheme = URL_SECURITY_SCHEME_BLOCKLIST[i];
      var blockedPrefix = blockedScheme + ":";
      var blockedBypass = blockedScheme + "-";
      for (var j = 0; j < checkedUrls.length; j++) {
        var candidate = stripUrlControlChars(checkedUrls[j]).trim();
        if (candidate.indexOf(blockedPrefix) === 0) {
          return true;
        }
        if (candidate.indexOf(blockedBypass) === 0) {
          return true;
        }
        if (candidate.indexOf(blockedPrefix + "%") === 0) {
          return true;
        }
        if (candidate.indexOf(blockedBypass + "%") === 0) {
          return true;
        }
      }
    }
    return false;
  }

  function isAllowedPath(pathname, policy) {
    var normalizedPath = pathname == null ? "/" : String(pathname);
    if (normalizedPath.length === 0) {
      normalizedPath = "/";
    }
    var allowedPrefixes =
      policy == null || !Array.isArray(policy.allowedPathPrefixes)
        ? Object.freeze(["/"])
        : policy.allowedPathPrefixes;
    for (var i = 0; i < allowedPrefixes.length; i++) {
      var prefix = allowedPrefixes[i];
      if (prefix === "/" || normalizedPath === prefix || normalizedPath.indexOf(prefix) === 0) {
        return true;
      }
    }
    return false;
  }

  function getUrlSecurityProbeState() {
    return {
      total: urlSecurityProbeLog.length,
      events: urlSecurityProbeLog.slice(),
    };
  }

  function resetUrlSecurityProbeState() {
    urlSecurityProbeLog = [];
    return true;
  }

  function isAllowedHostname(hostname, policy) {
    if (typeof hostname != "string") {
      return false;
    }
    var normalizedHostname = hostname.toLowerCase();
    var exactHosts = policy == null || policy.exactHosts == null ? [] : policy.exactHosts;
    for (var i = 0; i < exactHosts.length; i++) {
      if (normalizedHostname === exactHosts[i]) {
        return true;
      }
    }

    var suffixHosts = policy == null || policy.suffixHosts == null ? [] : policy.suffixHosts;
    for (var i = 0; i < suffixHosts.length; i++) {
      var suffix = suffixHosts[i];
      if (normalizedHostname === suffix.replace(/^\./, "") || normalizedHostname.endsWith(suffix)) {
        return true;
      }
    }

    return false;
  }

  function getSafeUrl(rawUrl, policy) {
    var normalizedPolicy = resolveUrlPolicy(policy);
    var normalizedUrl = normalizeRawUrl(rawUrl);
    if (normalizedUrl == null) {
      recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "invalid_input");
      return null;
    }
    if (normalizedUrl.length === 0) {
      recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "invalid_input");
      return null;
    }
    try {
      var parsedUrl;
      var UrlConstructor =
        typeof URL === "function"
          ? URL
          : typeof window !== "undefined" && typeof window.URL === "function"
          ? window.URL
          : null;
      if (UrlConstructor != null) {
        var baseHref =
          typeof window !== "undefined" &&
          window.location != null &&
          typeof window.location.href === "string"
            ? window.location.href
            : "https://ropro.io/";
        parsedUrl = new UrlConstructor(normalizedUrl, baseHref);
      }
      if (parsedUrl == null) {
        recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "invalid_url");
        return null;
      }
      if (hasBlockedUrlScheme(normalizedUrl, parsedUrl.protocol)) {
        recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "blocked_scheme", parsedUrl);
        return null;
      }
      if (!isAllowedPath(parsedUrl.pathname, normalizedPolicy)) {
        recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "blocked_path", parsedUrl);
        return null;
      }
      if (!isAllowedHostname(parsedUrl.hostname, normalizedPolicy)) {
        recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "blocked_host", parsedUrl);
        return null;
      }
      recordUrlSecurityEvent("allow", rawUrl, normalizedPolicy, "allowed", parsedUrl);
      return parsedUrl.href;
    } catch (e) {
      recordUrlSecurityEvent("reject", rawUrl, normalizedPolicy, "invalid_url");
      return null;
    }
  }

  function getSafeUpgradeUrl(rawUrl) {
    return getSafeUrl(rawUrl, TRUSTED_URL_HOSTS.upgrade);
  }

  function getSafeRobloxProfileUrl(rawUrl) {
    return getSafeUrl(rawUrl, TRUSTED_URL_HOSTS.robloxProfile);
  }

  function getSafeRobloxGameUrl(rawUrl) {
    return getSafeUrl(rawUrl, TRUSTED_URL_HOSTS.robloxGame);
  }

  function getSafeThemeFrameUrl(rawUrl) {
    return getSafeUrl(rawUrl, TRUSTED_URL_HOSTS.themeFrame);
  }

  function getSafeImageUrl(rawUrl) {
    return getSafeUrl(rawUrl, TRUSTED_URL_HOSTS.image);
  }

  function openSafeUrl(rawUrl, target, features, policyKey) {
    var safeUrl = rawUrl == null ? null : getSafeUrl(rawUrl, policyKey || "upgrade");
    if (safeUrl == null) {
      return false;
    }
    window.open(safeUrl, target || "_blank", features || "noopener,noreferrer");
    return true;
  }

  function sanitizeQueryValue(value) {
    if (value == null) {
      return "";
    }
    return String(value);
  }

  function buildQuery(query) {
    if (query == null || typeof query !== "object") {
      return "";
    }
    var entries = [];
    var keys = Object.keys(query);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var value = query[key];
      if (value == null) {
        continue;
      }
      if (Array.isArray(value)) {
        for (var j = 0; j < value.length; j++) {
          entries.push(
            encodeURIComponent(key) + "=" + encodeURIComponent(sanitizeQueryValue(value[j]))
          );
        }
      } else {
        entries.push(
          encodeURIComponent(key) + "=" + encodeURIComponent(sanitizeQueryValue(value))
        );
      }
    }
    return entries.join("&");
  }

  function buildApiUrl(path, query) {
    var normalizedPath = String(path || "").replace(/^\/+/, "");
    var queryString = buildQuery(query);
    if (queryString.length > 0) {
      return API_BASE_URL + "/" + normalizedPath + "?" + queryString;
    }
    return API_BASE_URL + "/" + normalizedPath;
  }

  function buildStagingUrl(path, query) {
    var normalizedPath = String(path || "").replace(/^\/+/, "");
    var queryString = buildQuery(query);
    if (queryString.length > 0) {
      return STAGING_BASE_URL + "/" + normalizedPath + "?" + queryString;
    }
    return STAGING_BASE_URL + "/" + normalizedPath;
  }

  var VERIFICATION_REQUIRED_RESPONSE = "verification_required";

  var OPERATION_FEATURE_NAMES = {
    ropro_trade_sales_context: "Trade Values",
    ropro_trade_backend: "Trade Calculator",
    ropro_trade_logic_backend: "Trade Calculator",
    ropro_trade_preview_backend: "Trade Preview",
    ropro_trade_item_search: "Trade Item Search",
    ropro_additional_item_info: "Item Info",
    ropro_get_item_search: "Item Search",
    ropro_get_wishlist_all: "Wishlist",
    ropro_get_wishlist_assets: "Wishlist",
    ropro_post_wishlist: "Wishlist",
    ropro_delete_wish: "Wishlist",
    ropro_get_profile_theme: "Profile Theme",
    ropro_save_profile_theme: "Profile Theme",
    ropro_get_themes_v2: "Themes",
    ropro_get_video_themes_v2: "Themes",
    ropro_get_user_last_online: "Last Online",
    ropro_get_users_last_online: "Last Online",
    ropro_get_user_info_test: "User Info",
    ropro_post_reputation: "Reputation",
    ropro_get_play_time: "Play Time",
    ropro_get_discord_id: "Discord Link",
    ropro_save_discord: "Discord Link",
    ropro_get_invite: "Server Invite",
    ropro_create_invite: "Server Invite",
    ropro_get_game_cache_refresh_status: "Game Data",
    ropro_upsert_game_cache_from_client: "Game Data",
    ropro_get_most_played_universe: "Most Played",
    ropro_get_cached_genre_games: "Genre Games",
    ropro_get_merch: "Merch",
    ropro_create_outfit: "Outfits",
    ropro_update_outfit_thumbnail: "Outfits",
    ropro_delete_outfit: "Outfits",
    ropro_load_outfits: "Outfits",
    ropro_flag_trader: "Trader Flags",
    ropro_fetch_flag: "Trader Flags",
    ropro_fetch_flags: "Trader Flags",
    ropro_batch_flags: "Trader Flags",
    ropro_activate_key: "Subscription",
    ropro_get_subscription_with_key: "Subscription",
    ropro_free_trial_time: "Free Trial",
    ropro_submit_bug_report: "Bug Report",
    ropro_submit_feature_request: "Feature Request",
  };

  function humanizeOperation(operation) {
    if (OPERATION_FEATURE_NAMES[operation]) {
      return OPERATION_FEATURE_NAMES[operation];
    }
    var name = String(operation || "")
      .replace(/^ropro_/, "")
      .replace(/_/g, " ");
    return name || "feature";
  }

  function maybeToast(code, operation) {
    if (typeof RoProErrorToast === "undefined" || typeof RoProErrorToast.show !== "function") {
      return;
    }
    getLocalStorage("showErrorNotifications").then(function (enabled) {
      if (enabled) {
        RoProErrorToast.show(code, humanizeOperation(operation));
      }
    });
  }

  function notifyError(code, featureName) {
    if (typeof RoProErrorToast === "undefined" || typeof RoProErrorToast.show !== "function") {
      return;
    }
    getLocalStorage("showErrorNotifications").then(function (enabled) {
      if (enabled) {
        RoProErrorToast.show(code || "ERR-NW-4003", featureName || null);
      }
    });
  }

  function request(operation, payload, callback) {
    chrome.runtime.sendMessage(
      {
        greeting: "RoProApiRequest",
        operation: String(operation || ""),
        payload: payload == null ? {} : payload,
      },
      function (response) {
        if (chrome.runtime.lastError) {
          console.warn("[RoPro] SW message failed:", chrome.runtime.lastError.message, "op:", operation);
          maybeToast("ERR-NW-4002", operation);
          if (typeof callback === "function") {
            callback("ERROR");
          }
          return;
        }
        if (response != null && typeof response === "object" && response._roproError === true && response.code === "ERR-AU-4014") {
          if (typeof callback === "function") {
            callback(VERIFICATION_REQUIRED_RESPONSE);
          }
          return;
        }
        if (response != null && typeof response === "object" && response._roproError === true) {
          maybeToast(response.code || "ERR-NW-4003", response.operation || operation);
          response = "ERROR";
        } else if (response === "ERROR") {
          maybeToast("ERR-NW-4003", operation);
        }
        if (typeof callback === "function") {
          callback(response);
        }
      }
    );
  }

  function requestPromise(operation, payload) {
    return new Promise(function (resolve) {
      request(operation, payload, function (response) {
        resolve(response);
      });
    });
  }

  function getSetting(setting) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(
        {
          greeting: "GetSetting",
          setting: setting,
        },
        function (data) {
          resolve(data);
        }
      );
    });
  }

  function getStorage(key) {
    return new Promise(function (resolve) {
      chrome.storage.sync.get(key, function (obj) {
        resolve(obj[key]);
      });
    });
  }

  function setStorage(key, value) {
    return new Promise(function (resolve) {
      chrome.storage.sync.set(
        {
          [key]: value,
        },
        function () {
          resolve();
        }
      );
    });
  }

  function getLocalStorage(key) {
    return new Promise(function (resolve) {
      chrome.storage.local.get(key, function (obj) {
        resolve(obj[key]);
      });
    });
  }

  function setLocalStorage(key, value) {
    return new Promise(function (resolve) {
      chrome.storage.local.set(
        {
          [key]: value,
        },
        function () {
          resolve();
        }
      );
    });
  }

  function checkVerification() {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(
        {
          greeting: "CheckVerification",
        },
        function (data) {
          if (chrome.runtime.lastError) {
            console.error(
              "CheckVerification failed:",
              chrome.runtime.lastError.message
            );
            resolve(false);
            return;
          }
          resolve(data);
        }
      );
    });
  }

  function verifyPath(matches) {
    if (
      typeof window === "undefined" ||
      window.location == null ||
      typeof window.location.host !== "string" ||
      !window.location.host.endsWith(".roblox.com")
    ) {
      return false;
    }
    var normalizedMatches = Array.isArray(matches) ? matches : [];
    var path = String(window.location.pathname || "");
    for (var i = 0; i < normalizedMatches.length; i++) {
      var match = String(normalizedMatches[i] == null ? "" : normalizedMatches[i]);
      var matchRegex = new RegExp("^" + match.replace(/\*/g, ".*") + "$");
      var pathMatch = path.match(matchRegex);
      if (pathMatch != null && pathMatch.index === 0) {
        return true;
      }
      var pathSplit = path.split("/");
      if (pathSplit.length < 2) {
        continue;
      }
      try {
        if (Intl.getCanonicalLocales(pathSplit[1]).length > 0) {
          var localeSubpath = "/" + pathSplit.slice(2).join("/");
          pathMatch = localeSubpath.match(matchRegex);
          if (pathMatch != null && pathMatch.index === 0) {
            return true;
          }
        }
      } catch (_) {
        continue;
      }
    }
    return false;
  }

  function addCommas(nStr) {
    var normalized = String(nStr == null ? "" : nStr);
    var parts = normalized.split(".");
    var left = parts[0];
    var right = parts.length > 1 ? "." + parts[1] : "";
    var rgx = /(\d+)(\d{3})/;
    while (rgx.test(left)) {
      left = left.replace(rgx, "$1" + "," + "$2");
    }
    return left + right;
  }

  function stripTags(value) {
    if (typeof value === "undefined") {
      return value;
    }
    return String(value)
      .replace(/(<([^>]+)>)/gi, "")
      .replace(/</g, "")
      .replace(/>/g, "")
      .replace(/'/g, "")
      .replace(/"/g, "")
      .replace(/`/g, "");
  }

  function getVisualGate(gateKey, callback) {
    chrome.runtime.sendMessage(
      {
        greeting: "GetVisualGate",
        gateKey: String(gateKey == null ? "" : gateKey),
      },
      function (response) {
        if (typeof callback === "function") {
          callback(response);
        }
      }
    );
  }

  function normalizeVisualGateReason(reason) {
    return String(reason == null ? "" : reason).trim().toLowerCase();
  }

  function getVisualGatePromise(gateKey) {
    return new Promise(function (resolve) {
      getVisualGate(gateKey, resolve);
    });
  }

  function getVisualGates(gateKeys, callback) {
    var keys = Array.isArray(gateKeys) ? gateKeys : [];
    chrome.runtime.sendMessage(
      {
        greeting: "GetVisualGates",
        gates: keys,
      },
      function (response) {
        if (typeof callback === "function") {
          callback(response);
        }
      }
    );
  }

  function getVisualGatesPromise(gateKeys) {
    return new Promise(function (resolve) {
      getVisualGates(gateKeys, resolve);
    });
  }

  var SUBSCRIPTION_TIER_ALIASES = Object.freeze({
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
  });

  var SUBSCRIPTION_TIER_RANKS = Object.freeze({
    free_tier: 0,
    standard_tier: 1,
    pro_tier: 2,
  });

  function isVisualGateAllowed(gateInfo) {
    return gateInfo != null && typeof gateInfo === "object" && gateInfo.allowed === true;
  }

  function normalizeSubscriptionTier(tierName) {
    var normalized = String(tierName == null ? "" : tierName).trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(SUBSCRIPTION_TIER_ALIASES, normalized)) {
      return SUBSCRIPTION_TIER_ALIASES[normalized];
    }
    return "unknown";
  }

  function getSubscriptionTierRank(tierName) {
    var normalizedTier = normalizeSubscriptionTier(tierName);
    if (Object.prototype.hasOwnProperty.call(SUBSCRIPTION_TIER_RANKS, normalizedTier)) {
      return SUBSCRIPTION_TIER_RANKS[normalizedTier];
    }
    return -1;
  }

  function getVisualGateTierRank(tierName) {
    return getSubscriptionTierRank(tierName);
  }

  function isVisualGateTierAllowed(gateInfo) {
    if (gateInfo == null || typeof gateInfo !== "object") {
      return false;
    }
    var currentTierRank = getVisualGateTierRank(gateInfo.currentTier);
    var requiredTierRank = getVisualGateTierRank(gateInfo.requiredTier);
    if (currentTierRank < 0 || requiredTierRank < 0) {
      return false;
    }
    return currentTierRank >= requiredTierRank;
  }

  function isVisualGateTierBelowRequired(gateInfo) {
    var currentTierRank = getVisualGateTierRank(gateInfo.currentTier);
    var requiredTierRank = getVisualGateTierRank(gateInfo.requiredTier);
    return currentTierRank >= 0 && requiredTierRank >= 0 && currentTierRank < requiredTierRank;
  }

  function isVisualGateUpsellEligible(gateInfo) {
    if (gateInfo == null || typeof gateInfo !== "object" || gateInfo.allowed === true) {
      return false;
    }
    if (gateInfo.blockedByRobloxPremium === true) {
      return false;
    }
    var reason = String(gateInfo.reason == null ? "" : gateInfo.reason).trim().toLowerCase();
    if (reason === "tier") {
      return true;
    }
    if (reason === "setting_off") {
      return isVisualGateTierBelowRequired(gateInfo);
    }
    if (
      reason === "subscription_unknown" ||
      reason === "disabled_feature" ||
      reason === "policy" ||
      reason === "blocked" ||
      reason === "unknown_gate"
    ) {
      return false;
    }
    if (reason.length === 0 || reason === "unknown") {
      return isVisualGateTierBelowRequired(gateInfo);
    }
    return false;
  }

  function normalizeUpgradeTier(tierName) {
    if (normalizeSubscriptionTier(tierName) === "pro_tier") {
      return "rex";
    }
    return "plus";
  }

  function resolveVisualGateUpgradeTier(gateInfo, fallbackTier) {
    if (gateInfo != null && typeof gateInfo === "object" && typeof gateInfo.upgradeTier === "string") {
      var upgradeTier = String(gateInfo.upgradeTier).trim().toLowerCase();
      if (upgradeTier === "plus" || upgradeTier === "rex") {
        return upgradeTier;
      }
    }
    return normalizeUpgradeTier(fallbackTier);
  }

  function applyVisualGateLockedState(targetNode, gateInfo, options) {
    if (!(targetNode instanceof HTMLElement)) {
      return;
    }
    var opts = options || {};
    var lockClass = typeof opts.lockClass === "string" && opts.lockClass.length > 0
      ? opts.lockClass
      : "ropro-gate-locked";
    var lockTitle = typeof opts.lockTitle === "string" ? opts.lockTitle : "";
    var locked = !isVisualGateAllowed(gateInfo);
    targetNode.classList.toggle(lockClass, locked);
    if (locked) {
      targetNode.setAttribute("aria-disabled", "true");
      if (lockTitle.length > 0) {
        targetNode.setAttribute("title", lockTitle);
      }
      return;
    }
    targetNode.removeAttribute("aria-disabled");
    targetNode.removeAttribute("title");
  }

  function openUpgradeModalForVisualGate(gateInfo, options) {
    if (!isVisualGateUpsellEligible(gateInfo)) {
      return null;
    }
    if (
      typeof window === "undefined" ||
      window.RoProUpgradeModal == null ||
      typeof window.RoProUpgradeModal.open !== "function"
    ) {
      return null;
    }
    var opts = options || {};
    var tier = resolveVisualGateUpgradeTier(gateInfo, opts.fallbackTier);
    var config = Object.assign({}, opts, {
      tier: tier,
    });
    if (typeof config.title !== "string" || config.title.length === 0) {
      config.title = tier === "rex"
        ? i18nText("upgradeModal.tier.rex.title", null, "RoPro Rex Feature")
        : i18nText("upgradeModal.tier.plus.title", null, "RoPro Plus Feature");
    }
    if (typeof config.ctaLabel !== "string" || config.ctaLabel.length === 0) {
      config.ctaLabel = tier === "rex"
        ? i18nText("upgradeModal.cta.upgradeToRex", null, "Upgrade to Rex")
        : i18nText("upgradeModal.cta.upgradeToPlus", null, "Upgrade to Plus");
    }
    delete config.fallbackTier;
    return window.RoProUpgradeModal.open(config);
  }

  var roproVisualGateIssueNoticeTimers = {};

  function getVisualGateIssueMessage(gateInfo, options) {
    var opts = options == null || typeof options !== "object" ? {} : options;
    var reason = normalizeVisualGateReason(
      gateInfo != null && typeof gateInfo === "object" ? gateInfo.reason : null
    );
    var contextLabel =
      typeof opts.contextLabel === "string" && opts.contextLabel.trim().length > 0
        ? opts.contextLabel.trim()
        : "";
    var prefix = contextLabel.length > 0 ? contextLabel + ": " : "";
    if (reason === "setting_off") {
      var settingOffMessage =
        typeof opts.settingOffMessage === "string" ? opts.settingOffMessage.trim() : "";
      return settingOffMessage.length > 0 ? prefix + settingOffMessage : "";
    }
    if (reason === "subscription_unknown") {
      return (
        prefix +
        i18nText(
          "shared.visualGate.issue.subscriptionUnknown",
          null,
          "RoPro could not confirm your subscription. Make sure that you are signed in to Roblox. Open RoPro settings. Then try again."
        )
      );
    }
    if (reason === "disabled_feature") {
      return prefix + i18nText(
        "shared.visualGate.issue.disabledFeature",
        null,
        "This feature is temporarily unavailable."
      );
    }
    if (reason === "policy" || reason === "blocked") {
      return prefix + i18nText(
        "shared.visualGate.issue.blocked",
        null,
        "This feature is currently unavailable for your account."
      );
    }
    return "";
  }

  function getVisualGateIssueNoticeHost() {
    if (typeof document === "undefined" || document.body == null) {
      return null;
    }
    var host = document.getElementById("ropro-visual-gate-notice-host");
    if (host != null) {
      return host;
    }
    host = document.createElement("div");
    host.id = "ropro-visual-gate-notice-host";
    host.setAttribute("aria-live", "polite");
    host.setAttribute("aria-atomic", "true");
    host.style.position = "fixed";
    host.style.top = "18px";
    host.style.right = "18px";
    host.style.zIndex = "2147483647";
    host.style.display = "flex";
    host.style.flexDirection = "column";
    host.style.gap = "8px";
    host.style.maxWidth = "min(420px, calc(100vw - 24px))";
    host.style.pointerEvents = "none";
    document.body.appendChild(host);
    return host;
  }

  function notifyVisualGateIssue(gateInfo, options) {
    var opts = options == null || typeof options !== "object" ? {} : options;
    var noticeMessage =
      typeof opts.message === "string" && opts.message.trim().length > 0
        ? opts.message.trim()
        : getVisualGateIssueMessage(gateInfo, opts);
    if (noticeMessage.length === 0) {
      return null;
    }
    var host = getVisualGateIssueNoticeHost();
    if (host == null) {
      return null;
    }
    var reason = normalizeVisualGateReason(
      gateInfo != null && typeof gateInfo === "object" ? gateInfo.reason : null
    );
    var contextKey =
      typeof opts.contextKey === "string" && opts.contextKey.trim().length > 0
        ? opts.contextKey.trim()
        : "default";
    var dedupeKey = contextKey + ":" + reason;
    var noticeId = "ropro-visual-gate-issue-" + dedupeKey.replace(/[^A-Za-z0-9_-]/g, "_");
    var existingNotice = document.getElementById(noticeId);
    var notice = existingNotice != null ? existingNotice : document.createElement("div");
    notice.id = noticeId;
    notice.textContent = noticeMessage;
    notice.style.pointerEvents = "none";
    notice.style.background = "rgba(17, 22, 34, 0.96)";
    notice.style.color = "#ffffff";
    notice.style.borderRadius = "8px";
    notice.style.border = "1px solid rgba(255, 255, 255, 0.22)";
    notice.style.padding = "10px 12px";
    notice.style.fontSize = "13px";
    notice.style.lineHeight = "1.35";
    notice.style.fontWeight = "600";
    notice.style.letterSpacing = "0.1px";
    notice.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.35)";
    notice.style.maxWidth = "100%";
    notice.style.wordBreak = "break-word";
    notice.style.opacity = "1";
    notice.style.transform = "translateY(0)";
    notice.style.transition = "opacity 180ms ease, transform 180ms ease";
    if (existingNotice == null) {
      host.appendChild(notice);
    }
    if (Object.prototype.hasOwnProperty.call(roproVisualGateIssueNoticeTimers, dedupeKey)) {
      clearTimeout(roproVisualGateIssueNoticeTimers[dedupeKey]);
    }
    var lifetimeMs =
      Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 4500;
    roproVisualGateIssueNoticeTimers[dedupeKey] = setTimeout(function () {
      notice.style.opacity = "0";
      notice.style.transform = "translateY(-4px)";
      setTimeout(function () {
        if (notice.parentNode != null) {
          notice.parentNode.removeChild(notice);
        }
      }, 200);
      delete roproVisualGateIssueNoticeTimers[dedupeKey];
    }, lifetimeMs);
    return notice;
  }

  var VERIFICATION_PROMPT_STYLE_ID = "ropro-verification-prompt-style";
  var VERIFICATION_PROMPT_BUTTON_TEXT = "Verify RoPro User";
  var VERIFICATION_PROMPT_DEFAULT_MESSAGE = "Verify your RoPro user to use this feature.";

  function isVerificationRequired(value) {
    return value === VERIFICATION_REQUIRED_RESPONSE;
  }

  function sanitizeVerificationSurface(value) {
    var normalized = String(value == null ? "" : value).trim().toLowerCase();
    return /^[a-z0-9_]{1,40}$/.test(normalized) ? normalized : "unknown";
  }

  function ensureVerificationPromptStyles() {
    if (typeof document === "undefined") {
      return;
    }
    if (document.getElementById(VERIFICATION_PROMPT_STYLE_ID) != null) {
      return;
    }
    var style = document.createElement("style");
    style.id = VERIFICATION_PROMPT_STYLE_ID;
    style.textContent = `
.ropro-verification-prompt {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: center;
  justify-content: center;
  gap: 8px 12px;
  box-sizing: border-box;
  max-width: 100%;
  color: inherit;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  text-align: center;
  white-space: normal;
}

.ropro-verification-prompt .ropro-verification-prompt-text {
  color: inherit;
}

.ropro-verification-prompt button.ropro-verification-prompt-button {
  display: inline-block;
  appearance: none;
  margin: 0;
  font-family: inherit;
  text-align: center;
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 8px;
  background-color: #0074bd;
  color: #ffffff;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  padding: 7px 14px;
  text-decoration: none;
  white-space: nowrap;
}

.ropro-verification-prompt button.ropro-verification-prompt-button:hover {
  background-color: #005f9c;
  color: #ffffff;
  text-decoration: none;
}

.ropro-verification-prompt button.ropro-verification-prompt-button:active {
  background-color: #004f82;
  color: #ffffff;
}

.ropro-verification-prompt button.ropro-verification-prompt-button:focus {
  outline: none;
  color: #ffffff;
  text-decoration: none;
}

.ropro-verification-prompt button.ropro-verification-prompt-button:focus-visible {
  outline: 2px solid transparent;
  outline-offset: 2px;
  box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px #0074bd;
}
`;
    var styleParent = document.head || document.documentElement;
    if (styleParent != null) {
      styleParent.appendChild(style);
    }
  }

  function findVerificationPrompt(host) {
    var children = host.children;
    for (var i = 0; i < children.length; i++) {
      if (children[i].classList.contains("ropro-verification-prompt")) {
        return children[i];
      }
    }
    return null;
  }

  function logVerificationClick(element, tag, text) {
    var breadcrumb = globalScope.RoProBreadcrumb;
    if (breadcrumb != null && typeof breadcrumb.log === "function") {
      breadcrumb.log("interaction", "click", {
        feature: "verification",
        element: element,
        tag: tag,
        text: text,
        page: typeof location !== "undefined" ? location.pathname : "",
      });
    }
  }

  function buildVerificationPrompt(message, surface, inLiveRegion) {
    var prompt = document.createElement("div");
    prompt.className = "ropro-verification-prompt";
    if (!inLiveRegion) {
      prompt.setAttribute("role", "status");
    }
    prompt.setAttribute("data-ropro-verification-prompt", surface);
    var text = document.createElement("span");
    text.className = "ropro-verification-prompt-text";
    text.textContent = message;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "ropro-verification-prompt-button";
    button.textContent = VERIFICATION_PROMPT_BUTTON_TEXT;
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      logVerificationClick("verification_prompt_" + surface, "BUTTON", VERIFICATION_PROMPT_BUTTON_TEXT);
      openVerificationModal();
    });
    prompt.appendChild(text);
    prompt.appendChild(button);
    return prompt;
  }

  function showVerificationPrompt(host, options) {
    if (typeof document === "undefined" || host == null || host.nodeType !== 1) {
      return null;
    }
    var existing = findVerificationPrompt(host);
    if (existing != null) {
      return existing;
    }
    ensureVerificationPromptStyles();
    var opts = options == null || typeof options !== "object" ? {} : options;
    var message =
      typeof opts.message === "string" && opts.message.trim().length > 0
        ? opts.message.trim()
        : VERIFICATION_PROMPT_DEFAULT_MESSAGE;
    var inLiveRegion = host.closest('[role="status"], [aria-live="polite"], [aria-live="assertive"]') != null;
    var prompt = buildVerificationPrompt(message, sanitizeVerificationSurface(opts.surface), inLiveRegion);
    var before = opts.before != null && opts.before.parentNode === host ? opts.before : null;
    host.setAttribute("data-ropro-verification-required", "true");
    host.insertBefore(prompt, before);
    return prompt;
  }

  function removeVerificationPrompt(host) {
    if (host == null || host.nodeType !== 1) {
      return;
    }
    var prompt = findVerificationPrompt(host);
    while (prompt != null) {
      host.removeChild(prompt);
      prompt = findVerificationPrompt(host);
    }
    host.removeAttribute("data-ropro-verification-required");
  }

  var VERIFICATION_MODAL_ID = "roproVerificationDialog";
  var VERIFICATION_MODAL_STYLE_ID = "ropro-verification-modal-style";
  var VERIFICATION_MODAL_GAME_URL = "https://www.roblox.com/games/16699976687/RoPro-User-Verification";
  var VERIFICATION_MODAL_CODE_LENGTH = 9;
  var VERIFICATION_MODAL_EMOJI_PATTERN = /([\uD800-\uDBFF][\uDC00-\uDFFF])/;
  var verificationCodeSendInFlight = false;

  function ensureVerificationModalStyles() {
    if (document.getElementById(VERIFICATION_MODAL_STYLE_ID) != null) {
      return;
    }
    var style = document.createElement("style");
    style.id = VERIFICATION_MODAL_STYLE_ID;
    style.textContent = `
#roproVerificationDialog,
body.dark-theme #roproVerificationDialog {
  --ropro-verify-background: #232527;
  --ropro-verify-panel: #191b1d;
  --ropro-verify-text: #ffffff;
  --ropro-verify-muted: #bdbebe;
  --ropro-verify-input: #393b3d;
  --ropro-verify-border: #8a8c8e;
  --ropro-verify-link: #4db3ff;
  --ropro-verify-focus: #ffffff;
}

body.light-theme #roproVerificationDialog {
  --ropro-verify-background: #ffffff;
  --ropro-verify-panel: #eef0f2;
  --ropro-verify-text: #1b1d1f;
  --ropro-verify-muted: #4f5358;
  --ropro-verify-input: #ffffff;
  --ropro-verify-border: #767b80;
  --ropro-verify-link: #00568f;
  --ropro-verify-focus: #0074bd;
}

#roproVerificationDialog {
  box-sizing: border-box;
  width: 350px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 32px);
  margin: auto;
  padding: 0;
  border: none;
  border-radius: 10px;
  overflow: auto;
  background-color: var(--ropro-verify-background);
  color: var(--ropro-verify-text);
}

#roproVerificationDialog[data-step="code"] {
  width: 500px;
}

#roproVerificationDialog::backdrop {
  background-color: rgba(0, 0, 0, 0.6);
}

#roproVerificationDialog .ropro-verification-modal-content {
  position: relative;
  box-sizing: border-box;
  padding: 16px;
}

#roproVerificationDialog .ropro-verification-modal-close {
  position: absolute;
  top: 5px;
  right: 8px;
  z-index: 1;
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--ropro-verify-text);
  font-family: inherit;
  font-size: 28px;
  line-height: 1;
  cursor: pointer;
}

#roproVerificationDialog .ropro-verification-modal-close:hover {
  color: var(--ropro-verify-muted);
}

#roproVerificationDialog .ropro-verification-modal-start {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 188px;
}

#roproVerificationDialog[data-step="code"] .ropro-verification-modal-start,
#roproVerificationDialog:not([data-step="code"]) .ropro-verification-modal-code {
  display: none;
}

#roproVerificationDialog .ropro-verification-modal-title {
  width: 100%;
  margin: 0 0 12px;
  padding: 0;
  color: var(--ropro-verify-text);
  font-size: 20px;
  font-weight: 700;
  text-align: center;
}

#roproVerificationDialog .ropro-verification-modal-code .ropro-verification-modal-title {
  margin-top: 20px;
  font-size: 23px;
}

#roproVerificationDialog .ropro-verification-modal-ingame {
  display: block;
  box-sizing: border-box;
  width: 250px;
  max-width: 100%;
  min-height: 45px;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: none;
  border-radius: 10px;
  background-color: #0074bd;
  color: #ffffff;
  font-family: inherit;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

#roproVerificationDialog .ropro-verification-modal-ingame img {
  display: block;
  width: 100%;
}

#roproVerificationDialog .ropro-verification-modal-inputs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
}

#roproVerificationDialog input.ropro-verification-modal-input {
  box-sizing: border-box;
  width: 36px;
  height: 36px;
  margin: 2px;
  padding: 5px;
  border: 1px solid var(--ropro-verify-border);
  border-radius: 10px;
  background-color: var(--ropro-verify-input);
  color: var(--ropro-verify-text);
  font-family: inherit;
  font-size: 14px;
  text-align: center;
}

#roproVerificationDialog .ropro-verification-modal-separator {
  margin: 2.5px;
  color: var(--ropro-verify-text);
}

#roproVerificationDialog .ropro-verification-modal-message {
  min-height: 20px;
  margin-top: 15px;
  color: var(--ropro-verify-text);
  font-size: 14px;
  font-weight: 500;
  text-align: center;
}

#roproVerificationDialog .ropro-verification-modal-help {
  margin: 15px 0 0;
  padding: 12px;
  border-radius: 10px;
  background-color: var(--ropro-verify-panel);
  color: var(--ropro-verify-text);
  font-size: 15px;
  text-align: center;
}

#roproVerificationDialog .ropro-verification-modal-help a {
  color: var(--ropro-verify-link);
  font-weight: 700;
  text-decoration: underline;
}

#roproVerificationDialog .ropro-verification-modal-help img {
  width: 17px;
  vertical-align: text-bottom;
}

body.light-theme #roproVerificationDialog .ropro-verification-modal-help img {
  filter: brightness(0);
}

#roproVerificationDialog a.ropro-verification-modal-play {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 45px;
  margin-top: 8px;
  border-radius: 10px;
  background-color: #0074bd;
  color: #ffffff;
  font-size: 16px;
  font-weight: 600;
  text-decoration: none;
}

#roproVerificationDialog .ropro-verification-modal-ingame:hover,
#roproVerificationDialog a.ropro-verification-modal-play:hover {
  background-color: #005f9c;
  color: #ffffff;
}

#roproVerificationDialog .ropro-verification-modal-ingame:hover {
  box-shadow: 0 0 0 2px #0074bd;
}

#roproVerificationDialog button:focus-visible,
#roproVerificationDialog a:focus-visible,
#roproVerificationDialog input:focus-visible {
  outline: 2px solid var(--ropro-verify-focus);
  outline-offset: 2px;
}
`;
    var styleParent = document.head || document.documentElement;
    if (styleParent != null) {
      styleParent.appendChild(style);
    }
  }

  function createVerificationModalNode(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text != null) {
      node.textContent = text;
    }
    return node;
  }

  function canUseVerificationModalImages() {
    if (typeof chrome === "undefined" || chrome.runtime == null || !chrome.runtime.id) {
      return false;
    }
    var host = String(location.hostname || "").toLowerCase();
    return host === "roblox.com" || host.endsWith(".roblox.com");
  }

  function fillVerificationModalControl(control, imagePath, label) {
    if (!canUseVerificationModalImages()) {
      control.textContent = label;
      return;
    }
    var image = document.createElement("img");
    image.src = chrome.runtime.getURL(imagePath);
    image.alt = label;
    control.appendChild(image);
  }

  function getVerificationModalEmojis(value) {
    return value.split(VERIFICATION_MODAL_EMOJI_PATTERN).filter(function (part) {
      return VERIFICATION_MODAL_EMOJI_PATTERN.test(part);
    });
  }

  function sendVerificationCode(code) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage({ greeting: "HandleUserVerification", verification_code: code }, function (answer) {
          if (chrome.runtime.lastError) {
            console.warn("HandleUserVerification failed:", chrome.runtime.lastError.message);
            resolve(false);
            return;
          }
          resolve(answer === true);
        });
      } catch (error) {
        console.warn("HandleUserVerification failed:", error);
        resolve(false);
      }
    });
  }

  function buildVerificationCodeInputs(inputs, callbacks) {
    var group = createVerificationModalNode("div", "ropro-verification-modal-inputs");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Emoji verification code");
    function focusInput(input) {
      input.focus();
      input.select();
    }
    function onKeydown(event, index) {
      if (event.key === "Backspace" || event.key === "Delete" || event.key === "ArrowLeft") {
        if (index > 0) {
          focusInput(inputs[index - 1]);
        }
        if (event.key !== "ArrowLeft") {
          event.target.value = "";
          event.stopPropagation();
          event.preventDefault();
          callbacks.clearMessage();
        }
      } else if ((event.key === "ArrowRight" || event.key === "Enter") && index < inputs.length - 1) {
        focusInput(inputs[index + 1]);
      }
    }
    function onInput(event, index) {
      var input = event.target;
      var isLast = index === inputs.length - 1;
      var emojis = getVerificationModalEmojis(input.value);
      if (emojis.length === 0) {
        input.value = "";
        callbacks.showTemporaryMessage("Code can only contain emojis.");
      } else if (emojis.length === 1) {
        input.value = emojis[0];
        if (isLast) {
          callbacks.finish();
        } else {
          setTimeout(function () {
            inputs[index + 1].focus();
          }, 1);
        }
      } else if (event.inputType === "insertFromPaste") {
        var next = index;
        while (emojis.length > 0 && next < inputs.length) {
          inputs[next].value = emojis.shift();
          inputs[next].focus();
          next += 1;
        }
        if (next === inputs.length) {
          callbacks.finish();
        }
      } else {
        input.value = emojis[emojis.length - 1];
        if (isLast) {
          callbacks.finish();
        }
      }
    }
    for (var i = 0; i < VERIFICATION_MODAL_CODE_LENGTH; i++) {
      (function (index) {
        var input = document.createElement("input");
        input.type = "text";
        input.className = "ropro-verification-modal-input";
        input.placeholder = "\u{1F90D}";
        input.autocomplete = "off";
        input.setAttribute("aria-label", "Emoji " + (index + 1) + " of " + VERIFICATION_MODAL_CODE_LENGTH);
        input.addEventListener("keydown", function (event) {
          onKeydown(event, index);
        });
        input.addEventListener("input", function (event) {
          onInput(event, index);
        });
        inputs.push(input);
        group.appendChild(input);
        if (index === 2 || index === 5) {
          group.appendChild(createVerificationModalNode("span", "ropro-verification-modal-separator", "–"));
        }
      })(i);
    }
    return group;
  }

  function buildVerificationHelp(gameUrl) {
    var help = createVerificationModalNode("p", "ropro-verification-modal-help");
    var link = document.createElement("a");
    link.href = gameUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "RoPro User Verification ";
    if (canUseVerificationModalImages()) {
      var icon = document.createElement("img");
      icon.src = chrome.runtime.getURL("/images/roblox_link.svg");
      icon.alt = "";
      link.appendChild(icon);
    }
    help.appendChild(document.createTextNode("RoPro features won't work until you open "));
    help.appendChild(link);
    help.appendChild(document.createTextNode(", copy the emoji code, and paste it here."));
    return help;
  }

  function openVerificationModal() {
    if (typeof document === "undefined" || document.body == null) {
      return null;
    }
    var existing = document.getElementById(VERIFICATION_MODAL_ID);
    if (existing != null && existing.open) {
      return existing;
    }
    if (existing != null) {
      existing.remove();
    }
    ensureVerificationModalStyles();

    var dialog = document.createElement("dialog");
    dialog.id = VERIFICATION_MODAL_ID;
    dialog.setAttribute("aria-labelledby", VERIFICATION_MODAL_ID + "Title");
    var content = createVerificationModalNode("div", "ropro-verification-modal-content");

    var closeButton = createVerificationModalNode("button", "ropro-verification-modal-close", "×");
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Close");
    closeButton.addEventListener("click", function () {
      logVerificationClick("verification_modal_close", "BUTTON", "Close");
      dialog.close();
    });

    var start = createVerificationModalNode("div", "ropro-verification-modal-start");
    var title = createVerificationModalNode("h3", "ropro-verification-modal-title", VERIFICATION_PROMPT_BUTTON_TEXT);
    title.id = VERIFICATION_MODAL_ID + "Title";
    var ingameButton = createVerificationModalNode("button", "ropro-verification-modal-ingame");
    ingameButton.type = "button";
    ingameButton.autofocus = true;
    fillVerificationModalControl(ingameButton, "/images/game_verification.svg", "Verify In-Game");
    start.appendChild(title);
    start.appendChild(ingameButton);

    var code = createVerificationModalNode("div", "ropro-verification-modal-code");
    var message = createVerificationModalNode("div", "ropro-verification-modal-message");
    message.setAttribute("role", "status");
    var messageTimer = null;
    function clearMessage() {
      clearTimeout(messageTimer);
      message.textContent = "";
    }
    function showMessage(text) {
      clearTimeout(messageTimer);
      message.textContent = text;
    }
    function showTemporaryMessage(text) {
      showMessage(text);
      messageTimer = setTimeout(clearMessage, 5000);
    }
    var inputs = [];
    function finish() {
      var emojis = inputs
        .map(function (input) {
          return input.value;
        })
        .filter(function (value) {
          return VERIFICATION_MODAL_EMOJI_PATTERN.test(value);
        });
      if (emojis.length !== VERIFICATION_MODAL_CODE_LENGTH) {
        return;
      }
      if (verificationCodeSendInFlight) {
        showTemporaryMessage("RoPro is checking a code. Try again in a moment.");
        return;
      }
      verificationCodeSendInFlight = true;
      showMessage("Verifying code…");
      sendVerificationCode(emojis.join("")).then(function (verified) {
        if (verified) {
          showMessage("Verification successful! Reloading…");
          setTimeout(function () {
            location.reload();
          }, 1000);
          return;
        }
        verificationCodeSendInFlight = false;
        showTemporaryMessage("Verification failed. Make sure you're signed into the same Roblox account in your browser and your Roblox desktop app, then try again.");
      });
    }
    var inputGroup = buildVerificationCodeInputs(inputs, {
      clearMessage: clearMessage,
      showTemporaryMessage: showTemporaryMessage,
      finish: finish,
    });
    var gameUrl = getSafeRobloxGameUrl(VERIFICATION_MODAL_GAME_URL);
    var playLink = createVerificationModalNode("a", "ropro-verification-modal-play");
    playLink.href = gameUrl;
    playLink.target = "_blank";
    playLink.rel = "noopener noreferrer";
    fillVerificationModalControl(playLink, "/images/play.svg", "Play");
    code.appendChild(createVerificationModalNode("h3", "ropro-verification-modal-title", "Emoji Verification Code"));
    code.appendChild(inputGroup);
    code.appendChild(message);
    code.appendChild(buildVerificationHelp(gameUrl));
    code.appendChild(playLink);

    ingameButton.addEventListener("click", function () {
      logVerificationClick("verification_ingame_button", "BUTTON", "Verify In-Game");
      dialog.setAttribute("data-step", "code");
      inputs[0].focus();
    });

    content.appendChild(closeButton);
    content.appendChild(start);
    content.appendChild(code);
    dialog.appendChild(content);

    var pressStartedOnBackdrop = false;
    dialog.addEventListener("mousedown", function (event) {
      pressStartedOnBackdrop = event.target === dialog;
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog && pressStartedOnBackdrop && event.detail <= 1) {
        logVerificationClick("verification_modal_overlay_dismiss", "DIV", "");
        dialog.close();
      }
    });
    var stopEscape = function (event) {
      if (event.key === "Escape") {
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", stopEscape, true);
    dialog.addEventListener("close", function () {
      window.removeEventListener("keydown", stopEscape, true);
      clearTimeout(messageTimer);
      dialog.remove();
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    return dialog;
  }

  function buildThemeFrameUrl(themeName, options) {
    var opts = options || {};
    var query = {
      theme: themeName,
    };
    if (opts.hardCache) {
      query["hard-cache"] = "";
    }
    if (opts.h != null) {
      query.h = opts.h;
    }
    if (opts.s != null) {
      query.s = opts.s;
    }
    if (opts.l != null) {
      query.l = opts.l;
    }
    if (opts.video) {
      return buildApiUrl("themeFrameVideo.php", query);
    }
    return buildApiUrl("themeFrame.php", query);
  }

  var BRANDED_LOADER_STYLE_ID = "ropro-branded-loader-style";

  function ensureBrandedLoaderStyles() {
    if (typeof document === "undefined") {
      return;
    }
    if (document.getElementById(BRANDED_LOADER_STYLE_ID) != null) {
      return;
    }
    var style = document.createElement("style");
    style.id = BRANDED_LOADER_STYLE_ID;
    style.textContent = `
.ropro-branded-loader {
  width: 100%;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
}

.ropro-branded-loader-ring {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 0;
  background-color: #3b3e44;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.18) inset;
  position: relative;
}

.ropro-branded-loader-spin {
  width: 19px;
  height: 19px;
  display: block;
  filter: brightness(0) invert(1);
  animation: ropro-branded-loader-spin 0.8s linear infinite;
}

.ropro-branded-loader-logo {
  width: 12px;
  height: 12px;
  object-fit: contain;
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  border-radius: 999px;
  box-shadow: 0 0 0 2px #3b3e44;
}

.ropro-branded-loader-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1.15;
  opacity: 0.84;
  color: inherit;
}

.ropro-branded-loader-centered-section {
  width: 100%;
  min-height: 180px;
  margin: 0 auto;
}

.ropro-branded-loader-compact-section {
  width: 100%;
  min-height: 120px;
  margin: 0 auto;
}

.ropro-branded-loader-fill {
  width: 100%;
  height: 100%;
  min-height: 0;
  margin: 0 auto;
}

.light-theme .ropro-branded-loader-ring {
  background-color: #4a4f57;
}

.light-theme .ropro-branded-loader-logo {
  box-shadow: 0 0 0 2px #4a4f57;
}

@keyframes ropro-branded-loader-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ropro-branded-loader-spin {
    animation: none;
  }
}
`;
    var styleParent = document.head || document.documentElement;
    if (styleParent != null) {
      styleParent.appendChild(style);
    }
  }

  function escapeHtmlAttribute(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function sanitizeLoaderId(value) {
    var normalized = String(value == null ? "" : value).trim();
    if (!/^[A-Za-z][A-Za-z0-9_:.-]*$/.test(normalized)) {
      return "";
    }
    return normalized;
  }

  function sanitizeLoaderClasses(value) {
    if (typeof value !== "string") {
      return [];
    }
    var tokens = value.trim().split(/\s+/);
    var cleaned = [];
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i];
      if (!/^[A-Za-z0-9_-]+$/.test(token)) {
        continue;
      }
      if (cleaned.indexOf(token) !== -1) {
        continue;
      }
      cleaned.push(token);
    }
    return cleaned;
  }

  var ROPRO_LOAD_FAILURE_TITLE = "Couldn't load.";
  var ROPRO_LOAD_FAILURE_RETRY = "Tap to retry.";

  function buildBrandedLoaderHtml(options) {
    ensureBrandedLoaderStyles();
    var opts = options == null || typeof options !== "object" ? {} : options;
    var classNames = ["ropro-branded-loader"];
    var extraClasses = sanitizeLoaderClasses(opts.className);
    for (var i = 0; i < extraClasses.length; i++) {
      if (classNames.indexOf(extraClasses[i]) === -1) {
        classNames.push(extraClasses[i]);
      }
    }
    var attrs = ['class="' + classNames.join(" ") + '"', 'role="status"', 'aria-live="polite"'];
    var loaderId = sanitizeLoaderId(opts.id);
    if (loaderId.length > 0) {
      attrs.push('id="' + escapeHtmlAttribute(loaderId) + '"');
    }
    if (typeof opts.style === "string" && opts.style.trim().length > 0) {
      attrs.push('style="' + escapeHtmlAttribute(opts.style.trim()) + '"');
    }
    return `<div ${attrs.join(" ")}><div class="ropro-branded-loader-ring"><img class="ropro-branded-loader-spin" src="${chrome.runtime.getURL('/images/reload.png')}" alt="" aria-hidden="true"><img class="ropro-branded-loader-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" alt="" aria-hidden="true"></div><span class="ropro-branded-loader-label">Loading...</span></div>`;
  }

  var roproApiAdapter = {
    API_BASE_URL: API_BASE_URL,
    STAGING_BASE_URL: STAGING_BASE_URL,
    buildApiUrl: buildApiUrl,
    buildStagingUrl: buildStagingUrl,
    buildThemeFrameUrl: buildThemeFrameUrl,
    ensureBrandedLoaderStyles: ensureBrandedLoaderStyles,
    buildBrandedLoaderHtml: buildBrandedLoaderHtml,
    LOAD_FAILURE_TITLE: ROPRO_LOAD_FAILURE_TITLE,
    LOAD_FAILURE_RETRY: ROPRO_LOAD_FAILURE_RETRY,
    buildItemGraphUrl: function () {
      return buildApiUrl("itemGraph.php");
    },
    buildAssetThumbnailUrl: function (assetId) {
      return buildApiUrl("getAssetThumbnail.php", { id: assetId });
    },
    getSafeUpgradeUrl: getSafeUpgradeUrl,
    getSafeRobloxProfileUrl: getSafeRobloxProfileUrl,
    getSafeRobloxGameUrl: getSafeRobloxGameUrl,
    getSafeThemeFrameUrl: getSafeThemeFrameUrl,
    getSafeImageUrl: getSafeImageUrl,
    getUrlSecurityProbeState: getUrlSecurityProbeState,
    resetUrlSecurityProbeState: resetUrlSecurityProbeState,
    openSafeUrl: openSafeUrl,
    request: request,
    requestPromise: requestPromise,
    notifyError: notifyError,
    getSetting: getSetting,
    getStorage: getStorage,
    setStorage: setStorage,
    getLocalStorage: getLocalStorage,
    setLocalStorage: setLocalStorage,
    checkVerification: checkVerification,
    verifyPath: verifyPath,
    addCommas: addCommas,
    stripTags: stripTags,
    getVisualGate: getVisualGate,
    getVisualGatePromise: getVisualGatePromise,
    getVisualGates: getVisualGates,
    getVisualGatesPromise: getVisualGatesPromise,
    normalizeSubscriptionTier: normalizeSubscriptionTier,
    getSubscriptionTierRank: getSubscriptionTierRank,
    isVisualGateAllowed: isVisualGateAllowed,
    isVisualGateTierAllowed: isVisualGateTierAllowed,
    isVisualGateUpsellEligible: isVisualGateUpsellEligible,
    normalizeVisualGateReason: normalizeVisualGateReason,
    normalizeUpgradeTier: normalizeUpgradeTier,
    resolveVisualGateUpgradeTier: resolveVisualGateUpgradeTier,
    applyVisualGateLockedState: applyVisualGateLockedState,
    openUpgradeModalForVisualGate: openUpgradeModalForVisualGate,
    getVisualGateIssueMessage: getVisualGateIssueMessage,
    notifyVisualGateIssue: notifyVisualGateIssue,
    isVerificationRequired: isVerificationRequired,
    showVerificationPrompt: showVerificationPrompt,
    removeVerificationPrompt: removeVerificationPrompt,
    openVerificationModal: openVerificationModal,
  };

  var _catchLogCooldowns = {};
  var CATCH_LOG_COOLDOWN_MS = 10000;

  function catchAndLog(code, operation, message) {
    return function (err) {
      try {
        var key = code + "|" + (operation || "");
        var now = Date.now();
        if (_catchLogCooldowns[key] && now - _catchLogCooldowns[key] < CATCH_LOG_COOLDOWN_MS) return;

        chrome.runtime.sendMessage({
          greeting: "LogError",
          error: {
            code: code,
            operation: operation,
            message: message || (err && err.message ? err.message : null),
            impact: "page_error",
            page_url: location.href,
            breadcrumbs:
              typeof globalThis.RoProBreadcrumb !== "undefined" && globalThis.RoProBreadcrumb.getRecentSync
                ? globalThis.RoProBreadcrumb.getRecentSync(50)
                : undefined,
          },
        });
        _catchLogCooldowns[key] = now;
      } catch (e) {
        console.warn("[RoPro] Error logging unavailable (SW inactive):", code, operation);
      }
    };
  }

  Object.freeze(roproApiAdapter);
  globalScope.roproApiAdapter = roproApiAdapter;
  globalScope.catchAndLog = catchAndLog;

  var PAGE_WORLD_ERROR_OPERATIONS = Object.freeze({
    "ERR-PG-5105": ["angular_parse_public_servers"],
    "ERR-PG-5106": ["angular_parse_friend_servers"],
    "ERR-PG-5062": ["avatarFetchObserver"],
    "ERR-PG-5108": ["dispatch_avatar_state_changed"],
    "ERR-PG-5109": ["fetch_observer_url_match"],
    "ERR-PG-5110": ["xhr_observer_avatar_write"],
    "ERR-PG-5139": ["dispatch_avatar_native_toggle"],
    "ERR-PG-5163": ["trade_row_props_miss"],
    "ERR-PG-5164": ["trade_row_ids_invalid", "trade_row_partner_mismatch"],
    "ERR-PG-5165": ["trade_row_stamp_failed"],
    "ERR-PG-5186": ["trade_list_refresh_tab_invalid", "trade_list_first_page_loader_miss"],
    "ERR-PG-5187": ["trade_list_refresh_failed"],
    "ERR-PG-5188": ["trade_offer_props_miss", "trade_offer_robux_stamp_failed"],
    "ERR-PG-5192": ["trade_list_next_page_loader_miss", "trade_list_fill_ids_invalid"],
    "ERR-PG-5193": ["trade_list_fill_page_failed", "trade_list_fill_failed"],
    "ERR-PG-5194": ["trade_open_detail_invalid", "trade_row_open_handler_miss", "trade_open_failed"],
  });
  var PAGE_WORLD_ERROR_MESSAGE_MAX = 256;
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("ropro-page-error", function (ev) {
      var d = (ev && ev.detail) ? ev.detail : {};
      try {
        if (typeof d.code !== "string") return;
        if (!Object.prototype.hasOwnProperty.call(PAGE_WORLD_ERROR_OPERATIONS, d.code)) return;
        if (PAGE_WORLD_ERROR_OPERATIONS[d.code].indexOf(d.operation) === -1) return;
        catchAndLog(d.code, d.operation, typeof d.message === "string" ? d.message.slice(0, PAGE_WORLD_ERROR_MESSAGE_MAX) : null)();
      } catch (_e) {}
    });
  }
})(typeof window !== "undefined" ? window : self);
