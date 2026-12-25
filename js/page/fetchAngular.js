function stripTags(s) {
	if (typeof s == "undefined") {
		return s
	}
	return s.replace(/(<([^>]+)>)/gi, "").replace(/</g, "").replace(/>/g, "").replace(/'/g, "").replace(/"/g, "").replace(/`/g, "");
 }

function formatTime(timeDifference) {
	timeSince = Math.round(timeDifference) / 1000
	if (timeSince < 60) {
		period = Math.round(timeSince)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} second${suffix}`
	} else if (timeSince / 60 < 60) {
		period = Math.round(timeSince / 60)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} minute${suffix}`
	} else if (timeSince / 60 / 60 < 24) {
		period = Math.round(timeSince / 60 / 60)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} hour${suffix}`
	} else if (timeSince / 60 / 60 / 24 < 30) {
		period = Math.round(timeSince / 60 / 60 / 24)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} day${suffix}`
	} else if (timeSince / 60 / 60 / 24 / 30 < 12) {
		period = Math.round(timeSince / 60 / 60 / 24 / 30)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} month${suffix}`
	} else {
		period = Math.round(timeSince / 60 / 60 / 24 / 30 / 12)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} year${suffix}`
	}
	return timeString
}

function roproPageError(code, operation, e) {
	try {
		document.dispatchEvent(new CustomEvent('ropro-page-error', {
			detail: {
				code: String(code),
				operation: String(operation),
				message: (e && e.message) ? String(e.message) : String(e)
			}
		}))
	} catch (_e) {}
}

function roproParsePositiveInt(value) {
	var parsed = parseInt(value)
	if (Number.isFinite(parsed) && parsed > 0) {
		return parsed
	}
	return null
}

function roproGetReactFiber(element) {
	if (element == null || typeof element != "object") {
		return null
	}
	var keys = Object.keys(element)
	for (var i = 0; i < keys.length; i++) {
		if (keys[i].indexOf("__reactFiber$") === 0) {
			return element[keys[i]]
		}
	}
	return null
}

function roproFindReactProps(element, matcher, maxHops) {
	if (typeof matcher != "function") {
		return null
	}
	var limit = Number.isFinite(maxHops) && maxHops > 0 ? maxHops : 8
	var fiber = null
	try {
		fiber = roproGetReactFiber(element)
	} catch (e) {
		return null
	}
	var hops = 0
	while (fiber != null && typeof fiber == "object" && hops <= limit) {
		try {
			var props = fiber.memoizedProps
			if (props != null && typeof props == "object" && matcher(props) === true) {
				return props
			}
		} catch (e) {}
		try {
			fiber = fiber.return
		} catch (e) {
			return null
		}
		hops += 1
	}
	return null
}

function roproIsTradeRowProps(props) {
	return props.trade != null && typeof props.trade == "object" &&
		props.trade.id != null &&
		props.trade.user != null && typeof props.trade.user == "object" &&
		typeof props.onClick == "function"
}

function roproIsTradeOfferProps(props) {
	return props.offer != null && typeof props.offer == "object" &&
		(typeof props.offer.robux == "number" || props.offer.robux === null)
}

function roproSafeApiWord(value) {
	if (typeof value != "string") {
		return ""
	}
	if (!/^[A-Za-z]{1,32}$/.test(value)) {
		return ""
	}
	return value
}

function roproFindRobloxTradeSentDate(tradeRow) {
	var nodes = tradeRow.getElementsByClassName('trade-sent-date')
	for (var i = 0; i < nodes.length; i++) {
		if (roproGetReactFiber(nodes[i]) != null) {
			return nodes[i]
		}
	}
	return null
}

function roproClearTradeRowStamps(tradeRow) {
	if (tradeRow == null || typeof tradeRow.removeAttribute !== "function") {
		return
	}
	tradeRow.removeAttribute('tradeid')
	tradeRow.removeAttribute('data-ropro-trade-id')
	tradeRow.removeAttribute('data-ropro-trade-status')
	tradeRow.removeAttribute('data-ropro-trade-status-type')
}

