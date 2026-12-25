var _leftPaneHeightRaf = 0
var _leftPaneHeightObservedWrapper = null
var _leftPaneHeightObservedMenu = null
var _leftPaneHeightResizeObserver = null
var _leftPaneHeightFallbackTimer = null

function getElementBottomRelativeToTop(containerNode, targetNode) {
	if (containerNode == null || targetNode == null) {
		return 0
	}
	var containerRect = containerNode.getBoundingClientRect()
	var targetRect = targetNode.getBoundingClientRect()
	if (
		containerRect == null ||
		targetRect == null ||
		!Number.isFinite(containerRect.top) ||
		!Number.isFinite(targetRect.bottom)
	) {
		return 0
	}
	var bottom = targetRect.bottom - containerRect.top
	var targetStyle = window.getComputedStyle(targetNode)
	if (targetStyle != null) {
		var marginBottom = parseFloat(targetStyle.marginBottom)
		if (Number.isFinite(marginBottom)) {
			bottom += marginBottom
		}
	}
	return Math.max(0, Math.ceil(bottom))
}

function getAvatarLeftPaneRequiredHeight(leftWrapper) {
	if (leftWrapper == null) {
		return 0
	}
	var requiredHeight = Math.max(
		leftWrapper.offsetHeight || 0,
		leftWrapper.scrollHeight || 0,
		leftWrapper.clientHeight || 0
	)
	var candidateNodes = [
		leftWrapper.querySelector('.section-content'),
		document.getElementById('wearing'),
		leftWrapper.querySelector('.redraw-avatar')
	]
	for (var i = 0; i < candidateNodes.length; i++) {
		var candidateNode = candidateNodes[i]
		if (candidateNode == null || !leftWrapper.contains(candidateNode)) {
			continue
		}
		requiredHeight = Math.max(requiredHeight, getElementBottomRelativeToTop(leftWrapper, candidateNode))
	}
	return Math.max(0, Math.ceil(requiredHeight))
}

function syncAvatarLeftPaneHeight() {
	cancelAnimationFrame(_leftPaneHeightRaf)
	_leftPaneHeightRaf = requestAnimationFrame(function() {
		var leftWrapper = document.querySelector('.left-wrapper')
		if (!leftWrapper) {
			return
		}
		var placeholder = leftWrapper.closest('.left-wrapper-placeholder')
		if (!placeholder) {
			return
		}
		var requiredHeight = getAvatarLeftPaneRequiredHeight(leftWrapper)
		if (!Number.isFinite(requiredHeight) || requiredHeight <= 0) {
			return
		}
		var nextMinHeight = requiredHeight + 'px'
		if (placeholder.style.minHeight != nextMinHeight) {
			placeholder.style.minHeight = nextMinHeight
		}
	})
}

function setupLeftPaneHeightSync() {
	var leftWrapper = document.querySelector('.left-wrapper')
	if (!leftWrapper) {
		return
	}
	var wearingNode = document.getElementById('wearing')
	if (_leftPaneHeightObservedWrapper === leftWrapper && _leftPaneHeightObservedMenu === wearingNode) {
		syncAvatarLeftPaneHeight()
		return
	}
	_leftPaneHeightObservedWrapper = leftWrapper
	_leftPaneHeightObservedMenu = wearingNode
	if (_leftPaneHeightResizeObserver != null) {
		_leftPaneHeightResizeObserver.disconnect()
		_leftPaneHeightResizeObserver = null
	}
	if (typeof ResizeObserver !== 'undefined') {
		_leftPaneHeightResizeObserver = new ResizeObserver(function() {
			syncAvatarLeftPaneHeight()
		})
		_leftPaneHeightResizeObserver.observe(leftWrapper)
		var sectionContentNode = leftWrapper.querySelector('.section-content')
		if (sectionContentNode != null) {
			_leftPaneHeightResizeObserver.observe(sectionContentNode)
		}
		if (wearingNode != null && leftWrapper.contains(wearingNode)) {
			_leftPaneHeightResizeObserver.observe(wearingNode)
		}
		if (_leftPaneHeightFallbackTimer != null) {
			clearInterval(_leftPaneHeightFallbackTimer)
			_leftPaneHeightFallbackTimer = null
		}
	} else if (_leftPaneHeightFallbackTimer == null) {
		_leftPaneHeightFallbackTimer = setInterval(function() {
			syncAvatarLeftPaneHeight()
		}, 1000)
	}
	syncAvatarLeftPaneHeight()
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function normalizeCatalogPriceStatus(priceStatus) {
	var normalizedStatus = typeof priceStatus === "string" ? priceStatus : ""
	return normalizedStatus.toLowerCase().replace(/\s+/g, "")
}

function isAvatarCatalogItemOffsale(itemDetails) {
	if (itemDetails == null || typeof itemDetails !== "object") {
		return false
	}
	if (itemDetails.isOffSale === true) {
		return true
	}
	return normalizeCatalogPriceStatus(itemDetails.priceStatus) == "offsale"
}

function totalOutfitCost() {
	var total = 0
	var offsale = 0
	for (var i2 = 0; i2 < wearing.length; i2++) {
		var assetId = wearing[i2]
		if (!Object.prototype.hasOwnProperty.call(wearingCostDict, assetId)) {
			continue
		}
		if (wearingCostDict[assetId] != null) {
			total += wearingCostDict[assetId]
		} else {
			offsale += 1
		}
	}
	return [total, offsale]
}

function fetchCurrentlyWearing(userId) {
	var safeUserId = parseInt(userId)
	if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
		return Promise.resolve("ERROR")
	}
	return new Promise(resolve => {
		chrome.runtime.sendMessage({
			greeting: "GetURL",
			url: "https://avatar.roblox.com/v2/avatar/users/" + safeUserId + "/avatar",
			rlSurface: "avatar_wearing"
		}, function(data) {
			resolve(data)
		})
	})
}

function postValidatedUrl(url, jsonData) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "PostValidatedURL", url: url, jsonData: jsonData}, function(data) {
			resolve(data)
		})
	})
}

