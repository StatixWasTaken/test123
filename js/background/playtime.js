import { getStorage, getLocalStorage, setLocalStorage } from './storage.js';
import { loadSettings } from './featureGating.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';

var ROPRO_PLAYTIME_FLUSH_CAP_MIN = 6000;

var roproPlaytimeInFlight = false;

async function flushOnePlaytime(placeId, universeId, minutes, idem) {
  return await executeRoProApiOperation("ropro_post_time_played", {
    gameId: placeId,
    universeId: universeId,
    minutes: minutes,
    idem: idem,
  });
}

async function drainPendingCounter(timePlayed, universeIdKey, placeId) {
  while (
    timePlayed[universeIdKey] != null &&
    timePlayed[universeIdKey][0] > 0
  ) {
    var entry = timePlayed[universeIdKey];
    var pending = entry[0];
    var stamped = false;
    if (!entry[4]) {
      entry[4] = crypto.randomUUID();
      stamped = true;
    }
    if (entry[5] == null) {
      entry[5] = Math.min(pending, ROPRO_PLAYTIME_FLUSH_CAP_MIN);
      stamped = true;
    }
    if (stamped) {
      await setLocalStorage("timePlayed", timePlayed);
    }
    var idem = entry[4];
    var slice = entry[5];
    var result = await flushOnePlaytime(
      placeId,
      Number(universeIdKey),
      slice,
      idem
    );
    if (isRoProApiError(result)) {
      return;
    }
    if (pending - slice <= 0) {
      delete timePlayed[universeIdKey];
    } else {
      timePlayed[universeIdKey] = [pending - slice, new Date().getTime(), true, placeId, null, null];
    }
    await setLocalStorage("timePlayed", timePlayed);
  }
}

export async function getTimePlayed() {
  if (roproPlaytimeInFlight) {
    return;
  }
  roproPlaytimeInFlight = true;
  try {
    return await getTimePlayedInner();
  } finally {
    roproPlaytimeInFlight = false;
  }
}

async function getTimePlayedInner() {
  var playtimeTracking = await loadSettings("playtimeTracking");
  var mostRecentServer = await loadSettings("mostRecentServer");
  if (playtimeTracking || mostRecentServer) {
    var userID = await getStorage("rpUserID");
    if (playtimeTracking) {
      var timePlayed = await getLocalStorage("timePlayed");
      if (typeof timePlayed == "undefined") {
        timePlayed = {};
        setLocalStorage("timePlayed", timePlayed);
      }
    }
    if (mostRecentServer) {
      var mostRecentServers = await getLocalStorage("mostRecentServers");
      if (typeof mostRecentServers == "undefined") {
        mostRecentServers = {};
        setLocalStorage("mostRecentServers", mostRecentServers);
      }
    }
    return fetch("https://presence.roblox.com/v1/presence/users", {
      method: "POST",
      body: JSON.stringify({ userIds: [userID] }),
    })
      .then((response) => response.json())
      .then(async (data) => {
        var presence = data.userPresences[0];
        var placeId = presence.placeId;
        var universeId = presence.universeId;
        var inGame =
          placeId != null &&
          universeId != null &&
          presence.userPresenceType != 3;

        if (playtimeTracking) {
          if (inGame) {
            if (universeId in timePlayed) {
              timePlayed[universeId] = [
                timePlayed[universeId][0] + 1,
                new Date().getTime(),
                true,
                placeId,
                timePlayed[universeId][4],
                timePlayed[universeId][5],
              ];
            } else {
              timePlayed[universeId] = [1, new Date().getTime(), true, placeId];
            }

            if (timePlayed[universeId][0] >= 10) {
              await drainPendingCounter(
                timePlayed,
                String(universeId),
                placeId
              );
            }

            for (var otherUid in timePlayed) {
              if (
                otherUid !== String(universeId) &&
                timePlayed[otherUid] != null &&
                timePlayed[otherUid][0] > 0
              ) {
                await drainPendingCounter(
                  timePlayed,
                  otherUid,
                  timePlayed[otherUid][3] != null
                    ? timePlayed[otherUid][3]
                    : Number(otherUid)
                );
              }
            }
          } else {
            for (var pendingUid in timePlayed) {
              if (
                timePlayed[pendingUid] != null &&
                timePlayed[pendingUid][0] > 0
              ) {
                await drainPendingCounter(
                  timePlayed,
                  pendingUid,
                  timePlayed[pendingUid][3] != null
                    ? timePlayed[pendingUid][3]
                    : Number(pendingUid)
                );
              }
            }
          }
          setLocalStorage("timePlayed", timePlayed);
        }

        if (mostRecentServer && inGame) {
          var gameId = presence.gameId;
          if (gameId != null) {
            mostRecentServers[universeId] = [
              placeId,
              gameId,
              userID,
              new Date().getTime(),
            ];
            setLocalStorage("mostRecentServers", mostRecentServers);
          }
        }
      })
      .catch(function (e) {
        console.warn("getTimePlayed presence fetch failed:", e && e.message ? e.message : e);
      });
  }
}
