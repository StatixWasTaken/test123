
function fetchPlayTime(gameID, time, offset = 0) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_get_play_time",
			{ universeId: gameID, time: time, offset: offset },
			function (data) {
				resolve(Array.isArray(data) ? data : null)
			})
	})
}

async function getTimePlayed(gameId, timePeriod, offset = 0) {
	playTime = await fetchPlayTime(gameId, timePeriod, offset)
	if (playTime == null) {
		return null
	}
	if (playTime.length > 0) {
		time = playTime[0].time_played
	} else {
		time = 0
	}
	timePlayedCache = await getLocalStorage("timePlayed")
	if (typeof timePlayedCache == "undefined") {
        timePlayedCache = {}
    }
	if (gameId in timePlayedCache && getDaysSince(timePlayedCache[gameId][1]) <= timePeriod) {
		time += timePlayedCache[gameId][0]
	}
	return time
}

function createUpgradeModalWithContent(config) {
	if (window.RoProUpgradeModal == null || typeof window.RoProUpgradeModal.open !== "function") {
		return null
	}
	return window.RoProUpgradeModal.open(config)
}

function createUpgradeModal() {
	return createUpgradeModalWithContent(
		{
			tier: "plus",
			contextLabel: 'RoPro Most Played',
			featureLabel: 'Sorting your playtime by Month, Year, and All Time',
			benefits: [
				'Server location picker with world map and nearest-city fallback',
				'Animated Profile Themes',
				'Trade Value and Demand Calculator',
				'Save Sandbox Outfits and Use Bundles'
			],
			ctaLabel: 'Upgrade',
			ctaHref: "https://ropro.io#plus",
			footerText: 'Find a full list in RoPro settings.'
		}
	)
}

function upgradeModal() {
	var modal = createUpgradeModal()
	if (modal != null) {
		modal.style.display = "block"
	}
}

var playTimeRenderToken = 0

var ROPRO_PLAYTIME_MAX_MANUAL_RETRIES = 1
var playTimeManualRetries = 0
var playTimeInFlightCount = 0
var playTimeRetryHandler = null

function getPlayTimeTextNode() {
	return document.getElementById("playTimeText")
}

function resetPlayTimeNode(playTimeText) {
	if (playTimeRetryHandler != null) {
		playTimeText.removeEventListener("click", playTimeRetryHandler)
		playTimeText.removeEventListener("keydown", playTimeRetryHandler)
		playTimeRetryHandler = null
	}
	playTimeText.removeAttribute("role")
	playTimeText.removeAttribute("tabindex")
	playTimeText.removeAttribute("target")
	playTimeText.style.cursor = ""
	playTimeText.setAttribute("href", "#!/game-instances")
}

function showPlayTimeUnavailable(playTimeText, gameId, timePeriod, offset) {
	var canRetry = playTimeManualRetries < ROPRO_PLAYTIME_MAX_MANUAL_RETRIES
	playTimeText.textContent = canRetry ? "Unavailable — tap to retry" : "Unavailable"
	playTimeText.title = canRetry
		? "RoPro could not read your playtime. Your saved playtime is safe."
		: "RoPro could not read your playtime. Reload the page to try again. Your saved playtime is safe."
	playTimeText.removeAttribute("href")
	if (!canRetry) {
		playTimeText.removeAttribute("role")
		playTimeText.removeAttribute("tabindex")
		playTimeText.style.cursor = "default"
		return
	}
	playTimeText.setAttribute("role", "button")
	playTimeText.setAttribute("tabindex", "0")
	playTimeText.style.cursor = "pointer"
	var retry = function (event) {
		if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") {
			return
		}
		event.preventDefault()
		updatePlayTime(gameId, timePeriod, offset, true)
	}
	playTimeRetryHandler = retry
	playTimeText.addEventListener("click", retry)
	playTimeText.addEventListener("keydown", retry)
}

function showPlayTimeVerify(playTimeText) {
	playTimeText.textContent = "Verify User"
	playTimeText.removeAttribute("href")
	playTimeText.setAttribute("role", "button")
	playTimeText.setAttribute("tabindex", "0")
	playTimeText.style.cursor = "pointer"
	var openModal = function (event) {
		if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") {
			return
		}
		event.preventDefault()
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'verification',
			element: 'game_playtime_verify_button',
			tag: 'A',
			text: 'Verify User',
			page: location.pathname
		})
		roproApiAdapter.openVerificationModal()
	}
	playTimeRetryHandler = openModal
	playTimeText.addEventListener("click", openModal)
	playTimeText.addEventListener("keydown", openModal)
}

function ensurePlayTimeRenderSurface(renderToken) {
	if (renderToken !== playTimeRenderToken) {
		return null
	}
	var playTimeText = getPlayTimeTextNode()
	if (playTimeText == null) {
		return null
	}
	if (playTimeText.getAttribute("data-ropro-playtime-render-token") != String(renderToken)) {
		return null
	}
	return playTimeText
}


