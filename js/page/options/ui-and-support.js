function stripTags(s) {
	if (typeof s == "undefined") {
		return s
	}
	return s.replace(/(<([^>]+)>)/gi, "").replace(/</g, "").replace(/>/g, "").replace(/'/g, "").replace(/"/g, "").replace(/`/g, "");
}
 
function shallowEqual(object1, object2) {
	const keys1 = Object.keys(object1);
	const keys2 = Object.keys(object2);

	if (keys1.length !== keys2.length) {
		return false;
	}

	for (let key of keys1) {
		if (object1[key] !== object2[key]) {
		return false;
		}
	}

	return true;
}

$('.menu .item').tab();

var localFeaturePreviewImages = {
	last_online: "https://ropro.io/feature_previews/last_online_info.png",
	quick_decline: "https://ropro.io/feature_previews/inbound_quick_decline.png",
	quick_cancel: "https://ropro.io/feature_previews/outbound_quick_cancel.png",
	trade_panel: "https://ropro.io/feature_previews/trade_panel.png",
	more_trade_panel: "https://ropro.io/feature_previews/trade_panel.png"
}

function getTitleBasedFeaturePreviewImage(prefix) {
	if (typeof prefix != "string") {
		return null
	}

	var modal = document.getElementsByClassName(prefix + "_modal")[0]
	if (modal == null) {
		return null
	}

	var modalImage = modal.getElementsByTagName('img')[0]
	if (modalImage == null) {
		return null
	}

	var imageTitle = stripTags(modalImage.getAttribute("title") || "")
	if (imageTitle.length === 0 || !/^[a-zA-Z0-9._-]+$/.test(imageTitle)) {
		return null
	}

	return "https://ropro.io/feature_previews/" + imageTitle
}

$('.featurePreview').click(function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'feature_preview_button',
		tag: this.tagName,
		text: this.getAttribute("modal"),
		page: location.pathname
	});
	var prefix = this.getAttribute("modal")
	var modal = "." + prefix + "_modal"
	var previewSrc = "https://ropro.io/feature_previews/" + stripTags(this.getAttribute("modal")) + ".gif"
	var titleBasedPreviewSrc = getTitleBasedFeaturePreviewImage(prefix)
	if (titleBasedPreviewSrc != null) {
		previewSrc = titleBasedPreviewSrc
	}
	if (Object.prototype.hasOwnProperty.call(localFeaturePreviewImages, prefix)) {
		previewSrc = localFeaturePreviewImages[prefix]
	}
	var previewImg = document.getElementsByClassName(prefix + "_modal")[0].getElementsByTagName('img')[0]
	if (previewImg) {
		previewImg.setAttribute("src", previewSrc)
	}
	$(modal).modal('show')
})

$('.tradeNotifierSetupGuideButton').click(function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'trade_notifier_setup_guide_button',
		tag: this.tagName,
		text: 'Trade Notifier Setup Guide',
		page: location.pathname
	});
	$('.trade_notifier_setup_guide_modal').modal('show')
})

$('.suspectedBotBadgesPreviewButton').click(function(){
	RoProBreadcrumb.log('interaction', 'click', {
		feature: 'options',
		element: 'suspected_bot_badges_preview_button',
		tag: this.tagName,
		text: 'Suspected Bot Badges Preview',
		page: location.pathname
	});
	$('.suspected_bot_badges_modal').modal('show')
})

function addModalCloseButtons() {
	const modals = document.querySelectorAll('.ui.inverted.modal')
	for (let i = 0; i < modals.length; i++) {
		const modal = modals[i]
		if (modal.getElementsByClassName('ropro-modal-close').length > 0) {
			continue
		}
		const closeButton = document.createElement('button')
		closeButton.type = 'button'
		closeButton.className = 'ropro-modal-close'
		closeButton.setAttribute('aria-label', (typeof _tOpt === 'function') ? _tOpt('options.support.closeModalAria', 'Close modal') : 'Close modal')
		closeButton.textContent = 'X'
		closeButton.addEventListener('click', function() {
			RoProBreadcrumb.log('interaction', 'click', {
				feature: 'options',
				element: 'modal_close_button',
				tag: 'BUTTON',
				text: 'X',
				page: location.pathname
			});
			$(modal).modal('hide')
		})
		modal.appendChild(closeButton)
	}
}

