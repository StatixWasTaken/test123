
var bundleThumbnails = {}

function getLimitedFilterMode() {
	if (currentTab !== "Limiteds") {
		return "all"
	}
	if (currentSort === "Classic Limiteds") {
		return "classic"
	}
	if (currentSort === "UGC Limiteds") {
		return "ugc"
	}
	return "all"
}

function isRobloxCreator(item) {
	if (item == null || typeof item !== "object") {
		return false
	}
	var creatorName = typeof item.creatorName === "string" ? item.creatorName.trim().toLowerCase() : ""
	if (creatorName === "roblox") {
		return true
	}
	var creatorTargetId = parseInt(item.creatorTargetId)
	if (Number.isFinite(creatorTargetId) && creatorTargetId === 1) {
		return true
	}
	return false
}

function isUgcCreator(item) {
	if (item == null || typeof item !== "object") {
		return false
	}
	if (isRobloxCreator(item)) {
		return false
	}
	var creatorType = typeof item.creatorType === "string" ? item.creatorType.trim().toLowerCase() : ""
	if (creatorType === "user" || creatorType === "group") {
		return true
	}
	var creatorName = typeof item.creatorName === "string" ? item.creatorName.trim() : ""
	return creatorName.length > 0
}

function filterLimitedCatalogItems(items, limitedFilterMode) {
	if (!Array.isArray(items)) {
		return []
	}
	if (limitedFilterMode === "all") {
		return items
	}
	var filteredItems = []
	for (var i = 0; i < items.length; i++) {
		var item = items[i]
		if (item == null || typeof item !== "object") {
			continue
		}
		if (limitedFilterMode === "classic") {
			if (isRobloxCreator(item)) {
				filteredItems.push(item)
			}
			continue
		}
		if (limitedFilterMode === "ugc") {
			if (isUgcCreator(item)) {
				filteredItems.push(item)
			}
			continue
		}
		filteredItems.push(item)
	}
	return filteredItems
}

async function fetchLimitedFilteredDetails(catalogPage, keyword, sortQuery, limitedFilterMode) {
	var mergedItems = []
	var page = catalogPage
	var nextCursor = null
	var previousCursor = null
	var fetchCount = 0
	while (page != null && typeof page === "object" && fetchCount < 5) {
		if (previousCursor == null) {
			previousCursor = page.previousPageCursor == null ? null : page.previousPageCursor
		}
		nextCursor = page.nextPageCursor == null ? null : page.nextPageCursor
		var pageData = Array.isArray(page.data) ? page.data : []
		if (pageData.length > 0) {
			var detailResponse = await fetchDetails({"items": pageData})
			var detailRows = detailResponse != null && typeof detailResponse === "object" && Array.isArray(detailResponse.data)
				? detailResponse.data
				: []
			var filteredRows = filterLimitedCatalogItems(detailRows, limitedFilterMode)
			for (var i = 0; i < filteredRows.length; i++) {
				mergedItems.push(filteredRows[i])
				if (mergedItems.length >= 30) {
					break
				}
			}
		}
		if (mergedItems.length >= 30 || nextCursor == null) {
			break
		}
		page = await fetchPage(sortQuery, keyword, nextCursor)
		fetchCount++
	}
	return {
		"previousPageCursor": previousCursor,
		"nextPageCursor": nextCursor,
		"data": mergedItems
	}
}

