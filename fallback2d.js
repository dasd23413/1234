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

  function drawCategoryIcon(catId, x, y, sc, color, lw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    if (catId === 'ring') {
      ctx.beginPath(); ctx.arc(0, 3 * sc, 12 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(-3.5 * sc, -11.5 * sc, 7 * sc, 3.2 * sc);
      ctx.save();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, -17 * sc); ctx.lineTo(5 * sc, -13 * sc);
      ctx.lineTo(0, -9.5 * sc); ctx.lineTo(-5 * sc, -13 * sc);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (catId === 'stud') {
      [-9 * sc, 9 * sc].forEach((sx) => {
        ctx.beginPath(); ctx.arc(sx, 0, 6.2 * sc, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath(); ctx.arc(sx, 0, 4.2 * sc, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + k * (Math.PI / 2);
          ctx.beginPath();
          ctx.arc(sx + Math.cos(a) * 5.8 * sc, Math.sin(a) * 5.8 * sc, 1.3 * sc, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (catId === 'earring') {
      [-10 * sc, 10 * sc].forEach((ex) => {
        ctx.beginPath(); ctx.arc(ex, -1 * sc, 7.5 * sc, -0.35 * Math.PI, 1.35 * Math.PI); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ex, 6 * sc);
        ctx.lineTo(ex + 3.8 * sc, 12 * sc);
        ctx.lineTo(ex, 16 * sc);
        ctx.lineTo(ex - 3.8 * sc, 12 * sc);
        ctx.closePath(); ctx.fill();
      });
    } else if (catId === 'pendant') {
      ctx.beginPath(); ctx.arc(0, -14 * sc, 3.6 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10 * sc, -9 * sc); ctx.lineTo(10 * sc, -9 * sc);
      ctx.lineTo(12 * sc, 4 * sc); ctx.lineTo(0, 15 * sc); ctx.lineTo(-12 * sc, 4 * sc);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6.5 * sc, -6 * sc); ctx.lineTo(6.5 * sc, -6 * sc);
      ctx.lineTo(8 * sc, 3 * sc); ctx.lineTo(0, 11 * sc); ctx.lineTo(-8 * sc, 3 * sc);
      ctx.closePath(); ctx.fill();
    } else if (catId === 'buddha') {
      ctx.beginPath(); ctx.arc(0, -16 * sc, 3.2 * sc, 0, Math.PI * 2); ctx.stroke();
      const r = 4.5 * sc;
      ctx.beginPath();
      ctx.moveTo(-11 * sc + r, -11 * sc); ctx.lineTo(11 * sc - r, -11 * sc); ctx.quadraticCurveTo(11 * sc, -11 * sc, 11 * sc, -11 * sc + r);
      ctx.lineTo(11 * sc, 15 * sc - r); ctx.quadraticCurveTo(11 * sc, 15 * sc, 11 * sc - r, 15 * sc);
      ctx.lineTo(-11 * sc + r, 15 * sc); ctx.quadraticCurveTo(-11 * sc, 15 * sc, -11 * sc, 15 * sc - r);
      ctx.lineTo(-11 * sc, -11 * sc + r); ctx.quadraticCurveTo(-11 * sc, -11 * sc, -11 * sc + r, -11 * sc);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -2 * sc, 6.5 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -2 * sc, 2.8 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 7 * sc, 6.2 * sc, 2.8 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-7.5 * sc, 10.5 * sc, 15 * sc, 2.5 * sc);
    } else if (catId === 'lock') {
      ctx.beginPath(); ctx.arc(0, -10 * sc, 7.5 * sc, Math.PI, 0); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14 * sc, -2 * sc); ctx.quadraticCurveTo(0, -7 * sc, 14 * sc, -2 * sc);
      ctx.lineTo(12 * sc, 13 * sc); ctx.quadraticCurveTo(0, 15 * sc, -12 * sc, 13 * sc);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 5 * sc, 4.2 * sc, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 18.5 * sc, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = Math.max(1, lw * 0.45);
      ctx.beginPath(); ctx.arc(0, 0, 14.8 * sc, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function layout(craftRef) {
    const cat = (craftRef && craftRef.catMeta) ? craftRef.catMeta() : { lengthScale: 1, widthScale: 1 };
    const ls = Math.max(0.32, Math.min(1.02, cat.lengthScale || 1));
    const ws = Math.max(0.58, Math.min(1.75, cat.widthScale || 1));
    const maxW = Math.max(120, W - Math.max(48, W * 0.28));
    const w = Math.max(120, maxW * ls);
    const h = Math.max(66, Math.min(H * 0.36, maxW * 0.24 * ws));
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }

  function pick(cx, cy, stage, modeArg) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    if (modeArg === 'recovery') {
      const rx = cx - r.left, ry = cy - r.top;
      const u = Math.max(0, Math.min(1, rx / r.width));
      const v = Math.max(0, Math.min(1, ry / r.height));
      let trayIdx = -1;
      const dishX = W * 0.22;
      const dishYs = [H * 0.34, H * 0.50, H * 0.66];
      for (let i = 0; i < 3; i++) {
        if (Math.hypot(rx - dishX, ry - dishYs[i]) <= 48) { trayIdx = i; break; }
      }
      const px = (u - 0.5) * 3.0;
      const pz = (v - 0.5) * 3.0;
      return { u, v, px: (Math.hypot(px - 0.35, pz - 0.45) <= 2.4 ? px : 0), py: 0.5, pz, trayIdx };
    }
    const g = layout(craft);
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
    strike(u, v, worldPt, power, onImpact) {
      ptr.u = u; ptr.v = v;
      ripples.push({ u, v, t: 0, maxT: 0.38 });
      if (ripples.length > 8) ripples.shift();
      if (typeof onImpact === 'function') onImpact();
    },
    tick(dt, stage, pointer, craftRef, modeArg, upgradesArg, extraArg) {
      time += dt;
      if (pointer && pointer.u != null) { ptr.u = pointer.u; ptr.v = pointer.v; }
      const cr = craftRef || craft;
      const g = layout(cr);
      const cat = (cr && cr.catMeta) ? cr.catMeta() : { id: 'bangle', shape: 'ring' };

      // 明亮精品店底色 + 防静电青灰工作垫
      ctx.fillStyle = '#eae4da';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#2d4452';
      ctx.fillRect(g.x - 18, g.y - 26, g.w + 36, g.h + 52);
      ctx.strokeStyle = 'rgba(232, 190, 107, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(g.x - 18, g.y - 26, g.w + 36, g.h + 52);

      if (modeArg === 'recovery' && extraArg && extraArg.rec) {
        const rec = extraArg.rec;
        const rsc = rec.scrap || { edge: 0, dust: 0, ash: 0 };
        const col = rec.collected || { edge: 0, dust: 0, ash: 0 };
        if (rec.stage === 'collect' || rec.stage === 'empty') {
          const labels = ['边角剪料', '打磨金粉', '氧化灰渣'];
          const keys = ['edge', 'dust', 'ash'];
          const cols = ['#f59e0b', '#fde047', '#64748b'];
          for (let i = 0; i < 3; i++) {
            const dy = H * (0.34 + i * 0.16);
            const rem = Math.max(0, 1 - (col[keys[i]] || 0));
            ctx.beginPath(); ctx.arc(W * 0.22, dy, 34, 0, Math.PI * 2);
            ctx.fillStyle = '#334155'; ctx.fill();
            ctx.strokeStyle = rem > 0.05 ? '#f59e0b' : '#94a3b8'; ctx.lineWidth = 3; ctx.stroke();
            if ((rsc[keys[i]] || 0) > 0.005 && rem > 0.02) {
              ctx.beginPath(); ctx.arc(W * 0.22, dy, 22 * rem, 0, Math.PI * 2);
              ctx.fillStyle = cols[i]; ctx.fill();
            }
            ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(labels[i], W * 0.22, dy + 46);
          }
          ctx.beginPath(); ctx.arc(W * 0.56, H * 0.5, 58, 0, Math.PI * 2);
          ctx.fillStyle = '#92400e'; ctx.fill();
          ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4; ctx.stroke();
          ctx.fillStyle = '#fef3c7'; ctx.fillText('聚料铜斗', W * 0.56, H * 0.5 + 4);
        } else if (rec.stage === 'smelt') {
          const cx = W * 0.5, cy = H * 0.48;
          if (rec.method === 'wash') {
            ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2);
            ctx.fillStyle = '#0284c7'; ctx.fill();
            ctx.strokeStyle = '#d97706'; ctx.lineWidth = 8; ctx.stroke();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath(); ctx.arc(cx, cy, 12 + rec.progress * 18, 0, Math.PI * 2); ctx.fill();
          } else if (rec.method === 'refine') {
            ctx.beginPath(); ctx.arc(cx, cy, 82, 0, Math.PI * 2);
            ctx.fillStyle = rec.animPhase === 'pour' ? '#f59e0b' : '#1e293b'; ctx.fill();
            ctx.strokeStyle = rec.temp > 500 ? '#fb923c' : '#b45309'; ctx.lineWidth = 8; ctx.stroke();
            ctx.fillStyle = '#fef08a'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(rec.animPhase === 'pour' ? '浇注金锭中…' : `${Math.round(rec.temp)}°C`, cx, cy + 5);
          } else {
            ctx.fillStyle = '#f59e0b'; ctx.fillRect(cx - 75, cy - 30, 150, 60);
            ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('称重折现 ' + Math.round(rec.progress * 100) + '%', cx, cy + 6);
          }
        } else {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(W * 0.5 - 64, H * 0.5 - 26, 128, 52);
          ctx.fillStyle = '#78350f'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(rec.method === 'sell' ? '折现完成' : 'AU 999', W * 0.5, H * 0.5 + 7);
        }
        return;
      }

      const showCustDone = modeArg === 'done' && extraArg && !extraArg.hideCustomer && extraArg.activeCustomer;
      if (modeArg === 'shop' || modeArg === 'order' || showCustDone) {
        const cust = extraArg && extraArg.activeCustomer;
        const queue = (extraArg && extraArg.queueCustomers) || [];
        const cx = W * 0.32, cy = H * 0.44;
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
          if (modeArg === 'shop') {
            drawCategoryIcon(cust.category || 'bangle', cx, cy + 36, 0.72, '#e8be6b', 3.5);
          }
          if (showCustDone) {
            ctx.fillStyle = '#059669';
            ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('满意收货！', cx, cy - 72 - bob);
          }
        }
        if (modeArg !== 'done') return;
      }

      const cw = g.w / NX, ch = g.h / NZ;
      const targetH = 1 - ((cr.spec && cr.spec.targetReduce) ? cr.spec.targetReduce : CFG.hammer.TARGET_REDUCE);

      if (stage === 'bend') {
        const cx = W / 2, cy = H / 2, rad = Math.min(W, H) * 0.22;
        ctx.strokeStyle = 'rgba(232,190,107,0.22)';
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#f3c65f';
        ctx.lineWidth = 18;
        ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cr.bendProgress || 0)); ctx.stroke();
        drawCategoryIcon(cat.id, cx, cy, 1.8, '#f3c65f', 6);
      } else if (stage === 'melt' && cr.meltPhase === 'cast') {
        ctx.fillStyle = '#ffbf40';
        ctx.fillRect(g.x, g.y + g.h * 0.25, g.w, g.h * 0.5);
        ctx.fillStyle = '#fff5c0';
        ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('正在倾倒金水注入条模…', W / 2, g.y + g.h / 2 + 6);
      } else if (stage === 'melt' && cr.meltPhase === 'done') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(g.x, g.y + g.h * 0.15, g.w, g.h * 0.7);
        ctx.fillStyle = '#f8d068';
        ctx.fillRect(g.x + g.w * 0.15, g.y + g.h * 0.35, g.w * 0.7, g.h * 0.3);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('冷水淬火定型中…', W / 2, g.y + g.h / 2 + 6);
      } else if (stage === 'weigh' || modeArg === 'result' || modeArg === 'done') {
        drawCategoryIcon(cat.id, W / 2, H / 2, 2.3, '#f4c860', 8);
      } else {
        for (let i = 0; i < NX; i++) {
          for (let j = 0; j < NZ; j++) {
            const k = i * NZ + j;
            const ev = cr.engraveMap ? cr.engraveMap[k] : 0;
            const em = cr.engraveMask ? cr.engraveMask[k] : 0;
            let r, gg, b;
            if (stage === 'melt') {
              tempColor(cr.temp[k], _c); r = _c[0] * 255; gg = _c[1] * 255; b = _c[2] * 255;
            } else if (stage === 'hammer') {
              const th = cr.h ? cr.h[k] : 1;
              if (cr.showHeatmap !== false) {
                const diff = th - targetH;
                if (diff > 0.04) { r = 195; gg = 140; b = 55; }
                else if (diff < -0.05) { r = 235; gg = 105; b = 55; }
                else { r = 248; gg = 214; b = 108; }
              } else {
                const v = Math.max(0, Math.min(1, (th - 0.4) / 0.6));
                const base = 70 + v * 150;
                r = base; gg = base * 0.78; b = base * 0.32;
              }
              const ag = cr.annealGlow || 0;
              r += ag * 110; gg += ag * 24;
            } else if (stage === 'engrave') {
              if (ev > 0.08) {
                r = 250 - ev * 112; gg = 204 - ev * 97; b = 102 - ev * 56;
              } else if (em > 0.25) {
                r = 143; gg = 235; b = 255;
              } else {
                r = 250; gg = 204; b = 102;
              }
            } else {
              if (cr.burned && cr.burned[k]) {
                r = 160; gg = 85; b = 45;
              } else {
                const v = Math.max(0, Math.min(1, (0.72 - cr.rough[k]) / 0.67));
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