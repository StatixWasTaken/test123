
async function addItem(assetId) {
	if (paidItemsList.getPaidItems().includes(assetId)) {
		var sandboxOutfitsGate = await fetchSandboxVisualGate("sandboxOutfits")
		if (!isSandboxVisualGateAllowed(sandboxOutfitsGate)) {
			showSandboxVisualGateIssue(sandboxOutfitsGate)
			return
		}
	}
	{
		if (activeTab == "Animations") {
			if (currentAnimation != null) {
				removeItem(currentAnimation)
				$('.'+currentAnimation).toggleClass('active')
			}
			currentAnimation = assetId
			if (playerType == "R6") {
				document.getElementById('radio-R6').checked = false
				document.getElementById('radio-R15').checked = true
				switchPlayerType("R15")
				playerType = "R15"
			}
		}
		assetType = -1
		if (parseInt(assetId) in assetTypeDict) {
			assetType = assetTypeDict[parseInt(assetId)]
		}
		if (assetType in layeredClothingOrder) {
			wearing.push({"id": parseInt(assetId), "meta": {"order": layeredClothingOrder[assetType], "version": 1}})
		} else {
			wearing.push({"id": parseInt(assetId)})
		}
		calculateCost(assetId)
		loadWearing()
	}
}

function addItemBulk(assetIds) {
	for (i = 0; i < assetIds.length; i++) {
		assetId = assetIds[i]
		assetType = -1
		if (parseInt(assetId) in assetTypeDict) {
			assetType = assetTypeDict[parseInt(assetId)]
		}
		if (assetType in layeredClothingOrder) {
			wearing.push({"id": parseInt(assetId), "meta": {"order": layeredClothingOrder[assetType], "version": 1}})
		} else {
			wearing.push({"id": parseInt(assetId)})
		}
		calculateCost(assetId)
	}
	loadWearing()
}

function removeItem(assetId) {
	index = getIds(wearing).indexOf(parseInt(assetId))
	if (index != -1) {
		wearing.splice(index, 1)
		delete wearingCostDict[assetId]
		calculateCost(-1)
		loadWearing()
	}
}

function removeItemBulk(assetIds) {
	for (i = 0; i < assetIds.length; i++) {
		assetId = assetIds[i]
		index = getIds(wearing).indexOf(parseInt(assetId))
		if (index != -1) {
			wearing.splice(index, 1)
			delete wearingCostDict[assetId]
			calculateCost(-1)
		}
	}
	loadWearing()
}

function clearItems() {
	wearing = []
	loadWearing()
}

async function advancedEquip(id) {
	if (parseInt(id).toString() != id) {
		alert("Invalid input. Input must be a numerical item ID.")
		return
	}
	itemDetails = await fetchDetails({"items": [{"id":parseInt(id),"itemType":"Asset"}]})
	if (itemDetails.data.length == 0) {
		alert("Item not found.")
		return
	}
	if (itemDetails.data[0].productId == -1) {
		alert("Invalid item ID.")
		return
	}
	if (getIds(wearing).includes(parseInt(id))) {
		alert("You already have this item equipped.")
		return
	}
	addItem(parseInt(id))
}

