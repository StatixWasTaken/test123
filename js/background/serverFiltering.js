import { getLocalStorage, setLocalStorage } from './storage.js';
import { executeRoProApiOperation, isRoProApiError, isRoProVerificationRequiredError } from './apiOperations.js';
import { is_gate_unlocked } from './featureGating.js';
import {
  gameJoinTelemetry_cooldownActive,
  gameJoinTelemetry_cursorWindowActive,
  gameJoinTelemetry_fetchCandidatesOnly,
  gameJoinTelemetry_fetchCandidatesRaw,
  gameJoinTelemetry_runUnifiedCycle,
  gameJoinTelemetry_decodeCursorToken,
  gameJoinTelemetry_postCursorSample,
  gameJoinTelemetry_fetchServerPage,
  gameJoinTelemetry_markCursorWindow,
  gameJoinTelemetry_markCursorWindowIfCurrent,
  gameJoinTelemetry_nextCursorWindowGeneration,
  gameJoinTelemetry_cacheCursorWindowMs,
  GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC,
  GAME_JOIN_TELEMETRY_CURSOR_FAILURE_WINDOW_MS,
} from './gameJoinTelemetry.js';

var _serverFilteringTestHooks = null;

async function fetchRoProServerCursorData(startIndex, placeId) {
  var normalizedStartIndex = parseInt(startIndex, 10);
  if (!Number.isFinite(normalizedStartIndex) || normalizedStartIndex < 0) {
    normalizedStartIndex = 0;
  }
  normalizedStartIndex = Math.floor(normalizedStartIndex / 100) * 100;
  var normalizedPlaceId = parseInt(placeId, 10);
  if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
    return {
      cursor: "",
      bounds: [0, 0],
    };
  }
  var cacheKey = normalizedPlaceId + ":" + normalizedStartIndex;
  var now = Date.now();
  if (
    roproServerCursorCache.hasOwnProperty(cacheKey) &&
    roproServerCursorCache[cacheKey] != null &&
    roproServerCursorCache[cacheKey].expiresAt > now
  ) {
    return roproServerCursorCache[cacheKey].data;
  }
  var cursorData = await executeRoProApiOperation("ropro_get_server_cursor", {
    startIndex: normalizedStartIndex,
    placeId: normalizedPlaceId,
  });
  if (isRoProApiError(cursorData)) {
    return { cursor: "", bounds: [0, 0] };
  }
  var normalizedCursorData = normalizeRoProServerCursorPayload(cursorData);
  roproServerCursorCache[cacheKey] = {
    data: normalizedCursorData,
    expiresAt: now + ROPRO_SERVER_CURSOR_CACHE_TTL_MS,
  };
  return normalizedCursorData;
}

var ROPRO_SERVER_CURSOR_CACHE_TTL_MS = 30000;
var ROPRO_SERVER_FILTER_METADATA_SAMPLE_SIZE = 150;
var ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS = 3;
var ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS = 5;
var ROPRO_SERVER_FILTER_PREFETCH_INTERVAL_MS = 3000;
var ROPRO_SERVER_FILTER_CURSOR_SUCCESS_DELAY_MS = 3000;
var ROPRO_SERVER_FILTER_CURSOR_FAILURE_BACKOFF_MS = 8000;
var ROPRO_SERVER_FILTER_PREFETCH_PAGE_BUDGET = 1;
var ROPRO_SERVER_FILTER_REFRESH_PAGE_BUDGET = 1;
var ROPRO_SERVER_FILTER_INTERACTIVE_PAGE_BUDGET = 5;
var ROPRO_SERVER_FILTER_LOCAL_CACHE_TTL_MS = 15 * 60 * 1000;
var ROPRO_SERVER_FILTER_SAMPLE_LIMIT = 800;
var ROPRO_SERVER_FILTER_LOCAL_CACHE_KEY = "roproServerFilterCursorSamples";
var ROPRO_SERVER_SAMPLE_CACHE_TTL_MS = 15000;
var ROPRO_ROBLOX_SERVER_PAGE_CACHE_TTL_MS = 5000;
var ROPRO_ROBLOX_SERVER_PAGE_MAX_RETRIES = 3;
var ROPRO_ROBLOX_SERVER_PAGE_BACKOFF_BASE_MS = 4000;
var ROPRO_ROBLOX_SERVER_PAGE_BACKOFF_MAX_MS = 30000;
var roproServerCursorCache = {};
var roproServerSampleCache = {};
var roproRobloxServerPageCache = {};
var roproRobloxServerPageInflight = {};
var roproRobloxServerPageBackoff = {};
var roproServerFilterCursorSamples = {};
var roproServerFilterStaleGameIds = {};
var roproServerFilterCursorSamplesHydrated = false;
var roproServerFilterCursorSamplesHydrationPromise = null;
var roproServerFilterCursorSampleInflight = {};
var roproServerFilterPrimeInflight = {};
var roproServerFilterLastRefreshPrimeAt = {};

function normalizeRoProServerCursorPayload(cursorData) {
  var normalizedData = {
    cursor: "",
    bounds: [0, 0],
  };
  if (cursorData == null || typeof cursorData !== "object") {
    return normalizedData;
  }
  if (typeof cursorData.cursor === "string") {
    normalizedData.cursor = cursorData.cursor;
  }
  if (Array.isArray(cursorData.bounds) && cursorData.bounds.length >= 2) {
    var minBound = parseInt(cursorData.bounds[0], 10);
    var maxBound = parseInt(cursorData.bounds[1], 10);
    if (!Number.isFinite(minBound) || minBound < 0) {
      minBound = 0;
    }
    if (!Number.isFinite(maxBound) || maxBound < 0) {
      maxBound = 0;
    }
    minBound = Math.floor(minBound / 100) * 100;
    maxBound = Math.floor(maxBound / 100) * 100;
    if (maxBound < minBound) {
      maxBound = minBound;
    }
    normalizedData.bounds = [minBound, maxBound];
  }
  return normalizedData;
}

function getServerPlayingValue(server) {
  if (server == null || typeof server !== "object") {
    return -1;
  }
  var playing = parseInt(server.playing, 10);
  if (Number.isFinite(playing) && playing >= 0) {
    return playing;
  }
  if (Array.isArray(server.playerTokens)) {
    return server.playerTokens.length;
  }
  return -1;
}

function getRoProServerCursorTargetForMinServers(minServers) {
  var normalizedMinServers = parseInt(minServers, 10);
  if (!Number.isFinite(normalizedMinServers) || normalizedMinServers <= 0) {
    return ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS;
  }
  var requestedCursorCount = Math.ceil(normalizedMinServers / 100);
  if (!Number.isFinite(requestedCursorCount) || requestedCursorCount <= 0) {
    requestedCursorCount = ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS;
  }
  return Math.max(
    ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS,
    Math.min(ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS, requestedCursorCount)
  );
}

function recordRoProRobloxServerPageBackoff(cacheKey, now) {
  var previousBackoff = roproRobloxServerPageBackoff[cacheKey];
  var failureCount = 1;
  if (
    previousBackoff != null &&
    typeof previousBackoff === "object" &&
    Number.isFinite(parseInt(previousBackoff.failureCount, 10))
  ) {
    failureCount = Math.min(6, parseInt(previousBackoff.failureCount, 10) + 1);
  }
  var delay = Math.min(
    ROPRO_ROBLOX_SERVER_PAGE_BACKOFF_MAX_MS,
    ROPRO_ROBLOX_SERVER_PAGE_BACKOFF_BASE_MS * Math.pow(2, failureCount - 1)
  );
  roproRobloxServerPageBackoff[cacheKey] = {
    failureCount: failureCount,
    until: now + delay,
  };
}

