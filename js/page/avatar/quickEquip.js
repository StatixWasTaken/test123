function setScales(height, width, proportion, bodyType, head) {
	if (!areBodyAdjustmentsEnabled()) {
		return
	}
	scalesDetails = {height: height, width: width, proportion: proportion, bodyType: bodyType, head: head}
	var scalePostData = getScalePostData(height, width, proportion, bodyType, head)
	if (scalePostData == null) {
		return
	}
	pendingScalePayload = scalePostData
	flushScaleQueue()
}

var inventory = []
var inventory_dict = {}
var quickEquipPublicEnabled = true
var quickEquipEscHandler = null
var quickEquipActiveUserId = 0
var quickEquipThumbnailCacheVersion = 1
var quickEquipThumbnailCacheTtlMs = 12 * 60 * 60 * 1000
var quickEquipThumbnailPersistTimer = null

function getQuickEquipThumbnailCacheKey(userId) {
	return `roproQuickEquipThumbCache_v${quickEquipThumbnailCacheVersion}_${parseInt(userId)}`
}

async function loadQuickEquipThumbnailCache(userId) {
	var safeUserId = parseInt(userId)
	if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
		return
	}
	var cachePayload = await getLocalStorage(getQuickEquipThumbnailCacheKey(safeUserId))
	if (cachePayload == null || typeof cachePayload != "object") {
		return
	}
	if (parseInt(cachePayload.version) != quickEquipThumbnailCacheVersion) {
		return
	}
	var cachedAt = parseInt(cachePayload.cachedAt)
	if (!Number.isFinite(cachedAt) || Date.now() - cachedAt > quickEquipThumbnailCacheTtlMs) {
		return
	}
	if (cachePayload.urls == null || typeof cachePayload.urls != "object") {
		return
	}
	var keys = Object.keys(cachePayload.urls)
	for (var i = 0; i < keys.length; i++) {
		var assetId = parseInt(keys[i])
		if (!Number.isFinite(assetId) || assetId <= 0) {
			continue
		}
		var normalizedUrl = normalizeAssetThumbnailUrl(cachePayload.urls[keys[i]])
		if (normalizedUrl != null) {
			thumbnailCache[assetId] = normalizedUrl
		}
	}
}

function scheduleQuickEquipThumbnailCacheSave(userId) {
	var safeUserId = parseInt(userId)
	if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
		return
	}
	if (quickEquipThumbnailPersistTimer != null) {
		clearTimeout(quickEquipThumbnailPersistTimer)
	}
	quickEquipThumbnailPersistTimer = setTimeout(async function() {
		quickEquipThumbnailPersistTimer = null
		var urls = {}
		var maxEntries = 600
		var addedEntries = 0
		for (var i = 0; i < inventory.length; i++) {
			if (addedEntries >= maxEntries) {
				break
			}
			var safeAssetId = parseInt(inventory[i] != null ? inventory[i].assetId : NaN)
			if (!Number.isFinite(safeAssetId) || safeAssetId <= 0 || !thumbnailCache.hasOwnProperty(safeAssetId)) {
				continue
			}
			var normalizedUrl = normalizeAssetThumbnailUrl(thumbnailCache[safeAssetId])
			if (normalizedUrl == null) {
				continue
			}
			urls[safeAssetId] = normalizedUrl
			addedEntries += 1
		}
		if (addedEntries == 0) {
			return
		}
		await setLocalStorage(getQuickEquipThumbnailCacheKey(safeUserId), {
			version: quickEquipThumbnailCacheVersion,
			cachedAt: Date.now(),
			urls: urls
		})
	}, 1400)
}

function normalizeQuickEquipInventoryItem(rawItem) {
	if (rawItem == null || typeof rawItem != "object") {
		return null
	}
	var assetId = parseInt(rawItem.assetId)
	if (!Number.isFinite(assetId) || assetId <= 0) {
		return null
	}
	var name = typeof rawItem.name == "string" ? stripTags(rawItem.name).trim() : ""
	var assetType = typeof rawItem.assetType == "string" ? stripTags(rawItem.assetType).trim() : ""
	return {
		assetId: assetId,
		name: name.length > 0 ? name : 'Unknown Item',
		assetType: assetType
	}
}

