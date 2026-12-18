/* 前半程守门人：登记表 → 序章五个道具 → 电脑 → 卷一至卷五 → 章节进度按钮。
 *
 * 独有职责：序章的鞋盒/便利贴/手机/钥匙，以及「还有 N 样」按钮机制
 * （syncChapter 做的事——玩家看过几样，卷首页的按钮就该说"还有 N 样"）。
 * 深链接全扫由 test-deeplink 负责，这里不重复。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('前半程');
  const h = await launch({ port: 9426, profile: 'profileFull2', width: 1100, height: 1500 });
  await t.attach(h);

  console.log('\n=== 1. 登记表 ===');
  await h.ev(`localStorage.clear(); go('door'); void 0`); await sleep(600);
  await h.ev(`document.getElementById('freshBtn').click(); void 0`); await sleep(900);
  await h.ev(`document.getElementById('fName').value='ZM'; document.getElementById('fAge').value='30'; document.getElementById('startBtn').click(); void 0`);
  await sleep(700);
  await t.true('九题开始', `!!document.getElementById('opts')`);
  await t.gte('第一题有选项', await h.ev(`document.querySelectorAll('#opts .opt').length`), 3);
  for (let q = 0; q < 9; q++) {
    await h.ev(`document.querySelectorAll('#opts .opt')[${q % 4}].click(); void 0`);
    await sleep(500);
  }
  await sleep(1200);
  await t.true('结果页出现', `!!document.getElementById('resultWrap')`);
  await t.gte('结果页有内容', await h.ev(`document.getElementById('resultWrap').innerText.length`), 10);

  console.log('\n=== 2. 序章五个道具 ===');
  const PRO = [['pro', 's-pro'], ['box', 's-box'], ['note', 's-note'], ['phone', 's-phone'], ['key', 's-key'], ['end', 's-end']];
  for (const [sc, sec] of PRO) {
    await h.ev(`go('${sc}'); void 0`);
    /* 等转场落地（240ms 才加 .active），最多等 2.5 秒，避免机器忙时误报 */
    let ok = false;
    for (let w = 0; w < 25 && !ok; w++) {
      await sleep(100);
      ok = await h.ev(`current==='${sc}' && !!document.querySelector('.scene.active') && document.querySelector('.scene.active').id==='${sec}'`);
    }
    await t.true('序章 ' + sc + ' 画面正确', `current==='${sc}' && document.querySelector('.scene.active').id==='${sec}'`);
  }
  // 钥匙：柄上刻着 502（动画 1.6s 后才显示）
  await h.ev(`go('key'); void 0`); await sleep(2600);
  await t.has('钥匙柄上刻着 502', `document.getElementById('keyNarr').innerText`, '502');

  console.log('\n=== 3. 你的电脑 ===');
  await h.ev(`pcUnlocked=true; pcClues=['readme','fft','stat','grep']; initPC(); void 0`); await sleep(700);
  await t.gte('目录树有内容', await h.ev(`document.getElementById('pcTree').innerText.length`), 10);
  await t.gte('电脑有输出', await h.ev(`document.getElementById('pcOut').innerText.length`), 10);

  console.log('\n=== 4. 逐卷走一遍（章节进度按钮）===');
  const chapters = [
    ['ch1', ['uniform', 'essay', 'score', 'mp3', 'note2'], '拆 开'],
    ['ch2', ['ledger', 'pill', 'lip', 'wechat', 'ticket2'], '翻 开'],
    ['ch3', ['phone3', 'shoe3', 'card3', 'parcel3'], '按 一 下'],
    ['ch4', ['pill4', 'pass4', 'voice4'], '翻 开'],
    ['ch5', ['voice5'], '拿 起']
  ];
  for (const [home, items, label] of chapters) {
    await h.ev(`go('${home}'); void 0`); await sleep(500);
    for (const it of items) { await h.ev(`go('${it}'); void 0`); await sleep(340); }
    await h.ev(`go('${home}'); void 0`); await sleep(500);
    const btn = String(await h.ev(`document.getElementById('${home}Go').innerText`));
    // 全部看过后按钮应变成"都 看 过 了"
    await t.true(home + ' 看完后按钮变成「都看过」', btn.indexOf('都 看 过 了') >= 0);
    // 还没看全时按钮应显示还剩几样
    await h.ev(`seenItem['${items[0]}']=false; go('${home}'); void 0`); await sleep(400);
    await h.ev(`syncChapter('${home}',${home.toUpperCase()},'${home}Go','${label}'); void 0`);
    await sleep(200);
    const btn2 = String(await h.ev(`document.getElementById('${home}Go').innerText`));
    if (items.length === 1) {
      // 只有一件物品时没有中间态：一件都没看 = 首标签，看过了 = 都看过
      await t.true(home + ' 单件卷未看时显示首标签', btn2.indexOf(label.replace(/\s+/g, '')) >= 0 || btn2.replace(/\s+/g, '') === label.replace(/\s+/g, ''));
    } else {
      await t.true(home + ' 未看完时显示剩余数', btn2.indexOf('还 有') >= 0);
    }
  }

  console.log('\n=== 5. 存档往返 ===');
  await h.ev(`go('voice4'); void 0`); await sleep(500);
  await t.eq('存档记录场景', `JSON.parse(localStorage.getItem('beingalive.save.v1')).scene`, 'voice4');
  await t.eq('恢复点回卷四', `sceneToResume(JSON.parse(localStorage.getItem('beingalive.save.v1')))`, 'ch4');
  await t.gte('已看过的物件被记录', await h.ev(`Object.keys(seenItem).length`), 5);

  const code = await t.close(h);
  process.exit(code);
})();
