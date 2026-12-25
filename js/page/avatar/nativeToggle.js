function extractCatalogAssetIdFromHref(hrefValue) {
	if (typeof hrefValue != "string") {
		return null
	}
	var match = hrefValue.match(/\/catalog\/(\d+)(?:\/|$|\?)/i)
	if (match == null || match.length < 2) {
		return null
	}
	var parsedAssetId = parseInt(match[1])
	if (!Number.isFinite(parsedAssetId) || parsedAssetId <= 0) {
		return null
	}
	return parsedAssetId
}

function hasAvatarAssetInList(assets, assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0 || !Array.isArray(assets)) {
		return false
	}
	for (var i = 0; i < assets.length; i++) {
		var asset = assets[i]
		if (asset == null || typeof asset != "object") {
			continue
		}
		var candidateAssetId = parseInt(asset.id)
		if (Number.isFinite(candidateAssetId) && candidateAssetId == safeAssetId) {
			return true
		}
	}
	return false
}

var avatarAssetTypeIdByName = {"TShirt": 2, "Hat": 8, "Shirt": 11, "Pants": 12, "Head": 17, "Face": 18, "Gear": 19, "Torso": 27, "RightArm": 28, "LeftArm": 29, "LeftLeg": 30, "RightLeg": 31, "HairAccessory": 41, "FaceAccessory": 42, "NeckAccessory": 43, "ShoulderAccessory": 44, "FrontAccessory": 45, "BackAccessory": 46, "WaistAccessory": 47, "ClimbAnimation": 48, "DeathAnimation": 49, "FallAnimation": 50, "IdleAnimation": 51, "JumpAnimation": 52, "RunAnimation": 53, "SwimAnimation": 54, "WalkAnimation": 55, "PoseAnimation": 56, "EarAccessory": 57, "EyeAccessory": 58, "EmoteAnimation": 61, "TShirtAccessory": 64, "ShirtAccessory": 65, "PantsAccessory": 66, "JacketAccessory": 67, "SweaterAccessory": 68, "ShortsAccessory": 69, "LeftShoeAccessory": 70, "RightShoeAccessory": 71, "DressSkirtAccessory": 72}

function normalizeAvatarAssetTypeName(assetTypeName) {
	return typeof assetTypeName == "string" ? assetTypeName.replace(/[\s-]/g, "") : ""
}

function getAvatarAssetTypeIdByName(assetTypeName) {
	var normalizedName = normalizeAvatarAssetTypeName(assetTypeName)
	if (normalizedName.length == 0) {
		return null
	}
	if (Object.prototype.hasOwnProperty.call(avatarAssetTypeIdByName, normalizedName)) {
		return avatarAssetTypeIdByName[normalizedName]
	}
	if (rules == null || !Array.isArray(rules.wearableAssetTypes)) {
		return null
	}
	for (var i = 0; i < rules.wearableAssetTypes.length; i++) {
		var wearableType = rules.wearableAssetTypes[i]
		if (wearableType == null || normalizeAvatarAssetTypeName(wearableType.name) != normalizedName) {
			continue
		}
		var parsedTypeId = parseInt(wearableType.id)
		if (Number.isFinite(parsedTypeId) && parsedTypeId > 0) {
			return parsedTypeId
		}
	}
	return null
}

function getAvatarWornAssetTypeInfo(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0 || !Array.isArray(wearingAssetsDetails)) {
		return null
	}
	for (var i = 0; i < wearingAssetsDetails.length; i++) {
		var wearingAsset = wearingAssetsDetails[i]
		if (wearingAsset == null || typeof wearingAsset != "object") {
			continue
		}
		if (parseInt(wearingAsset.id) != safeAssetId) {
			continue
		}
		if (wearingAsset.assetType == null || typeof wearingAsset.assetType != "object") {
			continue
		}
		var assetTypeName = typeof wearingAsset.assetType.name == "string" ? wearingAsset.assetType.name : ""
		var assetTypeId = parseInt(wearingAsset.assetType.id)
		return {
			name: assetTypeName,
			id: Number.isFinite(assetTypeId) && assetTypeId > 0 ? assetTypeId : null
		}
	}
	return null
}

