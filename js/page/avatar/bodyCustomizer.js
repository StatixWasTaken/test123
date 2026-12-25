function normalizePlayerAvatarType(playerAvatarType) {
	if (playerAvatarType == "R6" || playerAvatarType == 1 || playerAvatarType == "1") {
		return "R6"
	}
	return "R15"
}

function normalizePlayerAvatarTypeValue(playerAvatarType) {
	return normalizePlayerAvatarType(playerAvatarType) == "R6" ? 1 : 3
}

function areBodyAdjustmentsEnabled() {
	return normalizePlayerAvatarType(currentPlayerAvatarType) == "R15"
}

function setBodyAdjustmentsAvailability(playerAvatarType) {
	var normalizedAvatarType = normalizePlayerAvatarType(playerAvatarType)
	currentPlayerAvatarType = normalizedAvatarType
	var bodySelectorContainerNode = document.getElementById('bodySelectorContainer')
	var defaultScalesNode = document.getElementById('defaultScales')
	var headSliderNode = document.getElementById('headSlider')
	var bodyAdjustmentMessageNode = document.getElementById('bodyAdjustmentLockedMessage')
	var bodyAdjustmentsLocked = normalizedAvatarType == "R6"
	if (bodySelectorContainerNode != null) {
		bodySelectorContainerNode.classList.toggle('ropro-body-adjustments-locked', bodyAdjustmentsLocked)
		bodySelectorContainerNode.setAttribute('data-ropro-body-adjustments-locked', bodyAdjustmentsLocked ? "1" : "0")
	}
	if (defaultScalesNode != null) {
		defaultScalesNode.classList.toggle('ropro-body-adjustments-disabled', bodyAdjustmentsLocked)
		defaultScalesNode.setAttribute('aria-disabled', bodyAdjustmentsLocked ? "true" : "false")
	}
	if (headSliderNode != null) {
		headSliderNode.disabled = bodyAdjustmentsLocked
		headSliderNode.setAttribute('aria-disabled', bodyAdjustmentsLocked ? "true" : "false")
	}
	if (bodyAdjustmentMessageNode != null) {
		bodyAdjustmentMessageNode.setAttribute('aria-hidden', bodyAdjustmentsLocked ? "false" : "true")
	}
	if (bodyAdjustmentsLocked) {
		mouseHeldBodySize = false
		mouseHeldBodyStyle = false
	}
}

function syncAvatarTypeToggleUi(playerAvatarType) {
	var normalizedAvatarType = normalizePlayerAvatarType(playerAvatarType)
	var avatarTypeToggle = document.getElementsByClassName('avatar-type-toggle')
	if (avatarTypeToggle.length > 0) {
		var avatarTypeInputs = avatarTypeToggle[0].getElementsByTagName('input')
		if (avatarTypeInputs.length >= 2) {
			avatarTypeInputs[0].checked = normalizedAvatarType == "R6"
			avatarTypeInputs[1].checked = normalizedAvatarType == "R15"
		}
	}
	var r6LabelNode = document.getElementsByClassName('ropro-R6-label')[0]
	var r15LabelNode = document.getElementsByClassName('ropro-R15-label')[0]
	if (r6LabelNode != null && r15LabelNode != null) {
		if (normalizedAvatarType == "R6") {
			r6LabelNode.classList.add('ropro-active-radio')
			r15LabelNode.classList.remove('ropro-active-radio')
		} else {
			r15LabelNode.classList.add('ropro-active-radio')
			r6LabelNode.classList.remove('ropro-active-radio')
		}
	}
	setBodyAdjustmentsAvailability(normalizedAvatarType)
	return normalizedAvatarType
}

function getCurrentDepthScale() {
	if (scales != null && typeof scales == "object" && Number.isFinite(parseFloat(scales.depth))) {
		return parseFloat(scales.depth)
	}
	if (rules != null && rules.scales != null && rules.scales.depth != null) {
		var depthMin = parseFloat(rules.scales.depth.min)
		if (Number.isFinite(depthMin)) {
			return depthMin
		}
	}
	return 1
}

function normalizeWearAssets(assets) {
	var normalizedAssets = []
	var seen = {}
	if (!Array.isArray(assets)) {
		return normalizedAssets
	}
	for (var i = 0; i < assets.length; i++) {
		var item = assets[i]
		if (item == null || typeof item != "object") {
			continue
		}
		var itemId = parseInt(item.id)
		if (!Number.isFinite(itemId) || itemId <= 0 || seen[itemId]) {
			continue
		}
		seen[itemId] = true
		var normalizedItem = {id: itemId}
		if (item.meta != null && typeof item.meta == "object") {
			normalizedItem.meta = item.meta
		}
		normalizedAssets.push(normalizedItem)
	}
	return normalizedAssets
}

function getAssetTypeLimit(assetTypeName) {
	if (typeof assetTypeName != "string" || assetTypeName.length == 0) {
		return null
	}
	if (rules == null || rules.wearableAssetTypes == null || !Array.isArray(rules.wearableAssetTypes)) {
		return null
	}
	for (var i = 0; i < rules.wearableAssetTypes.length; i++) {
		var wearableType = rules.wearableAssetTypes[i]
		if (wearableType != null && wearableType.name == assetTypeName) {
			var maxNumber = parseInt(wearableType.maxNumber)
			if (Number.isFinite(maxNumber) && maxNumber >= 0) {
				return maxNumber
			}
			return null
		}
	}
	return null
}

