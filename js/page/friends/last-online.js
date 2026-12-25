function setUnfriended(elem) {
    elem.parentNode.getElementsByClassName('avatar-card-container')[0].classList.add('disabled')
    elem.parentNode.getElementsByClassName('avatar-card-container')[0].getElementsByClassName('avatar')[0].style.filter = "grayscale(1)"
    var unfriendedText = "Unfriended"
    var unfriendedLabel = document.createElement('div')
    unfriendedLabel.className = 'avatar-card-label'
    unfriendedLabel.textContent = unfriendedText
    elem.parentNode.getElementsByClassName('avatar-card-container')[0].getElementsByClassName('avatar-card-caption')[0].getElementsByTagName('span')[0].appendChild(unfriendedLabel)
    elem.remove()
}

var unfriendedUsers = {}

var ROPRO_FRIEND_LAST_ONLINE_PUBLIC_CACHE_MS = 5 * 60 * 1000
var ROPRO_FRIEND_LAST_ONLINE_UNAVAILABLE_CACHE_MS = 2 * 60 * 1000
var ROPRO_FRIEND_LAST_ONLINE_ERROR_CACHE_MS = 60 * 1000
var ROPRO_FRIEND_LAST_ONLINE_SCAN_INTERVAL_MS = 60 * 1000
var roproFriendLastOnlineCache = {}
var roproFriendLastOnlinePending = {}
var roproFriendLastOnlineObserver = null
var roproFriendLastOnlineScanTimeout = null
var roproFriendLastOnlineInterval = null
var roproFriendLastOnlineRefreshRunning = false
var roproFriendLastOnlineRefreshQueued = false
var roproFriendLastOnlineInitialized = false

function normalizeRoProFriendUserId(value) {
	if (typeof value == "number" && Number.isInteger(value) && value > 0) {
		return value
	}
	if (typeof value != "string") {
		return null
	}
	var candidate = value.trim()
	if (!/^[0-9]{1,20}$/.test(candidate)) {
		return null
	}
	var parsed = parseInt(candidate, 10)
	if (!Number.isFinite(parsed) || parsed <= 0) {
		return null
	}
	return parsed
}

function getRoProFriendCardUserId(card) {
	if (card == null || typeof card != "object") {
		return null
	}
	var cardId = normalizeRoProFriendUserId(card.id)
	if (cardId != null) {
		return cardId
	}
	if (typeof card.querySelector != "function") {
		return null
	}
	var profileLink = card.querySelector('a.avatar-card-link[href*="/users/"]')
	if (profileLink == null || typeof profileLink.getAttribute != "function") {
		return null
	}
	var href = profileLink.getAttribute("href")
	if (typeof href != "string" || href.length == 0) {
		return null
	}
	var match = href.match(/\/users\/([0-9]{1,20})(?:\/|$)/i)
	if (match == null) {
		return null
	}
	return normalizeRoProFriendUserId(match[1])
}

function getRoProFriendLastOnlineCards() {
	var candidates = document.querySelectorAll('.avatar-cards .avatar-card, .avatar-card-content')
	var cards = []
	var seenCaptionNodes = new Set()
	for (var i = 0; i < candidates.length; i++) {
		var card = candidates[i]
		if (card == null || typeof card.querySelector != "function") {
			continue
		}
		var caption = card.querySelector('.avatar-card-caption')
		if (caption == null || seenCaptionNodes.has(caption)) {
			continue
		}
		var userId = getRoProFriendCardUserId(card)
		if (userId == null) {
			continue
		}
		seenCaptionNodes.add(caption)
		cards.push({card: card, userId: userId})
	}
	return cards
}

function formatRoProFriendLastOnlineRelative(date) {
	var seconds = Math.max(0, Math.floor((new Date().getTime() - date.getTime()) / 1000))
	if (seconds < 60) {
		return `${seconds} sec${seconds == 1 ? "" : "s"} ago`
	}
	var minutes = Math.floor(seconds / 60)
	if (minutes < 60) {
		return `${minutes} min${minutes == 1 ? "" : "s"} ago`
	}
	var hours = Math.floor(minutes / 60)
	if (hours < 24) {
		return `${hours} hour${hours == 1 ? "" : "s"} ago`
	}
	var days = Math.floor(hours / 24)
	if (days < 30) {
		return `${days} day${days == 1 ? "" : "s"} ago`
	}
	var months = Math.floor(days / 30)
	if (months < 20) {
		return `${months} month${months == 1 ? "" : "s"} ago`
	}
	var years = Math.floor(months / 12)
	return `${years} year${years == 1 ? "" : "s"} ago`
}

