/* Beacon Grid — persistent state (localStorage only; the app never calls out). */
(function (global) {
  'use strict';

  var KEY = 'beacongrid.v1';

  function pad(n) { return ('0' + n).slice(-2); }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function dayNumber() {
    var d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }
  function yesterday() {
    var y = new Date(Date.now() - 86400000);
    return y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
  }

  function fresh() {
    return {
      v: 1,
      coins: 120,
      skin: 'harbor',
      skins: ['harbor'],
      progress: {},
      daily: { lastDate: '', streak: 0, solvedDates: [] },
      quests: { date: today(), clear: 0, beacons: 0, stars: 0, daily: 0, claimed: [] },
      boosters: { hint: 3, check: 2, autoX: 2 },
      awards: {},
      stats: {
        clears: 0, stars: 0, beacons: 0, glass: 0, perfect: 0, hintless: 0,
        dailySolved: 0, bestCombo: 0, maxStage: 1
      },
      attendance: { lastDate: '', day: 0, streak: 0 },
      settings: { lang: '', sound: true, music: true, vibe: true },
      tutorial: false
    };
  }

  function merge(base, saved) {
    if (saved === undefined || saved === null) return base;
    if (base === null || typeof base !== 'object' || Array.isArray(base)) return saved;
    var out = {};
    Object.keys(base).forEach(function (k) {
      out[k] = Object.prototype.hasOwnProperty.call(saved, k) ? merge(base[k], saved[k]) : base[k];
    });
    Object.keys(saved).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = saved[k];
    });
    return out;
  }

  var Store = {
    data: fresh(),

    load: function () {
      var raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
      if (raw) {
        try { this.data = merge(fresh(), JSON.parse(raw)); } catch (e) { this.data = fresh(); }
      } else {
        this.data = fresh();
      }
      this.rollDay();
      return this;
    },

    save: function () {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
      return this;
    },

    rollDay: function () {
      var d = today();
      var q = this.data.quests;
      if (!q || q.date !== d) this.data.quests = { date: d, clear: 0, beacons: 0, stars: 0, daily: 0, claimed: [] };
      if (!this.data.quests.claimed) this.data.quests.claimed = [];
      return this.data.quests;
    },

    addCoins: function (n) { this.data.coins = Math.max(0, this.data.coins + n); this.save(); return this.data.coins; },
    spend: function (n) { if (this.data.coins < n) return false; this.data.coins -= n; this.save(); return true; },

    booster: function (k) { return this.data.boosters[k] || 0; },
    addBooster: function (k, n) {
      this.data.boosters[k] = Math.max(0, (this.data.boosters[k] || 0) + n);
      this.save();
      return this.data.boosters[k];
    },
    useBooster: function (k) {
      if ((this.data.boosters[k] || 0) <= 0) return false;
      this.data.boosters[k]--;
      this.save();
      return true;
    },

    stage: function (id, daily) { return this.data.progress[(daily ? 'd' : 'c') + String(id)] || null; },

    recordClear: function (id, stars, timeTaken, daily, hintsUsed) {
      var k = (daily ? 'd' : 'c') + String(id);
      var cur = this.data.progress[k] || { stars: 0, best: null, clears: 0, hints: 0 };
      this.data.progress[k] = {
        stars: Math.max(cur.stars, stars),
        best: cur.best === null || cur.best === undefined || timeTaken < cur.best ? timeTaken : cur.best,
        clears: (cur.clears || 0) + 1,
        hints: (cur.hints || 0) + (hintsUsed || 0)
      };
      if (!daily) this.data.stats.maxStage = Math.max(this.data.stats.maxStage || 1, Math.min(180, id + 1));
      this.save();
      return this.data.progress[k];
    },

    addStat: function (k, n) {
      this.data.stats[k] = (this.data.stats[k] || 0) + (n || 1);
      this.save();
      return this.data.stats[k];
    },

    clearedCount: function () {
      var p = this.data.progress, n = 0;
      for (var id = 1; id <= 180; id++) if (p['c' + id]) n++;
      return n;
    },
    starsTotal: function () {
      var p = this.data.progress;
      return Object.keys(p).reduce(function (a, k) { return a + (p[k].stars || 0); }, 0);
    },
    dailyCount: function () {
      var p = this.data.progress, n = 0;
      for (var k in p) if (k.charAt(0) === 'd' && p[k]) n++;
      return n;
    },
    isUnlocked: function (id) {
      if (id === 1) return true;
      if (this.data.progress['c' + id]) return true;
      return !!this.data.progress['c' + (id - 1)];
    },

    dailyIndex: function () { return dayNumber() % 30; },
    dailySolvedToday: function () { return this.data.daily.lastDate === today(); },
    solveDaily: function () {
      var d = this.data.daily, t = today();
      if (d.lastDate === t) return { already: true, streak: d.streak };
      d.streak = d.lastDate === yesterday() ? d.streak + 1 : 1;
      d.lastDate = t;
      d.solvedDates = (d.solvedDates || []).concat([t]).slice(-60);
      this.save();
      return { already: false, streak: d.streak };
    },

    noteQuest: function (kind, n) {
      var q = this.rollDay();
      if (kind === 'clear') q.clear += n || 1;
      if (kind === 'beacons') q.beacons += n || 1;
      if (kind === 'stars') q.stars += n || 1;
      if (kind === 'daily') q.daily = 1;
      this.save();
    },
    claimQuest: function (id) {
      var q = this.rollDay();
      if (q.claimed.indexOf(id) >= 0) return false;
      q.claimed.push(id);
      this.save();
      return true;
    },

    ownSkin: function (id) { return this.data.skins.indexOf(id) >= 0; },
    buySkin: function (id, price) {
      if (this.ownSkin(id)) return false;
      if (!this.spend(price)) return false;
      this.data.skins.push(id);
      this.data.skin = id;
      this.save();
      return true;
    },
    equipSkin: function (id) {
      if (!this.ownSkin(id)) return false;
      this.data.skin = id;
      this.save();
      return true;
    },

    unlockAward: function (id) {
      if (this.data.awards[id]) return false;
      this.data.awards[id] = today();
      this.save();
      return true;
    },

    attendanceDay: function () {
      var a = this.data.attendance, t = today();
      if (a.lastDate === t) return a.day || 1;
      if (!a.lastDate) return 1;
      return a.lastDate === yesterday() ? ((a.day || 0) % 7) + 1 : 1;
    },
    claimAttendance: function () {
      var a = this.data.attendance, t = today();
      if (a.lastDate === t) return null;
      var y = yesterday();
      a.streak = a.lastDate === y ? (a.streak || 0) + 1 : 1;
      a.day = a.lastDate === y ? ((a.day || 0) % 7) + 1 : 1;
      a.lastDate = t;
      this.save();
      return a.day;
    },

    setSetting: function (k, v) { this.data.settings[k] = v; this.save(); },

    reset: function () {
      var lang = this.data.settings.lang;
      this.data = fresh();
      this.data.settings.lang = lang;
      this.save();
    }
  };

  global.Store = Store;
})(window);
