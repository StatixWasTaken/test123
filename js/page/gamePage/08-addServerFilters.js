function addServerFilters(placeId, maxPlayerCount) {
	if (document.getElementById('serverFiltersDropdown') != null) {
		return
	}

	var serverContainerHeader = getPublicRunningGamesHeader()
	if (serverContainerHeader == null) {
		return
	}
	serverFiltersDiv = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	serverFiltersDiv.innerHTML = serverFiltersHTML;
	var serverFiltersButton = serverFiltersDiv.childNodes[0]
	var optionsRow = getPublicRunningGamesOptionsRow()
	var mountedAfterOptionsRow = false
	if (optionsRow != null) {
		mountedAfterOptionsRow = true
		serverFiltersButton.classList.add('ropro-server-filters-options-control')
		optionsRow.parentNode.insertBefore(serverFiltersButton, optionsRow.nextSibling)
		if (optionsRow.parentNode != null) {
			optionsRow.parentNode.classList.add('ropro-server-filters-header-grid')
		}
	}
	if (!mountedAfterOptionsRow) {
		var serverRefreshButton = serverContainerHeader.querySelector('.rbx-refresh.refresh-link-icon')
		var serverFiltersHost = serverContainerHeader
		if (serverRefreshButton != null && serverRefreshButton.parentElement != null) {
			serverFiltersHost = serverRefreshButton.parentElement
			serverFiltersHost.classList.add('ropro-server-filters-header-host')
		}
		if (serverRefreshButton != null && serverRefreshButton.parentNode === serverFiltersHost) {
			serverFiltersHost.insertBefore(serverFiltersButton, serverRefreshButton)
		} else {
			serverFiltersHost.appendChild(serverFiltersButton)
		}
	}
	bindRobloxExcludeFullServersCheckbox(placeId)
	bindRobloxSortSelectForCustomList(placeId)
	bindServerFiltersHeaderLayout()
	layoutServerFiltersHeaderControl()
	setTimeout(layoutServerFiltersHeaderControl, 120)

	async function checkSettings() {
		if (await fetchSetting("serverFilters") == false) {
			document.getElementById('roproServerFiltersButton').style.display = "none"
			var miniButton = document.getElementById('roproServerFiltersMiniButton')
			if (miniButton != null) {
				miniButton.style.display = "none"
			}
		}
	}

	checkSettings()
	startServerFilterCacheRefreshLoop(parseInt(placeId))
	bindServerFiltersDismissListeners()
	bindServerFilterPickClickGuard()
	bindServerFiltersCloseButton('serverFiltersCloseButton')
	bindServerFiltersCloseButton('serverFiltersCloseButtonMini')
	bindServerFiltersDropdownToggle('serverFiltersDropdown', 'serverFiltersDropdownBox')

	function closePlayerCountSelectors() {
		var playerCountButtons = [
			document.getElementById('maxPlayersButton'),
			document.getElementById('maxPlayersButtonMini'),
			document.getElementById('minPlayersButton'),
			document.getElementById('minPlayersButtonMini')
		]
		for (var i = 0; i < playerCountButtons.length; i++) {
			if (playerCountButtons[i] != null) {
				playerCountButtons[i].classList.remove('selector-open')
			}
		}
	}

	async function applyServerFiltersFromSelection(scrollIntoView) {
		closePlayerCountSelectors()
		syncServerFilterOptionStateUi()
		var applied = await reapplyServerFiltersOrRestoreNative(placeId, {scrollIntoView: scrollIntoView === true})
		if (!applied && scrollIntoView === true && !hasActiveServerFilters()) {
			scrollPublicRunningGamesHeaderIntoView()
		}
	}

	function bindPlayerCountSelectorToggle(buttonId) {
		var selectorButton = document.getElementById(buttonId)
		if (selectorButton == null) {
			return
		}
		selectorButton.addEventListener('click', function() {
			var wasOpen = this.classList.contains('selector-open')
			closePlayerCountSelectors()
			if (!wasOpen) {
				this.classList.add('selector-open')
			}
		})
	}

	function bindPlayerCountSelection(button, stateKey) {
		if (button == null) {
			return
		}
		button.addEventListener('click', async function(e) {
			var selectedPlayerCount = parsePlayerCountSelectionValue(this)
			if (!Number.isFinite(selectedPlayerCount) || selectedPlayerCount <= 0) {
				return
			}
			if (!activeServerFilterState.hasOwnProperty(stateKey)) {
				return
			}
			e.stopPropagation()
			recordServerFilterPick(this.parentElement)
			if (activeServerFilterState[stateKey] === selectedPlayerCount) {
				activeServerFilterState[stateKey] = null
			} else {
				activeServerFilterState[stateKey] = selectedPlayerCount
			}
			await applyServerFiltersFromSelection(false)
		})
	}

		function createPlayerCountSelectionNode(selectionClass, playerCount, suffixText) {
			var normalizedPlayerCount = parseInt(playerCount, 10)
			if (!Number.isFinite(normalizedPlayerCount) || normalizedPlayerCount <= 0) {
				return null
			}
			var button = document.createElement('div')
			button.className = selectionClass
			button.style.backgroundColor = "#232527"
			button.style.height = "40px"
			button.style.width = "177.5px"
			button.style.margin = "5px"
			button.style.borderRadius = "5px"
			button.style.padding = "10px"
			button.style.fontSize = "15px"
			button.style.fontWeight = "800"
			var localizedLabel = normalizedPlayerCount + " player" + (normalizedPlayerCount == 1 ? '' : 's') + " " + suffixText
			button.textContent = localizedLabel
			button.setAttribute('data-player-count', String(normalizedPlayerCount))
			return button
		}

		var playerCountListIds = ['maxPlayersList', 'maxPlayersListMini', 'minPlayersList', 'minPlayersListMini']

		function clearPlayerCountSelectionLists() {
			for (var i = 0; i < playerCountListIds.length; i++) {
				var listNode = document.getElementById(playerCountListIds[i]);
				if (listNode == null) {
					continue
				}
				listNode.innerHTML = "";
			}
		}

		function appendPlayerCountLoadingState(listNode) {
			if (listNode == null) {
				return
			}
			var loadingState = document.createElement('div')
			loadingState.className = 'ropro-player-count-loading-state'
			loadingState.setAttribute('role', 'status')
			loadingState.setAttribute('aria-live', 'polite')
			var spinner = document.createElement('span')
			spinner.className = 'ropro-player-count-spinner'
			spinner.setAttribute('aria-hidden', 'true')
			var loadingLabel = document.createElement('span')
			loadingLabel.className = 'ropro-player-count-loading-label'
			loadingLabel.textContent = "Gathering server data..."
			loadingState.appendChild(spinner)
			loadingState.appendChild(loadingLabel)
			listNode.appendChild(loadingState)
		}

		function appendPlayerCountEmptyState(listNode, message) {
			if (listNode == null) {
				return
			}
			var emptyState = document.createElement('div')
			emptyState.className = 'ropro-player-count-empty-state'
			emptyState.textContent = message
			listNode.appendChild(emptyState)
		}

		function renderPlayerCountSelectionLoadingState() {
			clearPlayerCountSelectionLists()
			for (var i = 0; i < playerCountListIds.length; i++) {
				var listNode = document.getElementById(playerCountListIds[i])
				appendPlayerCountLoadingState(listNode)
			}
		}

		function reconcileActivePlayerCountFilterState(playerCountBounds) {
			var normalizedBounds = normalizeServerFilterPlayerCountBounds(playerCountBounds, maxPlayerCount)
			if (normalizedBounds == null) {
				activeServerFilterState.maxPlayers = null
				activeServerFilterState.minPlayers = null
				return
			}
			if (
				Number.isFinite(activeServerFilterState.maxPlayers) &&
				(activeServerFilterState.maxPlayers < normalizedBounds.minPlayers ||
					activeServerFilterState.maxPlayers > normalizedBounds.maxPlayers)
			) {
				activeServerFilterState.maxPlayers = null
			}
			if (
				Number.isFinite(activeServerFilterState.minPlayers) &&
				(activeServerFilterState.minPlayers < normalizedBounds.minPlayers ||
					activeServerFilterState.minPlayers > normalizedBounds.maxPlayers)
			) {
				activeServerFilterState.minPlayers = null
			}
		}

		function renderPlayerCountSelectionOptions(playerCountBounds) {
			clearPlayerCountSelectionLists()
			var normalizedBounds = normalizeServerFilterPlayerCountBounds(playerCountBounds, maxPlayerCount)
			var thresholds = getServerFilterPlayerCountThresholds(normalizedBounds)
			reconcileActivePlayerCountFilterState(normalizedBounds)
			var maxPlayersList = document.getElementById('maxPlayersList')
			var maxPlayersListMini = document.getElementById('maxPlayersListMini')
			var minPlayersList = document.getElementById('minPlayersList')
			var minPlayersListMini = document.getElementById('minPlayersListMini')
			if (thresholds.length === 0) {
				var noRangeMessage = "No player-count range available."
				appendPlayerCountEmptyState(maxPlayersList, noRangeMessage)
				appendPlayerCountEmptyState(maxPlayersListMini, noRangeMessage)
				appendPlayerCountEmptyState(minPlayersList, noRangeMessage)
				appendPlayerCountEmptyState(minPlayersListMini, noRangeMessage)
				syncServerFilterOptionStateUi()
				return
			}
			for (var thresholdIndex = 0; thresholdIndex < thresholds.length; thresholdIndex++) {
				var playerCountThreshold = thresholds[thresholdIndex]
				var maxPlayersButton = createPlayerCountSelectionNode("max-players-selection", playerCountThreshold, "or less")
				var maxPlayersButtonMini = createPlayerCountSelectionNode("max-players-selection", playerCountThreshold, "or less")
				var minPlayersButton = createPlayerCountSelectionNode("min-players-selection", playerCountThreshold, "or more")
				var minPlayersButtonMini = createPlayerCountSelectionNode("min-players-selection", playerCountThreshold, "or more")
				if (maxPlayersButton != null && maxPlayersList != null) {
					maxPlayersList.appendChild(maxPlayersButton)
					bindPlayerCountSelection(maxPlayersButton, "maxPlayers")
				}
				if (maxPlayersButtonMini != null && maxPlayersListMini != null) {
					maxPlayersListMini.appendChild(maxPlayersButtonMini)
					bindPlayerCountSelection(maxPlayersButtonMini, "maxPlayers")
				}
				if (minPlayersButton != null && minPlayersList != null) {
					minPlayersList.appendChild(minPlayersButton)
					bindPlayerCountSelection(minPlayersButton, "minPlayers")
				}
				if (minPlayersButtonMini != null && minPlayersListMini != null) {
					minPlayersListMini.appendChild(minPlayersButtonMini)
					bindPlayerCountSelection(minPlayersButtonMini, "minPlayers")
				}
			}
			syncServerFilterOptionStateUi()
		}

		async function warmPlayerCountSelectionOptions() {
			var normalizedPlaceId = parseInt(placeId, 10)
			if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
				renderPlayerCountSelectionOptions(normalizeServerFilterPlayerCountBounds(null, maxPlayerCount))
				return
			}
			renderPlayerCountSelectionLoadingState()
			var derivedBounds = await resolveServerFilterPlayerCountBounds(normalizedPlaceId, maxPlayerCount)
			var currentGameId = getCurrentGameRouteId()
			if (Number.isFinite(currentGameId) && currentGameId !== normalizedPlaceId) {
				return
			}
			renderPlayerCountSelectionOptions(derivedBounds)
		}

	bindPlayerCountSelectorToggle('maxPlayersButton')
	bindPlayerCountSelectorToggle('maxPlayersButtonMini')
	bindPlayerCountSelectorToggle('minPlayersButton')
	bindPlayerCountSelectorToggle('minPlayersButtonMini')

	document.getElementById('randomShuffleButton').addEventListener('click', async function() {
		activeServerFilterState.randomShuffle = !activeServerFilterState.randomShuffle
		await applyServerFiltersFromSelection(false)
	})

	var randomShuffleButtonMini = document.getElementById('randomShuffleButtonMini')
	if (randomShuffleButtonMini != null) {
		randomShuffleButtonMini.addEventListener('click', async function() {
			document.getElementById('randomShuffleButton').click()
			scrollPublicRunningGamesHeaderIntoView()
		})
	}

	function bindRegionChipClick(buttonId) {
		var chip = document.getElementById(buttonId)
		if (chip == null) {
			return
		}
		chip.addEventListener('click', async function() {
			if (!isRegionGateUnlocked()) {
				var disabled = Array.isArray(cachedDisabledFeatures) ? cachedDisabledFeatures : []
				if (disabled.indexOf('preferredRegionPicker') === -1) {
					openRegionFiltersUpgradeModal("region")
				}
				return
			}
			var normalizedPlaceId = parseInt(placeId, 10)
			if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
				return
			}
			closeServerFiltersDropdownBoxes(true)
			var result = null
			try {
				result = await window.roproGlobePicker_openWithRetry({
					placeId: normalizedPlaceId,
					preferredDatacenter: currentPreferredDatacenter,
					regionHit: (currentRegionEnvelope && currentRegionEnvelope.regionHit) || null,
					fallbackEntity: (currentRegionEnvelope && currentRegionEnvelope.fallbackEntity) || null
				})
			} catch (e) {
				catchAndLog('ERR-PG-5061', 'regionChipOpenGlobePicker')(e)
				return
			}
			if (result == null) {
				return
			}
			if (isServerToolVerificationAnswer(result)) {
				showServerVerificationModal("Verify your RoPro user to pick a server location.", "server_location_picker")
				return
			}
			if (typeof result === "object" && result.error) {
				return
			}
			if (typeof result !== "object" || typeof result.location !== "string" || result.location.length === 0) {
				return
			}
			var pickMode = (typeof result.mode === "string" && result.mode === "filter") ? "filter" : "preferredPick"
			serverFilterApplyToken++
			preferredSuppressedForSession = false
			if (pickMode === "filter") {
				currentTransientFilter = result
				activeServerFilterState.preferredLocation = result.location
				if (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope) {
					currentRegionEnvelope.regionHit = null
					currentRegionEnvelope.fallbackEntity = null
					currentRegionEnvelope.currentlyServingEntity = null
				}
				renderRegionChip()
				renderRandomServerLabel()
				await applyServerFiltersFromSelection(false)
				return
			}
			var setResp = null
			try {
				setResp = await window.roproGlobePicker_setPreferredDatacenter(result)
			} catch (e) {
				catchAndLog('ERR-PG-5062', 'regionChipSetPreferredDatacenter')(e)
				return
			}
			if (!setResp || setResp.ok !== true) {
				console.warn('SetPreferredDatacenter refused:', setResp && setResp.error)
				if (typeof renderRegionChip === "function") renderRegionChip()
				return
			}
			currentPreferredDatacenter = result
			currentTransientFilter = null
			activeServerFilterState.preferredLocation = result.location
			if (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope) {
				currentRegionEnvelope.regionHit = null
				currentRegionEnvelope.fallbackEntity = null
				currentRegionEnvelope.currentlyServingEntity = null
			}
			renderRegionChip()
			renderRandomServerLabel()
			await applyServerFiltersFromSelection(false)
		})
	}
	bindRegionChipClick('regionSelectorButton')
	bindRegionChipClick('regionSelectorButtonMini')

	function bindClearRegionClick(buttonId) {
		var btn = document.getElementById(buttonId)
		if (btn == null) {
			return
		}
		btn.addEventListener('click', async function(ev) {
			ev.stopPropagation()
			serverFilterApplyToken++
			if (typeof showServerFilterStatus === "function") {
				showServerFilterStatus("")
			}
			if (currentTransientFilter != null) {
				currentTransientFilter = null
				if (currentPreferredDatacenter != null && typeof currentPreferredDatacenter === "object" &&
					typeof currentPreferredDatacenter.location === "string" && currentPreferredDatacenter.location.length > 0) {
					activeServerFilterState.preferredLocation = currentPreferredDatacenter.location
				} else {
					activeServerFilterState.preferredLocation = null
				}
				if (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope) {
					currentRegionEnvelope.regionHit = null
					currentRegionEnvelope.fallbackEntity = null
					currentRegionEnvelope.currentlyServingEntity = null
				}
				renderRegionChip()
				renderRandomServerLabel()
				if (typeof reapplyServerFiltersOrRestoreNative === "function") {
					var normalizedPlaceId = parseInt(placeId, 10)
					if (Number.isFinite(normalizedPlaceId) && normalizedPlaceId > 0) {
						reapplyServerFiltersOrRestoreNative(normalizedPlaceId).catch(catchAndLog('ERR-PG-5069', 'clearRegionTransient'))
					}
				}
				return
			}
			if (currentPreferredDatacenter != null) {
				preferredSuppressedForSession = true
				activeServerFilterState.preferredLocation = null
				if (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope) {
					currentRegionEnvelope.regionHit = null
					currentRegionEnvelope.fallbackEntity = null
					currentRegionEnvelope.currentlyServingEntity = null
				}
				renderRegionChip()
				renderRandomServerLabel()
				if (typeof reapplyServerFiltersOrRestoreNative === "function") {
					var normalizedClearPlaceId = parseInt(placeId, 10)
					if (Number.isFinite(normalizedClearPlaceId) && normalizedClearPlaceId > 0) {
						reapplyServerFiltersOrRestoreNative(normalizedClearPlaceId).catch(catchAndLog('ERR-PG-5069', 'clearRegionPreferredSuppress'))
					}
				}
			}
		})
	}
	bindClearRegionClick('ropro-clear-region-button')
	bindClearRegionClick('ropro-clear-region-button-mini')

	function bindOldestChipClick(buttonId) {
		var chip = document.getElementById(buttonId)
		if (chip == null) {
			return
		}
		chip.addEventListener('click', async function() {
			if (!isPremiumServerFiltersGateUnlocked()) {
				openRegionFiltersUpgradeModal("oldest_servers")
				return
			}
			setActiveOldestServersFilter(activeServerFilterState.oldestServers !== true)
			await applyServerFiltersFromSelection(false)
		})
	}
	bindOldestChipClick('oldestServerButton')
	bindOldestChipClick('oldestServerButtonMini')

	function bindNewestChipClick(buttonId) {
		var chip = document.getElementById(buttonId)
		if (chip == null) {
			return
		}
		chip.addEventListener('click', async function() {
			if (!isPremiumServerFiltersGateUnlocked()) {
				openRegionFiltersUpgradeModal("newest_servers")
				return
			}
			setActiveNewestServersFilter(activeServerFilterState.newestServers !== true)
			await applyServerFiltersFromSelection(false)
		})
	}
	bindNewestChipClick('newestServerButton')
	bindNewestChipClick('newestServerButtonMini')

		renderPlayerCountSelectionLoadingState()
		syncServerFilterOptionStateUi()
		warmPlayerCountSelectionOptions().catch(function(e) {
			catchAndLog('ERR-PG-5033', 'warmPlayerCountSelectionOptions')(e);
			renderPlayerCountSelectionOptions(normalizeServerFilterPlayerCountBounds(null, maxPlayerCount))
		})
	}

