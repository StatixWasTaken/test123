var url_matches = [
	"/my/avatar*"
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
  return roproApiAdapter.buildBrandedLoaderHtml(options);
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var fetchAvatar = document.createElement('script');
fetchAvatar.src = chrome.runtime.getURL('/js/page/fetchAvatar.js');
(document.head||document.documentElement).appendChild(fetchAvatar);
fetchAvatar.onload = function() {
    fetchAvatar.remove();
}

var avatarObserverRefreshTimer = null
var avatarObserverRefreshDebounceMs = 400

document.addEventListener('ropro-avatar-state-changed', function() {
	if (avatarObserverRefreshTimer != null) {
		clearTimeout(avatarObserverRefreshTimer)
	}
	avatarObserverRefreshTimer = setTimeout(function() {
		avatarObserverRefreshTimer = null
		if (typeof loadCurrentlyWearing === 'function') {
			loadCurrentlyWearing()
		}
	}, avatarObserverRefreshDebounceMs)
})

var wearingHTML = `<div style="float:left;position:relative;width:277px;margin-bottom:20px;" class="ropro-avatar-menu" id="wearing">
<h5 style="padding-bottom:0px;" class="ng-binding"><span class="outfitCostText">Outfit Cost:</span> <span>
	${buildRoProLoader({ id: "outfitCostLoading", style: "margin:-7px;transform: scale(0.6); width: 100px; height: 25px; position:relative; top:2px; visibility: initial !important;" })}
	<div id="outfitCostDiv" style="display:none;">
	<span style="margin-left:-5px;margin-right:-8px;margin-bottom:2px;transform: scale(0.6);" id="nav-robux" class="icon-robux-28x28 roblox-popover-close"></span>
	<span style="font-size:15px;" class="rbx-text-navbar-right text-header" id="outfitCostRobux">
</span></div></span>
</h5>
<h3 style="padding-bottom:0px;" class="ng-binding currentlyWearingText">Currently Wearing</h3>
<p style="margin-top:-2px;font-size:13px;display:inline-block;" class="ng-binding clickAnItemText">Click the red X to unequip items.</p>
<div id="avatarActionRow" style="display:flex;align-items:center;gap:6px;margin-top:2px;margin-bottom:4px;">
	<button type="button" id="redrawAvatar" class="ropro-avatar-action-btn ropro-avatar-redraw-btn" title="Force Roblox avatar thumbnail redraw">Redraw Avatar</button>
</div>
<div style="line-height:0px;pointer-events:initial;margin-top:5px;" id="wearingContainer"><span>
	${buildRoProLoader({ id: "outfitCostLoading", style: "margin:0px;transform: scale(0.8); width: 100px; height: 25px; position:relative; top:2px; visibility: initial !important;" })}
	<div id="outfitCostDiv" style="display:none;">
	<span style="margin-left:-5px;margin-right:-8px;margin-bottom:2px;transform: scale(0.6);" id="nav-robux" class="icon-robux-28x28 roblox-popover-close"></span>
	<span style="font-size:15px;" class="rbx-text-navbar-right text-header" id="outfitCostRobux">
</span></div></span></div>
<h3 style="padding-bottom:0px;margin-top:10px;position:relative;" class="ng-binding bodySelectorText">Body Selector <div style="position: absolute; top: 7px; right: 53px; z-index: 100;border-radius:0px;background:none;transform:scale(0.8);" class="avatar-type-toggle pill-toggle ng-scope" data-toggle="tooltip" title="Switch between classic R6 avatar and more expressive next generation R15 avatar"> <input type="radio" value="R6" onclick="document.getElementsByClassName('ropro-R6-label')[0].classList.add('ropro-active-radio');document.getElementsByClassName('ropro-R15-label')[0].classList.remove('ropro-active-radio');" class="ng-pristine ng-untouched ng-valid ng-not-empty" name="15"> <label onclick="document.getElementsByClassName('ropro-R6-label')[0].classList.add('ropro-active-radio');document.getElementsByClassName('ropro-R15-label')[0].classList.remove('ropro-active-radio');" class="ropro-R6-label" for="radio-R6">R6</label> <input type="radio" onclick="document.getElementsByClassName('ropro-R6-label')[0].classList.remove('ropro-active-radio');document.getElementsByClassName('ropro-R15-label')[0].classList.add('ropro-active-radio');" value="R15" class="ng-pristine ng-untouched ng-valid ng-not-empty" name="16"> <label onclick="document.getElementsByClassName('ropro-R6-label')[0].classList.remove('ropro-active-radio');document.getElementsByClassName('ropro-R15-label')[0].classList.add('ropro-active-radio');" class="ropro-R15-label" for="radio-R15">R15</label> </div><p id="defaultScales" style="position:absolute;right:17px;font-size:9px;display:inline-block;cursor:pointer;top:13px;font-weight:bold;" class="ng-binding clickAnItemText">Default</p><div></div>
</h3>
<div style="line-height:0px;pointer-events:initial;height:150px;width:275px;background-color:#1A1B1C;margin-top:5px;padding:5px;border-radius:15px;overflow:hidden;position:relative;" id="bodySelectorContainer"><div id="bodyColorContainer" style="float:left;transform:scaleX(0.8) scaleY(0.8);background-color:initial;padding:17px;margin:-17px;margin-top:-12px;border-radius:20px;margin-left:-7px;position:absolute;top:7px;left:0px;"><div style="width: 25px; height: 25px; margin-left: 37.5px; cursor: pointer; background-color: initial;" id="roproHeadColor"></div><div style="width: 25px; height: 50px; margin-left: 0px; margin-top: 2px; float: left; cursor: pointer; background-color: initial;" id="roproLeftArmColor"></div><div style="width: 46px; height: 50px; margin-left: 2px; margin-top: 2px; float: left; cursor: pointer; background-color: initial;" id="roproTorsoColor"></div><div style="width: 25px; height: 50px; margin-left: 2px; margin-top: 2px; float: left; cursor: pointer; background-color: initial;" id="roproRightArmColor"></div><br><div style="width: 22px; height: 50px; margin-left: 27px; margin-top: 2px; float: left; cursor: pointer; background-color: initial;" id="roproLeftLegColor"></div><div style="width: 22px; height: 50px; margin-left: 2px; margin-top: 2px; float: left; cursor: pointer; background-color: initial;" id="roproRightLegColor"></div></div><div id="bodyStyleBox" style="width:150px;float:right;position:absolute;top:16px;left:105px;"><img id="bodyStyleSelector" draggable="false" style="position:absolute;height:20px;top:88px;left:64.5px;cursor:pointer;-webkit-user-drag:none;user-select:none;display:none;" src="${chrome.runtime.getURL('/images/ropro_icon.png')}"><img draggable="false" style="pointer-events:none;-webkit-user-drag:none;user-select:none;" src="${chrome.runtime.getURL('/images/body_selector.svg')}"></div><div id="bodySizeBox" style="width:130px;float:right;margin-top:0px;position:absolute;top:5px;left:265px;"><img id="bodySizeSelector" draggable="false" style="position:absolute;height:20px;top:38.875px;left:104.5px;cursor:pointer;-webkit-user-drag:none;user-select:none;display:none;" src="${chrome.runtime.getURL('/images/ropro_icon.png')}"><img draggable="false" style="pointer-events:none;-webkit-user-drag:none;user-select:none;" src="${chrome.runtime.getURL('/images/body_size.svg')}"></div><div class="head-slider" id="headSizeBox" style="width:110px;float:right;margin-top:0px;position:absolute;top:25px;left:405px;"><img style="pointer-events: none; height: 80px; margin-left: 20px; transform: scale(1);" src="${chrome.runtime.getURL('/images/head_light.png')}" id="headSizeImage"><input type="range" oninput="document.getElementById('headSizeImage').style.transform='scale('+(0.9+this.value/50)+')';this.classList.remove('pr100');this.classList.remove('pr80');this.classList.remove('pr60');this.classList.remove('pr40');this.classList.remove('pr20');this.classList.remove('pr0');this.classList.add('pr' + (this.value * 20));" class="pr100" id="headSlider" step="1" min="0" max="5" value="5"></div><div id="bodyAdjustmentLockedMessage" class="ropro-body-adjustment-lock-message" aria-hidden="true">Body adjustment is only available in R15.</div></div>
</div>`

var wearing = []
var wearingCostDict = {}
var wearingInfoDict = {}
var scales = null
var scalesDetails = {height: -1, width: -1, proportion: -1, bodyType: -1, head: -1}
var rules = null
var mouseHeldBodySize = false
var mouseHeldBodyStyle = false
var bodySizeX = 0
var bodySizeY = 0
var bodySizeOffsetX = 55
var bodySizeOffsetY = 62.5
var bodyStyleX = 0
var bodyStyleY = 0
var wearingAssetPayload = []
var wearingAssetsDetails = []
var wearAssetsRequestInFlight = false
var wearAssetsLastCompletedAt = 0
var queuedWearAssetsPayload = null
var wearPayloadHydrationPromise = null
var wearPayloadStateInitialized = false
var scaleRequestInFlight = false
var pendingScalePayload = null
var avatarTypeRequestInFlight = false
var currentPlayerAvatarType = "R15"
var avatarMountSelectors = [".avatar-back", "[avatar-back]", "#avatar-react-container .left-wrapper", "[avatar-base]"]
var layeredClothingOrderByTypeName = {
	"TShirtAccessory": 7,
	"ShirtAccessory": 7,
	"SweaterAccessory": 7,
	"JacketAccessory": 10,
	"PantsAccessory": 4,
	"ShortsAccessory": 5,
	"DressSkirtAccessory": 6,
	"LeftShoeAccessory": 3,
	"RightShoeAccessory": 3
}
var thumbnailFallbackUrl = chrome.runtime.getURL('/images/empty.png')
var thumbnailKnownFallbackToken = "5d30ea2e004abe68a2db3b0d19fff763"
var avatarRedrawTimer = null
var avatarRedrawLastAt = 0
var avatarRedrawMinIntervalMs = 30000
var avatarRedrawPending = false
var avatarRedrawInProgress = false
var avatarRedrawInProgressAttemptId = 0
var avatarRedrawAttemptCounter = 0
var avatarRedrawCooldownEndsAt = 0
var avatarRedrawCooldownTimer = null
var avatarExternalSyncTimer = null

