async function insertSidebarItems(sandbox, themes, tradeOffersGate) {
	var showTradeOffersMenuItem = shouldShowTradeOffersMenuItem(tradeOffersGate)
	roproSidebarMenuHydrationState = {
		showTradeOffersMenuItem: showTradeOffersMenuItem,
		sandbox: sandbox,
		themes: themes,
		tradeOffersGate: tradeOffersGate
	}
	if (!showTradeOffersMenuItem && !sandbox && !themes) {
		return
	}
	var isSynthetic = isRoProSyntheticNavPage()
	await loadRoProSidebarSelectedTokens()
	var menu = await waitForSidebarMenu(10, isSynthetic ? 1500 : 8000)
	if (menu != null) {
		cacheLeftNavHTML()
	} else if (isSynthetic) {
		var restored = await restoreCachedLeftNav()
		if (restored) {
			menu = getRoProSidebarMenuNode()
		}
	}
	if (menu == null) {
		return
	}
	ensureRoProSidebarMenuItems()
	ensureRoProSidebarMenuObserver()
}

function roProTopbarShrinkNeeded(currentShrink, searchMarginRight, rightGroupOuterWidth, rowRight, minGap, searchContentWidth) {
	var needed = Math.ceil(currentShrink + rightGroupOuterWidth + minGap - (rowRight - searchMarginRight))
	var most = currentShrink + Math.max(0, Math.floor(searchContentWidth))
	return Math.max(0, Math.min(needed, most))
}

function roProStartTopbarFit() {
	var root = document.documentElement
	root.setAttribute("data-ropro-topbar", "")
	var shrink = 0
	var frame = 0
	var observedHeader = null
	var observedGroup = null
	var observer = new ResizeObserver(scheduleFit)
	function scheduleFit() {
		if (frame === 0) {
			frame = requestAnimationFrame(fit)
		}
	}
	function follow(current, next) {
		if (next === current) {
			return current
		}
		if (current != null) {
			observer.unobserve(current)
		}
		if (next != null) {
			observer.observe(next)
		}
		return next
	}
	function fit() {
		frame = 0
		var header = document.getElementById("header")
		observedHeader = follow(observedHeader, header)
		if (header == null) {
			return
		}
		var group = header.querySelector(".rbx-navbar-icon-group")
		if (group != null) {
			observedGroup = follow(observedGroup, group)
		}
		var search = header.querySelector(".navbar-search")
		var right = group != null ? group.closest(".rbx-navbar-right") : null
		var searchStyle = search != null ? getComputedStyle(search) : null
		var next = 0
		if (searchStyle != null && right != null && right.parentElement != null && searchStyle.display !== "none" && searchStyle.position !== "absolute") {
			var row = right.parentElement
			var rightStyle = getComputedStyle(right)
			var rowRight = row.getBoundingClientRect().right - (parseFloat(getComputedStyle(row).paddingRight) || 0)
			var searchMarginRight = search.getBoundingClientRect().right + (parseFloat(searchStyle.marginRight) || 0)
			var searchContentWidth = search.clientWidth - (parseFloat(searchStyle.paddingLeft) || 0) - (parseFloat(searchStyle.paddingRight) || 0)
			var rightOuterWidth = right.getBoundingClientRect().width + (parseFloat(rightStyle.marginRight) || 0)
			next = roProTopbarShrinkNeeded(shrink, searchMarginRight, rightOuterWidth, rowRight, 10, searchContentWidth)
		}
		if (next !== shrink || root.style.getPropertyValue("--ropro-topbar-shrink") !== next + "px") {
			shrink = next
			root.style.setProperty("--ropro-topbar-shrink", next + "px")
		}
	}
	scheduleFit()
	return scheduleFit
}

var roProTopbarFitSchedule = null
var roProTopbarRemountCount = 0
var roProTopbarRemountLimit = 10
var roProTopbarRemountQuietMs = 5000
var roProTopbarLastRemountAt = 0

function roProMountTopbarButton(button) {
	document.body.insertBefore(button, document.body.firstChild)
}

function roProKeepTopbarMounted(button) {
	var frame = 0
	var observer = new MutationObserver(function() {
		if (frame === 0) {
			frame = requestAnimationFrame(mount)
		}
	})
	function mount() {
		frame = 0
		var root = document.documentElement
		var missing = !root.hasAttribute("data-ropro-topbar")
			|| (button != null && (!root.hasAttribute("data-ropro-topbar-button") || button.parentNode !== document.body))
		if (!missing) {
			return
		}
		var now = Date.now()
		if (now - roProTopbarLastRemountAt > roProTopbarRemountQuietMs) {
			roProTopbarRemountCount = 0
		}
		if (roProTopbarRemountCount >= roProTopbarRemountLimit) {
			observer.disconnect()
			RoProBreadcrumb.log('selector', 'roproTopbarRemountLimit', {
				limit: roProTopbarRemountLimit,
				page: location.pathname
			});
			return
		}
		roProTopbarRemountCount++
		roProTopbarLastRemountAt = now
		root.setAttribute("data-ropro-topbar", "")
		if (button != null) {
			root.setAttribute("data-ropro-topbar-button", "")
			roProMountTopbarButton(button)
		}
		if (roProTopbarFitSchedule != null) {
			roProTopbarFitSchedule()
		}
	}
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-ropro-topbar", "data-ropro-topbar-button"] })
	observer.observe(document.body, { childList: true })
}

