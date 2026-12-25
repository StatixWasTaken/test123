function getTradeOffersFilterItemIds() {
  var ids = [];
  var seen = {};
  var mergedFilters = offersState.filters.selectedItems.concat(offersState.filters.selectedTerms);
  for (var i = 0; i < mergedFilters.length; i++) {
    var item = mergedFilters[i];
    if (item == null || !Number.isFinite(parseInt(item.id, 10))) {
      continue;
    }
    var itemId = parseInt(item.id, 10);
    if (itemId === 0 || seen[String(itemId)]) {
      continue;
    }
    seen[String(itemId)] = true;
    ids.push(itemId);
  }
  return ids;
}

function buildTradeOffersQueryPayload(page) {
  var payload = { page: page };
  var filterItemIds = getTradeOffersFilterItemIds();
  if (filterItemIds.length > 0) {
    payload.item_ids = filterItemIds.slice(0, TRADE_OFFERS_FILTER_QUERY_ITEM_LIMIT);
  }
  payload.item_side = offersState.filters.side;
  payload.sort = offersState.filters.sort === "oldest" ? "oldest" : "newest";
  return payload;
}

function getTradeOffersQueryFilterOverflowCount() {
  return Math.max(0, getTradeOffersFilterItemIds().length - TRADE_OFFERS_FILTER_QUERY_ITEM_LIMIT);
}

function buildMyPostsQueryPayload(page) {
  return {
    page: page,
    sort: "newest",
    my_posts_only: true,
  };
}

function hasActiveTradeOffersFilters() {
  return getTradeOffersFilterItemIds().length > 0;
}