addModalCloseButtons()

var supportFormLimits = {
	bugDescription: 600,
	bugSteps: 900,
	featureIdea: 600,
	featureReason: 900,
	minContentLength: 6
}

function normalizeSupportFormInput(value, maxLength, options) {
	var normalized = typeof value === "string" ? value : ""
	normalized = normalized.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
	normalized = normalized.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
	normalized = normalized.replace(/<[^>]*>/g, "")
	if (options != null && options.multiline === true) {
		normalized = normalized.replace(/[^\S\n]+/g, " ")
		normalized = normalized.replace(/\n{3,}/g, "\n\n")
	} else {
		normalized = normalized.replace(/\s+/g, " ")
	}
	normalized = normalized.trim()
	if (Number.isFinite(maxLength) && maxLength > 0 && normalized.length > maxLength) {
		normalized = normalized.slice(0, maxLength)
	}
	return normalized
}

function updateSupportCounter(inputId, counterId, maxLength) {
	var input = document.getElementById(inputId)
	var counter = document.getElementById(counterId)
	if (input == null || counter == null) {
		return
	}
	if (input.value.length > maxLength) {
		input.value = input.value.slice(0, maxLength)
	}
	counter.textContent = input.value.length + "/" + maxLength
}

function setSupportStatus(statusId, message, type) {
	var status = document.getElementById(statusId)
	if (status == null) {
		return
	}
	status.textContent = typeof message === "string" ? message : ""
	status.classList.remove("ropro-support-status-error")
	status.classList.remove("ropro-support-status-success")
	status.classList.remove("ropro-support-status-info")
	if (type === "error") {
		status.classList.add("ropro-support-status-error")
	} else if (type === "success") {
		status.classList.add("ropro-support-status-success")
	} else if (type === "info") {
		status.classList.add("ropro-support-status-info")
	}
}

function setSupportSubmitState(buttonId, isSubmitting, pendingLabel) {
	var button = document.getElementById(buttonId)
	if (button == null) {
		return
	}
	if (!button.hasAttribute("data-default-label")) {
		button.setAttribute("data-default-label", button.textContent)
	}
	button.disabled = isSubmitting === true
	button.textContent = isSubmitting === true ? pendingLabel : button.getAttribute("data-default-label")
}

function bindSupportCounter(inputId, counterId, maxLength) {
	var input = document.getElementById(inputId)
	if (input == null) {
		return
	}
	input.addEventListener("input", function() {
		updateSupportCounter(inputId, counterId, maxLength)
	})
	updateSupportCounter(inputId, counterId, maxLength)
}

function resetBugReportForm() {
	var description = document.getElementById("bugReportDescription")
	var steps = document.getElementById("bugReportSteps")
	var feature = document.getElementById("bugReportFeature")
	if (description != null) {
		description.value = ""
	}
	if (steps != null) {
		steps.value = ""
	}
	if (feature != null) {
		feature.value = "general"
	}
	updateSupportCounter("bugReportDescription", "bugReportDescriptionCounter", supportFormLimits.bugDescription)
	updateSupportCounter("bugReportSteps", "bugReportStepsCounter", supportFormLimits.bugSteps)
}

function resetFeatureRequestForm() {
	var idea = document.getElementById("featureRequestIdea")
	var reason = document.getElementById("featureRequestReason")
	if (idea != null) {
		idea.value = ""
	}
	if (reason != null) {
		reason.value = ""
	}
	updateSupportCounter("featureRequestIdea", "featureRequestIdeaCounter", supportFormLimits.featureIdea)
	updateSupportCounter("featureRequestReason", "featureRequestReasonCounter", supportFormLimits.featureReason)
}

