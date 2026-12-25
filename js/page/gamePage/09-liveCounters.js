async function liveCounters() {
	var liveVoteAnimationState = {
		up: { currentValue: null, timerId: null, node: null },
		down: { currentValue: null, timerId: null, node: null }
	}

	function parseVoteCounterNodeValue(node) {
		if (!(node instanceof Element)) {
			return null
		}
		var rawText = stripTags(node.textContent || '').replace(/,/g, '').trim()
		if (!/^[0-9]+$/.test(rawText)) {
			return null
		}
		var parsed = parseInt(rawText, 10)
		if (!Number.isFinite(parsed) || parsed < 0) {
			return null
		}
		return parsed
	}

	function clearVoteAnimationTimer(kind) {
		var state = liveVoteAnimationState[kind]
		if (state == null) {
			return
		}
		if (state.timerId != null) {
			clearInterval(state.timerId)
			state.timerId = null
		}
	}

	function setVoteCounterNodeValue(node, value) {
		if (!(node instanceof Element) || !Number.isFinite(value) || value < 0) {
			return
		}
		node.style.fontSize = "11px"
		node.textContent = addCommas(Math.floor(value))
		node.setAttribute("title", stripTags(node.textContent))
	}

	function animateLiveVoteCounter(kind, node, targetValue) {
		if (!(node instanceof Element) || !Number.isFinite(targetValue) || targetValue < 0) {
			return
		}
		var state = liveVoteAnimationState[kind]
		if (state == null) {
			return
		}
		clearVoteAnimationTimer(kind)
		state.node = node
		var startValue = Number.isFinite(state.currentValue)
			? Math.floor(state.currentValue)
			: parseVoteCounterNodeValue(node)
		var endValue = Math.floor(targetValue)
		if (!Number.isFinite(startValue) || startValue < 0) {
			startValue = endValue
		}
		if (startValue === endValue) {
			state.currentValue = endValue
			setVoteCounterNodeValue(node, endValue)
			return
		}
		var direction = endValue > startValue ? 1 : -1
		var range = Math.abs(endValue - startValue)
		var frameMs = 50
		var durationMs = Math.min(10000, Math.max(900, Math.floor(range / 2)))
		var frames = Math.max(1, Math.floor(durationMs / frameMs))
		var stepAmount = Math.max(1, Math.ceil(range / frames))
		var currentValue = startValue
		setVoteCounterNodeValue(node, currentValue)
		state.timerId = setInterval(function() {
			if (!(state.node instanceof Element) || !document.contains(state.node)) {
				clearVoteAnimationTimer(kind)
				return
			}
			currentValue += stepAmount * direction
			if ((direction > 0 && currentValue >= endValue) || (direction < 0 && currentValue <= endValue)) {
				currentValue = endValue
			}
			state.currentValue = currentValue
			setVoteCounterNodeValue(state.node, currentValue)
			if (currentValue === endValue) {
				clearVoteAnimationTimer(kind)
			}
		}, frameMs)
	}

	function isVoteLabelMatch(text, kind) {
		if (typeof text !== "string" || text.trim().length === 0) {
			return false
		}
		var normalized = text.trim().toLowerCase()
		if (kind === "up") {
			return normalized.indexOf("like") !== -1 && normalized.indexOf("dislike") === -1
		}
		if (kind === "down") {
			return normalized.indexOf("dislike") !== -1
		}
		return false
	}

	function findVoteCountNodeFromLabeledButton(root, kind) {
		if (root == null || typeof root.querySelectorAll !== "function") {
			return null
		}
		var buttons = root.querySelectorAll('button, [role="button"]')
		for (var i = 0; i < buttons.length; i++) {
			var button = buttons[i]
			if (!(button instanceof Element)) {
				continue
			}
			var ariaLabel = button.getAttribute('aria-label')
			if (!isVoteLabelMatch(ariaLabel, kind)) {
				continue
			}
			var countNodes = button.querySelectorAll('span, p, div')
			for (var j = 0; j < countNodes.length; j++) {
				var candidate = countNodes[j]
				if (!(candidate instanceof Element)) {
					continue
				}
				var text = stripTags(candidate.textContent || '').replace(/,/g, '').trim()
				if (/^[0-9]+$/.test(text)) {
					return candidate
				}
			}
		}
		return null
	}

	function findVoteCounterNode(root, kind) {
		var primaryId = kind === "up" ? 'vote-up-text' : 'vote-down-text'
		var byId = document.getElementById(primaryId)
		if (byId != null) {
			return byId
		}
		if (root == null || typeof root.querySelector !== "function") {
			return null
		}
		var fallbackSelectors = kind === "up"
			? [
				'[data-testid="upvote-count"]',
				'[data-testid="up-vote-count"]',
				'[data-testid="vote-up-count"]'
			]
			: [
				'[data-testid="downvote-count"]',
				'[data-testid="down-vote-count"]',
				'[data-testid="vote-down-count"]'
			]
		for (var i = 0; i < fallbackSelectors.length; i++) {
			var node = root.querySelector(fallbackSelectors[i])
			if (node != null) {
				return node
			}
		}
		return findVoteCountNodeFromLabeledButton(root, kind)
	}

	function resolveLiveVoteCounterNodes() {
		var statsRoots = [
			document.querySelector('#game-detail-meta-data'),
			document.querySelector('.game-stat-container'),
			document.querySelector('.game-stats-container'),
			document.body
		]
		for (var i = 0; i < statsRoots.length; i++) {
			var root = statsRoots[i]
			if (!(root instanceof Element)) {
				continue
			}
			var upNode = findVoteCounterNode(root, "up")
			var downNode = findVoteCounterNode(root, "down")
			if (upNode != null || downNode != null) {
				return { up: upNode, down: downNode }
			}
		}
		return { up: null, down: null }
	}

	var voteCounterObservers = { up: null, down: null }

	function setupVoteCounterObserver(kind, node) {
		if (!(node instanceof Element)) {
			return
		}
		if (voteCounterObservers[kind] != null) {
			voteCounterObservers[kind].disconnect()
			voteCounterObservers[kind] = null
		}
		var debounceTimer = null
		var observer = new MutationObserver(function() {
			if (debounceTimer != null) {
				clearTimeout(debounceTimer)
			}
			debounceTimer = setTimeout(function() {
				debounceTimer = null
				var state = liveVoteAnimationState[kind]
				if (state == null || !Number.isFinite(state.currentValue) || state.currentValue < 0) {
					return
				}
				if (!(node instanceof Element) || !document.contains(node)) {
					observer.disconnect()
					voteCounterObservers[kind] = null
					return
				}
				var currentDomValue = parseVoteCounterNodeValue(node)
				if (currentDomValue !== Math.floor(state.currentValue)) {
					setVoteCounterNodeValue(node, state.currentValue)
				}
			}, 100)
		})
		observer.observe(node, { characterData: true, childList: true, subtree: true })
		voteCounterObservers[kind] = observer
	}

	async function loadCounters() {
		if (document.hidden || !isGamePageTabActive(parseInt(globalGameId, 10))) {
			return
		}
		var votesResponse = null
		try {
			votesResponse = await fetchVotes(myUniverseId)
		} catch (_) {
			catchAndLog("ERR-PG-5103", "live_counters_fetch_votes")(_)
			return
		}
		var votes = extractGameCacheVotesRow(myUniverseId, votesResponse)
		if (votes == null || typeof votes !== "object") {
			return
		}
		var counterNodes = resolveLiveVoteCounterNodes()
		var upvotes = counterNodes.up
		var downvotes = counterNodes.down
		var upvoteCount = parseInt(votes.upVotes, 10)
		var downvoteCount = parseInt(votes.downVotes, 10)
		if (upvotes != null && Number.isFinite(upvoteCount) && upvoteCount >= 0) {
			animateLiveVoteCounter("up", upvotes, upvoteCount)
			setupVoteCounterObserver("up", upvotes)
		}
		if (downvotes != null && Number.isFinite(downvoteCount) && downvoteCount >= 0) {
			animateLiveVoteCounter("down", downvotes, downvoteCount)
			setupVoteCounterObserver("down", downvotes)
		}
		var upBtn = document.querySelector('.upvote')
		var downBtn = document.querySelector('.downvote')
		var lastVoteClickAt = 0
		function onVoteClick() {
			var now = Date.now()
			if (now - lastVoteClickAt < 3000) {
				return
			}
			lastVoteClickAt = now
			setTimeout(loadCounters, 500)
			setTimeout(loadCounters, 2500)
		}
		if (upBtn != null && !upBtn.hasAttribute('data-ropro-vote-listener')) {
			upBtn.setAttribute('data-ropro-vote-listener', '1')
			upBtn.addEventListener('click', onVoteClick, true)
		}
		if (downBtn != null && !downBtn.hasAttribute('data-ropro-vote-listener')) {
			downBtn.setAttribute('data-ropro-vote-listener', '1')
			downBtn.addEventListener('click', onVoteClick, true)
		}
	}
	async function loadCountersIfEnabled() {
		var liveCountersEnabled = false
		try {
			liveCountersEnabled = (await fetchSetting("liveLikeDislikeFavoriteCounters")) === true
		} catch (_) {
			catchAndLog("ERR-PG-5104", "live_counters_fetch_setting")(_)
			liveCountersEnabled = false
		}
		if (!liveCountersEnabled) {
			return
		}
		if (!loadCountersIfEnabled._breadcrumbLogged) {
			loadCountersIfEnabled._breadcrumbLogged = true;
			RoProBreadcrumb.log('feature', 'injected', { feature: 'liveLikeDislikeFavoriteCounters', page: location.pathname });
		}
		await loadCounters()
	}
	setTimeout(function() {
		loadCountersIfEnabled().catch(catchAndLog('ERR-PG-5040', 'liveCountersStartup'))
	}, LIVE_VOTE_COUNTER_STARTUP_DELAY_MS)
	setInterval(function() {
		loadCountersIfEnabled().catch(catchAndLog('ERR-PG-5041', 'liveCountersRefresh'))
	}, LIVE_VOTE_COUNTER_REFRESH_INTERVAL_MS)
}

