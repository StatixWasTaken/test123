var url_matches = ["/board*"];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
  return roproApiAdapter.buildBrandedLoaderHtml(options);
}

if (!verifyPath(url_matches)) throw new Error("RoPro Error: Invalid path!");

function getNormalizedRobloxPath(pathname) {
  if (typeof pathname !== "string") {
    return "";
  }
  if (!pathname.startsWith("/")) {
    pathname = "/" + pathname;
  }
  var pathSegments = pathname.split("/");
  if (pathSegments.length > 2) {
    try {
      if (Intl.getCanonicalLocales(pathSegments[1]).length > 0) {
        return "/" + pathSegments.slice(2).join("/");
      }
    } catch (_) {}
  }
  return pathname;
}

function isTradeOffersPath() {
  return getNormalizedRobloxPath(window.location.pathname).startsWith("/board");
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function fetchVisualGates(gates) {
  if (
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.getVisualGatesPromise === "function"
  ) {
    return roproApiAdapter.getVisualGatesPromise(gates);
  }
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ greeting: "GetVisualGates", gates: gates }, function (data) {
      resolve(data);
    });
  });
}

function fetchUserId() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ greeting: "GetUserID" }, function (data) {
      resolve(data);
    });
  });
}

function fetchTradableInventory(userId, prewarm = false) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { greeting: "GetUserTradableInventory", userID: userId, prewarm: prewarm === true },
      function (data) {
        resolve(data);
      }
    );
  });
}

function fetchTradeOfferItemDetails(itemId) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        greeting: "PostValidatedURL",
        url: "https://catalog.roblox.com/v1/catalog/items/details",
        jsonData: JSON.stringify({ items: [{ id: itemId, itemType: "Asset" }] }),
      },
      function (data) {
        if (data != null && Array.isArray(data.data) && data.data.length > 0 && data.data[0] != null) {
          resolve(data.data[0]);
          return;
        }
        resolve({});
      }
    );
  });
}

function normalizeTradeOfferCatalogPriceStatus(priceStatus) {
  var normalizedStatus = typeof priceStatus === "string" ? priceStatus : "";
  return normalizedStatus.toLowerCase().replace(/\s+/g, "");
}

function isTradeOfferCatalogItemOffsale(itemDetails) {
  if (itemDetails == null || typeof itemDetails !== "object") {
    return false;
  }
  if (itemDetails.isOffSale === true) {
    return true;
  }
  return normalizeTradeOfferCatalogPriceStatus(itemDetails.priceStatus) === "offsale";
}

function fetchTradeOfferChartSalesData(collectibleItemId) {
  return new Promise(async (resolve) => {
    if (collectibleItemId == null) {
      resolve({ priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0 });
      return;
    }
    function fetchUrl(url) {
      return new Promise((resolveUrl) => {
        chrome.runtime.sendMessage({ greeting: "GetURL", url: url }, function (data) {
          resolveUrl(data);
        });
      });
    }
    for (var attempt = 0; attempt < 2; attempt++) {
      var payload = normalizeTradeOfferChartSalesPayload(
        await fetchUrl("https://apis.roblox.com/marketplace-sales/v1/item/" + collectibleItemId + "/resale-data")
      );
      if (payload.priceDataPoints.length > 0) {
        resolve(payload);
        return;
      }
      await new Promise(function (delayResolve) {
        setTimeout(delayResolve, 200 * (attempt + 1));
      });
    }
    resolve({ priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0 });
  });
}

function fetchTradeOfferSalesContext(salesData) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_trade_sales_context", { salesData: salesData }, function (data) {
      resolve(data);
    });
  });
}

function fetchTradeOfferAdditionalInfo(itemId) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_additional_item_info", { itemId: itemId }, function (data) {
      resolve(data);
    });
  });
}

var tradeOfferInfoTryOnItemId = null;
var tradeOfferAvatarRenderPollMaxAttempts = 12
var tradeOfferAvatarRenderPollDelayMs = 2000

