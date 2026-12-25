function findRoProProfileSocialCountsContainer() {
	var legacyDetails = document.getElementsByClassName('profile-header-details')
	if (legacyDetails.length > 0) {
		var legacyCounts = legacyDetails[0].getElementsByClassName('profile-header-social-counts')
		if (legacyCounts.length > 0) {
			return legacyCounts[0]
		}
	}
	var header = document.getElementById("user-profile-header-bg")
	if (header == null) {
		header = document.querySelector(".user-profile-header")
	}
	if (header == null) {
		return null
	}

	var directLink = findRoProProfileSocialLink(header)
	var container = directLink != null ? directLink.parentElement : null
	while (container != null && container !== document.body) {
		if (getRoProProfileSocialSignals(container).length >= 2) {
			return container
		}
		container = container.parentElement
	}

	var structuralCandidates = header.querySelectorAll('div, ul, nav, section')
	for (var candidateIndex = 0; candidateIndex < structuralCandidates.length; candidateIndex++) {
		var candidate = structuralCandidates[candidateIndex]
		if (getRoProProfileSocialSignals(candidate).length >= 2) {
			return candidate
		}
	}

	if (directLink != null && directLink.parentElement != null) {
		return directLink.parentElement
	}
	return null
}

function getRoProProfileSocialRoute(node) {
	if (node == null || typeof node.getAttribute != "function") {
		return null
	}
	var href = node.getAttribute("href")
	if (typeof href != "string" || href.length == 0) {
		return null
	}
	var url
	try {
		url = new URL(href, location.origin)
	} catch (e) {
		return null
	}
	if (url.origin !== location.origin || !/^(\/[a-z]{2}(-[a-z]{2})?)?\/users\/\d+\/friends\/?$/i.test(url.pathname)) {
		return null
	}
	if (url.hash == "") {
		return "friends"
	}
	var routeMatch = /^#!\/(friends|followers|following)$/.exec(url.hash)
	return routeMatch != null ? routeMatch[1] : null
}

function findRoProProfileSocialLink(root) {
	if (root == null || typeof root.querySelectorAll != "function") {
		return null
	}
	var links = root.querySelectorAll("a[href]")
	for (var i = 0; i < links.length; i++) {
		if (links[i].id != "roproMutualCountNode" && getRoProProfileSocialRoute(links[i]) != null) {
			return links[i]
		}
	}
	return null
}

function getRoProProfileSocialSignals(container) {
	if (container == null || typeof container.children == "undefined") {
		return []
	}
	var signals = []
	var hasRoute = false
	for (var i = 0; i < container.children.length; i++) {
		var node = container.children[i]
		if (node == null || node.id == "roproMutualCountNode" || node.tagName != "A") {
			continue
		}
		signals.push(node)
		if (getRoProProfileSocialRoute(node) != null) {
			hasRoute = true
		}
	}
	return hasRoute ? signals : []
}

function getRoProMutualDisplayText(numMutuals, showCount = true, readFailed = false) {
	if (readFailed) {
		return "? Mutuals"
	}
	if (!showCount) {
		return "Mutuals"
	}
	var parsedCount = parseInt(numMutuals, 10)
	if (!Number.isFinite(parsedCount) || parsedCount < 0) {
		parsedCount = 0
	}
	return `${parsedCount} Mutual${parsedCount == 1 ? "" : "s"}`
}

function setRoProMutualNodeDisplayText(mutualNode, textValue) {
	if (mutualNode == null || typeof textValue != "string" || textValue.length == 0) {
		return
	}
	var textNode = mutualNode.querySelector("span.text-no-wrap, span")
	if (textNode != null) {
		textNode.textContent = textValue
		return
	}
	mutualNode.textContent = textValue
}

