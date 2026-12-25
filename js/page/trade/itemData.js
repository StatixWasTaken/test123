function fetchItemDetails(itemId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "PostValidatedURL", url: "https://catalog.roblox.com/v1/catalog/items/details", jsonData: {items: [{id: itemId, itemType: "Asset"}]}, rlSurface: "trade_item"},
			function(data) {
					if (data == null) {
						resolve({ __rateLimited: true })
					} else if (data && data.data && Array.isArray(data.data) && data.data.length > 0 && data.data[0]) {
						resolve(data.data[0])
					} else {
						resolve({})
					}
			})
	})
}

function normalizeCatalogPriceStatus(priceStatus) {
	var normalizedStatus = typeof priceStatus === "string" ? priceStatus : ""
	return normalizedStatus.toLowerCase().replace(/\s+/g, "")
}

function isCatalogItemOffsale(itemDetails) {
	if (itemDetails == null || typeof itemDetails !== "object") {
		return false
	}
	if (itemDetails.isOffSale === true) {
		return true
	}
	return normalizeCatalogPriceStatus(itemDetails.priceStatus) == "offsale"
}

function normalizeSalesDataPayload(payload) {
	if (!payload || typeof payload !== "object") {
		return {priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0}
	}
	var priceDataPoints = Array.isArray(payload.priceDataPoints) ? payload.priceDataPoints.filter(function(point) {
		if (!point || typeof point !== "object") return false
		if (!point.hasOwnProperty("date")) return false
		var pointTime = new Date(point.date).getTime()
		return Number.isFinite(parseInt(point.value)) && Number.isFinite(pointTime)
	}) : []
	priceDataPoints.sort(function(a, b) {
		return new Date(b.date).getTime() - new Date(a.date).getTime()
	})
	var rap = Number.isFinite(parseInt(payload.recentAveragePrice)) ? parseInt(payload.recentAveragePrice) : 0
	if (rap <= 0 && priceDataPoints.length > 0) {
		rap = parseInt(priceDataPoints[0].value)
		if (!Number.isFinite(rap) || rap < 0) {
			rap = 0
		}
	}
	return {
		priceDataPoints: priceDataPoints,
		volumeDataPoints: [],
		recentAveragePrice: rap
	}
}

function normalizeRecentSalesRows(payload) {
	var rows = Array.isArray(payload) ? payload : []
	var normalizedRows = []
	for (var i = 0; i < rows.length; i++) {
		var row = rows[i]
		if (!row || typeof row !== "object") {
			continue
		}
		var oldRAP = parseInt(row.oldrap)
		var newRAP = parseInt(row.newrap)
		var timestamp = parseInt(row.date)
		if (!Number.isFinite(oldRAP) || !Number.isFinite(newRAP) || !Number.isFinite(timestamp) || timestamp <= 0) {
			continue
		}
		normalizedRows.push({oldrap: oldRAP, newrap: newRAP, date: timestamp})
	}
	return normalizedRows
}

function normalizeSalesTrendMetricsPayload(payload) {
	var metrics = payload != null && typeof payload === "object" ? payload : {}
	var priceIncrease = parseFloat(metrics.priceIncrease)
	var salesMedian = parseFloat(metrics.salesMedian)
	var medianDifference = parseFloat(metrics.medianDifference)
	return {
		priceIncrease: Number.isFinite(priceIncrease) ? priceIncrease : 0,
		salesMedian: Number.isFinite(salesMedian) ? salesMedian : 0,
		medianDifference: Number.isFinite(medianDifference) ? medianDifference : 0,
		isProbablyProjected: metrics.isProbablyProjected === true
	}
}

function parseTradeSalesContext(payload) {
	var parsedPayload = parseTradeLogicPayload(payload)
	return {
		salesData: normalizeSalesDataPayload(parsedPayload.salesData),
		recentSales: normalizeRecentSalesRows(parsedPayload.recentSales),
		metrics: normalizeSalesTrendMetricsPayload(parsedPayload.metrics)
	}
}

function tradeSalesMean(values, fallbackValue) {
	var fallback = Number.isFinite(parseFloat(fallbackValue)) ? parseFloat(fallbackValue) : 0
	if (!Array.isArray(values) || values.length == 0) {
		return fallback
	}
	var sum = 0
	var count = 0
	for (var i = 0; i < values.length; i++) {
		var numeric = parseFloat(values[i])
		if (!Number.isFinite(numeric)) {
			continue
		}
		sum += numeric
		count++
	}
	return count === 0 ? fallback : (sum / count)
}

