var url_matches = [
	"/trades*",
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var cursor = ""
var tradeType = "inbound"
var loaded = false
var currentlyLoading = false
var tradeValues = {}
var tradesArray = []
var myUsername = ""
var numLoaded = 0

function fetchTradeRows() {
	document.dispatchEvent(new CustomEvent('fetchTradeRows', {detail: {tradeTimeDisplay: !!tradeAge}}));
}

function fetchUsername() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetUsername"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function getLocalStorage(key) {
  return roproApiAdapter.getLocalStorage(key);
}

function setLocalStorage(key, value) {
  return roproApiAdapter.setLocalStorage(key, value);
}

function fetchTrade(tradeId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "DoCacheTrade", tradeId: parseInt(tradeId)}, function(data) {
			if (Array.isArray(data) && data.length === 2 && data[0] != null && typeof data[0] === "object") {
				resolve(data[0])
				return
			}
			resolve(null)
		})
	})
}

function fetchCachedTrade(tradeId, cachedTrades) {
	return new Promise(resolve => {
		resolve(cachedTrades[tradeId])
	})
}

function fetchValues(trades) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_trade_preview_backend", {trades: trades, form: false}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function getValueHTML(theirValue, ourValue) {
	if (theirValue > ourValue) {
		color = "rgba(31, 255, 0, 0.2)"
	} else if (theirValue == ourValue) {
		color = "rgba(255, 255, 0, 0.2)"
	} else {
		color = "rgba(255, 0, 0, 0.2)"
	}
	ourValue = stripTags(addCommas(ourValue))
	theirValue = stripTags(addCommas(theirValue))
	valueHTML = `<span style="margin-top:25px;background-color:${color};padding-left:5px;padding-right:5px;font-size:18px;line-height:20px;" class="font-caption-body text-date-hint text trade-sent-date ng-binding" ng-bind="trade.created | date:'shortDate'"><img src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" style="width:16px;height:16px;display:inline-block;vertical-align:-3px;position:relative;left:-3px;margin-right:3px;background:transparent;border:0;box-shadow:none;">${ourValue}<hr style="padding:0px;margin:0px"><img src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" style="width:16px;height:16px;display:inline-block;vertical-align:-3px;position:relative;left:-3px;margin-right:3px;background:transparent;border:0;box-shadow:none;">${theirValue}</span>`
	return valueHTML
}

