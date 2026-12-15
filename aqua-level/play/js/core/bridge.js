/* Aqua Level — Android bridge (ads, privacy, back button).
   In a plain browser every call is a harmless no-op, so the same build runs
   from file:// during QA. */
(function (global) {
  'use strict';

  var NATIVE = global.AquaLevelAndroid || null;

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
      window.open('https://astrabit-dev.github.io/aqua-level/privacy.html', '_blank');
    }
  };

  global.Bridge = Bridge;

  global.AquaLevel = {
    onRewarded: function (granted) { if (global.UI && UI.onRewarded) UI.onRewarded(!!granted); },
    onPrivacyOptionsClosed: function () { if (global.UI && UI.onPrivacyClosed) UI.onPrivacyClosed(); },
    onBackPressed: function () { if (global.UI && UI.onBack) return UI.onBack(); return false; },

    /* QA harness hooks: drive a real board from the outside */
    startStage: function (id, daily) { return UI.startStage(id, !!daily); },
    tapCell: function (i) { return Game.apply(i); },
    setMode: function (m) { return Game.setMode(m); },
    stageInfo: function (id, daily) {
      var s = Rules.get(id, daily);
      if (!s) return null;
      var p = Rules.parse(s);
      return { size: s.size, comps: p.comps.length, tanks: s.map, par: s.par,
               valves: (s.valves || []).length, water: Rules.waterTotal(s) };
    },
    solution: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? Rules.solutionClicks(s) : null;
    },
    trace: function (id, daily) {
      var s = Rules.get(id, daily);
      return s ? Rules.traceOf(s) : null;
    },
    waterState: function () {
      var out = {}, k;
      for (k in Game.state.water) if (Object.prototype.hasOwnProperty.call(Game.state.water, k)) out[k] = 1;
      return out;
    },
    markState: function () {
      var out = {}, k;
      for (k in Game.state.mark) if (Object.prototype.hasOwnProperty.call(Game.state.mark, k)) out[k] = 1;
      return out;
    },
    solvedCheck: function () {
      return Game.state.p ? Rules.solved(Game.state.stage, Game.state.water) : false;
    },
    audit: function () {
      var a = Game.state.audit || { rowOver: [], colOver: [], floating: [], clash: [], partial: [] };
      return {
        rowOver: a.rowOver.length, colOver: a.colOver.length, floating: a.floating.length,
        clash: a.clash.length, partial: a.partial.length
      };
    }
  };
})(window);
