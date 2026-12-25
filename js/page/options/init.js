async function main() {
	restrict = await getStorage("restrictSettings")
	if (restrict == true) {
		document.getElementById('discordButton').style.display = "none";
		document.getElementById('supportButton').style.width = "204px";
		document.getElementById('discordInput').classList.add("disabled");
		restrictedElements = document.getElementsByClassName("restricted")
		for (i = 0; i < restrictedElements.length; i++) {
			restrictedElement = restrictedElements[i]
			restrictedElement.style.display = "none";
		}
	}
	if (!(await checkVerification())) {
		roproVerificationModal()
	}
	if (location.hash === '#verify') {
		history.replaceState(null, '', location.pathname + location.search);
		roproVerificationModal();
	}
	await syncSettings()
	settings = await getStorage("rpSettings")
	if (settings == null || typeof settings !== "object") {
		settings = {}
	}
	hydratingSettings = true
	for(let setting of Object.keys(settings)) {
		settingElement = document.getElementById(setting)
		if (settingElement != null) {
			if (settingElement.tagName == "DIV") {
				var validity = await fetchSettingValidityInfo(setting)
				clearSettingValidityNotes(settingElement)
				clearPremiumRequiredSettingToggleBlocker(settingElement)
				settingElement.removeAttribute("title")
				if (validity[0]) {
					settingElement.classList.remove("disabled")
					settingElement.style.pointerEvents = ""
					if (!shouldSkipHydrationForSetting(setting)) {
						var toggleSettingValue = await fetchSetting(setting)
						if (toggleSettingValue) {
							if (!settingElement.classList.contains("checked")) {
								settingElement.classList.add("checked")
							}
							if (!settingElement.getElementsByTagName('input')[0].hasAttribute('checked')) {
								settingElement.getElementsByTagName('input')[0].setAttribute('checked', true)
							}
						} else {
							if (settingElement.classList.contains("checked")) {
								settingElement.classList.remove("checked")
							}
							if (settingElement.getElementsByTagName('input')[0].hasAttribute('checked')) {
								settingElement.getElementsByTagName('input')[0].removeAttribute('checked')
							}
						}
					}
					} else {
						settingElement.classList.add("disabled")
						settingElement.style.pointerEvents = "none"
						if (settingElement.classList.contains("checked")) {
							settingElement.classList.remove("checked")
						}
						settingElement.getElementsByTagName("input")[0].removeAttribute("checked")
						if (validity[1]) {
							appendSettingValidityNote(settingElement, _tOpt('options.setting.disabledForMaintenance', 'Feature currently disabled for maintenance.'))
						} else if (validity.length > 2 && validity[2] === "roblox_premium_required") {
							settingElement.style.pointerEvents = "auto"
							settingElement.setAttribute("title", _tOpt('options.setting.requiresPremium', 'You can only use this setting if your Roblox account has Premium.'))
							bindPremiumRequiredSettingToggleBlocker(settingElement)
					}
					}
				if (setting === "linkedDiscord") {
					settingElement.closest("li").removeAttribute("inert")
					document.getElementById("linkDiscordRow").removeAttribute("inert")
					syncLinkDiscordRowVisibility()
				}
				settingElement.style.visibility = ""
			} else if (settingElement.tagName == "SELECT") {
				if (!shouldSkipHydrationForSetting(setting)) {
					settingElement.value = await fetchSetting(setting)
				}
				if (!await fetchSettingValidity(setting)) {
					settingElement.classList.add("disabled")
					settingElement.style.pointerEvents = "none"
				}
				settingElement.style.visibility = ""
			} else {
				if (!shouldSkipHydrationForSetting(setting)) {
					var numericSettingValue = await fetchSetting(setting)
					if (numericSettingValue > 0) {
						settingElement.value = numericSettingValue
					}
				}
				if (!await fetchSettingValidity(setting)) {
					settingElement.parentNode.classList.add("disabled")
					settingElement.style.pointerEvents = "none"
				}
			}
		}
	}
	hydratingSettings = false
	doneLoading = true
	document.body.classList.remove("ropro-settings-restoring")
	var lockedParts = document.querySelectorAll(".tabcontent[inert], .tabcontent [inert]")
	for (var lockIndex = 0; lockIndex < lockedParts.length; lockIndex++) {
		lockedParts[lockIndex].removeAttribute("inert")
	}
	syncLinkDiscordRowVisibility()
	if (userTouchedSettings.size > 0) {
		getSettings()
	}
	userID = await getStorage("rpUserID")
	username = await getStorage("rpUsername")
	subscription = (typeof userID === "undefined" || userID === null)
		? null
		: await getSubscription(userID)
	if (subscription == "free_tier" || subscription == "free" || subscription == "") {
		document.getElementById("subscriptionIcon").src = "./images/free_icon.png"
		document.getElementById("subscriptionTier").textContent = subscriptionTierLabel()
		document.getElementById("standardTierUpgrade").style.display = "block";
		document.getElementById("proTierUpgrade").style.display = "block";
	} else if (subscription == "standard_tier" || subscription == "plus") {
		document.getElementById("subscriptionIcon").src = "./images/plus_icon.png"
		document.getElementById("subscriptionTier").textContent = subscriptionTierLabel()
		document.getElementById("proTierUpgrade").style.display = "block";
	} else if (subscription == "pro_tier" || subscription == "rex" || subscription == "ultra_tier" || subscription == "ultra") {
		document.getElementById("subscriptionIcon").src = "./images/rex_icon.png"
		document.getElementById("subscriptionTier").textContent = subscriptionTierLabel()
		document.getElementById("subscriptionTier").removeAttribute("data-i18n")
		freeTrialTime = await fetchFreeTrialTime();
		if (freeTrialTime >= 0) {
			hours = freeTrialTime
			document.getElementById("freeTrialBar").textContent = _tOpt('options.subscription.freeTrialActive', 'RoPro Rex Free Trial Active - ' + parseInt(hours) + ' hrs ' + parseInt((hours - parseInt(hours)) * 60) + ' mins left', {hours: parseInt(hours), minutes: parseInt((hours - parseInt(hours)) * 60)})
			document.getElementById("freeTrialBar").style.display = "block";
			document.getElementById("freeTrialInfo").style.display = "block";
			document.getElementById("upgradeTrialBar").style.display = "inline-block";
		}
	} else {
		document.getElementById("subscriptionIcon").src = "./images/info.png"
		document.getElementById("subscriptionTier").textContent = subscriptionTierLabel()
	}
	if (typeof userID == 'undefined') {
		userID = -1
		username = _tOpt('options.user.notLoggedIn', 'Not logged in')
	}
	document.getElementById('userIcon').classList.add('ropro-player-thumbnail-' + parseInt(userID))
	loadPlayerThumbnails([parseInt(userID)])
	document.getElementById('userIcon').style.backgroundColor = "#D4D4D4"
	document.getElementById('userIcon').style.borderRadius = "8px"
	document.getElementById('usernameText').textContent = stripTags(username)
	document.getElementById('usernameText').removeAttribute('data-i18n')
	document.getElementById('subscriptionTier').removeAttribute('data-i18n')
	if (userID !== -1) {
		roproApiAdapter.request("ropro_get_user_info_test", {userId: userID, myId: userID}, function(data) {
			if (data == null || typeof data !== 'object' || typeof data.discord !== 'string') {
				console.warn("Discord name read failed:", typeof data === 'string' ? data.slice(0, 64) : typeof data)
				if (!discordNameLoaded) {
					appendSettingValidityNote(document.getElementById('discordInput'), _tOpt('options.feature.linkDiscordUsername.loadFailed', 'Your Discord did not load.'))
				}
				return
			}
			discordNameLoaded = true
			if (data.discord.length > 0) {
				var discordInput = document.getElementById('discordValue')
				if (discordInput != null && discordInput.value === '') {
					discordInput.value = stripTags(data.discord)
				}
			}
		})
	}
	document.getElementById('reloadExtension').addEventListener('click', async function(){
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'reload_extension_button',
			tag: 'BUTTON',
			text: 'Reload Extension',
			page: location.pathname
		});
		await setLocalStorage("rpSubscriptionFreshness", 0);
		await setLocalStorage("rpSubscriptionRetryAt", 0);
		chrome.runtime.reload()
	})
}

