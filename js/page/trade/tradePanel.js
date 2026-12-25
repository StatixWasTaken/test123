var currentInfoCard = null
var currentInfoCardOverlay = null
var currentInfoButton = null
var windowItems = {}
function closeCurrentInfoCard() {
	if (currentInfoCardOverlay != null) {
		currentInfoCardOverlay.remove()
		currentInfoCardOverlay = null
	}
	if (currentInfoCard != null) {
		currentInfoCard.remove()
		currentInfoCard = null
	}
	currentInfoButton = null
}

function closeTradePanelModal() {
	var tradePanelModal = document.getElementById('tradePanelModal')
	if (tradePanelModal != null && tradePanelModal.parentNode != null) {
		tradePanelModal.parentNode.remove()
	}
}

function openTradeUpgradeModal(gateInfo, options, noticeOptions) {
	if (!isTradeVisualGateUpsellEligible(gateInfo)) {
		showTradeVisualGateIssue(gateInfo, noticeOptions)
		return
	}

	function isAllowedUpgradeHost(hostname) {
		if (typeof hostname !== "string") {
			return false
		}
		hostname = hostname.toLowerCase()
		return hostname === "ropro.io"
	}

	function isAllowedUpgradePath(pathname) {
		var normalizedPath = typeof pathname === "string" ? pathname : "/"
		return (
			normalizedPath === "/" ||
			normalizedPath === "/upgrade" ||
			normalizedPath === "/terms" ||
			normalizedPath.indexOf("/dances/") === 0 ||
			normalizedPath.indexOf("/render/") === 0
		)
	}

	function normalizeUpgradeUrl(rawUrl) {
		var safeFallback = "https://ropro.io#plus"
		var normalizedRaw = typeof rawUrl === "string" ? rawUrl : ""
		if (
			typeof roproApiAdapter !== "undefined" &&
			roproApiAdapter != null &&
			typeof roproApiAdapter.getSafeUpgradeUrl === "function"
		) {
			var adapterSafeHref = roproApiAdapter.getSafeUpgradeUrl(normalizedRaw)
			if (adapterSafeHref != null) {
				return adapterSafeHref
			}
		}

		if (normalizedRaw.length === 0) {
			return safeFallback
		}
		try {
			var parsedUpgradeUrl = new URL(normalizedRaw, safeFallback)
			if (
				parsedUpgradeUrl.protocol !== "https:" ||
				!isAllowedUpgradeHost(parsedUpgradeUrl.hostname) ||
				!isAllowedUpgradePath(parsedUpgradeUrl.pathname)
			) {
				return safeFallback
			}
			if (!parsedUpgradeUrl.hash || parsedUpgradeUrl.hash === "#") {
				parsedUpgradeUrl.hash = ""
			}
			return parsedUpgradeUrl.href
		} catch (e) {
			return safeFallback
		}
	}

	var config = typeof options === "object" && options != null ? options : {}
	closeTradePanelModal()
	if (window.RoProUpgradeModal != null && typeof window.RoProUpgradeModal.open === "function") {
		var upgradeModal = window.RoProUpgradeModal.open(config)
		if (upgradeModal != null) {
			upgradeModal.style.zIndex = "100100"
		}
		return
	}
	var fallbackHref = "https://ropro.io#plus"
	if (typeof config.ctaHref === "string" && config.ctaHref.length > 0) {
		fallbackHref = config.ctaHref
	}
	if (typeof roproApiAdapter !== "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeUpgradeUrl === "function") {
		fallbackHref = roproApiAdapter.getSafeUpgradeUrl(fallbackHref) || "https://ropro.io#plus"
	}
	fallbackHref = normalizeUpgradeUrl(fallbackHref)
		if (typeof roproApiAdapter !== "undefined" && roproApiAdapter != null && typeof roproApiAdapter.openSafeUrl === "function") {
			if (roproApiAdapter.openSafeUrl(fallbackHref, "_blank", "noopener,noreferrer")) {
				return
			}
		}
		// eslint-disable-next-line no-script-url -- string literal "javascript:" in safety guard that blocks script URLs
		if (typeof fallbackHref === "string" && fallbackHref.indexOf("javascript:") !== 0) {
			window.open(fallbackHref, "_blank", "noopener,noreferrer")
		}
	}

function openMoreTradePanelUpgradeModal() {
	openTradeUpgradeModal(moreTradePanelVisualGateState, {
		tier: "rex",
		contextLabel: 'RoPro Trade Panel',
		subtitleText: 'These advanced Trade Panel automation actions are available on RoPro Rex.',
		featureLabel: 'RoPro Rex Trade Panel automation actions',
		benefits: [
			'Decline inbound and outbound losses by threshold',
			'Decline invalid and projected inbound trades',
			'Filter trades by item from the Trade Panel',
			'Bulk trade management tools from RoPro'
		],
		ctaLabel: 'Upgrade',
		ctaHref: "https://ropro.io#rex",
		footerText: 'Find a full list in RoPro settings.'
	})
}

function isTradeVisualGateAllowed(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateAllowed === "function"
	) {
		return roproApiAdapter.isVisualGateAllowed(gateInfo)
	}
	return gateInfo != null && typeof gateInfo === "object" && gateInfo.allowed === true
}

function isTradeVisualGateUpsellEligible(gateInfo) {
	return roproApiAdapter.isVisualGateUpsellEligible(gateInfo)
}

function shouldShowTradeVisualGateLock(gateInfo) {
	if (gateInfo == null || typeof gateInfo !== "object") {
		return false
	}
	if (gateInfo.allowed === true || gateInfo.settingEnabled === false) {
		return false
	}
	return isTradeVisualGateUpsellEligible(gateInfo)
}

function shouldShowTradePanelLaunchUpsell() {
	return shouldShowTradeVisualGateLock(tradePanelVisualGateState)
}

async function fetchTradeVisualGateState(gateKey) {
	if (
		typeof roproApiAdapter === "undefined" ||
		roproApiAdapter == null ||
		typeof roproApiAdapter.getVisualGatePromise !== "function"
	) {
		return null
	}
	try {
		var gate = await roproApiAdapter.getVisualGatePromise(gateKey)
		if (gate != null && typeof gate === "object") {
			return gate
		}
	} catch (e) { catchAndLog("ERR-PG-5115", "fetch_trade_visual_gate")(e); }
	return null
}

async function refreshMoreTradePanelGateState() {
	var gate = await fetchTradeVisualGateState("moreTradePanel")
	if (gate != null && typeof gate === "object") {
		moreTradePanelVisualGateState = gate
	}
	return moreTradePanelVisualGateState
}

function showTradeVisualGateIssue(gateInfo, noticeOptions) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.notifyVisualGateIssue === "function"
	) {
		roproApiAdapter.notifyVisualGateIssue(gateInfo, Object.assign({
			contextLabel: "Trade Panel",
			contextKey: "trade_panel"
		}, noticeOptions))
	}
}

function openTradePanelLaunchUpgradeModal() {
	var gateInfo = tradePanelVisualGateState
	if (
		gateInfo != null &&
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.openUpgradeModalForVisualGate === "function"
	) {
		var modal = roproApiAdapter.openUpgradeModalForVisualGate(gateInfo, {
			modalId: "tradePanelLaunchUpgradeModal",
			fallbackTier: "plus",
			contextLabel: 'RoPro Trade Panel',
			featureLabel: 'Trade Panel access',
			subtitleText: 'Trade Panel is available on RoPro Plus and RoPro Rex.',
			benefits: [
				'Bulk inbound and outbound trade actions',
				'One-click decline/cancel workflows from /trades',
				'Faster trade-list management with panel controls',
				'Advanced Trade Panel automation on RoPro Rex'
			],
			ctaLabel: 'Upgrade to Plus',
			ctaHref: "https://ropro.io#plus",
			footerText: 'Find a full list in RoPro settings.'
		})
		if (modal != null) {
			modal.style.zIndex = "100100"
			return
		}
	}
	openTradeUpgradeModal(gateInfo, {
		tier: "plus",
		contextLabel: 'RoPro Trade Panel',
		subtitleText: 'Trade Panel is available on RoPro Plus and RoPro Rex.',
		featureLabel: 'Trade Panel access',
		benefits: [
			'Bulk inbound and outbound trade actions',
			'One-click decline/cancel workflows from /trades',
			'Faster trade-list management with panel controls',
			'Advanced Trade Panel automation on RoPro Rex'
		],
		ctaLabel: 'Upgrade to Plus',
		ctaHref: "https://ropro.io#plus",
		footerText: 'Find a full list in RoPro settings.'
	})
}

function requestTradeListReload(tabName) {
	var tab = typeof tabName === "string" && tabName.length > 0 ? tabName : getActiveTradeTab()
	clearTradeItemFilter()
	firstLoad = true
	if (suspectedBotBadges) {
		clearTradeBotSuspectedTierCaches()
	}
	document.dispatchEvent(new CustomEvent('refreshTradeList', {detail: {tab: tab}}))
	if (typeof RoProBreadcrumb !== "undefined" && RoProBreadcrumb != null) {
		RoProBreadcrumb.log('feature', 'refresh', {
			feature: 'tradePanel',
			tab: tab,
			page: location.pathname
		})
	}
}

function refreshTradeRowsAndCloseTradePanel(tabName) {
	try {
		requestTradeListReload(tabName)
	} finally {
		closeTradePanelModal()
	}
}

function getCurrentTradeTabId() {
	return "tab-" + getActiveTradeTab()
}

function refreshCurrentTradeTab() {
	requestTradeListReload(getActiveTradeTab())
}

var roproInfoButtonHandlers = new WeakMap()
var roproInfoButtonDelegateInstalled = false

function installRoProInfoButtonDelegate() {
	if (roproInfoButtonDelegateInstalled) {
		return
	}
	roproInfoButtonDelegateInstalled = true
	document.addEventListener('click', function(e) {
		var icon = e.target != null && typeof e.target.closest === "function" ? e.target.closest('.infocardbutton') : null
		if (icon == null) {
			return
		}
		var infoButtonWrapper = icon.parentElement
		var handler = infoButtonWrapper != null ? roproInfoButtonHandlers.get(infoButtonWrapper) : null
		if (handler == null) {
			return
		}
		e.preventDefault()
		e.stopPropagation()
		handler.call(infoButtonWrapper, e)
	}, true)
}

async function addInfoCard(item, id, isBundle) {
	thumbnailContainer = item.getElementsByClassName("item-card-thumb-container")[0]
	infoButton = document.createElement("div")
	infoButton.setAttribute("data-ropro-card-line", "info")
	infoButton.setAttribute('style', 'cursor:pointer;')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	infoButton.innerHTML = `<span style="transform:scale(0.8);top:4px;bottom:initial;left:4px;z-index:10000;" class="limited-icon-container tooltip-pastnames infocardbutton" data-toggle="tooltip" title="" data-original-title="${'RoPro Item Info Card'}"><img class="infocardicon" src="${chrome.runtime.getURL('/images/chart_icon.svg')}" style="width:28px;filter:invert(0.7);"></span></span>`
	thumbnailContainer.appendChild(infoButton)
	var onInfoButtonClick = function(e){
		e.preventDefault()
		e.stopPropagation()
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'itemInfoCard',
			element: 'info_card_toggle',
			tag: 'DIV',
			page: location.pathname
		});
		if (this == currentInfoButton) {
			closeCurrentInfoCard()
			return
		}
		closeCurrentInfoCard()
		currentInfoButton = this

		var normalizedAssetId = parseInt(id)
		if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
			return
		}
		var chartTarget = "item_card_graph_" + normalizedAssetId + "_" + new Date().getTime()
		var infoCardHTML = `<div uib-popover-template-popup="" uib-title="" class="dark-theme tradeinfocard popover ng-scope ng-isolate-scope bottom people-info-card-container card-with-game fade in" tooltip-animation-class="fade" uib-tooltip-classes="" ng-class="{ in: isOpen }" style="display:block;position:relative;filter: drop-shadow(rgb(0, 0, 0) 0px 0px 2px); width:950px; min-width:950px; min-height:420px; max-height:calc(100vh - 24px); overflow:auto;">
			<button type="button" aria-label="${'Close item info card'}" class="btn-control-sm ropro-trade-infocard-close-inline" style="position:absolute;top:4px;right:10px;z-index:12;background:rgba(20,22,26,0.95);color:#fff;border:1px solid rgba(255,255,255,0.45);border-radius:8px;width:28px;height:28px;line-height:26px;padding:0;font-weight:700;font-size:21px;">×</button>
			<div style="left:0px;top:0px;width:100%;height:100%;background-color:#393b3d;" class="arrow item-card-loading">${buildRoProLoader({id: "itemCardLoading", className: "ropro-branded-loader-fill", style: "width:100%; height:100%; visibility: initial !important;"})}</div>
			<div style="left:467px;transform:scale(2);top:-10px;" class="arrow"></div>
			<div class="popover-inner" style="width:950px;height:320px;">
				<div style="float:left;"><h3 style="width:300px;padding-top:5px;padding-left:10px;padding-bottom:5px;transform:scale(1);"><div class="border-bottom item-name-container">
					<a href="https://www.roblox.com/catalog/${normalizedAssetId}/" target="_blank"><h3 class="item-card-name">---</h3></a>
					<div><span class="text-label">By <a href="" class="text-name item-card-creator">---</a></span></div>
				</div></h3><iframe class="item-card-iframe" style="float:left;border:none;width:290px;margin-left:8.5px;height:245px;border-radius:7px;background-color:#232527;" src="https://ropro.io/render/index.php?background=preview" scrolling="no"></iframe></div>
				<form class="item-graph-form" style="display:none;" action="${roproApiAdapter.buildItemGraphUrl()}" method="post" target="${chartTarget}">
					<input class="item-sales-data" name="salesData" value=''>
					<input class="input-submit" type="submit">
				</form>
				<div class="ropro-item-card-graph-shell" style="position:relative;display:inline-block;width:466px;height:307px;vertical-align:top;">
					${buildRoProLoader({id: "itemGraphLoading", className: "ropro-branded-loader-fill", style: "visibility: initial !important;position:absolute;left:7px;top:7px;width:452px;height:300px;z-index:1;"})}
					<iframe loaded='false' name="${chartTarget}" onload="if (this.getAttribute('loaded') == 'true') { var loader = this.parentNode.querySelector('#itemGraphLoading'); if (loader != null) { loader.remove(); } }" class="item-card-graph" style="display:block;border:none;width:452px;height:300px;border-radius:10px;margin-left:7px;margin-right:7px;margin-top:7px;background-color:#232527;" src="" scrolling="no"></iframe>
				</div>
				<div style="margin-left:-1.5px;width:100%;height:340px;background-color:#232527;border-radius:6px;float:right;width:173px;height:406px;margin-right:10px;margin-top:7px;"><div style="padding:5px;padding-left:10px;padding-right:10px;"><h5 style="font-weight:bold;font-size:20px;text-align:center;padding-bottom:0px;border-bottom:1px solid white;">${'Recent Sales'}</h5><p style="font-weight:bold;font-size:10px;text-align:center;padding:0px;padding-bottom:0px;padding-top:4px;">${'Detected by ropro.io'}</p></div>
				<ul style="width:100%;height:340px;background-color:#232527;overflow-y:auto;overflow-x:hidden;" id="recentSalesList">
				</ul></div><div class="popover-inner" style="width:768px;height:100px;">
				<div style="float:left;width:100%;height:100%;padding:10px;padding-top:0px;margin-top:0px;padding-bottom:0px;"><div style="width:100%;height:100%;background-color:#232527;border-radius:6px;display:flex;"><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Best Price'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-bestprice">---</b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Average Price'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-rap">---</b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Monthly Trend'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="item-card-price-trend-icon" style="color:#7FD60D;font-weight:700;display:inline-block;width:14px;text-align:center;">▲</span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-price-trend"><p style="font-size:11px;display:inline-block;margin-left:5px;"> ${'This Month'}</p></b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Acronym'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-acronym">AKoTN</b>
													</div></div></div></div>
			</div></div><div class="popover-inner" style="width:100px;height:100px;">		
			</div>
			
			</div>`
		var overlay = document.createElement('div')
		overlay.className = 'ropro-trade-infocard-overlay'
		overlay.style.position = 'fixed'
		overlay.style.inset = '0'
		overlay.style.zIndex = '100101'
		overlay.style.backgroundColor = 'rgba(0,0,0,0.66)'
		overlay.style.display = 'flex'
		overlay.style.alignItems = 'center'
		overlay.style.justifyContent = 'center'
		overlay.style.padding = '12px'
		overlay.style.overflow = 'auto'
		var infoCard = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		infoCard.innerHTML = infoCardHTML
		var infoCardRoot = infoCard.childNodes[0]
		if (infoCardRoot != null && infoCardRoot.style != null) {
			infoCardRoot.style.margin = '0 auto'
		}
		if (infoCardRoot != null) {
			var infoCardNameContainer = infoCardRoot.getElementsByClassName('item-name-container')[0]
			if (infoCardNameContainer != null) {
				var infoCardNameAnchor = infoCardNameContainer.getElementsByTagName('a')[0]
				if (infoCardNameAnchor != null) {
					var infoCardRobloxUrl = buildRobloxItemUrl(id, isBundle === true)
					if (infoCardRobloxUrl != null) {
						infoCardNameAnchor.href = infoCardRobloxUrl
					}
				}
			}
		}
		var inlineClose = infoCardRoot != null ? infoCardRoot.getElementsByClassName('ropro-trade-infocard-close-inline')[0] : null
		if (inlineClose != null) {
			inlineClose.addEventListener('click', function(clickEvent) {
				clickEvent.preventDefault()
				clickEvent.stopPropagation()
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'itemInfoCard',
					element: 'info_card_close_inline',
					tag: 'BUTTON',
					text: 'Close',
					page: location.pathname
				});
				closeCurrentInfoCard()
			})
		}
		overlay.addEventListener('click', function(clickEvent) {
			if (infoCardRoot == null || !infoCardRoot.contains(clickEvent.target)) {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'itemInfoCard',
					element: 'info_card_overlay_dismiss',
					tag: 'DIV',
					page: location.pathname
				});
				closeCurrentInfoCard()
			}
		})
		overlay.appendChild(infoCard)
		currentInfoCard = infoCard
		currentInfoCardOverlay = overlay
		document.body.appendChild(overlay)
		formatCard(normalizedAssetId, infoCard)
	}
	roproInfoButtonHandlers.set(infoButton, onInfoButtonClick)
	installRoProInfoButtonDelegate()
}


window.addEventListener('click', function(e){
	if (currentInfoCard != null && currentInfoButton != null && !currentInfoCard.contains(e.target) && !currentInfoButton.contains(e.target)) {
		closeCurrentInfoCard()
	}
})

window.addEventListener('keydown', function(e) {
	if (e.key !== 'Escape') {
		return
	}
	closeCurrentInfoCard()
	if (document.getElementById('tradePanelModal') != null) {
		closeTradePanelModal()
	}
})

window.addEventListener('resize', function() {
	var secondaryModal = document.getElementById('secondaryModal')
	if (secondaryModal != null) {
		scheduleSecondaryModalViewportLayout(secondaryModal)
	}
})

function formatTime(time) {
	timeSince = Math.round(new Date().getTime() - parseInt(time)) / 1000
	if (timeSince < 60) {
		period = Math.round(timeSince)
		timeString = period + 's'
	} else if (timeSince / 60 < 60) {
		period = Math.round(timeSince / 60)
		timeString = period + 'm'
	} else if (timeSince / 60 / 60 < 24) {
		period = Math.round(timeSince / 60 / 60)
		timeString = period + 'h'
	} else {
		period = Math.round(timeSince / 60 / 60 / 24)
		timeString = period + 'd'
	}
	return timeString
}

function parseDemandRating(json) {
	if (!json || json[17] == null) {
		return null
	}
	var demand = parseInt(json[17])
	if (isNaN(demand)) {
		return null
	}
	return demand + 1
}

function demandLabel(demand) {
	var demandEquivalence = {
		"0": 'Projected',
		"1": 'Terrible',
		"2": 'Low',
		"3": 'Normal',
		"4": 'High',
		"5": 'Amazing'
	}
	if (demand == null || !demandEquivalence.hasOwnProperty(demand.toString())) {
		return 'Not Assigned'
	}
	return demandEquivalence[demand.toString()]
}

