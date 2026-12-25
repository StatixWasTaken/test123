function closeComposerModal() {
  if (!offersState.composer.visible || offersState.composer.overlay == null) {
    return;
  }
  if (offersState.composer.overlay.parentNode != null) {
    offersState.composer.overlay.parentNode.removeChild(offersState.composer.overlay);
  }
  offersState.composer.visible = false;
  offersState.composer.overlay = null;
  offersState.composer.offeredFilter = "";
  offersState.composer.wantedFilter = "";
  offersState.composer.wantedRows = [];
  offersState.composer.wantedSelected = [];
  offersState.composer.offeredSelected = [];
  offersState.composer.status = "";
}

function updateComposerStatus(text) {
  offersState.composer.status = stripTags(String(text || ""));
  var statusNode = offersState.composer.overlay
    ? offersState.composer.overlay.querySelector(".ropro-trade-offers-composer-status")
    : null;
  if (statusNode != null) {
    roproApiAdapter.removeVerificationPrompt(statusNode);
    statusNode.textContent = offersState.composer.status;
  }
}

function getComposerOfferedSelectionIndex(selectionKey) {
  for (var i = 0; i < offersState.composer.offeredSelected.length; i++) {
    if (String(offersState.composer.offeredSelected[i].selectionKey) === String(selectionKey)) {
      return i;
    }
  }
  return -1;
}

function getComposerOfferedSelectedCount() {
  var total = 0;
  for (var i = 0; i < offersState.composer.offeredSelected.length; i++) {
    var quantity = parseInt(offersState.composer.offeredSelected[i].quantity, 10);
    total += Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  }
  return total;
}

function getComposerWantedSelectionIndex(itemId) {
  for (var i = 0; i < offersState.composer.wantedSelected.length; i++) {
    if (String(offersState.composer.wantedSelected[i].id) === String(itemId)) {
      return i;
    }
  }
  return -1;
}

function removeComposerOfferedSelection(selectionKey) {
  offersState.composer.offeredSelected = offersState.composer.offeredSelected.filter(function (entry) {
    return String(entry.selectionKey) !== String(selectionKey);
  });
}

function normalizeComposerWantedSelection(entry) {
  if (entry != null && entry.isTerm === true) {
    return createTradeTermSelection(entry.id);
  }
  if (entry == null || !Number.isFinite(parseInt(entry.id, 10))) {
    return null;
  }
  var normalizedId = parseInt(entry.id, 10);
  return {
    id: normalizedId,
    assetId: normalizedId,
    name: stripTags(String(entry.name || "Item " + normalizedId)),
    rap: Number.isFinite(parseInt(entry.rap, 10)) ? parseInt(entry.rap, 10) : 0,
    value: Number.isFinite(parseInt(entry.value, 10)) ? parseInt(entry.value, 10) : -1,
    projected: entry.projected === true,
    demand: Number.isFinite(parseInt(entry.demand, 10)) ? parseInt(entry.demand, 10) : null,
    isTerm: false,
  };
}

function removeOneComposerOfferedSelection(selectionKey) {
  var selectionIndex = getComposerOfferedSelectionIndex(selectionKey);
  if (selectionIndex === -1) {
    return;
  }
  var currentCount = parseInt(offersState.composer.offeredSelected[selectionIndex].quantity, 10);
  if (!Number.isFinite(currentCount) || currentCount <= 1) {
    removeComposerOfferedSelection(selectionKey);
  } else {
    offersState.composer.offeredSelected[selectionIndex].quantity = currentCount - 1;
  }
}

function getComposerOfferedSlotEntries() {
  var slots = [];
  for (var i = 0; i < offersState.composer.offeredSelected.length; i++) {
    var offeredEntry = offersState.composer.offeredSelected[i];
    var quantity = parseInt(offeredEntry.quantity, 10);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      quantity = 1;
    }
    for (var quantityIndex = 0; quantityIndex < quantity && slots.length < 4; quantityIndex++) {
      slots.push({
        selectionKey: offeredEntry.selectionKey,
        assetId: offeredEntry.assetId,
        name: offeredEntry.name,
        rap: Number.isFinite(parseInt(offeredEntry.rap, 10)) ? parseInt(offeredEntry.rap, 10) : 0,
        value: Number.isFinite(parseInt(offeredEntry.value, 10)) ? parseInt(offeredEntry.value, 10) : -1,
        isTerm: offeredEntry.isTerm === true,
      });
    }
    if (slots.length >= 4) {
      break;
    }
  }
  return slots;
}

