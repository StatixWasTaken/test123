
import { getStorage, getLocalStorage, setLocalStorage } from './storage.js';
import { normalizePositiveUserId } from './auth.js';

export var ROPRO_SHARED_INVENTORY_CACHE_KEY = "rpSharedInventoryCacheV1";
export var ROPRO_SHARED_INVENTORY_CACHE_VERSION = 1;
export var ROPRO_SHARED_INVENTORY_SCOPE_CONFIG = {
  tradable_instances: {
    ttlMs: 3 * 60 * 1000,
    staleTtlMs: 15 * 60 * 1000,
    maxEntries: 4,
    persistSelfOnly: true,
    validateData: isValidSharedInventoryArrayRows,
  },
  quick_equip_full: {
    ttlMs: 10 * 60 * 1000,
    staleTtlMs: 60 * 60 * 1000,
    maxEntries: 2,
    persistSelfOnly: true,
    validateData: isValidSharedInventoryArrayRows,
  },
  mutual_profile_items_map: {
    ttlMs: 10 * 60 * 1000,
    staleTtlMs: 30 * 60 * 1000,
    maxEntries: 12,
    persistSelfOnly: true,
    validateData: isValidSharedInventoryObjectMap,
  },
  mutual_limiteds_map: {
    ttlMs: 10 * 60 * 1000,
    staleTtlMs: 30 * 60 * 1000,
    maxEntries: 12,
    persistSelfOnly: true,
    validateData: isValidSharedInventoryObjectMap,
  },
};
export var roproSharedInventoryCacheLoaded = false;
export var roproSharedInventoryCache = {
  tradable_instances: {},
  quick_equip_full: {},
  mutual_profile_items_map: {},
  mutual_limiteds_map: {},
};
export var roproSharedInventoryInflight = {};
export var roproSharedInventoryPersistTimer = null;

export function isValidSharedInventoryArrayRows(rows) {
  return Array.isArray(rows);
}

export function isValidSharedInventoryObjectMap(rows) {
  return rows != null && typeof rows === "object" && !Array.isArray(rows);
}

export function normalizeSharedInventoryCacheUserId(userID) {
  var normalized = parseInt(userID, 10);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return null;
  }
  return normalized;
}

export function isValidSharedInventoryData(scopeName, rows) {
  var scopeConfig = ROPRO_SHARED_INVENTORY_SCOPE_CONFIG[scopeName];
  if (
    scopeConfig != null &&
    typeof scopeConfig === "object" &&
    typeof scopeConfig.validateData === "function"
  ) {
    return scopeConfig.validateData(rows);
  }
  return Array.isArray(rows);
}

export function normalizeSharedInventoryCacheEntry(scopeName, rawEntry, scopeConfig, nowMs) {
  if (
    rawEntry == null ||
    typeof rawEntry !== "object" ||
    !isValidSharedInventoryData(scopeName, rawEntry.data)
  ) {
    return null;
  }
  var now = Number.isFinite(nowMs) ? nowMs : Date.now();
  var fetchedAt = parseInt(rawEntry.fetchedAt, 10);
  if (!Number.isFinite(fetchedAt) || fetchedAt <= 0) {
    fetchedAt = now;
  }
  var expiresAt = parseInt(rawEntry.expiresAt, 10);
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    expiresAt = fetchedAt + scopeConfig.ttlMs;
  }
  var staleAt = parseInt(rawEntry.staleAt, 10);
  if (!Number.isFinite(staleAt) || staleAt < expiresAt) {
    staleAt = expiresAt + scopeConfig.staleTtlMs;
  }
  if (staleAt <= now) {
    return null;
  }
  return {
    data: rawEntry.data,
    fetchedAt: fetchedAt,
    expiresAt: expiresAt,
    staleAt: staleAt,
    persisted: rawEntry.persisted !== false,
  };
}

