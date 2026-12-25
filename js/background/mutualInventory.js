
import { getStorage } from './storage.js';
import {
  stripTags,
  normalizeMutualUserId,
  normalizeMutualAssetOrUniverseId,
  MUTUAL_ICON_PLACEHOLDER_URL,
  fetchMutualAssetThumbnailsById,
  buildMutualAssetFallbackThumbnailUrl,
  buildMutualReadFailure,
} from './social.js';
import { getSharedInventory } from './inventoryCache.js';
import { loadItems, loadInventory, isInventoryPrivate } from './inventoryLoaders.js';

export var MUTUAL_PROFILE_ITEM_ASSET_TYPES =
  "Hat,Face,Gear,Package,HairAccessory,FaceAccessory,NeckAccessory,ShoulderAccessory,FrontAccessory,BackAccessory,WaistAccessory,Shirt,Pants";
export var MUTUAL_ITEMS_CACHE_TTL_MS = 10 * 60 * 1000;
export var MUTUAL_LIMITEDS_CACHE_TTL_MS = 10 * 60 * 1000;
export var MUTUAL_INVENTORY_CACHE_MAX_ENTRIES = 40;
export var mutualItemsInventoryCache = {};
export var mutualItemsInventoryInflight = {};
export var mutualLimitedInventoryCache = {};
export var mutualLimitedInventoryInflight = {};

export function pruneMutualInventoryCache(cache) {
  var keys = Object.keys(cache);
  if (keys.length <= MUTUAL_INVENTORY_CACHE_MAX_ENTRIES) {
    return;
  }
  keys.sort(function (left, right) {
    var leftTimestamp =
      cache[left] != null && Number.isFinite(cache[left].expiresAt)
        ? cache[left].expiresAt
        : 0;
    var rightTimestamp =
      cache[right] != null && Number.isFinite(cache[right].expiresAt)
        ? cache[right].expiresAt
        : 0;
    return leftTimestamp - rightTimestamp;
  });
  var removeCount = keys.length - MUTUAL_INVENTORY_CACHE_MAX_ENTRIES;
  for (var i = 0; i < removeCount; i++) {
    delete cache[keys[i]];
  }
}

export function getMutualInventoryCacheEntry(cache, key) {
  if (typeof key != "string" || key.length == 0) {
    return null;
  }
  var entry = cache[key];
  if (
    entry == null ||
    typeof entry != "object" ||
    !Number.isFinite(entry.expiresAt) ||
    entry.value == null
  ) {
    delete cache[key];
    return null;
  }
  if (Date.now() >= entry.expiresAt) {
    delete cache[key];
    return null;
  }
  return entry.value;
}

export function setMutualInventoryCacheEntry(cache, key, value, ttlMs) {
  if (typeof key != "string" || key.length == 0 || value == null) {
    return;
  }
  cache[key] = {
    value: value,
    expiresAt: Date.now() + ttlMs,
  };
  pruneMutualInventoryCache(cache);
}

export function buildMutualItemsCacheKey(userID, assetTypes) {
  var normalizedUserId = normalizeMutualUserId(userID);
  var normalizedAssetTypes = stripTags(
    typeof assetTypes == "string" ? assetTypes : ""
  );
  if (normalizedUserId == null || normalizedAssetTypes.length == 0) {
    return null;
  }
  return normalizedUserId + "::" + normalizedAssetTypes;
}

export function buildMutualLimitedsCacheKey(userID) {
  var normalizedUserId = normalizeMutualUserId(userID);
  if (normalizedUserId == null) {
    return null;
  }
  return String(normalizedUserId);
}

export function validateMutualInventoryMap(value) {
  return value != null && typeof value == "object" && !Array.isArray(value);
}

function isMutualResultRateLimited(results) {
  for (var i = 0; i < results.length; i++) {
    if (
      results[i] != null &&
      results[i].status === "rejected" &&
      results[i].reason != null &&
      results[i].reason.code === "rate_limited"
    ) {
      return true;
    }
  }
  return false;
}

function logMutualRateLimited(surface) {
  if (typeof RoProErrorLogger !== "undefined") {
    RoProErrorLogger.logError({
      code: "ERR-EX-5326",
      operation: "mutual_" + surface + "_rate_limited",
      message: "Mutual " + surface + " crawl rate limited by Roblox.",
      impact: "feature_degraded",
    });
  }
}