function createComposerSlotNode(entry, side) {
  var slot = document.createElement("button");
  slot.type = "button";
  slot.className = "ropro-trade-offers-slot";
  if (entry == null) {
    slot.classList.add("ropro-trade-offers-slot-empty");
    slot.disabled = true;
    return slot;
  }
  slot.classList.add("ropro-trade-offers-slot-filled");
  slot.title = "Click to remove";
  var resolvedAssetId = Number.isFinite(parseInt(entry.assetId, 10))
    ? parseInt(entry.assetId, 10)
    : Number.isFinite(parseInt(entry.id, 10))
      ? parseInt(entry.id, 10)
      : -1;
  if (entry.isTerm === true) {
    slot.classList.add("ropro-trade-offers-slot-term");
    var termName = document.createElement("div");
    termName.className = "ropro-trade-offers-slot-name";
    termName.textContent = entry.name || ("Term");
    slot.appendChild(termName);
  } else {
    var contentNode = document.createElement("div");
    contentNode.className = "ropro-trade-offers-slot-content";
    contentNode.appendChild(createThumbnailFrame("ropro-trade-offers-slot-thumb", entry.name, resolvedAssetId, isBundleItemId(resolvedAssetId)));
    var detailsNode = document.createElement("div");
    detailsNode.className = "ropro-trade-offers-slot-details";
    var nameNode = document.createElement("div");
    nameNode.className = "ropro-trade-offers-slot-name";
    nameNode.textContent = entry.name || (("Item " + resolvedAssetId));
    detailsNode.appendChild(nameNode);
    var metaNode = document.createElement("div");
    metaNode.className = "ropro-trade-offers-slot-meta";
    var resolvedValue = Number.isFinite(parseInt(entry.value, 10)) ? parseInt(entry.value, 10) : -1;
    if (resolvedValue < 0 && resolvedAssetId > 0) {
      var cachedValue = parseInt(offersState.composer.offeredValueByAssetId[String(resolvedAssetId)], 10);
      if (Number.isFinite(cachedValue) && cachedValue > 0) {
        resolvedValue = cachedValue;
      }
    }
    metaNode.textContent = formatValueRapLine(resolvedValue, entry.rap, true);
    detailsNode.appendChild(metaNode);
    contentNode.appendChild(detailsNode);
    slot.appendChild(contentNode);
  }
  var removeIndicator = document.createElement("span");
  removeIndicator.className = "ropro-outfit-delete-button ropro-wearing-delete-button ropro-trade-offers-slot-remove-indicator";
  removeIndicator.textContent = "\u00D7";
  removeIndicator.setAttribute("aria-hidden", "true");
  slot.appendChild(removeIndicator);
  slot.addEventListener("click", function () {
    if (side === "offered") {
      removeOneComposerOfferedSelection(entry.selectionKey);
      renderComposerSelections();
      renderComposerOfferedRows();
      return;
    }
    offersState.composer.wantedSelected = offersState.composer.wantedSelected.filter(function (wantedEntry) {
      return String(wantedEntry.id) !== String(entry.id);
    });
    renderComposerSelections();
    renderComposerWantedRows();
  });
  return slot;
}

function renderComposerTermRows(side) {
  if (offersState.composer.overlay == null) {
    return;
  }
  var selector = side === "offered"
    ? ".ropro-trade-offers-term-list-offered"
    : ".ropro-trade-offers-term-list-wanted";
  var listNode = offersState.composer.overlay.querySelector(selector);
  if (listNode == null) {
    return;
  }
  listNode.textContent = "";
  for (var i = 0; i < TRADE_TERM_TOKENS.length; i++) {
    var termToken = TRADE_TERM_TOKENS[i];
    if (termToken.key === "robux") {
      continue;
    }
    var isSelected = false;
    if (side === "offered") {
      isSelected = getComposerOfferedSelectionIndex("term:" + termToken.id) !== -1;
    } else {
      isSelected = getComposerWantedSelectionIndex(termToken.id) !== -1;
    }

    var termPill = createButton(termToken.name, "ropro-trade-offers-chip ropro-trade-offers-term-pill");
    termPill.classList.toggle("ropro-trade-offers-term-pill-active", isSelected);
    termPill.setAttribute("aria-pressed", isSelected ? "true" : "false");
    termPill.addEventListener("click", function (token, selected, sideName) {
      return function () {
        if (sideName === "offered") {
          if (selected) {
            removeComposerOfferedSelection("term:" + token.id);
          } else {
            if (getComposerOfferedSelectedCount() >= 4) {
              updateComposerStatus(
                "You can only offer up to 4 items."
              );
              return;
            }
            offersState.composer.offeredSelected.push({
              selectionKey: "term:" + token.id,
              assetId: token.id,
              id: token.id,
              name: token.name,
              quantity: 1,
              maxQuantity: 1,
              rap: 0,
              value: 0,
              isTerm: true,
            });
          }
          renderComposerSelections();
          renderComposerOfferedRows();
          return;
        }
        if (selected) {
          offersState.composer.wantedSelected = offersState.composer.wantedSelected.filter(function (entry) {
            return String(entry.id) !== String(token.id);
          });
        } else {
          if (offersState.composer.wantedSelected.length >= 4) {
            updateComposerStatus(
              "You can only request up to 4 items."
            );
            return;
          }
          var termSelection = createTradeTermSelection(token.id);
          if (termSelection != null) {
            offersState.composer.wantedSelected.push(termSelection);
          }
        }
        renderComposerSelections();
        renderComposerWantedRows();
      };
    }(termToken, isSelected, side));
    listNode.appendChild(termPill);
  }
}

