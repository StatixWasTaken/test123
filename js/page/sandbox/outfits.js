
 var assetDetailsCache = {}

 async function calculateCost(assetId) {
	 document.getElementById("outfitCostLoading").style.display = "inline-block"
	 document.getElementById("outfitCostDiv").style.display = "none"
	 if (assetId != -1) {
		 if (assetId in assetDetailsCache) {
			 assetDetails = assetDetailsCache[assetId]
		 } else {
			 assetDetailsCache[assetId] = await fetchAssetDetails(assetId)
			 assetDetails = assetDetailsCache[assetId]
		 }
		 $(".wearing-" + assetId).text(stripTags(assetDetails.name))
		 wearingInfoDict[assetId] = stripTags(assetDetails.name)
		 if (isSandboxCatalogItemOffsale(assetDetails)) {
			 wearingCostDict[assetId] = null
			 $(".wearing-robux-" + assetId).text("Offsale")
		 } else if (assetDetails.hasOwnProperty('lowestPrice')) {
			 if (assetDetails.lowestPrice != null) {
				 wearingCostDict[assetId] = assetDetails.lowestPrice
				 $(".wearing-robux-" + assetId).text(addCommas(parseInt(assetDetails.lowestPrice)))
			 } else {
				 wearingCostDict[assetId] = null
				 $(".wearing-robux-" + assetId).text("Offsale")
			 }
		 } else {
			 if (assetDetails.price != null) {
				 wearingCostDict[assetId] = assetDetails.price
				 $(".wearing-robux-" + assetId).text(addCommas(parseInt(assetDetails.price)))
			 } else {
				 wearingCostDict[assetId] = null
				 $(".wearing-robux-" + assetId).text("Offsale")
			 }
		 }
	 }
	 cost = totalOutfitCost()
	 var outfitCostRobux = document.getElementById("outfitCostRobux")
	 outfitCostRobux.textContent = addCommas(parseInt(cost[0]))
	 if (cost[1] != 0) {
		 var offsalePill = document.createElement("span")
		 offsalePill.className = "outfit-cost-offsale-pill"
		 offsalePill.textContent = " + " + parseInt(cost[1]) + " offsale"
		 outfitCostRobux.appendChild(offsalePill)
	 }
	 document.getElementById("outfitCostLoading").style.display = "none"
	 document.getElementById("outfitCostDiv").style.display = "inline-block"
 }

function addOutfit(userID, assets, name, thumbnail) {
	var safeOutfitName = stripTags(typeof name === "string" ? name : "")
	var safeThumbnail = normalizeOutfitThumbnailUrl(thumbnail)
	outfitHTML = `<div class="outfit-delete" style="z-index:10000;position:absolute;top:-8px;right:-8px;white-space:nowrap;">
				<button type="button" class="ropro-outfit-delete-button" aria-label="Delete outfit">X</button>
				</div>
				<div class="outfit-name"></div>
				<div style="display:inline-block;width:85px;height:85px;margin:2px;" class="thumbnail-2d-container outfit-selector"><a style="position:relative;">
				<img class="item-card-thumb-container ropro-outfit-thumbnail" style="width:100%;height:100%;">
				</a>
				</div>`
	div = document.createElement('div')
	div.setAttribute('class', 'outfit-div')
	div.setAttribute('style', 'display:inline-block;width:85px;height:85px;position:relative;margin:2px;')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; the name, the assets, and the thumbnail are set below as text and attributes
	div.innerHTML = outfitHTML
	div.getElementsByClassName('outfit-name')[0].textContent = safeOutfitName
	var outfitSelector = div.getElementsByClassName('outfit-selector')[0]
	outfitSelector.setAttribute('assets', JSON.stringify(assets))
	outfitSelector.setAttribute('outfit-name', safeOutfitName)
	document.getElementById('outfitContainer').insertBefore(div, document.getElementById('outfitContainer').childNodes[0])
	var outfitImage = div.getElementsByClassName('ropro-outfit-thumbnail')[0]
	if (outfitImage != null) {
		outfitImage.onerror = function() {
			this.onerror = null
			this.src = thumbnailFallbackUrl
		}
		outfitImage.setAttribute('alt', safeOutfitName)
		outfitImage.setAttribute('src', safeThumbnail)
	}
	div.getElementsByClassName('outfit-delete')[0].addEventListener('click', function(event) {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandboxOutfits',
			element: 'outfit_delete',
			tag: 'BUTTON',
			text: 'Delete Outfit',
			page: location.pathname
		});
		if (event != null) {
			event.preventDefault()
			event.stopPropagation()
		}
		this.parentNode.remove();
		deleteOutfit(userID, assets);
	});
	div.getElementsByClassName('outfit-selector')[0].addEventListener('click', async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandboxOutfits',
			element: 'outfit_selector',
			tag: 'DIV',
			text: 'Select Outfit',
			page: location.pathname
		});
		ids = getIds(wearing)
		var itemsArray = []
		for (i = 0; i < ids.length; i++) {
			delete wearingCostDict[ids[i]]
			itemsArray.push({"id":ids[i],"itemType":"Asset"})
		}
		calculateCost(-1)
		wearing = []
		await fetchDetails({"items":itemsArray})
		addItemBulk(assets)
	})
	return div
}