function ensureShellMounted() {
  if (offersState.ui.shell != null) {
    return;
  }
  var host =
    document.querySelector("#container-main .content") ||
    document.querySelector("#container-main") ||
    document.querySelector("main") ||
    document.body;
  if (host == null) {
    return;
  }
  var existing = document.querySelector(".ropro-trade-offers-shell");
  if (existing != null) {
    offersState.ui.shell = existing;
    offersState.ui.offersView = existing.querySelector(".ropro-trade-offers-tab-content-offers");
    offersState.ui.wishlistView = existing.querySelector(".ropro-trade-offers-tab-content-wishlist");
    offersState.ui.myPostsView = existing.querySelector(".ropro-trade-offers-tab-content-my-posts");
    offersState.ui.list = existing.querySelector(".ropro-trade-offers-tab-content-offers .ropro-trade-offers-list");
    offersState.ui.status = existing.querySelector(".ropro-trade-offers-tab-content-offers .ropro-trade-offers-status");
    offersState.ui.wishlistStatus = existing.querySelector(".ropro-trade-offers-wishlist-status");
    offersState.ui.myPostsStatus = existing.querySelector(".ropro-trade-offers-my-posts-status");
    offersState.ui.myPostsList = existing.querySelector(".ropro-trade-offers-my-posts-list");
    offersState.ui.loadMore = existing.querySelector(".ropro-trade-offers-tab-content-offers .ropro-trade-offers-load-more");
    offersState.ui.myPostsLoadMore = existing.querySelector(".ropro-trade-offers-my-posts-load-more");
    offersState.ui.lockBox = existing.querySelector(".ropro-trade-offers-lock");
    offersState.ui.postButton = existing.querySelector(".ropro-trade-offers-post-btn");
    offersState.ui.refreshButton = existing.querySelector(".ropro-trade-offers-refresh-btn");
    offersState.ui.addWishlistItemsButton = existing.querySelector(".ropro-trade-offers-add-wishlist-btn");
    offersState.ui.addMyItemsButton = existing.querySelector(".ropro-trade-offers-add-my-items-btn");
    offersState.ui.offersTabButton = existing.querySelector(".ropro-trade-offers-offers-tab-btn");
    offersState.ui.wishlistTabButton = existing.querySelector(".ropro-trade-offers-wishlist-tab-btn");
    offersState.ui.myPostsTabButton = existing.querySelector(".ropro-trade-offers-my-posts-tab-btn");
    offersState.ui.myPostsDeleteAllButton = existing.querySelector(".ropro-trade-offers-delete-all-btn");
    offersState.ui.filtersPanel = existing.querySelector(".ropro-trade-offers-filters");
    offersState.ui.appliedFiltersSection = existing.querySelector(".ropro-trade-offers-applied-filters");
    offersState.ui.appliedFilterChips = existing.querySelector(".ropro-trade-offers-filter-chips");
    offersState.ui.sideSelect = existing.querySelector(".ropro-trade-offers-side-select");
    offersState.ui.postCooldown = existing.querySelector(".ropro-trade-offers-post-cooldown");
    offersState.ui.wishlistCurrentList = existing.querySelector(".ropro-trade-offers-wishlist-current-list");
    ensureTradeOfferPostCooldownUi();
    renderTradeOfferTierAccessControls();
    setActiveTradeOffersTab(offersState.activeTab);
    renderTradeOfferPostControls();
    updateMyPostsDeleteAllButtonState();
    return;
  }

  var shell = document.createElement("div");
  shell.className = "ropro-trade-offers-shell";

  var header = document.createElement("div");
  header.className = "ropro-trade-offers-header";
  var headingBlock = document.createElement("div");
  headingBlock.className = "ropro-trade-offers-heading";
  var title = createRoProTitleHeading("ropro-trade-offers-title", 'Trade Board');
  var subtitle = document.createElement("p");
  subtitle.className = "ropro-trade-offers-subtitle";
  headingBlock.appendChild(title);
  headingBlock.appendChild(subtitle);

  var actions = document.createElement("div");
  actions.className = "ropro-trade-offers-actions";
  var refreshButton = document.createElement("button");
  refreshButton.type = "button";
  refreshButton.className = "ropro-trade-offers-refresh-btn";
  var refreshBoardLabel = "Refresh Trade Board";
  refreshButton.setAttribute("aria-label", refreshBoardLabel);
  refreshButton.title = refreshBoardLabel;
  var refreshIcon = document.createElement("img");
  refreshIcon.src = chrome.runtime.getURL("/images/reload.png");
  refreshIcon.alt = "";
  refreshIcon.setAttribute("aria-hidden", "true");
  refreshButton.appendChild(refreshIcon);
  var offersTabButton = createButton(
    'Trade Board',
    "btn-control-sm ropro-trade-offers-tab-btn ropro-trade-offers-offers-tab-btn"
  );
  offersTabButton.setAttribute("aria-pressed", "true");
  var wishlistTabButton = createButton(
    'Wishlist',
    "btn-control-sm ropro-trade-offers-tab-btn ropro-trade-offers-wishlist-tab-btn"
  );
  wishlistTabButton.setAttribute("aria-pressed", "false");
  var myPostsTabButton = createButton(
    'My Posts',
    "btn-control-sm ropro-trade-offers-tab-btn ropro-trade-offers-my-posts-tab-btn"
  );
  myPostsTabButton.setAttribute("aria-pressed", "false");
  var postButton = createButton(
    "Make Offer",
    "btn-control-sm ropro-trade-offers-tab-btn ropro-trade-offers-post-btn ropro-trade-offers-post-tab-btn"
  );
  actions.appendChild(refreshButton);
  actions.appendChild(offersTabButton);
  actions.appendChild(wishlistTabButton);
  actions.appendChild(myPostsTabButton);
  actions.appendChild(postButton);
  var postCooldownNode = document.createElement("div");
  postCooldownNode.className = "ropro-trade-offers-post-cooldown";
  postCooldownNode.style.display = "none";
  header.appendChild(headingBlock);
  header.appendChild(actions);

  var lockBox = document.createElement("div");
  lockBox.className = "ropro-trade-offers-lock";
  lockBox.style.display = "none";

  var offersView = document.createElement("div");
  offersView.className = "ropro-trade-offers-tab-content ropro-trade-offers-tab-content-offers";

  var filtersPanel = document.createElement("div");
  filtersPanel.className = "ropro-trade-offers-filters";

  var filtersHeader = document.createElement("div");
  filtersHeader.className = "ropro-trade-offers-filters-header";
  var filtersTitle = document.createElement("div");
  filtersTitle.className = "ropro-trade-offer-section-title";
  filtersTitle.textContent = "Listing Filters";
  var clearFiltersButton = createButton(
    "Clear Filters",
    "btn-control-sm"
  );
  clearFiltersButton.classList.add("ropro-trade-offers-clear-filters");
  filtersHeader.appendChild(filtersTitle);
  filtersHeader.appendChild(clearFiltersButton);

  var filtersSearchRow = document.createElement("div");
  filtersSearchRow.className = "ropro-trade-offers-filters-search-row";
  var filterSearchField = createClearableSearchInput(
    'Search items and add to listing filters',
    "form-control input-field ropro-trade-offers-filter-search-input",
    "ropro-trade-offers-search-input-wrap ropro-trade-offers-filter-search-wrap"
  );
  var filterSearchInput = filterSearchField.input;
  var filterSearchResults = document.createElement("div");
  filterSearchResults.className = "ropro-trade-offers-filter-results";
  filtersSearchRow.appendChild(filterSearchField.wrapper);
  filtersSearchRow.appendChild(filterSearchResults);

  var termFiltersSection = document.createElement("div");
  termFiltersSection.className = "ropro-trade-offers-term-filters";
  var termFiltersTitle = document.createElement("div");
  termFiltersTitle.className = "ropro-trade-offer-section-title";
  termFiltersTitle.textContent = "Trading Terms";
  var termFiltersChips = document.createElement("div");
  termFiltersChips.className = "ropro-trade-offers-selected ropro-trade-offers-term-filter-chips";
  for (var termIndex = 0; termIndex < TRADE_TERM_TOKENS.length; termIndex++) {
    var termToken = TRADE_TERM_TOKENS[termIndex];
    if (termToken.key === "robux") {
      continue;
    }
    var termChip = createButton(termToken.name, "ropro-trade-offers-chip ropro-trade-offers-term-filter-chip");
    termChip.setAttribute("data-term-id", String(termToken.id));
    termFiltersChips.appendChild(termChip);
  }
  termFiltersSection.appendChild(termFiltersTitle);
  termFiltersSection.appendChild(termFiltersChips);

  var appliedFiltersSection = document.createElement("div");
  appliedFiltersSection.className = "ropro-trade-offers-applied-filters";
  appliedFiltersSection.style.display = "none";
  var appliedFiltersTitle = document.createElement("div");
  appliedFiltersTitle.className = "ropro-trade-offer-section-title";
  appliedFiltersTitle.textContent = "Applied Filters";
  var filterChips = document.createElement("div");
  filterChips.className = "ropro-trade-offers-selected ropro-trade-offers-filter-chips";
  appliedFiltersSection.appendChild(appliedFiltersTitle);
  appliedFiltersSection.appendChild(filterChips);

  var controlsRow = document.createElement("div");
  controlsRow.className = "ropro-trade-offers-filter-controls";

  var sideControl = document.createElement("label");
  sideControl.className = "ropro-trade-offers-select-control";
  var sideLabel = document.createElement("span");
  sideLabel.className = "ropro-trade-offers-select-label";
  sideLabel.textContent = "Side";
  var sideSelect = document.createElement("select");
  sideSelect.className = "form-control input-field ropro-trade-offers-side-select";
  var sideOptions = [
    { value: "either", label: 'Either Side' },
    { value: "wanted", label: 'Wants Side' },
    { value: "offered", label: 'Offering Side' },
  ];
  for (var sideOptionIndex = 0; sideOptionIndex < sideOptions.length; sideOptionIndex++) {
    var sideOption = document.createElement("option");
    sideOption.value = sideOptions[sideOptionIndex].value;
    sideOption.textContent = sideOptions[sideOptionIndex].label;
    sideSelect.appendChild(sideOption);
  }
  sideSelect.value = offersState.filters.side;

  sideControl.appendChild(sideLabel);
  sideControl.appendChild(sideSelect);

  var sortControl = document.createElement("label");
  sortControl.className = "ropro-trade-offers-select-control";
  var sortLabel = document.createElement("span");
  sortLabel.className = "ropro-trade-offers-select-label";
  sortLabel.textContent = "Sort";
  var sortSelect = document.createElement("select");
  sortSelect.className = "form-control input-field ropro-trade-offers-sort-select";
  var sortOptions = [
    { value: "newest", label: 'Newest First' },
    { value: "oldest", label: 'Oldest First' },
  ];
  for (var sortOptionIndex = 0; sortOptionIndex < sortOptions.length; sortOptionIndex++) {
    var sortOption = document.createElement("option");
    sortOption.value = sortOptions[sortOptionIndex].value;
    sortOption.textContent = sortOptions[sortOptionIndex].label;
    sortSelect.appendChild(sortOption);
  }
  sortSelect.value = offersState.filters.sort;
  sortControl.appendChild(sortLabel);
  sortControl.appendChild(sortSelect);

  var addWishlistItemsButton = createButton(
    "Add Wishlist Items",
    "btn-control-sm ropro-trade-offers-add-wishlist-btn"
  );
  var addMyItemsButton = createButton(
    "Looking For My Items",
    "btn-control-sm ropro-trade-offers-add-my-items-btn"
  );
  controlsRow.appendChild(sideControl);
  controlsRow.appendChild(sortControl);
  controlsRow.appendChild(addWishlistItemsButton);
  controlsRow.appendChild(addMyItemsButton);

  filtersPanel.appendChild(filtersHeader);
  filtersPanel.appendChild(filtersSearchRow);
  filtersPanel.appendChild(termFiltersSection);
  filtersPanel.appendChild(controlsRow);

  var status = document.createElement("div");
  status.className = "ropro-trade-offers-status";

  var list = document.createElement("div");
  list.className = "ropro-trade-offers-list";

  var loadMore = createButton(
    "Load More",
    "btn-secondary-md ropro-trade-offers-load-more"
  );
  loadMore.style.display = "none";

  offersView.appendChild(filtersPanel);
  offersView.appendChild(appliedFiltersSection);
  offersView.appendChild(status);
  offersView.appendChild(list);
  offersView.appendChild(loadMore);

  var wishlistView = document.createElement("div");
  wishlistView.className = "ropro-trade-offers-tab-content ropro-trade-offers-tab-content-wishlist";

  var wishlistPanel = document.createElement("div");
  wishlistPanel.className = "ropro-trade-offers-filters ropro-trade-offers-wishlist-panel";
  var wishlistPanelTitle = document.createElement("div");
  wishlistPanelTitle.className = "ropro-trade-offer-section-title";
  wishlistPanelTitle.textContent = "Wishlist";
  var wishlistPanelHint = document.createElement("div");
  wishlistPanelHint.className = "ropro-trade-offers-wishlist-copy";
  wishlistPanelHint.textContent = "Search limited items and add or remove them from your wishlist.";
  var wishlistSearchField = createClearableSearchInput(
    'Search limited items',
    "form-control input-field ropro-trade-offers-wishlist-search",
    "ropro-trade-offers-search-input-wrap ropro-trade-offers-wishlist-search-wrap"
  );
  var wishlistSearchInput = wishlistSearchField.input;
  var wishlistResults = document.createElement("div");
  wishlistResults.className = "ropro-trade-offers-filter-results ropro-trade-offers-wishlist-results";
  var wishlistCurrentTitle = document.createElement("div");
  wishlistCurrentTitle.className = "ropro-trade-offer-section-title";
  wishlistCurrentTitle.textContent = "Wishlist";
  var wishlistCurrentList = document.createElement("div");
  wishlistCurrentList.className = "ropro-trade-offers-item-picker ropro-trade-offers-wishlist-current-list";
  var wishlistStatus = document.createElement("div");
  wishlistStatus.className = "ropro-trade-offers-wishlist-status";
  wishlistStatus.textContent = "Type at least 2 characters to search.";
  wishlistPanel.appendChild(wishlistPanelTitle);
  wishlistPanel.appendChild(wishlistPanelHint);
  wishlistPanel.appendChild(wishlistSearchField.wrapper);
  wishlistPanel.appendChild(wishlistResults);
  wishlistPanel.appendChild(wishlistCurrentTitle);
  wishlistPanel.appendChild(wishlistCurrentList);
  wishlistPanel.appendChild(wishlistStatus);
  wishlistView.appendChild(wishlistPanel);

  var myPostsView = document.createElement("div");
  myPostsView.className = "ropro-trade-offers-tab-content ropro-trade-offers-tab-content-my-posts";
  myPostsView.style.display = "none";

  var myPostsPanel = document.createElement("div");
  myPostsPanel.className = "ropro-trade-offers-filters ropro-trade-offers-my-posts-panel";
  var myPostsPanelHeader = document.createElement("div");
  myPostsPanelHeader.className = "ropro-trade-offers-filters-header";
  var myPostsPanelTitle = document.createElement("div");
  myPostsPanelTitle.className = "ropro-trade-offer-section-title";
  myPostsPanelTitle.textContent = "My Posts";
  var myPostsDeleteAllButton = createButton(
    "Delete All",
    "btn-control-sm ropro-trade-offers-delete-all-btn"
  );
  myPostsDeleteAllButton.disabled = true;
  myPostsPanelHeader.appendChild(myPostsPanelTitle);
  myPostsPanelHeader.appendChild(myPostsDeleteAllButton);
  var myPostsPanelHint = document.createElement("div");
  myPostsPanelHint.className = "ropro-trade-offers-my-posts-copy";
  myPostsPanelHint.textContent = "Manage and delete your Trade Board posts.";
  myPostsPanel.appendChild(myPostsPanelHeader);
  myPostsPanel.appendChild(myPostsPanelHint);

  var myPostsStatus = document.createElement("div");
  myPostsStatus.className = "ropro-trade-offers-status ropro-trade-offers-my-posts-status";
  myPostsStatus.textContent = "Loading your posts...";

  var myPostsList = document.createElement("div");
  myPostsList.className = "ropro-trade-offers-list ropro-trade-offers-my-posts-list";

  var myPostsLoadMore = createButton(
    "Load More",
    "btn-secondary-md ropro-trade-offers-load-more ropro-trade-offers-my-posts-load-more"
  );
  myPostsLoadMore.style.display = "none";

  myPostsView.appendChild(myPostsPanel);
  myPostsView.appendChild(myPostsStatus);
  myPostsView.appendChild(myPostsList);
  myPostsView.appendChild(myPostsLoadMore);

  shell.appendChild(header);
  shell.appendChild(postCooldownNode);
  shell.appendChild(lockBox);
  shell.appendChild(offersView);
  shell.appendChild(wishlistView);
  shell.appendChild(myPostsView);

  host.insertBefore(shell, host.firstChild || null);

  offersState.ui.shell = shell;
  offersState.ui.offersView = offersView;
  offersState.ui.wishlistView = wishlistView;
  offersState.ui.myPostsView = myPostsView;
  offersState.ui.list = list;
  offersState.ui.status = status;
  offersState.ui.wishlistStatus = wishlistStatus;
  offersState.ui.wishlistCurrentList = wishlistCurrentList;
  offersState.ui.myPostsStatus = myPostsStatus;
  offersState.ui.myPostsList = myPostsList;
  offersState.ui.loadMore = loadMore;
  offersState.ui.myPostsLoadMore = myPostsLoadMore;
  offersState.ui.lockBox = lockBox;
  offersState.ui.postButton = postButton;
  offersState.ui.refreshButton = refreshButton;
  offersState.ui.addWishlistItemsButton = addWishlistItemsButton;
  offersState.ui.addMyItemsButton = addMyItemsButton;
  offersState.ui.sideSelect = sideSelect;
  offersState.ui.offersTabButton = offersTabButton;
  offersState.ui.wishlistTabButton = wishlistTabButton;
  offersState.ui.myPostsTabButton = myPostsTabButton;
  offersState.ui.myPostsDeleteAllButton = myPostsDeleteAllButton;
  offersState.ui.filtersPanel = filtersPanel;
  offersState.ui.appliedFiltersSection = appliedFiltersSection;
  offersState.ui.appliedFilterChips = filterChips;
  offersState.ui.postCooldown = postCooldownNode;
  setTradeBoardLoadingStatus();
  ensureTradeOfferPostCooldownUi();
  renderTradeOfferTierAccessControls();

  refreshButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersPage',
      element: 'trade_offers_refresh',
      tag: 'BUTTON',
      text: 'Refresh',
      page: location.pathname
    });
    if (!canViewTradeOffers()) {
      openUpgradeModalForGate(TRADE_OFFERS_VIEW_GATE, "plus", "Trade Board");
      return;
    }
    setActiveTradeOffersTab("offers");
    loadTradeOffers(true);
  });
  offersTabButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersPage',
      element: 'trade_offers_tab',
      tag: 'BUTTON',
      text: 'Offers',
      page: location.pathname
    });
    if (!canViewTradeOffers()) {
      openUpgradeModalForGate(TRADE_OFFERS_VIEW_GATE, "plus", "Trade Board");
      return;
    }
    setActiveTradeOffersTab("offers");
  });
  wishlistTabButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersWishlist',
      element: 'trade_offers_wishlist_tab',
      tag: 'BUTTON',
      text: 'Wishlist',
      page: location.pathname
    });
    if (!canManageTradeOffersWishlist()) {
      openUpgradeModalForGate(TRADE_OFFERS_WISHLIST_GATE, "rex", "Trade Board More Options");
      return;
    }
    setActiveTradeOffersTab("wishlist");
    if (offersState.filters.myWishlistItems.length === 0) {
      loadMyWishlistItems(false);
    }
  });
  myPostsTabButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersPost',
      element: 'trade_offers_my_posts_tab',
      tag: 'BUTTON',
      text: 'My Posts',
      page: location.pathname
    });
    if (!canPostTradeOffers()) {
      openUpgradeModalForGate(TRADE_OFFERS_POST_GATE, "rex", "My Posts");
      return;
    }
    setActiveTradeOffersTab("myposts");
    if (!offersState.myPostsLoadedOnce) {
      loadMyTradePosts(true);
    }
  });
  postButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersPost',
      element: 'trade_offers_post_button',
      tag: 'BUTTON',
      text: 'Post',
      page: location.pathname
    });
    if (!canPostTradeOffers()) {
      openUpgradeModalForGate(TRADE_OFFERS_POST_GATE, "rex", "Posting on Trade Board");
      return;
    }
    var remainingSeconds = getTradeOfferPostCooldownRemainingSeconds();
    if (remainingSeconds > 0) {
      setStatusText("You can post again in " + formatCooldownCountdown(remainingSeconds) + ".");
      renderTradeOfferPostControls();
      return;
    }
    setActiveTradeOffersTab("offers");
    openComposerModal();
  });
  loadMore.addEventListener("click", function () {
    if (offersState.loading || !offersState.hasMore) {
      return;
    }
    loadTradeOffers(false);
  });
  myPostsLoadMore.addEventListener("click", function () {
    if (offersState.myPostsLoading || !offersState.myPostsHasMore) {
      return;
    }
    loadMyTradePosts(false);
  });
  myPostsDeleteAllButton.addEventListener("click", function () {
    openMyPostsDeleteAllModal();
  });

  bindClearSearchInput(
    filterSearchInput,
    filterSearchField.clearButton,
    function (event) {
      offersState.filters.searchQuery = String(event.target.value || "");
      queueBoardFilterSearch(offersState.filters.searchQuery);
    },
    function () {
      offersState.filters.searchQuery = "";
      offersState.filters.searchRows = [];
      renderBoardFilterSearchResults();
    }
  );
  bindClearSearchInput(
    wishlistSearchInput,
    wishlistSearchField.clearButton,
    function (event) {
      offersState.filters.wishlistSearchQuery = String(event.target.value || "");
      queueWishlistTabSearch(offersState.filters.wishlistSearchQuery);
    },
    function () {
      offersState.filters.wishlistSearchQuery = "";
      offersState.filters.wishlistSearchRows = [];
      renderWishlistTabSearchResults();
      showTradeOffersWishlistIdleStatus();
    }
  );

  sideSelect.addEventListener("change", function (event) {
    var nextSide = String(event.target.value || "either");
    if (nextSide !== "either" && nextSide !== "wanted" && nextSide !== "offered") {
      nextSide = "either";
    }
    if (offersState.filters.side === nextSide) {
      return;
    }
    offersState.filters.side = nextSide;
    loadTradeOffers(true);
  });
  sortSelect.addEventListener("change", function (event) {
    var nextSort = String(event.target.value || "newest").toLowerCase() === "oldest" ? "oldest" : "newest";
    if (offersState.filters.sort === nextSort) {
      return;
    }
    offersState.filters.sort = nextSort;
    loadTradeOffers(true);
  });

  addWishlistItemsButton.addEventListener("click", async function () {
    if (!canManageTradeOffersWishlist()) {
      openUpgradeModalForGate(TRADE_OFFERS_WISHLIST_GATE, "rex", "Trade Board More Options");
      return;
    }
    if (offersState.filters.myWishlistItems.length === 0) {
      var wishlistLoadResult = await loadMyWishlistItems(true);
      if (wishlistLoadResult != null && wishlistLoadResult.verificationRequired === true) {
        showTradeOffersVerificationPrompt(
          offersState.ui.status,
          "Verify your RoPro user, then reload this page to use your wishlist.",
          "trade_board"
        );
        return;
      }
      if (wishlistLoadResult == null || wishlistLoadResult.ok !== true) {
        var fallbackUnableWishlist = "Unable to load wishlist items.";
        setStatusText(
          stripTags(
            String(
              (wishlistLoadResult != null && typeof wishlistLoadResult.error === "string"
                ? wishlistLoadResult.error
                : "") || fallbackUnableWishlist
            )
          )
        );
        return;
      }
    }
    if (offersState.filters.myWishlistItems.length === 0) {
      setStatusText(
        "No wishlist items found. Add wishlist items first."
      );
      return;
    }
    var addedCount = applyWishlistItemsToBoardFilters();
    offersState.filters.appliedChipExpanded = false;
    renderBoardFilterChips();
    renderBoardFilterSearchResults();
    var overflowCount = getTradeOffersQueryFilterOverflowCount();
    var overflowCopy = (overflowCount > 0)
      ? (" Showing first " + addCommas(TRADE_OFFERS_FILTER_QUERY_ITEM_LIMIT) + " filters in results.")
      : "";
    if (addedCount <= 0) {
      setStatusText(
        ("Wishlist items are already applied." + overflowCopy)
      );
      return;
    }
    setStatusText(
      "Added " + addCommas(addedCount) + " wishlist item" + (addedCount === 1 ? "" : "s") + " to filters." + overflowCopy
    );
    loadTradeOffers(true);
  });
  addMyItemsButton.addEventListener("click", async function () {
    if (!canManageTradeOffersWishlist()) {
      openUpgradeModalForGate(TRADE_OFFERS_WISHLIST_GATE, "rex", "Trade Board More Options");
      return;
    }
    setStatusText(
      "Loading your tradable inventory..."
    );
    var tradableRowsResult = await loadMyTradableInventoryRowsForBoardFilters();
    if (!tradableRowsResult.ok) {
      var fallbackUnableTradable = "Unable to load your tradable inventory.";
      setStatusText(stripTags(String(tradableRowsResult.error || fallbackUnableTradable)));
      return;
    }
    var tradableRows = Array.isArray(tradableRowsResult.rows) ? tradableRowsResult.rows : [];
    var previousSide = offersState.filters.side;
    var addedCount = applyMyTradableItemsToBoardFilters();
    offersState.filters.side = "wanted";
    if (offersState.ui.sideSelect != null) {
      offersState.ui.sideSelect.value = "wanted";
    }
    offersState.filters.appliedChipExpanded = false;
    renderBoardFilterChips();
    renderBoardFilterSearchResults();
    var myItemsOverflowCount = getTradeOffersQueryFilterOverflowCount();
    var myItemsOverflowCopy = (myItemsOverflowCount > 0)
      ? (" Showing first " + addCommas(TRADE_OFFERS_FILTER_QUERY_ITEM_LIMIT) + " filters in results.")
      : "";
    if (addedCount <= 0) {
      if (tradableRows.length === 0) {
        if (previousSide !== "wanted") {
          setStatusText(
            "No tradable items found. Listing filters are now set to Wants Side." + myItemsOverflowCopy
          );
          loadTradeOffers(true);
          return;
        }
        setStatusText(
          "No tradable items found in your inventory." + myItemsOverflowCopy
        );
        return;
      }
      if (previousSide !== "wanted") {
        setStatusText(
          "Set listing filters to Wants Side using your tradable items." + myItemsOverflowCopy
        );
        loadTradeOffers(true);
        return;
      }
      setStatusText(
        "Your tradable items are already applied." + myItemsOverflowCopy
      );
      return;
    }
    setStatusText(
      "Added " + addCommas(addedCount) + " of your tradable item" + (addedCount === 1 ? "" : "s") + " to wants-side filters." + myItemsOverflowCopy
    );
    loadTradeOffers(true);
  });

  termFiltersChips.addEventListener("click", function (event) {
    var chip = event.target.closest(".ropro-trade-offers-term-filter-chip");
    if (!(chip instanceof HTMLElement)) {
      return;
    }
    var termId = parseInt(chip.getAttribute("data-term-id"), 10);
    var termToken = getTradeTermTokenById(termId);
    if (termToken == null) {
      return;
    }
    var existingIndex = -1;
    for (var termFilterIndex = 0; termFilterIndex < offersState.filters.selectedTerms.length; termFilterIndex++) {
      if (parseInt(offersState.filters.selectedTerms[termFilterIndex].id, 10) === termToken.id) {
        existingIndex = termFilterIndex;
        break;
      }
    }
    if (existingIndex >= 0) {
      offersState.filters.selectedTerms.splice(existingIndex, 1);
    } else {
      offersState.filters.selectedTerms.push({
        id: termToken.id,
        name: termToken.name,
        isTerm: true,
      });
    }
    renderBoardTermFilterChips();
    renderBoardFilterChips();
    loadTradeOffers(true);
  });

  clearFiltersButton.addEventListener("click", function () {
    offersState.filters.selectedItems = [];
    offersState.filters.selectedTerms = [];
    offersState.filters.appliedChipExpanded = false;
    offersState.filters.searchRows = [];
    offersState.filters.searchQuery = "";
    offersState.filters.side = "either";
    offersState.filters.sort = "newest";
    filterSearchInput.value = "";
    filterSearchField.clearButton.style.display = "none";
    sideSelect.value = "either";
    sortSelect.value = "newest";
    renderBoardTermFilterChips();
    renderBoardFilterChips();
    renderBoardFilterSearchResults();
    loadTradeOffers(true);
  });

  setActiveTradeOffersTab("offers");
  renderBoardTermFilterChips();
  renderTradeOfferPostControls();
}