async function updatePlayTime(gameId, timePeriod, offset = 0, isRetry = false) {
	var playTimeText = getPlayTimeTextNode()
	if (playTimeText == null) {
		return
	}
	if (isRetry) {
		if (playTimeInFlightCount > 0 || playTimeManualRetries >= ROPRO_PLAYTIME_MAX_MANUAL_RETRIES) {
			return
		}
		playTimeManualRetries++
	} else {
		playTimeManualRetries = 0
	}
	var renderToken = ++playTimeRenderToken
	playTimeText.setAttribute("data-ropro-playtime-render-token", String(renderToken))
	resetPlayTimeNode(playTimeText)
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	playTimeText.innerHTML = buildRoProLoader({id: "mostPlayedLoadingBar", className: "ropro-branded-loader-compact-section", style: "position:absolute; left:50%; top:50%; transform:translate(-50%, -50%) scale(0.58); width:130px; min-height:80px; margin:0;"});
	var time = null
	playTimeInFlightCount++
	try {
		time = await getTimePlayed(gameId, timePeriod, offset);
	} finally {
		playTimeInFlightCount--
	}
	playTimeText = ensurePlayTimeRenderSurface(renderToken)
	if (playTimeText == null) {
		return
	}
	if (time == null) {
		showPlayTimeUnavailable(playTimeText, gameId, timePeriod, offset)
		return
	}
	var parsedTime = parseInt(time, 10)
	if (!Number.isFinite(parsedTime)) {
		parsedTime = 0
	}
	playTimeText.title = `${parsedTime} minutes`
	playTimeText.textContent = formatTime(parsedTime)
}

async function addPlayTime(gameId) {
	playTimeHTML = `<div style="margin-top:5px;font-size:12px;position:relative;z-index:1;" class="text-label"><span>Played</span> <img style="background-image:none;margin:0px;margin-top:-2px;margin-bottom:0px;transform:scale(1);border:none;margin-left:0px;margin-right:1px;width:12px;height:12px;" src="${chrome.runtime.getURL(`/images/timer${theme == "dark" ? "_dark" : "_light"}.svg`)}" class="info-label icon-pastname">
	<a href="#!/game-instances" style="font-size:13px;display:inline-block;position:relative;min-width:130px;min-height:48px;" id="playTimeText" class="text-name" title="">${buildRoProLoader({ id: "mostPlayedLoadingBar", className: "ropro-branded-loader-compact-section", style: "position:absolute; left:50%; top:50%; transform:translate(-50%, -50%) scale(0.58); width:130px; min-height:80px; margin:0;" })}</a><div id="timeDropdown" style="overflow:visible;margin-top:-10px;margin-left:0px;float:right;width:auto;font-size:0.8em;margin-right:-37px;margin-bottom:0px;" class="input-group-btn group-dropdown">
	<button style="border:none;" type="button" class="input-dropdown-btn" data-toggle="dropdown" aria-expanded="false">
	<span style="float:right;" class="icon-down-16x16"></span><span id="timeLabel" class="rbx-selection-label ng-binding" ng-bind="layout.selectedTab.label" style="font-size:14px;float:right;margin-right:5px;">Past Day</span>
	</button>
	<ul style="max-height:1000px;width:130px;margin-left:-15px;top:-100px;" id="timeOptions" data-toggle="dropdown-menu" class="dropdown-menu" role="menu">
	<li>
	<a time="today" class="timeChoice">
		<span style="font-size:14px;" ng-bind="tab.label" class="ng-binding">Past Day</span>
	</a></li>
	<li>
	<a time="pastWeek" class="timeChoice">
		<span ng-bind="tab.label" class="ng-binding" style="font-size:14px;">Past 7 Days</span>
	</a></li><li>
	<a time="pastMonth" class="timeChoice">
		<span style="font-size:14px;" ng-bind="tab.label" class="ng-binding">Past 30 Days</span>
	</a></li><li>
	<a time="pastYear" class="timeChoice">
		<span style="font-size:14px;" ng-bind="tab.label" class="ng-binding">Past 365 Days</span>
	</a></li><li>
	<a time="allTime" class="timeChoice">
		<span style="font-size:14px;" ng-bind="tab.label" class="ng-binding">All Time</span>
	</a></li></ul></div></div>`
	div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = playTimeHTML;
	titleContainer = document.getElementsByClassName('game-title-container')
	if (titleContainer.length > 0) {
		titleContainer[0].appendChild(div)
	}
	if (await checkVerification()) {
		updatePlayTime(gameId, 1)
	} else {
		var playTimeLoadingBarNode = document.getElementById('mostPlayedLoadingBar')
		var timeDropdown = document.getElementById('timeDropdown')
		var playTimeText = getPlayTimeTextNode()
		if (playTimeLoadingBarNode != null) {
			playTimeLoadingBarNode.style.display = "none"
		}
		if (timeDropdown != null) {
			timeDropdown.style.pointerEvents = "none"
		}
		if (playTimeText != null) {
			playTimeRenderToken = playTimeRenderToken + 1
			playTimeText.setAttribute("data-ropro-playtime-render-token", String(playTimeRenderToken))
			showPlayTimeVerify(playTimeText)
		}
	}
	var morePlaytimeSorts = true
	$('.timeChoice').click(function(){
		time = this.getAttribute("time")
		if (time == "today") {
			document.getElementById('timeLabel').innerText = "Past Day"
			updatePlayTime(gameId, 1)
		} else if (time == "pastWeek") {
			document.getElementById('timeLabel').innerText = "Past 7 Days"
			updatePlayTime(gameId, 7)
		} else if (time == "pastMonth") {
			if (morePlaytimeSorts) {
				document.getElementById('timeLabel').innerText = "Past 30 Days"
				updatePlayTime(gameId, 30)
			} else {
				upgradeModal()
			}
		} else if (time == "pastYear") {
			if (morePlaytimeSorts) {
				document.getElementById('timeLabel').innerText = "Past 365 Days"
				updatePlayTime(gameId, 365)
			} else {
				upgradeModal()
			}
		} else if (time == "allTime") {
			if (morePlaytimeSorts) {
				document.getElementById('timeLabel').innerText = "All Time"
				updatePlayTime(gameId, 999)
			} else {
				upgradeModal()
			}
		}
	})
}

