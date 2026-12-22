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

  /* ── 日期时间选择器 ─────────────────────────────────────
     模型、月历、解析与滚轮由 RTGo.dtp 产出并接线，这里只同步草稿与表单值。
     「今天」取系统当前日期，「现在」取系统当前时间 HH:mm；与样板间的唯一差异：样板间的「现在」固定为样例 19:15。 */
  var dtpDraft = { mode: 'date', ym: '2026-12', day: 20, hour: '19', minute: '15' };
  var formState = { dateYm: '2026-12', dateDay: 20, dateLabel: '', dateSub: '', timeLabel: '19:15' };

  function todayInfo() {
    var d = new Date();
    var mm = pad2(d.getMonth() + 1);
    return { ym: d.getFullYear() + '-' + mm, day: d.getDate(), sub: mm + '-' + pad2(d.getDate()) };
  }

  function nowTime() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function dtpMask() { return $('[data-rtgo-sheet="dtp"]'); }

  function dtpInputValue() {
    return dtpDraft.mode === 'time' ? RTGo.dtp.timeValue(dtpDraft) : RTGo.dtp.dateValue(dtpDraft);
  }

  function setDtpInput(force) {
    var input = $('[data-dtp-input]');
    if (input && (force || document.activeElement !== input)) input.value = dtpInputValue();
  }

  function paintFormDateValue() {
    var el = $('[data-form-date-value]');
    if (!el) return;
    var html = formState.dateSub
      ? '<text class="is-now">' + formState.dateLabel + '</text><text class="dt-sub">' + formState.dateSub + '</text>'
      : '<text>' + formState.dateLabel + '</text>';
    el.innerHTML = html + '<span class="dt-chev"><i class="glyph glyph-caret-down"></i></span>';
  }

  function paintFormTimeValue() {
    var el = $('[data-form-time-value]');
    if (el) el.innerHTML = '<text>' + formState.timeLabel + '</text><span class="dt-chev"><i class="glyph glyph-caret-down"></i></span>';
  }

  function syncDtpDraftFromForm() {
    var d = dtpDraft;
    if (d.mode === 'date') {
      d.ym = formState.dateYm;
      d.day = formState.dateDay;
    } else {
      var parts = String(formState.timeLabel).split(':');
      d.hour = parts[0] || '19';
      d.minute = parts[1] || '15';
    }
  }

  function wireDtpWheels() {
    var mask = dtpMask();
    if (!mask) return;
    RTGo.dtp.wireWheels(mask, dtpDraft, {
      onChange: function () { setDtpInput(); }
    });
  }

  function alignDtpWheels(smooth) {
    var mask = dtpMask();
    if (!mask || dtpDraft.mode !== 'time' || !RTGo.sheet.isOpen('dtp')) return;
    RTGo.dtp.alignWheels(mask, dtpDraft, smooth);
  }

  function paintDtpBody() {
    var body = $('[data-dtp-body]');
    if (!body) return;
    body.innerHTML = RTGo.dtp.bodyHTML(dtpDraft.mode, dtpDraft, { today: todayInfo() });
    RTGo.press.refresh(body);
    if (dtpDraft.mode === 'time') wireDtpWheels();
  }

  function previewDtpInput(raw) {
    var d = dtpDraft;
    var parsed = d.mode === 'date' ? RTGo.dtp.parseDate(raw, RTGo.dtp.calendar(d.ym).year) : RTGo.dtp.parseTime(raw);
    if (!parsed || !RTGo.dtp.applyDraft(d, parsed)) return;
    if (d.mode === 'date') paintDtpBody();
    else alignDtpWheels(false);
  }

  function normalizeDtpInput() {
    var input = $('[data-dtp-input]');
    if (!input || !RTGo || !RTGo.dtp) return;
    var d = dtpDraft;
    var parsed = d.mode === 'date' ? RTGo.dtp.parseDate(input.value, RTGo.dtp.calendar(d.ym).year) : RTGo.dtp.parseTime(input.value);
    if (parsed) {
      RTGo.dtp.applyDraft(d, parsed);
      if (d.mode === 'date') paintDtpBody();
      else alignDtpWheels(false);
    }
    setDtpInput(true);
  }

  function updateDtpSheet() {
    var d = dtpDraft;
    var title = $('[data-dtp-title]');
    var quick = $('[data-dtp-quick]');
    var input = $('[data-dtp-input]');
    if (title) title.textContent = d.mode === 'date' ? '出发日期' : '出发时间';
    if (quick) quick.textContent = d.mode === 'date' ? '今天' : '现在';
    if (input) input.setAttribute('aria-label', d.mode === 'date' ? '输入出发日期' : '输入出发时间');
    setDtpInput(true);
    paintDtpBody();
  }

  function openDtp(mode) {
    if (!RTGo || !RTGo.dtp) return;
    dtpDraft.mode = mode === 'time' ? 'time' : 'date';
    syncDtpDraftFromForm();
    updateDtpSheet();
    RTGo.sheet.open('dtp');
    requestAnimationFrame(function () { alignDtpWheels(false); });
  }

  function commitDtp() {
    var d = dtpDraft;
    if (d.mode === 'date') {
      var cal = RTGo.dtp.calendar(d.ym);
      var today = todayInfo();
      formState.dateYm = d.ym;
      formState.dateDay = d.day;
      if (d.ym === today.ym && d.day === today.day) {
        formState.dateLabel = '今天';
        formState.dateSub = today.sub;
      } else {
        formState.dateLabel = cal.month + '月' + d.day + '日';
        formState.dateSub = '';
      }
      paintFormDateValue();
    } else {
      formState.timeLabel = d.hour + ':' + d.minute;
      paintFormTimeValue();
    }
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

    var dtpPrev = e.target.closest('[data-dtp-prev]');
    var dtpNext = e.target.closest('[data-dtp-next]');
    if (dtpPrev || dtpNext) {
      dtpDraft.ym = RTGo.dtp.shiftYm(dtpDraft.ym, dtpPrev ? -1 : 1);
      dtpDraft.day = Math.min(dtpDraft.day, RTGo.dtp.calendar(dtpDraft.ym).days);
      paintDtpBody();
      setDtpInput(true);
      return;
    }

    var dayCell = e.target.closest('[data-dtp-day]');
    if (dayCell) {
      if (dayCell.getAttribute('data-dtp-ym')) dtpDraft.ym = dayCell.getAttribute('data-dtp-ym');
      dtpDraft.day = Number(dayCell.getAttribute('data-dtp-day'));
      paintDtpBody();
      setDtpInput(true);
      return;
    }

    var dtpQuick = e.target.closest('[data-dtp-quick]');
    if (dtpQuick) {
      if (dtpDraft.mode === 'date') {
        var td = todayInfo();
        dtpDraft.ym = td.ym;
        dtpDraft.day = td.day;
      } else {
        var nt = nowTime().split(':');
        dtpDraft.hour = nt[0];
        dtpDraft.minute = nt[1];
      }
      commitDtp();
      if (RTGo) RTGo.sheet.close('dtp');
      return;
    }

    var addChip = e.target.closest('[data-dtp-add]');
    if (addChip) {
      var add = Number(addChip.getAttribute('data-dtp-add') || 15);
      var total = (Number(dtpDraft.hour) * 60 + Number(dtpDraft.minute) + add) % 1440;
      dtpDraft.hour = pad2(Math.floor(total / 60));
      dtpDraft.minute = pad2(total % 60);
      setDtpInput(true);
      alignDtpWheels(true);
      return;
    }

    var dtpConfirm = e.target.closest('[data-dtp-confirm]');
    if (dtpConfirm) {
      normalizeDtpInput();
      commitDtp();
      if (RTGo) RTGo.sheet.close('dtp');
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
    if (RTGo && RTGo.dtp && e.target && e.target.matches && e.target.matches('[data-dtp-input]')) {
      var raw = RTGo.dtp.sanitizeInput(dtpDraft.mode, e.target.value);
      if (raw !== e.target.value) e.target.value = raw;
      previewDtpInput(raw);
    }
  });

  document.addEventListener('focusin', function (e) {
    if (e.target && e.target.matches && e.target.matches('[data-dtp-input]')) e.target.select();
  });

  document.addEventListener('focusout', function (e) {
    if (e.target && e.target.matches && e.target.matches('[data-dtp-input]')) normalizeDtpInput();
  });

  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.closest && e.target.closest('[data-dtp-input]') && e.key === 'Enter') {
      e.preventDefault();
      normalizeDtpInput();
      e.target.blur();
      return;
    }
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