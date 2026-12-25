
document.addEventListener('ropro-join-server', function (event) {
	var detail = event.detail
	if (detail == null || typeof detail !== 'object') {
		return
	}
	var placeId = detail.placeId
	var serverId = detail.serverId
	if (
		typeof Roblox === 'undefined' ||
		Roblox.GameLauncher == null ||
		typeof Roblox.GameLauncher.joinGameInstance !== 'function'
	) {
		return
	}
	Roblox.GameLauncher.joinGameInstance(placeId, serverId)

	if (document.getElementById('ropro-launch-overlay-style') == null) {
		var launchOverlayStyle = document.createElement('style')
		launchOverlayStyle.id = 'ropro-launch-overlay-style'
		launchOverlayStyle.textContent = '.foundation-web-dialog-overlay[data-ropro-launch-hidden],#react-dialog-container[data-ropro-launch-hidden]{display:none !important;pointer-events:none !important}'
		document.head.appendChild(launchOverlayStyle)
	}
	var observer = new MutationObserver(function () {
		var overlay = document.querySelector('.foundation-web-dialog-overlay')
		if (overlay != null) {
			overlay.setAttribute('data-ropro-launch-hidden', '')
			var container = document.getElementById('react-dialog-container')
			if (container != null) {
				container.setAttribute('data-ropro-launch-hidden', '')
			}
			observer.disconnect()
		}
	})
	observer.observe(document.body, { childList: true, subtree: true })
	setTimeout(function () { observer.disconnect() }, 3000)
})
