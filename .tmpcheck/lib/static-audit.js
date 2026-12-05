/* 静态审计：找出"代码里引用了、但 DOM 里不存在"的静默失效点。
 * 与运行时审计（?audit=1）互补：运行时审计只看被执行到的路径，
 * 静态审计一次性覆盖全部 577 处 getElementById 与全部 SVG url(#..) 引用。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = path.join(ROOT, 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

const problems = [];
const info = [];

/* ---------- 0. 切分 JS ---------- */
const scriptStart = html.indexOf('<script');
const scriptEnd = html.lastIndexOf('</script>');
const js = html.slice(scriptStart, scriptEnd);
const js0 = js;

/* ---------- 1. 抽取 HTML 中的 id ---------- */
const idSet = new Set();
const idList = [];
// 排除 JS 字符串里的伪 id：先粗略抽取，再由第 3 步剔除动态生成
const rawIds = new Set();
{
  // 先把 <script>…</script> 挖掉，避免 JS 里的 "id='xxx'" 被当成 DOM 属性
  const htmlNoScript = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  // id="..." 属性
  const re = /\bid\s*=\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(htmlNoScript))) {
    rawIds.add(m[1]);
    idList.push(m[1]);
  }
  // JS 模板字符串里生成的静态 id（不含拼接变量的）
  const reJsId = /\bid\s*=\s*"([A-Za-z][\w-]*)"/g;
  while ((m = reJsId.exec(js0))) {
    rawIds.add(m[1]);
    idList.push(m[1]);
  }
}

/* ---------- 2. 抽取 JS 里的 id 引用 ---------- */
const refIds = new Map(); // id -> [lineNumbers]
function pushRef(id, line) {
  if (!refIds.has(id)) refIds.set(id, []);
  refIds.get(id).push(line);
}
function lineOf(idx) {
  return html.slice(0, idx).split('\n').length;
}

