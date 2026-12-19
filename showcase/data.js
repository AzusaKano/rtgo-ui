/* Slate 样板间 —— 示例数据与目录（单源）
   页面里出现的名称、色板清单、字阶清单、底栏目录、模式入口与路线数据都从这里取。 */

window.SHOWCASE = {
  version: '0.2.1',

  demo: {
    origin: '竹料',
    dest: '广州南站',
    date: '2026-12-20',
    dateLabel: '12月20日（周日）',
    time: '19:15',
    updatedAt: '2026-11-03 的查询记录'
  },

  themes: [
    { id: 'auto', label: '跟随系统' },
    { id: 'light', label: '浅色' },
    { id: 'dark', label: '深色' }
  ],

  tabs: [
    { id: 'basics', label: '基础', icon: 'home', href: '#/basics' },
    { id: 'patterns', label: '模式', icon: 'bookmark', href: '#/patterns' },
    { id: 'settings', label: '设置', icon: 'settings', href: '#/settings' }
  ],

  swatches: [
    { token: '--bg', label: '页面底色' },
    { token: '--card', label: '卡片面' },
    { token: '--card-lift', label: '浮起面' },
    { token: '--fill', label: '填充' },
    { token: '--brand', label: '品牌' },
    { token: '--brand-tint', label: '品牌淡染' },
    { token: '--green', label: '正常' },
    { token: '--warn', label: '提醒' },
    { token: '--danger', label: '警示' },
    { token: '--text', label: '主文' },
    { token: '--text-2', label: '次文' },
    { token: '--text-3', label: '弱文' },
    { token: '--border', label: '描边' }
  ],

  typeScale: [
    { token: '--fs-hero-27', label: 'hero-27', sample: 'Slate 样板间', weight: 800 },
    { token: '--fs-title-21', label: 'title-21', sample: '区块标题', weight: 800 },
    { token: '--fs-strong-17', label: 'strong-17', sample: '卡片主项', weight: 700 },
    { token: '--fs-body-15', label: 'body-15', sample: '正文与说明文字', weight: 400 },
    { token: '--fs-sub-13', label: 'sub-13', sample: '辅助说明', weight: 400 },
    { token: '--fs-small-12', label: 'small-12', sample: '标签与注释', weight: 500 },
    { token: '--fs-micro-11', label: 'micro-11', sample: '最细注释', weight: 400 },
    { token: '--fs-tag-10', label: 'tag-10', sample: 'TAG · 状态标记', weight: 700 }
  ],

  lines: {
    intercity: { id: 'intercity', name: '城际', color: '#414f8d', onLight: false },
    line14: { id: 'line14', name: '14号线', color: '#6F2D25', onLight: false },
    line7: { id: 'line7', name: '7号线', color: '#A8D24E', onLight: true },
    line11: { id: 'line11', name: '11号线', color: '#ECBC43', onLight: true },
    line2: { id: 'line2', name: '2号线', color: '#2C659B', onLight: false }
  },

  /* 模式入口：卡面文案、标签、对应件与路由同源 */
  patterns: [
    {
      id: 'routes',
      title: '路线方案与详情',
      tags: ['方案卡', '时间轴', '浅色深字'],
      facts: [
        { label: '栈深', value: '两级' },
        { label: '左栏当前项', value: '卡式描边' },
        { label: '主要件', value: 'T04·T07·T08' }
      ],
      href: '#/patterns/routes',
      back: '#/patterns'
    },
    {
      id: 'timetable',
      title: '城际时刻表',
      tags: ['粘性表头', '展开行'],
      facts: [
        { label: '结构', value: '查询摘要 + 表' },
        { label: '展开', value: '站站时刻' },
        { label: '主要件', value: 'T09·T18-04' }
      ],
      href: '#/patterns/timetable',
      back: '#/patterns'
    },
    {
      id: 'form',
      title: '表单与弹层',
      tags: ['选站', '日期时间', '确认框'],
      facts: [
        { label: '弹层', value: '半屏 / 对话框' },
        { label: '回填', value: '选站 / 日期' },
        { label: '主要件', value: 'T05·T10·T21' }
      ],
      href: '#/patterns/form',
      back: '#/patterns'
    },
    {
      id: 'states',
      title: '状态与进度',
      tags: ['骨架', '空态', '选择栏', '圆环'],
      facts: [
        { label: '反馈', value: '加载 / 错误 / 空' },
        { label: '管理', value: '选择栏' },
        { label: '主要件', value: 'T11·T22·T25' }
      ],
      href: '#/patterns/states',
      back: '#/patterns'
    }
  ],

  /* 三张方案样本：同一查询（竹料 → 广州南站），取自 2026-11-03 的查询记录 */
  routeSorts: [
    { id: 'best', label: '最优' },
    { id: 'transfer', label: '最少换乘' },
    { id: 'earliest', label: '最早到达' }
  ],

  routes: [
    {
      id: 'r1',
      dur: '1小时14分',
      price: '28元',
      mode: '城际＋地铁',
      transfer: 2,
      start: '19:21',
      end: '20:35',
      warn: '',
      recommended: true,
      tags: [
        { label: '推荐', cls: 'is-recommend' },
        { label: '用时最短', cls: 'is-time' }
      ],
      modes: [
        { label: 'S4739', lineId: 'intercity', gate: false },
        { label: 'C4893', lineId: 'intercity', gate: false },
        { label: '7号线', lineId: 'line7', gate: true }
      ],
      preview: [
        { time: '19:21', station: '竹料', line: 'S4739', lineId: 'intercity' },
        { time: '20:13', station: '番禺', line: 'C4893', lineId: 'intercity' },
        { time: '20:25', station: '陈村', line: '7号线', lineId: 'line7' },
        { time: '20:35', station: '广州南站', line: '', lineId: '' }
      ]
    },
    {
      id: 'r2',
      dur: '1小时19分',
      price: '20元',
      mode: '城际＋地铁',
      transfer: 2,
      start: '21:13',
      end: '22:32',
      warn: 'lastTrain',
      recommended: false,
      tags: [
        { label: '最便宜', cls: 'is-price' }
      ],
      modes: [
        { label: 'S4729', lineId: 'intercity', gate: false },
        { label: '11号线', lineId: 'line11', gate: true },
        { label: '2号线', lineId: 'line2', gate: false }
      ],
      preview: [
        { time: '21:13', station: '竹料', line: 'S4729', lineId: 'intercity' },
        { time: '21:46', station: '琶洲', line: '11号线', lineId: 'line11' },
        { time: '', station: '江泰路', line: '2号线', lineId: 'line2' },
        { time: '22:32', station: '广州南站', line: '', lineId: '' }
      ]
    },
    {
      id: 'r3',
      dur: '34分',
      price: '24元',
      mode: '城际',
      transfer: 0,
      start: '22:49',
      end: '23:23',
      warn: '',
      recommended: false,
      tags: [
        { label: '直达', cls: '' },
        { label: '少换乘', cls: 'is-comfort' }
      ],
      modes: [
        { label: 'S4741', lineId: 'intercity', gate: false }
      ],
      preview: [
        { time: '22:49', station: '竹料', line: 'S4741', lineId: 'intercity' },
        { time: '23:23', station: '番禺', line: '', lineId: '' }
      ]
    }
  ],

  /* 路线详情：第 1 条方案的分段与时间轴（同站换乘只写一站，同台换乘写明站台） */
  detail: {
    title: '路线详情',
    sub: '竹料 → 广州南站 · 1 小时 14 分',
    summary: [
      { t: 'n', v: '1' }, { t: 's', v: '小时' }, { t: 'n', v: '14' }, { t: 's', v: '分' },
      { t: 's', v: ' · ' }, { t: 'n', v: '28' }, { t: 's', v: '元' },
      { t: 's', v: ' · 换乘' }, { t: 'n', v: '2' }, { t: 's', v: '次' }
    ],
    blocks: [
      {
        kind: 'segment',
        order: 1,
        typeText: '城际',
        durationText: '56分钟',
        guideEntry: true,
        items: [
          { kind: 'row', time: '19:21', label: '出发', station: '竹料', badge: 'S4739', lineId: 'intercity', meta: '1站台' },
          { kind: 'row', time: '19:58', label: '到达', station: '番禺', lineId: 'intercity', secondary: '4站台' },
          { kind: 'inner', title: '同台换乘', subtitle: 'S4739 → C4893 · 不出闸', platform: '4站台' },
          { kind: 'row', time: '20:13', label: '出发', station: '番禺', badge: 'C4893', lineId: 'intercity', meta: '4站台' },
          { kind: 'row', time: '20:17', label: '到达', station: '陈村', lineId: 'intercity', secondary: '2站台', last: true }
        ]
      },
      {
        kind: 'transfer',
        intercity: false,
        title: '换乘至地铁',
        subtitle: '陈村',
        note: '同站换乘：出闸后经地面换乘，需重新安检。'
      },
      {
        kind: 'segment',
        order: 2,
        typeText: '地铁',
        durationText: '10分钟',
        items: [
          { kind: 'row', time: '20:25', label: '出发', station: '陈村', badge: '7号线', lineId: 'line7', meta: '3站' },
          { kind: 'row', time: '20:35', label: '到达', station: '广州南站', lineId: 'line7', last: true }
        ]
      }
    ]
  },

  timetable: {
    from: '广州东',
    to: '深圳',
    dateLabel: '12月20日',
    dateWeek: '周日',
    filters: ['全程', '本段'],
    footnote: '时刻以车站公告为准 · 示例数据取自 2026-11-03 的查询记录',
    trains: [
      {
        code: 'C7011', dep: '07:12', arr: '08:17', dur: '65分',
        originTerminal: '广州东', destTerminal: '深圳', terminalArr: '08:17', terminalDep: '07:12',
        routeText: '经东莞南 · 全程 65 分钟', stat: '二等座 有票<br>全程 139 公里',
        stations: [
          { seq: 1, name: '广州东', arr: '—', dep: '07:12', mileage: '0km', state: 'start' },
          { seq: 2, name: '东莞南', arr: '07:48', dep: '07:50', mileage: '72km', state: 'range' },
          { seq: 3, name: '深圳', arr: '08:17', dep: '—', mileage: '139km', state: 'end' }
        ]
      },
      {
        code: 'C7013', dep: '07:48', arr: '08:36', dur: '48分',
        originTerminal: '广州东', destTerminal: '深圳', terminalArr: '08:36', terminalDep: '07:48',
        routeText: '经东莞 · 全程 48 分钟', stat: '二等座 有票<br>全程 139 公里',
        stations: [
          { seq: 1, name: '广州东', arr: '—', dep: '07:48', mileage: '0km', state: 'start' },
          { seq: 2, name: '东莞', arr: '08:10', dep: '08:12', mileage: '81km', state: 'range' },
          { seq: 3, name: '深圳', arr: '08:36', dep: '—', mileage: '139km', state: 'end' }
        ]
      },
      {
        code: 'C7015', dep: '08:05', arr: '09:12', dur: '67分',
        originTerminal: '广州东', destTerminal: '深圳', terminalArr: '09:12', terminalDep: '08:05',
        routeText: '经东莞南、东莞 · 全程 67 分钟', stat: '二等座 余票充足<br>全程 139 公里',
        stations: [
          { seq: 1, name: '广州东', arr: '—', dep: '08:05', mileage: '0km', state: 'start' },
          { seq: 2, name: '东莞南', arr: '08:41', dep: '08:43', mileage: '72km', state: 'range' },
          { seq: 3, name: '东莞', arr: '08:56', dep: '08:58', mileage: '81km', state: 'range' },
          { seq: 4, name: '深圳', arr: '09:12', dep: '—', mileage: '139km', state: 'end' }
        ]
      }
    ]
  },

  /* 状态与进度：同一份查询记录在「加载 / 内容 / 空 / 管理」四态下的样子 */
  states: {
    statusRows: [
      { title: '城际 · 广佛肇', sub: '行车间隔 12 分 · 末班 22:45' },
      { title: '14 号线', sub: '行车间隔 4 分 · 末班 23:12' },
      { title: '7 号线', sub: '延误约 8 分 · 末班 23:05' }
    ],
    notice: {
      title: '12 月 20 日起，7 号线陈村站 A 口封闭',
      body: '受地面施工影响，陈村站 A 口自 12 月 20 日起封闭，预计 2027 年 1 月 15 日恢复。\n期间请由 B 口进出；换乘城际需多步行约 3 分钟。',
      quiet: '线路数据为 2026-11-03 的查询记录，非实时',
      quietDone: '线路数据已刷新 · 刚刚'
    },
    warning: {
      title: '换乘时间紧张',
      desc: '换乘步行约需 4 分钟，当前预留 <b>2 分钟</b>。'
    },
    managed: [
      { id: 'm1', title: '竹料 → 广州南站', sub: '12月20日 19:15 · 3 个方案', meta: '1小时14分' },
      { id: 'm2', title: '广州东 → 深圳', sub: '12月20日 07:12 · 3 趟车', meta: '65分' },
      { id: 'm3', title: '番禺 → 陈村', sub: '12月19日 21:40 · 2 个方案', meta: '26分' }
    ],
    downloads: {
      line: { title: '城际时刻包 · 全量', sub: '12.4 MB / 20.1 MB' },
      ring: { title: '站点图缓存 · 广佛线', sub: '6.1 MB / 20.1 MB' },
      done: { title: '路网底图 · 2026-12', sub: '20.1 MB · 3 分 12 秒' },
      page: { title: '路网底图 · 增量更新', sub: '18.0 MB / 25.0 MB' }
    }
  },

  about: {
    app: '0.2.1',
    assets: 'v1.42',
    shape: '单栏 · 双栏（≥790）',
    privacy: '本地静态示例，不上报任何信息。',
    license: '../LICENSE'
  },

  form: {
    tabs: ['乘车方案', '城际时刻表', '附加功能'],
    dateLabel: '今天',
    timeLabel: '19:15',
    nowTime: '19:15',
    recent: [
      { from: '竹料', to: '广州南站' },
      { from: '广州东', to: '深圳' },
      { from: '番禺', to: '陈村' }
    ],
    lines: [
      { id: 'ic', name: '城际', color: '#414f8d' },
      { id: 'l2', name: '2号线', color: '#2C659B' },
      { id: 'l7', name: '7号线', color: '#A8D24E', onLight: true },
      { id: 'l11', name: '11号线', color: '#ECBC43', onLight: true }
    ],
    stations: [
      { name: '广州南站', branch: '城际', city: '广州 · 番禺', mark: '换乘', tone: 'blue', lines: ['ic', 'l2', 'l7'] },
      { name: '广州东站', branch: '城际', city: '广州 · 天河', mark: '', tone: 'gray', lines: ['ic'] },
      { name: '竹料', branch: '城际', city: '广州 · 白云', mark: '', tone: 'gray', lines: ['ic'] },
      { name: '陈村', branch: '城际', city: '佛山 · 顺德', mark: '', tone: 'gray', lines: ['ic', 'l7'] },
      { name: '番禺', branch: '城际', city: '广州 · 番禺', mark: '换乘', tone: 'blue', lines: ['ic', 'l7'] },
      { name: '虎门北', branch: '城际', city: '东莞', mark: '', tone: 'gray', lines: ['ic'] },
      { name: '长安', branch: '城际', city: '东莞', mark: '', tone: 'gray', lines: ['ic'] }
    ],
    calendarMonths: {
      '2026-11': { year: 2026, month: 11, lead: 0, days: 30 },
      '2026-12': { year: 2026, month: 12, lead: 2, days: 31 },
      '2027-01': { year: 2027, month: 1, lead: 5, days: 31 }
    },
    hours: Array.from({ length: 24 }, function (_, i) { return String(i).padStart(2, '0'); }),
    minutes: Array.from({ length: 60 }, function (_, i) { return String(i).padStart(2, '0'); })
  }
};