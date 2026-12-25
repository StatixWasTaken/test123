import { bgState } from './state.js';
import { getStorage, getLocalStorage, setLocalStorage, normalizeVerificationDictionary, resolveActiveVerificationUserId, findVerificationTokenForUser, isCurrentUserVerified } from './storage.js';
import { normalizeRoProString } from './normalization.js';
import { stripTags } from './social.js';
import { sha256 } from './token.js';

export var ROPRO_API_BASE_URL = "https://api.ropro.io";
export var ROPRO_AUTH_VERSION = "1";
export var ROPRO_CONTRACT_REQUIRED_HEADERS = [
  "ropro-id",
  "ropro-verification",
  "x-ropro-auth-v",
  "x-ropro-operation",
  "x-ropro-install-id",
  "x-ropro-key-id",
  "x-ropro-session-token",
  "x-ropro-request-id",
  "x-ropro-timestamp",
  "x-ropro-nonce",
  "x-ropro-body-sha256",
  "x-ropro-signature",
];

export function normalizeRoProPath(path) {
  var normalizedPath = stripTags(String(path == null ? "" : path))
    .trim()
    .replace(/^\/+/, "");
  if (normalizedPath.length === 0) {
    return null;
  }
  return normalizedPath;
}

export function buildRoProQueryParts(query, sortPairs) {
  if (query == null || typeof query !== "object") {
    return [];
  }
  var pairs = [];
  var keys = Object.keys(query);
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var value = query[key];
    if (value == null) {
      continue;
    }
    if (Array.isArray(value)) {
      for (var j = 0; j < value.length; j++) {
        pairs.push([String(key), String(value[j])]);
      }
    } else {
      pairs.push([String(key), String(value)]);
    }
  }
  if (sortPairs) {
    pairs.sort(function (a, b) {
      if (a[0] === b[0]) {
        return a[1].localeCompare(b[1]);
      }
      return a[0].localeCompare(b[0]);
    });
  }
  var encodedPairs = [];
  for (var k = 0; k < pairs.length; k++) {
    encodedPairs.push(
      encodeURIComponent(pairs[k][0]) + "=" + encodeURIComponent(pairs[k][1])
    );
  }
  return encodedPairs;
}

export function buildRoProApiUrl(path, query) {
  var normalizedPath = normalizeRoProPath(path);
  if (normalizedPath == null) {
    return null;
  }
  var url = ROPRO_API_BASE_URL + "/" + normalizedPath;
  if (query == null || typeof query !== "object") {
    return url;
  }
  var queryParts = buildRoProQueryParts(query, false);
  if (queryParts.length > 0) {
    return url + "?" + queryParts.join("&");
  }
  return url;
}

export function buildRoProCanonicalQuery(query) {
  return buildRoProQueryParts(query, true).join("&");
}

export function utf8ToBytes(value) {
  return new TextEncoder().encode(String(value == null ? "" : value));
}

