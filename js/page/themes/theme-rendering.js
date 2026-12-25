
function isThemeRemoveSuccessResponse(response) {
	return response == "SUCCESSFULLY_REMOVED" || response == "SUCCESSFULLY REMOVED"
}

async function doThemeResponse(response){
	var responseElement = document.getElementById('themeResponseText')
	if (responseElement == null) {
		return
	}
	response = typeof response == "string" ? response : ""
	responseElement.style.marginBottom = "10px"
	if (response == "ERROR: NOT SUBSCRIBED") {
		responseElement.innerText = "Error: Animated themes are available on RoPro Plus and RoPro Rex."
		var upgradeButton = document.createElement("button")
		upgradeButton.setAttribute("type", "button")
		upgradeButton.setAttribute("class", "btn-primary-md ng-binding")
		upgradeButton.style.display = "inline-block"
		upgradeButton.style.marginLeft = "6px"
		upgradeButton.innerText = "Upgrade"
		upgradeButton.addEventListener("click", function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'profileThemes',
				element: 'theme_upgrade_button',
				tag: 'BUTTON',
				text: 'Upgrade',
				page: location.pathname
			});
			showThemesUpgradeModal()
		})
		responseElement.appendChild(document.createTextNode(" "))
		responseElement.appendChild(upgradeButton)
	} else if(isThemeRemoveSuccessResponse(response)) {
		responseElement.innerText = 'Changes Saved'
		await setStorage("globalTheme", "")
	} else if(response == "SUCCESS") {
		responseElement.innerText = 'Changes Saved'
		var myId = await getStorage('rpUserID')
		if (typeof myId != "undefined" && await fetchSetting('globalThemes')) {
			var data = await fetchTheme(parseInt(myId))
			if (data.theme != null) {
				var normalizedTheme = parseThemePayload(data.theme)
				if (normalizedTheme != null) {
					await setStorage("globalTheme", JSON.stringify(normalizedTheme))
				} else {
					await setStorage("globalTheme", "")
				}
			}
		}
	} else if(response.startsWith("ERROR_INFO: ")) {
		var responseText = response.replace("ERROR_INFO: ", "")
		responseElement.innerText = stripTags(responseText)
	} else {
		responseElement.innerText = 'Error: Unknown error, please try again later.'
	}
}

