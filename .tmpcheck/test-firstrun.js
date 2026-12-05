/* 真实玩家路径验收：第一次进来 → 封面 → 门口 → 序章。
   自动化断言测不到"手感"，这一关专门看画面对不对。 */
const { launch, Suite, sleep } = require('./lib/harness');
const path = require('path');
(async () => {
  const t = new Suite('首次进入');
  const h = await launch({ port: 9413, profile: 'profileFirst', width: 1000, height: 1400 });
  await t.attach(h);
  const FILE = 'file:///' + path.resolve(__dirname, '..', 'index.html').replace(/\\/g, '/');

  // 清掉存档，模拟全新玩家
  await h.ev(`localStorage.clear(); location.href='${FILE}'; void 0`);
  await sleep(400);
  await h.ev(`location.reload(); void 0`);
  await sleep(2000);

  await t.eq('首次进入落在封面', `current`, 'splash');
  await t.eq('封面是当前画面', `(document.querySelector('.scene.active')||{}).id`, 's-splash');
  await t.true('封面有封面图', `!!document.querySelector('.splashimg')`);
  await t.has('封面有那行字', `document.querySelector('.splashline').innerText`, '八个人');
  await h.shot('first-01-splash.png');

  // 点"推门"
  await h.ev(`document.querySelector('#s-splash .acts button').click(); void 0`);
  await sleep(900);
  await t.eq('推门后到门口', `current`, 'door');
  await t.eq('门口是当前画面', `(document.querySelector('.scene.active')||{}).id`, 's-door');
  await t.true('门口有"我进去"按钮', `!!document.getElementById('freshBtn')`);
  await t.true('门口停按钮隐藏', `!document.getElementById('stopBtn').classList.contains('show')`);
  await h.shot('first-02-door.png');

  // 点"我进去"——正式入口是入院登记（九题），序章在登记之后
  await h.ev(`document.getElementById('freshBtn').click(); void 0`);
  await sleep(1000);
  await t.eq('进入后到入院登记', `current`, 'form');
  await t.eq('登记页是当前画面', `(document.querySelector('.scene.active')||{}).id`, 's-form');
  await t.true('登记页有姓名栏', `!!document.getElementById('fName')`);
  await t.has('登记页标题', `document.getElementById('sheet').innerText`, '入院登记');
  await h.shot('first-03-form.png');

  // 重新载入整页：同 URL 的 location.href 不会真的导航，加个假 query 强制刷新
  const hardReload = async () => {
    await h.ev(`location.href='${FILE}?r=' + Date.now(); void 0`);
    await sleep(2200);
  };

  // 已存档玩家：重进停在门口，由玩家点「接着上次」决定要不要继续——
  // 恢复是门口屏的职责，不是自动跳。
  // 注意：save() 在 current==='splash' 时会跳过，所以先离开封面再存。
  await h.ev(`localStorage.clear(); go('form'); void 0`);
  await sleep(700);
  await h.ev(`(function(){save();})(); void 0`);
  await sleep(200);
  await t.true('存档已写入 form', `(function(){var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return d&&d.scene==='form';})()`);
  await hardReload();
  await t.true('重进停在门口（不自动跳）', `current==='door'`);
  await t.true('门口是当前画面', `(document.querySelector('.scene.active')||{}).id==='s-door'`);
  await t.true('刷新不覆盖存档', `(function(){var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return d&&d.scene==='form';})()`);
  await t.true('门口显示"接着上次"', `document.getElementById('resumeSave').style.display!=='none'`);

  // 点「接着上次」→ 应回到登记页并保留进度
  await h.ev(`document.getElementById('resumeSave').click(); void 0`);
  await sleep(900);
  await t.true('点接着上次回到登记页', `current==='form'`);
  await t.true('登记页是当前画面', `(document.querySelector('.scene.active')||{}).id==='s-form'`);
  await t.has('门口显示存档位置', `document.getElementById('saveLine').innerText`, '进度只留在这台设备上');
  await h.shot('first-04-resume.png');

  const code = await t.close(h);
  process.exit(code);
})();
