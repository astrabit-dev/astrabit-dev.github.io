/* Prism Tangle — static meta: worlds, quests, awards, themes. */
(function (global) {
  'use strict';

  const WORLDS = [
    { n: 1, key: 'world_1', gimmick: 'plain', hint: 'tutorial_1' },
    { n: 2, key: 'world_2', gimmick: 'plain', hint: '' },
    { n: 3, key: 'world_3', gimmick: 'pinned', hint: 'node_pinned' },
    { n: 4, key: 'world_4', gimmick: 'pinned', hint: '' },
    { n: 5, key: 'world_5', gimmick: 'twin', hint: 'node_twin' },
    { n: 6, key: 'world_6', gimmick: 'twin+pinned', hint: '' },
    { n: 7, key: 'world_7', gimmick: 'twin+pinned', hint: '' },
    { n: 8, key: 'world_8', gimmick: 'twin+pinned', hint: '' },
    { n: 9, key: 'world_9', gimmick: 'twin+pinned', hint: '' }
  ];

  const QUESTS = [
    { id: 'clear', key: 'quest_clear', target: 2, coins: 40, kind: 'clear' },
    { id: 'moves', key: 'quest_swap', target: 8, coins: 30, kind: 'moves' },
    { id: 'daily', key: 'quest_daily', target: 1, coins: 60, kind: 'daily' }
  ];

  const AWARDS = [
    { id: 'first', name: 'award_first', desc: 'award_first_d', test: (s) => s.stats.clears >= 1 },
    { id: 'ten', name: 'award_ten', desc: 'award_ten_d', test: (s) => s.stats.clears >= 10 },
    { id: 'fifty', name: 'award_fifty', desc: 'award_fifty_d', test: (s) => s.stats.clears >= 50 },
    { id: 'hundred', name: 'award_hundred', desc: 'award_hundred_d', test: (s) => s.stats.clears >= 100 },
    { id: 'all', name: 'award_all', desc: 'award_all_d', test: (s) => Object.keys(s.progress).length >= 180 },
    { id: 'perfect', name: 'award_perfect', desc: 'award_perfect_d', test: (s) => s.stats.perfect >= 1 },
    { id: 'perfect10', name: 'award_perfect_ten', desc: 'award_perfect_ten_d', test: (s) => s.stats.perfect >= 10 },
    { id: 'daily', name: 'award_daily', desc: 'award_daily_d', test: (s) => s.daily.solvedDates.length >= 1 },
    { id: 'streak', name: 'award_streak', desc: 'award_streak_d', test: (s) => s.daily.streak >= 7 },
    { id: 'combo', name: 'award_combo', desc: 'award_combo_d', test: (s) => s.stats.bestCombo >= 5 },
    { id: 'fever', name: 'award_fever', desc: 'award_fever_d', test: (s) => !!s.stats.fever },
    { id: 'coins', name: 'award_coins', desc: 'award_coins_d', test: (s) => s.coins >= 2000 },
    { id: 'skins', name: 'award_skins', desc: 'award_skins_d', test: (s) => s.skins.length >= 4 },
    { id: 'nobooster', name: 'award_hint', desc: 'award_hint_d', test: (s) => s.stats.noBooster >= 1 },
    { id: 'worlds', name: 'award_world', desc: 'award_world_d', test: (s) => Object.keys(s.progress).length >= 171 },
    { id: 'pinned', name: 'award_pinned', desc: 'award_pinned_d', test: (s) => (s.stats.awardFlags || []).includes('pinned') },
    { id: 'twin', name: 'award_twin', desc: 'award_twin_d', test: (s) => (s.stats.awardFlags || []).includes('twin') },
    { id: 'night', name: 'award_night', desc: 'award_night_d', test: (s) => s.stats.nightClears >= 1 }
  ];

  const SKINS = [
    { id: 'neon', price: 0, accent: '#38f0ff' },
    { id: 'gold', price: 900, accent: '#ffd166' },
    { id: 'aurora', price: 1400, accent: '#4dffb8' },
    { id: 'sakura', price: 1800, accent: '#ff7bc0' },
    { id: 'ice', price: 2400, accent: '#9fe8ff' }
  ];

  global.META = { WORLDS, QUESTS, AWARDS, SKINS };
})(window);
