
function buildRoProLoader(options) {
	return roproApiAdapter.buildBrandedLoaderHtml(options)
}

function sanitizeServerId(serverId) {
	var normalizedServerId = typeof serverId === "string" ? serverId : String(serverId || "")
	return normalizedServerId.replace(/[^0-9a-z-]/gi, "")
}

function sanitizeServerJoinParams(placeId, serverId) {
	var normalizedPlaceId = parseInt(placeId, 10)
	var normalizedServerId = sanitizeServerId(serverId)
	if (!Number.isFinite(normalizedPlaceId)) {
		normalizedPlaceId = parseInt(globalGameId, 10)
	}
	return Number.isFinite(normalizedPlaceId) && normalizedPlaceId > 0 && normalizedServerId.length > 0 ? {
		placeId: normalizedPlaceId,
		serverId: normalizedServerId
	} : null
}

function joinRobloxGameServer(placeId, serverId) {
	var joinParams = sanitizeServerJoinParams(placeId, serverId)
	if (joinParams == null) {
		return
	}
	document.dispatchEvent(new CustomEvent('ropro-join-server', {
		detail: { placeId: joinParams.placeId, serverId: joinParams.serverId }
	}))
}

var recentServerRejoinJoinTimeout = null

function isRecentServerRejoinJoinButton(joinButton) {
	if (
		joinButton == null ||
		typeof joinButton.getAttribute !== "function" ||
		typeof joinButton.closest !== "function"
	) {
		return false
	}
	if (joinButton.getAttribute('data-ropro-recent-rejoin') !== "true") {
		return false
	}
	return joinButton.closest('#rbx-recent-server-box') != null
}

function closeRecentServerRejoinModal(cancelPendingJoin) {
	var modalContainer = document.getElementById('recentServerRejoinModalContainer')
	if (modalContainer != null) {
		modalContainer.remove()
	}
	if (cancelPendingJoin === true && recentServerRejoinJoinTimeout != null) {
		clearTimeout(recentServerRejoinJoinTimeout)
		recentServerRejoinJoinTimeout = null
	}
}

function buildRoProServerModal(host, containerId) {
	if (host == null) {
		return null
	}
	var container = document.createElement('div')
	container.id = containerId
	var overlay = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	overlay.innerHTML = randomServerOverlayHTML;
	var modal = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	modal.innerHTML = randomServerModalHTML;
	container.appendChild(overlay)
	container.appendChild(modal)
	host.appendChild(container)
	return { container: container, modal: modal }
}

function showRecentServerRejoinModal() {
	var outer = document.getElementById('rbx-body')
	if (outer == null) {
		outer = document.body
	}
	if (outer == null) {
		return
	}
	closeRecentServerRejoinModal(false)
	var rejoinModal = buildRoProServerModal(outer, "recentServerRejoinModalContainer")
	var modalcontainer = rejoinModal.container
	var statusTextNode = rejoinModal.modal.getElementsByClassName('random-server-status-text')[0]
	if (statusTextNode != null) {
		statusTextNode.textContent = "Rejoining your recent server..."
	}
	var closeButton = modalcontainer.getElementsByClassName('close')[0]
	if (closeButton != null) {
		closeButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'mostRecentServer',
				element: 'recent_server_rejoin_modal_close',
				tag: 'BUTTON',
				text: 'Close',
				page: location.pathname
			});
			closeRecentServerRejoinModal(true)
		})
	}
}

function queueRecentServerRejoinJoin(placeId, serverId) {
	var joinParams = sanitizeServerJoinParams(placeId, serverId)
	if (joinParams == null) {
		return
	}
	if (recentServerRejoinJoinTimeout != null) {
		clearTimeout(recentServerRejoinJoinTimeout)
		recentServerRejoinJoinTimeout = null
	}
	showRecentServerRejoinModal()
	recentServerRejoinJoinTimeout = setTimeout(function() {
		recentServerRejoinJoinTimeout = null
		closeRecentServerRejoinModal(false)
		joinRobloxGameServer(joinParams.placeId, joinParams.serverId, true)
	}, 450)
}

