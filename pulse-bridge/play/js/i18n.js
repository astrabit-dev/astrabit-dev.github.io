/* Pulse Bridge — bilingual strings (en-US default, Korean in-app). */
(function (global) {
  'use strict';

  var DICT = global.PB_I18N || { en: {}, ko: {} };
  var AVAILABLE = Object.keys(DICT);
  var lang = 'en';

  function detect() {
    var saved = Store.data.settings.lang;
    if (saved && DICT[saved]) return saved;
    var nav = (navigator.language || 'en').toLowerCase();
    return nav.indexOf('ko') === 0 ? 'ko' : 'en';
  }

  function t(key, vars) {
    var table = DICT[lang] || DICT.en || {};
    var s = table[key];
    if (s === undefined) s = (DICT.en || {})[key];
    if (s === undefined) return key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return s;
  }

  function apply(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      var attr = nodes[i].getAttribute('data-i18n-attr');
      if (attr) nodes[i].setAttribute(attr, t(key));
      else nodes[i].textContent = t(key);
    }
    document.documentElement.lang = lang;
  }

  var I18n = {
    t: t,
    apply: apply,
    get lang() { return lang; },
    setLang: function (l) {
      if (!DICT[l]) return;
      lang = l;
      Store.setSetting('lang', l);
      apply();
      if (global.UI && UI.refreshText) UI.refreshText();
    },
    init: function () {
      lang = detect();
      apply();
      return lang;
    },
    languages: AVAILABLE
  };

  global.I18n = I18n;
  global.t = t;
})(window);