function tradeSalesMedian(values, fallbackValue) {
	var fallback = Number.isFinite(parseFloat(fallbackValue)) ? parseFloat(fallbackValue) : 0
	if (!Array.isArray(values) || values.length == 0) {
		return fallback
	}
	var numbers = []
	for (var i = 0; i < values.length; i++) {
		var numeric = parseFloat(values[i])
		if (Number.isFinite(numeric)) {
			numbers.push(numeric)
		}
	}
	if (numbers.length == 0) {
		return fallback
	}
	numbers.sort(function(a, b) {
		return a - b
	})
	var middle = Math.floor(numbers.length / 2)
	if (numbers.length % 2 === 1) {
		return numbers[middle]
	}
	return (numbers[middle - 1] + numbers[middle]) / 2
}

function buildTradeSalesContextFallback(salesData) {
	var normalizedSalesData = normalizeSalesDataPayload(salesData)
	var priceDataPoints = Array.isArray(normalizedSalesData.priceDataPoints) ? normalizedSalesData.priceDataPoints : []
	var parsedPoints = []
	for (var i = 0; i < priceDataPoints.length; i++) {
		var point = priceDataPoints[i]
		if (point == null || typeof point !== "object") {
			continue
		}
		var value = parseInt(point.value)
		var timeMs = new Date(point.date).getTime()
		if (!Number.isFinite(value) || !Number.isFinite(timeMs)) {
			continue
		}
		parsedPoints.push({
			timeMs: timeMs,
			value: value
		})
	}

	var recentSales = []
	var newestFirst = parsedPoints.slice().sort(function(a, b) {
		return b.timeMs - a.timeMs
	})
	for (var recentIndex = 0; recentIndex + 1 < newestFirst.length && recentSales.length < 50; recentIndex++) {
		var newRAP = newestFirst[recentIndex].value
		var oldRAP = newestFirst[recentIndex + 1].value
		var timestamp = parseInt(newestFirst[recentIndex].timeMs / 1000)
		if (!Number.isFinite(newRAP) || !Number.isFinite(oldRAP) || !Number.isFinite(timestamp) || timestamp <= 0) {
			continue
		}
		recentSales.push({
			oldrap: oldRAP,
			newrap: newRAP,
			date: timestamp
		})
	}

	var rap = Number.isFinite(parseInt(normalizedSalesData.recentAveragePrice)) ? parseInt(normalizedSalesData.recentAveragePrice) : 0
	var oldestFirst = parsedPoints.slice().sort(function(a, b) {
		return a.timeMs - b.timeMs
	})
	var nowMs = new Date().getTime()
	var thirtyDaysMs = 30 * 24 * 60 * 60 * 1000
	var recentThirtyDayValues = []
	var priorThirtyDayValues = []
	for (var pointIndex = 0; pointIndex < oldestFirst.length; pointIndex++) {
		var dataPoint = oldestFirst[pointIndex]
		if (dataPoint.timeMs + thirtyDaysMs >= nowMs) {
			recentThirtyDayValues.push(dataPoint.value)
		} else if (dataPoint.timeMs + (thirtyDaysMs * 2) >= nowMs) {
			priorThirtyDayValues.push(dataPoint.value)
		}
	}
	var mean60 = priorThirtyDayValues.length === 0 ? rap : tradeSalesMean(priorThirtyDayValues, rap)
	var mean30 = recentThirtyDayValues.length === 0 ? rap : tradeSalesMean(recentThirtyDayValues, rap)
	var priceIncrease = 0
	if (mean60 > 0) {
		priceIncrease = ((mean30 - mean60) / mean60) * 100
	}
	var salesMedian = recentThirtyDayValues.length === 0 ? rap : tradeSalesMedian(recentThirtyDayValues, rap)
	var medianDifference = 0
	if (salesMedian > 0) {
		medianDifference = ((rap - salesMedian) / salesMedian) * 100
	}
	return {
		salesData: normalizedSalesData,
		recentSales: recentSales,
		metrics: {
			priceIncrease: Math.round(priceIncrease * 10) / 10,
			salesMedian: salesMedian,
			medianDifference: Math.round(medianDifference * 10) / 10,
			isProbablyProjected: salesMedian > 0 && (rap / salesMedian) > 1.5
		}
	}
}

