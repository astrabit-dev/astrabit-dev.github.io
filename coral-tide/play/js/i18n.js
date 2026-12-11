/* Coral Tide — i18n lookup. */
(function (global) {
  'use strict';

  function t(key, vars) {
    var lang = (global.Store && Store.data && Store.data.lang) || 'en';
    var table = (global.I18N && I18N[lang]) || (global.I18N && I18N.en) || {};
    var s = table[key];
    if (s === undefined) s = (global.I18N && I18N.en && I18N.en[key]);
    if (s === undefined) return key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return s;
  }

  function apply(root) {
    var nodes = (root || document).querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      var vars = nodes[i].getAttribute('data-i18n-vars');
      nodes[i].textContent = vars ? t(key, JSON.parse(vars)) : t(key);
    }
    var ph = (root || document).querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < ph.length; j++) {
      ph[j].setAttribute('placeholder', t(ph[j].getAttribute('data-i18n-ph')));
    }
  }

  global.t = t;
  global.applyI18n = apply;
})(this);