function renderBoardTermFilterChips() {
  if (offersState.ui.filtersPanel == null) {
    return;
  }
  var termButtons = offersState.ui.filtersPanel.querySelectorAll(".ropro-trade-offers-term-filter-chip");
  if (termButtons == null || termButtons.length === 0) {
    return;
  }
  var selectedTermMap = {};
  for (var i = 0; i < offersState.filters.selectedTerms.length; i++) {
    selectedTermMap[String(offersState.filters.selectedTerms[i].id)] = true;
  }
  for (var buttonIndex = 0; buttonIndex < termButtons.length; buttonIndex++) {
    var termId = String(termButtons[buttonIndex].getAttribute("data-term-id") || "");
    termButtons[buttonIndex].classList.toggle(
      "ropro-trade-offers-term-filter-chip-active",
      selectedTermMap[termId] === true
    );
    termButtons[buttonIndex].setAttribute("aria-pressed", selectedTermMap[termId] === true ? "true" : "false");
  }
}

function renderBoardFilterChips() {
  if (offersState.ui.appliedFiltersSection == null || offersState.ui.appliedFilterChips == null) {
    return;
  }
  var chipsNode = offersState.ui.appliedFilterChips;
  chipsNode.textContent = "";
  var seenFilterIds = {};
  var chipRows = [];
  for (var i = 0; i < offersState.filters.selectedItems.length; i++) {
    var selectedItem = offersState.filters.selectedItems[i];
    if (selectedItem == null || !Number.isFinite(parseInt(selectedItem.id, 10))) {
      continue;
    }
    var itemId = String(parseInt(selectedItem.id, 10));
    if (seenFilterIds[itemId] === true) {
      continue;
    }
    seenFilterIds[itemId] = true;
    chipRows.push({
      type: "item",
      id: selectedItem.id,
      name: selectedItem.name,
    });
  }
  for (var termIndex = 0; termIndex < offersState.filters.selectedTerms.length; termIndex++) {
    var selectedTerm = offersState.filters.selectedTerms[termIndex];
    if (selectedTerm == null || !Number.isFinite(parseInt(selectedTerm.id, 10))) {
      continue;
    }
    var termIdKey = String(parseInt(selectedTerm.id, 10));
    if (seenFilterIds[termIdKey] === true) {
      continue;
    }
    seenFilterIds[termIdKey] = true;
    chipRows.push({
      type: "term",
      id: selectedTerm.id,
      name: selectedTerm.name,
    });
  }
  if (chipRows.length === 0) {
    offersState.filters.appliedChipExpanded = false;
    offersState.ui.appliedFiltersSection.style.display = "none";
    return;
  }
  var shouldCollapse = chipRows.length > TRADE_OFFERS_APPLIED_FILTER_CHIP_COLLAPSE_LIMIT;
  if (!shouldCollapse) {
    offersState.filters.appliedChipExpanded = false;
  }
  var isExpanded = offersState.filters.appliedChipExpanded === true;
  var visibleCount = shouldCollapse && !isExpanded
    ? TRADE_OFFERS_APPLIED_FILTER_CHIP_COLLAPSE_LIMIT
    : chipRows.length;
  for (var chipIndex = 0; chipIndex < visibleCount; chipIndex++) {
    var chipRow = chipRows[chipIndex];
    var chip = createButton(chipRow.name + " \u00D7", "ropro-trade-offers-chip ropro-trade-offers-chip-applied");
    chip.addEventListener("click", function (row) {
      return function () {
        if (row.type === "term") {
          offersState.filters.selectedTerms = offersState.filters.selectedTerms.filter(function (entry) {
            return parseInt(entry.id, 10) !== parseInt(row.id, 10);
          });
          renderBoardTermFilterChips();
        } else {
          offersState.filters.selectedItems = offersState.filters.selectedItems.filter(function (entry) {
            return String(entry.id) !== String(row.id);
          });
          renderBoardFilterSearchResults();
        }
        renderBoardFilterChips();
        loadTradeOffers(true);
      };
    }(chipRow));
    chipsNode.appendChild(chip);
  }
  if (shouldCollapse) {
    var hiddenCount = Math.max(0, chipRows.length - TRADE_OFFERS_APPLIED_FILTER_CHIP_COLLAPSE_LIMIT);
    var expandLabel = isExpanded
      ? 'Show Less'
      : '... +' + addCommas(hiddenCount) + ' More';
    var expandButton = createButton(
      expandLabel,
      "ropro-trade-offers-chip ropro-trade-offers-chip-expand"
    );
    expandButton.setAttribute("aria-pressed", isExpanded ? "true" : "false");
    expandButton.addEventListener("click", function () {
      offersState.filters.appliedChipExpanded = !offersState.filters.appliedChipExpanded;
      renderBoardFilterChips();
    });
    chipsNode.appendChild(expandButton);
  }
  offersState.ui.appliedFiltersSection.style.display = "";
}

