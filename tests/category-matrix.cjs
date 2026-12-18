// 19 品类矩阵关键帧截图脚本（需先启动 http://127.0.0.1:8123 静态服务，并安装 Edge）
// 运行：node tests/category-matrix.cjs
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const edge = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8123';
const VER = process.env.JJ_VERSION || '20261218n';
const outDir = path.join(__dirname, '..', 'acceptance', 'screens');
fs.mkdirSync(outDir, { recursive: true });
const ud = process.env.TEMP + '\\jjdl_' + Date.now();
fs.mkdirSync(ud, { recursive: true });
const port = 9600 + Math.floor(Math.random() * 300);
const p = spawn(edge, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=390,844', '--remote-debugging-port=' + port, '--user-data-dir=' + ud, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let list;
  for (let i = 0; i < 60; i++) {
    try {
      list = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
      if (list.length) break;
    } catch (e) {}
    await sleep(250);
  }
  const t = list.find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0;
  const pend = {};
  const errs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend[m.id]) { pend[m.id](m.result); delete pend[m.id]; }
    else if (m.method === 'Runtime.exceptionThrown') errs.push('EX:' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'ex'));
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return { ERR: r.exceptionDetails.exception?.description || r.exceptionDetails.text };
    return r.result?.value;
  };
  const shot = async (name) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, name), Buffer.from(s.data, 'base64'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: BASE + '/index.html?v=' + VER });
  await sleep(4500);
  const cats = ['bangle', 'ring', 'stud', 'earring', 'pendant', 'necklace', 'lock', 'buddha'];
  const out = {};
  for (const cat of cats) {
    const info = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.day=5;S.cash=50000;S.stock=20;S.showcase=[];S.customers=[];S.customersDay=5;S.eventId='steady';S.eventChoice=0;S.lastReport=null;X.debugRender();await wait(120);
      let tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');if(!tab){document.querySelector('[data-act="drawer"][data-tab="showcase"]')?.click();await wait(150);tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');}
      document.querySelector('[data-act="craftShowcase"][data-cat="${cat}"]')?.click();await wait(350);
      for(let i=0;i<30&&X.mode==='tools';i++){const tid=X.CFG.tools[X.stage]&&X.CFG.tools[X.stage].id;if(tid)X.pickTool(tid);await wait(150);}
      return {mode:X.mode,stage:X.stage,cat:X.craft&&X.craft.category,engrave:X.craft&&X.craft.hasEngrave()};})()`);
    await sleep(1600);
    await shot(cat + '_melt.png');
    if (!info.engrave) {
      for (const old of [cat + '_engrave.png', cat + '_engrave_done.png']) {
        try { fs.rmSync(path.join(outDir, old)); } catch (e) {}
      }
    }
    if (info.engrave) {
      await ev(`__jjxp.debugStage('engrave')`);
      await sleep(2600);
      await shot(cat + '_engrave.png');
      await ev(`(()=>{const X=__jjxp,c=X.craft;if(!c||!c.engraveMask)return;const NX=c.NX,NZ=c.NZ;let n=0;for(let i=0;i<NX;i++)for(let j=0;j<NZ;j++){const k=i*NZ+j;if(c.engraveMask[k]>0.25){n++;if(n%10<7)c.engraveMap[k]=0.85;}}c.version++;return c.engraveMetrics();})()`);
      await ev(`__jjxp.debugStage('engrave')`);
      await sleep(1200);
      await shot(cat + '_engrave_done.png');
    }
    await ev(`__jjxp.debugStage('polish')`);
    await sleep(2600);
    await shot(cat + '_polish.png');
    out[cat] = info;
  }
  console.log(JSON.stringify(out, null, 1));
  console.log('OUTDIR ' + outDir);
  console.log('ERRS', JSON.stringify(errs));
  ws.close();
  p.kill();
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });