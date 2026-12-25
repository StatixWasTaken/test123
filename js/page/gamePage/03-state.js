
var pageIndex = 0;
var customServerList = null;
var globalGameId = 0;
var myUniverseId = 0;
var serverInviteLinksEnabled = false;
var serverFilterCacheWarmupPromise = null;
var serverFilterCacheGameId = null;
var SERVER_FILTER_ROWS_PER_PAGE = 2;
var SERVER_FILTER_LOAD_MORE_DELAY_MS = 600;
var SERVER_FILTER_DEFAULT_SAMPLE_SIZE = 150;
var SERVER_FILTER_PLAYER_COUNT_SAMPLE_SIZE = 500;
var SERVER_FILTER_PLAYER_COUNT_CURSOR_TARGET = 5;
var SERVER_FILTER_PLAYER_COUNT_MAX_RENDER_THRESHOLD = 1000;
var SERVER_FILTER_POPULATION_FALLBACK_HINT_SAMPLE_SIZE = 1200;
var serverFilterVisibleCount = 0;
var LIVE_VOTE_COUNTER_STARTUP_DELAY_MS = 1000;
var LIVE_VOTE_COUNTER_REFRESH_INTERVAL_MS = 15000;
var LIVE_PLAYING_COUNTER_REFRESH_INTERVAL_MS = 15000;
var GAME_CACHE_MAX_ID = 9007199254740991;
var GAME_CACHE_REFRESH_RETRY_WINDOW_MS = 120000;
var GAME_CACHE_REFRESH_STARTUP_JITTER_MAX_MS = 30000;
var GAME_CACHE_MIN_PLAYING_FOR_UPSERT = 26;
var GAME_CACHE_METADATA_MAX_ATTEMPTS = 4;
var GAME_CACHE_METADATA_RETRY_BASE_MS = 250;
var GAME_CACHE_METADATA_RETRY_MAX_MS = 3000;
var GAME_INFO_REQUEST_CACHE_WINDOW_MS = 2500;
var GAME_PAGE_ROUTE_REGEX = /\/(?:[a-z]{2}-[a-z]{2}\/)?(?:games|discover)\/(\d+)/i;
var roproGameCacheRefreshSharedState = window.__roproGameCacheRefreshState;
if (roproGameCacheRefreshSharedState == null || typeof roproGameCacheRefreshSharedState !== "object") {
	roproGameCacheRefreshSharedState = {};
	window.__roproGameCacheRefreshState = roproGameCacheRefreshSharedState;
}
if (roproGameCacheRefreshSharedState.inflightByPlace == null || typeof roproGameCacheRefreshSharedState.inflightByPlace !== "object") {
	roproGameCacheRefreshSharedState.inflightByPlace = {};
}
if (roproGameCacheRefreshSharedState.lastAttemptAtByPlace == null || typeof roproGameCacheRefreshSharedState.lastAttemptAtByPlace !== "object") {
	roproGameCacheRefreshSharedState.lastAttemptAtByPlace = {};
}
if (roproGameCacheRefreshSharedState.scheduledByPlace == null || typeof roproGameCacheRefreshSharedState.scheduledByPlace !== "object") {
	roproGameCacheRefreshSharedState.scheduledByPlace = {};
}
if (roproGameCacheRefreshSharedState.attemptedByPlace == null || typeof roproGameCacheRefreshSharedState.attemptedByPlace !== "object") {
	roproGameCacheRefreshSharedState.attemptedByPlace = {};
}
var gameCacheRefreshInflightByPlace = roproGameCacheRefreshSharedState.inflightByPlace;
var gameCacheRefreshLastAttemptAtByPlace = roproGameCacheRefreshSharedState.lastAttemptAtByPlace;
var gameCacheRefreshScheduledByPlace = roproGameCacheRefreshSharedState.scheduledByPlace;
var gameCacheRefreshAttemptedByPlace = roproGameCacheRefreshSharedState.attemptedByPlace;
var roproGameInfoRequestSharedState = window.__roproGameInfoRequestState;
if (roproGameInfoRequestSharedState == null || typeof roproGameInfoRequestSharedState !== "object") {
	roproGameInfoRequestSharedState = {};
	window.__roproGameInfoRequestState = roproGameInfoRequestSharedState;
}
if (roproGameInfoRequestSharedState.inflightByUniverse == null || typeof roproGameInfoRequestSharedState.inflightByUniverse !== "object") {
	roproGameInfoRequestSharedState.inflightByUniverse = {};
}
if (roproGameInfoRequestSharedState.cacheByUniverse == null || typeof roproGameInfoRequestSharedState.cacheByUniverse !== "object") {
	roproGameInfoRequestSharedState.cacheByUniverse = {};
}
var gameInfoRequestInflightByUniverse = roproGameInfoRequestSharedState.inflightByUniverse;
var gameInfoRequestCacheByUniverse = roproGameInfoRequestSharedState.cacheByUniverse;
var activeServerFilterState = {
	maxPlayers: null,
	minPlayers: null,
	randomShuffle: false,
	preferredLocation: null,
	oldestServers: false,
	newestServers: false,
	serverFiltersEnabled: false,
	premiumServerFiltersEnabled: false,
	premiumServerCardInfoEnabled: false
};
var cachedVisibility = {};
var gamePageVisualGates = {};
var cachedDisabledFeatures = [];
var robloxExcludeFullServersChecked = false;
var serverFilterPlayerCountBounds = null;
var serverFilterPlayerCountBoundsPromise = null;
var serverFilterPlayerCountBoundsGameId = null;
var currentPreferredDatacenter = null;
var currentTransientFilter = null;
var placeDatacenterCache = {};
var currentRegionEnvelope = {
	regionHit: null,
	fallbackEntity: null,
	currentlyServingEntity: null
};

var serverFilterApplyToken = 0;

var roproFilteredGridActive = false;

var preferredSuppressedForSession = false;