function hydrateQuickEquipInventory(items) {
	if (!Array.isArray(items)) {
		return 0
	}
	inventory = []
	inventory_dict = {}
	for (var i = 0; i < items.length; i++) {
		var normalizedItem = normalizeQuickEquipInventoryItem(items[i])
		if (normalizedItem == null || inventory_dict.hasOwnProperty(normalizedItem.assetId)) {
			continue
		}
		inventory.push(normalizedItem)
		inventory_dict[normalizedItem.assetId] = normalizedItem
	}
	return inventory.length
}

var avatarPageUserIdPromise = null

function parseAvatarPageUserId(rawUserId) {
	if (typeof rawUserId != "string" || !/^\d+$/.test(rawUserId)) {
		return null
	}
	var userID = parseInt(rawUserId, 10)
	return Number.isSafeInteger(userID) && userID > 0 ? userID : null
}

function getAvatarPageUserId() {
	var userDataNodes = document.getElementsByName("user-data")
	var pageUserId = parseAvatarPageUserId(userDataNodes.length > 0
		? userDataNodes[0].getAttribute("data-userid")
		: document.documentElement.getAttribute("data-user"))
	if (pageUserId != null) {
		return Promise.resolve(pageUserId)
	}
	if (avatarPageUserIdPromise == null) {
		avatarPageUserIdPromise = new Promise(function(resolve) {
			chrome.runtime.sendMessage({greeting: "GetUserID"}, function(data) {
				if (chrome.runtime.lastError) {
					resolve(null)
					return
				}
				resolve(parseAvatarPageUserId(typeof data == "number" ? String(data) : data))
			})
		}).then(function(userID) {
			if (userID == null) {
				avatarPageUserIdPromise = null
			}
			return userID
		})
	}
	return avatarPageUserIdPromise
}

async function loadQuickEquipInventory(userId) {
	var safeUserId = parseInt(userId)
	if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
		return false
	}
	var data = await fetchQuickEquipInventory(safeUserId, false)
	if (data == null || typeof data != "object" || data.ok !== true || !Array.isArray(data.data)) {
		return false
	}
	return hydrateQuickEquipInventory(data.data) > 0
}

function loadScrollImage(list) {
	if (list == null) {
		return
	}
	var rows = list.children
	for (var i = 0; i < rows.length; i++) {
		var elem = rows[i]
		if (elem.offsetTop >= (list.clientHeight + list.scrollTop + 140)) {
			break
		}
		if (elem.style.display == "none" || elem.offsetTop < (list.scrollTop - 20)) {
			continue
		}
		var rowThumbNode = elem.querySelector('.ropro-quick-equip-thumb')
		if (rowThumbNode != null && rowThumbNode.getAttribute('data-ropro-quick-equip-thumb-requested') !== "1") {
			var lazyAssetId = parseInt(rowThumbNode.getAttribute('data-ropro-quick-equip-asset-id'))
			if (!Number.isFinite(lazyAssetId) || lazyAssetId <= 0) {
				lazyAssetId = parseInt(elem.getAttribute('itemid'))
			}
			if (Number.isFinite(lazyAssetId) && lazyAssetId > 0) {
				rowThumbNode.setAttribute('data-ropro-quick-equip-thumb-requested', "1")
				setAssetThumbnail(lazyAssetId, false)
			}
		}
		var thumbNode = elem.querySelector('img[data-src]')
		if (thumbNode != null && thumbNode.getAttribute('data-src') != "loaded") {
			bindQuickEquipThumbLoader(thumbNode)
			syncQuickEquipThumbLoader(thumbNode, true)
			thumbNode.src = thumbNode.getAttribute('data-src')
			thumbNode.setAttribute('data-src', 'loaded')
		}
	}
}

