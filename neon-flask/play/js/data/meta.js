/* Static game metadata: palette, worlds, boosters, skins, quests, awards. */
(function (global) {
  'use strict';

  const PALETTE = [
    '#2fe9ff', '#ff49d0', '#9bff5a', '#ffc93c', '#a875ff', '#ff6b6b',
    '#5b8bff', '#2be3b0', '#ff8fe0', '#ff9f45', '#b6ff8a', '#7ce6ff'
  ];

  const PALETTE_DEEP = [
    '#0b6f86', '#8a1268', '#3f8420', '#8a6410', '#4f2c9c', '#8a2020',
    '#1e3d94', '#0d7a5c', '#8a2f6e', '#8a4a12', '#4f7a1e', '#1f6a80'
  ];

  const WORLDS = [
    { id: 1, key: 'w1', from: 1, to: 20, colors: 4 },
    { id: 2, key: 'w2', from: 21, to: 40, colors: 5 },
    { id: 3, key: 'w3', from: 41, to: 60, colors: 6 },
    { id: 4, key: 'w4', from: 61, to: 80, colors: 7 },
    { id: 5, key: 'w5', from: 81, to: 100, colors: 7 },
    { id: 6, key: 'w6', from: 101, to: 120, colors: 8 },
    { id: 7, key: 'w7', from: 121, to: 140, colors: 8 },
    { id: 8, key: 'w8', from: 141, to: 160, colors: 9 },
    { id: 9, key: 'w9', from: 161, to: 180, colors: 10 }
  ];

  const BOOSTERS = [
    { id: 'undo', icon: '↺', price: 120 },
    { id: 'extra', icon: '+', price: 200 },
    { id: 'hint', icon: '★', price: 150 }
  ];

  const BOOSTER_START = { undo: 1, extra: 1, hint: 1 };

  const SKINS = [
    { id: 'lab', price: 0, accent: '#2fe9ff', accent2: '#a875ff', glass: '#dff7ff' },
    { id: 'ember', price: 900, accent: '#ff9f45', accent2: '#ff49d0', glass: '#ffe4c9' },
    { id: 'frost', price: 1200, accent: '#7ce6ff', accent2: '#5b8bff', glass: '#eafaff' },
    { id: 'plasma', price: 1600, accent: '#ff49d0', accent2: '#a875ff', glass: '#ffe0fb' },
    { id: 'gold', price: 2200, accent: '#ffc93c', accent2: '#ff9f45', glass: '#fff3c9' },
    { id: 'void', price: 2800, accent: '#9bff5a', accent2: '#2be3b0', glass: '#e6ffe0' }
  ];

  const LOGIN_REWARDS = [
    { type: 'coins', n: 50 },
    { type: 'hint', n: 1 },
    { type: 'coins', n: 100 },
    { type: 'extra', n: 1 },
    { type: 'coins', n: 150 },
    { type: 'undo', n: 1 },
    { type: 'coins', n: 300 }
  ];

  const QUEST_POOL = [
    { id: 'clear3', stat: 'todayLevels', goal: 3, reward: 90 },
    { id: 'combo3', stat: 'todayCombo', goal: 3, reward: 70 },
    { id: 'pour40', stat: 'todayPours', goal: 40, reward: 80 },
    { id: 'perfect1', stat: 'todayPerfect', goal: 1, reward: 110 },
    { id: 'daily1', stat: 'todayDaily', goal: 1, reward: 120 },
    { id: 'booster1', stat: 'todayBoosters', goal: 1, reward: 60 },
    { id: 'flask6', stat: 'todayFlask', goal: 6, reward: 100 }
  ];

  const ACHIEVEMENTS = [
    { id: 'first', stat: 'cleared', goal: 1, reward: 50 },
    { id: 'clear10', stat: 'cleared', goal: 10, reward: 100 },
    { id: 'clear25', stat: 'cleared', goal: 25, reward: 160 },
    { id: 'clear50', stat: 'cleared', goal: 50, reward: 240 },
    { id: 'clear90', stat: 'cleared', goal: 90, reward: 400 },
    { id: 'perfect5', stat: 'perfect', goal: 5, reward: 120 },
    { id: 'perfect20', stat: 'perfect', goal: 20, reward: 260 },
    { id: 'combo3', stat: 'comboBest', goal: 3, reward: 90 },
    { id: 'combo5', stat: 'comboBest', goal: 5, reward: 200 },
    { id: 'fever3', stat: 'fever', goal: 3, reward: 150 },
    { id: 'daily3', stat: 'dailyCleared', goal: 3, reward: 180 },
    { id: 'daily10', stat: 'dailyCleared', goal: 10, reward: 320 },
    { id: 'streak3', stat: 'streakBest', goal: 3, reward: 120 },
    { id: 'streak7', stat: 'streakBest', goal: 7, reward: 300 },
    { id: 'boosters12', stat: 'boostersUsed', goal: 12, reward: 160 },
    { id: 'skins3', stat: 'skins', goal: 3, reward: 200 }
  ];

  global.META = {
    GAME_VERSION: '1.0.0',
    SAVE_KEY: 'neonflask.save.v1',
    PALETTE,
    PALETTE_DEEP,
    WORLDS,
    BOOSTERS,
    BOOSTER_START,
    SKINS,
    LOGIN_REWARDS,
    QUEST_POOL,
    ACHIEVEMENTS,
    FEVER_WINDOW: 5200,
    FEVER_LENGTH: 8000,
    INTERSTITIAL_EVERY: 2
  };
})(window);
