/* Ring Unlock: Orbit Twist — static meta: ring skins, boosters, awards, quests, streak. */
(function (global) {
  'use strict';

  const GAME_VERSION = '1.0.0';

  // Each skin repaints the whole board: backdrop, ring metal, latch + gate glow.
  const SKINS = {
    orbit: {
      id: 'orbit', price: 0, nameKey: 'skin.orbit', descKey: 'skin.desc.orbit',
      swatch: ['#0a1024', '#38bdf8'],
      bg: ['#070c1a', '#101d3a', '#1d1440'],
      ring: ['#8fa6d8', '#5c74ad', '#2b3a63'],
      glow: '#38bdf8', latch: ['#38bdf8', '#a3e635', '#f472b6', '#fbbf24', '#a78bfa'],
      accent: '#7dd3fc', star: '#fde68a'
    },
    ember: {
      id: 'ember', price: 600, nameKey: 'skin.ember', descKey: 'skin.desc.ember',
      swatch: ['#1a0b07', '#fb923c'],
      bg: ['#150806', '#2a1109', '#3a1608'],
      ring: ['#e2b088', '#a86b41', '#59331c'],
      glow: '#fb923c', latch: ['#fb923c', '#f43f5e', '#fde047', '#38bdf8', '#c084fc'],
      accent: '#fdba74', star: '#fde68a'
    },
    aurora: {
      id: 'aurora', price: 900, nameKey: 'skin.aurora', descKey: 'skin.desc.aurora',
      swatch: ['#061a18', '#34d399'],
      bg: ['#04120f', '#0a2420', '#12123a'],
      ring: ['#9ff0d8', '#4fb79c', '#1f5d52'],
      glow: '#34d399', latch: ['#34d399', '#a3e635', '#22d3ee', '#fde68a', '#a78bfa'],
      accent: '#6ee7b7', star: '#fef08a'
    },
    vapor: {
      id: 'vapor', price: 1500, nameKey: 'skin.vapor', descKey: 'skin.desc.vapor',
      swatch: ['#1b0a24', '#e879f9'],
      bg: ['#160720', '#2a0d3d', '#0d1030'],
      ring: ['#f5c2ff', '#b06bcf', '#5b2a70'],
      glow: '#e879f9', latch: ['#e879f9', '#818cf8', '#22d3ee', '#fbbf24', '#4ade80'],
      accent: '#f0abfc', star: '#fde68a'
    },
    solar: {
      id: 'solar', price: 2200, nameKey: 'skin.solar', descKey: 'skin.desc.solar',
      swatch: ['#1a1405', '#facc15'],
      bg: ['#141003', '#26200a', '#2b1608'],
      ring: ['#ffe9a8', '#c9a23a', '#6b5313'],
      glow: '#facc15', latch: ['#facc15', '#fb923c', '#f43f5e', '#38bdf8', '#a3e635'],
      accent: '#fde047', star: '#fff7ae'
    }
  };

  const BOOSTERS = {
    hint: { id: 'hint', price: 80, icon: 'hint' },
    rewind: { id: 'rewind', price: 50, icon: 'rewind' },
    extra: { id: 'extra', price: 100, icon: 'extra' }
  };

  const BOOSTER_START = { hint: 2, rewind: 2, extra: 1 };

  // Stats that awards and quests read from Store.data.stats.
  const ACHIEVEMENTS = [
    { id: 'first', stat: 'levels', goal: 1, reward: 50 },
    { id: 'levels10', stat: 'levels', goal: 10, reward: 60 },
    { id: 'levels40', stat: 'levels', goal: 40, reward: 100 },
    { id: 'levels90', stat: 'levels', goal: 90, reward: 160 },
    { id: 'levels150', stat: 'levels', goal: 150, reward: 260 },
    { id: 'levels180', stat: 'levels', goal: 180, reward: 400 },
    { id: 'perfect10', stat: 'perfect', goal: 10, reward: 100 },
    { id: 'perfect40', stat: 'perfect', goal: 40, reward: 220 },
    { id: 'combo4', stat: 'bestCombo', goal: 4, reward: 90 },
    { id: 'combo8', stat: 'bestCombo', goal: 8, reward: 180 },
    { id: 'fever3', stat: 'fever', goal: 3, reward: 120 },
    { id: 'taps500', stat: 'taps', goal: 500, reward: 100 },
    { id: 'daily7', stat: 'dailyCleared', goal: 7, reward: 200 },
    { id: 'streak7', stat: 'streakBest', goal: 7, reward: 250 },
    { id: 'boosters10', stat: 'boostersUsed', goal: 10, reward: 120 },
    { id: 'skins3', stat: 'skins', goal: 3, reward: 300 }
  ];

  const QUEST_POOL = [
    { id: 'levels', stat: 'todayLevels', goal: 3, reward: 70 },
    { id: 'taps', stat: 'todayTaps', goal: 60, reward: 60 },
    { id: 'perfect', stat: 'todayPerfect', goal: 2, reward: 100 },
    { id: 'combo', stat: 'todayCombo', goal: 4, reward: 80 },
    { id: 'daily', stat: 'todayDaily', goal: 1, reward: 90 },
    { id: 'booster', stat: 'todayBoosters', goal: 1, reward: 50 }
  ];

  const LOGIN_REWARDS = [
    { type: 'coins', n: 60 },
    { type: 'hint', n: 1 },
    { type: 'coins', n: 90 },
    { type: 'rewind', n: 1 },
    { type: 'coins', n: 140 },
    { type: 'extra', n: 2 },
    { type: 'coins', n: 320 }
  ];

  const DAILY_REWARD = 160;
  const UNLOCK_STEP = 1; // next stage opens on a clear; daily is always open

  function worldName(i) { return 'world.' + i; }

  global.META = {
    GAME_VERSION, SKINS, BOOSTERS, BOOSTER_START, ACHIEVEMENTS, QUEST_POOL,
    LOGIN_REWARDS, DAILY_REWARD, UNLOCK_STEP, worldName
  };
})(window);
