
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { normalizeRoProInteger } from './normalization.js';

var GAME_JOIN_TELEMETRY_CURSOR_URL_PREFIX = "https://games.roblox.com/v1/games/";
export var GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC = "/servers/Public?sortOrder=Asc&limit=100";
var GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_DESC = "/servers/Public?sortOrder=Desc&excludeFullGames=true&limit=100";
var GAME_JOIN_TELEMETRY_JOIN_URL = "https://gamejoin.roblox.com/v1/join-game-instance";
var GAME_JOIN_TELEMETRY_POLL_INTERVAL_MS = 2000;
var GAME_JOIN_TELEMETRY_MAX_POLL_ITERATIONS = 15;
var GAME_JOIN_TELEMETRY_HARD_TIMEOUT_MS = 30000;
var GAME_JOIN_TELEMETRY_COOLDOWN_KEY = "gjtLastProbeAt";
var GAME_JOIN_TELEMETRY_COOLDOWN_WINDOW_MS = 3 * 60 * 60 * 1000;

var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY = "gjtCursorWindows";
var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX = 50;
var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_DEFAULT_MS = 60 * 60 * 1000;
var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MIN_MS = 5 * 60 * 1000;
var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX_MS = 24 * 60 * 60 * 1000;
export var GAME_JOIN_TELEMETRY_CURSOR_FAILURE_WINDOW_MS = 3 * 60 * 60 * 1000;
var GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MS_KEY = "gjtCursorWindowMs";

var GAME_JOIN_TELEMETRY_FRONTIER_KEY = "gjtCursorFrontiers";
var GAME_JOIN_TELEMETRY_FRONTIER_MAX = 50;

var GAME_JOIN_TELEMETRY_POST_ALLOWED_KEYS_RESOLVED = [
  "outcome", "place_id", "game_id", "observed_at",
  "datacenter_id", "udmux_ip"
];

var _gameJoinTelemetry_activeCycle = null;
var _gameJoinTelemetry_csrfToken = null;

var _gameJoinTelemetry_testPostStub = null;

function gameJoinTelemetry_logError(code, operation, message, impact) {
  if (typeof RoProErrorLogger !== "undefined") {
    try {
      RoProErrorLogger.logError({
        code: code,
        operation: operation,
        message: message == null ? "" : String(message),
        impact: impact == null ? "game_join_telemetry_degraded" : impact,
        feature: "gameJoinTelemetry",
      });
    } catch (e) {  }
  }
}

function gameJoinTelemetry_breadcrumb(action, data) {
  try {
    if (typeof globalThis !== "undefined"
        && typeof globalThis.RoProBreadcrumbLogger !== "undefined"
        && typeof globalThis.RoProBreadcrumbLogger.breadcrumb === "function") {
      globalThis.RoProBreadcrumbLogger.breadcrumb("gjt", action, data);
    }
  } catch (e) {  }
}

function gameJoinTelemetry_sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function gameJoinTelemetry_nowMs() {
  return Date.now();
}

function gameJoinTelemetry_generateUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    try { return crypto.randomUUID(); } catch (e) {  }
  }
  var template = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx";
  var out = "";
  for (var i = 0; i < template.length; i++) {
    var c = template.charAt(i);
    if (c === "-" || c === "4") { out += c; continue; }
    var r = (Math.random() * 16) | 0;
    if (c === "y") { r = (r & 0x3) | 0x8; }
    out += r.toString(16);
  }
  return out;
}


function gameJoinTelemetry_readLastProbeAt() {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_COOLDOWN_KEY], function (items) {
        var raw = items && items[GAME_JOIN_TELEMETRY_COOLDOWN_KEY];
        var ts = parseInt(raw, 10);
        resolve(Number.isFinite(ts) && ts > 0 ? ts : 0);
      });
    } catch (e) { resolve(0); }
  });
}

async function gameJoinTelemetry_postJoin(placeId, gameId, attemptId, retriesLeft) {
  if (typeof retriesLeft !== "number") retriesLeft = 1;
  var body = JSON.stringify({
    placeId: placeId,
    gameId: gameId,
    isPlayTogetherGame: false,
    gameJoinAttemptId: attemptId,
  });
  var headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
  };
  if (_gameJoinTelemetry_csrfToken) headers["X-CSRF-TOKEN"] = _gameJoinTelemetry_csrfToken;
  var resp;
  try {
    resp = await fetch(GAME_JOIN_TELEMETRY_JOIN_URL, {
      method: "POST",
      credentials: "include",
      headers: headers,
      body: body,
    });
  } catch (e) {
    return { ok: false, status: -1, reason: "network" };
  }
  if (resp.status === 403) {
    var tok = null;
    if (resp.headers && typeof resp.headers.get === "function") {
      tok = resp.headers.get("x-csrf-token");
    }
    if (typeof tok === "string" && tok.length > 0) {
      _gameJoinTelemetry_csrfToken = tok;
      if (retriesLeft > 0) {
        return gameJoinTelemetry_postJoin(placeId, gameId, attemptId, retriesLeft - 1);
      }
    }
    return { ok: false, status: 403, reason: "csrf" };
  }
  var payload = null;
  try { payload = await resp.json(); } catch (e) {  }
  return { ok: resp.ok === true, status: resp.status, payload: payload };
}

