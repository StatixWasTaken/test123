var tradeValueCalculator = false;
var tradeDemandRatingCalculator = false;
var tradeItemValue = false;
var tradeItemDemand = false;
var itemInfoCard = false;
var tradePageProjectedWarning = false;
var embeddedRolimonsItemLink = false;
var quickDecline = false;
var quickCancel = false;
var tradePanel = true;
var suspectedBotBadges = false;
var tradePanelVisualGateState = null;
var moreTradePanelVisualGateState = null;

function ensureTradePanelTabButton() {
	var app = document.getElementById('trades-web-app')
	var host = document.getElementById('content')
	var tradePanelButton = document.getElementById('roproTradePanelTabButton')
	var canLaunchPanel = tradePanel && isTradeVisualGateAllowed(tradePanelVisualGateState)
	var shouldLockPanelLaunch = !canLaunchPanel && shouldShowTradePanelLaunchUpsell()
	var onTradesList = isTradesListPath()
	if (!onTradesList) {
		clearTradeItemFilter()
	}
	if (!onTradesList || app == null || host == null || app.parentElement !== host || (!canLaunchPanel && !shouldLockPanelLaunch)) {
		if (tradePanelButton != null) {
			tradePanelButton.remove()
		}
		return false
	}
	var tradePanelButtonMode = shouldLockPanelLaunch ? "locked" : "enabled"
	if (tradePanelButton != null && (tradePanelButton.parentNode !== host || tradePanelButton.getAttribute('data-ropro-mode') !== tradePanelButtonMode)) {
		tradePanelButton.remove()
		tradePanelButton = null
	}
	if (tradePanelButton != null) {
		return true
	}
	tradePanelButton = document.createElement('div')
	tradePanelButton.id = 'roproTradePanelTabButton'
	tradePanelButton.className = 'ropro-trade-panel-tab-button'
	tradePanelButton.setAttribute('data-ropro-mode', tradePanelButtonMode)
	tradePanelButton.setAttribute('role', 'group')
	tradePanelButton.setAttribute('aria-label', 'RoPro trade controls')
	var panelButton = document.createElement('button')
	panelButton.type = 'button'
	panelButton.className = shouldLockPanelLaunch ? "ropro-trade-panel-launch ropro-trade-panel-launch-locked" : "ropro-trade-panel-launch"
	if (shouldLockPanelLaunch) {
		panelButton.title = 'RoPro Trade Panel is available on RoPro Plus and RoPro Rex.'
		panelButton.setAttribute('aria-disabled', 'true')
	}
	var panelIcon = document.createElement('img')
	panelIcon.className = 'ropro-trade-panel-launch-icon'
	panelIcon.src = chrome.runtime.getURL('/images/ropro_icon_small.png')
	panelIcon.alt = ''
	var panelLabel = document.createElement('span')
	panelLabel.className = 'ropro-trade-panel-launch-label'
	panelLabel.textContent = 'Trade Panel'
	panelButton.appendChild(panelIcon)
	panelButton.appendChild(panelLabel)
	tradePanelButton.appendChild(panelButton)
	panelButton.addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel', element: 'trade_panel_launch_button', tag: 'BUTTON', text: 'Trade Panel', page: location.pathname
		})
		if (!tradePanel || !isTradeVisualGateAllowed(tradePanelVisualGateState)) {
			if (shouldShowTradePanelLaunchUpsell()) {
				openTradePanelLaunchUpgradeModal()
			}
			return
		}
		addTradePanel()
	})
	if (canLaunchPanel) {
		var refreshButton = document.createElement('button')
		refreshButton.type = 'button'
		refreshButton.className = 'ropro-trade-refresh-launch'
		refreshButton.title = 'Refresh Trades'
		refreshButton.setAttribute('aria-label', 'Refresh Trades')
		var refreshIcon = document.createElement('img')
		refreshIcon.src = chrome.runtime.getURL('/images/reload.png')
		refreshIcon.alt = ''
		refreshButton.appendChild(refreshIcon)
		tradePanelButton.appendChild(refreshButton)
		refreshButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'tradePanel', element: 'trade_refresh_button', tag: 'BUTTON', text: 'Refresh Trades', page: location.pathname
			})
			if (tradePanel && isTradeVisualGateAllowed(tradePanelVisualGateState)) {
				refreshCurrentTradeTab()
			}
		})
	}
	host.insertBefore(tradePanelButton, app)
	return true
}

