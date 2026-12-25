async function mainAvatar() {
	if (await fetchSetting("avatarEditorChanges")) {
		if (document.getElementById('wearing') != null) {
			ensureAvatarMenuAnchorPlacement()
			return
		}
		var avatarInsertionNode = getAvatarPanelInsertionAnchor()
		if (avatarInsertionNode != null) {
			div = document.createElement('div')
			// eslint-disable-next-line no-unsanitized/property -- wearingHTML is a literal HTML template defined in extension code
			div.innerHTML = wearingHTML
			insertAfter(div.childNodes[0], avatarInsertionNode)
			RoProBreadcrumb.log('feature', 'injected', { feature: 'avatarEditorChanges', page: location.pathname });
			setupLeftPaneHeightSync()
			try{
				hideUI = document.createElement('a')
				hideUI.classList.add('text-link')
				hideUI.setAttribute('style', 'margin-right:10px')
				hideUI.innerText = 'Hide UI'
				document.getElementsByClassName('redraw-avatar')[0].appendChild(hideUI)
				hideUI.addEventListener('click', function() {
					RoProBreadcrumb.log('interaction', 'click', {
						feature: 'avatarEditorChanges',
						element: 'avatar_hide_ui_toggle',
						tag: 'A',
						text: this.innerText,
						page: location.pathname
					});
					var toggle3dButton = document.querySelector('.toggle-three-dee.btn-control')
					if (document.getElementsByClassName('avatar-type-toggle')[0].style.display == "none") {
						document.getElementsByClassName('avatar-type-toggle')[0].style.display = "block"
						if (toggle3dButton != null) {
							toggle3dButton.style.display = "block"
						}
						this.innerText = 'Hide UI'
					} else {
						document.getElementsByClassName('avatar-type-toggle')[0].style.display = "none"
						if (toggle3dButton != null) {
							toggle3dButton.style.display = "none"
						}
						this.innerText = 'Show UI'
					}
				})
				var avatarTypeToggle = document.getElementsByClassName('avatar-type-toggle')
				if (avatarTypeToggle.length > 0) {
					var avatarTypeInputs = avatarTypeToggle[0].getElementsByTagName('input')
					var avatarTypeLabels = avatarTypeToggle[0].getElementsByTagName('label')
					if (avatarTypeInputs.length >= 2) {
						avatarTypeInputs[0].name = "ropro-avatar-type"
						avatarTypeInputs[1].name = "ropro-avatar-type"
						avatarTypeInputs[0].id = "ropro-avatar-type-r6"
						avatarTypeInputs[1].id = "ropro-avatar-type-r15"
						if (avatarTypeLabels.length >= 2) {
							avatarTypeLabels[0].setAttribute("for", "ropro-avatar-type-r6")
							avatarTypeLabels[1].setAttribute("for", "ropro-avatar-type-r15")
						}
						avatarTypeInputs[0].addEventListener('change', function() {
							if (this.checked) {
								setPlayerAvatarType("R6")
							}
						})
						avatarTypeInputs[1].addEventListener('change', function() {
							if (this.checked) {
								setPlayerAvatarType("R15")
							}
						})
					}
				}
				var avatarBackNode = document.querySelector('.avatar-back')
				if (avatarBackNode != null) {
					avatarBackNode.style.height = "initial"
					avatarBackNode.style.zIndex = 2
				}
				if (document.getElementsByClassName('ropro-avatar-menu').length > 0) {
					document.getElementsByClassName('ropro-avatar-menu')[0].style.zIndex = 1
				}
			} catch(e) {
				console.log(e)
				catchAndLog("ERR-PG-5128", "avatar_dom_manipulation")(e)
			}
			document.getElementById('redrawAvatar').addEventListener('click', function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'avatarEditorChanges',
					element: 'redraw_avatar_button',
					tag: 'BUTTON',
					text: 'Redraw Avatar',
					page: location.pathname
				});
				reloadAvatar()
			})
			setAvatarRedrawPending(avatarRedrawPending)
			rules = await fetchAvatarRules()
			if (rules == null || rules == "ERROR" || typeof rules != "object" || rules.scales == null) {
				return
			}
			loadCurrentlyWearing()
			if (document.getElementsByClassName('backgroundText').length > 0) {
				document.getElementsByClassName('backgroundText')[0].remove()
			}
			if (document.getElementById('saveBackgroundButton') != null) {
				document.getElementById('saveBackgroundButton').remove()
			}
			$("#roproHeadColor").click(function(){
				selectBodyPart(this.id)
			})
			$("#roproLeftArmColor").click(function(){
				selectBodyPart(this.id)
			})
			$("#roproTorsoColor").click(function(){
				selectBodyPart(this.id)
			})
			$("#roproRightArmColor").click(function(){
				selectBodyPart(this.id)
			})
			$("#roproLeftLegColor").click(function(){
				selectBodyPart(this.id)
			})
			$("#roproRightLegColor").click(function(){
				selectBodyPart(this.id)
			})
			document.addEventListener('click', function(e) {
				if (!document.getElementById('wearing')) {
					return
				}
				if (e == null || e.target == null || typeof e.target.closest != "function") {
					return
				}
				if (e.target.closest('#wearing') != null) {
					return
				}
				scheduleAvatarExternalSync(900)
			})
			document.getElementById('bodySizeSelector').addEventListener('mousedown', e => {
				e.preventDefault()
				if (!areBodyAdjustmentsEnabled()) {
					return
				}
				mouseHeldBodySize = true
			});
			document.getElementById('bodyStyleSelector').addEventListener('mousedown', e => {
				e.preventDefault()
				if (!areBodyAdjustmentsEnabled()) {
					return
				}
				mouseHeldBodyStyle = true
			});
			document.getElementById('bodySizeSelector').addEventListener('dragstart', function(e) {
				e.preventDefault()
			});
			document.getElementById('bodyStyleSelector').addEventListener('dragstart', function(e) {
				e.preventDefault()
			});
			$(document).mouseup(function(e){
				if (mouseHeldBodySize == true) {
					mouseHeldBodySize = false
					width = 0
					height = 0
					if (bodySizeX > 50) {
						width = (rules.scales.width.min + (rules.scales.width.max - rules.scales.width.min) * (Math.ceil(bodySizeX) / 100)).toFixed(2)
					} else {
						width = (rules.scales.width.min + (rules.scales.width.max - rules.scales.width.min) * (Math.floor(bodySizeX) / 100)).toFixed(2)
					}
					if (bodySizeY > 50) {
						height = (rules.scales.height.min + (rules.scales.height.max - rules.scales.height.min) * (Math.ceil(bodySizeY) / 100)).toFixed(2)
					} else {
						height = (rules.scales.height.min + (rules.scales.height.max - rules.scales.height.min) * (Math.floor(bodySizeY) / 100)).toFixed(2)
					}
					setScales(height * 100, width * 100, scales.proportion * 100, scales.bodyType * 100, scales.head * 100)
				}
				if (mouseHeldBodyStyle == true) {
					mouseHeldBodyStyle = false
					distance = calculateDistance($("#bodyStyleBox"), e.pageX, e.pageY)
					proportion = (rules.scales.proportion.min + (rules.scales.proportion.max - rules.scales.proportion.min) * (1 - Math.floor(Math.min(getDistance(-54.599, 91, bodyStyleX, bodyStyleY), 90)) / 90).toFixed(2)).toFixed(2)
					bodyType = (rules.scales.bodyType.min + (rules.scales.bodyType.max - rules.scales.bodyType.min) * (Math.round(bodyStyleY) / 91)).toFixed(2)
					setScales(scales.height * 100, scales.width * 100, proportion * 100, bodyType * 100, scales.head * 100)
				}
			});
			document.addEventListener('mousemove', function(e) {
				if (mouseHeldBodySize) {
					distance = calculateDistance($("#bodySizeBox"), e.pageX, e.pageY)
					if (Math.abs(distance[1]) <= 50) {
						bodySizeY = 100 - (distance[1] + 50)
						document.getElementById('bodySizeSelector').style.top = (distance[1] + bodySizeOffsetY) + "px"
					}
					if (Math.abs(distance[0]) <= 50) {
						bodySizeX = distance[0] + 50
						document.getElementById('bodySizeSelector').style.left = (distance[0] + bodySizeOffsetX) + "px"
					}
					height = (rules.scales.height.min + (rules.scales.height.max - rules.scales.height.min) * (Math.floor(bodySizeY) / 100)).toFixed(2)
					width = (rules.scales.width.min + (rules.scales.width.max - rules.scales.width.min) * (Math.ceil(bodySizeX) / 100)).toFixed(2)
					proportion = (rules.scales.proportion.min + (rules.scales.proportion.max - rules.scales.proportion.min) * (1 - Math.floor(Math.min(getDistance(-54.599, 91, bodyStyleX, bodyStyleY), 90)) / 90).toFixed(2)).toFixed(2)
					bodyType = (rules.scales.bodyType.min + (rules.scales.bodyType.max - rules.scales.bodyType.min) * (Math.round(bodyStyleY) / 91)).toFixed(2)
					document.getElementById('bodyColorContainer').style.transform = "scaleX(" + (0.8 * width - (0.1 * (0.5 - (1 - proportion)))) + ") scaleY(" + (0.9 * height - (0.2 * (0.25 - bodyType))) + ")"
				}
				if (mouseHeldBodyStyle) {
					distance = calculateDistance($("#bodyStyleBox"), e.pageX, e.pageY)
					if (distance[1] <= 38 && distance[1] >= -55) {
						bodyStyleY = Math.max(0, parseInt(92 - (distance[1] + 55)))
						document.getElementById('bodyStyleSelector').style.top = (distance[1] + 50) + "px"
					}
					if (distance[0] >= 0) {
						bodyStyleX = Math.max(0, parseInt(distance[0]))
						bodyStyleX = Math.min(bodyStyleX, bodyStyleY / (5 / 3))
						document.getElementById('bodyStyleSelector').style.left = (bodyStyleX + 64.5) + "px"
					} else {
						bodyStyleX = Math.min(0, parseInt(distance[0]))
						bodyStyleX = Math.max(bodyStyleX, -bodyStyleY / (5 / 3))
						document.getElementById('bodyStyleSelector').style.left = (bodyStyleX + 64.5) + "px"
					}
					height = (rules.scales.height.min + (rules.scales.height.max - rules.scales.height.min) * (Math.floor(bodySizeY) / 100)).toFixed(2)
					width = (rules.scales.width.min + (rules.scales.width.max - rules.scales.width.min) * (Math.ceil(bodySizeX) / 100)).toFixed(2)
					proportion = (rules.scales.proportion.min + (rules.scales.proportion.max - rules.scales.proportion.min) * (1 - Math.floor(Math.min(getDistance(-54.599, 91, bodyStyleX, bodyStyleY), 90)) / 90).toFixed(2)).toFixed(2)
					bodyType = (rules.scales.bodyType.min + (rules.scales.bodyType.max - rules.scales.bodyType.min) * (Math.round(bodyStyleY) / 91)).toFixed(2)
					document.getElementById('bodyColorContainer').style.transform = "scaleX(" + (0.8 * width - (0.1 * (0.5 - (1 - proportion)))) + ") scaleY(" + (0.9 * height - (0.2 * (0.25 - bodyType))) + ")"
				}
			});
			document.getElementById('headSlider').addEventListener('change', function() {
				if (!areBodyAdjustmentsEnabled()) {
					return
				}
				setScales(scales.height * 100, scales.width * 100, scales.proportion * 100, scales.bodyType * 100, (((rules.scales.head.max - rules.scales.head.min) * (parseInt(this.value) / 5) + rules.scales.head.min) * 100).toFixed())
			})
			document.getElementById('defaultScales').addEventListener('click', function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'avatarEditorChanges',
					element: 'default_scales_button',
					tag: 'BUTTON',
					text: 'Default Scales',
					page: location.pathname
				});
				if (!areBodyAdjustmentsEnabled()) {
					return
				}
				setScales(100, 100, 0, 0, 100)
				scalesDetails = {height: -1, width: -1, proportion: -1, bodyType: -1, head: -1}
			})
		} else {
			setTimeout(function() {
				mainAvatar()
			}, 100)
		}
	}
}

