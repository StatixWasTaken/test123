
function addMutualsDropdown(mutualsTab) {
    var dropdownRoot = document.getElementById('mutualDropdown')
    if (dropdownRoot == null) {
        var mutualDropdownHTML = `<div id="mutualDropdown" style="overflow:visible;border-radius:0px;" class="input-group-btn group-dropdown">
    <button style="border-radius:0px;" type="button" class="input-dropdown-btn" data-toggle="dropdown" aria-expanded="false">
    <span style="font-size:14px;" id="customLabel" class="mutual-selection-label rbx-selection-label ng-binding" ng-bind="layout.selectedTab.label">Mutual Friends</span>
    <span class="icon-down-16x16"></span></button>
    <ul style="max-height:1000px;" id="mutualOptions" data-toggle="dropdown-menu" class="dropdown-menu" role="menu">
    <li class="mutual-button" data-mutual-type="friends">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Friends</span>
    </a></li><li class="mutual-button" data-mutual-type="following">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Following</span>
    </a></li><li class="mutual-button" data-mutual-type="followers">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Followers</span>
    </a></li><li class="mutual-button" data-mutual-type="favoriteGames">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Favorite Games</span>
    </a></li><!--<li class="mutual-button" data-mutual-type="badges">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Badges</span>
    </a></li>--><li class="mutual-button" data-mutual-type="communities">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Communities</span>
    </a></li><li class="mutual-button" data-mutual-type="items">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Items</span>
    </a></li><li class="mutual-button" data-mutual-type="limiteds">
    <a class="customChoice">
        <span style="font-size:14px;" ng-bind="tab.label" class="mutual-text ng-binding">Mutual Limiteds</span>
    </a></li></ul></div>`
        var div = document.createElement('div')
        // eslint-disable-next-line no-unsanitized/property -- literal HTML template with no user input
        div.innerHTML += mutualDropdownHTML
        dropdownRoot = div.childNodes[0]
    }
    ensureRoProMutualToolbar(mutualsTab, dropdownRoot)
    ensureRoProMutualPager(mutualsTab)
    var mutualButtons = dropdownRoot.getElementsByClassName('mutual-button')
    for (var i = 0; i < mutualButtons.length; i++) {
        var button = mutualButtons[i]
        var buttonTextNodes = button.getElementsByClassName('mutual-text')
        var buttonLabel = buttonTextNodes.length > 0 ? stripTags(buttonTextNodes[0].innerText || "").trim() : ""
        var mutualType = button.dataset.mutualType || ""
        var isLockedMutualType = mutualType.length > 0 && !isFriendsVisualGateAllowed(moreMutualsGate) && mutualType !== "friends"
        button.style.display = isLockedMutualType && !roproMutualTypeLockHasAction(moreMutualsGate) ? "none" : ""
        button.classList.toggle("ropro-mutual-option-locked", isLockedMutualType)
        button.setAttribute("data-ropro-locked", isLockedMutualType ? "true" : "false")
        var buttonChoiceNode = button.getElementsByClassName('customChoice')[0]
        if (buttonChoiceNode != null) {
            buttonChoiceNode.setAttribute('aria-disabled', isLockedMutualType ? "true" : "false")
        }
        if (button.getAttribute('data-ropro-bound') == "true") {
            continue
        }
        button.setAttribute('data-ropro-bound', "true")
        button.addEventListener('click', async function(e) {
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'mutualFriends',
                element: 'mutual_friends_tab_button',
                tag: 'BUTTON',
                page: location.pathname
            });
            var textNodes = this.getElementsByClassName('mutual-text')
            if (textNodes.length == 0) {
                return
            }
            var selectedLabel = stripTags(textNodes[0].innerText || "").trim()
            if (selectedLabel.length == 0) {
                return
            }
            var selectedMutualType = this.dataset.mutualType || ""
            if (selectedMutualType !== "friends") {
                var gateState = await refreshMoreMutualsGateState()
                if (!isFriendsVisualGateAllowed(gateState)) {
                    if (e != null && typeof e.preventDefault == "function") {
                        e.preventDefault()
                    }
                    if (isFriendsVisualGateUpsellEligible(gateState)) {
                        upgradeModal()
                    } else {
                        showFriendsVisualGateIssue(gateState)
                    }
                    return
                }
            }
            var selectionNode = document.getElementsByClassName("mutual-selection-label")[0]
            if (selectionNode != null) {
                selectionNode.innerText = selectedLabel
            }
            var mutualTypeToLoadKey = {
                friends: "Mutual Friends", following: "Mutual Following", followers: "Mutual Followers",
                favoriteGames: "Mutual Favorite Games", badges: "Mutual Badges",
                communities: "Mutual Communities", items: "Mutual Items", limiteds: "Mutual Limiteds"
            }
            var loadKey = mutualTypeToLoadKey[selectedMutualType] || selectedLabel
            loadMutuals(loadKey)
        })
    }
}

