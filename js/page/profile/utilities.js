var url_matches = [
	"/users/*",
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var reputationDivPosition = document.getElementsByClassName('header-userstatus-text').length == 0 && document.getElementsByClassName('profile-display-name').length == 0 ? "margin-bottom" : "margin-top"
var profileUserID = null
function fetchProfileValue(userID) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetProfileValue", userID: userID},
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchStatus(userID) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_user_last_online", {userId: userID},
			function(data) {
				resolve(data)
			}
		)
	})
}

var ROPRO_PROFILE_LAST_ONLINE_CACHE_TTL_MS = 60 * 1000
var roproProfileLastOnlineCache = {}
var roproProfileLastOnlinePending = {}

function normalizeRoProProfileLastOnlineUserId(userID) {
	var parsed = parseInt(userID, 10)
	if (!Number.isFinite(parsed) || parsed <= 0) {
		return null
	}
	return String(parsed)
}

function getRoProProfileCachedLastOnlineStatus(userID) {
	var normalizedUserID = normalizeRoProProfileLastOnlineUserId(userID)
	if (normalizedUserID == null) {
		return undefined
	}
	var entry = roproProfileLastOnlineCache[normalizedUserID]
	if (entry == null || typeof entry != "object" || !Number.isFinite(entry.fetchedAt)) {
		return undefined
	}
	if (Date.now() - entry.fetchedAt > ROPRO_PROFILE_LAST_ONLINE_CACHE_TTL_MS) {
		delete roproProfileLastOnlineCache[normalizedUserID]
		return undefined
	}
	return entry.status
}

async function fetchRoProProfileLastOnlineStatus(userID) {
	var normalizedUserID = normalizeRoProProfileLastOnlineUserId(userID)
	if (normalizedUserID == null) {
		return null
	}
	var cachedStatus = getRoProProfileCachedLastOnlineStatus(normalizedUserID)
	if (cachedStatus !== undefined) {
		return cachedStatus
	}
	if (roproProfileLastOnlinePending[normalizedUserID] != null) {
		return await roproProfileLastOnlinePending[normalizedUserID]
	}
	roproProfileLastOnlinePending[normalizedUserID] = fetchStatus(normalizedUserID)
		.then(function(status) {
			if (status !== "ERROR" && status != null) {
				roproProfileLastOnlineCache[normalizedUserID] = {
					status: status,
					fetchedAt: Date.now()
				}
			}
			return status
		})
		.catch(function(e) {
			catchAndLog('ERR-PG-5070', 'fetchProfileLastOnlineStatus')(e);
			roproProfileLastOnlineCache[normalizedUserID] = {
				status: null,
				fetchedAt: Date.now()
			}
			return null
		})
	try {
		return await roproProfileLastOnlinePending[normalizedUserID]
	} finally {
		delete roproProfileLastOnlinePending[normalizedUserID]
	}
}

function fetchInfo(userID, myId) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_user_info_test", {userId: userID, myId: myId}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchTheme(userID) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_profile_theme", {userId: userID}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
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

function getUserId() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetUserID"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

async function postReputation(type) {
	userID = await getUserId()
	return new Promise(resolve => {
		json = {reqType: type, myUser: userID, theirUser: getIdFromURL(location.href)}
		roproApiAdapter.request("ropro_post_reputation", {reputation: json}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

async function getInfo(userID, myId) {
	response = await fetchInfo(userID, myId)
	return response
}


async function getTheme(userID) {
	response = await fetchTheme(userID)
	return response
}

function parseRoProInteger(value, fallbackValue = 0) {
	var parsed = parseInt(value, 10)
	if (isNaN(parsed)) {
		return fallbackValue
	}
	return parsed
}

function parseRoProBoolean(value) {
	if (value === true || value === "true" || value === 1 || value === "1") {
		return true
	}
	return false
}

function isRoProProfileUserInfoLoaded(info) {
	return info != null && typeof info == "object" && !Array.isArray(info)
}

function normalizeRoProUserInfo(info) {
	var normalized = info != null && typeof info == "object" ? info : {}
	return {
		reputation: parseRoProInteger(normalized.reputation, 0),
		liked: parseRoProBoolean(normalized.liked),
		discord: typeof normalized.discord == "string" ? normalized.discord : "",
		tier: typeof normalized.tier == "string" ? normalized.tier : "none",
		user_since: typeof normalized.user_since == "string" ? normalized.user_since : "",
		subscribed_for: typeof normalized.subscribed_for == "string" ? normalized.subscribed_for : "",
		icons: Array.isArray(normalized.icons) ? normalized.icons : []
	}
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function getIdFromURL(url) {
	return parseInt(url.split("users/")[1].split("/profile")[0])
}

