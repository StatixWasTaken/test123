function sanitizeThemeCdnThumbnailUrl(fileName) {
	var safeFileName = sanitizeThemeAssetPathSegment(fileName)
	if (safeFileName.length == 0) {
		return ""
	}
	var rawUrl = "https://cdn.ropro.io/assets/thumbnails/" + safeFileName
	try {
		var parsedUrl = new URL(rawUrl)
		if (parsedUrl.protocol !== "https:") {
			return ""
		}
		if (parsedUrl.hostname !== "cdn.ropro.io") {
			return ""
		}
		if (parsedUrl.pathname.indexOf("/assets/thumbnails/") !== 0) {
			return ""
		}
		return parsedUrl.href
	} catch(_) {
		return ""
	}
}

function sanitizeCssLengthValue(value, fallback) {
	var normalized = typeof value == "string" ? stripTags(value).trim().toLowerCase() : ""
	if (/^\d+(?:\.\d+)?%(\s+\d+(?:\.\d+)?%)?$/.test(normalized)) {
		return normalized
	}
	if (normalized === "cover" || normalized === "contain") {
		return normalized
	}
	return fallback == null ? "100%" : fallback
}

function sanitizeCssBackgroundRepeatValue(value, fallback) {
	var normalized = typeof value == "string" ? stripTags(value).trim().toLowerCase() : ""
	if (normalized == "repeat" || normalized == "no-repeat" || normalized == "repeat-x" || normalized == "repeat-y" || normalized == "space" || normalized == "round") {
		return normalized
	}
	return fallback == null ? "repeat" : fallback
}

function dismissRobloxThemes404Overlay() {
	var overlayNode = document.querySelector('.request-error-page-content')
	if (overlayNode == null) {
		return
	}
	if (!isRobloxThemes404Overlay(overlayNode)) {
		return
	}
	overlayNode.style.display = "none"
	overlayNode.style.visibility = "hidden"
	overlayNode.style.pointerEvents = "none"
	var errorPage = overlayNode.closest('.default-error-page')
	if (errorPage != null) {
		errorPage.style.display = "none"
		errorPage.style.visibility = "hidden"
		errorPage.style.pointerEvents = "none"
	}
}

function startThemes404Suppression() {
	if (!isThemesPath()) {
		return
	}
	installThemes404Prehide()
	dismissRobloxThemes404Overlay()
	if (themes404Observer != null) {
		return
	}
	themes404Observer = new MutationObserver(function() {
		dismissRobloxThemes404Overlay()
	})
	if (document.documentElement != null) {
		themes404Observer.observe(document.documentElement, {childList: true, subtree: true})
	}
}

function stopThemes404Suppression() {
	if (themes404Observer != null) {
		themes404Observer.disconnect()
		themes404Observer = null
	}
	removeThemes404Prehide()
}

function fetchThemesV2() {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_themes_v2", {},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchVideoThemesV2() {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_video_themes_v2", {},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchTheme(userID) {
	if (!isPositiveInteger(userID)) {
		return Promise.resolve(null)
	}
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_profile_theme", {userId: parseInt(userID)},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

async function fetchThemeVisualGate(gateKey) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.getVisualGatePromise === "function"
	) {
		try {
			var gate = await roproApiAdapter.getVisualGatePromise(gateKey)
			if (gate != null && typeof gate == "object") {
				return gate
			}
		} catch (_) { catchAndLog("ERR-PG-5146", "fetch_themes_visual_gate")(_); }
	}
	return {
		allowed: false,
		reason: "subscription_unknown",
		currentTier: "unknown",
		requiredTier: null,
		upgradeTier: "plus"
	}
}

function isThemeVisualGateAllowed(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateAllowed === "function"
	) {
		return roproApiAdapter.isVisualGateAllowed(gateInfo)
	}
	return gateInfo != null && typeof gateInfo == "object" && gateInfo.allowed === true
}

function isThemeVisualGateUpsellEligible(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateUpsellEligible === "function"
	) {
		return roproApiAdapter.isVisualGateUpsellEligible(gateInfo)
	}
	return (
		gateInfo != null &&
		typeof gateInfo == "object" &&
		gateInfo.allowed !== true &&
		String(gateInfo.reason == null ? "" : gateInfo.reason).trim().toLowerCase() === "tier"
	)
}

function updateGlobalTheme() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "UpdateGlobalTheme"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function isThemeColorAdjustmentSettingOff() {
	var gateInfo = themeVisualGates.themeColorAdjustments
	return gateInfo != null
		&& typeof gateInfo == "object"
		&& roproApiAdapter.normalizeVisualGateReason(gateInfo.reason) === "setting_off"
}

function saveTheme(userID, themeName, version = 1) {
	var safeThemeName = typeof themeName == "string" ? stripTags(themeName).trim() : ""
	var safeUserId = isPositiveInteger(userID) ? parseInt(userID) : null
	var safeVersion = parseInt(version)
	if (safeVersion != 1 && safeVersion != 2) {
		safeVersion = 1
	}
	if (safeUserId == null || safeThemeName.length == 0) {
		return Promise.resolve("ERROR: INVALID THEME")
	}
	var colorAdjusted = (colorAdjustments['h'] != 0 || colorAdjustments['s'] != 1 || colorAdjustments['l'] != 1)
		&& !isThemeColorAdjustmentSettingOff()
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_save_profile_theme", {
			userId: safeUserId,
			themeName: safeThemeName,
			version: safeVersion,
			h: colorAdjusted ? parseInt(colorAdjustments['h']) : null,
			s: colorAdjusted ? toSafeNumber(colorAdjustments['s'], null) : null,
			l: colorAdjusted ? toSafeNumber(colorAdjustments['l'], null) : null
		},
			function(data) {
				resolve(data)
			}
		)
	})
}

