async function waitForNativeAvatarUnequip(assetId, timeoutMs = 700, stepMs = 70) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return false
	}
	var observedCard = false
	var cardMissingAfterObservationTicks = 0
	var nextStateProbeAt = 0
	var elapsed = 0
	while (elapsed <= timeoutMs) {
		var card = getAvatarCardContainerByAssetId(safeAssetId)
		if (card != null) {
			observedCard = true
			cardMissingAfterObservationTicks = 0
		} else if (observedCard) {
			cardMissingAfterObservationTicks += 1
			if (cardMissingAfterObservationTicks >= 2) {
				return true
			}
		}
		if (card != null && !isAvatarCardMarkedEquipped(card)) {
			return true
		}
		if (card == null && elapsed >= nextStateProbeAt) {
			var wornState = await fetchAvatarWornStateByAssetId(safeAssetId)
			if (wornState === false) {
				return true
			}
			nextStateProbeAt = elapsed + Math.max(stepMs * 3, 300)
		}
		await delay(stepMs)
		elapsed += stepMs
	}
	var finalCard = getAvatarCardContainerByAssetId(safeAssetId)
	if (finalCard == null) {
		if (observedCard) {
			return true
		}
		var finalWornState = await fetchAvatarWornStateByAssetId(safeAssetId)
		return finalWornState === false
	}
	return !isAvatarCardMarkedEquipped(finalCard)
}

async function waitForNativeAvatarEquip(assetId, timeoutMs = 700, stepMs = 70) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return false
	}
	var observedCard = false
	var cardMissingAfterObservationTicks = 0
	var nextStateProbeAt = 0
	var elapsed = 0
	while (elapsed <= timeoutMs) {
		var card = getAvatarCardContainerByAssetId(safeAssetId)
		if (card != null) {
			observedCard = true
			cardMissingAfterObservationTicks = 0
		} else if (observedCard) {
			cardMissingAfterObservationTicks += 1
			if (cardMissingAfterObservationTicks >= 2) {
				return true
			}
		}
		if (card != null && isAvatarCardMarkedEquipped(card)) {
			return true
		}
		if (card == null && elapsed >= nextStateProbeAt) {
			var wornState = await fetchAvatarWornStateByAssetId(safeAssetId)
			if (wornState === true) {
				return true
			}
			nextStateProbeAt = elapsed + Math.max(stepMs * 3, 300)
		}
		await delay(stepMs)
		elapsed += stepMs
	}
	var finalCard = getAvatarCardContainerByAssetId(safeAssetId)
	if (finalCard == null) {
		if (observedCard) {
			return true
		}
		var finalWornState = await fetchAvatarWornStateByAssetId(safeAssetId)
		return finalWornState === true
	}
	return isAvatarCardMarkedEquipped(finalCard)
}

async function triggerNativeAvatarUnequip(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return false
	}
	var card = getAvatarCardContainerByAssetId(safeAssetId)
	if (card != null && isAvatarCardMarkedEquipped(card)) {
		var clickTarget = getAvatarCardNativeClickTarget(card, true)
		if (clickTarget == null) {
			return false
		}
		var invokedCardClickHandler = triggerSingleDomClick(clickTarget)
		if (!invokedCardClickHandler) {
			return false
		}
		return await waitForNativeAvatarUnequip(safeAssetId, 2600, 110)
	}
	return await triggerAvatarNativeToggleBridge(safeAssetId, true)
}

async function triggerNativeAvatarEquip(assetId, assetTypeName = null) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return false
	}
	var card = getAvatarCardContainerByAssetId(safeAssetId)
	if (card != null) {
		if (isAvatarCardMarkedEquipped(card)) {
			return true
		}
		var clickTarget = getAvatarCardNativeClickTarget(card)
		if (clickTarget == null) {
			return false
		}
		var invokedCardClickHandler = triggerSingleDomClick(clickTarget)
		if (!invokedCardClickHandler) {
			return false
		}
		return await waitForNativeAvatarEquip(safeAssetId, 2600, 110)
	}
	return await triggerAvatarNativeToggleBridge(safeAssetId, false, assetTypeName)
}

function removeAssetFromWearPayload(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return normalizeWearAssets(wearingAssetPayload)
	}
	var nextAssets = []
	for (var i = 0; i < wearingAssetPayload.length; i++) {
		var item = wearingAssetPayload[i]
		if (item != null && parseInt(item.id) != safeAssetId) {
			nextAssets.push(item)
		}
	}
	return normalizeWearAssets(nextAssets)
}

