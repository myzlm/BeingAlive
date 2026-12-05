/* 卷四与卷五守门人：七天药盒 / 存折红纸包 / 一条语音 / 老人机 48 条语音。
 *
 * 卷四卷五的共同点：都要"读出来"才有意义——药盒靠标签字变大推服药时间，
 * 存折靠红纸包，语音靠一条一条听。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('卷四与卷五');
  const h = await launch({ port: 9428, profile: 'profileCh45', width: 1100, height: 1500 });
  await t.attach(h);

  console.log('\n=== 卷四：七天药盒 ===');
  await h.ev(`go('pill4'); void 0`); await sleep(800);
  await t.eq('药盒七格', `document.querySelectorAll('#p4Grid .p4cell').length`, 7);
  // 药盒要看出端倪：点三格 + 盒盖条子 + 药瓶，"还有一样"才出现
  await h.ev(`p4Tap(0); void 0`); await sleep(400);
  await t.gte('点格有标签', await h.ev(`document.getElementById('p4Tag').innerText.length`), 2);
  await h.ev(`p4Tap(1); void 0`); await sleep(300);
  await h.ev(`p4Tap(2); void 0`); await sleep(400);
  await h.ev(`document.getElementById('p4Foot').click(); void 0`); await sleep(700);
  await t.gte('药盒说明有内容', await h.ev(`document.getElementById('p4LeafWrap').innerText.length`), 10);
  await t.has('药房条子写了那行警示', `document.getElementById('p4LeafWrap').innerText`, '不 可 与 阿 司 匹 林');
  await h.ev(`document.getElementById('p4Bottle').click(); void 0`); await sleep(6500);
  await t.gte('药瓶叙述有内容', await h.ev(`document.getElementById('pill4Narr').innerText.length`), 10);
  await t.true('药盒后可继续', `!document.getElementById('pill4Next').classList.contains('hidden')`);

  console.log('\n=== 卷四：存折与红纸包 ===');
  await h.ev(`go('pass4'); void 0`); await sleep(800);
  await t.true('红纸包在', `!document.getElementById('redPack').classList.contains('hidden')`);
  await h.ev(`document.getElementById('redPack').click(); void 0`); await sleep(500);
  await t.gte('红纸包有叙述', await h.ev(`document.getElementById('pass4Narr').innerText.length`), 10);
  await h.ev(`document.getElementById('p4Last').click(); void 0`); await sleep(4600);
  await t.gte('存折最后有叙述', await h.ev(`document.getElementById('pass4Narr').innerText.length`), 10);

  console.log('\n=== 卷四：一条语音 ===');
  await h.ev(`go('voice4'); void 0`); await sleep(800);
  await h.ev(`document.getElementById('v4Bar').click(); void 0`); await sleep(1400);
  await t.gte('语音开始出字幕', await h.ev(`document.getElementById('v4Subs').children.length`), 1);
  for (let i = 0; i < 40; i++) {
    const n = await h.ev(`document.getElementById('v4Subs').children.length`);
    if (n >= 16) break;
    await h.ev(`document.getElementById('v4Bar').click(); void 0`);
    await sleep(200);
  }
  await sleep(3400);
  await t.gte('字幕到 16 条', await h.ev(`document.getElementById('v4Subs').children.length`), 16);
  await t.gte('语音有叙述', await h.ev(`document.getElementById('voice4Narr').innerText.length`), 10);

  console.log('\n=== 卷四完结 ===');
  await h.ev(`go('ch4end'); void 0`); await sleep(900);
  await t.gte('ch4end 有静止行', await h.ev(`document.querySelectorAll('#s-ch4end .still div').length`), 1);

  console.log('\n=== 卷五：老人机 ===');
  await h.ev(`go('voice5'); void 0`); await sleep(900);
  await h.ev(`document.querySelectorAll('#opList .opitem')[0].click(); void 0`); await sleep(1500);
  await t.eq('先只给三条', `document.querySelectorAll('#opList .opitem').length`, 3);
  // 听了三条才展开全部四十八条——"多听几遍才看得到更多"是这个卷的机制
  await h.ev(`document.querySelectorAll('#opList .opitem')[1].click(); void 0`); await sleep(1500);
  await h.ev(`document.querySelectorAll('#opList .opitem')[2].click(); void 0`); await sleep(1600);
  await sleep(1200);
  await t.gte('三条之后展开', await h.ev(`document.querySelectorAll('#opList .opitem').length`), 48);
  await t.true('第 48 条在', `!!document.querySelector('#opList .opitem[data-i="48"]')`);
  await h.ev(`document.querySelector('#opList .opitem[data-i="48"]').click(); void 0`); await sleep(600);
  await t.gte('第 48 条有叙述', await h.ev(`document.getElementById('voice5Narr').innerText.length`), 10);

  console.log('\n=== 卷五：通话记录 ===');
  await h.ev(`document.getElementById('opBtnCall').click(); void 0`); await sleep(600);
  await t.gte('通话记录有条目', await h.ev(`document.querySelectorAll('#opList .opitem').length`), 5);
  await t.true('有一条是错的', `!!document.querySelector('#opList .opitem.wrong')`);
  await h.ev(`document.querySelector('#opList .opitem.wrong').click(); void 0`); await sleep(500);
  await t.gte('错的那条有叙述', await h.ev(`document.getElementById('voice5Narr').innerText.length`), 10);
  await t.true('语音后可继续', `!document.getElementById('voice5Next').classList.contains('hidden')`);

  console.log('\n=== 卷五完结 ===');
  await h.ev(`go('ch5end'); void 0`); await sleep(900);
  await t.gte('ch5end 有静止行', await h.ev(`document.querySelectorAll('#s-ch5end .still div').length`), 1);
  await t.gte('ch5end 有标题卡', await h.ev(`document.querySelector('#s-ch5end .titlecard .t').innerText.length`), 2);

  console.log('\n=== 章节同步按钮 ===');
  for (const c of ['ch1', 'ch2', 'ch3', 'ch4', 'ch5']) {
    await h.ev(`go('${c}'); void 0`); await sleep(500);
    await t.gte(c + ' 按钮有文案', await h.ev(`document.getElementById('${c}Go').innerText.length`), 2);
  }

  const code = await t.close(h);
  process.exit(code);
})();