function pageCheck() {
	ensureTradePanelTabButton()
}

var thumbnailCache = {}
var thumbnailPendingRequests = {}
var thumbnailRetryCounts = {}
var maxThumbnailRetries = 2
var thumbnailFallbackUrl = chrome.runtime.getURL('/images/empty.png')
var thumbnailKnownFallbackToken = "5d30ea2e004abe68a2db3b0d19fff763/420/420/Hat/Png"

function extractThumbnailUrlFromResponse(value) {
	if (typeof value === "string") {
		return value
	}
	if (!value || typeof value !== "object") {
		return null
	}
	if (Array.isArray(value)) {
		for (var i = 0; i < value.length; i++) {
			var nestedUrl = extractThumbnailUrlFromResponse(value[i])
			if (typeof nestedUrl === "string") {
				return nestedUrl
			}
		}
		return null
	}
	if (typeof value.imageUrl === "string") {
		return value.imageUrl
	}
	if (typeof value.thumbnailUrl === "string") {
		return value.thumbnailUrl
	}
	if (typeof value.url === "string") {
		return value.url
	}
	if (Array.isArray(value.data) && value.data.length > 0) {
		return extractThumbnailUrlFromResponse(value.data[0])
	}
	return null
}

function normalizeAssetThumbnailUrl(value) {
	var rawUrl = extractThumbnailUrlFromResponse(value)
	if (typeof rawUrl !== "string") {
		return null
	}
	var url = stripTags(rawUrl).trim()
	if (url.length === 0 || url.toUpperCase() === "ERROR") {
		return null
	}
	if (url.indexOf("//") === 0) {
		url = "https:" + url
	}
	if (!/^https?:\/\//i.test(url)) {
		return null
	}
	if (url.indexOf(thumbnailKnownFallbackToken) !== -1) {
		return null
	}
	return url
}

function ensureTradeThumbLoader(thumbContainer) {
	if (thumbContainer == null || typeof thumbContainer.getElementsByClassName !== "function") {
		return null
	}
	setRoProMarker(thumbContainer, 'thumb-loader-host')
	var loader = thumbContainer.getElementsByClassName('ropro-trade-thumb-loader')[0]
	if (loader != null) {
		return loader
	}
	loader = document.createElement('div')
	loader.className = 'ropro-trade-thumb-loader'
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	loader.innerHTML = buildRoProLoader({className: "ropro-trade-thumb-loader-inner"})
	thumbContainer.appendChild(loader)
	return loader
}

function setTradeThumbLoaderVisible(thumbContainer, visible) {
	if (thumbContainer == null || typeof thumbContainer.getElementsByClassName !== "function") {
		return
	}
	var loader = thumbContainer.getElementsByClassName('ropro-trade-thumb-loader')[0]
	if (loader == null) {
		if (!visible) {
			return
		}
		loader = ensureTradeThumbLoader(thumbContainer)
		if (loader == null) {
			return
		}
	}
	loader.style.display = visible ? "flex" : "none"
}

function shouldShowTradeThumbLoaderForImage(imageNode) {
	if (imageNode == null) {
		return false
	}
	var source = stripTags(String(imageNode.getAttribute('src') || imageNode.src || "")).trim()
	if (source.length === 0) {
		return true
	}
	if (source.indexOf('data:image/gif;base64,R0lGODlhAQABA') === 0) {
		return true
	}
	return imageNode.complete !== true
}

function bindTradeThumbLoaderForImage(imageNode) {
	if (imageNode == null || typeof imageNode.addEventListener !== "function") {
		return
	}
	if (imageNode.getAttribute('data-ropro-thumb-loader-bound') === "1") {
		return
	}
	imageNode.setAttribute('data-ropro-thumb-loader-bound', "1")
	imageNode.addEventListener('load', function() {
		syncTradeThumbLoaderForImage(this, false)
	})
	imageNode.addEventListener('error', function() {
		syncTradeThumbLoaderForImage(this, false)
	})
}

function syncTradeThumbLoaderForImage(imageNode, forceLoading) {
	if (imageNode == null || typeof imageNode.closest !== "function") {
		return
	}
	var thumbContainer = imageNode.closest('.item-card-thumb-container')
	if (thumbContainer == null) {
		return
	}
	bindTradeThumbLoaderForImage(imageNode)
	setTradeThumbLoaderVisible(thumbContainer, forceLoading === true || shouldShowTradeThumbLoaderForImage(imageNode))
}