function applyWishlistItemsToBoardFilters() {
  var seen = {};
  for (var selectedIndex = 0; selectedIndex < offersState.filters.selectedItems.length; selectedIndex++) {
    var selectedItem = offersState.filters.selectedItems[selectedIndex];
    if (selectedItem == null || !Number.isFinite(parseInt(selectedItem.id, 10))) {
      continue;
    }
    seen[String(parseInt(selectedItem.id, 10))] = true;
  }
  var addedCount = 0;
  for (var wishlistIndex = 0; wishlistIndex < offersState.filters.myWishlistItems.length; wishlistIndex++) {
    var wishlistItem = offersState.filters.myWishlistItems[wishlistIndex];
    if (wishlistItem == null || !Number.isFinite(parseInt(wishlistItem.id, 10))) {
      continue;
    }
    var wishlistId = parseInt(wishlistItem.id, 10);
    if (seen[String(wishlistId)] === true) {
      continue;
    }
    seen[String(wishlistId)] = true;
    offersState.filters.selectedItems.push({
      id: wishlistId,
      name: stripTags(String(wishlistItem.name || "Item " + wishlistId)),
      rap: Number.isFinite(parseInt(wishlistItem.rap, 10)) ? parseInt(wishlistItem.rap, 10) : 0,
      value: Number.isFinite(parseInt(wishlistItem.value, 10)) ? parseInt(wishlistItem.value, 10) : -1,
      projected: wishlistItem.projected === true,
      demand: Number.isFinite(parseInt(wishlistItem.demand, 10)) ? parseInt(wishlistItem.demand, 10) : null,
    });
    addedCount += 1;
  }
  return addedCount;
}

