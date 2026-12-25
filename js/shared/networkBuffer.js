
var RoProNetworkBuffer = (function () {
  var MAX_ENTRIES = 10;
  var MAX_BODY_SIZE = 2048;
  var SENSITIVE_HEADERS = ['cookie', 'set-cookie', 'authorization', 'x-ropro-signature', 'x-csrf-token', 'ropro-id', 'proxy-authorization'];
  var _buffer = [];

  function _truncate(str, max) {
    if (typeof str !== 'string') return null;
    return str.length > max ? str.substring(0, max) + '...[truncated]' : str;
  }

  function _sanitizeHeaders(headers) {
    var result = {};
    if (!headers || typeof headers.forEach !== 'function') return result;
    headers.forEach(function (value, key) {
      if (SENSITIVE_HEADERS.indexOf(key.toLowerCase()) === -1) {
        result[key] = value;
      }
    });
    return result;
  }

  function _recordEntry(entry) {
    _buffer.push(entry);
    if (_buffer.length > MAX_ENTRIES) {
      _buffer.shift();
    }
  }

  function getBuffer() {
    return JSON.parse(JSON.stringify(_buffer));
  }

  var _originalFetch = globalThis.fetch;
  globalThis.fetch = function () {
    var args = arguments;
    var url = '';
    var method = 'GET';
    var requestBody = null;
    var startedAt = new Date().toISOString();
    var startTime = Date.now();

    try {
      if (typeof args[0] === 'string') {
        url = args[0];
      } else if (args[0] && typeof args[0].url === 'string') {
        url = args[0].url;
      }
      if (args[1] && typeof args[1].method === 'string') {
        method = args[1].method;
      } else if (args[0] && typeof args[0].method === 'string') {
        method = args[0].method;
      }
      if (args[1] && args[1].body != null) {
        requestBody = _truncate(String(args[1].body), MAX_BODY_SIZE);
      }
    } catch (e) {
    }

    return _originalFetch.apply(globalThis, args).then(function (response) {
      var cloned = response.clone();
      var entry = {
        url: url,
        method: method,
        request_body: requestBody,
        response_status: response.status,
        response_body: null,
        request_headers: args[1] && args[1].headers ? _sanitizeHeaders(new Headers(args[1].headers)) : {},
        response_headers: _sanitizeHeaders(response.headers),
        started_at: startedAt,
        duration_ms: Date.now() - startTime,
      };
      _recordEntry(entry);
      cloned.text().then(function (text) {
        entry.response_body = _truncate(text, MAX_BODY_SIZE);
      }).catch(function () {
        entry.response_body = '[unreadable]';
      });
      return response;
    }).catch(function (err) {
      _recordEntry({
        url: url,
        method: method,
        request_body: requestBody,
        response_status: 0,
        response_body: null,
        request_headers: args[1] && args[1].headers ? _sanitizeHeaders(new Headers(args[1].headers)) : {},
        response_headers: {},
        started_at: startedAt,
        duration_ms: Date.now() - startTime,
        error: String(err && err.message ? err.message : err),
      });
      throw err;
    });
  };

  return {
    getBuffer: getBuffer,
  };
})();

if (typeof globalThis !== 'undefined') {
  globalThis.RoProNetworkBuffer = RoProNetworkBuffer;
}