async function addThemeBox() {
	var content = document.getElementsByClassName('content')[0]
	// eslint-disable-next-line no-unsanitized/method -- fixed template, no outside value
	content.insertAdjacentHTML('beforeend', profileThemeBoxHTML)
	bindThemesUpgradeModalCtas()
	hasThemeDraftChanges = false
	hasThemeSelectionCleared = false
	selectedThemeData = null
	persistedThemeData = null
	storedGlobalThemeData = null
	hasPersistedOrGlobalTheme = false
	var userID = await getStorage("rpUserID")
	if (!isPositiveInteger(userID)) {
		userID = await getUserId()
	}
	if (isPositiveInteger(userID)) {
		persistedThemeData = await fetchTheme(parseInt(userID))
	}
	themeVisibilitySelection = normalizeThemeVisibilitySelection({
		globalThemes: await fetchSetting('globalThemes') === true,
		profileThemeVisible: await fetchSetting('profileThemeVisible') !== false
	})
	initialThemeVisibilitySelection = normalizeThemeVisibilitySelection(themeVisibilitySelection)
	setThemeVisibilityMode(themeVisibilitySelection)
	var storedGlobalTheme = await getStorage("globalTheme")
	storedGlobalThemeData = parseThemePayload(storedGlobalTheme)
	hasPersistedOrGlobalTheme = hasPersistedTheme(persistedThemeData)
		|| (themeVisibilitySelection.globalThemes && storedGlobalThemeData != null)
	syncThemeActionState()
	refreshThemeCardSelectionUI()
	var initialPreviewTheme = getCurrentThemePreviewData()
	if (document.getElementById('themeResponseText') != null) {
		document.getElementById('themeResponseText').textContent = ""
	}
	colorAdjustments = {h: 0, s: 1, l: 1}
	var existingThemeFrame = document.getElementById('roproThemeFrame')
	if (existingThemeFrame != null) {
		var frameHue = parseInt(existingThemeFrame.getAttribute('h'), 10)
		var frameSaturation = parseFloat(existingThemeFrame.getAttribute('s'))
		var frameLightness = parseFloat(existingThemeFrame.getAttribute('l'))
		if (Number.isFinite(frameHue)) {
			colorAdjustments['h'] = frameHue
		}
		if (Number.isFinite(frameSaturation)) {
			colorAdjustments['s'] = frameSaturation
		}
		if (Number.isFinite(frameLightness)) {
			colorAdjustments['l'] = frameLightness
		}
	} else if (initialPreviewTheme != null) {
		applyThemeColorAdjustmentsFromTheme(initialPreviewTheme)
	}
	if (existingThemeFrame == null && initialPreviewTheme != null) {
		addTheme(initialPreviewTheme, {markDraft: false, updateSelection: false})
	}
	var animatedThemesGate = await fetchThemeVisualGate("animatedProfileThemes")
	themeVisualGates.animatedProfileThemes = animatedThemesGate
	if (isThemeVisualGateAllowed(animatedThemesGate)) {
		RoProBreadcrumb.log('feature', 'injected', { feature: 'animatedProfileThemes', page: location.pathname });
		document.getElementById('video-upgrade-button').style = "float:right;border:none;border-radius:10px;"
		document.getElementById('video-upgrade-button').innerHTML = `<div style="float:right;margin-left:5px;font-size:20px;margin-top:-7px;margin-right:35px;font-weight:bold;">4K</div><button style="float:right;transform:scale(1.2);margin-right:5px;margin-top:-5px;border-radius:7px;" id="video-theme-toggle" class="ropro-video-toggle btn-toggle">
		<span class="toggle-flip" style="border-radius:7px;"></span>
		<span id="toggle-on" class="toggle-on"></span>
		<span id="toggle-off" class="toggle-off"></span>
		</button><div style="float:right;margin-right:10px;font-size:20px;margin-top:-7px;font-weight:bold;">HD</div><br><p style="float:right;font-size:10px;margin-right:0px;text-align:center;">4K will cause lag on some devices, HD video themes are recommended; other users will see your theme in HD</p>`
		var themeFrameNode = document.getElementById('roproThemeFrame')
		var themeFrameSrc = themeFrameNode == null ? "" : themeFrameNode.getAttribute('src')
		setVideoThemeToggleState(document.getElementById('video-theme-toggle'), themeFrameSrc != null && themeFrameSrc.includes('_4K.mp4'))
		$('.ropro-video-toggle').click(function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'animatedProfileThemes',
				element: 'video_quality_toggle',
				tag: 'BUTTON',
				page: location.pathname
			});
			var currentThemeFrame = document.getElementById('roproThemeFrame')
			var currentThemeFrameSrc = currentThemeFrame == null ? null : currentThemeFrame.getAttribute('src')
			if (currentThemeFrameSrc == null) {
				return
			}
			if (currentThemeFrameSrc.includes('_4K.mp4')) {
				setTimeout(function() {
					setVideoThemeToggleState(document.getElementById('video-theme-toggle'), false)
				}, 100)
				currentThemeFrame.setAttribute('src', currentThemeFrameSrc.replace('_4K.mp4', '_HD.mp4'))
				markThemeDraftChanges()
			} else if (currentThemeFrameSrc.includes('_HD.mp4')) {
				setTimeout(function() {
					setVideoThemeToggleState(document.getElementById('video-theme-toggle'), true)
				}, 100)
				currentThemeFrame.setAttribute('src', currentThemeFrameSrc.replace('_HD.mp4', '_4K.mp4'))
				markThemeDraftChanges()
			}
		})
	} else {
		var videoUpgradeButton = document.getElementById('video-upgrade-button')
		if (videoUpgradeButton != null) {
			if (isThemeVisualGateUpsellEligible(animatedThemesGate)) {
				videoUpgradeButton.style.display = ""
			} else {
				videoUpgradeButton.style.display = "none"
			}
		}
	}
	document.getElementById('saveTheme').addEventListener("click", async function(){
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'profileThemes',
			element: 'save_theme_button',
			tag: 'BUTTON',
			text: 'Save Theme',
			page: location.pathname
		});
			if (!(await checkVerification())) {
				roproApiAdapter.showVerificationPrompt(document.getElementById("themeVerificationPrompt"), {
					surface: "themes_save",
					message: "Verify your RoPro user to change your theme."
				})
				return
			}
			roproApiAdapter.removeVerificationPrompt(document.getElementById("themeVerificationPrompt"))
			var userID = await getStorage("rpUserID")
			if (!this.classList.contains('ropro-theme-action-btn-save')) {
				var removeResponse = await saveTheme(userID, "remove")
				await doThemeResponse(removeResponse)
				document.getElementById('container-main').style.backgroundImage = ""
				document.getElementById('container-main').style.backgroundColor = ""
				if (document.getElementById('roproThemeFrame') != null) {
					document.getElementById('roproThemeFrame').remove()
				}
				await setStorage("globalTheme", "")
				await persistThemeVisibilitySelection({globalThemes: false, profileThemeVisible: false})
				persistedThemeData = {theme: null}
				storedGlobalThemeData = null
				selectedThemeData = null
				hasThemeDraftChanges = false
				hasThemeSelectionCleared = false
				hasPersistedOrGlobalTheme = false
				refreshThemeCardSelectionUI()
				syncThemeActionState()
				return
			}

		document.getElementById('themeResponseText').textContent = ""
		var visibilitySelection = normalizeThemeVisibilitySelection(themeVisibilitySelection)
		if (!hasAnyThemeVisibilityEnabled(visibilitySelection) && hasThemeVisibilityValidationTarget()) {
			setThemeVisibilityValidationState(true)
			return
		}
			var enablingProfileVisibility = visibilitySelection.profileThemeVisible
				&& !initialThemeVisibilitySelection.profileThemeVisible
			var enablingGlobalVisibility = visibilitySelection.globalThemes
				&& !initialThemeVisibilitySelection.globalThemes
			var selectedThemeForStorage = getSelectedThemeForStorage()
			var preSaveThemeForGlobalStorage = getThemeForGlobalStorage()
			var persistedThemeExists = hasPersistedTheme(persistedThemeData)
			var profileOperationPerformed = false
			var response = null
			if (visibilitySelection.globalThemes
				&& !hasThemeSelectionCleared
				&& selectedThemeForStorage == null
				&& preSaveThemeForGlobalStorage == null) {
				var refreshedPersistedThemeData = await fetchTheme(parseInt(userID))
				if (refreshedPersistedThemeData != null && typeof refreshedPersistedThemeData == "object") {
					persistedThemeData = refreshedPersistedThemeData
					persistedThemeExists = hasPersistedTheme(persistedThemeData)
					if (persistedThemeExists) {
						preSaveThemeForGlobalStorage = getThemeForGlobalStorage()
					}
				}
			}

		if (visibilitySelection.profileThemeVisible) {
			if (selectedThemeForStorage != null) {
				var themeName = typeof selectedThemeForStorage['name'] == "string" ? selectedThemeForStorage['name'] : profileThemeName
				if (typeof themeName != "string" || themeName.length == 0) {
					document.getElementById('themeResponseText').innerText = "Select a theme before saving."
					return
				}
				response = await saveTheme(userID, themeName, 2)
				profileOperationPerformed = true
				await doThemeResponse(response)
				if (response != "SUCCESS") {
					return
				}
				persistedThemeData = await fetchTheme(parseInt(userID))
				persistedThemeExists = hasPersistedTheme(persistedThemeData)
			} else if (hasThemeSelectionCleared && persistedThemeExists) {
				response = await saveTheme(userID, "remove")
				profileOperationPerformed = true
				await doThemeResponse(response)
				if (!isThemeRemoveSuccessResponse(response)) {
					return
				}
				persistedThemeData = {theme: null}
				persistedThemeExists = false
			} else if (enablingProfileVisibility && !hasThemeSelectionCleared && !persistedThemeExists) {
				var profileFallbackTheme = preSaveThemeForGlobalStorage
				var fallbackThemeName = profileFallbackTheme != null && typeof profileFallbackTheme.name == "string"
					? stripTags(profileFallbackTheme.name)
					: ""
				if (fallbackThemeName.length > 0) {
					var fallbackThemeVersion = 2
					if (profileFallbackTheme != null && profileFallbackTheme.hasOwnProperty('version')) {
						var parsedFallbackVersion = parseInt(profileFallbackTheme.version)
						fallbackThemeVersion = parsedFallbackVersion == 1 ? 1 : 2
					}
					response = await saveTheme(userID, fallbackThemeName, fallbackThemeVersion)
					profileOperationPerformed = true
					await doThemeResponse(response)
					if (response != "SUCCESS") {
						return
					}
					persistedThemeData = await fetchTheme(parseInt(userID))
					persistedThemeExists = hasPersistedTheme(persistedThemeData)
				}
			}
		} else if (persistedThemeExists) {
			response = await saveTheme(userID, "remove")
			profileOperationPerformed = true
			await doThemeResponse(response)
			if (!isThemeRemoveSuccessResponse(response)) {
				return
			}
			persistedThemeData = {theme: null}
			persistedThemeExists = false
		}

		var themeForGlobalStorage = null
		if (visibilitySelection.globalThemes) {
			if (selectedThemeForStorage != null) {
				themeForGlobalStorage = selectedThemeForStorage
			} else if (!hasThemeSelectionCleared) {
				themeForGlobalStorage = preSaveThemeForGlobalStorage
			}
		}
		if (!visibilitySelection.profileThemeVisible) {
			if (visibilitySelection.globalThemes && themeForGlobalStorage != null) {
				await setStorage("globalTheme", JSON.stringify(themeForGlobalStorage))
				storedGlobalThemeData = cloneThemeData(themeForGlobalStorage)
			} else {
				await setStorage("globalTheme", "")
				storedGlobalThemeData = null
			}
			} else if (visibilitySelection.globalThemes && (profileOperationPerformed || persistedThemeExists || enablingGlobalVisibility)) {
				await updateGlobalTheme()
				var refreshedGlobalThemePayload = await getStorage("globalTheme")
				var refreshedGlobalThemeData = parseThemePayload(refreshedGlobalThemePayload)
				if (refreshedGlobalThemeData != null) {
					await setStorage("globalTheme", JSON.stringify(refreshedGlobalThemeData))
					storedGlobalThemeData = cloneThemeData(refreshedGlobalThemeData)
				} else if (themeForGlobalStorage != null) {
					await setStorage("globalTheme", JSON.stringify(themeForGlobalStorage))
					storedGlobalThemeData = cloneThemeData(themeForGlobalStorage)
				}
			}

		await persistThemeVisibilitySelection(visibilitySelection)
		if (!profileOperationPerformed) {
			document.getElementById('themeResponseText').innerText = "Changes Saved"
		}

		var foregroundOpacityInput = document.getElementById('foregroundOpacitySlider')
		var backdropBlurInput = document.getElementById('backdropBlurSlider')
		var rawOpacity = foregroundOpacityInput == null ? NaN : parseFloat(foregroundOpacityInput.value)
		var normalizedOpacity = normalizeThemeForegroundOpacity(rawOpacity)
		var rawBlur = backdropBlurInput == null ? NaN : parseInt(backdropBlurInput.value)
		if (!isFinite(rawBlur)) {
			rawBlur = 0
		}
		if (rawBlur < 0) {
			rawBlur = 0
		}
		if (rawBlur > 15) {
			rawBlur = 15
		}
		await setStorage("foregroundOpacity", normalizedOpacity)
		await setStorage("backdropBlur", rawBlur)
		await setStorage("colorAdjustments", colorAdjustments)
		hasThemeDraftChanges = false
		hasThemeSelectionCleared = false
		selectedThemeData = null
		var savedGlobalThemePayload = await getStorage("globalTheme")
		var savedGlobalThemeData = parseThemePayload(savedGlobalThemePayload)
		if (savedGlobalThemeData != null) {
			storedGlobalThemeData = savedGlobalThemeData
		} else if (visibilitySelection.globalThemes !== true) {
			storedGlobalThemeData = null
		}
		hasPersistedOrGlobalTheme = hasPersistedTheme(persistedThemeData)
			|| (visibilitySelection.globalThemes && storedGlobalThemeData != null)
		refreshThemeCardSelectionUI()
		syncThemeActionState()
		})
	themeVisualGates.themeColorAdjustments = await fetchThemeVisualGate("themeColorAdjustments")
	if (isThemeVisualGateAllowed(themeVisualGates.themeColorAdjustments)) {
		addColorAdjustments()
		RoProBreadcrumb.log('feature', 'injected', { feature: 'themeColorAdjustments', page: location.pathname });
	} else if (isThemeVisualGateUpsellEligible(themeVisualGates.themeColorAdjustments)) {
		var colorAdjustmentsUpsell = document.getElementById('hslUpsell')
		if (colorAdjustmentsUpsell != null) {
			colorAdjustmentsUpsell.style.display = ""
		}
	}
	var profileVisibilityButton = document.getElementById('theme-visibility-profile')
	var globalVisibilityButton = document.getElementById('theme-visibility-global')
	if (profileVisibilityButton != null && globalVisibilityButton != null) {
		globalVisibilityButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'globalThemes',
				element: 'theme_visibility_global_toggle',
				tag: 'BUTTON',
				page: location.pathname
			});
			themeVisibilitySelection.globalThemes = !themeVisibilitySelection.globalThemes
			setThemeVisibilityMode(themeVisibilitySelection)
			syncThemeActionState()
		})
		profileVisibilityButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'profileThemes',
				element: 'theme_visibility_profile_toggle',
				tag: 'BUTTON',
				page: location.pathname
			});
			themeVisibilitySelection.profileThemeVisible = !themeVisibilitySelection.profileThemeVisible
			setThemeVisibilityMode(themeVisibilitySelection)
			syncThemeActionState()
		})
	}
	document.getElementById('foregroundOpacitySlider').addEventListener('input', function() {
		var opacity = parseInt(this.value) / 100
		setForegroundOpacity(opacity)
		setSliderValueLabel(this, "%", this.value)
		markThemeDraftChanges()
	})
	var foregroundOpacity = await getStorage('foregroundOpacity')
	var normalizedOpacity = normalizeThemeForegroundOpacity(foregroundOpacity)
	var opacityValue = parseInt(normalizedOpacity * 100)
	document.getElementById('foregroundOpacitySlider').value = opacityValue
	setSliderValueLabel(document.getElementById('foregroundOpacitySlider'), "%", opacityValue)
	setForegroundOpacity(normalizedOpacity)
	document.getElementById('backdropBlurSlider').addEventListener('input', function() {
		var pixels = parseInt(this.value)
		setBackdropBlur(pixels)
		setSliderValueLabel(this, " px", pixels)
		markThemeDraftChanges()
	})
	var backdropBlur = await getStorage('backdropBlur')
	if (typeof backdropBlur != 'undefined') {
		var blurValue = parseInt(backdropBlur)
		document.getElementById('backdropBlurSlider').value = blurValue
		setSliderValueLabel(document.getElementById('backdropBlurSlider'), " px", blurValue)
		setBackdropBlur(parseInt(backdropBlur))
	}
}