function demandDisplayValue(demand) {
	if (demand == null || isNaN(demand)) {
		return 'N/A'
	}
	return parseFloat(demand).toFixed(1)
}

function getTradeItemValueForAggregation(item) {
	if (item == null || typeof item.getAttribute !== "function") {
		return 0
	}
	var value = parseInt(item.getAttribute("value"))
	if (!Number.isFinite(value) || value <= 0) {
		return 0
	}
	return value
}

function getTradeItemDemandForAggregation(item) {
	if (item == null || typeof item.getAttribute !== "function") {
		return 1
	}
	var demand = parseFloat(item.getAttribute("demand"))
	if (!Number.isFinite(demand) || demand < 1 || demand > 5) {
		return 1
	}
	return demand
}

function getTradeDemandDisplay(totalDemandWeighted, totalDemandValue) {
	if (!Number.isFinite(totalDemandWeighted) || !Number.isFinite(totalDemandValue) || totalDemandValue <= 0) {
		return 'N/A'
	}
	return (totalDemandWeighted / totalDemandValue).toFixed(1)
}

var tradeAnchorMissLogged = {}

function reportTradeAnchorMiss(operation, errorCode, selector) {
	if (tradeAnchorMissLogged[operation]) {
		return
	}
	tradeAnchorMissLogged[operation] = true
	if (typeof catchAndLog === "function") {
		catchAndLog(errorCode, operation)(new Error("anchor not found: " + selector))
	}
	if (typeof RoProBreadcrumb !== "undefined" && RoProBreadcrumb != null) {
		RoProBreadcrumb.log('selector', 'tradeAnchorMiss', {
			operation: operation,
			selector: selector,
			page: location.pathname
		})
	}
}

var TRADE_TOTAL_LINE_MARKER = "trade-total-line"

function isRoProOwnedRobuxLine(line) {
	if (line == null || typeof line.getElementsByClassName !== "function") {
		return true
	}
	if (hasRoProMarker(line, TRADE_TOTAL_LINE_MARKER)) {
		return true
	}
	return line.getElementsByClassName('ropro-rolimons-icon').length > 0 ||
		line.getElementsByClassName('rolimons-value').length > 0 ||
		line.getElementsByClassName('rolimons-demand').length > 0
}

function getRobloxRobuxLines(offer) {
	var robloxLines = []
	if (offer == null || typeof offer.getElementsByClassName !== "function") {
		return robloxLines
	}
	var lines = offer.getElementsByClassName('robux-line')
	for (var i = 0; i < lines.length; i++) {
		if (!isRoProOwnedRobuxLine(lines[i])) {
			robloxLines.push(lines[i])
		}
	}
	return robloxLines
}

function getRobloxTotalValueLine(offer) {
	var robloxLines = getRobloxRobuxLines(offer)
	if (robloxLines.length == 0) {
		return null
	}
	return robloxLines[robloxLines.length - 1]
}

function getRobloxOfferRobuxAmount(offer) {
	if (offer == null || typeof offer.getAttribute !== "function") {
		return null
	}
	var robuxAmount = parseInt(offer.getAttribute('data-ropro-offer-robux'))
	if (Number.isFinite(robuxAmount) && robuxAmount >= 0) {
		return robuxAmount
	}
	var robuxLines = getRobloxRobuxLines(offer)
	if (robuxLines.length > 1) {
		var amountNode = robuxLines[0].getElementsByClassName('robux-line-value')[0]
		if (amountNode != null) {
			var domAmount = parseInt(stripTags(String(amountNode.textContent || "")).replace(/[^0-9]/g, ""))
			if (Number.isFinite(domAmount) && domAmount >= 0) {
				return Math.round(domAmount / 0.7)
			}
		}
	}
	reportTradeAnchorMiss("trade_offer_robux_amount", "ERR-PG-5190", "[data-ropro-offer-robux]")
	return null
}

function buildTradeTotalLineHTML(lineClass, labelText, amountText) {
	return `<div style="margin-top:-10px;" class="robux-line ${lineClass}"> <span class="text-lead ng-binding" ng-bind="'Label.TotalValue' | translate">${labelText}</span> <span class="robux-line-amount"> <span style="position:relative;left:-8px;display:inline-block;width:18px;height:18px;vertical-align:middle;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')});background-position:2px 1px;background-size:72%;" class="ropro-rolimons-icon"></span><span class="text-robux-lg robux-line-value ropro-trade-total-amount ng-binding" style="font-size:22px;line-height:22px;">${amountText}</span> </span> </div>`
}

function appendDetachedTradeLine(target, html) {
	var holder = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	holder.innerHTML = html
	var appendedLine = null
	while (holder.firstChild != null) {
		var node = holder.firstChild
		target.appendChild(node)
		if (appendedLine == null && node.nodeType === 1) {
			appendedLine = node
		}
	}
	return appendedLine
}

function upsertTradeTotalLine(summary, lineClass, labelText, amountText) {
	var existingLine = summary.getElementsByClassName(lineClass)[0]
	if (existingLine != null) {
		var amountNode = existingLine.getElementsByClassName('ropro-trade-total-amount')[0]
		if (amountNode != null) {
			amountNode.textContent = amountText
		}
		return existingLine
	}
	var appendedLine = appendDetachedTradeLine(summary, buildTradeTotalLineHTML(lineClass, labelText, amountText))
	setRoProMarker(appendedLine, TRADE_TOTAL_LINE_MARKER)
	return appendedLine
}

function removeTradeTotalLines(offer) {
	if (offer == null || typeof offer.getElementsByClassName !== "function") {
		return
	}
	var totalLineClasses = ['ropro-trade-total-value', 'ropro-trade-total-demand']
	for (var classIndex = 0; classIndex < totalLineClasses.length; classIndex++) {
		var lines = offer.getElementsByClassName(totalLineClasses[classIndex])
		for (var lineIndex = lines.length - 1; lineIndex >= 0; lineIndex--) {
			lines[lineIndex].remove()
		}
	}
}

function formatItem(item, id, json, inWindow) {
	var normalizedCardId = normalizeTradeInstanceId(id)
	clearStaleTradeItemCardLines(item, normalizedCardId)
	if (item.getAttribute("data-ropro-formatted") !== "1") {
		thumbnailContainer = item.getElementsByClassName("item-card-thumb-container")[0]
		robuxNode = item.getElementsByClassName("item-card-price")[0]
		if (thumbnailContainer == null || robuxNode == null) {
			item.setAttribute("data-ropro-formatted", "1")
			item.setAttribute("data-ropro-formatted-id", normalizedCardId)
			reportTradeAnchorMiss("trade_item_card_anchor", "ERR-PG-5182", ".item-card-price")
			return
		}
		if (robuxNode.getElementsByTagName("span").length < 2) {
			item.setAttribute("data-ropro-formatted", "1")
			item.setAttribute("data-ropro-formatted-id", normalizedCardId)
			reportTradeAnchorMiss("trade_item_card_price_spans", "ERR-PG-5197", ".item-card-price span")
			return
		}
		if (inWindow) {
			robuxNode.setAttribute("style", "margin-top:-5px;margin-bottom:4px;")
		}
		valueNode = robuxNode.cloneNode(true)
		valueNode.setAttribute("data-ropro-card-line", "value")
		logoSpan = valueNode.getElementsByTagName("span")[0]
		valueSpan = valueNode.getElementsByTagName("span")[1]
		logoSpan.setAttribute("class", "ropro-rolimons-icon")
		logoSpan.setAttribute("style", `display:inline-block;width:16px;height:16px;vertical-align:middle;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')});background-position:5px 2px;background-size:60%;`)
		linkSpan = logoSpan.cloneNode(true)
		linkSpan.setAttribute("style", "display:inline-block;width:16px;height:16px;vertical-align:top;position:relative;top:-2px;background-repeat:no-repeat;background-color:transparent;background-image:none;background-position:5px 2px;background-size:60%;")
		var formatItemRolimonsUrl = buildRolimonsItemUrl(id, json[18] === 1) || ('https://www.rolimons.com/item/' + parseInt(id))
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		linkSpan.innerHTML += '<a target = "_blank" href = "' + formatItemRolimonsUrl + '"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" width="1em" height="1em" style="vertical-align: -0.125em;-ms-transform: rotate(360deg); -webkit-transform: rotate(360deg); transform: rotate(360deg);" preserveAspectRatio="xMidYMid meet" viewBox="0 0 24 24"><path class="linkpath" d="M10.586 13.414a1 1 0 0 1-1.414 1.414 5 5 0 0 1 0-7.07l3.535-3.536a5 5 0 0 1 7.071 7.071l-1.485 1.486a7.017 7.017 0 0 0-.405-2.424l.476-.476a3 3 0 1 0-4.243-4.243l-3.535 3.536a3 3 0 0 0 0 4.242zm2.828-4.242a1 1 0 0 1 1.414 0 5 5 0 0 1 0 7.07l-3.535 3.536a5 5 0 0 1-7.071-7.07l1.485-1.486c-.008.82.127 1.641.405 2.423l-.476.476a3 3 0 1 0 4.243 4.243l3.535-3.536a3 3 0 0 0 0-4.242 1 1 0 0 1 0-1.414z" fill="#fff"></path></svg></a>'
			if (tradeItemValue) {
				robuxNode.parentNode.appendChild(valueNode)
			}
			if (embeddedRolimonsItemLink && (!inWindow || isUserTradePath())) {
				valueNode.appendChild(linkSpan)
			}
		$(item).find(".linkpath").css("fill", $('body').css("color"))
		var rolimonsValue = parseInt(json[16])
		value = addCommas(rolimonsValue)
		demand = parseDemandRating(json)
		if (!Number.isFinite(rolimonsValue) || rolimonsValue <= 0) {
			value = stripTags(robuxNode.getElementsByTagName("span")[1].innerHTML)
		}
		demandInternal = demand == null ? 1.001 : demand
		demandEquivalence = {"1.001":'Not Assigned', "0":'Projected', "1":'Terrible', "2":'Low', "3":'Normal', "4":'High', "5":'Amazing'}
		demandTooltip = document.createElement("span")
		demandTooltip.setAttribute("style", "left:initial; right:4px; z-index:7;")
		demandTooltip.setAttribute("class", "demand-tooltip limited-icon-container ng-isolate-scope")
		demandTooltip.setAttribute("data-ropro-card-line", "demand")
		demandTooltip.setAttribute("uib-tooltip", "Demand: " + demandEquivalence[demandInternal.toString()])
		demandTooltip.setAttribute("title", "Demand: " + demandEquivalence[demandInternal.toString()])
		demandTooltip.setAttribute("tooltip-placement", "right")
		demandTooltip.setAttribute("tooltip-append-to-body", "true")
		demandTooltip.setAttribute("limited-icon", "")
		demandTooltip.setAttribute("layout-options", "userAsset.layoutOptions")
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		demandTooltip.innerHTML = '<div class="demand-tooltip-text" style="padding:3px;font-size:12px;font-weight:500;color:hsla(0,0%,100%,.7);"> ' + demandDisplayValue(demand) + ' </div><span class="limited-number-container ng-hide" ng-show="layoutOptions.isUnique"> <span class="font-caption-header">#</span> <span class="font-caption-header text-subheader limited-number ng-binding ng-hide" ng-show="layoutOptions.isLimitedNumberShown" ng-bind="layoutOptions.limitedNumber"></span> </span>'
		if (tradeItemDemand) {
			thumbnailContainer.appendChild(demandTooltip)
			enforceTradeSearchThumbnailLayering(thumbnailContainer)
		}
		item.setAttribute("value", stripTags(value.replace(",","").replace(",","").replace(",","").replace(",","")))
		if (itemInfoCard) {
			addInfoCard(item, id, json[18] === 1)
		}
		ensureTradeThumbnailRolimonsLink(item, id)
		if (demand == null) {
			item.removeAttribute("demand")
		} else {
			item.setAttribute("demand", demand)
		}
		valueSpan.textContent = stripTags(value);
		if (json[19] == 1) {
			setTimeout(function() {
				if (tradePageProjectedWarning && normalizeTradeInstanceId(item.getAttribute("data-ropro-formatted-id")) === normalizedCardId && normalizeTradeInstanceId(getIdFromCard(item, true)) === normalizedCardId) {
					projectedDisplay(item.getElementsByClassName('item-card-thumb-container')[0])
				}
			}, 500)
		}
		item.setAttribute("data-ropro-formatted", "1")
		item.setAttribute("data-ropro-formatted-id", normalizedCardId)
	}
	syncTradeThumbLoaderForItem(item)
}

function clearStaleTradeItemCardLines(item, id) {
	if (item == null || typeof item.getAttribute !== "function") {
		return false
	}
	var currentCardId = normalizeTradeInstanceId(id)
	var formattedCardId = normalizeTradeInstanceId(item.getAttribute("data-ropro-formatted-id"))
	if (currentCardId.length === 0 || formattedCardId.length === 0 || formattedCardId === currentCardId) {
		return false
	}
	var staleLines = item.querySelectorAll("[data-ropro-card-line]")
	for (var i = 0; i < staleLines.length; i++) {
		staleLines[i].remove()
	}
	item.removeAttribute("value")
	item.removeAttribute("demand")
	item.removeAttribute("data-ropro-formatted")
	item.removeAttribute("data-ropro-formatted-id")
	return true
}

function clearStaleTradeItemCards() {
	var clearedDetailCard = false
	var itemCards = document.getElementsByClassName("item-card-container")
	for (var cardIndex = 0; cardIndex < itemCards.length; cardIndex++) {
		var card = itemCards[cardIndex]
		if (clearStaleTradeItemCardLines(card, getIdFromCard(card, true)) && card.closest('.trade-list-detail-offer') != null) {
			clearedDetailCard = true
		}
	}
	return clearedDetailCard
}

function clearStaleTradeOfferItemFormatting(item, id) {
	if (item == null || typeof item.getAttribute !== "function") {
		return false
	}
	var normalizedTradeCardId = normalizeTradeInstanceId(id)
	if (normalizedTradeCardId.length === 0) {
		return false
	}
	var previousFormattedTradeCardId = normalizeTradeInstanceId(item.getAttribute("data-ropro-formatted-id"))
	if (item.getAttribute("data-ropro-formatted") !== "1" || previousFormattedTradeCardId === normalizedTradeCardId) {
		return false
	}
	var staleRobuxNode = item.getElementsByClassName('item-value')[0]
	if (staleRobuxNode != null) {
		while (staleRobuxNode.childNodes.length > 2) {
			staleRobuxNode.removeChild(staleRobuxNode.lastChild)
		}
	}
	var staleCardLines = item.querySelectorAll("[data-ropro-card-line]")
	for (var lineIndex = 0; lineIndex < staleCardLines.length; lineIndex++) {
		staleCardLines[lineIndex].remove()
	}
	refreshTradeOfferReusedCardThumbnail(item, normalizedTradeCardId)
	item.removeAttribute("data-ropro-formatted")
	item.removeAttribute("data-ropro-formatted-id")
	return true
}

function formatTradeItem(item, id, json, inWindow) {
	var normalizedTradeCardId = normalizeTradeInstanceId(id)
	clearStaleTradeOfferItemFormatting(item, normalizedTradeCardId)
	if (item.getAttribute("data-ropro-formatted") !== "1") {
		robuxNode = item.getElementsByClassName('item-value')[0]
		if (robuxNode == null || robuxNode.childNodes.length < 2) {
			item.setAttribute("data-ropro-formatted", "1")
			item.setAttribute("data-ropro-formatted-id", normalizedTradeCardId)
			reportTradeAnchorMiss("trade_offer_card_anchor", "ERR-PG-5182", ".item-value")
			return
		}
		logoSpan = robuxNode.childNodes[0].cloneNode(true)
		valueSpan = robuxNode.childNodes[1].cloneNode(true)
		logoSpan.setAttribute("class", "ropro-rolimons-icon")
		logoSpan.setAttribute("style", `margin-left:5px;display:inline-block;width:16px;height:16px;vertical-align:middle;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')});background-position:5px 2px;background-size:60%;`)
		linkSpan = logoSpan.cloneNode(true)
		linkSpan.setAttribute("style", "display:inline-block;width:16px;height:16px;vertical-align:top;position:relative;top:-2px;background-repeat:no-repeat;background-color:transparent;background-image:none;background-position:5px 2px;background-size:60%;")
		var formatTradeItemRolimonsUrl = buildRolimonsItemUrl(id, json[18] === 1) || ('https://www.rolimons.com/item/' + parseInt(id))
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		linkSpan.innerHTML += '<a style="margin-left:5px;" target = "_blank" href = "' + formatTradeItemRolimonsUrl + '"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" width="1em" height="1em" style="vertical-align: -0.125em;-ms-transform: rotate(360deg); -webkit-transform: rotate(360deg); transform: rotate(360deg);" preserveAspectRatio="xMidYMid meet" viewBox="0 0 24 24"><path class="linkpath" d="M10.586 13.414a1 1 0 0 1-1.414 1.414 5 5 0 0 1 0-7.07l3.535-3.536a5 5 0 0 1 7.071 7.071l-1.485 1.486a7.017 7.017 0 0 0-.405-2.424l.476-.476a3 3 0 1 0-4.243-4.243l-3.535 3.536a3 3 0 0 0 0 4.242zm2.828-4.242a1 1 0 0 1 1.414 0 5 5 0 0 1 0 7.07l-3.535 3.536a5 5 0 0 1-7.071-7.07l1.485-1.486c-.008.82.127 1.641.405 2.423l-.476.476a3 3 0 1 0 4.243 4.243l3.535-3.536a3 3 0 0 0 0-4.242 1 1 0 0 1 0-1.414z" fill="#fff"></path></svg></a>'
		var rolimonsValue = parseInt(json[16])
		value = addCommas(rolimonsValue)
		demand = parseDemandRating(json)
		if (!Number.isFinite(rolimonsValue) || rolimonsValue <= 0) {
			value = stripTags(robuxNode.getElementsByTagName("span")[1].innerHTML)
		}
		item.setAttribute("value", stripTags(value.replace(",","").replace(",","").replace(",","").replace(",","")))
		if (demand == null) {
			item.removeAttribute("demand")
		} else {
			item.setAttribute("demand", demand)
		}
			valueSpan.textContent = stripTags(value);
			robuxNode.appendChild(logoSpan)
			robuxNode.appendChild(valueSpan)
			if (embeddedRolimonsItemLink && (!inWindow || isUserTradePath())) {
				robuxNode.appendChild(linkSpan)
			}
			ensureTradeThumbnailRolimonsLink(item, id)
		$(item).find(".linkpath").css("fill", $('body').css("color"))
		if (json[19] == 1) {
			setTimeout(function() {
				if (tradePageProjectedWarning && normalizeTradeInstanceId(item.getAttribute("data-ropro-formatted-id")) === normalizedTradeCardId && normalizeTradeInstanceId(getIdFromTradeCard(item)) === normalizedTradeCardId) {
					projectedDisplay(item.getElementsByClassName('item-card-thumb-container')[0])
				}
			}, 500)
		}
		item.setAttribute("data-ropro-formatted", "1")
		item.setAttribute("data-ropro-formatted-id", normalizedTradeCardId)
	}
	syncTradeThumbLoaderForItem(item)
}

