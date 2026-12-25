
import { getLocalStorage, setLocalStorage, getCsrfTokenFromStorage } from './storage.js';
import { fetchTrades, fetchTrade, fetchValues, fetchPlayerThumbnails, cancelTrade, addCommas } from './trades.js';
import { loadSettings } from './featureGating.js';
import { recordRateLimit } from './rateLimitMonitor.js';
import { computeBackoffMs } from './robloxRetry.js';

function _fallbackEn(key, vars) {
  const v = vars || {};
  switch (key) {
    case "trade.notifier.title.inbound": return "Inbound Trade";
    case "trade.notifier.title.outbound": return "Outbound Trade";
    case "trade.notifier.title.completed": return "Completed Trade";
    case "trade.notifier.title.declined": return "Declined Trade";
    case "trade.notifier.body":
      return "Partner: " + v.name +
        "\nYour Value: " + addCommas(v.myValue) +
        "\nTheir Value: " + addCommas(v.theirValue);
    case "trade.notifier.result.win": return "Win: +" + addCommas(v.amount) + " Value";
    case "trade.notifier.result.equal": return "Equal: " + addCommas(v.amount) + " Value";
    case "trade.notifier.result.loss": return "Loss: " + addCommas(v.amount) + " Value";
    case "notification.button.open": return "Open";
    case "notification.button.cancel": return "Cancel";
    default: return key;
  }
}

function tSafe(key, vars) {
  try {
    if (typeof self !== "undefined" && self.I18n && typeof self.I18n.t === "function") {
      var result = self.I18n.t(key, vars || {});
      if (typeof result === "string" && result.length > 0 && result !== key) {
        return result;
      }
    }
  } catch (_e) {
  }
  return _fallbackEn(key, vars);
}

var inbounds = [];
export var inboundsCache = {};
var allPagesDone = false;

export function loadTrades(inboundCursor, tempArray) {
  fetch(
    "https://trades.roblox.com/v1/trades/Inbound?sortOrder=Asc&limit=100&cursor=" +
      inboundCursor
  )
    .then(async (response) => {
      if (response.ok) {
        var data = await response.json();
        return data;
      } else {
        if (response.status === 429) recordRateLimit("trade_notifier", undefined, "trades.roblox.com");
        throw new Error("Failed to fetch trades");
      }
    })
    .then((data) => {
      var done = false;
      for (var i = 0; i < data.data.length; i++) {
        if (!(data.data[i].id in inboundsCache)) {
          tempArray.push(data.data[i].id);
          inboundsCache[data.data[i].id] = null;
        } else {
          done = true;
          break;
        }
      }
      if (data.nextPageCursor != null && done == false) {
        loadTrades(data.nextPageCursor, tempArray);
      } else {
        inbounds = tempArray.concat(inbounds);
        allPagesDone = true;
        setTimeout(function () {
          loadTrades("", []);
        }, 61000);
      }
    })
    .catch((error) => {
      if (typeof RoProErrorLogger !== "undefined") {
        RoProErrorLogger.logError({ code: "ERR-EX-5020", operation: "loadTrades", message: "Inbound trades fetch failed: " + (error && error.message ? error.message : "unknown"), impact: "trade_notifier_degraded" });
      }
      setTimeout(function () {
        loadTrades(inboundCursor, tempArray);
      }, 61000);
    });
}

var tradesNotified = {};

