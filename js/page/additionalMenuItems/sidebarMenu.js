var roproSidebarMenuObserver = null
var roproSidebarMenuObserverHost = null
var roproSidebarMenuRootObserver = null
var roproSidebarMenuHydrationTimer = null
var roproSidebarMenuHydrationState = null
var roproSidebarMenuHydrationInProgress = false
var roproSidebarMenuCandidateSelectors = "nav ul, .left-col-list"
var roproSidebarMenuRouteMatchers = [
	/\/home\/?$/i,
	/\/users\/(?:[^\/?#]+\/)?profile\/?$/i,
	/\/my\/messages\//i,
	/\/users\/friends/i,
	/\/my\/avatar\/?$/i,
	/\/users\/(?:[^\/?#]+\/)?inventory\/?$/i,
	/\/trades\/?$/i,
	/\/(?:my\/)?communities\/?$/i,
	/\/giftcards-us\/?$/i
]
var roproSidebarMenuRequiredRouteGroups = [
	[/\/home\/?$/i],
	[/\/trades\/?$/i],
	[/\/my\/avatar\/?$/i, /\/users\/(?:[^\/?#]+\/)?inventory\/?$/i]
]
var roproSidebarInsertionAnchorMatchers = {
	sandbox: [/\/my\/avatar\/?$/i, /\/users\/(?:[^\/?#]+\/)?inventory\/?$/i],
	tradeOffers: [/\/trades\/?$/i],
	themes: [/\/(?:my\/)?communities\/?$/i]
}
var roproSidebarTemplateAnchorMatchers = {
	sandbox: [/\/users\/(?:[^\/?#]+\/)?inventory\/?$/i, /\/my\/avatar\/?$/i, /\/home\/?$/i],
	tradeOffers: [/\/trades\/?$/i, /\/users\/(?:[^\/?#]+\/)?inventory\/?$/i, /\/my\/avatar\/?$/i],
	themes: [/\/(?:my\/)?communities\/?$/i, /\/trades\/?$/i, /\/users\/(?:[^\/?#]+\/)?inventory\/?$/i]
}
var roproSidebarIconInlineStyles = {
	sandbox: "transform:scale(0.85);margin-left:1px;",
	tradeOffers: "transform:scale(0.8);margin-top:-1px;",
	themes: "transform:scale(1);margin-top:-3px;background-size:95%;"
}
var roproSidebarSelectedTokensStorageKey = "roproSidebarSelectedTokens"
var roproSidebarSelectedTokensFallback = ["bg-shift-200"]
var roproSidebarSelectedTokens = null

function normalizeRoProSidebarPath(rawHref) {
	var rawCandidate = String(rawHref == null ? "" : rawHref).trim()
	if (rawCandidate.length == 0) {
		return ""
	}
	var parsedPath = rawCandidate
	try {
		parsedPath = new URL(rawCandidate, window.location.origin).pathname || ""
	} catch (_) {}
	var normalizedPath = parsedPath.toLowerCase()
	normalizedPath = normalizedPath.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "")
	normalizedPath = normalizedPath.replace(/\/+$/, "")
	if (normalizedPath.length == 0) {
		return "/"
	}
	return normalizedPath
}

function getRoProSidebarAnchors(menuNode) {
	if (menuNode == null) {
		return []
	}
	var anchors = menuNode.querySelectorAll("li > a[href]")
	if (anchors.length > 0) {
		return anchors
	}
	return menuNode.querySelectorAll("a[href]")
}

function isLegacyRoProSidebarMenu(menuNode) {
	return menuNode != null && typeof menuNode.matches == "function" && menuNode.matches(".left-col-list")
}

function isRoProSidebarAvatarCardAnchor(anchorNode) {
	if (anchorNode == null || typeof anchorNode.querySelector != "function") {
		return false
	}
	if (anchorNode.querySelector(".avatar") != null || anchorNode.querySelector(".avatar-headshot-xs") != null || anchorNode.querySelector(".avatar-card-image") != null || anchorNode.querySelector(".thumbnail-2d-container") != null) {
		return true
	}
	return anchorNode.querySelector("img") != null
}

function matchesRoProSidebarRouteGroups(pathname, routeGroups) {
	if (typeof pathname != "string" || !Array.isArray(routeGroups)) {
		return false
	}
	for (var groupIndex = 0; groupIndex < routeGroups.length; groupIndex++) {
		var groupMatchers = routeGroups[groupIndex]
		if (!Array.isArray(groupMatchers) || groupMatchers.length == 0) {
			continue
		}
		for (var matcherIndex = 0; matcherIndex < groupMatchers.length; matcherIndex++) {
			if (groupMatchers[matcherIndex].test(pathname)) {
				return true
			}
		}
	}
	return false
}

function scoreRoProSidebarMenuCandidate(menuNode) {
	if (menuNode == null || menuNode.tagName !== "UL") {
		return -1
	}
	var anchors = getRoProSidebarAnchors(menuNode)
	if (anchors.length < 6) {
		return -1
	}
	var uniquePaths = {}
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var normalizedPath = normalizeRoProSidebarPath(anchors[anchorIndex].getAttribute("href"))
		if (normalizedPath.length > 0) {
			uniquePaths[normalizedPath] = true
		}
	}
	for (var groupIndex = 0; groupIndex < roproSidebarMenuRequiredRouteGroups.length; groupIndex++) {
		var groupMatchers = roproSidebarMenuRequiredRouteGroups[groupIndex]
		var matchedGroup = false
		for (var pathKeyForGroup in uniquePaths) {
			if (matchesRoProSidebarRouteGroups(pathKeyForGroup, [groupMatchers])) {
				matchedGroup = true
				break
			}
		}
		if (!matchedGroup) {
			return -1
		}
	}
	var score = 0
	for (var matcherIndex = 0; matcherIndex < roproSidebarMenuRouteMatchers.length; matcherIndex++) {
		var matcher = roproSidebarMenuRouteMatchers[matcherIndex]
		for (var pathKey in uniquePaths) {
			if (matcher.test(pathKey)) {
				score++
				break
			}
		}
	}
	return score
}

function isRoProSidebarMenuNodeVisible(menuNode) {
	if (menuNode == null || typeof window.getComputedStyle != "function" || typeof menuNode.getBoundingClientRect != "function") {
		return false
	}
	var computedStyle = window.getComputedStyle(menuNode)
	if (computedStyle != null && (computedStyle.display == "none" || computedStyle.visibility == "hidden")) {
		return false
	}
	var rect = menuNode.getBoundingClientRect()
	return rect.width > 0 && rect.height > 0
}

function getRoProSidebarMenuNode() {
	var menuCandidates = document.querySelectorAll(roproSidebarMenuCandidateSelectors)
	var bestVisibleCandidate = null
	var bestVisibleScore = -1
	var bestHiddenCandidate = null
	var bestHiddenScore = -1
	for (var candidateIndex = 0; candidateIndex < menuCandidates.length; candidateIndex++) {
		var menuCandidate = menuCandidates[candidateIndex]
		var candidateScore = scoreRoProSidebarMenuCandidate(menuCandidate)
		if (candidateScore < 3) {
			continue
		}
		if (isRoProSidebarMenuNodeVisible(menuCandidate)) {
			if (candidateScore > bestVisibleScore) {
				bestVisibleScore = candidateScore
				bestVisibleCandidate = menuCandidate
			}
			continue
		}
		if (candidateScore > bestHiddenScore) {
			bestHiddenScore = candidateScore
			bestHiddenCandidate = menuCandidate
		}
	}
	return bestVisibleCandidate || bestHiddenCandidate || null
}

function nodeTouchesRoProSidebarMenu(node) {
	if (node == null || node.nodeType !== 1) {
		return false
	}
	if (typeof node.matches == "function" && node.matches("li[data-ropro-sidebar-item]")) {
		return true
	}
	if (node.tagName === "UL" && scoreRoProSidebarMenuCandidate(node) >= 3) {
		return true
	}
	if (typeof node.querySelector == "function") {
		if (node.querySelector("li[data-ropro-sidebar-item]") != null) {
			return true
		}
		var nestedMenus = node.querySelectorAll("ul")
		for (var nestedIndex = 0; nestedIndex < nestedMenus.length; nestedIndex++) {
			if (scoreRoProSidebarMenuCandidate(nestedMenus[nestedIndex]) >= 3) {
				return true
			}
		}
	}
	return false
}

function mutationTouchesRoProSidebarMenu(mutation) {
	if (mutation == null || mutation.type != "childList") {
		return false
	}
	if (nodeTouchesRoProSidebarMenu(mutation.target)) {
		return true
	}
	for (var nodeIndex = 0; nodeIndex < mutation.addedNodes.length; nodeIndex++) {
		if (nodeTouchesRoProSidebarMenu(mutation.addedNodes[nodeIndex])) {
			return true
		}
	}
	for (var removedIndex = 0; removedIndex < mutation.removedNodes.length; removedIndex++) {
		if (nodeTouchesRoProSidebarMenu(mutation.removedNodes[removedIndex])) {
			return true
		}
	}
	return false
}

function shouldHydrateRoProSidebarMenu(menuNode) {
	if (menuNode == null || roproSidebarMenuHydrationState == null) {
		return false
	}
	if (roproSidebarMenuHydrationState.showTradeOffersMenuItem && menuNode.querySelector("li[data-ropro-sidebar-item='trade-offers']") == null) {
		return true
	}
	if (roproSidebarMenuHydrationState.sandbox && menuNode.querySelector("li[data-ropro-sidebar-item='sandbox']") == null) {
		return true
	}
	if (roproSidebarMenuHydrationState.themes && menuNode.querySelector("li[data-ropro-sidebar-item='themes']") == null) {
		return true
	}
	return false
}

function resolveRoProSidebarMenuObserverHost(menuNode) {
	if (menuNode == null) {
		return document.body || document.documentElement
	}
	var observerHost = menuNode.closest("#navigation")
	if (observerHost == null) {
		observerHost = menuNode.closest("#left-navigation-container")
	}
	if (observerHost == null) {
		observerHost = menuNode.closest("#left-navigation")
	}
	if (observerHost == null) {
		observerHost = menuNode.closest(".left-col")
	}
	if (observerHost == null) {
		observerHost = menuNode.closest("nav")
	}
	if (observerHost == null) {
		observerHost = menuNode.parentElement
	}
	return observerHost || document.body || document.documentElement
}

function scheduleRoProSidebarMenuHydration() {
	if (roproSidebarMenuHydrationTimer != null) {
		return
	}
	roproSidebarMenuHydrationTimer = setTimeout(function() {
		roproSidebarMenuHydrationTimer = null
		if (ensureRoProSidebarMenuItems()) {
			ensureRoProSidebarMenuObserver()
		}
	}, 0)
}

function ensureRoProSidebarMenuRootObserver() {
	if (roproSidebarMenuRootObserver != null || document.body == null) {
		return
	}
	roproSidebarMenuRootObserver = new MutationObserver(function() {
		if (roproSidebarMenuObserverHost == null || roproSidebarMenuObserverHost.isConnected) {
			return
		}
		ensureRoProSidebarMenuObserver()
		if (shouldHydrateRoProSidebarMenu(getRoProSidebarMenuNode())) {
			scheduleRoProSidebarMenuHydration()
		}
	})
	roproSidebarMenuRootObserver.observe(document.body, {childList: true})
}

function ensureRoProSidebarMenuObserver() {
	if (roproSidebarMenuHydrationState == null) {
		return
	}
	ensureRoProSidebarMenuRootObserver()
	var menuNode = getRoProSidebarMenuNode()
	var observerHost = resolveRoProSidebarMenuObserverHost(menuNode)
	if (observerHost == null) {
		return
	}
	if (roproSidebarMenuObserver != null && roproSidebarMenuObserverHost === observerHost) {
		return
	}
	if (roproSidebarMenuObserver != null) {
		roproSidebarMenuObserver.disconnect()
		roproSidebarMenuObserver = null
		roproSidebarMenuObserverHost = null
	}
	roproSidebarMenuObserver = new MutationObserver(function(mutations) {
		if (roproSidebarMenuHydrationInProgress || roproSidebarMenuHydrationState == null) {
			return
		}
		for (var mutationIndex = 0; mutationIndex < mutations.length; mutationIndex++) {
			if (mutationTouchesRoProSidebarMenu(mutations[mutationIndex])) {
				var currentMenuNode = getRoProSidebarMenuNode()
				if (shouldHydrateRoProSidebarMenu(currentMenuNode)) {
					scheduleRoProSidebarMenuHydration()
				}
				return
			}
		}
	})
	roproSidebarMenuObserver.observe(observerHost, {childList: true, subtree: true})
	roproSidebarMenuObserverHost = observerHost
}

function getRoProSidebarAnchorByMatchers(menuNode, matchers) {
	if (menuNode == null || !Array.isArray(matchers) || matchers.length == 0) {
		return null
	}
	var anchors = getRoProSidebarAnchors(menuNode)
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var anchorPath = normalizeRoProSidebarPath(anchors[anchorIndex].getAttribute("href"))
		for (var matcherIndex = 0; matcherIndex < matchers.length; matcherIndex++) {
			if (matchers[matcherIndex].test(anchorPath)) {
				return anchors[anchorIndex]
			}
		}
	}
	return null
}

function splitRoProSidebarClassTokens(node) {
	var tokens = String(node == null ? "" : node.getAttribute("class") || "").split(/\s+/)
	var result = []
	for (var tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
		if (tokens[tokenIndex].length > 0) {
			result.push(tokens[tokenIndex])
		}
	}
	return result
}

function getRoProSidebarNativeAnchors(menuNode) {
	var anchors = getRoProSidebarAnchors(menuNode)
	var nativeAnchors = []
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var anchorNode = anchors[anchorIndex]
		if (anchorNode.closest("li[data-ropro-sidebar-item]") != null || isRoProSidebarAvatarCardAnchor(anchorNode)) {
			continue
		}
		nativeAnchors.push(anchorNode)
	}
	return nativeAnchors
}

function getRoProSidebarIdleClassTokens(menuNode) {
	var nativeAnchors = getRoProSidebarNativeAnchors(menuNode)
	var counts = {}
	var bestKey = null
	var bestCount = 0
	for (var anchorIndex = 0; anchorIndex < nativeAnchors.length; anchorIndex++) {
		var key = splitRoProSidebarClassTokens(nativeAnchors[anchorIndex]).sort().join(" ")
		counts[key] = (counts[key] || 0) + 1
		if (counts[key] > bestCount) {
			bestCount = counts[key]
			bestKey = key
		}
	}
	if (bestKey == null || bestCount < 3) {
		return null
	}
	return bestKey.split(" ")
}

function hasRoProSidebarIdleClassTokens(anchorNode, idleTokens) {
	var tokens = splitRoProSidebarClassTokens(anchorNode)
	for (var idleIndex = 0; idleIndex < idleTokens.length; idleIndex++) {
		if (tokens.indexOf(idleTokens[idleIndex]) == -1) {
			return false
		}
	}
	return true
}

function getRoProSidebarSelectedExtraTokens(anchorNode, idleTokens) {
	if (anchorNode == null || idleTokens == null || !hasRoProSidebarIdleClassTokens(anchorNode, idleTokens)) {
		return null
	}
	var tokens = splitRoProSidebarClassTokens(anchorNode)
	var extras = []
	for (var tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
		if (idleTokens.indexOf(tokens[tokenIndex]) == -1 && tokens[tokenIndex].indexOf("ropro-") != 0) {
			extras.push(tokens[tokenIndex])
		}
	}
	return extras.length > 0 && extras.length <= 3 ? extras : null
}

function isRoProSidebarAnchorSelected(anchorNode, idleTokens) {
	if (anchorNode == null) {
		return false
	}
	if (anchorNode.hasAttribute("aria-current")) {
		return true
	}
	return getRoProSidebarSelectedExtraTokens(anchorNode, idleTokens) != null
}

function isRoProSidebarClassToken(token) {
	return typeof token == "string" && /^[A-Za-z0-9_-]{1,64}$/.test(token)
}

function refreshRoProSidebarSelectedTokens(menuNode) {
	var idleTokens = getRoProSidebarIdleClassTokens(menuNode)
	if (idleTokens == null) {
		return
	}
	var currentPath = normalizeRoProSidebarPath(window.location.pathname)
	var nativeAnchors = getRoProSidebarNativeAnchors(menuNode)
	var bestExtras = null
	for (var anchorIndex = 0; anchorIndex < nativeAnchors.length; anchorIndex++) {
		var anchorNode = nativeAnchors[anchorIndex]
		if (anchorNode.getAttribute("aria-current") != "page" && normalizeRoProSidebarPath(anchorNode.getAttribute("href")) !== currentPath) {
			continue
		}
		var extras = getRoProSidebarSelectedExtraTokens(anchorNode, idleTokens)
		if (extras != null && extras.every(isRoProSidebarClassToken) && (bestExtras == null || extras.length < bestExtras.length)) {
			bestExtras = extras
		}
	}
	if (bestExtras == null) {
		return
	}
	var previous = roproSidebarSelectedTokens == null ? "" : roproSidebarSelectedTokens.slice().sort().join(" ")
	roproSidebarSelectedTokens = bestExtras
	if (bestExtras.slice().sort().join(" ") !== previous) {
		setLocalStorage(roproSidebarSelectedTokensStorageKey, bestExtras)
	}
}

async function loadRoProSidebarSelectedTokens() {
	if (roproSidebarSelectedTokens != null) {
		return
	}
	var stored = null
	try {
		stored = (await chrome.storage.local.get(roproSidebarSelectedTokensStorageKey))[roproSidebarSelectedTokensStorageKey]
	} catch (e) {
		console.warn("RoPro: read of the learned sidebar classes failed:", e && e.message ? e.message : e)
	}
	if (roproSidebarSelectedTokens != null || !Array.isArray(stored) || stored.length > 3) {
		return
	}
	var valid = []
	for (var storedIndex = 0; storedIndex < stored.length; storedIndex++) {
		if (isRoProSidebarClassToken(stored[storedIndex])) {
			valid.push(stored[storedIndex])
		}
	}
	if (valid.length > 0) {
		roproSidebarSelectedTokens = valid
	}
}

function getRoProSidebarTemplateAnchor(menuNode, itemKey) {
	var templateMatchers = roproSidebarTemplateAnchorMatchers[itemKey] || []
	var anchors = getRoProSidebarAnchors(menuNode)
	var idleTokens = getRoProSidebarIdleClassTokens(menuNode)
	var avatarFallbackAnchor = null
	var selectedFallbackAnchor = null
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var candidateAnchor = anchors[anchorIndex]
		var anchorPath = normalizeRoProSidebarPath(candidateAnchor.getAttribute("href"))
		for (var matcherIndex = 0; matcherIndex < templateMatchers.length; matcherIndex++) {
			if (!templateMatchers[matcherIndex].test(anchorPath)) {
				continue
			}
			if (isRoProSidebarAvatarCardAnchor(candidateAnchor)) {
				if (avatarFallbackAnchor == null) {
					avatarFallbackAnchor = candidateAnchor
				}
				continue
			}
			if (isRoProSidebarAnchorSelected(candidateAnchor, idleTokens)) {
				if (selectedFallbackAnchor == null) {
					selectedFallbackAnchor = candidateAnchor
				}
				continue
			}
			return candidateAnchor
		}
	}
	if (selectedFallbackAnchor != null) {
		return selectedFallbackAnchor
	}
	if (avatarFallbackAnchor != null) {
		return avatarFallbackAnchor
	}
	for (var anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
		var fallbackAnchor = anchors[anchorIndex]
		var normalizedPath = normalizeRoProSidebarPath(fallbackAnchor.getAttribute("href"))
		if (
			!isRoProSidebarAvatarCardAnchor(fallbackAnchor) &&
			normalizedPath.indexOf("/sandbox") == -1 &&
			normalizedPath.indexOf("/themes") == -1 &&
			normalizedPath.indexOf("/board") == -1
		) {
			return fallbackAnchor
		}
	}
	return anchors.length > 0 ? anchors[0] : null
}

function clearRoProSidebarAnchorActiveState(anchorNode, idleTokens) {
	if (anchorNode == null) {
		return
	}
	anchorNode.removeAttribute("aria-current")
	if (idleTokens != null && hasRoProSidebarIdleClassTokens(anchorNode, idleTokens)) {
		anchorNode.className = idleTokens.join(" ")
		return
	}
	var learnedTokens = roproSidebarSelectedTokens || []
	var currentClassName = String(anchorNode.className || "")
	var classTokens = currentClassName.split(/\s+/)
	var nextTokens = []
	for (var tokenIndex = 0; tokenIndex < classTokens.length; tokenIndex++) {
		var classToken = classTokens[tokenIndex].trim()
		if (classToken.length == 0) {
			continue
		}
		if (
			classToken === "active" ||
			classToken === "selected" ||
			classToken === "current" ||
			classToken === "bg-surface-300" ||
			classToken === "bg-shift-200" ||
			learnedTokens.indexOf(classToken) != -1
		) {
			continue
		}
		nextTokens.push(classToken)
	}
	anchorNode.className = nextTokens.join(" ")
}

function syncRoProSidebarCurrentRow(menuNode) {
	if (menuNode == null) {
		return
	}
	var selectedTokens = roproSidebarSelectedTokens || roproSidebarSelectedTokensFallback
	var currentPath = normalizeRoProSidebarPath(window.location.pathname)
	var roProItems = menuNode.querySelectorAll("li[data-ropro-sidebar-item]")
	for (var itemIndex = 0; itemIndex < roProItems.length; itemIndex++) {
		var anchorNode = roProItems[itemIndex].querySelector("a[href]")
		if (anchorNode == null) {
			continue
		}
		var isCurrent = normalizeRoProSidebarPath(anchorNode.getAttribute("href")) === currentPath
		if (isCurrent) {
			anchorNode.setAttribute("aria-current", "page")
		} else {
			anchorNode.removeAttribute("aria-current")
		}
		for (var tokenIndex = 0; tokenIndex < selectedTokens.length; tokenIndex++) {
			anchorNode.classList.toggle(selectedTokens[tokenIndex], isCurrent)
		}
	}
}

function applyRoProSidebarGlyph(glyphNode, sidebarItemKey) {
	var tokens = splitRoProSidebarClassTokens(glyphNode)
	for (var tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
		if (/^icon-(regular|filled)-/.test(tokens[tokenIndex])) {
			glyphNode.classList.remove(tokens[tokenIndex])
		}
	}
	glyphNode.classList.add("ropro-sidebar-glyph")
	glyphNode.classList.add("icon-regular-ropro-" + sidebarItemKey)
}

function removeRoProSidebarAccessoryNodes(anchorNode) {
	if (anchorNode == null) {
		return
	}
	var accessoryNodes = anchorNode.querySelectorAll(".dynamic-width-item, .notification, .notification-blue, .foundation-web-badge")
	for (var accessoryIndex = 0; accessoryIndex < accessoryNodes.length; accessoryIndex++) {
		accessoryNodes[accessoryIndex].remove()
	}
}

function getRoProSidebarLabelNode(anchorNode) {
	if (anchorNode == null) {
		return null
	}
	var labelSelectors = [".dynamic-ellipsis-item", ".text-truncate-end", ".text-no-wrap", ".ropro-sidebar-item-label"]
	for (var selectorIndex = 0; selectorIndex < labelSelectors.length; selectorIndex++) {
		var labelNode = anchorNode.querySelector(labelSelectors[selectorIndex])
		if (labelNode != null && String(labelNode.textContent || "").trim().length > 0) {
			return labelNode
		}
	}
	var textNodes = anchorNode.querySelectorAll("span, div, p")
	for (var nodeIndex = textNodes.length - 1; nodeIndex >= 0; nodeIndex--) {
		var node = textNodes[nodeIndex]
		if (node == null || node.children.length > 0) {
			continue
		}
		if (String(node.textContent || "").trim().length > 0) {
			return node
		}
	}
	return null
}

function ensureRoProSidebarIconNode(anchorNode) {
	if (anchorNode == null) {
		return null
	}
	var iconNode = anchorNode.querySelector(".new-menu-icon")
	if (iconNode != null) {
		return iconNode
	}
	var spanNodes = anchorNode.querySelectorAll("span")
	for (var spanIndex = 0; spanIndex < spanNodes.length; spanIndex++) {
		var spanNode = spanNodes[spanIndex]
		if (spanNode.querySelector("img") != null) {
			continue
		}
		var spanClassName = String(spanNode.className || "")
		if (
			spanNode.getAttribute("role") == "presentation" ||
			spanClassName.indexOf("icon") != -1 ||
			spanClassName.indexOf("avatar") != -1
		) {
			return spanNode
		}
	}
	var firstContainer = null
	for (var childIndex = 0; childIndex < anchorNode.children.length; childIndex++) {
		var child = anchorNode.children[childIndex]
		if (child.tagName == "DIV" && child.getAttribute("role") == "presentation") {
			continue
		}
		if (child.tagName == "DIV" || child.tagName == "SPAN") {
			firstContainer = child
			break
		}
	}
	if (firstContainer == null) {
		firstContainer = document.createElement("span")
		anchorNode.insertBefore(firstContainer, anchorNode.firstChild)
	}
	iconNode = document.createElement("span")
	if (firstContainer.firstChild != null) {
		firstContainer.insertBefore(iconNode, firstContainer.firstChild)
	} else {
		firstContainer.appendChild(iconNode)
	}
	return iconNode
}

function createRoProSidebarListItem(menuNode, itemKey, anchorClassName, href, label) {
	var templateAnchor = getRoProSidebarTemplateAnchor(menuNode, itemKey)
	if (templateAnchor == null) {
		return null
	}
	var templateListItem = templateAnchor.closest("li")
	if (templateListItem == null) {
		return null
	}
	var listItemNode = templateListItem.cloneNode(true)
	var sidebarItemKey = itemKey === "tradeOffers" ? "trade-offers" : itemKey
	listItemNode.setAttribute("data-ropro-sidebar-item", sidebarItemKey)
	var anchorNode = listItemNode.querySelector("a[href]")
	if (anchorNode == null) {
		return null
	}
	clearRoProSidebarAnchorActiveState(anchorNode, getRoProSidebarIdleClassTokens(menuNode))
	removeRoProSidebarAccessoryNodes(anchorNode)
	anchorNode.href = href
	anchorNode.removeAttribute("id")
	anchorNode.removeAttribute("target")
	if (anchorNode.getAttribute("role") == "button") {
		anchorNode.removeAttribute("role")
	}
	anchorNode.classList.add(anchorClassName)
	var labelNode = getRoProSidebarLabelNode(anchorNode)
	if (labelNode == null) {
		labelNode = document.createElement("span")
		anchorNode.appendChild(labelNode)
	}
	labelNode.textContent = label
	labelNode.classList.add("ropro-sidebar-item-label")
	var glyphNode = isLegacyRoProSidebarMenu(menuNode) || menuNode.closest("#left-navigation-container") == null ? null : anchorNode.querySelector('[data-testid="foundation-web-icon"]')
	if (glyphNode != null) {
		applyRoProSidebarGlyph(glyphNode, sidebarItemKey)
		return listItemNode
	}
	var iconNode = ensureRoProSidebarIconNode(anchorNode)
	if (iconNode != null) {
		iconNode.className = "new-menu-icon ropro-sidebar-icon"
		iconNode.removeAttribute("style")
		if (isLegacyRoProSidebarMenu(menuNode) && typeof roproSidebarIconInlineStyles[itemKey] == "string") {
			iconNode.setAttribute("style", roproSidebarIconInlineStyles[itemKey])
		}
	}
	return listItemNode
}

function createTradeOffersSidebarListItem(menuNode) {
	var offerLI = createRoProSidebarListItem(menuNode, "tradeOffers", "offers-icon", "/board", 'Trade Board')
	if (offerLI == null) {
		return null
	}
	return offerLI
}

function createSandboxSidebarListItem(menuNode) {
	return createRoProSidebarListItem(menuNode, "sandbox", "sandbox-icon", "/sandbox", 'Sandbox')
}

function createThemesSidebarListItem(menuNode) {
	return createRoProSidebarListItem(menuNode, "themes", "themes-icon", "/themes", 'Themes')
}

function insertSidebarMenuItemAfterAnchor(menuNode, listItemNode, anchorMatchers) {
	if (menuNode == null || listItemNode == null) {
		return
	}
	var anchor = getRoProSidebarAnchorByMatchers(menuNode, anchorMatchers || [])
	if (anchor == null) {
		menuNode.appendChild(listItemNode)
		return
	}
	var anchorListItem = anchor.closest("li")
	if (anchorListItem == null || anchorListItem.parentElement !== menuNode) {
		menuNode.appendChild(listItemNode)
		return
	}
	if (anchorListItem.nextElementSibling != null) {
		menuNode.insertBefore(listItemNode, anchorListItem.nextElementSibling)
		return
	}
	menuNode.appendChild(listItemNode)
}

function ensureRoProSidebarMenuItems() {
	var menu = getRoProSidebarMenuNode()
	if (menu == null || roproSidebarMenuHydrationState == null) {
		return false
	}
	roproSidebarMenuHydrationInProgress = true
	try {
		refreshRoProSidebarSelectedTokens(menu)
		var existingRoProItems = menu.querySelectorAll("li[data-ropro-sidebar-item]")
		for (var existingIndex = 0; existingIndex < existingRoProItems.length; existingIndex++) {
			existingRoProItems[existingIndex].remove()
		}
		if (roproSidebarMenuHydrationState.sandbox) {
			var sandboxLI = createSandboxSidebarListItem(menu)
			if (sandboxLI != null) {
				insertSidebarMenuItemAfterAnchor(menu, sandboxLI, roproSidebarInsertionAnchorMatchers.sandbox)
			}
		}
		if (roproSidebarMenuHydrationState.showTradeOffersMenuItem) {
			var offerLI = createTradeOffersSidebarListItem(menu)
			if (offerLI != null) {
				insertSidebarMenuItemAfterAnchor(menu, offerLI, roproSidebarInsertionAnchorMatchers.tradeOffers)
			}
		}
		if (roproSidebarMenuHydrationState.themes) {
			var themesLI = createThemesSidebarListItem(menu)
			if (themesLI != null) {
				insertSidebarMenuItemAfterAnchor(menu, themesLI, roproSidebarInsertionAnchorMatchers.themes)
			}
		}
		if (isLegacyRoProSidebarMenu(menu)) {
			var menuItems = menu.getElementsByTagName("li")
			for (var itemIndex = 0; itemIndex < menuItems.length; itemIndex++) {
				var listItem = menuItems[itemIndex]
				listItem.style.display = "block"
				if (listItem.getElementsByTagName("a").length > 0) {
					listItem.getElementsByTagName("a")[0].style.display = ""
				}
			}
		} else {
			syncRoProSidebarCurrentRow(menu)
		}
	} finally {
		roproSidebarMenuHydrationInProgress = false
	}
	return true
}

function waitForSelector(selector, intervalMs, timeoutMs) {
	return new Promise(function(resolve) {
		var el = document.querySelector(selector)
		if (el != null) {
			resolve(el)
			return
		}
		var elapsed = 0
		var timer = setInterval(function() {
			elapsed += intervalMs
			el = document.querySelector(selector)
			if (el != null) {
				clearInterval(timer)
				resolve(el)
				return
			}
			if (elapsed >= timeoutMs) {
				clearInterval(timer)
				resolve(null)
			}
		}, intervalMs)
	})
}

function waitForSidebarMenu(intervalMs, timeoutMs) {
	return new Promise(function(resolve) {
		var menu = getRoProSidebarMenuNode()
		if (menu != null) {
			resolve(menu)
			return
		}
		var elapsed = 0
		var timer = setInterval(function() {
			elapsed += intervalMs
			menu = getRoProSidebarMenuNode()
			if (menu != null) {
				clearInterval(timer)
				resolve(menu)
				return
			}
			if (elapsed >= timeoutMs) {
				clearInterval(timer)
				resolve(null)
			}
		}, intervalMs)
	})
}

var roproSyntheticNavPagePattern = /\/(sandbox|themes|board|genre-search)\/?$/i

function isRoProSyntheticNavPage() {
	var pathname = window.location.pathname.toLowerCase()
	pathname = pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/, '')
	return roproSyntheticNavPagePattern.test(pathname)
}

function sanitizeCachedNavHtml(html) {
	var doc = new DOMParser().parseFromString(html, 'text/html')
	var dangerous = doc.querySelectorAll('script, iframe, object, embed, form')
	for (var i = 0; i < dangerous.length; i++) {
		dangerous[i].remove()
	}
	var all = doc.body.querySelectorAll('*')
	for (var i = 0; i < all.length; i++) {
		var attrs = all[i].attributes
		for (var j = attrs.length - 1; j >= 0; j--) {
			var name = attrs[j].name.toLowerCase()
			if (name.indexOf('on') === 0) {
				all[i].removeAttribute(attrs[j].name)
			}
		}
		var href = all[i].getAttribute('href')
		// eslint-disable-next-line no-script-url -- safety guard that detects and removes javascript: URLs
		if (typeof href === 'string' && href.replace(/\s/g, '').toLowerCase().indexOf('javascript:') === 0) {
			all[i].setAttribute('href', '#')
		}
		var src = all[i].getAttribute('src')
		// eslint-disable-next-line no-script-url -- safety guard that detects and removes javascript: URLs
		if (typeof src === 'string' && src.replace(/\s/g, '').toLowerCase().indexOf('javascript:') === 0) {
			all[i].removeAttribute('src')
		}
	}
	return doc.body.innerHTML
}

function isNewReactLeftNav(container) {
	if (container == null) {
		return false
	}
	return container.querySelector('.left-nav') != null
}

function clearRoProCachedNavSelection(root) {
	var rowAnchors = root.querySelectorAll('nav li > a')
	var selectedTokens = roproSidebarSelectedTokens || roproSidebarSelectedTokensFallback
	for (var i = 0; i < rowAnchors.length; i++) {
		rowAnchors[i].removeAttribute('aria-current')
		for (var j = 0; j < selectedTokens.length; j++) {
			rowAnchors[i].classList.remove(selectedTokens[j])
		}
	}
}

function cacheLeftNavHTML() {
	var container = document.getElementById('left-navigation-container')
	if (container == null || container.children.length === 0) {
		return
	}
	if (!isNewReactLeftNav(container)) {
		return
	}
	var liveMenu = getRoProSidebarMenuNode()
	if (liveMenu != null) {
		refreshRoProSidebarSelectedTokens(liveMenu)
	}
	var clone = container.cloneNode(true)
	var roProItems = clone.querySelectorAll('li[data-ropro-sidebar-item]')
	for (var i = 0; i < roProItems.length; i++) {
		roProItems[i].remove()
	}
	var activeLinks = clone.querySelectorAll('.bg-surface-300')
	for (var i = 0; i < activeLinks.length; i++) {
		activeLinks[i].classList.remove('bg-surface-300')
	}
	clearRoProCachedNavSelection(clone)
	var roProClasses = clone.querySelectorAll('[class*="ropro-"]')
	for (var i = 0; i < roProClasses.length; i++) {
		var el = roProClasses[i]
		var classes = el.className.split(/\s+/)
		for (var j = classes.length - 1; j >= 0; j--) {
			if (classes[j].indexOf('ropro-') !== -1) {
				el.classList.remove(classes[j])
			}
		}
	}
	var loadingImgs = clone.querySelectorAll('img.loading')
	for (var i = 0; i < loadingImgs.length; i++) {
		loadingImgs[i].classList.remove('loading')
	}
	var shimmerEls = clone.querySelectorAll('.shimmer')
	for (var i = 0; i < shimmerEls.length; i++) {
		shimmerEls[i].classList.remove('shimmer')
	}
	setLocalStorage('roproCachedLeftNavHTML', clone.innerHTML)
}

function fixRestoredNavShimmer(container) {
	var shimmerEls = container.querySelectorAll('.shimmer')
	for (var i = 0; i < shimmerEls.length; i++) {
		shimmerEls[i].classList.remove('shimmer')
	}
	var loadingImgs = container.querySelectorAll('img.loading')
	for (var i = 0; i < loadingImgs.length; i++) {
		loadingImgs[i].classList.remove('loading')
	}
	var thumbContainers = container.querySelectorAll('.thumbnail-2d-container')
	for (var i = 0; i < thumbContainers.length; i++) {
		thumbContainers[i].style.animation = 'none'
		thumbContainers[i].style.background = 'transparent'
	}
}

function fixRestoredNavAvatar(container) {
	var thumbContainers = container.querySelectorAll('.thumbnail-2d-container')
	if (thumbContainers.length === 0) { return }
	var alreadyHasImg = false
	for (var i = 0; i < thumbContainers.length; i++) {
		if (thumbContainers[i].querySelector('img[src]') != null) {
			alreadyHasImg = true
			break
		}
	}
	if (alreadyHasImg) { return }
	getUserId().then(function(userId) {
		if (!userId) { return }
		chrome.runtime.sendMessage(
			{greeting: "GetURL", url: "https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + userId + "&size=150x150&format=Png&isCircular=false"},
			function(resp) {
				try {
					var data = typeof resp === 'string' ? JSON.parse(resp) : resp
					if (!data || !data.data || !data.data[0] || !data.data[0].imageUrl) { return }
					var imgUrl = data.data[0].imageUrl
					var freshContainers = container.querySelectorAll('.thumbnail-2d-container')
					for (var i = 0; i < freshContainers.length; i++) {
						if (freshContainers[i].querySelector('img[src]') != null) { continue }
						freshContainers[i].style.animation = 'none'
						freshContainers[i].style.background = 'transparent'
						freshContainers[i].classList.remove('shimmer')
						var img = document.createElement('img')
						img.src = imgUrl
						img.alt = ''
						img.style.width = '100%'
						img.style.height = '100%'
						img.style.borderRadius = '50%'
						img.style.objectFit = 'cover'
						freshContainers[i].innerHTML = ''
						freshContainers[i].appendChild(img)
					}
				} catch (e) { catchAndLog("ERR-PG-5149", "sidebar_avatar_thumbnail")(e); }
			}
		)
	})
}

function wireRestoredNavHamburger(container) {
	var leftNav = container.querySelector('.left-nav')
	if (leftNav == null) {
		return
	}
	var hamburger = document.querySelector('#header-menu-icon button.menu-button')
	if (hamburger == null) {
		return
	}
	hamburger.addEventListener('click', function() {
		var isOpen = leftNav.classList.contains('ropro-nav-force-open')
		leftNav.classList.remove('ropro-nav-force-open')
		leftNav.classList.remove('ropro-nav-force-closed')
		if (isOpen) {
			leftNav.classList.add('ropro-nav-force-closed')
		} else {
			leftNav.classList.add('ropro-nav-force-open')
		}
	})
	window.addEventListener('resize', function() {
		var hamburgerVisible = hamburger.offsetWidth > 0 && hamburger.offsetHeight > 0
		if (!hamburgerVisible) {
			leftNav.classList.remove('ropro-nav-force-open')
			leftNav.classList.remove('ropro-nav-force-closed')
		}
	})
}

async function restoreCachedLeftNav() {
	var container = document.getElementById('left-navigation-container')
	if (container == null) {
		return false
	}
	if (container.children.length > 0) {
		return true
	}
	var cached = await getLocalStorage('roproCachedLeftNavHTML')
	if (typeof cached !== 'string' || cached.length === 0) {
		return false
	}
	if (cached.indexOf('left-nav') === -1) {
		return false
	}
	var sanitized = sanitizeCachedNavHtml(cached)
	// eslint-disable-next-line no-unsanitized/property -- Roblox page DOM cached via chrome.storage.local; sanitized through DOMParser round-trip (scripts, iframes, on* handlers, javascript: URLs stripped)
	container.innerHTML = sanitized
	clearRoProCachedNavSelection(container)
	fixRestoredNavShimmer(container)
	fixRestoredNavAvatar(container)
	wireRestoredNavHamburger(container)
	return true
}