function bindGameServerJoinDelegatedListener() {
	if (typeof bindGameServerJoinDelegatedListener.bound === "boolean" && bindGameServerJoinDelegatedListener.bound === true) {
		return
	}
	document.addEventListener('click', function(event) {
		if (event.target == null || typeof event.target.closest !== "function") {
			return
		}
		var joinButton = event.target.closest('.rbx-public-game-server-join, .rbx-friends-game-server-join, .ropro-game-server-join')
		if (joinButton == null) {
			return
		}
		var row = joinButton.closest('.rbx-public-game-server-item, .rbx-friends-game-server-item, .rbx-private-game-server-item')
		var placeId = joinButton.getAttribute('data-placeid')
		var serverId = joinButton.getAttribute('data-serverid')
		if (serverId == null) {
			serverId = joinButton.getAttribute('data-gameid')
		}
		if (serverId == null && row != null) {
			serverId = row.getAttribute('data-gameid')
			if (placeId == null) {
				placeId = row.getAttribute('data-placeid')
			}
		}
		if (serverId == null) {
			return
		}
		if (isRecentServerRejoinJoinButton(joinButton)) {
			event.preventDefault()
			event.stopPropagation()
			queueRecentServerRejoinJoin(placeId, serverId)
			return
		}
		event.preventDefault()
		event.stopPropagation()
		joinRobloxGameServer(placeId, serverId, true)
	}, true)
	bindGameServerJoinDelegatedListener.bound = true
}

var joinServerScript = document.createElement('script');
joinServerScript.src = chrome.runtime.getURL('/js/page/joinServer.js');
(document.head||document.documentElement).appendChild(joinServerScript);
joinServerScript.onload = function() {
    joinServerScript.remove();
}

var fetchAngular = document.createElement('script');
fetchAngular.src = chrome.runtime.getURL('/js/page/fetchServers.js');
(document.head||document.documentElement).appendChild(fetchAngular);
fetchAngular.onload = function() {
    fetchAngular.remove();
}

var theme = "dark"
if ($('.light-theme').length > 0) {
    var theme = "light"
}

var serverFiltersDismissListenersBound = false
var serverFiltersHeaderLayoutBound = false

var serverFiltersChipLabelHTML = `<span class="server-filters-chip-label" style="overflow:visible;display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap;text-indent:0;font-size:13px;line-height:1.2;"><img class="server-filters-mini-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" style="width:14px;height:14px;margin-left:0px;" alt="RoPro"><span class="server-filters-chip-text" style="display:inline !important;visibility:visible !important;opacity:1 !important;text-indent:0 !important;font-size:13px !important;line-height:1.2 !important;">RoPro Server Filters</span><img class="server-filters-icon" src="${chrome.runtime.getURL('/images/serverfilters.png')}" style="width:18px;filter:invert(1);" alt="Filters"></span>`

