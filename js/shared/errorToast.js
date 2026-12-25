
var RoProErrorToast = (function () {
  var shownCodes = new Set();
  var TOAST_DURATION_MS = 5000;
  var CONTAINER_ID = "ropro-error-toast-container";
  var isOptionsPage = location.protocol === "chrome-extension:";

  function createToast(message) {
    var container = getOrCreateContainer();
    var toast = document.createElement("div");
    toast.className = "ropro-error-toast";
    toast.style.cssText =
      "background:#1a1a2e;color:#e0e0e0;padding:15px 20px;border-radius:10px;" +
      "border-left:5px solid #00a2ff;margin-top:10px;font-family:sans-serif;" +
      "font-size:16px;opacity:0;transition:opacity 0.3s ease;" +
      "box-shadow:0 3px 10px rgba(0,0,0,0.3);pointer-events:auto;position:relative;";

    var closeBtn = document.createElement("button");
    closeBtn.textContent = "\u00D7";
    closeBtn.setAttribute("aria-label", (window.I18n && window.I18n.t ? window.I18n.t("errorToast.dismissButton") : "Dismiss"));
    closeBtn.style.cssText =
      "position:absolute;top:8px;right:10px;background:none;border:none;" +
      "color:#e0e0e0;font-size:20px;cursor:pointer;padding:0 4px;line-height:1;" +
      "opacity:0.7;";
    closeBtn.addEventListener("mouseenter", function () { closeBtn.style.opacity = "1"; });
    closeBtn.addEventListener("mouseleave", function () { closeBtn.style.opacity = "0.7"; });

    var titleEl = document.createElement("div");
    titleEl.style.cssText = "font-weight:600;margin-bottom:5px;font-size:18px;padding-right:24px;";
    titleEl.textContent = "RoPro";

    var msgEl = document.createElement("div");
    msgEl.textContent = message;

    toast.appendChild(closeBtn);
    toast.appendChild(titleEl);
    toast.appendChild(msgEl);
    container.appendChild(toast);

    requestAnimationFrame(function () {
      toast.style.opacity = "1";
    });

    var dismissTimer;
    function dismissToast() {
      toast.style.opacity = "0";
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }
    function startDismiss() {
      dismissTimer = setTimeout(dismissToast, TOAST_DURATION_MS);
    }
    closeBtn.addEventListener("click", function () {
      clearTimeout(dismissTimer);
      dismissToast();
    });
    toast.addEventListener("mouseenter", function () { clearTimeout(dismissTimer); });
    toast.addEventListener("mouseleave", function () { startDismiss(); });
    startDismiss();

    return toast;
  }

  function show(code, featureName) {
    if (shownCodes.has(code)) return;
    shownCodes.add(code);

    var msg;
    if (window.I18n && window.I18n.t) {
      if (featureName) {
        msg = window.I18n.t("errorToast.genericTitle") + " " +
              window.I18n.t("errorToast.context.loading", { feature: featureName });
      } else {
        msg = window.I18n.t("errorToast.genericTitle");
      }
    } else {
      msg = "Something went wrong";
      if (featureName) msg += " loading " + featureName;
    }

    var toast = createToast(msg);

    var codeEl = document.createElement("div");
    codeEl.style.cssText = "margin-top:6px;font-size:14px;color:#ff6b6b;font-weight:600;font-family:monospace;letter-spacing:0.5px;";
    codeEl.textContent = code;

    var reportBtn = document.createElement("button");
    reportBtn.textContent = (window.I18n && window.I18n.t ? window.I18n.t("errorToast.reportButton") : "Report");
    reportBtn.style.cssText =
      "margin-top:8px;padding:4px 12px;font-size:12px;font-weight:600;" +
      "background:#00a2ff;color:#fff;border:none;border-radius:4px;cursor:pointer;";
    reportBtn.addEventListener("click", function () {
      RoProBreadcrumb.log('interaction', 'click', {
        feature: 'errorToast',
        element: 'error_toast_report_button',
        tag: 'BUTTON',
        text: 'Report',
        page: location.pathname
      });
      if (isOptionsPage) {
        document.dispatchEvent(new CustomEvent("ropro-open-bug-report"));
      } else {
        chrome.runtime.sendMessage({ greeting: "OpenOptions", openBugReport: true });
      }
    });

    toast.appendChild(codeEl);
    toast.appendChild(reportBtn);
  }

  function showInfo(message) {
    createToast(message);
  }

  function getOrCreateContainer() {
    var existing = document.getElementById(CONTAINER_ID);
    if (existing) return existing;

    var container = document.createElement("div");
    container.id = CONTAINER_ID;
    container.style.cssText =
      "position:fixed;bottom:20px;right:20px;z-index:999999;" +
      "display:flex;flex-direction:column-reverse;pointer-events:none;";
    document.body.appendChild(container);
    return container;
  }

  return { show: show, showInfo: showInfo };
})();