async function updatePage(cursor, keyword, back) {
	function toSafeArray(value) {
		return Array.isArray(value) ? value : []
	}

	setTimeout(function(){
		pageLoading = false
	},500)
	if (pageLoading == false) {
		pageLoading = true
		mySort = ""
		if (sorts[currentTab] != null && typeof sorts[currentTab] === "object") {
			if (typeof sorts[currentTab][currentSort] === "string") {
				mySort = sorts[currentTab][currentSort]
			} else {
				var sortKeys = Object.keys(sorts[currentTab])
				if (sortKeys.length > 0) {
					mySort = sorts[currentTab][sortKeys[0]]
				}
			}
		}
		itemList = currentPage != null && typeof currentPage.getElementsByClassName === "function"
			? currentPage.getElementsByClassName('item-list')[0]
			: null
		if (itemList == null || mySort.length === 0) {
			return
		}
		catalogPage = await fetchPage(mySort, keyword, cursor)
		if (catalogPage != null && typeof catalogPage === "object") {
			var limitedFilterMode = getLimitedFilterMode()
			if (limitedFilterMode === "all") {
				itemDetails = await fetchDetails({"items": toSafeArray(catalogPage.data)})
			} else {
				itemDetails = await fetchLimitedFilteredDetails(catalogPage, keyword, mySort, limitedFilterMode)
				if (itemDetails != null && typeof itemDetails === "object") {
					if (typeof itemDetails.previousPageCursor !== "undefined") {
						catalogPage.previousPageCursor = itemDetails.previousPageCursor
					}
					if (typeof itemDetails.nextPageCursor !== "undefined") {
						catalogPage.nextPageCursor = itemDetails.nextPageCursor
					}
				}
			}
			if (itemDetails == null || typeof itemDetails !== "object") {
				itemDetails = {"data": []}
			}
			var itemRows = toSafeArray(itemDetails.data)
			newCursor = catalogPage.nextPageCursor
			oldCursor = catalogPage.previousPageCursor
			cursors[currentTab][0] = oldCursor
			cursors[currentTab][1] = newCursor
			loadedFlag = false
			// eslint-disable-next-line no-unsanitized/property -- value is buildRoProLoader() output, a literal HTML loader template
			itemList.innerHTML = buildRoProLoader({className: "ropro-branded-loader-centered-section"})
			bundleIds = []
			bundleItems = []
			var assetThumbnailIds = []
			for (i = 0; i < itemRows.length; i++) {
				item = itemRows[i]
				if (item == null || typeof item !== "object") {
					continue
				}
				if (isSandboxCatalogItemOffsale(item)) {
					price = "Offsale"
				} else if (typeof item.lowestPrice != 'undefined') {
					if (item.lowestPrice == -1) {
						price = ""
					} else {
						price = item.lowestPrice
					}
				} else if (normalizeCatalogPriceStatus(item.priceStatus) == "noresellers") {
					price = "No Sellers"
				} else {
					price = item.price > 0 ? item.price : "Free"
				}
				if (item.itemType != "Bundle") {
					if (loadedFlag == false) {
						loadedFlag = true
						itemList.innerHTML = ""
					}
					itemElement = createItem(stripTags(item.name), item.id, price, false, false, parseInt(item.assetType).toString(), "")
					itemList.appendChild(itemElement)
					assetThumbnailIds.push(item.id)
				} else {
					bundleIds.push(item.id)
					bundleItems.push(item)
				}
			}
			setAssetThumbnailBulk(assetThumbnailIds)
			if (itemRows.length == 0) {
				if (loadedFlag == false) {
					loadedFlag = true
					itemList.innerHTML = ""
				}
			}
			if (bundleIds.length > 0) {
				bundles = await fetchBundleDetailsBulk(bundleIds)
				thumbs = await fetchBundleThumbnailsBulk(bundleIds)
				var thumbnailRows = toSafeArray(thumbs && thumbs.data)
				for (i = 0; i < thumbnailRows.length; i++) {
					if (thumbnailRows[i] != null && typeof thumbnailRows[i] === "object") {
						bundleThumbnails[parseInt(thumbnailRows[i].targetId)] = thumbnailRows[i].imageUrl
					}
				}
				var bundleRows = toSafeArray(bundles)
				for (i = 0; i < bundleItems.length && i < bundleRows.length; i++) {
					item = bundleItems[i]
					userOutfitId = -1
					bundle = bundleRows[i]
					if (bundle == null || bundle.product == null) {
						continue
					}
					price = bundle.product.priceInRobux
					if (price == null) {
						if (bundle.product.noPriceText == "Free") {
							price = "Free"
						} else {
							price = "Offsale"
						}
					}
					for (j = 0; j < bundle.items.length; j++) {
						bundleItem = bundle.items[j]
						if (bundleItem.type == "UserOutfit") {
							userOutfitId = bundleItem.id
						}
					}
					if (loadedFlag == false) {
						loadedFlag = true
						itemList.innerHTML = ""
					}
					itemElement = createItem(stripTags(item.name), item.id, price, false, false, "Bundle", stripTags(bundleThumbnails[bundle.id]), bundle.bundleType)
					itemList.appendChild(itemElement)
				}
			}
			prevPage = itemList.getAttribute("page")
			if (cursor == "" & !back) {
				prevPage = 0
			}
			if (!back) {
				itemList.setAttribute("page", (parseInt(prevPage) + 1).toString())
			} else {
				itemList.setAttribute("page", (parseInt(prevPage) - 1).toString())
			}
			page = itemList.getAttribute("page")
			if (page == "1") {
				disabledString = "disabled"
			} else {
				disabledString = ""
			}
			if (newCursor == null) {
				disabledString2 = "disabled"
			} else {
				disabledString2 = ""
			}
			var pagerPageText = stripTags("Page " + parseInt(page))
			pagerHTML = `
			<div class="pager-holder" cursor-pagination="pager" ng-show="paginations.isEnabled">
				<ul class="pager">
				<li class="pager-prev ${disabledString}">
				<a class="prev-page"><span class="icon-back"></span></a></li>
				<li><span cursor="" class="page-num-text">${pagerPageText}</span> </li>
				<li class="pager-next ${disabledString2}">
				<a class="next-page">
				<span class="icon-next"></span></a> </li>
				</ul></div>
			</div>
			`
			// eslint-disable-next-line no-unsanitized/method -- literal HTML pager template; dynamic values are parseInt-validated page numbers and pre-checked disabled strings
			itemList.insertAdjacentHTML("beforeend", pagerHTML)
			$(itemList).find('.item-card-thumb').click(async function() {
				if ($(this).attr('class').includes('active')) {
					$(this).find('.checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark_end.png'))
					$(this).find('.checkmark-image').removeClass('active')
					if ($(this).attr('type') == "Bundle") {
						bundleDetails = await fetchBundleDetails($(this).attr('id'))
						bundleItems = bundleDetails[0].items
						bundleAssetIds = []
						for (i = 0; i < bundleItems.length; i++) {
							item = bundleItems[i]
							if (item.type == "Asset") {
									bundleAssetIds.push(item.id)
							}
						}
						delete sandboxBundlePartIds[parseInt($(this).attr('id'))]
						removeItemBulk(bundleAssetIds)
					} else {
						removeItem(parseInt($(this).attr('id')))
					}
				} else {
					if (paidItemsList.getPaidItems().includes(parseInt($(this).attr('id')))) {
						var sandboxGate = await fetchSandboxVisualGate("sandboxOutfits")
						if (!isSandboxVisualGateAllowed(sandboxGate)) {
							if (isSandboxVisualGateUpsellEligible(sandboxGate)) {
								upgradeModal()
							} else {
								showSandboxVisualGateIssue(sandboxGate)
							}
							return
						}
					}
					{
						$(this).find('.checkmark-image').addClass('active')
						$(this).find('.checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark.png'))
						function changeImage(checkmark) {
							setTimeout(function(){
								$(checkmark).find('.checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark_done.gif'))
							}, 400)
						}
						changeImage(this)
						if ($(this).attr('type') == "Bundle") {
							bundleDetails = await fetchBundleDetails($(this).attr('id'))
							bundleItems = bundleDetails[0].items
							animationItems = []
							bundleAssetIds = []
							if (bundleDetails[0].bundleType == "Shoes") {
								for (var i = 0; i < bundleItems.length; i++) {
									item = bundleItems[i]
									if (i == 0) {
										assetTypeDict[item.id] = 70
									} else {
										assetTypeDict[item.id] = 71
									}
									bundleAssetIds.push(item.id)
								}
							} else {
								for (var i = 0; i < bundleItems.length; i++) {
									item = bundleItems[i]
									if (item.type == "UserOutfit") {
										outfitDetails = await fetchOutfitDetails(item.id)
										assets = outfitDetails.assets
										for (j = 0; j < assets.length; j++) {
											asset = assets[j]
											if ((!asset.assetType.name.includes("Animation")) || currentTab == "Animations") {
												if (asset.assetType.name.includes("Animation")) {
													animationItems.push(asset)
												} else {
													bundleAssetIds.push(asset.id)
												}
											}
										}
									}
								}
							}
							sandboxBundlePartIds[parseInt($(this).attr('id'))] = bundleAssetIds
							addItemBulk(bundleAssetIds)
						} else {
							addItem(parseInt($(this).attr('id')))
						}
					}
				}
			})
			$(itemList).find('.next-page').click(function() {
				currentTab = $(this).closest('.item-list').get(0).parentNode.parentNode.parentNode.id
				if (pageLoading == false) {
					if (!this.parentNode.classList.contains("disabled")) {
						updatePage(cursors[currentTab][1], keyword, false)
					}
				}
			})
			$(itemList).find('.prev-page').click(function() {
				if (pageLoading == false) {
					if (!this.parentNode.classList.contains("disabled")) {
						updatePage(cursors[currentTab][0], keyword, true)
					}
				}
			})
		}
	}
}