function syncTradeThumbLoaderForItem(itemNode) {
	if (itemNode == null || typeof itemNode.getElementsByClassName !== "function") {
		return
	}
	var thumbContainers = itemNode.getElementsByClassName('item-card-thumb-container')
	for (var i = 0; i < thumbContainers.length; i++) {
		var images = thumbContainers[i].getElementsByTagName('img')
		var shouldShow = false
		for (var j = 0; j < images.length; j++) {
			bindTradeThumbLoaderForImage(images[j])
			if (shouldShowTradeThumbLoaderForImage(images[j])) {
				shouldShow = true
			}
		}
		setTradeThumbLoaderVisible(thumbContainers[i], shouldShow)
	}
}

function getTradeThumbnailImageNodesForAssetId(assetId) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return $()
	}
	return $('.ropro-image-' + normalizedAssetId + ', .trade-request-item .thumbnail-2d-container[thumbnail-target-id="' + normalizedAssetId + '"] img')
}

function setTradeThumbLoaderForAssetId(assetId, forceLoading) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return
	}
	getTradeThumbnailImageNodesForAssetId(normalizedAssetId).each(function() {
		if (this == null || typeof this.closest !== "function" || this.closest('.item-card-thumb-container') == null) {
			return
		}
		syncTradeThumbLoaderForImage(this, forceLoading === true)
	})
}

function applyAssetThumbnail(id, url) {
	var normalizedId = parseInt(id)
	var normalizedUrl = normalizeAssetThumbnailUrl(url) || thumbnailFallbackUrl
	getTradeThumbnailImageNodesForAssetId(normalizedId).each(function() {
		enforceTradeSearchThumbnailLayering(this)
		bindTradeThumbLoaderForImage(this)
		if (normalizedUrl !== thumbnailFallbackUrl) {
			syncTradeThumbLoaderForImage(this, true)
		}
		this.onerror = function() {
			this.onerror = null
			this.src = thumbnailFallbackUrl
			syncTradeThumbLoaderForImage(this, false)
		}
		this.src = normalizedUrl
		syncTradeThumbLoaderForImage(this, false)
	})
}

function enforceTradeSearchThumbnailLayering(node) {
	if (node == null || typeof node.closest !== "function") {
		return
	}
	var card = node.closest('.trade-item-card')
	if (card == null || typeof card.getElementsByClassName !== "function") {
		return
	}
	var thumbContainers = card.getElementsByClassName('item-card-thumb-container')
	for (var i = 0; i < thumbContainers.length; i++) {
		thumbContainers[i].style.position = "relative"
		var images = thumbContainers[i].getElementsByTagName('img')
		for (var j = 0; j < images.length; j++) {
			images[j].style.position = "relative"
		}
		var serialOverlays = thumbContainers[i].getElementsByClassName('limited-icon-container')
		for (var j = 0; j < serialOverlays.length; j++) {
			serialOverlays[j].style.zIndex = "6"
		}
	}
}

function getTradeItemAssetId(item) {
	if (item == null || typeof item.getElementsByClassName !== "function") {
		return null
	}
	var thumbnailContainers = item.getElementsByClassName('thumbnail-2d-container')
	for (var i = 0; i < thumbnailContainers.length; i++) {
		var thumbnailTargetId = parseInt(thumbnailContainers[i].getAttribute('thumbnail-target-id'))
		if (Number.isFinite(thumbnailTargetId) && thumbnailTargetId > 0) {
			return thumbnailTargetId
		}
	}
	var assetId = parseInt(getIdFromCard(item, true))
	if (!Number.isFinite(assetId) || assetId <= 0) {
		return null
	}
	return assetId
}

function isBundleTradeItemId(id) {
	if (typeof windowItems === "undefined" || windowItems == null) {
		return false
	}
	var raw = windowItems[parseInt(id)]
	if (raw == null) {
		return false
	}
	try {
		var parsed = typeof raw === "string" ? JSON.parse(raw) : raw
		return Array.isArray(parsed) && parsed[18] === 1
	} catch (e) {
		return false
	}
}