mainAvatar()

var thumbnailExists = 0
var loadingWearing = false
var avatarPreviewSignature = ""

function getAvatarPreviewSignature() {
	var previewSelectors = [
		'#UserAvatar .thumbnail-2d img',
		'#UserAvatar .thumbnail-3d img',
		'#UserAvatar .thumbnail-2d',
		'#UserAvatar .thumbnail-3d',
		'#avatar-react-container .left-wrapper .thumbnail-2d img',
		'#avatar-react-container .left-wrapper .thumbnail-3d img',
		'#avatar-react-container .left-wrapper .thumbnail-2d',
		'#avatar-react-container .left-wrapper .thumbnail-3d',
		'[avatar-back] .thumbnail-2d img',
		'[avatar-back] .thumbnail-3d img',
		'[avatar-back] .thumbnail-2d',
		'[avatar-back] .thumbnail-3d',
		'[avatar-base] .thumbnail-2d img',
		'[avatar-base] .thumbnail-3d img',
		'[avatar-base] .thumbnail-2d',
		'[avatar-base] .thumbnail-3d'
	]
	var previewNode = null
	for (var i = 0; i < previewSelectors.length; i++) {
		var selectorMatches = document.querySelectorAll(previewSelectors[i])
		for (var j = 0; j < selectorMatches.length; j++) {
			var selectorMatch = selectorMatches[j]
			if (selectorMatch == null || typeof selectorMatch.closest != "function") {
				continue
			}
			if (selectorMatch.closest('.right-panel') != null) {
				continue
			}
			previewNode = selectorMatch
			break
		}
		if (previewNode != null) {
			break
		}
	}
	if (previewNode == null) {
		return ""
	}
	return [
		previewNode.tagName || "",
		previewNode.getAttribute('src') || "",
		previewNode.getAttribute('data-src') || "",
		previewNode.getAttribute('class') || "",
		previewNode.getAttribute('style') || ""
	].join("|")
}

async function mainInterval() {
	if (await fetchSetting("avatarEditorChanges")) {
		setInterval(function() {
			ensureAvatarMenuAnchorPlacement()
			if (loadingWearing == false && !wearAssetsRequestInFlight && (Date.now() - wearAssetsLastCompletedAt > 2000)) {
				var currentThumbnailCount = Math.max($('#UserAvatar .thumbnail-2d').length, $('#UserAvatar .thumbnail-3d').length)
				var currentPreviewSignature = getAvatarPreviewSignature()
				if (currentThumbnailCount != thumbnailExists || currentPreviewSignature != avatarPreviewSignature) {
					thumbnailExists = currentThumbnailCount
					avatarPreviewSignature = currentPreviewSignature
					setTimeout(function() {
						loadingWearing = true
						setTimeout(function() {
							loadingWearing = false
						}, 1500)
						loadCurrentlyWearing()
					}, 120)
				}
			}
		}, 250)
		$(document).ready(function() {
			document.getElementsByTagName('body')[0].classList.add('ropro-changes')
		})
		window.addEventListener('load', (event) => {
		});
	} else {
		$(document).ready(function() {
			document.getElementsByTagName('body')[0].classList.add('changes-disabled')
		})
	}
}
mainInterval()
