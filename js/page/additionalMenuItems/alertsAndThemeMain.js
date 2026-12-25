var _alertDismissedThisSession = false

var FREE_GRANT_ANNOUNCE_URL = "https://ropro.io/announcement/"
var FREE_GRANT_RESUB_URL = "https://ropro.io/#ShowcaseTiers"
var FREE_GRANT_CACHE_KEY = "freeGrantWindowCache"
var FREE_GRANT_CACHE_TTL_MS = 600000
var _freeGrantFetchInFlight = false

async function readFreeGrantCache() {
	try {
		var raw = await getLocalStorage(FREE_GRANT_CACHE_KEY)
		if (typeof raw != "string" || raw.length == 0) {
			return null
		}
		var parsed = JSON.parse(raw)
		if (parsed == null || typeof parsed != "object") {
			return null
		}
		if (typeof parsed.at != "number" || Date.now() - parsed.at > FREE_GRANT_CACHE_TTL_MS) {
			return null
		}
		return parsed.data
	} catch (_) {
		return null
	}
}

function writeFreeGrantCache(data) {
	if (data == null || typeof data != "object") {
		return
	}
	if (data.status === "none") {
		return
	}
	try {
		setLocalStorage(FREE_GRANT_CACHE_KEY, JSON.stringify({at: Date.now(), data: data}))
	} catch (_) {}
}

function freeGrantTierLabel(tier) {
	return tier === "rex" ? "RoPro Rex" : "RoPro Plus"
}

function freeGrantLongDate(isoDate) {
	var parts = String(isoDate || "").split("-")
	if (parts.length !== 3) {
		return ""
	}
	var months = ["January", "February", "March", "April", "May", "June",
		"July", "August", "September", "October", "November", "December"]
	var monthIndex = parseInt(parts[1], 10) - 1
	if (!(monthIndex >= 0 && monthIndex < 12)) {
		return ""
	}
	return months[monthIndex] + " " + parseInt(parts[2], 10) + ", " + parts[0]
}

var FREE_GRANT_WHAT_HAPPENED =
	"On January 23 we cancelled every recent subscriber's paid membership and gave them free " +
	"RoPro while we fixed a batch of bugs. That program has now ended and we have reset these " +
	"free subscriptions."

var FREE_GRANT_VERIFY =
	"On or around January 23 you should have received an email from our subscription " +
	"provider, Paddle, that your subscription was cancelled."

function freeGrantBody(data) {
	var activeState = data != null ? data.active : null
	var isActive = activeState === true
	var closing = isActive
		? "You're subscribed again — thanks for coming back."
		: (activeState === false
			? "Your subscription is still cancelled. You can resubscribe below."
			: "")

	if (data != null && data.status === "dated") {
		var startText = freeGrantLongDate(data.start)
		var endText = freeGrantLongDate(data.end)
		var label = freeGrantTierLabel(data.tier)
		var days = typeof data.days === "number" && isFinite(data.days) ? Math.floor(data.days) : 0
		if (startText.length > 0 && endText.length > 0 && days > 0) {
			return {
				title: days + " days of " + label + ", free",
				lines: [
					FREE_GRANT_WHAT_HAPPENED,
					{
						text: "Your free period ran from " + startText + " to " + endText + ".",
						highlight: true
					},
					FREE_GRANT_VERIFY,
					closing
				],
				showResubscribe: activeState === false
			}
		}
	}
	if (data != null && data.status === "undated") {
		var undatedLabel = freeGrantTierLabel(data.tier)
		return {
			title: "Your free " + undatedLabel,
			lines: [
				FREE_GRANT_WHAT_HAPPENED,
				{
					text: "You received free " + undatedLabel + " during that period.",
					highlight: true
				},
				FREE_GRANT_VERIFY,
				closing
			],
			showResubscribe: !isActive
		}
	}
	RoProBreadcrumb.log('feature', 'freeGrantNeutralBody', {
		feature: 'roproAlert',
		status: data != null && typeof data === "object" && typeof data.status === "string" ? data.status : "unavailable",
		page: location.pathname
	})
	return {
		title: "Free RoPro, explained",
		lines: [FREE_GRANT_WHAT_HAPPENED],
		showResubscribe: true
	}
}

