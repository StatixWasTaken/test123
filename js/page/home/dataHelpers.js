
function fetchMostPlayed(time) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_most_played_universe", {time: time}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchUniverseDetails(universeIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://games.roblox.com/v1/games?universeIds=" + universeIds.join(",")}, 
			function(data) {
					resolve(data)
			})
	})
}

function fetchGameIcons(universeIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://thumbnails.roblox.com/v1/games/icons?universeIds=" + universeIds.join(",") + "&size=150x150&format=Png&isCircular=false"}, 
			function(data) {
					resolve(data)
			})
	})
}

function normalizeRobloxDataRows(payload) {
	if (payload != null && typeof payload == "object" && Array.isArray(payload.data)) {
		return payload.data
	}
	if (Array.isArray(payload)) {
		return payload
	}
	return []
}

function checkVerification() {
  return roproApiAdapter.checkVerification();
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function getLocalStorage(key) {
  return roproApiAdapter.getLocalStorage(key);
}

function setLocalStorage(key, value) {
  return roproApiAdapter.setLocalStorage(key, value);
}

function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

function setStorage(key, value) {
  return roproApiAdapter.setStorage(key, value);
}


function formatTime(time) {
    var isHours = time >= 60;
    var count = isHours ? Math.floor(time / 60) : time;
    var suffix = isHours ? " hour" : " minute"
    if (count != 1) {
        suffix += "s"
    }
    return count + suffix
}

function stripTags(s) {
	return roproApiAdapter.stripTags(s);
}

function addGame(name, id, url, thumbnail, time) {
    var safeGameUrl = "https://www.roblox.com/games/0"
    if (typeof roproApiAdapter != "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeRobloxGameUrl === "function") {
        safeGameUrl = roproApiAdapter.getSafeRobloxGameUrl(url) || safeGameUrl
    }

    var safeThumbnailUrl = chrome.runtime.getURL('/images/empty.png')
    if (typeof roproApiAdapter != "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeImageUrl === "function") {
        safeThumbnailUrl = roproApiAdapter.getSafeImageUrl(thumbnail) || safeThumbnailUrl
    }

    gameHTML = `<div class="game-card-container"><a class="game-card-link" href="${safeGameUrl}" id="${parseInt(id)}">
    <div class="game-card-thumb-container" style="width:117px;height:117px;"><div style="width:117px;height:117px;" class="game-card-thumb">
    <span class="thumbnail-2d-container"><img style="width:117px;height:117px;" class="game-card-thumb" src="${safeThumbnailUrl}" alt="${stripTags(name)}" title="${stripTags(name)}"></span>
    </div></div><div style="margin-top:4px;font-size:14px;padding:0px;text-overflow: ellipsis;white-space: nowrap;" class="game-card-name game-name-title" title="${stripTags(name)}">${stripTags(name)}</div><div style="margin-top:-2px;" class="game-card-info">
    <span class="ropro-clock-icon" aria-hidden="true"></span><span style="margin-left:2px;padding:0px;font-size:12.5px;" class="info-label vote-percentage-label ropro-game-card-playtime-label"></span>
    </div></a></div>`
    li = document.createElement('li')
    li.setAttribute("style", "height:195px;width:130px;")
    li.setAttribute("class", "list-item game-card game-tile")
    li.setAttribute("title", stripTags(name))
    // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
    li.innerHTML = gameHTML;
    var playtimeLabel = li.querySelector('.ropro-game-card-playtime-label');
    if (playtimeLabel) {
        playtimeLabel.textContent = formatTime(time)
        var playtimeTitle = "Played for " + parseInt(time) + " minutes"
        playtimeLabel.setAttribute("title", playtimeTitle)
    }
    document.getElementById("mostPlayedContainer").appendChild(li)
    return li
}