function getCollectibleItemId(details) {
	var id = details != null && typeof details.collectibleItemId === "string" ? details.collectibleItemId.trim() : ""
	if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
		return id
	}
	return null
}

async function fetchSalesData(collectibleItemId) {
	if (collectibleItemId == null) {
		return {priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0}
	}
	async function fetchURL(url) {
		return new Promise(resolve => {
			chrome.runtime.sendMessage({greeting: "GetURL", url: url}, function(data) {
				resolve(data)
			})
		})
	}
	for (var attempt = 0; attempt < 2; attempt++) {
		var livePayload = normalizeSalesDataPayload(await fetchURL("https://apis.roblox.com/marketplace-sales/v1/item/" + collectibleItemId + "/resale-data"))
		if (livePayload.priceDataPoints.length > 0) {
			return livePayload
		}
		await new Promise(function(resolve) { setTimeout(resolve, 200 * (attempt + 1)) })
	}
	return {priceDataPoints: [], volumeDataPoints: [], recentAveragePrice: 0}
}

function fetchTradeSalesContext(salesData) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_trade_sales_context", {salesData: salesData},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchValues(trades) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_trade_preview_backend", {trades: trades, form: true}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchCachedTrades() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetCachedTrades"},
			function(data) {
				resolve(data)
			}
		)
	})
}

function cacheTrade(tradeId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "DoCacheTrade", tradeId: tradeId},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchAdditionalInfo(itemId) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_additional_item_info", {itemId: itemId},
			function(data) {
				resolve(data)
			}
		)
	})
}

function requestTradeListMessage(greeting, type) {
	return new Promise(resolve => {
		var normalizedType = typeof type === "string" ? type.trim().toLowerCase() : type
		try {
			chrome.runtime.sendMessage({greeting: greeting, type: normalizedType},
				function(data) {
					resolve(chrome.runtime.lastError || !Array.isArray(data) ? null : data)
				}
			)
		} catch (e) {
			console.warn("[RoPro] Trade list request failed:", e)
			resolve(null)
		}
	})
}

function fetchTradesType(type) {
	return requestTradeListMessage("GetTrades", type)
}

function fetchTradesData(type) {
	return requestTradeListMessage("GetTradesData", type)
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function declineTrade(tradeId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "DeclineTrade", tradeId: tradeId}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchInventory(userID) {
	return ensureTradeInventory(userID)
}

function requestInventory(greeting, userID, timeoutMs, prewarm = false) {
	return new Promise(resolve => {
		var settled = false
		var timeout = setTimeout(function() {
			if (settled) return
			settled = true
			resolve({ok: false, error: "Inventory request timed out.", data: []})
		}, timeoutMs)
		chrome.runtime.sendMessage({greeting: greeting, userID: userID, prewarm: prewarm === true}, function(data) {
			if (settled) return
			settled = true
			clearTimeout(timeout)
			resolve(data)
		})
	})
}

function getTradeInventoryError(result) {
	if (!result) return "Failed to load inventory."
	if (typeof result.error === "string" && result.error.length > 0) {
		return result.error
	}
	return "Failed to load inventory."
}

async function ensureTradeInventory(userID) {
	var tradableResult = await requestInventory("GetUserTradableInventory", userID, 12000)
	if (tradableResult && tradableResult.ok === true && Array.isArray(tradableResult.data)) {
		return tradableResult.data
	}
	throw new Error(getTradeInventoryError(tradableResult))
}

function prewarmTradeTradableInventoryForCurrentUser() {
	if (tradeTradableInventoryPrewarmDone) {
		return
	}
	tradeTradableInventoryPrewarmDone = true
	fetchUserID().then(function(userId) {
		var safeUserId = parseInt(userId)
		if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
			return
		}
		requestInventory("GetUserTradableInventory", safeUserId, 12000, true)
	})
}


function fetchUserID() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetUserID"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function flagTrader(userId, reqType) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_flag_trader", {userId: userId, reqType: reqType}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

function getLocalStorage(key) {
  return roproApiAdapter.getLocalStorage(key);
}

