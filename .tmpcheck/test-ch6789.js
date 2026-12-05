/* 卷六至卷九守门人：卷尺 / 收音机 / 照片 / 磁带 / 影子 / 备忘录 / 检测报告 / 我的房间。
 *
 * 这几卷的共同点是"要等"——收音机要转、磁带要放、影子要量、房间要逐个热点看。
 * 所以断言的重点是：交互之后，内容真的变了。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('卷六至卷九');
  const h = await launch({ port: 9427, profile: 'profileCh6789', width: 1100, height: 1500 });
  await t.attach(h);

  console.log('\n=== 卷六：卷尺与收音机 ===');
  await h.ev(`go('tape6'); void 0`); await sleep(700);
  await t.gte('卷尺有刻度', await h.ev(`document.querySelectorAll('#t6Ticks .tk').length`), 5);
  await h.ev(`document.getElementById('t6Ruler').click(); void 0`); await sleep(3800);
  await t.gte('卷尺有叙述', await h.ev(`document.getElementById('tape6Narr').innerText.length`), 10);
  await t.true('卷尺后可继续', `!document.getElementById('tape6Next').classList.contains('hidden')`);

  await h.ev(`go('radio6'); void 0`); await sleep(700);
  await h.ev(`document.getElementById('t6Radio').click(); void 0`); await sleep(1200);
  await t.gte('收音机有频率', await h.ev(`document.getElementById('t6Freq').innerText.length`), 2);
  await h.ev(`document.getElementById('t6Book').click(); void 0`); await sleep(4600);
  await t.gte('电池小本子有内容', await h.ev(`document.getElementById('t6BookFoot').innerText.length`), 5);
  await t.true('收音机后可继续', `!document.getElementById('radio6Next').classList.contains('hidden')`);

  console.log('\n=== 卷七：照片 ===');
  await h.ev(`go('photo7'); void 0`); await sleep(700);
  await h.ev(`document.getElementById('p7Scratch').click(); void 0`); await sleep(4200);
  await t.gte('照片有叙述', await h.ev(`document.getElementById('photo7Narr').innerText.length`), 10);
  await t.true('照片后可继续', `!document.getElementById('photo7Next').classList.contains('hidden')`);

  console.log('\n=== 卷八：收音机 / 磁带 / 影子 / 备忘录 / 检测报告 ===');
  await h.ev(`go('radio8'); void 0`); await sleep(700);
  await h.ev(`document.getElementById('t8Radio').click(); void 0`); await sleep(3600);
  await t.gte('收音机有叙述', await h.ev(`document.getElementById('radio8Narr').innerText.length`), 10);

  await h.ev(`go('tape8'); void 0`); await sleep(700);
  await t.gte('磁带波形有柱', await h.ev(`document.getElementById('t8Wave').children.length`), 5);
  await h.ev(`document.getElementById('t8Strip').click(); void 0`); await sleep(1200);
  await t.has('切到 B 面', `document.getElementById('t8TapeSide').innerText`, 'B');

  await h.ev(`go('shadow8'); void 0`); await sleep(700);
  await h.ev(`document.getElementById('t8Meas').click(); void 0`); await sleep(3600);
  await t.gte('影子测量有结果', await h.ev(`document.getElementById('t8Calc').innerText.length`), 5);

  await h.ev(`go('memo8'); void 0`); await sleep(700);
  const memoN = await h.ev(`document.getElementById('t8MemoList').children.length`);
  await t.eq('备忘录十七个版本', memoN, 17);
  await h.ev(`document.querySelectorAll('#t8MemoList .mi2')[16].click(); void 0`); await sleep(2800);
  // 第十七版只有两个字——他被裁了，最后什么也没说。这就是"哥哥"那行的伏笔。
  await t.has('第十七版是「没事。」', `document.getElementById('t8MemoBody').innerText`, '没 事');
  await t.has('版本号是 17/17', `document.getElementById('t8MemoN').innerText`, '草 稿 17');
  await t.true('备忘录后可继续', `!document.getElementById('memo8Next').classList.contains('hidden')`);

  await h.ev(`go('hair8'); void 0`); await sleep(700);
  await h.ev(`document.getElementById('t8HairFoot').click(); void 0`); await sleep(3800);
  await t.gte('检测报告有叙述', await h.ev(`document.getElementById('hair8Narr').innerText.length`), 10);
  await t.true('报告后可继续', `!document.getElementById('hair8Next').classList.contains('hidden')`);

  console.log('\n=== 卷九：我的房间（九处热点）===');
  await h.ev(`go('room9'); void 0`); await sleep(800);
  for (let i = 1; i <= 7; i++) {
    await h.ev(`r9Pick('${i}'); void 0`); await sleep(320);
  }
  await sleep(1400);
  await t.gte('热点有计数', await h.ev(`document.getElementById('r9Count').innerText.length`), 1);
  await t.gte('面板有内容', await h.ev(`document.getElementById('r9Panel').innerText.length`), 20);
  await t.true('九处后可继续', `!document.getElementById('room9Next').classList.contains('hidden')`);
  // 九处的结论里必须有一条是"八个人同时出事要 2.6×10²⁹ 个这样的家庭"
  await t.has('数量级那一结论在', `document.getElementById('r9Panel').innerText`, '2.6');

  console.log('\n=== 各卷完结屏 ===');
  for (const e of ['ch6end', 'ch7end', 'ch8end', 'ch9end']) {
    await h.ev(`go('${e}'); void 0`); await sleep(900);
    await t.gte(e + ' 有静止行', await h.ev(`document.querySelectorAll('#s-${e} .still div').length`), 1);
  }

  console.log('\n=== 存档往返 ===');
  await h.ev(`go('tape8'); void 0`); await sleep(600);
  await t.eq('存档记录场景', `JSON.parse(localStorage.getItem('beingalive.save.v1')).scene`, 'tape8');
  await t.eq('恢复点回卷八', `sceneToResume(JSON.parse(localStorage.getItem('beingalive.save.v1')))`, 'ch8');

  const code = await t.close(h);
  process.exit(code);
})();
