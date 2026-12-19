/* Slate 样板间 —— 壳、hash 路由、主题 store、菜单、基础页、模式页与设置页
   纯原生 JS，无构建、无 fetch。 */

(function () {
  'use strict';

  var DATA = window.SHOWCASE;
  var THEME_KEY = 'rtgo-showcase-theme';
  var app = document.getElementById('app');
  var overlays = document.getElementById('overlays');
  var menuLayer = document.getElementById('menuLayer');
  var menuPanel = menuLayer.querySelector('.menu');

  /* ── 断点门槛：从令牌口径读，不重复写魔法数 ─────────────── */
  function readTokenPx(name, fallback) {
    var raw = getComputedStyle(document.body).getPropertyValue(name);
    var n = parseFloat(raw);
    return isFinite(n) && n > 0 ? n : fallback;
  }
  var LARGE_MIN = readTokenPx('--page-max', 780);
  var DUAL_MIN = readTokenPx('--two-col-min', 790);
  var mqLarge = window.matchMedia('(min-width:' + LARGE_MIN + 'px)');
  var mqDual = window.matchMedia('(min-width:' + DUAL_MIN + 'px)');

  function getBand() {
    var large = mqLarge.matches;
    var dual = mqDual.matches;
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      large: large,
      dual: dual,
      key: (large ? 'L' : 'S') + (dual ? 'D' : 's')
    };
  }
  var lastBandKey = '';

  /* ── 主题 store ─────────────────────────────────────────── */
  function normalizeTheme(mode) {
    for (var i = 0; i < DATA.themes.length; i++) {
      if (DATA.themes[i].id === mode) return mode;
    }
    return 'auto';
  }

  var savedTheme = 'auto';
  try { savedTheme = localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) {}

  var store = {
    theme: normalizeTheme(savedTheme),
    route: '/basics',
    sort: 'best'
  };

  function applyTheme(mode) {
    document.body.classList.remove('theme-dark', 'theme-light');
    if (mode === 'light' || mode === 'dark') document.body.classList.add('theme-' + mode);
  }

  function setTheme(mode) {
    store.theme = normalizeTheme(mode);
    try { localStorage.setItem(THEME_KEY, store.theme); } catch (e) {}
    applyTheme(store.theme);
    syncThemeUI();
    syncSwatchValues();
    paintThemeRows();
    updateLive(getBand());
  }

  function themeLabel(id) {
    for (var i = 0; i < DATA.themes.length; i++) {
      if (DATA.themes[i].id === id) return DATA.themes[i].label;
    }
    return id;
  }

  function syncThemeUI() {
    document.querySelectorAll('[data-theme-option]').forEach(function (btn) {
      var on = btn.dataset.themeOption === store.theme;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    menuPanel.querySelectorAll('[data-theme]').forEach(function (btn) {
      var on = btn.dataset.theme === store.theme;
      btn.classList.toggle('is-checked', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
      var check = btn.querySelector('.menu-check');
      if (check) check.innerHTML = on ? '<i class="check-glyph"></i>' : '';
    });
  }

  /* ── 数据小工具 ─────────────────────────────────────────── */
  function lineOf(id) {
    return DATA.lines[id] || { color: '#9aa2b3', onLight: false, name: '' };
  }
  function patternOf(id) {
    for (var i = 0; i < DATA.patterns.length; i++) {
      if (DATA.patterns[i].id === id) return DATA.patterns[i];
    }
    return null;
  }

  /* ── 路由表 ────────────────────────────────────────────── */
  var ROOT_PAGES = {
    '/basics': {
      id: 'basics',
      title: 'Slate 样板间',
      tabs: true,
      activeTab: 'basics',
      render: renderBasics
    },
    '/patterns': {
      id: 'patterns',
      title: '模式',
      tabs: true,
      activeTab: 'patterns',
      render: renderPatternsRoot
    },
    '/settings': {
      id: 'settings',
      title: '设置',
      tabs: true,
      activeTab: 'settings',
      render: renderSettings
    }
  };

  var STACK_PAGES = {
    '/patterns/routes': {
      id: 'routes',
      patternId: 'routes',
      tabs: false,
      title: '路线方案',
      sub: DATA.demo.origin + ' → ' + DATA.demo.dest + ' · ' + DATA.demo.dateLabel + ' ' + DATA.demo.time + ' · ' + DATA.routes.length + ' 个方案',
      headTitle: '路线方案',
      headSub: DATA.demo.origin + ' → ' + DATA.demo.dest + ' · ' + DATA.demo.dateLabel + ' ' + DATA.demo.time,
      parent: '#/patterns',
      render: renderRoutes
    },
    '/patterns/route-detail': {
      id: 'route-detail',
      patternId: 'routes',
      tabs: false,
      title: DATA.detail.title,
      sub: DATA.detail.sub,
      headTitle: DATA.detail.title,
      headSub: DATA.detail.sub,
      parent: '#/patterns/routes',
      render: renderRouteDetail
    },
    '/patterns/timetable': {
      id: 'timetable',
      patternId: 'timetable',
      tabs: false,
      title: '城际时刻表',
      sub: DATA.timetable.from + ' → ' + DATA.timetable.to + ' · ' + DATA.timetable.dateLabel + ' · ' + DATA.timetable.trains.length + ' 趟',
      headTitle: '城际时刻表',
      headSub: DATA.timetable.from + ' → ' + DATA.timetable.to + ' · ' + DATA.timetable.dateLabel,
      parent: '#/patterns',
      render: renderTimetable
    },
    '/patterns/form': {
      id: 'form',
      patternId: 'form',
      tabs: false,
      title: '表单与弹层',
      sub: '选站、日期时间、确认框与票务指南',
      headTitle: '表单与弹层',
      headSub: '选站、日期时间、确认框与票务指南',
      parent: '#/patterns',
      render: renderForm
    },
    '/patterns/states': {
      id: 'states',
      patternId: 'states',
      tabs: false,
      title: '状态与进度',
      sub: '骨架、空态、错误态、选择栏与环形进度',
      headTitle: '状态与进度',
      headSub: '骨架、空态、错误态、选择栏与环形进度',
      parent: '#/patterns',
      render: renderStates
    }
  };

  /* 设置栈：与模式栈同一套「返回 + 标题接力」，但不并排（设置没有主从关系） */
  var SETTINGS_STACK = {
    '/settings/theme': {
      id: 'theme',
      tabs: false,
      title: '外观',
      headTitle: '外观',
      parent: '#/settings',
      render: renderThemePage
    },
    '/settings/about': {
      id: 'about',
      tabs: false,
      title: '关于',
      headTitle: '关于',
      parent: '#/settings',
      render: renderAbout
    }
  };

  function normalizePath(hash) {
    var h = hash || location.hash || '';
    if (h.indexOf('#/') !== 0) return '/basics';
    var path = h.slice(1).replace(/\/+$/, '');
    return path === '' ? '/basics' : path;
  }

  function resolveView(path, band) {
    if (path === '/settings' || path.indexOf('/settings/') === 0) {
      if (path === '/settings') return { mode: 'single', page: ROOT_PAGES['/settings'] };
      return { mode: 'single', page: SETTINGS_STACK[path] || ROOT_PAGES['/settings'] };
    }
    if (path === '/patterns' || path.indexOf('/patterns/') === 0) {
      var root = ROOT_PAGES['/patterns'];
      var stack = null;
      if (path !== '/patterns') {
        stack = STACK_PAGES[path] || null;
        if (!stack) {
          stack = {
            id: path.split('/')[2] || 'unknown',
            patternId: null,
            tabs: false,
            title: '模式',
            headTitle: '模式',
            parent: '#/patterns',
            render: renderPlaceholder
          };
        }
      }
      if (band.dual) {
        return { mode: 'dual', root: root, stack: stack, patternId: stack ? stack.patternId : null };
      }
      return { mode: 'single', page: stack || root, patternId: stack ? stack.patternId : null };
    }
    var page = ROOT_PAGES[path];
    if (!page) {
      var seg = path.split('/')[1];
      page = seg && ROOT_PAGES['/' + seg] ? ROOT_PAGES['/' + seg] : ROOT_PAGES['/basics'];
    }
    return { mode: 'single', page: page };
  }

  /* ── 渲染：壳（顶栏 / 坞 / 动作落点）────────────────────── */
  function menuTrigger(where) {
    return '<button class="icon-btn menu-trigger" type="button" data-menu-anchor="' + where + '"' +
      ' aria-label="更多" aria-haspopup="menu" aria-expanded="false" data-hover-class="press">' +
      '<i class="glyph glyph-more-disc"></i></button>';
  }

  function renderTabs(active) {
    return DATA.tabs.map(function (tab) {
      var on = tab.id === active;
      return '<div class="cell' + (on ? ' on' : '') + '" role="link" tabindex="0"' +
        (on ? ' aria-current="page"' : '') +
        ' data-route="' + tab.href + '" data-hover-class="press-flat">' +
        '<i class="bn-ico ' + tab.icon + '"></i><span>' + tab.label + '</span></div>';
    }).join('');
  }

  function topbarHTML(page, rightActions) {
    return '<div class="ios-fixed-topbar is-translucent">' +
      '<div class="topbar-main">' +
        '<div class="title">' + page.title + '</div>' +
        (page.sub ? '<div class="sub">' + page.sub + '</div>' : '') +
      '</div>' +
      (rightActions ? '<div class="topbar-actions">' + rightActions + '</div>' : '') +
    '</div>';
  }

  function renderChrome(page, band, opts) {
    opts = opts || {};
    var pane = !!opts.pane;

    if (page.tabs) {
      var top = topbarHTML(page, !band.large ? menuTrigger('topbar') : '');
      var dock = '<div class="bnav' + (pane ? ' is-pane' : '') + (band.large ? ' has-acts' : '') + '">' +
        renderTabs(page.activeTab) +
        (band.large ? '<div class="bn-acts">' + menuTrigger('dock') + '</div>' : '') +
        '</div>';
      return { topbar: top, dock: dock, bodyClass: 'has-topbar', headInFlow: false };
    }

    if (!band.large) {
      var top2 = '<div class="ios-fixed-topbar is-translucent">' +
        '<button class="back" type="button" aria-label="返回" data-back="' + (page.parent || '#/patterns') + '" data-hover-class="press">' +
          '<i class="glyph glyph-back"></i></button>' +
        '<div class="topbar-main">' +
          '<div class="title">' + page.title + '</div>' +
          (page.sub ? '<div class="sub">' + page.sub + '</div>' : '') +
        '</div>' +
        '<div class="topbar-actions">' + menuTrigger('topbar') + '</div>' +
      '</div>';
      return { topbar: top2, dock: '', bodyClass: 'has-topbar is-dockless', headInFlow: false };
    }

    var slotSub = page.headSub || page.sub || '';
    var dock2 = '<div class="bnav' + (pane ? ' is-pane' : '') + ' has-acts">' +
      '<button class="icon-btn" type="button" aria-label="返回" data-back="' + (page.parent || '#/patterns') + '" data-hover-class="press">' +
        '<i class="glyph glyph-back"></i></button>' +
      '<div class="t-slot"><div class="t">' + (page.headTitle || page.title) + '</div>' +
        (slotSub ? '<div class="s">' + slotSub + '</div>' : '') + '</div>' +
      '<div class="bn-acts">' + menuTrigger('dock') + '</div>' +
    '</div>';
    return { topbar: '', dock: dock2, bodyClass: '', headInFlow: true };
  }

  function headBlock(page) {
    return '<div class="head"><div class="t">' + (page.headTitle || page.title) + '</div>' +
      (page.headSub || page.sub ? '<div class="s">' + (page.headSub || page.sub) + '</div>' : '') + '</div>';
  }

  /* ── 基础页（P1）────────────────────────────────────────── */
  function renderBasics() {
    var themeChips = DATA.themes.map(function (t) {
      var on = t.id === store.theme;
      return '<button class="chip' + (on ? ' active' : '') + '" type="button" role="radio"' +
        ' aria-checked="' + (on ? 'true' : 'false') + '" data-theme-option="' + t.id + '"' +
        ' data-hover-class="press">' + t.label + '</button>';
    }).join('');

    var swatches = DATA.swatches.map(function (s) {
      return '<div class="sc-swatch">' +
        '<div class="sc-swatch-color" data-swatch-color style="background:var(' + s.token + ')"></div>' +
        '<div class="sc-swatch-name">' + s.label + '</div>' +
        '<div class="sc-swatch-meta">' + s.token + ' · <span data-swatch-val>—</span></div>' +
      '</div>';
    }).join('');

    var typeRows = DATA.typeScale.map(function (t) {
      return '<li class="sc-type-row">' +
        '<span class="sc-type-sample" style="font-size:var(' + t.token + ');font-weight:' + t.weight + '">' + t.sample + '</span>' +
        '<span class="sc-type-meta">' + t.label + '</span>' +
      '</li>';
    }).join('');

    return '' +
      '<section class="sc-sec">' +
        '<div class="sc-h">外观</div>' +
        '<div class="panel">' +
          '<div class="sc-chip-row" role="radiogroup" aria-label="外观">' + themeChips + '</div>' +
          '<div class="sc-hint">跟随系统时按系统配色显示。</div>' +
        '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">色彩令牌</div>' +
        '<div class="panel">' +
          '<div class="sc-swatch-grid">' + swatches + '</div>' +
        '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">字阶</div>' +
        '<div class="panel">' +
          '<ul class="sc-type-list">' + typeRows + '</ul>' +
        '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">形状与投影</div>' +
        '<div class="panel">' +
          '<div class="sc-shape-grid">' +
            '<div class="sc-shape"><div class="sc-shape-box" style="border-radius:var(--radius-card)">24</div><div class="sc-shape-name">圆角 · 卡片</div><div class="sc-shape-meta">--radius-card</div></div>' +
            '<div class="sc-shape"><div class="sc-shape-box" style="border-radius:var(--radius-box)">16</div><div class="sc-shape-name">圆角 · 盒</div><div class="sc-shape-meta">--radius-box</div></div>' +
            '<div class="sc-shape"><div class="sc-shape-box" style="border-radius:var(--radius-ctrl)">14</div><div class="sc-shape-name">圆角 · 控件</div><div class="sc-shape-meta">--radius-ctrl</div></div>' +
            '<div class="sc-shape"><div class="sc-shape-box" style="border-radius:var(--radius-inner)">12</div><div class="sc-shape-name">圆角 · 内层</div><div class="sc-shape-meta">--radius-inner</div></div>' +
          '</div>' +
          '<div class="sc-shadow-row">' +
            '<div class="sc-shadow"><div class="sc-shadow-box sc-shadow-card">卡片</div><div class="sc-shadow-name">卡片投影</div><div class="sc-shadow-meta">--shadow-card</div></div>' +
            '<div class="sc-shadow"><div class="sc-shadow-box sc-shadow-pop">浮层</div><div class="sc-shadow-name">浮层投影</div><div class="sc-shadow-meta">--shadow-pop</div></div>' +
            '<div class="sc-shadow"><div class="sc-shadow-box sc-shadow-menu">菜单</div><div class="sc-shadow-name">菜单投影</div><div class="sc-shadow-meta">--shadow-menu</div></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">当前形态</div>' +
        '<div class="panel">' +
          liveRow('viewport', '视口宽') +
          liveRow('band', '形态档位') +
          liveRow('action', '圆钮落点') +
          liveRow('dock', '坞内容') +
          liveRow('topbar', '顶栏') +
          liveRow('title', '标题位置') +
          liveRow('theme', '当前外观') +
        '</div>' +
      '</section>';
  }

  function liveRow(key, label) {
    return '<div class="sc-live-row"><span class="sc-live-label">' + label + '</span>' +
      '<span class="sc-live-val" data-live="' + key + '">—</span></div>';
  }

  function renderPlaceholder() {
    return '<div class="panel"><div class="empty">没有找到这一页</div></div>';
  }

  /* ── 模式根页（列表径 / 双栏左栏）────────────────────────── */
  function renderPatternsRoot(opts) {
    opts = opts || {};
    var selected = opts.selectedId;
    var dual = !!opts.dual;
    var cards = DATA.patterns.map(function (p) {
      var current = dual && selected === p.id;
      return '<div class="route-card' + (current ? ' is-current' : '') + '"' +
        (current ? ' aria-current="page"' : '') +
        ' style="padding-bottom:18px" data-pattern="' + p.id + '" data-hover-class="press">' +
        '<div class="route-top">' +
          '<div class="route-main-info">' +
            '<div class="duration">' + p.title + '</div>' +
            '<div class="route-detail-entry" aria-hidden="true"><i class="glyph glyph-chevron"></i></div>' +
          '</div>' +
        '</div>' +
        '<div class="route-tag-row">' +
          p.tags.map(function (t) { return '<span class="route-tag">' + t + '</span>'; }).join('') +
        '</div>' +
        '<div class="facts">' +
          p.facts.map(function (f) {
            return '<div class="fact"><span>' + f.label + '</span><view>' + f.value + '</view></div>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="head is-list"><div class="t">组合模式</div></div>' +
      '<div class="route-list">' + cards + '</div>';
  }

  /* ── 路线方案页（P2）────────────────────────────────────── */
  function renderRoutes() {
    var sorts = DATA.routeSorts.map(function (s) {
      var on = store.sort === s.id;
      return '<button class="chip' + (on ? ' active' : '') + '" type="button"' +
        ' data-sort="' + s.id + '" aria-pressed="' + (on ? 'true' : 'false') + '"' +
        ' data-hover-class="press-scale">' + s.label + '</button>';
    }).join('');

    var cards = DATA.routes.map(renderRouteCard).join('');

    return '<div class="chip-bar-wrap">' +
        '<div class="toolbar hscroll">' +
          '<div class="toolbar-inner">' + sorts + '</div>' +
        '</div>' +
        '<div class="hscroll-fade is-page"></div>' +
      '</div>' +
      '<div class="route-list">' + cards + '</div>' +
      '<div class="sc-sec"><div class="sample-tip">示例数据 · 取自 ' + DATA.demo.updatedAt + '</div></div>';
  }

  function renderRouteCard(r) {
    var warn = '';
    if (r.warn) {
      warn = '<div class="route-badges"><span class="warning-badge">' +
        (r.warn === 'lastTrain' ? '可能错过末班车' : '注意首班车时间') +
        '</span></div>';
    }

    var tags = r.tags && r.tags.length
      ? '<div class="route-tag-row">' + r.tags.map(function (t) {
          return '<span class="route-tag' + (t.cls ? ' ' + t.cls : '') + '">' + t.label + '</span>';
        }).join('') + '</div>'
      : '';

    var modes = r.modes.map(function (m) {
      var line = lineOf(m.lineId);
      return '<span class="mode-chip">' +
        (m.gate ? '<view class="mode-gate"></view>' : '') +
        '<span class="mode-badge' + (line.onLight ? ' is-on-light' : '') + '" style="background:' + line.color + '">' +
          m.label +
        '</span></span>';
    }).join('');

    var axis = '<div class="axis">' +
      '<div class="axis-time"><span class="axis-clock">' + r.start + '</span></div>' +
      '<div class="axis-dash axis-dash-l"></div>' +
      '<div class="axis-route' + (r.modes.length >= 3 ? ' wrap' : '') + '">' + modes + '</div>' +
      '<div class="axis-dash axis-dash-r"></div>' +
      '<div class="axis-time"><span class="axis-clock">' + r.end + '</span></div>' +
    '</div>';

    var facts = '<div class="facts">' +
      '<div class="fact"><view>' + r.mode + '</view></div>' +
      '<div class="fact"><view>换乘' + r.transfer + '次</view></div>' +
      '<div class="fact"><view>' + r.price + '</view></div>' +
    '</div>';

    var preview = '<div class="preview is-hidden">' +
      r.preview.map(function (p) {
        var line = p.lineId ? lineOf(p.lineId) : null;
        return '<div class="preview-node">' +
          '<div class="preview-time">' + p.time + '</div>' +
          '<div class="preview-content">' +
            '<div class="preview-station"><span>' + p.station + '</span></div>' +
            (p.line
              ? '<div class="preview-line"><i class="preview-line-dot" style="background:' + (line ? line.color : '#9aa2b3') + '"></i><span>' + p.line + '</span></div>'
              : '') +
          '</div>' +
        '</div>';
      }).join('') +
    '</div>';

    return '<div class="route-card border-for-route" data-open-route="route-detail" data-hover-class="press">' +
      '<div class="route-top">' +
        '<div class="route-main-info">' +
          '<div class="duration">' + r.dur + '</div>' +
          '<div class="route-detail-entry" aria-hidden="true"><i class="glyph glyph-chevron"></i></div>' +
        '</div>' +
        warn +
      '</div>' +
      tags +
      axis +
      facts +
      preview +
      '<div class="route-actions">' +
        '<button class="expand-btn" type="button" data-expand aria-expanded="false" data-hover-class="expand-hover" data-press-stop>' +
          '<i class="glyph glyph-chevron-down"></i><span>路线预览</span>' +
        '</button>' +
      '</div>' +
    '</div>';
  }

  /* ── 路线详情页（P2）────────────────────────────────────── */
  function renderRouteDetail() {
    var d = DATA.detail;
    var summary = '<div class="summary-line">' +
      d.summary.map(function (s) {
        return s.t === 'n' ? '<span class="summary-num">' + s.v + '</span>' : '<span>' + s.v + '</span>';
      }).join('') +
    '</div>';

    var blocks = d.blocks.map(function (b) {
      if (b.kind === 'transfer') {
        return '<div class="transfer-box' + (b.intercity ? ' intercity' : '') + '">' +
          '<div class="bold transfer-title"><view class="mode-gate"></view><span>' + b.title + '</span></div>' +
          '<div class="sub">' + b.subtitle + '</div>' +
          (b.platform ? '<div class="platform">' + b.platform + '</div>' : '') +
          (b.note ? '<div class="transfer-note">' + b.note + '</div>' : '') +
        '</div>';
      }

      var guideEntry = b.guideEntry
        ? '<button class="ig-card-entry" type="button" data-guide-open data-hover-class="press-scale">' +
            '<i class="ig-ico ig-ico-ticket"></i><span>票务指南</span><i class="ig-chev"></i>' +
          '</button>'
        : '';

      var rows = b.items.map(renderDetailItem).join('');
      return '<div class="segment">' +
        '<div class="seg-head">' +
          '<div>' +
            '<div class="trip-head">' +
              '<div class="trip-badge is-circle">' + b.order + '</div>' +
              '<div class="trip-head-sub">' + b.typeText + ' · ' + b.durationText + '</div>' +
            '</div>' +
          '</div>' +
          guideEntry +
        '</div>' +
        rows +
      '</div>';
    }).join('');

    return summary +
      '<div class="journey">' + blocks + '</div>' +
      '<button class="share-btn" type="button" data-hover-class="press-scale">保存路线图</button>';
  }

  function renderDetailItem(p) {
    if (p.kind === 'inner') {
      return '<div class="inner-transfer">' +
        '<div class="bold">' + p.title + '</div>' +
        '<div class="sub">' + p.subtitle + '</div>' +
        (p.platform ? '<div class="platform">' + p.platform + '</div>' : '') +
        (p.note ? '<div class="sub">' + p.note + '</div>' : '') +
      '</div>';
    }

    var line = lineOf(p.lineId);
    var color = line.color;
    var rail = p.last
      ? '<div class="node" style="border-color:' + color + '"></div>'
      : '<div class="node' + (p.transfer ? ' node-transfer' : '') + '" style="border-color:' + color + '"></div>' +
        '<div class="rail-line" style="background:' + color + '"></div>';

    var meta = '';
    if (p.badge || p.meta || p.secondary) {
      meta = '<div class="meta">' +
        (p.badge
          ? '<span class="line-pill' + (line.onLight ? ' is-on-light' : '') + '" style="background:' + color + '">' + p.badge + '</span>'
          : '') +
        (p.meta ? '<span>' + p.meta + '</span>' : '') +
        (p.secondary ? '<span>' + p.secondary + '</span>' : '') +
      '</div>';
    }

    return '<div class="timeline-row' + (p.last ? ' timeline-last' : '') + '">' +
      '<div class="time' + (p.est ? ' time-est' : '') + '">' + p.time + '<span>' + (p.label || '') + '</span></div>' +
      '<div class="rail">' + rail + '</div>' +
      '<div><div class="station">' + p.station + '</div>' + meta + '</div>' +
    '</div>';
  }

  var ttState = { filter: 0, open: { 0: true } };

  function renderTimetable(page, band) {
    var t = DATA.timetable;
    var stickyTop = band.large ? '0' : 'var(--topbar-h)';

    var filters = '<div class="toolbar tt-toolbar"><div class="toolbar-inner">' +
      t.filters.map(function (label, i) {
        return '<button type="button" class="chip' + (ttState.filter === i ? ' active' : '') +
          '" data-hover-class="press-scale" data-tt-filter="' + i + '">' + label + '</button>';
      }).join('') +
      '</div></div>';

    var trains = t.trains.map(function (tr, i) {
      var open = !!ttState.open[i];
      var stations = tr.stations.map(function (st) {
        var rowCls = 'tt-station-row';
        if (st.state === 'range') rowCls += ' in-range';
        if (st.state === 'start') rowCls += ' range-start';
        if (st.state === 'end') rowCls += ' range-end';
        return '<div class="' + rowCls + '">' +
          '<view class="tt-station-name"><text class="tt-seq">' + st.seq + '</text>' +
            '<view class="tt-station-dot"></view><text class="tt-station-text">' + st.name + '</text></view>' +
          '<text>' + st.arr + '</text><text>' + st.dep + '</text><text>' + st.mileage + '</text>' +
        '</div>';
      }).join('');

      var detail = '<div class="tt-detail" data-tt-detail-for="' + i + '"' + (open ? '' : ' hidden') + '>' +
        '<div class="tt-detail-head"><div>' +
          '<div class="tt-detail-train">' + tr.code + ' ' + t.from + ' → ' + t.to + '</div>' +
          '<div class="tt-detail-route">' + tr.routeText + '</div>' +
        '</div><div class="tt-detail-stat">' + tr.stat + '</div></div>' +
        '<div class="tt-station-head"><text class="tt-station-text">站名</text><text>到时</text><text>开时</text><text>里程</text></div>' +
        stations +
        '<div class="tt-footnote">' + t.footnote + '</div>' +
      '</div>';

      var subrow = '<div class="tt-subrow">' +
        '<div class="tt-sub-end"><text class="tt-sub-label">始发</text><text class="tt-sub-time">' + tr.terminalDep + '</text><text class="tt-sub-name">' + tr.originTerminal + '</text></div>' +
        '<div class="tt-sub-end tt-sub-end-right"><text class="tt-sub-name">' + tr.destTerminal + '</text><text class="tt-sub-time">' + tr.terminalArr + '</text><text class="tt-sub-label">终到</text></div>' +
      '</div>';

      return '<div class="tt-row tt-main' + (open ? ' is-open' : '') + '" data-tt-toggle="' + i + '" role="button" tabindex="0" aria-expanded="' + open + '">' +
        '<view class="tt-cell tt-code"><text class="tt-train-code">' + tr.code + '</text></view>' +
        '<view class="tt-cell tt-time tt-primary">' + tr.dep + '</view>' +
        '<view class="tt-cell tt-arrow">→</view>' +
        '<view class="tt-cell tt-time tt-primary">' + tr.arr + '</view>' +
        '<view class="tt-cell tt-duration">' + tr.dur + '</view>' +
        '<view class="tt-cell tt-more"><span class="glyph glyph-chevron-down"></span></view>' +
        subrow +
      '</div>' +
      detail;
    }).join('');

    return '<div class="tt-screen-body">' +
      '<div class="tt-query-summary">' +
        '<div class="tt-query-point"><text class="tt-query-label">出发</text><text class="tt-query-name">' + t.from + '</text></div>' +
        '<div class="tt-query-link"><view class="tt-query-line"></view><view class="tt-query-line"></view></div>' +
        '<div class="tt-query-point tt-query-point-end"><text class="tt-query-label">到达</text><text class="tt-query-name">' + t.to + '</text></div>' +
      '</div>' +
      '<div class="tt-controls"><div class="tt-section-title">' + t.dateLabel + ' ' + t.dateWeek + ' 城际时刻</div>' +
      '<div class="tt-section-sub">共 ' + t.trains.length + ' 班 · 点击行展开站站时刻</div></div>' +
      filters +
      '<div class="tt-table-block"><div class="tt-card">' +
        '<div class="tt-head-wrap" style="top:' + stickyTop + '"><div class="tt-row tt-head">' +
          '<view class="tt-cell tt-code">车次</view><view class="tt-cell">出发</view><view class="tt-cell tt-arrow"></view>' +
          '<view class="tt-cell">到达</view><view class="tt-cell">历时</view><view class="tt-cell tt-more"></view>' +
        '</div></div>' +
        '<div class="sample-tip" style="margin:0 14px 8px">示例数据 · 取自 2026-11-03 的查询记录</div>' +
        trains +
      '</div></div>' +
    '</div>';
  }

  /* ── P3 表单与弹层 ─────────────────────────────────────── */

  function currentDate() {
    var d = new Date();
    var month = d.getMonth() + 1;
    var day = d.getDate();
    return { ym: d.getFullYear() + '-' + pad2(month), day: day, sub: pad2(month) + '-' + pad2(day) };
  }

  var formToday = currentDate();
  var formState = {
    tab: 0,
    origin: '',
    dest: '',
    dateLabel: DATA.form.dateLabel,
    dateSub: formToday.sub,
    dateYm: formToday.ym,
    dateDay: formToday.day,
    timeLabel: DATA.form.timeLabel,
    recent: DATA.form.recent.slice()
  };

  var sheetState = {
    station: { open: false, closing: false, target: 'origin', q: '', line: '' },
    dtp: { open: false, closing: false, mode: 'date', ym: formToday.ym, day: formToday.day, hour: '19', minute: '15' },
    confirm: { open: false, closing: false, kind: 'clearRecent' }
  };
  var sheetTimers = {};

  function recentItemsHTML() {
    return formState.recent.map(function (r, i) {
      return '<view class="recent-combo" data-hover-class="press-flat" data-recent-use="' + i + '">' +
        '<text class="recent-combo-text">' + r.from + ' → ' + r.to + '</text>' +
        '<text class="recent-del" data-hover-class="press" data-recent-del="' + i + '" role="button" aria-label="删除这条最近查询">×</text>' +
      '</view>';
    }).join('');
  }

  function recentSectionHTML() {
    if (!formState.recent.length) return '';
    return '<div class="page-divider"></div><div class="recent">' +
      '<div class="recent-head"><text class="recent-label">最近查询</text>' +
      '<text class="recent-clear" data-hover-class="press" data-recent-clear>清空</text></div>' +
      '<div class="recent-scroll-wrap"><div class="recent-scroll hscroll"><div class="recent-list">' +
      recentItemsHTML() +
      '</div></div><div class="hscroll-fade"></div></div></div>';
  }

  function renderForm() {
    var f = DATA.form;
    var tabs = f.tabs.map(function (label, i) {
      return '<button type="button" class="chip' + (formState.tab === i ? ' active' : '') +
        '" data-hover-class="press-scale" data-form-tab="' + i + '">' + label + '</button>';
    }).join('');

    var recent = recentSectionHTML();

    var dateValue = formState.dateSub
      ? '<text class="is-now">' + formState.dateLabel + '</text><text class="dt-sub">' + formState.dateSub + '</text>'
      : '<text>' + formState.dateLabel + '</text>';

    return '<div class="chip-bar-wrap"><div class="toolbar hscroll"><div class="toolbar-inner">' + tabs +
      '</div></div><div class="hscroll-fade is-page"></div></div>' +

      '<div class="panel"><div class="station-pair">' +
        '<view class="station-slot is-origin" data-hover-class="press-flat" data-open-station="origin" role="button" tabindex="0">' +
          '<view class="station-slot-label">出发站</view>' +
          '<view class="station-slot-value' + (formState.origin ? '' : ' is-empty') + '" data-station-value="origin">' +
            (formState.origin || '选择站点…') + '</view>' +
        '</view>' +
        '<view class="station-swap" data-hover-class="press-scale" data-station-swap role="button" tabindex="0" aria-label="交换出发站和到达站">' +
          '<view class="swap-face"><i class="glyph glyph-swap"></i></view></view>' +
        '<view class="station-slot is-dest" data-hover-class="press-flat" data-open-station="dest" role="button" tabindex="0">' +
          '<view class="station-slot-label">到达站</view>' +
          '<view class="station-slot-value' + (formState.dest ? '' : ' is-empty') + '" data-station-value="dest">' +
            (formState.dest || '选择站点…') + '</view>' +
        '</view>' +
      '</div><div data-recent-wrap>' + recent + '</div></div>' +

      '<div class="dt-grid page-dt">' +
        '<div class="dt-field"><div class="dt-hit" data-hover-class="press-flat" data-open-dtp="date" role="button" tabindex="0">' +
          '<div class="dt-label">出发日期</div><div class="dt-value" data-form-date-value>' + dateValue +
          '<span class="dt-chev"><i class="glyph glyph-caret-down"></i></span></div></div></div>' +
        '<div class="dt-field"><div class="dt-hit" data-hover-class="press-flat" data-open-dtp="time" role="button" tabindex="0">' +
          '<div class="dt-label">出发时间</div><div class="dt-value" data-form-time-value><text>' + formState.timeLabel + '</text>' +
          '<span class="dt-chev"><i class="glyph glyph-caret-down"></i></span></div></div></div>' +
      '</div>' +

      '<div class="actions actions-bg"><button class="primary" type="button" data-hover-class="press-scale" data-route="#/patterns/routes">查询方案</button></div>' +
      '<div class="hint">时刻、站台、票价、编组等信息仅供参考；乘车时请以实际情况为准。</div>' +
      '<view class="ig-entryline" data-hover-class="press-scale" data-guide-open role="button" tabindex="0">' +
        '<view class="ig-ico ig-ico-ticket"></view><text>城际票务指南</text><view class="ig-chev"></view>' +
      '</view>';
  }

  function filteredStations() {
    var s = sheetState.station;
    var q = s.q.trim();
    return DATA.form.stations.filter(function (st) {
      var lineOk = !s.line || st.lines.indexOf(s.line) >= 0;
      var qOk = !q || st.name.indexOf(q) >= 0 || st.city.indexOf(q) >= 0 || st.branch.indexOf(q) >= 0;
      return lineOk && qOk;
    });
  }

  function stationListHTML() {
    var list = filteredStations();
    if (!list.length) {
      return '<view class="station-search-empty"><view class="station-search-empty-title">未找到匹配结果</view>' +
        '<view class="station-search-empty-sub">尝试换一个关键词，或切换线路</view></view>';
    }
    return list.map(function (st) {
      return '<view class="station-picker-item" data-hover-class="press-flat" data-pick-station="' + st.name + '">' +
        '<view class="station-picker-title-row"><view class="station-picker-name">' + st.name + '</view>' +
        (st.mark ? '<text class="station-picker-mark mark-tone-' + st.tone + '">' + st.mark + '</text>' : '') +
        '</view><view class="station-picker-meta"><text>' + st.branch + '</text><text> · </text><text>' + st.city + '</text></view>' +
      '</view>';
    }).join('');
  }

  function stationSheetHTML() {
    var s = sheetState.station;
    var cls = 'sheet-mask' + (s.closing ? ' is-closing' : '') + (!s.open && !s.closing ? ' is-hidden' : '');
    var title = s.target === 'origin' ? '选择出发站' : '选择到达站';
    var lines = DATA.form.lines.map(function (l) {
      var style = '--chip-fill:' + l.color + ';' + (l.onLight ? '--chip-ink:var(--text);' : '');
      return '<view class="station-line-chip' + (s.line === l.id ? ' active' : '') + '" data-hover-class="press-scale" data-station-line="' + l.id + '" style="' + style + '">' +
        '<view class="station-line-dot" style="background:' + l.color + '"></view><text>' + l.name + '</text></view>';
    }).join('');

    return '<div class="' + cls + '" data-sheet-mask="station"><div class="sheet-panel">' +
      '<div class="sheet-head"><div class="sheet-title" data-station-title>' + title + '</div>' +
        '<div class="station-picker-head-acts"><view class="sheet-close" data-hover-class="press" data-sheet-close="station"><i class="glyph glyph-close"></i></view></div>' +
      '</div>' +
      '<view class="station-search-box"><input class="station-search-input" data-station-search placeholder="搜索车站、线路或城市" value="' + s.q + '">' +
        '<view class="station-search-clear" data-station-clear' + (s.q ? '' : ' hidden') + '>清除</view></view>' +
      '<view class="station-line-bar"><div class="station-line-scroll-wrap"><div class="station-line-scroll hscroll"><div class="station-line-list">' + lines +
        '</div></div><div class="hscroll-fade"></div></div></view>' +
      '<div class="station-picker-list" data-station-list>' + stationListHTML() + '</div>' +
    '</div></div>';
  }

  var DTP_ROW_PX = 38;
  var DTP_LOOP_MIN_STEPS = 180;
  var dtpWheelCache = null;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toHalfWidth(text) {
    return String(text == null ? '' : text)
      .replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\uFF0F]/g, '/')
      .replace(/[\uFF0D\uFF0E\u2010-\u2015\u2212]/g, '-');
  }

  function dtpWheelModels() {
    if (dtpWheelCache) return dtpWheelCache;
    function build(base) {
      var len = base.length;
      var copiesPerSide = Math.max(1, Math.ceil(DTP_LOOP_MIN_STEPS / len));
      var repeat = copiesPerSide * 2 + 1;
      var offset = copiesPerSide * len;
      var items = [];
      for (var r = 0; r < repeat; r++) {
        for (var i = 0; i < len; i++) items.push(base[i]);
      }
      return { base: base, len: len, repeat: repeat, offset: offset, items: items };
    }
    dtpWheelCache = {
      hour: build(DATA.form.hours),
      minute: build(DATA.form.minutes)
    };
    return dtpWheelCache;
  }

  function dtpCal() {
    var s = sheetState.dtp;
    var fixed = DATA.form.calendarMonths[s.ym];
    if (fixed) return fixed;
    var parts = s.ym.split('-').map(Number);
    var year = parts[0];
    var month = parts[1];
    return {
      year: year,
      month: month,
      lead: new Date(year, month - 1, 1).getDay(),
      days: new Date(year, month, 0).getDate()
    };
  }

  function shiftDtpYm(ym, delta) {
    var parts = ym.split('-').map(Number);
    var date = new Date(parts[0], parts[1] - 1 + delta, 1);
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1);
  }

  function parseDtpDate(text) {
    var s = toHalfWidth(text).trim()
      .replace(/[年月]/g, '-')
      .replace(/[日号]/g, '')
      .replace(/[／/.]/g, '-');
    if (!s) return '';

    var baseYear = dtpCal().year;
    var y, m, d;
    if (s.indexOf('-') >= 0) {
      var parts = s.split('-').filter(Boolean);
      if (parts.length === 3) {
        y = Number(parts[0]); m = Number(parts[1]); d = Number(parts[2]);
      } else if (parts.length === 2) {
        y = baseYear; m = Number(parts[0]); d = Number(parts[1]);
      } else {
        return '';
      }
      if (!parts.every(function (p) { return /^\d+$/.test(p); })) return '';
    } else {
      if (!/^\d+$/.test(s)) return '';
      if (s.length === 8) {
        y = Number(s.slice(0, 4)); m = Number(s.slice(4, 6)); d = Number(s.slice(6, 8));
      } else if (s.length === 4) {
        y = baseYear; m = Number(s.slice(0, 2)); d = Number(s.slice(2, 4));
      } else if (s.length === 3) {
        y = baseYear; m = Number(s.slice(0, 1)); d = Number(s.slice(1, 3));
      } else {
        return '';
      }
    }

    if (y < 100) y += 2000;
    if (y < 1900 || y > 2999 || m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return '';
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  function parseDtpTime(text) {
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

  function applyDtpDraft(value) {
    var d = sheetState.dtp;
    if (!value) return false;
    if (d.mode === 'date') {
      var parts = value.split('-');
      d.ym = parts[0] + '-' + parts[1];
      d.day = Number(parts[2]);
    } else {
      var time = value.split(':');
      d.hour = time[0];
      d.minute = time[1];
    }
    return true;
  }

  function dtpInputValue() {
    var s = sheetState.dtp;
    if (s.mode === 'time') return s.hour + ':' + s.minute;
    var cal = dtpCal();
    return cal.year + '-' + String(cal.month).padStart(2, '0') + '-' + String(s.day).padStart(2, '0');
  }

  function dtpDateHTML() {
    var s = sheetState.dtp;
    var cal = dtpCal();
    var today = currentDate();
    var cells = '';
    for (var i = 0; i < 42; i++) {
      var dt = new Date(cal.year, cal.month - 1, 1 - cal.lead + i);
      var ym = dt.getFullYear() + '-' + pad2(dt.getMonth() + 1);
      var day = dt.getDate();
      var cls = 'dtp-cell' + (ym === s.ym ? '' : ' is-out') +
        (ym === s.ym && day === s.day ? ' is-selected' : '') +
        (ym === today.ym && day === today.day ? ' is-today' : '');
      cells += '<div class="' + cls + '" data-hover-class="dtp-press-flat" data-dtp-day="' + day + '"' +
        (ym === s.ym ? '' : ' data-dtp-ym="' + ym + '"') + '><div class="dtp-cell-inner">' + day + '</div></div>';
    }
    return '<div class="dtp-month"><div class="dtp-nav" data-hover-class="dtp-press-round" data-dtp-prev><i class="glyph glyph-switch-left"></i></div>' +
      '<div class="dtp-month-label">' + cal.year + '年' + cal.month + '月</div>' +
      '<div class="dtp-nav" data-hover-class="dtp-press-round" data-dtp-next><i class="glyph glyph-switch-right"></i></div></div>' +
      '<div class="dtp-week">' + ['日', '一', '二', '三', '四', '五', '六'].map(function (w) { return '<div class="dtp-week-cell">' + w + '</div>'; }).join('') + '</div>' +
      '<div class="dtp-grid">' + cells + '</div>';
  }

  function dtpWheelColumn(key) {
    var model = dtpWheelModels()[key];
    var items = model.items.map(function (v, index) {
      return '<div class="dtp-wheel-item" data-wheel-index="' + index + '">' + v + '</div>';
    }).join('');
    return '<div class="dtp-wheel" data-wheel="' + key + '">' +
      '<div class="dtp-wheel-pad"></div>' + items + '<div class="dtp-wheel-pad"></div></div>';
  }

  function dtpTimeHTML() {
    return '<div class="dtp-wheels">' +
      '<div class="dtp-band" style="height:' + DTP_ROW_PX + 'px"></div>' +
      '<div class="sc-wheel-cols">' +
        dtpWheelColumn('hour') +
        dtpWheelColumn('minute') +
      '</div>' +
      '<div class="dtp-fade dtp-fade-top"></div><div class="dtp-fade dtp-fade-bottom"></div>' +
      '<div class="dtp-unit dtp-unit-a">时</div><div class="dtp-unit dtp-unit-b">分</div>' +
    '</div>' +
    '<div class="dtp-quicks"><div class="dtp-chip" data-hover-class="dtp-press-scale" data-dtp-add="15">+15 分</div>' +
      '<div class="dtp-chip" data-hover-class="dtp-press-scale" data-dtp-add="30">+30 分</div></div>';
  }

  function dtpBodyHTML() {
    return sheetState.dtp.mode === 'date' ? dtpDateHTML() : dtpTimeHTML();
  }

  function dtpSheetHTML() {
    var s = sheetState.dtp;
    var cls = 'dtp-mask' + (s.closing ? ' is-closing' : '') + (!s.open && !s.closing ? ' is-hidden' : '');
    return '<div class="' + cls + '" data-sheet-mask="dtp"><div class="dtp-panel">' +
      '<div class="dtp-head"><div class="dtp-title" data-dtp-title>' + (s.mode === 'date' ? '出发日期' : '出发时间') + '</div></div>' +
      '<div class="dtp-input-row"><div class="dtp-input-wrap"><input class="dtp-input" data-dtp-input inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="' + (s.mode === 'date' ? '输入出发日期' : '输入出发时间') + '" value="' + dtpInputValue() + '"></div>' +
      '<div class="dtp-quick" data-hover-class="dtp-press-scale" data-dtp-quick>' + (s.mode === 'date' ? '今天' : '现在') + '</div></div>' +
      '<div data-dtp-body>' + dtpBodyHTML() + '</div>' +
      '<div class="dtp-actions"><div class="dtp-btn is-cancel" data-hover-class="dtp-press-scale" data-sheet-close="dtp">取消</div>' +
      '<div class="dtp-btn is-confirm" data-hover-class="dtp-press-scale" data-dtp-confirm>确定</div></div>' +
      '</div></div>';
  }

  function confirmCopy(kind) {
    if (kind === 'deleteSelected') {
      return {
        title: '删除选中的方案？',
        body: '将从本机移除 ' + statesState.select.length + ' 个已存方案；此操作不可撤销。',
        act: '删除'
      };
    }
    if (kind === 'resetDemo') {
      return {
        title: '重置样板数据？',
        body: '本机保存的外观偏好与演示状态会被清除，页面恢复到初始档；资产文件不受影响。',
        act: '重置'
      };
    }
    return {
      title: '清空最近查询？',
      body: '清空后，本机保存的最近查询组合将被移除；此操作不可撤销。',
      act: '清空'
    };
  }

  function confirmSheetHTML() {
    var s = sheetState.confirm;
    var c = confirmCopy(s.kind);
    var cls = 'snp-mask' + (s.closing ? ' is-closing' : '') + (!s.open && !s.closing ? ' is-hidden' : '');
    return '<div class="' + cls + '" data-sheet-mask="confirm"><div class="snp-panel">' +
      '<div class="snp-head"><div class="snp-title">' + c.title + '</div></div>' +
      '<div class="snp-body">' + c.body + '</div>' +
      '<div class="dtp-actions"><div class="dtp-btn is-cancel" data-hover-class="dtp-press-scale" data-sheet-close="confirm">取消</div>' +
      '<div class="dtp-btn is-danger" data-hover-class="dtp-press-scale" data-confirm-ok>' + c.act + '</div></div>' +
    '</div></div>';
  }

  function sheetMask(kind) {
    return document.querySelector('[data-sheet-mask="' + kind + '"]');
  }

  function syncSheetVisibility(kind) {
    var el = sheetMask(kind);
    var s = sheetState[kind];
    if (!el || !s) return;
    el.classList.toggle('is-closing', !!s.closing);
    el.classList.toggle('is-hidden', !s.open && !s.closing);
  }

  function paintSheets() {
    var box = document.getElementById('sheets');
    if (!box) return;
    box.innerHTML = stationSheetHTML() + dtpSheetHTML() + confirmSheetHTML();
    wirePress(box);
    wireDtpWheels();
  }

  function paintStationList() {
    var list = document.querySelector('[data-station-list]');
    var clear = document.querySelector('[data-station-clear]');
    if (list) {
      list.innerHTML = stationListHTML();
      wirePress(list);
    }
    if (clear) clear.hidden = !sheetState.station.q;
  }

  function updateStationSheet() {
    var s = sheetState.station;
    var title = document.querySelector('[data-station-title]');
    if (title) title.textContent = s.target === 'origin' ? '选择出发站' : '选择到达站';
    var search = document.querySelector('[data-station-search]');
    if (search && search.value !== s.q) search.value = s.q;
    var bar = document.querySelector('.station-line-bar');
    if (bar) {
      bar.querySelectorAll('[data-station-line]').forEach(function (chip) {
        chip.classList.toggle('active', chip.dataset.stationLine === s.line);
      });
    }
    paintStationList();
  }

  function setDtpInput(force) {
    var input = document.querySelector('[data-dtp-input]');
    if (input && (force || document.activeElement !== input)) input.value = dtpInputValue();
  }

  function previewDtpInput(raw) {
    var d = sheetState.dtp;
    var parsed = d.mode === 'date' ? parseDtpDate(raw) : parseDtpTime(raw);
    if (!parsed || !applyDtpDraft(parsed)) return;
    if (d.mode === 'date') paintDtpBody();
    else alignDtpWheels(false);
  }

  function normalizeDtpInput() {
    var input = document.querySelector('[data-dtp-input]');
    if (!input) return;
    var d = sheetState.dtp;
    var parsed = d.mode === 'date' ? parseDtpDate(input.value) : parseDtpTime(input.value);
    if (parsed) {
      applyDtpDraft(parsed);
      if (d.mode === 'date') paintDtpBody();
      else alignDtpWheels(false);
    }
    input.value = dtpInputValue();
  }

  function alignDtpWheels(smooth) {
    var mask = sheetMask('dtp');
    var s = sheetState.dtp;
    if (!mask || !s || s.mode !== 'time' || s.open === false) return;
    var models = dtpWheelModels();
    ['hour', 'minute'].forEach(function (key) {
      var el = mask.querySelector('[data-wheel="' + key + '"]');
      var model = models[key];
      var baseIdx = model.base.indexOf(s[key]);
      if (!el || baseIdx < 0) return;
      var idx = model.offset + baseIdx;
      el.scrollTo({ top: idx * DTP_ROW_PX, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  function wireDtpWheels() {
    var mask = sheetMask('dtp');
    if (!mask) return;
    var models = dtpWheelModels();
    mask.querySelectorAll('[data-wheel]').forEach(function (el) {
      var key = el.dataset.wheel;
      var model = models[key];
      var nearestIndex = function () {
        return Math.max(0, Math.min(model.items.length - 1, Math.round(el.scrollTop / DTP_ROW_PX)));
      };
      var syncFromScroll = function () {
        var idx = nearestIndex();
        var baseIdx = ((idx % model.len) + model.len) % model.len;
        sheetState.dtp[key] = model.base[baseIdx];
        setDtpInput();
      };
      var settleTimer = null;
      var pressIndex = null;
      var pressX = 0;
      var pressY = 0;
      el.addEventListener('scroll', function () {
        syncFromScroll();
        clearTimeout(settleTimer);
        settleTimer = setTimeout(function () {
          var idx = nearestIndex();
          el.scrollTo({ top: idx * DTP_ROW_PX, behavior: 'smooth' });
        }, 90);
      }, { passive: true });
      el.addEventListener('pointerdown', function (e) {
        pressIndex = nearestIndex();
        pressX = e.clientX;
        pressY = e.clientY;
      }, { passive: true });
      el.addEventListener('click', function (e) {
        var item = e.target.closest('[data-wheel-index]');
        if (!item) return;
        var idx = Number(item.dataset.wheelIndex);
        if (!Number.isInteger(idx)) return;
        var moved = Math.hypot(e.clientX - pressX, e.clientY - pressY) > 10;
        var isCenterPress = pressIndex === idx && !moved;
        pressIndex = null;
        el.scrollTo({ top: idx * DTP_ROW_PX, behavior: 'smooth' });
        if (isCenterPress) {
          var input = document.querySelector('[data-dtp-input]');
          if (input) {
            input.focus();
            input.select();
          }
        }
      });
    });
    requestAnimationFrame(function () { alignDtpWheels(false); });
  }

  function paintDtpBody() {
    var body = document.querySelector('[data-dtp-body]');
    if (!body) return;
    body.innerHTML = dtpBodyHTML();
    wirePress(body);
    if (sheetState.dtp.mode === 'time') wireDtpWheels();
  }

  function updateDtpSheet() {
    var s = sheetState.dtp;
    var title = document.querySelector('[data-dtp-title]');
    var quick = document.querySelector('[data-dtp-quick]');
    if (title) title.textContent = s.mode === 'date' ? '出发日期' : '出发时间';
    if (quick) quick.textContent = s.mode === 'date' ? '今天' : '现在';
    setDtpInput(true);
    paintDtpBody();
  }

  function syncDtpDraftFromForm() {
    var d = sheetState.dtp;
    d.ym = formState.dateYm;
    d.day = formState.dateDay;
    var parts = String(formState.timeLabel).split(':');
    d.hour = parts[0] || '19';
    d.minute = parts[1] || '15';
  }

  function paintFormDateValue() {
    var el = document.querySelector('[data-form-date-value]');
    if (!el) return;
    var html = formState.dateSub
      ? '<text class="is-now">' + formState.dateLabel + '</text><text class="dt-sub">' + formState.dateSub + '</text>'
      : '<text>' + formState.dateLabel + '</text>';
    el.innerHTML = html + '<span class="dt-chev"><i class="glyph glyph-caret-down"></i></span>';
  }

  function paintFormTimeValue() {
    var el = document.querySelector('[data-form-time-value]');
    if (el) el.innerHTML = '<text>' + formState.timeLabel + '</text><span class="dt-chev"><i class="glyph glyph-caret-down"></i></span>';
  }

  function paintRecent() {
    var wrap = document.querySelector('[data-recent-wrap]');
    if (!wrap) return;
    if (!formState.recent.length) {
      wrap.innerHTML = '';
      return;
    }
    var list = wrap.querySelector('.recent-list');
    if (list) {
      list.innerHTML = recentItemsHTML();
      wirePress(list);
    } else {
      wrap.innerHTML = recentSectionHTML();
      wirePress(wrap);
    }
  }

  function paintStationValues() {
    ['origin', 'dest'].forEach(function (target) {
      var el = document.querySelector('[data-station-value="' + target + '"]');
      if (!el) return;
      el.textContent = formState[target] || '选择站点…';
      el.classList.toggle('is-empty', !formState[target]);
    });
  }

  function commitDtp() {
    var dtp = sheetState.dtp;
    if (dtp.mode === 'date') {
      var cal = dtpCal();
      var today = currentDate();
      formState.dateYm = dtp.ym;
      formState.dateDay = dtp.day;
      if (dtp.ym === today.ym && dtp.day === today.day) {
        formState.dateLabel = DATA.form.dateLabel;
        formState.dateSub = today.sub;
      } else {
        formState.dateLabel = cal.month + '月' + dtp.day + '日';
        formState.dateSub = '';
      }
      paintFormDateValue();
    } else {
      formState.timeLabel = dtp.hour + ':' + dtp.minute;
      paintFormTimeValue();
    }
  }

  function openSheet(kind, patch) {
    var s = sheetState[kind];
    if (!s) return;
    Object.assign(s, patch || {}, { open: true, closing: false });
    clearTimeout(sheetTimers[kind]);
    if (kind === 'station') updateStationSheet();
    if (kind === 'dtp') {
      if (patch && patch.mode) syncDtpDraftFromForm();
      updateDtpSheet();
    }
    if (kind === 'confirm') paintSheets();
    syncSheetVisibility(kind);
    if (kind === 'dtp') requestAnimationFrame(function () { alignDtpWheels(false); });
  }

  function closeSheet(kind) {
    var s = sheetState[kind];
    if (!s || (!s.open && !s.closing)) return;
    s.open = false;
    s.closing = true;
    syncSheetVisibility(kind);
    clearTimeout(sheetTimers[kind]);
    sheetTimers[kind] = setTimeout(function () {
      s.closing = false;
      syncSheetVisibility(kind);
    }, 300);
  }

  function closeAllSheetsNow() {
    Object.keys(sheetState).forEach(function (kind) {
      var s = sheetState[kind];
      clearTimeout(sheetTimers[kind]);
      s.open = false;
      s.closing = false;
      syncSheetVisibility(kind);
    });
  }

  /* ── 状态与进度页（P4）──────────────────────────────────── */
  var statesState = {
    loaded: false,
    error: false,
    select: [],
    hidden: [],
    noticeClosed: false,
    quietDone: false
  };
  var statesTimer = 0;

  function managedList() {
    return DATA.states.managed.filter(function (m) {
      return statesState.hidden.indexOf(m.id) < 0;
    });
  }

  function statesSkeletonHTML() {
    return '<div class="panel">' +
      '<div class="skeleton-row"><div class="skeleton line w40"></div><div class="skeleton line w24"></div></div>' +
      '<div class="skeleton-row"><div class="skeleton line w55"></div><div class="skeleton line w20"></div></div>' +
      '<div class="skeleton-row"><div class="skeleton line w35"></div><div class="skeleton line w30"></div></div>' +
      '<div class="skeleton-row tall"><div class="skeleton-pick">' +
        '<div class="skeleton line w65"></div>' +
        '<div class="skeleton line w100" style="margin-top:9px"></div>' +
        '<div class="skeleton line w45" style="margin-top:7px"></div>' +
      '</div></div>' +
    '</div>';
  }

  function statesLoadedHTML() {
    return '<div class="set-list">' + DATA.states.statusRows.map(function (r) {
      return '<div class="set-row"><div class="set-main">' +
        '<div class="set-title">' + r.title + '</div>' +
        '<div class="set-sub">' + r.sub + '</div>' +
      '</div></div>';
    }).join('') + '</div>';
  }

  function statesErrorHTML() {
    return '<div class="state-card">' +
      '<div class="state-title">线路状态加载失败</div>' +
      '<div class="state-desc">网络连接超时，请检查网络后重试。</div>' +
      '<button class="state-btn" type="button" data-states-retry data-hover-class="press-scale">重新加载</button>' +
    '</div>';
  }

  function statesStageHTML() {
    if (statesState.error) return statesErrorHTML();
    return statesState.loaded ? statesLoadedHTML() : statesSkeletonHTML();
  }

  function paintStatesStage() {
    var box = document.querySelector('[data-states-stage]');
    if (!box) return;
    box.innerHTML = statesStageHTML();
    wirePress(box);
  }

  function startStatesLoad(reset) {
    clearTimeout(statesTimer);
    if (reset) {
      statesState.loaded = false;
      statesState.error = false;
    }
    if (statesState.loaded || statesState.error) return;
    statesTimer = setTimeout(function () {
      if (!document.querySelector('[data-states-stage]')) return;
      statesState.loaded = true;
      paintStatesStage();
    }, 2000);
  }

  function managedCardHTML(m) {
    var on = statesState.select.indexOf(m.id) >= 0;
    return '<div class="route-card border-for-route is-selectable' + (on ? ' is-selected' : '') + '"' +
      ' data-managed="' + m.id + '" role="button" tabindex="0" aria-selected="' + (on ? 'true' : 'false') + '"' +
      ' style="padding-bottom:18px" data-hover-class="press">' +
      '<div class="sc-mcard">' +
        '<div class="sc-mcard-main">' +
          '<div class="sc-mcard-title">' + m.title + '</div>' +
          '<div class="sc-mcard-sub">' + m.sub + '</div>' +
        '</div>' +
        '<div class="sc-mcard-meta">' + m.meta + '</div>' +
        '<div class="nb-row-chk is-hollow' + (on ? ' is-on' : '') + '"><div class="check-glyph"></div></div>' +
      '</div>' +
    '</div>';
  }

  function managedListHTML() {
    var list = managedList();
    if (!list.length) {
      return '<div class="panel"><div class="empty">没有要管理的方案</div>' +
        '<button class="state-btn" type="button" data-managed-restore data-hover-class="press-scale">恢复示例</button></div>';
    }
    return list.map(managedCardHTML).join('');
  }

  function selectBarHTML() {
    var n = statesState.select.length;
    var all = managedList().length > 0 && n === managedList().length;
    return '<div class="select-bar">' +
      '<button class="select-all" type="button" data-select-all>' + (all ? '取消全选' : '全选') + '</button>' +
      '<div class="select-count">已选 ' + n + ' 项</div>' +
      '<button class="select-del' + (n ? '' : ' is-disabled') + '" type="button" data-select-del>删除</button>' +
    '</div>';
  }

  function paintSelect() {
    document.querySelectorAll('[data-managed]').forEach(function (card) {
      var on = statesState.select.indexOf(card.dataset.managed) >= 0;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-selected', on ? 'true' : 'false');
      var chk = card.querySelector('.nb-row-chk');
      if (chk) chk.classList.toggle('is-on', on);
    });
    var n = statesState.select.length;
    var body = document.getElementById('view') || document.getElementById('rightView');
    if (body) body.classList.toggle('is-selecting', n > 0);
    var anchor = document.getElementById('frameExtra');
    var host = anchor && anchor.parentNode;
    if (!host) return;
    var bar = host.querySelector(':scope > .select-bar');
    if (n) {
      if (bar) bar.outerHTML = selectBarHTML();
      else host.insertAdjacentHTML('beforeend', selectBarHTML());
    } else if (bar) {
      bar.remove();
    }
    wirePress(host);
  }

  function paintManaged() {
    var box = document.querySelector('[data-managed-list]');
    if (!box) return;
    box.innerHTML = managedListHTML();
    wirePress(box);
    paintSelect();
  }

  function renderNotice() {
    var n = DATA.states.notice;
    if (statesState.noticeClosed) {
      return '<button class="sc-restore" type="button" data-notice-restore data-hover-class="press">恢复提示条</button>';
    }
    return '<div class="notice-strip">' +
      '<div class="notice-head">' +
        '<div class="notice-title" role="button" tabindex="0" aria-expanded="false" data-notice-toggle>' + n.title + '</div>' +
        '<i class="glyph glyph-chevron-down"></i>' +
        '<button class="notice-close" type="button" aria-label="关闭提示" data-notice-close><i class="glyph glyph-close"></i></button>' +
      '</div>' +
      '<div class="notice-body" hidden>' + n.body + '</div>' +
    '</div>';
  }

  function downloadRowHTML(d, mode) {
    if (mode === 'line') {
      return '<div class="sc-dl-row">' +
        '<div class="sc-dl-main">' +
          '<div class="set-title">' + d.title + '</div>' +
          '<div class="set-sub">' + d.sub + '</div>' +
          '<div class="progress-line" style="--p:62%;margin-top:8px"><i></i></div>' +
        '</div>' +
        '<button class="progress-act is-edge" type="button" data-playing="1" aria-label="暂停下载" data-progress-toggle>' +
          '<i class="glyph glyph-pause-bare"></i>' +
        '</button>' +
      '</div>';
    }
    if (mode === 'done') {
      return '<div class="sc-dl-row">' +
        '<div class="sc-dl-main">' +
          '<div class="set-title">' + d.title + '</div>' +
          '<div class="set-sub">' + d.sub + '</div>' +
        '</div>' +
        '<div class="sc-dl-done"><i class="glyph glyph-downloaded"></i></div>' +
      '</div>';
    }
    return '<div class="sc-dl-row">' +
      '<div class="sc-dl-main">' +
        '<div class="set-title">' + d.title + '</div>' +
        '<div class="set-sub">' + d.sub + '</div>' +
      '</div>' +
      '<button class="progress-ring is-sm" type="button" style="--p:30" data-playing="0" aria-label="继续下载" data-progress-toggle>' +
        '<svg viewBox="0 0 42 42" aria-hidden="true">' +
          '<circle class="ring-track" cx="21" cy="21" r="19"/>' +
          '<path class="ring-arc" d="M21 40A19 19 0 0 1 21 2" pathLength="100"/>' +
          '<path class="ring-arc" d="M21 40A19 19 0 0 0 21 2" pathLength="100"/>' +
        '</svg>' +
        '<i class="glyph glyph-play-bare ring-center"></i>' +
      '</button>' +
    '</div>';
  }

  function renderStates(page, band) {
    var s = DATA.states;
    var pageRing = '<div class="panel sc-ring-demo">' +
      '<div class="sc-dl-main">' +
        '<div class="set-title">' + s.downloads.page.title + '</div>' +
        '<div class="set-sub">' + s.downloads.page.sub + ' · 已暂停</div>' +
      '</div>' +
      '<button class="progress-ring" type="button" style="--p:72" data-playing="0" aria-label="继续更新" data-progress-toggle>' +
        '<svg viewBox="0 0 42 42" aria-hidden="true">' +
          '<circle class="ring-track" cx="21" cy="21" r="19"/>' +
          '<path class="ring-arc" d="M21 40A19 19 0 0 1 21 2" pathLength="100"/>' +
          '<path class="ring-arc" d="M21 40A19 19 0 0 0 21 2" pathLength="100"/>' +
        '</svg>' +
        '<i class="glyph glyph-play ring-center"></i>' +
      '</button>' +
    '</div>';

    return '<section class="sc-sec">' +
        '<div class="sc-row-between">' +
          '<div class="sc-h">加载与状态卡</div>' +
          '<div class="sc-mini-acts">' +
            '<button class="chip" type="button" data-states-reload data-hover-class="press">重放加载</button>' +
            '<button class="chip" type="button" data-states-error data-hover-class="press">演示错误</button>' +
          '</div>' +
        '</div>' +
        '<div data-states-stage>' + statesStageHTML() + '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">空态与提醒</div>' +
        '<div class="panel"><div class="empty">没有符合条件的方案<br>试试放宽出发时间</div></div>' +
        '<div class="service-warning-card">' +
          '<view class="service-warning-icon">!</view>' +
          '<div class="service-warning-content">' +
            '<div class="service-warning-title">' + s.warning.title + '</div>' +
            '<div class="service-warning-desc">' + s.warning.desc + '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">提示条</div>' +
        renderNotice() +
        '<div class="notice-strip is-quiet">' +
          '<span class="notice-dot"></span>' +
          '<div class="notice-text">' + (statesState.quietDone ? s.notice.quietDone : s.notice.quiet) + '</div>' +
          '<button class="notice-action" type="button" data-quiet-refresh>' + (statesState.quietDone ? '已刷新' : '刷新') + '</button>' +
        '</div>' +
        '<div class="error">未查询到该时段方案，请调整出发时间。</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">列表管理</div>' +
        '<div class="route-list" data-managed-list>' + managedListHTML() + '</div>' +
      '</section>' +

      '<section class="sc-sec">' +
        '<div class="sc-h">进度</div>' +
        '<div class="panel">' +
          downloadRowHTML(s.downloads.line, 'line') +
          downloadRowHTML(s.downloads.ring, 'ring') +
          downloadRowHTML(s.downloads.done, 'done') +
        '</div>' +
        pageRing +
        '<div class="sc-hint">行内进度配裸动作，环形进度用 26 环；42 环只用于单处主控，同一处不并两条进度。</div>' +
      '</section>';
  }

  /* ── 设置（P4）──────────────────────────────────────────── */
  var THEME_DESC = {
    auto: '与系统外观保持一致',
    light: '始终使用浅色',
    dark: '始终使用深色'
  };

  function settingsRow(title, sub, attrs, subMark) {
    return '<div class="set-row" ' + attrs + '>' +
      '<div class="set-main"><div class="set-title">' + title + '</div>' +
      (sub ? '<div class="set-sub"' + (subMark ? ' ' + subMark : '') + '>' + sub + '</div>' : '') +
      '</div>' +
      '<i class="glyph glyph-chevron set-chev"></i>' +
    '</div>';
  }

  function renderSettings() {
    return '<div class="set-group-title">外观</div>' +
      '<div class="set-list">' +
        settingsRow('外观', '当前：' + themeLabel(store.theme), 'role="link" tabindex="0" data-route="#/settings/theme" data-hover-class="press-flat"', 'data-settings-theme-sub') +
      '</div>' +

      '<div class="set-group-title">样板</div>' +
      '<div class="set-list">' +
        settingsRow('逐件样片', '按件族分区，按压档可按住试', 'role="link" tabindex="0" data-href="../gallery.html" data-hover-class="press-flat"') +
        settingsRow('组件手册', '类名、口径与禁区', 'role="link" tabindex="0" data-href="../docs/组件手册.md" data-hover-class="press-flat"') +
      '</div>' +

      '<div class="set-group-title">维护</div>' +
      '<div class="set-list">' +
        '<div class="set-row is-danger" role="button" tabindex="0" data-reset-demo data-hover-class="press-flat">' +
          '<div class="set-main"><div class="set-title">重置样板数据</div>' +
          '<div class="set-sub">清除本机的外观偏好与演示状态</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="set-group-title">关于</div>' +
      '<div class="set-list">' +
        settingsRow('关于本样板', '样板 ' + DATA.about.app + ' · 资产 ' + DATA.about.assets, 'role="link" tabindex="0" data-route="#/settings/about" data-hover-class="press-flat"') +
      '</div>';
  }

  function renderThemePage() {
    var rows = DATA.themes.map(function (t) {
      var on = t.id === store.theme;
      return '<div class="set-row" role="radio" tabindex="0" aria-checked="' + (on ? 'true' : 'false') + '"' +
        ' data-theme-row="' + t.id + '" data-hover-class="press-flat">' +
        '<div class="set-main"><div class="set-title">' + t.label + '</div>' +
        '<div class="set-sub" data-theme-sub>' + THEME_DESC[t.id] + '</div></div>' +
        '<div class="nb-row-chk is-hollow' + (on ? ' is-on' : '') + '"><div class="check-glyph"></div></div>' +
      '</div>';
    }).join('');

    return '<div class="set-list">' + rows + '</div>';
  }

  function renderAbout() {
    var a = DATA.about;
    return '<div class="panel">' +
      '<div class="sc-about-name">Slate 样板间</div>' +
      '<div class="sc-about-ver">样板 ' + a.app + ' · 资产 ' + a.assets + '</div>' +
      '<div class="facts-plain">' +
        '<div class="fact-plain"><span class="k">色彩令牌</span><span class="v">' + DATA.swatches.length + ' 枚</span></div>' +
        '<div class="fact-plain"><span class="k">字阶</span><span class="v">' + DATA.typeScale.length + ' 档</span></div>' +
        '<div class="fact-plain"><span class="k">形态</span><span class="v">单栏 / 双栏</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="sample-tip">' + a.privacy + '</div>' +
    '<div class="set-group-title">许可</div>' +
    '<div class="set-list">' +
      settingsRow('查看许可', '资产与样板的授权条款', 'role="link" tabindex="0" data-href="' + a.license + '" data-hover-class="press-flat"') +
    '</div>';
  }

  function paintThemeRows() {
    document.querySelectorAll('[data-theme-row]').forEach(function (row) {
      var on = row.dataset.themeRow === store.theme;
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      var chk = row.querySelector('.nb-row-chk');
      if (chk) chk.classList.toggle('is-on', on);
      var sub = row.querySelector('[data-theme-sub]');
      if (sub) sub.textContent = THEME_DESC[row.dataset.themeRow];
    });
    document.querySelectorAll('[data-settings-theme-sub]').forEach(function (el) {
      el.textContent = '当前：' + themeLabel(store.theme);
    });
  }

  function resetDemoData() {
    try { localStorage.removeItem(THEME_KEY); } catch (e) {}
    store.theme = 'auto';
    applyTheme('auto');
    syncThemeUI();
    syncSwatchValues();
    updateLive(getBand());
    closeSheet('confirm');
    renderApp();
  }

  /* ── 页面组装 ───────────────────────────────────────────── */
  /* 屏级动作位：底栏在资产里是 fixed（栏内档走 absolute），挂在与坞同级的骨架位、坞的后面，
     这样 `.bnav ~ .select-bar`（T22-07）能把底栏叠到坞之上；#frameExtra 只是锚点，不装底栏 */
  function bodyClassOf(chrome) {
    return chrome.bodyClass + (chrome.dock ? ' is-docked' : '');
  }

  function renderSingle(view, band) {
    var page = view.page;
    var chrome = renderChrome(page, band, {});
    var content = page.render(page, band, view);
    if (chrome.headInFlow) content = headBlock(page) + content;

    return '<div class="screen">' +
      chrome.topbar +
      '<div class="screen-scroll" id="screenScroll">' +
        '<div class="screen-body ' + bodyClassOf(chrome) + '" id="view">' + content + '</div>' +
      '</div>' +
      chrome.dock +
      '<div class="sc-frame" id="frameExtra"></div>' +
    '</div>';
  }

  function renderDual(view, band) {
    var root = view.root;
    var stack = view.stack;
    var leftChrome = renderChrome(root, band, { pane: true });
    var leftContent = renderPatternsRoot({ selectedId: view.patternId, dual: true });

    var html = '<div class="panes">' +
      '<div class="pane">' +
        leftChrome.topbar +
        '<div class="pane-scroll" id="leftScroll">' +
          '<div class="pane-body ' + bodyClassOf(leftChrome) + '" id="leftView">' + leftContent + '</div>' +
        '</div>' +
        leftChrome.dock +
      '</div>';

    if (stack) {
      var rightChrome = renderChrome(stack, band, { pane: true });
      var rightContent = headBlock(stack) + stack.render(stack, band, view);
      html += '<div class="pane is-detail">' +
        '<div class="pane-scroll" id="rightScroll">' +
          '<div class="pane-body ' + bodyClassOf(rightChrome) + '" id="rightView">' + rightContent + '</div>' +
        '</div>' +
        rightChrome.dock +
        '<div class="sc-frame" id="frameExtra"></div>' +
      '</div>';
    } else {
      html += '<div class="pane is-detail">' +
        '<div class="pane-scroll" id="rightScroll">' +
          '<div class="pane-body is-dockless sc-empty-pane">' +
            '<div class="sc-empty-wrap"><div class="empty">从左侧选一项<br>右栏会在这里展开</div></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    return html + '</div>';
  }

  /* ── 标题接力（T04-12）：大屏栈顶页，滚过 .head 后由坞内 .t-slot 接管 ── */
  function wireHandoff() {
    document.querySelectorAll('.pane-scroll, .screen-scroll').forEach(function (box) {
      var scope = box.closest('.pane, .screen');
      if (!scope) return;
      var head = box.querySelector('.head:not(.is-list)');
      var slot = scope.querySelector('.bnav .t-slot');
      if (!head || !slot) return;
      var update = function () {
        var boxTop = box.getBoundingClientRect().top;
        var headBottom = head.getBoundingClientRect().bottom;
        slot.classList.toggle('on', headBottom <= boxTop + 1);
      };
      box.addEventListener('scroll', update, { passive: true });
      update();
    });
  }

  /* ── 活读数与色板读数 ───────────────────────────────────── */
  function updateLive(band) {
    var bandText, actionText, dockText;
    if (!band.large) {
      bandText = '手机单栏（<' + LARGE_MIN + '）';
      actionText = '顶栏右上';
      dockText = '3 个 tab · 无圆钮';
    } else if (!band.dual) {
      bandText = '大屏单栏（' + LARGE_MIN + '–' + (DUAL_MIN - 1) + '）';
      actionText = '坞内右侧';
      dockText = '3 个 tab + 圆钮';
    } else {
      bandText = '双栏档（≥' + DUAL_MIN + '，本页单列）';
      actionText = '坞内右侧';
      dockText = '3 个 tab + 圆钮';
    }
    var values = {
      viewport: band.w + ' × ' + band.h,
      band: bandText,
      action: actionText,
      dock: dockText,
      topbar: '有',
      title: '顶栏',
      theme: themeLabel(store.theme)
    };
    document.querySelectorAll('[data-live]').forEach(function (el) {
      var v = values[el.dataset.live];
      if (v != null) el.textContent = v;
    });
  }

  function toHex(rgb) {
    var m = String(rgb).match(/\d+/g);
    if (!m || m.length < 3) return rgb;
    return '#' + m.slice(0, 3).map(function (n) {
      var s = Number(n).toString(16);
      return s.length === 1 ? '0' + s : s;
    }).join('');
  }

  function syncSwatchValues() {
    document.querySelectorAll('.sc-swatch').forEach(function (sw) {
      var colorEl = sw.querySelector('[data-swatch-color]');
      var valEl = sw.querySelector('[data-swatch-val]');
      if (!colorEl || !valEl) return;
      valEl.textContent = toHex(getComputedStyle(colorEl).backgroundColor);
    });
  }

  /* ── 按压接线（hover-class 的 Web 等价物）───────────────── */
  function wirePress(root) {
    root.querySelectorAll('[data-hover-class]').forEach(function (el) {
      var cls = el.getAttribute('data-hover-class');
      var stop = function (e) { if (el.hasAttribute('data-press-stop')) e.stopPropagation(); };
      el.addEventListener('pointerdown', function (e) { stop(e); el.classList.add(cls); });
      var up = function (e) { stop(e); el.classList.remove(cls); };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    });
  }

  /* ── T24 菜单：锚点按触发器所在容器计算（单栏 / 双栏两栏各自成立）── */
  var activeTrigger = null;
  var lastTrigger = null;
  var menuCloseTimer = null;

  function anchorMenu(trigger) {
    var r = trigger.getBoundingClientRect();
    var right = Math.max(14, window.innerWidth - r.right);
    menuPanel.style.setProperty('--menu-w', '252px');
    menuPanel.style.setProperty('--menu-right', right + 'px');
    menuPanel.style.setProperty('--menu-left', 'auto');
    if (trigger.closest('.bnav')) {
      var dock = trigger.closest('.bnav');
      var dockTop = dock.getBoundingClientRect().top;
      menuPanel.style.setProperty('--menu-top', 'auto');
      menuPanel.style.setProperty('--menu-bottom', Math.max(8, window.innerHeight - dockTop + 6) + 'px');
      menuPanel.style.setProperty('--menu-origin', 'bottom right');
    } else {
      var bar = trigger.closest('.ios-fixed-topbar');
      var bottom = bar ? bar.getBoundingClientRect().bottom : r.bottom;
      menuPanel.style.setProperty('--menu-top', (bottom + 6) + 'px');
      menuPanel.style.setProperty('--menu-bottom', 'auto');
      menuPanel.style.setProperty('--menu-origin', 'top right');
    }
  }

  function openMenu(trigger) {
    clearTimeout(menuCloseTimer);
    if (activeTrigger && activeTrigger !== trigger) {
      activeTrigger.classList.remove('is-open');
      activeTrigger.setAttribute('aria-expanded', 'false');
    }
    activeTrigger = trigger;
    lastTrigger = trigger;
    trigger.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    anchorMenu(trigger);
    menuLayer.hidden = false;
    menuLayer.classList.remove('is-closing');
    try { menuPanel.focus({ preventScroll: true }); } catch (e) { menuPanel.focus(); }
  }

  function closeMenu(restoreFocus) {
    if (menuLayer.hidden) return;
    if (menuLayer.classList.contains('is-closing')) return;
    menuLayer.classList.add('is-closing');
    if (activeTrigger) {
      activeTrigger.classList.remove('is-open');
      activeTrigger.setAttribute('aria-expanded', 'false');
      activeTrigger = null;
    }
    menuCloseTimer = setTimeout(function () {
      menuLayer.hidden = true;
      menuLayer.classList.remove('is-closing');
    }, 200);
    if (restoreFocus && lastTrigger && lastTrigger.isConnected) {
      try { lastTrigger.focus({ preventScroll: true }); } catch (e) { lastTrigger.focus(); }
    }
  }

  function closeMenuNow() {
    clearTimeout(menuCloseTimer);
    menuLayer.hidden = true;
    menuLayer.classList.remove('is-closing');
    activeTrigger = null;
  }

  /* ── T19 票务指南弹层：常驻挂载，关闭只挂 .is-closing ─────── */
  var guideMask = null;
  var guideTrigger = null;
  var guideCloseTimer = null;

  function initOverlays() {
    overlays.innerHTML =
      '<div class="ig-mask is-hidden" id="guideMask">' +
        '<div class="ig-panel" role="dialog" aria-modal="true" aria-label="广东城际-票务指南">' +
          '<div class="ig-head">' +
            '<span class="ig-head-title">广东城际-票务指南</span>' +
            '<button class="ig-close" type="button" aria-label="关闭" data-guide-close data-hover-class="press">' +
              '<i class="glyph glyph-close"></i>' +
            '</button>' +
          '</div>' +
          '<div class="ig-body">' +
            '<div class="ig-lead">以下内容整理自 12306 与广东城际官方公告，供出行参考。</div>' +
            '<div class="ig-card">' +
              '<div class="ig-sys-title blue"><span>12306 城际购票</span></div>' +
              '<div class="ig-p1"><span class="ig-dot"></span><span class="ig-pt"><i class="ig-inline-ico ig-ico-phone"></i>使用 <span class="hl-b">12306 App</span> 购票，刷身份证进站</span></div>' +
              '<div class="ig-p1"><span class="ig-dot"></span><span class="ig-pt"><i class="ig-inline-ico ig-ico-id"></i>儿童按 <span class="hl-b">年龄</span> 优惠</span></div>' +
              '<div class="ig-p2"><span class="ig-dot"></span><span class="ig-pt">6 周岁以下免票不占座</span></div>' +
              '<div class="ig-p2"><span class="ig-dot"></span><span class="ig-pt">6~14 周岁半价</span></div>' +
            '</div>' +
            '<div class="ig-card">' +
              '<div class="ig-sys-title red"><span>公交化票制</span></div>' +
              '<div class="ig-p1"><span class="ig-dot"></span><span class="ig-pt"><i class="ig-inline-ico ig-ico-qr"></i>扫码进站，<span class="hl-r">60 分钟</span> 内确认席位</span></div>' +
              '<div class="ig-p1"><span class="ig-dot"></span><span class="ig-pt"><i class="ig-inline-ico ig-ico-card"></i>支持 <span class="hl-b">交通卡</span> 与银联闪付</span></div>' +
            '</div>' +
            '<div class="ig-switch-row">' +
              '<span class="ig-switch-title">关闭后不再自动弹出</span>' +
              '<span role="switch" tabindex="0" aria-checked="false" data-guide-switch class="sc-switch"></span>' +
            '</div>' +
            '<div class="ig-foot">信息如有变动以车站公告为准 · 最后核对 2026-10-31</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    guideMask = document.getElementById('guideMask');
    wirePress(overlays);
  }

  function openGuide(trigger) {
    if (!guideMask) return;
    clearTimeout(guideCloseTimer);
    guideTrigger = trigger || null;
    guideMask.classList.remove('is-hidden', 'is-closing');
    var closeBtn = guideMask.querySelector('.ig-close');
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function closeGuide(restoreFocus) {
    if (!guideMask || guideMask.classList.contains('is-hidden') || guideMask.classList.contains('is-closing')) return;
    guideMask.classList.add('is-closing');
    guideCloseTimer = setTimeout(function () {
      guideMask.classList.add('is-hidden');
      guideMask.classList.remove('is-closing');
    }, 320);
    if (restoreFocus && guideTrigger && guideTrigger.isConnected) {
      try { guideTrigger.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function closeGuideNow() {
    if (!guideMask) return;
    clearTimeout(guideCloseTimer);
    guideMask.classList.add('is-hidden');
    guideMask.classList.remove('is-closing');
    guideTrigger = null;
  }

  /* ── 应用渲染与导航 ─────────────────────────────────────── */
  function go(href) {
    if (!href) return;
    if (location.hash === href) return;
    location.hash = href;
  }

  /* 滚动位置记忆：按路由 path 记录滚动容器的 scrollTop，仅存于内存，刷新即清零。
     单栏 #screenScroll 与双栏右栏 #rightScroll 共用栈页 path 作键，双栏左栏固定用 /patterns。 */
  var scrollPos = Object.create(null);
  var PATTERNS_ROOT_PATH = '/patterns';

  /* scroll 事件持续刷新记忆，供视口档位切换时使用：旧 DOM 在重排后可能已被
     新断点样式压缩，重渲染前读到的 scrollTop 不再代表切换前的位置 */
  function wireScrollMemory() {
    document.querySelectorAll('#screenScroll, #leftScroll, #rightScroll').forEach(function (box) {
      if (box.querySelector('.sc-empty-pane')) return;
      var key = box.id === 'leftScroll' ? PATTERNS_ROOT_PATH : store.route;
      box.addEventListener('scroll', function () {
        if (!box.isConnected) return;
        if (getBand().key !== lastBandKey) return;
        scrollPos[key] = box.scrollTop;
      }, { passive: true });
    });
  }

  function saveScrollPos(bandChanged) {
    if (bandChanged) return;
    var oldScreen = document.getElementById('screenScroll');
    if (oldScreen) scrollPos[store.route] = oldScreen.scrollTop;
    var oldLeft = document.getElementById('leftScroll');
    if (oldLeft) scrollPos[PATTERNS_ROOT_PATH] = oldLeft.scrollTop;
    var oldRight = document.getElementById('rightScroll');
    if (oldRight && !oldRight.querySelector('.sc-empty-pane')) scrollPos[store.route] = oldRight.scrollTop;
  }

  function restoreScrollPos(view, path) {
    if (view.mode === 'dual') {
      var left = document.getElementById('leftScroll');
      if (left) left.scrollTop = scrollPos[PATTERNS_ROOT_PATH] || 0;
      var right = document.getElementById('rightScroll');
      if (right) right.scrollTop = view.stack ? (scrollPos[path] || 0) : 0;
      return;
    }
    var screen = document.getElementById('screenScroll');
    if (screen) screen.scrollTop = scrollPos[path] || 0;
  }

  function renderApp() {
    var band = getBand();
    saveScrollPos(band.key !== lastBandKey);

    if (!menuLayer.hidden) closeMenuNow();
    closeGuideNow();
    closeAllSheetsNow();

    lastBandKey = band.key;
    var path = normalizePath(location.hash);
    var view = resolveView(path, band);
    store.route = path;

    clearTimeout(statesTimer);
    if (path !== '/patterns/states') {
      statesState.select = [];
    }

    app.style.maxWidth = view.mode === 'dual' ? 'none' : '';
    app.innerHTML = view.mode === 'dual' ? renderDual(view, band) : renderSingle(view, band);
    restoreScrollPos(view, path);
    wireScrollMemory();

    wirePress(app);
    wireHandoff();
    syncThemeUI();
    syncSwatchValues();
    paintThemeRows();
    updateLive(band);
    if (path === '/patterns/states') startStatesLoad(false);
    if (statesState.select.length) paintSelect();
  }

  function updateChromeForViewport() {
    var band = getBand();
    if (band.key !== lastBandKey) {
      renderApp();
    } else {
      updateLive(band);
      /* 视口高度变化时菜单锚点不动；重新量一次标题接力即可 */
      wireHandoff();
    }
  }

  /* ── 全局事件委托 ───────────────────────────────────────── */
  document.addEventListener('input', function (e) {
    if (e.target.matches && e.target.matches('[data-station-search]')) {
      sheetState.station.q = e.target.value;
      paintStationList();
      return;
    }
    if (e.target.matches && e.target.matches('[data-dtp-input]')) {
      var d = sheetState.dtp;
      var maxLength = d.mode === 'date' ? 8 : 4;
      var raw = toHalfWidth(e.target.value).replace(/\D/g, '').slice(0, maxLength);
      if (raw !== e.target.value) e.target.value = raw;
      previewDtpInput(raw);
    }
  });

  document.addEventListener('focusin', function (e) {
    if (e.target.matches && e.target.matches('[data-dtp-input]')) e.target.select();
  });

  document.addEventListener('focusout', function (e) {
    if (e.target.matches && e.target.matches('[data-dtp-input]')) normalizeDtpInput();
  });

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('.menu-trigger');
    if (trigger) {
      e.preventDefault();
      if (menuLayer.hidden) openMenu(trigger);
      else if (activeTrigger === trigger) closeMenu(true);
      else { closeMenuNow(); openMenu(trigger); }
      return;
    }

    var guideClose = e.target.closest('[data-guide-close]');
    if (guideClose) {
      closeGuide(true);
      return;
    }

    var guideOpen = e.target.closest('[data-guide-open]');
    if (guideOpen) {
      openGuide(guideOpen);
      return;
    }

    var guideSwitch = e.target.closest('[data-guide-switch]');
    if (guideSwitch) {
      guideSwitch.setAttribute('aria-checked', guideSwitch.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
      return;
    }

    if (guideMask && !guideMask.classList.contains('is-hidden') && e.target === guideMask) {
      closeGuide(true);
      return;
    }

    var themeBtn = e.target.closest('[data-theme-option]');
    if (themeBtn) {
      setTheme(themeBtn.dataset.themeOption);
      return;
    }

    var expandBtn = e.target.closest('[data-expand]');
    if (expandBtn) {
      e.preventDefault();
      e.stopPropagation();
      var open = expandBtn.getAttribute('aria-expanded') !== 'true';
      expandBtn.setAttribute('aria-expanded', String(open));
      expandBtn.setAttribute('aria-label', open ? '收起路线预览' : '展开路线预览');
      var chev = expandBtn.querySelector('.glyph-chevron-down');
      if (chev) chev.classList.toggle('open', open);
      var label = expandBtn.querySelector('span');
      if (label) label.textContent = open ? '收起' : '路线预览';
      var card = expandBtn.closest('.route-card');
      var preview = card && card.querySelector('.preview');
      if (preview) preview.classList.toggle('is-hidden', !open);
      return;
    }

    var formTab = e.target.closest('[data-form-tab]');
    if (formTab) {
      formState.tab = Number(formTab.dataset.formTab);
      var tabBar = formTab.closest('.toolbar');
      if (tabBar) {
        tabBar.querySelectorAll('[data-form-tab]').forEach(function (b) {
          b.classList.toggle('active', b === formTab);
        });
      }
      return;
    }

    var openStation = e.target.closest('[data-open-station]');
    if (openStation) {
      openSheet('station', { target: openStation.dataset.openStation, q: '', line: '' });
      return;
    }

    var stationSwap = e.target.closest('[data-station-swap]');
    if (stationSwap) {
      var tmp = formState.origin;
      formState.origin = formState.dest;
      formState.dest = tmp;
      paintStationValues();
      return;
    }

    var recentClear = e.target.closest('[data-recent-clear]');
    if (recentClear) {
      openSheet('confirm');
      return;
    }

    var recentDel = e.target.closest('[data-recent-del]');
    if (recentDel) {
      e.stopPropagation();
      formState.recent.splice(Number(recentDel.dataset.recentDel), 1);
      paintRecent();
      return;
    }

    var recentUse = e.target.closest('[data-recent-use]');
    if (recentUse) {
      var r = formState.recent[Number(recentUse.dataset.recentUse)];
      if (r) {
        formState.origin = r.from;
        formState.dest = r.to;
        paintStationValues();
      }
      return;
    }

    var openDtp = e.target.closest('[data-open-dtp]');
    if (openDtp) {
      var mode = openDtp.dataset.openDtp;
      openSheet('dtp', { mode: mode });
      return;
    }

    var sheetClose = e.target.closest('[data-sheet-close]');
    if (sheetClose) {
      closeSheet(sheetClose.dataset.sheetClose);
      return;
    }

    if (e.target.hasAttribute && e.target.hasAttribute('data-sheet-mask')) {
      closeSheet(e.target.dataset.sheetMask);
      return;
    }

    var stationLine = e.target.closest('[data-station-line]');
    if (stationLine) {
      var st = sheetState.station;
      st.line = st.line === stationLine.dataset.stationLine ? '' : stationLine.dataset.stationLine;
      var lineBar = stationLine.closest('.station-line-bar');
      if (lineBar) {
        lineBar.querySelectorAll('[data-station-line]').forEach(function (chip) {
          chip.classList.toggle('active', chip.dataset.stationLine === st.line);
        });
      }
      paintStationList();
      return;
    }

    var stationClear = e.target.closest('[data-station-clear]');
    if (stationClear) {
      sheetState.station.q = '';
      paintStationList();
      var search = document.querySelector('[data-station-search]');
      if (search) search.focus();
      return;
    }

    var pickStation = e.target.closest('[data-pick-station]');
    if (pickStation) {
      var target = sheetState.station.target;
      formState[target] = pickStation.dataset.pickStation;
      var valueEl = document.querySelector('[data-station-value="' + target + '"]');
      if (valueEl) {
        valueEl.textContent = formState[target];
        valueEl.classList.remove('is-empty');
      }
      closeSheet('station');
      return;
    }

    var dtpPrev = e.target.closest('[data-dtp-prev]');
    var dtpNext = e.target.closest('[data-dtp-next]');
    if (dtpPrev || dtpNext) {
      var d0 = sheetState.dtp;
      d0.ym = shiftDtpYm(d0.ym, dtpPrev ? -1 : 1);
      d0.day = Math.min(d0.day, dtpCal().days);
      paintDtpBody();
      setDtpInput(true);
      return;
    }

    var dtpDay = e.target.closest('[data-dtp-day]');
    if (dtpDay) {
      if (dtpDay.dataset.dtpYm) sheetState.dtp.ym = dtpDay.dataset.dtpYm;
      sheetState.dtp.day = Number(dtpDay.dataset.dtpDay);
      paintDtpBody();
      setDtpInput(true);
      return;
    }

    var dtpQuick = e.target.closest('[data-dtp-quick]');
    if (dtpQuick) {
      var quick = sheetState.dtp;
      if (quick.mode === 'date') {
        var quickToday = currentDate();
        quick.ym = quickToday.ym;
        quick.day = quickToday.day;
      } else {
        var nowParts = DATA.form.nowTime.split(':');
        quick.hour = nowParts[0];
        quick.minute = nowParts[1];
      }
      commitDtp();
      closeSheet('dtp');
      return;
    }

    var dtpAdd = e.target.closest('[data-dtp-add]');
    if (dtpAdd) {
      var addState = sheetState.dtp;
      var add = Number(dtpAdd.dataset.dtpAdd || 15);
      var total = (Number(addState.hour) * 60 + Number(addState.minute) + add) % 1440;
      var pad2 = function (n) { return String(n).padStart(2, '0'); };
      addState.hour = pad2(Math.floor(total / 60));
      addState.minute = pad2(total % 60);
      setDtpInput(true);
      alignDtpWheels(true);
      return;
    }

    var dtpConfirm = e.target.closest('[data-dtp-confirm]');
    if (dtpConfirm) {
      normalizeDtpInput();
      commitDtp();
      closeSheet('dtp');
      return;
    }

    var ttFilterBtn = e.target.closest('[data-tt-filter]');
    if (ttFilterBtn) {
      ttState.filter = Number(ttFilterBtn.dataset.ttFilter);
      var ttBar = ttFilterBtn.closest('.tt-toolbar');
      if (ttBar) {
        ttBar.querySelectorAll('[data-tt-filter]').forEach(function (b) {
          b.classList.toggle('active', b === ttFilterBtn);
        });
      }
      return;
    }

    var ttRow = e.target.closest('[data-tt-toggle]');
    if (ttRow) {
      var idx = ttRow.dataset.ttToggle;
      var open = !ttState.open[idx];
      ttState.open[idx] = open;
      ttRow.classList.toggle('is-open', open);
      ttRow.setAttribute('aria-expanded', String(open));
      var detail = ttRow.nextElementSibling;
      if (detail && detail.classList.contains('tt-detail')) detail.hidden = !open;
      return;
    }

    var sortBtn = e.target.closest('[data-sort]');
    if (sortBtn) {
      store.sort = sortBtn.dataset.sort;
      var bar = sortBtn.closest('.toolbar');
      if (bar) {
        bar.querySelectorAll('[data-sort]').forEach(function (b) {
          var on = b.dataset.sort === store.sort;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      return;
    }

    var confirmOk = e.target.closest('[data-confirm-ok]');
    if (confirmOk) {
      var ckind = sheetState.confirm.kind;
      if (ckind === 'resetDemo') {
        resetDemoData();
        return;
      }
      if (ckind === 'deleteSelected') {
        statesState.hidden = statesState.hidden.concat(statesState.select);
        statesState.select = [];
        paintManaged();
      } else {
        formState.recent = [];
        paintRecent();
      }
      closeSheet('confirm');
      return;
    }

    var statesReload = e.target.closest('[data-states-reload], [data-states-retry]');
    if (statesReload) {
      statesState.loaded = false;
      statesState.error = false;
      paintStatesStage();
      startStatesLoad(false);
      return;
    }

    var statesError = e.target.closest('[data-states-error]');
    if (statesError) {
      clearTimeout(statesTimer);
      statesState.error = true;
      statesState.loaded = false;
      paintStatesStage();
      return;
    }

    var noticeToggle = e.target.closest('[data-notice-toggle]');
    if (noticeToggle) {
      var strip = noticeToggle.closest('.notice-strip');
      var body = strip && strip.querySelector('.notice-body');
      var open = noticeToggle.getAttribute('aria-expanded') !== 'true';
      noticeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (body) body.hidden = !open;
      if (strip) strip.classList.toggle('is-open', open);
      return;
    }

    var noticeClose = e.target.closest('[data-notice-close]');
    if (noticeClose) {
      statesState.noticeClosed = true;
      renderApp();
      return;
    }

    var noticeRestore = e.target.closest('[data-notice-restore]');
    if (noticeRestore) {
      statesState.noticeClosed = false;
      renderApp();
      return;
    }

    var quietRefresh = e.target.closest('[data-quiet-refresh]');
    if (quietRefresh) {
      statesState.quietDone = true;
      var qtext = quietRefresh.parentNode.querySelector('.notice-text');
      if (qtext) qtext.textContent = DATA.states.notice.quietDone;
      quietRefresh.textContent = '已刷新';
      return;
    }

    var managedCard = e.target.closest('[data-managed]');
    if (managedCard) {
      var mid = managedCard.dataset.managed;
      var at = statesState.select.indexOf(mid);
      if (at >= 0) statesState.select.splice(at, 1);
      else statesState.select.push(mid);
      paintSelect();
      return;
    }

    var selectAll = e.target.closest('[data-select-all]');
    if (selectAll) {
      var ids = managedList().map(function (m) { return m.id; });
      statesState.select = statesState.select.length === ids.length ? [] : ids;
      paintSelect();
      return;
    }

    var selectDel = e.target.closest('[data-select-del]');
    if (selectDel) {
      if (!statesState.select.length) return;
      openSheet('confirm', { kind: 'deleteSelected' });
      return;
    }

    var managedRestore = e.target.closest('[data-managed-restore]');
    if (managedRestore) {
      statesState.hidden = [];
      paintManaged();
      return;
    }

    var transport = e.target.closest('[data-progress-toggle]');
    if (transport) {
      var playing = transport.dataset.playing === '1';
      var icon = transport.querySelector('.glyph');
      if (icon) {
        var bare = icon.classList.contains('glyph-play-bare') || icon.classList.contains('glyph-pause-bare');
        icon.classList.remove('glyph-play', 'glyph-pause', 'glyph-play-bare', 'glyph-pause-bare');
        icon.classList.add((playing ? 'glyph-play' : 'glyph-pause') + (bare ? '-bare' : ''));
      }
      transport.dataset.playing = playing ? '0' : '1';
      transport.setAttribute('aria-label', playing ? '继续' : '暂停');
      return;
    }

    var themeRow = e.target.closest('[data-theme-row]');
    if (themeRow) {
      setTheme(themeRow.dataset.themeRow);
      return;
    }

    var resetRow = e.target.closest('[data-reset-demo]');
    if (resetRow) {
      openSheet('confirm', { kind: 'resetDemo' });
      return;
    }

    var hrefRow = e.target.closest('[data-href]');
    if (hrefRow && !hrefRow.closest('#menuLayer')) {
      window.location.href = hrefRow.dataset.href;
      return;
    }

    var patternCard = e.target.closest('[data-pattern]');
    if (patternCard) {
      var pid = patternCard.dataset.pattern;
      var p = patternOf(pid);
      if (!p) return;
      var bandNow = getBand();
      var pathNow = normalizePath(location.hash);
      var viewNow = resolveView(pathNow, bandNow);
      if (viewNow.mode === 'dual' && viewNow.patternId === pid) {
        /* 再次点已选卡：不重复入栈，也不改右栏 */
        return;
      }
      go(p.href);
      return;
    }

    var routeCard = e.target.closest('[data-open-route]');
    if (routeCard) {
      go('#/patterns/route-detail');
      return;
    }

    var backEl = e.target.closest('[data-back]');
    if (backEl) {
      var fallback = backEl.getAttribute('data-back') || '#/patterns';
      if (location.hash === fallback) return;
      /* 栈顶返回：直接回父级路由；浏览器历史仍可用系统返回 */
      go(fallback);
      return;
    }

    var routeEl = e.target.closest('[data-route]');
    if (routeEl) {
      var href = routeEl.getAttribute('data-route');
      if (href) go(href);
      return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.target.closest && e.target.closest('[data-dtp-input]') && e.key === 'Enter') {
      e.preventDefault();
      normalizeDtpInput();
      e.target.blur();
      return;
    }
    if (e.key === 'Escape') {
      if (guideMask && !guideMask.classList.contains('is-hidden')) {
        closeGuide(true);
        return;
      }
      if (!menuLayer.hidden) {
        closeMenu(true);
        return;
      }
    }
    var guideSwitchKey = e.target.closest && e.target.closest('[data-guide-switch]');
    if (guideSwitchKey && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      guideSwitchKey.click();
      return;
    }
    var routeEl = e.target.closest && e.target.closest('[data-route], [data-back], [data-tt-toggle], [data-open-station], [data-open-dtp], [data-station-swap]');
    if (routeEl && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (routeEl.hasAttribute('data-back')) routeEl.click();
      else {
        var href = routeEl.getAttribute('data-route');
        if (href) go(href);
      }
    }
  });

  menuLayer.addEventListener('click', function (e) {
    if (!e.target.closest('.menu')) closeMenu(false);
  });

  menuPanel.addEventListener('click', function (e) {
    var item = e.target.closest('.menu-item');
    if (!item) return;
    if (item.dataset.theme) {
      setTheme(item.dataset.theme);
      return;
    }
    if (item.dataset.href) {
      closeMenu(false);
      window.location.href = item.dataset.href;
    }
  });

  window.addEventListener('hashchange', function () {
    renderApp();
  });

  var resizeRaf = 0;
  function onViewportChange() {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(updateChromeForViewport);
  }
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
  if (mqLarge.addEventListener) mqLarge.addEventListener('change', onViewportChange);
  else if (mqLarge.addListener) mqLarge.addListener(onViewportChange);
  if (mqDual.addEventListener) mqDual.addEventListener('change', onViewportChange);
  else if (mqDual.addListener) mqDual.addListener(onViewportChange);

  /* ── 启动 ───────────────────────────────────────────────── */
  applyTheme(store.theme);
  initOverlays();
  paintSheets();
  wirePress(menuPanel);
  if (!location.hash || location.hash.indexOf('#/') !== 0) {
    try { history.replaceState(null, '', '#/basics'); } catch (e) { location.hash = '#/basics'; }
  }
  renderApp();
})();
