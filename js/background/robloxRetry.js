
import "../shared/backoff.js";

export function parseRetryAfterMs(header, capMs = 8000) {
  if (header == null) {
    return 0;
  }
  var raw = String(header).trim();
  if (raw.length === 0) {
    return 0;
  }
  if (/^\d+$/.test(raw)) {
    var seconds = parseInt(raw, 10);
    return Number.isFinite(seconds) && seconds >= 0 ? Math.min(seconds * 1000, capMs) : 0;
  }
  var dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    var diff = dateMs - Date.now();
    return diff > 0 ? Math.min(diff, capMs) : 0;
  }
  return 0;
}

export function computeBackoffMs(attempt, options) {
  return globalThis.RoProBackoff.computeBackoffMs(attempt, options);
}

function defaultClassifyRobloxStatus(status) {
  if (status >= 200 && status < 300) {
    return "ok";
  }
  if (status === 429 || status >= 500) {
    return "retry";
  }
  if (status === 403) {
    return "private";
  }
  if (status === 404) {
    return "not_found";
  }
  return "fatal";
}

function robloxRetrySleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function runFetchAttempt(doFetch, timeoutMs) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.resolve().then(function () {
      return doFetch();
    });
  }
  var controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  return new Promise(function (resolve, reject) {
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) {
        return;
      }
      settled = true;
      if (controller) {
        try {
          controller.abort();
        } catch (e) {
        }
      }
      reject(new Error("robloxRetry: per-attempt timeout after " + timeoutMs + "ms"));
    }, timeoutMs);
    Promise.resolve()
      .then(function () {
        return controller ? doFetch(controller.signal) : doFetch();
      })
      .then(
        function (response) {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          resolve(response);
        },
        function (error) {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          reject(error);
        }
      );
  });
}

export async function fetchWithRetry(doFetch, options) {
  var opts = options || {};
  var maxAttempts = Math.max(1, parseInt(opts.maxAttempts, 10) || 1);
  var backoff = opts.backoff || {};
  var retryAfterCapMs = Number.isFinite(opts.retryAfterCapMs) ? opts.retryAfterCapMs : 8000;
  var perAttemptTimeoutMs = Number.isFinite(opts.perAttemptTimeoutMs) ? opts.perAttemptTimeoutMs : 10000;
  var classify = typeof opts.classify === "function" ? opts.classify : defaultClassifyRobloxStatus;
  var onRateLimited = typeof opts.onRateLimited === "function" ? opts.onRateLimited : null;
  var breakerOpen = typeof opts.breakerOpen === "function" ? opts.breakerOpen : null;
  var onExhausted = typeof opts.onExhausted === "function" ? opts.onExhausted : null;
  var attempts = 0;

  function terminal(status) {
    if ((status === "rate_limited" || status === "error") && onExhausted) {
      try {
        onExhausted({ status: status, attempts: attempts });
      } catch (e) {
      }
    }
    return { status: status, attempts: attempts };
  }

  var sawRateLimit = false;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    attempts = attempt;
    var response;
    try {
      response = await runFetchAttempt(doFetch, perAttemptTimeoutMs);
    } catch (networkError) {
      if (attempt >= maxAttempts) {
        return terminal("error");
      }
      await robloxRetrySleep(computeBackoffMs(attempt, backoff));
      continue;
    }

    var verdict = classify(response.status, response);
    if (verdict === "ok") {
      return { status: "ok", response: response, attempts: attempts };
    }
    if (verdict === "private") {
      return terminal("private");
    }
    if (verdict === "not_found") {
      return terminal("not_found");
    }
    if (verdict !== "retry") {
      return terminal("error");
    }

    if (response && response.status === 429) {
      sawRateLimit = true;
      if (onRateLimited) {
        try {
          onRateLimited({ status: 429, attempts: attempts });
        } catch (e) {
        }
      }
    }
    if (attempt >= maxAttempts) {
      return terminal(sawRateLimit ? "rate_limited" : "error");
    }
    if (breakerOpen) {
      try {
        if (breakerOpen()) {
          return terminal(sawRateLimit ? "rate_limited" : "error");
        }
      } catch (e) {
      }
    }
    var headerValue =
      response && response.headers && typeof response.headers.get === "function"
        ? response.headers.get("Retry-After")
        : null;
    var delay = parseRetryAfterMs(headerValue, retryAfterCapMs) || computeBackoffMs(attempt, backoff);
    await robloxRetrySleep(delay);
  }

  return terminal("error");
}

var robloxRetryInflight = new Map();
export function singleFlight(key, fn) {
  var existing = robloxRetryInflight.get(key);
  if (existing) {
    return existing;
  }
  var promise = (async function () {
    return await fn();
  })();
  robloxRetryInflight.set(key, promise);
  promise.then(
    function () {
      robloxRetryInflight.delete(key);
    },
    function () {
      robloxRetryInflight.delete(key);
    }
  );
  return promise;
}
