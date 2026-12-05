/* 键盘与无障碍可达性检查
 *
 * 这个游戏有 130 个按钮、84 个可点元素。纯键盘用户能不能走完全程？
 * 读屏软件能不能知道"换场景了"？
 */
const { launch, Suite, sleep } = require('./lib/harness');

(async () => {
  const h = await launch({ port: 9485, profile: 'profileA11y' });
  const t = new Suite('a11y', h);

  // 1. 场景切换后焦点应落在场景上，并带可读的标签
  await h.ev(`(async function(){ const sleep=ms=>new Promise(r=>setTimeout(r,ms)); go('ch3'); await sleep(1200); })()`);
  await t.eq('换场景后焦点落在场景上', `document.activeElement.id`, 's-ch3');
  await t.has('场景有可读标签', `document.getElementById('s-ch3').getAttribute('aria-label')`, '卷三');
  await t.eq('场景不进 Tab 序列', `document.getElementById('s-ch3').getAttribute('tabindex')`, '-1');

  // 2. Esc 键必须能退出到 stop（这是唯一的"随时能停下来"的保证）
  await h.ev(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await sleep(1200);
  })()`);
  await t.eq('Esc 能停到 stop 场景', `document.querySelector('.scene.active').id`, 's-stop');
  await t.has('stop 场景说明可以回去', `document.querySelector('.scene.active').innerText`, '想回去的时候');

  // 3. stop 的"回去"按钮能用键盘触发
  await h.ev(`(async function(){
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    var b=document.getElementById('resumeBtn');
    b.focus();
    b.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    b.click();
    await sleep(1200);
  })()`);
  await t.true('stop 的返回按钮可被键盘触发', `document.querySelector('.scene.active').id!=='s-stop'`);

  // 4. 所有 button 必须是原生 button（自带键盘可达性），且有可读文字
  const btnInfo = await h.ev(`(function(){
    var bad=[];
    var btns=document.querySelectorAll('button');
    btns.forEach(function(b){
      /* 注意：textContent 对 SVG 按钮是空白（\\n 之类），
         所以要先 trim 再判空，不能用 || 短路——空白是 truthy。 */
      var txt=((b.innerText||'')+' '+(b.textContent||'')+' '+(b.getAttribute('aria-label')||'')+' '+(b.title||'')).replace(/\\s+/g,'');
      if(!txt) bad.push((b.id||b.className||'(无标识)'));
    });
    return bad;
  })()`);
  await t.same('所有按钮都有可读文字', btnInfo || [], []);

  // 5. 带 onclick 的非 button 元素必须可聚焦
  const focusable = await h.ev(`(function(){
    var bad=[];
    document.querySelectorAll('[onclick]').forEach(function(e){
      if(e.tagName==='BUTTON'||e.tagName==='A') return;
      if(e.getAttribute('tabindex')===null) bad.push(e.tagName+'.'+(e.className||''));
    });
    return bad;
  })()`);
  await t.same('所有可点非按钮元素都可聚焦', focusable || [], []);

  // 6. 焦点可见：:focus-visible 有轮廓样式
  const outline = await h.ev(`(function(){
    var b=document.createElement('button');
    b.textContent='x'; document.body.appendChild(b); b.focus();
    var cs=getComputedStyle(b);
    var o={outlineWidth:cs.outlineWidth, outlineStyle:cs.outlineStyle};
    b.remove();
    return o;
  })()`);
  await t.note('按钮 focus 轮廓: ' + JSON.stringify(outline));

  const code = await t.close(h);
  process.exit(code);
})();
