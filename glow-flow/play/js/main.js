/* Glow Flow — boot. */
(function () {
  'use strict';

  function boot() {
    Store.load();
    I18n.init();
    Render.theme = Store.data.theme || 'neon';
    UI.init();
    Bridge.showBanner(false);
    /* keep the top bar fresh when returning to the app */
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        Store.rollDay();
        UI.syncTop();
        UI.renderHome();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