function formatRoProFriendLastOnlineAbsolute(date, timezone) {
	var options = {dateStyle: "medium", timeStyle: "short"}
	if (timezone != "local") {
		options.timeZone = timezone
	}
	try {
		var formatted = new Intl.DateTimeFormat(undefined, options).format(date)
		if (timezone == "local") {
			return formatted
		}
		return `${formatted} ${timezone}`
	} catch (e) {
		return date.toLocaleString()
	}
}

function getRoProFriendLastOnlineCacheEntry(userId) {
	var entry = roproFriendLastOnlineCache[userId]
	if (entry == null || typeof entry != "object") {
		return undefined
	}
	if (!Number.isFinite(entry.fetchedAt)) {
		delete roproFriendLastOnlineCache[userId]
		return undefined
	}
	var ttlMs = Number.isFinite(entry.ttlMs) ? entry.ttlMs : ROPRO_FRIEND_LAST_ONLINE_PUBLIC_CACHE_MS
	if (Date.now() >= entry.fetchedAt + ttlMs) {
		delete roproFriendLastOnlineCache[userId]
		return undefined
	}
	return entry.status
}

function setRoProFriendLastOnlineCacheEntry(userId, status, ttlMs) {
	roproFriendLastOnlineCache[userId] = {
		status: status,
		fetchedAt: Date.now(),
		ttlMs: Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : ROPRO_FRIEND_LAST_ONLINE_PUBLIC_CACHE_MS
	}
}

function removeRoProFriendLastOnlineLabel(card) {
	var caption = card.querySelector('.avatar-card-caption')
	if (caption == null) {
		return
	}
	caption.removeAttribute('data-ropro-last-online')
	caption.removeAttribute('title')
}

function getRoProFriendStatusLabel(card) {
	var labels = card.querySelectorAll('.avatar-card-caption .avatar-card-label:not(.ropro-friends-last-online-label)')
	if (labels.length == 0) {
		return null
	}
	return labels[labels.length - 1]
}

function roproConnectionsCardIsOffline(card) {
	var presenceContainer = card.querySelector('.avatar-status')
	if (presenceContainer != null) {
		var offlineIcon = presenceContainer.querySelector('.icon-offline, [title="Offline"]')
		if (offlineIcon != null) {
			return true
		}
		var activePresenceIcon = presenceContainer.querySelector('[data-testid="presence-icon"], .icon-online, .icon-game, .icon-studio, .icon-mobile')
		if (activePresenceIcon != null) {
			return false
		}
		var genericIcon = presenceContainer.querySelector('[class*="icon-"]')
		if (genericIcon != null) {
			var iconTitle = stripTags(
				(genericIcon.getAttribute("title") || presenceContainer.getAttribute("title") || "")
			).trim().toLowerCase()
			if (iconTitle.indexOf("offline") >= 0) {
				return true
			}
			if (iconTitle.length > 0) {
				return false
			}
		}
	}
	var statusLabel = getRoProFriendStatusLabel(card)
	if (statusLabel == null) {
		return true
	}
	var statusText = stripTags(statusLabel.textContent || "").trim().toLowerCase()
	if (statusText.length == 0) {
		return true
	}
	if (statusText.indexOf("offline") >= 0) {
		return true
	}
	if (statusText.indexOf("online") >= 0 || statusText.indexOf("studio") >= 0 || statusText.indexOf("game") >= 0) {
		return false
	}
	return true
}

function roproIsUsersSearchPage() {
	return typeof window.location.pathname == "string" && window.location.pathname.indexOf("/search/users") >= 0
}

function roproShouldShowLastOnlineForCard(card) {
	if (roproIsUsersSearchPage()) {
		return true
	}
	return roproConnectionsCardIsOffline(card)
}

