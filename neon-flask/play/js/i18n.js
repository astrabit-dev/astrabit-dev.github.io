/* Translation helper. Strings live in js/data/i18n.js (generated from i18n/*.json). */
(function (global) {
  'use strict';

  let lang = 'en';

  function set(id) {
    if (!global.I18N_DATA || !global.I18N_DATA[id]) id = 'en';
    lang = id;
  }

  function t(key, vars) {
    const table = (global.I18N_DATA && global.I18N_DATA[lang]) || {};
    const fallback = (global.I18N_DATA && global.I18N_DATA.en) || {};
    let s = table[key];
    if (s === undefined) s = fallback[key];
    if (s === undefined) {
      console.warn('missing i18n key', key);
      return key;
    }
    return U.format(s, vars);
  }

  function apply(root) {
    U.$$('[data-i18n]', root || document).forEach((node) => {
      node.textContent = t(node.getAttribute('data-i18n'));
    });
    U.$$('[data-i18n-label]', root || document).forEach((node) => {
      node.setAttribute('aria-label', t(node.getAttribute('data-i18n-label')));
    });
  }

  global.I18n = {
    set,
    get lang() { return lang; },
    t,
    apply,
    list: () => ['en', 'ko']
  };
  global.t = t;
})(window);
