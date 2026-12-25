
var tradeBotFlagCache = {}
var tradeBotSuspectedTierCache = {}
var tradeBotSuspectedTierPendingIds = new Set()
var tradeBotSuspectedTierRequestInFlight = false
var tradeBotSuspectedTierCooldownUntil = 0
var tradeBotSuspectedTierCacheTtlMs = 6 * 60 * 60 * 1000
var tradeBotSuspectedTierBatchSize = 150
var tradeBotSuspectedTierCooldownMs = 90 * 1000

function normalizeTradeUserId(value) {
	var normalizedValue = parseInt(value)
	if (!Number.isFinite(normalizedValue) || normalizedValue <= 0) {
		return null
	}
	return normalizedValue
}

function setTradeBotFlagCache(userId, flagged) {
	var normalizedUserId = normalizeTradeUserId(userId)
	if (normalizedUserId == null) {
		return
	}
	if (flagged) {
		tradeBotFlagCache[String(normalizedUserId)] = true
	} else {
		delete tradeBotFlagCache[String(normalizedUserId)]
	}
}

function cacheTradeBotFlagBatch(userIds, flaggedUserIds) {
	var flaggedLookup = {}
	for (var i = 0; i < flaggedUserIds.length; i++) {
		var flaggedUserId = normalizeTradeUserId(flaggedUserIds[i])
		if (flaggedUserId != null) {
			flaggedLookup[String(flaggedUserId)] = true
		}
	}
	for (var j = 0; j < userIds.length; j++) {
		var userId = normalizeTradeUserId(userIds[j])
		if (userId == null) {
			continue
		}
		setTradeBotFlagCache(userId, flaggedLookup[String(userId)] === true)
	}
}

function getTradeRowThumbnailNode(tradeRowNode) {
	if (tradeRowNode == null) {
		return null
	}
	var thumbnailContainer = tradeRowNode.getElementsByClassName('thumbnail-2d-container')[0]
	if (typeof thumbnailContainer == "undefined") {
		return null
	}
	var thumbnail = thumbnailContainer.getElementsByTagName('img')[0]
	if (typeof thumbnail == "undefined") {
		return null
	}
	return thumbnail
}

function getTradeRowUserId(tradeRowNode) {
	if (tradeRowNode == null) {
		return null
	}
	var tradeUserLinkElement = tradeRowNode.getElementsByClassName('avatar-card-link')[0]
	if (typeof tradeUserLinkElement == "undefined" || typeof tradeUserLinkElement.href !== "string") {
		return null
	}
	if (tradeUserLinkElement.href.indexOf("/users/") == -1) {
		return null
	}
	return normalizeTradeUserId(tradeUserLinkElement.href.split("/users/")[1].split("/")[0])
}

function normalizeTradeBotSuspectedTier(value) {
	var normalizedTier = stripTags(String(value == null ? "" : value)).trim().toLowerCase()
	if (normalizedTier === "bit_sus" || normalizedTier === "kinda_sus" || normalizedTier === "pretty_sus" || normalizedTier === "mad_sus") {
		return normalizedTier
	}
	return null
}

function normalizeTradeBotSuspectedTierMap(payload) {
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
	if (parsedPayload.hasOwnProperty("data") && parsedPayload.data != null && typeof parsedPayload.data === "object" && !Array.isArray(parsedPayload.data)) {
		parsedPayload = parsedPayload.data
	}
	if (Array.isArray(parsedPayload)) {
		return {}
	}
	var tierLookup = {}
	var keys = Object.keys(parsedPayload)
	for (var i = 0; i < keys.length; i++) {
		var rawUserId = keys[i]
		var normalizedUserId = normalizeTradeUserId(rawUserId)
		var tierValue = parsedPayload[rawUserId]
		if (tierValue != null && typeof tierValue === "object") {
			var tierObject = tierValue
			if (normalizedUserId == null) {
				normalizedUserId = normalizeTradeUserId(tierObject.userId != null ? tierObject.userId : (tierObject.reported != null ? tierObject.reported : tierObject.id))
			}
			if (tierObject.hasOwnProperty("tier")) {
				tierValue = tierObject.tier
			} else if (tierObject.hasOwnProperty("level")) {
				tierValue = tierObject.level
			}
		}
		if (normalizedUserId == null) {
			continue
		}
		var normalizedTier = normalizeTradeBotSuspectedTier(tierValue)
		if (normalizedTier != null) {
			tierLookup[String(normalizedUserId)] = normalizedTier
		}
	}
	return tierLookup
}