function upsertRoProFriendLastOnlineLabel(card, valueText, tooltipText) {
	var caption = card.querySelector('.avatar-card-caption')
	if (caption == null) {
		return
	}
	var sanitizedValueText = stripTags(valueText)
	if (caption.getAttribute('data-ropro-last-online') !== sanitizedValueText) {
		caption.setAttribute('data-ropro-last-online', sanitizedValueText)
	}
	if (typeof tooltipText == "string" && tooltipText.length > 0) {
		var sanitizedTooltip = stripTags(tooltipText)
		if (caption.getAttribute('title') !== sanitizedTooltip) {
			caption.setAttribute('title', sanitizedTooltip)
		}
	} else if (caption.hasAttribute('title')) {
		caption.removeAttribute('title')
	}
}

function buildRoProFriendLastOnlineDisplay(status) {
	if (status == null || typeof status != "object" || Array.isArray(status)) {
		return null
	}
	if (status.available !== true || status.isVisible !== true || typeof status.lastOnline != "string") {
		return null
	}
	var date = new Date(status.lastOnline)
	if (isNaN(date.getTime())) {
		return null
	}
	var relativeString = formatRoProFriendLastOnlineRelative(date)
	var absoluteString = formatRoProFriendLastOnlineAbsolute(date, "local")
	var valueText = `RoPro Last Online: ${relativeString}`
	return {
		valueText: valueText,
		tooltipText: absoluteString
	}
}

function applyRoProFriendLastOnlineToCard(card, status) {
	if (!roproShouldShowLastOnlineForCard(card)) {
		removeRoProFriendLastOnlineLabel(card)
		return
	}
	var display = buildRoProFriendLastOnlineDisplay(status)
	if (display == null) {
		removeRoProFriendLastOnlineLabel(card)
		return
	}
	upsertRoProFriendLastOnlineLabel(card, display.valueText, display.tooltipText)
}

function fetchRoProFriendLastOnlineBatch(userIds) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_users_last_online", {userIds: userIds},
			function(data) {
				resolve(data)
			}
		)
	})
}

function normalizeRoProFriendLastOnlineResults(response) {
	if (response == null || typeof response != "object" || Array.isArray(response)) {
		return {}
	}
	var results = response.results
	if (results == null || typeof results != "object" || Array.isArray(results)) {
		return {}
	}
	return results
}

async function refreshRoProFriendLastOnlineOnce() {
	var cardEntries = getRoProFriendLastOnlineCards()
	if (cardEntries.length == 0) {
		return
	}
	var userIdsToFetch = []
	var seenUserIds = {}
	var cardsByUserId = {}
	for (var i = 0; i < cardEntries.length; i++) {
		var card = cardEntries[i].card
		var userId = cardEntries[i].userId
		if (!roproShouldShowLastOnlineForCard(card)) {
			removeRoProFriendLastOnlineLabel(card)
			continue
		}
		if (!Array.isArray(cardsByUserId[userId])) {
			cardsByUserId[userId] = []
		}
		cardsByUserId[userId].push(card)
		var cachedStatus = getRoProFriendLastOnlineCacheEntry(userId)
		if (cachedStatus !== undefined) {
			applyRoProFriendLastOnlineToCard(card, cachedStatus)
			continue
		}
		if (roproFriendLastOnlinePending[userId] === true || seenUserIds[userId] === true) {
			continue
		}
		seenUserIds[userId] = true
		userIdsToFetch.push(userId)
	}
	if (userIdsToFetch.length == 0) {
		return
	}

	for (var j = 0; j < userIdsToFetch.length; j += 50) {
		var userIdChunk = userIdsToFetch.slice(j, j + 50)
		for (var chunkIndex = 0; chunkIndex < userIdChunk.length; chunkIndex++) {
			roproFriendLastOnlinePending[userIdChunk[chunkIndex]] = true
		}
		var response = await fetchRoProFriendLastOnlineBatch(userIdChunk)
		var normalizedResults = normalizeRoProFriendLastOnlineResults(response)
		for (var resultIndex = 0; resultIndex < userIdChunk.length; resultIndex++) {
			var chunkUserId = userIdChunk[resultIndex]
			var chunkUserKey = String(chunkUserId)
			var chunkStatus = null
			if (Object.prototype.hasOwnProperty.call(normalizedResults, chunkUserKey)) {
				var candidateStatus = normalizedResults[chunkUserKey]
				if (candidateStatus != null && typeof candidateStatus == "object" && !Array.isArray(candidateStatus)) {
					chunkStatus = candidateStatus
				}
			}
			if (chunkStatus != null) {
				var cacheTtl = chunkStatus.available === true
					? ROPRO_FRIEND_LAST_ONLINE_PUBLIC_CACHE_MS
					: ROPRO_FRIEND_LAST_ONLINE_UNAVAILABLE_CACHE_MS
				setRoProFriendLastOnlineCacheEntry(chunkUserId, chunkStatus, cacheTtl)
			} else {
				setRoProFriendLastOnlineCacheEntry(chunkUserId, null, ROPRO_FRIEND_LAST_ONLINE_ERROR_CACHE_MS)
			}
			var cardsForUserId = cardsByUserId[chunkUserId]
			if (Array.isArray(cardsForUserId)) {
				var resolvedStatus = getRoProFriendLastOnlineCacheEntry(chunkUserId)
				if (resolvedStatus !== undefined) {
					for (var cardIndex = 0; cardIndex < cardsForUserId.length; cardIndex++) {
						applyRoProFriendLastOnlineToCard(cardsForUserId[cardIndex], resolvedStatus)
					}
				}
			}
			delete roproFriendLastOnlinePending[chunkUserId]
		}
	}
}

