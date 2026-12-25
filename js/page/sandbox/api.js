
function fetchAssetsView(renderParameters, overrideCancelled = false) {
	return new Promise(resolve => {
		var attemptCount = 0
		var stableRenderParameters = String(renderParameters)
		function getURL(renderParameters) {
			attemptCount++
			if (attemptCount > sandboxAvatarRenderPollMaxAttempts) {
				resolve("CANCELLED")
				return
			}
			chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://avatar.roblox.com/v1/avatar/render", jsonData: renderParameters}, 
				function(data) {
					var activeRenderParameters = JSON.stringify(getRenderParameters())
					if (overrideCancelled || stableRenderParameters === activeRenderParameters) {
						if (data == null) {
							setTimeout(function(){
								getURL(renderParameters)
							}, sandboxAvatarRenderPollDelayMs)
							return
						}
						if (typeof data === "string") {
							resolve(data)
							return
						}
						if (data.state == "Completed") {
							resolve(data.imageUrl)
						} else if (data.state == "Error" || data.state == "Failed") {
							resolve("CANCELLED")
						} else {
							setTimeout(function(){
								getURL(renderParameters)
							}, sandboxAvatarRenderPollDelayMs)
						}
					} else {
						resolve("CANCELLED")
					}
				})
		}
		getURL(renderParameters)
	})
}

function fetchAssetsView2D(assetIds) {
	return new Promise(resolve => {
		var normalizedAssets = []
		var seenIds = {}
		if (Array.isArray(assetIds)) {
			for (var i = 0; i < assetIds.length; i++) {
				var assetId = parseInt(assetIds[i])
				if (!Number.isFinite(assetId) || assetId <= 0 || seenIds[assetId]) {
					continue
				}
				seenIds[assetId] = true
				var assetType = parseInt(assetTypeDict[assetId])
				if (Number.isFinite(assetType) && layeredClothingOrder[assetType]) {
					normalizedAssets.push({"id": assetId, "meta": {"order": layeredClothingOrder[assetType], "version": 1}})
				} else {
					normalizedAssets.push({"id": assetId})
				}
				if (normalizedAssets.length >= 80) {
					break
				}
			}
		}
		if (normalizedAssets.length === 0) {
			resolve("CANCELLED")
			return
		}
		var renderParameters = {
			avatarDefinition: {
				assets: normalizedAssets,
				bodyColors: bodyColors,
				playerAvatarType: playerAvatarType,
				scales: scales
			},
			thumbnailConfig: {"thumbnailId": 2, "thumbnailType": "2d", "size": "420x420"}
		}
		fetchAssetsView(JSON.stringify(renderParameters), true).then(function(url) {
			resolve(url == null ? "CANCELLED" : String(url))
		})
	})
}

function fetchMerch() {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_merch", {},
			function(data) {
					if (data === "ERROR" || typeof data !== "string") {
						resolve([])
						return
					}
					resolve(data.split(','))
			})
	})
}

function fetchCurrentlyWearing(userId) {
	var safeUserId = parseInt(userId)
	if (!Number.isFinite(safeUserId) || safeUserId <= 0) {
		return Promise.resolve("ERROR")
	}
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://avatar.roblox.com/v2/avatar/users/"+safeUserId+"/avatar"},
			function(data) {
					resolve(data)
			})
	})
}

function fetchBundleDetails(bundleId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://catalog.roblox.com/v1/bundles/details?bundleIds=" + bundleId}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchBundleDetailsBulk(bundleIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://catalog.roblox.com/v1/bundles/details?bundleIds=" + bundleIds.join(",")}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchBundleThumbnailsBulk(bundleIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://thumbnails.roblox.com/v1/bundles/thumbnails?size=420x420&format=Png&isCircular=false&bundleIds=" + bundleIds.join(",")}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchOutfitDetails(outfitId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://avatar.roblox.com/v1/outfits/" + outfitId + "/details"}, 
			function(data) {
					resolve(data)
			})
	})
}

function normalizeCatalogKeyword(keyword) {
	if (typeof keyword !== "string") {
		return ""
	}
	return stripTags(keyword).replace(/\s+/g, " ").trim()
}

function fetchPage(sort, keyword, cursor) {
	var normalizedKeyword = normalizeCatalogKeyword(keyword)
	return new Promise(resolve => {
		var normalizedCursor = typeof cursor === "string" ? cursor : ""
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://catalog.roblox.com/v1/search/items" + sort + "&cursor=" + encodeURIComponent(normalizedCursor) + "&keyword=" + encodeURIComponent(normalizedKeyword) + "&includeNotForSale=true"}, 
			function(data) {
					resolve(data)
			})
	})
}


function createNewOutfit(outfitAssets, outfitName, outfitThumbnail, userId) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_create_outfit", {userId: userId, outfitAssets: outfitAssets, outfitName: outfitName, outfitThumbnail: outfitThumbnail}, 
			function(data) {
					resolve(data)
			})
	})
}

function updateThumbnail(userID, outfitAssets, newThumbnail) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_update_outfit_thumbnail", {userId: userID, outfitAssets: outfitAssets, outfitThumbnail: newThumbnail}, 
			function(data) {
					resolve(data)
			})
	})
}

function deleteOutfit(userID, outfitAssets) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_delete_outfit", {userId: userID, outfitAssets: outfitAssets}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchDetails(items) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://catalog.roblox.com/v1/catalog/items/details", jsonData: JSON.stringify(items)}, 
			function(data) {
				var requestedItems = []
				if (items != null && typeof items === "object" && Array.isArray(items.items)) {
					requestedItems = items.items
				}
				if (data != null && typeof data === "object" && Array.isArray(data.data)) {
					for (var i = 0; i < data.data.length; i++) {
						assetTypeDict[data.data[i].id] = data.data[i].assetType
					}
					resolve(data)
				} else {
					itemArray = {"data": []}
					for (i = 0; i < requestedItems.length; i++) {
						itemArray["data"].push({
							"id": requestedItems[i].id,
							"itemType": requestedItems[i].itemType || "Asset",
							"assetType": 18,
							"name": "",
							"description": "",
							"productId": -1,
							"genres": [
							  "TownAndCity"
							],
							"itemStatus": [],
							"creatorType": "User",
							"creatorTargetId": 1,
							"creatorName": "ROBLOX",
							"lowestPrice": -1,
							"unitsAvailableForConsumption": 0,
							"favoriteCount": 0,
							"offSaleDeadline": null
						  })
					}
					resolve(itemArray)
				}
			})
	})
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

async function fetchSandboxVisualGate(gateKey) {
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
		} catch (_) { catchAndLog("ERR-PG-5142", "fetch_sandbox_visual_gate")(_); }
	}
	return {
		allowed: false,
		reason: "subscription_unknown",
		currentTier: "unknown",
		requiredTier: null,
		upgradeTier: "plus"
	}
}

function isSandboxVisualGateAllowed(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateAllowed === "function"
	) {
		return roproApiAdapter.isVisualGateAllowed(gateInfo)
	}
	return gateInfo != null && typeof gateInfo == "object" && gateInfo.allowed === true
}

function isSandboxVisualGateUpsellEligible(gateInfo) {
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

function showSandboxVisualGateIssue(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.notifyVisualGateIssue === "function"
	) {
		roproApiAdapter.notifyVisualGateIssue(gateInfo, {
			contextLabel: "Avatar Sandbox",
			contextKey: "avatar_sandbox"
		})
	}
}

function fetchOutfits(userID) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_load_outfits", {userId: userID}, 
			function(data) {
					resolve(data)
			})
	})
}
