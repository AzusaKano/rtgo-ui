/* RTGo_slate 行为运行时
   五个模块：按压反馈 press、底部弹层 sheet、菜单 menu、标题接力 relay、滚动记忆 scrollMemory，
   外加计时令牌读取 readTokenMs。零依赖，直接 <script src> 引入后用 window.RTGo 调用。 */
(function (global) {
  'use strict';

  var doc = global.document;

  /* 读取计时令牌：支持 ms / s，空或非法回退 fallback。 */
  function readTokenMs(name, fallback) {
    var raw = '';
    try {
      raw = global.getComputedStyle(doc.body).getPropertyValue(name);
    } catch (e) {
      return fallback;
    }
    var m = String(raw == null ? '' : raw).trim().match(/^([+-]?\d*\.?\d+)(ms|s)?$/);
    if (!m) return fallback;
    var n = parseFloat(m[1]);
    if (!isFinite(n) || n < 0) return fallback;
    if (m[2] === 's') n = n * 1000;
    return n;
  }

  var DEFAULT_SHEET_OUT = 300;
  var DEFAULT_MENU_OUT = 180;

  /* ── 按压反馈：按 data-hover-class 挂/摘类，不改 transition ───────── */
  var pressBound = typeof WeakSet === 'function' ? new WeakSet() : null;

  function bindPressEl(el) {
    if (!el || !el.getAttribute) return;
    if (pressBound) {
      if (pressBound.has(el)) return;
      pressBound.add(el);
    }
    var cls = el.getAttribute('data-hover-class');
    if (!cls) return;
    var stop = function (e) {
      if (el.hasAttribute('data-press-stop')) e.stopPropagation();
    };
    el.addEventListener('pointerdown', function (e) {
      stop(e);
      el.classList.add(cls);
    });
    var up = function (e) {
      stop(e);
      el.classList.remove(cls);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }

  function pressRefresh(root) {
    root = root || doc;
    if (root.nodeType === 1 && root.matches && root.matches('[data-hover-class]')) bindPressEl(root);
    if (root.querySelectorAll) {
      var list = root.querySelectorAll('[data-hover-class]');
      for (var i = 0; i < list.length; i++) bindPressEl(list[i]);
    }
  }

  var press = { bind: pressRefresh, refresh: pressRefresh };

  /* ── 底部弹层：常驻挂载只切类，状态机 open / closing ──────────────── */
  var sheet = (function () {
    var rootRef = null;
    var states = Object.create(null);
    var durOutOverride = null;
    var delegated = false;

    function getRoot() {
      return rootRef && rootRef.nodeType === 1 && rootRef.isConnected ? rootRef : doc;
    }

    function maskSelector(kind) {
      return '[data-rtgo-sheet="' + kind + '"], [data-sheet-mask="' + kind + '"]';
    }

    function findMask(kind) {
      var r = getRoot();
      var el = r.querySelector(maskSelector(kind));
      if (!el && r !== doc) el = doc.querySelector(maskSelector(kind));
      return el;
    }

    function kindOfMask(el) {
      return el.getAttribute('data-rtgo-sheet') || el.getAttribute('data-sheet-mask') || '';
    }

    function stateOf(kind) {
      if (!states[kind]) states[kind] = { open: false, closing: false, timer: null, patch: null };
      return states[kind];
    }

    function sync(kind) {
      var el = findMask(kind);
      var st = stateOf(kind);
      if (!el) return;
      el.classList.toggle('is-closing', !!st.closing);
      el.classList.toggle('is-hidden', !st.open && !st.closing);
    }

    function hydrate(root) {
      var scope = root && root.querySelectorAll ? root : doc;
      var list = [];
      if (scope.nodeType === 1 && scope.matches &&
          (scope.hasAttribute('data-rtgo-sheet') || scope.hasAttribute('data-sheet-mask'))) {
        list.push(scope);
      }
      var found = scope.querySelectorAll('[data-rtgo-sheet], [data-sheet-mask]');
      for (var i = 0; i < found.length; i++) list.push(found[i]);
      for (var j = 0; j < list.length; j++) {
        var el = list[j];
        var kind = kindOfMask(el);
        if (!kind) continue;
        var st = stateOf(kind);
        if (st.timer) {
          clearTimeout(st.timer);
          st.timer = null;
        }
        st.closing = el.classList.contains('is-closing');
        st.open = !el.classList.contains('is-hidden') && !st.closing;
      }
    }

    function onDocumentClick(e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var closer = t.closest('[data-rtgo-sheet-close], [data-sheet-close]');
      if (closer) {
        var kind = closer.getAttribute('data-rtgo-sheet-close') || closer.getAttribute('data-sheet-close');
        if (kind) close(kind);
        return;
      }
      var mask = t.closest('[data-rtgo-sheet], [data-sheet-mask]');
      if (mask && t === mask) {
        var k2 = kindOfMask(mask);
        if (k2) close(k2);
        return;
      }
      var opener = t.closest('[data-rtgo-sheet-open]');
      if (opener) {
        var k3 = opener.getAttribute('data-rtgo-sheet-open');
        if (k3) open(k3);
      }
    }

    function init(opts) {
      opts = opts || {};
      if (opts.root) rootRef = opts.root;
      if (opts.durOut != null && isFinite(opts.durOut)) durOutOverride = Number(opts.durOut);
      if (opts.root) hydrate(opts.root);
      if (!delegated) {
        doc.addEventListener('click', onDocumentClick);
        delegated = true;
      }
    }

    function open(kind, patch) {
      if (!kind) return;
      var st = stateOf(kind);
      st.open = true;
      st.closing = false;
      if (patch && typeof patch === 'object') st.patch = patch;
      if (st.timer) {
        clearTimeout(st.timer);
        st.timer = null;
      }
      sync(kind);
    }

    function close(kind) {
      if (!kind) return;
      var st = stateOf(kind);
      if (!st.open && !st.closing) return;
      st.open = false;
      st.closing = true;
      sync(kind);
      if (st.timer) clearTimeout(st.timer);
      var ms = durOutOverride != null ? durOutOverride : readTokenMs('--dur-sheet-out', DEFAULT_SHEET_OUT);
      st.timer = setTimeout(function () {
        st.timer = null;
        st.closing = false;
        sync(kind);
      }, ms);
    }

    function closeAllNow() {
      var kinds = Object.create(null);
      Object.keys(states).forEach(function (k) { kinds[k] = true; });
      var list = doc.querySelectorAll('[data-rtgo-sheet], [data-sheet-mask]');
      for (var i = 0; i < list.length; i++) {
        var k = kindOfMask(list[i]);
        if (k) kinds[k] = true;
      }
      Object.keys(kinds).forEach(function (k) {
        var st = stateOf(k);
        if (st.timer) {
          clearTimeout(st.timer);
          st.timer = null;
        }
        st.open = false;
        st.closing = false;
        sync(k);
      });
    }

    function isOpen(kind) {
      return !!(states[kind] && states[kind].open);
    }

    return { init: init, open: open, close: close, closeAllNow: closeAllNow, isOpen: isOpen, sync: sync };
  })();

  /* ── 菜单：锚点写 --menu-* 变量，关闭按 --dur-menu-out 计时 ────────── */
  var menu = (function () {
    var layer = null;
    var panel = null;
    var activeTrigger = null;
    var lastTrigger = null;
    var closeTimer = null;
    var durOutOverride = null;

    function init(opts) {
      opts = opts || {};
      if (opts.layer) layer = opts.layer;
      else if (!layer) layer = doc.getElementById('menuLayer');
      if (opts.panel) panel = opts.panel;
      else if (!panel && layer) panel = layer.querySelector('.menu');
      if (opts.durOut != null && isFinite(opts.durOut)) durOutOverride = Number(opts.durOut);
    }

    function anchor(trigger) {
      if (!panel || !trigger) return;
      var r = trigger.getBoundingClientRect();
      var right = Math.max(14, global.innerWidth - r.right);
      var where = trigger.getAttribute('data-rtgo-menu') || trigger.getAttribute('data-menu-anchor') || '';
      panel.style.setProperty('--menu-w', '252px');
      panel.style.setProperty('--menu-right', right + 'px');
      panel.style.setProperty('--menu-left', 'auto');
      var dock = trigger.closest('.bnav');
      if (dock || where === 'dock') {
        var dockTop = dock ? dock.getBoundingClientRect().top : r.top;
        panel.style.setProperty('--menu-top', 'auto');
        panel.style.setProperty('--menu-bottom', Math.max(8, global.innerHeight - dockTop + 6) + 'px');
        panel.style.setProperty('--menu-origin', 'bottom right');
      } else {
        var bar = trigger.closest('.ios-fixed-topbar');
        var bottom = bar ? bar.getBoundingClientRect().bottom : r.bottom;
        panel.style.setProperty('--menu-top', (bottom + 6) + 'px');
        panel.style.setProperty('--menu-bottom', 'auto');
        panel.style.setProperty('--menu-origin', 'top right');
      }
    }

    function open(trigger) {
      if (!layer || !panel || !trigger) return;
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (activeTrigger && activeTrigger !== trigger) {
        activeTrigger.classList.remove('is-open');
        activeTrigger.setAttribute('aria-expanded', 'false');
      }
      activeTrigger = trigger;
      lastTrigger = trigger;
      trigger.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      anchor(trigger);
      layer.hidden = false;
      layer.classList.remove('is-closing');
      try {
        panel.focus({ preventScroll: true });
      } catch (e) {
        panel.focus();
      }
    }

    function close(restoreFocus) {
      if (!layer || layer.hidden) return;
      if (layer.classList.contains('is-closing')) return;
      layer.classList.add('is-closing');
      if (activeTrigger) {
        activeTrigger.classList.remove('is-open');
        activeTrigger.setAttribute('aria-expanded', 'false');
        activeTrigger = null;
      }
      if (closeTimer) clearTimeout(closeTimer);
      var ms = durOutOverride != null ? durOutOverride : readTokenMs('--dur-menu-out', DEFAULT_MENU_OUT);
      closeTimer = setTimeout(function () {
        closeTimer = null;
        if (layer) {
          layer.hidden = true;
          layer.classList.remove('is-closing');
        }
      }, ms);
      if (restoreFocus && lastTrigger && lastTrigger.isConnected) {
        try {
          lastTrigger.focus({ preventScroll: true });
        } catch (e) {
          lastTrigger.focus();
        }
      }
    }

    function closeNow() {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (activeTrigger) {
        activeTrigger.classList.remove('is-open');
        activeTrigger.setAttribute('aria-expanded', 'false');
        activeTrigger = null;
      }
      if (layer) {
        layer.hidden = true;
        layer.classList.remove('is-closing');
      }
    }

    return { init: init, open: open, close: close, closeNow: closeNow, anchor: anchor };
  })();

  /* ── 标题接力：滚过 .head 后由坞内 .t-slot 接管 ───────────────────── */
  var relay = (function () {
    var bound = typeof WeakMap === 'function' ? new WeakMap() : null;

    function bind(box) {
      if (!box || !box.closest || !box.querySelector) return;
      var scope = box.closest('.pane, .screen');
      if (!scope) return;
      var head = box.querySelector('.head:not(.is-list)');
      var slot = scope.querySelector('.bnav .t-slot');
      if (!head || !slot) return;
      var prev = bound ? bound.get(box) : null;
      if (prev) {
        prev();
        return;
      }
      var update = function () {
        if (!box.isConnected || !head.isConnected) return;
        var boxTop = box.getBoundingClientRect().top;
        var headBottom = head.getBoundingClientRect().bottom;
        slot.classList.toggle('on', headBottom <= boxTop + 1);
      };
      if (bound) bound.set(box, update);
      box.addEventListener('scroll', update, { passive: true });
      update();
    }

    function init(root) {
      root = root || doc;
      var list = [];
      if (root.nodeType === 1 && root.matches &&
          (root.matches('[data-rtgo-relay]') || root.matches('.screen-scroll, .pane-scroll'))) {
        list.push(root);
      }
      if (root.querySelectorAll) {
        var found = root.querySelectorAll('[data-rtgo-relay], .screen-scroll, .pane-scroll');
        for (var i = 0; i < found.length; i++) {
          if (list.indexOf(found[i]) < 0) list.push(found[i]);
        }
      }
      for (var j = 0; j < list.length; j++) bind(list[j]);
    }

    return { init: init, bind: bind };
  })();

  /* ── 滚动记忆：纯内存，按路由键保存 scrollTop ─────────────────────── */
  var scrollMemory = (function () {
    var saved = Object.create(null);
    var keys = typeof WeakMap === 'function' ? new WeakMap() : null;
    var bound = typeof WeakMap === 'function' ? new WeakMap() : null;
    var lastBandKey = '';
    var largeMin = null;
    var dualMin = null;

    function readPx(name, fallback) {
      try {
        var raw = global.getComputedStyle(doc.body).getPropertyValue(name);
        var n = parseFloat(raw);
        return isFinite(n) && n > 0 ? n : fallback;
      } catch (e) {
        return fallback;
      }
    }

    function bandKey() {
      if (largeMin == null) {
        largeMin = readPx('--page-max', 780);
        dualMin = readPx('--two-col-min', 790);
      }
      var w = global.innerWidth;
      return (w >= largeMin ? 'L' : 'S') + (w >= dualMin ? 'D' : 's');
    }

    function routePath() {
      var h = global.location.hash || '';
      if (h.indexOf('#/') !== 0) return '/basics';
      var p = h.slice(1).replace(/\/+$/, '');
      return p === '' ? '/basics' : p;
    }

    function keyOf(el) {
      if (!el) return '';
      if (keys && keys.has(el)) return keys.get(el);
      var attr = el.getAttribute && el.getAttribute('data-rtgo-scroll-key');
      if (attr) return attr;
      if (el.id === 'leftScroll') return '/patterns';
      return routePath();
    }

    function setKey(el, key) {
      if (!el || !keys || key == null) return;
      keys.set(el, String(key));
    }

    function bindBox(box) {
      if (!box || !box.addEventListener) return;
      if (box.querySelector('.sc-empty-pane')) return;
      if (bound && bound.has(box)) return;
      if (bound) bound.set(box, true);
      box.addEventListener('scroll', function () {
        if (!box.isConnected) return;
        if (bandKey() !== lastBandKey) return;
        var k = keyOf(box);
        if (k) saved[k] = box.scrollTop;
      }, { passive: true });
    }

    function init(opts) {
      opts = opts || {};
      var list = [];
      if (opts.containers) {
        if (typeof opts.containers === 'string') {
          var found = doc.querySelectorAll(opts.containers);
          for (var i = 0; i < found.length; i++) list.push(found[i]);
        } else if (opts.containers.nodeType === 1) {
          list.push(opts.containers);
        } else if (opts.containers.length != null) {
          for (var j = 0; j < opts.containers.length; j++) list.push(opts.containers[j]);
        }
      } else {
        var all = doc.querySelectorAll('#screenScroll, #leftScroll, #rightScroll');
        for (var k = 0; k < all.length; k++) list.push(all[k]);
      }
      for (var m = 0; m < list.length; m++) bindBox(list[m]);
      lastBandKey = bandKey();
    }

    function save() {
      if (bandKey() !== lastBandKey) return;
      var screen = doc.getElementById('screenScroll');
      if (screen) {
        var ks = keyOf(screen);
        if (ks) saved[ks] = screen.scrollTop;
      }
      var left = doc.getElementById('leftScroll');
      if (left) saved['/patterns'] = left.scrollTop;
      var right = doc.getElementById('rightScroll');
      if (right && !right.querySelector('.sc-empty-pane')) {
        var kr = keyOf(right);
        if (kr) saved[kr] = right.scrollTop;
      }
    }

    function restore(opts) {
      opts = opts || {};
      var path = opts.path || '/basics';
      if (opts.mode === 'dual') {
        var left = doc.getElementById('leftScroll');
        if (left) left.scrollTop = saved['/patterns'] || 0;
        var right = doc.getElementById('rightScroll');
        if (right) {
          var hasStack = path && path !== '/patterns';
          right.scrollTop = hasStack ? (saved[path] || 0) : 0;
        }
        return;
      }
      var screen = doc.getElementById('screenScroll');
      if (screen) screen.scrollTop = saved[path] || 0;
    }

    return { init: init, save: save, restore: restore, setKey: setKey };
  })();

  global.RTGo = {
    press: press,
    sheet: sheet,
    menu: menu,
    relay: relay,
    scrollMemory: scrollMemory,
    readTokenMs: readTokenMs
  };
})(typeof window !== 'undefined' ? window : this);