serverFiltersHTML = `<div id="roproServerFiltersButton" class="input-group-btn ropro-server-filters-header-control"><span id="serverFilters" class="rbx-selection-label ng-binding ropro-server-filters-header-label">RoPro Filters</span><div id="serverFiltersDropdown" class="server-filters-dropdown input-group-btn group-dropdown ropro-server-filters-chip-trigger ropro-server-filters-chip-icon-only" role="button" tabindex="0" aria-expanded="false" aria-label="Open RoPro server filters">
${serverFiltersChipLabelHTML}
</div>
	<div id="regionSelectorButton" class="server-filter-option ropro-region-chip-peer" data-filter-key="region_selector" aria-label="Your preferred server city — click to change" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Your preferred server city (Plus/Rex). Applies across all games. Random Server prefers this pick; if a game has no servers in your preferred city, it joins the closest city with servers. Click to change.</span></div>
		<p class="region-selector-label" style="display:inline-block;">Location: Not set</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Server_Region2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"><button type="button" id="ropro-clear-region-button" class="ropro-clear-region-chip" aria-label="Clear location selection" title="Clear location selection" style="display:none;">×</button></div>
			<div style="position: absolute; width: 232px; height: auto; right: 0px; top: 32px; z-index: 1000; border-radius: 12px; background-color: rgb(30, 32, 34); display: none;" class="server-filters-dropdown-box ropro-server-filters-dropdown" id="serverFiltersDropdownBox">
	<div class="server-filters-dropdown-header">
		<div class="server-filters-dropdown-title"><img class="server-filters-header-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" alt="RoPro"><span>RoPro Filters</span></div>
		<button type="button" id="serverFiltersCloseButton" class="server-filters-close-button" aria-label="Close RoPro server filters">×</button>
	</div>
	<div class="server-filters-dropdown-body">
	<div class="server-filter-option" id="oldestServerButton" data-filter-key="oldest_servers" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Show the longest-running servers first.</span></div>
		<p style="display:inline-block;">Oldest servers</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Oldest_Server_2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<div class="server-filter-option" id="newestServerButton" data-filter-key="newest_servers" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Show the most recently spawned servers first.</span></div>
		<p style="display:inline-block;">Newest servers</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Newest_Server.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<div class="server-filter-option" id="maxPlayersButton" data-filter-key="max_players" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Show servers at or below a selected player count.</div>
		<p style="display:inline-block;">Maximum Players</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Player_Count.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);">
		<div id="playerCountSelector" style="display:none;position:absolute;left: -218px;top:-75px;width:220px;height:auto;z-index:1000;background-color:#1E2022;border-radius:5px;padding:10px;">
			<div style="text-align:center;margin-bottom:0px;">
				<h3 style="padding-bottom:0px!important;font-size:15px;">Select Maximum Players</h3>
				<p style="display:none;width:200px;height:auto;font-size:12px;word-break: break-word;overflow-wrap: break-word;white-space: pre-wrap;">RoPro will filter out servers above this player count</p>
				<div style="background-color:#393B3D;height:276px;width:200px;margin-top:8px;border-radius:5px;padding-top:0.5px;overflow-y:scroll;overflow-x:hidden;" id="maxPlayersList" class="max-players-list">
				</div>
			</div>
		</div>
		</div>
	<div class="server-filter-option" id="minPlayersButton" data-filter-key="min_players" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Show servers at or above a selected player count.</div>
		<p style="display:inline-block;">Minimum Players</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Player_Count.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);">
		<div id="playerCountMoreSelector" style="display:none;position:absolute;left: -218px;top:-75px;width:220px;height:auto;z-index:1000;background-color:#1E2022;border-radius:5px;padding:10px;">
			<div style="text-align:center;margin-bottom:0px;">
				<h3 style="padding-bottom:0px!important;font-size:15px;">Select Minimum Players</h3>
				<p style="display:none;width:200px;height:auto;font-size:12px;word-break: break-word;overflow-wrap: break-word;white-space: pre-wrap;">RoPro will filter out servers below this player count</p>
				<div style="background-color:#393B3D;height:276px;width:200px;margin-top:8px;border-radius:5px;padding-top:0.5px;overflow-y:scroll;overflow-x:hidden;" id="minPlayersList" class="max-players-list">
				</div>
			</div>
		</div>
		</div>
	<div class="server-filter-option" id="randomShuffleButton" data-filter-key="random_shuffle" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Display servers in a completely random order.</div>
		<p style="display:inline-block;">Random Shuffle</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Random_Shuffle.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<!--<div class="server-filter-option" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;">Subscribers Only</div>Filter servers by the update version of this experience when they were launched.</div>
		<p style="display:inline-block;">Server Version</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Server_Version2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>-->
</div>
	</div>
         </div>`
