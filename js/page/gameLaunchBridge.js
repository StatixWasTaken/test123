(function () {
	document.addEventListener('ropro-game-launch', function (event) {
		try {
			var detail = event.detail
			if (detail == null || typeof detail !== 'object') return
			var placeId = detail.placeId
			if (typeof placeId !== 'number' || !Number.isSafeInteger(placeId) || placeId <= 0) return
			chrome.runtime.sendMessage({ greeting: 'NotifyGameLaunch', placeId: placeId })
		} catch (_) {  }
	})
})()