async function fetchRobloxPublicServersPage(gameID, cursor, options = {}) {
  var normalizedGameId = parseInt(gameID, 10);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return {};
  }
  var normalizedCursor = typeof cursor === "string" ? cursor : "";
  var excludeFullGames = options != null && options.excludeFullGames === true;
  var sortOrder =
    options != null && typeof options.sortOrder === "string"
      ? String(options.sortOrder).trim()
      : "Asc";
  if (sortOrder !== "Asc" && sortOrder !== "Desc") {
    sortOrder = "Asc";
  }
  var cacheScope = excludeFullGames ? "exclude" : "all";
  var cacheKey =
    normalizedGameId +
    ":" +
    normalizedCursor +
    ":" +
    cacheScope +
    ":" +
    sortOrder;
  var now = Date.now();
  if (
    roproRobloxServerPageCache.hasOwnProperty(cacheKey) &&
    roproRobloxServerPageCache[cacheKey] != null &&
    roproRobloxServerPageCache[cacheKey].expiresAt > now
  ) {
    return roproRobloxServerPageCache[cacheKey].data;
  }
  if (
    roproRobloxServerPageBackoff.hasOwnProperty(cacheKey) &&
    roproRobloxServerPageBackoff[cacheKey] != null &&
    roproRobloxServerPageBackoff[cacheKey].until > now
  ) {
    return {};
  }
  if (roproRobloxServerPageInflight.hasOwnProperty(cacheKey)) {
    return roproRobloxServerPageInflight[cacheKey];
  }

  var requestPromise = (async function () {
    var url =
      "https://games.roblox.com/v1/games/" +
      normalizedGameId +
      "/servers/Public?cursor=" +
      encodeURIComponent(normalizedCursor) +
      "&sortOrder=" +
      encodeURIComponent(sortOrder) +
      "&limit=100" +
      (excludeFullGames ? "&excludeFullGames=true" : "");
    for (var attempt = 0; attempt < ROPRO_ROBLOX_SERVER_PAGE_MAX_RETRIES; attempt++) {
      try {
        var response = await fetch(url);
        if (
          response.status === 429 ||
          response.status === 500 ||
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504
        ) {
          if (attempt + 1 < ROPRO_ROBLOX_SERVER_PAGE_MAX_RETRIES) {
            await roproSleep(250 * (attempt + 1));
            continue;
          }
          recordRoProRobloxServerPageBackoff(cacheKey, Date.now());
          return {};
        }
        if (!response.ok) {
          recordRoProRobloxServerPageBackoff(cacheKey, Date.now());
          return {};
        }
        var data = await response.json();
        if (data == null || typeof data !== "object") {
          recordRoProRobloxServerPageBackoff(cacheKey, Date.now());
          return {};
        }
        roproRobloxServerPageCache[cacheKey] = {
          data: data,
          expiresAt: Date.now() + ROPRO_ROBLOX_SERVER_PAGE_CACHE_TTL_MS,
        };
        delete roproRobloxServerPageBackoff[cacheKey];
        return data;
      } catch (e) {
        if (typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({
            code: "ERR-EX-5116",
            operation: "fetch_roblox_server_page",
            message: e && e.message ? e.message : String(e),
            impact: "retry_continue",
          });
        }
        if (attempt + 1 < ROPRO_ROBLOX_SERVER_PAGE_MAX_RETRIES) {
          await roproSleep(250 * (attempt + 1));
          continue;
        }
      }
    }
    recordRoProRobloxServerPageBackoff(cacheKey, Date.now());
    return {};
  })();

  roproRobloxServerPageInflight[cacheKey] = requestPromise;
  try {
    return await requestPromise;
  } finally {
    delete roproRobloxServerPageInflight[cacheKey];
  }
}

function normalizeRoProServerSampleRow(serverRow) {
  if (serverRow == null || typeof serverRow !== "object") {
    return null;
  }
  var rawId = null;
  if (serverRow.id != null && (typeof serverRow.id === "string" || typeof serverRow.id === "number")) {
    rawId = serverRow.id;
  } else if (
    serverRow.server != null &&
    (typeof serverRow.server === "string" || typeof serverRow.server === "number")
  ) {
    rawId = serverRow.server;
  } else if (
    serverRow.serverId != null &&
    (typeof serverRow.serverId === "string" || typeof serverRow.serverId === "number")
  ) {
    rawId = serverRow.serverId;
  } else if (
    serverRow.jobId != null &&
    (typeof serverRow.jobId === "string" || typeof serverRow.jobId === "number")
  ) {
    rawId = serverRow.jobId;
  }
  rawId = rawId == null ? null : String(rawId);
  if (typeof rawId !== "string") {
    return null;
  }
  var serverId = rawId.replace(/[^0-9a-z-]/gi, "");
  if (serverId.length === 0) {
    return null;
  }
  var maxPlayers = parseInt(serverRow.maxPlayers, 10);
  if (!Number.isFinite(maxPlayers) || maxPlayers <= 0) {
    return null;
  }
  var playing = getServerPlayingValue(serverRow);
  if (!Number.isFinite(playing) || playing < 0) {
    return null;
  }
  if (playing > maxPlayers) {
    playing = maxPlayers;
  }
  var normalized = {
    id: serverId,
    maxPlayers: maxPlayers,
    playing: playing,
    playerTokens: [],
  };
  if (Array.isArray(serverRow.playerTokens)) {
    for (var tokenIndex = 0; tokenIndex < serverRow.playerTokens.length; tokenIndex++) {
      if (typeof serverRow.playerTokens[tokenIndex] === "string") {
        normalized.playerTokens.push(serverRow.playerTokens[tokenIndex]);
      }
      if (normalized.playerTokens.length >= 5) {
        break;
      }
    }
  }
  return normalized;
}

function buildRoProServerFilterSampleState() {
  return {
    cursorCount: 0,
    nextCursor: "",
    exhausted: false,
    needsCursorRewarm: false,
    updatedAt: Date.now(),
    lastSuccessfulCursorPullAt: 0,
    lastCursorPullAt: 0,
    nextAllowedPullAt: 0,
    servers: [],
    cursorPages: [],
    requestedCursors: {},
  };
}

