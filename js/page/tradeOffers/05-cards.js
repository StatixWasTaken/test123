function setStatusText(text) {
  if (offersState.ui.status == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(offersState.ui.status);
  offersState.ui.status.classList.remove("ropro-trade-offers-status-loading");
  offersState.ui.status.textContent = stripTags(String(text || ""));
}

function setTradeBoardLoadingStatus() {
  if (offersState.ui.status == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(offersState.ui.status);
  offersState.ui.status.classList.add("ropro-trade-offers-status-loading");
  // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
  offersState.ui.status.innerHTML = buildRoProLoader({
    className: "ropro-trade-offers-status-loader ropro-branded-loader-compact-section",
    style: "visibility: initial !important;",
  });
}

function setLockMessage(message, ctaLabel, ctaGateKey, fallbackTier) {
  if (offersState.ui.lockBox == null) {
    return;
  }
  var lockBox = offersState.ui.lockBox;
  lockBox.textContent = "";
  lockBox.style.display = "";
  var copy = document.createElement("p");
  copy.textContent = stripTags(message);
  lockBox.appendChild(copy);
  if (typeof ctaLabel === "string" && ctaLabel.length > 0) {
    var cta = createButton(ctaLabel, "btn-growth-md");
    cta.addEventListener("click", function () {
      openUpgradeModalForGate(ctaGateKey, fallbackTier, "Trade Board");
    });
    lockBox.appendChild(cta);
  }
}

function clearLockMessage() {
  if (offersState.ui.lockBox == null) {
    return;
  }
  offersState.ui.lockBox.style.display = "none";
  offersState.ui.lockBox.textContent = "";
}

function normalizeWishRow(wish) {
  if (wish == null || typeof wish !== "object") {
    return null;
  }
  var wishId = parseInt(wish.wishid, 10);
  if (!Number.isFinite(wishId) || wishId <= 0) {
    return null;
  }
  var userId = parseInt(wish.user, 10);
  if (!Number.isFinite(userId) || userId <= 0) {
    userId = -1;
  }
  var posted = parseInt(wish.posted, 10);
  if (!Number.isFinite(posted) || posted <= 0) {
    posted = Date.now();
  }
  var normalized = {
    wishid: wishId,
    user: userId,
    username: typeof wish.username === "string" ? stripTags(wish.username) : 'Unknown User',
    posted: posted,
    value: Number.isFinite(parseInt(wish.value, 10)) ? parseInt(wish.value, 10) : 0,
    items: [],
    wantedItems: [],
  };
  var offerRows = Array.isArray(wish.items) ? wish.items : [];
  for (var i = 0; i < 4; i++) {
    normalized.items.push(normalizeOfferItem(offerRows[i]));
  }
  normalized.wantedItems.push(normalizeOfferItem(wish.item));
  normalized.wantedItems.push(normalizeOfferItem(wish.item2));
  normalized.wantedItems.push(normalizeOfferItem(wish.item3));
  normalized.wantedItems.push(normalizeOfferItem(wish.item4));
  return normalized;
}

function collectMissingMetadataIds(wishes) {
  var ids = {};
  for (var i = 0; i < wishes.length; i++) {
    var wish = wishes[i];
    var itemSets = [wish.items, wish.wantedItems];
    for (var setIndex = 0; setIndex < itemSets.length; setIndex++) {
      var itemSet = itemSets[setIndex];
      for (var itemIndex = 0; itemIndex < itemSet.length; itemIndex++) {
        var item = itemSet[itemIndex];
        if (item == null || item.id <= 0) {
          continue;
        }
        if (offersState.itemMetadata.hasOwnProperty(String(item.id))) {
          continue;
        }
        ids[item.id] = true;
      }
    }
  }
  return Object.keys(ids);
}

async function hydrateItemMetadataForWishes(wishes) {
  var missingIds = collectMissingMetadataIds(wishes);
  if (missingIds.length === 0) {
    return;
  }
  var tradeItemResponse = await fetchTradeItemsByIds(missingIds);
  var parsedResponse = parsePayload(tradeItemResponse);
  if (parsedResponse == null || typeof parsedResponse !== "object") {
    return;
  }
  for (var i = 0; i < missingIds.length; i++) {
    var itemId = missingIds[i];
    if (!Object.prototype.hasOwnProperty.call(parsedResponse, itemId)) {
      continue;
    }
    var metadata = normalizeTradeBackendEntry(parsedResponse[itemId]);
    if (metadata == null) {
      continue;
    }
    offersState.itemMetadata[String(itemId)] = metadata;
  }
}

function isBundleItemId(itemId) {
  var metadata = offersState.itemMetadata[String(itemId)];
  return metadata != null && typeof metadata === "object" && metadata.isBundle === true;
}

function enrichItemFromMetadata(item) {
  if (item == null || item.id <= 0) {
    return item;
  }
  var metadata = offersState.itemMetadata[String(item.id)];
  if (metadata == null || typeof metadata !== "object") {
    return item;
  }
  if (item.projected !== true && metadata.projected === true) {
    item.projected = true;
  }
  if (item.demand == null && metadata.demand != null) {
    item.demand = metadata.demand;
  }
  if (
    (!Number.isFinite(parseInt(item.value, 10)) || parseInt(item.value, 10) < 0) &&
    Number.isFinite(parseInt(metadata.value, 10)) &&
    parseInt(metadata.value, 10) > 0
  ) {
    item.value = parseInt(metadata.value, 10);
  }
  return item;
}

function sumItemValues(items) {
  var total = 0;
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (item == null || item.id <= 0) {
      continue;
    }
    if (!Number.isFinite(item.value) || item.value < 0) {
      continue;
    }
    total += item.value;
  }
  return total;
}

function closeTradeOfferItemChartModal() {
  if (!offersState.chartModal.visible || offersState.chartModal.overlay == null) {
    return;
  }
  var overlay = offersState.chartModal.overlay;
  if (overlay.parentNode != null) {
    overlay.parentNode.removeChild(overlay);
  }
  offersState.chartModal.visible = false;
  offersState.chartModal.overlay = null;
  offersState.chartModal.requestId += 1;
}

function isTradeOfferItemInfoModalActive(requestId) {
  return (
    offersState.chartModal.visible &&
    offersState.chartModal.overlay != null &&
    offersState.chartModal.requestId === requestId
  );
}

function addTradeOfferRecentSaleCard(sale, recentSalesList) {
  if (recentSalesList == null) {
    return;
  }
  var oldRap = parseInt(sale.oldrap, 10);
  var newRap = parseInt(sale.newrap, 10);
  if (!Number.isFinite(oldRap) || oldRap <= 0) {
    oldRap = 1;
  }
  if (!Number.isFinite(newRap) || newRap < 0) {
    newRap = 0;
  }
  var price = Math.max(((newRap - oldRap) * -10 - oldRap) / -1, 1);
  var percentChange = (((newRap - oldRap) / oldRap) * 100).toFixed(1);
  var trendGlyph = newRap >= oldRap ? "▲" : "▼";
  var trendColor = newRap >= oldRap ? "#6ED102" : "#CC0700";
  var recentSaleCardHtml =
    `<li class="recent-sale-card" style="position:relative;padding:15px;padding-right:0px;padding-left:0px;padding-top:0px;padding-bottom:0px;margin-bottom:0px;margin-top:5px;"><div style="width:90%;padding:5px;background-color:#393B3D;margin-left:0px;border-radius:4px;margin-left:5%;" class="icon-text-wrapper clearfix icon-robux-price-container">
	<span class="item-card-price-trend-icon" style="color:${trendColor};font-weight:700;display:inline-block;width:14px;text-align:center;">${trendGlyph}</span><span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
	<b class="text-robux-md wait-for-i18n-format-render item-card-rap">${addCommas(price)}</b>
	</div><div style="position:absolute;right:12px;top:8px;font-size:12px;color:gray;">${formatTradeOfferInfoCardTime(parseInt(sale.date, 10) * 1000)}</div>
	<div class="recent-sale-more-info" style="position:absolute;left:-162px;top:-20px;font-size:12px;color:white;background-color:#393B3D;min-width:165px;height:85px;border-radius:7px;filter: drop-shadow(${percentChange >= 0 ? "#39ff14" : "#ff073a"} 0px 0px 2px);padding:5px;text-align:center;"><div style="width:60%;font-size:12px;float:left;"><b><u>${'New RAP'}</u><div><span class="icon-robux-white-16x16 wait-for-i18n-format-render" style="transform:scale(0.8);"></span><b class="text-robux-md wait-for-i18n-format-render item-card-rap" style="font-size:12px;">${addCommas(parseInt(newRap, 10))}</b></div></b><b><u>${'Old RAP'}</u><div><span class="icon-robux-white-16x16 wait-for-i18n-format-render" style="transform:scale(0.8);"></span><b class="text-robux-md wait-for-i18n-format-render item-card-rap" style="font-size:12px;">${addCommas(parseInt(oldRap, 10))}</b></div></b></div><div style="display:inline-block;width:40%;float:right;"><div style="margin-top:25px;font-size:18px;font-weight:bold;color:${percentChange >= 0 ? "#39ff14" : "#ff073a"};">${percentChange >= 0 ? "+" + Math.abs(percentChange) : percentChange}%</div></div></div>
	</li>`;
  var cardNode = document.createElement("div");
  // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
  cardNode.innerHTML = recentSaleCardHtml;
  recentSalesList.appendChild(cardNode);
}

async function formatTradeOfferItemInfoCard(item, infoCard, requestId) {
  if (item == null || infoCard == null) {
    return;
  }
  var itemId = parseInt(item.id, 10);
  if (!Number.isFinite(itemId) || itemId <= 0) {
    return;
  }
  tradeOfferInfoTryOnItemId = itemId;
  var tryOnUrl = fetchTradeOfferAssetRender(itemId);
  var details = await fetchTradeOfferItemDetails(itemId);
  if (!isTradeOfferItemInfoModalActive(requestId)) {
    return;
  }
  if (details == null || typeof details !== "object") {
    details = {};
  }
  if (typeof details.creatorName !== "string") {
    details.creatorName = "Roblox";
  }
  if (!Number.isFinite(parseInt(details.creatorTargetId, 10))) {
    details.creatorTargetId = 1;
  }
  if (typeof details.name !== "string" || details.name.length === 0) {
    details.name = 'Unknown Item';
  }
  var normalizedLowestPrice = Number.isFinite(parseInt(details.lowestPrice, 10)) ? parseInt(details.lowestPrice, 10) : 0;
  var itemIsOffsale = isTradeOfferCatalogItemOffsale(details);
  var collectibleItemId = getTradeOfferCollectibleItemId(details);
  var salesData = normalizeTradeOfferChartSalesPayload(await fetchTradeOfferChartSalesData(collectibleItemId));
  var rawSalesContext = await fetchTradeOfferSalesContext(salesData);
  var salesContextVerificationRequired = roproApiAdapter.isVerificationRequired(rawSalesContext);
  var salesContext;
  if (salesContextVerificationRequired) {
    salesContext = { salesData: salesData, recentSales: [], metrics: normalizeTradeOfferSalesTrendMetricsPayload(null) };
  } else if (typeof rawSalesContext === "string" && rawSalesContext.trim().toUpperCase() === "ERROR") {
    salesContext = buildTradeOfferSalesContextFallback(salesData);
  } else {
    salesContext = parseTradeOfferSalesContext(rawSalesContext);
  }
  salesData = salesContext.salesData;
  var recentSales = salesContext.recentSales;
  var salesMetrics = salesContext.metrics;
  var additionalInfo = await fetchTradeOfferAdditionalInfo(itemId);
  if (!isTradeOfferItemInfoModalActive(requestId)) {
    return;
  }
  if (additionalInfo == null || typeof additionalInfo !== "object") {
    additionalInfo = {};
  }

  var itemCardLoading = infoCard.getElementsByClassName("item-card-loading")[0];
  var itemCardName = infoCard.getElementsByClassName("item-card-name")[0];
  var itemCardNameContainer = infoCard.getElementsByClassName("item-name-container")[0];
  var itemCardCreator = infoCard.getElementsByClassName("item-card-creator")[0];
  var itemCardBestPrice = infoCard.getElementsByClassName("item-card-bestprice")[0];
  var itemCardRap = infoCard.getElementsByClassName("item-card-rap")[0];
  var itemCardPriceTrend = infoCard.getElementsByClassName("item-card-price-trend")[0];
  var itemCardPriceTrendIcon = infoCard.getElementsByClassName("item-card-price-trend-icon")[0];
  var itemCardAcronym = infoCard.getElementsByClassName("item-card-acronym")[0];
  var itemCardIFrame = infoCard.getElementsByClassName("item-card-iframe")[0];

  if (itemCardCreator != null) {
    itemCardCreator.textContent = stripTags(details.creatorName);
    itemCardCreator.href = getSafeCreatorProfileLink(details.creatorTargetId) || "https://www.roblox.com/users/1/profile/";
  }
  if (itemCardName != null) {
    itemCardName.textContent = stripTags(details.name);
  }
  if (itemCardBestPrice != null) {
    itemCardBestPrice.textContent = itemIsOffsale
      ? ("Offsale")
      : addCommas(normalizedLowestPrice);
  }
  if (itemCardIFrame != null && itemCardNameContainer != null) {
    var previewHeight = 296 - itemCardNameContainer.getBoundingClientRect().height;
    if (!Number.isFinite(previewHeight) || previewHeight < 170) {
      previewHeight = 170;
    }
    itemCardIFrame.style.height = previewHeight + "px";
  }
  var salesInput = infoCard.getElementsByClassName("item-sales-data")[0];
  if (salesInput != null) {
    salesInput.value = JSON.stringify(salesData);
  }
  var graphForm = infoCard.getElementsByClassName("item-graph-form")[0];
  if (graphForm != null) {
    graphForm.submit();
  }
  var graphFrame = infoCard.getElementsByClassName("item-card-graph")[0];
  if (graphFrame != null) {
    graphFrame.setAttribute("loaded", "true");
  }

  var rap = Number.isFinite(parseInt(salesData.recentAveragePrice, 10))
    ? parseInt(salesData.recentAveragePrice, 10)
    : 0;
  var priceIncrease = Number.isFinite(parseFloat(salesMetrics.priceIncrease))
    ? parseFloat(salesMetrics.priceIncrease)
    : 0;
  var salesMedian = Number.isFinite(parseFloat(salesMetrics.salesMedian))
    ? parseFloat(salesMetrics.salesMedian)
    : rap;
  var trendIsNegative = priceIncrease < 0;
  var priceIncreaseText = (Math.round(priceIncrease * 10) / 10).toFixed(1);
  if (salesContextVerificationRequired) {
    if (itemCardPriceTrendIcon != null) {
      itemCardPriceTrendIcon.textContent = "";
    }
    if (itemCardPriceTrend != null) {
      itemCardPriceTrend.textContent = "—";
    }
  } else {
    if (itemCardPriceTrendIcon != null) {
      itemCardPriceTrendIcon.innerText = trendIsNegative ? "▼" : "▲";
      itemCardPriceTrendIcon.style.color = trendIsNegative ? "#CC0700" : "#7FD60D";
    }
    if (itemCardPriceTrend != null) {
      itemCardPriceTrend.textContent = priceIncreaseText + "%";
      var tradeOfferTrendPeriodNode = document.createElement("p");
      tradeOfferTrendPeriodNode.setAttribute("style", "font-size:9px;display:inline-block;margin-left:5px;");
      tradeOfferTrendPeriodNode.textContent = " Past Month";
      itemCardPriceTrend.appendChild(tradeOfferTrendPeriodNode);
    }
  }

  if (salesMetrics.isProbablyProjected && salesMedian > 0) {
    var projectedWarningHtml =
      `<img src="${chrome.runtime.getURL('/images/warning_symbol.png')}" style="width:40px;float:left;margin-left:40px;"><b style="font-size:14px;float:right;margin-right:40px;"> ${'Probably Projected'}</b><br><p style="font-size:10px;text-align:right;display:inline-block;float:right;margin-top:-3px;margin-right:40px;">${'RAP ' + Math.round((rap - salesMedian) / salesMedian * 100) + '% Above Median'}</p>`;
    var projectedWarningNode = document.createElement("div");
    projectedWarningNode.setAttribute(
      "style",
      "left:8px;top:250px;position:absolute;background-color:#393b3d;padding:10px;border-radius:5px;filter: drop-shadow(#F9CE3A 0px 0px 5px);width:290px;"
    );
    // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
    projectedWarningNode.innerHTML = projectedWarningHtml;
    if (infoCard.childNodes.length > 0 && infoCard.childNodes[0] != null) {
      infoCard.childNodes[0].appendChild(projectedWarningNode);
    }
  }

  if (itemCardRap != null) {
    itemCardRap.textContent = addCommas(parseInt(salesData.recentAveragePrice, 10));
  }
  if (itemCardAcronym != null) {
    itemCardAcronym.textContent = additionalInfo.hasOwnProperty("acronym")
      ? stripTags(additionalInfo["acronym"] == null ? "None" : additionalInfo["acronym"])
      : "—";
  }

  var recentSalesList = infoCard.querySelector("#recentSalesList");
  if (recentSalesList != null) {
    recentSalesList.textContent = "";
    for (var i = 0; i < recentSales.length; i++) {
      addTradeOfferRecentSaleCard(recentSales[i], recentSalesList);
    }
    if (salesContextVerificationRequired) {
      roproApiAdapter.showVerificationPrompt(recentSalesList.parentNode, {
        surface: "trade_board_item_card",
        message: "Verify your RoPro user, then reload this page to see sales trends.",
        before: recentSalesList,
      });
    }
  }

  if (itemCardLoading != null && itemCardLoading.parentNode != null) {
    itemCardLoading.remove();
  }
  tryOnUrl = await tryOnUrl;
  if (!isTradeOfferItemInfoModalActive(requestId)) {
    return;
  }
  if (itemCardIFrame != null) {
    var safeTryOnSrc = null;
    safeTryOnSrc = buildSafeTradeOfferTryOnFrameSrc(tryOnUrl) || "https://ropro.io/render?background=preview";
    itemCardIFrame.src = safeTryOnSrc;
  }
}

function getSafeCreatorProfileLink(creatorId) {
  if (
    typeof roproApiAdapter == null ||
    typeof roproApiAdapter.getSafeRobloxProfileUrl !== "function"
  ) {
    return null
  }
  var normalizedCreatorId = parseInt(creatorId)
  if (!Number.isFinite(normalizedCreatorId) || normalizedCreatorId <= 0) {
    return null
  }
  return roproApiAdapter.getSafeRobloxProfileUrl(
    "https://www.roblox.com/users/" + normalizedCreatorId + "/profile/"
  )
}

function buildSafeTradeOfferTryOnFrameSrc(tryOnUrl) {
  if (
    typeof roproApiAdapter == null ||
    typeof roproApiAdapter.getSafeUpgradeUrl !== "function"
  ) {
    return null
  }
  try {
    var baseRenderUrl = "https://ropro.io/render"
    var normalizedQuery = normalizeRobloxRenderUrlToken(tryOnUrl)
    var renderSrc = baseRenderUrl
    if (normalizedQuery.length > 0) {
      renderSrc += "?" + normalizedQuery
    }
    renderSrc += (normalizedQuery.length > 0 ? "&" : "?") + "background=preview"
    return roproApiAdapter.getSafeUpgradeUrl(renderSrc)
  } catch (e) {
    return null
  }
}

function openTradeOfferItemChartModal(item) {
  if (item == null || !Number.isFinite(parseInt(item.id, 10)) || parseInt(item.id, 10) <= 0) {
    return;
  }
  closeTradeOfferItemChartModal();
  var itemId = parseInt(item.id, 10);
  var requestId = offersState.chartModal.requestId + 1;
  offersState.chartModal.requestId = requestId;

  var overlay = document.createElement("div");
  overlay.className = "ropro-trade-offers-chart-modal-overlay";
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.zIndex = "100002";
  overlay.style.backgroundColor = "rgba(0,0,0,0.66)";
  overlay.style.display = "flex";
  overlay.style.alignItems = "center";
  overlay.style.justifyContent = "center";
  overlay.style.padding = "12px";
  overlay.style.overflow = "auto";

  var chartTarget = "item_card_graph_" + itemId + "_" + new Date().getTime();
  var infoCardHtml =
    `<div uib-popover-template-popup="" uib-title="" class="dark-theme tradeinfocard popover ng-scope ng-isolate-scope bottom people-info-card-container card-with-game fade in" tooltip-animation-class="fade" uib-tooltip-classes="" ng-class="{ in: isOpen }" style="display:block;position:relative;filter: drop-shadow(rgb(0, 0, 0) 0px 0px 2px); width:950px; min-width:950px; min-height:420px; max-height:calc(100vh - 24px); overflow:auto; margin:0 auto;">
			<button type="button" aria-label="Close item info card" class="btn-control-sm ropro-trade-infocard-close-inline" style="position:absolute;top:4px;right:10px;z-index:12;background:rgba(20,22,26,0.95);color:#fff;border:1px solid rgba(255,255,255,0.45);border-radius:8px;width:28px;height:28px;line-height:26px;padding:0;font-weight:700;font-size:21px;">×</button>
			<div style="left:0px;top:0px;width:100%;height:100%;background-color:#393b3d;" class="arrow item-card-loading">${buildRoProLoader({id: "itemCardLoading", className: "ropro-branded-loader-fill", style: "width:100%; height:100%; visibility: initial !important;"})}</div>
			<div style="left:467px;transform:scale(2);top:-10px;" class="arrow"></div>
			<div class="popover-inner" style="width:950px;height:320px;">
				<div style="float:left;"><h3 style="width:300px;padding-top:5px;padding-left:10px;padding-bottom:5px;transform:scale(1);"><div class="border-bottom item-name-container">
					<a href="https://www.roblox.com/catalog/${itemId}/" target="_blank"><h3 class="item-card-name">---</h3></a>
					<div><span class="text-label">By <a href="" class="text-name item-card-creator">---</a></span></div>
				</div></h3><iframe class="item-card-iframe" style="float:left;border:none;width:290px;margin-left:8.5px;height:245px;border-radius:7px;background-color:#232527;" src="https://ropro.io/render/index.php?background=preview" scrolling="no"></iframe></div>
				<form class="item-graph-form" style="display:none;" action="${roproApiAdapter.buildItemGraphUrl()}" method="post" target="${chartTarget}">
					<input class="item-sales-data" name="salesData" value=''>
					<input class="input-submit" type="submit">
				</form>
				<div class="ropro-item-card-graph-shell" style="position:relative;display:inline-block;width:466px;height:307px;vertical-align:top;">
					${buildRoProLoader({id: "itemGraphLoading", className: "ropro-branded-loader-fill", style: "visibility: initial !important;position:absolute;left:7px;top:7px;width:452px;height:300px;z-index:1;"})}
					<iframe loaded='false' name="${chartTarget}" onload="if (this.getAttribute('loaded') == 'true') { var loader = this.parentNode.querySelector('#itemGraphLoading'); if (loader != null) { loader.remove(); } }" class="item-card-graph" style="display:block;border:none;width:452px;height:300px;border-radius:10px;margin-left:7px;margin-right:7px;margin-top:7px;background-color:#232527;" src="" scrolling="no"></iframe>
				</div>
				<div style="margin-left:-1.5px;width:100%;height:340px;background-color:#232527;border-radius:6px;float:right;width:173px;height:406px;margin-right:10px;margin-top:7px;"><div style="padding:5px;padding-left:10px;padding-right:10px;"><h5 style="font-weight:bold;font-size:20px;text-align:center;padding-bottom:0px;border-bottom:1px solid white;">${'Recent Sales'}</h5><p style="font-weight:bold;font-size:10px;text-align:center;padding:0px;padding-bottom:0px;padding-top:4px;">${'Detected by ropro.io'}</p></div>
				<ul style="width:100%;height:340px;background-color:#232527;overflow-y:auto;overflow-x:hidden;" id="recentSalesList">
				</ul></div><div class="popover-inner" style="width:768px;height:100px;">
				<div style="float:left;width:100%;height:100%;padding:10px;padding-top:0px;margin-top:0px;padding-bottom:0px;"><div style="width:100%;height:100%;background-color:#232527;border-radius:6px;display:flex;"><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Best Price'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-bestprice">---</b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Average Price'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="icon-robux-white-16x16 wait-for-i18n-format-render"></span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-rap">---</b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Monthly Trend'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															<span class="item-card-price-trend-icon" style="color:#7FD60D;font-weight:700;display:inline-block;width:14px;text-align:center;">▲</span>
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-price-trend"><p style="font-size:11px;display:inline-block;margin-left:5px;"> ${'This Month'}</p></b>
													</div></div><div style="flex:1;padding:15px;padding-right:0px;"><h3 class="text-label field-label price-label">${'Acronym'}</h3><div class="icon-text-wrapper clearfix icon-robux-price-container">
															
			
															<b class="text-robux-md wait-for-i18n-format-render item-card-acronym">AKoTN</b>
													</div></div></div></div>
			</div></div><div class="popover-inner" style="width:100px;height:100px;">		
			</div>
			
			</div>`;

  var infoCard = document.createElement("div");
  // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
  infoCard.innerHTML = infoCardHtml;
  var nameContainer = infoCard.getElementsByClassName("item-name-container")[0];
  if (nameContainer != null) {
    var nameAnchor = nameContainer.getElementsByTagName("a")[0];
    if (nameAnchor != null) {
      var robloxItemUrl = buildRobloxItemUrl(itemId, isBundleItemId(itemId));
      if (robloxItemUrl != null) {
        nameAnchor.href = robloxItemUrl;
      }
    }
  }
  var infoCardRoot = infoCard.childNodes[0];
  var inlineClose = infoCard.getElementsByClassName("ropro-trade-infocard-close-inline")[0];
  if (inlineClose != null) {
    inlineClose.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      closeTradeOfferItemChartModal();
    });
  }
  overlay.addEventListener("click", function (event) {
    if (infoCardRoot == null || !infoCardRoot.contains(event.target)) {
      closeTradeOfferItemChartModal();
    }
  });
  overlay.appendChild(infoCard);
  offersState.chartModal.visible = true;
  offersState.chartModal.overlay = overlay;
  document.body.appendChild(overlay);
  formatTradeOfferItemInfoCard(item, infoCard, requestId);
}

