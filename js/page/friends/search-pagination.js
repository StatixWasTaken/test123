var ROPRO_MUTUALS_PAGE_SIZE = 24
var roproMutualCurrentPage = 0
var roproMutualLoadRenderToken = 0
var roproMutualLoadingSpinnerHTML = buildRoProLoader({className: "ropro-branded-loader-centered-section"})

function getRoProMutualSearchInput() {
	return document.getElementById('roproMutualSearchInput')
}

function getRoProMutualSearchClearButton() {
	return document.getElementById('roproMutualSearchClear')
}

function updateRoProMutualSearchClearButtonState() {
	var searchInput = getRoProMutualSearchInput()
	var searchClearButton = getRoProMutualSearchClearButton()
	if (searchInput == null || searchClearButton == null) {
		return
	}
	var hasQuery = typeof searchInput.value == "string" && searchInput.value.trim().length > 0
	searchClearButton.disabled = !hasQuery
	searchClearButton.style.opacity = hasQuery ? "1" : "0.5"
	searchClearButton.style.cursor = hasQuery ? "pointer" : "default"
}

function resetRoProMutualSearchState() {
	roproMutualCurrentPage = 0
	var searchInput = getRoProMutualSearchInput()
	if (searchInput != null) {
		searchInput.value = ""
	}
	updateRoProMutualSearchClearButtonState()
}

function getRoProMutualCardEntries(cardsContainer) {
	if (cardsContainer == null) {
		return []
	}
	return Array.from(cardsContainer.querySelectorAll('li.avatar-card'))
}

function getRoProMutualSearchQuery() {
	var input = getRoProMutualSearchInput()
	if (input == null || typeof input.value != "string") {
		return ""
	}
	return stripTags(input.value).trim().toLowerCase()
}

function cardMatchesRoProMutualQuery(card, query) {
	if (card == null) {
		return false
	}
	if (typeof query != "string" || query.length == 0) {
		return true
	}
	var cardText = stripTags(card.textContent || "").trim().toLowerCase()
	if (cardText.length == 0) {
		return false
	}
	return cardText.indexOf(query) >= 0
}

function ensureRoProMutualSearchEmptyState(cardsContainer) {
	var existing = document.getElementById('roproMutualSearchEmpty')
	if (existing != null) {
		return existing
	}
	var empty = document.createElement('div')
	empty.id = 'roproMutualSearchEmpty'
	empty.style.marginTop = "20px"
	empty.style.textAlign = "center"
	empty.style.display = "none"
	empty.textContent = "No mutuals match your search."
	if (cardsContainer != null && cardsContainer.parentNode != null) {
		cardsContainer.parentNode.insertBefore(empty, cardsContainer.nextSibling)
	} else if (cardsContainer != null) {
		cardsContainer.appendChild(empty)
	}
	return empty
}

function normalizeRoProMutualCardsMarkup(cardsContainer) {
	if (cardsContainer == null) {
		return
	}
	var directChildren = Array.from(cardsContainer.children)
	for (var i = 0; i < directChildren.length; i++) {
		var child = directChildren[i]
		if (child == null || typeof child.tagName != "string") {
			continue
		}
		var tagName = child.tagName.toUpperCase()
		var shouldWrapNode = tagName == "DIV" || tagName == "SPAN"
		if (!shouldWrapNode) {
			continue
		}
		var wrapper = document.createElement('li')
		wrapper.className = "list-item ropro-mutual-inline"
		wrapper.style.width = "100%"
		wrapper.style.float = "none"
		cardsContainer.replaceChild(wrapper, child)
		wrapper.appendChild(child)
	}
}

function updateRoProMutualPagerState(totalMatched) {
	var pager = document.getElementById('roproMutualPager')
	var pageInfo = document.getElementById('roproMutualPageInfo')
	var prevButton = document.getElementById('roproMutualPrevPage')
	var nextButton = document.getElementById('roproMutualNextPage')
	if (pager == null || pageInfo == null || prevButton == null || nextButton == null) {
		return
	}
	var totalPages = Math.max(1, Math.ceil(totalMatched / ROPRO_MUTUALS_PAGE_SIZE))
	if (roproMutualCurrentPage >= totalPages) {
		roproMutualCurrentPage = totalPages - 1
	}
	if (roproMutualCurrentPage < 0) {
		roproMutualCurrentPage = 0
	}
	if (totalMatched <= ROPRO_MUTUALS_PAGE_SIZE) {
		pager.style.display = "none"
	} else {
		pager.style.display = "flex"
	}
	pageInfo.textContent = `Page ${roproMutualCurrentPage + 1} of ${totalPages}`
	prevButton.disabled = roproMutualCurrentPage <= 0
	nextButton.disabled = roproMutualCurrentPage >= totalPages - 1
}