function normalizeOutfitAssets(outfitAssets) {
	var normalized = []
	var seenIds = {}
	if (!Array.isArray(outfitAssets)) {
		return normalized
	}
	for (var i = 0; i < outfitAssets.length; i++) {
		var assetId = parseInt(outfitAssets[i])
		if (!Number.isFinite(assetId) || assetId <= 0 || seenIds[assetId]) {
			continue
		}
		seenIds[assetId] = true
		normalized.push(assetId)
	}
	return normalized
}

async function updateOutfitThumbnail(userID, div, outfitAssets) {
	var normalizedOutfitAssets = normalizeOutfitAssets(outfitAssets)
	if (normalizedOutfitAssets.length === 0) {
		return
	}
	var url = await fetchAssetsView2D(normalizedOutfitAssets)
	url = normalizeOutfitThumbnailUrl(url)
	if (url != 'CANCELLED' && url != null && url != "" && url !== thumbnailFallbackUrl) {
		var outfitImage = div.getElementsByClassName('ropro-outfit-thumbnail')[0]
		if (outfitImage != null) {
			outfitImage.setAttribute('src', url);
		}
		await updateThumbnail(userID, normalizedOutfitAssets, url);
	}
}

function getSandboxNewOutfitThumbnail(outfitAssets) {
	var placeholderUrl = chrome.runtime.getURL('/images/empty.png')
	return /^moz-extension:/i.test(placeholderUrl) ? String(outfitAssets[0]) : placeholderUrl
}

async function createOutfit(name) {
	var outfitAssets = normalizeOutfitAssets(getIds(wearing))
	var url = getSandboxNewOutfitThumbnail(outfitAssets)
	var userId = await getUserId()
	var createOutfitReq = await createNewOutfit(outfitAssets, stripTags(name), url, userId)
	if (createOutfitReq == "1") {
		var div = addOutfit(userId, outfitAssets, stripTags(name), url)
		updateOutfitThumbnail(userId, div, outfitAssets)
		document.getElementById('outfitSubtitle').textContent = "Successfully created outfit!"
		document.getElementById('outfitNameGroup').style.display = "none"
		var createOutfitButtonSuccess = document.getElementById('createOutfitButton')
		if (createOutfitButtonSuccess != null) {
			createOutfitButtonSuccess.setAttribute('data-outfit-state', 'save')
			createOutfitButtonSuccess.textContent = "Save"
		}
		document.getElementById('outfitSubtitle').style.display = "block"
		document.getElementById('outfitNameInput').value = ""
	} else {
		document.getElementById('outfitSubtitle').textContent = createOutfitReq === 0 || createOutfitReq === "0"
			? "Error: You already have this outfit."
			: "Error: RoPro could not save this outfit."
		document.getElementById('outfitNameGroup').style.display = "none"
		var createOutfitButtonError = document.getElementById('createOutfitButton')
		if (createOutfitButtonError != null) {
			createOutfitButtonError.setAttribute('data-outfit-state', 'save')
			createOutfitButtonError.textContent = "Save"
		}
		document.getElementById('outfitSubtitle').style.display = "block"
		document.getElementById('outfitNameInput').value = ""
	}
}

function submitOutfitCreation() {
	var outfitInput = document.getElementById('outfitNameInput')
	if (outfitInput == null) {
		return
	}
	var outfitName = stripTags((outfitInput.value || "").trim())
	if (outfitName.length === 0) {
		return
	}
	createOutfit(outfitName)
}

const paidList = () => {
	let paidItems = []
	const addPaidItem = (item) => {
		paidItems.push(item)
	}
	const getPaidItems = () => {
		return paidItems
	}
	return {
		addPaidItem,
		getPaidItems
	}
}

const paidItemsList = paidList()

