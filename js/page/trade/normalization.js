var url_matches = [
	"/trades*",
	"/users/*"
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
	return roproApiAdapter.buildBrandedLoaderHtml(options)
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var fetchAngular = document.createElement('script');
fetchAngular.src = chrome.runtime.getURL('/js/page/fetchAngular.js');
(document.head||document.documentElement).appendChild(fetchAngular);
fetchAngular.onload = function() {
    fetchAngular.remove();
}

var tradeAssetRenderPollMaxAttempts = 12
var tradeAssetRenderPollDelayMs = 2000

function normalizeRobloxRenderUrlToken(rawRenderUrl) {
	var normalized = typeof rawRenderUrl === "string" ? stripTags(rawRenderUrl).trim() : ""
	if (normalized.length === 0) {
		return ""
	}
	if (normalized.charAt(0) === "?") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "&") {
		normalized = normalized.slice(1)
	}
	if (/^https?:\/\//i.test(normalized) || normalized.indexOf(".com/") !== -1) {
		try {
			var parsedRenderUrl = new URL(normalized)
			var isRbxcdnHost = parsedRenderUrl.hostname.toLowerCase().indexOf("rbxcdn.com") !== -1
			normalized = isRbxcdnHost
				? parsedRenderUrl.pathname || ""
				: parsedRenderUrl.search || ""
		} catch (e) {}
	}
	if (normalized.charAt(0) === "?") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "&") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "/") {
		normalized = normalized.slice(1)
	}
	return normalized
}

function fetchAssetsView(itemID) {
	return new Promise(resolve => {
		var attemptCount = 0
		var normalizedItemID = parseInt(itemID, 10)
		if (!Number.isFinite(normalizedItemID) || normalizedItemID <= 0) {
			resolve("")
			return
		}
		function getURL(itemID) {
			attemptCount++
			if (attemptCount > tradeAssetRenderPollMaxAttempts) {
				resolve("")
				return
			}
			var renderParameters = JSON.stringify({"avatarDefinition":{"assets":[{"id":itemID}],"bodyColors":{"headColor":"#F8F8F8","torsoColor":"#F8F8F8","leftArmColor":"#F8F8F8","rightArmColor":"#F8F8F8","leftLegColor":"#F8F8F8","rightLegColor":"#F8F8F8"},"playerAvatarType":{"playerAvatarType":"R15"},"scales":{"height":1,"width":1,"head":1,"depth":1,"proportion":0,"bodyType":0}},"thumbnailConfig":{"thumbnailId":3,"thumbnailType":"3d","size":"420x420"}})
			chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://avatar.roblox.com/v1/avatar/render", jsonData: renderParameters, rlSurface: "trade_render"},
				function(data) {
					if (itemID == tryOnItemID) {
						if (data == null) {
							resolve("")
						} else {
							if (data.state == "Completed") {
								resolve(normalizeRobloxRenderUrlToken(data.imageUrl))
							} else if (data.state == "Error" || data.state == "Failed") {
								resolve("")
							} else {
								setTimeout(function(){
									getURL(itemID)
								}, tradeAssetRenderPollDelayMs)
							}
						}
					} else {
						resolve("")
					}
				})
		}
		getURL(itemID)
	})
}

function fetchItems(idList) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_trade_backend", {ids: idList}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchItemMiniSearch(search) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_trade_item_search", {q: search},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchFlag(userId) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_fetch_flag", {userId: userId},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchFlagsBatch(userIds) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_fetch_flags", {userIds: userIds},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchTradeBotters(userIds, reqType) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_batch_flags", {reqType: reqType, userIds: userIds},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchTradeLogicDecision(operation, payload) {
	return new Promise(resolve => {
		var requestPayload = payload != null && typeof payload === "object" ? Object.assign({}, payload) : {}
		requestPayload.op = operation
		roproApiAdapter.request("ropro_trade_logic_backend", requestPayload,
			function(data) {
				resolve(data)
			}
		)
	})
}

function parseTradeLogicPayload(payload) {
	var parsedPayload = payload
	if (typeof parsedPayload == "string") {
		try {
			parsedPayload = JSON.parse(parsedPayload)
		} catch (e) {
			return {}
		}
	}
	if (parsedPayload == null || typeof parsedPayload !== "object") {
		return {}
	}
	return parsedPayload
}

function isTradeLogicErrorPayload(payload) {
	return typeof payload === "string" && payload.trim().toUpperCase() === "ERROR"
}

var tradePageVerificationRequired = false