export function pruneSharedInventoryScopeCache(scopeName, nowMs) {
  var scopeConfig = ROPRO_SHARED_INVENTORY_SCOPE_CONFIG[scopeName];
  var scopeCache = roproSharedInventoryCache[scopeName];
  if (
    !scopeConfig ||
    scopeCache == null ||
    typeof scopeCache !== "object" ||
    Array.isArray(scopeCache)
  ) {
    roproSharedInventoryCache[scopeName] = {};
    return;
  }
  var now = Number.isFinite(nowMs) ? nowMs : Date.now();
  var keys = Object.keys(scopeCache);
  var retainedKeys = [];
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var normalizedEntry = normalizeSharedInventoryCacheEntry(
      scopeName,
      scopeCache[key],
      scopeConfig,
      now
    );
    if (normalizedEntry == null) {
      delete scopeCache[key];
      continue;
    }
    scopeCache[key] = normalizedEntry;
    retainedKeys.push(key);
  }
  if (retainedKeys.length <= scopeConfig.maxEntries) {
    return;
  }
  retainedKeys.sort(function (left, right) {
    return scopeCache[right].fetchedAt - scopeCache[left].fetchedAt;
  });
  for (var removeIndex = scopeConfig.maxEntries; removeIndex < retainedKeys.length; removeIndex++) {
    delete scopeCache[retainedKeys[removeIndex]];
  }
}

export function pruneSharedInventoryCache(nowMs) {
  var scopeNames = Object.keys(ROPRO_SHARED_INVENTORY_SCOPE_CONFIG);
  for (var i = 0; i < scopeNames.length; i++) {
    pruneSharedInventoryScopeCache(scopeNames[i], nowMs);
  }
}

export async function ensureSharedInventoryCacheLoaded() {
  if (roproSharedInventoryCacheLoaded) {
    return;
  }
  var stored = await getLocalStorage(ROPRO_SHARED_INVENTORY_CACHE_KEY);
  var isValidStoredCache =
    stored != null &&
    typeof stored === "object" &&
    parseInt(stored.version, 10) === ROPRO_SHARED_INVENTORY_CACHE_VERSION &&
    stored.scopes != null &&
    typeof stored.scopes === "object" &&
    !Array.isArray(stored.scopes);
  if (isValidStoredCache) {
    var nextCache = {};
    var scopeNames = Object.keys(ROPRO_SHARED_INVENTORY_SCOPE_CONFIG);
    for (var i = 0; i < scopeNames.length; i++) {
      var scopeName = scopeNames[i];
      var storedScope = stored.scopes[scopeName];
      nextCache[scopeName] =
        storedScope != null &&
        typeof storedScope === "object" &&
        !Array.isArray(storedScope)
          ? storedScope
          : {};
    }
    roproSharedInventoryCache = nextCache;
  } else {
    roproSharedInventoryCache = {
      tradable_instances: {},
      quick_equip_full: {},
      mutual_profile_items_map: {},
      mutual_limiteds_map: {},
    };
  }
  roproSharedInventoryCacheLoaded = true;
  pruneSharedInventoryCache(Date.now());
}

export function buildSharedInventoryPersistPayload() {
  var scopesPayload = {};
  var scopeNames = Object.keys(ROPRO_SHARED_INVENTORY_SCOPE_CONFIG);
  for (var i = 0; i < scopeNames.length; i++) {
    var scopeName = scopeNames[i];
    var scopeCache = roproSharedInventoryCache[scopeName];
    var persistedScope = {};
    if (
      scopeCache != null &&
      typeof scopeCache === "object" &&
      !Array.isArray(scopeCache)
    ) {
      var keys = Object.keys(scopeCache);
      for (var keyIndex = 0; keyIndex < keys.length; keyIndex++) {
        var cacheKey = keys[keyIndex];
        var entry = scopeCache[cacheKey];
        if (entry == null || typeof entry !== "object" || entry.persisted !== true) {
          continue;
        }
        persistedScope[cacheKey] = {
          data: entry.data,
          fetchedAt: entry.fetchedAt,
          expiresAt: entry.expiresAt,
          staleAt: entry.staleAt,
          persisted: true,
        };
      }
    }
    scopesPayload[scopeName] = persistedScope;
  }
  return {
    version: ROPRO_SHARED_INVENTORY_CACHE_VERSION,
    scopes: scopesPayload,
  };
}

