function normalizeBodyColor3Hex(value) {
	if (typeof value !== "string") {
		return undefined
	}
	var hexMatch = value.trim().match(/^#?([0-9a-fA-F]{6})$/)
	if (hexMatch == null) {
		return undefined
	}
	return "#" + hexMatch[1].toUpperCase()
}

function checkCharacterType() {
	inputs = document.getElementsByClassName('avatar-type-toggle')[0].getElementsByTagName('input')
	for (i = 0; i < inputs.length; i++) {
		if (inputs[i].checked == true) {
			if (i == 0) {
				document.getElementsByClassName('left-wrapper')[0].getElementsByClassName('scale-container')[0].style.display = "none"
			} else {
				document.getElementsByClassName('left-wrapper')[0].getElementsByClassName('scale-container')[0].style.display = "block"
			}
		}
	}
}

function upgradeModal() {
    var modal = createUpgradeModal()
    if (modal != null) {
        modal.style.display = "block"
    }
}

async function addOutfitSwapper() {
	var costumeActionButton = document.querySelector('#costumes button.btn-float-right') || document.querySelector('#costumes button')
	if (costumeActionButton == null || costumeActionButton.parentNode == null) {
		console.warn("RoPro: costume action button not found, Outfit Swapper not added")
		return
	}
	div = document.createElement('div')
	outfitRandomizerButtonHTML = `<button id="outfitRandomizerButton" style="margin-right:150px;" ng-if="selectedMenu.name !== 'PresetCostumes'" ng-type="button" class="btn-secondary-xs btn-float-right ng-binding ng-scope" ng-click="createOutfitClicked()"> <img class="outfit-randomizer-icon" style="width:15px;margin-top:-12px;margin-bottom:-10px;margin-right:4px;" src="${chrome.runtime.getURL('/images/random_game.svg')}">Outfit Swapper </button>`
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; only interpolation is chrome.runtime.getURL
	div.innerHTML = outfitRandomizerButtonHTML
	button = div.childNodes[0]
	costumeActionButton.parentNode.appendChild(button)
	button.addEventListener('click', function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'avatarEditorChanges',
			element: 'outfit_swapper_button',
			tag: 'BUTTON',
			text: 'Outfit Swapper',
			page: location.pathname
		});
		upgradeModal()
	})
}