export function getTrades() {
  return new Promise((resolve) => {
    async function doGet(resolve) {
      var lastTradeCheck = await getLocalStorage("lastTradeCheck");
      var initialCheck =
        !lastTradeCheck ||
        lastTradeCheck + 1000 * 60 * 5 < new Date().getTime();
      var limit = initialCheck ? 25 : 10;
      var hideDeclinedNotifications = await loadSettings(
        "hideDeclinedNotifications"
      );
      var sectionRequests = [
        fetchTrades("inbound", limit),
        fetchTrades("outbound", limit),
        fetchTrades("completed", limit),
      ];
      if (!hideDeclinedNotifications) {
        sectionRequests.push(fetchTrades("inactive", limit));
      }
      try {
        var sections = await Promise.all(sectionRequests);
      } catch (e) {
        console.warn("getTrades: section fetch failed:", e && e.message ? e.message : e);
        resolve();
        return;
      }
      var tradesList = await getLocalStorage("tradesList");
      if (typeof tradesList == "undefined" || initialCheck) {
        tradesList = {
          inboundTrades: {},
          outboundTrades: {},
          completedTrades: {},
          inactiveTrades: {},
        };
      }
      var storageNames = [
        "inboundTrades",
        "outboundTrades",
        "completedTrades",
        "inactiveTrades",
      ];
      var newTrades = [];
      for (var i = 0; i < sections.length; i++) {
        var section = sections[i];
        if ("data" in section && section.data.length > 0) {
          var store = tradesList[storageNames[i]];
          var tradeIds = [];
          for (var j = 0; j < section.data.length; j++) {
            tradeIds.push(section.data[j]["id"]);
          }
          for (var j = 0; j < tradeIds.length; j++) {
            var tradeId = tradeIds[j];
            if (!(tradeId in store)) {
              tradesList[storageNames[i]][tradeId] = true;
              newTrades.push({ [tradeId]: storageNames[i] });
            }
          }
        }
      }
      if (newTrades.length > 0) {
        if (!initialCheck) {
          await setLocalStorage("tradesList", tradesList);
          if (newTrades.length < 9) {
            await notifyTrades(newTrades);
          }
        } else {
          await setLocalStorage("tradesList", tradesList);
        }
      }
      await setLocalStorage("lastTradeCheck", new Date().getTime());
      resolve();
    }
    doGet(resolve);
  });
}

export function normalizeTradeListType(tradeType) {
  if (typeof tradeType !== "string") {
    return null;
  }
  var normalized = tradeType.trim().toLowerCase();
  if (
    normalized === "inbound" ||
    normalized === "outbound" ||
    normalized === "completed" ||
    normalized === "inactive"
  ) {
    return normalized;
  }
  return null;
}

var TRADE_LIST_READ_MAX_TRIES = 5;
var TRADE_LIST_READ_BACKOFF = { base: 31000, max: 248000, curve: "exp", jitter: 250 };

function getTradeListRetryDelayMs(failedTries) {
  if (failedTries >= TRADE_LIST_READ_MAX_TRIES) {
    return null;
  }
  return computeBackoffMs(failedTries, TRADE_LIST_READ_BACKOFF);
}

export function loadTradesType(tradeType) {
  return new Promise((resolve) => {
    var normalizedTradeType = normalizeTradeListType(tradeType);
    if (normalizedTradeType == null) {
      resolve([]);
      return;
    }
    function doLoad(tradeCursor, tempArray, failedTries) {
      fetch(
        "https://trades.roblox.com/v1/trades/" +
          normalizedTradeType +
          "?sortOrder=Asc&limit=100&cursor=" +
          tradeCursor
      )
        .then(async (response) => {
          if (response.ok) {
            var data = await response.json();
            return data;
          } else {
            throw new Error("Failed to fetch trades");
          }
        })
        .then((data) => {
          for (var i = 0; i < data.data.length; i++) {
            tempArray.push([data.data[i].id, data.data[i].user.id]);
          }
          if (data.nextPageCursor != null) {
            doLoad(data.nextPageCursor, tempArray, 0);
          } else {
            resolve(tempArray);
          }
        })
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-EX-5021", operation: "loadTradesType", message: "loadTradesType fetch failed: " + (e && e.message ? e.message : "unknown"), impact: "trade_notifier_degraded" });
          }
          var retryDelayMs = getTradeListRetryDelayMs(failedTries + 1);
          if (retryDelayMs == null) {
            resolve(null);
            return;
          }
          setTimeout(function () {
            doLoad(tradeCursor, tempArray, failedTries + 1);
          }, retryDelayMs);
        });
    }
    doLoad("", [], 0);
  });
}