var SERVER_FILTER_PICK_CLICK_GUARD_MS = 500
var serverFilterPickClickGuardState = null

function recordServerFilterPick(listNode) {
	serverFilterPickClickGuardState = null
	if (listNode == null || typeof listNode.getBoundingClientRect !== "function") {
		return
	}
	var box = listNode.getBoundingClientRect()
	if (!(box.width > 0) || !(box.height > 0)) {
		return
	}
	serverFilterPickClickGuardState = {
		time: Date.now(),
		left: box.left,
		top: box.top,
		right: box.right,
		bottom: box.bottom
	}
}

function isServerFilterPickSecondClick(event) {
	var state = serverFilterPickClickGuardState
	if (state == null || event.isTrusted !== true || !(event.detail >= 2)) {
		return false
	}
	var elapsed = Date.now() - state.time
	if (!(elapsed >= 0 && elapsed < SERVER_FILTER_PICK_CLICK_GUARD_MS)) {
		return false
	}
	var x = event.clientX
	var y = event.clientY
	return x >= state.left && x <= state.right && y >= state.top && y <= state.bottom
}

function bindServerFilterPickClickGuard() {
	if (bindServerFilterPickClickGuard.bound === true) {
		return
	}
	window.addEventListener('click', function(event) {
		if (!isServerFilterPickSecondClick(event)) {
			return
		}
		event.preventDefault()
		event.stopImmediatePropagation()
	}, true)
	bindServerFilterPickClickGuard.bound = true
}

