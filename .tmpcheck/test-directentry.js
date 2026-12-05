/* 验证：深链接进入时，内容应当立刻全部在场（不逐字浮现） */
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

  // 逐个场景：走真实的深链接路径（改 hash），检查带 delay 的元素是否立刻可见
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
      var els=sec.querySelectorAll('[style*="--d"],[style*="animation-delay"],.lftext p,.acts,.titlecard');
      var hidden=0, total=0;
      for(var i=0;i<els.length;i++){
        var e=els[i];
        var cs=getComputedStyle(e);
        if(cs.opacity==='0'){ hidden++; }
        total++;
      }
      if(total>0 && hidden>0) out.push(id+' 还有 '+hidden+'/'+total+' 个元素没显示');
    }
    return out;
  })()`);

  await t.same('深链接进入时所有内容立刻在场', (bad && bad.__err) ? ['JS异常:' + bad.__err] : (bad || []), []);
  (bad || []).slice(0, 15).forEach(s => t.note('  ' + s));

  const code = await t.close(h);
  process.exit(code);
})();
