function getSubscription(userID) {
	return new Promise(resolve => {
		async function doGet(resolve) {
			roproApiAdapter.request("ropro_get_subscription_with_key", {key: await getStorage("subscriptionKey")}, function(data){
				if (typeof data === "string") {
					var canonical = roproApiAdapter.normalizeSubscriptionTier(data);
					if (canonical !== "unknown") {
						setLocalStorage('rpSubscription', canonical);
						resolve(canonical);
						return;
					}
				}
				resolve(data);
			})
		}
		doGet(resolve)
	})
}

function getStorage(key) {
	return new Promise((resolve, reject) => {
		chrome.storage.sync.get(key, function (obj) {
			if (chrome.runtime.lastError || obj == null || typeof obj !== "object") {
				reject(new Error(chrome.runtime.lastError ? chrome.runtime.lastError.message : "storage read returned no result"))
				return
			}
			resolve(obj[key])
		})
	})
}

function markSettingTouched(setting) {
	if (typeof setting !== "string" || setting.length === 0) {
		return
	}
	userTouchedSettings.add(setting)
}

function shouldSkipHydrationForSetting(setting) {
	return userTouchedSettings.has(setting)
}

function persistSettingsFromInteraction(setting) {
	markSettingTouched(setting)
	if (doneLoading && !hydratingSettings) {
		getSettings()
	}
}

function bindSettingsPersistenceListeners() {
	$('.ui.fitted.toggle.checkbox').on('click', function() {
		this.classList.toggle('checked')
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'setting_toggle',
			tag: 'DIV',
			text: this.id,
			page: location.pathname
		});
		persistSettingsFromInteraction(this.id)
	})
	var immediatePersistSelectIds = ['declineThreshold', 'cancelThreshold']
	for (var i = 0; i < immediatePersistSelectIds.length; i++) {
		var selectElement = document.getElementById(immediatePersistSelectIds[i])
		if (selectElement == null) {
			continue
		}
		selectElement.addEventListener('change', function(e) {
			if (e != null && e.target != null) {
				persistSettingsFromInteraction(e.target.id)
			}
		})
	}
}

bindSettingsPersistenceListeners()

document.getElementById('saveDiscord').addEventListener('click', async function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'save_discord_button',
		tag: 'BUTTON',
		text: 'Save Discord',
		page: location.pathname
	});
	userID = await getStorage('rpUserID')
	if (await checkVerification()) {
		var discordValue = document.getElementById('discordValue').value
		if (!discordNameLoaded && stripTags(discordValue).trim() === "") {
			alert(_tOpt('options.feature.linkDiscordUsername.notCleared', 'Your Discord did not load. RoPro did not clear it. Reload the page to try again.'))
			return
		}
		roproApiAdapter.request("ropro_save_discord", {userId: userID, discord: discordValue}, function(data) {
			if (data == "SUCCESS") {
				discordNameLoaded = true
				clearSettingValidityNotes(document.getElementById('discordInput'))
			}
			if (data == "SUCCESS" && discordValue == "") {
				alert(_tOpt('options.discord.cleared', 'Cleared your Discord.'))
			} else if (data == "SUCCESS") {
				alert(_tOpt('options.discord.updated', 'Updated your Discord. To remove your Discord, click save when the input box is empty.'))
			} else if (data == "ERROR FORMATTING") {
				alert(_tOpt('options.discord.invalidFormat', "Discord username format is invalid. Use your Discord username (2-32 characters, lowercase letters/numbers, '.' or '_', no '#')."))
			} else {
				alert(_tOpt('options.discord.updateFailed', 'Unable to update your Discord. This feature requires a verified 13+ Roblox account.'))
			}
		})
	} else {
		alert(_tOpt('options.discord.verifyRequired', 'You must verify your user with RoPro at roblox.com/home before updating your Discord.'))
	}
})