function normalizeRoProServerFilterSampleState(rawState) {
  var state = buildRoProServerFilterSampleState();
  if (rawState == null || typeof rawState !== "object") {
    return state;
  }
  var cursorCount = parseInt(rawState.cursorCount, 10);
  if (Number.isFinite(cursorCount) && cursorCount >= 0) {
    state.cursorCount = Math.min(
      cursorCount,
      ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS
    );
  }
  if (typeof rawState.nextCursor === "string") {
    state.nextCursor = rawState.nextCursor;
  }
  state.exhausted = rawState.exhausted === true;
  var updatedAt = parseInt(rawState.updatedAt, 10);
  if (Number.isFinite(updatedAt) && updatedAt > 0) {
    state.updatedAt = updatedAt;
  }
  var lastSuccessfulCursorPullAt = parseInt(rawState.lastSuccessfulCursorPullAt, 10);
  if (
    Number.isFinite(lastSuccessfulCursorPullAt) &&
    lastSuccessfulCursorPullAt > 0
  ) {
    state.lastSuccessfulCursorPullAt = lastSuccessfulCursorPullAt;
  }
  var lastCursorPullAt = parseInt(rawState.lastCursorPullAt, 10);
  if (Number.isFinite(lastCursorPullAt) && lastCursorPullAt > 0) {
    state.lastCursorPullAt = lastCursorPullAt;
  }
  var nextAllowedPullAt = parseInt(rawState.nextAllowedPullAt, 10);
  if (Number.isFinite(nextAllowedPullAt) && nextAllowedPullAt > 0) {
    state.nextAllowedPullAt = nextAllowedPullAt;
  }
  if (Array.isArray(rawState.servers)) {
    var dedupe = {};
    for (var i = 0; i < rawState.servers.length; i++) {
      var normalized = normalizeRoProServerSampleRow(rawState.servers[i]);
      if (normalized == null || dedupe.hasOwnProperty(normalized.id)) {
        continue;
      }
      dedupe[normalized.id] = true;
      state.servers.push(normalized);
      if (state.servers.length >= ROPRO_SERVER_FILTER_SAMPLE_LIMIT) {
        break;
      }
    }
  }
  if (Array.isArray(rawState.cursorPages)) {
    for (var pageIndex = 0; pageIndex < rawState.cursorPages.length; pageIndex++) {
      var cursorPage = rawState.cursorPages[pageIndex];
      if (cursorPage == null || typeof cursorPage !== "object") {
        continue;
      }
      var cursorKey = typeof cursorPage.cursor === "string" ? cursorPage.cursor : "";
      var nextCursor = typeof cursorPage.nextCursor === "string" ? cursorPage.nextCursor : "";
      var pulledAt = parseInt(cursorPage.pulledAt, 10);
      if (!Number.isFinite(pulledAt) || pulledAt < 0) {
        pulledAt = 0;
      }
      var normalizedPage = {
        cursor: cursorKey,
        nextCursor: nextCursor,
        pulledAt: pulledAt,
        servers: [],
      };
      var pageDedupe = {};
      if (Array.isArray(cursorPage.servers)) {
        for (var serverIndex = 0; serverIndex < cursorPage.servers.length; serverIndex++) {
          var normalizedServer = normalizeRoProServerSampleRow(cursorPage.servers[serverIndex]);
          if (
            normalizedServer == null ||
            pageDedupe.hasOwnProperty(normalizedServer.id)
          ) {
            continue;
          }
          pageDedupe[normalizedServer.id] = true;
          normalizedPage.servers.push(normalizedServer);
        }
      }
      state.cursorPages.push(normalizedPage);
      if (state.cursorPages.length >= ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS) {
        break;
      }
    }
  }
  return state;
}

function isRoProServerFilterSampleStateExpired(state, now) {
  var normalizedNow = Number.isFinite(parseInt(now, 10)) ? parseInt(now, 10) : Date.now();
  if (state == null || typeof state !== "object") {
    return true;
  }
  var updatedAt = parseInt(state.updatedAt, 10);
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) {
    return true;
  }
  return normalizedNow - updatedAt > ROPRO_SERVER_FILTER_LOCAL_CACHE_TTL_MS;
}

async function hydrateRoProServerFilterCursorSamples() {
  if (roproServerFilterCursorSamplesHydrated) {
    return;
  }
  if (roproServerFilterCursorSamplesHydrationPromise != null) {
    await roproServerFilterCursorSamplesHydrationPromise;
    return;
  }
  roproServerFilterCursorSamplesHydrationPromise = (async function () {
    var storedSamples = await getLocalStorage(ROPRO_SERVER_FILTER_LOCAL_CACHE_KEY);
    var now = Date.now();
    roproServerFilterCursorSamples = {};
    roproServerFilterStaleGameIds = {};
    if (storedSamples != null && typeof storedSamples === "object") {
      var keys = Object.keys(storedSamples);
      for (var i = 0; i < keys.length; i++) {
        var gameId = parseInt(keys[i], 10);
        if (!Number.isFinite(gameId) || gameId <= 0) {
          continue;
        }
        var normalizedState = normalizeRoProServerFilterSampleState(
          storedSamples[keys[i]]
        );
        if (isRoProServerFilterSampleStateExpired(normalizedState, now)) {
          roproServerFilterStaleGameIds[gameId] = true;
          continue;
        }
        roproServerFilterCursorSamples[gameId] = normalizedState;
      }
    }
    roproServerFilterCursorSamplesHydrated = true;
  })();
  try {
    await roproServerFilterCursorSamplesHydrationPromise;
  } finally {
    roproServerFilterCursorSamplesHydrationPromise = null;
  }
}

async function persistRoProServerFilterCursorSamples() {
  var now = Date.now();
  var serialized = {};
  var keys = Object.keys(roproServerFilterCursorSamples);
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var state = roproServerFilterCursorSamples[key];
    if (state == null || typeof state !== "object") {
      continue;
    }
    if (isRoProServerFilterSampleStateExpired(state, now)) {
      delete roproServerFilterCursorSamples[key];
      continue;
    }
    serialized[key] = {
      cursorCount: state.cursorCount,
      nextCursor: state.nextCursor,
      exhausted: state.exhausted === true,
      updatedAt: state.updatedAt,
      lastSuccessfulCursorPullAt: Number.isFinite(state.lastSuccessfulCursorPullAt)
        ? state.lastSuccessfulCursorPullAt
        : 0,
      lastCursorPullAt: Number.isFinite(state.lastCursorPullAt)
        ? state.lastCursorPullAt
        : 0,
      nextAllowedPullAt: Number.isFinite(state.nextAllowedPullAt)
        ? state.nextAllowedPullAt
        : 0,
      servers: Array.isArray(state.servers)
        ? state.servers.slice(0, ROPRO_SERVER_FILTER_SAMPLE_LIMIT)
        : [],
      cursorPages: Array.isArray(state.cursorPages)
        ? state.cursorPages
            .slice(-ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS)
            .map(function (cursorPage) {
              if (cursorPage == null || typeof cursorPage !== "object") {
                return null;
              }
              return {
                cursor: typeof cursorPage.cursor === "string" ? cursorPage.cursor : "",
                nextCursor:
                  typeof cursorPage.nextCursor === "string" ? cursorPage.nextCursor : "",
                pulledAt: Number.isFinite(parseInt(cursorPage.pulledAt, 10))
                  ? parseInt(cursorPage.pulledAt, 10)
                  : 0,
                servers: Array.isArray(cursorPage.servers)
                  ? cursorPage.servers.slice(0, 100)
                  : [],
              };
            })
            .filter(function (cursorPage) {
              return cursorPage != null;
            })
        : [],
    };
  }
  await setLocalStorage(ROPRO_SERVER_FILTER_LOCAL_CACHE_KEY, serialized);
}

async function getRoProServerFilterSampleState(gameID) {
  var normalizedGameId = parseInt(gameID, 10);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return null;
  }
  await hydrateRoProServerFilterCursorSamples();
  var state = roproServerFilterCursorSamples[normalizedGameId];
  if (state == null || typeof state !== "object") {
    state = buildRoProServerFilterSampleState();
    if (roproServerFilterStaleGameIds[normalizedGameId] === true) {
      state.needsCursorRewarm = true;
      delete roproServerFilterStaleGameIds[normalizedGameId];
    }
    roproServerFilterCursorSamples[normalizedGameId] = state;
    return state;
  }
  if (isRoProServerFilterSampleStateExpired(state)) {
    state = buildRoProServerFilterSampleState();
    state.needsCursorRewarm = true;
    roproServerFilterCursorSamples[normalizedGameId] = state;
    return state;
  }
  if (state.requestedCursors == null || typeof state.requestedCursors !== "object") {
    state.requestedCursors = {};
  }
  if (!Number.isFinite(parseInt(state.nextAllowedPullAt, 10))) {
    state.nextAllowedPullAt = 0;
  }
  if (Array.isArray(state.cursorPages)) {
    for (var pageIndex = 0; pageIndex < state.cursorPages.length; pageIndex++) {
      var cursorPage = state.cursorPages[pageIndex];
      if (cursorPage == null || typeof cursorPage !== "object") {
        continue;
      }
      var cursorKey = typeof cursorPage.cursor === "string" ? cursorPage.cursor : null;
      if (cursorKey == null) {
        continue;
      }
      state.requestedCursors[cursorKey] = true;
    }
  } else {
    state.cursorPages = [];
  }
  return state;
}