function openFreeGrantModal(data) {
	if (typeof window.RoProUpgradeModal === "undefined") {
		return
	}
	var body = freeGrantBody(data)
	var modalConfig = {
		modalId: "freeGrantNoticeModal",
		variant: "notice",
		title: body.title,
		contextLabel: "RoPro Announcement",
		bodyLines: body.lines
	}
	if (body.showResubscribe) {
		modalConfig.ctaLabel = "Resubscribe"
		modalConfig.ctaHref = FREE_GRANT_RESUB_URL
		modalConfig.secondaryCta = {label: "Learn More", href: FREE_GRANT_ANNOUNCE_URL}
	} else {
		modalConfig.ctaLabel = "Learn More"
		modalConfig.ctaHref = FREE_GRANT_ANNOUNCE_URL
	}
	window.RoProUpgradeModal.open(modalConfig)
}

async function checkAlerts() {
	if (_alertDismissedThisSession) {
		return
	}
	var alreadyAlertedSync = await getSyncStorage("alreadyAlerted")
	var alreadyAlertedLocal = await getLocalStorage("alreadyAlerted")
	var rpAlert = await getLocalStorage("rpAlert")
	if (typeof rpAlert != "string" || rpAlert.length == 0 || alreadyAlertedSync == rpAlert || alreadyAlertedLocal == rpAlert) {
		return
	}
	var alertPayload = parseStoredAlertPayload(rpAlert)
	if (alertPayload == null) {
		return
	}
	var alertContainer = document.getElementsByClassName('alert-container')[0]
	if (alertContainer == null) {
		return
	}
	var alertDiv = document.createElement('div')
	alertDiv.style.display = alertPayload.display
	alertDiv.style.backgroundColor = "#0084dd"
	alertDiv.style.color = "#ffffff"
	alertDiv.style.padding = "12px 20px"
	alertDiv.style.fontSize = "16px"
	alertDiv.style.fontWeight = "600"
	alertDiv.style.textAlign = "center"
	alertDiv.style.width = "100vw"
	alertDiv.style.position = "relative"
	alertDiv.style.left = "50%"
	alertDiv.style.marginLeft = "-50vw"
	alertDiv.style.boxSizing = "border-box"
	var messageSpan = document.createElement("span")
	messageSpan.textContent = alertPayload.message
	alertDiv.appendChild(messageSpan)
	if (alertPayload.link.length > 0 && alertPayload.linkText.length > 0) {
		if (alertPayload.action === "modal") {
			var alertButton = document.createElement("button")
			alertButton.type = "button"
			alertButton.style.marginLeft = "10px"
			alertButton.style.textDecoration = "underline"
			alertButton.style.color = "#ffffff"
			alertButton.style.background = "none"
			alertButton.style.border = "none"
			alertButton.style.font = "inherit"
			alertButton.style.fontWeight = "bold"
			alertButton.style.cursor = "pointer"
			alertButton.textContent = alertPayload.linkText
			alertButton.addEventListener("click", async function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'roproAlert',
					element: 'alert_free_grant_open',
					tag: 'BUTTON',
					page: location.pathname
				});
				var cached = await readFreeGrantCache()
				if (cached != null) {
					openFreeGrantModal(cached)
					return
				}
				if (_freeGrantFetchInFlight) {
					return
				}
				_freeGrantFetchInFlight = true
				roproApiAdapter.request("ropro_free_grant_window", {}, function(response) {
					_freeGrantFetchInFlight = false
					if (response == null || typeof response != "object" || response.status === "none") {
						RoProErrorToast.showInfo("We could not load your free RoPro dates. Please try again.")
						return
					}
					writeFreeGrantCache(response)
					openFreeGrantModal(response)
				})
			})
			alertDiv.appendChild(alertButton)
		} else {
			var alertLink = document.createElement("a")
			alertLink.setAttribute("target", "_blank")
			alertLink.setAttribute("rel", "noopener noreferrer")
			alertLink.style.marginLeft = "10px"
			alertLink.style.textDecoration = "underline"
			alertLink.style.color = "#ffffff"
			alertLink.style.fontWeight = "bold"
			alertLink.href = alertPayload.link
			alertLink.textContent = alertPayload.linkText
			alertDiv.appendChild(alertLink)
		}
	}
	var closeAlertButton = document.createElement("button")
	closeAlertButton.type = "button"
	closeAlertButton.style.marginLeft = "20px"
	closeAlertButton.style.cursor = "pointer"
	closeAlertButton.style.backgroundColor = "rgba(255,255,255,0.2)"
	closeAlertButton.style.border = "1px solid rgba(255,255,255,0.5)"
	closeAlertButton.style.borderRadius = "4px"
	closeAlertButton.style.color = "#ffffff"
	closeAlertButton.style.font = "inherit"
	closeAlertButton.style.fontSize = "13px"
	closeAlertButton.style.fontWeight = "600"
	closeAlertButton.style.padding = "4px 12px"
	closeAlertButton.style.verticalAlign = "middle"
	closeAlertButton.textContent = 'Close'
	alertDiv.appendChild(closeAlertButton)
	alertContainer.appendChild(alertDiv)
	closeAlertButton.addEventListener('click', async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'roproAlert',
			element: 'alert_dismiss_button',
			tag: 'BUTTON',
			text: 'Close',
			page: location.pathname
		});
		_alertDismissedThisSession = true
		alertDiv.remove()
		var wrote = await setSyncStorage("alreadyAlerted", rpAlert)
		if (!wrote) {
			await setLocalStorage("alreadyAlerted", rpAlert)
		}
	})
}