async function gameJoinTelemetry_pollLoop(placeId, gameId, attemptId) {
  var deadline = gameJoinTelemetry_nowMs() + GAME_JOIN_TELEMETRY_HARD_TIMEOUT_MS;
  var iterations = 0;
  while (iterations < GAME_JOIN_TELEMETRY_MAX_POLL_ITERATIONS) {
    if (_gameJoinTelemetry_activeCycle == null || _gameJoinTelemetry_activeCycle.abortRequested === true) {
      return { outcome: "aborted", iterations: iterations };
    }
    if (gameJoinTelemetry_nowMs() >= deadline) {
      return { outcome: "timed_out", iterations: iterations, terminalStatus: -1 };
    }
    iterations++;
    var result = await gameJoinTelemetry_postJoin(placeId, gameId, attemptId);
    if (result.ok !== true) {
      return { outcome: "error", iterations: iterations, reason: result.reason || ("http_" + result.status) };
    }
    var body = result.payload;
    var status = null;
    if (body && typeof body === "object") {
      if (Number.isFinite(parseInt(body.status, 10))) {
        status = parseInt(body.status, 10);
      }
    }
    if (status === 2) return { outcome: "resolved", iterations: iterations, payload: body };
    if (status === 11) return { outcome: "terminal_11", iterations: iterations, terminalStatus: 11 };
    if (status === 12) return { outcome: "terminal_12", iterations: iterations, terminalStatus: 12 };
    if (status === 22) {
      await gameJoinTelemetry_sleep(GAME_JOIN_TELEMETRY_POLL_INTERVAL_MS);
      continue;
    }
    return { outcome: "error", iterations: iterations, reason: "unexpected_status_" + String(status) };
  }
  return { outcome: "timed_out", iterations: iterations, terminalStatus: -1 };
}

export function gameJoinTelemetry_buildResolvedSample(placeId, gameId, joinResponse, observedAtSeconds) {
  var js = (joinResponse && typeof joinResponse === "object" && joinResponse.joinScript != null &&
    typeof joinResponse.joinScript === "object") ? joinResponse.joinScript : null;
  if (js == null) return null;

  var dcId = parseInt(js.DataCenterId, 10);
  if (!Number.isFinite(dcId) || dcId < 0) return null;

  var endpoint = Array.isArray(js.UdmuxEndpoints) && js.UdmuxEndpoints[0] != null &&
    typeof js.UdmuxEndpoints[0] === "object" ? js.UdmuxEndpoints[0] : null;
  var udmuxIp = gameJoinTelemetry_publicIpv4OrNull(endpoint == null ? null : endpoint.Address);

  var sample = {
    outcome: "resolved",
    place_id: placeId,
    game_id: gameId,
    observed_at: observedAtSeconds,
    datacenter_id: dcId,
  };
  if (udmuxIp != null) sample.udmux_ip = udmuxIp;
  if (!gameJoinTelemetry_sampleAllowlistOk(sample)) return null;
  return sample;
}

var GAME_JOIN_TELEMETRY_SPECIAL_USE_IPV4 = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.31.196.0", 24],
  ["192.52.193.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["192.175.48.0", 24],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function gameJoinTelemetry_ipv4ToInt(dotted) {
  var parts = dotted.split(".");
  var n = 0;
  for (var i = 0; i < 4; i++) { n = ((n << 8) | parseInt(parts[i], 10)) >>> 0; }
  return n >>> 0;
}

function gameJoinTelemetry_publicIpv4OrNull(value) {
  if (typeof value !== "string") return null;
  var parts = value.split(".");
  if (parts.length !== 4) return null;
  for (var i = 0; i < 4; i++) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(parts[i])) return null;
    if (parseInt(parts[i], 10) > 255) return null;
  }
  var normalized = parts.map(function (p) { return String(parseInt(p, 10)); }).join(".");
  var n = gameJoinTelemetry_ipv4ToInt(normalized);
  for (var b = 0; b < GAME_JOIN_TELEMETRY_SPECIAL_USE_IPV4.length; b++) {
    var bits = GAME_JOIN_TELEMETRY_SPECIAL_USE_IPV4[b][1];
    var mask = bits === 0 ? 0 : ((0xFFFFFFFF << (32 - bits)) >>> 0);
    var base = gameJoinTelemetry_ipv4ToInt(GAME_JOIN_TELEMETRY_SPECIAL_USE_IPV4[b][0]);
    if (((n & mask) >>> 0) === ((base & mask) >>> 0)) return null;
  }
  return normalized;
}

function gameJoinTelemetry_sampleAllowlistOk(sample) {
  if (sample == null || typeof sample !== "object") return false;
  var allowedSet = {};
  for (var i = 0; i < GAME_JOIN_TELEMETRY_POST_ALLOWED_KEYS_RESOLVED.length; i++) {
    allowedSet[GAME_JOIN_TELEMETRY_POST_ALLOWED_KEYS_RESOLVED[i]] = true;
  }
  var keys = Object.keys(sample);
  for (var j = 0; j < keys.length; j++) {
    if (!Object.prototype.hasOwnProperty.call(allowedSet, keys[j])) return false;
  }
  if (Object.prototype.hasOwnProperty.call(sample, "joinScript")) return false;
  return true;
}

async function gameJoinTelemetry_postSample(sample) {
  if (typeof _gameJoinTelemetry_testPostStub === "function") {
    try {
      var stubRes = await _gameJoinTelemetry_testPostStub(sample);
      return stubRes || { ok: false };
    } catch (e) {
      return { ok: false };
    }
  }
  try {
    var res = await executeRoProApiOperation("ropro_post_game_join_telemetry", { sample: sample });
    if (isRoProApiError(res)) {
      return {
        ok: false,
        code: res && typeof res.code === "string" ? res.code : null,
      };
    }
    if (res != null && typeof res === "object" && res.ok === false
        && typeof res.code === "string" && res.code.length > 0) {
      return { ok: false, code: res.code };
    }
    return { ok: true, response: res };
  } catch (e) {
    gameJoinTelemetry_logError("ERR-GJT-5001", "gameJoinTelemetry_postSample",
      "post threw: " + (e && e.message ? e.message : String(e)),
      "game_join_telemetry_post_failed");
    return { ok: false };
  }
}


export function gameJoinTelemetry_decodeCursorToken(token) {
  if (typeof token !== "string" || token.length === 0) return null;
  var decoded;
  try { decoded = atob(token); } catch (e) { return null; }
  var nlIndex = decoded.indexOf("\n");
  if (nlIndex < 0) return null;
  var startIndex;
  try { startIndex = parseInt(JSON.parse(decoded.slice(0, nlIndex)).startIndex, 10); } catch (e) { return null; }
  if (!Number.isFinite(startIndex) || startIndex < 0) return null;
  var keyPart = decoded.slice(nlIndex + 1);
  if (typeof keyPart !== "string" || keyPart.length === 0) return null;
  return { startIndex: startIndex, cursorKey: keyPart };
}