function showStoredOptionsState() {
	chrome.storage.sync.get(["rpSettings", "rpUserID", "rpUsername", "discordVerified13Plus"], function(stored) {
		if (chrome.runtime.lastError || stored == null || typeof stored !== "object") {
			console.warn("Stored settings read failed:", chrome.runtime.lastError ? chrome.runtime.lastError.message : "no result")
			return
		}
		showStoredSettingStates(stored.rpSettings)
		showStoredDiscordRows(stored.discordVerified13Plus)
		chrome.storage.local.get(["rpSubscription"], function(localStored) {
			var storedTier = (chrome.runtime.lastError || localStored == null || typeof localStored !== "object") ? undefined : localStored.rpSubscription
			Promise.resolve(window.I18n ? window.I18n.ready : undefined).then(function() {
				showStoredOptionsHeader(stored.rpUserID, stored.rpUsername, storedTier)
			}, function() {})
		})
	})
}

function showStoredSettingStates(storedSettings) {
	if (hydratingSettings || doneLoading) {
		return
	}
	if (storedSettings == null || typeof storedSettings !== "object" || Array.isArray(storedSettings)) {
		return
	}
	for (var setting of Object.keys(storedSettings)) {
		var control = document.getElementById(setting)
		var storedValue = storedSettings[setting]
		if (control != null && control.tagName == "DIV" && control.getElementsByTagName("input")[0] != null) {
			var input = control.getElementsByTagName("input")[0]
			if (storedValue === true) {
				control.classList.add("checked")
				input.setAttribute("checked", true)
			} else if (storedValue === false) {
				control.classList.remove("checked")
				input.removeAttribute("checked")
			} else {
				control.style.visibility = "hidden"
			}
		} else if (control != null && control.tagName == "SELECT") {
			var hasOption = Array.prototype.some.call(control.options, function(option) {
				return option.value === String(storedValue)
			})
			if (hasOption) {
				control.value = String(storedValue)
			} else {
				control.style.visibility = "hidden"
			}
		}
	}
	document.body.classList.remove("ropro-settings-restoring")
}

