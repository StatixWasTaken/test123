
function showRandomServerFallbackChoice(modal, servedLocation, onConfirm) {
	if (modal == null) {
		return
	}
	var buttonRow = modal.getElementsByClassName('modal-btns')[0]
	var confirmButton = modal.querySelector('#confirm-btn')
	var declineButton = modal.querySelector('#decline-btn')
	if (buttonRow == null || confirmButton == null || declineButton == null) {
		onConfirm()
		return
	}
	confirmButton.textContent = servedLocation != null
		? "Join a server in " + servedLocation
		: "Join a random server"
	declineButton.textContent = "Cancel"
	confirmButton.removeAttribute('href')
	declineButton.removeAttribute('href')
	declineButton.style.display = ""
	buttonRow.style.display = "block"

	confirmButton.addEventListener('click', function(clickEvent) {
		clickEvent.preventDefault()
		closeRandomServerModal()
		onConfirm()
	})
	declineButton.addEventListener('click', function(clickEvent) {
		clickEvent.preventDefault()
		closeRandomServerModal()
	})
	if (typeof confirmButton.focus === "function") {
		confirmButton.focus()
	}
}

function mountServerVerificationPrompt(modal, message, surface) {
	if (modal == null) {
		return null
	}
	var messageNode = modal.getElementsByClassName('modal-message')[0]
	if (messageNode == null) {
		return null
	}
	var loadingNode = modal.getElementsByClassName('loading')[0]
	if (loadingNode != null) {
		loadingNode.style.display = "none"
	}
	var statusTextNode = modal.getElementsByClassName('random-server-status-text')[0]
	if (statusTextNode != null) {
		statusTextNode.style.display = "none"
	}
	var prompt = roproApiAdapter.showVerificationPrompt(messageNode, { message: message, surface: surface })
	var promptLink = prompt != null ? prompt.querySelector('button.ropro-verification-prompt-button') : null
	if (promptLink != null && typeof promptLink.focus === "function") {
		promptLink.focus()
	}
	return prompt
}

function showServerVerificationModal(message, surface) {
	var host = document.getElementById('rbx-body')
	if (host == null) {
		host = document.body
	}
	if (host == null) {
		return null
	}
	var oldContainer = document.getElementById('roproServerVerificationModalContainer')
	if (oldContainer != null) {
		oldContainer.remove()
	}
	var verificationModal = buildRoProServerModal(host, "roproServerVerificationModalContainer")
	var closeButton = verificationModal.container.getElementsByClassName('close')[0]
	if (closeButton != null) {
		closeButton.addEventListener('click', function() {
			verificationModal.container.remove()
		})
	}
	return mountServerVerificationPrompt(verificationModal.modal, message, surface)
}

function fetchSetting(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSetting", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchVisualGate(gateKey) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.getVisualGatePromise === "function"
	) {
		return roproApiAdapter.getVisualGatePromise(gateKey)
	}
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetVisualGate", gateKey: gateKey},
			function(data) {
				resolve(data)
			}
		)
	})
}