async function insertRoProIcon(tradeOffersGate) {
	var iconGroup = await waitForSelector(".navbar-right.rbx-navbar-icon-group", 10, 8000)
	var rightSide = iconGroup != null ? iconGroup.closest(".rbx-navbar-right") : null
	var header = rightSide != null ? rightSide.closest("#header") : null
	if (header != null && roProTopbarFitSchedule == null) {
		roProTopbarFitSchedule = roProStartTopbarFit()
	}
	if (header == null && document.getElementById("navbar-settings") == null) {
		return
	}
	if (!(await fetchSetting('roproIcon'))) {
		if (header != null) {
			roProKeepTopbarMounted(null)
		}
		return
	}
	if (header == null) {
		catchAndLog("ERR-PG-5200", "ropro_topbar_anchor_miss")(new Error("anchor not found: #header .rbx-navbar-right .navbar-right.rbx-navbar-icon-group"))
		RoProBreadcrumb.log('selector', 'roproTopbarAnchorMiss', {
			selector: "#header .rbx-navbar-right .navbar-right.rbx-navbar-icon-group",
			page: location.pathname
		});
		return
	}
	if (document.querySelector(".ropro-topbar-button") != null) {
		return
	}
	RoProBreadcrumb.log('feature', 'injected', { feature: 'roproIcon', page: location.pathname });
	var tier = roproApiAdapter.normalizeSubscriptionTier(tradeOffersGate != null ? tradeOffersGate.currentTier : null)
	var iconName = "free"
	var tierName = null
	if (tier === "pro_tier") {
		iconName = "rex"
		tierName = "RoPro Rex"
	} else if (tier === "standard_tier") {
		iconName = "plus"
		tierName = "RoPro Plus"
	} else if (tier === "free_tier") {
		tierName = "RoPro Free"
	}
	var button = document.createElement("button")
	button.type = "button"
	button.className = "ropro-topbar-button"
	button.setAttribute("aria-label", "RoPro settings")
	button.setAttribute("aria-describedby", "ropro-topbar-tooltip")
	var iconNode = document.createElement("img")
	iconNode.className = "ropro-icon"
	iconNode.alt = ""
	iconNode.src = chrome.runtime.getURL('/images/' + iconName + '_icon.png')
	var tooltipNode = document.createElement("span")
	tooltipNode.className = "ropro-topbar-tooltip"
	tooltipNode.id = "ropro-topbar-tooltip"
	var tooltipVersion = document.createElement("b")
	tooltipVersion.textContent = "RoPro v" + chrome.runtime.getManifest().version
	tooltipNode.appendChild(tooltipVersion)
	if (tierName != null) {
		var tooltipTier = document.createElement("span")
		tooltipTier.textContent = tierName + " Active"
		tooltipNode.appendChild(tooltipTier)
	}
	button.appendChild(iconNode)
	button.appendChild(tooltipNode)
	button.addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'roproIcon',
			element: 'navbar_ropro_icon',
			tag: 'BUTTON',
			text: 'RoPro Settings',
			page: location.pathname
		});
		openOptions()
	})
	var buttonHovered = false
	var buttonFocused = false
	document.addEventListener('keydown', function(event) {
		if (event.key === "Escape" && (buttonHovered || buttonFocused)) {
			button.setAttribute("data-ropro-tooltip-dismissed", "")
		}
	})
	function updateTooltipState(hovered, focused) {
		buttonHovered = hovered
		buttonFocused = focused
		if (!hovered && !focused) {
			button.removeAttribute("data-ropro-tooltip-dismissed")
		}
	}
	button.addEventListener('mouseenter', function() { updateTooltipState(true, buttonFocused) })
	button.addEventListener('mouseleave', function() { updateTooltipState(false, buttonFocused) })
	button.addEventListener('focus', function() { updateTooltipState(buttonHovered, true) })
	button.addEventListener('blur', function() { updateTooltipState(buttonHovered, false) })
	roProMountTopbarButton(button)
	document.documentElement.setAttribute("data-ropro-topbar-button", "")
	roProKeepTopbarMounted(button)
}

