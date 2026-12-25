var roproThemeBackdropFrameId = "roproThemeBackdropFrame"
var pendingThemeVisualSettings = {foregroundOpacity: undefined, backdropBlur: undefined}
var themeForegroundOpacityRange = {min: 0.3, max: 1}
var themeVisualObserver = null
var themeVisualRetryTimer = null
var themeVisualRetryAttemptsLeft = 0
var themeVisualApplyTimer = null
var themeFrameNodeObserver = null
var themeFrameNodeObserverTarget = null
var themeFramePresenceObserver = null
var themeBlurTargetObserver = null
var themeBlurTargetObserverTarget = null
var themeBlurTargetObserverStyleSnapshot = null
var themeBlurTargetResizeObserver = null

function setThemeDocumentBackgroundForBackdrop(isBackdropReady) {
	var backgroundColor = isBackdropReady ? "transparent" : ""
	if (document.documentElement != null) {
		document.documentElement.style.backgroundColor = backgroundColor
	}
	if (document.body != null) {
		document.body.style.backgroundColor = backgroundColor
	}
}

function ensureThemeBackdropLayer() {
	var themeFrame = document.getElementById('roproThemeFrame')
	if (themeFrame == null) {
		return false
	}
	var themeSrc = themeFrame.getAttribute('src')
	if (typeof themeSrc != "string" || themeSrc.length == 0) {
		return false
	}
	if (typeof roproApiAdapter !== "object" || typeof roproApiAdapter.getSafeThemeFrameUrl !== "function") {
		return false
	}
	var safeThemeSrc = roproApiAdapter.getSafeThemeFrameUrl(themeSrc)
	if (safeThemeSrc == null) {
		return false
	}
	var backdropFrame = document.getElementById(roproThemeBackdropFrameId)
	if (backdropFrame == null) {
		backdropFrame = document.createElement('iframe')
		backdropFrame.id = roproThemeBackdropFrameId
		backdropFrame.setAttribute('frameborder', '0')
		backdropFrame.setAttribute('aria-hidden', 'true')
		backdropFrame.setAttribute('tabindex', '-1')
		backdropFrame.setAttribute('data-loaded-src', '')
		backdropFrame.style.top = "0"
		backdropFrame.style.left = "0"
		backdropFrame.style.position = "fixed"
		backdropFrame.style.border = "0"
		backdropFrame.style.width = "100%"
		backdropFrame.style.height = "100%"
		backdropFrame.style.pointerEvents = "none"
		backdropFrame.style.zIndex = "-1"
		backdropFrame.addEventListener('load', function() {
			var loadedSrc = backdropFrame.getAttribute('src')
			if (typeof loadedSrc == "string" && loadedSrc.length > 0) {
				backdropFrame.setAttribute('data-loaded-src', loadedSrc)
			}
			setThemeDocumentBackgroundForBackdrop(true)
			queueThemeVisualApplyAttempt()
		})
		var host = document.body != null ? document.body : document.documentElement
		if (host == null) {
			return false
		}
		host.appendChild(backdropFrame)
	}
	if (backdropFrame.getAttribute('src') != safeThemeSrc) {
		backdropFrame.setAttribute('data-loaded-src', '')
		setThemeDocumentBackgroundForBackdrop(false)
		backdropFrame.setAttribute('src', safeThemeSrc)
	}
	setThemeDocumentBackgroundForBackdrop(backdropFrame.getAttribute('data-loaded-src') == safeThemeSrc)
	return true
}

function clearThemeBackdropLayer() {
	var backdropFrame = document.getElementById(roproThemeBackdropFrameId)
	if (backdropFrame != null) {
		backdropFrame.remove()
	}
	if (document.documentElement != null) {
		document.documentElement.style.backgroundColor = ""
	}
	if (document.body != null) {
		document.body.style.backgroundColor = ""
	}
}

function detachThemeFrameNodeObserver() {
	if (themeFrameNodeObserver != null) {
		themeFrameNodeObserver.disconnect()
		themeFrameNodeObserver = null
	}
	themeFrameNodeObserverTarget = null
}

