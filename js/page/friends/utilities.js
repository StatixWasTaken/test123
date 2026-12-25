
function buildRoProLoader(options) {
	return roproApiAdapter.buildBrandedLoaderHtml(options)
}

function fetchSetting(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSetting", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

async function fetchFriendsVisualGate(gateKey) {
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
		} catch (_) { catchAndLog("ERR-PG-5143", "fetch_friends_visual_gate")(_); }
	}
	return {
		allowed: false,
		reason: "subscription_unknown",
		currentTier: "unknown",
		requiredTier: null,
		upgradeTier: "plus"
	}
}

function isFriendsVisualGateAllowed(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.isVisualGateAllowed === "function"
	) {
		return roproApiAdapter.isVisualGateAllowed(gateInfo)
	}
	return gateInfo != null && typeof gateInfo == "object" && gateInfo.allowed === true
}

function isFriendsVisualGateUpsellEligible(gateInfo) {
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

function showFriendsVisualGateIssue(gateInfo) {
	if (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.notifyVisualGateIssue === "function"
	) {
		roproApiAdapter.notifyVisualGateIssue(gateInfo, {
			contextLabel: "Mutuals",
			contextKey: "friends_mutuals"
		})
	}
}

function roproMutualTypeLockHasAction(gateInfo) {
	if (isFriendsVisualGateUpsellEligible(gateInfo)) {
		return true
	}
	return (
		typeof roproApiAdapter !== "undefined" &&
		roproApiAdapter != null &&
		typeof roproApiAdapter.getVisualGateIssueMessage === "function" &&
		roproApiAdapter.getVisualGateIssueMessage(gateInfo, { contextLabel: "Mutuals" }).length > 0
	)
}

async function refreshMoreMutualsGateState() {
	var gate = await fetchFriendsVisualGate("moreMutuals")
	if (gate != null && typeof gate == "object") {
		moreMutualsGate = gate
	}
	return moreMutualsGate
}

function getStorage(key) {
	return new Promise(resolve => {
		chrome.storage.sync.get(key, function (obj) {
			resolve(obj[key])
		})
	})
}

function getIdFromURL(url) {
	if (typeof url != "string") {
		return NaN
	}
	var match = url.match(/\/users\/([0-9]{1,20})(?:\/|$)/i)
	if (match == null) {
		return NaN
	}
	return parseInt(match[1], 10)
}

function fetchMutualFriends(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualFriends", userID: userID},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchMutualFollowers(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualFollowers", userID: userID},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchMutualFollowing(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualFollowing", userID: userID},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchMutualFavorites(userID, assetType) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualFavorites", userID: userID, assetType: assetType},
			function(data) {
                console.log(data)
				resolve(data)
			}
		)
	})
}

function fetchMutualBadges(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualBadges", userID: userID},
			function(data) {
                console.log(data)
				resolve(data)
			}
		)
	})
}

function fetchMutualGroups(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualGroups", userID: userID},
			function(data) {
                console.log(data)
				resolve(data)
			}
		)
	})
}

function fetchMutualItems(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualItems", userID: userID},
			function(data) {
                console.log(data)
				resolve(data)
			}
		)
	})
}

function fetchMutualLimiteds(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetMutualLimiteds", userID: userID},
			function(data) {
                console.log(data)
				resolve(data)
			}
		)
	})
}

function unfriendUser(userId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://friends.roblox.com/v1/users/" + userId + "/unfriend"}, 
			function(data) {
					resolve(data)
			})
	})
}

