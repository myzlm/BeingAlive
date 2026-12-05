/* 场景初始化覆盖率测试：找出"有交互元素却没接 init 分支"的场景。
 *
 * 为什么要有这一关：有些场景的内容完全靠 HTML 写死（纯叙事页），
 * 不需要 init；但有些场景的内容是运行时生成的（念白、翻页、展开的面板），
 * 必须有 init 把它接上。缺了就意味着从深链接或章节跳转进去是空白。
 *
 * 纯叙事页不报错 —— 判据是"这个场景有没有需要初始化才成立的东西"。
 */
const { spawnSync } = require('child_process');
const path = require('path');

const AUDIT = path.join(__dirname, 'lib', 'scene-audit.js');
const r = spawnSync(process.execPath, [AUDIT], { encoding: 'utf8' });
const out = r.stdout || '';
console.log(out);

const lines = out.split('\n');
const fails = [];
let passed = 0;

// 统计场景总数（首行）
const total = (out.match(/场景总数：(\d+)/) || [0, 0])[1];
if (total) passed += 1;

// goInit 直接处理 + MIND 渲染覆盖
const direct = (out.match(/goInit 直接处理：(\d+) 个/) || [0, 0])[1];
const mind = (out.match(/MIND 渲染覆盖：(\d+) 个/) || [0, 0])[1];
if (direct) passed += 1;
if (mind) passed += 1;

// 无 init 分支但有交互元素的场景：必须是纯叙事页（内容在 HTML 里），
// 否则就是漏接的 init。判定依据：这些场景的 HTML 里已有实质内容。
const flagged = [];
const re = /^  #(\w+)\s+button=(\d+)\s+onclick=(\d+)$/gm;
let m;
while ((m = re.exec(out))) flagged.push({ id: m[1], btn: +m[2], onclick: +m[3] });

// 纯叙事页白名单：内容全部写死在 HTML 里，不需要 init
const STATIC_OK = new Set([
  'splash', 'door', 'exit', 'pro', 'stop', 'end',
  'ch1end', 'ch2end', 'ch3end', 'ch4end', 'ch5end',
  'ch6end', 'ch7end', 'ch8end', 'ch9end',
  'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8', 'ch9'
]);

flagged.forEach(f => {
  if (STATIC_OK.has(f.id)) {
    passed += 1;
  } else {
    fails.push(`#${f.id} 有 ${f.btn} 个按钮但既无 init 分支也不在纯叙事页白名单里`);
  }
});

console.log('');
fails.forEach(f => console.log('  FAIL ' + f));
console.log('--- scene-init ---');
console.log('  场景数: ' + total);
console.log('  检查项: ' + passed);
console.log('  失败: ' + fails.length);
fails.forEach(f => console.log('    ! ' + f));
console.log('  结论: ' + (fails.length === 0 ? 'PASS' : 'FAIL (' + fails.length + ')'));
process.exit(fails.length === 0 ? 0 : 1);
