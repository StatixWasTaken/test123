(function () {
	if (window.__roproLaunchListenerInstalled === true) {
		return
	}
	window.__roproLaunchListenerInstalled = true

	var METHODS = [
		'joinGameInstance',
		'joinMultiplayerGame',
		'joinPrivateGame',
		'playTogetherGame',
	]

	var pollCount = 0
	var interval = setInterval(function () {
		pollCount++
		if (pollCount > 300) {
			clearInterval(interval)
			return
		}
		if (
			typeof Roblox === 'undefined' ||
			Roblox.GameLauncher == null
		) {
			return
		}
		var allWrapped = true
		for (var i = 0; i < METHODS.length; i++) {
			var key = METHODS[i]
			var fn = Roblox.GameLauncher[key]
			if (typeof fn !== 'function') {
				allWrapped = false
				continue
			}
			if (fn.__roproWrapped === true) continue
			var original = fn
			var wrapped = function (orig) {
				var w = function (placeId) {
					try {
						var normalized = parseInt(placeId, 10)
						if (Number.isFinite(normalized) && normalized > 0) {
							document.dispatchEvent(new CustomEvent('ropro-game-launch', {
								detail: { placeId: normalized }
							}))
						}
					} catch (_) {  }
					return orig.apply(this, arguments)
				}
				w.__roproWrapped = true
				return w
			}(original)
			Roblox.GameLauncher[key] = wrapped
		}
		if (allWrapped) {
			clearInterval(interval)
		}
	}, 100)
})()
