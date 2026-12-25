
import { getSharedInventory } from './inventoryCache.js';
import { stripTags } from './social.js';
import { fetchTradesCursor, cancelTrade, fetchItemValues } from './trades.js';
import { loadToken } from './token.js';
import { getCsrfTokenFromStorage } from './storage.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { fetchWithRetry } from './robloxRetry.js';
import { recordRateLimit, isHostRateLimited } from './rateLimitMonitor.js';

export var QUICK_EQUIP_INTER_PAGE_DELAY_MS = 250;

export var MUTUAL_INTER_PAGE_DELAY_MS = 250;
export var MUTUAL_MAX_PAGES = 500;

function makeInventoryError(code) {
  var err = new Error(
    code === "rate_limited"
      ? "Rate limited by Roblox while loading inventory."
      : "Failed to load inventory."
  );
  err.code = code;
  return err;
}

export async function getPage(userID, cursor) {
  var result = await fetchWithRetry(
    function (signal) {
      return fetch(
        `https://inventory.roblox.com/v1/users/${userID}/assets/collectibles?cursor=${cursor}&limit=50&sortOrder=Desc`,
        { signal: signal }
      );
    },
    {
      maxAttempts: 5,
      backoff: { base: 1500, max: 15000, curve: "linear", jitter: 250 },
      retryAfterCapMs: 20000,
      onRateLimited: function () {
        recordRateLimit("mutual_limiteds", undefined, "inventory.roblox.com");
      },
      breakerOpen: function () {
        return isHostRateLimited("inventory.roblox.com");
      },
    }
  );
  if (result.status === "ok") {
    try {
      return await result.response.json();
    } catch (e) {
      return { previousPageCursor: null, nextPageCursor: null, data: [], code: "failed", error: "Failed to load inventory." };
    }
  }
  return {
    previousPageCursor: null,
    nextPageCursor: null,
    data: [],
    code: result.status === "rate_limited" ? "rate_limited" : result.status,
    error:
      result.status === "rate_limited"
        ? "Rate limited by Roblox while loading inventory."
        : "Failed to load inventory.",
  };
}

export function isUuidLike(value) {
  if (typeof value !== "string") {
    return false;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value.trim()
  );
}

export function isValidTradableCursor(cursor) {
  return typeof cursor === "string" && cursor.trim().length > 0;
}

export function parseTradablePagePayload(payload) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.items)) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Unexpected tradable inventory payload shape.",
    };
  }

  if (
    payload.nextPageCursor != null &&
    !isValidTradableCursor(payload.nextPageCursor)
  ) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Unexpected tradable inventory cursor shape.",
    };
  }

  return {
    items: payload.items,
    nextPageCursor: isValidTradableCursor(payload.nextPageCursor)
      ? payload.nextPageCursor
      : null,
  };
}

export function normalizeTradableInventoryItem(item) {
  if (!item || typeof item !== "object") {
    return null;
  }

  var rawUserAssetId =
    item.collectibleItemInstanceId ??
    item.userAssetId ??
    null;
  var userAssetId = null;
  if (typeof rawUserAssetId === "number" || /^\d+$/.test(String(rawUserAssetId))) {
    userAssetId = parseInt(rawUserAssetId);
  } else if (isUuidLike(String(rawUserAssetId || ""))) {
    userAssetId = String(rawUserAssetId);
  }
  if (userAssetId == null) {
    return null;
  }

  var rawAssetId =
    (item.itemTarget && item.itemTarget.targetId) ??
    item.assetId ??
    null;
  var assetId = parseInt(rawAssetId);
  if (!Number.isFinite(assetId) || assetId <= 0) {
    return null;
  }

  var name = item.name ?? item.itemName ?? (item.asset && item.asset.name) ?? "";
  if (typeof name !== "string" || name.trim().length === 0) {
    return null;
  }

  var recentAveragePrice = parseInt(item.recentAveragePrice ?? item.rap ?? 0);
  if (!Number.isFinite(recentAveragePrice) || recentAveragePrice < 0) {
    recentAveragePrice = 0;
  }

  return {
    userAssetId: userAssetId,
    assetId: assetId,
    name: name,
    recentAveragePrice: recentAveragePrice,
    serialNumber:
      item.serialNumber == null || item.serialNumber === ""
        ? null
        : parseInt(item.serialNumber),
    collectibleItemId: item.collectibleItemId ?? null,
    isOnHold: item.isOnHold === true,
  };
}