function getIdFromCard(item, suppressMissReport) {
	if (item == null || typeof item.querySelectorAll !== "function") { return null }
	var anchorSelector = 'a[href*="/catalog/"], a[href*="/bundles/"]'
	var anchors = []
	if (typeof item.matches === "function" && item.matches(anchorSelector)) { anchors.push(item) }
	var descendants = item.querySelectorAll(anchorSelector)
	for (var i = 0; i < descendants.length; i++) { anchors.push(descendants[i]) }
	var ancestor = item.parentElement
	for (var depth = 0; ancestor != null && depth < 4; depth++) {
		if (typeof ancestor.matches === "function" && ancestor.matches(anchorSelector)) { anchors.push(ancestor) }
		ancestor = ancestor.parentElement
	}
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var anchor = anchors[anchorIndex]
		if (typeof anchor.closest === "function" && anchor.closest('.ropro-trade-thumb-rolimons-link, .ropro-rolimons-icon, .rolimons-user-link') != null) { continue }
		var href = String(anchor.getAttribute("href") || "")
		if (/^\s*[a-z0-9.+-]*:/i.test(href) && !/^\s*https?:/i.test(href)) { continue }
		var match = href.match(/\/(?:catalog|bundles)\/(\d+)/i)
		if (match && parseInt(match[1]) > 0) { return match[1] }
	}
	if (suppressMissReport !== true && !getIdFromCard._missReported) {
		getIdFromCard._missReported = true
		if (typeof catchAndLog === "function") {
			catchAndLog("ERR-PG-5160", "trade_card_asset_id")(new Error("no catalog anchor on trade card"))
		}
		if (typeof RoProBreadcrumb !== "undefined" && RoProBreadcrumb != null) {
			RoProBreadcrumb.log('selector', 'tradeCardAssetIdMiss', {
				selector: anchorSelector,
				page: typeof location !== "undefined" ? location.pathname : ""
			})
		}
	}
	return null
}

function getIdFromTradeCard(item) {
	if (item == null || typeof item.getElementsByClassName !== "function") { return null }
	var anchorId = getIdFromCard(item, true)
	if (anchorId != null) {
		return anchorId
	}
	var thumbnailContainers = item.getElementsByClassName('thumbnail-2d-container')
	for (var i = 0; i < thumbnailContainers.length; i++) {
		var targetId = String(thumbnailContainers[i].getAttribute("thumbnail-target-id") || "")
		if (/^\d+$/.test(targetId) && parseInt(targetId) > 0) {
			return targetId
		}
	}
	return getIdFromCard(item)
}

function getVisibleTradeItemIds() {
	var itemIds = []
	var itemCards = document.getElementsByClassName("item-card-container")
	for (var i = 0; i < itemCards.length; i++) {
		var item = itemCards[i]
		var cardId = getIdFromCard(item)
		if (cardId != null) {
			itemIds.push(cardId)
		}
	}
	var tradeItems = document.getElementsByClassName("trade-request-item")
	for (var j = 0; j < tradeItems.length; j++) {
		if (tradeItems[j].getElementsByClassName('thumbnail-2d-container')[0] != undefined) {
			var tradeCardId = getIdFromTradeCard(tradeItems[j])
			if (tradeCardId != null) {
				itemIds.push(tradeCardId)
			}
		}
	}
	return itemIds
}

async function getJSON(itemIds) {
	var itemJSON = await fetchItems(itemIds)
	return itemJSON
}

