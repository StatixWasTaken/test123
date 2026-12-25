
var mostPlayedOffHomeContainer = null

var mostPlayedFirstRenderContainer = null

function renderMostPlayedOncePerContainer() {
	var container = document.getElementById("mostPlayedContainer")
	if (container != null && container === mostPlayedFirstRenderContainer) {
		return
	}
	mostPlayedFirstRenderContainer = container
	renderMostPlayed(30)
}

async function mainHome() {
    var mostPlayedSetting = await fetchSetting("mostPlayedGames")
    mostPlayedOffHomeContainer = mostPlayedSetting === false ? document.getElementById('HomeContainer') : null
    if (mostPlayedSetting) {
		RoProBreadcrumb.log('feature', 'injected', { feature: 'mostPlayedGames', page: location.pathname });
		if (document.getElementById("mostPlayedContainer") != null) {
			if (document.getElementById("mostPlayedLoadingIndicator") != null && await checkVerification()) {
				renderMostPlayedOncePerContainer()
			}
			return
		}
        var div = document.createElement('div')
        div.setAttribute("style", "height:205px;margin-left:auto;width:520px;display:inline-block;float:right;margin-right:0px;position:relative;min-width:500px;margin-bottom:10px;")
        // eslint-disable-next-line no-unsanitized/property -- literal HTML template; dynamic values are sanitized via parseInt/stripTags/addCommas or are extension-internal (chrome.runtime.getURL, buildRoProLoader)
        div.innerHTML = mostPlayedHTML
        if (document.getElementsByClassName('home-header').length > 0) {
            document.getElementsByClassName('home-header')[0].appendChild(div)
        } else {
            document.getElementsByClassName('home-container')[0].getElementsByClassName('container-header')[0].appendChild(div)
            div.setAttribute("style", stripTags(div.getAttribute("style"))+"margin-top:-60px;")
            document.getElementsByClassName('home-container')[0].getElementsByTagName('h1')[0].style.height = "50px"
        }
        if (await checkVerification()) {
            renderMostPlayedOncePerContainer()
        } else {
			var mostPlayedLoadingBar = document.getElementById('mostPlayedLoadingIndicator')
			var timeLabel = document.getElementById('timeLabel')
			if (mostPlayedLoadingBar != null) {
            	mostPlayedLoadingBar.style.display = "none"
			}
			if (timeLabel != null && timeLabel.parentNode != null) {
            	timeLabel.parentNode.style.pointerEvents = "none"
			}
        }
        document.getElementById('scrollLeft').addEventListener('click', (event) => {
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'mostPlayedGames',
                element: 'most_played_scroll_left',
                tag: 'BUTTON',
                page: location.pathname
            });
            if (page > 0) {
                for (i = 0; i < pages[page].length; i++) {
                    pages[page][i].style.display = "none"
                }
                page = page - 1
                for (i = 0; i < pages[page].length; i++) {
                    pages[page][i].style.display = "inline-block"
                }
                if (page == 0) {
                    document.getElementById('scrollLeft').classList.add("disabled")
                }
                if (page >= 0) {
                    document.getElementById('scrollRight').classList.remove("disabled")
                }
            }
        })
        document.getElementById('scrollRight').addEventListener('click', (event) => {
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'mostPlayedGames',
                element: 'most_played_scroll_right',
                tag: 'BUTTON',
                page: location.pathname
            });
            if (page < pages.length - 1) {
                for (i = 0; i < pages[page].length; i++) {
                    pages[page][i].style.display = "none"
                }
                page = page + 1
                for (i = 0; i < pages[page].length; i++) {
                    pages[page][i].style.display = "inline-block"
                }
                if (page == pages.length - 1) {
                    document.getElementById('scrollRight').classList.add("disabled")
                }
                if (page <= pages.length - 1) {
                    document.getElementById('scrollLeft').classList.remove("disabled")
                }
            }
        })
        morePlaytimeSorts = true
        $('.timeChoice').click(function(){
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'mostPlayedGames',
                element: 'time_choice',
                tag: this.tagName,
                text: this.getAttribute("time"),
                page: location.pathname
            });
            time = this.getAttribute("time")
            if (time == "pastWeek") {
                document.getElementById('timeLabel').textContent = "Past 7 Days"
                setMostPlayedLoadingState()
                renderMostPlayed(7)
            } else if (time == "pastMonth") {
                if (morePlaytimeSorts) {
                    document.getElementById('timeLabel').textContent = "Past 30 Days"
                    setMostPlayedLoadingState()
                    renderMostPlayed(30)
                } else {
                    upgradeModal()
                }
            } else if (time == "pastYear") {
                if (morePlaytimeSorts) {
                    document.getElementById('timeLabel').textContent = "Past 365 Days"
                    setMostPlayedLoadingState()
                    renderMostPlayed(365)
                } else {
                    upgradeModal()
                }
            } else if (time == "allTime") {
                if (morePlaytimeSorts) {
                    document.getElementById('timeLabel').textContent = "All Time"
                    setMostPlayedLoadingState()
                    renderMostPlayed(999)
                } else {
                    upgradeModal()
                }
            }
        })
    }
    if (!(await checkVerification())) {
        if (document.getElementById('roproVerifyButton') != null) {
            return
        }
        var loaderItem = document.querySelector('.ropro-most-played-loader-item')
        if (loaderItem) {
            loaderItem.style.cssText = 'width:100%;display:flex!important;align-items:center;justify-content:center;min-height:195px;height:195px;'
            loaderItem.innerHTML = `<a id="roproVerifyButton" class="btn-growth-md btn-secondary-md" style="cursor:pointer;">Verify RoPro User</a>`
        } else {
            var verifyDiv = document.createElement('div')
            verifyDiv.innerHTML = `<div style="position:absolute;right:30px;top:35px;width:350px;z-index:100;"><br><li class="rbx-upgrade-now" style="display:block;text-align:center;"><a id="roproVerifyButton" class="btn-growth-md btn-secondary-md" style="cursor:pointer;">Verify RoPro User</a></li></div>`
            if (document.getElementById('home-header') != null) {
                document.getElementById('home-header').appendChild(verifyDiv)
            } else {
                document.getElementsByClassName('container-header')[0].appendChild(verifyDiv)
            }
        }
        document.getElementById('roproVerifyButton').addEventListener('click', async function() {
            RoProBreadcrumb.log('interaction', 'click', {
                feature: 'verification',
                element: 'verify_ropro_user_button',
                tag: 'A',
                text: 'Verify RoPro User',
                page: location.pathname
            });
            roproApiAdapter.openVerificationModal()
        })
    }
}

