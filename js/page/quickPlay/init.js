async function addCardQuickPlay(card, showRandomServer) {
	if ($(card).find('.ropro-card-quick-play-options').length > 0) {
		return
	}

	var cardLink = $(card).closest('.game-card-link').get(0)
	if (cardLink == null) {
		cardLink = $(card).closest('a[href]').get(0)
		if (cardLink == null) {
			cardLink = $(card)
				.find('a[href]')
				.filter(function () {
					return this != null && this.getAttribute != null && this.getAttribute('href') != null
				})
				.get(0)
		}
	}
	if (cardLink == null) {
		return
	}

	var hrefAttribute = cardLink.getAttribute('href')
	if (typeof hrefAttribute !== 'string' || hrefAttribute.trim().length === 0) {
		return
	}
	var placeLink = cardLink.href
	var safeQuickPlayPlaceLink = normalizeQuickPlayPlaceLink(placeLink, 'ropro-quick-play')
	var safeRandomServerPlaceLink = normalizeQuickPlayPlaceLink(placeLink, 'ropro-random-server')
	if (
		safeQuickPlayPlaceLink == null ||
		safeRandomServerPlaceLink == null ||
		!isRoProQuickPlayLinkOfCard(safeQuickPlayPlaceLink, placeLink)
	) {
		return
	}

	var isRoProPopularTodayCard = $(card).closest('.ropro-all-experiences-list-container').length > 0
	var quickPlayVerticalAnchor = card.classList.contains('large-game-tile-thumb-container')
		? (isRoProPopularTodayCard ? 'bottom:6px' : 'top:5px')
		: 'bottom:50px'
	var quickPlayContainerSizing = isRoProPopularTodayCard ? 'width:82px;height:50px;' : ''
	var cardQuickPlayElement = buildRoProCardQuickPlayButtons(
		safeQuickPlayPlaceLink,
		safeRandomServerPlaceLink,
		quickPlayVerticalAnchor + ';' + quickPlayContainerSizing,
		showRandomServer
	)
	card.appendChild(cardQuickPlayElement)
	setTimeout(function () {
		card.getElementsByClassName('ropro-card-quick-play-options')[0].classList.add('animate')
	}, 10)
}

function isRoProQuickPlayLinkOfCard(approvedLink, cardAddress) {
	try {
		var approvedUrl = new URL(approvedLink)
		var cardUrl = new URL(cardAddress)
		if (!cardUrl.href.startsWith(cardUrl.origin + '/')) {
			return false
		}
		var cardPath = cardUrl.pathname.replace(roproQuickPlayLanguagePathPattern, '')
		return approvedUrl.origin === cardUrl.origin && approvedUrl.pathname === cardPath && approvedUrl.search === cardUrl.search
	} catch (e) {
		return false
	}
}

function buildRoProCardQuickPlayButtons(quickPlayLink, randomServerLink, rootStyle, showRandomServer) {
	var cardQuickPlayHTML = `<div style="position:absolute;${rootStyle}z-index:10;" class="ropro-card-quick-play-options"><a><button type="button" style="position:absolute;right:32px;top:0px;width:50px;min-width:50px;height:50px;min-height:50px;padding:5px;transform:scale(0.6);" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width roproquickjoin ropro-card-quick-play-button" data-testid="play-button"><span style="margin-left:3px;transform:scale(0.75);display:block;" class="icon-common-play"></span></button></a><a><button type="button" style="position:absolute;right:0px;top:0px;width:50px;min-width:50px;height:50px;min-height:50px;padding:5px;transform:scale(0.6);" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width ropro-quick-random-server-button ropro-card-random-play-button" data-testid="play-button"><span style="margin-left:0px;transform:scale(0.75);filter:invert(1);background-image:url(${chrome.runtime.getURL('/images/random_server.svg')});background-size: 36px 36px;display:block;" class="icon-common-play"></span></button></a></div>`
	var div = document.createElement('div')
	// eslint-disable-next-line no-unsanitized/property -- literal HTML template; its dynamic values are extension-internal (the style constants of the caller, chrome.runtime.getURL)
	div.innerHTML = cardQuickPlayHTML
	var cardQuickPlayElement = div.childNodes[0]
	if (showRandomServer !== true) {
		$(cardQuickPlayElement).find('.ropro-card-random-play-button').closest('a').remove()
		$(cardQuickPlayElement).find('.ropro-card-quick-play-button').css('right', '0px')
	}

	var quickPlayAnchor = $(cardQuickPlayElement).find('.ropro-card-quick-play-button').closest('a').get(0)
	var randomPlayAnchor = $(cardQuickPlayElement).find('.ropro-card-random-play-button').closest('a').get(0)
	if (quickPlayAnchor != null) {
		quickPlayAnchor.href = quickPlayLink
		quickPlayAnchor.addEventListener('click', function () {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'experienceQuickPlay',
				element: 'quick_play_button',
				tag: 'A',
				page: location.pathname
			});
			setLocalStorage('quickSearchLinkClicked', Date.now())
		})
		quickPlayAnchor.addEventListener('auxclick', function () {
			setLocalStorage('quickSearchLinkClicked', Date.now())
		})
	}
	if (randomPlayAnchor != null) {
		randomPlayAnchor.href = randomServerLink
		randomPlayAnchor.addEventListener('click', function () {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'experienceQuickPlay',
				element: 'random_play_button',
				tag: 'A',
				page: location.pathname
			});
			setLocalStorage('quickSearchLinkClicked', Date.now())
		})
		randomPlayAnchor.addEventListener('auxclick', function () {
			setLocalStorage('quickSearchLinkClicked', Date.now())
		})
	}
	return cardQuickPlayElement
}