function createTradeThumbRolimonsLink(assetId) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return null
	}
	var link = document.createElement('a')
	link.className = 'ropro-trade-thumb-rolimons-link'
	link.target = '_blank'
	link.rel = 'noopener noreferrer'
	link.href = buildRolimonsItemUrl(normalizedAssetId, isBundleTradeItemId(normalizedAssetId)) || `https://www.rolimons.com/item/${normalizedAssetId}`
	link.setAttribute('aria-label', "Open Rolimon's item page")
	link.title = "Open Rolimon's item page"
	link.setAttribute('data-ropro-trade-asset-id', `${normalizedAssetId}`)
	var logo = document.createElement('img')
	logo.src = chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')
	logo.alt = ''
	logo.setAttribute('aria-hidden', 'true')
	link.appendChild(logo)
	link.addEventListener('mousedown', function(event) {
		event.stopPropagation()
	})
	link.addEventListener('mouseup', function(event) {
		event.stopPropagation()
	})
	link.addEventListener('click', function(event) {
		event.stopPropagation()
	})
	link.addEventListener('keydown', function(event) {
		event.stopPropagation()
	})
	return link
}

function removeTradeNameRowRolimonsLinks(item) {
	if (item == null || typeof item.getElementsByClassName !== "function") {
		return
	}
	var links = item.getElementsByClassName('ropro-trade-thumb-rolimons-link')
	while (links.length > 0) {
		links[0].remove()
	}
	var wrappedNames = item.querySelectorAll('[data-ropro-name-link-with-rolimons]')
	for (var i = 0; i < wrappedNames.length; i++) {
		wrappedNames[i].removeAttribute('data-ropro-name-link-with-rolimons')
	}
}

function ensureTradeThumbnailRolimonsLink(item, assetId) {
	if (item == null || typeof item.getElementsByClassName !== "function") {
		return
	}
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return
	}
	if (isUserTradePath()) {
		removeTradeNameRowRolimonsLinks(item)
		return
	}
	var captions = item.getElementsByClassName('item-card-caption')
	if (captions.length === 0) {
		return
	}
	var caption = captions[0]
	var nameContainers = caption.getElementsByClassName('item-card-name-link')
	var nameContainer = nameContainers.length > 0 ? nameContainers[0] : null
	if (nameContainer == null) {
		var captionLinks = caption.getElementsByTagName('a')
		if (captionLinks.length === 0) {
			return
		}
		nameContainer = captionLinks[0]
	}
	setRoProMarker(nameContainer, 'name-link-with-rolimons')
	var existingThumbContainers = item.getElementsByClassName('item-card-thumb-container')
	if (existingThumbContainers.length > 0) {
		var staleThumbLinks = existingThumbContainers[0].getElementsByClassName('ropro-trade-thumb-rolimons-link')
		while (staleThumbLinks.length > 0) {
			staleThumbLinks[0].remove()
		}
	}
	var link = nameContainer.getElementsByClassName('ropro-trade-thumb-rolimons-link')[0]
	if (link == null) {
		link = createTradeThumbRolimonsLink(normalizedAssetId)
		if (link == null) {
			return
		}
		nameContainer.appendChild(link)
	} else if (link.parentNode !== nameContainer) {
		nameContainer.appendChild(link)
	}
	link.href = buildRolimonsItemUrl(normalizedAssetId, isBundleTradeItemId(normalizedAssetId)) || `https://www.rolimons.com/item/${normalizedAssetId}`
	link.setAttribute('data-ropro-trade-asset-id', `${normalizedAssetId}`)
}

function ensureTradeRolimonsItemLinks() {
	var itemCards = document.getElementsByClassName('item-card-container')
	for (var i = 0; i < itemCards.length; i++) {
		var itemCardAssetId = getTradeItemAssetId(itemCards[i])
		if (itemCardAssetId == null) {
			continue
		}
		ensureTradeThumbnailRolimonsLink(itemCards[i], itemCardAssetId)
	}
	var tradeRequestItems = document.getElementsByClassName('trade-request-item')
	for (var j = 0; j < tradeRequestItems.length; j++) {
		var tradeRequestAssetId = getTradeItemAssetId(tradeRequestItems[j])
		if (tradeRequestAssetId == null) {
			continue
		}
		ensureTradeThumbnailRolimonsLink(tradeRequestItems[j], tradeRequestAssetId)
	}
}