document.getElementById('activateSubscription').addEventListener('click', async function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'activate_subscription_button',
		tag: 'BUTTON',
		text: 'Activate Subscription',
		page: location.pathname
	});
	var subscriptionKey = prompt(_tOpt('options.subscriptionKey.prompt', 'Please enter the subscription key we emailed you with your purchase:'))
	if (subscriptionKey != null && subscriptionKey.length > 0) {
		roproApiAdapter.request("ropro_activate_key", {key: subscriptionKey}, function(data){
			if (data == "success") {
				alert(_tOpt('options.subscriptionKey.activated', 'Successfully activated subscription.'))
				setTimeout(function(){
					setStorage("subscriptionKey", subscriptionKey);
					location.reload()
				})
			} else if (data == "already_activated") {
				alert(_tOpt('options.subscriptionKey.alreadyActivated', 'Error: This key has already been linked to another user. If you would like to change the Roblox account associated with your subscription please click the Manage Subscription button.'))
			} else if (data == "invalid_key") {
				alert(_tOpt('options.subscriptionKey.invalid', 'Error: This key is invalid. Please double check the key or contact support at https://ropro.io/support', {supportUrl: 'https://ropro.io/support'}))
			} else if (data == "expired_key") {
				alert(_tOpt('options.subscriptionKey.expired', 'Error: This subscription has expired.'))
			} else if (data == "unknown_error") {
				alert(_tOpt('options.subscriptionKey.unknownError', 'Error: Unknown error. Please relaunch the extension to resolve this error.'))
			} else if (data == "not_logged_in") {
				alert(_tOpt('options.subscriptionKey.notLoggedIn', 'Error: You are not currently logged in to Roblox. Please log in to allow RoPro to link the subscription key to your Roblox account.'))
			} else if (data == "verification_required") {
				alert(_tOpt('options.subscriptionKey.verificationRequired', 'Error: Please complete Roblox verification before activating a Plus key.'))
			}
		})
	}
})

function syncLinkDiscordRowVisibility() {
	var row = document.getElementById('linkDiscordRow')
	var toggle = document.getElementById('linkedDiscord')
	if (row == null || toggle == null) {
		return
	}
	var toggleRow = toggle.closest('li')
	var toggleRowHidden = toggleRow != null && toggleRow.style.display === 'none'
	if (!toggleRowHidden && !toggle.classList.contains('disabled')) {
		row.style.display = ''
	} else {
		row.style.display = 'none'
	}
}

function check(setting) {
	if (document.getElementById(setting) != null) {
		return document.getElementById(setting).classList.contains('checked')
	} else {
		return false
	}
}

function clearSettingValidityNotes(settingElement) {
	if (settingElement == null || settingElement.parentNode == null) {
		return
	}
	var labelNode = settingElement.parentNode.getElementsByTagName('p')[0]
	if (labelNode == null) {
		return
	}
	var notes = labelNode.getElementsByClassName('ropro-setting-validity-note')
	for (var i = notes.length - 1; i >= 0; i--) {
		notes[i].remove()
	}
}

function clearPremiumRequiredSettingToggleBlocker(settingElement) {
	if (settingElement == null) {
		return
	}
	if (typeof settingElement.__roproPremiumRequiredToggleBlocker === "function") {
		settingElement.removeEventListener('click', settingElement.__roproPremiumRequiredToggleBlocker, true)
		delete settingElement.__roproPremiumRequiredToggleBlocker
	}
	settingElement.removeAttribute('data-ropro-premium-toggle-blocked')
}

function bindPremiumRequiredSettingToggleBlocker(settingElement) {
	if (settingElement == null) {
		return
	}
	clearPremiumRequiredSettingToggleBlocker(settingElement)
	var handler = function(e) {
		if (e != null && typeof e.preventDefault === "function") {
			e.preventDefault()
		}
		if (e != null && typeof e.stopPropagation === "function") {
			e.stopPropagation()
		}
		if (e != null && typeof e.stopImmediatePropagation === "function") {
			e.stopImmediatePropagation()
		}
		settingElement.classList.remove("checked")
		var settingInput = settingElement.getElementsByTagName("input")[0]
		if (settingInput != null) {
			settingInput.removeAttribute("checked")
		}
	}
	settingElement.__roproPremiumRequiredToggleBlocker = handler
	settingElement.setAttribute('data-ropro-premium-toggle-blocked', '1')
	settingElement.addEventListener('click', handler, true)
}

