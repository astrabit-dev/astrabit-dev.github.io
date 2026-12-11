/* Static game meta: colours, themes, boosters, achievements, quests, login rewards. */
(function (global) {
  'use strict';

  const GAME_VERSION = '1.0.0';

  const COLORS = {
    red: { base: '#ef4444', light: '#fda4af', dark: '#b91c1c' },
    blue: { base: '#3b82f6', light: '#93c5fd', dark: '#1d4ed8' },
    green: { base: '#22c55e', light: '#86efac', dark: '#15803d' },
    yellow: { base: '#f4c122', light: '#fde68a', dark: '#b45309' },
    purple: { base: '#a855f7', light: '#d8b4fe', dark: '#7e22ce' },
    orange: { base: '#fb923c', light: '#fed7aa', dark: '#c2410c' },
    teal: { base: '#14b8a6', light: '#99f6e4', dark: '#0f766e' },
    pink: { base: '#ec4899', light: '#f9a8d4', dark: '#be185d' }
  };

  const THEMES = {
    neon: { id: 'neon', price: 0, nameKey: 'theme.neon', descKey: 'theme.desc.neon', swatch: ['#0b1020', '#38bdf8'] },
    wood: { id: 'wood', price: 800, nameKey: 'theme.wood', descKey: 'theme.desc.wood', swatch: ['#2a1a10', '#f0b775'] },
    pastel: { id: 'pastel', price: 1200, nameKey: 'theme.pastel', descKey: 'theme.desc.pastel', swatch: ['#fdf2f8', '#8b5cf6'] }
  };

  const BOOSTERS = {
    hammer: { id: 'hammer', price: 60, icon: 'hammer' },
    magnet: { id: 'magnet', price: 120, icon: 'magnet' },
    undo: { id: 'undo', price: 40, icon: 'undo' }
  };

  const ACHIEVEMENTS = [
    { id: 'first', stat: 'levels', goal: 1, reward: 50 },
    { id: 'levels10', stat: 'levels', goal: 10, reward: 60 },
    { id: 'levels50', stat: 'levels', goal: 50, reward: 120 },
    { id: 'levels120', stat: 'levels', goal: 120, reward: 200 },
    { id: 'levels180', stat: 'levels', goal: 180, reward: 400 },
    { id: 'perfect10', stat: 'perfect', goal: 10, reward: 100 },
    { id: 'perfect50', stat: 'perfect', goal: 50, reward: 220 },
    { id: 'combo5', stat: 'bestCombo', goal: 5, reward: 80 },
    { id: 'combo10', stat: 'bestCombo', goal: 10, reward: 150 },
    { id: 'fever5', stat: 'fever', goal: 5, reward: 120 },
    { id: 'blocks500', stat: 'blocks', goal: 500, reward: 100 },
    { id: 'blocks2000', stat: 'blocks', goal: 2000, reward: 240 },
    { id: 'daily7', stat: 'dailyCleared', goal: 7, reward: 200 },
    { id: 'world1', stat: 'world1', goal: 20, reward: 150 },
    { id: 'boosters10', stat: 'boostersUsed', goal: 10, reward: 100 },
    { id: 'themes3', stat: 'themes', goal: 3, reward: 300 }
  ];

  const QUEST_POOL = [
    { id: 'blocks', stat: 'blocks', goal: 40, reward: 60 },
    { id: 'levels', stat: 'levels', goal: 3, reward: 80 },
    { id: 'combo', stat: 'bestCombo', goal: 8, reward: 70 },
    { id: 'booster', stat: 'boostersUsed', goal: 1, reward: 50 },
    { id: 'perfect', stat: 'perfect', goal: 2, reward: 100 },
    { id: 'coins', stat: 'coinsEarned', goal: 300, reward: 60 }
  ];

  const LOGIN_REWARDS = [
    { type: 'coins', n: 50 },
    { type: 'hammer', n: 1 },
    { type: 'coins', n: 80 },
    { type: 'magnet', n: 1 },
    { type: 'coins', n: 120 },
    { type: 'undo', n: 2 },
    { type: 'coins', n: 300 }
  ];

  const DAILY_REWARD = 150;

  global.META = {
    GAME_VERSION, COLORS, THEMES, BOOSTERS, ACHIEVEMENTS, QUEST_POOL, LOGIN_REWARDS, DAILY_REWARD
  };
})(window);
