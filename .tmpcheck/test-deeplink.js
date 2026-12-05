/* 深链接首载：全部场景逐个独立加载，验证真正进入并完成初始化。
 *
 * 与 test-structure 的分工：那边测 12 个关键场景的"落点正确"，
 * 这边把 65 个场景全扫一遍——只要有任何一个场景的 init 忘了接，
 * 或者 id 写错，这里就会挂。
 */
const { launch, Suite, sleep } = require('./lib/harness');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const BODY = HTML.replace(/<script[\s\S]*?<\/script>/g, '');
const SCENES = [...BODY.matchAll(/<section class="scene[^"]*" id="s-([a-z0-9]+)"/g)].map(m => m[1]);

(async () => {
  const t = new Suite('深链接全扫');
  const h = await launch({ port: 9424, profile: 'profileDL2', width: 1000, height: 1400, query: '?audit=1' });
  await t.attach(h);
  const FILE = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');

  console.log('\n=== 全部 ' + SCENES.length + ' 个场景独立首载 ===');
  for (const s of SCENES) {
    await h.ev(`location.href='${FILE}#${s}'; void 0`);
    await sleep(200);
    await h.ev(`location.reload(); void 0`);
    await sleep(1150);
    const cur = await h.ev(`current`);
    const act = await h.ev(`(document.querySelector('.scene.active')||{}).id||'NONE'`);
    // 落点必须与 hash 一致，且该场景必须真的有 active
    const good = cur === s && act === 's-' + s;
    if (!good) console.log('    ! #' + s + ' → current=' + cur + ' active=' + act);
    t._rec(good, '#' + s + ' 首载正确');
  }

  const miss = JSON.parse(await h.ev(`JSON.stringify(window.__aliveMiss||[])`));
  t.same('全程无元素缺失', miss, []);

  const code = await t.close(h);
  process.exit(code);
})();