function getTradeBotSuspectedTierResponseStatus(payload) {
	if (typeof payload === "number" && Number.isFinite(payload)) {
		return parseInt(payload)
	}
	if (typeof payload === "string" && /^[0-9]{3}$/.test(payload.trim())) {
		return parseInt(payload.trim())
	}
	if (payload != null && typeof payload === "object" && payload.hasOwnProperty("status")) {
		var normalizedStatus = parseInt(payload.status)
		if (Number.isFinite(normalizedStatus)) {
			return normalizedStatus
		}
	}
	return null
}

function getTradeBotSuspectedTierCacheEntry(userId) {
	var normalizedUserId = normalizeTradeUserId(userId)
	if (normalizedUserId == null) {
		return null
	}
	var cacheKey = String(normalizedUserId)
	var cacheEntry = tradeBotSuspectedTierCache[cacheKey]
	if (cacheEntry == null || typeof cacheEntry !== "object") {
		return null
	}
	var expiresAt = Number.isFinite(cacheEntry.expiresAt) ? cacheEntry.expiresAt : 0
	if (expiresAt > 0 && expiresAt <= new Date().getTime()) {
		delete tradeBotSuspectedTierCache[cacheKey]
		return null
	}
	return cacheEntry
}

function setTradeBotSuspectedTierCacheEntry(userId, tierName) {
	var normalizedUserId = normalizeTradeUserId(userId)
	if (normalizedUserId == null) {
		return
	}
	tradeBotSuspectedTierCache[String(normalizedUserId)] = {
		tier: normalizeTradeBotSuspectedTier(tierName),
		expiresAt: new Date().getTime() + tradeBotSuspectedTierCacheTtlMs
	}
}

function clearTradeBotSuspectedTierCaches() {
	tradeBotSuspectedTierCache = {}
	tradeBotSuspectedTierPendingIds.clear()
	tradeBotSuspectedTierCooldownUntil = 0
}

function getTradeBotSuspectedBadgeLabel(tierName) {
	if (tierName === "mad_sus") {
		return "Mad Sus Bot"
	}
	if (tierName === "pretty_sus") {
		return "Pretty Sus Bot"
	}
	if (tierName === "kinda_sus") {
		return "Kinda Sus Bot"
	}
	if (tierName === "bit_sus") {
		return "Bit Sus Bot"
	}
	return null
}

function getTradeBotSuspectedBadgeStyles(tierName) {
	if (tierName === "mad_sus") {
		return {backgroundColor: "#5F1A1A", borderColor: "#AA4949", color: "#FFD6D6"}
	}
	if (tierName === "pretty_sus") {
		return {backgroundColor: "#6F2B22", borderColor: "#B65C4D", color: "#FFD8D0"}
	}
	if (tierName === "kinda_sus") {
		return {backgroundColor: "#6A3A1F", borderColor: "#B1784D", color: "#FFE2C7"}
	}
	return {backgroundColor: "#4F4421", borderColor: "#99884B", color: "#FFF0C4"}
}

function getTradeRowNameElement(tradeRowNode) {
	if (tradeRowNode == null || typeof tradeRowNode.getElementsByClassName !== "function") {
		return null
	}
	var rowName = tradeRowNode.getElementsByClassName('text-lead')[0]
	if (typeof rowName === "undefined") {
		return null
	}
	return rowName
}

function getTradeRowQuickActionBadgeContainer(tradeRowNode) {
	if (tradeRowNode == null || typeof tradeRowNode.getElementsByClassName !== "function") {
		return null
	}
	var quickDeclineButton = tradeRowNode.getElementsByClassName('ropro-quick-decline')[0]
	if (typeof quickDeclineButton !== "undefined" && quickDeclineButton != null && quickDeclineButton.parentNode != null) {
		return quickDeclineButton.parentNode
	}
	var quickCancelButton = tradeRowNode.getElementsByClassName('ropro-quick-cancel')[0]
	if (typeof quickCancelButton !== "undefined" && quickCancelButton != null && quickCancelButton.parentNode != null) {
		return quickCancelButton.parentNode
	}
	return null
}