function setAssetThumbnail(id) {
	if (id <= 0) {
		return Promise.resolve(thumbnailFallbackUrl)
	}
	var normalizedId = parseInt(id)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return Promise.resolve(thumbnailFallbackUrl)
	}
	if (normalizedId in thumbnailCache) {
		applyAssetThumbnail(normalizedId, thumbnailCache[normalizedId])
		return thumbnailCache[normalizedId]
	}
	if (normalizedId in thumbnailPendingRequests) {
		setTradeThumbLoaderForAssetId(normalizedId, true)
		return thumbnailPendingRequests[normalizedId]
	}
	setTradeThumbLoaderForAssetId(normalizedId, true)
	function requestThumbnailUrl() {
		return new Promise(resolve => {
			var settled = false
			var timeout = setTimeout(function() {
				if (settled) return
				settled = true
				resolve(null)
			}, 10000)
			var bundleThumbnailUrl = isBundleTradeItemId(normalizedId) ? buildBundleThumbnailUrl(normalizedId) : null
			if (bundleThumbnailUrl != null) {
				chrome.runtime.sendMessage({greeting: "GetURL", url: bundleThumbnailUrl}, function(data) {
					if (settled) return
					settled = true
					clearTimeout(timeout)
					resolve(data)
				})
				return
			}
			var batchPayload = [{
				requestId: normalizedId + ":undefined:Asset:150x150:webp:regular:0",
				type: "Asset",
				targetId: String(normalizedId),
				size: "150x150",
				format: "webp"
			}]
			chrome.runtime.sendMessage({greeting: "PostValidatedURL", url: "https://thumbnails.roblox.com/v1/batch", jsonData: batchPayload}, function(data) {
				if (settled) return
				settled = true
				clearTimeout(timeout)
				resolve(data)
			})
		})
	}
	var pendingRequest = new Promise(async resolve => {
		var thumbnailUrl = normalizeAssetThumbnailUrl(await requestThumbnailUrl())
		for (var attempt = 0; thumbnailUrl == null && attempt < 2; attempt++) {
			if (attempt > 0) {
				await new Promise(function(waitResolve) { setTimeout(waitResolve, 200 * (attempt + 1)) })
			}
			thumbnailUrl = normalizeAssetThumbnailUrl(await requestThumbnailUrl())
		}
		if (thumbnailUrl != null) {
			thumbnailRetryCounts[normalizedId] = 0
			thumbnailCache[normalizedId] = thumbnailUrl
			applyAssetThumbnail(normalizedId, thumbnailUrl)
			resolve(thumbnailUrl)
			return
		}
		applyAssetThumbnail(normalizedId, thumbnailFallbackUrl)
		var retryCount = thumbnailRetryCounts[normalizedId] || 0
		if (retryCount < maxThumbnailRetries) {
			thumbnailRetryCounts[normalizedId] = retryCount + 1
			setTimeout(function() {
				if (!(normalizedId in thumbnailCache)) {
					setAssetThumbnail(normalizedId)
				}
			}, 1200 * (retryCount + 1))
		}
		resolve(thumbnailFallbackUrl)
	})
	thumbnailPendingRequests[normalizedId] = pendingRequest
	pendingRequest.finally(function() {
		delete thumbnailPendingRequests[normalizedId]
	})
	return pendingRequest
}

function getTradeOfferElement(self) {
	var offers = document.getElementsByClassName('trade-request-window-offer')
	if (offers == null || offers.length <= (self ? 0 : 1)) {
		return null
	}
	return offers[self ? 0 : 1]
}

function getTradeOfferSignature(self) {
	var offer = getTradeOfferElement(self)
	if (offer == null) {
		return ""
	}
	var tradeItems = offer.getElementsByClassName('trade-request-item')
	var signatureParts = []
	for (var i = 0; i < tradeItems.length; i++) {
		var thumbnailContainer = tradeItems[i].getElementsByClassName('thumbnail-2d-container')[0]
		if (thumbnailContainer == null) {
			continue
		}
		var itemId = normalizeTradeInstanceId(
			tradeItems[i].getAttribute("data-collectibleiteminstanceid")
			|| tradeItems[i].getAttribute("data-userassetid")
			|| getTradeItemAssetId(tradeItems[i])
		)
		if (itemId.length === 0) {
			itemId = "slot-" + i
		}
		signatureParts.push(itemId)
	}
	return signatureParts.join("|")
}