function addRecentSaleCard(sale) {
	oldRAP = parseInt(sale.oldrap)
	newRAP = parseInt(sale.newrap)
	if (!Number.isFinite(oldRAP) || oldRAP <= 0) {
		oldRAP = 1
	}
	if (!Number.isFinite(newRAP) || newRAP < 0) {
		newRAP = 0
	}
	price = Math.max(((newRAP - oldRAP) * -10 - oldRAP) / -1, 1)
	percentChange = (((newRAP - oldRAP) / oldRAP) * 100).toFixed(1)
	trendGlyph = newRAP >= oldRAP ? "▲" : "▼"
	trendColor = newRAP >= oldRAP ? "#6ED102" : "#CC0700"
	recentSaleCardHTML = `<li class="recent-sale-card" style="position:relative;padding:15px;padding-right:0px;padding-left:0px;padding-top:0px;padding-bottom:0px;margin-bottom:0px;margin-top:5px;"><div style="width:90%;padding:5px;background-color:#393B3D;margin-left:0px;border-radius:4px;margin-left:5%;" class="icon-text-wrapper clearfix icon-robux-price-container">
	<span class="item-card-price-trend-icon" style="color:${trendColor};font-weight:700;display:inline-block;width:14px;text-align:center;">${trendGlyph}</span><span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
	<b class="text-robux-md wait-for-i18n-format-render item-card-rap">${addCommas(price)}</b>
	</div><div style="position:absolute;right:12px;top:8px;font-size:12px;color:gray;">${formatTime(parseInt(sale.date)*1000)}</div>
	<div class="recent-sale-more-info" style="position:absolute;left:-162px;top:-20px;font-size:12px;color:white;background-color:#393B3D;min-width:165px;height:85px;border-radius:7px;filter: drop-shadow(${percentChange >= 0 ? "#39ff14" : "#ff073a"} 0px 0px 2px);padding:5px;text-align:center;"><div style="width:60%;font-size:12px;float:left;"><b><u>New RAP</u><div><span class="icon-robux-white-16x16 wait-for-i18n-format-render" style="transform:scale(0.8);"></span><b class="text-robux-md wait-for-i18n-format-render item-card-rap" style="font-size:12px;">${addCommas(parseInt(newRAP))}</b></div></b><b><u>Old RAP</u><div><span class="icon-robux-white-16x16 wait-for-i18n-format-render" style="transform:scale(0.8);"></span><b class="text-robux-md wait-for-i18n-format-render item-card-rap" style="font-size:12px;">${addCommas(parseInt(oldRAP))}</b></div></b></div><div style="display:inline-block;width:40%;float:right;"><div style="margin-top:25px;font-size:18px;font-weight:bold;color:${percentChange >= 0 ? "#39ff14" : "#ff073a"};">${percentChange >= 0 ? "+" + Math.abs(percentChange): percentChange}%</div></div></div>
	</li>`
	div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = recentSaleCardHTML
	document.getElementById('recentSalesList').appendChild(div)
}

var tryOnItemID = null;

var foregroundOpacity = undefined;

var tradeTradableInventoryPrewarmDone = false;
var tradeWindowOfferObserver = null;
var tradeWindowOfferObserverTarget = null;
var tradeWindowOfferRefreshTimer = null;
var tradeWindowOfferRefreshInFlight = false;
var tradeWindowOfferRefreshPending = false;
var tradeOfferKnownThumbnailByAssetId = {}

function clearTradeItemGraphLoader(infoCard) {
	var graphLoader = infoCard.querySelector('#itemGraphLoading')
	if (graphLoader && graphLoader.parentNode) {
		graphLoader.remove()
	}
}

function renderTradeItemCardRateLimited(infoCard, itemid) {
	var nameEl = infoCard.getElementsByClassName('item-card-name')[0]
	if (nameEl) { nameEl.textContent = roproApiAdapter.LOAD_FAILURE_TITLE }
	var creatorEl = infoCard.getElementsByClassName('item-card-creator')[0]
	if (creatorEl) {
		creatorEl.textContent = roproApiAdapter.LOAD_FAILURE_RETRY
		creatorEl.removeAttribute('href')
		creatorEl.style.cursor = 'pointer'
		creatorEl.style.textDecoration = 'underline'
		creatorEl.onclick = function(e) {
			if (e != null) { e.preventDefault() }
			formatCard(itemid, infoCard)
		}
	}
	var bestEl = infoCard.getElementsByClassName('item-card-bestprice')[0]
	if (bestEl) { bestEl.textContent = "—" }
	var rapEl = infoCard.getElementsByClassName('item-card-rap')[0]
	if (rapEl) { rapEl.textContent = "—" }
	clearTradeItemGraphLoader(infoCard)
}

async function formatCard(itemid, infoCard) {
	var itemCardLoadingEl = infoCard.getElementsByClassName('item-card-loading')[0]
	try {
		await formatCardInner(itemid, infoCard)
	} catch (e) {
		tryOnItemID = -1
		clearTradeItemGraphLoader(infoCard)
		catchAndLog("ERR-PG-5150", "trade_item_card_format")(e)
	} finally {
		if (itemCardLoadingEl && itemCardLoadingEl.parentNode) {
			itemCardLoadingEl.remove()
		}
	}
}

