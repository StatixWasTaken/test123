function openUpgradeModalForTier(tier, featureLabel) {
  if (
    typeof window.RoProUpgradeModal === "undefined" ||
    window.RoProUpgradeModal == null ||
    typeof window.RoProUpgradeModal.open !== "function"
  ) {
    return;
  }
  window.RoProUpgradeModal.open({
    modalId: "tradeOffersUpgradeModal",
    tier: tier,
    title: tier === "rex" ? 'RoPro Rex Feature' : 'RoPro Plus Feature',
    featureLabel: featureLabel,
    contextLabel: 'Trade Board',
    ctaLabel: tier === "rex" ? 'Upgrade to Rex' : 'Upgrade to Plus',
  });
}

function openUpgradeModalForGate(gateKey, fallbackTier, featureLabel) {
  var gate = getTradeOffersGate(gateKey);
  if (!isTradeOffersGateUpsellEligible(gate)) {
    var blockedMessage = getTradeOffersGateBlockedStatusMessage(gate);
    if (blockedMessage.length > 0) {
      setStatusText(blockedMessage);
    }
    return null;
  }
  if (
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.openUpgradeModalForVisualGate === "function"
  ) {
    roproApiAdapter.openUpgradeModalForVisualGate(gate, {
      modalId: "tradeOffersUpgradeModal",
      fallbackTier: fallbackTier,
      featureLabel: featureLabel,
      contextLabel: 'Trade Board',
    });
    return;
  }
  var tier = fallbackTier;
  if (gate != null && typeof gate === "object" && typeof gate.upgradeTier === "string") {
    tier = gate.upgradeTier;
  }
  openUpgradeModalForTier(tier, featureLabel);
}

function createButton(label, className) {
  var button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  return button;
}

function createRoProTitleHeading(titleClassName, featureLabel) {
  var heading = document.createElement("h1");
  heading.className = titleClassName;
  var logo = document.createElement("img");
  logo.className = "ropro-page-heading-logo";
  logo.src = chrome.runtime.getURL("/images/ropro_icon_small.png");
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  var titleText = document.createElement("span");
  titleText.textContent = "RoPro " + stripTags(String(featureLabel || ""));
  heading.appendChild(logo);
  heading.appendChild(titleText);
  return heading;
}

function createClearableSearchInput(placeholder, inputClassName, wrapperClassName) {
  var wrapper = document.createElement("div");
  wrapper.className = wrapperClassName || "ropro-trade-offers-search-input-wrap";
  var input = document.createElement("input");
  input.className = inputClassName || "form-control input-field";
  input.placeholder = placeholder;
  input.autocomplete = "off";
  var clearButton = createButton("X", "btn-control-sm ropro-trade-offers-search-clear");
  var clearSearchLabel = "Clear search";
  clearButton.setAttribute("aria-label", clearSearchLabel);
  clearButton.title = clearSearchLabel;
  clearButton.style.display = "none";
  wrapper.appendChild(input);
  wrapper.appendChild(clearButton);
  return {
    wrapper: wrapper,
    input: input,
    clearButton: clearButton,
  };
}

function bindClearSearchInput(searchInput, clearButton, onInput, onClear) {
  function updateClearButtonVisibility() {
    var hasValue = String(searchInput.value || "").trim().length > 0;
    clearButton.style.display = hasValue ? "inline-flex" : "none";
  }
  searchInput.addEventListener("input", function (event) {
    if (typeof onInput === "function") {
      onInput(event);
    }
    updateClearButtonVisibility();
  });
  clearButton.addEventListener("click", function () {
    RoProBreadcrumb.log('interaction', 'click', {
      feature: 'tradeOffersPage',
      element: 'trade_offers_search_clear',
      tag: 'BUTTON',
      page: location.pathname
    });
    if (String(searchInput.value || "").length === 0) {
      searchInput.focus();
      return;
    }
    searchInput.value = "";
    if (typeof onClear === "function") {
      onClear();
    } else if (typeof onInput === "function") {
      onInput({ target: searchInput });
    }
    updateClearButtonVisibility();
    searchInput.focus();
  });
  updateClearButtonVisibility();
}