function renderComposerSelections() {
  if (offersState.composer.overlay == null) {
    return;
  }
  var offeredSlotsContainer = offersState.composer.overlay.querySelector(".ropro-trade-offers-slot-grid-offered");
  if (offeredSlotsContainer != null) {
    offeredSlotsContainer.textContent = "";
    var offeredSlotEntries = getComposerOfferedSlotEntries();
    for (var offeredSlotIndex = 0; offeredSlotIndex < 4; offeredSlotIndex++) {
      offeredSlotsContainer.appendChild(createComposerSlotNode(offeredSlotEntries[offeredSlotIndex], "offered"));
    }
  }
  var wantedSlotsContainer = offersState.composer.overlay.querySelector(".ropro-trade-offers-slot-grid-wanted");
  if (wantedSlotsContainer != null) {
    wantedSlotsContainer.textContent = "";
    for (var wantedSlotIndex = 0; wantedSlotIndex < 4; wantedSlotIndex++) {
      wantedSlotsContainer.appendChild(
        createComposerSlotNode(offersState.composer.wantedSelected[wantedSlotIndex], "wanted")
      );
    }
  }
  renderComposerTermRows("offered");
  renderComposerTermRows("wanted");
}

function renderComposerOfferedRows() {
  if (offersState.composer.overlay == null) {
    return;
  }
  var listNode = offersState.composer.overlay.querySelector(".ropro-trade-offers-offered-list");
  if (listNode == null) {
    return;
  }
  listNode.textContent = "";
  var filter = normalizeTradeSearchText(offersState.composer.offeredFilter);
  var visibleRows = offersState.composer.offeredRows.filter(function (row) {
    if (filter.length === 0) {
      return true;
    }
    var rowName = normalizeTradeSearchText(row.name);
    if (rowName.indexOf(filter) !== -1) {
      return true;
    }
    var rowAcronym = offersState.composer.offeredAcronymByAssetId[String(row.assetId)];
    return typeof rowAcronym === "string" && rowAcronym.indexOf(filter) !== -1;
  });
  visibleRows = visibleRows.slice(0, 180);
  if (visibleRows.length === 0) {
    var empty = document.createElement("div");
    empty.className = "ropro-trade-offer-empty";
    empty.textContent = "No tradable items found for this search.";
    listNode.appendChild(empty);
    return;
  }

  for (var i = 0; i < visibleRows.length; i++) {
    var row = visibleRows[i];
    var selectionIndex = getComposerOfferedSelectionIndex(row.selectionKey);
    var selectedQuantity =
      selectionIndex === -1 ? 0 : parseInt(offersState.composer.offeredSelected[selectionIndex].quantity, 10);
    if (!Number.isFinite(selectedQuantity) || selectedQuantity < 0) {
      selectedQuantity = 0;
    }
    var pickerRow = document.createElement("div");
    pickerRow.className = "ropro-trade-offers-picker-row ropro-trade-offers-picker-row-clickable";
    pickerRow.appendChild(createThumbnailFrame("ropro-trade-offers-picker-thumb", row.name, row.assetId, isBundleItemId(row.assetId)));

    var meta = document.createElement("div");
    meta.className = "ropro-trade-offers-picker-meta";
    meta.appendChild(createTradeOfferPickerNameNode(row.name, row.assetId, true));
    var sub = document.createElement("div");
    sub.className = "ropro-trade-offers-picker-sub";
    var subSegments = [formatValueRapLine(row.value, row.rap, true)];
    if (Number.isFinite(row.serialNumber)) {
      subSegments.push('Serial #' + row.serialNumber);
    }
    if (row.holdCount > 0) {
      subSegments.push(
        "On Hold: " + row.holdCount
      );
    }
    if (selectedQuantity > 0) {
      var availableCountForDisplay = row.availableCount > 0 ? row.availableCount : selectedQuantity;
      subSegments.push(
        "Selected " + selectedQuantity + "/" + availableCountForDisplay
      );
    } else if (row.availableCount > 1) {
      subSegments.push(
        "Count: " + row.availableCount
      );
    } else if (row.availableCount <= 0) {
      subSegments.push(
        "Unavailable"
      );
    }
    sub.textContent = subSegments.join(" | ");
    meta.appendChild(sub);
    pickerRow.appendChild(meta);
    var canAdd = row.availableCount > selectedQuantity && getComposerOfferedSelectedCount() < 4;
    pickerRow.classList.toggle("ropro-trade-offers-picker-row-selected", selectedQuantity > 0);
    pickerRow.classList.toggle("ropro-trade-offers-picker-row-disabled", !canAdd);
    var actionLabel = document.createElement("div");
    actionLabel.className = "ropro-trade-offers-picker-action";
    if (row.availableCount <= 0) {
      actionLabel.textContent = "Unavailable";
    } else if (selectedQuantity > 0) {
      actionLabel.textContent = "Click to add";
    } else {
      actionLabel.textContent = "Click to add";
    }
    pickerRow.appendChild(actionLabel);
    pickerRow.addEventListener("click", function (inventoryRow) {
      return function () {
        var totalCount = getComposerOfferedSelectedCount();
        var currentIndex = getComposerOfferedSelectionIndex(inventoryRow.selectionKey);
        var currentCount = currentIndex === -1
          ? 0
          : parseInt(offersState.composer.offeredSelected[currentIndex].quantity, 10);
        if (!Number.isFinite(currentCount) || currentCount < 0) {
          currentCount = 0;
        }
        if (totalCount >= 4) {
          updateComposerStatus(
            "You can only offer up to 4 items."
          );
          return;
        }
        if (inventoryRow.availableCount <= 0 || currentCount >= inventoryRow.availableCount) {
          return;
        }
        if (currentIndex === -1) {
          offersState.composer.offeredSelected.push({
            selectionKey: inventoryRow.selectionKey,
            assetId: inventoryRow.assetId,
            id: inventoryRow.assetId,
            name: inventoryRow.name,
            quantity: 1,
            maxQuantity: inventoryRow.availableCount,
            rap: Number.isFinite(parseInt(inventoryRow.rap, 10)) ? parseInt(inventoryRow.rap, 10) : 0,
            value: Number.isFinite(parseInt(inventoryRow.value, 10)) ? parseInt(inventoryRow.value, 10) : -1,
            isTerm: false,
          });
        } else {
          offersState.composer.offeredSelected[currentIndex].quantity = currentCount + 1;
        }
        renderComposerSelections();
        renderComposerOfferedRows();
      };
    }(row));
    listNode.appendChild(pickerRow);
  }
}

