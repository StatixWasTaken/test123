
import {
  normalizeRoProString, normalizeRoProInteger, normalizeRoProNumericCsv,
  normalizeRoProBoolean, normalizeRoProTimeZone, normalizeRoProNumber,
  normalizeRoProOutfitThumbnail, normalizeRoProTradeBotReqType,
  normalizeRoProFlagTraderReqType, normalizeRoProTradeLogicOp,
  normalizeRoProTradeOfferItemIdsCsv, normalizeRoProTradeOffersItemSide,
  normalizeRoProTradeOffersSort,
} from './normalization.js';
import {
  ROPRO_API_BASE_URL,
  stableRoProJsonStringify, parseRoProApiResponseText,
  sendRoProApiRequest,
} from './contractState.js';
import { loadSettingValidity } from './featureGating.js';

export { buildRoProContractHeaders, sendRoProApiRequest } from './contractState.js';

export var ROPRO_OPERATION_CAPABILITIES = {
  trade_data_access: {
    settingsAny: [
      "tradeValueCalculator",
      "tradeDemandRatingCalculator",
      "tradeItemValue",
      "tradeItemDemand",
      "itemInfoCard",
      "profileValue",
      "itemPageValueDemand",
      "moreTradePanel",
      "tradePageProjectedWarning",
      "tradeOffersPage",
    ],
  },
  trade_previews: {
    settingsAny: ["tradePreviews"],
  },
  trade_bot_actions: {
    settingsAny: [
      "tradePanel",
      "moreTradePanel",
      "hideTradeBots",
      "autoDeclineTradeBots",
      "suspectedBotBadges",
      "tradeNotifier",
      "tradeProtection",
      "autoDecline",
    ],
  },
  trade_panel_automation: {
    settingsAny: ["moreTradePanel"],
  },
  trade_offers_view: {
    settingsAny: ["tradeOffersPage"],
  },
  trade_offers_post: {
    settingsAny: ["tradeOffersPost"],
  },
  trade_offers_wishlist_manage: {
    settingsAny: ["tradeOffersWishlist"],
  },
  playtime_data: {
    settingsAny: ["playtimeTracking", "morePlaytimeSorts", "mostPlayedGames"],
  },
  quick_item_search: {
    settingsAny: ["quickItemSearch"],
  },
  profile_value: {
    settingsAny: [
      "profileValue",
      "reputation",
      "reputationVote",
      "linkedDiscord",
    ],
  },
  profile_theme_write: {
    settingsAny: ["profileThemes", "animatedProfileThemes", "themeColorAdjustments"],
  },
  sandbox_outfits: {
    settingsAny: ["sandboxOutfits"],
  },
  linked_discord: {
    settingsAny: ["linkedDiscord"],
  },
  reputation_write: {
    settingsAny: ["reputation", "reputationVote"],
  },
  server_info: {
    settingsAny: ["serverFilters", "serverInviteLinks"],
  },
};

export async function resolveRoProCapability(capabilityName) {
  if (capabilityName == null || capabilityName === "") {
    return true;
  }
  if (!ROPRO_OPERATION_CAPABILITIES.hasOwnProperty(capabilityName)) {
    return false;
  }
  var capabilityConfig = ROPRO_OPERATION_CAPABILITIES[capabilityName];
  if (
    !capabilityConfig ||
    !Array.isArray(capabilityConfig.settingsAny) ||
    capabilityConfig.settingsAny.length === 0
  ) {
    return false;
  }
  for (var i = 0; i < capabilityConfig.settingsAny.length; i++) {
    if (await loadSettingValidity(capabilityConfig.settingsAny[i])) {
      return true;
    }
  }
  return false;
}