export function expandTradableInventoryRows(item) {
  if (!item || typeof item !== "object") {
    return [];
  }
  if (!Array.isArray(item.instances) || item.instances.length === 0) {
    return [item];
  }
  var rows = [];
  for (var i = 0; i < item.instances.length; i++) {
    var instance = item.instances[i] || {};
    rows.push({
      userAssetId: instance.collectibleItemInstanceId ?? instance.userAssetId,
      assetId: (item.itemTarget && item.itemTarget.targetId) ?? item.assetId,
      name: item.itemName ?? item.name,
      recentAveragePrice: item.recentAveragePrice ?? instance.recentAveragePrice,
      serialNumber: instance.serialNumber,
      collectibleItemId: item.collectibleItemId ?? instance.collectibleItemId,
      isOnHold: instance.isOnHold === true,
    });
  }
  return rows;
}

export function classifyTradableInventoryError(status, responseBody) {
  var responseStatus = Number.isFinite(status) ? status : 0;
  var bodyText = typeof responseBody === "string" ? responseBody.toLowerCase() : "";
  if (
    responseStatus === 403 ||
    bodyText.indexOf("privacy settings are too strict") !== -1 ||
    bodyText.indexOf("cannot be traded with") !== -1 ||
    bodyText.indexOf("permissions") !== -1
  ) {
    return { code: "private", error: "Inventory is private." };
  }
  if (
    responseStatus === 404 ||
    bodyText.indexOf("does not exist") !== -1 ||
    bodyText.indexOf("cannot be found") !== -1
  ) {
    return { code: "not_found", error: "User does not exist." };
  }
  if (
    responseStatus === 429 ||
    bodyText.indexOf("too many requests") !== -1 ||
    bodyText.indexOf("toomanyrequests") !== -1
  ) {
    return {
      code: "rate_limited",
      error: "Rate limited by Roblox while loading tradable inventory.",
    };
  }
  return { code: "failed", error: "Failed to load tradable inventory." };
}

export async function getTradableItemsPage(userID, cursor) {
  var url =
    "https://trades.roblox.com/v2/users/" +
    userID +
    "/tradableItems?sortBy=CreationTime&cursor=" +
    encodeURIComponent(cursor || "") +
    "&limit=50&sortOrder=Desc";
  var result = await fetchWithRetry(
    function (signal) {
      return fetch(url, { credentials: "include", signal: signal });
    },
    {
      maxAttempts: 8,
      backoff: { base: 700, max: 15000, curve: "quadratic", jitter: 250 },
      retryAfterCapMs: 20000,
      classify: function (status) {
        return status === 429 || status >= 500 ? "retry" : "ok";
      },
      onRateLimited: function () {
        recordRateLimit("tradable", undefined, "trades.roblox.com");
      },
      breakerOpen: function () {
        return isHostRateLimited("trades.roblox.com");
      },
      onExhausted: function (info) {
        if (info && info.status === "error" && typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({
            code: "ERR-EX-5127",
            operation: "fetch_tradable_inventory_page",
            message: "tradable page fetch exhausted after " + (info.attempts || "?") + " attempts",
            impact: "feature_degraded",
          });
        }
      },
    }
  );
  if (result.status === "rate_limited") {
    return {
      items: [],
      nextPageCursor: null,
      error: "Rate limited by Roblox while loading tradable inventory.",
      code: "rate_limited",
    };
  }
  if (result.status !== "ok") {
    return {
      items: [],
      nextPageCursor: null,
      error: "Failed to load tradable inventory.",
      code: "failed",
    };
  }
  var responseText = "";
  try {
    responseText = await result.response.text();
  } catch (e) {}
  if (!result.response.ok) {
    var classification = classifyTradableInventoryError(result.response.status, responseText);
    return {
      items: [],
      nextPageCursor: null,
      error: classification.error,
      code: classification.code,
    };
  }
  var payload = {};
  try {
    payload = responseText === "" ? {} : JSON.parse(responseText);
  } catch (e) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Failed to load tradable inventory.",
      code: "failed",
    };
  }
  var parsedPayload = parseTradablePagePayload(payload);
  if (parsedPayload.error) {
    return {
      items: [],
      nextPageCursor: null,
      error: parsedPayload.error,
      code: "failed",
    };
  }
  return parsedPayload;
}

