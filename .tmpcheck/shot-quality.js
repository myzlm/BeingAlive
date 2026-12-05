/* 画质对比截图：抓关键场景，用来看细节优化前后 */
const { launch, sleep, ROOT } = require('./lib/harness');
const path = require('path');
const fs = require('fs');

const TAG = process.argv[2] || 'q';
const SHOTS = [
  { id: 'splash', name: '01-splash' },
  { id: 'ch1', name: '02-ch1' },
  { id: 'note', name: '03-note' },
  { id: 'box', name: '04-box' },
  { id: 'card3', name: '05-card3' },
  { id: 'ledger', name: '06-ledger' },
  { id: 'voice5', name: '07-voice5' },
  { id: 'room9', name: '08-room9' },
  { id: 'letter', name: '09-letter' },
  { id: 'index', name: '10-index' },
  { id: 'end', name: '11-end' },
  { id: 'pc', name: '12-pc' },
];

(async () => {
  const h = await launch({ port: 9450, profile: 'profileQual', width: 1100, height: 1500 });
  for (const s of SHOTS) {
    await h.ev(`(async function(){
      const sleep=ms=>new Promise(r=>setTimeout(r,ms));
      go('${s.id}'); await sleep(2600);
    })()`);
    await h.shot(`${TAG}-${s.name}.png`);
    console.log('shot ' + s.name);
  }
  await h.close();
})();
