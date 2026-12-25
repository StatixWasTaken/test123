
function sanitizeMutualText(value, fallback = "") {
	var normalized = stripTags(value)
	if (typeof normalized != "string") {
		return fallback
	}
	var trimmed = normalized.trim()
	if (trimmed.length == 0) {
		return fallback
	}
	return trimmed
}

function safeMutualLinkHref(value) {
	var candidate = sanitizeMutualText(value, "")
	if (candidate.length == 0) {
		return "#"
	}
	if (candidate.startsWith("/")) {
		return candidate
	}
	try {
		var parsed = new URL(candidate, window.location.origin)
		if (parsed.protocol != "http:" && parsed.protocol != "https:") {
			return "#"
		}
		var host = parsed.hostname.toLowerCase()
		if (host == "roblox.com" || host.endsWith(".roblox.com")) {
			return parsed.href
		}
	} catch (e) {}
	return "#"
}

function safeMutualImageSrc(value) {
	var candidate = sanitizeMutualText(value, "")
	if (candidate.length == 0) {
		return ""
	}
	if (candidate.startsWith("/")) {
		return candidate
	}
	try {
		var parsed = new URL(candidate, window.location.origin)
		if (parsed.protocol != "http:" && parsed.protocol != "https:") {
			return ""
		}
		var host = parsed.hostname.toLowerCase()
		if (
			host == "roblox.com" ||
			host.endsWith(".roblox.com") ||
			host.endsWith(".rbxcdn.com")
		) {
			return parsed.href
		}
	} catch (e) {}
	return ""
}

function getMutualUserId(mutual) {
	if (mutual != null && Number.isInteger(mutual.userId) && mutual.userId > 0) {
		return mutual.userId
	}
	var link = mutual != null ? sanitizeMutualText(mutual.link, "") : ""
	if (link.length == 0) {
		return null
	}
	var match = link.match(/\/users\/([0-9]{1,20})\/profile/i)
	if (match == null) {
		return null
	}
	var parsed = parseInt(match[1], 10)
	if (!Number.isFinite(parsed) || parsed <= 0) {
		return null
	}
	return parsed
}

function isMutualUserCard(mutual) {
	if (mutual == null || typeof mutual != "object") {
		return false
	}
	if (mutual.type == "user") {
		return true
	}
	return getMutualUserId(mutual) != null
}

function isMutualUserOnline(mutual, statusText) {
	if (mutual != null && mutual.isOnline === true) {
		return true
	}
	var normalizedStatus = sanitizeMutualText(statusText, "").toLowerCase()
	if (normalizedStatus.length == 0) {
		return false
	}
	return (
		normalizedStatus.indexOf("online") >= 0 ||
		normalizedStatus.indexOf("game") >= 0 ||
		normalizedStatus.indexOf("studio") >= 0
	)
}

function buildMutualPresenceIcon(statusText) {
	var normalizedStatus = sanitizeMutualText(statusText, "").toLowerCase()
	var iconClass = "online icon-online"
	var title = "Website"
	if (normalizedStatus.indexOf("studio") >= 0) {
		iconClass = "studio icon-studio"
		title = "Studio"
	} else if (normalizedStatus.indexOf("game") >= 0) {
		iconClass = "game icon-game"
		title = "In Game"
	}
	var icon = document.createElement("span")
	icon.setAttribute("data-testid", "presence-icon")
	icon.setAttribute("title", title)
	icon.setAttribute("class", iconClass)
	return icon
}
