function getCurrentGameRouteId() {
	var pathMatch = window.location.pathname.match(GAME_PAGE_ROUTE_REGEX)
	if (pathMatch == null || pathMatch.length < 2) {
		return null
	}
	var parsedGameId = parseInt(pathMatch[1], 10)
	if (!Number.isFinite(parsedGameId) || parsedGameId <= 0) {
		return null
	}
	return parsedGameId
}

function isGamePageTabActive(expectedGameId = null) {
	if (document.visibilityState !== "visible") {
		return false
	}
	if (typeof document.hasFocus === "function" && !document.hasFocus()) {
		return false
	}
	var currentGameId = getCurrentGameRouteId()
	if (currentGameId == null) {
		return false
	}
	var normalizedExpectedGameId = parseInt(expectedGameId, 10)
	if (Number.isFinite(normalizedExpectedGameId) && normalizedExpectedGameId > 0) {
		return currentGameId === normalizedExpectedGameId
	}
	return true
}

var ROBLOX_UNSERVABLE_SORT_SELECT_VALUES = ["Recommended", "BestLatency"]

function getRobloxServerSortOrderFromSelect() {
	var serverSortSelect = document.getElementById('sort-select')
	if (serverSortSelect == null || serverSortSelect.value !== "OccupancyAsc") {
		return "Desc"
	}
	return "Asc"
}