function addTheme(theme, options) {
	if (theme == null || typeof theme != "object") {
		return
	}
	var normalizedTheme = cloneThemeData(theme)
	if (normalizedTheme == null) {
		return
	}
	var themeName = typeof normalizedTheme['name'] == "string" ? stripTags(normalizedTheme['name']) : ""
	if (themeName.length == 0) {
		return
	}
	var normalizedOptions = options != null && typeof options == "object" ? options : {}
	var shouldUpdateSelection = normalizedOptions.updateSelection !== false
	var shouldMarkDraft = normalizedOptions.markDraft !== false
	if (shouldUpdateSelection) {
		selectedThemeData = cloneThemeData(normalizedTheme)
		hasThemeSelectionCleared = false
	}
	var mainContainer = document.getElementById('container-main')
	if (mainContainer == null) {
		return
	}
	removeThemeCardPreviewVideos()
	var profileContainer = document.getElementsByClassName('content')[0]
	var contentContainer = document.getElementsByClassName('content')[0]

	if (normalizedTheme.hasOwnProperty('version') && normalizedTheme['version'] == 2) {
		myTheme = normalizedTheme
		profileThemeName = themeName
		var cleanedThemeName = themeName
		var isVideoTheme = cleanedThemeName.toLowerCase().endsWith('.mp4')
		var resolvedThemeName = cleanedThemeName
		if (isVideoTheme) {
			resolvedThemeName = resolveVideoThemeVariantName(cleanedThemeName, document.getElementById('video-theme-toggle'))
		}
		var frameOptions = {video: isVideoTheme, hardCache: isVideoTheme}
		var themeHue = parseInt(normalizedTheme['h'], 10)
		var themeSaturation = parseFloat(normalizedTheme['s'])
		var themeLightness = parseFloat(normalizedTheme['l'])
		if (Number.isFinite(themeHue)) {
			frameOptions.h = themeHue
		}
		if (Number.isFinite(themeSaturation)) {
			frameOptions.s = themeSaturation
		}
		if (Number.isFinite(themeLightness)) {
			frameOptions.l = themeLightness
		}
		var frameUrl = roproApiAdapter.buildThemeFrameUrl(resolvedThemeName, frameOptions)
		var safeFrameUrl = typeof roproApiAdapter.getSafeThemeFrameUrl == "function" ? roproApiAdapter.getSafeThemeFrameUrl(frameUrl) : frameUrl
		if (safeFrameUrl == null) {
			return
		}
		if (document.getElementById('roproThemeFrame') == null) {
			var frame = document.createElement("iframe")
			frame.id = "roproThemeFrame"
			frame.setAttribute("frameborder", "0")
			frame.setAttribute("style", "top:0;left:0;position:absolute;border:0;width:100%;height:100%;z-index:-1;")
			frame.src = safeFrameUrl
			mainContainer.appendChild(frame)
		} else {
			document.getElementById('roproThemeFrame').src = safeFrameUrl
		}
		if (profileContainer != null) {
			profileContainer.style.padding = "20px"
			profileContainer.style.paddingTop = "10px"
		}
		mainContainer.style.borderRadius = "20px"
		setThemeContainerFramePadding(mainContainer, "20px")
		if (document.getElementById('accoutrements-slider') != null) {
			document.getElementById('accoutrements-slider').setAttribute('style', 'width:470px;transform:scale(0.95);margin-left:-7px;')
		}
		if (contentContainer != null) {
			contentContainer.style.borderRadius = "10px"
		}
	} else {
		myTheme = null
		profileThemeName = themeName
		var repeat = sanitizeCssBackgroundRepeatValue(normalizedTheme['repeat'], "repeat")
		var width = sanitizeCssLengthValue(normalizedTheme['width'], "100%")
		var color = isHex(normalizedTheme['color']) ? "#" + String(normalizedTheme['color']).replace("#", "").substring(0, 6) : ""
		var themeImageString = typeof normalizedTheme['images'] == "string" ? normalizedTheme['images'] : ""
		var themeImages = themeImageString.length > 0 ? themeImageString.split(",") : []
		if (profileContainer != null) {
			profileContainer.style.padding = "20px"
			profileContainer.style.paddingTop = "10px"
		}
		if (themeImages.length == 1) {
			mainContainer.style.backgroundImage = sanitizeCssBackgroundImage(themeImages[0], "")
			mainContainer.style.backgroundSize = width
		} else if (themeImages.length > 1) {
			var firstThemeImage = sanitizeThemeImageSource(themeImages[0])
			var secondThemeImage = sanitizeThemeImageSource(themeImages[1])
			mainContainer.style.backgroundImage = sanitizeCssBackgroundImage(firstThemeImage) + ", " + sanitizeCssBackgroundImage(secondThemeImage)
			mainContainer.style.backgroundPosition = "left top, right top"
			if (width == "100% 100%") {
				mainContainer.style.backgroundSize = "50% 100%"
			} else {
				mainContainer.style.backgroundSize = "50%"
			}
			if (repeat == "repeat") {
				repeat = "repeat-y"
			}
		}
		mainContainer.style.backgroundColor = color
		mainContainer.style.backgroundRepeat = repeat
		mainContainer.style.borderRadius = "20px"
		setThemeContainerFramePadding(mainContainer, "20px")
		if (document.getElementById('accoutrements-slider') != null) {
			document.getElementById('accoutrements-slider').setAttribute('style', 'width:470px;transform:scale(0.95);margin-left:-7px;')
		}
		if (contentContainer != null) {
			contentContainer.style.borderRadius = "10px"
		}
	}
	setThemeVisibilityMode(themeVisibilitySelection)
	refreshThemeCardSelectionUI()
	if (shouldMarkDraft) {
		markThemeDraftChanges()
	} else {
		syncThemeActionState()
	}
}

