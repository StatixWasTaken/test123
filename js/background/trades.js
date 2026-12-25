
import { getCurrentAuthenticatedUserId } from './auth.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { isUuidLike } from './inventoryLoaders.js';
import { recordRateLimit } from './rateLimitMonitor.js';

export function fetchTrades(tradesType, limit) {
  return new Promise((resolve, reject) => {
    fetch(
      "https://trades.roblox.com/v1/trades/" +
        tradesType +
        "?cursor=&limit=" +
        limit +
        "&sortOrder=Desc"
    )
      .then((response) => response.json())
      .then(async (data) => {
        resolve(data);
      })
      .catch(function (e) {
        console.warn("fetchTrades " + tradesType + " failed:", e && e.message ? e.message : e);
        reject(e);
      });
  });
}

export function fetchTradesCursor(tradesType, limit, cursor) {
  return new Promise((resolve, reject) => {
    fetch(
      "https://trades.roblox.com/v1/trades/" +
        tradesType +
        "?cursor=" +
        cursor +
        "&limit=" +
        limit +
        "&sortOrder=Desc"
    )
      .then((response) => response.json())
      .then((data) => {
        resolve(data);
      })
      .catch(function (e) {
        console.warn("fetchTradesCursor " + tradesType + " failed:", e && e.message ? e.message : e);
        reject(e);
      });
  });
}

export function normalizeTradeDetailUser(user) {
  if (!user || typeof user !== "object") {
    return null;
  }
  var userId = parseInt(user.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return null;
  }
  return {
    id: userId,
    name: typeof user.name === "string" ? user.name : "",
    displayName: typeof user.displayName === "string" ? user.displayName : "",
  };
}

export function normalizeTradeDetailInstanceId(value) {
  if (typeof value === "number") {
    var numericValue = parseInt(value);
    if (Number.isFinite(numericValue) && numericValue > 0) {
      return String(numericValue);
    }
    return null;
  }
  if (typeof value !== "string") {
    return null;
  }
  var trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    var parsedNumeric = parseInt(trimmed);
    if (Number.isFinite(parsedNumeric) && parsedNumeric > 0) {
      return String(parsedNumeric);
    }
    return null;
  }
  if (isUuidLike(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

export function normalizeTradeDetailAssetId(item) {
  if (!item || typeof item !== "object") {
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
  return assetId;
}

export function normalizeTradeDetailItem(item) {
  if (!item || typeof item !== "object") {
    return null;
  }
  var normalizedInstanceId = normalizeTradeDetailInstanceId(
    item.collectibleItemInstanceId ?? item.userAssetId
  );
  if (normalizedInstanceId == null) {
    return null;
  }
  var assetId = normalizeTradeDetailAssetId(item);
  if (assetId == null) {
    return null;
  }
  var itemName = item.itemName ?? item.name ?? "";
  if (typeof itemName !== "string" || itemName.trim().length === 0) {
    itemName = "Item #" + String(assetId);
  }
  var recentAveragePrice = parseInt(item.recentAveragePrice ?? item.rap ?? 0);
  if (!Number.isFinite(recentAveragePrice) || recentAveragePrice < 0) {
    recentAveragePrice = 0;
  }
  var serialNumber = parseInt(item.serialNumber);
  if (!Number.isFinite(serialNumber)) {
    serialNumber = null;
  }
  var assetStock = parseInt(item.assetStock);
  if (!Number.isFinite(assetStock) || assetStock < 0) {
    assetStock = null;
  }
  return {
    id: normalizedInstanceId,
    userAssetId: normalizedInstanceId,
    collectibleItemInstanceId: normalizedInstanceId,
    assetId: assetId,
    itemTarget: { itemType: "Asset", targetId: String(assetId) },
    name: itemName,
    itemName: itemName,
    recentAveragePrice: recentAveragePrice,
    serialNumber: serialNumber,
    originalPrice:
      Number.isFinite(parseInt(item.originalPrice)) && parseInt(item.originalPrice) >= 0
        ? parseInt(item.originalPrice)
        : null,
    assetStock: assetStock,
    isOnHold: item.isOnHold === true,
  };
}

export function normalizeTradeDetailOffer(offer) {
  if (!offer || typeof offer !== "object") {
    return null;
  }
  var user = normalizeTradeDetailUser(offer.user);
  if (user == null) {
    return null;
  }
  var items = Array.isArray(offer.items) ? offer.items : [];
  var userAssets = [];
  for (var i = 0; i < items.length; i++) {
    var normalizedItem = normalizeTradeDetailItem(items[i]);
    if (normalizedItem != null) {
      userAssets.push(normalizedItem);
    }
  }
  var robux = parseInt(offer.robux);
  if (!Number.isFinite(robux) || robux < 0) {
    robux = 0;
  }
  return {
    user: user,
    robux: robux,
    userAssets: userAssets,
  };
}

export function normalizeTradeDetailV2(payload, myUserId) {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  var tradeId = parseInt(payload.tradeId ?? payload.id);
  if (!Number.isFinite(tradeId) || tradeId <= 0) {
    return null;
  }
  var offerA = normalizeTradeDetailOffer(payload.participantAOffer);
  var offerB = normalizeTradeDetailOffer(payload.participantBOffer);
  if (offerA == null || offerB == null) {
    return null;
  }
  var counterpartUser = offerA.user;
  var normalizedMyUserId = parseInt(myUserId);
  if (Number.isFinite(normalizedMyUserId) && normalizedMyUserId > 0) {
    if (offerA.user.id === normalizedMyUserId) {
      counterpartUser = offerB.user;
    } else if (offerB.user.id === normalizedMyUserId) {
      counterpartUser = offerA.user;
    }
  }
  return {
    id: tradeId,
    tradeId: tradeId,
    status: typeof payload.status === "string" ? payload.status : "",
    created: payload.created ?? null,
    expiration: payload.expiration ?? null,
    user: counterpartUser,
    offers: [offerA, offerB],
  };
}

export async function requestTradeDetailV2(tradeId, myUserId) {
  try {
    var response = await fetch("https://trades.roblox.com/v2/trades/" + tradeId);
    if (!response.ok) {
      if (response.status === 429) recordRateLimit("trade_detail", undefined, "trades.roblox.com");
      return { ok: false, status: response.status };
    }
    var payload = await response.json();
    var normalizedTrade = normalizeTradeDetailV2(payload, myUserId);
    if (normalizedTrade == null) {
      return { ok: false, status: 500 };
    }
    return { ok: true, trade: normalizedTrade };
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5118",
        operation: "request_trade_detail_v2",
        message: e && e.message ? e.message : String(e),
        impact: "feature_degraded",
      });
    }
    return { ok: false, status: 500 };
  }
}

