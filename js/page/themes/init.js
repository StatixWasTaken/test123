   
async function removeFlaggedThemesForUnder13(themeList) {
	var restrictSettings = true
	try {
		var stored = await chrome.storage.sync.get("restrictSettings")
		if (stored != null && typeof stored === "object") {
			restrictSettings = stored.restrictSettings
		} else {
			console.warn("RoPro Themes: the age read gave no result, so the flagged themes stay hidden.")
		}
	} catch (error) {
		console.warn("RoPro Themes: the age read failed, so the flagged themes stay hidden.", error)
	}
	var pageMarksUnder13 = document.querySelector('meta[name="user-data"][data-isunder13="true"]') != null
	if (restrictSettings === false && !pageMarksUnder13) {
		return themeList
	}
	return themeList.filter(function(themeItem) {
		return themeItem.flag === false
	})
}

async function loadThemesV2() {
	var themeLoaderId = "profileThemesLoader"
	try {
		var themesPayload = await fetchThemesV2()
		if (roproApiAdapter.isVerificationRequired(themesPayload)) {
			roproApiAdapter.showVerificationPrompt(document.getElementById("roproThemeContainer"), {
				surface: "themes_default",
				message: "Verify your RoPro user. Then reload this page to see the default themes."
			})
			return
		}
		roproApiAdapter.removeVerificationPrompt(document.getElementById("roproThemeContainer"))
		var safeThemes = Array.isArray(themesPayload) ? themesPayload : (themesPayload != null && Array.isArray(themesPayload.themes) ? themesPayload.themes : [])
		var normalizedThemes = []
		for (var t = 0; t < safeThemes.length; t++) {
			var normalizedTheme = sanitizeThemePayload(safeThemes[t])
			if (normalizedTheme != null) {
				normalizedThemes.push(normalizedTheme)
			}
		}
		normalizedThemes = await removeFlaggedThemesForUnder13(normalizedThemes)
		shuffle(normalizedThemes)
		moveSelectedThemeToFront(normalizedThemes, "default")
		var profileThemeCardBox = document.getElementById('profileThemeCardBox')
		var profileRightArrow = document.getElementById('themesRightArrow')
		var profileLeftArrow = document.getElementById('themesLeftArrow')
		if (profileThemeCardBox == null) {
			return
		}
		profileThemeCardBox.innerHTML = ""
		for(var i = 0; i < normalizedThemes.length; i++) {
			addThemeCard(normalizedThemes[i])
		}
		refreshThemeCardSelectionUI()
		profileThemeCardBox.style.left = "0px"
		var themeWidth = 170;
		var themeContainer = document.getElementById('roproThemeContainer')
		var themeStep = Math.floor(((themeContainer != null ? themeContainer.offsetWidth : 0) - 100) / themeWidth);
		if (themeStep < 1) {
			themeStep = 1
		}
		if (profileThemeCardBox.parentNode != null) {
			profileThemeCardBox.parentNode.style.width = "calc(" + parseInt(themeWidth) + "px * " + themeStep + ")"
		}
		if (profileRightArrow != null) {
			profileRightArrow.onclick = function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'profileThemes',
					element: 'profile_theme_scroll_right',
					tag: 'BUTTON',
					page: location.pathname
				});
				if (parsePxValue(profileThemeCardBox.style.left) < -1 * normalizedThemes.length * themeWidth + themeStep * themeWidth * 2) {
					profileThemeCardBox.style.left = "0px"
				} else {
					profileThemeCardBox.style.left = (parsePxValue(profileThemeCardBox.style.left) - themeStep * themeWidth) + "px"
				}
			}
		}
		if (profileLeftArrow != null) {
			profileLeftArrow.onclick = function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'profileThemes',
					element: 'profile_theme_scroll_left',
					tag: 'BUTTON',
					page: location.pathname
				});
				if (parsePxValue(profileThemeCardBox.style.left) >= 0) {
					profileThemeCardBox.style.left = (-1 * normalizedThemes.length * themeWidth + themeStep * themeWidth) + "px"
				} else {
					profileThemeCardBox.style.left = (parsePxValue(profileThemeCardBox.style.left) + themeStep * themeWidth) + "px"
				}
			}
		}
	} finally {
		removeSectionLoader(themeLoaderId)
	}
}

