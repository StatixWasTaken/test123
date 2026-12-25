
function getStorage(key) {
  return roproApiAdapter.getStorage(key);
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

function getRenderParameters() {
	params = {}
	params["avatarDefinition"] = {"assets": wearing, "bodyColors": bodyColors, "playerAvatarType": playerAvatarType, "scales": scales}
	params["thumbnailConfig"] = thumbnailConfig
	return params
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function createRobuxIconNode(iconClass) {
	var icon = document.createElement("img")
	icon.setAttribute("src", robuxIconUrl)
	icon.setAttribute("class", "ropro-robux-icon-inline " + iconClass)
	icon.setAttribute("alt", "Robux")
	return icon
}

function normalizeCatalogPriceStatus(priceStatus) {
	if (typeof priceStatus !== "string") {
		return ""
	}
	return priceStatus.toLowerCase().replace(/\s+/g, "")
}

function isSandboxCatalogItemOffsale(itemDetails) {
	if (itemDetails == null || typeof itemDetails !== "object") {
		return false
	}
	if (itemDetails.isOffSale === true) {
		return true
	}
	return normalizeCatalogPriceStatus(itemDetails.priceStatus) == "offsale"
}

function normalizeCatalogPriceDisplay(price) {
	if (price == null) {
		return {label: "", showRobux: false}
	}
	var normalizedText = stripTags(String(price)).trim()
	if (normalizedText.length === 0) {
		return {label: "", showRobux: false}
	}
	var lowered = normalizedText.toLowerCase()
	var normalizedStatus = normalizeCatalogPriceStatus(normalizedText)
	if (normalizedStatus === "offsale") {
		return {label: "Offsale", showRobux: false}
	}
	if (lowered === "free") {
		return {label: "Free", showRobux: false}
	}
	if (
		lowered === "no sellers" ||
		lowered === "no resellers" ||
		normalizedStatus === "nosellers" ||
		normalizedStatus === "noresellers"
	) {
		return {label: "No Sellers", showRobux: false}
	}
	var numericValue = parseInt(normalizedText.replace(/,/g, ""), 10)
	if (!Number.isFinite(numericValue) || isNaN(numericValue) || numericValue < 0) {
		return {label: normalizedText, showRobux: false}
	}
	return {label: addCommas(numericValue), showRobux: true}
}

function normalizeOutfitThumbnailUrl(value) {
	var fallback = thumbnailFallbackUrl
	if (typeof value !== "string" && typeof value !== "number") {
		return fallback
	}
	var thumbnail = stripTags(String(value)).trim()
	if (thumbnail.length === 0) {
		return fallback
	}
	var loweredThumbnail = thumbnail.toLowerCase()
	if (
		loweredThumbnail === "null" ||
		loweredThumbnail === "undefined" ||
		loweredThumbnail === "none" ||
		loweredThumbnail === "nan"
	) {
		return fallback
	}
	if (/^[1-9]\d*$/.test(thumbnail)) {
		return fallback
	}
	if (/^[a-z-]+-extension:\/\//i.test(thumbnail)) {
		return fallback
	}
	if (!/^(https?:)?\/\//i.test(thumbnail)) {
		return fallback
	}
	return normalizeAssetThumbnailUrl(thumbnail) || fallback
}