function getTradeRowStatusBadgeContainer(tradeRowNode) {
	if (tradeRowNode == null || typeof tradeRowNode.querySelector !== "function") {
		return null
	}
	return tradeRowNode.querySelector('.text-date-hint:not(.trade-sent-date)')
}

function isTradeOpenStatusText(statusText) {
	if (typeof statusText !== "string") {
		return false
	}
	return statusText.trim().indexOf("Open") === 0
}

function isTradeHintOpenStatus(hintNode) {
	if (hintNode == null) {
		return false
	}
	if (typeof hintNode.closest === "function") {
		var tradeRow = hintNode.closest('.trade-row')
		if (tradeRow != null) {
			var stampedStatus = tradeRow.getAttribute('data-ropro-trade-status')
			if (typeof stampedStatus === "string" && stampedStatus.length > 0) {
				return stampedStatus === "Open"
			}
		}
	}
	return isTradeOpenStatusText(stripTags(hintNode.innerHTML))
}

var tradeQuickActionDialogPollIntervalMs = 50
var tradeQuickActionDialogPollAttempts = 20
var tradeDetailEmphasisButtonClass = "bg-action-emphasis"
var tradeQuickActionGeneration = 0
var hasTradeQuickActionInputListener = false

function getTradeDetailDeclineButton(isInboundTrade) {
	var buttonRow = document.getElementsByClassName('trade-buttons')[0]
	if (buttonRow == null) {
		return null
	}
	var buttons = buttonRow.getElementsByTagName('button')
	var hasExpectedCount = isInboundTrade === true
		? buttons.length === 2 || buttons.length === 3
		: buttons.length === 1
	if (!hasExpectedCount) {
		return null
	}
	var declineButton = buttons[buttons.length - 1]
	if (declineButton.disabled === true || declineButton.classList.contains(tradeDetailEmphasisButtonClass)) {
		return null
	}
	return declineButton
}

function endTradeQuickActionOnUserInput(event) {
	if (event != null && event.isTrusted === true) {
		tradeQuickActionGeneration += 1
	}
}

function ensureTradeQuickActionInputListener() {
	if (hasTradeQuickActionInputListener) {
		return
	}
	hasTradeQuickActionInputListener = true
	document.addEventListener("pointerdown", endTradeQuickActionOnUserInput, true)
	document.addEventListener("keydown", endTradeQuickActionOnUserInput, true)
}

function refreshTradeQuickActionRowStamps() {
	if (typeof fetchTradeRows === "function") {
		fetchTradeRows()
	}
}

function getTradeQuickActionRowTradeId(tradeRow) {
	var tradeId = tradeRow != null && typeof tradeRow.getAttribute === "function" ? tradeRow.getAttribute('data-ropro-trade-id') : null
	return typeof tradeId === "string" && /^[1-9][0-9]{0,19}$/.test(tradeId) ? tradeId : null
}

function isTradeQuickActionRowSelected(tradeRow, tradeId) {
	return tradeRow != null
		&& tradeRow.isConnected === true
		&& tradeRow.classList.contains('selected')
		&& getTradeQuickActionRowTradeId(tradeRow) === tradeId
}

function confirmTradeQuickActionDialog(attemptsLeft, quickAction) {
	if (quickAction.generation !== tradeQuickActionGeneration) {
		console.warn("RoPro quick action stopped: the user acted on the page")
		return
	}
	if (getTradeConfirmDialogElement() != null) {
		refreshTradeQuickActionRowStamps()
		if (!isTradeQuickActionRowSelected(quickAction.tradeRow, quickAction.tradeId)) {
			catchAndLog("ERR-PG-5174", "trade_quick_action_row_select")(new Error("trade row not selected at confirm"))
			return
		}
		clickTradeConfirmDialogButton("Decline", quickAction.declineLabel)
		return
	}
	if (attemptsLeft <= 0) {
		catchAndLog("ERR-PG-5175", "trade_quick_action_dialog")(new Error("confirm dialog did not open"))
		return
	}
	setTimeout(function() {
		confirmTradeQuickActionDialog(attemptsLeft - 1, quickAction)
	}, tradeQuickActionDialogPollIntervalMs)
}

