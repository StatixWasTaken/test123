var _tOpt = function(key, fallback, vars) { return (typeof I18n !== 'undefined' && I18n.t) ? I18n.t(key, vars) : fallback; };

var settings = {}
var doneLoading = false
var hydratingSettings = false
var userTouchedSettings = new Set()
var discordNameLoaded = false
var settingsPersistPromise = Promise.resolve()
var settingsPersistQueued = false

function updateGlobalTheme() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "UpdateGlobalTheme"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSetting(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSetting", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSettingValidity(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSettingValidity", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function fetchSettingValidityInfo(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetSettingValidityInfo", setting: setting}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function loadPlayerThumbnails(userIds) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "GetURL", url:"https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + userIds.join() + "&size=420x420&format=Png&isCircular=false"}, 
			function(data) {
				if (data == null || !Array.isArray(data.data)) {
					resolve()
					return
				}
				for (var i = 0; i < data.data.length; i++) {
					var thumbnail = data.data[i]
					var safeImageUrl = thumbnail == null ? null : roproApiAdapter.getSafeImageUrl(thumbnail.imageUrl)
					if (safeImageUrl != null) {
						$('.ropro-player-thumbnail-' + parseInt(thumbnail.targetId, 10)).attr("src", safeImageUrl)
					}
				}
				resolve()
			}
		)
	})
}

function fetchFreeTrialTime() {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_free_trial_time", {}, function(data){
			resolve(data);
		})
	})
}

function syncSettings(setting) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "SyncSettings"}, 
			function(data) {
				resolve(data);
			}
		)
	})
}

function setStorage(key, value) {
	return new Promise((resolve, reject) => {
		chrome.storage.sync.set({[key]: value}, function(){
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message))
				return
			}
			resolve()
		})
	})
}

function setLocalStorage(key, value) {
	return new Promise((resolve) => {
	  chrome.storage.local.set({ [key]: value }, function () {
		resolve();
	  });
	});
}

function checkVerification() {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "CheckVerification"}, 
			function(data) {
				resolve(data)
			}
		)
	})
}

function doVerification(code) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "HandleUserVerification", verification_code: code},
			function(data) {
				if (chrome.runtime.lastError) {
					console.error("HandleUserVerification failed:", chrome.runtime.lastError.message);
					resolve(false);
					return;
				}
				resolve(data)
			}
		)
	})
}

var roproVerificationModalBound = false
var roproVerifyRedirectInFlight = false;

function roproVerificationModal() {
    if (roproVerifyRedirectInFlight) return;
    roproVerifyRedirectInFlight = true;

    chrome.tabs.getCurrent(function(tab) {
        if (!tab) {
            try {
                chrome.tabs.create({ url: chrome.runtime.getURL('options.html#verify') });
            } catch (e) {
                if (typeof RoProErrorLogger !== "undefined") {
                    RoProErrorLogger.logError({
                        code: "ERR-EX-5045",
                        operation: "roproVerificationModal_popup_detect",
                        message: "chrome.tabs.create threw during popup→tab redirect: " + (e && e.message ? e.message : String(e)),
                        impact: "feature_degraded"
                    });
                }
                roproVerifyRedirectInFlight = false;
                return;
            }
            try { window.close(); } catch (_) {}
            return;
        }
        roproVerifyRedirectInFlight = false;

        if (!roproVerificationModalBound) {
            roproVerificationModalBound = true;
            $('.ropro-verification-modal-ingame-button').on('click', function(){
                RoProBreadcrumb.log('interaction', 'click', {
                    feature: 'verification',
                    element: 'verification_ingame_button',
                    tag: 'BUTTON',
                    text: 'Verify In-Game',
                    page: location.pathname
                });
                $('.ropro-verification-modal-start').hide();
                $('.ropro_verification_modal').css('width', '500px');
                $('.ropro-verification-modal').css('height', '340px');
                $('.ropro-verification-modal-ingame').show();
            });
            $('.ropro-code-entry').on('input', handleVerificationInput);
            $('.ropro-code-entry').on('keydown', handleVerificationKeystroke);
        }
        $('.ropro-ingame-verification-message').text('');
        $('.ropro-code-entry').val('');
        $('.ropro_verification_modal').css('width', '350px');
        $('.ropro-verification-modal').css('height', '220px');
        $('.ropro-verification-modal-start').show();
        $('.ropro-verification-modal-ingame').hide();
        $('.ropro_verification_modal').modal('show');
    });
}