function normalizeRobloxRenderUrlToken(rawRenderUrl) {
  var normalized = typeof rawRenderUrl === "string" ? stripTags(rawRenderUrl).trim() : ""
  if (normalized.length === 0) {
    return "";
  }
  if (normalized.charAt(0) === "?") {
    normalized = normalized.slice(1);
  }
  if (normalized.charAt(0) === "&") {
    normalized = normalized.slice(1);
  }
  if (/^https?:\/\//i.test(normalized) || normalized.indexOf(".com/") !== -1) {
    try {
      var parsedRenderUrl = new URL(normalized);
      var isRbxcdnHost = parsedRenderUrl.hostname.toLowerCase().indexOf("rbxcdn.com") !== -1;
      normalized = isRbxcdnHost
        ? parsedRenderUrl.pathname || ""
        : parsedRenderUrl.search || "";
    } catch (e) {}
  }
  if (normalized.charAt(0) === "?") {
    normalized = normalized.slice(1);
  }
  if (normalized.charAt(0) === "&") {
    normalized = normalized.slice(1);
  }
  if (normalized.charAt(0) === "/") {
    normalized = normalized.slice(1);
  }
  return normalized;
}

function fetchTradeOfferAssetRender(itemId) {
  return new Promise((resolve) => {
    var attemptCount = 0;
    var normalizedItemId = parseInt(itemId, 10);
    if (!Number.isFinite(normalizedItemId) || normalizedItemId <= 0) {
      resolve("");
      return;
    }
    function getUrl(activeItemId) {
      attemptCount++;
      if (attemptCount > tradeOfferAvatarRenderPollMaxAttempts) {
        resolve("");
        return;
      }
      var renderParameters = JSON.stringify({
        avatarDefinition: {
          assets: [{ id: activeItemId }],
          bodyColors: {
            headColor: "#F8F8F8",
            torsoColor: "#F8F8F8",
            leftArmColor: "#F8F8F8",
            rightArmColor: "#F8F8F8",
            leftLegColor: "#F8F8F8",
            rightLegColor: "#F8F8F8",
          },
          playerAvatarType: { playerAvatarType: "R15" },
          scales: { height: 1, width: 1, head: 1, depth: 1, proportion: 0, bodyType: 0 },
        },
        thumbnailConfig: {
          thumbnailId: 3,
          thumbnailType: "3d",
          size: "420x420",
        },
      });
      chrome.runtime.sendMessage(
        { greeting: "PostValidatedURL", url: "https://avatar.roblox.com/v1/avatar/render", jsonData: renderParameters },
        function (data) {
          if (activeItemId !== tradeOfferInfoTryOnItemId) {
            resolve("");
            return;
          }
          if (data == null) {
            setTimeout(function () {
              getUrl(activeItemId);
            }, tradeOfferAvatarRenderPollDelayMs);
            return;
          }
          if (data.state === "Completed") {
            resolve(normalizeRobloxRenderUrlToken(data.imageUrl));
            return;
          }
          if (data.state === "Error" || data.state === "Failed") {
            resolve("");
            return;
          }
          setTimeout(function () {
            getUrl(activeItemId);
          }, tradeOfferAvatarRenderPollDelayMs);
        }
      );
    }
    getUrl(normalizedItemId);
  });
}

function fetchWishlistAll(query) {
  var requestPayload = query != null && typeof query === "object" ? query : {};
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_get_wishlist_all", requestPayload, function (data) {
      resolve(data);
    });
  });
}

function postWishlist(payload) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_post_wishlist", payload, function (data) {
      resolve(data);
    });
  });
}

function deleteWishlistEntry(wishid) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_delete_wish", { wishid: wishid }, function (data) {
      resolve(data);
    });
  });
}

function fetchTradeItemSearch(query) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_trade_item_search", { q: query }, function (data) {
      resolve(data);
    });
  });
}

function fetchTradeItemsByIds(ids) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_trade_backend", { ids: ids }, function (data) {
      resolve(data);
    });
  });
}

function fetchMyWishlistAssets(limit) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_get_wishlist_assets", { limit: limit }, function (data) {
      resolve(data);
    });
  });
}

function setWishlistAsset(assetId, value) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_set_wishlist_asset", { assetId: assetId, value: value, type: "asset" }, function (data) {
      resolve(data);
    });
  });
}

var TRADE_TERM_TOKENS = [
  { id: -6, key: "any", name: 'Any' },
  { id: -2, key: "upgrade", name: 'Upgrade' },
  { id: -3, key: "downgrade", name: 'Downgrade' },
  { id: -5, key: "demand", name: 'Demand' },
  { id: -4, key: "rap", name: 'RAP' },
  { id: -7, key: "add", name: 'Add' },
  { id: -8, key: "projected", name: 'Projected' },
  { id: -9, key: "robux", name: 'Robux' },
];