async function loadMyTradableInventoryRowsForBoardFilters() {
  if (
    Array.isArray(offersState.composer.offeredRows) &&
    offersState.composer.offeredRows.length > 0
  ) {
    return {
      ok: true,
      rows: offersState.composer.offeredRows,
      error: "",
    };
  }
  if (!Number.isFinite(parseInt(offersState.myUserId, 10)) || parseInt(offersState.myUserId, 10) <= 0) {
    return {
      ok: false,
      rows: [],
      error: "Unable to load your tradable inventory.",
    };
  }
  var tradableResult = await fetchTradableInventory(offersState.myUserId);
  var rawRows = [];
  if (tradableResult != null && tradableResult.ok === true && Array.isArray(tradableResult.data)) {
    for (var i = 0; i < tradableResult.data.length; i++) {
      var row = tradableResult.data[i];
      if (row == null || typeof row !== "object") {
        continue;
      }
      var assetId = parseInt(row.assetId, 10);
      if (!Number.isFinite(assetId) || assetId <= 0) {
        continue;
      }
      var name = typeof row.name === "string" ? stripTags(row.name) : "Item " + assetId;
      rawRows.push({
        assetId: assetId,
        name: name,
        recentAveragePrice: Number.isFinite(parseInt(row.recentAveragePrice, 10))
          ? parseInt(row.recentAveragePrice, 10)
          : 0,
        value: Number.isFinite(parseInt(row.value, 10)) ? parseInt(row.value, 10) : -1,
        serialNumber: Number.isFinite(parseInt(row.serialNumber, 10))
          ? parseInt(row.serialNumber, 10)
          : null,
        isOnHold: row.isOnHold === true,
      });
    }
  }
  offersState.composer.offeredRows = normalizeComposerOfferedRows(rawRows);
  if (tradableResult != null && tradableResult.ok === true) {
    return {
      ok: true,
      rows: offersState.composer.offeredRows,
      error: "",
    };
  }
  return {
    ok: false,
    rows: offersState.composer.offeredRows,
    error: tradableResult != null && typeof tradableResult.error === "string"
      ? tradableResult.error
      : ("Unable to load your tradable inventory."),
  };
}