async function codeFinished() {
    const code = Array.from(document.getElementsByClassName("ropro-code-entry"))
        .map((element) => element.value)
        .filter((i) => i.match(/([\uD800-\uDBFF][\uDC00-\uDFFF])/));
    if (code.length == 9) {
        $('.ropro-ingame-verification-message').text(_tOpt('options.verification.verifyingCode', 'Verifying code...'));
        verificationResult = await doVerification(code.join(""));
        if (verificationResult == true) {
            $('.ropro-ingame-verification-message').text(_tOpt('options.verification.success', 'Verification successful! Reloading...'));
            setTimeout(function () {
                location.reload();
            }, 1000);
        } else {
            $('.ropro-ingame-verification-message').text(_tOpt('options.verification.failed', "Verification failed. Make sure you're signed into the same Roblox account in your browser and your Roblox desktop app, then try again."));
            setTimeout(function () {
                $('.ropro-ingame-verification-message').text('');
            }, 5000);
        }
    }
}

function handleVerificationKeystroke(e) {
    if (e.key === "Backspace" || e.key === "Delete" || e.key === "ArrowLeft") {
      if (e.target.getAttribute("data-previous") !== "none") {
        document.getElementById(e.target.getAttribute("data-previous")).focus();
        document
          .getElementById(e.target.getAttribute("data-previous"))
          .select();
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        e.target.value = "";
        e.stopPropagation();
        e.preventDefault();
        $('.ropro-ingame-verification-message').text('');
      }
    } else if (
      e.key === "ArrowRight" ||
      e.key === "Enter" ||
      e.key === "Space"
    ) {
      if (e.target.getAttribute("data-next") !== "none") {
        document.getElementById(e.target.getAttribute("data-next")).focus();
        document.getElementById(e.target.getAttribute("data-next")).select();
      }
    }
  }


function handleVerificationInput(e) {
    const input = e.target.value
        .split(/([\uD800-\uDBFF][\uDC00-\uDFFF])/)
        .filter((i) => i.match(/([\uD800-\uDBFF][\uDC00-\uDFFF])/));
    if (input.length == 1) {
        e.target.value = input[0];
        if (e.target.getAttribute("data-next") !== "none") {
            setTimeout(function () {
                document.getElementById(e.target.getAttribute("data-next")).focus();
            }, 1);
        } else {
            codeFinished();
        }
    } else if (input.length > 1) {
        if (e?.inputType == "insertFromPaste" || e?.originalEvent?.inputType == "insertFromPaste") {
            e.target.value = input[0];
            input.shift();
            let next = document.getElementById(e.target.getAttribute("data-next"));
            while (input.length >= 1 && next) {
                next.focus();
                next.value = input[0];
                input.shift();
                if (next.getAttribute("data-next") != "none") {
                    next = document.getElementById(next.getAttribute("data-next"));
                } else {
                    next = null;
                }
            }
            if (!next) {
                codeFinished();
            }
        } else {
            e.target.value = input.pop();
            if (e.target.getAttribute("data-next") == "none") {
                codeFinished();
            }
        }
    } else if (input.length == 0) {
        e.target.value = "";
        $('.ropro-ingame-verification-message').text(_tOpt('options.verification.emojisOnly', 'Code can only contain emojis.'));
        setTimeout(function () {
            $('.ropro-ingame-verification-message').text('');
        }, 5000);
    }
}