// getElementById('x')
let m;
const reGid = /getElementById\s*\(\s*(['"`])([^'"`]+)\1\s*\)/g;
while ((m = reGid.exec(js))) pushRef(m[2], lineOf(scriptStart + m.index));
// querySelector('#x') / querySelectorAll('#x')
const reQs = /querySelector(?:All)?\s*\(\s*(['"`])#([A-Za-z0-9_-]+)\1\s*\)/g;
while ((m = reQs.exec(js))) pushRef(m[2], lineOf(scriptStart + m.index));
// $('#x') jQuery-ish — 不用，但防一手
const reDollar = /\$\s*\(\s*(['"`])#([A-Za-z0-9_-]+)\1\s*\)/g;
while ((m = reDollar.exec(js))) pushRef(m[2], lineOf(scriptStart + m.index));
// url(#x) in CSS/SVG
const reUrl = /url\(\s*#([A-Za-z0-9_-]+)\s*\)/g;
while ((m = reUrl.exec(html))) pushRef(m[1], lineOf(m.index));
// <use href="#x">
const reUse = /<use[^>]*\b(?:xlink:)?href\s*=\s*"#([A-Za-z0-9_-]+)"/g;
while ((m = reUse.exec(html))) pushRef(m[1], lineOf(m.index));
// clip-path="url(#x)" 已由 url() 覆盖
// 标签 <a href="#x"> / <link href="#x">
const reAnchor = /<a[^>]*\bhref\s*=\s*"#([A-Za-z0-9_-]+)"/g;
while ((m = reAnchor.exec(html))) pushRef(m[1], lineOf(m.index));
// for="x"
const reFor = /<label[^>]*\bfor\s*=\s*"([A-Za-z0-9_-]+)"/g;
while ((m = reFor.exec(html))) pushRef(m[1], lineOf(m.index));
// aria-labelledby / aria-describedby (可多值)
const reAria = /aria-(?:labelledby|describedby|controls|owns)\s*=\s*"([^"]+)"/g;
while ((m = reAria.exec(html))) {
  m[1].split(/\s+/).filter(Boolean).forEach(v => pushRef(v, lineOf(m.index)));
}

/* ---------- 3. 动态生成的 id 白名单（必须显式登记，否则会误报） ---------- */
// 运行期用 el.id = 'xxx' 赋值的合法 id
const dynIds = new Set();
{
  const reDyn = /(?:el|node|box|row|wrap|node2|it|txt|label|btn|slot|card|item|c)\s*\.\s*id\s*=\s*(['"`])([^'"`]+)\1/g;
  while ((m = reDyn.exec(js))) {
    // 只有拼接式（模板字符串或 + 变量）才算动态；纯字面量其实已在 DOM 中
    if (m[2].includes('+') || m[2].includes('${')) dynIds.add('__dynamic__');
  }
}
/* 人工登记：运行期动态创建、静态扫描必然缺失的 id 前缀 */
const DYNAMIC_PREFIXES = ['mindRow-', 'mv-', 'inv-', 'box-', 'slot-', 'item-', 'row-'];
const isDynamic = id =>
  DYNAMIC_PREFIXES.some(p => id.startsWith(p)) ||
  /^mindRow-/.test(id) ||
  /-\d+$/.test(id);

/* ---------- 4. 校验 ---------- */
// JS 模板字符串里动态拼出的 id（含 'xxx-'+var 形式）合法
const isTemplateId = id => /['"`]\s*\+|\+\s*['"`]|\$\{/.test(id);
for (const [id, lines] of refIds) {
  if (isDynamic(id) || isTemplateId(id)) continue;
  if (!rawIds.has(id)) {
    problems.push({
      kind: 'MISSING_ID',
      id,
      lines: [...new Set(lines)],
      msg: `引用了 #${id}，但 DOM 中不存在此 id`
    });
  }
}

/* ---------- 5. 重复 id ---------- */
const counts = {};
for (const id of idList) counts[id] = (counts[id] || 0) + 1;
for (const [id, c] of Object.entries(counts)) {
  if (c > 1) {
    const lines = [];
    const re = new RegExp(`\\bid\\s*=\\s*"${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g');
    let mm;
    while ((mm = re.exec(html))) lines.push(lineOf(mm.index));
    problems.push({ kind: 'DUPLICATE_ID', id, lines, msg: `id="${id}" 出现 ${c} 次` });
  }
}
/* ---------- 6. CSS 类：定义但从未使用（可能是失效样式 / 死代码） ---------- */
{
  const cssBlocks = html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  const css = cssBlocks.map(b => b.replace(/<\/?style[^>]*>/gi, '')).join('\n');
  const defined = new Set();
  const reCls = /\.([a-zA-Z][a-zA-Z0-9_-]*)/g;
  let mm;
  while ((mm = reCls.exec(css))) defined.add(mm[1]);
  // 去掉伪类片段
  const usedClasses = new Set();
  const bodyHtml = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const reClsUse = /class\s*=\s*"([^"]*)"/g;
  while ((mm = reClsUse.exec(bodyHtml))) {
    mm[1].split(/\s+/).filter(Boolean).forEach(c => usedClasses.add(c));
  }
  // JS 里动态加的类
  const reJsCls = /classList\s*\.\s*(?:add|remove|toggle)\s*\(\s*(['"`])([^'"`]+)\1/g;
  while ((mm = reJsCls.exec(js))) usedClasses.add(mm[2]);
  const reJsCls2 = /class(?:Name)?\s*=\s*(['"`])([^'"`]*)\1/g;
  while ((mm = reJsCls2.exec(js))) {
    mm[2].split(/\s+/).filter(Boolean).forEach(c => usedClasses.add(c));
  }
  const unused = [...defined].filter(c => !usedClasses.has(c)).sort();
  if (unused.length) info.push({ kind: 'UNUSED_CSS_CLASS', list: unused });
}

/* ---------- 7. 未定义的 CSS 变量（var(--x) 引用但没有定义） ---------- */
{
  const cssBlocks = html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  const css = cssBlocks.map(b => b.replace(/<\/?style[^>]*>/gi, '')).join('\n');
  const definedVars = new Set();
  const reVarDef = /(--[A-Za-z0-9_-]+)\s*:/g;
  let mm;
  while ((mm = reVarDef.exec(css))) definedVars.add(mm[1]);
  // 行内 style="--d:.4s" 也算定义
  const reInline = /style\s*=\s*"([^"]*)"/g;
  while ((mm = reInline.exec(html))) {
    const reIn = /(--[A-Za-z0-9_-]+)\s*:/g;
    let mi;
    while ((mi = reIn.exec(mm[1]))) definedVars.add(mi[1]);
  }
  const usedVars = new Map();
  const reVarUse = /var\(\s*(--[A-Za-z0-9_-]+)/g;
  while ((mm = reVarUse.exec(css))) {
    if (!usedVars.has(mm[1])) usedVars.set(mm[1], lineOf(mm.index));
  }
  while ((mm = reVarUse.exec(html))) {
    if (!usedVars.has(mm[1])) usedVars.set(mm[1], lineOf(mm.index));
  }
  const missing = [...usedVars.keys()].filter(v => !definedVars.has(v)).sort();
  if (missing.length) {
    missing.forEach(v => problems.push({
      kind: 'MISSING_CSS_VAR', id: v, lines: [usedVars.get(v)],
      msg: `使用了 var(${v})，但既未在 CSS 中定义、也没有行内赋值`
    }));
  }
  const unusedVars = [...definedVars].filter(v => !usedVars.has(v)).sort();
  if (unusedVars.length) info.push({ kind: 'UNUSED_CSS_VAR', list: unusedVars });
}

/* ---------- 8. 空 catch（吞掉错误 = 静默失效温床） ---------- */
{
  // 有注释说明"为什么可以吞"的，是有意的降级，合法；
  // 什么都没有的空 catch，是失守点，报出来。
  const reCatch = /catch\s*\([^)]*\)\s*\{/g;
  while ((mm = reCatch.exec(js))) {
    const line = lineOf(scriptStart + mm.index);
    // 从大括号开始做配对扫描，取出块体
    let i = scriptStart + mm.index + mm[0].length - 1; // 指向 '{'
    let depth = 0, end = -1;
    for (; i < html.length; i++) {
      const ch = html[i];
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) continue;
    const body = html.slice(scriptStart + mm.index + mm[0].length, end).trim();
    if (!body) {
      problems.push({
        kind: 'EMPTY_CATCH', id: '(anonymous)', lines: [line],
        msg: '空的 catch 块：异常被完全吞掉，出错时无任何提示'
      });
    } else {
      const noted = /\/\/|\/\*/.test(body);
      info.push({
        kind: noted ? 'CAUGHT_WITH_NOTE' : 'CAUGHT_SILENT',
        line, text: body.replace(/\s+/g, ' ').slice(0, 70)
      });
      if (!noted) {
        problems.push({
          kind: 'UNEXPLAINED_CATCH', id: '(anonymous)', lines: [line],
          msg: 'catch 块有代码但没写为什么可以吞：' + body.replace(/\s+/g, ' ').slice(0, 50)
        });
      }
    }
    reCatch.lastIndex = end;
  }
}

/* ---------- 9. 事件监听绑定到可能不存在的元素 ---------- */
{
  // 形如: document.getElementById('x').addEventListener  —— 上面 MISSING_ID 已覆盖
  // 这里查 querySelector(...).addEventListener 里含 class 的
  const reQS = /(?:const|let|var)\s+(\w+)\s*=\s*document\.querySelector(?:All)?\s*\(\s*(['"`])#([A-Za-z0-9_-]+)\2\s*\)/g;
  const bound = new Map();
  while ((mm = reQS.exec(js))) bound.set(mm[1], { id: mm[3], line: lineOf(scriptStart + mm.index) });
  for (const [name, meta] of bound) {
    if (!rawIds.has(meta.id) && !isDynamic(meta.id)) {
      problems.push({
        kind: 'QS_VAR', id: name, lines: [meta.line],
        msg: `querySelector('#${meta.id}') 结果存入 ${name}，元素不存在`
      });
    }
  }
}

/* ---------- 10. 死函数：定义了但从未被引用 ---------- */
{
  const fnNames = new Set();
  const reFn = /(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  while ((mm = reFn.exec(js))) fnNames.add(mm[1]);
  const reFnExpr = /(?:^|\n)\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>)/g;
  while ((mm = reFnExpr.exec(js))) fnNames.add(mm[1]);
  const unusedFns = [];
  for (const name of fnNames) {
    const esc = name.replace(/\$/g, '\\$');
    // 全部出现次数（扫全文：内联 onclick="fn()" 也在 HTML 里）
    const reAll = new RegExp(`(?<![\\w$.])${esc}(?![\\w$])`, 'g');
    const all = (html.match(reAll) || []).length;
    // 定义处次数
    const reDef = new RegExp(
      `(?:function\\s+${esc}\\s*\\()|(?:(?:const|let|var)\\s+${esc}\\s*=)`, 'g');
    const defs = (html.match(reDef) || []).length;
    // 出现次数 <= 定义次数 → 真正的死函数
    if (all <= defs) unusedFns.push(name);
  }
  if (unusedFns.length) info.push({ kind: 'DEAD_FUNCTION', list: unusedFns.sort() });
}

/* ---------- 11. 未使用/未定义的 CSS @keyframes ---------- */
{
  const cssBlocks = html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  const css = cssBlocks.map(b => b.replace(/<\/?style[^>]*>/gi, '')).join('\n');
  const defined = new Set();
  const reKf = /@keyframes\s+([A-Za-z0-9_-]+)/g;
  let mm;
  while ((mm = reKf.exec(css))) defined.add(mm[1]);
  const used = new Set();
  // animation: name 1.2s ease-in-out ... —— 只取每条声明的第一个 token，
  // 且排除时长/缓动/填充模式等非名称关键字
  const NON_NAME = new Set([
    'none','inherit','initial','unset','revert','linear','ease','ease-in','ease-out','ease-in-out',
    'normal','reverse','alternate','alternate-reverse','infinite','forwards','backwards','both',
    'running','paused','step-start','step-end'
  ]);
  const reAnim = /animation(?:-name)?\s*:\s*([^;{}]+)/g;
  while ((mm = reAnim.exec(css))) {
    let decl = mm[1];
    /* 先剥掉 !important：animation:none!important 是"禁用动画"，
       不是引用一个叫 none!important 的 keyframes。 */
    decl = decl.replace(/!\s*important/gi, '');
    // animation:none 是合法的"禁用动画"声明，不算引用 keyframes
    if (/^\s*none\s*$/.test(decl)) continue;
    // 先把 cubic-bezier(...) / steps(...) 这类含逗号的函数替换掉，避免逗号分段切错
    decl = decl.replace(/[a-z-]+\([^)]*\)/gi, ' FUNC ');
    decl.split(',').forEach(seg => {
      const tok = seg.trim().split(/\s+/)[0];
      if (!tok) return;
      if (NON_NAME.has(tok.toLowerCase())) return;
      if (tok === 'FUNC') return;
      if (/^none$/i.test(tok)) return;
      if (/^[\d.]+m?s$/.test(tok)) return;      // 时长
      if (/^-?[\d.]+m?s$/.test(tok)) return;
      if (/^steps/i.test(tok)) return;
      used.add(tok);
    });
  }
  const reAnimJs = /animationName\s*=\s*(['"`])([^'"`]+)\1/g;
  while ((mm = reAnimJs.exec(js))) used.add(mm[2]);
  const missing = [...used].filter(n => !defined.has(n)).sort();
  if (missing.length) {
    missing.forEach(n => problems.push({
      kind: 'MISSING_KEYFRAMES', id: n, lines: [],
      msg: `animation 引用了 @keyframes ${n}，但未定义`
    }));
  }
  const unusedKf = [...defined].filter(n => !used.has(n)).sort();
  if (unusedKf.length) info.push({ kind: 'UNUSED_KEYFRAMES', list: unusedKf });
}

/* ---------- 12. HTML 结构：未闭合标签 ---------- */
{
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const voids = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr','path','circle','rect','line','polyline','polygon','ellipse','use','stop','text','tspan','image','defs','symbol','marker','filter','pattern','mask','clipPath','linearGradient','radialGradient','feGaussianBlur','feOffset','feBlend','feColorMatrix','feMerge','feMergeNode','feComposite','feFlood','feTurbulence','feDropShadow','animate','animateTransform','animateMotion','mpath','view','foreignObject']);
  const stack = [];
  const reTag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/?)>/g;
  let mm;
  let bad = 0;
  while ((mm = reTag.exec(body))) {
    const closing = mm[1] === '/';
    const tag = mm[2];
    const selfClosed = mm[4] === '/';
    if (voids.has(tag) || selfClosed) continue;
    if (tag === '!doctype') continue;
    if (!closing) {
      stack.push({ tag, line: lineOf(mm.index) });
    } else {
      if (!stack.length) {
        problems.push({ kind: 'UNBALANCED', id: tag, lines: [lineOf(mm.index)], msg: `多余的 </${tag}>` });
        bad++;
      } else {
        const top = stack.pop();
        if (top.tag !== tag) {
          problems.push({
            kind: 'UNBALANCED', id: tag, lines: [lineOf(mm.index)],
            msg: `期望 </${top.tag}>（第 ${top.line} 行打开），实际 </${tag}>`
          });
          bad++;
          // 尝试恢复：寻找栈中同标签
          const idx = stack.map(s => s.tag).lastIndexOf(tag);
          if (idx >= 0) stack.length = idx;
        }
      }
    }
  }
  stack.forEach(s => problems.push({ kind: 'UNBALANCED', id: s.tag, lines: [s.line], msg: `<${s.tag}> 未闭合` }));
}

/* ---------- 输出 ---------- */
console.log('══ 静态审计：' + path.basename(FILE) + ' ══\n');
console.log(`扫描：${idList.length} 个 id 定义 / ${refIds.size} 个被引用的 id / ${html.split('\n').length} 行\n`);

const byKind = {};
for (const p of problems) (byKind[p.kind] = byKind[p.kind] || []).push(p);

if (!problems.length) {
  console.log('✅ 未发现静态失效点');
} else {
  console.log('❌ 发现 ' + problems.length + ' 个问题：\n');
  for (const [kind, list] of Object.entries(byKind)) {
    console.log(`── ${kind} (${list.length}) ──`);
    list.slice(0, 40).forEach(p => {
      console.log(`   ${p.msg}${p.lines.length ? '  @行 ' + p.lines.slice(0, 5).join(',') : ''}`);
    });
    if (list.length > 40) console.log(`   ... 另有 ${list.length - 40} 条`);
    console.log('');
  }
}

if (process.env.VERBOSE) {
  console.log('\n══ 参考信息（非错误） ══');
  for (const i of info) {
    if (i.list) {
      console.log(`${i.kind}: ${i.list.length} 项`);
      console.log('  ' + i.list.slice(0, 60).join(', ') + (i.list.length > 60 ? ' ...' : ''));
    } else {
      console.log(`${i.kind}: 行 ${i.line}  ${i.text || ''}`);
    }
  }
}

process.exit(problems.length ? 1 : 0);