export async function gameJoinTelemetry_postCursorSample(placeIdNum, cursorPageRows, cursorTokens) {
  var body = {
    outcome: "cursor_refresh_with_candidates",
    place_id: placeIdNum,
    observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
    cursor_page: Array.isArray(cursorPageRows) ? cursorPageRows.slice(0, 100) : [],
  };
  if (Array.isArray(cursorTokens) && cursorTokens.length > 0) body.cursor_tokens = cursorTokens.slice(0, 8);
  return gameJoinTelemetry_postSample(body);
}

async function gameJoinTelemetry_probeJobId(placeId, jobId) {
  var attemptId = gameJoinTelemetry_generateUuid();
  var result = await gameJoinTelemetry_postJoin(placeId, jobId, attemptId, 1);
  if (result == null) {
    return { ok: false, classification: "inconclusive", reason: "network_error" };
  }
  if (result.ok !== true) {
    return { ok: false, classification: "inconclusive", reason: result.reason || result.status || "network_error" };
  }
  var payload = result.payload;
  var status = null;
  if (payload && typeof payload === "object" && Number.isFinite(parseInt(payload.status, 10))) {
    status = parseInt(payload.status, 10);
  }
  var joinScript = (payload && typeof payload === "object") ? payload.joinScript : null;
  var joinScriptUrl = (payload && typeof payload === "object" && typeof payload.joinScriptUrl === "string") ? payload.joinScriptUrl : null;
  if (status === 2 && joinScript != null) {
    return { ok: true, classification: "alive", joinScript: joinScript, joinScriptUrl: joinScriptUrl };
  }
  if (status === 11 || status === 12) {
    return { ok: false, classification: "dead", reason: status };
  }
  return { ok: false, classification: "inconclusive", reason: status == null ? "unknown" : status };
}

export async function gameJoinTelemetry_cooldownActive(placeId) {
  var lastProbeAt = await gameJoinTelemetry_readLastProbeAt();
  if (lastProbeAt <= 0) return false;
  return (gameJoinTelemetry_nowMs() - lastProbeAt) < GAME_JOIN_TELEMETRY_COOLDOWN_WINDOW_MS;
}

export async function gameJoinTelemetry_markCooldown(placeId) {
  return new Promise(function (resolve) {
    try {
      var obj = {};
      obj[GAME_JOIN_TELEMETRY_COOLDOWN_KEY] = gameJoinTelemetry_nowMs();
      chrome.storage.local.set(obj, function () { resolve(); });
    } catch (e) { resolve(); }
  });
}

export async function gameJoinTelemetry_readCursorFrontier(placeIdNum) {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_FRONTIER_KEY], function (items) {
        var map = items ? items[GAME_JOIN_TELEMETRY_FRONTIER_KEY] : null;
        if (map == null || typeof map !== "object") { resolve(null); return; }
        var entry = map[String(placeIdNum)];
        if (entry == null || typeof entry.cursor !== "string" || entry.cursor.length === 0) {
          resolve(null); return;
        }
        resolve(entry.cursor);
      });
    } catch (e) { resolve(null); }
  });
}

export async function gameJoinTelemetry_writeCursorFrontier(placeIdNum, cursorToken) {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_FRONTIER_KEY], function (items) {
        var existing = items ? items[GAME_JOIN_TELEMETRY_FRONTIER_KEY] : null;
        var map = (existing != null && typeof existing === "object") ? existing : {};
        var key = String(placeIdNum);
        if (typeof cursorToken === "string" && cursorToken.length > 0) {
          map[key] = { cursor: cursorToken, ts: gameJoinTelemetry_nowMs() };
        } else {
          delete map[key];
        }
        var keys = Object.keys(map);
        if (keys.length > GAME_JOIN_TELEMETRY_FRONTIER_MAX) {
          keys.sort(function (a, b) {
            return (map[b] && map[b].ts || 0) - (map[a] && map[a].ts || 0);
          });
          for (var i = GAME_JOIN_TELEMETRY_FRONTIER_MAX; i < keys.length; i++) {
            delete map[keys[i]];
          }
        }
        var obj = {};
        obj[GAME_JOIN_TELEMETRY_FRONTIER_KEY] = map;
        chrome.storage.local.set(obj, function () { resolve(); });
      });
    } catch (e) { resolve(); }
  });
}

function gameJoinTelemetry_cursorWindowMsOrNull(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  var ms = Math.floor(value);
  if (ms < GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MIN_MS) return GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MIN_MS;
  if (ms > GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX_MS) return GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX_MS;
  return ms;
}

var _gameJoinTelemetry_cursorWindowMsMemory = null;

function gameJoinTelemetry_cursorWindowMsFallback() {
  return _gameJoinTelemetry_cursorWindowMsMemory == null
    ? GAME_JOIN_TELEMETRY_CURSOR_WINDOW_DEFAULT_MS
    : _gameJoinTelemetry_cursorWindowMsMemory;
}

async function gameJoinTelemetry_readCursorWindowMs() {
  if (_gameJoinTelemetry_cursorWindowMsMemory != null) {
    return _gameJoinTelemetry_cursorWindowMsMemory;
  }
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MS_KEY], function (items) {
        if (chrome.runtime != null && chrome.runtime.lastError != null) {
          resolve(gameJoinTelemetry_cursorWindowMsFallback());
          return;
        }
        var ms = gameJoinTelemetry_cursorWindowMsOrNull(
          items ? items[GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MS_KEY] : null);
        if (ms != null) _gameJoinTelemetry_cursorWindowMsMemory = ms;
        resolve(ms == null ? GAME_JOIN_TELEMETRY_CURSOR_WINDOW_DEFAULT_MS : ms);
      });
    } catch (e) { resolve(gameJoinTelemetry_cursorWindowMsFallback()); }
  });
}

async function gameJoinTelemetry_writeCursorWindowMs(windowMs) {
  _gameJoinTelemetry_cursorWindowMsMemory = windowMs;
  return new Promise(function (resolve) {
    try {
      var obj = {};
      obj[GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MS_KEY] = windowMs;
      chrome.storage.local.set(obj, function () {
        resolve(chrome.runtime == null || chrome.runtime.lastError == null);
      });
    } catch (e) { resolve(false); }
  });
}

