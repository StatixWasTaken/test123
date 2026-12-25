div = document.createElement('div')
div.classList.add('ropro-valid')
document.body.appendChild(div)

function openInvite(placeid, key) {
	return new Promise(resolve => {
		chrome.runtime.sendMessage({greeting: "CreateInviteTab", placeid: placeid, key: key}, 
			function(data) {
				if (chrome.runtime.lastError) {
					resolve(null)
					return
				}
				resolve(data)
			}
		)
	})
}

$(document).ready(async function(){
	key = document.getElementById('invite_key').getAttribute('value').substring(0, 6)
	placeid = parseInt(document.getElementById('invite_placeid').getAttribute('value'))
	tab = await openInvite(placeid, key)
	document.getElementById('connectingSpinner').style.display = "none"
	if (tab == null || tab.ok === false) {
		document.getElementById('loadingText').textContent = "The server did not open. Open the invite link again."
		return
	}
	document.getElementById('loadingText').textContent = "Server loaded, we opened a new Roblox tab with the server. Have fun!"
	document.getElementById('leaveReview').style.display = "block"
});