function mergeRoProServerSampleRowsIntoState(state, serverRows) {
  if (!Array.isArray(serverRows) || state == null || typeof state !== "object") {
    return;
  }
  var indexById = {};
  for (var i = 0; i < state.servers.length; i++) {
    if (
      state.servers[i] != null &&
      typeof state.servers[i] === "object" &&
      typeof state.servers[i].id === "string"
    ) {
      indexById[state.servers[i].id] = i;
    }
  }
  for (var rowIndex = 0; rowIndex < serverRows.length; rowIndex++) {
    var normalized = normalizeRoProServerSampleRow(serverRows[rowIndex]);
    if (normalized == null) {
      continue;
    }
    if (indexById.hasOwnProperty(normalized.id)) {
      state.servers[indexById[normalized.id]] = normalized;
    } else {
      indexById[normalized.id] = state.servers.length;
      state.servers.push(normalized);
    }
  }
  if (state.servers.length > ROPRO_SERVER_FILTER_SAMPLE_LIMIT) {
    state.servers = state.servers.slice(
      state.servers.length - ROPRO_SERVER_FILTER_SAMPLE_LIMIT
    );
  }
}

function cacheRoProCursorPageSampleInState(state, cursor, nextCursor, serverRows) {
  if (state == null || typeof state !== "object") {
    return;
  }
  if (!Array.isArray(state.cursorPages)) {
    state.cursorPages = [];
  }
  var normalizedCursor = typeof cursor === "string" ? cursor : "";
  var normalizedNextCursor = typeof nextCursor === "string" ? nextCursor : "";
  var normalizedPage = {
    cursor: normalizedCursor,
    nextCursor: normalizedNextCursor,
    pulledAt: Date.now(),
    servers: [],
  };
  var dedupe = {};
  if (Array.isArray(serverRows)) {
    for (var i = 0; i < serverRows.length; i++) {
      var normalizedServer = normalizeRoProServerSampleRow(serverRows[i]);
      if (
        normalizedServer == null ||
        dedupe.hasOwnProperty(normalizedServer.id)
      ) {
        continue;
      }
      dedupe[normalizedServer.id] = true;
      normalizedPage.servers.push(normalizedServer);
    }
  }
  var replaced = false;
  for (var pageIndex = 0; pageIndex < state.cursorPages.length; pageIndex++) {
    if (
      state.cursorPages[pageIndex] != null &&
      typeof state.cursorPages[pageIndex] === "object" &&
      state.cursorPages[pageIndex].cursor === normalizedCursor
    ) {
      state.cursorPages[pageIndex] = normalizedPage;
      replaced = true;
      break;
    }
  }
  if (!replaced) {
    state.cursorPages.push(normalizedPage);
  }
  if (state.cursorPages.length > ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS) {
    state.cursorPages = state.cursorPages.slice(
      state.cursorPages.length - ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS
    );
  }
}

async function pullRoProServerCursorPage(gameID, state, options) {
  if (state == null || typeof state !== "object") {
    return { attempted: false, pullSucceeded: false };
  }
  var interactive = options != null && options.interactive === true;
  if (
    !interactive &&
    Number.isFinite(parseInt(state.nextAllowedPullAt, 10)) &&
    state.nextAllowedPullAt > Date.now() &&
    state.cursorCount > 0
  ) {
    return { attempted: false, pullSucceeded: false, rateLimited: true };
  }
  if (state.cursorCount >= ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS) {
    state.exhausted = true;
    return { attempted: false, pullSucceeded: false };
  }
  var cursor = typeof state.nextCursor === "string" ? state.nextCursor : "";
  if (state.requestedCursors.hasOwnProperty(cursor)) {
    state.exhausted = true;
    return { attempted: false, pullSucceeded: false };
  }
  var normalizedLastCursorPullAt = Number.isFinite(parseInt(state.lastCursorPullAt, 10))
    ? state.lastCursorPullAt
    : 0;
  var cursorPullDelayMs = interactive ? 0 : (state.cursorCount > 0 ? ROPRO_SERVER_FILTER_CURSOR_SUCCESS_DELAY_MS : 0);
  var nextPullAt = normalizedLastCursorPullAt + cursorPullDelayMs;
  if (!interactive && Number.isFinite(parseInt(state.nextAllowedPullAt, 10)) && state.nextAllowedPullAt > nextPullAt) {
    nextPullAt = state.nextAllowedPullAt;
  }
  if (nextPullAt > Date.now()) {
    var waitDuration = nextPullAt - Date.now();
    if (waitDuration > 0) {
      await roproSleep(waitDuration);
    }
  }
  state.lastCursorPullAt = Date.now();
  var page = await fetchRobloxPublicServersPage(gameID, cursor, {
    excludeFullGames: false,
  });
  var pullSucceeded =
    page != null &&
    typeof page === "object" &&
    Array.isArray(page.data);
  if (!pullSucceeded) {
    state.nextAllowedPullAt = Date.now() + ROPRO_SERVER_FILTER_CURSOR_FAILURE_BACKOFF_MS;
    if (cursor.length > 0) {
      state.nextCursor = "";
      state.requestedCursors = {};
      state.exhausted = false;
    }
    if (Array.isArray(state.cursorPages)) {
      state.cursorCount = Math.min(
        ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS,
        state.cursorPages.length
      );
    }
    return {
      attempted: true,
      pullSucceeded: false,
      cursor: cursor,
      page: null,
    };
  }
  state.requestedCursors[cursor] = true;
  state.nextAllowedPullAt = 0;
  state.lastSuccessfulCursorPullAt = Date.now();
  cacheRoProCursorPageSampleInState(state, cursor, page.nextPageCursor, page.data);
  if (Array.isArray(state.cursorPages)) {
    state.cursorCount = Math.min(
      ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS,
      state.cursorPages.length
    );
  }
  if (Array.isArray(page.data) && page.data.length > 0) {
    mergeRoProServerSampleRowsIntoState(state, page.data);
  }
  if (
    typeof page.nextPageCursor !== "string" ||
    page.nextPageCursor.length === 0
  ) {
    state.nextCursor = "";
    state.exhausted = true;
  } else {
    state.nextCursor = page.nextPageCursor;
    state.exhausted = false;
  }
  return {
    attempted: true,
    pullSucceeded: true,
    cursor: cursor,
    page: page,
  };
}

async function ensureRoProServerCursorSample(gameID, minCursorRequests, options = {}) {
  var normalizedGameId = parseInt(gameID, 10);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return buildRoProServerFilterSampleState();
  }
  var normalizedMinCursorRequests = parseInt(minCursorRequests, 10);
  if (!Number.isFinite(normalizedMinCursorRequests) || normalizedMinCursorRequests < 0) {
    normalizedMinCursorRequests = 0;
  }
  normalizedMinCursorRequests = Math.min(
    normalizedMinCursorRequests,
    ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS
  );
  var pageBudget = parseInt(options.pageBudget, 10);
  if (!Number.isFinite(pageBudget) || pageBudget <= 0) {
    pageBudget = ROPRO_SERVER_FILTER_PREFETCH_PAGE_BUDGET;
  }
  var state = await getRoProServerFilterSampleState(normalizedGameId);
  if (state.cursorCount >= normalizedMinCursorRequests) {
    return state;
  }
  if (
    state.exhausted === true ||
    state.cursorCount >= ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS
  ) {
    return state;
  }
  if (roproServerFilterCursorSampleInflight.hasOwnProperty(normalizedGameId)) {
    await roproServerFilterCursorSampleInflight[normalizedGameId];
    return await getRoProServerFilterSampleState(normalizedGameId);
  }
  roproServerFilterCursorSampleInflight[normalizedGameId] = (async function () {
    var fetchedPages = 0;
    while (
      state.cursorCount < normalizedMinCursorRequests &&
      fetchedPages < pageBudget
    ) {
      var pullResult = await pullRoProServerCursorPage(normalizedGameId, state, {
        interactive: options.interactive === true,
      });
      if (pullResult.attempted !== true) {
        break;
      }
      fetchedPages += 1;
      if (pullResult.pullSucceeded !== true) {
        break;
      }
    }
    state.updatedAt = Date.now();
    roproServerSampleCache = {};
    await persistRoProServerFilterCursorSamples();
    return state;
  })();
  try {
    await roproServerFilterCursorSampleInflight[normalizedGameId];
  } finally {
    delete roproServerFilterCursorSampleInflight[normalizedGameId];
  }
  return await getRoProServerFilterSampleState(normalizedGameId);
}

