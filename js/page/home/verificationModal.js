
function createUpgradeModal() {
    if (window.RoProUpgradeModal == null || typeof window.RoProUpgradeModal.open !== "function") {
        return null
    }
    return window.RoProUpgradeModal.open({
        tier: "plus",
        contextLabel: "RoPro Most Played",
        featureLabel: "Sorting your playtime by Month, Year, and All Time",
        benefits: [
            "Server location picker with world map and nearest-city fallback",
            "Animated Profile Themes",
            "Trade Value and Demand Calculator",
            "Save Sandbox Outfits and Use Bundles"
        ],
        ctaLabel: "Upgrade",
        ctaHref: "https://ropro.io#plus",
        footerText: "Find a full list in RoPro settings."
    })
}

function upgradeModal() {
    var modal = createUpgradeModal()
    if (modal != null) {
        modal.style.display = "block"
    }
}
