function hasNativeAvatarRedrawControl() {
	return document.querySelector('.redraw-avatar button.text-link') != null
}

function getAvatarRedrawCooldownRemainingMs() {
	return Math.max(avatarRedrawCooldownEndsAt - Date.now(), 0)
}

function stopAvatarRedrawCooldownTimer() {
	if (avatarRedrawCooldownTimer != null) {
		clearInterval(avatarRedrawCooldownTimer)
		avatarRedrawCooldownTimer = null
	}
}

function updateAvatarRedrawButtonState() {
	var redrawButton = document.getElementById('redrawAvatar')
	if (redrawButton == null) {
		if (getAvatarRedrawCooldownRemainingMs() <= 0 && avatarRedrawCooldownEndsAt > 0) {
			avatarRedrawCooldownEndsAt = 0
			stopAvatarRedrawCooldownTimer()
		}
		return
	}
	var cooldownRemainingMs = getAvatarRedrawCooldownRemainingMs()
	if (cooldownRemainingMs <= 0 && avatarRedrawCooldownEndsAt > 0) {
		avatarRedrawCooldownEndsAt = 0
		stopAvatarRedrawCooldownTimer()
		cooldownRemainingMs = 0
	}
	if (avatarRedrawInProgress) {
		redrawButton.classList.remove('ropro-avatar-redraw-pending')
		redrawButton.classList.add('ropro-avatar-redraw-inflight')
		redrawButton.textContent = 'Redrawing...'
		redrawButton.disabled = true
		return
	}
	redrawButton.classList.remove('ropro-avatar-redraw-inflight')
	redrawButton.classList.toggle('ropro-avatar-redraw-pending', avatarRedrawPending)
	var baseLabel = avatarRedrawPending ? 'Redraw Needed' : 'Redraw Avatar'
	if (cooldownRemainingMs > 0) {
		var cooldownRemainingSeconds = Math.ceil(cooldownRemainingMs / 1000)
		redrawButton.textContent = `${baseLabel} (${cooldownRemainingSeconds}s)`
	} else {
		redrawButton.textContent = baseLabel
	}
	redrawButton.disabled = cooldownRemainingMs > 0
}

function startAvatarRedrawCooldown(durationMs = avatarRedrawMinIntervalMs) {
	var safeDurationMs = parseInt(durationMs)
	if (!Number.isFinite(safeDurationMs) || safeDurationMs <= 0) {
		safeDurationMs = avatarRedrawMinIntervalMs
	}
	avatarRedrawCooldownEndsAt = Date.now() + safeDurationMs
	stopAvatarRedrawCooldownTimer()
	avatarRedrawCooldownTimer = setInterval(function() {
		updateAvatarRedrawButtonState()
	}, 250)
	updateAvatarRedrawButtonState()
}

function setAvatarRedrawPending(isPending) {
	avatarRedrawPending = isPending === true
	updateAvatarRedrawButtonState()
}

function setAvatarRedrawInProgress(isInProgress, attemptId) {
	var safeAttemptId = parseInt(attemptId)
	if (isInProgress === true) {
		avatarRedrawInProgress = true
		if (Number.isFinite(safeAttemptId) && safeAttemptId > 0) {
			avatarRedrawInProgressAttemptId = safeAttemptId
		}
		updateAvatarRedrawButtonState()
		return
	}
	if (
		avatarRedrawInProgressAttemptId > 0 &&
		Number.isFinite(safeAttemptId) &&
		safeAttemptId > 0 &&
		safeAttemptId != avatarRedrawInProgressAttemptId
	) {
		return
	}
	avatarRedrawInProgress = false
	avatarRedrawInProgressAttemptId = 0
	updateAvatarRedrawButtonState()
}

function triggerNativeAvatarRedraw() {
	var redrawButton = document.querySelector('.redraw-avatar button.text-link')
	if (redrawButton == null) {
		return false
	}
	try {
		redrawButton.click()
		return true
	} catch (e) {
		catchAndLog("ERR-PG-5130", "trigger_native_avatar_redraw")(e)
		return false
	}
}

function delay(ms) {
	return new Promise(resolve => {
		setTimeout(resolve, ms)
	})
}

function isAvatarRedrawFailureResponse(response) {
	if (response == null || response == "ERROR") {
		return true
	}
	if (typeof response != "object") {
		return false
	}
	if (response.success === false) {
		return true
	}
	if (Array.isArray(response.errors) && response.errors.length > 0) {
		return true
	}
	return false
}

async function waitForAvatarPreviewChange(previousSignature, timeoutMs = 2400, stepMs = 300) {
	var safePreviousSignature = typeof previousSignature == "string" ? previousSignature : ""
	var elapsed = 0
	while (elapsed < timeoutMs) {
		await delay(stepMs)
		var currentSignature = getAvatarPreviewSignature()
		if (currentSignature.length > 0 && currentSignature != safePreviousSignature) {
			avatarPreviewSignature = currentSignature
			return true
		}
		elapsed += stepMs
	}
	return false
}

function scheduleAvatarRedraw(delayMs = 200, options = {}) {
	if (avatarRedrawTimer != null) {
		clearTimeout(avatarRedrawTimer)
	}
	avatarRedrawAttemptCounter += 1
	var redrawAttemptId = avatarRedrawAttemptCounter
	var forceRedraw = options != null && options.force === true
	var requestManualRedraw = options != null && options.requestManualRedraw === true
	if (!forceRedraw && hasNativeAvatarRedrawControl()) {
		if (requestManualRedraw) {
			setAvatarRedrawPending(true)
		}
		return
	}
	var safeDelayMs = parseInt(delayMs)
	if (!Number.isFinite(safeDelayMs) || safeDelayMs < 0) {
		safeDelayMs = 0
	}
	var now = Date.now()
	var cooldownDelay = Math.max(avatarRedrawMinIntervalMs - (now - avatarRedrawLastAt), 0)
	var redrawDelay = Math.max(safeDelayMs, cooldownDelay)
	avatarRedrawTimer = setTimeout(async function() {
		avatarRedrawTimer = null
		avatarRedrawLastAt = Date.now()
		var previousPreviewSignature = getAvatarPreviewSignature()
		var triggeredNativeRedraw = false
		var fallbackResponse = null
		var redrawSucceeded = false
		setAvatarRedrawInProgress(true, redrawAttemptId)
		try {
			triggeredNativeRedraw = triggerNativeAvatarRedraw()
			if (!triggeredNativeRedraw) {
				fallbackResponse = await postValidatedUrl("https://avatar.roblox.com/v1/avatar/redraw-thumbnail", {})
			}
			redrawSucceeded = triggeredNativeRedraw || !isAvatarRedrawFailureResponse(fallbackResponse)
			if (triggeredNativeRedraw || redrawSucceeded) {
				var previewChanged = await waitForAvatarPreviewChange(previousPreviewSignature)
				redrawSucceeded = redrawSucceeded || previewChanged
			}
		} catch (e) {
			catchAndLog("ERR-PG-5131", "schedule_avatar_redraw")(e)
			redrawSucceeded = false
		}
		if (redrawAttemptId != avatarRedrawAttemptCounter) {
			setAvatarRedrawInProgress(false, redrawAttemptId)
			return
		}
		setAvatarRedrawInProgress(false, redrawAttemptId)
		setAvatarRedrawPending(!redrawSucceeded)
	}, redrawDelay)
}