function isPositiveInteger(n) {
	if (n == null) {
		return false
	}
	var normalized = String(n)
	return /^\d+$/.test(normalized) && parseInt(normalized, 10) > 0
}

function isHex(hex) {
	if (typeof hex != "string") {
		return false
	}
	hex = hex.replace("#", "")
	return typeof hex === 'string'
	&& hex.length === 6
	&& !isNaN(Number('0x' + hex))
}

function detachThemeCardPreviewVideo(previewVideo) {
	if (previewVideo == null) {
		return
	}
	try {
		if (typeof previewVideo.pause == "function") {
			previewVideo.pause()
		}
	} catch (_) {}
	if (previewVideo.parentNode != null) {
		previewVideo.parentNode.removeChild(previewVideo)
	}
}

function removeThemeCardPreviewVideos() {
	var previewVideos = document.querySelectorAll('#videoThemeCardBox video')
	for (var i = 0; i < previewVideos.length; i++) {
		detachThemeCardPreviewVideo(previewVideos[i])
	}
}

function isCurrentDraftThemeName(themeName) {
	if (selectedThemeData == null || typeof selectedThemeData['name'] != "string" || typeof themeName != "string") {
		return false
	}
	var currentDraftThemeName = stripTags(selectedThemeData['name']).trim().toLowerCase()
	var candidateThemeName = stripTags(themeName).trim().toLowerCase()
	if (currentDraftThemeName.length == 0 || candidateThemeName.length == 0) {
		return false
	}
	return currentDraftThemeName == candidateThemeName
}