export async function loadTradableInventory(userID) {
  var inventory = [];
  var cursor = "";
  var seen = {};
  var seenCursors = {};
  var maxPages = 500;
  var completed = false;
  for (var pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    var cursorKey = cursor === "" ? "__first__" : cursor;
    if (seenCursors[cursorKey]) {
      return {
        ok: false,
        code: "failed",
        error: "Failed to load tradable inventory.",
        data: [],
      };
    }
    seenCursors[cursorKey] = true;
    var page = await getTradableItemsPage(userID, cursor);
    if (page.error) {
      return {
        ok: false,
        code: page.code || "failed",
        error: page.error,
        data: [],
      };
    }
    var items = Array.isArray(page.items) ? page.items : [];
    for (var i = 0; i < items.length; i++) {
      var rows = expandTradableInventoryRows(items[i]);
      for (var j = 0; j < rows.length; j++) {
        var normalized = normalizeTradableInventoryItem(rows[j]);
        if (normalized == null) {
          continue;
        }
        var key = String(normalized.userAssetId);
        if (seen[key]) {
          continue;
        }
        seen[key] = true;
        inventory.push(normalized);
      }
    }
    if (!isValidTradableCursor(page.nextPageCursor)) {
      completed = true;
      break;
    }
    cursor = page.nextPageCursor;
  }
  if (!completed) {
    return {
      ok: false,
      code: "failed",
      error: "Failed to load tradable inventory.",
      data: [],
    };
  }
  return { ok: true, data: inventory };
}

export var ROPRO_QUICK_EQUIP_ASSET_TYPES =
  "Head,Face,RightArm,LeftArm,LeftLeg,RightLeg,HairAccessory,FaceAccessory,NeckAccessory,ShoulderAccessory,FrontAccessory,BackAccessory,WaistAccessory,Hat,Gear,TShirt,Shirt,Pants,TShirtAccessory,ShirtAccessory,PantsAccessory,JacketAccessory,SweaterAccessory,ShortsAccessory,LeftShoeAccessory,RightShoeAccessory";

export function isValidQuickEquipInventoryCursor(cursor) {
  return typeof cursor === "string" && cursor.trim().length > 0;
}

export function normalizeQuickEquipInventoryItem(item) {
  if (item == null || typeof item !== "object") {
    return null;
  }
  var assetId = parseInt(item.assetId, 10);
  if (!Number.isFinite(assetId) || assetId <= 0) {
    return null;
  }
  var rawName = typeof item.name === "string" ? item.name : "";
  var rawAssetType =
    typeof item.assetType === "string"
      ? item.assetType
      : item.assetType != null &&
          typeof item.assetType === "object" &&
          typeof item.assetType.name === "string"
        ? item.assetType.name
        : "";
  var normalizedName = stripTags(rawName).trim();
  var normalizedAssetType = stripTags(rawAssetType).trim();
  return {
    assetId: assetId,
    name: normalizedName.length > 0 ? normalizedName : "Unknown Item",
    assetType: normalizedAssetType,
  };
}

export function parseQuickEquipInventoryPagePayload(payload) {
  if (payload == null || typeof payload !== "object" || !Array.isArray(payload.data)) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Unexpected quick equip inventory payload shape.",
      code: "failed",
    };
  }
  if (
    payload.nextPageCursor != null &&
    !isValidQuickEquipInventoryCursor(payload.nextPageCursor)
  ) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Unexpected quick equip inventory cursor shape.",
      code: "failed",
    };
  }
  return {
    items: payload.data,
    nextPageCursor: isValidQuickEquipInventoryCursor(payload.nextPageCursor)
      ? payload.nextPageCursor
      : null,
  };
}