function getAvatarInventoryAssetTypeName(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return ""
	}
	if (inventory_dict == null || typeof inventory_dict != "object" || !Object.prototype.hasOwnProperty.call(inventory_dict, safeAssetId)) {
		return ""
	}
	var inventoryEntry = inventory_dict[safeAssetId]
	if (inventoryEntry == null || typeof inventoryEntry != "object" || typeof inventoryEntry.assetType != "string") {
		return ""
	}
	return inventoryEntry.assetType
}

function resolveAvatarNativeToggleAssetType(assetId, preferredAssetTypeName) {
	var assetTypeName = typeof preferredAssetTypeName == "string" ? preferredAssetTypeName : ""
	var wornAssetType = getAvatarWornAssetTypeInfo(assetId)
	if (assetTypeName.length == 0 && wornAssetType != null && typeof wornAssetType.name == "string") {
		assetTypeName = wornAssetType.name
	}
	if (assetTypeName.length == 0) {
		assetTypeName = getAvatarInventoryAssetTypeName(assetId)
	}
	if (assetTypeName.length == 0) {
		return null
	}
	var assetTypeId = wornAssetType != null ? wornAssetType.id : null
	if (!Number.isFinite(assetTypeId) || assetTypeId <= 0) {
		assetTypeId = getAvatarAssetTypeIdByName(assetTypeName)
	}
	if (!Number.isFinite(assetTypeId) || assetTypeId <= 0) {
		return null
	}
	return {
		id: assetTypeId,
		name: normalizeAvatarAssetTypeName(assetTypeName)
	}
}

function resolveAvatarNativeToggleAssetName(assetId) {
	var safeAssetId = parseInt(assetId)
	var preferredName = ""
	if (wearingInfoDict != null && typeof wearingInfoDict == "object" && Object.prototype.hasOwnProperty.call(wearingInfoDict, safeAssetId)) {
		preferredName = typeof wearingInfoDict[safeAssetId] == "string" ? wearingInfoDict[safeAssetId] : ""
	}
	if (preferredName.length == 0 && inventory_dict != null && typeof inventory_dict == "object" && Object.prototype.hasOwnProperty.call(inventory_dict, safeAssetId)) {
		var inventoryEntry = inventory_dict[safeAssetId]
		if (inventoryEntry != null && typeof inventoryEntry == "object" && typeof inventoryEntry.name == "string") {
			preferredName = inventoryEntry.name
		}
	}
	if (preferredName.length > 0) {
		preferredName = stripTags(preferredName)
	}
	return preferredName.length > 0 ? preferredName.slice(0, 200) : "Item " + safeAssetId
}

function getAvatarNativeCardContainers() {
	var nativeCards = []
	var seenCards = new Set()
	var cardSelectors = [
		'.right-panel .item-card-container.remove-panel',
		'.right-panel .item-card-container',
		'#avatar-react-container .tab-content .item-card-container'
	]
	for (var selectorIndex = 0; selectorIndex < cardSelectors.length; selectorIndex++) {
		var cardNodes = document.querySelectorAll(cardSelectors[selectorIndex])
		for (var cardIndex = 0; cardIndex < cardNodes.length; cardIndex++) {
			var cardNode = cardNodes[cardIndex]
			if (cardNode == null || seenCards.has(cardNode)) {
				continue
			}
			if (cardNode.closest('.recommendations-container') != null) {
				continue
			}
			seenCards.add(cardNode)
			nativeCards.push(cardNode)
		}
	}
	if (nativeCards.length > 0) {
		return nativeCards
	}
	var fallbackLinkNodes = document.querySelectorAll(
		'.right-panel a.item-card-thumb-container[href], ' +
		'.right-panel a.item-card-name-link[href], ' +
		'#avatar-react-container .tab-content a.item-card-thumb-container[href], ' +
		'#avatar-react-container .tab-content a.item-card-name-link[href]'
	)
	for (var linkIndex = 0; linkIndex < fallbackLinkNodes.length; linkIndex++) {
		var linkNode = fallbackLinkNodes[linkIndex]
		if (linkNode == null || typeof linkNode.closest != "function") {
			continue
		}
		var fallbackCard = linkNode.closest('.item-card-container')
		if (fallbackCard == null || seenCards.has(fallbackCard)) {
			continue
		}
		if (fallbackCard.closest('.recommendations-container') != null) {
			continue
		}
		seenCards.add(fallbackCard)
		nativeCards.push(fallbackCard)
	}
	return nativeCards
}