export async function loadItemsForMutual(userID, assetTypes) {
  var cacheKey = buildMutualItemsCacheKey(userID, assetTypes);
  if (cacheKey == null) {
    throw new Error("Invalid mutual items cache key.");
  }
  var normalizedAssetTypes = stripTags(
    typeof assetTypes == "string" ? assetTypes : ""
  );
  if (normalizedAssetTypes.length == 0) {
    throw new Error("Invalid mutual items asset types.");
  }
  var cached = getMutualInventoryCacheEntry(mutualItemsInventoryCache, cacheKey);
  if (cached != null) {
    return cached;
  }
  if (mutualItemsInventoryInflight[cacheKey] != null) {
    return await mutualItemsInventoryInflight[cacheKey];
  }
  mutualItemsInventoryInflight[cacheKey] = (async function () {
    var inventory = null;
    if (normalizedAssetTypes === MUTUAL_PROFILE_ITEM_ASSET_TYPES) {
      var sharedResult = await getSharedInventory(
        "mutual_profile_items_map",
        userID,
        async function (loadUserId) {
          try {
            var loaded = await loadItems(loadUserId, MUTUAL_PROFILE_ITEM_ASSET_TYPES);
            if (!validateMutualInventoryMap(loaded)) {
              return { ok: false, code: "failed", error: "Unexpected mutual items payload.", data: {} };
            }
            return { ok: true, data: loaded };
          } catch (e) {
            return {
              ok: false,
              code: e && (e.code === "rate_limited" || e.code === "private") ? e.code : "failed",
              error: e && e.message ? e.message : "Failed to load mutual items.",
              data: {},
            };
          }
        },
        {
          allowStale: true,
          refreshStale: true,
        }
      );
      if (!sharedResult.ok) {
        var itemsError = new Error(sharedResult.error || "Failed to load mutual items.");
        itemsError.code = sharedResult.code;
        throw itemsError;
      }
      inventory = sharedResult.data;
    } else {
      inventory = await loadItems(userID, normalizedAssetTypes);
    }
    if (!validateMutualInventoryMap(inventory)) {
      throw new Error("Unexpected mutual items payload.");
    }
    setMutualInventoryCacheEntry(
      mutualItemsInventoryCache,
      cacheKey,
      inventory,
      MUTUAL_ITEMS_CACHE_TTL_MS
    );
    return inventory;
  })();
  try {
    return await mutualItemsInventoryInflight[cacheKey];
  } finally {
    delete mutualItemsInventoryInflight[cacheKey];
  }
}

export async function loadLimitedsForMutual(userID) {
  var cacheKey = buildMutualLimitedsCacheKey(userID);
  if (cacheKey == null) {
    throw new Error("Invalid mutual limiteds cache key.");
  }
  var cached = getMutualInventoryCacheEntry(mutualLimitedInventoryCache, cacheKey);
  if (cached != null) {
    return cached;
  }
  if (mutualLimitedInventoryInflight[cacheKey] != null) {
    return await mutualLimitedInventoryInflight[cacheKey];
  }
  mutualLimitedInventoryInflight[cacheKey] = (async function () {
    var sharedResult = await getSharedInventory(
      "mutual_limiteds_map",
      userID,
      async function (loadUserId) {
        try {
          var loaded = await loadInventory(loadUserId);
          if (!validateMutualInventoryMap(loaded)) {
            return { ok: false, code: "failed", error: "Unexpected mutual limiteds payload.", data: {} };
          }
          return { ok: true, data: loaded };
        } catch (e) {
          return {
            ok: false,
            code: e && (e.code === "rate_limited" || e.code === "private") ? e.code : "failed",
            error: e && e.message ? e.message : "Failed to load mutual limiteds.",
            data: {},
          };
        }
      },
      {
        allowStale: true,
        refreshStale: true,
      }
    );
    if (!sharedResult.ok) {
      var limitedsError = new Error(sharedResult.error || "Failed to load mutual limiteds.");
      limitedsError.code = sharedResult.code;
      throw limitedsError;
    }
    var inventory = sharedResult.data;
    if (!validateMutualInventoryMap(inventory)) {
      throw new Error("Unexpected mutual limiteds payload.");
    }
    setMutualInventoryCacheEntry(
      mutualLimitedInventoryCache,
      cacheKey,
      inventory,
      MUTUAL_LIMITEDS_CACHE_TTL_MS
    );
    return inventory;
  })();
  try {
    return await mutualLimitedInventoryInflight[cacheKey];
  } finally {
    delete mutualLimitedInventoryInflight[cacheKey];
  }
}