async function insertMenuItems() {
	var startupSettings = await Promise.all([
		fetchSetting('sandbox'),
		fetchSetting('profileThemes'),
		fetchVisualGate('trade_offers_view')
	])
	var sandbox = startupSettings[0]
	var themes = startupSettings[1]
	var tradeOffersGate = startupSettings[2]
	if (sandbox) RoProBreadcrumb.log('feature', 'injected', { feature: 'sandbox', page: location.pathname });
	insertSidebarItems(sandbox, themes, tradeOffersGate)
	insertRoProIcon(tradeOffersGate)
	var foregroundOpacity = await getStorage_UniquelyNamedFunction('foregroundOpacity')
	var backdropBlur = await getStorage_UniquelyNamedFunction('backdropBlur')
	applyThemeVisualSettingsWhenReady(foregroundOpacity, backdropBlur, 20)
}

insertMenuItems()

function roProGlobalThemeIsPaidAnimated(theme) {
	if (theme == null || typeof theme != "object") return false
	if (typeof theme.name == "string") {
		var lowered = theme.name.toLowerCase()
		if (lowered.endsWith(".mp4") || lowered.endsWith(".gif")) return true
	}
	return Object.prototype.hasOwnProperty.call(theme, "animated")
}

function roProGlobalThemeHasColorAdjustments(theme) {
	if (theme == null || typeof theme != "object") return false
	return Object.prototype.hasOwnProperty.call(theme, "h")
		|| Object.prototype.hasOwnProperty.call(theme, "s")
		|| Object.prototype.hasOwnProperty.call(theme, "l")
}

function roProResolveGlobalThemeEntitlement(gateInfo) {
	if (roproApiAdapter.isVisualGateAllowed(gateInfo) === true) {
		return true
	}
	return roproApiAdapter.normalizeVisualGateReason(gateInfo != null ? gateInfo.reason : "") === "setting_off"
		&& roproApiAdapter.isVisualGateTierAllowed(gateInfo) === true
}

setTimeout(async function() {
    var storedUser = await getStorage('rpUserID')
    var user = parseInt(await new Promise(function(resolve) { chrome.runtime.sendMessage({greeting: "GetUserIDFresh"}, function(data) { resolve(data) }) }), 10)
    if (!isNaN(user) && user != storedUser) {
		console.log("Updating UserID")
        validateLicense()
        if (storedUser != null && typeof RoProErrorToast !== "undefined") {
            RoProErrorToast.showInfo("Account switch detected \u2014 resetting RoPro session.");
        }
    }
	function checkAlertContainer() {
		if (typeof document.getElementsByClassName('alert-container')[0] != "undefined") {
			checkAlerts()
		} else {
			setTimeout(function() {
				checkAlertContainer()
			}, 100)
		}
	}
	checkAlertContainer()
	if (!isRoProUserProfilePage() && !isThemesPage() && await fetchSetting('globalThemes')) {
		RoProBreadcrumb.log('feature', 'injected', { feature: 'globalThemes', page: location.pathname });
		var theme = await getStorage('globalTheme')
		if (typeof theme == 'string' && theme.length > 0) {
			var parsedGlobalTheme = JSON.parse(theme)
			var paidAnimatedGlobalTheme = roProGlobalThemeIsPaidAnimated(parsedGlobalTheme)
			var hslGlobalTheme = roProGlobalThemeHasColorAdjustments(parsedGlobalTheme)
			var globalThemeEntitled = true
			var globalThemeColorAllowed = true
			if (paidAnimatedGlobalTheme) {
				try {
					globalThemeEntitled = roProResolveGlobalThemeEntitlement(
						await roproApiAdapter.getVisualGatePromise('animatedProfileThemes')
					) === true
				} catch (globalThemeGateError) {
					globalThemeEntitled = false
				}
				globalThemeColorAllowed = globalThemeEntitled
			} else if (hslGlobalTheme) {
				try {
					globalThemeColorAllowed = roproApiAdapter.isVisualGateAllowed(
						await roproApiAdapter.getVisualGatePromise('themeColorAdjustments')
					) === true
				} catch (globalThemeColorGateError) {
					globalThemeColorAllowed = false
				}
			}
			if (!globalThemeEntitled && paidAnimatedGlobalTheme) {
				RoProBreadcrumb.log('feature', 'gated', { feature: 'globalThemes', reason: 'tier', page: location.pathname });
			} else {
				if (!globalThemeColorAllowed && hslGlobalTheme) {
					delete parsedGlobalTheme.h
					delete parsedGlobalTheme.s
					delete parsedGlobalTheme.l
				}
				addGlobalThemeMain(parsedGlobalTheme)
				var foregroundOpacity = await getStorage_UniquelyNamedFunction('foregroundOpacity')
				var backdropBlur = await getStorage_UniquelyNamedFunction('backdropBlur')
				applyThemeVisualSettingsWhenReady(foregroundOpacity, backdropBlur, 20)
			}
		}
	}
}, 1)