function createTradeOfferRobloxItemLink(assetId, nameText) {
  var normalizedId = parseInt(assetId, 10);
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
    return null;
  }
  var link = document.createElement("a");
  link.className = "ropro-trade-offer-item-name ropro-trade-offer-item-name-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = buildRobloxItemUrl(normalizedId, isBundleItemId(normalizedId)) || ("https://www.roblox.com/catalog/" + normalizedId + "/Item");
  link.textContent = stripTags(String(nameText || ("Item " + normalizedId)));
  var openRobloxItemLabel = "Open Roblox item page";
  link.title = openRobloxItemLabel;
  link.setAttribute("aria-label", openRobloxItemLabel);
  return link;
}

function createTradeOfferItemRolimonsLogoLink(assetId) {
  var normalizedId = parseInt(assetId, 10);
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
    return null;
  }
  var link = document.createElement("a");
  link.className = "ropro-trade-offer-item-rolimons-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = buildRolimonsItemUrl(normalizedId, isBundleItemId(normalizedId)) || ("https://www.rolimons.com/item/" + normalizedId);
  link.setAttribute(
    "aria-label",
    "Rolimon's item page"
  );
  link.title = "Open Rolimon's item page";
  var logo = document.createElement("img");
  logo.src = chrome.runtime.getURL("/images/rolimons_logo_icon_blue.png");
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  link.appendChild(logo);
  return link;
}

