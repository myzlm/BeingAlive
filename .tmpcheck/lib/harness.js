/* 测试内核：CDP 客户端 + 真断言 + 退出码。
 *
 * 为什么要这个：早先的测试脚本只有 step()，打印值但不判定真假。
 * 于是"0 错误"只意味着"页面没抛 JS 异常"——功能退化（例如某段代码
 * 因 DOM id 写错而静默早退）它一次都测不出来。测试必须是防线，不是装饰。
 *
 * 用法：
 *   const { launch, Suite } = require('./lib/harness');
 *   const h = await launch({ port: 9401, profile: 'pX' });
 *   const t = new Suite('v5');
 *   await t.eq('念白选项数', `document.querySelectorAll('#mindRow-ch1 button').length`, 3);
 *   await t.close(h);
 */
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = path.resolve(__dirname, '..', '..');

function get(u) {
  return new Promise((res, rej) => {
    http.get(u, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
  });
}

async function launch(opts = {}) {
  const port = opts.port || 9410;
  const profile = path.join(ROOT, '.tmpcheck', opts.profile || ('profile' + port));
  const file = opts.file || path.join(ROOT, 'index.html');
  const url = 'file:///' + file.replace(/\\/g, '/') + (opts.query || '');
  const p = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    /* 无头窗口默认会被当成"被遮挡/后台"：定时器降频、渲染帧停发。
       渲染帧一停，CSS 过渡（场景淡入 opacity .55s）就连"开始"都等不到，
       getComputedStyle 读出来一直是 0，测试会误报整个场景不可见。 */
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    '--window-size=' + (opts.width || 1200) + ',' + (opts.height || 1600), url
  ], { stdio: 'ignore' });

  let tabs = null;
  for (let i = 0; i < 60; i++) {
    try { tabs = await get(`http://127.0.0.1:${port}/json/list`); if (tabs && tabs.length) break; } catch (e) {}
    await sleep(300);
  }
  const page = tabs && tabs.find(t => t.type === 'page');
  if (!page) { p.kill(); throw new Error('没有拿到页面标签'); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const exceptions = []; const consoleErrors = [];
  const send = (m, pr = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: pr })); });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') {
      exceptions.push((m.params.exceptionDetails.exception &&
        m.params.exceptionDetails.exception.description) || m.params.exceptionDetails.text);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' '));
    }
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  };
  await new Promise(r => ws.onopen = r);
  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1500);

  /* 给页面挂一个持续的 rAF 泵：像真人开着窗口一样，每一帧都渲染。
     不挂的话，无头窗口闲置几秒后就不再出帧，CSS 过渡停在起点，
     "场景淡入后可见"这类断言会时好时坏。挂到新文档上，刷新后也自动生效。 */
  const PUMP = '(function(){function p(){requestAnimationFrame(p)}requestAnimationFrame(p)})();void 0';
  try { await send('Page.addScriptToEvaluateOnNewDocument', { source: PUMP }); } catch (e) {}

  const ev = async x => {
    const r = await send('Runtime.evaluate', { expression: String(x), returnByValue: true, awaitPromise: true });
    if (!r) return { __err: 'CDP 无返回' };
    if (r.exceptionDetails) {
      return { __err: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text };
    }
    return r.result && r.result.value;
  };
  const shot = async name => {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(path.join(ROOT, '.tmpcheck', name), Buffer.from(r.data, 'base64'));
  };
  const close = async () => {
    try { await send('Browser.close'); } catch (e) {}
    try { ws.close(); } catch (e) {}
    try { p.kill(); } catch (e) {}
    // 等浏览器真正退出：否则下一关启动时端口和 profile 目录还没释放，
    // 会偶发地连不上调试端口或读到上一个实例的残留状态。
    for (let i = 0; i < 40; i++) {
      if (p.exitCode !== null || p.signalCode !== null) break;
      await new Promise(r => setTimeout(r, 100));
    }
    try { p.kill('SIGKILL'); } catch (e) {}
    await new Promise(r => setTimeout(r, 400));
  };
  try { await ev(PUMP); } catch (e) {}
  return { ev, shot, close, exceptions, consoleErrors, port };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

class Suite {
  constructor(name, h) {
    this.name = name;
    this.h = h || null;   // 直接传 h 进来，省得每次都 attach
    this.pass = 0;
    this.fails = [];
    this.notes = [];
  }
  _rec(ok, label, detail) {
    if (ok) { this.pass++; console.log('  ok   ' + label); }
    else { this.fails.push(label + (detail ? '  [' + detail + ']' : '')); console.log('  FAIL ' + label + (detail ? '  [' + detail + ']' : '')); }
    return ok;
  }
  /* 相等 */
  async eq(label, expr, expected) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(v === expected, label, '实际=' + JSON.stringify(v) + ' 期望=' + JSON.stringify(expected));
  }
  /* 直接比较两个已算好的值（用于静态检查，不必绕到页面里执行） */
  same(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    return this._rec(ok, label, '实际=' + JSON.stringify(actual) + ' 期望=' + JSON.stringify(expected));
  }
  /* 布尔为真 */
  async true(label, expr) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(v === true, label, '实际=' + JSON.stringify(v));
  }
  /* 布尔为假 */
  async false(label, expr) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(v === false, label, '实际=' + JSON.stringify(v));
  }
  /* 数值 ≥ */
  async gte(label, expr, min) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(typeof v === 'number' && v >= min, label, '实际=' + JSON.stringify(v) + ' 需要≥' + min);
  }
  /* 数值 > */
  async gt(label, expr, min) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(typeof v === 'number' && v > min, label, '实际=' + JSON.stringify(v) + ' 需要>' + min);
  }
  /* 文本包含（中文正文常有全角空格，调用方可用空格归一化） */
  async has(label, expr, sub) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    const s = String(v == null ? '' : v).replace(/\s+/g, '');
    const t = String(sub).replace(/\s+/g, '');
    return this._rec(s.indexOf(t) >= 0, label, '实际=' + JSON.stringify(String(v).slice(0, 80)));
  }
  /* 元素存在 */
  async exists(label, expr) {
    const v = await this.h.ev(expr);
    if (v && v.__err) return this._rec(false, label, 'JS 异常: ' + String(v.__err).slice(0, 120));
    return this._rec(v === true, label, '实际=' + JSON.stringify(v));
  }
  note(s) { this.notes.push(s); console.log('  ..   ' + s); }

  async attach(h) { this.h = h; return this; }

  /* 汇总并返回退出码。异常与 console.error 都算失败。 */
  report(h, opts = {}) {
    const exc = h ? h.exceptions.length : 0;
    const cerr = h ? h.consoleErrors.length : 0;
    console.log('\n--- ' + this.name + ' ---');
    console.log('  通过: ' + this.pass);
    console.log('  失败: ' + this.fails.length);
    this.fails.forEach(f => console.log('    ! ' + f));
    if (exc) { console.log('  未捕获异常: ' + exc); h.exceptions.slice(0, 8).forEach(e => console.log('    ! ' + String(e).slice(0, 200))); }
    if (cerr) { console.log('  console.error: ' + cerr); h.consoleErrors.slice(0, 8).forEach(e => console.log('    ! ' + String(e).slice(0, 200))); }
    const total = this.fails.length + exc + cerr;
    console.log('  结论: ' + (total === 0 ? 'PASS' : 'FAIL (' + total + ')'));
    return total === 0 ? 0 : 1;
  }
  async close(h) {
    const code = this.report(h);
    await h.close();
    return code;
  }
}

module.exports = { launch, Suite, sleep, ROOT, EDGE };
