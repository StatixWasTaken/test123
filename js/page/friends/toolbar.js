
function ensureRoProMutualToolbar(mutualsTab, dropdownRoot) {
	var headerContainer = mutualsTab.getElementsByClassName('container-header')[0]
	if (headerContainer == null) {
		return
	}
	headerContainer.style.display = "flex"
	headerContainer.style.flexDirection = "row"
	headerContainer.style.flexWrap = "nowrap"
	headerContainer.style.alignItems = "center"
	headerContainer.style.justifyContent = "space-between"
	headerContainer.style.gap = "12px"
	var subtitleNode = headerContainer.querySelector('.friends-subtitle')
	if (subtitleNode != null) {
		subtitleNode.style.paddingRight = "14px"
		subtitleNode.style.marginRight = "14px"
		subtitleNode.style.marginBottom = "0px"
		subtitleNode.style.flex = "0 1 auto"
	}
	var legacyFilters = headerContainer.getElementsByClassName('friends-filter')
	while (legacyFilters.length > 0) {
		legacyFilters[0].remove()
	}
	var toolbar = document.getElementById('roproMutualToolbar')
	if (toolbar == null) {
		toolbar = document.createElement('div')
		toolbar.id = 'roproMutualToolbar'
		toolbar.style.display = "flex"
		toolbar.style.flexWrap = "wrap"
		toolbar.style.gap = "10px"
		toolbar.style.justifyContent = "flex-end"
		toolbar.style.alignItems = "center"
		toolbar.style.marginTop = "0px"
		toolbar.style.marginLeft = "12px"
		toolbar.style.flex = "1 1 auto"
		headerContainer.appendChild(toolbar)
	} else if (toolbar.parentNode !== headerContainer) {
		headerContainer.appendChild(toolbar)
	}
	var toolbarChildren = Array.from(toolbar.children)
	for (var toolbarIndex = 0; toolbarIndex < toolbarChildren.length; toolbarIndex++) {
		var childNode = toolbarChildren[toolbarIndex]
		if (childNode.id != 'roproMutualSearchGroup' && childNode.id != 'mutualDropdown') {
			childNode.remove()
		}
	}

	var searchPlaceholder = "Search Mutuals"
	var clearSearchLabel = "Clear Search"
	var searchWrapper = document.getElementById('roproMutualSearchGroup')
	if (searchWrapper == null) {
		searchWrapper = document.createElement('div')
		searchWrapper.id = 'roproMutualSearchGroup'
		searchWrapper.className = "friends-filter-searchbar-container form-control input-field"
		var searchIcon = document.createElement('span')
		searchIcon.className = "icon-search"
		searchIcon.setAttribute("aria-hidden", "true")
		var searchInputEl = document.createElement('input')
		searchInputEl.id = "roproMutualSearchInput"
		searchInputEl.className = "friends-filter-searchbar-input"
		searchInputEl.type = "text"
		searchInputEl.placeholder = searchPlaceholder
		var searchClearBtn = document.createElement('button')
		searchClearBtn.id = "roproMutualSearchClear"
		searchClearBtn.type = "button"
		searchClearBtn.setAttribute("aria-label", clearSearchLabel)
		searchClearBtn.title = clearSearchLabel
		searchClearBtn.textContent = "X"
		searchWrapper.appendChild(searchIcon)
		searchWrapper.appendChild(searchInputEl)
		searchWrapper.appendChild(searchClearBtn)
	}
	searchWrapper.style.width = "auto"
	searchWrapper.style.maxWidth = "340px"
	searchWrapper.style.flex = "1 1 200px"
	searchWrapper.style.display = "flex"
	searchWrapper.style.alignItems = "center"
	searchWrapper.style.gap = "8px"
	if (searchWrapper.parentNode !== toolbar) {
		toolbar.appendChild(searchWrapper)
	}
	var searchInput = getRoProMutualSearchInput()
	if (searchInput != null) {
		searchInput.placeholder = searchPlaceholder
		searchInput.style.marginTop = "0px"
		searchInput.style.flex = "1 1 auto"
		searchInput.style.minWidth = "0px"
		searchInput.style.border = "0px"
		searchInput.style.outline = "none"
		searchInput.style.boxShadow = "none"
		if (searchInput.getAttribute('data-ropro-bound') != "true") {
			searchInput.setAttribute('data-ropro-bound', "true")
			searchInput.addEventListener('input', function() {
				updateRoProMutualSearchClearButtonState()
				applyRoProMutualSearchAndPagination(true)
			})
		}
	}
	var searchClearButton = getRoProMutualSearchClearButton()
	if (searchClearButton != null) {
		searchClearButton.style.flex = "0 0 auto"
		searchClearButton.style.marginLeft = "2px"
		searchClearButton.style.padding = "0px"
		searchClearButton.style.border = "0px"
		searchClearButton.style.background = "transparent"
		searchClearButton.style.fontSize = "13px"
		searchClearButton.style.fontWeight = "700"
		searchClearButton.style.lineHeight = "1"
		searchClearButton.style.color = "inherit"
		if (searchClearButton.getAttribute('data-ropro-bound') != "true") {
			searchClearButton.setAttribute('data-ropro-bound', "true")
			searchClearButton.addEventListener('click', function() {
				RoProBreadcrumb.log('interaction', 'click', {
					feature: 'mutualFriends',
					element: 'mutual_search_clear',
					tag: 'BUTTON',
					page: location.pathname
				});
				var input = getRoProMutualSearchInput()
				if (input == null) {
					return
				}
				if (input.value.length == 0) {
					updateRoProMutualSearchClearButtonState()
					return
				}
				input.value = ""
				updateRoProMutualSearchClearButtonState()
				applyRoProMutualSearchAndPagination(true)
			})
		}
		updateRoProMutualSearchClearButtonState()
	}

	var dropdownNode = dropdownRoot != null ? dropdownRoot : document.getElementById('mutualDropdown')
	if (dropdownNode != null) {
		dropdownNode.style.overflow = "visible"
		dropdownNode.style.borderRadius = "0px"
		dropdownNode.style.float = "none"
		dropdownNode.style.marginLeft = "0px"
		dropdownNode.style.width = "220px"
		dropdownNode.style.flex = "0 0 220px"
		if (dropdownNode.parentNode !== toolbar) {
			toolbar.appendChild(dropdownNode)
		}
	}
}