async function sandboxMain() {
	sandbox = document.createElement("div")
	// eslint-disable-next-line no-unsanitized/property -- sandboxHTML is a literal HTML template defined in extension code with no user input
	sandbox.innerHTML += sandboxHTML
	sandbox.setAttribute("id", "sandbox")
	sandbox.setAttribute("class", "tab-pane resellers-container")
	sandbox.setAttribute("style", "width:1000px;margin:auto;display:flow-root;")
	document.getElementsByClassName('content')[0].appendChild(sandbox)
	dismissRobloxSandbox404Overlay()
	stopSandbox404Suppression()
	$(sandbox).find('.background-selector').click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'background_selector',
			tag: 'DIV',
			text: this.id,
			page: location.pathname
		});
		$('.background-checkmark-image').attr('src', chrome.runtime.getURL('/images/empty.png'))
		$(this).find('.background-checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark.png'))
		function changeImage(checkmark) {
			setTimeout(function(){
				$(checkmark).find('.background-checkmark-image').attr('src', chrome.runtime.getURL('/images/checkmark_done.gif'))
			}, 400)
		}
		changeImage(this)
		background = this.id
		loadWearing()
	})
	tab1 = createTab("Accessories")
	document.getElementById("Accessories").appendChild(tab1)
	tabs["Accessories"] = tab1
	currentPage = tab1
	tab1.getElementsByClassName('input-dropdown-btn')[0].addEventListener('click', function(){
		dropdown = tab1.getElementsByClassName('dropdown-custom')[0]
		dropdown.classList.toggle("active")
	})
	$('#advancedEquipInput').on('keypress', async function(e) {
		if(e.which == 13) {
			e.preventDefault()
			var value = (this.value || "").trim()
			if (value.length === 0) {
				return
			}
			await advancedEquip(value)
			this.value = ""
		}
	})
	$('#advancedEquipButton').click(async function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'advanced_equip_button',
			tag: 'BUTTON',
			text: 'Advanced Equip',
			page: location.pathname
		});
		var input = document.getElementById('advancedEquipInput')
		if (input == null) {
			return
		}
		var value = (input.value || "").trim()
		if (value.length === 0) {
			return
		}
		await advancedEquip(value)
		input.value = ""
	})
	$('.sandbox-search').on('keypress',function(e) {
		if(e.which == 13) {
			e.preventDefault()
			submitSandboxSearch(this)
		}
	})
	$('.sandbox-search').on('input',function() {
		scheduleSandboxSearchFromInput(this)
	})
	$('.sandbox-search-clear-button').click(function() {
		clearSandboxSearch(this)
	})
	$('.dropdown-custom-item').click(function(){
			sortSelected = this.getElementsByTagName('a')[0].textContent
			this.parentNode.parentNode.getElementsByClassName('rbx-selection-label')[0].textContent = stripTags(sortSelected)
		this.parentNode.classList.toggle("active")
		currentSort = sortSelected
		updatePage("", "", false)
		
		})
		var sandboxOutfitsGate = await fetchSandboxVisualGate("sandboxOutfits")
		sandboxOutfitsEnabled = isSandboxVisualGateAllowed(sandboxOutfitsGate)
		if (sandboxOutfitsEnabled) RoProBreadcrumb.log('feature', 'injected', { feature: 'sandboxOutfits', page: location.pathname });
		var sandboxOutfitsSettingOff =
			!sandboxOutfitsEnabled &&
			sandboxOutfitsGate != null &&
			typeof sandboxOutfitsGate === "object" &&
			sandboxOutfitsGate.settingEnabled === false
		var myOutfitsSection = document.getElementById('myOutfits')
		var createOutfitButton = document.getElementById('createOutfitButton')
		if (sandboxOutfitsSettingOff) {
			if (myOutfitsSection != null) {
				myOutfitsSection.style.display = "none"
			}
		} else {
			if (myOutfitsSection != null) {
				myOutfitsSection.style.display = ""
			}
			if (createOutfitButton != null) {
				createOutfitButton.classList.toggle('ropro-sandbox-save-button-locked', !sandboxOutfitsEnabled)
				createOutfitButton.setAttribute('aria-disabled', sandboxOutfitsEnabled ? "false" : "true")
			}
		}
		$('#createOutfitButton').click(async function(){
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'sandboxOutfits',
				element: 'create_outfit_button',
				tag: 'BUTTON',
				text: this.textContent,
				page: location.pathname
			});
			var gate = await fetchSandboxVisualGate("sandboxOutfits")
			if (isSandboxVisualGateAllowed(gate)) {
				var createOutfitState = this.getAttribute('data-outfit-state') || "save"
				if (createOutfitState === "save") {
				document.getElementById('outfitNameGroup').style.display = "block"
				this.setAttribute('data-outfit-state', 'close')
				this.textContent = "Close"
				document.getElementById('outfitSubtitle').style.display = "none"
			} else {
				document.getElementById('outfitNameGroup').style.display = "none"
				this.setAttribute('data-outfit-state', 'save')
				this.textContent = "Save"
				document.getElementById('outfitSubtitle').style.display = "block"
			}
		} else if (isSandboxVisualGateUpsellEligible(gate)) {
			upgradeModal()
		} else {
			showSandboxVisualGateIssue(gate)
		}
	})
		$('#outfitNameInput').on('keypress', function(e) {
			if (e.which == 13) {
				submitOutfitCreation()
			}
		})
		$('#submitOutfitButton').click(function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'sandboxOutfits',
				element: 'submit_outfit_button',
				tag: 'BUTTON',
				text: 'Submit',
				page: location.pathname
			});
			submitOutfitCreation()
		})
	$('.catalog-tab').click(function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'catalog_tab',
			tag: this.tagName,
			text: this.getAttribute("data-tab-key") || this.textContent.trim(),
			page: location.pathname
		});
		$('.catalog-tab').removeClass('active')
		$(this).toggleClass('active')
		tabName = this.getAttribute("data-tab-key") || stripTags(this.innerHTML.split("<span")[0])
		if (tabName in tabs) {
			tabs[tabName].style.display = "block"
			for (i = 0; i < Object.keys(tabs).length; i++) {
				tabCheck = Object.keys(tabs)[i]
				if (tabCheck != tabName) {
					tabs[tabCheck].style.display = "none"
				}
			}
			currentPage = document.getElementById(tabName)
			activeTab = tabName
			currentTab = tabName
			currentSort = Object.keys(sorts[tabName])[0]
		} else {
			tab = createTab(tabName)
			tabDiv = document.getElementById(tabName)
			tabDiv.appendChild(tab)
			tab.style.display = "block"
			tabs[tabName] = tab
			currentPage = tab
			for (i = 0; i < Object.keys(tabs).length; i++) {
				tabCheck = Object.keys(tabs)[i]
				if (tabCheck != tabName) {
					tabs[tabCheck].style.display = "none"
				}
			}
			tab.getElementsByClassName('input-dropdown-btn')[0].addEventListener('click', function(){
				dropdown = this.parentNode.getElementsByClassName('dropdown-custom')[0]
				dropdown.classList.toggle("active")
			})
			$(tabDiv).find('.sandbox-search').on('keypress',function(e) {
				if(e.which == 13) {
					e.preventDefault()
					submitSandboxSearch(this)
				}
			})
			$(tabDiv).find('.sandbox-search').on('input',function() {
				scheduleSandboxSearchFromInput(this)
			})
			$(tabDiv).find('.sandbox-search-clear-button').click(function() {
				clearSandboxSearch(this)
			})
			$(tabDiv).find('.dropdown-custom-item').click(function(){
				sortSelected = this.getElementsByTagName('a')[0].textContent
				this.parentNode.parentNode.getElementsByClassName('rbx-selection-label')[0].textContent = stripTags(sortSelected)
				this.parentNode.classList.toggle("active")
				currentSort = sortSelected
				updatePage("", "", false)
			})
			activeTab = tabName
			currentTab = tabName
			currentSort = Object.keys(sorts[tabName])[0]
			updatePage("", "", false)
		}
	})
	updatePage("", "", false)
	document.getElementById("fullscreenToggle").addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'sandbox',
			element: 'fullscreen_toggle',
			tag: 'BUTTON',
			page: location.pathname
		});
		sandboxFrame = document.getElementById('sandboxFrame')
		state = sandboxFrame.getAttribute('class')
		if (state == "sandbox-frame") {
			sandboxFrame.setAttribute('class', 'sandbox-frame-full')
			document.getElementById('fullscreenImage').src = chrome.runtime.getURL('/images/fullscreen_1.png')
		} else {
			sandboxFrame.setAttribute('class', 'sandbox-frame')
			document.getElementById('fullscreenImage').src = chrome.runtime.getURL('/images/fullscreen_0.png')
		}
	})
		if (sandboxOutfitsSettingOff) {
			var upgradeCTAEl = document.getElementById("upgradeCTA")
			if (upgradeCTAEl != null) {
				upgradeCTAEl.style.display = "none"
			}
		} else {
			var sandboxCtaGate = await fetchSandboxVisualGate("sandboxOutfits")
			if (isSandboxVisualGateAllowed(sandboxCtaGate)) {
				document.getElementById("upgradeCTA").childNodes[1].textContent = "Please consider leaving us a review!"
				document.getElementById("upgradeCTA").childNodes[3].textContent = "Review"
				document.getElementById("upgradeCTA").childNodes[3].href = "https://ropro.io/install"
				document.getElementById("upgradeCTA").style.display = "inline-block"
			} else if (isSandboxVisualGateUpsellEligible(sandboxCtaGate)) {
				$('.upgradeText').text("Upgrade to save your outfits!");
				$('.upgradeButtonText').text("Upgrade");
				document.getElementById("upgradeCTA").style.display = "inline-block"
			} else {
				var upgradeCTAEl = document.getElementById("upgradeCTA")
				if (upgradeCTAEl != null) {
					upgradeCTAEl.style.display = "none"
				}
			}
		}
		var sandboxUpgradeButton = document.getElementsByClassName('upgradeButtonText')[0]
			if (sandboxUpgradeButton != null) {
				sandboxUpgradeButton.addEventListener('click', async function(e) {
					RoProBreadcrumb.log('interaction', 'click', {
						feature: 'sandbox',
						element: 'sandbox_upgrade_button',
						tag: 'A',
						text: 'Upgrade',
						page: location.pathname
					});
					var href = this.getAttribute('href')
				if (typeof href === "string" && href.indexOf('/install') !== -1) {
					return
				}
					e.preventDefault()
					var gate = await fetchSandboxVisualGate("sandboxOutfits")
					if (isSandboxVisualGateUpsellEligible(gate)) {
						upgradeModal()
					} else {
						showSandboxVisualGateIssue(gate)
					}
				})
			}
		$('.currentlyWearingText').text("Currently Wearing");
		$('.clickAnItemText').text("Click an item to unequip it.");
	$('.myOutfitsText').text("My Outfits");
	$('.pressEnterKeyText').text("Press enter or Save to submit outfit name.");
	$('.nameAndSaveText').text("Name and save your outfit.");
	$('.outfitCostText').text("Outfit Cost:");
	merch = await fetchMerch()
	merchJSON = {
		"items": [
		]
	}
	for (k = 0; k < merch.length; k++) {
		merchJSON.items.push(		  {
			"itemType": "Asset",
			"id": merch[k]
		  })
	}
	document.getElementById('scrollLeft').addEventListener('click', function() {
		if (merchPage > 0) {
			merchPage--
			$('.ropro-merch').css("display", "none")
			for (k = merchPage * merchStep; k < Math.min(merchPage * merchStep + merchStep, merchCount); k++) {
				document.getElementsByClassName('ropro-merch')[k].style.display = "inline-block"
			}
		}
		if (merchPage == 0) {
			this.classList.add('disabled')
		} else {
			this.classList.remove('disabled')
		}
		if (merchPage >= Math.floor(merchCount / merchStep)) {
			document.getElementById('scrollRight').classList.add('disabled')
		} else {
			document.getElementById('scrollRight').classList.remove('disabled')
		}
	})
	document.getElementById('scrollRight').addEventListener('click', function() {
		if (merchPage < Math.floor(merchCount / merchStep)) {
			merchPage++
			$('.ropro-merch').css("display", "none")
			for (k = merchPage * merchStep; k < Math.min(merchPage * merchStep + merchStep, merchCount); k++) {
				document.getElementsByClassName('ropro-merch')[k].style.display = "inline-block"
			}
		}
		if (merchPage >= Math.floor(merchCount / merchStep)) {
			this.classList.add('disabled')
		} else {
			this.classList.remove('disabled')
		}
		if (merchPage == 0) {
			document.getElementById('scrollLeft').classList.add('disabled')
		} else {
			document.getElementById('scrollLeft').classList.remove('disabled')
		}
	})
}

function doMain() {
	setTimeout(async function() {
		try{
			await sandboxMain()
			RoProBreadcrumb.log('feature', 'injected', { feature: 'sandbox', page: location.pathname });
			await loadCurrentlyWearing()
			dismissRobloxSandbox404Overlay()
			document.title = 'RoPro Avatar Sandbox'
		}catch{
			doMain()
		}
	}, 500)
}

startSandbox404Suppression()
doMain()
