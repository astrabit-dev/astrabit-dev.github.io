/* i18n runtime: en-US default, one-touch KO/EN switch. */
(function (global) {
  'use strict';

  const I18N = (function () {
    const FALLBACK = 'en';
    let lang = FALLBACK;

    function table(l) {
      return (global.I18N_DATA && global.I18N_DATA[l]) || (global.I18N_DATA && global.I18N_DATA[FALLBACK]) || {};
    }

    function t(key, vars) {
      const tr = table(lang);
      let s = tr[key];
      if (s === undefined) s = table(FALLBACK)[key];
      if (s === undefined) {
        if (global.console) console.warn('missing i18n key:', key);
        s = key;
      }
      return U.format(s, vars);
    }

    function setLang(next, opts) {
      lang = next === 'ko' ? 'ko' : 'en';
      if (document && document.documentElement) document.documentElement.setAttribute('lang', lang);
      if (!opts || !opts.silent) U.emit('lang', lang);
      return t;
    }

    function getLang() { return lang; }

    function applyStatic(root) {
      U.$$('[data-i18n]', root || document).forEach((node) => {
        node.textContent = t(node.getAttribute('data-i18n'));
      });
      U.$$('[data-i18n-ph]', root || document).forEach((node) => {
        node.setAttribute('placeholder', t(node.getAttribute('data-i18n-ph')));
      });
    }

    return { t, setLang, getLang, applyStatic };
  })();

  global.I18N = I18N;
  global.t = I18N.t;
})(window);