export function bytesToBase64Url(bytes) {
  var binary = "";
  for (var i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(value) {
  var normalized = String(value == null ? "" : value)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  var paddingLength = (4 - (normalized.length % 4)) % 4;
  normalized += "=".repeat(paddingLength);
  var binary = atob(normalized);
  var bytes = new Uint8Array(binary.length);
  for (var i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRoProUuid() {
  if (crypto && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  var bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    hex.push(bytes[i].toString(16).padStart(2, "0"));
  }
  return (
    hex.slice(0, 4).join("") +
    "-" +
    hex.slice(4, 6).join("") +
    "-" +
    hex.slice(6, 8).join("") +
    "-" +
    hex.slice(8, 10).join("") +
    "-" +
    hex.slice(10, 16).join("")
  );
}

export function generateRoProNonce() {
  var bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function canonicalizeRoProJsonValue(value) {
  if (value === null) {
    return null;
  }
  if (Array.isArray(value)) {
    var arrayResult = [];
    for (var i = 0; i < value.length; i++) {
      var normalizedArrayValue = canonicalizeRoProJsonValue(value[i]);
      arrayResult.push(
        typeof normalizedArrayValue === "undefined" ? null : normalizedArrayValue
      );
    }
    return arrayResult;
  }
  var valueType = typeof value;
  if (valueType === "string" || valueType === "boolean") {
    return value;
  }
  if (valueType === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (valueType === "object") {
    var keys = Object.keys(value).sort();
    var objectResult = {};
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      var normalizedObjectValue = canonicalizeRoProJsonValue(value[key]);
      if (typeof normalizedObjectValue !== "undefined") {
        objectResult[key] = normalizedObjectValue;
      }
    }
    return objectResult;
  }
  return undefined;
}

export function stableRoProJsonStringify(value) {
  var normalized = canonicalizeRoProJsonValue(value);
  if (typeof normalized === "undefined") {
    return "";
  }
  return JSON.stringify(normalized);
}

export function buildRoProRequestBody(requestConfig) {
  var config = requestConfig || {};
  if (config.bodyType === "form") {
    if (config.body == null || typeof config.body !== "object" || Array.isArray(config.body)) {
      return null;
    }
    var formData = new FormData();
    var formKeys = Object.keys(config.body);
    for (var i = 0; i < formKeys.length; i++) {
      var key = formKeys[i];
      var value = config.body[key];
      if (value == null) {
        continue;
      }
      formData.append(key, value);
    }
    return {
      fetchBody: formData,
      canonicalBody: stableRoProJsonStringify(config.body),
    };
  }
  if (config.bodyType === "wrap_json") {
    var wrappedFormData = new FormData();
    wrappedFormData.append("data", JSON.stringify(config.body));
    return {
      fetchBody: wrappedFormData,
      canonicalBody: stableRoProJsonStringify(config.body),
    };
  }
  if (config.bodyType === "json") {
    var rawBody =
      typeof config.body === "string" ? config.body : JSON.stringify(config.body);
    var canonicalBody = "";
    if (typeof config.body === "string") {
      try {
        canonicalBody = stableRoProJsonStringify(JSON.parse(config.body));
      } catch (e) {
        canonicalBody = config.body;
      }
    } else {
      canonicalBody = stableRoProJsonStringify(config.body);
    }
    return {
      fetchBody: rawBody,
      canonicalBody: canonicalBody,
    };
  }
  return {
    fetchBody: null,
    canonicalBody: "",
  };
}

export async function getRoProContractState() {
  if (bgState.roproContractStateCache != null) {
    return bgState.roproContractStateCache;
  }
  if (bgState.roproContractStatePromise != null) {
    return bgState.roproContractStatePromise;
  }
  bgState.roproContractStatePromise = (async function () {
    var installIdCreated = false;
    var installId = await getLocalStorage("rpContractInstallId");
    if (typeof installId !== "string" || installId.length === 0) {
      installId = generateRoProUuid();
      await setLocalStorage("rpContractInstallId", installId);
      installIdCreated = true;
      try {
        if (typeof globalThis.RoProBreadcrumbLogger !== "undefined"
            && typeof globalThis.RoProBreadcrumbLogger.breadcrumb === "function") {
          globalThis.RoProBreadcrumbLogger.breadcrumb("lifecycle", "install_id_created");
        }
      } catch (_) {
      }
    }

    var signingKey = await getLocalStorage("rpContractSigningKey");
    if (typeof signingKey !== "string" || signingKey.length === 0) {
      var signingKeyBytes = new Uint8Array(32);
      crypto.getRandomValues(signingKeyBytes);
      signingKey = bytesToBase64Url(signingKeyBytes);
      await setLocalStorage("rpContractSigningKey", signingKey);
      if (!installIdCreated && typeof RoProErrorLogger !== "undefined") {
        try {
          RoProErrorLogger.logError({
            code: "ERR-EX-5313",
            operation: "contract_state_regen_signing_key",
            message: "rpContractSigningKey missing — regenerated signingKey + keyId pair",
            impact: "contract_pair_reset",
          });
        } catch (_) {
        }
      }
    }

    var keyId = await getLocalStorage("rpContractKeyId");
    if (typeof keyId !== "string" || keyId.length === 0) {
      keyId = await sha256(signingKey);
      await setLocalStorage("rpContractKeyId", keyId);
      if (!installIdCreated && typeof RoProErrorLogger !== "undefined") {
        try {
          RoProErrorLogger.logError({
            code: "ERR-EX-5313",
            operation: "contract_state_regen_key_id",
            message: "rpContractKeyId missing — re-derived keyId from existing signingKey",
            impact: "contract_pair_reset",
          });
        } catch (_) {
        }
      }
    }

    var sessionToken = await getLocalStorage("rpContractSessionToken");
    if (typeof sessionToken !== "string" || sessionToken.length === 0) {
      sessionToken = "none";
    }

    var signingKeyBytes;
    try {
      signingKeyBytes = base64UrlToBytes(signingKey);
    } catch (e) {
      var regeneratedBytes = new Uint8Array(32);
      crypto.getRandomValues(regeneratedBytes);
      signingKey = bytesToBase64Url(regeneratedBytes);
      await setLocalStorage("rpContractSigningKey", signingKey);
      keyId = await sha256(signingKey);
      await setLocalStorage("rpContractKeyId", keyId);
      signingKeyBytes = regeneratedBytes;
      if (typeof RoProErrorLogger !== "undefined") {
        try {
          RoProErrorLogger.logError({
            code: "ERR-EX-5313",
            operation: "contract_state_regen_decode",
            message: "rpContractSigningKey base64 decode failed — regenerated pair",
            impact: "contract_pair_reset",
          });
        } catch (_) {
        }
      }
    }

    var cryptoKey = await crypto.subtle.importKey(
      "raw",
      signingKeyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    bgState.roproContractStateCache = {
      installId: installId,
      keyId: keyId,
      sessionToken: sessionToken,
      cryptoKey: cryptoKey,
    };
    bgState.roproContractStatePromise = null;
    return bgState.roproContractStateCache;
  })();
  return bgState.roproContractStatePromise;
}

export async function updateRoProSessionTokenFromResponse(response) {
  if (response == null || response.headers == null) {
    return;
  }
  var nextToken = response.headers.get("x-ropro-session-token");
  if (typeof nextToken !== "string" || nextToken.length === 0) {
    return;
  }
  var state = await getRoProContractState();
  if (state.sessionToken !== nextToken) {
    state.sessionToken = nextToken;
    await setLocalStorage("rpContractSessionToken", nextToken);
  }
}

export function parseRoProApiResponseText(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return text;
  }
}

export async function getRoProVerificationHeaders() {
  var userID = await resolveActiveVerificationUserId(
    normalizeVerificationDictionary(await getStorage("userVerification"))
  );
  var verificationDict = normalizeVerificationDictionary(await getStorage("userVerification"));
  var roproVerificationToken = "none";
  if (verificationDict != null && userID != null) {
    var verificationToken = findVerificationTokenForUser(verificationDict, userID);
    if (verificationToken != null) {
      roproVerificationToken = verificationToken;
    }
  }
  if (
    typeof roproVerificationToken !== "string" ||
    roproVerificationToken.length === 0
  ) {
    roproVerificationToken = "none";
  }
  var normalizedUserId =
    userID == null || userID === "" ? "none" : String(userID);
  return {
    "ropro-verification": roproVerificationToken,
    "ropro-id": normalizedUserId,
  };
}

export function hasValidRoProContractHeaders(headers) {
  for (var i = 0; i < ROPRO_CONTRACT_REQUIRED_HEADERS.length; i++) {
    var headerName = ROPRO_CONTRACT_REQUIRED_HEADERS[i];
    if (
      !Object.prototype.hasOwnProperty.call(headers, headerName) ||
      typeof headers[headerName] !== "string" ||
      headers[headerName].length === 0
    ) {
      return false;
    }
  }
  return true;
}

export async function buildRoProContractHeaders(operationName, method, path, query, canonicalBody) {
  var normalizedOperation = normalizeRoProString(operationName, 128);
  if (normalizedOperation == null) {
    normalizedOperation = "ropro_unknown_operation";
  }
  var normalizedMethod = String(method == null ? "POST" : method).toUpperCase();
  var normalizedPath = normalizeRoProPath(path);
  if (normalizedPath == null) {
    return null;
  }
  var canonicalQuery = buildRoProCanonicalQuery(query);
  var bodyHash = await sha256(String(canonicalBody == null ? "" : canonicalBody));
  var requestId = generateRoProUuid();
  var timestamp = String(Math.floor(Date.now() / 1000));
  var nonce = generateRoProNonce();
  var verificationHeaders = await getRoProVerificationHeaders();
  var state = await getRoProContractState();
  var sessionToken =
    typeof state.sessionToken === "string" && state.sessionToken.length > 0
      ? state.sessionToken
      : "none";

  var signaturePayload = [
    normalizedMethod,
    "/" + normalizedPath,
    canonicalQuery,
    bodyHash,
    normalizedOperation,
    state.installId,
    state.keyId,
    requestId,
    timestamp,
    nonce,
  ].join("\n");
  var signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    state.cryptoKey,
    utf8ToBytes(signaturePayload)
  );
  var signature = bytesToBase64Url(new Uint8Array(signatureBuffer));

  return {
    "ropro-id": String(verificationHeaders["ropro-id"]),
    "ropro-verification": String(verificationHeaders["ropro-verification"]),
    "x-ropro-auth-v": ROPRO_AUTH_VERSION,
    "x-ropro-operation": normalizedOperation,
    "x-ropro-install-id": String(state.installId),
    "x-ropro-key-id": String(state.keyId),
    "x-ropro-session-token": sessionToken,
    "x-ropro-request-id": requestId,
    "x-ropro-timestamp": timestamp,
    "x-ropro-nonce": nonce,
    "x-ropro-body-sha256": bodyHash,
    "x-ropro-signature": signature,
    "x-ropro-ext-version": chrome.runtime.getManifest().version || "unknown",
  };
}

export async function sendRoProApiRequest(operationName, operation, requestConfig) {
  var safeRequestConfig = requestConfig || {};
  var method =
    typeof operation.method === "string" && operation.method.length > 0
      ? operation.method
      : "POST";
  var normalizedPath = normalizeRoProPath(operation.path);
  if (normalizedPath == null) {
    throw new Error("Invalid RoPro operation path.");
  }
  var url = buildRoProApiUrl(normalizedPath, safeRequestConfig.query);
  if (url == null) {
    throw new Error("Unable to build RoPro request URL.");
  }
  var bodyConfig = buildRoProRequestBody(safeRequestConfig);
  if (bodyConfig == null) {
    throw new Error("Invalid RoPro request body.");
  }
  var contractHeaders = await buildRoProContractHeaders(
    operationName,
    method,
    normalizedPath,
    safeRequestConfig.query,
    bodyConfig.canonicalBody
  );
  if (contractHeaders == null || !hasValidRoProContractHeaders(contractHeaders)) {
    throw new Error("Invalid RoPro contract headers.");
  }
  if (safeRequestConfig.cacheHeaders) {
    contractHeaders["Cache-Control"] = "public, max-age=604800";
    contractHeaders.Pragma = "public, max-age=604800";
  }

  if (operation.requestHeaders) {
    var opHeaders = operation.requestHeaders;
    var headerKeys = Object.keys(opHeaders);
    for (var h = 0; h < headerKeys.length; h++) {
      if (!contractHeaders.hasOwnProperty(headerKeys[h])) {
        contractHeaders[headerKeys[h]] = opHeaders[headerKeys[h]];
      }
    }
  }

  if (operation && operation.requiresVerification !== false) {
    var verified = await isCurrentUserVerified();
    if (!verified) {
      try {
        if (
          typeof RoProErrorLogger !== "undefined" &&
          typeof RoProErrorLogger.logError === "function" &&
          bgState.roproSignedOut !== true
        ) {
          RoProErrorLogger.logError({
            code: "ERR-AU-4014",
            operation: operationName,
            message: "verification_required: sendRoProApiRequest short-circuited before network call",
            impact: "verification_required",
          });
        }
      } catch (e) {  }
      return { _roproError: true, code: "ERR-AU-4014", operation: operationName };
    }
  }

  var fetchOptions = {
    method: method,
    headers: contractHeaders,
    credentials: "include",
  };
  if (bodyConfig.fetchBody != null) {
    fetchOptions.body = bodyConfig.fetchBody;
  }

  var controller = new AbortController();
  fetchOptions.signal = controller.signal;
  var timeoutId = setTimeout(function () { controller.abort(); }, 20000);
  try {
    var response = await fetch(url, fetchOptions);
    clearTimeout(timeoutId);
    await updateRoProSessionTokenFromResponse(response);
    return { response: response, requestId: contractHeaders["x-ropro-request-id"] };
  } catch (e) {
    clearTimeout(timeoutId);
    try {
      if (e != null && typeof e === "object" && contractHeaders) {
        e.roproRequestId = contractHeaders["x-ropro-request-id"];
      }
    } catch (assignErr) {
    }
    throw e;
  }
}