function ensureMutualsTabStructure(mutualsTab) {
    while (mutualsTab.firstChild != null) {
        mutualsTab.removeChild(mutualsTab.firstChild)
    }
    var pane = document.createElement('div')
    pane.setAttribute('role', 'tabpanel')
    pane.setAttribute('class', 'subtract-item tab-pane active')
    var section = document.createElement('div')
    section.setAttribute('class', 'friends-content section')
	var headerContainer = document.createElement('div')
	headerContainer.setAttribute('class', 'container-header')
	headerContainer.style.display = "flex"
	headerContainer.style.flexDirection = "row"
	headerContainer.style.flexWrap = "nowrap"
	headerContainer.style.alignItems = "center"
	headerContainer.style.justifyContent = "space-between"
	headerContainer.style.gap = "12px"
	var subtitleContainer = document.createElement('h2')
	subtitleContainer.setAttribute('class', 'friends-subtitle')
	var mutualFriendsHeader = stripTags("Mutual Friends")
	var mutualHeaderSpan = document.createElement('span')
	mutualHeaderSpan.id = "mutualHeader"
	mutualHeaderSpan.textContent = mutualFriendsHeader
	var mutualCountWrapper = document.createElement('span')
	mutualCountWrapper.id = "mutualCountWrapper"
	mutualCountWrapper.style.display = "none"
	mutualCountWrapper.appendChild(document.createTextNode(" ("))
	var mutualNumberSpan = document.createElement('span')
	mutualNumberSpan.id = "mutualNumber"
	mutualCountWrapper.appendChild(mutualNumberSpan)
	mutualCountWrapper.appendChild(document.createTextNode(")"))
	subtitleContainer.appendChild(mutualHeaderSpan)
	subtitleContainer.appendChild(mutualCountWrapper)
	subtitleContainer.style.paddingRight = "14px"
	subtitleContainer.style.marginRight = "14px"
	subtitleContainer.style.marginBottom = "0px"
	subtitleContainer.style.flex = "0 1 auto"
	headerContainer.appendChild(subtitleContainer)
    section.appendChild(headerContainer)
    var cardsList = document.createElement('ul')
    cardsList.setAttribute('class', 'hlist avatar-cards')
    section.appendChild(cardsList)
    pane.appendChild(section)
    mutualsTab.appendChild(pane)
    var searchEmpty = document.getElementById('roproMutualSearchEmpty')
    if (searchEmpty != null) {
        searchEmpty.remove()
    }
    var mutualPager = document.getElementById('roproMutualPager')
    if (mutualPager != null) {
        mutualPager.remove()
    }
    ensureRoProMutualPager(mutualsTab)
}

function shouldOpenRoProMutualsFromHash() {
    return typeof window.location.hash == "string" && window.location.hash.indexOf("#mutuals") >= 0
}

function positionRoProMutualTabButton(tabs, mutualTabButton) {
    if (tabs == null || mutualTabButton == null) {
        return
    }
    var followersTab = tabs.querySelector('#followers')
    if (followersTab != null) {
        if (followersTab.nextElementSibling !== mutualTabButton) {
            tabs.insertBefore(mutualTabButton, followersTab.nextSibling)
        }
        return
    }
    if (tabs.lastElementChild !== mutualTabButton) {
        tabs.appendChild(mutualTabButton)
    }
}

function showRoProRobloxFriendsTabContent(defaultTabContent, mutualsTab) {
    defaultTabContent.style.visibility = "visible"
    defaultTabContent.style.display = "block"
    mutualsTab.style.display = "none"
}

var roproMutualsHashSyncBound = false

function closeRoProMutualsTabForRobloxHash() {
    if (shouldOpenRoProMutualsFromHash()) {
        return
    }
    var mutualTabNode = document.getElementById('mutuals')
    var defaultTabNode = document.getElementsByClassName('tab-content rbx-tab-content')[0]
    var mutualsTabNode = document.getElementsByClassName('mutuals-tab-content')[0]
    if (mutualTabNode == null || defaultTabNode == null || mutualsTabNode == null || mutualsTabNode.style.display == "none") {
        return
    }
    showRoProRobloxFriendsTabContent(defaultTabNode, mutualsTabNode)
    var mutualAnchor = mutualTabNode.getElementsByTagName('a')[0]
    if (mutualAnchor != null) {
        mutualAnchor.classList.remove("active")
    }
}

function activateRoProMutualsTab(mutualTabButton, defaultTabContent, mutualsTab) {
    $('.subtract-item.rbx-tab a').removeClass("active")
    if (mutualTabButton != null && mutualTabButton.getElementsByTagName('a').length > 0) {
        mutualTabButton.getElementsByTagName('a')[0].classList.add("active")
    }
    if (defaultTabContent != null) {
        defaultTabContent.style.visibility = "visible"
        defaultTabContent.style.display = "none"
    }
    if (mutualsTab != null) {
        mutualsTab.style.display = "block"
    }
}