function gameJoinTelemetry_cursorWindowKey(placeId) {
  var placeIdNum = normalizeRoProInteger(placeId, { min: 1 });
  return placeIdNum == null ? null : String(placeIdNum);
}

var _gameJoinTelemetry_cursorWindowEpoch = 0;
var _gameJoinTelemetry_cursorWindowSerial = 0;
var _gameJoinTelemetry_cursorWindowGeneration = new Map();

export function gameJoinTelemetry_nextCursorWindowGeneration(placeId) {
  var placeKey = gameJoinTelemetry_cursorWindowKey(placeId);
  if (placeKey == null) return -1;
  _gameJoinTelemetry_cursorWindowSerial += 1;
  var next = _gameJoinTelemetry_cursorWindowSerial;
  _gameJoinTelemetry_cursorWindowGeneration.delete(placeKey);
  _gameJoinTelemetry_cursorWindowGeneration.set(placeKey, next);
  while (_gameJoinTelemetry_cursorWindowGeneration.size > GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX) {
    var oldest = _gameJoinTelemetry_cursorWindowGeneration.keys().next().value;
    _gameJoinTelemetry_cursorWindowGeneration.delete(oldest);
  }
  return next;
}

export async function gameJoinTelemetry_cacheCursorWindowMs(value, placeId, attempt) {
  var ms = gameJoinTelemetry_cursorWindowMsOrNull(value);
  if (ms == null) return false;
  var placeKey = gameJoinTelemetry_cursorWindowKey(placeId);
  if (placeKey == null) return false;
  if (gameJoinTelemetry_cursorWriteStale(placeKey, attempt, _gameJoinTelemetry_cursorWindowEpoch)) {
    return false;
  }
  return gameJoinTelemetry_writeCursorWindowMs(ms);
}

export function gameJoinTelemetry_resetCursorWindowState() {
  _gameJoinTelemetry_cursorWindowEpoch += 1;
  _gameJoinTelemetry_cursorWindowMemory.clear();
  _gameJoinTelemetry_cursorWindowMsMemory = null;
  _gameJoinTelemetry_cursorWindowGeneration.clear();
}

function gameJoinTelemetry_cursorWriteStale(placeKey, attempt, epoch) {
  if (epoch !== _gameJoinTelemetry_cursorWindowEpoch) return true;
  if (attempt == null) return false;
  return _gameJoinTelemetry_cursorWindowGeneration.get(placeKey) !== attempt;
}

export async function gameJoinTelemetry_markCursorWindowIfCurrent(placeId, generation, windowMs) {
  return gameJoinTelemetry_markCursorWindow(placeId, windowMs, generation);
}

function gameJoinTelemetry_cursorWindowUntil(entry, nowMs) {
  if (entry == null || typeof entry !== "object" || Array.isArray(entry)) return 0;
  var until = entry.until;
  if (typeof until !== "number" || !Number.isSafeInteger(until)) return 0;
  if (until <= nowMs) return 0;
  if (until > nowMs + GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX_MS) return 0;
  return until;
}

function gameJoinTelemetry_cursorWindowMap(value) {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

var _gameJoinTelemetry_cursorWindowMemory = new Map();

function gameJoinTelemetry_cursorWindowMemoryActive(placeKey) {
  var until = _gameJoinTelemetry_cursorWindowMemory.get(placeKey);
  if (gameJoinTelemetry_cursorWindowUntil({ until: until }, gameJoinTelemetry_nowMs()) > 0) {
    return true;
  }
  _gameJoinTelemetry_cursorWindowMemory.delete(placeKey);
  return false;
}

function gameJoinTelemetry_cursorWindowMemoryWrite(placeKey, until) {
  _gameJoinTelemetry_cursorWindowMemory.delete(placeKey);
  _gameJoinTelemetry_cursorWindowMemory.set(placeKey, until);
  while (_gameJoinTelemetry_cursorWindowMemory.size > GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX) {
    var oldest = _gameJoinTelemetry_cursorWindowMemory.keys().next().value;
    _gameJoinTelemetry_cursorWindowMemory.delete(oldest);
  }
}

export async function gameJoinTelemetry_cursorWindowActive(placeIdNum) {
  var placeKey = gameJoinTelemetry_cursorWindowKey(placeIdNum);
  if (placeKey == null) return false;
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY], function (items) {
        if (chrome.runtime != null && chrome.runtime.lastError != null) {
          resolve(gameJoinTelemetry_cursorWindowMemoryActive(placeKey));
          return;
        }
        var map = gameJoinTelemetry_cursorWindowMap(
          items ? items[GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY] : null);
        var until = 0;
        if (map != null && Object.prototype.hasOwnProperty.call(map, placeKey)) {
          until = gameJoinTelemetry_cursorWindowUntil(map[placeKey], gameJoinTelemetry_nowMs());
        }
        resolve(until > 0 || gameJoinTelemetry_cursorWindowMemoryActive(placeKey));
      });
    } catch (e) { resolve(gameJoinTelemetry_cursorWindowMemoryActive(placeKey)); }
  });
}