export var ROPRO_API_OPERATIONS = {
  ropro_get_discord_id: {
    path: "getDiscordID.php",
    method: "POST",
    feature: "discord",
    buildRequest: function (payload) {
      var link = normalizeRoProString(payload.link, 2048);
      if (link == null) {
        return null;
      }
      return { query: { link: link } };
    },
  },
  ropro_get_disabled_features: {
    path: "disabledFeatures.php",
    requiresVerification: false,
    method: "POST",
    feature: "background_only",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_get_experiences_list: {
    path: "getExperiencesList.php",
    requiresVerification: true,
    feature: "gameDiscovery",
    buildRequest: function (payload) {
      var page = normalizeRoProInteger(payload.page, { min: 0 });
      if (page == null) page = 0;
      var order = normalizeRoProString(payload.order, 32);
      if (order == null || ["active", "popular_today", "shuffle"].indexOf(order) === -1) {
        order = "active";
      }
      var query = { page: page, order: order };
      if (order === "shuffle" && payload.seed != null) {
        var seed = normalizeRoProInteger(payload.seed);
        if (seed != null) {
          query.seed = seed;
        }
      }
      return { query: query };
    },
  },
  ropro_get_server_cursor: {
    path: "getServerCursor.php",
    method: "GET",
    feature: "serverFilters",
    buildRequest: function (payload) {
      var startIndex = normalizeRoProInteger(payload.startIndex, { min: 0 });
      var placeId = normalizeRoProInteger(payload.placeId, { min: 1 });
      if (startIndex == null || placeId == null) {
        return null;
      }
      return { query: { startIndex: startIndex, placeId: placeId } };
    },
  },
  ropro_get_global_server_locations: {
    path: "getGlobalServerLocations.php",
    method: "GET",
    feature: "background_only",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_get_server_locations_for_place: {
    path: "getServerLocations.php",
    method: "GET",
    feature: "background_only",
    buildRequest: function (payload) {
      var placeId = normalizeRoProInteger(payload.placeId, { min: 1 });
      if (placeId == null) {
        return null;
      }
      return { query: { placeid: placeId } };
    },
  },
  ropro_trade_preview_backend: {
    path: "tradePreviewBackend.php",
    method: "POST",
    capability: "trade_previews",
    feature: "tradePreview",
    buildRequest: function (payload) {
      if (payload == null || typeof payload !== "object") {
        return null;
      }
      return {
        query: payload.form === true ? { form: "true" } : { form: "" },
        bodyType: "wrap_json",
        body: payload.trades,
      };
    },
  },
  ropro_trade_protection_backend: {
    path: "tradeProtectionBackend.php",
    method: "POST",
    capability: "trade_bot_actions",
    feature: "tradeProtection",
    buildRequest: function (payload) {
      if (
        payload == null ||
        typeof payload !== "object" ||
        !Array.isArray(payload.trades)
      ) {
        return null;
      }
      return {
        query: { form: "" },
        bodyType: "wrap_json",
        body: { data: payload.trades },
      };
    },
  },
  ropro_item_info_backend: {
    path: "itemInfoBackend.php",
    method: "POST",
    capability: "trade_data_access",
    feature: "itemValues",
    buildRequest: function (payload) {
      if (
        payload == null ||
        typeof payload !== "object" ||
        !Array.isArray(payload.items)
      ) {
        return null;
      }
      return {
        bodyType: "json",
        body: payload.items,
      };
    },
  },
  ropro_get_play_time: {
    path: "getPlayTime.php",
    method: "POST",
    capability: "playtime_data",
    feature: "playtime",
    buildRequest: function (payload) {
      var universeId = normalizeRoProInteger(payload.universeId, { min: 1 });
      var time = normalizeRoProInteger(payload.time, { min: 0 });
      var offset = normalizeRoProInteger(payload.offset, { min: -100000, max: 100000 });
      if (universeId == null || time == null || offset == null) {
        return null;
      }
      return { query: { universeid: universeId, time: time, offset: offset } };
    },
  },
  ropro_post_time_played: {
    path: "postTimePlayed.php",
    method: "POST",
    capability: "playtime_data",
    feature: "playtime",
    buildRequest: function (payload) {
      var gameId = normalizeRoProInteger(payload.gameId, { min: 1 });
      var universeId = normalizeRoProInteger(payload.universeId, { min: 1 });
      var minutes = normalizeRoProInteger(payload.minutes, { min: 1, max: 6000 });
      if (gameId == null || universeId == null || minutes == null) return null;
      var request = { query: { gameid: gameId, universeid: universeId, minutes: minutes } };
      var idem = payload.idem == null ? "" : String(payload.idem).replace(/[^a-fA-F0-9-]/g, "").slice(0, 36);
      if (idem.length > 0) request.query.idem = idem;
      return request;
    },
  },
  ropro_post_game_join_telemetry: {
    path: "postGameJoinTelemetry.php",
    method: "POST",
    feature: "background_only",
    buildRequest: function (payload) {
      if (payload == null || typeof payload !== "object") {
        return null;
      }
      var sample = payload.sample;
      if (sample == null || typeof sample !== "object") {
        return null;
      }
      if (sample.place_id == null || sample.outcome == null) {
        return null;
      }
      if (sample.outcome === "resolved" || sample.outcome === "probe_dead") {
        if (sample.game_id == null) {
          return null;
        }
      }
      var body = { samples: [sample] };
      if (stableRoProJsonStringify(body).length > 1048576) {
        return null;
      }
      return {
        bodyType: "json",
        body: body,
      };
    },
  },
  ropro_get_server_connection_score: {
    path: "getServerConnectionScore.php",
    method: "POST",
    capability: "server_info",
    feature: "serverFilters",
    buildRequest: function (payload) {
      if (payload == null || typeof payload !== "object") {
        return null;
      }
      return {
        query: { form: "" },
        bodyType: "wrap_json",
        body: payload.data,
      };
    },
  },
  ropro_get_server_age: {
    path: "getServerAge.php",
    method: "POST",
    capability: "server_info",
    feature: "serverFilters",
    buildRequest: function (payload) {
      var placeId = normalizeRoProInteger(payload.placeId, { min: 1 });
      if (
        placeId == null ||
        !Array.isArray(payload.servers)
      ) {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          placeID: placeId,
          servers: JSON.stringify(payload.servers),
        },
      };
    },
  },
  ropro_get_invite: {
    path: "getInvite.php",
    method: "POST",
    feature: "serverInvites",
    buildRequest: function (payload) {
      var key = normalizeRoProString(payload.key, 512);
      if (key == null) {
        return null;
      }
      return { query: { key: key } };
    },
  },
  ropro_create_invite: {
    path: "createInvite.php",
    method: "POST",
    feature: "serverInvites",
    buildRequest: function (payload) {
      var universeId = normalizeRoProInteger(payload.universeId, { min: 1 });
      var serverId = normalizeRoProString(payload.serverId, 100);
      if (
        universeId == null ||
        serverId == null ||
        !/^[A-Za-z0-9-]{6,100}$/.test(serverId)
      ) {
        return null;
      }
      return { query: { universeid: universeId, serverid: serverId } };
    },
  },
  ropro_get_game_cache_refresh_status: {
    path: "getGameCacheRefreshStatus.php",
    method: "GET",
    feature: "background_only",
    buildRequest: function (payload) {
      var placeId = normalizeRoProInteger(payload.placeId, {
        min: 1,
        max: 9007199254740991,
      });
      if (placeId == null) {
        return null;
      }
      return { query: { placeId: placeId } };
    },
  },
  ropro_upsert_game_cache_from_client: {
    path: "upsertGameCacheFromClient.php",
    method: "POST",
    feature: "background_only",
    buildRequest: function (payload) {
      var placeId = normalizeRoProInteger(payload.placeId, {
        min: 1,
        max: 9007199254740991,
      });
      if (
        placeId == null ||
        payload.game == null ||
        typeof payload.game !== "object" ||
        Array.isArray(payload.game)
      ) {
        return null;
      }
      var requestBody = {
        placeId: placeId,
        game: payload.game,
      };
      if (stableRoProJsonStringify(requestBody).length > 32000) {
        return null;
      }
      return {
        bodyType: "json",
        body: requestBody,
      };
    },
  },
  ropro_get_cached_genre_games: {
    path: "getCachedGenreGames.php",
    method: "GET",
    feature: "gameDiscovery",
    buildRequest: function (payload) {
      var genre = normalizeRoProString(payload.genre, 80);
      if (genre == null) {
        return null;
      }
      var subgenre = normalizeRoProString(payload.subgenre, 80, {
        allowEmpty: true,
      });
      var limit = normalizeRoProInteger(payload.limit, { min: 1, max: 2000 });
      var minPlaying = normalizeRoProInteger(payload.minPlaying, {
        min: 0,
        max: 1000000,
      });
      var universeIds = normalizeRoProNumericCsv(payload.universeIds, 300);
      var offset = normalizeRoProInteger(payload.offset, { min: 0, max: 10000 });
      var sort = normalizeRoProString(payload.sort, 30, { allowEmpty: true });
      var query = {
        genre: genre,
      };
      if (typeof subgenre === "string" && subgenre.length > 0) {
        query.subgenre = subgenre;
      }
      if (limit != null) {
        query.limit = limit;
      }
      if (minPlaying != null) {
        query.minPlaying = minPlaying;
      }
      if (universeIds != null) {
        query.universeIds = universeIds;
      }
      if (offset != null) {
        query.offset = offset;
      }
      if (typeof sort === "string" && sort.length > 0) {
        query.sort = sort;
      }
      return { query: query };
    },
  },
  ropro_get_most_played_universe: {
    path: "getMostPlayedUniverse.php",
    method: "POST",
    capability: "playtime_data",
    feature: "mostPlayed",
    buildRequest: function (payload) {
      var time = normalizeRoProInteger(payload.time, { min: 0 });
      if (time == null) {
        return null;
      }
      return { query: { time: time } };
    },
  },
  ropro_get_default_themes: {
    path: "getDefaultThemes.php",
    method: "POST",
    feature: "profileTheme",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_get_themes_v2: {
    path: "getThemesV2.json",
    method: "POST",
    feature: "profileTheme",
    buildRequest: function () {
      return { query: { "1": "" } };
    },
  },
  ropro_get_video_themes_v2: {
    path: "getVideoThemesV2.json",
    method: "POST",
    feature: "profileTheme",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_get_profile_theme: {
    path: "getProfileTheme.php",
    method: "POST",
    feature: "profileTheme",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      return { query: { userid: userId } };
    },
  },
  ropro_get_user_last_online: {
    path: "getUserLastOnline.php",
    method: "GET",
    feature: "lastOnline",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      return { query: { userid: userId } };
    },
  },
  ropro_get_users_last_online: {
    path: "getUsersLastOnline.php",
    method: "GET",
    feature: "lastOnline",
    buildRequest: function (payload) {
      var userIds = normalizeRoProNumericCsv(payload.userIds, 100);
      if (userIds == null) {
        return null;
      }
      return { query: { userIds: userIds } };
    },
  },
  ropro_update_last_online_presence: {
    path: "updateLastOnline.php",
    method: "POST",
    feature: "background_only",
    buildRequest: function (payload) {
      var normalizedVisible = normalizeRoProBoolean(payload.isVisible);
      var normalizedTimeZone = normalizeRoProTimeZone(payload.timezone);
      if (normalizedVisible == null || normalizedTimeZone == null) {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          visible: normalizedVisible ? "1" : "0",
          timezone: normalizedTimeZone,
        },
      };
    },
  },
  ropro_get_decal_image: {
    path: "getDecalImage.php",
    method: "POST",
    feature: "profileTheme",
    buildRequest: function (payload) {
      var decalId = normalizeRoProInteger(payload.decalId, { min: 1 });
      if (decalId == null) {
        return null;
      }
      return { query: { id: decalId } };
    },
  },
  ropro_save_profile_theme: {
    path: "saveProfileTheme.php",
    method: "POST",
    capability: "profile_theme_write",
    feature: "profileTheme",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var themeName = normalizeRoProString(payload.themeName, 256);
      var version = normalizeRoProInteger(payload.version, { min: 1, max: 2 });
      if (userId == null || themeName == null || version == null) {
        return null;
      }
      var query = {
        userid: userId,
        themename: themeName,
        version: version,
      };
      var h = normalizeRoProInteger(payload.h, { min: -360, max: 360 });
      var s = normalizeRoProNumber(payload.s, { min: -100, max: 100 });
      var l = normalizeRoProNumber(payload.l, { min: -100, max: 100 });
      if (h != null && s != null && l != null) {
        query.h = h;
        query.s = s;
        query.l = l;
      }
      return { query: query };
    },
  },
  ropro_activate_key: {
    path: "activateKey.php",
    method: "POST",
    feature: "subscription",
    buildRequest: function (payload) {
      var key = normalizeRoProString(payload.key, 256);
      if (key == null) {
        return null;
      }
      return { query: { key: key } };
    },
  },
  ropro_trade_backend: {
    path: "tradeBackend.php",
    method: "POST",
    capability: "trade_data_access",
    feature: "tradeAds",
    buildRequest: function (payload) {
      var ids = normalizeRoProNumericCsv(payload.ids, 120);
      if (ids == null) {
        return null;
      }
      return { query: { ids: ids } };
    },
  },
  ropro_get_wishlist_all: {
    path: "getWishlistAll.php",
    method: "POST",
    capability: "trade_offers_view",
    feature: "wishlist",
    buildRequest: function (payload) {
      var page = normalizeRoProInteger(payload.page, { min: 0, max: 100 });
      if (page == null) {
        page = 0;
      }
      var itemIds = normalizeRoProTradeOfferItemIdsCsv(
        payload.item_ids ?? payload.itemIds,
        80
      );
      var itemSide = normalizeRoProTradeOffersItemSide(
        payload.item_side ?? payload.itemSide
      );
      var sort = normalizeRoProTradeOffersSort(payload.sort);
      var wishlistOnly = normalizeRoProBoolean(
        payload.wishlist_only ?? payload.wishlistOnly
      );
      var myPostsOnly = normalizeRoProBoolean(
        payload.my_posts_only ?? payload.myPostsOnly
      );
      var query = { page: page };
      if (itemIds != null) {
        query.item_ids = itemIds;
      }
      if (itemSide != null) {
        query.item_side = itemSide;
      }
      query.sort = sort == null ? "newest" : sort;
      if (wishlistOnly != null) {
        query.wishlist_only = wishlistOnly ? 1 : 0;
      }
      if (myPostsOnly != null) {
        query.my_posts_only = myPostsOnly ? 1 : 0;
      }
      return { query: query };
    },
  },
  ropro_post_wishlist: {
    path: "postWishlist.php",
    method: "POST",
    capability: "trade_offers_post",
    feature: "wishlist",
    buildRequest: function (payload) {
      var rawUserId = payload.userId ?? payload.userid;
      var userId = null;
      if (rawUserId != null && String(rawUserId).trim().length > 0) {
        userId = normalizeRoProInteger(rawUserId, {
          min: 1,
        });
        if (userId == null) {
          return null;
        }
      }
      var wantItem = normalizeRoProInteger(payload.want_item, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var wantItem2 = normalizeRoProInteger(payload.want_item2, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var wantItem3 = normalizeRoProInteger(payload.want_item3, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var wantItem4 = normalizeRoProInteger(payload.want_item4, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var wantValue = normalizeRoProInteger(payload.want_value, {
        min: -10000000,
        max: 10000000,
      });
      var item1 = normalizeRoProInteger(payload.item1, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var item2 = normalizeRoProInteger(payload.item2, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var item3 = normalizeRoProInteger(payload.item3, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var item4 = normalizeRoProInteger(payload.item4, {
        min: -9,
        max: Number.MAX_SAFE_INTEGER,
      });
      var note = normalizeRoProString(payload.note, 40, { allowEmpty: true });
      if (
        wantItem == null ||
        wantItem2 == null ||
        wantItem3 == null ||
        wantItem4 == null ||
        wantValue == null ||
        item1 == null ||
        item2 == null ||
        item3 == null ||
        item4 == null ||
        note == null
      ) {
        return null;
      }
      var requestBody = {
        want_item: wantItem,
        want_item2: wantItem2,
        want_item3: wantItem3,
        want_item4: wantItem4,
        want_value: wantValue,
        item1: item1,
        item2: item2,
        item3: item3,
        item4: item4,
        note: note,
      };
      if (userId != null) {
        requestBody.userid = userId;
      }
      return {
        bodyType: "form",
        body: requestBody,
      };
    },
  },
  ropro_delete_wish: {
    path: "deleteWish.php",
    method: "POST",
    capability: "trade_offers_post",
    feature: "wishlist",
    buildRequest: function (payload) {
      var wishId = normalizeRoProInteger(payload.wishid, { min: 1 });
      if (wishId == null) {
        return null;
      }
      return { query: { wishid: wishId } };
    },
  },
  ropro_get_wishlist_assets: {
    path: "getWishlistAssets.php",
    method: "POST",
    capability: "trade_offers_wishlist_manage",
    feature: "wishlist",
    buildRequest: function (payload) {
      var limit = normalizeRoProInteger(payload.limit, { min: 1, max: 300 });
      var query = {};
      if (limit != null) {
        query.limit = limit;
      }
      return { query: query };
    },
  },
  ropro_set_wishlist_asset: {
    path: "setWishlistAsset.php",
    method: "POST",
    capability: "trade_offers_wishlist_manage",
    feature: "wishlist",
    buildRequest: function (payload) {
      var assetId = normalizeRoProInteger(payload.assetId, { min: 1 });
      var value = normalizeRoProBoolean(payload.value);
      var type = normalizeRoProString(payload.type, 45);
      if (typeof type === "string") {
        type = type.toLowerCase();
      }
      if (assetId == null || value == null || type == null) {
        return null;
      }
      if (type !== "asset" && type !== "gamepass") {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          assetId: assetId,
          value: value ? "true" : "false",
          type: type,
        },
      };
    },
  },
  ropro_trade_item_search: {
    path: "itemSearch.php",
    method: "POST",
    capability: "trade_data_access",
    feature: "tradeItemSearch",
    buildRequest: function (payload) {
      var q = normalizeRoProString(payload.q, 120);
      if (q == null) {
        return null;
      }
      return { query: { q: q } };
    },
  },
  ropro_fetch_flag: {
    path: "fetchFlag.php",
    method: "POST",
    capability: "trade_bot_actions",
    feature: "tradeProtection",
    buildRequest: function (payload) {
      var id = normalizeRoProInteger(payload.userId, { min: 1 });
      if (id == null) {
        return null;
      }
      return { query: { id: id } };
    },
  },
  ropro_fetch_flags: {
    path: "fetchFlags.php",
    method: "POST",
    capability: "trade_bot_actions",
    feature: "tradeProtection",
    buildRequest: function (payload) {
      var ids = normalizeRoProNumericCsv(payload.userIds, 250);
      if (ids == null) {
        return null;
      }
      return { query: { ids: ids } };
    },
  },
  ropro_batch_flags: {
    path: "batchFlags.php",
    method: "POST",
    capability: "trade_bot_actions",
    feature: "tradeProtection",
    buildRequest: function (payload) {
      var reqType = normalizeRoProTradeBotReqType(payload.reqType);
      var ids = normalizeRoProNumericCsv(payload.userIds, 250);
      if (reqType == null || ids == null) {
        return null;
      }
      return {
        query: { form: "" },
        bodyType: "wrap_json",
        body: { reqType: reqType, ids: ids },
      };
    },
  },
  ropro_additional_item_info: {
    path: "additionalItemInfo.php",
    method: "POST",
    capability: "trade_data_access",
    feature: "itemValues",
    buildRequest: function (payload) {
      var id = normalizeRoProInteger(payload.itemId, { min: 1 });
      if (id == null) {
        return null;
      }
      return { query: { id: id } };
    },
  },
  ropro_trade_sales_context: {
    path: "tradeLogicBackend.php",
    method: "POST",
    capability: "trade_data_access",
    feature: "tradeValues",
    buildRequest: function (payload) {
      if (
        payload == null ||
        typeof payload !== "object" ||
        payload.salesData == null ||
        typeof payload.salesData !== "object" ||
        Array.isArray(payload.salesData)
      ) {
        return null;
      }
      return {
        bodyType: "json",
        body: {
          op: "sales_context",
          salesData: payload.salesData,
        },
      };
    },
  },
  ropro_trade_logic_backend: {
    path: "tradeLogicBackend.php",
    method: "POST",
    capability: "trade_panel_automation",
    feature: "tradeCalculator",
    buildRequest: function (payload) {
      if (payload == null || typeof payload !== "object") {
        return null;
      }
      var op = normalizeRoProTradeLogicOp(payload.op);
      if (op == null) {
        return null;
      }
      if (!Array.isArray(payload.trades) || payload.trades.length === 0) {
        return null;
      }
      var safeBody = {
        op: op,
        trades: payload.trades.slice(0, 600),
      };
      if (op === "filter_by_item") {
        var itemId = normalizeRoProInteger(payload.itemId, { min: 1 });
        if (itemId == null) {
          return null;
        }
        safeBody.itemId = itemId;
      } else {
        var myUserId = normalizeRoProInteger(payload.myUserId, { min: 1 });
        if (myUserId == null) {
          return null;
        }
        safeBody.myUserId = myUserId;
      }
      if (op === "loss_threshold") {
        var threshold = normalizeRoProInteger(payload.threshold, { min: 0, max: 100 });
        safeBody.threshold = threshold == null ? 0 : threshold;
      }
      if (op === "invalid_inbounds") {
        if (payload.inventories == null || typeof payload.inventories !== "object") {
          return null;
        }
        safeBody.inventories = payload.inventories;
      }
      return {
        bodyType: "json",
        body: safeBody,
      };
    },
  },
  ropro_flag_trader: {
    path: "flagTrader.php",
    method: "POST",
    capability: "trade_bot_actions",
    feature: "tradeProtection",
    buildRequest: function (payload) {
      var id = normalizeRoProInteger(payload.userId, { min: 1 });
      var reqType = normalizeRoProFlagTraderReqType(payload.reqType);
      if (id == null || reqType == null) {
        return null;
      }
      return { query: { id: id, reqType: reqType } };
    },
  },
  ropro_get_avatar_editor_backgrounds: {
    path: "getAvatarEditorBackgrounds.php",
    method: "POST",
    feature: "avatarEditor",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_get_asset_thumbnail_url: {
    path: "getAssetThumbnailUrl.php",
    method: "GET",
    requiresVerification: false,
    feature: "background_only",
    buildRequest: function (payload) {
      var id = normalizeRoProInteger(payload.assetId, { min: 1 });
      if (id == null) {
        return null;
      }
      return {
        query: { id: id },
        cacheHeaders: true,
      };
    },
  },
  ropro_get_item_search: {
    path: "getItemSearch.php",
    method: "POST",
    capability: "quick_item_search",
    feature: "itemSearch",
    buildRequest: function (payload) {
      var q = normalizeRoProString(payload.q, 120);
      if (q == null) {
        return null;
      }
      return { query: { q: q } };
    },
  },
  ropro_get_merch: {
    path: "getMerch.php",
    method: "POST",
    feature: "merch",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_create_outfit: {
    path: "createOutfit.php",
    method: "POST",
    capability: "sandbox_outfits",
    feature: "outfits",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var outfitAssets = normalizeRoProNumericCsv(payload.outfitAssets, 80);
      var outfitName = normalizeRoProString(payload.outfitName, 120);
      var outfitThumbnail = normalizeRoProOutfitThumbnail(payload.outfitThumbnail);
      if (
        userId == null ||
        outfitAssets == null ||
        outfitName == null ||
        outfitThumbnail == null
      ) {
        return null;
      }
      return {
        query: {
          userid: userId,
          outfitAssets: outfitAssets,
          outfitName: outfitName,
          outfitThumbnail: outfitThumbnail,
        },
      };
    },
  },
  ropro_update_outfit_thumbnail: {
    path: "updateOutfitThumbnail.php",
    method: "POST",
    capability: "sandbox_outfits",
    feature: "outfits",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var outfitAssets = normalizeRoProNumericCsv(payload.outfitAssets, 80);
      var outfitThumbnail = normalizeRoProOutfitThumbnail(payload.outfitThumbnail);
      if (userId == null || outfitAssets == null || outfitThumbnail == null) {
        return null;
      }
      return {
        query: {
          userid: userId,
          outfitAssets: outfitAssets,
          outfitThumbnail: outfitThumbnail,
        },
      };
    },
  },
  ropro_delete_outfit: {
    path: "deleteOutfit.php",
    method: "POST",
    capability: "sandbox_outfits",
    feature: "outfits",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var outfitAssets = normalizeRoProNumericCsv(payload.outfitAssets, 80);
      if (userId == null || outfitAssets == null) {
        return null;
      }
      return {
        query: {
          userid: userId,
          outfitAssets: outfitAssets,
        },
      };
    },
  },
  ropro_load_outfits: {
    path: "loadOutfits.php",
    method: "POST",
    capability: "sandbox_outfits",
    feature: "outfits",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      return {
        query: {
          userid: userId,
        },
      };
    },
  },
  ropro_free_trial_time: {
    path: "freeTrialTime.php",
    method: "POST",
    requiresVerification: false,
    feature: "subscription",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_free_grant_window: {
    path: "getFreeGrantWindow.php",
    method: "GET",
    requiresVerification: true,
    feature: "alertBanner",
    buildRequest: function () {
      return { query: null };
    },
  },
  ropro_handle_alert: {
    path: "handleRoProAlert.php",
    requiresVerification: false,
    method: "GET",
    feature: "alertBanner",
    buildRequest: function (payload) {
      var timestamp = normalizeRoProInteger(payload.timestamp, { min: 1 });
      if (timestamp == null) {
        return null;
      }
      return { query: { timestamp: timestamp } };
    },
  },
  ropro_validate_user: {
    path: "validateUser.php",
    requiresVerification: false,
    method: "POST",
    feature: "auth",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var username = normalizeRoProString(payload.username, 64);
      var ageBracket = normalizeRoProInteger(payload.ageBracket, {
        min: 0,
        max: 100,
      });
      var isUnder13 = null;
      if (payload.isUnder13 === true || payload.isUnder13 === false) {
        isUnder13 = payload.isUnder13;
      }
      var ageVerified = null;
      if (payload.ageVerified === true || payload.ageVerified === false) {
        ageVerified = payload.ageVerified;
      }
      var verifiedAge = normalizeRoProInteger(payload.verifiedAge, {
        min: 0,
        max: 150,
      });
      var ageChecked = null;
      if (payload.ageChecked === true || payload.ageChecked === false) {
        ageChecked = payload.ageChecked;
      }
      var ageGroup13Plus = null;
      if (payload.ageGroup13Plus === true || payload.ageGroup13Plus === false) {
        ageGroup13Plus = payload.ageGroup13Plus;
      }
      if (userId == null || username == null) {
        return null;
      }
      var body = {
        user_id: userId,
        username: username,
      };
      if (ageBracket != null) {
        body.age_bracket = ageBracket;
      }
      if (isUnder13 != null) {
        body.is_under13 = isUnder13 ? 1 : 0;
      }
      if (ageVerified != null) {
        body.age_verified = ageVerified ? 1 : 0;
      }
      if (verifiedAge != null) {
        body.verified_age = verifiedAge;
      }
      if (ageChecked != null) {
        body.age_checked = ageChecked ? 1 : 0;
      }
      if (ageChecked === true && ageGroup13Plus != null) {
        body.age_group_13plus = ageGroup13Plus ? 1 : 0;
      }
      return {
        bodyType: "form",
        body: body,
      };
    },
  },
  ropro_ingame_verification: {
    path: "ingameVerification.php",
    requiresVerification: false,
    method: "POST",
    feature: "inGameVerification",
    buildRequest: function (payload) {
      var emojiVerificationCode = normalizeRoProString(
        payload.emojiVerificationCode,
        64
      );
      if (emojiVerificationCode == null) {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          emoji_verification_code: emojiVerificationCode,
        },
      };
    },
  },
  ropro_get_subscription_with_key: {
    path: "getSubscription.php",
    requiresVerification: false,
    method: "POST",
    feature: "auth",
    buildRequest: function (payload) {
      var key = "";
      if (payload.key != null) {
        key = normalizeRoProString(payload.key, 256);
        if (key == null) {
          key = "";
        }
      }
      return { query: { key: key, options_page: "" } };
    },
  },
  ropro_save_discord: {
    path: "saveDiscord.php",
    method: "POST",
    capability: "linked_discord",
    feature: "discord",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var discord = normalizeRoProString(payload.discord, 64, {
        allowEmpty: true,
      });
      if (userId == null || discord == null) {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          userid: userId,
          discord: discord,
        },
      };
    },
  },
  ropro_submit_bug_report: {
    path: "submitBugReport.php",
    requiresVerification: false,
    method: "POST",
    feature: "bugReporting",
    requestHeaders: { 'X-RoPro-Response': 'json' },
    buildRequest: function (payload) {
      var relatedFeature = normalizeRoProString(payload.relatedFeature, 32);
      var description = normalizeRoProString(payload.description, 600);
      var stepsToReproduce = normalizeRoProString(payload.stepsToReproduce, 900);
      if (
        relatedFeature == null ||
        description == null ||
        stepsToReproduce == null
      ) {
        return null;
      }
      var body = {
        related_feature: relatedFeature,
        description: description,
        steps_to_reproduce: stepsToReproduce,
      };
      var extVersion = normalizeRoProString(payload.extVersion, 16);
      if (extVersion != null) body.ext_version = extVersion;
      var browser = normalizeRoProString(payload.browser, 80);
      if (browser != null) body.browser = browser;
      var osPlatform = normalizeRoProString(payload.osPlatform, 40);
      if (osPlatform != null) body.os_platform = osPlatform;
      var installId = normalizeRoProString(payload.installId, 36);
      if (installId != null) body.install_id = installId;
      var subscriptionTier = normalizeRoProString(payload.subscriptionTier, 20);
      if (subscriptionTier != null) body.subscription_tier = subscriptionTier;
      var settingsSummary = normalizeRoProString(payload.settingsSummary, 100);
      if (settingsSummary != null) body.settings_summary = settingsSummary;
      var enrichedReport = payload.enrichedReport;
      if (typeof enrichedReport === "string" && enrichedReport.length > 0 && enrichedReport.length <= 1258291) {
        body.enriched_report = enrichedReport;
      }
      return {
        bodyType: "form",
        body: body,
      };
    },
  },
  ropro_submit_feature_request: {
    path: "submitFeatureRequest.php",
    requiresVerification: false,
    method: "POST",
    feature: "bugReporting",
    requestHeaders: { 'X-RoPro-Response': 'json' },
    buildRequest: function (payload) {
      var requestedFeature = normalizeRoProString(payload.requestedFeature, 600);
      var reason = normalizeRoProString(payload.reason, 900);
      if (requestedFeature == null || reason == null) {
        return null;
      }
      return {
        bodyType: "form",
        body: {
          requested_feature: requestedFeature,
          reason: reason,
        },
      };
    },
  },
  ropro_get_profile_value_cache: {
    path: "profileValueCache.php",
    method: "POST",
    capability: "profile_value",
    feature: "profileValue",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      return { query: { userid: userId } };
    },
  },
  ropro_submit_profile_value: {
    path: "profileValueSubmit.php",
    method: "POST",
    capability: "profile_value",
    feature: "profileValue",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      var rap = normalizeRoProInteger(payload.rap, { min: 0 });
      var rawValue = payload.value;
      var bodyValue;
      if (typeof rawValue === "string" && rawValue === "private") {
        bodyValue = "private";
      } else {
        var v = normalizeRoProInteger(rawValue, { min: 0 });
        if (v == null) {
          return null;
        }
        bodyValue = v;
      }
      return {
        query: { userid: userId },
        bodyType: "json",
        body: { rap: rap == null ? 0 : rap, value: bodyValue },
      };
    },
  },
  ropro_get_user_info_test: {
    path: "getUserInfo.php",
    method: "POST",
    capability: "profile_value",
    feature: "profileValue",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      var myId = normalizeRoProInteger(payload.myId, { min: 1 });
      if (userId == null || myId == null) {
        return null;
      }
      return { query: { userid: userId, myid: myId } };
    },
  },
  ropro_get_egg_collection: {
    path: "getEggCollection.php",
    method: "POST",
    feature: "eggCollection",
    buildRequest: function (payload) {
      var userId = normalizeRoProInteger(payload.userId, { min: 1 });
      if (userId == null) {
        return null;
      }
      return { query: { userid: userId } };
    },
  },
  ropro_post_reputation: {
    path: "postReputation.php",
    method: "POST",
    capability: "reputation_write",
    feature: "reputation",
    buildRequest: function (payload) {
      if (payload == null || typeof payload !== "object") {
        return null;
      }
      return {
        bodyType: "form",
        body: payload.reputation,
      };
    },
  },
};