function showStoredDiscordRows(storedDiscordVerified13Plus) {
	if (hydratingSettings || doneLoading) {
		return
	}
	var toggle = document.getElementById("linkedDiscord")
	var nameRow = document.getElementById("linkDiscordRow")
	var toggleRow = toggle == null ? null : toggle.closest("li")
	if (toggleRow == null || nameRow == null || toggleRow.style.display === "none") {
		return
	}
	toggleRow.setAttribute("inert", "")
	nameRow.setAttribute("inert", "")
	if (storedDiscordVerified13Plus === true) {
		nameRow.style.display = ""
	}
}

function showStoredOptionsHeader(storedUserID, storedUsername, storedTier) {
	if (doneLoading) {
		return
	}
	if (typeof storedUserID === "undefined" || storedUserID === null || typeof storedUsername !== "string" || storedUsername.length === 0) {
		return
	}
	var tierIcons = {
		free_tier: "./images/free_icon.png",
		standard_tier: "./images/plus_icon.png",
		pro_tier: "./images/rex_icon.png"
	}
	var tier = roproApiAdapter.normalizeSubscriptionTier(storedTier)
	if (!Object.prototype.hasOwnProperty.call(tierIcons, tier)) {
		var nameElement = document.getElementById("usernameText")
		nameElement.textContent = stripTags(storedUsername)
		nameElement.removeAttribute("data-i18n")
		return
	}
	userID = storedUserID
	username = storedUsername
	subscription = tier
	document.getElementById("subscriptionIcon").src = tierIcons[tier]
	refreshUserLabels()
}

function showOptionsLoadError(error) {
	if (!doneLoading) {
		var settingsTabs = document.getElementsByClassName("tabcontent")
		for (var tabIndex = 0; tabIndex < settingsTabs.length; tabIndex++) {
			settingsTabs[tabIndex].setAttribute("inert", "")
		}
	}
	var message = error && error.message ? error.message : String(error)
	if (typeof RoProErrorLogger !== "undefined") {
		RoProErrorLogger.logError({ code: "ERR-PG-5203", operation: "options_load", message: "Settings page load failed: " + message, impact: "settings_not_loaded" })
	}
	if (typeof RoProErrorToast !== "undefined") {
		RoProErrorToast.show("ERR-PG-5203")
	}
}

