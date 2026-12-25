
async function checkGamePage() {
	bindGameServerJoinDelegatedListener()
	if (window.location.href.includes("games/")) {
		gameSplit = window.location.href.split("games/")[1]
	} else {
		gameSplit = window.location.href.split("discover/")[1]
	}
			if (typeof gameSplit != 'undefined') {
				globalGameId = gameSplit.split("/")[0]
				if (isNormalInteger(globalGameId)) {
					bindServerLoadMoreScrollGuard()
					var normalizedGameId = parseInt(globalGameId, 10)
				var serverFiltersSettingPromise = fetchSetting("serverFilters")
				var serverInviteLinksSettingPromise = fetchSetting("serverInviteLinks")
				function _roproWalkAndDecorateServerCards() {
					if (!isGamePageTabActive(normalizedGameId)) {
						return
					}
					var publicCards = document.getElementsByClassName('rbx-public-game-server-item')
					for (var i = 0; i < publicCards.length; i++) {
						var card = publicCards[i]
						if (serverInviteLinksEnabled === true) {
							var joinbutton = card.getElementsByClassName('rbx-public-game-server-join')[0]
							if (typeof joinbutton != 'undefined' && card.getElementsByClassName('create-server-link').length == 0 && !card.classList.contains('ropro-server-invite-added')) {
								joinbutton.setAttribute('create-server-link-added', 'true')
								var serverid = card.getAttribute('data-gameid')
								if (serverid != null) {
									addServerInviteButton(card, serverid, globalGameId)
								}
							}
						}
						if (typeof roproDecorateServerCardChip === 'function') {
							roproDecorateServerCardChip(card)
						}
						if (typeof roproDecorateServerCardRegionLine === 'function') {
							roproDecorateServerCardRegionLine(card)
						}
					}
					if (serverInviteLinksEnabled === true) {
						var friendsCards = document.getElementsByClassName('rbx-friends-game-server-item')
						for (var j = 0; j < friendsCards.length; j++) {
							var fcard = friendsCards[j]
							var fjoinbutton = fcard.getElementsByClassName('rbx-friends-game-server-join')[0]
							if (typeof fjoinbutton != 'undefined' && fcard.getElementsByClassName('create-server-link').length == 0 && !fcard.classList.contains('ropro-server-invite-added')) {
								fjoinbutton.setAttribute('create-server-link-added', 'true')
								var fserverid = fcard.getAttribute('data-gameid')
								if (fserverid != null) {
									addServerInviteButton(fcard, fserverid, globalGameId)
								}
							}
						}
					}
				}
				window.roproWalkAndDecorateServerCards = _roproWalkAndDecorateServerCards
				function _bootstrapBrokerCall(message) {
					return new Promise(function(resolve) {
						chrome.runtime.sendMessage(message, function(value) { resolve(value) })
					})
				}
				function _bootstrapVisualGate(gateKey) {
					return new Promise(function(resolve) {
						roproApiAdapter.getVisualGate(gateKey, function(gateState) {
							if (gateState != null && typeof gateState === "object") {
								resolve(gateState)
								return
							}
							resolve({
								key: gateKey,
								allowed: false,
								reason: "subscription_unknown",
								currentTier: "unknown",
								requiredTier: null,
								upgradeTier: null
							})
						})
					})
				}
				var _visibilityPromise = _bootstrapVisualGate("server_premium_filters_visibility")
					.then(function(gateState) {
						gamePageVisualGates.server_premium_filters_visibility = gateState
						cachedVisibility.server_premium_filters_visibility = (gateState != null && gateState.allowed === true) ? "unlocked" : "locked"
						if (typeof renderRegionChip === "function") renderRegionChip()
						if (typeof renderRandomServerLabel === "function") renderRandomServerLabel()
					})
				var _cardInfoVisibilityPromise = _bootstrapVisualGate("server_card_info_visibility")
					.then(function(gateState) {
						gamePageVisualGates.server_card_info_visibility = gateState
						cachedVisibility.server_card_info_visibility = (gateState != null && gateState.allowed === true) ? "unlocked" : "locked"
					})
				var _disabledFeaturesPromise = _bootstrapBrokerCall({ greeting: "GetDisabledFeatures" })
					.then(function(disabled) {
						cachedDisabledFeatures = Array.isArray(disabled) ? disabled : []
						if (typeof renderRegionChip === "function") renderRegionChip()
					})
				var _preferredPromise = _bootstrapBrokerCall({ greeting: "GetPreferredDatacenter" })
					.then(function(preferred) {
						var hasPick = preferred != null && typeof preferred === "object" &&
							preferred.ok !== false &&
							typeof preferred.location === "string" && preferred.location.length > 0
						currentPreferredDatacenter = hasPick ? preferred : null
						activeServerFilterState.preferredLocation =
							(currentPreferredDatacenter != null)
								? currentPreferredDatacenter.location
								: null
						if (typeof renderRegionChip === "function") renderRegionChip()
						if (typeof renderRandomServerLabel === "function") renderRandomServerLabel()
						return hasPick
					})
				var premiumServerFiltersOnAtLoad = false
				var _settingsPromise = new Promise(function(resolve) {
					chrome.storage.sync.get("rpSettings", function(store) {
						var rp = (store && store.rpSettings) || {}
						premiumServerFiltersOnAtLoad = rp.premiumServerFilters === true
						activeServerFilterState.premiumServerFiltersEnabled = premiumServerFiltersOnAtLoad
						activeServerFilterState.premiumServerCardInfoEnabled = rp.premiumServerCardInfo === true
						if (typeof renderRegionChip === "function") renderRegionChip()
						if (typeof renderRandomServerLabel === "function") renderRandomServerLabel()
						resolve()
					})
				})
				var _serverFiltersEnabledPromise = serverFiltersSettingPromise.then(function(isEnabled) {
					activeServerFilterState.serverFiltersEnabled = isEnabled === true
				})
				function _waitForRobloxServerListCards(timeoutMs) {
					return new Promise(function(resolve) {
						var deadline = Date.now() + (timeoutMs || 8000)
						function check() {
							return document.querySelector(
								'#rbx-public-game-server-item-container > .rbx-public-game-server-item'
							) != null
						}
						if (check()) { resolve(true); return }
						var t = setInterval(function() {
							if (check() || Date.now() > deadline) {
								clearInterval(t)
								resolve(check())
							}
						}, 200)
					})
				}
				Promise.all([_visibilityPromise, _cardInfoVisibilityPromise, _preferredPromise, _settingsPromise, serverInviteLinksSettingPromise, _serverFiltersEnabledPromise])
					.then(function(results) {
						try {
							RoProBreadcrumb.log('feature', 'gateBootstrap', {
								premium: cachedVisibility.server_premium_filters_visibility || 'undefined',
								cardInfo: cachedVisibility.server_card_info_visibility || 'undefined'
							})
						} catch (e) {  }
						var hasPick = results[2] === true
						if (!(hasPick
							&& Number.isFinite(normalizedGameId) && normalizedGameId > 0
							&& typeof hasActiveServerFilters === "function"
							&& hasActiveServerFilters()
							&& typeof applyActiveServerFilters === "function")) {
							return
						}
						return _waitForRobloxServerListCards(8000).then(function() {
							return applyActiveServerFilters(normalizedGameId)
						})
					})
					.catch(catchAndLog('ERR-PG-5063', 'bootstrapPreferredApply'))
				chrome.storage.onChanged.addListener(function(changes, area) {
					if (area === "sync" && changes.preferredDatacenter) {
						if (typeof serverFilterApplyToken !== "undefined") {
							serverFilterApplyToken++
						}
						if (typeof preferredSuppressedForSession !== "undefined") {
							preferredSuppressedForSession = false
						}
						var newValue = changes.preferredDatacenter.newValue
						currentPreferredDatacenter = (newValue != null && typeof newValue === "object") ? newValue : null
						if (typeof currentTransientFilter !== "undefined") {
							currentTransientFilter = null
						}
						activeServerFilterState.preferredLocation =
							(currentPreferredDatacenter != null && typeof currentPreferredDatacenter.location === "string" && currentPreferredDatacenter.location.length > 0)
								? currentPreferredDatacenter.location
								: null
						if (typeof renderRegionChip === "function") renderRegionChip()
						if (typeof renderRandomServerLabel === "function") renderRandomServerLabel()
						reapplyServerFiltersOrRestoreNative(normalizedGameId)
							.catch(catchAndLog('ERR-PG-5057', 'crossTabRegionSyncApply'))
					}
					if (area === "sync" && changes.rpSettings) {
						var newRp = (changes.rpSettings.newValue) || {}
						var oldRp = (changes.rpSettings.oldValue) || {}
						activeServerFilterState.premiumServerFiltersEnabled = premiumServerFiltersOnAtLoad && newRp.premiumServerFilters === true
						activeServerFilterState.premiumServerCardInfoEnabled = newRp.premiumServerCardInfo === true
						if (typeof renderRegionChip === "function") renderRegionChip()
						if (typeof renderRandomServerLabel === "function") renderRandomServerLabel()
						var cardInfoChanged = (oldRp.premiumServerCardInfo === true) !== (newRp.premiumServerCardInfo === true)
						var premiumFiltersChanged = (oldRp.premiumServerFilters === true) !== (newRp.premiumServerFilters === true)
						if (cardInfoChanged || premiumFiltersChanged) {
							reapplyServerFiltersOrRestoreNative(normalizedGameId)
								.catch(catchAndLog('ERR-PG-5066', 'rpSettingsTransitionApply'))
						}
					}
				})
				function _onTabSwitchToServers() {
					if (location.hash.indexOf('game-instances') === -1) return
					if (typeof hasActiveServerFilters !== "function" || !hasActiveServerFilters()) return
					if (!Number.isFinite(normalizedGameId) || normalizedGameId <= 0) return
					if (typeof isGamePageTabActive === "function" && !isGamePageTabActive(normalizedGameId)) return
					try {
						RoProBreadcrumb.log('feature', 'tabSwitchReapply', {
							gameId: normalizedGameId,
							hash: location.hash,
							hasFilters: true,
							customLen: Array.isArray(customServerList) ? customServerList.length : 0
						})
					} catch (e) {  }
					_waitForRobloxServerListCards(8000).then(function(rendered) {
						if (rendered && hasActiveServerFilters()) {
							reapplyServerFiltersOrRestoreNative(normalizedGameId)
								.catch(catchAndLog('ERR-PG-5068', 'tabSwitchReapply'))
						}
					})
				}
				window.addEventListener('hashchange', _onTabSwitchToServers)
				window.addEventListener('popstate', _onTabSwitchToServers)
			serverInviteLinksSettingPromise.then(function(isEnabled) {
				serverInviteLinksEnabled = isEnabled === true
				if (serverInviteLinksEnabled === true && typeof _roproWalkAndDecorateServerCards === 'function') {
					_roproWalkAndDecorateServerCards()
				}
			}).catch(catchAndLog('ERR-PG-5051', 'initServerInviteLinksSetting'))
			serverFiltersSettingPromise.then(function(serverFiltersEnabled) {
				if (serverFiltersEnabled && Number.isFinite(normalizedGameId) && normalizedGameId > 0) {
					startServerFilterCacheRefreshLoop(normalizedGameId)
				}
			}).catch(catchAndLog('ERR-PG-5052', 'initServerFiltersSetting'))
			if (await fetchSetting("randomServer")) {
				addRandomServerButton()
				RoProBreadcrumb.log('feature', 'injected', { feature: 'randomServer', page: location.pathname });
			}
				placeInfo = await fetchPlaceInfo(parseInt(globalGameId))
				myUniverseId = parseInt(placeInfo[0]['universeId'])
				gameInfo = await fetchGameInfo(myUniverseId)
			var primaryGameData = null
			if (gameInfo != null && typeof gameInfo === "object" && Array.isArray(gameInfo.data) && gameInfo.data.length > 0) {
				primaryGameData = gameInfo.data[0]
			}
			scheduleGameCacheRefreshFromClient(normalizedGameId, myUniverseId, primaryGameData).catch(catchAndLog('ERR-PG-5053', 'initScheduleGameCacheRefresh'))
				var mostRecentServerSetting = await fetchSetting("mostRecentServer")
				var serverFiltersSetting = await serverFiltersSettingPromise
				serverInviteLinksEnabled = await serverInviteLinksSettingPromise
				syncServerFilterOptionStateUi()
			if (serverFiltersSetting) RoProBreadcrumb.log('feature', 'injected', { feature: 'serverFilters', page: location.pathname });
			if (serverInviteLinksEnabled) RoProBreadcrumb.log('feature', 'injected', { feature: 'serverInviteLinks', page: location.pathname });
			if (mostRecentServerSetting) RoProBreadcrumb.log('feature', 'injected', { feature: 'mostRecentServer', page: location.pathname });
			try {
				var serverInterval = setInterval(async function(){
					if (!isGamePageTabActive(normalizedGameId)) {
						return
					}
					if (document.getElementById('rbx-public-running-games') != null) {
						if (serverFiltersSetting && document.getElementById('roproServerFiltersButton') == null) {
							addServerFilters(globalGameId, gameInfo.data[0].maxPlayers)
						}
						if (serverFiltersSetting) {
							ensureServerTabFiltersBranding()
						}
						if (mostRecentServerSetting && document.getElementById('roproMostRecentServerContainer') == null) {
							addRecentServer(parseInt(myUniverseId))
							loadMostRecentServer(myUniverseId)
							setInterval(function(){
								if (!isGamePageTabActive(normalizedGameId)) {
									return
								}
								if (mostRecentServerSetting) {
									loadMostRecentServer(myUniverseId)
								}
							}, 120000)
						}
					}
				}, 500)
			} catch (e) {
				catchAndLog("ERR-PG-5100", "server_interval_setup")(e)
			}
			liveCounters()
			livePlaying()
			if (await fetchSetting("playtimeTracking")) {
				addPlayTime(parseInt(myUniverseId))
				RoProBreadcrumb.log('feature', 'injected', { feature: 'playtimeTracking', page: location.pathname });
			}
			var _roproServerCardWalkMinIntervalMs = 32
			var _roproServerCardWalkTimer = null
			var _roproServerCardWalkLastRunAt = 0
			function _roproScheduleServerCardWalk() {
				if (_roproServerCardWalkTimer != null) {
					return
				}
				var sinceLastRun = Date.now() - _roproServerCardWalkLastRunAt
				var delayMs = sinceLastRun >= _roproServerCardWalkMinIntervalMs ? 0 : _roproServerCardWalkMinIntervalMs - sinceLastRun
				_roproServerCardWalkTimer = setTimeout(function() {
					_roproServerCardWalkTimer = null
					_roproServerCardWalkLastRunAt = Date.now()
					_roproWalkAndDecorateServerCards()
				}, delayMs)
			}
			function _roproIsServerCardDecorationNode(node) {
				if (node == null || node.nodeType !== 1 || typeof node.className !== "string") {
					return false
				}
				return node.className.indexOf('ropro-') !== -1 || node.className.indexOf('create-server-link') !== -1
			}
			function _roproIsServerCardDecorationMutation(mutation) {
				if (mutation == null || mutation.type !== "childList") {
					return false
				}
				if (mutation.addedNodes.length === 0 || mutation.removedNodes.length > 0) {
					return false
				}
				for (var nodeIndex = 0; nodeIndex < mutation.addedNodes.length; nodeIndex++) {
					if (!_roproIsServerCardDecorationNode(mutation.addedNodes[nodeIndex])) {
						return false
					}
				}
				return true
			}
			_roproWalkAndDecorateServerCards()
			var _roproServerCardObserver = new MutationObserver(function(mutations) {
				for (var mutationIndex = 0; mutationIndex < mutations.length; mutationIndex++) {
					if (_roproIsServerCardDecorationMutation(mutations[mutationIndex])) {
						continue
					}
					_roproScheduleServerCardWalk()
					return
				}
			})
			var _roproServerCardObserverTarget = null
			function _roproSyncServerCardObserver() {
				var serverContainer = document.getElementById('rbx-public-game-server-item-container')
				if (serverContainer === _roproServerCardObserverTarget) {
					return
				}
				_roproServerCardObserver.disconnect()
				_roproServerCardObserverTarget = serverContainer
				if (serverContainer != null) {
					_roproServerCardObserver.observe(serverContainer, {subtree: true, childList: true})
				}
			}
			function _roproTeardownServerCardWalker() {
				if (_roproServerCardWalkTimer != null) {
					clearTimeout(_roproServerCardWalkTimer)
					_roproServerCardWalkTimer = null
				}
				_roproServerCardObserver.disconnect()
				_roproServerCardObserverTarget = null
				clearInterval(_roproServerCardWalkInterval)
			}
			var _roproServerCardWalkInterval = setInterval(function() {
				var currentRouteGameId = getCurrentGameRouteId()
				if (currentRouteGameId != null && currentRouteGameId !== normalizedGameId) {
					_roproTeardownServerCardWalker()
					return
				}
				_roproSyncServerCardObserver()
				_roproScheduleServerCardWalk()
			}, 1000)
			window.addEventListener('beforeunload', _roproTeardownServerCardWalker)
			var roproPrivateServersInitialized = false
			var psInterval1 = setInterval(async function() {
				if (roproPrivateServersInitialized) {
					clearInterval(psInterval1)
					return
				}
				if (document.getElementById('running-game-instances-container') == null) {
					return
				}
				var injected = await ensurePrivateServersToggle()
				if (!injected || roproPrivateServersInitialized) {
					return
				}
				roproPrivateServersInitialized = true
				clearInterval(psInterval1)
				RoProBreadcrumb.log('feature', 'injected', { feature: 'hidePrivateServers', page: location.pathname });
				setInterval(function() {
					ensurePrivateServersToggle()
				}, 2000)
				$('.rbx-refresh.refresh-link-icon').off('click.roproServerRowReset').on('click.roproServerRowReset', function() {
						if (!isPublicRunningGamesRefreshButton(this) || hasActiveServerFilters()) {
							return
						}
						gameServers = document.getElementsByClassName('rbx-public-game-server-item')
						for (i = 0; i < gameServers.length; i++) {
							gameServers[i].classList.remove('ropro-checked')
							gameServers[i].classList.remove('ropro-server-invite-added')
							info = gameServers[i].getElementsByClassName('ropro-server-info')
							if (info.length > 0) {
								info[0].remove()
							}
							link = gameServers[i].getElementsByClassName('create-server-link')
							if (link.length > 0) {
								link[0].remove()
							}
						}
					})
			}, 100)
		}
	}
}
checkGamePage()