function addRecentServer(myUniverseId) {
	friendServers = document.getElementById('rbx-friends-running-games')
	if (friendServers != null) {
		mostRecentServerDiv = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		mostRecentServerDiv.innerHTML = mostRecentServerHTML
		friendServers.parentNode.insertBefore(mostRecentServerDiv, friendServers)
	}
	$(".rbx-refresh").off('click.roproMostRecentServer').on('click.roproMostRecentServer', function() {
		if (!isPublicRunningGamesRefreshButton(this)) {
			return
		}
		loadMostRecentServer(myUniverseId)
	})
}

async function loadMostRecentServer(myUniverseId) {
	mostRecentServers = await getLocalStorage("mostRecentServers")
	if (mostRecentServers && myUniverseId in mostRecentServers) {
		addMostRecentServer(mostRecentServers[myUniverseId][0], mostRecentServers[myUniverseId][1], mostRecentServers[myUniverseId][2], mostRecentServers[myUniverseId][3], true)
	}
}

function ensureShareInviteModalStyles() {
	if (document.getElementById('ropro-share-invite-modal-style') != null) {
		return
	}
	var style = document.createElement('style')
	style.id = 'ropro-share-invite-modal-style'
	style.textContent = `
.ropro-share-link-card {
	position: absolute;
	width: 260px;
	padding: 12px;
	border-radius: 14px;
	background: linear-gradient(145deg, rgba(27, 31, 40, 0.96), rgba(19, 24, 31, 0.96));
	border: 1px solid rgba(255, 255, 255, 0.12);
	box-shadow: 0 10px 26px rgba(0, 0, 0, 0.34);
	backdrop-filter: blur(8px);
	color: #ffffff;
	z-index: 1200;
}
.ropro-share-link-header {
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 10px;
}
.ropro-share-link-header-icon {
	width: 20px;
	height: 20px;
}
.ropro-share-link-title {
	font-size: 14px;
	font-weight: 700;
	letter-spacing: 0.02em;
	margin: 0;
}
.ropro-share-link-subtitle {
	margin: 0;
	font-size: 11px;
	color: rgba(255, 255, 255, 0.7);
}
.ropro-share-link-field {
	position: relative;
}
.ropro-share-link-input {
	width: 100%;
	height: 36px;
	background: rgba(0, 0, 0, 0.24);
	border: 1px solid rgba(255, 255, 255, 0.24);
	border-radius: 10px;
	color: #ffffff;
	font-size: 12px;
	padding: 0 40px 0 10px;
	outline: none;
}
.ropro-share-link-copy-button {
	position: absolute;
	top: 6px;
	right: 6px;
	width: 24px;
	height: 24px;
	border: none;
	border-radius: 8px;
	cursor: pointer;
	background: rgba(255, 255, 255, 0.12);
	display: flex;
	align-items: center;
	justify-content: center;
}
.ropro-share-link-copy-button:hover {
	background: rgba(255, 255, 255, 0.2);
}
.ropro-share-link-copy-button:disabled {
	cursor: default;
	opacity: 0.45;
}
.ropro-share-link-copy-icon {
	width: 14px;
	height: 14px;
	filter: invert(1);
}
.ropro-share-link-feedback {
	position: absolute;
	top: -24px;
	right: 0;
	background: rgba(15, 18, 24, 0.96);
	padding: 3px 8px;
	border-radius: 7px;
	font-size: 11px;
	opacity: 0;
	transform: translateY(4px);
	transition: opacity 140ms ease, transform 140ms ease;
}
.ropro-share-link-feedback.active {
	opacity: 1;
	transform: translateY(0);
}
.ropro-share-link-loading {
	display: inline-flex;
	width: 100%;
	min-height: 96px;
	margin: 6px auto 0;
}
.ropro-share-link-arrow {
	left: 146px;
	transform: rotate(180deg) scale(2);
	top: initial;
	bottom: -10px;
}
.ropro-share-link-card .ropro-verification-prompt {
	justify-content: flex-start;
	text-align: left;
	font-size: 12px;
}
.ropro-share-link-card .ropro-verification-prompt button.ropro-verification-prompt-button {
	font-size: 12px;
	padding: 6px 12px;
}
.ropro-share-link-card.ropro-share-link-error .ropro-share-link-input {
	color: #ffc9c9;
	border-color: rgba(255, 131, 131, 0.6);
}
`
	document.head.appendChild(style)
}

