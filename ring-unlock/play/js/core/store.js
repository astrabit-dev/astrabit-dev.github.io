/* Save state: coins, progress, boosters, streak, quests, awards, skins. localStorage only. */
(function (global) {
  'use strict';

  const KEY = 'ringunlock.save.v1';
  const DEFAULT = () => ({
    v: 1,
    coins: 0,
    lang: 'en',
    sound: true,
    music: true,
    haptics: true,
    skin: 'orbit',
    skins: ['orbit'],
    progress: {},
    boosters: Object.assign({}, META.BOOSTER_START),
    stats: {
      levels: 0, perfect: 0, taps: 0, bestCombo: 0, fever: 0, dailyCleared: 0,
      streakBest: 0, boostersUsed: 0, skins: 1, coinsEarned: 0,
      todayLevels: 0, todayTaps: 0, todayPerfect: 0, todayCombo: 0,
      todayDaily: 0, todayBoosters: 0, todayKey: ''
    },
    streak: { count: 0, last: '', claimed: [] },
    quests: { day: '', items: [] },
    awards: [],
    daily: { key: '', cleared: {} }
  });

  const Store = (function () {
    const data = Object.assign(DEFAULT(), load());

    function load() {
      try {
        const raw = U.storage.get(KEY, null);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        console.warn('save file unreadable, starting fresh', e);
        return {};
      }
    }

    function save() {
      U.storage.set(KEY, JSON.stringify(data));
    }

    function dayKey() { return U.dateKey(); }

    function rollDay() {
      const key = dayKey();
      if (data.stats.todayKey === key) return false;
      data.stats.todayKey = key;
      data.stats.todayLevels = 0;
      data.stats.todayTaps = 0;
      data.stats.todayPerfect = 0;
      data.stats.todayCombo = 0;
      data.stats.todayDaily = 0;
      data.stats.todayBoosters = 0;
      data.quests = { day: key, items: [] };
      save();
      return true;
    }

    function addCoins(n, opts) {
      const v = Math.max(0, Math.round(n));
      data.coins += v;
      if (v > 0 && !(opts && opts.noStat)) {
        data.stats.coinsEarned += v;
        U.emit('coins-earned', v);
      }
      save();
      U.emit('coins', data.coins);
      return data.coins;
    }

    function spend(n) {
      if (data.coins < n) return false;
      data.coins -= n;
      save();
      U.emit('coins', data.coins);
      return true;
    }

    function bump(stat, by) {
      const v = by === undefined ? 1 : by;
      data.stats[stat] = (data.stats[stat] || 0) + v;
      const todayKey = 'today' + stat.charAt(0).toUpperCase() + stat.slice(1);
      if (Object.prototype.hasOwnProperty.call(data.stats, todayKey)) {
        data.stats[todayKey] += v;
      }
      save();
    }

    function setMax(stat, value) {
      if ((data.stats[stat] || 0) < value) {
        data.stats[stat] = value;
        save();
      }
    }

    function stage(id) { return data.progress[String(id)] || null; }

    function recordStage(id, stars, moves) {
      const k = String(id);
      const prev = data.progress[k];
      if (!prev || stars > prev.stars) {
        data.progress[k] = { stars: stars, moves: moves };
      } else if (stars === prev.stars && moves < prev.moves) {
        data.progress[k] = { stars: stars, moves: moves };
      }
      save();
    }

    function unlocked(id) {
      if (id >= 9000) return true;
      if (id <= 1) return true;
      return !!stage(id - 1);
    }

    function totalStars() {
      return Object.keys(data.progress).reduce((a, k) => a + (data.progress[k].stars || 0), 0);
    }

    function booster(id) { return data.boosters[id] || 0; }

    function takeBooster(id) {
      if (!data.boosters[id]) return false;
      data.boosters[id] -= 1;
      bump('boostersUsed');
      bump('todayBoosters');
      save();
      return true;
    }

    function addBooster(id, n) {
      data.boosters[id] = (data.boosters[id] || 0) + (n === undefined ? 1 : n);
      save();
      U.emit('boosters');
    }

    function ownSkin(id) { return data.skins.indexOf(id) >= 0; }

    function buySkin(skin) {
      if (ownSkin(skin.id)) return false;
      if (!spend(skin.price)) return false;
      data.skins.push(skin.id);
      data.stats.skins = data.skins.length;
      save();
      equipSkin(skin.id);
      return true;
    }

    function equipSkin(id) {
      if (!ownSkin(id)) return false;
      data.skin = id;
      save();
      U.emit('skin', id);
      return true;
    }

    function todayClaimed() {
      const s = data.streak;
      if (s.last === dayKey()) return true;
      return false;
    }

    /* 7-day login streak. Returns the reward to show, or null. */
    function claimLogin() {
      const s = data.streak;
      const today = dayKey();
      if (s.last === today) return null;
      const yesterday = U.dateKey(new Date(Date.now() - 86400000));
      if (s.last === yesterday) s.count += 1;
      else s.count = 1;
      if (s.count > 7) s.count = 1;
      s.last = today;
      data.stats.streakBest = Math.max(data.stats.streakBest || 0, s.count);
      const reward = META.LOGIN_REWARDS[s.count - 1];
      if (reward.type === 'coins') addCoins(reward.n);
      else addBooster(reward.type, reward.n);
      save();
      return { day: s.count, reward: reward };
    }

    function quests() {
      if (data.quests.day !== dayKey() || !data.quests.items.length) {
        const pool = META.QUEST_POOL.slice();
        const items = [];
        let seed = U.hash(dayKey() + 'ring');
        for (let i = 0; i < 3 && pool.length; i++) {
          seed = (seed * 1103515245 + 12345) >>> 0;
          const idx = seed % pool.length;
          const q = pool.splice(idx, 1)[0];
          items.push({ id: q.id, stat: q.stat, goal: q.goal, reward: q.reward, taken: false });
        }
        data.quests = { day: dayKey(), items: items };
        save();
      }
      return data.quests.items;
    }

    function questProgress(item) {
      return Math.min(item.goal, data.stats[item.stat] || 0);
    }

    function claimQuest(id) {
      const q = data.quests.items.filter((x) => x.id === id)[0];
      if (!q || q.taken) return false;
      if (questProgress(q) < q.goal) return false;
      q.taken = true;
      addCoins(q.reward);
      save();
      return true;
    }

    function award(id) { return data.awards.indexOf(id) >= 0; }

    function checkAwards() {
      const won = [];
      META.ACHIEVEMENTS.forEach((a) => {
        if (award(a.id)) return;
        if ((data.stats[a.stat] || 0) >= a.goal) {
          data.awards.push(a.id);
          addCoins(a.reward);
          won.push(a);
        }
      });
      if (won.length) save();
      return won;
    }

    function awardProgress(a) {
      return Math.min(a.goal, data.stats[a.stat] || 0);
    }

    function dailyCleared() {
      return data.daily.cleared[dayKey()] === true;
    }

    function markDaily() {
      data.daily.cleared[dayKey()] = true;
      data.daily.key = dayKey();
      bump('dailyCleared');
      bump('todayDaily');
      save();
    }

    function reset() {
      Object.keys(DEFAULT()).forEach((k) => { delete data[k]; });
      Object.assign(data, DEFAULT());
      save();
      U.emit('reset');
    }

    rollDay();

    return {
      data, save, rollDay, dayKey, addCoins, spend, bump, setMax,
      stage, recordStage, unlocked, totalStars,
      booster, takeBooster, addBooster,
      ownSkin, buySkin, equipSkin,
      todayClaimed, claimLogin,
      quests, questProgress, claimQuest,
      award, checkAwards, awardProgress,
      dailyCleared, markDaily, reset
    };
  })();

  global.Store = Store;
})(window);
