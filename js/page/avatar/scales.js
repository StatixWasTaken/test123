function getScalePostData(height, width, proportion, bodyType, head) {
	var safeHeight = parseFloat(height)
	var safeWidth = parseFloat(width)
	var safeProportion = parseFloat(proportion)
	var safeBodyType = parseFloat(bodyType)
	var safeHead = parseFloat(head)
	if (
		!Number.isFinite(safeHeight) ||
		!Number.isFinite(safeWidth) ||
		!Number.isFinite(safeProportion) ||
		!Number.isFinite(safeBodyType) ||
		!Number.isFinite(safeHead)
	) {
		return null
	}
	return {
		height: parseFloat((safeHeight / 100).toFixed(2)),
		width: parseFloat((safeWidth / 100).toFixed(2)),
		proportion: parseFloat((safeProportion / 100).toFixed(2)),
		bodyType: parseFloat((safeBodyType / 100).toFixed(2)),
		head: parseFloat((safeHead / 100).toFixed(2)),
		depth: getCurrentDepthScale()
	}
}

async function flushScaleQueue() {
	if (scaleRequestInFlight || pendingScalePayload == null) {
		return
	}
	scaleRequestInFlight = true
	var nextScalePayload = pendingScalePayload
	pendingScalePayload = null
	var response = await postValidatedUrl("https://avatar.roblox.com/v1/avatar/set-scales", nextScalePayload)
	scaleRequestInFlight = false
	if (pendingScalePayload != null) {
		flushScaleQueue()
		return
	}
	if (response != null && response.success !== false) {
		scheduleAvatarRedraw(200, {requestManualRedraw: true})
		setTimeout(function() {
			loadCurrentlyWearing()
		}, 250)
	}
}

function getAvatarPanelInsertionAnchor() {
	var anchorSelectors = [
		'#avatar-react-container .left-wrapper .avatar-back',
		'#avatar-react-container [avatar-back]',
		'.left-wrapper .avatar-back',
		'[avatar-back]'
	]
	for (var i = 0; i < anchorSelectors.length; i++) {
		var anchorNode = document.querySelector(anchorSelectors[i])
		if (anchorNode != null && anchorNode.parentNode != null) {
			return anchorNode
		}
	}
	return null
}

function ensureAvatarMenuAnchorPlacement() {
	var wearingNode = document.getElementById('wearing')
	if (wearingNode == null) {
		return false
	}
	var anchorNode = getAvatarPanelInsertionAnchor()
	if (anchorNode == null || anchorNode.parentNode == null) {
		return false
	}
	if (wearingNode.parentNode === anchorNode.parentNode && wearingNode.previousElementSibling === anchorNode) {
		setupLeftPaneHeightSync()
		syncAvatarLeftPaneHeight()
		return true
	}
	insertAfter(wearingNode, anchorNode)
	setupLeftPaneHeightSync()
	syncAvatarLeftPaneHeight()
	return true
}

async function setPlayerAvatarType(playerAvatarType) {
	if (avatarTypeRequestInFlight) {
		return
	}
	var normalizedAvatarType = normalizePlayerAvatarType(playerAvatarType)
	var previousAvatarType = currentPlayerAvatarType
	syncAvatarTypeToggleUi(normalizedAvatarType)
	avatarTypeRequestInFlight = true
	var response = await postValidatedUrl(
		"https://avatar.roblox.com/v1/avatar/set-player-avatar-type",
		{playerAvatarType: normalizePlayerAvatarTypeValue(normalizedAvatarType)}
	)
	avatarTypeRequestInFlight = false
	if (response != null && response.success !== false) {
		scheduleAvatarRedraw(200, {requestManualRedraw: true})
		setTimeout(function() {
			loadCurrentlyWearing()
		}, 250)
	} else {
		syncAvatarTypeToggleUi(previousAvatarType)
	}
}

function reloadAvatar() {
	if (getAvatarRedrawCooldownRemainingMs() > 0) {
		updateAvatarRedrawButtonState()
		return
	}
	startAvatarRedrawCooldown(avatarRedrawMinIntervalMs)
	scheduleAvatarRedraw(0, {force: true})
	loadCurrentlyWearing()
}

function scheduleAvatarExternalSync(delayMs = 900) {
	if (avatarExternalSyncTimer != null) {
		clearTimeout(avatarExternalSyncTimer)
	}
	avatarExternalSyncTimer = setTimeout(function() {
		avatarExternalSyncTimer = null
		Promise.resolve(loadCurrentlyWearing())
			.catch(catchAndLog('ERR-PG-5061', 'avatarExternalSync'))
	}, delayMs)
}