async function formatTrades(items) {
	if (items == null || typeof items.getElementsByClassName !== "function") {
		return 0
	}
	var itemCards = items.getElementsByClassName("item-card-container")
	var totalTradeValue = 0
	var totalTradeDemandWeighted = 0
	var totalDemandValue = 0
	for (var i = 0; i < itemCards.length; i++) {
		var item = itemCards[i]
		var value = getTradeItemValueForAggregation(item)
		var demand = getTradeItemDemandForAggregation(item)
		if (value <= 0) {
			continue
		}
		totalTradeValue += value
		if (demand != null) {
			totalTradeDemandWeighted += demand * value
			totalDemandValue += value
		}
	}
	var offerRobuxAmount = getRobloxOfferRobuxAmount(items)
	var totalTradeDemand = getTradeDemandDisplay(totalTradeDemandWeighted, totalDemandValue)
	var robuxLine = getRobloxTotalValueLine(items)
	var summary = (robuxLine == null || robuxLine.parentNode == null) ? null : robuxLine.parentNode
	if (summary == null) {
		reportTradeAnchorMiss("trade_offer_total_line", "ERR-PG-5177", ".robux-line")
	}
	if (offerRobuxAmount == null) {
		removeTradeTotalLines(items)
		return null
	}
	totalTradeValue += offerRobuxAmount
	if (summary == null) {
		return totalTradeValue
	}
	if (tradeValueCalculator) {
		upsertTradeTotalLine(summary, 'ropro-trade-total-value', 'Rolimons Value:', addCommas(parseInt(totalTradeValue)))
	}
	if (tradeDemandRatingCalculator) {
		upsertTradeTotalLine(summary, 'ropro-trade-total-demand', 'Demand Rating:', totalTradeDemand == 'N/A' ? 'N/A' : addCommas(totalTradeDemand) + '/5.0')
	}
	return totalTradeValue
}

function formatTradesWindow(items) {
		if (items == null || typeof items.getElementsByClassName !== "function") {
			return 0
		}
		var itemCards = items.getElementsByClassName("trade-request-item")
		var totalTradeValue = 0
		var totalTradeDemandWeighted = 0
		var totalDemandValue = 0
		if (items.getElementsByClassName('thumbnail-2d-container')[0] != undefined) {
			for (var i = 0; i < itemCards.length; i++) {
				var item = itemCards[i]
				if (item.getElementsByClassName('thumbnail-2d-container')[0] != undefined) {
					var value = getTradeItemValueForAggregation(item)
					var demand = getTradeItemDemandForAggregation(item)
					if (value <= 0) {
						continue
					}
					totalTradeValue += value
					if (demand != null) {
						totalTradeDemandWeighted += demand * value
						totalDemandValue += value
					}
				}
			}
		}
		var totalTradeDemand = getTradeDemandDisplay(totalTradeDemandWeighted, totalDemandValue)
		var offerRobuxAmount = getRobloxOfferRobuxAmount(items)
		if (offerRobuxAmount == null) {
			removeTradeTotalLines(items)
			return null
		}
		totalTradeValue += offerRobuxAmount
		var robuxLine = getRobloxTotalValueLine(items)
		if (robuxLine == null || robuxLine.parentNode == null) {
			reportTradeAnchorMiss("trade_window_total_line", "ERR-PG-5177", ".robux-line")
			return totalTradeValue
		}
		var robuxAmountNode = robuxLine.getElementsByClassName('robux-line-amount')[0]
		if (robuxAmountNode != null) {
			robuxAmountNode.setAttribute("style", "height:0px;")
		}
		var rolimonsValueLine = items.getElementsByClassName('rolimons-line-value')[0]
		var rolimonsDemandLine = items.getElementsByClassName('rolimons-line-demand')[0]
		var rolimonsLine = null
		if (tradeValueCalculator) {
			if (rolimonsValueLine == null) {
				rolimonsLine = robuxLine.cloneNode(true)
				rolimonsLine.setAttribute("style", "margin-top:-5px")
				// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
				rolimonsLine.innerHTML = `<span style="margin-top:-5px;" class="rolimons-value text-lead ng-binding">${'Rolimons Value:'}</span> <span class="robux-line-amount"> <span style="position:relative;left:-8px;display:inline-block;width:18px;height:18px;vertical-align:middle;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')});background-position:2px 1px;background-size:72%;" class="ropro-rolimons-icon"></span><span class="text-robux-lg rolimons-line-value robux-line-value ng-binding" style="font-size:22px;line-height:22px;">` + addCommas(parseInt(totalTradeValue)) + '</span> </span>'
				setRoProMarker(rolimonsLine, TRADE_TOTAL_LINE_MARKER)
				robuxLine.parentNode.appendChild(rolimonsLine)
			} else {
				rolimonsValueLine.textContent = addCommas(parseInt(totalTradeValue))
			}
		}
		if (tradeDemandRatingCalculator) {
			if (rolimonsDemandLine == null) {
				rolimonsLine = robuxLine.cloneNode(true)
				rolimonsLine.setAttribute("style", "margin-top:-5px")
				// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
				rolimonsLine.innerHTML = `<span style="margin-top:-5px;" class="rolimons-demand text-lead ng-binding">${'Demand Rating:'}</span> <span class="robux-line-amount"> <span style="position:relative;left:-8px;display:inline-block;width:18px;height:18px;vertical-align:middle;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL('/images/rolimons_logo_icon_blue.png')});background-position:2px 1px;background-size:72%;" class="ropro-rolimons-icon"></span><span class="text-robux-lg rolimons-line-demand robux-line-value ng-binding" style="font-size:22px;line-height:22px;">` + (totalTradeDemand == 'N/A' ? 'N/A' : addCommas(totalTradeDemand) + '/5.0') + `</span> </span>`
				setRoProMarker(rolimonsLine, TRADE_TOTAL_LINE_MARKER)
				robuxLine.parentNode.appendChild(rolimonsLine)
			} else {
				rolimonsDemandLine.textContent = totalTradeDemand == 'N/A' ? 'N/A' : totalTradeDemand + "/5.0"
			}
		}
		return totalTradeValue
}

function projectedDisplay(assetThumbnail) {
	if (typeof assetThumbnail != "undefined") {
		if (assetThumbnail.getElementsByClassName('ropro-projected-badge').length > 0) {
			return
		}
		var div = document.createElement('div')
		div.setAttribute("data-ropro-card-line", "projected")
		projectedHTML = `<span style="background:intial;background-color:initial;top:-2px;right:-2px;left:initial;bottom:initial;pointer-events:none;" class="limited-icon-container ng-isolate-scope ropro-projected-badge" uib-tooltip="Demand: Normal" title="${'Projected Item'}" tooltip-placement="top" tooltip-append-to-body="true" limited-icon="" layout-options="userAsset.layoutOptions"><img width="110" src="${chrome.runtime.getURL('/images/projected_icon.png')}"></span>`
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML += projectedHTML
		assetThumbnail.appendChild(div)
	}
}

function removeTradeDetailWinLossBadges() {
	var existingBadges = document.getElementsByClassName('ropro-trade-detail-winloss')
	for (var i = existingBadges.length - 1; i >= 0; i--) {
		existingBadges[i].remove()
	}
}

function removeTradeWindowTotalLines() {
	var windowTotalLines = document.querySelectorAll('.trade-request-window-offer [data-ropro-trade-total-line]')
	for (var lineIndex = windowTotalLines.length - 1; lineIndex >= 0; lineIndex--) {
		windowTotalLines[lineIndex].remove()
	}
	if (document.getElementById('winDiv') != null) {
		document.getElementById('winDiv').remove()
	}
}

function getWinLossPercentText(myValue, theirValue) {
	var normalizedMyValue = parseInt(myValue)
	var normalizedTheirValue = parseInt(theirValue)
	if (!Number.isFinite(normalizedMyValue) || !Number.isFinite(normalizedTheirValue)) {
		return "---"
	}
	if (normalizedMyValue <= 0 || normalizedTheirValue <= 0) {
		return "---"
	}
	var differencePercent = Math.abs(((normalizedMyValue - normalizedTheirValue) / normalizedMyValue) * 100)
	if (!Number.isFinite(differencePercent)) {
		return "---"
	}
	return parseFloat(differencePercent.toFixed(1)) + "%"
}

function isTradeItemPayloadUsable(itemJSON) {
	return itemJSON != null && typeof itemJSON === "object"
}

var tradeItemPayloadRetryAt = 0
var tradeItemPayloadFailureCount = 0
var tradeItemPayloadBackoffBaseMs = 5000
var tradeItemPayloadBackoffMaxMs = 60000

function isTradeItemPayloadFetchCoolingDown() {
	return Date.now() < tradeItemPayloadRetryAt
}

function noteTradeItemPayloadFailure(payload) {
	tradeItemPayloadFailureCount++
	var backoffMs = tradeItemPayloadBackoffBaseMs * Math.pow(2, tradeItemPayloadFailureCount - 1)
	if (backoffMs > tradeItemPayloadBackoffMaxMs) {
		backoffMs = tradeItemPayloadBackoffMaxMs
	}
	tradeItemPayloadRetryAt = Date.now() + backoffMs
	if (roproApiAdapter.isVerificationRequired(payload)) {
		showTradePageVerificationNotice()
		return
	}
	reportTradeAnchorMiss("trade_item_payload_unusable", "ERR-PG-5196", "ropro_trade_backend")
}

function noteTradeItemPayloadSuccess() {
	tradeItemPayloadFailureCount = 0
	tradeItemPayloadRetryAt = 0
	clearTradePageVerificationRequired()
}

function keepSubmittedTradeIds(tradeIds, loadedTrades, operation) {
	var submittedIds = {}
	for (var loadedIndex = 0; loadedIndex < loadedTrades.length; loadedIndex++) {
		var submittedId = parseInt(loadedTrades[loadedIndex].id)
		if (Number.isFinite(submittedId) && submittedId > 0) {
			submittedIds[String(submittedId)] = true
		}
	}
	var keptIds = []
	var droppedCount = 0
	for (var idIndex = 0; idIndex < tradeIds.length; idIndex++) {
		if (submittedIds[String(parseInt(tradeIds[idIndex]))] === true) {
			keptIds.push(tradeIds[idIndex])
		} else {
			droppedCount++
		}
	}
	if (droppedCount > 0) {
		reportTradeAnchorMiss(operation, "ERR-PG-5198", "trade id outside the submitted set")
	}
	return keptIds
}

var tradeDetailReadInFlight = false
var tradeWindowReadInFlight = false

async function checkTrade() {
	if (clearStaleTradeItemCards()) {
		var staleDetailOffers = document.getElementsByClassName('trade-list-detail-offer')
		for (var staleOfferIndex = 0; staleOfferIndex < staleDetailOffers.length; staleOfferIndex++) {
			removeTradeTotalLines(staleDetailOffers[staleOfferIndex])
		}
		removeTradeDetailWinLossBadges()
	}
	if (isTradeItemPayloadFetchCoolingDown() || tradeDetailReadInFlight) {
		return
	}
	tradeDetailReadInFlight = true
	try {
		var requestedItemIds = getVisibleTradeItemIds()
		var itemJSON = await getJSON(requestedItemIds)
		if (!isTradeItemPayloadUsable(itemJSON)) {
			noteTradeItemPayloadFailure(itemJSON)
			return
		}
		noteTradeItemPayloadSuccess()
		var skippedTradeCard = false
		var itemCards = document.getElementsByClassName("item-card-container")
		for (var i = 0; i < itemCards.length; i++) {
			var item = itemCards[i]
			var id = getIdFromCard(item)
			if (id != null && requestedItemIds.indexOf(String(id)) === -1 && tradeItemCardNeedsFormat(item)) {
				clearStaleTradeItemCardLines(item, id)
				if (item.closest('.trade-list-detail-offer') != null) {
					skippedTradeCard = true
				}
				continue
			}
			var json = itemJSON[parseInt(id)]
			if (json == undefined) {
				json = "[\"NOT FOUND\",0,0,0,0,0,0,0,0,0,0,0,0,0,0,\"NOT FOUND\",0,null,0,null,null,null,0]"
			}
			formatItem(item, id, JSON.parse(json), false)
		}
		var detailOffers = document.getElementsByClassName('trade-list-detail-offer')
		if (skippedTradeCard) {
			for (var offerIndex = 0; offerIndex < detailOffers.length; offerIndex++) {
				removeTradeTotalLines(detailOffers[offerIndex])
			}
			removeTradeDetailWinLossBadges()
			return
		}
		if (detailOffers.length < 2) {
			return
		}
		document.dispatchEvent(new CustomEvent('stampTradeOffers'))
		var val1 = await formatTrades(detailOffers[0])
		var val2 = await formatTrades(detailOffers[1])
		removeTradeDetailWinLossBadges()
		var winLossDisplayOn = await fetchSetting("winLossDisplay")
		var detailCardChanged = false
		for (var cardCheckOfferIndex = 0; cardCheckOfferIndex < detailOffers.length && !detailCardChanged; cardCheckOfferIndex++) {
			var cardCheckCards = detailOffers[cardCheckOfferIndex].getElementsByClassName("item-card-container")
			for (var cardCheckIndex = 0; cardCheckIndex < cardCheckCards.length; cardCheckIndex++) {
				if (tradeItemCardNeedsFormat(cardCheckCards[cardCheckIndex])) {
					detailCardChanged = true
					break
				}
			}
		}
		if (detailCardChanged) {
			for (var totalsDropIndex = 0; totalsDropIndex < detailOffers.length; totalsDropIndex++) {
				removeTradeTotalLines(detailOffers[totalsDropIndex])
			}
			removeTradeDetailWinLossBadges()
			return
		}
		if (winLossDisplayOn) {
			if (!checkTrade._winLossBreadcrumbLogged) {
				checkTrade._winLossBreadcrumbLogged = true;
				RoProBreadcrumb.log('feature', 'injected', { feature: 'winLossDisplay', page: location.pathname });
			}
			if (!Number.isFinite(val1) || !Number.isFinite(val2)) {
				return
			}
			var detailOfferHeaders = document.getElementsByClassName('trade-list-detail-offer-header')
			if (detailOfferHeaders.length < 2) {
				return
			}
			var difference = val2 - val1
			if (!Number.isFinite(difference)) {
				return
			}
			var differencePercent = getWinLossPercentText(val1, val2)
			var winHTML = `<div style="position:absolute;display:block;top:-19.5px;left:159px;width:100%;text-align:center;width:250px;"><span class="robux-line-amount" style="padding-top:5px;${foregroundOpacity < 1 ? 'background-color:none!important;' : ''}"> <span class="ropro-delta-arrow-icon" style="display:inline-block;position:relative;top:-4px;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL(`/images/${difference >= 0 ? 'up_arrow' : 'down_arrow'}.png`)});background-position:0px -1px;background-size:100%;width:12px;height:12px;vertical-align:middle;margin-left:1px;margin-bottom:-1px;margin-right:3px;"></span><span class="text-robux-lg robux-line-value ng-binding">${difference >= 0 ? "+" : ''}${addCommas(parseInt(difference))}</span><span style="vertical-align:top;" class="text-robux robux-line-value ng-binding"> (${differencePercent})</span></span></div>`
			var div = document.createElement('div')
			div.className = "ropro-trade-detail-winloss"
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = winHTML
			detailOfferHeaders[1].style.position = "relative"
			detailOfferHeaders[1].appendChild(div)
		}
	} finally {
		tradeDetailReadInFlight = false
	}
}

async function checkTradeFree() {
	var itemCards = document.getElementsByClassName("item-card-container")
	for (var i = 0; i < itemCards.length; i++) {
		var item = itemCards[i]
		var id = getIdFromCard(item)
		clearStaleTradeItemCardLines(item, id)
		if (item.getElementsByClassName('infocardicon').length == 0) {
			addInfoCard(item, id)
			item.setAttribute("data-ropro-formatted-id", normalizeTradeInstanceId(id))
		}
	}
}

async function checkTradeWindow() {
	clearStaleTradeItemCards()
	if (isTradeItemPayloadFetchCoolingDown() || tradeWindowReadInFlight) {
		return
	}
	tradeWindowReadInFlight = true
	try {
		var requestedItemIds = getVisibleTradeItemIds()
		var itemJSON = await getJSON(requestedItemIds)
		if (!isTradeItemPayloadUsable(itemJSON)) {
			noteTradeItemPayloadFailure(itemJSON)
			return
		}
		noteTradeItemPayloadSuccess()
		Object.keys(itemJSON).forEach(function(id) {
			windowItems[id] = itemJSON[id]
		})
		var itemCards = document.getElementsByClassName("item-card-container")
		for (var i = 0; i < itemCards.length; i++) {
			var item = itemCards[i]
			var id = getIdFromCard(item)
			if (id != null && requestedItemIds.indexOf(String(id)) === -1 && tradeItemCardNeedsFormat(item)) {
				clearStaleTradeItemCardLines(item, id)
				continue
			}
			var json = itemJSON[parseInt(id)]
			if (json == undefined) {
				json = "[\"NOT FOUND\",0,0,0,0,0,0,0,0,0,0,0,0,0,0,\"NOT FOUND\",0,null,0,null,null,null,0]"
			}
			formatItem(item, id, JSON.parse(json), true)
		}
	} finally {
		tradeWindowReadInFlight = false
	}
}

async function checkTradeWindowOffers() {
	if (Object.keys(windowItems).length > 0) {
		var itemCards = document.getElementsByClassName("trade-request-item")
		var undefinedItems = []
		for (var i = 0; i < itemCards.length; i++) {
			var item = itemCards[i]
			if (item.getElementsByClassName('thumbnail-2d-container')[0] != undefined) {
				var id = getIdFromTradeCard(item)
				if (id == null) {
					formatTradeItem(item, id, JSON.parse("[\"NOT FOUND\",0,0,0,0,0,0,0,0,0,0,0,0,0,0,\"NOT FOUND\",0,null,0,null,null,null,0]"), true)
					continue
				}
				clearStaleTradeOfferItemFormatting(item, id)
				var json = windowItems[parseInt(id)]
				if (json == undefined) {
					undefinedItems.push(id)
				} else {
					formatTradeItem(item, id, JSON.parse(json), true)
				}
			}
		}
		if (undefinedItems.length > 0) {
			removeTradeWindowTotalLines()
			var itemJSON = await fetchItems(undefinedItems)
			if (roproApiAdapter.isVerificationRequired(itemJSON)) {
				showTradePageVerificationNotice()
			} else if (isTradeItemPayloadUsable(itemJSON)) {
				Object.keys(itemJSON).forEach(function(id) {
					windowItems[id] = itemJSON[id]
				})
				for (var i = 0; i < itemCards.length; i++) {
					item = itemCards[i]
					if (item.getElementsByClassName('thumbnail-2d-container')[0] != undefined) {
						id = getIdFromTradeCard(item)
						json = windowItems[parseInt(id)]
						if (json == undefined && id != null && undefinedItems.indexOf(String(id)) === -1) {
							clearStaleTradeOfferItemFormatting(item, id)
							continue
						}
						if (json == undefined) {
							json = "[\"NOT FOUND\",0,0,0,0,0,0,0,0,0,0,0,0,0,0,\"NOT FOUND\",0,null,0,null,null,null,0]"
						}
						formatTradeItem(item, id, JSON.parse(json), true)
					}
				}
			}
		}
		var offerCardHasNoValue = false
		for (var offerCardIndex = 0; offerCardIndex < itemCards.length; offerCardIndex++) {
			var offerCard = itemCards[offerCardIndex]
			if (offerCard.getElementsByClassName('thumbnail-2d-container')[0] == undefined) {
				continue
			}
			var offerCardId = normalizeTradeInstanceId(getIdFromTradeCard(offerCard))
			if (offerCardId.length > 0 && (offerCard.getAttribute("data-ropro-formatted") !== "1" || normalizeTradeInstanceId(offerCard.getAttribute("data-ropro-formatted-id")) !== offerCardId)) {
				offerCardHasNoValue = true
				break
			}
		}
		if (offerCardHasNoValue) {
			removeTradeWindowTotalLines()
			return
		}
		document.dispatchEvent(new CustomEvent('stampTradeOffers'))
		var val1 = await formatTradesWindow(document.getElementsByClassName('trade-request-window-offer')[0])
		var val2 = await formatTradesWindow(document.getElementsByClassName('trade-request-window-offer')[1])
		rememberVisibleTradeOfferThumbnails()
		if (await fetchSetting("winLossDisplay")) {
			if (document.getElementById('winDiv') != null) {
				document.getElementById('winDiv').remove()
			}
			if (!Number.isFinite(val1) || !Number.isFinite(val2)) {
				return
			}
			var difference = val2 - val1
			if (!Number.isFinite(difference)) {
				return
			}
			var differencePercent = getWinLossPercentText(val1, val2)
			var winHTML = `<div style="position:absolute;display:block;top:-19px;left:0px;text-align:center;width:100%;"><div class="rbx-divider" style="margin-top: 0px; margin-bottom: -10px;"></div><span class="robux-line-amount" style="padding-top:5px;${foregroundOpacity < 1 ? 'background-color:none!important;' : ''}"> <span class="ropro-delta-arrow-icon" style="display:inline-block;position:relative;top:-4px;background-repeat:no-repeat;background-color:transparent;background-image:url(${chrome.runtime.getURL(`/images/${difference >= 0 ? 'up_arrow' : 'down_arrow'}.png`)});background-position:0px -1px;background-size:100%;width:12px;height:12px;vertical-align:middle;margin-left:1px;margin-bottom:-1px;margin-right:3px;"></span><span class="text-robux-lg robux-line-value ng-binding">${difference >= 0 ? "+" : ''}${addCommas(parseInt(difference))}</span><span style="vertical-align:top;" class="text-robux robux-line-value ng-binding"> (${differencePercent})</span></span></div>`
			var div = document.createElement('div')
			div.id = "winDiv"
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = winHTML
			document.getElementsByClassName('trade-request-window-offer')[1].style.position = "relative"
			document.getElementsByClassName('trade-request-window-offer')[1].appendChild(div)
		}
	} else {
		scheduleTradeWindowOfferRefresh(500)
	}
}