function setRefreshButtonLoading(isLoading) {
  if (offersState.ui.refreshButton == null) {
    return;
  }
  offersState.ui.refreshButton.classList.toggle("ropro-trade-offers-refresh-btn-loading", isLoading === true);
}

function setTradeOfferLockedButtonState(buttonNode, isLocked, lockTitle) {
  if (buttonNode == null) {
    return;
  }
  buttonNode.classList.toggle("ropro-trade-offers-btn-locked", isLocked === true);
  if (isLocked === true && typeof lockTitle === "string" && lockTitle.length > 0) {
    buttonNode.setAttribute("title", lockTitle);
    buttonNode.setAttribute("aria-disabled", "true");
    return;
  }
  buttonNode.removeAttribute("aria-disabled");
  buttonNode.removeAttribute("title");
}

function renderTradeOfferTierAccessControls() {
  var canView = canViewTradeOffers();
  var canPost = canPostTradeOffers();
  var canManageWishlist = canManageTradeOffersWishlist();
  var viewGate = getTradeOffersGate(TRADE_OFFERS_VIEW_GATE);
  var postGate = getTradeOffersGate(TRADE_OFFERS_POST_GATE);
  var wishlistGate = getTradeOffersGate(TRADE_OFFERS_WISHLIST_GATE);
  var viewLockTitle = getTradeOffersGateLockTitle(viewGate, 'Trade Board requires RoPro Plus or Rex.');
  var postLockTitle = getTradeOffersGateLockTitle(postGate, 'My Posts requires RoPro Rex.');
  var wishlistLockTitle = getTradeOffersGateLockTitle(
    wishlistGate,
    'Trade Board More Options requires RoPro Rex.'
  );
  if (
    typeof roproApiAdapter !== "undefined" &&
    roproApiAdapter != null &&
    typeof roproApiAdapter.applyVisualGateLockedState === "function"
  ) {
    roproApiAdapter.applyVisualGateLockedState(
      offersState.ui.offersTabButton,
      viewGate,
      {
        lockClass: "ropro-trade-offers-btn-locked",
        lockTitle: viewLockTitle,
      }
    );
    roproApiAdapter.applyVisualGateLockedState(
      offersState.ui.myPostsTabButton,
      postGate,
      {
        lockClass: "ropro-trade-offers-btn-locked",
        lockTitle: postLockTitle,
      }
    );
    roproApiAdapter.applyVisualGateLockedState(
      offersState.ui.wishlistTabButton,
      wishlistGate,
      {
        lockClass: "ropro-trade-offers-btn-locked",
        lockTitle: wishlistLockTitle,
      }
    );
    roproApiAdapter.applyVisualGateLockedState(
      offersState.ui.addWishlistItemsButton,
      wishlistGate,
      {
        lockClass: "ropro-trade-offers-btn-locked",
        lockTitle: wishlistLockTitle,
      }
    );
    roproApiAdapter.applyVisualGateLockedState(
      offersState.ui.addMyItemsButton,
      wishlistGate,
      {
        lockClass: "ropro-trade-offers-btn-locked",
        lockTitle: wishlistLockTitle,
      }
    );
    return;
  }
  setTradeOfferLockedButtonState(
    offersState.ui.offersTabButton,
    !canView,
    viewLockTitle
  );
  setTradeOfferLockedButtonState(
    offersState.ui.myPostsTabButton,
    !canPost,
    postLockTitle
  );
  setTradeOfferLockedButtonState(
    offersState.ui.wishlistTabButton,
    !canManageWishlist,
    wishlistLockTitle
  );
  setTradeOfferLockedButtonState(
    offersState.ui.addWishlistItemsButton,
    !canManageWishlist,
    wishlistLockTitle
  );
  setTradeOfferLockedButtonState(
    offersState.ui.addMyItemsButton,
    !canManageWishlist,
    wishlistLockTitle
  );
}

