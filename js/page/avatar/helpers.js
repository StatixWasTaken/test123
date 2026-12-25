function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

function getLocalStorage(key) {
  return roproApiAdapter.getLocalStorage(key);
}

function setStorage(key, value) {
  return roproApiAdapter.setStorage(key, value);
}

function setLocalStorage(key, value) {
  return roproApiAdapter.setLocalStorage(key, value);
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function fetchQuickEquipInventory(userId, prewarm = false) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage(
			{
				greeting: "GetUserQuickEquipInventory",
				userID: userId,
				prewarm: prewarm === true
			},
			function(data) {
				resolve(data)
			}
		)
	})
}

var activeBatch = null
var assetBatch = new Set()
var itemBatch = {}

async function fetchAssetDetails(assetId) {
	return new Promise(async resolve => {
		assetBatch.add(assetId)
		if (activeBatch == null) {
			activeBatch = new Promise(resolveBatch => {
				setTimeout(function() {
					try {
						activeBatch = null
						var batch = Array.from(assetBatch)
						assetBatch = new Set()
						var itemIds = []
						for (var i = 0; i < batch.length; i++) {
							var parsedId = parseInt(batch[i])
							if (Number.isFinite(parsedId) && parsedId > 0) {
								itemIds.push(parsedId)
							}
						}
						if (itemIds.length == 0) {
							resolveBatch()
							return
						}
						chrome.runtime.sendMessage({greeting: "PostValidatedURL", url: "https://catalog.roblox.com/v1/catalog/items/details", jsonData: {items: itemIds.map(function(mid){ return {id: mid, itemType: "Asset"} })}, rlSurface: "avatar_cost"},
							function(data) {
								if (data != null && typeof data == "object" && Array.isArray(data.data)) {
									for (var i = 0; i < data.data.length; i++) {
										itemBatch[data.data[i].id] = data.data[i]
									}
								}
								resolveBatch()
						})
					} catch(e) {
						catchAndLog("ERR-PG-5129", "avatar_item_details_batch")(e)
						resolveBatch()
					}
				}, 500)
			})
		}
		await activeBatch
		if (itemBatch.hasOwnProperty(assetId)) {
			resolve(itemBatch[assetId])
		} else {
			resolve(null)
		}
	})
}

function fetchAvatarRules() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://avatar.roblox.com/v1/avatar-rules"}, 
			function(data) {
					resolve(data)
			})
	})
}

function insertAfter(newNode, existingNode) {
    existingNode.parentNode.insertBefore(newNode, existingNode.nextSibling);
}