function runTradeQuickAction(quickActionButton, isInboundTrade) {
	var tradeRow = quickActionButton != null && typeof quickActionButton.closest === "function" ? quickActionButton.closest('.trade-row') : null
	var rowContainer = tradeRow != null ? tradeRow.getElementsByClassName('trade-row-container')[0] : null
	if (rowContainer == null) {
		catchAndLog("ERR-PG-5174", "trade_quick_action_row")(new Error("trade row container not found"))
		return
	}
	if (getOpenTradeConfirmDialogs().length > 0) {
		catchAndLog("ERR-PG-5161", "trade_quick_action_dialog_already_open")(new Error("a trade dialog is already open"))
		return
	}
	refreshTradeQuickActionRowStamps()
	var tradeId = getTradeQuickActionRowTradeId(tradeRow)
	if (tradeId == null) {
		catchAndLog("ERR-PG-5174", "trade_quick_action_row_id")(new Error("trade row has no trade id"))
		return
	}
	ensureTradeQuickActionInputListener()
	tradeQuickActionGeneration += 1
	var quickAction = {
		generation: tradeQuickActionGeneration,
		tradeRow: tradeRow,
		tradeId: tradeId,
		declineLabel: ""
	}
	rowContainer.click()
	setTimeout(function() {
		if (quickAction.generation !== tradeQuickActionGeneration) {
			console.warn("RoPro quick action stopped: the user acted on the page")
			return
		}
		refreshTradeQuickActionRowStamps()
		if (!isTradeQuickActionRowSelected(tradeRow, tradeId)) {
			catchAndLog("ERR-PG-5174", "trade_quick_action_row_select")(new Error("trade row not selected"))
			return
		}
		if (getOpenTradeConfirmDialogs().length > 0) {
			catchAndLog("ERR-PG-5161", "trade_quick_action_dialog_already_open")(new Error("a trade dialog is already open"))
			return
		}
		var declineButton = getTradeDetailDeclineButton(isInboundTrade)
		quickAction.declineLabel = getTradeActionButtonText(declineButton)
		if (declineButton == null || quickAction.declineLabel === "") {
			catchAndLog("ERR-PG-5174", "trade_quick_action_decline_button")(new Error("decline button not found"))
			return
		}
		declineButton.click()
		confirmTradeQuickActionDialog(tradeQuickActionDialogPollAttempts, quickAction)
	}, 200)
}

function appendTradeQuickDeclineRow(hintNode) {
	var quickDeclineRow = document.createElement("div")
	quickDeclineRow.classList.add("ropro-quick-decline-row")
	quickDeclineRow.style.display = "block"
	quickDeclineRow.style.marginTop = "8px"
	var quickDeclineButton = document.createElement("button")
	quickDeclineButton.type = "button"
	quickDeclineButton.classList.add("ropro-quick-decline")
	quickDeclineButton.innerText = "Decline"
	quickDeclineButton.style.display = "inline-block"
	quickDeclineButton.style.marginLeft = "0px"
	quickDeclineButton.style.padding = "1px 8px"
	quickDeclineButton.style.borderRadius = "999px"
	quickDeclineButton.style.border = "1px solid #F26A6A"
	quickDeclineButton.style.backgroundColor = "#B84343"
	quickDeclineButton.style.color = "#FFFFFF"
	quickDeclineButton.style.fontWeight = "700"
	quickDeclineButton.style.fontSize = "11px"
	quickDeclineButton.style.lineHeight = "16px"
	quickDeclineButton.style.cursor = "pointer"
	quickDeclineButton.style.verticalAlign = "middle"
	quickDeclineButton.style.boxShadow = "0 0 0 1px rgba(0, 0, 0, 0.2) inset"
	quickDeclineRow.appendChild(quickDeclineButton)
	hintNode.appendChild(quickDeclineRow)
	setRoProMarker(hintNode, "status-text-hidden")
	quickDeclineButton.addEventListener("click", function(e){
		e.preventDefault()
		e.stopPropagation()
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'quickDecline',
			element: 'quick_decline_button',
			tag: 'BUTTON',
			text: 'Decline',
			page: location.pathname
		});
		runTradeQuickAction(this, true)
	})
}