async function refreshRoProFriendLastOnline() {
	if (roproFriendLastOnlineRefreshRunning) {
		roproFriendLastOnlineRefreshQueued = true
		return
	}
	roproFriendLastOnlineRefreshRunning = true
	do {
		roproFriendLastOnlineRefreshQueued = false
		try {
			await refreshRoProFriendLastOnlineOnce()
		} catch (e) { catchAndLog("ERR-PG-5144", "refresh_friend_last_online")(e); }
	} while (roproFriendLastOnlineRefreshQueued)
	roproFriendLastOnlineRefreshRunning = false
}

function applyCachedRoProFriendLastOnlineToVisibleCards() {
	var cardEntries = getRoProFriendLastOnlineCards()
	for (var i = 0; i < cardEntries.length; i++) {
		var card = cardEntries[i].card
		var userId = cardEntries[i].userId
		var cachedStatus = getRoProFriendLastOnlineCacheEntry(userId)
		if (cachedStatus !== undefined) {
			applyRoProFriendLastOnlineToCard(card, cachedStatus)
		}
	}
}

function scheduleRoProFriendLastOnlineRefresh(delayMs) {
	if (roproFriendLastOnlineScanTimeout != null) {
		clearTimeout(roproFriendLastOnlineScanTimeout)
	}
	roproFriendLastOnlineScanTimeout = setTimeout(function() {
		roproFriendLastOnlineScanTimeout = null
		refreshRoProFriendLastOnline().then(applyCachedRoProFriendLastOnlineToVisibleCards)
	}, Number.isFinite(delayMs) ? Math.max(0, delayMs) : 0)
}

function initRoProFriendLastOnline() {
	if (roproFriendLastOnlineInitialized) {
		return
	}
	roproFriendLastOnlineInitialized = true
	if (document.body != null && roproFriendLastOnlineObserver == null) {
		roproFriendLastOnlineObserver = new MutationObserver(function() {
			applyCachedRoProFriendLastOnlineToVisibleCards()
			scheduleRoProFriendLastOnlineRefresh(100)
		})
		roproFriendLastOnlineObserver.observe(document.body, {subtree: true, childList: true})
	}
	window.addEventListener('hashchange', function() {
		applyCachedRoProFriendLastOnlineToVisibleCards()
		scheduleRoProFriendLastOnlineRefresh(50)
	}, {passive: true})
	if (roproFriendLastOnlineInterval == null) {
		roproFriendLastOnlineInterval = setInterval(function() {
			scheduleRoProFriendLastOnlineRefresh(0)
		}, ROPRO_FRIEND_LAST_ONLINE_SCAN_INTERVAL_MS)
	}
	scheduleRoProFriendLastOnlineRefresh(50)
}