function shuffle(array) {
	let index = array.length,  rand;
	while (index != 0) {
		rand = Math.floor(Math.random() * index);
		index--;
		[array[index], array[rand]] = [
		array[rand], array[index]];
	}
	return array;
}

function insertAfter(newNode, existingNode) {
	existingNode.parentNode.insertBefore(newNode, existingNode.nextSibling);
}

function resolveThemeFrameOrigin(frameSrc) {
	if (typeof frameSrc != "string") {
		return null
	}
	var normalizedFrameSrc = frameSrc.trim()
	if (normalizedFrameSrc.length == 0) {
		return null
	}
	if (typeof roproApiAdapter == "undefined" || roproApiAdapter == null || typeof roproApiAdapter.getSafeThemeFrameUrl != "function") {
		return null
	}
	normalizedFrameSrc = roproApiAdapter.getSafeThemeFrameUrl(normalizedFrameSrc)
	if (normalizedFrameSrc == null) {
		return null
	}
	try {
		return new URL(normalizedFrameSrc, window.location.href).origin
	} catch (_) {
		return null
	}
}

function doColorAdjustment(colorAdjustments) {
	var themeFrame = document.getElementById('roproThemeFrame')
	if (themeFrame == null || themeFrame.contentWindow == null) {
		return
	}
	var frameSrc = themeFrame.getAttribute('src') || themeFrame.src
	var frameOrigin = resolveThemeFrameOrigin(frameSrc)
	if (frameOrigin == null) {
		return
	}
	var hueValue = parseInt(colorAdjustments == null ? 0 : colorAdjustments.h, 10)
	var saturationValue = parseFloat(colorAdjustments == null ? 1 : colorAdjustments.s)
	var lightnessValue = parseFloat(colorAdjustments == null ? 1 : colorAdjustments.l)
	if (!Number.isFinite(hueValue)) {
		hueValue = 0
	}
	if (!Number.isFinite(saturationValue)) {
		saturationValue = 1
	}
	if (!Number.isFinite(lightnessValue)) {
		lightnessValue = 1
	}
	themeFrame.setAttribute('h', String(hueValue))
	themeFrame.setAttribute('s', String(saturationValue))
	themeFrame.setAttribute('l', String(lightnessValue))
	themeFrame.contentWindow.postMessage({
		'type': 'color-adjustment',
		'h': hueValue,
		's': saturationValue,
		'l': lightnessValue
		}, frameOrigin);
}

