
window.__roproShuffleScriptInjected = true;
window.__roproShuffleScriptLoaded = false;
window.__roproShuffleScriptLoadError = "";
if (document?.documentElement != null) {
  document.documentElement.setAttribute("data-ropro-shuffle-injected", "true");
  document.documentElement.setAttribute("data-ropro-shuffle-loaded", "false");
  document.documentElement.setAttribute("data-ropro-shuffle-load-error", "");
}

function addCommas(nStr) {
  return roproApiAdapter.addCommas(nStr);
}

function kFormatter(num) {
  return Math.abs(num) > 999
    ? Math.abs(num) > 999999
      ? Math.sign(num) * (Math.abs(num) / 1000000).toFixed(1) + "m"
      : Math.sign(num) * (Math.abs(num) / 1000).toFixed(1) + "k"
    : Math.sign(num) * Math.abs(num);
}

var url_matches = ["/discover*", "/discover/*", "/charts*", "/charts/*", "/genre-search*", "/genre-search/*"];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
  return roproApiAdapter.buildBrandedLoaderHtml(options);
}

if (!verifyPath(url_matches)) {
  window.__roproShuffleScriptLoadError = "invalid-path:" + window.location.pathname;
  if (document?.documentElement != null) {
    document.documentElement.setAttribute("data-ropro-shuffle-load-error", window.__roproShuffleScriptLoadError);
  }
  throw new Error("RoPro Error: Invalid path!");
}
window.__roproShuffleScriptLoaded = true;
if (document?.documentElement != null) {
  document.documentElement.setAttribute("data-ropro-shuffle-loaded", "true");
  document.documentElement.setAttribute("data-ropro-shuffle-load-error", "");
}

var language_code = $("meta[name='locale-data']").attr("data-language-code");

var allExperiencesLeftScroll = 0;
var popularTodayMode = false;
var allExperiencesLoading = false;
var roproAllExperiencesSectionNode = null;
var roproAllExperiencesAnchorRank = -1;
var ROPRO_ALL_EXPERIENCES_METADATA_BATCH_SIZE = 50;
var ROPRO_ALL_EXPERIENCES_THUMBNAIL_BATCH_SIZE = 100;
var ROPRO_ALL_EXPERIENCES_HORIZONTAL_THUMBNAIL_SIZE = "768x432";
var ROPRO_ROBLOX_THUMBNAIL_BATCH_MAX_REQUESTS = 90;

function fetchExperiences(options) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        greeting: "GetExperiencesList",
        page: options.page,
        order: options.order,
      },
      function (data) {
        resolve(data);
      }
    );
  });
}

