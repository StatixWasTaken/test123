function getRoProProfileHeaderChipOrder(chipId) {
	if (chipId == "valueLink") {
		return 10
	}
	if (chipId == "reputationLikeButton") {
		return 20
	}
	if (chipId == "discordLink") {
		return 30
	}
	return 100
}

function insertRoProProfileHeaderChip(reputationDiv, chipNode) {
	if (reputationDiv == null || chipNode == null) {
		return
	}
	if (chipNode.id == null || chipNode.id.length == 0) {
		reputationDiv.appendChild(chipNode)
		return
	}
	var existingChip = reputationDiv.querySelector(`#${chipNode.id}`)
	if (existingChip != null) {
		existingChip.remove()
	}
	var chipOrder = getRoProProfileHeaderChipOrder(chipNode.id)
	var children = reputationDiv.children
	for (var i = 0; i < children.length; i++) {
		var existingOrder = getRoProProfileHeaderChipOrder(children[i].id)
		if (existingOrder > chipOrder) {
			reputationDiv.insertBefore(chipNode, children[i])
			return
		}
	}
	reputationDiv.appendChild(chipNode)
}

function createRoProProfileChip(tagName, chipId, variantClass) {
	var chipNode = document.createElement(tagName)
	chipNode.id = chipId
	chipNode.className = "ropro-profile-chip " + variantClass
	return chipNode
}

function createRoProProfileChipIcon(iconClass, iconId = null) {
	var iconNode = document.createElement("span")
	iconNode.className = "ropro-profile-chip-icon " + iconClass
	iconNode.setAttribute("aria-hidden", "true")
	if (iconId != null) {
		iconNode.id = iconId
	}
	return iconNode
}

function createRoProProfileChipLabel(labelId) {
	var labelNode = document.createElement("span")
	labelNode.id = labelId
	labelNode.className = "ropro-profile-chip-label"
	return labelNode
}

function addValue(value, userID) {
	var reputationDiv = document.getElementById('reputationDiv')
	if (reputationDiv == null) {
		return
	}
	var valueNode = createRoProProfileChip("a", "valueLink", "ropro-profile-chip-rolimons")
	valueNode.href = `https://www.rolimons.com/player/${parseInt(userID)}`
	valueNode.target = "_blank"
	valueNode.rel = "noopener noreferrer"
	valueNode.appendChild(createRoProProfileChipIcon("ropro-profile-chip-icon-rolimons"))
	var valueAmount = createRoProProfileChipLabel("valueAmount")
	var valueLoadingBar = document.createElement("span")
	valueLoadingBar.id = "valueLoadingBar"
	valueLoadingBar.className = "ropro-profile-chip-spinner"
	valueLoadingBar.setAttribute("role", "status")
	valueLoadingBar.setAttribute("aria-label", "Loading value")
	valueAmount.appendChild(valueLoadingBar)
	valueNode.appendChild(valueAmount)
	insertRoProProfileHeaderChip(reputationDiv, valueNode)
	moveRoProLastOnlineHeaderLineToBottom(reputationDiv.parentElement)
	Promise.resolve(value).then(function(result) {
		var resolvedValue = result != null && typeof result == "object" ? result['value'] : null
		var valueAmount = document.getElementById('valueAmount')
		if (valueAmount == null) {
			return
		}
		if (resolvedValue == "private") {
			valueAmount.innerText = "Private Inventory"
			return
		}
		var parsedValue = parseInt(resolvedValue, 10)
		if (!isNaN(parsedValue)) {
			valueAmount.innerText = addCommas(parsedValue)
			return
		}
		if (typeof resolvedValue == "string" && resolvedValue.length > 0) {
			valueAmount.innerText = stripTags(resolvedValue)
			return
		}
		valueAmount.innerText = "Unavailable"
	}).catch(function(e) {
		catchAndLog('ERR-PG-5071', 'resolveProfileValue')(e);
		var valueAmount = document.getElementById('valueAmount')
		if (valueAmount != null) {
			valueAmount.innerText = "Unavailable"
		}
	})
}

function addDiscord(discord) {
	var reputationDiv = document.getElementById("reputationDiv")
	if (reputationDiv == null) {
		return
	}
	var discordNode = createRoProProfileChip("span", "discordLink", "ropro-profile-chip-discord")
	discordNode.appendChild(createRoProProfileChipIcon("ropro-profile-chip-icon-discord"))
	var discordName = createRoProProfileChipLabel("discordName")
	discordName.textContent = stripTags(discord)
	discordNode.appendChild(discordName)
	insertRoProProfileHeaderChip(reputationDiv, discordNode)
	moveRoProLastOnlineHeaderLineToBottom(reputationDiv.parentElement)
}

sendingPost = false

function setRoProReputationLiked(likeButton, liked) {
	likeButton.setAttribute("liked", liked ? "true" : "false")
}

function playRoProReputationPop(likeButton) {
	likeButton.classList.remove("ropro-profile-chip-animating")
	void likeButton.offsetWidth
	likeButton.classList.add("ropro-profile-chip-animating")
}

