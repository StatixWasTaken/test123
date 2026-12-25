
function fetchDiscordID(discordUrl) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_discord_id", {link: discordUrl}, 
			function(data) {
				resolve(data)
		})
	})
}

function fetchInvite(key) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_invite", {key: key}, 
			function(data) {
				resolve(data)
		})
	})
}

function createInvite(universeid, serverid) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_create_invite", {universeId: universeid, serverId: serverid}, 
			function(data) {
				resolve(data)
		})
	})
}

function fetchGameInfo(myUniverseId) {
	var normalizedUniverseId = parseInt(myUniverseId, 10)
	if (!Number.isFinite(normalizedUniverseId) || normalizedUniverseId <= 0) {
		return new Promise(resolve => {
			chrome.runtime.sendMessage({greeting: "GetURL", url:"https://games.roblox.com/v1/games?universeIds=" + myUniverseId}, 
				function(data) {
					resolve(data)
			})
		})
	}
	var cacheKey = String(normalizedUniverseId)
	var now = Date.now()
	if (gameInfoRequestCacheByUniverse.hasOwnProperty(cacheKey)) {
		var cachedEntry = gameInfoRequestCacheByUniverse[cacheKey]
		if (
			cachedEntry != null &&
			typeof cachedEntry === "object" &&
			Number.isFinite(cachedEntry.fetchedAt) &&
			now - cachedEntry.fetchedAt <= GAME_INFO_REQUEST_CACHE_WINDOW_MS
		) {
			return Promise.resolve(cachedEntry.data)
		}
		delete gameInfoRequestCacheByUniverse[cacheKey]
	}
	if (gameInfoRequestInflightByUniverse.hasOwnProperty(cacheKey)) {
		return gameInfoRequestInflightByUniverse[cacheKey]
	}
	var requestPromise = new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://games.roblox.com/v1/games?universeIds=" + normalizedUniverseId}, 
			function(data) {
				resolve(data)
		})
	})
		.then(function(data) {
			if (data !== "ERROR" && data != null) {
				gameInfoRequestCacheByUniverse[cacheKey] = {
					data: data,
					fetchedAt: Date.now()
				}
			}
			return data
		})
		.finally(function() {
			delete gameInfoRequestInflightByUniverse[cacheKey]
		})
	gameInfoRequestInflightByUniverse[cacheKey] = requestPromise
	return requestPromise
}

function fetchPlaceInfo(placeId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://games.roblox.com/v1/games/multiget-place-details?placeIds=" + placeId}, 
			function(data) {
				resolve(data)
		})
	})
}

function fetchVotes(myUniverseId) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://games.roblox.com/v1/games/votes?universeIds=" + myUniverseId}, 
			function(data) {
				resolve(data)
		})
	})
}

function isGameCacheTransientErrorResponse(response) {
	if (response == null || response === "ERROR") {
		return true
	}
	if (typeof response === "string") {
		var normalized = response.trim().toUpperCase()
		return normalized === "" || normalized === "ERROR"
	}
	return false
}

function isGameInfoResponseShapeValid(response) {
	return response != null && typeof response === "object" && Array.isArray(response.data)
}

function isPlaceInfoResponseShapeValid(response) {
	return Array.isArray(response)
}

function isVotesResponseShapeValid(response) {
	return response != null && typeof response === "object" && Array.isArray(response.data)
}

function waitForGameCacheRetry(delayMs) {
	return new Promise(resolve => {
		setTimeout(resolve, delayMs)
	})
}

function getGameCacheRefreshStartupDelayMs() {
	return Math.floor(Math.random() * (GAME_CACHE_REFRESH_STARTUP_JITTER_MAX_MS + 1))
}

function scheduleGameCacheRefreshFromClient(placeId, fallbackUniverseId, fallbackGameData) {
	var normalizedPlaceId = parseGameCacheInteger(placeId, 1, GAME_CACHE_MAX_ID, false)
	if (normalizedPlaceId == null) {
		return Promise.resolve()
	}
	var inflightKey = String(normalizedPlaceId)
	if (gameCacheRefreshAttemptedByPlace.hasOwnProperty(inflightKey)) {
		return Promise.resolve()
	}
	if (gameCacheRefreshScheduledByPlace.hasOwnProperty(inflightKey)) {
		return gameCacheRefreshScheduledByPlace[inflightKey]
	}
	var startupDelayMs = getGameCacheRefreshStartupDelayMs()
	var refreshPromise = waitForGameCacheRetry(startupDelayMs)
		.then(function() {
			return refreshGameCacheFromClient(normalizedPlaceId, fallbackUniverseId, fallbackGameData)
		})
		.finally(function() {
			delete gameCacheRefreshScheduledByPlace[inflightKey]
		})
	gameCacheRefreshScheduledByPlace[inflightKey] = refreshPromise
	return refreshPromise
}