function getTradeRowNameHost(tradeRowDetails) {
	if (tradeRowDetails == null || typeof tradeRowDetails.getElementsByClassName !== "function") {
		return null
	}
	var nameHost = tradeRowDetails.getElementsByClassName('text-lead')[0]
	return nameHost == null ? null : nameHost
}

async function addTradeDetails(tradeRowDetails) {
	var tradeUserElement = getTradeRowNameHost(tradeRowDetails)
	if (embeddedRolimonsUserLink && tradeUserElement != null) {
		var tradeUserAnchor = tradeRowDetails.getElementsByClassName('avatar-card-link')[0]
		tradeUserLink = tradeUserAnchor == null ? "" : String(tradeUserAnchor.href || "")
		tradeUserID = tradeUserLink.indexOf("/users/") == -1 ? "" : stripTags(tradeUserLink.split("/users/")[1].split("/")[0])
		var div = document.createElement("div")
		div.style.display = "inline-block";
		div.style.marginLeft = "3px";
		div.style.paddingTop = "0px";
		div.style.verticalAlign = "top";
		rolimonsUserLinkHTML = `<span class="rolimons-user-link" style="display:inline-block;width:16px;height:16px;vertical-align:top;position:relative;top:-2px;background-image:none;background-repeat:no-repeat;background-color:transparent;background-position:2px 2px;background-size:80%;"><a target="_blank" href="https://www.rolimons.com/player/${parseInt(tradeUserID)}"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" width="1em" height="1em" style="vertical-align: -0.125em;-ms-transform: rotate(360deg); -webkit-transform: rotate(360deg); transform: rotate(360deg);" preserveAspectRatio="xMidYMid meet" viewBox="0 0 24 24"><path class="linkpath" d="M10.586 13.414a1 1 0 0 1-1.414 1.414 5 5 0 0 1 0-7.07l3.535-3.536a5 5 0 0 1 7.071 7.071l-1.485 1.486a7.017 7.017 0 0 0-.405-2.424l.476-.476a3 3 0 1 0-4.243-4.243l-3.535 3.536a3 3 0 0 0 0 4.242zm2.828-4.242a1 1 0 0 1 1.414 0 5 5 0 0 1 0 7.07l-3.535 3.536a5 5 0 0 1-7.071-7.07l1.485-1.486c-.008.82.127 1.641.405 2.423l-.476.476a3 3 0 1 0 4.243 4.243l3.535-3.536a3 3 0 0 0 0-4.242 1 1 0 0 1 0-1.414z" fill="#fff" style="fill: rgb(255, 255, 255);"></path></svg></a></span>`
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML += rolimonsUserLinkHTML
		if (tradeUserElement.getElementsByClassName('rolimons-user-link').length == 0) {
			tradeUserElement.appendChild(div)
		}
	} else if (embeddedRolimonsUserLink) {
		reportTradeAnchorMiss("trade_row_name_host", "ERR-PG-5178", ".text-lead")
	}
	setRoProMarker(tradeRowDetails, "rolimons-user-link-added")
}

async function addBatchTradeDetails(tradeRows) {
	applyTradeItemFilterToLoadedRows()
	var iconBroken = document.getElementsByClassName('icon-broken')
	for (var i = 0; i < iconBroken.length; i++) {
		var broken = iconBroken[i]
		broken.classList.remove('icon-broken')
	}
	var userIds = []
	for (var rowIndex = 0; rowIndex < tradeRows.length; rowIndex++) {
		var tradeRowUserId = getTradeRowUserId(tradeRows[rowIndex])
		if (tradeRowUserId != null) {
			userIds.push(tradeRowUserId)
		}
	}
	if (userIds.length == 0) {
		if (suspectedBotBadges) {
			enforceTradeBotSuspectedBadgesForRows(tradeRows)
		}
		return
	}
	if (tradePanel) {
		var tradeFlags = await fetchFlagsBatch(userIds)
		if (roproApiAdapter.isVerificationRequired(tradeFlags)) {
			showTradePageVerificationNotice()
		} else if (isTradeBotterPayloadUsable(tradeFlags)) {
			tradeFlags = normalizeTradeBotterIds(tradeFlags)
			cacheTradeBotFlagBatch(userIds, tradeFlags)
		}
		enforceTradeBotFacesForRows(tradeRows)
		setTimeout(function() {
			enforceTradeBotFacesForRows(tradeRows)
		}, 300)
	}
	if (suspectedBotBadges) {
		queueTradeBotSuspectedTierFetchForRows(tradeRows)
		enforceTradeBotSuspectedBadgesForRows(tradeRows)
	}
}

function getRobloxSerialNumberContainers() {
	var robloxContainers = []
	var serialContainers = document.getElementsByClassName('limited-number-container')
	for (var i = 0; i < serialContainers.length; i++) {
		var serialContainer = serialContainers[i]
		if (typeof serialContainer.closest === "function" && serialContainer.closest('.demand-tooltip, .ropro-projected-badge') != null) {
			continue
		}
		robloxContainers.push(serialContainer)
	}
	return robloxContainers
}

function toggleSerials(shouldBlurSerials) {
	var serialContainers = getRobloxSerialNumberContainers()
	for (var i = 0; i < serialContainers.length; i++) {
		var serials = serialContainers[i].getElementsByTagName('span')
		for (var j = 0; j < serials.length; j++) {
			if (shouldBlurSerials) {
				serials[j].setAttribute("data-ropro-blur-serial", "1")
			} else {
				serials[j].removeAttribute("data-ropro-blur-serial")
			}
		}
	}
}

function getTradeHeaderLabelHost(tradeTitle) {
	if (tradeTitle == null || tradeTitle.parentNode == null || tradeTitle.parentNode.parentNode == null) {
		return null
	}
	var labelHost = tradeTitle.parentNode.parentNode.getElementsByClassName('text-label')[0]
	return labelHost == null ? tradeTitle.parentNode : labelHost
}

function addHideButton(tradeTitle) {
	var labelHost = getTradeHeaderLabelHost(tradeTitle)
	if (labelHost == null) {
		reportTradeAnchorMiss("trade_header_label_host", "ERR-PG-5179", ".trades-header-nowrap")
		return
	}
	if (labelHost.querySelector('.hide-button:not(.trade-flag)') != null) {
		return
	}
	if ($('.light-theme').length > 0) {
		theme2 = "_lightmode"
	} else {
		theme2 = ""
	}
	var div = document.createElement("div")
	div.classList.add("inactive")
	div.classList.add("buttontooltip")
	div.style.display = "inline-block";
	hideHTML = `<img class="hide-button limited-icon-container tooltip-pastnames" style="width:25px;margin-top:-3px;cursor:pointer;" src="${chrome.runtime.getURL('/images/serials_on'+theme2+'.png')}"><span style="margin-top:-5.5px;margin-left:3px;pointer-events:none;width:130px;" class="tooltiptext">${'Blur Serials'}</span>`
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML += hideHTML
	labelHost.appendChild(div)
	div.addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'hideSerials',
			element: 'blur_serials_toggle',
			tag: 'DIV',
			text: this.classList.contains("inactive") ? 'show serials' : 'hide serials',
			page: location.pathname
		});
		if (this.classList.contains("inactive")) {
			this.classList.remove("inactive")
			this.getElementsByTagName('img')[0].src = chrome.runtime.getURL('/images/serials_on'+theme2+'.png')
			toggleSerials(true)
		} else {
			this.classList.add("inactive")
			this.getElementsByTagName('img')[0].src = chrome.runtime.getURL('/images/serials_on'+theme2+'.png')
			toggleSerials(false)
		}
	})
}

async function addTradeFlag(tradeTitle) {
	var labelHost = getTradeHeaderLabelHost(tradeTitle)
	if (labelHost == null) {
		reportTradeAnchorMiss("trade_header_label_host", "ERR-PG-5179", ".trades-header-nowrap")
		return
	}
	if (labelHost.getElementsByClassName('trade-flag').length > 0) {
		return
	}
	var theme
	if ($('.light-theme').length > 0) {
		theme = "lightmode"
	} else {
		theme = "darkmode"
	}
	var row = $(".trade-row.selected .trade-row-container")
	if (row.length > 0) {
		var userID = getTradeRowUserId(row.get(0))
		if (userID == null) {
			reportTradeAnchorMiss("trade_row_user_id", "ERR-PG-5180", "a.avatar-card-link[href*='/users/']")
			return
		}
		var rowImage = getTradeRowThumbnailNode(row.get(0))
		var flag = rowImage != null && String(rowImage.src || "").includes("robot.png") ? "1" : "0"
		var div = document.createElement("div")
		div.style.display = "inline-block";
		div.style.position = "relative";
		div.style.marginLeft = "5px";
		div.classList.add("buttontooltip")
		div.classList.add("trade-flag-div")
		var flagHTML
		if (flag == "0") {
			flagHTML = `<img class="hide-button limited-icon-container tooltip-pastnames trade-flag" style="width:25px;margin-top:-3px;cursor:pointer;" src="${chrome.runtime.getURL('/images/trade_flag_inactive_'+theme+'3.png')}"><span style="margin-top:-5.5px;margin-left:3px;pointer-events:none;" class="tooltiptext">${'Flag User as Trade Bot'}</span>`
		} else {
			flagHTML = `<img class="hide-button limited-icon-container tooltip-pastnames trade-flag active" style="width:25px;margin-top:-3px;cursor:pointer;" src="${chrome.runtime.getURL('/images/trade_flag_active_'+theme+'3.png')}"><span style="margin-top:-5.5px;margin-left:3px;pointer-events:none;" class="tooltiptext">${'User Flagged as Trade Bot'}</span>`
		}
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML += flagHTML
		if (labelHost.getElementsByClassName('trade-flag').length == 0) {
			labelHost.appendChild(div)
			firstLoad = false
			var setTradeFlagState = function(flagImage, flagged) {
				var tradeRows = $(".trade-row .trade-row-container").toArray()
				for (var i = 0; i < tradeRows.length; i++) {
					if (getTradeRowUserId(tradeRows[i]) !== userID) {
						continue
					}
					if (flagged) {
						applyTradeBotFaceToRow(tradeRows[i])
					} else {
						restoreTradeBotFaceFromRow(tradeRows[i])
					}
				}
				setTradeBotFlagCache(userID, flagged)
				flagImage.classList.toggle("active", flagged)
				flagImage.src = chrome.runtime.getURL('/images/trade_flag_' + (flagged ? 'active_' : 'inactive_') + theme + '3.png')
				flagImage.parentNode.getElementsByClassName('tooltiptext')[0].textContent = flagged ? "User Flagged as Trade Bot" : "Flag User as Trade Bot"
			}
			var flagRequestPending = false
			div.getElementsByTagName('img')[0].addEventListener("click", async function() {
				if (flagRequestPending) {
					return
				}
				var wasFlagged = this.classList.contains("active")
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'tradePanel',
					element: 'trade_flag_toggle',
					tag: 'IMG',
					text: wasFlagged ? 'unflag trade bot' : 'flag trade bot',
					page: location.pathname
				});
				var reqType = wasFlagged ? "remove" : "add"
				setTradeFlagState(this, !wasFlagged)
				flagRequestPending = true
				var flagResult
				try {
					flagResult = await flagTrader(userID, reqType)
				} catch (e) {
					console.warn("[RoPro] Trade flag request failed:", e)
					flagResult = "ERROR"
				}
				flagRequestPending = false
				if (typeof flagResult !== "string" || flagResult.trim() !== reqType) {
					setTradeFlagState(this, wasFlagged)
					if (roproApiAdapter.isVerificationRequired(flagResult)) {
						showTradePageVerificationNotice()
					}
				}
			})
		}
	}
}

function timeout(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

var TRADE_PANEL_SECONDARY_DEFAULT_WIDTH_PX = 720
var TRADE_PANEL_SECONDARY_MIN_WIDTH_PX = 320
var TRADE_PANEL_SECONDARY_RESULT_MIN_HEIGHT_PX = 390

function getOwningSecondaryModal(node) {
	if (node == null || typeof node.closest !== "function") {
		return null
	}
	return node.closest('.secondary-modal-content')
}

function querySecondaryModalNode(node, selector) {
	var owningModal = getOwningSecondaryModal(node)
	return owningModal == null ? null : owningModal.querySelector(selector)
}

function applyTradePanelResultLayout(info, minHeightPx) {
	var parsedHeight = parseInt(minHeightPx)
	var targetHeight = Number.isFinite(parsedHeight) ? parsedHeight : TRADE_PANEL_SECONDARY_RESULT_MIN_HEIGHT_PX
	if (targetHeight < TRADE_PANEL_SECONDARY_RESULT_MIN_HEIGHT_PX) {
		targetHeight = TRADE_PANEL_SECONDARY_RESULT_MIN_HEIGHT_PX
	}
	var secondaryModal = getOwningSecondaryModal(info)
	if (secondaryModal != null) {
		secondaryModal.style.height = targetHeight + "px"
		secondaryModal.scrollTop = 0
		scheduleSecondaryModalViewportLayout(secondaryModal)
	}
	if (info != null && info.parentNode != null) {
		info.parentNode.style.marginTop = "0px"
	}
}

function appendTradePanelBackButton(info, marginTopPx) {
	var owningModal = getOwningSecondaryModal(info)
	if (info == null || owningModal == null || owningModal.getElementsByClassName('ropro-secondary-close').length > 0) {
		return
	}
	var buttonMarginTop = Number.isFinite(parseInt(marginTopPx)) ? parseInt(marginTopPx) : 16
	var div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = `<a style="width:240px;color:white;background-color:rgb(0, 132, 221);display:inline-block;margin:${buttonMarginTop}px 0 0 0;" class="btn-growth-md btn-secondary-md ropro-secondary-close"><p style="font-weight:bold;color:white;">${'Back'}</p></a>`
	info.appendChild(div)
	var closeButton = div.getElementsByClassName('ropro-secondary-close')[0]
	if (closeButton != null) {
		closeButton.addEventListener('click', function() {
			closeSecondary(owningModal)
		})
	}
}

function showTradePanelActionError(info, message) {
	if (info == null) {
		return
	}
	info.textContent = message
	appendTradePanelBackButton(info, 8)
	applyTradePanelResultLayout(info)
}

function showTradeListReadError(info, resultText) {
	showTradePanelActionError(info, "RoPro could not load your trades. " + resultText)
}

var TRADE_PANEL_VERIFICATION_ACTIONS = {
	losses: {title: 'Decline Inbound Losses', result: 'No trades were declined.'},
	outbound_losses: {title: 'Cancel Outbound Losses', result: 'No trades were cancelled.'},
	invalid: {title: 'Decline Invalid Inbounds', result: 'No trades were declined.'},
	projected: {title: 'Decline Projected Item Inbounds', result: 'No trades were declined.'},
	filter: {title: 'Filter Inbound Trades By Item', result: 'The trade list did not change.'},
	flagged_bots: {title: "Decline Users You've Flagged as Trade Botters", result: 'No trades were declined.'},
	suspected_bots: {title: 'Decline Suspected Trade Botters', result: 'No trades were declined.'}
}

function showTradePanelVerificationPrompt(info, actionKey) {
	var action = TRADE_PANEL_VERIFICATION_ACTIONS[actionKey]
	if (info == null || action == null) {
		return
	}
	var resultTitle = querySecondaryModalNode(info, '#secondaryTitle')
	if (resultTitle != null) {
		resultTitle.textContent = action.title
	}
	var resultSubtitle = querySecondaryModalNode(info, '#secondarySubtitle')
	if (resultSubtitle != null) {
		resultSubtitle.textContent = ''
		resultSubtitle.style.display = "none"
	}
	info.textContent = ''
	roproApiAdapter.showVerificationPrompt(info, {
		surface: "trade_panel_" + actionKey,
		message: "Verify your RoPro user, then reload this page. " + action.result
	})
	appendTradePanelBackButton(info, 8)
	applyTradePanelResultLayout(info)
}

function showTradeItemSearchVerificationPrompt(list) {
	if (list == null) {
		return
	}
	list.textContent = ''
	roproApiAdapter.showVerificationPrompt(list, {
		surface: "trade_panel_item_search",
		message: "Verify your RoPro user, then reload this page to search items."
	})
}

function showTradePanelNoResult(info, message) {
	if (info == null) {
		return
	}
	info.textContent = message
	if (info.parentNode != null && info.parentNode.childNodes != null && info.parentNode.childNodes.length > 0) {
		var leadingIcon = info.parentNode.childNodes[0]
		if (leadingIcon != null && typeof leadingIcon.style === "object") {
			leadingIcon.style.width = "60px"
			leadingIcon.style.margin = "-15px"
			leadingIcon.style.marginRight = "-5px"
			leadingIcon.style.marginBottom = "-10px"
			leadingIcon.src = chrome.runtime.getURL('/images/checkmark.png')
		}
	}
	appendTradePanelBackButton(info, 8)
	applyTradePanelResultLayout(info)
}

async function loadTradesWithCache(tradeType, info, loadingLabel) {
	var label = typeof loadingLabel === "string" && loadingLabel.length > 0 ? loadingLabel : tradeType
	info.textContent = `Loading ${label} Trades...`
	var trades = await fetchTradesType(tradeType)
	if (trades == null) {
		return null
	}
	info.textContent = `Loading Trades... (0/${trades.length})`
	var cache = await fetchCachedTrades()
	var loadedTrades = []
	var uncachedTrades = []
	var count = 0
	for (var j = 0; j < trades.length; j++) {
		var tradeId = parseInt(trades[j][0])
		if (tradeId in cache && cache[tradeId] != null) {
			loadedTrades.push(cache[tradeId])
			count++
			info.textContent = `Loading Trades... (${count}/${trades.length})`
		} else {
			uncachedTrades.push(tradeId)
		}
	}
	for (var i = 0; i < uncachedTrades.length; i++) {
		count++
		async function doCache(tradeId) {
			var cachedTrade = await cacheTrade(tradeId)
			if (Number.isInteger(cachedTrade)) {
				if (cachedTrade == 429) {
					await timeout(2000)
					return await doCache(tradeId)
				}
				return null
			}
			if (Array.isArray(cachedTrade) && cachedTrade.length >= 1 && cachedTrade[0] != null) {
				return cachedTrade[0]
			}
			return null
		}
		try {
			var hydratedTrade = await doCache(uncachedTrades[i])
			if (hydratedTrade != null) {
				loadedTrades.push(hydratedTrade)
			}
		} catch (e) {
			console.log(e)
			catchAndLog("ERR-PG-5118", "load_trades_hydration")(e)
		}
		info.textContent = `Loading Trades... (${count}/${trades.length})`
	}
	return loadedTrades
}

function declineTrades(trades, info) {
	return new Promise(resolve => {
		var declinedCount = 0
		async function doDecline(trades, info) {
			var completedCount = 0
			for (var k = 0; k < trades.length; k++) {
				var tradeId = trades[k][0]
				var declineStatus = null
				for (var j = 0; j < 12; j++) {
					declineStatus = await declineTrade(tradeId)
					if (declineStatus == 429) {
						await timeout(10000)
					} else {
						break
					}
				}
				if (isTradeMutationSuccessStatus(declineStatus)) {
					declinedCount++
				}
				completedCount++
				info.textContent = `Declining Trades... (${parseInt(completedCount)}/${parseInt(trades.length)})`
			}
			resolve(declinedCount)
		}
		doDecline(trades, info).catch(function(e) {
			catchAndLog("ERR-PG-5181", "decline_trades_loop")(e)
			resolve(declinedCount)
		})
	})
}

async function declineAllInbounds(info) {
	info.textContent = "Loading Inbound Trades..."
	var trades = await fetchTradesType("Inbound")
	if (trades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	info.textContent = `Declining Trades... (0/${parseInt(trades.length)})`
	var declined = await declineTrades(trades, info)
	info.textContent = `Done. Declined ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'}`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}

function getTradesAtLeastAgeHours(trades, minimumAgeHours, nowMs) {
	var oldTrades = []
	var currentTimeMs = Number.isFinite(nowMs) ? nowMs : new Date().getTime()
	for (var j = 0; j < trades.length; j++) {
		var trade = trades[j];
		if (trade == null || trade.user == null) {
			continue
		}
		var createdMs = new Date(trade.created).getTime()
		if (!Number.isFinite(createdMs)) {
			continue
		}
		var tradeAge = (currentTimeMs - createdMs) / 1000 / 60 / 60
		if (tradeAge >= minimumAgeHours) {
			oldTrades.push([trade.id, trade.user.id])
		}
	}
	return oldTrades
}

async function declineOldTrades(info, age, tradesType) {
	applyTradePanelResultLayout(info)
	info.textContent = "Loading Trades..."
	var trades
	var tradesName
	var tradesActionLabel
	if (tradesType == "Outbound") {
		tradesName = "Cancelled"
		tradesActionLabel = "Cancelled"
		trades = await fetchTradesData("Outbound")
	} else {
		tradesName = "Declined"
		tradesActionLabel = "Declined"
		trades = await fetchTradesData("Inbound")
	}
	if (trades == null) {
		showTradeListReadError(info, tradesType == "Outbound" ? "No trades were cancelled." : "No trades were declined.")
		return
	}
	var oldTrades = getTradesAtLeastAgeHours(trades, age)
	info.textContent = `Declining Trades... (0/${parseInt(oldTrades.length)})`
	var declined = await declineTrades(oldTrades, info)
	var ageUnitsCount = age <= 24 ? age : Math.round(age / 24)
	var ageLabel = (ageUnitsCount + (age <= 24 ? ' hour' + (age == 1 ? '' : 's') + ' old' : ' day' + (ageUnitsCount == 1 ? '' : 's') + ' old'))
	info.textContent = `Done. ${tradesName} ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'} which were ${ageLabel} or older.`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel(tradesType == "Outbound" ? "Outbound" : "Inbound")
}

function isTradeMutationSuccessStatus(status) {
	var normalizedStatus = parseInt(status)
	return Number.isFinite(normalizedStatus) && normalizedStatus >= 200 && normalizedStatus < 300
}

async function declineAllInboundLosses(info, percentLoss) {
	if (!isTradeVisualGateAllowed(moreTradePanelVisualGateState)) {
		showTradeVisualGateIssue(moreTradePanelVisualGateState)
		return
	}
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "losses")
		return
	}
	var loadedTrades = await loadTradesWithCache("Inbound", info, "Inbound")
	if (loadedTrades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	if (loadedTrades.length === 0) {
		showTradePanelNoResult(info,
			`Done. Declined 0 Losses of ${percentLoss}% or more.`)
		return
	}
	var myUserId = await fetchUserID()
	info.textContent = "Analyzing Trades..."
	var rawLossResult = await fetchTradeLogicDecision("loss_threshold", {
		trades: loadedTrades,
		myUserId: myUserId,
		threshold: percentLoss
	})
	if (roproApiAdapter.isVerificationRequired(rawLossResult)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "losses")
		return
	}
	if (isTradeLogicErrorPayload(rawLossResult)) {
		showTradePanelActionError(info,
			"Unable to analyze trades right now. Please try again.")
		return
	}
	var lossResult = parseTradeLogicPayload(rawLossResult)
	var winsLosses = normalizeTradeLogicLossSummary(lossResult)
	var declineTradeIds = keepSubmittedTradeIds(normalizeTradeLogicTradeIds(lossResult), loadedTrades, "trade_decline_losses_unsubmitted_id")
	var decline = []
	for (var i = 0; i < declineTradeIds.length; i++) {
		decline.push([declineTradeIds[i], 0])
	}
	// eslint-disable-next-line no-unsanitized/property -- HTML structure (<br>, <u>) with integer values from winsLosses summary
	info.innerHTML = `Analyzed Trades.<br><u style="font-size:13px;">Wins: ${winsLosses["wins"]} | Equal: ${winsLosses["equal"]} | Losses: ${winsLosses["losses"]} | Losses To Decline: ${winsLosses["validLosses"]}</u>`
	info.textContent = `Declining Trades... (0/${parseInt(decline.length)})`
	var declined = await declineTrades(decline, info)
	info.textContent = `Done. Declined ${parseInt(declined)} Loss${parseInt(declined) == 1 ? '' : 'es'} of ${percentLoss}% or more.`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}

