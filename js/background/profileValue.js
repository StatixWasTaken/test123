import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { recordRateLimit } from './rateLimitMonitor.js';

function normalizeCachedResult(payload) {
  if (payload == null || typeof payload !== "object") {
    return null;
  }
  if (payload.value === null || payload.value === undefined) {
    return null;
  }
  if (payload.value === "private") {
    return { value: "private" };
  }
  var parsed = parseInt(payload.value, 10);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return { value: Math.max(0, parsed) };
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function parseRetryAfterMs(header) {
  if (!header) return 0;
  var seconds = parseInt(header, 10);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 8000);
  var dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    var diff = dateMs - Date.now();
    return diff > 0 ? Math.min(diff, 8000) : 0;
  }
  return 0;
}

function backoffMs(attempt, kind) {
  var base = kind === "rate_limited" ? 1200 : 500;
  var max = kind === "rate_limited" ? 6000 : 2000;
  return Math.min(max, base * attempt) + Math.floor(Math.random() * 250);
}

async function fetchInventoryPage(userID, cursor) {
  var url =
    "https://inventory.roblox.com/v1/users/" + userID +
    "/assets/collectibles?cursor=" + encodeURIComponent(cursor) +
    "&limit=100&sortOrder=Desc";
  var maxAttempts = 6;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    var response;
    var pageTimeoutId;
    try {
      var controller = new AbortController();
      pageTimeoutId = setTimeout(function () { controller.abort(); }, 10000);
      response = await fetch(url, { credentials: "omit", signal: controller.signal });
      clearTimeout(pageTimeoutId);
    } catch (e) {
      if (pageTimeoutId) clearTimeout(pageTimeoutId);
      if (attempt >= maxAttempts) return { status: "error" };
      await sleep(backoffMs(attempt, "transient"));
      continue;
    }
    if (response.status === 403) return { status: "private" };
    if (response.status === 404) return { status: "not_found" };
    if (response.status === 429) {
      recordRateLimit("profile_value", undefined, "inventory.roblox.com");
      if (attempt >= maxAttempts) return { status: "rate_limited" };
      var retryAfter = response.headers && response.headers.get ? response.headers.get("Retry-After") : null;
      var delay = parseRetryAfterMs(retryAfter) || backoffMs(attempt, "rate_limited");
      await sleep(delay);
      continue;
    }
    if (!response.ok) {
      if (attempt >= maxAttempts) return { status: "error" };
      await sleep(backoffMs(attempt, "transient"));
      continue;
    }
    try {
      var payload = await response.json();
      return { status: "ok", payload: payload };
    } catch (e) {
      return { status: "error" };
    }
  }
  return { status: "error" };
}

async function crawlInventoryFrequencies(userID) {
  var frequencies = {};
  var cursor = "";
  var maxPages = 500;
  var seenCursors = {};
  var safetyDeadline = Date.now() + 600000;
  for (var page = 0; page < maxPages; page++) {
    if (Date.now() > safetyDeadline) return { ok: false };
    var key = cursor === "" ? "__first__" : cursor;
    if (seenCursors[key]) return { ok: false };
    seenCursors[key] = true;

    var resp = await fetchInventoryPage(userID, cursor);
    if (resp.status === "private") return { ok: true, status: "private" };
    if (resp.status === "not_found") return { ok: true, status: "not_found" };
    if (resp.status !== "ok") return { ok: false };

    var data = (resp.payload && Array.isArray(resp.payload.data)) ? resp.payload.data : [];
    for (var i = 0; i < data.length; i++) {
      var aid = parseInt(data[i] && data[i].assetId, 10);
      if (!Number.isFinite(aid) || aid <= 0) continue;
      frequencies[aid] = (frequencies[aid] || 0) + 1;
    }
    var next = resp.payload && typeof resp.payload.nextPageCursor === "string" && resp.payload.nextPageCursor.length > 0
      ? resp.payload.nextPageCursor
      : null;
    if (next == null) return { ok: true, status: "ok", frequencies: frequencies };
    cursor = next;
    await sleep(400 + Math.floor(Math.random() * 200));
  }
  return { ok: false };
}

async function computeProfileValueFromRoblox(userID) {
  var crawl = await crawlInventoryFrequencies(userID);
  if (!crawl.ok) {
    return { ok: false };
  }
  if (crawl.status === "private") {
    return { ok: true, value: "private", rap: 0 };
  }
  if (crawl.status === "not_found") {
    return { ok: true, value: 0, rap: 0 };
  }
  var assetIds = Object.keys(crawl.frequencies).map(function (s) { return parseInt(s, 10); });
  if (assetIds.length === 0) {
    return { ok: true, value: 0, rap: 0 };
  }
  var values = await executeRoProApiOperation("ropro_item_info_backend", { items: assetIds });
  if (isRoProApiError(values)) {
    return { ok: false };
  }
  if (values == null || typeof values !== "object") {
    return { ok: false };
  }
  var total = 0;
  for (var i = 0; i < assetIds.length; i++) {
    var aid = assetIds[i];
    var freq = crawl.frequencies[aid] || 0;
    if (freq <= 0) continue;
    if (Object.prototype.hasOwnProperty.call(values, aid)) {
      var v = parseInt(values[aid], 10);
      if (Number.isFinite(v) && v > 0) total += v * freq;
    }
  }
  return { ok: true, value: total, rap: total };
}

async function submitProfileValue(userID, computed) {
  if (!computed || computed.ok !== true) return;
  try {
    await executeRoProApiOperation("ropro_submit_profile_value", {
      userId: userID,
      rap: computed.rap == null ? 0 : computed.rap,
      value: computed.value,
    });
  } catch (e) {}
}

var _profileValueCrawlInflight = {};

export async function getProfileValue(userID) {
  var normalizedUserId = parseInt(userID, 10);
  if (!Number.isFinite(normalizedUserId) || normalizedUserId <= 0) {
    return { value: 0 };
  }

  var cacheRead = await executeRoProApiOperation("ropro_get_profile_value_cache", {
    userId: normalizedUserId,
  });
  if (!isRoProApiError(cacheRead)) {
    var cached = normalizeCachedResult(cacheRead);
    if (cached != null) return cached;
  }

  var crawlPromise = _profileValueCrawlInflight[normalizedUserId];
  if (crawlPromise == null) {
    crawlPromise = computeProfileValueFromRoblox(normalizedUserId)
      .then(function (computed) {
        if (computed && computed.ok === true) {
          submitProfileValue(normalizedUserId, computed);
        }
        return computed;
      })
      .catch(function () { return { ok: false }; })
      .then(function (result) {
        delete _profileValueCrawlInflight[normalizedUserId];
        return result;
      });
    _profileValueCrawlInflight[normalizedUserId] = crawlPromise;
  }

  var result = await crawlPromise;
  if (!result || result.ok !== true) {
    return { value: "Unavailable" };
  }
  if (result.value === "private") return { value: "private" };
  return { value: Math.max(0, parseInt(result.value, 10) || 0) };
}