function createTradeOfferInlineRolimonsItemLink(assetId) {
  var normalizedId = parseInt(assetId, 10);
  if (!Number.isFinite(normalizedId) || normalizedId <= 0) {
    return null;
  }
  var link = document.createElement("a");
  link.className = "ropro-trade-offers-inline-item-rolimons-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = buildRolimonsItemUrl(normalizedId, isBundleItemId(normalizedId)) || ("https://www.rolimons.com/item/" + normalizedId);
  var openRolimonsItemLabel = "Open Rolimon's item page";
  link.setAttribute("aria-label", openRolimonsItemLabel);
  link.title = openRolimonsItemLabel;
  var logo = document.createElement("img");
  logo.src = chrome.runtime.getURL("/images/rolimons_logo_icon_blue.png");
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  link.appendChild(logo);
  link.addEventListener("click", function (event) {
    event.stopPropagation();
  });
  link.addEventListener("keydown", function (event) {
    event.stopPropagation();
  });
  return link;
}

function createTradeOfferPickerNameNode(nameText, assetId, includeRolimonsLink) {
  var nameRow = document.createElement("div");
  nameRow.className = "ropro-trade-offers-picker-name-row";
  var nameNode = document.createElement("div");
  nameNode.className = "ropro-trade-offers-picker-name";
  nameNode.textContent = stripTags(String(nameText || ""));
  nameRow.appendChild(nameNode);
  if (includeRolimonsLink !== true) {
    return nameRow;
  }
  var rolimonsLink = createTradeOfferInlineRolimonsItemLink(assetId);
  if (rolimonsLink == null) {
    return nameRow;
  }
  rolimonsLink.classList.add("ropro-trade-offers-inline-item-rolimons-link-name");
  nameRow.appendChild(rolimonsLink);
  return nameRow;
}