function isPremiumServerFiltersGateUnlocked() {
	var tierOk = typeof cachedVisibility !== "undefined" && cachedVisibility != null &&
		cachedVisibility.server_premium_filters_visibility === "unlocked"
	var toggleOk = typeof activeServerFilterState !== "undefined" && activeServerFilterState != null &&
		activeServerFilterState.premiumServerFiltersEnabled === true
	return tierOk && toggleOk
}

function isRegionGateUnlocked() {
	if (!isPremiumServerFiltersGateUnlocked()) {
		return false
	}
	var disabled = (typeof cachedDisabledFeatures !== "undefined" && Array.isArray(cachedDisabledFeatures)) ?
		cachedDisabledFeatures : []
	return disabled.indexOf("preferredRegionPicker") === -1
}

function syncPremiumServerFilterOptionVisibility() {
	var chipDisplay = activeServerFilterState.premiumServerFiltersEnabled === true ? "" : "none"
	var chipIds = [
		"regionSelectorButton",
		"regionSelectorButtonMini",
		"oldestServerButton",
		"oldestServerButtonMini",
		"newestServerButton",
		"newestServerButtonMini"
	]
	var changed = false
	for (var i = 0; i < chipIds.length; i++) {
		var chip = document.getElementById(chipIds[i])
		if (chip == null || chip.style.display === chipDisplay) {
			continue
		}
		chip.style.display = chipDisplay
		changed = true
	}
	if (changed && typeof layoutServerFiltersHeaderControl === "function") {
		layoutServerFiltersHeaderControl()
	}
}

