/* Prism Tangle — tiny i18n layer over the generated I18N table. */
(function (global) {
  'use strict';

  const SUPPORTED = ['en', 'ko'];

  const I18n = {
    lang: 'en',

    detect() {
      const saved = global.Store ? Store.data.settings.lang : '';
      if (saved && SUPPORTED.includes(saved)) return saved;
      const nav = (navigator.language || 'en').toLowerCase();
      return nav.startsWith('ko') ? 'ko' : 'en';
    },

    set(lang) {
      this.lang = SUPPORTED.includes(lang) ? lang : 'en';
      document.documentElement.lang = this.lang;
      if (global.Store) Store.setSetting('lang', this.lang);
      this.applyDom();
      return this.lang;
    },

    table() {
      return (global.I18N && global.I18N[this.lang]) || {};
    },

    t(key, vars) {
      const table = this.table();
      let s = table[key];
      if (s === undefined) s = (global.I18N && global.I18N.en[key]) || key;
      if (vars) {
        Object.keys(vars).forEach((k) => {
          s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
        });
      }
      return s;
    },

    applyDom(root) {
      const scope = root || document;
      scope.querySelectorAll('[data-i18n]').forEach((el) => {
        el.textContent = this.t(el.getAttribute('data-i18n'));
      });
      scope.querySelectorAll('[data-i18n-ph]').forEach((el) => {
        el.setAttribute('placeholder', this.t(el.getAttribute('data-i18n-ph')));
      });
    }
  };

  global.I18n = I18n;
})(window);