function normalizeWantedRows(payload) {
  var parsed = parsePayload(payload);
  var rows = [];
  if (Array.isArray(parsed)) {
    rows = parsed;
  } else if (parsed != null && typeof parsed === "object") {
    if (Array.isArray(parsed.items)) {
      rows = parsed.items;
    } else if (Array.isArray(parsed.data)) {
      rows = parsed.data;
    }
  }
  var normalizedRows = [];
  var seenIds = {};
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row == null || typeof row !== "object") {
      continue;
    }
    var id = parseInt(row.id || row.assetId, 10);
    if (!Number.isFinite(id) || id <= 0 || seenIds[String(id)]) {
      continue;
    }
    seenIds[String(id)] = true;
    if (row.is_bundle === 1) {
      var metadataKey = String(id);
      var existingMetadata = offersState.itemMetadata[metadataKey];
      if (existingMetadata != null && typeof existingMetadata === "object") {
        existingMetadata.isBundle = true;
      } else {
        offersState.itemMetadata[metadataKey] = { isBundle: true };
      }
    }
    normalizedRows.push({
      id: id,
      name: typeof row.name === "string" ? stripTags(row.name) : "Item " + id,
      rap: Number.isFinite(parseInt(row.rap, 10)) ? parseInt(row.rap, 10) : 0,
      value: Number.isFinite(parseInt(row.value, 10)) ? parseInt(row.value, 10) : -1,
      projected: row.projected === true,
      demand: Number.isFinite(parseInt(row.demand, 10)) ? parseInt(row.demand, 10) : null,
      acronym: extractWantedRowAcronym(row),
    });
  }
  return normalizedRows;
}

