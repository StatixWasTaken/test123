async function main() {
	if (location.href.includes("/trade")) {
		var legacyTradeTabName = getLegacyTradeTabHashName(parent.location.hash)
		if (legacyTradeTabName != null) {
			var legacyTradeTabUrl = new URL(parent.location.href)
			legacyTradeTabUrl.hash = ""
			legacyTradeTabUrl.search = "?tab=" + legacyTradeTabName
			parent.location.replace(legacyTradeTabUrl.toString())
			return
		}
			try {
				document.getElementsByClassName('content')[0].style.marginBottom = "300px"
			} catch (e) {
				console.log(e)
				catchAndLog("ERR-PG-5121", "trade_dom_margin")(e)
			}
				prewarmTradeTradableInventoryForCurrentUser()
				var values = ["0", "0"]
				var offerSignatures = ["", ""]
			var settings = await Promise.all([
				fetchSetting("tradeValueCalculator"),
				fetchSetting("tradeDemandRatingCalculator"),
				fetchSetting("tradeItemValue"),
				fetchSetting("tradeItemDemand"),
				fetchSetting("tradePageProjectedWarning"),
				fetchSetting("embeddedRolimonsItemLink"),
				fetchSetting("embeddedRolimonsUserLink"),
				fetchSetting("itemInfoCard"),
				fetchSetting("hideSerials"),
				fetchSetting("quickDecline"),
				fetchSetting("quickCancel"),
				fetchSetting("tradePanel"),
				fetchSetting("suspectedBotBadges"),
				fetchTradeVisualGateState("tradePanel"),
				fetchTradeVisualGateState("moreTradePanel")
			])
		tradeValueCalculator = settings[0]
		tradeDemandRatingCalculator = settings[1]
		tradeItemValue = settings[2]
		tradeItemDemand = settings[3]
			tradePageProjectedWarning = settings[4]
			embeddedRolimonsItemLink = settings[5]
			embeddedRolimonsUserLink = settings[6]
			itemInfoCard = settings[7]
			hideSerials = settings[8]
			quickDecline = settings[9]
			quickCancel = settings[10]
			tradePanel = settings[11]
			suspectedBotBadges = settings[12]
			tradePanelVisualGateState = settings[13]
			moreTradePanelVisualGateState = settings[14]
		if (tradeValueCalculator) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeValueCalculator', page: location.pathname });
		if (tradeDemandRatingCalculator) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeDemandRatingCalculator', page: location.pathname });
		if (tradeItemValue) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeItemValue', page: location.pathname });
		if (tradeItemDemand) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeItemDemand', page: location.pathname });
		if (tradePageProjectedWarning) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradePageProjectedWarning', page: location.pathname });
		if (embeddedRolimonsItemLink) RoProBreadcrumb.log('feature', 'injected', { feature: 'embeddedRolimonsItemLink', page: location.pathname });
		if (embeddedRolimonsUserLink) RoProBreadcrumb.log('feature', 'injected', { feature: 'embeddedRolimonsUserLink', page: location.pathname });
		if (itemInfoCard) RoProBreadcrumb.log('feature', 'injected', { feature: 'itemInfoCard', page: location.pathname });
		if (hideSerials) RoProBreadcrumb.log('feature', 'injected', { feature: 'hideSerials', page: location.pathname });
		if (quickDecline) RoProBreadcrumb.log('feature', 'injected', { feature: 'quickDecline', page: location.pathname });
		if (quickCancel) RoProBreadcrumb.log('feature', 'injected', { feature: 'quickCancel', page: location.pathname });
		if (tradePanel) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradePanel', page: location.pathname });
		if (suspectedBotBadges) RoProBreadcrumb.log('feature', 'injected', { feature: 'suspectedBotBadges', page: location.pathname });
		pageCheck()
		ensureTradeRowContainerClickListener()
		function runTradeFeatureSweep() {
			try {
				var activeTradeTabName = getActiveTradeTab()
				if (tradeFeatureSweepTabName == null) {
					tradeFeatureSweepTabName = activeTradeTabName
				} else if (tradeFeatureSweepTabName !== activeTradeTabName) {
					tradeFeatureSweepTabName = activeTradeTabName
					firstLoad = true
					clearTradeItemFilter()
					var addedRows = document.querySelectorAll('[data-ropro-rolimons-user-link-added]')
					for (var addedRowIndex = addedRows.length - 1; addedRowIndex >= 0; addedRowIndex--) {
						addedRows[addedRowIndex].removeAttribute('data-ropro-rolimons-user-link-added')
					}
					var staleTradeFlags = document.getElementsByClassName('trade-flag-div')
					for (var staleFlagIndex = staleTradeFlags.length - 1; staleFlagIndex >= 0; staleFlagIndex--) {
						staleTradeFlags[staleFlagIndex].remove()
					}
					clearTradeHeaderMarker(TRADE_FLAG_MARKER)
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5184", "trade_tick_tab_change", e)
			}
			try {
				offerHeader = document.getElementsByClassName('trade-list-detail-offer-header')[0]
				if (offerHeader != undefined) {
					var detailOffers = document.getElementsByClassName('trade-list-detail-offer')
					var needsDetailFormatting = false
					for (var detailOfferIndex = 0; detailOfferIndex < detailOffers.length; detailOfferIndex++) {
						var detailCards = detailOffers[detailOfferIndex].getElementsByClassName('item-card-container')
						for (var detailCardIndex = 0; detailCardIndex < detailCards.length; detailCardIndex++) {
							if (tradeItemCardNeedsFormat(detailCards[detailCardIndex])) {
								needsDetailFormatting = true
								break
							}
						}
						if (needsDetailFormatting) {
							break
						}
					}
					if (needsDetailFormatting) {
						if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
							guardTradeTickPromise(checkTrade(), "ERR-PG-5151", "trade_tick_detail_offers")
						} else if (itemInfoCard) {
							guardTradeTickPromise(checkTradeFree(), "ERR-PG-5151", "trade_tick_detail_offers")
						}
					}
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5151", "trade_tick_detail_offers", e)
			}
			try {
				tradeWindow = document.getElementsByClassName('trade-request-window')[0]
				if (tradeWindow != undefined) {
					inventoryPanel = document.getElementsByClassName('trade-inventory-panel')[0]
					if (inventoryPanel != undefined) {
						if (hasUnformattedTradeInventoryCards(inventoryPanel)) {
							if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
								guardTradeTickPromise(checkTradeWindow(), "ERR-PG-5152", "trade_tick_inventory_panels")
							} else if (itemInfoCard) {
								guardTradeTickPromise(checkTradeFree(), "ERR-PG-5152", "trade_tick_inventory_panels")
							}
						}
					}
					inventoryPanel = document.getElementsByClassName('trade-inventory-panel')[1]
					if (inventoryPanel != undefined) {
						if (hasUnformattedTradeInventoryCards(inventoryPanel)) {
							if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
								guardTradeTickPromise(checkTradeWindow(), "ERR-PG-5152", "trade_tick_inventory_panels")
							} else if (itemInfoCard) {
								guardTradeTickPromise(checkTradeFree(), "ERR-PG-5152", "trade_tick_inventory_panels")
							}
						}
					}
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5152", "trade_tick_inventory_panels", e)
			}
			tradeWindowOffers = document.getElementsByClassName('trade-request-window-offers')[0]
			try {
				if (tradeWindowOffers != undefined) {
					ensureTradeWindowOfferObserver()
					cardContainer = document.getElementsByClassName('trade-request-item')[0]
					if (cardContainer != undefined && hasUnformattedTradeRequestCards()) {
						if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
							scheduleTradeWindowOfferRefresh(0)
						}
					} else {
						if (cardContainer != undefined) {
							document.dispatchEvent(new CustomEvent('stampTradeOffers'))
							myRobux = document.getElementsByClassName('trade-request-window-offer')[0].getAttribute('data-ropro-offer-robux')
							theirRobux = document.getElementsByClassName('trade-request-window-offer')[1].getAttribute('data-ropro-offer-robux')
							var myOfferSignature = getTradeOfferSignature(true)
							var theirOfferSignature = getTradeOfferSignature(false)
							if (myRobux != values[0] || theirRobux != values[1] || myOfferSignature != offerSignatures[0] || theirOfferSignature != offerSignatures[1]) {
								values[0] = myRobux
								values[1] = theirRobux
								offerSignatures[0] = myOfferSignature
								offerSignatures[1] = theirOfferSignature
								if (tradeValueCalculator || tradeDemandRatingCalculator || tradeItemValue || tradeItemDemand) {
									scheduleTradeWindowOfferRefresh(0)
								}
							}
						}
					}
				} else {
					disconnectTradeWindowOfferObserver()
					values = ["0", "0"]
					offerSignatures = ["", ""]
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5153", "trade_tick_window_offers", e)
			}
			try {
				if (tradePanel) {
					enforceTradeBotFacesForRows(document.getElementsByClassName('trade-row-details'))
					var flagAnchors = getTradeHeaderNameAnchors(TRADE_FLAG_MARKER)
					for (var flagAnchorIndex = 0; flagAnchorIndex < flagAnchors.length; flagAnchorIndex++) {
						function doFlag(headerAnchor) {
							setTimeout(function() {
								try {
									guardTradeTickPromise(addTradeFlag(headerAnchor).then(function() {
										markTradeHeaderAnchor(headerAnchor, TRADE_FLAG_MARKER, TRADE_FLAG_MOUNT_SELECTOR)
									}), "ERR-PG-5155", "trade_tick_panel_flags")
								} catch (flagError) {
									logTradeTickError("ERR-PG-5155", "trade_tick_panel_flags", flagError)
								}
							}, firstLoad ? 1000 : 1)
						}
						doFlag(flagAnchors[flagAnchorIndex])
					}
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5155", "trade_tick_panel_flags", e)
			}
			try {
				if (hideSerials) {
					var hideButtonAnchors = getTradeHeaderNameAnchors(TRADE_HIDE_BUTTON_MARKER)
					for (var hideAnchorIndex = 0; hideAnchorIndex < hideButtonAnchors.length; hideAnchorIndex++) {
						addHideButton(hideButtonAnchors[hideAnchorIndex])
						markTradeHeaderAnchor(hideButtonAnchors[hideAnchorIndex], TRADE_HIDE_BUTTON_MARKER, TRADE_HIDE_BUTTON_MOUNT_SELECTOR)
					}
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5156", "trade_tick_hide_serials", e)
			}
			try {
				var visibleTradeRows = document.getElementsByClassName('trade-row-details')
				enforceTradeQuickActionButtonsForRows(visibleTradeRows)
				if (suspectedBotBadges) {
					queueTradeBotSuspectedTierFetchForRows(visibleTradeRows)
					guardTradeTickPromise(processTradeBotSuspectedTierQueue(), "ERR-PG-5157", "trade_tick_quick_actions")
					enforceTradeBotSuspectedBadgesForRows(visibleTradeRows)
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5157", "trade_tick_quick_actions", e)
			}
			try {
				tradeRowDetails = $(".trade-row-details:not([data-ropro-rolimons-user-link-added])")
				if (tradeRowDetails.length > 0) {
					tradeRows = []
					for (var i = 0; i < tradeRowDetails.length; i++) {
						guardTradeTickPromise(addTradeDetails(tradeRowDetails.get(i)), "ERR-PG-5158", "trade_tick_row_details")
						tradeRows.push(tradeRowDetails.get(i))
					}
					guardTradeTickPromise(addBatchTradeDetails(tradeRows), "ERR-PG-5158", "trade_tick_row_details")
				}
			} catch (e) {
				logTradeTickError("ERR-PG-5158", "trade_tick_row_details", e)
			}
			try {
				ensureTradeRolimonsItemLinks()
			} catch (e) {
				logTradeTickError("ERR-PG-5159", "trade_tick_rolimons_links", e)
			}
		}
		tradeFeatureSweep = runTradeFeatureSweep
		observeTradeFeatureSweepTriggers()
		scheduleTradeFeatureSweep()
		setInterval(function() {
			pageCheck()
			scheduleTradeFeatureSweep()
		}, 1000)
		}
	var myForegroundOpacity = await getStorage('foregroundOpacity')
	if (typeof myForegroundOpacity != 'undefined') {
		foregroundOpacity = parseFloat(myForegroundOpacity)
	}
}

var firstLoad = true
var tradeTickErrorLogged = {}
var tradeRowContainerClickListenerBound = false
var tradeFeatureSweep = null
var tradeFeatureSweepTimer = null
var tradeFeatureSweepLastRunAt = 0
var tradeFeatureSweepObserver = null
var tradeFeatureSweepTabName = null
var tradeMainStarted = false
var tradeReadyObserver = null
var tradeReadyTimeout = null
var tradeReadyTimeoutMs = 15000
var tradeFeatureSweepMinIntervalMs = 100

function logTradeTickError(code, operation, error) {
	if (tradeTickErrorLogged[operation]) {
		return
	}
	tradeTickErrorLogged[operation] = true
	console.warn("[RoPro] Trade tick block failed:", operation, error)
	catchAndLog(code, operation)(error)
}

function guardTradeTickPromise(result, code, operation) {
	if (result != null && typeof result.catch === "function") {
		result.catch(function(error) {
			logTradeTickError(code, operation, error)
		})
	}
	return result
}

var TRADE_HEADER_NAME_SELECTOR = ".trades-header-nowrap .paired-name"
var TRADE_FLAG_MARKER = "trade-flag-inserted"
var TRADE_HIDE_BUTTON_MARKER = "hide-button-inserted"
var TRADE_FLAG_MOUNT_SELECTOR = ".trade-flag"
var TRADE_HIDE_BUTTON_MOUNT_SELECTOR = ".hide-button:not(.trade-flag)"

function getTradeHeaderMountHost(headerAnchor) {
	if (headerAnchor == null || headerAnchor.parentNode == null) {
		return null
	}
	var headerHost = headerAnchor.parentNode.parentNode
	if (headerHost == null || headerHost.classList == null || headerHost.classList.contains('trade-request-window')) {
		return null
	}
	return headerHost
}

function getTradeHeaderNameAnchors(markerName) {
	var headerAnchors = document.querySelectorAll(TRADE_HEADER_NAME_SELECTOR)
	if (headerAnchors.length === 0) {
		if (document.getElementsByClassName('trade-list-detail-offer').length > 0 && typeof reportTradeAnchorMiss === "function") {
			reportTradeAnchorMiss("trade_header_name_anchor", "ERR-PG-5191", TRADE_HEADER_NAME_SELECTOR)
		}
		return []
	}
	var pendingAnchors = []
	for (var anchorIndex = 0; anchorIndex < headerAnchors.length; anchorIndex++) {
		var headerAnchor = headerAnchors[anchorIndex]
		if (getTradeHeaderMountHost(headerAnchor) == null || hasRoProMarker(headerAnchor, markerName)) {
			continue
		}
		pendingAnchors.push(headerAnchor)
	}
	return pendingAnchors
}

function markTradeHeaderAnchor(headerAnchor, markerName, mountSelector) {
	var headerHost = getTradeHeaderMountHost(headerAnchor)
	if (headerHost == null || headerHost.querySelector(mountSelector) == null) {
		return false
	}
	return setRoProMarker(headerAnchor, markerName)
}

function clearTradeHeaderMarker(markerName) {
	var headerAnchors = document.querySelectorAll(TRADE_HEADER_NAME_SELECTOR)
	for (var anchorIndex = 0; anchorIndex < headerAnchors.length; anchorIndex++) {
		if (getTradeHeaderMountHost(headerAnchors[anchorIndex]) != null) {
			headerAnchors[anchorIndex].removeAttribute("data-ropro-" + markerName)
		}
	}
}

function getLegacyTradeTabHashName(hashValue) {
	var legacyTradeTabNames = {"#outbound": "Outbound", "#completed": "Completed", "#inactive": "Inactive"}
	if (typeof hashValue !== "string") {
		return null
	}
	var normalizedHash = hashValue.trim().toLowerCase()
	return Object.prototype.hasOwnProperty.call(legacyTradeTabNames, normalizedHash) ? legacyTradeTabNames[normalizedHash] : null
}

function scheduleTradeFeatureSweep() {
	if (tradeFeatureSweep == null || tradeFeatureSweepTimer != null) {
		return
	}
	var sinceLastRun = Date.now() - tradeFeatureSweepLastRunAt
	var delayMs = sinceLastRun >= tradeFeatureSweepMinIntervalMs ? 0 : tradeFeatureSweepMinIntervalMs - sinceLastRun
	tradeFeatureSweepTimer = setTimeout(function() {
		tradeFeatureSweepTimer = null
		tradeFeatureSweepLastRunAt = Date.now()
		tradeFeatureSweep()
		if (tradeFeatureSweepObserver != null) {
			tradeFeatureSweepObserver.takeRecords()
		}
	}, delayMs)
}

function observeTradeFeatureSweepTriggers() {
	if (tradeFeatureSweepObserver != null || typeof MutationObserver === "undefined") {
		return
	}
	var observerRoot = document.getElementById('trades-web-app') || document.body || document.documentElement
	if (observerRoot == null) {
		return
	}
	tradeFeatureSweepObserver = new MutationObserver(function() {
		scheduleTradeFeatureSweep()
	})
	tradeFeatureSweepObserver.observe(observerRoot, {childList: true, subtree: true})
	window.addEventListener('popstate', function() {
		scheduleTradeFeatureSweep()
	})
}

function ensureTradeRowContainerClickListener() {
	if (tradeRowContainerClickListenerBound) {
		return
	}
	tradeRowContainerClickListenerBound = true
	document.addEventListener('click', function(event) {
		try {
			var eventTarget = event.target
			if (eventTarget == null || typeof eventTarget.closest != "function") {
				return
			}
			if (eventTarget.closest('.trade-row-container') == null) {
				return
			}
			if (tradePanel) {
				tradeFlagDiv = document.getElementsByClassName('trade-flag-div')
				if (tradeFlagDiv.length > 0) {
					tradeFlagDiv[0].remove()
				}
			}
			if (hideSerials) {
				if ($('.light-theme').length > 0) {
					theme2 = "_lightmode"
				} else {
					theme2 = ""
				}
				hideButtonImage = $('.hide-button')
				if (hideButtonImage.length > 0) {
					hideButtonImage.get(0).src = chrome.runtime.getURL('/images/serials_on' + theme2 + '.png')
					hideButtonImage.get(0).parentNode.classList.add("inactive")
				}
			}
			clearTradeHeaderMarker(TRADE_FLAG_MARKER)
		} catch (e) {
			logTradeTickError("ERR-PG-5162", "trade_row_container_click", e)
		}
	}, true)
}

function getLocaleNormalizedTradePath() {
	var path = window.location.pathname || "/"
	var pathSplit = path.split("/")
	if (pathSplit.length < 3) {
		return path
	}
	var localeCandidate = pathSplit[1]
	if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(localeCandidate)) {
		return path
	}
	try {
		if (Intl.getCanonicalLocales(localeCandidate).length > 0) {
			return "/" + pathSplit.slice(2).join("/")
		}
	} catch (_) {}
	return path
}

function isUserTradePath() {
	var normalizedPath = getLocaleNormalizedTradePath().replace(/\/+$/, "")
	return /^\/users\/[^/]+\/trade$/.test(normalizedPath)
}

function isTradesListPath() {
	var normalizedPath = getLocaleNormalizedTradePath().replace(/\/+$/, "")
	return normalizedPath === "/trades"
}

function isTradePageReady() {
	if (isUserTradePath()) {
		if (document.getElementsByClassName('trade-request-window').length > 0) {
			return true
		}
		if (document.getElementsByClassName('trade-request-window-offers').length > 0) {
			return true
		}
		return document.getElementsByClassName('trade-inventory-panel').length > 0
	}
	if (document.getElementById('trade-row-scroll-container') != null) {
		return true
	}
	if (document.getElementsByClassName('trades-header').length > 0) {
		return true
	}
	return document.getElementsByClassName('trade-row').length > 0
}

function startTradeMain() {
	if (tradeMainStarted) {
		return
	}
	tradeMainStarted = true
	if (tradeReadyObserver != null) {
		tradeReadyObserver.disconnect()
		tradeReadyObserver = null
	}
	if (tradeReadyTimeout != null) {
		clearTimeout(tradeReadyTimeout)
		tradeReadyTimeout = null
	}
	guardTradeTickPromise(main(), "ERR-PG-5183", "trade_main_bootstrap")
}

function checkLoad() {
	if (!location.href.includes("/trade")) {
		startTradeMain()
		return
	}
	if (isTradePageReady()) {
		startTradeMain()
		return
	}
	if (typeof MutationObserver !== "undefined") {
		var readyObserverRoot = document.body || document.documentElement
		if (readyObserverRoot != null) {
			tradeReadyObserver = new MutationObserver(function() {
				if (isTradePageReady()) {
					startTradeMain()
				}
			})
			tradeReadyObserver.observe(readyObserverRoot, {childList: true, subtree: true})
		}
	}
	tradeReadyTimeout = setTimeout(function() {
		if (!tradeMainStarted && typeof reportTradeAnchorMiss === "function") {
			reportTradeAnchorMiss("trade_ready_anchor", "ERR-PG-5185", "#trade-row-scroll-container, .trades-header, .trade-row")
		}
		startTradeMain()
	}, tradeReadyTimeoutMs)
}
checkLoad()