var tradeTermTokensById = {};
for (var tradeTermTokenIndex = 0; tradeTermTokenIndex < TRADE_TERM_TOKENS.length; tradeTermTokenIndex++) {
  tradeTermTokensById[TRADE_TERM_TOKENS[tradeTermTokenIndex].id] = TRADE_TERM_TOKENS[tradeTermTokenIndex];
}

function getTradeTermTokenById(itemId) {
  var normalizedId = parseInt(itemId, 10);
  if (!Number.isFinite(normalizedId)) {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(tradeTermTokensById, normalizedId)) {
    return null;
  }
  return tradeTermTokensById[normalizedId];
}

function createTradeTermSelection(termId) {
  var termToken = getTradeTermTokenById(termId);
  if (termToken == null) {
    return null;
  }
  return {
    id: termToken.id,
    assetId: termToken.id,
    name: termToken.name,
    rap: 0,
    value: 0,
    projected: false,
    demand: null,
    onHold: false,
    isTerm: true,
  };
}

function showTradeOffersVerificationPrompt(node, message, surface) {
  if (node == null) {
    return null;
  }
  node.classList.remove("ropro-trade-offers-status-loading");
  node.textContent = "";
  return roproApiAdapter.showVerificationPrompt(node, { surface: surface, message: message });
}

function parsePayload(payload) {
  if (typeof payload === "string") {
    try {
      return JSON.parse(payload);
    } catch (_) {
      return payload;
    }
  }
  return payload;
}

function normalizeTradeSearchText(value) {
  return stripTags(String(value == null ? "" : value)).toLowerCase().trim();
}

