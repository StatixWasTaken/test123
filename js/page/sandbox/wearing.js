
async function loadWearing() {
	var loaderView = document.getElementById('loaderView')
	var sandboxView = document.getElementById('sandboxView')
	if (loaderView != null) {
		loaderView.setAttribute('style', 'position:absolute;display:block;')
	}
	syncSandboxCatalogMarks()
	updateCurrentlyWearing()
	var params = getRenderParameters()
	var assetsViewURL = await fetchAssetsView(JSON.stringify(params))
	if (assetsViewURL != "CANCELLED" && sandboxView != null) {
		var sandboxRenderUrl = resolveSandboxRenderUrl(assetsViewURL, background)
		if (sandboxRenderUrl != null) {
			sandboxView.src = sandboxRenderUrl
		}
	}
	setTimeout(function(){
		if (loaderView != null) {
			loaderView.setAttribute('style', 'position:absolute;display:none;')
		}
	}, 500)
}

function bindSandboxWearingHoverIntent(wearingCardNode) {
	if (wearingCardNode == null) {
		return
	}
	var hideTimer = null
	function clearHideTimer() {
		if (hideTimer != null) {
			clearTimeout(hideTimer)
			hideTimer = null
		}
	}
	function openFlyout() {
		clearHideTimer()
		wearingCardNode.classList.add('ropro-wearing-hover-open')
	}
	function scheduleClose() {
		clearHideTimer()
		hideTimer = setTimeout(function() {
			hideTimer = null
			if (wearingCardNode.isConnected) {
				wearingCardNode.classList.remove('ropro-wearing-hover-open')
			}
		}, sandboxWearingHoverHideDelayMs)
	}
	wearingCardNode.addEventListener("mouseenter", openFlyout)
	wearingCardNode.addEventListener("mouseleave", scheduleClose)
	wearingCardNode.addEventListener("focusin", openFlyout)
	wearingCardNode.addEventListener("focusout", function(event) {
		if (event != null && event.relatedTarget != null && wearingCardNode.contains(event.relatedTarget)) {
			return
		}
		scheduleClose()
	})
}

function updateCurrentlyWearing() {
	var wearingContainer = document.getElementById('wearingContainer')
	if (wearingContainer == null) {
		return
	}
	wearingContainer.innerHTML = ""
	var thumbnailIds = []
	for (i = 0; i < wearing.length; i++) {
		item = parseInt(wearing[i].id)
		if (!Number.isFinite(item) || item <= 0) {
			continue
		}
		thumbnailIds.push(item)
		div = document.createElement("div")
		var catalogItemUrl = `https://www.roblox.com/catalog/${item}/item`
		var rolimonsItemUrl = `https://www.rolimons.com/item/${item}`
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; the id, the name, the cost, and the URLs are set below as text and attributes
		div.innerHTML = `<div class="wearing-delete"><button type="button" class="ropro-outfit-delete-button ropro-wearing-delete-button" aria-label="Unequip item">X</button></div>
			<div class="wearing-name input-group input-field"><div class="wearing-item-link-row"><a class="wearing-item-link" target="_blank" rel="noopener noreferrer"></a>
			<a class="wearing-catalog-link" target="_blank" rel="noopener noreferrer" aria-label="Open Rolimons item page" title="Open in Rolimons"><svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="1em" height="1em" style="vertical-align:-0.125em;transform:rotate(360deg);" preserveAspectRatio="xMidYMid meet" viewBox="0 0 24 24"><path class="linkpath" d="M10.586 13.414a1 1 0 0 1-1.414 1.414 5 5 0 0 1 0-7.07l3.535-3.536a5 5 0 0 1 7.071 7.071l-1.485 1.486a7.017 7.017 0 0 0-.405-2.424l.476-.476a3 3 0 1 0-4.243-4.243l-3.535 3.536a3 3 0 0 0 0 4.242zm2.828-4.242a1 1 0 0 1 1.414 0 5 5 0 0 1 0 7.07l-3.535 3.536a5 5 0 0 1-7.071-7.07l1.485-1.486c-.008.82.127 1.641.405 2.423l-.476.476a3 3 0 1 0 4.243 4.243l3.535-3.536a3 3 0 0 0 0-4.242 1 1 0 0 1 0-1.414z" fill="currentColor"></path></svg></a></div>
			<div class="wearing-item-cost">
			<span style="font-size:12px;" class="rbx-text-navbar-right text-header wearing-robux"></span></div>
			</div>
			<div style="display:inline-block;width:50px;height:50px;" class="thumbnail-2d-container wearing-card">
			<a><img class="item-card-thumb-container" style="width:100%;height:100%;">
			</a></div>`
		var itemLink = div.getElementsByClassName('wearing-item-link')[0]
		itemLink.classList.add('wearing-' + item)
		itemLink.setAttribute('href', catalogItemUrl)
		itemLink.textContent = stripTags(wearingInfoDict[item]) || ""
		div.getElementsByClassName('wearing-catalog-link')[0].setAttribute('href', rolimonsItemUrl)
		var itemCostNode = div.getElementsByClassName('wearing-robux')[0]
		itemCostNode.classList.add('wearing-robux-' + item)
		itemCostNode.textContent = wearingCostDict[item] == null ? "Offsale" : addCommas(parseInt(wearingCostDict[item]))
		itemCostNode.parentNode.insertBefore(createRobuxIconNode("ropro-robux-icon-wearing"), itemCostNode)
		var itemImageNode = div.querySelector('.wearing-card img')
		itemImageNode.setAttribute('itemid', String(item))
		itemImageNode.classList.add('ropro-image-' + item)
		itemImageNode.setAttribute('src', chrome.runtime.getURL('/images/empty.png'))
		div.setAttribute("class", "wearing-div")
		wearingContainer.appendChild(div)
		bindSandboxWearingHoverIntent(div)
		itemImage = div.querySelector('img[itemid]')
		function listen(itemImage) {
			if (itemImage == null) {
				return
			}
			itemImage.addEventListener("click", function(){
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'sandbox',
					element: 'wearing_item_unequip',
					tag: 'IMG',
					page: location.pathname
				});
				itemID = itemImage.getAttribute("itemid")
				removeItem(parseInt(itemID))
			})
		}
		function listenDelete(deleteButton, itemID) {
			if (deleteButton == null) {
				return
			}
			deleteButton.addEventListener("click", function(event){
				if (event != null) {
					event.preventDefault()
					event.stopPropagation()
				}
				removeItem(parseInt(itemID))
			})
		}
		listen(itemImage)
		listenDelete(div.getElementsByClassName('ropro-wearing-delete-button')[0], item)
	}
	setAssetThumbnailBulk(thumbnailIds)
}