function getShareInviteErrorText() {
	return "Error creating link, please try again."
}

function normalizeShareInviteValue(invite) {
	if (typeof invite !== "string") {
		return getShareInviteErrorText()
	}
	var normalizedInvite = stripTags(invite).trim()
	if (normalizedInvite.length === 0 || normalizedInvite === "ERROR") {
		return getShareInviteErrorText()
	}
	return normalizedInvite
}

function isShareInviteErrorText(value) {
	if (typeof value !== "string") {
		return false
	}
	return value === getShareInviteErrorText() || value.toLowerCase().indexOf("error creating link") === 0
}

async function createInviteLink(elem, serverid, placeid) {
	if (document.getElementsByClassName('server-invite-link-box').length > 0) {
		if (document.getElementsByClassName('server-invite-link-box')[0].parentNode == elem) {
			document.getElementsByClassName('server-invite-link-box')[0].remove()
			return
		}
		document.getElementsByClassName('server-invite-link-box')[0].remove()
	}
	ensureShareInviteModalStyles()
	var topOffset = "-120px"
	var leftOffset = elem.classList.contains('create-server-invite-button') ? "-97px" : "-107px"
	var inviteContainer = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	inviteContainer.innerHTML = `<div uib-popover-template-popup="" uib-title="" class="dark-theme tradeinfocard popover ng-scope ng-isolate-scope bottom people-info-card-container card-with-game fade in server-invite-link-box ropro-share-link-card" tooltip-animation-class="fade" uib-tooltip-classes="" ng-class="{ in: isOpen }" style="display:block;">
		<div class="ropro-share-link-header">
			<img src="${chrome.runtime.getURL('/images/ropro_icon_white.png')}" class="ropro-share-link-header-icon">
			<div>
				<p class="ropro-share-link-title">RoPro Share Link</p>
				<p class="ropro-share-link-subtitle">Copy and share this server instantly.</p>
			</div>
		</div>
		<div class="ropro-share-link-field">
			<p class="ropro-share-link-feedback">Copied to clipboard.</p>
			<input class="ropro-share-link-input copy-clipboard-button" readonly value="">
			<button class="ropro-share-link-copy-button" type="button" disabled>
				<img src="${chrome.runtime.getURL('/images/copy.png')}" class="ropro-share-link-copy-icon">
			</button>
		</div>
		${buildRoProLoader({ className: "ropro-share-link-loading" })}
		<div class="ropro-arrow arrow ropro-share-link-arrow"></div>
	</div>`
	var inviteBox = inviteContainer.childNodes[0]
	inviteBox.style.top = topOffset
	inviteBox.style.left = leftOffset
	elem.appendChild(inviteBox)
	inviteBox.addEventListener('click', function(event) {
		event.stopPropagation()
	})
	var inviteInput = inviteBox.getElementsByClassName('copy-clipboard-button')[0]
	var inviteCopyButton = inviteBox.getElementsByClassName('ropro-share-link-copy-button')[0]
	var inviteFeedback = inviteBox.getElementsByClassName('ropro-share-link-feedback')[0]
	var inviteLoading = inviteBox.getElementsByClassName('ropro-share-link-loading')[0]
	var inviteResponse = await createInvite(myUniverseId, serverid)
	inviteLoading.style.display = "none"
	if (roproApiAdapter.isVerificationRequired(inviteResponse)) {
		var inviteField = inviteBox.getElementsByClassName('ropro-share-link-field')[0]
		if (inviteField != null) {
			inviteField.style.display = "none"
		}
		roproApiAdapter.showVerificationPrompt(inviteBox, {
			surface: "server_share_link",
			message: "Verify your RoPro user to create share links.",
			before: inviteBox.getElementsByClassName('ropro-share-link-arrow')[0]
		})
		inviteBox.style.top = "auto"
		inviteBox.style.bottom = "calc(100% + 10px)"
		return
	}
	var invite = normalizeShareInviteValue(inviteResponse)
	inviteInput.value = invite
	if (isShareInviteErrorText(invite)) {
		inviteBox.classList.add('ropro-share-link-error')
	} else {
		inviteCopyButton.disabled = false
		var copyInviteLink = async function(event) {
			inviteInput.select()
			inviteInput.setSelectionRange(0, 99999)
			try {
				await navigator.clipboard.writeText(inviteInput.value)
			} catch (_) {}
			inviteFeedback.classList.add('active')
			setTimeout(function() {
				inviteFeedback.classList.remove('active')
			}, 650)
				if (event != null) {
					if (typeof event.preventDefault === "function") {
						event.preventDefault()
					}
					event.stopPropagation()
				}
		}
		inviteInput.addEventListener('click', copyInviteLink)
		inviteCopyButton.addEventListener('click', copyInviteLink)
	}
}

