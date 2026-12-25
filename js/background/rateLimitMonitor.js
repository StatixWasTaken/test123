
export var RATE_LIMIT_WINDOW_MS = 60000;
export var RATE_LIMIT_THRESHOLD = 5;
export var RATE_LIMIT_LOG_COOLDOWN_MS = 5 * 60 * 1000;
export var RATE_LIMIT_BREAKER_COOLDOWN_MS = 30000;

var rateLimitHits = {};
var rateLimitLoggedAt = {};
var hostHits = {};
var hostBreakerOpenUntil = {};
export var RATE_LIMIT_EVENT_TRACE_MAX = 25;
var rateLimit429Events = [];

export function resetRateLimitMonitor() {
  rateLimitHits = {};
  rateLimitLoggedAt = {};
  hostHits = {};
  hostBreakerOpenUntil = {};
  rateLimit429Events = [];
}

function recordRecent(store, key, now) {
  var hits = store[key] || [];
  var cutoff = now - RATE_LIMIT_WINDOW_MS;
  var recent = [];
  for (var i = 0; i < hits.length; i++) {
    if (hits[i] >= cutoff) {
      recent.push(hits[i]);
    }
  }
  recent.push(now);
  store[key] = recent;
  return recent;
}

export function recordRateLimit(surface, nowMs, host) {
  if (typeof surface !== "string" || surface.length === 0) {
    return false;
  }
  var now = Number.isFinite(nowMs) ? nowMs : Date.now();
  rateLimit429Events.push({
    surface: surface,
    host: typeof host === "string" && host.length > 0 ? host : null,
    at: now,
  });
  if (rateLimit429Events.length > RATE_LIMIT_EVENT_TRACE_MAX) {
    rateLimit429Events.shift();
  }

  if (typeof host === "string" && host.length > 0) {
    var hostRecent = recordRecent(hostHits, host, now);
    if (hostRecent.length >= RATE_LIMIT_THRESHOLD) {
      hostBreakerOpenUntil[host] = now + RATE_LIMIT_BREAKER_COOLDOWN_MS;
    }
  }

  var recent = recordRecent(rateLimitHits, surface, now);
  if (recent.length < RATE_LIMIT_THRESHOLD) {
    return false;
  }
  var lastLogged = rateLimitLoggedAt[surface] || 0;
  if (now - lastLogged < RATE_LIMIT_LOG_COOLDOWN_MS) {
    return false;
  }
  rateLimitLoggedAt[surface] = now;
  rateLimitHits[surface] = [];
  if (typeof RoProErrorLogger !== "undefined") {
    RoProErrorLogger.logError({
      code: "ERR-EX-5327",
      operation: "rate_limit_burst:" + surface,
      message:
        recent.length +
        " Roblox 429s on '" +
        surface +
        "' within " +
        Math.round(RATE_LIMIT_WINDOW_MS / 1000) +
        "s",
      impact: "rate_limited",
    });
  }
  return true;
}

export function isHostRateLimited(host, nowMs) {
  if (typeof host !== "string" || host.length === 0) {
    return false;
  }
  var now = Number.isFinite(nowMs) ? nowMs : Date.now();
  return now < (hostBreakerOpenUntil[host] || 0);
}

export function getRateLimitSnapshot(nowMs) {
  var now = Number.isFinite(nowMs) ? nowMs : Date.now();
  var openHostBreakers = [];
  var hostKeys = Object.keys(hostBreakerOpenUntil);
  for (var h = 0; h < hostKeys.length; h++) {
    if ((hostBreakerOpenUntil[hostKeys[h]] || 0) > now) {
      openHostBreakers.push(hostKeys[h]);
    }
  }
  return {
    recentEvents: rateLimit429Events.slice(),
    openHostBreakers: openHostBreakers,
  };
}

if (typeof globalThis !== "undefined") {
  globalThis.RoProRateLimitMonitor = { getSnapshot: getRateLimitSnapshot };
}