function setSliderValueLabel(sliderNode, suffix, value) {
	var normalizedValue = parseInt(value, 10)
	if (!Number.isFinite(normalizedValue) || sliderNode == null || sliderNode.parentNode == null) {
		return
	}
	var labelNode = sliderNode.parentNode.children[1]
	if (labelNode == null) {
		return
	}
	var normalizedSuffix = typeof suffix === "string" ? suffix : ""
	labelNode.innerText = normalizedValue + normalizedSuffix
}

async function addColorAdjustments() {
	document.getElementById('hslUpsell').remove()
	var div = document.createElement('div')
	div.innerHTML = `<div class="content theme-color" style="width: 31.5%; float: left; margin-top: 20px; height: auto; margin-bottom: 0px; padding: 20px 20px 20px; border-radius: 10px;"><h3 style="margin-bottom:-10px;">Rotate Hue</h3><div style="height:70px;margin:auto;width:100%;text-align:center;margin-bottom:15px;"><input id="rotateHueSlider" type="range" step="1" min="0" max="360" value="0" style="margin-top:20px;margin-left:10px;margin-right:20px;display:block;width:calc(100% - 140px);display:inline-block;float:left;"><div style="font-weight:500;font-size:20px;background-color:#191B1D;padding:10px;border-radius:10px;display:block;width:100px;margin-top:17px;display:inline-block;float:left;color:white;">0°</div></div>
	</div>

	<div class="content theme-color" style="width: 31.5%; float: left; margin-top: 20px; height: auto; margin-bottom: 0px; padding: 20px 20px 20px; border-radius: 10px; margin-left: 2.5%;"><h3 style="margin-bottom:-10px;">Adjust Saturation</h3><div style="height:70px;margin:auto;width:100%;text-align:center;margin-bottom:15px;"><input id="adjustSaturationSlider" type="range" step="5" min="0" max="200" value="100" style="margin-top:20px;margin-left:10px;margin-right:20px;display:block;width:calc(100% - 140px);display:inline-block;float:left;"><div style="font-weight:500;font-size:20px;background-color:#191B1D;padding:10px;border-radius:10px;display:block;width:100px;margin-top:17px;display:inline-block;float:left;color:white;">100%</div></div>
	</div>

	<div class="content theme-color" style="width: 31.5%; float: left; margin-top: 20px; height: auto; margin-bottom: 0px; padding: 20px 20px 20px; border-radius: 10px; margin-left: 2.5%;"><h3 style="margin-bottom:-10px;">Adjust Lightness</h3><div style="height:70px;margin:auto;width:100%;text-align:center;margin-bottom:15px;"><input id="adjustLightnessSlider" type="range" step="5" min="0" max="200" value="100" style="margin-top:20px;margin-left:10px;margin-right:20px;display:block;width:calc(100% - 140px);display:inline-block;float:left;"><div style="font-weight:500;font-size:20px;background-color:#191B1D;padding:10px;border-radius:10px;display:block;width:100px;margin-top:17px;display:inline-block;float:left;color:white;">100%</div></div>
	</div>`
	insertAfter(div, document.getElementById('backdropBlurSection'))
	setSliderValueLabel(document.getElementById('rotateHueSlider'), "°", parseInt(colorAdjustments['h']))
	document.getElementById('rotateHueSlider').value = parseInt(colorAdjustments['h'])
	var saturationNode = document.getElementById('adjustSaturationSlider')
	var lightnessNode = document.getElementById('adjustLightnessSlider')
	var hueValue = parseInt(colorAdjustments['h'], 10)
	var saturationValue = parseInt(parseFloat(colorAdjustments['s']) * 100, 10)
	var lightnessValue = parseInt(parseFloat(colorAdjustments['l']) * 100, 10)
	if (!Number.isFinite(hueValue)) {
		hueValue = 0
	}
	if (!Number.isFinite(saturationValue)) {
		saturationValue = 100
	}
	if (!Number.isFinite(lightnessValue)) {
		lightnessValue = 100
	}
	document.getElementById('rotateHueSlider').value = hueValue
	if (saturationNode != null) {
		saturationNode.value = saturationValue
	}
	if (lightnessNode != null) {
		lightnessNode.value = lightnessValue
	}
	setSliderValueLabel(document.getElementById('rotateHueSlider'), "°", hueValue)
	setSliderValueLabel(saturationNode, "%", saturationValue)
	setSliderValueLabel(lightnessNode, "%", lightnessValue)
	document.getElementById('rotateHueSlider').addEventListener('input', function() {
		setSliderValueLabel(this, "°", this.value)
		colorAdjustments['h'] = parseInt(this.value)
		doColorAdjustment(colorAdjustments)
		markThemeDraftChanges()
	})
	document.getElementById('adjustSaturationSlider').addEventListener('input', function() {
		var saturationValue = parseInt(this.value)
		setSliderValueLabel(this, "%", saturationValue)
		colorAdjustments['s'] = saturationValue / 100
		doColorAdjustment(colorAdjustments)
		markThemeDraftChanges()
	})
	document.getElementById('adjustLightnessSlider').addEventListener('input', function() {
		var lightnessValue = parseInt(this.value)
		setSliderValueLabel(this, "%", lightnessValue)
		colorAdjustments['l'] = lightnessValue / 100
		doColorAdjustment(colorAdjustments)
		markThemeDraftChanges()
	})
}

