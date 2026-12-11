/* Glow Flow — bilingual strings (en-US default, Korean in-app). */
(function (global) {
  'use strict';

  const DICT = global.GF_I18N || { en: {}, ko: {} };
  const AVAILABLE = Object.keys(DICT);
  let lang = 'en';

  function detect() {
    const saved = Store.data.settings.lang;
    if (saved && DICT[saved]) return saved;
    const nav = (navigator.language || 'en').toLowerCase();
    return nav.indexOf('ko') === 0 ? 'ko' : 'en';
  }

  function t(key, vars) {
    const table = DICT[lang] || DICT.en || {};
    let s = table[key];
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
    const scope = root || document;
    const nodes = scope.querySelectorAll('[data-i18n]');
    for (let i = 0; i < nodes.length; i++) {
      const key = nodes[i].getAttribute('data-i18n');
      const attr = nodes[i].getAttribute('data-i18n-attr');
      if (attr) nodes[i].setAttribute(attr, t(key));
      else nodes[i].textContent = t(key);
    }
    document.documentElement.lang = lang;
  }

  const I18n = {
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