function attachThemeFrameNodeObserver(themeFrame) {
	if (themeFrame == null || themeFrameNodeObserverTarget === themeFrame) {
		return
	}
	detachThemeFrameNodeObserver()
	themeFrameNodeObserverTarget = themeFrame
	themeFrameNodeObserver = new MutationObserver(function() {
		ensureThemeBackdropLayer()
	})
	themeFrameNodeObserver.observe(themeFrame, {attributes: true, attributeFilter: ["src"]})
}

function mutationTouchesThemeFrame(mutation) {
	var mutationNodeLists = [mutation.addedNodes, mutation.removedNodes]
	for (var listIndex = 0; listIndex < mutationNodeLists.length; listIndex++) {
		var nodeList = mutationNodeLists[listIndex]
		for (var i = 0; i < nodeList.length; i++) {
			var node = nodeList[i]
			if (node == null || node.nodeType !== 1) {
				continue
			}
			if (node.id == "roproThemeFrame") {
				return true
			}
			if (typeof node.querySelector == "function" && node.querySelector('#roproThemeFrame') != null) {
				return true
			}
		}
	}
	return false
}

function syncThemeBackdropLayerForCurrentFrame() {
	var themeFrame = document.getElementById('roproThemeFrame')
	if (themeFrame == null) {
		detachThemeFrameNodeObserver()
		if (isThemesPage()) {
			clearThemeBackdropLayer()
			return false
		}
		if (typeof roproRecreateThemeFrame === "function") {
			roproRecreateThemeFrame()
		}
		return false
	}
	attachThemeFrameNodeObserver(themeFrame)
	return ensureThemeBackdropLayer()
}

function startThemeBackdropSync() {
	if (document.documentElement == null) {
		return
	}
	if (themeFramePresenceObserver == null) {
		var themeFrameWasPresent = document.getElementById('roproThemeFrame') != null
		themeFramePresenceObserver = new MutationObserver(function(mutations) {
			var themeFrameNow = document.getElementById('roproThemeFrame') != null
			if (themeFrameWasPresent && !themeFrameNow) {
				themeFrameWasPresent = false
				syncThemeBackdropLayerForCurrentFrame()
				return
			}
			if (themeFrameNow) {
				themeFrameWasPresent = true
			}
			for (var i = 0; i < mutations.length; i++) {
				if (mutationTouchesThemeFrame(mutations[i])) {
					syncThemeBackdropLayerForCurrentFrame()
					return
				}
			}
		})
		themeFramePresenceObserver.observe(document.documentElement, {childList: true, subtree: true})
	}
	syncThemeBackdropLayerForCurrentFrame()
}

function stopThemeBackdropSync() {
	detachThemeFrameNodeObserver()
	if (themeFramePresenceObserver != null) {
		themeFramePresenceObserver.disconnect()
		themeFramePresenceObserver = null
	}
	clearThemeBackdropLayer()
	detachThemeBlurTargetObserver()
}

function getForegroundOpacityElements() {
	var selectors = [
		"#content",
		".content",
		".section-content",
		"#inventory-container",
		"#HomeContainer",
		".place-list-container",
		".game-home-page-container",
		".assets-explorer-main-content",
		".tab-content-group",
		".recommendations-container",
		".recommended-items",
		".item-cards-embed",
		"#private-message-web-app",
		".messages-container",
		".private-message-page",
		"#robux-redesign-page .buy-robux-content",
		".friends-container",
		".catalog-header",
		".catalog-heading-container",
		".catalog-search-options-top-bar",
		".catalog-header .search-bars",
		".catalog-header .search-container",
		".catalog-header .topic-container",
		".catalog-header .topic-carousel",
		".catalog-header .topic-navigation-right",
		".catalog-header .topic-navigation-blur-right",
		".groups-list-sidebar",
		".group-react-groups-list",
		".groups-list-new",
		".group-section-content",
		"#footer-container",
		".container-footer",
		".summary",
		"[class*=Grid-root-content]",
		"[class*=Grid-root-header]",
		"[class*=Grid-root-root-scroll] > .MuiGrid-container",
		"body > main > .container",
		"#main-outlet-wrapper.wrap",
		".MuiContainer-maxWidthLg[class*='-main']",
		".below-footer-outlet.footer-rbx-entrypoint"
	]
	if (typeof isFallbackThemeHost === "function" && isFallbackThemeHost()) {
		selectors.push(
			"main#main-content",
			"footer.footer",
			"body footer[class*='-footer']"
		)
	}
	if (typeof isCreateHubPage === "function" && isCreateHubPage()) {
		selectors.push("body footer")
	}
	var elements = []
	var nodes = document.querySelectorAll(selectors.join(","))
	for (var i = 0; i < nodes.length; i++) {
		elements.push(nodes[i])
	}
	return elements
}

