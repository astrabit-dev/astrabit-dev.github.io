/* Prism Tangle — the single bridge between the game and the Android shell. */
(function (global) {
  'use strict';

  const native = global.PrismTangleAndroid || null;
  const calls = [];

  const Bridge = {
    native,
    available: !!native,
    calls,

    vibrate(ms) {
      calls.push(['vibrate', ms]);
      if (!native) return;
      try {
        if (!Store.data.settings.vibe) return;
        const value = Array.isArray(ms) ? ms[1] || 20 : ms;
        native.vibrate(value);
      } catch (e) { /* ignore */ }
    },

    version() {
      if (!native || !native.getVersion) return '1.0.0-web';
      try { return native.getVersion(); } catch (e) { return '1.0.0'; }
    },

    showBanner(visible) {
      calls.push(['banner', visible]);
      if (!native || !native.setBannerVisible) return;
      try { native.setBannerVisible(!!visible); } catch (e) { /* ignore */ }
    },

    interstitial() {
      calls.push(['interstitial']);
      if (!native || !native.showInterstitial) return false;
      try { native.showInterstitial(); return true; } catch (e) { return false; }
    },

    rewarded() {
      calls.push(['rewarded']);
      if (!native || !native.showRewarded) {
        // web preview: no ad network, grant after a beat so QA can exercise the path
        setTimeout(() => Bridge.onRewarded(true), 250);
        return true;
      }
      try { native.showRewarded(); } catch (e) { Bridge.onRewarded(false); }
      return true;
    },

    privacyOptions() {
      calls.push(['privacyOptions']);
      if (!native || !native.showPrivacyOptions) return false;
      try { native.showPrivacyOptions(); return true; } catch (e) { return false; }
    },

    exit() {
      calls.push(['exit']);
      if (native && native.exitApp) {
        try { native.exitApp(); } catch (e) { /* ignore */ }
      }
    },

    onRewarded(granted) {
      if (global.App && App.onRewarded) App.onRewarded(!!granted);
    },

    onPrivacyOptionsClosed() {
      if (global.App && App.onPrivacyClosed) App.onPrivacyClosed();
    }
  };

  global.Bridge = Bridge;

  /* The Android shell calls back into window.PrismTangle. */
  global.PrismTangle = {
    onRewarded(granted) { Bridge.onRewarded(granted); },
    onPrivacyOptionsClosed() { Bridge.onPrivacyOptionsClosed(); },
    onBackPressed() {
      if (global.App && App.onBack) return App.onBack() ? 'true' : 'false';
      return 'false';
    },
    stopMusic() { global.Sound && Sound.stopMusicNow(); }
  };
})(window);