main().catch(showOptionsLoadError)
showStoredOptionsState()

console.log('[RoPro] Binding clear cache handlers')
$(document).on('click', '#clearExtensionCache', function(){
	console.log('[RoPro] Clear cache button clicked, showing modal')
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'clear_extension_cache_button',
		tag: 'BUTTON',
		text: 'Clear Extension Cache',
		page: location.pathname
	});
	$('.clear_cache_modal').modal('show')
})
$(document).on('click', '#clearCacheCancel', function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'clear_cache_cancel',
		tag: 'BUTTON',
		text: 'Cancel',
		page: location.pathname
	});
	$('.clear_cache_modal').modal('hide')
})
$(document).on('click', '#clearCacheConfirm', async function(){
	var btn = this
	btn.disabled = true
	btn.textContent = _tOpt('options.cache.clearing', 'Clearing...')
	btn.style.background = '#c62828'
	btn.style.color = '#fff'
	console.log('[RoPro] Clear cache: sending ClearExtensionCache message to background')
	var response = null
	var messageError = null
	try {
		response = await chrome.runtime.sendMessage({greeting: "ClearExtensionCache"})
		console.log('[RoPro] Clear cache: background responded', response)
	} catch (e) {
		messageError = e && e.message ? e.message : String(e)
		console.warn("clear_extension_cache_msg failed:", messageError)
	}
	if (response == null || response.success !== true) {
		var clearCacheErrorCode = response == null ? "ERR-PG-5111" : "ERR-MH-5103"
		if (response == null && typeof RoProErrorLogger !== "undefined") {
			RoProErrorLogger.logError({ code: "ERR-PG-5111", operation: "clear_extension_cache", message: messageError || "no answer", impact: "cache_clear_failed" })
		}
		btn.disabled = false
		btn.textContent = _tOpt('options.modal.clearCache.cta', 'Clear Cache & Reload')
		if (typeof RoProErrorToast !== "undefined") {
			RoProErrorToast.show(clearCacheErrorCode)
		}
		return
	}
	btn.textContent = _tOpt('options.cache.clearedReloading', 'Cache cleared! Reloading...')
	console.log('[RoPro] Clear cache: reloading extension in 1.5s')
	setTimeout(function(){ chrome.runtime.reload() }, 1500)
})

function updateOptionsTitle() {
	document.title = _tOpt('options.pageTitle', 'RoPro Settings')
}

function refreshModalCloseAria() {
	var buttons = document.querySelectorAll('.ropro-modal-close')
	for (var i = 0; i < buttons.length; i++) {
		buttons[i].setAttribute('aria-label', _tOpt('options.support.closeModalAria', 'Close modal'))
	}
}

function subscriptionTierLabel() {
	if (typeof userID === "undefined" || userID === null || userID === -1) {
		return _tOpt('options.subscription.signIn', 'Sign in to Roblox to see your plan')
	}
	if (subscription == "free_tier" || subscription == "free" || subscription == "") {
		return _tOpt('options.subscription.free', 'RoPro Free')
	} else if (subscription == "standard_tier" || subscription == "plus") {
		return _tOpt('options.subscription.plus', 'RoPro Plus')
	} else if (subscription == "pro_tier" || subscription == "rex" || subscription == "ultra_tier" || subscription == "ultra") {
		return _tOpt('options.subscription.rex', 'RoPro Rex')
	}
	return _tOpt('options.subscription.error', 'Subscription Error...')
}

function refreshUserLabels() {
	if (typeof subscription === 'undefined') { return }
	var tierEl = document.getElementById('subscriptionTier')
	if (tierEl != null) {
		tierEl.textContent = subscriptionTierLabel()
		tierEl.removeAttribute('data-i18n')
	}
	var nameEl = document.getElementById('usernameText')
	if (nameEl != null) {
		nameEl.textContent = (userID === -1) ? _tOpt('options.user.notLoggedIn', 'Not logged in') : stripTags(username)
		nameEl.removeAttribute('data-i18n')
	}
}

