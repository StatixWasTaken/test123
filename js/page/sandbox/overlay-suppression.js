
function isSandboxPath() {
	return /\/sandbox\/?$/i.test(window.location.pathname)
}

function isRobloxSandbox404Overlay(node) {
	if (node == null || node.nodeType !== 1) {
		return false
	}
	if (!isSandboxPath()) {
		return false
	}
	return node.querySelector(".default-error-page") != null
}

var sandbox404PrehideStyleId = "ropro-sandbox-404-prehide-style"
var sandbox404PrehideTimer = null
var sandbox404Observer = null

function installSandbox404Prehide() {
	if (!isSandboxPath()) {
		return
	}
	if (document.getElementById(sandbox404PrehideStyleId) != null) {
		return
	}
	var prehideStyle = document.createElement("style")
	prehideStyle.id = sandbox404PrehideStyleId
	prehideStyle.textContent = ".request-error-page-content{visibility:hidden !important;opacity:0 !important;pointer-events:none !important;}"
	var styleHost = document.head || document.documentElement
	if (styleHost != null) {
		styleHost.appendChild(prehideStyle)
	}
	if (sandbox404PrehideTimer != null) {
		clearTimeout(sandbox404PrehideTimer)
	}
	sandbox404PrehideTimer = setTimeout(function() {
		removeSandbox404Prehide()
	}, 5000)
}

function removeSandbox404Prehide() {
	var prehideStyle = document.getElementById(sandbox404PrehideStyleId)
	if (prehideStyle != null) {
		prehideStyle.remove()
	}
	if (sandbox404PrehideTimer != null) {
		clearTimeout(sandbox404PrehideTimer)
		sandbox404PrehideTimer = null
	}
}

function dismissRobloxSandbox404Overlay() {
	var overlayNode = document.querySelector('.request-error-page-content')
	if (overlayNode == null) {
		return
	}
	if (!isRobloxSandbox404Overlay(overlayNode)) {
		return
	}
	overlayNode.style.display = "none"
	overlayNode.style.visibility = "hidden"
	overlayNode.style.pointerEvents = "none"
	var errorPage = overlayNode.closest('.default-error-page')
	if (errorPage != null) {
		errorPage.style.display = "none"
		errorPage.style.visibility = "hidden"
		errorPage.style.pointerEvents = "none"
	}
}

function startSandbox404Suppression() {
	if (!isSandboxPath()) {
		return
	}
	installSandbox404Prehide()
	dismissRobloxSandbox404Overlay()
	if (sandbox404Observer != null) {
		return
	}
	sandbox404Observer = new MutationObserver(function() {
		dismissRobloxSandbox404Overlay()
	})
	if (document.documentElement != null) {
		sandbox404Observer.observe(document.documentElement, {childList: true, subtree: true})
	}
}

function stopSandbox404Suppression() {
	if (sandbox404Observer != null) {
		sandbox404Observer.disconnect()
		sandbox404Observer = null
	}
	removeSandbox404Prehide()
}

function appendCatalogPriceContent(container, price, useWhiteText) {
	var priceDisplay = normalizeCatalogPriceDisplay(price)
	if (priceDisplay.label.length === 0) {
		return false
	}
	if (priceDisplay.showRobux) {
		container.appendChild(createRobuxIconNode("ropro-robux-icon-price"))
	}
	var label = document.createElement("span")
	label.setAttribute("style", useWhiteText ? "margin-left:1px;color:white;position:relative;top:-1px;" : "margin-left:1px;position:relative;top:-1px;")
	label.setAttribute("class", "text-robux-tile ropro-catalog-price-label")
	label.textContent = priceDisplay.label
	container.appendChild(label)
	return true
}

function totalOutfitCost() {
	total = 0
	offsale = 0
	for (key in wearingCostDict) {
		if (wearingCostDict[key] != null) {
			total += wearingCostDict[key]
		} else {
			offsale += 1
		}
	}
	return [total, offsale]
}

function stripTags(s) {
	return roproApiAdapter.stripTags(s);
}