var roproQuickPlayTileButtons = null
var roproQuickPlayTilePicture = null
var roproQuickPlayTileHovered = null
var roproQuickPlayTileRandomServer = false
var roproQuickPlayTileSyncPending = false

function getRoProQuickPlayTile(element) {
	return element.closest('[data-testid="sdui-game-tile"], .sdui-game-tile')
}

function getRoProQuickPlayTileTarget(tile) {
	if (tile == null) {
		return null
	}
	var links = tile.querySelectorAll('a[href]')
	for (var i = 0; i < links.length; i++) {
		if (links[i].getAttribute('href').trim().length === 0) {
			continue
		}
		var address = links[i].href
		var quickPlayLink = normalizeQuickPlayPlaceLink(address, 'ropro-quick-play')
		var randomServerLink = normalizeQuickPlayPlaceLink(address, 'ropro-random-server')
		if (quickPlayLink == null || randomServerLink == null || !isRoProQuickPlayLinkOfCard(quickPlayLink, address)) {
			continue
		}
		var picture = links[i].querySelector('[data-testid="sdui-tile-image-container"]') ||
			links[i].querySelector('.sdui-tile-image-container') ||
			links[i].querySelector('img')
		if (picture != null) {
			return { link: links[i], quickPlayLink: quickPlayLink, randomServerLink: randomServerLink, picture: picture }
		}
	}
	return null
}

function hideRoProQuickPlayTileButtons() {
	var buttons = roproQuickPlayTileButtons
	var pictureGone = roproQuickPlayTilePicture != null && !roproQuickPlayTilePicture.isConnected
	if (buttons != null) {
		if (buttons.contains(document.activeElement)) {
			document.activeElement.blur()
		}
		buttons.removeAttribute('data-ropro-shown')
		if (pictureGone) {
			buttons.remove()
			roproQuickPlayTileButtons = null
		}
	}
	if (roproQuickPlayTilePicture != null) {
		roproQuickPlayTilePicture.removeAttribute('data-ropro-quick-play-anchor')
		roproQuickPlayTilePicture = null
	}
}

function removeRoProQuickPlayTileButtons() {
	hideRoProQuickPlayTileButtons()
	if (roproQuickPlayTileButtons != null) {
		roproQuickPlayTileButtons.remove()
		roproQuickPlayTileButtons = null
	}
}

function scheduleRoProQuickPlayTileSync() {
	if (roproQuickPlayTileSyncPending) {
		return
	}
	roproQuickPlayTileSyncPending = true
	requestAnimationFrame(function () {
		roproQuickPlayTileSyncPending = false
		syncRoProQuickPlayTileButtons()
	})
}

