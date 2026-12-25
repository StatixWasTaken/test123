function formatRoProLastOnlineRelative(date) {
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

function formatRoProLastOnlineAbsolute(date, timezone) {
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

var roproLastOnlineHeaderRenderState = null
var roproProfileHeaderPlacementObserver = null
var roproProfileHeaderPlacementTimer = null
var roproProfileHeaderPlacementCorrections = 0
var roproProfileHeaderPlacementBudgetUserID = null
var ROPRO_PROFILE_HEADER_PLACEMENT_CORRECTION_LIMIT = 20

function clearRoProLastOnlineHeaderLine() {
	roproLastOnlineHeaderRenderState = null
	var existing = document.getElementById("roproLastOnlineHeaderLine")
	if (existing != null) {
		existing.remove()
	}
}

function isRoProProfileHeaderOwnedNode(node) {
	return node != null && (node.id == "reputationDiv" || node.id == "roproLastOnlineHeaderLine" || node.id == "roproMutualCountNode")
}

function hasRoProProfileHeaderPlacementBudget() {
	if (roproProfileHeaderPlacementCorrections >= ROPRO_PROFILE_HEADER_PLACEMENT_CORRECTION_LIMIT) {
		if (roproProfileHeaderPlacementObserver != null) {
			roproProfileHeaderPlacementObserver.disconnect()
			roproProfileHeaderPlacementObserver = null
		}
		console.warn("RoPro profile header placement correction limit reached; leaving current DOM order")
		return false
	}
	return true
}

function applyRoProProfileHeaderPlacement() {
	if (!location.href.includes("/profile")) {
		clearRoProLastOnlineHeaderLine()
		return
	}
	var caption = findRoProLastOnlineHeaderParent()
	if (caption == null) {
		return
	}
	var pageUserID = parseInt(getIdFromURL(location.href))
	if (Number.isFinite(pageUserID) && pageUserID > 0 && pageUserID !== roproProfileHeaderPlacementBudgetUserID) {
		roproProfileHeaderPlacementBudgetUserID = pageUserID
		roproProfileHeaderPlacementCorrections = 0
	}
	if (caption.getElementsByClassName("profile-header-details").length == 0) {
		var ownedNodes = []
		var sawOwnedNode = false
		var nativeAfterOwned = false
		for (var childIndex = 0; childIndex < caption.children.length; childIndex++) {
			var child = caption.children[childIndex]
			if (isRoProProfileHeaderOwnedNode(child)) {
				sawOwnedNode = true
				ownedNodes.push(child)
			} else if (sawOwnedNode) {
				nativeAfterOwned = true
			}
		}
		if (nativeAfterOwned && hasRoProProfileHeaderPlacementBudget()) {
			for (var ownedIndex = 0; ownedIndex < ownedNodes.length; ownedIndex++) {
				caption.appendChild(ownedNodes[ownedIndex])
			}
			roproProfileHeaderPlacementCorrections++
		}
	}
	var state = roproLastOnlineHeaderRenderState
	if (state == null) {
		return
	}
	var currentUserID = parseInt(getIdFromURL(location.href))
	if (!Number.isFinite(currentUserID) || currentUserID <= 0 || currentUserID !== parseInt(state.userID)) {
		clearRoProLastOnlineHeaderLine()
		return
	}
	if (!state.hidden && getRoProProfilePresenceState() == "active") {
		var visibleLine = document.getElementById("roproLastOnlineHeaderLine")
		if (visibleLine != null) {
			visibleLine.remove()
		}
		return
	}
	var line = document.getElementById("roproLastOnlineHeaderLine")
	if (line != null && line.parentElement === caption && caption.lastElementChild === line) {
		return
	}
	if (!hasRoProProfileHeaderPlacementBudget()) {
		return
	}
	if (line == null) {
		if (upsertRoProLastOnlineHeaderLine(state.valueText, state.tooltipText, state.hidden, state.userID)) {
			roproProfileHeaderPlacementCorrections++
		}
	} else {
		moveRoProLastOnlineHeaderLineToBottom(caption)
		roproProfileHeaderPlacementCorrections++
	}
}

function ensureRoProProfileHeaderPlacementObserver() {
	if (roproProfileHeaderPlacementObserver != null || document.body == null) {
		return
	}
	roproProfileHeaderPlacementObserver = new MutationObserver(function() {
		if (roproProfileHeaderPlacementTimer != null) {
			return
		}
		roproProfileHeaderPlacementTimer = setTimeout(function() {
			roproProfileHeaderPlacementTimer = null
			applyRoProProfileHeaderPlacement()
		}, 250)
	})
	roproProfileHeaderPlacementObserver.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ["class", "title"]})
}

