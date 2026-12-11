/* Android bridge (ads, vibration, privacy) + haptics. No-ops in a plain browser. */
(function (global) {
  'use strict';

  const Bridge = (function () {
    let rewardedCallback = null;
    let privacyCallback = null;

    function native() { return global.NeonFlaskAndroid || null; }

    const api = {
      isApp() { return !!native(); },
      version() {
        const n = native();
        return n && n.getVersion ? n.getVersion() : META.GAME_VERSION + '-web';
      },
      vibrate(pattern) {
        const n = native();
        if (n && n.vibrate) {
          try {
            n.vibrate(typeof pattern === 'number' ? pattern : (pattern[0] || 10));
            return;
          } catch (e) { /* fall through */ }
        }
        if (global.navigator && navigator.vibrate) {
          try { navigator.vibrate(pattern); } catch (e) { /* ignore */ }
        }
      },
      setBannerVisible(visible) {
        const n = native();
        if (n && n.setBannerVisible) {
          try { n.setBannerVisible(!!visible); return true; } catch (e) { /* ignore */ }
        }
        return false;
      },
      showInterstitial() {
        const n = native();
        if (n && n.showInterstitial) {
          try { n.showInterstitial(); return true; } catch (e) { /* ignore */ }
        }
        return false;
      },
      showRewarded(cb) {
        const n = native();
        if (n && n.showRewarded) {
          rewardedCallback = cb || null;
          try { n.showRewarded(); return true; } catch (e) { /* fall through */ }
        }
        if (cb) cb(false);
        return false;
      },
      showPrivacyOptions(cb) {
        const n = native();
        if (n && n.showPrivacyOptions) {
          privacyCallback = cb || null;
          try { n.showPrivacyOptions(); return true; } catch (e) { /* fall through */ }
        }
        if (cb) cb(false);
        return false;
      },
      // called from the Android side
      onRewarded(granted) {
        const cb = rewardedCallback;
        rewardedCallback = null;
        if (cb) cb(!!granted);
      },
      onPrivacyOptionsClosed() {
        const cb = privacyCallback;
        privacyCallback = null;
        if (cb) cb(true);
      },
      onBackPressed() {
        if (global.App && global.App.handleBack) return global.App.handleBack() ? 'true' : 'false';
        return 'false';
      }
    };

    global.NeonFlask = api;
    return api;
  })();

  const Haptics = {
    tap() { if (Store.data.haptics) Bridge.vibrate(8); },
    pour() { if (Store.data.haptics) Bridge.vibrate(12); },
    complete() { if (Store.data.haptics) Bridge.vibrate([14, 26, 14]); },
    error() { if (Store.data.haptics) Bridge.vibrate([20, 30, 20]); },
    win() { if (Store.data.haptics) Bridge.vibrate([16, 40, 16, 40, 30]); }
  };

  global.Bridge = Bridge;
  global.Haptics = Haptics;
})(window);
