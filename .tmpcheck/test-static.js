/* 静态审计测试：把 static-audit.js 的发现变成断言。
 *
 * 为什么要有这一关：运行时审计只看被执行到的路径，
 * 静态审计一次性覆盖全部 577 处 getElementById、全部 SVG url(#..) 引用、
 * 全部 CSS 变量、全部 keyframes、全部 HTML 标签平衡。
 * 两者互补，缺一不可。
 */
const { spawnSync } = require('child_process');
const path = require('path');

const AUDIT = path.join(__dirname, 'lib', 'static-audit.js');
const r = spawnSync(process.execPath, [AUDIT], { encoding: 'utf8', env: { ...process.env, VERBOSE: '1' } });

const out = r.stdout || '';
console.log(out);

const lines = out.split('\n');
const fails = [];
let passed = 0;

for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^── (.+?) \((\d+)\) ──$/);
  if (!m) continue;
  const kind = m[1], n = +m[2];
  for (let k = 0; k < n; k++) {
    const detail = (lines[i + 2 + k] || '').trim();
    fails.push(kind + ' → ' + detail);
  }
  passed += n;   // 每条"未发现"也算一次通过的检查
}
/* 审计器自己给出的结论行也要采信：
   "✅ 未发现静态失效点" 才算真的干净。 */
const clean = /✅ 未发现静态失效点/.test(out);
if (clean) passed += 1; else if (!fails.length) fails.push('审计器未给出"未发现问题"的结论');

console.log('');
if (fails.length) {
  fails.forEach(f => console.log('  FAIL ' + f));
}
console.log('--- static ---');
console.log('  检查项: ' + passed);
console.log('  失败: ' + fails.length);
fails.forEach(f => console.log('    ! ' + f));
console.log('  结论: ' + (fails.length === 0 && r.status === 0 ? 'PASS' : 'FAIL (' + fails.length + ')'));
process.exit(fails.length === 0 && r.status === 0 ? 0 : 1);