function setActiveTradeOffersTab(tabName) {
  var nextTab = "offers";
  if (tabName === "wishlist") {
    nextTab = "wishlist";
  } else if (tabName === "myposts") {
    nextTab = "myposts";
  }
  offersState.activeTab = nextTab;
  if (offersState.ui.offersTabButton != null) {
    offersState.ui.offersTabButton.classList.toggle("ropro-trade-offers-tab-active", nextTab === "offers");
    offersState.ui.offersTabButton.setAttribute("aria-pressed", nextTab === "offers" ? "true" : "false");
  }
  if (offersState.ui.wishlistTabButton != null) {
    offersState.ui.wishlistTabButton.classList.toggle("ropro-trade-offers-tab-active", nextTab === "wishlist");
    offersState.ui.wishlistTabButton.setAttribute("aria-pressed", nextTab === "wishlist" ? "true" : "false");
  }
  if (offersState.ui.myPostsTabButton != null) {
    offersState.ui.myPostsTabButton.classList.toggle("ropro-trade-offers-tab-active", nextTab === "myposts");
    offersState.ui.myPostsTabButton.setAttribute("aria-pressed", nextTab === "myposts" ? "true" : "false");
  }
  if (offersState.ui.offersView != null) {
    offersState.ui.offersView.style.display = nextTab === "offers" ? "" : "none";
  }
  if (offersState.ui.wishlistView != null) {
    offersState.ui.wishlistView.style.display = nextTab === "wishlist" ? "" : "none";
  }
  if (offersState.ui.myPostsView != null) {
    offersState.ui.myPostsView.style.display = nextTab === "myposts" ? "" : "none";
  }
}

function normalizeCooldownSeconds(value) {
  var parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function formatCooldownCountdown(totalSeconds) {
  var normalized = normalizeCooldownSeconds(totalSeconds);
  var hours = Math.floor(normalized / 3600);
  var minutes = Math.floor((normalized % 3600) / 60);
  var seconds = normalized % 60;
  var minuteLabel = String(minutes);
  if (hours > 0 && minutes < 10) {
    minuteLabel = "0" + minuteLabel;
  }
  var secondLabel = seconds < 10 ? "0" + seconds : String(seconds);
  if (hours > 0) {
    return String(hours) + ":" + minuteLabel + ":" + secondLabel;
  }
  return minuteLabel + ":" + secondLabel;
}

function getTradeOfferPostCooldownRemainingSeconds() {
  var nowMs = Date.now();
  var nextPostAtMs = parseInt(offersState.postCooldown.nextPostAtMs, 10);
  if (Number.isFinite(nextPostAtMs) && nextPostAtMs > 0) {
    if (nextPostAtMs > nowMs) {
      return normalizeCooldownSeconds(Math.ceil((nextPostAtMs - nowMs) / 1000));
    }
    return 0;
  }
  return normalizeCooldownSeconds(offersState.postCooldown.remainingSeconds);
}

function stopTradeOfferCooldownTicker() {
  if (offersState.postCooldown.ticker != null) {
    clearInterval(offersState.postCooldown.ticker);
    offersState.postCooldown.ticker = null;
  }
}

function ensureTradeOfferPostCooldownUi() {
  var cooldownNode = offersState.ui.postCooldown;
  if (cooldownNode == null) {
    return;
  }
  var cooldownText = cooldownNode.querySelector(".ropro-trade-offers-post-cooldown-text");
  var cooldownToggle = cooldownNode.querySelector(".ropro-trade-offers-post-cooldown-toggle");
  if (cooldownText == null || cooldownToggle == null) {
    cooldownNode.textContent = "";
    cooldownText = document.createElement("span");
    cooldownText.className = "ropro-trade-offers-post-cooldown-text";
    cooldownToggle = createButton(
      "Hide Timer",
      "btn-control-sm ropro-trade-offers-post-cooldown-toggle"
    );
    cooldownToggle.setAttribute("aria-label", "Hide cooldown timer");
    cooldownToggle.addEventListener("click", function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'tradeOffersPost',
        element: 'trade_offers_cooldown_toggle',
        tag: 'BUTTON',
        text: 'Hide Timer',
        page: location.pathname
      });
      offersState.postCooldown.showTimer = offersState.postCooldown.showTimer === false;
      renderTradeOfferPostControls();
    });
    cooldownNode.appendChild(cooldownText);
    cooldownNode.appendChild(cooldownToggle);
  }
  offersState.ui.postCooldownText = cooldownText;
  offersState.ui.postCooldownToggle = cooldownToggle;
}

