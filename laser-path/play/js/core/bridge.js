/* Laser Path — Android bridge (ads, privacy, back button).
   In a plain browser every call is a harmless no-op, so the same build runs
   from file:// during QA. */
(function (global) {
  'use strict';

  var NATIVE = global.LaserPathAndroid || null;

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
      window.open('https://astrabit-dev.github.io/laser-path/privacy.html', '_blank');
    }
  };

  global.Bridge = Bridge;

  global.LaserPath = {
    onRewarded: function (granted) { if (global.UI && UI.onRewarded) UI.onRewarded(!!granted); },
    onPrivacyOptionsClosed: function () { if (global.UI && UI.onPrivacyClosed) UI.onPrivacyClosed(); },
    onBackPressed: function () { if (global.UI && UI.onBack) return UI.onBack(); return false; },

    /* QA harness hooks: drive a real board from the outside */
    startStage: function (id, daily) { return UI.startStage(id, !!daily); },
    tapCell: function (i) { return Game.tap(i); },
    stageInfo: function (id, daily) {
      var s = Rules.get(id, daily);
      if (!s) return null;
      var p = Rules.parse(s);
      return { size: s.size, slots: p.slots.length, crystals: p.crystals.length, par: s.par };
    },
    solution: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? Rules.solutionCells(s) : null;
    },
    trace: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? Rules.traceOf(s) : null;
    },
    slotState: function () {
      var out = {};
      for (var k in Game.state.state) if (Object.prototype.hasOwnProperty.call(Game.state.state, k)) out[k] = Game.state.state[k];
      return out;
    },
    solvedCheck: function () {
      return Game.state.p ? Rules.solved(Game.state.stage, Game.state.state) : false;
    },
    beamReport: function () {
      var r = Game.state.res || { visited: {}, lit: {}, openAt: -1 };
      return {
        openAt: r.openAt,
        visited: Object.keys(r.visited || {}).length,
        lit: Object.keys(r.lit || {}).length,
        beams: (r.beams || []).length
      };
    }
  };
})(window);