export async function gameJoinTelemetry_markCursorWindow(placeIdNum, windowMs, attempt) {
  var placeKey = gameJoinTelemetry_cursorWindowKey(placeIdNum);
  if (placeKey == null) return false;
  var epoch = _gameJoinTelemetry_cursorWindowEpoch;
  if (gameJoinTelemetry_cursorWriteStale(placeKey, attempt, epoch)) return false;
  var duration = gameJoinTelemetry_cursorWindowMsOrNull(windowMs);
  if (duration == null) duration = await gameJoinTelemetry_readCursorWindowMs();
  if (gameJoinTelemetry_cursorWriteStale(placeKey, attempt, epoch)) return false;
  var until = gameJoinTelemetry_nowMs() + duration;
  gameJoinTelemetry_cursorWindowMemoryWrite(placeKey, until);
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY], function (items) {
        if (gameJoinTelemetry_cursorWriteStale(placeKey, attempt, epoch)) {
          resolve(false);
          return;
        }
        if (chrome.runtime != null && chrome.runtime.lastError != null) {
          resolve(false);
          return;
        }
        var stored = gameJoinTelemetry_cursorWindowMap(
          items ? items[GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY] : null);
        var nowMs = gameJoinTelemetry_nowMs();
        var map = {};
        map[placeKey] = { until: until };
        if (stored != null) {
          var storedKeys = Object.keys(stored);
          for (var i = 0; i < storedKeys.length; i++) {
            var key = storedKeys[i];
            if (key === placeKey) continue;
            if (gameJoinTelemetry_cursorWindowKey(key) !== key) continue;
            var keep = gameJoinTelemetry_cursorWindowUntil(stored[key], nowMs);
            if (keep > 0) map[key] = { until: keep };
          }
        }
        var keys = Object.keys(map);
        if (keys.length > GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX) {
          keys.sort(function (a, b) {
            return gameJoinTelemetry_cursorWindowUntil(map[b], nowMs) -
              gameJoinTelemetry_cursorWindowUntil(map[a], nowMs);
          });
          for (var j = GAME_JOIN_TELEMETRY_CURSOR_WINDOW_MAX; j < keys.length; j++) {
            delete map[keys[j]];
          }
        }
        var obj = {};
        obj[GAME_JOIN_TELEMETRY_CURSOR_WINDOW_KEY] = map;
        chrome.storage.local.set(obj, function () {
          resolve(chrome.runtime == null || chrome.runtime.lastError == null);
        });
      });
    } catch (e) { resolve(false); }
  });
}

export async function gameJoinTelemetry_fetchCandidatesRaw(placeId, options) {
  options = options || {};
  var candidatesBody = {
    outcome: "candidates_only",
    place_id: placeId,
    observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
  };
  if (options.preferredLocation) candidatesBody.preferred_location = options.preferredLocation;
  if (options.sortBy) candidatesBody.sort_by = options.sortBy;
  if (options.limit) candidatesBody.limit = options.limit;
  var postResult = await gameJoinTelemetry_postSample(candidatesBody);
  if (!postResult || postResult.ok !== true) {
    var failedResult = { ok: false, candidates: [], candidatesReturned: 0, reason: "post_failed" };
    if (postResult && typeof postResult.code === "string" && postResult.code.length > 0) {
      failedResult.error = postResult.code;
    }
    return failedResult;
  }
  var response = postResult.response;
  var candidates = (response && Array.isArray(response.candidates)) ? response.candidates : null;
  if (candidates == null) {
    return { ok: false, candidates: [], candidatesReturned: 0, reason: "no_candidates" };
  }
  return {
    ok: true,
    candidates: candidates,
    candidatesReturned: candidates.length,
    regionHit: response.regionHit ?? null,
    fallbackEntity: response.fallbackEntity ?? null,
    currentlyServingEntity: response.currentlyServingEntity ?? null,
  };
}

export async function gameJoinTelemetry_fetchCandidatesOnly(placeId, options) {
  options = options || {};
  var candidatesBody = {
    outcome: "candidates_only",
    place_id: placeId,
    observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
  };
  if (options.preferredLocation) candidatesBody.preferred_location = options.preferredLocation;
  if (options.sortBy) candidatesBody.sort_by = options.sortBy;
  if (options.limit) candidatesBody.limit = options.limit;
  var postResult = await gameJoinTelemetry_postSample(candidatesBody);
  if (!postResult || postResult.ok !== true) {
    var failedResult = { ok: false, candidatesReturned: 0, reason: "post_failed" };
    if (postResult && typeof postResult.code === "string" && postResult.code.length > 0) {
      failedResult.error = postResult.code;
    }
    return failedResult;
  }
  var response = postResult.response;
  var candidates = (response && Array.isArray(response.candidates)) ? response.candidates : null;
  if (candidates == null || candidates.length === 0) {
    return { ok: false, candidatesReturned: 0, reason: "no_candidates" };
  }
  if ((await gameJoinTelemetry_ensureDnrRuleOnce()) !== true) {
    return { ok: false, candidatesReturned: candidates.length, reason: "dnr_unavailable" };
  }
  var attempted = 0;
  var budgetUsed = 0;
  for (var i = 0; i < candidates.length; i++) {
    if (!(budgetUsed < 3)) break;
    var cand = candidates[i];
    if (cand == null || typeof cand !== "object") continue;
    var candPlaceId = parseInt(cand.p, 10);
    var candGameId = typeof cand.g === "string" ? cand.g : null;
    if (!Number.isFinite(candPlaceId) || candPlaceId <= 0) continue;
    if (candGameId == null || candGameId.length === 0) continue;
    attempted++;
    budgetUsed++;
    var probe = await gameJoinTelemetry_probeJobId(candPlaceId, candGameId);
    if (probe.ok === true) {
      var resolvedSample = gameJoinTelemetry_buildResolvedSample(
        candPlaceId,
        candGameId,
        { joinScript: probe.joinScript, joinScriptUrl: probe.joinScriptUrl },
        Math.floor(gameJoinTelemetry_nowMs() / 1000)
      );
      if (resolvedSample != null) {
        resolvedSample.outcome = "resolved";
        gameJoinTelemetry_postSample(resolvedSample).catch(function () {  });
      }
      await gameJoinTelemetry_markCooldown(placeId);
      var dispatchedCandidate = {
        p: candPlaceId,
        g: candGameId,
        location: typeof cand.location === "string" && cand.location.length > 0 ? cand.location : null,
      };
      return {
        ok: true,
        placeId: candPlaceId,
        jobId: candGameId,
        joinScript: probe.joinScript,
        candidatesReturned: candidates.length,
        probesAttempted: attempted,
        candidate: dispatchedCandidate,
      };
    }
    if (probe.classification === "dead") {
      gameJoinTelemetry_postSample({
        outcome: "probe_dead",
        place_id: candPlaceId,
        game_id: candGameId,
        observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
      }).catch(function () {  });
    } else {
      budgetUsed--;
    }
  }
  await gameJoinTelemetry_markCooldown(placeId);
  return {
    ok: false,
    candidatesReturned: candidates.length,
    probesAttempted: attempted,
    reason: "all_candidates_dead",
  };
}

