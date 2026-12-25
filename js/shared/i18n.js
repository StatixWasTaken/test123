(function () {
  'use strict';

  const LOCALES_ORDER = [
    'en','sq','am','ar','bn','bs','bg','my','zh-CN','zh-TW','hr','cs','da','nl','et',
    'fil','fi','fr','ka','de','el','gu','ha','hi','hu','ig','id','it','ja','jv','kn',
    'kk','km','ko','ku','lv','lt','ms','ml','mr','nb','or','ps','fa','pl','pt','pa',
    'ro','ru','sr','si','sk','sl','es','sw','sv','ta','te','th','tr','uk','ur','uz','vi','yo'
  ];
  const RTL_LOCALES = new Set(['ar','ur','fa','ps','ku']);
  const LOCALE_SET = new Set(LOCALES_ORDER);

  const BOOTSTRAP_SEED = Object.freeze({
    'common.loading': 'Loading…',
    'common.cancel': 'Cancel',
    'common.save': 'Save',
    'common.ok': 'OK',
    'common.close': 'Close',
    'common.error': 'Error',
    'errorToast.genericTitle': 'Something went wrong',
    'errorToast.reportButton': 'Report',
    'options.languagePicker.label': 'Language',
    'options.languagePicker.modalTitle': 'Language',
    'options.languagePicker.searchPlaceholder': 'Search…',
    'options.languagePicker.changedToast': 'Language changed',
    'upgradeModal.cta.upgradeToPlus': 'Upgrade to Plus',
    'upgradeModal.cta.upgradeToRex': 'Upgrade to Rex',
    'upgradeModal.rex.subscribersOnly': 'Subscribers Only',
    'trade.notifier.title.inbound': 'Inbound Trade',
    'trade.notifier.title.outbound': 'Outbound Trade',
    'trade.notifier.title.completed': 'Completed Trade',
    'trade.notifier.title.declined': 'Declined Trade'
  });

  const SAFE_URLS = Object.freeze({
    supportHome: 'https://ropro.io/support',
    discordInvite: 'https://discord.gg/ropro',
    translationFeedback: 'https://ropro.io/support?topic=translations',
    roproVerifyGame: 'https://roblox.com/games/16699976687/RoPro-User-Verification'
  });

  const KEY_PATTERN = /^[a-z][A-Za-z0-9-]*(\.[A-Za-z0-9][A-Za-z0-9-]*)+$/;

  const FORBIDDEN_CATALOG_PATTERNS = [
    /<script\b/i,
    /<iframe\b/i,
    /<svg[^>]*on\w+\s*=/i,
    /javascript:/i,
    /vbscript:/i,
    /\son\w+\s*=/i,
    /data:text\/html/i
  ];

  let activeCatalog = new Map();
  let englishCatalog = new Map();
  let activeLocale = 'en';
  let activeDir = 'ltr';
  let readyPromise = null;
  let i18nEnabled = true;
  const changeListeners = new Set();
  const formatCache = new Map();
  const registeredContainers = new Set();

  function normalizeCode(code) {
    return (typeof code === 'string' && LOCALE_SET.has(code)) ? code : 'en';
  }

  function scanAdversarial(value) {
    if (typeof value !== 'string') return true;
    for (const pat of FORBIDDEN_CATALOG_PATTERNS) {
      if (pat.test(value)) return true;
    }
    return false;
  }

  function catalogFromJson(parsed, code) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('catalog-not-object:' + code);
    }
    const out = new Map();
    for (const [key, val] of Object.entries(parsed)) {
      if (!KEY_PATTERN.test(key)) throw new Error('catalog-bad-key:' + code + ':' + key);
      if (typeof val !== 'string') throw new Error('catalog-non-string:' + code + ':' + key);
      if (scanAdversarial(val)) throw new Error('catalog-xss-pattern:' + code + ':' + key);
      out.set(key, val);
    }
    return out;
  }

  async function loadCatalog(code) {
    const url = chrome.runtime.getURL('locales/' + code + '.json');
    const res = await fetch(url);
    if (!res.ok) throw new Error('catalog-load-failed:' + code + ':' + res.status);
    const json = await res.json();
    return catalogFromJson(json, code);
  }

  async function readUserLanguage() {
    return new Promise(resolve => {
      try {
        chrome.storage.sync.get(['rpSettings'], (items) => {
          if (chrome.runtime && chrome.runtime.lastError) return resolve({ code: 'en', enabled: true });
          const settings = (items && items.rpSettings && typeof items.rpSettings === 'object') ? items.rpSettings : {};
          const enabled = settings.rpI18nEnabled !== false;
          const code = normalizeCode(settings.userLanguage);
          resolve({ code, enabled });
        });
      } catch (e) {
        resolve({ code: 'en', enabled: true });
      }
    });
  }

  function safeLocalGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLocalSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {  }
  }

  function applyDirAndLang(code) {
    activeLocale = code;
    activeDir = RTL_LOCALES.has(code) ? 'rtl' : 'ltr';
    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.setAttribute('data-lang', code);
        document.body.setAttribute('dir', activeDir);
      }
    } catch (e) {  }
  }

  function logErr(errorCode, detail) {
    if (typeof RoProErrorLogger === 'function') {
      try { RoProErrorLogger(errorCode, detail); } catch (_) {  }
    } else if (typeof console !== 'undefined' && console.warn) {
      try { console.warn('[i18n]', errorCode, detail); } catch (_) {  }
    }
  }

  function boot() {
    if (readyPromise) return readyPromise;

    const isExtensionPage = (typeof location !== 'undefined') && /^chrome-extension:/.test(location.protocol);
    if (isExtensionPage) {
      const cachedCode = normalizeCode(safeLocalGet('rpLang') || 'en');
      applyDirAndLang(cachedCode);
    } else {
      applyDirAndLang('en');
    }

    readyPromise = (async () => {
      try {
        englishCatalog = await loadCatalog('en');
      } catch (e) {
        englishCatalog = new Map(Object.entries(BOOTSTRAP_SEED));
        logErr('ERR-EXT-I18N-01', { phase: 'en-load', err: String(e) });
      }
      const { code: authoritative, enabled } = await readUserLanguage();
      i18nEnabled = enabled;
      if (isExtensionPage) safeLocalSet('rpLang', authoritative);

      if (!enabled) {
        activeCatalog = englishCatalog;
        applyDirAndLang('en');
      } else if (authoritative !== 'en') {
        try {
          activeCatalog = await loadCatalog(authoritative);
        } catch (e) {
          activeCatalog = new Map();
          logErr('ERR-EXT-I18N-02', { phase: 'locale-load', code: authoritative, err: String(e) });
        }
        applyDirAndLang(authoritative);
      } else {
        activeCatalog = englishCatalog;
        applyDirAndLang('en');
      }
      applyToRegistered();
      notifyChange();
    })();

    return readyPromise;
  }

  function notifyChange() {
    for (const fn of changeListeners) {
      try { fn({ code: activeLocale, rtl: activeDir === 'rtl' }); } catch (_) {  }
    }
  }

  function getFormatter(key, template) {
    const cacheKey = activeLocale + '\u0000' + key;
    let fmt = formatCache.get(cacheKey);
    if (fmt) return fmt;
    const Ctor = (typeof IntlMessageFormat !== 'undefined' && IntlMessageFormat) ||
                 (typeof self !== 'undefined' && self.IntlMessageFormat) ||
                 (typeof globalThis !== 'undefined' && globalThis.IntlMessageFormat) ||
                 (typeof window !== 'undefined' && window.IntlMessageFormat);
    if (!Ctor) return null;
    try {
      fmt = new Ctor(template, activeLocale);
      formatCache.set(cacheKey, fmt);
      return fmt;
    } catch (e) {
      return null;
    }
  }

  function t(key, vars) {
    if (!KEY_PATTERN.test(String(key || ''))) return String(key || '');
    const primary = i18nEnabled ? activeCatalog : englishCatalog;
    let template = primary.get(key);
    if (template === undefined) template = englishCatalog.get(key);
    if (template === undefined) template = BOOTSTRAP_SEED[key];
    if (template === undefined) return key;
    if (!vars) return template;
    const fmt = getFormatter(key, template);
    if (!fmt) return template;
    try { return fmt.format(vars); } catch (e) { return template; }
  }

  const BB_TAG_RE = /\[(\/?)([a-zA-Z]+)(?:=([a-zA-Z][a-zA-Z0-9_]*))?\s*\/?\]/g;

  function parseBB(str) {
    BB_TAG_RE.lastIndex = 0;
    const root = { type: 'root', children: [] };
    const stack = [root];
    const top = () => stack[stack.length - 1];
    let lastIdx = 0;
    let match;
    while ((match = BB_TAG_RE.exec(str)) !== null) {
      const [full, slash, name, arg] = match;
      const text = str.slice(lastIdx, match.index);
      if (text) top().children.push({ type: 'text', value: text });
      lastIdx = match.index + full.length;
      if (name === 'br' && !slash) {
        top().children.push({ type: 'br' });
        continue;
      }
      if (!slash) {
        if (name === 'b' || name === 'i') {
          const node = { type: name, children: [] };
          top().children.push(node);
          stack.push(node);
        } else if (name === 'link') {
          const url = arg && Object.prototype.hasOwnProperty.call(SAFE_URLS, arg) ? SAFE_URLS[arg] : null;
          const node = { type: 'link', href: url, children: [] };
          top().children.push(node);
          stack.push(node);
        } else {
          const node = { type: 'strip', children: [] };
          top().children.push(node);
          stack.push(node);
        }
      } else {
        if (stack.length > 1) stack.pop();
      }
    }
    const tail = str.slice(lastIdx);
    if (tail) top().children.push({ type: 'text', value: tail });
    return root.children;
  }

  function renderBB(nodes, parent) {
    for (const n of nodes) {
      if (n.type === 'text') {
        parent.appendChild(document.createTextNode(n.value));
      } else if (n.type === 'br') {
        parent.appendChild(document.createElement('br'));
      } else if (n.type === 'b' || n.type === 'i') {
        const el = document.createElement(n.type);
        renderBB(n.children, el);
        parent.appendChild(el);
      } else if (n.type === 'link') {
        if (n.href) {
          const a = document.createElement('a');
          a.setAttribute('href', n.href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          renderBB(n.children, a);
          parent.appendChild(a);
        } else {
          const frag = document.createDocumentFragment();
          renderBB(n.children, frag);
          parent.appendChild(frag);
        }
      } else if (n.type === 'strip') {
        const frag = document.createDocumentFragment();
        renderBB(n.children, frag);
        parent.appendChild(frag);
      }
    }
  }

  function tRich(key, vars) {
    const str = t(key, vars);
    const frag = document.createDocumentFragment();
    const nodes = parseBB(str);
    renderBB(nodes, frag);
    return frag;
  }

  function applyTo(root) {
    if (!root) return;
    const plain = root.querySelectorAll('[data-i18n]');
    for (const el of plain) {
      const key = el.getAttribute('data-i18n');
      if (!KEY_PATTERN.test(key)) continue;
      el.textContent = t(key);
    }
    const rich = root.querySelectorAll('[data-i18n-rich]');
    for (const el of rich) {
      const key = el.getAttribute('data-i18n-rich');
      if (!KEY_PATTERN.test(key)) continue;
      const frag = tRich(key);
      el.textContent = '';
      el.appendChild(frag);
    }
  }

  const SAFE_ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
  const DATA_ATTR_SELECTORS = SAFE_ATTRS.map(a => '[data-i18n-' + a + ']').join(',');
  function applyAttrs(root) {
    if (!root) return;
    const els = root.querySelectorAll(DATA_ATTR_SELECTORS);
    for (const el of els) {
      for (const attr of SAFE_ATTRS) {
        const dataAttr = 'data-i18n-' + attr;
        if (el.hasAttribute(dataAttr)) {
          const key = el.getAttribute(dataAttr);
          if (KEY_PATTERN.test(key)) el.setAttribute(attr, t(key));
        }
      }
    }
  }

  const containers = {
    register(element) {
      if (!element || element.nodeType !== 1) return;
      registeredContainers.add(element);
      try { applyTo(element); applyAttrs(element); } catch (_) {  }
    },
    unregister(element) {
      registeredContainers.delete(element);
    },
    _set: registeredContainers
  };

  function applyToRegistered() {
    const reap = [];
    for (const el of registeredContainers) {
      if (!el.isConnected) {
        reap.push(el);
        continue;
      }
      try { applyTo(el); applyAttrs(el); } catch (_) {  }
    }
    for (const el of reap) registeredContainers.delete(el);
  }

  let setLanguageInflight = Promise.resolve();
  async function setLanguage(code) {
    const wait = Promise.all([setLanguageInflight, boot()]);
    let release;
    setLanguageInflight = new Promise(r => { release = r; });
    try {
      await wait;
      code = normalizeCode(code);
      await new Promise(resolve => {
        try {
          chrome.storage.sync.get(['rpSettings'], (items) => {
            if ((chrome.runtime && chrome.runtime.lastError) || items == null || typeof items !== 'object') {
              console.warn('[RoPro] i18n: the settings read failed, so the language choice is not saved');
              resolve();
              return;
            }
            const existing = (items && items.rpSettings && typeof items.rpSettings === 'object') ? items.rpSettings : {};
            const next = Object.assign({}, existing, { userLanguage: code });
            chrome.storage.sync.set({ rpSettings: next }, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                console.warn('[RoPro] i18n: the settings write failed, so the language choice is not saved');
              }
              resolve();
            });
          });
        } catch (e) { resolve(); }
      });
      const isExtensionPage = (typeof location !== 'undefined') && /^chrome-extension:/.test(location.protocol);
      if (isExtensionPage) safeLocalSet('rpLang', code);
      formatCache.clear();
      if (code === 'en' || !i18nEnabled) {
        activeCatalog = englishCatalog;
      } else {
        try { activeCatalog = await loadCatalog(code); }
        catch (e) {
          activeCatalog = new Map();
          logErr('ERR-EXT-I18N-02', { phase: 'switch', code, err: String(e) });
        }
      }
      applyDirAndLang(i18nEnabled ? code : 'en');
      applyToRegistered();
      notifyChange();
    } finally { release(); }
  }

  function availableLanguages() {
    return LOCALES_ORDER.map(code => ({
      code,
      rtl: RTL_LOCALES.has(code)
    }));
  }

  function currentLanguage() { return activeLocale; }
  function isRTL() { return activeDir === 'rtl'; }
  function isEnabled() { return i18nEnabled; }
  function onChange(fn) {
    changeListeners.add(fn);
    return () => changeListeners.delete(fn);
  }

  const api = Object.freeze({
    init: boot,
    get ready() { return boot(); },
    t, tRich, applyTo, applyAttrs,
    containers,
    currentLanguage, setLanguage, onChange, isRTL, availableLanguages, isEnabled,
    _LOCALES_ORDER: LOCALES_ORDER,
    _RTL_LOCALES: RTL_LOCALES,
    _SAFE_URLS: SAFE_URLS,
    _BOOTSTRAP_SEED: BOOTSTRAP_SEED,
    _applyToRegistered: applyToRegistered
  });

  if (typeof window !== 'undefined') window.I18n = api;
  if (typeof self !== 'undefined') self.I18n = api;

  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender) => {
        if (sender == null || typeof sender !== 'object' || typeof sender.id !== 'string' || sender.id !== chrome.runtime.id) return;
        if (msg == null || typeof msg !== 'object' || Array.isArray(msg)) return;
        const keys = Object.keys(msg);
        if (keys.length !== 2 || !keys.includes('greeting') || !keys.includes('code')) return;
        if (msg.greeting !== 'I18nLanguageChanged' || typeof msg.code !== 'string' || !LOCALE_SET.has(msg.code)) return;
        setLanguage(msg.code);
      });
    }
  } catch (_) {  }

  try { boot(); } catch (_) {  }
})();