function addMutualsTab(attempt = 0) {
    var tabs = document.getElementsByClassName('nav nav-tabs')[0]
    var defaultTabContent = document.getElementsByClassName('tab-content rbx-tab-content')[0]
    if (tabs == null || defaultTabContent == null) {
        if (attempt < 25) {
            setTimeout(function() {
                addMutualsTab(attempt + 1)
            }, 400)
        } else if (defaultTabContent != null) {
            defaultTabContent.style.visibility = "visible"
        }
        return
    }
    var tabsHydrated = tabs.querySelector('#friends') != null && tabs.querySelector('#following') != null && tabs.querySelector('#followers') != null
    if (!tabsHydrated && attempt < 25) {
        setTimeout(function() {
            addMutualsTab(attempt + 1)
        }, 200)
        return
    }
    var mutualTabButton = document.getElementById('mutuals')
    var mutualsTab = document.getElementsByClassName('mutuals-tab-content')[0]
    if (mutualTabButton != null && mutualsTab == null) {
        mutualTabButton.remove()
        mutualTabButton = null
    }
    if (mutualsTab != null && mutualTabButton == null) {
        mutualsTab.remove()
        mutualsTab = null
    }
    if (mutualTabButton == null) {
        mutualTabButton = document.createElement("li")
        mutualTabButton.setAttribute("id", "mutuals")
        mutualTabButton.setAttribute("role", "tab")
        mutualTabButton.setAttribute("class", "subtract-item rbx-tab")
        var mutualsTabLabel = stripTags("Mutuals")
        var mutualsTabHTML = '<a class="rbx-tab-heading"><span class="text-lead">' + mutualsTabLabel + '</span><span class="rbx-tab-subtitle"></span></a>'
        // eslint-disable-next-line no-unsanitized/property -- literal HTML template with no user input
        mutualTabButton.innerHTML += mutualsTabHTML
    }
    positionRoProMutualTabButton(tabs, mutualTabButton)
    if (mutualsTab == null) {
        mutualsTab = document.createElement('div')
        mutualsTab.setAttribute("class", "tab-content mutuals-tab-content")
        mutualsTab.style.display = "none"
        ensureMutualsTabStructure(mutualsTab)
        defaultTabContent.parentNode.appendChild(mutualsTab)
        mutualsTab.setAttribute('data-ropro-mutuals-loaded', "false")
    } else if (
        mutualsTab.getElementsByClassName('hlist avatar-cards').length == 0 ||
        mutualsTab.querySelector('#mutualHeader') == null ||
        mutualsTab.querySelector('#mutualNumber') == null ||
        mutualsTab.getElementsByClassName('friends-filter').length > 0 ||
        mutualsTab.getElementsByClassName('section-content-off').length > 0
    ) {
        ensureMutualsTabStructure(mutualsTab)
        mutualsTab.setAttribute('data-ropro-mutuals-loaded', "false")
    }
    $('.subtract-item.rbx-tab').css("min-width", "25%")
    if (tabs.getAttribute('data-ropro-mutuals-bound') != "true") {
        tabs.setAttribute('data-ropro-mutuals-bound', "true")
        tabs.addEventListener('click', function(event) {
            var clickedTab = event.target.closest('.subtract-item.rbx-tab')
            if (clickedTab == null) {
                return
            }
            var mutualTabNode = document.getElementById('mutuals')
            var defaultTabNode = document.getElementsByClassName('tab-content rbx-tab-content')[0]
            var mutualsTabNode = document.getElementsByClassName('mutuals-tab-content')[0]
            if (mutualTabNode == null || defaultTabNode == null || mutualsTabNode == null) {
                return
            }
            if (clickedTab.id == "mutuals") {
                activateRoProMutualsTab(mutualTabNode, defaultTabNode, mutualsTabNode)
                return
            }
            showRoProRobloxFriendsTabContent(defaultTabNode, mutualsTabNode)
            $('.subtract-item.rbx-tab a').removeClass("active")
            var tabAnchors = clickedTab.getElementsByTagName('a')
            if (tabAnchors.length > 0) {
                tabAnchors[0].classList.add("active")
            }
        }, {passive: true})
    }
    if (!roproMutualsHashSyncBound) {
        roproMutualsHashSyncBound = true
        window.addEventListener('hashchange', closeRoProMutualsTabForRobloxHash)
    }
    addMutualsDropdown(mutualsTab)
    if (mutualsTab.getAttribute('data-ropro-mutuals-loaded') != "true") {
        mutualsTab.setAttribute('data-ropro-mutuals-loaded', "true")
        loadMutuals("Mutual Friends")
    }
    if (shouldOpenRoProMutualsFromHash()) {
        activateRoProMutualsTab(mutualTabButton, defaultTabContent, mutualsTab)
    } else {
        defaultTabContent.style.visibility = "visible"
    }
}

