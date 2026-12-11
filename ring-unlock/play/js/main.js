/* Boot: audio unlock, first paint. */
(function () {
  'use strict';

  function boot() {
    try {
      App.init();
    } catch (e) {
      console.error('boot failed', e);
      const app = document.getElementById('app');
      if (app) {
        app.innerHTML = '<div style="padding:24px;color:#fca5a5;font:14px/1.5 sans-serif">' +
          'Startup error: ' + String(e && e.message) + '</div>';
      }
    }
    const unlock = () => {
      Sound.resume();
      if (Store.data.music) Sound.startMusic();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
