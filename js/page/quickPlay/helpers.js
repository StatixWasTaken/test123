async function getGame(keyword) {
	var games = normalizeQuickPlayGameSearchResults(await fetchGameSearch(keyword))
	if (games.length > 0) {
		for (var i = 0; i < games.length; i++) {
			if (games[i] != null && games[i].contentGroupType == "Game") {
				return games[i]
			}
		}
	}
	return null
}

async function getItemSearch(keyword) {
	var item = normalizeQuickPlayItemSearchPayload(await fetchItemSearch(keyword))
	if (item != null) {
		return item
	}
	return null
}

function setLocalStorage(key, value) {
  return roproApiAdapter.setLocalStorage(key, value);
}

function stripTags(s) {
	return roproApiAdapter.stripTags(s);
}

function kFormatter(num) {
	var normalized = Number.isFinite(parseFloat(num)) ? parseFloat(num) : 0
	return Math.abs(normalized) > 999
		? Math.abs(normalized) > 999999
			? Math.sign(normalized) * (Math.abs(normalized) / 1000000).toFixed(1) + 'm'
			: Math.sign(normalized) * (Math.abs(normalized) / 1000).toFixed(1) + 'k'
		: Math.sign(normalized) * Math.abs(normalized)
}

var roproQuickPlayLanguagePathPattern = /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/games\/)/i

function normalizeQuickPlayPlaceLink(rawPlaceLink, hashSuffix) {
	var candidate = typeof rawPlaceLink == "string" ? rawPlaceLink.trim() : ""
	if (candidate.length == 0) {
		return null
	}
	if (/^\d+$/.test(candidate)) {
		candidate = "https://roblox.com/games/" + parseInt(candidate, 10)
	}
	try {
		var localeLink = new URL(candidate, window.location.href)
		var localeMatch = roproQuickPlayLanguagePathPattern.exec(localeLink.pathname)
		if (localeMatch != null) {
			localeLink.pathname = localeLink.pathname.slice(localeMatch[0].length)
			candidate = localeLink.href
		}
	} catch (e) {
		return null
	}
	if (typeof roproApiAdapter.getSafeRobloxGameUrl == "function") {
		var safePlaceUrl = roproApiAdapter.getSafeRobloxGameUrl(candidate)
		if (safePlaceUrl == null) {
			return null
		}
		candidate = safePlaceUrl
	}
	try {
		var parsedPlaceLink = new URL(candidate, window.location.origin)
		var hostname = parsedPlaceLink.hostname.toLowerCase()
		if (hostname !== "roblox.com" && hostname !== "www.roblox.com") {
			return null
		}
		if (parsedPlaceLink.pathname.indexOf("/games/") !== 0) {
			return null
		}
		if (!isQuickPlayImagePathAllowed(parsedPlaceLink.pathname)) {
			return null
		}
		parsedPlaceLink.hash = "#" + String(hashSuffix || "").replace(/^#/, "")
		return parsedPlaceLink.origin + parsedPlaceLink.pathname + parsedPlaceLink.search + parsedPlaceLink.hash
	} catch (e) {}
	return null
}

function normalizeQuickPlayPlaceLinkFromPlaceId(placeId, hashSuffix) {
	var normalizedPlaceId = parseInt(placeId)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return null
	}
	return normalizeQuickPlayPlaceLink("https://roblox.com/games/" + normalizedPlaceId, hashSuffix)
}

function isQuickPlayImagePathAllowed(pathname) {
	var normalizedPath = pathname == null ? "/" : String(pathname)
	if (normalizedPath.length === 0) {
		normalizedPath = "/"
	}
	return normalizedPath === "/" || normalizedPath.indexOf("/games/") === 0
}

function parseQuickPlayItemMetric(value, fallbackValue) {
	var fallback = Number.isFinite(parseFloat(fallbackValue)) ? parseFloat(fallbackValue) : 0
	if (typeof value === "number" && Number.isFinite(value)) {
		return value
	}
	if (typeof value !== "string") {
		return fallback
	}
	var normalizedValue = value.trim().toLowerCase().replace(/,/g, "")
	if (normalizedValue.length == 0) {
		return fallback
	}
	var multiplier = 1
	if (normalizedValue.endsWith("k")) {
		multiplier = 1000
		normalizedValue = normalizedValue.slice(0, -1)
	} else if (normalizedValue.endsWith("m")) {
		multiplier = 1000000
		normalizedValue = normalizedValue.slice(0, -1)
	} else if (normalizedValue.endsWith("b")) {
		multiplier = 1000000000
		normalizedValue = normalizedValue.slice(0, -1)
	}
	var parsedValue = parseFloat(normalizedValue)
	if (!Number.isFinite(parsedValue)) {
		return fallback
	}
	return parsedValue * multiplier
}