async function hydrateAllExperiencesWithRobloxMetadata(experiences) {
  if (!Array.isArray(experiences) || experiences.length == 0) {
    return experiences;
  }
  var universeIds = Array.from(
    new Set(
      experiences
        .map(function (experience) {
          return parsePositiveInteger(experience?.id || experience?.universeId);
        })
        .filter(function (universeId) {
          return universeId != null;
        })
    )
  );
  if (universeIds.length == 0) {
    return experiences;
  }

  var metadataByUniverseId = new Map();
  var metadataBatches = chunkArray(universeIds, ROPRO_ALL_EXPERIENCES_METADATA_BATCH_SIZE);
  for (var i = 0; i < metadataBatches.length; i++) {
    try {
      var metadataResponse = await fetchUniverseGenres(metadataBatches[i]);
      if (Array.isArray(metadataResponse?.data)) {
        metadataResponse.data.forEach(function (gameData) {
          var universeId = parsePositiveInteger(gameData?.id);
          if (universeId == null) {
            return;
          }
          var name = normalizeGenreLabel(gameData?.name, "");
          var playing = parseInt(gameData?.playing, 10);
          if (!Number.isFinite(playing) || playing < 0) {
            playing = null;
          }
          var rootPlaceId = parsePositiveInteger(gameData?.rootPlaceId || gameData?.rootplaceid);
          metadataByUniverseId.set(universeId, {
            name: name,
            active: playing,
            rootPlaceId: rootPlaceId,
          });
        });
      }
    } catch (_) { catchAndLog("ERR-PG-5147", "discover_metadata_batch")(_); }
    if (i < metadataBatches.length - 1) {
      await sleepMs(80);
    }
  }

  var thumbnailTargetsByUniverseId = new Map();
  experiences.forEach(function (experience) {
    if (experience == null || typeof experience != "object") {
      return;
    }
    var universeId = parsePositiveInteger(experience.id || experience.universeId);
    if (universeId == null) {
      return;
    }
    var metadata = metadataByUniverseId.get(universeId);
    var placeId = parsePositiveInteger(
      experience.place_id || experience.placeId || experience.rootPlaceId || metadata?.rootPlaceId
    );
    var existingTarget = thumbnailTargetsByUniverseId.get(universeId);
    if (placeId == null && existingTarget != null && existingTarget.placeId != null) {
      placeId = existingTarget.placeId;
    }
    thumbnailTargetsByUniverseId.set(universeId, {
      universeId: universeId,
      placeId: placeId,
    });
  });

  var thumbnailByUniverseId = new Map();
  var thumbnailBatches = chunkArray(
    Array.from(thumbnailTargetsByUniverseId.values()),
    ROPRO_ALL_EXPERIENCES_THUMBNAIL_BATCH_SIZE
  );
  for (var j = 0; j < thumbnailBatches.length; j++) {
    try {
      var resolvedThumbnailBatch = await fetchAllExperiencesCardThumbnails(thumbnailBatches[j]);
      if (resolvedThumbnailBatch instanceof Map) {
        resolvedThumbnailBatch.forEach(function (imageUrl, universeId) {
          thumbnailByUniverseId.set(universeId, imageUrl);
        });
      }
    } catch (_) { catchAndLog("ERR-PG-5148", "discover_thumbnail_batch")(_); }
    if (j < thumbnailBatches.length - 1) {
      await sleepMs(80);
    }
  }

  experiences.forEach(function (experience) {
    if (experience == null || typeof experience != "object") {
      return;
    }
    var universeId = parsePositiveInteger(experience.id || experience.universeId);
    if (universeId == null) {
      return;
    }
    var metadata = metadataByUniverseId.get(universeId);
    if (typeof metadata?.name == "string" && metadata.name.length > 0) {
      experience.name = metadata.name;
    }
    if (Number.isFinite(metadata?.active) && metadata.active >= 0) {
      experience.active = metadata.active;
    }
    var placeId = parsePositiveInteger(
      experience.place_id || experience.placeId || experience.rootPlaceId || metadata?.rootPlaceId
    );
    if (placeId != null) {
      experience.place_id = placeId;
    }
    var thumbnailUrl = thumbnailByUniverseId.get(universeId);
    if (typeof thumbnailUrl == "string" && thumbnailUrl.length > 0) {
      experience.thumbnail = thumbnailUrl;
    }
  });

  return experiences;
}

function normalizeNumericMetric(value) {
  var parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.round(parsed * 10) / 10;
}

function sanitizeHttpUrl(value) {
  if (typeof value != "string") {
    return "";
  }
  var trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return "";
  }
  return stripTags(trimmed);
}

function fetchSetting(setting) {
  return roproApiAdapter.getSetting(setting);
}

function fetchCachedGenreGames(payload) {
  return new Promise((resolve) => {
    roproApiAdapter.request("ropro_get_cached_genre_games", payload, function (data) {
      resolve(data);
    });
  });
}

function setRoProGenreDebugAttribute(name, value) {
  if (document?.documentElement == null) {
    return;
  }
  if (value == null || value === "") {
    document.documentElement.removeAttribute(name);
    return;
  }
  document.documentElement.setAttribute(name, String(value));
}