function resetColorAdjustmentControls() {
	colorAdjustments = {h: 0, s: 1, l: 1}
	if (document.getElementById('rotateHueSlider') != null) {
		document.getElementById('rotateHueSlider').value = 0
		document.getElementById('rotateHueSlider').parentNode.childNodes[1].innerText = '0°'
	}
	if (document.getElementById('adjustSaturationSlider') != null) {
		document.getElementById('adjustSaturationSlider').value = 100
		document.getElementById('adjustSaturationSlider').parentNode.childNodes[1].innerText = '100%'
	}
	if (document.getElementById('adjustLightnessSlider') != null) {
		document.getElementById('adjustLightnessSlider').value = 100
		document.getElementById('adjustLightnessSlider').parentNode.childNodes[1].innerText = '100%'
	}
}

function addThemeCard(theme) {
	var safeTheme = sanitizeThemePayload(theme)
	if (safeTheme == null) {
		return
	}
	var rawThemeName = safeTheme['theme']
	var selectedClass = isThemeCardSelected("default", rawThemeName) ? " ropro-theme-card-selected" : ""
	var themeKey = normalizeThemeNameForComparison(rawThemeName)
	var safeThumbnail = sanitizeThemeImageSource(safeTheme['thumbnail']) || roproThemeFallbackImage
	var div = document.createElement('li')
	div.setAttribute('ropro-theme', rawThemeName)
	div.setAttribute('data-theme-kind', 'default')
	div.setAttribute('data-theme-key', themeKey)
	div.setAttribute('class', 'ropro-theme-element ropro-theme-card' + selectedClass)
	div.style.cssText = "display:inline-block;cursor:pointer;width:150px;height:200px;background-color:#2f3338;border-radius:20px;padding:0px;margin-left:10px;margin-right:10px;"
	var link = document.createElement('a')
	link.style.position = "relative"
	link.style.display = "block"
	link.style.width = "100%"
	link.style.height = "100%"
	var thumbnail = document.createElement('img')
	thumbnail.setAttribute('src', safeThumbnail)
	thumbnail.style.display = "block"
	thumbnail.style.width = "100%"
	thumbnail.style.height = "100%"
	thumbnail.style.borderRadius = "10px"
	thumbnail.style.objectFit = "cover"
	var checkmark = document.createElement('img')
	checkmark.setAttribute('src', chrome.runtime.getURL('/images/empty.png'))
	checkmark.setAttribute('class', 'background-checkmark-image active')
	checkmark.style.pointerEvents = "none"
	checkmark.style.transform = "scale(0.4)"
	checkmark.style.overflow = "visible"
	checkmark.style.width = "164px"
	checkmark.style.height = "126px"
	checkmark.style.position = "absolute"
	checkmark.style.right = "-57px"
	checkmark.style.top = "-52px"
	var selection = document.createElement('div')
	selection.setAttribute('class', 'ropro-theme-card-selection')
	selection.textContent = "selected"
	link.appendChild(thumbnail)
	link.appendChild(checkmark)
	div.appendChild(link)
	div.appendChild(selection)
	var profileThemeCardBox = document.getElementById('profileThemeCardBox')
	if (profileThemeCardBox == null) {
		return
	}
	var card = div
	profileThemeCardBox.appendChild(card)
	var cardTheme = {'name': rawThemeName, 'version': 2}
	$(card).click(function() {
		if (isCurrentDraftThemeName(cardTheme['name'])) {
			clearThemeSelectionPreview()
			return
		}
		addTheme(cardTheme)
		resetColorAdjustmentControls()
	})
}