function createTradeOfferItemChartButton(item) {
  var button = createButton("", "ropro-trade-offer-item-chart-btn");
  var itemName = stripTags(String(item != null && typeof item.name === "string" && item.name.length > 0 ? item.name : ""));
  var chartAriaLabel;
  if (itemName.length > 0) {
    chartAriaLabel = "Open chart for " + itemName;
  } else {
    chartAriaLabel = "Open chart for item";
  }
  button.setAttribute("aria-label", chartAriaLabel);
  button.title = "Open chart";
  var icon = document.createElement("img");
  icon.src = chrome.runtime.getURL("/images/chart_icon.svg");
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  button.appendChild(icon);
  button.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
    openTradeOfferItemChartModal(item);
  });
  return button;
}

function createTradeOfferItemValueStack(value, rap) {
  var wrapper = document.createElement("div");
  wrapper.className = "ropro-trade-offer-item-value";
  var valueRapSegments = getTradeOfferValueRapSegments(value, rap, false);
  for (var segmentIndex = 0; segmentIndex < valueRapSegments.length; segmentIndex++) {
    var segmentLine = document.createElement("div");
    segmentLine.className = "ropro-trade-offer-item-value-line";
    segmentLine.textContent = valueRapSegments[segmentIndex];
    wrapper.appendChild(segmentLine);
  }
  return wrapper;
}