var _DNR_RULE_ID = 1001;

async function gameJoinTelemetry_ensureDnrRule() {
  try {
    if (typeof chrome === "undefined" || !chrome.declarativeNetRequest ||
        typeof chrome.declarativeNetRequest.updateSessionRules !== "function") {
      return true;
    }
    var ua = "Roblox/WinInet";
    var host = "gamejoin.roblox.com";
    var rule = {
      id: _DNR_RULE_ID,
      priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [
          { header: "User-Agent", operation: "set", value: ua }
        ]
      },
      condition: {
        urlFilter: "||" + host + "/v1/join-game-instance",
        resourceTypes: ["xmlhttprequest"],
        tabIds: [-1]
      }
    };
    if (typeof chrome.declarativeNetRequest.updateDynamicRules === "function") {
      try { await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [_DNR_RULE_ID] }); } catch (e) {}
    }
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [_DNR_RULE_ID],
      addRules: [rule],
    });
    return true;
  } catch (e) {
    return false;
  }
}

var _gameJoinTelemetry_dnrEnsured = null;
function gameJoinTelemetry_ensureDnrRuleOnce() {
  if (_gameJoinTelemetry_dnrEnsured == null) {
    _gameJoinTelemetry_dnrEnsured = gameJoinTelemetry_ensureDnrRule().then(function (ok) {
      if (ok !== true) _gameJoinTelemetry_dnrEnsured = null;
      return ok;
    });
  }
  return _gameJoinTelemetry_dnrEnsured;
}

export async function gameJoinTelemetry_fetchServerPage(placeIdNum, urlSuffix) {
  try {
    var url = GAME_JOIN_TELEMETRY_CURSOR_URL_PREFIX + String(placeIdNum) + urlSuffix;
    var response = await fetch(url, {
      method: "GET",
      credentials: "include",
      headers: { "Accept": "application/json" },
    });
    if (response.ok !== true) return { servers: null, nextPageCursor: null };
    var data = null;
    try { data = await response.json(); } catch (e) {  }
    if (data == null || !Array.isArray(data.data)) return { servers: null, nextPageCursor: null };
    return {
      servers: data.data.slice(0, 100),
      nextPageCursor: (typeof data.nextPageCursor === "string" && data.nextPageCursor.length > 0)
        ? data.nextPageCursor : null,
    };
  } catch (e) {
    return { servers: null, nextPageCursor: null };
  }
}

function gameJoinTelemetry_blendServerPages(pages) {
  var seen = {};
  var out = [];
  var maxLen = 0;
  for (var p = 0; p < pages.length; p++) {
    if (pages[p].length > maxLen) maxLen = pages[p].length;
  }
  for (var i = 0; i < maxLen && out.length < 100; i++) {
    for (var j = 0; j < pages.length; j++) {
      var row = pages[j][i];
      if (row != null && typeof row === "object" && typeof row.id === "string" && row.id.length > 0 &&
          !Object.prototype.hasOwnProperty.call(seen, row.id)) {
        seen[row.id] = true;
        out.push(row);
      }
      if (out.length >= 100) break;
    }
  }
  return out;
}

function gameJoinTelemetry_pageIsHeterogeneous(rows) {
  var first = null;
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row == null || typeof row !== "object") continue;
    var playing = parseInt(row.playing, 10);
    if (!Number.isFinite(playing)) continue;
    if (first == null) { first = playing; continue; }
    if (playing !== first) return true;
  }
  return false;
}

