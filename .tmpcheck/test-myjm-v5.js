// myjm 门牌页：第五版同步后的验证
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9405;
const MYJM = 'C:/Users/ZLM/WorkBuddy/2026-11-12-15-46-36/myjm';
const FILE = 'file:///' + path.join(MYJM, 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function get(u) {
  return new Promise((res, rej) => {
    http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
  });
}

(async () => {
  const p = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + path.join(MYJM, '.edgeprofile'),
    '--window-size=1100,1400', FILE], { stdio: 'ignore' });

  let tabs = null;
  for (let i = 0; i < 50; i++) {
    try { tabs = await get(`http://127.0.0.1:${PORT}/json/list`); if (tabs && tabs.length) break; } catch (e) {}
    await sleep(400);
  }
  const page = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const errs = [];
  const send = (m, pr = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: pr })); });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  };
  await new Promise(r => ws.onopen = r);
  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1500);

  const ev = async x => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return 'ERR ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description);
    return r.result && r.result.value;
  };
  let fails = 0;
  const check = async (name, expr, want) => {
    const v = await ev(expr);
    const ok = (typeof want === 'function') ? want(v) : (v === want);
    if (!ok) fails++;
    console.log('  ' + (ok ? 'OK  ' : 'FAIL') + ' ' + name + ': ' + JSON.stringify(v));
  };

  console.log('=== 1. 卡片与计数 ===');
  await check('卡片数', `document.querySelectorAll('article.roll').length`, 3);
  await check('叙事标签计数', `(function(){var c=0;document.querySelectorAll('button.f').forEach(function(b){if(b.dataset.f==='叙事')c=+b.querySelector('i').textContent});return c})()`, 2);
  await check('惊悚标签计数', `(function(){var c=0;document.querySelectorAll('button.f').forEach(function(b){if(b.dataset.f==='惊悚')c=+b.querySelector('i').textContent});return c})()`, 2);
  await check('经营标签计数', `(function(){var c=0;document.querySelectorAll('button.f').forEach(function(b){if(b.dataset.f==='经营')c=+b.querySelector('i').textContent});return c})()`, 1);
  await ev(`location.href='${FILE}?f='+encodeURIComponent('心理')`);
  await sleep(900);
  await check('?f=心理（走标签回退）', `(function(){
    var vis=[].slice.call(document.querySelectorAll('article.roll')).filter(function(c){return !c.classList.contains('off')});
    return vis.length===1 && vis[0].dataset.id==='alive';
  })()`, true);

  console.log('=== 2. 新别名可寻址 ===');
  const aliases = ['小票', '冰箱', '纸箱', '取件', '归档', '复诊', '索引', '念白', '鞋柜'];
  for (const a of aliases) {
    await ev(`location.href='${FILE}?f='+encodeURIComponent('${a}')`);
    await sleep(900);
    await check('?f=' + a, `(function(){
      var vis=[].slice.call(document.querySelectorAll('article.roll')).filter(function(c){return !c.classList.contains('off')});
      return vis.length===1 && vis[0].dataset.id==='alive';
    })()`, true);
  }

  console.log('=== 3. 旧别名仍在 & 废弃查询仍为空 ===');
  for (const a of ['活着', '药盒', '门外', '遗物']) {
    await ev(`location.href='${FILE}?f='+encodeURIComponent('${a}')`);
    await sleep(900);
    await check('?f=' + a, `(function(){
      var vis=[].slice.call(document.querySelectorAll('article.roll')).filter(function(c){return !c.classList.contains('off')});
      return vis.length===1 && vis[0].dataset.id==='alive';
    })()`, true);
  }
  await ev(`location.href='${FILE}?f='+encodeURIComponent('星轨')`);
  await sleep(900);
  await check('?f=星轨（应为空）', `[].slice.call(document.querySelectorAll('article.roll')).filter(function(c){return !c.classList.contains('off')}).length`, 0);

  console.log('=== 4. 卡片内容同步 ===');
  await ev(`location.href='${FILE}?f='+encodeURIComponent('活着')`);
  await sleep(1000);
  await check('其法含念白段', `document.querySelector('[data-id="alive"]').innerText.indexOf('自动化思维')>=0`, true);
  await check('其法含归档/复诊', `document.querySelector('[data-id="alive"]').innerText.indexOf('归档')>=0 && document.querySelector('[data-id="alive"]').innerText.indexOf('复诊')>=0`, true);
  await check('m-side 含两个支线', `document.querySelector('[data-id="alive"] .m-side').innerText.indexOf('冰箱上的小票')>=0 && document.querySelector('[data-id="alive"] .m-side').innerText.indexOf('玄关的纸箱')>=0`, true);
  await check('时长改为 100 分钟', `document.querySelector('[data-id="alive"] .m-meta').innerText.indexOf('100 分钟')>=0`, true);
  await check('其忌含复诊筛查', `document.querySelector('[data-id="alive"] .m-warn').innerText.indexOf('复诊')>=0`, true);
  await check('封面图仍在', `!!document.querySelector('[data-id="alive"] .coverfig img')`, true);

  console.log('=== 5. 异常 ===');
  console.log('  console exceptions:', errs.length);
  errs.slice(0, 5).forEach(e => console.log('   ! ' + e));
  console.log('  FAILs:', fails);

  await send('Browser.close').catch(() => {});
  process.exit(0);
})();
