var currentQueryExperience = ""
var currentQueryItem = ""
var thumbnailsDict = {}
var itemThumbnailsDict = {}
var queryDictExperience = {}
var queryDictItem = {}
var currentSearchInput = null
var quickItemSearch = false
var experienceQuickSearch = false
var quickPlayThumbnailFallbackToken = "5d30ea2e004abe68a2db3b0d19fff763"
var searchSession = "ropro-" + randomString(4) + "-" + randomString(4) + "-" + randomString(4) + "-" + randomString(12)

function insertAfter(newNode, existingNode) {
    existingNode.parentNode.insertBefore(newNode, existingNode.nextSibling);
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function fetchGameSearch(keyword) {
	return new Promise(resolve => {
		var encodedKeyword = encodeURIComponent(String(keyword == null ? "" : keyword));
		var encodedSession = encodeURIComponent(String(searchSession == null ? "" : searchSession));
		chrome.runtime.sendMessage({greeting: "GetURL", url:`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodedKeyword}&pageToken=&sessionId=${encodedSession}&pageType=Game`},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchItemSearch(keyword) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_item_search", {q: keyword},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchItemThumbnail(itemId, isBundle) {
	return new Promise(resolve => {
		var normalizedItemId = parseInt(itemId)
		if (!Number.isFinite(normalizedItemId) || normalizedItemId <= 0) {
			resolve(null)
			return
		}
		var settled = false
		var timeout = setTimeout(function() {
			if (settled) {
				return
			}
			settled = true
			resolve(null)
		}, 10000)
		if (isBundle) {
			var bundleThumbnailUrl = buildBundleThumbnailUrl(normalizedItemId)
			if (bundleThumbnailUrl == null) {
				if (!settled) {
					settled = true
					clearTimeout(timeout)
				}
				resolve(null)
				return
			}
			chrome.runtime.sendMessage(
				{greeting: "GetURL", url: bundleThumbnailUrl},
				function(data) {
					if (settled) {
						return
					}
					settled = true
					clearTimeout(timeout)
					resolve(data)
				}
			)
			return
		}
		var payload = [{
			requestId: normalizedItemId + ":Asset:150x150:Webp",
			type: "Asset",
			targetId: String(normalizedItemId),
			size: "150x150",
			format: "Webp"
		}]
		chrome.runtime.sendMessage(
			{greeting: "PostValidatedURL", url: "https://thumbnails.roblox.com/v1/batch", jsonData: payload},
			function(data) {
				if (settled) {
					return
				}
				settled = true
				clearTimeout(timeout)
				resolve(data)
			}
		)
	})
}

function fetchThumbnail(universeId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://thumbnails.roblox.com/v1/games/icons?universeIds=" + parseInt(universeId) + "&size=150x150&format=Png&isCircular=false"},
			function(data) {
				resolve(data)
			}
		)
	})
}

function randomString(length) {
    let result = '';
    const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const charactersLength = characters.length;
    let counter = 0;
    while (counter < length) {
      result += characters.charAt(Math.floor(Math.random() * charactersLength));
      counter += 1;
    }
    return result;
}

function normalizeQuickPlayPayload(payload) {
	var parsedPayload = payload
	if (typeof parsedPayload == "string") {
		var normalizedPayload = parsedPayload.trim()
		if (normalizedPayload.length == 0 || normalizedPayload.toUpperCase() == "ERROR") {
			return null
		}
		try {
			parsedPayload = JSON.parse(normalizedPayload)
		} catch (e) {
			return null
		}
	}
	if (parsedPayload == null || typeof parsedPayload !== "object") {
		return null
	}
	return parsedPayload
}

function normalizeQuickPlayGameSearchResults(payload) {
	var parsedPayload = normalizeQuickPlayPayload(payload)
	if (parsedPayload == null) {
		return []
	}
	if (Array.isArray(parsedPayload.searchResults)) {
		return parsedPayload.searchResults
	}
	if (Array.isArray(parsedPayload.results)) {
		return parsedPayload.results
	}
	if (Array.isArray(parsedPayload.data)) {
		return parsedPayload.data
	}
	if (parsedPayload.data != null && typeof parsedPayload.data === "object") {
		if (Array.isArray(parsedPayload.data.searchResults)) {
			return parsedPayload.data.searchResults
		}
		if (Array.isArray(parsedPayload.data.results)) {
			return parsedPayload.data.results
		}
	}
	return []
}

function normalizeQuickPlayItemSearchPayload(payload) {
	var parsedPayload = normalizeQuickPlayPayload(payload)
	if (parsedPayload == null) {
		return null
	}
	if (Array.isArray(parsedPayload)) {
		if (parsedPayload.length == 0) {
			return null
		}
		return normalizeQuickPlayItemSearchPayload(parsedPayload[0])
	}
	if (parsedPayload.item != null) {
		var nestedItem = normalizeQuickPlayItemSearchPayload(parsedPayload.item)
		if (nestedItem != null) {
			return nestedItem
		}
	}
	if (parsedPayload.data != null) {
		var nestedDataItem = normalizeQuickPlayItemSearchPayload(parsedPayload.data)
		if (nestedDataItem != null) {
			return nestedDataItem
		}
	}
	var itemId = parseInt(parsedPayload.id)
	if (!Number.isFinite(itemId) || itemId <= 0) {
		return null
	}
	return Object.assign({}, parsedPayload, {id: itemId})
}

function normalizeQuickPlayItemJson(payload) {
	var parsedPayload = normalizeQuickPlayPayload(payload)
	if (Array.isArray(parsedPayload)) {
		return parsedPayload
	}
	if (parsedPayload != null && typeof parsedPayload === "object" && Array.isArray(parsedPayload.data)) {
		return parsedPayload.data
	}
	return null
}

function extractQuickPlayThumbnailUrl(payload) {
	if (typeof payload === "string") {
		return payload
	}
	if (payload == null || typeof payload !== "object") {
		return null
	}
	if (Array.isArray(payload)) {
		for (var i = 0; i < payload.length; i++) {
			var nestedUrl = extractQuickPlayThumbnailUrl(payload[i])
			if (typeof nestedUrl === "string") {
				return nestedUrl
			}
		}
		return null
	}
	if (typeof payload.imageUrl === "string") {
		return payload.imageUrl
	}
	if (typeof payload.thumbnailUrl === "string") {
		return payload.thumbnailUrl
	}
	if (typeof payload.url === "string") {
		return payload.url
	}
	if (Array.isArray(payload.data) && payload.data.length > 0) {
		return extractQuickPlayThumbnailUrl(payload.data[0])
	}
	return null
}

function normalizeQuickPlayAssetThumbnailUrl(payload) {
	var rawUrl = extractQuickPlayThumbnailUrl(payload)
	if (typeof rawUrl !== "string") {
		return null
	}
	var thumbnailUrl = rawUrl.trim()
	if (thumbnailUrl.length == 0 || thumbnailUrl.toUpperCase() == "ERROR") {
		return null
	}
	if (thumbnailUrl.indexOf("//") == 0) {
		thumbnailUrl = "https:" + thumbnailUrl
	}
	if (typeof roproApiAdapter.getSafeImageUrl === "function") {
		var safeThumbnailUrl = roproApiAdapter.getSafeImageUrl(thumbnailUrl)
		if (safeThumbnailUrl == null || safeThumbnailUrl.indexOf(quickPlayThumbnailFallbackToken) !== -1) {
			return null
		}
		return safeThumbnailUrl
	}
	thumbnailUrl = normalizeQuickPlayImageUrl(thumbnailUrl)
	if (thumbnailUrl == null) {
		return null
	}
	if (thumbnailUrl.indexOf(quickPlayThumbnailFallbackToken) !== -1) {
		return null
	}
	return thumbnailUrl
}

function normalizeQuickPlayImageUrl(rawImageUrl) {
	var normalizedImageUrl = normalizeQuickPlayUrl(rawImageUrl)
	if (normalizedImageUrl == null) {
		return null
	}
	if (!isQuickPlayAllowedImageHost(normalizedImageUrl.hostname)) {
		return null
	}
	return normalizedImageUrl.toString()
}

function normalizeQuickPlayUrl(rawUrl) {
	if (typeof rawUrl !== "string") {
		return null
	}
	var candidate = rawUrl.trim().slice(0, 2048)
	if (candidate.length == 0) {
		return null
	}
	try {
		var parsed = new URL(candidate, window.location.href)
		var normalized = String(candidate == null ? "" : candidate).toLowerCase().trim()
		var controlFree = normalized.replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
		if (hasBlockedQuickPlayUrlScheme(controlFree, parsed.protocol)) {
			return null
		}
		if (hasBlockedQuickPlayUrlScheme(decodeQuickPlayUrlLikely(controlFree), parsed.protocol)) {
			return null
		}
		if (parsed.protocol !== "https:") {
			return null
		}
		return parsed
	} catch (e) {
		return null
	}
}

function hasBlockedQuickPlayUrlScheme(rawUrl, parsedProtocol) {
	var normalizedProtocol = typeof parsedProtocol === "string" ? parsedProtocol.toLowerCase() : ""
	if (normalizedProtocol !== "https:") {
		return true
	}
	var blockedSchemes = ["javascript", "data", "vbscript", "file", "chrome", "chrome-extension", "safari-web-extension", "moz-extension", "moz", "app"]
	var normalizedUrl = String(rawUrl == null ? "" : rawUrl).trim()
	for (var i = 0; i < blockedSchemes.length; i++) {
		var blockedScheme = blockedSchemes[i]
		var blockedPrefix = blockedScheme + ":"
		var blockedBypass = blockedScheme + "-"
		if (normalizedUrl.indexOf(blockedPrefix) === 0 || normalizedUrl.indexOf(blockedBypass) === 0 || normalizedUrl.indexOf(blockedPrefix + "%") === 0 || normalizedUrl.indexOf(blockedBypass + "%") === 0) {
			return true
		}
	}
	return false
}

function decodeQuickPlayUrlLikely(rawUrl) {
	var decoded = rawUrl
	for (var i = 0; i < 3; i++) {
		try {
			var nextDecoded = decodeURIComponent(decoded)
			if (nextDecoded === decoded) {
				break
			}
			decoded = nextDecoded
		} catch (e) {
			break
		}
	}
	return decoded
}

function isQuickPlayAllowedImageHost(hostname) {
	var normalizedHostname = String(hostname == null ? "" : hostname).toLowerCase()
	if (normalizedHostname.length == 0) {
		return false
	}
	if (
		normalizedHostname === "cdn.ropro.io" ||
		normalizedHostname === "node.ropro.io" ||
		normalizedHostname === "assetdelivery.roblox.com"
	) {
		return true
	}
	return (
		normalizedHostname.endsWith(".ropro.io") ||
		normalizedHostname.endsWith(".roblox.com") ||
		normalizedHostname.endsWith(".rbxcdn.com")
	)
}