function getAvatarCardContainerByAssetId(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return null
	}
	var nativeCards = getAvatarNativeCardContainers()
	for (var i = 0; i < nativeCards.length; i++) {
		var card = nativeCards[i]
		if (card == null) {
			continue
		}
		if (getAvatarAssetIdFromCardContainer(card) == safeAssetId) {
			return card
		}
	}
	return null
}

function getAvatarAssetIdFromCardContainer(cardContainer) {
	if (cardContainer == null || typeof cardContainer.getAttribute != "function") {
		return null
	}
	var directAttributeId = parseInt(cardContainer.getAttribute('data-thumbnail-target-id'))
	if (Number.isFinite(directAttributeId) && directAttributeId > 0) {
		return directAttributeId
	}
	if (typeof cardContainer.querySelectorAll == "function") {
		var dataIdNodes = cardContainer.querySelectorAll('[data-thumbnail-target-id], [itemid], [data-item-id], [data-asset-id]')
		for (var i = 0; i < dataIdNodes.length; i++) {
			var dataNode = dataIdNodes[i]
			if (dataNode == null || typeof dataNode.getAttribute != "function") {
				continue
			}
			var candidateId = parseInt(
				dataNode.getAttribute('data-thumbnail-target-id') ||
				dataNode.getAttribute('itemid') ||
				dataNode.getAttribute('data-item-id') ||
				dataNode.getAttribute('data-asset-id')
			)
			if (Number.isFinite(candidateId) && candidateId > 0) {
				return candidateId
			}
		}
		var linkNodes = cardContainer.querySelectorAll('a[href]')
		for (var j = 0; j < linkNodes.length; j++) {
			var linkNode = linkNodes[j]
			if (linkNode == null || typeof linkNode.getAttribute != "function") {
				continue
			}
			var linkedAssetId = extractCatalogAssetIdFromHref(linkNode.getAttribute('href'))
			if (Number.isFinite(linkedAssetId) && linkedAssetId > 0) {
				return linkedAssetId
			}
		}
	}
	return null
}

function isAvatarAssetEquippedInWearPayload(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0 || !Array.isArray(wearingAssetPayload)) {
		return false
	}
	for (var i = 0; i < wearingAssetPayload.length; i++) {
		var payloadEntry = wearingAssetPayload[i]
		var payloadAssetId = parseInt(payloadEntry != null && typeof payloadEntry == "object" ? payloadEntry.id : payloadEntry)
		if (Number.isFinite(payloadAssetId) && payloadAssetId == safeAssetId) {
			return true
		}
	}
	return false
}

function getAvatarEquippedAssetIdSetFromAssetIds(assetIds) {
	var equippedAssetIdSet = new Set()
	if (!Array.isArray(assetIds)) {
		return equippedAssetIdSet
	}
	for (var i = 0; i < assetIds.length; i++) {
		var assetEntry = assetIds[i]
		var candidateId = parseInt(assetEntry != null && typeof assetEntry == "object" ? assetEntry.id : assetEntry)
		if (Number.isFinite(candidateId) && candidateId > 0) {
			equippedAssetIdSet.add(candidateId)
		}
	}
	return equippedAssetIdSet
}

function getAvatarEquippedAssetSignature(assetIds) {
	var equippedAssetIdSet = getAvatarEquippedAssetIdSetFromAssetIds(assetIds)
	if (equippedAssetIdSet.size == 0) {
		return ""
	}
	var equippedIds = Array.from(equippedAssetIdSet)
	equippedIds.sort(function(a, b) {
		return a - b
	})
	return equippedIds.join(",")
}