var roproReputationVotes = []
var roproReputationSavedState = null
var roproReputationSavedIndex = -1

function getRoProReputationChipState(likeButton) {
	return {
		liked: likeButton.getAttribute("liked") == "true",
		value: parseRoProInteger(likeButton.getAttribute('reputation-value'), 0)
	}
}

function showRoProReputationChipState(likeButton, repValueText, state) {
	setRoProReputationLiked(likeButton, state.liked)
	repValueText.textContent = addCommas(state.value)
	likeButton.setAttribute('reputation-value', state.value)
}

function settleRoProReputationVote(vote, response, likeButton, repValueText) {
	var verificationRequired = roproApiAdapter.isVerificationRequired(response)
	vote.settled = true
	vote.saved = response !== "ERROR" && !verificationRequired
	if (vote.saved && vote.index > roproReputationSavedIndex) {
		roproReputationSavedIndex = vote.index
		roproReputationSavedState = vote.state
	}
	var newestVote = roproReputationVotes[roproReputationVotes.length - 1]
	if (!newestVote.settled || newestVote.saved) {
		return
	}
	showRoProReputationChipState(likeButton, repValueText, roproReputationSavedState)
	if (vote !== newestVote) {
		return
	}
	if (verificationRequired) {
		roproApiAdapter.showVerificationPrompt(document.getElementById('reputationDiv'), { surface: "profile_reputation_vote" })
	} else if (typeof RoProErrorToast !== "undefined" && typeof RoProErrorToast.showInfo === "function") {
		RoProErrorToast.showInfo("RoPro could not save your vote. Try again.")
	}
}

function changeReputation() {
	if (!sendingPost) {
		sendingPost = true
		var type = "add"
		var likeButton = document.getElementById('reputationLikeButton')
		var repValueText = document.getElementById('repValueText')
		if (likeButton == null || repValueText == null) {
			sendingPost = false
			return
		}
		var repValue = parseRoProInteger(likeButton.getAttribute('reputation-value'), 0)
		if (roproReputationSavedState == null) {
			roproReputationSavedState = getRoProReputationChipState(likeButton)
		}
		playRoProReputationPop(likeButton)
		if (likeButton.getAttribute("liked") == "true") {
			setRoProReputationLiked(likeButton, false)
			type = "remove"
			repValueText.textContent = addCommas(repValue - 1)
			likeButton.setAttribute('reputation-value', repValue - 1)
		} else {
			setRoProReputationLiked(likeButton, true)
			type = "add"
			repValueText.textContent = addCommas(repValue + 1)
			likeButton.setAttribute('reputation-value', repValue + 1)
		}
		var vote = { index: roproReputationVotes.length, state: getRoProReputationChipState(likeButton), settled: false, saved: false }
		roproReputationVotes.push(vote)
		postReputation(type).then(function(response) {
			settleRoProReputationVote(vote, response, likeButton, repValueText)
		}, function(e) {
			console.warn("[RoPro] Reputation vote failed:", e && e.message ? e.message : String(e))
			settleRoProReputationVote(vote, "ERROR", likeButton, repValueText)
		})
		setTimeout(function() {
			sendingPost = false
		}, 500)
	}
}

async function addReputation(reputation, liked, isMe) {
	var isLiked = parseRoProBoolean(liked)
	var safeReputationValue = parseRoProInteger(reputation, 0)
	var reputationDiv = document.getElementById("reputationDiv")
	if (reputationDiv == null) {
		return
	}
	if (await fetchSetting("reputation")) {
		var reputationNode = createRoProProfileChip("a", "reputationLikeButton", "ropro-profile-chip-reputation")
		reputationNode.setAttribute("title", "Reputation")
		reputationNode.setAttribute("reputation-value", safeReputationValue)
		setRoProReputationLiked(reputationNode, isLiked)
		reputationNode.appendChild(createRoProProfileChipIcon("ropro-profile-chip-icon-reputation", "reputationLikeImage"))
		var repValueTextNode = createRoProProfileChipLabel("repValueText")
		repValueTextNode.textContent = addCommas(safeReputationValue)
		reputationNode.appendChild(repValueTextNode)
		var isOwnProfile = isMe === true
		if (isOwnProfile) {
			reputationNode.setAttribute("data-ropro-own-profile", "true")
		}
		insertRoProProfileHeaderChip(reputationDiv, reputationNode)
		var reputationLikeButton = document.getElementById('reputationLikeButton')
		if (reputationLikeButton != null && !isOwnProfile) {
			reputationLikeButton.addEventListener('click', function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'reputation',
					element: 'reputation_like_button',
					tag: 'BUTTON',
					page: location.pathname
				});
				changeReputation()
			})
			reputationLikeButton.addEventListener('animationend', function() {
				reputationLikeButton.classList.remove("ropro-profile-chip-animating")
			})
		}
	}
}

function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

