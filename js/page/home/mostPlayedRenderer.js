
function getDaysSince(date) {
    now = new Date().getTime()
    return Math.floor(Math.abs((date - now) / (24 * 60 * 60 * 1000)))
}

var page = 0
var pages = [[]]
var mostPlayedRenderToken = 0
var mostPlayedRemountPending = false

var ROPRO_MOST_PLAYED_MAX_MANUAL_RETRIES = 1
var mostPlayedManualRetries = 0
var mostPlayedInFlightCount = 0

var MOST_PLAYED_EMPTY_LINES = [
	"No playtime info available yet for your user.",
	"RoPro will show your most played experiences here."
]
var MOST_PLAYED_ERROR_LINES = [
	"Couldn't load your playtime.",
	"Your saved playtime is safe."
]

function renderPlaytimeLabel(labelEl, line1, line2, onRetry) {
	labelEl.textContent = ""
	var box = document.createElement("div")
	box.style.zIndex = "1"
	var first = document.createElement("span")
	first.textContent = line1
	box.appendChild(first)
	box.appendChild(document.createElement("br"))
	var second = document.createElement("span")
	second.textContent = line2
	if (typeof onRetry === "function") {
		second.setAttribute("role", "button")
		second.setAttribute("tabindex", "0")
		second.style.cursor = "pointer"
		second.style.textDecoration = "underline"
		var retry = function (event) {
			if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") {
				return
			}
			event.preventDefault()
			onRetry()
		}
		second.addEventListener("click", retry)
		second.addEventListener("keydown", retry)
	}
	box.appendChild(second)
	labelEl.appendChild(box)
	labelEl.style.display = "block"
}

function clearPlaytimeLabel() {
	var labelEl = document.getElementById("emptyPlaytimeLabel")
	if (labelEl == null) {
		return
	}
	labelEl.textContent = ""
	labelEl.style.display = "none"
}

function showMostPlayedUnavailable(time, renderToken) {
	var mostPlayedContainer = document.getElementById("mostPlayedContainer")
	if (mostPlayedContainer != null) {
		mostPlayedContainer.textContent = ""
	}
	var emptyPlaytimeLabel = document.getElementById("emptyPlaytimeLabel")
	if (emptyPlaytimeLabel == null) {
		scheduleMostPlayedRemount()
		return
	}
	var canRetry = mostPlayedManualRetries < ROPRO_MOST_PLAYED_MAX_MANUAL_RETRIES
	renderPlaytimeLabel(
		emptyPlaytimeLabel,
		MOST_PLAYED_ERROR_LINES[0],
		canRetry ? "Tap to retry — " + MOST_PLAYED_ERROR_LINES[1] : "Reload the page to try again — " + MOST_PLAYED_ERROR_LINES[1],
		canRetry ? function () {
			if (renderToken !== mostPlayedRenderToken) {
				return
			}
			renderMostPlayed(time, true)
		} : null
	)
}

function isHomeRouteActive() {
	try {
		return verifyPath(url_matches)
	} catch (_) {
		return false
	}
}

function scheduleMostPlayedRemount() {
	if (mostPlayedRemountPending || !isHomeRouteActive()) {
		return
	}
	mostPlayedRemountPending = true
	checkCount = 0
	setTimeout(function() {
		mostPlayedRemountPending = false
		checkLoad()
	}, 100)
}

function ensureMostPlayedRenderSurface(renderToken) {
	if (renderToken !== mostPlayedRenderToken) {
		return false
	}
	if (document.getElementById("mostPlayedContainer") == null) {
		scheduleMostPlayedRemount()
		return false
	}
	return true
}

function setMostPlayedLoadingState() {
	var mostPlayedContainer = document.getElementById("mostPlayedContainer")
	if (mostPlayedContainer == null) {
		scheduleMostPlayedRemount()
		return false
	}
	clearPlaytimeLabel()
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	mostPlayedContainer.innerHTML = mostPlayedLoadingHTML
	return true
}

