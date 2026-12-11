/* Color Slide Jam — small shared helpers. */
(function (global) {
  'use strict';

  const U = {};

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  U.el = function (tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach((c) => {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  };

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.easeOut = (t) => 1 - Math.pow(1 - t, 3);
  U.easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  U.easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

  U.now = () => (global.performance && performance.now ? performance.now() : Date.now());

  U.pad2 = (n) => (n < 10 ? '0' + n : '' + n);

  U.dateKey = function (d) {
    const dt = d || new Date();
    return dt.getFullYear() + '-' + U.pad2(dt.getMonth() + 1) + '-' + U.pad2(dt.getDate());
  };

  U.dayNumber = function (d) {
    const dt = d || new Date();
    return Math.floor(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime() / 86400000);
  };

  U.hash = function (str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };

  U.format = function (tpl, vars) {
    if (!vars) return tpl;
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  };

  U.nfmt = function (n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  U.clampText = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  // tiny event bus
  const listeners = {};
  U.on = function (name, fn) {
    (listeners[name] = listeners[name] || []).push(fn);
    return () => {
      listeners[name] = (listeners[name] || []).filter((f) => f !== fn);
    };
  };
  U.emit = function (name, payload) {
    (listeners[name] || []).forEach((fn) => {
      try { fn(payload); } catch (e) { console.warn('listener error', name, e); }
    });
  };

  U.storage = {
    get(key, fallback) {
      try {
        const raw = global.localStorage.getItem(key);
        return raw === null ? fallback : raw;
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        global.localStorage.setItem(key, value);
        return true;
      } catch (e) {
        console.warn('storage write failed', e);
        return false;
      }
    },
    remove(key) {
      try { global.localStorage.removeItem(key); } catch (e) { /* ignore */ }
    }
  };

  U.deepCopy = (o) => JSON.parse(JSON.stringify(o));

  global.U = U;
})(window);