async function internationalize() {
	if (window.I18n && window.I18n.ready) {
		try {
			await window.I18n.ready
			if (window.I18n.containers && typeof window.I18n.containers.register == "function") {
				window.I18n.containers.register(document.body)
			} else {
				window.I18n.applyTo(document.body)
				window.I18n.applyAttrs(document.body)
			}
			updateOptionsTitle()
			refreshModalCloseAria()
			if (typeof window.I18n.onChange == "function") {
				window.I18n.onChange(updateOptionsTitle)
				window.I18n.onChange(refreshModalCloseAria)
				window.I18n.onChange(refreshUserLabels)
			}
			return
		} catch (e) {
			console.warn("I18n options sweep failed:", e && e.message ? e.message : e)
		}
	}
	document.getElementById('settingsText').innerText = chrome.i18n.getMessage("settings");
	document.getElementById('manageSubscription').innerText = chrome.i18n.getMessage("manageSubscription");
	document.getElementById('activateSubscription').innerText = chrome.i18n.getMessage("activateSubscription");
	document.getElementById('supportButton').innerText = chrome.i18n.getMessage("support");
	document.getElementById('termsOfService').innerText = chrome.i18n.getMessage("termsOfService");
	document.getElementById('privacyPolicy').innerText = chrome.i18n.getMessage("privacyPolicy");
	document.getElementById('help').innerText = chrome.i18n.getMessage("help");
	document.getElementById('subscription').innerText = chrome.i18n.getMessage("subscription");
	document.getElementById('disclaimer1').innerText = chrome.i18n.getMessage("disclaimer1");
	document.getElementById('disclaimer2').innerText = chrome.i18n.getMessage("disclaimer2");
	var disclaimer3 = chrome.i18n.getMessage("disclaimer3");
	if (!disclaimer3) {
		disclaimer3 = "Because Roblox frequently updates its platform, RoPro feature availability may change over time.";
	}
	document.getElementById('disclaimer3').innerText = disclaimer3;
	$('.generalFeatures').text(chrome.i18n.getMessage("generalFeatures"));
	$('.tradingFeatures').text(chrome.i18n.getMessage("tradingFeatures"));
	$('.accountSecurityFeatures').text(chrome.i18n.getMessage("accountSecurityFeatures"));
}

window.addEventListener('load', internationalize);