async function createSpeedTest(elem, serverid, placeid) {
	if (document.getElementsByClassName('server-speed-test-box').length > 0) {
		if (document.getElementsByClassName('server-speed-test-box')[0].parentNode == elem) {
			document.getElementsByClassName('server-speed-test-box')[0].remove()
			return
		}
		document.getElementsByClassName('server-speed-test-box')[0].remove()
	}
	if (elem.classList.contains('create-server-invite-button')) {
		pos = "top: -315px; left: -102px;"
	} else {
		pos = "top: -315px; left: -123px;"
	}
	speedTestHTML = `<div uib-popover-template-popup="" uib-title="" class="dark-theme tradeinfocard popover ng-scope ng-isolate-scope bottom people-info-card-container card-with-game fade in server-speed-test-box" tooltip-animation-class="fade" uib-tooltip-classes="" ng-class="{ in: isOpen }" style="display:block;filter: drop-shadow(rgb(0, 0, 0) 0px 0px 1px);${pos} width: 300px; height: 300px;border-radius:10px;">
	<h2 style="padding-bottom:5px;border-bottom: 2px solid #FFFFFF;font-family:HCo Gotham SSm;color:white;font-size:30px;top:25px;left:25px;width:250px;margin:auto;">
			<img style="width:50px;left:0px;margin-bottom:-5px;margin-left:10px;" src="${chrome.runtime.getURL('/images/ropro_logo.png')}">
			<p style="color:white;display:inline-block;font-size:15px;font-weight:650;border-bottom: 1px solid #FFFFFF;"><span>Server Ping Test</span><img src="${chrome.runtime.getURL('/images/speed_icon.svg')}" style="filter:invert(1);width:20px;margin-left:7px;"></p><p style="margin-top:5px;margin-left:10px;color:white;display:inline-block;font-size:9px;font-weight:100;">To avoid sending unnecessary traffic to Roblox servers, RoPro sends test data to one of our own servers in the same region as this Roblox server.</p>
		</h2><div style="width:250px;margin:auto;margin-top:10px;border-radius:10px;" class="input-group server-invite-link-input">${buildRoProLoader({ className: "ropro-branded-loader-compact-section", style: "width:100%; min-height:140px; margin-top:24px;" })}</div><div style="left: 135px; transform: rotate(180deg) scale(2); top: initial; bottom: -10px;" class="ropro-arrow arrow"></div>
	<div class="popover-inner" style="width:100px;height:100px;">		
	</div></div>`
	div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
	div.innerHTML = speedTestHTML
	speedTestBox = div.childNodes[0]
	elem.appendChild(speedTestBox)
	speedTestBox.addEventListener('click', function(event) {
		event.stopPropagation()
	})
}

function normalizeServerRowPopulationDisplay(elem) {
	if (elem == null || typeof elem.getElementsByClassName !== "function") {
		return
	}
	var gaugeBars = elem.getElementsByClassName('gauge-inner-bar')
	var gaugeBar = gaugeBars.length > 0 ? gaugeBars[0] : null
	var rawGaugeWidth = gaugeBar != null ? parseFloat(gaugeBar.style.width) : NaN
	if (Number.isFinite(rawGaugeWidth) && rawGaugeWidth > 100) {
		gaugeBar.style.width = "100%"
	}
}