async function fetchGameCacheWithBackoff(requestFn, isValidShapeFn) {
	for (var attempt = 0; attempt < GAME_CACHE_METADATA_MAX_ATTEMPTS; attempt++) {
		var response = null
		try {
			response = await requestFn()
		} catch (_) {
			catchAndLog("ERR-PG-5101", "fetch_game_cache_backoff")(_)
			response = "ERROR"
		}
		var isValidShape = typeof isValidShapeFn === "function" ? isValidShapeFn(response) : true
		var shouldRetry = isGameCacheTransientErrorResponse(response) || !isValidShape
		if (!shouldRetry || attempt >= GAME_CACHE_METADATA_MAX_ATTEMPTS - 1) {
			return response
		}
		var delayMs = Math.min(
			GAME_CACHE_METADATA_RETRY_MAX_MS,
			GAME_CACHE_METADATA_RETRY_BASE_MS * Math.pow(2, attempt)
		)
		var jitterMs = Math.floor(Math.random() * 120)
		await waitForGameCacheRetry(delayMs + jitterMs)
	}
	return "ERROR"
}

function fetchGameInfoWithBackoff(universeId) {
	return fetchGameCacheWithBackoff(
		function() {
			return fetchGameInfo(universeId)
		},
		isGameInfoResponseShapeValid
	)
}

function fetchPlaceInfoWithBackoff(placeId) {
	return fetchGameCacheWithBackoff(
		function() {
			return fetchPlaceInfo(placeId)
		},
		isPlaceInfoResponseShapeValid
	)
}

function fetchVotesWithBackoff(universeId) {
	return fetchGameCacheWithBackoff(
		function() {
			return fetchVotes(universeId)
		},
		isVotesResponseShapeValid
	)
}

function fetchGameCacheRefreshStatus(placeId) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_game_cache_refresh_status", {placeId: parseInt(placeId, 10)},
			function(data) {
				resolve(data)
			}
		)
	})
}

function upsertGameCacheFromClient(placeId, gameData) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_upsert_game_cache_from_client", {placeId: parseInt(placeId, 10), game: gameData},
			function(data) {
				resolve(data)
			}
		)
	})
}

function parseGameCacheInteger(value, min, max) {
	if (value == null || value === "") {
		return null
	}
	var parsed = parseInt(value, 10)
	if (!Number.isFinite(parsed)) {
		return null
	}
	if (Number.isFinite(min) && parsed < min) {
		return null
	}
	if (Number.isFinite(max) && parsed > max) {
		return null
	}
	return parsed
}

function normalizeGameCacheText(value, maxLength, allowEmpty) {
	if (value == null) {
		return allowEmpty ? "" : null
	}
	var normalized = stripTags(String(value))
	normalized = normalized.replace(/[\u0000-\u001F\u007F]/g, " ")
	normalized = normalized.replace(/\s+/g, " ").trim()
	if (normalized.length === 0) {
		return allowEmpty ? "" : null
	}
	if (Number.isFinite(maxLength) && maxLength > 0 && normalized.length > maxLength) {
		normalized = normalized.slice(0, maxLength)
	}
	return normalized
}

function extractGameCacheVotesRow(universeId, votesResponse) {
	var normalizedUniverseId = parseGameCacheInteger(universeId, 1, GAME_CACHE_MAX_ID, false)
	if (normalizedUniverseId == null) {
		return null
	}
	if (votesResponse == null || typeof votesResponse !== "object" || !Array.isArray(votesResponse.data)) {
		return null
	}
	for (var i = 0; i < votesResponse.data.length; i++) {
		var row = votesResponse.data[i]
		if (row == null || typeof row !== "object") {
			continue
		}
		var rowId = parseGameCacheInteger(row.id, 1, GAME_CACHE_MAX_ID, false)
		if (rowId === normalizedUniverseId) {
			return row
		}
	}
	for (var j = 0; j < votesResponse.data.length; j++) {
		var fallbackRow = votesResponse.data[j]
		if (fallbackRow != null && typeof fallbackRow === "object") {
			return fallbackRow
		}
	}
	return null
}