export async function getQuickEquipInventoryPage(userID, cursor) {
  var url =
    "https://inventory.roblox.com/v2/users/" +
    userID +
    "/inventory?assetTypes=" +
    encodeURIComponent(ROPRO_QUICK_EQUIP_ASSET_TYPES) +
    "&limit=100&sortOrder=Asc&cursor=" +
    encodeURIComponent(cursor || "");
  var result = await fetchWithRetry(
    function (signal) {
      return fetch(url, { credentials: "include", signal: signal });
    },
    {
      maxAttempts: 8,
      backoff: { base: 600, max: 15000, curve: "quadratic", jitter: 250 },
      retryAfterCapMs: 8000,
      classify: function (status) {
        return status === 429 || status >= 500 ? "retry" : "ok";
      },
      onRateLimited: function () {
        recordRateLimit("quick_equip", undefined, "inventory.roblox.com");
      },
      breakerOpen: function () {
        return isHostRateLimited("inventory.roblox.com");
      },
      onExhausted: function (info) {
        if (info && info.status === "error" && typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({
            code: "ERR-EX-5128",
            operation: "fetch_quick_equip_inventory_page",
            message: "quick equip page fetch exhausted after " + (info.attempts || "?") + " attempts",
            impact: "feature_degraded",
          });
        }
      },
    }
  );
  if (result.status === "rate_limited") {
    return {
      items: [],
      nextPageCursor: null,
      error: "Failed to load quick equip inventory.",
      code: "rate_limited",
    };
  }
  if (result.status !== "ok") {
    return {
      items: [],
      nextPageCursor: null,
      error: "Failed to load quick equip inventory.",
      code: "failed",
    };
  }
  var responseText = "";
  try {
    responseText = await result.response.text();
  } catch (e) {}
  if (!result.response.ok) {
    return {
      items: [],
      nextPageCursor: null,
      error:
        result.response.status === 403
          ? "Inventory is private."
          : "Failed to load quick equip inventory.",
      code: result.response.status === 403 ? "private" : "failed",
    };
  }
  var payload = {};
  try {
    payload = responseText === "" ? {} : JSON.parse(responseText);
  } catch (e) {
    return {
      items: [],
      nextPageCursor: null,
      error: "Failed to load quick equip inventory.",
      code: "failed",
    };
  }
  var parsedPayload = parseQuickEquipInventoryPagePayload(payload);
  if (parsedPayload.error) {
    return {
      items: [],
      nextPageCursor: null,
      error: parsedPayload.error,
      code: parsedPayload.code || "failed",
    };
  }
  return parsedPayload;
}

export async function loadQuickEquipInventory(userID) {
  var inventory = [];
  var seen = {};
  var seenCursors = {};
  var cursor = "";
  var maxPages = 500;
  var completed = false;
  for (var pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    var cursorKey = cursor === "" ? "__first__" : cursor;
    if (seenCursors[cursorKey]) {
      return {
        ok: false,
        code: "failed",
        error: "Failed to load quick equip inventory.",
        data: [],
      };
    }
    seenCursors[cursorKey] = true;
    var page = await getQuickEquipInventoryPage(userID, cursor);
    if (page.error) {
      return {
        ok: false,
        code: page.code || "failed",
        error: page.error,
        data: [],
      };
    }
    var items = Array.isArray(page.items) ? page.items : [];
    for (var i = 0; i < items.length; i++) {
      var normalizedItem = normalizeQuickEquipInventoryItem(items[i]);
      if (normalizedItem == null || seen[normalizedItem.assetId]) {
        continue;
      }
      seen[normalizedItem.assetId] = true;
      inventory.push(normalizedItem);
    }
    if (!isValidQuickEquipInventoryCursor(page.nextPageCursor)) {
      completed = true;
      break;
    }
    cursor = page.nextPageCursor;
    if (QUICK_EQUIP_INTER_PAGE_DELAY_MS > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, QUICK_EQUIP_INTER_PAGE_DELAY_MS)
      );
    }
  }
  if (!completed) {
    return {
      ok: false,
      code: "failed",
      error: "Failed to load quick equip inventory.",
      data: [],
    };
  }
  return { ok: true, data: inventory };
}

