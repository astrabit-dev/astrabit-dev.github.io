/* Beacon Grid — i18n runtime (en-US default, ko-KR second). */
(function (global) {
  'use strict';

  var DICT = global.BG_I18N || { en: {}, ko: {} };
  var I18n = { lang: 'en' };

  function deviceLang() {
    var l = (navigator.language || 'en').toLowerCase();
    return l.indexOf('ko') === 0 ? 'ko' : 'en';
  }

  I18n.init = function () {
    var saved = Store.data.settings && Store.data.settings.lang;
    I18n.lang = saved === 'ko' || saved === 'en' ? saved : deviceLang();
    Store.data.settings.lang = I18n.lang;
    I18n.apply();
  };

  I18n.setLang = function (lang) {
    I18n.lang = lang === 'ko' ? 'ko' : 'en';
    Store.data.settings.lang = I18n.lang;
    Store.save();
    I18n.apply();
  };

  I18n.apply = function () {
    document.documentElement.lang = I18n.lang;
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      var val = t(key);
      if (val && val !== key) nodes[i].textContent = val;
    }
  };

  function t(key, params) {
    var d = DICT[I18n.lang] || DICT.en || {};
    var s = d[key];
    if (s === undefined) s = (DICT.en || {})[key];
    if (s === undefined) return key;
    if (params) {
      Object.keys(params).forEach(function (k) {
        s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(params[k]));
      });
    }
    return s;
  }

  global.I18n = I18n;
  global.t = t;
})(window);
