/* v5 功能守门人：念白 / 卷二冰箱支线 / 卷三玄关支线 / 归档 / 复诊 / 索引 / 存档往返。
 *
 * 关键区别：每条断言都有明确期望值，不符即失败、退出码非 0。
 * 早先这个脚本只打印不断言，"0 错误"只等于"没抛异常"——
 * 功能退化（比如动态结局因 id 写错而一次没生效）它照样全过。
 * 那不是防线，是装饰。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('v5 功能');
  const h = await launch({ port: 9421, profile: 'profileV5b', width: 1000, height: 1400 });
  await t.attach(h);

  console.log('\n=== 1. 念白机制 ===');
  await h.ev(`mindLog={}; go('ch1'); void 0`); await sleep(600);
  await t.eq('念白已渲染', `!!document.getElementById('mindRow-ch1')`, true);
  await t.eq('念白选项三个', `document.querySelectorAll('#mindRow-ch1 button').length`, 3);
  await t.has('念白标题', `document.getElementById('mind-ch1').innerText`, '此 刻 你 在 想 什 么');

  await h.ev(`document.querySelectorAll('#mindRow-ch1 button')[1].click(); void 0`); await sleep(400);
  await t.eq('已选第2项', `mindLog['ch1']`, 1);
  await t.true('解释区已显示', `document.getElementById('mindNote-ch1').classList.contains('show')`);
  await t.has('解释含术语标签', `document.getElementById('mindNote-ch1').innerText`, '悬 置');
  await t.eq('标签元素存在', `document.querySelectorAll('#mindNote-ch1 .tag').length`, 1);
  await t.true('已选项高亮', `document.querySelectorAll('#mindRow-ch1 button.on').length===1`);

  // 重进该卷，已选的应保持（不能退回未选态）
  await h.ev(`go('ch1'); void 0`); await sleep(500);
  await t.eq('重进后仍记录', `mindLog['ch1']`, 1);
  await t.true('重进后显示已选态', `document.querySelectorAll('#mindRow-ch1 button.on').length===1`);

  console.log('\n=== 2. 卷二支线：冰箱上的小票 ===');
  await h.ev(`go('ticket2'); void 0`); await sleep(600);
  await t.eq('磁铁在', `!!document.getElementById('tkMagnet')`, true);
  await t.eq('磁铁压着小票', `document.querySelectorAll('#tkTickets .tk').length`, 0);
  await h.ev(`document.getElementById('tkMagnet').click(); void 0`); await sleep(500);
  await t.eq('移开磁铁后三张票', `document.querySelectorAll('#tkTickets .tk').length`, 3);
  // 三张票的日期必须都可见（日期是这一关的钥匙）
  await t.has('票1日期', `document.getElementById('tkTickets').innerText`, '11 月 27 日');
  await t.has('票2日期', `document.getElementById('tkTickets').innerText`, '11 月 28 日');
  await t.has('票3日期', `document.getElementById('tkTickets').innerText`, '12 月 1 日');
  await h.ev(`document.getElementById('tkT2').click(); void 0`); await sleep(500);
  await t.has('小票2有叙述', `document.getElementById('tkNarr').innerText.length>10`, true);
  await h.ev(`document.getElementById('tkOpen').click(); void 0`); await sleep(500);
  await t.true('冰箱内部已打开', `document.getElementById('tkInside').classList.contains('on')`);
  await t.has('冰箱内容提到12月1日', `document.getElementById('tkInside').innerText`, '12 月 1 日');
  await h.ev(`document.getElementById('tkBook').click(); void 0`); await sleep(500);
  await t.true('账本已显示', `document.getElementById('tkLedger').style.display!=='none'`);
  await t.has('账本含12月1日提示', `document.getElementById('tkLedger').innerText`, '12 月 1 日');

  console.log('\n=== 3. 卷三支线：玄关的纸箱 ===');
  await h.ev(`go('parcel3'); void 0`); await sleep(600);
  await t.eq('凭条在', `!!document.getElementById('pxCode')`, true);
  await h.ev(`document.getElementById('pxOpen').click(); void 0`); await sleep(500);
  await t.true('已取出印章显示', `document.getElementById('pxStamp').style.display!=='none'`);
  await t.has('代收人签名', `document.getElementById('pxSign').innerText`, '李');
  await h.ev(`document.getElementById('pxRead').click(); void 0`); await sleep(500);
  await t.has('妈妈纸条内容', `document.getElementById('pxNarr').innerText`, '别 动');
  await t.has('纸条提到尺码', `document.getElementById('pxNarr').innerText`, '尺 码');

  console.log('\n=== 4. 归档（九件）===');
  await h.ev(`aud9Choice={}; go('audit9'); void 0`); await sleep(600);
  await t.eq('九宫格九件', `document.querySelectorAll('#aud9Grid .aud9c').length`, 9);
  await t.true('未完成时下一按钮隐藏', `document.getElementById('aud9Next').classList.contains('hidden')`);
  await t.true('未完成时汇总隐藏', `document.getElementById('aud9Sum').style.display==='none'`);
  await h.ev(`document.getElementById('aujuan').click(); void 0`); await sleep(400);
  await t.eq('展开后四个去处', `document.querySelectorAll('#auOpts button').length`, 4);
  await h.ev(`document.querySelectorAll('#auOpts button')[0].click(); void 0`); await sleep(400);
  await t.eq('已记录选择', `aud9Choice['juan']`, 0);
  await t.true('该件标记完成', `document.getElementById('aujuan').classList.contains('done')`);
  await h.ev(`(function(){var ks=['zhang','cidai','zhao','yao','shouji','juance','xiang','wo'];ks.forEach(function(k){auSet(k,0,null);});return 1;})()`);
  await sleep(600);
  await t.eq('九件全归档', `Object.keys(aud9Choice).length`, 9);
  await t.true('汇总已显示', `document.getElementById('aud9Sum').style.display!=='none'`);
  await t.has('汇总含念头分布', `document.getElementById('aud9Sum').innerText`, '分 布');
  await t.true('下一按钮已显示', `!document.getElementById('aud9Next').classList.contains('hidden')`);
  await t.eq('九件都标完成', `document.querySelectorAll('#aud9Grid .aud9c.done').length`, 9);

  console.log('\n=== 5. 复诊节点 ===');
  await h.ev(`go('check'); void 0`); await sleep(600);
  await t.eq('第一题选项五个', `document.querySelectorAll('#chkOpts button').length`, 5);
  await t.true('有跳过出口', `!!document.getElementById('chkSkip')`);
  await h.ev(`document.querySelectorAll('#chkOpts button')[0].click(); void 0`); await sleep(900);
  await t.has('出现回应', `document.getElementById('chkBody').innerText`, '你 没 睡');
  await t.true('下一按钮出现', `!document.getElementById('chkNext').classList.contains('hidden')`);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(600);
  await t.eq('进入第二题', `document.querySelectorAll('#chkOpts button').length`, 5);
  await t.eq('题号推进', `chkIdx`, 1);
  // 高风险：第二题选"有过好几次"
  await h.ev(`document.querySelectorAll('#chkOpts button')[2].click(); void 0`); await sleep(900);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(600);
  await t.eq('进入第三题', `chkIdx`, 2);
  await h.ev(`document.querySelectorAll('#chkOpts button')[4].click(); void 0`); await sleep(900);
  await t.has('第三题回应（病识感丧失）', `document.getElementById('chkBody').innerText`, '病 识 感 丧 失');
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(800);
  await t.true('签名按钮出现', `!!document.getElementById('chkSign')`);
  await h.ev(`document.getElementById('chkSign').click(); void 0`); await sleep(500);
  await t.true('高风险出热线', `document.getElementById('chkBody').innerText.indexOf('010-82951332')>=0`);
  await t.has('热线第二个号', `document.getElementById('chkBody').innerText`, '400-161-9995');
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(800);
  await t.eq('到终章', `current`, 'final');

  console.log('\n=== 6. 索引页 ===');
  await h.ev(`go('index'); void 0`); await sleep(600);
  await t.eq('索引九行', `document.querySelectorAll('#idxWrap .idxrow').length`, 9);
  await t.true('额外信息显示', `document.getElementById('idxExtra').style.display!=='none'`);
  await t.has('索引含念白统计', `document.getElementById('idxExtra').innerText`, '悬 置');
  await t.has('索引含归档统计', `document.getElementById('idxExtra').innerText`, '已 归 档');

  console.log('\n=== 7. 流程连通 ===');
  await h.ev(`go('audit9'); go('check'); void 0`); await sleep(400);
  await t.eq('audit9 → check', `current`, 'check');
  await h.ev(`go('final'); void 0`); await sleep(600);
  await t.eq('check → final', `current`, 'final');
  await t.true('终章已初始化', `typeof finStage!=='undefined' && finStage===0`);

  console.log('\n=== 8. 存档往返 ===');
  await h.ev(`(function(){go('audit9');var ks=['juan','zhang','cidai','zhao','yao','shouji','juance','xiang','wo'];ks.forEach(function(k){auSet(k,0,null);});return 1;})()`);
  await sleep(500);
  await h.ev(`save(); void 0`);
  await sleep(200);
  const dumped = JSON.parse(await h.ev(`localStorage.getItem('beingalive.save.v1')`));
  await t.true('存档含 mindLog', !!(dumped && dumped.mindLog));
  await t.true('存档含 aud9Choice', !!(dumped && dumped.aud9Choice));
  await t.eq('存档里九件都在', Object.keys(dumped.aud9Choice || {}).length, 9);
  await h.ev(`mindLog={}; aud9Choice={}; applySave(loadSave()); void 0`);
  await t.eq('applySave 恢复九件', `Object.keys(aud9Choice).length`, 9);
  await h.ev(`go('audit9'); void 0`); await sleep(500);
  await t.eq('归档UI复原九件', `document.querySelectorAll('#aud9Grid .aud9c.done').length`, 9);

  const code = await t.close(h);
  process.exit(code);
})();