function initializeSupportFeedbackForms() {
	var bugButton = document.getElementById("bugReportButton")
	var featureButton = document.getElementById("featureRequestButton")
	var bugSubmit = document.getElementById("submitBugReport")
	var featureSubmit = document.getElementById("submitFeatureRequest")
	if (bugButton == null || featureButton == null || bugSubmit == null || featureSubmit == null) {
		return
	}

	bindSupportCounter("bugReportDescription", "bugReportDescriptionCounter", supportFormLimits.bugDescription)
	bindSupportCounter("bugReportSteps", "bugReportStepsCounter", supportFormLimits.bugSteps)
	bindSupportCounter("featureRequestIdea", "featureRequestIdeaCounter", supportFormLimits.featureIdea)
	bindSupportCounter("featureRequestReason", "featureRequestReasonCounter", supportFormLimits.featureReason)

	bugButton.addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'bug_report_open_button',
			tag: 'BUTTON',
			text: 'Bug Report',
			page: location.pathname
		});
		setSupportStatus("bugReportStatus", "", "")
		$(".bug_report_modal").modal("show")
	})

	featureButton.addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'feature_request_open_button',
			tag: 'BUTTON',
			text: 'Feature Request',
			page: location.pathname
		});
		setSupportStatus("featureRequestStatus", "", "")
		$(".feature_request_modal").modal("show")
	})

	bugSubmit.addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'bug_report_submit_button',
			tag: 'BUTTON',
			text: 'Submit Bug Report',
			page: location.pathname
		});
		var relatedFeature = document.getElementById("bugReportFeature").value
		var description = normalizeSupportFormInput(
			document.getElementById("bugReportDescription").value,
			supportFormLimits.bugDescription,
			{multiline: true}
		)
		var stepsToReproduce = normalizeSupportFormInput(
			document.getElementById("bugReportSteps").value,
			supportFormLimits.bugSteps,
			{multiline: true}
		)

		if (
			description.length < supportFormLimits.minContentLength ||
			stepsToReproduce.length < supportFormLimits.minContentLength
		) {
			setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.validation', 'Please include what went wrong and how to reproduce it.'), "error")
			return
		}

		setSupportSubmitState("submitBugReport", true, _tOpt('options.support.submit.sending', 'Sending...'))
		setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.submitting', 'Submitting report...'), "info")

		var extVersion = (chrome.runtime.getManifest().version || "")
		var browserMatch = navigator.userAgent.match(/(Chrome|Firefox|Edg|OPR)\/[\d.]+/)
		var browser = browserMatch ? browserMatch[0] : ""
		var ua = navigator.userAgent || ""
		var osPlatform = ""
		if (ua.indexOf("Windows") !== -1) osPlatform = "Windows"
		else if (ua.indexOf("Mac OS X") !== -1) osPlatform = "macOS"
		else if (ua.indexOf("CrOS") !== -1) osPlatform = "ChromeOS"
		else if (ua.indexOf("Linux") !== -1) osPlatform = "Linux"

		chrome.storage.local.get(null, function(allStorage) {
			var installId = ""
			if (allStorage && allStorage["rpContractInstallId"]) {
				installId = String(allStorage["rpContractInstallId"])
			}
			var subscriptionTier = ""
			if (allStorage && typeof allStorage["rpSubscription"] === "string") {
				subscriptionTier = allStorage["rpSubscription"]
			}
			var enabledCount = 0
			var disabledCount = 0
			if (allStorage) {
				for (var key in allStorage) {
					if (typeof allStorage[key] === "boolean") {
						if (allStorage[key]) enabledCount++
						else disabledCount++
					}
				}
			}
			var settingsSummary = enabledCount + " enabled, " + disabledCount + " disabled"

			function doSubmitBugReport(enrichedReportJson) {
				roproApiAdapter.request("ropro_submit_bug_report",
					{
						relatedFeature: relatedFeature,
						description: description,
						stepsToReproduce: stepsToReproduce,
						extVersion: extVersion,
						browser: browser,
						osPlatform: osPlatform,
						installId: installId,
						subscriptionTier: subscriptionTier,
						settingsSummary: settingsSummary,
						enrichedReport: enrichedReportJson
					},
					function(data) {
						setSupportSubmitState("submitBugReport", false, _tOpt('options.support.submit.sending', 'Sending...'))
						var isSuccess = (typeof data === 'object' && data.status === 'success') || data === 'SUCCESS';
						var reportId = (typeof data === 'object' && data.report_id) ? data.report_id : null;
						if (isSuccess) {
							var successMsg = reportId
								? _tOpt('options.support.bugReport.successWithRef', 'Thanks! Your bug report was sent. Your report number is below.')
								: _tOpt('options.support.bugReport.success', 'Thanks! Your bug report was sent.');
							setSupportStatus("bugReportStatus", successMsg, "success")
							if (reportId) {
								var refEl = document.getElementById('bugReportReference');
								if (refEl) {
									refEl.querySelector('.ropro-support-reference-id').textContent = reportId;
									refEl.style.display = '';
									var copyBtn = refEl.querySelector('.ropro-support-reference-copy');
									if (copyBtn) {
										copyBtn.onclick = function () {
											navigator.clipboard.writeText(reportId).then(function () {
												copyBtn.title = _tOpt('options.modal.bugReport.copied', 'Copied!');
												setTimeout(function () { copyBtn.title = _tOpt('options.modal.bugReport.copyTitle', 'Copy'); }, 2000);
											});
											if (typeof RoProBreadcrumb !== 'undefined') {
												RoProBreadcrumb.log('interaction', 'click', {
													feature: 'bugReporting',
													element: 'bug_report_copy_reference',
													text: reportId,
													page: location.pathname
												});
											}
										};
									}
								}
							}
							resetBugReportForm()
							try {
								chrome.runtime.sendMessage({ greeting: "FlushErrorTelemetryNow" }, function() {
									if (chrome.runtime.lastError) {  }
								})
							} catch (flushErr) {  }
						} else if (typeof data === 'object' && data.code) {
							setSupportStatus("bugReportStatus", _tOpt('options.support.errorWithCode', 'Error: ' + data.code, {code: data.code}), "error")
						} else if (data == "ERROR FORMATTING") {
							setSupportStatus("bugReportStatus", _tOpt('options.support.error.formatting', 'Please check each field and try again.'), "error")
						} else if (data == "ERROR AUTH") {
							setSupportStatus("bugReportStatus", _tOpt('options.support.error.auth', 'Please reload RoPro and sign in again before submitting.'), "error")
						} else if (data == "ERROR STORAGE") {
							setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.error.storage', 'Bug report storage is not ready yet on this environment.'), "error")
						} else if (data == "ERROR RATE LIMIT") {
							setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.error.rateLimit', 'Please wait a minute before sending another report.'), "info")
						} else {
							var errorCode = typeof data === "string" && data.length > 0 ? " (" + data + ")" : ""
							setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.error.generic', 'Unable to send bug report right now. Please try again later.') + errorCode, "error")
							catchAndLog("ERR-PG-5097", "submitBugReport")(data || "unknown_error")
							if (typeof RoProErrorToast !== "undefined") {
								RoProErrorToast.show("ERR-PG-5097", "Bug Report");
							}
						}
					}
				).catch(function(err) {
					setSupportSubmitState("submitBugReport", false, _tOpt('options.support.submit.sending', 'Sending...'))
					setSupportStatus("bugReportStatus", _tOpt('options.support.bugReport.error.generic', 'Unable to send bug report right now. Please try again later.'), "error")
					console.warn("submitBugReport_network failed:", err && err.message ? err.message : err);
					catchAndLog("ERR-PG-5098", "submitBugReport")(err && err.message ? err.message : "network_error")
					if (typeof RoProErrorToast !== "undefined") {
						RoProErrorToast.show("ERR-PG-5098", "Bug Report");
					}
				})
			}

			var enrichedPayload = {
				report_version: "2.0",
				submitted_at: new Date().toISOString(),
				environment: {
					ext_version: extVersion,
					browser: browser,
					os_platform: osPlatform,
					install_id: installId,
					subscription_tier: subscriptionTier,
				},
				user_report: {
					related_feature: relatedFeature,
					description: description,
					steps_to_reproduce: stepsToReproduce,
				},
				current_state_snapshot: null,
				errors: [],
			}

			chrome.runtime.sendMessage({ greeting: "CaptureErrorSnapshot" }, function (snapshot) {
				enrichedPayload.current_state_snapshot = snapshot || {}

				if (typeof RoProErrorLogger !== "undefined") {
					RoProErrorLogger.getErrors(function (errors) {
						enrichedPayload.errors = errors || []

						var MAX_PAYLOAD_SIZE = 1258291
						var payloadJson = JSON.stringify(enrichedPayload)
						if (payloadJson.length > MAX_PAYLOAD_SIZE) {
							for (var i = 0; i < enrichedPayload.errors.length && payloadJson.length > MAX_PAYLOAD_SIZE; i++) {
								if (enrichedPayload.errors[i].snapshot) {
									enrichedPayload.errors[i].snapshot.storage_local = { "__stripped": true }
									enrichedPayload.errors[i].snapshot.storage_sync = { "__stripped": true }
								}
								payloadJson = JSON.stringify(enrichedPayload)
							}
						}

						for (var b = 0; b < enrichedPayload.errors.length && payloadJson.length > MAX_PAYLOAD_SIZE; b++) {
							if (enrichedPayload.errors[b].breadcrumbs) {
								enrichedPayload.errors[b].breadcrumbs = [];
							}
							payloadJson = JSON.stringify(enrichedPayload);
						}

						if (payloadJson.length > MAX_PAYLOAD_SIZE && enrichedPayload.current_state_snapshot) {
							enrichedPayload.current_state_snapshot.storage_local = { "__stripped": true }
							enrichedPayload.current_state_snapshot.storage_sync = { "__stripped": true }
							payloadJson = JSON.stringify(enrichedPayload)
						}

						if (payloadJson.length > MAX_PAYLOAD_SIZE) {
							for (var j = 0; j < enrichedPayload.errors.length && payloadJson.length > MAX_PAYLOAD_SIZE; j++) {
								if (enrichedPayload.errors[j].snapshot) {
									enrichedPayload.errors[j].snapshot.network_buffer = []
								}
								payloadJson = JSON.stringify(enrichedPayload)
							}
						}

						if (payloadJson.length > MAX_PAYLOAD_SIZE && enrichedPayload.current_state_snapshot) {
							enrichedPayload.current_state_snapshot.breadcrumbs = [];
							payloadJson = JSON.stringify(enrichedPayload);
						}

						while (payloadJson.length > MAX_PAYLOAD_SIZE && enrichedPayload.errors.length > 1) {
							enrichedPayload.errors.shift()
							payloadJson = JSON.stringify(enrichedPayload)
						}

						doSubmitBugReport(payloadJson)
					})
				} else {
					doSubmitBugReport(JSON.stringify(enrichedPayload))
				}
			})
		})
	})

	featureSubmit.addEventListener("click", function() {
		RoProBreadcrumb.log('interaction', 'click', {
			feature: 'options',
			element: 'feature_request_submit_button',
			tag: 'BUTTON',
			text: 'Submit Feature Request',
			page: location.pathname
		});
		var requestedFeature = normalizeSupportFormInput(
			document.getElementById("featureRequestIdea").value,
			supportFormLimits.featureIdea,
			{multiline: true}
		)
		var reason = normalizeSupportFormInput(
			document.getElementById("featureRequestReason").value,
			supportFormLimits.featureReason,
			{multiline: true}
		)

		if (
			requestedFeature.length < supportFormLimits.minContentLength ||
			reason.length < supportFormLimits.minContentLength
		) {
			setSupportStatus("featureRequestStatus", _tOpt('options.support.featureRequest.validation', 'Please include both the idea and why it helps.'), "error")
			return
		}

		setSupportSubmitState("submitFeatureRequest", true, _tOpt('options.support.submit.sending', 'Sending...'))
		setSupportStatus("featureRequestStatus", _tOpt('options.support.featureRequest.submitting', 'Submitting request...'), "info")
		roproApiAdapter.request("ropro_submit_feature_request",
			{
				requestedFeature: requestedFeature,
				reason: reason
			},
			function(data) {
				setSupportSubmitState("submitFeatureRequest", false, _tOpt('options.support.submit.sending', 'Sending...'))
				var isSuccess = (typeof data === 'object' && data.status === 'success') || data === 'SUCCESS';
				var reportId = (typeof data === 'object' && data.report_id) ? data.report_id : null;
				if (isSuccess) {
					var successMsg = _tOpt('options.support.featureRequest.success', 'Thanks. Your feature request was sent.');
					if (reportId) {
						successMsg += ' ' + _tOpt('options.support.featureRequest.successRef', 'Reference: ' + reportId, {reportId: reportId});
					}
					setSupportStatus("featureRequestStatus", successMsg, "success")
					if (reportId) {
						var refEl = document.getElementById('featureRequestReference');
						if (refEl) {
							refEl.querySelector('.ropro-support-reference-id').textContent = reportId;
							refEl.style.display = '';
							var copyBtn = refEl.querySelector('.ropro-support-reference-copy');
							if (copyBtn) {
								copyBtn.onclick = function () {
									navigator.clipboard.writeText(reportId).then(function () {
										copyBtn.title = _tOpt('options.modal.bugReport.copied', 'Copied!');
										setTimeout(function () { copyBtn.title = _tOpt('options.modal.bugReport.copyTitle', 'Copy'); }, 2000);
									});
									if (typeof RoProBreadcrumb !== 'undefined') {
										RoProBreadcrumb.log('interaction', 'click', {
											feature: 'bugReporting',
											element: 'feature_request_copy_reference',
											text: reportId,
											page: location.pathname
										});
									}
								};
							}
						}
					}
					resetFeatureRequestForm()
				} else if (typeof data === 'object' && data.code) {
					setSupportStatus("featureRequestStatus", _tOpt('options.support.errorWithCode', 'Error: ' + data.code, {code: data.code}), "error")
				} else if (data == "ERROR FORMATTING") {
					setSupportStatus("featureRequestStatus", _tOpt('options.support.error.formatting', 'Please check each field and try again.'), "error")
				} else if (data == "ERROR AUTH") {
					setSupportStatus("featureRequestStatus", _tOpt('options.support.error.auth', 'Please reload RoPro and sign in again before submitting.'), "error")
				} else if (data == "ERROR STORAGE") {
					setSupportStatus("featureRequestStatus", _tOpt('options.support.featureRequest.error.storage', 'Feature request storage is not ready yet on this environment.'), "error")
				} else if (data == "ERROR RATE LIMIT") {
					setSupportStatus("featureRequestStatus", _tOpt('options.support.featureRequest.error.rateLimit', 'Please wait a minute before sending another request.'), "info")
				} else {
					var featureErrorCode = typeof data === "string" && data.length > 0 ? " (" + data + ")" : ""
					setSupportStatus("featureRequestStatus", _tOpt('options.support.featureRequest.error.generic', 'Unable to send feature request right now. Please try again later.') + featureErrorCode, "error")
				}
			}
		)
	})
}

initializeSupportFeedbackForms()

;(function checkOpenBugReportParam() {
	if (new URLSearchParams(location.search).get("openBugReport") === "true") {
		setTimeout(function () {
			$(".bug_report_modal").modal("show");
		}, 100);
		history.replaceState(null, "", location.pathname + location.hash);
	}
})();

