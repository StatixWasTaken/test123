var mountAttempts = 0;
var maxMountAttempts = 300;
var genreMountAttempts = 0;
var genreMountMaxAttempts = 300;

var myInterval = setInterval(function () {
  if (isRoProGenreStandalonePath()) {
    clearInterval(myInterval);
    initializeRoProGenreFilters();
    return;
  }
  var gamesPageSection = $('.games-page-container').first().find('> .section').first();
  if (gamesPageSection.length == 0) {
    gamesPageSection = $('.games-page-container:first .section:first');
  }
  var hasFiltersAnchor = gamesPageSection.find('.filters-container:first').length > 0;
  var gamesListRowCount = gamesPageSection.find('.games-list-container').length;
  var hasPreferredGamesListAnchor = gamesListRowCount >= 2;
  var hasFallbackModernAnchor =
    gamesPageSection.find('.games-list-header:first').length > 0 ||
    gamesListRowCount > 0 ||
    hasFiltersAnchor;
  var hasLegacyAnchor = $('.container-header.games-filter-changer').length > 0;
  var readyModern =
    hasPreferredGamesListAnchor || (mountAttempts >= maxMountAttempts && hasFallbackModernAnchor);
  var readyLegacy = gamesPageSection.length == 0 && hasLegacyAnchor;
  if (readyModern || readyLegacy) {
    clearInterval(myInterval);
    if (!isRoProGenreExplorerMode() && isChartsPageDefaultView() && $('.ropro-all-experiences-list-container').length == 0) {
      addAllExperiences();
    }
    if (isChartsPagePath()) {
      startChartsFilterWatcher();
    }
    initializeRoProGenreFilters();
  }
  mountAttempts++;
}, 100);

var chartsFilterWatcherStarted = false;
var ROPRO_CHARTS_REMOUNT_MAX_TICKS = 150;
var roproChartsRemountTicksLeft = 0;
var roproChartsMountPath = "";

function remountRoProChartsSurfaces() {
  if (getNormalizedRobloxPath(window.location.pathname) !== roproChartsMountPath || isRoProGenreExplorerMode()) {
    return;
  }
  remountRoProGenreFiltersAfterRouteChange();
  if (isChartsPageDefaultView()) {
    remountRoProAllExperiencesSection();
  }
}

function startChartsFilterWatcher() {
  if (chartsFilterWatcherStarted) {
    return;
  }
  chartsFilterWatcherStarted = true;
  roproChartsMountPath = getNormalizedRobloxPath(window.location.pathname);
  var lastCheckedHref = window.location.href;
  setInterval(function () {
    if (window.location.href !== lastCheckedHref) {
      lastCheckedHref = window.location.href;
      var container = $('.ropro-all-experiences-list-container');
      if (container.length > 0) {
        if (isChartsPageDefaultView()) {
          container.show();
        } else {
          container.hide();
        }
      }
      roproChartsRemountTicksLeft = ROPRO_CHARTS_REMOUNT_MAX_TICKS;
    }
    if (roproChartsRemountTicksLeft > 0) {
      roproChartsRemountTicksLeft--;
      remountRoProChartsSurfaces();
    }
  }, 200);
}

var roproGenreMountInterval = setInterval(function () {
  if (roproGenreFiltersInitialized || genreMountAttempts >= genreMountMaxAttempts || !isRoProGenreSupportedPath()) {
    if (roproGenreFiltersInitialized || genreMountAttempts >= genreMountMaxAttempts) {
      clearInterval(roproGenreMountInterval);
    }
    genreMountAttempts++;
    return;
  }
  initializeRoProGenreFilters();
  genreMountAttempts++;
}, 100);