async function getTrades() {
	if (!tradePreviews || currentlyLoading) {
		return
	}
	var candidateTradeRows = document.querySelectorAll('.trade-row[tradeid]')
	tradeRows = []
	for (var candidateIndex = 0; candidateIndex < candidateTradeRows.length; candidateIndex++) {
		var candidateRow = candidateTradeRows[candidateIndex]
		if (!hasRoProMarker(candidateRow, 'preview-loaded', candidateRow.getAttribute("tradeid"))) {
			tradeRows.push(candidateRow)
		}
	}
	if (tradeRows.length == 0) {
		return
	}
	currentlyLoading = true
	try {
		trades = []
		cachedTradesTemp = await getLocalStorage("cachedTrades") || {}
		cachedTrades = await getLocalStorage("inboundsCache") || {}
		if (typeof cachedTrades == "undefined") {
			cachedTrades = {}
		}
		for (tradeId in cachedTradesTemp) {
			cachedTrades[tradeId] = cachedTradesTemp[tradeId]
		}
		for (var i = 0; i < tradeRows.length; i++) {
			tradeRow = tradeRows[i]
			if (tradeRow.hasAttribute("tradeid")) {
				if (parseInt(tradeRow.getAttribute("tradeid")) in cachedTrades) {
					trade = fetchCachedTrade(parseInt(tradeRow.getAttribute("tradeid")), cachedTrades)
					numLoaded++
				} else {
						trade = fetchTrade(tradeRow.getAttribute("tradeid"))
						numLoaded++
				}
				trades.push(trade)
				setRoProMarker(tradeRow, 'preview-loaded', tradeRow.getAttribute("tradeid"))
			}
		}
		var values = await Promise.all(trades)
		for (var i = 0; i < values.length; i++) {
			if (values[i] != null && !(values[i].id in cachedTrades)) {
				cachedTradesTemp[values[i].id] = values[i]
			}
		}
		if (values.length > 0) {
			await setLocalStorage("cachedTrades", cachedTradesTemp)
		}
		trades = {data:[]}
		trades.data = values
		var previewValues = await fetchValues(trades)
		if (roproApiAdapter.isVerificationRequired(previewValues)) {
			showTradePageVerificationNotice()
			return
		}
		if (previewValues == null || typeof previewValues !== "object") {
			return
		}
		tradeValues = previewValues
		var normalizedUsername = String(myUsername == null ? "" : myUsername).trim().toLowerCase()
		var tradePreviewSideMissLogged = false
		for (var key in tradeValues) {
			var tradeRowKey = String(key)
			if (!/^\d+$/.test(tradeRowKey)) {
				continue
			}
			tradeRow = document.querySelector('.trade-row[tradeid="' + tradeRowKey + '"]')
			if (tradeRow == null) {
				continue
			}
			trade = tradeValues[key]
			var offerKeys = trade != null && trade[0] != null ? Object.keys(trade[0]) : []
			if (offerKeys.length < 2) {
				continue
			}
			var myOfferIndex = -1
			for (var offerKeyIndex = 0; offerKeyIndex < offerKeys.length; offerKeyIndex++) {
				if (offerKeys[offerKeyIndex].toLowerCase() === normalizedUsername) {
					myOfferIndex = offerKeyIndex
					break
				}
			}
			if (normalizedUsername.length === 0 || myOfferIndex === -1) {
				if (!tradePreviewSideMissLogged) {
					tradePreviewSideMissLogged = true
					catchAndLog("ERR-PG-5199", "trade_preview_side_unresolved")(new Error("Signed-in username matches neither offer key"))
				}
				continue
			}
			value0 = trade[0][offerKeys[myOfferIndex === 0 ? 1 : 0]]
			value1 = trade[0][offerKeys[myOfferIndex]]
			var rowDetails = tradeRow.getElementsByClassName('trade-row-details')[0]
			var valueHost = rowDetails != null ? rowDetails.getElementsByTagName('div')[0] : null
			if (valueHost == null) {
				continue
			}
			valueDiv = document.createElement("div")
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			valueDiv.innerHTML += getValueHTML(value0, value1)
			valueHost.appendChild(valueDiv)
		}
	} finally {
		currentlyLoading = false
	}
}

var tradePreviewActiveTabName = getActiveTradeTab()

function resetTradePreviewState(tabName) {
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'tradePreviews',
		element: 'trade_tab_' + tabName.toLowerCase(),
		tag: 'BUTTON',
		text: tabName,
		page: location.pathname
	});
	numLoaded = 0
	cursor = ""
	tradeType = tabName.toLowerCase()
	tradeValues = {}
	currentlyLoading = false
	tradesArray = []
	if (tradePreviews) {
		getTrades()
	}
}

var tradePreviews = false
var tradeAge = false

async function doMain() {
	tradePreviews = await fetchSetting("tradePreviews")
	tradeAge = await fetchSetting("tradeAge")
	if (tradePreviews) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradePreviews', page: location.pathname });
	if (tradeAge) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeAge', page: location.pathname });
	if (tradePreviews || tradeAge) {
		setTimeout(function() {
			setInterval(async function() {
				if (document.getElementById('trade-row-scroll-container') != null) {
					var currentTradeTabName = getActiveTradeTab()
					if (currentTradeTabName !== tradePreviewActiveTabName) {
						tradePreviewActiveTabName = currentTradeTabName
						resetTradePreviewState(currentTradeTabName)
					}
					fetchTradeRows()
					if (tradePreviews) {
						getTrades()
					}
				} else {
					tradesArray = []
					tradeValues = {}
					cursor = ""
				}
			}, 200)
		}, 100)
		myUsername = await fetchUsername()
	}
}
doMain().catch(catchAndLog("ERR-PG-5176", "trade_preview_bootstrap"))
