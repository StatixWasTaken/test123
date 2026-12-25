div = document.createElement('div')
div.classList.add('ropro-valid')
document.body.appendChild(div)

function activateKey(key) {
	return new Promise(resolve => {
		roproApiAdapter.request("ropro_activate_key", {key: key},
			function(data) {
				resolve(data)
			}
		)
	})
}

function getStorage(key) {
  return roproApiAdapter.getStorage(key);
}

function setStorage(key, value) {
  return roproApiAdapter.setStorage(key, value);
}

$(document).ready(async function(){
	var checkSuccess = setInterval(async function() {
		if (document.getElementsByClassName('login-success').length > 0) {
			clearInterval(checkSuccess)
			key = document.getElementById('roProKey').value
			data = await activateKey(key)
			if (data == "success") {
				setStorage("subscriptionKey", key)
				location.reload()
			} else if (roproApiAdapter.isVerificationRequired(data)) {
				var loginSuccess = document.getElementsByClassName('login-success')[0]
				var promptHost = document.body
				var promptBefore = null
				if (loginSuccess != null && loginSuccess !== document.body && loginSuccess !== document.documentElement && loginSuccess.parentNode != null && loginSuccess.parentNode !== document.documentElement) {
					promptHost = loginSuccess.parentNode
					promptBefore = loginSuccess.nextSibling
				}
				roproApiAdapter.showVerificationPrompt(promptHost, {
					surface: "subscription_activation",
					message: "Verify your RoPro user. Then open RoPro settings and click Activate Subscription to enter your key.",
					before: promptBefore
				})
			} else {
				location.reload()
			}
		}
	}, 500)
});