function applyMyTradableItemsToBoardFilters() {
  var seen = {};
  for (var selectedIndex = 0; selectedIndex < offersState.filters.selectedItems.length; selectedIndex++) {
    var selectedItem = offersState.filters.selectedItems[selectedIndex];
    if (selectedItem == null || !Number.isFinite(parseInt(selectedItem.id, 10))) {
      continue;
    }
    seen[String(parseInt(selectedItem.id, 10))] = true;
  }
  var addedCount = 0;
  for (var offeredIndex = 0; offeredIndex < offersState.composer.offeredRows.length; offeredIndex++) {
    var offeredRow = offersState.composer.offeredRows[offeredIndex];
    if (offeredRow == null || !Number.isFinite(parseInt(offeredRow.assetId, 10))) {
      continue;
    }
    var assetId = parseInt(offeredRow.assetId, 10);
    if (seen[String(assetId)] === true) {
      continue;
    }
    seen[String(assetId)] = true;
    offersState.filters.selectedItems.push({
      id: assetId,
      name: stripTags(String(offeredRow.name || "Item " + assetId)),
      rap: Number.isFinite(parseInt(offeredRow.rap, 10)) ? parseInt(offeredRow.rap, 10) : 0,
      value: Number.isFinite(parseInt(offeredRow.value, 10)) ? parseInt(offeredRow.value, 10) : -1,
      projected: false,
      demand: null,
    });
    addedCount += 1;
  }
  return addedCount;
}

