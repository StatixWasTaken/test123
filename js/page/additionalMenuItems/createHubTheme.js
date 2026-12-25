function isCreateHubPage() {
	return window.location.hostname === 'create.roblox.com'
}

function injectCreateHubThemeStyles() {
	if (document.getElementById('roproCreateHubThemeStyles') != null) {
		return
	}
	var style = document.createElement('style')
	style.id = 'roproCreateHubThemeStyles'
	style.textContent = [
		'html, body {',
		'  background-color: transparent !important;',
		'  background-image: none !important;',
		'}',
		'[class*="Grid-root-root-scroll"] > [class*="Grid-root-content"]:not(.MuiGrid-container) {',
		'  background-color: rgb(18, 18, 21);',
		'  border-radius: 10px !important;',
		'  padding: 20px !important;',
		'  box-sizing: border-box !important;',
		'  margin: 0 auto 16px auto !important;',
		'  max-width: 1150px !important;',
		'  min-width: 0 !important;',
		'  overflow-x: clip !important;',
		'}',
		'[class*="Grid-root-root-scroll"] > [class*="Grid-root-content"]:not(.MuiGrid-container) > * {',
		'  max-width: 100% !important;',
		'  min-width: 0 !important;',
		'}',
		'[class*="homeLayout"] {',
		'  grid-template-columns: minmax(0, 1fr) minmax(0, 330px) !important;',
		'  max-width: 100% !important;',
		'  min-width: 0 !important;',
		'}',
		'[class*="Grid-root-header"] {',
		'  background-color: rgb(17, 18, 22);',
		'}',
		'[class*="Grid-root-root-scroll"] > .MuiGrid-container {',
		'  max-width: 1150px !important;',
		'  margin: 0 auto !important;',
		'  padding-left: 20px !important;',
		'  padding-right: 20px !important;',
		'  box-sizing: border-box !important;',
		'}',
		'[class*="Grid-root-content"] [class*="updatesContainer"],',
		'[class*="Grid-root-content"] .stroke-standard.stroke-muted.radius-large,',
		'[class*="Grid-root-content"] .MuiCard-root,',
		'[class*="Grid-root-content"] [class*="storyList"],',
		'[class*="Grid-root-content"] [class*="appBarStyles"],',
		'[class*="Grid-root-content"] [class*="Grid-root-container"].MuiGrid-container,',
		'[class*="Grid-root-content"] [class*="Grid-root-root"].MuiGrid-container,',
		'[class*="Grid-root-content"] [class*="-background"],',
		'[class*="Grid-root-content"] [class*="LayoutOverlay"],',
		'[class*="Grid-root-content"] [class*="tabPanel"],',
		'[class*="Grid-root-content"] [class*="TabPanel"],',
		'[class*="Grid-root-content"] [class*="pageContainer"],',
		'[class*="Grid-root-root-scroll"] > [class*="Grid-root-content"]:not(.MuiGrid-container) > div,',
		'[class*="Grid-root-pageRoot"],',
		'[class*="Grid-root-content"] [class*="web-blox-"][class*="-container"],',
		'[class*="Grid-root-content"] [class*="takeaways"],',
		'[class*="Grid-root-content"] .MuiTable-root,',
		'[class*="Grid-root-content"] .MuiTableCell-root,',
		'[class*="Grid-root-content"] .MuiPaper-root:not(.MuiDialog-paper):not(.MuiAlert-root):not(.MuiMenu-paper):not(.MuiPopover-paper) {',
		'  background-color: transparent !important;',
		'  background-image: none !important;',
		'  box-shadow: none !important;',
		'}',
		'body footer {',
		'  background-color: rgb(18, 18, 21);',
		'}'
	].join('\n')
	var parent = document.head || document.documentElement
	if (parent != null) {
		parent.appendChild(style)
	}
}