function renderTradeOfferPostControls() {
  if (offersState.ui.postButton == null) {
    return;
  }
  var postButton = offersState.ui.postButton;
  var cooldownNode = offersState.ui.postCooldown;
  var cooldownTextNode = offersState.ui.postCooldownText != null
    ? offersState.ui.postCooldownText
    : cooldownNode;
  var cooldownToggle = offersState.ui.postCooldownToggle;
  function hideCooldownUi() {
    if (cooldownNode == null) {
      return;
    }
    cooldownNode.style.display = "none";
    if (cooldownTextNode != null) {
      cooldownTextNode.textContent = "";
    }
    if (cooldownToggle != null) {
      cooldownToggle.style.display = "none";
      cooldownToggle.textContent = "Show Timer";
      cooldownToggle.setAttribute("aria-pressed", "false");
      cooldownToggle.setAttribute("aria-label", "Show cooldown timer");
    }
  }
  if (!offersState.tradeOffersPageEnabled || !canViewTradeOffers()) {
    var viewGate = getTradeOffersGate(TRADE_OFFERS_VIEW_GATE);
    var viewPostLockTitle = getTradeOffersGateLockTitle(viewGate, 'Posting on Trade Board requires RoPro Rex.');
    postButton.classList.add("ropro-trade-offers-btn-locked");
    postButton.disabled = false;
    postButton.textContent = "Make Offer";
    postButton.setAttribute("title", viewPostLockTitle);
    postButton.setAttribute("aria-disabled", "true");
    hideCooldownUi();
    return;
  }
  if (!canPostTradeOffers()) {
    var postGate = getTradeOffersGate(TRADE_OFFERS_POST_GATE);
    var postLockTitle = getTradeOffersGateLockTitle(postGate, 'Posting on Trade Board requires RoPro Rex.');
    postButton.classList.add("ropro-trade-offers-btn-locked");
    postButton.disabled = false;
    postButton.textContent = "Make Offer";
    postButton.setAttribute("title", postLockTitle);
    postButton.setAttribute("aria-disabled", "true");
    hideCooldownUi();
    return;
  }
  postButton.classList.remove("ropro-trade-offers-btn-locked");
  postButton.removeAttribute("title");
  postButton.removeAttribute("aria-disabled");
  var remainingSeconds = getTradeOfferPostCooldownRemainingSeconds();
  if (remainingSeconds > 0) {
    var formatted = formatCooldownCountdown(remainingSeconds);
    var showTimer = offersState.postCooldown.showTimer !== false;
    postButton.disabled = true;
    postButton.textContent = "Make Offer";
    if (cooldownNode != null) {
      cooldownNode.style.display = "";
      if (cooldownTextNode != null) {
        if (showTimer) {
          cooldownTextNode.textContent = "Offer Post Cooldown: " + formatted + " until able to post.";
        } else {
          cooldownTextNode.textContent = "Offer Post Cooldown hidden.";
        }
      }
      if (cooldownToggle != null) {
        cooldownToggle.style.display = "inline-flex";
        cooldownToggle.textContent = (showTimer ? "Hide Timer" : "Show Timer");
        cooldownToggle.setAttribute("aria-pressed", showTimer ? "true" : "false");
        cooldownToggle.setAttribute("aria-label", (showTimer ? "Hide cooldown timer" : "Show cooldown timer"));
      }
    }
    return;
  }
  postButton.disabled = false;
  postButton.textContent = "Make Offer";
  hideCooldownUi();
}