async function loadVideoThemesV2() {
	var videoThemeLoaderId = "videoThemesLoader"
	try {
		var themesPayload = await fetchVideoThemesV2()
		if (roproApiAdapter.isVerificationRequired(themesPayload)) {
			roproApiAdapter.showVerificationPrompt(document.getElementById("roproVideoThemeContainer"), {
				surface: "themes_animated",
				message: "Verify your RoPro user. Then reload this page to see the animated themes."
			})
			return
		}
		roproApiAdapter.removeVerificationPrompt(document.getElementById("roproVideoThemeContainer"))
		var safeThemes = Array.isArray(themesPayload) ? themesPayload : (themesPayload != null && Array.isArray(themesPayload.themes) ? themesPayload.themes : [])
		var normalizedThemes = []
		for (var i = 0; i < safeThemes.length; i++) {
			var normalizedTheme = sanitizeThemePayload(safeThemes[i])
			if (normalizedTheme != null) {
				normalizedThemes.push(normalizedTheme)
			}
		}
		normalizedThemes = await removeFlaggedThemesForUnder13(normalizedThemes)
		shuffle(normalizedThemes)
		moveSelectedThemeToFront(normalizedThemes, "video")
		var videoThemeCardBox = document.getElementById('videoThemeCardBox')
		var videoRightArrow = document.getElementById('videoThemesRightArrow')
		var videoLeftArrow = document.getElementById('videoThemesLeftArrow')
		if (videoThemeCardBox == null) {
			return
		}
		videoThemeCardBox.innerHTML = ""
		for (var i = 0; i < normalizedThemes.length; i++) {
			addVideoThemeCard(normalizedThemes[i])
		}
		refreshThemeCardSelectionUI()
		videoThemeCardBox.style.left = "0px"
		var themeWidth = 170;
		var videoContainer = document.getElementById('roproVideoThemeContainer')
		var themeStep = Math.floor(((videoContainer != null ? videoContainer.offsetWidth : 0) - 100) / themeWidth);
		if (themeStep < 1) {
			themeStep = 1
		}
		if (videoThemeCardBox.parentNode != null) {
			videoThemeCardBox.parentNode.style.width = "calc(" + parseInt(themeWidth) + "px * " + themeStep + ")"
		}
		if (videoRightArrow != null) {
			videoRightArrow.onclick = function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'animatedProfileThemes',
					element: 'video_theme_scroll_right',
					tag: 'BUTTON',
					page: location.pathname
				});
				if (parsePxValue(videoThemeCardBox.style.left) < -1 * normalizedThemes.length * themeWidth + themeStep * themeWidth * 2) {
					videoThemeCardBox.style.left = "0px"
				} else {
					videoThemeCardBox.style.left = (parsePxValue(videoThemeCardBox.style.left) - themeStep * themeWidth) + "px"
				}
			}
		}
		if (videoLeftArrow != null) {
			videoLeftArrow.onclick = function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'animatedProfileThemes',
					element: 'video_theme_scroll_left',
					tag: 'BUTTON',
					page: location.pathname
				});
				if (parsePxValue(videoThemeCardBox.style.left) >= 0) {
					videoThemeCardBox.style.left = (-1 * normalizedThemes.length * themeWidth + themeStep * themeWidth) + "px"
				} else {
					videoThemeCardBox.style.left = (parsePxValue(videoThemeCardBox.style.left) + themeStep * themeWidth) + "px"
				}
			}
		}
	} finally {
		removeSectionLoader(videoThemeLoaderId)
	}
}

async function doMain() {
	startThemes404Suppression()
	var containerInterval
	var contentInterval
	contentInterval = setInterval(async function() {
		clearInterval(contentInterval)
		try{
			var contentContainer = document.getElementsByClassName('content')[0]
			if (contentContainer != null) {
				contentContainer.style.height = "initial"
			}
			var shellReady = await ensureThemesUi()
			if (!shellReady) {
				throw new Error("Theme page shell not ready")
			}
			await loadThemesV2()
			await loadVideoThemesV2()
			RoProBreadcrumb.log('feature', 'injected', { feature: 'profileThemeVisible', page: location.pathname });
			dismissRobloxThemes404Overlay()
			document.title = 'RoPro Themes'
		}catch{
			setTimeout(function(){ doMain() }, 750)
		} finally {
			if (containerInterval != null) {
				clearInterval(containerInterval)
				containerInterval = null
			}
			stopThemes404Suppression()
			removeThemeLoaders()
		}
	}, 500)
	containerInterval = setInterval(function() {
		if (document.getElementById('container-main') != null) {
			clearInterval(containerInterval)
		}
	}, 100)
}

var themesUiInitialized = false

function isThemesUiReady() {
	return document.getElementById('profileThemeCardBox') != null
		&& document.getElementById('videoThemeCardBox') != null
		&& document.getElementById('roproThemeContainer') != null
}

async function ensureThemesUi() {
	if (themesUiInitialized && isThemesUiReady()) {
		return true
	}
	if (themesUiInitialized && !isThemesUiReady()) {
		themesUiInitialized = false
	}
	var contentNode = document.getElementsByClassName('content')[0]
	if (contentNode == null) {
		return false
	}
	try {
		await addThemeBox()
		themesUiInitialized = isThemesUiReady()
	} catch (_) { catchAndLog("ERR-PG-5145", "ensure_themes_ui")(_); }
	return themesUiInitialized
}

doMain()
