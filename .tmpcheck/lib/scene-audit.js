/* 场景初始化覆盖率审计：
 * 找出"有场景但没有 init 分支"的场景 —— 这些场景从深链接或章节跳转进入时，
 * 内容是上一场景残留的，或者按钮点了没反应。这是最典型的静默失效。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const js = html.slice(html.indexOf('<script'), html.lastIndexOf('</script>'));

// 所有场景 id
const sceneIds = [];
// 先剥掉注释，避免注释里的示例被当成真场景
const htmlNoComment = html.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const reScene = /<section[^>]*class="[^"]*\bscene\b[^"]*"[^>]*\bid="([^"]+)"/g;
let m;
while ((m = reScene.exec(htmlNoComment))) sceneIds.push(m[1]);
// 场景 id 形如 "s-ch1"，逻辑 id 是 "ch1"（去掉 s- 前缀）
const logical = id => id.startsWith('s-') ? id.slice(2) : id;

// goInit 里处理的 id
const goInitBody = js.match(/function goInit\s*\(\s*id\s*\)\s*\{([\s\S]*?)\n\}/);
const inited = new Set();
if (goInitBody) {
  const re = /id\s*===\s*'([^']+)'/g;
  let mm;
  while ((mm = re.exec(goInitBody[1]))) inited.add(mm[1]);
}
// MIND[id] 走的 renderMind
const mindKeys = new Set();
{
  const reMind = /MIND\s*=\s*\{([\s\S]*?)\n\};?/;
  const mm = js.match(reMind);
  if (mm) {
    const re2 = /^\s{2}'?([A-Za-z0-9_]+)'?\s*:/gm;
    let m3;
    while ((m3 = re2.exec(mm[1]))) mindKeys.add(m3[1]);
  }
}

// 场景内的交互元素：button / [onclick] / 有 id 的可点元素
const missing = [];
const noInit = [];
for (const rawId of sceneIds) {
  const id = logical(rawId);
  // 定位这个 section 的 HTML
  const idx = html.indexOf(`id="${rawId}"`);
  if (idx < 0) continue;
  // 找到 section 结束
  const start = html.lastIndexOf('<section', idx);
  let depth = 0, end = start;
  const reSec = /<\/?section\b/g;
  reSec.lastIndex = start;
  let mm2;
  while ((mm2 = reSec.exec(html))) {
    if (mm2[0] === '<section') depth++;
    else { depth--; if (depth === 0) { end = mm2.index; break; } }
  }
  const body = html.slice(start, end);

  const hasInit = inited.has(id) || mindKeys.has(id);
  // 统计按钮
  const btns = body.match(/<button\b/gi) || [];
  const onclickEls = body.match(/\sonclick\s*=/gi) || [];
  const interactive = btns.length + onclickEls.length;

  if (interactive > 0 && !hasInit) {
    noInit.push({ id, btns: btns.length, onclick: onclickEls.length });
  }
}

console.log(`场景总数：${sceneIds.length}`);
console.log(`goInit 直接处理：${inited.size} 个`);
console.log(`MIND 渲染覆盖：${mindKeys.size} 个`);
console.log(`\n有交互元素但无 init 分支的场景（${noInit.length} 个）：`);
noInit.forEach(s => {
  console.log(`  #${s.id}  button=${s.btns} onclick=${s.onclick}`);
});
process.exit(noInit.length ? 1 : 0);