function parseTradeSearchItemJson(raw) {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw !== "string" || raw.length === 0) {
    return null;
  }
  try {
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

function parseTradeSearchItemAcronym(raw) {
  var parsed = parseTradeSearchItemJson(raw);
  if (parsed == null || typeof parsed[15] !== "string") {
    return "";
  }
  return normalizeTradeSearchText(parsed[15]);
}

function parseTradeSearchItemValue(raw) {
  var parsed = parseTradeSearchItemJson(raw);
  if (parsed == null) {
    return -1;
  }
  var value = parseInt(parsed[16], 10);
  if (!Number.isFinite(value) || value <= 0) {
    return -1;
  }
  return value;
}

function extractWantedRowAcronym(row) {
  if (row == null || typeof row !== "object") {
    return "";
  }
  var acronymFields = ["acronym", "abbr", "abbreviation", "shortName"];
  for (var i = 0; i < acronymFields.length; i++) {
    if (typeof row[acronymFields[i]] === "string") {
      var normalizedAcronym = normalizeTradeSearchText(row[acronymFields[i]]);
      if (normalizedAcronym.length > 0) {
        return normalizedAcronym;
      }
    }
  }
  return "";
}

function doesTradeSearchRowMatch(row, normalizedQuery) {
  if (row == null || typeof row !== "object") {
    return false;
  }
  if (normalizedQuery.length === 0) {
    return true;
  }
  var rowName = normalizeTradeSearchText(row.name);
  if (rowName.indexOf(normalizedQuery) !== -1) {
    return true;
  }
  if (typeof row.acronym === "string" && row.acronym.indexOf(normalizedQuery) !== -1) {
    return true;
  }
  return false;
}

var TRADE_OFFERS_VIEW_GATE = "trade_offers_view";
var TRADE_OFFERS_POST_GATE = "trade_offers_post";
var TRADE_OFFERS_WISHLIST_GATE = "trade_offers_wishlist_manage";
var TRADE_OFFERS_FILTER_QUERY_ITEM_LIMIT = 80;
var TRADE_OFFERS_APPLIED_FILTER_CHIP_COLLAPSE_LIMIT = 20;

function getDefaultTradeOffersGateResponse(gateKey, reason) {
  return {
    key: gateKey,
    allowed: false,
    reason: typeof reason === "string" ? reason : "subscription_unknown",
    setting: null,
    settingEnabled: null,
    settingValid: false,
    currentTier: "unknown",
    requiredTier: null,
    upgradeTier: null,
  };
}

function normalizeTradeOffersGateMap(gates, missingReason) {
  var normalized = {};
  var gateKeys = [
    TRADE_OFFERS_VIEW_GATE,
    TRADE_OFFERS_POST_GATE,
    TRADE_OFFERS_WISHLIST_GATE,
  ];
  for (var i = 0; i < gateKeys.length; i++) {
    var gateKey = gateKeys[i];
    var gate = gates != null && typeof gates === "object" ? gates[gateKey] : null;
    if (gate != null && typeof gate === "object") {
      normalized[gateKey] = gate;
    } else {
      normalized[gateKey] = getDefaultTradeOffersGateResponse(gateKey, missingReason);
    }
  }
  return normalized;
}

function getTradeOffersGate(gateKey) {
  if (offersState == null || offersState.visualGates == null) {
    return getDefaultTradeOffersGateResponse(gateKey, "unknown");
  }
  if (!Object.prototype.hasOwnProperty.call(offersState.visualGates, gateKey)) {
    return getDefaultTradeOffersGateResponse(gateKey);
  }
  return offersState.visualGates[gateKey];
}

function canViewTradeOffers() {
  return getTradeOffersGate(TRADE_OFFERS_VIEW_GATE).allowed === true;
}

function canPostTradeOffers() {
  return getTradeOffersGate(TRADE_OFFERS_POST_GATE).allowed === true;
}

function canManageTradeOffersWishlist() {
  return getTradeOffersGate(TRADE_OFFERS_WISHLIST_GATE).allowed === true;
}

function isTradeOffersGateBlockedByRobloxPremium(gateInfo) {
  return gateInfo != null && typeof gateInfo === "object" && gateInfo.blockedByRobloxPremium === true;
}

function isTradeOffersGateTierAllowed(gateInfo) {
  if (
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.isVisualGateTierAllowed === "function"
  ) {
    return roproApiAdapter.isVisualGateTierAllowed(gateInfo);
  }
  if (gateInfo == null || typeof gateInfo !== "object") {
    return false;
  }
  var currentTierRank =
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.getSubscriptionTierRank === "function"
      ? roproApiAdapter.getSubscriptionTierRank(gateInfo.currentTier)
      : -1;
  var requiredTierRank =
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.getSubscriptionTierRank === "function"
      ? roproApiAdapter.getSubscriptionTierRank(gateInfo.requiredTier)
      : -1;
  if (currentTierRank < 0 || requiredTierRank < 0) {
    return false;
  }
  return currentTierRank >= requiredTierRank;
}

function isTradeOffersGateUpsellEligible(gateInfo) {
  if (isTradeOffersGateBlockedByRobloxPremium(gateInfo)) {
    return false;
  }
  return roproApiAdapter.isVisualGateUpsellEligible(gateInfo);
}

function getTradeOffersGateLockTitle(gateInfo, tierLockTitle) {
  var defaultTitle = typeof tierLockTitle === "string" ? tierLockTitle : "";
  if (gateInfo == null || typeof gateInfo !== "object") {
    return defaultTitle;
  }
  if (isTradeOffersGateBlockedByRobloxPremium(gateInfo)) {
    return 'Requires an active Roblox Premium membership.';
  }
  var reason = String(gateInfo.reason == null ? "" : gateInfo.reason).trim().toLowerCase();
  if (reason === "subscription_unknown") {
    return 'RoPro could not confirm your subscription.';
  }
  if (reason === "disabled_feature") {
    return 'This feature is temporarily unavailable.';
  }
  if (reason === "setting_off" && isTradeOffersGateTierAllowed(gateInfo)) {
    return 'Enable this feature in RoPro settings.';
  }
  return defaultTitle;
}

function getTradeOffersGateBlockedStatusMessage(gateInfo) {
  if (gateInfo == null || typeof gateInfo !== "object") {
    return "";
  }
  if (isTradeOffersGateBlockedByRobloxPremium(gateInfo)) {
    return 'Trade Board requires an active Roblox Premium membership.';
  }
  var reason = String(gateInfo.reason == null ? "" : gateInfo.reason).trim().toLowerCase();
  if (reason === "subscription_unknown") {
    return 'RoPro could not confirm your subscription. Open RoPro settings. Then reload this page.';
  }
  if (reason === "disabled_feature") {
    return 'Trade Board is temporarily unavailable.';
  }
  if (reason === "setting_off" && isTradeOffersGateTierAllowed(gateInfo)) {
    return 'Enable this feature in RoPro settings to use it.';
  }
  return "";
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function formatTradeOfferCompactNumber(value) {
  var normalizedValue = Number.isFinite(parseInt(value, 10)) ? parseInt(value, 10) : 0;
  if (Math.abs(normalizedValue) < 1000000) {
    return addCommas(normalizedValue);
  }
  var compactMillions = (normalizedValue / 1000000).toFixed(3).replace(/\.?0+$/, "");
  return compactMillions + "m";
}

function getTradeOfferValueRapSegments(value, rap, compactWhenEqual) {
  var normalizedValue = Number.isFinite(parseInt(value, 10)) ? parseInt(value, 10) : -1;
  var normalizedRap = Number.isFinite(parseInt(rap, 10)) ? Math.max(0, parseInt(rap, 10)) : 0;
  if (compactWhenEqual === true && normalizedValue >= 0 && normalizedValue === normalizedRap) {
    return ['Value & RAP: ' + formatTradeOfferCompactNumber(normalizedValue)];
  }
  return [
    'Value: ' + (normalizedValue >= 0 ? formatTradeOfferCompactNumber(normalizedValue) : 'Hidden'),
    'RAP: ' + formatTradeOfferCompactNumber(normalizedRap),
  ];
}

function formatValueRapLine(value, rap, compactWhenEqual) {
  return getTradeOfferValueRapSegments(value, rap, compactWhenEqual).join(" | ");
}

function stripTags(s) {
  return roproApiAdapter.stripTags(s);
}

function relativeTimeFromMs(timestampMs) {
  var nowMs = Date.now();
  var deltaMs = Math.max(0, nowMs - timestampMs);
  var seconds = Math.floor(deltaMs / 1000);
  if (seconds < 60) {
    return 'just now';
  }
  var minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return minutes === 1
      ? '1 minute ago'
      : minutes + ' minutes ago';
  }
  var hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1
      ? '1 hour ago'
      : hours + ' hours ago';
  }
  var days = Math.floor(hours / 24);
  return days === 1
    ? '1 day ago'
    : days + ' days ago';
}