function appendTradeQuickCancelRow(hintNode) {
	var quickCancelRow = document.createElement("div")
	quickCancelRow.classList.add("ropro-quick-cancel-row")
	quickCancelRow.style.display = "block"
	quickCancelRow.style.marginTop = "8px"
	var quickCancelButton = document.createElement("button")
	quickCancelButton.type = "button"
	quickCancelButton.classList.add("ropro-quick-cancel")
	quickCancelButton.innerText = "Cancel"
	quickCancelButton.style.display = "inline-block"
	quickCancelButton.style.marginLeft = "0px"
	quickCancelButton.style.padding = "1px 8px"
	quickCancelButton.style.borderRadius = "999px"
	quickCancelButton.style.border = "1px solid #F26A6A"
	quickCancelButton.style.backgroundColor = "#B84343"
	quickCancelButton.style.color = "#FFFFFF"
	quickCancelButton.style.fontWeight = "700"
	quickCancelButton.style.fontSize = "11px"
	quickCancelButton.style.lineHeight = "16px"
	quickCancelButton.style.cursor = "pointer"
	quickCancelButton.style.verticalAlign = "middle"
	quickCancelButton.style.boxShadow = "0 0 0 1px rgba(0, 0, 0, 0.2) inset"
	quickCancelRow.appendChild(quickCancelButton)
	hintNode.appendChild(quickCancelRow)
	setRoProMarker(hintNode, "status-text-hidden")
	quickCancelButton.addEventListener("click", function(e){
		e.preventDefault()
		e.stopPropagation()
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'quickCancel',
			element: 'quick_cancel_button',
			tag: 'BUTTON',
			text: 'Cancel',
			page: location.pathname
		});
		runTradeQuickAction(this, false)
	})
}

function clearOrphanTradeStatusTextMarkers() {
	var markedNodes = document.querySelectorAll('[data-ropro-status-text-hidden="1"]')
	for (var markedIndex = 0; markedIndex < markedNodes.length; markedIndex++) {
		var markedNode = markedNodes[markedIndex]
		if (markedNode.getElementsByClassName('ropro-quick-decline').length == 0
			&& markedNode.getElementsByClassName('ropro-quick-cancel').length == 0) {
			markedNode.removeAttribute("data-ropro-status-text-hidden")
		}
	}
}

function enforceTradeQuickActionButtonsForRows(tradeRows) {
	if (tradeRows == null || typeof tradeRows.length == "undefined") {
		return
	}
	clearOrphanTradeStatusTextMarkers()
	var activeTradeTabName = getActiveTradeTab()
	var isInboundTab = quickDecline && activeTradeTabName === "Inbound"
	var isOutboundTab = quickCancel && activeTradeTabName === "Outbound"
	if (!isInboundTab && !isOutboundTab) {
		return
	}
	for (var i = 0; i < tradeRows.length; i++) {
		var hint = getTradeRowStatusBadgeContainer(tradeRows[i])
		if (hint == null || !isTradeHintOpenStatus(hint)) {
			continue
		}
		if (isInboundTab && hint.getElementsByClassName('ropro-quick-decline').length == 0) {
			appendTradeQuickDeclineRow(hint)
			continue
		}
		if (isOutboundTab && hint.getElementsByClassName('ropro-quick-cancel').length == 0) {
			appendTradeQuickCancelRow(hint)
		}
	}
}