function renderComposerWantedRows() {
  if (offersState.composer.overlay == null) {
    return;
  }
  var listNode = offersState.composer.overlay.querySelector(".ropro-trade-offers-wanted-list");
  if (listNode == null) {
    return;
  }
  roproApiAdapter.removeVerificationPrompt(listNode);
  listNode.textContent = "";
  if (offersState.composer.wantedRows.length === 0) {
    var empty = document.createElement("div");
    empty.className = "ropro-trade-offer-empty";
    empty.textContent = "Search for limited items to add.";
    listNode.appendChild(empty);
    return;
  }
  for (var i = 0; i < offersState.composer.wantedRows.length; i++) {
    var row = offersState.composer.wantedRows[i];
    var selected = getComposerWantedSelectionIndex(row.id) !== -1;
    var pickerRow = document.createElement("div");
    pickerRow.className = "ropro-trade-offers-picker-row ropro-trade-offers-picker-row-clickable";
    pickerRow.classList.toggle("ropro-trade-offers-picker-row-selected", selected);
    var canAdd = selected || offersState.composer.wantedSelected.length < 4;
    pickerRow.classList.toggle("ropro-trade-offers-picker-row-disabled", !canAdd);
    pickerRow.appendChild(createThumbnailFrame("ropro-trade-offers-picker-thumb", row.name, row.id, isBundleItemId(row.id)));

    var meta = document.createElement("div");
    meta.className = "ropro-trade-offers-picker-meta";
    meta.appendChild(createTradeOfferPickerNameNode(row.name, row.id, true));
    var sub = document.createElement("div");
    sub.className = "ropro-trade-offers-picker-sub";
    var wantedSegments = [formatValueRapLine(row.value, row.rap, true)];
    sub.textContent = wantedSegments.join(" | ");
    meta.appendChild(sub);
    pickerRow.appendChild(meta);
    var actionLabel = document.createElement("div");
    actionLabel.className = "ropro-trade-offers-picker-action";
    actionLabel.textContent = selected
      ? ("Selected")
      : ("Click to add");
    pickerRow.appendChild(actionLabel);
    pickerRow.addEventListener("click", function (wantedRow, isSelected) {
      return function () {
        if (isSelected) {
          offersState.composer.wantedSelected = offersState.composer.wantedSelected.filter(
            function (entry) {
              return String(entry.id) !== String(wantedRow.id);
            }
          );
        } else {
          if (offersState.composer.wantedSelected.length >= 4) {
            updateComposerStatus(
              "You can only request up to 4 items."
            );
            return;
          }
          var wantedSelection = normalizeComposerWantedSelection(wantedRow);
          if (wantedSelection != null) {
            offersState.composer.wantedSelected.push(wantedSelection);
          }
        }
        renderComposerSelections();
        renderComposerWantedRows();
      };
    }(row, selected));
    listNode.appendChild(pickerRow);
  }
}

var wantedSearchTimer = null;

function queueWantedSearch(query) {
  if (wantedSearchTimer != null) {
    clearTimeout(wantedSearchTimer);
  }
  wantedSearchTimer = setTimeout(async function () {
    var trimmed = normalizeTradeSearchText(query);
    if (trimmed.length < 2) {
      offersState.composer.wantedRows = [];
      renderComposerWantedRows();
      return;
    }
    var requestId = offersState.composer.wantedRequestId + 1;
    offersState.composer.wantedRequestId = requestId;
    var response = await fetchTradeItemSearch(trimmed);
    if (offersState.composer.wantedRequestId !== requestId) {
      return;
    }
    if (roproApiAdapter.isVerificationRequired(response)) {
      offersState.composer.wantedRows = [];
      renderComposerWantedRows();
      showTradeOffersVerificationPrompt(
        offersState.composer.overlay != null
          ? offersState.composer.overlay.querySelector(".ropro-trade-offers-wanted-list")
          : null,
        "Verify your RoPro user, then reload this page to search items.",
        "trade_board_composer"
      );
      return;
    }
    var rows = normalizeWantedRows(response);
    await hydrateRowAcronyms(rows, offersState.composer.wantedAcronymByAssetId);
    if (offersState.composer.wantedRequestId !== requestId) {
      return;
    }
    offersState.composer.wantedRows = rows.filter(function (row) {
      return doesTradeSearchRowMatch(row, trimmed);
    });
    renderComposerWantedRows();
  }, 240);
}

function normalizeComposerOfferedRows(rows) {
  var grouped = {};
  var orderedKeys = [];
  var normalizedRows = [];
  if (!Array.isArray(rows)) {
    return normalizedRows;
  }
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (row == null || typeof row !== "object") {
      continue;
    }
    var assetId = parseInt(row.assetId, 10);
    if (!Number.isFinite(assetId) || assetId <= 0) {
      continue;
    }
    var name = typeof row.name === "string" ? stripTags(row.name) : "Item " + assetId;
    var rap = Number.isFinite(parseInt(row.recentAveragePrice, 10))
      ? parseInt(row.recentAveragePrice, 10)
      : Number.isFinite(parseInt(row.rap, 10))
        ? parseInt(row.rap, 10)
        : 0;
    var value = Number.isFinite(parseInt(row.value, 10)) ? parseInt(row.value, 10) : -1;
    var serialNumber = parseInt(row.serialNumber, 10);
    if (!Number.isFinite(serialNumber) || serialNumber <= 0) {
      serialNumber = null;
    }
    var hold = row.isOnHold === true;
    var selectionKey = serialNumber == null
      ? "asset:" + assetId + ":bulk"
      : "asset:" + assetId + ":serial:" + serialNumber;
    if (!grouped.hasOwnProperty(selectionKey)) {
      grouped[selectionKey] = {
        selectionKey: selectionKey,
        assetId: assetId,
        name: name,
        rap: rap,
        value: value,
        serialNumber: serialNumber,
        availableCount: 0,
        holdCount: 0,
      };
      orderedKeys.push(selectionKey);
    }
    if (hold) {
      grouped[selectionKey].holdCount += 1;
    } else {
      grouped[selectionKey].availableCount += 1;
    }
  }
  for (var keyIndex = 0; keyIndex < orderedKeys.length; keyIndex++) {
    var groupedRow = grouped[orderedKeys[keyIndex]];
    if (groupedRow == null) {
      continue;
    }
    normalizedRows.push(groupedRow);
  }
  return normalizedRows;
}

