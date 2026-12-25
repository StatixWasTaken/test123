async function addThemeMain(theme) {
	if (document.documentElement != null) {
		document.documentElement.classList.add('ropro-profile-theme-active')
		document.documentElement.classList.remove('ropro-profile-theme-loading')
	}
	if (document.body != null) {
		document.body.classList.add('ropro-profile-theme-active')
		document.body.classList.remove('ropro-profile-theme-loading')
	}
	if (theme.hasOwnProperty('version') && theme['version'] == 2) {
		var div = document.createElement('div')
		var themeName = typeof theme['name'] == "string" ? stripTags(theme['name']) : ""
		var themeUrlOptions = {
			hardCache: myUserID == profileUserID,
			h: theme.hasOwnProperty('h') ? parseInt(theme['h']) : null,
			s: theme.hasOwnProperty('s') ? parseFloat(theme['s']) : null,
			l: theme.hasOwnProperty('l') ? parseFloat(theme['l']) : null
		}
		if (themeName.includes('.mp4')) {
			themeName = myUserID != profileUserID ? themeName.replace('_4K.mp4', '_HD.mp4') : themeName
		}
		var rawThemeFrameUrl = roproApiAdapter.buildThemeFrameUrl(themeName, Object.assign({}, themeUrlOptions, {video: themeName.includes('.mp4')}))
		var safeThemeFrameUrl = typeof roproApiAdapter.getSafeThemeFrameUrl == "function" ? roproApiAdapter.getSafeThemeFrameUrl(rawThemeFrameUrl) : rawThemeFrameUrl
		if (safeThemeFrameUrl == null) {
			return
		}
		var frame = document.createElement('iframe')
		frame.id = "roproThemeFrame"
		frame.setAttribute("frameborder", "0")
		frame.setAttribute("style", "top:0;left:0;position:absolute;border:0;width:100%;height:100%;z-index:-1;")
		if (theme.hasOwnProperty('h')) {
			frame.setAttribute("h", String(parseInt(theme['h'])))
		}
		if (theme.hasOwnProperty('s')) {
			frame.setAttribute("s", String(parseFloat(theme['s'])))
		}
		if (theme.hasOwnProperty('l')) {
			frame.setAttribute("l", String(parseFloat(theme['l'])))
		}
		frame.src = safeThemeFrameUrl
		div.appendChild(frame)
		document.getElementById('container-main').appendChild(div.childNodes[0])
		mainContainer = document.getElementById('container-main')
		profileContainer = document.getElementsByClassName('profile-container')[0]
		if (profileContainer != null) {
			profileContainer.style.padding = "24px"
			profileContainer.style.paddingTop = "10px"
		}
		mainContainer.style.borderRadius = "20px"
		setThemeContainerFramePadding(mainContainer, "24px")
		if (document.getElementById('accoutrements-slider') != null) {
			document.getElementById('accoutrements-slider').setAttribute('style', 'width:470px;transform:scale(0.95);margin-left:-7px;')
		}
		contentContainer = document.getElementsByClassName('content')
		contentContainer = contentContainer[0]
		contentContainer.style.borderRadius = "10px"
		profileThemeName = theme['name']
		accoutrementsContainer = document.getElementsByClassName('accoutrement-items-container')
		if (accoutrementsContainer.length > 0) {
			accoutrementsContainer[0].setAttribute('style', 'width:105%;transform:scale(0.95);margin-left:-2.5%;')
		}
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
			mainContainer = document.getElementById('container-main')
			profileContainer = document.getElementsByClassName('profile-container')[0]
			if (profileContainer != null) {
				profileContainer.style.padding = "24px"
				profileContainer.style.paddingTop = "10px"
			}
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
		mainContainer.style.borderRadius = "20px"
		setThemeContainerFramePadding(mainContainer, "24px")
			accoutrementsContainer = document.getElementsByClassName('accoutrement-items-container')
			if (accoutrementsContainer.length > 0) {
				accoutrementsContainer[0].setAttribute('style', 'width:105%;transform:scale(0.95);margin-left:-2.5%;')
			}
			contentContainer = document.getElementsByClassName('content')
			contentContainer = contentContainer[0]
			contentContainer.style.borderRadius = "10px"
		}
		favoritesContainer = document.getElementsByClassName('favorite-games-container')
		for (var i = 0; i < favoritesContainer.length; i++) {
			favoritesContainer[i].style.overflowX = 'hidden'
		}
	var foregroundOpacity = await getStorage('foregroundOpacity')
	if (typeof foregroundOpacity == 'undefined' || foregroundOpacity === null || foregroundOpacity === "") {
		foregroundOpacity = 1
	}
	var parsedForegroundOpacity = parseFloat(foregroundOpacity)
	if (isNaN(parsedForegroundOpacity)) {
		parsedForegroundOpacity = 1
	}
	setForegroundOpacity(parsedForegroundOpacity)
	if (parsedForegroundOpacity < 1) {
		if (document.getElementById('game-details-carousel-container') != null) {
			document.getElementById('game-details-carousel-container').style.borderRadius = "10px"
		}
	}
	var backdropBlur = await getStorage('backdropBlur')
	if (typeof backdropBlur == 'undefined' || backdropBlur === null || backdropBlur === "") {
		backdropBlur = 0
	}
	var parsedBackdropBlur = parseInt(backdropBlur)
	if (isNaN(parsedBackdropBlur)) {
		parsedBackdropBlur = 0
	}
	if (parsedBackdropBlur > 0) {
		setBackdropBlur(parsedBackdropBlur)
	}
}