function closeQuickEquipModal() {
	if (quickEquipEscHandler != null) {
		document.removeEventListener('keydown', quickEquipEscHandler)
		quickEquipEscHandler = null
	}
	quickEquipActiveUserId = 0
	var quickEquipModal = document.getElementById('quickEquipModal')
	if (quickEquipModal != null && quickEquipModal.parentNode != null) {
		quickEquipModal.parentNode.remove()
	}
}

function addQuickEquipItem(item) {
	var safeAssetId = parseInt(item.assetId)
	if (!Number.isFinite(safeAssetId) || safeAssetId <= 0) {
		return
	}
	var li = document.createElement('li')
	li.setAttribute('itemid', safeAssetId)
	li.setAttribute('class', 'qeitem ropro-quick-equip-item')
	// eslint-disable-next-line no-unsanitized/property -- safeAssetId via parseInt, item.name via stripTags, item.assetType via stripTags, chrome.runtime.getURL for images
	li.innerHTML = `<div class="ropro-quick-equip-row">
		<a class="ropro-quick-equip-thumb-link" target="_blank" rel="noopener noreferrer" href="https://www.roblox.com/catalog/${safeAssetId}/Item">
			${buildRoProLoader({ className: "ropro-quick-equip-thumb-loader" })}
			<img class="ropro-quick-equip-thumb ropro-image-${safeAssetId}" src="" alt="">
		</a>
		<div class="ropro-quick-equip-item-main">
			<a class="ropro-quick-equip-item-name" target="_blank" rel="noopener noreferrer" href="https://www.roblox.com/catalog/${safeAssetId}/Item">${stripTags(item.name)}</a>
		</div>
		<button type="button" class="btn-growth-lg add-quick-equip-item-button ropro-quick-equip-add-button" itemassettypename="${stripTags(item.assetType)}" itemid="${safeAssetId}" aria-label="Equip item">+</button>
	</div>`
	li.getElementsByClassName('add-quick-equip-item-button')[0].addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'avatarEditorChanges',
			element: 'quick_equip_add_button',
			tag: 'BUTTON',
			text: '+',
			page: location.pathname
		});
		equipItem(parseInt(this.getAttribute('itemid')), this.getAttribute('itemassettypename'))
		closeQuickEquipModal()
	})
	var quickEquipThumb = li.getElementsByClassName('ropro-quick-equip-thumb')[0]
	bindQuickEquipThumbLoader(quickEquipThumb)
	syncQuickEquipThumbLoader(quickEquipThumb, false)
	quickEquipThumb.setAttribute('data-ropro-quick-equip-asset-id', String(safeAssetId))
	quickEquipThumb.setAttribute('data-ropro-quick-equip-thumb-requested', "0")
	var quickEquipInventoryList = document.getElementById('quickEquipInventoryList')
	quickEquipInventoryList.appendChild(li)
	var shouldEagerLoad = quickEquipInventoryList.children.length <= 48
	if (shouldEagerLoad) {
		quickEquipThumb.setAttribute('data-ropro-quick-equip-thumb-requested', "1")
		setAssetThumbnail(item.assetId, false)
	}
}

