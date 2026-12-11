/* Save data (localStorage only) and meta progression: quests, achievements, rewards. */
(function (global) {
  'use strict';

  const KEY = 'blockgate.save.v1';

  function defaults() {
    return {
      version: 1,
      lang: null,
      sound: true,
      music: true,
      haptics: true,
      theme: 'neon',
      themes: ['neon'],
      coins: 120,
      boosters: { hammer: 1, magnet: 1, undo: 1 },
      progress: {},          // stageId -> { stars, best }
      lastLevel: 1,
      daily: { lastClaim: null, rewardDay: 0, lastChallenge: null, cleared: {}, streak: 0 },
      quests: { date: null, items: [] },
      achievements: {},      // achievementId -> { claimed: true }
      stats: { blocks: 0, perfect: 0, bestCombo: 0, fever: 0, boostersUsed: 0, dailyCleared: 0, coinsEarned: 0 },
      seen: { tutorial: false },
      createdAt: null
    };
  }

  function load() {
    const raw = U.storage.get(KEY, null);
    if (!raw) return defaults();
    try {
      const parsed = JSON.parse(raw);
      const base = defaults();
      // shallow merge with per-key defaults so old saves keep working
      const merged = Object.assign(base, parsed);
      merged.boosters = Object.assign(defaults().boosters, parsed.boosters || {});
      merged.stats = Object.assign(defaults().stats, parsed.stats || {});
      merged.daily = Object.assign(defaults().daily, parsed.daily || {});
      merged.quests = Object.assign(defaults().quests, parsed.quests || {});
      merged.seen = Object.assign(defaults().seen, parsed.seen || {});
      if (!Array.isArray(merged.themes) || merged.themes.indexOf('neon') < 0) merged.themes = ['neon'];
      return merged;
    } catch (e) {
      console.warn('save corrupted, starting fresh', e);
      return defaults();
    }
  }

  const S = load();
  if (!S.createdAt) S.createdAt = new Date().toISOString();

  let saveTimer = null;
  function persist() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      U.storage.set(KEY, JSON.stringify(S));
    }, 90);
  }
  function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    U.storage.set(KEY, JSON.stringify(S));
  }

  const Store = {
    get data() { return S; },
    persist,
    flush,
    reset() {
      const fresh = defaults();
      fresh.createdAt = new Date().toISOString();
      Object.keys(S).forEach((k) => { delete S[k]; });
      Object.assign(S, fresh);
      flush();
    },
    addCoins(n) {
      if (!n) return;
      S.coins = Math.max(0, S.coins + n);
      if (n > 0) S.stats.coinsEarned += n;
      persist();
    },
    spend(n) {
      if (S.coins < n) return false;
      S.coins -= n;
      persist();
      return true;
    },
    addBooster(kind, n) {
      S.boosters[kind] = (S.boosters[kind] || 0) + (n || 1);
      persist();
    },
    useBooster(kind) {
      if ((S.boosters[kind] || 0) <= 0) return false;
      S.boosters[kind] -= 1;
      persist();
      return true;
    },
    stageProgress(id) {
      return S.progress[id] || null;
    },
    clearedCount() {
      return Object.keys(S.progress).length;
    },
    totalStars() {
      return Object.keys(S.progress).reduce((sum, k) => sum + (S.progress[k].stars || 0), 0);
    },
    nextLevel(maxLevel) {
      for (let i = 1; i <= maxLevel; i++) {
        if (!S.progress[i]) return i;
      }
      return maxLevel;
    },
    setTheme(id) {
      S.theme = id;
      persist();
    },
    ownTheme(id) {
      return S.themes.indexOf(id) >= 0;
    },
    addTheme(id) {
      if (!this.ownTheme(id)) S.themes.push(id);
      persist();
    }
  };

  /* ------------------------------------------------------------------ */
  /* Progression: quests, achievements, login rewards, daily challenge   */
  /* ------------------------------------------------------------------ */

  const Progress = (function () {
    function questDate() { return U.dateKey(); }

    function rollQuests() {
      const date = questDate();
      if (S.quests.date === date && Array.isArray(S.quests.items) && S.quests.items.length) return;
      const seed = U.hash('quests:' + date);
      const pool = META.QUEST_POOL.slice();
      const items = [];
      let x = seed || 1;
      for (let i = 0; i < 3 && pool.length; i++) {
        x = (x * 1664525 + 1013904223) >>> 0;
        const idx = x % pool.length;
        const q = pool.splice(idx, 1)[0];
        items.push({ id: q.id, stat: q.stat, goal: q.goal, reward: q.reward, progress: 0, claimed: false });
      }
      S.quests = { date, items };
      persist();
    }

    function statValue(stat) {
      switch (stat) {
        case 'levels': return Store.clearedCount();
        case 'perfect': return Object.keys(S.progress).filter((k) => S.progress[k].stars === 3).length;
        case 'world1': {
          let n = 0;
          for (let i = 1; i <= 20; i++) if (S.progress[i]) n++;
          return n;
        }
        case 'themes': return S.themes.length;
        default: return S.stats[stat] || 0;
      }
    }

    function questItems() {
      rollQuests();
      return S.quests.items;
    }

    function bumpQuests(stat, amount, absolute) {
      rollQuests();
      let changed = false;
      S.quests.items.forEach((q) => {
        if (q.stat !== stat || q.claimed) return;
        if (absolute) {
          if (q.progress < amount) { q.progress = amount; changed = true; }
        } else {
          q.progress += amount;
          changed = true;
        }
      });
      if (changed) persist();
    }

    function claimQuest(id) {
      rollQuests();
      const q = S.quests.items.find((it) => it.id === id);
      if (!q || q.claimed || q.progress < q.goal) return 0;
      q.claimed = true;
      Store.addCoins(q.reward);
      persist();
      return q.reward;
    }

    function achievements() {
      return META.ACHIEVEMENTS.map((a) => {
        const now = Math.min(statValue(a.stat), a.goal);
        return {
          id: a.id, goal: a.goal, reward: a.reward, now,
          done: now >= a.goal,
          claimed: !!(S.achievements[a.id] && S.achievements[a.id].claimed)
        };
      });
    }

    function claimAchievement(id) {
      const entry = achievements().find((a) => a.id === id);
      if (!entry || !entry.done || entry.claimed) return 0;
      S.achievements[id] = { claimed: true, at: Date.now() };
      Store.addCoins(entry.reward);
      persist();
      return entry.reward;
    }

    function onBlockCleared(n) {
      S.stats.blocks += n;
      bumpQuests('blocks', n);
      persist();
    }

    function onCombo(n) {
      if (n > S.stats.bestCombo) S.stats.bestCombo = n;
      bumpQuests('bestCombo', n, true);
      persist();
    }

    function onFever() {
      S.stats.fever += 1;
      persist();
    }

    function onBoosterUsed() {
      S.stats.boostersUsed += 1;
      bumpQuests('boostersUsed', 1);
      persist();
    }

    function onLevelComplete(stageId, stars, moves) {
      const prev = S.progress[stageId];
      const isNew = !prev;
      const best = prev ? Math.min(prev.best, moves) : moves;
      const bestStars = prev ? Math.max(prev.stars, stars) : stars;
      S.progress[stageId] = { stars: bestStars, best: best };
      if (isNew) bumpQuests('levels', 1);
      if (isNew && stars === 3) bumpQuests('perfect', 1);
      if (isNew && stageId + 1 > (S.lastLevel || 1)) S.lastLevel = Math.min(180, stageId + 1);
      persist();
      return { isNew, best, bestStars };
    }

    function loginInfo() {
      const today = U.dateKey();
      const base = defaults();
      if (S.daily.lastClaim === today) {
        return { claimed: true, day: S.daily.rewardDay, today };
      }
      const y = U.dayNumber(new Date(Date.now() - 86400000));
      const lastDayNum = S.daily.lastClaim ? U.dayNumber(new Date(S.daily.lastClaim + 'T12:00:00')) : null;
      let day = (S.daily.rewardDay || 0) + 1;
      if (lastDayNum === null || lastDayNum !== y) day = 1;
      if (day > 7) day = 1;
      return { claimed: false, day, today };
    }

    function claimLogin() {
      const info = loginInfo();
      if (info.claimed) return null;
      const reward = META.LOGIN_REWARDS[info.day - 1] || META.LOGIN_REWARDS[0];
      if (reward.type === 'coins') Store.addCoins(reward.n);
      else Store.addBooster(reward.type, reward.n);
      S.daily.lastClaim = U.dateKey();
      S.daily.rewardDay = info.day;
      persist();
      return { day: info.day, reward };
    }

    function dailyIndex() {
      const pool = (global.GAME_DATA && GAME_DATA.daily) || [];
      if (!pool.length) return 0;
      return U.hash(U.dateKey()) % pool.length;
    }

    function dailyStatus() {
      const key = U.dateKey();
      const rec = S.daily.cleared[key];
      return { key, done: !!rec, stars: rec ? rec.stars : 0, best: rec ? rec.best : null, index: dailyIndex() };
    }

    function completeDaily(stars, moves, reward) {
      const key = U.dateKey();
      if (S.daily.cleared[key]) return false;
      S.daily.cleared[key] = { stars, moves, at: Date.now() };
      const yKey = U.dateKey(new Date(Date.now() - 86400000));
      S.daily.streak = S.daily.lastChallenge === yKey ? (S.daily.streak || 0) + 1 : 1;
      S.daily.lastChallenge = key;
      S.stats.dailyCleared = (S.stats.dailyCleared || 0) + 1;
      Store.addCoins(reward || META.DAILY_REWARD);
      persist();
      return true;
    }

    function ensureDailyDay() {
      rollQuests();
    }

    return {
      questItems, claimQuest, achievements, claimAchievement,
      onBlockCleared, onCombo, onFever, onBoosterUsed, onLevelComplete,
      loginInfo, claimLogin, dailyIndex, dailyStatus, completeDaily, ensureDailyDay,
      statValue
    };
  })();

  global.Store = Store;
  global.Progress = Progress;
})(window);