function addServerInviteButton(elem, serverid, placeid) {
	var normalizedServerId = sanitizeServerId(serverid)
	var normalizedPlaceId = parseInt(placeid, 10)
	if (!Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		normalizedPlaceId = parseInt(globalGameId, 10)
	}
	if (normalizedServerId.length === 0 || !Number.isFinite(normalizedPlaceId) || normalizedPlaceId <= 0) {
		return
	}
	var serverInviteButtonHTML = ""
	var div = null
	var button = null
	normalizeServerRowPopulationDisplay(elem)
	if (!elem.classList.contains("ropro-server-invite-added")) {
		elem.classList.add('ropro-server-invite-added')
	}
	if (!serverInviteLinksEnabled) {
		return
	}
	if (elem.getElementsByClassName('create-server-link').length > 0) {
		return
	}
	if (elem.classList.contains('rbx-friends-game-server-item')) {
		serverInviteButtonHTML = `<a style="width:30%;margin-left:2%;position:relative!important;" class="btn-full-width btn-control-xs create-server-link" data-placeid="${normalizedPlaceId}" data-serverid="${normalizedServerId}">Share</a>`
		div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		div.innerHTML = serverInviteButtonHTML
		button = div.childNodes[0]
		elem.getElementsByClassName('rbx-friends-game-server-join')[0].style.width = "68%"
		if (elem.getElementsByClassName('rbx-friends-game-server-details').length > 0) {
			elem.getElementsByClassName('rbx-friends-game-server-details')[0].appendChild(button)
		} else if (elem.getElementsByClassName("rbx-friends-game-server-details'").length > 0) {
			elem.getElementsByClassName("rbx-friends-game-server-details'")[0].appendChild(button)
		}
		button.addEventListener('click', function(event) {
			createInviteLink(this, this.getAttribute('data-serverid'), this.getAttribute('data-placeid'))
			event.stopPropagation()
		})
		} else {
			serverInviteButtonHTML = `<a class="btn-full-width btn-control-xs create-server-link ropro-server-share-btn" data-placeid="${normalizedPlaceId}" data-serverid="${normalizedServerId}">Share</a>`
			div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
			div.innerHTML = serverInviteButtonHTML
			button = div.childNodes[0]
			var publicJoinButton = elem.getElementsByClassName('rbx-public-game-server-join')[0]
			if (typeof publicJoinButton != 'undefined') {
				publicJoinButton.classList.add('ropro-server-join-btn-with-share')
			}
			var gameServerDetails = elem.getElementsByClassName('rbx-public-game-server-details')[0]
			if (typeof gameServerDetails == 'undefined' && elem.getElementsByClassName("rbx-public-game-server-details'").length > 0) {
				gameServerDetails = elem.getElementsByClassName("rbx-public-game-server-details'")[0]
			}
			if (typeof gameServerDetails != 'undefined') {
				var joinButtonContainer = gameServerDetails.querySelector('span[data-placeid]')
				if (joinButtonContainer == null && publicJoinButton != null) {
					joinButtonContainer = publicJoinButton.parentElement
				}
				var serverIdText = gameServerDetails.getElementsByClassName('server-id-text')[0]
				if (joinButtonContainer != null) {
					joinButtonContainer.classList.add('ropro-server-join-btn-container')
					var actionsRow = gameServerDetails.getElementsByClassName('ropro-server-actions-row')[0]
					if (typeof actionsRow == 'undefined') {
						actionsRow = document.createElement('div')
						actionsRow.className = 'ropro-server-actions-row'
						if (typeof serverIdText != 'undefined') {
							gameServerDetails.insertBefore(actionsRow, serverIdText)
						} else {
							gameServerDetails.appendChild(actionsRow)
						}
					}
					if (joinButtonContainer.parentNode !== actionsRow) {
						actionsRow.appendChild(joinButtonContainer)
					}
					actionsRow.appendChild(button)
				} else if (typeof serverIdText != 'undefined') {
					gameServerDetails.insertBefore(button, serverIdText)
				} else {
					gameServerDetails.appendChild(button)
				}
			}
			button.addEventListener('click', function(event) {
				createInviteLink(this, this.getAttribute('data-serverid'), this.getAttribute('data-placeid'))
				event.stopPropagation()
			})
	}
}