function getRoProProfilePresenceState() {
	var header = document.getElementById("user-profile-header-bg")
	var statusNodes = null
	if (header != null) {
		statusNodes = header.querySelectorAll(".avatar-status")
	}
	if (statusNodes == null || statusNodes.length == 0) {
		statusNodes = document.querySelectorAll(".profile-header .avatar-status, .profile-container .avatar-status")
	}
	if (statusNodes.length == 0) {
		return "loading"
	}
	var hasOnlineSignal = false
	var hasOfflineSignal = false
	for (var i = 0; i < statusNodes.length; i++) {
		var statusNode = statusNodes[i]
		if (statusNode == null) {
			continue
		}
		if (statusNode.querySelector('[data-testid="presence-icon"], .icon-online, .icon-game, .icon-studio, .icon-mobile') != null) {
			hasOnlineSignal = true
			break
		}
		if (statusNode.querySelector('.icon-offline, .offline, [title="Offline"]') != null) {
			hasOfflineSignal = true
		}
	}
	if (hasOnlineSignal) {
		return "active"
	}
	if (hasOfflineSignal) {
		return "offline"
	}
	return "unknown"
}

function shouldRenderRoProLastOnlineByPresence(attempt) {
	var presenceState = getRoProProfilePresenceState()
	if (presenceState == "active") {
		return false
	}
	if (presenceState == "offline") {
		return true
	}
	if (presenceState == "loading") {
		return attempt >= 3
	}
	return attempt >= 3
}

function findRoProLastOnlineHeaderParent() {
	var primaryUsername = document.getElementsByClassName('stylistic-alts-username')
	if (primaryUsername.length > 0 && primaryUsername[0].parentElement != null) {
		return primaryUsername[0].parentElement
	}
	var profileHeaderName = document.getElementById("profile-header-title-container-name")
	if (profileHeaderName != null && profileHeaderName.parentElement != null && profileHeaderName.parentElement.parentElement != null) {
		return profileHeaderName.parentElement.parentElement
	}
	var legacyCaption = document.getElementsByClassName('profile-header-names')
	if (legacyCaption.length > 0) {
		return legacyCaption[0]
	}
	return null
}

function moveRoProLastOnlineHeaderLineToBottom(parent) {
	var line = document.getElementById("roproLastOnlineHeaderLine")
	if (line == null) {
		return
	}
	var resolvedParent = parent != null ? parent : findRoProLastOnlineHeaderParent()
	if (resolvedParent == null) {
		return
	}
	if (line.parentElement !== resolvedParent || resolvedParent.lastElementChild !== line) {
		resolvedParent.appendChild(line)
	}
}