function isTradePageVerificationRequired() {
	return tradePageVerificationRequired === true
}

function clearTradePageVerificationRequired() {
	tradePageVerificationRequired = false
}

function showTradePageVerificationNotice() {
	tradePageVerificationRequired = true
	var notice = document.getElementById('roproTradeVerificationNotice')
	if (notice == null) {
		var app = document.getElementById('trades-web-app')
		var host = app != null ? app.parentElement : null
		if (host == null || host.id !== 'content') {
			reportTradeAnchorMiss("trade_verification_notice_host", "ERR-PG-5201", "#content > #trades-web-app")
			return null
		}
		notice = document.createElement('div')
		notice.id = 'roproTradeVerificationNotice'
		notice.className = 'ropro-trade-verification-notice'
		host.insertBefore(notice, app)
	}
	return roproApiAdapter.showVerificationPrompt(notice, {
		surface: "trade_page",
		message: "Verify your RoPro user, then reload this page to see RoPro values and bot flags."
	})
}

function isTradeBotterPayloadUsable(payload) {
	var parsedPayload = payload
	if (typeof parsedPayload == "string") {
		try {
			parsedPayload = JSON.parse(parsedPayload)
		} catch (e) {
			return false
		}
	}
	return parsedPayload != null && typeof parsedPayload === "object"
}

function normalizeTradeLogicTradeIds(payload) {
	var parsedPayload = parseTradeLogicPayload(payload)
	var ids = []
	if (Array.isArray(parsedPayload.tradeIds)) {
		ids = parsedPayload.tradeIds
	} else if (Array.isArray(parsedPayload.ids)) {
		ids = parsedPayload.ids
	}
	var normalizedIds = []
	var seen = {}
	for (var i = 0; i < ids.length; i++) {
		var tradeId = parseInt(ids[i])
		if (!Number.isFinite(tradeId) || tradeId <= 0 || seen[String(tradeId)]) {
			continue
		}
		seen[String(tradeId)] = true
		normalizedIds.push(tradeId)
	}
	return normalizedIds
}

function normalizeTradeLogicLossSummary(payload) {
	var parsedPayload = parseTradeLogicPayload(payload)
	var summary = parsedPayload.summary != null && typeof parsedPayload.summary === "object" ? parsedPayload.summary : {}
	return {
		wins: Number.isFinite(parseInt(summary.wins)) ? parseInt(summary.wins) : 0,
		equal: Number.isFinite(parseInt(summary.equal)) ? parseInt(summary.equal) : 0,
		losses: Number.isFinite(parseInt(summary.losses)) ? parseInt(summary.losses) : 0,
		validLosses: Number.isFinite(parseInt(summary.validLosses)) ? parseInt(summary.validLosses) : 0
	}
}

function normalizeTradeLogicSkippedCount(payload) {
	var parsedPayload = parseTradeLogicPayload(payload)
	var skipped = parseInt(parsedPayload.skipped)
	if (!Number.isFinite(skipped) || skipped < 0) {
		return 0
	}
	return skipped
}

