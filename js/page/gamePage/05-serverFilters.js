
function getServerPlayingCount(serverRow) {
	if (serverRow == null || typeof serverRow !== "object") {
		return -1
	}
	var playing = parseInt(serverRow.playing, 10)
	if (Number.isFinite(playing) && playing >= 0) {
		return playing
	}
	if (Array.isArray(serverRow.playerTokens)) {
		return serverRow.playerTokens.length
	}
	return -1
}

function getServerMaxPlayersCount(serverRow) {
	if (serverRow == null || typeof serverRow !== "object") {
		return -1
	}
	var maxPlayers = parseInt(serverRow.maxPlayers, 10)
	if (Number.isFinite(maxPlayers) && maxPlayers > 0) {
		return maxPlayers
	}
	return -1
}

function normalizeServerFilterPlayerCountBounds(bounds, fallbackMaxPlayerCount = null) {
	var minPlayers = parseInt(bounds != null && typeof bounds === "object" ? bounds.minPlayers : NaN, 10)
	var maxPlayers = parseInt(bounds != null && typeof bounds === "object" ? bounds.maxPlayers : NaN, 10)
	var normalizedFallbackMaxPlayerCount = parseInt(fallbackMaxPlayerCount, 10)
	if (!Number.isFinite(maxPlayers) || maxPlayers <= 0) {
		if (Number.isFinite(normalizedFallbackMaxPlayerCount) && normalizedFallbackMaxPlayerCount > 0) {
			maxPlayers = normalizedFallbackMaxPlayerCount
		}
	}
	if (!Number.isFinite(maxPlayers) || maxPlayers <= 0) {
		return null
	}
	maxPlayers = Math.min(maxPlayers, SERVER_FILTER_PLAYER_COUNT_MAX_RENDER_THRESHOLD)
	if (!Number.isFinite(minPlayers) || minPlayers < 1) {
		minPlayers = 1
	}
	if (minPlayers > maxPlayers) {
		minPlayers = 1
	}
	return {
		minPlayers: minPlayers,
		maxPlayers: maxPlayers
	}
}

function deriveCursorBasedPlayerCountBounds(sampledServers, fallbackMaxPlayerCount = null) {
	var maxServerCapacity = -1
	var minLoadedPlayers = -1
	var maxLoadedPlayers = -1
	if (Array.isArray(sampledServers)) {
		for (var i = 0; i < sampledServers.length; i++) {
			var serverRow = sampledServers[i]
			var serverCapacity = getServerMaxPlayersCount(serverRow)
			if (serverCapacity > maxServerCapacity) {
				maxServerCapacity = serverCapacity
			}
			var playing = getServerPlayingCount(serverRow)
			if (!Number.isFinite(playing) || playing < 0) {
				continue
			}
			if (minLoadedPlayers < 0 || playing < minLoadedPlayers) {
				minLoadedPlayers = playing
			}
			if (playing > maxLoadedPlayers) {
				maxLoadedPlayers = playing
			}
		}
	}
	var derivedMinPlayers = minLoadedPlayers >= 0 ? Math.max(1, minLoadedPlayers) : 1
	var derivedMaxPlayers = maxServerCapacity > 0 ? maxServerCapacity : maxLoadedPlayers
	if (maxLoadedPlayers > 0 && maxLoadedPlayers > derivedMaxPlayers) {
		derivedMaxPlayers = maxLoadedPlayers
	}
	return normalizeServerFilterPlayerCountBounds({
		minPlayers: derivedMinPlayers,
		maxPlayers: derivedMaxPlayers
	}, fallbackMaxPlayerCount)
}

function getServerFilterPlayerCountThresholds(playerCountBounds) {
	var normalizedBounds = normalizeServerFilterPlayerCountBounds(playerCountBounds)
	if (normalizedBounds == null) {
		return []
	}
	var thresholds = []
	for (var i = normalizedBounds.minPlayers; i <= normalizedBounds.maxPlayers; i++) {
		thresholds.push(i)
	}
	return thresholds
}

