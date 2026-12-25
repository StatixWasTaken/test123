function addQuickUnfriend() {
    var quickUnfriendTooltipText = "Quick Unfriend User"
    quickUnfriendHTML = `<div class="quick-unfriend" style="position:absolute;top:3px;right:10px;z-index:1000;"><div class="ropro-tooltip" style="display:none;position:absolute;width:auto;background-color:#191B1D;color:white;top:-23px;left:calc(50% - 60px);font-size:10px;padding:5px;border-radius:5px;width:120px;text-align:center;z-index:100000;">${stripTags(quickUnfriendTooltipText)}</div><span style="cursor:pointer;transform:scale(1.25);" class="icon-close-gray-16x16"></span></div>`
    friends = $('.friends-content .avatar-cards .avatar-card:not(.added)')
    for (i = 0; i < friends.length; i++) {
        friend = friends.get(i)
        friend.classList.add('added')
        div = document.createElement('div')
        // eslint-disable-next-line no-unsanitized/property -- literal HTML template with no user input
        div.innerHTML = quickUnfriendHTML
        var friendButton = div.childNodes[0]
        friend.style.position = "relative"
        friend.appendChild(friendButton)
        if (parseInt(friend.id) in unfriendedUsers) {
            setUnfriended(friendButton)
        }
        friendButton.addEventListener('click', function(e) {
            id = this.parentNode.id
            setUnfriended(this)
            unfriendUser(parseInt(id))
            unfriendedUsers[parseInt(id)] = true
        })
    }
}

var mutualFriends = false;
var moreMutualsGate = null;
var userId = getIdFromURL(location.href)

async function friendsMain() {
    mutualFriends = await fetchSetting("mutualFriends")
    moreMutualsGate = await refreshMoreMutualsGateState()
    initRoProFriendLastOnline()
    if (isNaN(userId) || await getStorage("rpUserID") == userId) { 
    } else { 
        if (mutualFriends) {
            addMutualsTab()
            RoProBreadcrumb.log('feature', 'injected', { feature: 'moreMutuals', page: location.pathname });
            wrap = document.getElementById('wrap')
            if (wrap != null) {
                wrap.style.minHeight = "1300px"
            }
        }
    }
}

window.onload = (event) => {
    friendsMain()
};