function refreshTradeOfferCooldownState() {
  var remainingSeconds = getTradeOfferPostCooldownRemainingSeconds();
  offersState.postCooldown.remainingSeconds = remainingSeconds;
  if (remainingSeconds <= 0) {
    offersState.postCooldown.nextPostAtMs = 0;
    stopTradeOfferCooldownTicker();
  }
  renderTradeOfferPostControls();
}

function startTradeOfferCooldownTicker() {
  stopTradeOfferCooldownTicker();
  if (getTradeOfferPostCooldownRemainingSeconds() <= 0) {
    refreshTradeOfferCooldownState();
    return;
  }
  offersState.postCooldown.ticker = setInterval(function () {
    refreshTradeOfferCooldownState();
  }, 1000);
  refreshTradeOfferCooldownState();
}

function applyTradeOfferPostCooldownState(remainingSeconds, cooldownSeconds, nextPostAtMs) {
  var normalizedCooldown = normalizeCooldownSeconds(cooldownSeconds);
  if (normalizedCooldown > 0) {
    offersState.postCooldown.cooldownSeconds = normalizedCooldown;
  }
  var normalizedRemaining = normalizeCooldownSeconds(remainingSeconds);
  var normalizedNextPostAtMs = parseInt(nextPostAtMs, 10);
  if (!Number.isFinite(normalizedNextPostAtMs) || normalizedNextPostAtMs <= Date.now()) {
    normalizedNextPostAtMs = normalizedRemaining > 0 ? Date.now() + normalizedRemaining * 1000 : 0;
  }
  offersState.postCooldown.remainingSeconds = normalizedRemaining;
  offersState.postCooldown.nextPostAtMs = normalizedNextPostAtMs;
  if (normalizedRemaining > 0 || normalizedNextPostAtMs > Date.now()) {
    startTradeOfferCooldownTicker();
  } else {
    stopTradeOfferCooldownTicker();
    renderTradeOfferPostControls();
  }
}

function setTradeOfferPostCooldown(remainingSeconds, cooldownSeconds) {
  applyTradeOfferPostCooldownState(
    remainingSeconds,
    cooldownSeconds,
    normalizeCooldownSeconds(remainingSeconds) > 0 ? Date.now() + normalizeCooldownSeconds(remainingSeconds) * 1000 : 0
  );
}

function syncTradeOfferPostCooldownFromPayload(payload) {
  if (payload == null || typeof payload !== "object") {
    return;
  }
  var cooldownSeconds = normalizeCooldownSeconds(
    payload.post_cooldown_seconds != null ? payload.post_cooldown_seconds : payload.cooldown_seconds
  );
  var remainingSeconds = normalizeCooldownSeconds(
    payload.post_retry_after_seconds != null ? payload.post_retry_after_seconds : payload.retry_after_seconds
  );
  var nextPostAtMs = parseInt(
    payload.post_next_at_ms != null ? payload.post_next_at_ms : payload.next_post_at_ms,
    10
  );
  if (!Number.isFinite(nextPostAtMs) || nextPostAtMs <= 0) {
    nextPostAtMs = 0;
  }
  if (remainingSeconds <= 0 && nextPostAtMs > Date.now()) {
    remainingSeconds = Math.ceil((nextPostAtMs - Date.now()) / 1000);
  }
  if (cooldownSeconds <= 0 && remainingSeconds <= 0 && nextPostAtMs <= 0) {
    return;
  }
  applyTradeOfferPostCooldownState(remainingSeconds, cooldownSeconds, nextPostAtMs);
}

var thumbnailFallbackUrl = chrome.runtime.getURL("/images/empty.png");
var thumbnailKnownFallbackToken = "5d30ea2e004abe68a2db3b0d19fff763";
var tradeOffersThumbnailMaxRetries = 2;
var tradeOffersThumbnailRetryCounts = {};

