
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

function _logFetchServerError(code, operation, e) {
	catchAndLog(code, operation)(e);
}

var serverContainerInterval = setInterval(function () {
	serverContainer = document.getElementById('rbx-public-game-server-item-container')
	if (serverContainer != null) {
		servers = $('btroblox') ? $('.rbx-public-game-server-item', serverContainer) : $('.rbx-public-game-server-item:not(.ropro-checked)', serverContainer);
		for (var i = 0; i < servers.length; i++) {
				var server = servers.get(i)
			try {
				serverProps = angular.element(server).context[Object.keys(angular.element(server).context)[0]].return.memoizedProps
				gameId = serverProps.id
				placeId = serverProps.placeId
				if (gameId.length > 0) {
					var normalizedGameId = gameId.replace(/[^a-zA-Z0-9-]/g, '')
					server.setAttribute('data-placeid', placeId)
					if (server.getAttribute('data-gameid') != normalizedGameId) {
						server.setAttribute('data-gameid', normalizedGameId)
						if (server.getElementsByClassName('create-server-link').length > 0 && gameId != server.getElementsByClassName('create-server-link')[0].getAttribute('data-serverid')) {
							server.getElementsByClassName('create-server-link')[0].remove();
							server.classList.remove('ropro-server-invite-added');
							if (server.getElementsByClassName('ropro-server-info').length > 0) {
								server.getElementsByClassName('ropro-server-info')[0].remove();
							}
							if (server.getElementsByClassName('ropro-uptime-info').length > 0) {
								server.getElementsByClassName('ropro-uptime-info')[0].remove();
							}
						}
					}
				}
			} catch (e) { _logFetchServerError("ERR-PG-5105", "angular_parse_public_servers", e) }
			servers.get(i).classList.add('ropro-checked')
		}
	}
	serverContainer = document.getElementById('rbx-friends-game-server-item-container')
	if (serverContainer != null) {
		servers = $('.rbx-friends-game-server-item:not(.ropro-checked)')
		for (var i = 0; i < servers.length; i++) {
					var server = servers.get(i)
					try {
						var serverProps = angular.element(server).context[Object.keys(angular.element(server).context)[0]].alternate.return.memoizedProps
						var gameId = serverProps.id
						var placeId = serverProps.placeId
						if (gameId.length > 0) {
							server.setAttribute('data-gameid', gameId)
							server.setAttribute('data-placeid', placeId)
						}
					} catch (e) {
						console.log(e)
						_logFetchServerError("ERR-PG-5106", "angular_parse_friend_servers", e)
			}
			servers.get(i).classList.add('ropro-checked')
		}
	}
}, 500)