function getKnownTradeOfferThumbnailUrl(assetId) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return null
	}
	if (Object.prototype.hasOwnProperty.call(tradeOfferKnownThumbnailByAssetId, String(normalizedAssetId))) {
		return sanitizeTradeSearchImageSrc(tradeOfferKnownThumbnailByAssetId[String(normalizedAssetId)], "")
	}
	return null
}

function rememberTradeOfferThumbnailForAssetId(assetId, thumbnailUrl) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return
	}
	var normalizedUrl = sanitizeTradeSearchImageSrc(thumbnailUrl, "")
	if (normalizedUrl.length === 0 || normalizedUrl === thumbnailFallbackUrl) {
		return
	}
	tradeOfferKnownThumbnailByAssetId[String(normalizedAssetId)] = normalizedUrl
}

function rememberVisibleTradeOfferThumbnails() {
	var tradeItems = document.getElementsByClassName("trade-request-item")
	for (var i = 0; i < tradeItems.length; i++) {
		var assetId = getTradeItemAssetId(tradeItems[i])
		if (!Number.isFinite(parseInt(assetId)) || parseInt(assetId) <= 0) {
			continue
		}
		var thumbnailContainers = tradeItems[i].getElementsByClassName('thumbnail-2d-container')
		for (var containerIndex = 0; containerIndex < thumbnailContainers.length; containerIndex++) {
			var images = thumbnailContainers[containerIndex].getElementsByTagName('img')
			for (var imageIndex = 0; imageIndex < images.length; imageIndex++) {
				var src = getTradeSearchThumbnailUrlFromImage(images[imageIndex])
				if (src != null) {
					rememberTradeOfferThumbnailForAssetId(assetId, src)
					break
				}
			}
		}
	}
}

function refreshTradeOfferReusedCardThumbnail(item, normalizedTradeCardId) {
	var normalizedAssetId = parseInt(normalizedTradeCardId)
	if (item == null || !Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return
	}
	var knownThumbnailUrl = getKnownTradeOfferThumbnailUrl(normalizedAssetId)
	var cachedThumbnailUrl = Object.prototype.hasOwnProperty.call(thumbnailCache, normalizedAssetId)
		? normalizeAssetThumbnailUrl(thumbnailCache[normalizedAssetId])
		: null
	var immediateThumbnailUrl = knownThumbnailUrl != null && knownThumbnailUrl.length > 0
		? knownThumbnailUrl
		: cachedThumbnailUrl
	var targetThumbnailUrl = immediateThumbnailUrl != null && immediateThumbnailUrl.length > 0
		? immediateThumbnailUrl
		: thumbnailFallbackUrl
	var thumbnailContainers = item.getElementsByClassName('thumbnail-2d-container')
	for (var i = 0; i < thumbnailContainers.length; i++) {
		thumbnailContainers[i].setAttribute('thumbnail-target-id', `${normalizedAssetId}`)
		var images = thumbnailContainers[i].getElementsByTagName('img')
		for (var imageIndex = 0; imageIndex < images.length; imageIndex++) {
			var image = images[imageIndex]
			image.removeAttribute('data-src')
			image.src = targetThumbnailUrl
			syncTradeThumbLoaderForImage(image, targetThumbnailUrl === thumbnailFallbackUrl)
		}
	}
	if (targetThumbnailUrl !== thumbnailFallbackUrl) {
		rememberTradeOfferThumbnailForAssetId(normalizedAssetId, targetThumbnailUrl)
	}
	setAssetThumbnail(normalizedAssetId)
}

function clearStaleTradeOfferFormattingForVisibleCards() {
	var tradeItems = document.getElementsByClassName("trade-request-item")
	for (var i = 0; i < tradeItems.length; i++) {
		var thumbnailContainer = tradeItems[i].getElementsByClassName('thumbnail-2d-container')[0]
		if (thumbnailContainer == null) {
			continue
		}
		clearStaleTradeOfferItemFormatting(tradeItems[i], getIdFromTradeCard(tradeItems[i]))
	}
}

async function runTradeWindowOfferRefresh() {
	if (tradeWindowOfferRefreshInFlight) {
		tradeWindowOfferRefreshPending = true
		return
	}
	tradeWindowOfferRefreshInFlight = true
	try {
		if (document.getElementsByClassName('trade-request-window-offers').length === 0) {
			return
		}
		if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
			await checkTradeWindowOffers()
		}
	} catch (error) {
		console.log(error)
		catchAndLog("ERR-PG-5122", "schedule_trade_offer_refresh")(error)
	} finally {
		tradeWindowOfferRefreshInFlight = false
		if (tradeWindowOfferRefreshPending) {
			tradeWindowOfferRefreshPending = false
			scheduleTradeWindowOfferRefresh(0)
		}
	}
}