var roproLastThemeConfig = null
var roproThemeFrameCreationPending = false

function waitForContainerMain(isNonStandardHost, callback) {
	var existing = document.getElementById('container-main')
	if (existing != null) {
		callback(existing)
		return
	}
	if (isNonStandardHost && document.body != null) {
		callback(document.body)
		return
	}
	var observer = new MutationObserver(function() {
		var container = document.getElementById('container-main')
		if (container != null) {
			observer.disconnect()
			callback(container)
			return
		}
	})
	if (document.body != null) {
		observer.observe(document.body, {childList: true, subtree: true})
	} else {
		document.addEventListener('DOMContentLoaded', function() {
			var container = document.getElementById('container-main')
			if (container != null) {
				callback(container)
				return
			}
			if (isNonStandardHost && document.body != null) {
				callback(document.body)
				return
			}
			observer.observe(document.body, {childList: true, subtree: true})
		}, {once: true})
	}
	setTimeout(function() {
		observer.disconnect()
		if (document.getElementById('container-main') != null) {
			callback(document.getElementById('container-main'))
		} else if (document.body != null) {
			callback(document.body)
		}
	}, 15000)
}

function roproRecreateThemeFrame() {
	if (roproLastThemeConfig == null) {
		return
	}
	if (document.getElementById('roproThemeFrame') != null || roproThemeFrameCreationPending) {
		return
	}
	addGlobalThemeMain(roproLastThemeConfig)
}

