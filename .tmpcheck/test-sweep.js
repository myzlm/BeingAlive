/* 全场景全按钮巡检（分层版，可指定层数）
 * 用法：node test-sweep.js 1  → 只跑"每个场景可见"
 *       node test-sweep.js 2  → 只跑"每个按钮有反馈"
 */
const { launch, Suite, sleep, ROOT } = require('./lib/harness');
const path = require('path');
const fs = require('fs');

const LAYER = process.argv[2] || 'both';

(async () => {
  const h = await launch({ port: 9400 + (LAYER === '2' ? 5 : 0), profile: 'profileSweepL' + LAYER });
  const t = new Suite('sweep-L' + LAYER);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scenes = [];
  const re = /<section[^>]*class="[^"]*\bscene\b[^"]*"[^>]*\bid="s-([A-Za-z0-9_-]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1] === 'xxx') continue; // 注释里的示例
    scenes.push(m[1]);
  }
  await t.note('场景数 ' + scenes.length);

  /* ---------- 第一层：每个场景进去后必须有内容 ---------- */
  if (LAYER === '1' || LAYER === 'both') {
    const res1 = await h.ev(`(async function(){
      const sleep=ms=>new Promise(r=>setTimeout(r,ms));
      const out=[];
      for(const id of ${JSON.stringify(scenes)}){
        try{
          go(id);
          /* 等完整转场：go() 有 240ms 延迟才加 .active，CSS 淡入还要 .55s。
             只等 320ms 会读到 opacity=0 的中间态，误判成空场景。 */
          await sleep(900);
          const sec=document.getElementById('s-'+id);
          if(!sec){ out.push(id+' 元素缺失'); continue; }
          const active=document.querySelector('.scene.active');
          const txt=(sec.innerText||'').replace(/\\s+/g,'');
          const cs=getComputedStyle(sec);
          if(active!==sec) out.push(id+' 未激活');
          else if(txt.length<4) out.push(id+' 内容为空 len='+txt.length);
          else if(cs.opacity==='0') out.push(id+' opacity=0');
        }catch(e){ out.push(id+' 异常:'+e.message); }
      }
      return out;
    })()`);
    const emptyScenes = (res1 && res1.__err) ? ['JS 异常: ' + res1.__err] : (res1 || []);
    await t.same('所有场景都能进入且有可见内容', emptyScenes, []);
    emptyScenes.slice(0, 20).forEach(s => t.note('  空场景: ' + s));
  }

  /* ---------- 第二层：每个场景的每个按钮点一下 ---------- */
  if (LAYER === '2' || LAYER === 'both') {
    const res2 = await h.ev(`(async function(){
      const sleep=ms=>new Promise(r=>setTimeout(r,ms));
      const out=[];
      /* 快照要能捕捉动态容器（念白解释、翻开的本子、展开的抽屉）。
         只看 innerText 会漏 —— 文字没变但结构变了的情况也存在，
         所以同时比较 innerHTML 长度和全文。 */
      function snap(){
        const s=document.querySelector('.scene.active');
        if(!s) return 'NOSEQ';
        return JSON.stringify({
          id:s.id,
          hash:location.hash,
          txt:(s.innerText||'').replace(/\\s+/g,''),
          html:s.innerHTML.length,
          body:document.body.innerText.replace(/\\s+/g,'').length,
          mind:JSON.stringify(mindLog||{}),
          aud:JSON.stringify(aud9Choice||{}),
          ans:JSON.stringify(answers||[]),
          cls:document.body.className
        });
      }
      for(const id of ${JSON.stringify(scenes)}){
        try{
          go(id); await sleep(900);
          const sec=document.getElementById('s-'+id);
          if(!sec) continue;
          const btns=Array.prototype.slice.call(sec.querySelectorAll('button'));
          for(const b of btns){
            const label=(b.innerText||b.textContent||'').replace(/\\s+/g,'').slice(0,14);
            if(b.disabled) continue;
            /* 跳过不可见的按钮：display:none 的"接着上次"在无存档时本来就不该有反应，
               那是设计，不是失效。 */
            const cs=getComputedStyle(b);
            if(cs.display==='none'||cs.visibility==='hidden'||+b.offsetWidth===0||+b.offsetHeight===0) continue;
            /* 幂等按钮：已经是当前状态时点了不变化，这是设计。
               典型是老人机上的"语音/通话"切换键（默认就在语音模式）。
               对这类按钮，先切到另一个状态再点，才能验证它真的有反应。 */
            if(b.classList.contains('on')&&b.className.indexOf('fn')>=0){
              const sib=Array.prototype.slice.call(b.parentNode.children).filter(x=>x!==b&&x.tagName==='BUTTON');
              if(sib.length){
                sib[0].click();
                await sleep(500);
              }
            }
            let threw=null, before='', after='';
            try{
              before=snap();
              b.click();
              await sleep(900);
              after=snap();
            }catch(e){ threw=String(e&&e.message||e); }
            if(threw) out.push(id+' 「'+label+'」点击抛异常: '+threw);
            else if(before===after) out.push(id+' 「'+label+'」点击无任何变化（疑似空点）');
            try{ go(id); await sleep(500); }catch(e){}
          }
        }catch(e){ out.push(id+' 巡检异常: '+e.message); }
      }
      return out;
    })()`);
    const noop = (res2 && res2.__err) ? ['JS 异常: ' + res2.__err] : (res2 || []);
    await t.same('所有场景的所有按钮点击后都有反馈', noop, []);
    noop.slice(0, 40).forEach(s => t.note('  ' + s));
  }

  const code = await t.close(h);
  process.exit(code);
})();