function upsertRoProLastOnlineHeaderLine(valueText, tooltipText, hidden, userID) {
	var parent = findRoProLastOnlineHeaderParent()
	if (parent == null) {
		return false
	}
	var line = document.getElementById("roproLastOnlineHeaderLine")
	if (line == null) {
		line = document.createElement("div")
		line.id = "roproLastOnlineHeaderLine"
		line.className = "ropro-last-online-header-line"

		var label = document.createElement("span")
		label.className = "ropro-last-online-header-label"
		label.textContent = "RoPro Last Online:"
		line.appendChild(label)

		var value = document.createElement("span")
		value.id = "roproLastOnlineHeaderValue"
		value.className = "ropro-last-online-header-value"
		line.appendChild(value)

		parent.appendChild(line)
	}
	var valueNode = document.getElementById("roproLastOnlineHeaderValue")
	if (valueNode == null) {
		return false
	}
	valueNode.textContent = stripTags(valueText)
	if (typeof tooltipText == "string" && tooltipText.length > 0) {
		valueNode.title = stripTags(tooltipText)
	} else {
		valueNode.removeAttribute("title")
	}
	if (hidden) {
		line.classList.add("ropro-last-online-header-hidden")
	} else {
		line.classList.remove("ropro-last-online-header-hidden")
	}
	moveRoProLastOnlineHeaderLineToBottom(parent)
	roproLastOnlineHeaderRenderState = {
		valueText: valueText,
		tooltipText: tooltipText,
		hidden: hidden === true,
		userID: parseInt(userID)
	}
	ensureRoProProfileHeaderPlacementObserver()
	return true
}

function buildRoProLastOnlineHeaderRenderState(userID, status) {
	var shouldShowLastOnline =
		status != null &&
		typeof status == "object" &&
		status.available === true &&
		status.isVisible === true &&
		typeof status.lastOnline == "string"
	if (!shouldShowLastOnline) {
		return null
	}
	var date = new Date(status.lastOnline)
	if (isNaN(date.getTime())) {
		return null
	}
	var relativeString = formatRoProLastOnlineRelative(date)
	var absoluteString = formatRoProLastOnlineAbsolute(date, "local")
	return {
		valueText: `${relativeString} (${absoluteString})`,
		tooltipText: absoluteString,
		hidden: false,
		userID: parseInt(userID)
	}
}

async function renderRoProLastOnlineLine(userID, attempt = 0) {
	var myId = await getStorage("rpUserID")
	if (myId != null && parseInt(myId) === parseInt(userID)) {
		var privacyEnabled = await fetchSetting("lastOnlinePrivacy")
		if (privacyEnabled !== true) {
			clearRoProLastOnlineHeaderLine()
			return
		}
		var previewText = "Currently being shown to RoPro users"
		var previewTooltip = "Other RoPro users will see your last online time here when you're offline. Change in RoPro options."
		var inserted = upsertRoProLastOnlineHeaderLine(previewText, previewTooltip, true, userID)
		if (!inserted && attempt < 25) {
			setTimeout(function() {
				renderRoProLastOnlineLine(userID, attempt + 1)
			}, 250)
		}
		return
	}
	var statusPromise = fetchRoProProfileLastOnlineStatus(userID)
	if (!shouldRenderRoProLastOnlineByPresence(attempt)) {
		clearRoProLastOnlineHeaderLine()
		if (attempt < 25) {
			setTimeout(function() {
				renderRoProLastOnlineLine(userID, attempt + 1)
			}, 250)
			return
		}
		var lateState = buildRoProLastOnlineHeaderRenderState(userID, await statusPromise)
		if (lateState != null && parseInt(getIdFromURL(location.href)) === parseInt(userID)) {
			roproLastOnlineHeaderRenderState = lateState
			ensureRoProProfileHeaderPlacementObserver()
		}
		return
	}
	var status = await statusPromise
	if (parseInt(getIdFromURL(location.href)) !== parseInt(userID)) {
		return
	}
	var renderState = buildRoProLastOnlineHeaderRenderState(userID, status)
	if (renderState == null) {
		clearRoProLastOnlineHeaderLine()
		return
	}
	if (getRoProProfilePresenceState() == "active") {
		var existingLine = document.getElementById("roproLastOnlineHeaderLine")
		if (existingLine != null) {
			existingLine.remove()
		}
		roproLastOnlineHeaderRenderState = renderState
		ensureRoProProfileHeaderPlacementObserver()
		return
	}
	var inserted = upsertRoProLastOnlineHeaderLine(renderState.valueText, renderState.tooltipText, false, userID)
	if (!inserted && attempt < 25) {
		setTimeout(function() {
			renderRoProLastOnlineLine(userID, attempt + 1)
		}, 250)
	}
}