function getElementDomDepth(element) {
	var depth = 0
	var node = element
	while (node != null && node.parentElement != null) {
		depth++
		node = node.parentElement
	}
	return depth
}

function getForegroundOpacityElementsByPriority() {
	var elements = getForegroundOpacityElements()
	elements.sort(function(a, b) {
		var depthDelta = getElementDomDepth(a) - getElementDomDepth(b)
		if (depthDelta != 0) {
			return depthDelta
		}
		if (a === b) {
			return 0
		}
		if (typeof a.compareDocumentPosition == "function") {
			var position = a.compareDocumentPosition(b)
			if (position & Node.DOCUMENT_POSITION_FOLLOWING) {
				return -1
			}
			if (position & Node.DOCUMENT_POSITION_PRECEDING) {
				return 1
			}
		}
		return 0
	})
	return elements
}

function hasAppliedForegroundAncestor(element, appliedRoots) {
	for (var i = 0; i < appliedRoots.length; i++) {
		var root = appliedRoots[i]
		if (root != null && root !== element && root.contains(element)) {
			return true
		}
	}
	return false
}

function shouldPreserveNestedForegroundLayer(element) {
	if (element == null || element.classList == null) {
		return false
	}
	return element.classList.contains('groups-list-sidebar')
		|| isThemeStickyCatalogHeader(element)
}

function isThemeStickyCatalogHeader(element) {
	return element.classList.contains('catalog-header') && !element.classList.contains('upgrade-cta')
}

function shouldKeepNestedForegroundBaseLayer(element) {
	if (element == null || element.classList == null) {
		return false
	}
	return element.classList.contains('tab-horizontal-submenu')
		|| (element.classList.contains('section-content') && element.classList.contains('six-column'))
}

function clearNestedForegroundSurfaceOverride(element) {
	if (element == null || element.style == null) {
		return
	}
	if (element.style.backgroundColor == "transparent") {
		element.style.backgroundColor = ""
	}
	if (element.style.backgroundImage == "none") {
		element.style.backgroundImage = ""
	}
}

function getForegroundOpacityColorSourceElement(element) {
	if (element == null || element.classList == null) {
		return element
	}
	if (element.classList.contains('groups-list-sidebar')) {
		var communitiesCard = element.querySelector('.groups-list-new')
		if (communitiesCard != null) {
			return communitiesCard
		}
	}
	if (isThemeStickyCatalogHeader(element)) {
		var pageSurface = getThemeVisualPrimaryContentContainer()
		if (pageSurface != null) {
			return pageSurface
		}
	}
	return element
}