function openRegionFiltersUpgradeModal(featureKey) {
	var labelMap = {
		region: "Preferred server city and location-matched random server",
		oldest_servers: "Oldest servers filter",
		newest_servers: "Newest servers filter"
	}
	var normalizedKey = typeof featureKey === "string" ? featureKey : ""
	var featureLabel = labelMap.hasOwnProperty(normalizedKey)
		? labelMap[normalizedKey]
		: "This server filter"
	var premiumFiltersGate = (typeof gamePageVisualGates !== "undefined" && gamePageVisualGates != null)
		? gamePageVisualGates.server_premium_filters_visibility
		: null
	var modal = roproApiAdapter.openUpgradeModalForVisualGate(premiumFiltersGate, {
		fallbackTier: "plus",
		contextLabel: "RoPro Server Filters",
		featureLabel: featureLabel,
		benefits: [
			"Set a preferred server city and join nearby servers",
			"Oldest and Newest server filters",
			"Animated Profile Themes",
			"Trade Value and Demand Calculator"
		],
		ctaLabel: "Subscribe",
		ctaHref: "https://ropro.io#plus",
		footerText: "Find a full list in RoPro settings."
	})
	if (modal == null) {
		var noticeOptions = {
			contextLabel: "RoPro Server Filters",
			contextKey: "server_filters"
		}
		if (
			premiumFiltersGate != null &&
			typeof premiumFiltersGate === "object" &&
			String(premiumFiltersGate.reason).trim().toLowerCase() === "subscription_unknown"
		) {
			noticeOptions.message = "RoPro Server Filters: RoPro could not confirm your subscription. Open RoPro settings. Then reload this page."
		}
		roproApiAdapter.notifyVisualGateIssue(premiumFiltersGate, noticeOptions)
		return
	}
	closeServerFiltersDropdownBoxes(true)
	modal.style.display = "block"
}

