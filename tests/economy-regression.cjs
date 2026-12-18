const {spawn}=require("child_process"); const fs=require("fs");
const edge="C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const ud=process.env.TEMP+"\\jjdl_"+Date.now(); fs.mkdirSync(ud,{recursive:true});const port=9600+Math.floor(Math.random()*300);
const p=spawn(edge,["--headless=new","--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--window-size=390,844","--remote-debugging-port="+port,"--user-data-dir="+ud,"about:blank"],{stdio:"ignore"});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let list;for(let i=0;i<50;i++){try{list=await(await fetch("http://127.0.0.1:"+port+"/json")).json();if(list.length)break}catch(e){}await sleep(250)}
 const t=list.find(x=>x.type==="page");const ws=new WebSocket(t.webSocketDebuggerUrl);let id=0;const pend={};const errs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result);delete pend[m.id]}else if(m.method==="Runtime.exceptionThrown")errs.push("EX:"+(m.params.exceptionDetails?.exception?.description||m.params.exceptionDetails?.text||"ex"));};
 await new Promise(r=>ws.onopen=r);const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
 const ev=async(x)=>{const r=await send("Runtime.evaluate",{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)return {ERR:r.exceptionDetails.exception?.description||r.exceptionDetails.text};return r.result?.value};
 await send("Runtime.enable");await send("Page.enable");
 await send("Page.navigate",{url:"http://127.0.0.1:8123/index.html"});await sleep(4500);
 await ev(`(()=>{const X=__jjxp;const tpl=X.CFG.customers.find(t=>t.jobType==='bespoke');const c={cid:'tst_bsp',kind:'job',archetype:tpl.id,category:'ring',name:tpl.name,jobType:'bespoke',line:tpl.line,story:'',color:tpl.color,accent:tpl.accent,weight:5,fee:2000,baseFee:2000,S:X.S.goldPrice,minScore:tpl.minScore,hagglesLeft:3,haggleBonus:0,spec:{...tpl.spec,category:'ring',pattern:'bamboo',label:'竹节定制'},day:X.S.day};X.S.stock=40;X.S.customers=[c];X.S.customersDay=X.S.day;const chip=document.querySelector('[data-act="selectCust"]');if(chip){chip.dataset.cid='tst_bsp';chip.click();}const sb=document.querySelector('[data-act="startJob"]');if(sb)sb.dataset.cid='tst_bsp';})()`);
 await sleep(500); await ev(`document.querySelector('[data-act="startJob"]')?.click()`); await sleep(1000);
 const out=await ev(`(()=>{
  const c=__jjxp.craft, CFG=__jjxp.CFG, R={};
  // ---- 熔金火候 ----
  let n=0; while(!c.meltMetrics().ready && n<2000){ n++; c.melt(0.05, 0.05+(n%10)*0.1, 0.1+((n*3)%10)*0.09, true); }
  for(let i=0;i<40;i++) c.melt(0.05,0.5,0.5,false);
  R.heat=((m)=>({ready:m.ready,score:+m.score.toFixed(1),cov:+m.coverage.toFixed(2),even:+m.even.toFixed(2),tAvg:Math.round(m.tAvg)}))(c.meltMetrics());
  // ---- 浇铸：模拟按住倾斜+左右扫槽 ----
  const cr=c.cast(); R.castCall=cr.ok;
  const runCast=(cX, seconds, aimFn, tiltFn)=>{ const N=Math.round(seconds*60); for(let f=0;f<N;f++){ cX.castPour(1/60, aimFn(f/60), tiltFn(f/60), true); } };
  // 真实手感：1.4s 扫满整条模槽一个来回，倾斜约 0.62，连续 3 个来回
  runCast(c, 8.4, (t)=>{ const ph=(t/1.4)%2; return ph<1 ? 0.04+0.92*ph : 0.96-0.92*(ph-1); }, ()=>0.62);
  const cm=c.castMetrics(); R.cast={cover:+cm.cover.toFixed(2),even:+cm.even.toFixed(2),smooth:+cm.smooth.toFixed(2),live:+cm.liveScore.toFixed(1),ready:cm.ready,complete:cm.complete};
  // 快速乱扫（0.6s 一个来回）+ 过猛倾斜对比
  const c2=new c.constructor(CFG,{jobType:'bespoke',category:'ring',spec:c.spec});
  let n2=0; while(!c2.meltMetrics().ready && n2<2000){ n2++; c2.melt(0.05, 0.05+(n2%10)*0.1, 0.1+((n2*3)%10)*0.09, true); }
  c2.cast(); runCast(c2, 5, (t)=>{ const ph=(t/0.6)%2; return ph<1 ? 0.04+0.92*ph : 0.96-0.92*(ph-1); }, ()=>0.96);
  const cm2=c2.castMetrics(); R.castFastTurb={cover:+cm2.cover.toFixed(2),smooth:+cm2.smooth.toFixed(2),live:+cm2.liveScore.toFixed(1)};
  c.coolMelt(); R.meltScore=+(c.meltMetrics().score).toFixed(1);
  // ---- 锻打：轻击均匀 vs 重击乱砸 ----
  const c3=new c.constructor(CFG,{jobType:'bespoke',category:'ring',spec:c.spec});
  let t=0; for(let pass=0;pass<3;pass++){ for(let ui=0;ui<9;ui++){ const u=0.06+ui*0.11, v=(ui%2)?0.7:0.3; t+=0.32; c3.hammerStrike(u,v,0.55,pass===0&&ui===0?null:0.32); if(c3.hammerMetrics().complete) break; } if(c3.hammerMetrics().complete) break; }
  const h3=c3.hammerMetrics(); R.hammerLight={progress:+h3.progress.toFixed(2),scH:+h3.scoreH.toFixed(1),scF:+h3.scoreFlat.toFixed(1),unif:+h3.unif.toFixed(2),flat:+h3.flat.toFixed(2),rhythm:+h3.rhythm.toFixed(2),light:c3.lightCount,heavy:c3.heavyCount};
  const c4=new c.constructor(CFG,{jobType:'bespoke',category:'ring',spec:c.spec});
  let m=0; while(!c4.hammerMetrics().complete && m<40){ c4.hammerStrike(0.5,0.5,1.0,0.16); m++; }
  const h4=c4.hammerMetrics(); R.hammerHeavy={progress:+h4.progress.toFixed(2),scH:+h4.scoreH.toFixed(1),scF:+h4.scoreFlat.toFixed(1),unif:+h4.unif.toFixed(2),flat:+h4.flat.toFixed(2),rhythm:+h4.rhythm.toFixed(2),heavy:c4.heavyCount,hardness:+c4.hardness.toFixed(2)};
  // ---- 雕刻：沿纹样槽中心走笔 vs 故意偏离 ----
  const c5=new c.constructor(CFG,{jobType:'engrave',category:'ring',spec:{...c.spec,pattern:'bamboo'}});
  for(let pass=0;pass<3;pass++){ for(let i=0;i<c5.NX;i++){ for(let j=0;j<c5.NZ;j++){ const k=i*c5.NZ+j; if(c5.engraveMask[k]>0.25){ const u=i/(c5.NX-1), v=j/(c5.NZ-1); for(let s=0;s<3;s++) c5.engrave(1/60,u,v,true); } } if(c5.engraveMetrics().ready) break; } if(c5.engraveMetrics().ready) break; }
  const e5=c5.engraveMetrics(); R.engraveOnLine={cov:+e5.coverage.toFixed(2),score:+e5.score.toFixed(1),defect:+e5.defect.toFixed(3),penalty:+e5.penalty.toFixed(1),anyDefect:Array.from(c5.engraveDefect).some(x=>x>0.02)};
  const c6=new c.constructor(CFG,{jobType:'engrave',category:'ring',spec:{...c.spec,pattern:'bamboo'}});
  // 找一处非纹样格故意蹭
  let ou=0.5,ov=0.5; outer: for(let i=0;i<c6.NX;i++)for(let j=0;j<c6.NZ;j++){ if(c6.engraveMask[i*c6.NZ+j]<=0.25 && c6.engraveMask[(i+1)*c6.NZ+j]<=0.25 && c6.engraveMask[(i+2)*c6.NZ+j]<=0.25){ ou=i/(c6.NX-1); ov=j/(c6.NZ-1); break outer; } }
  for(let s=0;s<120;s++) c6.engrave(1/60,ou,ov,true);
  const e6=c6.engraveMetrics(); R.engraveOff={score:+e6.score.toFixed(1),defect:+e6.defect.toFixed(3),penalty:+e6.penalty.toFixed(1),over:+c6.engraveOver.toFixed(2)};
  // ---- 抛光：均匀路径 vs 原地久磨烧糊 ----
  const c7=new c.constructor(CFG,{jobType:'refurb',category:'ring',spec:{...c.spec,pattern:'none'}});
  c7.resetAfter('polish');
  let guard=0; for(let pass=0;pass<12 && !c7.polishMetrics().ready && guard<400000;pass++){ for(let i=0;i<c7.NX;i++){ for(let j=0;j<c7.NZ;j++){ const u=i/(c7.NX-1), v=(i%2?1-j/(c7.NZ-1):j/(c7.NZ-1)); c7.polish(1/45,u,v,true); guard++; if(c7.polishMetrics().ready) break; } if(c7.polishMetrics().ready) break; } }
  const p7=c7.polishMetrics(); R.polishSweep={cov:+p7.coverage.toFixed(2),score:+p7.score.toFixed(1),burn:p7.burnCount,ready:p7.ready,steps:guard};
  const c8=new c.constructor(CFG,{jobType:'refurb',category:'ring',spec:{...c.spec,pattern:'none'}}); c8.resetAfter('polish');
  for(let s=0;s<380;s++) c8.polish(1/60,0.5,0.5,true);
  const p8=c8.polishMetrics(); R.polishBurn={cov:+p8.coverage.toFixed(2),score:+p8.score.toFixed(1),burn:p8.burnCount,localCov:+(1-(c8.rough[Math.floor(c8.NX/2)*c8.NZ+Math.floor(c8.NZ/2)]-CFG.polish.R_MIN)/(CFG.polish.R0-CFG.polish.R_MIN)).toFixed(2)};
  return JSON.stringify(R,null,1);
 })()`);
 console.log(out); console.log("ERRS",JSON.stringify(errs));
 ws.close();spawn("taskkill",["/PID",String(p.pid),"/T","/F"]);process.exit(0);
})().catch(e=>{console.error("ERR",e);process.exit(1)});