async function submitComposerOffer() {
  if (getComposerOfferedSelectedCount() === 0) {
    updateComposerStatus(
      "Select at least one offered item."
    );
    return;
  }
  if (offersState.composer.wantedSelected.length === 0) {
    updateComposerStatus(
      "Select at least one wanted item."
    );
    return;
  }
  var submitButton = offersState.composer.overlay
    ? offersState.composer.overlay.querySelector(".ropro-trade-offers-submit")
    : null;
  if (submitButton != null) {
    submitButton.disabled = true;
  }
  updateComposerStatus(
    "Posting offer..."
  );
  var offered = [];
  for (var offeredIndex = 0; offeredIndex < offersState.composer.offeredSelected.length; offeredIndex++) {
    var offeredEntry = offersState.composer.offeredSelected[offeredIndex];
    var quantity = parseInt(offeredEntry.quantity, 10);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      quantity = 1;
    }
    for (var quantityIndex = 0; quantityIndex < quantity && offered.length < 4; quantityIndex++) {
      offered.push(offeredEntry);
    }
    if (offered.length >= 4) {
      break;
    }
  }
  var wanted = offersState.composer.wantedSelected.slice(0, 4);
  function getPostedItemId(entry, side) {
    if (entry == null || typeof entry !== "object") {
      return -1;
    }
    if (entry.isTerm === true) {
      return Number.isFinite(parseInt(entry.id, 10)) ? parseInt(entry.id, 10) : -1;
    }
    if (side === "offered") {
      return Number.isFinite(parseInt(entry.assetId, 10)) ? parseInt(entry.assetId, 10) : -1;
    }
    return Number.isFinite(parseInt(entry.id, 10)) ? parseInt(entry.id, 10) : -1;
  }
  var payload = {
    userId: offersState.myUserId,
    want_item: getPostedItemId(wanted[0], "wanted"),
    want_item2: getPostedItemId(wanted[1], "wanted"),
    want_item3: getPostedItemId(wanted[2], "wanted"),
    want_item4: getPostedItemId(wanted[3], "wanted"),
    want_value: 0,
    item1: getPostedItemId(offered[0], "offered"),
    item2: getPostedItemId(offered[1], "offered"),
    item3: getPostedItemId(offered[2], "offered"),
    item4: getPostedItemId(offered[3], "offered"),
    note: "",
  };
  var parsed = null;
  try {
    var response = await postWishlist(payload);
    parsed = parsePayload(response);
  } catch (_) {
    catchAndLog("ERR-PG-5127", "post_wishlist_parse")(_);
    parsed = null;
  }
  if (submitButton != null) {
    submitButton.disabled = false;
  }
  if (roproApiAdapter.isVerificationRequired(parsed)) {
    showTradeOffersVerificationPrompt(
      offersState.composer.overlay != null
        ? offersState.composer.overlay.querySelector(".ropro-trade-offers-composer-status")
        : null,
      "Verify your RoPro user, then reload this page to post offers.",
      "trade_board_composer"
    );
    return;
  }
  if (parsed == null || parsed === "ERROR") {
    updateComposerStatus(
      "Unable to post offer right now. Please try again."
    );
    return;
  }
  if (typeof parsed !== "object") {
    updateComposerStatus(
      "Unable to confirm the post response. Please try again."
    );
    return;
  }
  if (typeof parsed.error === "string" && parsed.error.length > 0) {
    syncTradeOfferPostCooldownFromPayload(parsed);
    updateComposerStatus(parsed.error);
    return;
  }
  var postedWishId = parseInt(parsed.wishid, 10);
  if (parsed.success !== true && !Number.isFinite(postedWishId)) {
    syncTradeOfferPostCooldownFromPayload(parsed);
    updateComposerStatus(
      "Unable to confirm that your offer posted. Please refresh and try again."
    );
    return;
  }
  syncTradeOfferPostCooldownFromPayload(parsed);
  if (getTradeOfferPostCooldownRemainingSeconds() <= 0) {
    setTradeOfferPostCooldown(
      offersState.postCooldown.cooldownSeconds,
      offersState.postCooldown.cooldownSeconds
    );
  }
  updateComposerStatus(
    "Offer posted."
  );
  closeComposerModal();
  await loadTradeOffers(true);
}

