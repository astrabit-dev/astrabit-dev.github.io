/* Arrow Dash — boot. */
(function () {
  'use strict';

  function boot() {
    try {
      Render.init(document.getElementById('board'));
      App.init();
      document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });
      document.addEventListener('keydown', () => Sound.unlock(), { once: true });
    } catch (e) {
      const el = document.getElementById('toast');
      if (el) {
        el.textContent = 'boot error: ' + e.message;
        el.classList.add('on');
      }
      throw e;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