function updateCurrentlyWearing() {
	var wearingContainer = document.getElementById('wearingContainer')
	if (wearingContainer == null) {
		return
	}
	wearingContainer.innerHTML = ""
	for (var i = 0; i < wearing.length; i++) {
		var item = parseInt(stripTags(wearing[i].toString()))
		if (!Number.isFinite(item) || item <= 0) {
			continue
		}
		var div = document.createElement("div")
		var itemName = typeof wearingInfoDict[item] == "string" && wearingInfoDict[item].length > 0
			? stripTags(wearingInfoDict[item])
			: 'Loading...'
		var hasKnownCost = Object.prototype.hasOwnProperty.call(wearingCostDict, item)
		var itemCostDisplay = "..."
		if (hasKnownCost) {
			if (wearingCostDict[item] == null) {
				itemCostDisplay = "Offsale"
			} else {
				itemCostDisplay = addCommas(parseInt(wearingCostDict[item]))
			}
		}
		// eslint-disable-next-line no-unsanitized/property -- all interpolations sanitized: item via parseInt, itemName via stripTags, itemCostDisplay via addCommas/parseInt, chrome.runtime.getURL for images
		div.innerHTML += `<div class="wearing-name input-group input-field"><div class="wearing-item-link-row"><span class="wearing-item-link wearing-${item}">${itemName}</span></div>
			<div class="wearing-item-cost">
			<span style="margin-left:-5px;margin-right:-8px;margin-bottom:0px;transform: scale(0.4);" id="nav-robux" class="icon-robux-28x28 roblox-popover-close"></span>
			<span style="font-size:12px;" class="rbx-text-navbar-right text-header wearing-robux-${item}">${itemCostDisplay}</span></div>
			</div>
				<div class="wearing-delete"><button type="button" class="ropro-outfit-delete-button ropro-wearing-delete-button" data-itemid="${item}" aria-label="Unequip item">X</button></div>
				<div style="display:inline-block;width:50px;height:50px;" class="thumbnail-2d-container wearing-card">
				<img itemid="${item}" class="item-card-thumb-container ${item} ropro-image-${parseInt(item)}" style="width:100%;height:100%;" src="${chrome.runtime.getURL('/images/empty.png')}">
				</div>`
			div.setAttribute("class", "wearing-div")
			wearingContainer.appendChild(div)
			var wearingDeleteButton = div.getElementsByClassName('ropro-wearing-delete-button')[0]
			if (wearingDeleteButton != null) {
				wearingDeleteButton.addEventListener('click', function(event) {
					if (event != null) {
						event.preventDefault()
						event.stopPropagation()
					}
					var itemID = parseInt(this.getAttribute('data-itemid'))
					if (Number.isFinite(itemID) && itemID > 0) {
						unequipItem(itemID)
					}
				})
			}
			setAssetThumbnail(item)
		}
	if (quickEquipPublicEnabled) {
		var div = document.createElement('div')
		// eslint-disable-next-line no-unsanitized/property -- literal HTML template; only interpolation is chrome.runtime.getURL
		div.innerHTML += `<div class="wearing-div"><div style="height:25px!important;margin-top:15px;z-index:1000;" class="wearing-name input-group input-field"><a style="font-size:13px;font-weight:bold;"><img src="${chrome.runtime.getURL('/images/ropro_logo_small.png')}" style="height:18px;margin-top:-2px;filter: drop-shadow(rgb(57,59,61) 2px 2px 1px);"> Quick Equip</a>
	<br>
	</div>
	<div style="display:inline-block;width:50px;height:50px;" class="thumbnail-2d-container wearing-card">
	<a><img class="item-card-thumb-container" style="width:100%;height:100%;filter:invert(0.7);" src="${chrome.runtime.getURL('/images/quick_add.png')}">
	</a></div></div>`
		div.setAttribute("class", "wearing-div")
		div.addEventListener('click', function() {
			addQuickEquipModal()
		})
		wearingContainer.appendChild(div)
	}
	syncAvatarLeftPaneHeight()
}

var assetDetailsCache = {}

async function calculateCost(assetId) {
	var outfitCostLoadingNode = document.getElementById("outfitCostLoading")
	var outfitCostDivNode = document.getElementById("outfitCostDiv")
	var outfitCostRobuxNode = document.getElementById("outfitCostRobux")
	if (outfitCostLoadingNode != null) {
		outfitCostLoadingNode.style.display = "inline-block"
	}
	if (outfitCostDivNode != null) {
		outfitCostDivNode.style.display = "none"
	}
	if (assetId != -1) {
		var assetDetails = null
		if (assetId in assetDetailsCache) {
			assetDetails = assetDetailsCache[assetId]
		} else {
			assetDetails = await fetchAssetDetails(assetId)
			if (assetDetails != null && typeof assetDetails == "object") {
				assetDetailsCache[assetId] = assetDetails
			}
		}
		if (assetDetails == null || typeof assetDetails != "object") {
			delete wearingCostDict[assetId]
			$(".wearing-robux-" + assetId).text("—")
		} else {
			$(".wearing-" + assetId).text(stripTags(assetDetails.name))
			wearingInfoDict[assetId] = stripTags(assetDetails.name)
			if (isAvatarCatalogItemOffsale(assetDetails)) {
				wearingCostDict[assetId] = null
				$(".wearing-robux-" + assetId).text('Offsale')
			} else if (assetDetails.hasOwnProperty('lowestPrice')) {
				if (assetDetails.lowestPrice != null) {
					wearingCostDict[assetId] = assetDetails.lowestPrice
					$(".wearing-robux-" + assetId).text(addCommas(assetDetails.lowestPrice))
				} else {
					wearingCostDict[assetId] = null
					$(".wearing-robux-" + assetId).text('Offsale')
				}
			} else {
				if (assetDetails.price != null) {
					wearingCostDict[assetId] = assetDetails.price
					$(".wearing-robux-" + assetId).text(addCommas(assetDetails.price))
				} else {
					wearingCostDict[assetId] = null
					$(".wearing-robux-" + assetId).text('Offsale')
				}
			}
		}
	}
	var cost = totalOutfitCost()
	var costString = ""
	if (cost[1] == 0) {
		costString = addCommas(parseInt(cost[0]))
	} else {
		costString = addCommas(parseInt(cost[0])) + "<b style='font-size:10px;'> + " + parseInt(cost[1]) + " offsale</b>"
	}
	if (outfitCostRobuxNode != null) {
		if (cost[1] == 0) {
			outfitCostRobuxNode.textContent = costString
		} else {
			outfitCostRobuxNode.textContent = ""
			var baseCostNode = document.createTextNode(addCommas(parseInt(cost[0])))
			var offsaleNode = document.createElement("b")
			offsaleNode.style.fontSize = "10px"
			offsaleNode.textContent = " + " + parseInt(cost[1]) + " offsale"
			outfitCostRobuxNode.appendChild(baseCostNode)
			outfitCostRobuxNode.appendChild(offsaleNode)
		}
	}
	if (outfitCostLoadingNode != null) {
		outfitCostLoadingNode.style.display = "none"
	}
	if (outfitCostDivNode != null) {
		outfitCostDivNode.style.display = "inline-block"
	}
}

