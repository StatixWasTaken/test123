function normalizeWearAssetMetaVector(vec) {
	if (vec == null || typeof vec != "object" || Array.isArray(vec)) {
		return null
	}
	var x = parseFloat(vec.X)
	var y = parseFloat(vec.Y)
	var z = parseFloat(vec.Z)
	if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
		return null
	}
	return {X: x, Y: y, Z: z}
}

function normalizeWearAssetMeta(meta) {
	if (meta == null || typeof meta != "object" || Array.isArray(meta)) {
		return null
	}
	var normalizedMeta = {}
	if (Object.prototype.hasOwnProperty.call(meta, "order")) {
		var order = parseInt(meta.order)
		if (Number.isFinite(order)) {
			normalizedMeta.order = order
		}
	}
	if (Object.prototype.hasOwnProperty.call(meta, "version")) {
		var version = parseInt(meta.version)
		if (Number.isFinite(version)) {
			normalizedMeta.version = version
		}
	}
	if (Object.prototype.hasOwnProperty.call(meta, "position")) {
		var pos = normalizeWearAssetMetaVector(meta.position)
		if (pos != null) {
			normalizedMeta.position = pos
		}
	}
	if (Object.prototype.hasOwnProperty.call(meta, "rotation")) {
		var rot = normalizeWearAssetMetaVector(meta.rotation)
		if (rot != null) {
			normalizedMeta.rotation = rot
		}
	}
	if (Object.prototype.hasOwnProperty.call(meta, "scale")) {
		var sc = normalizeWearAssetMetaVector(meta.scale)
		if (sc != null) {
			normalizedMeta.scale = sc
		}
	}
	if (Object.keys(normalizedMeta).length == 0) {
		return null
	}
	return normalizedMeta
}

function buildAvatarSetWearingAssetsPayload(assets) {
	var normalizedAssets = normalizeWearAssets(assets)
	var requestAssets = []
	for (var i = 0; i < normalizedAssets.length; i++) {
		var safeAssetId = parseInt(normalizedAssets[i].id)
		if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
			continue
		}
		var requestItem = {id: safeAssetId}
		var normalizedMeta = normalizeWearAssetMeta(normalizedAssets[i].meta)
		if (normalizedMeta != null) {
			requestItem.meta = normalizedMeta
		}
		requestAssets.push(requestItem)
	}
	return requestAssets
}

function isAvatarWearAssetsFailureResponse(response) {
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

function setAvatarWearWriteStatus(status, detail = "") {
	var safeStatus = typeof status == "string" ? stripTags(status).trim() : ""
	if (safeStatus.length == 0) {
		safeStatus = "unknown"
	}
	var safeDetail = typeof detail == "string" ? stripTags(detail).trim() : ""
	var timestamp = Date.now()
	document.documentElement.setAttribute('data-ropro-avatar-wear-status', safeStatus)
	document.documentElement.setAttribute('data-ropro-avatar-wear-at', String(timestamp))
	document.documentElement.setAttribute('data-ropro-avatar-wear-detail', safeDetail.slice(0, 180))
}

async function hydrateWearPayloadFromServer() {
	var userId = await getAvatarPageUserId()
	if (!Number.isFinite(userId) || userId <= 0) {
		return false
	}
	var currentlyWearing = await fetchCurrentlyWearing(userId)
	if (currentlyWearing == "ERROR" || currentlyWearing == null || typeof currentlyWearing != "object") {
		return false
	}
	var assets = Array.isArray(currentlyWearing.assets) ? currentlyWearing.assets : null
	if (assets == null) {
		return false
	}
	wearingAssetsDetails = assets
	wearingAssetPayload = normalizeWearAssets(assets)
	wearPayloadStateInitialized = true
	return true
}

async function ensureWearPayloadHydrated(forceRefresh = false) {
	if (!forceRefresh && Array.isArray(wearingAssetPayload) && wearingAssetPayload.length > 0) {
		return true
	}
	if (wearPayloadHydrationPromise != null) {
		return await wearPayloadHydrationPromise
	}
	wearPayloadHydrationPromise = hydrateWearPayloadFromServer()
		.then(function(result) {
			return result === true
		})
		.catch(function(e) {
			catchAndLog('ERR-PG-5060', 'hydrateWearPayload')(e);
			return false
		})
		.finally(function() {
			wearPayloadHydrationPromise = null
	})
	return await wearPayloadHydrationPromise
}

async function waitForWearPayloadAssetPresence(assetId, expectedIsEquipped, maxAttempts = 3, delayMs = 180) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return {resolved: false, present: false, hydrated: false}
	}
	var expectedPresence = expectedIsEquipped === true
	var safeMaxAttempts = parseInt(maxAttempts)
	if (!Number.isFinite(safeMaxAttempts) || safeMaxAttempts < 1) {
		safeMaxAttempts = 1
	}
	var safeDelayMs = parseInt(delayMs)
	if (!Number.isFinite(safeDelayMs) || safeDelayMs < 0) {
		safeDelayMs = 0
	}
	var hydrated = false
	var lastPresence = isAvatarAssetEquippedInWearPayload(safeAssetId)
	for (var attempt = 0; attempt < safeMaxAttempts; attempt++) {
		var hydrationResult = await ensureWearPayloadHydrated(true)
		hydrated = hydrated || hydrationResult
		lastPresence = isAvatarAssetEquippedInWearPayload(safeAssetId)
		if (lastPresence === expectedPresence) {
			return {resolved: true, present: lastPresence, hydrated: hydrated}
		}
		if (attempt < safeMaxAttempts - 1 && safeDelayMs > 0) {
			await delay(safeDelayMs * (attempt + 1))
		}
	}
	return {resolved: false, present: lastPresence, hydrated: hydrated}
}