function setWishlistStatusText(text) {
  if (offersState.ui.wishlistStatus == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(offersState.ui.wishlistStatus);
  offersState.ui.wishlistStatus.textContent = stripTags(String(text || ""));
}

function setMyPostsStatusText(text) {
  if (offersState.ui.myPostsStatus == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(offersState.ui.myPostsStatus);
  offersState.ui.myPostsStatus.textContent = stripTags(String(text || ""));
}

function updateMyPostsDeleteAllButtonState() {
  if (offersState.ui.myPostsDeleteAllButton == null) {
    return;
  }
  offersState.ui.myPostsDeleteAllButton.disabled =
    offersState.myPostsLoading || offersState.myPostsDeleteModal.deleting || offersState.myPosts.length === 0;
}

function renderWishlistCurrentList() {
  if (offersState.ui.wishlistCurrentList == null) {
    return;
  }
  var listNode = offersState.ui.wishlistCurrentList;
  listNode.textContent = "";
  if (offersState.filters.myWishlistItems.length === 0) {
    var empty = document.createElement("div");
    empty.className = "ropro-trade-offer-empty";
    empty.textContent = "No wishlist items yet.";
    listNode.appendChild(empty);
    return;
  }
  for (var i = 0; i < offersState.filters.myWishlistItems.length; i++) {
    var row = offersState.filters.myWishlistItems[i];
    if (row == null || !Number.isFinite(parseInt(row.id, 10))) {
      continue;
    }
    var wishlistRow = document.createElement("div");
    wishlistRow.className = "ropro-trade-offers-picker-row";
    wishlistRow.appendChild(createThumbnailFrame("ropro-trade-offers-picker-thumb", row.name, row.id, isBundleItemId(row.id)));
    var meta = document.createElement("div");
    meta.className = "ropro-trade-offers-picker-meta";
    var name = document.createElement("div");
    name.className = "ropro-trade-offers-picker-name";
    name.textContent = row.name;
    var sub = document.createElement("div");
    sub.className = "ropro-trade-offers-picker-sub";
    sub.textContent = formatValueRapLine(row.value, row.rap);
    meta.appendChild(name);
    meta.appendChild(sub);
    wishlistRow.appendChild(meta);
    var removeButton = createButton("X", "ropro-outfit-delete-button ropro-wearing-delete-button");
    removeButton.classList.add("ropro-trade-offers-inline-remove");
    removeButton.setAttribute(
      "aria-label",
      "Remove from wishlist"
    );
    removeButton.addEventListener("click", function (itemRow, buttonNode) {
      return async function () {
        if (!canManageTradeOffersWishlist()) {
          openUpgradeModalForGate(TRADE_OFFERS_WISHLIST_GATE, "rex", "Trade Board More Options");
          return;
        }
        buttonNode.disabled = true;
        var response = await setWishlistAsset(itemRow.id, false);
        buttonNode.disabled = false;
        if (roproApiAdapter.isVerificationRequired(response)) {
          showTradeOffersVerificationPrompt(
            offersState.ui.wishlistStatus,
            "Verify your RoPro user, then reload this page to change your wishlist.",
            "trade_board_wishlist"
          );
          return;
        }
        var parsed = parsePayload(response);
        if (parsed != null && typeof parsed === "object" && typeof parsed.error === "string") {
          setWishlistStatusText(parsed.error);
          return;
        }
        await loadMyWishlistItems(true);
      };
    }(row, removeButton));
    wishlistRow.appendChild(removeButton);
    listNode.appendChild(wishlistRow);
  }
}

function showTradeOffersWishlistIdleStatus() {
  if (offersState.filters.myWishlistVerificationRequired === true) {
    showTradeOffersVerificationPrompt(
      offersState.ui.wishlistStatus,
      "Verify your RoPro user, then reload this page to see your wishlist.",
      "trade_board_wishlist"
    );
    return;
  }
  setWishlistStatusText("Type at least 2 characters to search.");
}

async function loadMyWishlistItems(showStatus) {
  if (!canManageTradeOffersWishlist()) {
    offersState.filters.myWishlistItems = [];
    offersState.filters.myWishlistById = {};
    offersState.filters.wishlistSearchRows = [];
    renderBoardFilterChips();
    renderBoardFilterSearchResults();
    renderWishlistTabSearchResults();
    renderWishlistCurrentList();
    var requiresRexMsg = "Managing wishlist items requires RoPro Rex.";
    if (showStatus) {
      setWishlistStatusText(requiresRexMsg);
    }
    return {
      ok: false,
      error: requiresRexMsg,
      rows: [],
    };
  }
  var response = await fetchMyWishlistAssets(150);
  if (roproApiAdapter.isVerificationRequired(response)) {
    offersState.filters.myWishlistVerificationRequired = true;
    showTradeOffersWishlistIdleStatus();
    return {
      ok: false,
      verificationRequired: true,
      error: "",
      rows: [],
    };
  }
  var parsed = parsePayload(response);
  var unableWishlistMsg = "Unable to load wishlist items.";
  if (parsed == null || typeof parsed !== "object") {
    if (showStatus) {
      setWishlistStatusText(unableWishlistMsg);
    }
    return {
      ok: false,
      error: unableWishlistMsg,
      rows: [],
    };
  }
  if (typeof parsed.error === "string") {
    if (showStatus) {
      setWishlistStatusText(parsed.error);
    }
    return {
      ok: false,
      error: stripTags(parsed.error),
      rows: [],
    };
  }
  var rows = normalizeWantedRows(parsed);
  offersState.filters.myWishlistVerificationRequired = false;
  offersState.filters.myWishlistItems = rows;
  offersState.filters.myWishlistById = {};
  for (var i = 0; i < rows.length; i++) {
    offersState.filters.myWishlistById[String(rows[i].id)] = true;
  }
  renderBoardFilterChips();
  renderBoardFilterSearchResults();
  renderWishlistTabSearchResults();
  renderWishlistCurrentList();
  return {
    ok: true,
    error: "",
    rows: rows,
  };
}

function isBoardFilterItemSelected(itemId) {
  for (var i = 0; i < offersState.filters.selectedItems.length; i++) {
    if (String(offersState.filters.selectedItems[i].id) === String(itemId)) {
      return true;
    }
  }
  return false;
}

async function hydrateAcronymCacheForAssetIds(assetIds, cacheByAssetId, valueByAssetId) {
  var idsToLoad = [];
  for (var i = 0; i < assetIds.length; i++) {
    var assetId = parseInt(assetIds[i], 10);
    if (!Number.isFinite(assetId) || assetId <= 0) {
      continue;
    }
    var hasAcronym = typeof cacheByAssetId[String(assetId)] === "string";
    var hasValue =
      valueByAssetId == null ||
      (valueByAssetId != null &&
        typeof valueByAssetId === "object" &&
        Object.prototype.hasOwnProperty.call(valueByAssetId, String(assetId)));
    if (hasAcronym && hasValue) {
      continue;
    }
    idsToLoad.push(assetId);
  }
  if (idsToLoad.length === 0) {
    return;
  }
  for (var start = 0; start < idsToLoad.length; start += 120) {
    var chunk = idsToLoad.slice(start, start + 120);
    var response = await fetchTradeItemsByIds(chunk);
    var parsed = parsePayload(response);
    if (parsed == null || typeof parsed !== "object") {
      continue;
    }
    var keys = Object.keys(parsed);
    for (var keyIndex = 0; keyIndex < keys.length; keyIndex++) {
      var key = keys[keyIndex];
      var normalizedId = parseInt(key, 10);
      if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
        continue;
      }
      cacheByAssetId[String(normalizedId)] = parseTradeSearchItemAcronym(parsed[key]);
      if (valueByAssetId != null && typeof valueByAssetId === "object") {
        valueByAssetId[String(normalizedId)] = parseTradeSearchItemValue(parsed[key]);
      }
    }
  }
}

async function hydrateRowAcronyms(rows, cacheByAssetId) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return;
  }
  var ids = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row == null || !Number.isFinite(parseInt(row.id, 10))) {
      continue;
    }
    ids.push(parseInt(row.id, 10));
  }
  await hydrateAcronymCacheForAssetIds(ids, cacheByAssetId);
  for (var rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    var rowEntry = rows[rowIndex];
    if (rowEntry == null || !Number.isFinite(parseInt(rowEntry.id, 10))) {
      continue;
    }
    if (typeof rowEntry.acronym === "string" && rowEntry.acronym.length > 0) {
      continue;
    }
    var cachedAcronym = cacheByAssetId[String(parseInt(rowEntry.id, 10))];
    if (typeof cachedAcronym === "string") {
      rowEntry.acronym = cachedAcronym;
    }
  }
}

function renderBoardFilterSearchResults() {
  if (offersState.ui.filtersPanel == null) {
    return;
  }
  var resultsNode = offersState.ui.filtersPanel.querySelector(".ropro-trade-offers-filter-results");
  if (resultsNode == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(resultsNode);
  resultsNode.textContent = "";
  if (offersState.filters.searchRows.length === 0) {
    resultsNode.style.display = "none";
    return;
  }
  resultsNode.style.display = "";
  for (var i = 0; i < offersState.filters.searchRows.length; i++) {
    var row = offersState.filters.searchRows[i];
    var alreadySelected = isBoardFilterItemSelected(row.id);
    var resultRow = document.createElement("div");
    resultRow.className = "ropro-trade-offers-picker-row ropro-trade-offers-picker-row-clickable";
    resultRow.classList.toggle("ropro-trade-offers-picker-row-selected", alreadySelected);
    resultRow.classList.toggle("ropro-trade-offers-picker-row-disabled", alreadySelected);
    resultRow.setAttribute("role", "button");
    resultRow.setAttribute("tabindex", alreadySelected ? "-1" : "0");

    resultRow.appendChild(createThumbnailFrame("ropro-trade-offers-picker-thumb", row.name, row.id, isBundleItemId(row.id)));

    var meta = document.createElement("div");
    meta.className = "ropro-trade-offers-picker-meta";
    var name = document.createElement("div");
    name.className = "ropro-trade-offers-picker-name";
    name.textContent = row.name;
    var sub = document.createElement("div");
    sub.className = "ropro-trade-offers-picker-sub";
    var boardSegments = [formatValueRapLine(row.value, row.rap)];
    sub.textContent = boardSegments.join(" | ");
    meta.appendChild(name);
    meta.appendChild(sub);
    resultRow.appendChild(meta);

    var actionLabel = document.createElement("div");
    actionLabel.className = "ropro-trade-offers-picker-action";
    actionLabel.textContent = alreadySelected
      ? ("Added")
      : ("Click to add");
    resultRow.appendChild(actionLabel);
    var handleAddFilter = function (itemRow) {
      return function () {
        if (isBoardFilterItemSelected(itemRow.id)) {
          return;
        }
        offersState.filters.selectedItems.push(itemRow);
        renderBoardFilterChips();
        renderBoardFilterSearchResults();
        loadTradeOffers(true);
      };
    }(row);
    resultRow.addEventListener("click", handleAddFilter);
    resultRow.addEventListener("keydown", function (onAdd) {
      return function (event) {
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }
        event.preventDefault();
        onAdd();
      };
    }(handleAddFilter));
    resultsNode.appendChild(resultRow);
  }
}

var boardFilterSearchTimer = null;