function selectBodyPart(type) {
	var bodyColors = document.getElementById('bodyColors')
	if (bodyColors == null) {
		return
	}
	var advancedLinks = bodyColors.getElementsByClassName('advanced-link')
	if (advancedLinks.length == 0) {
		return
	}
	advancedLinks[0].click()
	if (type == "roproHeadColor") {
		if (document.getElementById('radio-headColorId') != null) {
			document.getElementById('radio-headColorId').click()
		}
	} else if (type == "roproLeftArmColor") {
		if (document.getElementById('radio-leftArmColorId') != null) {
			document.getElementById('radio-leftArmColorId').click()
		}
	} else if (type == "roproTorsoColor") {
		if (document.getElementById('radio-torsoColorId') != null) {
			document.getElementById('radio-torsoColorId').click()
		}
	} else if (type == "roproRightArmColor") {
		if (document.getElementById('radio-rightArmColorId') != null) {
			document.getElementById('radio-rightArmColorId').click()
		}
	} else if (type == "roproLeftLegColor") {
		if (document.getElementById('radio-leftLegColorId') != null) {
			document.getElementById('radio-leftLegColorId').click()
		}
	} else if (type == "roproRightLegColor") {
		if (document.getElementById('radio-rightLegColorId') != null) {
			document.getElementById('radio-rightLegColorId').click()
		}
	}
}

function showAvatarWearingLoadError() {
	var loaderNodes = document.querySelectorAll("#wearing [id='outfitCostLoading']")
	for (var i = 0; i < loaderNodes.length; i++) {
		var loaderNode = loaderNodes[i]
		loaderNode.style.display = "none"
		var nextNode = loaderNode.nextElementSibling
		if (nextNode != null && nextNode.classList.contains("ropro-wearing-load-error")) {
			continue
		}
		var errorNode = document.createElement("span")
		errorNode.className = "ropro-wearing-load-error"
		errorNode.setAttribute("role", "status")
		errorNode.textContent = "Could not load."
		loaderNode.insertAdjacentElement("afterend", errorNode)
	}
}

function clearAvatarWearingLoadError() {
	var errorNodes = document.querySelectorAll("#wearing .ropro-wearing-load-error")
	for (var i = 0; i < errorNodes.length; i++) {
		errorNodes[i].remove()
	}
}