document.addEventListener('fetchTradeRows', function(event) {
	var showTradeTime = event != null && event.detail != null && event.detail.tradeTimeDisplay === true
	var rows = document.querySelectorAll('.trade-row')
	for (var i = 0; i < rows.length; i++) {
		var tradeRow = rows[i]
		try {
			var rowProps = roproFindReactProps(tradeRow, roproIsTradeRowProps, 8)
			if (rowProps == null) {
				roproPageError("ERR-PG-5163", "trade_row_props_miss", new Error("No trade props above a trade row"))
				roproClearTradeRowStamps(tradeRow)
				continue
			}
			var tradeInfo = rowProps.trade
			var tradeId = roproParsePositiveInt(tradeInfo.id)
			var partnerId = roproParsePositiveInt(tradeInfo.user.id)
			if (tradeId == null || partnerId == null) {
				roproPageError("ERR-PG-5164", "trade_row_ids_invalid", new Error("Trade row id or partner id is not a positive integer"))
				roproClearTradeRowStamps(tradeRow)
				continue
			}
			if (tradeRow.querySelector('a.avatar-card-link[href="/users/' + partnerId + '/profile"]') == null) {
				roproPageError("ERR-PG-5164", "trade_row_partner_mismatch", new Error("Trade row profile link does not carry partner " + partnerId))
				roproClearTradeRowStamps(tradeRow)
				continue
			}
			var tradeIdText = String(tradeId)
			var stampedTradeId = tradeRow.getAttribute('data-ropro-trade-id')
			if (stampedTradeId != null && stampedTradeId !== tradeIdText) {
				tradeRow.classList.remove(stampedTradeId)
			}
			if (tradeRow.getAttribute('tradeid') !== tradeIdText) {
				tradeRow.setAttribute('tradeid', tradeIdText)
			}
			tradeRow.setAttribute('username', typeof tradeInfo.user.name == "string" ? stripTags(tradeInfo.user.name) : "")
			tradeRow.setAttribute('data-ropro-trade-status', roproSafeApiWord(tradeInfo.status))
			tradeRow.setAttribute('data-ropro-trade-status-type', roproSafeApiWord(tradeInfo.tradeStatusType))
			tradeRow.classList.add('trade-id')
			tradeRow.classList.add(tradeIdText)
			var sentDate = roproFindRobloxTradeSentDate(tradeRow)
			if (showTradeTime) {
				if (sentDate != null && (stampedTradeId !== tradeIdText || sentDate.getAttribute('data-ropro-trade-age') == null)) {
					var tradeCreatedTime = new Date(tradeInfo.created).getTime()
					if (Number.isFinite(tradeCreatedTime)) {
						sentDate.setAttribute("title", stripTags(sentDate.textContent))
						sentDate.setAttribute('data-ropro-trade-age', stripTags(formatTime(new Date().getTime() - tradeCreatedTime)))
					} else {
						sentDate.removeAttribute('data-ropro-trade-age')
					}
				}
			} else if (sentDate != null) {
				sentDate.removeAttribute('data-ropro-trade-age')
			}
			if (stampedTradeId !== tradeIdText) {
				tradeRow.setAttribute('data-ropro-trade-id', tradeIdText)
			}
		} catch (e) {
			roproPageError("ERR-PG-5165", "trade_row_stamp_failed", e)
		}
	}
})

function roproIsTradeListPageLoader(candidate, arity) {
	if (typeof candidate != "function" || candidate.length !== arity) {
		return false
	}
	var source = String(candidate)
	return source.indexOf("tradeStatusType") >= 0 && source.indexOf("cursor") >= 0
}

