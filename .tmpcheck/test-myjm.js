/* 门牌页 myjm 守门人：卡片、筛选、别名寻址、内容同步。
 *
 * 门牌页是《活着》的入口——它的一句话说错了，游戏再准也没用。
 * 所以这里断言的是"卡片上真的写了那些东西"，不是"页面没报错"。
 */
const { launch, Suite, sleep } = require('./lib/harness');
const path = require('path');

const MYJM = 'C:/Users/ZLM/WorkBuddy/2026-11-12-15-46-36/myjm';
const FILE = path.join(MYJM, 'index.html');

(async () => {
  const t = new Suite('门牌页 myjm');
  const h = await launch({ port: 9429, profile: 'profileMyjm', file: FILE, width: 1100, height: 1400 });
  await t.attach(h);
  const URL = 'file:///' + FILE.replace(/\\/g, '/');

  console.log('\n=== 1. 卡片与筛选计数 ===');
  await t.eq('三张卡片', `document.querySelectorAll('article.roll').length`, 3);
  const countOf = f => `(function(){var c=0;document.querySelectorAll('button.f').forEach(function(b){if(b.dataset.f==='${f}')c=+b.querySelector('i').textContent});return c})()`;
  await t.eq('全部 3', await h.ev(countOf('all')), 3);
  await t.eq('叙事 2', await h.ev(countOf('叙事')), 2);
  await t.eq('惊悚 2', await h.ev(countOf('惊悚')), 2);
  await t.eq('经营 1', await h.ev(countOf('经营')), 1);

  console.log('\n=== 2. 别名寻址 ===');
  const ALIASES = ['活着', '鞋盒', '还在', '03:47', '吃了没有', '小票', '冰箱', '纸箱',
    '取件', '归档', '复诊', '索引', '念白', '鞋柜', '你的电脑', '那封信', '门外'];
  for (const a of ALIASES) {
    await h.ev(`location.href='${URL}?q=' + encodeURIComponent('${a}') + '&r=' + Date.now(); void 0`);
    await sleep(900);
    const hit = await h.ev(`(function(){
      var c=document.querySelector('[data-id="alive"]');
      if(!c) return false;
      var off=c.classList.contains('off');
      return !off;
    })()`);
    await t.true('别名「' + a + '」命中活着卡片', hit === true);
  }

  console.log('\n=== 3. 筛选与内容 ===');
  await h.ev(`location.href='${URL}?f=' + encodeURIComponent('星轨') + '&r=' + Date.now(); void 0`);
  await sleep(900);
  await t.eq('无关筛选应为空', `[].slice.call(document.querySelectorAll('article.roll')).filter(function(c){return !c.classList.contains('off')}).length`, 0);

  await h.ev(`location.href='${URL}?f=' + encodeURIComponent('活着') + '&r=' + Date.now(); void 0`);
  await sleep(900);
  await t.has('其法含念白段', `document.querySelector('[data-id="alive"]').innerText`, '自动化思维');
  await t.has('其法含归档', `document.querySelector('[data-id="alive"]').innerText`, '归档');
  await t.has('其法含复诊', `document.querySelector('[data-id="alive"]').innerText`, '复诊');
  await t.has('m-side 含冰箱小票', `document.querySelector('[data-id="alive"] .m-side').innerText`, '冰箱上的小票');
  await t.has('m-side 含玄关纸箱', `document.querySelector('[data-id="alive"] .m-side').innerText`, '玄关的纸箱');
  await t.has('时长为 100 分钟', `document.querySelector('[data-id="alive"] .m-meta').innerText`, '100 分钟');
  await t.has('其忌含复诊筛查', `document.querySelector('[data-id="alive"] .m-warn').innerText`, '复诊');
  await t.true('封面图仍在', `!!document.querySelector('[data-id="alive"] .coverfig img')`);

  const code = await t.close(h);
  process.exit(code);
})();