$(document).ready(async function() {
	servers = document.getElementsByClassName('rbx-public-game-server-item')
	for (i = 0; i < servers.length; i++) {
		joinbutton = servers[i].getElementsByClassName('rbx-public-game-server-join')[0]
		if (typeof joinbutton != 'undefined' && servers[i].getElementsByClassName('create-server-link').length == 0 && !servers[i].classList.contains('ropro-server-invite-added')) {
			joinbutton.setAttribute('create-server-link-added', 'true')
			serverid = servers[i].getAttribute('data-gameid')
			placeid = globalGameId
			if (serverid != null) {
				addServerInviteButton(servers[i], serverid, placeid)
			}
		}
	}
})

window.addEventListener('beforeunload', function() {
	closeRecentServerRejoinModal(true)
	serverFilterCacheWarmupPromise = null
	serverFilterCacheGameId = null
	resetServerFilterPlayerCountBoundsState()
})

chrome.runtime.onMessage.addListener(async function(event, sender) {
	if (
		sender == null ||
		typeof sender.id !== "string" ||
		sender.id !== chrome.runtime.id
	) {
		return;
	}
	if (
		event == null ||
		typeof event !== "object" ||
		event.type !== "invite" ||
		Object.keys(event).some(function (key) {
			return key !== "type" && key !== "key";
		})
	) {
		return;
	}
	var inviteKey = typeof event.key === "string" ? event.key.substring(0, 6).replace(/[^0-9a-z-]/gi, "") : "";
	if (inviteKey.length === 0) {
		return;
	}
	var invite = await fetchInvite(inviteKey);
	if (roproApiAdapter.isVerificationRequired(invite)) {
		showServerVerificationModal("Verify your RoPro user. Then open the invite link again.", "server_invite_join");
		return;
	}
	if (invite == null || typeof invite !== "object" || typeof invite.jobid !== "string" || invite.jobid.length === 0) {
		return;
	}
	var gameNameElements = document.getElementsByClassName("game-name")
	if (gameNameElements.length === 0) {
		return;
	}
	joinRobloxGameServer(
		invite.placeid,
		invite.jobid.replace(/[^0-9a-z-]/gi, ""),
		true
	)
	setTimeout(function() {
	}, 2000)
})

$(window).click(function(event) {
	if (document.getElementsByClassName('server-invite-link-box').length > 0) {
		document.getElementsByClassName('server-invite-link-box')[0].remove()
	}
})