async function unequipItem(assetId) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return
	}
	setAvatarWearWriteStatus("unequip_clicked", "asset=" + safeAssetId)
	var nativeUnequip = await triggerNativeAvatarUnequip(safeAssetId)
	if (nativeUnequip) {
		setAvatarWearWriteStatus("native_unequip", "asset=" + safeAssetId)
		setTimeout(function() {
			loadCurrentlyWearing()
		}, 220)
		scheduleAvatarExternalSync(700)
		return
	}
	setAvatarWearWriteStatus("native_unequip_unavailable", "asset=" + safeAssetId)
	var hydratedWearPayload = await ensureWearPayloadHydrated(false)
	if ((!Array.isArray(wearingAssetPayload) || wearingAssetPayload.length == 0) && !hydratedWearPayload) {
		setAvatarWearWriteStatus("hydrate_failed_unequip", "asset=" + safeAssetId)
		loadCurrentlyWearing()
		return
	}
	var nextWearPayload = removeAssetFromWearPayload(safeAssetId)
	if (nextWearPayload.length == wearingAssetPayload.length) {
		var refreshed = await ensureWearPayloadHydrated(true)
		if (refreshed) {
			nextWearPayload = removeAssetFromWearPayload(safeAssetId)
		}
	}
	if (nextWearPayload.length == wearingAssetPayload.length) {
		var awaitedPresence = await waitForWearPayloadAssetPresence(safeAssetId, true, 3, 180)
		if (awaitedPresence.resolved && awaitedPresence.present) {
			nextWearPayload = removeAssetFromWearPayload(safeAssetId)
		}
	}
	if (nextWearPayload.length == wearingAssetPayload.length) {
		setAvatarWearWriteStatus("unequip_nochange", "asset=" + safeAssetId)
		return
	}
	queueWearAssetsUpdate(nextWearPayload)
}

async function equipItem(assetId, assetTypeName) {
	var safeAssetId = parseInt(assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return
	}
	setAvatarWearWriteStatus("equip_clicked", "asset=" + safeAssetId)
	var nativeEquip = await triggerNativeAvatarEquip(safeAssetId, assetTypeName)
	if (nativeEquip) {
		setAvatarWearWriteStatus("native_equip", "asset=" + safeAssetId)
		setTimeout(function() {
			loadCurrentlyWearing()
		}, 220)
		scheduleAvatarExternalSync(700)
		return
	}
	setAvatarWearWriteStatus("native_equip_unavailable", "asset=" + safeAssetId)
	var hydratedWearPayload = await ensureWearPayloadHydrated(false)
	if ((!Array.isArray(wearingAssetPayload) || wearingAssetPayload.length == 0) && !hydratedWearPayload) {
		setAvatarWearWriteStatus("hydrate_failed_equip", "asset=" + safeAssetId)
		loadCurrentlyWearing()
		return
	}
	var nextAssets = []
	var alreadyWearing = false
	for (var i = 0; i < wearingAssetPayload.length; i++) {
		var item = wearingAssetPayload[i]
		if (item == null || typeof item != "object") {
			continue
		}
		if (parseInt(item.id) == safeAssetId) {
			alreadyWearing = true
		}
		nextAssets.push(item)
	}
	if (alreadyWearing) {
		var refreshed = await ensureWearPayloadHydrated(true)
		if (refreshed) {
			alreadyWearing = false
			nextAssets = []
			for (var r = 0; r < wearingAssetPayload.length; r++) {
				var refreshedItem = wearingAssetPayload[r]
				if (refreshedItem == null || typeof refreshedItem != "object") {
					continue
				}
				if (parseInt(refreshedItem.id) == safeAssetId) {
					alreadyWearing = true
				}
				nextAssets.push(refreshedItem)
			}
		}
	}
	if (alreadyWearing) {
		var awaitedAbsence = await waitForWearPayloadAssetPresence(safeAssetId, false, 3, 180)
		if (awaitedAbsence.resolved && !awaitedAbsence.present) {
			alreadyWearing = false
			nextAssets = []
			for (var rr = 0; rr < wearingAssetPayload.length; rr++) {
				var awaitedItem = wearingAssetPayload[rr]
				if (awaitedItem == null || typeof awaitedItem != "object") {
					continue
				}
				nextAssets.push(awaitedItem)
			}
		}
	}
	if (alreadyWearing) {
		setAvatarWearWriteStatus("equip_nochange", "asset=" + safeAssetId)
		return
	}
	var typeLimit = getAssetTypeLimit(assetTypeName)
	if (Number.isFinite(typeLimit) && typeLimit >= 0) {
		if (typeLimit == 0) {
			return
		}
		var sameTypeIds = []
		for (var j = 0; j < wearingAssetsDetails.length; j++) {
			var wornAsset = wearingAssetsDetails[j]
			if (wornAsset == null || wornAsset.assetType == null || typeof wornAsset.assetType.name != "string") {
				continue
			}
			if (wornAsset.assetType.name == assetTypeName) {
				var wornId = parseInt(wornAsset.id)
				if (Number.isFinite(wornId) && wornId > 0 && wornId != safeAssetId) {
					sameTypeIds.push(wornId)
				}
			}
		}
		var allowedExistingCount = Math.max(typeLimit - 1, 0)
		while (sameTypeIds.length > allowedExistingCount) {
			var removeId = sameTypeIds.shift()
			nextAssets = nextAssets.filter(function(assetItem) {
				return parseInt(assetItem.id) != removeId
			})
		}
	}
	var nextAsset = {id: safeAssetId}
	if (typeof assetTypeName == "string" && layeredClothingOrderByTypeName.hasOwnProperty(assetTypeName)) {
		nextAsset.meta = {order: layeredClothingOrderByTypeName[assetTypeName], version: 1}
	}
	nextAssets.push(nextAsset)
	var nextWearPayload = normalizeWearAssets(nextAssets)
	queueWearAssetsUpdate(nextWearPayload)
}