function getThemeForegroundFallbackRgb(element) {
	if (element == null) {
		return null
	}
	var isLightTheme = document.body != null && document.body.classList.contains('light-theme')
	var fallback = isLightTheme ? {r: 242, g: 244, b: 245, a: 1} : {r: 18, g: 18, b: 21, a: 1}
	if (element.classList.contains('content')
		|| element.classList.contains('section-content')
		|| element.id == "content"
		|| element.id == "inventory-container"
		|| element.id == "HomeContainer"
		|| element.classList.contains('place-list-container')
		|| element.classList.contains('game-home-page-container')
		|| element.id == "private-message-web-app"
		|| element.classList.contains('messages-container')
		|| element.classList.contains('private-message-page')
		|| element.classList.contains('buy-robux-content')
		|| element.classList.contains('friends-container')
		|| element.classList.contains('assets-explorer-main-content')
		|| element.classList.contains('tab-content-group')
		|| element.classList.contains('recommendations-container')
		|| element.classList.contains('recommended-items')
		|| element.classList.contains('item-cards-embed')
		|| element.classList.contains('catalog-header')
		|| element.classList.contains('catalog-heading-container')
		|| element.classList.contains('catalog-search-options-top-bar')
		|| element.classList.contains('search-bars')
		|| element.classList.contains('search-container')
		|| element.classList.contains('topic-container')
		|| element.classList.contains('topic-carousel')
		|| element.classList.contains('topic-navigation-right')
		|| element.classList.contains('topic-navigation-blur-right')
		|| element.classList.contains('groups-list-sidebar')
		|| element.classList.contains('group-react-groups-list')
		|| element.classList.contains('groups-list-new')
		|| element.classList.contains('group-section-content')
		|| element.id == "footer-container"
		|| element.classList.contains('container-footer')
		|| element.classList.contains('summary')) {
		return fallback
	}
	var className = (typeof element.className === "string") ? element.className : ""
	if (className.indexOf("Grid-root-content") !== -1
		|| className.indexOf("Grid-root-header") !== -1) {
		return fallback
	}
	if (className.indexOf("MuiGrid-container") !== -1
		&& element.parentElement != null
		&& typeof element.parentElement.className === "string"
		&& element.parentElement.className.indexOf("Grid-root-root-scroll") !== -1) {
		return fallback
	}
	var isFallbackHostNow = typeof isFallbackThemeHost === "function" && isFallbackThemeHost()
	var isCreateHubNow = typeof isCreateHubPage === "function" && isCreateHubPage()
	if (typeof element.matches === "function" && isFallbackHostNow && (
		element.matches('body > main > .container')
		|| element.matches('#main-outlet-wrapper.wrap')
		|| element.matches('.MuiContainer-maxWidthLg[class*="-main"]')
		|| element.matches('.below-footer-outlet.footer-rbx-entrypoint')
		|| element.matches('main#main-content')
		|| element.matches('footer.footer')
		|| element.matches('body footer[class*="-footer"]'))) {
		return fallback
	}
	if (typeof element.matches === "function" && isCreateHubNow
		&& element.matches('body footer')) {
		return fallback
	}
	return null
}

function getForegroundOpacityRgb(element) {
	if (element == null) {
		return null
	}
	var sourceElement = getForegroundOpacityColorSourceElement(element)
	if (sourceElement == null) {
		sourceElement = element
	}
	var color = window.getComputedStyle(sourceElement, null).getPropertyValue('background-color')
	var rgb = parseCssColor(color)
	if (rgb == null) {
		rgb = getThemeForegroundFallbackRgb(sourceElement)
	}
	if (rgb == null && sourceElement !== element) {
		rgb = getThemeForegroundFallbackRgb(element)
	}
	return rgb
}

function normalizeNestedForegroundSurface(element) {
	if (element == null) {
		return
	}
	var rgb = getForegroundOpacityRgb(element)
	if (rgb == null) {
		return
	}
	element.style.backgroundColor = "transparent"
	element.style.backgroundImage = "none"
}

function normalizeCommunitiesSidebarNestedLayers(element) {
	if (element == null || element.classList == null || !element.classList.contains('groups-list-sidebar')) {
		return
	}
	var nestedLayers = element.querySelectorAll('.group-react-groups-list, .groups-list-new')
	for (var i = 0; i < nestedLayers.length; i++) {
		normalizeNestedForegroundSurface(nestedLayers[i])
	}
}