export async function getSharedTradableInventory(userID, options) {
  return await getSharedInventory(
    "tradable_instances",
    userID,
    loadTradableInventory,
    options
  );
}

export async function getSharedQuickEquipInventory(userID, options) {
  return await getSharedInventory(
    "quick_equip_full",
    userID,
    loadQuickEquipInventory,
    options
  );
}

export async function getInventoryPage(userID, assetTypes, cursor) {
  var result = await fetchWithRetry(
    function (signal) {
      return fetch(
        "https://inventory.roblox.com/v2/users/" +
          userID +
          "/inventory?assetTypes=" +
          assetTypes +
          "&limit=100&sortOrder=Desc&cursor=" +
          cursor,
        { signal: signal }
      );
    },
    {
      maxAttempts: 5,
      backoff: { base: 1500, max: 15000, curve: "linear", jitter: 250 },
      retryAfterCapMs: 20000,
      onRateLimited: function () {
        recordRateLimit("mutual_items", undefined, "inventory.roblox.com");
      },
      breakerOpen: function () {
        return isHostRateLimited("inventory.roblox.com");
      },
    }
  );
  if (result.status === "ok") {
    try {
      return await result.response.json();
    } catch (e) {
      return { data: [], nextPageCursor: null, code: "failed" };
    }
  }
  return {
    data: [],
    nextPageCursor: null,
    code: result.status === "rate_limited" ? "rate_limited" : result.status,
  };
}

export async function declineBots() {
  return new Promise((resolve) => {
    var tempCursor = "";
    var botTrades = [];
    var totalLoops = 0;
    var totalDeclined = 0;
    async function doDecline() {
      var trades;
      try {
        trades = await fetchTradesCursor("inbound", 100, tempCursor);
      } catch (e) {
        console.warn("declineBots: fetchTradesCursor failed:", e && e.message ? e.message : e);
        resolve(totalDeclined);
        return;
      }
      tempCursor = trades.nextPageCursor;
      var tradeIds = [];
      var userIds = [];
      for (var i = 0; i < trades.data.length; i++) {
        tradeIds.push([trades.data[i].user.id, trades.data[i].id]);
        userIds.push(trades.data[i].user.id);
      }
      if (userIds.length > 0) {
        var flags = await fetchFlagsBatch(userIds);
        flags = JSON.parse(flags);
        for (var i = 0; i < tradeIds.length; i++) {
          try {
            if (flags.includes(tradeIds[i][0].toString())) {
              botTrades.push(tradeIds[i][1]);
            }
          } catch (e) {
            if (typeof RoProErrorLogger !== "undefined") {
              RoProErrorLogger.logError({
                code: "ERR-EX-5129",
                operation: "decline_bots_flags_check",
                message: e && e.message ? e.message : String(e),
                impact: "feature_degraded",
              });
            }
          }
        }
      }
      if (totalLoops < 20 && tempCursor != null) {
        setTimeout(function () {
          doDecline();
          totalLoops += 1;
        }, 100);
      } else {
        if (botTrades.length > 0) {
          await loadToken();
          var token = await getCsrfTokenFromStorage();
          for (var i = 0; i < botTrades.length; i++) {
            try {
              if (totalDeclined < 300) {
                await cancelTrade(botTrades[i], token);
                totalDeclined = totalDeclined + 1;
              } else {
                resolve(totalDeclined);
              }
            } catch (e) {
              if (typeof RoProErrorLogger !== "undefined") {
                RoProErrorLogger.logError({
                  code: "ERR-EX-5130",
                  operation: "decline_bots_cancel_trade",
                  message: e && e.message ? e.message : String(e),
                  impact: "feature_degraded",
                });
              }
              resolve(totalDeclined);
            }
          }
        }
        resolve(botTrades.length);
      }
    }
    doDecline();
  });
}

