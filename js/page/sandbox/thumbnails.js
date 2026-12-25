
var activeBatch = null
var assetBatch = new Set()
var itemBatch = {}

async function fetchAssetDetails(assetId) {
	return new Promise(async resolve => {
		assetBatch.add(assetId)
		if (activeBatch == null) {
			activeBatch = new Promise(resolveBatch => {
				setTimeout(function() {
					try {
						activeBatch = null
						var items = []
						var batch = Array.from(assetBatch)
						assetBatch = new Set()
						for (var i = 0; i < batch.length; i++) {
							items.push(`{"id":${parseInt(batch[i])},"itemType":"Asset"}`)
						}
						chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://catalog.roblox.com/v1/catalog/items/details", jsonData: `{"items":[${items.join(",")}]}`}, 
							function(data) {
								var rows = data != null && typeof data == "object" && Array.isArray(data.data) ? data.data : null
								if (rows == null) {
									console.warn("RoPro: sandbox item details batch returned no data (Roblox rate limit or lookup failure)")
									resolveBatch()
									return
								}
								for (var i = 0; i < rows.length; i++) {
									var row = rows[i]
									if (row == null || typeof row != "object") {
										continue
									}
									itemBatch[row.id] = row
								}
								resolveBatch()
						})
					} catch(e) {
						catchAndLog("ERR-PG-5141", "sandbox_item_details_batch")(e)
						resolveBatch()
					}
				}, 500)
			})
		}
		await activeBatch
		if (itemBatch.hasOwnProperty(assetId)) {
			resolve(itemBatch[assetId])
		} else {
			resolve({"id":-1,"itemType":"Asset","assetType":41,"name":"Error","description":"","productId":-1,"genres":["All"],"itemStatus":[],"itemRestrictions":[],"creatorHasVerifiedBadge":true,"creatorType":"User","creatorTargetId":1,"creatorName":"Roblox","price":0,"offSaleDeadline":null})
		}
	})
}

function fetchLimitedSellers(assetId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://economy.roblox.com/v1/assets/" + assetId + "/resellers?cursor=&limit=10"}, 
			function(data) {
					resolve(data)
			})
	})
}

var thumbnailCache = {}
var thumbnailPendingRequests = {}
var thumbnailBatchQueuedIds = new Set()
var thumbnailBatchTimer = null
var thumbnailFallbackUrl = chrome.runtime.getURL('/images/empty.png')
var thumbnailKnownFallbackToken = "5d30ea2e004abe68a2db3b0d19fff763/420/420/Hat/Png"
var robuxIconUrl = chrome.runtime.getURL('/images/robux_icon.svg')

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
	if (/^http:\/\//i.test(url)) {
		url = url.replace(/^http:\/\//i, "https://")
	}
	if (url.indexOf(thumbnailKnownFallbackToken) !== -1) {
		return null
	}
	if (typeof roproApiAdapter.getSafeImageUrl === "function") {
		var safeUrl = roproApiAdapter.getSafeImageUrl(url)
		if (safeUrl == null) {
			if (
				isLikelySafeImageHost(url) &&
				/^https?:\/\/.*/i.test(url) &&
				url.indexOf(thumbnailKnownFallbackToken) === -1
			) {
				return url
			}
			return null
		}
		if (safeUrl.indexOf(thumbnailKnownFallbackToken) !== -1) {
			return null
		}
		return safeUrl
	}
	if (!isLikelySafeImageHost(url)) {
		return null
	}
	if (!/^https?:\/\//i.test(url)) {
		return null
	}
	if (url.indexOf(thumbnailKnownFallbackToken) !== -1) {
		return null
	}
	return url
}

function isLikelySafeImageHost(rawUrl) {
	if (typeof rawUrl !== "string") {
		return false
	}
	if (!/^https?:\/\//i.test(rawUrl)) {
		return false
	}
	try {
		var parsedUrl = new URL(rawUrl)
		if (parsedUrl.protocol !== "https:") {
			return false
		}
		var hostname = parsedUrl.hostname.toLowerCase()
		if (
			hostname === "cdn.ropro.io" ||
			hostname === "node.ropro.io" ||
			hostname === "assetdelivery.roblox.com" ||
			hostname === "www.ropro.io" ||
			hostname === "ropro.io"
		) {
			return true
		}
		if (
			hostname.endsWith(".rbxcdn.com") ||
			hostname.endsWith(".roblox.com") ||
			hostname.endsWith(".ropro.io")
		) {
			return true
		}
	} catch (e) {}
	return false
}

function applyAssetThumbnail(id, url) {
	var normalizedId = parseInt(id)
	var normalizedUrl = normalizeAssetThumbnailUrl(url) || thumbnailFallbackUrl
	$('.ropro-image-' + normalizedId).each(function() {
		this.onerror = function() {
			this.onerror = null
			this.src = thumbnailFallbackUrl
		}
		this.src = normalizedUrl
	})
}

