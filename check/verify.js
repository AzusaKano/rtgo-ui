#!/usr/bin/env node
/* ============================================================================
   RTGo_slate A 类断言（design-migration-parity 阶段④）
   原则：
     - 母本值**现查**于母本样式表（不写死期望 → 防自指测试）；
     - 每条断言输出 ID（与 件号表.md 共用同一批 ID）；
     - 资产包(rtgo-slate.css) 对母本逐件核；gallery 对「接线」核（孤儿=0 / 死控件=0）。
   用法：node verify.js [--master dir] [--host dir] [--css path] [--gallery path]
   外部使用（无母本）：
     --master / --host 缺省为空（不再写死作者本机路径）。两者缺失时脚本**不报错退出**，
     只跑本仓库自洽检查（bundle 完整性含底座 / 手册覆盖 / gallery 接线），并打印一行说明。
     要让对账组跑起来：--master <母本根目录>（含 app.wxss）、--host <另一产品根目录>，
     或设环境变量 RTGO_MASTER / RTGO_HOST2。
   反向注入（铁律3）：复制 css 改坏一处再跑，必须变红。见 README。
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
function argOf(name, dflt) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; }
const HERE = __dirname;
const MASTER = argOf('--master', process.env.RTGO_MASTER || '');
const CSS = argOf('--css', path.join(HERE, '..', 'rtgo-slate.css'));
const BASE = argOf('--base', path.join(path.dirname(CSS), 'rtgo-base.css'));
const TOKENS = argOf('--tokens', path.join(path.dirname(CSS), 'rtgo-tokens.css'));
const COMPONENTS = argOf('--components', path.join(path.dirname(CSS), 'rtgo-components.css'));
const GALLERY = argOf('--gallery', path.join(HERE, '..', 'gallery.html'));
const HOST = argOf('--host', process.env.RTGO_HOST2 || '');

const F = {
  app: 'app.wxss', idx: 'pages/index/index.wxss', tt: 'pages/timetable/timetable.wxss',
  tl: 'pages/results-timeline/results-timeline.wxss', det: 'pages/detail/detail.wxss',
  er: 'pages/exit-review/exit-review.wxss',
  sp: 'components/station-picker/station-picker.wxss', dtp: 'components/datetime-picker/datetime-picker.wxss',
  mp: 'components/map-station-picker/map-station-picker.wxss', sd: 'components/station-detail-panel/station-detail-panel.wxss',
  snp: 'components/station-nav-picker/station-nav-picker.wxss',
  exs: 'pages/exit-survey/exit-survey.wxss',   // ex-* 与 exit-review 同值合并，仍入哨兵监视
  ig: 'components/intercity-guide/intercity-guide.wxss',   // T19 票务指南弹层（v1.6 新增页）
  conf: 'components/confirm-dialog/confirm-dialog.wxss',   // T21 确认对话框（v1.14 新增组件）
};
/* ---------- 母本 / 另一产品：作者本地才有的仓库，对他人默认不存在 ----------
   本脚本有两类检查：
     a) 对账类（1)~4b)）——需要 --master（微信母本工程）与 --host（另一产品）；
     b) 自洽类（4c/4d/5）——只读本仓库文件（bundle 完整性含底座 / 手册覆盖 / gallery 接线）。
   他人 clone 下来跑，通常只有 (b) 可跑。缺参数时**不报栈、不冒充通过**：
   先给一行说明，再跳过 (a)，退出码按 (b) 的结果定。 */
const HAVE_MASTER = !!MASTER && fs.existsSync(path.join(MASTER, 'app.wxss'));
const masterText = {};
/* 逐文件容错读：新族登记的文件在旧母本里可能不存在（如 v1.14 的 confirm-dialog）。
   缺文件 → 该族断言自动落到「未做」，而不是让整个脚本抛栈。 */
for (const k in F) {
  if (!HAVE_MASTER) { masterText[k] = ''; continue; }
  try { masterText[k] = fs.readFileSync(path.join(MASTER, F[k]), 'utf8'); }
  catch (e) { masterText[k] = ''; }
}
const rtgoText = fs.readFileSync(CSS, 'utf8');
const baseText = fs.readFileSync(BASE, 'utf8');
const tokensText = fs.readFileSync(TOKENS, 'utf8');
const componentsText = fs.readFileSync(COMPONENTS, 'utf8');
const galleryText = fs.readFileSync(GALLERY, 'utf8');
/* T17 回收件的真值源 = 另一产品文件（origin=另一产品，见T17 段声明） */
const HOSTFILES = {
  kitui: 'src/styles/ui-kit.css', kitapp: 'src/styles/app.css',
};
const HAVE_HOST = !!HOST && Object.values(HOSTFILES).every(f => fs.existsSync(path.join(HOST, f)));
const hostText = {};
for (const k in HOSTFILES) hostText[k] = HAVE_HOST ? fs.readFileSync(path.join(HOST, HOSTFILES[k]), 'utf8') : '';
const host = { kitui: parseRules(hostText.kitui), kitapp: parseRules(hostText.kitapp) };