export async function persistSharedInventoryCacheNow() {
  pruneSharedInventoryCache(Date.now());
  try {
    await setLocalStorage(
      ROPRO_SHARED_INVENTORY_CACHE_KEY,
      buildSharedInventoryPersistPayload()
    );
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-EX-5125",
        operation: "persist_shared_inventory_cache",
        message: e && e.message ? e.message : String(e),
        impact: "cache_degraded",
      });
    }
  }
}

export function scheduleSharedInventoryCachePersist() {
  if (roproSharedInventoryPersistTimer != null) {
    clearTimeout(roproSharedInventoryPersistTimer);
  }
  roproSharedInventoryPersistTimer = setTimeout(function () {
    roproSharedInventoryPersistTimer = null;
    persistSharedInventoryCacheNow();
  }, 500);
}

export function setSharedInventoryCacheEntry(scopeName, userID, rows, persisted) {
  var scopeConfig = ROPRO_SHARED_INVENTORY_SCOPE_CONFIG[scopeName];
  var normalizedUserId = normalizeSharedInventoryCacheUserId(userID);
  if (
    scopeConfig == null ||
    normalizedUserId == null ||
    !isValidSharedInventoryData(scopeName, rows)
  ) {
    return;
  }
  if (
    roproSharedInventoryCache[scopeName] == null ||
    typeof roproSharedInventoryCache[scopeName] !== "object" ||
    Array.isArray(roproSharedInventoryCache[scopeName])
  ) {
    roproSharedInventoryCache[scopeName] = {};
  }
  var now = Date.now();
  roproSharedInventoryCache[scopeName][String(normalizedUserId)] = {
    data: rows,
    fetchedAt: now,
    expiresAt: now + scopeConfig.ttlMs,
    staleAt: now + scopeConfig.ttlMs + scopeConfig.staleTtlMs,
    persisted: persisted === true,
  };
  pruneSharedInventoryScopeCache(scopeName, now);
  if (persisted === true) {
    scheduleSharedInventoryCachePersist();
  }
}

export function getSharedInventoryCacheEntry(scopeName, userID, allowStale) {
  var scopeConfig = ROPRO_SHARED_INVENTORY_SCOPE_CONFIG[scopeName];
  var normalizedUserId = normalizeSharedInventoryCacheUserId(userID);
  if (scopeConfig == null || normalizedUserId == null) {
    return null;
  }
  var scopeCache = roproSharedInventoryCache[scopeName];
  if (
    scopeCache == null ||
    typeof scopeCache !== "object" ||
    Array.isArray(scopeCache)
  ) {
    return null;
  }
  var key = String(normalizedUserId);
  var entry = normalizeSharedInventoryCacheEntry(
    scopeName,
    scopeCache[key],
    scopeConfig,
    Date.now()
  );
  if (entry == null) {
    if (scopeCache[key] != null) {
      delete scopeCache[key];
    }
    return null;
  }
  scopeCache[key] = entry;
  var now = Date.now();
  if (now <= entry.expiresAt) {
    return {
      data: entry.data,
      stale: false,
    };
  }
  if (allowStale === true && now <= entry.staleAt) {
    return {
      data: entry.data,
      stale: true,
    };
  }
  if (entry.persisted === true) {
    scheduleSharedInventoryCachePersist();
  }
  delete scopeCache[key];
  return null;
}