function parsePlayerCountSelectionValue(selectionNode) {
	if (selectionNode == null || typeof selectionNode.getAttribute !== "function") {
		return null
	}
	var selectedValue = parseInt(selectionNode.getAttribute('data-player-count'), 10)
	if (!Number.isFinite(selectedValue) || selectedValue <= 0) {
		return null
	}
	return selectedValue
}

function getActiveServerFilterSummaryLabel() {
	var labels = []
	if (activeServerFilterState.preferredLocation != null) {
		labels.push("Location")
	}
	if (activeServerFilterState.oldestServers) {
		labels.push("Oldest Servers")
	}
	if (activeServerFilterState.newestServers) {
		labels.push("Newest Servers")
	}
	if (Number.isFinite(activeServerFilterState.maxPlayers)) {
		labels.push("Maximum Players")
	}
	if (Number.isFinite(activeServerFilterState.minPlayers)) {
		labels.push("Minimum Players")
	}
	if (activeServerFilterState.randomShuffle) {
		labels.push("Random Shuffle")
	}
	if (labels.length == 0) {
		return "RoPro Server Filters"
	}
	return labels.join(" + ")
}

function hasActiveServerFilters() {
	if (activeServerFilterState.serverFiltersEnabled !== true) {
		return false
	}
	if (activeServerFilterState.premiumServerFiltersEnabled !== true) {
		return false
	}
	var hasTransient = (typeof currentTransientFilter !== "undefined" && currentTransientFilter != null)
	var hasUnsuppressedPreferred = (
		activeServerFilterState.preferredLocation != null &&
		preferredSuppressedForSession !== true
	)
	if (hasTransient || hasUnsuppressedPreferred) {
		return true
	}
	return (
		activeServerFilterState.oldestServers === true ||
		activeServerFilterState.newestServers === true ||
		Number.isFinite(activeServerFilterState.maxPlayers) ||
		Number.isFinite(activeServerFilterState.minPlayers) ||
		activeServerFilterState.randomShuffle === true
	)
}

function getImpossibleServerFilterStatusMessage() {
	var selectedMaxPlayers = parseInt(activeServerFilterState.maxPlayers, 10)
	var selectedMinPlayers = parseInt(activeServerFilterState.minPlayers, 10)
	if (
		Number.isFinite(selectedMaxPlayers) &&
		Number.isFinite(selectedMinPlayers) &&
		selectedMinPlayers > selectedMaxPlayers
	) {
		return "Impossible filter combination: Minimum Players (" + selectedMinPlayers + "+) is higher than Maximum Players (" + selectedMaxPlayers + " or less)."
	}
	return ""
}

function getServerFilterCardsPerRow() {
	var viewportWidth = window.innerWidth
	if (!Number.isFinite(viewportWidth)) {
		return 4
	}
	if (viewportWidth >= 992) {
		return 4
	}
	if (viewportWidth >= 768) {
		return 3
	}
	return 2
}

function getServerFilterPageSize() {
	return getServerFilterCardsPerRow() * SERVER_FILTER_ROWS_PER_PAGE
}

function setServerFilterOptionActiveState(optionKey, isActive) {
	var optionButtonIdsByKey = {
		max_players: ["maxPlayersButton", "maxPlayersButtonMini"],
		min_players: ["minPlayersButton", "minPlayersButtonMini"],
		random_shuffle: ["randomShuffleButton", "randomShuffleButtonMini"],
		region_selector: ["regionSelectorButton", "regionSelectorButtonMini"],
		oldest_servers: ["oldestServerButton", "oldestServerButtonMini"],
		newest_servers: ["newestServerButton", "newestServerButtonMini"]
	}
	if (!optionButtonIdsByKey.hasOwnProperty(optionKey)) {
		return
	}
	var buttonIds = optionButtonIdsByKey[optionKey]
	for (var i = 0; i < buttonIds.length; i++) {
		var button = document.getElementById(buttonIds[i])
		if (button == null) {
			continue
		}
		if (isActive) {
			button.classList.add("active")
		} else {
			button.classList.remove("active")
		}
	}
}