async function reconcileWearPayloadFromServerAfterWrite(expectedPayload = null) {
	var optimisticPayload = normalizeWearAssets(Array.isArray(expectedPayload) ? expectedPayload : wearingAssetPayload)
	var optimisticDetails = Array.isArray(wearingAssetsDetails) ? wearingAssetsDetails.slice() : []
	var expectedSignature = getAvatarEquippedAssetSignature(optimisticPayload)
	var maxAttempts = expectedSignature.length > 0 ? 4 : 2
	for (var attempt = 0; attempt < maxAttempts; attempt++) {
		if (attempt > 0) {
			await delay(160 * (attempt + 1))
		}
		var reconciled = await ensureWearPayloadHydrated(true)
		if (!reconciled) {
			continue
		}
		if (expectedSignature.length == 0) {
			return true
		}
		var hydratedSignature = getAvatarEquippedAssetSignature(wearingAssetPayload)
		if (hydratedSignature == expectedSignature) {
			return true
		}
		if (attempt < maxAttempts - 1) {
			wearingAssetsDetails = optimisticDetails.slice()
			wearingAssetPayload = normalizeWearAssets(optimisticPayload)
			wearPayloadStateInitialized = true
			continue
		}
		return false
	}
	wearingAssetsDetails = optimisticDetails.slice()
	wearingAssetPayload = normalizeWearAssets(optimisticPayload)
	wearPayloadStateInitialized = true
	return false
}

async function flushWearAssetsQueue() {
	if (wearAssetsRequestInFlight || queuedWearAssetsPayload == null) {
		return
	}
	wearAssetsRequestInFlight = true
	var nextPayload = normalizeWearAssets(queuedWearAssetsPayload)
	queuedWearAssetsPayload = null
	var requestAssets = buildAvatarSetWearingAssetsPayload(nextPayload)
	setAvatarWearWriteStatus("posting", "assets=" + requestAssets.length)
	var previousPreviewSignature = getAvatarPreviewSignature()
	var response = await postValidatedUrl("https://avatar.roblox.com/v2/avatar/set-wearing-assets", {assets: requestAssets})
	wearAssetsRequestInFlight = false
	wearAssetsLastCompletedAt = Date.now()
	if (queuedWearAssetsPayload != null) {
		setAvatarWearWriteStatus("requeued", "pending=" + queuedWearAssetsPayload.length)
		flushWearAssetsQueue()
		return
	}
	if (isAvatarWearAssetsFailureResponse(response)) {
		setAvatarWearWriteStatus("post_failed", "")
		loadCurrentlyWearing()
		return
	}
	var reconciledAfterWrite = await reconcileWearPayloadFromServerAfterWrite(nextPayload)
	setAvatarWearWriteStatus("post_success", "assets=" + requestAssets.length + ";reconciled=" + (reconciledAfterWrite ? "1" : "0"))
	setTimeout(function() {
		loadCurrentlyWearing()
	}, 220)
	scheduleAvatarExternalSync(700)
	setAvatarRedrawPending(true)
	var previewChanged = await waitForAvatarPreviewChange(previousPreviewSignature, 8000, 500)
	if (previewChanged) {
		setAvatarRedrawPending(false)
	}
}

function queueWearAssetsUpdate(nextAssets) {
	var normalizedPayload = normalizeWearAssets(nextAssets)
	wearingAssetPayload = normalizedPayload
	wearPayloadStateInitialized = true
	queuedWearAssetsPayload = normalizedPayload
	setAvatarWearWriteStatus("queued", "assets=" + normalizedPayload.length)
	flushWearAssetsQueue()
}