function applyRoProMutualSearchAndPagination(resetPage = false) {
	var mutualTab = document.getElementsByClassName('mutuals-tab-content')[0]
	if (mutualTab == null) {
		return
	}
	var cardsContainer = mutualTab.getElementsByClassName('hlist avatar-cards')[0]
	if (cardsContainer == null) {
		return
	}
	normalizeRoProMutualCardsMarkup(cardsContainer)
	var cardEntries = getRoProMutualCardEntries(cardsContainer)
	if (cardEntries.length == 0) {
		updateRoProMutualPagerState(0)
		var emptyState = document.getElementById('roproMutualSearchEmpty')
		if (emptyState != null) {
			emptyState.style.display = "none"
		}
		return
	}
	if (resetPage) {
		roproMutualCurrentPage = 0
	}
	var query = getRoProMutualSearchQuery()
	var matchedCards = []
	for (var i = 0; i < cardEntries.length; i++) {
		if (cardMatchesRoProMutualQuery(cardEntries[i], query)) {
			matchedCards.push(cardEntries[i])
		}
	}
	var totalMatched = matchedCards.length
	updateRoProMutualPagerState(totalMatched)
	var startIndex = roproMutualCurrentPage * ROPRO_MUTUALS_PAGE_SIZE
	var endIndex = startIndex + ROPRO_MUTUALS_PAGE_SIZE
	for (var hideIndex = 0; hideIndex < cardEntries.length; hideIndex++) {
		cardEntries[hideIndex].style.display = "none"
	}
	for (var showIndex = 0; showIndex < matchedCards.length; showIndex++) {
		if (showIndex >= startIndex && showIndex < endIndex) {
			matchedCards[showIndex].style.display = ""
		}
	}
	var searchEmpty = ensureRoProMutualSearchEmptyState(cardsContainer)
	if (totalMatched == 0 && query.length > 0) {
		searchEmpty.style.display = "block"
	} else {
		searchEmpty.style.display = "none"
	}
	var mutualNumber = document.getElementById('mutualNumber')
	if (mutualNumber != null) {
		mutualNumber.innerText = String(totalMatched)
	}
}

function ensureRoProMutualPager(mutualsTab) {
	var cardsContainer = mutualsTab.getElementsByClassName('hlist avatar-cards')[0]
	if (cardsContainer == null) {
		return
	}
	var pager = document.getElementById('roproMutualPager')
	if (pager == null) {
		pager = document.createElement('div')
		pager.id = 'roproMutualPager'
		pager.style.display = "none"
		pager.style.marginTop = "16px"
		pager.style.gap = "8px"
		pager.style.alignItems = "center"
		pager.style.justifyContent = "center"
		var prevLabel = stripTags("Previous")
		var nextLabel = stripTags("Next")
		var pagerInitialLabel = stripTags("Page 1 of 1")
		var prevButtonEl = document.createElement("button")
		prevButtonEl.id = "roproMutualPrevPage"
		prevButtonEl.className = "btn-control-sm"
		prevButtonEl.type = "button"
		prevButtonEl.textContent = prevLabel
		var pageInfoEl = document.createElement("span")
		pageInfoEl.id = "roproMutualPageInfo"
		pageInfoEl.style.fontSize = "13px"
		pageInfoEl.style.minWidth = "120px"
		pageInfoEl.style.textAlign = "center"
		pageInfoEl.textContent = pagerInitialLabel
		var nextButtonEl = document.createElement("button")
		nextButtonEl.id = "roproMutualNextPage"
		nextButtonEl.className = "btn-control-sm"
		nextButtonEl.type = "button"
		nextButtonEl.textContent = nextLabel
		pager.appendChild(prevButtonEl)
		pager.appendChild(pageInfoEl)
		pager.appendChild(nextButtonEl)
		if (cardsContainer.parentNode != null) {
			cardsContainer.parentNode.appendChild(pager)
		} else {
			mutualsTab.appendChild(pager)
		}
	}
	var prevButton = document.getElementById('roproMutualPrevPage')
	var nextButton = document.getElementById('roproMutualNextPage')
	if (prevButton != null && prevButton.getAttribute('data-ropro-bound') != "true") {
		prevButton.setAttribute('data-ropro-bound', "true")
		prevButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'mutualFriends',
				element: 'mutual_page_prev',
				tag: 'BUTTON',
				text: 'Previous',
				page: location.pathname
			});
			roproMutualCurrentPage = Math.max(0, roproMutualCurrentPage - 1)
			applyRoProMutualSearchAndPagination(false)
		})
	}
	if (nextButton != null && nextButton.getAttribute('data-ropro-bound') != "true") {
		nextButton.setAttribute('data-ropro-bound', "true")
		nextButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'mutualFriends',
				element: 'mutual_page_next',
				tag: 'BUTTON',
				text: 'Next',
				page: location.pathname
			});
			roproMutualCurrentPage = roproMutualCurrentPage + 1
			applyRoProMutualSearchAndPagination(false)
		})
	}
}