function addExperience(experience) {
  var popularMetricLabelStyle = "font-size:12px;color:#FFFFFF;font-weight:500;text-shadow:0 1px 2px rgba(0,0,0,0.85);";
  var popularMetricIconStyle = "width:13px;height:13px;display:inline-block;vertical-align:middle;margin-right:4px;margin-left:3px;margin-top:-1px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.85));";
  var popularMetricSymbolStyle = "filter:drop-shadow(0 1px 2px rgba(0,0,0,0.85));";
  var roproMetricIcon = `<img style="${popularMetricIconStyle}" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" class="info-label ropro-popular-metric-icon" alt="" aria-hidden="true">`;
  var safeName = stripTags(experience.name);
  var safeThumbnail = sanitizeHttpUrl(experience.thumbnail);
  var safeExperienceId = parseInt(experience.id);
  var safePlaceId = parseInt(experience.place_id);
  var safeLikes = parseInt(experience.likes);
  var safeActivePlayers = parseInt(experience.active);
  if (!Number.isFinite(safeExperienceId) || !Number.isFinite(safePlaceId)) {
    return;
  }
  if (!Number.isFinite(safeLikes)) {
    safeLikes = 0;
  }
  if (!Number.isFinite(safeActivePlayers)) {
    safeActivePlayers = 0;
  }
  var activePlayersTitle = stripTags(safeActivePlayers === 1
    ? safeActivePlayers + " active player"
    : safeActivePlayers + " active players");
  var playerMetricHtml = `<span class="info-label icon-playing-counts-gray-white-70" style="${popularMetricSymbolStyle}"></span><span class="info-label playing-counts-label" style="${popularMetricLabelStyle}" title="${activePlayersTitle}">${addCommas(safeActivePlayers)}</span>`;
  var secondaryMetricHtml = popularTodayMode ? `${roproMetricIcon}${playerMetricHtml}` : playerMetricHtml;
  var experience_html = `<li class="list-item large-game-tile game-tile-container ropro-all-experiences-card large-tile-universe-${safeExperienceId}" title="${safeName}" style="width:300px;height:170px;padding-bottom:0;margin-bottom:0;">
      <a href="https://www.roblox.com/games/${safePlaceId}" class="game-card-link large-game-tile-container" style="width:300px;height:170px;display:block;" id="${safeExperienceId}">
        <div class="cursor-pointer" style="height:170px;">
          <div class="large-game-tile-thumb-container placeholder-game-thumbnail" style="position:relative;overflow:hidden;border-radius:10px;width:300px;height:170px;">
            <img class="placeholder-game-thumbnail large-game-tile-thumb" style="width:300px;height:170px;" src="${safeThumbnail}" alt="${safeName}" title="${safeName}" />
            <div class="large-game-tile-overlay" style="border-radius:10px;width:300px;height:170px;">
              <div class="large-game-tile-info-container">
                <h1 class="text-overflow large-game-tile-name" style="padding-bottom:0px;font-size:14px;line-height:1.2;">${safeName}</h1>
                <div class="game-card-info large-game-tile-info" style="padding-top:0px;">
                  <span class="info-label icon-votes-gray-white-70" style="${popularMetricSymbolStyle}"></span>
                  <span class="info-label vote-percentage-label" style="${popularMetricLabelStyle}">${safeLikes}%</span>
                  ${secondaryMetricHtml}
                </div>
              </div>
            </div>
          </div>
        </div>
      </a>
    </li>`;
  getRoProAllExperiencesSection().find('.ropro-all-experiences-game-cards:first').append(experience_html);
}

function getRoProAllExperiencesSection() {
  return roproAllExperiencesSectionNode != null
    ? $(roproAllExperiencesSectionNode)
    : $('.ropro-all-experiences-list-container:first');
}

var all_experiences_options = {
  language_code: language_code,
  order: "active",
  page: 0
}

function setAllExperiencesArrowDisabled(selector, disabled) {
  var arrow = $(selector).first();
  if (arrow.length == 0) {
    return;
  }
  arrow.toggleClass("disabled", disabled);
  arrow.attr("aria-disabled", disabled ? "true" : "false");
  arrow.attr("tabindex", disabled ? "-1" : "0");
}