function createItemCard(item) {
  var card = document.createElement("div");
  card.className = "ropro-trade-offer-item";
  if (item == null || item.id <= 0) {
    if (item != null && item.isTerm === true) {
      card.classList.add("ropro-trade-offer-item-term");
      var termName = document.createElement("div");
      termName.className = "ropro-trade-offer-item-name";
      termName.textContent = item.name || ("Term");
      card.appendChild(termName);
      return card;
    }
    var empty = document.createElement("div");
    empty.className = "ropro-trade-offer-empty";
    empty.textContent = "No item selected";
    card.appendChild(empty);
    return card;
  }
  card.appendChild(
    createThumbnailFrame("ropro-trade-offer-thumb", item.name || ("Item " + item.id), item.id, isBundleItemId(item.id))
  );

  var actions = document.createElement("div");
  actions.className = "ropro-trade-offer-item-actions";
  actions.appendChild(createTradeOfferItemChartButton(item));
  card.appendChild(actions);

  var nameRow = document.createElement("div");
  nameRow.className = "ropro-trade-offer-item-name-row";
  var nameText = item.name || ("Item " + item.id);
  var name = createTradeOfferRobloxItemLink(item.id, nameText);
  if (name == null) {
    name = document.createElement("div");
    name.className = "ropro-trade-offer-item-name";
    name.textContent = stripTags(String(nameText));
  }
  nameRow.appendChild(name);
  var rolimonsItemLink = createTradeOfferItemRolimonsLogoLink(item.id);
  if (rolimonsItemLink != null) {
    nameRow.appendChild(rolimonsItemLink);
  }
  card.appendChild(nameRow);

  card.appendChild(createTradeOfferItemValueStack(item.value, item.rap));

  var badgeRow = document.createElement("div");
  badgeRow.className = "ropro-trade-offer-badge-row";
  if (item.projected === true) {
    var projectedBadge = document.createElement("span");
    projectedBadge.className = "ropro-trade-offer-badge ropro-trade-offer-badge-projected";
    projectedBadge.textContent = "Projected";
    badgeRow.appendChild(projectedBadge);
  }
  if (item.onHold === true) {
    var holdBadge = document.createElement("span");
    holdBadge.className = "ropro-trade-offer-badge ropro-trade-offer-badge-hold";
    holdBadge.textContent = "On Hold";
    badgeRow.appendChild(holdBadge);
  }
  var demandLabel = parseDemandLabel(item.demand);
  if (demandLabel.length > 0) {
    var demandBadge = document.createElement("span");
    demandBadge.className = "ropro-trade-offer-badge";
    demandBadge.textContent = "Demand: " + demandLabel;
    badgeRow.appendChild(demandBadge);
  }
  if (badgeRow.childNodes.length > 0) {
    card.appendChild(badgeRow);
  }
  return card;
}

function createExternalTradeOfferLink(label, href) {
  var link = document.createElement("a");
  link.className = "ropro-trade-offer-inline-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = href;
  link.textContent = label;
  return link;
}

function createRolimonsProfileLogoLink(userId) {
  var link = document.createElement("a");
  link.className = "ropro-trade-offer-rolimons-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = "https://www.rolimons.com/player/" + userId;
  var rolimonsProfileLabel = "Rolimon's profile";
  link.setAttribute("aria-label", rolimonsProfileLabel);
  link.title = rolimonsProfileLabel;
  var logo = document.createElement("img");
  logo.src = chrome.runtime.getURL("/images/rolimons_logo_icon_blue.png");
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  link.appendChild(logo);
  return link;
}

async function deleteTradeOfferById(wishId) {
  var response = await deleteWishlistEntry(wishId);
  if (roproApiAdapter.isVerificationRequired(response)) {
    return { ok: false, verificationRequired: true, error: "" };
  }
  var parsed = parsePayload(response);
  if (parsed == null || parsed === "ERROR") {
    return {
      ok: false,
      error: "Unable to delete that trade board post right now.",
    };
  }
  if (typeof parsed === "object" && typeof parsed.error === "string" && parsed.error.length > 0) {
    return { ok: false, error: parsed.error };
  }
  if (typeof parsed === "object" && parsed.success === true) {
    return { ok: true };
  }
  return {
    ok: false,
    error: "Unable to confirm that the trade board post was deleted.",
  };
}