function appendSettingValidityNote(settingElement, text) {
	if (settingElement == null || settingElement.parentNode == null || typeof text !== 'string' || text.length === 0) {
		return
	}
	var labelNode = settingElement.parentNode.getElementsByTagName('p')[0]
	if (labelNode == null) {
		return
	}
	var note = document.createElement('div')
	note.className = 'ropro-setting-validity-note'
	note.style.position = 'static'
	note.style.display = 'block'
	note.style.fontSize = '8.5px'
	note.style.width = 'auto'
	note.style.textAlign = 'left'
	note.style.fontStyle = 'italic'
	note.textContent = text
	labelNode.appendChild(note)
}

var unsavedSettingOriginals = {}

function trackUnsavedSettingChanges(oldSettings, newSettings) {
	userTouchedSettings.forEach(function(key) {
		if (oldSettings == null
			|| !Object.prototype.hasOwnProperty.call(newSettings, key)
			|| Object.prototype.hasOwnProperty.call(unsavedSettingOriginals, key)
			|| oldSettings[key] === newSettings[key]) {
			return
		}
		unsavedSettingOriginals[key] = oldSettings[key]
	})
}

function restoreUnsavedSettings() {
	for (var key of Object.keys(unsavedSettingOriginals)) {
		var savedValue = unsavedSettingOriginals[key]
		settings[key] = savedValue
		var control = document.getElementById(key)
		if (control == null) {
			continue
		}
		if (control.tagName == "SELECT") {
			if (savedValue != null) {
				control.value = String(savedValue)
			}
			continue
		}
		var input = control.getElementsByTagName('input')[0]
		if (savedValue === true) {
			control.classList.add('checked')
			if (input != null) {
				input.setAttribute('checked', true)
			}
		} else {
			control.classList.remove('checked')
			if (input != null) {
				input.removeAttribute('checked')
			}
		}
	}
	unsavedSettingOriginals = {}
	syncLinkDiscordRowVisibility()
}

function persistSettingsPayload() {
	settingsPersistQueued = true
	settingsPersistPromise = settingsPersistPromise.then(async function() {
		while (settingsPersistQueued) {
			settingsPersistQueued = false
			var changes = {}
			for (var key of Object.keys(unsavedSettingOriginals)) {
				if (settings[key] === unsavedSettingOriginals[key]) {
					delete unsavedSettingOriginals[key]
				} else {
					changes[key] = settings[key]
				}
			}
			if (Object.keys(changes).length == 0) {
				continue
			}
			var latestSettings = await getStorage("rpSettings")
			if (latestSettings == null || typeof latestSettings !== "object" || Array.isArray(latestSettings)) {
				latestSettings = {}
			}
			await setStorage("rpSettings", Object.assign({}, latestSettings, changes))
			for (var savedKey of Object.keys(changes)) {
				if (settings[savedKey] === changes[savedKey]) {
					delete unsavedSettingOriginals[savedKey]
				} else {
					unsavedSettingOriginals[savedKey] = changes[savedKey]
				}
			}
		}
	}).catch(function(error) {
		settingsPersistQueued = false
		restoreUnsavedSettings()
		catchAndLog('ERR-PG-5096', 'persistSettingsPayload')(error);
		if (typeof RoProErrorToast !== "undefined") {
			RoProErrorToast.show("ERR-PG-5096");
		}
		console.error("Failed to persist options settings:", error)
	})
}