function buildRoProServerFilterPrimeStatus(state) {
  var normalizedState =
    state != null && typeof state === "object"
      ? state
      : buildRoProServerFilterSampleState();
  return {
    ready: normalizedState.cursorCount >= ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS,
    cursorCount: normalizedState.cursorCount,
    maxCursorRequests: ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS,
    exhausted: normalizedState.exhausted === true,
    serverCount: Array.isArray(normalizedState.servers)
      ? normalizedState.servers.length
      : 0,
    refreshIntervalMs: ROPRO_SERVER_FILTER_PREFETCH_INTERVAL_MS,
  };
}

export async function primeRoProServerFilterSample(gameID, refresh) {
  var normalizedGameId = parseInt(gameID, 10);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return buildRoProServerFilterPrimeStatus(null);
  }
  var isRefreshRequest = refresh === true;
  var inflightKey = normalizedGameId;
  if (roproServerFilterPrimeInflight.hasOwnProperty(inflightKey)) {
    return await roproServerFilterPrimeInflight[inflightKey];
  }
  roproServerFilterPrimeInflight[inflightKey] = (async function () {
    var state = await ensureRoProServerCursorSample(
      normalizedGameId,
      ROPRO_SERVER_FILTER_MIN_CURSOR_REQUESTS,
      { pageBudget: ROPRO_SERVER_FILTER_PREFETCH_PAGE_BUDGET }
    );
    var shouldRewarmToMax = state.needsCursorRewarm === true;
    if (isRefreshRequest || shouldRewarmToMax) {
      var now = Date.now();
      var lastRefreshPrimeAt = parseInt(
        roproServerFilterLastRefreshPrimeAt[normalizedGameId],
        10
      );
      if (
        Number.isFinite(lastRefreshPrimeAt) &&
        now - lastRefreshPrimeAt < ROPRO_SERVER_FILTER_PREFETCH_INTERVAL_MS
      ) {
        return buildRoProServerFilterPrimeStatus(state);
      }
      roproServerFilterLastRefreshPrimeAt[normalizedGameId] = now;
      var refreshTarget = state.cursorCount + 1;
      if (
        state.exhausted === true ||
        state.cursorCount >= ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS
      ) {
        state.needsCursorRewarm = false;
        return buildRoProServerFilterPrimeStatus(state);
      }
      if (shouldRewarmToMax) {
        refreshTarget = ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS;
      }
      refreshTarget = Math.min(
        ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS,
        refreshTarget
      );
      state = await ensureRoProServerCursorSample(
        normalizedGameId,
        refreshTarget,
        {
          pageBudget: ROPRO_SERVER_FILTER_REFRESH_PAGE_BUDGET,
        }
      );
      if (
        state.needsCursorRewarm === true &&
        (state.exhausted === true ||
          state.cursorCount >= ROPRO_SERVER_FILTER_MAX_CURSOR_REQUESTS)
      ) {
        state.needsCursorRewarm = false;
      }
    }
    return buildRoProServerFilterPrimeStatus(state);
  })();
  try {
    return await roproServerFilterPrimeInflight[inflightKey];
  } finally {
    delete roproServerFilterPrimeInflight[inflightKey];
  }
}

async function getRoProSampledServers(gameID, minServers = 150, options = {}) {
  var normalizedGameId = parseInt(gameID, 10);
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return [];
  }
  var normalizedMinServers = parseInt(minServers, 10);
  if (!Number.isFinite(normalizedMinServers) || normalizedMinServers <= 0) {
    normalizedMinServers = 150;
  }
  var cursorTarget = getRoProServerCursorTargetForMinServers(normalizedMinServers);
  var normalizedPageBudget = parseInt(options.pageBudget, 10);
  if (!Number.isFinite(normalizedPageBudget) || normalizedPageBudget <= 0) {
    normalizedPageBudget =
      normalizedMinServers >= 500
        ? ROPRO_SERVER_FILTER_INTERACTIVE_PAGE_BUDGET
        : ROPRO_SERVER_FILTER_PREFETCH_PAGE_BUDGET;
  }
  var state = await ensureRoProServerCursorSample(
    normalizedGameId,
    cursorTarget,
    { pageBudget: normalizedPageBudget }
  );
  var servers = Array.isArray(state.servers) ? state.servers.slice() : [];
  shuffleArray(servers);
  return servers;
}

export async function maxPlayerCount(gameID, count) {
  var normalizedCount = parseInt(count, 10);
  if (!Number.isFinite(normalizedCount) || normalizedCount < 0) {
    return [];
  }
  var sampledServers = await getRoProSampledServers(
    gameID,
    ROPRO_SERVER_FILTER_METADATA_SAMPLE_SIZE
  );
  var filteredServers = [];
  for (var i = 0; i < sampledServers.length; i++) {
    var playing = getServerPlayingValue(sampledServers[i]);
    if (playing >= 0 && playing <= normalizedCount) {
      filteredServers.push(sampledServers[i]);
    }
  }
  filteredServers.sort(function (a, b) {
    return getServerPlayingValue(b) - getServerPlayingValue(a);
  });
  return filteredServers;
}

export async function serverFilterNotFull(gameID) {
  return serverFilterRandomShuffle(gameID, ROPRO_SERVER_FILTER_METADATA_SAMPLE_SIZE);
}

function shuffleArray(array) {
  for (var i = array.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
}

export async function serverFilterReverseOrder(gameID) {
  var sampledServers = await getRoProSampledServers(
    gameID,
    ROPRO_SERVER_FILTER_METADATA_SAMPLE_SIZE
  );
  sampledServers.sort(function (a, b) {
    return getServerPlayingValue(a) - getServerPlayingValue(b);
  });
  return sampledServers;
}

export async function serverFilterRandomShuffle(gameID, minServers = 150, forceRefresh = false) {
  var normalizedGameId = parseInt(gameID, 10);
  var normalizedMinServers = parseInt(minServers, 10);
  if (!Number.isFinite(normalizedMinServers) || normalizedMinServers <= 0) {
    normalizedMinServers = 150;
  }
  if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
    return [];
  }
  var cacheKey = normalizedGameId + ":" + normalizedMinServers;
  var now = Date.now();
  if (forceRefresh === true && roproServerSampleCache.hasOwnProperty(cacheKey)) {
    delete roproServerSampleCache[cacheKey];
  }
  if (
    forceRefresh !== true &&
    roproServerSampleCache.hasOwnProperty(cacheKey) &&
    roproServerSampleCache[cacheKey] != null &&
    roproServerSampleCache[cacheKey].expiresAt > now
  ) {
    return roproServerSampleCache[cacheKey].data.slice();
  }
  var sampledServers = await getRoProSampledServers(normalizedGameId, normalizedMinServers, {
    pageBudget:
      normalizedMinServers >= 500
        ? ROPRO_SERVER_FILTER_INTERACTIVE_PAGE_BUDGET
        : ROPRO_SERVER_FILTER_PREFETCH_PAGE_BUDGET,
  });
  if (sampledServers.length > normalizedMinServers) {
    sampledServers = sampledServers.slice(0, normalizedMinServers);
  }
  roproServerSampleCache[cacheKey] = {
    data: sampledServers.slice(),
    expiresAt: Date.now() + ROPRO_SERVER_SAMPLE_CACHE_TTL_MS,
  };
  return sampledServers;
}