function normalizeWishRowsFromPayload(parsed) {
  var rows = Array.isArray(parsed.wishes) ? parsed.wishes : [];
  var normalizedRows = [];
  for (var i = 0; i < rows.length; i++) {
    var normalizedRow = normalizeWishRow(rows[i]);
    if (normalizedRow != null) {
      normalizedRows.push(normalizedRow);
    }
  }
  return normalizedRows;
}

function maybeRefreshOffersListAfterPostMutations() {
  if (offersState.loading) {
    return;
  }
  if (offersState.wishes.length === 0) {
    return;
  }
  loadTradeOffers(true);
}

async function handleDeleteOfferFromOffersTab(wishId, buttonNode) {
  if (buttonNode != null) {
    buttonNode.disabled = true;
  }
  var deleteResult = await deleteTradeOfferById(wishId);
  if (buttonNode != null) {
    buttonNode.disabled = false;
  }
  if (deleteResult.ok !== true) {
    if (deleteResult.verificationRequired === true) {
      showTradeOffersVerificationPrompt(
        offersState.ui.status,
        "Verify your RoPro user, then reload this page to delete posts.",
        "trade_board"
      );
      return;
    }
    setStatusText(deleteResult.error);
    return;
  }
  await loadTradeOffers(true);
}

async function handleDeleteOfferFromMyPostsTab(wishId, buttonNode) {
  if (buttonNode != null) {
    buttonNode.disabled = true;
  }
  var deleteResult = await deleteTradeOfferById(wishId);
  if (buttonNode != null) {
    buttonNode.disabled = false;
  }
  if (deleteResult.ok !== true) {
    if (deleteResult.verificationRequired === true) {
      showTradeOffersVerificationPrompt(
        offersState.ui.myPostsStatus,
        "Verify your RoPro user, then reload this page to delete posts.",
        "trade_board_my_posts"
      );
      return;
    }
    setMyPostsStatusText(deleteResult.error);
    return;
  }
  await loadMyTradePosts(true);
  maybeRefreshOffersListAfterPostMutations();
}

async function renderWishCards(wishes, listNode, loadMoreNode, hasMore, onDeleteWish) {
  if (listNode == null) {
    return;
  }
  listNode.textContent = "";
  for (var i = 0; i < wishes.length; i++) {
    var wish = wishes[i];
    for (var offerIndex = 0; offerIndex < wish.items.length; offerIndex++) {
      enrichItemFromMetadata(wish.items[offerIndex]);
    }
    for (var wantIndex = 0; wantIndex < wish.wantedItems.length; wantIndex++) {
      enrichItemFromMetadata(wish.wantedItems[wantIndex]);
    }

    var card = document.createElement("div");
    card.className = "ropro-trade-offer-card";

    var header = document.createElement("div");
    header.className = "ropro-trade-offer-header";
    var userBlock = document.createElement("div");
    var userLink = document.createElement("a");
    userLink.className = "ropro-trade-offer-user";
    userLink.target = "_blank";
    userLink.rel = "noopener noreferrer";
    userLink.href = wish.user > 0 ? "https://www.roblox.com/users/" + wish.user + "/profile" : "#";
    userLink.textContent = wish.username;
    var userRow = document.createElement("div");
    userRow.className = "ropro-trade-offer-user-row";
    userRow.appendChild(userLink);
    if (wish.user > 0) {
      userRow.appendChild(createRolimonsProfileLogoLink(wish.user));
      var tradeLinkLabel = "Trade";
      var tradeLink = createExternalTradeOfferLink(tradeLinkLabel, "https://www.roblox.com/users/" + wish.user + "/trade");
      tradeLink.classList.add("ropro-trade-offer-trade-link");
      userRow.appendChild(tradeLink);
    }
    userBlock.appendChild(userRow);
    var meta = document.createElement("div");
    meta.className = "ropro-trade-offer-meta";
    meta.textContent = relativeTimeFromMs(wish.posted);
    userBlock.appendChild(meta);
    header.appendChild(userBlock);

    var showSideTotals = offersState.valueCalculatorEnabled;
    var offerTotal = 0;
    var wantedTotal = 0;
    if (showSideTotals) {
      offerTotal = sumItemValues(wish.items);
      wantedTotal = sumItemValues(wish.wantedItems);
    }

    if (
      offersState.myUserId != null &&
      wish.user === offersState.myUserId &&
      typeof onDeleteWish === "function"
    ) {
      var deleteButton = createButton(
        "Delete",
        "btn-control-sm ropro-trade-offers-danger"
      );
      deleteButton.addEventListener("click", function (wishId, buttonNode) {
        return async function () {
          await onDeleteWish(wishId, buttonNode);
        };
      }(wish.wishid, deleteButton));
      header.appendChild(deleteButton);
    }

    card.appendChild(header);

    var sections = document.createElement("div");
    sections.className = "ropro-trade-offer-sections";

    var offerSection = document.createElement("div");
    offerSection.className = "ropro-trade-offer-side ropro-trade-offer-side-offering";
    var offerTitle = document.createElement("div");
    offerTitle.className = "ropro-trade-offer-section-title";
    offerTitle.classList.add("ropro-trade-offer-side-title");
    offerTitle.textContent = "Offering";
    if (showSideTotals) {
      var offerTotalValue = document.createElement("span");
      offerTotalValue.className = "ropro-trade-offer-side-value";
      offerTotalValue.textContent = ": " + addCommas(offerTotal);
      offerTitle.appendChild(offerTotalValue);
    }
    var offerItems = document.createElement("div");
    offerItems.className = "ropro-trade-offer-items";
    var offerVisibleCount = 0;
    for (var offerItemIndex = 0; offerItemIndex < wish.items.length; offerItemIndex++) {
      if (wish.items[offerItemIndex].id === -1) {
        continue;
      }
      offerVisibleCount++;
      offerItems.appendChild(createItemCard(wish.items[offerItemIndex]));
    }
    if (offerVisibleCount === 0) {
      var offerEmpty = document.createElement("div");
      offerEmpty.className = "ropro-trade-offer-empty";
      offerEmpty.textContent = "No offered items listed.";
      offerItems.appendChild(offerEmpty);
    }
    offerSection.appendChild(offerTitle);
    offerSection.appendChild(offerItems);
    sections.appendChild(offerSection);

    var wantedSection = document.createElement("div");
    wantedSection.className = "ropro-trade-offer-side ropro-trade-offer-side-wants";
    var wantedTitle = document.createElement("div");
    wantedTitle.className = "ropro-trade-offer-section-title";
    wantedTitle.classList.add("ropro-trade-offer-side-title");
    wantedTitle.textContent = "Wants";
    if (showSideTotals) {
      var wantedTotalValue = document.createElement("span");
      wantedTotalValue.className = "ropro-trade-offer-side-value";
      wantedTotalValue.textContent = ": " + addCommas(wantedTotal);
      wantedTitle.appendChild(wantedTotalValue);
    }
    var wantedItems = document.createElement("div");
    wantedItems.className = "ropro-trade-offer-items";
    var wantedVisibleCount = 0;
    for (var wantedIndex = 0; wantedIndex < wish.wantedItems.length; wantedIndex++) {
      if (wish.wantedItems[wantedIndex].id === -1) {
        continue;
      }
      wantedVisibleCount++;
      wantedItems.appendChild(createItemCard(wish.wantedItems[wantedIndex]));
    }
    if (wantedVisibleCount === 0) {
      var wantedEmpty = document.createElement("div");
      wantedEmpty.className = "ropro-trade-offer-empty";
      wantedEmpty.textContent = "No requested items listed.";
      wantedItems.appendChild(wantedEmpty);
    }
    wantedSection.appendChild(wantedTitle);
    wantedSection.appendChild(wantedItems);
    sections.appendChild(wantedSection);
    card.appendChild(sections);

    listNode.appendChild(card);
  }

  if (loadMoreNode != null) {
    loadMoreNode.style.display = hasMore === true ? "" : "none";
  }
}