export async function gameJoinTelemetry_runUnifiedCycle(placeId, options) {
  options = options || {};
  var skipCursor = options.skipCursor === true;
  var probeBudget = 3;
  if (Object.prototype.hasOwnProperty.call(options, "probeBudget")) {
    probeBudget = (Number.isInteger(options.probeBudget) && options.probeBudget > 0)
      ? options.probeBudget : 0;
  }
  var allowFrontierWalk = options.allowFrontierWalk === true;

  var placeIdNum = normalizeRoProInteger(placeId, { min: 1 });
  if (placeIdNum == null) return { ok: false, reason: "invalid_place_id" };

  if (probeBudget > 0 && (await gameJoinTelemetry_ensureDnrRuleOnce()) !== true) {
    return { ok: false, reason: "dnr_unavailable" };
  }

  var cursorPage = null;
  var candidates = null;
  var backendErrorCode = null;
  var cursorFailed = false;
  var cursorWindowMs = null;
  if (!skipCursor) {
    var ascPage = await gameJoinTelemetry_fetchServerPage(
      placeIdNum, GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC);
    cursorPage = ascPage.servers;

    if (cursorPage != null && cursorPage.length > 0) {
      var singlePlayerGame = cursorPage.every(function (row) {
        var mp = parseInt(row && row.maxPlayers, 10);
        return Number.isFinite(mp) && mp <= 1;
      });
      if (singlePlayerGame) {
        await gameJoinTelemetry_markCursorWindow(placeIdNum, null);
        return { ok: false, reason: "single_player_game", cursorPage: cursorPage };
      }
      var cursorTokens = [{ start_index: 0, cursor_key: "" }];
      if (ascPage.nextPageCursor != null) {
        var ascTok = gameJoinTelemetry_decodeCursorToken(ascPage.nextPageCursor);
        if (ascTok != null) {
          cursorTokens.push({ start_index: ascTok.startIndex, cursor_key: ascTok.cursorKey });
        }
        var blendPages = [ascPage.servers];
        var cachedFrontier = allowFrontierWalk
          ? await gameJoinTelemetry_readCursorFrontier(placeIdNum)
          : null;
        var descPage = await gameJoinTelemetry_fetchServerPage(
          placeIdNum, GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_DESC);
        if (descPage.servers != null && descPage.servers.length > 0) {
          blendPages.push(descPage.servers);
        }
        if (gameJoinTelemetry_pageIsHeterogeneous(ascPage.servers)) {
          await gameJoinTelemetry_sleep(1200);
          var ascPage2 = await gameJoinTelemetry_fetchServerPage(
            placeIdNum,
            GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC + "&cursor=" +
              encodeURIComponent(ascPage.nextPageCursor));
          if (ascPage2.servers != null && ascPage2.servers.length > 0) {
            blendPages.push(ascPage2.servers);
          }
          if (ascPage2.nextPageCursor != null) {
            var ascTok2 = gameJoinTelemetry_decodeCursorToken(ascPage2.nextPageCursor);
            if (ascTok2 != null) {
              cursorTokens.push({ start_index: ascTok2.startIndex, cursor_key: ascTok2.cursorKey });
            }
          }
        }
        if (descPage.servers != null && descPage.nextPageCursor != null &&
            gameJoinTelemetry_pageIsHeterogeneous(descPage.servers)) {
          await gameJoinTelemetry_sleep(1200);
          var descPage2 = await gameJoinTelemetry_fetchServerPage(
            placeIdNum,
            GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_DESC + "&cursor=" +
              encodeURIComponent(descPage.nextPageCursor));
          if (descPage2.servers != null && descPage2.servers.length > 0) {
            blendPages.push(descPage2.servers);
          }
        }
        if (cachedFrontier != null) {
          await gameJoinTelemetry_sleep(1200);
          var frontierPage = await gameJoinTelemetry_fetchServerPage(
            placeIdNum,
            GAME_JOIN_TELEMETRY_CURSOR_URL_SUFFIX_ASC + "&cursor=" +
              encodeURIComponent(cachedFrontier));
          if (frontierPage.servers != null && frontierPage.servers.length > 0) {
            blendPages.push(frontierPage.servers);
            if (frontierPage.nextPageCursor != null) {
              var frontierTok = gameJoinTelemetry_decodeCursorToken(frontierPage.nextPageCursor);
              if (frontierTok != null) {
                cursorTokens.push({ start_index: frontierTok.startIndex, cursor_key: frontierTok.cursorKey });
              }
            }
          }
        }
        if (blendPages.length > 1) {
          cursorPage = gameJoinTelemetry_blendServerPages(blendPages);
        }
      }
      var cursorPayload = [];
      for (var ci = 0; ci < cursorPage.length; ci++) {
        var r = cursorPage[ci];
        if (r == null || typeof r !== "object") continue;
        if (typeof r.id !== "string" || r.id.length === 0) continue;
        var rPlaying = parseInt(r.playing, 10);
        var rMax = parseInt(r.maxPlayers, 10);
        cursorPayload.push({
          game_id: r.id,
          playing: Number.isFinite(rPlaying) ? rPlaying : 0,
          max_players: Number.isFinite(rMax) ? rMax : 0,
          player_tokens: Array.isArray(r.playerTokens) ? r.playerTokens.slice(0, 5) : [],
        });
      }
      var refreshBody = {
        outcome: "cursor_refresh_with_candidates",
        place_id: placeIdNum,
        observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
        cursor_page: cursorPayload,
      };
      if (options.preferredLocation) refreshBody.preferred_location = options.preferredLocation;
      if (options.sortBy) refreshBody.sort_by = options.sortBy;
      if (options.limit) refreshBody.limit = options.limit;
      if (cursorTokens.length > 0) refreshBody.cursor_tokens = cursorTokens.slice(0, 8);
      var refreshResp = await gameJoinTelemetry_postSample(refreshBody);
      if (refreshResp && refreshResp.ok === true && refreshResp.response) {
        cursorWindowMs = gameJoinTelemetry_cursorWindowMsOrNull(
          refreshResp.response.cursor_window_ms);
        if (cursorWindowMs != null) {
          await gameJoinTelemetry_writeCursorWindowMs(cursorWindowMs);
        }
        if (Array.isArray(refreshResp.response.candidates)) {
          candidates = refreshResp.response.candidates;
        }
        if (allowFrontierWalk) {
          var deepFrontier = (typeof refreshResp.response.deepest_cursor === "string" &&
            refreshResp.response.deepest_cursor.length > 0) ? refreshResp.response.deepest_cursor : null;
          await gameJoinTelemetry_writeCursorFrontier(placeIdNum, deepFrontier);
        }
      } else {
        cursorFailed = true;
        if (refreshResp && typeof refreshResp.code === "string" && refreshResp.code.length > 0) {
          backendErrorCode = refreshResp.code;
        }
        gameJoinTelemetry_logError("ERR-GJT-CACHE-5001", "gameJoinTelemetry_runUnifiedCycle",
          "cursor refresh failed for place " + placeIdNum + " (rows " + cursorPayload.length
            + ", code " + (backendErrorCode == null ? "none" : backendErrorCode) + ")",
          "game_join_telemetry_cursor_refresh_failed");
      }
    } else {
      cursorFailed = true;
      if (ascPage.servers == null) {
        gameJoinTelemetry_logError("ERR-GJT-CACHE-5002", "gameJoinTelemetry_runUnifiedCycle",
          "server-list read returned no page for place " + placeIdNum,
          "game_join_telemetry_cursor_read_failed");
      } else {
        gameJoinTelemetry_breadcrumb("emptyServerList", { placeId: placeIdNum });
      }
    }
    gameJoinTelemetry_breadcrumb("cursorWindow", {
      placeId: placeIdNum,
      failed: cursorFailed,
      source: cursorFailed ? "failure" : (cursorWindowMs == null ? "stored" : "backend"),
    });
    await gameJoinTelemetry_markCursorWindow(placeIdNum,
      cursorFailed ? GAME_JOIN_TELEMETRY_CURSOR_FAILURE_WINDOW_MS : cursorWindowMs);
  } else {
    var candBody = {
      outcome: "candidates_only",
      place_id: placeIdNum,
      observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
    };
    if (options.preferredLocation) candBody.preferred_location = options.preferredLocation;
    if (options.sortBy) candBody.sort_by = options.sortBy;
    if (options.limit) candBody.limit = options.limit;
    var candResp = await gameJoinTelemetry_postSample(candBody);
    if (candResp && candResp.ok === true &&
        candResp.response && Array.isArray(candResp.response.candidates)) {
      candidates = candResp.response.candidates;
    } else if (candResp && typeof candResp.code === "string" && candResp.code.length > 0) {
      backendErrorCode = candResp.code;
    }
  }

  var probeCount = 0;
  var budgetUsed = 0;
  var lastReason = null;
  if (Array.isArray(candidates)) {
    for (var i = 0; i < candidates.length; i++) {
      if (budgetUsed >= probeBudget) break;
      var cand = candidates[i];
      if (cand == null || typeof cand !== "object") continue;
      var candPlaceId = parseInt(cand.p, 10);
      var candGameId = typeof cand.g === "string" ? cand.g : null;
      if (!Number.isFinite(candPlaceId) || candPlaceId <= 0) continue;
      if (candGameId == null || candGameId.length === 0) continue;
      probeCount++;
      budgetUsed++;
      var probe = await gameJoinTelemetry_probeJobId(candPlaceId, candGameId);
      if (probe.ok === true) {
        var resolvedSample = gameJoinTelemetry_buildResolvedSample(
          candPlaceId,
          candGameId,
          { joinScript: probe.joinScript, joinScriptUrl: probe.joinScriptUrl },
          Math.floor(gameJoinTelemetry_nowMs() / 1000)
        );
        if (resolvedSample != null) {
          resolvedSample.outcome = "resolved";
          gameJoinTelemetry_postSample(resolvedSample).catch(function () {  });
        }
        await gameJoinTelemetry_markCooldown(placeIdNum);
        var cycleDispatchedCandidate = {
          p: candPlaceId,
          g: candGameId,
          location: typeof cand.location === "string" && cand.location.length > 0 ? cand.location : null,
        };
        return {
          ok: true,
          jobId: candGameId,
          joinScript: probe.joinScript,
          cursorPage: cursorPage,
          probeCount: probeCount,
          candidate: cycleDispatchedCandidate,
        };
      }
      if (probe.classification === "dead") {
        gameJoinTelemetry_postSample({
          outcome: "probe_dead",
          place_id: candPlaceId,
          game_id: candGameId,
          observed_at: Math.floor(gameJoinTelemetry_nowMs() / 1000),
        }).catch(function () {  });
      } else {
        budgetUsed--;
      }
      lastReason = probe.reason;
    }
  }

  if (probeCount > 0) {
    gameJoinTelemetry_breadcrumb("probes", {
      placeId: placeIdNum, attempted: probeCount, budget: probeBudget,
    });
  }
  if (probeCount > 0) {
    await gameJoinTelemetry_markCooldown(placeIdNum);
  }
  var failedResult = {
    ok: false,
    cursorPage: cursorPage,
    probeCount: probeCount,
    lastReason: lastReason,
  };
  if (backendErrorCode != null) {
    failedResult.error = backendErrorCode;
  }
  return failedResult;
}

