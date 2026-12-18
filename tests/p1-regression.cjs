// P1 自动化回归：定制失败不退顾客金料 / 回炉满仓 / 自制返工扣克重 / 透支跳过 / 打烊结算 / 贷款到期扣款 / 旧存档迁移
const { spawn } = require("child_process"); const fs = require("fs");
const edge = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"; const BASE = process.env.BASE_URL || "http://127.0.0.1:8123";
const ud = process.env.TEMP + "\\jjp1_" + Date.now(); fs.mkdirSync(ud, { recursive: true }); const port = 9900 + Math.floor(Math.random() * 300);
const p = spawn(edge, ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=390,844", "--remote-debugging-port=" + port, "--user-data-dir=" + ud, "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let list; for (let i = 0; i < 60; i++) { try { list = await (await fetch("http://127.0.0.1:" + port + "/json")).json(); if (list.length) break; } catch (e) { } await sleep(250); }
  const t = list.find(x => x.type === "page"); const ws = new WebSocket(t.webSocketDebuggerUrl); let id = 0; const pend = {}; const errs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m.result); delete pend[m.id]; } else if (m.method === "Runtime.exceptionThrown") errs.push("EX:" + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || "ex")); };
  await new Promise(r => ws.onopen = r); const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async x => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return { ERR: r.exceptionDetails.exception?.description || r.exceptionDetails.text }; return r.result?.value; };
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: BASE + "/index.html" }); await sleep(4500);
  const startShowcase = `(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.day=5;S.cash=50000;S.stock=20;S.showcase=[];S.customers=[];S.eventId='steady';S.eventChoice=0;S.lastReport=null;X.debugRender();await wait(120);
    let tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');if(!tab){document.querySelector('[data-act="drawer"][data-tab="showcase"]')?.click();await wait(150);tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');}
    document.querySelector('[data-act="craftShowcase"][data-cat="bangle"]')?.click();await wait(300);return {active:!!X.S.active,isShow:!!(X.S.active&&X.S.active.isShowcaseCraft),weight:X.S.active&&X.S.active.weight};})()`;
  const out = {};
  // A 定制失败：退定金+赔违约金，不退顾客金料到库存
  out.customFail = await ev(`(async()=>{const X=__jjxp;await ${startShowcase};const S=X.S;const stock0=S.stock,scrap0=+(S.scrap.edge+S.scrap.dust+S.scrap.ash).toFixed(3),cash0=S.cash;
    S.active=Object.assign({},S.active,{isShowcaseCraft:false,jobType:'bespoke',name:'定制测试手镯',category:'bangle',weight:5,feed:0.12,deposit:300,fee:800,S:800,minScore:72,buyCost:0,consumables:12,cid:'cust_test_1',color:0x993d3d,accent:0xe2e8f0,spec:{label:'定制单'},reworks:0,reworkLossQty:0});
    X.result={finalTotal:40};X.failOrder();await new Promise(r=>setTimeout(r,120));const d=X.result.delivered;
    return {stockUnchanged:Math.abs(S.stock-stock0)<0.011,stock0,stock1:S.stock,depositRefund:d.depositRefund,penalty:d.penalty,cashDelta:cash0-S.cash,expectedCashOut:d.depositRefund+d.penalty,noRemelt:!d.remelt};})()`);
  // B 自制展示品失败：满库存+满金条柜，折现入账且不丢失
  out.remeltFull = await ev(`(async()=>{const X=__jjxp;await ${startShowcase};const S=X.S;S.stock=9999;S.bars=Array.from({length:120},(_,i)=>({uid:'b'+i,grams:1,kind:'bean',cost:800,day:5}));S.cash=50000;const cash0=S.cash;
    S.active=Object.assign({},S.active,{isShowcaseCraft:true,weight:10,buyCost:100,consumables:10});X.result={finalTotal:40};X.failOrder();await new Promise(r=>setTimeout(r,120));const d=X.result.delivered;
    return {hasRemelt:!!d.remelt,remelt:d.remelt,cashGain:d.remelt&&d.remelt.cashGain,cashDelta:S.cash-cash0,stock:S.stock};})()`);
  // C 自制返工：扣 2% 克重
  out.rework = await ev(`(async()=>{const X=__jjxp;await ${startShowcase};const S=X.S;const before=S.active.weight;X.result={finalTotal:50};X.rework();await new Promise(r=>setTimeout(r,120));return {before,after:S.active&&S.active.weight,loss:+(before-(S.active&&S.active.weight||0)).toFixed(2),expected:+(Math.min(before,Math.max(0.5,0)*0)+before*0.02).toFixed(2)};})()`);
  // D 透支提示：点跳过当天不再重复弹；次日打烊结算前进一天
  out.overdraftSkip = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.cash=-30;S.stock=10;S.goldPrice=800;S.eventId='steady';S.eventChoice=0;S.customers=[];S.customersDay=S.day;S.lastReport=null;X.debugRender();await wait(120);
    const first=!!S.pendingAssetPrompt;const diag={mode:X.mode,cash:S.cash,stock:S.stock,bankrupt:S.bankrupt,lastReport:!!S.lastReport,eventChoice:S.eventChoice,loanPrompt:S.pendingLoanPrompt};const btn=document.querySelector('[data-act="assetPromptSkip"]');if(btn)btn.click();await wait(150);X.debugRender();await wait(120);const second=!!S.pendingAssetPrompt;
    return {firstPrompt:first,skipBtn:!!btn,pendingAfterSkip:second,day:S.day,diag};})()`);
  out.closeDay = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.cash=5000;S.stock=20;S.day=3;S.eventId='steady';S.eventChoice=0;S.customers=[];S.customersDay=3;S.lastReport=null;S.pendingAssetPrompt=false;S.pendingLoanPrompt=false;X.debugRender();await wait(100);const c0=S.cash,d0=S.day;X.nextDay();await wait(100);return {dayBefore:d0,dayAfter:S.day,cashDelta:S.cash-c0,hasReport:!!S.lastReport,diag:{active:!!S.active,pending:S.pendingAssetPrompt,loanPrompt:S.pendingLoanPrompt,bankrupt:S.bankrupt,lastReport:!!S.lastReport,eventChoice:S.eventChoice}};})()`);
  // E 贷款第 7 天到期自动扣款结清
  out.loan = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.day=8;S.cash=50000;S.stock=20;S.bars=[];S.showcase=[];S.loan={principal:1000,borrowDay:1};S.eventId='steady';S.eventChoice=0;S.customers=[];S.lastReport=null;S.pendingAssetPrompt=false;S.pendingLoanPrompt=false;X.debugRender();await wait(100);
    const rate=X.CFG.loan.dailyRate,days=X.CFG.loan.days,due=Math.round(1000*(1+rate*days)),c0=S.cash;X.nextDay();await wait(120);return {due,expectedCashOut:c0-S.cash,loanCleared:S.loan===null,bankrupt:S.bankrupt||null};})()`);
  // F 旧存档迁移
  out.migrate = await ev(`(()=>{localStorage.clear();return {seeded:false};})()`);
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.clear();localStorage.setItem('jjxp_save_v2',JSON.stringify({day:6,cash:4321,stock:12.5,goldPrice:820,bars:[],showcase:[],gallery:[],worksLog:[],collectedCats:['ring']}));}catch(e){}` });
  await send("Page.navigate", { url: BASE + "/index.html?migtest=1" }); await sleep(4500);
  out.migrateAfter = await ev(`(()=>{const S=__jjxp.S;return {day:S.day,cash:S.cash,stock:S.stock,goldPrice:S.goldPrice,legacyRemoved:localStorage.getItem('jjxp_save_v2')===null,collected:S.collectedCats};})()`);
  console.log(JSON.stringify(out, null, 1)); console.log("ERRS", JSON.stringify(errs));
  ws.close(); p.kill(); process.exit(0);
})().catch(e => { console.error("ERR", e); process.exit(1); });