export async function getGlobalServerLocations() {
  return await executeRoProApiOperation("ropro_get_global_server_locations", {});
}

export async function getServerLocationsForPlace(placeId) {
  return await executeRoProApiOperation("ropro_get_server_locations_for_place", {
    placeId: placeId,
  });
}

export var ROPRO_VERIFICATION_REQUIRED_ANSWER = "verification_required";

export function roproIsVerificationRefusal(value) {
  if (isRoProVerificationRequiredError(value)) {
    return true;
  }
  return (
    value != null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    value.ok === false &&
    value.error === "ERR-AU-4014"
  );
}

export function roproMapVerificationRefusal(value) {
  return roproIsVerificationRefusal(value)
    ? { ok: false, error: ROPRO_VERIFICATION_REQUIRED_ANSWER }
    : value;
}

export async function fetchDatacenterCandidates(placeId, options) {
  var normalizedOptions = options != null && typeof options === "object" ? options : {};
  var gateUnlocked = false;
  try {
    if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.isGateUnlocked === "function") {
      gateUnlocked = (await _serverFilteringTestHooks.isGateUnlocked("server_premium_filters_visibility")) === true;
    } else {
      gateUnlocked = (await is_gate_unlocked("server_premium_filters_visibility")) === true;
    }
  } catch (e) {
    gateUnlocked = false;
  }
  var fetchCandidatesRaw =
    _serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.fetchCandidatesRaw === "function"
      ? _serverFilteringTestHooks.fetchCandidatesRaw
      : gameJoinTelemetry_fetchCandidatesRaw;
  if (!gateUnlocked) {
    var lockedResponse = await fetchCandidatesRaw(placeId);
    if (lockedResponse && Array.isArray(lockedResponse.candidates)) {
      lockedResponse.candidates = roproApplyServingEntityRefilter(
        lockedResponse.candidates,
        lockedResponse.currentlyServingEntity
      );
      lockedResponse.candidatesReturned = lockedResponse.candidates.length;
    }
    return lockedResponse;
  }
  var telemetryOptions = {};
  if (
    typeof normalizedOptions.preferredLocation === "string" &&
    normalizedOptions.preferredLocation.length > 0
  ) {
    telemetryOptions.preferredLocation = normalizedOptions.preferredLocation.slice(0, 128);
  }
  if (typeof normalizedOptions.sortBy === "string" && normalizedOptions.sortBy.length > 0) {
    telemetryOptions.sortBy = normalizedOptions.sortBy;
  }
  telemetryOptions.limit =
    Number.isFinite(parseInt(normalizedOptions.limit, 10)) && parseInt(normalizedOptions.limit, 10) > 0
      ? parseInt(normalizedOptions.limit, 10)
      : 500;
  var response = await fetchCandidatesRaw(placeId, telemetryOptions);
  if (response && Array.isArray(response.candidates)) {
    response.candidates = roproApplyServingEntityRefilter(
      response.candidates,
      response.currentlyServingEntity
    );
    response.candidatesReturned = response.candidates.length;
  }
  if (response && Array.isArray(response.candidates)) {
    response.servers = response.candidates.map(translateBackendCandidateToRobloxShape);
  }
  return response;
}

function translateBackendCandidateToRobloxShape(candidate) {
  if (candidate == null || typeof candidate !== "object") {
    return candidate;
  }
  var translated = {};
  if (typeof candidate.g === "string" && candidate.g.length > 0) {
    translated.id = candidate.g;
  } else if (typeof candidate.id === "string" && candidate.id.length > 0) {
    translated.id = candidate.id;
  }
  if (candidate.p != null) {
    translated.placeId = candidate.p;
  }
  translated.playing = (candidate.player_count != null) ? candidate.player_count : candidate.playing;
  translated.maxPlayers = (candidate.max_players != null) ? candidate.max_players : candidate.maxPlayers;
  translated.playerTokens = Array.isArray(candidate.player_tokens)
    ? candidate.player_tokens.slice(0, 5)
    : (Array.isArray(candidate.playerTokens) ? candidate.playerTokens.slice(0, 5) : []);
  if (typeof candidate.location === "string" && candidate.location.length > 0) {
    translated.location = candidate.location;
  }
  if (candidate.lat != null) translated.lat = candidate.lat;
  if (candidate.lon != null) translated.lon = candidate.lon;
  if (candidate.place_version != null) translated.place_version = candidate.place_version;
  if (candidate.first_seen != null) translated.first_seen = candidate.first_seen;
  if (candidate.is_voice_chat_enabled != null) {
    translated.is_voice_chat_enabled = candidate.is_voice_chat_enabled;
  }
  return translated;
}

export function serverFiltering__setRandomServerTestHooks(hooks) {
  _serverFilteringTestHooks = hooks != null && typeof hooks === "object" ? hooks : null;
}

export function serverFiltering__testReset() {
  _serverFilteringTestHooks = null;
}

async function roproSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(function () {
      resolve();
    }, ms);
  });
}

function buildRoProRandomServerCandidatePool(serverRows, friendServerLookup) {
  var candidates = [];
  if (!Array.isArray(serverRows)) {
    return candidates;
  }
  var dedupe = {};
  for (var i = 0; i < serverRows.length; i++) {
    if (serverRows[i] == null || typeof serverRows[i] !== "object") {
      continue;
    }
    var normalized = normalizeRoProServerSampleRow(serverRows[i]);
    if (normalized == null) {
      continue;
    }
    if (dedupe.hasOwnProperty(normalized.id)) {
      continue;
    }
    var serverId = normalized.id;
    if (
      friendServerLookup != null &&
      typeof friendServerLookup === "object" &&
      friendServerLookup.hasOwnProperty(serverId)
    ) {
      continue;
    }
    var maxPlayers = normalized.maxPlayers;
    var playing = getServerPlayingValue(normalized);
    if (
      !Number.isFinite(maxPlayers) ||
      maxPlayers <= 0 ||
      playing < 0 ||
      playing >= maxPlayers ||
      dedupe.hasOwnProperty(serverId)
    ) {
      continue;
    }
    dedupe[serverId] = true;
    candidates.push(normalized);
  }
  return candidates;
}

function roproApplyServingEntityRefilter(candidates, currentlyServingEntity) {
  if (!Array.isArray(candidates)) return candidates;
  if (currentlyServingEntity == null || typeof currentlyServingEntity !== "object") {
    return candidates;
  }
  var servingLocation = currentlyServingEntity.location;
  if (typeof servingLocation !== "string" || servingLocation.length === 0) {
    return candidates;
  }
  return candidates.filter(function (s) {
    return s != null && s.location === servingLocation;
  });
}

function roproDispatchedLocation(dispatchedCandidate) {
  return dispatchedCandidate != null && typeof dispatchedCandidate === "object" &&
    typeof dispatchedCandidate.location === "string" && dispatchedCandidate.location.length > 0
    ? dispatchedCandidate.location
    : null;
}

function roproComputeRegionHit(hasPreference, preferredLocation, dispatchedCandidate, usedCursorFallback) {
  if (usedCursorFallback === true) {
    return "cursor_page_fallback";
  }
  if (!hasPreference) {
    return "no_region";
  }
  var dispatchedLocation = roproDispatchedLocation(dispatchedCandidate);
  if (typeof preferredLocation === "string" && preferredLocation.length > 0 && dispatchedLocation !== null) {
    var normalizedDispatched = dispatchedLocation.trim().toLowerCase();
    var normalizedPreferred = preferredLocation.trim().toLowerCase();
    return normalizedDispatched === normalizedPreferred ? "preferred_match" : "distance_fallback";
  }
  return "no_region";
}

