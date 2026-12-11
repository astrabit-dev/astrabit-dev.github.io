/* Haptics + Android bridge (ads, privacy options, vibration). Works as a no-op in a plain browser. */
(function (global) {
  'use strict';

  const Bridge = (function () {
    let rewardedCallback = null;
    let privacyCallback = null;

    function native() {
      return global.RingUnlockAndroid || null;
    }

    const api = {
      isApp() { return !!native(); },
      version() {
        const n = native();
        return n && n.getVersion ? n.getVersion() : META.GAME_VERSION + '-web';
      },
      vibrate(ms) {
        const n = native();
        if (n && n.vibrate) {
          try { n.vibrate(ms); return; } catch (e) { /* fall through */ }
        }
        if (global.navigator && navigator.vibrate) {
          try { navigator.vibrate(ms); } catch (e) { /* ignore */ }
        }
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
      showRewarded(cb) {
        const n = native();
        if (n && n.showRewarded) {
          rewardedCallback = cb || null;
          try { n.showRewarded(); return true; } catch (e) { /* fall through */ }
        }
        if (cb) cb(false);
        return false;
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
      // called from Android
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
      // Return "true" when the web app consumed the back press, "false" to let
      // Android close the app. Called synchronously from the native side.
      onBackPressed() {
        if (global.App && global.App.handleBack) return global.App.handleBack() ? 'true' : 'false';
        return 'false';
      }
    };

    global.RingUnlock = api;
    return api;
  })();

  const Haptics = {
    tap() { if (Store.data.haptics) Bridge.vibrate(8); },
    exit(combo) { if (Store.data.haptics) Bridge.vibrate(combo > 4 ? [12, 20, 12] : 12); },
    error() { if (Store.data.haptics) Bridge.vibrate([18, 34, 18]); },
    win() { if (Store.data.haptics) Bridge.vibrate([16, 44, 16, 44, 28]); }
  };

  global.Bridge = Bridge;
  global.Haptics = Haptics;
})(window);