function normalizeGameCacheGamePayload(placeId, gameData) {
	if (gameData == null || typeof gameData !== "object") {
		return null
	}
	var normalizedPlaceId = parseGameCacheInteger(placeId, 1, GAME_CACHE_MAX_ID, false)
	if (normalizedPlaceId == null) {
		return null
	}
	var universeId = parseGameCacheInteger(gameData.id, 1, GAME_CACHE_MAX_ID, false)
	if (universeId == null) {
		return null
	}
	var rootPlaceId = parseGameCacheInteger(gameData.rootPlaceId, 1, GAME_CACHE_MAX_ID, true)
	if (rootPlaceId == null) {
		rootPlaceId = normalizedPlaceId
	}
	var creator = gameData.creator != null && typeof gameData.creator === "object" ? gameData.creator : {}
	var creatorId = parseGameCacheInteger(
		gameData.creatorId != null ? gameData.creatorId : creator.id,
		0,
		GAME_CACHE_MAX_ID,
		true
	)
	var playing = parseGameCacheInteger(gameData.playing, 0, 1000000000, true)
	var visits = parseGameCacheInteger(gameData.visits, 0, GAME_CACHE_MAX_ID, true)
	var favoritedCount = parseGameCacheInteger(gameData.favoritedCount, 0, GAME_CACHE_MAX_ID, true)
	return {
		id: universeId,
		rootPlaceId: rootPlaceId,
		creatorId: creatorId == null ? 0 : creatorId,
		genre: normalizeGameCacheText(gameData.genre, 80, true),
		genre_l1: normalizeGameCacheText(gameData.genre_l1, 80, true),
		genre_l2: normalizeGameCacheText(gameData.genre_l2, 80, true),
		untranslated_genre_l1: normalizeGameCacheText(gameData.untranslated_genre_l1, 80, true),
		playing: playing == null ? 0 : playing,
		visits: visits == null ? 0 : visits,
		favoritedCount: favoritedCount == null ? 0 : favoritedCount
	}
}

function mergeGameCacheVotePayload(gamePayload, voteRow) {
	if (gamePayload == null || typeof gamePayload !== "object" || voteRow == null || typeof voteRow !== "object") {
		return gamePayload
	}
	var upVotes = parseGameCacheInteger(voteRow.upVotes, 0, GAME_CACHE_MAX_ID, true)
	var downVotes = parseGameCacheInteger(voteRow.downVotes, 0, GAME_CACHE_MAX_ID, true)
	if (upVotes != null || downVotes != null) {
		gamePayload.upVotes = upVotes == null ? 0 : upVotes
		gamePayload.downVotes = downVotes == null ? 0 : downVotes
	}
	return gamePayload
}