var userID;

var SANDBOX_RENDER_BASE_URL = "https://ropro.io";
var SANDBOX_RENDER_PATH_PREFIX = "/render/";

function normalizeSandboxBackground(backgroundValue) {
	var normalized = typeof backgroundValue === "string" ? stripTags(backgroundValue).trim() : ""
	if (normalized.length === 0) {
		return "default"
	}
	return normalized
}

function normalizeSandboxRenderPayload(rawRenderUrl) {
	var normalized = typeof rawRenderUrl === "string" ? stripTags(rawRenderUrl).trim() : ""
	if (normalized.length === 0) {
		return ""
	}
	if (normalized.charAt(0) === "?") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "&") {
		normalized = normalized.slice(1)
	}
	try {
		if (/^https?:\/\//i.test(normalized) || normalized.indexOf(".com/") !== -1) {
			var parsedRenderUrl = new URL(normalized)
			var isRbxcdnHost = parsedRenderUrl.hostname.toLowerCase().indexOf("rbxcdn.com") !== -1
			normalized = isRbxcdnHost
				? parsedRenderUrl.pathname || ""
				: parsedRenderUrl.search || ""
		}
	} catch (e) {}
	var renderPathIndex = normalized.indexOf("/render/")
	if (renderPathIndex !== -1) {
		normalized = normalized.slice(renderPathIndex + "/render/".length)
	}
	if (normalized.indexOf(".com/") !== -1) {
		normalized = normalized.split(".com/")[1] || ""
	}
	if (normalized.charAt(0) === "/") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "?") {
		normalized = normalized.slice(1)
	}
	if (normalized.charAt(0) === "&") {
		normalized = normalized.slice(1)
	}
	return normalized
}

function buildSandboxRenderUrl(rawRenderUrl, backgroundValue) {
	var safeBackground = normalizeSandboxBackground(backgroundValue)
	try {
		if (typeof roproApiAdapter == null || typeof roproApiAdapter.getSafeUpgradeUrl !== "function") {
			return null
		}
		var renderSrc = SANDBOX_RENDER_BASE_URL + SANDBOX_RENDER_PATH_PREFIX
		var normalizedQuery = normalizeSandboxRenderPayload(rawRenderUrl)
		if (normalizedQuery.length > 0) {
			renderSrc += "?" + normalizedQuery
		}
		renderSrc += (normalizedQuery.length > 0 ? "&" : "?") + "background=" + safeBackground
		return roproApiAdapter.getSafeUpgradeUrl(renderSrc)
	} catch (e) {
		return null
	}
}

