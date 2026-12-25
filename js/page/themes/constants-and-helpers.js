var url_matches = [
	"/themes"
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
	return roproApiAdapter.buildBrandedLoaderHtml(options)
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var myTheme = null

var themeVisualGates = {};

var theme = "dark"
if ($('.light-theme').length > 0) {
	var theme = "light"
}

function normalizeThemeForegroundOpacity(rawOpacity) {
	var parsedOpacity = parseFloat(rawOpacity)
	if (isNaN(parsedOpacity) || !isFinite(parsedOpacity)) {
		return 1
	}
	if (parsedOpacity > 1 && parsedOpacity <= 100) {
		parsedOpacity = parsedOpacity / 100
	}
	if (parsedOpacity < 0.3) {
		return 0.3
	}
	if (parsedOpacity > 1) {
		return 1
	}
	return parsedOpacity
}

var profileThemeBoxHTML = `<div class="section-content ropro-themes-page-root">
<div class="content theme-color ropro-theme-header-shell"><div class="ropro-theme-header">
<div class="ropro-theme-header-main"><h1 class="ng-binding ropro-theme-title"><img class="ropro-page-heading-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" alt="" aria-hidden="true"><span>RoPro Themes</span></h1>
<div class="ropro-theme-visibility-row"><div class="ropro-theme-visibility-toggle"><div class="ropro-theme-visibility-option"><button type="button" id="theme-visibility-global" class="ropro-theme-visibility-btn" aria-describedby="theme-visibility-global-tip">Global (not on profile)</button><div id="theme-visibility-global-tip" class="ropro-theme-visibility-tooltip" role="tooltip">Shows everywhere except your profile page.</div></div><div class="ropro-theme-visibility-option"><button type="button" id="theme-visibility-profile" class="ropro-theme-visibility-btn" aria-describedby="theme-visibility-profile-tip">Show on Profile</button><div id="theme-visibility-profile-tip" class="ropro-theme-visibility-tooltip" role="tooltip">Shows only on your profile for you and all other RoPro users.</div></div></div><div id="themeVisibilityValidation" class="ropro-theme-visibility-validation" style="display:none;">You must select at least one visibility option.</div></div></div>
<div class="ropro-theme-action-wrap"><div id="themeActionStatus" class="ropro-theme-action-status ropro-theme-action-status-remove">Click Remove Theme to clear your current theme.</div><button id="saveTheme" type="button" class="btn-fixed-width-lg btn-growth-lg ropro-theme-action-btn ropro-theme-action-btn-remove">Remove Theme</button></div>
</div></div><p id="themeResponseText"></p><div id="themeVerificationPrompt" role="status"></div>

<div class="content theme-color" style="width:100%;float:left;margin-top:0px;height:auto;padding:20px;padding-bottom:0px;border-radius:10px;border-bottom-left-radius:0px;border-bottom-right-radius:0px;"><h3 style="margin-bottom:-10px;">Default Themes</h3><h7 id="defaultThemesSubtitle" style="font-size:14px;margin-top:-10px;display:none;"></h7><br><br></div><div class="content theme-color" style="width:100%;height:240px;float:left;padding:0px;padding-bottom:20px;padding-left:0px;border-radius-top:0px;border-bottom-left-radius:10px;border-bottom-right-radius:10px;position:relative;" id="roproThemeContainer">
<div id="themesLeftArrow" class="ropro-theme-arrow" style="position:absolute;top:95px;left:25px;"><img src="${chrome.runtime.getURL('/images/left_arrow.svg')}"></div><div class="ropro-theme-arrow" id="themesRightArrow" style="position:absolute;top:95px;right:25px;"><img src="${chrome.runtime.getURL('/images/right_arrow.svg')}"></div>${buildRoProLoader({ id: "profileThemesLoader", className: "ropro-branded-loader-fill", style: "position:absolute; inset:0; pointer-events:none;" })}<div style="position:relative;width:auto;height:240px;margin:auto;padding:auto;white-space:nowrap;overflow-x:hidden;padding-top:10px;"><div id="profileThemeCardBox" style="position:absolute;left:0px;top:0px;padding-top:10px;"></div></div></div><br>

<div class="content theme-color" style="width:100%;float:left;margin-top:20px;height:auto;padding:20px;padding-bottom:0px;border-radius:10px;border-bottom-left-radius:0px;border-bottom-right-radius:0px;"><h3 style="margin-bottom:-10px;"><span>Animated Themes</span> <img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:20px;margin:0px;margin-right:5px;margin-top:-3px;"></h3><h7 style="font-size:14px;margin-top:-10px;"><b>RoPro Plus and RoPro Rex users.</b> <span>Officially licensed video themes. Toggle between 4K &amp; HD and hover to preview.</span></h7><li id="video-upgrade-button" style="float:right;background-color:#0084DD;border:none;border-radius:10px;display:none;"><a id="videoUpgradeLink" href="https://ropro.io/upgrade?ref=video" target="_blank" class="btn-growth-md btn-secondary-md" style="border:none;color:white;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:25px;margin:-5px;margin-right:5px;margin-top:-7px;"><span>Upgrade to Plus or Rex</span></a></li><br><br></div><div class="content theme-color" style="width:100%;height:310px;float:left;padding:0px;padding-bottom:20px;padding-left:0px;border-radius-top:0px;border-bottom-left-radius:10px;border-bottom-right-radius:10px;position:relative;" id="roproVideoThemeContainer">
<div id="videoThemesLeftArrow" class="ropro-theme-arrow" style="position:absolute;top:95px;left:25px;"><img src="${chrome.runtime.getURL('/images/left_arrow.svg')}"></div><div class="ropro-theme-arrow" id="videoThemesRightArrow" style="position:absolute;top:95px;right:25px;"><img src="${chrome.runtime.getURL('/images/right_arrow.svg')}"></div>${buildRoProLoader({ id: "videoThemesLoader", className: "ropro-branded-loader-fill", style: "position:absolute; inset:0; pointer-events:none;" })}<div style="position:relative;width:auto;height:310px;margin:auto;padding:auto;white-space:nowrap;overflow-x:hidden;padding-top:10px;"><div id="videoThemeCardBox" style="position:absolute;left:0px;top:0px;padding-top:10px;"></div></div></div><br>

<br><div class="content theme-color" style="width:100%;float:left;margin-top:20px;margin-bottom:20px;padding:20px;border-radius:10px;display:none;"><h3 style="margin-top:5px;margin-bottom:-10px;"><span>Custom Profile Themes</span><div style="display:inline-block;font-size:10px;vertical-align:top;margin-top:2px;margin-left:3px;"> <span>BETA</span></div></h3><h7 style="font-size:14px;margin-top:-10px;">Use Roblox decals to create custom profile themes.</h7><p style="font-size:11px;margin-top:5px;">• <span>Scaling, repetition, and background color are fully customizable.</span><br>• <span>Other RoPro users will see your custom theme when they visit your profile.</span> <br>• Any Roblox decal you use for a theme must be publicly available and not violate the <a href="https://roblox.com/info/terms"><u>Roblox</u></a> or <a href="https://ropro.io/terms/"><u>RoPro</u></a> Terms of Service. <br>• Equipping a Roblox decal which violates the <a href="https://en.help.roblox.com/hc/en-us/articles/203313410-Roblox-Community-Standards"><u>Roblox Community Standards</u></a> will result in a suspension or ban from using RoPro Custom Themes. <br>• <span>You can report profile themes to RoPro moderation by clicking 'Report Profile Theme' next to the Report Abuse button.</span></p><br>
<div style="position:relative;height:auto;"><div id="customThemeOuter" class="import-decal-outer" style="padding:0px;padding-left:0px;padding-right:0px;width:auto;margin-left:0px;margin-top:-10px;overflow:hidden;">
<div style="margin-top:-10px;margin-bottom:10px;height:240px;min-height:110px;position:relative;" id="customThemeBox">
	<div style="height:200px;width:920px;transform:scale(0.7);float:left;margin-left:-100px;margin-right:-320px;padding-right:-50px;"><div id="decalScrollLeft" style="display:block;transform:scale(0.8);margin-top:-20px;" class="scroller prev disabled" role="button" aria-hidden="true"><div class="arrow"><span class="icon-games-carousel-left"></span></div></div><div id="decalSearchResults" style="width:900px;height:200px;">${buildRoProLoader({ id: "customThemeLoader", className: "ropro-branded-loader-fill" })}</div><div id="decalScrollRight" style="transform:scale(0.8);margin-top:-20px;left:650px;" class="scroller next disabled" role="button" aria-hidden="true"><div class="arrow"><span class="icon-games-carousel-right"></span></div></div><input id="decalSearch" style="width:650px;height:auto;" class="form-control input-field" placeholder="Search decal name or directly enter a decal's Roblox ID..." value=""><div style="margin-top:5px;margin-left:5px;"><a target="_blank" href="https://www.roblox.com/develop/library?CatalogContext=2&amp;SortAggregation=5&amp;LegendExpanded=true&amp;Category=8"><b>+ Find More Decal IDs</b></a><a style="margin-left:15px;" target="_blank" href="https://www.roblox.com/develop?View=13"><b>+ Upload Decals</b></a></div></div><div style="height:200px;width:360px;margin-top:20px;;float:right;border-left: 2px solid #656668;padding:20px;"><div style="display:inline-block;float:left;"><div class="item-card-thumb-container">
	<thumbnail-2d class="item-card-thumb "><span style="width:100%; height:100%;" class="thumbnail-2d-container"> <img id="selectedDecal" class="ng-scope ng-isolate-scope" title="" alt="" style="background-color:#656668;" default-src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="></span> </thumbnail-2d>
</div><div id="selectedDecalName" style="font-size:12px;font-weight:bold;text-align:center;width:126px;"><span>Resolution:</span> <br>256 x 256</div></div><div style="float:right;"><div style="font-size:12px;margin-left:5px;">Decal Width (%):
</div><input id="percentFill" placeholder="Width (%)" class="form-control input-field" style="font-size:10px;" type="number" value=10 max="100" min="1"><div style="font-size:12px;margin-left:5px;margin-top:5px;">Background Color:
</div>
<input id="colorHex" placeholder="Color Hex (#FFFFF)" class="form-control input-field" style="font-size:10px;"><a target="_blank" href="https://htmlcolorcodes.com"><img style="position:absolute;width:20px;right:-2px;margin-top:-26px;" src="${chrome.runtime.getURL('/images/info_icon.png')}"></a>
<div style="margin-left:5px;font-size:12px;margin-top:5px;" class="checkbox">
	<input id="repeatDecal" checked="true" type="checkbox">
	<label for="repeatDecal"> <span>Repeat Decal</span></label>
</div>
</div>
</div>
</div>
</div>
<li class="rbx-upgrade-now" id="customThemeCTA" style="width:400px;text-align:center;display:none;z-index:10000!important;position:absolute;top:80px;left:calc(50% - 200px);"><span style="font-weight:bold;font-size:18px;margin-right:5px;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:40px;margin-top:-3px;margin-right:5px;"><span>RoPro Plus Feature</span></span><br><a style="margin-left:0px;width:150px;margin-top:15px;" target="_blank" href="https://ropro.io/?upgrade" class="btn-growth-md btn-secondary-md" id="upgrade-now-button">Upgrade RoPro</a></li>
</div>
</div>
<div class="content theme-color" style="width: 48.5%; float: left; margin-top: 20px; height: auto; margin-bottom: 0px; padding: 20px 20px 10px; border-radius: 10px; padding-bottom: 38px;"><h3 style="margin-bottom:-10px;">Foreground Opacity</h3><div style="height:70px;margin:auto;width:100%;text-align:center;margin-bottom:15px;"><input id="foregroundOpacitySlider" type="range" step="5" min="30" max="100" value="100" style="margin-top:20px;margin-left:10px;margin-right:20px;display:block;width:calc(100% - 140px);display:inline-block;float:left;"><div style="font-weight:500;font-size:20px;background-color:#191B1D;padding:10px;border-radius:10px;display:block;width:100px;margin-top:17px;display:inline-block;float:left;color:white;">100%</div></div>
</div>
<div class="content theme-color" id="backdropBlurSection" style="width: 48.5%; float: left; margin-top: 20px; height: auto; margin-bottom: 0px; padding: 20px 20px 10px; border-radius: 10px; margin-left: 3%;"><h3 style="margin-bottom:-10px;margin-left:3%;">Backdrop Blur</h3><div style="height:70px;margin:auto;width:100%;text-align:center;margin-bottom:15px;"><input id="backdropBlurSlider" type="range" step="1" min="0" max="15" value="0" style="margin-top:20px;margin-left:10px;margin-right:20px;display:block;width:calc(100% - 140px);display:inline-block;float:left;"><div style="font-weight:500;font-size:20px;background-color:#191B1D;padding:10px;border-radius:10px;display:block;width:100px;margin-top:17px;display:inline-block;float:left;color:white;">0 px</div></div><div style="display:inline-block;float:right;"><span class="icon-status-alert" style="transform:scale(0.8);"></span><b style="font-size:13px;"> <span>Blur may cause lag on lower end devices.</span></b></div>
</div>
<div class="content theme-color" style="width: 100%; float: left; margin-top: 20px; height: auto; margin-bottom: 10px; padding: 20px 20px 10px; border-radius: 10px; display: none;" id="hslUpsell"><h3 style="margin-bottom:-10px;"><span>Theme Color Adjustments</span><div style="display:inline-block;font-size:10px;vertical-align:top;margin-top:2px;margin-left:3px;"></div></h3><h7 style="font-size:14px;margin-top:-10px;">Adjust the hue (color), saturation, and lightness of your theme.</h7><li style="float:right;background-color:#0084DD;border:none;border-radius:10px;margin-top:-10px;"><a id="hslUpgradeLink" href="https://ropro.io/upgrade?ref=hsl" target="_blank" class="btn-growth-md btn-secondary-md" style="border:none;color:white;"><img src="${chrome.runtime.getURL('/images/plus_icon.png')}" style="width:25px;margin:-5px;margin-right:5px;margin-top:-7px;"><span>Upgrade to Plus</span></a></li>
<br><br></div>
</div>
</div>`

var profileThemeName = null
var colorAdjustments = {h: 0, s: 1, l: 1}
var selectedThemeData = null
var persistedThemeData = null
var storedGlobalThemeData = null
var hasThemeDraftChanges = false
var hasThemeSelectionCleared = false
var hasPersistedOrGlobalTheme = false
var themeVisibilitySelection = {globalThemes: false, profileThemeVisible: true}
var initialThemeVisibilitySelection = {globalThemes: false, profileThemeVisible: true}

function cloneThemeData(themeData) {
	if (themeData == null || typeof themeData != "object") {
		return null
	}
	return JSON.parse(JSON.stringify(themeData))
}

function hasStoredThemePayload(themePayload) {
	return (typeof themePayload == "string" && themePayload.length > 0)
		|| (themePayload != null && typeof themePayload == "object")
}

function hasPersistedTheme(themeData) {
	if (themeData == null || typeof themeData != "object" || !themeData.hasOwnProperty('theme')) {
		return false
	}
	return normalizeThemeData(themeData.theme) != null
}

function setThemeActionState(state) {
	var saveButton = document.getElementById('saveTheme')
	var actionStatus = document.getElementById('themeActionStatus')
	var actionWrap = document.getElementsByClassName('ropro-theme-action-wrap')[0]
	if (saveButton == null || actionStatus == null || actionWrap == null) {
		return
	}
	var isHidden = state == "hidden"
	actionWrap.style.display = isHidden ? "none" : "flex"
	if (isHidden) {
		return
	}
	var saveState = state == "save"
	var saveLabel = "Save Changes"
	var removeLabel = "Remove Theme"
	var saveStatus = "Preview only until you click Save Changes."
	var removeStatus = "Click Remove Theme to clear your current theme."
	saveButton.textContent = saveState ? saveLabel : removeLabel
	saveButton.classList.toggle('ropro-theme-action-btn-save', saveState)
	saveButton.classList.toggle('ropro-theme-action-btn-remove', !saveState)
	actionStatus.classList.toggle('ropro-theme-action-status-save', saveState)
	actionStatus.classList.toggle('ropro-theme-action-status-remove', !saveState)
	actionStatus.textContent = saveState ? saveStatus : removeStatus
}

function normalizeThemeVisibilitySelection(selection) {
	return {
		globalThemes: selection != null && selection.globalThemes === true,
		profileThemeVisible: selection == null || selection.profileThemeVisible !== false
	}
}

function hasAnyThemeVisibilityEnabled(selection) {
	var normalized = normalizeThemeVisibilitySelection(selection)
	return normalized.globalThemes || normalized.profileThemeVisible
}

function hasThemeVisibilityValidationTarget() {
	return selectedThemeData != null
}

function setThemeVisibilityValidationState(isInvalid) {
	var visibilityRow = document.getElementsByClassName('ropro-theme-visibility-row')[0]
	var validationElement = document.getElementById('themeVisibilityValidation')
	if (visibilityRow == null || validationElement == null) {
		return
	}
	var showValidation = isInvalid === true
	visibilityRow.classList.toggle('ropro-theme-visibility-row-invalid', showValidation)
	validationElement.style.display = showValidation ? "block" : "none"
	var validationMessage = "You must select at least one visibility option."
	validationElement.innerText = showValidation ? validationMessage : ""
}

function hasThemeVisibilitySelectionChanges() {
	return themeVisibilitySelection.globalThemes !== initialThemeVisibilitySelection.globalThemes
		|| themeVisibilitySelection.profileThemeVisible !== initialThemeVisibilitySelection.profileThemeVisible
}

function getDefaultThemeActionState() {
	return hasPersistedOrGlobalTheme ? "remove" : "hidden"
}

function syncThemeActionState() {
	if (hasThemeDraftChanges || hasThemeVisibilitySelectionChanges()) {
		setThemeActionState("save")
		return
	}
	setThemeActionState(getDefaultThemeActionState())
}

function markThemeDraftChanges() {
	hasThemeDraftChanges = true
	syncThemeActionState()
}

function setThemeVisibilityMode(selection) {
	var profileVisibilityButton = document.getElementById('theme-visibility-profile')
	var globalVisibilityButton = document.getElementById('theme-visibility-global')
	if (profileVisibilityButton == null || globalVisibilityButton == null) {
		return
	}
	var normalized = normalizeThemeVisibilitySelection(selection)
	profileVisibilityButton.classList.toggle('ropro-theme-visibility-btn-active', normalized.profileThemeVisible)
	globalVisibilityButton.classList.toggle('ropro-theme-visibility-btn-active', normalized.globalThemes)
	profileVisibilityButton.setAttribute('aria-pressed', normalized.profileThemeVisible.toString())
	globalVisibilityButton.setAttribute('aria-pressed', normalized.globalThemes.toString())
	setThemeVisibilityValidationState(!hasAnyThemeVisibilityEnabled(normalized) && hasThemeVisibilityValidationTarget())
}

async function persistThemeVisibilitySelection(selection) {
	var normalized = normalizeThemeVisibilitySelection(selection)
	var settings = await getStorage("rpSettings")
	if (typeof settings != "object" || settings == null) {
		settings = {}
	}
	if (typeof settings.profileThemeVisible == "undefined") {
		settings.profileThemeVisible = true
	}
	settings["globalThemes"] = normalized.globalThemes
	settings["profileThemeVisible"] = normalized.profileThemeVisible
	await setStorage("rpSettings", settings)
	themeVisibilitySelection = normalizeThemeVisibilitySelection(normalized)
	initialThemeVisibilitySelection = normalizeThemeVisibilitySelection(normalized)
	setThemeVisibilityMode(themeVisibilitySelection)
}

function getPersistedThemeObject() {
	if (!hasPersistedTheme(persistedThemeData)) {
		return null
	}
	return normalizeThemeData(persistedThemeData.theme)
}

function getSelectedThemeForStorage() {
	var selectedTheme = cloneThemeData(selectedThemeData)
	if (selectedTheme == null) {
		return null
	}
	if (selectedTheme.hasOwnProperty('version') && selectedTheme['version'] == 2) {
		if (typeof selectedTheme['name'] == "string") {
			var themeName = resolveVideoThemeVariantName(selectedTheme['name'], document.getElementById('video-theme-toggle'))
			selectedTheme['name'] = stripTags(themeName)
		}
		if (!isThemeColorAdjustmentSettingOff()) {
			selectedTheme['h'] = parseInt(colorAdjustments['h'])
			selectedTheme['s'] = parseFloat(colorAdjustments['s'])
			selectedTheme['l'] = parseFloat(colorAdjustments['l'])
		}
	}
	return selectedTheme
}

function getThemeForGlobalStorage() {
	var selectedTheme = getSelectedThemeForStorage()
	if (selectedTheme != null) {
		return selectedTheme
	}
	var persistedTheme = getPersistedThemeObject()
	if (persistedTheme != null) {
		return persistedTheme
	}
	if (storedGlobalThemeData != null && typeof storedGlobalThemeData == "object") {
		return cloneThemeData(storedGlobalThemeData)
	}
	return null
}

function parseThemePayload(themePayload) {
	if (!hasStoredThemePayload(themePayload)) {
		return null
	}
	return normalizeThemeData(themePayload)
}

function normalizeThemeData(themePayload) {
	if (themePayload == null) {
		return null
	}
	if (typeof themePayload == "object") {
		var parsedObject = cloneThemeData(themePayload)
		if (parsedObject == null) {
			return null
		}
		if (typeof parsedObject.name == "string") {
			parsedObject.name = stripTags(parsedObject.name).trim()
			if (parsedObject.name.length == 0) {
				return null
			}
			if (!parsedObject.hasOwnProperty('version')) {
				parsedObject.version = 2
			}
			return parsedObject
		}
		if (typeof parsedObject.theme == "string") {
			return normalizeThemeData(parsedObject.theme)
		}
		return null
	}
	if (typeof themePayload != "string") {
		return null
	}
	var trimmedThemePayload = themePayload.trim()
	if (trimmedThemePayload.length == 0) {
		return null
	}
	try {
		var parsedThemePayload = JSON.parse(trimmedThemePayload)
		var normalizedParsedPayload = normalizeThemeData(parsedThemePayload)
		if (normalizedParsedPayload != null) {
			return normalizedParsedPayload
		}
	} catch (_) {}
	var sanitizedThemeName = stripTags(trimmedThemePayload).trim()
	if (sanitizedThemeName.length == 0) {
		return null
	}
	return {
		name: sanitizedThemeName,
		version: 2
	}
}

function normalizeThemeNameForComparison(themeName) {
	if (typeof themeName != "string") {
		return ""
	}
	var normalized = stripTags(themeName).trim().toLowerCase()
	if (normalized.endsWith("_hd.mp4") || normalized.endsWith("_4k.mp4")) {
		normalized = normalized.substring(0, normalized.length - 7)
	} else if (normalized.endsWith(".mp4")) {
		normalized = normalized.substring(0, normalized.length - 4)
	}
	return normalized
}

function getThemeSectionForName(themeName) {
	if (typeof themeName != "string") {
		return "default"
	}
	return themeName.toLowerCase().includes(".mp4") ? "video" : "default"
}

function getCurrentThemePreviewData() {
	if (selectedThemeData != null) {
		return cloneThemeData(selectedThemeData)
	}
	var persistedTheme = getPersistedThemeObject()
	if (persistedTheme != null) {
		return cloneThemeData(persistedTheme)
	}
	if (themeVisibilitySelection.globalThemes === true && storedGlobalThemeData != null && typeof storedGlobalThemeData == "object") {
		return cloneThemeData(storedGlobalThemeData)
	}
	return null
}

function getNormalizedThemeColorAdjustments(themeData) {
	var normalizedAdjustments = {h: 0, s: 1, l: 1}
	if (themeData == null || typeof themeData != "object") {
		return normalizedAdjustments
	}
	var themeHue = parseInt(themeData['h'], 10)
	var themeSaturation = parseFloat(themeData['s'])
	var themeLightness = parseFloat(themeData['l'])
	if (Number.isFinite(themeHue)) {
		normalizedAdjustments.h = themeHue
	}
	if (Number.isFinite(themeSaturation)) {
		normalizedAdjustments.s = themeSaturation
	}
	if (Number.isFinite(themeLightness)) {
		normalizedAdjustments.l = themeLightness
	}
	return normalizedAdjustments
}

function applyThemeColorAdjustmentsFromTheme(themeData) {
	colorAdjustments = getNormalizedThemeColorAdjustments(themeData)
}

function setVideoThemeToggleState(toggleNode, use4k) {
	if (toggleNode == null) {
		return
	}
	toggleNode.setAttribute('class', use4k ? 'ropro-video-toggle btn-toggle on' : 'ropro-video-toggle btn-toggle')
}

function resolveVideoThemeVariantName(themeName, videoThemeToggle) {
	var normalizedThemeName = typeof themeName == "string" ? stripTags(themeName).trim() : ""
	if (normalizedThemeName.length == 0) {
		return ""
	}
	if (!normalizedThemeName.toLowerCase().endsWith('.mp4')) {
		return normalizedThemeName
	}
	var explicit4k = /_4k\.mp4$/i.test(normalizedThemeName)
	var explicitHd = /_hd\.mp4$/i.test(normalizedThemeName)
	var use4k = false
	if (videoThemeToggle != null) {
		if (explicit4k || explicitHd) {
			use4k = explicit4k
			setVideoThemeToggleState(videoThemeToggle, use4k)
		} else {
			use4k = videoThemeToggle.classList.contains('on')
		}
	} else if (explicit4k) {
		use4k = true
	}
	var baseThemeName = normalizedThemeName.replace(/_4k\.mp4$/i, ".mp4").replace(/_hd\.mp4$/i, ".mp4")
	return baseThemeName.replace(/\.mp4$/i, use4k ? "_4K.mp4" : "_HD.mp4")
}

function getCurrentThemeSelectionDescriptor() {
	if (hasThemeSelectionCleared) {
		return null
	}
	var currentTheme = getCurrentThemePreviewData()
	if (currentTheme == null || typeof currentTheme.name != "string") {
		return null
	}
	return {
		section: getThemeSectionForName(currentTheme.name),
		key: normalizeThemeNameForComparison(currentTheme.name)
	}
}

function isThemeCardSelected(section, themeName) {
	var descriptor = getCurrentThemeSelectionDescriptor()
	if (descriptor == null || descriptor.section != section) {
		return false
	}
	return descriptor.key == normalizeThemeNameForComparison(themeName)
}

function refreshThemeCardSelectionUI() {
	var descriptor = getCurrentThemeSelectionDescriptor()
	var cards = document.querySelectorAll('.ropro-theme-card')
	var titleSelected = "Selected. Click again to deselect."
	var titleDefault = "Click to select this theme."
	for (var i = 0; i < cards.length; i++) {
		var card = cards[i]
		var section = card.getAttribute('data-theme-kind')
		var key = card.getAttribute('data-theme-key')
		var isSelected = descriptor != null && section == descriptor.section && key == descriptor.key
		card.classList.toggle('ropro-theme-card-selected', isSelected)
		card.setAttribute('aria-pressed', isSelected ? "true" : "false")
		card.title = isSelected ? titleSelected : titleDefault
	}
}

function moveSelectedThemeToFront(themeList, section) {
	if (!Array.isArray(themeList) || themeList.length <= 1) {
		return
	}
	var descriptor = getCurrentThemeSelectionDescriptor()
	if (descriptor == null || descriptor.section != section) {
		return
	}
	var selectedIndex = -1
	for (var i = 0; i < themeList.length; i++) {
		var theme = themeList[i]
		if (theme != null && normalizeThemeNameForComparison(theme.theme) == descriptor.key) {
			selectedIndex = i
			break
		}
	}
	if (selectedIndex > 0) {
		var selectedTheme = themeList.splice(selectedIndex, 1)[0]
		themeList.unshift(selectedTheme)
	}
}

function clearThemeSelectionPreview() {
	selectedThemeData = null
	myTheme = null
	profileThemeName = null
	hasThemeSelectionCleared = true
	removeThemeCardPreviewVideos()
	var mainContainer = document.getElementById('container-main')
	if (mainContainer != null) {
		mainContainer.style.backgroundImage = ""
		mainContainer.style.backgroundColor = ""
		mainContainer.style.backgroundRepeat = ""
		mainContainer.style.backgroundSize = ""
		mainContainer.style.backgroundPosition = ""
	}
	if (document.getElementById('roproThemeFrame') != null) {
		document.getElementById('roproThemeFrame').remove()
	}
	setThemeVisibilityMode(themeVisibilitySelection)
	refreshThemeCardSelectionUI()
	markThemeDraftChanges()
}

function isThemesPath() {
	return /\/themes\/?$/i.test(window.location.pathname)
}

function isRobloxThemes404Overlay(node) {
	if (node == null || node.nodeType !== 1) {
		return false
	}
	if (!isThemesPath()) {
		return false
	}
	return node.querySelector(".default-error-page") != null
}

var themes404PrehideStyleId = "ropro-themes-404-prehide-style"
var themes404Observer = null

function installThemes404Prehide() {
	if (!isThemesPath()) {
		return
	}
	if (document.getElementById(themes404PrehideStyleId) != null) {
		return
	}
	var prehideStyle = document.createElement("style")
	prehideStyle.id = themes404PrehideStyleId
	prehideStyle.textContent = ".request-error-page-content,.default-error-page{visibility:hidden !important;opacity:0 !important;pointer-events:none !important;}"
	var styleHost = document.head || document.documentElement
	if (styleHost != null) {
		styleHost.appendChild(prehideStyle)
	}
}

function removeThemes404Prehide() {
	var prehideStyle = document.getElementById(themes404PrehideStyleId)
	if (prehideStyle != null) {
		prehideStyle.remove()
	}
}

var roproThemeFallbackImage = "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
var safeThemeDataImageRegex = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i

function removeElementById(elementId) {
	if (typeof elementId != "string" || elementId.trim().length == 0) {
		return
	}
	var element = document.getElementById(elementId)
	while (element != null) {
		if (element != null && element.parentNode != null) {
			element.parentNode.removeChild(element)
		}
		element = document.getElementById(elementId)
	}
}

function removeThemeLoaders() {
	removeElementById("profileThemesLoader")
	removeElementById("videoThemesLoader")
	removeElementById("customThemeLoader")
}

function removeSectionLoader(sectionLoaderId) {
	removeElementById(sectionLoaderId)
}

function sanitizeThemeImageSource(rawUrl) {
	var normalizedUrl = typeof rawUrl == "string" ? rawUrl.trim() : ""
	if (normalizedUrl.length == 0) {
		return ""
	}
	var strippedUrl = stripTags(normalizedUrl)
	if (safeThemeDataImageRegex.test(strippedUrl)) {
		return strippedUrl
	}
	var base64Value = strippedUrl.replace(/\s+/g, "")
	if (/^[A-Za-z0-9+/=]{24,}$/.test(base64Value)) {
		return "data:image/jpeg;charset=utf-8;base64," + base64Value
	}
	if (typeof roproApiAdapter.getSafeImageUrl == "function") {
		var safeUrl = roproApiAdapter.getSafeImageUrl(strippedUrl)
		return safeUrl == null ? "" : safeUrl
	}
	return ""
}

function sanitizeThemeAssetPathSegment(fileName) {
	var normalized = typeof fileName == "string" ? stripTags(fileName) : ""
	normalized = (normalized == null ? "" : normalized.trim())
	if (normalized.length == 0) {
		return ""
	}
	normalized = normalized.split("?")[0].split("#")[0]
	normalized = normalized.split(/[\\\/]/).pop()
	normalized = normalized.replace(/[\x00-\x1f\x7f]/g, "")
	if (normalized.length == 0) {
		return ""
	}
	if (normalized.length > 255) {
		normalized = normalized.slice(0, 255)
	}
	return encodeURIComponent(normalized.replace(/\.\./g, ""))
}

function toSafeNumber(value, fallback) {
	var parsed = parseFloat(value)
	if (isNaN(parsed)) {
		return fallback
	}
	return parsed
}

function parsePxValue(pxValue) {
	var parsed = parseInt(String(pxValue == null ? "" : pxValue), 10)
	if (isNaN(parsed)) {
		return 0
	}
	return parsed
}

function sanitizeCssBackgroundImage(imageUrl, fallback) {
	var safeUrl = sanitizeThemeImageSource(imageUrl)
	if (safeUrl.length > 0) {
		return "url(" + safeUrl + ")"
	}
	return fallback == null || fallback.length == 0 ? "" : fallback
}

function sanitizeThemePayload(theme) {
	if (theme == null || typeof theme != "object") {
		return null
	}
	var normalizedThemeName = typeof theme['theme'] == "string" ? stripTags(theme['theme']).trim() : ""
	if (normalizedThemeName.length == 0) {
		return null
	}
	var hasThemeFlag = false
	if (theme != null && typeof theme == "object") {
		hasThemeFlag = Object.prototype.hasOwnProperty.call(theme, 'flag')
	}
	return {
		theme: normalizedThemeName,
		thumbnail: typeof theme['thumbnail'] == "string" ? stripTags(theme['thumbnail']).trim() : "",
		flag: hasThemeFlag
	}
}