function applyTradeBotSuspectedBadgeToRow(tradeRowNode) {
	if (tradeRowNode == null) {
		return
	}
	var existingBadge = tradeRowNode.getElementsByClassName('ropro-suspected-bot-badge')[0]
	var userId = getTradeRowUserId(tradeRowNode)
	var cacheEntry = getTradeBotSuspectedTierCacheEntry(userId)
	var tierName = cacheEntry != null ? normalizeTradeBotSuspectedTier(cacheEntry.tier) : null
	if (tierName == null) {
		if (typeof existingBadge !== "undefined") {
			existingBadge.remove()
		}
		return
	}
	var badgeContainer = getTradeRowQuickActionBadgeContainer(tradeRowNode)
	if (badgeContainer == null) {
		badgeContainer = getTradeRowStatusBadgeContainer(tradeRowNode)
	}
	if (badgeContainer == null) {
		badgeContainer = getTradeRowNameElement(tradeRowNode)
	}
	if (badgeContainer == null) {
		return
	}
	var badgeNode = typeof existingBadge !== "undefined" ? existingBadge : null
	if (badgeNode != null && badgeNode.parentNode !== badgeContainer) {
		badgeNode.remove()
		badgeNode = null
	}
	if (badgeNode == null) {
		badgeNode = document.createElement('span')
		badgeNode.className = 'ropro-suspected-bot-badge'
		badgeContainer.appendChild(badgeNode)
	}
	var isQuickActionContainer = badgeContainer.classList != null && (
		badgeContainer.classList.contains('ropro-quick-decline-row') ||
		badgeContainer.classList.contains('ropro-quick-cancel-row')
	)
	if (isQuickActionContainer) {
		badgeContainer.style.display = 'inline-flex'
		badgeContainer.style.alignItems = 'center'
		badgeContainer.style.columnGap = '8px'
		badgeContainer.style.flexWrap = 'nowrap'
		var quickActionButton = badgeContainer.getElementsByTagName('button')[0]
		if (typeof quickActionButton !== "undefined" && quickActionButton != null) {
			quickActionButton.style.flex = '0 0 auto'
		}
	}
	var badgeStyles = getTradeBotSuspectedBadgeStyles(tierName)
	var badgeLabel = getTradeBotSuspectedBadgeLabel(tierName)
	if (badgeLabel == null) {
		if (typeof existingBadge !== "undefined") {
			existingBadge.remove()
		}
		return
	}
	badgeNode.setAttribute('data-tier', tierName)
	badgeNode.textContent = badgeLabel
	badgeNode.title = badgeLabel
	badgeNode.style.display = 'inline-block'
	badgeNode.style.marginLeft = isQuickActionContainer ? '0px' : '6px'
	badgeNode.style.padding = '1px 6px'
	badgeNode.style.borderRadius = '999px'
	badgeNode.style.fontSize = '10px'
	badgeNode.style.fontWeight = '700'
	badgeNode.style.lineHeight = isQuickActionContainer ? '16px' : '14px'
	badgeNode.style.whiteSpace = 'nowrap'
	badgeNode.style.verticalAlign = 'middle'
	badgeNode.style.maxWidth = isQuickActionContainer ? '200px' : 'none'
	badgeNode.style.overflow = isQuickActionContainer ? 'hidden' : 'visible'
	badgeNode.style.textOverflow = isQuickActionContainer ? 'ellipsis' : 'clip'
	badgeNode.style.flex = isQuickActionContainer ? '1 1 auto' : '0 0 auto'
	badgeNode.style.minWidth = isQuickActionContainer ? '0' : 'auto'
	badgeNode.style.backgroundColor = badgeStyles.backgroundColor
	badgeNode.style.border = '1px solid ' + badgeStyles.borderColor
	badgeNode.style.color = badgeStyles.color
}

function enforceTradeBotSuspectedBadgesForRows(tradeRows) {
	if (tradeRows == null || typeof tradeRows.length == "undefined") {
		return
	}
	for (var i = 0; i < tradeRows.length; i++) {
		applyTradeBotSuspectedBadgeToRow(tradeRows[i])
	}
}

async function fetchTradeBotSuspectedTierBatch(userIds) {
	var responsePayload = await fetchTradeBotters(userIds, "suspected_tiers")
	if (roproApiAdapter.isVerificationRequired(responsePayload)) {
		showTradePageVerificationNotice()
	}
	var statusCode = getTradeBotSuspectedTierResponseStatus(responsePayload)
	if (statusCode === 429 || statusCode >= 500) {
		return {ok: false, cooldown: true, data: {}}
	}
	return {ok: true, cooldown: false, data: normalizeTradeBotSuspectedTierMap(responsePayload)}
}