async function runCursorMapConsume(placeId) {
  var getBounds = (_serverFilteringTestHooks && typeof _serverFilteringTestHooks.fetchServerCursorData === "function")
    ? _serverFilteringTestHooks.fetchServerCursorData : fetchRoProServerCursorData;
  var fetchPage = (_serverFilteringTestHooks && typeof _serverFilteringTestHooks.fetchServerPage === "function")
    ? _serverFilteringTestHooks.fetchServerPage : gameJoinTelemetry_fetchServerPage;
  var attempt = gameJoinTelemetry_nextCursorWindowGeneration(placeId);
  var markCursorWindow = (_serverFilteringTestHooks && typeof _serverFilteringTestHooks.markCursorWindow === "function")
    ? _serverFilteringTestHooks.markCursorWindow
    : function (id, ms) { return gameJoinTelemetry_markCursorWindowIfCurrent(id, attempt, ms); };

  var boundsData = await getBounds(0, placeId);
  var min = boundsData.bounds[0], max = boundsData.bounds[1];
  if (!(max > 0) || max < min) return { ok: false, mapAbsent: true };

  var lo = min + 100, hi = max - 100;
  if (hi < lo) { lo = min; hi = max; }
  var span = Math.floor((hi - lo) / 100);
  var target = lo + (span > 0 ? Math.floor(Math.random() * (span + 1)) * 100 : 0);

  var cursorData = await getBounds(target, placeId);
  var cursor = cursorData.cursor;
  if (typeof cursor !== "string" || cursor.length === 0) return { ok: false, mapAbsent: true };
  var served = gameJoinTelemetry_decodeCursorToken(cursor);

  var suffix = GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC + "&cursor=" + encodeURIComponent(cursor);
  var page = await fetchPage(placeId, suffix);
  var rows = (page != null && Array.isArray(page.servers)) ? page.servers : null;
  await markCursorWindow(placeId,
    (rows != null && rows.length > 0) ? null : GAME_JOIN_TELEMETRY_CURSOR_FAILURE_WINDOW_MS);

  if (rows != null && rows.length > 0) {
    var cursorTokens = [];
    if (served != null && served.startIndex > 0 && served.cursorKey.length > 0) {
      cursorTokens.push({ start_index: served.startIndex, cursor_key: served.cursorKey });
    }
    if (typeof page.nextPageCursor === "string" && page.nextPageCursor.length > 0) {
      var deep = gameJoinTelemetry_decodeCursorToken(page.nextPageCursor);
      if (deep != null) cursorTokens.push({ start_index: deep.startIndex, cursor_key: deep.cursorKey });
    }
    var reportRows = rows.map(function (r) {
      return { game_id: r.id, playing: parseInt(r.playing, 10) || 0,
               max_players: parseInt(r.maxPlayers, 10) || 0,
               player_tokens: Array.isArray(r.playerTokens) ? r.playerTokens.slice(0, 5) : [] };
    }).filter(function (r) { return typeof r.game_id === "string" && r.game_id.length > 0 && r.playing <= r.max_players; });
    if (reportRows.length > 0 || cursorTokens.length > 0) {
      gameJoinTelemetry_postCursorSample(placeId, reportRows, cursorTokens).then(function (res) {
        var postOk = res != null && res.ok === true;
        var replyWindowMs = (postOk && res.response != null) ? res.response.cursor_window_ms : null;
        if (postOk) gameJoinTelemetry_cacheCursorWindowMs(replyWindowMs, placeId, attempt);
        return markCursorWindow(placeId,
          postOk ? replyWindowMs : GAME_JOIN_TELEMETRY_CURSOR_FAILURE_WINDOW_MS);
      }).catch(function () {});
    }
  }

  if (Array.isArray(rows)) {
    var pool = buildRoProRandomServerCandidatePool(rows, null);
    if (pool != null && pool.length > 0) {
      return { ok: true, id: pool[Math.floor(Math.random() * pool.length)].id };
    }
    return { ok: false, pageFetched: true, cursorPage: rows };
  }
  return { ok: false, pageFetched: true, cursorPage: [] };
}