function extractThumbnailUrlFromResponse(value) {
  if (typeof value === "string") {
    return value;
  }
  if (value == null || typeof value !== "object") {
    return null;
  }
  if (Array.isArray(value)) {
    for (var i = 0; i < value.length; i++) {
      var nested = extractThumbnailUrlFromResponse(value[i]);
      if (typeof nested === "string") {
        return nested;
      }
    }
    return null;
  }
  if (typeof value.imageUrl === "string") {
    return value.imageUrl;
  }
  if (typeof value.thumbnailUrl === "string") {
    return value.thumbnailUrl;
  }
  if (typeof value.url === "string") {
    return value.url;
  }
  if (Array.isArray(value.data) && value.data.length > 0) {
    return extractThumbnailUrlFromResponse(value.data[0]);
  }
  return null;
}

function normalizeThumbnailUrl(value) {
  var rawUrl = extractThumbnailUrlFromResponse(value);
  if (typeof rawUrl !== "string") {
    return null;
  }
  var trimmed = stripTags(rawUrl).trim();
  if (trimmed.length === 0 || trimmed.toUpperCase() === "ERROR") {
    return null;
  }
  if (trimmed.indexOf("//") === 0) {
    trimmed = "https:" + trimmed;
  }
  if (/^http:\/\//i.test(trimmed)) {
    trimmed = trimmed.replace(/^http:\/\//i, "https://");
  }
  if (!/^https:\/\//i.test(trimmed)) {
    return null;
  }
  if (trimmed.indexOf(thumbnailKnownFallbackToken) !== -1) {
    return null;
  }
  return trimmed;
}

function requestAssetThumbnailUrl(assetId, isBundle) {
  return new Promise((resolve) => {
    var settled = false;
    var timeout = setTimeout(function () {
      if (settled) {
        return;
      }
      settled = true;
      resolve(null);
    }, 10000);
    function onResponse(data) {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      resolve(data);
    }
    if (isBundle === true) {
      var bundleThumbnailUrl = buildBundleThumbnailUrl(assetId);
      if (bundleThumbnailUrl == null) {
        onResponse(null);
        return;
      }
      chrome.runtime.sendMessage({ greeting: "GetURL", url: bundleThumbnailUrl }, onResponse);
      return;
    }
    chrome.runtime.sendMessage(
      {
        greeting: "PostValidatedURL",
        url: "https://thumbnails.roblox.com/v1/batch",
        jsonData: [
          {
            requestId: assetId + ":undefined:Asset:150x150:webp:regular:0",
            type: "Asset",
            targetId: String(assetId),
            size: "150x150",
            format: "webp",
          },
        ],
      },
      onResponse
    );
  });
}

async function getThumbnailUrl(assetId, isBundle) {
  var normalizedAssetId = parseInt(assetId, 10);
  if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
    return null;
  }
  var cacheKey = String(normalizedAssetId) + (isBundle ? ":bundle" : ":asset");
  if (offersState.thumbnails.urlByAssetId.hasOwnProperty(cacheKey)) {
    return offersState.thumbnails.urlByAssetId[cacheKey];
  }
  if (offersState.thumbnails.inflightByAssetId.hasOwnProperty(cacheKey)) {
    return offersState.thumbnails.inflightByAssetId[cacheKey];
  }
  var loadPromise = (async function () {
    var thumbnailUrl = null;
    for (var attempt = 0; thumbnailUrl == null && attempt < 3; attempt++) {
      if (attempt > 0) {
        await new Promise(function (resolve) {
          setTimeout(resolve, 200 * (attempt + 1));
        });
      }
      thumbnailUrl = normalizeThumbnailUrl(await requestAssetThumbnailUrl(normalizedAssetId, isBundle));
    }
    if (thumbnailUrl != null) {
      tradeOffersThumbnailRetryCounts[cacheKey] = 0;
      offersState.thumbnails.urlByAssetId[cacheKey] = thumbnailUrl;
      return thumbnailUrl;
    }
    var retryCount = tradeOffersThumbnailRetryCounts[cacheKey] || 0;
    if (retryCount < tradeOffersThumbnailMaxRetries) {
      tradeOffersThumbnailRetryCounts[cacheKey] = retryCount + 1;
      setTimeout(function () {
        if (!offersState.thumbnails.urlByAssetId.hasOwnProperty(cacheKey)) {
          getThumbnailUrl(normalizedAssetId, isBundle);
        }
      }, 1200 * (retryCount + 1));
    }
    return null;
  })()
    .catch(function (e) {
      catchAndLog('ERR-PG-5090', 'getThumbnailUrl')(e);
      return null;
    })
    .finally(function () {
      delete offersState.thumbnails.inflightByAssetId[cacheKey];
    });
  offersState.thumbnails.inflightByAssetId[cacheKey] = loadPromise;
  return await loadPromise;
}

