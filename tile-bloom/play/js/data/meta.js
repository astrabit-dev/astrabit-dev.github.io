/* Tile Bloom — static meta: worlds, quests, awards, themes. */
(function (global) {
  'use strict';

  const WORLDS = [
    { n: 1, key: 'world_1', gimmick: 'plain' },
    { n: 2, key: 'world_2', gimmick: 'plain' },
    { n: 3, key: 'world_3', gimmick: 'ice' },
    { n: 4, key: 'world_4', gimmick: 'ice+lock' },
    { n: 5, key: 'world_5', gimmick: 'lock' },
    { n: 6, key: 'world_6', gimmick: 'all' }
  ];

  const QUESTS = [
    { id: 'clear', key: 'quest_clear', target: 2, coins: 40, kind: 'clear' },
    { id: 'pops', key: 'quest_pops', target: 15, coins: 30, kind: 'pops' },
    { id: 'daily', key: 'quest_daily', target: 1, coins: 60, kind: 'daily' }
  ];

  const AWARDS = [
    { id: 'first', name: 'award_first', desc: 'award_first_d', test: (s) => s.stats.clears >= 1 },
    { id: 'ten', name: 'award_ten', desc: 'award_ten_d', test: (s) => s.stats.clears >= 10 },
    { id: 'fifty', name: 'award_fifty', desc: 'award_fifty_d', test: (s) => s.stats.clears >= 50 },
    { id: 'hundred', name: 'award_hundred', desc: 'award_hundred_d', test: (s) => s.stats.clears >= 100 },
    { id: 'all', name: 'award_all', desc: 'award_all_d', test: (s) => Object.keys(s.progress).length >= 180 },
    { id: 'three', name: 'award_three', desc: 'award_three_d', test: (s) => s.stats.threeStars >= 10 },
    { id: 'daily', name: 'award_daily', desc: 'award_daily_d', test: (s) => s.daily.solvedDates.length >= 1 },
    { id: 'streak', name: 'award_streak', desc: 'award_streak_d', test: (s) => s.daily.streak >= 7 },
    { id: 'combo', name: 'award_combo', desc: 'award_combo_d', test: (s) => s.stats.bestCombo >= 5 },
    { id: 'fever', name: 'award_fever', desc: 'award_fever_d', test: (s) => !!s.stats.fever },
    { id: 'coins', name: 'award_coins', desc: 'award_coins_d', test: (s) => s.coins >= 2000 },
    { id: 'skins', name: 'award_skins', desc: 'award_skins_d', test: (s) => s.skins.length >= 5 },
    { id: 'nobooster', name: 'award_nobooster', desc: 'award_nobooster_d', test: (s) => s.stats.noBooster >= 1 },
    { id: 'world3', name: 'award_world3', desc: 'award_world3_d', test: (s) => Object.keys(s.progress).some((k) => +k > 60) },
    { id: 'world6', name: 'award_world6', desc: 'award_world6_d', test: (s) => Object.keys(s.progress).some((k) => +k > 150) },
    { id: 'night', name: 'award_night', desc: 'award_night_d', test: (s) => s.stats.nightClears >= 1 }
  ];

  const SKINS = [
    { id: 'garden', price: 0, accent: '#ff8fb8', name: 'theme_garden' },
    { id: 'sakura', price: 900, accent: '#ffa6d2', name: 'theme_sakura' },
    { id: 'mint', price: 1300, accent: '#5ee6b8', name: 'theme_mint' },
    { id: 'amber', price: 1700, accent: '#ffc46b', name: 'theme_amber' },
    { id: 'ice', price: 2200, accent: '#9fe8ff', name: 'theme_ice' },
    { id: 'midnight', price: 2800, accent: '#9d8bff', name: 'theme_midnight' }
  ];

  global.META = { WORLDS, QUESTS, AWARDS, SKINS };
})(window);
