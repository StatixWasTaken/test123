function catchAndLog(code, operation) {
	return function (e) {
		try {
			document.dispatchEvent(new CustomEvent('ropro-page-error', {
				detail: {
					code: String(code),
					operation: String(operation),
					message: (e && e.message) ? String(e.message) : String(e)
				}
			}));
		} catch (_e) {}
	};
}

(function() {
	var MAX_FIBER_DEPTH = 80
	var MAX_TREE_NODES = 20000
	var CARD_SELECTORS = [
		'.right-panel .item-card-container',
		'#avatar-react-container .tab-content .item-card-container'
	]

	function getFiberFromNode(node) {
		if (node == null) {
			return null
		}
		var keys = Object.keys(node)
		for (var i = 0; i < keys.length; i++) {
			if (keys[i].indexOf('__reactFiber$') === 0 || keys[i].indexOf('__reactInternalInstance$') === 0) {
				return node[keys[i]]
			}
		}
		return null
	}

	function getCurrentFiberPath(fiber) {
		var top = fiber
		while (top.return != null) {
			top = top.return
		}
		var root = top.stateNode
		if (root == null || root.current == null) {
			return null
		}
		var stack = [{fiber: root.current, parent: null}]
		for (var visited = 0; stack.length > 0 && visited < MAX_TREE_NODES; visited++) {
			var entry = stack.pop()
			if (entry.fiber === fiber || entry.fiber === fiber.alternate) {
				var path = []
				for (var step = entry; step != null; step = step.parent) {
					path.push(step.fiber)
				}
				return path
			}
			if (entry.fiber.sibling != null) {
				stack.push({fiber: entry.fiber.sibling, parent: entry.parent})
			}
			if (entry.fiber.child != null) {
				stack.push({fiber: entry.fiber.child, parent: entry})
			}
		}
		return null
	}

	function isAssetTemplate(item) {
		return item != null && typeof item === 'object' && parseInt(item.id) > 0 && item.type === 'Asset'
	}

	function findToggleSourceFromNode(node) {
		var fiber = getFiberFromNode(node)
		if (fiber == null) {
			return null
		}
		var path = getCurrentFiberPath(fiber)
		if (path == null) {
			return null
		}
		for (var depth = 0; depth < path.length && depth < MAX_FIBER_DEPTH; depth++) {
			var props = path[depth].memoizedProps
			if (props != null && typeof props === 'object' && typeof props.onItemClicked === 'function' && isAssetTemplate(props.item)) {
				return {onItemClicked: props.onItemClicked, template: props.item, node: node}
			}
		}
		return null
	}

	function findToggleSource() {
		for (var s = 0; s < CARD_SELECTORS.length; s++) {
			var cards = document.querySelectorAll(CARD_SELECTORS[s])
			for (var c = 0; c < cards.length; c++) {
				if (cards[c].closest('.recommendations-container') != null) {
					continue
				}
				var link = cards[c].querySelector('a.item-card-thumb-container')
				var source = findToggleSourceFromNode(link)
				if (source != null) {
					return source
				}
			}
		}
		return null
	}

	function isValidToggleRequest(request) {
		return Number.isSafeInteger(request.assetId) && request.assetId > 0 &&
			typeof request.selected === 'boolean' &&
			Number.isSafeInteger(request.assetTypeId) && request.assetTypeId > 0 &&
			typeof request.assetTypeName === 'string' && /^[A-Za-z0-9]{1,64}$/.test(request.assetTypeName) &&
			typeof request.name === 'string' && request.name.length <= 200
	}

	function buildToggleEvent(node) {
		var noop = function() {}
		return {
			type: 'click',
			target: node,
			currentTarget: node,
			nativeEvent: {type: 'click', target: node, currentTarget: node, preventDefault: noop, stopPropagation: noop},
			preventDefault: noop,
			stopPropagation: noop,
			persist: noop
		}
	}

	function answerToggle(requestId, ok, reason) {
		document.dispatchEvent(new CustomEvent('ropro-avatar-native-toggle-result', {
			detail: JSON.stringify({requestId: requestId, ok: ok, reason: reason})
		}))
	}

	document.addEventListener('ropro-avatar-native-toggle', function(event) {
		var request = null
		try {
			request = JSON.parse(event.detail)
		} catch (e) {
			return
		}
		if (request == null || typeof request !== 'object' || typeof request.requestId !== 'string' || request.requestId.length > 64) {
			return
		}
		if (!isValidToggleRequest(request)) {
			answerToggle(request.requestId, false, 'bad_input')
			return
		}
		var source = findToggleSource()
		if (source == null) {
			answerToggle(request.requestId, false, 'no_handler')
			return
		}
		var item = Object.assign({}, source.template, {
			id: request.assetId,
			name: request.name,
			type: 'Asset',
			itemType: 'Asset',
			thumbnailType: 'Asset',
			thumbnail: {Final: false, Url: ''},
			link: 'https://www.roblox.com/catalog/' + request.assetId + '/Item',
			assetType: Object.assign({}, source.template.assetType, {id: request.assetTypeId, name: request.assetTypeName}),
			selected: request.selected,
			expirationTime: null
		})
		try {
			source.onItemClicked(item, buildToggleEvent(source.node))
		} catch (e) {
			catchAndLog('ERR-PG-5139', 'dispatch_avatar_native_toggle')(e)
			answerToggle(request.requestId, false, 'threw')
			return
		}
		answerToggle(request.requestId, true, '')
	})
})();

