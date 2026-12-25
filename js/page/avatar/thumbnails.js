var thumbnailCache = {}
var thumbnailPendingRequests = {}
var thumbnailBatchQueuedIds = new Set()
var thumbnailBatchTimer = null
var thumbnailRenderModes = {}
var thumbnailBatchMaxRetries = 2
var thumbnailBatchRequestChunkSize = 60
var thumbnailDeferredRetryCounts = {}
var thumbnailDeferredRetryMax = 1

function extractThumbnailUrlFromResponse(value) {
	if (typeof value === "string") {
		return value
	}
	if (value == null || typeof value !== "object") {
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
	if (typeof roproApiAdapter.getSafeImageUrl === "function") {
		var safeUrl = roproApiAdapter.getSafeImageUrl(url.startsWith("//") ? "https:" + url : url)
		if (safeUrl == null || safeUrl.indexOf(thumbnailKnownFallbackToken) !== -1) {
			return null
		}
		return safeUrl
	}
	if (url.indexOf("//") === 0) {
		url = "https:" + url
	}
	if (/^http:\/\//i.test(url)) {
		url = url.replace(/^http:\/\//i, "https://")
	}
	if (
		!/^https?:\/\//i.test(url) &&
		!/^chrome-extension:\/\//i.test(url) &&
		!/^safari-web-extension:\/\//i.test(url)
	) {
		return null
	}
	if (url.indexOf(thumbnailKnownFallbackToken) !== -1) {
		return null
	}
	return url
}

function getThumbnailRenderMode(id) {
	var normalizedId = parseInt(id)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return {setSrc: true, setDataSrc: false}
	}
	if (!thumbnailRenderModes.hasOwnProperty(normalizedId)) {
		thumbnailRenderModes[normalizedId] = {setSrc: false, setDataSrc: false}
	}
	return thumbnailRenderModes[normalizedId]
}

function shouldShowQuickEquipThumbLoader(imageNode) {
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

function setQuickEquipThumbLoaderVisible(imageNode, visible) {
	if (imageNode == null || typeof imageNode.closest !== "function") {
		return
	}
	var thumbLink = imageNode.closest('.ropro-quick-equip-thumb-link')
	if (thumbLink == null || typeof thumbLink.getElementsByClassName !== "function") {
		return
	}
	var loader = thumbLink.getElementsByClassName('ropro-quick-equip-thumb-loader')[0]
	if (loader == null) {
		return
	}
	loader.style.display = visible ? "flex" : "none"
}

function syncQuickEquipThumbLoader(imageNode, forceLoading) {
	setQuickEquipThumbLoaderVisible(imageNode, forceLoading === true || shouldShowQuickEquipThumbLoader(imageNode))
}

function bindQuickEquipThumbLoader(imageNode) {
	if (imageNode == null || typeof imageNode.addEventListener !== "function") {
		return
	}
	if (imageNode.getAttribute('data-ropro-quick-equip-loader-bound') === "1") {
		return
	}
	imageNode.setAttribute('data-ropro-quick-equip-loader-bound', "1")
	imageNode.addEventListener('load', function() {
		syncQuickEquipThumbLoader(this, false)
	})
	imageNode.addEventListener('error', function() {
		syncQuickEquipThumbLoader(this, false)
	})
}

function setQuickEquipThumbLoaderForAssetId(assetId, forceLoading) {
	var normalizedAssetId = parseInt(assetId)
	if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
		return
	}
	$('.ropro-image-' + normalizedAssetId).each(function() {
		if (this == null || typeof this.closest !== "function" || this.closest('.ropro-quick-equip-thumb-link') == null) {
			return
		}
		bindQuickEquipThumbLoader(this)
		syncQuickEquipThumbLoader(this, forceLoading === true)
	})
}

function applyAssetThumbnail(id, url) {
	var normalizedId = parseInt(id)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return thumbnailFallbackUrl
	}
	var normalizedUrl = normalizeAssetThumbnailUrl(url) || thumbnailFallbackUrl
	var mode = getThumbnailRenderMode(normalizedId)
	$('.ropro-image-' + normalizedId).each(function() {
		bindQuickEquipThumbLoader(this)
		if (mode.setSrc && normalizedUrl !== thumbnailFallbackUrl) {
			syncQuickEquipThumbLoader(this, true)
		}
		var previousDataSrc = mode.setDataSrc ? this.getAttribute("data-src") : null
		this.onerror = function() {
			this.onerror = null
			this.src = thumbnailFallbackUrl
			if (mode.setDataSrc) {
				this.setAttribute("data-src", thumbnailFallbackUrl)
			}
			syncQuickEquipThumbLoader(this, false)
		}
		if (mode.setDataSrc) {
			this.setAttribute("data-src", normalizedUrl)
		}
		if (mode.setSrc) {
			this.src = normalizedUrl
			syncQuickEquipThumbLoader(this, false)
		} else {
			if (mode.setDataSrc && previousDataSrc === "loaded" && normalizedUrl !== thumbnailFallbackUrl) {
				this.src = normalizedUrl
				this.setAttribute("data-src", "loaded")
			}
			syncQuickEquipThumbLoader(this, false)
		}
	})
	return normalizedUrl
}

function queueAssetThumbnailBatchFlush() {
	if (thumbnailBatchTimer != null) {
		return
	}
	thumbnailBatchTimer = setTimeout(flushAssetThumbnailBatchQueue, 40)
}