function getUserId() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetUserID"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

function checkVerification() {
  return roproApiAdapter.checkVerification();
}

function stripTags(s) {
	return roproApiAdapter.stripTags(s);
}

function getSafeThemesUpgradeUrl(rawUrl, fallbackUrl) {
	var safeUrl = null;
	if (typeof roproApiAdapter !== "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeUpgradeUrl === "function") {
		safeUrl = roproApiAdapter.getSafeUpgradeUrl(rawUrl || "");
		if (safeUrl == null && typeof fallbackUrl === "string") {
			safeUrl = roproApiAdapter.getSafeUpgradeUrl(fallbackUrl);
		}
	}
	return safeUrl;
}

function openTrustedUrl(rawUrl, fallbackUrl) {
	var safeUrl = getSafeThemesUpgradeUrl(rawUrl, fallbackUrl);
	if (safeUrl == null) {
		return;
	}
	if (typeof roproApiAdapter.openSafeUrl === "function") {
		roproApiAdapter.openSafeUrl(safeUrl, "_blank", "noopener,noreferrer");
	}
}

function showThemeVisualGateIssue(gateInfo, settingOffMessage) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.notifyVisualGateIssue === "function"
	) {
		roproApiAdapter.notifyVisualGateIssue(gateInfo, {
			contextLabel: "RoPro Themes",
			contextKey: "themes",
			settingOffMessage: settingOffMessage
		})
	}
}

function openThemesUpgradeModal(gateInfo, options) {
	if (!isThemeVisualGateUpsellEligible(gateInfo)) {
		showThemeVisualGateIssue(gateInfo)
		return
	}
	showThemesUpgradeModal(options)
}

function showThemesUpgradeModal(options) {
	var modalOptions = options != null && typeof options == "object" ? options : {}
	var defaultFeatureLabel = "Animated themes"
	var featureLabel = modalOptions.featureLabel != null ? stripTags(String(modalOptions.featureLabel)) : defaultFeatureLabel
	if (featureLabel.trim().length == 0) {
		featureLabel = defaultFeatureLabel
	}
	var subtitleText = modalOptions.subtitleText != null ? stripTags(String(modalOptions.subtitleText)) : ""
	var ctaHref = typeof modalOptions.ctaHref === "string" ? modalOptions.ctaHref : "";
	var safeCtaHref = getSafeThemesUpgradeUrl(ctaHref, "https://ropro.io#plus");
	if (safeCtaHref == null) {
		ctaHref = "https://ropro.io#plus"
	} else {
		ctaHref = safeCtaHref;
	}
	if (window.RoProUpgradeModal == null || typeof window.RoProUpgradeModal.open !== "function") {
		openTrustedUrl(ctaHref, "https://ropro.io#plus")
		return
	}
	var modalConfig = {
		tier: "plus",
		contextLabel: "RoPro Themes",
		featureLabel: featureLabel,
		benefits: [
			"Officially licensed animated profile themes",
			"4K and HD playback options with live preview",
			"Theme color adjustments for your RoPro profile theme",
			"Additional RoPro premium profile customization tools"
		],
		ctaLabel: "Upgrade",
		ctaHref: ctaHref,
		footerText: "Find a full list in RoPro settings."
	}
	if (subtitleText.trim().length > 0) {
		modalConfig.subtitleText = subtitleText
	}
	window.RoProUpgradeModal.open(modalConfig)
}

function bindThemesUpgradeModalCtas() {
	var modalLinkConfigs = [
		{
			id: "videoUpgradeLink",
			gateKey: "animatedProfileThemes",
			featureLabel: "Animated themes",
			subtitleText: "Animated themes are available on RoPro Plus and RoPro Rex.",
			ctaHref: "https://ropro.io/upgrade?ref=video"
		},
		{
			id: "upgrade-now-button",
			gateKey: "animatedProfileThemes",
			featureLabel: "Custom profile themes",
			subtitleText: "Custom profile themes are available on RoPro Plus and RoPro Rex.",
			ctaHref: "https://ropro.io/?upgrade"
		},
		{
			id: "hslUpgradeLink",
			gateKey: "themeColorAdjustments",
			featureLabel: "Theme color adjustments",
			subtitleText: "Theme color adjustments are available on RoPro Plus and RoPro Rex.",
			ctaHref: "https://ropro.io/upgrade?ref=hsl"
		}
	]
	for (var i = 0; i < modalLinkConfigs.length; i++) {
		var linkConfig = modalLinkConfigs[i]
		var link = document.getElementById(linkConfig.id)
		if (link == null || link.getAttribute("ropro-upgrade-bound") == "true") {
			continue
		}
		link.setAttribute("ropro-upgrade-bound", "true")
		link.addEventListener("click", (function(gateKey) {
			return function(event) {
				event.preventDefault()
				var feature = this.getAttribute("ropro-feature-label")
				var subtitle = this.getAttribute("ropro-subtitle-text")
				var href = this.getAttribute("ropro-upgrade-href")
				var gateInfo = Object.prototype.hasOwnProperty.call(themeVisualGates, gateKey)
					? themeVisualGates[gateKey]
					: null
				openThemesUpgradeModal(gateInfo, {
					featureLabel: feature,
					subtitleText: subtitle,
					ctaHref: href
				})
			}
		})(linkConfig.gateKey))
		link.setAttribute("ropro-feature-label", linkConfig.featureLabel)
		link.setAttribute("ropro-subtitle-text", linkConfig.subtitleText)
		link.setAttribute("ropro-upgrade-href", linkConfig.ctaHref)
	}
}