function parseDemandLabel(demand) {
  var demandFallbackMap = {
    1: "Terrible",
    2: "Low",
    3: "Normal",
    4: "High",
    5: "Amazing",
  };
  if (!Number.isFinite(parseInt(demand, 10))) {
    return "";
  }
  var demandIndex = parseInt(demand, 10);
  var fallbackLabel = demandFallbackMap[demandIndex] || "";
  if (fallbackLabel.length === 0) {
    return "";
  }
  return fallbackLabel;
}

function getTradeOfferCollectibleItemId(details) {
  var id =
    details != null && typeof details.collectibleItemId === "string" ? details.collectibleItemId.trim() : "";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return id;
  }
  return null;
}

function normalizeTradeOfferChartSalesPayload(payload) {
  if (payload == null || typeof payload !== "object") {
    return { priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0 };
  }
  var priceDataPoints = Array.isArray(payload.priceDataPoints)
    ? payload.priceDataPoints.filter(function (point) {
        if (point == null || typeof point !== "object") {
          return false;
        }
        if (!point.hasOwnProperty("date")) {
          return false;
        }
        var pointTime = new Date(point.date).getTime();
        return Number.isFinite(parseInt(point.value, 10)) && Number.isFinite(pointTime);
      })
    : [];
  priceDataPoints.sort(function (a, b) {
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });
  var rap = Number.isFinite(parseInt(payload.recentAveragePrice, 10)) ? parseInt(payload.recentAveragePrice, 10) : 0;
  if (rap <= 0 && priceDataPoints.length > 0) {
    rap = parseInt(priceDataPoints[0].value, 10);
    if (!Number.isFinite(rap) || rap < 0) {
      rap = 0;
    }
  }
  return {
    priceDataPoints: priceDataPoints,
    volumeDataPoints: [],
    recentAveragePrice: rap,
  };
}

function normalizeTradeOfferRecentSalesRows(payload) {
  var rows = Array.isArray(payload) ? payload : [];
  var normalizedRows = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row == null || typeof row !== "object") {
      continue;
    }
    var oldRap = parseInt(row.oldrap, 10);
    var newRap = parseInt(row.newrap, 10);
    var timestamp = parseInt(row.date, 10);
    if (!Number.isFinite(oldRap) || !Number.isFinite(newRap) || !Number.isFinite(timestamp) || timestamp <= 0) {
      continue;
    }
    normalizedRows.push({ oldrap: oldRap, newrap: newRap, date: timestamp });
  }
  return normalizedRows;
}

