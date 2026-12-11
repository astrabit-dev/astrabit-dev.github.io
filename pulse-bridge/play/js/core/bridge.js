/* Pulse Bridge — Android bridge (ads, privacy, back button).
   No-ops in a plain browser so the web build stays standalone. */
(function (global) {
  'use strict';

  var NATIVE = global.PulseBridgeAndroid || null;

  var Bridge = {
    isNative: !!NATIVE,

    showBanner: function (on) {
      try { if (NATIVE && NATIVE.setBannerVisible) NATIVE.setBannerVisible(!!on); } catch (e) { /* ignore */ }
    },
    interstitial: function () {
      try { if (NATIVE && NATIVE.showInterstitial) NATIVE.showInterstitial(); } catch (e) { /* ignore */ }
    },
    rewarded: function () {
      if (NATIVE && NATIVE.showRewarded) {
        try { NATIVE.showRewarded(); return true; } catch (e) { return false; }
      }
      setTimeout(function () {
        if (global.UI && UI.onRewarded) UI.onRewarded(true);
      }, 320);
      return true;
    },
    privacyOptions: function () {
      try { if (NATIVE && NATIVE.showPrivacyOptions) NATIVE.showPrivacyOptions(); } catch (e) { /* ignore */ }
    },
    openPrivacyPolicy: function () {
      try {
        if (NATIVE && NATIVE.openPrivacyPolicy) { NATIVE.openPrivacyPolicy(); return; }
      } catch (e) { /* ignore */ }
      window.open('https://astrabit-dev.github.io/pulse-bridge/privacy.html', '_blank');
    },
    onBack: function () {
      if (global.PB && PB.onBackPressed) return PB.onBackPressed();
      return false;
    }
  };

  global.Bridge = Bridge;

  global.PB = {
    onRewarded: function (granted) {
      if (global.UI && UI.onRewarded) UI.onRewarded(!!granted);
    },
    onPrivacyOptionsClosed: function () {
      if (global.UI && UI.onPrivacyClosed) UI.onPrivacyClosed();
    },
    onBackPressed: function () {
      if (global.UI && UI.onBack) return UI.onBack();
      return false;
    },
    /* lets the QA harness read the recorded solution for a board */
    replaySolution: function (id, daily) {
      var list = daily ? global.PB_STAGES.daily : global.PB_STAGES.stages;
      var stage = list.filter(function (s) { return s.id === id; })[0];
      return stage ? stage.sol : null;
    }
  };
})(window);