function createItem(name, assetId, price, limited, limitedU, itemType, thumbnail, bundleType = "") {
	li = document.createElement('li')
	li.style.height = "200px"
	li.style.width = "126px"
	li.style.marginLeft = "5px"
	li.style.marginRight = "5px"
	li.style.display = "inline-block"
	if (isSandboxItemWorn(assetId, itemType, getIds(wearing))) {
		active = "active"
		src = chrome.runtime.getURL('/images/checkmark_done.gif')
	} else {
		active = ""
		src = chrome.runtime.getURL('/images/checkmark_start.png')
	}
	if (thumbnail.length == 0) {
		thumbnail = chrome.runtime.getURL('/images/empty.png')
	}
	if (itemType == "Bundle") {
			subdirectory = "bundles"
		} else {
			subdirectory = "catalog"
		}
		if ((itemType == "Bundle" || itemType == "61") && price != "Free" && bundleType != "Shoes") {
		}
		var safeThumbnailUrl = normalizeAssetThumbnailUrl({
			imageUrl: stripTags(thumbnail)
		})
		if (safeThumbnailUrl == null) {
			safeThumbnailUrl = chrome.runtime.getURL('/images/empty.png')
		}
		var itemId = parseInt(assetId)
		var itemName = stripTags(name)
		itemHTML = `<div style="float:left;margin-left:1px;margin-right:1px;"><div class="item-card-container remove-panel"><div class="item-card-link">
	<a class="item-card-thumb-container">
	<thumbnail-2d style="overflow:visible;height:126px;width:126px;position:relative;" class="item-card-thumb-container item-card-thumb ng-isolate-scope">
	<span class="thumbnail-2d-container">
		<img class="item-card-image" style="height:126px;width:126px;position:absolute;">
	</span>
	<img style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-50px;top:-35px;" class="checkmark-image">
	</thumbnail-2d> </a> </div> <div class="item-card-caption"> <div class="item-card-equipped ng-hide"> <div class="item-card-equipped-label"></div>
	<span class="icon-check-selection"></span> </div>
	<a target="_blank" class="item-card-name-link">
	<div style="margin-top:5px;" class="text-overflow item-card-name ng-binding ropro-sandbox-item-name"></div>
	</a></div></div></div>`
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; the id, the type, the name, the price, and the URLs are set below as text and attributes
	li.innerHTML = itemHTML
	var thumbNode = li.getElementsByTagName('thumbnail-2d')[0]
	thumbNode.setAttribute('id', String(itemId))
	thumbNode.setAttribute('type', stripTags(itemType))
	thumbNode.classList.add(String(itemId))
	var checkmarkNode = li.getElementsByClassName('checkmark-image')[0]
	checkmarkNode.setAttribute('src', src)
	if (active.length > 0) {
		thumbNode.classList.add(active)
		checkmarkNode.classList.add(active)
	}
	var nameLink = li.getElementsByClassName('item-card-name-link')[0]
	nameLink.setAttribute('href', 'https://www.roblox.com/' + subdirectory + '/' + itemId + '/item')
	var nameNode = li.getElementsByClassName('ropro-sandbox-item-name')[0]
	nameNode.setAttribute('title', itemName)
	nameNode.textContent = itemName
	var priceNode = document.createElement('div')
	priceNode.setAttribute('class', 'text-overflow item-card-price font-header-2 text-subheader margin-top-none ropro-sandbox-item-price')
	if (appendCatalogPriceContent(priceNode, price, false)) {
		nameLink.appendChild(priceNode)
	}
	var imageNode = li.getElementsByClassName('item-card-image')[0]
	if (imageNode != null) {
		imageNode.classList.add('ropro-image-' + itemId)
		imageNode.onerror = function() {
			this.onerror = null
			this.src = thumbnailFallbackUrl
		}
		imageNode.setAttribute('src', safeThumbnailUrl)
	}
	return li
}

