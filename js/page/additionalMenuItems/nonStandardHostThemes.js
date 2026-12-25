function isHelpCenterPage() {
	var hostname = window.location.hostname
	return hostname === 'help.roblox.com' || hostname.endsWith('.help.roblox.com')
}

function isDevForumPage() {
	return window.location.hostname === 'devforum.roblox.com'
}

function isAuthorizePage() {
	return window.location.hostname === 'authorize.roblox.com'
}

function isAboutRobloxPage() {
	return window.location.hostname === 'about.roblox.com'
}

function isFallbackThemeHost() {
	return isHelpCenterPage() || isDevForumPage() || isAuthorizePage() || isAboutRobloxPage()
}

function injectFallbackHostThemeStyles() {
	if (document.getElementById('roproFallbackHostThemeStyles') != null) {
		return
	}
	var style = document.createElement('style')
	style.id = 'roproFallbackHostThemeStyles'
	style.textContent = [
		'html {',
		'  background-color: rgb(18, 18, 21) !important;',
		'}',
		'html body {',
		'  background-color: transparent !important;',
		'}',
		'body > main > .container {',
		'  background-color: rgb(18, 18, 21);',
		'  border-radius: 10px;',
		'  padding: 20px;',
		'  margin: 0 auto 16px auto;',
		'  box-sizing: border-box;',
		'}',
		'#main-outlet-wrapper.wrap {',
		'  background-color: rgb(18, 18, 21);',
		'  border-radius: 10px;',
		'  padding: 20px;',
		'  box-sizing: border-box;',
		'}',
		'.MuiContainer-maxWidthLg[class*="-main"] {',
		'  background-color: rgb(18, 18, 21);',
		'  border-radius: 10px;',
		'  padding: 20px;',
		'  margin: 0 auto 16px auto;',
		'  box-sizing: border-box;',
		'}',
		'.below-footer-outlet.footer-rbx-entrypoint {',
		'  background-color: rgb(18, 18, 21);',
		'  padding: 20px;',
		'  border-radius: 10px;',
		'  margin: 16px auto;',
		'  box-sizing: border-box;',
		'}',
		'main#main-content {',
		'  background-color: rgb(18, 18, 21);',
		'}',
		'footer.footer {',
		'  background-color: rgb(18, 18, 21);',
		'}',
		'body footer[class*="-footer"] {',
		'  background-color: rgb(18, 18, 21);',
		'  border-radius: 10px;',
		'  padding: 20px;',
		'  margin: 16px auto;',
		'  box-sizing: border-box;',
		'}'
	].join('\n')
	var parent = document.head || document.documentElement
	if (parent != null) {
		parent.appendChild(style)
	}
}