export function getSharedInventoryInflightKey(scopeName, userID) {
  var normalizedUserId = normalizeSharedInventoryCacheUserId(userID);
  if (normalizedUserId == null) {
    return null;
  }
  return scopeName + ":" + String(normalizedUserId);
}

export async function shouldPersistSharedInventoryCache(scopeName, userID) {
  var scopeConfig = ROPRO_SHARED_INVENTORY_SCOPE_CONFIG[scopeName];
  if (scopeConfig == null) {
    return false;
  }
  if (scopeConfig.persistSelfOnly !== true) {
    return true;
  }
  var normalizedUserId = normalizeSharedInventoryCacheUserId(userID);
  if (normalizedUserId == null) {
    return false;
  }
  var localUserId = normalizePositiveUserId(await getStorage("rpUserID"));
  return localUserId != null && localUserId === normalizedUserId;
}

export function normalizeSharedInventoryLoadFailure(result, fallbackError) {
  return {
    ok: false,
    code:
      result != null &&
      typeof result === "object" &&
      typeof result.code === "string" &&
      result.code.length > 0
        ? result.code
        : "failed",
    error:
      result != null &&
      typeof result === "object" &&
      typeof result.error === "string" &&
      result.error.length > 0
        ? result.error
        : fallbackError,
    data: [],
  };
}

export async function loadAndCacheSharedInventory(scopeName, userID, loader) {
  var normalizedUserId = normalizeSharedInventoryCacheUserId(userID);
  if (normalizedUserId == null) {
    return normalizeSharedInventoryLoadFailure(
      { code: "failed", error: "Invalid user ID." },
      "Invalid user ID."
    );
  }
  var inflightKey = getSharedInventoryInflightKey(scopeName, normalizedUserId);
  if (inflightKey == null) {
    return normalizeSharedInventoryLoadFailure(
      { code: "failed", error: "Invalid inventory cache key." },
      "Invalid inventory cache key."
    );
  }
  if (roproSharedInventoryInflight[inflightKey] != null) {
    return await roproSharedInventoryInflight[inflightKey];
  }
  roproSharedInventoryInflight[inflightKey] = (async function () {
    var result = await loader(normalizedUserId);
    if (
      result != null &&
      typeof result === "object" &&
      result.ok === true &&
      isValidSharedInventoryData(scopeName, result.data)
    ) {
      var persisted = await shouldPersistSharedInventoryCache(scopeName, normalizedUserId);
      setSharedInventoryCacheEntry(scopeName, normalizedUserId, result.data, persisted);
      return {
        ok: true,
        data: result.data,
        cacheStatus: "network",
      };
    }
    return normalizeSharedInventoryLoadFailure(
      result,
      "Failed to load inventory."
    );
  })();
  try {
    return await roproSharedInventoryInflight[inflightKey];
  } finally {
    delete roproSharedInventoryInflight[inflightKey];
  }
}

export function refreshSharedInventoryInBackground(scopeName, userID, loader) {
  loadAndCacheSharedInventory(scopeName, userID, loader).catch(function (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5031", operation: "refreshSharedInventoryInBackground", message: "Background inventory refresh failed for " + scopeName + ": " + (e && e.message ? e.message : "unknown"), impact: "inventory_degraded" });
    }
  });
}

export async function getSharedInventory(scopeName, userID, loader, options) {
  var safeOptions = options != null && typeof options === "object" ? options : {};
  var allowStale = safeOptions.allowStale !== false;
  var refreshStale = safeOptions.refreshStale !== false;
  await ensureSharedInventoryCacheLoaded();
  var cached = getSharedInventoryCacheEntry(scopeName, userID, allowStale);
  if (cached != null) {
    if (cached.stale === true && refreshStale) {
      refreshSharedInventoryInBackground(scopeName, userID, loader);
    }
    return {
      ok: true,
      data: cached.data,
      cacheStatus: cached.stale ? "stale" : "fresh",
    };
  }
  return await loadAndCacheSharedInventory(scopeName, userID, loader);
}
