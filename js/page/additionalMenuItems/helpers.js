function stripTags(s) {
	if (typeof s == "undefined") {
		return s
	}
	return s.replace(/(<([^>]+)>)/gi, "").replace(/</g, "").replace(/>/g, "").replace(/'/g, "").replace(/"/g, "").replace(/`/g, "");
}

function validateLicense() {
	chrome.runtime.sendMessage({greeting: "ValidateLicense"})
}

function fetchSetting(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSetting", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchVisualGate(gateKey) {
	return new Promise(resolve => {
		if (typeof roproApiAdapter != "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getVisualGatePromise == "function") {
			roproApiAdapter.getVisualGatePromise(gateKey).then(function(data) {
				resolve(data)
			}).catch(function(e) {
				catchAndLog('ERR-PG-5095', 'fetchVisualGate')(e);
				resolve(null)
			})
			return
		}
		chrome.runtime.sendMessage({greeting: "GetVisualGate", gateKey: gateKey}, function(data) {
			resolve(data)
		})
	})
}

function shouldShowTradeOffersMenuItem(tradeOffersGate) {
	if (tradeOffersGate == null || typeof tradeOffersGate != "object") {
		return false
	}
	if (
		typeof roproApiAdapter != "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateAllowed == "function"
	) {
		return roproApiAdapter.isVisualGateAllowed(tradeOffersGate)
	}
	return tradeOffersGate.allowed === true
}

function normalizeAlertDisplay(rawDisplay) {
	if (typeof rawDisplay != "string") {
		return "block"
	}
	var display = rawDisplay.trim().toLowerCase()
	if (display === "none" || display === "inline" || display === "inline-block" || display === "inline-flex" || display === "flex" || display === "grid" || display === "block") {
		return display
	}
	return "block"
}

function normalizeAlertText(rawText) {
	if (typeof rawText != "string") {
		return ""
	}
	return rawText
		.replace(/(<([^>]+)>)/gi, "")
		.replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
		.trim()
}

function normalizeAlertAction(rawAction) {
	return rawAction === "modal" ? "modal" : "link"
}

function normalizeAlertLink(rawUrl) {
	if (typeof rawUrl != "string") {
		return ""
	}
	var candidate = rawUrl.trim().slice(0, 2048)
	if (candidate.length == 0) {
		return ""
	}
	if (typeof roproApiAdapter !== "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeUpgradeUrl === "function") {
		var safeUpgradeUrl = roproApiAdapter.getSafeUpgradeUrl(candidate)
		if (typeof safeUpgradeUrl == "string" && safeUpgradeUrl.length > 0) {
			return safeUpgradeUrl
		}
	}
	try {
		var parsedUrl = new URL(candidate, window.location.origin)
		if (parsedUrl.protocol !== "https:") {
			return ""
		}
		var host = parsedUrl.hostname.toLowerCase()
		if (
			host === "ropro.io" ||
			host === "www.ropro.io" ||
			host.endsWith(".ropro.io") ||
			host === "roblox.com" ||
			host === "www.roblox.com" ||
			host.endsWith(".roblox.com") ||
			host === "chrome.google.com" ||
			host === "chromewebstore.google.com" ||
			host === "addons.mozilla.org" ||
			host === "microsoftedge.microsoft.com"
		) {
			return parsedUrl.href
		}
	} catch (_) {}
	return ""
}

function parseStoredAlertPayload(rawAlert) {
	if (typeof rawAlert != "string") {
		return null
	}
	var alertString = rawAlert.trim()
	if (alertString.length == 0) {
		return null
	}
	try {
		var parsedAlert = JSON.parse(alertString)
		if (parsedAlert != null && typeof parsedAlert == "object" && !Array.isArray(parsedAlert)) {
			var parsedMessage = normalizeAlertText(typeof parsedAlert.message == "string" ? parsedAlert.message : "")
			if (parsedMessage.length == 0) {
				return null
			}
			var parsedLink = normalizeAlertLink(parsedAlert.link)
			var parsedLinkText = normalizeAlertText(typeof parsedAlert.linkText == "string" ? parsedAlert.linkText : "")
			if (parsedLink.length == 0 || parsedLinkText.length == 0) {
				parsedLink = ""
				parsedLinkText = ""
			}
			return {
				display: normalizeAlertDisplay(parsedAlert.display),
				message: parsedMessage,
				link: parsedLink,
				linkText: parsedLinkText,
				action: normalizeAlertAction(parsedAlert.alertAction)
			}
		}
	} catch (_) {}
	var alertParts = alertString.split(";")
	var fallbackMessage = normalizeAlertText(alertParts.length > 1 ? alertParts.slice(1).join(";") : alertParts[0])
	if (fallbackMessage.length == 0) {
		return null
	}
	return {
		display: normalizeAlertDisplay(alertParts[0]),
		message: fallbackMessage,
		link: "",
		linkText: "",
		action: "link"
	}
}

function getStorage(key) {
	return new Promise(resolve => {
		chrome.storage.sync.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function getStorage_UniquelyNamedFunction(key) {
	return new Promise(resolve => {
		chrome.storage.sync.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function setStorage(key, value) {
	return new Promise(resolve => {
		chrome.storage.sync.set({[key]: value}, function(){
			resolve()
		})
	})
}

function getLocalStorage(key) {
	return new Promise(resolve => {
		chrome.storage.local.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function setLocalStorage(key, value) {
	return new Promise(resolve => {
		chrome.storage.local.set({[key]: value}, function(){
			resolve()
		})
	})
}

function getSyncStorage(key) {
	return new Promise(resolve => {
		chrome.storage.sync.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function setSyncStorage(key, value) {
	return new Promise(resolve => {
		chrome.storage.sync.set({[key]: value}, function(){
			if (chrome.runtime.lastError) {
				resolve(false)
			} else {
				resolve(true)
			}
		})
	})
}

function getUserId() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetUserID"},
			function(data) {
				resolve(data)
			}
		)
	})
}

function openOptions() {
	chrome.runtime.sendMessage({greeting: "OpenOptions"})
}

