
function isRobloxOffers404Overlay(node) {
  if (node == null || node.nodeType !== 1) {
    return false;
  }
  if (!isTradeOffersPath()) {
    return false;
  }
  return node.querySelector(".default-error-page") != null;
}

var offers404PrehideStyleId = "ropro-trade-offers-404-prehide-style";
var offers404Observer = null;

function installOffers404Prehide() {
  if (!isTradeOffersPath()) {
    return;
  }
  if (document.getElementById(offers404PrehideStyleId) != null) {
    return;
  }
  var prehideStyle = document.createElement("style");
  prehideStyle.id = offers404PrehideStyleId;
  prehideStyle.textContent =
    ".request-error-page-content,.default-error-page{visibility:hidden !important;opacity:0 !important;pointer-events:none !important;}";
  var styleHost = document.head || document.documentElement;
  if (styleHost != null) {
    styleHost.appendChild(prehideStyle);
  }
}

function removeOffers404Prehide() {
  var prehideStyle = document.getElementById(offers404PrehideStyleId);
  if (prehideStyle != null) {
    prehideStyle.remove();
  }
}

function dismissRobloxOffers404Overlay() {
  var overlayNode = document.querySelector(".request-error-page-content");
  if (overlayNode == null) {
    return;
  }
  if (!isRobloxOffers404Overlay(overlayNode)) {
    return;
  }
  overlayNode.style.display = "none";
  overlayNode.style.visibility = "hidden";
  overlayNode.style.pointerEvents = "none";
  var errorPage = overlayNode.closest(".default-error-page");
  if (errorPage != null) {
    errorPage.style.display = "none";
    errorPage.style.visibility = "hidden";
    errorPage.style.pointerEvents = "none";
  }
}

function startOffers404Suppression() {
  if (!isTradeOffersPath()) {
    return;
  }
  installOffers404Prehide();
  dismissRobloxOffers404Overlay();
  if (offers404Observer != null) {
    return;
  }
  offers404Observer = new MutationObserver(function () {
    dismissRobloxOffers404Overlay();
  });
  if (document.documentElement != null) {
    offers404Observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }
}

function stopOffers404Suppression() {
  if (offers404Observer != null) {
    offers404Observer.disconnect();
    offers404Observer = null;
  }
  removeOffers404Prehide();
}

var offersState = {
  tradeOffersPageEnabled: false,
  valueCalculatorEnabled: false,
  tier: "unknown",
  visualGates: normalizeTradeOffersGateMap(null, "unknown"),
  myUserId: null,
  activeTab: "offers",
  loading: false,
  page: 0,
  hasMore: false,
  wishes: [],
  myPostsLoading: false,
  myPostsPage: 0,
  myPostsHasMore: false,
  myPosts: [],
  myPostsLoadedOnce: false,
  itemMetadata: {},
  thumbnails: {
    urlByAssetId: {},
    inflightByAssetId: {},
  },
  filters: {
    selectedItems: [],
    selectedTerms: [],
    appliedChipExpanded: false,
    side: "either",
    sort: "newest",
    searchQuery: "",
    searchRows: [],
    searchRequestId: 0,
    wishlistSearchQuery: "",
    wishlistSearchRows: [],
    wishlistSearchRequestId: 0,
    myWishlistItems: [],
    myWishlistById: {},
    myWishlistVerificationRequired: false,
  },
  postCooldown: {
    cooldownSeconds: 1800,
    remainingSeconds: 0,
    nextPostAtMs: 0,
    ticker: null,
    showTimer: true,
  },
  ui: {
    shell: null,
    list: null,
    status: null,
    loadMore: null,
    postButton: null,
    lockBox: null,
    refreshButton: null,
    offersTabButton: null,
    wishlistTabButton: null,
    myPostsTabButton: null,
    filtersPanel: null,
    appliedFiltersSection: null,
    appliedFilterChips: null,
    offersView: null,
    wishlistView: null,
    myPostsView: null,
    wishlistStatus: null,
    wishlistCurrentList: null,
    myPostsStatus: null,
    myPostsList: null,
    myPostsLoadMore: null,
    myPostsDeleteAllButton: null,
    addWishlistItemsButton: null,
    addMyItemsButton: null,
    sideSelect: null,
    postCooldown: null,
    postCooldownText: null,
    postCooldownToggle: null,
  },
  composer: {
    visible: false,
    overlay: null,
    offeredFilter: "",
    offeredRows: [],
    offeredAcronymByAssetId: {},
    offeredSelected: [],
    wantedFilter: "",
    wantedRows: [],
    wantedSelected: [],
    wantedAcronymByAssetId: {},
    offeredValueByAssetId: {},
    wantedRequestId: 0,
    status: "",
  },
  chartModal: {
    visible: false,
    overlay: null,
    requestId: 0,
  },
  myPostsDeleteModal: {
    visible: false,
    overlay: null,
    deleting: false,
  },
};

var tradeOffersGlobalKeydownBound = false;

function handleTradeOffersGlobalKeydown(event) {
  if (event == null || event.key !== "Escape") {
    return;
  }
  if (offersState.myPostsDeleteModal.visible) {
    if (offersState.myPostsDeleteModal.deleting) {
      return;
    }
    event.preventDefault();
    closeMyPostsDeleteAllModal();
    return;
  }
  if (offersState.chartModal.visible) {
    event.preventDefault();
    closeTradeOfferItemChartModal();
    return;
  }
  if (offersState.composer.visible) {
    event.preventDefault();
    closeComposerModal();
  }
}

function ensureTradeOffersGlobalKeydownBound() {
  if (tradeOffersGlobalKeydownBound) {
    return;
  }
  document.addEventListener("keydown", handleTradeOffersGlobalKeydown);
  tradeOffersGlobalKeydownBound = true;
}
