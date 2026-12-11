/* Pulse Bridge — boot. */
(function () {
  'use strict';

  function boot() {
    Store.load();
    I18n.init();
    Render.skin = Store.data.skin || 'pulse';
    UI.init();
    Bridge.showBanner(false);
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
