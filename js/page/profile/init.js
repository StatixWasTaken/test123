var ROPRO_PROFILE_HEADER_WAIT_LIMIT_MS = 15000

function findRoProProfileHeaderCaption() {
	var captionNodes = document.getElementsByClassName('profile-header-names')
	return captionNodes.length > 0 ? captionNodes[0] : findRoProLastOnlineHeaderParent()
}

function waitForRoProProfileHeaderCaption() {
	return new Promise(function(resolve) {
		var existingCaption = findRoProProfileHeaderCaption()
		if (existingCaption != null) {
			resolve(existingCaption)
			return
		}
		var observer = null
		var limitTimer = null
		function finish(caption) {
			observer.disconnect()
			clearTimeout(limitTimer)
			resolve(caption)
		}
		observer = new MutationObserver(function() {
			var caption = findRoProProfileHeaderCaption()
			if (caption != null) {
				finish(caption)
			}
		})
		observer.observe(document.documentElement, {childList: true, subtree: true})
		limitTimer = setTimeout(function() {
			finish(null)
		}, ROPRO_PROFILE_HEADER_WAIT_LIMIT_MS)
	})
}

function mountRoProProfileChipRow(caption) {
	if (caption == null) {
		if (location.href.includes("/profile")) {
			catchAndLog("ERR-PG-5204", "profile_header_chips")(new Error("anchor not found: profile header caption"))
		}
		return
	}
	var reputationDiv = document.createElement('div')
	reputationDiv.setAttribute("id", "reputationDiv")
	reputationDiv.setAttribute("style", stripTags(reputationDivPosition) + ":6px;visibility:initial;text-align:center;")
	var legacyProfileDetails = caption.getElementsByClassName('profile-header-details')
	if (legacyProfileDetails.length > 0) {
		caption.insertBefore(reputationDiv, legacyProfileDetails[0])
	} else {
		caption.appendChild(reputationDiv)
	}
	moveRoProLastOnlineHeaderLineToBottom(caption)
	ensureRoProProfileHeaderPlacementObserver()
}

async function mainProfile() {
	if (location.href.includes("/profile")) {
		try {
			if (document.documentElement != null) {
				document.documentElement.classList.remove('ropro-profile-theme-active')
				document.documentElement.classList.add('ropro-profile-theme-loading')
			}
			if (document.body != null) {
				document.body.classList.remove('ropro-profile-theme-active')
				document.body.classList.add('ropro-profile-theme-loading')
			}
			var profileThemesSettingPromise = fetchSetting("profileThemes")
			;(async function() {
				var profileThemesEnabled = await profileThemesSettingPromise
				if (!profileThemesEnabled) {
					if (document.documentElement != null) {
						document.documentElement.classList.remove('ropro-profile-theme-loading')
						document.documentElement.classList.remove('ropro-profile-theme-active')
					}
					if (document.body != null) {
						document.body.classList.remove('ropro-profile-theme-loading')
						document.body.classList.remove('ropro-profile-theme-active')
					}
					return
				}
				try {
					RoProBreadcrumb.log('feature', 'injected', { feature: 'profileThemes', page: location.pathname });
					profileUserID = getIdFromURL(location.href)
					myUserID = await getStorage("rpUserID")
					var info = await getTheme(profileUserID)
					if (info != null && info.theme != null) {
						await addThemeMain(JSON.parse(info.theme))
					}
				} catch (themeError) {
					console.log(themeError)
					catchAndLog("ERR-PG-5112", "profile_theme_loading")(themeError)
				}
				if (document.documentElement != null && !document.documentElement.classList.contains('ropro-profile-theme-active')) {
					document.documentElement.classList.remove('ropro-profile-theme-loading')
				}
				if (document.body != null && !document.body.classList.contains('ropro-profile-theme-active')) {
					document.body.classList.remove('ropro-profile-theme-loading')
				}
			})()
				setTimeout(async function() {
					userID = getIdFromURL(location.href)
					renderRoProLastOnlineLine(userID)
					RoProBreadcrumb.log('feature', 'injected', { feature: 'lastOnlinePrivacy', page: location.pathname });
				}, 1)
			} catch (e) {
				console.log(e)
				catchAndLog("ERR-PG-5113", "profile_init")(e)
			}
			userID = getIdFromURL(location.href)
			if (userID != undefined && userID != 0) {
				var reputationEnabled = await fetchSetting("reputation")
				var linkedDiscordEnabled = await fetchSetting("linkedDiscord")
				var profileValueEnabled = await fetchSetting("profileValue")
				var reputationDivMounted = waitForRoProProfileHeaderCaption().then(mountRoProProfileChipRow)
				var myId = await getStorage("rpUserID")
				if (userID != myId && await fetchSetting("mutualFriends")) {
					try {
						addMutuals()
						RoProBreadcrumb.log('feature', 'injected', { feature: 'mutualFriends', page: location.pathname });
					} catch(e) {
						console.log(e)
						catchAndLog("ERR-PG-5114", "profile_add_mutuals")(e)
					}
				}
				var rawInfo = await getInfo(userID, myId)
				await reputationDivMounted
				var profileVerificationRequired = roproApiAdapter.isVerificationRequired(rawInfo)
				var info = normalizeRoProUserInfo(rawInfo)
				if (reputationEnabled && !profileVerificationRequired && isRoProProfileUserInfoLoaded(rawInfo)) {
					addReputation(info.reputation, info.liked, myId == userID)
					RoProBreadcrumb.log('feature', 'injected', { feature: 'reputation', page: location.pathname });
				}
				if (info.discord.length > 0 && linkedDiscordEnabled) {
					addDiscord(info.discord)
					RoProBreadcrumb.log('feature', 'injected', { feature: 'linkedDiscord', page: location.pathname });
				}
			if (reputationEnabled) {
				likeButton = document.getElementById('likeButton')
				if (likeButton != null) {
					likeButton.addEventListener("click", function(){
						RoProBreadcrumb.log('interaction', 'click', {
							feature: 'reputation',
							element: 'profile_like_button',
							tag: 'BUTTON',
							page: location.pathname
						});
						changeReputation()
					})
				}
				}
				var showRoProBadgeOnMyProfile = await fetchSetting("roproBadge")
				var shouldRenderRoProBadge = userID != myId || showRoProBadgeOnMyProfile
				if (profileVerificationRequired && userID == myId && (reputationEnabled || linkedDiscordEnabled || showRoProBadgeOnMyProfile || await profileThemesSettingPromise)) {
					roproApiAdapter.showVerificationPrompt(document.getElementById('reputationDiv'), {
						surface: "profile_header",
						message: "Verify your RoPro user. Then reload this page to see RoPro features on your profile."
					})
				}
				if (info.tier != "none" && shouldRenderRoProBadge) {
					addRoProInfo(info.tier, info.user_since, info.subscribed_for)
					RoProBreadcrumb.log('feature', 'injected', { feature: 'roproBadge', page: location.pathname });
				}
				if (shouldRenderRoProBadge) {
					console.log(info.icons)
					for (var i = 0; i < info.icons.length; i++) {
						addProfileIcon(info.icons[i].name, info.icons[i].description, info.icons[i].image, info.icons[i].link)
					}
				}
			if (profileValueEnabled) {
				addValue(fetchProfileValue(userID), userID)
				RoProBreadcrumb.log('feature', 'injected', { feature: 'profileValue', page: location.pathname });
			}
		}
	}
}

mainProfile()

window.addEventListener('load', (event) => {
	if (window.location.hash.includes("#ropro-status")) {
		document.getElementById('profile-header-update-status').click()
	}
});
