async function handleExperienceInput(e, showRandomServer) {
	if ($("#navbar-search-input").val() != "") {
		if (e.type == "keydown" && e.originalEvent.code == "ArrowUp" && $('.ropro-quick-game-search').length > 0) {
			if ($('.ropro-quick-game-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-game-search').get(0).classList.remove('new-selected')
			} else {
				nextsibling = $('.ropro-quick-game-search').get(0).nextElementSibling
				if (nextsibling.classList.contains('new-selected')) {
					e.stopPropagation()
					nextsibling.classList.remove('new-selected')
					$('.ropro-quick-game-search').get(0).classList.add('new-selected')
				}
			}
		}
		if (e.type == "keydown" &&  e.originalEvent.code == "ArrowDown" && $('.ropro-quick-game-search').length > 0) {
			if ($('.ropro-quick-game-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-game-search').get(0).classList.remove('new-selected')
			} else {
				experiences = $('.ropro-quick-game-search').get(0).previousElementSibling
				if (experiences.classList.contains('new-selected')) {
					e.stopPropagation()
					experiences.classList.remove('new-selected')
					$('.ropro-quick-game-search').get(0).classList.add('new-selected')
				}
			}
		}
	}
	if (e.type != "keydown") {
		if (e.type == "keyup" && e.originalEvent.code == "Enter" && $('.ropro-quick-game-search').length > 0) {
			if ($('.ropro-quick-game-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-game-search a').get(0).click()
				e.stopPropagation()
				return
			}
		}
		var query = $("#navbar-search-input").val();
		if (query.length > 0 && query != currentQueryExperience) {
			currentQueryExperience = query
			if (query in queryDictExperience) {
				var game = queryDictExperience[query]
			} else {
				var game = await getGame(query)
				if (game != null && typeof game != "undefined") {
					game = game.contents[0]
					queryDictExperience[query] = game
				}
			}
			if (query == $("#navbar-search-input").val() && game != null && typeof game != "undefined") {
				var quickSearchPlaceLink = normalizeQuickPlayPlaceLinkFromPlaceId(game.rootPlaceId, "ropro-quick-search")
				var quickPlayPlaceLink = normalizeQuickPlayPlaceLinkFromPlaceId(game.rootPlaceId, "ropro-quick-play")
				var quickRandomServerPlaceLink = normalizeQuickPlayPlaceLinkFromPlaceId(game.rootPlaceId, "ropro-random-server")
				if (quickSearchPlaceLink == null || quickPlayPlaceLink == null || quickRandomServerPlaceLink == null) {
					return
				}
				var playerCount = parseInt(game.playerCount)
				var playerCountKnown = game.playerCount != 0
				var playerCountTitle = stripTags(playerCountKnown ? playerCount + " Current Players" : "Unknown Current Players")
				var likeRatingPercent = game.totalUpVotes == 0 ? 0 : Math.round(game.totalUpVotes / (game.totalUpVotes + game.totalDownVotes) * 100)
				var likeRatingTitle = stripTags(likeRatingPercent + "% Like Rating")
				var quickPlayTooltip = stripTags("RoPro Quick Play")
				var randomServerTooltip = stripTags("Random Server")
				quicksearchHTML = `<li style="height:0px;" universeId="0" class="ropro-quick-game-search quick-game-search navbar-search-option rbx-clickable-li"><a id="ropro-quick-search-link" href="${quickSearchPlaceLink}" style="height:57px;position:relative;display:flex;align-items:center;padding-top:0px;padding-bottom:0px;"><div style="position:relative;display:inline-block;width:36px;height:36px;margin:-6px 6px -6px 0;border-radius:2px;border:1px solid #a0a0a0"><span><img class="ropro-quick-search-game-icon" style="width:100%;height:100%;opacity:0;transition:opacity .5s ease;" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="></span></div><div><div style="width:230px;font-size: 16px; font-weight:300;white-space:nowrap;overflow:hidden;text-overflow: ellipsis;"><b>${stripTags(game.name)}</b></div><div style="display:inline-block;font-size:12px;font-weight:400;" class="text-label">${stripTags(game.creatorName)}</div><div style="display:inline-block!important;"><span class="info-label icon-playing-counts-gray" style="transform:scale(0.45);margin:-10px;margin-left:0px;margin-right:-6px;"></span><span style="font-size:11px;" class="info-label playing-counts-label" title="${playerCountTitle}">${game.playerCount == 0 ? '---' : kFormatter(parseInt(game.playerCount))}</span><span class="info-label icon-rating-sm" style="transform:scale(0.65);margin:-10px;margin-left:5px;margin-right:2px;"></span><span style="font-size:11px;" class="info-label playing-counts-label" title="${likeRatingTitle}">${likeRatingPercent}%</span></div><button id="ropro-quick-play-button" type="button" style="position:absolute;right:31.5px;top:4px;width:50px;min-width:50px;height:50px;min-height:50px;padding:5px;transform:scale(0.6);" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width roproquickjoin" data-testid="play-button"><div class="quick-game-search-tooltip" style="display:none;position:absolute;width:auto;background-color:#191B1D;color:white;top:-30px;right:-40px;font-size:13px;padding:5px;border-radius:5px;">${quickPlayTooltip}</div><span style="margin-left:3px;transform:scale(0.75);" class="icon-common-play"></span></button>
						<button type="button" id="ropro-quick-random-server-button" style="position:absolute;right:0px;top:4px;width:50px;min-width:50px;height:50px;min-height:50px;padding:5px;transform:scale(0.6);" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width roproquickjoin" data-testid="play-button"><div class="quick-game-search-tooltip" style="display:none;position:absolute;width:auto;background-color:#191B1D;color:white;top:-30px;right:-20px;font-size:13px;padding:5px;border-radius:5px;">${randomServerTooltip}</div><span style="margin-left:0px;transform:scale(0.75);filter:invert(1);background-image:url(${chrome.runtime.getURL('/images/random_server.svg')});background-size: 36px 36px;" class="icon-common-play"></span></button></div></a></li>`
					search = document.getElementsByClassName('navbar-search')
				if (search.length > 0) {
					options = search[0].getElementsByClassName('navbar-search-option')
					var experiences = null
					for (var i = 0; i < options.length; i++) {
						if (
							options[i].getElementsByTagName('a').length > 0 &&
							(
								options[i].getElementsByTagName('a')[0].href.includes('/discover') ||
								options[i].getElementsByTagName('a')[0].href.includes('/charts')
							)
						) {
							experiences = options[i]
							break
						}
					}
					if (experiences != null) {
						flag = false
						if ($('.ropro-quick-game-search').length > 0) {
							if (parseInt($('.ropro-quick-game-search').get(0).getAttribute('universeId')) == game.universeId) {
								flag = true
							}
						}
						$('.ropro-quick-game-search').remove()
						div = document.createElement('div')
						// eslint-disable-next-line no-unsanitized/property -- HTML built from extension-internal data (stripTags-sanitized names, parseInt-validated IDs, chrome.runtime.getURL)
						div.innerHTML = quicksearchHTML;
						quicksearchLi = div.childNodes[0]
						if (showRandomServer !== true) {
							$(quicksearchLi).find('#ropro-quick-random-server-button').remove()
							$(quicksearchLi).find('#ropro-quick-play-button').css('right', '0px').find('.quick-game-search-tooltip').css('right', '-20px')
						}
						quicksearchLi.setAttribute('universeId', parseInt(game.universeId))
						insertAfter(quicksearchLi, experiences)
						if (flag == false) {
							setTimeout(function(){
								quicksearchLi.classList.add('loaded')
							}, 10)
						} else {
							quicksearchLi.classList.add('loaded')
						}
						if (game.universeId in thumbnailsDict) {
							thumbnails = thumbnailsDict[game.universeId]
						} else {
							thumbnails = await fetchThumbnail(game.universeId)
							thumbnailsDict[game.universeId] = thumbnails
						}
						if (query == $("#navbar-search-input").val() && thumbnails.data.length > 0) {
							thumbnail = thumbnails.data[0].imageUrl
							gameIcon = quicksearchLi.getElementsByClassName('ropro-quick-search-game-icon')
							if (gameIcon.length > 0) {
								var safeGameThumbnail = normalizeQuickPlayAssetThumbnailUrl(thumbnail)
								if (safeGameThumbnail != null) {
									gameIcon[0].src = safeGameThumbnail
								}
								gameIcon[0].style.opacity = 1
							}
						}
							var quickSearchAnchor = document.getElementById('ropro-quick-search-link')
							var randomServerButton = document.getElementById('ropro-quick-random-server-button')
							var quickPlayButton = document.getElementById('ropro-quick-play-button')
							if (randomServerButton != null) {
								randomServerButton.addEventListener('mouseenter', function() {
									quickSearchAnchor.href = quickRandomServerPlaceLink
								})
								randomServerButton.addEventListener('mouseleave', function() {
									quickSearchAnchor.href = quickSearchPlaceLink
								})
							}
							quickPlayButton.addEventListener('mouseenter', function() {
								quickSearchAnchor.href = quickPlayPlaceLink
							})
							quickPlayButton.addEventListener('mouseleave', function() {
								quickSearchAnchor.href = quickSearchPlaceLink
							})
						document.getElementById('ropro-quick-search-link').addEventListener('click', function() {
							RoProBreadcrumb.log('interaction', 'click', {
								feature: 'experienceQuickSearch',
								element: 'quick_search_link',
								tag: 'A',
								page: location.pathname
							});
							setLocalStorage('quickSearchLinkClicked', Date.now())
						})
					}
				}
			}
		} else if (query.length == 0) {
			currentQueryExperience = ""
		}
	}
}