function getAllExperiencesScrollMetrics() {
  var cardWidth = $('.ropro-all-experiences-list-container:first .ropro-all-experiences-card:first').outerWidth(true);
  var viewportWidth = $('.ropro-all-experiences-list-container:first .horizontal-scroll-window:first').outerWidth();
  if (!cardWidth || cardWidth <= 0 || !viewportWidth || viewportWidth <= 0) {
    return null;
  }
  return {
    cardWidth: cardWidth,
    viewportWidth: viewportWidth,
    visibleCards: Math.max(1, Math.floor(viewportWidth / cardWidth))
  };
}

function updateAllExperiencesScrollState() {
  var metrics = getAllExperiencesScrollMetrics();
  if (metrics == null) {
    setAllExperiencesArrowDisabled(".ropro-all-experiences-scroll-prev:first", true);
    setAllExperiencesArrowDisabled(".ropro-all-experiences-scroll-next:first", true);
    return;
  }
  var currentCardOffset = Math.abs(Math.floor(allExperiencesLeftScroll / metrics.cardWidth));
  var totalCards = $('.ropro-all-experiences-list-container:first .ropro-all-experiences-card').length;
  var prevDisabled = currentCardOffset <= 0;
  var nextDisabled = totalCards <= currentCardOffset + metrics.visibleCards;
  setAllExperiencesArrowDisabled(".ropro-all-experiences-scroll-prev:first", prevDisabled);
  setAllExperiencesArrowDisabled(".ropro-all-experiences-scroll-next:first", nextDisabled);
}

function resetAllExperiencesScrollPosition() {
  allExperiencesLeftScroll = 0;
  $('.ropro-all-experiences-list-container:first .horizontally-scrollable:first').css('left', "0px");
  updateAllExperiencesScrollState();
}

async function loadAllExperiences() {
  if (allExperiencesLoading) {
    return;
  }
  allExperiencesLoading = true;
  getRoProAllExperiencesSection().find('.ropro-experiences-loading-spinner:first').css('display', 'flex');
  var experiences = [];
  await fetchExperiences(all_experiences_options).then(async (data) => {
    if (Array.isArray(data)) {
      experiences = data;
      experiences = await hydrateAllExperiencesWithRobloxMetadata(experiences);
      if (
        popularTodayMode &&
        all_experiences_options.order == "popular_today" &&
        experiences.every((experience) => normalizeNumericMetric(experience.time) == null)
      ) {
        all_experiences_options.order = "active";
        experiences = await fetchExperiences(all_experiences_options);
        experiences = await hydrateAllExperiencesWithRobloxMetadata(Array.isArray(experiences) ? experiences : []);
      }
      experiences.forEach((experience) => {
        addExperience(experience);
      });
      updateAllExperiencesScrollState();
    }
    getRoProAllExperiencesSection().find('.ropro-experiences-loading-spinner:first').css('display', 'none');
    allExperiencesLoading = false;
  });
}