export function loadTradesData(tradeType) {
  return new Promise((resolve) => {
    var normalizedTradeType = normalizeTradeListType(tradeType);
    if (normalizedTradeType == null) {
      resolve([]);
      return;
    }
    function doLoad(tradeCursor, tempArray, failedTries) {
      fetch(
        "https://trades.roblox.com/v1/trades/" +
          normalizedTradeType +
          "?sortOrder=Asc&limit=100&cursor=" +
          tradeCursor
      )
        .then(async (response) => {
          if (response.ok) {
            var data = await response.json();
            return data;
          } else {
            throw new Error("Failed to fetch trades");
          }
        })
        .then((data) => {
          for (var i = 0; i < data.data.length; i++) {
            tempArray.push(data.data[i]);
          }
          if (data.nextPageCursor != null) {
            doLoad(data.nextPageCursor, tempArray, 0);
          } else {
            resolve(tempArray);
          }
        })
        .catch(function (e) {
          if (typeof RoProErrorLogger !== "undefined") {
            RoProErrorLogger.logError({ code: "ERR-EX-5022", operation: "loadTradesData", message: "loadTradesData fetch failed: " + (e && e.message ? e.message : "unknown"), impact: "trade_notifier_degraded" });
          }
          var retryDelayMs = getTradeListRetryDelayMs(failedTries + 1);
          if (retryDelayMs == null) {
            resolve(null);
            return;
          }
          setTimeout(function () {
            doLoad(tradeCursor, tempArray, failedTries + 1);
          }, retryDelayMs);
        });
    }
    doLoad("", [], 0);
  });
}

var notifications = {};


export function createNotification(notificationId, options) {
  return new Promise((resolve) => {
    chrome.notifications.create(notificationId, options, function () {
      resolve();
    });
  });
}

export function normalizeTradeLossValue(value) {
  var normalizedValue = parseInt(value);
  if (!Number.isFinite(normalizedValue)) {
    return null;
  }
  return normalizedValue;
}

export function getTradeLossRatio(myValue, theirValue) {
  var normalizedMyValue = normalizeTradeLossValue(myValue);
  var normalizedTheirValue = normalizeTradeLossValue(theirValue);
  if (!Number.isFinite(normalizedMyValue) || !Number.isFinite(normalizedTheirValue)) {
    return null;
  }
  if (normalizedMyValue <= normalizedTheirValue) {
    return 0;
  }
  if (normalizedMyValue <= 0) {
    return null;
  }
  return ((normalizedMyValue - normalizedTheirValue) / normalizedMyValue) * 100;
}