function isAvatarCardMarkedEquipped(cardContainer) {
	if (cardContainer == null || typeof cardContainer.querySelector != "function") {
		return false
	}
	function isAvatarSelectionNodeHidden(node) {
		if (node == null || typeof node != "object") {
			return true
		}
		if (typeof node.hasAttribute == "function" && node.hasAttribute('hidden')) {
			return true
		}
		if (typeof node.getAttribute == "function") {
			var ariaHidden = (node.getAttribute('aria-hidden') || "").toLowerCase()
			if (ariaHidden == "true") {
				return true
			}
		}
		if (node.classList != null && typeof node.classList.contains == "function" && node.classList.contains('ng-hide')) {
			return true
		}
		if (node.style != null) {
			if (node.style.display == "none") {
				return true
			}
			if (node.style.visibility == "hidden") {
				return true
			}
		}
		return false
	}
	if (typeof cardContainer.getAttribute == "function") {
		var containerStatus = (cardContainer.getAttribute('data-item-status') || "").toLowerCase()
		if (containerStatus == "equipped") {
			return true
		}
		var containerChecked = (cardContainer.getAttribute('aria-checked') || "").toLowerCase()
		if (containerChecked == "true") {
			return true
		}
		var containerSelected = (cardContainer.getAttribute('aria-selected') || "").toLowerCase()
		if (containerSelected == "true") {
			return true
		}
	}
	var attributeSelectedNodes = cardContainer.querySelectorAll('[data-item-status="equipped"], [aria-checked="true"], [aria-selected="true"], [aria-pressed="true"]')
	for (var attributeNodeIndex = 0; attributeNodeIndex < attributeSelectedNodes.length; attributeNodeIndex++) {
		var attributeSelectedNode = attributeSelectedNodes[attributeNodeIndex]
		if (!isAvatarSelectionNodeHidden(attributeSelectedNode)) {
			return true
		}
	}
	var equippedNodes = cardContainer.querySelectorAll('.item-card-equipped')
	for (var equippedNodeIndex = 0; equippedNodeIndex < equippedNodes.length; equippedNodeIndex++) {
		var equippedNode = equippedNodes[equippedNodeIndex]
		if (isAvatarSelectionNodeHidden(equippedNode)) {
			continue
		}
		var equippedStatus = ""
		if (typeof equippedNode.getAttribute == "function") {
			equippedStatus = (equippedNode.getAttribute('data-item-status') || "").toLowerCase()
		}
		if (equippedStatus == "available") {
			continue
		}
		if (equippedStatus == "equipped") {
			return true
		}
		var checkIcons = equippedNode.querySelectorAll('.icon-check-selection')
		for (var iconIndex = 0; iconIndex < checkIcons.length; iconIndex++) {
			if (!isAvatarSelectionNodeHidden(checkIcons[iconIndex])) {
				return true
			}
		}
	}
	return false
}

function triggerSingleDomClick(node) {
	if (node == null) {
		return false
	}
	var navigationGuard = null
	if (node.tagName == "A") {
		navigationGuard = function(event) {
			if (event == null || event.isTrusted || !event.cancelable) {
				return
			}
			var matchesTarget = event.target === node
			if (!matchesTarget && typeof event.composedPath == "function") {
				var path = event.composedPath()
				matchesTarget = Array.isArray(path) && path.indexOf(node) >= 0
			}
			if (!matchesTarget && event.target != null && typeof event.target.closest == "function") {
				matchesTarget = event.target.closest('a') === node
			}
			if (matchesTarget) {
				event.preventDefault()
			}
		}
		document.addEventListener("click", navigationGuard, true)
	}
	try {
		if (typeof node.focus == "function") {
			node.focus()
		}
		if (typeof node.click == "function") {
			node.click()
			return true
		}
		return false
	} catch (e) { catchAndLog("ERR-PG-5138", "simulate_native_avatar_click")(e); }
	finally {
		if (navigationGuard != null) {
			document.removeEventListener("click", navigationGuard, true)
		}
	}
	return false
}

var avatarNativeToggleRequestCount = 0
var avatarNativeToggleAnswerMs = 500
var avatarNativeToggleWriteMs = 2600

