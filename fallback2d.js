// 2D 备用渲染（WebGL 不可用或 Three.js 加载超时时启用）
// 与明亮精品金工维修店风格一致：用 Canvas 2D 画出同一张厚度图 / 温度图 / 粗糙度图及浇铸过水提示。
export function createScene2D(container, craft, CFG) {
  const { NX, NZ } = CFG.grid;
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';
  container.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, ptr = { u: 0.5, v: 0.5 }, time = 0;
  const ripples = [];
  const _c = [0, 0, 0];
  const TKEYS = [
    [25, 0.97, 0.76, 0.33], [430, 0.95, 0.60, 0.22], [700, 1.0, 0.42, 0.12],
    [860, 1.0, 0.66, 0.26], [935, 1.0, 0.93, 0.64], [1000, 1.0, 0.98, 0.84], [1070, 1.0, 0.52, 0.30]
  ];
  function tempColor(t, out) {
    if (t <= TKEYS[0][0]) { out[0] = TKEYS[0][1]; out[1] = TKEYS[0][2]; out[2] = TKEYS[0][3]; return; }
    const last = TKEYS[TKEYS.length - 1];
    if (t >= last[0]) { out[0] = last[1]; out[1] = last[2]; out[2] = last[3]; return; }
    for (let i = 1; i < TKEYS.length; i++) {
      if (t <= TKEYS[i][0]) {
        const a = TKEYS[i - 1], b = TKEYS[i];
        const f = (t - a[0]) / (b[0] - a[0]);
        out[0] = a[1] + (b[1] - a[1]) * f;
        out[1] = a[2] + (b[2] - a[2]) * f;
        out[2] = a[3] + (b[3] - a[3]) * f;
        return;
      }
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = container.clientWidth || 1;
    H = container.clientHeight || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function layout() {
    const padX = Math.max(24, W * 0.14);
    const barH = Math.min(H * 0.28, W * 0.30);
    return { x: padX, y: (H - barH) / 2, w: W - padX * 2, h: barH };
  }

  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const g = layout();
    const u = (cx - r.left - g.x) / g.w;
    const v = (cy - r.top - g.y) / g.h;
    if (u < -0.08 || u > 1.08 || v < -0.08 || v > 1.08) return null;
    const cu = Math.max(0, Math.min(1, u)), cv = Math.max(0, Math.min(1, v));
    const ang = cu * Math.PI * 2;
    return { u: cu, v: cv, px: Math.sin(ang) * 2.5, py: 1.5, pz: Math.cos(ang) * 2.5 };
  }

  const api = {
    dom: canvas,
    resize,
    resizeIfNeeded: resize,
    pick,
    setStage() {},
    orbitInspect() {},
    strike(u, v) {
      ptr.u = u; ptr.v = v;
      ripples.push({ u, v, t: 0, maxT: 0.38 });
      if (ripples.length > 8) ripples.shift();
    },
    tick(dt, stage, pointer, craftRef, modeArg, upgradesArg, extraArg) {
      time += dt;
      if (pointer && pointer.u != null) { ptr.u = pointer.u; ptr.v = pointer.v; }
      const g = layout();

      // 明亮精品店底色 + 防静电青灰工作垫
      ctx.fillStyle = '#eae4da';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#2d4452';
      ctx.fillRect(g.x - 18, g.y - 26, g.w + 36, g.h + 52);
      ctx.strokeStyle = 'rgba(232, 190, 107, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(g.x - 18, g.y - 26, g.w + 36, g.h + 52);

      const showCustDone = modeArg === 'done' && extraArg && !extraArg.hideCustomer && extraArg.activeCustomer;
      if (modeArg === 'shop' || modeArg === 'order' || showCustDone) {
        const showcase = (extraArg && extraArg.showcase) || [];
        const cust = extraArg && extraArg.activeCustomer;
        const queue = (extraArg && extraArg.queueCustomers) || [];
        const upg = upgradesArg || {};
        const slots = (upg.studio || 0) >= 2 ? 3 : (upg.studio || 0) >= 1 ? 2 : 1;
        const cx = W * 0.32, cy = H * 0.42;
        for (let q = 0; q < queue.length; q++) {
          const qx = cx + 80 + q * 54, qy = cy - 18;
          ctx.fillStyle = '#' + (queue[q].color || 0x64748b).toString(16).padStart(6, '0');
          ctx.globalAlpha = 0.45;
          ctx.beginPath(); ctx.arc(qx, qy - 22, 14, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(qx, qy + 12, 22, Math.PI, 0); ctx.fill();
          ctx.globalAlpha = 1;
        }
        if (cust) {
          const bob = showCustDone ? Math.abs(Math.sin(time * 7)) * 8 : Math.sin(time * 2.5) * 3;
          ctx.fillStyle = '#' + (cust.color || 0x3b5998).toString(16).padStart(6, '0');
          ctx.beginPath(); ctx.arc(cx, cy - 34 - bob, 24, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(cx, cy + 20 - bob, 38, Math.PI, 0); ctx.fill();
          if (showCustDone) {
            ctx.fillStyle = '#059669';
            ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('满意收货！', cx, cy - 72 - bob);
          }
        }
        for (let i = 0; i < 3; i++) {
          const sx = cx - 90 + i * 90, sy = cy + 85;
          ctx.beginPath();
          ctx.arc(sx, sy, 22, 0, Math.PI * 2);
          ctx.strokeStyle = i < slots ? (showcase[i] ? '#d99b26' : 'rgba(232,190,107,0.45)') : 'rgba(255,255,255,0.16)';
          ctx.lineWidth = showcase[i] ? 5 : 2;
          ctx.stroke();
        }
        if (modeArg !== 'done') return;
      }

      const cw = g.w / NX, ch = g.h / NZ;
      const targetH = 1 - ((craftRef.spec && craftRef.spec.targetReduce) ? craftRef.spec.targetReduce : CFG.hammer.TARGET_REDUCE);

      if (stage === 'bend') {
        const cx = W / 2, cy = H / 2, rad = Math.min(W, H) * 0.22;
        ctx.strokeStyle = 'rgba(232,190,107,0.22)';
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#f3c65f';
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (craftRef.bendProgress || 0)); ctx.stroke();
      } else if (stage === 'melt' && craftRef.meltPhase === 'cast') {
        ctx.fillStyle = '#ffbf40';
        ctx.fillRect(g.x, g.y + g.h * 0.25, g.w, g.h * 0.5);
        ctx.fillStyle = '#fff5c0';
        ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('正在倾倒金水注入条模…', W / 2, g.y + g.h / 2 + 6);
      } else if (stage === 'melt' && craftRef.meltPhase === 'done') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(g.x, g.y + g.h * 0.15, g.w, g.h * 0.7);
        ctx.fillStyle = '#f8d068';
        ctx.fillRect(g.x + g.w * 0.15, g.y + g.h * 0.35, g.w * 0.7, g.h * 0.3);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('冷水淬火定型中…', W / 2, g.y + g.h / 2 + 6);
      } else {
        for (let i = 0; i < NX; i++) {
          for (let j = 0; j < NZ; j++) {
            const k = i * NZ + j;
            const ev = craftRef.engraveMap ? craftRef.engraveMap[k] : 0;
            const em = craftRef.engraveMask ? craftRef.engraveMask[k] : 0;
            let r, gg, b;
            if (stage === 'melt') {
              tempColor(craftRef.temp[k], _c); r = _c[0] * 255; gg = _c[1] * 255; b = _c[2] * 255;
            } else if (stage === 'hammer') {
              const th = craftRef.h ? craftRef.h[k] : 1;
              if (craftRef.showHeatmap !== false) {
                const diff = th - targetH;
                if (diff > 0.04) { r = 195; gg = 140; b = 55; }
                else if (diff < -0.05) { r = 235; gg = 105; b = 55; }
                else { r = 248; gg = 214; b = 108; }
              } else {
                const v = Math.max(0, Math.min(1, (th - 0.4) / 0.6));
                const base = 70 + v * 150;
                r = base; gg = base * 0.78; b = base * 0.32;
              }
              const ag = craftRef.annealGlow || 0;
              r += ag * 110; gg += ag * 24;
            } else if (stage === 'engrave') {
              if (ev > 0.08) {
                r = 250 - ev * 112; gg = 204 - ev * 97; b = 102 - ev * 56;
              } else if (em > 0.25) {
                r = 143; gg = 235; b = 255;
              } else {
                r = 250; gg = 204; b = 102;
              }
            } else if (stage === 'weigh' || stage === 'result' || stage === 'done') {
              r = 244; gg = 200; b = 96;
            } else {
              if (craftRef.burned && craftRef.burned[k]) {
                r = 160; gg = 85; b = 45;
              } else {
                const v = Math.max(0, Math.min(1, (0.72 - craftRef.rough[k]) / 0.67));
                const base = 65 + v * 188;
                r = base; gg = base * 0.82; b = base * (0.35 + v * 0.45);
              }
            }
            if (stage !== 'engrave' && stage !== 'melt' && ev > 0.05) {
              const sh = 1 - ev * 0.44;
              r *= sh; gg *= sh; b *= sh * 0.92;
            }
            ctx.fillStyle = 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')';
            ctx.fillRect(g.x + i * cw, g.y + j * ch, cw + 0.6, ch + 0.6);
          }
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.t += dt;
        const p = rp.t / rp.maxT;
        if (p >= 1) { ripples.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.arc(g.x + rp.u * g.w, g.y + rp.v * g.h, 12 + p * 46, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 224, 138, ${(1 - p).toFixed(2)})`;
        ctx.lineWidth = 3 * (1 - p);
        ctx.stroke();
      }

      if (pointer && pointer.u != null && (stage !== 'melt' || pointer.down)) {
        const px = g.x + ptr.u * g.w, py = g.y + ptr.v * g.h;
        if (pointer.down && (stage === 'melt' || stage === 'polish' || stage === 'engrave')) {
          ctx.beginPath();
          ctx.arc(px, py, 24 + Math.sin(time * 24) * 3, 0, Math.PI * 2);
          ctx.fillStyle = stage === 'polish' ? 'rgba(255, 232, 160, 0.25)' : 'rgba(102, 200, 255, 0.25)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  };
  resize();
  return api;
}