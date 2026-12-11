/* Mine Grid — Android bridge (ads, privacy, back button).
   Falls back to no-ops in a plain browser so the web build stays standalone. */
(function (global) {
  'use strict';

  var NATIVE = global.MineGridAndroid || null;

  var Bridge = {
    isNative: !!NATIVE,

    version: function () {
      try { if (NATIVE && NATIVE.getVersion) return NATIVE.getVersion(); } catch (e) { /* ignore */ }
      return '1.0.0';
    },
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
      setTimeout(function () { if (global.UI && UI.onRewarded) UI.onRewarded(true); }, 320);
      return true;
    },
    privacyOptions: function () {
      try { if (NATIVE && NATIVE.showPrivacyOptions) NATIVE.showPrivacyOptions(); } catch (e) { /* ignore */ }
    },
    openPrivacyPolicy: function () {
      try {
        if (NATIVE && NATIVE.openPrivacyPolicy) { NATIVE.openPrivacyPolicy(); return; }
      } catch (e) { /* ignore */ }
      window.open('https://astrabit-dev.github.io/mine-grid/privacy.html', '_blank');
    },
    onBack: function () {
      if (global.MineGrid && MineGrid.onBackPressed) return MineGrid.onBackPressed();
      return false;
    }
  };

  global.Bridge = Bridge;

  global.MineGrid = {
    onRewarded: function (granted) { if (global.UI && UI.onRewarded) UI.onRewarded(!!granted); },
    onPrivacyOptionsClosed: function () { if (global.UI && UI.onPrivacyClosed) UI.onPrivacyClosed(); },
    onBackPressed: function () { if (global.UI && UI.onBack) return UI.onBack(); return false; },
    /* QA harness hooks: drive the real board without a finger */
    mineLayout: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? Rules.board(s).sol : null;
    },
    stageInfo: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? { size: s.size, mines: s.mines, dbl: s.dbl, open: s.open } : null;
    },
    startStage: function (id, daily) { return UI.startStage(id, !!daily); },
    tapTile: function (i) { return Game.tap(i); },
    prove: function (id, daily) {
      var s = Rules.get(id, daily);
      if (!s) return null;
      var b = Rules.board(s);
      var opened = new Array(b.n).fill(false);
      (s.open || []).forEach(function (i) { opened[i] = true; });
      return Rules.deduce(s, opened).length;
    }
  };
})(window);
