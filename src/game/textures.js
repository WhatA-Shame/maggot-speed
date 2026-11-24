import * as THREE from 'three';
import { mulberry32 } from './util.js';

export let MAX_ANISO = 8;
export function setMaxAniso(v) { MAX_ANISO = v; }

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseFill(g, w, h, base, amount, rnd, size = 2, count = 0) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const n = count || (w * h) / 6;
  for (let i = 0; i < n; i++) {
    const v = (rnd() - 0.5) * amount;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    const s = size * (0.5 + rnd());
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// 路面：u 横跨整个路宽，v 沿路方向（一张 = 24 米）
export function roadTexture(style) {
  return cached('road-' + style, () => {
    const W = 512, H = 1024;
    const [c, g] = mk(W, H);
    const rnd = mulberry32(7);
    if (style === 'asphalt') {
      noiseFill(g, W, H, '#474b55', 0.16, rnd, 2);
      // 车辙暗带
      for (const x of [0.3, 0.7]) {
        const grd = g.createLinearGradient(W * x - 40, 0, W * x + 40, 0);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(0.5, 'rgba(0,0,0,0.12)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.fillRect(W * x - 40, 0, 80, H);
      }
      g.fillStyle = '#f2f2f2';
      g.fillRect(14, 0, 8, H);
      g.fillRect(W - 22, 0, 8, H);
      g.fillStyle = '#e8c33a';
      g.fillRect(W / 2 - 5, 0, 4, H);
      g.fillRect(W / 2 + 1, 0, 4, H);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let y = 0; y < H; y += 256) {
        g.fillRect(W * 0.25 - 3, y, 6, 128);
        g.fillRect(W * 0.75 - 3, y, 6, 128);
      }
      // 路面蓝色霓虹边
      g.fillStyle = '#2aa8ff';
      g.fillRect(0, 0, 8, H);
      g.fillRect(W - 8, 0, 8, H);
    } else if (style === 'dirt') {
      // 阳光暖黄不规则土路：压实车辙 + 碎石颗粒 + 两侧参差草皮自然过渡（无柏油标线）
      noiseFill(g, W, H, '#b88856', 0.22, rnd, 3);
      // 中间略浅的阳光土脊
      const midGrd = g.createLinearGradient(W * 0.36, 0, W * 0.64, 0);
      midGrd.addColorStop(0, 'rgba(222,188,132,0)');
      midGrd.addColorStop(0.5, 'rgba(232,198,144,0.28)');
      midGrd.addColorStop(1, 'rgba(222,188,132,0)');
      g.fillStyle = midGrd;
      g.fillRect(W * 0.34, 0, W * 0.32, H);
      // 两条微微蜿蜒的压实深色车辙印
      for (const baseX of [W * 0.30, W * 0.70]) {
        for (let y = 0; y < H; y += 8) {
          const wob = Math.sin((y / H) * Math.PI * 4 + baseX * 0.02) * 14 + Math.cos((y / H) * Math.PI * 8) * 6;
          g.fillStyle = 'rgba(108,72,38,0.26)';
          g.fillRect(baseX + wob - 28, y, 56, 9);
          g.fillStyle = 'rgba(84,54,26,0.16)';
          g.fillRect(baseX + wob - 14, y, 28, 9);
        }
      }
      // 碎小卵石与泥斑
      for (let i = 0; i < 2400; i++) {
        const px = 38 + rnd() * (W - 76);
        const py = rnd() * H;
        const r = 1.2 + rnd() * 3.2;
        g.fillStyle = rnd() > 0.48
          ? `rgba(236,210,168,${0.18 + rnd() * 0.25})`
          : `rgba(92,62,34,${0.15 + rnd() * 0.22})`;
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fill();
      }
      // 两侧参差不齐的草皮侵蚀边缘，让土路边看起来自然不规则
      for (let y = 0; y < H; y += 6) {
        const t = (y / H) * Math.PI * 2;
        const leftW = 34 + Math.sin(t * 3) * 14 + Math.cos(t * 7 + 1.1) * 9 + Math.sin(t * 13) * 5;
        const rightW = 34 + Math.cos(t * 4 + 0.5) * 15 + Math.sin(t * 9) * 8 + Math.cos(t * 11) * 5;
        const lg = g.createLinearGradient(0, y, leftW + 18, y);
        lg.addColorStop(0, '#4f9f3e');
        lg.addColorStop(0.55, 'rgba(92,158,64,0.72)');
        lg.addColorStop(1, 'rgba(92,158,64,0)');
        g.fillStyle = lg;
        g.fillRect(0, y, leftW + 18, 8);
        const rg = g.createLinearGradient(W, y, W - rightW - 18, y);
        rg.addColorStop(0, '#4f9f3e');
        rg.addColorStop(0.55, 'rgba(92,158,64,0.72)');
        rg.addColorStop(1, 'rgba(92,158,64,0)');
        g.fillStyle = rg;
        g.fillRect(W - rightW - 18, y, rightW + 18, 8);
      }
      // 零星路边小草簇
      for (let i = 0; i < 650; i++) {
        const side = rnd() > 0.5 ? 1 : 0;
        const x = side ? W - 6 - rnd() * 58 : 6 + rnd() * 58;
        const y = rnd() * H;
        g.fillStyle = rnd() > 0.4 ? 'rgba(78,154,54,0.65)' : 'rgba(132,196,74,0.55)';
        g.fillRect(x, y, 2.5, 5 + rnd() * 4);
      }
    } else if (style === 'stone_mountain') {
      // 高对比深色青黑庙宇石板路 + 亮金镶边锁石 + 清晰中央金线（阳光强光、云海和水雾里都能百米外一眼看清路！）
      g.fillStyle = '#252930';
      g.fillRect(0, 0, W, H);
      const rowH = 54;
      for (let ry = 0; ry < H; ry += rowH) {
        let rx = -14 + ((ry / rowH) & 1) * 28;
        while (rx < W + 24) {
          const bw = 58 + rnd() * 42;
          const bh = rowH - 6 - rnd() * 3;
          const x0 = rx + 3;
          const y0 = ry + 3;
          const baseL = 68 + rnd() * 24;
          const rCol = Math.round(baseL + 4);
          const gCol = Math.round(baseL + 6);
          const bCol = Math.round(baseL + 12);
          g.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
          g.beginPath();
          g.moveTo(x0 + (rnd() - 0.5) * 4, y0 + (rnd() - 0.5) * 3);
          g.lineTo(x0 + bw - 4 + (rnd() - 0.5) * 4, y0 + (rnd() - 0.5) * 3);
          g.lineTo(x0 + bw - 3 + (rnd() - 0.5) * 4, y0 + bh + (rnd() - 0.5) * 3);
          g.lineTo(x0 + (rnd() - 0.5) * 4, y0 + bh + (rnd() - 0.5) * 3);
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(210,224,240,0.12)';
          g.fillRect(x0 + 5, y0 + 3, Math.max(10, bw - 16), 3);
          g.fillStyle = 'rgba(15,18,24,0.34)';
          g.fillRect(x0 + 4, y0 + bh - 5, Math.max(10, bw - 14), 4);
          rx += bw;
        }
      }
      // 细微石面颗粒
      for (let i = 0; i < 3200; i++) {
        g.fillStyle = rnd() > 0.5
          ? `rgba(220,232,245,${rnd() * 0.08})`
          : `rgba(14,16,22,${rnd() * 0.16})`;
        g.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
      // 中央清晰亮金虚石引导线（高速过弯一眼对准路中）
      g.fillStyle = 'rgba(255,212,72,0.88)';
      for (let y = 12; y < H; y += 64) {
        g.fillRect(W * 0.5 - 5, y, 10, 34);
      }
      // 两侧醒目深黑基座 + 亮金红白交替锁边条石（在云海、水花和悬崖边一眼锁死路面边界！）
      g.fillStyle = '#1b1d22';
      g.fillRect(0, 0, 36, H);
      g.fillRect(W - 36, 0, 36, H);
      g.fillStyle = '#ffd24a';
      g.fillRect(36, 0, 12, H);
      g.fillRect(W - 48, 0, 12, H);
      for (let y = 0; y < H; y += 44) {
        const alt = ((y / 44) & 1) === 0;
        g.fillStyle = alt ? '#f5b82e' : '#f2ede0';
        g.fillRect(4, y + 3, 28, 38);
        g.fillRect(W - 32, y + 3, 28, 38);
      }
    } else if (style === 'flagstone') {
      g.fillStyle = '#9d9587';
      g.fillRect(0, 0, W, H);
      const cw = 64, ch = 56;
      for (let y = -ch; y < H + ch; y += ch) {
        const off = ((y / ch) & 1) * cw * 0.5;
        for (let x = -cw; x < W + cw; x += cw) {
          const j = () => (rnd() - 0.5) * 14;
          const x0 = x + off + 3, y0 = y + 3, x1 = x + off + cw - 3, y1 = y + ch - 3;
          const l = 168 + rnd() * 32;
          g.fillStyle = `rgb(${l},${l - 10 - rnd() * 8},${l - 26 - rnd() * 10})`;
          g.beginPath();
          g.moveTo(x0 + j(), y0 + j() * 0.5);
          g.lineTo(x1 + j(), y0 + j() * 0.5);
          g.lineTo(x1 + j() * 0.5, y1 + j());
          g.lineTo(x0 + j() * 0.5, y1 + j());
          g.closePath();
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.08)';
          g.fillRect(x0 + 6, y0 + 4, cw * 0.4, 3);
        }
      }
      for (let i = 0; i < 4000; i++) {
        g.fillStyle = `rgba(0,0,0,${rnd() * 0.08})`;
        g.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
      // 蓝色路缘
      g.fillStyle = '#2f7fd8';
      g.fillRect(0, 0, 14, H);
      g.fillRect(W - 14, 0, 14, H);
      g.fillStyle = '#f5f3ee';
      g.fillRect(14, 0, 6, H);
      g.fillRect(W - 20, 0, 6, H);
    } else if (style === 'sandstone') {
      g.fillStyle = '#c9a36a';
      g.fillRect(0, 0, W, H);
      const bw = 128, bh = 96;
      for (let y = 0; y < H; y += bh) {
        const off = ((y / bh) & 1) * bw * 0.5;
        for (let x = -bw; x < W + bw; x += bw) {
          const l = rnd() * 22;
          g.fillStyle = `rgb(${222 - l},${188 - l},${128 - l})`;
          g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
          g.strokeStyle = 'rgba(120,80,40,0.25)';
          g.lineWidth = 2;
          g.beginPath();
          let cx = x + off + rnd() * bw, cy = y + rnd() * bh;
          g.moveTo(cx, cy);
          for (let k = 0; k < 4; k++) { cx += (rnd() - 0.5) * 30; cy += (rnd() - 0.5) * 30; g.lineTo(cx, cy); }
          g.stroke();
        }
      }
      for (let i = 0; i < 6000; i++) {
        g.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,200' : '90,60,30'},${rnd() * 0.12})`;
        g.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
      // 紫色路边（参考法老金字塔原画）
      g.fillStyle = '#5b3f9e';
      g.fillRect(0, 0, 18, H);
      g.fillRect(W - 18, 0, 18, H);
      g.fillStyle = '#f3e3b5';
      g.fillRect(18, 0, 5, H);
      g.fillRect(W - 23, 0, 5, H);
    } else if (style === 'plate') {
      g.fillStyle = '#3c4a66';
      g.fillRect(0, 0, W, H);
      // 菱形防滑钢板
      for (let y = 0; y < H; y += 24) {
        for (let x = 0; x < W; x += 24) {
          const ox = ((y / 24) & 1) * 12;
          g.fillStyle = 'rgba(160,190,230,0.18)';
          g.save();
          g.translate(x + ox, y);
          g.rotate(Math.PI / 4);
          g.fillRect(-6, -1.5, 12, 3);
          g.restore();
        }
      }
      g.strokeStyle = 'rgba(20,28,45,0.8)';
      g.lineWidth = 3;
      for (let y = 0; y <= H; y += 256) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (const x of [W / 3, (2 * W) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = `rgba(255,255,255,${rnd() * 0.08})`;
        g.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
      // 雪边与亮蓝边线
      const grd = g.createLinearGradient(0, 0, 40, 0);
      grd.addColorStop(0, 'rgba(240,248,255,0.95)');
      grd.addColorStop(1, 'rgba(240,248,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 40, H);
      g.save();
      g.translate(W, 0);
      g.scale(-1, 1);
      g.fillStyle = grd;
      g.fillRect(0, 0, 40, H);
      g.restore();
      g.fillStyle = '#39c5ff';
      g.fillRect(22, 0, 6, H);
      g.fillRect(W - 28, 0, 6, H);
    } else if (style === 'highway') {
      noiseFill(g, W, H, '#2e333c', 0.14, rnd, 2);
      // 车辙压痕
      for (const x of [0.22, 0.5, 0.78]) {
        const grd = g.createLinearGradient(W * x - 34, 0, W * x + 34, 0);
        grd.addColorStop(0, 'rgba(0,0,0,0)');
        grd.addColorStop(0.5, 'rgba(0,0,0,0.16)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.fillRect(W * x - 34, 0, 68, H);
      }
      // 路肩黄线和边缘震荡带
      g.fillStyle = '#404652';
      g.fillRect(0, 0, 14, H);
      g.fillRect(W - 14, 0, 14, H);
      g.fillStyle = '#f5c238';
      g.fillRect(16, 0, 7, H);
      g.fillRect(W - 23, 0, 7, H);
      // 三车道虚线
      g.fillStyle = 'rgba(248,250,255,0.88)';
      for (let y = 0; y < H; y += 256) {
        g.fillRect(W * 0.34 - 3, y + 24, 6, 118);
        g.fillRect(W * 0.66 - 3, y + 24, 6, 118);
      }
    } else if (style === 'volcano') {
      noiseFill(g, W, H, '#282223', 0.18, rnd, 3);
      // 焦黑玄武岩地砖缝与暗红熔岩微光
      const bw = 128, bh = 128;
      for (let y = 0; y < H; y += bh) {
        const off = ((y / bh) & 1) * 64;
        for (let x = -bw; x < W + bw; x += bw) {
          const shade = (rnd() - 0.5) * 14;
          g.fillStyle = `rgb(${44 + shade},${37 + shade * 0.8},${37 + shade * 0.8})`;
          g.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
          g.strokeStyle = 'rgba(255,95,25,0.22)';
          g.lineWidth = 2;
          g.strokeRect(x + off + 2, y + 2, bw - 4, bh - 4);
        }
      }
      // 炽橙火线边条与中线
      g.fillStyle = '#ff6a18';
      g.fillRect(10, 0, 7, H);
      g.fillRect(W - 17, 0, 7, H);
      g.fillStyle = 'rgba(255,148,50,0.65)';
      for (let y = 0; y < H; y += 256) {
        g.fillRect(W / 2 - 4, y + 20, 8, 120);
      }
    } else if (style === 'intestine') {
      // 十二指大道：无缝 360 度环形肠腔粘膜褶皱（8 圈大褶皱 + 微细皱折 + 血管粘液）
      const W2 = W, H2 = H;
      const img = g.createImageData(W2, H2);
      const data = img.data;
      const folds = 8;
      for (let y = 0; y < H2; y++) {
        const ny = (y / H2) * Math.PI * 2;
        for (let x = 0; x < W2; x++) {
          const nx = (x / W2) * Math.PI * 2;
          const wobble = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.34 + Math.sin(nx * 5 - ny) * 0.14;
          const phase = ny * folds + wobble;
          const ridge = 0.5 + 0.5 * Math.sin(phase);
          const ridgeSharp = Math.pow(ridge, 1.35);
          const subFold = 0.5 + 0.5 * Math.sin(ny * 24 + nx * 3 + wobble * 2.1);
          const grain = (Math.sin(x * 0.37 + y * 0.21) * Math.cos(x * 0.19 - y * 0.43)) * 0.5;
          const lum = 0.52 + ridgeSharp * 0.48 + subFold * 0.10 + grain * 0.08;
          const idx = (y * W2 + x) * 4;
          data[idx] = Math.min(255, Math.max(0, Math.round(138 * lum + 18 * ridgeSharp)));
          data[idx + 1] = Math.min(255, Math.max(0, Math.round(52 * lum + 16 * ridgeSharp)));
          data[idx + 2] = Math.min(255, Math.max(0, Math.round(62 * lum + 14 * ridgeSharp)));
          data[idx + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);

      // 细密渗血毛细血管网（横跨接缝双倍绘制确保左右上下无缝）
      g.lineWidth = 2.6;
      for (let i = 0; i < 24; i++) {
        g.strokeStyle = i % 3 === 0 ? 'rgba(92,16,24,0.52)' : 'rgba(168,38,50,0.38)';
        let vx = rnd() * W, vy = rnd() * H;
        const pts = [[vx, vy]];
        for (let s = 0; s < 6; s++) {
          vx += (rnd() - 0.5) * 68;
          vy += 32 + rnd() * 34;
          pts.push([vx, vy]);
        }
        for (const ox of [-W, 0, W]) {
          for (const oy of [-H, 0, H]) {
            g.beginPath();
            g.moveTo(pts[0][0] + ox, pts[0][1] + oy);
            for (let s = 1; s < pts.length; s++) g.lineTo(pts[s][0] + ox, pts[s][1] + oy);
            g.stroke();
          }
        }
      }
      // 湿滑胃酸胆汁与发白粘液斑块（双边平铺）
      for (let i = 0; i < 52; i++) {
        const mx = rnd() * W, my = rnd() * H, mr = 14 + rnd() * 34;
        const bile = rnd() < 0.48;
        for (const ox of [-W, 0, W]) {
          for (const oy of [-H, 0, H]) {
            if (mx + ox < -mr || mx + ox > W + mr || my + oy < -mr || my + oy > H + mr) continue;
            const mg = g.createRadialGradient(mx + ox, my + oy, 2, mx + ox, my + oy, mr);
            mg.addColorStop(0, bile ? 'rgba(138,184,48,0.30)' : 'rgba(228,154,146,0.22)');
            mg.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = mg;
            g.beginPath();
            g.arc(mx + ox, my + oy, mr, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    } else if (style === 'playground') {
      noiseFill(g, W, H, '#3d424c', 0.14, rnd, 2);
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 2;
      for (let y = 0; y < H; y += 128) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      }
      g.fillStyle = '#ffb300';
      g.fillRect(0, 0, 12, H);
      g.fillRect(W - 12, 0, 12, H);
      g.fillStyle = '#f4f6fa';
      g.fillRect(14, 0, 6, H);
      g.fillRect(W - 20, 0, 6, H);
      g.fillStyle = '#ffd23a';
      g.fillRect(W / 2 - 4, 0, 3, H);
      g.fillRect(W / 2 + 1, 0, 3, H);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let y = 0; y < H; y += 256) {
        g.fillRect(W * 0.25 - 2, y, 4, 120);
        g.fillRect(W * 0.75 - 2, y, 4, 120);
      }
    }
    const t = toTex(c);
    return t;
  });
}

// 十二指大道法线贴图（一圈圈有机肠壁粘膜褶皱凹凸细节）
export function intestineNormalTexture() {
  return cached('intestine-normal-v1', () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    const height = new Float32Array(W * H);
    const folds = 8;
    for (let y = 0; y < H; y++) {
      const ny = (y / H) * Math.PI * 2;
      for (let x = 0; x < W; x++) {
        const nx = (x / W) * Math.PI * 2;
        const wobble = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.34 + Math.sin(nx * 5 - ny) * 0.14;
        const ridge = 0.5 + 0.5 * Math.sin(ny * folds + wobble);
        const subFold = 0.5 + 0.5 * Math.sin(ny * 24 + nx * 3 + wobble * 2.1);
        const villi = Math.sin(nx * 19 + ny * 11) * Math.cos(nx * 13 - ny * 17) * 0.12;
        height[y * W + x] = Math.pow(ridge, 1.25) * 0.72 + subFold * 0.22 + villi;
      }
    }
    const img = g.createImageData(W, H);
    const data = img.data;
    const strength = 3.2;
    for (let y = 0; y < H; y++) {
      const ym = (y - 1 + H) % H;
      const yp = (y + 1) % H;
      for (let x = 0; x < W; x++) {
        const xm = (x - 1 + W) % W;
        const xp = (x + 1) % W;
        const dx = (height[y * W + xp] - height[y * W + xm]) * strength;
        const dy = (height[yp * W + x] - height[ym * W + x]) * strength;
        const dz = 1.0;
        const inv = 1 / Math.hypot(dx, dy, dz);
        const idx = (y * W + x) * 4;
        data[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round(((dz * inv) * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return toTex(c, { repeat: true, srgb: false });
  });
}

// 十二指大道粗糙度贴图（沟槽粘液极湿滑反光，褶皱肉脊稍粗糙）
export function intestineRoughnessTexture() {
  return cached('intestine-rough-v1', () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    const img = g.createImageData(W, H);
    const data = img.data;
    const folds = 8;
    for (let y = 0; y < H; y++) {
      const ny = (y / H) * Math.PI * 2;
      for (let x = 0; x < W; x++) {
        const nx = (x / W) * Math.PI * 2;
        const wobble = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.34 + Math.sin(nx * 5 - ny) * 0.14;
        const ridge = 0.5 + 0.5 * Math.sin(ny * folds + wobble);
        const wetSpot = 0.5 + 0.5 * Math.sin(nx * 4 + ny * 3);
        const rough = 0.16 + Math.pow(ridge, 1.3) * 0.48 + wetSpot * 0.12;
        const v = Math.min(255, Math.max(0, Math.round(rough * 255)));
        const idx = (y * W + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return toTex(c, { repeat: true, srgb: false });
  });
}

// 十二指大道直线铁管通道：铆接旧铁皮 + 焊缝 + 锈渍流痕（三倍环向无缝平铺）
export function ironPipeTexture() {
  return cached('iron-pipe-albedo-v1', () => {
    const W = 512, H = 1024;
    const [c, g] = mk(W, H);
    const rnd = mulberry32(409);
    noiseFill(g, W, H, '#444b54', 0.14, rnd, 2);

    // 环向拼接铁板分段与暗色焊缝
    const cols = 4, rows = 8;
    const cw = W / cols, ch = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const tone = 62 + Math.round((rnd() - 0.5) * 16);
        g.fillStyle = `rgba(${tone},${tone + 6},${tone + 13},0.35)`;
        g.fillRect(col * cw + 3, r * ch + 3, cw - 6, ch - 6);
      }
    }

    // 横向加固环筋与纵缝阴影
    for (let r = 0; r <= rows; r++) {
      const y = r * ch;
      g.fillStyle = 'rgba(18,22,28,0.75)';
      g.fillRect(0, y - 4, W, 8);
      g.fillStyle = 'rgba(155,172,190,0.22)';
      g.fillRect(0, y + 4, W, 3);
      // 环向铆钉粒
      for (let rx = 14; rx < W; rx += 32) {
        g.fillStyle = '#1e242c';
        g.beginPath();
        g.arc(rx, y - 10, 4.2, 0, Math.PI * 2);
        g.arc(rx, y + 10, 4.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(205,216,228,0.45)';
        g.beginPath();
        g.arc(rx - 1, y - 11, 2.0, 0, Math.PI * 2);
        g.arc(rx - 1, y + 9, 2.0, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (let col = 0; col <= cols; col++) {
      const x = col * cw;
      g.fillStyle = 'rgba(20,24,30,0.62)';
      g.fillRect(x - 2, 0, 4, H);
    }

    // 暗橙褐铁锈斑与胆汁流挂脏迹
    for (let i = 0; i < 42; i++) {
      const rx = rnd() * W, ry = rnd() * H;
      const rr = 14 + rnd() * 34;
      const isBile = rnd() < 0.25;
      for (const ox of [-W, 0, W]) {
        for (const oy of [-H, 0, H]) {
          if (rx + ox < -rr || rx + ox > W + rr || ry + oy < -rr || ry + oy > H + rr) continue;
          const rg = g.createRadialGradient(rx + ox, ry + oy, 2, rx + ox, ry + oy, rr);
          rg.addColorStop(0, isBile ? 'rgba(104,138,34,0.28)' : 'rgba(128,62,28,0.34)');
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = rg;
          g.beginPath();
          g.arc(rx + ox, ry + oy, rr, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    return toTex(c);
  });
}

export function ironPipeNormalTexture() {
  return cached('iron-pipe-normal-v1', () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    const height = new Float32Array(W * H);
    const cols = 4, rows = 8;
    const cw = W / cols, ch = H / rows;
    for (let y = 0; y < H; y++) {
      const ry = y % ch;
      const nearRib = ry < 4 || ry > ch - 4;
      for (let x = 0; x < W; x++) {
        const cx = x % cw;
        const seam = nearRib || cx < 2 || cx > cw - 2;
        let h = seam ? 0.22 : 0.62 + Math.sin(x * 0.45) * Math.cos(y * 0.35) * 0.04;
        if (Math.abs(ry - 8) < 2.2 || Math.abs(ry - (ch - 8)) < 2.2) {
          const rx = x % 16;
          if (Math.hypot(rx - 8, (ry < ch / 2 ? ry - 8 : ry - (ch - 8))) < 2.4) h = 0.95;
        }
        height[y * W + x] = h;
      }
    }
    const img = g.createImageData(W, H);
    const data = img.data;
    const strength = 2.6;
    for (let y = 0; y < H; y++) {
      const ym = (y - 1 + H) % H, yp = (y + 1) % H;
      for (let x = 0; x < W; x++) {
        const xm = (x - 1 + W) % W, xp = (x + 1) % W;
        const dx = (height[y * W + xp] - height[y * W + xm]) * strength;
        const dy = (height[yp * W + x] - height[ym * W + x]) * strength;
        const dz = 1.0;
        const inv = 1 / Math.hypot(dx, dy, dz);
        const idx = (y * W + x) * 4;
        data[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round(((dz * inv) * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return toTex(c, { repeat: true, srgb: false });
  });
}

export function curbTexture(a = '#e53935', b = '#ffffff') {
  return cached('curb' + a + b, () => {
    const [c, g] = mk(64, 256);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(0, i * 64, 64, 64);
    }
    g.fillStyle = 'rgba(0,0,0,0.15)';
    g.fillRect(0, 0, 6, 256);
    return toTex(c);
  });
}

export function checkerTexture(a = '#111', b = '#fff', nx = 8, ny = 2) {
  return cached(`chk${a}${b}${nx}${ny}`, () => {
    const [c, g] = mk(nx * 32, ny * 32);
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        g.fillStyle = (x + y) % 2 ? a : b;
        g.fillRect(x * 32, y * 32, 32, 32);
      }
    const t = toTex(c, { repeat: true });
    t.magFilter = THREE.NearestFilter;
    return t;
  });
}

// 护栏：一张覆盖 16 米
export function wallTexture(style) {
  return cached('wall-' + style, () => {
    const W = 1024, H = 128;
    const [c, g] = mk(W, H);
    const rnd = mulberry32(3);
    if (style === 'highway') {
      const cols = ['#1b5e20', '#eef2f6', '#e65100', '#eef2f6'];
      const txt = ['高速平原', '小心动物', '让行高铁', '一路狂飙'];
      const tc = ['#ffffff', '#1b5e20', '#ffffff', '#e65100'];
      for (let i = 0; i < 4; i++) {
        g.fillStyle = cols[i];
        g.fillRect(i * 256, 0, 256, H);
        g.fillStyle = tc[i];
        g.font = 'bold 42px "PingFang SC","Microsoft YaHei",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt[i], i * 256 + 128, H / 2 + 2);
      }
      g.fillStyle = '#ffd23a';
      g.fillRect(0, 0, W, 6);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, H - 10, W, 10);
    } else if (style === 'volcano') {
      const cols = ['#2b2220', '#d84315', '#2b2220', '#ff8f00'];
      const txt = ['小心炸药', '火山加油站', '别碰火坑', '加满油门'];
      const tc = ['#ffb300', '#ffffff', '#ff7043', '#1c120d'];
      for (let i = 0; i < 4; i++) {
        g.fillStyle = cols[i];
        g.fillRect(i * 256, 0, 256, H);
        g.fillStyle = tc[i];
        g.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt[i], i * 256 + 128, H / 2 + 4);
      }
      for (let x = 0; x < W; x += 48) {
        g.fillStyle = (Math.floor(x / 48) % 2 === 0) ? '#ffb300' : '#181414';
        g.fillRect(x, 0, 48, 12);
      }
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(0, H - 10, W, 10);
    } else if (style === 'intestine') {
      noiseFill(g, W, H, '#481b23', 0.2, rnd, 4);
      for (let x = 0; x < W; x += 48) {
        const grd = g.createLinearGradient(x, 0, x + 48, 0);
        grd.addColorStop(0, 'rgba(26,8,12,0.45)');
        grd.addColorStop(0.5, 'rgba(130,52,58,0.22)');
        grd.addColorStop(1, 'rgba(26,8,12,0.45)');
        g.fillStyle = grd;
        g.fillRect(x, 0, 48, H);
      }
      for (let i = 0; i < 24; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(92,135,34,0.24)' : 'rgba(170,96,90,0.16)';
        g.beginPath();
        g.arc(rnd() * W, rnd() * H, 10 + rnd() * 20, 0, Math.PI * 2);
        g.fill();
      }
    } else if (style === 'playground') {
      const cols = ['#ff8a00', '#f4f6fa', '#263238', '#f4f6fa'];
      const txt = ['试炼场', '随便撞', '小心挨踹', '随便开'];
      const tc = ['#ffffff', '#263238', '#ffd23a', '#e65100'];
      for (let i = 0; i < 4; i++) {
        g.fillStyle = cols[i];
        g.fillRect(i * 256, 0, 256, H);
        g.fillStyle = tc[i];
        g.font = 'bold 42px "PingFang SC","Microsoft YaHei",sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt[i], i * 256 + 128, H / 2 + 2);
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, H - 10, W, 10);
      g.fillStyle = '#ffd23a';
      g.fillRect(0, 0, W, 6);
    }
    return toTex(c);
  });
}

export function groundTexture(type) {
  return cached('ground-' + type, () => {
    const S = 512;
    const [c, g] = mk(S, S);
    const rnd = mulberry32(11);
    if (type === 'grass') {
      noiseFill(g, S, S, '#5fae4a', 0.18, rnd, 3);
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(120,190,80,0.35)' : 'rgba(40,110,40,0.3)';
        g.fillRect(rnd() * S, rnd() * S, 1.5, 4);
      }
    } else if (type === 'volcano') {
      noiseFill(g, S, S, '#2b2220', 0.18, rnd, 4);
      g.strokeStyle = 'rgba(210,72,22,0.22)';
      g.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        g.beginPath();
        let x = rnd() * S, y = rnd() * S;
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; g.lineTo(x, y); }
        g.stroke();
      }
      for (let i = 0; i < 1200; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(80,62,56,0.35)' : 'rgba(14,10,10,0.4)';
        g.fillRect(rnd() * S, rnd() * S, 3, 3);
      }
    } else if (type === 'intestine') {
      noiseFill(g, S, S, '#371319', 0.18, rnd, 4);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * S, y = rnd() * S, r = 10 + rnd() * 28;
        const grd = g.createRadialGradient(x, y, 2, x, y, r);
        grd.addColorStop(0, rnd() < 0.4 ? 'rgba(90,126,32,0.24)' : 'rgba(122,42,50,0.28)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    } else if (type === 'plaza') {
      g.fillStyle = '#c9c4ba';
      g.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 32)
        for (let x = 0; x < S; x += 32) {
          const l = 190 + rnd() * 30;
          g.fillStyle = `rgb(${l},${l - 4},${l - 12})`;
          g.fillRect(x + 1, y + 1, 30, 30);
        }
    } else if (type === 'meadow') {
      // 阳光明媚的高山绿草地 + 零星野花点缀
      noiseFill(g, S, S, '#5cb449', 0.17, rnd, 3);
      for (let i = 0; i < 8500; i++) {
        g.fillStyle = rnd() > 0.45 ? 'rgba(142,212,84,0.34)' : 'rgba(46,122,44,0.28)';
        g.fillRect(rnd() * S, rnd() * S, 1.8, 4.5);
      }
      const flwCols = ['#fff8d2', '#ffd84d', '#ff9ec0', '#a8e6ff'];
      for (let i = 0; i < 320; i++) {
        g.fillStyle = flwCols[(rnd() * flwCols.length) | 0];
        g.beginPath();
        g.arc(rnd() * S, rnd() * S, 1.4 + rnd() * 1.6, 0, Math.PI * 2);
        g.fill();
      }
    } else if (type === 'canyon_moss') {
      // 山地大峡谷：阳光峭壁岩石层理 + 翠绿山苔草坡纹理
      noiseFill(g, S, S, '#5c7c48', 0.22, rnd, 3);
      for (let y = 0; y < S; y += 10) {
        const dark = rnd() > 0.45;
        g.fillStyle = dark ? 'rgba(78,74,64,0.22)' : 'rgba(128,168,84,0.18)';
        g.fillRect(0, y, S, 5 + rnd() * 7);
      }
      for (let i = 0; i < 6000; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(148,196,86,0.28)' : 'rgba(54,60,48,0.28)';
        g.fillRect(rnd() * S, rnd() * S, 2.5, 4);
      }
    }
    return toTex(c);
  });
}

// 建筑立面：窗户网格
export function facadeTexture(kind) {
  return cached('facade-' + kind, () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    const rnd = mulberry32(kind.length * 17 + 5);
    if (kind === 'glass') {
      const grd = g.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, '#6fb6ec');
      grd.addColorStop(1, '#2d6aa8');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 24) {
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(0, y, W, 2);
      }
      for (let x = 0; x < W; x += 32) {
        g.fillStyle = 'rgba(20,50,90,0.5)';
        g.fillRect(x, 0, 3, H);
      }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(255,255,255,${rnd() * 0.25})`;
        g.fillRect(((rnd() * 8) | 0) * 32 + 3, ((rnd() * 21) | 0) * 24 + 2, 29, 22);
      }
    } else if (kind === 'office') {
      g.fillStyle = '#e9e3d6';
      g.fillRect(0, 0, W, H);
      for (let y = 10; y < H; y += 32)
        for (let x = 10; x < W; x += 30) {
          g.fillStyle = rnd() > 0.85 ? '#fff4c2' : rnd() > 0.5 ? '#5b87b8' : '#476f9c';
          g.fillRect(x, y, 20, 20);
        }
    } else if (kind === 'modern') {
      g.fillStyle = '#d7dde6';
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 40) {
        g.fillStyle = '#3f6fa3';
        g.fillRect(0, y + 8, W, 26);
        g.fillStyle = 'rgba(255,255,255,0.3)';
        g.fillRect(0, y + 10, W, 4);
      }
    } else if (kind === 'aegean') {
      g.fillStyle = '#f7f5f0';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2000; i++) {
        g.fillStyle = `rgba(160,150,130,${rnd() * 0.08})`;
        g.fillRect(rnd() * W, rnd() * H, 3, 3);
      }
      for (let y = 40; y < H; y += 128)
        for (let x = 30; x < W; x += 110) {
          g.fillStyle = '#2466b8';
          g.beginPath();
          g.moveTo(x, y + 70);
          g.lineTo(x, y + 20);
          g.arc(x + 25, y + 20, 25, Math.PI, 0);
          g.lineTo(x + 50, y + 70);
          g.fill();
          g.fillStyle = '#9ec8f0';
          g.fillRect(x + 8, y + 22, 34, 40);
          g.fillStyle = '#2466b8';
          g.fillRect(x + 23, y + 18, 4, 46);
        }
    } else if (kind === 'egypt') {
      g.fillStyle = '#d9b77a';
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 32)
        for (let x = 0; x < W; x += 64) {
          g.strokeStyle = 'rgba(120,80,40,0.4)';
          g.strokeRect(x + (((y / 32) & 1) * 32), y, 64, 32);
        }
    } else if (kind === 'lodge') {
      g.fillStyle = '#7a4a2a';
      g.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 20) {
        g.fillStyle = y % 40 ? '#8b5a36' : '#6d3f22';
        g.fillRect(0, y, W, 18);
      }
      for (let y = 60; y < H; y += 140)
        for (let x = 40; x < W; x += 110) {
          g.fillStyle = '#ffd36b';
          g.fillRect(x, y, 44, 50);
          g.strokeStyle = '#3a2210';
          g.lineWidth = 5;
          g.strokeRect(x, y, 44, 50);
        }
    }
    return toTex(c);
  });
}

export function billboardTexture(title, sub, c1 = '#ff7a00', c2 = '#ffd000', fg = '#ffffff') {
  return cached(`bb${title}${sub}${c1}${c2}`, () => {
    const [c, g] = mk(512, 256);
    const grd = g.createLinearGradient(0, 0, 512, 256);
    grd.addColorStop(0, c1);
    grd.addColorStop(1, c2);
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,0.15)';
    for (let i = 0; i < 6; i++) g.fillRect(-40 + i * 110, 0, 40, 256);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 10;
    g.strokeRect(5, 5, 502, 246);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 900 92px "Arial Black", Arial, sans-serif';
    g.shadowColor = 'rgba(0,0,0,0.35)';
    g.shadowBlur = 8;
    g.fillText(title, 256, sub ? 108 : 128);
    if (sub) {
      g.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText(sub, 256, 196);
    }
    const t = toTex(c, { repeat: false });
    return t;
  });
}

export function chevronTexture(bg = '#ffd000', fg = '#1a1a1a') {
  return cached('chev' + bg + fg, () => {
    const [c, g] = mk(256, 128);
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = fg;
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 60;
      g.beginPath();
      g.moveTo(x, 16);
      g.lineTo(x + 26, 16);
      g.lineTo(x + 56, 64);
      g.lineTo(x + 26, 112);
      g.lineTo(x, 112);
      g.lineTo(x + 30, 64);
      g.closePath();
      g.fill();
    }
    return toTex(c, { repeat: false });
  });
}

// 加速带：高对比碳黑底+发光双边轨+多段亮白芯霓虹箭头（支持无缝滚动）
export function boostPadTexture(color = '#27c7ff') {
  return cached('boostV2_' + color, () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    g.fillStyle = '#071122';
    g.fillRect(0, 0, W, H);

    // 碳纤维科技网格底纹
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 2;
    for (let y = 0; y < H; y += 32) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    for (let x = 24; x < W; x += 32) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }

    // 两侧强发光护边与警示斜纹
    const drawRail = (rx, dir) => {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(rx, 0, 22, H);
      g.fillStyle = color;
      for (let y = -32; y < H + 32; y += 64) {
        g.beginPath();
        g.moveTo(rx, y);
        g.lineTo(rx + 22, y + dir * 24);
        g.lineTo(rx + 22, y + dir * 24 + 26);
        g.lineTo(rx, y + 26);
        g.closePath();
        g.fill();
      }
      g.fillStyle = '#ffffff';
      g.fillRect(dir > 0 ? rx + 18 : rx, 0, 4, H);
    };
    drawRail(0, 1);
    drawRail(W - 22, -1);

    // 4组无缝循环大箭头（白芯+外发光）
    const step = H / 4;
    for (let i = -1; i <= 4; i++) {
      const cy = H - i * step;
      // 外层彩色辉光箭头
      g.save();
      g.shadowColor = color;
      g.shadowBlur = 24;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(34, cy);
      g.lineTo(128, cy - 72);
      g.lineTo(222, cy);
      g.lineTo(222, cy - 36);
      g.lineTo(128, cy - 108);
      g.lineTo(34, cy - 36);
      g.closePath();
      g.fill();
      g.restore();

      // 中心亮白高速核心箭头
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(52, cy - 8);
      g.lineTo(128, cy - 66);
      g.lineTo(204, cy - 8);
      g.lineTo(204, cy - 26);
      g.lineTo(128, cy - 84);
      g.lineTo(52, cy - 26);
      g.closePath();
      g.fill();
    }

    return toTex(c, { repeat: true });
  });
}

// 侧边/斜坡加速带专用贴图：强警告条纹 + 超亮流动箭头 + 靠墙指示带
export function sideBoostPadTexture(color = '#27c7ff') {
  return cached('sideBoostV1_' + color, () => {
    const W = 256, H = 512;
    const [c, g] = mk(W, H);
    g.fillStyle = '#091529';
    g.fillRect(0, 0, W, H);

    // 坡面高速线框
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = 28; x < W - 28; x += 28) g.fillRect(x, 0, 3, H);

    // 外缘黄黑/亮色斜杠防滑警戒带
    for (let y = -48; y < H + 48; y += 48) {
      g.fillStyle = (Math.floor(y / 48) % 2 === 0) ? color : '#ffffff';
      g.fillRect(0, y, 16, 26);
      g.fillRect(W - 16, y, 16, 26);
    }

    // 主体密集高对比冲刺箭头
    const step = H / 4;
    for (let i = -1; i <= 4; i++) {
      const cy = H - i * step;
      g.save();
      g.shadowColor = color;
      g.shadowBlur = 22;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(26, cy + 4);
      g.lineTo(128, cy - 78);
      g.lineTo(230, cy + 4);
      g.lineTo(230, cy - 34);
      g.lineTo(128, cy - 116);
      g.lineTo(26, cy - 34);
      g.closePath();
      g.fill();
      g.restore();

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(46, cy - 8);
      g.lineTo(128, cy - 72);
      g.lineTo(210, cy - 8);
      g.lineTo(210, cy - 24);
      g.lineTo(128, cy - 88);
      g.lineTo(46, cy - 24);
      g.closePath();
      g.fill();
    }

    return toTex(c, { repeat: true });
  });
}

// 随机道具箱高清发光问号徽章
export function itemBoxQuestionTexture() {
  return cached('itemBoxQ_V2', () => {
    const S = 256;
    const [c, g] = mk(S, S);
    const grd = g.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.48);
    grd.addColorStop(0, 'rgba(255,255,255,0.42)');
    grd.addColorStop(0.55, 'rgba(80,225,255,0.18)');
    grd.addColorStop(1, 'rgba(0,120,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);

    g.strokeStyle = 'rgba(255,255,255,0.65)';
    g.lineWidth = 8;
    g.strokeRect(18, 18, S - 36, S - 36);

    g.font = '900 176px "Arial Black", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save();
    g.shadowColor = '#00e5ff';
    g.shadowBlur = 24;
    g.lineWidth = 18;
    g.strokeStyle = '#0f3688';
    g.strokeText('?', S / 2, S / 2 + 6);
    g.restore();

    const tg = g.createLinearGradient(0, 44, 0, 212);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.5, '#d6f8ff');
    tg.addColorStop(1, '#ffe47a');
    g.fillStyle = tg;
    g.fillText('?', S / 2, S / 2 + 6);
    return toTex(c, { repeat: false });
  });
}

export function softDotTexture() {
  return cached('dot', () => {
    const [c, g] = mk(64, 64);
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return toTex(c, { repeat: false, srgb: false });
  });
}

export function cloudTexture() {
  return cached('cloud', () => {
    const [c, g] = mk(256, 128);
    const rnd = mulberry32(99);
    for (let i = 0; i < 26; i++) {
      const x = 40 + rnd() * 176, y = 50 + rnd() * 40, r = 18 + rnd() * 30;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.6, 'rgba(255,255,255,0.6)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    return toTex(c, { repeat: false });
  });
}

export function textTexture(text, { w = 512, h = 128, bg = null, fg = '#fff', font = '900 72px "PingFang SC","Microsoft YaHei",sans-serif', stroke = null } = {}) {
  return cached(`txt${text}${w}${h}${bg}${fg}${font}${stroke}`, () => {
    const [c, g] = mk(w, h);
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 10;
      g.strokeText(text, w / 2, h / 2);
    }
    g.fillStyle = fg;
    g.fillText(text, w / 2, h / 2);
    return toTex(c, { repeat: false });
  });
}

export function rockTexture(base = '#b5532f') {
  return cached('rock' + base, () => {
    const S = 256;
    const [c, g] = mk(S, S);
    const rnd = mulberry32(5);
    noiseFill(g, S, S, base, 0.25, rnd, 4);
    for (let y = 0; y < S; y += 14) {
      g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.1})`;
      g.fillRect(0, y, S, 3 + rnd() * 4);
    }
    return toTex(c);
  });
}

export function tunnelTexture(style = 'default') {
  return cached('tunnel-' + style, () => {
    const [c, g] = mk(256, 256);
    const rnd = mulberry32(style.length * 41 + 9);
    if (style === 'mountain') {
      noiseFill(g, 256, 256, '#1f2229', 0.16, rnd, 3);
      for (let y = 0; y < 256; y += 32) {
        g.fillStyle = '#14171c';
        g.fillRect(0, y, 256, 3);
      }
      // 昏暗琥珀壁灯（山体隧道低亮感）
      g.fillStyle = '#a8742a';
      g.shadowColor = '#a8742a';
      g.shadowBlur = 10;
      g.fillRect(121, 56, 14, 48);
      g.shadowBlur = 0;
      g.fillStyle = '#4a3d28';
      g.fillRect(0, 238, 256, 6);
    } else if (style === 'intestine') {
      noiseFill(g, 256, 256, '#2b0e14', 0.18, rnd, 4);
      for (let y = 0; y < 256; y += 28) {
        const grd = g.createLinearGradient(0, y, 0, y + 28);
        grd.addColorStop(0, 'rgba(18,4,6,0.55)');
        grd.addColorStop(0.5, 'rgba(105,36,44,0.28)');
        grd.addColorStop(1, 'rgba(18,4,6,0.55)');
        g.fillStyle = grd;
        g.fillRect(0, y, 256, 28);
      }
      for (let i = 0; i < 14; i++) {
        g.fillStyle = 'rgba(78,116,24,0.22)';
        g.beginPath();
        g.arc(rnd() * 256, rnd() * 256, 8 + rnd() * 14, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      g.fillStyle = '#3b3f4a';
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 32) {
        g.fillStyle = '#343842';
        g.fillRect(0, y, 256, 2);
      }
      g.fillStyle = '#fff7d0';
      g.shadowColor = '#fff2a8';
      g.shadowBlur = 20;
      g.fillRect(118, 20, 20, 90);
      g.shadowBlur = 0;
      g.fillStyle = '#2aa8ff';
      g.fillRect(0, 230, 256, 8);
    }
    return toTex(c);
  });
}

// 人行横道贴图（底部 v=0 为来车停止线，上方为白斑马线）
export function crosswalkTexture() {
  return cached('crosswalk', () => {
    const W = 512, H = 512;
    const [c, g] = mk(W, H);
    g.clearRect(0, 0, W, H);
    // 停止线（实心白线）
    g.fillStyle = 'rgba(255,255,255,0.96)';
    g.fillRect(6, 466, W - 12, 34);
    // 斑马线横条
    const stripes = 9;
    const step = (W - 24) / stripes;
    const barW = step * 0.54;
    for (let i = 0; i < stripes; i++) {
      const x = 12 + i * step + (step - barW) * 0.5;
      g.fillStyle = 'rgba(250,252,255,0.94)';
      g.fillRect(x, 28, barW, 404);
      g.fillStyle = 'rgba(20,24,34,0.18)';
      g.fillRect(x + barW, 28, 3, 404);
    }
    return toTex(c, { repeat: false });
  });
}

// 红绿灯电子倒数显示牌（每秒刷新一次）
export function createTrafficCountdownTex() {
  const W = 256, H = 160;
  const [c, g] = mk(W, H);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = MAX_ANISO;
  tex.colorSpace = THREE.SRGBColorSpace;
  let lastKey = '';
  const update = (phase, sec) => {
    const key = `${phase}-${sec}`;
    if (key === lastKey) return;
    lastKey = key;
    const color = phase === 'green' ? '#24ff6a' : phase === 'yellow' ? '#ffd028' : '#ff2845';
    g.fillStyle = '#090c14';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#2c364c';
    g.lineWidth = 8;
    g.strokeRect(4, 4, W - 8, H - 8);
    // 微弱 LED 点阵格子质感
    g.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 14; y < H - 12; y += 12) {
      for (let x = 14; x < W - 12; x += 12) {
        g.fillRect(x, y, 6, 6);
      }
    }
    const label = String(Math.max(0, sec | 0)).padStart(2, '0');
    g.font = 'bold 116px "Courier New", Consolas, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = color;
    g.shadowBlur = 20;
    g.fillStyle = color;
    g.fillText(label, W / 2, H / 2 + 4);
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  update('green', 45);
  return { tex, update };
}