function roproHaversineKm(lat1, lon1, lat2, lon2) {
  var toRad = Math.PI / 180;
  var dLat = (lat2 - lat1) * toRad;
  var dLon = (lon2 - lon1) * toRad;
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

async function roproNearestCityWithServersForPlace(placeId, originLat, originLon, excludeLocation) {
  var perPlace;
  var global;
  try {
    var reads = await Promise.all([
      getServerLocationsForPlace(placeId),
      getGlobalServerLocations(),
    ]);
    perPlace = reads[0];
    global = reads[1];
  } catch (e) {
    return null;
  }
  if (perPlace == null || perPlace.ok !== true || !Array.isArray(perPlace.datacenters)) return null;
  if (global == null || global.ok !== true || !Array.isArray(global.datacenters)) return null;

  var coords = Object.create(null);
  for (var g = 0; g < global.datacenters.length; g++) {
    var row = global.datacenters[g];
    if (row == null || typeof row !== "object") continue;
    if (typeof row.location !== "string" || row.location.length === 0) continue;
    if (typeof row.lat !== "number" || typeof row.lon !== "number") continue;
    if (!Number.isFinite(row.lat) || !Number.isFinite(row.lon)) continue;
    coords[row.location] = { lat: row.lat, lon: row.lon };
  }

  var best = null;
  for (var p = 0; p < perPlace.datacenters.length; p++) {
    var city = perPlace.datacenters[p];
    if (city == null || typeof city !== "object") continue;
    if (typeof city.location !== "string" || city.location.length === 0) continue;
    if (excludeLocation != null && city.location === excludeLocation) continue;
    var count = typeof city.count === "number" && Number.isFinite(city.count) ? city.count : 0;
    if (count <= 0) continue;
    var at = coords[city.location];
    if (at == null) continue;
    var km = roproHaversineKm(originLat, originLon, at.lat, at.lon);
    if (best === null || km < best.distanceKm) {
      best = { location: city.location, distanceKm: km, count: count };
    }
  }
  return best;
}

export async function randomServer(gameID) {
  var placeId = parseInt(gameID, 10);
  if (!Number.isFinite(placeId) || placeId <= 0) {
    return { error: "invalid_place_id" };
  }

  var preferredDatacenter = null;
  try {
    if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.getPreferredDatacenter === "function") {
      preferredDatacenter = await _serverFilteringTestHooks.getPreferredDatacenter();
    } else if (
      typeof chrome !== "undefined" &&
      chrome != null &&
      chrome.storage != null &&
      chrome.storage.sync != null &&
      typeof chrome.storage.sync.get === "function"
    ) {
      var stored = await chrome.storage.sync.get("preferredDatacenter");
      preferredDatacenter =
        stored != null && typeof stored === "object" && stored.preferredDatacenter != null
          ? stored.preferredDatacenter
          : null;
    }
  } catch (e) {
    preferredDatacenter = null;
  }
  var gateUnlocked = false;
  try {
    if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.isGateUnlocked === "function") {
      gateUnlocked = (await _serverFilteringTestHooks.isGateUnlocked("server_premium_filters_visibility")) === true;
    } else {
      gateUnlocked = (await is_gate_unlocked("server_premium_filters_visibility")) === true;
    }
  } catch (e) {
    gateUnlocked = false;
  }
  var preferredLocation = null;
  if (
    gateUnlocked &&
    preferredDatacenter != null &&
    typeof preferredDatacenter === "object" &&
    typeof preferredDatacenter.location === "string" &&
    preferredDatacenter.location.length > 0
  ) {
    preferredLocation = preferredDatacenter.location.slice(0, 128);
  }
  var hasPreference = (preferredLocation != null);

  var preferredLat = null;
  var preferredLon = null;
  if (
    hasPreference &&
    preferredDatacenter != null &&
    typeof preferredDatacenter.lat === "number" &&
    typeof preferredDatacenter.lon === "number" &&
    Number.isFinite(preferredDatacenter.lat) &&
    Number.isFinite(preferredDatacenter.lon)
  ) {
    preferredLat = preferredDatacenter.lat;
    preferredLon = preferredDatacenter.lon;
  }

  var cooldownActive;
  if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.cooldownActive === "function") {
    cooldownActive = (await _serverFilteringTestHooks.cooldownActive(placeId)) === true;
  } else {
    cooldownActive = await gameJoinTelemetry_cooldownActive(placeId);
  }
  var cursorWindowActive;
  if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.cursorWindowActive === "function") {
    cursorWindowActive = (await _serverFilteringTestHooks.cursorWindowActive(placeId)) === true;
  } else {
    cursorWindowActive = await gameJoinTelemetry_cursorWindowActive(placeId);
  }
  var fetchCandidatesOnly =
    _serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.fetchCandidatesOnly === "function"
      ? _serverFilteringTestHooks.fetchCandidatesOnly
      : gameJoinTelemetry_fetchCandidatesOnly;
  var runUnifiedCycle =
    _serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.runUnifiedCycle === "function"
      ? _serverFilteringTestHooks.runUnifiedCycle
      : gameJoinTelemetry_runUnifiedCycle;

  var candidatesOnlyOptions = hasPreference ? {} : undefined;
  var cycleOptions = { skipCursor: false, probeBudget: 3 };
  if (cooldownActive) cycleOptions.probeBudget = 0;
  if (hasPreference) {
    candidatesOnlyOptions.preferredLocation = preferredLocation;
    cycleOptions.preferredLocation = preferredLocation;
  }

  var runCursorMap = (_serverFilteringTestHooks && typeof _serverFilteringTestHooks.runCursorMapConsume === "function")
    ? _serverFilteringTestHooks.runCursorMapConsume : runCursorMapConsume;
  if (!hasPreference && !cursorWindowActive) {
    var cm = await runCursorMap(placeId);
    if (cm != null && cm.ok === true) {
      return { ok: true, id: cm.id, joined: true, regionHit: "no_region",
               servedLocation: null, preferenceApplied: false };
    }
    if (cm != null && cm.pageFetched === true) {
      var cmCand = await fetchCandidatesOnly(placeId, undefined);
      if (cmCand != null && cmCand.ok === true) {
        return { ok: true, id: cmCand.jobId, joined: true, regionHit: "no_region",
                 servedLocation: null, preferenceApplied: false };
      }
      var cmPool = buildRoProRandomServerCandidatePool(cm.cursorPage, null);
      if (cmPool != null && cmPool.length > 0) {
        return { ok: true, id: cmPool[Math.floor(Math.random() * cmPool.length)].id, joined: true,
                 regionHit: "cursor_page_fallback", servedLocation: null,
                 preferenceApplied: false };
      }
      return { error: "no_joinable_server_found", joined: false, regionHit: "no_region",
               preferenceApplied: false };
    }
  }

  var results = await Promise.all([
    fetchCandidatesOnly(placeId, candidatesOnlyOptions),
    cursorWindowActive ? Promise.resolve(null) : runUnifiedCycle(placeId, cycleOptions),
  ]);
  var candOnlyResult = results[0];
  var cycleResult = results[1];

  if (
    (candOnlyResult != null && candOnlyResult.error === "ERR-RGN-5003") ||
    (cycleResult != null && cycleResult.error === "ERR-RGN-5003")
  ) {
    try {
      if (_serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.clearPreferredDatacenter === "function") {
        await _serverFilteringTestHooks.clearPreferredDatacenter();
      } else if (
        typeof chrome !== "undefined" &&
        chrome != null &&
        chrome.storage != null &&
        chrome.storage.sync != null &&
        typeof chrome.storage.sync.remove === "function"
      ) {
        await chrome.storage.sync.remove("preferredDatacenter");
      }
    } catch (e) {
    }
    return {
      joined: false,
      error: "ERR-RGN-5003",
      regionHit: "no_region",
      preferenceApplied: hasPreference,
    };
  }

  if (candOnlyResult != null && candOnlyResult.ok === true) {
    var candCandidate = candOnlyResult.candidate != null ? candOnlyResult.candidate : null;
    var candRegionHit = roproComputeRegionHit(hasPreference, preferredLocation, candCandidate, false);
    return {
      ok: true,
      id: candOnlyResult.jobId,
      joined: true,
      regionHit: candRegionHit,
      servedLocation: roproDispatchedLocation(candCandidate),
      preferenceApplied: hasPreference,
    };
  }
  if (cycleResult != null && cycleResult.ok === true) {
    var cycleCandidate = cycleResult.candidate != null ? cycleResult.candidate : null;
    var cycleRegionHit = roproComputeRegionHit(hasPreference, preferredLocation, cycleCandidate, false);
    return {
      ok: true,
      id: cycleResult.jobId,
      joined: true,
      regionHit: cycleRegionHit,
      servedLocation: roproDispatchedLocation(cycleCandidate),
      preferenceApplied: hasPreference,
    };
  }

  var verificationRefused =
    roproIsVerificationRefusal(candOnlyResult) || roproIsVerificationRefusal(cycleResult);
  if (verificationRefused && hasPreference) {
    return {
      error: ROPRO_VERIFICATION_REQUIRED_ANSWER,
      joined: false,
      regionHit: "no_region",
      preferenceApplied: true,
    };
  }

  var cursorPage =
    cycleResult != null && Array.isArray(cycleResult.cursorPage)
      ? cycleResult.cursorPage
      : null;
  if (cursorPage != null && cursorPage.length > 0) {
    var pool = buildRoProRandomServerCandidatePool(cursorPage, null);
    if (pool != null && pool.length > 0) {
      var pick = pool[Math.floor(Math.random() * pool.length)];
      return {
        ok: true,
        id: pick.id,
        joined: true,
        regionHit: roproComputeRegionHit(hasPreference, preferredLocation, null, true),
        servedLocation: null,
        preferenceApplied: hasPreference,
      };
    }
  }

  if (hasPreference && preferredLat !== null && preferredLon !== null) {
    var rescueCity = await roproNearestCityWithServersForPlace(
      placeId,
      preferredLat,
      preferredLon,
      preferredLocation
    );
    if (rescueCity !== null) {
      var rescueRaw =
        _serverFilteringTestHooks != null && typeof _serverFilteringTestHooks.fetchCandidatesRaw === "function"
          ? _serverFilteringTestHooks.fetchCandidatesRaw
          : gameJoinTelemetry_fetchCandidatesRaw;
      var rescue = await rescueRaw(placeId, { preferredLocation: rescueCity.location });
      if (
        rescue != null &&
        rescue.ok === true &&
        Array.isArray(rescue.candidates) &&
        rescue.candidates.length > 0
      ) {
        var picked = rescue.candidates[Math.floor(Math.random() * rescue.candidates.length)];
        var pickedJobId =
          picked != null && typeof picked.g === "string" && picked.g.length > 0 ? picked.g : null;
        if (pickedJobId !== null) {
          return {
            ok: true,
            id: pickedJobId,
            joined: true,
            regionHit: "distance_fallback",
            servedLocation: rescueCity.location,
            preferenceApplied: true,
          };
        }
      }
    }
  }

  if (verificationRefused) {
    return {
      error: ROPRO_VERIFICATION_REQUIRED_ANSWER,
      joined: false,
      regionHit: hasPreference ? "distance_fallback" : "no_region",
      preferenceApplied: hasPreference,
    };
  }

  return {
    error: "no_joinable_server_found",
    joined: false,
    regionHit: hasPreference ? "distance_fallback" : "no_region",
    preferenceApplied: hasPreference,
  };
}