function normalizeTradeBotterIds(payload) {
	var parsedPayload = payload
	if (typeof parsedPayload == "string") {
		try {
			parsedPayload = JSON.parse(parsedPayload)
		} catch (e) {
			return []
		}
	}
	var list = null
	if (Array.isArray(parsedPayload)) {
		list = parsedPayload
	} else if (parsedPayload != null && typeof parsedPayload === "object") {
		var arrayKeys = ["ids", "users", "reported", "results", "data", "botters"]
		for (var i = 0; i < arrayKeys.length; i++) {
			var key = arrayKeys[i]
			if (Array.isArray(parsedPayload[key])) {
				list = parsedPayload[key]
				break
			}
		}
		if (list == null && parsedPayload.hasOwnProperty("data") && parsedPayload.data != null && typeof parsedPayload.data === "object") {
			var nestedData = normalizeTradeBotterIds(parsedPayload.data)
			if (nestedData.length > 0) {
				return nestedData
			}
		}
		if (list == null && typeof parsedPayload.ids === "string") {
			list = parsedPayload.ids.split(",")
		}
		if (list == null) {
			var objectKeys = Object.keys(parsedPayload)
			var numericKeyedObject = objectKeys.length > 0
			for (var j = 0; j < objectKeys.length; j++) {
				if (!/^[0-9]+$/.test(objectKeys[j])) {
					numericKeyedObject = false
					break
				}
			}
			if (numericKeyedObject) {
				var hasNonFlagIndicatorValue = false
				for (var k = 0; k < objectKeys.length; k++) {
					var objectValue = parsedPayload[objectKeys[k]]
					if (objectValue !== true && objectValue !== false && objectValue !== 1 && objectValue !== 0 && objectValue !== "1" && objectValue !== "0" && objectValue !== "true" && objectValue !== "false") {
						hasNonFlagIndicatorValue = true
						break
					}
				}
				if (hasNonFlagIndicatorValue) {
					list = objectKeys.map(function(key) {
						return parsedPayload[key]
					})
				} else {
					list = objectKeys.filter(function(key) {
						return parsedPayload[key] === true || parsedPayload[key] === 1 || parsedPayload[key] === "1" || parsedPayload[key] === "true"
					})
				}
			} else {
				list = objectKeys.filter(function(key) {
					return parsedPayload[key] === true || parsedPayload[key] === 1 || parsedPayload[key] === "1" || parsedPayload[key] === "true"
				})
			}
		}
	}
	if (list == null) {
		return []
	}
	var normalizedIds = []
	for (var k = 0; k < list.length; k++) {
		var value = list[k]
		if (value != null && typeof value === "object") {
			if (value.hasOwnProperty("reported")) {
				value = value.reported
			} else if (value.hasOwnProperty("userId")) {
				value = value.userId
			} else if (value.hasOwnProperty("id")) {
				value = value.id
			}
		}
		var normalizedValue = parseInt(value)
		if (Number.isFinite(normalizedValue)) {
			normalizedIds.push(normalizedValue)
		}
	}
	return normalizedIds
}

function normalizeTradeItemSearchResults(payload) {
	var parsedPayload = payload
	var parseDepth = 0
	while (typeof parsedPayload == "string") {
		if (parsedPayload.length == 0 || parsedPayload == "ERROR") {
			return []
		}
		if (parseDepth >= 2) {
			return []
		}
		try {
			parsedPayload = JSON.parse(parsedPayload)
			parseDepth++
		} catch (e) {
			return []
		}
	}
	var items = null
	if (Array.isArray(parsedPayload)) {
		items = parsedPayload
	} else if (parsedPayload != null && typeof parsedPayload === "object") {
		if (Array.isArray(parsedPayload.data)) {
			items = parsedPayload.data
		} else if (Array.isArray(parsedPayload.items)) {
			items = parsedPayload.items
		} else {
			var payloadKeys = Object.keys(parsedPayload)
			var numericKeys = []
			for (var i = 0; i < payloadKeys.length; i++) {
				if (/^[0-9]+$/.test(payloadKeys[i])) {
					numericKeys.push(payloadKeys[i])
				}
			}
			if (numericKeys.length > 0) {
				items = []
				for (var j = 0; j < numericKeys.length; j++) {
					var numericKey = numericKeys[j]
					var mapValue = parsedPayload[numericKey]
					var mapName = ""
					if (Array.isArray(mapValue) && mapValue.length > 0) {
						mapName = mapValue[0]
					} else if (mapValue != null && typeof mapValue === "object") {
						if (mapValue.name != null) {
							mapName = mapValue.name
						} else if (mapValue.itemName != null) {
							mapName = mapValue.itemName
						}
					}
					items.push({id: numericKey, name: mapName})
				}
			}
		}
	}
	if (items == null) {
		return []
	}
	var normalizedItems = []
	var addedItemIds = {}
	for (var i = 0; i < items.length; i++) {
		var item = items[i]
		var itemId = null
		var itemName = ""
		if (Array.isArray(item)) {
			itemId = parseInt(item.length > 0 ? item[0] : null)
			itemName = stripTags(String(item.length > 1 && item[1] != null ? item[1] : ""))
		} else if (item != null && typeof item === "object") {
			itemId = parseInt(item.id != null ? item.id : item.assetId)
			itemName = stripTags(String(item.name != null ? item.name : item.itemName))
		} else {
			continue
		}
		if (!Number.isFinite(itemId) || itemId <= 0 || addedItemIds[String(itemId)]) {
			continue
		}
		if (itemName.length == 0) {
			itemName = "Item #" + itemId
		}
		addedItemIds[String(itemId)] = true
		normalizedItems.push({id: itemId, name: itemName})
	}
	return normalizedItems
}