function insertRoProAllExperiencesSection(sectionContent, maximumAnchorRank) {
  var gamesPageSection = $('.games-page-container').first().find('> .section').first();
  if (gamesPageSection.length == 0) {
    gamesPageSection = $('.games-page-container:first .section:first');
  }
  var gamesPageFilters = gamesPageSection.find('> .filters-container').first();
  if (gamesPageFilters.length == 0) {
    gamesPageFilters = gamesPageSection.find('.filters-container:first');
  }
  var gamesPageHeader = gamesPageSection.find('> .games-list-header').first();
  if (gamesPageHeader.length == 0) {
    gamesPageHeader = gamesPageSection.find('.games-list-header:first');
  }
  var gamesPageLists = gamesPageSection.find('> .games-list-container');
  if (gamesPageLists.length == 0) {
    gamesPageLists = gamesPageSection.find('.games-list-container');
  }
  var anchor = null;
  var anchorRank = -1;
  if (gamesPageLists.length >= 3) {
    anchor = gamesPageLists.eq(2);
    anchorRank = 0;
  } else if (gamesPageLists.length >= 2) {
    anchor = gamesPageLists.eq(1);
    anchorRank = 0;
  } else if (gamesPageLists.length > 0) {
    anchor = gamesPageLists.eq(0);
    anchorRank = 1;
  } else if (gamesPageFilters.length > 0) {
    anchor = gamesPageFilters;
    anchorRank = 2;
  } else if (gamesPageHeader.length > 0) {
    anchor = gamesPageHeader;
    anchorRank = 3;
  } else if (gamesPageSection.length > 0) {
    anchor = gamesPageSection;
    anchorRank = 4;
  }
  if (anchor == null || anchorRank > maximumAnchorRank) {
    return -1;
  }
  anchor.after(sectionContent);
  return anchorRank;
}

function remountRoProAllExperiencesSection() {
  var sectionNode = roproAllExperiencesSectionNode;
  if (sectionNode == null || document.documentElement.contains(sectionNode)) {
    return;
  }
  if (insertRoProAllExperiencesSection(sectionNode, roproAllExperiencesAnchorRank) < 0) {
    return;
  }
  $(sectionNode).show();
  updateAllExperiencesScrollState();
}

async function addAllExperiences() {
  var popularTodayEnabled = (await fetchSetting("popularToday")) === true;
  if (!popularTodayEnabled) {
    return;
  }
  RoProBreadcrumb.log('feature', 'injected', { feature: 'popularToday', page: location.pathname });
  var roproShuffle = await fetchSetting("roproShuffle");
  if (roproShuffle) RoProBreadcrumb.log('feature', 'injected', { feature: 'roproShuffle', page: location.pathname });
  var showPopularTodayTitle = popularTodayEnabled;
  var allExperiencesTitle = stripTags(showPopularTodayTitle
    ? "Popular Today Globally with RoPro Users"
    : "All Experiences")
  var showShuffleButton = roproShuffle;
  popularTodayMode = showPopularTodayTitle;
  all_experiences_options.order = popularTodayMode ? "popular_today" : "active";
  all_experiences_options.page = 0;
  allExperiencesLeftScroll = 0;
  var ropro_all_experiences_section_html = `
    <div class="ropro-all-experiences-list-container games-list-container is-windows" style="margin-bottom:12px;margin-left:0px;margin-right:0px;">
      <div class="home-sort-header-container ropro-all-experiences-title" style="margin-bottom:16px;">
        <div id="allExperiences" data-page="0" class="container-header games-filter-changer">
          <h3 style="margin-left:10px;position:relative;margin-top:0px;margin-bottom:0px;">${allExperiencesTitle}</h3>
          <div class="ropro-all-experiences-shuffle" style="${showShuffleButton ? '' : 'display:none;'}user-select:none;cursor:pointer;margin-right:10px;margin-left:0px;margin-top:-7px;background-opacity:50%;float:right;border-radius:5px;font-weight:400;padding:5px;padding-left:10px;padding-right:10px;"><span class="ropro-shuffle-button-label">${stripTags("RoPro Shuffle")}</span><img class="ropro-shuffle-button-icon" src="${chrome.runtime.getURL('/images/reload.png')}" style="width:20px;margin-left:5px;margin-top:-2px;"></div>
        </div>
      </div>
      <div data-testid="game-carousel" class="horizontal-scroller games-list dynamic-layout-sizing-disabled new-scroll-arrows">
        ${buildRoProLoader({ id: "allExperiencesLoading", className: "ropro-experiences-loading-spinner ropro-branded-loader-fill" })}
        <div class="clearfix horizontal-scroll-window">
            <div class="horizontally-scrollable" style="left: 0px;">
              <ul id="allExperiencesList" class="hlist games game-cards game-tile-list games-page-carousel ropro-all-experiences-game-cards"></ul>
            </div>
            <div data-testid="game-carousel-scroll-bar" style="z-index:2;" class="ropro-all-experiences-scroll-prev scroller-new prev disabled" aria-disabled="true" role="button" tabindex="-1">
              <span class="icon-chevron-heavy-left"></span>
            </div>
            <div data-testid="game-carousel-scroll-bar" style="z-index:2;" class="ropro-all-experiences-scroll-next scroller-new next" aria-disabled="false" role="button" tabindex="0">
              <span class="icon-chevron-heavy-right"></span>
            </div>
        </div>
      </div>
    </div>
    `;
    roproAllExperiencesAnchorRank = insertRoProAllExperiencesSection(ropro_all_experiences_section_html, 4);
    roproAllExperiencesSectionNode = $('.ropro-all-experiences-list-container').get(0) || null;
    $('.ropro-all-experiences-scroll-next:first').click(function() {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'allExperiences',
        element: 'all_experiences_scroll_next',
        tag: 'BUTTON',
        page: location.pathname
      });
      allExperiencesNext();
    });
    $('.ropro-all-experiences-scroll-prev:first').click(function() {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'allExperiences',
        element: 'all_experiences_scroll_prev',
        tag: 'BUTTON',
        page: location.pathname
      });
      allExperiencesPrev();
    });
    $('.ropro-all-experiences-scroll-next:first').keydown(function (event) {
      if (event.key == "Enter" || event.key == " ") {
        event.preventDefault();
        allExperiencesNext();
      }
    });
    $('.ropro-all-experiences-scroll-prev:first').keydown(function (event) {
      if (event.key == "Enter" || event.key == " ") {
        event.preventDefault();
        allExperiencesPrev();
      }
    });
    $('.ropro-all-experiences-shuffle').click(function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'roproShuffle',
        element: 'all_experiences_shuffle',
        tag: 'BUTTON',
        text: 'Shuffle',
        page: location.pathname
      });
      $('.ropro-all-experiences-title').css('display', 'block');
      $('.ropro-shuffle-button-label').text('Shuffle Again');
      all_experiences_options.page = 0;
      all_experiences_options.order = "shuffle";
      $('.ropro-all-experiences-list-container:first .ropro-all-experiences-card').remove();
      resetAllExperiencesScrollPosition();
      loadAllExperiences();
    });
  updateAllExperiencesScrollState();
  loadAllExperiences();
}