export async function notifyTrades(trades) {
  for (var i = 0; i < trades.length; i++) {
    var trade = trades[i];
    var tradeId = Object.keys(trade)[0];
    var tradeType = trade[tradeId];
    if (!(tradeId + "_" + tradeType in tradesNotified)) {
      tradesNotified[tradeId + "_" + tradeType] = true;
      var context = "";
      switch (tradeType) {
        case "inboundTrades":
          context = "Trade Inbound";
          break;
        case "outboundTrades":
          context = "Trade Outbound";
          break;
        case "completedTrades":
          context = "Trade Completed";
          break;
        case "inactiveTrades":
          context = "Trade Declined";
          break;
      }
      trade = await fetchTrade(tradeId);
      var valuationResponse = await fetchValues([trade]);
      var values = Array.isArray(valuationResponse) ? valuationResponse[0] : null;
      if (values == null || typeof values !== "object") {
        continue;
      }
      var myName = values["us"];
      var theirName = values["them"];
      if (
        typeof myName !== "string" ||
        myName.length === 0 ||
        typeof theirName !== "string" ||
        theirName.length === 0
      ) {
        continue;
      }
      var myValue = normalizeTradeLossValue(values[myName]);
      var theirValue = normalizeTradeLossValue(values[theirName]);
      if (!Number.isFinite(myValue)) {
        myValue = 0;
      }
      if (!Number.isFinite(theirValue)) {
        theirValue = 0;
      }
      var compare = theirValue - myValue;
      var lossRatio = getTradeLossRatio(myValue, theirValue);
      if (
        context == "Trade Inbound" &&
        (await loadSettings("autoDecline")) &&
        lossRatio != null &&
        lossRatio >= (await loadSettings("declineThreshold"))
      ) {
        cancelTrade(tradeId, await getCsrfTokenFromStorage());
      }
      if (
        context == "Trade Outbound" &&
        (await loadSettings("tradeProtection")) &&
        lossRatio != null &&
        lossRatio >= (await loadSettings("cancelThreshold"))
      ) {
        cancelTrade(tradeId, await getCsrfTokenFromStorage());
      }
      if (await loadSettings("tradeNotifier")) {
        try {
          if (typeof self !== 'undefined' && self.I18n && self.I18n.ready) {
            await self.I18n.ready;
          }
        } catch (_e) {
        }
        var titleText = "";
        var buttons = [];
        switch (tradeType) {
          case "inboundTrades":
            titleText = tSafe("trade.notifier.title.inbound");
            buttons = [{ title: tSafe("notification.button.open") }];
            break;
          case "outboundTrades":
            titleText = tSafe("trade.notifier.title.outbound");
            buttons = [
              { title: tSafe("notification.button.open") },
              { title: tSafe("notification.button.cancel") },
            ];
            break;
          case "completedTrades":
            titleText = tSafe("trade.notifier.title.completed");
            buttons = [{ title: tSafe("notification.button.open") }];
            break;
          case "inactiveTrades":
            titleText = tSafe("trade.notifier.title.declined");
            buttons = [{ title: tSafe("notification.button.open") }];
            break;
        }
        var resultKey = "trade.notifier.result.win";
        if (compare > 0) {
          resultKey = "trade.notifier.result.win";
        } else if (compare == 0) {
          resultKey = "trade.notifier.result.equal";
        } else if (compare < 0) {
          resultKey = "trade.notifier.result.loss";
        }
        var thumbnail;
        try {
          thumbnail = await fetchPlayerThumbnails([trade.user.id]);
        } catch (e) {
          console.warn("notifyTrades: fetchPlayerThumbnails failed:", e && e.message ? e.message : e);
          continue;
        }
        var options = {
          type: "basic",
          title: titleText,
          iconUrl:
            (thumbnail && thumbnail.data && thumbnail.data[0] && thumbnail.data[0].imageUrl) ||
            chrome.runtime.getURL("icon128.png"),
          buttons: buttons,
          priority: 2,
          message: tSafe("trade.notifier.body", {
            name: theirName,
            myValue: myValue,
            theirValue: theirValue,
          }),
          contextMessage: tSafe(resultKey, { amount: compare }),
          eventTime: Date.now(),
        };
        var notificationId = Math.floor(Math.random() * 10000000).toString();
        notifications[notificationId] = {
          type: "trade",
          tradeType: tradeType,
          tradeid: tradeId,
          buttons: buttons,
        };
        if (
          context != "Trade Declined" ||
          (await loadSettings("hideDeclinedNotifications")) == false
        ) {
          await createNotification(notificationId, options);
        }
      }
    }
  }
}

export const tradeNotifierCheck = async () => {
  if (
    (await loadSettings("tradeNotifier")) ||
    (await loadSettings("autoDecline")) ||
    (await loadSettings("tradeProtection"))
  ) {
    await getTrades();
  }
};

export async function notificationButtonClicked(notificationId, buttonIndex) {
  var notification = notifications[notificationId];
  if (notification["type"] == "trade") {
    if (notification["tradeType"] == "inboundTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Inbound" });
    } else if (notification["tradeType"] == "outboundTrades") {
      if (buttonIndex == 0) {
        chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Outbound" });
      } else if (buttonIndex == 1) {
        cancelTrade(notification["tradeid"], await getCsrfTokenFromStorage());
      }
    } else if (notification["tradeType"] == "completedTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Completed" });
    } else if (notification["tradeType"] == "inactiveTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Inactive" });
    }
  }
}

export function notificationClicked(notificationId) {
  var notification = notifications[notificationId];
  if (notification["type"] == "trade") {
    if (notification["tradeType"] == "inboundTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Inbound" });
    } else if (notification["tradeType"] == "outboundTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Outbound" });
    } else if (notification["tradeType"] == "completedTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Completed" });
    } else if (notification["tradeType"] == "inactiveTrades") {
      chrome.tabs.create({ url: "https://www.roblox.com/trades?tab=Inactive" });
    }
  } else if (notification["type"] == "wishlist") {
    chrome.tabs.create({
      url:
        "https://www.roblox.com/catalog/" +
        parseInt(notification["itemId"]) +
        "/",
    });
  }
}

chrome.notifications.onClicked.addListener(notificationClicked);

chrome.notifications.onButtonClicked.addListener(notificationButtonClicked);
