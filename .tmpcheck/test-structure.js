/* 结构审计关卡：静态 + 运行时双重把关。
 *
 * 这套测试存在的理由：上一轮踩的坑不是"某个功能写错了"，
 * 而是"某个功能写了但一次都没生效，还不报错、测试也过"。
 * 只有当测试真的会失败的时候，"0 错误"这三个字才有意义。
 *
 * 三道关：
 *   1. 静态结构：div/section 平衡、id 唯一、MIND 键与挂载点对齐、
 *      AUD9 键唯一、场景可达、深链接白名单覆盖。
 *   2. 运行时缺失：开着 ?audit=1 跑完整条线，断言没有一个 getElementById
 *      取不到东西。
 *   3. 动态断言：所有关键行为必须有明确的期望值，不符即失败。
 */
const fs = require('fs');
const path = require('path');
const { launch, Suite, sleep, ROOT } = require('./lib/harness');

const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const bodyOnly = HTML.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const scripts = [...HTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');

(async () => {
  const t = new Suite('结构审计');
  const h = await launch({ port: 9411, profile: 'profileStruct', query: '?audit=1' });
  await t.attach(h);

  /* ---------- 1. 静态结构 ---------- */
  console.log('\n=== 1. 静态结构 ===');

  const openDiv = (bodyOnly.match(/<div\b/g) || []).length;
  const closeDiv = (bodyOnly.match(/<\/div>/g) || []).length;
  t.same('div 开闭平衡', openDiv, closeDiv);

  const openSec = (bodyOnly.match(/<section\b/g) || []).length;
  const closeSec = (bodyOnly.match(/<\/section>/g) || []).length;
  t.same('section 开闭平衡', openSec, closeSec);

  const allIds = [...bodyOnly.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const dupIds = [...new Set(allIds.filter((v, i) => allIds.indexOf(v) !== i))];
  t.same('id 无重复', dupIds, []);

  // MIND 键 与 mind-chN 挂载点必须一一对应
  const mindKeys = [...scripts.matchAll(/^\s*(ch\d):\{q:/gm)].map(m => m[1]);
  const mindMounts = [...bodyOnly.matchAll(/id="mind-(ch\d)"/g)].map(m => m[1]);
  t.same('MIND 九卷齐全', mindKeys.length, 9);
  t.same('挂载点九处齐全', mindMounts.length, 9);
  t.same('MIND 键与挂载点一一对应', mindKeys.slice().sort(), mindMounts.slice().sort());

  // AUD9 键唯一且九件
  const aud9Block = (scripts.match(/const AUD9\s*=\s*\[([\s\S]*?)\n\];/) || [, ''])[1];
  const aud9k = [...aud9Block.matchAll(/k:'([a-z]+)'/g)].map(m => m[1]);
  t.same('AUD9 九件', aud9k.length, 9);
  t.same('AUD9 键无重复', new Set(aud9k).size, 9);

  // 场景 id 与深链接白名单：白名单已改为从 DOM 推导，这里断言"每个场景都认得"
  const scenes = [...bodyOnly.matchAll(/<section class="scene[^"]*" id="s-([a-z0-9]+)"/g)].map(m => m[1]);
  t.same('场景 id 无重复', new Set(scenes).size, scenes.length);
  t.same('场景数（含 splash）', scenes.length, 65);
  // 手维护的白名单必须已经不存在了——两份名单各漏过一次，这是坑的成因
  t.true('深链接不再有手写白名单数组', !/else if\(\['splash'/.test(scripts));
  t.true('停按钮不再有手写白名单数组', !/stopBtn'\)\.classList\.toggle\('show',\s*\[/.test(scripts));

  // 页面里不能出现"死亡证明"这类直接断言（核心诡计守卫）
  const forbidden = ['死亡证明', '他们死了', '她死了', '他已经去世', '去世证明'];
  const hits = forbidden.filter(w => bodyOnly.includes(w));
  t.same('无直接死亡断言', hits, []);

  // 危机热线必须在（安全边界守卫）
  t.true('危机热线在页面中', bodyOnly.includes('010-82951332') || scripts.includes('010-82951332'));

  /* ---------- 2. 运行时元素缺失审计 ---------- */
  console.log('\n=== 2. 运行时：元素缺失审计（?audit=1）===');
  await t.true('审计钩子已装载', `Array.isArray(window.__aliveMiss)`);

  const TOUR = [
    ['ch1', 'mind-ch1'], ['ch2', 'mind-ch2'], ['ch3', 'mind-ch3'],
    ['ch4', 'mind-ch4'], ['ch5', 'mind-ch5'], ['ch6', 'mind-ch6'],
    ['ch7', 'mind-ch7'], ['ch8', 'mind-ch8'], ['ch9', 'mind-ch9'],
    ['ticket2', 'tkMagnet'], ['parcel3', 'pxOpen'], ['audit9', 'aud9Grid'],
    ['check', 'chkBody'], ['index', 'idxWrap'],
    ['final', 'finBox'], ['letter', 'letterWrap'], ['discharge', 'dischBody'],
    ['lastframe', 'lfText'], ['room9', 'r9Tabs'], ['pc', 'pcOut']
  ];
  for (const [sc, el] of TOUR) {
    await h.ev(`go('${sc}'); void 0`);
    await sleep(240);
    await t.true('可达 ' + sc + '（' + el + ' 在）', `!!document.getElementById('${el}')`);
  }

  // 触发各功能点，让它们真的去取元素
  await h.ev(`go('ch1'); void 0`); await sleep(300);
  await h.ev(`document.querySelectorAll('#mindRow-ch1 button')[1].click(); void 0`); await sleep(200);
  await h.ev(`go('ticket2'); void 0`); await sleep(300);
  await h.ev(`document.getElementById('tkMagnet').click(); void 0`); await sleep(200);
  await h.ev(`document.getElementById('tkOpen').click(); void 0`); await sleep(200);
  await h.ev(`document.getElementById('tkBook').click(); void 0`); await sleep(200);
  await h.ev(`go('parcel3'); void 0`); await sleep(300);
  await h.ev(`document.getElementById('pxOpen').click(); void 0`); await sleep(200);
  await h.ev(`document.getElementById('pxRead').click(); void 0`); await sleep(200);
  await h.ev(`go('audit9'); void 0`); await sleep(300);
  await h.ev(`(function(){var ks=['juan','zhang','cidai','zhao','yao','shouji','juance','xiang','wo'];ks.forEach(function(k){auSet(k,0,null);});return 1;})()`);
  await sleep(400);
  await h.ev(`go('lastframe'); void 0`); await sleep(500);

  const miss = await h.ev(`JSON.stringify(window.__aliveMiss)`);
  const missList = JSON.parse(miss || '[]');
  await t.eq('全程无元素缺失', missList.length, 0);

  /* ---------- 3. 效果级断言（不只是"能进"） ---------- */
  console.log('\n=== 3. 效果级断言 ===');

  // 念白：选中后必须有解释与术语标签
  await h.ev(`mindLog={}; go('ch1'); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#mindRow-ch1 button')[0].click(); void 0`); await sleep(300);
  await t.true('念白解释已显示', `document.getElementById('mindNote-ch1').classList.contains('show')`);
  await t.has('念白解释含术语标签', `document.getElementById('mindNote-ch1').innerText`, '自 动 化 思 维');
  await t.has('术语标签元素存在', `document.querySelectorAll('#mindNote-ch1 .tag').length`, 1);
  await t.eq('念白已入 mindLog', `mindLog['ch1']`, 0);

  // 念白：不想答 → null，且统计单列
  // 口径：k=gone/maybe/check 三档，null（明确不想答）与 undefined（没答）都计入 skip。
  await h.ev(`mindLog={ch1:0,ch3:1,ch4:2,ch5:0,ch6:1,ch7:2,ch8:0,ch9:1}; go('ch2'); void 0`); await sleep(400);
  await h.ev(`document.getElementById('mindSkip-ch2').click(); void 0`); await sleep(300);
  await t.eq('不想答记为 null', `mindLog['ch2']===null`, true);
  await t.eq('不想答计入 skip', `mindStats().skip`, 1);
  await t.eq('不想答不计 gone', `mindStats().gone`, 3);
  await t.eq('不想答不计 maybe', `mindStats().maybe`, 3);

  // 统计口径：受控数据下 gone/maybe/check/skip 必须各归各位
  await h.ev(`(function(){
    mindLog={ch1:0,ch2:1,ch3:2,ch4:null,ch5:0,ch6:1,ch7:2,ch8:0,ch9:1};
    return 1; })()`);
  await t.eq('gone 计数正确', `mindStats().gone`, 3);
  await t.eq('maybe 计数正确', `mindStats().maybe`, 3);
  await t.eq('check 计数正确', `mindStats().check`, 2);
  await t.eq('skip 计数正确', `mindStats().skip`, 1);
  await t.eq('total 恒为九', `mindStats().total`, 9);

  // 动态结局：必须真的有追加段落（这正是上一轮静默失效的地方）
  await h.ev(`(function(){var ks=['juan','zhang','cidai','zhao','yao','shouji','juance','xiang','wo'];ks.forEach(function(k){aud9Choice[k]=1;});var cs=['ch1','ch2','ch3','ch4','ch5','ch6','ch7','ch8','ch9'];cs.forEach(function(c){mindLog[c]=0;});go('lastframe');return 1;})()`);
  await sleep(600);
  await t.eq('动态结局追加了段落', `document.querySelectorAll('#lfText p.lfsub').length`, 2);
  await t.has('追加段落讲的是鞋盒', `document.getElementById('lfText').innerText`, '鞋 盒');
  await t.has('基础句仍在', `document.getElementById('lfText').innerText`, '你 听 见 了');
  await t.true('按钮排在最后一段之后', `(function(){
      var subs=document.querySelectorAll('#lfText p.lfsub');
      var last=0; subs.forEach(function(s){ last=Math.max(last, parseFloat(s.style.animationDelay)||0); });
      var acts=document.querySelector('.lfacts');
      return !!acts && parseFloat(acts.style.animationDelay)>last;
    })()`);

  // 无选择时不应有追加段落
  await h.ev(`(function(){aud9Choice={};mindLog={};go('lastframe');return 1;})()`);
  await sleep(500);
  await t.eq('无选择时不追加段落', `document.querySelectorAll('#lfText p.lfsub').length`, 0);

  // 归档：九件完成后汇总面板必须出现
  await h.ev(`(function(){aud9Choice={};go('audit9');return 1;})()`); await sleep(300);
  await t.true('未完成时汇总隐藏', `document.getElementById('aud9Sum').style.display==='none'`);
  await h.ev(`(function(){var ks=['juan','zhang','cidai','zhao','yao','shouji','juance','xiang','wo'];ks.forEach(function(k){auSet(k,0,null);});return 1;})()`);
  await sleep(400);
  await t.true('完成后汇总显示', `document.getElementById('aud9Sum').style.display!=='none'`);
  await t.true('完成后下一按钮出现', `!document.getElementById('aud9Next').classList.contains('hidden')`);
  await t.has('汇总含念头分布', `document.getElementById('aud9Sum').innerText`, '分 布');

  // 复诊：高风险才出热线，低风险不出
  await h.ev(`go('check'); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[0].click(); void 0`); await sleep(700);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[0].click(); void 0`); await sleep(700);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[4].click(); void 0`); await sleep(800);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(700);
  await t.true('签名按钮出现', `!!document.getElementById('chkSign')`);
  await h.ev(`document.getElementById('chkSign').click(); void 0`); await sleep(400);
  await t.false('低风险不出热线', `document.getElementById('chkBody').innerText.indexOf('010-82951332')>=0`);

  await h.ev(`go('check'); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[0].click(); void 0`); await sleep(700);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[2].click(); void 0`); await sleep(700);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(400);
  await h.ev(`document.querySelectorAll('#chkOpts button')[4].click(); void 0`); await sleep(800);
  await h.ev(`document.getElementById('chkNext').click(); void 0`); await sleep(700);
  await h.ev(`document.getElementById('chkSign').click(); void 0`); await sleep(400);
  await t.true('高风险出热线', `document.getElementById('chkBody').innerText.indexOf('010-82951332')>=0`);

  // 索引：念白分布统计必须反映真实记录
  await h.ev(`go('index'); void 0`); await sleep(400);
  await t.eq('索引九行', `document.querySelectorAll('#idxWrap .idxrow').length`, 9);
  await t.has('索引含念白统计', `document.getElementById('idxExtra').innerText`, '悬 置');

  // 存档往返：mindLog / aud9Choice 必须持久化
  await h.ev(`(function(){save();var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return JSON.stringify([d.mindLog,d.aud9Choice]);})()`);
  const rt = JSON.parse(await h.ev(`(function(){save();var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return JSON.stringify([d.mindLog,d.aud9Choice]);})()`));
  await t.true('存档含 mindLog', rt[0] && typeof rt[0] === 'object');
  await t.true('存档含 aud9Choice', rt[1] && typeof rt[1] === 'object');
  await t.eq('aud9Choice 九件都在', Object.keys(rt[1] || {}).length, 9);

  /* ---------- 4. 深链接：每个场景都要能直达并落在正确画面上 ---------- */
  console.log('\n=== 4. 深链接逐场景直达 ===');
  const FILEURL = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
  // 关键几场：door 曾因漏登记而落进兜底分支（current 说 door，画面却停在封面）
  const DL_KEY = [
    ['door', 's-door'], ['splash', 's-splash'], ['exit', 's-exit'],
    ['form', 's-form'], ['ch1', 's-ch1'], ['ticket2', 's-ticket2'],
    ['parcel3', 's-parcel3'], ['audit9', 's-audit9'], ['check', 's-check'],
    ['index', 's-index'], ['final', 's-final'], ['lastframe', 's-lastframe']
  ];
  for (const [hash, secId] of DL_KEY) {
    await h.ev(`location.href='${FILEURL}#${hash}'; void 0`);
    await sleep(400);
    await h.ev(`location.reload(); void 0`);
    await sleep(1500);
    const cur = await h.ev(`current`);
    const act = await h.ev(`(document.querySelector('.scene.active')||{}).id || 'NONE'`);
    await t.true('#' + hash + ' 落在 ' + secId, `current==='${hash}' && document.querySelector('.scene.active').id==='${secId}'`);
    if (cur !== hash || act !== secId) console.log('      (实际 current=' + cur + ' active=' + act + ')');
  }

  /* ---------- 5. 停按钮：不再依赖手写名单 ---------- */
  console.log('\n=== 5. 停按钮按 DOM 推导 ===');
  await h.ev(`location.href='${FILEURL}'; void 0`);
  await sleep(300);
  await h.ev(`location.reload(); void 0`);
  await sleep(1500);
  await t.true('门口不显示停按钮', `(function(){go('door');return true;})()`);
  await sleep(400);
  await t.true('门口停按钮隐藏', `!document.getElementById('stopBtn').classList.contains('show')`);
  await h.ev(`go('ch1'); void 0`); await sleep(400);
  await t.true('卷一显示停按钮', `document.getElementById('stopBtn').classList.contains('show')`);
  await h.ev(`go('index'); void 0`); await sleep(400);
  await t.true('索引显示停按钮', `document.getElementById('stopBtn').classList.contains('show')`);

  /* ---------- 6. 存档不许被"恢复现场"覆盖 ---------- */
  console.log('\n=== 6. 存档不被恢复流程覆盖 ===');
  // 曾经的真 bug：深链接块的 go() 会走到 save()，把存档改写成 door，
  // 于是玩家在登记页填了一半，刷新一下进度就没了。
  await h.ev(`localStorage.clear(); go('form'); void 0`);
  await sleep(700);
  await h.ev(`(function(){save();})(); void 0`);
  await sleep(200);
  await t.true('存档写入 form', `(function(){var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return d&&d.scene==='form';})()`);
  await h.ev(`location.href='${FILEURL}?r=' + Date.now(); void 0`);
  await sleep(2200);
  await t.true('刷新后存档仍是 form', `(function(){var d=JSON.parse(localStorage.getItem('beingalive.save.v1'));return d&&d.scene==='form';})()`);
  await t.true('刷新后停在门口（由玩家决定是否继续）', `current==='door'`);
  await t.true('门口有"接着上次"', `document.getElementById('resumeSave').style.display!=='none'`);
  await h.ev(`document.getElementById('resumeSave').click(); void 0`);
  await sleep(900);
  await t.true('点接着上次回到登记页', `current==='form'`);

  const code = await t.close(h);
  process.exit(code);
})();