export async function mutualItems(userId) {
  return new Promise((resolve) => {
    async function doGet() {
      var myId = await getStorage("rpUserID");
      var inventoryResults = await Promise.allSettled([
        loadItemsForMutual(myId, MUTUAL_PROFILE_ITEM_ASSET_TYPES),
        loadItemsForMutual(userId, MUTUAL_PROFILE_ITEM_ASSET_TYPES),
      ]);
      if (isMutualResultRateLimited(inventoryResults)) {
        logMutualRateLimited("items");
        resolve([{ rateLimited: true }]);
        return;
      }
      if (inventoryResults[1].status != "fulfilled") {
        var itemsReason = inventoryResults[1].reason;
        resolve([itemsReason != null && itemsReason.code === "private" ? { error: true, isPrivate: true } : { error: true }]);
        return;
      }
      if (inventoryResults[0].status != "fulfilled") {
        resolve(buildMutualReadFailure());
        return;
      }
      var myItems = inventoryResults[0].value;
      var theirItems = inventoryResults[1].value;
      var mutualAssetIds = [];
      var mutuals = [];
      for (let item in theirItems) {
        if (item in myItems) {
          var mutualAssetId = normalizeMutualAssetOrUniverseId(myItems[item].assetId);
          if (mutualAssetId == null) {
            continue;
          }
          mutualAssetIds.push(mutualAssetId);
          mutuals.push({
            name: stripTags(myItems[item].name),
            link: stripTags(
              "https://www.roblox.com/catalog/" + myItems[item].assetId
            ),
            icon: MUTUAL_ICON_PLACEHOLDER_URL,
            additional: "",
          });
        }
      }
      var thumbnailMap = await fetchMutualAssetThumbnailsById(mutualAssetIds);
      for (var mutualIndex = 0; mutualIndex < mutuals.length; mutualIndex++) {
        var assetId = mutualAssetIds[mutualIndex];
        mutuals[mutualIndex].icon =
          assetId in thumbnailMap
            ? thumbnailMap[assetId]
            : buildMutualAssetFallbackThumbnailUrl(assetId);
      }
      resolve(mutuals);
    }
    doGet();
  });
}

export async function mutualLimiteds(userId) {
  return new Promise((resolve) => {
    async function doGet() {
      var targetUserId = normalizeMutualUserId(userId);
      if (targetUserId == null) {
        resolve([{ error: true }]);
        return;
      }
      if (await isInventoryPrivate(targetUserId)) {
        resolve([{ error: true, isPrivate: true }]);
        return;
      }
      var myId = await getStorage("rpUserID");
      var inventoryResults = await Promise.allSettled([
        loadLimitedsForMutual(myId),
        loadLimitedsForMutual(targetUserId),
      ]);
      if (isMutualResultRateLimited(inventoryResults)) {
        logMutualRateLimited("limiteds");
        resolve([{ rateLimited: true }]);
        return;
      }
      if (inventoryResults[1].status != "fulfilled") {
        var limitedsReason = inventoryResults[1].reason;
        resolve([limitedsReason != null && limitedsReason.code === "private" ? { error: true, isPrivate: true } : { error: true }]);
        return;
      }
      if (inventoryResults[0].status != "fulfilled") {
        resolve(buildMutualReadFailure());
        return;
      }
      var myLimiteds = inventoryResults[0].value;
      var theirLimiteds = inventoryResults[1].value;
      var mutualAssetIds = [];
      var mutuals = [];
      for (let item in theirLimiteds) {
        if (item in myLimiteds) {
          var mutualAssetId = normalizeMutualAssetOrUniverseId(
            myLimiteds[item].assetId
          );
          if (mutualAssetId == null) {
            continue;
          }
          mutualAssetIds.push(mutualAssetId);
          mutuals.push({
            name: stripTags(myLimiteds[item].name),
            link: stripTags(
              "https://www.roblox.com/catalog/" + myLimiteds[item].assetId
            ),
            icon: MUTUAL_ICON_PLACEHOLDER_URL,
            additional: "Quantity: " + parseInt(theirLimiteds[item].quantity),
          });
        }
      }
      var thumbnailMap = await fetchMutualAssetThumbnailsById(mutualAssetIds);
      for (var mutualIndex = 0; mutualIndex < mutuals.length; mutualIndex++) {
        var assetId = mutualAssetIds[mutualIndex];
        mutuals[mutualIndex].icon =
          assetId in thumbnailMap
            ? thumbnailMap[assetId]
            : buildMutualAssetFallbackThumbnailUrl(assetId);
      }
      resolve(mutuals);
    }
    doGet();
  });
}