/* ---------- 极简 CSS 解析：剥注释；顶层规则；@media 抓一层 ---------- */
function stripComments(t) { return t.replace(/\/\*[\s\S]*?\*\//g, ''); }
/* 选择器列表要拆开：「.a,.b{}」在 CSS 里是两条规则，不拆的话按单个选择器查找会全部落空
   （2026-11-06 引入 .sheet-* 别名时发现：合并写法用旧解析器一条都取不到）。 */
function splitSel(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function parseRules(text) {
  const t = stripComments(text), out = [], media = [];
  const readBlock = (from) => { let d = 0; for (let j = from; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}') { d--; if (!d) return j; } } return -1; };
  let i = 0;
  while (i < t.length) {
    const b = t.indexOf('{', i); if (b < 0) break;
    const sel = t.slice(i, b).trim().replace(/\s+/g, ' ');
    if (sel.startsWith('@media')) {
      const end = readBlock(b); if (end < 0) break;
      media.push({ cond: sel, ...parseRules(t.slice(b + 1, end)) }); i = end + 1; continue;
    }
    const end = readBlock(b); if (end < 0) break;
    const decls = parseDecls(t.slice(b + 1, end));
    splitSel(sel).forEach(one => out.push({ sel: one, decls }));
    i = end + 1;
  }
  return { rules: out, media };
}
function parseDecls(t) {
  const map = new Map();
  t.split(';').forEach(p => { const c = p.indexOf(':'); if (c < 0) return; const k = p.slice(0, c).trim(), v = p.slice(c + 1).trim(); if (k && !map.has(k)) map.set(k, v); });
  return map;
}
const norm = s => String(s).replace(/\s+/g, '').toLowerCase();

const master = {}; for (const k in F) master[k] = parseRules(masterText[k]);
const rtgo = { css: parseRules(rtgoText) };

/* T16 迁移（v1.5）：组件值已令牌化——比对前把两侧的 var(--x) 各用**自己的令牌表**解析到
   「现值层」再比对（母本用母本表，rtgo 用 rtgo 表；令牌层一致性由 T01/T02 对账单独看守）。
   未在表中的（--nav-bar-height 等）保留原样。 */
function makeResolver(map) {
  return v => String(v).replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (m, name, fb) => {
    const hit = map.get(name);
    if (hit != null) return hit;
    return fb != null ? fb : m;
  });
}
const masterTokenMap = (() => { const map = new Map(); parseRules(masterText.app).rules.forEach(r => { if (r.sel !== 'page') return; r.decls.forEach((v, k) => { if (k.startsWith('--') && !map.has(k)) map.set(k, v); }); }); return map; })();
const rtgoTokenMap = (() => { const map = new Map(); rtgo.css.rules.forEach(r => { if (r.sel !== 'body') return; r.decls.forEach((v, k) => { if (k.startsWith('--') && !map.has(k)) map.set(k, v); }); }); return map; })();
const resolveMaster = makeResolver(masterTokenMap);
const resolveVars = makeResolver(rtgoTokenMap);

function rulesOf(srcObj, file) { return srcObj[file].rules; }
/* 同名规则合并后取一条声明。
   同名规则可能有多条：逗号列表在 parseRules 里被拆成「每选择器一条」，同一个类还可能被
   后面的状态/媒体/按压组再次声明。这里按源码顺序合并声明，再取属性：
     - occ='last'（默认）：最后一个「声明了该属性」的值 —— 即浏览器级联后的现值；
     - occ='first'：第一个「声明了该属性」的值 —— 基态值（对比派生档/基础档时用）。
   关键：只带 transition 的按压组不会声明目标属性，因此不再把它前面的基态值盖成 null。
   2026-11-09 那批 29 条静默「未做」正是 last 命中一条没有该属性的同名规则造成的。
   断言本身是逗号列表时（如 .panel,.route-card,.summary,.segment），逐成员取合并值；
   要求每个成员都存在且值一致，否则视为取不到（不能拿半个组冒充整组）。 */
function mergedDecls(srcObj, file, sel, occ) {
  const nsel = norm(sel);
  const out = new Map();
  rulesOf(srcObj, file).forEach(r => {
    if (norm(r.sel) !== nsel) return;
    r.decls.forEach((v, k) => {
      if (occ !== 'first' || !out.has(k)) out.set(k, v);
    });
  });
  return out;
}
function findDecl(srcObj, file, sel, prop, occ) {
  const parts = splitSel(String(sel));
  if (parts.length > 1) {
    let v = null;
    for (const p of parts) {
      const x = findDecl(srcObj, file, p, prop, occ);
      if (x == null) return null;
      if (v == null) v = x;
      else if (norm(v) !== norm(x)) return null;
    }
    return v;
  }
  const map = mergedDecls(srcObj, file, sel, occ);
  return map.has(prop) ? map.get(prop) : null;
}

/* ---------- 结果容器 ---------- */
const rows = [];
function row(id, item, masterVal, gotVal, verdict, note) {
  rows.push({ id, item, master: masterVal, got: gotVal, verdict, note: note || '' });
}
/* master 取 file+sel+occ；rtgo 取同一选择器（rtgoSel 仅作用域件不同） */
function cmp(id, item, file, sel, prop, occ, rtgoSel) {
  const m = findDecl(master, file, sel, prop, occ || 'last');
  const g = findDecl(rtgo, 'css', rtgoSel || sel, prop, occ || 'last');
  if (m == null || g == null) { row(id, item + ' · ' + sel + '{' + prop + '}', m, g, '未做', m == null ? '母本找不到该选择器/属性' : '资产包找不到该选择器/属性'); return false; }
  const ok = norm(resolveMaster(m)) === norm(resolveVars(g));
  row(id, item + ' · ' + sel + '{' + prop + '}', m, g, ok ? '通过' : '不通过');
  return ok;
}
function cmpContains(id, item, file, needle, rtgoNeedle) {
  const hay = t => stripComments(t).replace(/\s+/g, ' ');
  const rNeedle = rtgoNeedle || needle;
  const m = hay(masterText[file]).includes(needle), g = hay(rtgoText).includes(rNeedle);
  const verdict = m && g ? '通过' : m ? '不通过' : '未做';
  row(id, item + ' · 母本含「' + (needle.length > 40 ? needle.slice(0, 40) + '…' : needle) + '」/ 资产含「' + (rNeedle.length > 40 ? rNeedle.slice(0, 40) + '…' : rNeedle) + '」', file, g ? '存在' : '缺失', verdict, m ? '' : 'needle 在母本中不存在（检查 needle 本身）');
  return verdict === '通过';
}
/* M0 裁决移除断言：母本有、资产必须没有（如 O-02 sticky-topbar，审阅判定"效果不佳，移除"） */
function cmpRemoved(id, item, file, needle) {
  const hay = t => stripComments(t).replace(/\s+/g, ' ');
  const m = hay(masterText[file]).includes(needle), g = hay(rtgoText).includes(needle);
  const verdict = m && !g ? '通过' : m ? '不通过' : '未做';
  row(id, item + ' · 应无「' + needle + '」', m ? '母本存在' : '母本无', g ? '资产仍存在' : '资产已移除', verdict, 'M0 R-12（2026-10-31 定稿）');
  return verdict === '通过';
}
function cmpConvert(id, item, file, sel, prop, occ, expect) {
  const m = findDecl(master, file, sel, prop, occ || 'last');
  const g = findDecl(rtgo, 'css', sel, prop, occ || 'last');
  const ok = g != null && norm(g) === norm(expect);
  row(id, item + ' · ' + sel + '{' + prop + '}', m + ' → ' + expect, g, ok ? '换件' : '不通过', 'B 换件记录：T15 口径换算，值零漂移由 expect 钉住');
  return ok;
}
/* 基态组断言：断言的选择器本身就是一组逗号列表，逐个成员比对 transition。
   以前拿整串组名去精确匹配规则，parseRules 拆条后永远取不到 ⇒ T13 七组全红。
   这里要求每个成员都真的有 transition，且与母本同名成员解析后相等。 */
function cmpGroup(id, item, file, sel) {
  const parts = splitSel(sel);
  const pick = (o, key, p) => {
    const nsel = norm(p);
    const hits = rulesOf(o, key).filter(r => norm(r.sel) === nsel && r.decls.has('transition'));
    return hits.length ? hits[hits.length - 1].decls.get('transition') : null;
  };
  const m = new Map(), g = new Map();
  parts.forEach(p => {
    const mv = pick(master, file, p); if (mv != null) m.set(norm(p), mv);
    const gv = pick(rtgo, 'css', p); if (gv != null) g.set(norm(p), gv);
  });
  let ok = m.size === parts.length && g.size === parts.length;
  if (ok) for (const [k, mv] of m) {
    if (!g.has(k) || norm(resolveMaster(mv)) !== norm(resolveVars(g.get(k)))) { ok = false; break; }
  }
  const fmt = x => [...x.values()][0] + '（' + x.size + '/' + parts.length + ' 成员）';
  row(id, item, m.size ? fmt(m) : null, g.size ? fmt(g) : null, ok ? '通过' : '不通过');
  return ok;
}

/* ══════════ 以下 1)~4b) 全部需要 --master（微信母本工程）══════════
   缺母本时整段跳过（否则空母本会与资产逐条比对，把「没数据」误报成「不一致」）。
   ⚠ 段内缩进保持原样是刻意的：多处模板字符串对缩进敏感，整体重排会改变输出文本。 */
if (HAVE_MASTER) {

/* ========== 1) 令牌全量对账（T01/T02：逐令牌 × 浅/暗 × 双写序列） ========== */
function tokenMap(srcObj, file, fromMedia) {
  const map = new Map();
  const collect = rules => rules.forEach(r => {
    if (r.sel !== 'page' && r.sel !== 'body') return;
    r.decls.forEach((v, k) => {
      if (!k.startsWith('--')) return;
      if (!map.has(k)) map.set(k, []);
      const arr = map.get(k);
      if (arr[arr.length - 1] !== v) arr.push(v);   // 去相邻重复（解析保留序）
    });
  });
  if (fromMedia) srcObj[file].media.filter(m => /prefers-color-scheme:\s*dark/.test(m.cond)).forEach(m => collect(m.rules));
  else collect(rulesOf(srcObj, file));
  return map;
}
(function tokenCheck() {
  // T16 资产归纳层（--radius/--shadow/--ease/--dur/--page/--bp/--z 与 --brand-ink）不在母本令牌集内，
  // 由下方 T16 专项断言从母本内联值现查对账；这里跳过以免误报。
  const isDerivedKey = k => /^--(radius|shadow|ease|dur|page|bp|z|dock|topbar-h)/.test(k) || k.includes('--brand-ink');
  for (const mode of ['light', 'dark']) {
    const M = tokenMap(master, 'app', mode === 'dark'), G = tokenMap(rtgo, 'css', mode === 'dark');
    const names = new Set([...M.keys(), ...G.keys()].filter(k => !isDerivedKey(k)));
    let bad = 0;
    for (const n of names) {
      const mv = JSON.stringify((M.get(n) || []).map(norm)), gv = JSON.stringify((G.get(n) || []).map(norm));
      if (mv !== gv) { bad++; if (bad <= 8) row('T01/T02', mode + ' ' + n, (M.get(n) || []).join(' ‖ ') || '缺', (G.get(n) || []).join(' ‖ ') || '缺', '不通过'); }
    }
    row('T01/T02', mode + ' 模式令牌对账（' + names.size + ' 枚 × 双写序列）', 'app.wxss page{}（现查）', bad ? bad + ' 处不一致' : '全部一致', bad ? '不通过' : '通过');
    // T01-08 根底色
    const grab = (obj, file) => {
      const pool = mode === 'dark'
        ? obj[file].media.filter(m => /dark/.test(m.cond)).flatMap(m => m.rules)
        : rulesOf(obj, file);
      const hits = pool.filter(r => r.sel === 'page' || r.sel === 'body');
      const last = hits[hits.length - 1];
      return last ? (last.decls.get('background') || '') + ' / ' + (last.decls.get('color') || '') : null;
    };
    const mv = grab(master, 'app'), gv = grab(rtgo, 'css');
    row('T01-08', mode + ' 根底色 background/color', mv, gv, mv && gv && norm(mv) === norm(gv) ? '通过' : '不通过');
  }
})();

/* ========== 2) A 类逐件断言 ========== */
const A = [
  ['T03-02', '顶栏高 72', 'idx', '.ios-fixed-topbar', 'height'],
  ['T03-02', '顶栏底', 'idx', '.ios-fixed-topbar', 'background'],
  ['T03-02', '顶栏下边', 'idx', '.ios-fixed-topbar', 'border-bottom'],
  ['T03-02', '顶栏投影', 'idx', '.ios-fixed-topbar', 'box-shadow'],
  // T03-02b 半透明档：配色出处是旧代 .fixed-topbar（母本 index:376-395），
  // 故两侧选择器不同名——第 7 参数 rtgoSel 指资产变体档；occ=first 取基础档（不是半透明变体）。
  ['T03-02b', '半透明档底色', 'idx', '.fixed-topbar', 'background', 'first', '.ios-fixed-topbar.is-translucent'],
  ['T03-02b', '半透明档下边框', 'idx', '.fixed-topbar', 'border-bottom', 'first', '.ios-fixed-topbar.is-translucent'],
  ['T03-04', '返回钮圆', 'idx', '.back', 'border-radius'],
  // T03-05：母本已把返回钮字形换成 T18-01/T18-02 图形件（.glyph-back / .glyph-home），
  // 旧的字符字形 .back-glyph / .home-glyph 在母本中已不存在。
  // 2026-11-10 删除两条过期断言；图形件的尺寸/线宽由 T18-01 单独看守。
  ['T03-01', '标题字号', 'idx', '.title', 'font-size'],
  ['T03-01', '副标字号', 'idx', '.sub', 'font-size'],
  ['T04-01', '卡壳圆角', 'idx', '.panel,.route-card,.summary,.segment', 'border-radius'],
  ['T04-01', '卡壳投影', 'idx', '.panel,.route-card,.summary,.segment', 'box-shadow'],
  ['T04-01', 'panel 内距', 'idx', '.panel', 'padding'],
  ['T04-01', 'route-card 底距归零', 'idx', '.route-card', 'padding-bottom'],
  ['T04-02', '描边变体', 'idx', '.border-for-route', 'border'],
  ['T04-03', '卡外标题缩进', 'idx', '.page-h2', 'padding-left'],
  ['T04-05', '分隔线', 'idx', '.page-divider', 'border-top'],
  /* T04-06（屏体 padding）已从母本对账里撤下：v1.29 高度轴把底部预留从硬编码
     calc(50px+safe) 改成「--dock-h + --page-pad + 安全区」，这是「改归纳值 = 开例外」
     的有意偏离（件号表 T04-06 已记）。对账改由下方 T16-07a/b/c 看守（钉新口径，不钉母本旧值）。
     原 A 行保留在件号表历史里，不在此重复。 */
  ['T04-07', '空态', 'idx', '.empty', 'padding'],
  ['T04-08', '容器宽', 'idx', '.app', 'max-width', 'first'],
  ['T02-07', '继承字号双写(第2行)', 'idx', '.app', 'font-size', 'first'],
  ['T05-02', '输入框圆角', 'idx', '.input,.picker', 'border-radius'],
  ['T05-02', '输入框定高', 'idx', '.input,.picker', 'min-height'],
  ['T05-02', '输入框底', 'idx', '.input,.picker', 'background'],
  ['T05-03', 'JSON 域高', 'idx', '.json-input', 'height'],
  ['T05-06', '站点对高', 'idx', '.station-pair', 'height'],
  ['T05-06', '槽外圆角', 'idx', '.station-slot.is-origin', 'border-radius'],
  ['T05-06', '交换脸', 'idx', '.swap-face', 'width'],
  ['T05-06', '迷你交换钮', 'idx', '.station-pair.is-manual .swap-btn,.swap-btn.is-mini', 'height'],
  ['T05-07', '日期对标签', 'idx', '.dt-label', 'font-size'],
  ['T05-08', '搜索框高', 'sp', '.station-search-box', 'min-height'],
  ['T05-09', '时刻表钮', 'idx', '.schedule-query-btn', 'min-height'],
  ['T06-01', '主钮高', 'idx', '.actions .primary', 'min-height'],
  ['T06-01', '主钮底', 'idx', '.primary', 'background'],
  ['T06-01', '次钮底', 'idx', '.secondary', 'background'],
  ['T06-01', '次钮最小宽', 'idx', '.actions .secondary', 'min-width'],
  ['T06-03', '分享钮', 'idx', '.share-btn', 'min-height'],
  ['T06-03', '禁用降透', 'idx', '.share-btn[disabled]', 'opacity'],
  ['T06-04', '交换钮', 'idx', '.swap-btn', 'height'],
  ['T06-05', '选择钮', 'idx', '.station-select-btn', 'flex'],
  ['T06-06', '取消钮 Flyme 底', 'dtp', '.dtp-btn.is-cancel', 'background'],
  ['T06-06', '确定钮底', 'dtp', '.dtp-btn.is-confirm', 'background'],
  ['T06-07', 'snp 取消钮', 'snp', '.snp-btn', 'background'],
  ['T06-08', '完成钮', 'mp', '.nb-done', 'background'],
  ['T06-08', 'is-dim', 'mp', '.nb-done.is-dim', 'opacity'],
  ['T06-10', '预览钮', 'idx', '.route-actions .expand-btn', 'font-weight'],
  ['T07-01', '胶囊高', 'idx', '.chip', 'height', 'last'],
  ['T07-01', '胶囊行高(内容盒)', 'idx', '.chip', 'line-height', 'last'],
  ['T07-01', '胶囊底(基态)', 'idx', '.chip', 'background', 'first'],
  ['T07-01', 'active 底', 'idx', '.chip.active', 'background'],
  // 这 7 条显式带 'first' 是保留「基态值」语义：本组件后面还有按压组只声明 transition，
  // 新版 findDecl 已会跳过不声明目标属性的同名规则；这里带 first 是为了钉住基态，
  // 不随后面新增的状态规则漂（2026-11-10 匹配模型统一后，first/last 都不再会被按压组抢走）。
  ['T07-02', '线路胶囊高', 'sp', '.station-line-chip', 'height', 'first'],
  ['T07-02', '线路胶囊描边', 'sp', '.station-line-chip', 'border', 'first'],
  // 右侧展开钮（2026-11-09）：本行此前只被 T13-03 基态组按按压过渡顺带核过，
  // 34 圆 / 浅底 / 透明描边三个外观值没有看守 —— 改小一圈不会有人报。
  ['T07-02', '展开钮宽', 'sp', '.line-expand-btn', 'width', 'first'],
  ['T07-02', '展开钮高', 'sp', '.line-expand-btn', 'height', 'first'],
  ['T07-02', '展开钮正圆', 'sp', '.line-expand-btn', 'border-radius', 'first'],
  ['T07-02', '展开钮底', 'sp', '.line-expand-btn', 'background', 'first'],
  ['T07-02', '展开钮描边(占位)', 'sp', '.line-expand-btn', 'border', 'first'],
  ['T07-03', '线路色胶囊高', 'idx', '.line-pill', 'min-height', 'last'],
  ['T07-03', 'snp 内胶囊高(作用域件)', 'snp', '.line-pill', 'min-height', null, '.snp-panel .line-pill'],
  ['T07-04', '方案卡胶囊', 'idx', '.route-card .axis-route .mode-badge', 'min-height'],
  ['T07-05', 'seg 定高', 'idx', '.seg-type', 'height', 'last'],
  ['T07-07', '最近组合', 'idx', '.recent-combo', 'padding'],
  ['T07-08', '附近条底', 'sp', '.nearby-bar', 'background'],
  ['T07-08', '附近胶囊高', 'sp', '.nearby-chip', 'height'],
  ['T07-09', 'dtp 快捷胶囊', 'dtp', '.dtp-chip', 'height'],
  ['T07-10', '口名胶囊', 'snp', '.snp-chip', 'height'],
  ['T07-11', '第x徽标(圆)', 'idx', '.trip-badge.is-circle', 'background'],
  ['T07-12', '警示徽标底', 'idx', '.warning-badge', 'background'],
  ['T07-12', '警示徽标高', 'idx', '.route-badges .warning-badge', 'min-height'],
  ['T07-14', 'sd 导航钮', 'sd', '.sd-nav', 'background'],
  ['T08-01', '主轴列宽', 'idx', '.timeline-row', 'grid-template-columns'],
  ['T08-02', '节点尺寸', 'idx', '.node', 'width'],
  ['T08-02', '节点边框', 'idx', '.node', 'border'],
  ['T08-02', '换乘节点同心', 'idx', '.node-transfer', 'transform'],
  ['T08-02', '轨线宽', 'idx', '.rail-line', 'width'],
  ['T08-03', '时刻下移', 'idx', '.time', 'transform'],
  ['T08-03', '推算时刻下移', 'idx', '.time-est', 'transform'],
  ['T08-03', '站名字号', 'idx', '.station', 'font-size'],
  ['T08-05', '换乘框', 'idx', '.transfer-box', 'border-radius'],
  ['T08-05', '城际框', 'idx', '.transfer-box.intercity', 'margin-left'],
  ['T08-06', '站内换乘 75.5', 'idx', '.inner-transfer', 'margin-left'],
  ['T08-07', '途经行列宽', 'idx', '.leg-row', 'grid-template-columns'],
  ['T08-07', '途经环', 'idx', '.leg-dot', 'border'],
  ['T08-08', '轴时间高', 'idx', '.axis-time', 'height'],
  ['T08-08', '轴时刻色', 'idx', '.axis-clock', 'color'],
  ['T08-09', '预览节点网格', 'idx', '.preview-node', 'grid-template-columns'],
  ['T08-10', '出闸图标档', 'idx', '.route-card .axis-route .mode-gate', 'width'],
  ['T08-11', '总时长大字', 'idx', '.summary-time', 'font-size'],
  ['T08-11', '汇总行', 'idx', '.summary-line', 'font-size'],
  ['T08-12', 'tl 列宽', 'tl', '.tl-col', 'flex'],
  ['T08-12', 'tl 胶囊宽', 'tl', '.tl-capsule', 'width'],
  ['T08-12', 'tl 色条', 'tl', '.tl-link', 'width'],
  ['T08-12', 'tl 基准线', 'tl', '.tl-ref', 'opacity'],
  ['T09-01', '查询摘要列', 'tt', '.tt-query-summary', 'grid-template-columns'],
  ['T09-02', '表头投影', 'tt', '.tt-head-wrap', 'box-shadow'],
  ['T09-02', '表头高', 'tt', '.tt-head .tt-cell', 'min-height'],
  ['T09-03', '行网格', 'tt', '.tt-row', 'grid-template-columns'],
  ['T09-04', '车次字距', 'tt', '.tt-code', 'letter-spacing'],
  ['T09-04', '站名字', 'tt', '.tt-primary', 'font-size'],
  ['T09-05', '主行高', 'tt', '.tt-main', 'min-height'],
  ['T09-05', '展开行底', 'tt', '.tt-main.is-open', 'background'],
  ['T09-05', '展开行过渡(状态)', 'tt', '.tt-main', 'transition'],
  ['T09-06', 'chevron 闭', 'tt', '.tt-chevron', 'transform'],
  ['T09-06', 'chevron 开', 'tt', '.tt-chevron.open', 'transform'],
  ['T09-07', '详情面板', 'tt', '.tt-detail', 'border-left'],
  ['T09-07', '区间行底', 'tt', '.tt-station-row.in-range', 'background'],
  ['T10-01', 'sheet 高', 'sp', '.station-picker-panel', 'height'],
  ['T10-01', 'sheet 圆角', 'sp', '.station-picker-panel', 'border-radius'],
  ['T10-01', 'sheet 投影', 'sp', '.station-picker-panel', 'box-shadow'],
  ['T10-01', 'sheet 底', 'sp', '.station-picker-panel', 'background'],
  ['T10-02', 'dtp 面板底(卡)', 'dtp', '.dtp-panel', 'background'],
  ['T10-02', 'dtp 选中带', 'dtp', '.dtp-band', 'background'],
  ['T10-03', 'snp 宽', 'snp', '.snp-panel', 'width'],
  ['T10-03', 'snp 投影', 'snp', '.snp-panel', 'box-shadow'],
  ['T10-05', '关闭钮', 'sp', '.station-picker-close', 'width'],
  // T10-05：母本关闭叉已换成 .glyph-close（T18-02），旧的字符 × 规则 .station-picker-close-x
  // 在母本中已不存在；2026-11-10 删除该过期断言，图形件由 T18-02 看守。
  ['T11-01', '错误条', 'idx', '.error', 'background'],
  ['T11-02', '警示卡', 'idx', '.service-warning-card', 'background'],
  ['T11-02', '警示卡投影', 'idx', '.service-warning-card', 'box-shadow'],
  ['T11-02', 'late 态', 'idx', '.service-warning-card.status-late', 'background'],
  ['T11-02', 'ok 态', 'idx', '.service-warning-card.status-ok', 'background'],
  ['T11-03', '末班 late 色', 'idx', '.lasttime-time-warn.lasttime-status-late', 'color'],
  ['T11-04', '空态虚线框', 'er', '.ex-empty', 'border'],
  ['T12-01', 'chevron 基件', 'idx', '.action-glyph', 'width'],
  ['T12-01', '途经 chevron', 'idx', '.leg-toggle .action-glyph', 'transform'],
  ['T12-01', '预览 chevron', 'idx', '.expand-btn .action-glyph', 'transform'],
  ['T12-03', '详情导航 chevron', 'det', '.nav-chev', 'transform'],
  ['T12-05', '定位针盒', 'mp', '.nb-pin', 'height'],
  ['T12-06', '勾画布 3x', 'mp', '.check-glyph', 'width'],
  ['T12-06', '勾缩放', 'mp', '.check-glyph', 'transform'],
  ['T12-06', '勾槽', 'mp', '.nb-row-chk', 'width'],
  // T13 按压（C 类，数值同样刚性）
  ['T13-01', '.press 缩放', 'idx', '.press', 'transform'],
  ['T13-01', '.press 曲线', 'idx', '.press', 'transition'],
  ['T13-01', '.press 换底', 'idx', '.press', 'background'],
  ['T13-01', '.press-scale', 'idx', '.press-scale', 'transform'],
  ['T13-01', '.press-flat', 'idx', '.press-flat', 'background'],
  ['T13-05', '站名导航按压', 'det', '.station-nav-hover', 'opacity'],
  ['T13-05', '预览按压带', 'idx', '.route-actions .expand-hover', 'border-radius'],
  ['T13-07', 'dtp 禁用', 'dtp', '.dtp-cell.is-disabled .dtp-cell-inner', 'opacity'],
  ['T13-08', 'dtp 圆钮按压', 'dtp', '.dtp-press-round', 'transform'],
  ['T13-09', 'snp 按压', 'snp', '.snp-press', 'transform'],
];
let aFail = 0;
for (const [id, item, file, sel, prop, occ, rtgoSel] of A) if (!cmp(id, item, file, sel, prop, occ, rtgoSel)) aFail++;

/* ========== 2b) T03-02b 顶栏·半透明档（软件端；配色出处 = 旧代 .fixed-topbar） ==========
   T03-02 = 微信小程序方案（不透明底 + 强边框，苹果端渲染 bug 的补丁），默认档；
   T03-02b = 只换 background / border-bottom 两条，几何与投影继承。上面 A 表两条已跨选择器对账，
   这里补一条**防恒真**：两档必须真的不同，否则"写了变体但和默认一样"会静默通过。 */
(function translucentTopbarGuard() {
  const cfg = (sel) => ({
    bg: findDecl(rtgo, 'css', sel, 'background', 'first'),
    bd: findDecl(rtgo, 'css', sel, 'border-bottom', 'first'),
  });
  const def = cfg('.ios-fixed-topbar'), alt = cfg('.ios-fixed-topbar.is-translucent');
  const differ = def.bg && alt.bg && norm(resolveVars(def.bg)) !== norm(resolveVars(alt.bg));
  const differBd = def.bd && alt.bd && norm(resolveVars(def.bd)) !== norm(resolveVars(alt.bd));
  row('T03-02b', '两档底色/边框确实不同（防恒真）',
    '默认档 ≠ 半透明档', `${def.bg} ‖ ${alt.bg} · ${def.bd} ‖ ${alt.bd}`,
    differ && differBd ? '通过' : '不通过');
})();

/* ========== 2c) T03-02c 顶栏三子项布局（新增件，无母本出处） ==========
   母本顶栏只有「返回 + 标题组」两个子项，所以 `:last-child{flex:1 1 auto}` 是对的。
   宿主加第三个子项（右侧动作钮）时，动作钮会变成被拉伸的那个 —— 这是 2026-11-02
   外部测试报告里 P2 的成因。修法是新增 `.topbar-main` / `.topbar-actions` 两个显式类（只加不改）。
   这里**不钉 flex 的值**（那是复述实现常量），只钉那条会随书写顺序失效的不变量：
   两条规则的特异性与 `:last-child` 同为 (0,2,0)，靠书写顺序取胜，谁挪到前面谁失效。 */
(function topbarTripleGuard() {
  const src = stripComments(componentsText);
  const at = needle => src.indexOf(needle);
  const lastChild = at('.ios-fixed-topbar>view:last-child');
  const mainSel = at('.ios-fixed-topbar>.topbar-main{');
  const actSel = at('.ios-fixed-topbar>.topbar-actions{');
  const present = lastChild >= 0 && mainSel >= 0 && actSel >= 0;
  const ordered = present && mainSel > lastChild && actSel > lastChild;
  row('T03-02c', '.topbar-main / .topbar-actions 写在 :last-child 之后（同特异性靠顺序取胜）',
    '两者都靠后', present ? (ordered ? '都靠后' : `main@${mainSel} actions@${actSel} last-child@${lastChild}`) : '缺规则',
    present && ordered ? '通过' : '不通过',
    present && ordered ? '' : '挪到 :last-child 之前会被它压回去，动作钮又会被拉伸');
  // 第三子项是显式 API：gallery 得有样片，否则这条规则没人用（孤儿）
  const sampled = galleryText.includes('topbar-actions') && galleryText.includes('topbar-main');
  row('T03-02c', 'gallery 有三子项样片（规则有人用）', '有', sampled ? '有' : '缺', sampled ? '通过' : '不通过');
})();

cmpConvert('T15-03', '渐隐宽 rpx→px（375 设计宽）', 'idx', '.hscroll-fade', 'width', 'first', '26px');

/* ========== 3) C 类基态组（各组原样保留，不合并） ========== */
cmpGroup('T13-02', 'index 系基态组(19 成员，v1.6 +ig-entryline/ig-card-entry)', 'idx', '.route-card,.primary,.secondary,.swap-btn,.chip,.back,.share-btn,.station-select-btn,.api-preview,.schedule-query-btn,.lasttime-close,.station-pick,.picker,.recent-combo,.custom-stop-del,.station-swap,.station-manual-pick,.ig-entryline,.ig-card-entry');
cmpGroup('T13-03', 'tl 基态组', 'tl', '.back,.chip');
cmpGroup('T13-03', 'station-picker 基态组', 'sp', '.station-picker-close,.station-picker-map,.line-expand-btn,.station-line-chip,.nearby-bar,.nearby-chip,.nearby-act');
cmpGroup('T13-03', 'map 基态组(含bg/opacity)', 'mp', '.nb-sheet-close,.nb-act,.nb-gate-btn,.nb-row,.nb-done');
cmpGroup('T13-03', 'sd 基态组(含bg/opacity)', 'sd', '.sd-close,.sd-nav');
cmpGroup('T13-03', 'dtp 基态组', 'dtp', '.dtp-quick,.dtp-chip,.dtp-btn,.dtp-nav');
cmpGroup('T13-03', 'snp 基态组', 'snp', '.snp-chip,.snp-btn');

/* ========== 4) contains：媒体档 / 关键帧 / 机制（needle 先在母本核实） ========== */
cmpContains('T03-06', '窄屏顶栏覆盖', 'idx', '.ios-fixed-topbar .title{font-size:var(--fs-title-24)}');
cmpContains('T03-03', '旧代 fixed 顶栏（O-01 保留备用）', 'idx', '.fixed-topbar{');
cmpRemoved('T03-03', '旧代 sticky 顶栏（O-02 移除）', 'idx', '.sticky-topbar{');

/* ========== 4a-bis) T16 资产归纳层断言（v1.3 回流）：派生令牌值 ≡ 母本内联值（现查） ========== */
(function derivedTokens() {
  const tok = (name, mode) => {
    const pool = mode === 'dark'
      ? rtgo.css.media.filter(m => /dark/.test(m.cond)).flatMap(m => m.rules)
      : rtgo.css.rules;
    const hits = pool.filter(r => r.sel === 'body' && r.decls.has(name));
    return hits.length ? hits[hits.length - 1].decls.get(name) : null;
  };
  const masterRegexVal = (file, re, gi) => { const m = stripComments(masterText[file]).match(re); return m ? m[gi] : null; };
  const D = [
    ['--radius-pill', () => findDecl(master, 'idx', '.chip', 'border-radius', 'first')],
    ['--radius-card', () => findDecl(master, 'idx', '.panel,.route-card,.summary,.segment', 'border-radius', 'first')],
    ['--radius-box', () => findDecl(master, 'idx', '.transfer-box', 'border-radius', 'first')],
    ['--radius-ctrl', () => findDecl(master, 'idx', '.input,.picker', 'border-radius', 'first')],
    ['--radius-inner', () => findDecl(master, 'idx', '.error', 'border-radius', 'first')],
    ['--radius-chip', () => findDecl(master, 'idx', '.lasttime-close', 'border-radius', 'first')],
    ['--shadow-card', () => findDecl(master, 'idx', '.panel,.route-card,.summary,.segment', 'box-shadow', 'first')],
    ['--shadow-pop', () => findDecl(master, 'idx', '.back', 'box-shadow', 'last')],
    ['--shadow-topbar', () => findDecl(master, 'idx', '.ios-fixed-topbar', 'box-shadow', 'first')],
    ['--shadow-sheet', () => findDecl(master, 'sp', '.station-picker-panel', 'box-shadow', 'first')],
    ['--ease-press', () => masterRegexVal('idx', /transition:transform \.25s (cubic-bezier\(\.33,\.33,\.67,1\))/, 1)],
    ['--ease-sheet', () => masterRegexVal('sp', /animation:picker-panel-in 380ms (cubic-bezier\(0\.32,0\.72,0,1\))/, 1)],
    ['--dur-press', () => masterRegexVal('idx', /transition:transform (\.25s) cubic-bezier/, 1)],
    ['--dur-fade', () => masterRegexVal('idx', /animation:rail-fade-in (180ms) ease-out/, 1)],
    ['--dur-screen', () => masterRegexVal('idx', /animation:screen-in (220ms) ease-out backwards/, 1)],
    ['--dur-mask', () => masterRegexVal('sp', /animation:picker-mask-in (200ms) ease-out backwards/, 1)],
    ['--dur-sheet-in', () => masterRegexVal('sp', /animation:picker-panel-in (380ms) cubic-bezier/, 1)],
    ['--dur-sheet-out', () => masterRegexVal('sp', /animation:picker-panel-out (300ms) cubic-bezier/, 1)],
    ['--page-max', () => findDecl(master, 'idx', '.app', 'max-width', 'first')],
    ['--page-pad', () => masterRegexVal('idx', /padding:0 (14px) calc\(50px/, 1)],
    ['--z-node', () => findDecl(master, 'idx', '.node', 'z-index', 'first')],
    ['--z-overlay', () => findDecl(master, 'sp', '.line-grid-overlay', 'z-index', 'first')],
    ['--z-actionbar', () => findDecl(master, 'idx', '.saved-select-bar', 'z-index', 'first')],
    ['--z-fade', () => findDecl(master, 'idx', '.hscroll-fade', 'z-index', 'first')],
    ['--z-mask', () => findDecl(master, 'sp', '.station-picker-mask', 'z-index', 'first')],
    ['--z-topbar', () => findDecl(master, 'idx', '.ios-fixed-topbar', 'z-index', 'first')],
  ];
  for (const [name, get] of D) {
    const mv = get(), gv = tok(name, 'light');
    const ok = mv != null && gv != null && norm(mv) === norm(gv);
    row('T16', '派生令牌 ' + name + ' ≡ 母本内联值（现查）', mv, gv, ok ? '通过' : '不通过');
  }
  const bpOk = /@media\(max-width:430px\)/.test(stripComments(rtgoText).replace(/\s+/g, ''));
  row('T16-05b', '--bp-narrow 430（母本媒体档锚点）', '@media(max-width:430px)', bpOk ? '存在' : '缺失', bpOk ? '通过' : '不通过');
  // T16-25 --brand-ink 两档 ≡ --brand 同档现值（1:1 映射，零视觉变化）
  for (const mode of ['light', 'dark']) {
    const brandV = (tokenMap(rtgo, 'css', mode === 'dark').get('--brand') || []).slice(-1)[0];
    const ink = tok('--brand-ink', mode);
    row('T16-25', '--brand-ink ' + mode + ' 档 ≡ --brand 现值（1:1 映射）', brandV, ink, norm(brandV || '') === norm(ink || '') ? '通过' : '不通过');
  }
})();

/* ========== 4a-ter) T17 回收件断言（v1.4）：rtgo 值 ≡ 另一产品真值（现查于 另一产品 文件） ========== */
/* 另一产品同样是作者本地工程；缺 --host 时这 42 条无法成立，整组跳过而不是记 42 条「未做」。 */
if (HAVE_HOST) (function t17Audit() {
  const hostDecl = (file, sel, prop, occ) => {
    const nsel = norm(sel);
    const hits = host[file].rules.filter(r => norm(r.sel) === nsel && r.decls.has(prop));
    if (!hits.length) return null;
    const r = occ === 'first' ? hits[0] : hits[hits.length - 1];
    return r.decls.get(prop);
  };
  const rtgoDecl = (sel, prop, occ) => findDecl(rtgo, 'css', sel, prop, occ || 'last');
  const D = [
    // [id, rtgoSel, prop, spec, hostSel（改名件的 kit 原名；缺省=同 rtgoSel）]
    ['T17-01', '.stop-row', 'padding', null, null], ['T17-01', '.stop-dir', 'font-size', null, null],
    ['T17-01', '.stop-eta', 'font-size', null, null], ['T17-01', '.stop-eta.is-none', 'color', null, null],
    ['T17-02', '.bus-timeline .timeline-row', 'grid-template-columns', null, null],
    ['T17-02', '.bus-timeline .node', 'width', null, null],
    ['T17-02', '.bus-timeline .timeline-row.is-current', 'min-height', null, null],
    ['T17-02', '.bus-timeline .eta-bar', 'flex', null, null],
    ['T17-02', '.bus-timeline .eta-row + .timeline-row .rail-line', 'top', null, null],
    ['T17-03', '.tt-flat-row', 'grid-template-columns', null, '.tt-row'],
    ['T17-03', '.tt-flat-min', 'font-variant-numeric', null, '.tt-min'],
    ['T17-03', '.tt-flat-min.is-next', 'color', null, '.tt-min.is-next'],
    ['T17-04', '.sample-tip', 'padding', null, null], ['T17-04', '.sample-tip.is-stale', 'background', null, null],
    ['T17-05', '.notice-strip', 'border-radius', null, null], ['T17-05', '.notice-close', 'width', null, null],
    ['T17-06', '.skeleton.line', 'height', null, null], ['T17-06', '.skeleton-row', 'padding', null, null],
    ['T17-07', '.state-card', 'padding', null, null], ['T17-07', '.state-btn', 'min-height', null, null],
    ['T17-08', '.adv-toggle', 'min-height', null, null], ['T17-08', '.adv-count', 'height', null, null],
    ['T17-08', '.adv-toggle.open', 'background', null, null],
    ['T17-09', '.cat-chip', 'border-color', null, null], ['T17-09', '.cat-expand', 'flex', null, null],
    ['T17-09', '.cat-expand.open .cat-expand-arrow', 'transform', null, null],
    ['T17-10', '.sort-dir', 'width', null, null], ['T17-10', '.sort-dir.asc', '-webkit-mask-image', 'contains:M2 17H22L12 2Z', null],
    ['T17-11', '.find-icon', 'width', null, null],
    ['T17-12', '.tag', 'height', null, null], ['T17-12', '.tag', 'padding', null, null],
    ['T17-13', '.bnav .cell', 'min-height', null, null], ['T17-13', '.bn-ico', 'width', null, null],
    /* .bn-ico.home / .search 自 v1.35 起归 T18-20 三档同源口径，不在 T17-13 对旧母本 1.8 口径。 */
    ['T17-14', '.detail-top .cover-sm', 'width', null, '.detail-top .cover.sm'],
    ['T17-14', '.fact-plain .v', 'font-size', null, '.fact .v'],
    ['T17-15', '.toc-row', 'padding', null, null], ['T17-15', '.toc-row.current', 'background', null, null],
    ['T17-15', '.toc-vol', 'padding-left', null, null],
    ['T17-17', '.cover', 'aspect-ratio', null, null], ['T17-17', '.shelf-progress-bar', 'height', null, null],
  ];
  let fail = 0;
  for (const [id, sel, prop, spec, hostSel] of D) {
    const hv0 = hostDecl('kitui', hostSel || sel, prop) ?? hostDecl('kitapp', hostSel || sel, prop);
    const gv0 = rtgoDecl(sel, prop);
    /* 两侧同过 resolver：另一产品 令牌值已证与 rtgo 一致（Y-T1），var 引用解析后可比 */
    let h = hv0 == null ? null : resolveVars(hv0), gv = gv0 == null ? null : resolveVars(gv0);
    if (spec && spec.startsWith('contains:')) {
      const needle = spec.slice(9);
      h = hv0 && hv0.includes(needle) ? needle + '（含）' : null;
      gv = gv0 && gv0.includes(needle) ? needle + '（含）' : null;
    }
    const ok = h != null && gv != null && norm(h) === norm(gv);
    row(id, sel + '{' + prop + '}' + (spec ? '（' + spec.split(':')[0] + '）' : ''), h, gv, ok ? '通过' : (h == null ? '未做' : '不通过'));
    if (!ok) fail++;
  }
  // T10-03 修正断言：out 键含 margin 补偿表达式
  const outOk = stripComments(rtgoText).replace(/\s+/g, '').includes('calc(100%+16px+env(safe-area-inset-bottom))');
  row('T10-03', 'snp-panel-out 位移 ≡ margin-bottom 表达式（真 Bug 修正）', 'calc(100%+16px+safe)', outOk ? '已修正' : '未修', outOk ? '通过' : '不通过', '另一产品 ConfirmSheet 同款实证（app.css:444-448）');
})();

/* ========== 4a-quater) T19 票务指南弹层断言（v1.6，现查源=母本） ========== */
(function t19Audit() {
  const D = [
    ['T19-01', '壳形态自适应档', 'ig', '.ig-panel', 'max-height', null, '86vh'],
    ['T19-01', '壳底', 'ig', '.ig-panel', 'background', null, 'var(--sheet)'],
    ['T19-02', '头部标题', 'ig', '.ig-head-title', 'font-size', null, 'var(--fs-title-21)'],
    ['T19-02', '关闭钮', 'ig', '.ig-close', 'width', 'first', '42px'],   // 基态值（后面的按压组只带 transition，不参与取值）
    ['T19-03', '通栏滚动区（margin 补偿）', 'ig', '.ig-body', 'margin', null, '0 -14px'],
    ['T19-03', '通栏滚动区（padding 补位）', 'ig', '.ig-body', 'padding', null, '0 14px'],
    ['T19-04', '要点列表缩进', 'ig', '.ig-p2', 'padding', null, '7px 0 0 15px'],
    ['T19-06', '着色字', 'ig', '.hl-r', 'color', null, 'var(--danger)'],
    ['T19-07', '开关行底', 'ig', '.ig-switch-row', 'background', null, 'var(--fill)'],
    ['T19-10', '行式入口', 'idx', '.ig-entryline', 'padding', null, '12px 2px'],
    ['T10-06b', '.sd-body 通栏化（盲区补看守）', 'sd', '.sd-body', 'margin', null, '0 -14px'],
  ];
  for (const [id, item, file, sel, prop, occ, want] of D) {
    const mv = findDecl(master, file, sel, prop, occ || 'last');
    const gv = findDecl(rtgo, 'css', sel, prop, occ || 'last');
    const ok = mv != null && gv != null && norm(mv) === norm(gv) && norm(mv) === norm(want);
    row(id, sel + '{' + prop + '} ≡ ' + want, mv, gv, ok ? '通过' : '不通过');
  }
})();

/* ========== 4a-quater) T21 / T22（v1.14）==========
   母本实现用的是页面私有的 .saved-* / .confirm-* 名，资产侧已改名通用化（2026-11-07 定稿）。
   所以这里一律用 cmp 的第 4 参 rtgoSel 做「跨名对账」：值必须一致，名字可以不同。
   ⚠ 这几族是**静态层**（件已定稿、不会随产品口径改），所以写死断言并做反向注入。 */
(function t21t22() {
  const D = [
    // 对话框（母本 confirm-dialog.wxss）
    ['T21-02', '对话框正文·内距', 'conf', '.confirm-body', 'padding', null, '.snp-body'],
    ['T21-02', '对话框正文·字号', 'conf', '.confirm-body', 'font-size', null, '.snp-body'],
    ['T06-06b', '对钮·危险档底', 'conf', '.confirm-btn.primary.danger', 'background', null, '.dtp-btn.is-danger'],
    ['T06-06b', '对钮·危险档字色', 'conf', '.confirm-btn.primary.danger', 'color', null, '.dtp-btn.is-danger'],
    // 列表管理底栏（母本 index.wxss 的 .saved-* 块）
    ['T22-01', '底栏·宽度口径', 'idx', '.saved-select-bar', 'max-width', null, '.select-bar'],
    ['T22-01', '底栏·内距（含安全区）', 'idx', '.saved-select-bar', 'padding', null, '.select-bar'],
    ['T22-01', '底栏·层级', 'idx', '.saved-select-bar', 'z-index', null, '.select-bar'],
    ['T22-02', '底栏·全选触控高', 'idx', '.saved-select-all', 'min-height', null, '.select-all'],
    ['T22-02', '底栏·全选字色', 'idx', '.saved-select-all', 'color', null, '.select-all'],
    ['T22-02', '底栏·计数字号', 'idx', '.saved-select-count', 'font-size', null, '.select-count'],
    ['T22-02', '底栏·删除字色', 'idx', '.saved-select-del', 'color', null, '.select-del'],
    ['T22-02', '底栏·删除禁用', 'idx', '.saved-select-del.is-disabled', 'opacity', null, '.select-del.is-disabled'],
    ['T22-03', '卡级选中·描边色', 'idx', '.saved-card.is-selected', 'border-color', null, '.route-card.is-selected'],
    ['T22-03', '卡级选中·ring', 'idx', '.saved-card.is-selected', 'box-shadow', null, '.route-card.is-selected'],
    ['T22-04', '顶栏动作·触控高', 'idx', '.topbar-action', 'min-height', null, null],
    ['T22-04', '顶栏动作·字号', 'idx', '.topbar-action', 'font-size', null, null],
    ['T22-05', '选中模式页面让位', 'idx', '.screen-body.is-selecting', 'padding-bottom', null, null],
    // 变体（挂回原族）
    ['T06-01b', '主钮紧凑档·容器', 'idx', '.actions.is-compact', 'justify-content', null, null],
    ['T06-01b', '主钮紧凑档·宽度', 'idx', '.actions.is-compact .primary', 'width', null, null],
    ['T07-06b', '站名胶囊强调档·内距', 'idx', '.saved-stale', 'padding', null, '.station-chip.is-strong'],
    ['T07-06b', '站名胶囊强调档·字色', 'idx', '.saved-stale', 'color', null, '.station-chip.is-strong'],
    ['T07-12b', '警示徽标紧凑档·高', 'idx', '.saved-warning', 'min-height', null, '.warning-badge.is-compact'],
    ['T12-06b', '勾槽空环·环径', 'idx', '.saved-check::before', 'width', null, '.nb-row-chk.is-hollow::before'],
    ['T12-06b', '勾槽空环·环粗', 'idx', '.saved-check::before', 'border', null, '.nb-row-chk.is-hollow::before'],
    ['T17-05b', '公告条静默档·内距', 'idx', '.snapshot-note', 'padding', null, '.notice-strip.is-quiet'],
    ['T17-05b', '公告条静默档·底色', 'idx', '.snapshot-note', 'background', null, '.notice-strip.is-quiet'],
  ];
  D.forEach(([id, item, file, sel, prop, occ, rtgoSel]) => cmp(id, item, file, sel, prop, occ, rtgoSel || undefined));

  /* T21-01 组合件：壳/头/正文/钮四件必须同时出现在 T21 样片里（组合纪律的可执行形式） */
  const seg = (galleryText.match(/<section[^>]*id="g-t21"[\s\S]*?<\/section>/) || [''])[0];
  const need = ['snp-mask', 'snp-panel', 'snp-head', 'snp-title', 'snp-body', 'dtp-actions', 'dtp-btn'];
  const missing = need.filter(c => !seg.includes(c));
  row('T21-01', '组合件：样片同时含壳/头/正文/钮（' + need.length + ' 类）', '0', missing.length ? missing.join(',') : '0',
    seg && !missing.length ? '通过' : '不通过', 'T21 样片缺件或整段缺失');
})();

/* ========== 4b) U-5 哨兵（M0 定稿 2026-10-31）：母本漂移预警 ==========
   口径：stripComments 后统计。rpx 声明必须恰好是已知 2 处（同一规则在页面/组件两个镜像文件里）；
   hex 色声明数必须与基线一致 —— 多出的每一个都要人工审计后更新基线（资产同步对账）。 */
(function sentinels() {
  const sortKeys = o => Object.keys(o).sort().reduce((a, k) => (a[k] = o[k], a), {});
  const rpxWant = { idx: ['52rpx'], sp: ['52rpx'] };   // 同一 .hscroll-fade 规则的两个镜像（资产 width:26px 覆盖两处场景）
  const hexBase = {   // M0 定稿基线（2026-10-31，D-01 代删后现查）
    idx: 8, tl: 2, er: 1, exs: 2,
    sp: 3, dtp: 3, mp: 2, sd: 2, snp: 1,
  };
  // rpx
  const rpxGot = {};
  for (const f in F) {
    const hits = stripComments(masterText[f]).match(/\d+rpx/g) || [];
    if (hits.length) rpxGot[f] = hits;
  }
  const rpxNorm = JSON.stringify(sortKeys(rpxGot)), rpxW = JSON.stringify(sortKeys(rpxWant));
  row('U-5a', 'rpx 声明哨兵（剥注释；新增即需资产对账）', rpxW, rpxNorm, rpxNorm === rpxW ? '通过' : '不通过', '已知：.hscroll-fade 同规则在 idx/sp 两镜像，资产 width:26px');
  // hex
  const hexGot2 = {};
  for (const k in F) {
    if (k === 'app') continue;   // app.wxss 是令牌真源，hex 合法，不入哨兵
    const n = (stripComments(masterText[k]).match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
    if (n) hexGot2[k] = n;
  }
  const hNorm = JSON.stringify(sortKeys(hexGot2)), hW = JSON.stringify(sortKeys(hexBase));
  row('U-5b', '硬编码色哨兵（剥注释计数；漂移即人工审计）', hW, hNorm, hNorm === hW ? '通过' : '不通过', '基线 = M0 定稿日现查；例外口径见件号表 T15（#fff 白字、#6D6D72 占位、rgba 投影不在 hex 内）');
})();
/* ========== 4c-1h) T22-06 底栏栏内档 / T17-05c 公告条 T18 升级档 ========== */
(function paneActionBar() {
  const wide = rtgo.css.media.filter(m => /min-width:\s*790px/.test(m.cond)).flatMap(m => m.rules);
  const pickW = (sel, prop) => {
    const hit = wide.filter(r => norm(r.sel) === norm(sel) && r.decls.has(prop));
    return hit.length ? hit[hit.length - 1].decls.get(prop) : null;
  };
  const barPos = pickW('.pane .select-bar', 'position');
  const barMax = pickW('.pane .select-bar', 'max-width');
  const basePos = findDecl(rtgo, 'css', '.select-bar', 'position', 'last');
  row('T22-06', '底栏栏内档：790 档内 .pane .select-bar 改走 absolute 且不取 --page-max；基态 .select-bar 仍 fixed（只加不改）',
    '.pane .select-bar{position:absolute;max-width:none} · 基态 .select-bar:fixed',
    '.pane .select-bar:' + (barPos || '缺') + '/' + (barMax || '缺') + ' · 基态:' + basePos,
    barPos && norm(barPos) === 'absolute' && barMax && norm(barMax) === 'none' && basePos && norm(basePos) === 'fixed' ? '通过' : '不通过',
    '底栏基态抓视口，进栏不换档就会横跨两栏；宽度契约同坞 —— 栏内不再按 --page-max 居中');

  const panePad = findDecl(rtgo, 'css', '.pane-body.is-selecting', 'padding-bottom', 'last');
  const screenPad = findDecl(rtgo, 'css', '.screen-body.is-selecting', 'padding-bottom', 'last');
  row('T22-05b', '栏内让位：.pane-body.is-selecting 与 .screen-body.is-selecting 逐值同源',
    '.screen-body.is-selecting ≡ .pane-body.is-selecting（padding-bottom）',
    (screenPad || '缺') + ' / ' + (panePad || '缺'),
    screenPad && panePad && norm(screenPad) === norm(panePad) ? '通过' : '不通过',
    '双栏右栏的滚动体是 .pane-body；只写 screen 那档，选中后底栏会压住最后一行');

  // T22-07 坞前档：坞在位时动作条叠在坞之上（靠兄弟位判定，有坞才抬）
  const baseBar = findDecl(rtgo, 'css', '.select-bar', 'bottom', 'last');
  const dockBar = findDecl(rtgo, 'css', '.bnav ~ .select-bar', 'bottom', 'last');
  const dockBarPane = pickW('.pane .bnav ~ .select-bar', 'bottom');
  const liftOk = v => v && /--dock-h/.test(String(v)) && /safe-area-inset-bottom/.test(String(v));
  row('T22-07', '坞前档：.bnav ~ .select-bar 抬一份坞高（单栏 + 栏内两档都抬），基态 bottom 仍为 0',
    '.bnav ~ .select-bar{bottom:--dock-h + safe} · .pane .bnav ~ .select-bar 同值 · 基态 bottom:0',
    (dockBar || '缺') + ' / ' + (dockBarPane || '缺') + ' / 基态:' + baseBar,
    liftOk(dockBar) && liftOk(dockBarPane) && baseBar && norm(baseBar) === '0' ? '通过' : '不通过',
    '盖住坞等于把返回钮埋了；抬多高必须跟坞同源（--dock-h + 安全区），写死数字会在刘海机上露缝');

  // T22-05c 坞前让位：叠层之后内容还要再让一份坞高
  const dockPad = findDecl(rtgo, 'css', '.screen-body.is-selecting.is-docked', 'padding-bottom', 'last');
  row('T22-05c', '坞前让位：.is-selecting.is-docked 在 96 之上再加 --dock-h；未挂 is-docked 的页仍按 96',
    'calc(--dock-h + 96px + safe)',
    dockPad || '缺',
    dockPad && /--dock-h/.test(String(dockPad)) && /96px/.test(String(dockPad)) ? '通过' : '不通过',
    '底栏抬高后，最后一行的让位若不加坞高，看起来「已经留了」其实被压住');

  // T22-07a 坞前档去重：安全区已被坞吃下，动作条不再重复一份
  const dockBarPad = findDecl(rtgo, 'css', '.bnav ~ .select-bar', 'padding-bottom', 'last');
  const baseBarPad = findDecl(rtgo, 'css', '.select-bar', 'padding', 'last');
  row('T22-07a', '坞前档去重：.bnav ~ .select-bar 的 padding-bottom 回到 8px（安全区已由坞吃下），基态仍带 safe',
    '.bnav ~ .select-bar{padding-bottom:8px} · 基态 .select-bar 的 padding 含 safe',
    (dockBarPad || '缺') + ' · 基态:' + (baseBarPad || '缺'),
    dockBarPad && norm(dockBarPad) === '8px' && baseBarPad && /safe-area-inset-bottom/.test(String(baseBarPad)) ? '通过' : '不通过',
    '两处都带 safe 就是同一段留白算两遍：iPad 上报 20 时选栏高 76 而非 56，死带正好压在坞顶线上');

  // T04-14 外缘满宽：栏内坞/选栏/顶栏向屏幕外缘溢出，内侧不动
  const blLeft = pickW('.pane:first-child>.bnav.is-pane', 'left');
  const blPad = pickW('.pane:first-child>.bnav.is-pane', 'padding-left');
  const blRight = pickW('.pane.is-detail>.bnav.is-pane', 'right');
  const tbLeft = pickW('.pane:first-child>.ios-fixed-topbar', 'left');
  const tbPad = pickW('.pane:first-child>.ios-fixed-topbar', 'padding-left');
  const tbMax = pickW('.pane:first-child>.ios-fixed-topbar', 'max-width');
  row('T04-14', '外缘满宽：坞与顶栏向屏幕外缘溢一份 --page-pad 并内补（顶栏同时放开 max-width，内容列仍归位）',
    'bnav.is-pane left≡-page-pad + padding-left · 右栏 right 对称 · ios-fixed-topbar left + padding-left + max-width:none',
    (blLeft || '缺') + ' / ' + (blPad || '缺') + ' / ' + (blRight || '缺') + ' / 顶栏:' + (tbLeft || '缺') + '/' + (tbPad || '缺') + '/' + (tbMax || '缺'),
    blLeft && /--page-pad/.test(String(blLeft)) && blPad && /--page-pad/.test(String(blPad)) && blRight && /--page-pad/.test(String(blRight))
      && tbLeft && /--page-pad/.test(String(tbLeft)) && tbPad && /--page-pad/.test(String(tbPad)) && tbMax && norm(tbMax) === 'none' ? '通过' : '不通过',
    '.panes 自带 14 内距，坞/选栏/顶栏跟栏走就内缩 14，1px 边线在屏幕两侧各断一条；外溢而不同时内补，会把返回钮与标题槽一起挪走；顶栏不放开 max-width 则栏宽等于 780 时溢不出去');

  const flip = findDecl(rtgo, 'css', '.notice-strip.is-open .glyph-chevron-down', 'transform', 'last');
  const legacy = rtgoText.includes('.notice-chevron{') || rtgoText.includes('.notice-chevron::before');
  row('T17-05c', '公告条箭头走 T18-04 并随 .is-open 翻转 180°；旧 .notice-chevron 保留',
    '.notice-strip.is-open .glyph-chevron-down{transform:rotate(180deg)} · .notice-chevron 仍在',
    (flip || '缺') + ' · 旧件' + (legacy ? '在' : '丢了'),
    flip && /180deg/.test(String(flip)) && legacy ? '通过' : '不通过',
    '只加不改：旧 border 箭头不删，新页面接 T18-04 同一枚件翻转');
})();

cmpContains('T09-08', '表格通栏 430', 'tt', '.tt-table-block{margin-left:-14px;margin-right:-14px;border-left:0;border-right:0}');
cmpContains('T10-03', '母本回修（v1.4）：snp-panel-out 位移带 margin', 'snp', 'to{transform:translateY(calc(100% + 16px + env(safe-area-inset-bottom)))}');
cmpContains('T10-03', '母本回修（v1.4）：snp-panel-in 起点带 margin', 'snp', 'from{transform:translateY(calc(100% + 16px + env(safe-area-inset-bottom)))}');
cmpContains('T09-03', '超窄屏列宽 340', 'tt', '.tt-row{grid-template-columns:66px minmax(0,1fr) 18px minmax(0,1fr) 48px 22px}');
cmpContains('T14-01', '切屏动效（资产侧已令牌化）', 'idx', 'screen-in 220ms ease-out backwards', 'screen-in var(--dur-screen) ease-out backwards');
cmpContains('T14-01', '切屏位移', 'idx', 'translateY(12px)');
cmpContains('T14-02', '局部淡入（资产侧已令牌化）', 'idx', 'rail-fade-in 180ms ease-out', 'rail-fade-in var(--dur-fade) ease-out');
cmpContains('T14-03', '半屏曲线（母本锚点=组件活文件；资产侧已令牌化）', 'sp', 'cubic-bezier(0.32,0.72,0,1)', 'var(--ease-sheet)');
cmpContains('T14-03', '半屏起点 115%', 'idx', 'translateY(115%)');
cmpContains('T14-03', '半屏折返 -3px', 'idx', '62%{transform:translateY(-3px)');
cmpContains('T10-07', '常驻挂载冻结', 'sp', '.picker-hidden{display:none;animation:none}');
cmpContains('T13-04', '暗档占位色', 'idx', '#6D6D72');
cmpContains('T14-04', '骨架脉冲', 'sp', 'nearby-pulse 1.2s ease-in-out infinite');
cmpContains('T12-01', 'chevron .18s 过渡', 'idx', 'transition:transform .18s ease');
cmpContains('T08-03', '数字等宽', 'idx', 'font-variant-numeric:tabular-nums');

}  /* ══════════ 结束 HAVE_MASTER 段：以下 4c/4d/5 只读本仓库，人人可跑 ══════════ */

/* ========== 4c) M1 构建完整性：bundle 必须恰为 base+tokens+components 的拼合 ========== */
(function integrity() {
  const core = t => stripComments(t).replace(/[\r\n\t ]+/g, ' ').trim();
  const want = core(baseText) + ' ' + core(tokensText) + ' ' + core(componentsText);
  const got = core(rtgoText);
  const ok = got === want;
  row('M1-完整性', 'bundle ≡ base + tokens + components（构建产物不许手改）', 'rtgo-base.css + rtgo-tokens.css + rtgo-components.css', ok ? '逐字一致' : '不一致（bundle 被手改或源未重建）', ok ? '通过' : '不通过', 'node 构建脚本 重建');
})();

/* ========== 4c-0) 底座层：默认入口的浏览器默认纠正与顶栏默认口径 ==========
   只做静态在位检查：底座规则在 rtgo-base.css 且已进 bundle（M1 看守拼合顺序）。
   顶栏覆盖用双类选择器与 html body，不得并入组件层同名规则、不得往 body 塞 --*。 */
(function baseLayer() {
  const br = parseRules(baseText);
  const all = [...br.rules, ...br.media.flatMap(m => m.rules)];
  const rulesOfSel = sel => all.filter(r => norm(r.sel) === norm(sel));
  const valOf = (sel, prop) => {
    const hit = rulesOfSel(sel).filter(r => r.decls.has(prop));
    return hit.length ? hit[hit.length - 1].decls.get(prop) : null;
  };
  const has = (sel, prop, re) => { const v = valOf(sel, prop); return v != null && (!re || re.test(norm(v))); };
  const verdict = ok => ok ? '通过' : '不通过';

  /* #1 文档体 */
  const bodyFont = valOf('body', 'font-family');
  const docOk = ['html', 'body'].every(s => has(s, 'margin', /^0(px)?$/) && has(s, 'height', /^100%$/))
    && !!bodyFont && /-apple-system/.test(norm(bodyFont)) && /pingfangsc/.test(norm(bodyFont))
    && has('body', '-webkit-font-smoothing', /^antialiased$/);
  row('底座·#1', '文档体：html/body margin:0 + height:100%，body 字体栈与抗锯齿',
    'margin:0;height:100% · -apple-system / PingFang SC · antialiased',
    (valOf('body', 'margin') || '缺') + ' / ' + (bodyFont ? '字体栈在位' : '缺'), verdict(docOk));

  /* #2 表单控件（含 textarea） */
  const ctrlOk = ['input', 'textarea'].every(s =>
    has(s, 'border', /^0(px)?(none)?$/) && has(s, 'background', /^transparent$/)
    && has(s, 'outline', /^(none|0)$/) && has(s, 'padding', /^0(px)?$/)
    && has(s, 'font', /^inherit$/) && has(s, 'color', /^inherit$/)
    && has(s, 'appearance', /^none$/));
  row('底座·#2', '表单控件：input / textarea 边框、底色、内距归零，字体与文字色继承，去原生外观',
    'input,textarea{border:0;background:transparent;padding:0;font:inherit;color:inherit;appearance:none}',
    'input:' + (has('input', 'font', /^inherit$/) ? '在位' : '缺') + ' · textarea:' + (has('textarea', 'border', /^0(px)?(none)?$/) ? '在位' : '缺'),
    verdict(ctrlOk));

  /* #3 滚动容器（含 .pane-scroll） */
  const scrollSel = ['.screen-scroll', '.pane-scroll', '.station-picker-list'];
  const scrollOk = scrollSel.every(s => has(s, 'overflow-y', /^auto$/)
    && has(s, '-webkit-overflow-scrolling', /^touch$/) && has(s, 'overscroll-behavior', /^contain$/));
  row('底座·#3', '滚动容器：.screen-scroll / .pane-scroll / .station-picker-list 纵向可滚',
    'overflow-y:auto · -webkit-overflow-scrolling:touch · overscroll-behavior:contain',
    scrollSel.map(s => s + ':' + (has(s, 'overflow-y', /^auto$/) ? 'auto' : '缺')).join(' / '), verdict(scrollOk));

  /* #4 键盘焦点 */
  const fvOk = has(':focus-visible', 'outline', /^2pxsolidvar\(--brand\)$/)
    && has(':focus-visible', 'outline-offset', /^2px$/);
  row('底座·#4', '键盘焦点：:focus-visible 焦点环（--brand 2px + 2px 偏移）',
    'outline:2px solid var(--brand);outline-offset:2px', (valOf(':focus-visible', 'outline') || '缺'), verdict(fvOk));

  /* #7 占位文字 */
  const phOk = ['input::placeholder', 'textarea::placeholder'].every(s => has(s, 'color', /^var\(--text-3\)$/));
  row('底座·#7', '占位文字：input / textarea ::placeholder 取 --text-3',
    'color:var(--text-3)', phOk ? '在位' : '缺', verdict(phOk));

  /* #9 预览钮 flex 父级 + #13 应用根层叠边界 */
  const expOk = has('.expand-btn', 'display', /^flex$/) && has('.expand-btn', 'align-items', /^center$/)
    && has('.expand-btn', 'justify-content', /^center$/);
  const isoOk = has('.app', 'isolation', /^isolate$/);
  row('底座·#9/#13', '预览钮 flex 父级（.expand-btn）与应用根层叠隔离（.app isolation:isolate）',
    '.expand-btn{display:flex;align-items:center;justify-content:center} · .app{isolation:isolate}',
    '.expand-btn:' + (expOk ? '在位' : '缺') + ' · .app:' + (valOf('.app', 'isolation') || '缺'), verdict(expOk && isoOk));

  /* color-scheme（含 :has 兜底） */
  const csOk = has(':root', 'color-scheme', /^lightdark$/)
    && has('html.theme-dark', 'color-scheme', /^dark$/) && has('body.theme-dark', 'color-scheme', /^dark$/)
    && has('html.theme-light', 'color-scheme', /^light$/) && has('body.theme-light', 'color-scheme', /^light$/)
    && has('html:has(body.theme-dark)', 'color-scheme', /^dark$/)
    && has('html:has(body.theme-light)', 'color-scheme', /^light$/);
  row('底座·color-scheme', 'color-scheme：跟随系统 + 主题类覆盖 + 仅 body 挂类时的 :has 根兜底',
    ':root light dark · html/body.theme-* · html:has(body.theme-dark/light)',
    ':has:' + (has('html:has(body.theme-dark)', 'color-scheme', /^dark$/) ? '在位' : '缺'), verdict(csOk));

  /* prefers-reduced-motion */
  const rmMedia = br.media.find(m => /prefers-reduced-motion:\s*reduce/i.test(m.cond));
  const rmRules = rmMedia ? rmMedia.rules : [];
  const rmOk = ['*', '*::before', '*::after'].every(s => {
    const r = rmRules.find(x => norm(x.sel) === norm(s));
    return r && /^0s!important$/.test(norm(r.decls.get('animation-duration') || ''))
      && /^0s!important$/.test(norm(r.decls.get('transition-duration') || ''));
  });
  row('底座·reduced-motion', '减弱动态效果：prefers-reduced-motion:reduce 下动画与过渡时长归零',
    '@media (prefers-reduced-motion: reduce){*… animation-duration/transition-duration:0s !important}',
    rmOk ? '在位' : '缺', verdict(rmOk));

  /* 顶栏默认：双类选择器覆盖，且不污染组件层静态读数 */
  const TB = '.ios-fixed-topbar.ios-fixed-topbar';
  const calc62 = /^calc\(62px\+env\(safe-area-inset-top\)\)$/;
  const tbOk = has(TB, 'height', calc62) && has(TB, 'min-height', calc62)
    && has(TB, 'padding-top', /^env\(safe-area-inset-top\)$/);
  const origTopH = findDecl(rtgo, 'css', '.ios-fixed-topbar', 'height', 'last');
  row('底座·顶栏默认', '顶栏默认口径：双类选择器覆盖为安全区 + 62 内容高居中，组件层 .ios-fixed-topbar 原值不被并入',
    'height/min-height:calc(62px + env(safe-area-inset-top)) · padding-top:env(safe-area-inset-top) · 组件原值 72px',
    '底座:' + (valOf(TB, 'height') || '缺') + ' · 组件原值:' + (origTopH || '缺'),
    verdict(tbOk && norm(origTopH || '') === '72px'));

  /* 顶栏令牌覆盖 + 恰为 body 的规则不声明 --* */
  const tokenOverride = valOf('html body', '--topbar-h');
  const bodyVarDecls = all.filter(r => norm(r.sel) === 'body')
    .flatMap(r => [...r.decls.keys()].filter(k => k.startsWith('--')));
  const tokOk = !!tokenOverride && calc62.test(norm(tokenOverride)) && bodyVarDecls.length === 0;
  row('底座·顶栏令牌', '--topbar-h 由 html body 覆盖为 62+安全区；底座里恰为 body 的规则不声明任何 --*',
    'html body{--topbar-h:calc(62px + env(safe-area-inset-top))} · body 规则 --* 数 = 0',
    '覆盖值:' + (tokenOverride || '缺') + ' · body 规则 --* 数:' + bodyVarDecls.length,
    verdict(tokOk));
})();

/* ========== 4c-1d) T16-06 --z-dock：坞层级（自建件，无母本内联值可对） ========== */
(function dockZLayer() {
  // 坞的层级是资产自己在 .bnav 上的裸值 20 归纳来的，母本没有对应物，
  // 所以不走 T16 的「派生令牌 ≡ 母本」循环，改查两件事：声明是 20、且 .bnav 真的引用了它。
  const dockZ = rtgoTokenMap.get('--z-dock');
  const bnavZ = findDecl(rtgo, 'css', '.bnav', 'z-index', 'last');
  const ok = dockZ != null && norm(dockZ) === '20'
    && bnavZ != null && /var\(--z-dock\)/.test(String(bnavZ));
  row('T16-06', '--z-dock 声明为 20 且被 .bnav 引用（自建件，无母本可对）',
    '--z-dock:20 · .bnav{z-index:var(--z-dock)}',
    '--z-dock:' + (dockZ == null ? '缺失' : dockZ) + ' · .bnav{' + (bnavZ == null ? '缺失' : bnavZ) + '}',
    ok ? '通过' : '不通过', '令牌被改名或 .bnav 改回裸值 → 红');
})();

/* ========== 4c-1) T16-05c 大屏阈值：媒体查询字面量 ≡ --page-max；.app/.screen-body 必须 border-box ========== */
(function wideThreshold() {
  // 媒体查询不吃 var()，阈值只能写字面量；这里把「媒体查询里的 790」与「--two-col-min」绑死，
  // 改 --two-col-min 忘了同步媒体查询 → 红。min-width 专项匹配，不误抓 430/340 两个 max-width 档。
  // ⚠ 780 那一档不在这里：它管的是弹层这类视口级表面，与 --page-max 绑死，由 T10-08a 看守。
  const pmRaw = rtgoTokenMap.get('--page-max');
  const pmN = pmRaw ? (String(pmRaw).match(/(\d+)/) || [])[1] : null;
  const allMq = [...stripComments(rtgoText).replace(/\s+/g, '').matchAll(/@media\(min-width:(\d+)px\)/g)].map(m => m[1]);
  const tcRaw = rtgoTokenMap.get('--two-col-min');
  const tcN = tcRaw ? (String(tcRaw).match(/(\d+)/) || [])[1] : null;
  // 双栏档门：媒体查询字面量 ≡ --two-col-min，且 --two-col-min 自己 ≡ 358 + 14 + 390 + 28
  // （390 = 双栏右栏最小宽，约一台手机；右栏上限仍是 --page-max 780）
  const calcN = String(358 + 14 + 390 + 28);
  const mqOk = tcN != null && allMq.includes(tcN) && tcN === calcN;
  row('T16-05c', '双栏档门 @media(min-width:Npx) ≡ --two-col-min ≡ 358+14+390+28（三处绑死；390=右栏最小宽）',
    '--two-col-min=' + (tcRaw || '缺') + ' / 媒体档 ' + calcN + 'px',
    '--two-col-min=' + (tcN || '缺') + ' / 实测媒体档 ' + (allMq.join('/') || '缺'),
    mqOk ? '通过' : '不通过', '改 --two-col-min、右栏最小宽或媒体档任一，三处必须同步');

  // 780 已含左右各 14 的前提是 border-box；改成 content-box 会让「顶满发生在 780」整个失效。
  const appBox = findDecl(rtgo, 'css', '.app', 'box-sizing', 'last');
  const sbBox = findDecl(rtgo, 'css', '.screen-body', 'box-sizing', 'last');
  row('T04-08b', '.app 必须 border-box（780 已含内距的前提）', 'border-box', appBox, appBox && norm(appBox) === 'border-box' ? '通过' : '不通过');
  row('T04-06b', '.screen-body 必须 border-box（780 已含内距的前提）', 'border-box', sbBox, sbBox && norm(sbBox) === 'border-box' ? '通过' : '不通过');
})();

/* ========== 4c-1b) T16-07 高度轴预设落地：顶/底间隔统一 --page-pad，坞高吃 --dock-h ========== */
(function heightPreset() {
  const bodyPad = findDecl(rtgo, 'css', '.screen-body', 'padding', 'last');
  const pb = norm(bodyPad || '');
  const okDock = pb.includes('var(--dock-h)') && pb.includes('var(--page-pad)')
    && pb.includes('safe-area-inset-bottom') && !/\b50px\b/.test(pb);
  row('T16-07a', '.screen-body 底 = --dock-h + --page-pad + 安全区（不再硬编码 50px）',
    'calc(var(--dock-h) + var(--page-pad) + max(env(safe-area-inset-bottom),…))', bodyPad,
    okDock ? '通过' : '不通过');

  const topPad = findDecl(rtgo, 'css', '.screen-body.has-topbar', 'padding-top', 'last');
  const tp = norm(topPad || '');
  const okTop = tp.includes('var(--topbar-h)') && tp.includes('var(--page-pad)');
  row('T16-07b', '.screen-body.has-topbar 顶 = --topbar-h + --page-pad（顶栏下缘到首块 14）',
    'calc(var(--topbar-h) + var(--page-pad))', topPad, okTop ? '通过' : '不通过');

  const barePad = findDecl(rtgo, 'css', '.screen-body.is-dockless', 'padding-bottom', 'last');
  const bp = norm(barePad || '');
  const okBare = bp.includes('var(--page-pad)') && !bp.includes('var(--dock-h)');
  row('T16-07c', '.screen-body.is-dockless 底 = 安全区 + --page-pad（无坞不外扩坞高）',
    'calc(var(--page-pad) + max(env(safe-area-inset-bottom),…))', barePad, okBare ? '通过' : '不通过');
})();

/* ========== 4c-1c) T04-10 双栏四件：.pane-body ≡ .screen-body（逐值同源）+ 形状在 790 档 ========== */
(function paneTray() {
  const props = ['padding', 'max-width', 'box-sizing', 'margin'];
  const diffs = [];
  props.forEach(p => {
    const s = findDecl(rtgo, 'css', '.screen-body', p, 'last');
    const k = findDecl(rtgo, 'css', '.pane-body', p, 'last');
    if (s == null || k == null || norm(s) !== norm(k)) diffs.push(p + ': ' + s + ' / ' + k);
  });
  // 两个修饰类也要在栏内成立（双栏里「有顶栏的栏」与「无坞的栏」都是真实形态）
  [['.has-topbar', 'padding-top'], ['.is-dockless', 'padding-bottom']].forEach(([mod, prop]) => {
    const s = findDecl(rtgo, 'css', '.screen-body' + mod, prop, 'last');
    const k = findDecl(rtgo, 'css', '.pane-body' + mod, prop, 'last');
    if (s == null || k == null || norm(s) !== norm(k)) diffs.push('pane-body' + mod + '.' + prop + ': ' + s + ' / ' + k);
  });
  row('T04-10a', '.pane-body 与 .screen-body 逐值同源（基态 4 项 + .has-topbar / .is-dockless 两个修饰类）',
    '6 项全同', diffs.length ? diffs.join(' ; ') : '6 项全同', diffs.length ? '不通过' : '通过',
    '改一侧忘了改另一侧 → 红（坞/顶栏预留口径必须两套骨架一致）');

  // 形状必须写进 790 档：宽屏才分栏，窄屏 .pane 退化成普通块，不半套 flex。
  const wide = rtgo.css.media.filter(m => /min-width:\s*790px/.test(m.cond)).flatMap(m => m.rules);
  const pick = (sel, prop) => {
    const hit = wide.filter(r => norm(r.sel) === norm(sel) && r.decls.has(prop));
    return hit.length ? hit[hit.length - 1].decls.get(prop) : null;
  };
  const rowDisp = pick('.panes', 'display'), rowGap = pick('.panes', 'gap');
  const rowPad = pick('.panes', 'padding'), rowBox = pick('.panes', 'box-sizing');
  const paneDisp = pick('.pane', 'display'), panePos = pick('.pane', 'position');
  const scrollOk = pick('.pane-scroll', 'overflow-y') != null || pick('.pane-scroll', 'height') != null;
  const inWide = rowDisp && rowGap && paneDisp && panePos && scrollOk;
  row('T04-10b', '分栏形状全在 @media(min-width:790px) 内（行 + 栏 + 滚动件同一档），行自带左右 --page-pad',
    '.panes{display:flex;gap:--page-pad;padding:0 --page-pad} · .pane{display:flex;position:relative} · .pane-scroll 在内',
    '.panes{' + rowDisp + ';gap:' + rowGap + ';padding:' + rowPad + '} · .pane{' + paneDisp + ';' + panePos + '}',
    inWide && /var\(--page-pad\)/.test(String(rowPad)) ? '通过' : '不通过',
    '门在 790：低于它整行不生效、两栏竖叠成单栏；档内 790–1180 右栏随余量收窄到 390–780');

  // 定位通道：栏内必须容器内定位，不能是 fixed（一屏并排两栏时 fixed 会互相盖住）。
  const notFixed = panePos && norm(panePos) !== 'fixed';
  const screenPos = findDecl(rtgo, 'css', '.screen', 'position', 'last');
  row('T04-10c', '栏内定位用 relative（非 fixed）+ .screen 仍为 fixed（单栏不受影响）',
    '.pane:relative / .screen:fixed', '.pane:' + panePos + ' / .screen:' + screenPos,
    notFixed && screenPos && norm(screenPos) === 'fixed' ? '通过' : '不通过');

  // 宽度契约必须落在资产本体上：宿主只挂类就该分栏，靠 inline style 撑是样片替资产干活。
  const paneFlex = pick('.pane', 'flex'), paneMinW = pick('.pane', 'min-width');
  const mainFlex = pick('.pane.is-detail', 'flex'), mainMaxW = pick('.pane.is-detail', 'max-width');
  const flexOk = paneFlex && /1\s+1\s+auto/.test(String(paneFlex))
    && paneMinW && /358px/.test(String(paneMinW))
    && mainFlex && /0\s+0\s+var\(--page-max\)/.test(String(mainFlex))
    && mainMaxW && /100%\s*-\s*358px/.test(String(mainMaxW)) && /var\(--page-pad\)/.test(String(mainMaxW));
  row('T04-10d', '宽度契约写进资产：.pane 自带 flex 基值 + 栈根栏最小宽 358；栈顶 .pane.is-detail 以 --page-max 为上限并由 calc 兜底（窄双栏收窄到 390）',
    '.pane{flex:1 1 auto;min-width:358px} · .pane.is-detail{flex:0 0 var(--page-max);max-width:calc(100% - 358px - var(--page-pad))}',
    '.pane{flex:' + paneFlex + ';min-width:' + paneMinW + '} · .pane.is-detail{flex:' + mainFlex + ';max-width:' + mainMaxW + '}',
    flexOk ? '通过' : '不通过',
    '契约只写在注释里时，宿主拿到资产仍要自己写 inline 才分得开栏 —— 视觉对、可复用性不对');

  // 栏内顶栏必须跟栏定位：基态顶栏 fixed 抓视口，放进 .pane 后不跟栏就会横跨右栏。
  const ptPos = pick('.pane>.ios-fixed-topbar', 'position');
  const ptBase = findDecl(rtgo, 'css', '.ios-fixed-topbar', 'position', 'last');
  row('T04-10e', '栏内顶栏跟栏定位：790 档内 .pane>.ios-fixed-topbar 走 absolute（基态 .ios-fixed-topbar 仍 fixed，只加不改）',
    '.pane>.ios-fixed-topbar{position:absolute;top:0;left:0;right:0;margin:0 auto} · 基态 .ios-fixed-topbar:fixed',
    '.pane>.ios-fixed-topbar:' + ptPos + ' · 基态:' + ptBase,
    ptPos && norm(ptPos) === 'absolute' && ptBase && norm(ptBase) === 'fixed' ? '通过' : '不通过',
    '栏里有顶栏（坞上有 tab）时，顶栏漏写跟栏定位就会 fixed 盖住另一栏；基态 fixed 保留，只门 790 档');
})();

/* ========== 4c-1d) T04-11 坞·栏内档 + 动作组合 ========== */
(function dockFamily() {
  const wide = rtgo.css.media.filter(m => /min-width:\s*790px/.test(m.cond)).flatMap(m => m.rules);
  const pickW = (sel, prop) => {
    const hit = wide.filter(r => norm(r.sel) === norm(sel) && r.decls.has(prop));
    return hit.length ? hit[hit.length - 1].decls.get(prop) : null;
  };
  // 栏内档必须写在 790 档里（absolute 依赖同档 .pane 的 relative），且不是 fixed
  const panePos = pickW('.bnav.is-pane', 'position');
  const basePos = findDecl(rtgo, 'css', '.bnav', 'position', 'last');
  row('T04-11a', '栏内坞写在大屏档内且改走 absolute；基态 .bnav 仍 fixed（只加不改）',
    '.bnav.is-pane:absolute（790 档） / .bnav:fixed（基态）',
    '.bnav.is-pane:' + (panePos || '缺') + ' / .bnav:' + basePos,
    panePos && norm(panePos) === 'absolute' && basePos && norm(basePos) === 'fixed' ? '通过' : '不通过',
    'absolute 依赖同档 .pane{position:relative}，两件必须同一媒体档');

  // 动作组合几何：钮 42（用既有 .icon-btn，不另造按钮外观）/ 坞 56（上下各 7 由居中算出）/
  // 间距 8 / 两端贴边 --page-pad
  const btnW = findDecl(rtgo, 'css', '.icon-btn', 'width', 'last');
  const btnBorder = findDecl(rtgo, 'css', '.icon-btn', 'border', 'last');
  const dockMin = findDecl(rtgo, 'css', '.bnav', 'min-height', 'last');
  const actsGap = findDecl(rtgo, 'css', '.bnav .bn-acts', 'gap', 'last');
  const actsPad = findDecl(rtgo, 'css', '.bnav .bn-acts', 'padding-right', 'last');
  const leadMl = findDecl(rtgo, 'css', '.bnav.has-acts > .icon-btn:first-child', 'margin-left', 'last');
  const centered = findDecl(rtgo, 'css', '.bnav.has-acts', 'align-items', 'last');
  const num = s => { const m = String(s || '').match(/(\d+)/); return m ? +m[1] : null; };
  const noOwnBtn = !findDecl(rtgo, 'css', '.bnav .bn-act', 'height', 'last');   // 不再自造按钮外观
  const okGeom = num(btnW) === 42 && btnBorder && num(dockMin) === 56 && num(actsGap) === 8
    && norm(actsPad) === 'var(--page-pad)' && norm(leadMl) === 'var(--page-pad)'
    && centered && norm(centered) === 'center' && noOwnBtn;
  row('T04-11b', '动作组合：复用 .icon-btn（42 描边圆钮）+ 坞 56 + 间距 8 + 两端贴边 --page-pad，不自造按钮外观',
    '42 / 56 / 8 / --page-pad ×2 / center / 无 .bn-act',
    num(btnW) + ' / ' + num(dockMin) + ' / ' + num(actsGap) + ' / ' + actsPad + ' / ' + leadMl + ' / ' + centered + (noOwnBtn ? '' : ' / 仍有 .bn-act'),
    okGeom ? '通过' : '不通过', '7 不写死：坞高或钮径一改，居中会自动跟着走');
})();

/* ========== 4c-1e) T04-12 标题接力：恒高占位 + 只改透明度 ========== */
(function handoff() {
  const slotOp = findDecl(rtgo, 'css', '.bnav .t-slot', 'opacity', 'last');
  const onOp = findDecl(rtgo, 'css', '.bnav .t-slot.on', 'opacity', 'last');
  const tr = findDecl(rtgo, 'css', '.bnav .t-slot', 'transition', 'last');
  const noLayout = findDecl(rtgo, 'css', '.bnav .t-slot', 'display', 'last');
  const okToggle = norm(slotOp) === '0' && norm(onOp) === '1'
    && tr && norm(tr).includes('opacity') && norm(tr).includes('var(--dur-fade)')
    && !norm(tr).includes('180ms');   // 时长只认令牌，不写字面量
  row('T04-12a', '接管只改透明度：基态 0 / .on 为 1，过渡走 --dur-fade（180ms 令牌）',
    'opacity 0 → 1 · transition:opacity var(--dur-fade)',
    slotOp + ' → ' + onOp + ' · ' + tr,
    okToggle ? '通过' : '不通过',
    '槽体必须 display:flex 常驻（' + (noLayout || '缺') + '）——用 none 会让坞高跳');

  // 恒高：两行（27×1.12 + 5 + 12×1.35）必须 ≤ 坞内容盒 56，且 nowrap 防两行撑高
  const tFS = findDecl(rtgo, 'css', '.bnav .t-slot .t', 'font-size', 'last');
  const tLH = findDecl(rtgo, 'css', '.bnav .t-slot .t', 'line-height', 'last');
  const sFS = findDecl(rtgo, 'css', '.bnav .t-slot .s', 'font-size', 'last');
  const sLH = findDecl(rtgo, 'css', '.bnav .t-slot .s', 'line-height', 'last');
  const sMT = findDecl(rtgo, 'css', '.bnav .t-slot .s', 'margin-top', 'last');
  const wrap = findDecl(rtgo, 'css', '.bnav .t-slot .t', 'white-space', 'last');
  const num = (s) => { const m = String(s || '').match(/([\d.]+)/); return m ? parseFloat(m[1]) : NaN; };
  const fsT = num(tFS), lhT = num(tLH), fsS = num(sFS), lhS = num(sLH), mt = num(sMT);
  const h = fsT * lhT + mt + fsS * lhS;
  const boxH = num(findDecl(rtgo, 'css', '.bnav', 'min-height', 'last'));
  const okH = isFinite(h) && h <= boxH && norm(wrap) === 'nowrap';
  row('T04-12b', '恒高：坞内两行总高 ≤ 坞内容盒，标题 nowrap 防两行撑高（坞高恒 57）',
    '≤ ' + boxH + 'px 且 nowrap', Math.round(h * 100) / 100 + 'px / 盒 ' + boxH + ' / ' + wrap,
    okH ? '通过' : '不通过', '27×1.12 + ' + mt + ' + 12×1.35 = ' + Math.round(h * 100) / 100);

  // 档位同源：内容区与坞内都走 27（接管 = 同一块标题换容器，字号不跳）
  const headFS = num(findDecl(rtgo, 'css', '.head .t', 'font-size', 'last'));
  const headTok = String(findDecl(rtgo, 'css', '.head .t', 'font-size', 'last') || '').includes('--fs-hero-27');
  const slotTok = String(tFS || '').includes('--fs-hero-27');
  row('T04-12c', '档位同源：内容区 .head 与坞内 .t-slot 都走 27 档（接管时字号不跳）',
    '--fs-hero-27 / --fs-hero-27', (headTok ? '27' : headFS) + ' / ' + (slotTok ? '27' : fsT),
    headTok && slotTok ? '通过' : '不通过',
    '21 档归双栏左栏的列表标题，不用于详情主标');
})();

/* ========== 4c-1f) T04-13 栏内当前项：行式 ≡ T17-15 三件套 / 卡式 ≡ T22-03 描边签名 ========== */
(function paneCurrent() {
  // 行式：整行 brand-tint + brand-ink 字 + 700（T17-15 当前项三件套）
  const rowBg = findDecl(rtgo, 'css', '.set-row.is-current', 'background', 'last');
  const rowCol = findDecl(rtgo, 'css', '.set-row.is-current', 'color', 'last');
  const titleCol = findDecl(rtgo, 'css', '.set-row.is-current .set-title', 'color', 'last');
  const titleFw = findDecl(rtgo, 'css', '.set-row.is-current .set-title', 'font-weight', 'last');
  const tocBg = findDecl(rtgo, 'css', '.toc-row.current', 'background', 'last');
  const tocCol = findDecl(rtgo, 'css', '.toc-row.current .toc-name', 'color', 'last');
  const tocFw = findDecl(rtgo, 'css', '.toc-row.current .toc-name', 'font-weight', 'last');
  const okRow = rowBg && tocBg && rowCol && tocCol && titleCol && titleFw && tocFw
    && norm(rowBg) === norm(tocBg) && norm(rowCol) === norm(tocCol)
    && norm(titleCol) === norm(tocCol) && norm(titleFw) === norm(tocFw);
  row('T04-13a', '当前项·行式 ≡ T17-15 当前项三件套：整行 --brand-tint + --brand-ink 字 + 700（不造左边条/勾）',
    '--brand-tint / --brand-ink / 700',
    (rowBg || '缺') + ' / ' + (rowCol || '缺') + ' / ' + (titleFw || '缺'),
    okRow ? '通过' : '不通过',
    '.set-title 显式覆盖继承色；未选时无类、不铺底');

  // 卡式：品牌描边 + 1px ring + shadow-card，卡底保持 --card（不铺整卡 tint）
  const bg = findDecl(rtgo, 'css', '.route-card.is-current', 'background', 'last');
  const border = findDecl(rtgo, 'css', '.route-card.is-current', 'border-color', 'last');
  const shadow = findDecl(rtgo, 'css', '.route-card.is-current', 'box-shadow', 'last');
  const selBorder = findDecl(rtgo, 'css', '.route-card.is-selected', 'border-color', 'last');
  const selShadow = findDecl(rtgo, 'css', '.route-card.is-selected', 'box-shadow', 'last');
  const okCard = bg && border && shadow && selBorder && selShadow
    && norm(bg) === 'var(--card)'
    && norm(border) === norm(selBorder) && norm(shadow) === norm(selShadow);
  row('T04-13b', '当前项·卡式 ≡ T22-03 描边签名（brand 描边 + 1px ring + --shadow-card），卡底回 --card 不铺 tint',
    '--brand / 0 0 0 1px --brand + --shadow-card',
    (border || '缺') + ' / ' + (shadow || '缺'),
    okCard ? '通过' : '不通过',
    '卡内线路胶囊与标签怕抢色，所以卡式只描边不染色');

  // 样片覆盖：两种形态都在 gallery 出现，且当前项类名只挂一处
  const galOk = /class="[^"]*\bis-current\b[^"]*"/.test(galleryText)
    && galleryText.includes('route-card is-current')
    && galleryText.includes('set-row is-current');
  row('T04-13c', 'gallery 样片同时覆盖卡式（.route-card.is-current）与行式（.set-row.is-current）',
    '卡式 + 行式各至少一个样片', galOk ? '两式在位' : '缺样片',
    galOk ? '通过' : '不通过',
    '样片是状态口径的活文档，缺一式就漏讲');

  // 无前缀 .is-current 不得铺底 —— T17-02 时间轴选中行也挂 is-current（照抄母本），
  // 无前缀规则会匹配整条轴行
  const bareBg = findDecl(rtgo, 'css', '.is-current', 'background', 'last');
  const axisBg = findDecl(rtgo, 'css', '.bus-timeline .timeline-row.is-current', 'background', 'last');
  row('T04-13d', '当前项·行式限定 .set-row.is-current：无前缀 .is-current 不铺底，T17-02 轴行无背景',
    '无 .is-current 背景 / 轴行无背景', (bareBg || '无') + ' / ' + (axisBg || '无'),
    (!bareBg && !axisBg) ? '通过' : '不通过',
    'T17-02 选中行底色由贴轴详情卡单独承担');
})();

/* ========== 4c-1h) v1.40 箭头 T18 升级档（设计语言领先于母本，只加不改） ========== */
(function arrowT18Upgrade() {
  // .expand-btn：T18-04 基态朝下、.open 只翻图形件；旧 .action-glyph 仍原样保留
  const eTr = findDecl(rtgo, 'css', '.expand-btn .glyph-chevron-down', 'transition', 'last');
  const eOpen = findDecl(rtgo, 'css', '.expand-btn .glyph-chevron-down.open', 'transform', 'last');
  const eOld = findDecl(rtgo, 'css', '.expand-btn .action-glyph', 'transform', 'last');
  const okE = eTr && norm(eTr).includes('transform') && norm(eTr).includes('var(--dur-fade)')
    && norm(eOpen) === 'rotate(180deg)' && eOld && norm(eOld).includes('rotate(135deg)');
  row('T12-01b', '展开钮 T18 升级档：.expand-btn .glyph-chevron-down 走 --dur-fade，.open 仅 rotate(180deg)；旧 .action-glyph 保留',
    'rotate(180deg) · var(--dur-fade)；旧档不动',
    (eOpen || '缺') + ' · ' + (eTr || '缺'),
    okE ? '通过' : '不通过',
    '设计语言领先于母本：新样板用新档，旧宿主继续走旧档');

  // .tt-main：行尾 T18-04，开合态由 .tt-main.is-open 驱动（元素色 text-3 → brand）；旧 .tt-chevron 原样保留
  const tTr = findDecl(rtgo, 'css', '.tt-main .glyph-chevron-down', 'transition', 'last');
  const tCol = findDecl(rtgo, 'css', '.tt-main .glyph-chevron-down', 'color', 'last');
  const tOpen = findDecl(rtgo, 'css', '.tt-main.is-open .glyph-chevron-down', 'transform', 'last');
  const tOpenCol = findDecl(rtgo, 'css', '.tt-main.is-open .glyph-chevron-down', 'color', 'last');
  const tOldW = findDecl(rtgo, 'css', '.tt-chevron', 'width', 'last');
  const okT = tTr && norm(tTr).includes('transform') && norm(tTr).includes('color')
    && norm(tCol) === 'var(--text-3)' && norm(tOpen) === 'rotate(180deg)'
    && norm(tOpenCol) === 'var(--brand)' && norm(tOldW) === '9px';
  row('T09-06b', '时刻表行尾 T18 升级档：.tt-main .glyph-chevron-down 走 --dur-fade，.is-open 时仅图形件 rotate(180deg) 且转 --brand；旧 .tt-chevron 保留',
    'rotate(180deg) · --text-3 → --brand；旧档 9px 不动',
    (tCol || '缺') + ' → ' + (tOpenCol || '缺') + ' / ' + (tOpen || '缺'),
    okT ? '通过' : '不通过',
    '新页面/新样板使用 T18-04；母本未迁不影响设计语言先行');

  const gUp = /class="[^"]*expand-btn[^"]*"[\s\S]{0,300}glyph-chevron-down/.test(galleryText)
    && /class="[^"]*tt-main[^"]*"[\s\S]{0,900}glyph-chevron-down/.test(galleryText);
  row('T12-01c', 'gallery 样片同时演示 .expand-btn 与 .tt-main 的 T18 升级档',
    '两处样片在位', gUp ? '在位' : '缺样片', gUp ? '通过' : '不通过',
    '升级档必须活体可点，不能只写在注释里');
})();

/* ========== 4c-1g) T10-08 / T10-09 弹层·大屏落点（v1.30 · 780 档） ==========
   弹层是 position:fixed，落点在视口上，只能按视口宽分档；findDecl 只读顶层规则
   （见本文件 127 行 rulesOf），所以这一组全部自己从媒体块里取，照 T04-10b 的写法。
   守的是协议与家族覆盖：宽度引哪枚令牌、圆角投影是否换向、基态是否原样、样片舞台有没有降级；
   投影浓度、留边 24 的疏密这类观感值不写断言。 */
(function sheetLanding() {
  const wide780 = rtgo.css.media.filter(m => /min-width:\s*780px/.test(m.cond)).flatMap(m => m.rules);
  const pick = (sel, prop) => {
    const hit = wide780.filter(r => norm(r.sel) === norm(sel) && r.decls.has(prop));
    return hit.length ? hit[hit.length - 1].decls.get(prop) : null;
  };
  const isVar = (v, name) => String(v || '').includes('var(' + name + ')');

  // ① 档门：780 这个字面量必须与 --page-max 恒等。媒体查询吃不到 var()，
  //    改 --page-max 忘了同步这里 → 红（双栏那条只钉 790，管不到这一档）。
  const pmN = (String(rtgoTokenMap.get('--page-max') || '').match(/(\d+)/) || [])[1];
  const mqN = rtgo.css.media.map(m => (m.cond.match(/min-width:\s*(\d+)px/) || [])[1]).filter(Boolean);
  row('T10-08a', '弹层落点档门 @media(min-width:Npx) 的字面量 ≡ --page-max（780 与内容区上限恒等，不是独立常量）',
    '--page-max=' + (pmN || '缺') + 'px / 媒体档 = 同值',
    '--page-max=' + (pmN || '缺') + 'px / 实测媒体档 ' + (mqN.join('/') || '缺'),
    pmN != null && mqN.includes(pmN) ? '通过' : '不通过',
    '内容区不设档（宽度由 .app 上限表达）；780 只作为视口级表面（弹层）的媒体档成立');

  // ② 内容型五族：逐族三件套（宽跟内容列 + 四角 + 投影换向下）
  const contentSels = ['.sheet-panel', '.station-picker-panel', '.nb-sheet-panel', '.sd-panel', '.ig-panel'];
  const contentBad = contentSels.filter(s =>
    !isVar(pick(s, 'max-width'), '--page-max')
    || !isVar(pick(s, 'border-radius'), '--radius-card')
    || !isVar(pick(s, 'box-shadow'), '--shadow-menu'));
  row('T10-08b', '内容型五族逐族：max-width 吃 --page-max + 四角 --radius-card + 投影换 --shadow-menu（向下）',
    contentSels.join(' / ') + ' 各 3 条',
    contentBad.length ? '缺 ' + contentBad.join(',') : '五族齐',
    contentBad.length ? '不通过' : '通过',
    '漏一族就是那一族的半屏在大屏上仍贴着屏幕边、仍向上投影');

  // ③ 遮罩七选择器：居中 + 左右留边 24（24 是自建取值，造件规则 §8 登记）
  const maskSels = ['.sheet-mask', '.station-picker-mask', '.dtp-mask', '.nb-sheet-mask', '.sd-mask', '.ig-mask', '.snp-mask'];
  const maskBad = maskSels.filter(s =>
    norm(pick(s, 'align-items') || '') !== 'center'
    || norm(pick(s, 'justify-content') || '') !== 'center'
    || norm(pick(s, 'padding') || '') !== norm('0 24px'));
  row('T10-08c', '遮罩七选择器（含壳别名）：align/justify 居中 + 左右留边 24',
    maskSels.join(' / ') + ' 各 3 条',
    maskBad.length ? '缺 ' + maskBad.join(',') : '七个齐',
    maskBad.length ? '不通过' : '通过',
    '留边写在遮罩上：面板用 max-width 顶到内容列时，24 由这里吃掉，不靠面板自己收');

  // ④ 表单型两枚：宽封到 --dialog-max，不跟内容列
  const formSels = ['.dtp-panel', '.snp-panel'];
  const formBad = formSels.filter(s => !isVar(pick(s, 'max-width'), '--dialog-max'));
  row('T10-09a', '表单型（日期选择器 / 悬浮对话框）宽封到 --dialog-max，不跟内容列 780',
    formSels.join(' / ') + ' max-width:var(--dialog-max)',
    formBad.length ? '缺 ' + formBad.join(',') : '两枚齐',
    formBad.length ? '不通过' : '通过',
    '日期选择器的 7 列是 repeat(7,1fr)：只封 780 时每列 107，仍然失效');

  // ⑤ 表单型附带：对话框与安全区脱钩（margin-bottom:0）、日期选择器仍要换角换投影
  const snpMb = pick('.snp-panel', 'margin-bottom');
  const dtpOk = isVar(pick('.dtp-panel', 'border-radius'), '--radius-card')
    && isVar(pick('.dtp-panel', 'box-shadow'), '--shadow-menu')
    && norm(pick('.dtp-panel', 'max-height') || '') === '100%';
  row('T10-09b', '表单型附带：snp 贴底边距归零（margin-bottom:0）+ dtp 四角/向下投影/max-height 兜底',
    '0 / --radius-card / --shadow-menu / 100%',
    (snpMb == null ? '缺' : snpMb) + ' / ' + (dtpOk ? '三件齐' : '缺'),
    norm(snpMb || '') === '0' && dtpOk ? '通过' : '不通过',
    'snp 的 margin-bottom 与 snp-panel-in/out 的位移表达式是一对，只在档内归零，关键帧不动');

  // ⑥ 基态未动：三条（现网宿主依赖基态，只加不改）
  const baseH = findDecl(rtgo, 'css', '.sheet-panel', 'height', 'last');
  const baseW = findDecl(rtgo, 'css', '.snp-panel', 'width', 'last');
  const baseDtpMax = findDecl(rtgo, 'css', '.dtp-panel', 'max-width', 'last');
  row('T10-09c', '基态未动：.sheet-panel 仍 height:78vh、.snp-panel 仍 calc(100% - 32px)、.dtp-panel 顶层无 max-width',
    '78vh / calc(100% - 32px) / 缺',
    (baseH || '缺') + ' / ' + (baseW || '缺') + ' / ' + (baseDtpMax == null ? '缺' : baseDtpMax),
    norm(baseH || '') === '78vh' && norm(baseW || '') === 'calc(100%-32px)' && baseDtpMax == null ? '通过' : '不通过',
    '改动写进媒体块之外就是动了手机档 —— 现网宿主（百合会 uni 版）会跟着变');

  // ⑦ 六条口径：档内不写 height / width / z-index，指南不给 max-height，不新增状态类
  const noHeight = !pick('.sheet-panel', 'height') && !pick('.dtp-panel', 'height') && !pick('.snp-panel', 'height');
  const noWidth = !pick('.snp-panel', 'width');
  const noZ = !maskSels.concat(contentSels, formSels).some(s => pick(s, 'z-index') != null);
  const igNoMaxH = !pick('.ig-panel', 'max-height');
  const stateSel = wide780.filter(r => /\.is-[a-z-]/.test(r.sel));
  const bad7 = [noHeight ? '' : 'height', noWidth ? '' : '.snp-panel width', noZ ? '' : 'z-index',
    igNoMaxH ? '' : '.ig-panel max-height', stateSel.length ? stateSel.map(r => r.sel).join(',') : ''].filter(Boolean);
  row('T10-09d', '六条口径：档内不写 height / .snp-panel 不写 width / 不碰 z-index / 指南不给 max-height / 无新状态类',
    '全部成立', bad7.length ? '越界 ' + bad7.join(' / ') : '全部成立',
    bad7.length ? '不通过' : '通过',
    'ig-panel 的 86vh 是自有上限档，写成 100% 会把它抬到满高；状态类由宿主负责，资产不加');

  // ⑧ 令牌 T16-08 在位：声明为 358，且被两个表单型面板引用（改值 360 → 红）
  const dlgTok = rtgoTokenMap.get('--dialog-max');
  const dlgRef = formSels.filter(s => isVar(pick(s, 'max-width'), '--dialog-max'));
  row('T16-08', '--dialog-max 声明为 358px 且被 .dtp-panel / .snp-panel 的媒体块引用',
    '358px / 2 处引用',
    (dlgTok || '缺') + ' / ' + dlgRef.length + ' 处引用',
    norm(dlgTok || '') === '358px' && dlgRef.length === 2 ? '通过' : '不通过',
    '这枚值是从手机档 calc(100% - 32px) 在 390 视口下的实测宽归纳的，不是设计稿给的');

  // ⑨ 降级块与媒体块是一对镜像：档内出现的每个族，gallery 的手机档舞台都要压回基态
  const canon = { 'station-picker-mask': 'sheet-mask', 'station-picker-panel': 'sheet-panel' };
  const fam = new Set();
  wide780.forEach(r => (r.sel.match(/\.([a-zA-Z_][\w-]*)/g) || []).forEach(c => {
    const n = c.slice(1);
    fam.add(canon[n] || n);
  }));
  const noDegrade = [...fam].filter(c => !new RegExp('\\.demo-viewport \\.' + c + '(?=[,{ ])').test(galleryText));
  row('T10-08/09', 'gallery 手机档舞台的降级块覆盖媒体块里的每个族（加一族忘一处 → 样片静默走样）',
    fam.size + ' 族 × 各有降级',
    noDegrade.length ? '缺 ' + noDegrade.join(',') : fam.size + ' 族齐',
    noDegrade.length ? '不通过' : '通过',
    '样片舞台模拟手机档：窗宽 ≥780 时资产的大屏档会整页点火，必须逐族压回基态');
})();

/* ========== 4d-1) 片段层：真源在位 / 镜像块同源 / 复制钮 / 无 style / 类已定义 ========== */
(function fragmentLayer() {
  const FRAG_IDS = ['screen', 'topbar', 'card', 'field', 'actions', 'chips', 'sheet', 'settings-row', 'menu', 'progress-ring'];
  const FRAG_DIR = path.join(HERE, '..', 'fragments');
  const MANUAL = path.join(HERE, '..', 'docs', '组件手册.md');
  const manualText = fs.existsSync(MANUAL) ? fs.readFileSync(MANUAL, 'utf8') : '';
  const nl = s => s.replace(/\r\n/g, '\n');
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const srcs = {};
  const missingFiles = [];
  FRAG_IDS.forEach(id => {
    const f = path.join(FRAG_DIR, id + '.html');
    if (!fs.existsSync(f)) { missingFiles.push(id); srcs[id] = ''; return; }
    srcs[id] = nl(fs.readFileSync(f, 'utf8')).trim();
  });
  const markerOf = (txt, id) => {
    const re = new RegExp('<!-- FRAG:' + id + ':start -->([\\s\\S]*?)<!-- FRAG:' + id + ':end -->');
    const m = txt.match(re);
    return m ? m[1] : null;
  };

  /* 片段·在位：10 片源 + gallery 的 template / pre 预览与手册 details 代码块逐字等于真源 */
  const notInPlace = [];
  FRAG_IDS.forEach(id => {
    if (!srcs[id]) { notInPlace.push(id + '(缺真源)'); return; }
    const gb = markerOf(galleryText, id), mb = markerOf(manualText, id);
    if (!gb) { notInPlace.push(id + '(gallery 无标记)'); return; }
    if (!mb) { notInPlace.push(id + '(手册无标记)'); return; }
    const t = gb.match(new RegExp('<template data-frag="' + id + '">([\\s\\S]*?)</template>'));
    const p = gb.match(new RegExp('<pre class="g-frag-src" data-frag-src="' + id + '">([\\s\\S]*?)</pre>'));
    const d = mb.match(/<pre><code class="language-html">([\s\S]*?)<\/code><\/pre>/);
    if (!t || nl(t[1]).trim() !== srcs[id]) notInPlace.push(id + '(gallery template)');
    if (!p || nl(unesc(p[1])).trim() !== srcs[id]) notInPlace.push(id + '(gallery 预览)');
    if (!d || nl(unesc(d[1])).trim() !== srcs[id]) notInPlace.push(id + '(手册代码)');
  });
  const inPlaceOk = missingFiles.length === 0 && notInPlace.length === 0;
  row('片段·在位', '10 个片段真源文件存在，且 gallery / 组件手册镜像块逐字等于真源',
    '10 片真源 · gallery 10 块 · 手册 10 块',
    inPlaceOk ? '全部在位' : notInPlace.join(', '), inPlaceOk ? '通过' : '不通过',
    '真源：fragments/*.html；改真源后运行 node check/fragments.js 重新注入');

  /* 片段·复制钮：gallery 每片一块 .g-copy-btn[data-copy-frag]，id 与 10 片一一对应 */
  const copyIds = [...galleryText.matchAll(/class="g-copy-btn"[^>]*data-copy-frag="([^"]+)"/g)].map(m => m[1]);
  const copyMissing = FRAG_IDS.filter(id => {
    const gb = markerOf(galleryText, id) || '';
    return !new RegExp('<button class="g-copy-btn" type="button" data-copy-frag="' + id + '">').test(gb);
  });
  const copyOk = copyMissing.length === 0 && copyIds.length === FRAG_IDS.length && new Set(copyIds).size === FRAG_IDS.length
    && copyIds.every(id => FRAG_IDS.includes(id));
  row('片段·复制钮', 'gallery 10 个片段块各有「复制 HTML」按钮且 data-copy-frag 与片段 id 一一对应',
    '10 个（每片 1 个）',
    copyOk ? '10 个齐全' : ('缺:' + copyMissing.join(',') + ' 实际:' + copyIds.length),
    copyOk ? '通过' : '不通过');

  /* 片段·无style：只允许 --p 自定义属性注入 */
  const badStyle = [];
  FRAG_IDS.forEach(id => {
    for (const m of srcs[id].matchAll(/\sstyle=(["'])([\s\S]*?)\1/g)) {
      if (!/^\s*--p\s*:/.test(m[2])) badStyle.push(id + ' → ' + m[2]);
    }
  });
  row('片段·无style', '片段不写 style 属性（仅允许 --p 自定义属性注入）', '0 处越界',
    badStyle.length ? badStyle.join('；') : '0', badStyle.length ? '不通过' : '通过');

  /* 片段·类已定义：片段里 class 均在资产层有定义（只认 bundle，不借 gallery 内联样式） */
  const assetDefined = new Set();
  rtgo.css.rules.concat(rtgo.css.media.flatMap(m => m.rules)).forEach(r =>
    (r.sel.match(/\.([a-zA-Z_][\w-]*)/g) || []).forEach(c => assetDefined.add(c.slice(1))));
  const badCls = [];
  FRAG_IDS.forEach(id => {
    const cls = new Set();
    for (const m of srcs[id].matchAll(/(?:^|\s)class="([^"]+)"/g)) m[1].split(/\s+/).forEach(c => c && cls.add(c));
    const miss = [...cls].filter(c => !assetDefined.has(c)).sort();
    if (miss.length) badCls.push(id + ':' + miss.join(','));
  });
  row('片段·类已定义', '片段使用的 class 全部在资产层有定义（不造新资产类）', '0 个未定义',
    badCls.length ? badCls.join('；') : '0', badCls.length ? '不通过' : '通过');
})();

/* ========== 4d-2) 行为运行时：API / 零依赖 / 令牌计时 / 属性与接线 ========== */
(function runtimeLayer() {
  const RTGO = path.join(HERE, '..', 'rtgo.js');
  const SHOW = path.join(HERE, '..', 'showcase');
  const rtText = fs.existsSync(RTGO) ? fs.readFileSync(RTGO, 'utf8') : '';
  const idxText = fs.existsSync(path.join(SHOW, 'index.html')) ? fs.readFileSync(path.join(SHOW, 'index.html'), 'utf8') : '';
  const appText = fs.existsSync(path.join(SHOW, 'app.js')) ? fs.readFileSync(path.join(SHOW, 'app.js'), 'utf8') : '';

  const apiSpec = {
    press: ['bind', 'refresh'],
    sheet: ['init', 'open', 'close', 'closeAllNow', 'isOpen', 'sync'],
    menu: ['init', 'open', 'close', 'closeNow', 'anchor'],
    relay: ['init', 'bind'],
    scrollMemory: ['init', 'save', 'restore', 'setKey'],
    dtp: ['toHalfWidth', 'sanitizeInput', 'parseDate', 'parseTime', 'calendar', 'shiftYm',
      'buildWheel', 'wheels', 'dateValue', 'timeValue', 'applyDraft', 'bodyHTML', 'alignWheels', 'wireWheels'],
    toast: ['init', 'show', 'hide']
  };
  const sandbox = { document: {} };
  sandbox.window = sandbox;
  let RTGo = null;
  try {
    require('vm').runInNewContext(rtText, sandbox, { timeout: 1000 });
    RTGo = sandbox.RTGo;
  } catch (e) {
    RTGo = null;
  }
  const apiMissing = [];
  if (!RTGo) apiMissing.push('RTGo 未挂载');
  else {
    Object.keys(apiSpec).forEach(k => {
      if (!RTGo[k]) { apiMissing.push(k); return; }
      apiSpec[k].forEach(m => { if (typeof RTGo[k][m] !== 'function') apiMissing.push(k + '.' + m); });
    });
    if (typeof RTGo.readTokenMs !== 'function') apiMissing.push('readTokenMs');
  }
  row('运行时·API', '七个模块 + readTokenMs 挂在 window.RTGo，方法齐全',
    'press/sheet/menu/relay/scrollMemory/dtp/toast + readTokenMs',
    apiMissing.length ? apiMissing.join(', ') : '齐全',
    !rtText || apiMissing.length ? '不通过' : '通过', '真源：rtgo.js');

  const depHit = rtText.match(/\b(?:import\b|require\s*\(|fetch\s*\(|XMLHttpRequest|React|Vue|jQuery|Svelte|Angular|Alpine)\b/i);
  row('运行时·零依赖', 'rtgo.js 不依赖模块系统、网络请求或框架',
    '0 处命中',
    !rtText ? '缺 rtgo.js' : (depHit ? depHit[0] : '0'),
    !rtText || depHit ? '不通过' : '通过');

  const sheetTok = /readTokenMs\(\s*['"]--dur-sheet-out['"]/.test(rtText);
  const menuTok = /readTokenMs\(\s*['"]--dur-menu-out['"]/.test(rtText);
  const hardTimer = /,\s*(?:300|200)\s*\)\s*;/.test(rtText);
  row('运行时·令牌计时', '弹层 / 菜单退场时长读令牌，setTimeout 不写死 300 / 200',
    '--dur-sheet-out · --dur-menu-out · 0 写死',
    (sheetTok ? 'sheet✓' : 'sheet✗') + ' / ' + (menuTok ? 'menu✓' : 'menu✗') + ' / ' + (hardTimer ? '有写死' : '0 写死'),
    !rtText || !sheetTok || !menuTok || hardTimer ? '不通过' : '通过',
    '令牌缺失时由 readTokenMs 的 fallback 兜底');

  const oldAttrList = ['data-sheet-mask', 'data-sheet-close', 'data-menu-anchor'];
  const appOldAttr = oldAttrList.filter(a => appText.includes(a));
  const rtLegacyMissing = oldAttrList.filter(a => !rtText.includes(a));
  const newAttrOk = /data-rtgo-sheet="/.test(appText) && /data-rtgo-sheet-close="/.test(appText) && /data-rtgo-menu="/.test(appText);
  const openAttrOk = rtText.includes('data-rtgo-sheet-open');
  const attrOk = newAttrOk && openAttrOk && appOldAttr.length === 0 && rtLegacyMissing.length === 0;
  row('运行时·属性名', '新属性在样板间齐全、app.js 无旧属性；运行时兼容旧属性并支持 data-rtgo-sheet-open',
    '新: data-rtgo-sheet / -close / menu / sheet-open · 旧兼容: 3 项',
    '新=' + (newAttrOk ? '齐' : '缺') + ' ' + (openAttrOk ? '+open' : '-open') +
    ' 旧出现在app=' + (appOldAttr.length ? appOldAttr.join(',') : '0') +
    ' 旧兼容=' + (rtLegacyMissing.length ? '缺:' + rtLegacyMissing.join(',') : '3项'),
    attrOk ? '通过' : '不通过');

  const oldFns = ['wirePress', 'syncSheetVisibility', 'openSheet', 'closeSheet', 'closeAllSheetsNow',
    'openMenu', 'anchorMenu', 'closeMenu', 'closeMenuNow', 'wireHandoff', 'wireScrollMemory', 'saveScrollPos', 'restoreScrollPos'];
  const localRedef = oldFns.filter(n => new RegExp('function\\s+' + n + '\\s*\\(').test(appText));
  const requiredCalls = ['RTGo.press.refresh', 'RTGo.sheet.init', 'RTGo.sheet.open', 'RTGo.sheet.close',
    'RTGo.sheet.closeAllNow', 'RTGo.sheet.isOpen', 'RTGo.menu.init', 'RTGo.menu.open', 'RTGo.menu.close',
    'RTGo.menu.closeNow', 'RTGo.relay.init', 'RTGo.scrollMemory.save', 'RTGo.scrollMemory.restore',
    'RTGo.scrollMemory.init', 'RTGo.scrollMemory.setKey'];
  const missingCalls = requiredCalls.filter(c => !appText.includes(c));
  const scriptOk = idxText.indexOf('../rtgo.js') >= 0 &&
    idxText.indexOf('../rtgo.js') < idxText.indexOf('src="data.js"') &&
    idxText.indexOf('src="data.js"') < idxText.indexOf('src="app.js"');
  const paintInit = /function paintSheets\(\)[\s\S]*?RTGo\.sheet\.init\(\{\s*root:\s*box\s*\}\)/.test(appText);
  const dtpLocal = ['parseDtpDate', 'parseDtpTime', 'dtpWheelModels', 'dtpCal', 'dtpDateHTML', 'dtpTimeHTML']
    .filter(n => new RegExp('function\\s+' + n + '\\s*\\(').test(appText));
  const dtpWrapBad = ['alignDtpWheels', 'wireDtpWheels'].filter(n => {
    const m = appText.match(new RegExp('function\\s+' + n + '\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n  \\}'));
    return !m || !/RTGo\.dtp\./.test(m[0]);
  });
  const dtpCalls = ['RTGo.dtp.bodyHTML', 'RTGo.dtp.wireWheels', 'RTGo.dtp.alignWheels',
    'RTGo.dtp.parseDate', 'RTGo.dtp.parseTime', 'RTGo.dtp.calendar', 'RTGo.dtp.shiftYm'];
  const dtpMissing = dtpCalls.filter(c => !appText.includes(c));
  const dtpShared = dtpLocal.length === 0 && dtpWrapBad.length === 0 && dtpMissing.length === 0;
  const wireOk = scriptOk && localRedef.length === 0 && missingCalls.length === 0 && paintInit && dtpShared;
  row('运行时·接线', 'showcase 先引 rtgo.js；13 个旧函数无本地定义；RTGo 调用齐全；paintSheets 后重建 sheet；DTP 由 RTGo.dtp 承接',
    '脚本顺序✓ · 旧函数 0 · 调用齐 · init✓ · DTP 走 RTGo.dtp',
    (scriptOk ? '顺序✓' : '顺序✗') +
    ' 旧函数=' + (localRedef.length ? localRedef.join(',') : '0') +
    ' 缺调用=' + (missingCalls.length ? missingCalls.join(',') : '0') +
    ' init=' + (paintInit ? '✓' : '✗') +
    ' DTP=' + (dtpShared ? 'RTGo.dtp' : '残留:' + dtpLocal.concat(dtpWrapBad, dtpMissing).join(',')),
    wireOk ? '通过' : '不通过');

  const dtpBad = [];
  const DTP = RTGo && RTGo.dtp;
  if (!DTP) dtpBad.push('缺 RTGo.dtp');
  else {
    const eq = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) dtpBad.push(name + '=' + JSON.stringify(got)); };
    eq('rowPx', DTP.rowPx, 38);
    eq('loopMinSteps', DTP.loopMinSteps, 180);
    eq('settleMs', DTP.settleMs, 90);
    eq('hours', DTP.hours.length, 24);
    eq('minutes', DTP.minutes.length, 60);
    const wh = DTP.buildWheel(DTP.hours, 180);
    const wm = DTP.buildWheel(DTP.minutes, 180);
    eq('hourWheel', [wh.repeat, wh.offset, wh.items.length], [17, 192, 408]);
    eq('minuteWheel', [wm.repeat, wm.offset, wm.items.length], [7, 180, 420]);
    eq('cal2026-12', DTP.calendar('2026-12'), { year: 2026, month: 12, lead: 2, days: 31 });
    eq('cal2026-11', DTP.calendar('2026-11'), { year: 2026, month: 11, lead: 0, days: 30 });
    eq('cal2027-01', DTP.calendar('2027-01'), { year: 2027, month: 1, lead: 5, days: 31 });
    eq('shift+1', DTP.shiftYm('2026-12', 1), '2027-01');
    eq('shift-1', DTP.shiftYm('2026-01', -1), '2025-12');
    eq('date-', DTP.parseDate('2026-12-25', 2026), '2026-12-25');
    eq('date8', DTP.parseDate('20261225', 2026), '2026-12-25');
    eq('date4', DTP.parseDate('1225', 2026), '2026-12-25');
    eq('date中文', DTP.parseDate('12月25日', 2026), '2026-12-25');
    eq('date全角', DTP.parseDate('１２／２５', 2026), '2026-12-25');
    eq('date非法', DTP.parseDate('2026-13-40', 2026), '');
    eq('time冒号', DTP.parseTime('9:30'), '09:30');
    eq('time3', DTP.parseTime('930'), '09:30');
    eq('time4', DTP.parseTime('0930'), '09:30');
    eq('time时分', DTP.parseTime('9时30分'), '09:30');
    eq('time点', DTP.parseTime('9点30'), '09:30');
    eq('time非法1', DTP.parseTime('25:00'), '');
    eq('time非法2', DTP.parseTime('12:75'), '');
    eq('sanitizeDate', DTP.sanitizeInput('date', '２０２６－１２－２５abc'), '20261225');
    eq('sanitizeTime', DTP.sanitizeInput('time', '9:30x'), '930');
    const dh = DTP.bodyHTML('date', { mode: 'date', ym: '2026-12', day: 20, hour: '19', minute: '15' }, { today: { ym: '2026-12', day: 22 } });
    eq('dateCells', (dh.match(/class="dtp-cell[ "]/g) || []).length, 42);
    if (!dh.includes('is-selected')) dtpBad.push('date缺is-selected');
    if (!/class="dtp-cell is-today"[^>]*data-dtp-day="22"/.test(dh)) dtpBad.push('date缺is-today');
    if (!dh.includes('is-out') || !dh.includes('data-dtp-ym="')) dtpBad.push('date缺跨月格');
    const th = DTP.bodyHTML('time', { mode: 'time', ym: '2026-12', day: 20, hour: '19', minute: '15' });
    if (!th.includes('data-wheel="hour"') || !th.includes('data-wheel="minute"')) dtpBad.push('time缺滚轮列');
    const parts = th.split('data-wheel="minute"');
    eq('timeHourItems', (parts[0].match(/class="dtp-wheel-item"/g) || []).length, 408);
    eq('timeMinuteItems', (parts[1].match(/class="dtp-wheel-item"/g) || []).length, 420);
    if (!th.includes('data-dtp-add="15"') || !th.includes('data-dtp-add="30"')) dtpBad.push('time缺加时钮');
  }
  row('运行时·DTP 规格', 'RTGo.dtp 常量、值表、滚轮模型、月历、解析、输入归一与标记输出齐全',
    '38/180/90 · 24/60 · 408/420 · 42 格 · 解析与标记',
    dtpBad.length ? dtpBad.slice(0, 4).join(' ; ') : '常量/模型/月历/解析/标记全对',
    !rtText || dtpBad.length ? '不通过' : '通过', '沙箱执行 rtgo.js 后调用');

  const tplDemoPath = path.join(HERE, '..', 'templates', 'tpl-demo.js');
  const tplDemoText = fs.existsSync(tplDemoPath) ? fs.readFileSync(tplDemoPath, 'utf8') : '';
  const shareBad = [];
  if (!/var dtp = \(function/.test(rtText)) shareBad.push('rtgo.js缺dtp模块');
  ['bodyHTML', 'wireWheels', 'alignWheels', 'parseDate', 'parseTime', 'calendar', 'shiftYm', 'sanitizeInput', 'buildWheel', 'applyDraft', 'dateValue', 'timeValue']
    .forEach(n => { if (!new RegExp('function\\s+' + n + '\\s*\\(').test(rtText)) shareBad.push('rtgo.js缺' + n); });
  ['parseDtpDate', 'parseDtpTime', 'dtpWheelModels', 'dtpCal', 'dtpDateHTML', 'dtpTimeHTML']
    .forEach(n => { if (new RegExp('function\\s+' + n + '\\s*\\(').test(appText)) shareBad.push('app.js仍有' + n); });
  ['parseDate', 'parseTime']
    .forEach(n => { if (new RegExp('function\\s+' + n + '\\s*\\(').test(tplDemoText)) shareBad.push('tpl-demo.js仍有' + n); });
  row('运行时·DTP 共享', 'RTGo.dtp 是唯一实现：rtgo.js 含模块与解析/月历/吸附/标记函数，showcase 与模板脚本不留本地解析副本',
    'rtgo.js 含 dtp 全函数 · app.js / tpl-demo.js 0 本地副本',
    shareBad.length ? shareBad.join(' ; ') : 'rtgo.js 单源 · app.js 0 副本 · tpl-demo.js 0 副本',
    !rtText || shareBad.length ? '不通过' : '通过');
})();

/* ========== 4d2) 整页模板：五页在位 / 体积 / 零样板依赖 / 槽位 / 类已定义 ========== */
(function templateLayer() {
  const TPL = path.join(HERE, '..', 'templates');
  const pages = ['list.html', 'detail.html', 'form.html', 'settings.html', 'status.html'];
  const shared = ['tpl-demo.css', 'tpl-demo.js'];
  const files = pages.concat(shared);
  const missing = files.filter(f => !fs.existsSync(path.join(TPL, f)));
  const texts = {};
  pages.forEach(p => {
    const fp = path.join(TPL, p);
    texts[p] = fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '';
  });
  const tplDirCss = path.join(TPL, 'tpl-demo.css');
  const tplDirJs = path.join(TPL, 'tpl-demo.js');
  const tplCss = fs.existsSync(tplDirCss) ? fs.readFileSync(tplDirCss, 'utf8') : '';
  const tplJs = fs.existsSync(tplDirJs) ? fs.readFileSync(tplDirJs, 'utf8') : '';

  const depsOk = !missing.length && pages.every(p => {
    const t = texts[p];
    return /^<!doctype html>/i.test(t.trim()) &&
      t.includes('../rtgo-slate.css') && t.includes('../theme-overrides.css') &&
      t.includes('./tpl-demo.css') && t.includes('../rtgo.js') && t.includes('./tpl-demo.js');
  });
  row('模板·五页在位', '五页模板与 tpl-demo.css/js 在位，样式、运行时、共用脚本引用齐全',
    '5 页 + 2 共用', !missing.length ? '5/5 齐全' + (depsOk ? ' · 依赖齐' : ' · 依赖缺') : '缺:' + missing.join(','),
    depsOk ? '通过' : '不通过');

  const sizes = pages.map(p => ({ p, n: Buffer.byteLength(texts[p], 'utf8') }));
  const overs = sizes.filter(x => x.n > 20 * 1024);
  row('模板·≤20KB', '每个模板 HTML 不超过 20 KB（不含外链样式与脚本）',
    '≤20480 B', overs.length ? overs.map(x => x.p + ':' + x.n + 'B').join(',') : '最大 ' + Math.max(...sizes.map(x => x.n)) + 'B',
    missing.length || overs.length ? '不通过' : '通过');

  const depErrors = [];
  pages.forEach(p => {
    const t = texts[p];
    if (/app\.js|data\.js|window\.SHOWCASE/.test(t)) depErrors.push(p + ':引样板脚本');
    if (/https?:\/\//i.test(t) || /\b(?:src|href)="\/\//i.test(t)) depErrors.push(p + ':外链');
    if (/\{\{|\}\}|\bv-for\b|\bv-if\b|\bwx:|\bng-/.test(t)) depErrors.push(p + ':框架语法');
    for (const m of t.matchAll(/\bstyle="([^"]*)"/g)) {
      if (!/^--p\s*:\s*[0-9.]+%?$/.test(m[1].trim())) depErrors.push(p + ':style=' + m[1]);
    }
    for (const m of t.matchAll(/<script\b([^>]*)>/g)) {
      const src = (m[1].match(/src="([^"]+)"/) || [])[1];
      if (src && src !== '../rtgo.js' && src !== './tpl-demo.js') depErrors.push(p + ':脚本=' + src);
    }
    for (const m of t.matchAll(/<link\b([^>]*)>/g)) {
      const href = (m[1].match(/href="([^"]+)"/) || [])[1] || '';
      if (!['../rtgo-slate.css', '../theme-overrides.css', './tpl-demo.css'].includes(href)) depErrors.push(p + ':样式=' + href);
    }
  });
  row('模板·零app依赖', '模板不引用 app.js/data.js、不用框架语法与外链，style 只写 --p 约定变量',
    '0 命中', depErrors.length ? depErrors.join(' ; ') : '0 命中',
    missing.length || depErrors.length ? '不通过' : '通过');

  const slotErrors = [];
  let pairTotal = 0, blockTotal = 0, repeatTotal = 0;
  pages.forEach(p => {
    const t = texts[p];
    const re = /<!--\s*(\/?)slot:\s*([^>]*?)\s*-->/g;
    const stack = [];
    const pairs = new Set();
    let m;
    while ((m = re.exec(t))) {
      const closing = m[1] === '/';
      const name = m[2].trim();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) { slotErrors.push(p + ':名非法 ' + name); continue; }
      if (!closing) stack.push(name);
      else {
        const top = stack.pop();
        if (top !== name) slotErrors.push(p + ':配对错 ' + top + '/' + name);
        else pairs.add(name);
      }
    }
    stack.forEach(s => slotErrors.push(p + ':未闭合 ' + s));
    const slots = new Map();
    [...t.matchAll(/data-slot="([^"]+)"/g)].forEach(x => slots.set(x[1], (slots.get(x[1]) || 0) + 1));
    const repeats = new Map();
    [...t.matchAll(/<!--\s*重复：\s*([^>]*?)\s*-->/g)].forEach(x => repeats.set(x[1].trim(), (repeats.get(x[1].trim()) || 0) + 1));
    slots.forEach((n, name) => {
      if (pairs.has(name)) { if (repeats.has(name)) slotErrors.push(p + ':双标记 ' + name); return; }
      if (!repeats.has(name)) slotErrors.push(p + ':缺标记 ' + name);
      else if (repeats.get(name) !== n) slotErrors.push(p + ':重复数 ' + name + ' ' + repeats.get(name) + '/' + n);
    });
    repeats.forEach((n, name) => { if (!slots.has(name)) slotErrors.push(p + ':重复无元素 ' + name); });
    if (pairs.size < 5) slotErrors.push(p + ':槽位少 ' + pairs.size);
    if (!slots.size) slotErrors.push(p + ':无 data-slot');
    pairTotal += pairs.size; blockTotal += slots.size; repeatTotal += repeats.size;
  });
  row('模板·槽位', 'slot 注释成对、data-slot 有槽位对或等量重复标记，槽位名小写短横线',
    '成对且配对', slotErrors.length ? slotErrors.join(' ; ') : '槽位对 ' + pairTotal + ' · data-slot ' + blockTotal + ' · 重复 ' + repeatTotal,
    missing.length || slotErrors.length ? '不通过' : '通过');

  const defined = new Set();
  rtgo.css.rules.concat(rtgo.css.media.flatMap(m => m.rules)).forEach(r =>
    (r.sel.match(/\.([a-zA-Z_][\w-]*)/g) || []).forEach(c => defined.add(c.slice(1))));
  [...tplCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-zA-Z_][\w-]*)/g)].forEach(m => defined.add(m[1]));
  const used = new Set();
  pages.forEach(p => {
    [...texts[p].matchAll(/class="([^"]+)"/g)].forEach(m =>
      m[1].split(/\s+/).forEach(c => { if (/^[a-zA-Z_][\w-]*$/.test(c)) used.add(c); }));
  });
  [...tplJs.matchAll(/classList\.(?:add|remove|toggle)\(\s*['"]([\w-]+)['"]/g)].forEach(m => used.add(m[1]));
  [...tplJs.matchAll(/replace\(\s*['"]([\w-]+)['"]\s*,\s*['"]([\w-]+)['"]\s*\)/g)].forEach(m => { used.add(m[1]); used.add(m[2]); });
  const allowTpl = ['theme-', 'mark-tone-'];
  const undefTpl = [...used].filter(c => !defined.has(c) && !allowTpl.some(pre => c.startsWith(pre))).sort();
  row('模板·类已定义', '模板与共用脚本挂的类都在资产或 tpl-demo.css 有定义',
    '0 未定义', undefTpl.length ? undefTpl.join(', ') : '0 未定义',
    missing.length || undefTpl.length ? '不通过' : '通过');
})();

/* ========== 4e) M4 主题档：theme-overrides.css 必须与令牌层逐值一致 ==========
   它是 构建脚本 的产物，供「手动切浅/深」用（用户不改系统设置也要能切）。
   一旦它与令牌层不一致，手动切档就和跟随系统不是同一套颜色 —— 而且**不报错**。
   2026-11-02 的真事故：运行时用正则给 CSS 改作用域，`background:` / `color:` 这类
   以字母开头的声明被当成选择器，整段折进下一条规则而丢失 ⇒ 切深色后 body 底色仍是浅的。
   本组就是那次的看守：产物 vs 源，逐值对账。 */
(function themeTier() {
  const FILE = path.join(path.dirname(CSS), 'theme-overrides.css');
  const blocks = text => {
    const out = []; let i = 0;
    while (i < text.length) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (i >= text.length) break;
      if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; continue; }
      const b = text.indexOf('{', i); if (b < 0) break;
      let d = 1, j = b + 1;
      while (j < text.length && d > 0) { if (text[j] === '{') d++; else if (text[j] === '}') d--; j++; }
      out.push({ sel: text.slice(i, b).trim(), body: text.slice(b + 1, j - 1) });
      i = j;
    }
    return out;
  };
  const declsOf = body => body.split(';').map(p => { const c = p.indexOf(':'); return c < 0 ? null : [p.slice(0, c).trim(), p.slice(c + 1).trim().replace(/\s+/g, '')]; }).filter(Boolean);
  const toMap = arr => { const m = new Map(); arr.forEach(([k, v]) => m.set(k, v)); return m; };
  const diff = (src, got) => {
    const bad = [];
    for (const [k, v] of src) if (got.get(k) !== v) bad.push(k + '（源 ' + v + ' / 产物 ' + (got.get(k) ?? '缺') + '）');
    for (const k of got.keys()) if (!src.has(k)) bad.push(k + '（产物多出）');
    return bad;
  };
  const darkMediaOf = css => blocks(css).filter(b => /prefers-color-scheme\s*:\s*dark/.test(b.sel));

  if (!fs.existsSync(FILE)) {
    row('M4-产物', 'theme-overrides.css 在位', '有', '缺', '未做', 'node 构建脚本 生成');
    return;
  }
  const out = blocks(stripComments(fs.readFileSync(FILE, 'utf8')));
  const lightOut = out.find(b => b.sel === 'body.theme-light');
  const darkOut = out.find(b => b.sel === 'body.theme-dark');

  // 浅档：令牌层基础 body{} 块 ⇄ 产物 body.theme-light
  const tokensCss = stripComments(tokensText);
  const lightSrc = toMap(declsOf(blocks(tokensCss).find(b => b.sel === 'body').body));
  if (!lightOut) {
    row('M4-浅档', '产物含 body.theme-light 块', '有', '缺', '不通过');
  } else {
    const bad = diff(lightSrc, toMap(declsOf(lightOut.body)));
    row('M4-浅档', 'body.theme-light ≡ 令牌层基础 body（逐值）', String(lightSrc.size) + ' 条', bad.length ? bad.join('；') : String(lightSrc.size) + ' 条', bad.length ? '不通过' : '通过');
  }

  // 深档：令牌层暗档 body{} 块 ⇄ 产物 body.theme-dark
  const dMedia = darkMediaOf(tokensCss)[0];
  const darkSrc = dMedia ? toMap(declsOf(blocks(dMedia.body).find(b => b.sel === 'body').body)) : new Map();
  if (!darkOut) {
    row('M4-深档', '产物含 body.theme-dark 块', '有', '缺', '不通过');
  } else {
    const gotDark = toMap(declsOf(darkOut.body));
    const bad = diff(darkSrc, gotDark);
    row('M4-深档', 'body.theme-dark ≡ 令牌层暗档 body（逐值）', String(darkSrc.size) + ' 条', bad.length ? bad.join('；') : String(darkSrc.size) + ' 条', bad.length ? '不通过' : '通过');
    // 单独盯底色：这是 2026-11-02 事故的直接症状（底色不变 = 用户唯一看得见的错）
    row('M4-深档底', 'body.theme-dark 必须自带 background/color', 'background: ' + (darkSrc.get('background') || '—'),
      'background: ' + (gotDark.get('background') || '缺'), gotDark.get('background') ? '通过' : '不通过',
      gotDark.get('background') ? '' : '深档没写 background ⇒ 切深色后仍用浅档底色');
  }

  // 组件层暗档规则（如 .input-ph）必须带作用域前缀，否则手动切档时它们不跟随
  const compDarkSels = darkMediaOf(stripComments(componentsText)).flatMap(b => blocks(b.body)).map(b => b.sel);
  const missSel = compDarkSels.filter(s => !out.some(o => o.sel === 'body.theme-dark ' + s));
  row('M4-深档件', '组件层暗档规则都带 body.theme-dark 前缀', '0', missSel.length ? missSel.join(',') : '0', missSel.length ? '不通过' : '通过');

  // 接线：gallery 静态引产物，且不再运行时改作用域（事故的根因就是那段运行时改写）
  const staticLink = /<link[^>]+href="theme-overrides\.css"/.test(galleryText);
  const runtimeRewrite = /XMLHttpRequest[\s\S]{0,400}rtgo-slate\.css/.test(galleryText);
  row('M4-接线', 'gallery 静态引 theme-overrides.css 且不做运行时改写', '有 / 无', (staticLink ? '有' : '缺') + ' / ' + (runtimeRewrite ? '仍有' : '无'),
    staticLink && !runtimeRewrite ? '通过' : '不通过', runtimeRewrite ? '运行时正则改作用域会吞掉 background/color 声明' : '');
})();

/* ========== 4c-2) T18 自建图形件（origin=本仓：没有母本可对，查「件在 + mask + 样片」） ========== */
/* 这一类件的真值源是本仓代码本身，所以不进母本对账；能查的是「件还在不在、尺寸还是不是那个、
   样片有没有接上」。盒子尺寸是按墨迹反算的（24/16/14/7/13×10/20 等），改盒子等于改墨迹，
   所以这里写死断言 —— 图形件是静态层，不会随产品设计漂。 */
(function selfGlyphs() {
  const norm = stripComments(componentsText).replace(/\s+/g, ' ');
  const blockOf = (cls) => {
    const i = norm.indexOf('.' + cls + '{');
    if (i < 0) return '';
    return norm.slice(i, norm.indexOf('}', i) + 1);
  };
  const want = [
    ['T18-01', 'glyph-back', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-02', 'glyph-close', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-03', 'glyph-chevron', 'width:16px;height:16px'],
    /* T18-04 的 14 盒与 stroke 3.43 是一组（= 2×24/14）：两值分开改就不再是 2px 屏幕线宽。 */
    ['T18-04', 'glyph-chevron-down', 'width:14px;height:14px', "stroke-width='3.43'"],
    ['T18-05', 'glyph-caret-down', 'width:7px;height:7px'],
    ['T18-06', 'glyph-swap', 'width:24px;height:24px'],
    ['T18-07', 'glyph-pick', 'width:13px;height:10px'],
    ['T18-09', 'glyph-more', 'width:20px;height:20px'],
    /* T18-10 的尺寸只是壳；真正的口径是「三枚点径都是 r=1.75」，由下面那条计数断言单独看守。
       塞进本行只查「文件里有 r='1.75'」，改掉其中一枚照样过。 */
    ['T18-10', 'glyph-more-disc', 'width:24px;height:24px'],
    ['T18-11', 'glyph-home', 'width:24px;height:24px', "stroke-width='2'"],
    /* v1.23 工具类六枚：24 盒下 stroke-unit 2 就是 2px 屏幕线宽（24/24=1），
       所以 stroke 与盒是同一组口径，改盒必须同步改 stroke（= 2×24/盒）。 */
    ['T18-12', 'glyph-filter', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-13', 'glyph-sort-asc', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-14', 'glyph-sort-desc', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-15', 'glyph-favorite', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-16', 'glyph-favorite-on', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-17', 'glyph-share', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-21~35（v1.26）：通用功能层 15 枚，与 T18-12~18 同档（24 盒 / stroke-unit 2）。
       逐枚列全而不是写一条通配：漏掉某一枚时「同框里多一枚显细的」不会报错，只会看着别扭。 */
    ['T18-21', 'glyph-info', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-22', 'glyph-warning', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-23', 'glyph-fail', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-24', 'glyph-tick', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-25', 'glyph-calendar', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-26', 'glyph-refresh', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-27', 'glyph-external', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-28', 'glyph-person', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-29', 'glyph-lock', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-30', 'glyph-file', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-31', 'glyph-upload', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-32', 'glyph-help', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-33', 'glyph-minus', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-34', 'glyph-image', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-35', 'glyph-eye', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-36~41（v1.27）：编辑菜单六枚，同档（24 盒 / stroke-unit 2）。 */
    ['T18-36', 'glyph-edit', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-37', 'glyph-delete', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-38', 'glyph-reply', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-39', 'glyph-drag', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-40', 'glyph-cut', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-41', 'glyph-copy', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-42~54（v1.28）：内容与社区十三枚，同档（24 盒 / stroke-unit 2）。
       clipboard 是原 pasteA 独立出来的第 13 枚（paste 的底座 + 一张前景纸 = 本件）。 */
    ['T18-42', 'glyph-paste', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-43', 'glyph-send', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-44', 'glyph-attach', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-45', 'glyph-quote', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-46', 'glyph-report', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-47', 'glyph-pin', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-48', 'glyph-bookmark', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-49', 'glyph-bell', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-50', 'glyph-message', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-51', 'glyph-at', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-52', 'glyph-clock', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-53', 'glyph-check-circle', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-54', 'glyph-clipboard', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-57（v1.33）：纸框 + 实心铅笔，三档一次给全；铅笔填色用 fill，见下方实心铅笔组断言。 */
    ['T18-57', 'glyph-compose', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-58（v1.35）：放大镜，主档 24 盒 / 2；裸档与底栏档进下方三档表。 */
    ['T18-58', 'glyph-search', 'width:24px;height:24px', "stroke-width='2'"],
    /* T18-59~65（v1.42）：七枚三档一次给全；裸档与底栏档进下方三档表。 */
    ['T18-59', 'glyph-folder', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-60', 'glyph-folder-open', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-61', 'glyph-unlock', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-62', 'glyph-mute', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-63', 'glyph-unmute', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-64', 'glyph-undo', 'width:24px;height:24px', "stroke-width='2'"],
    ['T18-65', 'glyph-redo', 'width:24px;height:24px', "stroke-width='2'"]
  ];
  want.forEach(([id, cls, size, strokeNeed]) => {
    const blk = blockOf(cls);
    const hasSize = blk.includes(size) && (!strokeNeed || blk.includes(strokeNeed));
    /* 两条 mask 必须都在：带 -webkit- 前缀一条（老 WebView）、不带前缀一条（标准）。
       ⚠ 数的时候要排除前缀那条 —— 2026-11-07 验证时发现，原来直接 match `mask-image:url`
       会把 `-webkit-mask-image:url` 也算进去，于是「只留 webkit 一条」也能凑到 2，断言形同虚设。 */
    const stdMasks = (blk.match(/(?:^|[^-])mask-image:url\("data:image\/svg/g) || []).length;
    const webkitMasks = (blk.match(/-webkit-mask-image:url\("data:image\/svg/g) || []).length;
    const inGallery = galleryText.includes('.' + cls);
    row(id, '自建图形件 .' + cls + '（尺寸 + 双前缀 mask + 样片）', size + ' / 各 1 条 / 有',
      (hasSize ? size : '缺') + ' / ' + webkitMasks + ':' + stdMasks + ' / ' + (inGallery ? '有' : '缺'),
      hasSize && webkitMasks === 1 && stdMasks === 1 && inGallery ? '通过' : '不通过',
      '自建件无母本可对，只查件本身与样片是否在位');
  });
  /* T18-01 / T18-02 / T18-11 的几何口径：back / close 在 24 盒里烘回旧版紧凑轮廓；
     home 三条 path（含拱门），缩放系数已烘进坐标，不再挂 transform。只查盒与线宽时，
     旧坐标会静默留在新盒里。 */
  const backGeomBlk = blockOf('glyph-back');
  const backGeomOk = backGeomBlk.includes("d='M14.375 6.4583 L8.8333 12 L14.375 17.5417'");
  row('T18-01', 'back 紧凑几何（旧 19 盒等效烘入 24 盒）', 'M14.375 6.4583 …',
    backGeomOk ? '在位' : '缺', backGeomOk ? '通过' : '不通过',
    '路径撑回 14/24 时，墨迹会回到 16px 并失去旧版紧凑比例');
  const closeGeomBlk = blockOf('glyph-close');
  const closeGeomOk = closeGeomBlk.includes("d='M6.5833 6.5833 L17.4167 17.4167 M17.4167 6.5833 L6.5833 17.4167'");
  row('T18-02', 'close 紧凑几何（旧 26 盒等效烘入 24 盒）', 'M6.5833 6.5833 …',
    closeGeomOk ? '在位' : '缺', closeGeomOk ? '通过' : '不通过',
    '路径回到 14/24 时，叉形墨迹会撑到 16px 并失去旧版比例');
  const homeGeomBlk = blockOf('glyph-home');
  const homeGeomOk = homeGeomBlk.includes("d='M4.76 10.81 L12 4.84 L19.24 10.81'")
    && homeGeomBlk.includes('A1.62 1.62 0 0 0')
    && homeGeomBlk.includes("d='M9.96 19.84 V16.09 A2.04 2.04 0 0 1 14.04 16.09 V19.84'");
  row('T18-11', 'home = 屋顶 + 圆角屋身 + 拱门（三 path）', '3 path',
    homeGeomOk ? '3 path' : '缺', homeGeomOk ? '通过' : '不通过',
    '拱门或圆角退回旧坐标时，盒与线宽断言仍会通过');

  /* T18-10 的点径必须三枚都对：泛型那条只查「文件里出现过 r='1.75'」，
     改掉其中一枚（或只改左右两枚）照样能过，反向注入实测过，那样断言是虚设的。
     两条 mask（webkit + 标准）× 三枚点 = 6 次，少一次就是有人动过点径。 */
  const discBlk = blockOf('glyph-more-disc');
  const discDots = (discBlk.match(/r='1\.75'/g) || []).length;
  row('T18-10', '圆钮三点点径（三枚 × 双前缀 mask = 6 次 r=1.75）', '6',
    String(discDots), discDots === 6 ? '通过' : '不通过',
    '点径是这一档真正的口径：盒子对了、点径退回 1.2 就会静默变回「圆里三个小点」');
  /* T18-08 是成对件（v1.19 改件）：两枚都要在、都要 13 盒 + stroke 3.69（= 2×24/13），
     样片里两枚都要出现。只查左向等于没查「成对」—— 那正是本件存在的理由。 */
  const switchPair = ['glyph-switch-left', 'glyph-switch-right'];
  const pairBlocks = switchPair.map(blockOf);
  const pairOk = pairBlocks.every(b =>
    b.includes('width:13px;height:13px') && b.includes("stroke-width='3.69'"));
  const pairMasks = pairBlocks.map(b => [
    (b.match(/-webkit-mask-image:url\("data:image\/svg/g) || []).length,
    (b.match(/(?:^|[^-])mask-image:url\("data:image\/svg/g) || []).length,
  ]);
  const pairMaskOk = pairMasks.every(([wk, std]) => wk === 1 && std === 1);
  const pairInGallery = switchPair.every(c => galleryText.includes('.' + c));
  row('T18-08', '选择器切换箭头对 .glyph-switch-left / .glyph-switch-right（13 盒 + stroke 3.69 + 双前缀 + 样片）',
    '13px / 各 1 条 / 有',
    (pairOk ? '13px' : '缺') + ' / ' + pairMasks.map(([w, s]) => w + ':' + s).join(' ') + ' / ' + (pairInGallery ? '有' : '缺'),
    pairOk && pairMaskOk && pairInGallery ? '通过' : '不通过',
    '成对件只查一个方向等于没查；两枚的盒与 stroke 必须同组');

  /* T18-55/56（v1.31）是本族第一对「实心」件。上面那四条泛型断言查的是 stroke-width='2'，
     对实心件一个字都查不到 —— 把实心改回描边，四条照样全过，而那正是 v1.31 否掉的方向。
     所以这两枚单独查：双档（24 + 20 裸档）、fill、双前缀 mask、样片。 */
  const solids = [
    ['T18-55', 'glyph-play', 'width:24px;height:24px'],
    ['T18-55', 'glyph-play-bare', 'width:20px;height:20px'],
    ['T18-56', 'glyph-pause', 'width:24px;height:24px'],
    ['T18-56', 'glyph-pause-bare', 'width:20px;height:20px'],
  ];
  solids.forEach(([id, cls, size]) => {
    const b = blockOf(cls);
    const okSize = b.includes(size);
    const okFill = b.includes("fill='%23000'");
    const wk = (b.match(/-webkit-mask-image:url\("data:image\/svg/g) || []).length;
    const std = (b.match(/(?:^|[^-])mask-image:url\("data:image\/svg/g) || []).length;
    const okGallery = galleryText.includes('.' + cls);
    row(id, '实心图形件 .' + cls + '（尺寸 + fill + 双前缀 mask + 样片）', size + ' / fill / 各 1 条 / 有',
      (okSize ? size : '缺') + ' / ' + (okFill ? 'fill' : '缺') + ' / ' + wk + ':' + std + ' / ' + (okGallery ? '有' : '缺'),
      okSize && okFill && wk === 1 && std === 1 && okGallery ? '通过' : '不通过',
      '实心件没有 stroke 可查：fill 在不在，就是「它还是不是实心」的唯一证据');
  });
  /* 这两处细节是「不扎手」的全部来源：play 去掉 3.2 圆角 join，三角尖就扎；
     pause 少一条胶囊，就读成减号。两处都是静默改坏，肉眼第一眼看不出来。 */
  const playBlk = blockOf('glyph-play');
  const pauseBlk = blockOf('glyph-pause');
  const joinOk = playBlk.includes("stroke-width='3.2'") && playBlk.includes("stroke-linejoin='round'");
  const pauseBars = (pauseBlk.match(/rx='2\.2'/g) || []).length;
  const pauseX = pauseBlk.includes("x='5.9'") && pauseBlk.includes("x='13.7'");
  row('T18-55/56', '实心细节：play 的 3.2 圆角 join + pause 的两条胶囊（双前缀 mask × 2 = 4）', '3.2 圆角 / 4',
    (joinOk ? '3.2 圆角' : '缺') + ' / ' + pauseBars,
    joinOk && pauseBars === 4 && pauseX ? '通过' : '不通过',
    'join 决定三角尖扎不扎手；胶囊少一条就从「暂停」读成「减号」');

  /* T18-36 / T18-57（v1.33）：文本行 / 纸框 + 实心铅笔。两枚都是「描边承载 + 实心笔」的混合件：
     根 stroke-width='2' 管文本行与纸框，铅笔那条 path 自带 fill='%23000' + stroke='%23000' + stroke-width='1'
     （1 单位同色描边只负责磨圆尖角，不随档位换成屏幕线宽）。泛型断言只查根 stroke，丢 fill 会静默退回空心。 */
  const pencilParts = [
    'glyph-edit', 'glyph-edit-bare', 'bn-ico.edit',
    'glyph-compose', 'glyph-compose-bare', 'bn-ico.compose',
  ];
  const pencilBad = pencilParts.filter(c => {
    const b = blockOf(c);
    return !(b.includes("fill='%23000'") && b.includes("stroke='%23000'") && b.includes("stroke-width='1'"));
  });
  row('T18-36/57', '实心铅笔：六块都带 fill + 同色 1 单位磨圆描边', '6 处',
    pencilBad.length ? '缺 ' + pencilBad.join(',') : '6 处',
    pencilBad.length ? '不通过' : '通过',
    '铅笔是混合件里的实心部分：丢掉 fill 不会报错，只会在同框里悄悄退回空心笔');
  const editBlk = blockOf('glyph-edit');
  const composeBlk = blockOf('glyph-compose');
  const editLines = editBlk.includes("d='M4.9 8.4H10.2'") && editBlk.includes("d='M4.9 13.6H8.4'");
  const composeOpen = composeBlk.includes("d='M11.4 5H6.9") && composeBlk.includes('V13.2');
  row('T18-36/57', 'edit = 两行文本 + 实心笔；compose = 右上开口纸框 + 实心笔', '两行 / 开口',
    (editLines ? '两行' : '缺') + ' / ' + (composeOpen ? '开口' : '缺'),
    editLines && composeOpen ? '通过' : '不通过',
    'edit 少一行就退化成单条下划线；compose 纸框封口就会撞 T18-30 file');

  /* T25 进度族（v1.31）：两件 + 三个状态钩子。这些值全是实测定下来的（条高、轨道色、弧长通道、两档尺寸），
     改一个不会报错、只会在真机上看出来，所以逐条写死。 */
  const t25 = [
    ['T25-01', '.progress-line{', 'height:3px', '轨道高 3（细线但不发丝）'],
    ['T25-01', '.progress-line{', 'background:var(--fill)', '轨道底色只认 --fill（--border-weak 深色档会消失）'],
    ['T25-01', '.progress-line > i{', 'background:var(--brand)', '填充走品牌色，不写死色值'],
    ['T25-02', '.progress-ring{', 'width:42px', '页级档 42'],
    ['T25-02', '.progress-ring .ring-arc{', 'stroke-dasharray:var(--p,0) 100', '弧长只认 --p（pathLength=100）'],
    ['T25-02', '.progress-ring.is-zero .ring-arc{', 'display:none', '0% 必须能只留轨道（圆头会画出圆点）'],
    ['T25-02', '.progress-ring.is-sm{', 'width:26px', '行内档 26'],
    ['T25-02', '.progress-ring.is-sm .ring-center{', 'width:15px', '中心按外径 0.57 取（26 配 15 盒）'],
    ['T25-02', '.progress-ring.is-sm::before{', 'inset:-9px', '26 视觉 + 外扩 9 = 44 热区'],
    ['T25-03', '.progress-act{', 'min-width:44px', '行内裸动作的热区仍然 44'],
  ];
  t25.forEach(([id, sel, need, why]) => {
    const i = norm.indexOf(sel);
    const blk = i < 0 ? '' : norm.slice(i, norm.indexOf('}', i) + 1);
    const hit = blk.includes(need);
    row(id, 'T25 件与钩子 ' + sel.trim() + ' 含 ' + need, need, hit ? need : (blk ? '缺' : '无此选择器'),
      hit ? '通过' : '不通过', why);
  });
  const smEdge = norm.indexOf('.progress-ring.is-sm.is-edge');
  row('T25-02', '环不带负外边距（方块右缘落在内容边即对齐）', '无 is-edge 规则',
    smEdge < 0 ? '无' : '有',
    smEdge < 0 ? '通过' : '不通过',
    '环的方块就是视觉尺寸；再收一次会把环推到内容边之外，与文字右缘差 9');
  const smBlk = (() => {
    const i = norm.indexOf('.progress-ring.is-sm{');
    return i < 0 ? '' : norm.slice(i, norm.indexOf('}', i) + 1);
  })();
  row('T25-02', '行内档不另设 stroke-width（弧宽靠 42 画布等比）', '不含 stroke-width',
    smBlk ? (smBlk.includes('stroke-width') ? '含' : '不含') : '无此选择器',
    (smBlk && !smBlk.includes('stroke-width')) ? '通过' : '不通过',
    '两档弧宽同为外径的 7.1%；给 26 单写一个 px 值，等比关系就断了');
  const t25Gallery = ['.progress-line', '.progress-ring', '.progress-act', '.load-ring'].filter(c => galleryText.includes(c));
  row('T25', '四件在 gallery 都有样片', '4 件', t25Gallery.length + ' 件',
    t25Gallery.length === 4 ? '通过' : '不通过', '新件没有样片 = gallery 里没有对照');

  /* T18-15/16 是本族第一枚「同形两态」，泛型那四条（尺寸 + 双前缀 mask + 样片）对两态之间的
     关系一个字都不查：把选中态的 path 改一个点、或去掉那道描边，四条照样全过。
     而这两种改法都是静默的 —— 前者切换时心形走形，后者心形「缩一下」，肉眼很容易当成动画抖过去。 */
  const dOf = (cls) => {
    const m = blockOf(cls).match(/d='([^']+)'/);
    return m ? m[1] : '';
  };
  const dOff = dOf('glyph-favorite');
  const dOn = dOf('glyph-favorite-on');
  const samePath = !!dOff && dOff === dOn;
  row('T18-15/16', '收藏两态 path 逐字相同（只该差 fill）', '同一串 d',
    (dOff && dOn) ? (samePath ? '相同' : '不同') : '缺',
    samePath ? '通过' : '不通过',
    '两态靠同一 path 才能让外轮廓完全重合；path 一动，切换时心形就走形');
  const onBlk = blockOf('glyph-favorite-on');
  const onFilled = onBlk.includes("fill='%23000'") && onBlk.includes("stroke='%23000'");
  row('T18-16', '收藏已选中 = 填色 + 保留同一道描边', 'fill 与 stroke 都在',
    onFilled ? '都在' : '缺',
    onFilled ? '通过' : '不通过',
    '只填不描，选中态外轮廓瘦 1px，切过去心形像缩了一下');

  /* T18-13/14 共用同一组三横线，只有箭头翻向。横线是两枚共享的口径，改一处会两枚一起变；
     而「方向翻反」比横线错更糟 —— 正序位上显示倒序，界面不报错、用户按反。 */
  const sortAscBlk = blockOf('glyph-sort-asc');
  const sortDescBlk = blockOf('glyph-sort-desc');
  const sortBars = 'M13.5 6.5h6M13.5 12h6M13.5 17.5h6';
  const barsOk = sortAscBlk.includes(sortBars) && sortDescBlk.includes(sortBars);
  const dirOk = sortAscBlk.includes("d='M6.9 19.2V4.8") && sortDescBlk.includes("d='M6.9 4.8V19.2");
  row('T18-13/14', '排序两枚 = 同一组三横线 + 箭头正倒各一', '同串 / 一上一下',
    (barsOk ? '同串' : '不同') + ' / ' + (dirOk ? '一上一下' : '方向不明'),
    barsOk && dirOk ? '通过' : '不通过',
    '横线共享、方向相反；方向翻了界面不报错，用户会按反');

  /* T18-17 三颗环是这一件的主体（连线只是两段短线）。少一颗环，图形会静默退化成
     「一点串两点」，而尺寸与样片断言都不会察觉。注意 CSS 里的 circle 是 URL 编码的 %3Ccircle。 */
  const shareBlk = blockOf('glyph-share');
  const shareRings = (shareBlk.match(/%3Ccircle /g) || []).length;
  row('T18-17', '分享三环 × 双前缀 mask = 6 次 circle', '6',
    String(shareRings), shareRings === 6 ? '通过' : '不通过',
    '少一颗环会静默退化成「一点串两点」');

  /* T18-18~20（v1.25）：第二批六枚 + 裸档 + 底栏档。
     这三条查的是「档位关系」，泛型那条一条都查不到：
     ① 六枚必须同档（24 盒 / stroke 2）；② 裸档必须 20 盒 / stroke 2.4；③ 底栏档必须 1.12 放大 / 1.607；
     ④ 同一枚在三档里的 path 必须逐字相同 —— 这条是「改形状要三档一起改」的唯一看守。 */
  const batch6 = ['glyph-download','glyph-downloaded','glyph-scan','glyph-add','glyph-history','glyph-settings'];
  const b6ok = batch6.every(c => {
    const b = blockOf(c);
    const wk = (b.match(/-webkit-mask-image:url\("data:image\/svg/g) || []).length;
    const std = (b.match(/(?:^|[^-])mask-image:url\("data:image\/svg/g) || []).length;
    return b.includes('width:24px;height:24px') && b.includes("stroke-width='2'") &&
      wk === 1 && std === 1 && galleryText.includes('.' + c);
  });
  row('T18-18', '第二批六枚（24 盒 / 描边 2 / 双前缀 mask / 样片全在）', '6 枚齐',
    b6ok ? '齐' : '缺', b6ok ? '通过' : '不通过',
    '少一枚、或哪一枚的盒/stroke 掉一档，同框里就会多出一枚显细的');

  const tiers = ['more','filter','sort-asc','sort-desc','favorite','favorite-on','share',
    'download','downloaded','scan','add','history','settings',
    /* v1.26 通用功能层 15 枚：三档一次给全，所以一样进这张表 ——
       裸档 20 盒 / 2.4、底栏档 1.12 / 1.607、三档 path 同串，全靠下面三条看守。 */
    'info','warning','fail','tick','calendar','refresh','external','person','lock','file',
    'upload','help','minus','image','eye',
    /* v1.27 编辑菜单六枚：同样三档一次给全。v1.33 起 edit 改为文本行 + 实心铅笔，并新增 compose。 */
    'edit','delete','reply','drag','cut','copy',
    /* v1.33：新建文本 / 撰写（纸框 + 实心铅笔），同样三档一次给全。 */
    'compose',
    /* v1.28 内容与社区十三枚：同样三档一次给全。clipboard 与 paste 共用底座，
       三档同串那条恰好是它们「只差一张前景纸」的看守。 */
    'paste','send','attach','quote','report','pin','bookmark','bell','message','at',
    'clock','check-circle','clipboard',
    /* v1.35：T18-11 home（圆角屋身 + 拱门）与 T18-58 search（放大镜）补齐三档。 */
    'home','search',
    /* v1.42：T18-59~65 七枚（文件夹 / 打开 / 解锁 / 静音 / 取消静音 / 撤销 / 重做），三档一次给全。 */
    'folder','folder-open','unlock','mute','unmute','undo','redo'];
  const bareBad = tiers.filter(n => {
    const b = blockOf('glyph-' + n + '-bare');
    if (!b.includes('width:20px;height:20px')) return true;
    /* 更多是实心点件，没有描边；跟根上 stroke 一起描，点径会从 3.5 变 5.5。 */
    return n === 'more' ? !b.includes("stroke='none'") : !b.includes("stroke-width='2.4'");
  });
  row('T18-19', '裸档（20 盒 / stroke 2.4 / 更多为实心无描边 / 样片）', tiers.length + ' 枚齐',
    bareBad.length ? '缺 ' + bareBad.join(',') : '齐',
    /* 裸档在 gallery 里也是类名用法（class="glyph glyph-xxx-bare"） */
    !bareBad.length && tiers.every(n => new RegExp('glyph-' + n + '-bare(?:[\\s"\']|$)').test(galleryText)) ? '通过' : '不通过',
    '裸档不是把 24 盒缩一缩：缩盒会连描边一起缩，屏幕线宽掉到 1.67px');

  const bnBad = tiers.filter(n => {
    const b = blockOf('bn-ico.' + n);
    if (!b.includes('scale(1.12)')) return true;
    return n === 'more' ? !b.includes("stroke='none'") : !b.includes("stroke-width='1.607'");
  });
  row('T18-20', '底栏档（1.12 放大 / stroke 1.607 / .bn-ico 修饰类）', tiers.length + ' 枚齐',
    bnBad.length ? '缺 ' + bnBad.join(',') : '齐',
    /* 底栏档在 gallery 里是类名用法（class="bn-ico xxx"），不是 CSS 选择器串 */
    !bnBad.length && tiers.every(n => new RegExp('bn-ico\\s+' + n + '(?![\\w-])').test(galleryText)) ? '通过' : '不通过',
    '1.607 × 1.12 = 1.8px 屏幕线宽；两项必须成对出现，单改一项就不是 1.8px');

  const firstD = (cls) => { const m = blockOf(cls).match(/d='([^']+)'/); return m ? m[1] : ''; };
  const srcBad = tiers.filter(n => n !== 'more').filter(n =>
    firstD('glyph-' + n) !== firstD('glyph-' + n + '-bare') ||
    firstD('glyph-' + n) !== firstD('bn-ico.' + n));
  row('T18-18/19/20', '同一枚在三档里的 path 逐字相同（只差 transform 与 stroke）', '三档同串',
    srcBad.length ? '不同 ' + srcBad.join(',') : '同串',
    srcBad.length ? '不通过' : '通过',
    '三档各存一份 path，改一处不改另两处会静默分叉：同一枚图标在正文和底栏长得不一样');

  const favOnTiers = ['glyph-favorite-on','glyph-favorite-on-bare','bn-ico.favorite-on'];
  const favOnOk = favOnTiers.every(c => {
    const b = blockOf(c);
    return b.includes("fill='%23000'") && b.includes("stroke='%23000'");
  });
  row('T18-16/19/20', '收藏选中态三档都是填色 + 保留同一道描边', 'fill 与 stroke 都在',
    favOnOk ? '都在' : '缺', favOnOk ? '通过' : '不通过',
    '只填不描，三档的外轮廓会各自瘦 1px，切换时心形像缩了一下');

  /* 上面那条只比「头一串 d」，圆起笔的件（信息 / 错误 / 用户 / 帮助 / 可见性 / 图片）头一串不是 path,
     比出来是两个空串相等 —— 形同虚设。这里改成整段 mask 体重比：剥掉 stroke-width 与底栏那层
     transform 之后，三档必须逐字相同。 */
  const bodyOf = (cls) => {
    const m = blockOf(cls).match(/(?:^|[^-])mask-image:url\("data:image\/svg\+xml,([^"]+)"\)/);
    return m ? m[1]
      .replace(/stroke-width='[^']*'/g, '')
      .replace(/%3Cg transform='translate\(12 12\) scale\(1\.12\) translate\(-12 -12\)'%3E/g, '')
      .replace(/%3C\/g%3E/g, '') : '';
  };
  /* 更多（more）例外：T18-09 是旧档（点径 1.2），裸档与底栏档已是 1.75，三段本来就不同值 ——
     它由上面 T18-19/20 那两条单独看守。 */
  const bodyBad = tiers.filter(n => n !== 'more').filter(n => {
    const a = bodyOf('glyph-' + n);
    return !a || a !== bodyOf('glyph-' + n + '-bare') || a !== bodyOf('bn-ico.' + n);
  });
  row('T18-18/19/20/21~35', '三档 mask 体逐字相同（剥 stroke 与 transform 后整段相比）', '三档同串',
    bodyBad.length ? '不同 ' + bodyBad.join(',') : '同串',
    bodyBad.length ? '不通过' : '通过',
    '只比头一串 d 时，圆起笔的件会拿空串互比、永远通过');

  /* 实心小点件：SVG 里必须显式 stroke='none'，否则跟着根描边走，点径多出两条描边宽、
     一个 2.1 的点会长成 4 上下的小方块。四枚点件（信息 / 警告 / 帮助 / 锁）三档都要有。 */
  const dotKinds = ['info', 'warning', 'help', 'lock', 'drag', 'report'];
  const dotBad = dotKinds.filter(n =>
    ['glyph-' + n, 'glyph-' + n + '-bare', 'bn-ico.' + n]
      .some(c => !blockOf(c).includes("stroke='none'")));
  row('T18-21/22/32/29/39/46', '实心点件三档都显式 stroke="none"（信息 / 警告 / 帮助 / 锁 / 拖拽 / 举报）', '各 6 处',
    dotBad.length ? '缺 ' + dotBad.join(',') : '齐',
    dotBad.length ? '不通过' : '通过',
    '跟着根描边走，点径会多出两条描边宽，点会糊成小方块');

  /* v1.42：T18-61/62/63 与状态对共用段逐字相同（改形状必须一对一起改）。 */
  const lockBodyD = 'M6.8 11.4h10.4a1.9 1.9 0 0 1 1.9 1.9v4.1a1.9 1.9 0 0 1-1.9 1.9H6.8a1.9 1.9 0 0 1-1.9-1.9v-4.1a1.9 1.9 0 0 1 1.9-1.9Z';
  const speakerD = 'M4.6 10.1h2.6l3.8-3.1v10l-3.8-3.1H4.6Z';
  const pairPairs = [['glyph-lock', 'glyph-unlock', lockBodyD], ['glyph-mute', 'glyph-unmute', speakerD]];
  const pairBad = pairPairs.filter(([a, b, d]) => !blockOf(a).includes(d) || !blockOf(b).includes(d)).map(([a, b]) => a + '/' + b);
  row('T18-61/62/63', '状态对共用段逐字相同（lock / unlock 锁体；mute / unmute 喇叭）', '同串',
    pairBad.length ? '不同 ' + pairBad.join(',') : '同串',
    pairBad.length ? '不通过' : '通过',
    '锁体 / 喇叭段写在两枚里，改一处不改另一处会静默分叉');

  const hasCompare = galleryText.includes('字符版（历史）vs 图形版（现行）');

  row('T18-对照', '样片含字符版与图形版的对照（迁移依据）', '有', hasCompare ? '有' : '缺',
    hasCompare ? '通过' : '不通过', '两版并存时没有对照，宿主会不知道新页面该用哪个');
})();

/* ========== 4c-3) T17-19 设置列表（自建：照抄 另一产品 基底 + 3 处修正） ========== */
/* 查的是「修正在不在」：行必须居中（宿主原实现是 flex-start，箭头会顶对齐）、
   样片里的行尾必须是图形箭头而不是字符。 */
(function settingsList() {
  const norm = stripComments(componentsText).replace(/\s+/g, ' ');
  const blockOf = (cls) => {
    const i = norm.indexOf('.' + cls + '{');
    return i < 0 ? '' : norm.slice(i, norm.indexOf('}', i) + 1);
  };
  const rowRule = blockOf('set-row');
  const centered = rowRule.includes('align-items:center');
  const pad = rowRule.includes('padding:14px');
  const inGallery = galleryText.includes('set-row') && galleryText.includes('glyph-chevron set-chev');
  row('T17-19', '设置列表 .set-row（行居中 + 14 内距 + 样片用图形箭头）', 'center / 14px / 有',
    (centered ? 'center' : '非 center') + ' / ' + (pad ? '14px' : '非 14') + ' / ' + (inGallery ? '有' : '缺'),
    centered && pad && inGallery ? '通过' : '不通过',
    '宿主原实现是 flex-start，行尾箭头会顶对齐 —— 这是本件存在的理由');
})();

/* ========== 4c-5) T23 设置页族（v1.15 · 自建件：无母本可对，查「件在 + 值合体系 + 样片形态」） ==========
   自建件的四样：件号 / 样片 / 手册 / 断言。这里查后三样里的可执行部分。
   三条口径里只有②③能被机器查（"这行有没有箭头"），①靠手册与评审。 */
(function settingsFamily() {
  const n = stripComments(componentsText).replace(/\s+/g, ' ');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /* 取值按正则找：一条规则常常是「A,B{…}」的合并写法，用 indexOf(sel+'{') 会取不到 */
  const ruleOf = (sel) => {
    const m = n.match(new RegExp(esc(sel) + '\\s*(?:,[^{]+)?\\{([^}]*)\\}'));
    return m ? m[1] : '';
  };
  const gt = ruleOf('.set-group-title');
  row('T23-01', '分组标题 .set-group-title（12 档 + --text-2）',
    'font-size:var(--fs-small-12) / color:var(--text-2)',
    (gt.includes('font-size:var(--fs-small-12)') ? '12 档' : '非 12 档') + ' / ' + (gt.includes('color:var(--text-2)') ? '--text-2' : '其它色'),
    gt.includes('font-size:var(--fs-small-12)') && gt.includes('color:var(--text-2)') ? '通过' : '不通过',
    '值只从既有体系取（造件规则 §3）');

  const dg = ruleOf('.set-row.is-danger .set-title');
  row('T17-19c', '危险动作行 .set-row.is-danger（标题转 --danger）', 'color:var(--danger)',
    dg ? (dg.includes('color:var(--danger)') ? '--danger' : '其它色') : '缺规则',
    dg.includes('color:var(--danger)') ? '通过' : '不通过', '几何不动，只换色');

  /* 单选不铺底：.set-row 本身不能有 background（有就等于给单选行了底色） */
  const sr = ruleOf('.set-row');
  row('T23-03', '选择页单选行不铺底（.set-row 无 background）', '无 background',
    /(^|;)background:/.test(sr) ? '有 background' : '无', /(^|;)background:/.test(sr) ? '不通过' : '通过',
    '单选靠行尾勾表达当前值；铺 tint 是"临时选中待确认"的语义，留给多选');

  /* 多选 tint 必须与 T12-06 行级选中同值（两处口径不许漂） */
  const pk = ruleOf('.set-row.is-picked'), nb = ruleOf('.nb-row.is-picked');
  const val = s => (s.match(/background:([^;}]+)/) || [])[1] || null;
  row('T23-04', '多选行底色 ≡ T12-06 行级选中（同值）', val(nb), val(pk),
    val(pk) && val(nb) && val(pk) === val(nb) ? '通过' : '不通过', '两处选中态共用同一个令牌，改一处必须改另一处');

  /* 口径②③的机器可查部分：就地动作行（.is-danger）的样片里不许出现箭头 */
  const badRows = galleryText.split('\n').filter(l => l.includes('set-row is-danger') && l.includes('glyph-chevron'));
  row('T23-02', '就地动作行样片不带箭头（口径③）', '0 处', badRows.length ? badRows.length + ' 行带箭头' : '0 处',
    badRows.length ? '不通过' : '通过', '箭头承诺"还有内容"，确认框不是内容');
})();

/* ========== 4c-6) T24 菜单（v1.20 · 自建：查「件在 + 值合体系 + 锚点/动效不回退 + 样片」） ========== */
(function menuFamily() {
  const n = stripComments(componentsText).replace(/\s+/g, ' ');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ruleOf = (sel) => {
    /* 必须从规则起点匹配：`ruleOf('.menu')` 不能抓到 `.menu-layer.is-hidden .menu{…}` 的尾巴 */
    const m = n.match(new RegExp('(?:^|})\\s*' + esc(sel) + '\\s*(?:,[^{]+)?\\{([^}]*)\\}'));
    return m ? m[1] : '';
  };
  const keyframesOf = (name) => {
    const i = n.indexOf('@keyframes ' + name);
    if (i < 0) return '';
    let depth = 0, start = n.indexOf('{', i);
    for (let j = start; j < n.length; j++) {
      if (n[j] === '{') depth++;
      else if (n[j] === '}') { depth--; if (!depth) return n.slice(start + 1, j); }
    }
    return '';
  };
  const has = (s, ...needles) => needles.every(x => s.includes(x));

  const layer = ruleOf('.menu-layer');
  row('T24-01', '壳与点击层（fixed / inset 0 / topbar+1 / 圆角 / 投影 / 内距 6）',
    'fixed / 0 / calc / radius / shadow / 6px',
    (has(layer, 'position:fixed') ? 'fixed' : '非fixed') + ' / ' +
    (layer.includes('inset:0') ? '0' : '缺') + ' / ' +
    (layer.includes('z-index:calc(var(--z-topbar) + 1)') ? 'calc' : '缺') + ' / ' +
    (ruleOf('.menu').includes('border-radius:var(--radius-menu)') ? 'radius' : '缺') + ' / ' +
    (ruleOf('.menu').includes('box-shadow:var(--shadow-menu)') ? 'shadow' : '缺') + ' / ' +
    (ruleOf('.menu').includes('padding:6px') ? '6px' : '缺'),
    has(layer, 'position:fixed', 'inset:0', 'z-index:calc(var(--z-topbar) + 1)') &&
    has(ruleOf('.menu'), 'border-radius:var(--radius-menu)', 'box-shadow:var(--shadow-menu)', 'padding:6px') ? '通过' : '不通过',
    '菜单的层级必须高于顶栏；壳值全部走令牌');

  const item = ruleOf('.menu-item');
  const checked = ruleOf('.menu-item.is-checked');
  const danger = ruleOf('.menu-item.is-danger');
  const disabled = ruleOf('.menu-item.is-disabled');
  row('T24-02', '菜单行（44 / 15·600 / radius 14 / 勾槽 20 / 危险 / 禁用）',
    '44 / 15 / 600 / 14 / 20',
    (item.includes('min-height:44px') ? '44' : '缺') + ' / ' +
    (item.includes('font-size:var(--fs-body-15)') ? '15' : '缺') + ' / ' +
    (item.includes('font-weight:600') ? '600' : '缺') + ' / ' +
    (item.includes('border-radius:var(--radius-ctrl)') ? '14' : '缺') + ' / ' +
    (ruleOf('.menu-check').includes('width:20px') ? '20' : '缺'),
    has(item, 'min-height:44px', 'font-size:var(--fs-body-15)', 'font-weight:600', 'border-radius:var(--radius-ctrl)') &&
    has(ruleOf('.menu-check'), 'width:20px', 'flex:0 0 20px') &&
    checked.includes('color:var(--brand-ink)') && danger.includes('color:var(--danger)') &&
    disabled.includes('opacity:.4') ? '通过' : '不通过',
    '行几何与状态色只从既有体系取；勾槽常驻防横跳');

  const group = ruleOf('.menu-group-label');
  const sep = ruleOf('.menu-sep');
  row('T24-03', '分组标题 / 分隔线（12·650 / --border-weak）',
    '12 / 650 / --border-weak',
    (group.includes('font-size:var(--fs-small-12)') ? '12' : '缺') + ' / ' +
    (group.includes('font-weight:650') ? '650' : '缺') + ' / ' +
    (sep.includes('background:var(--border-weak)') ? '--border-weak' : '缺'),
    has(group, 'font-size:var(--fs-small-12)', 'font-weight:650') &&
    sep.includes('background:var(--border-weak)') ? '通过' : '不通过',
    '只分隔动作组，不给每一行画边框');

  const iconOpen = ruleOf('.icon-btn.menu-trigger.is-open');
  const bnavOpen = ruleOf('.bnav .cell.menu-trigger.is-open');
  row('T24-04', '触发器打开态（圆钮 brand-tint / 底栏中性 press）',
    'brand-tint / --press',
    (iconOpen.includes('background:var(--brand-tint)') ? 'brand-tint' : '缺') + ' / ' +
    (bnavOpen.includes('background:var(--press)') ? '--press' : '缺'),
    iconOpen.includes('background:var(--brand-tint)') && bnavOpen.includes('background:var(--press)') ? '通过' : '不通过',
    '底栏品牌字已给当前 tab；打开态不能再蓝第二次');

  const dots = ruleOf('.menu-dots');
  const dotsOpen = ruleOf('.menu-dots.menu-trigger.is-open');
  const inGallery = has(galleryText, 'menu-dots', 'menu-text-trigger', 'glyph-more', 'menu-item', 'menu-sep');
  row('T24-05', '正文裸三点（44 热区 / 无圆底 / 打开转 brand / T18-09 样片）',
    '44 / transparent / brand / 有',
    (dots.includes('min-width:44px') && dots.includes('min-height:44px') ? '44' : '缺') + ' / ' +
    (dots.includes('background:transparent') ? 'transparent' : '缺') + ' / ' +
    (dotsOpen.includes('color:var(--brand-ink)') ? 'brand' : '缺') + ' / ' +
    (inGallery ? '有' : '缺'),
    has(dots, 'min-width:44px', 'min-height:44px', 'background:transparent') &&
    dotsOpen.includes('color:var(--brand-ink)') && inGallery ? '通过' : '不通过',
    '正文不再套 42 圆钮；裸三点必须保留 44 热区');

  const textTrig = ruleOf('.menu-text-trigger');
  row('T24-06', '正文文字触发器（14·650 / brand / 无底 / T18-05 样片）',
    '14 / 650 / brand / none',
    (textTrig.includes('font-size:var(--fs-body-14)') ? '14' : '缺') + ' / ' +
    (textTrig.includes('font-weight:650') ? '650' : '缺') + ' / ' +
    (textTrig.includes('color:var(--brand-ink)') ? 'brand' : '缺') + ' / ' +
    (textTrig.includes('background:none') ? 'none' : '缺'),
    has(textTrig, 'font-size:var(--fs-body-14)', 'font-weight:650', 'color:var(--brand-ink)', 'background:none') &&
    galleryText.includes('menu-text-trigger') && galleryText.includes('glyph-caret-down') ? '通过' : '不通过',
    '资产暂无筛选/排序图标；文字 + T18-05 替代，不临时画图标');

  const inSoft = keyframesOf('menu-in-soft');
  const out = keyframesOf('menu-out');
  const fade = keyframesOf('menu-fade-out');
  const closeRule = ruleOf('.menu-layer.is-closing .menu');
  row('T24-07', '动效（只缩不位移 / 关闭一段连续 + 透明度延后 / 令牌在位）',
    '200 / 180 / 1.012 / .92 / 35%',
    (inSoft.includes('58%') && inSoft.includes('scale(1.012)') ? '1.012' : '缺') + ' / ' +
    (out.includes('scale(.92)') ? '.92' : '缺') + ' / ' +
    (fade.includes('35%') ? '35%' : '缺') + ' / ' +
    (closeRule.includes('var(--dur-menu-out)') && closeRule.includes('var(--ease-menu-close)') ? 'vars' : '缺'),
    has(inSoft, '58%', 'scale(1.012)') && !inSoft.includes('translateY') &&
    out.includes('scale(.92)') && !out.includes('opacity') &&
    has(fade, '35%', 'opacity:1', 'opacity:0') &&
    has(closeRule, 'menu-fade-out', 'var(--dur-menu-out)', 'var(--ease-menu-close)') &&
    has(tokensText, '--radius-menu: 20px', '--shadow-menu:', '--dur-menu-in: 200ms', '--dur-menu-out: 180ms', '--ease-menu-close:') ? '通过' : '不通过',
    '缩放拆两段会在接缝顿挫；位移会让锚点那侧的边也动');
})();

/* ========== 4c-4) T10-01 壳别名（.sheet-* ≡ .station-picker-*） ========== */
/* 两套名写在同一规则里时，声明本来就是一份（解析器按逗号拆开、共用同一 decls）；
   这条断言守的是「将来别有人把它们拆成两条规则各写一份值」—— 拆了就从这里红出来。 */
(function sheetAlias() {
  const pairs = [
    ['.sheet-mask', '.station-picker-mask', ['position', 'background', 'align-items']],
    ['.sheet-panel', '.station-picker-panel', ['height', 'background', 'border-radius']]
  ];
  pairs.forEach(([a, b, props]) => {
    const diff = props.filter(p => {
      const va = findDecl(rtgo, 'css', a, p, 'last');
      const vb = findDecl(rtgo, 'css', b, p, 'last');
      return va == null || vb == null || norm(va) !== norm(vb);
    });
    row(a + ' ≡ ' + b,
      '壳别名两套名取同一份声明（' + props.join('/') + '）', '一致',
      diff.length ? ('不一致：' + diff.join('/')) : '一致',
      diff.length ? '不通过' : '通过',
      'v1.13 起 .sheet-* 为正式名，旧名共存；拆成两条规则就会漂');
  });
})();

/* ========== 4d) M2 手册覆盖：件号表 ↔ 参考文档 双向（防文档腐烂 / 防造 ID） ========== */
(function manualCoverage() {
  // 展开简写：T06-01/02、T02-01~07、T03-01/02/06 → 全量 ID（与 gallery 索引同一口径）
  const expandIds = t => {
    const out = new Set();
    /* 带字母后缀的件号（T03-02b / T10-06b / T12-06b）必须一起认：
       早先的正则 `\\bT\\d{2}-\\d{2}\\b` 在「T10-06b」里匹配不到（b 是词字符，没有词边界），
       于是这些行从来没人检查覆盖 —— 2026-11-07 补上。 */
    const full = t.match(/\bT\d{2}-\d{2}[a-z]?\b/g) || [];
    full.forEach(x => out.add(x));
    (t.match(/\bT(\d{2})-((?:\d{2}\/)+\d{2})\b/g) || []).forEach(seg => {
      const m = seg.match(/T(\d{2})-((?:\d{2}\/)+\d{2})/);
      m[2].split('/').forEach(p => out.add('T' + m[1] + '-' + p));
    });
    (t.match(/\bT(\d{2})-(\d{2})~(\d{2})\b/g) || []).forEach(seg => {
      const m = seg.match(/T(\d{2})-(\d{2})~(\d{2})/);
      for (let i = +m[2]; i <= +m[3]; i++) out.add('T' + m[1] + '-' + String(i).padStart(2, '0'));
    });
    return out;
  };
  const idsOf = expandIds;
  const table = idsOf(fs.readFileSync(path.join(HERE, '..', '件号表.md'), 'utf8'));
  const manual = idsOf(fs.readFileSync(path.join(HERE, '..', 'docs', '组件手册.md'), 'utf8'));
  const tokensDoc = idsOf(fs.readFileSync(path.join(HERE, '..', 'docs', '令牌口径.md'), 'utf8'));
  const hostDoc = idsOf(fs.readFileSync(path.join(HERE, '..', 'docs', '宿主适配.md'), 'utf8'));
  // 正向：每个件号 必须有参考文档（T01/T02/T16→令牌口径；T15→宿主适配；其余→组件手册）
  const missing = [...table].filter(id => {
    const sec = id.slice(1, 3);
    const doc = (sec === '01' || sec === '02' || sec === '16') ? tokensDoc : (sec === '15') ? hostDoc : manual;
    return !doc.has(id);
  }).sort();
  row('M2-覆盖', '件号表每个 ID 都有参考文档', '0', missing.length ? missing.join(', ') : '0', missing.length ? '未做' : '通过', missing.length ? '缺：' + missing.join(', ') : '组件手册 T03~T14 / 令牌口径 T01-02·T16 / 宿主适配 T15');
  // 反向：文档不得造 ID（引用了件号表不存在的编号）
  const bogus = [...manual].filter(id => !table.has(id)).sort();
  row('M2-造ID', '手册引用的 ID 必须在件号表存在', '0', bogus.length ? bogus.join(', ') : '0', bogus.length ? '不通过' : '通过');
  // gallery 入口：手册可从 gallery 到达（顶栏链接）
  const linked = galleryText.includes('docs/组件手册.md');
  row('M2-入口', 'gallery 顶栏有「组件手册」入口', '有', linked ? '有' : '缺', linked ? '通过' : '不通过');
  // gallery ID 索引：索引容器与生成器在位（索引内容运行时生成，静态查容器+解析器）
  const idxOk = galleryText.includes('id="gIndex"') && galleryText.includes('buildIndex');
  row('M2-索引', 'gallery ID 索引区（自动生成）在位', '有', idxOk ? '有' : '缺', idxOk ? '通过' : '不通过');
})();

/* ========== 5) gallery 接线（孤儿=0 / 死控件=0） ========== */
(function wiring() {
  const used = new Set();
  const push = c => c.split(/\s+/).forEach(x => x && used.add(x));
  // 用捕获组取值，别用 slice(固定偏移)：`data-hover-class="` 是 18 个字符，
  // 早先写的 slice(17,-1) 少切一位，类名会带着开头的引号 —— 于是这十几个档
  // 一直被当成"未定义"。孤儿检查只有一个方向所以没暴露，反向检查一上就现形。
  [...galleryText.matchAll(/class="([^"]+)"/g)].forEach(m => push(m[1]));
  [...galleryText.matchAll(/data-hover-class="([^"]+)"/g)].forEach(m => push(m[1]));
  // JS 接线（classList.add/remove/toggle('…') 同样算接线：演示代码路径真实触达）
  [...galleryText.matchAll(/class(?:List)?\.(?:add|remove|toggle)\(([^)]*)\)/g)].forEach(m =>
    [...m[1].matchAll(/['"]([\w-]+)['"]/g)].forEach(q => used.add(q[1])));
  const defined = new Set();
  rtgo.css.rules.concat(rtgo.css.media.flatMap(m => m.rules)).forEach(r =>
    (r.sel.match(/\.([a-zA-Z_][\w-]*)/g) || []).forEach(c => defined.add(c.slice(1))));
  /* 别名组（2026-11-06）：同一声明块里的多个「纯单类」选择器互为别名
     （如 .sheet-mask,.station-picker-mask）——值是一份，接线也是同一条。
     只要组里有一个接到样片上，其余都不算孤儿；否则每加一个别名就要在 gallery 补一份重复样片。 */
  const dgroups = new Map();
  rtgo.css.rules.concat(rtgo.css.media.flatMap(m => m.rules)).forEach(r => {
    if (!dgroups.has(r.decls)) dgroups.set(r.decls, []);
    dgroups.get(r.decls).push(r.sel);
  });
  dgroups.forEach(sels => {
    const singles = sels.map(x => (x.match(/^\.([a-zA-Z_][\w-]*)$/) || [])[1]).filter(Boolean);
    if (singles.length !== sels.length || singles.length < 2) return;   // 不是纯别名组
    if (!singles.some(c => used.has(c))) return;
    singles.forEach(c => used.add(c));
  });

  // 件号表已记录的死选择器（W-01）：保留为级联安全，不要求接线
  /* 保留但不再演示的类：
     - mode-arrow（W-01 死选择器）
     - picker-hidden / picker-closing：站选器旧状态类，v1.13 壳改名后样板改用 .is-hidden/.is-closing；
       旧类与 .station-picker-mask 配对，保留给既有宿主，不要求再接演示。 */
  const allow = new Set(['mode-arrow', 'picker-hidden', 'picker-closing']);
  const orphans = [...defined].filter(c => !used.has(c) && !allow.has(c)).sort();
  row('接线·孤儿', '资产类在 gallery 零引用（写好了没接线）', '0', orphans.length ? orphans.join(', ') : '0', orphans.length ? '不通过' : '通过', orphans.join(', '));
  const tiers = new Set(['press', 'press-scale', 'press-flat', 'expand-hover', 'station-picker-close-hover', 'station-nav-hover', 'dtp-press-round', 'dtp-press-scale', 'dtp-press-flat', 'snp-press']);
  const dead = [...(galleryText.matchAll(/data-hover-class="([^"]+)"/g))].map(m => m[1]).filter(h => !tiers.has(h));
  row('接线·死控件', 'data-hover-class 挂了不存在的档', '0', dead.length ? dead.join(', ') : '0', dead.length ? '不通过' : '通过');

  /* 反向：gallery 挂的类必须在资产或 gallery 内联样式里有定义。
     挂一个不存在的类名**不会报错**，只是没有样式 —— 样片看起来"本来就这样"，
     实际是没接上。2026-11-02 外部测试报告的 P3 就是这一类（.p-text / .expand-btn-rot）。 */
  const inlineCss = (galleryText.match(/<style>[\s\S]*?<\/style>/) || [''])[0].replace(/\/\*[\s\S]*?\*\//g, '');
  const declared = new Set(defined);
  [...inlineCss.matchAll(/\.([a-zA-Z_][\w-]*)/g)].forEach(m => declared.add(m[1]));
  const allowUndef = new Set(['theme-', 'mark-tone-']);   // 运行时拼接的前缀，静态只看得到前缀
  /* 样板间（showcase/）：同一套反向检查。样板间是给外部照抄的，类名写错同样静默失效；
     它自己的外壳类（showcase.css 里定义的）算已声明，不算资产件。
     源码里的 class 常由字符串拼接：先剔除模板插值、展开三元里的字面量、抹掉变量名，再取类名。 */
  const showcaseDir = path.join(HERE, '..', 'showcase');
  const showcaseFiles = ['index.html', 'app.js', 'data.js', 'showcase.css', '../rtgo.js'];
  const showcaseMissing = showcaseFiles.filter(f => !fs.existsSync(path.join(showcaseDir, f)));
  const showcaseUsed = new Set();
  showcaseFiles.forEach(f => {
    const p = path.join(showcaseDir, f);
    if (!fs.existsSync(p)) return;
    const t = fs.readFileSync(p, 'utf8');
    if (f.endsWith('.css')) {
      [...t.matchAll(/\.([a-zA-Z_][\w-]*)/g)].forEach(m => declared.add(m[1]));
      return;
    }
    let flat = t.replace(/\$\{[^}]*\}/g, ' ');
    flat = flat.replace(/\(\s*[^()]*\?([^()]*)\)/g, (m, alts) => {
      const out = [];
      alts.replace(/'([^']*)'/g, (_, s) => out.push(s));
      return " '" + out.join(' ') + "' ";
    });
    flat = flat.replace(/\+\s*[A-Za-z_$][\w.$\[\]]*\s*\+/g, ' + ');
    [...flat.matchAll(/class="([^"]+)"/g)].forEach(m =>
      m[1].replace(/'/g, ' ').split(/\s+/).forEach(c => { if (/^[a-zA-Z_][\w-]*$/.test(c)) showcaseUsed.add(c); }));
    [...t.matchAll(/class(?:List)?\.(?:add|remove|toggle)\(['"]([\w-]+)['"]/g)].forEach(m => showcaseUsed.add(m[1]));
    [...t.matchAll(/cls:\s*'([\w-]+)'/g)].forEach(m => showcaseUsed.add(m[1]));
  });
  /* 整页模板：同样纳入反向空类检查；tpl-demo.css 里的类计入 declared，模板 HTML / 共用脚本里的类计入 used */
  const templatesDir = path.join(HERE, '..', 'templates');
  const templateFiles = ['list.html', 'detail.html', 'form.html', 'settings.html', 'status.html', 'tpl-demo.css', 'tpl-demo.js'];
  const tplMissing = templateFiles.filter(f => !fs.existsSync(path.join(templatesDir, f)));
  templateFiles.forEach(f => {
    const p = path.join(templatesDir, f);
    if (!fs.existsSync(p)) return;
    const t = fs.readFileSync(p, 'utf8');
    if (f.endsWith('.css')) {
      [...t.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-zA-Z_][\w-]*)/g)].forEach(m => declared.add(m[1]));
      return;
    }
    if (f.endsWith('.js')) {
      [...t.matchAll(/classList\.(?:add|remove|toggle)\(\s*['"]([\w-]+)['"]/g)].forEach(m => showcaseUsed.add(m[1]));
      [...t.matchAll(/replace\(\s*['"]([\w-]+)['"]\s*,\s*['"]([\w-]+)['"]\s*\)/g)].forEach(m => { showcaseUsed.add(m[1]); showcaseUsed.add(m[2]); });
      return;
    }
    [...t.matchAll(/class="([^"]+)"/g)].forEach(m =>
      m[1].split(/\s+/).forEach(c => { if (/^[a-zA-Z_][\w-]*$/.test(c)) showcaseUsed.add(c); }));
  });
  const undef = [...new Set([...used, ...showcaseUsed])].filter(c => !declared.has(c) && !allowUndef.has(c)).sort();
  const missingHostFiles = showcaseMissing.concat(tplMissing);
  const undefNote = [undef.length ? undef.join(', ') : '0', missingHostFiles.length ? '缺文件:' + missingHostFiles.join(',') : ''].filter(Boolean).join(' · ');
  row('接线·空类', 'gallery / 样板间 / 整页模板 挂的类都有样式定义（拼错/不存在的类不会报错，只会没样式）',
    '0', undefNote, undef.length || missingHostFiles.length ? '不通过' : '通过');
})();

/* ========== 4f) 打包产物：min 在位 / 可复现 / 体积 / package.json / exports / 零依赖 ========== */
(function packagingLayer() {
  const crypto = require('crypto');
  const zlib = require('zlib');
  const ROOT = path.join(HERE, '..');
  const entries = [
    { src: 'rtgo-slate.css', out: 'rtgo.min.css', kind: 'css', limit: 34000 },
    { src: 'rtgo.js', out: 'rtgo.min.js', kind: 'js', limit: 15000 }
  ];
  const readIf = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  const codeOnly = (text, kind) => kind === 'css'
    ? text.replace(/\/\*[\s\S]*?\*\//g, '')
    : text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, '');
  const fpOf = (text, kind) => crypto.createHash('sha256').update(codeOnly(text, kind), 'utf8').digest('hex').slice(0, 12);

  const minState = entries.map(t => {
    const srcPath = path.join(ROOT, t.src);
    const outPath = path.join(ROOT, t.out);
    const src = readIf(srcPath);
    const out = readIf(outPath);
    return Object.assign({}, t, { srcPath, outPath, srcText: src, outText: out });
  });

  const headerErrors = [];
  minState.forEach(t => {
    const prefix = `/* 生成物：由 check/minify.js 从 ${t.src} 生成，勿手改`;
    if (t.outText == null) headerErrors.push(t.out + ' 缺失');
    else if (!t.outText.startsWith(prefix)) headerErrors.push(t.out + ' 头部不是生成物标记');
    else if (!t.srcText) headerErrors.push(t.src + ' 缺失');
    else if (!t.outText.includes('源指纹 ' + fpOf(t.srcText, t.kind))) headerErrors.push(t.out + ' 源指纹不符');
  });
  row('打包·min在位', 'rtgo.min.css / rtgo.min.js 在位，带「生成物」头部且源指纹与当前源一致',
    '2 个生成物 + 生成物头部 + 源指纹',
    headerErrors.length ? headerErrors.join(' ; ') :
      minState.map(t => `${t.out} ${Buffer.byteLength(t.outText, 'utf8')} B`).join(' · '),
    headerErrors.length ? '不通过' : '通过');

  let minifyMod = null;
  const minifyPath = path.join(HERE, 'minify.js');
  try { if (fs.existsSync(minifyPath)) minifyMod = require(minifyPath); } catch (e) { minifyMod = null; }
  const reproErrors = [];
  if (minifyMod) {
    try { minifyMod.selfTest(); } catch (e) { reproErrors.push('边界自测：' + e.message); }
    minState.forEach(t => {
      if (!t.srcText || t.outText == null) { reproErrors.push(t.out + ' 缺文件，无法复算'); return; }
      try { if (minifyMod.buildOne(t) !== t.outText) reproErrors.push(t.out + ' 与重算不一致'); }
      catch (e) { reproErrors.push(t.out + ' 重算异常：' + e.message); }
    });
  }
  row('打包·可复现', '压缩产物可复算：真源仓重跑压缩逐字一致；发布版无压缩脚本时校验源指纹',
    '重跑逐字一致 / 源指纹一致',
    reproErrors.length ? reproErrors.join(' ; ') :
      (minifyMod ? '重跑逐字一致 · 边界自测✓ · 源指纹 ' + minState.map(t => fpOf(t.srcText, t.kind)).join(' / ')
                 : '源指纹一致（发布版不含压缩脚本） ' + minState.map(t => fpOf(t.srcText, t.kind)).join(' / ')),
    reproErrors.length || headerErrors.length ? '不通过' : '通过');

  const sizeErrors = [];
  const sizeNotes = [];
  minState.forEach(t => {
    if (t.outText == null) { sizeErrors.push(t.out + ' 缺失'); return; }
    const raw = Buffer.byteLength(t.outText, 'utf8');
    const gz = zlib.gzipSync(Buffer.from(t.outText, 'utf8'), { level: 9 }).length;
    if (gz > t.limit) sizeErrors.push(`${t.out} gzip ${gz} B > ${t.limit} B`);
    sizeNotes.push(`${t.kind.toUpperCase()} ${raw} B → gzip ${gz} B（≤${t.limit.toLocaleString('en-US')} B）`);
  });
  row('打包·体积', 'min+gzip 预算：默认入口 CSS ≤34,000 B，运行时 JS ≤15,000 B',
    'CSS ≤34,000 B · JS ≤15,000 B',
    sizeErrors.length ? sizeErrors.join(' ; ') : sizeNotes.join(' · '),
    sizeErrors.length ? '不通过' : '通过');

  const pkgPath = path.join(ROOT, 'package.json');
  const verPath = path.join(ROOT, 'VERSION');
  const pkgRaw = readIf(pkgPath);
  let pkg = null, pkgParseErr = '';
  if (!pkgRaw) pkgParseErr = 'package.json 缺失';
  else { try { pkg = JSON.parse(pkgRaw); } catch (e) { pkgParseErr = 'package.json 非法 JSON：' + e.message; } }
  const hasPubVersion = fs.existsSync(verPath);
  const pubVer = hasPubVersion ? fs.readFileSync(verPath, 'utf8').trim() : '';
  const pkgErrors = [];
  if (pkgParseErr) pkgErrors.push(pkgParseErr);
  else {
    ['name', 'version', 'description', 'license', 'main', 'exports', 'files', 'sideEffects'].forEach(k => {
      const v = pkg[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) pkgErrors.push('缺字段 ' + k);
    });
    if (pkg.name !== 'rtgo-slate') pkgErrors.push('name=' + pkg.name);
    if (hasPubVersion) {
      if (pkg.version !== pubVer) pkgErrors.push(`version ${pkg.version} ≠ VERSION ${pubVer}`);
    } else if (pkg.version !== '0.0.0') {
      pkgErrors.push('真源 version 应为占位 0.0.0，实际 ' + pkg.version);
    }
  }
  row('打包·package', 'package.json 字段齐全；发布版 version === VERSION，真源版为占位 0.0.0',
    'name/version/description/license/main/exports/files/sideEffects',
    pkgErrors.length ? pkgErrors.join(' ; ') :
      `字段齐 · version ${pkg.version}${hasPubVersion ? ' = VERSION' : '（源占位）'}`,
    pkgErrors.length ? '不通过' : '通过');

  const expErrors = [];
  let expChecked = 0;
  if (pkg && typeof pkg === 'object') {
    const targets = [['main', pkg.main]].concat(Object.entries(pkg.exports || {}));
    targets.forEach(([k, t]) => {
      if (typeof t !== 'string') { expErrors.push(k + ' 目标不是字符串'); return; }
      if (k !== 'main' && !t.startsWith('./')) { expErrors.push(k + ' 目标须以 ./ 开头'); return; }
      const rel = t.startsWith('./') ? t.slice(2) : t;
      expChecked++;
      if (rel.includes('*')) {
        const dir = rel.split('*')[0].replace(/\/$/, '');
        const dirPath = path.join(ROOT, dir);
        const files = fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory()
          ? fs.readdirSync(dirPath).filter(f => !f.startsWith('.')) : [];
        if (!files.length) expErrors.push(k + ' 通配目录无文件：' + t);
      } else if (!fs.existsSync(path.join(ROOT, rel))) {
        expErrors.push(k + ' 目标不存在：' + t);
      }
    });
  } else expErrors.push('package.json 不可用');
  row('打包·exports目标', 'main 与 exports 的每个目标文件在包内存在（通配目录非空）',
    '全部目标在位',
    expErrors.length ? expErrors.join(' ; ') : `${expChecked} 个目标在位`,
    expErrors.length ? '不通过' : '通过');

  const depErrors = [];
  if (!pkg) depErrors.push('package.json 不可用');
  else {
    ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].forEach(k => {
      if (Object.prototype.hasOwnProperty.call(pkg, k)) depErrors.push('出现 ' + k);
    });
  }
  const minJs = minState.find(t => t.kind === 'js');
  const minCss = minState.find(t => t.kind === 'css');
  if (minJs && minJs.outText != null && /\brequire\s*\(|(^|[^.\w])import\s*[('"]/.test(minJs.outText)) depErrors.push('rtgo.min.js 含 import/require');
  if (minCss && minCss.outText != null && /@import\b/.test(minCss.outText)) depErrors.push('rtgo.min.css 含 @import');
  row('打包·零依赖', 'package.json 无依赖字段；压缩运行时无 import/require；压缩样式无 @import',
    'dependencies 0 · 产物零依赖',
    depErrors.length ? depErrors.join(' ; ') : 'dependencies 0 · min.js 无 import/require · min.css 无 @import',
    depErrors.length ? '不通过' : '通过');
})();

/* ========== 4g) v1.43 新增：T26-01 轻提示 / 异步四态模式 / T25-04 不确定加载环（自建自洽断言） ========== */
(function selfBuiltFeedbackLayer() {
  const cleanCss = stripComments(componentsText).replace(/\s+/g, '');
  const ruleBlk = (sel) => {
    const ns = norm(sel);
    const i = cleanCss.indexOf(ns);
    return i < 0 ? '' : cleanCss.slice(i, cleanCss.indexOf('}', i) + 1);
  };
  const figOf = (marker) => {
    const m = galleryText.indexOf(marker);
    if (m < 0) return '';
    const s = galleryText.lastIndexOf('<figure', m);
    const e = galleryText.indexOf('</figure>', m);
    return s >= 0 && e > m ? galleryText.slice(s, e + 9) : '';
  };
  const hasAll = (text, list) => list.every(s => text.includes(s));
  const countOf = (text, needle) => text.split(needle).length - 1;

  /* T26-01 轻提示（5 条） */
  const toastBase = ruleBlk('.toast{');
  row('T26-01', '.toast 基础块含 pointer-events:none 与 z-index:calc(var(--z-topbar) + 2)', 'pointer-events:none · z-index 算术', (toastBase.includes('pointer-events:none') && toastBase.includes('z-index:calc(var(--z-topbar)+2)')) ? '齐' : '缺', (toastBase && toastBase.includes('pointer-events:none') && toastBase.includes('z-index:calc(var(--z-topbar)+2)')) ? '通过' : '不通过', '不挡点击；层级高于菜单层 calc(var(--z-topbar)+1)');
  const toastTokens = ['background:var(--card)', 'color:var(--text)', 'border:1pxsolidvar(--border)', 'border-radius:var(--radius-inner)', 'box-shadow:var(--shadow-menu)', 'animation:toast-invar(--dur-fade)'];
  const toastTokOk = !!toastBase && hasAll(toastBase, toastTokens) && !toastBase.includes('#');
  row('T26-01', '.toast 基础块消费既有令牌且无裸色值 #', '6 项声明齐 · # 0 处', toastTokOk ? '齐 · 0 处 #' : (toastBase || '无此规则'), toastTokOk ? '通过' : '不通过');
  const toastLeave = ruleBlk('.toast.is-leaving{');
  const toastEmpty = ruleBlk('.toast:empty{');
  const kfInN = countOf(cleanCss, '@keyframestoast-in{'), kfOutN = countOf(cleanCss, '@keyframestoast-out{');
  const toastAnimOk = kfInN === 1 && kfOutN === 1 &&
    toastLeave.includes('animation:toast-outvar(--dur-fade)') && toastEmpty.includes('display:none') &&
    !cleanCss.includes('.toast::before') && !cleanCss.includes('.toast:before');
  const toastAnimGot = 'toast-in:' + kfInN + '/toast-out:' + kfOutN + ' leave=' + (toastLeave.includes('animation:toast-outvar(--dur-fade)') ? 1 : 0) + ' empty=' + (toastEmpty.includes('display:none') ? 1 : 0) + ' before=' + (cleanCss.includes('.toast::before') || cleanCss.includes('.toast:before') ? 1 : 0);
  row('T26-01', 'toast-in / toast-out 关键帧各 1 处，is-leaving / :empty 规则在位且无 ::before 装饰', '各 1 处 · 无 ::before', toastAnimOk ? '符合（' + toastAnimGot + '）' : toastAnimGot, toastAnimOk ? '通过' : '不通过');
  const toastFig = figOf('<span class="g-id">T26-01</span>');
  const toastFigOk = hasAll(toastFig, ['>T26-01<', 'class="toast"', 'role="status"', 'aria-live="polite"']);
  row('T26-01', 'gallery 有 T26-01 样片且含 .toast 与 role=status / aria-live=polite', '样片与 4 串齐', toastFigOk ? '齐' : '缺', toastFigOk ? '通过' : '不通过');
  const rtText = fs.readFileSync(path.join(path.dirname(COMPONENTS), 'rtgo.js'), 'utf8');
  const sb = { document: {} }; sb.window = sb;
  let rtApi = null;
  try { require('vm').runInNewContext(rtText, sb, { timeout: 1000 }); rtApi = sb.RTGo && sb.RTGo.toast; } catch (e) { rtApi = null; }
  const rtOk = !!rtApi && ['init', 'show', 'hide'].every(m => typeof rtApi[m] === 'function') && rtText.includes('data-rtgo-toast');
  row('T26-01', '沙箱加载 rtgo.js 后 RTGo.toast.init/show/hide 均为函数且含 data-rtgo-toast', '3 个函数 + 属性标记', rtOk ? '齐' : '缺', rtOk ? '通过' : '不通过');

  /* 异步四态模式（版式参考 · 不占件号，5 条） */
  const a2Fig = figOf('data-async-state="loading|error|login|empty|ready"');
  const a2States = ['loading', 'error', 'login', 'empty', 'ready'];
  const a2StateMiss = a2States.filter(s => countOf(a2Fig, 'data-async-state="' + s + '"') < 1);
  row('异步四态-模式', '版式样片含 loading/error/login/empty/ready 五段 data-async-state', '5 个取值各 ≥1', a2Fig ? (a2StateMiss.length ? '缺:' + a2StateMiss.join(',') : '5 段齐') : '无样片', (a2Fig && !a2StateMiss.length) ? '通过' : '不通过');
  const a2Load = (a2Fig.match(/<section data-async-state="loading"[\s\S]*?<\/section>/) || [''])[0];
  const a2LoadOk = a2Load.includes('aria-busy="true"') && a2Load.includes('aria-hidden="true"');
  row('异步四态-模式', 'loading 段根含 aria-busy="true" 且骨架容器含 aria-hidden="true"', '两串同段在位', a2LoadOk ? '齐' : '缺', a2LoadOk ? '通过' : '不通过');
  const secOf = (st) => (a2Fig.match(new RegExp('<section data-async-state="' + st + '"[\\s\\S]*?</section>')) || [''])[0];
  const eS = secOf('error'), lS = secOf('login'), mS = secOf('empty');
  const a2CardOk = [eS, lS, mS].every(s => s.includes('role="status"') && s.includes('class="state-card"')) &&
    eS.includes('data-async-retry') && eS.includes('<button class="state-btn"') &&
    lS.includes('data-async-login') && lS.includes('<button class="state-btn"');
  row('异步四态-模式', 'error/login/empty 三段含 role=status 与 state-card，error/login 含原生 state-btn 与动作属性', '三卡 + 两钮属性齐', a2CardOk ? '齐' : '缺', a2CardOk ? '通过' : '不通过');
  const a2Copy = ['加载失败', '重新加载', '登录后使用', '去登录', '暂无内容'];
  const a2CopyMiss = a2Copy.filter(s => !a2Fig.includes(s));
  row('异步四态-模式', '版式样片含 5 条固定文案', a2Copy.join('/'), a2CopyMiss.length ? '缺:' + a2CopyMiss.join(',') : '5 条齐', (a2Fig && !a2CopyMiss.length) ? '通过' : '不通过');
  const a2CssHits = (cleanCss.match(/\.async/g) || []).length;
  const a2NoNewCls = a2CssHits === 0 && !/class="async-/.test(a2Fig);
  row('异步四态-模式', '资产 CSS 中 .async 命中 0 且版式样片无 async- 前缀类', '0 命中', a2CssHits + ' 处 CSS 命中', a2NoNewCls ? '通过' : '不通过');

  /* T25-04 不确定加载环（5 条） */
  const lrBase = ruleBlk('.load-ring{');
  const lrBaseOk = hasAll(lrBase, ['display:inline-block', 'flex:00auto', 'width:24px', 'height:24px', 'vertical-align:middle']);
  row('T25-04', '.load-ring 基础块含 inline-block / flex:0 0 auto / 24×24 / vertical-align:middle', '5 项声明齐', lrBaseOk ? '齐' : (lrBase || '无此规则'), lrBaseOk ? '通过' : '不通过');
  const lrSvg = ruleBlk('.load-ring svg{'), lrC1 = ruleBlk('.load-ring circle{'), lrC2 = ruleBlk('.load-ring circle+circle{');
  const lrRuleOk = hasAll(lrSvg, ['animation:load-ring-rotvar(--load-spin,1.5s)linearinfinite']) &&
    hasAll(lrC1, ['fill:none', 'stroke:var(--fill)', 'stroke-width:4', 'stroke-linecap:round']) &&
    hasAll(lrC2, ['stroke:var(--brand-ink)', 'stroke-dasharray:34,150', 'animation:load-ring-dashvar(--load-spin,1.5s)ease-in-outinfinite']);
  row('T25-04', 'svg 旋转、轨道圆 --fill、品牌弧圆头与 dash 动画声明齐全', '三规则 10 项声明齐', lrRuleOk ? '齐' : '缺', lrRuleOk ? '通过' : '不通过');
  const lrSeg = cleanCss.slice(cleanCss.indexOf('.load-ring{') < 0 ? 0 : cleanCss.indexOf('.load-ring{'));
  const lrRotN = countOf(cleanCss, '@keyframesload-ring-rot{'), lrDashN = countOf(cleanCss, '@keyframesload-ring-dash{');
  const loadBarSel = /(?:^|[{},])\.load-bar(?=[{:.,])/.test(cleanCss);
  const lrKfOk = lrRotN === 1 && lrDashN === 1 &&
    cleanCss.includes('@keyframesload-ring-rot{to{transform:rotate(1turn)}}') && lrSeg.includes('stroke-dasharray:90,150') && lrSeg.includes('stroke-dashoffset:-124') &&
    !lrSeg.includes('--p') && !loadBarSel;
  const lrKfGot = 'rot:' + lrRotN + '/dash:' + lrDashN + ' 90,150=' + (lrSeg.includes('stroke-dasharray:90,150') ? 1 : 0) + ' -124=' + (lrSeg.includes('stroke-dashoffset:-124') ? 1 : 0) + ' --p=' + (lrSeg.includes('--p') ? 1 : 0) + ' .load-bar选择器=' + (loadBarSel ? 1 : 0);
  row('T25-04', 'load-ring-rot / load-ring-dash 关键帧各 1 处且参数齐，段内无 --p、资产无 .load-bar', '各 1 处 · --p 0 · load-bar 0', lrKfOk ? '符合（' + lrKfGot + '）' : lrKfGot, lrKfOk ? '通过' : '不通过');
  const lrSm = ruleBlk('.load-ring.is-sm{'), lrSmC = ruleBlk('.load-ring.is-sm circle{');
  const lrSmOk = hasAll(lrSm, ['width:16px', 'height:16px']) && hasAll(lrSmC, ['stroke-width:4.5']);
  row('T25-04', '.load-ring.is-sm 为 16×16 且描边 stroke-width:4.5', '16px / 4.5', lrSmOk ? '符合' : '不符', lrSmOk ? '通过' : '不通过');
  const lrFig = figOf('id="spec-T25-04"');
  const lrFigStrOk = hasAll(lrFig, ['>T25-04<', 'class="load-ring"', 'load-ring is-sm', 'role="progressbar"', 'aria-label="正在加载"', 'aria-hidden="true"', 'viewBox="0 0 48 48"']) && !lrFig.includes('aria-valuenow');
  row('T25-04', 'gallery 有 T25-04 样片（多站位 + ARIA 齐）且样片内 aria-valuenow 为 0', '7 串齐 · aria-valuenow 0', lrFigStrOk ? '符合' : '不符', lrFigStrOk ? '通过' : '不通过');
})();

/* 通用件：T17-20 / T17-21 / T17-22 / T17-23 + 按钮在途模式（20 条静态断言） */
(function t17FamilyAssertions() {
  const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1').replace(/:\s+/g, ':').trim();
  const cssAll = '}' + clean(componentsText);
  const ruleBody = (sel) => {
    const needle = '}' + sel + '{';
    const i = cssAll.indexOf(needle);
    if (i < 0) return null;
    const e = cssAll.indexOf('}', i + needle.length);
    return e < 0 ? null : cssAll.slice(i + needle.length, e);
  };
  const hasRule = (sel, ...decls) => {
    const b = ruleBody(sel);
    return b !== null && decls.every(d => b.includes(d));
  };
  const segOf = (fromMark, toMark) => {
    const a = componentsText.indexOf(fromMark);
    const b = toMark ? componentsText.indexOf(toMark, a + fromMark.length) : -1;
    return a < 0 ? '' : clean(componentsText.slice(a, b < 0 ? componentsText.length : b));
  };
  const b1c = segOf('/* ===== T17-20 ', '/* ===== T17-21 ');
  const b2c = segOf('/* ===== T17-21 ', '/* ===== T17-22 ');
  const b3c = segOf('/* ===== T17-22 ', '/* ===== T17-23 ');
  const b8c = segOf('/* ===== T17-23 ', '/* 按钮在途模式');
  const patc = segOf('/* 按钮在途模式', '');
  const figByMarker = (marker) => {
    const i = galleryText.indexOf(marker);
    if (i < 0) return '';
    const s = galleryText.lastIndexOf('<figure', i);
    const e = galleryText.indexOf('</figure>', i);
    return s < 0 || e < 0 || e < i ? '' : galleryText.slice(s, e + 9);
  };
  const figOf = (domId) => figByMarker('id="' + domId + '"');
  const stripTags = (h) => h.replace(/<[^>]*>/g, '');
  const add = (id, item, master, ok) => row(id, item, master, ok ? '符合' : '不符', ok ? '通过' : '不通过');

  // T17-20 ×4
  add('T17-20', '作品行标题两行截断、可断词、可收缩', 'clamp2/anywhere/min-w0',
    hasRule('.work-row-title', '-webkit-line-clamp:2', 'overflow-wrap:anywhere', 'min-width:0'));
  add('T17-20', '作品行纵向排布、内距令牌与标签不缩', 'column/page-pad/flex:0 0 auto',
    hasRule('.work-row', 'flex-direction:column', 'padding:12px var(--page-pad)') && hasRule('.work-row .tag', 'flex:0 0 auto'));
  add('T17-20', '作品行透明底、按压档与焦点环在位', 'transparent/press/outline-offset',
    b1c.includes('.work-row{') && hasRule('.work-row', 'background:transparent') &&
    b1c.includes('.work-row.press-flat,.work-row:active{background:var(--press)}') &&
    hasRule('.work-row:focus-visible', 'outline-offset:-2px'));
  const f20 = figOf('spec-T17-20');
  const b20Parts = f20.split('</button>');
  add('T17-20', 'gallery T17-20 样片纯号登记且 button 无嵌套', 'T17-20/自建/无嵌套',
    f20 !== '' && f20.includes('<span class="g-id">T17-20</span>') && f20.includes('<span class="g-src">自建</span>') &&
    ['work-row-head', 'work-row-title', 'work-row-foot', 'work-row-author', 'work-row-time'].every(k => f20.includes(k)) &&
    (f20.match(/<button\b/g) || []).length >= 1 && b20Parts.every(p => (p.match(/<button\b/g) || []).length <= 1));

  // T17-21 ×4
  add('T17-21', '封面占位面占满基座并绑定既有令牌', 'fill/text-strong/inherit/100%',
    hasRule('.cover-ph', 'box-sizing:border-box', 'width:100%', 'height:100%', 'background:var(--fill)', 'color:var(--text-strong)', 'border-radius:inherit'));
  const phBodies = ['.cover-ph', '.cover-sm .cover-ph', '.detail-top .cover-sm .cover-ph'].map(sel => ruleBody(sel) || '');
  add('T17-21', '封面占位三档字号随容器且无固定像素宽高', '24/16/21 令牌字号 · 固定宽高0',
    phBodies[0].includes('font-size:var(--fs-title-24)') && phBodies[1].includes('font-size:var(--fs-strong-16)') &&
    phBodies[2].includes('font-size:var(--fs-title-21)') && phBodies.every(b => b !== '' && !/(?:^|;)(?:width|height):\d+px/.test(b) && !b.includes('aspect-ratio')));
  add('T17-21', '封面图像裁切与 .cover/.cover-sm 基座原样在位', 'object-fit:cover + 基座尺寸不变',
    hasRule('.cover-img', 'object-fit:cover') && hasRule('.cover', 'width:100%', 'aspect-ratio:3/4') && hasRule('.cover-sm', '46px', '62px'));
  const f21 = figOf('spec-T17-21');
  add('T17-21', 'gallery T17-21 样片登记且原 T17-17 参考样片未动', 'T17-21 样片齐 + T17-17 在',
    f21 !== '' && f21.includes('<span class="g-id">T17-21</span>') && f21.includes('<span class="g-src">自建</span>') &&
    f21.includes('cover-ph') && f21.includes('class="cover-img"') && figByMarker('<span class="g-id">T17-17（参考件·非核心）</span>').includes('picks'));

  // T17-22 ×4
  add('T17-22', 'T17-22 恰好 5 条规则且无 btn-secondary/虚线/aria-busy', '5 规则 · 0 覆写',
    b3c !== '' && (b3c.match(/\{/g) || []).length === 5 && !b3c.includes('.btn-secondary') && !b3c.includes('dashed') && !b3c.includes('aria-busy'));
  add('T17-22', 'T17-22 容器、主钮与胶囊基态声明齐全', 'flex/gap8/44高/灰胶囊',
    hasRule('.detail-actions', 'display:flex', 'flex-wrap:nowrap', 'align-items:center', 'gap:8px') &&
    hasRule('.detail-actions .btn-primary', 'min-width:0', 'padding:0 10px', 'font-size:var(--fs-body-14)', 'white-space:nowrap') &&
    hasRule('.detail-toggle', 'display:inline-flex', 'gap:5px', 'height:44px', 'padding:0 12px', 'border-radius:var(--radius-pill)', 'background:var(--fill)', 'color:var(--text)'));
  const b3Hex = (b3c.match(/#[0-9a-fA-F]{3,8}\b/g) || []).filter(h => h !== '#fff');
  add('T17-22', 'T17-22 图标槽尺寸与开态蓝底白字、白字外零裸色', '16图标/margin0/brand/#fff',
    hasRule('.detail-toggle .glyph', 'width:16px', 'height:16px', 'flex:0 0 auto', 'margin-right:0') &&
    hasRule('.detail-toggle[aria-pressed=true]', 'background:var(--brand)', 'color:#fff') && b3Hex.length === 0);
  const f22 = figOf('spec-T17-22');
  const textOnlySeg = (() => { const i = f22.indexOf('data-detail-text-only'); if (i < 0) return ''; const s = f22.lastIndexOf('<div class="detail-actions"', i); const e = f22.indexOf('</div>', i); return s < 0 || e < 0 ? '' : f22.slice(s, e + 6); })();
  const txtToggles = (textOnlySeg.match(/<button[^>]*class="detail-toggle[^"]*"[^>]*>[\s\S]*?<\/button>/g) || []);
  add('T17-22', 'gallery T17-22 同时演示图标与纯文字两态、只摆蓝胶囊白环示例', '双组合 + 无灰胶囊环示例',
    f22 !== '' && f22.includes('<span class="g-id">T17-22</span>') && f22.includes('<span class="g-src">自建</span>') && !f22.includes('btn-secondary') &&
    txtToggles.length === 2 && !txtToggles[0].includes('glyph') && !txtToggles[1].includes('glyph') &&
    txtToggles[0].includes('aria-pressed="false"') && txtToggles[1].includes('aria-pressed="true"') &&
    f22.includes('glyph-bookmark') && f22.includes('detail-toggle has-pre-ring') && f22.includes('aria-pressed="true"') &&
    !/detail-toggle has-pre-ring" aria-pressed="false"/.test(f22));

  // T17-23 ×4
  add('T17-23', 'T17-23 原生勾选驱动圆环显隐、灰底圆槽与焦点环在位', 'checked/disabled/focus-visible 四规则齐',
    b8c !== '' && hasRule('.offline-box :checked+.nb-row-chk::before', 'display:none') &&
    hasRule('.offline-box :checked+.nb-row-chk>*', 'visibility:visible') &&
    hasRule('.offline-box :disabled+.nb-row-chk::before', 'background:var(--fill)', 'border-color:var(--border)') &&
    hasRule('.offline-box :focus-visible+.nb-row-chk::before', 'outline:2px solid var(--brand)') &&
    !b8c.includes('appearance:auto') && !b8c.includes('opacity:.45'));
  add('T17-23', 'T17-23 纯二态且无行文字降透明度（全段 opacity 仅 2 处）', 'opacity:2处/无is-on/动作样式齐',
    b8c !== '' && (b8c.match(/opacity:/g) || []).length === 2 && !b8c.includes('is-on') && !b8c.includes('aria-busy') &&
    !b8c.includes('cursor:progress') && !b8c.includes('border-style') &&
    hasRule('.offline-act', 'min-width:40px', 'min-height:40px', 'color:var(--text-strong)') &&
    hasRule('.offline-act:active', 'opacity:.6') && hasRule('.offline-act.is-danger', 'color:var(--danger)'));
  const f23 = figOf('spec-T17-23');
  const disRows = [...f23.matchAll(/<label[^>]*data-offline-state="(queued|running|done)"[^>]*>[\s\S]*?<\/label>/g)].map(m => m[0]);
  add('T17-23', 'gallery T17-23 二态组勾、禁用行不勾不铺 tint、文案无百分比与停止中', '已选1/3/3类禁用行/弹层ARIA齐',
    f23 !== '' && f23.includes('<span class="g-id">T17-23</span>') && f23.includes('aria-label="全选第一卷"') &&
    stripTags(f23).includes('已选 1/3') && disRows.length === 3 &&
    disRows.every(r => /<input[^>]*\bdisabled\b/.test(r) && !/<input[^>]*\schecked\b/.test(r) && !/<label[^>]*\bis-picked\b/.test(r)) &&
    !f23.includes('appearance:auto') && !f23.includes('is-on') && !stripTags(f23).includes('%') && !stripTags(f23).includes('停止中') &&
    f23.includes('role="dialog"') && f23.includes('aria-modal="true"'));
  add('T17-23', 'T17-23 失败状态红字精确在位且不可勾行 CSS 无输入类型外泄', 'failed 红字 + 复用类不动',
    hasRule('.offline-list [data-offline-state=failed] .offline-status', 'color:var(--danger)') &&
    cssAll.includes('.set-row.is-picked') && cssAll.includes('.nb-row-chk.is-hollow') && f23.includes('<span class="g-src">自建</span>'));

  // 按钮在途-模式 ×4
  add('按钮在途-模式', '按钮在途模式 5 条规则原文在位且无关键帧/裸色/aria-busy', '5 规则齐 · 0 违禁项',
    patc !== '' && (patc.match(/\{/g) || []).length === 5 &&
    patc.includes(':is(.btn-primary,.btn-secondary,.detail-toggle[aria-pressed=true]) .load-ring{align-self:center;flex:0 0 auto}') &&
    patc.includes(':is(.btn-primary,.detail-toggle[aria-pressed=true]) .load-ring circle{stroke:currentColor;opacity:.28}') &&
    patc.includes(':is(.btn-primary,.detail-toggle[aria-pressed=true]) .load-ring circle+circle{stroke:currentColor;opacity:1}') &&
    patc.includes('.has-pre-ring .load-ring{margin-right:6px}') &&
    patc.includes('.btn-primary.is-disabled,.btn-secondary.is-disabled{opacity:.5;pointer-events:none}') &&
    !patc.includes('@keyframes') && !patc.includes('!important') && !patc.includes('aria-busy') && !patc.includes('border-style') &&
    (patc.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0);
  const fPat = figOf('spec-btn-loading-pattern');
  const patSvgs = fPat.match(/<svg\b[^>]*>/g) || [];
  add('按钮在途-模式', '模式样片 4 组组合齐、纯文字版式参考标签、SVG 均隐藏读屏', '版式参考/4组/viewBox齐',
    fPat !== '' && fPat.includes('<span class="g-id">版式参考</span>') && fPat.includes('<span class="g-src">组合参考</span>') &&
    fPat.includes('btn-primary has-pre-ring') && fPat.includes('disabled') && fPat.includes('处理中…') &&
    fPat.includes('aria-label="正在查询"') && fPat.includes('btn-secondary has-pre-ring is-disabled') && fPat.includes('aria-disabled="true"') &&
    patSvgs.length === 3 && patSvgs.every(s => s.includes('viewBox="0 0 48 48"') && s.includes('aria-hidden="true"')));
  const countSub = (hay, sub) => hay.split(sub).length - 1;
  add('按钮在途-模式', 'gallery 静态锚点各唯一且模式 g-id 非 T 号', '4 新号各1 + 模式锚点1 + 纯文字 g-id',
    ['spec-T17-20', 'spec-T17-21', 'spec-T17-22', 'spec-T17-23'].every(k => countSub(galleryText, 'id="' + k + '"') === 1) &&
    countSub(galleryText, 'id="spec-btn-loading-pattern"') === 1 && !/<span class="g-id">T\d{2}/.test(fPat));
  const manualNow = fs.readFileSync(path.join(HERE, '..', 'docs', '组件手册.md'), 'utf8');
  const tableNow = fs.readFileSync(path.join(HERE, '..', '件号表.md'), 'utf8');
  add('按钮在途-模式', '手册含模式小节/五旋钮/三须知，件号表不为模式立行', '手册齐 + 表无模式行/无T17-24',
    manualNow.includes('### 按钮在途模式（版式参考 · 组合模式，不占件号）') &&
    ['① 进度环', '② 按钮文案', '③ 置灰外观', '④ 防重执行', '⑤ Toast 反馈', '三条 Web 副作用须知'].every(k => manualNow.includes(k)) &&
    ['### T17-20 ', '### T17-21 ', '### T17-22 ', '### T17-23 '].every(k => manualNow.includes(k)) &&
    !/^\|\s*按钮在途/m.test(tableNow) && !tableNow.includes('T17-24'));
})();

/* 通用件：T27-01 / T27-02 / T27-03 + 章内阅读位置恢复模式（16 条静态断言） */
(function t27FamilyAssertions() {
  const clean2 = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1').replace(/:\s+/g, ':').trim();
  const cssAll2 = '}' + clean2(componentsText);
  const ruleBody2 = (sel) => {
    const needle = '}' + sel + '{';
    const i = cssAll2.indexOf(needle);
    if (i < 0) return null;
    const e = cssAll2.indexOf('}', i + needle.length);
    return e < 0 ? null : cssAll2.slice(i + needle.length, e);
  };
  const hasRule2 = (sel, ...decls) => {
    const b = ruleBody2(sel);
    return b !== null && decls.every(d => b.includes(d));
  };
  const segOf2 = (fromMark, toMark) => {
    const a = componentsText.indexOf(fromMark);
    const b = toMark ? componentsText.indexOf(toMark, a + fromMark.length) : -1;
    return a < 0 ? '' : clean2(componentsText.slice(a, b < 0 ? componentsText.length : b));
  };
  const b4c = segOf2('/* ===== T27-01 ', '/* ===== T27-02 ');
  const b5c = segOf2('/* ===== T27-02 ', '/* ===== T27-03 ');
  const b6c = segOf2('/* ===== T27-03 ', '/* ===== T17-20 ');
  const figByMarker2 = (marker) => {
    const i = galleryText.indexOf(marker);
    if (i < 0) return '';
    const s = galleryText.lastIndexOf('<figure', i);
    const e = galleryText.indexOf('</figure>', i);
    return s < 0 || e < 0 || e < i ? '' : galleryText.slice(s, e + 9);
  };
  const figOf2 = (domId) => figByMarker2('id="' + domId + '"');
  const stripTags2 = (h) => h.replace(/<[^>]*>/g, '');
  const count2 = (hay, sub) => hay.split(sub).length - 1;
  const add2 = (id, item, master, ok) => row(id, item, master, ok ? '符合' : '不符', ok ? '通过' : '不通过');
  const manualNow2 = fs.readFileSync(path.join(HERE, '..', 'docs', '组件手册.md'), 'utf8');
  const tableNow2 = fs.readFileSync(path.join(HERE, '..', '件号表.md'), 'utf8');
  const noHex2 = (s) => (s.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length === 0;

  // T27-01 ×4
  add2('T27-01', '阅读器壳隔离层叠且两正文模式在位（滚动唯一滚动容器，分页槽不套滚动）', 'isolation/scroll-y/paged overflow:hidden',
    hasRule2('.reader-shell', 'position:relative', 'height:100%', 'overflow:hidden', 'isolation:isolate', 'background:var(--bg)', 'color:var(--text)') &&
    hasRule2('.reader-scroll,.reader-paged', 'position:absolute', 'inset:0') &&
    hasRule2('.reader-scroll', 'overflow-y:auto', 'overscroll-behavior:contain', 'padding:var(--topbar-h) var(--page-pad)', 'calc(var(--reader-bottom-h,64px) + env(safe-area-inset-bottom))') &&
    hasRule2('.reader-paged', 'overflow:hidden') && !(ruleBody2('.reader-paged') || '').includes('auto'));
  add2('T27-01', '上下 chrome 贴壳安全区、顶栏 58 内容盒与参数列工具格在位', 'z-dock/safe-area/58px/--reader-tools-n',
    hasRule2('.reader-top,.reader-bottom', 'position:absolute', 'left:0', 'right:0', 'z-index:var(--z-dock)', 'background:var(--bg)', 'transition:transform var(--dur-screen) var(--ease-sheet),visibility var(--dur-screen)') &&
    hasRule2('.reader-top', 'top:0', 'padding:env(safe-area-inset-top) var(--page-pad) 0', 'border-bottom:1px solid var(--border-weak)') &&
    hasRule2('.reader-bottom', 'bottom:0', 'padding:4px var(--page-pad) env(safe-area-inset-bottom)', 'border-top:1px solid var(--border-weak)') &&
    hasRule2('.reader-top-bar', 'display:flex', 'align-items:center', 'gap:12px', 'height:58px') &&
    hasRule2('.reader-top-bar .set-title,.reader-top-bar .set-sub', 'overflow:hidden', 'white-space:nowrap', 'text-overflow:ellipsis') &&
    hasRule2('.reader-tools', 'display:grid', 'repeat(var(--reader-tools-n,4),minmax(0,1fr))') &&
    hasRule2('.reader-top-bar .topbar-action', 'flex:0 0 auto', 'white-space:nowrap') && hasRule2('.topbar-action', 'background:transparent'));
  add2('T27-01', '工具格三型（可点 / 开态 / 只读）与 chrome 收起态硬约束在位且无关键帧裸色', 'press/brand-tint/info 700 + hidden/none/±100%',
    hasRule2('.reader-tool', 'display:grid', 'place-items:center', 'gap:3px', 'min-height:52px', 'border-radius:var(--radius-inner)', 'background:transparent', 'color:var(--text)', 'font-size:var(--fs-micro-11)', 'font-weight:600', 'cursor:pointer') &&
    hasRule2('.reader-tool:active', 'background:var(--press)') &&
    hasRule2('.reader-tool[aria-pressed=true]', 'background:var(--brand-tint)', 'color:var(--brand-ink)') &&
    hasRule2('.reader-info', 'display:grid', 'place-items:center', 'color:var(--text-2)', 'font-weight:700', 'font-variant-numeric:tabular-nums') &&
    hasRule2('.reader-shell[data-chrome=off] .reader-top,.reader-shell[data-chrome=off] .reader-bottom', 'visibility:hidden', 'pointer-events:none') &&
    hasRule2('.reader-shell[data-chrome=off] .reader-top', 'transform:translateY(-100%)') &&
    hasRule2('.reader-shell[data-chrome=off] .reader-bottom', 'transform:translateY(100%)') &&
    !(ruleBody2('.reader-info') || '').includes('cursor') && !(ruleBody2('.reader-info') || '').includes('background') &&
    !/prefers-reduced-motion|@keyframes|!important|display:none/.test(b4c) && noHex2(b4c));
  const f27a = figOf2('spec-T27-01');
  add2('T27-01', 'gallery T27-01 样片：滚动开态 + 分页收起态两壳，顶栏作品详情 / 目录只在底栏一次，复用件齐且 info 非按钮', '两壳/开收两态/顶栏作品详情/目录唯一',
    f27a !== '' && f27a.includes('<span class="g-id">T27-01</span>') && f27a.includes('<span class="g-src">自建</span>') &&
    ['class="reader-shell"', 'class="reader-scroll"', 'data-chrome="off"', 'class="reader-paged"', 'class="reader-top"', 'class="reader-top-bar"', 'class="reader-bottom"', 'class="reader-tools"', 'class="reader-tool"', 'aria-pressed="true"', '<div class="reader-info">12 / 38</div>', 'class="progress-line"', 'aria-valuenow="42"', 'class="back"', 'glyph-back', 'class="topbar-action"', 'class="topbar-main set-main"', 'class="actions"', 'class="btn-secondary"', 'class="btn-primary"'].every(k => f27a.includes(k)) &&
    /<button[^>]*class="btn-secondary" disabled>已经是第一章<\/button>/.test(f27a) &&
    count2(f27a, 'class="reader-shell"') === 2 && count2(f27a, 'class="reader-bottom"') === 2 &&
    count2(f27a, 'class="topbar-action">作品详情</button>') === 2 && count2(f27a, '<span>目录</span>') === 2 && !f27a.includes('class="topbar-action">目录') && count2(f27a, 'class="glyph glyph-toc"') === 2 && !f27a.includes('glyph-folder-open') &&
    !/<button[^>]*class="reader-info"/.test(f27a) && !f27a.includes('T27-04'));

  // T27-02 ×4
  add2('T27-02', '分页舞台与当前页规则在位：无过渡/无关键帧/无分区块/不套滚动', 'paged-stage/paged-page/0 过渡 0 关键帧',
    hasRule2('.paged-stage', 'position:relative', 'height:100%', 'overflow:hidden') &&
    hasRule2('.paged-page', 'height:100%', 'overflow:hidden') &&
    !(ruleBody2('.paged-stage') || '').includes('background') && !(ruleBody2('.paged-stage') || '').includes('border') &&
    !(ruleBody2('.paged-page') || '').includes('auto') &&
    !/prefers-reduced-motion|@keyframes|transition|animation|!important/.test(b5c) && !b5c.includes('paged-zone') && noHex2(b5c));
  add2('T27-02', '读屏隐藏按钮类与舞台上内收焦点环在位', '.paged-sr clip 1px + :focus-visible -2px',
    hasRule2('.paged-sr', 'position:absolute', 'width:1px', 'height:1px', 'overflow:hidden', 'clip:rect(0 0 0 0)', 'white-space:nowrap') &&
    hasRule2('.paged-stage:focus-visible', 'outline:2px solid var(--brand)', 'outline-offset:-2px'));
  const f27b = figOf2('spec-T27-02');
  add2('T27-02', 'gallery T27-02 样片：region 语义 + 两枚 paged-sr 原生钮 + 无 0 / 0 读数', 'spec-T27-02/region/aria-label/2 钮',
    f27b !== '' && f27b.includes('<span class="g-id">T27-02</span>') && f27b.includes('<span class="g-src">自建</span>') &&
    f27b.includes('class="paged-stage"') && f27b.includes('role="region"') && f27b.includes('aria-label="第 2 页，共 5 页"') && f27b.includes('tabindex="0"') &&
    f27b.includes('class="paged-page"') && count2(f27b, '<button type="button" class="paged-sr"') === 2 &&
    stripTags2(f27b).includes('上一页') && stripTags2(f27b).includes('下一页') &&
    !stripTags2(f27b).includes('1 / 0') && !stripTags2(f27b).includes('0 / 0') && !f27b.includes('T27-04'));
  add2('T27-02', '手册 T27-02 行为契约七项与页码口径齐、声明 0 资产 JS', '三分区/键盘/读屏/不跨章/不切 chrome/1 基/page÷pageCount',
    manualNow2.includes('### T27-02 分页正文与翻页控制') &&
    ['三分区', 'ArrowLeft', 'ArrowRight', 'ctrlKey/metaKey/altKey', '.paged-sr', '不自动跨章', '不切 chrome', 'aria-label="第 page 页，共 pageCount 页"', 'percent = page / pageCount', 'clamp(Math.ceil(percent × pageCount), 1, pageCount)', '`rtgo.js` 增量 0'].every(k => manualNow2.includes(k)) &&
    !manualNow2.includes('T27-04'));

  // T27-03 ×4
  add2('T27-03', '.page-slider 原生 range 命中高 44 与 WebKit 轨道 / 滑块全走令牌', '44px / 4px / 18 / -7px / brand-tint→brand',
    hasRule2('.page-slider', 'position:relative', 'height:44px') &&
    hasRule2('.page-slider input', 'display:block', 'width:100%', 'height:44px', 'margin:0', 'border-radius:var(--radius-pill)') &&
    hasRule2('.page-slider input::-webkit-slider-runnable-track', 'height:4px', 'border-radius:var(--radius-pill)', 'linear-gradient(to right,var(--brand) var(--ps,0%),var(--fill) var(--ps,0%))') &&
    hasRule2('.page-slider input::-webkit-slider-thumb', '-webkit-appearance:none', 'width:18px', 'height:18px', 'margin-top:-7px', 'border:2px solid var(--brand)', 'border-radius:50%', 'background:var(--card)', 'box-shadow:var(--shadow-pop)', 'box-sizing:border-box'));
  add2('T27-03', 'Firefox 进度伪元素、禁用档在位且无关键帧/裸色/裸色值', 'moz track·progress·thumb + disabled .5',
    hasRule2('.page-slider input::-moz-range-track', 'height:4px', 'border-radius:var(--radius-pill)', 'background:var(--fill)') &&
    hasRule2('.page-slider input::-moz-range-progress', 'height:4px', 'border-radius:var(--radius-pill)', 'background:var(--brand)') &&
    hasRule2('.page-slider input::-moz-range-thumb', 'width:18px', 'height:18px', 'border:2px solid var(--brand)', 'border-radius:50%', 'background:var(--card)', 'box-shadow:var(--shadow-pop)', 'box-sizing:border-box') &&
    hasRule2('.page-slider input:disabled', 'opacity:.5', 'cursor:default') &&
    !/prefers-reduced-motion|@keyframes|!important/.test(b6c) && noHex2(b6c));
  add2('T27-03', '气泡复浮起小卡配方且仅 .is-dragging 可见（不接指针、对读屏隐藏）', 'card/text/border/shadow-menu + hidden→visible',
    hasRule2('.page-tip', 'position:absolute', 'bottom:100%', 'transform:translateX(-50%)', 'padding:3px 8px', 'border:1px solid var(--border)', 'border-radius:var(--radius-inner)', 'background:var(--card)', 'color:var(--text)', 'font-size:var(--fs-micro-11)', 'white-space:nowrap', 'box-shadow:var(--shadow-menu)', 'pointer-events:none', 'opacity:0', 'visibility:hidden', 'transition:opacity var(--dur-fade),visibility var(--dur-fade)') &&
    hasRule2('.page-slider.is-dragging .page-tip', 'opacity:1', 'visibility:visible'));
  const f27c = figOf2('spec-T27-03');
  const slInputs = f27c.match(/<input type="range"[^>]*>/g) || [];
  add2('T27-03', 'gallery T27-03 样片：常规 / 拖动气泡 / 仅一页禁用三态，读数无 1 / 0 或 0 / 0', 'spec-T27-03/3 range/气泡 aria-hidden/disabled max=1',
    f27c !== '' && f27c.includes('<span class="g-id">T27-03</span>') && f27c.includes('<span class="g-src">自建</span>') &&
    slInputs.length === 3 && count2(f27c, 'class="glyph glyph-toc"') >= 1 && !f27c.includes('glyph-folder-open') &&
    f27c.includes('class="page-slider is-dragging"') && f27c.includes('<div class="page-tip" aria-hidden="true"') &&
    slInputs.every(s => s.includes('aria-label="页码"') && s.includes('aria-valuetext="第 ')) &&
    slInputs.some(s => s.includes('aria-valuetext="第 12 页，共 38 页"')) &&
    slInputs.some(s => /min="1" max="1" value="1"/.test(s) && /\sdisabled(\s|>)/.test(s)) &&
    f27c.includes('aria-valuetext="第 1 页，共 1 页"') &&
    !stripTags2(f27c).includes('1 / 0') && !stripTags2(f27c).includes('0 / 0') && !f27c.includes('T27-04'));

  // 章内阅读位置恢复模式（版式参考） ×4
  add2('位置恢复-模式', '手册含位置恢复模式小节、六步契约与五参数，不占件号且不造 T27-04', '六步 + 五参 + instant/maxScroll/scrollMemory',
    manualNow2.includes('### 章内阅读位置恢复模式（版式参考 · 行为契约 · 0 新类）') &&
    ['① 无效值', '② 等待布局', '③ 首次落位', '④ 用户优先', '⑤ 漂移重落', '⑥ 清理', 'minPercent', 'maxFrames', 'watch', 'tick', 'tolerance', "behavior: 'instant'", 'requestAnimationFrame', 'maxScroll', '1500', 'RTGo.scrollMemory'].every(k => manualNow2.includes(k)) &&
    !/^\|\s*版式参考/m.test(tableNow2) && !tableNow2.includes('T27-04') && !manualNow2.includes('T27-04') && !galleryText.includes('T27-04'));
  add2('位置恢复-模式', '模式参数默认值、未读阈值与取消 / 清理边界写明，且不与 scrollMemory 串存储', '0.001·30·1500·100·1px + cancel/onRelease/onGiveUp',
    ['0.001', 'maxFrames = 30', 'watch = 1500', 'tick = 100', 'tolerance', '`cancel()`', "onRelease('cancel')", 'onGiveUp', '不调用它、也不往它写任何键', 'clearInterval', '移除 `scroll`', 'overflow-anchor:none', 'restoreChapterProgress(opts)'].every(k => manualNow2.includes(k)));
  const f7 = figOf2('spec-reader-restore-pattern');
  add2('位置恢复-模式', 'gallery 恢复模式样片：纯文字版式参考标签、复用 set-list/set-row/tag、四阶段齐且不借新类', '版式参考/组合参考/复用类/四阶段',
    f7 !== '' && f7.includes('<span class="g-id">版式参考</span>') && f7.includes('<span class="g-src">组合参考</span>') &&
    !/<span class="g-id">T\d{2}/.test(f7) &&
    ['class="set-list"', 'class="set-row"', 'class="set-main"', 'class="set-title"', 'class="set-sub"', 'class="tag"'].every(k => f7.includes(k)) &&
    ['等待布局', '首次落位', '漂移重落', '用户优先', '让权', '清理'].every(k => f7.includes(k)) &&
    !/class="[^"]*(?:reader-|paged-|page-slider)/.test(f7));
  const t27rows = tableNow2.split('\n').filter(l => /^\|\s*T27-0[123]\s*\|/.test(l));
  add2('位置恢复-模式', '静态锚点各唯一、T27 三行入表（自建 / 新增件 / 每行一条断言）且样片节在 T26 之后', '4 锚各 1 + 3 行 6 列 + 节序',
    ['spec-T27-01', 'spec-T27-02', 'spec-T27-03', 'spec-reader-restore-pattern'].every(k => count2(galleryText, 'id="' + k + '"') === 1) &&
    galleryText.indexOf('id="s-t27"') > galleryText.indexOf('id="s-t26"') &&
    galleryText.includes('<span class="g-secid">T27</span> 阅读器族（自建）') &&
    t27rows.length === 3 && t27rows.every(l => l.split('|').length === 8 && l.split('|')[4].trim() === '自建' && l.split('|')[6].trim() === '断言 ×4') &&
    tableNow2.includes('## T27 阅读器族（自建）') && !tableNow2.includes('T27（v1.') && tableNow2.includes('0 新类') &&
    /### T27-0[123] (阅读器外壳|分页正文与翻页控制|页码滑杆)/.test(manualNow2) &&
    (manualNow2.match(/### T27-0[123] /g) || []).length === 3);

// T18-66 目录图形件 ×4
  const t66 = segOf2('/* ===== T18-66 ', '/* ============================================================================');
  const bodyOfToc = (cls) => {
    const b = ruleBody2(cls) || '';
    const m = b.match(/(?:^|;)mask-image:url\("data:image\/svg\+xml,([^"]+)"\)/) || b.match(/mask-image:url\("data:image\/svg\+xml,([^"]+)"\)/);
    return m ? m[1].replace(/stroke-width='[^']*'/g, '').replace(/%3Cg transform='translate\(12 12\) scale\(1\.12\) translate\(-12 -12\)'%3E/g, '').replace(/%3C\/g%3E/g, '') : '';
  };
  add2('T18-66', '目录三档 CSS 尺寸、双前缀 mask 与描边档齐全且三档同一几何串', '24/2 · 20/2.4 · 24/1.607*1.12 三档同串',
    hasRule2('.glyph-toc', 'width:24px;height:24px', "stroke-width='2'") &&
    hasRule2('.glyph-toc-bare', 'width:20px;height:20px', "stroke-width='2.4'") &&
    hasRule2('.bn-ico.toc', "stroke-width='1.607'", 'scale(1.12)') &&
    bodyOfToc('.glyph-toc') !== '' && bodyOfToc('.glyph-toc') === bodyOfToc('.glyph-toc-bare') && bodyOfToc('.glyph-toc') === bodyOfToc('.bn-ico.toc') &&
    (bodyOfToc('.glyph-toc').match(/r='1.1'/g) || []).length === 3 && (bodyOfToc('.glyph-toc').match(/stroke='none'/g) || []).length === 3 &&
    ['.glyph-toc', '.glyph-toc-bare', '.bn-ico.toc'].every(sel => {
      const b = ruleBody2(sel) || '';
      return (b.match(/-webkit-mask-image:url\("data:image\/svg/g) || []).length === 1 && (b.match(/(?:^|;)mask-image:url\("data:image\/svg/g) || []).length === 1;
    }));
  add2('T18-66', '目录 CSS 段无裸 hex、无 !important、无关键帧且段切片非空', '干净 T18-66 段',
    t66 !== '' && (t66.match(/\{/g) || []).length === 3 && noHex2(t66) && !t66.includes('!important') && !t66.includes('@keyframes'));
  const f66 = figOf2('spec-T18-66');
  add2('T18-66', 'gallery T18-66 正式样片与三档 DOM 接线齐，阅读器目录格已换正式字形', 'spec-T18-66 + 三档类 + 无 folder-open 借用',
    f66 !== '' && f66.includes('<span class="g-id">T18-66</span>') && f66.includes('<span class="g-src">自建</span>') &&
    f66.includes('class="glyph glyph-toc"') && f66.includes('class="glyph glyph-toc-bare"') && f66.includes('class="bn-ico toc"') &&
    f27a.includes('class="glyph glyph-toc"') && f27c.includes('class="glyph glyph-toc"'));
  const r66 = tableNow2.split('\n').filter(l => l.startsWith('| T18-66 |'));
  add2('T18-66', 'T18-66 入件号表（纯自建、断言 ×4）且手册有正式小节、无 T27-04 行', '表 1 行纯自建 + 手册小节',
    r66.length === 1 && r66[0].split('|').length === 8 && r66[0].split('|')[4].trim() === '自建' && r66[0].split('|')[6].trim() === '断言 ×4' &&
    manualNow2.includes('### T18-66 目录（.glyph .glyph-toc / .glyph-toc-bare / .bn-ico.toc）') && !/^\|\s*T27-04\s*\|/m.test(tableNow2));
})();

/* ---------- 输出 ---------- */
const pass = rows.filter(r => r.verdict === '通过').length;
const conv = rows.filter(r => r.verdict === '换件').length;
const fail = rows.filter(r => r.verdict === '不通过').length;
const undone = rows.filter(r => r.verdict === '未做').length;
/* 「没给」和「给了但不对」是两种错，提示要分开——否则用户以为自己传对了。 */
const noteOf = (has, p, probe) => has ? p : (!p ? '未提供' : `路径无效（找不到 ${probe}）：${p}`);
console.log('\n===== RTGo_slate verify =====');
console.log(`资产: ${CSS}\n展示: ${GALLERY}\n`);
console.log('本次运行覆盖包内自洽组：M1 完整性 / M4 主题档 / M2 覆盖 / 接线。\n');
for (const r of rows) {
  const mark = { '通过': '✓', '换件': '◌', '不通过': '✗', '未做': '○' }[r.verdict];
  console.log(`${mark} [${r.id}] ${r.item}`);
  if (r.verdict !== '通过') console.log(`    母本: ${r.master}\n    实测: ${r.got}`);
}
console.log(`\n通过 ${pass} · 换件记录 ${conv} · 不通过 ${fail} · 未做 ${undone}  （共 ${rows.length}）`);
/* 账本 ≠ 本次跑到的范围。无母本时 rows 里只有 4c/4d/5 那十几条，
   直接覆盖 last-run.md 会把上一次的完整对账记录冲掉。
   2026-11-04 实际发生过：270 行被 13 行顶掉，而且没有任何提示。
   所以：只有「母本 + 另一产品都在位」才算完整账本，其余情况另写一份副本。
   （另两个对账脚本缺外部工程时会提前 exit 0，走不到写入，不需要同样处理。） */
const FULL_RUN = HAVE_MASTER && HAVE_HOST;
const RUN_LOG = path.join(HERE, FULL_RUN ? 'last-run.md' : 'last-run-nomaster.md');
const runKind = FULL_RUN ? '' : (HAVE_MASTER ? ' · 缺另一产品，T17 组未跑' : ' · 仅自洽组，无母本');
fs.writeFileSync(RUN_LOG,
  `# last-run（verify 生成${runKind}）\n\n| ID | 断言 | 母本值 | 实测值 | 判定 |\n|---|---|---|---|---|\n` +
  rows.map(r => `| ${r.id} | ${r.item.replace(/\|/g, '/')} | ${String(r.master).replace(/\|/g, '/').slice(0, 100)} | ${String(r.got).replace(/\|/g, '/').slice(0, 100)} | ${r.verdict} |`).join('\n') + '\n');
console.log(FULL_RUN
  ? '记录：last-run.md（完整对账）'
  : '记录：last-run-nomaster.md（本次不完整，不覆盖 last-run.md）');
process.exit(fail || undone ? 1 : 0);



