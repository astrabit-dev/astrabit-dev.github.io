/* Coral Tide — Android bridge. Everything degrades to a no-op in a plain browser. */
(function (global) {
  'use strict';

  function host() { return global.CoralAndroid || null; }

  var Coral = {
    isAndroid: function () { return !!host(); },

    vibrate: function (ms) {
      if (global.Store && !Store.data.vibe) return;
      var h = host();
      if (h && h.vibrate) { try { h.vibrate(ms || 12); } catch (e) {} return; }
      if (global.navigator && navigator.vibrate) { try { navigator.vibrate(ms || 12); } catch (e) {} }
    },

    version: function () {
      var h = host();
      if (h && h.getVersion) { try { return h.getVersion(); } catch (e) {} }
      return '1.0.0';
    },

    banner: function (visible) {
      var h = host();
      if (h && h.setBannerVisible) { try { h.setBannerVisible(!!visible); } catch (e) {} }
    },

    interstitial: function () {
      var h = host();
      if (h && h.showInterstitial) { try { h.showInterstitial(); } catch (e) {} }
    },

    rewarded: function () {
      var h = host();
      if (h && h.showRewarded) { try { h.showRewarded(); } catch (e) {} return true; }
      return false;
    },

    privacyOptions: function () {
      var h = host();
      if (h && h.showPrivacyOptions) { try { h.showPrivacyOptions(); } catch (e) {} return true; }
      return false;
    },

    /* Android back button: true = consumed inside the web app. */
    onBackPressed: function () {
      if (global.App && App.onBack) return App.onBack() ? 'true' : 'false';
      return 'false';
    },

    onRewarded: function (granted) {
      if (global.App && App.onRewarded) App.onRewarded(!!granted);
    },

    onPrivacyOptionsClosed: function () {
      if (global.App && App.toast) App.toast('');
    }
  };

  global.Coral = Coral;
})(this);