var timerArray = [];

function animateValue(obj, start, end, duration) {
    if (start === end) return;
    var range = end - start;
    var current = start;
    var increment = end > start? Math.ceil(Math.abs(end-start)/500) : -1 * Math.ceil(Math.abs(end-start)/500);
    var stepTime = Math.abs(Math.floor(duration / (range/Math.abs(increment))));
    var timer = setInterval(function() {
		if ((typeof currentVisits != 'undefined' && start == currentVisits) || (typeof currentPlayers != 'undefined' && start == currentPlayers)) {
			current += increment;
			obj.textContent = addCommas(current);
			if ((increment >= 0 && current >= end) || (increment < 0 && current <= end)) {
				clearInterval(timer);
				obj.textContent = addCommas(end);
				obj.setAttribute("title", stripTags(obj.innerHTML))
			}
		}
	}, stepTime);
	timerArray.push([obj, timer])
}

async function livePlaying() {
	var liveVisitsSetting = await fetchSetting("liveVisits");
	var livePlayingSetting = await fetchSetting("livePlayers");
	if (livePlayingSetting) RoProBreadcrumb.log('feature', 'injected', { feature: 'livePlayers', page: location.pathname });
	if (liveVisitsSetting) RoProBreadcrumb.log('feature', 'injected', { feature: 'liveVisits', page: location.pathname });
	if (liveVisitsSetting || livePlayingSetting) {
		async function loadPlaying() {
			if (!isGamePageTabActive(parseInt(globalGameId, 10))) {
				return
			}
			if (liveVisitsSetting || livePlayingSetting) {
				var gameInfo = await fetchGameInfo(myUniverseId)
				var playing = parseInt(gameInfo.data[0].playing)
				var visits = parseInt(gameInfo.data[0].visits)
				var firstGameStat = document.getElementsByClassName('game-stat')[0]
				var playingObj = firstGameStat ? firstGameStat.getElementsByTagName('p')[1] : null
				var visitsObj = document.getElementById('game-visits-count')
				if (playingObj == null || visitsObj == null) {
					return
				}
				var oldPlaying, oldVisits
				if (playingObj.classList.contains('ropro-live-stats')) {
					oldPlaying = parseInt(playingObj.getAttribute('ropro-live-stats'))
					oldVisits = parseInt(visitsObj.getAttribute('ropro-live-stats'))
					playingObj.setAttribute('ropro-live-stats', playing)
					visitsObj.setAttribute('ropro-live-stats', visits)
				} else {
					oldPlaying = playing
					oldVisits = visits
					playingObj.setAttribute('ropro-live-stats', playing)
					visitsObj.setAttribute('ropro-live-stats', visits)
					playingObj.classList.add('ropro-live-stats')
					visitsObj.classList.add('ropro-live-stats')
				}
				if (livePlayingSetting) {
					playingObj.textContent = addCommas(oldPlaying)
				}
				if (liveVisitsSetting) {
					visitsObj.textContent = addCommas(oldVisits)
				}
				for (var i = 0; i < timerArray.length; i++) {
					clearInterval(timerArray[i][1])
				}
				timerArray = []
				if (livePlayingSetting) {
					animateValue(playingObj, oldPlaying, playing, 5000);
					currentPlayers = oldPlaying;
				}
				if (oldVisits <= visits && liveVisitsSetting) {
					animateValue(visitsObj, oldVisits, visits, 10000);
					currentVisits = oldVisits;
				}
			}
		}
		setTimeout(loadPlaying, 1000)
		setInterval(loadPlaying, LIVE_PLAYING_COUNTER_REFRESH_INTERVAL_MS)
	}
}


function stripTags(s) {
	if (typeof s == "undefined" || s == null) {
		return ""
	}
	return String(s).replace(/(<([^>]+)>)/gi, "").replace(/</g, "").replace(/>/g, "").replace(/'/g, "").replace(/"/g, "").replace(/`/g, "");
 }

function formatTime(time) {
    suffix = " hr"
    if (time < 60) {
        suffix = " minute"
		if (time != 1) {
			suffix += "s"
		}
    } else {
		oldTime = time
        time = Math.floor(time / 60)
		if (time != 1) {
			suffix += "s"
		}
		if (time <= 99) {
			suffix += " " + (oldTime - (time * 60)) + " min"
			if ((oldTime - (time * 60)) != 1) {
				suffix += "s"
			}
		}
    }
    return time + suffix
}

function getDaysSince(date) {
    now = new Date().getTime()
    return Math.floor(Math.abs((date - now) / (24 * 60 * 60 * 1000)))
}