async function handleItemInput(e) {
	if ($("#navbar-search-input").val() != "") {
		if (e.type == "keydown" && e.originalEvent.code == "ArrowUp" && $('.ropro-quick-item-search').length > 0) {
			if ($('.ropro-quick-item-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-item-search').get(0).classList.remove('new-selected')
			} else {
				nextsibling = $('.ropro-quick-item-search').get(0).nextElementSibling
				if (nextsibling.classList.contains('new-selected')) {
					e.stopPropagation()
					nextsibling.classList.remove('new-selected')
					$('.ropro-quick-item-search').get(0).classList.add('new-selected')
				}
			}
		}
		if (e.type == "keydown" &&  e.originalEvent.code == "ArrowDown" && $('.ropro-quick-item-search').length > 0) {
			if ($('.ropro-quick-item-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-item-search').get(0).classList.remove('new-selected')
			} else {
				experiences = $('.ropro-quick-item-search').get(0).previousElementSibling
				if (experiences.classList.contains('new-selected')) {
					e.stopPropagation()
					experiences.classList.remove('new-selected')
					$('.ropro-quick-item-search').get(0).classList.add('new-selected')
				}
			}
		}
	}
	if (e.type != "keydown") {
		if (e.type == "keyup" && e.originalEvent.code == "Enter" && $('.ropro-quick-item-search').length > 0) {
			if ($('.ropro-quick-item-search').get(0).classList.contains('new-selected')) {
				$('.ropro-quick-item-search a').get(0).click()
				e.stopPropagation()
				return
			}
		}
		var query = $("#navbar-search-input").val();
		if (query.length > 0 && query != currentQueryItem) {
			currentQueryItem = query
			if (query in queryDictItem) {
				var item = queryDictItem[query]
			} else {
				var item = await getItemSearch(query)
				queryDictItem[query] = item
			}
			if (query == $("#navbar-search-input").val() && item != null) {
				var itemJSON = normalizeQuickPlayItemJson(item.json)
				if (itemJSON == null || itemJSON.length == 0) {
					return
				}
				var itemName = typeof itemJSON[0] == "string" ? itemJSON[0] : ""
				var itemRap = parseQuickPlayItemMetric(itemJSON[8], 0)
				var itemValue = parseQuickPlayItemMetric(itemJSON[16], itemRap)
				var rapLabel = stripTags("RAP:")
				var valueLabel = stripTags("Value:")
				var quickSearchIsBundle = itemJSON[18] === 1
				var quickSearchRobloxUrl = (buildRobloxItemUrl(item.id, quickSearchIsBundle) || `https://www.roblox.com/catalog/${parseInt(item.id)}/item`) + "#ropro-quick-item-search"
				var quickSearchRolimonsUrl = buildRolimonsItemUrl(item.id, quickSearchIsBundle) || `https://www.rolimons.com/item/${parseInt(item.id)}`
				quicksearchHTML = `<li style="height:0px;position:relative;" itemid="${parseInt(item.id)}" class="ropro-quick-item-search quick-item-search navbar-search-option rbx-clickable-li"><a id="ropro-quick-item-link" href="${quickSearchRobloxUrl}" style="height:57px;position:relative;display:flex;align-items:center;padding-top:0px;padding-bottom:0px;"><div style="position:relative;display:inline-block;width:36px;height:36px;margin:-6px 6px -6px 0;border-radius:2px;background-color:${$('.dark-theme').length > 0 ? '#343638' : '#C3C5C6'};"><span><img class="ropro-quick-search-item-icon" style="width:100%;height:100%;opacity:0;transition:opacity .5s ease;" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="></span></div><div><div style="max-width:300px;font-size: 16px; font-weight:300;white-space:nowrap;overflow:hidden;text-overflow: ellipsis;"><b>${stripTags(itemName)}</b></div><div style="display:inline-block!important;"><span style="font-size:11px;" class="info-label" title=""><b>${rapLabel}</b> ${kFormatter(itemRap)}  <b>${valueLabel}</b> ${kFormatter(itemValue)}</span></div></div></a><div style="width:30px;height:30px;position:absolute;top:15px;right:10px;"><button id="ropro-rolimons-button" type="button" style="width:50px;min-width:50px;height:50px;min-height:50px;padding:5px;transform:scale(0.6);background-color:#0084DD;margin-top:-10px;margin-left:-10px;" class="btn-full-width btn-common-play-game-lg btn-primary-md btn-min-width"><a href="${quickSearchRolimonsUrl}" style="padding:10px;padding-bottom:5px;transform:scale(1.2);"><img src="${chrome.runtime.getURL('/images/rolimons_icon_white.png')}" style="margin-left:2px;width:20px;margin-top:-7px;"></a></button></div></li>`
				search = document.getElementsByClassName('navbar-search')
				if (search.length > 0) {
					options = search[0].getElementsByClassName('navbar-search-option')
					var avatarShop = null
					for (var i = 0; i < options.length; i++) {
						if (options[i].getElementsByTagName('a').length > 0 && options[i].getElementsByTagName('a')[0].href.includes('/catalog')) {
							avatarShop = options[i]
							break
						}
					}
					if (avatarShop != null) {
						flag = false
						if ($('.ropro-quick-item-search').length > 0) {
							if (parseInt($('.ropro-quick-item-search').get(0).getAttribute('itemid')) == item.id) {
								flag = true
							}
						}
						$('.ropro-quick-item-search').remove()
						div = document.createElement('div')
						// eslint-disable-next-line no-unsanitized/property -- HTML built from extension-internal data (stripTags-sanitized names, parseInt-validated IDs, chrome.runtime.getURL)
						div.innerHTML = quicksearchHTML;
						var quicksearchLi = div.childNodes[0]
						quicksearchLi.setAttribute('itemid', parseInt(item.id))
						insertAfter(quicksearchLi, avatarShop)
						if (flag == false) {
							setTimeout(function(){
								quicksearchLi.classList.add('loaded')
							}, 10)
						} else {
							quicksearchLi.classList.add('loaded')
						}
						if (query == $("#navbar-search-input").val()) {
							var thumbnail = null
							var normalizedItemId = parseInt(item.id)
							var thumbnailCacheKey = normalizedItemId + (quickSearchIsBundle ? ":bundle" : ":asset")
							if (Object.prototype.hasOwnProperty.call(itemThumbnailsDict, thumbnailCacheKey)) {
								thumbnail = itemThumbnailsDict[thumbnailCacheKey]
							} else {
								thumbnail = normalizeQuickPlayAssetThumbnailUrl(await fetchItemThumbnail(normalizedItemId, quickSearchIsBundle))
								itemThumbnailsDict[thumbnailCacheKey] = thumbnail
							}
							var itemIcon = quicksearchLi.getElementsByClassName('ropro-quick-search-item-icon')
							if (itemIcon.length > 0 && thumbnail != null && query == $("#navbar-search-input").val()) {
								var safeItemThumbnail = normalizeQuickPlayAssetThumbnailUrl(thumbnail)
								if (safeItemThumbnail != null) {
									itemIcon[0].src = safeItemThumbnail
								}
								itemIcon[0].style.opacity = 1
							}
						}
					}
				}
			}
		} else if (query.length == 0) {
			currentQueryItem = ""
		}
	}
}

