
function getRoProMutualCountWrapper() {
	return document.getElementById('mutualCountWrapper')
}

function setRoProMutualHeaderLoading(headerText) {
	var headerNode = document.getElementById('mutualHeader')
	if (headerNode != null) {
		headerNode.innerText = stripTags(headerText || "Mutual Friends")
	}
	var countNode = document.getElementById('mutualNumber')
	if (countNode != null) {
		countNode.innerText = ""
	}
	var countWrapper = getRoProMutualCountWrapper()
	if (countWrapper != null) {
		countWrapper.style.display = "none"
	}
}

function setRoProMutualHeaderCount(countValue) {
	var countNode = document.getElementById('mutualNumber')
	if (countNode != null) {
		countNode.innerText = String(countValue)
	}
	var countWrapper = getRoProMutualCountWrapper()
	if (countWrapper != null) {
		countWrapper.style.display = ""
	}
}

function getRoProMutualCardsContainer() {
	var mutualTab = document.getElementsByClassName('mutuals-tab-content')[0]
	if (mutualTab == null) {
		return null
	}
	var cardsContainer = mutualTab.getElementsByClassName('hlist avatar-cards')[0]
	if (cardsContainer == null) {
		return null
	}
	return cardsContainer
}

function ensureRoProMutualRenderSurface(renderToken) {
	if (renderToken !== roproMutualLoadRenderToken) {
		return false
	}
	return getRoProMutualCardsContainer() != null
}

function setRoProMutualCardsMarkup(markup, renderToken) {
	if (!ensureRoProMutualRenderSurface(renderToken)) {
		return false
	}
	var cardsContainer = getRoProMutualCardsContainer()
	if (cardsContainer == null) {
		return false
	}
	// eslint-disable-next-line no-unsanitized/property -- markup is extension-internal (loading spinner HTML or escaped message)
	cardsContainer.innerHTML = markup
	return true
}

function setRoProMutualLoadingState(headerText, renderToken) {
	setRoProMutualHeaderLoading(headerText)
	return setRoProMutualCardsMarkup(roproMutualLoadingSpinnerHTML, renderToken)
}

function setRoProMutualEmptyState(message, renderToken) {
	var wrapper = document.createElement('div')
	wrapper.style.cssText = 'margin-top:20px;text-align:center;'
	wrapper.textContent = message
	return setRoProMutualCardsMarkup(wrapper.outerHTML, renderToken)
}

function setRoProMutualFailureState(renderToken, onRetry) {
	var wrapper = document.createElement('div')
	wrapper.style.cssText = 'margin-top:20px;text-align:center;'
	if (typeof onRetry !== 'function') {
		wrapper.textContent = roproApiAdapter.LOAD_FAILURE_TITLE
		return setRoProMutualCardsMarkup(wrapper.outerHTML, renderToken)
	}
	wrapper.appendChild(document.createTextNode(roproApiAdapter.LOAD_FAILURE_TITLE + ' '))
	var retryLink = document.createElement('a')
	retryLink.className = 'ropro-mutual-retry'
	retryLink.style.cssText = 'cursor:pointer;text-decoration:underline;'
	retryLink.textContent = roproApiAdapter.LOAD_FAILURE_RETRY
	wrapper.appendChild(retryLink)
	if (!setRoProMutualCardsMarkup(wrapper.outerHTML, renderToken)) {
		return false
	}
	var container = getRoProMutualCardsContainer()
	if (container != null) {
		var link = container.getElementsByClassName('ropro-mutual-retry')[0]
		if (link != null) {
			link.addEventListener('click', function(e) {
				if (e != null) { e.preventDefault() }
				if (typeof onRetry === 'function') { onRetry() }
			})
		}
	}
	return true
}