export async function requestRoProApiOperationResponse(operationName, payload) {
  if (
    ROPRO_API_OPERATIONS == null ||
    typeof ROPRO_API_OPERATIONS !== "object" ||
    !Object.prototype.hasOwnProperty.call(ROPRO_API_OPERATIONS, operationName)
  ) {
    return { _nullResponse: true, reason: "unknown operation: " + operationName };
  }
  var operation = ROPRO_API_OPERATIONS[operationName];
  var capabilityAllowed = await resolveRoProCapability(operation.capability);
  if (!capabilityAllowed) {
    return { _nullResponse: true, reason: "capability denied: " + (operation.capability || "none") };
  }
  var safePayload = payload != null && typeof payload === "object" ? payload : {};
  var requestConfig = operation.buildRequest(safePayload);
  if (requestConfig == null || typeof requestConfig !== "object") {
    return { _nullResponse: true, reason: "buildRequest returned null (invalid payload)" };
  }
  try {
    return await sendRoProApiRequest(operationName, operation, requestConfig);
  } catch (e) {
    var thrownRequestId = (e && typeof e.roproRequestId === "string") ? e.roproRequestId : null;
    return {
      _nullResponse: true,
      reason: "fetch exception: " + (e && e.message ? e.message : "unknown"),
      requestId: thrownRequestId,
    };
  }
}