async function declineInvalidInbounds(info) {
	if (!isTradeVisualGateAllowed(moreTradePanelVisualGateState)) {
		showTradeVisualGateIssue(moreTradePanelVisualGateState)
		return
	}
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "invalid")
		return
	}
	var loadedTrades = await loadTradesWithCache("Inbound", info, "Inbound")
	if (loadedTrades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	if (loadedTrades.length === 0) {
		showTradePanelNoResult(info,
			"Done. Declined 0 Trades. All remaining trades are valid.")
		return
	}
	var decline = []
	var userInventory = {}
	info.textContent = `Loading Your Inventory...`
	var myId = await fetchUserID()
	try {
		userInventory[myId] = await fetchInventory(myId)
	} catch (e) {
		console.log(e)
		catchAndLog("ERR-PG-5119", "decline_invalid_own_inventory")(e)
		info.textContent = "Failed to load your tradable inventory. No trades were declined."
		return
	}

	var counterpartyUserIds = new Set()
	var counterpartyUserNames = {}
	for (var j = 0; j < loadedTrades.length; j++) {
		var tradeSides = resolveTradeOfferSides(loadedTrades[j], myId, true)
		var theirUserId = null
		if (tradeSides != null && tradeSides.theirUser != null) {
			theirUserId = parseInt(tradeSides.theirUser.id)
		} else if (loadedTrades[j].user != null) {
			theirUserId = parseInt(loadedTrades[j].user.id)
		}
		if (Number.isFinite(theirUserId) && theirUserId > 0 && theirUserId !== parseInt(myId)) {
			counterpartyUserIds.add(theirUserId)
			if (loadedTrades[j].user != null && typeof loadedTrades[j].user.name === "string") {
				counterpartyUserNames[String(theirUserId)] = loadedTrades[j].user.name
			}
		}
	}

	var counterparties = Array.from(counterpartyUserIds)
	for (var i = 0; i < counterparties.length; i++) {
		var counterpartyUserId = counterparties[i]
		var counterpartyDisplayName = counterpartyUserNames.hasOwnProperty(String(counterpartyUserId))
			? counterpartyUserNames[String(counterpartyUserId)]
			: ("User " + counterpartyUserId)
		info.textContent = `Loading ${stripTags(counterpartyDisplayName)}'s Inventory... (${i + 1}/${counterparties.length})`
		if (counterpartyUserId in userInventory) {
			continue
		}
		try {
			userInventory[counterpartyUserId] = await fetchInventory(counterpartyUserId)
		} catch (e) {
			console.log(e)
			catchAndLog("ERR-PG-5120", "decline_invalid_counterparty")(e)
			info.textContent = `Failed to load ${stripTags(counterpartyDisplayName)}'s tradable inventory. No trades were declined.`
			return
		}
	}

	info.textContent = "Validating Inbound Trades..."
	var rawInvalidResult = await fetchTradeLogicDecision("invalid_inbounds", {
		trades: loadedTrades,
		myUserId: myId,
		inventories: buildTradeValidationInventoryPayload(userInventory)
	})
	if (roproApiAdapter.isVerificationRequired(rawInvalidResult)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "invalid")
		return
	}
	if (isTradeLogicErrorPayload(rawInvalidResult)) {
		showTradePanelActionError(info,
			"Unable to validate inbound trades right now. Please try again.")
		return
	}
	var invalidResult = parseTradeLogicPayload(rawInvalidResult)
	var declineTradeIds = keepSubmittedTradeIds(normalizeTradeLogicTradeIds(invalidResult), loadedTrades, "trade_decline_invalid_unsubmitted_id")
	var skippedValidationTrades = normalizeTradeLogicSkippedCount(invalidResult)
	for (var tradeIndex = 0; tradeIndex < declineTradeIds.length; tradeIndex++) {
		decline.push([declineTradeIds[tradeIndex], 0])
	}

	info.textContent = `Declining Trades... (0/${parseInt(decline.length)})`
	var declined = await declineTrades(decline, info)
	if (skippedValidationTrades > 0) {
		info.textContent = `Done. Declined ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'}. ${parseInt(skippedValidationTrades)} Trade${parseInt(skippedValidationTrades) == 1 ? '' : 's'} were skipped because collectible item instance IDs could not be validated safely.`
	} else {
		info.textContent = `Done. Declined ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'}. All remaining trades are valid.`
	}
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}

async function declineProjectedInbounds(info) {
	if (!isTradeVisualGateAllowed(moreTradePanelVisualGateState)) {
		showTradeVisualGateIssue(moreTradePanelVisualGateState)
		return
	}
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "projected")
		return
	}
	var loadedTrades = await loadTradesWithCache("Inbound", info, "Inbound")
	if (loadedTrades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	if (loadedTrades.length === 0) {
		showTradePanelNoResult(info,
			"Done. Declined 0 Trades With Projecteds.")
		return
	}
	var decline = []
	var myId = await fetchUserID()
	info.textContent = `Checking Trades For Projected Items...`
	var rawProjectedResult = await fetchTradeLogicDecision("projected_inbounds", {
		trades: loadedTrades,
		myUserId: myId
	})
	if (roproApiAdapter.isVerificationRequired(rawProjectedResult)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "projected")
		return
	}
	if (isTradeLogicErrorPayload(rawProjectedResult)) {
		showTradePanelActionError(info,
			"Unable to check projected inbounds right now. Please try again.")
		return
	}
	var projectedResult = parseTradeLogicPayload(rawProjectedResult)
	var declineTradeIds = keepSubmittedTradeIds(normalizeTradeLogicTradeIds(projectedResult), loadedTrades, "trade_decline_projected_unsubmitted_id")
	var skippedProjectedTrades = normalizeTradeLogicSkippedCount(projectedResult)
	for (var i = 0; i < declineTradeIds.length; i++) {
		decline.push([declineTradeIds[i], 0])
	}
	info.textContent = `Declining Trades... (0/${parseInt(decline.length)})`
	var declined = await declineTrades(decline, info)
	if (skippedProjectedTrades > 0) {
		info.textContent = `Done. Declined ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'} With Projecteds. ${parseInt(skippedProjectedTrades)} Trade${parseInt(skippedProjectedTrades) == 1 ? '' : 's'} were skipped because offer sides could not be resolved safely.`
	} else {
		info.textContent = `Done. Declined ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'} With Projecteds.`
	}
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.style.marginTop = "0px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}


var tradeItemFilterMatchedIds = null
var tradeItemFilterObserver = null

function applyTradeItemFilterToLoadedRows() {
	var rows = document.getElementsByClassName('trade-row')
	if (rows.length == 0) {
		return
	}
	if (tradeItemFilterMatchedIds != null) {
		var needsRowIdStamp = false
		for (var stampIndex = 0; stampIndex < rows.length; stampIndex++) {
			if (rows[stampIndex].getAttribute('tradeid') == null) {
				needsRowIdStamp = true
				break
			}
		}
		if (needsRowIdStamp) {
			document.dispatchEvent(new CustomEvent('fetchTradeRows'))
		}
	}
	for (var i = 0; i < rows.length; i++) {
		if (tradeItemFilterMatchedIds == null) {
			rows[i].removeAttribute('data-ropro-trade-filtered')
			continue
		}
		var tradeId = parseInt(rows[i].getAttribute('tradeid'))
		if (!Number.isFinite(tradeId)) {
			rows[i].removeAttribute('data-ropro-trade-filtered')
			continue
		}
		if (tradeItemFilterMatchedIds.has(tradeId)) {
			rows[i].removeAttribute('data-ropro-trade-filtered')
		} else {
			rows[i].setAttribute('data-ropro-trade-filtered', "1")
		}
	}
}

var tradeItemFilterReapplyTimer = null
var tradeItemFilterReapplyLastRunAt = 0
var tradeItemFilterReapplyMinIntervalMs = 32

function scheduleTradeItemFilterReapply() {
	if (tradeItemFilterReapplyTimer != null) {
		return
	}
	var sinceLastRun = Date.now() - tradeItemFilterReapplyLastRunAt
	if (sinceLastRun >= tradeItemFilterReapplyMinIntervalMs) {
		tradeItemFilterReapplyLastRunAt = Date.now()
		applyTradeItemFilterToLoadedRows()
		return
	}
	tradeItemFilterReapplyTimer = setTimeout(function() {
		tradeItemFilterReapplyTimer = null
		tradeItemFilterReapplyLastRunAt = Date.now()
		applyTradeItemFilterToLoadedRows()
	}, tradeItemFilterReapplyMinIntervalMs - sinceLastRun)
}

function ensureTradeItemFilterObserver() {
	if (tradeItemFilterObserver != null || typeof MutationObserver === "undefined") {
		return
	}
	var listRoot = document.getElementById('trade-row-scroll-container')
	if (listRoot == null) {
		return
	}
	tradeItemFilterObserver = new MutationObserver(scheduleTradeItemFilterReapply)
	tradeItemFilterObserver.observe(listRoot, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['tradeid']
	})
}

function stopTradeItemFilterObserver() {
	if (tradeItemFilterReapplyTimer != null) {
		clearTimeout(tradeItemFilterReapplyTimer)
		tradeItemFilterReapplyTimer = null
	}
	if (tradeItemFilterObserver == null) {
		return
	}
	tradeItemFilterObserver.disconnect()
	tradeItemFilterObserver = null
}

function clearTradeItemFilter() {
	if (tradeItemFilterMatchedIds == null) {
		return
	}
	tradeItemFilterMatchedIds = null
	stopTradeItemFilterObserver()
	applyTradeItemFilterToLoadedRows()
	var filterChip = document.querySelector('[data-ropro-trade-filter-chip="1"]')
	if (filterChip != null) {
		filterChip.remove()
	}
}

function setTradeItemFilter(matchedTradeIds) {
	tradeItemFilterMatchedIds = new Set(matchedTradeIds)
	applyTradeItemFilterToLoadedRows()
	ensureTradeItemFilterObserver()
}

function buildTradeFilterChip(assetId, itemName) {
	var chip = document.createElement('div')
	var label = document.createElement('span')
	label.className = 'ropro-trade-filter-chip-label'
	label.textContent = 'Trade Filter:'
	chip.appendChild(label)
	if (Number.isFinite(assetId) && assetId > 0) {
		var thumbnail = document.createElement('img')
		thumbnail.className = 'ropro-trade-filter-chip-thumb ropro-image-' + assetId
		thumbnail.src = chrome.runtime.getURL('/images/empty.png')
		thumbnail.alt = ''
		chip.appendChild(thumbnail)
	}
	var name = document.createElement('span')
	name.className = 'ropro-trade-filter-chip-name'
	name.textContent = itemName
	name.title = itemName
	chip.appendChild(name)
	var clearButton = document.createElement('button')
	clearButton.type = 'button'
	clearButton.className = 'ropro-trade-filter-chip-clear'
	clearButton.textContent = '×'
	clearButton.title = 'Clear trade filter'
	clearButton.setAttribute('aria-label', 'Clear trade filter')
	chip.appendChild(clearButton)
	clearButton.addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'trade_filter_chip_clear',
			tag: 'BUTTON',
			text: 'clear trade filter',
			page: location.pathname
		})
		clearTradeItemFilter()
	})
	setRoProMarker(chip, "trade-filter-chip")
	return chip
}

function getTradeFilterChipHost() {
	return document.getElementById('roproTradePanelTabButton')
}

function ensureTradeFilterChip(assetId, itemName) {
	var staleChip = document.querySelector('[data-ropro-trade-filter-chip="1"]')
	if (staleChip != null) {
		staleChip.remove()
	}
	var chipHost = getTradeFilterChipHost()
	if (chipHost == null) {
		reportTradeAnchorMiss("trade_filter_chip_host", "ERR-PG-5195", "#roproTradePanelTabButton")
		return
	}
	var normalizedAssetId = parseInt(assetId)
	chipHost.appendChild(buildTradeFilterChip(normalizedAssetId, itemName))
	if (Number.isFinite(normalizedAssetId) && normalizedAssetId > 0) {
		setAssetThumbnail(normalizedAssetId)
	}
}

var TRADE_LIST_FILL_TIMEOUT_MS = 30000
var TRADE_LIST_FILL_OUTCOMES = ["covered", "exhausted", "capped", "rate_limited", "failed", "anchor_miss"]
var tradeListFillRequestCount = 0

function requestTradeListFill(matchedTradeIds) {
	return new Promise(function(resolve) {
		var tradeIds = []
		matchedTradeIds.forEach(function(tradeId) {
			tradeIds.push(tradeId)
		})
		if (tradeIds.length === 0) {
			resolve("covered")
			return
		}
		tradeListFillRequestCount += 1
		var requestId = "fill-" + tradeListFillRequestCount + "-" + Date.now()
		var settled = false
		var timer = null
		function settleFill(outcome) {
			if (settled) {
				return
			}
			settled = true
			document.removeEventListener('roproTradeListFillDone', onFillDone)
			clearTimeout(timer)
			resolve(outcome)
		}
		function onFillDone(event) {
			var detail = event != null ? event.detail : null
			if (detail == null || detail.requestId !== requestId) {
				return
			}
			var outcome = typeof detail.outcome === "string" ? detail.outcome : ""
			settleFill(TRADE_LIST_FILL_OUTCOMES.indexOf(outcome) >= 0 ? outcome : "failed")
		}
		document.addEventListener('roproTradeListFillDone', onFillDone)
		timer = setTimeout(function() {
			settleFill("failed")
		}, TRADE_LIST_FILL_TIMEOUT_MS)
		document.dispatchEvent(new CustomEvent('fillTradeListForFilter', {detail: {tradeIds: tradeIds, requestId: requestId}}))
	})
}

function hasLoadedTradeRow(tradeId) {
	var rowTradeId = parseInt(tradeId)
	if (!Number.isFinite(rowTradeId)) {
		return false
	}
	return document.querySelector('.trade-row[tradeid="' + rowTradeId + '"]') != null
}

function tradesWithoutLoadedRow(matchedTrades) {
	var unreachable = []
	for (var i = 0; i < matchedTrades.length; i++) {
		if (!hasLoadedTradeRow(matchedTrades[i].id)) {
			unreachable.push(matchedTrades[i])
		}
	}
	return unreachable
}

function buildTradeFilterOpenList(info, unreachableTrades) {
	var list = document.createElement('div')
	list.className = 'ropro-trade-filter-open-list'
	for (var i = 0; i < unreachableTrades.length; i++) {
		var trade = unreachableTrades[i]
		var traderName = ""
		if (trade.user != null && typeof trade.user == "object") {
			traderName = stripTags(String(trade.user.displayName != null && String(trade.user.displayName).length > 0 ? trade.user.displayName : trade.user.name))
		}
		var entry = document.createElement('p')
		entry.className = 'ropro-trade-filter-open-entry'
		entry.textContent = `Open trade with ${traderName}`
		entry.addEventListener('click', (function(openedTrade) {
			return function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'tradePanel',
					element: 'filter_open_unlisted_trade',
					tag: 'P',
					page: location.pathname
				})
				document.dispatchEvent(new CustomEvent('openTradeInList', {detail: {trade: openedTrade}}))
				closeSecondary(getOwningSecondaryModal(info))
				closeTradePanelModal()
			}
		})(trade))
		list.appendChild(entry)
	}
	return list
}