async function loadCurrentlyWearing() {
	var userID = await getAvatarPageUserId()
	if (userID == null) {
		showAvatarWearingLoadError()
		return
	}
	var currentlyWearing = await fetchCurrentlyWearing(userID)
	if (currentlyWearing == "ERROR" || currentlyWearing == null || typeof currentlyWearing != "object") {
		showAvatarWearingLoadError()
		return
	}
	clearAvatarWearingLoadError()
	wearing = []
	wearingCostDict = {}
	wearingInfoDict = {}
	var assets = Array.isArray(currentlyWearing.assets) ? currentlyWearing.assets : []
	wearingAssetsDetails = assets
	wearingAssetPayload = normalizeWearAssets(assets)
	wearPayloadStateInitialized = true
	var assetIdsToPrice = []
	for (var i1 = 0; i1 < assets.length; i1++) {
		var asset = assets[i1]
		if (asset == null || typeof asset != "object") {
			continue
		}
		var assetTypeName = ""
		if (asset.assetType != null && typeof asset.assetType == "object" && typeof asset.assetType.name == "string") {
			assetTypeName = asset.assetType.name
		}
		var assetId = parseInt(asset.id)
		if (!Number.isFinite(assetId) || assetId <= 0) {
			continue
		}
		if (!assetTypeName.includes("Animation") && !wearing.includes(assetId)) {
			wearing.push(assetId)
			wearingInfoDict[assetId] = typeof asset.name == "string" ? stripTags(asset.name) : 'Loading...'
			assetIdsToPrice.push(assetId)
		}
	}
	updateCurrentlyWearing()
	if (assetIdsToPrice.length == 0) {
		var outfitCostLoadingNode = document.getElementById("outfitCostLoading")
		var outfitCostDivNode = document.getElementById("outfitCostDiv")
		var outfitCostRobuxNode = document.getElementById("outfitCostRobux")
		if (outfitCostRobuxNode != null) {
			outfitCostRobuxNode.innerHTML = "0"
		}
		if (outfitCostLoadingNode != null) {
			outfitCostLoadingNode.style.display = "none"
		}
		if (outfitCostDivNode != null) {
			outfitCostDivNode.style.display = "inline-block"
		}
	} else {
		for (var j = 0; j < assetIdsToPrice.length; j++) {
			calculateCost(assetIdsToPrice[j])
		}
	}
	var bodyColor3s = currentlyWearing.bodyColor3s
	if (bodyColor3s != null && typeof bodyColor3s == "object") {
		if (document.getElementById('roproHeadColor') != null) {
			document.getElementById('roproHeadColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['headColor3']) || ""
		}
		if (document.getElementById('roproLeftArmColor') != null) {
			document.getElementById('roproLeftArmColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['leftArmColor3']) || ""
		}
		if (document.getElementById('roproTorsoColor') != null) {
			document.getElementById('roproTorsoColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['torsoColor3']) || ""
		}
		if (document.getElementById('roproRightArmColor') != null) {
			document.getElementById('roproRightArmColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['rightArmColor3']) || ""
		}
		if (document.getElementById('roproLeftLegColor') != null) {
			document.getElementById('roproLeftLegColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['leftLegColor3']) || ""
		}
		if (document.getElementById('roproRightLegColor') != null) {
			document.getElementById('roproRightLegColor').style.backgroundColor = normalizeBodyColor3Hex(bodyColor3s['rightLegColor3']) || ""
		}
	}
	if (currentlyWearing.scales == null || typeof currentlyWearing.scales != "object") {
		return
	}
	var bodySizeSelectorNode = document.getElementById('bodySizeSelector')
	var bodyStyleSelectorNode = document.getElementById('bodyStyleSelector')
	var headSliderNode = document.getElementById('headSlider')
	var headSizeImageNode = document.getElementById('headSizeImage')
	var bodyColorContainerNode = document.getElementById('bodyColorContainer')
	var r6LabelNode = document.getElementsByClassName('ropro-R6-label')[0]
	var r15LabelNode = document.getElementsByClassName('ropro-R15-label')[0]
	if (
		bodySizeSelectorNode == null ||
		bodyStyleSelectorNode == null ||
		headSliderNode == null ||
		headSizeImageNode == null ||
		bodyColorContainerNode == null ||
		r6LabelNode == null ||
		r15LabelNode == null
	) {
		return
	}
	scales = currentlyWearing.scales
	if ((scalesDetails.width / 100).toFixed(2) != scales.width) {
		bodySizeX = ((scales.width - rules.scales.width.min) / (rules.scales.width.max - rules.scales.width.min)) * 100
		bodySizeLeft = (bodySizeOffsetX - 50 + ((scales.width - rules.scales.width.min) / (rules.scales.width.max - rules.scales.width.min) * 100)).toFixed(1)
		bodySizeSelectorNode.style.left = parseFloat(bodySizeLeft) + "px"	
	}
	if ((scalesDetails.height / 100).toFixed(2) != scales.height) {
		bodySizeY = ((scales.height - rules.scales.height.min) / (rules.scales.height.max - rules.scales.height.min)) * 100
		bodySizeTop = (bodySizeOffsetY - 50 + 100 - ((scales.height - rules.scales.height.min) / (rules.scales.height.max - rules.scales.height.min) * 100)).toFixed(1)
		bodySizeSelectorNode.style.top = parseFloat(bodySizeTop) + "px"
	}
	if ((scalesDetails.bodyType / 100).toFixed(2) != scales.bodyType) {
		bodyStyleY = ((scales.bodyType - rules.scales.bodyType.min) / (rules.scales.bodyType.max - rules.scales.bodyType.min)) * 100
		bodyStyleTop = 95 - ((scales.bodyType - rules.scales.bodyType.min) / (rules.scales.bodyType.max - rules.scales.bodyType.min) * 100).toFixed(1)
		bodyStyleSelectorNode.style.top = parseFloat(bodyStyleTop) + "px"
	}
	if ((scalesDetails.proportion / 100).toFixed(2) != scales.proportion) {
		bodyStyleX = 55 - ((scales.proportion - rules.scales.proportion.min) / (rules.scales.proportion.max - rules.scales.proportion.min)) * 110
		bounds = [bodyStyleY / - (5 / 3), bodyStyleY / (5 / 3)]
		if (bodyStyleX > bounds[0]) {
			if (bodyStyleX < bounds[1]) {
				bodyStyleLeft = bodyStyleX
			} else {
				bodyStyleLeft = bounds[1]
			}
		} else {
			bodyStyleLeft = bounds[0]
		}
		bodyStyleLeft += 64.5
		bodyStyleSelectorNode.style.left = parseFloat(bodyStyleLeft) + "px"
	}
	if ((scalesDetails.head / 100).toFixed(2) != scales.head) {
		headSliderNode.setAttribute('class', '')
		headSliderNode.value = ((scales.head - rules.scales.head.min) * 100).toFixed()
		headSliderNode.classList.add('pr' + (parseInt(headSliderNode.value) * 20));
		headSizeImageNode.style.transform='scale('+(0.9+parseInt(headSliderNode.value)/50)+')';
	}
	bodySizeSelectorNode.style.display = "block"
	bodyStyleSelectorNode.style.display = "block"
	height = scales.height
	width = scales.width
	proportion = scales.proportion
	bodyType = scales.bodyType
	bodyColorContainerNode.style.transform = "scaleX(" + (0.8 * width - (0.1 * (0.5 - (1 - proportion)))) + ") scaleY(" + (0.9 * height - (0.2 * (0.25 - bodyType))) + ")"
	syncAvatarTypeToggleUi(currentlyWearing.playerAvatarType)
}

function calculateDistance(elem, mouseX, mouseY) {
	return [mouseX - (elem.offset().left+(elem.width()/2)), mouseY - (elem.offset().top+(elem.height()/2))]
}

function getDistance(x1, y1, x2, y2){
    let y = x2 - x1;
    let x = y2 - y1;
    
    return Math.sqrt(x * x + y * y);
}