export async function fetchFlagsBatch(userIds) {
  return new Promise((resolve) => {
    executeRoProApiOperation("ropro_fetch_flags", {
      userIds: userIds,
    }).then((data) => {
      resolve(isRoProApiError(data) ? [] : data);
    });
  });
}

export async function loadItems(userID, assetTypes) {
  var myInventory = {};
  var seenCursors = {};
  var cursor = "";
  var completed = false;
  for (var pageIndex = 0; pageIndex < MUTUAL_MAX_PAGES; pageIndex++) {
    var cursorKey = cursor === "" ? "__first__" : cursor;
    if (seenCursors[cursorKey]) {
      throw makeInventoryError("failed");
    }
    seenCursors[cursorKey] = true;
    var page = await getInventoryPage(userID, assetTypes, cursor);
    if (page == null || typeof page !== "object") {
      throw makeInventoryError("failed");
    }
    if (page.code) {
      throw makeInventoryError(page.code === "rate_limited" ? "rate_limited" : page.code === "private" ? "private" : "failed");
    }
    if (!Array.isArray(page.data)) {
      throw makeInventoryError("failed");
    }
    for (var j = 0; j < page.data.length; j++) {
      var item = page.data[j];
      if (item["assetId"] in myInventory) {
        myInventory[item["assetId"]]["quantity"]++;
      } else {
        myInventory[item["assetId"]] = item;
        myInventory[item["assetId"]]["quantity"] = 1;
      }
    }
    if (page.nextPageCursor == null) {
      completed = true;
      break;
    }
    cursor = page.nextPageCursor;
    await new Promise((resolve) => setTimeout(resolve, MUTUAL_INTER_PAGE_DELAY_MS));
  }
  if (!completed) {
    throw makeInventoryError("failed");
  }
  return myInventory;
}

export async function loadInventory(userID) {
  var myInventory = {};
  var seenCursors = {};
  var cursor = "";
  var completed = false;
  for (var pageIndex = 0; pageIndex < MUTUAL_MAX_PAGES; pageIndex++) {
    var cursorKey = cursor === "" ? "__first__" : cursor;
    if (seenCursors[cursorKey]) {
      throw makeInventoryError("failed");
    }
    seenCursors[cursorKey] = true;
    var page = await getPage(userID, cursor);
    if (page == null || typeof page !== "object") {
      throw makeInventoryError("failed");
    }
    if (page.code) {
      throw makeInventoryError(page.code === "rate_limited" ? "rate_limited" : page.code === "private" ? "private" : "failed");
    }
    if (!Array.isArray(page.data)) {
      throw makeInventoryError("failed");
    }
    for (var j = 0; j < page.data.length; j++) {
      var item = page.data[j];
      if (item["assetId"] in myInventory) {
        myInventory[item["assetId"]]["quantity"]++;
      } else {
        myInventory[item["assetId"]] = item;
        myInventory[item["assetId"]]["quantity"] = 1;
      }
    }
    if (page.nextPageCursor == null) {
      completed = true;
      break;
    }
    cursor = page.nextPageCursor;
    await new Promise((resolve) => setTimeout(resolve, MUTUAL_INTER_PAGE_DELAY_MS));
  }
  if (!completed) {
    throw makeInventoryError("failed");
  }
  return myInventory;
}

export async function isInventoryPrivate(userID) {
  var result = await fetchWithRetry(
    function (signal) {
      return fetch(
        "https://inventory.roblox.com/v1/users/" +
          userID +
          "/assets/collectibles?cursor=&sortOrder=Desc&limit=10&assetType=null",
        { signal: signal }
      );
    },
    {
      maxAttempts: 3,
      backoff: { base: 1500, max: 8000, curve: "linear", jitter: 250 },
      retryAfterCapMs: 8000,
      onRateLimited: function () {
        recordRateLimit("mutual_limiteds", undefined, "inventory.roblox.com");
      },
      breakerOpen: function () {
        return isHostRateLimited("inventory.roblox.com");
      },
    }
  );
  return result.status === "private";
}
