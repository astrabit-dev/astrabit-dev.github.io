/* Coral Tide — local progress store (localStorage only, no account, no network). */
(function (global) {
  'use strict';

  var KEY = 'coral-tide.save.v1';
  var DEFAULT = {
    v: 1,
    coins: 0,
    theme: 'reef',
    themes: ['reef'],
    sound: true,
    vibe: true,
    lang: 'en',
    boosters: { hint: 3, rim: 2, check: 2 },
    stages: {},
    daily: { lastDate: '', streak: 0, done: {} },
    attendance: { last: '', cycle: 0 },
    quests: { date: '', clear: 0, mark: 0, daily: 0, claimed: { clear: false, mark: false, daily: false } },
    awards: {},
    stats: { clears: 0, stars: 0, perfect: 0, marks: 0, noBooster: 0, atoll: 0, reef: 0, daily: 0, dailyStreak: 0 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var Store = {
    data: clone(DEFAULT),

    load: function () {
      try {
        var raw = global.localStorage.getItem(KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          var base = clone(DEFAULT);
          for (var k in base) if (parsed[k] !== undefined) base[k] = parsed[k];
          base.boosters = Object.assign(clone(DEFAULT.boosters), parsed.boosters || {});
          base.stats = Object.assign(clone(DEFAULT.stats), parsed.stats || {});
          base.quests = Object.assign(clone(DEFAULT.quests), parsed.quests || {});
          base.quests.claimed = Object.assign({ clear: false, mark: false, daily: false }, (parsed.quests || {}).claimed || {});
          base.daily = Object.assign(clone(DEFAULT.daily), parsed.daily || {});
          base.attendance = Object.assign(clone(DEFAULT.attendance), parsed.attendance || {});
          Store.data = base;
        }
      } catch (e) { Store.data = clone(DEFAULT); }
      Store.rollover();
      return Store.data;
    },

    save: function () {
      try { global.localStorage.setItem(KEY, JSON.stringify(Store.data)); } catch (e) { /* private mode */ }
    },

    reset: function () {
      Store.data = clone(DEFAULT);
      Store.save();
    },

    today: function () {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    },

    rollover: function () {
      var t = Store.today();
      if (Store.data.quests.date !== t) {
        Store.data.quests = { date: t, clear: 0, mark: 0, daily: 0, claimed: { clear: false, mark: false, daily: false } };
      }
    },

    stage: function (id) { return Store.data.stages[String(id)] || null; },

    stars: function () {
      var total = 0;
      for (var k in Store.data.stages) total += Store.data.stages[k].stars || 0;
      return total;
    },

    clearedCount: function () { return Object.keys(Store.data.stages).length; },

    isUnlocked: function (id) {
      if (id <= 1) return true;
      var prev = Store.stage(id - 1);
      return !!(prev && prev.stars > 0);
    },

    addCoins: function (n) { Store.data.coins += n; Store.save(); },
    spend: function (n) {
      if (Store.data.coins < n) return false;
      Store.data.coins -= n; Store.save(); return true;
    },

    booster: function (id) { return Store.data.boosters[id] || 0; },
    addBooster: function (id, n) { Store.data.boosters[id] = (Store.data.boosters[id] || 0) + n; Store.save(); },
    spendBooster: function (id) {
      if ((Store.data.boosters[id] || 0) <= 0) return false;
      Store.data.boosters[id]--;
      Store.save();
      return true;
    },

    addMark: function (n) {
      Store.data.stats.marks += n;
      Store.data.quests.mark += n;
      Store.save();
    },

    recordClear: function (id, stars, moves, kind, flags) {
      flags = flags || {};
      var s = Store.data.stages[String(id)] || { stars: 0, moves: 0 };
      var best = Math.max(s.stars || 0, stars);
      var first = !s.stars;
      Store.data.stages[String(id)] = { stars: best, moves: moves };
      Store.data.stats.clears++;
      Store.data.stats.stars = Store.stars();
      if (stars === 3) Store.data.stats.perfect++;
      if (flags.noBooster) Store.data.stats.noBooster++;
      if (flags.atoll) Store.data.stats.atoll++;
      if (flags.reef) Store.data.stats.reef++;
      if (kind === 'campaign') Store.data.quests.clear++;
      if (kind === 'daily') { Store.data.quests.daily = 1; Store.data.stats.daily++; }
      Store.save();
      return { first: first, best: best };
    },

    attend: function () {
      var t = Store.today();
      var a = Store.data.attendance;
      if (a.last === t) return null;
      var y = new Date(Date.now() - 86400000);
      var yk = y.getFullYear() + '-' + ('0' + (y.getMonth() + 1)).slice(-2) + '-' + ('0' + y.getDate()).slice(-2);
      a.cycle = a.last === yk ? (a.cycle + 1) % 7 : 0;
      a.last = t;
      var reward = (global.META && META.gifts ? META.gifts[a.cycle] : 50);
      Store.addCoins(reward);
      Store.save();
      return { day: a.cycle, reward: reward };
    },

    dailyStreak: function (dateKey) {
      var d = Store.data.daily;
      if (d.lastDate === dateKey) return d.streak;
      var y = new Date(Date.now() - 86400000);
      var yk = y.getFullYear() + '-' + ('0' + (y.getMonth() + 1)).slice(-2) + '-' + ('0' + y.getDate()).slice(-2);
      return d.lastDate === yk ? d.streak + 1 : 1;
    },

    markDaily: function (dateKey) {
      var d = Store.data.daily;
      if (d.lastDate === dateKey) return d.streak;
      d.streak = Store.dailyStreak(dateKey);
      d.lastDate = dateKey;
      d.done[dateKey] = 1;
      Store.data.stats.dailyStreak = Math.max(Store.data.stats.dailyStreak, d.streak);
      Store.save();
      return d.streak;
    },

    award: function (id) {
      var a = Store.data.awards;
      if (a[id]) return false;
      a[id] = Date.now();
      Store.save();
      return true;
    },

    hasAward: function (id) { return !!Store.data.awards[id]; }
  };

  global.Store = Store;
})(this);