function normalizeFooterOpacityLayers(opacity) {
	var footerContainer = document.getElementById('footer-container')
	if (footerContainer == null) {
		footerContainer = document.querySelector('.container-footer')
	}
	if (footerContainer == null) {
		return
	}
	var innerFooter = footerContainer.querySelector('.footer')
	if (innerFooter == null && footerContainer.id == "footer-container") {
		innerFooter = footerContainer.querySelector('.container-footer')
	}
	var parsedOpacity = normalizeForegroundOpacity(opacity)
	var containerColor = window.getComputedStyle(footerContainer, null).getPropertyValue('background-color')
	var innerFooterColor = ""
	if (innerFooter != null) {
		innerFooterColor = window.getComputedStyle(innerFooter, null).getPropertyValue('background-color')
	}
	var rgb = parseCssColor(containerColor)
	if (rgb == null) {
		rgb = parseCssColor(innerFooterColor)
	}
	if (rgb == null) {
		rgb = getThemeForegroundFallbackRgb(footerContainer)
	}
	if (rgb == null) {
		rgb = getThemeForegroundFallbackRgb(innerFooter)
	}
	if (rgb != null) {
		footerContainer.style.setProperty('background-color', `rgba(${rgb['r']}, ${rgb['g']}, ${rgb['b']}, ${parsedOpacity})`, 'important')
	} else {
		footerContainer.style.setProperty('background-color', containerColor, 'important')
	}
	footerContainer.style.setProperty('background-image', "none", 'important')
	if (innerFooter != null && innerFooter !== footerContainer) {
		innerFooter.style.setProperty('background-color', "transparent", 'important')
		innerFooter.style.setProperty('background-image', "none", 'important')
		innerFooter.style.setProperty('box-shadow', "none", 'important')
	}
}

function hasThemeVisualSettingValue(value) {
	return typeof value != 'undefined' && value !== null && value !== ""
}

function normalizeForegroundOpacity(opacity) {
	var parsedOpacity = parseFloat(opacity)
	if (isNaN(parsedOpacity) || !isFinite(parsedOpacity)) {
		return themeForegroundOpacityRange.max
	}
	if (parsedOpacity < themeForegroundOpacityRange.min) {
		return themeForegroundOpacityRange.min
	}
	if (parsedOpacity > themeForegroundOpacityRange.max) {
		return themeForegroundOpacityRange.max
	}
	return parsedOpacity
}

function startThemeVisualObserver() {
	if (themeVisualObserver != null || document.documentElement == null) {
		return
	}
	themeVisualObserver = new MutationObserver(function() {
		if (!hasThemeVisualSettingValue(pendingThemeVisualSettings.foregroundOpacity)
			&& !hasThemeVisualSettingValue(pendingThemeVisualSettings.backdropBlur)) {
			return
		}
		queueThemeVisualApplyAttempt()
	})
	themeVisualObserver.observe(document.documentElement, {childList: true, subtree: true})
}

function queueThemeVisualApplyAttempt() {
	if (themeVisualApplyTimer != null) {
		return
	}
	themeVisualApplyTimer = setTimeout(function() {
		themeVisualApplyTimer = null
		runThemeVisualApplyAttempt()
	}, 75)
}

function scheduleThemeVisualRetryAttempt() {
	if (themeVisualRetryAttemptsLeft <= 0 || themeVisualRetryTimer != null) {
		return
	}
	themeVisualRetryTimer = setTimeout(function() {
		themeVisualRetryTimer = null
		themeVisualRetryAttemptsLeft--
		queueThemeVisualApplyAttempt()
	}, 100)
}

function runThemeVisualApplyAttempt() {
	if (document.getElementById('roproThemeFrame') == null || !ensureThemeBackdropLayer()) {
		scheduleThemeVisualRetryAttempt()
		return false
	}
	var needsRetry = false
	if (hasThemeVisualSettingValue(pendingThemeVisualSettings.foregroundOpacity)) {
		if (!setForegroundOpacity(pendingThemeVisualSettings.foregroundOpacity)) {
			needsRetry = true
		}
		var foregroundOpacity = normalizeForegroundOpacity(pendingThemeVisualSettings.foregroundOpacity)
		if (!isNaN(foregroundOpacity)
			&& foregroundOpacity < 1
			&& document.getElementById('game-details-carousel-container') != null) {
			document.getElementById('game-details-carousel-container').style.borderRadius = "10px"
		}
	}
	if (hasThemeVisualSettingValue(pendingThemeVisualSettings.backdropBlur)
		&& parseInt(pendingThemeVisualSettings.backdropBlur) > 0) {
		if (!setBackdropBlur(pendingThemeVisualSettings.backdropBlur)) {
			needsRetry = true
		}
	}
	if (needsRetry) {
		scheduleThemeVisualRetryAttempt()
		return false
	}
	themeVisualRetryAttemptsLeft = 0
	if (themeVisualRetryTimer != null) {
		clearTimeout(themeVisualRetryTimer)
		themeVisualRetryTimer = null
	}
	return true
}