export function isRoProApiError(value) {
  return value === "ERROR" || (value != null && typeof value === "object" && value._roproError === true);
}

export function isRoProVerificationRequiredError(value) {
  return value != null && typeof value === "object" && value._roproError === true && value.code === "ERR-AU-4014";
}

export async function executeRoProApiOperation(operationName, payload, context) {
  var pageUrl = (context && typeof context.pageUrl === "string") ? context.pageUrl : null;
  if (operationName === "ropro_get_egg_collection") {
    return {
      data: [],
      metadata: {
        numEggs: 0,
        linkName: "",
        linkUrl: "",
        displaySubheader: false,
        visible: false,
      },
      disabled: true,
    };
  }
  var operationResult = await requestRoProApiOperationResponse(operationName, payload);
  var response = operationResult && operationResult.response ? operationResult.response : operationResult;
  var requestId = (operationResult && typeof operationResult.requestId === "string") ? operationResult.requestId : null;
  var operation = ROPRO_API_OPERATIONS[operationName];
  var feature = (operation && typeof operation.feature === "string") ? operation.feature : null;
  if (response == null || (response && response._nullResponse)) {
    var nullReason = (response && response.reason) || "null response (unknown reason)";
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-NW-4002",
        operation: operationName,
        message: nullReason,
        request_id: requestId,
        feature: feature,
        page_url: pageUrl,
        impact: "api_call_blocked",
      });
    }
    return { _roproError: true, code: "ERR-NW-4002", operation: operationName };
  }
  if (response._roproError === true) {
    return response;
  }
  if (!response.ok) {
    var errorCode = null;
    var requestIdFromBody = null;
    var errorMessage = null;
    try {
      var errorBody = await response.text();
      var errorJson = JSON.parse(errorBody);
      if (errorJson && errorJson.error === true && typeof errorJson.code === "string") {
        errorCode = errorJson.code;
        requestIdFromBody = errorJson.request_id || null;
        errorMessage = errorJson.message || null;
      }
    } catch (e) {
    }
    if (!errorCode) {
      errorCode = "ERR-GN-" + (response.status || 5000);
    }
    if (!errorMessage) {
      errorMessage = "HTTP " + response.status + " from " + operationName;
    }
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: errorCode,
        operation: operationName,
        message: errorMessage,
        request_id: requestId || requestIdFromBody || null,
        backend_code: errorCode,
        feature: feature,
        page_url: pageUrl,
        impact: "api_error",
      });
    }
    return { _roproError: true, code: errorCode, operation: operationName };
  }
  try {
    var data = await response.text();
    return parseRoProApiResponseText(data);
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") {
      RoProErrorLogger.logError({
        code: "ERR-NW-4003",
        operation: operationName,
        message: "Response parse failed: " + (e && e.message ? e.message : "unknown"),
        request_id: requestId,
        feature: feature,
        page_url: pageUrl,
        impact: "response_parse_failed",
      });
    }
    return { _roproError: true, code: "ERR-NW-4003", operation: operationName };
  }
}