function resolveTradeOfferSides(trade, authenticatedUserId, allowCounterpartyFallback) {
	var allowFallback = allowCounterpartyFallback !== false
	if (trade == null || !Array.isArray(trade.offers) || trade.offers.length < 2) {
		return null
	}
	var offer0 = trade.offers[0]
	var offer1 = trade.offers[1]
	if (
		offer0 == null || offer1 == null ||
		offer0.user == null || offer1.user == null
	) {
		return null
	}
	var offer0UserId = parseInt(offer0.user.id)
	var offer1UserId = parseInt(offer1.user.id)
	var normalizedAuthUserId = parseInt(authenticatedUserId)
	if (Number.isFinite(normalizedAuthUserId) && normalizedAuthUserId > 0) {
		if (offer0UserId === normalizedAuthUserId) {
			return {mySide: offer0, theirSide: offer1, theirUser: offer1.user}
		}
		if (offer1UserId === normalizedAuthUserId) {
			return {mySide: offer1, theirSide: offer0, theirUser: offer0.user}
		}
		if (!allowFallback) {
			return null
		}
	} else if (!allowFallback) {
		return null
	}
	var counterpartyId = trade.user != null ? parseInt(trade.user.id) : null
	if (Number.isFinite(counterpartyId) && counterpartyId > 0) {
		if (offer0UserId === counterpartyId) {
			return {mySide: offer1, theirSide: offer0, theirUser: offer0.user}
		}
		if (offer1UserId === counterpartyId) {
			return {mySide: offer0, theirSide: offer1, theirUser: offer1.user}
		}
	}
	return null
}

function normalizeTradeUserAssetInstanceId(id) {
	if (id == null) {
		return null
	}
	var normalizedId = stripTags(String(id)).trim().toLowerCase()
	if (normalizedId.length == 0) {
		return null
	}
	if (/^\d+$/.test(normalizedId)) {
		var numericId = parseInt(normalizedId)
		if (Number.isFinite(numericId) && numericId > 0) {
			return String(numericId)
		}
		return null
	}
	if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalizedId)) {
		return normalizedId
	}
	return null
}

function getTradeUserAssetInstanceId(userAsset) {
	if (userAsset == null || typeof userAsset !== "object") {
		return null
	}
	var candidateSources = [
		userAsset.collectibleItemInstanceId,
		userAsset.userAssetId
	]
	for (var i = 0; i < candidateSources.length; i++) {
		var normalizedId = normalizeTradeUserAssetInstanceId(candidateSources[i])
		if (normalizedId != null) {
			return normalizedId
		}
	}
	return null
}

function buildTradeValidationInventoryPayload(userInventoryByUserId) {
	var payload = {}
	if (userInventoryByUserId == null || typeof userInventoryByUserId !== "object") {
		return payload
	}
	var userIds = Object.keys(userInventoryByUserId)
	for (var i = 0; i < userIds.length; i++) {
		var normalizedUserId = parseInt(userIds[i])
		if (!Number.isFinite(normalizedUserId) || normalizedUserId <= 0) {
			continue
		}
		var inventory = Array.isArray(userInventoryByUserId[userIds[i]]) ? userInventoryByUserId[userIds[i]] : []
		var instances = []
		for (var j = 0; j < inventory.length; j++) {
			var instanceId = getTradeUserAssetInstanceId(inventory[j])
			if (instanceId != null) {
				instances.push(instanceId)
			}
		}
		payload[String(normalizedUserId)] = instances
	}
	return payload
}

function getTradeUserAssetProjectedAssetId(userAsset) {
	if (userAsset == null || typeof userAsset !== "object") {
		return null
	}
	var candidateSources = [
		userAsset.itemTarget != null && typeof userAsset.itemTarget === "object" ? userAsset.itemTarget.targetId : null,
		userAsset.assetId
	]
	for (var i = 0; i < candidateSources.length; i++) {
		var normalizedId = parseInt(candidateSources[i])
		if (Number.isFinite(normalizedId) && normalizedId > 0) {
			return normalizedId
		}
	}
	return null
}

function getActiveTradeTab() {
	var tradeTabNames = ["Inbound", "Outbound", "Completed", "Inactive"]
	var defaultTradeTabName = "Inbound"
	var rawTabValue = null
	try {
		rawTabValue = new URLSearchParams(window.location.search).get("tab")
	} catch (e) {
		rawTabValue = null
	}
	if (typeof rawTabValue !== "string") {
		return defaultTradeTabName
	}
	var normalizedTabValue = rawTabValue.trim().toLowerCase()
	if (normalizedTabValue.length == 0) {
		return defaultTradeTabName
	}
	for (var i = 0; i < tradeTabNames.length; i++) {
		if (tradeTabNames[i].toLowerCase() === normalizedTabValue) {
			return tradeTabNames[i]
		}
	}
	return defaultTradeTabName
}