function createTab(tabName) {
tabList = ""
firstTab = null
count = 1
for (sort in sorts[tabName]) {
	if (firstTab == null) {
		firstTab = sort
	}
	if (activeTab == null) {
		activeTab = tabName
		currentTab = tabName
		currentSort = Object.keys(sorts[tabName])[0]
	}
	tabList += `<li class="dropdown-custom-item" class="ng-scope"> <a style="font-size:13px;">${stripTags(sort)}</a></li>`
	count++
}

	div = document.createElement("div")
	tabHTML = `
		<div id="navbar-universal-search" style="margin-top:10px;margin-right:14px;float:right;width:680px;" role="search">
		   <div class="search-container">
		      <div class="input-group ropro-sandbox-search-row">
		         <input style="unicode-bidi:bidi-override!important;direction:LTR!important;" class="input-field sandbox-search ropro-sandbox-search-input" placeholder="Search" maxlength="50">
		         <button class="sandbox-search-clear-button ropro-sandbox-search-clear-button input-addon-btn" type="button" aria-label="Clear search" title="Clear search">X</button>
		         <div style="width:150px;" class="input-group-btn ropro-sandbox-search-controls">
		            <button style="height:38px;" type="button" class="input-dropdown-btn category-options ng-scope"> <span style="font-size:13px;" class="text-overflow rbx-selection-label ng-binding">${stripTags(firstTab)}</span> <span class="icon-down-16x16"></span> </button> 
		            <ul page="0" style="width:150px;display:block;" class="dropdown_menu dropdown_menu-4 dropdown-menu dropdown-custom">
						${tabList}
		            </ul>
		         </div>
		      </div>
		   </div>
		</div>`

itemContentHTML = `
<div style="width:680px;min-height:50px;margin-right:14px;float:right;margin-top:10px;" class="item-content">
<ul page="0" class="item-list hlist item-cards-stackable">
${buildRoProLoader({ className: "ropro-branded-loader-centered-section" })}
</ul>
</div>
`

	// eslint-disable-next-line no-unsanitized/property -- literal HTML templates (tab UI and item list); dynamic values sanitized via stripTags and buildRoProLoader
	div.innerHTML = tabHTML + itemContentHTML
	return div
}

function getSandboxSearchInput(triggerElement) {
	if (triggerElement == null) {
		return null
	}
	var searchContainer = triggerElement.closest('.search-container')
	if (searchContainer == null) {
		return null
	}
	var searchInput = searchContainer.getElementsByClassName('sandbox-search')
	if (searchInput.length === 0) {
		return null
	}
	return searchInput[0]
}

function clearSandboxSearchDebounce(searchInput) {
	if (searchInput == null) {
		return
	}
	var pendingTimer = sandboxSearchDebounceTimers.get(searchInput)
	if (pendingTimer != null) {
		clearTimeout(pendingTimer)
	}
	sandboxSearchDebounceTimers.delete(searchInput)
}

function scheduleSandboxSearchFromInput(searchInput) {
	if (searchInput == null) {
		return
	}
	clearSandboxSearchDebounce(searchInput)
	var debounceTimer = setTimeout(function() {
		var normalizedKeyword = normalizeCatalogKeyword(searchInput.value || "")
		var lastSubmittedKeyword = sandboxSearchLastSubmittedKeyword.get(searchInput)
		if (lastSubmittedKeyword === normalizedKeyword) {
			return
		}
		sandboxSearchLastSubmittedKeyword.set(searchInput, normalizedKeyword)
		updatePage("", normalizedKeyword, false)
	}, sandboxSearchDebounceMs)
	sandboxSearchDebounceTimers.set(searchInput, debounceTimer)
}

function submitSandboxSearch(triggerElement) {
	var searchInput = getSandboxSearchInput(triggerElement)
	if (searchInput == null) {
		return
	}
	clearSandboxSearchDebounce(searchInput)
	var normalizedKeyword = normalizeCatalogKeyword(searchInput.value || "")
	sandboxSearchLastSubmittedKeyword.set(searchInput, normalizedKeyword)
	updatePage("", normalizedKeyword, false)
}

function clearSandboxSearch(triggerElement) {
	var searchInput = getSandboxSearchInput(triggerElement)
	if (searchInput == null) {
		return
	}
	clearSandboxSearchDebounce(searchInput)
	searchInput.value = ""
	sandboxSearchLastSubmittedKeyword.set(searchInput, "")
	updatePage("", "", false)
	searchInput.focus()
}

function createUpgradeModal() {
    if (window.RoProUpgradeModal == null || typeof window.RoProUpgradeModal.open !== "function") {
        return null
    }
    return window.RoProUpgradeModal.open({
        tier: "plus",
        contextLabel: "RoPro Avatar Sandbox",
        featureLabel: "Saving Sandbox Outfits",
        benefits: [
            "Server Location Picker with World Map",
            "Animated Profile Themes",
            "Trade Value and Demand Calculator",
            "More Game Playtime Sorts"
        ],
        ctaLabel: "Upgrade",
        ctaHref: "https://ropro.io#plus",
        footerText: "Find a full list in RoPro settings."
    })
}

function upgradeModal() {
    var modal = createUpgradeModal()
    if (modal != null) {
        modal.style.display = "block"
    }
}