function readRobloxExcludeFullServersCheckbox() {
	var optionsRow = getPublicRunningGamesOptionsRow()
	if (optionsRow == null) {
		return false
	}
	var checkbox = optionsRow.querySelector('input[type="checkbox"]')
	if (checkbox != null) {
		return checkbox.checked === true
	}
	var checkboxWrapper = optionsRow.querySelector('.checkbox')
	if (checkboxWrapper != null) {
		var innerInput = checkboxWrapper.querySelector('input[type="checkbox"]')
		if (innerInput != null) {
			return innerInput.checked === true
		}
		return checkboxWrapper.classList.contains('checked')
	}
	return false
}

function handleRobloxExcludeFullChange(placeId) {
	var newChecked = readRobloxExcludeFullServersCheckbox()
	if (newChecked === robloxExcludeFullServersChecked) {
		return
	}
	robloxExcludeFullServersChecked = newChecked
	try {
		RoProBreadcrumb.log('feature', 'nativeControlReapply', {
			control: 'excludeFull',
			checked: newChecked,
			hasFilters: hasActiveServerFilters(),
			customLen: Array.isArray(customServerList) ? customServerList.length : 0
		})
	} catch (e) {  }
	reapplyServerFiltersOrRestoreNative(placeId, {
		visibleCount: Math.max(getServerFilterPageSize(), serverFilterVisibleCount)
	}).catch(catchAndLog('ERR-PG-5060', 'robloxExcludeFullCheckboxReapply'))
}