function applyThemeVisualSettingsWhenReady(foregroundOpacity, backdropBlur, retries) {
	if (isThemesPage()) {
		stopThemeBackdropSync()
		return
	}
	startThemeBackdropSync()
	if (typeof foregroundOpacity == 'undefined' || foregroundOpacity === null || foregroundOpacity === "") {
		foregroundOpacity = 1
	}
	pendingThemeVisualSettings.foregroundOpacity = foregroundOpacity
	if (typeof backdropBlur != 'undefined') {
		pendingThemeVisualSettings.backdropBlur = backdropBlur
	}
	if (typeof retries != "number") {
		retries = 20
	}
	themeVisualRetryAttemptsLeft = Math.max(themeVisualRetryAttemptsLeft, retries)
	startThemeVisualObserver()
	queueThemeVisualApplyAttempt()
}

function hasActiveThemeVisualContext() {
	if (document.getElementById('roproThemeFrame') != null) {
		return true
	}
	if (document.body != null && document.body.classList.contains('ropro-profile-theme-active')) {
		return true
	}
	var mainContainer = document.getElementById('container-main')
	return mainContainer != null && mainContainer.classList.contains('ropro-theme')
}

function getThemeVisualPrimaryContentContainer() {
	var contentById = document.getElementById('content')
	if (contentById != null) {
		return contentById
	}
	var content = document.getElementsByClassName('content')
	if (content.length > 0 && content[0] != null) {
		return content[0]
	}
	return document.querySelector('.private-message-page, #robux-redesign-page .buy-robux-content')
}

function detachThemeBlurTargetObserver() {
	if (themeBlurTargetObserver != null) {
		themeBlurTargetObserver.disconnect()
		themeBlurTargetObserver = null
	}
	if (themeBlurTargetResizeObserver != null) {
		themeBlurTargetResizeObserver.disconnect()
		themeBlurTargetResizeObserver = null
	}
	themeBlurTargetObserverTarget = null
	themeBlurTargetObserverStyleSnapshot = null
}

function captureThemeBlurTargetStyleSnapshot() {
	if (themeBlurTargetObserverTarget == null) {
		themeBlurTargetObserverStyleSnapshot = null
		return
	}
	themeBlurTargetObserverStyleSnapshot = themeBlurTargetObserverTarget.getAttribute('style')
}

function isThemeBlurTargetSelfWrite(mutation) {
	if (mutation == null || mutation.attributeName != "style") {
		return false
	}
	if (themeBlurTargetObserverStyleSnapshot == null || mutation.target == null) {
		return false
	}
	return mutation.target.getAttribute('style') === themeBlurTargetObserverStyleSnapshot
}

function attachThemeBlurTargetObserver(targetElement) {
	if (targetElement == null) {
		detachThemeBlurTargetObserver()
		return
	}
	if (themeBlurTargetObserverTarget === targetElement) {
		return
	}
	detachThemeBlurTargetObserver()
	themeBlurTargetObserverTarget = targetElement
	themeBlurTargetObserver = new MutationObserver(function(mutations) {
		if (!hasThemeVisualSettingValue(pendingThemeVisualSettings.backdropBlur)
			|| parseInt(pendingThemeVisualSettings.backdropBlur) <= 0) {
			return
		}
		for (var i = 0; i < mutations.length; i++) {
			if (mutations[i].type != "attributes" || isThemeBlurTargetSelfWrite(mutations[i])) {
				continue
			}
			queueThemeVisualApplyAttempt()
			return
		}
	})
	themeBlurTargetObserver.observe(targetElement, {attributes: true, attributeFilter: ["style", "class"]})
	if (typeof ResizeObserver == "function") {
		themeBlurTargetResizeObserver = new ResizeObserver(function() {
			if (!hasThemeVisualSettingValue(pendingThemeVisualSettings.backdropBlur)
				|| parseInt(pendingThemeVisualSettings.backdropBlur) <= 0) {
				return
			}
			queueThemeVisualApplyAttempt()
		})
		themeBlurTargetResizeObserver.observe(targetElement)
	}
}