async function renderWishes() {
  await renderWishCards(
    offersState.wishes,
    offersState.ui.list,
    offersState.ui.loadMore,
    offersState.hasMore,
    handleDeleteOfferFromOffersTab
  );
}

async function renderMyPosts() {
  await renderWishCards(
    offersState.myPosts,
    offersState.ui.myPostsList,
    offersState.ui.myPostsLoadMore,
    offersState.myPostsHasMore,
    handleDeleteOfferFromMyPostsTab
  );
  updateMyPostsDeleteAllButtonState();
}

async function loadTradeOffers(reset) {
  if (offersState.loading) {
    return;
  }
  if (!canViewTradeOffers()) {
    return;
  }
  offersState.loading = true;
  setRefreshButtonLoading(true);
  if (reset) {
    offersState.page = 0;
    offersState.wishes = [];
    offersState.hasMore = false;
  }
  setTradeBoardLoadingStatus();
  if (offersState.ui.loadMore != null) {
    offersState.ui.loadMore.disabled = true;
  }

  var response = await fetchWishlistAll(buildTradeOffersQueryPayload(offersState.page));
  var parsed = parsePayload(response);
  if (parsed == null || typeof parsed !== "object") {
    if (roproApiAdapter.isVerificationRequired(response)) {
      showTradeOffersVerificationPrompt(
        offersState.ui.status,
        "Verify your RoPro user, then reload this page to see Trade Board posts.",
        "trade_board"
      );
    } else {
      setStatusText(
        "Unable to load Trade Board right now."
      );
    }
    offersState.loading = false;
    if (offersState.ui.loadMore != null) {
      offersState.ui.loadMore.disabled = false;
    }
    setRefreshButtonLoading(false);
    return;
  }
  syncTradeOfferPostCooldownFromPayload(parsed);
  if (typeof parsed.error === "string") {
    setStatusText(parsed.error);
    offersState.loading = false;
    if (offersState.ui.loadMore != null) {
      offersState.ui.loadMore.disabled = false;
    }
    setRefreshButtonLoading(false);
    return;
  }

  var normalizedRows = normalizeWishRowsFromPayload(parsed);

  await hydrateItemMetadataForWishes(normalizedRows);

  if (reset) {
    offersState.wishes = normalizedRows;
  } else {
    offersState.wishes = offersState.wishes.concat(normalizedRows);
  }

  offersState.hasMore = parsed.more === true;
  offersState.page += 1;

  if (offersState.wishes.length === 0) {
    if (hasActiveTradeOffersFilters()) {
      setStatusText(
        "No Trade Board posts match the current filters."
      );
    } else {
      setStatusText(
        "No Trade Board posts yet. Post one to get started."
      );
    }
  } else {
    setStatusText("");
  }

  await renderWishes();

  offersState.loading = false;
  if (offersState.ui.loadMore != null) {
    offersState.ui.loadMore.disabled = false;
  }
  setRefreshButtonLoading(false);
}

async function loadMyTradePosts(reset) {
  if (offersState.myPostsLoading) {
    return;
  }
  if (!canViewTradeOffers()) {
    return;
  }
  if (!Number.isFinite(parseInt(offersState.myUserId, 10)) || parseInt(offersState.myUserId, 10) <= 0) {
    offersState.myPosts = [];
    offersState.myPostsHasMore = false;
    setMyPostsStatusText(
      "You must be signed in to manage your posts."
    );
    await renderMyPosts();
    return;
  }
  offersState.myPostsLoading = true;
  updateMyPostsDeleteAllButtonState();
  if (reset) {
    offersState.myPostsPage = 0;
    offersState.myPosts = [];
    offersState.myPostsHasMore = false;
  }
  setMyPostsStatusText(
    "Loading your posts..."
  );
  if (offersState.ui.myPostsLoadMore != null) {
    offersState.ui.myPostsLoadMore.disabled = true;
  }

  var response = await fetchWishlistAll(buildMyPostsQueryPayload(offersState.myPostsPage));
  var parsed = parsePayload(response);
  if (parsed == null || typeof parsed !== "object") {
    if (roproApiAdapter.isVerificationRequired(response)) {
      showTradeOffersVerificationPrompt(
        offersState.ui.myPostsStatus,
        "Verify your RoPro user, then reload this page to see your posts.",
        "trade_board_my_posts"
      );
    } else {
      setMyPostsStatusText(
        "Unable to load your posts right now."
      );
    }
    offersState.myPostsLoading = false;
    if (offersState.ui.myPostsLoadMore != null) {
      offersState.ui.myPostsLoadMore.disabled = false;
    }
    updateMyPostsDeleteAllButtonState();
    return;
  }
  syncTradeOfferPostCooldownFromPayload(parsed);
  if (typeof parsed.error === "string") {
    setMyPostsStatusText(parsed.error);
    offersState.myPostsLoading = false;
    if (offersState.ui.myPostsLoadMore != null) {
      offersState.ui.myPostsLoadMore.disabled = false;
    }
    updateMyPostsDeleteAllButtonState();
    return;
  }

  var normalizedRows = normalizeWishRowsFromPayload(parsed).filter(function (row) {
    return offersState.myUserId != null && row.user === offersState.myUserId;
  });
  await hydrateItemMetadataForWishes(normalizedRows);
  if (reset) {
    offersState.myPosts = normalizedRows;
  } else {
    offersState.myPosts = offersState.myPosts.concat(normalizedRows);
  }
  offersState.myPostsHasMore = parsed.more === true;
  offersState.myPostsPage += 1;
  offersState.myPostsLoadedOnce = true;

  if (offersState.myPosts.length === 0) {
    setMyPostsStatusText(
      "You have no posted Trade Board posts."
    );
  } else {
    setMyPostsStatusText(
      addCommas(offersState.myPosts.length) +
        " posted offer" +
        (offersState.myPosts.length === 1 ? "" : "s")
    );
  }

  await renderMyPosts();
  offersState.myPostsLoading = false;
  if (offersState.ui.myPostsLoadMore != null) {
    offersState.ui.myPostsLoadMore.disabled = false;
  }
  updateMyPostsDeleteAllButtonState();
}

