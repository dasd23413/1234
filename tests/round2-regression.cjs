const {spawn}=require("child_process"); const fs=require("fs");
const edge=process.env.EDGE_PATH||"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"; const BASE=process.env.BASE_URL||"http://127.0.0.1:8123";
const ud=process.env.TEMP+"\\jjdl_"+Date.now(); fs.mkdirSync(ud,{recursive:true});const port=9600+Math.floor(Math.random()*300);
const p=spawn(edge,["--headless=new","--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--window-size=390,844","--remote-debugging-port="+port,"--user-data-dir="+ud,"about:blank"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let list;for(let i=0;i<60;i++){try{list=await(await fetch("http://127.0.0.1:"+port+"/json")).json();if(list.length)break}catch(e){}await sleep(250)}
 const t=list.find(x=>x.type==="page");const ws=new WebSocket(t.webSocketDebuggerUrl);let id=0;const pend={};const errs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result);delete pend[m.id]}else if(m.method==="Runtime.exceptionThrown")errs.push("EX:"+(m.params.exceptionDetails?.exception?.description||m.params.exceptionDetails?.text||"ex"));};
 await new Promise(r=>ws.onopen=r);const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
 const ev=async(x)=>{const r=await send("Runtime.evaluate",{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)return {ERR:r.exceptionDetails.exception?.description||r.exceptionDetails.text};return r.result?.value};
 const shot=async(name)=>{const s=await send("Page.captureScreenshot",{format:"png"});fs.writeFileSync(process.env.TEMP+"\\"+name,Buffer.from(s.data,"base64"));};
 await send("Runtime.enable");await send("Page.enable");
 await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await send("Page.navigate",{url:BASE+"/index.html"});await sleep(4500);
 const out={};
 out.boot=await ev(`({mode:__jjxp.mode,sceneMode:__jjxp.sceneMode,platform:__jjxp.platform.name,ver:document.querySelector('script[type=module]').src})`);
 // 项链 5 工序检查
 out.necklaceSteps=await ev(`(()=>{const C=__jjxp.craft.constructor;const a=new C(__jjxp.CFG,{jobType:'bespoke',category:'necklace',spec:{category:'necklace',pattern:'scroll'}});const b=new C(__jjxp.CFG,{jobType:'bespoke',category:'lock',spec:{category:'lock',pattern:'longevity'}});return {necklaceHasEngrave:a.hasEngrave(),lockHasEngrave:b.hasEngrave(),stageList:a.stages?a.stages():null};})()`);
 // 开始项链自制，切到精雕/抛光看镜头与模型
 out.startNecklace=await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(300);const S=X.S;S.day=5;S.cash=50000;S.stock=20;S.showcase=[];S.customers=[];S.customersDay=5;S.eventId='steady';S.eventChoice=0;S.lastReport=null;X.debugRender();await wait(150);
   let tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');if(!tab){document.querySelector('[data-act="drawer"][data-tab="showcase"]')?.click();await wait(150);tab=document.querySelector('.drawerTabs [data-act="drawer"][data-tab="showcase"]');}
   document.querySelector('[data-act="craftShowcase"][data-cat="necklace"]')?.click();await wait(350);
   for(let i=0;i<30&&X.mode==='tools';i++){const tid=X.CFG.tools[X.stage]&&X.CFG.tools[X.stage].id;if(tid)X.pickTool(tid);await wait(150);}
   const r={mode:X.mode,stage:X.stage,cat:X.craft.category,engrave:X.craft.hasEngrave()};
   X.debugStage('polish');await wait(2600);return r;})()`);
 await sleep(500); await shot("jjx_nk_polish.png");
 out.polishState=await ev(`({stage:__jjxp.stage,mode:__jjxp.mode,cat:__jjxp.craft.category})`);
 // 项链已取消精雕，不再切到 engrave；改验证项链无精雕阶段且可进入抛光
 // 回炉逻辑：低分失败 -> 金料返还
 out.remelt=await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));const S=X.S;X.debugStage('weigh');await wait(100);X.debugToResult();await wait(120);const beforeStock=S.stock;const beforeShow=S.showcase.length;const low=X.result&&X.result.low;const score=X.result&&X.result.finalTotal;if(!low)return {low,score,note:'not low'};X.failOrder();await wait(150);return {low,score,beforeStock,afterStock:S.stock,delta:+(S.stock-beforeStock).toFixed(2),show:beforeShow,doneText:document.body.innerText.includes('回炉'),mode:X.mode};})()`);
 await shot("jjx_remelt_done.png");
 // 现金透支即时提示
 out.negPrompt=await ev(`(async()=>{const X=__jjxp;const wait=ms=>new Promise(r=>setTimeout(r,ms));X.restartGame();await wait(250);const S=X.S;S.cash=-30;S.stock=10;S.goldPrice=800;S.eventId='steady';S.eventChoice=0;S.customers=[];S.customersDay=S.day;X.debugRender();await wait(120);return {pending:S.pendingAssetPrompt,bankrupt:S.bankrupt,txt:document.getElementById('panel').innerText.slice(0,60)};})()`);
 // 教程提示 & 秤读数
 out.tutorial=await ev(`(()=>{const X=__jjxp;X.restartGame();const S=X.S;S.eventId='steady';S.eventChoice=0;X.debugRender();return {hasTut:!!document.querySelector('.tutBanner'),txt:document.querySelector('.tutBanner')?.innerText||''};})()`);
 console.log(JSON.stringify(out,null,1));console.log("ERRS",JSON.stringify(errs));
 ws.close();p.kill();process.exit(0);
})().catch(e=>{console.error("ERR",e);process.exit(1)});