serverFiltersMiniHTML = `<div id="roproServerFiltersMiniButton" class="ropro-server-filters-tab-chip"><div id="serverFiltersDropdownMini" class="ropro-server-filters-mini-toggle" role="button" tabindex="0" aria-expanded="false" aria-label="Open RoPro server filters">
${serverFiltersChipLabelHTML}
</div>
	<div id="regionSelectorButtonMini" class="server-filter-option ropro-region-chip-peer" data-filter-key="region_selector" aria-label="Your preferred server city — click to change" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Your preferred server city (Plus/Rex). Applies across all games. Random Server prefers this pick; if a game has no servers in your preferred city, it joins the closest city with servers. Click to change.</span></div>
		<p class="region-selector-label" style="display:inline-block;">Location: Not set</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Server_Region2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"><button type="button" id="ropro-clear-region-button-mini" class="ropro-clear-region-chip" aria-label="Clear location selection" title="Clear location selection" style="display:none;">×</button></div>
			<div style="position: absolute; width: 232px; height: auto; right: -4px; top: 34px; z-index: 1000; border-radius: 12px; background-color: rgb(30, 32, 34); display: none;" class="server-filters-dropdown-box ropro-server-filters-dropdown" id="serverFiltersDropdownBoxMini">
	<div class="server-filters-dropdown-header">
		<div class="server-filters-dropdown-title"><img class="server-filters-header-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" alt="RoPro"><span>RoPro Filters</span></div>
		<button type="button" id="serverFiltersCloseButtonMini" class="server-filters-close-button" aria-label="Close RoPro server filters">×</button>
	</div>
	<div class="server-filters-dropdown-body">
	<div class="server-filter-option" id="oldestServerButtonMini" data-filter-key="oldest_servers" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Show the longest-running servers first.</span></div>
		<p style="display:inline-block;">Oldest servers</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Oldest_Server_2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<div class="server-filter-option" id="newestServerButtonMini" data-filter-key="newest_servers" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div class="ropro-subscriber-only-label" style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;"><span>Subscribers Only</span></div><span>Show the most recently spawned servers first.</span></div>
		<p style="display:inline-block;">Newest servers</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Newest_Server.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<div class="server-filter-option" id="maxPlayersButtonMini" data-filter-key="max_players" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Show servers at or below a selected player count.</div>
		<p style="display:inline-block;">Maximum Players</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Player_Count.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);">
		<div id="playerCountSelector" style="display:none;position:absolute;left: -218px;top:-75px;width:220px;height:auto;z-index:1000;background-color:#1E2022;border-radius:5px;padding:10px;">
			<div style="text-align:center;margin-bottom:0px;">
				<h3 style="padding-bottom:0px!important;font-size:15px;">Select Maximum Players</h3>
				<p style="display:none;width:200px;height:auto;font-size:12px;word-break: break-word;overflow-wrap: break-word;white-space: pre-wrap;">RoPro will filter out servers above this player count</p>
				<div style="background-color:#393B3D;height:276px;width:200px;margin-top:8px;border-radius:5px;padding-top:0.5px;overflow-y:scroll;overflow-x:hidden;" id="maxPlayersListMini" class="max-players-list">
				</div>
			</div>
		</div>
		</div>
	<div class="server-filter-option" id="minPlayersButtonMini" data-filter-key="min_players" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Show servers at or above a selected player count.</div>
		<p style="display:inline-block;">Minimum Players</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Player_Count.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);">
		<div id="playerCountMoreSelector" style="display:none;position:absolute;left: -218px;top:-75px;width:220px;height:auto;z-index:1000;background-color:#1E2022;border-radius:5px;padding:10px;">
			<div style="text-align:center;margin-bottom:0px;">
				<h3 style="padding-bottom:0px!important;font-size:15px;">Select Minimum Players</h3>
				<p style="display:none;width:200px;height:auto;font-size:12px;word-break: break-word;overflow-wrap: break-word;white-space: pre-wrap;">RoPro will filter out servers below this player count</p>
				<div style="background-color:#393B3D;height:276px;width:200px;margin-top:8px;border-radius:5px;padding-top:0.5px;overflow-y:scroll;overflow-x:hidden;" id="minPlayersListMini" class="max-players-list">
				</div>
			</div>
		</div>
		</div>
	<div class="server-filter-option" id="randomShuffleButtonMini" data-filter-key="random_shuffle" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip">Display servers in a completely random order.</div>
		<p style="display:inline-block;">Random Shuffle</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Random_Shuffle.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>
	<!--<div class="server-filter-option" id="serverVersionButtonMini" style="width:190px;height:30px;background-color:#393B3D;margin:5px;border-radius:5px;padding:3px;">
		<div style="display:none;position:absolute;top:-10px;left:200px;width:auto;inline-size:200px;;height:auto;background-color:#191B1D;color:white;padding:5px;border-radius:5px;white-space: pre-wrap;font-size:14px;" class="filter-tooltip"><div style="font-weight:800;text-decoration:underline;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:15px;margin-right:5px;margin-top:-2.7px;">Subscribers Only</div>Filter servers by the update version of this experience when they were launched.</div>
		<p style="display:inline-block;">Server Version</p><img class="server-filter-img" src="${chrome.runtime.getURL('/images/Server_Version2.svg')}" style="float:right;width:30px;margin-top:-2.5px;margin-right:2px;filter:invert(0.8);"></div>-->
</div>
	</div>
         </div>`
searchBarHTML = `<div id="searchServerMain" style="margin-top:5px;margin-bottom:25px;height:45px;position:relative;">
					<div style="float:left;width:400px;margin-left:5px;margin-bottom:10px;" class="input-group">
					<form><input autofocus="" id="searchServer" class="form-control input-field" type="text" placeholder="Enter Exact Username..." maxlength="120" autocomplete="off" value="">
					<div style="font-size:12px;color:red;" id="serverSearchError"></div>
					<div style="font-size:12px;color:green;" id="serverSearchSuccess"></div>
					</form>
					<div class="input-group-btn"><button style="margin:0px;margin-left:2px;" class="input-addon-btn" type="submit">
					<span class="icon-nav-search"></span>
					</button></div></div>
					<span id="searchServerButton" style="padding:10px;margin-bottom:10px;float-left;" class="btn-secondary-md btn-more rbx-private-server-create-button">Search</span>
					</div>`
