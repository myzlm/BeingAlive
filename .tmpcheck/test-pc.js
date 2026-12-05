/* 电脑解密守门人：五段"尾巴"必须各出现对应的人名。
 *
 * 尾巴机制：玩家从不同章节回到电脑，电脑里会多出一段"上次有人动过"的痕迹。
 * 每一段对应一位家人——奶奶、外婆、爷爷、外公、爸爸。
 * 这五段是整个"亲人从未离世"诡计的暗线之一，断了游戏会少一块骨头。
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const t = new Suite('电脑尾巴');
  const h = await launch({ port: 9425, profile: 'profilePC2', width: 1000, height: 1300 });
  await t.attach(h);

  await h.ev(`pcUnlocked=true; pcClues=['readme','fft','stat','grep']; pcAccounted=true; save(); void 0`);
  await h.ev(`enterPC('ch8'); void 0`); await sleep(1200);
  await t.eq('进入电脑', `current`, 'pc');
  await t.gte('电脑有输出', await h.ev(`document.getElementById('pcOut').innerText.length`), 10);
  await t.eq('目录树七个文件夹', `document.querySelectorAll('#pcTree .dir').length`, 7);
  await t.has('目录树有「姐姐」', `document.getElementById('pcTree').innerText`, '姐 姐');
  await t.has('目录树有「妈妈」', `document.getElementById('pcTree').innerText`, '妈 妈');
  await t.has('目录树有「我」', `document.getElementById('pcTree').innerText`, '我');
  // 主角自己的文件夹是空的——"你也在那张清单上"的伏笔
  await t.has('「我」那个文件夹是空的', `document.getElementById('pcTree').innerText`, '（空）');

  console.log('\n=== 五段尾巴 ===');
  const TAILS = [['ch4', '奶 奶'], ['ch5', '外 婆'], ['ch6', '爷 爷'], ['ch7', '外 公'], ['ch8', '爸 爸']];
  for (const [ch, who] of TAILS) {
    await h.ev(`Object.keys(pcTailed).forEach(function(k){delete pcTailed[k];}); enterPC('${ch}'); void 0`);
    await sleep(1000);
    await t.true('尾巴 ' + ch + ' 含「' + who + '」', `document.getElementById('pcOut').innerText.indexOf('${who}')>=0`);
    await t.gte('尾巴有内容', await h.ev(`document.getElementById('pcOut').innerText.length`), 20);
  }

  console.log('\n=== 尾巴不重复触发 ===');
  await h.ev(`Object.keys(pcTailed).forEach(function(k){delete pcTailed[k];}); enterPC('ch4'); void 0`);
  await sleep(1000);
  const len1 = await h.ev(`document.getElementById('pcOut').innerText.length`);
  await h.ev(`enterPC('ch4'); void 0`); await sleep(900);
  const len2 = await h.ev(`document.getElementById('pcOut').innerText.length`);
  await t.true('同一段尾巴不重复追加（长度未变）', `Math.abs(${len1}-${len2})<=2`);

  const code = await t.close(h);
  process.exit(code);
})();
