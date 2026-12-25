(function () {
  'use strict';

  function safeFetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('fetch-failed:' + r.status);
      return r.json();
    });
  }

  function loadManifest() {
    return safeFetchJson(chrome.runtime.getURL('locales/_manifest.json'));
  }

  var MOST_SPOKEN_LOCALE_ORDER = [
    'en', 'zh-CN', 'zh-TW', 'hi', 'es', 'ar', 'fr', 'bn', 'pt', 'ru',
    'ur', 'id', 'de', 'ja', 'pa', 'mr', 'te', 'ha', 'tr', 'ta',
    'vi', 'fil', 'ko', 'fa', 'sw', 'jv', 'it', 'gu', 'th', 'kn',
    'am', 'ps', 'yo', 'my', 'pl', 'ml', 'or', 'uz', 'ms', 'uk',
    'ku', 'ig', 'ro', 'nl', 'km', 'si', 'kk', 'cs', 'el', 'hu',
    'sv', 'sr', 'bg', 'sq', 'da', 'fi', 'sk', 'hr', 'nb', 'ka',
    'bs', 'lt', 'sl', 'lv', 'et'
  ];
  var MOST_SPOKEN_LOCALE_RANKS = MOST_SPOKEN_LOCALE_ORDER.reduce(function (out, code, index) {
    out[code] = index;
    return out;
  }, {});

  function sortLocalesByMostSpoken(locales) {
    return locales.map(function (locale, index) {
      return { locale: locale, index: index };
    }).sort(function (a, b) {
      var rankA = Object.prototype.hasOwnProperty.call(MOST_SPOKEN_LOCALE_RANKS, a.locale.code)
        ? MOST_SPOKEN_LOCALE_RANKS[a.locale.code]
        : MOST_SPOKEN_LOCALE_ORDER.length + a.index;
      var rankB = Object.prototype.hasOwnProperty.call(MOST_SPOKEN_LOCALE_RANKS, b.locale.code)
        ? MOST_SPOKEN_LOCALE_RANKS[b.locale.code]
        : MOST_SPOKEN_LOCALE_ORDER.length + b.index;
      return rankA - rankB;
    }).map(function (entry) {
      return entry.locale;
    });
  }

  function normalizeSearchValue(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function getLanguageSearchText(locale) {
    var code = locale && locale.code ? locale.code : '';
    var codeWords = code.replace(/-/g, ' ');
    return normalizeSearchValue([
      code,
      codeWords,
      locale && locale.englishName,
      locale && locale.nativeName
    ].join(' '));
  }

  function renderList(listEl, locales, currentCode) {
    listEl.textContent = '';
    for (var i = 0; i < locales.length; i++) {
      var l = locales[i];
      var li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('data-code', l.code);
      li.setAttribute('data-english', l.englishName || '');
      li.setAttribute('data-native', l.nativeName || '');
      li.setAttribute('data-search', getLanguageSearchText(l));
      li.className = 'ropro-language-modal-option';
      if (l.code === currentCode) li.setAttribute('aria-current', 'true');
      var nameSpan = document.createElement('span');
      nameSpan.className = 'ropro-language-native';
      nameSpan.textContent = l.nativeName;
      li.appendChild(nameSpan);
      listEl.appendChild(li);
    }
  }

  function filter(listEl, query) {
    var q = normalizeSearchValue(query);
    var lis = listEl.querySelectorAll('li');
    for (var i = 0; i < lis.length; i++) {
      var li = lis[i];
      var searchText = li.getAttribute('data-search') || '';
      li.hidden = q !== '' && searchText.indexOf(q) === -1;
    }
  }

  function openModal() {
    var modal = document.getElementById('languagePickerModal');
    if (!modal) return;
    modal.removeAttribute('hidden');
    modal.setAttribute('aria-hidden', 'false');
    var input = document.getElementById('languagePickerSearch');
    if (input) {
      input.value = '';
      setTimeout(function () { input.focus(); }, 0);
    }
    var list = document.getElementById('languagePickerList');
    if (list) filter(list, '');
  }

  function closeModal() {
    var modal = document.getElementById('languagePickerModal');
    if (!modal) return;
    modal.setAttribute('hidden', '');
    modal.setAttribute('aria-hidden', 'true');
  }

  function updateCurrentLabel(locales, code) {
    var label = document.getElementById('languagePickerCurrentLabel');
    if (!label) return;
    for (var i = 0; i < locales.length; i++) {
      if (locales[i].code === code) {
        label.textContent = locales[i].nativeName;
        return;
      }
    }
    label.textContent = 'English';
  }

  async function init() {
    var button = document.getElementById('languagePickerButton');
    var modal = document.getElementById('languagePickerModal');
    var list = document.getElementById('languagePickerList');
    var search = document.getElementById('languagePickerSearch');
    if (!button || !modal || !list || !search) return;

    var manifest;
    try { manifest = await loadManifest(); }
    catch (e) { return;  }
    var locales = sortLocalesByMostSpoken(manifest.locales || []);
    if (!locales.length) return;

    if (window.I18n && window.I18n.ready) {
      try { await window.I18n.ready; } catch (_) {  }
    }
    var currentCode = (window.I18n && window.I18n.currentLanguage && window.I18n.currentLanguage()) || 'en';
    renderList(list, locales, currentCode);
    updateCurrentLabel(locales, currentCode);

    if (window.I18n && window.I18n.containers) {
      window.I18n.containers.register(modal);
    }

    button.addEventListener('click', function () { openModal(); });
    modal.addEventListener('click', function (ev) {
      var target = ev.target;
      if (target && target.matches && target.matches('[data-close-language-modal]')) closeModal();
    });
    search.addEventListener('input', function () { filter(list, search.value); });
    search.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeModal();
    });
    list.addEventListener('click', async function (ev) {
      var li = ev.target && ev.target.closest && ev.target.closest('li[data-code]');
      if (!li) return;
      var code = li.getAttribute('data-code');
      if (!code || !window.I18n || !window.I18n.setLanguage) return;
      await window.I18n.setLanguage(code);
      closeModal();
      updateCurrentLabel(locales, code);
      var entries = list.querySelectorAll('li');
      for (var i = 0; i < entries.length; i++) entries[i].removeAttribute('aria-current');
      li.setAttribute('aria-current', 'true');
      try {
        if (chrome && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ greeting: 'I18nLanguageChanged', code: code });
        }
      } catch (_) {  }
    });

    if (window.I18n && window.I18n.onChange) {
      window.I18n.onChange(function (info) {
        if (!info || !info.code) return;
        updateCurrentLabel(locales, info.code);
        var entries = list.querySelectorAll('li');
        for (var i = 0; i < entries.length; i++) {
          var e = entries[i];
          if (e.getAttribute('data-code') === info.code) e.setAttribute('aria-current', 'true');
          else e.removeAttribute('aria-current');
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