async function processTradeBotSuspectedTierQueue() {
	if (!suspectedBotBadges) {
		tradeBotSuspectedTierPendingIds.clear()
		return
	}
	if (tradeBotSuspectedTierRequestInFlight) {
		return
	}
	var now = new Date().getTime()
	if (now < tradeBotSuspectedTierCooldownUntil) {
		return
	}
	if (tradeBotSuspectedTierPendingIds.size === 0) {
		return
	}
	var requestUserIds = []
	tradeBotSuspectedTierPendingIds.forEach(function(userId) {
		if (requestUserIds.length >= tradeBotSuspectedTierBatchSize) {
			return
		}
		var normalizedUserId = normalizeTradeUserId(userId)
		if (normalizedUserId != null) {
			requestUserIds.push(normalizedUserId)
		}
	})
	if (requestUserIds.length === 0) {
		return
	}
	for (var i = 0; i < requestUserIds.length; i++) {
		tradeBotSuspectedTierPendingIds.delete(requestUserIds[i])
	}
	tradeBotSuspectedTierRequestInFlight = true
	try {
		var batchResponse = await fetchTradeBotSuspectedTierBatch(requestUserIds)
		if (!batchResponse.ok) {
			if (batchResponse.cooldown) {
				tradeBotSuspectedTierCooldownUntil = new Date().getTime() + tradeBotSuspectedTierCooldownMs
			}
			for (var responseIndex = 0; responseIndex < requestUserIds.length; responseIndex++) {
				tradeBotSuspectedTierPendingIds.add(requestUserIds[responseIndex])
			}
			return
		}
		var tierLookup = batchResponse.data
		for (var responseIndex = 0; responseIndex < requestUserIds.length; responseIndex++) {
			var normalizedUserId = requestUserIds[responseIndex]
			var cacheKey = String(normalizedUserId)
			var tierName = tierLookup.hasOwnProperty(cacheKey) ? tierLookup[cacheKey] : null
			setTradeBotSuspectedTierCacheEntry(normalizedUserId, tierName)
		}
	} catch (e) {
		catchAndLog("ERR-PG-5125", "process_bot_suspected_queue")(e)
		tradeBotSuspectedTierCooldownUntil = new Date().getTime() + tradeBotSuspectedTierCooldownMs
		for (var responseIndex = 0; responseIndex < requestUserIds.length; responseIndex++) {
			tradeBotSuspectedTierPendingIds.add(requestUserIds[responseIndex])
		}
	} finally {
		tradeBotSuspectedTierRequestInFlight = false
		enforceTradeBotSuspectedBadgesForRows(document.getElementsByClassName('trade-row-details'))
		if (tradeBotSuspectedTierPendingIds.size > 0 && new Date().getTime() >= tradeBotSuspectedTierCooldownUntil) {
			processTradeBotSuspectedTierQueue()
		}
	}
}

function queueTradeBotSuspectedTierFetchForRows(tradeRows) {
	if (!suspectedBotBadges || tradeRows == null || typeof tradeRows.length == "undefined") {
		return
	}
	for (var i = 0; i < tradeRows.length; i++) {
		var userId = getTradeRowUserId(tradeRows[i])
		if (userId == null) {
			continue
		}
		if (getTradeBotSuspectedTierCacheEntry(userId) != null) {
			continue
		}
		tradeBotSuspectedTierPendingIds.add(userId)
	}
	processTradeBotSuspectedTierQueue()
}

function applyTradeBotFaceToRow(tradeRowNode) {
	var thumbnail = getTradeRowThumbnailNode(tradeRowNode)
	if (thumbnail == null) {
		return
	}
	var currentSrc = stripTags(typeof thumbnail.src === "string" ? thumbnail.src : "")
	if (currentSrc.indexOf("robot.png") == -1) {
		thumbnail.setAttribute("old-src", currentSrc)
	}
	thumbnail.src = chrome.runtime.getURL('/images/robot.png')
}

function restoreTradeBotFaceFromRow(tradeRowNode) {
	var thumbnail = getTradeRowThumbnailNode(tradeRowNode)
	if (thumbnail == null) {
		return
	}
	var oldSrc = thumbnail.getAttribute("old-src")
	if (typeof oldSrc === "string" && oldSrc.length > 0 && oldSrc.indexOf("robot.png") == -1) {
		var safeOldSrc = roproApiAdapter.getSafeImageUrl(oldSrc)
		if (safeOldSrc != null) {
			thumbnail.src = safeOldSrc
		}
	}
}

function enforceTradeBotFacesForRows(tradeRows) {
	if (tradeRows == null || typeof tradeRows.length == "undefined") {
		return
	}
	for (var i = 0; i < tradeRows.length; i++) {
		var tradeRow = tradeRows[i]
		var userId = getTradeRowUserId(tradeRow)
		if (userId == null) {
			continue
		}
		if (tradeBotFlagCache[String(userId)] === true) {
			applyTradeBotFaceToRow(tradeRow)
		}
	}
}