function buildRoProMutualSocialNode(numMutuals, profileUserId, container, showCount = true, readFailed = false) {
	var displayText = getRoProMutualDisplayText(numMutuals, showCount, readFailed)
	var mutualTitle
	if (showCount) {
		mutualTitle = `Mutual${parseInt(numMutuals, 10) == 1 ? "" : "s"}`
	} else {
		mutualTitle = "Mutuals"
	}
	var mutualLinkHref = `https://www.roblox.com/users/${parseInt(profileUserId)}/friends#!/friends#mutuals`
	if (container != null && container.tagName != null && container.tagName.toUpperCase() == "UL") {
		var legacyNode = document.createElement("li")
		legacyNode.id = "roproMutualCountNode"
		var legacyNodeLink = document.createElement("a")
		legacyNodeLink.className = "profile-header-social-count"
		legacyNodeLink.href = mutualLinkHref
		legacyNodeLink.title = mutualTitle
		var countNode = document.createElement("span")
		countNode.className = "MuiTypography-root web-blox-css-tss-hzyup-Typography-body1-Typography-root MuiTypography-inherit web-blox-css-mui-clml2g"
		if (showCount) {
			var countPrefixNode = document.createElement("b")
			countPrefixNode.textContent = String(parseInt(numMutuals, 10))
			countNode.appendChild(countPrefixNode)
			countNode.appendChild(document.createTextNode(" "))
		}
		countNode.appendChild(document.createTextNode(displayText))
		legacyNodeLink.appendChild(countNode)
		legacyNode.appendChild(legacyNodeLink)
		return legacyNode
	}
	var templateLink = findRoProProfileSocialLink(container)
	if (templateLink != null) {
		var nextGenNode = templateLink.cloneNode(true)
		nextGenNode.id = "roproMutualCountNode"
		nextGenNode.href = mutualLinkHref
		nextGenNode.setAttribute("aria-disabled", "false")
		nextGenNode.classList.remove("opacity-[0.5]")
		setRoProMutualNodeDisplayText(nextGenNode, displayText)
		return nextGenNode
	}
	var fallbackNode = document.createElement("a")
	fallbackNode.id = "roproMutualCountNode"
	fallbackNode.href = mutualLinkHref
	fallbackNode.className = "profile-header-social-count"
	fallbackNode.title = mutualTitle
	fallbackNode.textContent = displayText
	return fallbackNode
}

var ROPRO_PROFILE_MUTUAL_COUNT_CACHE_TTL_MS = 60 * 1000
var roproProfileMutualCountCache = {}
var roproProfileMutualCountPending = {}

function normalizeRoProProfileMutualUserId(value) {
	var parsed = parseInt(value, 10)
	if (!Number.isFinite(parsed) || parsed <= 0) {
		return null
	}
	return String(parsed)
}

function getRoProProfileCachedMutualFriendCount(userId) {
	var normalizedUserId = normalizeRoProProfileMutualUserId(userId)
	if (normalizedUserId == null) {
		return undefined
	}
	var cached = roproProfileMutualCountCache[normalizedUserId]
	if (cached == null || typeof cached != "object" || !Number.isFinite(cached.fetchedAt)) {
		return undefined
	}
	if (Date.now() - cached.fetchedAt > ROPRO_PROFILE_MUTUAL_COUNT_CACHE_TTL_MS) {
		delete roproProfileMutualCountCache[normalizedUserId]
		return undefined
	}
	return cached.count
}

async function fetchRoProProfileMutualFriendCount(userId) {
	var normalizedUserId = normalizeRoProProfileMutualUserId(userId)
	if (normalizedUserId == null) {
		return null
	}
	var cached = getRoProProfileCachedMutualFriendCount(normalizedUserId)
	if (cached !== undefined) {
		return cached
	}
	if (roproProfileMutualCountPending[normalizedUserId] != null) {
		return await roproProfileMutualCountPending[normalizedUserId]
	}
	roproProfileMutualCountPending[normalizedUserId] = fetchMutualFriends(normalizedUserId)
		.then(function(mutuals) {
			var count = Array.isArray(mutuals) ? mutuals.length : null
			roproProfileMutualCountCache[normalizedUserId] = {
				count: count,
				fetchedAt: Date.now()
			}
			return count
		})
		.catch(function(e) {
			catchAndLog('ERR-PG-5072', 'fetchMutualFriendCount')(e);
			roproProfileMutualCountCache[normalizedUserId] = {
				count: null,
				fetchedAt: Date.now()
			}
			return null
		})
	try {
		return await roproProfileMutualCountPending[normalizedUserId]
	} finally {
		delete roproProfileMutualCountPending[normalizedUserId]
	}
}

function roproProfileContainerIsVisible(container) {
	if (container == null || typeof container != "object" || container.isConnected !== true) {
		return false
	}
	try {
		var style = window.getComputedStyle(container)
		if (style.display == "none" || style.visibility == "hidden") {
			return false
		}
	} catch (e) {
		return false
	}
	return container.getClientRects().length > 0
}

function upsertRoProProfileMutualNode(mutualNode, targetContainer, insertionRef) {
	if (mutualNode == null || targetContainer == null) {
		return false
	}
	var existingNode = document.getElementById("roproMutualCountNode")
	if (
		insertionRef != null &&
		insertionRef.parentElement === targetContainer &&
		insertionRef !== existingNode
	) {
		targetContainer.insertBefore(mutualNode, insertionRef)
	} else {
		targetContainer.appendChild(mutualNode)
	}
	if (existingNode != null && existingNode !== mutualNode) {
		existingNode.remove()
	}
	return true
}