function showTradeFilterResults(info, itemName, matchedTrades) {
	var secondaryBody = querySecondaryModalNode(info, '#secondaryBody')
	if (info.parentNode != null) {
		var leadingIcon = info.parentNode.childNodes[0]
		if (leadingIcon != null && typeof leadingIcon.style === "object") {
			leadingIcon.style.width = "60px"
			leadingIcon.style.margin = "-15px"
			leadingIcon.style.marginRight = "-5px"
			leadingIcon.style.marginBottom = "-10px"
			leadingIcon.src = chrome.runtime.getURL('/images/checkmark.png')
		}
		info.parentNode.style.marginTop = "0px"
	}
	var resultTitle = querySecondaryModalNode(info, '#secondaryTitle')
	if (resultTitle != null) {
		resultTitle.textContent = 'Filter Trades By Item'
	}
	var resultSubtitle = querySecondaryModalNode(info, '#secondarySubtitle')
	if (resultSubtitle != null) {
		resultSubtitle.textContent = ''
		resultSubtitle.style.display = "none"
	}
	var unreachableTrades = matchedTrades.length == 0 ? [] : tradesWithoutLoadedRow(matchedTrades)
	var shownRows = matchedTrades.length - unreachableTrades.length
	if (matchedTrades.length == 0) {
		info.textContent = `No inbound trade contains ${itemName}.`
	} else if (unreachableTrades.length > 0) {
		info.textContent = `${matchedTrades.length} inbound trade${matchedTrades.length == 1 ? '' : 's'} contain${matchedTrades.length == 1 ? 's' : ''} ${itemName}. The trade list shows ${parseInt(shownRows)}. Open the rest here.`
	} else {
		info.textContent = `${matchedTrades.length} inbound trade${matchedTrades.length == 1 ? '' : 's'} contain${matchedTrades.length == 1 ? 's' : ''} ${itemName}. The trade list now shows only ${matchedTrades.length == 1 ? 'it' : 'them'}.`
	}
	var resultHost = secondaryBody != null ? secondaryBody : info
	var staleSections = resultHost.getElementsByClassName('ropro-secondary-result-actions')
	for (var staleIndex = staleSections.length - 1; staleIndex >= 0; staleIndex--) {
		staleSections[staleIndex].remove()
	}
	var staleLists = resultHost.getElementsByClassName('ropro-trade-filter-open-list')
	for (var staleListIndex = staleLists.length - 1; staleListIndex >= 0; staleListIndex--) {
		staleLists[staleListIndex].remove()
	}
	if (unreachableTrades.length > 0) {
		resultHost.appendChild(buildTradeFilterOpenList(info, unreachableTrades))
	}
	var actions = document.createElement('div')
	actions.className = 'ropro-secondary-result-actions'
	actions.setAttribute('style', 'margin-top:14px;display:flex;flex-direction:column;align-items:center;gap:10px;')
	var primaryLabel = matchedTrades.length == 0 ? 'Back' : 'View Filtered Trades'
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	actions.innerHTML = `<p class="ropro-secondary-reload" style="margin:0;cursor:pointer;line-height:20px;">${'Search Again'}</p><a style="width:240px;color:white;background-color:rgb(0, 132, 221);display:inline-block;margin:0;" class="btn-growth-md btn-secondary-md ropro-secondary-close"><p style="font-weight:bold;color:white;">${primaryLabel}</p></a><p class="ropro-trade-filter-clear" style="margin:0;cursor:pointer;line-height:20px;">${'Show All Trades'}</p>`
	resultHost.appendChild(actions)
	var reloadButton = actions.getElementsByClassName('ropro-secondary-reload')[0]
	if (reloadButton != null) {
		reloadButton.addEventListener('click', function() {
			closeSecondary(getOwningSecondaryModal(info))
			setTimeout(function() {
				var filterButton = document.getElementById('filterTradesByItem')
				if (filterButton != null) {
					filterButton.click()
				}
			}, 500)
		})
	}
	var closeButton = actions.getElementsByClassName('ropro-secondary-close')[0]
	if (closeButton != null) {
		closeButton.addEventListener('click', function() {
			closeSecondary(getOwningSecondaryModal(info))
			closeTradePanelModal()
		})
	}
	var clearButton = actions.getElementsByClassName('ropro-trade-filter-clear')[0]
	if (clearButton != null) {
		clearButton.addEventListener('click', function() {
			clearTradeItemFilter()
			closeSecondary(getOwningSecondaryModal(info))
			closeTradePanelModal()
		})
	}
	applyTradePanelResultLayout(info, 440)
}

async function filterTradesByItem(info, item) {
	if (!isTradeVisualGateAllowed(moreTradePanelVisualGateState)) {
		showTradeVisualGateIssue(moreTradePanelVisualGateState)
		return
	}
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "filter")
		return
	}
	var itemName = stripTags(String(item != null && item.name != null ? item.name : ""))
	if (itemName.length == 0) {
		itemName = "this item"
	}
	var loadedTrades = await loadTradesWithCache("Inbound", info, "Inbound")
	if (loadedTrades == null) {
		showTradeListReadError(info, "The trade list did not change.")
		return
	}
	info.textContent = "Filtering Trades..."
	var filterResult = {}
	if (loadedTrades.length > 0) {
		var rawFilterResult = await fetchTradeLogicDecision("filter_by_item", {
			trades: loadedTrades,
			itemId: item.id
		})
		if (roproApiAdapter.isVerificationRequired(rawFilterResult)) {
			showTradePageVerificationNotice()
			showTradePanelVerificationPrompt(info, "filter")
			return
		}
		if (isTradeLogicErrorPayload(rawFilterResult)) {
			showTradePanelActionError(info,
				"Unable to filter trades right now. Please try again.")
			return
		}
		filterResult = parseTradeLogicPayload(rawFilterResult)
	}
	var matchedTradeIdSet = new Set(normalizeTradeLogicTradeIds(filterResult))
	var filteredTrades = []
	for (var j = 0; j < loadedTrades.length; j++) {
		var tradeId = parseInt(loadedTrades[j].id)
		if (!Number.isFinite(tradeId) || !matchedTradeIdSet.has(tradeId)) {
			continue
		}
		filteredTrades.push(loadedTrades[j])
	}
	setTradeItemFilter(matchedTradeIdSet)
	ensureTradeFilterChip(item.id, itemName)
	if (filteredTrades.length > 0) {
		info.textContent = "Loading Matched Trades..."
		await requestTradeListFill(matchedTradeIdSet)
		applyTradeItemFilterToLoadedRows()
	}
	showTradeFilterResults(info, itemName, filteredTrades)
}

async function cancelAllOutbounds(info) {
	info.textContent = "Loading Outbound Trades..."
	var trades = await fetchTradesType("Outbound")
	if (trades == null) {
		showTradeListReadError(info, "No trades were cancelled.")
		return
	}
	info.textContent = `Cancelling Trades... (0/${parseInt(trades.length)})`
	var declined = await declineTrades(trades, info)
	info.textContent = `Done. Cancelled ${parseInt(declined)} Trade${parseInt(declined) == 1 ? '' : 's'}`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Outbound')
}

async function cancelAllOutboundLosses(info, percentLoss) {
	if (!isTradeVisualGateAllowed(moreTradePanelVisualGateState)) {
		showTradeVisualGateIssue(moreTradePanelVisualGateState)
		return
	}
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "outbound_losses")
		return
	}
	var loadedTrades = await loadTradesWithCache("Outbound", info, "Outbound")
	if (loadedTrades == null) {
		showTradeListReadError(info, "No trades were cancelled.")
		return
	}
	if (loadedTrades.length === 0) {
		showTradePanelNoResult(info,
			`Done. Cancelled 0 Losses of ${parseInt(percentLoss)}% or more.`)
		return
	}
	var myUserId = await fetchUserID()
	info.textContent = "Analyzing Outbound Trades..."
	var rawLossResult = await fetchTradeLogicDecision("loss_threshold", {
		trades: loadedTrades,
		myUserId: myUserId,
		threshold: percentLoss
	})
	if (roproApiAdapter.isVerificationRequired(rawLossResult)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "outbound_losses")
		return
	}
	if (isTradeLogicErrorPayload(rawLossResult)) {
		showTradePanelActionError(info,
			"Unable to analyze outbound trades right now. Please try again.")
		return
	}
	var lossResult = parseTradeLogicPayload(rawLossResult)
	var winsLosses = normalizeTradeLogicLossSummary(lossResult)
	var declineTradeIds = keepSubmittedTradeIds(normalizeTradeLogicTradeIds(lossResult), loadedTrades, "trade_cancel_outbound_unsubmitted_id")
	var decline = []
	for (var i = 0; i < declineTradeIds.length; i++) {
		decline.push([declineTradeIds[i], 0])
	}
	// eslint-disable-next-line no-unsanitized/property -- HTML structure (<br>, <u>) with integer values from winsLosses summary
	info.innerHTML = `Analyzed Outbound Trades.<br><u style="font-size:13px;">Wins: ${winsLosses["wins"]} | Equal: ${winsLosses["equal"]} | Losses: ${winsLosses["losses"]} | Losses To Cancel: ${winsLosses["validLosses"]}</u>`
	info.textContent = `Cancelling Trades... (0/${parseInt(decline.length)})`
	var declined = await declineTrades(decline, info)
	info.textContent = `Done. Cancelled ${parseInt(declined)} Loss${parseInt(declined) == 1 ? '' : 'es'} of ${parseInt(percentLoss)}% or more.`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Outbound')
}

async function declineFlaggedTradeBotters(info) {
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "flagged_bots")
		return
	}
	info.textContent = "Loading Inbound Trades..."
	var trades = await fetchTradesType("Inbound")
	if (trades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	var users = new Set()
	for (var j = 0; j < trades.length; j++) {
		users.add(trades[j][1])
	}
	users = Array.from(users)
	if (users.length === 0) {
		showTradePanelNoResult(info, "Done. Declined 0 Bot Trades.")
		return
	}
	info.textContent = "Checking For Users You've Flagged..."
	var rawBotters = await fetchTradeBotters(users, "flagged")
	if (roproApiAdapter.isVerificationRequired(rawBotters)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "flagged_bots")
		return
	}
	if (!isTradeBotterPayloadUsable(rawBotters)) {
		showTradePanelActionError(info, "Unable to check flagged traders right now. No trades were declined.")
		return
	}
	var botters = new Set(normalizeTradeBotterIds(rawBotters))
	var botTrades = []
	for (var j = 0; j < trades.length; j++) {
		if (botters.has(parseInt(trades[j][1]))) {
			botTrades.push(trades[j])
		}
	}
	info.textContent = `Declining Trades... (0/${parseInt(botTrades.length)})`
	var declined = await declineTrades(botTrades, info)
	info.textContent = `Done. Declined ${parseInt(declined)} Bot Trade${parseInt(declined) == 1 ? '' : 's'}`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}

async function declineSuspectedTradeBotters(info) {
	if (isTradePageVerificationRequired()) {
		showTradePanelVerificationPrompt(info, "suspected_bots")
		return
	}
	var susSelectionNode = querySecondaryModalNode(info, '.sus-selection')
	var selectionText = susSelectionNode == null ? "" : susSelectionNode.textContent
	if (selectionText == "A Bit Sus" || selectionText == 'A Bit Sus') {
		selection = "bit_sus"
		selectionText2 = 'A Bit Sus'
	} else if (selectionText == "Kinda Sus" || selectionText == 'Kinda Sus') {
		selection = "kinda_sus"
		selectionText2 = 'Kinda Sus'
	} else if (selectionText == "Pretty Sus" || selectionText == 'Pretty Sus') {
		selection = "pretty_sus"
		selectionText2 = 'Pretty Sus'
	} else {
		selection = "mad_sus"
		selectionText2 = 'Mad Sus'
	}
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.textContent = "Loading Inbound Trades..."
	var trades = await fetchTradesType("Inbound")
	if (trades == null) {
		showTradeListReadError(info, "No trades were declined.")
		return
	}
	var users = new Set()
	for (var j = 0; j < trades.length; j++) {
		users.add(trades[j][1])
	}
	users = Array.from(users)
	if (users.length === 0) {
		showTradePanelNoResult(info, "Done. Declined 0 Suspected Bot Trades.")
		return
	}
	info.textContent = "Checking For Traders Who Are " + selectionText2 + "..."
	var rawBotters = await fetchTradeBotters(users, selection)
	if (roproApiAdapter.isVerificationRequired(rawBotters)) {
		showTradePageVerificationNotice()
		showTradePanelVerificationPrompt(info, "suspected_bots")
		return
	}
	if (!isTradeBotterPayloadUsable(rawBotters)) {
		showTradePanelActionError(info, "Unable to check suspected traders right now. No trades were declined.")
		return
	}
	var botters = new Set(normalizeTradeBotterIds(rawBotters))
	await timeout(5000)
	var botTrades = []
	for (var j = 0; j < trades.length; j++) {
		if (botters.has(parseInt(trades[j][1]))) {
			botTrades.push(trades[j])
		}
	}
	info.textContent = `Declining Trades... (0/${parseInt(botTrades.length)})`
	var declined = await declineTrades(botTrades, info)
	info.textContent = `Done. Declined ${parseInt(declined)} Suspected Bot Trade${parseInt(declined) == 1 ? '' : 's'}`
	info.parentNode.childNodes[0].style.width = "60px"
	info.parentNode.childNodes[0].style.margin = "-15px"
	info.parentNode.childNodes[0].style.marginRight = "-5px"
	info.parentNode.childNodes[0].style.marginBottom = "-10px"
	info.parentNode.childNodes[0].src = chrome.runtime.getURL('/images/checkmark.png')
	appendTradePanelBackButton(info, 16)
	applyTradePanelResultLayout(info, 420)
	refreshTradeRowsAndCloseTradePanel('Inbound')
}



function addTradePanelSecondaryCloseButton(secondaryModal) {
	if (secondaryModal == null || secondaryModal.getElementsByClassName('trade-panel-secondary-close').length > 0) {
		return
	}
	var closeButton = document.createElement('button')
	closeButton.type = 'button'
	closeButton.className = 'trade-panel-secondary-close'
	closeButton.setAttribute('aria-label', 'Close trade panel modal')
	closeButton.innerText = '×'
	closeButton.style.position = 'absolute'
	closeButton.style.top = '8px'
	closeButton.style.right = '12px'
	closeButton.style.width = '34px'
	closeButton.style.height = '34px'
	closeButton.style.border = '1px solid rgba(255,255,255,0.35)'
	closeButton.style.borderRadius = '8px'
	closeButton.style.background = 'rgba(20,22,26,0.95)'
	closeButton.style.color = 'white'
	closeButton.style.fontSize = '30px'
	closeButton.style.lineHeight = '26px'
	closeButton.style.padding = '0'
	closeButton.style.cursor = 'pointer'
	closeButton.style.zIndex = '10002'
	closeButton.addEventListener('click', function(e) {
		e.preventDefault()
		e.stopPropagation()
		closeTradePanelModal()
	})
	secondaryModal.appendChild(closeButton)
}

function getSecondaryModalInnerContentContainers(secondaryModal) {
	if (secondaryModal == null || typeof secondaryModal.querySelectorAll !== 'function') {
		return []
	}
	return secondaryModal.querySelectorAll('div[style*="position:absolute"][style*="top:110px"]')
}

