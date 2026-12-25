
import { getStorage, getLocalStorage, setLocalStorage } from './storage.js';
import { recordRateLimit } from './rateLimitMonitor.js';
import {
  hasBlockedUrlScheme,
  isProxyAllowedHostname,
  isProxyAllowedPath,
  recordUrlProxyProbe,
} from './apiOperations.js';

export function stripTags(s) {
  if (typeof s == "undefined") {
    return s;
  }
  return s
    .replace(/(<([^>]+)>)/gi, "")
    .replace(/</g, "")
    .replace(/>/g, "")
    .replace(/'/g, "")
    .replace(/"/g, "")
    .replace(/`/g, "");
}

export function normalizeMutualUserId(value) {
  var normalized = parseInt(value, 10);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return null;
  }
  return normalized;
}

export function buildMutualPresenceStatus(presenceData) {
  if (presenceData == null || typeof presenceData != "object") {
    return null;
  }
  var presenceType = parseInt(presenceData.userPresenceType, 10);
  if (!Number.isFinite(presenceType)) {
    return null;
  }
  if (presenceType <= 0) {
    return { isOnline: false, status: "Offline" };
  }
  if (presenceType == 3) {
    return { isOnline: true, status: "Studio" };
  }
  if (presenceType == 2) {
    return { isOnline: true, status: "In Game" };
  }
  return { isOnline: true, status: "Online" };
}

export function normalizeMutualFriendsData(payload) {
  if (
    payload == null ||
    typeof payload != "object" ||
    !Array.isArray(payload.data)
  ) {
    return [];
  }
  return payload.data;
}

export function chunkArray(values, chunkSize) {
  var size = Number.isFinite(chunkSize) && chunkSize > 0 ? chunkSize : 100;
  var chunks = [];
  for (var i = 0; i < values.length; i += size) {
    chunks.push(values.slice(i, i + size));
  }
  return chunks;
}

export async function fetchMutualUserDetailsById(userIds) {
  var detailsById = {};
  var chunks = chunkArray(userIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    try {
      var response = await fetch("https://users.roblox.com/v1/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userIds: chunks[i],
          excludeBannedUsers: false,
        }),
      });
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.data)) {
        for (var entryIndex = 0; entryIndex < payload.data.length; entryIndex++) {
          var entry = payload.data[entryIndex];
          var userId = normalizeMutualUserId(entry != null ? entry.id : null);
          if (userId == null) {
            continue;
          }
          detailsById[userId] = entry;
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5102", operation: "fetch_mutual_user_details", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); } }
  }
  return detailsById;
}

export async function fetchMutualPresenceById(userIds) {
  var presenceById = {};
  var chunks = chunkArray(userIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    try {
      var response = await fetch("https://presence.roblox.com/v1/presence/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userIds: chunks[i] }),
      });
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.userPresences)) {
        for (
          var presenceIndex = 0;
          presenceIndex < payload.userPresences.length;
          presenceIndex++
        ) {
          var presenceEntry = payload.userPresences[presenceIndex];
          var presenceUserId = normalizeMutualUserId(
            presenceEntry != null ? presenceEntry.userId : null
          );
          if (presenceUserId == null) {
            continue;
          }
          presenceById[presenceUserId] = presenceEntry;
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5103", operation: "fetch_mutual_presence", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); } }
  }
  return presenceById;
}

export async function fetchMutualAvatarThumbnailsById(userIds) {
  var thumbnailsById = {};
  var chunks = chunkArray(userIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    var requestPayload = [];
    for (var chunkIndex = 0; chunkIndex < chunks[i].length; chunkIndex++) {
      var userId = chunks[i][chunkIndex];
      requestPayload.push({
        requestId: userId + "::AvatarHeadshot:150x150:webp:regular:",
        type: "AvatarHeadShot",
        targetId: userId,
        token: "",
        format: "webp",
        size: "150x150",
        version: "",
      });
    }
    try {
      var response = await fetch("https://thumbnails.roblox.com/v1/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
      });
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.data)) {
        for (var thumbIndex = 0; thumbIndex < payload.data.length; thumbIndex++) {
          var thumb = payload.data[thumbIndex];
          var thumbUserId = normalizeMutualUserId(
            thumb != null ? thumb.targetId : null
          );
          if (thumbUserId == null) {
            continue;
          }
          thumbnailsById[thumbUserId] = thumb;
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5104", operation: "fetch_mutual_thumbnails", message: e && e.message ? e.message : String(e), impact: "cosmetic_degraded" }); } }
  }
  return thumbnailsById;
}

export async function buildMutualUsersFromEntries(entries) {
  var normalizedEntries = [];
  var seenIds = {};
  var userIds = [];
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i];
    var userId = normalizeMutualUserId(
      entry != null ? entry.id || entry.userId : null
    );
    if (userId == null) {
      continue;
    }
    normalizedEntries.push(entry);
    if (seenIds[userId] === true) {
      continue;
    }
    seenIds[userId] = true;
    userIds.push(userId);
  }
  if (userIds.length == 0) {
    return [];
  }

  var metadataResults = await Promise.all([
    fetchMutualUserDetailsById(userIds),
    fetchMutualPresenceById(userIds),
    fetchMutualAvatarThumbnailsById(userIds),
  ]);
  var userDetailsById = metadataResults[0];
  var presenceById = metadataResults[1];
  var thumbnailsById = metadataResults[2];

  var mutuals = [];
  for (var entryIndex = 0; entryIndex < normalizedEntries.length; entryIndex++) {
    var friend = normalizedEntries[entryIndex];
    var friendId = normalizeMutualUserId(friend != null ? friend.id : null);
    if (friendId == null) {
      continue;
    }
    var mutualUser = buildMutualUserSummary(
      friend,
      userDetailsById[friendId],
      presenceById[friendId],
      thumbnailsById[friendId]
    );
    if (mutualUser != null) {
      mutuals.push(mutualUser);
    }
  }
  return mutuals;
}

export async function buildMutualUsersFromFriendLists(myFriendsPayload, theirFriendsPayload) {
  var myFriendIds = {};
  var myFriendsData = normalizeMutualFriendsData(myFriendsPayload);
  for (var myIndex = 0; myIndex < myFriendsData.length; myIndex++) {
    var myFriendId = normalizeMutualUserId(myFriendsData[myIndex].id);
    if (myFriendId == null) {
      continue;
    }
    myFriendIds[myFriendId] = true;
  }

  var mutualEntries = [];
  var theirFriendsData = normalizeMutualFriendsData(theirFriendsPayload);
  for (var theirIndex = 0; theirIndex < theirFriendsData.length; theirIndex++) {
    var theirFriend = theirFriendsData[theirIndex];
    var theirFriendId = normalizeMutualUserId(theirFriend.id);
    if (theirFriendId == null || myFriendIds[theirFriendId] !== true) {
      continue;
    }
    mutualEntries.push(theirFriend);
  }
  return await buildMutualUsersFromEntries(mutualEntries);
}

export function buildMutualUserSummary(friend, userDetails, presenceData, thumbnailData) {
  if (friend == null || typeof friend != "object") {
    return null;
  }
  var userId = normalizeMutualUserId(friend.id || friend.userId);
  if (userId == null) {
    return null;
  }

  var displayName = stripTags(
    friend.displayName ||
      (userDetails != null ? userDetails.displayName : null) ||
      friend.name ||
      friend.username ||
      (userDetails != null ? userDetails.name : null) ||
      "Unknown User"
  );
  if (typeof displayName != "string" || displayName.trim().length == 0) {
    displayName = "Unknown User";
  }
  var username = stripTags(
    friend.name ||
      friend.username ||
      (userDetails != null ? userDetails.name : null) ||
      displayName
  );
  if (typeof username != "string" || username.trim().length == 0) {
    username = displayName;
  }

  var presenceStatus = buildMutualPresenceStatus(presenceData);
  var isOnline = false;
  var status = "Offline";
  if (presenceStatus != null) {
    isOnline = presenceStatus.isOnline === true;
    status = presenceStatus.status;
  } else if (typeof friend.isOnline == "boolean") {
    isOnline = friend.isOnline === true;
    status = isOnline ? "Online" : "Offline";
  }

  var iconUrl =
    thumbnailData != null &&
    typeof thumbnailData.imageUrl == "string" &&
    thumbnailData.imageUrl.length > 0
      ? thumbnailData.imageUrl
      : "https://www.roblox.com/headshot-thumbnail/image?userId=" +
        userId +
        "&width=420&height=420&format=png";

  return {
    type: "user",
    userId: userId,
    name: displayName,
    username: username,
    status: status,
    link: "/users/" + userId + "/profile",
    icon: iconUrl,
    additional: status,
    isOnline: isOnline,
  };
}

export var MUTUAL_CONNECTION_PAGE_SIZE = 100;
export var MUTUAL_CONNECTION_MAX_PAGES = 30;
export var MUTUAL_CONNECTION_MAX_RETRIES = 5;
export var MUTUAL_FRIEND_CACHE_TTL_MS = 5 * 60 * 1000;

export function buildMutualReadFailure() {
  return { ok: false, error: "mutual_read_failed" };
}

export function normalizeMutualConnectionType(value) {
  if (value == "followers" || value == "followings") {
    return value;
  }
  return null;
}

export function parseMutualConnectionPage(payload) {
  if (
    payload == null ||
    typeof payload != "object" ||
    !Array.isArray(payload.data)
  ) {
    return {
      data: [],
      nextPageCursor: null,
      error: "Unexpected connections payload shape.",
    };
  }
  return {
    data: payload.data,
    nextPageCursor: normalizeMutualCursorValue(payload.nextPageCursor),
    error: null,
  };
}

export async function fetchMutualConnectionPage(userId, connectionType, cursor) {
  var normalizedUserId = normalizeMutualUserId(userId);
  var normalizedConnectionType = normalizeMutualConnectionType(connectionType);
  if (normalizedUserId == null || normalizedConnectionType == null) {
    return {
      data: [],
      nextPageCursor: null,
      error: "Invalid connection request.",
    };
  }
  var requestUrl =
    "https://friends.roblox.com/v1/users/" +
    normalizedUserId +
    "/" +
    normalizedConnectionType +
    "?sortOrder=Desc&limit=" +
    MUTUAL_CONNECTION_PAGE_SIZE;
  var normalizedCursor = normalizeMutualCursorValue(cursor);
  if (normalizedCursor != null) {
    requestUrl += "&cursor=" + encodeURIComponent(normalizedCursor);
  }
  var attempt = 0;
  while (attempt < MUTUAL_CONNECTION_MAX_RETRIES) {
    try {
      var response = await fetch(requestUrl, { credentials: "include" });
      if (response.status == 429) {
        recordRateLimit("mutual_connections", undefined, "friends.roblox.com");
        attempt += 1;
        if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
          return {
            data: [],
            nextPageCursor: null,
            error: "Rate limited while loading connections.",
          };
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
        continue;
      }
      if (!response.ok) {
        return {
          data: [],
          nextPageCursor: null,
          error: "Failed to load connections.",
        };
      }
      var payload = await response.json();
      return parseMutualConnectionPage(payload);
    } catch (e) {
      if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5105", operation: "fetch_mutual_connection_page", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
      attempt += 1;
      if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
        return {
          data: [],
          nextPageCursor: null,
          error: "Failed to load connections.",
        };
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
    }
  }
  return {
    data: [],
    nextPageCursor: null,
    error: "Failed to load connections.",
  };
}

export async function fetchMutualConnectionList(userId, connectionType) {
  var entries = [];
  var seenIds = {};
  var seenCursors = {};
  var cursor = null;
  for (var pageIndex = 0; pageIndex < MUTUAL_CONNECTION_MAX_PAGES; pageIndex++) {
    var page = await fetchMutualConnectionPage(userId, connectionType, cursor);
    if (page.error != null) {
      return { data: entries, error: page.error };
    }
    for (var entryIndex = 0; entryIndex < page.data.length; entryIndex++) {
      var entry = page.data[entryIndex];
      var entryId = normalizeMutualUserId(entry != null ? entry.id : null);
      if (entryId == null || seenIds[entryId] === true) {
        continue;
      }
      seenIds[entryId] = true;
      entries.push(entry);
    }
    var nextCursor = normalizeMutualCursorValue(page.nextPageCursor);
    if (nextCursor == null || seenCursors[nextCursor] === true) {
      break;
    }
    seenCursors[nextCursor] = true;
    cursor = nextCursor;
  }
  return { data: entries, error: null };
}

export async function fetchMutualFriendsList(userId) {
  var normalizedUserId = normalizeMutualUserId(userId);
  if (normalizedUserId == null) {
    return { data: [], error: "Invalid user id." };
  }
  var attempt = 0;
  while (attempt < MUTUAL_CONNECTION_MAX_RETRIES) {
    try {
      var response = await fetch(
        "https://friends.roblox.com/v1/users/" + normalizedUserId + "/friends",
        { credentials: "include" }
      );
      if (response.status == 429) {
        recordRateLimit("mutual_friends", undefined, "friends.roblox.com");
        attempt += 1;
        if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
          return { data: [], error: "Rate limited while loading friends." };
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
        continue;
      }
      if (!response.ok) {
        return { data: [], error: "Failed to load friends." };
      }
      var payload = await response.json();
      if (payload == null || typeof payload != "object" || !Array.isArray(payload.data)) {
        return { data: [], error: "Unexpected friends payload shape." };
      }
      return { data: normalizeMutualFriendsData(payload), error: null };
    } catch (e) {
      if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5106", operation: "fetch_mutual_friends_list", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
      attempt += 1;
      if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
        return { data: [], error: "Failed to load friends." };
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
    }
  }
  return { data: [], error: "Failed to load friends." };
}

function hasMutualListError(list) {
  return list == null || typeof list != "object" || list.error != null;
}

export function isFreshMutualFriendCache(friendCache) {
  if (friendCache == null || typeof friendCache != "object") {
    return false;
  }
  if (!Number.isFinite(friendCache.expiration)) {
    return false;
  }
  if (Date.now() - friendCache.expiration > MUTUAL_FRIEND_CACHE_TTL_MS) {
    return false;
  }
  if (
    friendCache.friends == null ||
    typeof friendCache.friends != "object" ||
    !Array.isArray(friendCache.friends.data)
  ) {
    return false;
  }
  return true;
}

export async function mutualFriends(userId) {
  try {
    var myId = normalizeMutualUserId(await getStorage("rpUserID"));
    var targetUserId = normalizeMutualUserId(userId);
    if (myId == null || targetUserId == null) {
      return buildMutualReadFailure();
    }
    var friendCache = await getLocalStorage("friendCache");
    if (!isFreshMutualFriendCache(friendCache)) {
      var myFriends = await fetchMutualFriendsList(myId);
      await setLocalStorage("friendCache", {
        friends: myFriends,
        expiration: Date.now(),
      });
      var theirFriends = await fetchMutualFriendsList(targetUserId);
      var mutuals = await buildMutualUsersFromFriendLists(myFriends, theirFriends);
      if (hasMutualListError(myFriends) || hasMutualListError(theirFriends)) {
        return buildMutualReadFailure();
      }
      return mutuals;
    }
    var cachedMyFriends = friendCache.friends;
    var cachedTheirFriends = await fetchMutualFriendsList(targetUserId);
    var cachedMutuals = await buildMutualUsersFromFriendLists(
      cachedMyFriends,
      cachedTheirFriends
    );
    if (hasMutualListError(cachedMyFriends) || hasMutualListError(cachedTheirFriends)) {
      return buildMutualReadFailure();
    }
    return cachedMutuals;
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5107", operation: "mutual_friends", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
    return buildMutualReadFailure();
  }
}

export async function mutualFollowing(userId) {
  try {
    var myId = normalizeMutualUserId(await getStorage("rpUserID"));
    var targetUserId = normalizeMutualUserId(userId);
    if (myId == null || targetUserId == null) {
      return buildMutualReadFailure();
    }
    var listResults = await Promise.all([
      fetchMutualConnectionList(myId, "followings"),
      fetchMutualConnectionList(targetUserId, "followings"),
    ]);
    var mutuals = await buildMutualUsersFromFriendLists(
      { data: listResults[0].data },
      { data: listResults[1].data }
    );
    if (hasMutualListError(listResults[0]) || hasMutualListError(listResults[1])) {
      return buildMutualReadFailure();
    }
    return mutuals;
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5108", operation: "mutual_following", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
    return buildMutualReadFailure();
  }
}

export async function mutualFollowers(userId) {
  try {
    var myId = normalizeMutualUserId(await getStorage("rpUserID"));
    var targetUserId = normalizeMutualUserId(userId);
    if (myId == null || targetUserId == null) {
      return buildMutualReadFailure();
    }
    var listResults = await Promise.all([
      fetchMutualConnectionList(myId, "followers"),
      fetchMutualConnectionList(targetUserId, "followers"),
    ]);
    var mutuals = await buildMutualUsersFromFriendLists(
      { data: listResults[0].data },
      { data: listResults[1].data }
    );
    if (hasMutualListError(listResults[0]) || hasMutualListError(listResults[1])) {
      return buildMutualReadFailure();
    }
    return mutuals;
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5109", operation: "mutual_followers", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
    return buildMutualReadFailure();
  }
}

export var MUTUAL_ICON_PLACEHOLDER_URL =
  "https://t0.rbxcdn.com/75c8a07ec89b142d63d9b8d91be23b26";
export var MUTUAL_FAVORITES_MAX_PAGES = 30;
export var MUTUAL_FAVORITES_PAGE_SIZE = 100;
export var MUTUAL_FAVORITES_MAX_RETRIES = 5;

export function normalizeMutualAssetOrUniverseId(value) {
  var parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export function normalizeMutualCursorValue(value) {
  if (typeof value != "string") {
    return null;
  }
  var trimmed = value.trim();
  if (trimmed.length == 0) {
    return null;
  }
  return trimmed;
}

export function parseMutualFavoriteGamesPage(payload) {
  if (
    payload == null ||
    typeof payload != "object" ||
    !Array.isArray(payload.data)
  ) {
    return {
      data: [],
      nextPageCursor: null,
      error: "Unexpected favorite games payload shape.",
    };
  }
  return {
    data: payload.data,
    nextPageCursor: normalizeMutualCursorValue(payload.nextPageCursor),
    error: null,
  };
}

export async function fetchMutualFavoriteGamesPage(userId, cursor) {
  var normalizedUserId = normalizeMutualAssetOrUniverseId(userId);
  if (normalizedUserId == null) {
    return { data: [], nextPageCursor: null, error: "Invalid user id." };
  }
  var requestUrl =
    "https://games.roblox.com/v2/users/" +
    normalizedUserId +
    "/favorite/games?accessFilter=2&limit=" +
    MUTUAL_FAVORITES_PAGE_SIZE +
    "&sortOrder=Desc";
  var normalizedCursor = normalizeMutualCursorValue(cursor);
  if (normalizedCursor != null) {
    requestUrl += "&cursor=" + encodeURIComponent(normalizedCursor);
  }
  var attempt = 0;
  while (attempt < MUTUAL_FAVORITES_MAX_RETRIES) {
    try {
      var response = await fetch(requestUrl, { credentials: "include" });
      if (response.status == 429) {
        recordRateLimit("mutual_favorites", undefined, "games.roblox.com");
        attempt += 1;
        if (attempt >= MUTUAL_FAVORITES_MAX_RETRIES) {
          return {
            data: [],
            nextPageCursor: null,
            error: "Rate limited while loading favorite games.",
          };
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
        continue;
      }
      if (!response.ok) {
        return {
          data: [],
          nextPageCursor: null,
          error: "Failed to load favorite games.",
        };
      }
      var payload = await response.json();
      return parseMutualFavoriteGamesPage(payload);
    } catch (e) {
      if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5110", operation: "fetch_mutual_favorite_games_page", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
      attempt += 1;
      if (attempt >= MUTUAL_FAVORITES_MAX_RETRIES) {
        return {
          data: [],
          nextPageCursor: null,
          error: "Failed to load favorite games.",
        };
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
    }
  }
  return { data: [], nextPageCursor: null, error: "Failed to load favorite games." };
}

export async function fetchMutualFavoriteGames(userId) {
  var favorites = [];
  var readError = null;
  var seenUniverseIds = {};
  var seenCursors = {};
  var cursor = null;
  for (var pageIndex = 0; pageIndex < MUTUAL_FAVORITES_MAX_PAGES; pageIndex++) {
    var page = await fetchMutualFavoriteGamesPage(userId, cursor);
    if (page.error != null) {
      readError = page.error;
      break;
    }
    for (var gameIndex = 0; gameIndex < page.data.length; gameIndex++) {
      var favoriteGame = page.data[gameIndex];
      var universeId = normalizeMutualAssetOrUniverseId(
        favoriteGame != null ? favoriteGame.id : null
      );
      if (universeId == null || seenUniverseIds[universeId] === true) {
        continue;
      }
      seenUniverseIds[universeId] = true;
      favorites.push(favoriteGame);
    }
    var nextCursor = normalizeMutualCursorValue(page.nextPageCursor);
    if (nextCursor == null || seenCursors[nextCursor] === true) {
      break;
    }
    seenCursors[nextCursor] = true;
    cursor = nextCursor;
  }
  return { data: favorites, error: readError };
}

export async function fetchMutualGameIconsByUniverseId(universeIds) {
  var iconsByUniverseId = {};
  var chunks = chunkArray(universeIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    if (!Array.isArray(chunks[i]) || chunks[i].length == 0) {
      continue;
    }
    try {
      var response = await fetch(
        "https://thumbnails.roblox.com/v1/games/icons?universeIds=" +
          chunks[i].join(",") +
          "&size=150x150&format=Webp&isCircular=false"
      );
      if (!response.ok) {
        continue;
      }
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.data)) {
        for (var iconIndex = 0; iconIndex < payload.data.length; iconIndex++) {
          var iconEntry = payload.data[iconIndex];
          var universeId = normalizeMutualAssetOrUniverseId(
            iconEntry != null ? iconEntry.targetId : null
          );
          if (
            universeId != null &&
            iconEntry != null &&
            typeof iconEntry.imageUrl == "string" &&
            iconEntry.imageUrl.length > 0
          ) {
            iconsByUniverseId[universeId] = iconEntry.imageUrl;
          }
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5111", operation: "fetch_mutual_game_icons", message: e && e.message ? e.message : String(e), impact: "cosmetic_degraded" }); } }
  }
  return iconsByUniverseId;
}

export async function fetchMutualAssetThumbnailsById(assetIds) {
  var thumbnailsById = {};
  var chunks = chunkArray(assetIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    if (!Array.isArray(chunks[i]) || chunks[i].length == 0) {
      continue;
    }
    var requestPayload = [];
    for (var chunkIndex = 0; chunkIndex < chunks[i].length; chunkIndex++) {
      var assetId = normalizeMutualAssetOrUniverseId(chunks[i][chunkIndex]);
      if (assetId == null) {
        continue;
      }
      requestPayload.push({
        requestId: assetId + ":undefined:Asset:150x150:webp:regular:0",
        type: "Asset",
        targetId: assetId,
        token: "",
        format: "webp",
        size: "150x150",
      });
    }
    if (requestPayload.length == 0) {
      continue;
    }
    try {
      var response = await fetch("https://thumbnails.roblox.com/v1/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestPayload),
      });
      if (!response.ok) {
        continue;
      }
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.data)) {
        for (var thumbIndex = 0; thumbIndex < payload.data.length; thumbIndex++) {
          var thumb = payload.data[thumbIndex];
          var thumbAssetId = normalizeMutualAssetOrUniverseId(
            thumb != null ? thumb.targetId : null
          );
          if (
            thumbAssetId != null &&
            thumb != null &&
            typeof thumb.imageUrl == "string" &&
            thumb.imageUrl.length > 0
          ) {
            thumbnailsById[thumbAssetId] = thumb.imageUrl;
          }
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5112", operation: "fetch_mutual_asset_thumbnails", message: e && e.message ? e.message : String(e), impact: "cosmetic_degraded" }); } }
  }
  return thumbnailsById;
}

export function buildMutualAssetFallbackThumbnailUrl(assetId) {
  var normalizedAssetId = normalizeMutualAssetOrUniverseId(assetId);
  if (normalizedAssetId == null) {
    return MUTUAL_ICON_PLACEHOLDER_URL;
  }
  return (
    "https://www.roblox.com/asset-thumbnail/image?assetId=" +
    normalizedAssetId +
    "&width=150&height=150&format=png"
  );
}

export async function mutualFavorites(userId, assetType) {
  var normalizedAssetType = parseInt(assetType, 10);
  if (!Number.isFinite(normalizedAssetType) || normalizedAssetType != 9) {
    return [];
  }
  var myId = await getStorage("rpUserID");
  var myUserId = normalizeMutualAssetOrUniverseId(myId);
  var theirUserId = normalizeMutualAssetOrUniverseId(userId);
  if (myUserId == null || theirUserId == null) {
    return buildMutualReadFailure();
  }

  var favoritesPayload = await Promise.all([
    fetchMutualFavoriteGames(myUserId),
    fetchMutualFavoriteGames(theirUserId),
  ]);
  var myFavorites = favoritesPayload[0].data;
  var theirFavorites = favoritesPayload[1].data;

  var myUniverseIds = {};
  for (var myIndex = 0; myIndex < myFavorites.length; myIndex++) {
    var myUniverseId = normalizeMutualAssetOrUniverseId(
      myFavorites[myIndex] != null ? myFavorites[myIndex].id : null
    );
    if (myUniverseId != null) {
      myUniverseIds[myUniverseId] = true;
    }
  }

  var mutualUniverseIds = [];
  var mutuals = [];
  for (var theirIndex = 0; theirIndex < theirFavorites.length; theirIndex++) {
    var favorite = theirFavorites[theirIndex];
    var universeId = normalizeMutualAssetOrUniverseId(
      favorite != null ? favorite.id : null
    );
    if (universeId == null || myUniverseIds[universeId] !== true) {
      continue;
    }
    var gameName = stripTags(favorite != null ? favorite.name : "");
    if (typeof gameName != "string" || gameName.trim().length == 0) {
      gameName = "Experience " + universeId;
    }
    var creatorName = stripTags(
      favorite != null &&
        favorite.creator != null &&
        typeof favorite.creator.name == "string"
        ? favorite.creator.name
        : "Unknown Creator"
    );
    if (typeof creatorName != "string" || creatorName.trim().length == 0) {
      creatorName = "Unknown Creator";
    }
    var rootPlaceId = normalizeMutualAssetOrUniverseId(
      favorite != null && favorite.rootPlace != null ? favorite.rootPlace.id : null
    );
    var gameLink =
      rootPlaceId == null
        ? "https://www.roblox.com/games?universeId=" + universeId
        : "https://www.roblox.com/games/" + rootPlaceId;
    mutualUniverseIds.push(universeId);
    mutuals.push({
      name: gameName,
      link: gameLink,
      icon: MUTUAL_ICON_PLACEHOLDER_URL,
      additional: "By " + creatorName,
    });
  }

  var iconMap = await fetchMutualGameIconsByUniverseId(mutualUniverseIds);
  for (var mutualIndex = 0; mutualIndex < mutuals.length; mutualIndex++) {
    var mutualUniverseId = mutualUniverseIds[mutualIndex];
    if (
      mutualUniverseId in iconMap &&
      typeof iconMap[mutualUniverseId] == "string" &&
      iconMap[mutualUniverseId].length > 0
    ) {
      mutuals[mutualIndex].icon = iconMap[mutualUniverseId];
    }
  }

  if (hasMutualListError(favoritesPayload[0]) || hasMutualListError(favoritesPayload[1])) {
    return buildMutualReadFailure();
  }
  return mutuals;
}

export async function fetchMutualUserCommunities(userId) {
  var normalizedUserId = normalizeMutualUserId(userId);
  if (normalizedUserId == null) {
    return { data: [], error: "Failed to load communities." };
  }
  var requestUrl =
    "https://groups.roblox.com/v2/users/" +
    normalizedUserId +
    "/groups/roles?includeLocked=false&includeNotificationPreferences=false&discoveryType=0";
  var attempt = 0;
  while (attempt < MUTUAL_CONNECTION_MAX_RETRIES) {
    try {
      var response = await fetch(requestUrl, { credentials: "include" });
      if (response.status == 429) {
        recordRateLimit("mutual_groups", undefined, "groups.roblox.com");
        attempt += 1;
        if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
          return { data: [], error: "Failed to load communities." };
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1200));
        continue;
      }
      if (!response.ok) {
        return { data: [], error: "Failed to load communities." };
      }
      var payload = await response.json();
      if (
        payload == null ||
        typeof payload != "object" ||
        !Array.isArray(payload.data)
      ) {
        return { data: [], error: "Failed to load communities." };
      }
      return { data: payload.data, error: null };
    } catch (e) {
      if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5113", operation: "fetch_mutual_user_communities", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
      attempt += 1;
      if (attempt >= MUTUAL_CONNECTION_MAX_RETRIES) {
        return { data: [], error: "Failed to load communities." };
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
    }
  }
  return { data: [], error: "Failed to load communities." };
}

export async function fetchMutualCommunityIconsById(communityIds) {
  var iconsById = {};
  var chunks = chunkArray(communityIds, 100);
  for (var i = 0; i < chunks.length; i++) {
    if (!Array.isArray(chunks[i]) || chunks[i].length == 0) {
      continue;
    }
    try {
      var response = await fetch(
        "https://thumbnails.roblox.com/v1/groups/icons?groupIds=" +
          chunks[i].join(",") +
          "&size=150x150&format=Webp&isCircular=false"
      );
      if (!response.ok) {
        continue;
      }
      var payload = await response.json();
      if (payload != null && Array.isArray(payload.data)) {
        for (var iconIndex = 0; iconIndex < payload.data.length; iconIndex++) {
          var iconEntry = payload.data[iconIndex];
          var communityId = normalizeMutualUserId(
            iconEntry != null ? iconEntry.targetId : null
          );
          if (
            communityId != null &&
            iconEntry != null &&
            typeof iconEntry.imageUrl == "string" &&
            iconEntry.imageUrl.length > 0
          ) {
            iconsById[communityId] = iconEntry.imageUrl;
          }
        }
      }
    } catch (e) { if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5114", operation: "fetch_mutual_community_icons", message: e && e.message ? e.message : String(e), impact: "cosmetic_degraded" }); } }
  }
  return iconsById;
}

export var MUTUAL_COMMUNITY_LINK_URL_POLICY = Object.freeze({
  exactHosts: Object.freeze(["roblox.com", "www.roblox.com"]),
  suffixHosts: Object.freeze([".roblox.com"]),
  allowedPathPrefixes: Object.freeze(["/communities/"]),
});

export function normalizeMutualCommunityLink(communityId) {
  var normalizedCommunityId = normalizeMutualUserId(communityId);
  if (normalizedCommunityId == null) {
    return null;
  }
  var rawUrl = "https://www.roblox.com/communities/" + normalizedCommunityId + "/group";
  try {
    var parsedUrl = new URL(rawUrl);
    if (hasBlockedUrlScheme(rawUrl, parsedUrl.protocol)) {
      recordUrlProxyProbe(
        "GetMutualGroups",
        "deny",
        rawUrl,
        "blocked_scheme",
        parsedUrl,
        MUTUAL_COMMUNITY_LINK_URL_POLICY
      );
      return null;
    }
    if (!isProxyAllowedHostname(parsedUrl.hostname, MUTUAL_COMMUNITY_LINK_URL_POLICY)) {
      recordUrlProxyProbe(
        "GetMutualGroups",
        "deny",
        rawUrl,
        "blocked_host",
        parsedUrl,
        MUTUAL_COMMUNITY_LINK_URL_POLICY
      );
      return null;
    }
    if (!isProxyAllowedPath(parsedUrl.pathname, MUTUAL_COMMUNITY_LINK_URL_POLICY)) {
      recordUrlProxyProbe(
        "GetMutualGroups",
        "deny",
        rawUrl,
        "blocked_path",
        parsedUrl,
        MUTUAL_COMMUNITY_LINK_URL_POLICY
      );
      return null;
    }
    recordUrlProxyProbe("GetMutualGroups", "allow", rawUrl, "allowed", parsedUrl, MUTUAL_COMMUNITY_LINK_URL_POLICY);
    return parsedUrl.href;
  } catch (e) {
    recordUrlProxyProbe(
      "GetMutualGroups",
      "deny",
      rawUrl,
      "invalid_url",
      null,
      MUTUAL_COMMUNITY_LINK_URL_POLICY
    );
    return null;
  }
}

export async function mutualGroups(userId) {
  try {
    var myId = normalizeMutualUserId(await getStorage("rpUserID"));
    var targetUserId = normalizeMutualUserId(userId);
    if (myId == null || targetUserId == null) {
      return buildMutualReadFailure();
    }
    var communitiesPayload = await Promise.all([
      fetchMutualUserCommunities(myId),
      fetchMutualUserCommunities(targetUserId),
    ]);
    var myCommunities = communitiesPayload[0].data;
    var theirCommunities = communitiesPayload[1].data;

    var myCommunityIds = {};
    for (var myIndex = 0; myIndex < myCommunities.length; myIndex++) {
      var myCommunity = myCommunities[myIndex];
      var myCommunityId = normalizeMutualUserId(
        myCommunity != null && myCommunity.group != null ? myCommunity.group.id : null
      );
      if (myCommunityId != null) {
        myCommunityIds[myCommunityId] = true;
      }
    }

    var mutualCommunityIds = [];
    var mutuals = [];
    for (var theirIndex = 0; theirIndex < theirCommunities.length; theirIndex++) {
      var theirCommunity = theirCommunities[theirIndex];
      var community = theirCommunity != null ? theirCommunity.group : null;
      var communityId = normalizeMutualUserId(community != null ? community.id : null);
      if (communityId == null || myCommunityIds[communityId] !== true) {
        continue;
      }
      var communityName = stripTags(community != null ? community.name : "");
      if (typeof communityName != "string" || communityName.trim().length == 0) {
        communityName = "Community " + communityId;
      }
      var memberCount = parseInt(community != null ? community.memberCount : 0, 10);
      if (!Number.isFinite(memberCount) || memberCount < 0) {
        memberCount = 0;
      }
      var safeCommunityLink =
        normalizeMutualCommunityLink(communityId) ||
        "https://www.roblox.com/communities/" + communityId + "/group";
      mutualCommunityIds.push(communityId);
      mutuals.push({
        id: communityId,
        name: communityName,
        link: safeCommunityLink,
        icon: MUTUAL_ICON_PLACEHOLDER_URL,
        additional: memberCount + " Members",
      });
    }

    var iconMap = await fetchMutualCommunityIconsById(mutualCommunityIds);
    for (var mutualIndex = 0; mutualIndex < mutuals.length; mutualIndex++) {
      var mutualCommunityId = mutualCommunityIds[mutualIndex];
      if (
        mutualCommunityId in iconMap &&
        typeof iconMap[mutualCommunityId] == "string" &&
        iconMap[mutualCommunityId].length > 0
      ) {
        mutuals[mutualIndex].icon = iconMap[mutualCommunityId];
      }
    }

    if (hasMutualListError(communitiesPayload[0]) || hasMutualListError(communitiesPayload[1])) {
      return buildMutualReadFailure();
    }
    return mutuals;
  } catch (e) {
    if (typeof RoProErrorLogger !== "undefined") { RoProErrorLogger.logError({ code: "ERR-EX-5115", operation: "mutual_groups", message: e && e.message ? e.message : String(e), impact: "feature_degraded" }); }
    return buildMutualReadFailure();
  }
}
