/* 窄屏视觉复验：375×812（手机） */
const { launch, sleep } = require('./lib/harness');
(async () => {
  const h = await launch({ port: 9465, profile: 'profileMobile', width: 375, height: 812 });
  for (const s of [{id:'ch1',n:'m1-ch1'},{id:'letter',n:'m2-letter'},{id:'card3',n:'m3-card3'},{id:'index',n:'m4-index'}]) {
    await h.ev(`(async function(){
      const sleep=ms=>new Promise(r=>setTimeout(r,ms));
      go('${s.id}'); await sleep(2600);
    })()`);
    await h.shot(`mob-${s.n}.png`);
    console.log('shot ' + s.n);
  }
  await h.close();
})();