function normalizeTradeOfferSalesTrendMetricsPayload(payload) {
  var metrics = payload != null && typeof payload === "object" ? payload : {};
  var priceIncrease = parseFloat(metrics.priceIncrease);
  var salesMedian = parseFloat(metrics.salesMedian);
  var medianDifference = parseFloat(metrics.medianDifference);
  return {
    priceIncrease: Number.isFinite(priceIncrease) ? priceIncrease : 0,
    salesMedian: Number.isFinite(salesMedian) ? salesMedian : 0,
    medianDifference: Number.isFinite(medianDifference) ? medianDifference : 0,
    isProbablyProjected: metrics.isProbablyProjected === true,
  };
}

function parseTradeOfferSalesContext(payload) {
  var parsedPayload = parsePayload(payload);
  if (parsedPayload == null || typeof parsedPayload !== "object") {
    parsedPayload = {};
  }
  return {
    salesData: normalizeTradeOfferChartSalesPayload(parsedPayload.salesData),
    recentSales: normalizeTradeOfferRecentSalesRows(parsedPayload.recentSales),
    metrics: normalizeTradeOfferSalesTrendMetricsPayload(parsedPayload.metrics),
  };
}

function tradeOfferSalesMean(values, fallbackValue) {
  var fallback = Number.isFinite(parseFloat(fallbackValue)) ? parseFloat(fallbackValue) : 0;
  if (!Array.isArray(values) || values.length === 0) {
    return fallback;
  }
  var sum = 0;
  var count = 0;
  for (var i = 0; i < values.length; i++) {
    var numeric = parseFloat(values[i]);
    if (!Number.isFinite(numeric)) {
      continue;
    }
    sum += numeric;
    count += 1;
  }
  return count === 0 ? fallback : sum / count;
}

function tradeOfferSalesMedian(values, fallbackValue) {
  var fallback = Number.isFinite(parseFloat(fallbackValue)) ? parseFloat(fallbackValue) : 0;
  if (!Array.isArray(values) || values.length === 0) {
    return fallback;
  }
  var numbers = [];
  for (var i = 0; i < values.length; i++) {
    var numeric = parseFloat(values[i]);
    if (Number.isFinite(numeric)) {
      numbers.push(numeric);
    }
  }
  if (numbers.length === 0) {
    return fallback;
  }
  numbers.sort(function (a, b) {
    return a - b;
  });
  var middle = Math.floor(numbers.length / 2);
  if (numbers.length % 2 === 1) {
    return numbers[middle];
  }
  return (numbers[middle - 1] + numbers[middle]) / 2;
}