export function isAllowedBackgroundMessageSender(sender) {
  if (sender == null || typeof sender !== "object") {
    return false;
  }

  if (typeof sender.id === "string") {
    return sender.id === chrome.runtime.id;
  }
  return false;
}

export function sendInvalidMessageResponse(sendResponse, action, code) {
  sendResponse({
    ok: false,
    error: "invalid_message",
    code: code,
    action: action,
  });
}

export var URL_PROXY_SCHEME_ALLOWLIST = Object.freeze(["https:"]);
export var URL_PROXY_SCHEME_BLOCKLIST = Object.freeze([
  "javascript",
  "data",
  "vbscript",
  "file",
  "chrome",
  "chrome-extension",
  "safari-web-extension",
  "moz-extension",
  "moz",
  "app",
]);
export var URL_PROXY_EVENT_LIMIT = 128;
var urlProxySecurityProbeLog = [];

export function normalizeUrlControlChars(value) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
}

export function decodeUrlLikely(rawUrl) {
  var decoded = rawUrl;
  for (var i = 0; i < 3; i++) {
    try {
      var nextDecoded = decodeURIComponent(decoded);
      if (nextDecoded === decoded) {
        break;
      }
      decoded = nextDecoded;
    } catch (e) {
      break;
    }
  }
  return decoded;
}