async function addQuickEquipModal() {
	if (!quickEquipPublicEnabled) {
		return
	}
	closeQuickEquipModal()
	var quickEquipHTML = `<div id="quickEquipModal" class="upgrade-modal ropro-quick-equip-modal" style="z-index:100000;display:block;">
		<div class="upgrade-modal-content ropro-quick-equip-card dark-theme modal-content" role="dialog" aria-modal="true" aria-labelledby="quickEquipTitle">
			<div class="ropro-quick-equip-header">
				<div class="ropro-quick-equip-title-wrap">
					<img class="ropro-quick-equip-logo" src="${chrome.runtime.getURL('/images/ropro_logo_small.png')}" alt="RoPro">
					<div class="ropro-quick-equip-title-copy">
						<h2 id="quickEquipTitle" class="ropro-quick-equip-title">Quick Equip</h2>
						<p class="ropro-quick-equip-subtitle">Equip items from your inventory instantly.</p>
					</div>
				</div>
				<button type="button" id="quickEquipModalClose" class="ropro-quick-equip-close-button" aria-label="Close quick equip">×</button>
			</div>
			<div class="ropro-quick-equip-search-shell">
				<svg class="ropro-quick-equip-search-icon" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M10.5 3a7.5 7.5 0 1 1 0 15a7.5 7.5 0 0 1 0-15m0-1.5a9 9 0 1 0 5.68 15.98l4.42 4.42l1.06-1.06l-4.42-4.42A9 9 0 0 0 10.5 1.5"></path></svg>
				<input id="filterSearch" class="form-control input-field new-input-field ropro-quick-equip-search-input" placeholder="Inventory Search" maxlength="120" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="">
			</div>
			${buildRoProLoader({ id: "quickEquipLoading", className: "ropro-quick-equip-loading" })}
			<div id="inventoryDiv" class="ropro-quick-equip-body" style="display:none;">
				<ul class="inventoryList ropro-quick-equip-list" id="quickEquipInventoryList"></ul>
			</div>
		</div>
	</div>`
	var quickEquipDiv = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; only interpolation is chrome.runtime.getURL and buildRoProLoader (extension-internal)
	quickEquipDiv.innerHTML = quickEquipHTML
	document.body.appendChild(quickEquipDiv)
	document.getElementById('quickEquipModal').addEventListener('click', function(e) {
		if (e.target === this) {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'avatarEditorChanges',
				element: 'quick_equip_modal_overlay_dismiss',
				tag: 'DIV',
				page: location.pathname
			});
			closeQuickEquipModal()
		}
	})
	document.getElementById('quickEquipModalClose').addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'avatarEditorChanges',
			element: 'quick_equip_modal_close',
			tag: 'BUTTON',
			text: 'Close',
			page: location.pathname
		});
		closeQuickEquipModal()
	})
	quickEquipEscHandler = function(event) {
		if (event.key === "Escape") {
			closeQuickEquipModal()
		}
	}
	document.addEventListener('keydown', quickEquipEscHandler)
	var userID = await getAvatarPageUserId()
	quickEquipActiveUserId = Number.isFinite(userID) && userID > 0 ? userID : 0
	await loadQuickEquipThumbnailCache(userID)
	if (inventory.length == 0) {
		try {
			await loadQuickEquipInventory(userID)
		} catch {
			console.log("Inventory load error...")
		}
	}
	for (var i = 0; i < inventory.length; i++) {
		addQuickEquipItem(inventory[i])
	}
	document.getElementById('quickEquipLoading').style.display = "none"
	document.getElementById('inventoryDiv').style.display = "block"
	loadScrollImage(document.getElementById('quickEquipInventoryList'))
	$("#quickEquipInventoryList").scroll(function() {
		loadScrollImage(this)
	})
	document.getElementById('filterSearch').focus()
	document.getElementById('filterSearch').addEventListener('input', function() {
		var items = document.getElementsByClassName('qeitem')
		for (var i = 0; i < items.length; i++) {
			var id = parseInt(items[i].getAttribute('itemid'))
			if (inventory_dict[id].name.toLowerCase().includes(this.value.toLowerCase())) {
				items[i].style.display = "block"
			} else {
				items[i].style.display = "none"
			}
		}
		document.getElementById('quickEquipInventoryList').scrollTop = 0
		loadScrollImage(document.getElementById('quickEquipInventoryList'))
	})
}

function createUpgradeModal() {
    if (window.RoProUpgradeModal == null || typeof window.RoProUpgradeModal.open !== "function") {
        return null
    }
    return window.RoProUpgradeModal.open({
        tier: "plus",
        contextLabel: "RoPro Avatar",
        featureLabel: "RoPro Outfit Swapper",
        subtitleExtra: "This feature switches your avatar to a randomly chosen outfit you have created at a selected time interval.",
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
