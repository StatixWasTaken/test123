
import './js/shared/networkBuffer.js';
import './js/shared/breadcrumbLogger.js';
import './js/shared/errorSnapshot.js';
import './js/shared/errorLogger.js';

import './js/shared/vendor/intl-messageformat.min.js';
import './js/shared/i18n.js';

import './js/background/debug.js';

import { registerMessageHandler } from './js/background/messageHandler.js';
import { registerAlarms } from './js/background/alarms.js';
import { initializeRoPro } from './js/background/settings.js';

registerMessageHandler();
registerAlarms();

RoProBreadcrumbLogger.breadcrumb('lifecycle', 'sw_loaded', { ts: Date.now() });

chrome.runtime.onInstalled.addListener(function (details) {
  RoProBreadcrumbLogger.breadcrumb('lifecycle', 'onInstalled', {
    reason: details.reason,
    previousVersion: details.previousVersion || ''
  });
});

chrome.runtime.onStartup.addListener(function () {
  RoProBreadcrumbLogger.breadcrumb('lifecycle', 'onStartup');
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (changeInfo.status !== 'loading') return;
  if (!tab.url) return;
  try {
    var parsed = new URL(tab.url);
    var host = parsed.hostname;
    if (!host.endsWith('.roblox.com') && host !== 'roblox.com' &&
        !host.endsWith('.ropro.io') && host !== 'ropro.io') return;
    RoProBreadcrumbLogger.breadcrumb('nav', 'committed', { url: parsed.origin + parsed.pathname });
  } catch (e) {  }
});

Promise.resolve()
  .then(function () {
    return initializeRoPro();
  })
  .catch(function (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({ code: "ERR-EX-5040", operation: "initializeRoPro", message: "Extension init failed: " + (e && e.message ? e.message : "unknown"), impact: "extension_init_failed" });
    }
  });