export function fetchTrade(tradeId) {
  return new Promise((resolve) => {
    async function doFetchTrade() {
      var myUserId = await getCurrentAuthenticatedUserId();
      var result = await requestTradeDetailV2(tradeId, myUserId);
      if (result.ok) {
        resolve(result.trade);
      } else {
        resolve({});
      }
    }
    doFetchTrade();
  });
}

export function fetchValues(trades) {
  return new Promise((resolve) => {
    executeRoProApiOperation("ropro_trade_protection_backend", {
      trades: trades,
    }).then((data) => {
      resolve(isRoProApiError(data) ? {} : data);
    });
  });
}

export function fetchItemValues(items) {
  return new Promise((resolve) => {
    executeRoProApiOperation("ropro_item_info_backend", {
      items: items,
    }).then((data) => {
      resolve(isRoProApiError(data) ? {} : data);
    });
  });
}

export function fetchPlayerThumbnails(userIds) {
  return new Promise((resolve, reject) => {
    fetch(
      "https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" +
        userIds.join() +
        "&size=420x420&format=Png&isCircular=false"
    )
      .then((response) => response.json())
      .then((data) => {
        resolve(data);
      })
      .catch(function (e) {
        console.warn("fetchPlayerThumbnails failed:", e && e.message ? e.message : e);
        reject(e);
      });
  });
}

export function cancelTrade(id, token) {
  return new Promise((resolve) => {
    try {
      fetch("https://trades.roblox.com/v1/trades/" + id + "/decline", {
        method: "POST",
        headers: { "X-CSRF-TOKEN": token },
      })
        .then((response) => response.json())
        .then((data) => {
          resolve(data);
        });
    } catch (e) {
      console.warn("cancel_trade failed:", e && e.message ? e.message : e);
      resolve("");
    }
  });
}

export function addCommas(nStr) {
  nStr += "";
  var x = nStr.split(".");
  var x1 = x[0];
  var x2 = x.length > 1 ? "." + x[1] : "";
  var rgx = /(\d+)(\d{3})/;
  while (rgx.test(x1)) {
    x1 = x1.replace(rgx, "$1" + "," + "$2");
  }
  return x1 + x2;
}
