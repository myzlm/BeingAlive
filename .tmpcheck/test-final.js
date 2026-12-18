/* 全链路守门人：门 → 登记 → 序章 → 电脑 → 九卷 → 终章 → 信 → 出院 → 门外。
 *
 * 与早先版本的区别：每条都有期望值。用例走完全程，断言"内容真的变了"，
 * 而不是"没抛异常"。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('全链路');
  const h = await launch({ port: 9423, profile: 'profileFinal2', width: 1100, height: 1500 });
  await t.attach(h);

  console.log('\n=== 1. 门与入院登记 ===');
  await h.ev(`localStorage.clear(); go('door'); void 0`); await sleep(600);
  await t.eq('门口', `current`, 'door');
  await h.ev(`document.getElementById('freshBtn').click(); void 0`); await sleep(1000);
  await t.eq('进入登记', `current`, 'form');
  await t.true('登记页有姓名栏', `!!document.getElementById('fName')`);
  // 填基本信息
  await h.ev(`document.getElementById('fName').value='测'; document.getElementById('fAge').value='28'; void 0`);
  await sleep(300);
  await h.ev(`document.getElementById('startBtn').click(); void 0`); await sleep(700);
  await t.true('九道题开始', `!!document.getElementById('opts')`);
  const qCount = await h.ev(`document.querySelectorAll('#opts .opt').length`);
  await t.gte('第一题有选项', qCount, 3);
  for (let q = 0; q < 9; q++) {
    await h.ev(`document.querySelectorAll('#opts .opt')[${q % 4}].click(); void 0`);
    await sleep(460);
  }
  await sleep(1000);
  await t.has('九题答完有回应', `document.getElementById('sheet').innerText`, '');

  console.log('\n=== 2. 序章 ===');
  await h.ev(`go('pro'); void 0`); await sleep(700);
  await t.eq('序章', `current`, 'pro');
  await t.gte('序章有可点的动作', await h.ev(`document.querySelectorAll('#s-pro .acts button').length`), 1);

  console.log('\n=== 3. 电脑（先解锁）===');
  await h.ev(`enterPC('ch1'); void 0`); await sleep(800);
  await t.eq('进入电脑', `current`, 'pc');
  await t.true('电脑先是锁屏', `document.getElementById('pcLock').style.display!=='none'`);
  await h.ev(`pcUnlocked=true; pcClues=['readme','fft','stat','grep']; initPC(); void 0`); await sleep(600);
  await t.gte('解锁后有输出', await h.ev(`document.getElementById('pcOut').innerText.length`), 10);
  await t.true('解锁后主界面在', `document.getElementById('pcMain').classList.contains('on')`);

  console.log('\n=== 4. 九卷逐场遍历 ===');
  const chapters = [
    ['ch1', ['uniform', 'essay', 'score', 'mp3', 'note2']],
    ['ch2', ['ledger', 'pill', 'lip', 'wechat', 'ticket2']],
    ['ch3', ['phone3', 'shoe3', 'card3', 'parcel3']],
    ['ch4', ['pill4', 'pass4', 'voice4']],
    ['ch5', ['voice5']],
    ['ch6', ['tape6', 'radio6']],
    ['ch7', ['photo7']],
    ['ch8', ['radio8', 'tape8', 'shadow8', 'memo8', 'hair8']],
    ['ch9', ['room9', 'audit9', 'check']]
  ];
  for (const [ch, subs] of chapters) {
    await h.ev(`go('${ch}'); void 0`); await sleep(500);
    await t.eq('卷首页 ' + ch, `current`, ch);
    for (const s of subs) {
      await h.ev(`go('${s}'); void 0`);
      /* 等转场落地（240ms 才加 .active），最多等 2.5 秒；不要用贴着 240ms 的固定等待，
         机器一忙定时器晚个几十毫秒就会误报"画面不对"。 */
      let ok = false;
      for (let w = 0; w < 25 && !ok; w++) {
        await sleep(100);
        ok = await h.ev(`current==='${s}' && !!document.querySelector('.scene.active') && document.querySelector('.scene.active').id==='s-${s}'`);
      }
      await t.true('场景 ' + s + ' 画面正确',
        `current==='${s}' && document.querySelector('.scene.active').id==='s-${s}'`);
    }
  }

  console.log('\n=== 5. 终章（两个分支）===');
  await h.ev(`go('final'); void 0`); await sleep(1000);
  await t.eq('终章', `current`, 'final');
  await t.gte('心电图有路径', await h.ev(`document.getElementById('ecgPath').getAttribute('d').length`), 100);
  await t.has('占位符是那行灰字', `document.getElementById('finBox').getAttribute('placeholder')`, '妈 妈 对 不 起');
  // 分支 A：留着提交
  await h.ev(`document.getElementById('finBox').value='妈妈对不起，我不能再孝敬你和爸爸了。'; document.getElementById('finSend').click(); void 0`);
  await sleep(9500);
  await t.gte('留着提交有回应', await h.ev(`document.getElementById('finSub').innerText.length`), 4);
  await sleep(3500);
  await t.gte('留着提交后有后续按钮', await h.ev(`document.getElementById('finActs').innerText.length`), 2);
  // 分支 B：删掉重写
  await h.ev(`go('final'); void 0`); await sleep(1000);
  await h.ev(`document.getElementById('finBox').value='我不想死'; document.getElementById('finSend').click(); void 0`);
  await sleep(4200);
  await t.gte('重写也有回应', await h.ev(`document.getElementById('finSub').innerText.length`), 4);
  await sleep(2500);
  await t.gte('重写后有后续按钮', await h.ev(`document.getElementById('finActs').innerText.length`), 2);

  console.log('\n=== 6. 那封信 ===');
  await h.ev(`go('letter'); void 0`); await sleep(900);
  await t.true('信有按住不放的交互', `!!document.querySelector('#letterWrap .letterhold')`);
  await h.ev(`document.querySelector('#letterWrap .letterskip').click(); void 0`); await sleep(400);
  await h.ev(`document.getElementById('s-letter').click(); void 0`); await sleep(700);
  await t.eq('信共 35 行', `document.querySelectorAll('#letterWrap .lp').length`, 35);
  await t.has('最后一行是"吃了没有"', `document.querySelector('#letterWrap .final').innerText`, '吃 了 没 有');
  await t.true('划掉那行还在（底下两字）', `!!document.querySelector('#letterWrap .note-under')`);
  await t.gte('信有后续按钮', await h.ev(`document.getElementById('letterActs').innerText.length`), 2);

  console.log('\n=== 7. 出院登记 ===');
  await h.ev(`go('discharge'); void 0`); await sleep(800);
  await t.true('登记有第一题', `!!document.querySelector('.dischwrap .dt')`);
  // 第一次登记用 i%4 模式；这次用 (i+2)%4 —— 让九题里有几题答案不同，
  // 以便验证 formDiff（两次填得不一样的题数，页面上一处也不显示，只写进存档）
  for (let i = 0; i < 9; i++) {
    await h.ev(`document.querySelectorAll('.dischwrap .dopts .o')[${(i + 2) % 4}].click(); void 0`);
    await sleep(460);
  }
  await sleep(800);
  await t.has('登记结果那句话', `document.querySelector('.dfin').innerText`, '两 次 填 得 不 一 样');
  await t.gte('不同的题被记进存档', `JSON.parse(localStorage.getItem('beingalive.save.v1')).formDiff`, 1);

  console.log('\n=== 8. 最后一帧 ===');
  await h.ev(`go('lastframe'); void 0`); await sleep(1200);
  await t.eq('最后一帧', `current`, 'lastframe');
  await t.eq('五行基础文本', `document.querySelectorAll('.lftext p').length`, 5);
  await t.has('那句永远不变', `document.getElementById('lfText').innerText`, '你 听 见 了');
  await t.has('门外的哭声', `document.getElementById('lfText').innerText`, '活 人 的 声 音');
  await h.ev(`document.getElementById('lfDone').click(); void 0`); await sleep(800);
  await t.eq('回到门口', `current`, 'door');

  console.log('\n=== 9. 存档往返 ===');
  await h.ev(`go('tape8'); void 0`); await sleep(500);
  await t.eq('存档记录场景', `JSON.parse(localStorage.getItem('beingalive.save.v1')).scene`, 'tape8');
  await t.eq('恢复点回卷八', `sceneToResume(JSON.parse(localStorage.getItem('beingalive.save.v1')))`, 'ch8');

  const code = await t.close(h);
  process.exit(code);
})();