function syncMaxPlayersSelectionState() {
	var maxPlayersSelections = document.querySelectorAll('#maxPlayersList .max-players-selection, #maxPlayersListMini .max-players-selection')
	for (var i = 0; i < maxPlayersSelections.length; i++) {
		var selection = maxPlayersSelections[i]
		var selectedValue = parsePlayerCountSelectionValue(selection)
		if (
			Number.isFinite(activeServerFilterState.maxPlayers) &&
			selectedValue === activeServerFilterState.maxPlayers
		) {
			selection.classList.add('active')
		} else {
			selection.classList.remove('active')
		}
	}
	var minPlayersSelections = document.querySelectorAll('#minPlayersList .min-players-selection, #minPlayersListMini .min-players-selection')
	for (var j = 0; j < minPlayersSelections.length; j++) {
		var minSelection = minPlayersSelections[j]
		var minSelectedValue = parsePlayerCountSelectionValue(minSelection)
		if (
			Number.isFinite(activeServerFilterState.minPlayers) &&
			minSelectedValue === activeServerFilterState.minPlayers
		) {
			minSelection.classList.add('active')
		} else {
			minSelection.classList.remove('active')
		}
	}
}

function setActiveOldestServersFilter(isActive) {
	activeServerFilterState.oldestServers = isActive === true
	if (activeServerFilterState.oldestServers) {
		activeServerFilterState.newestServers = false
	}
	syncServerFilterOptionStateUi()
}

function setActiveNewestServersFilter(isActive) {
	activeServerFilterState.newestServers = isActive === true
	if (activeServerFilterState.newestServers) {
		activeServerFilterState.oldestServers = false
	}
	syncServerFilterOptionStateUi()
}

function syncServerFilterOptionStateUi() {
	setServerFilterOptionActiveState("max_players", Number.isFinite(activeServerFilterState.maxPlayers))
	setServerFilterOptionActiveState("min_players", Number.isFinite(activeServerFilterState.minPlayers))
	setServerFilterOptionActiveState("random_shuffle", activeServerFilterState.randomShuffle === true)
	setServerFilterOptionActiveState("region_selector", activeServerFilterState.preferredLocation != null)
	setServerFilterOptionActiveState("oldest_servers", activeServerFilterState.oldestServers === true)
	setServerFilterOptionActiveState("newest_servers", activeServerFilterState.newestServers === true)
	syncMaxPlayersSelectionState()
	syncRobloxSortSelectGate()
	if (typeof syncPremiumServerFilterOptionVisibility === "function") {
		syncPremiumServerFilterOptionVisibility()
	}
}

function syncRobloxSortSelectGate() {
	var sortSelect = document.getElementById('sort-select')
	if (sortSelect == null || typeof sortSelect.querySelectorAll !== "function") {
		return
	}
	var roproOwnsGrid = document.getElementById('ropro-filtered-server-grid') != null
	var cityFilterActive = (
		roproOwnsGrid &&
		activeServerFilterState.preferredLocation != null &&
		preferredSuppressedForSession !== true &&
		shouldApplyRegionParams()
	)
	var sortOptions = sortSelect.querySelectorAll('option')
	for (var i = 0; i < sortOptions.length; i++) {
		var sortOption = sortOptions[i]
		var isUnservable = ROBLOX_UNSERVABLE_SORT_SELECT_VALUES.indexOf(sortOption.value) >= 0
		if (isUnservable && cityFilterActive) {
			sortOption.setAttribute('data-ropro-sort-option-gated', '1')
			sortOption.setAttribute('disabled', 'disabled')
		} else if (sortOption.getAttribute('data-ropro-sort-option-gated') === '1') {
			sortOption.removeAttribute('disabled')
			sortOption.removeAttribute('data-ropro-sort-option-gated')
		}
	}
}