function getRoProMutualLoadConfig(type) {
	if (type == "Mutual Friends") {
		return {
			headerText: "Mutual Friends",
			emptyMessage: "You don't share any friends with this user.",
			loadFn: function() {
				return fetchMutualFriends(userId)
			},
			logResults: false,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Followers") {
		return {
			headerText: "Mutual Followers",
			emptyMessage: "You don't share any followers with this user.",
			loadFn: function() {
				return fetchMutualFollowers(userId)
			},
			logResults: false,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Following") {
		return {
			headerText: "Mutual Following",
			emptyMessage: "You don't share any following with this user.",
			loadFn: function() {
				return fetchMutualFollowing(userId)
			},
			logResults: false,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Favorite Games") {
		return {
			headerText: "Mutual Favorite Games",
			emptyMessage: "You don't share any favorite games with this user.",
			loadFn: function() {
				return fetchMutualFavorites(userId, 9)
			},
			logResults: true,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Badges") {
		return {
			headerText: "Mutual Badges",
			emptyMessage: "You don't share any badges with this user.",
			loadFn: function() {
				return fetchMutualBadges(userId)
			},
			logResults: true,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Communities" || type == "Mutual Groups") {
		return {
			headerText: "Mutual Communities",
			emptyMessage: "You don't share any communities with this user.",
			loadFn: function() {
				return fetchMutualGroups(userId)
			},
			logResults: true,
			supportsInventoryPrivateError: false
		}
	}
	if (type == "Mutual Items") {
		return {
			headerText: "Mutual Items",
			emptyMessage: "You don't share any items with this user.",
			loadFn: function() {
				return fetchMutualItems(userId)
			},
			logResults: true,
			supportsInventoryPrivateError: true
		}
	}
	if (type == "Mutual Limiteds") {
		return {
			headerText: "Mutual Limiteds",
			emptyMessage: "You don't share any limiteds with this user.",
			loadFn: function() {
				return fetchMutualLimiteds(userId)
			},
			logResults: true,
			supportsInventoryPrivateError: true
		}
	}
	return null
}

async function loadMutuals(type) {
	console.log(type)
	var renderToken = ++roproMutualLoadRenderToken
	resetRoProMutualSearchState()
	if (type != "Mutual Friends") {
		var currentMoreMutualsGate = await refreshMoreMutualsGateState()
		if (!isFriendsVisualGateAllowed(currentMoreMutualsGate)) {
			if (isFriendsVisualGateUpsellEligible(currentMoreMutualsGate)) {
				upgradeModal()
			} else {
				showFriendsVisualGateIssue(currentMoreMutualsGate)
			}
			return
		}
	}
	var loadConfig = getRoProMutualLoadConfig(type)
	if (loadConfig == null) {
		return
	}
	if (!setRoProMutualLoadingState(loadConfig.headerText, renderToken)) {
		return
	}
	var mutuals = await loadConfig.loadFn()
	if (!ensureRoProMutualRenderSurface(renderToken)) {
		return
	}
	var hasReadFailure = !Array.isArray(mutuals)
	if (hasReadFailure) {
		mutuals = []
	}
	if (loadConfig.logResults) {
		console.log(mutuals)
	}
	if (!setRoProMutualCardsMarkup("", renderToken)) {
		return
	}
	var hasRateLimitedError =
		loadConfig.supportsInventoryPrivateError &&
		mutuals.length > 0 &&
		mutuals[0] != null &&
		typeof mutuals[0] == "object" &&
		mutuals[0].rateLimited === true
	var hasInventoryPrivateError =
		loadConfig.supportsInventoryPrivateError &&
		mutuals.length > 0 &&
		mutuals[0] != null &&
		typeof mutuals[0] == "object" &&
		mutuals[0].isPrivate === true
	var hasLoadFailureError =
		loadConfig.supportsInventoryPrivateError &&
		mutuals.length > 0 &&
		mutuals[0] != null &&
		typeof mutuals[0] == "object" &&
		!hasRateLimitedError &&
		!hasInventoryPrivateError &&
		("error" in mutuals[0])
	if (hasReadFailure) {
		setRoProMutualHeaderCount("—")
		if (!setRoProMutualFailureState(renderToken, null)) {
			return
		}
	} else if (hasRateLimitedError || hasLoadFailureError) {
		setRoProMutualHeaderCount("—")
		if (!setRoProMutualFailureState(renderToken, function() { loadMutuals(type) })) {
			return
		}
	} else if (hasInventoryPrivateError) {
		setRoProMutualHeaderCount("Error")
		if (!setRoProMutualEmptyState("This user's Inventory is private.", renderToken)) {
			return
		}
	} else {
		setRoProMutualHeaderCount(mutuals.length)
		for (var i = 0; i < mutuals.length; i++) {
			if (!ensureRoProMutualRenderSurface(renderToken)) {
				return
			}
			addMutualCard(mutuals[i])
		}
		if (mutuals.length == 0) {
			if (!setRoProMutualEmptyState(loadConfig.emptyMessage, renderToken)) {
				return
			}
		}
	}
	if (!ensureRoProMutualRenderSurface(renderToken)) {
		return
	}
	applyRoProMutualSearchAndPagination(true)
}