function clearThemeBackdropFrameBlur() {
	var backdropFrame = document.getElementById(roproThemeBackdropFrameId)
	if (backdropFrame == null) {
		return
	}
	backdropFrame.style.filter = ""
	backdropFrame.style.webkitFilter = ""
	backdropFrame.style.clipPath = ""
	backdropFrame.style.webkitClipPath = ""
	backdropFrame.style.top = "0"
	backdropFrame.style.left = "0"
	backdropFrame.style.width = "100%"
	backdropFrame.style.height = "100%"
}

function setThemeBackdropFrameBlurForContentShell(contentContainer, parsedPixels) {
	if (contentContainer == null || parsedPixels <= 0) {
		clearThemeBackdropFrameBlur()
		return false
	}
	var backdropFrame = document.getElementById(roproThemeBackdropFrameId)
	if (backdropFrame == null) {
		return false
	}
	var blurValue = `blur(${parsedPixels}px)`
	if (backdropFrame.style.filter == blurValue) {
		backdropFrame.style.filter = ""
	}
	backdropFrame.style.filter = blurValue
	if (backdropFrame.style.webkitFilter == blurValue) {
		backdropFrame.style.webkitFilter = ""
	}
	backdropFrame.style.webkitFilter = blurValue

	var bleedPixels = parsedPixels * 3
	backdropFrame.style.top = `${-bleedPixels}px`
	backdropFrame.style.left = `${-bleedPixels}px`
	backdropFrame.style.width = `calc(100% + ${bleedPixels * 2}px)`
	backdropFrame.style.height = `calc(100% + ${bleedPixels * 2}px)`

	var rect = contentContainer.getBoundingClientRect()
	if (isCommunitiesLayoutPage()) {
		var communitiesSidebar = document.querySelector('.groups-list-sidebar')
		if (communitiesSidebar != null) {
			var sidebarRect = communitiesSidebar.getBoundingClientRect()
			if (sidebarRect.width > 0 && sidebarRect.height > 0) {
				rect = {
					top: Math.min(rect.top, sidebarRect.top),
					right: Math.max(rect.right, sidebarRect.right),
					bottom: Math.max(rect.bottom, sidebarRect.bottom),
					left: Math.min(rect.left, sidebarRect.left)
				}
			}
		}
		var mainContainer = document.getElementById('container-main')
		if (mainContainer != null) {
			var mainRect = mainContainer.getBoundingClientRect()
			if (mainRect.width > 0 && mainRect.height > 0) {
				rect = {
					top: rect.top,
					right: Math.max(rect.right, mainRect.right),
					bottom: rect.bottom,
					left: Math.min(rect.left, mainRect.left)
				}
			}
		}
	}
	var frameRect = backdropFrame.getBoundingClientRect()
	var topInset = Math.max(0, Math.round(rect.top - frameRect.top))
	var rightInset = Math.max(0, Math.round(frameRect.right - rect.right))
	var bottomInset = Math.max(0, Math.round(frameRect.bottom - rect.bottom))
	var leftInset = Math.max(0, Math.round(rect.left - frameRect.left))
	var borderRadius = window.getComputedStyle(contentContainer, null).getPropertyValue('border-radius')
	var clipPath = `inset(${topInset}px ${rightInset}px ${bottomInset}px ${leftInset}px)`
	if (typeof borderRadius == "string" && borderRadius.length > 0 && borderRadius != "0px") {
		clipPath = `inset(${topInset}px ${rightInset}px ${bottomInset}px ${leftInset}px round ${borderRadius})`
	}
	backdropFrame.style.clipPath = clipPath
	backdropFrame.style.webkitClipPath = clipPath
	return true
}