function syncRoProQuickPlayTileButtons() {
	if (roproQuickPlayTileButtons != null && !roproQuickPlayTileButtons.isConnected) {
		removeRoProQuickPlayTileButtons()
	}
	var buttons = roproQuickPlayTileButtons
	var tile = roproQuickPlayTileHovered
	var focused = document.activeElement
	if (
		buttons != null &&
		roproQuickPlayTilePicture != null &&
		roproQuickPlayTilePicture.isConnected &&
		buttons.contains(focused) &&
		focused.matches(':focus-visible')
	) {
		tile = getRoProQuickPlayTile(roproQuickPlayTilePicture)
	}
	if (tile == null || !tile.isConnected) {
		hideRoProQuickPlayTileButtons()
		return
	}

	var target = getRoProQuickPlayTileTarget(tile)
	if (target == null) {
		hideRoProQuickPlayTileButtons()
		return
	}
	var picture = target.picture

	var box = picture.getBoundingClientRect()
	var reach = roproQuickPlayTileRandomServer === true ? 72 : 40
	var corners = [[box.right - 9, box.bottom - 9], [box.right - reach - 1, box.bottom - 41]]
	var areaVisible = box.width > 0 && box.height > 0
	for (var c = 0; c < corners.length && areaVisible; c++) {
		var stack = document.elementsFromPoint(corners[c][0], corners[c][1])
		var topElement = null
		for (var s = 0; s < stack.length && topElement == null; s++) {
			if (buttons == null || !buttons.contains(stack[s])) {
				topElement = stack[s]
			}
		}
		areaVisible = topElement != null && tile.contains(topElement)
	}
	if (!areaVisible) {
		hideRoProQuickPlayTileButtons()
		return
	}

	if (buttons == null) {
		buttons = buildRoProCardQuickPlayButtons(target.quickPlayLink, target.randomServerLink, '', roproQuickPlayTileRandomServer)
		buttons.classList.add('ropro-quick-play-tile-buttons')
		buttons.addEventListener('focusout', function (event) {
			if (event.relatedTarget != null && event.currentTarget.contains(event.relatedTarget)) {
				return
			}
			scheduleRoProQuickPlayTileSync()
		})
		var stopRoProQuickPlayTileClick = function (event) {
			var anchor = event.target != null && typeof event.target.closest === 'function' ? event.target.closest('a') : null
			if (anchor == null) {
				return
			}
			var anchorPicture = roproQuickPlayTilePicture
			var clickTarget = anchorPicture != null && anchorPicture.isConnected
				? getRoProQuickPlayTileTarget(getRoProQuickPlayTile(anchorPicture))
				: null
			var expectedLink = null
			if (clickTarget != null && clickTarget.picture === anchorPicture) {
				expectedLink = anchor.querySelector('.ropro-card-random-play-button') != null
					? clickTarget.randomServerLink
					: clickTarget.quickPlayLink
			}
			if (expectedLink == null || anchor.href !== expectedLink) {
				event.preventDefault()
				event.stopPropagation()
				scheduleRoProQuickPlayTileSync()
			}
		}
		buttons.addEventListener('click', stopRoProQuickPlayTileClick, true)
		buttons.addEventListener('auxclick', stopRoProQuickPlayTileClick, true)
		document.body.appendChild(buttons)
		roproQuickPlayTileButtons = buttons
	}
	var quickPlayAnchor = buttons.querySelector('.ropro-card-quick-play-button').closest('a')
	var randomPlayButton = buttons.querySelector('.ropro-card-random-play-button')
	var randomPlayAnchor = randomPlayButton == null ? null : randomPlayButton.closest('a')
	var linkChanges = quickPlayAnchor.href !== target.quickPlayLink ||
		(randomPlayAnchor != null && randomPlayAnchor.href !== target.randomServerLink)
	if ((picture !== roproQuickPlayTilePicture || linkChanges) && buttons.contains(document.activeElement)) {
		document.activeElement.blur()
	}
	if (quickPlayAnchor.href !== target.quickPlayLink) {
		quickPlayAnchor.href = target.quickPlayLink
	}
	if (randomPlayAnchor != null && randomPlayAnchor.href !== target.randomServerLink) {
		randomPlayAnchor.href = target.randomServerLink
	}
	if (picture !== roproQuickPlayTilePicture) {
		if (roproQuickPlayTilePicture != null) {
			roproQuickPlayTilePicture.removeAttribute('data-ropro-quick-play-anchor')
		}
		picture.setAttribute('data-ropro-quick-play-anchor', '')
		roproQuickPlayTilePicture = picture
	}
	if (!buttons.hasAttribute('data-ropro-shown')) {
		buttons.setAttribute('data-ropro-shown', '')
	}
}
function triggerRoProQuickPlay(clicked, targetPath) {
	if (!Number.isSafeInteger(clicked) || clicked > Date.now() || clicked <= Date.now() - 15000 ||
		window.location.hash !== '#ropro-quick-play' || window.location.pathname !== targetPath) {
		return false
	}
	var playButton = document.querySelector('#game-details-play-button-container button[data-testid="play-button"]')
	if (playButton == null || playButton.disabled || playButton.getAttribute('aria-disabled') === 'true' ||
		playButton.querySelector('.icon-common-play, .icon-filled-play-large') == null) {
		return false
	}
	playButton.click()
	return true
}

