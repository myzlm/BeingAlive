/* 验证：深链接进入时，内容应当立刻全部在场（不逐字浮现）
 *
 * 判法用"通用规则"而不是点名某几个选择器：
 * 场景激活 1.2 秒后，场内凡是还挂着动画（animation-name 不是 none）却透明度仍是 0 的元素，
 * 都算"还在等"。只要还有，就说明 .all 的覆盖名单漏了它。
 * 上一版就是点名选择器，结果漏了最后一帧的 .lfacts / .lfhint（按钮要等 19.5 秒）。
 */
const { launch, Suite, sleep, ROOT } = require('./lib/harness');
const path = require('path');
const fs = require('fs');

(async () => {
  const h = await launch({ port: 9475, profile: 'profileDirect' });
  const t = new Suite('direct-entry');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scenes = [];
  const re = /<section[^>]*class="[^"]*\bscene\b[^"]*"[^>]*id="s-([A-Za-z0-9_-]+)"/g;
  let m;
  while ((m = re.exec(html))) { if (m[1] !== 'xxx') scenes.push(m[1]); }

  // 逐个场景：走真实的深链接路径（改 hash），检查是否还有"挂着动画却在等"的元素
  const bad = await h.ev(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const out=[];
    for(const id of ${JSON.stringify(scenes)}){
      // 干净状态：去掉上一次留下的 all
      document.querySelectorAll('.scene.all').forEach(function(s){ s.classList.remove('all'); });
      // 走真实的 hash 路由（这是玩家/深链接真正会走的路径）
      location.hash='#'+id;
      await sleep(1200);   // 转场 240ms + 路由处理 + 余量；远小于最短 delay
      var sec=document.getElementById('s-'+id);
      if(!sec) continue;
      var stuck=[];
      var els=sec.querySelectorAll('*');
      for(var i=0;i<els.length;i++){
        var e=els[i];
        var cs=getComputedStyle(e);
        if(cs.animationName==='none') continue;
        if(parseFloat(cs.opacity)<0.01) stuck.push((e.id||e.className||e.tagName)+' ['+cs.animationName+']');
      }
      if(stuck.length) out.push(id+' 还有 '+stuck.length+' 个元素在等：'+stuck.slice(0,4).join(', '));
    }
    return out;
  })()`);

  await t.same('深链接进入时所有内容立刻在场', (bad && bad.__err) ? ['JS异常:' + bad.__err] : (bad || []), []);
  (bad || []).slice(0, 15).forEach(s => t.note('  ' + s));

  const code = await t.close(h);
  process.exit(code);
})();