var checkCount = 0

function checkLoad() {
	if (!isHomeRouteActive()) {
		return
	}
	if (document.getElementById('HomeContainer') != null && (document.getElementsByClassName('container-header').length > 0 || document.getElementsByClassName('home-header').length > 0)) {
		checkCount = 0
        console.log(document.getElementsByClassName('container-header').length, document.getElementsByClassName('home-header').length)
        mainHome()
	} else if (checkCount < 30) {
        console.log(document.getElementsByClassName('container-header').length, document.getElementsByClassName('home-header').length)
		checkCount++
		setTimeout(function(){
			checkLoad()
		}, 500)
	}
}
checkLoad()

;(function observeSPANavigation() {
	var pendingReinject = false
	var observer = new MutationObserver(function() {
		if (pendingReinject) return
		if (!isHomeRouteActive()) return
		if (document.getElementById('HomeContainer') != null &&
			document.getElementById('HomeContainer') !== mostPlayedOffHomeContainer &&
			document.getElementById('mostPlayedContainer') == null &&
			(document.getElementsByClassName('container-header').length > 0 ||
			 document.getElementsByClassName('home-header').length > 0)) {
			pendingReinject = true
			setTimeout(function() {
				pendingReinject = false
				checkCount = 0
				checkLoad()
			}, 150)
		}
	})
	observer.observe(document.body, { childList: true, subtree: true })
})()