function applySecondaryModalViewportLayout(secondaryModal) {
	if (secondaryModal == null) {
		return
	}
	var viewportWidth = Number.isFinite(window.innerWidth) && window.innerWidth > 0 ? window.innerWidth : TRADE_PANEL_SECONDARY_DEFAULT_WIDTH_PX
	var viewportHeight = Number.isFinite(window.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 720
	var modalWidth = Math.min(TRADE_PANEL_SECONDARY_DEFAULT_WIDTH_PX, Math.max(TRADE_PANEL_SECONDARY_MIN_WIDTH_PX, viewportWidth - 24))
	secondaryModal.style.width = modalWidth + "px"
	secondaryModal.style.left = "calc(50% - " + Math.round(modalWidth / 2) + "px)"
	secondaryModal.style.maxHeight = Math.max(260, viewportHeight - 24) + "px"
	secondaryModal.style.overflowY = "auto"
	secondaryModal.style.overflowX = "hidden"
	var secondaryHeader = secondaryModal.getElementsByTagName('h2')[0]
	if (secondaryHeader != null) {
		secondaryHeader.style.width = Math.max(240, modalWidth - 50) + "px"
	}
	var contentContainers = getSecondaryModalInnerContentContainers(secondaryModal)
	for (var i = 0; i < contentContainers.length; i++) {
		var contentContainer = contentContainers[i]
		contentContainer.style.width = Math.max(240, modalWidth - 50) + "px"
		contentContainer.style.height = "auto"
		contentContainer.style.maxHeight = Math.max(160, viewportHeight - 220) + "px"
		contentContainer.style.overflowY = "auto"
		contentContainer.style.overflowX = "hidden"
		contentContainer.style.paddingBottom = "14px"
	}
	var modalHeight = secondaryModal.getBoundingClientRect().height
	if (!Number.isFinite(modalHeight) || modalHeight <= 0) {
		return
	}
	var top = Math.max(12, Math.round((viewportHeight - modalHeight) / 2))
	secondaryModal.style.top = top + "px"
}

function scheduleSecondaryModalViewportLayout(secondaryModal) {
	if (secondaryModal == null) {
		return
	}
	applySecondaryModalViewportLayout(secondaryModal)
	setTimeout(function() {
		applySecondaryModalViewportLayout(secondaryModal)
	}, 0)
	setTimeout(function() {
		applySecondaryModalViewportLayout(secondaryModal)
	}, 80)
}

function observeSecondaryModalLayout(secondaryModal) {
	if (secondaryModal == null || typeof MutationObserver === "undefined") {
		return
	}
	if (secondaryModal.__roproLayoutObserver != null && typeof secondaryModal.__roproLayoutObserver.disconnect === "function") {
		secondaryModal.__roproLayoutObserver.disconnect()
	}
	var observer = new MutationObserver(function() {
		scheduleSecondaryModalViewportLayout(secondaryModal)
	})
	observer.observe(secondaryModal, {childList: true, subtree: true, characterData: true})
	secondaryModal.__roproLayoutObserver = observer
}

function disconnectSecondaryModalLayoutObserver(secondaryModal) {
	if (secondaryModal == null) {
		return
	}
	if (secondaryModal.__roproLayoutObserver != null && typeof secondaryModal.__roproLayoutObserver.disconnect === "function") {
		secondaryModal.__roproLayoutObserver.disconnect()
	}
	secondaryModal.__roproLayoutObserver = null
}

function getTradePanelBaseModalContent() {
	if (document.getElementsByClassName('upgrade-modal-content').length > 0) {
		return document.getElementsByClassName('upgrade-modal-content')[0]
	}
	if (document.getElementsByClassName('upgrade-modal-content-tertiary').length > 0) {
		return document.getElementsByClassName('upgrade-modal-content-tertiary')[0]
	}
	if (document.getElementsByClassName('upgrade-modal-content-secondary').length > 0) {
		return document.getElementsByClassName('upgrade-modal-content-secondary')[0]
	}
	return null
}

function isTradePanelClickInsideNode(e, node) {
	if (node == null) {
		return false
	}
	if (typeof e.composedPath === 'function') {
		var path = e.composedPath()
		for (var i = 0; i < path.length; i++) {
			if (path[i] === node) {
				return true
			}
		}
	}
	return node.contains(e.target)
}

function handleTradePanelBackdropClick(e) {
	var secondaryModal = document.getElementById('secondaryModal')
	var baseModalContent = getTradePanelBaseModalContent()
	if (secondaryModal != null) {
		if (isTradePanelClickInsideNode(e, secondaryModal) || isTradePanelClickInsideNode(e, baseModalContent)) {
			return
		}
		closeTradePanelModal()
		return
	}
	if (baseModalContent != null && !isTradePanelClickInsideNode(e, baseModalContent)) {
		closeTradePanelModal()
	}
}

function openSecondary(secondary) {
	if (secondary == null) {
		return
	}
	var modal = document.getElementsByClassName('upgrade-modal-content').length > 0 ? document.getElementsByClassName('upgrade-modal-content')[0] : document.getElementsByClassName('upgrade-modal-content-tertiary')[0]
	if (typeof modal != 'undefined') {
		modal.classList.remove('upgrade-modal-content')
		modal.classList.remove('upgrade-modal-content-tertiary')
		modal.classList.add('upgrade-modal-content-secondary')
		secondary.classList.add('ropro-trade-panel-secondary-modal')
		modal.parentNode.appendChild(secondary)
		var secondaryBackLabel = secondary.querySelector('#secondaryCancel p')
		if (secondaryBackLabel != null) {
			secondaryBackLabel.innerText = 'Back'
		}
		addTradePanelSecondaryCloseButton(secondary)
		observeSecondaryModalLayout(secondary)
		scheduleSecondaryModalViewportLayout(secondary)
		secondary.style.display = "block"
		setTimeout(function() {
			scheduleSecondaryModalViewportLayout(secondary)
		}, 10)
	}
}

function closeSecondary(secondaryModal) {
	if (document.getElementsByClassName('upgrade-modal-content-secondary').length > 0) {
		var modal = document.getElementsByClassName('upgrade-modal-content-secondary')[0]
		modal.classList.remove('upgrade-modal-content-secondary')
		modal.classList.add('upgrade-modal-content-tertiary')
	}
	var closingModal = secondaryModal != null ? secondaryModal : document.getElementById('secondaryModal')
	if (closingModal == null) {
		return
	}
	disconnectSecondaryModalLayoutObserver(closingModal)
	closingModal.removeAttribute('id')
	closingModal.style.left = "2000px"
	setTimeout(function(){
		closingModal.remove()
	}, 400)
}

async function addTradePanel() {
	var currentMoreTradePanelGate = await refreshMoreTradePanelGateState()
	var hasRexTradePanel = isTradeVisualGateAllowed(currentMoreTradePanelGate)
	var showRexUpgrade = isTradeVisualGateUpsellEligible(currentMoreTradePanelGate)
	tradePanelHTML = `<div id="tradePanelModal" class="upgrade-modal ropro-upgrade-modal" style="z-index: 100000; display: block;">
		<div style="z-index:10000;display:block;overflow:visible;" class="upgrade-modal ropro-upgrade-modal">
			<div style="background-color:#232527;position:absolute;width:600px;height:800px;left:calc(50% - 300px);top:calc(50% - 400px);" class="dark-theme modal-content upgrade-modal-content ropro-upgrade-card ropro-trade-panel-card">
				<span aria-label="${'Close trade panel modal'}" style="font-size:30px;line-height:30px;" class="upgrade-modal-close ropro-upgrade-close ropro-trade-panel-close">×</span>
				<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;">
					<img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}">
					<p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p>
				</h2>
				<video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance9.webm" autoplay="" loop="" muted=""></video>
				<a href="https://ropro.io#plus" target="_blank"></a>
				<div style="position:absolute;top:110px;width:550px;left:25px;overflow:visible;">
					<li class="panel-button" style="display: block;margin:10px;position:relative">
						<a style="width:100%;color:white;background-color:#0077CC;" class="btn-growth-md btn-secondary-md" id="declineAllInbounds">
							<img src="${chrome.runtime.getURL('/images/inbound_icon.png')}" style="width:20px;float:left;">
							<p style="font-weight:bold;color:white;">${'Decline All Inbounds'}</p>
						</a>
						<span style="position:absolute;top:-3px;left:535px;width:210px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline all trades you have inbound.'}</span>
					</li>
					<li class="panel-button" style="display: block;margin:10px;position:relative;">
						<a style="width:100%;color:white;background-color:#0077CC;" class="btn-growth-md btn-secondary-md" id="cancelAllOutbounds">
							<img src="${chrome.runtime.getURL('/images/inbound_icon.png')}" style="width:20px;float:left;transform: scaleX(-1);">
							<p style="font-weight:bold;color:white;">${'Cancel All Outbounds'}</p>
						</a>
						<span style="position:absolute;top:-3px;left:535px;width:210px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Cancel all trades you have outbound.'}</span>
					</li>
					<li class="panel-button" style="display: block;margin:10px;position:relative;">
						<a style="width:100%;color:white;background-color:#0077CC;" class="btn-growth-md btn-secondary-md" id="declineFlaggedTradeBotters">
							<img src="${chrome.runtime.getURL('/images/robot_white2.png')}" style="margin:-3px;width:30px;float:left;transform: scaleX(-1);">
							<p style="font-weight:bold;color:white;">${"Decline Trade Botters You've Flagged"}</p>
						</a>
						<span style="position:absolute;top:-15px;left:535px;width:210px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline all trades from users you have flagged as trade bots.'}</span>
					</li>
					<li class="panel-button" style="display: block;margin:10px;position:relative;">
						<a style="width:100%;color:white;background-color:#0077CC;" class="btn-growth-md btn-secondary-md" id="declineSuspectedTradeBotters">
							<img src="${chrome.runtime.getURL('/images/robot_white2.png')}" style="margin:-3px;width:30px;float:left;transform: scaleX(-1);">
							<p style="font-weight:bold;color:white;">${'Decline Suspected Trade Botters'}</p>
						</a>
						<span style="position:absolute;top:-30px;left:535px;width:210px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline all trades from users who are suspected to be trade botters based on RoPro community flags.'}</span>
					</li>
					<li class="panel-button" style="display: block;margin:10px;padding-bottom:15px;border-bottom: 3px solid #FFFFFF;position:relative;">
						<a style="width:100%;color:white;background-color:#0077CC;" class="btn-growth-md btn-secondary-md" id="declineOldTrades">
							<img src="${chrome.runtime.getURL('/images/timer_light.svg')}" style="width:30px;float:left;filter:invert(1);margin-left:-3px;margin-top:-2px;margin-bottom:-5px;">
							<p style="font-weight:bold;color:white;">${'Decline Old Trades'}</p>
						</a>
						<span style="position:absolute;top:-15px;left:535px;width:210px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline trades which are older than a certain age in hours/days.'}</span>
					</li>
						<li style="display: block;margin:10px;height:55px;">
							<div style="float:left;">
								<p style="font-weight:bold;color:white;font-size:23px;text-align:left;">${'RoPro Rex Features'}</p>
								<p id="outfitSubtitle" style="margin-top:-2px;font-size:13px;width:350px;line-height:13px;" class="ng-binding nameAndSaveText">${'These advanced Trade Panel actions are available on RoPro Rex only.'}</p>
							</div>
							<div style="float:right;${showRexUpgrade ? '' : 'display:none;'}">
							<a href="#" id="tradePanelUpgradeNow" style="width:180px;height:50px;color:white;" class="btn-growth-md btn-secondary-md">
								<p style="margin-top:3px;font-weight:bold;color:white;">${'Upgrade to Rex'}</p>
							</a>
							</div>
						</li>
							<li class="panel-button" style="display: block;margin:10px;position:relative;">
									<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="declineAllInboundLosses">
										<img class="ropro-trade-panel-loss-arrow-icon" src="${chrome.runtime.getURL('/images/down_arrow.png')}" style="width:20px;float:left;filter:${hasRexTradePanel ? 'contrast(0) sepia(400%) hue-rotate(190deg) brightness(1000%)' : 'brightness(0) invert(1)'};">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Decline All Inbound Losses'}</p>
								</a>
								<span style="position:absolute;top:-45px;left:535px;width:250px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline inbound trades in which you lose beyond a certain threshold. Uses Rolimons values.'}</span>
								</li>
							<li class="panel-button" style="display: block;margin:10px;position:relative;">
									<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="cancelAllOutboundLosses">
										<img class="ropro-trade-panel-loss-arrow-icon" src="${chrome.runtime.getURL('/images/down_arrow.png')}" style="width:20px;float:left;filter:${hasRexTradePanel ? 'contrast(0) sepia(100%) hue-rotate(190deg) brightness(1000%)' : 'brightness(0) invert(1)'};">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Cancel All Outbound Losses'}</p>
								</a>
								<span style="position:absolute;top:-45px;left:535px;width:250px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline outbound trades in which you lose beyond a certain threshold. Uses Rolimons values.'}</span>					</li>
							<li class="panel-button" style="display: block;margin:10px;position:relative">
								<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="declineInvalidInbounds">
									<img src="${chrome.runtime.getURL('/images/inbound_icon.png')}" style="width:20px;float:left;filter:contrast(0) sepia(100%) hue-rotate(190deg) brightness(1000%) ${hasRexTradePanel ? '' : 'invert(0.5)'};">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Decline Invalid Inbounds'}</p>
								</a>
								<span style="position:absolute;top:-35px;left:535px;width:250px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline inbound trades in which either you or the other player no longer have one of the items being offered (impossible trades).'}</span>
							</li>
							<li class="panel-button" style="display: block;margin:10px;position:relative;">
								<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="declineProjectedInbounds">
									<img src="${chrome.runtime.getURL('/images/inbound_icon.png')}" style="width:20px;float:left;filter:contrast(0) sepia(100%) hue-rotate(190deg) brightness(1000%) ${hasRexTradePanel ? '' : 'invert(0.5)'};">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Decline Projected Inbounds'}</p>
								</a>
								<span style="position:absolute;top:-17px;left:535px;width:250px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Decline inbound trades from which you would receive a projected item.'}</span>
							</li>
							<li class="panel-button" style="display: block;margin:10px;position:relative;">
								<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="filterTradesByItem">
									<img src="${chrome.runtime.getURL('/images/dominusicon.png')}" style="width:27px;float:left;margin-left:-3px;filter: ${hasRexTradePanel ? '' : 'invert(0.5)'};">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Filter Trades By Item'}</p>
								</a>
								<span style="position:absolute;top:-15px;left:535px;width:250px;background-color:black;padding:10px;border-radius:10px;display:none;" class="panel-button-info">${'Filter your inbound trades list by trades which contain a certain item.'}</span>
							</li>
							<li class="panel-button" style="display: block;margin:10px;display:none;position:relative;">
								<a style="width:100%;color:white;background-color:#${hasRexTradePanel ? '0077CC' : 'D8D8D8'};${hasRexTradePanel ? '' : 'cursor:not-allowed;'}" class="btn-growth-md btn-secondary-md ropro-trade-panel-plus-feature${hasRexTradePanel ? '' : ' ropro-trade-panel-plus-feature-locked'}" id="upgrade-now-button">
									<img src="${chrome.runtime.getURL('/images/chart_icon.svg')}" style="width:27px;float:left;filter:contrast(0) sepia(100%) hue-rotate(190deg) brightness(1000%) ${hasRexTradePanel ? '' : 'invert(0.5)'};margin:-3px;">
									<p class="ropro-trade-panel-plus-feature-label" style="font-weight:bold;color:${hasRexTradePanel ? 'white' : '#939393'};">${'Calculate Daily Profit'}</p>
								</a>
							</li>
				</div>
			</div>
		</div>
	</div>`
	tradePanelDiv = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	tradePanelDiv.innerHTML = tradePanelHTML
	document.body.appendChild(tradePanelDiv)
	var tradePanelModal = document.getElementById('tradePanelModal')
	if (tradePanelModal != null) {
		tradePanelModal.addEventListener('click', handleTradePanelBackdropClick)
		var tradePanelCloseButton = tradePanelModal.getElementsByClassName('upgrade-modal-close')[0]
		if (tradePanelCloseButton != null) {
			tradePanelCloseButton.addEventListener('click', function(e) {
				e.preventDefault()
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'tradePanel',
					element: 'trade_panel_close',
					tag: 'BUTTON',
					text: 'Close',
					page: location.pathname
				});
				closeTradePanelModal()
			})
		}
		var tradePanelUpgradeNow = document.getElementById('tradePanelUpgradeNow')
		if (tradePanelUpgradeNow != null) {
			tradePanelUpgradeNow.addEventListener('click', function(e) {
				e.preventDefault()
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'tradePanel',
					element: 'trade_panel_upgrade_now',
					tag: 'A',
					text: 'Upgrade Now',
					page: location.pathname
				});
				openMoreTradePanelUpgradeModal()
			})
		}
	}
	$("#declineAllInbounds").click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_all_inbounds',
			tag: 'A',
			text: 'Decline All Inbounds',
			page: location.pathname
		});
		secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:275px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
		<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
		<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline All Inbounds?'}</h3></li>
		<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
		<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
		</div>`
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = secondaryHTML
		var secondary = div.firstChild
		openSecondary(secondary)
		$(secondary).find("#secondaryCancel").click(function(){
			closeSecondary(secondary)
		})
		$(secondary).find("#secondaryContinue").click(function(){
			$(secondary).find("#secondaryContinue").get(0).style.display = "none"
			$(secondary).find("#secondaryCancel").get(0).style.display = "none"
			// eslint-disable-next-line no-unsanitized/property
			$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining All Inbounds...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
			$(secondary).find("#secondaryBody").get(0).style.display = "block"
			declineAllInbounds($(secondary).find("#secondaryInfo").get(0))
		})
	})
	$("#cancelAllOutbounds").click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'cancel_all_outbounds',
			tag: 'A',
			text: 'Cancel All Outbounds',
			page: location.pathname
		});
		secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:275px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
		<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
		<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Cancel All Outbounds?'}</h3></li>
		<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
		<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
		</div>`
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = secondaryHTML
		var secondary = div.firstChild
		openSecondary(secondary)
		$(secondary).find("#secondaryCancel").click(function(){
			closeSecondary(secondary)
		})
		$(secondary).find("#secondaryContinue").click(function(){
			$(secondary).find("#secondaryContinue").get(0).style.display = "none"
			$(secondary).find("#secondaryCancel").get(0).style.display = "none"
			// eslint-disable-next-line no-unsanitized/property
			$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Cancelling all outbounds...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
			$(secondary).find("#secondaryBody").get(0).style.display = "block"
			cancelAllOutbounds($(secondary).find("#secondaryInfo").get(0))
		})
	})
	$("#declineFlaggedTradeBotters").click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_flagged_trade_botters',
			tag: 'A',
			text: 'Decline Flagged Trade Botters',
			page: location.pathname
		});
		secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:275px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
		<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
		<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${"Decline Users You've Flagged as Trade Botters?"}</h3></li>
		<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
		<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
		</div>`
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = secondaryHTML
		var secondary = div.firstChild
		openSecondary(secondary)
		$(secondary).find("#secondaryCancel").click(function(){
			closeSecondary(secondary)
		})
		$(secondary).find("#secondaryContinue").click(function(){
			$(secondary).find("#secondaryContinue").get(0).style.display = "none"
			$(secondary).find("#secondaryCancel").get(0).style.display = "none"
			// eslint-disable-next-line no-unsanitized/property
			$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${"Declining Users You've Flagged..."}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
			$(secondary).find("#secondaryBody").get(0).style.display = "block"
			declineFlaggedTradeBotters($(secondary).find("#secondaryInfo").get(0))
		})
	})
	$("#declineSuspectedTradeBotters").click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_suspected_trade_botters',
			tag: 'A',
			text: 'Decline Suspected Trade Botters',
			page: location.pathname
		});
					secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:430px;left:2000px;top:calc(50% - 215px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
		<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
		<div style="position:absolute;top:110px;width:550px;height:340px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline Suspected Trade Botters?'}</h3></li>
		<div style="margin-left:140px;height:150px;"><p>${'Decline Traders Who Are:'}</p>
		<div id="susDropdown" style="overflow:visible;margin-top:-5px;margin-left:0px;float:left;width:150px;margin-left:25px;" class="input-group-btn">
		<button type="button" style="border-radius:0px;border:none;" class="input-dropdown-btn" data-toggle="dropdown" aria-expanded="false"> 
		<span class="rbx-selection-label sus-selection ng-binding" style="width:110px;overflow:hidden;" ng-bind="layout.selectedTab.label">${'Kinda Sus'}</span> 
		<span class="icon-down-16x16"></span></button>
		<ul style="max-height:160px;overflow-y:auto;width:140px;" id="genreOptions" data-toggle="dropdown-menu" class="dropdown-menu" role="menu"> 
		<li>
		<a genre="A Bit Sus" class="susChoice">
			<span ng-bind="tab.label" class="ng-binding">${'A Bit Sus'}</span>
		</a></li><li>
		<a genre="Kinda Sus" class="susChoice">
			<span ng-bind="tab.label" class="ng-binding">${'Kinda Sus'}</span>
		</a></li><li>
		<a genre="Pretty Sus" class="susChoice">
			<span ng-bind="tab.label" class="ng-binding">${'Pretty Sus'}</span>
		</a></li><li>
		<a genre="Mad Sus" class="susChoice">
			<span ng-bind="tab.label" class="ng-binding">${'Mad Sus'}</span>
		</a></li></ul></div></div>
		<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
		<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
		</div>`
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = secondaryHTML
		var secondary = div.firstChild
		openSecondary(secondary)
		$(secondary).find(".susChoice").click(function(){
			$(secondary).find(".sus-selection").get(0).textContent = stripTags(this.getAttribute("genre"))
		})
		$(secondary).find("#secondaryCancel").click(function(){
			closeSecondary(secondary)
		})
		$(secondary).find("#secondaryContinue").click(function(){
			$(secondary).find("#susDropdown").get(0).parentNode.style.display = "none"
			$(secondary).find("#secondaryContinue").get(0).style.display = "none"
			$(secondary).find("#secondaryCancel").get(0).style.display = "none"
			// eslint-disable-next-line no-unsanitized/property
			$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining Suspected Trade Bots...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p><br>`
			$(secondary).find("#secondaryBody").get(0).style.display = "block"
			declineSuspectedTradeBotters($(secondary).find("#secondaryInfo").get(0))
		})
	})
	$("#declineOldTrades").click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_old_trades',
			tag: 'A',
			text: 'Decline Old Trades',
			page: location.pathname
		});
		secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:470px;left:2000px;top:calc(50% - 235px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
		<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
		<div style="position:absolute;top:110px;width:550px;height:380px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline Old Trades?'}</h3></li>
		<div style="margin-left:145px;height:145px;"><div id="minimumAgeDiv"><p style="margin-left:40px;">${'Minimum Trade Age:'}</p>
		<div style="float:left;width:350px;margin-left:0px;margin-top:-2px;">
		<input id="lossPercentage" oninput="this.nextElementSibling.childNodes[0].value = (this.value <= 24 ? this.value : Math.round(this.value / 24)) + (this.value <= 24 ? ' hour' + (this.value == 1 ? '' : 's') + ' old': ' day' + (Math.round(this.value / 24) == 1 ? '' : 's') + ' old')" value="24" max="108" min="0" type="range" style="float: left; width: 150px; height: 30px; margin-top: 2px;" step="1">
		<div style="margin-top:5px;"><output style="margin-left:10px;font-size:14px;height:30px;">24 hours old</output></div>
		</div></div>
		<div id="susDropdown" style="overflow:visible;margin-top:5px;margin-left:0px;float:left;width:167px;margin-left:25px;" class="input-group-btn">
		<button type="button" style="border-radius:0px;border:none;" class="input-dropdown-btn" data-toggle="dropdown" aria-expanded="false"> 
		<p style="margin-left:30px;">${'Trade Type:'}</p>
		<span class="rbx-selection-label trade-selection ng-binding" style="width:110px;overflow:hidden;text-align:center;margin-left:17px;" ng-bind="layout.selectedTab.label">Inbound</span> 
		<span class="icon-down-16x16"></span></button>
		<ul style="max-height:140px;overflow-y:auto;width:200px;" id="genreOptions" data-toggle="dropdown-menu" class="dropdown-menu" role="menu">
		<li><a genre="Inbound" class="tradeChoice">
			<span ng-bind="tab.label" class="ng-binding">${'Inbound Trades'}</span>
		</a></li>
		<li><a genre="Outbound" class="tradeChoice">
			<span ng-bind="tab.label" class="ng-binding">${'Outbound Trades'}</span>
		</a></li>
		</ul>
		</div>
		</div>
		<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
		<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
		</div>`
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = secondaryHTML
		var secondary = div.firstChild
		openSecondary(secondary)
		$(secondary).find(".tradeChoice").click(function(){
			$(secondary).find(".trade-selection").get(0).textContent = stripTags(this.getAttribute("genre"))
		})
		$(secondary).find("#secondaryCancel").click(function(){
			closeSecondary(secondary)
		})
		$(secondary).find("#secondaryContinue").click(function(){
			$(secondary).find("#minimumAgeDiv").get(0).parentNode.style.display = "none"
			$(secondary).find("#secondaryContinue").get(0).style.display = "none"
			$(secondary).find("#secondaryCancel").get(0).style.display = "none"
			// eslint-disable-next-line no-unsanitized/property
			$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining Old Trades...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
			$(secondary).find("#secondaryBody").get(0).style.display = "block"
			var tradeSelection = secondary.querySelector('.trade-selection')
			declineOldTrades($(secondary).find("#secondaryInfo").get(0), parseInt($(secondary).find("#lossPercentage").get(0).value), tradeSelection == null ? "Inbound" : tradeSelection.textContent)
		})
	})
	$("#declineAllInboundLosses").click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_all_inbound_losses',
			tag: 'A',
			text: 'Decline Inbound Losses',
			page: location.pathname
		});
		var moreTradePanelGate = await refreshMoreTradePanelGateState()
		if (isTradeVisualGateAllowed(moreTradePanelGate)) {
				secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:390px;left:2000px;top:calc(50% - 180px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
			<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
			<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline Inbound Losses?'}</h3></li>
			<div style="margin-left:145px;height:50px;"><div id="minimumLossDiv"><p>${'Minimum Value Loss Percentage:'}</p>
			<div style="float:left;width:350px;margin-left:0px;margin-top:-2px;">

			<input id="lossPercentage" oninput="this.nextElementSibling.childNodes[0].value = this.value + '% Value Loss' + (this.value == 0 ? ' (Equal)' : '')" value="10" max="100" min="0" type="range" style="float: left; width: 150px; height: 30px; margin-top: 2px;" step="5">

			<div style="margin-top:5px;"><output style="margin-left:10px;font-size:14px;height:30px;">10% Value Loss</output></div>
			</div></div></div>
			<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
			<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
			</div>`
			var div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = secondaryHTML
			var secondary = div.firstChild
			openSecondary(secondary)
			$(secondary).find("#secondaryCancel").click(function(){
				closeSecondary(secondary)
			})
			$(secondary).find("#secondaryContinue").click(function(){
				$(secondary).find("#minimumLossDiv").get(0).parentNode.style.display = "none"
				$(secondary).find("#secondaryContinue").get(0).style.display = "none"
				$(secondary).find("#secondaryCancel").get(0).style.display = "none"
				// eslint-disable-next-line no-unsanitized/property
				$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining Inbound Losses...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
				$(secondary).find("#secondaryBody").get(0).style.display = "block"
				declineAllInboundLosses($(secondary).find("#secondaryInfo").get(0), parseInt($(secondary).find("#lossPercentage").get(0).value))
			})
		} else if (isTradeVisualGateUpsellEligible(moreTradePanelGate)) {
			openMoreTradePanelUpgradeModal()
		} else {
			showTradeVisualGateIssue(moreTradePanelGate)
		}
	})
	$("#cancelAllOutboundLosses").click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'cancel_all_outbound_losses',
			tag: 'A',
			text: 'Cancel Outbound Losses',
			page: location.pathname
		});
		var moreTradePanelGate = await refreshMoreTradePanelGateState()
		if (isTradeVisualGateAllowed(moreTradePanelGate)) {
			secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:325px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
			<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
			<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Cancel Outbound Losses?'}</h3></li>
			<div style="margin-left:145px;height:50px;"><div id="minimumLossDiv"><p>${'Minimum Value Loss Percentage:'}</p>
			<div style="float:left;width:350px;margin-left:0px;margin-top:-2px;">

			<input id="lossPercentage" oninput="this.nextElementSibling.childNodes[0].value = this.value + '% Value Loss' + (this.value == 0 ? ' (Equal)' : '')" value="10" max="100" min="0" type="range" style="float: left; width: 150px; height: 30px; margin-top: 2px;" step="5">
			<div style="margin-top:5px;"><output style="margin-left:10px;font-size:14px;height:30px;">10% Value Loss</output></div>
			</div></div></div>
			<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
			<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
			</div>`
			var div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = secondaryHTML
			var secondary = div.firstChild
			openSecondary(secondary)
			$(secondary).find("#secondaryCancel").click(function(){
				closeSecondary(secondary)
			})
			$(secondary).find("#secondaryContinue").click(function(){
				$(secondary).find("#minimumLossDiv").get(0).parentNode.style.display = "none"
				$(secondary).find("#secondaryContinue").get(0).style.display = "none"
				$(secondary).find("#secondaryCancel").get(0).style.display = "none"
				// eslint-disable-next-line no-unsanitized/property
				$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Cancelling Outbound Losses...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
				$(secondary).find("#secondaryBody").get(0).style.display = "block"
				cancelAllOutboundLosses($(secondary).find("#secondaryInfo").get(0), parseInt($(secondary).find("#lossPercentage").get(0).value))
			})
		} else if (isTradeVisualGateUpsellEligible(moreTradePanelGate)) {
			openMoreTradePanelUpgradeModal()
		} else {
			showTradeVisualGateIssue(moreTradePanelGate)
		}
	})
	$("#declineInvalidInbounds").click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_invalid_inbounds',
			tag: 'A',
			text: 'Decline Invalid Inbounds',
			page: location.pathname
		});
		var moreTradePanelGate = await refreshMoreTradePanelGateState()
		if (isTradeVisualGateAllowed(moreTradePanelGate)) {
			secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:275px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
			<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
			<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline Invalid Inbounds?'}</h3></li>
			<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
			<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
			</div>`
			var div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = secondaryHTML
			var secondary = div.firstChild
			openSecondary(secondary)
			$(secondary).find("#secondaryCancel").click(function(){
				closeSecondary(secondary)
			})
			$(secondary).find("#secondaryContinue").click(function(){
				$(secondary).find("#secondaryContinue").get(0).style.display = "none"
				$(secondary).find("#secondaryCancel").get(0).style.display = "none"
				// eslint-disable-next-line no-unsanitized/property
				$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining Invalid Inbounds...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p>`
				$(secondary).find("#secondaryBody").get(0).style.display = "block"
				declineInvalidInbounds($(secondary).find("#secondaryInfo").get(0))
			})
		} else if (isTradeVisualGateUpsellEligible(moreTradePanelGate)) {
			openMoreTradePanelUpgradeModal()
		} else {
			showTradeVisualGateIssue(moreTradePanelGate)
		}
	})
	$("#declineProjectedInbounds").click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'decline_projected_inbounds',
			tag: 'A',
			text: 'Decline Projected Inbounds',
			page: location.pathname
		});
		var moreTradePanelGate = await refreshMoreTradePanelGateState()
		if (isTradeVisualGateAllowed(moreTradePanelGate)) {
			secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:325px;left:2000px;top:calc(50% - 150px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
			<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
			<div style="position:absolute;top:110px;width:550px;height:250px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Decline Projected Item Inbounds?'}</h3></li>
			<p style="margin-top:6px;text-align:center;font-size:13px;">${'Projected item inbound cancellation uses Rolimons values.'}</p>
			<li id="secondaryBody" style="display:none;margin:10px;margin-top:20px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
			<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#0077CC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryContinue"><p style="font-weight:bold;color:white;">${'Continue'}</p></a></li></div>
			</div>`
			var div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = secondaryHTML
			var secondary = div.firstChild
			openSecondary(secondary)
			$(secondary).find("#secondaryCancel").click(function(){
				closeSecondary(secondary)
			})
			$(secondary).find("#secondaryContinue").click(function(){
				$(secondary).find("#secondaryContinue").get(0).style.display = "none"
				$(secondary).find("#secondaryCancel").get(0).style.display = "none"
				// eslint-disable-next-line no-unsanitized/property
				$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Declining Projected Item Inbounds...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p><br>`
				$(secondary).find("#secondaryBody").get(0).style.display = "block"
				declineProjectedInbounds($(secondary).find("#secondaryInfo").get(0))
			})
		} else if (isTradeVisualGateUpsellEligible(moreTradePanelGate)) {
			openMoreTradePanelUpgradeModal()
		} else {
			showTradeVisualGateIssue(moreTradePanelGate)
		}
	})
	$("#filterTradesByItem").click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'tradePanel',
			element: 'filter_trades_by_item',
			tag: 'A',
			text: 'Filter Trades by Item',
			page: location.pathname
		});
		var moreTradePanelGate = await refreshMoreTradePanelGateState()
		if (isTradeVisualGateAllowed(moreTradePanelGate)) {
			secondaryHTML = `<div style="background-color:#232527;position:absolute;width:600px;height:560px;left:2000px;top:calc(50% - 280px);" id="secondaryModal" class="dark-theme modal-content secondary-modal-content">
			<h2 style="padding-bottom:5px;border-bottom: 3px solid #FFFFFF;font-family:'HCo Gotham SSm', Arial, Helvetica, sans-serif;color:white;font-size:30px;position:absolute;top:25px;left:25px;width:550px;margin-top:10px;"><img style="width:119px;left:0px;margin-right:10px;margin-top:-20px;margin-left:35px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}"><p style="color:white;display:inline-block;font-size:31px;font-weight:650;">${'Trade Panel'}</p></h2><video style="pointer-events: none;position:absolute;top:-85px;right:-20px;width:250px;" src="https://ropro.io/dances/dance${(16 + Math.floor(Math.random() * 4))}.webm" autoplay="" loop="" muted=""></video>
				<div style="position:absolute;top:110px;width:550px;height:450px;left:25px;"><li style="display: block;margin:10px;text-align:center;"><h3 id="secondaryTitle">${'Filter Inbound Trades By Item?'}</h3></li>
				<div id="filterSearchSection" style="height:290px;display:flex;justify-content:center;">
			<div id="filterSearchBar" style="overflow:visible;margin:-5px auto 0 auto;float:none;width:340px;max-width:100%;position:relative;" class="input-group-btn">
			<div class="input-group"><div><input id="filterSearch" class="form-control input-field new-input-field" placeholder="${'Item Search'}" maxlength="120" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value=""></div><div class="input-group-btn"><button style="margin-left:9px;" class="input-addon-btn"><span class="icon-common-search-sm"></span></button></div></div>
			<ul id="itemSearchList" style="position:absolute;top:38px;z-index:1000;max-height:240px;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;width:100%;"></ul>
			<ul id="itemSearchSelection" style="position:absolute;top:48px;width:100%;"></ul>
			</div>
			</div>
			<li id="secondaryBody" style="display:none;margin:10px;margin-top:0px;margin-left:auto;text-align:center;"><p style="font-weight:bold;color:white;"><img style="width:30px;margin-right:10px;margin-bottom:3px;" src="${chrome.runtime.getURL('/images/ropro_icon_animated.webp')}"><span id="secondaryInfo"></span></p></li>
					<li style="display: block;margin:10px;margin-top:20px;"><a style="width:240px;color:white;background-color:#393B3D;float:left;margin:10px;" class="btn-growth-md btn-secondary-md" id="secondaryCancel"><p style="font-weight:bold;color:white;">${'Back'}</p></a><a style="width:240px;color:white;background-color:#CCCCCC;float:right;margin:10px;" class="btn-growth-md btn-secondary-md" active=false id="secondaryContinue"><p style="font-weight:bold;color:gray;">${'Continue'}</p></a></li></div>
			</div>`
			var div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = secondaryHTML
			var secondary = div.firstChild
			openSecondary(secondary)
			setTimeout(function() {
				var filterSearchInput = secondary.querySelector('#filterSearch')
				if (filterSearchInput != null) {
					filterSearchInput.focus()
				}
			}, 200)
			$(secondary).find("#secondaryCancel").click(function(){
				closeSecondary(secondary)
			})
			$(secondary).find("#filterSearch").on("keyup", function(event) {
				if (event.keyCode === 13) {
					var keyupSearchList = secondary.querySelector('#itemSearchList')
					var keyupContinue = secondary.querySelector('#secondaryContinue')
					var keyupReload = secondary.querySelector('.ropro-secondary-reload')
					if (keyupSearchList != null && keyupSearchList.children.length > 0) {
						keyupSearchList.children[0].click()
					} else if (keyupContinue != null && keyupContinue.getAttribute('active') == 'true') {
						keyupContinue.click()
					} else if (keyupReload != null) {
						keyupReload.click()
					}
				}
			});			  
				$(secondary).find("#filterSearch").on('input', async function(){
					var query = this.value
					if (query.trim() != '') {
						if (isTradePageVerificationRequired()) {
							showTradeItemSearchVerificationPrompt(secondary.querySelector('#itemSearchList'))
							return
						}
						var rawItems = await fetchItemMiniSearch(query)
						if (roproApiAdapter.isVerificationRequired(rawItems)) {
							showTradePageVerificationNotice()
							if (this.value == query) {
								showTradeItemSearchVerificationPrompt(secondary.querySelector('#itemSearchList'))
							}
							return
						}
						var items = normalizeTradeItemSearchResults(rawItems)
						if (this.value == query) {
							var list = secondary.querySelector('#itemSearchList')
							roproApiAdapter.removeVerificationPrompt(list)
							list.innerHTML = ''
							var fallbackThumbnail = chrome.runtime.getURL('/images/empty.png')
							for (var j = 0; j < items.length; j++) {
								var itemId = parseInt(items[j].id)
								var itemName = stripTags(items[j].name)
								if (itemName.length == 0) {
									itemName = "Item #" + itemId
								}
								var itemThumbnailClass = "ropro-image-" + itemId
								var li = document.createElement('li')
								li.classList.add('item-search-element')
								li.style.backgroundColor = '#393B3D'
								li.style.borderBottom = '1px solid hsla(0,0%,100%,.1)'
								li.setAttribute('itemid', itemId)
								li.setAttribute('itemname', itemName)
								var row = document.createElement('div')
								row.setAttribute('style', 'z-index:1000;margin-top:0px;padding-left:8px;height:44px;position:relative;display:flex;align-items:center;')
								var rowBody = document.createElement('div')
								rowBody.setAttribute('style', 'margin-left:0px;display:flex;align-items:center;width:335px;text-align:left;overflow:hidden;white-space: nowrap;')
								var thumbnail = document.createElement('img')
								thumbnail.className = itemThumbnailClass
								thumbnail.setAttribute('style', 'width:36px;height:36px;margin-left:-2px;margin-right:8px;')
								thumbnail.src = fallbackThumbnail
								attachImageFallback(thumbnail, fallbackThumbnail)
								var itemNameSpan = document.createElement('span')
								itemNameSpan.setAttribute('style', 'color:white;font-size:16px;line-height:20px;')
								itemNameSpan.textContent = itemName
								rowBody.appendChild(thumbnail)
								rowBody.appendChild(itemNameSpan)
								row.appendChild(rowBody)
								li.appendChild(row)
								list.appendChild(li)
								setAssetThumbnail(itemId)
								li.addEventListener('click', function(){
									var itemName = this.getAttribute('itemname')
									var itemId = this.getAttribute('itemid')
									var selectedItemId = parseInt(itemId)
									var selectedItemName = stripTags(itemName)
									if (selectedItemName.length == 0) {
										selectedItemName = "Item #" + selectedItemId
									}
									var selectedThumbnailClass = "ropro-image-" + selectedItemId
									var selection_li = document.createElement('li')
									selection_li.setAttribute('itemid', selectedItemId)
									selection_li.setAttribute('itemname', selectedItemName)
									var selectedRow = document.createElement('div')
									selectedRow.setAttribute('style', 'border-radius:6px;padding-top:2px;background-color:#393B3D;margin-top:-3px;padding-left:8px;height:44px;position:relative;display:flex;align-items:center;')
									var selectedRowBody = document.createElement('div')
									selectedRowBody.setAttribute('style', 'margin-left:auto;margin-right:auto;display:flex;align-items:center;text-align:left;overflow:hidden;white-space: nowrap;')
									var selectedThumbnail = document.createElement('img')
									selectedThumbnail.className = selectedThumbnailClass
									selectedThumbnail.setAttribute('style', 'float:left;width:36px;height:36px;margin-left:-2px;margin-right:8px;')
									selectedThumbnail.src = fallbackThumbnail
									attachImageFallback(selectedThumbnail, fallbackThumbnail)
									var selectedNameSpan = document.createElement('span')
									selectedNameSpan.setAttribute('style', 'float:left;display:inline-block;height:36px;line-height:36px;width:268px;color:white;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;')
									selectedNameSpan.textContent = selectedItemName
									var closeSelection = document.createElement('p')
									closeSelection.classList.add('close-selection')
									closeSelection.setAttribute('style', 'position:absolute;right:8px;top:4px;font-size:30px;line-height:28px;cursor:pointer;color:white;')
									closeSelection.textContent = 'x'
									selectedRowBody.appendChild(selectedThumbnail)
									selectedRowBody.appendChild(selectedNameSpan)
									selectedRow.appendChild(selectedRowBody)
									selectedRow.appendChild(closeSelection)
									selection_li.appendChild(selectedRow)
									var searchSelection = secondary.querySelector('#itemSearchSelection')
									var searchContinue = secondary.querySelector('#secondaryContinue')
									var searchInput = secondary.querySelector('#filterSearch')
									searchSelection.innerHTML = ''
									searchSelection.appendChild(selection_li)
									setAssetThumbnail(selectedItemId)
									list.innerHTML = ''
									if (searchInput != null) {
										searchInput.value = ''
									}
									searchContinue.setAttribute('active', 'true')
									searchContinue.style.backgroundColor = "#0077CC"
									searchContinue.childNodes[0].style.color = "white"
								selection_li.getElementsByClassName('close-selection')[0].addEventListener('click', function(){
									searchSelection.innerHTML = ''
									searchContinue.setAttribute('active', 'false')
									searchContinue.style.backgroundColor = "#CCCCCC"
									searchContinue.childNodes[0].style.color = "grey"
								})
							})
						}
					}
				} else {
					var emptySearchList = secondary.querySelector('#itemSearchList')
					if (emptySearchList != null) {
						roproApiAdapter.removeVerificationPrompt(emptySearchList)
						emptySearchList.innerHTML = ''
					}
				}
			})
				$(secondary).find("#secondaryContinue").click(function(){
					var selectedItem = secondary.querySelector('#itemSearchSelection').childNodes[0]
					if (this.getAttribute('active') == "true" && selectedItem != null && selectedItem.getAttribute('itemid') != null) {
						secondary.querySelector('#filterSearchSection').style.display = 'none'
						var itemid = parseInt(selectedItem.getAttribute('itemid'))
						var itemname = stripTags(selectedItem.getAttribute('itemname'))
					$(secondary).find("#secondaryContinue").get(0).style.display = "none"
					$(secondary).find("#secondaryCancel").get(0).style.display = "none"
					// eslint-disable-next-line no-unsanitized/property
					$(secondary).find("#secondaryTitle").get(0).parentNode.innerHTML = `<h3 id="secondaryTitle">${'Scanning Trades...'}</h3><p style="font-size:13px;" id="secondarySubtitle">${'Due to Roblox ratelimits, this may take several minutes. Please do not refresh this page.'}</p><br>`
					$(secondary).find("#secondaryBody").get(0).style.display = "block"
					filterTradesByItem($(secondary).find("#secondaryInfo").get(0), {"id": itemid, "name": itemname})
				}
			})
		} else if (isTradeVisualGateUpsellEligible(moreTradePanelGate)) {
			openMoreTradePanelUpgradeModal()
		} else {
			showTradeVisualGateIssue(moreTradePanelGate)
		}
	})
}
