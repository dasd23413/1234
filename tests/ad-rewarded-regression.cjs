// TapTap 激励视频回归：无 tap 隐藏入口 / 完整观看发奖 / 中途关闭不发奖 / 单日单次
const { spawn } = require("child_process"); const fs = require("fs");
const edge = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"; const BASE = process.env.BASE_URL || "http://127.0.0.1:8123";
const ud = process.env.TEMP + "\\jjad_" + Date.now(); fs.mkdirSync(ud, { recursive: true }); const port = 9400 + Math.floor(Math.random() * 300);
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
  const out = {};

  // A 非 TapTap 环境：隐藏广告入口
  await send("Page.navigate", { url: BASE + "/index.html" }); await sleep(4500);
  out.noTap = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.cash=5000;S.stock=20;S.day=3;S.eventId='steady';S.eventChoice=0;S.customers=[];S.customersDay=3;S.lastReport=null;S.dailyLedger.tipRev=120;X.debugRender();await wait(100);X.nextDay();await wait(150);return {adsEnabled:X.platform.adsEnabled,tipsTotal:X.S.lastReport&&X.S.lastReport.tipsTotal,hasBtn:!!document.querySelector('.adBonusBtn'),reportDay:X.S.lastReport&&X.S.lastReport.day};})()`);

  // B 注入 TapTap mock SDK 后刷新
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    (function(){
      var closeCb=null, errCb=null, showResult=Promise.resolve();
      var ad={ onLoad:function(cb){return ad;}, onError:function(cb){errCb=cb;return ad;}, onClose:function(cb){closeCb=cb;return ad;}, show:function(){return showResult;}, load:function(){return Promise.resolve();},
        __close:function(res){ if(closeCb) closeCb(res); }, __error:function(err){ if(errCb) errCb(err); } };
      window.__mockAd=ad;
      window.tap={ createRewardedVideoAd:function(){ return ad; } };
      try{localStorage.clear();}catch(e){}
    })();` });
  await send("Page.navigate", { url: BASE + "/index.html" }); await sleep(4500);
  // 准备日结单
  out.prep = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.cash=5000;S.stock=20;S.day=3;S.eventId='steady';S.eventChoice=0;S.customers=[];S.customersDay=3;S.lastReport=null;S.dailyLedger.tipRev=120;X.debugRender();await wait(100);X.nextDay();await wait(150);return {adsEnabled:X.platform.adsEnabled,platform:X.platform.name,tipsTotal:S.lastReport&&S.lastReport.tipsTotal,hasBtn:!!document.querySelector('.adBonusBtn'),cash0:S.cash};})()`);
  // C 中途关闭：不发奖、按钮恢复
  out.abort = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));const S=X.S,c0=S.cash;const btn=document.querySelector('.adBonusBtn');btn.click();await wait(120);window.__mockAd.__close({isEnded:false});await wait(250);const b2=document.querySelector('.adBonusBtn');return {cashDelta:S.cash-c0,adClaimed:!!S.lastReport.adClaimed,adBonus:S.lastReport.adBonus||0,btnStill:!!b2,btnEnabled:b2? !b2.disabled:false};})()`);
  // D 完整观看：发奖一次、入账、单日不可重复
  out.done = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));const S=X.S,c0=S.cash;const btn=document.querySelector('.adBonusBtn');btn.click();await wait(120);window.__mockAd.__close({isEnded:true});await wait(300);return {cashDelta:S.cash-c0,expected:S.lastReport.adBonus,adClaimed:!!S.lastReport.adClaimed,grossRev:S.lastReport.grossRev,netProfit:S.lastReport.netProfit,btnGone:!document.querySelector('.adBonusBtn'),badgeText:(document.querySelector('.adBonusSub')||{}).textContent||''};})()`);
  // E 再次尝试调用：不重复发奖
  out.repeat = await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));const S=X.S,c0=S.cash;const p=X.platform.showRewardedAd();window.__mockAd.__close({isEnded:true});const ok=await p;await wait(100);return {directShowOk:ok,cashDelta:S.cash-c0,adBonus:S.lastReport.adBonus};})()`);
  console.log(JSON.stringify(out, null, 1)); console.log("ERRS", JSON.stringify(errs));
  ws.close(); p.kill(); process.exit(0);
})().catch(e => { console.error("ERR", e); process.exit(1); });