function setForegroundOpacity(opacity) {
	var hasThemeFrame = document.getElementById('roproThemeFrame') != null
	if (!hasThemeFrame && !hasActiveThemeVisualContext()) {
		return false
	}
	if (isThemesPage()) {
		clearThemeBackdropLayer()
	} else if (hasThemeFrame) {
		ensureThemeBackdropLayer()
	}
	var parsedOpacity = normalizeForegroundOpacity(opacity)
	var elements = getForegroundOpacityElementsByPriority()
	var appliedCount = 0
	var appliedRoots = []
	for (var i = 0; i < elements.length; i++) {
		var element = elements[i]
		if (element == null) {
			continue
		}
		if (shouldKeepNestedForegroundBaseLayer(element)) {
			clearNestedForegroundSurfaceOverride(element)
			continue
		}
		if (hasAppliedForegroundAncestor(element, appliedRoots)) {
			if (shouldKeepNestedForegroundBaseLayer(element)) {
				clearNestedForegroundSurfaceOverride(element)
				continue
			}
			if (!shouldPreserveNestedForegroundLayer(element)) {
				normalizeNestedForegroundSurface(element)
				continue
			}
		}
		var rgb = getForegroundOpacityRgb(element)
		if (rgb == null) {
			continue
		}
		var surfaceOpacity = isThemeStickyCatalogHeader(element) ? 1 : parsedOpacity
		element.style.backgroundColor = `rgba(${rgb['r']}, ${rgb['g']}, ${rgb['b']}, ${surfaceOpacity})`
		normalizeCommunitiesSidebarNestedLayers(element)
		appliedCount++
		appliedRoots.push(element)
		if (parsedOpacity < 1 && (element.id == "content" || element.classList.contains('content'))) {
			element.style.boxShadow = `rgba(0, 0, 0, 0.25) 0px 0px 3px 1px`
		}
	}
	normalizeFooterOpacityLayers(parsedOpacity)
	return appliedCount > 0
}

function setBackdropBlur(pixels) {
	var hasThemeFrame = document.getElementById('roproThemeFrame') != null
	if (!hasThemeFrame && !hasActiveThemeVisualContext()) {
		return false
	}
	if (isThemesPage()) {
		clearThemeBackdropLayer()
	} else if (hasThemeFrame) {
		ensureThemeBackdropLayer()
	}
	var parsedPixels = parseInt(pixels)
	if (isNaN(parsedPixels) || parsedPixels < 0) {
		parsedPixels = 0
	}
	var contentContainer = getThemeVisualPrimaryContentContainer()
	if (contentContainer == null) {
		detachThemeBlurTargetObserver()
		clearThemeBackdropFrameBlur()
		return false
	}
	var blurValue = `blur(${parsedPixels}px)`
	if (isCommunitiesLayoutPage()) {
		contentContainer.style.backdropFilter = ""
		contentContainer.style.webkitBackdropFilter = ""
		var appliedFrameBlur = setThemeBackdropFrameBlurForContentShell(contentContainer, parsedPixels)
		if (appliedFrameBlur) {
			attachThemeBlurTargetObserver(contentContainer)
		}
	} else {
		clearThemeBackdropFrameBlur()
		if (contentContainer.style.backdropFilter == blurValue) {
			contentContainer.style.backdropFilter = ""
		}
		contentContainer.style.backdropFilter = blurValue
		if (contentContainer.style.webkitBackdropFilter == blurValue) {
			contentContainer.style.webkitBackdropFilter = ""
		}
		contentContainer.style.webkitBackdropFilter = blurValue
		attachThemeBlurTargetObserver(contentContainer)
	}
	captureThemeBlurTargetStyleSnapshot()
	$('.alert').addClass('ropro-hidden')
	setTimeout(function() {
		$('.alert').addClass('ropro-hidden')
	}, 100)
	setTimeout(function() {
		$('.alert').addClass('ropro-hidden')
	}, 1000)
	return true
}