export function hasBlockedUrlScheme(rawUrl, parsedProtocol) {
  var normalizedProtocol = typeof parsedProtocol === "string" ? parsedProtocol.toLowerCase() : "";
  if (URL_PROXY_SCHEME_ALLOWLIST.indexOf(normalizedProtocol) === -1) {
    return true;
  }

  var normalizedUrl = String(rawUrl == null ? "" : rawUrl).trim().toLowerCase();
  var normalizedUrlControlFree = normalizeUrlControlChars(normalizedUrl);
  var decodedUrl = decodeUrlLikely(normalizedUrlControlFree);
  var checkedUrls = [normalizedUrlControlFree, decodedUrl];

  for (var i = 0; i < URL_PROXY_SCHEME_BLOCKLIST.length; i++) {
    var blockedScheme = URL_PROXY_SCHEME_BLOCKLIST[i];
    var blockedPrefix = blockedScheme + ":";
    var blockedBypass = blockedScheme + "-";
    for (var j = 0; j < checkedUrls.length; j++) {
      var candidate = checkedUrls[j];
      if (candidate.indexOf(blockedPrefix) === 0) {
        return true;
      }
      if (candidate.indexOf(blockedBypass) === 0) {
        return true;
      }
      if (candidate.indexOf(blockedPrefix + "%") === 0) {
        return true;
      }
      if (candidate.indexOf(blockedBypass + "%") === 0) {
        return true;
      }
    }
  }
  return false;
}