document.addEventListener('reloadAvatar', function(event) {
	angular.element(document.getElementById('UserAvatar')).scope().redrawThumbnail()
})

document.addEventListener('setScales', function(event) {
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.scales.height.value = event.detail.height
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.scales.width.value = event.detail.width
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.scales.proportion.value = event.detail.proportion
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.scales.bodyType.value = event.detail.bodyType
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.scales.head.value = event.detail.head
	angular.element(document.getElementById('proportions-scale')).scope().$parent.$parent.updateScales()
});

(function() {
	var _avatarApiHostToken = 'avatar.roblox.com'
	var _avatarWearWritePattern = /\/v\d+\/avatar(\?|$)|\/set-wearing-assets(\?|$)/i
	function isAvatarWriteMethod(method) {
		var m = (method || 'GET').toUpperCase()
		return m === 'POST' || m === 'PATCH' || m === 'PUT'
	}
	function dispatchAvatarStateChanged(url, method, status) {
		try {
			document.dispatchEvent(new CustomEvent('ropro-avatar-state-changed', {
				detail: {url: String(url), method: String(method), status: parseInt(status) || 0}
			}))
			if (_avatarWearWritePattern.test(String(url))) {
				document.dispatchEvent(new CustomEvent('ropro-avatar-wear-written'))
			}
		} catch (e) { catchAndLog("ERR-PG-5108", "dispatch_avatar_state_changed")(e) }
	}

	if (typeof window.fetch === 'function') {
		var _origFetch = window.fetch
		window.fetch = function(url, opts) {
			var result = _origFetch.apply(this, arguments)
			try {
				var urlStr = typeof url === 'string' ? url : (url && typeof url.url === 'string' ? url.url : '')
				if (urlStr.indexOf(_avatarApiHostToken) !== -1 && isAvatarWriteMethod(opts && opts.method)) {
					result.then(function(response) {
						if (response && response.ok) {
							dispatchAvatarStateChanged(urlStr, opts && opts.method, response.status)
						}
					}).catch(catchAndLog('ERR-PG-5062', 'avatarFetchObserver'))
				}
			} catch (e) { catchAndLog("ERR-PG-5109", "fetch_observer_url_match")(e) }
			return result
		}
	}

	if (typeof XMLHttpRequest === 'function') {
		var _origXHROpen = XMLHttpRequest.prototype.open
		var _origXHRSend = XMLHttpRequest.prototype.send
		XMLHttpRequest.prototype.open = function(method, url) {
			this._roproAvatarUrl = typeof url === 'string' ? url : ''
			this._roproAvatarMethod = typeof method === 'string' ? method : ''
			return _origXHROpen.apply(this, arguments)
		}
		XMLHttpRequest.prototype.send = function() {
			var xhr = this
			try {
				if (xhr._roproAvatarUrl.indexOf(_avatarApiHostToken) !== -1 && isAvatarWriteMethod(xhr._roproAvatarMethod)) {
					xhr.addEventListener('load', function() {
						if (xhr.status >= 200 && xhr.status < 300) {
							dispatchAvatarStateChanged(xhr._roproAvatarUrl, xhr._roproAvatarMethod, xhr.status)
						}
					})
				}
			} catch (e) { catchAndLog("ERR-PG-5110", "xhr_observer_avatar_write")(e) }
			return _origXHRSend.apply(this, arguments)
		}
	}
})()