function applyThumbnailToImage(imgNode, assetId, frameNode, isBundle) {
  if (imgNode == null || imgNode.nodeType !== 1) {
    return;
  }
  var normalizedAssetId = parseInt(assetId, 10);
  var fallbackUrl = thumbnailFallbackUrl;
  var requestToken = String(normalizedAssetId) + ":" + Date.now() + ":" + Math.random().toString(36).slice(2);
  imgNode.setAttribute("data-ropro-thumb-token", requestToken);

  var frame = frameNode != null && frameNode.nodeType === 1 ? frameNode : null;

  function markLoaded() {
    if (frame != null) {
      frame.classList.remove("ropro-thumb-loading");
      frame.classList.add("ropro-thumb-loaded");
    }
  }

  function markLoading() {
    if (frame != null) {
      frame.classList.add("ropro-thumb-loading");
      frame.classList.remove("ropro-thumb-loaded");
    }
  }

  function setImageSource(url, allowFallbackRetry) {
    if (imgNode.getAttribute("data-ropro-thumb-token") !== requestToken) {
      return;
    }
    imgNode.onload = function () {
      if (imgNode.getAttribute("data-ropro-thumb-token") !== requestToken) {
        return;
      }
      imgNode.onload = null;
      imgNode.onerror = null;
      markLoaded();
    };
    imgNode.onerror = function () {
      if (imgNode.getAttribute("data-ropro-thumb-token") !== requestToken) {
        return;
      }
      if (allowFallbackRetry && imgNode.src !== fallbackUrl) {
        setImageSource(fallbackUrl, false);
        return;
      }
      imgNode.onload = null;
      imgNode.onerror = null;
      markLoaded();
    };
    imgNode.src = url;
  }

  if (!Number.isFinite(normalizedAssetId) || normalizedAssetId <= 0) {
    markLoaded();
    setImageSource(fallbackUrl, false);
    return;
  }

  var cacheKey = String(normalizedAssetId);
  var cachedThumbnailUrl = offersState.thumbnails.urlByAssetId[cacheKey];
  if (typeof cachedThumbnailUrl === "string" && cachedThumbnailUrl.length > 0) {
    markLoaded();
    setImageSource(cachedThumbnailUrl, true);
    return;
  }

  markLoading();

  getThumbnailUrl(normalizedAssetId, isBundle)
    .then(function (thumbnailUrl) {
      setImageSource(thumbnailUrl != null ? thumbnailUrl : fallbackUrl, true);
    })
    .catch(function (e) {
      catchAndLog('ERR-PG-5091', 'applyThumbnailToImage')(e);
      setImageSource(fallbackUrl, false);
    });
}

function createThumbnailFrame(imageClassName, altText, assetId, isBundle) {
  var frame = document.createElement("div");
  frame.className = "ropro-trade-thumb-frame";
  frame.classList.add(
    imageClassName === "ropro-trade-offer-thumb"
      ? "ropro-trade-thumb-frame-card"
      : "ropro-trade-thumb-frame-picker"
  );
  var image = document.createElement("img");
  image.className = imageClassName;
  image.loading = "lazy";
  image.alt = stripTags(String(altText || ""));
  frame.appendChild(image);
  applyThumbnailToImage(image, assetId, frame, isBundle);
  return frame;
}