async function renderMostPlayed(time, isRetry = false) {
	if (isRetry) {
		if (mostPlayedInFlightCount > 0 || mostPlayedManualRetries >= ROPRO_MOST_PLAYED_MAX_MANUAL_RETRIES) {
			return
		}
		mostPlayedManualRetries++
	} else {
		mostPlayedManualRetries = 0
	}
	var renderToken = ++mostPlayedRenderToken
	if (!ensureMostPlayedRenderSurface(renderToken)) {
		return
	}
	clearPlaytimeLabel()
	if (isRetry) {
		setMostPlayedLoadingState()
	}
    if (await fetchSetting("playtimeTracking")) {
		if (!ensureMostPlayedRenderSurface(renderToken)) {
			return
		}
        page = 0
        pages = [[]]
        timePlayed = await getLocalStorage("timePlayed")
		if (!ensureMostPlayedRenderSurface(renderToken)) {
			return
		}
        if (typeof timePlayed == "undefined") {
            timePlayed = {}
        }
        mostPlayedInFlightCount++
        try {
            mostPlayed = await fetchMostPlayed(time)
        } finally {
            mostPlayedInFlightCount--
        }
		if (!ensureMostPlayedRenderSurface(renderToken)) {
			return
		}
        if (!Array.isArray(mostPlayed)) {
            showMostPlayedUnavailable(time, renderToken)
            return
        }
        console.log(mostPlayed)
        for (i = 0; i < mostPlayed.length; i++) {
            game = mostPlayed[i]
            gameId = parseInt(game.id)
            if (gameId in timePlayed) {
                if (getDaysSince(timePlayed[gameId][1]) > time) {
                    timePlayed[gameId][0] = 0
                }
                timePlayed[gameId] = [timePlayed[gameId][0] + game.time_played, new Date().getTime(), true]
            } else {
                timePlayed[gameId] = [game.time_played, new Date().getTime(), true]
            }
        }
        for (key in timePlayed) {
            if (getDaysSince(timePlayed[key][1]) > time) {
                delete timePlayed[key]
            }
        }
        playTimes = Object.keys(timePlayed).filter(function(key) { return timePlayed[key].length == 3 ? true : false }).map(function(key) {
            return [key, timePlayed[key][0]];
        });
        console.log(playTimes)
        playTimes.sort(function(first, second) {
            return second[1] - first[1];
        });
        playTimes = playTimes.slice(0, 24)
		if (!ensureMostPlayedRenderSurface(renderToken)) {
			return
		}
		var emptyPlaytimeLabel = document.getElementById('emptyPlaytimeLabel')
		if (emptyPlaytimeLabel == null) {
			scheduleMostPlayedRemount()
			return
		}
        if (playTimes.length == 0) {
            renderPlaytimeLabel(emptyPlaytimeLabel, MOST_PLAYED_EMPTY_LINES[0], MOST_PLAYED_EMPTY_LINES[1], null)
        } else {
            emptyPlaytimeLabel.style.display = "none"
        }
        universeIds = []
        for (i = 0; i < playTimes.length; i++) {
            universeIds.push(playTimes[i][0])
        }
        gameDetails = []
        gameIcons = []
        if (universeIds.length > 0) {
            gameDetails = await fetchUniverseDetails(universeIds)
            if (!ensureMostPlayedRenderSurface(renderToken)) {
                return
            }
            gameDetails = normalizeRobloxDataRows(gameDetails)
            gameIcons = normalizeRobloxDataRows(await fetchGameIcons(universeIds))
            if (!ensureMostPlayedRenderSurface(renderToken)) {
                return
            }
        }
		var mostPlayedContainer = document.getElementById("mostPlayedContainer")
		if (mostPlayedContainer == null) {
			scheduleMostPlayedRemount()
			return
		}
        mostPlayedContainer.innerHTML = ""
        icons = {}
        for (i = 0; i < gameIcons.length; i++) {
            icons[gameIcons[i].targetId] = gameIcons[i].imageUrl
        }
		var scrollRight = document.getElementById('scrollRight')
		var scrollLeft = document.getElementById('scrollLeft')
		if (scrollRight == null || scrollLeft == null) {
			scheduleMostPlayedRemount()
			return
		}
        if (universeIds.length > 4) {
            scrollRight.style.display = "block";
            scrollLeft.style.display = "block";
            scrollLeft.classList.add("disabled")
            scrollRight.classList.remove("disabled")
        } else {
            scrollRight.style.display = "block";
            scrollLeft.style.display = "block";
        }
        for (i = 0; i < gameDetails.length; i++) {
            game = gameDetails[i]
            if (game == null || !Number.isSafeInteger(game.id) || game.id <= 0 || !Array.isArray(timePlayed[game.id])) {
                continue
            }
            if (pages[pages.length - 1].length >= 4) {
                pages.push([])
            }
            gameCard = addGame(game.name, game.rootPlaceId, "https://www.roblox.com/games/" + game.rootPlaceId, icons[game.id], timePlayed[game.id][0])
            if (pages.length > 1) {
                gameCard.style.display = "none"
            }
            pages[pages.length - 1].push(gameCard)
        }
        console.log(pages)
    } else {
		if (!ensureMostPlayedRenderSurface(renderToken)) {
			return
		}
        enableHTML = `<div style="text-align:center;font-size:14px;margin-top:-3px;"><span style="font-size:12px;margin-top:-8px;">RoPro will keep track of the games you spend the most time playing, and show them here!</span><br><li class="rbx-upgrade-now" style="margin-top:5px;display: inline-block;"><a class="btn-growth-md btn-secondary-md" id="enablePlaytimeTracking">Enable RoPro Playtime Tracking</a></li><p style="margin-top:3px;font-size:10px;">You can toggle this feature in the RoPro Settings.</p></div>`
		var mostPlayedContainer = document.getElementById("mostPlayedContainer")
		if (mostPlayedContainer == null) {
			scheduleMostPlayedRemount()
			return
		}
        // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
        mostPlayedContainer.innerHTML = enableHTML
        document.getElementById('enablePlaytimeTracking').addEventListener('click', async function(){
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'playtimeTracking',
                element: 'enable_playtime_tracking',
                tag: 'BUTTON',
                text: 'Enable Playtime Tracking',
                page: location.pathname
            });
            rpSettings = await getStorage("rpSettings")
            if (!RoProTypeGuards.isPlainObject(rpSettings)) {
                rpSettings = {}
            }
            rpSettings['playtimeTracking'] = true
            await setStorage('rpSettings', rpSettings)
            window.location.reload()
        })
    }
}
