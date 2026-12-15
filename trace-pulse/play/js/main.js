/* Trace Pulse — boot.
   The home screen is static markup, so it is painted by the browser before any
   of this runs; everything that can be postponed is postponed so the first
   frame never waits on script work (a launch that paints late leaves Android's
   splash window up, which reads as "the app does not open"). */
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

      // Audio may only start after a real gesture on Android WebView.
      document.addEventListener('pointerdown', startAudio, { once: true });
      document.addEventListener('keydown', startAudio, { once: true });

      // Screens that are not on the first view are built once it is painted.
      nextFrame(function () {
        nextFrame(function () {
          try {
            UI.initDeferred();
          } catch (e) { fail(e); }
        });
      });
    } catch (e) {
      fail(e);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