function getLocalStorage(key) {
	return new Promise(resolve => {
		chrome.storage.local.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function setLocalStorage(key, value) {
	return new Promise(resolve => {
		chrome.storage.local.set({[key]: value}, function(){
			resolve()
		})
	})
}

function getStorage(key) {
	return new Promise(resolve => {
		chrome.storage.sync.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function setStorage(key, value) {
	return new Promise(resolve => {
		chrome.storage.sync.set({[key]: value}, function(){
			resolve()
		})
	})
}

function checkVerification() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "CheckVerification"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function addCommas(nStr){
	nStr += '';
	var x = nStr.split('.');
	var x1 = x[0];
	var x2 = x.length > 1 ? '.' + x[1] : '';
	var rgx = /(\d+)(\d{3})/;
	while (rgx.test(x1)) {
		x1 = x1.replace(rgx, '$1' + ',' + '$2');
	}
	return x1 + x2;
}

async function getPlayerThumbnails(playerTokens, thumbnailType = "AvatarHeadshot") {
	if (!Array.isArray(playerTokens) || playerTokens.length === 0) {
		return
	}
	var fallbackThumbnailUrl = chrome.runtime.getURL('/images/empty.png')
	var dedupedTokens = []
	var seenTokens = {}
	for (var tokenIndex = 0; tokenIndex < playerTokens.length; tokenIndex++) {
		var normalizedToken = stripTags(playerTokens[tokenIndex])
		if (typeof normalizedToken !== "string" || normalizedToken.length === 0 || seenTokens.hasOwnProperty(normalizedToken)) {
			continue
		}
		seenTokens[normalizedToken] = true
		dedupedTokens.push(normalizedToken)
	}
	for (var i = 0; i < dedupedTokens.length; i += 100) {
		var pendingChunk = dedupedTokens.slice(i, i + 100)
		for (var attempt = 0; attempt < 2 && pendingChunk.length > 0; attempt++) {
			var batch = []
			for (var j = 0; j < pendingChunk.length; j++) {
				batch.push({
					format: "png",
					requestId: "0:" + pendingChunk[j] + ":AvatarHeadshot:150x150:png:regular",
					size: "150x150",
					targetId: 0,
					token: pendingChunk[j],
					type: thumbnailType
				})
			}
			var thumbnails = await fetchThumbnailBatch(batch)
			var unresolvedTokens = {}
			for (var pendingIndex = 0; pendingIndex < pendingChunk.length; pendingIndex++) {
				unresolvedTokens[pendingChunk[pendingIndex]] = true
			}
			if (thumbnails != null && Array.isArray(thumbnails.data)) {
				for (var k = 0; k < thumbnails.data.length; k++) {
					if (thumbnails.data[k] == null || typeof thumbnails.data[k] !== "object") {
						continue
					}
					var requestId = typeof thumbnails.data[k].requestId === "string" ? thumbnails.data[k].requestId : ""
					var requestSegments = requestId.split(":")
					if (requestSegments.length < 2) {
						continue
					}
					var playerToken = stripTags(requestSegments[1])
					if (playerToken.length === 0) {
						continue
					}
					delete unresolvedTokens[playerToken]
					var imageUrl = typeof thumbnails.data[k].imageUrl === "string" ? stripTags(thumbnails.data[k].imageUrl) : ""
					if (imageUrl.length > 0) {
						$('.ropro-player-thumbnail-' + playerToken).attr("src", imageUrl)
					}
				}
			}
			pendingChunk = Object.keys(unresolvedTokens)
			if (attempt === 0 && pendingChunk.length > 0) {
				await new Promise(resolve => {
					setTimeout(resolve, 250)
				})
			}
		}
		for (var unresolvedIndex = 0; unresolvedIndex < pendingChunk.length; unresolvedIndex++) {
			$('.ropro-player-thumbnail-' + pendingChunk[unresolvedIndex]).attr("src", fallbackThumbnailUrl)
		}
	}
}

var loadMoreInitialized = false

async function loadServerPage(gameID, index, reverse){
	serversHTML = ""
	serverPage = Array.isArray(customServerList) ? customServerList : []
	var pageSize = getServerFilterPageSize()
	var normalizedVisibleCount = parseInt(index, 10)
	if (!Number.isFinite(normalizedVisibleCount) || normalizedVisibleCount <= 0) {
		normalizedVisibleCount = pageSize
	}
	normalizedVisibleCount = Math.max(pageSize, normalizedVisibleCount)
	var maxRenderCount = Math.min(serverPage.length, normalizedVisibleCount)
	if (document.getElementsByClassName('btr-server-pager').length > 0) {
		document.getElementsByClassName('btr-server-pager')[0].style.display = "none"
	}
	isCardList = $('.card-list.rbx-public-game-server-item-container').length > 0
	setRoProFilteredServerGridActive(isCardList)
	var playerTokens = []
	for (i = 0; i < maxRenderCount; i++) {
		server = serverPage[i]
		if (server == null || typeof server !== "object") {
			continue
		}
		gameId = sanitizeServerId(server.id)
		if (gameId.length === 0) {
			continue
		}
		placeId = parseInt(globalGameId)
		var playingCount = parseInt(server.playing, 10)
		if (!Number.isFinite(playingCount) || playingCount < 0) {
			playingCount = 0
		}
		var maxPlayersCount = parseInt(server.maxPlayers, 10)
		if (!Number.isFinite(maxPlayersCount) || maxPlayersCount <= 0) {
			maxPlayersCount = 1
		}
		if (playingCount > maxPlayersCount) {
			playingCount = maxPlayersCount
		}
		var playerCountGaugePercent = Math.max(0, Math.min(100, Math.round(playingCount / maxPlayersCount * 100)))
		playerCount = playingCount + " of " + maxPlayersCount + " people max"
		playersHTML = ""
		var serverPlayerTokens = Array.isArray(server.playerTokens) ? server.playerTokens : []
		for (j = 0; j < Math.min(serverPlayerTokens.length, 5); j++) {
			playerToken = stripTags(serverPlayerTokens[j])
			if (typeof playerToken !== "string" || playerToken.length === 0) {
				continue
			}
			if (isCardList) {
				playerHTML = `<span class="avatar avatar-headshot-md player-avatar"><span class="thumbnail-2d-container avatar-card-image"><img class="ropro-player-thumbnail-${stripTags(playerToken)}" src="${chrome.runtime.getURL('/images/empty.png')}" alt="" title=""></span></span>`
			} else {
				playerHTML = `<span class="special-span avatar avatar-headshot-sm player-avatar"><a class="avatar-card-link"><img class="ropro-player-thumbnail-${stripTags(playerToken)} avatar-card-image"></a></span>`
			}
			playersHTML += playerHTML
			playerTokens.push(playerToken)
		}
		var shortServerId = "";
		if (gameId.split("-").length >= 3) {
			shortServerId = gameId.split("-")[1] + "-" + gameId.split("-")[2]
		} else {
			shortServerId = "Null"
		}
		if (isCardList) {
			var showCardInfo = shouldShowServerCardInfo()
			var locationForDecoration = null
			if (showCardInfo) {
				locationForDecoration = (typeof server.location === "string" && server.location.trim() !== "")
					? server.location
					: null
			}
			var serverIdLineHtml = roproFormatServerIdLine(shortServerId, locationForDecoration)
			var serverIdLineText = "ID: " + stripTags(shortServerId)
				+ (locationForDecoration ? " · Location: " + stripTags(locationForDecoration) : "")
			var infoChipHtml = showCardInfo ? roproRenderInfoChip(server) : ""
			serversHTML += `<li class="rbx-public-game-server-item col-md-3 col-sm-4 col-xs-6" data-gameid="${gameId}" data-placeid="${placeId}"><div class="card-item card-item-public-server">
			<div class="player-thumbnails-container">${playersHTML}${playingCount > 5 ? `<span class="avatar avatar-headshot-md player-avatar hidden-players-placeholder">+${playingCount - 5}</span>` : ``}</div>
			<div class="rbx-public-game-server-details game-server-details">
			<div class="text-info rbx-game-status rbx-public-game-server-status text-overflow">${playerCount}</div>
			<div class="server-player-count-gauge border"><div class="gauge-inner-bar border" style="width: ${playerCountGaugePercent}%;"></div></div>
			<span><button type="button" class="btn-full-width btn-control-xs rbx-public-game-server-join game-server-join-btn btn-primary-md btn-min-width" data-gameid="${sanitizeServerId(gameId)}" data-placeid="${placeId}">Join</button></span>
			<div class="server-id-text text-info xsmall" title="${serverIdLineText}">${serverIdLineHtml}</div>
			</div></div>${infoChipHtml}</li>`
		} else {
			serversHTML += `<li class="stack-row rbx-public-game-server-item ropro-checked" data-gameid="${gameId}" data-placeid="${placeId}"><div class="section-header">
						<div class="link-menu rbx-public-game-server-menu"></div></div>
						<div class="section-left rbx-public-game-server-details">
								<div class="text-info rbx-game-status rbx-public-game-server-status">${playerCount}</div>
								<div class="rbx-public-game-server-alert hidden"><span class="icon-remove"></span></div>
								<a class="btn-full-width btn-control-xs rbx-public-game-server-join" href="#" data-gameid="${sanitizeServerId(gameId)}" data-placeid="${placeId}">Join</a></div>
							<div class="section-right rbx-public-game-server-players">${playersHTML}</div></li>`
		}
	}
	if (playerTokens.length > 0) {
		getPlayerThumbnails(playerTokens)
	}
	pageIndex = maxRenderCount
	serverFilterVisibleCount = maxRenderCount
	var filterLoader = document.getElementById('maxPlayersLoadingBar')
	if (filterLoader != null) {
		filterLoader.style.display = "none"
	}
	showServerFilterStatus("")
	if (isCardList) {
		var roproGrid = _ensureRoProServerGrid()
		if (roproGrid != null) {
			// eslint-disable-next-line no-unsanitized/property -- serversHTML built entirely from trusted helpers (roproRenderInfoChip, roproFormatServerIdLine, sanitizeServerId, stripTags); no untrusted inputs reach this sink.
			roproGrid.innerHTML = serversHTML
		}
	} else {
		var staleGrid = document.getElementById('ropro-filtered-server-grid')
		if (staleGrid != null) staleGrid.remove()
		// eslint-disable-next-line no-unsanitized/method -- serversHTML built entirely from trusted helpers; this is the inline render path kept for the legacy stack-row layout.
		$('#rbx-public-game-server-item-container').html(serversHTML)
	}
	if (typeof window.roproWalkAndDecorateServerCards === "function") {
		window.roproWalkAndDecorateServerCards()
	}
	var hasMoreCustomServers = serverPage.length > maxRenderCount
	if (document.getElementsByClassName('rbx-public-running-games-footer').length > 0) {
		document.getElementsByClassName('rbx-public-running-games-footer')[0].style.display = "none"
	}
	if (document.getElementsByClassName('ropro-running-games-footer').length == 0) {
		div = document.createElement('div')
		div.innerHTML = `<div class="ropro-running-games-footer"><button type="button" id="loadMoreButton" class="btn-control-sm btn-full-width" style="display: block;">Load More</button></div>`;
		var footerNode = div.childNodes[0]
		if (document.getElementsByClassName('rbx-public-running-games-footer').length > 0) {
			document.getElementsByClassName('rbx-public-running-games-footer')[0].parentNode.appendChild(footerNode)
		} else if (document.getElementById('rbx-public-running-games') != null) {
			document.getElementById('rbx-public-running-games').appendChild(footerNode)
		}
	}
	if (document.getElementsByClassName('ropro-running-games-footer').length > 0) {
		document.getElementsByClassName('ropro-running-games-footer')[0].style.display = hasMoreCustomServers ? "block" : "none"
	}
	$('#loadMoreButton').off('click').on('click', function() {
		if (!hasActiveServerFilters()) {
			return
		}
		applyActiveServerFilters(gameID, {
			visibleCount: serverFilterVisibleCount + getServerFilterPageSize()
		}).catch(catchAndLog('ERR-PG-5031', 'loadMoreApplyFilters'))
	})
	loadMoreInitialized = hasMoreCustomServers
	$('.rbx-refresh').off('click.roproServerFilters').on('click.roproServerFilters', function() {
		if (!isPublicRunningGamesRefreshButton(this)) {
			return
		}
		if (document.getElementsByClassName('ropro-running-games-footer').length > 0) {
			document.getElementsByClassName('ropro-running-games-footer')[0].style.display = "none"
		}
		if (hasActiveServerFilters()) {
			setTimeout(function() {
				applyActiveServerFilters(gameID, {
					refreshSample: true,
					visibleCount: Math.max(getServerFilterPageSize(), serverFilterVisibleCount)
				}).catch(catchAndLog('ERR-PG-5032', 'refreshApplyFilters'))
			}, SERVER_FILTER_LOAD_MORE_DELAY_MS)
		}
	})
}

function renderRandomServerLabel() {
	var base = "Random Server"
	var tooltip = document.querySelector('.random-server-button .random-server-tooltip')
	if (tooltip == null) {
		return
	}
	var gate = cachedVisibility.server_premium_filters_visibility
	var toggle = activeServerFilterState.premiumServerFiltersEnabled
	if (
		currentPreferredDatacenter != null &&
		typeof currentPreferredDatacenter.location === "string" &&
		currentPreferredDatacenter.location.length > 0 &&
		gate === "unlocked" &&
		toggle
	) {
		tooltip.textContent = base + " \u00b7 " + currentPreferredDatacenter.location
		return
	}
	tooltip.textContent = base
}

function renderRegionChip(state) {
	var effectiveState = state != null && typeof state === "object"
		? state
		: {
			preferredDatacenter: (typeof currentPreferredDatacenter !== "undefined" ? currentPreferredDatacenter : null),
			transientFilter: (typeof currentTransientFilter !== "undefined" ? currentTransientFilter : null),
			regionHit: (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope != null) ? currentRegionEnvelope.regionHit : null,
			fallbackEntity: (typeof currentRegionEnvelope !== "undefined" && currentRegionEnvelope != null) ? currentRegionEnvelope.fallbackEntity : null,
			preferredSuppressed: (typeof preferredSuppressedForSession !== "undefined" ? preferredSuppressedForSession === true : false),
			gridActive: (typeof roproFilteredGridActive !== "undefined" ? roproFilteredGridActive === true : false),
			verificationRequired: document.getElementById('roproServerFilterVerificationPrompt') != null
		}

	var effectivePreferred = effectiveState.preferredSuppressed === true ? null : effectiveState.preferredDatacenter

	var preferredName = (
		effectivePreferred != null &&
		typeof effectivePreferred.location === "string" &&
		effectivePreferred.location.length > 0
	) ? effectivePreferred.location : null

	var transientName = (
		effectiveState.transientFilter != null &&
		typeof effectiveState.transientFilter.location === "string" &&
		effectiveState.transientFilter.location.length > 0
	) ? effectiveState.transientFilter.location : null

	var pickedName = transientName != null ? transientName : preferredName
	var fallbackName = (
		effectiveState.regionHit === "fallback_match" &&
		effectiveState.fallbackEntity != null &&
		typeof effectiveState.fallbackEntity.location === "string" &&
		effectiveState.fallbackEntity.location.length > 0
	) ? effectiveState.fallbackEntity.location : null

	var labelText
	var modifier = null
	if (transientName == null && effectivePreferred == null) {
		labelText = "Location: None Selected"
	} else if (effectiveState.verificationRequired === true) {
		labelText = "Location: " + (pickedName != null ? pickedName : "Unknown")
	} else if (effectiveState.gridActive !== true) {
		labelText = "Location: " + (pickedName != null ? pickedName : "Unknown") + " (No match)"
		modifier = "ropro-region-chip-nomatch"
	} else if (fallbackName != null) {
		labelText = "Location: " + fallbackName + " (Fallback)"
		modifier = "ropro-region-chip-fallback"
	} else if (effectiveState.regionHit === "no_match") {
		labelText = "Location: " + (pickedName != null ? pickedName : "Unknown") + " (No match)"
		modifier = "ropro-region-chip-nomatch"
	} else if (transientName != null) {
		labelText = "Location: " + transientName + " (Filtering)"
	} else {
		labelText = "Location: " + (preferredName != null ? preferredName : "Unknown") + " (Preferred)"
	}

	var chipIds = ["regionSelectorButton", "regionSelectorButtonMini"]
	for (var i = 0; i < chipIds.length; i++) {
		var chipEl = document.getElementById(chipIds[i])
		if (chipEl == null) {
			continue
		}
		var labelEl = chipEl.querySelector(".region-selector-label")
		if (labelEl != null) {
			labelEl.textContent = labelText
		}
		chipEl.classList.remove("ropro-region-chip-fallback", "ropro-region-chip-nomatch")
		if (modifier != null) {
			chipEl.classList.add(modifier)
		}
	}
	var hasAnyRegionFilter = transientName != null || effectivePreferred != null
	var clearButtonIds = ["ropro-clear-region-button", "ropro-clear-region-button-mini"]
	for (var c = 0; c < clearButtonIds.length; c++) {
		var clearBtn = document.getElementById(clearButtonIds[c])
		if (clearBtn != null) {
			clearBtn.style.display = hasAnyRegionFilter ? "inline-flex" : "none"
		}
	}
	if (typeof syncServerFilterOptionStateUi === "function") {
		syncServerFilterOptionStateUi()
	}
}

function roproFormatServerIdLine(shortServerId, locationName) {
	var idPart = "ID: " + stripTags(shortServerId)
	if (
		locationName != null &&
		typeof locationName === "string" &&
		locationName.trim() !== ""
	) {
		var logoSrc = chrome.runtime.getURL("/images/ropro_icon_small.png")
		var locationEsc = stripTags(locationName)
		return idPart + ` · <span class="ropro-region-brand-group"><img class="ropro-card-region-logo" src="${logoSrc}" alt=""> Location: ${locationEsc}</span>`
	}
	return idPart
}

function shouldShowServerCardInfo() {
	return cachedVisibility != null
		&& cachedVisibility.server_card_info_visibility === "unlocked"
		&& activeServerFilterState != null
		&& activeServerFilterState.premiumServerCardInfoEnabled === true
}

function roproFormatServerAge(firstSeenTs) {
	if (firstSeenTs == null || typeof firstSeenTs !== "number" || !isFinite(firstSeenTs)) {
		return "Unknown"
	}
	var nowSec = Math.floor(Date.now() / 1000)
	var ageSec = Math.max(0, nowSec - firstSeenTs)
	if (ageSec < 60) return "< 1m"
	if (ageSec < 3600) return Math.floor(ageSec / 60) + "m"
	if (ageSec < 86400) {
		var h = Math.floor(ageSec / 3600)
		var m = Math.floor((ageSec - h * 3600) / 60)
		return m === 0 ? h + "h" : h + "h " + m + "m"
	}
	var d = Math.floor(ageSec / 86400)
	var rh = Math.floor((ageSec - d * 86400) / 3600)
	return rh === 0 ? d + "d" : d + "d " + rh + "h"
}

function roproRenderInfoChip(server) {
	var version = (server && typeof server.place_version === "number" && isFinite(server.place_version))
		? String(server.place_version)
		: "Unknown"
	var age = roproFormatServerAge(server && server.first_seen)
	var locationLabel = (server && typeof server.location === "string" && server.location.trim() !== "")
		? stripTags(server.location)
		: "Unknown"
	var voice
	if (server && server.is_voice_chat_enabled === 1) voice = "Enabled"
	else if (server && server.is_voice_chat_enabled === 0) voice = "Disabled"
	else voice = "Unknown"
	var logoSrc = chrome.runtime.getURL("/images/ropro_icon_small.png")
	return `<div class="ropro-card-info-chip">
		<button type="button" class="ropro-card-info-chip-icon" aria-label="RoPro Server Info" tabindex="0">i</button>
		<div class="ropro-card-info-tooltip" role="tooltip">
			<div class="ropro-card-info-tooltip-header">
				<img class="ropro-card-info-tooltip-logo" src="${logoSrc}" alt="">
				<span>RoPro Server Info</span>
			</div>
			<dl class="ropro-card-info-tooltip-rows">
				<div><dt>Version</dt><dd>${version}</dd></div>
				<div><dt>Age</dt><dd>${age}</dd></div>
				<div><dt>Location</dt><dd>${locationLabel}</dd></div>
				<div><dt>Voice</dt><dd>${voice}</dd></div>
			</dl>
		</div>
	</div>`
}

function roproDecorateServerCardChip(cardEl) {
	if (cardEl == null) return
	var existingChip = cardEl.querySelector('.ropro-card-info-chip')
	if (!shouldShowServerCardInfo()) {
		if (existingChip != null) existingChip.remove()
		return
	}
	if (existingChip != null) return
	var serverid = cardEl.getAttribute('data-gameid')
	var server = null
	if (Array.isArray(customServerList) && typeof serverid === "string" && serverid.length > 0) {
		for (var i = 0; i < customServerList.length; i++) {
			if (customServerList[i] != null && customServerList[i].id === serverid) {
				server = customServerList[i]
				break
			}
		}
	}
	var chipHtml = roproRenderInfoChip(server)
	var wrapper = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- HTML built by trusted helper roproRenderInfoChip; all dynamic values stripTags-sanitized inside that helper, no untrusted inputs
	wrapper.innerHTML = chipHtml
	var chipEl = wrapper.firstElementChild
	if (chipEl != null) {
		cardEl.appendChild(chipEl)
	}
}

function roproDecorateServerCardRegionLine(cardEl) {
	if (cardEl == null) return
	if (!shouldShowServerCardInfo()) {
		var existingLine = cardEl.querySelector('.ropro-card-region-line')
		if (existingLine != null) existingLine.remove()
		return
	}
	if (cardEl.querySelector('.ropro-card-region-logo') != null) return
	var serverIdText = cardEl.querySelector('.server-id-text')
	if (serverIdText == null || serverIdText.parentNode == null) return
	var serverid = cardEl.getAttribute('data-gameid')
	var locationLabel = "Unknown"
	if (Array.isArray(customServerList) && typeof serverid === "string" && serverid.length > 0) {
		for (var i = 0; i < customServerList.length; i++) {
			if (customServerList[i] != null && customServerList[i].id === serverid) {
				var city = customServerList[i].location
				if (typeof city === "string" && city.trim() !== "") {
					locationLabel = stripTags(city)
				}
				break
			}
		}
	}
	var logoSrc = chrome.runtime.getURL("/images/ropro_icon_small.png")
	var isAngularBound = false
	for (var a = 0; a < serverIdText.attributes.length; a++) {
		if (serverIdText.attributes[a].name.indexOf('ng-') === 0) {
			isAngularBound = true
			break
		}
	}
	var brandMarkHTML = `<span class="ropro-region-brand-group"><img class="ropro-card-region-logo" src="${logoSrc}" alt=""> Location: ${locationLabel}</span>`
	if (isAngularBound) {
		var line = document.createElement('div')
		line.className = 'ropro-card-region-line'
		// eslint-disable-next-line no-unsanitized/property -- location is stripTags-sanitized; logoSrc is extension-controlled chrome.runtime.getURL; markup mirrors the inline brand mark roproFormatServerIdLine emits.
		line.innerHTML = brandMarkHTML
		serverIdText.parentNode.insertBefore(line, serverIdText.nextSibling)
	} else {
		var inlineWrap = document.createElement('span')
		inlineWrap.className = 'ropro-card-region-line'
		// eslint-disable-next-line no-unsanitized/property -- location is stripTags-sanitized; logoSrc is extension-controlled chrome.runtime.getURL.
		inlineWrap.innerHTML = brandMarkHTML
		serverIdText.appendChild(inlineWrap)
	}
}

function addRandomServerButton() {
	var randomServerButtonInterval = setInterval(function() {
		var container = document.getElementById('game-details-play-button-container')
		if (container == null) {
			return
		}
		var playButton = getPrimaryGamePlayButton(container)
		if (playButton == null) {
			return
		}
		clearInterval(randomServerButtonInterval)
		if (container.getElementsByClassName('error-message').length == 0 && container.getElementsByClassName('icon-robux-white').length == 0) {
			var randomServerButton = container.getElementsByClassName('random-server-button')[0]
			if (typeof randomServerButton == 'undefined') {
				div = document.createElement('div')
				// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
				div.innerHTML = randomServerHTML;
				randomServerButton = div.childNodes[0]
			}
			placeRandomServerButton(container, randomServerButton, playButton)
			renderRandomServerLabel()
				if (randomServerButton.getAttribute('data-ropro-random-server-bound') != "true") {
					randomServerButton.setAttribute('data-ropro-random-server-bound', "true")
					randomServerButton.addEventListener('click', async function() {
						var outer = document.getElementById('rbx-body')
						if (outer == null) {
							return
						}
						var randomServerModal = buildRoProServerModal(outer, "randomGameModalContainer")
						var modal = randomServerModal.modal
						randomServerModal.container.getElementsByClassName('close')[0].addEventListener('click', function() {
							closeRandomServerModal()
						})
						var rawResponse = await fetchRandomServer(globalGameId);
						var server = normalizeRandomServerPayload(rawResponse)
						var statusTextNode = modal.getElementsByClassName('random-server-status-text')[0]
						if (statusTextNode == null) {
							console.warn("RoPro: random-server modal has no status node; closing")
							closeRandomServerModal()
							return
						}
						var loadingNode = modal.getElementsByClassName('loading')[0]
						if (loadingNode != null) {
							loadingNode.style.display = "none"
						}
						if (isServerToolVerificationAnswer(rawResponse)) {
							mountServerVerificationPrompt(modal, "Verify your RoPro user to use Random Server.", "random_server")
							return
						}
						if (rawResponse != null && typeof rawResponse === "object" && rawResponse.error === "ERR-RGN-5003") {
							currentPreferredDatacenter = null
							activeServerFilterState.preferredLocation = null
							renderRegionChip()
							renderRandomServerLabel()
							statusTextNode.textContent = "Your preferred location is no longer recognized. Please pick again."
							setTimeout(closeRandomServerModal, 2000)
							return
						}
						if (server == null) {
							statusTextNode.textContent = "No open servers were found. Please try again."
							setTimeout(closeRandomServerModal, 1200)
							return
						}
						var regionHit = (rawResponse != null && typeof rawResponse === "object") ? rawResponse.regionHit : null
						var servedLocation = (rawResponse != null && typeof rawResponse === "object"
							&& typeof rawResponse.servedLocation === "string" && rawResponse.servedLocation.length > 0)
							? rawResponse.servedLocation
							: null
						var preferenceApplied = (rawResponse != null && typeof rawResponse === "object"
							&& rawResponse.preferenceApplied === true)
						var isLocationFallback = preferenceApplied
							&& (regionHit === "distance_fallback" || regionHit === "cursor_page_fallback")
						function startRandomServerJoin() {
							joinRobloxGameServer(globalGameId, server.id, true)
						}
						if (isLocationFallback) {
							statusTextNode.textContent = servedLocation != null
								? "No live servers in your preferred location for this experience. The closest one with servers is " + servedLocation + "."
								: "No live servers in your preferred location for this experience."
							if (loadingNode != null) {
								loadingNode.style.display = "none"
							}
							showRandomServerFallbackChoice(modal, servedLocation, startRandomServerJoin)
							return
						}
						statusTextNode.textContent = "Joining a random server..."
						closeRandomServerModal()
						startRandomServerJoin()
					})
				}
			if (window.location.hash == "#ropro-random-server") {
				async function doClick() {
					clicked = await getLocalStorage('quickSearchLinkClicked')
					if (typeof clicked != 'undefined' && clicked != null && clicked > Date.now() - 15000) {
						randomServerButton.click()
					}
				}
				doClick()
			}
		}
	}, 50)
}

function getPrimaryGamePlayButton(playButtonContainer) {
	if (playButtonContainer == null || typeof playButtonContainer.querySelector != "function") {
		return null
	}
	var playButton = playButtonContainer.querySelector('button[data-testid="play-button"]')
	if (playButton != null) {
		return playButton
	}
	var playButtons = playButtonContainer.getElementsByClassName('btn-common-play-game-lg')
	for (var i = 0; i < playButtons.length; i++) {
		if (!playButtons[i].classList.contains('random-server-button')) {
			return playButtons[i]
		}
	}
	return null
}

function placeRandomServerButton(playButtonContainer, randomServerButton, playButton) {
	if (playButtonContainer == null || randomServerButton == null) {
		return
	}
	var anchorNode = playButton
	while (anchorNode != null && anchorNode.parentNode != playButtonContainer) {
		anchorNode = anchorNode.parentNode
	}
	playButtonContainer.setAttribute('data-ropro-random-server-layout', 'true')
	if (anchorNode != null && anchorNode.parentNode == playButtonContainer) {
		playButtonContainer.insertBefore(randomServerButton, anchorNode.nextSibling)
		return
	}
	playButtonContainer.appendChild(randomServerButton)
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function closeServerFiltersDropdownBoxes(clearActiveState) {
	var dropdownIds = ['serverFiltersDropdownBox', 'serverFiltersDropdownBoxMini']
	for (var i = 0; i < dropdownIds.length; i++) {
		var dropdownBox = document.getElementById(dropdownIds[i])
		if (dropdownBox != null) {
			dropdownBox.style.display = "none"
			setServerFiltersToggleExpandedState(dropdownIds[i], false)
		}
	}
	var playerCountButtons = ['maxPlayersButton', 'maxPlayersButtonMini', 'minPlayersButton', 'minPlayersButtonMini']
	for (var buttonIndex = 0; buttonIndex < playerCountButtons.length; buttonIndex++) {
		var playerCountButton = document.getElementById(playerCountButtons[buttonIndex])
		if (playerCountButton != null) {
			playerCountButton.classList.remove('selector-open')
		}
	}
	if (clearActiveState) {
		syncServerFilterOptionStateUi()
	}
}

function setServerFiltersToggleExpandedState(dropdownId, isExpanded) {
	var triggerMap = {
		serverFiltersDropdownBox: 'serverFiltersDropdown',
		serverFiltersDropdownBoxMini: 'serverFiltersDropdownMini'
	}
	var triggerId = triggerMap[dropdownId]
	if (typeof triggerId === "undefined") {
		return
	}
	var trigger = document.getElementById(triggerId)
	if (trigger != null) {
		trigger.setAttribute('aria-expanded', isExpanded ? "true" : "false")
	}
}

function toggleServerFiltersDropdown(dropdownId) {
	var dropdownBox = document.getElementById(dropdownId)
	if (dropdownBox == null) {
		return
	}
	if (dropdownBox.style.display == "block") {
		closeServerFiltersDropdownBoxes(true)
		return
	}
	closeServerFiltersDropdownBoxes(false)
	if (dropdownId === 'serverFiltersDropdownBox') {
		layoutServerFiltersHeaderControl()
	}
	dropdownBox.style.display = "block"
	setServerFiltersToggleExpandedState(dropdownId, true)
}

function isServerFiltersClickWithinNode(e, node) {
	if (node == null || e == null) {
		return false
	}
	if (typeof e.composedPath === "function") {
		var path = e.composedPath()
		for (var i = 0; i < path.length; i++) {
			if (path[i] === node) {
				return true
			}
		}
	}
	return node.contains(e.target)
}

function isServerFiltersInteractionEvent(e) {
	var interactiveIds = [
		'roproServerFiltersButton',
		'roproServerFiltersMiniButton',
		'serverFiltersDropdown',
		'serverFiltersDropdownMini',
		'serverFiltersDropdownBox',
		'serverFiltersDropdownBoxMini'
	]
	for (var i = 0; i < interactiveIds.length; i++) {
		var interactiveNode = document.getElementById(interactiveIds[i])
		if (isServerFiltersClickWithinNode(e, interactiveNode)) {
			return true
		}
	}
	return false
}

function bindServerFiltersDismissListeners() {
	if (serverFiltersDismissListenersBound) {
		return
	}
	document.addEventListener('click', function(e) {
		if (isServerFiltersInteractionEvent(e)) {
			return
		}
		closeServerFiltersDropdownBoxes(true)
	}, true)
	document.addEventListener('keydown', function(e) {
		if (e.key === "Escape") {
			closeServerFiltersDropdownBoxes(true)
		}
	})
	serverFiltersDismissListenersBound = true
}

function bindServerFiltersCloseButton(buttonId) {
	var closeButton = document.getElementById(buttonId)
	if (closeButton == null || closeButton.getAttribute('data-ropro-bound') === "1") {
		return
	}
	closeButton.setAttribute('data-ropro-bound', "1")
	closeButton.addEventListener('click', function(e) {
		e.preventDefault()
		e.stopPropagation()
		closeServerFiltersDropdownBoxes(true)
	})
}

function bindServerFiltersDropdownToggle(triggerId, dropdownId) {
	var trigger = document.getElementById(triggerId)
	if (trigger == null || trigger.getAttribute('data-ropro-bound') === "1") {
		return
	}
	trigger.setAttribute('data-ropro-bound', "1")
	function toggleFromTrigger(e) {
		e.preventDefault()
		e.stopPropagation()
		toggleServerFiltersDropdown(dropdownId)
	}
	trigger.addEventListener('click', toggleFromTrigger)
	trigger.addEventListener('keydown', function(e) {
		if (e.key === "Enter" || e.key === " ") {
			toggleFromTrigger(e)
		}
	})
}

function ensureServerTabFiltersBranding() {
	var serverTab = document.getElementById('tab-game-instances')
	if (serverTab == null) {
		return null
	}
	var serverTabHeading = serverTab.getElementsByClassName('rbx-tab-heading')[0]
	if (serverTabHeading == null) {
		return null
	}
	serverTabHeading.classList.remove('ropro-server-tab-heading')
	var staleMiniButton = document.getElementById('roproServerFiltersMiniButton')
	if (staleMiniButton != null) {
		staleMiniButton.remove()
	}
	var existingTabLogos = serverTabHeading.getElementsByClassName('ropro-server-tab-logo')
	for (var logoIndex = existingTabLogos.length - 1; logoIndex >= 0; logoIndex--) {
		existingTabLogos[logoIndex].remove()
	}
	return serverTabHeading
}

function getPublicRunningGamesHeader() {
	var primaryHeader = document.querySelector('#rbx-public-running-games .container-header, #rbx-public-running-games .server-list-container-header')
	if (primaryHeader != null) {
		return primaryHeader
	}
	var headerCandidates = document.querySelectorAll('.server-list-container-header, .container-header')
	for (var i = 0; i < headerCandidates.length; i++) {
		var header = headerCandidates[i]
		var refreshButton = header.querySelector('.rbx-refresh.refresh-link-icon')
		if (refreshButton == null) {
			continue
		}
		var headerTitle = header.querySelector('.server-list-header, h2, h3')
		var headerText = typeof headerTitle?.textContent === "string" ? headerTitle.textContent.trim().toLowerCase() : ""
		if (headerText === "other servers" || headerText === "servers") {
			return header
		}
	}
	return null
}

function getPublicRunningGamesOptionsRow() {
	var optionsRow = document.querySelector('#rbx-public-running-games .server-list-options')
	if (optionsRow != null) {
		return optionsRow
	}
	var header = getPublicRunningGamesHeader()
	if (header == null) {
		return null
	}
	return header.querySelector('.server-list-options')
}

function appendToPublicRunningGamesHeader(node) {
	var header = getPublicRunningGamesHeader()
	if (header == null || node == null) {
		return false
	}
	header.appendChild(node)
	return true
}

function scrollPublicRunningGamesHeaderIntoView() {
	var header = getPublicRunningGamesHeader()
	if (header != null) {
		header.scrollIntoView()
	}
}

function getPublicRunningGamesRefreshButton() {
	var header = getPublicRunningGamesHeader()
	if (header != null) {
		var headerRefreshButton = header.querySelector('.rbx-refresh.refresh-link-icon')
		if (headerRefreshButton != null) {
			return headerRefreshButton
		}
	}
	return document.querySelector('#rbx-public-running-games .rbx-refresh.refresh-link-icon')
}

function isPublicRunningGamesRefreshButton(refreshButton) {
	if (refreshButton == null) {
		return false
	}
	return refreshButton === getPublicRunningGamesRefreshButton()
}

function bindServerLoadMoreScrollGuard() {
	$(document).off('click.roproServerLoadMoreScrollGuard').on('click.roproServerLoadMoreScrollGuard', '#loadMoreButton, .rbx-public-running-games-load-more', function(event) {
		var isRoProLoadMoreButton = this.id === 'loadMoreButton'
		var isWithinPublicRunningGames = $(this).closest('#rbx-public-running-games').length > 0
		if (!isRoProLoadMoreButton && !isWithinPublicRunningGames) {
			return
		}
		if (this.tagName === 'A') {
			var href = this.getAttribute('href')
			if (href == null || href === '' || href.charAt(0) === '#') {
				event.preventDefault()
			}
		}
		var scrollBeforeClick = window.scrollY || window.pageYOffset || 0
		if (!Number.isFinite(scrollBeforeClick) || scrollBeforeClick <= 0) {
			return
		}
		var restoreAttempts = 0
		var restoreScrollIfNeeded = function() {
			restoreAttempts += 1
			var currentScrollY = window.scrollY || window.pageYOffset || 0
			if (currentScrollY + 120 < scrollBeforeClick) {
				window.scrollTo(0, scrollBeforeClick)
			}
			if (restoreAttempts < 8) {
				setTimeout(restoreScrollIfNeeded, 80)
			}
		}
		setTimeout(restoreScrollIfNeeded, 0)
	})
}

function _ensureRoProServerGrid() {
	var existing = document.getElementById('ropro-filtered-server-grid')
	if (existing != null) {
		return existing
	}
	var nativeContainer = document.getElementById('rbx-public-game-server-item-container')
	if (nativeContainer == null || nativeContainer.parentNode == null) {
		return null
	}
	var grid = document.createElement('ul')
	grid.id = 'ropro-filtered-server-grid'
	grid.className = 'card-list ropro-filtered-server-grid'
	nativeContainer.parentNode.insertBefore(grid, nativeContainer.nextSibling)
	if (typeof syncRobloxSortSelectGate === "function") {
		syncRobloxSortSelectGate()
	}
	return grid
}

function setRoProFilteredServerGridActive(isActive) {
	var nextActive = (isActive === true)
	var changed = roproFilteredGridActive !== nextActive
	roproFilteredGridActive = nextActive
	var runningGames = document.getElementById('rbx-public-running-games')
	if (runningGames != null) {
		if (nextActive) {
			runningGames.classList.add('ropro-server-filter-active')
		} else {
			runningGames.classList.remove('ropro-server-filter-active')
		}
	}
	if (changed && typeof renderRegionChip === "function") {
		renderRegionChip()
	}
}

function resetRoProCustomServerListView() {
	setRoProFilteredServerGridActive(false)
	serverFilterVisibleCount = 0
	var roproGrid = document.getElementById('ropro-filtered-server-grid')
	if (roproGrid != null) {
		roproGrid.remove()
	}
	if (document.getElementsByClassName('rbx-public-running-games-footer').length > 0) {
		document.getElementsByClassName('rbx-public-running-games-footer')[0].style.display = "none"
	}
	if (document.getElementsByClassName('ropro-running-games-footer').length > 0) {
		loadMoreInitialized = false
		document.getElementsByClassName('ropro-running-games-footer')[0].remove()
	}
}

function restoreRobloxServerListAfterFilterClear() {
	customServerList = null
	serverFilterVisibleCount = 0
	setRoProFilteredServerGridActive(false)
	showServerFilterStatus("")
	var roproGrid = document.getElementById('ropro-filtered-server-grid')
	if (roproGrid != null) {
		roproGrid.remove()
	}
	if (document.getElementsByClassName('ropro-running-games-footer').length > 0) {
		loadMoreInitialized = false
		document.getElementsByClassName('ropro-running-games-footer')[0].remove()
	}
	if (document.getElementsByClassName('rbx-public-running-games-footer').length > 0) {
		document.getElementsByClassName('rbx-public-running-games-footer')[0].style.display = "block"
	}
	if (typeof syncRobloxSortSelectGate === "function") {
		syncRobloxSortSelectGate()
	}
}

function showServerFilterStatus(message) {
	clearServerFilterVerificationPrompt()
	var header = getPublicRunningGamesHeader()
	if (header == null) {
		return
	}
	var statusNode = document.getElementById('roproServerFilterStatus')
	if (statusNode == null) {
		statusNode = document.createElement('span')
		statusNode.id = 'roproServerFilterStatus'
		statusNode.className = "ropro-server-filter-status"
		statusNode.style.cssText = "display:none;margin-left:8px;font-size:12px;white-space:normal;max-width:320px;"
		header.appendChild(statusNode)
	}
	if (typeof message === "string" && message.length > 0) {
		statusNode.textContent = message
		statusNode.style.display = "inline-block"
	} else {
		statusNode.textContent = ""
		statusNode.style.display = "none"
	}
}

function showServerFilterVerificationPrompt() {
	if (document.getElementById('roproServerFilterVerificationPrompt') != null) {
		return
	}
	var promptHost = document.createElement('span')
	promptHost.id = 'roproServerFilterVerificationPrompt'
	promptHost.className = 'ropro-server-filter-verification'
	if (!appendToPublicRunningGamesHeader(promptHost)) {
		return
	}
	roproApiAdapter.showVerificationPrompt(promptHost, {
		message: "Verify your RoPro user to filter servers. Showing all servers.",
		surface: "server_filters"
	})
}

function clearServerFilterVerificationPrompt() {
	var promptHost = document.getElementById('roproServerFilterVerificationPrompt')
	if (promptHost != null) {
		promptHost.remove()
		if (typeof renderRegionChip === "function") {
			renderRegionChip()
		}
	}
}

function roproServedFilterCity() {
	if (typeof currentRegionEnvelope === "undefined" || currentRegionEnvelope == null) {
		return null
	}
	var entity = currentRegionEnvelope.currentlyServingEntity != null
		? currentRegionEnvelope.currentlyServingEntity
		: currentRegionEnvelope.fallbackEntity
	if (entity == null) {
		return null
	}
	if (typeof entity.location === "string" && entity.location.length > 0) {
		return entity.location
	}
	if (typeof entity.id === "string" && entity.id.length > 0) {
		return entity.id
	}
	return null
}

function buildNoMatchingServerFilterStatus(filterName) {
	var state = (typeof activeServerFilterState !== "undefined") ? activeServerFilterState : null
	var city = roproServedFilterCity()
	if (city == null && state != null
		&& typeof state.preferredLocation === "string" && state.preferredLocation.length > 0) {
		city = state.preferredLocation
	}
	var otherFilterActive = state != null
		&& (state.minPlayers != null
			|| state.maxPlayers != null
			|| state.oldestServers === true
			|| state.newestServers === true)
	if (city != null && !otherFilterActive) {
		return "RoPro found no servers in " + city + ". Showing all servers."
	}
	var normalizedFilterName = typeof filterName === "string" ? filterName.trim() : ""
	if (normalizedFilterName.length === 0) {
		normalizedFilterName = "Selected filters"
	}
	return normalizedFilterName + " found no servers. Showing all servers."
}

function applyServerFilterResults(placeId, serverList, reverse, filterName, options = {}) {
	if (!Array.isArray(serverList) || serverList.length === 0) {
		var sampledServerCount = parseInt(options.sampledServerCount, 10)
		var hasSampledServerData = Number.isFinite(sampledServerCount) && sampledServerCount > 0
		var responseOk = options.responseOk !== false
		var isEmptyResult = hasSampledServerData || responseOk
		restoreRobloxServerListAfterFilterClear()
		if (options.verificationRequired === true) {
			showServerFilterVerificationPrompt()
		} else if (isEmptyResult) {
			showServerFilterStatus(buildNoMatchingServerFilterStatus(filterName))
		} else {
			var resolvedFilterName = filterName || "This filter"
			var couldNotLoadMessage = resolvedFilterName + " could not load server data right now."
			showServerFilterStatus(couldNotLoadMessage)
		}
		if (typeof renderRegionChip === "function") {
			renderRegionChip()
		}
		return false
	}
	showServerFilterStatus("")
	resetRoProCustomServerListView()
	customServerList = serverList
	var normalizedVisibleCount = parseInt(options.visibleCount, 10)
	var pageSize = getServerFilterPageSize()
	if (!Number.isFinite(normalizedVisibleCount) || normalizedVisibleCount <= 0) {
		normalizedVisibleCount = pageSize
	}
	normalizedVisibleCount = Math.max(pageSize, normalizedVisibleCount)
	loadServerPage(placeId, normalizedVisibleCount, reverse === true)
	return true
}

function layoutServerFiltersHeaderControl() {
	var headerControl = document.getElementById('roproServerFiltersButton')
	if (headerControl == null) {
		return
	}
	var header = headerControl.parentElement
	if (header == null) {
		return
	}
	var dropdownTrigger = document.getElementById('serverFiltersDropdown')
	var dropdownBox = document.getElementById('serverFiltersDropdownBox')
	headerControl.classList.remove('ropro-server-filters-header-tight')
	var headerTitle = header.querySelector('.server-list-header, h2, h3')
	if (headerTitle != null) {
		var titleRect = headerTitle.getBoundingClientRect()
		var controlRect = headerControl.getBoundingClientRect()
		if (controlRect.left <= titleRect.right + 8) {
			headerControl.classList.add('ropro-server-filters-header-tight')
		}
	}
	headerControl.style.left = ""
	headerControl.style.right = ""
	headerControl.style.top = ""
	headerControl.style.transform = ""
	if (dropdownTrigger != null && dropdownBox != null) {
		dropdownBox.style.left = "0px"
		dropdownBox.style.right = "auto"
		dropdownBox.style.top = (dropdownTrigger.offsetHeight + 6) + "px"
	}
}

function bindServerFiltersHeaderLayout() {
	if (serverFiltersHeaderLayoutBound) {
		return
	}
	window.addEventListener('resize', layoutServerFiltersHeaderControl)
	serverFiltersHeaderLayoutBound = true
}