function queueBoardFilterSearch(query) {
  if (boardFilterSearchTimer != null) {
    clearTimeout(boardFilterSearchTimer);
  }
  boardFilterSearchTimer = setTimeout(async function () {
    var trimmed = normalizeTradeSearchText(query);
    if (trimmed.length < 2) {
      offersState.filters.searchRows = [];
      renderBoardFilterSearchResults();
      return;
    }
    var requestId = offersState.filters.searchRequestId + 1;
    offersState.filters.searchRequestId = requestId;
    var response = await fetchTradeItemSearch(trimmed);
    if (offersState.filters.searchRequestId !== requestId) {
      return;
    }
    if (roproApiAdapter.isVerificationRequired(response)) {
      offersState.filters.searchRows = [];
      renderBoardFilterSearchResults();
      var filterResultsNode = offersState.ui.filtersPanel != null
        ? offersState.ui.filtersPanel.querySelector(".ropro-trade-offers-filter-results")
        : null;
      if (filterResultsNode != null) {
        filterResultsNode.style.display = "";
        showTradeOffersVerificationPrompt(
          filterResultsNode,
          "Verify your RoPro user, then reload this page to search items.",
          "trade_board_filter"
        );
      }
      return;
    }
    var rows = normalizeWantedRows(response);
    await hydrateRowAcronyms(rows, offersState.composer.wantedAcronymByAssetId);
    if (offersState.filters.searchRequestId !== requestId) {
      return;
    }
    offersState.filters.searchRows = rows.filter(function (row) {
      return doesTradeSearchRowMatch(row, trimmed);
    }).slice(0, 8);
    renderBoardFilterSearchResults();
  }, 220);
}

function renderWishlistTabSearchResults() {
  if (offersState.ui.wishlistView == null) {
    return;
  }
  var resultsNode = offersState.ui.wishlistView.querySelector(".ropro-trade-offers-wishlist-results");
  if (resultsNode == null) {
    return;
  }
  resultsNode.textContent = "";
  if (offersState.filters.wishlistSearchRows.length === 0) {
    resultsNode.style.display = "none";
    return;
  }
  resultsNode.style.display = "";
  for (var i = 0; i < offersState.filters.wishlistSearchRows.length; i++) {
    var row = offersState.filters.wishlistSearchRows[i];
    var isWishlisted = offersState.filters.myWishlistById.hasOwnProperty(String(row.id));
    var resultRow = document.createElement("div");
    resultRow.className = "ropro-trade-offers-picker-row ropro-trade-offers-picker-row-clickable";
    resultRow.classList.toggle("ropro-trade-offers-picker-row-selected", isWishlisted);
    resultRow.classList.toggle("ropro-trade-offers-picker-row-disabled", isWishlisted);
    resultRow.setAttribute("role", "button");
    resultRow.setAttribute("tabindex", isWishlisted ? "-1" : "0");

    resultRow.appendChild(createThumbnailFrame("ropro-trade-offers-picker-thumb", row.name, row.id, isBundleItemId(row.id)));

    var meta = document.createElement("div");
    meta.className = "ropro-trade-offers-picker-meta";
    var name = document.createElement("div");
    name.className = "ropro-trade-offers-picker-name";
    name.textContent = row.name;
    var sub = document.createElement("div");
    sub.className = "ropro-trade-offers-picker-sub";
    var details = [formatValueRapLine(row.value, row.rap)];
    sub.textContent = details.join(" | ");
    meta.appendChild(name);
    meta.appendChild(sub);
    resultRow.appendChild(meta);

    var actionLabel = document.createElement("div");
    actionLabel.className = "ropro-trade-offers-picker-action";
    actionLabel.textContent = isWishlisted
      ? ("In wishlist")
      : ("Click to add");
    resultRow.appendChild(actionLabel);

    var handleAddWishlist = function (itemRow, selectedAtRender, rowNode, labelNode) {
      var isPending = false;
      return async function () {
        if (!canManageTradeOffersWishlist()) {
          openUpgradeModalForGate(TRADE_OFFERS_WISHLIST_GATE, "rex", "Trade Board More Options");
          return;
        }
        if (selectedAtRender || isPending) {
          return;
        }
        isPending = true;
        rowNode.classList.add("ropro-trade-offers-picker-row-disabled");
        labelNode.textContent = "Adding...";
        var response = await setWishlistAsset(itemRow.id, true);
        if (roproApiAdapter.isVerificationRequired(response)) {
          isPending = false;
          rowNode.classList.remove("ropro-trade-offers-picker-row-disabled");
          labelNode.textContent = "Click to add";
          showTradeOffersVerificationPrompt(
            offersState.ui.wishlistStatus,
            "Verify your RoPro user, then reload this page to change your wishlist.",
            "trade_board_wishlist"
          );
          return;
        }
        var parsed = parsePayload(response);
        isPending = false;
        if (parsed != null && typeof parsed === "object" && typeof parsed.error === "string") {
          rowNode.classList.remove("ropro-trade-offers-picker-row-disabled");
          labelNode.textContent = "Click to add";
          setWishlistStatusText(parsed.error);
          return;
        }
        await loadMyWishlistItems(true);
      };
    }(row, isWishlisted, resultRow, actionLabel);
    resultRow.addEventListener("click", handleAddWishlist);
    resultRow.addEventListener("keydown", function (onAdd) {
      return function (event) {
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }
        event.preventDefault();
        onAdd();
      };
    }(handleAddWishlist));
    resultsNode.appendChild(resultRow);
  }
}

var wishlistTabSearchTimer = null;

function queueWishlistTabSearch(query) {
  if (wishlistTabSearchTimer != null) {
    clearTimeout(wishlistTabSearchTimer);
  }
  wishlistTabSearchTimer = setTimeout(async function () {
    if (!canManageTradeOffersWishlist()) {
      offersState.filters.wishlistSearchRows = [];
      renderWishlistTabSearchResults();
      setWishlistStatusText(
        "Managing wishlist items requires RoPro Rex."
      );
      return;
    }
    var trimmed = normalizeTradeSearchText(query);
    if (trimmed.length < 2) {
      offersState.filters.wishlistSearchRows = [];
      renderWishlistTabSearchResults();
      showTradeOffersWishlistIdleStatus();
      return;
    }
    var requestId = offersState.filters.wishlistSearchRequestId + 1;
    offersState.filters.wishlistSearchRequestId = requestId;
    var response = await fetchTradeItemSearch(trimmed);
    if (offersState.filters.wishlistSearchRequestId !== requestId) {
      return;
    }
    if (roproApiAdapter.isVerificationRequired(response)) {
      offersState.filters.wishlistSearchRows = [];
      renderWishlistTabSearchResults();
      showTradeOffersVerificationPrompt(
        offersState.ui.wishlistStatus,
        "Verify your RoPro user, then reload this page to search items.",
        "trade_board_wishlist"
      );
      return;
    }
    var rows = normalizeWantedRows(response);
    await hydrateRowAcronyms(rows, offersState.composer.wantedAcronymByAssetId);
    if (offersState.filters.wishlistSearchRequestId !== requestId) {
      return;
    }
    offersState.filters.wishlistSearchRows = rows.filter(function (row) {
      return doesTradeSearchRowMatch(row, trimmed);
    }).slice(0, 12);
    renderWishlistTabSearchResults();
    if (offersState.filters.wishlistSearchRows.length === 0) {
      setWishlistStatusText(
        "No items found for that search."
      );
    } else {
      setWishlistStatusText(
        "Click any row to add it to your wishlist."
      );
    }
  }, 220);
}