async function openComposerModal() {
  if (offersState.composer.visible) {
    return;
  }
  var remainingSeconds = getTradeOfferPostCooldownRemainingSeconds();
  if (remainingSeconds > 0) {
    setStatusText(
      "You can post again in " + formatCooldownCountdown(remainingSeconds) + "."
    );
    renderTradeOfferPostControls();
    return;
  }
  updateComposerStatus("");
  offersState.composer.visible = true;

  var overlay = document.createElement("div");
  overlay.className = "ropro-trade-offers-composer-overlay";

  var modal = document.createElement("div");
  modal.className = "ropro-trade-offers-composer";

  var header = document.createElement("div");
  header.className = "ropro-trade-offers-composer-header";
  var headerTitle = document.createElement("div");
  headerTitle.textContent = "Post to Trade Board";
  var closeButton = createButton(
    "Close",
    "btn-control-sm"
  );
  closeButton.addEventListener("click", closeComposerModal);
  header.appendChild(headerTitle);
  header.appendChild(closeButton);

  var body = document.createElement("div");
  body.className = "ropro-trade-offers-composer-body";

  var slotsLayout = document.createElement("div");
  slotsLayout.className = "ropro-trade-offers-composer-slots";

  var offeredSlotsSide = document.createElement("div");
  offeredSlotsSide.className = "ropro-trade-offers-slot-side";
  var offeredSlotsTitle = document.createElement("div");
  offeredSlotsTitle.className = "ropro-trade-offer-section-title";
  offeredSlotsTitle.textContent = "Your Offer";
  var offeredSlotsGrid = document.createElement("div");
  offeredSlotsGrid.className = "ropro-trade-offers-slot-grid ropro-trade-offers-slot-grid-offered";
  offeredSlotsSide.appendChild(offeredSlotsTitle);
  offeredSlotsSide.appendChild(offeredSlotsGrid);

  var wantedSlotsSide = document.createElement("div");
  wantedSlotsSide.className = "ropro-trade-offers-slot-side";
  var wantedSlotsTitle = document.createElement("div");
  wantedSlotsTitle.className = "ropro-trade-offer-section-title";
  wantedSlotsTitle.textContent = "You Want";
  var wantedSlotsGrid = document.createElement("div");
  wantedSlotsGrid.className = "ropro-trade-offers-slot-grid ropro-trade-offers-slot-grid-wanted";
  wantedSlotsSide.appendChild(wantedSlotsTitle);
  wantedSlotsSide.appendChild(wantedSlotsGrid);

  slotsLayout.appendChild(offeredSlotsSide);
  slotsLayout.appendChild(wantedSlotsSide);
  body.appendChild(slotsLayout);

  var columns = document.createElement("div");
  columns.className = "ropro-trade-offers-composer-columns";

  var offeredColumn = document.createElement("div");
  offeredColumn.className = "ropro-trade-offers-column";
  var offeredTitle = document.createElement("div");
  offeredTitle.className = "ropro-trade-offer-section-title";
  offeredTitle.textContent = "Your Tradable Items";
  var offeredSearchField = createClearableSearchInput(
    "Search",
    "form-control input-field ropro-trade-offers-composer-offered-search",
    "ropro-trade-offers-search-input-wrap"
  );
  var offeredSearch = offeredSearchField.input;
  var offeredTermsTitle = document.createElement("div");
  offeredTermsTitle.className = "ropro-trade-offers-term-pill-title";
  offeredTermsTitle.textContent = "Common Terms";
  var offeredTermsList = document.createElement("div");
  offeredTermsList.className = "ropro-trade-offers-term-list ropro-trade-offers-term-list-offered";
  var offeredList = document.createElement("div");
  offeredList.className = "ropro-trade-offers-item-picker ropro-trade-offers-offered-list";
  offeredColumn.appendChild(offeredTitle);
  offeredColumn.appendChild(offeredSearchField.wrapper);
  offeredColumn.appendChild(offeredTermsTitle);
  offeredColumn.appendChild(offeredTermsList);
  offeredColumn.appendChild(offeredList);

  var wantedColumn = document.createElement("div");
  wantedColumn.className = "ropro-trade-offers-column";
  var wantedTitle = document.createElement("div");
  wantedTitle.className = "ropro-trade-offer-section-title";
  wantedTitle.textContent = "Items You Want";
  var wantedSearchField = createClearableSearchInput(
    "Search",
    "form-control input-field ropro-trade-offers-composer-wanted-search",
    "ropro-trade-offers-search-input-wrap"
  );
  var wantedSearch = wantedSearchField.input;
  var wantedTermsTitle = document.createElement("div");
  wantedTermsTitle.className = "ropro-trade-offers-term-pill-title";
  wantedTermsTitle.textContent = "Common Terms";
  var wantedTermsList = document.createElement("div");
  wantedTermsList.className = "ropro-trade-offers-term-list ropro-trade-offers-term-list-wanted";
  var wantedList = document.createElement("div");
  wantedList.className = "ropro-trade-offers-item-picker ropro-trade-offers-wanted-list";
  wantedColumn.appendChild(wantedTitle);
  wantedColumn.appendChild(wantedSearchField.wrapper);
  wantedColumn.appendChild(wantedTermsTitle);
  wantedColumn.appendChild(wantedTermsList);
  wantedColumn.appendChild(wantedList);

  columns.appendChild(offeredColumn);
  columns.appendChild(wantedColumn);
  body.appendChild(columns);

  var footer = document.createElement("div");
  footer.className = "ropro-trade-offers-composer-footer";
  var status = document.createElement("div");
  status.className = "ropro-trade-offers-composer-status";
  var submit = createButton(
    "Post Offer",
    "btn-growth-md ropro-trade-offers-submit"
  );
  submit.addEventListener("click", submitComposerOffer);
  footer.appendChild(status);
  footer.appendChild(submit);
  body.appendChild(footer);

  modal.appendChild(header);
  modal.appendChild(body);
  overlay.appendChild(modal);
  overlay.addEventListener("click", function (event) {
    if (event.target === overlay) {
      closeComposerModal();
    }
  });

  offersState.composer.overlay = overlay;
  document.body.appendChild(overlay);

  updateComposerStatus("");

  bindClearSearchInput(
    offeredSearch,
    offeredSearchField.clearButton,
    function (event) {
      offersState.composer.offeredFilter = String(event.target.value || "");
      renderComposerOfferedRows();
    },
    function () {
      offersState.composer.offeredFilter = "";
      renderComposerOfferedRows();
    }
  );
  bindClearSearchInput(
    wantedSearch,
    wantedSearchField.clearButton,
    function (event) {
      offersState.composer.wantedFilter = String(event.target.value || "");
      queueWantedSearch(offersState.composer.wantedFilter);
    },
    function () {
      offersState.composer.wantedFilter = "";
      offersState.composer.wantedRows = [];
      renderComposerWantedRows();
    }
  );

  if (!Array.isArray(offersState.composer.offeredRows) || offersState.composer.offeredRows.length === 0) {
    updateComposerStatus(
      "Loading your tradable inventory..."
    );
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
  }

  var offeredAssetIds = [];
  for (var offeredAssetIndex = 0; offeredAssetIndex < offersState.composer.offeredRows.length; offeredAssetIndex++) {
    var offeredAssetId = parseInt(offersState.composer.offeredRows[offeredAssetIndex].assetId, 10);
    if (!Number.isFinite(offeredAssetId) || offeredAssetId <= 0) {
      continue;
    }
    offeredAssetIds.push(offeredAssetId);
  }
  var composerOverlayRef = overlay;
  hydrateAcronymCacheForAssetIds(
    offeredAssetIds,
    offersState.composer.offeredAcronymByAssetId,
    offersState.composer.offeredValueByAssetId
  )
    .then(function () {
      if (offersState.composer.overlay === composerOverlayRef) {
        for (var offeredRowIndex = 0; offeredRowIndex < offersState.composer.offeredRows.length; offeredRowIndex++) {
          var offeredRow = offersState.composer.offeredRows[offeredRowIndex];
          if (offeredRow == null || !Number.isFinite(parseInt(offeredRow.assetId, 10))) {
            continue;
          }
          if (Number.isFinite(parseInt(offeredRow.value, 10)) && parseInt(offeredRow.value, 10) >= 0) {
            continue;
          }
          var hydratedValue = parseInt(
            offersState.composer.offeredValueByAssetId[String(parseInt(offeredRow.assetId, 10))],
            10
          );
          if (!Number.isFinite(hydratedValue) || hydratedValue <= 0) {
            continue;
          }
          offeredRow.value = hydratedValue;
        }
        for (var offeredSelectedIndex = 0; offeredSelectedIndex < offersState.composer.offeredSelected.length; offeredSelectedIndex++) {
          var selectedEntry = offersState.composer.offeredSelected[offeredSelectedIndex];
          if (selectedEntry == null || !Number.isFinite(parseInt(selectedEntry.assetId, 10))) {
            continue;
          }
          if (Number.isFinite(parseInt(selectedEntry.value, 10)) && parseInt(selectedEntry.value, 10) >= 0) {
            continue;
          }
          var selectedHydratedValue = parseInt(
            offersState.composer.offeredValueByAssetId[String(parseInt(selectedEntry.assetId, 10))],
            10
          );
          if (!Number.isFinite(selectedHydratedValue) || selectedHydratedValue <= 0) {
            continue;
          }
          selectedEntry.value = selectedHydratedValue;
        }
        renderComposerSelections();
        renderComposerOfferedRows();
      }
    })
    .catch(catchAndLog('ERR-PG-5092', 'hydrateComposerOfferedValues'));

  updateComposerStatus("");
  renderComposerSelections();
  renderComposerOfferedRows();
  renderComposerWantedRows();
}