function shouldApplyRegionParams() {
	var gateUnlocked = (
		typeof cachedVisibility === "object" &&
		cachedVisibility != null &&
		cachedVisibility.server_premium_filters_visibility === "unlocked"
	)
	var toggleOn = activeServerFilterState.premiumServerFiltersEnabled === true
	return gateUnlocked && toggleOn
}

function matchesActiveServerPopulationFilters(serverRow) {
	var playing = getServerPlayingCount(serverRow)
	if (robloxExcludeFullServersChecked) {
		var maxPlayers = getServerMaxPlayersCount(serverRow)
		if (!(playing >= 0 && maxPlayers > 0 && playing < maxPlayers)) {
			return false
		}
	}
	if (Number.isFinite(activeServerFilterState.maxPlayers)) {
		var selectedMaxPlayers = parseInt(activeServerFilterState.maxPlayers, 10)
		if (!(playing >= 0 && playing <= selectedMaxPlayers)) {
			return false
		}
	}
	if (Number.isFinite(activeServerFilterState.minPlayers)) {
		var selectedMinPlayers = parseInt(activeServerFilterState.minPlayers, 10)
		if (playing < selectedMinPlayers) {
			return false
		}
	}
	return true
}

function filterSampledServersByActiveFilters(sampledServers) {
	if (!Array.isArray(sampledServers)) {
		return []
	}
	var filteredServers = sampledServers.filter(matchesActiveServerPopulationFilters)
	if (activeServerFilterState.oldestServers || activeServerFilterState.newestServers) {
		return filteredServers
	}
	if (activeServerFilterState.randomShuffle) {
		shuffleArray(filteredServers)
	} else {
		var sortOrder = getRobloxServerSortOrderFromSelect()
		filteredServers.sort(function(leftRow, rightRow) {
			var leftPlaying = getServerPlayingCount(leftRow)
			var rightPlaying = getServerPlayingCount(rightRow)
			var leftHasPlaying = Number.isFinite(leftPlaying) && leftPlaying >= 0
			var rightHasPlaying = Number.isFinite(rightPlaying) && rightPlaying >= 0
			if (!leftHasPlaying && !rightHasPlaying) {
				return 0
			}
			if (!leftHasPlaying) {
				return 1
			}
			if (!rightHasPlaying) {
				return -1
			}
			return sortOrder === "Asc" ? leftPlaying - rightPlaying : rightPlaying - leftPlaying
		})
	}
	return filteredServers
}

function shouldSkipSortDrivenServerFilterRefresh() {
	if (!hasActiveServerFilters()) {
		return false
	}
	return (
		activeServerFilterState.oldestServers === true ||
		activeServerFilterState.newestServers === true ||
		activeServerFilterState.randomShuffle === true
	)
}

function ensureServerFilterLoadingBar() {
	if (document.getElementById('loadingBar') != null) {
		return
	}
	div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = buildRoProLoader({id: "loadingBar", className: "ropro-branded-loader-compact-section", style: "transform: scale(0.82); width:120px; min-height:72px; margin:0 auto;"})
	appendToPublicRunningGamesHeader(div.childNodes[0])
}

function removeServerFilterLoadingBar() {
	var loadingBar = document.getElementById('loadingBar')
	if (loadingBar != null) {
		loadingBar.remove()
	}
}

function fetchServerFilterDatacenterCandidates(placeId) {
	var options = {}
	var normalizedPlaceId = parseInt(placeId, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return Promise.resolve({ok: false, reason: "invalid_place_id"})
	}
	if (typeof activeServerFilterState.preferredLocation === "string" &&
		activeServerFilterState.preferredLocation.length > 0) {
		options.preferredLocation = activeServerFilterState.preferredLocation.slice(0, 128)
	}
	if (activeServerFilterState.oldestServers) {
		options.sortBy = "first_seen_asc"
	}
	if (activeServerFilterState.newestServers) {
		options.sortBy = "first_seen_desc"
	}
	options.limit = 500
	if (!shouldApplyRegionParams()) {
		delete options.preferredLocation
	}
	var message = {greeting: "FetchDatacenterCandidates", placeId: normalizedPlaceId}
	if (options.preferredLocation !== undefined) message.preferredLocation = options.preferredLocation
	if (options.sortBy !== undefined) message.sortBy = options.sortBy
	if (options.limit !== undefined) message.limit = options.limit
	return new Promise(function(resolve) {
		chrome.runtime.sendMessage(message, function(data) {
			resolve(data)
		})
	})
}