function resolveSandboxRenderUrl(rawRenderUrl, backgroundValue) {
	var sandboxRenderUrl = buildSandboxRenderUrl(rawRenderUrl, backgroundValue)
	if (sandboxRenderUrl == null) {
		return null
	}
	return sandboxRenderUrl
}

function getIds(wearing) {
	ids = []
	for (var i = 0; i < wearing.length; i++) {
		ids.push(parseInt(wearing[i].id))
	}
	return ids
}

function isSandboxBundleWorn(bundleId, wornIds) {
	var partIds = sandboxBundlePartIds[bundleId]
	return Array.isArray(partIds) && partIds.some(function(partId) {
		return wornIds.includes(parseInt(partId))
	})
}

function isSandboxItemWorn(itemId, itemType, wornIds) {
	var normalizedId = parseInt(itemId)
	if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
		return false
	}
	return itemType === "Bundle" ? isSandboxBundleWorn(normalizedId, wornIds) : wornIds.includes(normalizedId)
}

function showSandboxCheckmarkDoneImage(checkmarkImage) {
	setTimeout(function() {
		if (checkmarkImage.classList.contains('active')) {
			checkmarkImage.src = chrome.runtime.getURL('/images/checkmark_done.gif')
		}
	}, 400)
}

function syncSandboxCatalogMarks() {
	var wornIds = getIds(wearing)
	for (var bundleId in sandboxBundlePartIds) {
		if (!isSandboxBundleWorn(bundleId, wornIds)) {
			delete sandboxBundlePartIds[bundleId]
		}
	}
	var catalogCards = document.querySelectorAll('thumbnail-2d.item-card-thumb')
	for (var i = 0; i < catalogCards.length; i++) {
		var isWorn = isSandboxItemWorn(catalogCards[i].getAttribute('id'), catalogCards[i].getAttribute('type'), wornIds)
		catalogCards[i].classList.toggle('active', isWorn)
		var checkmarkImage = catalogCards[i].querySelector('.checkmark-image')
		if (checkmarkImage == null || checkmarkImage.classList.contains('active') === isWorn) {
			continue
		}
		checkmarkImage.classList.toggle('active', isWorn)
		checkmarkImage.src = chrome.runtime.getURL(isWorn ? '/images/checkmark.png' : '/images/checkmark_end.png')
		if (isWorn) {
			showSandboxCheckmarkDoneImage(checkmarkImage)
		}
	}
}