function addMostRecentServer(placeID, serverID, userID, time, serverActive) {
	timeSince = Math.round(new Date().getTime() - parseInt(time)) / 1000
	var recentServerTimerIconSrc = chrome.runtime.getURL('/images/timer_light.svg')
	var recentServerTimerIconFilter = theme == "dark" ? "invert(1) brightness(1.2)" : "none"
	var recentServerButtonOffsetStyle = "margin-top:8px;"
	if (timeSince < 60) {
		period = Math.round(timeSince)
		suffix = period == 1 ? "" : "s"
		timeString = "Now"
	} else if (timeSince / 60 < 60) {
		period = Math.round(timeSince / 60)
		if (timeSince / 60 > 1.25) {
			suffix = period == 1 ? "" : "s"
			timeString = `${period} minute${suffix} ago`
		} else {
			timeString = "Now"
		}
	} else if (timeSince / 60 / 60 < 24) {
		period = Math.round(timeSince / 60 / 60)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} hour${suffix} ago`
	} else if (timeSince / 60 / 60 / 24 < 30) {
		period = Math.round(timeSince / 60 / 60 / 24)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} day${suffix} ago`
	} else {
		period = Math.round(timeSince / 60 / 60 / 24 / 30)
		suffix = period == 1 ? "" : "s"
		timeString = `${period} month${suffix} ago`
	}
	if (serverActive) {
		var recentServerShareEnabled = serverInviteLinksEnabled === true
		var recentServerRejoinShareClass = recentServerShareEnabled ? " ropro-server-join-btn-with-share" : ""
		var recentServerShareHTML = recentServerShareEnabled
			? `<a style="${recentServerButtonOffsetStyle}" class="create-server-link ropro-server-share-btn create-server-invite-button btn-full-width btn-control-xs" data-serverid="${sanitizeServerId(serverID)}" data-placeid="${parseInt(placeID)}">Share</a>`
			: ""
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		document.getElementById('rbx-recent-server-box').innerHTML = `<li style="border-radius:8px;margin-top:-5px;margin-left:-5px;margin-right:5px;padding:20px;" data-gameid="${sanitizeServerId(serverID)}" class="stack-row rbx-public-game-server-item ropro-checked"><div class="section-header"><div class="link-menu rbx-public-game-server-menu"></div></div><div style="width:90%;position:relative;" class="section-left rbx-public-game-server-details">
		<div style="float:left;" class="text-info rbx-game-status rbx-public-game-server-status"><b>Last Played:</b><img style="background-image:none;margin:0px;margin-top:-2px;margin-bottom:1px;transform:scale(1);border:none;margin-left:5px;margin-right:5px;width:15px;height:15px;filter:${recentServerTimerIconFilter};" src="${recentServerTimerIconSrc}" class="info-label icon-pastname">${stripTags(timeString)}</div><div style="float:left;" class="text-info rbx-game-status rbx-public-game-server-status"></div>
		<div class="rbx-public-game-server-alert hidden"><span class="icon-remove"></span><span>Slow Game</span></div><a style="${recentServerButtonOffsetStyle}" class="ropro-game-server-join rbx-public-game-server-join${recentServerRejoinShareClass} btn-full-width btn-control-xs" data-ropro-recent-rejoin="true" data-serverid="${sanitizeServerId(serverID)}" data-gameid="${sanitizeServerId(serverID)}" data-placeid="${parseInt(placeID)}">Rejoin Server</a>${recentServerShareHTML}</div><div style="width:5%;margin-top:13px;margin-right:2.1%;float:right;" class="section-right rbx-public-game-server-players"><span style="transform:scale(1.3);" class="avatar avatar-headshot-sm player-avatar"><a class="avatar-card-link"><img class="avatar-card-image ropro-player-thumbnail-${parseInt(userID)}"></a></span></div></li>`
		var recentServerShareButton = document.getElementById('rbx-recent-server-box').getElementsByClassName('create-server-invite-button')[0]
		if (recentServerShareButton != null) {
			recentServerShareButton.addEventListener('click', function(event) {
				createInviteLink(this, this.getAttribute('data-serverid'), this.getAttribute('data-placeid'))
				event.stopPropagation()
			})
		}
	} else {
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
		document.getElementById('rbx-recent-server-box').innerHTML = `<li style="border-radius:8px;margin-top:-5px;margin-left:-5px;margin-right:5px;" data-gameid="${sanitizeServerId(serverID)}" class="stack-row rbx-public-game-server-item ropro-checked"><div class="section-header"><div class="link-menu rbx-public-game-server-menu"></div></div><div style="width:90%;position:relative;" class="section-left rbx-public-game-server-details">
		<div style="float:left;" class="text-info rbx-game-status rbx-public-game-server-status"><b>Last Played:</b><img style="background-image:none;margin:0px;margin-top:-2px;margin-bottom:1px;transform:scale(1);border:none;margin-left:5px;margin-right:5px;width:15px;height:15px;filter:${recentServerTimerIconFilter};" src="${recentServerTimerIconSrc}" class="info-label icon-pastname">${stripTags(timeString)}</div><div style="float:left;" class="text-info rbx-game-status rbx-public-game-server-status"></div>
		<div class="rbx-public-game-server-alert hidden"><span class="icon-remove"></span><span>Slow Game</span></div><a style="${recentServerButtonOffsetStyle}" class="ropro-game-server-join rbx-public-game-server-join btn-full-width btn-control-xs" data-serverid="${sanitizeServerId(serverID)}" data-gameid="${sanitizeServerId(serverID)}" data-placeid="${parseInt(placeID)}">Server No Longer Active</a></div><div style="width:9%;margin-top:13px;margin-left:1%;" class="section-right rbx-public-game-server-players"><span style="transform:scale(1.3);" class="avatar avatar-headshot-sm player-avatar"><a class="avatar-card-link"><img class="avatar-card-image ropro-player-thumbnail-${parseInt(userID)}"></a></span></div></li>`
	}
	loadPlayerThumbnails([parseInt(userID)])
}

var hidePrivateServers = false
var roproPrivateServersToggleEnabled = null