function roproFindTradeListHookCallback(matcher) {
	var scrollContainer = document.getElementById('trade-row-scroll-container')
	if (scrollContainer == null) {
		return null
	}
	var fiber = null
	try {
		fiber = roproGetReactFiber(scrollContainer)
	} catch (e) {
		return null
	}
	var hops = 0
	while (fiber != null && typeof fiber == "object" && hops <= 20) {
		var hook = null
		try {
			hook = fiber.memoizedState
		} catch (e) {
			hook = null
		}
		var index = 0
		while (hook != null && index < 40) {
			try {
				var hookState = hook.memoizedState
				if (Array.isArray(hookState) && hookState.length === 2 && matcher(hookState[0]) === true) {
					return hookState[0]
				}
			} catch (e) {}
			try {
				hook = hook.next
			} catch (e) {
				hook = null
			}
			index += 1
		}
		try {
			fiber = fiber.return
		} catch (e) {
			return null
		}
		hops += 1
	}
	return null
}

function roproFindTradeListFirstPageLoader() {
	return roproFindTradeListHookCallback(function(candidate) {
		return roproIsTradeListPageLoader(candidate, 1)
	})
}

function roproFindTradeListNextPageLoader() {
	return roproFindTradeListHookCallback(function(candidate) {
		return roproIsTradeListPageLoader(candidate, 0)
	})
}

document.addEventListener('refreshTradeList', function(event) {
	try {
		var tabName = event != null && event.detail != null && typeof event.detail.tab == "string" ? event.detail.tab : ""
		if (roproSafeApiWord(tabName).length === 0) {
			roproPageError("ERR-PG-5186", "trade_list_refresh_tab_invalid", new Error("Refresh tab is not a tab name"))
			return
		}
		var loadFirstPage = roproFindTradeListFirstPageLoader()
		if (loadFirstPage == null) {
			roproPageError("ERR-PG-5186", "trade_list_first_page_loader_miss", new Error("No first page loader in the trades list component"))
			return
		}
		var loaded = loadFirstPage(tabName)
		if (loaded != null && typeof loaded.catch == "function") {
			loaded.catch(function(loadError) {
				roproPageError("ERR-PG-5187", "trade_list_refresh_failed", loadError)
			})
		}
	} catch (e) {
		roproPageError("ERR-PG-5187", "trade_list_refresh_failed", e)
	}
})

var ROPRO_TRADE_FILL_MAX_PAGES = 40
var ROPRO_TRADE_FILL_MAX_IDS = 1000
var ROPRO_TRADE_FILL_PAGE_GAP_MS = 150
var ROPRO_TRADE_FILL_RETRY_MS = 500
var ROPRO_TRADE_FILL_STATUS_MS = 60
var roproTradeListFillRunning = false

function roproWait(milliseconds) {
	return new Promise(function(resolve) {
		setTimeout(resolve, milliseconds)
	})
}

function roproLoadedTradeRowIds() {
	var loaded = {}
	var rows = document.getElementsByClassName('trade-row')
	for (var i = 0; i < rows.length; i++) {
		try {
			var rowProps = roproFindReactProps(rows[i], roproIsTradeRowProps, 8)
			if (rowProps == null) {
				continue
			}
			var rowTradeId = roproParsePositiveInt(rowProps.trade.id)
			if (rowTradeId != null) {
				loaded[rowTradeId] = true
			}
		} catch (e) {}
	}
	return loaded
}

function roproTradeIdsWithoutRow(wantedIds) {
	var loaded = roproLoadedTradeRowIds()
	var missing = []
	for (var i = 0; i < wantedIds.length; i++) {
		if (loaded[wantedIds[i]] !== true) {
			missing.push(wantedIds[i])
		}
	}
	return missing
}

function roproWatchTradeListStatus() {
	var watcher = {rateLimited: false, observer: null}
	try {
		watcher.observer = new PerformanceObserver(function(entryList) {
			var entries = entryList.getEntries()
			for (var i = 0; i < entries.length; i++) {
				if (String(entries[i].name).indexOf('/v1/trades/') >= 0 && entries[i].responseStatus === 429) {
					watcher.rateLimited = true
				}
			}
		})
		watcher.observer.observe({type: 'resource', buffered: false})
	} catch (e) {
		watcher.observer = null
	}
	return watcher
}

function roproStopTradeListStatusWatch(watcher) {
	if (watcher == null || watcher.observer == null) {
		return
	}
	try {
		watcher.observer.disconnect()
	} catch (e) {}
	watcher.observer = null
}