function isServerToolVerificationAnswer(answer) {
	return roproApiAdapter.isVerificationRequired(answer != null ? answer.error : null)
}

function extractDatacenterCandidateServers(candidatesResponse) {
	if (candidatesResponse == null || typeof candidatesResponse !== "object") {
		return []
	}
	if (Array.isArray(candidatesResponse.servers)) {
		return candidatesResponse.servers
	}
	if (Array.isArray(candidatesResponse.candidates)) {
		return candidatesResponse.candidates
	}
	if (Array.isArray(candidatesResponse.data)) {
		return candidatesResponse.data
	}
	return []
}

function hydrateRegionEnvelopeFromCandidatesResponse(candidatesResponse) {
	if (candidatesResponse == null || typeof candidatesResponse !== "object") {
		return
	}
	currentRegionEnvelope.regionHit = candidatesResponse.regionHit != null ? candidatesResponse.regionHit : null
	currentRegionEnvelope.fallbackEntity = candidatesResponse.fallbackEntity != null ? candidatesResponse.fallbackEntity : null
	currentRegionEnvelope.currentlyServingEntity = candidatesResponse.currentlyServingEntity != null ? candidatesResponse.currentlyServingEntity : null
}

async function resolveServerFilterPlayerCountBounds(placeId, fallbackMaxPlayerCount) {
	var normalizedPlaceId = parseInt(placeId, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return normalizeServerFilterPlayerCountBounds(null, fallbackMaxPlayerCount)
	}
	if (
		serverFilterPlayerCountBoundsGameId === normalizedPlaceId &&
		serverFilterPlayerCountBounds != null &&
		typeof serverFilterPlayerCountBounds === "object"
	) {
		return serverFilterPlayerCountBounds
	}
	if (
		serverFilterPlayerCountBoundsGameId === normalizedPlaceId &&
		serverFilterPlayerCountBoundsPromise != null
	) {
		return serverFilterPlayerCountBoundsPromise
	}
	serverFilterPlayerCountBoundsGameId = normalizedPlaceId
	var requestGameId = normalizedPlaceId
	serverFilterPlayerCountBoundsPromise = (async function() {
		var candidatesResponse = await fetchServerFilterDatacenterCandidates(requestGameId).catch(function(e) {
			catchAndLog('ERR-PG-5016', 'playerCountBoundsCandidatesFetch')(e);
			return null
		})
		hydrateRegionEnvelopeFromCandidatesResponse(candidatesResponse)
		if (typeof renderRegionChip === "function") {
			renderRegionChip()
		}
		var sampledServers = extractDatacenterCandidateServers(candidatesResponse)
		var derivedBounds = deriveCursorBasedPlayerCountBounds(sampledServers, fallbackMaxPlayerCount)
		if (derivedBounds == null) {
			derivedBounds = normalizeServerFilterPlayerCountBounds(null, fallbackMaxPlayerCount)
		}
		if (serverFilterPlayerCountBoundsGameId === requestGameId) {
			serverFilterPlayerCountBounds = derivedBounds
		}
		return derivedBounds
	})()
		.catch(function(e) {
			catchAndLog('ERR-PG-5017', 'resolvePlayerCountBounds')(e);
			return normalizeServerFilterPlayerCountBounds(null, fallbackMaxPlayerCount)
		})
		.finally(function() {
			if (serverFilterPlayerCountBoundsGameId === requestGameId) {
				serverFilterPlayerCountBoundsPromise = null
			}
		})
	return serverFilterPlayerCountBoundsPromise
}