function fetchAssetThumbnailBatchChunk(ids) {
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
				requestId: normalizedId + ":undefined:Asset:150x150:webp:regular:0",
				type: "Asset",
				targetId: String(normalizedId),
				size: "150x150",
				format: "webp"
			})
		}
		if (payload.length === 0) {
			clearTimeout(timeout)
			resolve({})
			return
		}
		chrome.runtime.sendMessage(
			{greeting: "PostValidatedURL", url: "https://thumbnails.roblox.com/v1/batch", jsonData: payload, rlSurface: "avatar_thumbnails"},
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

async function fetchAssetThumbnailBatch(ids) {
	if (!Array.isArray(ids) || ids.length === 0) {
		return {}
	}
	var normalizedIds = []
	var seenIds = {}
	for (var i = 0; i < ids.length; i++) {
		var normalizedId = parseInt(ids[i])
		if (!Number.isFinite(normalizedId) || normalizedId <= 0 || seenIds[normalizedId]) {
			continue
		}
		seenIds[normalizedId] = true
		normalizedIds.push(normalizedId)
	}
	if (normalizedIds.length === 0) {
		return {}
	}
	var urlsById = {}
	for (var offset = 0; offset < normalizedIds.length; offset += thumbnailBatchRequestChunkSize) {
		var chunkIds = normalizedIds.slice(offset, offset + thumbnailBatchRequestChunkSize)
		var chunkUrls = await fetchAssetThumbnailBatchChunk(chunkIds)
		var chunkKeys = Object.keys(chunkUrls)
		for (var keyIndex = 0; keyIndex < chunkKeys.length; keyIndex++) {
			var chunkId = parseInt(chunkKeys[keyIndex])
			if (!Number.isFinite(chunkId) || chunkId <= 0) {
				continue
			}
			urlsById[chunkId] = chunkUrls[chunkKeys[keyIndex]]
		}
	}
	return urlsById
}

function scheduleDeferredAssetThumbnailRetry(assetId) {
	var normalizedId = parseInt(assetId)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return
	}
	var retryCount = thumbnailDeferredRetryCounts[normalizedId] || 0
	if (retryCount >= thumbnailDeferredRetryMax) {
		return
	}
	thumbnailDeferredRetryCounts[normalizedId] = retryCount + 1
	var mode = getThumbnailRenderMode(normalizedId)
	var useDataSrcOnly = mode.setDataSrc === true && mode.setSrc !== true
	setTimeout(function() {
		if (thumbnailCache.hasOwnProperty(normalizedId) || thumbnailPendingRequests.hasOwnProperty(normalizedId)) {
			return
		}
		setAssetThumbnail(normalizedId, useDataSrcOnly)
	}, 900 * (retryCount + 1))
}

async function flushAssetThumbnailBatchQueue() {
	thumbnailBatchTimer = null
	var queuedIds = Array.from(thumbnailBatchQueuedIds)
	thumbnailBatchQueuedIds = new Set()
	if (queuedIds.length === 0) {
		return
	}
	var urlsById = {}
	var unresolvedIds = queuedIds.slice()
	for (var attempt = 0; unresolvedIds.length > 0 && attempt <= thumbnailBatchMaxRetries; attempt++) {
		if (attempt > 0) {
			await new Promise(resolve => setTimeout(resolve, 220 * (attempt + 1)))
		}
		var batchUrls = await fetchAssetThumbnailBatch(unresolvedIds)
		var nextUnresolvedIds = []
		for (var unresolvedIndex = 0; unresolvedIndex < unresolvedIds.length; unresolvedIndex++) {
			var unresolvedId = parseInt(unresolvedIds[unresolvedIndex])
			if (!Number.isFinite(unresolvedId) || unresolvedId <= 0) {
				continue
			}
			if (batchUrls.hasOwnProperty(unresolvedId)) {
				urlsById[unresolvedId] = batchUrls[unresolvedId]
			} else {
				nextUnresolvedIds.push(unresolvedId)
			}
		}
		unresolvedIds = nextUnresolvedIds
	}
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
			if (thumbnailDeferredRetryCounts.hasOwnProperty(normalizedId)) {
				delete thumbnailDeferredRetryCounts[normalizedId]
			}
		} else {
			scheduleDeferredAssetThumbnailRetry(normalizedId)
		}
		applyAssetThumbnail(normalizedId, resolvedUrl)
		if (thumbnailPendingRequests.hasOwnProperty(normalizedId)) {
			thumbnailPendingRequests[normalizedId].resolve(resolvedUrl)
			delete thumbnailPendingRequests[normalizedId]
		}
	}
	var quickEquipInventoryList = document.getElementById('quickEquipInventoryList')
	if (quickEquipInventoryList != null) {
		loadScrollImage(quickEquipInventoryList)
	}
	if (quickEquipActiveUserId > 0) {
		scheduleQuickEquipThumbnailCacheSave(quickEquipActiveUserId)
	}
}

function setAssetThumbnail(id, dataSrc = false) {
	var normalizedId = parseInt(id)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return Promise.resolve(thumbnailFallbackUrl)
	}
	var mode = getThumbnailRenderMode(normalizedId)
	if (dataSrc) {
		mode.setDataSrc = true
	} else {
		mode.setSrc = true
	}
	if (thumbnailCache.hasOwnProperty(normalizedId)) {
		return Promise.resolve(applyAssetThumbnail(normalizedId, thumbnailCache[normalizedId]))
	}
	if (thumbnailPendingRequests.hasOwnProperty(normalizedId)) {
		if (!dataSrc) {
			setQuickEquipThumbLoaderForAssetId(normalizedId, true)
		}
		return thumbnailPendingRequests[normalizedId].promise
	}
	if (!dataSrc) {
		setQuickEquipThumbLoaderForAssetId(normalizedId, true)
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