function roproReportTradeListFill(requestId, outcome, pages, missing) {
	document.dispatchEvent(new CustomEvent('roproTradeListFillDone', {
		detail: {
			requestId: requestId,
			outcome: outcome,
			pages: pages,
			missing: missing
		}
	}))
}

async function roproFillTradeListForFilter(requestId, wantedIds, maxPages) {
	var loadNextPage = roproFindTradeListNextPageLoader()
	if (loadNextPage == null) {
		roproPageError("ERR-PG-5192", "trade_list_next_page_loader_miss", new Error("No next page loader in the trades list component"))
		roproReportTradeListFill(requestId, "anchor_miss", 0, roproTradeIdsWithoutRow(wantedIds))
		return
	}
	var watcher = roproWatchTradeListStatus()
	var pages = 0
	var retried = false
	try {
		while (pages < maxPages) {
			if (roproTradeIdsWithoutRow(wantedIds).length === 0) {
				roproReportTradeListFill(requestId, "covered", pages, [])
				return
			}
			if (watcher.rateLimited) {
				roproReportTradeListFill(requestId, "rate_limited", pages, roproTradeIdsWithoutRow(wantedIds))
				return
			}
			var items = null
			try {
				items = await loadNextPage()
			} catch (loadError) {
				await roproWait(ROPRO_TRADE_FILL_STATUS_MS)
				roproPageError("ERR-PG-5193", "trade_list_fill_page_failed", loadError)
				roproReportTradeListFill(requestId, watcher.rateLimited ? "rate_limited" : "failed", pages, roproTradeIdsWithoutRow(wantedIds))
				return
			}
			if (!Array.isArray(items) || items.length === 0) {
				if (retried) {
					roproReportTradeListFill(requestId, "exhausted", pages, roproTradeIdsWithoutRow(wantedIds))
					return
				}
				retried = true
				await roproWait(ROPRO_TRADE_FILL_RETRY_MS)
				continue
			}
			retried = false
			pages += 1
			await roproWait(ROPRO_TRADE_FILL_PAGE_GAP_MS)
		}
		roproReportTradeListFill(requestId, "capped", pages, roproTradeIdsWithoutRow(wantedIds))
	} finally {
		roproStopTradeListStatusWatch(watcher)
	}
}

document.addEventListener('fillTradeListForFilter', function(event) {
	var detail = event != null ? event.detail : null
	var requestId = detail != null && typeof detail.requestId == "string" ? detail.requestId.slice(0, 64) : ""
	if (roproTradeListFillRunning) {
		roproReportTradeListFill(requestId, "failed", 0, [])
		return
	}
	var rawIds = detail != null && Array.isArray(detail.tradeIds) ? detail.tradeIds : null
	if (rawIds == null) {
		roproPageError("ERR-PG-5192", "trade_list_fill_ids_invalid", new Error("Trade list fill got no trade id list"))
		roproReportTradeListFill(requestId, "anchor_miss", 0, [])
		return
	}
	var wantedIds = []
	for (var i = 0; i < rawIds.length && wantedIds.length < ROPRO_TRADE_FILL_MAX_IDS; i++) {
		var wantedId = roproParsePositiveInt(rawIds[i])
		if (wantedId != null) {
			wantedIds.push(wantedId)
		}
	}
	var maxPages = roproParsePositiveInt(detail.maxPages)
	if (maxPages == null || maxPages > ROPRO_TRADE_FILL_MAX_PAGES) {
		maxPages = ROPRO_TRADE_FILL_MAX_PAGES
	}
	roproTradeListFillRunning = true
	roproFillTradeListForFilter(requestId, wantedIds, maxPages).catch(function(fillError) {
		roproPageError("ERR-PG-5193", "trade_list_fill_failed", fillError)
		roproReportTradeListFill(requestId, "failed", 0, [])
	}).then(function() {
		roproTradeListFillRunning = false
	})
})

function roproSafeTradeText(value) {
	if (typeof value != "string") {
		return ""
	}
	return stripTags(value).slice(0, 64)
}

