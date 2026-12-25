var url_matches = [
	"/sandbox"
];

function verifyPath(matches) {
  return roproApiAdapter.verifyPath(matches);
}

function buildRoProLoader(options) {
  return roproApiAdapter.buildBrandedLoaderHtml(options);
}

if (!verifyPath(url_matches)) throw new Error('RoPro Error: Invalid path!');

var sandboxHTML = `
<div style="margin-top:4px;margin-left:15px;">
		<h1 class="ng-binding ropro-sandbox-title"><span>RoPro Avatar Sandbox</span><img class="ropro-page-heading-logo" src="${chrome.runtime.getURL('/images/ropro_icon_small.png')}" alt="" aria-hidden="true"></h1>
		<div id="upgradeCTA" style="margin-top:20px;float:right;display:none;" class="upgrade-cta catalog-header"> <div style="display:inline-block;margin-right:5px;" class="ng-binding upgradeText">Upgrade to save your outfits!</div>
	<a style="display:inline-block;" class="btn-primary-md ng-binding upgradeButtonText" target="_blank" href="https://ropro.io#plus">Upgrade</a> </div>
	<div style="pointer-events: none;position:relative;display:inline-block;float:left;" id = "maincontent">
		<div style="pointer-events:initial;position:relative;width:970px;z-index:1;" class="sandbox-frame" id="sandboxFrame">
		<iframe class="sandbox-iframe" style="z-index:1;position:absolute;display:block;width:970px;display:none;" id="loaderView" src="https://ropro.io/render/?load"></iframe>
			<iframe class="sandbox-iframe" style="z-index:1;" id="sandboxView" src="https://ropro.io/render/?load"></iframe>
			<span id="fullscreenToggle" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.5'" style="opacity:0.5;position:absolute;bottom:10px;right:10px;z-index:100;width:40px;height:37px;display:none;" class="sandbox-fullscreen-toggle fullscreen toggle-three-dee btn-control btn-control-small ng-binding"><img id="fullscreenImage" src="${chrome.runtime.getURL('/images/fullscreen_0.png')}" style="height:20px;margin:-10px;" onclick=""></span>
			<div style="position: absolute; bottom: 5px; left: 10px; z-index: 100; " class="avatar-type-toggle pill-toggle ng-scope" data-toggle="tooltip" title="" data-original-title="Switch between 2D and 3D rendering in the Avatar Sandbox"> <input type="radio" id="radio-2D" value="2D" checked=true class="ng-pristine ng-untouched ng-valid ng-not-empty" name="17"> <label for="radio-2D">2D</label> <input type="radio" id="radio-3D" value="3D" class="ng-pristine ng-untouched ng-valid ng-not-empty" name="18"> <label for="radio-3D">3D</label> </div>
			<div style="position: absolute; bottom: 5px; left: 90px; z-index: 100; " class="avatar-type-toggle pill-toggle ng-scope" data-toggle="tooltip" title="Switch between classic R6 avatar and more expressive next generation R15 avatar"> <input type="radio" id="radio-R6" value="R6" class="ng-pristine ng-untouched ng-valid ng-not-empty" name="15"> <label for="radio-R6">R6</label> <input type="radio" id="radio-R15" value="R15" class="ng-pristine ng-untouched ng-valid ng-not-empty" name="16"> <label for="radio-R15">R15</label> </div>
			</div>
			<div style="float:left;position:relative;width:277px;" id="wearing">
				<h5 style="padding-bottom:0px;" class="ng-binding"><span class="outfitCostText">Outfit Cost:</span> <span>
					${buildRoProLoader({ id: "outfitCostLoading", style: "margin:-7px;transform: scale(0.6); width: 100px; height: 25px; visibility: initial !important;" })}
					<div id="outfitCostDiv" style="display:none;">
					<img src="${chrome.runtime.getURL('/images/robux_icon.svg')}" style="margin-left:-5px;margin-right:-8px;margin-bottom:2px;transform:scale(0.6);" class="ropro-robux-icon-inline ropro-robux-icon-cost" alt="Robux">
					<span style="font-size:15px;" class="rbx-text-navbar-right text-header" id="outfitCostRobux">
				</span></div></span></h5>
				<h3 style="padding-bottom:0px;" class="ng-binding currentlyWearingText">Currently Wearing</h3>
				<p style="margin-top:-2px;font-size:13px;" class="ng-binding clickAnItemText">Click an item to unequip it.</p>
				<div style="line-height:0px;pointer-events:initial;" id="wearingContainer"></div>
			</div>
			<div style="position:relative;width:277px;" id="backgroundChoice">
			<div style="margin-top:5px;float:left;position:relative;width:277px;height:240px;pointer-events:initial;display:none;" id="roproMerch">
				<h3 style="padding-bottom:0px;" class="ng-binding"><span class="roproMerchText">RoPro Merch</span> </h3>

				<p id="merchSubtitle" style="margin-top:-2px;font-size:13px;" class="ng-binding merchText">Buy four or more shirts/pants to unlock a special "RoPro Donor" profile icon.</p>
				<div id="scrollLeft" style="margin-top: 70px; height: 170px; margin-left: 10px; width: 20px; display: block;" class="scroller prev disabled" role="button" aria-hidden="true"><div class="arrow"><span style="transform:scale(0.8);margin-left:-4px;" class="icon-games-carousel-left"></span></div></div>
				<div style="pointer-events:initial;line-height:0px;margin-top:5px;margin-left:-10px;" id="merchContainer">
				</div>
				<div id="scrollRight" style="margin-top: 70px; height: 170px; margin-right: 18px; width: 20px; display: block;" class="scroller next" role="button" aria-hidden="true"><div style="transform:scale(0.8);margin-right:-9px;" class="arrow"><span class="icon-games-carousel-right"></span></div></div>
			</div>
			<div style="pointer-events:initial;margin-top:10px;float:left;position:relative;width:277px;height:80px;">
				<h3 style="padding-bottom:0px;" class="ng-binding"><span>Advanced Equip</span> </h3>
				<div style="display:flex;gap:6px;align-items:center;">
				<input id="advancedEquipInput" style="border-radius:5px;margin-bottom:0px;margin-top:2px;padding-left:10px;flex:1 1 auto;" class="form-control input-field" placeholder="Enter Item ID" maxlength="50" ng-keypress="" ng-model="">
				<button id="advancedEquipButton" type="button" class="btn-fixed-width btn-growth-sm" style="margin-top:2px;height:38px;min-width:62px;">Equip</button>
				</div>
			</div>
				<!--<h3 style="margin-top:5px;float:left;padding-bottom:0px;" class="ng-binding backgroundText">Background</h3>
				<p style="float:left;margin-top:-2px;font-size:13px;" class="ng-binding chooseBackgroundText">Choose a background below.</p>
				<div style="float:left;pointer-events:initial;" id="backgroundContainer">
				<div><div id="default" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/default_background.png">
				<img src="${chrome.runtime.getURL('/images/checkmark_done.gif')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="sky" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/sky_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="crossroads" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/crossroads_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="roblox_hq" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/roblox_hq_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="trade_hangout" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/trade_hangout_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="playground" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/playground_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="shuttle2" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/shuttle2_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="school" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/school_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="oval_office" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/oval_office_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>
				<div><div id="pirate" style="display:inline-block;width:50px;height:50px;margin:2px;" class="thumbnail-2d-container background-selector"><a style="position:relative;">
				<img class="item-card-thumb-container" style="width:100%;height:100%;" src="https://ropro.io/3dviewer/backgrounds/pirate_background.png">
				<img src="${chrome.runtime.getURL('/images/empty.png')}" class="background-checkmark-image active" style="pointer-events:none;transform:scale(0.4);overflow:visible;width:164px;height:126px;position:absolute;right:-57px;top:-52px;">
				</a>
				</div></div>-->
							<div style="margin-top:5px;float:left;position:relative;width:277px;" id="roproOutfits">
				<!--<h3 style="padding-bottom:0px;" class="ng-binding">RoPro Outfits </h3>
				<p style="margin-top:-2px;font-size:13px;" class="ng-binding">Try on pre-made outfits.</p>
				<div style="pointer-events:initial;" id="premadeOutfitContainer"></div>-->
			</div>
					<div style="pointer-events:initial;margin-top:5px;float:left;position:relative;width:277px;min-height:100px;" id="myOutfits">
						<h3 style="padding-bottom:0px;" class="ng-binding"><span class="myOutfitsText">My Outfits</span> <button id="createOutfitButton" type="button" class="btn-fixed-width-lg btn-growth-lg ropro-sandbox-save-button" style="margin-top:7px;background-color:#0084dd;border:0px;width:60px;font-size:15px;padding:2px;float:right;" data-outfit-state="save">Save</button></h3>
					<div style="display:none;" id="outfitNameGroup" class="outfit-input-group">
					<div class="outfit-name-entry-row">
					<input id="outfitNameInput" style="border-radius:5px;margin-bottom:0px;margin-top:2px;padding-left:10px;" class="form-control input-field outfit-name-input" placeholder="Outfit Name" maxlength="50" ng-keypress="" ng-model="">
					<button id="submitOutfitButton" type="button" class="btn-fixed-width btn-growth-sm ropro-outfit-submit-button">Save</button>
					</div>
					<p style="margin-left:3px;margin-bottom:10px;font-size:12px;" class="ng-binding pressEnterKeyText">Press enter or Save to submit outfit name.
					</p></div>
					<p id="outfitSubtitle" style="margin-top:-2px;font-size:13px;" class="ng-binding nameAndSaveText">Name and save your outfit.</p>
					<div style="pointer-events:initial;line-height:0px;" id="outfitContainer"></div>
				</div>
				</div>
			</div>
	</div>
	<div class="catalog-tabs" style="float:right;" id="catalogcontent">
		<a index="1" data-tab-key="Accessories" style="font-size:13px;" class="catalog-tab active">All</a>
		<a index="2" data-tab-key="Limiteds" style="font-size:13px;" class="catalog-tab">Limiteds</a>
		<a index="4" data-tab-key="Faces" style="font-size:13px;" class="catalog-tab">Faces</a>
		<a index="5" data-tab-key="Layered" style="font-size:13px;" class="catalog-tab">Layered</a>
		<a index="5" data-tab-key="Classic" style="font-size:13px;" class="catalog-tab">Classic</a>
	</div>
	<div id="Accessories">
	</div>
	<div id="Limiteds">
	</div>
	<div id="Faces">
	</div>
	<div id="Layered">
	</div>
	<div id="Classic">
	</div>
</div>
`