function allExperiencesNext() {
  var metrics = getAllExperiencesScrollMetrics();
  if (metrics == null) {
    return;
  }
  if (!$('.ropro-all-experiences-scroll-next:first').hasClass('disabled')) {
    allExperiencesLeftScroll -= metrics.visibleCards * metrics.cardWidth;
    $('.ropro-all-experiences-list-container:first .horizontally-scrollable:first').css('left', allExperiencesLeftScroll + 'px');
    if ($('.ropro-all-experiences-list-container:first .ropro-all-experiences-card').length <
        Math.abs(Math.floor(allExperiencesLeftScroll / metrics.cardWidth)) +
          metrics.visibleCards) {
      setAllExperiencesArrowDisabled('.ropro-all-experiences-scroll-next:first', true);
      if (all_experiences_options.order != "shuffle") {
        all_experiences_options.page++;
      }
      loadAllExperiences();
    }
    updateAllExperiencesScrollState();
  }
};

function allExperiencesPrev() {
  var metrics = getAllExperiencesScrollMetrics();
  if (metrics == null) {
    return;
  }
  if (!$('.ropro-all-experiences-scroll-prev:first').hasClass('disabled')) {
    allExperiencesLeftScroll += metrics.visibleCards * metrics.cardWidth;
    allExperiencesLeftScroll = Math.min(0, allExperiencesLeftScroll);
    $('.ropro-all-experiences-list-container:first .horizontally-scrollable:first').css('left', allExperiencesLeftScroll + 'px');
    updateAllExperiencesScrollState();
  }
}