(function initErrorReporting() {
  chrome.storage.local.get(["showErrorNotifications"], function (result) {
    var toggle = document.getElementById("showErrorNotifications");
    if (toggle) {
      var input = toggle.querySelector("input");
      if (input) input.checked = result.showErrorNotifications === true;
    }
  });

  var toggleEl = document.getElementById("showErrorNotifications");
  if (toggleEl) {
    toggleEl.addEventListener("click", function () {
      var input = toggleEl.querySelector("input");
      if (input) {
        var newVal = input.checked;
        RoProBreadcrumb.log('interaction', 'click', {
          feature: 'options',
          element: 'error_notifications_toggle',
          tag: 'DIV',
          text: newVal ? 'enabled' : 'disabled',
          page: location.pathname
        });
        chrome.storage.local.set({ showErrorNotifications: newVal });
      }
    });
  }

  function updateErrorCountLink(count) {
    var link = document.getElementById("errorCountLink");
    var text = document.getElementById("errorCountLinkText");
    if (!link || !text) return;
    if (count > 0) {
      text.textContent = _tOpt('options.errorCountLink.count', count + (count === 1 ? ' error' : ' errors'), {count: count});
      link.style.display = "block";
    } else {
      link.style.display = "none";
    }
  }

  var countLink = document.getElementById("errorCountLink");
  if (countLink) {
    countLink.addEventListener("click", function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'options',
        element: 'error_count_link',
        tag: 'A',
        page: location.pathname
      });
      var section = document.getElementById("errorReportingSection");
      if (section) section.scrollIntoView({ behavior: "smooth" });
    });
  }

  function loadErrorLog() {
    chrome.runtime.sendMessage({ greeting: "GetErrorLog" }, function (errors) {
    if (chrome.runtime.lastError || !Array.isArray(errors)) return;
    var headingEl = document.getElementById("recentErrorsHeading");
    if (headingEl) headingEl.textContent = _tOpt('options.errorReporting.recentErrorsCount', 'Recent Errors (' + errors.length + ')', {count: errors.length});

    updateErrorCountLink(errors.length);

    var table = document.getElementById("errorLogTable");
    if (!table) return;
    while (table.firstChild) table.removeChild(table.firstChild);

    if (errors.length === 0) {
      var empty = document.createElement("p");
      empty.style.cssText = "color:#888;font-style:italic;";
      empty.textContent = _tOpt('options.errors.noRecentErrors', 'No recent errors');
      table.appendChild(empty);
      return;
    }

    errors
      .slice()
      .reverse()
      .forEach(function (err) {
        var row = document.createElement("div");
        row.style.cssText =
          "padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.1);display:flex;justify-content:space-between;align-items:center;";

        var codeEl = document.createElement("span");
        codeEl.style.cssText = "color:#e74c3c;font-family:monospace;min-width:120px;";
        codeEl.textContent = err.code || _tOpt('options.errors.unknown', 'unknown');

        var opEl = document.createElement("span");
        opEl.style.cssText = "color:#ccc;flex:1;margin:0 10px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        opEl.textContent = err.operation || _tOpt('options.errors.unknown', 'unknown');
        opEl.title = err.operation || _tOpt('options.errors.unknown', 'unknown');

        var errCount = err.count || 1;
        var countBadge = document.createElement("span");
        var countBadgeBase = "min-width:40px;margin-right:8px;text-align:center;display:inline-block;";
        if (errCount > 1) {
          countBadge.style.cssText = countBadgeBase +
            "background:rgba(231,76,60,0.2);color:#e74c3c;font-size:10px;" +
            "font-weight:600;padding:2px 6px;border-radius:10px;";
          countBadge.textContent = "x" + errCount;
        } else {
          countBadge.style.cssText = countBadgeBase;
        }

        var timeEl = document.createElement("span");
        timeEl.style.cssText = "color:#888;font-size:11px;min-width:80px;text-align:right;";
        var diff = Date.now() - (err.timestamp || 0);
        var mins = Math.floor(diff / 60000);
        timeEl.textContent =
          mins < 1
            ? _tOpt('options.errors.timeJustNow', 'just now')
            : mins < 60
            ? _tOpt('options.errors.timeMinAgo', mins + ' min ago', {count: mins})
            : _tOpt('options.errors.timeHrAgo', Math.floor(mins / 60) + ' hr ago', {count: Math.floor(mins / 60)});

        row.appendChild(codeEl);
        row.appendChild(opEl);
        row.appendChild(countBadge);
        row.appendChild(timeEl);
        table.appendChild(row);
      });
    });
  }
  if (window.I18n && window.I18n.ready) {
    window.I18n.ready.then(loadErrorLog, loadErrorLog);
    if (typeof window.I18n.onChange == "function") {
      window.I18n.onChange(loadErrorLog);
    }
  } else {
    loadErrorLog();
  }

  var reportBtn = document.getElementById("reportBugFromErrorSection");
  if (reportBtn) {
    reportBtn.addEventListener("click", function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'options',
        element: 'report_bug_from_error_section',
        tag: 'BUTTON',
        text: 'Report Bug',
        page: location.pathname
      });
      $(".bug_report_modal").modal("show");
    });
  }

  document.addEventListener("ropro-open-bug-report", function () {
    $(".bug_report_modal").modal("show");
  });

  var clearBtn = document.getElementById("clearErrorLog");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'options',
        element: 'clear_error_log',
        tag: 'BUTTON',
        text: 'Clear Error Log',
        page: location.pathname
      });
      chrome.runtime.sendMessage({ greeting: "ClearErrorLog" }, function () {
        var headingEl = document.getElementById("recentErrorsHeading");
        if (headingEl) headingEl.textContent = _tOpt('options.errorReporting.recentErrorsCount', 'Recent Errors (0)', {count: 0});
        var table = document.getElementById("errorLogTable");
        if (table) {
          while (table.firstChild) table.removeChild(table.firstChild);
          var empty = document.createElement("p");
          empty.style.cssText = "color:#888;font-style:italic;";
          empty.textContent = _tOpt('options.errors.noRecentErrors', 'No recent errors');
          table.appendChild(empty);
        }
        updateErrorCountLink(0);
      });
    });
  }
})();
