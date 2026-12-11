/* Mine Grid — boot.
   The home screen is static markup, so the browser paints it before this runs;
   everything that can be postponed is postponed so the first frame never waits
   on script work (a late first paint keeps Android's splash window up and the
   app reads as "does not open"). */
(function () {
  'use strict';

  var nextFrame = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };

  function fail(e) {
    if (window.console && console.error) console.error('boot failed', e);
    var el = document.getElementById('toast');
    if (el) { el.textContent = 'boot error: ' + (e && e.message ? e.message : e); el.classList.add('on'); }
  }

  function startAudio() {
    try {
      Sound.unlock();
      if (Store.data.settings && Store.data.settings.music !== false) Sound.startMusic();
    } catch (e) { /* audio is optional */ }
  }

  function boot() {
    try {
      Store.load();
      I18n.init();
      UI.init();
      Bridge.showBanner(false);

      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) {
          Store.rollDay();
          UI.syncTop();
          UI.renderHome();
        }
      });

      document.addEventListener('pointerdown', startAudio, { once: true });
      document.addEventListener('keydown', startAudio, { once: true });

      nextFrame(function () {
        nextFrame(function () {
          try { UI.initDeferred(); } catch (e) { fail(e); }
        });
      });
    } catch (e) {
      fail(e);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