var tradeWindowOfferRefreshMinIntervalMs = 32
var tradeWindowOfferRefreshLastRunAt = 0

function scheduleTradeWindowOfferRefresh(delayMs) {
	if (tradeWindowOfferRefreshTimer != null) {
		clearTimeout(tradeWindowOfferRefreshTimer)
	}
	var normalizedDelayMs = parseInt(delayMs)
	if (!Number.isFinite(normalizedDelayMs) || normalizedDelayMs < 0) {
		normalizedDelayMs = 0
	}
	var sinceLastRun = Date.now() - tradeWindowOfferRefreshLastRunAt
	if (sinceLastRun < tradeWindowOfferRefreshMinIntervalMs) {
		var floorDelayMs = tradeWindowOfferRefreshMinIntervalMs - sinceLastRun
		if (floorDelayMs > normalizedDelayMs) {
			normalizedDelayMs = floorDelayMs
		}
	}
	tradeWindowOfferRefreshTimer = setTimeout(function() {
		tradeWindowOfferRefreshTimer = null
		tradeWindowOfferRefreshLastRunAt = Date.now()
		runTradeWindowOfferRefresh()
	}, normalizedDelayMs)
}

function handleTradeWindowOfferRobuxInput(event) {
	var inputNode = event == null ? null : event.target
	if (inputNode == null || typeof inputNode.getAttribute !== "function") {
		return
	}
	if (inputNode.getAttribute("name") !== "robux") {
		return
	}
	scheduleTradeWindowOfferRefresh(0)
}

function disconnectTradeWindowOfferObserver() {
	if (tradeWindowOfferObserver != null && typeof tradeWindowOfferObserver.disconnect === "function") {
		tradeWindowOfferObserver.disconnect()
	}
	if (tradeWindowOfferObserverTarget != null && typeof tradeWindowOfferObserverTarget.removeEventListener === "function") {
		tradeWindowOfferObserverTarget.removeEventListener("input", handleTradeWindowOfferRobuxInput)
	}
	tradeWindowOfferObserver = null
	tradeWindowOfferObserverTarget = null
	if (tradeWindowOfferRefreshTimer != null) {
		clearTimeout(tradeWindowOfferRefreshTimer)
		tradeWindowOfferRefreshTimer = null
	}
	tradeWindowOfferRefreshPending = false
	tradeWindowOfferRefreshLastRunAt = 0
	tradeOfferKnownThumbnailByAssetId = {}
}

function isRoProOwnedTradeOfferNode(node) {
	if (node == null || node.nodeType !== 1 || typeof node.getAttribute !== "function") {
		return false
	}
	if (node.id === "winDiv") {
		return true
	}
	if (node.getAttribute("data-ropro-trade-total-line") === "1") {
		return true
	}
	var classNames = node.getAttribute("class")
	if (typeof classNames !== "string" || classNames.length === 0) {
		return false
	}
	return /(^|\s)(ropro-|rolimons-)/.test(classNames)
}

function isRoProOwnedTradeOfferMutation(record) {
	if (record == null || record.type !== "childList") {
		return false
	}
	if (isRoProOwnedTradeOfferNode(record.target)) {
		return true
	}
	if (record.addedNodes.length + record.removedNodes.length === 0) {
		return false
	}
	for (var addedIndex = 0; addedIndex < record.addedNodes.length; addedIndex++) {
		if (!isRoProOwnedTradeOfferNode(record.addedNodes[addedIndex])) {
			return false
		}
	}
	for (var removedIndex = 0; removedIndex < record.removedNodes.length; removedIndex++) {
		if (!isRoProOwnedTradeOfferNode(record.removedNodes[removedIndex])) {
			return false
		}
	}
	return true
}

