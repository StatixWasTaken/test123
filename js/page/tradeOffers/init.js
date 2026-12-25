async function initializeTradeOffersPage() {
  startOffers404Suppression();
  ensureTradeOffersGlobalKeydownBound();
  ensureShellMounted();
  dismissRobloxOffers404Overlay();

  try {
    var settings = await Promise.all([
      fetchSetting("tradeOffersValueCalculator"),
      fetchUserId(),
      fetchVisualGates([
        TRADE_OFFERS_VIEW_GATE,
        TRADE_OFFERS_POST_GATE,
        TRADE_OFFERS_WISHLIST_GATE,
      ]),
    ]);

    offersState.valueCalculatorEnabled = settings[0] === true;
    offersState.myUserId = Number.isFinite(parseInt(settings[1], 10))
      ? parseInt(settings[1], 10)
      : null;
    offersState.visualGates = normalizeTradeOffersGateMap(settings[2]);
    offersState.tier = getTradeOffersGate(TRADE_OFFERS_VIEW_GATE).currentTier || "unknown";
    offersState.tradeOffersPageEnabled = getTradeOffersGate(TRADE_OFFERS_VIEW_GATE).settingEnabled !== false;
    if (offersState.tradeOffersPageEnabled) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeOffersPage', page: location.pathname });
    if (offersState.valueCalculatorEnabled) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeOffersValueCalculator', page: location.pathname });
    renderTradeOfferTierAccessControls();
    if (offersState.myUserId != null) {
      fetchTradableInventory(offersState.myUserId, true);
    }
    renderTradeOfferPostControls();

    if (!offersState.tradeOffersPageEnabled) {
      stopTradeOfferCooldownTicker();
      setLockMessage(
        'Trade Board page is disabled in your RoPro settings.',
        "",
        "",
        ""
      );
      setStatusText('Enable Trade Board in settings to use this page.');
      renderTradeOfferPostControls();
      if (offersState.ui.refreshButton != null) {
        offersState.ui.refreshButton.disabled = true;
      }
      return;
    }

    clearLockMessage();
    if (!canViewTradeOffers()) {
      stopTradeOfferCooldownTicker();
      var viewGate = getTradeOffersGate(TRADE_OFFERS_VIEW_GATE);
      if (isTradeOffersGateBlockedByRobloxPremium(viewGate)) {
        setLockMessage(
          'Trade Board requires an active Roblox Premium membership.',
          "",
          "",
          ""
        );
        setStatusText('Enable Roblox Premium to use Trade Board.');
      } else if (viewGate.reason === "disabled_feature") {
        setLockMessage(
          'Trade Board is currently disabled for maintenance.',
          "",
          "",
          ""
        );
        setStatusText('Trade Board is temporarily unavailable.');
      } else if (viewGate.reason === "subscription_unknown") {
        setLockMessage(
          'RoPro could not confirm your subscription. Make sure that you are signed in to Roblox. Open RoPro settings. Then reload this page.',
          "",
          "",
          ""
        );
        setStatusText('Trade Board is locked.');
      } else {
        var showViewUpsell = isTradeOffersGateUpsellEligible(viewGate);
        setLockMessage(
          showViewUpsell
            ? 'Viewing Trade Board requires RoPro Plus or Rex.'
            : 'Trade Board is currently unavailable.',
          showViewUpsell ? 'Upgrade to Plus' : "",
          TRADE_OFFERS_VIEW_GATE,
          "plus"
        );
        setStatusText(showViewUpsell ? 'Upgrade to Plus or Rex to view Trade Board.' : 'Trade Board is temporarily unavailable.');
      }
      renderTradeOfferPostControls();
      return;
    }

    renderTradeOfferPostControls();
    if (canPostTradeOffers()) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeOffersPost', page: location.pathname });
    if (canManageTradeOffersWishlist()) RoProBreadcrumb.log('feature', 'injected', { feature: 'tradeOffersWishlist', page: location.pathname });
    if (offersState.ui.refreshButton != null) {
      offersState.ui.refreshButton.disabled = false;
    }

    if (offersState.ui.filtersPanel != null) {
      var sideSelect = offersState.ui.filtersPanel.querySelector(".ropro-trade-offers-side-select");
      if (sideSelect != null) {
        sideSelect.value = offersState.filters.side;
      }
    }
    renderBoardFilterChips();
    renderBoardFilterSearchResults();
    renderWishlistTabSearchResults();
    if (offersState.myPostsLoadedOnce) {
      await renderMyPosts();
    } else {
      setMyPostsStatusText('Open My Posts to manage your Trade Board posts.');
      updateMyPostsDeleteAllButtonState();
    }
    if (canManageTradeOffersWishlist()) {
      setWishlistStatusText('Type at least 2 characters to search.');
      await loadMyWishlistItems(false);
    } else {
      setWishlistStatusText('Managing wishlist items requires RoPro Rex.');
    }
    await loadTradeOffers(true);
  } catch (error) {
    console.error("RoPro Trade Board initialization failed.", error);
    catchAndLog("ERR-PG-5126", "initialize_trade_offers_page")(error);
    setStatusText('Unable to load Trade Board right now.');
  } finally {
    dismissRobloxOffers404Overlay();
    stopOffers404Suppression();
  }
}

initializeTradeOffersPage();
