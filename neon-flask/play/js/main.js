/* Boot: language, audio, tab bar, first screen. */
(function () {
  'use strict';

  function boot() {
    I18n.set(Store.data.lang || 'en');
    I18n.apply();

    Sound.setSfx(Store.data.sound);
    Sound.setMusic(Store.data.music && Store.data.sound);

    Render.setSkin(Store.data.skin);

    U.$$('.tabbar button').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const action = btn.getAttribute('data-action');
        if (action === App && false) return;
        App.go(action === 'game' ? 'levels' : action);
      });
    });

    document.addEventListener('pointerdown', function firstTouch() {
      Sound.resume();
      if (Store.data.sound && Store.data.music) Sound.startMusic();
      document.removeEventListener('pointerdown', firstTouch);
    }, { once: true });

    App.go('home');

    U.on('coins', () => {
      const chip = document.querySelector('.screen.active .coin-chip');
      if (chip) chip.textContent = U.nfmt(Store.data.coins);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
