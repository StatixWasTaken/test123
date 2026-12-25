
import { getStorage, setStorage, normalizeVerificationDictionary, normalizeVerificationUserId, normalizeVerificationToken } from './storage.js';
import { normalizeRoProInteger } from './normalization.js';
import { executeRoProApiOperation, isRoProApiError } from './apiOperations.js';
import { getCurrentAuthenticatedUserId } from './auth.js';

export async function loadGlobalTheme() {
  var myId = await getStorage("rpUserID");
  var numericMyId = normalizeRoProInteger(myId, { min: 1 });
  if (numericMyId == null) {
    return;
  }
  var data = await executeRoProApiOperation("ropro_get_profile_theme", {
    userId: numericMyId,
  });
  if (!isRoProApiError(data) && data != null && typeof data === "object") {
    if (typeof data.theme === "string" && data.theme.length > 0) {
      await setStorage("globalTheme", data.theme);
    } else {
      await setStorage("globalTheme", "");
    }
  }
}

export function verifyUser(emoji_verification_code) {
  return new Promise((resolve) => {
    async function doVerify(resolve) {
      try {
        executeRoProApiOperation("ropro_ingame_verification", {
          emojiVerificationCode: emoji_verification_code,
        })
          .then(async (data) => {
            if (isRoProApiError(data) || data == null || typeof data !== "object") {
              throw new Error("Failed to verify user");
            }
            var verificationToken = normalizeVerificationToken(data.token);
            var myId = normalizeVerificationUserId(await getStorage("rpUserID"));
            var verifiedUserId = normalizeVerificationUserId(data.userid);
            if (verifiedUserId == null) {
              verifiedUserId = normalizeVerificationUserId(data.userId);
            }
            if (verifiedUserId == null) {
              verifiedUserId = normalizeVerificationUserId(data.UserId);
            }
            if (verifiedUserId == null) {
              verifiedUserId = normalizeVerificationUserId(data.id);
            }
            if (verifiedUserId == null) {
              verifiedUserId = normalizeVerificationUserId(data.user_id);
            }
            var verificationUserId =
              verifiedUserId != null ? verifiedUserId : myId;

            if (
              verificationToken != null &&
              verificationToken.length > 0 &&
              verificationUserId != null
            ) {
              var cookieUserId = normalizeVerificationUserId(
                await getCurrentAuthenticatedUserId({forceRefresh: true, noStorageFallback: true})
              );
              if (cookieUserId == null) {
                if (typeof RoProErrorLogger !== "undefined") {
                  RoProErrorLogger.logError({
                    code: "ERR-EX-5044",
                    operation: "verifyUser",
                    message: "verification_account_mismatch: cookie identity unavailable",
                    impact: "feature_degraded"
                  });
                }
                resolve(null);
                return;
              }
              if (verificationUserId !== cookieUserId) {
                if (typeof RoProErrorLogger !== "undefined") {
                  RoProErrorLogger.logError({
                    code: "ERR-EX-5044",
                    operation: "verifyUser",
                    message: "verification_account_mismatch: code userid (" + verificationUserId + ") does not match cookie userid (" + cookieUserId + ")",
                    impact: "feature_degraded"
                  });
                }
                resolve(null);
                return;
              }
              var verificationDictPost = normalizeVerificationDictionary(await getStorage("userVerification"));
              if (verificationDictPost == null) {
                verificationDictPost = {};
              }
              var myIdPost = normalizeVerificationUserId(await getStorage("rpUserID"));
              if (myIdPost !== verificationUserId) {
                await setStorage("rpUserID", verificationUserId);
              }
              verificationDictPost[verificationUserId] = verificationToken;
              await setStorage("userVerification", verificationDictPost);
              loadGlobalTheme();
              resolve("success");
            } else {
              resolve(null);
            }
          })
          .catch(function (r) {
            if (typeof RoProErrorLogger !== "undefined") {
              RoProErrorLogger.logError({ code: "ERR-EX-5043", operation: "verifyUser", message: "User verification API call failed: " + (r && r.message ? r.message : "unknown"), impact: "feature_degraded" });
            }
            resolve(null);
          });
      } catch (e) {
        if (typeof RoProErrorLogger !== "undefined") {
          RoProErrorLogger.logError({ code: "ERR-EX-5101", operation: "verify_user_theme", message: e && e.message ? e.message : String(e), impact: "feature_degraded" });
        }
        resolve(null);
      }
    }
    doVerify(resolve);
  });
}