function addGlobalThemeMain(theme) {
	roproLastThemeConfig = theme
	if (document.getElementById('roproThemeFrame') != null || roproThemeFrameCreationPending) {
		return
	}
	roproThemeFrameCreationPending = true
	var isCommunitiesThemeRoute = isCommunitiesLayoutPage()
	var isCreateHub = isCreateHubPage()
	var isFallbackHost = isFallbackThemeHost()
	var isNonStandardHost = isCreateHub || isFallbackHost
	var isVersion2Theme = theme.hasOwnProperty('version') && theme['version'] == 2
	if (isCreateHub && isVersion2Theme) {
		injectCreateHubThemeStyles()
	} else if (isFallbackHost && isVersion2Theme) {
		injectFallbackHostThemeStyles()
	}
	if (theme.hasOwnProperty('version') && theme['version'] == 2) {
		myTheme = theme
		var themeUrlOptions = {
			hardCache: true,
			h: theme.hasOwnProperty('h') ? parseInt(theme['h']) : null,
			s: theme.hasOwnProperty('s') ? parseFloat(theme['s']) : null,
			l: theme.hasOwnProperty('l') ? parseFloat(theme['l']) : null
		}
		var frameUrl = roproApiAdapter.buildThemeFrameUrl(theme['name'], Object.assign({}, themeUrlOptions, {video: theme['name'].endsWith('.mp4')}))
		var safeFrameUrl = typeof roproApiAdapter.getSafeThemeFrameUrl === "function"
			? roproApiAdapter.getSafeThemeFrameUrl(frameUrl)
			: frameUrl
		if (safeFrameUrl == null) {
			roproThemeFrameCreationPending = false
			return
		}
		var frame = document.createElement('iframe')
		frame.id = "roproThemeFrame"
		frame.setAttribute("frameborder", "0")
		frame.setAttribute("style", "top:0;left:0;position:absolute;border:0;width:100%;height:100%;z-index:-1;")
		frame.src = safeFrameUrl
		waitForContainerMain(isNonStandardHost, function(mainContainer) {
			if (document.getElementById('roproThemeFrame') != null) {
				roproThemeFrameCreationPending = false
				return
			}
			mainContainer.appendChild(frame)
			roproThemeFrameCreationPending = false
			if (mainContainer.id === 'container-main') {
				if (isCommunitiesThemeRoute) {
					mainContainer.style.borderRadius = ""
					applyCommunitiesThemeSpacing(mainContainer)
				} else {
					mainContainer.style.borderRadius = "20px"
					setThemeContainerFramePadding(mainContainer, "20px")
				}
			}
		})
	} else {
		themeName = theme['name']
		profileThemeName = theme['name']
		if ('repeat' in theme){
			repeat = theme['repeat']
		} else {
			repeat = "repeat"
		}
		if ('width' in theme) {
			width = theme['width']
		} else {
			width = "100%"
		}
		if ('color' in theme) {
			color = theme['color']
		} else {
			color = ""
		}
			themeImages = theme['images'].split(",")
			var safeThemeImageOne = ""
			var safeThemeImageTwo = ""
			if (typeof roproApiAdapter !== "undefined" && roproApiAdapter != null && typeof roproApiAdapter.getSafeImageUrl === "function") {
				safeThemeImageOne = roproApiAdapter.getSafeImageUrl(themeImages[0]) || ""
				safeThemeImageTwo = roproApiAdapter.getSafeImageUrl(themeImages[1]) || ""
			}
			waitForContainerMain(isNonStandardHost, function(mainContainer) {
				if (document.getElementById('roproThemeFrame') != null) {
					roproThemeFrameCreationPending = false
					return
				}
				roproThemeFrameCreationPending = false
				mainContainer.classList.add("ropro-theme")
				if (themeImages.length == 1) {
					mainContainer.style.backgroundImage = safeThemeImageOne.length > 0 ? `url(${safeThemeImageOne})` : "none"
					mainContainer.style.backgroundSize = width
				} else {
					if (safeThemeImageOne.length > 0 && safeThemeImageTwo.length > 0) {
						mainContainer.style.backgroundImage = `url(${safeThemeImageOne}), url(${safeThemeImageTwo})`
						mainContainer.style.backgroundPosition = "left top, right top"
						if (width == "100% 100%") {
							mainContainer.style.backgroundSize = "50% 100%"
						} else {
							mainContainer.style.backgroundSize = "50%"
						}
						if (repeat == "repeat") {
							repeat = "repeat-y"
						}
					} else if (safeThemeImageOne.length > 0) {
						mainContainer.style.backgroundImage = `url(${safeThemeImageOne})`
						mainContainer.style.backgroundSize = width
					} else if (safeThemeImageTwo.length > 0) {
						mainContainer.style.backgroundImage = `url(${safeThemeImageTwo})`
						mainContainer.style.backgroundSize = width
					} else {
						mainContainer.style.backgroundImage = "none"
					}
				}
				mainContainer.style.backgroundColor = color
				mainContainer.style.backgroundRepeat = repeat
				if (mainContainer.id === 'container-main') {
					if (isCommunitiesThemeRoute) {
						applyCommunitiesThemeSpacing(mainContainer)
					} else {
						setThemeContainerFramePadding(mainContainer, "20px")
					}
				}
			})
		}
	if (!isNonStandardHost) {
		var myInterval2 = setInterval(function(){
			var contentContainer = getThemeVisualPrimaryContentContainer()
			if (contentContainer == null) {
				return
			} else {
				clearInterval(myInterval2)
			}
				if (isCommunitiesThemeRoute) {
					contentContainer.style.padding = ""
					contentContainer.style.borderRadius = ""
				} else {
				contentContainer.style.padding = "20px"
				contentContainer.style.borderRadius = "10px"
			}
		}, 50)
		var myInterval3 = setInterval(function(){
			right = document.getElementById('Skyscraper-Abp-Right')
			left = document.getElementById('Skyscraper-Abp-Left')
			if (right == null && left == null) {
				return
			} else {
				clearInterval(myInterval3)
			}
		if (window.location.href.includes('/home') || (window.location.href.match('/games/[0-9]+/') != null && window.location.href.match('/games/[0-9]+/').length > 0)) {
			document.getElementById('Skyscraper-Abp-Right').style.marginRight = "-200px"
			document.getElementById('Skyscraper-Abp-Left').style.marginLeft = "-185px"
		}
	}, 50)
	}
}