function bindRobloxExcludeFullServersCheckbox(placeId) {
	var optionsRow = getPublicRunningGamesOptionsRow()
	if (optionsRow == null) {
		return
	}
	if (optionsRow.getAttribute('data-ropro-exclude-full-bound') === '1') {
		return
	}
	optionsRow.setAttribute('data-ropro-exclude-full-bound', '1')
	robloxExcludeFullServersChecked = readRobloxExcludeFullServersCheckbox()

	optionsRow.addEventListener('click', function() {
		setTimeout(function() { handleRobloxExcludeFullChange(placeId) }, 100)
	})

	var checkboxInput = optionsRow.querySelector('input[type="checkbox"]')
	if (checkboxInput != null) {
		checkboxInput.addEventListener('change', function() {
			setTimeout(function() { handleRobloxExcludeFullChange(placeId) }, 50)
		})
	}
}

function bindRobloxSortSelectForCustomList(placeId) {
	var sortSelect = document.getElementById('sort-select')
	if (sortSelect == null || sortSelect.getAttribute('data-ropro-custom-list-sort-bound') === '1') {
		return
	}
	sortSelect.setAttribute('data-ropro-custom-list-sort-bound', '1')
	sortSelect.addEventListener('change', function() {
		try {
			RoProBreadcrumb.log('feature', 'nativeControlReapply', {
				control: 'sortSelect',
				value: sortSelect.value,
				hasFilters: hasActiveServerFilters(),
				customLen: Array.isArray(customServerList) ? customServerList.length : 0
			})
		} catch (e) {  }
		syncRobloxSortSelectGate()
		if (shouldSkipSortDrivenServerFilterRefresh()) {
			return
		}
		reapplyServerFiltersOrRestoreNative(placeId, {
			visibleCount: Math.max(getServerFilterPageSize(), serverFilterVisibleCount)
		}).catch(catchAndLog('ERR-PG-5067', 'sortSelectReapply'))
	})
}