export async function gameJoinTelemetry_maybeSample(placeId) {
  var placeIdNum = normalizeRoProInteger(placeId, { min: 1 });
  if (placeIdNum == null) return "error";

  if (await gameJoinTelemetry_cursorWindowActive(placeIdNum)) {
    gameJoinTelemetry_breadcrumb("skipped", { placeId: placeIdNum, reason: "cursor_window" });
    return "skipped_cooldown";
  }

  if (_gameJoinTelemetry_activeCycle != null) {
    gameJoinTelemetry_breadcrumb("skipped", { placeId: placeIdNum, reason: "active_cycle" });
    return "skipped_active_cycle";
  }
  _gameJoinTelemetry_activeCycle = {
    placeId: placeIdNum,
    attemptId: gameJoinTelemetry_generateUuid(),
    startedAtSec: Math.floor(gameJoinTelemetry_nowMs() / 1000),
  };
  var probeBudget = 0;
  try {
    probeBudget = (await gameJoinTelemetry_cooldownActive(placeIdNum)) ? 0 : 3;
    if (probeBudget === 0) {
      gameJoinTelemetry_breadcrumb("joinHeld", { placeId: placeIdNum });
    }
    var result = await gameJoinTelemetry_runUnifiedCycle(placeIdNum, {
      skipCursor: false,
      probeBudget: probeBudget,
      allowFrontierWalk: true,
    });
    if (result != null && result.ok === true) return "resolved";
    return probeBudget > 0 ? "probe_failed" : "cursor_only";
  } catch (e) {
    gameJoinTelemetry_logError("ERR-GJT-5001", "gameJoinTelemetry_maybeSample",
      "cycle threw: " + (e && e.message ? e.message : String(e)),
      "game_join_telemetry_unhandled");
    return "error";
  } finally {
    _gameJoinTelemetry_activeCycle = null;
  }
}

export function gameJoinTelemetry__testReset() {
  _gameJoinTelemetry_activeCycle = null;
  _gameJoinTelemetry_csrfToken = null;
  _gameJoinTelemetry_testPostStub = null;
  _gameJoinTelemetry_dnrEnsured = null;
  gameJoinTelemetry_resetCursorWindowState();
  _gameJoinTelemetry_cursorWindowMsMemory = null;
}

export function gameJoinTelemetry__peekState() {
  return {
    activeCycle: _gameJoinTelemetry_activeCycle == null ? null : {
      placeId: _gameJoinTelemetry_activeCycle.placeId,
      attemptId: _gameJoinTelemetry_activeCycle.attemptId,
      gameId: _gameJoinTelemetry_activeCycle.gameId || null,
    },
    csrfCached: _gameJoinTelemetry_csrfToken != null,
  };
}

export function gameJoinTelemetry__setCsrfToken(token) {
  _gameJoinTelemetry_csrfToken = (typeof token === "string" && token.length > 0) ? token : null;
}

export function gameJoinTelemetry__setPostStub(fn) {
  _gameJoinTelemetry_testPostStub = (typeof fn === "function") ? fn : null;
}

export var gameJoinTelemetry = {
  maybeSample: gameJoinTelemetry_maybeSample,
  __testReset: gameJoinTelemetry__testReset,
  __peekState: gameJoinTelemetry__peekState,
  __setCsrfToken: gameJoinTelemetry__setCsrfToken,
  __setPostStub: gameJoinTelemetry__setPostStub,
};
