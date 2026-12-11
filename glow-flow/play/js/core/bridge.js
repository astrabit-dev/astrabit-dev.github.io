/* Glow Flow — Android bridge (ads, privacy, back button).
   Falls back to no-ops in a plain browser so the web build stays standalone. */
(function (global) {
  'use strict';

  const NATIVE = global.GlowFlowAndroid || null;

  const Bridge = {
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
      /* browser preview: grant immediately so the flow is testable */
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
      window.open('https://astrabit-dev.github.io/glow-flow/privacy.html', '_blank');
    },
    onBack: function () {
      if (global.GlowFlow && GlowFlow.onBackPressed) return GlowFlow.onBackPressed();
      return false;
    }
  };

  global.Bridge = Bridge;

  /* called from Kotlin */
  global.GlowFlow = {
    onRewarded: function (granted) {
      if (global.UI && UI.onRewarded) UI.onRewarded(!!granted);
    },
    onPrivacyOptionsClosed: function () {
      if (global.UI && UI.onPrivacyClosed) UI.onPrivacyClosed();
    },
    onBackPressed: function () {
      if (global.UI && UI.onBack) return UI.onBack();
      return false;
    }
  };
})(window);