function getSettings() {
	newSettings = {
		"sandbox": check("sandbox"),
		"profileThemes": typeof settings['profileThemes'] == "boolean" ? settings['profileThemes'] : true,
		"globalThemes": typeof settings['globalThemes'] == "boolean" ? settings['globalThemes'] : true,
		"profileThemeVisible": typeof settings['profileThemeVisible'] == "boolean" ? settings['profileThemeVisible'] : true,
		"lastOnlinePrivacy": check("lastOnlinePrivacy"),
		"genreFilters": check("genreFilters"),
		"popularToday": check("popularToday"),
		"reputation": check("reputation"),
		"linkedDiscord": check("linkedDiscord"),
		"profileValue": check("profileValue"),
		"tradeOffersPage": check("tradeOffersPage"),
		"tradeOffersPost": check("tradeOffersPost"),
		"tradeOffersWishlist": check("tradeOffersWishlist"),
		"itemInfoCard": check("itemInfoCard"),
		"mostRecentServer": check("mostRecentServer"),
		"tradeAge": check("tradeAge"),
		"projectedWarningItemPage": check("projectedWarningItemPage"),
		"quickTradeResellers": check("quickTradeResellers"),
		"hideSerials": check("hideSerials"),
		"premiumServerFilters": check("premiumServerFilters"),
		"premiumServerCardInfo": check("premiumServerCardInfo"),
		"liveLikeDislikeFavoriteCounters": check("liveLikeDislikeFavoriteCounters"),
		"sandboxOutfits": check("sandboxOutfits"),
		"moreTradePanel": check("moreTradePanel"),
		"tradeValueCalculator": check("tradeValueCalculator"),
		"tradeDemandRatingCalculator": check("tradeDemandRatingCalculator"),
		"tradeItemValue": check("tradeItemValue"),
		"tradeItemDemand": check("tradeItemDemand"),
		"itemPageValueDemand": check("itemPageValueDemand"),
		"tradePageProjectedWarning": check("tradePageProjectedWarning"),
		"embeddedRolimonsItemLink": check("embeddedRolimonsItemLink"),
		"embeddedRolimonsUserLink": check("embeddedRolimonsUserLink"),
		"tradeOffersValueCalculator": check("tradeOffersValueCalculator"),
		"tradeProtection": check("tradeProtection"),
		"liveVisits": check("liveVisits"),
		"livePlayers": check("livePlayers"),
		"tradePreviews": check("tradePreviews"),
		"quickItemSearch": check("quickItemSearch"),
		"tradeNotifier": check("tradeNotifier"),
		"autoDecline": check("autoDecline"),
		"declineThreshold": parseInt(document.getElementById('declineThreshold').value),
		"cancelThreshold": parseInt(document.getElementById('cancelThreshold').value),
		"roproIcon": check("roproIcon"),
			"hideDeclinedNotifications": check("hideDeclinedNotifications"),
			"hideOutboundNotifications": check("hideOutboundNotifications"),
			"quickDecline": check("quickDecline"),
			"quickCancel": check("quickCancel"),
			"hideTradeBots": check("hideTradeBots"),
			"autoDeclineTradeBots": check("autoDeclineTradeBots"),
			"suspectedBotBadges": check("suspectedBotBadges"),
			"tradePanel": check("tradePanel"),
			"winLossDisplay": check("winLossDisplay"),
		"mostPlayedGames": check("mostPlayedGames"),
		"roproShuffle": check("roproShuffle"),
		"avatarEditorChanges": check("avatarEditorChanges"),
		"playtimeTracking": check("playtimeTracking"),
		"morePlaytimeSorts": check("morePlaytimeSorts"),
		"roproBadge": check("roproBadge"),
		"mutualFriends": check("mutualFriends"),
		"moreMutuals": check("moreMutuals"),
		"serverInviteLinks": check("serverInviteLinks"),
		"serverFilters": check("serverFilters"),
		"randomServer": check("randomServer"),
		"experienceQuickSearch": check("experienceQuickSearch"),
		"experienceQuickPlay": check("experienceQuickPlay"),
		"animatedProfileThemes": check("animatedProfileThemes"),
		"privateServerToggleEnabled": check("privateServerToggleEnabled"),
		"themeColorAdjustments": check("themeColorAdjustments")
	}
	changed = typeof settings == 'undefined' || !shallowEqual(settings, newSettings)
	if (changed) {
		console.log(newSettings)
		oldSettings = settings
		trackUnsavedSettingChanges(oldSettings, newSettings)
		settings = newSettings
		persistSettingsPayload()
		var oldLastOnlinePrivacy = oldSettings != null ? oldSettings['lastOnlinePrivacy'] : undefined
		var oldGlobalThemes = oldSettings != null ? oldSettings['globalThemes'] : undefined
		if (oldLastOnlinePrivacy != newSettings['lastOnlinePrivacy']) {
			chrome.runtime.sendMessage({greeting: "SyncLastOnlinePresence"}, function() {})
		}
		if (newSettings['globalThemes'] == true && oldGlobalThemes != newSettings['globalThemes']) {
			console.log("Updating global theme.")
			updateGlobalTheme()
		}
	}
}