gameRankHTML = `<div id="gameRankDiv" style="z-index:1000;position:absolute;margin-bottom:6px;visibility:initial;bottom:-10px;left:5px;"><div style="margin-left:2px;width:155px;height:24px;background-color:#0084DD;border-radius:150px;"><img style="left:0px;top:0px;position:absolute;margin-right:5px;" src="${chrome.runtime.getURL('/images/value_icon_medium.png')}" height="24px"><h5 id="valueAmount" style="font-size:15px;position:absolute;right:5px;top:-2px;width:100%;text-align:right;">Rank Today: #4</h5></div></div>`
mostRecentServerHTML = `<div id="roproMostRecentServerContainer" class="stack" data-showshutdown="false"><div class="container-header"><h3 style="display:inline-flex;align-items:center;gap:6px;"><span>My Recent Server</span><img src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" style="width:20px;height:20px;" alt="" aria-hidden="true"></h3></div><ul style="padding:0px;margin-top:20px;border-radius:8px;" id="rbx-recent-server-box" class="section rbx-friends-game-server-item-container stack-list section-content-off"><p class="no-servers-message">No Recent Server Found.</p></ul><div class="rbx-friends-running-games-footer"></div><div class="rbx-friends-game-server-template"><li class="stack-row rbx-friends-game-server-item"><div class="section-header"><div class="link-menu rbx-friends-game-server-menu"></div></div><div class="section-left rbx-friends-game-server-details"><div class="text-info rbx-game-status rbx-friends-game-server-status"></div><div class="rbx-friends-game-server-alert"><span class="icon-remove"></span><span>Slow Game</span></div><a class="btn-full-width btn-control-xs rbx-friends-game-server-join" href="#" data-placeid="">Join</a></div><div class="section-right rbx-friends-game-server-players"></div></li></div></div>`
randomServerHTML = `<button type="button" style="width:66px;min-width:66px;margin-left:3px;position:relative;" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width random-server-button"><div class="random-server-tooltip" style="position:absolute;bottom:calc(100% + 6px);right:0;width:max-content;max-width:min(320px,60vw);background-color:#191B1D;color:white;font-size:13px;line-height:1.35;white-space:normal;overflow-wrap:anywhere;padding:5px 8px;border-radius:5px;z-index:10000;display:none;text-align:center;">Random Server</div><span style="filter:invert(1);background-image:url(${chrome.runtime.getURL('/images/random_server.svg')});background-size: 36px 36px;" class="icon-common-play"></span></button>`
randomServerOverlayHTML = `<div id="simplemodal-overlay" class="simplemodal-overlay" style="background-color: rgb(0, 0, 0); opacity: 0.8; height: 100%; width: 100%; position: fixed; left: 0px; top: 0px; z-index: 1041;"></div>`
randomServerModalHTML = `<div id="simplemodal-container" class="simplemodal-container" style="position: fixed; z-index: 1042; height: 231px; width: 400px;  left: calc(50% - 200px); top: calc(50% - 115.5px);"><a class="modalCloseImg simplemodal-close" title="Close"></a><div tabindex="-1" class="simplemodal-wrap" style="height: 100%; outline: 0px; width: 100%; overflow: visible;"><div id="modal-confirmation" class="modal-confirmation noImage protocolhandler-are-you-installed-modal simplemodal-data" data-modal-type="confirmation" style="display: block;"><div id="modal-dialog" class="modal-dialog"><div class="modal-content"><div class="modal-header"><button type="button" class="close" data-dismiss="modal"> <span aria-hidden="true"><span class="icon-close"></span></span><span class="sr-only">Close</span> </button><h5 class="modal-title"></h5></div><div class="modal-body"><div class="modal-top-body"><div class="modal-message"><img style="filter: drop-shadow(rgb(57,59,61) 2px 2px 2px);" src="${chrome.runtime.getURL('/images/ropro_logo.png')}" width="150" alt="R"><p class="random-server-status-text">Searching for a random server...</p></div><div class="modal-image-container roblox-item-image" data-image-size="medium" data-no-overlays="" data-no-click=""><img class="modal-thumb" alt="generic image"></div><div class="modal-checkbox checkbox" style="display: none;"><input id="modal-checkbox-input" type="checkbox"> <label for="modal-checkbox-input"></label></div></div><div style="display:none;" class="modal-btns"><a href="" id="confirm-btn" class="btn-primary-md">Download Studio</a> <a href="" id="decline-btn" class="btn-control-md" style="display: none;">No</a></div><div style="display:block;" class="loading modal-processing"><img class="loading-default" src="https://images.rbxcdn.com/4bed93c91f909002b1f17f05c0ce13d1.gif" alt="Processing..."></div></div><div class="modal-footer text-footer" style="display: block;"></div></div></div></div></div></div>`