var tradeConfirmDialogClass = "foundation-web-dialog-content"
var tradeConfirmDialogCloseClass = "foundation-web-close-affordance"
var tradeConfirmDialogButtonIndex = {"Decline": 0, "Cancel": 1}
var tradeConfirmDialogButtonCount = 2
var tradeConfirmDialogButtonToken = {"Decline": "bg-action-emphasis", "Cancel": "bg-action-standard"}

function getTradeConfirmDialogActionButtons(dialog) {
	var all = dialog.getElementsByTagName("button")
	var actions = []
	for (var i = 0; i < all.length; i++) {
		if (all[i].classList != null && all[i].classList.contains(tradeConfirmDialogCloseClass)) {
			continue
		}
		actions.push(all[i])
	}
	return actions
}

function getTradeConfirmDialogButtonByToken(buttons, action) {
	var token = tradeConfirmDialogButtonToken[action]
	if (token == null) {
		return null
	}
	var matches = []
	for (var i = 0; i < buttons.length; i++) {
		if (buttons[i].classList != null && buttons[i].classList.contains(token)) {
			matches.push(buttons[i])
		}
	}
	return matches.length === 1 ? matches[0] : null
}

function getOpenTradeConfirmDialogs() {
	var dialogs = document.querySelectorAll('[role="dialog"]')
	var matches = []
	for (var i = 0; i < dialogs.length; i++) {
		var dialog = dialogs[i]
		var isConfirmDialog =
			(dialog.classList != null && dialog.classList.contains(tradeConfirmDialogClass)) ||
			dialog.getElementsByClassName(tradeConfirmDialogClass).length > 0
		if (!isConfirmDialog) {
			continue
		}
		if (dialog.getAttribute("data-state") === "closed") {
			continue
		}
		matches.push(dialog)
	}
	return matches
}

function getTradeConfirmDialogElement() {
	var matches = getOpenTradeConfirmDialogs()
	return matches.length === 1 ? matches[0] : null
}

function getTradeActionButtonText(button) {
	if (button == null || typeof button.textContent !== "string") {
		return ""
	}
	return button.textContent.replace(/\s+/g, " ").trim()
}

function clickTradeConfirmDialogButton(action, expectedLabel) {
	try {
		if (!Object.prototype.hasOwnProperty.call(tradeConfirmDialogButtonIndex, action)) {
			return false
		}
		if (typeof expectedLabel !== "string" || expectedLabel === "") {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_label")(new Error("no expected label for " + action))
			return false
		}
		var dialog = getTradeConfirmDialogElement()
		if (dialog == null) {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_missing")(new Error("confirm dialog not found"))
			return false
		}
		var buttons = getTradeConfirmDialogActionButtons(dialog)
		if (buttons.length !== tradeConfirmDialogButtonCount) {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_shape")(new Error("confirm dialog action button count " + buttons.length))
			return false
		}
		var button = getTradeConfirmDialogButtonByToken(buttons, action)
		if (button == null) {
			button = buttons[tradeConfirmDialogButtonIndex[action]]
		}
		if (button == null || typeof button.click !== "function") {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_button")(new Error("confirm dialog button missing for " + action))
			return false
		}
		if (getTradeActionButtonText(button) !== expectedLabel) {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_label")(new Error("confirm dialog label does not match for " + action))
			return false
		}
		button.click()
		return true
	} catch (e) {
		try {
			catchAndLog("ERR-PG-5161", "trade_confirm_dialog_click")(e)
		} catch (_e) {}
		return false
	}
}

function hasRoProMarker(element, markerName, markerValue) {
	if (element == null || typeof element.getAttribute !== "function") {
		return false
	}
	if (typeof markerName !== "string" || !/^[a-z0-9-]+$/.test(markerName)) {
		return false
	}
	return element.getAttribute("data-ropro-" + markerName) === (markerValue == null ? "1" : String(markerValue))
}

function setRoProMarker(element, markerName, markerValue) {
	if (element == null || typeof element.setAttribute !== "function") {
		return false
	}
	if (typeof markerName !== "string" || !/^[a-z0-9-]+$/.test(markerName)) {
		return false
	}
	element.setAttribute("data-ropro-" + markerName, markerValue == null ? "1" : String(markerValue))
	return true
}