function getNormalizedRobloxPath(pathname) {
	var normalizedPath = typeof pathname == "string" ? pathname : (window.location.pathname || "")
	var pathSplit = normalizedPath.split("/")
	if (pathSplit.length < 3) {
		return normalizedPath
	}
	try {
		if (Intl.getCanonicalLocales(pathSplit[1]).length > 0) {
			return "/" + pathSplit.slice(2).join("/")
		}
	} catch (_) {}
	return normalizedPath
}

function isRoProMostPlayedHomePath(pathname) {
	return getNormalizedRobloxPath(pathname).startsWith("/home")
}

function isRoProMostPlayedChartsPath(pathname) {
	return getNormalizedRobloxPath(pathname).startsWith("/charts")
}

var roproChartsScriptsWanted = null

function roproReadChartsScriptsWanted(storedSettings) {
	if (storedSettings == null || typeof storedSettings != "object") {
		return true
	}
	return !(storedSettings.popularToday === false && storedSettings.genreFilters === false)
}

function roproLoadChartsScriptsWanted() {
	roproApiAdapter.getStorage("rpSettings").then(function (storedSettings) {
		if (roproChartsScriptsWanted === null) {
			roproChartsScriptsWanted = roproReadChartsScriptsWanted(storedSettings)
		}
	}, function () {
		console.warn("RoPro: the settings read for the Charts link failed. Charts keeps the full page load.")
	})
	try {
		chrome.storage.sync.onChanged.addListener(function (changes) {
			if (changes != null && changes.rpSettings != null) {
				roproChartsScriptsWanted = roproReadChartsScriptsWanted(changes.rpSettings.newValue)
			}
		})
	} catch (_) {
		console.warn("RoPro: the settings watch for the Charts link failed. Charts keeps the full page load.")
	}
}

function shouldForceRoProMostPlayedHardNavigation(pathname) {
	return isRoProMostPlayedHomePath(pathname) ||
		(isRoProMostPlayedChartsPath(pathname) && roproChartsScriptsWanted !== false)
}

function isModifierNavigationEvent(event) {
	return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

function forceRoProMostPlayedHardNavigation(targetUrl) {
	if (typeof targetUrl != "string" || targetUrl.length == 0) {
		return
	}
	if (window.__roproMostPlayedHardNavigationPending === targetUrl) {
		return
	}
	window.__roproMostPlayedHardNavigationPending = targetUrl
	window.location.assign(targetUrl)
}

function handleRoProMostPlayedNavigationClick(event) {
	if (event.defaultPrevented || isModifierNavigationEvent(event)) {
		return
	}
	if (this?.getAttribute?.("target") === "_blank") {
		return
	}
	var href = this?.getAttribute?.("href")
	if (typeof href != "string" || href.length == 0) {
		return
	}
	var destinationUrl = null
	try {
		destinationUrl = new URL(href, window.location.origin)
	} catch (_) {
		return
	}
	if (destinationUrl.origin != window.location.origin) {
		return
	}
	if (!shouldForceRoProMostPlayedHardNavigation(destinationUrl.pathname)) {
		return
	}
	if (destinationUrl.href == window.location.href) {
		return
	}
	event.preventDefault()
	event.stopImmediatePropagation()
	forceRoProMostPlayedHardNavigation(destinationUrl.href)
}

function bindRoProMostPlayedNavbarLinks() {
	$("a[href*=\"/home\"], a[href*=\"/charts\"]").not(".ropro-most-played-hard-nav").each(function() {
		this.classList.add("ropro-most-played-hard-nav")
		this.addEventListener("click", handleRoProMostPlayedNavigationClick, true)
	})
}

function ensureRoProMostPlayedScriptsAfterRouteChange() {
	var pathname = window.location.pathname || ""
	if (isRoProMostPlayedHomePath(pathname) && window.__roproHomeScriptLoaded !== true) {
		forceRoProMostPlayedHardNavigation(window.location.href)
	} else if (isRoProMostPlayedChartsPath(pathname) && roproChartsScriptsWanted !== false &&
		window.__roproShuffleScriptLoaded !== true) {
		forceRoProMostPlayedHardNavigation(window.location.href)
	}
}

