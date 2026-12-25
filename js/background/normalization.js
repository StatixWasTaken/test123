import { ROPRO_API_BASE_URL } from './contractState.js';
import { stripTags } from './social.js';

export function isRoProUrl(url) {
  return (
    typeof url === "string" &&
    (url.startsWith("https://ropro.io") ||
      url.startsWith(ROPRO_API_BASE_URL))
  );
}

export function normalizeRoProString(value, maxLength, options) {
  if (value == null) {
    return null;
  }
  var normalized = stripTags(String(value));
  if (normalized.length === 0) {
    if (options != null && options.allowEmpty === true) {
      return "";
    }
    return null;
  }
  if (Number.isFinite(maxLength) && maxLength > 0) {
    return normalized.slice(0, maxLength);
  }
  return normalized;
}

export function normalizeRoProInteger(value, options) {
  var parsed = parseInt(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  var opts = options || {};
  if (Number.isFinite(opts.min) && parsed < opts.min) {
    return null;
  }
  if (Number.isFinite(opts.max) && parsed > opts.max) {
    return null;
  }
  return parsed;
}

export function normalizeRoProNumericCsv(value, maxItems) {
  var parts = [];
  if (Array.isArray(value)) {
    parts = value;
  } else if (typeof value === "string") {
    parts = value.split(",");
  } else if (value != null) {
    parts = [value];
  }
  var normalized = [];
  var seen = {};
  for (var i = 0; i < parts.length; i++) {
    var numeric = normalizeRoProInteger(parts[i], { min: 1 });
    if (numeric == null) {
      continue;
    }
    var key = String(numeric);
    if (seen[key]) {
      continue;
    }
    seen[key] = true;
    normalized.push(key);
    if (Number.isFinite(maxItems) && normalized.length >= maxItems) {
      break;
    }
  }
  if (normalized.length === 0) {
    return null;
  }
  return normalized.join(",");
}

export function normalizeRoProTradeOfferItemIdsCsv(value, maxItems) {
  var parts = [];
  if (Array.isArray(value)) {
    parts = value;
  } else if (typeof value === "string") {
    parts = value.split(",");
  } else if (value != null) {
    parts = [value];
  }
  var normalized = [];
  var seen = {};
  for (var i = 0; i < parts.length; i++) {
    var numeric = parseInt(parts[i], 10);
    if (!Number.isFinite(numeric)) {
      continue;
    }
    var isAssetId = numeric >= 1;
    var isTradeTermToken = numeric <= -2 && numeric >= -9;
    if (!isAssetId && !isTradeTermToken) {
      continue;
    }
    var key = String(numeric);
    if (seen[key]) {
      continue;
    }
    seen[key] = true;
    normalized.push(key);
    if (Number.isFinite(maxItems) && normalized.length >= maxItems) {
      break;
    }
  }
  if (normalized.length === 0) {
    return null;
  }
  return normalized.join(",");
}

export function normalizeRoProOutfitThumbnail(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return String(value);
  }
  if (typeof value === "string" && /^\s*[1-9]\d*\s*$/.test(value)) {
    return String(parseInt(value, 10));
  }
  var normalized = normalizeRoProString(value, 2048);
  if (normalized == null) {
    return null;
  }
  try {
    var parsed = new URL(normalized);
    var protocol = parsed.protocol.toLowerCase();
    if (
      protocol === "https:" ||
      protocol === "chrome-extension:" ||
      protocol === "safari-web-extension:"
    ) {
      return parsed.toString();
    }
  } catch (e) {
    return null;
  }
  return null;
}

export function normalizeRoProTradeBotReqType(value) {
  var normalized = stripTags(String(value == null ? "" : value))
    .trim()
    .toLowerCase();
  if (
    normalized === "flagged" ||
    normalized === "suspected_tiers" ||
    normalized === "bit_sus" ||
    normalized === "kinda_sus" ||
    normalized === "pretty_sus" ||
    normalized === "mad_sus"
  ) {
    return normalized;
  }
  return null;
}

export function normalizeRoProFlagTraderReqType(value) {
  var normalized = stripTags(String(value == null ? "" : value))
    .trim()
    .toLowerCase();
  if (normalized === "1") {
    return "add";
  }
  if (normalized === "0") {
    return "remove";
  }
  if (normalized === "flag") {
    return "add";
  }
  if (normalized === "unflag") {
    return "remove";
  }
  if (normalized === "add" || normalized === "remove") {
    return normalized;
  }
  return null;
}

export function normalizeRoProTradeLogicOp(value) {
  var normalized = stripTags(String(value == null ? "" : value))
    .trim()
    .toLowerCase();
  if (
    normalized === "loss_threshold" ||
    normalized === "projected_inbounds" ||
    normalized === "invalid_inbounds" ||
    normalized === "filter_by_item"
  ) {
    return normalized;
  }
  return null;
}

export function normalizeRoProNumber(value, options) {
  var parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  var opts = options || {};
  if (Number.isFinite(opts.min) && parsed < opts.min) {
    return null;
  }
  if (Number.isFinite(opts.max) && parsed > opts.max) {
    return null;
  }
  return parsed;
}

export function normalizeRoProBoolean(value) {
  if (value === true || value === false) {
    return value;
  }
  if (value === 1 || value === "1") {
    return true;
  }
  if (value === 0 || value === "0") {
    return false;
  }
  if (typeof value !== "string") {
    return null;
  }
  var normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "yes" || normalized === "on") {
    return true;
  }
  if (normalized === "false" || normalized === "no" || normalized === "off") {
    return false;
  }
  return null;
}

export function normalizeRoProTradeOffersItemSide(value) {
  var normalized = stripTags(String(value == null ? "" : value))
    .trim()
    .toLowerCase();
  if (
    normalized === "offered" ||
    normalized === "offering" ||
    normalized === "offer"
  ) {
    return "offered";
  }
  if (
    normalized === "wanted" ||
    normalized === "wants" ||
    normalized === "want"
  ) {
    return "wanted";
  }
  if (normalized === "" || normalized === "either" || normalized === "any") {
    return "either";
  }
  return null;
}

export function normalizeRoProTradeOffersSort(value) {
  var normalized = stripTags(String(value == null ? "" : value))
    .trim()
    .toLowerCase();
  if (
    normalized === "oldest" ||
    normalized === "old" ||
    normalized === "asc" ||
    normalized === "oldest_first"
  ) {
    return "oldest";
  }
  if (
    normalized === "" ||
    normalized === "newest" ||
    normalized === "new" ||
    normalized === "desc" ||
    normalized === "newest_first"
  ) {
    return "newest";
  }
  return null;
}

export function normalizeRoProTimeZone(value) {
  var normalized = stripTags(String(value == null ? "" : value)).trim();
  if (normalized.length === 0) {
    return "local";
  }
  if (normalized.toLowerCase() === "local") {
    return "local";
  }
  if (normalized.toLowerCase() === "utc") {
    return "UTC";
  }
  if (!/^[A-Za-z0-9_+/-]{1,64}$/.test(normalized)) {
    return null;
  }
  try {
    Intl.DateTimeFormat("en-US", { timeZone: normalized }).format(new Date());
  } catch (e) {
    return null;
  }
  return normalized;
}