function queueAssetThumbnailBatchFlush() {
	if (thumbnailBatchTimer != null) {
		return
	}
	thumbnailBatchTimer = setTimeout(flushAssetThumbnailBatchQueue, 40)
}

function fetchAssetThumbnailBatch(ids) {
	return new Promise(resolve => {
		if (!Array.isArray(ids) || ids.length === 0) {
			resolve({})
			return
		}
		var settled = false
		var timeout = setTimeout(function() {
			if (settled) {
				return
			}
			settled = true
			resolve({})
		}, 10000)
		var payload = []
		for (var i = 0; i < ids.length; i++) {
			var normalizedId = parseInt(ids[i])
			if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
				continue
			}
			payload.push({
				requestId: normalizedId + ":Asset:150x150:Webp",
				type: "Asset",
				targetId: String(normalizedId),
				size: "150x150",
				format: "Webp"
			})
		}
		if (payload.length === 0) {
			clearTimeout(timeout)
			resolve({})
			return
		}
		chrome.runtime.sendMessage(
			{greeting: "PostValidatedURL", url: "https://thumbnails.roblox.com/v1/batch", jsonData: payload},
			function(data) {
				if (settled) {
					return
				}
				settled = true
				clearTimeout(timeout)
				var urlsById = {}
				if (data != null && typeof data === "object" && Array.isArray(data.data)) {
					for (var j = 0; j < data.data.length; j++) {
						var row = data.data[j]
						var rowId = parseInt(row != null ? row.targetId : NaN)
						if (!Number.isFinite(rowId) || rowId <= 0) {
							if (row != null && typeof row.requestId === "string") {
								rowId = parseInt(row.requestId.split(":")[0])
							}
						}
						if (!Number.isFinite(rowId) || rowId <= 0) {
							continue
						}
						var normalizedUrl = normalizeAssetThumbnailUrl(row)
						if (normalizedUrl != null) {
							urlsById[rowId] = normalizedUrl
						}
					}
				}
				resolve(urlsById)
			}
		)
	})
}

async function flushAssetThumbnailBatchQueue() {
	thumbnailBatchTimer = null
	var queuedIds = Array.from(thumbnailBatchQueuedIds)
	thumbnailBatchQueuedIds = new Set()
	if (queuedIds.length === 0) {
		return
	}
	var urlsById = await fetchAssetThumbnailBatch(queuedIds)
	for (var i = 0; i < queuedIds.length; i++) {
		var normalizedId = parseInt(queuedIds[i])
		if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
			continue
		}
		var resolvedUrl = urlsById.hasOwnProperty(normalizedId)
			? urlsById[normalizedId]
			: thumbnailFallbackUrl
		if (resolvedUrl !== thumbnailFallbackUrl) {
			thumbnailCache[normalizedId] = resolvedUrl
		}
		applyAssetThumbnail(normalizedId, resolvedUrl)
		if (thumbnailPendingRequests.hasOwnProperty(normalizedId)) {
			thumbnailPendingRequests[normalizedId].resolve(resolvedUrl)
			delete thumbnailPendingRequests[normalizedId]
		}
	}
}

function setAssetThumbnail(id) {
	var normalizedId = parseInt(id)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return Promise.resolve(thumbnailFallbackUrl)
	}
	if (thumbnailCache.hasOwnProperty(normalizedId)) {
		applyAssetThumbnail(normalizedId, thumbnailCache[normalizedId])
		return Promise.resolve(thumbnailCache[normalizedId])
	}
	if (thumbnailPendingRequests.hasOwnProperty(normalizedId)) {
		return thumbnailPendingRequests[normalizedId].promise
	}
	var pendingResolve = null
	var pendingPromise = new Promise(resolve => {
		pendingResolve = resolve
	})
	thumbnailPendingRequests[normalizedId] = {
		promise: pendingPromise,
		resolve: pendingResolve
	}
	thumbnailBatchQueuedIds.add(normalizedId)
	if (thumbnailBatchQueuedIds.size >= 50) {
		if (thumbnailBatchTimer != null) {
			clearTimeout(thumbnailBatchTimer)
			thumbnailBatchTimer = null
		}
		flushAssetThumbnailBatchQueue()
	} else {
		queueAssetThumbnailBatchFlush()
	}
	return pendingPromise
}

function setAssetThumbnailBulk(ids) {
	if (!Array.isArray(ids)) {
		return Promise.resolve([])
	}
	var requests = []
	var seen = {}
	for (var i = 0; i < ids.length; i++) {
		var normalizedId = parseInt(ids[i])
		if (!Number.isFinite(normalizedId) || normalizedId <= 0 || seen.hasOwnProperty(normalizedId)) {
			continue
		}
		seen[normalizedId] = true
		requests.push(setAssetThumbnail(normalizedId))
	}
	return Promise.all(requests)
}
