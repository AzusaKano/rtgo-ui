/* 整页模板共用演示脚本：主题三选一、菜单、按压刷新、示例页交互与弹层接线。
   依赖同目录上一级的 rtgo.js（window.RTGo）；不依赖任何数据脚本。 */
(function () {
  'use strict';

  var RTGo = window.RTGo || null;
  var THEME_KEY = 'rtgo-showcase-theme';
  var THEME_LABEL = { auto: '跟随系统', light: '浅色', dark: '深色' };
  var THEME_DESC = { auto: '与系统外观保持一致', light: '始终使用浅色', dark: '始终使用深色' };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function normalizeTheme(v) { return v === 'light' || v === 'dark' ? v : 'auto'; }
  function pad2(n) { return String(n).padStart(2, '0'); }

  var theme = 'auto';
  try { theme = normalizeTheme(localStorage.getItem(THEME_KEY) || 'auto'); } catch (e) {}

  function applyTheme(mode) {
    document.body.classList.remove('theme-dark', 'theme-light');
    if (mode === 'light' || mode === 'dark') document.body.classList.add('theme-' + mode);
  }

  function syncThemeUI() {
    $all('[data-theme-option]').forEach(function (btn) {
      var on = btn.getAttribute('data-theme-option') === theme;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    $all('[data-theme-row]').forEach(function (row) {
      var id = row.getAttribute('data-theme-row');
      var on = id === theme;
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      var chk = row.querySelector('.nb-row-chk');
      if (chk) chk.classList.toggle('is-on', on);
      var sub = row.querySelector('[data-theme-sub]');
      if (sub) sub.textContent = THEME_DESC[id] || '';
    });
    $all('[data-settings-theme-sub]').forEach(function (el) {
      el.textContent = '当前：' + (THEME_LABEL[theme] || theme);
    });
    var menu = document.getElementById('menuLayer');
    if (menu) {
      $all('[data-theme]', menu).forEach(function (btn) {
        var on = btn.getAttribute('data-theme') === theme;
        btn.classList.toggle('is-checked', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
        var ck = btn.querySelector('.menu-check');
        if (ck) ck.innerHTML = on ? '<i class="check-glyph"></i>' : '';
      });
    }
  }

  function setTheme(mode) {
    theme = normalizeTheme(mode);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    applyTheme(theme);
    syncThemeUI();
  }

  /* ── 菜单 ─────────────────────────────────────────────── */
  var menuLayer = document.getElementById('menuLayer');
  var menuPanel = menuLayer ? menuLayer.querySelector('.menu') : null;
  function menuIsOpen() { return !!(menuLayer && !menuLayer.hidden && !menuLayer.classList.contains('is-closing')); }

  function initMenu() {
    if (!menuLayer || !menuPanel || !RTGo) return;
    RTGo.menu.init({ layer: menuLayer, panel: menuPanel });
    RTGo.press.refresh(menuPanel);
    menuLayer.addEventListener('click', function (e) {
      if (!e.target.closest('.menu')) RTGo.menu.close(false);
    });
    menuPanel.addEventListener('click', function (e) {
      var item = e.target.closest('.menu-item');
      if (!item) return;
      var t = item.getAttribute('data-theme');
      if (t) { setTheme(t); return; }
      var href = item.getAttribute('data-href');
      if (href) { RTGo.menu.close(false); window.location.href = href; }
    });
  }

  /* ── 表单相关 ─────────────────────────────────────────── */
  var stationTarget = 'origin';

  function stationSearch() { return $('[data-station-search]'); }

  function filterStations() {
    var listEl = $('[data-station-list]');
    if (!listEl) return;
    var input = stationSearch();
    var q = input ? input.value.trim() : '';
    var active = $('.station-line-chip.active');
    var line = active ? active.getAttribute('data-station-line') : '';
    var shown = 0;
    $all('.station-picker-item', listEl).forEach(function (item) {
      var lines = (item.getAttribute('data-lines') || '').split(',');
      var hay = item.textContent || '';
      var ok = (!line || lines.indexOf(line) >= 0) && (!q || hay.indexOf(q) >= 0);
      item.hidden = !ok;
      if (ok) shown++;
    });
    var empty = $('[data-station-empty]', listEl);
    if (empty) empty.hidden = shown > 0;
    var clear = $('[data-station-clear]');
    if (clear) clear.hidden = !q;
  }

  function setStationValue(which, value) {
    var el = $('[data-station-value="' + which + '"]');
    if (el) { el.textContent = value; el.classList.remove('is-empty'); }
  }

  function swapStations() {
    var a = $('[data-station-value="origin"]');
    var b = $('[data-station-value="dest"]');
    if (!a || !b) return;
    var tmp = a.textContent;
    a.textContent = b.textContent;
    b.textContent = tmp;
  }

  function activeDtpView() { return $('[data-dtp-view]:not([hidden])'); }
  function activeDtpMode() { var v = activeDtpView(); return v ? v.getAttribute('data-dtp-view') : 'date'; }

  function parseDtp(mode, value) {
    if (window.tplParseDtp && typeof window.tplParseDtp[mode] === 'function') return window.tplParseDtp[mode](value);
    var s = String(value || '').trim();
    if (mode === 'date') {
      var m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
    }
    var t = s.match(/^(\d{1,2}):(\d{2})$/);
    return t && Number(t[1]) < 24 && Number(t[2]) < 60 ? pad2(t[1]) + ':' + t[2] : '';
  }

  function setDtpInput(value, parsed) {
    var input = $('[data-dtp-input]');
    if (!input) return;
    input.value = value;
    input.dataset.parsed = parsed || '';
  }

  function openDtp(mode) {
    var viewDate = $('[data-dtp-view="date"]');
    var viewTime = $('[data-dtp-view="time"]');
    if (viewDate) viewDate.hidden = mode !== 'date';
    if (viewTime) viewTime.hidden = mode !== 'time';
    var title = $('[data-dtp-title]');
    if (title) title.textContent = mode === 'date' ? '出发日期' : '出发时间';
    var quick = $('[data-dtp-quick]');
    if (quick) quick.textContent = mode === 'date' ? '今天' : '现在';
    var input = $('[data-dtp-input]');
    if (input) input.setAttribute('aria-label', mode === 'date' ? '输入出发日期' : '输入出发时间');
    if (mode === 'date') setDtpInput('2026-12-20', '2026-12-20');
    else {
      var cur = $('[data-form-time-text]');
      var tv = cur ? cur.textContent.trim() : '19:15';
      setDtpInput(tv, parseDtp('time', tv) || tv);
    }
    if (RTGo) RTGo.sheet.open('dtp');
  }

  function commitDtp(mode, value) {
    var parsed = parseDtp(mode, value);
    if (!parsed) return false;
    if (mode === 'date') {
      var p = parsed.split('-');
      var out = $('[data-form-date-text]');
      if (out) out.textContent = Number(p[1]) + '月' + Number(p[2]) + '日';
    } else {
      var t = $('[data-form-time-text]');
      if (t) t.textContent = parsed;
    }
    return true;
  }

  /* ── 状态 / 进度 ──────────────────────────────────────── */
  function setState(name) {
    $all('[data-state-toggle]').forEach(function (btn) {
      var on = btn.getAttribute('data-state-toggle') === name;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $all('[data-state-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-state-panel') !== name;
    });
  }

  function stepProgress(btn) {
    var host = btn.closest('.sc-dl-row, .sc-ring-demo');
    if (!host) return;
    var ring = host.querySelector('.progress-ring');
    var line = host.querySelector('.progress-line');
    var target = ring || line;
    if (!target) return;
    var raw = (target.style.getPropertyValue('--p') || '').replace('%', '').trim();
    var cur = parseFloat(raw);
    if (!isFinite(cur)) cur = 0;
    var next = cur >= 100 ? 0 : Math.min(100, cur + 10);
    target.style.setProperty('--p', line ? next + '%' : String(next));
    var playingNow = btn.getAttribute('data-playing') !== '1';
    btn.setAttribute('data-playing', playingNow ? '1' : '0');
    var icon = btn.querySelector('i.glyph');
    if (icon) {
      var cls = icon.className;
      if (playingNow) {
        cls = cls.replace('glyph-play-bare', 'glyph-pause-bare').replace(/\bglyph-play\b/, 'glyph-pause');
      } else {
        cls = cls.replace('glyph-pause-bare', 'glyph-play-bare').replace(/\bglyph-pause\b/, 'glyph-play');
      }
      icon.className = cls;
    }
    btn.setAttribute('aria-label', playingNow ? '暂停' : '继续');
  }

  /* ── 文档级点击与输入 ─────────────────────────────────── */
  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('.menu-trigger');
    if (trigger) {
      e.preventDefault();
      if (!menuLayer || !RTGo) return;
      if (menuIsOpen()) {
        if (trigger.classList.contains('is-open')) RTGo.menu.close(true);
        else { RTGo.menu.closeNow(); RTGo.menu.open(trigger); }
      } else RTGo.menu.open(trigger);
      return;
    }
    if (menuIsOpen() && !e.target.closest('#menuLayer')) RTGo.menu.close(false);

    var expand = e.target.closest('[data-expand]');
    if (expand) {
      e.preventDefault();
      e.stopPropagation();
      var card = expand.closest('.route-card');
      var preview = card ? card.querySelector('.preview') : null;
      if (preview) preview.classList.toggle('is-hidden');
      var open = expand.getAttribute('aria-expanded') === 'true';
      expand.setAttribute('aria-expanded', open ? 'false' : 'true');
      return;
    }

    var themeOpt = e.target.closest('[data-theme-option]');
    if (themeOpt) {
      setTheme(themeOpt.getAttribute('data-theme-option'));
      return;
    }

    var themeRow = e.target.closest('[data-theme-row]');
    if (themeRow) {
      setTheme(themeRow.getAttribute('data-theme-row'));
      return;
    }

    var sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      var bar = sortBtn.closest('.toolbar');
      if (bar) {
        $all('[data-sort]', bar).forEach(function (b) {
          var on = b === sortBtn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      return;
    }

    var formTab = e.target.closest('[data-form-tab]');
    if (formTab) {
      var group = formTab.closest('.toolbar-inner');
      if (group) $all('[data-form-tab]', group).forEach(function (b) { b.classList.toggle('active', b === formTab); });
      return;
    }

    var swap = e.target.closest('[data-station-swap]');
    if (swap) { swapStations(); return; }

    var recentDel = e.target.closest('[data-recent-del]');
    if (recentDel) {
      e.stopPropagation();
      var combo = recentDel.closest('.recent-combo');
      if (combo) combo.remove();
      return;
    }

    var recentUse = e.target.closest('[data-recent-use]');
    if (recentUse) {
      var from = recentUse.getAttribute('data-from') || '';
      var to = recentUse.getAttribute('data-to') || '';
      if (from) setStationValue('origin', from);
      if (to) setStationValue('dest', to);
      return;
    }

    var recentClear = e.target.closest('[data-recent-clear]');
    if (recentClear) {
      if (RTGo) RTGo.sheet.open('confirm');
      return;
    }

    var confirmOk = e.target.closest('[data-confirm-ok]');
    if (confirmOk) {
      $all('.recent-combo').forEach(function (el) { el.remove(); });
      var wrap = $('.recent-scroll-wrap');
      if (wrap) wrap.hidden = true;
      var clearBtn = $('[data-recent-clear]');
      if (clearBtn) clearBtn.hidden = true;
      if (RTGo) RTGo.sheet.close('confirm');
      return;
    }

    var openStation = e.target.closest('[data-open-station]');
    if (openStation) {
      stationTarget = openStation.getAttribute('data-open-station') || 'origin';
      var title = $('[data-station-title]');
      if (title) title.textContent = stationTarget === 'origin' ? '选择出发站' : '选择到达站';
      var search = stationSearch();
      if (search) search.value = '';
      $all('.station-line-chip').forEach(function (c) { c.classList.remove('active'); });
      $all('.station-picker-item').forEach(function (it) { it.hidden = false; });
      var empty = $('[data-station-empty]');
      if (empty) empty.hidden = true;
      var clr = $('[data-station-clear]');
      if (clr) clr.hidden = true;
      if (RTGo) RTGo.sheet.open('station');
      return;
    }

    var pick = e.target.closest('[data-pick-station]');
    if (pick) {
      var name = pick.getAttribute('data-pick-station') || '';
      if (name) setStationValue(stationTarget, name);
      if (RTGo) RTGo.sheet.close('station');
      return;
    }

    var lineChip = e.target.closest('[data-station-line]');
    if (lineChip) {
      var wasOn = lineChip.classList.contains('active');
      $all('.station-line-chip').forEach(function (c) { c.classList.remove('active'); });
      if (!wasOn) lineChip.classList.add('active');
      filterStations();
      return;
    }

    var stationClear = e.target.closest('[data-station-clear]');
    if (stationClear) {
      var si = stationSearch();
      if (si) { si.value = ''; si.focus(); }
      filterStations();
      return;
    }

    var openDtpBtn = e.target.closest('[data-open-dtp]');
    if (openDtpBtn) {
      openDtp(openDtpBtn.getAttribute('data-open-dtp') === 'time' ? 'time' : 'date');
      return;
    }

    var dtpQuick = e.target.closest('[data-dtp-quick]');
    if (dtpQuick) {
      var qMode = activeDtpMode();
      if (qMode === 'date') {
        setDtpInput('2026-12-22', '2026-12-22');
        commitDtp('date', '2026-12-22');
      } else {
        setDtpInput('19:15', '19:15');
        commitDtp('time', '19:15');
      }
      if (RTGo) RTGo.sheet.close('dtp');
      return;
    }

    var dayCell = e.target.closest('[data-dtp-day]');
    if (dayCell) {
      $all('.dtp-cell').forEach(function (c) { c.classList.remove('is-selected'); });
      dayCell.classList.add('is-selected');
      var day = dayCell.getAttribute('data-dtp-day');
      var dval = '2026-12-' + pad2(Number(day));
      setDtpInput(dval, dval);
      return;
    }

    var addChip = e.target.closest('[data-dtp-add]');
    if (addChip) {
      var input = $('[data-dtp-input]');
      if (!input) return;
      var curT = parseDtp('time', input.value);
      if (!curT) return;
      var parts = curT.split(':');
      var add = Number(addChip.getAttribute('data-dtp-add') || 15);
      var total = (Number(parts[0]) * 60 + Number(parts[1]) + add) % 1440;
      var nextT = pad2(Math.floor(total / 60)) + ':' + pad2(total % 60);
      setDtpInput(nextT, nextT);
      return;
    }

    var dtpConfirm = e.target.closest('[data-dtp-confirm]');
    if (dtpConfirm) {
      var mode = activeDtpMode();
      var dtpInput = $('[data-dtp-input]');
      var val = dtpInput ? dtpInput.value : '';
      var ok = commitDtp(mode, val);
      if (ok && RTGo) RTGo.sheet.close('dtp');
      return;
    }

    var retry = e.target.closest('[data-states-retry]');
    if (retry) { setState('loaded'); return; }

    var stateBtn = e.target.closest('[data-state-toggle]');
    if (stateBtn) { setState(stateBtn.getAttribute('data-state-toggle')); return; }

    var noticeToggle = e.target.closest('[data-notice-toggle]');
    if (noticeToggle) {
      var body = noticeToggle.closest('.notice-strip').querySelector('.notice-body');
      if (body) {
        body.hidden = !body.hidden;
        noticeToggle.setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
      }
      return;
    }

    var noticeClose = e.target.closest('[data-notice-close]');
    if (noticeClose) {
      var strip = noticeClose.closest('.notice-strip');
      if (strip) strip.hidden = true;
      return;
    }

    var quiet = e.target.closest('[data-quiet-refresh]');
    if (quiet) {
      var qtext = $('[data-quiet-text]');
      var done = quiet.getAttribute('data-done') === '1';
      if (qtext) qtext.textContent = done ? (quiet.getAttribute('data-quiet-idle') || '线路数据为 2026-11-03 的查询记录，非实时') : '线路数据已刷新 · 刚刚';
      quiet.setAttribute('data-done', done ? '0' : '1');
      quiet.textContent = done ? '刷新' : '已刷新';
      return;
    }

    var prog = e.target.closest('[data-progress-toggle]');
    if (prog) { stepProgress(prog); return; }

    var scrollAbout = e.target.closest('[data-scroll-about]');
    if (scrollAbout) {
      var about = document.getElementById('about');
      if (about) about.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    var scrollTop = e.target.closest('[data-scroll-top]');
    if (scrollTop) {
      var sc = document.getElementById('screenScroll');
      if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    var hrefEl = e.target.closest('[data-href]');
    if (hrefEl && !hrefEl.closest('#menuLayer')) {
      window.location.href = hrefEl.getAttribute('data-href');
      return;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.matches && e.target.matches('[data-station-search]')) filterStations();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (menuIsOpen() && RTGo) RTGo.menu.close(true);
      if (RTGo) ['station', 'dtp', 'confirm'].forEach(function (k) { if (RTGo.sheet.isOpen(k)) RTGo.sheet.close(k); });
    }
  });

  /* ── 启动 ─────────────────────────────────────────────── */
  applyTheme(theme);
  syncThemeUI();
  initMenu();
  var sheets = document.getElementById('sheets');
  if (sheets && RTGo) {
    RTGo.sheet.init({ root: sheets });
    RTGo.press.refresh(sheets);
  }
  if (RTGo) RTGo.press.refresh(document);
  var quietBtn = $('[data-quiet-refresh]');
  if (quietBtn) {
    var qt = $('[data-quiet-text]');
    if (qt) quietBtn.setAttribute('data-quiet-idle', qt.textContent);
  }
})();