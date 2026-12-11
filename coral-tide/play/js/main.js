/* Coral Tide — boot. */
(function () {
  'use strict';
  function boot() {
    try {
      App.init();
      document.addEventListener('pointerdown', function () { Sound.unlock(); }, { once: true });
      document.addEventListener('keydown', function () { Sound.unlock(); }, { once: true });
    } catch (e) {
      var el = document.getElementById('toast');
      if (el) { el.textContent = 'boot error: ' + e.message; el.classList.add('on'); }
      throw e;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