function roproSafeTradeDate(value) {
	if (typeof value != "string" || value.length > 40) {
		return null
	}
	var parsed = Date.parse(value)
	return Number.isFinite(parsed) ? value : null
}

function roproFindTradeRowOnClick() {
	var rows = document.getElementsByClassName('trade-row')
	for (var i = 0; i < rows.length; i++) {
		var rowProps = roproFindReactProps(rows[i], roproIsTradeRowProps, 8)
		if (rowProps != null) {
			return rowProps.onClick
		}
	}
	return null
}

document.addEventListener('openTradeInList', function(event) {
	try {
		var detail = event != null ? event.detail : null
		var trade = detail != null && detail.trade != null && typeof detail.trade == "object" ? detail.trade : null
		var tradeId = trade != null ? roproParsePositiveInt(trade.id) : null
		var partnerId = trade != null && trade.user != null && typeof trade.user == "object" ? roproParsePositiveInt(trade.user.id) : null
		if (tradeId == null || partnerId == null) {
			roproPageError("ERR-PG-5194", "trade_open_detail_invalid", new Error("Open trade got no trade id or no partner id"))
			return
		}
		var openTrade = roproFindTradeRowOnClick()
		if (openTrade == null) {
			roproPageError("ERR-PG-5194", "trade_row_open_handler_miss", new Error("No trade row on the page carries an open handler"))
			return
		}
		openTrade({
			id: tradeId,
			user: {
				id: partnerId,
				name: roproSafeTradeText(trade.user.name),
				displayName: roproSafeTradeText(trade.user.displayName),
				nameForDisplay: roproSafeTradeText(trade.user.nameForDisplay)
			},
			created: roproSafeTradeDate(trade.created),
			expiration: roproSafeTradeDate(trade.expiration),
			isActive: trade.isActive === true,
			status: roproSafeApiWord(trade.status),
			tradeStatusType: roproSafeApiWord(trade.tradeStatusType)
		})
	} catch (e) {
		roproPageError("ERR-PG-5194", "trade_open_failed", e)
	}
})

function roproTradeOfferRobuxFromInput(offer) {
	if (offer == null || typeof offer.querySelector !== "function") {
		return null
	}
	var robuxInput = offer.querySelector('input[name="robux"]')
	if (robuxInput == null) {
		return null
	}
	var typedRobux = String(robuxInput.value == null ? "" : robuxInput.value).replace(/[^0-9]/g, "")
	if (typedRobux.length === 0) {
		return 0
	}
	var parsedRobux = parseInt(typedRobux, 10)
	return Number.isFinite(parsedRobux) && parsedRobux >= 0 ? parsedRobux : 0
}

document.addEventListener('stampTradeOffers', function() {
	var offers = []
	var detailOffers = document.getElementsByClassName('trade-list-detail-offer')
	for (var detailIndex = 0; detailIndex < detailOffers.length; detailIndex++) {
		offers.push(detailOffers[detailIndex])
	}
	var windowOffers = document.getElementsByClassName('trade-request-window-offer')
	for (var windowIndex = 0; windowIndex < windowOffers.length; windowIndex++) {
		offers.push(windowOffers[windowIndex])
	}
	for (var i = 0; i < offers.length; i++) {
		try {
			var offerRobux = roproTradeOfferRobuxFromInput(offers[i])
			if (offerRobux == null) {
				var offerProps = roproFindReactProps(offers[i], roproIsTradeOfferProps, 8)
				if (offerProps == null) {
					offers[i].removeAttribute('data-ropro-offer-robux')
					roproPageError("ERR-PG-5188", "trade_offer_props_miss", new Error("No offer props above trade offer " + i))
					continue
				}
				offerRobux = offerProps.offer.robux === null ? 0 : Math.round(offerProps.offer.robux)
			}
			if (!Number.isFinite(offerRobux) || offerRobux < 0) {
				offerRobux = 0
			}
			offers[i].setAttribute('data-ropro-offer-robux', String(offerRobux))
		} catch (e) {
			roproPageError("ERR-PG-5188", "trade_offer_robux_stamp_failed", e)
		}
	}
})