function normalizeBodyColor3Hex(value) {
	if (typeof value !== "string") {
		return undefined
	}
	var hexMatch = value.trim().match(/^#?([0-9a-fA-F]{6})$/)
	if (hexMatch == null) {
		return undefined
	}
	return "#" + hexMatch[1].toUpperCase()
}

async function loadCurrentlyWearing() {
	userID = await getStorage("rpUserID")
	var sandboxRenderUrl = buildSandboxRenderUrl("https://ropro.io/render/", background)
	if (sandboxRenderUrl != null) {
		document.getElementById('sandboxView').src = sandboxRenderUrl
	}
	currentlyWearing = await fetchCurrentlyWearing(userID)
	if (currentlyWearing == null || typeof currentlyWearing !== "object") {
		currentlyWearing = {}
	}
	var safeAvatarType = currentlyWearing.playerAvatarType === "R6" ? "R6" : "R15"
	playerType = safeAvatarType
	playerAvatarType = {"playerAvatarType": safeAvatarType}
	var safeBodyColor3s = {}
	if (currentlyWearing.bodyColor3s != null && typeof currentlyWearing.bodyColor3s === "object") {
		safeBodyColor3s = currentlyWearing.bodyColor3s
	}
	bodyColors = {
		"headColor": normalizeBodyColor3Hex(safeBodyColor3s.headColor3),
		"torsoColor": normalizeBodyColor3Hex(safeBodyColor3s.torsoColor3),
		"leftArmColor": normalizeBodyColor3Hex(safeBodyColor3s.leftArmColor3),
		"rightArmColor": normalizeBodyColor3Hex(safeBodyColor3s.rightArmColor3),
		"leftLegColor": normalizeBodyColor3Hex(safeBodyColor3s.leftLegColor3),
		"rightLegColor": normalizeBodyColor3Hex(safeBodyColor3s.rightLegColor3)
	}
	if (currentlyWearing.scales != null && typeof currentlyWearing.scales === "object") {
		scales = currentlyWearing.scales
	}
	if (safeAvatarType == "R6") {
		document.getElementById('radio-R6').checked = true
	} else {
		document.getElementById('radio-R15').checked = true
	}
	document.getElementById('radio-R6').addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'sandbox_radio_r6',
			tag: 'INPUT',
			text: 'R6',
			page: location.pathname
		});
		document.getElementById('radio-R15').checked = false
		playerType = "R6"
		playerAvatarType = {"playerAvatarType": "R6"}
		loadWearing()
	})
	document.getElementById('radio-R15').addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'sandbox_radio_r15',
			tag: 'INPUT',
			text: 'R15',
			page: location.pathname
		});
		document.getElementById('radio-R6').checked = false
		playerType = "R15"
		playerAvatarType = {"playerAvatarType": "R15"}
		loadWearing()
	})
	document.getElementById('radio-2D').addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'sandbox_radio_2d',
			tag: 'INPUT',
			text: '2D',
			page: location.pathname
		});
		document.getElementById('fullscreenToggle').style.display = "none"
		document.getElementById('radio-3D').checked = false
		thumbnailConfig = {"thumbnailId": 2, "thumbnailType": "2d", "size": "420x420"}
		loadWearing()
	})
	document.getElementById('radio-3D').addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'sandbox_radio_3d',
			tag: 'INPUT',
			text: '3D',
			page: location.pathname
		});
		document.getElementById('fullscreenToggle').style.display = "block"
		document.getElementById('radio-2D').checked = false
		thumbnailConfig = {"thumbnailId": 3, "thumbnailType": "3d", "size": "420x420"}
		loadWearing()
	})
	assets = Array.isArray(currentlyWearing.assets) ? currentlyWearing.assets : []
	var pricedAssetCount = 0
	for (i = 0; i < assets.length; i++) {
		asset = assets[i]
		if (asset == null || typeof asset !== "object") {
			continue
		}
		var assetTypeName = ""
		if (asset.assetType != null && typeof asset.assetType === "object" && typeof asset.assetType.name === "string") {
			assetTypeName = asset.assetType.name
		}
		var assetName = typeof asset.name === "string" ? asset.name : ""
		var assetId = parseInt(asset.id)
		if (!Number.isFinite(assetId) || assetId <= 0) {
			continue
		}
		if (!assetTypeName.includes('Animation') || assetName.includes('Idle')) {
			asset.id = assetId
			wearing.push(asset)
			pricedAssetCount += 1
			calculateCost(assetId)
		}
	}
	if (pricedAssetCount === 0) {
		var outfitCostLoadingNode = document.getElementById("outfitCostLoading")
		var outfitCostDivNode = document.getElementById("outfitCostDiv")
		var outfitCostRobuxNode = document.getElementById("outfitCostRobux")
		if (outfitCostRobuxNode != null) {
			outfitCostRobuxNode.textContent = "0"
		}
		if (outfitCostLoadingNode != null) {
			outfitCostLoadingNode.style.display = "none"
		}
		if (outfitCostDivNode != null) {
			outfitCostDivNode.style.display = "inline-block"
		}
	}
	loadWearing()
	if (sandboxOutfitsEnabled) {
		outfits = await fetchOutfits(userID);
		var outfitsJSON;
		try {
			outfitsJSON = JSON.parse(outfits);
		} catch (e) {
			outfitsJSON = outfits;
		}
		if (!Array.isArray(outfitsJSON)) {
			outfitsJSON = []
		}
		for (i = 0; i < outfitsJSON.length; i++) {
			outfit = outfitsJSON[i];
			if (typeof outfit !== "object" || outfit == null) {
				continue
			}
			var itemsArray = []
			if (Array.isArray(outfit.items)) {
				itemsArray = outfit.items
			} else if (typeof outfit.items === "string") {
				var rawItems = stripTags(outfit.items).trim()
				if (rawItems.length > 0) {
					itemsArray = rawItems.split(",")
				}
			}
			var outfitName = typeof outfit.name === "string" ? stripTags(outfit.name) : ""
			var outfitThumbnail = normalizeOutfitThumbnailUrl(outfit.thumbnail)
			var normalizedItems = normalizeOutfitAssets(itemsArray)
			var div = addOutfit(userID, normalizedItems, outfitName, outfitThumbnail);
			if (normalizedItems.length > 0) {
				updateOutfitThumbnail(userID, div, normalizedItems)
			}
		}
	}
}