export function isProxyAllowedHostname(hostname, policy) {
  var normalizedHostname = String(hostname == null ? "" : hostname).toLowerCase();
  if (normalizedHostname.length === 0) {
    return false;
  }

  var exactHosts = policy == null || !Array.isArray(policy.exactHosts) ? [] : policy.exactHosts;
  for (var i = 0; i < exactHosts.length; i++) {
    if (normalizedHostname === exactHosts[i]) {
      return true;
    }
  }

  var suffixHosts = policy == null || !Array.isArray(policy.suffixHosts) ? [] : policy.suffixHosts;
  for (var j = 0; j < suffixHosts.length; j++) {
    var suffix = suffixHosts[j];
    if (
      normalizedHostname === suffix.replace(/^\./, "") ||
      normalizedHostname.endsWith(suffix)
    ) {
      return true;
    }
  }

  return false;
}

export function isProxyAllowedPath(pathname, policy) {
  var normalizedPath = pathname == null ? "/" : String(pathname);
  if (normalizedPath.length === 0) {
    normalizedPath = "/";
  }
  var allowedPathPrefixes =
    policy == null || !Array.isArray(policy.allowedPathPrefixes) || policy.allowedPathPrefixes.length === 0
      ? ["/"]
      : policy.allowedPathPrefixes;
  for (var i = 0; i < allowedPathPrefixes.length; i++) {
    var prefix = allowedPathPrefixes[i];
    if (prefix === "/" || normalizedPath === prefix || normalizedPath.indexOf(prefix) === 0) {
      return true;
    }
  }
  return false;
}