async function refreshGameCacheFromClient(placeId, fallbackUniverseId, fallbackGameData) {
	var normalizedPlaceId = parseGameCacheInteger(placeId, 1, GAME_CACHE_MAX_ID, false)
	if (normalizedPlaceId == null) {
		return
	}
	var inflightKey = String(normalizedPlaceId)
	if (gameCacheRefreshAttemptedByPlace.hasOwnProperty(inflightKey)) {
		return
	}
	if (gameCacheRefreshInflightByPlace.hasOwnProperty(inflightKey)) {
		return await gameCacheRefreshInflightByPlace[inflightKey]
	}
	var now = Date.now()
	var lastAttemptAt = gameCacheRefreshLastAttemptAtByPlace[inflightKey]
	if (Number.isFinite(lastAttemptAt) && now - lastAttemptAt < GAME_CACHE_REFRESH_RETRY_WINDOW_MS) {
		return
	}
	gameCacheRefreshLastAttemptAtByPlace[inflightKey] = now
	var refreshPromise = (async function() {
		gameCacheRefreshAttemptedByPlace[inflightKey] = true
		var refreshStatus = await fetchGameCacheRefreshStatus(normalizedPlaceId)
		if (
			refreshStatus == null ||
			typeof refreshStatus !== "object" ||
			refreshStatus.needsRefresh !== true
		) {
			return
		}
		var universeId = parseGameCacheInteger(fallbackUniverseId, 1, GAME_CACHE_MAX_ID, true)
		if (universeId == null) {
			universeId = parseGameCacheInteger(refreshStatus.universeId, 1, GAME_CACHE_MAX_ID, true)
		}
		var gamePayload = normalizeGameCacheGamePayload(normalizedPlaceId, fallbackGameData)
		if (gamePayload == null && universeId != null) {
			var gameInfoResponse = await fetchGameInfoWithBackoff(universeId)
			if (
				gameInfoResponse != null &&
				typeof gameInfoResponse === "object" &&
				Array.isArray(gameInfoResponse.data) &&
				gameInfoResponse.data.length > 0
			) {
				gamePayload = normalizeGameCacheGamePayload(normalizedPlaceId, gameInfoResponse.data[0])
			}
		}
		if (gamePayload == null && universeId == null) {
			var placeInfoResponse = await fetchPlaceInfoWithBackoff(normalizedPlaceId)
			if (
				Array.isArray(placeInfoResponse) &&
				placeInfoResponse.length > 0 &&
				placeInfoResponse[0] != null &&
				typeof placeInfoResponse[0] === "object"
			) {
				universeId = parseGameCacheInteger(placeInfoResponse[0].universeId, 1, GAME_CACHE_MAX_ID, true)
			}
			if (universeId != null) {
				var resolvedGameInfoResponse = await fetchGameInfoWithBackoff(universeId)
				if (
					resolvedGameInfoResponse != null &&
					typeof resolvedGameInfoResponse === "object" &&
					Array.isArray(resolvedGameInfoResponse.data) &&
					resolvedGameInfoResponse.data.length > 0
				) {
					gamePayload = normalizeGameCacheGamePayload(normalizedPlaceId, resolvedGameInfoResponse.data[0])
				}
			}
		}
			if (gamePayload == null) {
				return
			}
			var normalizedPlaying = parseGameCacheInteger(gamePayload.playing, 0, 1000000000, true)
			if (normalizedPlaying == null || normalizedPlaying < GAME_CACHE_MIN_PLAYING_FOR_UPSERT) {
				return
			}
			gamePayload.playing = normalizedPlaying
			var votesResponse = null
			try {
				votesResponse = await fetchVotesWithBackoff(gamePayload.id)
		} catch (_) { catchAndLog("ERR-PG-5102", "refresh_game_cache_votes")(_) }
		var voteRow = extractGameCacheVotesRow(gamePayload.id, votesResponse)
		if (voteRow != null) {
			gamePayload = mergeGameCacheVotePayload(gamePayload, voteRow)
		}
		await upsertGameCacheFromClient(normalizedPlaceId, gamePayload)
	})()
		.catch(catchAndLog('ERR-PG-5030', 'refreshGameCacheFromClient'))
		.finally(function() {
			delete gameCacheRefreshInflightByPlace[inflightKey]
		})
	gameCacheRefreshInflightByPlace[inflightKey] = refreshPromise
	return await refreshPromise
}

async function fetchRandomServer(placeId) {
	var normalizedPlaceId = parseInt(placeId, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return {joined: false, regionHit: null, error: "invalid_place_id"}
	}
	return new Promise(function(resolve) {
		chrome.runtime.sendMessage({greeting: "RandomServer", placeId: normalizedPlaceId}, function(data) {
			resolve(data)
		})
	})
}

function normalizeRandomServerPayload(randomServerPayload) {
	if (randomServerPayload == null) {
		return null
	}
	var normalizedId = ""
	if (typeof randomServerPayload === "string") {
		normalizedId = sanitizeServerId(randomServerPayload)
	} else if (typeof randomServerPayload === "object") {
		normalizedId =
			sanitizeServerId(randomServerPayload.id) ||
			sanitizeServerId(randomServerPayload.server) ||
			sanitizeServerId(randomServerPayload.serverId) ||
			sanitizeServerId(randomServerPayload.jobId);
	}
	return normalizedId.length > 0 ? { id: normalizedId } : null
}

function closeRandomServerModal() {
	var modalContainer = document.getElementById('randomGameModalContainer')
	if (modalContainer != null) {
		modalContainer.remove()
	}
}

function fetchThumbnailBatch(batch) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "PostValidatedURL", url:"https://thumbnails.roblox.com/v1/batch", jsonData: JSON.stringify(batch)}, 
			function(data) {
				resolve(data)
			})
	})
}

function loadPlayerThumbnails(userIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + userIds.join() + "&size=420x420&format=Png&isCircular=false"}, 
			function(data) {
				if (data == null || !Array.isArray(data.data)) {
					resolve()
					return
				}
				for (var i = 0; i < data.data.length; i++) {
					var thumbnail = data.data[i]
					var safeImageUrl = thumbnail == null ? null : roproApiAdapter.getSafeImageUrl(thumbnail.imageUrl)
					if (safeImageUrl != null) {
						$('.ropro-player-thumbnail-' + parseInt(thumbnail.targetId, 10)).attr("src", safeImageUrl)
					}
				}
				resolve()
			}
		)
	})
}