function ensureTradeWindowOfferObserver() {
	if (typeof MutationObserver === "undefined") {
		return
	}
	var offersContainer = document.getElementsByClassName('trade-request-window-offers')[0]
	if (offersContainer == null) {
		disconnectTradeWindowOfferObserver()
		return
	}
	if (tradeWindowOfferObserver != null && tradeWindowOfferObserverTarget === offersContainer) {
		return
	}
	disconnectTradeWindowOfferObserver()
	var observer = new MutationObserver(function(mutations) {
		var shouldProcess = false
		for (var i = 0; i < mutations.length; i++) {
			if (mutations[i].type !== "childList" && mutations[i].type !== "attributes") {
				continue
			}
			if (isRoProOwnedTradeOfferMutation(mutations[i])) {
				continue
			}
			shouldProcess = true
			break
		}
		if (!shouldProcess) {
			return
		}
		clearStaleTradeOfferFormattingForVisibleCards()
		scheduleTradeWindowOfferRefresh(0)
	})
	observer.observe(offersContainer, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["thumbnail-target-id", "data-userassetid", "data-collectibleiteminstanceid"]
	})
	offersContainer.addEventListener("input", handleTradeWindowOfferRobuxInput)
	tradeWindowOfferObserver = observer
	tradeWindowOfferObserverTarget = offersContainer
}

function tradeItemCardNeedsFormat(card) {
	if (card.getAttribute('data-ropro-formatted') !== "1") {
		return true
	}
	var formattedCardId = normalizeTradeInstanceId(card.getAttribute('data-ropro-formatted-id'))
	var currentCardId = normalizeTradeInstanceId(getIdFromCard(card, true))
	return formattedCardId.length > 0 && currentCardId.length > 0 && formattedCardId !== currentCardId
}

function hasUnformattedTradeInventoryCards(panel) {
	if (panel == null) {
		return false
	}
	var itemCards = panel.getElementsByClassName('item-card-container')
	if (itemCards.length === 0) {
		return false
	}
	for (var i = 0; i < itemCards.length; i++) {
		if (tradeItemCardNeedsFormat(itemCards[i])) {
			return true
		}
	}
	return false
}

function hasUnformattedTradeRequestCards() {
	var itemCards = document.getElementsByClassName('trade-request-item')
	if (itemCards.length === 0) {
		return false
	}
	for (var i = 0; i < itemCards.length; i++) {
		if (itemCards[i].getElementsByClassName('thumbnail-2d-container').length === 0) {
			continue
		}
		if (itemCards[i].getAttribute('data-ropro-formatted') !== "1") {
			return true
		}
	}
	return false
}

function normalizeTradeInstanceId(id) {
	if (id == null) {
		return ""
	}
	return stripTags(String(id)).trim().toLowerCase()
}

function getTradeSearchThumbnailUrlFromImage(image) {
	if (image == null) {
		return null
	}
	var src = stripTags(String(image.getAttribute('src') || image.src || "")).trim()
	var dataSrc = stripTags(String(image.getAttribute('data-src') || "")).trim()
	var candidates = [src, dataSrc]
	for (var i = 0; i < candidates.length; i++) {
		var candidate = candidates[i]
		if (candidate.length === 0) {
			continue
		}
		if (candidate.indexOf("//") === 0) {
			candidate = "https:" + candidate
		}
		if (candidate.indexOf(chrome.runtime.getURL('/images/empty.png')) !== -1 || candidate.indexOf('/images/empty.png') !== -1) {
			continue
		}
		if (candidate === thumbnailFallbackUrl) {
			continue
		}
		if (candidate.indexOf('data:image/gif;base64,R0lGODlhAQABA') === 0) {
			continue
		}
		if (/^https?:\/\//i.test(candidate) || candidate.indexOf('data:image/') === 0) {
			return candidate
		}
	}
	return null
}

function sanitizeTradeSearchImageSrc(source, fallback) {
	var fallbackSrc = typeof fallback === "string" ? fallback : ""
	var candidate = stripTags(String(source == null ? "" : source)).trim()
	if (candidate.length === 0) {
		return fallbackSrc
	}
	if (candidate.indexOf("//") === 0) {
		candidate = "https:" + candidate
	}
	if (candidate.indexOf(chrome.runtime.getURL('/images/')) === 0) {
		return candidate
	}
	if (!/^https?:\/\//i.test(candidate)) {
		return fallbackSrc
	}
	return candidate
}

function attachImageFallback(imageNode, fallbackSrc) {
	if (imageNode == null || typeof imageNode.addEventListener !== "function") {
		return
	}
	imageNode.addEventListener('error', function onError() {
		if (imageNode.src === fallbackSrc) {
			return
		}
		imageNode.src = fallbackSrc
	}, {once: true})
}
