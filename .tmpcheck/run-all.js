/* 统一测试入口：一条命令跑完全部关卡。
 *
 *   node .tmpcheck/run-all.js          跑全部
 *   node .tmpcheck/run-all.js structure 只跑名字里含 "structure" 的
 *
 * 任何一关失败，退出码非 0。这一条很重要：
 * 早先的脚本只会打印，"0 错误"不等于通过。现在退出码才是唯一的裁决。
 */
const { spawn } = require('child_process');
const path = require('path');

const SUITES = [
  ['static', 'test-static.js', '静态审计（引用完整性 · 空 catch · 死代码）'],
  ['sceneinit', 'test-scene-init.js', '场景初始化覆盖率（漏接 init 的场景）'],
  ['structure', 'test-structure.js', '结构审计（87 项）'],
  ['firstrun', 'test-firstrun.js', '首次进入与续玩（20 项）'],
  ['v5', 'test-v5.js', '第五版功能（61 项）'],
  ['final', 'test-final.js', '全链路（72 项）'],
  ['full', 'test-full.js', '前半程（26 项）'],
  ['ch45', 'test-ch45.js', '卷四与卷五（28 项）'],
  ['ch6789', 'test-ch6789.js', '卷六至卷九（28 项）'],
  ['pc', 'test-pc.js', '电脑尾巴（18 项）'],
  ['deeplink', 'test-deeplink.js', '深链接全扫（66 项）'],
  ['directentry', 'test-directentry.js', '深链接直达（跳过入场延迟）'],
  ['experience', 'test-experience.js', '游玩体验（入场节奏 · 可跳过 · 重访 · 滚动 · 安全出口）'],
  ['a11y', 'test-a11y.js', '键盘与无障碍可达性（8 项）'],
  ['myjm', 'test-myjm.js', '门牌页 myjm（31 项）'],
  ['sweep', 'test-sweep.js', '全场景全按钮巡检（静默失效）']
];

const filter = process.argv[2];
const list = filter ? SUITES.filter(s => s[0].includes(filter) || s[1].includes(filter)) : SUITES;
if (!list.length) { console.log('没有匹配的关卡'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const results = [];
  for (const [key, file, desc] of list) {
    console.log('\n' + '='.repeat(60));
    console.log('▶ ' + key + '  ' + desc);
    console.log('='.repeat(60));
    const t0 = Date.now();
    const code = await new Promise(res => {
      const p = spawn(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
      p.on('close', c => res(c === null ? 1 : c));
    });
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    results.push({ key, desc, code, sec });
    await sleep(400);
  }

  console.log('\n' + '='.repeat(60));
  console.log('总  结');
  console.log('='.repeat(60));
  let bad = 0;
  results.forEach(r => {
    const ok = r.code === 0;
    if (!ok) bad++;
    console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + r.key.padEnd(10) + r.sec.padStart(6) + 's  ' + r.desc);
  });
  console.log('\n  ' + (results.length - bad) + '/' + results.length + ' 关通过');
  console.log('  结论: ' + (bad === 0 ? 'PASS' : 'FAIL (' + bad + ' 关失败)'));
  process.exit(bad === 0 ? 0 : 1);
})();
