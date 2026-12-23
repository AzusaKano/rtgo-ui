/* RTGo_slate 行为运行时
   七个模块：按压反馈 press、底部弹层 sheet、菜单 menu、标题接力 relay、滚动记忆 scrollMemory、
   日期时间选择器 dtp、轻提示 toast，外加计时令牌读取 readTokenMs。零依赖，直接 <script src> 引入后用 window.RTGo 调用。 */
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

  /* ── 日期时间选择器：月历与滚轮标记生成、输入解析、滚动回写与吸附 ──────
     纯函数产出标记字符串；对传入的草稿对象与弹层壳元素操作，不持有宿主状态，加载期不读取文档。 */
  var dtp = (function () {
    var ROW_PX = 38;
    var LOOP_MIN_STEPS = 180;
    var SETTLE_MS = 90;

    function pad2(n) {
      return String(n).padStart(2, '0');
    }

    var DEFAULT_HOURS = [];
    for (var hi = 0; hi < 24; hi++) DEFAULT_HOURS.push(pad2(hi));
    var DEFAULT_MINUTES = [];
    for (var mi = 0; mi < 60; mi++) DEFAULT_MINUTES.push(pad2(mi));

    var wheelCache = null;
    var wheelKey = '';

    /* 全角数字、全角斜杠与各类横线折成半角 */
    function toHalfWidth(text) {
      return String(text == null ? '' : text)
        .replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
        .replace(/[\uFF0F]/g, '/')
        .replace(/[\uFF0D\uFF0E\u2010-\u2015\u2212]/g, '-');
    }

    /* 半角化后只留数字：日期 8 位、时间 4 位 */
    function sanitizeInput(mode, text) {
      var maxLength = mode === 'date' ? 8 : 4;
      return toHalfWidth(text).replace(/\D/g, '').slice(0, maxLength);
    }

    /* 日期解析：支持分隔写法、8 位连写、两位或三位短写法；只写月日时年份取 baseYear */
    function parseDate(text, baseYear) {
      var s = toHalfWidth(text).trim()
        .replace(/[年月]/g, '-')
        .replace(/[日号]/g, '')
        .replace(/[／/.]/g, '-');
      if (!s) return '';
      var base = Number(baseYear);
      if (!(base > 0)) base = new Date().getFullYear();
      var y, m, d;
      if (s.indexOf('-') >= 0) {
        var parts = s.split('-').filter(Boolean);
        if (parts.length === 3) {
          y = Number(parts[0]); m = Number(parts[1]); d = Number(parts[2]);
        } else if (parts.length === 2) {
          y = base; m = Number(parts[0]); d = Number(parts[1]);
        } else {
          return '';
        }
        if (!parts.every(function (p) { return /^\d+$/.test(p); })) return '';
      } else {
        if (!/^\d+$/.test(s)) return '';
        if (s.length === 8) {
          y = Number(s.slice(0, 4)); m = Number(s.slice(4, 6)); d = Number(s.slice(6, 8));
        } else if (s.length === 4) {
          y = base; m = Number(s.slice(0, 2)); d = Number(s.slice(2, 4));
        } else if (s.length === 3) {
          y = base; m = Number(s.slice(0, 1)); d = Number(s.slice(1, 3));
        } else {
          return '';
        }
      }
      if (y < 100) y += 2000;
      if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return '';
      return y + '-' + pad2(m) + '-' + pad2(d);
    }

    /* 时间解析：支持冒号、时分汉字写法与 1~4 位数字连写 */
    function parseTime(text) {
      var s = toHalfWidth(text).trim().replace(/[：]/g, ':').replace(/[时点]/g, ':').replace(/分/g, '');
      if (!s) return '';
      var h, minute;
      if (s.indexOf(':') >= 0) {
        var parts = s.split(':').filter(Boolean);
        if (parts.length < 1 || parts.length > 2 || !/^\d+$/.test(parts[0]) || (parts[1] && !/^\d+$/.test(parts[1]))) return '';
        h = Number(parts[0]);
        minute = parts.length === 2 ? Number(parts[1]) : 0;
      } else {
        if (!/^\d+$/.test(s)) return '';
        if (s.length <= 2) { h = Number(s); minute = 0; }
        else if (s.length === 3) { h = Number(s.slice(0, 1)); minute = Number(s.slice(1, 3)); }
        else if (s.length === 4) { h = Number(s.slice(0, 2)); minute = Number(s.slice(2, 4)); }
        else return '';
      }
      if (h < 0 || h > 23 || minute < 0 || minute > 59) return '';
      return pad2(h) + ':' + pad2(minute);
    }

    /* 月历参数：'YYYY-MM' → 年份、月份、首日周几、当月天数 */
    function calendar(ym) {
      var parts = String(ym == null ? '' : ym).split('-').map(Number);
      return {
        year: parts[0],
        month: parts[1],
        lead: new Date(parts[0], parts[1] - 1, 1).getDay(),
        days: new Date(parts[0], parts[1], 0).getDate()
      };
    }

    function shiftYm(ym, delta) {
      var parts = String(ym == null ? '' : ym).split('-').map(Number);
      var date = new Date(parts[0], parts[1] - 1 + delta, 1);
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1);
    }

    /* 滚轮值表复制奇数份，每侧份数保证至少 minSteps 步 */
    function buildWheel(base, minSteps) {
      var len = base.length;
      var steps = minSteps == null ? LOOP_MIN_STEPS : minSteps;
      var copiesPerSide = Math.max(1, Math.ceil(steps / len));
      var repeat = copiesPerSide * 2 + 1;
      var offset = copiesPerSide * len;
      var items = [];
      for (var r = 0; r < repeat; r++) {
        for (var i = 0; i < len; i++) items.push(base[i]);
      }
      return { base: base, len: len, repeat: repeat, offset: offset, items: items };
    }

    function wheels(opts) {
      opts = opts || {};
      var hours = opts.hours || DEFAULT_HOURS;
      var minutes = opts.minutes || DEFAULT_MINUTES;
      var steps = opts.loopMinSteps == null ? LOOP_MIN_STEPS : opts.loopMinSteps;
      var key = hours.join('') + '/' + minutes.join('') + '/' + steps;
      if (!wheelCache || wheelKey !== key) {
        wheelKey = key;
        wheelCache = {
          hour: buildWheel(hours, steps),
          minute: buildWheel(minutes, steps)
        };
      }
      return wheelCache;
    }

    function dateValue(draft) {
      var cal = calendar(draft.ym);
      return cal.year + '-' + pad2(cal.month) + '-' + pad2(draft.day);
    }

    function timeValue(draft) {
      return draft.hour + ':' + draft.minute;
    }

    /* 把解析结果写回草稿：日期写 ym/day，时间写 hour/minute */
    function applyDraft(draft, value) {
      if (!value) return false;
      if (draft.mode === 'date') {
        var parts = value.split('-');
        draft.ym = parts[0] + '-' + parts[1];
        draft.day = Number(parts[2]);
      } else {
        var time = value.split(':');
        draft.hour = time[0];
        draft.minute = time[1];
      }
      return true;
    }

    function systemToday() {
      var d = new Date();
      return { ym: d.getFullYear() + '-' + pad2(d.getMonth() + 1), day: d.getDate() };
    }

    function dateHTML(draft, opts) {
      var cal = calendar(draft.ym);
      var today = opts.today || systemToday();
      var cells = '';
      for (var i = 0; i < 42; i++) {
        var dt = new Date(cal.year, cal.month - 1, 1 - cal.lead + i);
        var ym = dt.getFullYear() + '-' + pad2(dt.getMonth() + 1);
        var day = dt.getDate();
        var cls = 'dtp-cell' + (ym === draft.ym ? '' : ' is-out') +
          (ym === draft.ym && day === draft.day ? ' is-selected' : '') +
          (ym === today.ym && day === today.day ? ' is-today' : '');
        cells += '<div class="' + cls + '" data-hover-class="dtp-press-flat" data-dtp-day="' + day + '"' +
          (ym === draft.ym ? '' : ' data-dtp-ym="' + ym + '"') + '><div class="dtp-cell-inner">' + day + '</div></div>';
      }
      return '<div class="dtp-month"><div class="dtp-nav" data-hover-class="dtp-press-round" data-dtp-prev><i class="glyph glyph-switch-left"></i></div>' +
        '<div class="dtp-month-label">' + cal.year + '年' + cal.month + '月</div>' +
        '<div class="dtp-nav" data-hover-class="dtp-press-round" data-dtp-next><i class="glyph glyph-switch-right"></i></div></div>' +
        '<div class="dtp-week">' + ['日', '一', '二', '三', '四', '五', '六'].map(function (w) { return '<div class="dtp-week-cell">' + w + '</div>'; }).join('') + '</div>' +
        '<div class="dtp-grid">' + cells + '</div>';
    }

    function wheelColumnHTML(model, key) {
      var items = model.items.map(function (v, index) {
        return '<div class="dtp-wheel-item" data-wheel-index="' + index + '">' + v + '</div>';
      }).join('');
      return '<div class="dtp-wheel" data-wheel="' + key + '">' +
        '<div class="dtp-wheel-pad"></div>' + items + '<div class="dtp-wheel-pad"></div></div>';
    }

    function timeHTML(opts) {
      var rowPx = opts.rowPx == null ? ROW_PX : opts.rowPx;
      var models = wheels(opts);
      return '<div class="dtp-wheels">' +
        '<div class="dtp-band" style="height:' + rowPx + 'px"></div>' +
        '<div class="sc-wheel-cols">' +
          wheelColumnHTML(models.hour, 'hour') +
          wheelColumnHTML(models.minute, 'minute') +
        '</div>' +
        '<div class="dtp-fade dtp-fade-top"></div><div class="dtp-fade dtp-fade-bottom"></div>' +
        '<div class="dtp-unit dtp-unit-a">时</div><div class="dtp-unit dtp-unit-b">分</div>' +
      '</div>' +
      '<div class="dtp-quicks"><div class="dtp-chip" data-hover-class="dtp-press-scale" data-dtp-add="15">+15 分</div>' +
        '<div class="dtp-chip" data-hover-class="dtp-press-scale" data-dtp-add="30">+30 分</div></div>';
    }

    /* 面板主体标记：mode 取 'date' 出月历、'time' 出两列滚轮与快捷钮 */
    function bodyHTML(mode, draft, opts) {
      opts = opts || {};
      return mode === 'date' ? dateHTML(draft, opts) : timeHTML(opts);
    }

    /* 把两列滚轮滚到草稿时间所在的居中行；不依赖弹层状态机 */
    function alignWheels(mask, draft, smooth, opts) {
      if (!mask || !draft || draft.mode !== 'time') return;
      opts = opts || {};
      var rowPx = opts.rowPx == null ? ROW_PX : opts.rowPx;
      var models = wheels(opts);
      ['hour', 'minute'].forEach(function (key) {
        var el = mask.querySelector('[data-wheel="' + key + '"]');
        var model = models[key];
        if (!el || !model) return;
        var baseIdx = model.base.indexOf(draft[key]);
        if (baseIdx < 0) return;
        var idx = model.offset + baseIdx;
        el.scrollTo({ top: idx * rowPx, behavior: smooth ? 'smooth' : 'auto' });
      });
    }

    /* 为面板内滚轮列绑定滚动回写与吸附、按下与点击判定；结束时按草稿对齐一次 */
    function wireWheels(mask, draft, hooks, opts) {
      if (!mask || !draft) return;
      opts = opts || {};
      var rowPx = opts.rowPx == null ? ROW_PX : opts.rowPx;
      var settleMs = opts.settleMs == null ? SETTLE_MS : opts.settleMs;
      var inputSel = opts.input || '[data-dtp-input]';
      var change = hooks && hooks.onChange;
      var models = wheels(opts);
      var list = mask.querySelectorAll('[data-wheel]');
      for (var i = 0; i < list.length; i++) {
        (function (el) {
          var key = el.getAttribute('data-wheel');
          var model = models[key];
          if (!model) return;
          function nearestIndex() {
            return Math.max(0, Math.min(model.items.length - 1, Math.round(el.scrollTop / rowPx)));
          }
          var settleTimer = null;
          var pressIndex = null;
          var pressX = 0;
          var pressY = 0;
          el.addEventListener('scroll', function () {
            var idx = nearestIndex();
            var baseIdx = ((idx % model.len) + model.len) % model.len;
            draft[key] = model.base[baseIdx];
            if (typeof change === 'function') change(key, draft);
            clearTimeout(settleTimer);
            settleTimer = setTimeout(function () {
              var settleIdx = nearestIndex();
              el.scrollTo({ top: settleIdx * rowPx, behavior: 'smooth' });
            }, settleMs);
          }, { passive: true });
          el.addEventListener('pointerdown', function (e) {
            pressIndex = nearestIndex();
            pressX = e.clientX;
            pressY = e.clientY;
          }, { passive: true });
          el.addEventListener('click', function (e) {
            var item = e.target.closest('[data-wheel-index]');
            if (!item) return;
            var idx = Number(item.getAttribute('data-wheel-index'));
            if (!Number.isInteger(idx)) return;
            var moved = Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10;
            var isCenterPress = pressIndex === idx && !moved;
            pressIndex = null;
            el.scrollTo({ top: idx * rowPx, behavior: 'smooth' });
            if (isCenterPress) {
              var input = mask.querySelector(inputSel);
              if (input) {
                input.focus();
                input.select();
              }
            }
          });
        })(list[i]);
      }
      requestAnimationFrame(function () { alignWheels(mask, draft, false, opts); });
    }

    return {
      rowPx: ROW_PX,
      loopMinSteps: LOOP_MIN_STEPS,
      settleMs: SETTLE_MS,
      hours: DEFAULT_HOURS,
      minutes: DEFAULT_MINUTES,
      toHalfWidth: toHalfWidth,
      sanitizeInput: sanitizeInput,
      parseDate: parseDate,
      parseTime: parseTime,
      calendar: calendar,
      shiftYm: shiftYm,
      buildWheel: buildWheel,
      wheels: wheels,
      dateValue: dateValue,
      timeValue: timeValue,
      applyDraft: applyDraft,
      bodyHTML: bodyHTML,
      alignWheels: alignWheels,
      wireWheels: wireWheels
    };
  })();

  /* ── 轻提示：常驻单节点，空即收起（:empty）；新替旧、计时归零 ────── */
  var toast = (function () {
    var el = null;
    var timer = null;
    var DWELL = 1800;      /* 14 字以内停留（ms） */
    var DWELL_MAX = 3600;  /* 长文案停留上限（ms） */
    var DWELL_STEP = 60;   /* 超出 14 字后每字加时（ms） */
    var DWELL_FREE = 14;

    function node() {
      if (el && el.parentNode) return el;
      el = doc.querySelector('[data-rtgo-toast]');
      if (!el) {
        el = doc.createElement('div');
        el.className = 'toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-atomic', 'true');
        el.setAttribute('data-rtgo-toast', '');
        doc.body.appendChild(el);
      }
      el.addEventListener('animationend', function (e) {
        if (e.animationName === 'toast-out') { el.classList.remove('is-leaving'); el.textContent = ''; }
      });
      return el;
    }

    function hide() {
      if (timer) { clearTimeout(timer); timer = null; }
      var t = node();
      if (!t.textContent || t.classList.contains('is-leaving')) return;
      t.classList.add('is-leaving');
    }

    function show(text, opts) {
      var t = node();
      var str = String(text == null ? '' : text);
      if (!str) { hide(); return; }
      t.textContent = str;
      t.classList.remove('is-leaving');
      t.style.animation = 'none';
      void t.offsetWidth;
      t.style.animation = '';
      var o = opts || {};
      var ms = o.duration != null ? Number(o.duration)
        : Math.min(DWELL_MAX, DWELL + Math.max(0, str.length - DWELL_FREE) * DWELL_STEP);
      if (timer) clearTimeout(timer);
      timer = setTimeout(hide, ms > 0 ? ms : DWELL);
    }

    return { init: function () { node(); }, show: show, hide: hide };
  })();

  global.RTGo = {
    press: press,
    sheet: sheet,
    menu: menu,
    relay: relay,
    scrollMemory: scrollMemory,
    dtp: dtp,
    toast: toast,
    readTokenMs: readTokenMs
  };
})(typeof window !== 'undefined' ? window : this);