function addVideoThemeCard(theme) {
	var safeTheme = sanitizeThemePayload(theme)
	if (safeTheme == null) {
		return
	}
	var rawThemeName = safeTheme['theme']
	var selectedClass = isThemeCardSelected("video", rawThemeName + ".mp4") ? " ropro-theme-card-selected" : ""
	var themeKey = normalizeThemeNameForComparison(rawThemeName + ".mp4")
	var safeThumbnail = sanitizeThemeImageSource(safeTheme['thumbnail']) || roproThemeFallbackImage
	var div = document.createElement('li')
	div.setAttribute('ropro-theme', rawThemeName)
	div.setAttribute('data-theme-kind', 'video')
	div.setAttribute('data-theme-key', themeKey)
	div.setAttribute('class', 'ropro-theme-element ropro-theme-card' + selectedClass)
	div.style.cssText = "position:relative;display:inline-block;cursor:pointer;width:150px;height:266.666px;background-color:#2f3338;border-radius:20px;padding:0px;margin-left:10px;margin-right:10px;"
	var thumbnail = document.createElement('img')
	thumbnail.setAttribute('src', safeThumbnail)
	thumbnail.style.display = "block"
	thumbnail.style.width = "100%"
	thumbnail.style.height = "100%"
	thumbnail.style.borderRadius = "10px"
	thumbnail.style.objectFit = "cover"
	var selection = document.createElement('div')
	selection.setAttribute('class', 'ropro-theme-card-selection')
	selection.textContent = "selected"
	div.appendChild(thumbnail)
	div.appendChild(selection)
	var videoThemeCardBox = document.getElementById('videoThemeCardBox')
	if (videoThemeCardBox == null) {
		return
	}
	var card = div
	videoThemeCardBox.appendChild(card)
	var cardTheme = {'name': rawThemeName + ".mp4", 'version': 2}
	$(card).click(async function() {
		var animatedThemesGate = await fetchThemeVisualGate("animatedProfileThemes")
		if (!isThemeVisualGateAllowed(animatedThemesGate)) {
			if (isThemeVisualGateUpsellEligible(animatedThemesGate)) {
				openThemesUpgradeModal(animatedThemesGate, {
					featureLabel: "Animated themes",
					subtitleText: "Animated themes are available on RoPro Plus and RoPro Rex.",
					ctaHref: "https://ropro.io/upgrade?ref=videoclick"
				})
			} else {
				showThemeVisualGateIssue(animatedThemesGate, "Animated themes are off. Turn them on in RoPro settings.")
			}
			return
		}
		if (isCurrentDraftThemeName(cardTheme['name'])) {
			clearThemeSelectionPreview()
			return
		}
		addTheme(cardTheme)
		resetColorAdjustmentControls()
	})
	$(card).mouseenter(function() {
		if (card.getElementsByTagName('video').length > 0) {
			return
		}
		removeThemeCardPreviewVideos()
		var safePreviewUrl = sanitizeThemeCdnThumbnailUrl(cardTheme['name'])
		if (safePreviewUrl.length == 0) {
			return
		}
		var previewVideo = document.createElement("video")
		previewVideo.setAttribute("src", safePreviewUrl)
		previewVideo.setAttribute("autoplay", "")
		previewVideo.setAttribute("muted", "")
		previewVideo.setAttribute("loop", "")
		previewVideo.setAttribute("playsinline", "")
		previewVideo.setAttribute("preload", "none")
		previewVideo.style.height = "100%"
		previewVideo.style.borderRadius = "10px"
		previewVideo.style.position = "absolute"
		previewVideo.style.top = "0"
		previewVideo.style.left = "0"
		previewVideo.style.pointerEvents = "none"
		card.appendChild(previewVideo)
	})
	$(card).mouseleave(function() {
		var previewVideos = card.getElementsByTagName('video')
		for (var i = previewVideos.length - 1; i >= 0; i--) {
			detachThemeCardPreviewVideo(previewVideos[i])
		}
	})
}