function getPrivateServersToggleAnchors() {
	var container = document.getElementById('running-game-instances-container')
	if (container == null) {
		return null
	}
	var wrapper = null
	var containerKids = container.children
	for (var k = 0; k < containerKids.length; k++) {
		if (containerKids[k].id !== 'roproPrivateServersToggleControl') {
			wrapper = containerKids[k]
			break
		}
	}
	if (wrapper == null) {
		return null
	}
	var blocks = wrapper.children
	for (var i = 0; i < blocks.length; i++) {
		var block = blocks[i]
		if (block.classList.contains('server-list-section') || block.classList.contains('sg-system-feedback')) {
			continue
		}
		if (block.querySelector('#rbx-public-game-server-item-container') != null) {
			continue
		}
		var heading = block.querySelector('h1, h2, h3, h4')
		if (heading == null || heading.parentElement == null) {
			continue
		}
		var cards = heading.parentElement.nextElementSibling
		if (cards == null) {
			continue
		}
		return { container: container, cards: cards }
	}
	return null
}

function setPrivateServersHiddenState(cards, controlButton, statusHint) {
	var hiddenFlag = hidePrivateServers ? "1" : "0"
	if (cards != null && cards.getAttribute('data-ropro-ps-hidden') !== hiddenFlag) {
		cards.setAttribute('data-ropro-ps-hidden', hiddenFlag)
	}
	var buttonText = hidePrivateServers ? "Show Private Servers" : "Hide Private Servers"
	if (controlButton.textContent !== buttonText) {
		controlButton.textContent = buttonText
	}
	var hintText = hidePrivateServers ? "Hidden by default" : "Visible"
	if (statusHint.textContent !== hintText) {
		statusHint.textContent = hintText
	}
	var hintTitle = hidePrivateServers
		? "Private servers are hidden by RoPro. Click Show Private Servers."
		: "Private servers are visible. Click Hide Private Servers to hide them."
	if (statusHint.title !== hintTitle) {
		statusHint.title = hintTitle
	}
	if (statusHint.getAttribute('data-hidden-state') !== hiddenFlag) {
		statusHint.setAttribute('data-hidden-state', hiddenFlag)
	}
}

async function persistHidePrivateServersSetting(isHidden) {
	var settings = await getStorage("rpSettings")
	if (settings == null || typeof settings !== "object") {
		settings = {}
	}
	settings["hidePrivateServers"] = isHidden
	setStorage("rpSettings", settings)
}

function buildPrivateServersToggleControl() {
	var privateServersToggleControl = document.createElement('div')
	privateServersToggleControl.id = 'roproPrivateServersToggleControl'
	privateServersToggleControl.className = 'ropro-private-servers-toggle-control'

	var toggleHint = document.createElement('div')
	toggleHint.id = 'roproPrivateServersToggleHint'
	toggleHint.className = 'ropro-private-servers-toggle-hint'
	toggleHint.setAttribute('role', 'status')
	toggleHint.setAttribute('aria-live', 'polite')

	var toggleButton = document.createElement('button')
	toggleButton.type = 'button'
	toggleButton.id = 'roproPrivateServersToggleButton'
	toggleButton.className = 'btn-more btn-secondary-md btn-min-width ropro-private-servers-toggle-button'

	privateServersToggleControl.appendChild(toggleHint)
	privateServersToggleControl.appendChild(toggleButton)

	toggleButton.addEventListener('click', async function() {
		hidePrivateServers = !hidePrivateServers
		var anchors = getPrivateServersToggleAnchors()
		setPrivateServersHiddenState(anchors != null ? anchors.cards : null, toggleButton, toggleHint)
		await persistHidePrivateServersSetting(hidePrivateServers)
	})

	return privateServersToggleControl
}

async function ensurePrivateServersToggle() {
	if (roproPrivateServersToggleEnabled === null) {
		roproPrivateServersToggleEnabled = (await fetchSetting('privateServerToggleEnabled')) == true
		hidePrivateServers = (await fetchSetting('hidePrivateServers')) == true
	}
	if (!roproPrivateServersToggleEnabled) {
		return false
	}

	var anchors = getPrivateServersToggleAnchors()
	if (anchors == null) {
		return false
	}

	var control = document.getElementById('roproPrivateServersToggleControl')
	if (control == null || !anchors.container.contains(control)) {
		control = buildPrivateServersToggleControl()
		anchors.container.insertBefore(control, anchors.container.firstChild)
	}

	var toggleButton = document.getElementById('roproPrivateServersToggleButton')
	var toggleHint = document.getElementById('roproPrivateServersToggleHint')
	if (toggleButton != null && toggleHint != null) {
		setPrivateServersHiddenState(anchors.cards, toggleButton, toggleHint)
	}
	return true
}


function isNormalInteger(str) {
    return /^\+?(0|[1-9]\d*)$/.test(str);
}