async function quicksearchMain() {
	roproLoadChartsScriptsWanted()
	var quickPlayPath = window.location.pathname
	var quickPlayClicked = window.location.hash === '#ropro-quick-play' ? await roproApiAdapter.getLocalStorage('quickSearchLinkClicked') : null
	var quickItemSearch = await fetchSetting('quickItemSearch');
	var experienceQuickSearch = await fetchSetting('experienceQuickSearch');
	var experienceQuickPlay = await fetchSetting('experienceQuickPlay');
	var showRandomServer = (experienceQuickPlay || experienceQuickSearch) ? await fetchSetting('randomServer') === true : false;
	if (quickItemSearch) RoProBreadcrumb.log('feature', 'injected', { feature: 'quickItemSearch', page: location.pathname });
	if (experienceQuickSearch) RoProBreadcrumb.log('feature', 'injected', { feature: 'experienceQuickSearch', page: location.pathname });
	if (experienceQuickPlay) RoProBreadcrumb.log('feature', 'injected', { feature: 'experienceQuickPlay', page: location.pathname });
	if (experienceQuickPlay) {
		roproQuickPlayTileRandomServer = showRandomServer
		document.addEventListener('mouseover', function (event) {
			var target = event.target
			if (roproQuickPlayTileButtons != null && roproQuickPlayTileButtons.contains(target)) {
				if (roproQuickPlayTilePicture != null) {
					roproQuickPlayTileHovered = getRoProQuickPlayTile(roproQuickPlayTilePicture)
				}
				return
			}
			roproQuickPlayTileHovered = target != null && typeof target.closest === 'function' ? getRoProQuickPlayTile(target) : null
			syncRoProQuickPlayTileButtons()
		}, true)
		document.documentElement.addEventListener('mouseleave', function () {
			roproQuickPlayTileHovered = null
			syncRoProQuickPlayTileButtons()
		})
		document.addEventListener('scroll', scheduleRoProQuickPlayTileSync, true)
		window.addEventListener('resize', scheduleRoProQuickPlayTileSync)
	}
	var previousPathname = window.location.pathname || ""
	var navbarSearchInterval = setInterval(async function() {
		if (quickPlayClicked != null && triggerRoProQuickPlay(quickPlayClicked, quickPlayPath)) {
			quickPlayClicked = null
		}
		bindRoProMostPlayedNavbarLinks()
		if ((window.location.pathname || "") != previousPathname) {
			previousPathname = window.location.pathname || ""
			ensureRoProMostPlayedScriptsAfterRouteChange()
		}
		if (document.getElementById('navbar-search-input') != currentSearchInput) {
			currentSearchInput = document.getElementById('navbar-search-input')
			if (experienceQuickSearch) {
				$(document.getElementById('navbar-search-input')).bind('input change paste keyup keydown mouseup', function(e){
						handleExperienceInput(e, showRandomServer)
				})
			}
			if (quickItemSearch) {
				$(document.getElementById('navbar-search-input')).bind('input change paste keyup keydown mouseup', function(e){
						handleItemInput(e)
				})
			}
		}
		if (experienceQuickPlay) {
			$('.game-card-thumb-container:not(.ropro-card-quick-play)').each(function(){
				this.classList.add('ropro-card-quick-play')
				if ($(this).find('.ropro-card-quick-play-options').length == 0) {
					$(this).mouseover(function(){
						addCardQuickPlay(this, showRandomServer)
					})
				}
			})
			$('.featured-game-icon-container:not(.ropro-card-quick-play)').each(function(){
				this.classList.add('ropro-card-quick-play')
				if ($(this).find('.ropro-card-quick-play-options').length == 0) {
					$(this).mouseover(function(){
						addCardQuickPlay(this, showRandomServer)
					})
				}
			})
				$('.large-game-tile-thumb-container:not(.ropro-card-quick-play)').each(function(){
					this.classList.add('ropro-card-quick-play')
					if ($(this).find('.ropro-card-quick-play-options').length == 0) {
						$(this).mouseover(function(){
							addCardQuickPlay(this, showRandomServer)
					})
						if ($(this).closest('.ropro-all-experiences-list-container').length > 0) {
							addCardQuickPlay(this, showRandomServer)
						}
					}
				})
			if (roproQuickPlayTilePicture != null && !roproQuickPlayTilePicture.isConnected) {
				removeRoProQuickPlayTileButtons()
			}
			if (roproQuickPlayTileHovered != null || roproQuickPlayTilePicture != null) {
				syncRoProQuickPlayTileButtons()
			}
				}
			}, 250)
	if (experienceQuickPlay) {
		var hoveredElements = document.querySelectorAll(':hover')
		var pointerElement = hoveredElements.length > 0 ? hoveredElements[hoveredElements.length - 1] : null
		roproQuickPlayTileHovered = pointerElement != null ? getRoProQuickPlayTile(pointerElement) : null
		syncRoProQuickPlayTileButtons()
	}
}

quicksearchMain()
