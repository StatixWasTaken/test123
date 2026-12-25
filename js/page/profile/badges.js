function resolveRoProProfileBadgeHost() {
	var legacyHeader = document.getElementsByClassName('profile-header-title-container')
	if (legacyHeader.length > 0 && legacyHeader[0] != null) {
		return {
			header: legacyHeader[0],
			mode: "legacy"
		}
	}
	var profileHeaderName = document.getElementById("profile-header-title-container-name")
	if (profileHeaderName == null || profileHeaderName.parentElement == null) {
		return null
	}
	var titleRow = profileHeaderName.parentElement
	var iconContainer = null
	var premiumIcon = titleRow.querySelector('.icon-filled-premium')
	if (premiumIcon != null && premiumIcon.parentElement != null) {
		iconContainer = premiumIcon.parentElement
	}
	if (iconContainer == null) {
		var verifiedIcon = titleRow.querySelector('.icon-filled-verified-mono')
		if (verifiedIcon != null && verifiedIcon.parentElement != null) {
			iconContainer = verifiedIcon.parentElement
		}
	}
	if (iconContainer == null) {
		iconContainer = document.createElement("span")
		iconContainer.className = "items-center gap-xxsmall flex"
		titleRow.appendChild(iconContainer)
	}
	return {
		header: iconContainer,
		mode: "modern"
	}
}

function insertRoProProfileBadgeNode(header, mode, badgeNode) {
	if (header == null || badgeNode == null) {
		return
	}
	if (mode == "legacy") {
		if (document.getElementsByClassName("profile-themes-button").length == 0) {
			header.appendChild(badgeNode)
		} else {
			header.insertBefore(badgeNode, header.childNodes[header.childNodes.length - 1])
		}
		return
	}
	header.appendChild(badgeNode)
}

async function addRoProInfo(tier, user_since, subscribed_for) {
	var tierName = "Free Tier"
	var icon = chrome.runtime.getURL('/images/free_icon.png')
	var link = "https://ropro.io/"
	var subscriber = false
	if (tier == "free_tier") {
		tierName = "RoPro Free"
		icon = chrome.runtime.getURL('/images/free_icon.png')
		link = "https://ropro.io/"
	} else if (tier == "standard_tier" || tier == "plus") {
		tierName = "RoPro Plus"
		icon = chrome.runtime.getURL('/images/plus_icon.png')
		link = "https://ropro.io#plus"
		subscriber = true
	} else if (tier == "pro_tier" || tier == "rex" || tier == "ultra_tier" || tier == "ultra") {
		tierName = "RoPro Rex"
		icon = chrome.runtime.getURL('/images/rex_icon.png')
		link = "https://ropro.io#rex"
		subscriber = true
	}
	var badgeHost = resolveRoProProfileBadgeHost()
	if (badgeHost == null) {
		return
	}
	var div = document.createElement('div')
	div.setAttribute("class", "ropro-user-info ropro-profile-header-badge")
	if (badgeHost.mode == "legacy") {
		if (document.getElementsByClassName('icon-badge-medium').length == 0) {
			div.setAttribute("style", "margin-left:2px;margin-right:8px;margin-top:0px;")
		} else {
			div.setAttribute("style", "margin-right:6px;margin-left:6px;margin-left:8px;margin-top:1px;")
		}
	} else {
		div.setAttribute("style", "margin-left:4px;position:relative;display:inline-flex;align-items:center;")
	}
	var iconSizeStyle = badgeHost.mode == "legacy" ? "width:30px;" : "width:18px;height:18px;display:block;"
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = `<a target="_blank" href="${link}"><img class="ropro-profile-icon" src="${icon}" style="${iconSizeStyle}"></a>`;
	insertRoProProfileBadgeNode(badgeHost.header, badgeHost.mode, div)
	var infoCardTop = badgeHost.mode == "legacy" ? (subscriber ? "-19" : "-4") : "26"
	var infoCardLeft = badgeHost.mode == "legacy" ? "200" : "-62"
	if (badgeHost.mode == "legacy") {
		var profileNames = document.getElementsByClassName('profile-header-names')
		if (profileNames.length > 0 && profileNames[0].getElementsByClassName('ropro-profile-icon').length > 0) {
			infoCardLeft = String(profileNames[0].getElementsByClassName('ropro-profile-icon')[0].getBoundingClientRect().left - profileNames[0].getBoundingClientRect().left + 200)
		}
	}
	var tierUserText = `${tierName} User`
	var subscriberForText = `Subscriber for ${stripTags(subscribed_for)}`
	var userForText = `RoPro User for ${stripTags(user_since)}`

	var infoCard = document.createElement("div")
	infoCard.className = "ropro-info-card ropro-tier-info-card"
	infoCard.setAttribute("style", `pointer-events:none;filter:drop-shadow(2px 2px 2px #363636);display:none;z-index:1000;top:${infoCardTop}px;left:${infoCardLeft}px;position:absolute;min-width:260px;max-width:320px;white-space:normal;overflow-wrap:anywhere;`)
	var infoCardInner = document.createElement("div")
	infoCardInner.setAttribute("style", "position:relative;")
	var infoCardContent = document.createElement("div")
	infoCardContent.setAttribute("style", `background:${$('.dark-theme').length > 0 ? "rgba(0,0,0,0.75)" : "rgba(255,255,255,0.75)"};padding:10px 12px;border-radius:8px;line-height:1.35;`)

	var tierRow = document.createElement("div")
	tierRow.setAttribute("style", "text-align:center;margin-bottom:4px;")
	var tierLink = document.createElement("a")
	tierLink.setAttribute("style", "font-size:13px;font-weight:bold;display:inline-block;white-space:normal;overflow-wrap:anywhere;")
	tierLink.setAttribute("target", "_blank")
	tierLink.href = link
	tierLink.textContent = tierUserText
	tierRow.appendChild(tierLink)
	infoCardContent.appendChild(tierRow)

	if (subscriber) {
		var subscriberRow = document.createElement("div")
		subscriberRow.setAttribute("style", "text-align:center;margin-bottom:4px;")
		var subscriberLink = document.createElement("a")
		subscriberLink.setAttribute("style", "font-size:13px;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:normal;overflow-wrap:anywhere;")
		subscriberLink.href = link
		var subscriberIcon = document.createElement("img")
		subscriberIcon.className = "ropro-profile-icon"
		subscriberIcon.src = icon
		subscriberIcon.setAttribute("style", "width:12px;height:12px;display:block;")
		subscriberLink.appendChild(subscriberIcon)
		subscriberLink.appendChild(document.createTextNode(" " + subscriberForText))
		subscriberRow.appendChild(subscriberLink)
		infoCardContent.appendChild(subscriberRow)
	}

	var userSinceRow = document.createElement("div")
	userSinceRow.setAttribute("style", "text-align:center;")
	var userSinceLink = document.createElement("a")
	userSinceLink.setAttribute("style", "font-size:13px;display:inline-block;white-space:normal;overflow-wrap:anywhere;")
	userSinceLink.href = link
	userSinceLink.textContent = userForText
	userSinceRow.appendChild(userSinceLink)
	infoCardContent.appendChild(userSinceRow)

	infoCardInner.appendChild(infoCardContent)
	infoCard.appendChild(infoCardInner)
	div.appendChild(infoCard)

	$(".linkpath").css("fill", $('body').css("color"))
}