function closeMyPostsDeleteAllModal() {
  if (!offersState.myPostsDeleteModal.visible || offersState.myPostsDeleteModal.overlay == null) {
    return;
  }
  var overlay = offersState.myPostsDeleteModal.overlay;
  if (overlay.parentNode != null) {
    overlay.parentNode.removeChild(overlay);
  }
  offersState.myPostsDeleteModal.visible = false;
  offersState.myPostsDeleteModal.overlay = null;
  updateMyPostsDeleteAllButtonState();
}

async function fetchAllMyPostIdsForDeletion() {
  if (!Number.isFinite(parseInt(offersState.myUserId, 10)) || parseInt(offersState.myUserId, 10) <= 0) {
    return {
      error: "You must be signed in to delete your posts.",
    };
  }
  var ids = [];
  var seen = {};
  var page = 0;
  var guard = 0;
  while (guard < 250) {
    var response = await fetchWishlistAll(buildMyPostsQueryPayload(page));
    if (roproApiAdapter.isVerificationRequired(response)) {
      return { error: "", verificationRequired: true };
    }
    var parsed = parsePayload(response);
    if (parsed == null || typeof parsed !== "object") {
      return {
        error: "Unable to load your posts right now.",
      };
    }
    syncTradeOfferPostCooldownFromPayload(parsed);
    if (typeof parsed.error === "string") {
      return { error: parsed.error };
    }
    var normalizedRows = normalizeWishRowsFromPayload(parsed);
    for (var rowIndex = 0; rowIndex < normalizedRows.length; rowIndex++) {
      var row = normalizedRows[rowIndex];
      if (
        row == null ||
        !Number.isFinite(parseInt(row.wishid, 10)) ||
        row.user !== offersState.myUserId
      ) {
        continue;
      }
      var wishId = parseInt(row.wishid, 10);
      if (seen[String(wishId)] === true) {
        continue;
      }
      seen[String(wishId)] = true;
      ids.push(wishId);
    }
    if (parsed.more !== true) {
      break;
    }
    page += 1;
    guard += 1;
  }
  if (guard >= 250) {
    return {
      error: "Unable to confirm every post for deletion. Please try again.",
    };
  }
  return { ids: ids };
}

async function deleteAllMyPosts() {
  var collected = await fetchAllMyPostIdsForDeletion();
  if (collected == null || typeof collected !== "object") {
    return {
      error: "Unable to load your posts right now.",
    };
  }
  if (typeof collected.error === "string") {
    return { error: collected.error, verificationRequired: collected.verificationRequired === true };
  }
  var ids = Array.isArray(collected.ids) ? collected.ids : [];
  if (ids.length === 0) {
    return { deleted: 0, failed: 0, total: 0 };
  }
  var deleted = 0;
  var failed = 0;
  var firstError = "";
  for (var i = 0; i < ids.length; i++) {
    var deleteResult = await deleteTradeOfferById(ids[i]);
    if (deleteResult.ok === true) {
      deleted += 1;
    } else {
      failed += 1;
      if (firstError.length === 0 && typeof deleteResult.error === "string" && deleteResult.error.length > 0) {
        firstError = deleteResult.error;
      }
    }
  }
  return {
    deleted: deleted,
    failed: failed,
    total: ids.length,
    firstError: firstError,
  };
}

function openMyPostsDeleteAllModal() {
  if (offersState.myPostsDeleteModal.deleting || offersState.myPosts.length === 0) {
    return;
  }
  closeMyPostsDeleteAllModal();
  var overlay = document.createElement("div");
  overlay.className = "ropro-trade-offers-confirm-overlay";
  var modal = document.createElement("div");
  modal.className = "ropro-trade-offers-confirm-modal";
  var title = document.createElement("div");
  title.className = "ropro-trade-offers-confirm-title";
  title.textContent = "Delete all posts?";
  var message = document.createElement("p");
  message.className = "ropro-trade-offers-confirm-copy";
  message.textContent = "This will delete all of your Trade Board posts. This action cannot be undone.";
  var actions = document.createElement("div");
  actions.className = "ropro-trade-offers-confirm-actions";
  var cancelButton = createButton(
    "Cancel",
    "btn-control-sm"
  );
  var confirmButton = createButton(
    "Delete All",
    "btn-control-sm ropro-trade-offers-delete-all-confirm-btn"
  );

  cancelButton.addEventListener("click", function () {
    if (offersState.myPostsDeleteModal.deleting) {
      return;
    }
    closeMyPostsDeleteAllModal();
  });
  confirmButton.addEventListener("click", async function () {
    if (offersState.myPostsDeleteModal.deleting) {
      return;
    }
    offersState.myPostsDeleteModal.deleting = true;
    updateMyPostsDeleteAllButtonState();
    confirmButton.disabled = true;
    cancelButton.disabled = true;
    setMyPostsStatusText(
      "Deleting your posts..."
    );
    var deletionResult = await deleteAllMyPosts();
    offersState.myPostsDeleteModal.deleting = false;
    closeMyPostsDeleteAllModal();
    if (deletionResult == null || typeof deletionResult !== "object") {
      setMyPostsStatusText(
        "Unable to delete your posts right now."
      );
      updateMyPostsDeleteAllButtonState();
      return;
    }
    if (typeof deletionResult.error === "string") {
      if (deletionResult.verificationRequired === true) {
        showTradeOffersVerificationPrompt(
          offersState.ui.myPostsStatus,
          "Verify your RoPro user, then reload this page to delete posts.",
          "trade_board_my_posts"
        );
      } else {
        setMyPostsStatusText(deletionResult.error);
      }
      updateMyPostsDeleteAllButtonState();
      return;
    }
    var deleted = Number.isFinite(parseInt(deletionResult.deleted, 10)) ? parseInt(deletionResult.deleted, 10) : 0;
    var failed = Number.isFinite(parseInt(deletionResult.failed, 10)) ? parseInt(deletionResult.failed, 10) : 0;
    await loadMyTradePosts(true);
    maybeRefreshOffersListAfterPostMutations();
    if (deleted === 0 && failed === 0) {
      setMyPostsStatusText(
        "You have no posted Trade Board posts."
      );
      return;
    }
    if (failed > 0) {
      var failureCopy = ("Deleted " + addCommas(deleted) + " post" + (deleted === 1 ? "" : "s") + ".");
      if (deleted === 0) {
        failureCopy = "Unable to delete your posts right now.";
      }
      if (typeof deletionResult.firstError === "string" && deletionResult.firstError.length > 0) {
        failureCopy += " " + deletionResult.firstError;
      }
      setMyPostsStatusText(failureCopy);
      return;
    }
    setMyPostsStatusText(
      ("Deleted " + addCommas(deleted) + " post" + (deleted === 1 ? "" : "s") + ".")
    );
  });

  actions.appendChild(cancelButton);
  actions.appendChild(confirmButton);
  modal.appendChild(title);
  modal.appendChild(message);
  modal.appendChild(actions);
  overlay.appendChild(modal);
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay && !offersState.myPostsDeleteModal.deleting) {
      closeMyPostsDeleteAllModal();
    }
  });

  offersState.myPostsDeleteModal.visible = true;
  offersState.myPostsDeleteModal.overlay = overlay;
  document.body.appendChild(overlay);
}