function insertRoProProfileMutualSocialNode(mutualNode, friendsBar) {
	if (mutualNode == null || friendsBar == null) {
		return false
	}
	mutualNode.classList.remove("ropro-profile-mutual-fallback-link")
	var insertionRef = getRoProProfileMutualInsertionRef(friendsBar)
	return upsertRoProProfileMutualNode(mutualNode, friendsBar, insertionRef)
}

function getRoProProfileMutualInsertionRef(friendsBar) {
	var socialNodes = getRoProProfileSocialSignals(friendsBar)
	if (!Array.isArray(socialNodes) || socialNodes.length == 0) {
		return null
	}
	var connectionIndex = -1
	for (var i = 0; i < socialNodes.length; i++) {
		if (getRoProProfileSocialRoute(socialNodes[i]) == "friends") {
			connectionIndex = i
			break
		}
	}
	var targetIndex = connectionIndex >= 0 ? connectionIndex + 1 : 1
	if (targetIndex >= 0 && targetIndex < socialNodes.length) {
		return socialNodes[targetIndex]
	}
	return null
}

function insertRoProProfileMutualFallbackNode(mutualNode) {
	if (mutualNode == null) {
		return false
	}
	var socialContainer = findRoProProfileSocialCountsContainer()
	if (roproProfileContainerIsVisible(socialContainer)) {
		mutualNode.classList.remove("ropro-profile-mutual-fallback-link")
		return insertRoProProfileMutualSocialNode(mutualNode, socialContainer)
	}
	var fallbackHost = findRoProLastOnlineHeaderParent()
	if (fallbackHost == null) {
		return false
	}
	mutualNode.classList.add("ropro-profile-mutual-fallback-link")
	var lastOnlineLine = document.getElementById("roproLastOnlineHeaderLine")
	var insertionRef = null
	if (lastOnlineLine != null && lastOnlineLine.parentElement === fallbackHost) {
		insertionRef = lastOnlineLine
	}
	var inserted = upsertRoProProfileMutualNode(mutualNode, fallbackHost, insertionRef)
	if (!inserted) {
		return false
	}
	moveRoProLastOnlineHeaderLineToBottom(fallbackHost)
	return inserted
}

async function addMutuals(attempt = 0) {
	var userIdFromUrl = parseInt(getIdFromURL(location.href))
	if (!Number.isFinite(userIdFromUrl) || userIdFromUrl <= 0) {
		return
	}
	var initialFriendsBar = findRoProProfileSocialCountsContainer()
	if (roproProfileContainerIsVisible(initialFriendsBar)) {
		var initialSocialNode = buildRoProMutualSocialNode(0, userIdFromUrl, initialFriendsBar, false)
		if (initialSocialNode != null) {
			insertRoProProfileMutualSocialNode(initialSocialNode, initialFriendsBar)
		}
	} else if (initialFriendsBar == null && attempt >= 8) {
		var initialFallbackNode = buildRoProMutualSocialNode(0, userIdFromUrl, null, false)
		if (initialFallbackNode != null) {
			insertRoProProfileMutualFallbackNode(initialFallbackNode)
		}
	}

	var mutualFriendCount = await fetchRoProProfileMutualFriendCount(userIdFromUrl)
	var mutualReadFailed = !Number.isFinite(mutualFriendCount)
	var showCount = !mutualReadFailed && mutualFriendCount > 0
	var displayCount = showCount ? mutualFriendCount : 0

	var finalFriendsBar = findRoProProfileSocialCountsContainer()
	if (roproProfileContainerIsVisible(finalFriendsBar)) {
		var finalSocialNode = buildRoProMutualSocialNode(displayCount, userIdFromUrl, finalFriendsBar, showCount, mutualReadFailed)
		if (finalSocialNode != null) {
			insertRoProProfileMutualSocialNode(finalSocialNode, finalFriendsBar)
			if (attempt < 8) {
				setTimeout(function() {
					addMutuals(attempt + 1)
				}, 1200)
			}
			return
		}
	}
	if (finalFriendsBar == null) {
		var finalFallbackNode = buildRoProMutualSocialNode(displayCount, userIdFromUrl, null, showCount, mutualReadFailed)
		if (finalFallbackNode != null) {
			insertRoProProfileMutualFallbackNode(finalFallbackNode)
		}
	}
	if (attempt < 25) {
		setTimeout(function() {
			addMutuals(attempt + 1)
		}, 400)
	}
}