function waitForAvatarNativeWrite(timeoutMs) {
	var finish = null
	var promise = new Promise(function(resolve) {
		var timer = setTimeout(function() {
			done(false)
		}, timeoutMs)
		function onWrite() {
			done(true)
		}
		function done(result) {
			clearTimeout(timer)
			document.removeEventListener('ropro-avatar-wear-written', onWrite)
			resolve(result)
		}
		finish = done
		document.addEventListener('ropro-avatar-wear-written', onWrite)
	})
	return {promise: promise, cancel: function() { finish(false) }}
}

function requestAvatarNativeToggle(request) {
	return new Promise(function(resolve) {
		var timer = setTimeout(function() {
			done({ok: false, reason: "timeout"})
		}, avatarNativeToggleAnswerMs)
		function onAnswer(event) {
			var answer = null
			try {
				answer = JSON.parse(event.detail)
			} catch (e) {
				return
			}
			if (answer == null || answer.requestId !== request.requestId) {
				return
			}
			var knownReasons = ["no_handler", "bad_input", "threw"]
			done({ok: answer.ok === true, reason: knownReasons.indexOf(answer.reason) >= 0 ? answer.reason : ""})
		}
		function done(result) {
			clearTimeout(timer)
			document.removeEventListener('ropro-avatar-native-toggle-result', onAnswer)
			resolve(result)
		}
		document.addEventListener('ropro-avatar-native-toggle-result', onAnswer)
		document.dispatchEvent(new CustomEvent('ropro-avatar-native-toggle', {detail: JSON.stringify(request)}))
	})
}

async function triggerAvatarNativeToggleBridge(assetId, currentlySelected, preferredAssetTypeName = null) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return false
	}
	var assetType = resolveAvatarNativeToggleAssetType(safeAssetId, preferredAssetTypeName)
	if (assetType == null) {
		return false
	}
	var nativeWrite = waitForAvatarNativeWrite(avatarNativeToggleWriteMs)
	avatarNativeToggleRequestCount += 1
	var answer = await requestAvatarNativeToggle({
		requestId: "ropro-toggle-" + avatarNativeToggleRequestCount,
		assetId: safeAssetId,
		selected: currentlySelected === true,
		assetTypeId: assetType.id,
		assetTypeName: assetType.name,
		name: resolveAvatarNativeToggleAssetName(safeAssetId)
	})
	if (!answer.ok) {
		nativeWrite.cancel()
		if (answer.reason != "no_handler" || getAvatarNativeCardContainers().length > 0) {
			RoProBreadcrumb.log('selector', 'avatarItemHandlerMiss', {feature: 'avatarEditorChanges', reason: answer.reason, page: location.pathname})
		}
		return false
	}
	return await nativeWrite.promise
}

function getAvatarCardNativeClickTarget(cardContainer, includeEquippedBadgeFallback = false) {
	if (cardContainer == null || typeof cardContainer.querySelector != "function") {
		return null
	}
	var thumbAnchor = cardContainer.querySelector('a.item-card-thumb-container[href]')
	var nameAnchor = cardContainer.querySelector('a.item-card-name-link[href]')
	var clickTarget = null
	if (thumbAnchor != null) {
		clickTarget = thumbAnchor
	} else if (nameAnchor != null) {
		clickTarget = nameAnchor
	}
	if (clickTarget == null && includeEquippedBadgeFallback) {
		clickTarget = cardContainer.querySelector('.item-card-equipped')
	}
	return clickTarget
}

async function fetchAvatarWornStateByAssetId(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return null
	}
	var userId = await getAvatarPageUserId()
	if (!Number.isFinite(userId) || userId <= 0) {
		return null
	}
	var currentlyWearing = await fetchCurrentlyWearing(userId)
	if (currentlyWearing == "ERROR" || currentlyWearing == null || typeof currentlyWearing != "object") {
		return null
	}
	if (!Array.isArray(currentlyWearing.assets)) {
		return null
	}
	return hasAvatarAssetInList(currentlyWearing.assets, safeAssetId)
}