async function formatCardInner(itemid, infoCard) {
	tryOnItemID = itemid
	tryOnURL = fetchAssetsView(itemid)
	details = await fetchItemDetails(itemid)
	if (details && details.__rateLimited === true) {
		tryOnItemID = -1
		renderTradeItemCardRateLimited(infoCard, itemid)
		return
	}
	if (!details || typeof details !== "object") {
		details = {}
	}
	if (typeof details.creatorName !== "string") {
		details.creatorName = "Roblox"
	}
	if (!Number.isFinite(parseInt(details.creatorTargetId))) {
		details.creatorTargetId = 1
	}
	if (typeof details.name !== "string" || details.name.length == 0) {
		details.name = "Unknown Item"
	}
	var normalizedLowestPrice = Number.isFinite(parseInt(details.lowestPrice)) ? parseInt(details.lowestPrice) : 0
	var itemIsOffsale = isCatalogItemOffsale(details)
	var collectibleItemId = getCollectibleItemId(details)
	var salesData = normalizeSalesDataPayload(await fetchSalesData(collectibleItemId))
	var rawSalesContext = await fetchTradeSalesContext(salesData)
	var salesContextVerificationRequired = roproApiAdapter.isVerificationRequired(rawSalesContext)
	var salesContext
	if (salesContextVerificationRequired) {
		salesContext = {salesData: salesData, recentSales: [], metrics: normalizeSalesTrendMetricsPayload(null)}
	} else if (isTradeLogicErrorPayload(rawSalesContext)) {
		salesContext = buildTradeSalesContextFallback(salesData)
	} else {
		salesContext = parseTradeSalesContext(rawSalesContext)
	}
	salesData = salesContext.salesData
	var recentSales = salesContext.recentSales
	var salesMetrics = salesContext.metrics
	var additionalInfo = await fetchAdditionalInfo(itemid)
	if (!additionalInfo || typeof additionalInfo !== "object") {
		additionalInfo = {}
	}
	itemCardLoading = infoCard.getElementsByClassName('item-card-loading')[0]
	itemCardName = infoCard.getElementsByClassName('item-card-name')[0]
	itemCardNameContainer = infoCard.getElementsByClassName('item-name-container')[0]
	itemCardCreator = infoCard.getElementsByClassName('item-card-creator')[0] 
	itemCardBestPrice = infoCard.getElementsByClassName('item-card-bestprice')[0]
	itemCardRAP = infoCard.getElementsByClassName('item-card-rap')[0]
	itemCardPriceTrend = infoCard.getElementsByClassName('item-card-price-trend')[0]
	itemCardPriceTrendIcon = infoCard.getElementsByClassName('item-card-price-trend-icon')[0]
	itemCardAcronym = infoCard.getElementsByClassName('item-card-acronym')[0]
	itemCardIFrame = infoCard.getElementsByClassName('item-card-iframe')[0]
	itemCardCreator.onclick = null
	itemCardCreator.style.cursor = ''
	itemCardCreator.style.textDecoration = ''
	itemCardCreator.textContent = stripTags(details.creatorName)
	itemCardCreator.href = getSafeCreatorProfileLink(details.creatorTargetId) || "https://www.roblox.com/users/1/profile/"
	itemCardName.textContent = stripTags(details.name)
	itemCardBestPrice.textContent = itemIsOffsale ? "Offsale" : addCommas(normalizedLowestPrice)
	var previewHeight = 296 - itemCardNameContainer.getBoundingClientRect().height
	if (!Number.isFinite(previewHeight) || previewHeight < 170) {
		previewHeight = 170
	}
	itemCardIFrame.style.height = previewHeight + "px"
	infoCard.getElementsByClassName('item-sales-data')[0].value = JSON.stringify(salesData)
	infoCard.getElementsByClassName('item-graph-form')[0].submit()
	infoCard.getElementsByClassName('item-card-graph')[0].setAttribute('loaded', 'true')

	var rap = Number.isFinite(parseInt(salesData.recentAveragePrice)) ? parseInt(salesData.recentAveragePrice) : 0
	var priceIncrease = Number.isFinite(parseFloat(salesMetrics.priceIncrease)) ? parseFloat(salesMetrics.priceIncrease) : 0
	var salesMedian = Number.isFinite(parseFloat(salesMetrics.salesMedian)) ? parseFloat(salesMetrics.salesMedian) : rap
	var trendIsNegative = priceIncrease < 0
	var priceIncreaseText = (Math.round(priceIncrease * 10) / 10).toFixed(1)
	if (salesContextVerificationRequired) {
		itemCardPriceTrendIcon.textContent = ""
		itemCardPriceTrend.textContent = "—"
	} else {
		itemCardPriceTrendIcon.innerText = trendIsNegative ? "▼" : "▲"
		itemCardPriceTrendIcon.style.color = trendIsNegative ? "#CC0700" : "#7FD60D"

		itemCardPriceTrend.textContent = priceIncreaseText + "%"
		var tradeTrendPeriodNode = document.createElement('p')
		tradeTrendPeriodNode.setAttribute('style', 'font-size:9px;display:inline-block;margin-left:5px;')
		tradeTrendPeriodNode.textContent = " Past Month"
		itemCardPriceTrend.appendChild(tradeTrendPeriodNode)
	}

	if (salesMetrics.isProbablyProjected && salesMedian > 0) {
		possiblyProjectedHTML = `<img src="${chrome.runtime.getURL('/images/warning_symbol.png')}" style="width:40px;float:left;margin-left:40px;"><b style="font-size:14px;float:right;margin-right:40px;"> Probably Projected</b><br><p style="font-size:10px;text-align:right;display:inline-block;float:right;margin-top:-3px;margin-right:40px;">RAP ${Math.round((rap - salesMedian) / salesMedian * 100)}% Above Median</p>`
		div = document.createElement('div')
		div.setAttribute('style', 'left:8px;top:250px;position:absolute;background-color:#393b3d;padding:10px;border-radius:5px;filter: drop-shadow(#F9CE3A 0px 0px 5px);width:290px;')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = possiblyProjectedHTML
		infoCard.childNodes[0].appendChild(div)	
	}

	itemCardRAP.textContent = addCommas(parseInt(salesData.recentAveragePrice))

	infoCard.getElementsByClassName('item-card-acronym')[0].textContent = 'acronym' in additionalInfo
		? stripTags(additionalInfo['acronym'] == null ? "None" : additionalInfo['acronym'])
		: "—"

  for (var i = 0; i < recentSales.length; i++) {
		addRecentSaleCard(recentSales[i])
	}
	if (salesContextVerificationRequired) {
		var recentSalesList = infoCard.querySelector('#recentSalesList')
		if (recentSalesList != null) {
			roproApiAdapter.showVerificationPrompt(recentSalesList.parentNode, {
				surface: "trade_item_card",
				message: "Verify your RoPro user, then reload this page to see sales trends.",
				before: recentSalesList
			})
		}
	}

	if (itemCardLoading && itemCardLoading.parentNode) {
		itemCardLoading.remove()
	}
	tryOnURL = await tryOnURL
	var safeTryOnSrc = buildSafeTradeTryOnFrameSrc(tryOnURL) || "https://ropro.io/render?background=preview"
	itemCardIFrame.src = safeTryOnSrc
}