async function addProfileIcon(name, description, image, link) {
	var badgeHost = resolveRoProProfileBadgeHost()
	if (badgeHost == null) {
		return
	}
	var div = document.createElement('div')
	div.setAttribute("class", "ropro-user-info ropro-profile-header-badge")
	if (badgeHost.mode == "legacy") {
		if (document.getElementsByClassName('icon-badge-medium').length == 0) {
			div.setAttribute("style", "margin-right:6px;margin-top:0px;")
		} else {
			div.setAttribute("style", "margin-right:6px;margin-left:6px;margin-top:1px;")
		}
	} else {
		div.setAttribute("style", "margin-left:4px;position:relative;display:inline-flex;align-items:center;")
	}
	var profileIconSizeStyle = /donor/i.test(name) ? (badgeHost.mode == "legacy" ? "height:90px;" : "width:54px;height:54px;display:block;") : (badgeHost.mode == "legacy" ? "height:30px;" : "width:18px;height:18px;display:block;")
	var profileLink = document.createElement("a")
	profileLink.setAttribute("target", "_blank")
	profileLink.href = normalizeProfileIconLink(link)
	var profileImage = document.createElement("img")
	profileImage.className = "ropro-profile-icon"
	profileImage.setAttribute("style", profileIconSizeStyle)
	profileImage.src = normalizeProfileIconSrc(image) || chrome.runtime.getURL('/images/empty.png')
	profileLink.appendChild(profileImage)
	div.appendChild(profileLink)
	insertRoProProfileBadgeNode(badgeHost.header, badgeHost.mode, div)
	var infoCardTop = badgeHost.mode == "legacy" ? "40" : "26"
	var infoCardLeft = badgeHost.mode == "legacy" ? "50" : "-62"
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML += `<div class="ropro-info-card ropro-icon-info-card" style="display:none;pointer-events:none;filter:drop-shadow(2px 2px 2px #363636);z-index:1000;top:${infoCardTop}px;left:${infoCardLeft}px;position:absolute;background-color:#232527;color:white;padding:8px;border-radius:8px;min-width:280px;max-width:360px;white-space:normal;overflow-wrap:anywhere;"><div style="position:relative;max-width:344px;"><div style="text-align:center;margin-top:4px;margin-bottom:6px;"><a style="font-size:16px;font-weight:bold;display:inline-block;white-space:normal;overflow-wrap:anywhere;" target="_blank">${stripTags(name)}</a></div><div style="font-size:12px;text-align:left;margin:auto;background-color:#393B3D;padding:8px;border-radius:6px;white-space:normal;overflow-wrap:anywhere;">
	${stripTags(description)}
	</div></div></div>`
}

function stripTags(s) {
	return roproApiAdapter.stripTags(s);
}

function normalizeProfileIconLink(rawLink) {
	var candidate = typeof rawLink == "string" ? stripTags(rawLink) : ""
	if (typeof candidate != "string") {
		candidate = ""
	}
	candidate = candidate.trim()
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
		if (host == "roblox.com" || host == "www.roblox.com" || host.endsWith(".roblox.com") || host == "ropro.io" || host.endsWith(".ropro.io")) {
			return parsed.href
		}
	} catch (e) {}
	return "#"
}

function normalizeProfileIconSrc(rawImage) {
	var candidate = typeof rawImage == "string" ? stripTags(rawImage) : ""
	if (typeof candidate != "string") {
		candidate = ""
	}
	candidate = candidate.trim()
	if (candidate.length == 0) {
		return ""
	}
	if (candidate.startsWith("/")) {
		candidate = candidate.substring(1)
	}
	try {
		var baseUrl = new URL("https://ropro.io/profile_icons/")
		var parsed = new URL(candidate, baseUrl)
		if (parsed.hostname.toLowerCase() !== "ropro.io") {
			return ""
		}
		if (!parsed.pathname.startsWith("/profile_icons/")) {
			return ""
		}
		if (parsed.search.length > 0 || parsed.hash.length > 0) {
			return ""
		}
		return parsed.href
	} catch (e) {}
	return ""
}
