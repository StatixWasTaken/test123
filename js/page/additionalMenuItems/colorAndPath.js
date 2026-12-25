function hexToRgb(hex) {
	var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
	return result ? {
		r: parseInt(result[1], 16),
		g: parseInt(result[2], 16),
		b: parseInt(result[3], 16)
	} : null;
}

function parseRgb(c) {
	if (typeof c != "string") {
		return null
	}
	var normalized = c.trim().toLowerCase()
	if (normalized.length == 0 || normalized == "transparent") {
		return null
	}
	var openParenIndex = normalized.indexOf("(")
	var closeParenIndex = normalized.lastIndexOf(")")
	if (!(normalized.startsWith("rgb(") || normalized.startsWith("rgba(")) || openParenIndex == -1 || closeParenIndex == -1) {
		return null
	}
	var content = normalized.substring(openParenIndex + 1, closeParenIndex).trim()
	var alpha = 1
	if (content.includes("/")) {
		var slashSplit = content.split("/")
		content = slashSplit[0].trim()
		alpha = parseFloat(slashSplit[1])
	}
	var channels = content.includes(",") ? content.split(",") : content.split(/\s+/)
	if (channels.length < 3) {
		return null
	}
	var r = parseInt(channels[0], 10)
	var g = parseInt(channels[1], 10)
	var b = parseInt(channels[2], 10)
	if (channels.length >= 4 && !content.includes("/")) {
		alpha = parseFloat(channels[3])
	}
	if (isNaN(alpha)) {
		alpha = 1
	}
	if (isNaN(r) || isNaN(g) || isNaN(b) || alpha <= 0) {
		return null
	}
	return {
		r: Math.max(0, Math.min(255, r)),
		g: Math.max(0, Math.min(255, g)),
		b: Math.max(0, Math.min(255, b)),
		a: alpha
	}
}

function parseCssColor(color) {
	if (typeof color != "string") {
		return null
	}
	var normalized = color.trim().toLowerCase()
	if (normalized.length == 0 || normalized == "transparent") {
		return null
	}
	if (normalized.startsWith("#")) {
		var rgb = hexToRgb(normalized)
		if (rgb != null) {
			rgb.a = 1
		}
		return rgb
	}
	return parseRgb(normalized)
}

function isThemesPage() {
	var path = window.location.pathname || ""
	if (/\/themes\/?$/i.test(path)) {
		return true
	}
	var pathParts = path.split("/").filter(function(part) {
		return part.length > 0
	})
	if (pathParts.length < 2) {
		return false
	}
	try {
		if (Intl.getCanonicalLocales(pathParts[0]).length > 0) {
			return /^themes\/?$/i.test(pathParts.slice(1).join("/"))
		}
	} catch (_) {
		return false
	}
	return false
}

function getCurrentPathWithoutLocalePrefix() {
	var path = window.location.pathname || ""
	var pathParts = path.split("/").filter(function(part) {
		return part.length > 0
	})
	if (pathParts.length < 2) {
		return path
	}
	try {
		if (Intl.getCanonicalLocales(pathParts[0]).length > 0) {
			return "/" + pathParts.slice(1).join("/")
		}
	} catch (_) {}
	return path
}

function isRoProUserProfilePage() {
	return /^(?:\/[a-z]{2,3}(?:-[a-z0-9]{2,8})*)?\/users\/\d+\/profile\/?$/i.test(window.location.pathname || "")
}

function isCommunitiesLayoutPage() {
	var normalizedPath = getCurrentPathWithoutLocalePrefix().toLowerCase()
	if (/^\/(?:my\/)?(?:communities|groups)\/create(?:\/|$)/.test(normalizedPath)) {
		return false
	}
	return /^\/(?:my\/)?communities(?:\/|$)/.test(normalizedPath)
		|| /^\/(?:my\/)?groups(?:\/|$)/.test(normalizedPath)
}

function shouldUseCommunitiesThemeSideGutters() {
	if (!isCommunitiesLayoutPage()) {
		return false
	}
	if (typeof window.matchMedia == "function") {
		return window.matchMedia("(min-width: 992px)").matches
	}
	return typeof window.innerWidth != "number" || window.innerWidth >= 992
}

function setThemeContainerFramePadding(container, framePadding) {
	container.style.paddingTop = framePadding
	container.style.paddingRight = framePadding
	container.style.paddingLeft = framePadding
	container.style.paddingBottom = ""
}

function applyCommunitiesThemeSpacing(container) {
	var useDesktopSpacing = shouldUseCommunitiesThemeSideGutters()
	container.style.paddingTop = ""
	container.style.paddingBottom = useDesktopSpacing ? "112px" : ""
	container.style.paddingLeft = useDesktopSpacing ? "20px" : ""
	container.style.paddingRight = useDesktopSpacing ? "20px" : ""
}