async function applyActiveServerFilters(placeId, options = {}) {
	var normalizedPlaceId = parseInt(placeId, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return false
	}
	if (!hasActiveServerFilters()) {
		return false
	}
	var impossibleFilterStatus = getImpossibleServerFilterStatusMessage()
	if (impossibleFilterStatus.length > 0) {
		showServerFilterStatus(impossibleFilterStatus)
		return false
	}
	var normalizedVisibleCount = parseInt(options.visibleCount, 10)
	var pageSize = getServerFilterPageSize()
	if (!Number.isFinite(normalizedVisibleCount) || normalizedVisibleCount <= 0) {
		normalizedVisibleCount = pageSize
	}
	normalizedVisibleCount = Math.max(pageSize, normalizedVisibleCount)
	ensureServerFilterLoadingBar()
	var dispatchedToken = serverFilterApplyToken
	try {
		var candidatesResponse = await fetchServerFilterDatacenterCandidates(normalizedPlaceId).catch(function(e) {
			catchAndLog('ERR-PG-5019', 'applyFiltersCandidatesFetch')(e);
			return null
		})
		if (dispatchedToken !== serverFilterApplyToken) {
			return false
		}
		hydrateRegionEnvelopeFromCandidatesResponse(candidatesResponse)
		if (typeof renderRegionChip === "function") {
			renderRegionChip()
		}
		var sampledServers = extractDatacenterCandidateServers(candidatesResponse)
		if (!Array.isArray(sampledServers)) {
			sampledServers = []
		}
		var filteredServers = filterSampledServersByActiveFilters(sampledServers)
		var filterLabel = getActiveServerFilterSummaryLabel()
		var responseOk = candidatesResponse != null && candidatesResponse.ok === true
		var applied = applyServerFilterResults(normalizedPlaceId, filteredServers, false, filterLabel, {
			visibleCount: normalizedVisibleCount,
			sampledServerCount: Array.isArray(sampledServers) ? sampledServers.length : 0,
			responseOk: responseOk,
			verificationRequired: isServerToolVerificationAnswer(candidatesResponse)
		})
		if (applied && options.scrollIntoView === true) {
			scrollPublicRunningGamesHeaderIntoView()
		}
		return applied
	} finally {
		removeServerFilterLoadingBar()
	}
}

async function reapplyServerFiltersOrRestoreNative(placeId, options) {
	var normalizedPlaceId = parseInt(placeId, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return false
	}
	serverFilterApplyToken++
	if (typeof hasActiveServerFilters === "function" && hasActiveServerFilters()) {
		return applyActiveServerFilters(normalizedPlaceId, options || {})
	}
	if (typeof restoreRobloxServerListAfterFilterClear === "function" &&
		Array.isArray(customServerList) && customServerList.length > 0) {
		restoreRobloxServerListAfterFilterClear()
	}
	if (typeof showServerFilterStatus === "function" && (
		document.getElementById('roproServerFilterStatus') != null ||
		document.getElementById('roproServerFilterVerificationPrompt') != null
	)) {
		showServerFilterStatus("")
	}
	return false
}

function resetServerFilterPlayerCountBoundsState() {
	serverFilterPlayerCountBounds = null
	serverFilterPlayerCountBoundsPromise = null
	serverFilterPlayerCountBoundsGameId = null
}

function startServerFilterCacheRefreshLoop(gameID) {
	var normalizedGameId = parseInt(gameID)
	if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) {
		return
	}
	if (
		serverFilterCacheGameId != null &&
		serverFilterCacheGameId !== normalizedGameId
	) {
		serverFilterCacheWarmupPromise = null
		resetServerFilterPlayerCountBoundsState()
	}
	serverFilterCacheGameId = normalizedGameId
	resetServerFilterPlayerCountBoundsState()
}
