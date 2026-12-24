// Headless Chromium smoke test for all finished-jewelry display categories.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const chrome = process.env.CHROME_PATH;
const base = process.env.BASE_URL || 'http://127.0.0.1:8123';
if (!chrome) throw new Error('CHROME_PATH is required');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-showcase-'));
const port = 12000 + Math.floor(Math.random() * 10000);
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--window-size=1280,900', '--remote-debugging-port=' + port,
  '--user-data-dir=' + profile, 'about:blank'
], { stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
try {
  let targets;
  for (let i = 0; i < 80; i++) {
    try {
      targets = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
      if (targets.some(x => x.type === 'page')) break;
    } catch {}
    await sleep(250);
  }
  const page = targets?.find(x => x.type === 'page');
  if (!page) throw new Error('Chromium DevTools page did not start');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  let nextId = 0;
  const pending = new Map();
  const runtimeErrors = [];
  ws.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'Runtime exception');
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      runtimeErrors.push(msg.params.entry.text);
    }
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 15000);
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text);
    return result.result?.result?.value;
  };
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/index.html?showcase-smoke=1' });
  let ready = false;
  for (let i = 0; i < 40; i++) {
    ready = await evaluate('!!window.__jjxp && !!window.__jjxp.CFG').catch(() => false);
    if (ready) break;
    await sleep(250);
  }
  if (!ready) throw new Error('Game did not expose its debug API; check boot/runtime errors');
  fs.mkdirSync('artifacts/showcase-smoke', { recursive: true });
  const categories = ['bangle', 'ring', 'stud', 'earring', 'pendant', 'necklace', 'lock', 'buddha'];
  const results = [];
  for (const category of categories) {
    const prepared = await evaluate(`(async()=>{const X=window.__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(180);const S=X.S;S.day=5;S.cash=50000;S.stock=20;S.showcase=[];S.customers=[];S.customersDay=5;S.eventId='steady';S.eventChoice=0;S.lastReport=null;X.debugRender();await wait(100);document.querySelector('[data-act="drawer"][data-tab="showcase"]')?.click();await wait(120);document.querySelector('[data-act="craftShowcase"][data-cat=" + category + "]')?.click();await wait(180);for(let i=0;i<30&&X.mode==='tools';i++){const tool=X.CFG.tools[X.stage]?.id;if(tool)X.pickTool(tool);await wait(90);}if(!X.S.active||!X.craft)return {ok:false,mode:X.mode,reason:'showcase craft did not start'};X.debugToResult();await wait(120);return {ok:X.mode==='result',mode:X.mode,category:X.craft.category,stage:X.stage,score:X.result?.finalTotal};})()`);
    if (!prepared?.ok || prepared.category !== category) throw new Error('Failed to enter result display for ' + category + ': ' + JSON.stringify(prepared));
    await sleep(900);
    const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join('artifacts/showcase-smoke', category + '.png'), Buffer.from(screenshot.result.data, 'base64'));
    results.push(prepared);
  }
  if (runtimeErrors.length) throw new Error('Browser runtime errors: ' + runtimeErrors.join(' | '));
  fs.writeFileSync('artifacts/showcase-smoke/results.json', JSON.stringify({ categories: results, runtimeErrors }, null, 2));
  console.log(JSON.stringify({ categories: results, runtimeErrors }, null, 2));
} finally {
  try { ws?.close(); } catch {}
  browser.kill('SIGTERM');
  fs.rmSync(profile, { recursive: true, force: true });
}
