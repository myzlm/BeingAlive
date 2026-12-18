/* 游玩体验回归：入场节奏 / 可以不等 / 重访不重播 / 滚动归零 / 安全出口
 *
 * 这些不是"功能在不在"，而是"玩起来顺不顺"：
 *  1. 入场动画得从"进入那一刻"开始（原来页面加载时就在后台播完了，每卷的节奏其实一直没播过）
 *  2. 等不及的人点空白 / 空格 / 回车，字一次全出来
 *  3. 还没浮现的按钮不能被误点（它此刻是看不见的）
 *  4. 回到看过的场景不该再等一遍十几秒
 *  5. 换场滚动要归零（原来会停在上次滚到的半截）
 *  6. "停"是安全出口：按下去立刻把话说完，"回去"立刻回到原处
 *  7. 深链接直进 lastframe，按钮不该还等 19.5 秒（.all 的漏网之鱼）
 *  8. 支线（冰箱/纸箱）的按钮不该被 .acts 默认的 8.8 秒拖住
 *  9. 触屏没有 hover，热点也得透出一点形
 */
const { launch, Suite, sleep, ROOT } = require('./lib/harness');
const path = require('path');
const fs = require('fs');

(async () => {
  const h = await launch({ port: 9486, profile: 'profileExp', width: 1000, height: 800 });
  const t = new Suite('experience', h);

  /* 这个 profile 可能留着上一次跑的存档：先清干净，免得 seenItem 改了按钮去向大家就跑偏 */
  await h.ev(`(function(){
    try{ localStorage.removeItem('beingalive.save.v1'); }catch(e){}
    resetState();
    document.querySelectorAll('.scene.all').forEach(function(s){ s.classList.remove('all'); });
    Object.keys(playedOnce).forEach(function(k){ delete playedOnce[k]; });
    return 1;
  })()`);

  /* ---------- 1. 入场节奏从进入那一刻开始 ---------- */
  await h.ev(`go('ch1'); void 0`);
  await sleep(1100);
  const s1 = await h.ev(`(function(){
    var sec=document.getElementById('s-ch1');
    var st=sec.querySelectorAll('.stanza');
    var acts=sec.querySelector('.acts');
    return {
      all:sec.classList.contains('all'),
      firstOp:getComputedStyle(st[0]).opacity,
      actsOp:getComputedStyle(acts).opacity,
      actsPE:getComputedStyle(acts).pointerEvents,
      hint:document.getElementById('revealHint').classList.contains('on')
    };
  })()`);
  t.same('首进卷一：不是整场直出', s1.all, false);
  t.same('首进卷一：第一段还在等（动画从进入时才开始）', s1.firstOp, '0');
  t.same('首进卷一：按钮还没浮现', s1.actsOp, '0');
  t.same('未浮现的按钮区不接指针', s1.actsPE, 'none');
  t.same('刚进来还没到提示的时候', s1.hint, false);

  await sleep(2000);
  const s2 = await h.ev(`(function(){
    var sec=document.getElementById('s-ch1');
    var st=sec.querySelectorAll('.stanza');
    return {
      firstOp:getComputedStyle(st[0]).opacity,
      laterOp:getComputedStyle(st[2]).opacity,
      actsOp:getComputedStyle(sec.querySelector('.acts')).opacity,
      hint:document.getElementById('revealHint').classList.contains('on')
    };
  })()`);
  t.same('等一会儿：第一段出来了', s2.firstOp, '1');
  t.same('等一会儿：靠后的段还没出来（节奏是真的在播）', s2.laterOp, '0');
  t.same('等一会儿：按钮仍没浮现', s2.actsOp, '0');
  t.same('等得久了出现「轻点任意处」提示', s2.hint, true);

  /* ---------- 2. 点空白 → 立即全部显示 ---------- */
  await h.ev(`document.querySelector('#s-ch1 .wrap').click(); void 0`);
  await sleep(150);
  const s3 = await h.ev(`(function(){
    var sec=document.getElementById('s-ch1');
    var acts=sec.querySelector('.acts');
    return {all:sec.classList.contains('all'), actsOp:getComputedStyle(acts).opacity,
      actsPE:getComputedStyle(acts).pointerEvents, hint:document.getElementById('revealHint').classList.contains('on')};
  })()`);
  t.same('点空白：整场立即显示', s3.all, true);
  t.same('点空白：按钮立刻在场', s3.actsOp, '1');
  t.same('点空白：按钮区立刻可点', s3.actsPE, 'auto');
  t.same('点空白：提示收起', s3.hint, false);

  /* ---------- 3. 真按钮照常工作（不被"全部显示"吃掉） ---------- */
  await h.ev(`document.getElementById('ch1Go').click(); void 0`);
  await sleep(700);
  await t.eq('可见按钮正常跳转', `document.querySelector('.scene.active').id`, 's-uniform');

  /* ---------- 4. 看过的场景再回来不等第二遍 ---------- */
  await h.ev(`go('ch2'); void 0`);
  await sleep(800);
  const r1 = await h.ev(`({all:document.getElementById('s-ch2').classList.contains('all'), acts:getComputedStyle(document.querySelector('#s-ch2 .acts')).opacity})`);
  t.same('首进卷二：仍在按节奏浮现', r1.all, false);
  t.same('首进卷二：按钮尚未出现', r1.acts, '0');
  await h.ev(`go('uniform'); void 0`); await sleep(350);
  await h.ev(`go('ch2'); void 0`); await sleep(500);
  const r2 = await h.ev(`({all:document.getElementById('s-ch2').classList.contains('all'), acts:getComputedStyle(document.querySelector('#s-ch2 .acts')).opacity})`);
  t.same('重访卷二：整场直接显示（不再等）', r2.all, true);
  t.same('重访卷二：按钮立刻在场', r2.acts, '1');

  /* ---------- 5. 空格立即显示；按钮上的回车不抢 ---------- */
  await h.ev(`go('ch3'); void 0`);
  await sleep(700);
  await t.false('首进卷三：未整场显示', `document.getElementById('s-ch3').classList.contains('all')`);
  await h.ev(`document.getElementById('s-ch3').dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true})); void 0`);
  await sleep(150);
  await t.true('空格：整场立即显示', `document.getElementById('s-ch3').classList.contains('all')`);

  await h.ev(`go('ch6'); void 0`);
  await sleep(700);
  await h.ev(`(function(){var b=document.getElementById('ch6Go'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);
  await sleep(150);
  await t.false('焦点在按钮上按回车：不当作「全部显示」', `document.getElementById('s-ch6').classList.contains('all')`);

  /* ---------- 6. 换场滚动归零 ---------- */
  await h.ev(`go('ch1'); void 0`);
  await sleep(500);
  await t.true('先确认卷一是真能滚的', `document.getElementById('s-ch1').scrollHeight>document.getElementById('s-ch1').clientHeight`);
  await h.ev(`document.getElementById('s-ch1').scrollTop=9999; void 0`);
  const sc1 = await h.ev(`document.getElementById('s-ch1').scrollTop`);
  await h.ev(`go('uniform'); void 0`); await sleep(350);
  await h.ev(`go('ch1'); void 0`); await sleep(450);
  const sc2 = await h.ev(`document.getElementById('s-ch1').scrollTop`);
  await t.note('scrollTop ' + sc1 + ' -> ' + sc2);
  await t.true('滚动值真的改过', `${sc1} > 100`);
  await t.eq('回到场景从开头看起（滚动归零）', `document.getElementById('s-ch1').scrollTop`, 0);

  /* ---------- 7. 支线按钮不被 .acts 默认 8.8 秒拖住 ---------- */
  await h.ev(`go('ticket2'); void 0`);
  await sleep(450);
  const tk1 = await h.ev(`(function(){var a=document.getElementById('tkActs');return {op:getComputedStyle(a).opacity, pe:getComputedStyle(a).pointerEvents};})()`);
  t.same('冰箱支线：刚进来按钮还没浮现', tk1.op, '0');
  t.same('冰箱支线：未浮现时不接指针', tk1.pe, 'none');
  await sleep(2100);
  const tk2 = await h.ev(`(function(){var a=document.getElementById('tkActs');return {op:getComputedStyle(a).opacity, pe:getComputedStyle(a).pointerEvents, shown:a.classList.contains('shown')};})()`);
  t.same('冰箱支线：2 秒多一点按钮已浮现（不用等 8.8 秒）', tk2.op, '1');
  t.same('冰箱支线：浮现后恢复可点', tk2.pe, 'auto');
  t.same('冰箱支线：浮现后打上 shown', tk2.shown, true);

  /* ---------- 8. "停"是安全出口：立刻在场，回去立刻回到原处 ---------- */
  await h.ev(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); void 0`);
  await sleep(700);
  const st1 = await h.ev(`(function(){var sec=document.getElementById('s-stop');return {active:document.querySelector('.scene.active').id, all:sec.classList.contains('all'), acts:getComputedStyle(sec.querySelector('.acts')).opacity};})()`);
  t.same('Esc 到停', st1.active, 's-stop');
  t.same('停：整场立刻显示（不让人在安全出口再等）', st1.all, true);
  t.same('停：「回去」立刻在场', st1.acts, '1');
  await h.ev(`document.getElementById('resumeBtn').click(); void 0`);
  await sleep(500);
  const st2 = await h.ev(`({active:document.querySelector('.scene.active').id, all:document.getElementById('s-ticket2').classList.contains('all')})`);
  t.same('从停回去：回到刚才那一场', st2.active, 's-ticket2');
  t.same('从停回去：立刻在场不重播', st2.all, true);

  /* ---------- 8b. 真实指针可达性（elementFromPoint 走 pointer-events，.click() 不走） ---------- */
  const hitTk = await h.ev(`(function(){
    var b=document.getElementById('tkOpen'); b.scrollIntoView({block:'center'});
    var r=b.getBoundingClientRect();
    var hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
    return {ok:!!hit&&(hit===b||b.contains(hit)), pe:getComputedStyle(b).pointerEvents};
  })()`);
  t.same('冰箱支线按钮：真实指针点得到', hitTk.ok, true);
  await h.ev(`go('audit9'); void 0`);
  await sleep(700);
  const hitAu = await h.ev(`(function(){
    var el=document.getElementById('aujuan'); if(!el) return {ok:false, why:'no au', pe:'?'};
    el.scrollIntoView({block:'center'});
    var r=el.getBoundingClientRect();
    var hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
    return {ok:!!hit&&(hit===el||el.contains(hit)), pe:getComputedStyle(el).pointerEvents};
  })()`);
  t.same('归档九宫格：真实指针点得到（别被按钮区开关误伤）', hitAu.ok, true);
  t.same('归档九宫格：pointer-events 没被关掉', hitAu.pe, 'auto');
  await h.ev(`go('index'); void 0`);
  await sleep(700);
  const hitIx = await h.ev(`(function(){
    var el=document.querySelector('.idxrow:not(.lock)'); if(!el) return {ok:false, why:'no row'};
    el.scrollIntoView({block:'center'});
    var r=el.getBoundingClientRect();
    var hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
    return {ok:!!hit&&(hit===el||el.contains(hit))};
  })()`);
  t.same('索引行：真实指针点得到', hitIx.ok, true);

  /* ---------- 9. 深链接直进最后一帧：按钮立刻在（曾要等 19.5 秒） ---------- */
  await h.ev(`location.hash='#lastframe'; void 0`);
  await sleep(1300);
  const lf = await h.ev(`(function(){
    var sec=document.getElementById('s-lastframe');
    return {active:document.querySelector('.scene.active').id,
      acts:getComputedStyle(sec.querySelector('.lfacts')).opacity,
      hint:getComputedStyle(sec.querySelector('.lfhint')).opacity,
      txt:getComputedStyle(sec.querySelector('.lftext p')).opacity};
  })()`);
  t.same('深链接到最后一帧', lf.active, 's-lastframe');
  t.same('最后一帧：正文立刻在场', lf.txt, '1');
  t.same('最后一帧：「我出去了」按钮立刻在场', lf.acts, '1');
  t.same('最后一帧：按钮下的说明立刻在场', lf.hint, '1');

  /* ---------- 10. 触屏：热点不能一辈子隐身（静态规则在） ---------- */
  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  t.same('触屏热点规则存在', /@media\s*\(hover:none\)\{[^}]*\.hotrect\{/.test(src.replace(/\s+/g, ' ')), true);
  t.same('热点呼吸动画有 keyframes', /@keyframes hotpulse\{/.test(src), true);

  const code = await t.close(h);
  process.exit(code);
})();