function buildTradeOfferSalesContextFallback(salesData) {
  var normalizedSalesData = normalizeTradeOfferChartSalesPayload(salesData);
  var priceDataPoints = Array.isArray(normalizedSalesData.priceDataPoints) ? normalizedSalesData.priceDataPoints : [];
  var parsedPoints = [];
  for (var i = 0; i < priceDataPoints.length; i++) {
    var point = priceDataPoints[i];
    if (point == null || typeof point !== "object") {
      continue;
    }
    var value = parseInt(point.value, 10);
    var timeMs = new Date(point.date).getTime();
    if (!Number.isFinite(value) || !Number.isFinite(timeMs)) {
      continue;
    }
    parsedPoints.push({
      timeMs: timeMs,
      value: value,
    });
  }

  var recentSales = [];
  var newestFirst = parsedPoints.slice().sort(function (a, b) {
    return b.timeMs - a.timeMs;
  });
  for (var recentIndex = 0; recentIndex + 1 < newestFirst.length && recentSales.length < 50; recentIndex++) {
    var newRap = newestFirst[recentIndex].value;
    var oldRap = newestFirst[recentIndex + 1].value;
    var timestamp = parseInt(newestFirst[recentIndex].timeMs / 1000, 10);
    if (!Number.isFinite(newRap) || !Number.isFinite(oldRap) || !Number.isFinite(timestamp) || timestamp <= 0) {
      continue;
    }
    recentSales.push({
      oldrap: oldRap,
      newrap: newRap,
      date: timestamp,
    });
  }

  var rap = Number.isFinite(parseInt(normalizedSalesData.recentAveragePrice, 10))
    ? parseInt(normalizedSalesData.recentAveragePrice, 10)
    : 0;
  var oldestFirst = parsedPoints.slice().sort(function (a, b) {
    return a.timeMs - b.timeMs;
  });
  var nowMs = new Date().getTime();
  var thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  var recentThirtyDayValues = [];
  var priorThirtyDayValues = [];
  for (var pointIndex = 0; pointIndex < oldestFirst.length; pointIndex++) {
    var dataPoint = oldestFirst[pointIndex];
    if (dataPoint.timeMs + thirtyDaysMs >= nowMs) {
      recentThirtyDayValues.push(dataPoint.value);
    } else if (dataPoint.timeMs + thirtyDaysMs * 2 >= nowMs) {
      priorThirtyDayValues.push(dataPoint.value);
    }
  }
  var mean60 = priorThirtyDayValues.length === 0 ? rap : tradeOfferSalesMean(priorThirtyDayValues, rap);
  var mean30 = recentThirtyDayValues.length === 0 ? rap : tradeOfferSalesMean(recentThirtyDayValues, rap);
  var priceIncrease = 0;
  if (mean60 > 0) {
    priceIncrease = ((mean30 - mean60) / mean60) * 100;
  }
  var salesMedian = recentThirtyDayValues.length === 0 ? rap : tradeOfferSalesMedian(recentThirtyDayValues, rap);
  var medianDifference = 0;
  if (salesMedian > 0) {
    medianDifference = ((rap - salesMedian) / salesMedian) * 100;
  }
  return {
    salesData: normalizedSalesData,
    recentSales: recentSales,
    metrics: {
      priceIncrease: Math.round(priceIncrease * 10) / 10,
      salesMedian: salesMedian,
      medianDifference: Math.round(medianDifference * 10) / 10,
      isProbablyProjected: salesMedian > 0 && rap / salesMedian > 1.5,
    },
  };
}

function formatTradeOfferInfoCardTime(time) {
  var timeSince = Math.round(new Date().getTime() - parseInt(time, 10)) / 1000;
  if (timeSince < 60) {
    return Math.round(timeSince) + "s";
  }
  if (timeSince / 60 < 60) {
    return Math.round(timeSince / 60) + "m";
  }
  if (timeSince / 60 / 60 < 24) {
    return Math.round(timeSince / 60 / 60) + "h";
  }
  return Math.round(timeSince / 60 / 60 / 24) + "d";
}

function normalizeOfferItem(item) {
  if (item == null || typeof item !== "object") {
    return { id: -1 };
  }
  var id = parseInt(item.id, 10);
  if (!Number.isFinite(id)) {
    return { id: -1 };
  }
  if (id < 0) {
    var termToken = getTradeTermTokenById(id);
    if (termToken == null) {
      return { id: -1 };
    }
    return {
      id: termToken.id,
      name: termToken.name,
      rap: 0,
      value: 0,
      projected: false,
      demand: null,
      onHold: false,
      isTerm: true,
    };
  }
  if (id === 0) {
    return { id: -1 };
  }
  var rap = parseInt(item.rap, 10);
  if (!Number.isFinite(rap) || rap < 0) {
    rap = 0;
  }
  var value = parseInt(item.value, 10);
  if (!Number.isFinite(value)) {
    value = -1;
  }
  return {
    id: id,
    name: typeof item.name === "string" ? stripTags(item.name) : "",
    rap: rap,
    value: value,
    projected: item.projected === true,
    demand: Number.isFinite(parseInt(item.demand, 10)) ? parseInt(item.demand, 10) : null,
    onHold: item.onHold === true,
  };
}

function normalizeTradeBackendEntry(raw) {
  if (typeof raw !== "string") {
    return null;
  }
  var parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    return null;
  }
  if (!Array.isArray(parsed)) {
    return null;
  }
  var projected = parsed[19] === 1;
  var demand = Number.isFinite(parseInt(parsed[17], 10)) ? parseInt(parsed[17], 10) + 1 : null;
  var value = Number.isFinite(parseInt(parsed[16], 10)) ? parseInt(parsed[16], 10) : -1;
  if (!Number.isFinite(value) || value <= 0) {
    value = -1;
  }
  var isBundle = parsed[18] === 1;
  return {
    projected: projected,
    demand: demand,
    value: value,
    isBundle: isBundle,
  };
}