export var URL_PROXY_POLICIES = Object.freeze({
  default: Object.freeze({
    exactHosts: Object.freeze(["roblox.com", "www.roblox.com"]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze(["/"]),
  }),
  GetURL: Object.freeze({
    exactHosts: Object.freeze([
      "roblox.com",
      "www.roblox.com",
      "apis.roblox.com",
      "trades.roblox.com",
      "games.roblox.com",
      "users.roblox.com",
      "thumbnails.roblox.com",
      "search.roblox.com",
      "friends.roblox.com",
      "economy.roblox.com",
      "catalog.roblox.com",
      "assetgame.roblox.com",
      "avatar.roblox.com",
    ]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze([
      "/experiences/",
      "/v1/",
      "/v2/avatar/users/",
      "/thumbnails/",
      "/games/getgameinstancesjson",
      "/Game/PlaceLauncher.ashx",
      "/assetgame/Game/PlaceLauncher.ashx",
      "/search-api/omni-search",
      "/marketplace-sales/v1/",
      "/explore-api/v1/",
      "/catalog/json",
    ]),
  }),
  GetURLCached: Object.freeze({
    exactHosts: Object.freeze([
      "roblox.com",
      "www.roblox.com",
      "apis.roblox.com",
      "trades.roblox.com",
      "games.roblox.com",
      "users.roblox.com",
      "thumbnails.roblox.com",
      "search.roblox.com",
      "friends.roblox.com",
      "economy.roblox.com",
      "catalog.roblox.com",
      "assetgame.roblox.com",
      "avatar.roblox.com",
    ]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze([
      "/v1/",
      "/thumbnails/",
      "/games/getgameinstancesjson",
      "/Game/PlaceLauncher.ashx",
      "/assetgame/Game/PlaceLauncher.ashx",
      "/search-api/omni-search",
      "/marketplace-sales/v1/",
      "/explore-api/v1/",
      "/catalog/json",
    ]),
  }),
  GetStatusCode: Object.freeze({
    exactHosts: Object.freeze([
      "roblox.com",
      "www.roblox.com",
      "apis.roblox.com",
      "trades.roblox.com",
      "games.roblox.com",
      "users.roblox.com",
      "thumbnails.roblox.com",
      "search.roblox.com",
      "friends.roblox.com",
      "economy.roblox.com",
      "catalog.roblox.com",
      "assetgame.roblox.com",
      "avatar.roblox.com",
    ]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze([
      "/v1/",
      "/thumbnails/",
      "/games/getgameinstancesjson",
      "/Game/PlaceLauncher.ashx",
      "/assetgame/Game/PlaceLauncher.ashx",
      "/search-api/omni-search",
      "/marketplace-sales/v1/",
      "/explore-api/v1/",
      "/catalog/json",
    ]),
  }),
  PostURL: Object.freeze({
    exactHosts: Object.freeze([
      "roblox.com",
      "www.roblox.com",
      "apis.roblox.com",
      "trades.roblox.com",
      "games.roblox.com",
      "users.roblox.com",
      "thumbnails.roblox.com",
      "search.roblox.com",
      "friends.roblox.com",
      "economy.roblox.com",
      "catalog.roblox.com",
      "assetgame.roblox.com",
      "avatar.roblox.com",
    ]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze([
      "/v1/",
      "/thumbnails/",
      "/games/getgameinstancesjson",
      "/Game/PlaceLauncher.ashx",
      "/assetgame/Game/PlaceLauncher.ashx",
      "/search-api/omni-search",
      "/marketplace-sales/v1/",
      "/explore-api/v1/",
      "/catalog/json",
    ]),
  }),
  PostValidatedURL: Object.freeze({
    exactHosts: Object.freeze([
      "roblox.com",
      "www.roblox.com",
      "apis.roblox.com",
      "trades.roblox.com",
      "games.roblox.com",
      "users.roblox.com",
      "thumbnails.roblox.com",
      "search.roblox.com",
      "friends.roblox.com",
      "economy.roblox.com",
      "catalog.roblox.com",
      "assetgame.roblox.com",
      "avatar.roblox.com",
    ]),
    suffixHosts: Object.freeze([".roblox.com", ".rbxcdn.com"]),
    allowedPathPrefixes: Object.freeze([
      "/v1/",
      "/v2/avatar/set-wearing-assets",
      "/thumbnails/",
      "/games/getgameinstancesjson",
      "/Game/PlaceLauncher.ashx",
      "/assetgame/Game/PlaceLauncher.ashx",
      "/search-api/omni-search",
      "/marketplace-sales/v1/",
      "/explore-api/v1/",
      "/catalog/json",
    ]),
  }),
});

export function getUrlActionPolicy(action) {
  if (action === "GetURL") {
    return URL_PROXY_POLICIES.GetURL;
  }
  if (action === "GetURLCached") {
    return URL_PROXY_POLICIES.GetURLCached;
  }
  if (action === "GetStatusCode") {
    return URL_PROXY_POLICIES.GetStatusCode;
  }
  if (action === "PostURL") {
    return URL_PROXY_POLICIES.PostURL;
  }
  if (action === "PostValidatedURL") {
    return URL_PROXY_POLICIES.PostValidatedURL;
  }
  return URL_PROXY_POLICIES.default;
}

export function getUrlPolicyLabel(policy) {
  if (policy === URL_PROXY_POLICIES.GetURL) {
    return "GetURL";
  }
  if (policy === URL_PROXY_POLICIES.GetURLCached) {
    return "GetURLCached";
  }
  if (policy === URL_PROXY_POLICIES.GetStatusCode) {
    return "GetStatusCode";
  }
  if (policy === URL_PROXY_POLICIES.PostURL) {
    return "PostURL";
  }
  if (policy === URL_PROXY_POLICIES.PostValidatedURL) {
    return "PostValidatedURL";
  }
  return "default";
}

export function recordUrlProxyProbe(action, status, rawUrl, reason, parsedUrl, policy) {
  urlProxySecurityProbeLog.push({
    action: action,
    status: status,
    reason: reason,
    policy: getUrlPolicyLabel(policy),
    host: parsedUrl == null ? null : parsedUrl.hostname,
    path: parsedUrl == null ? null : parsedUrl.pathname,
    url: rawUrl,
    timestamp: Date.now(),
  });
  if (urlProxySecurityProbeLog.length > URL_PROXY_EVENT_LIMIT) {
    urlProxySecurityProbeLog.shift();
  }
}

export function getUrlProxySecurityProbeState() {
  return {
    total: urlProxySecurityProbeLog.length,
    events: urlProxySecurityProbeLog.slice(),
  };
}

export function resetUrlProxySecurityProbeState() {
  urlProxySecurityProbeLog = [];
  return true;
}

export function normalizeMessageUrl(value, action) {
  if (typeof value !== "string") {
    return null;
  }
  var normalized = normalizeRoProString(value, 2048);
  if (normalized == null) {
    return null;
  }
  try {
    var parsedUrl = new URL(normalized);
    if (hasBlockedUrlScheme(normalized, parsedUrl.protocol)) {
      recordUrlProxyProbe(action, "deny", normalized, "blocked_scheme", parsedUrl, getUrlActionPolicy(action));
      return null;
    }
    var policy = getUrlActionPolicy(action);
    if (!isProxyAllowedHostname(parsedUrl.hostname, policy)) {
      recordUrlProxyProbe(action, "deny", normalized, "blocked_host", parsedUrl, policy);
      return null;
    }
    if (!isProxyAllowedPath(parsedUrl.pathname, policy)) {
      recordUrlProxyProbe(action, "deny", normalized, "blocked_path", parsedUrl, policy);
      return null;
    }
    recordUrlProxyProbe(action, "allow", normalized, "allowed", parsedUrl, policy);
    return parsedUrl.toString();
  } catch (e) {
    recordUrlProxyProbe(action, "deny", value, "invalid_url", null, getUrlActionPolicy(action));
    return null;
  }
}

export function normalizeMessagePayload(value) {
  if (typeof value === "string") {
    return value;
  }
  if (value == null) {
    return "";
  }
  var valueType = typeof value;
  if (valueType === "number" || valueType === "boolean" || valueType === "object") {
    return JSON.stringify(value);
  }
  return null;
}

export function hasExactMessageKeys(request, allowedKeys, requiredKeys) {
  if (request == null || typeof request !== "object" || Array.isArray(request)) {
    return false;
  }
  var keyMap = Object.create(null);
  for (var i = 0; i < allowedKeys.length; i++) {
    keyMap[allowedKeys[i]] = true;
  }
  var keys = Object.keys(request);
  for (var j = 0; j < keys.length; j++) {
    if (!keyMap[keys[j]]) {
      return false;
    }
  }
  for (var k = 0; k < requiredKeys.length; k++) {
    if (!Object.prototype.hasOwnProperty.call(request, requiredKeys[k])) {
      return false;
    }
  }
  return true;
}

export { isRoProUrl } from './normalization.js';