function getSafeCreatorProfileLink(creatorId) {
	if (
		typeof roproApiAdapter == null ||
		typeof roproApiAdapter.getSafeRobloxProfileUrl !== "function"
	) {
		return null
	}
	var normalizedCreatorId = parseInt(creatorId)
	if (!Number.isFinite(normalizedCreatorId) || normalizedCreatorId <= 0) {
		return null
	}
	return roproApiAdapter.getSafeRobloxProfileUrl(
		"https://www.roblox.com/users/" + normalizedCreatorId + "/profile/"
	)
}

function buildSafeTradeTryOnFrameSrc(tryOnURL) {
	if (
		typeof roproApiAdapter == null ||
		typeof roproApiAdapter.getSafeUpgradeUrl !== "function"
	) {
		return null
	}
	try {
		var baseRenderUrl = "https://ropro.io/render"
		var normalizedQuery = normalizeRobloxRenderUrlToken(tryOnURL)
		var renderSrc = baseRenderUrl
		if (normalizedQuery.length > 0) {
			renderSrc += "?" + normalizedQuery
		}
		renderSrc += (normalizedQuery.length > 0 ? "&" : "?") + "background=preview"
		return roproApiAdapter.getSafeUpgradeUrl(renderSrc)
	} catch (e) {
		return null
	}
}

