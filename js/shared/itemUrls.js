
(function (scope) {
	function normalizeItemId(id) {
		if (id === null || id === undefined) {
			return null;
		}
		var raw = String(id).trim();
		if (!/^\d+$/.test(raw)) {
			return null;
		}
		if (/^0+$/.test(raw)) {
			return null;
		}
		return raw;
	}

	function buildRobloxItemUrl(id, isBundle) {
		var safeId = normalizeItemId(id);
		if (safeId === null) {
			return null;
		}
		var subdirectory = isBundle ? "bundles" : "catalog";
		return "https://www.roblox.com/" + subdirectory + "/" + safeId + "/item";
	}

	function buildRolimonsItemUrl(id, isBundle) {
		var safeId = normalizeItemId(id);
		if (safeId === null) {
			return null;
		}
		var subdirectory = isBundle ? "bundle" : "item";
		return "https://www.rolimons.com/" + subdirectory + "/" + safeId;
	}

	function buildBundleThumbnailUrl(id, size) {
		var safeId = normalizeItemId(id);
		if (safeId === null) {
			return null;
		}
		var safeSize = /^\d+x\d+$/.test(size) ? size : "150x150";
		return "https://thumbnails.roblox.com/v1/bundles/thumbnails?size=" + safeSize + "&format=Png&isCircular=false&bundleIds=" + safeId;
	}

	if (typeof scope.buildRobloxItemUrl === "undefined") {
		scope.buildRobloxItemUrl = buildRobloxItemUrl;
	}
	if (typeof scope.buildRolimonsItemUrl === "undefined") {
		scope.buildRolimonsItemUrl = buildRolimonsItemUrl;
	}
	if (typeof scope.buildBundleThumbnailUrl === "undefined") {
		scope.buildBundleThumbnailUrl = buildBundleThumbnailUrl;
	}

	scope.RoProItemUrls = scope.RoProItemUrls || {};
	if (typeof scope.RoProItemUrls.buildRobloxItemUrl === "undefined") {
		scope.RoProItemUrls.buildRobloxItemUrl = buildRobloxItemUrl;
	}
	if (typeof scope.RoProItemUrls.buildRolimonsItemUrl === "undefined") {
		scope.RoProItemUrls.buildRolimonsItemUrl = buildRolimonsItemUrl;
	}
	if (typeof scope.RoProItemUrls.buildBundleThumbnailUrl === "undefined") {
		scope.RoProItemUrls.buildBundleThumbnailUrl = buildBundleThumbnailUrl;
	}
})(typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : window));
