import * as THREE from 'three';
import { TUNE } from './vehicle.js';
import { MAX_ANISO } from './textures.js';
import { clamp } from './util.js';

const texCache = new Map();
function cachedTex(key, fn) {
  if (!texCache.has(key)) texCache.set(key, fn());
  return texCache.get(key);
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finishTex(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 程序贴图 ----------
function mushroomCapTex() {
  return cachedTex('mushCapTex', () => {
    const W = 512, H = 256;
    const [c, g] = mkCanvas(W, H);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#ff4858');
    grd.addColorStop(0.55, '#e81f38');
    grd.addColorStop(1, '#a90e26');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const spots = [
      [56, 76, 30], [156, 128, 34], [256, 68, 28], [358, 124, 34], [456, 78, 30],
      [104, 198, 24], [224, 192, 26], [312, 188, 24], [412, 198, 24], [256, 14, 24],
    ];
    for (const [x, y, r] of spots) {
      g.fillStyle = 'rgba(110,8,20,0.28)';
      g.beginPath();
      g.arc(x, y + 4, r * 1.04, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff9eb';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    return finishTex(c);
  });
}

function springTopTex() {
  return cachedTex('springTopTex', () => {
    const S = 512, c2 = S / 2;
    const [c, g] = mkCanvas(S, S);
    const grd = g.createRadialGradient(c2, c2, 20, c2, c2, 250);
    grd.addColorStop(0, '#ffe853');
    grd.addColorStop(0.65, '#ff9d1a');
    grd.addColorStop(1, '#e04f0a');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);

    g.strokeStyle = '#1b1d24';
    g.lineWidth = 24;
    g.beginPath();
    g.arc(c2, c2, 224, 0, Math.PI * 2);
    g.stroke();

    // 黄黑警示外环
    g.strokeStyle = '#ffd22b';
    g.lineWidth = 20;
    g.setLineDash([28, 28]);
    g.beginPath();
    g.arc(c2, c2, 224, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    // 中心三个向上弹射大箭头
    for (let k = 0; k < 2; k++) {
      const oy = k === 0 ? -36 : 44;
      g.fillStyle = k === 0 ? '#ffffff' : '#fff5bf';
      g.strokeStyle = '#b43200';
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(c2, c2 + oy - 84);
      g.lineTo(c2 + 106, c2 + oy + 24);
      g.lineTo(c2 + 64, c2 + oy + 24);
      g.lineTo(c2, c2 + oy - 40);
      g.lineTo(c2 - 64, c2 + oy + 24);
      g.lineTo(c2 - 106, c2 + oy + 24);
      g.closePath();
      g.fill();
      g.stroke();
    }
    return finishTex(c);
  });
}

function railCrossingTex() {
  return cachedTex('railCrossTex', () => {
    const W = 512, H = 256;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#333842';
    g.fillRect(0, 0, W, H);
    // 两侧黄黑铁路道口警戒斜线
    for (const bandY of [0, H - 38]) {
      for (let x = -40; x < W + 40; x += 36) {
        g.fillStyle = ((x / 36) & 1) ? '#ffd228' : '#181a20';
        g.beginPath();
        g.moveTo(x, bandY);
        g.lineTo(x + 24, bandY);
        g.lineTo(x + 42, bandY + 38);
        g.lineTo(x + 18, bandY + 38);
        g.closePath();
        g.fill();
      }
    }
    // 枕木印痕
    for (let x = 8; x < W; x += 28) {
      g.fillStyle = '#534334';
      g.fillRect(x, 46, 16, H - 92);
    }
    // 两道嵌入式银亮铁轨
    for (const ry of [82, H - 98]) {
      g.fillStyle = '#1b1f27';
      g.fillRect(0, ry - 5, W, 24);
      g.fillStyle = '#cfd8e4';
      g.fillRect(0, ry + 1, W, 12);
      g.fillStyle = '#ffffff';
      g.fillRect(0, ry + 3, W, 4);
    }
    return finishTex(c, { repeat: true });
  });
}

function railBallastTex() {
  return cachedTex('railBallastTex', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#6c6862';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3200; i++) {
      const shade = 78 + Math.floor(Math.random() * 65);
      g.fillStyle = `rgb(${shade},${shade - 3},${shade - 6})`;
      g.fillRect(Math.random() * W, Math.random() * H, 4, 4);
    }
    return finishTex(c, { repeat: true });
  });
}

function trainBodyTex() {
  return cachedTex('trainBodyTex', () => {
    const W = 1024, H = 256;
    const [c, g] = mkCanvas(W, H);
    // 洁白高亮车体
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#f4f8ff');
    grd.addColorStop(0.55, '#ffffff');
    grd.addColorStop(1, '#d2dceb');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    // 蓝金流线腰线
    g.fillStyle = '#0f52ba';
    g.fillRect(0, 148, W, 26);
    g.fillStyle = '#f5a623';
    g.fillRect(0, 174, W, 9);
    g.fillStyle = '#1d2738';
    g.fillRect(0, 214, W, 42);

    // 车窗黑色长带与亮窗格
    g.fillStyle = '#182436';
    g.fillRect(36, 72, W - 72, 58);
    for (let x = 58; x < W - 78; x += 92) {
      const wg = g.createLinearGradient(x, 78, x, 124);
      wg.addColorStop(0, '#72c8ff');
      wg.addColorStop(0.5, '#d6f2ff');
      wg.addColorStop(1, '#4070a8');
      g.fillStyle = wg;
      g.fillRect(x, 78, 66, 46);
    }
    // 车门线
    g.fillStyle = '#9aa8bd';
    g.fillRect(18, 52, 4, 156);
    g.fillRect(W - 22, 52, 4, 156);
    return finishTex(c);
  });
}

function stationSignTex(stationName) {
  return cachedTex('stSign-' + stationName, () => {
    const W = 1024, H = 256;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#0d2247';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ffbf2e';
    g.lineWidth = 14;
    g.strokeRect(10, 10, W - 20, H - 20);
    g.fillStyle = '#1a73e8';
    g.fillRect(22, 22, W - 44, 52);
    g.fillStyle = '#ffffff';
    g.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('高铁站', W / 2, 49);
    g.fillStyle = '#ffe566';
    g.font = 'bold 92px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(stationName, W / 2, 160);
    return finishTex(c);
  });
}

function crossingSignTex(label) {
  return cachedTex('crossSign-' + label, () => {
    const W = 512, H = 192;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#ffd228';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#151820';
    g.lineWidth = 16;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = '#d81b28';
    g.font = 'bold 76px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, W / 2, H / 2 + 4);
    return finishTex(c);
  });
}

function createRailBoardTex() {
  const W = 512, H = 160;
  const [c, g] = mkCanvas(W, H);
  const tex = finishTex(c);
  let lastKey = '';
  const update = (warning, sec) => {
    const key = warning ? `W-${Math.floor(sec * 2) % 2}` : `C-${sec}`;
    if (key === lastKey) return;
    lastKey = key;
    g.fillStyle = '#08101e';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = warning ? '#ff3040' : '#2a4a7f';
    g.lineWidth = 8;
    g.strokeRect(4, 4, W - 8, H - 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (warning) {
      const flash = Math.floor(sec * 2) % 2 === 0;
      g.fillStyle = flash ? '#ff2a3c' : '#ffb82e';
      g.font = 'bold 52px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText('高铁冲过来了', W / 2, 58);
      g.fillStyle = '#ffffff';
      g.font = 'bold 38px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText('撞上要飞上天', W / 2, 118);
    } else {
      g.fillStyle = '#58d5ff';
      g.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText('下趟高铁还有', W / 2, 48);
      g.fillStyle = '#38ff8c';
      g.font = 'bold 62px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText(`${Math.max(1, sec | 0)} 秒`, W / 2, 112);
    }
    tex.needsUpdate = true;
  };
  update(false, 45);
  return { tex, update };
}

function cowBodyTex() {
  return cachedTex('cowOwBodyV2', () => {
    const W = 1024, H = 512;
    const [c, g] = mkCanvas(W, H);
    // 温暖奶白软绒充气材质渐层
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fffdf7');
    bg.addColorStop(0.58, '#fff7ea');
    bg.addColorStop(0.88, '#f5e9d8');
    bg.addColorStop(1, '#e6d5be');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 柔和气球热合拼片暗纹线（前后左右纵缝）
    g.strokeStyle = 'rgba(186, 162, 138, 0.24)';
    g.lineWidth = 3;
    for (const sx of [0, W * 0.25, W * 0.75, W]) {
      g.beginPath();
      g.moveTo(sx, 0);
      g.lineTo(sx, H);
      g.stroke();
    }

    // 柔和深可可奶牛花斑（分布两侧、肩背与臀部，圆润贴合）
    const drawSpot = (cx, cy, rx, ry, rot = 0) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.fillStyle = '#332422';
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawSpot(240, 248, 86, 60, 0.36);
    drawSpot(295, 368, 56, 44, -0.2);
    drawSpot(200, 128, 48, 36, 0.15);
    drawSpot(780, 232, 82, 58, -0.38);
    drawSpot(738, 360, 62, 48, 0.26);
    drawSpot(825, 118, 52, 34, -0.18);
    drawSpot(102, 195, 76, 60, 0.22);
    drawSpot(920, 200, 76, 60, -0.22);
    drawSpot(52, 336, 92, 68, -0.14);
    drawSpot(972, 336, 92, 68, 0.14);

    // 正前樱花粉饱满大肚皮贴布（双圈细密缝线）
    const bx = W * 0.5, by = H * 0.55;
    const bellyGrd = g.createRadialGradient(bx, by - 22, 18, bx, by + 12, 148);
    bellyGrd.addColorStop(0, '#fff2f7');
    bellyGrd.addColorStop(0.52, '#ffd6e4');
    bellyGrd.addColorStop(0.88, '#f8bed2');
    bellyGrd.addColorStop(1, '#eeacc3');
    g.fillStyle = bellyGrd;
    g.beginPath();
    g.ellipse(bx, by, 134, 122, 0, 0, Math.PI * 2);
    g.fill();

    // 双道玩具针脚缝线
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.82)';
    g.lineWidth = 4;
    g.setLineDash([11, 8]);
    g.beginPath();
    g.ellipse(bx, by, 124, 112, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(224,132,162,0.42)';
    g.lineWidth = 2.5;
    g.setLineDash([7, 7]);
    g.beginPath();
    g.ellipse(bx, by, 114, 102, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // 肚皮左下角小樱花四叶花绣章（无文字纯萌纹）
    g.save();
    g.translate(bx - 56, by + 56);
    g.fillStyle = '#fff8fb';
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      g.beginPath();
      g.ellipse(Math.cos(a) * 10, Math.sin(a) * 10, 8, 6, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffd24d';
    g.beginPath();
    g.arc(0, 0, 5.5, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 软软浅凹肚脐眼
    g.fillStyle = '#e58ea9';
    g.beginPath();
    g.ellipse(bx, by + 48, 12, 8.5, 0, 0, Math.PI * 2);
    g.fill();

    return finishTex(c);
  });
}

function cowHeadTex() {
  return cachedTex('cowOwHeadV2', () => {
    const W = 1024, H = 512;
    const [c, g] = mkCanvas(W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fffef9');
    bg.addColorStop(0.74, '#fff8ed');
    bg.addColorStop(1, '#ede0cc');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 头顶左前斜角超萌奶牛单眼斑块（柔和弧线包裹眼角与前额）
    g.save();
    g.translate(424, 224);
    g.rotate(-0.2);
    g.fillStyle = '#332422';
    g.beginPath();
    g.ellipse(0, 0, 64, 56, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(-30, -34, 44, 34, 0.35, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 后脑勺双层圆润大花斑
    g.fillStyle = '#332422';
    g.beginPath();
    g.ellipse(92, 206, 98, 84, 0.22, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(932, 206, 98, 84, -0.22, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(210, 118, 48, 36, -0.15, 0, Math.PI * 2);
    g.fill();

    // 脸颊水蜜桃腮红 + 可爱高光小斜杠
    for (const cx of [386, 638]) {
      const blush = g.createRadialGradient(cx, 286, 6, cx, 286, 48);
      blush.addColorStop(0, 'rgba(255,126,164,0.72)');
      blush.addColorStop(0.55, 'rgba(255,156,188,0.32)');
      blush.addColorStop(1, 'rgba(255,180,200,0)');
      g.fillStyle = blush;
      g.beginPath();
      g.arc(cx, 286, 48, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = 'rgba(255,255,255,0.62)';
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (const ox of [-9, 5]) {
        g.beginPath();
        g.moveTo(cx + ox - 4, 291);
        g.lineTo(cx + ox + 4, 279);
        g.stroke();
      }
    }
    return finishTex(c);
  });
}

function cowSnoutTex(crying) {
  return cachedTex(crying ? 'cowOwSnoutCryV2' : 'cowOwSnoutHappyV2', () => {
    const W = 512, H = 256;
    const [c, g] = mkCanvas(W, H);
    // 无嘴巴设计：饱满奶油草莓粉大鼻吻，仅保留鼻梁高光与两个小豆鼻孔
    const bg = g.createRadialGradient(W * 0.5, H * 0.36, 22, W * 0.5, H * 0.5, 240);
    bg.addColorStop(0, crying ? '#ffd8e4' : '#ffecf2');
    bg.addColorStop(0.58, crying ? '#ffadc6' : '#ffc4d6');
    bg.addColorStop(1, crying ? '#ef84a8' : '#f1a0bc');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 鼻梁柔光高光带
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.beginPath();
    g.ellipse(W * 0.5, H * 0.25, 58, 16, 0, 0, Math.PI * 2);
    g.fill();

    // 哭泣时两边带一点粉红委屈晕染，仍然不画嘴巴
    if (crying) {
      for (const sx of [-1, 1]) {
        const fl = g.createRadialGradient(W * 0.5 + sx * 96, H * 0.52, 6, W * 0.5 + sx * 96, H * 0.52, 56);
        fl.addColorStop(0, 'rgba(255,88,136,0.45)');
        fl.addColorStop(1, 'rgba(255,88,136,0)');
        g.fillStyle = fl;
        g.beginPath();
        g.arc(W * 0.5 + sx * 96, H * 0.52, 56, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 两个精致圆润小豆豆鼻孔
    g.fillStyle = '#6f2e43';
    for (const sx of [-1, 1]) {
      g.save();
      g.translate(W * 0.5 + sx * 44, H * 0.48);
      g.rotate(sx * -0.3);
      g.beginPath();
      g.ellipse(0, 0, 11, 15, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,220,232,0.45)';
      g.beginPath();
      g.arc(-2 * sx, -4, 3.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#6f2e43';
      g.restore();
    }
    return finishTex(c);
  });
}

function cowEyeTex() {
  return cachedTex('cowOwEyeV2', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    const grd = g.createLinearGradient(0, 16, 0, H - 10);
    grd.addColorStop(0, '#100b0e');
    grd.addColorStop(0.58, '#231722');
    grd.addColorStop(1, '#684c88');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);

    // 底部柔和虹膜反光月牙
    g.fillStyle = 'rgba(176,144,230,0.45)';
    g.beginPath();
    g.ellipse(128, 188, 62, 24, 0, 0, Math.PI);
    g.fill();

    // 守望Q版娃娃三层星光高光
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(104, 94, 30, 34, -0.22, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(156, 158, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.82)';
    g.beginPath();
    g.arc(150, 82, 7.5, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(88, 146, 5.5, 0, Math.PI * 2);
    g.fill();
    return finishTex(c);
  });
}

// ---------- 弹簧台（大蘑菇 / 金属弹簧） ----------
export function buildSpringPads(track, theme, parent) {
  track.springPads = [];
  if (!theme.springPads || !theme.springPads.length) return;

  const capTex = mushroomCapTex();
  const topTex = springTopTex();

  // 共享材质与部分几何
  const baseRingMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x1aa8ff, emissiveIntensity: 1.5, roughness: 0.3, side: THREE.DoubleSide });
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.72, metalness: 0.02 });
  const gillMat = new THREE.MeshStandardMaterial({ color: 0xe6cfad, roughness: 0.8 });
  const capMat = new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.32, metalness: 0.06 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.4 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x3b8c42, roughness: 0.9 });

  const steelBaseMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.55, metalness: 0.6 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce6f5, roughness: 0.2, metalness: 0.88 });
  const topDeckMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.38, metalness: 0.15 });
  const rimOrangeMat = new THREE.MeshStandardMaterial({ color: 0xff7b14, roughness: 0.35, metalness: 0.25 });

  // 蘑菇柄轮廓
  const stalkPts = [
    new THREE.Vector2(1.18, 0.0),
    new THREE.Vector2(1.24, 0.25),
    new THREE.Vector2(0.88, 0.75),
    new THREE.Vector2(0.76, 1.35),
    new THREE.Vector2(0.95, 1.85),
  ];
  const stalkGeo = new THREE.LatheGeometry(stalkPts, 20);

  // 螺旋弹簧几何
  const helixPts = [];
  const turns = 4.5;
  const hSegs = 68;
  for (let i = 0; i <= hSegs; i++) {
    const f = i / hSegs;
    const ang = f * turns * Math.PI * 2;
    helixPts.push(new THREE.Vector3(Math.cos(ang) * 1.15, f * 1.15, Math.sin(ang) * 1.15));
  }
  const coilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 64, 0.17, 10, false);

  const s = {};
  for (const cfg of theme.springPads) {
    const d = cfg.at ? track.dAt(cfg.at[0], cfg.at[1]) : cfg.f * track.length;
    const lat = cfg.lat || 0;
    const style = cfg.style === 'mushroom' ? 'mushroom' : 'spring';
    const jumpHeight = cfg.jumpHeight ?? 14;
    const radius = cfg.radius ?? 3.6;
    track.sample(d, s);
    const py = s.y + lat * Math.sin(s.bank);
    const px = s.x + s.rx * lat;
    const pz = s.z + s.rz * lat;

    const grp = new THREE.Group();
    grp.position.set(px, py + 0.02, pz);
    grp.rotation.set(-Math.atan(track.slope[s.i]), s.hd, -s.bank, 'YXZ');

    // 地面发光底座光环
    const ringMat = baseRingMat.clone();
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.85, 28), ringMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.04;
    grp.add(glowRing);

    let animGroup = null;
    let coilMesh = null;
    let topPlate = null;

    if (style === 'mushroom') {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 0.22, 18), mossMat);
      collar.position.y = 0.11;
      grp.add(collar);

      animGroup = new THREE.Group();
      grp.add(animGroup);

      const stalk = new THREE.Mesh(stalkGeo, stalkMat);
      stalk.castShadow = true;
      stalk.receiveShadow = true;
      animGroup.add(stalk);

      const gill = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 0.9, 0.32, 20), gillMat);
      gill.position.y = 1.62;
      animGroup.add(gill);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(2.5, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), capMat);
      cap.scale.set(1.04, 0.56, 1.04);
      cap.position.y = 1.56;
      cap.castShadow = true;
      cap.receiveShadow = true;
      animGroup.add(cap);

      const lip = new THREE.Mesh(new THREE.TorusGeometry(2.46, 0.16, 10, 28), rimOrangeMat);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 1.62;
      animGroup.add(lip);

      // 立体白色蘑菇波点
      const spotGeo = new THREE.SphereGeometry(0.32, 10, 8);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.3;
        const sp = new THREE.Mesh(spotGeo, spotMat);
        sp.scale.set(1.2, 0.45, 1.2);
        sp.position.set(Math.cos(a) * 1.55, 2.38, Math.sin(a) * 1.55);
        sp.lookAt(Math.cos(a) * 4, 4.5, Math.sin(a) * 4);
        animGroup.add(sp);
      }
      const topSpot = new THREE.Mesh(spotGeo, spotMat);
      topSpot.scale.set(1.5, 0.45, 1.5);
      topSpot.position.set(0, 2.94, 0);
      animGroup.add(topSpot);
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.45, 0.26, 8), steelBaseMat);
      base.position.y = 0.13;
      base.castShadow = true;
      base.receiveShadow = true;
      grp.add(base);

      const lugGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 6);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const lug = new THREE.Mesh(lugGeo, chromeMat);
        lug.position.set(Math.cos(a) * 1.95, 0.17, Math.sin(a) * 1.95);
        grp.add(lug);
      }

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.35, 12), chromeMat);
      shaft.position.y = 0.72;
      grp.add(shaft);

      coilMesh = new THREE.Mesh(coilGeo, chromeMat);
      coilMesh.position.y = 0.24;
      coilMesh.castShadow = true;
      grp.add(coilMesh);

      topPlate = new THREE.Group();
      topPlate.position.y = 1.40;
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.05, 0.28, 20), rimOrangeMat);
      disk.castShadow = true;
      topPlate.add(disk);
      const face = new THREE.Mesh(new THREE.CircleGeometry(2.05, 24), topDeckMat);
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.15;
      topPlate.add(face);
      grp.add(topPlate);
    }

    parent.add(grp);
    track.springPads.push({
      d,
      lat,
      x: px,
      y: py,
      z: pz,
      style,
      jumpHeight,
      radius,
      vy: Math.sqrt(2 * TUNE.gravity * jumpHeight),
      bounceT: 0,
      grp,
      animGroup,
      coilMesh,
      topPlate,
      ringMat,
      cooldowns: new WeakMap(),
    });
  }
}

export function updateSpringPads(track, dt, time) {
  const pads = track?.springPads;
  if (!pads || !pads.length) return;
  for (const pad of pads) {
    const pulse = 1.1 + 0.55 * Math.sin(time * 4.5 + pad.d * 0.05);
    pad.ringMat.emissiveIntensity = pulse;
    if (pad.bounceT > 0) {
      pad.bounceT = Math.max(0, pad.bounceT - dt * 1.55);
      const p = 1 - pad.bounceT;
      const osc = -Math.sin(p * Math.PI * 4.5) * pad.bounceT;
      if (pad.animGroup) {
        const sy = Math.max(0.42, 1 + osc * 0.45);
        const sxz = 1 - osc * 0.34;
        pad.animGroup.scale.set(sxz, sy, sxz);
      }
      if (pad.coilMesh && pad.topPlate) {
        const sy = Math.max(0.32, 1 + osc * 0.58);
        pad.coilMesh.scale.set(1, sy, 1);
        pad.topPlate.position.y = 0.24 + 1.16 * sy;
      }
    } else {
      if (pad.animGroup) pad.animGroup.scale.set(1, 1, 1);
      if (pad.coilMesh && pad.topPlate) {
        pad.coilMesh.scale.set(1, 1, 1);
        pad.topPlate.position.y = 1.40;
      }
    }
  }
}

// ---------- 高铁站与超长高速行驶高铁 ----------
function buildBulletTrain() {
  const grp = new THREE.Group();
  const bodyTex = trainBodyTex();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.28, metalness: 0.12 });
  const sideMat = new THREE.MeshStandardMaterial({ map: bodyTex, roughness: 0.32, metalness: 0.18 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0f52ba, roughness: 0.32, metalness: 0.25 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.3, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.65, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x15253a, roughness: 0.12, metalness: 0.7 });
  const headLightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4c2, emissiveIntensity: 3.6 });
  const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff1a2b, emissiveIntensity: 3.4 });

  // 共 84 节：1 节流线车头 + 82 节加长客厢 + 1 节对称车尾（每节 ~20m，总长 ~1676m，从头到尾比全图还长）
  const coachCount = 82;
  const coachLen = 19.5;
  const gap = 0.62;
  const bodyW = 3.35;
  const bodyH = 3.35;

  const buildNose = (dirZ) => {
    const ng = new THREE.Group();
    const rearPart = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, 12.2), [sideMat, sideMat, whiteMat, darkMat, whiteMat, whiteMat]);
    rearPart.position.set(0, 2.25, -dirZ * 3.6);
    rearPart.castShadow = true;
    ng.add(rearPart);

    // 流线型鸭嘴尖鼻
    const noseShape = new THREE.Shape();
    noseShape.moveTo(0, 0.55);
    noseShape.lineTo(7.8, 0.68);
    noseShape.quadraticCurveTo(9.8, 0.95, 9.8, 1.38);
    noseShape.quadraticCurveTo(6.2, 2.75, 0, 3.85);
    noseShape.closePath();
    const noseGeo = new THREE.ExtrudeGeometry(noseShape, { depth: bodyW - 0.35, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.16, bevelSegments: 3 });
    noseGeo.translate(0, 0, -(bodyW - 0.35) / 2);
    noseGeo.rotateY(dirZ > 0 ? -Math.PI / 2 : Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, whiteMat);
    nose.position.set(0, 0.08, dirZ * 2.4);
    nose.castShadow = true;
    ng.add(nose);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.08, 0.38, 14.5), blueMat);
    stripe.position.set(0, 1.82, -dirZ * 1.2);
    ng.add(stripe);

    const goldRibbon = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.09, 0.14, 14.5), goldMat);
    goldRibbon.position.set(0, 1.54, -dirZ * 1.2);
    ng.add(goldRibbon);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 2.9), glassMat);
    windshield.position.set(0, 2.85, dirZ * 4.5);
    windshield.rotation.x = dirZ * 0.44;
    ng.add(windshield);

    const lightMat = dirZ > 0 ? headLightMat : tailLightMat;
    for (const sx of [-0.95, 0.95]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.3), lightMat);
      lamp.position.set(sx, 1.48, dirZ * 11.4);
      ng.add(lamp);
    }

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.15, 0.65, 16.5), darkMat);
    skirt.position.set(0, 0.55, -dirZ * 1.2);
    ng.add(skirt);

    return ng;
  };

  const totalBodyLen = coachCount * coachLen + (coachCount + 1) * gap;
  const frontZ = totalBodyLen * 0.5 + 9.2;
  const front = buildNose(1);
  front.position.z = frontZ;
  grp.add(front);

  const rear = buildNose(-1);
  rear.position.z = -frontZ;
  grp.add(rear);

  const coachGeo = new THREE.BoxGeometry(bodyW, bodyH, coachLen);
  const coachMats = [sideMat, sideMat, whiteMat, darkMat, darkMat, darkMat];
  const gangGeo = new THREE.BoxGeometry(bodyW - 0.45, bodyH - 0.35, gap + 0.25);
  const skirtGeo = new THREE.BoxGeometry(bodyW - 0.15, 0.65, coachLen);
  const acGeo = new THREE.BoxGeometry(1.75, 0.34, 4.2);
  const pantoGeo = new THREE.BoxGeometry(1.5, 0.55, 1.6);

  const coachInst = new THREE.InstancedMesh(coachGeo, coachMats, coachCount);
  const skirtInst = new THREE.InstancedMesh(skirtGeo, darkMat, coachCount);
  const acInst = new THREE.InstancedMesh(acGeo, whiteMat, coachCount);
  const gangInst = new THREE.InstancedMesh(gangGeo, darkMat, coachCount + 1);
  const pantoIndices = [];
  for (let i = 2; i < coachCount; i += 6) pantoIndices.push(i);
  const pantoInst = new THREE.InstancedMesh(pantoGeo, darkMat, pantoIndices.length);

  coachInst.castShadow = true;
  coachInst.frustumCulled = false;
  skirtInst.frustumCulled = false;
  acInst.frustumCulled = false;
  gangInst.frustumCulled = false;
  pantoInst.frustumCulled = false;

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  let pantoCursor = 0;

  for (let i = 0; i < coachCount; i++) {
    const cz = -totalBodyLen * 0.5 + gap + coachLen * 0.5 + i * (coachLen + gap);
    pos.set(0, 2.25, cz);
    coachInst.setMatrixAt(i, m4.compose(pos, q, sc));
    pos.set(0, 0.55, cz);
    skirtInst.setMatrixAt(i, m4.compose(pos, q, sc));
    pos.set(0, 4.08, cz);
    acInst.setMatrixAt(i, m4.compose(pos, q, sc));
    pos.set(0, 2.22, cz - (coachLen + gap) * 0.5);
    gangInst.setMatrixAt(i, m4.compose(pos, q, sc));
    if (i % 6 === 2 && pantoCursor < pantoIndices.length) {
      pos.set(0, 4.25, cz - 5);
      pantoInst.setMatrixAt(pantoCursor++, m4.compose(pos, q, sc));
    }
  }
  pos.set(0, 2.22, totalBodyLen * 0.5 - gap * 0.5);
  gangInst.setMatrixAt(coachCount, m4.compose(pos, q, sc));

  coachInst.computeBoundingSphere();
  skirtInst.computeBoundingSphere();
  acInst.computeBoundingSphere();
  gangInst.computeBoundingSphere();
  pantoInst.computeBoundingSphere();

  grp.add(coachInst, skirtInst, acInst, gangInst, pantoInst);

  return { group: grp, length: frontZ * 2 + 24 };
}

export function buildRailway(track, theme, groundAt, parent, mapName = '') {
  track.railways = [];
  track.railway = null;
  const rawList = Array.isArray(theme.railways) ? theme.railways : theme.railway ? [theme.railway] : [];
  const list = rawList.filter((cfg) => cfg && cfg.crossings && cfg.crossings.length >= 2);
  if (!list.length) return;

  for (let railIdx = 0; railIdx < list.length; railIdx++) {
    const cfg = list[railIdx];
    const built = buildSingleRailway(track, cfg, railIdx, groundAt, parent, mapName);
    if (built) track.railways.push(built);
  }
  track.railway = track.railways[0] || null;
}

function buildSingleRailway(track, cfg, railIdx, groundAt, parent, mapName = '') {
  if (!cfg || !cfg.crossings || cfg.crossings.length < 2) return null;

  const projPt = (xz) => {
    const n = track.nearest(xz[0], xz[1], 300);
    if (!n) return { x: xz[0], y: 0, z: xz[1], d: 0, i: 0 };
    return {
      x: track.px[n.i],
      y: track.py[n.i],
      z: track.pz[n.i],
      d: n.i * track.ds,
      i: n.i,
    };
  };

  const p0 = projPt(cfg.crossings[0]);
  const p1 = projPt(cfg.crossings[1]);
  const dx = p1.x - p0.x, dz = p1.z - p0.z;
  const dist01 = Math.hypot(dx, dz) || 1;
  const dirX = dx / dist01, dirZ = dz / dist01;
  const normX = -dirZ, normZ = dirX;
  const rotY = Math.atan2(dirX, dirZ);
  const y0 = p0.y;
  const y1 = p1.y;
  const railSlope = (y1 - y0) / dist01;
  const railPitch = Math.atan2(y1 - y0, dist01);
  const railYAt = (t) => y0 + railSlope * t;
  const railY = (y0 + y1) * 0.5;

  // 铁轨往两头延伸到远方天际雾气深处，视野里看不到尽头
  const tMin = -2500;
  const tMax = dist01 + 2500;
  const hw = track.halfW;

  // 在轨道上找到两个横穿点用于铺平交道口
  const crossTs = [0, dist01];
  const crossings = [];
  for (const tC of crossTs) {
    const cx = p0.x + dirX * tC, cz = p0.z + dirZ * tC;
    const s = track.project(cx, railYAt(tC), cz, -1, {});
    crossings.push({
      t: tC,
      x: cx,
      z: cz,
      d: s.d,
      s,
      lamps: [],
      warningActive: false,
      trainBlocking: false,
      etaSec: 99,
      warnCycle: 0,
    });
  }

  const nearRoad = (t) => {
    const x = p0.x + dirX * t, z = p0.z + dirZ * t;
    return !!track.nearest(x, z, hw + 0.5);
  };
  const roadTopAt = (x, z) => {
    const n = track.nearest(x, z, hw + 1.5);
    if (!n) return -1e9;
    const src = n.branch || track;
    const s = src.sample(n.i * src.ds, {});
    const lat = (x - s.x) * s.rx + (z - s.z) * s.rz;
    return s.y + lat * Math.sin(s.bank || 0);
  };

  const railGrp = new THREE.Group();

  // 1. 赛道内：平交道口铺装垫板（贴着路面顶高架设，横跨全路宽接牢两侧道砟）
  const crossTex = railCrossingTex();
  for (const cr of crossings) {
    const s = cr.s;
    const roadAngle = Math.abs(Math.cos(wrapDiff(rotY - s.hd)));
    const crossSpan = clamp((hw * 2 + 1.8) / Math.max(0.32, Math.sin(Math.acos(clamp(roadAngle, 0, 0.99)))), hw * 2 + 1.8, hw * 3.4);
    const apronMat = new THREE.MeshStandardMaterial({
      map: crossTex,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const t2 = crossTex.clone();
    t2.needsUpdate = true;
    t2.repeat.set(Math.max(1, crossSpan / 10), 1);
    apronMat.map = t2;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(crossSpan, 0.08, 4.4), apronMat);
    apron.rotation.y = rotY - Math.PI / 2;
    apron.position.set(cr.x, s.y + 0.06, cr.z);
    apron.receiveShadow = true;
    railGrp.add(apron);
  }

  // 2. 碎石道砟 + 高架桥墩（路外铺设）+ 连续双钢轨（横穿路面全程架设在路面之上绝不穿模被挡）
  const ballastMat = new THREE.MeshStandardMaterial({ map: railBallastTex(), roughness: 0.95 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2eaf4, roughness: 0.22, metalness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xa4aab8, roughness: 0.85 });
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2d, roughness: 0.9 });

  const ballastList = [];
  const viaductList = [];
  const railSegList = [];
  const sleeperTs = [];
  const pillarPts = [];

  for (let tA = tMin; tA < tMax;) {
    const onRoadA = nearRoad(tA) || nearRoad(tA + 2);
    const stepSeg = onRoadA ? 2.0 : 8.0;
    const tB = Math.min(tMax, tA + stepSeg);
    const tMid = (tA + tB) * 0.5;
    const len = tB - tA;
    const mx = p0.x + dirX * tMid, mz = p0.z + dirZ * tMid;
    const ry = railYAt(tMid);
    const onRoad = nearRoad(tMid);

    if (onRoad) {
      railSegList.push({ mx, mz, ry, len, onRoad: true });
    } else {
      const gy = groundAt ? groundAt(mx, mz) : ry;
      const isViaduct = gy < ry - 0.6;
      if (isViaduct) {
        viaductList.push({ mx, mz, y: ry, len });
        if (gy < ry - 1.0 && Math.abs(Math.round(tMid / 8)) % 3 === 0) {
          pillarPts.push({ x: mx, z: mz, gy, h: ry - 0.8 - gy });
        }
      } else {
        ballastList.push({ mx, mz, y: ry, len });
      }
      railSegList.push({ mx, mz, ry, len, onRoad: false });
    }
    tA = tB;
  }

  for (let t = tMin; t <= tMax; t += 2.2) {
    if (!nearRoad(t)) sleeperTs.push(t);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-railPitch, rotY, 0, 'YXZ'));
  const qFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0));
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();

  if (ballastList.length) {
    const bInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.8, 0.45, 1), ballastMat, ballastList.length);
    bInst.frustumCulled = false;
    bInst.receiveShadow = true;
    ballastList.forEach((seg, idx) => {
      pos.set(seg.mx, seg.y - 0.245, seg.mz);
      sc.set(1, 1, seg.len + 0.12);
      bInst.setMatrixAt(idx, m4.compose(pos, q, sc));
    });
    bInst.computeBoundingSphere();
    railGrp.add(bInst);
  }

  if (viaductList.length) {
    const vInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.8, 0.9, 1), concreteMat, viaductList.length);
    vInst.frustumCulled = false;
    vInst.receiveShadow = true;
    vInst.castShadow = true;
    viaductList.forEach((seg, idx) => {
      pos.set(seg.mx, seg.y - 0.47, seg.mz);
      sc.set(1, 1, seg.len + 0.12);
      vInst.setMatrixAt(idx, m4.compose(pos, q, sc));
    });
    vInst.computeBoundingSphere();
    railGrp.add(vInst);
  }

  if (railSegList.length) {
    const rInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.18, 1), steelMat, railSegList.length * 2);
    rInst.frustumCulled = false;
    let ri = 0;
    for (const seg of railSegList) {
      sc.set(1, 1, seg.len + 0.08);
      for (const rSide of [-0.95, 0.95]) {
        const rx = seg.mx + normX * rSide;
        const rz = seg.mz + normZ * rSide;
        const y = seg.onRoad ? Math.max(seg.ry, roadTopAt(rx, rz)) + 0.11 : seg.ry + 0.10;
        pos.set(rx, y, rz);
        rInst.setMatrixAt(ri++, m4.compose(pos, seg.onRoad ? qFlat : q, sc));
      }
    }
    rInst.computeBoundingSphere();
    railGrp.add(rInst);
  }

  if (sleeperTs.length) {
    const slInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.0, 0.1, 0.34), sleeperMat, sleeperTs.length);
    slInst.frustumCulled = false;
    sc.set(1, 1, 1);
    sleeperTs.forEach((t, idx) => {
      pos.set(p0.x + dirX * t, railYAt(t) + 0.01, p0.z + dirZ * t);
      slInst.setMatrixAt(idx, m4.compose(pos, q, sc));
    });
    slInst.computeBoundingSphere();
    slInst.receiveShadow = true;
    railGrp.add(slInst);
  }

  if (pillarPts.length) {
    const colInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1, 2.4), concreteMat, pillarPts.length);
    colInst.frustumCulled = false;
    pillarPts.forEach((p, idx) => {
      pos.set(p.x, p.gy + p.h * 0.5 - 0.4, p.z);
      sc.set(1, p.h + 1.0, 1);
      colInst.setMatrixAt(idx, m4.compose(pos, q, sc));
    });
    colInst.computeBoundingSphere();
    colInst.castShadow = true;
    colInst.receiveShadow = true;
    railGrp.add(colInst);
  }

  // 3. 高铁站建筑（挑一个离赛道不重叠的空旷侧边建大站台 + 候车大厅 + 大看板 + 电子倒计时牌）
  let stT = -64;
  let stSide = 1;
  const candTs = [-66, dist01 * 0.45, dist01 * 0.55, dist01 + 66, -90];
  outer: for (const ct of candTs) {
    for (const cs of [1, -1]) {
      const cx = p0.x + dirX * ct + normX * cs * 10;
      const cz = p0.z + dirZ * ct + normZ * cs * 10;
      if (!track.nearest(cx, cz, hw + 22)) {
        stT = ct;
        stSide = cs;
        break outer;
      }
    }
  }
  const stX = p0.x + dirX * stT + normX * stSide * 7.8;
  const stZ = p0.z + dirZ * stT + normZ * stSide * 7.8;
  const stRailY = railYAt(stT);
  const stBaseY = Math.min(stRailY, groundAt ? groundAt(stX, stZ) : stRailY);

  const stGrp = new THREE.Group();
  stGrp.position.set(stX, stRailY, stZ);
  stGrp.rotation.y = rotY + (stSide < 0 ? Math.PI : 0);

  const platSubMat = new THREE.MeshStandardMaterial({ color: 0x8e95a3, roughness: 0.9 });
  const yellowLineMat = new THREE.MeshStandardMaterial({ color: 0xffcf24, roughness: 0.5 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.35, metalness: 0.25 });
  const accentBlueMat = new THREE.MeshStandardMaterial({ color: 0x12479c, roughness: 0.4, metalness: 0.35 });
  const hallGlassMat = new THREE.MeshStandardMaterial({ color: 0x5ea3dc, roughness: 0.15, metalness: 0.6 });

  const subH = Math.max(2.0, railY - stBaseY + 1.4);
  const subFoundation = new THREE.Mesh(new THREE.BoxGeometry(10.5, subH, 68), platSubMat);
  subFoundation.position.set(0, 1.35 - subH * 0.5, 0);
  subFoundation.receiveShadow = true;
  stGrp.add(subFoundation);

  // 安全黄线（面向铁轨侧 -X）
  const safeLine = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 67.4), yellowLineMat);
  safeLine.position.set(-4.65, 1.37, 0);
  stGrp.add(safeLine);

  // 现代站房候车大厅
  const hall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 8.8, 38), hallGlassMat);
  hall.position.set(3.2, 5.75, 0);
  hall.castShadow = true;
  stGrp.add(hall);

  const hallTrim = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.2, 39.2), accentBlueMat);
  hallTrim.position.set(3.2, 10.4, 0);
  stGrp.add(hallTrim);

  // 大弧形飞翼雨棚顶 + V型钢柱
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.7, 70), canopyMat);
  canopy.position.set(-0.8, 9.6, 0);
  canopy.rotation.z = 0.07;
  canopy.castShadow = true;
  stGrp.add(canopy);

  const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 70.4), accentBlueMat);
  canopyEdge.position.set(-7.5, 9.15, 0);
  stGrp.add(canopyEdge);

  for (let zCol = -26; zCol <= 26; zCol += 13) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 8.4, 8), accentBlueMat);
    col.position.set(-1.6, 5.4, zCol);
    col.castShadow = true;
    stGrp.add(col);
  }

  // 屋顶大看板：“高铁站 · XX站”
  const stName = cfg.stationName || (mapName ? mapName + (railIdx > 0 ? `${railIdx + 1}站` : '站') : '快车总站');
  const signMat = new THREE.MeshBasicMaterial({ map: stationSignTex(stName), toneMapped: false, side: THREE.DoubleSide });
  const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), signMat);
  roofSign.position.set(-2.2, 13.4, 0);
  roofSign.rotation.y = -Math.PI / 2;
  stGrp.add(roofSign);

  const roofSignZ = new THREE.Mesh(new THREE.PlaneGeometry(20, 5), signMat);
  roofSignZ.position.set(0.5, 13.0, -33.5);
  roofSignZ.rotation.y = Math.PI;
  stGrp.add(roofSignZ);

  const roofSignZ2 = new THREE.Mesh(new THREE.PlaneGeometry(20, 5), signMat);
  roofSignZ2.position.set(0.5, 13.0, 33.5);
  stGrp.add(roofSignZ2);

  // 站台实时倒计时电子屏
  const railBoard = createRailBoardTex();
  const boardMat = new THREE.MeshBasicMaterial({ map: railBoard.tex, toneMapped: false, side: THREE.DoubleSide });
  for (const bz of [-18, 18]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.3), boardMat);
    b.position.set(-4.2, 6.2, bz);
    b.rotation.y = -Math.PI / 2;
    stGrp.add(b);
  }

  railGrp.add(stGrp);

  // 4. 两个道口上的高架红灯闪烁警告柱
  const warningLamps = [];
  const postM = new THREE.MeshStandardMaterial({ color: 0xdce2ec, roughness: 0.5, metalness: 0.4 });
  const redBandM = new THREE.MeshStandardMaterial({ color: 0xe52828, roughness: 0.45 });
  const cSignM = new THREE.MeshBasicMaterial({ map: crossingSignTex('小心高铁'), toneMapped: false, side: THREE.DoubleSide });
  for (const cr of crossings) {
    const s = cr.s;
    for (const side of [-1, 1]) {
      const gx = s.x + s.rx * side * (hw + 1.45);
      const gz = s.z + s.rz * side * (hw + 1.45);
      const gy = s.y + side * hw * Math.sin(s.bank);

      const postGrp = new THREE.Group();
      postGrp.position.set(gx, gy, gz);
      postGrp.rotation.y = s.hd;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.4, 10), postM);
      pole.position.y = 3.2;
      pole.castShadow = true;
      postGrp.add(pole);

      for (let b = 0; b < 3; b++) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 10), redBandM);
        band.position.y = 1.2 + b * 1.6;
        postGrp.add(band);
      }

      const board = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.55), cSignM);
      board.position.set(-side * 1.6, 5.9, 0);
      postGrp.add(board);

      const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2a080c, emissive: 0xff1e2d, emissiveIntensity: 0.08 }));
      lampA.position.set(-side * 0.75, 4.75, 0);
      const lampB = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2a080c, emissive: 0xff1e2d, emissiveIntensity: 0.08 }));
      lampB.position.set(-side * 2.15, 4.75, 0);
      postGrp.add(lampA, lampB);
      cr.lamps.push(lampA.material, lampB.material);
      warningLamps.push(lampA.material, lampB.material);

      railGrp.add(postGrp);
    }
  }

  // 5. 比地图还长的超长 84 节高铁列车（横穿一点持续 10+ 秒，在铁轨上跑 30+ 秒）
  const bullet = buildBulletTrain();
  bullet.group.rotation.order = 'YXZ';
  bullet.group.rotation.set(-railPitch, rotY, 0);
  bullet.group.visible = false;
  railGrp.add(bullet.group);

  parent.add(railGrp);

  const period = cfg.period ?? 45;
  const speed = cfg.speed ?? 152;
  const sStart = -1450 - bullet.length * 0.5;
  const sEnd = dist01 + 1450 + bullet.length * 0.5;
  const transitDur = (sEnd - sStart) / speed;
  const leadDelay = cfg.leadDelay ?? (9.5 + railIdx * 12);
  const offset = cfg.offset !== undefined ? cfg.offset : (((period - transitDur - leadDelay) % period) + period) % period;

  return {
    p0,
    p1,
    dirX,
    dirZ,
    normX,
    normZ,
    railY,
    railYAt,
    tMin,
    tMax,
    stationX: stX,
    stationZ: stZ,
    stationT: stT,
    crossMargin: (hw || 11) + 4,
    crossings,
    period,
    offset,
    time: offset,
    speed,
    sStart,
    sEnd,
    transitDur,
    trainGroup: bullet.group,
    trainLen: bullet.length,
    trainHalfLen: bullet.length * 0.5,
    trainHalfW: 1.9,
    trainTopY: railY + 4.35,
    trainActive: false,
    trainCenterT: sStart,
    warningActive: false,
    warningLamps,
    railBoard,
    bellTimer: 0,
    roarPlayedCycle: -1,
    roarPulseT: 0,
  };
}

function wrapDiff(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isRailwayBlocked(track, x, z, r) {
  const rails = track?.railways?.length ? track.railways : track?.railway ? [track.railway] : [];
  for (const rail of rails) {
    const dx = x - rail.p0.x, dz = z - rail.p0.z;
    const along = dx * rail.dirX + dz * rail.dirZ;
    const perp = Math.abs(dx * rail.normX + dz * rail.normZ);
    if (along >= rail.tMin - 20 && along <= rail.tMax + 20 && perp < 7.2 + r) return true;
    if (Math.hypot(x - rail.stationX, z - rail.stationZ) < 42 + r) return true;
  }
  return false;
}

// ---------- 大肚皮牛牛（守望Q版坐在地上超可爱气球娃娃，攻击肚子爆喷两个随机道具并哭泣） ----------
const _cowTmpVec = new THREE.Vector3();
const _pomWorldPos = new THREE.Vector3();
const _pomParentQuat = new THREE.Quaternion();
const _pomAlignQuat = new THREE.Quaternion();
const _pomTwistQuat = new THREE.Quaternion();
const _pomTargetUp = new THREE.Vector3();
const _pomWorldUp = new THREE.Vector3(0, 1, 0);

function buildPomRibbonGeo(stripCount, radius, groupMask) {
  const pos = [];
  const idx = [];
  const segs = 6;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const alt = new THREE.Vector3(1, 0, 0);
  const tangA = new THREE.Vector3();
  const tangB = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const halfW = 0.125;
  let vBase = 0;

  for (let i = 0; i < stripCount; i++) {
    if ((i & 1) !== groupMask) continue;
    const y = 1 - (i / (stripCount - 1)) * 2;
    const rRing = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    dir.set(Math.cos(theta) * rRing, y, Math.sin(theta) * rRing).normalize();
    tangA.crossVectors(dir, Math.abs(dir.y) > 0.9 ? alt : up).normalize();
    tangB.crossVectors(dir, tangA).normalize();
    // 保持毛线条横向宽面为主、微幅错落卷度，确保下垂后从各视角都能看清蓬松粗毛线
    const spin = ((i * 1.37) % 1 - 0.5) * 0.72;
    const cosS = Math.cos(spin), sinS = Math.sin(spin);
    const rx = tangA.x * cosS + tangB.x * sinS;
    const ry = tangA.y * cosS + tangB.y * sinS;
    const rz = tangA.z * cosS + tangB.z * sinS;

    const radXZ = Math.hypot(dir.x, dir.z) || 0.001;
    const outX = dir.x / radXZ;
    const outZ = dir.z / radXZ;
    const curl = ((i % 3) - 1) * 0.24;
    const stripLen = radius * (0.94 + ((i * 7) % 5) * 0.065);
    const sagAmp = radius * (0.62 + (1 - Math.abs(dir.y)) * 0.44 + (dir.y > 0 ? 0.18 : 0.12));
    const flareOut = radius * (dir.y > 0.42 ? 0.36 : 0.16);

    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const dist = 0.16 + f * stripLen;
      const gravDrop = sagAmp * Math.pow(f, 1.85);
      const outPush = flareOut * Math.sin(f * Math.PI * 0.65);
      const wave = Math.sin(f * Math.PI * 2.1 + i * 1.7) * 0.068 * f;
      const bend = f * f * curl;
      const w = halfW * (0.72 + (1 - Math.abs(f - 0.48)) * 0.65) * (1 - f * 0.28);
      pt.set(
        dir.x * dist + outX * outPush + tangA.x * wave + tangB.x * bend,
        dir.y * dist - gravDrop + tangB.y * (bend * 0.35),
        dir.z * dist + outZ * outPush + tangA.z * wave + tangB.z * bend,
      );
      pos.push(
        pt.x - rx * w, pt.y - ry * w, pt.z - rz * w,
        pt.x + rx * w, pt.y + ry * w, pt.z + rz * w,
      );
    }
    for (let s = 0; s < segs; s++) {
      const a = vBase + s * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    vBase += (segs + 1) * 2;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildBalloonCows(track, theme, groundAt, parent) {
  track.balloonCows = [];
  if (!theme.balloonCows || !theme.balloonCows.length) return;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: cowBodyTex(),
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const headMat = new THREE.MeshPhysicalMaterial({
    map: cowHeadTex(),
    roughness: 0.32,
    metalness: 0.02,
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
  });
  const whiteVinyl = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });
  const seamCreamMat = new THREE.MeshStandardMaterial({ color: 0xf0e0ca, roughness: 0.5 });
  const cocoaMat = new THREE.MeshPhysicalMaterial({
    color: 0x332422,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.45,
  });
  const earPinkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffbfd3,
    roughness: 0.38,
    clearcoat: 0.4,
  });
  const valvePinkMat = new THREE.MeshPhysicalMaterial({
    color: 0xffa6c2,
    roughness: 0.2,
    transparent: true,
    opacity: 0.82,
    clearcoat: 0.85,
  });
  const hornMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe08a,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.65,
  });
  const hornRingMat = new THREE.MeshStandardMaterial({ color: 0xe8b954, roughness: 0.42 });
  const snoutHappyMat = new THREE.MeshPhysicalMaterial({
    map: cowSnoutTex(false),
    roughness: 0.32,
    clearcoat: 0.52,
  });
  const snoutCryMat = new THREE.MeshPhysicalMaterial({
    map: cowSnoutTex(true),
    roughness: 0.32,
    clearcoat: 0.52,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: cowEyeTex(),
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    emissive: 0x16121a,
    emissiveIntensity: 0.3,
  });
  const collarRedMat = new THREE.MeshStandardMaterial({ color: 0xe83b4d, roughness: 0.45, metalness: 0.08 });
  const bellGoldMat = new THREE.MeshStandardMaterial({ color: 0xffd245, roughness: 0.22, metalness: 0.85 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.78 });
  const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x4b83d8, roughness: 0.72 });
  const pomOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff8c1a,
    emissive: 0xff5500,
    emissiveIntensity: 0.24,
    roughness: 0.44,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const pomGoldWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cf,
    emissive: 0xffcc44,
    emissiveIntensity: 0.18,
    roughness: 0.44,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const pomCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d2ff,
    emissive: 0x0088ee,
    emissiveIntensity: 0.24,
    roughness: 0.44,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const pomPearlMat = new THREE.MeshStandardMaterial({
    color: 0xf2fbff,
    emissive: 0x8ae8ff,
    emissiveIntensity: 0.18,
    roughness: 0.44,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const batonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.3 });
  const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x2d1e20 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x9aa2b0, roughness: 0.85 });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x141824,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const tearMat = new THREE.MeshBasicMaterial({
    color: 0x62e6ff,
    transparent: true,
    opacity: 0.88,
    toneMapped: false,
  });

  // 共享几何体
  const bodyProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(1.95, 0.04),
    new THREE.Vector2(2.38, 0.42),
    new THREE.Vector2(2.42, 1.08),
    new THREE.Vector2(2.24, 1.82),
    new THREE.Vector2(1.88, 2.52),
    new THREE.Vector2(1.42, 3.12),
    new THREE.Vector2(0.92, 3.45),
    new THREE.Vector2(0.01, 3.55),
  ];
  const pearBodyGeo = new THREE.LatheGeometry(bodyProfile, 34, Math.PI, Math.PI * 2);

  const legProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.72, 0.14),
    new THREE.Vector2(0.84, 0.65),
    new THREE.Vector2(0.78, 1.25),
    new THREE.Vector2(0.58, 1.75),
    new THREE.Vector2(0.01, 1.92),
  ];
  const chubbyLimbGeo = new THREE.LatheGeometry(legProfile, 22);
  chubbyLimbGeo.rotateX(Math.PI / 2);

  // 经典梯形喇叭奶牛金铃铛（LatheGeometry 铃身）
  const bellProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.24, 0.02),
    new THREE.Vector2(0.32, -0.22),
    new THREE.Vector2(0.46, -0.58),
    new THREE.Vector2(0.54, -0.66),
    new THREE.Vector2(0.45, -0.68),
    new THREE.Vector2(0.36, -0.56),
  ];
  const cowbellGeo = new THREE.LatheGeometry(bellProfile, 22);

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.3, 0.44, 0.04),
    new THREE.Vector3(0.14, 0.88, 0.08),
  ]);
  const hornTubeGeo = new THREE.TubeGeometry(hornCurve, 14, 0.25, 12, false);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 0.25, -0.58),
    new THREE.Vector3(0.36, 0.85, -0.94),
    new THREE.Vector3(0.16, 1.26, -0.78),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 14, 0.12, 10, false);

  // 上眼睫毛柔和弯弧
  const lashCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.14, 0.02),
    new THREE.Vector3(0.0, 0.34, 0.13),
    new THREE.Vector3(0.34, 0.16, 0.02),
  ]);
  const lashGeo = new THREE.TubeGeometry(lashCurve, 12, 0.045, 8, false);

  // 啦啦队蓬松下垂毛线舞蹈花球双层几何（画大一圈，每手88条自然垂坠毛线条，仅2次合并绘制）
  const pomGeoA = buildPomRibbonGeo(88, 1.15, 0);
  const pomGeoB = buildPomRibbonGeo(88, 1.15, 1);

  const cowScale = 1.48;
  const s = {};
  const hw = track.halfW;

  for (let idx = 0; idx < theme.balloonCows.length; idx++) {
    const cfg = theme.balloonCows[idx];
    const d = cfg.at ? track.dAt(cfg.at[0], cfg.at[1]) : cfg.f * track.length;
    const side = cfg.side ? Math.sign(cfg.side) : 1;
    track.sample(d, s);

    // 精确留足围栏外侧安全距离（hw+0.6 以外再退 5.15m），确保脚丫/大肚皮/花球全程零穿模围栏
    const latBase = side * (hw + 5.75);
    const bx = s.x + s.rx * latBase;
    const bz = s.z + s.rz * latBase;
    const wallY = s.y + side * hw * Math.sin(s.bank);
    const gY = groundAt ? groundAt(bx, bz) : wallY;
    const anchorY = Math.min(wallY, gY);
    const bodyBaseY = Math.max(wallY - 0.16, gY);

    const root = new THREE.Group();
    root.position.set(bx, bodyBaseY, bz);
    root.rotation.y = Math.atan2(-side * s.rx, -side * s.rz); // +Z 朝向赛道护栏

    // 若高架路边离地面有落差，底下用大圆石墩接稳地面不悬空
    const gapH = bodyBaseY - anchorY;
    if (gapH > 0.18) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.35, gapH + 0.5, 26), pierMat);
      pier.position.y = -gapH * 0.5;
      pier.receiveShadow = true;
      pier.castShadow = true;
      root.add(pier);
    }

    // 底部软阴影垫
    const groundShadow = new THREE.Mesh(new THREE.CircleGeometry(4.25, 28), shadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.set(0, 0.03, 0.25);
    root.add(groundShadow);

    // 等比例放大到 ~10.2m 超大气球娃娃总容器
    const cowVis = new THREE.Group();
    cowVis.scale.setScalar(cowScale);
    root.add(cowVis);

    // 平地上增加两根充气气球后侧防风固定拉绳与压脚蓝沙袋（贴地真实庆典气球细节）
    if (gapH <= 0.18) {
      for (const gs of [-1, 1]) {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.54), sandbagMat);
        bag.position.set(gs * 2.85, 0.14, -2.55);
        bag.rotation.y = gs * 0.45;
        bag.castShadow = true;
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 8), bellGoldMat);
        stake.position.set(gs * 3.05, 0.18, -2.72);
        const ropeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(gs * 1.92, 0.92, -1.25),
          new THREE.Vector3(gs * 2.42, 0.52, -1.92),
          new THREE.Vector3(gs * 2.85, 0.22, -2.52),
        ]);
        const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 10, 0.035, 6, false), ropeMat);
        cowVis.add(bag, stake, rope);
      }
    }

    // 坐地大肚皮躯干组（仅躯干+手脚做体积守恒挤压，脑袋不变形）
    const bellyGrp = new THREE.Group();
    cowVis.add(bellyGrp);

    const bodyMesh = new THREE.Mesh(pearBodyGeo, bodyMat);
    bodyMesh.scale.set(1.08, 1.0, 1.04);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bellyGrp.add(bodyMesh);

    // 充气热合腰缝压边线 + 后臀透明充气阀门嘴
    const waistSeam = new THREE.Mesh(new THREE.TorusGeometry(2.33, 0.045, 8, 36), seamCreamMat);
    waistSeam.rotation.x = Math.PI / 2;
    waistSeam.position.y = 1.45;
    waistSeam.scale.set(1.08, 1.04, 1);
    bellyGrp.add(waistSeam);

    const airValve = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 12), valvePinkMat);
    airValve.position.set(1.42, 0.72, -1.78);
    airValve.rotation.set(-0.55, 0, -0.62);
    bellyGrp.add(airValve);

    // 正前肚皮打击判定锚点（映射真实世界坐标）
    const navel = new THREE.Object3D();
    navel.position.set(0, 1.5, 2.48);
    bellyGrp.add(navel);

    // 坐在地上的八字伸腿 + 大腿根折痕圈 + 分瓣偶蹄圆脚丫 + 粉肉垫
    for (const ls of [-1, 1]) {
      const legGrp = new THREE.Group();
      legGrp.position.set(ls * 1.18, 0.66, 0.85);
      legGrp.rotation.y = ls * 0.44;
      const limb = new THREE.Mesh(chubbyLimbGeo, whiteVinyl);
      limb.castShadow = true;
      limb.receiveShadow = true;
      const cuffSeam = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 8, 22), seamCreamMat);
      cuffSeam.position.set(0, 0, 0.25);

      const hoofGrp = new THREE.Group();
      hoofGrp.position.set(0, -0.02, 1.78);
      for (const ts of [-0.24, 0.24]) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), cocoaMat);
        toe.scale.set(0.84, 0.94, 0.65);
        toe.position.set(ts, 0, 0);
        toe.castShadow = true;
        hoofGrp.add(toe);
      }
      const pawPad = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), earPinkMat);
      pawPad.scale.set(1.25, 0.95, 0.34);
      pawPad.position.set(0, -0.1, 0.34);
      legGrp.add(limb, cuffSeam, hoofGrp, pawPad);
      bellyGrp.add(legGrp);
    }

    // 背后翘起的小尾巴 + 毛绒尾巴尖
    const tailGrp = new THREE.Group();
    tailGrp.position.set(0, 0.68, -2.05);
    const tailStem = new THREE.Mesh(tailGeo, whiteVinyl);
    tailStem.castShadow = true;
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), cocoaMat);
    tailTip.scale.set(1.0, 1.28, 1.0);
    tailTip.position.set(0.16, 1.32, -0.76);
    tailGrp.add(tailStem, tailTip);
    bellyGrp.add(tailGrp);

    // 上半身挂件随动组（随躯干挤压高度上下弹动，保持大脑袋与花球不变形）
    const upperRig = new THREE.Group();
    upperRig.position.set(0, 3.15, 0);
    cowVis.add(upperRig);

    // 红色软布颈圈 + 金线装饰边 + D型铜环 + 立体喇叭金铃铛与铃舌
    const collarGrp = new THREE.Group();
    collarGrp.position.set(0, -0.05, 0.1);
    upperRig.add(collarGrp);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.22, 12, 28), collarRedMat);
    strap.rotation.x = Math.PI / 2;
    strap.scale.set(1.08, 1.0, 1.0);
    const strapTrimTop = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 8, 28), bellGoldMat);
    strapTrimTop.rotation.x = Math.PI / 2;
    strapTrimTop.position.y = 0.17;
    strapTrimTop.scale.set(1.08, 1.0, 1);
    const dRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16), bellGoldMat);
    dRing.position.set(0, -0.1, 1.58);
    collarGrp.add(strap, strapTrimTop, dRing);

    const bellPivot = new THREE.Group();
    bellPivot.position.set(0, -0.15, 1.56);
    const bellShell = new THREE.Mesh(cowbellGeo, bellGoldMat);
    bellShell.castShadow = true;
    const bellHole = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), eyeDarkMat);
    bellHole.position.y = -0.46;
    const bellClapper = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bellGoldMat);
    bellClapper.position.y = -0.68;
    bellPivot.add(bellShell, bellHole, bellClapper);
    collarGrp.add(bellPivot);

    // 胖嘟嘟左右小短手（往外往斜前方舒展举起，绝不穿模身子与脑袋）+ 啦啦队大号垂坠毛线舞蹈花球
    const armAxisUp = new THREE.Vector3(0, 1, 0);
    const makeArm = (armSide) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(armSide * 1.52, -0.15, 0.26);

      const armVec = new THREE.Vector3(armSide * 1.78, 0.16, 0.56);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.96, 10, 14), whiteVinyl);
      arm.position.copy(armVec).multiplyScalar(0.5);
      arm.quaternion.setFromUnitVectors(armAxisUp, armVec.clone().normalize());
      arm.castShadow = true;

      const handHoof = new THREE.Mesh(new THREE.SphereGeometry(0.47, 14, 12), cocoaMat);
      handHoof.scale.set(1.0, 0.92, 1.0);
      handHoof.position.set(armSide * 1.82, 0.16, 0.58);
      handHoof.castShadow = true;

      // 啦啦队花球握柄（紧接小蹄子伸向花球核心）与双色88条重力垂坠毛线球
      const batonVec = new THREE.Vector3(armSide * 0.56, 0.06, 0.20);
      const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10), batonMat);
      baton.position.set(armSide * 2.10, 0.19, 0.68);
      baton.quaternion.setFromUnitVectors(armAxisUp, batonVec.normalize());

      const pomGrp = new THREE.Group();
      pomGrp.position.set(armSide * 2.38, 0.22, 0.78);

      const pomHead = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), armSide < 0 ? pomOrangeMat : pomCyanMat);
      const layerA = new THREE.Mesh(pomGeoA, armSide < 0 ? pomOrangeMat : pomCyanMat);
      const layerB = new THREE.Mesh(pomGeoB, armSide < 0 ? pomGoldWhiteMat : pomPearlMat);
      layerA.castShadow = true;
      pomHead.add(core, layerA, layerB);
      pomGrp.add(pomHead);

      armPivot.add(arm, handHoof, baton, pomGrp);
      upperRig.add(armPivot);
      return {
        armPivot,
        pomGrp,
        pomHead,
        pomState: {
          init: false,
          prevPos: new THREE.Vector3(),
          prevVel: new THREE.Vector3(),
          lag: new THREE.Vector3(),
          lagV: new THREE.Vector3(),
        },
      };
    };
    const leftArmObj = makeArm(-1);
    const rightArmObj = makeArm(1);

    // 守望超萌无嘴巴Q版大头
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.52, 0.22);
    upperRig.add(headGrp);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(1.94, 32, 24, -Math.PI / 2, Math.PI * 2, 0, Math.PI), headMat);
    skull.scale.set(1.18, 0.98, 1.06);
    skull.castShadow = true;
    skull.receiveShadow = true;
    headGrp.add(skull);

    // 头顶双撮俏皮小呆毛
    const curlA = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), whiteVinyl);
    curlA.scale.set(0.82, 1.48, 0.85);
    curlA.position.set(0.14, 1.98, 0.28);
    curlA.rotation.z = -0.36;
    const curlB = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), whiteVinyl);
    curlB.scale.set(0.78, 1.35, 0.82);
    curlB.position.set(-0.18, 1.92, 0.34);
    curlB.rotation.z = 0.32;
    headGrp.add(curlA, curlB);

    // 圆滚滚金黄奶酪小牛角（带角根环圈） + 软软大垂耳 + 左耳可爱金色牛耳标扣
    for (const hs of [-1, 1]) {
      const hornPivot = new THREE.Group();
      hornPivot.position.set(hs * 1.02, 1.48, 0.08);
      hornPivot.rotation.y = hs > 0 ? 0 : Math.PI;
      hornPivot.rotation.z = -0.18;
      const horn = new THREE.Mesh(hornTubeGeo, hornMat);
      horn.castShadow = true;
      const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16), hornRingMat);
      hornRing.rotation.x = Math.PI / 2;
      hornRing.position.y = 0.08;
      const hornTip = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), hornMat);
      hornTip.position.set(0.14, 0.88, 0.08);
      hornPivot.add(horn, hornRing, hornTip);
      headGrp.add(hornPivot);

      const earPivot = new THREE.Group();
      earPivot.position.set(hs * 2.08, 0.56, 0.02);
      earPivot.rotation.z = hs * 0.42;
      earPivot.rotation.y = hs * -0.22;
      const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 12), hs < 0 ? cocoaMat : whiteVinyl);
      earOuter.scale.set(1.38, 0.56, 0.34);
      earOuter.position.set(hs * 0.48, -0.1, 0);
      earOuter.castShadow = true;
      const earInner = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), earPinkMat);
      earInner.scale.set(1.22, 0.42, 0.22);
      earInner.position.set(hs * 0.48, -0.12, 0.14);
      earPivot.add(earOuter, earInner);

      if (hs < 0) {
        const earTag = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 16), bellGoldMat);
        earTag.rotation.x = Math.PI / 2;
        earTag.position.set(-0.34, -0.32, 0.18);
        earPivot.add(earTag);
      }
      headGrp.add(earPivot);
    }

    // 饱满软嫩奶油粉鼻吻部（彻底不要嘴巴，保留哭笑切换腮红粉晕）
    const snout = new THREE.Mesh(new THREE.SphereGeometry(1.08, 26, 20, -Math.PI / 2, Math.PI * 2, 0, Math.PI), snoutHappyMat);
    snout.scale.set(1.32, 0.76, 0.82);
    snout.position.set(0, -0.52, 1.32);
    snout.castShadow = true;
    headGrp.add(snout);

    // 豆豆小眉毛（开心上扬 / 哭泣八字下垂）
    const brows = [];
    for (const bs of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 6, 10), cocoaMat);
      brow.position.set(bs * 0.84, 0.72, 1.78);
      brow.rotation.y = bs * 0.34;
      brow.rotation.z = bs * -1.42;
      headGrp.add(brow);
      brows.push({ mesh: brow, side: bs });
    }

    // 开心水灵灵双星光大眼 + 上眼睫毛弧线
    const happyEyeGrp = new THREE.Group();
    for (const es of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1.0, 22, 18, -Math.PI / 2, Math.PI * 2, 0, Math.PI), eyeMat);
      eye.scale.set(0.38, 0.44, 0.22);
      eye.position.set(es * 0.84, 0.16, 1.88);
      eye.rotation.y = es * 0.34;
      eye.rotation.x = -0.06;

      const lash = new THREE.Mesh(lashGeo, cocoaMat);
      lash.position.set(es * 0.84, 0.35, 1.88);
      lash.rotation.y = es * 0.34;
      lash.rotation.x = -0.18;
      happyEyeGrp.add(eye, lash);
    }
    headGrp.add(happyEyeGrp);

    // 哭哭委屈 > < 挤眼 + 水汪汪蓝眼眶 + 双侧爆哭喷泉泪滴
    const cryEyeGrp = new THREE.Group();
    cryEyeGrp.visible = false;
    const tearDrops = [];
    for (const es of [-1, 1]) {
      const ex = es * 0.84;
      const chevron = new THREE.Group();
      chevron.position.set(ex, 0.22, 1.98);
      chevron.rotation.y = es * 0.34;
      const barTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.44, 6, 10), eyeDarkMat);
      barTop.position.set(0, 0.11, 0);
      barTop.rotation.z = es * 1.18;
      const barBot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.44, 6, 10), eyeDarkMat);
      barBot.position.set(0, -0.11, 0);
      barBot.rotation.z = es * -1.18;
      const tearPool = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), tearMat);
      tearPool.scale.set(1.4, 0.58, 0.45);
      tearPool.position.set(es * 0.06, -0.22, -0.02);
      chevron.add(barTop, barBot, tearPool);
      cryEyeGrp.add(chevron);

      for (let tIdx = 0; tIdx < 6; tIdx++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.2 + (tIdx % 3) * 0.055, 8, 8), tearMat);
        cryEyeGrp.add(drop);
        tearDrops.push({ mesh: drop, side: es, phase: tIdx / 6 });
      }
    }
    headGrp.add(cryEyeGrp);

    parent.add(root);

    root.updateMatrixWorld(true);
    const bellyWorld = new THREE.Vector3();
    navel.getWorldPosition(bellyWorld);

    track.balloonCows.push({
      idx,
      d,
      side,
      x: bx,
      z: bz,
      bellyX: bellyWorld.x,
      bellyY: bellyWorld.y,
      bellyZ: bellyWorld.z,
      root,
      cowVis,
      bellyGrp,
      upperRig,
      headGrp,
      bellPivot,
      tailGrp,
      armL: leftArmObj.armPivot,
      armR: rightArmObj.armPivot,
      pomL: leftArmObj.pomGrp,
      pomR: rightArmObj.pomGrp,
      pomHeadL: leftArmObj.pomHead,
      pomHeadR: rightArmObj.pomHead,
      pomStateL: leftArmObj.pomState,
      pomStateR: rightArmObj.pomState,
      brows,
      snout,
      snoutHappyMat,
      snoutCryMat,
      happyEyeGrp,
      cryEyeGrp,
      tearDrops,
      navel,
      cryT: 0,
      squashT: 0,
      hitCd: 0,
      reinflateT: 0,
    });
  }
}

export function triggerBalloonCowHit(cow) {
  cow.squashT = 1.0;
  cow.cryT = 8.5;
  cow.hitCd = 12.0;
  cow.reinflateT = 0;
  cow.navel.getWorldPosition(_cowTmpVec);
  cow.bellyX = _cowTmpVec.x;
  cow.bellyY = _cowTmpVec.y;
  cow.bellyZ = _cowTmpVec.z;
}

function updatePomGravity(pomGrp, pomHead, st, dt, time, seed, crying) {
  pomGrp.getWorldPosition(_pomWorldPos);
  if (!st.init) {
    st.prevPos.copy(_pomWorldPos);
    st.prevVel.set(0, 0, 0);
    st.lag.set(0, 0, 0);
    st.lagV.set(0, 0, 0);
    st.init = true;
  }
  const step = Math.max(0.001, Math.min(dt, 0.033));
  const invDt = 1 / step;
  const vx = Math.max(-35, Math.min(35, (_pomWorldPos.x - st.prevPos.x) * invDt));
  const vy = Math.max(-35, Math.min(35, (_pomWorldPos.y - st.prevPos.y) * invDt));
  const vz = Math.max(-35, Math.min(35, (_pomWorldPos.z - st.prevPos.z) * invDt));
  const ax = Math.max(-140, Math.min(140, (vx - st.prevVel.x) * invDt));
  const ay = Math.max(-140, Math.min(140, (vy - st.prevVel.y) * invDt));
  const az = Math.max(-140, Math.min(140, (vz - st.prevVel.z) * invDt));
  st.prevPos.copy(_pomWorldPos);
  st.prevVel.set(vx, vy, vz);

  // 弹簧摆模型：手腕高速甩动时毛线滞后甩飞并受重力往下拽回
  st.lagV.x += (-34 * st.lag.x - 6.0 * st.lagV.x - ax * 0.024 - vx * 0.08) * step;
  st.lagV.y += (-38 * st.lag.y - 6.6 * st.lagV.y - ay * 0.026 - vy * 0.09) * step;
  st.lagV.z += (-34 * st.lag.z - 6.0 * st.lagV.z - az * 0.024 - vz * 0.08) * step;
  st.lag.addScaledVector(st.lagV, step);
  if (st.lag.lengthSq() > 0.72) st.lag.setLength(0.85);

  _pomTargetUp.set(st.lag.x, 1.0, st.lag.z).normalize();
  pomGrp.getWorldQuaternion(_pomParentQuat);
  _pomAlignQuat.setFromUnitVectors(_pomWorldUp, _pomTargetUp);
  const jiggleYaw = crying ? Math.sin(time * 24 + seed) * 0.14 : Math.sin(time * 5.4 + seed) * 0.24;
  _pomTwistQuat.setFromAxisAngle(_pomWorldUp, jiggleYaw);
  _pomAlignQuat.multiply(_pomTwistQuat);
  pomHead.quaternion.copy(_pomParentQuat).invert().multiply(_pomAlignQuat);

  const stretchY = Math.max(0.8, Math.min(1.26, 1 + st.lag.y * 0.26));
  const flareXZ = Math.max(0.88, Math.min(1.24, 1 - st.lag.y * 0.16 + Math.hypot(st.lag.x, st.lag.z) * 0.12));
  pomHead.scale.set(flareXZ, stretchY, flareXZ);
}

export function updateBalloonCows(track, dt, time) {
  const cows = track?.balloonCows;
  if (!cows || !cows.length) return;
  for (const cow of cows) {
    const prevCd = cow.hitCd;
    if (cow.hitCd > 0) {
      cow.hitCd = Math.max(0, cow.hitCd - dt);
      if (prevCd > 0 && cow.hitCd <= 0) cow.reinflateT = 0.75;
    }
    if (cow.reinflateT > 0) cow.reinflateT = Math.max(0, cow.reinflateT - dt);
    if (cow.squashT > 0) cow.squashT = Math.max(0, cow.squashT - dt * 1.18);
    if (cow.cryT > 0) cow.cryT = Math.max(0, cow.cryT - dt);

    const crying = cow.cryT > 0;
    const cooling = cow.hitCd > 0;
    cow.happyEyeGrp.visible = !crying;
    cow.cryEyeGrp.visible = crying;
    const wantSnoutMat = crying ? cow.snoutCryMat : cow.snoutHappyMat;
    if (cow.snout.material !== wantSnoutMat) cow.snout.material = wantSnoutMat;

    for (const br of cow.brows) {
      br.mesh.rotation.z = crying ? br.side * 1.25 : cooling ? br.side * 0.45 : br.side * -1.42;
      br.mesh.position.y = crying ? 0.66 : cooling ? 0.69 : 0.72;
    }

    // 底部坐稳地面：被踢爆后在12秒冷却期内微微瘪气泄气，冷却完回弹鼓起再重新应援
    const deflateAmt = cooling ? 0.12 * Math.min(1, cow.hitCd / 2.5) : 0;
    const reinflatePop = cow.reinflateT > 0 ? Math.sin((1 - cow.reinflateT / 0.75) * Math.PI * 2.5) * (cow.reinflateT / 0.75) * 0.12 : 0;
    let bodySy = 1.0 - deflateAmt + reinflatePop;
    let bodySxz = 1.0 - deflateAmt * 0.65 - reinflatePop * 0.45;
    if (cow.squashT > 0) {
      const wobble = Math.sin((1 - cow.squashT) * 24) * cow.squashT;
      bodySy = Math.max(0.64, bodySy - cow.squashT * 0.24 + wobble * 0.2);
      bodySxz = bodySxz + Math.max(0, 1 - bodySy) * 0.34;
      cow.bellyGrp.scale.set(bodySxz, bodySy, bodySxz);
      cow.upperRig.rotation.x = -cow.squashT * 0.16 + wobble * 0.1;
      cow.bellPivot.rotation.z = wobble * 0.95;
      cow.bellPivot.rotation.x = -cow.squashT * 0.65;
    } else {
      const breathe = Math.sin(time * (cooling ? 6.5 : 2.8) + cow.idx) * (cooling ? 0.036 : 0.025);
      bodySy += breathe;
      bodySxz -= breathe * 0.5;
      cow.bellyGrp.scale.set(bodySxz, bodySy, bodySxz);
      cow.upperRig.rotation.x = 0;
      cow.bellPivot.rotation.z = reinflatePop * 2.4 + Math.sin(time * 3.5 + cow.idx) * (cooling ? 0.05 : 0.12);
      cow.bellPivot.rotation.x = 0.08;
    }
    cow.upperRig.position.y = 3.15 * bodySy;

    if (crying) {
      const sob = Math.sin(time * 22 + cow.idx);
      cow.upperRig.rotation.z = Math.sin(time * 12 + cow.idx) * 0.06;
      cow.headGrp.rotation.x = -0.14 + sob * 0.08;
      cow.headGrp.rotation.y = Math.sin(time * 9 + cow.idx) * 0.16;
      cow.headGrp.rotation.z = 0;
      cow.armL.rotation.set(-0.34, 0.16, 0.16 + sob * 0.12);
      cow.armR.rotation.set(-0.34, -0.16, -0.16 - sob * 0.12);
      cow.tailGrp.rotation.y = sob * 0.22;
      for (const td of cow.tearDrops) {
        const u = (td.phase + time * 1.9) % 1;
        td.mesh.position.set(
          td.side * (0.88 + u * 2.3),
          0.16 + Math.sin(u * Math.PI * 0.78) * 0.58 - u * u * 2.45,
          1.98 + u * 1.15,
        );
        const sc = (1 - u * 0.55) * (0.85 + Math.sin(u * 12) * 0.18);
        td.mesh.scale.set(sc, sc * 1.3, sc);
      }
    } else if (cooling) {
      // 刚哭完还在补气冷却中：双手稍稍放低、轻轻喘气歇息（全程保持外展不穿模）
      const pant = Math.sin(time * 6.5 + cow.idx);
      cow.upperRig.rotation.z = pant * 0.03;
      cow.headGrp.rotation.x = -0.08 + pant * 0.04;
      cow.headGrp.rotation.y = Math.sin(time * 2.1 + cow.idx) * 0.1;
      cow.headGrp.rotation.z = 0;
      cow.armL.rotation.set(-0.20, 0.10, 0.08 - pant * 0.05);
      cow.armR.rotation.set(-0.20, -0.10, -0.08 + pant * 0.05);
      cow.tailGrp.rotation.y = pant * 0.12;
    } else {
      // 开心跟着节拍高高举起两只小手和啦啦队花球，踩着拍子一左一右有节奏地向上顶举应援
      const beat = time * 5.2 + cow.idx * 1.1;
      const pumpL = Math.pow(0.5 + 0.5 * Math.sin(beat), 1.55);
      const pumpR = Math.pow(0.5 + 0.5 * Math.sin(beat + Math.PI * 0.85), 1.55);
      const sway = Math.sin(beat * 0.5);
      cow.upperRig.rotation.z = sway * 0.055;
      cow.headGrp.rotation.x = -0.05 + Math.sin(beat * 2) * 0.045;
      cow.headGrp.rotation.y = sway * 0.16;
      cow.headGrp.rotation.z = -sway * 0.07;
      cow.armL.rotation.set(-0.24 - pumpL * 0.24, 0.10, -(0.14 + pumpL * 0.32));
      cow.armR.rotation.set(-0.24 - pumpR * 0.24, -0.10, 0.14 + pumpR * 0.32);
      cow.tailGrp.rotation.y = Math.sin(time * 6.5 + cow.idx) * 0.38;
    }

    cow.cowVis.updateMatrixWorld(true);
    updatePomGravity(cow.pomL, cow.pomHeadL, cow.pomStateL, dt, time, cow.idx * 1.7, crying);
    updatePomGravity(cow.pomR, cow.pomHeadR, cow.pomStateR, dt, time, cow.idx * 1.7 + 2.3, crying);
  }
}

export function isBalloonCowBlocked(track, x, z, r) {
  const cows = track?.balloonCows;
  if (!cows || !cows.length) return false;
  for (const cow of cows) {
    if (Math.hypot(x - cow.x, z - cow.z) < 6.6 + r) return true;
  }
  return false;
}

// ---------- 高速公路入口收费站与出口匝道（纯装饰外接路网，强化高速回环真实感） ----------
function highwayRampRoadTex() {
  return cachedTex('hwRampRoadTex', () => {
    const W = 256, H = 256;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#383d46';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2400; i++) {
      const s = 48 + Math.floor(Math.random() * 26);
      g.fillStyle = `rgb(${s},${s + 2},${s + 6})`;
      g.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    }
    // 两侧白色边缘标线与中央虚线
    g.fillStyle = '#f1f5f9';
    g.fillRect(10, 0, 8, H);
    g.fillRect(W - 18, 0, 8, H);
    g.fillStyle = '#ffd23a';
    for (let y = 0; y < H; y += 64) {
      g.fillRect(W * 0.5 - 4, y + 8, 8, 36);
    }
    return finishTex(c, { repeat: true });
  });
}

function gantryExitSignTex(title, sub) {
  return cachedTex(`hwExitGantry-${title}-${sub}`, () => {
    const W = 512, H = 192;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#0e5b2c';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 10;
    g.strokeRect(10, 10, W - 20, H - 20);
    g.fillStyle = '#ffffff';
    g.font = 'bold 42px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(sub, W / 2, 58);
    g.fillStyle = '#ffe566';
    g.font = '900 72px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(title, W / 2, 130);
    return finishTex(c);
  });
}

function tollPlazaHeaderTex(title) {
  return cachedTex(`hwTollHeader-${title}`, () => {
    const W = 1024, H = 192;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = '#12468a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#0c7c42';
    g.fillRect(14, 14, W - 28, H - 28);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 8;
    g.strokeRect(18, 18, W - 36, H - 36);
    g.fillStyle = '#ffffff';
    g.font = '900 94px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(title, W / 2, H / 2 + 2);
    return finishTex(c);
  });
}

function tollLaneTagTex(label, auto) {
  return cachedTex(`hwTollLane-${label}`, () => {
    const W = 256, H = 96;
    const [c, g] = mkCanvas(W, H);
    g.fillStyle = auto ? '#0f766e' : '#b45309';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#ffffff';
    g.font = 'bold 40px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, W / 2, H / 2);
    return finishTex(c);
  });
}

export function buildHighwayRamps(track, theme, groundAt, parent) {
  const cfgs = theme?.highwayRamps;
  if (!cfgs || !cfgs.length) return;
  if (!track.decorPaths) track.decorPaths = [];

  const roadTex = highwayRampRoadTex();
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.06 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.45, metalness: 0.35 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const redBarrierMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
  const whiteBarrierMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.55 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.15 });
  const roofTrimMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45 });
  const greenLampMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2 });
  const boothGlassMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.18, metalness: 0.55 });

  const s = {};
  const hw = track.halfW;
  for (const cfg of cfgs) {
    const d = cfg.at ? track.dAt(cfg.at[0], cfg.at[1]) : (cfg.f || 0) * track.length;
    track.sample(d, s);
    const isEntry = cfg.kind === 'entry';
    const side = cfg.side ?? -1;
    const len = cfg.length ?? 145;
    const flowSign = isEntry ? -1 : 1;

    const dirX = s.tx * flowSign;
    const dirZ = s.tz * flowSign;
    const outX = s.rx * side;
    const outZ = s.rz * side;

    // 起始中心线外推至主路护栏外沿（hw + 0.75 + 5.2 = hw + 5.95 m），保证匝道内边线绝对不穿入主路护栏与车道
    const baseRw = 5.0;
    const safeOffset = hw + 0.78 + baseRw;
    const startX = s.x + outX * safeOffset;
    const startZ = s.z + outZ * safeOffset;
    const startY = s.y + side * hw * Math.sin(s.bank) - 0.04;

    const segs = 26;
    const centerPts = [];
    const halfWidths = [];
    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const forward = u * len;
      const outward = Math.pow(u, 1.32) * (len * 0.62) + u * 8.0;
      const wx = startX + dirX * forward + outX * outward;
      const wz = startZ + dirZ * forward + outZ * outward;
      const gy = groundAt ? groundAt(wx, wz) : startY;
      const wy = Math.max(startY * (1 - u) + (gy + 0.24) * u, gy + 0.22);
      const flare = cfg.tollPlaza ? (u > 0.52 ? ((u - 0.52) / 0.48) * 14.8 : 0) : 0;
      const rw = baseRw + flare;
      centerPts.push({ x: wx, y: wy, z: wz });
      halfWidths.push(rw);
    }

    const pos = [], uv = [], idx = [];
    const skPos = [], skIdx = [];
    for (let k = 0; k <= segs; k++) {
      const p = centerPts[k];
      const prev = centerPts[Math.max(0, k - 1)];
      const next = centerPts[Math.min(segs, k + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      const rx = -tz / tl, rz = tx / tl;
      const rw = halfWidths[k];

      const lx = p.x - rx * rw, lz = p.z - rz * rw;
      const rxP = p.x + rx * rw, rzP = p.z + rz * rw;
      pos.push(lx, p.y, lz, rxP, p.y, rzP);
      uv.push(0, k * 0.55, 1, k * 0.55);

      const bY = p.y - 2.6;
      skPos.push(lx, p.y, lz, lx, bY, lz, rxP, p.y, rzP, rxP, bY, rzP);
    }
    for (let k = 0; k < segs; k++) {
      const a = k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      const sa = k * 4, sb = (k + 1) * 4;
      skIdx.push(sa, sb, sa + 1, sb, sb + 1, sa + 1);
      skIdx.push(sa + 2, sa + 3, sb + 2, sa + 3, sb + 3, sb + 2);
    }

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    rGeo.setIndex(idx);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, roadMat);
    rMesh.receiveShadow = true;
    parent.add(rMesh);

    const skGeo = new THREE.BufferGeometry();
    skGeo.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
    skGeo.setIndex(skIdx);
    skGeo.computeVertexNormals();
    parent.add(new THREE.Mesh(skGeo, skirtMat));

    // 主路护栏外侧整齐封口：放置红白封闭水马阵与防撞桶，明确表示外接匝道不开放驶入
    const pMouth = centerPts[1];
    const pPrevM = centerPts[0];
    const pNextM = centerPts[2];
    const mouthHd = Math.atan2(pNextM.x - pPrevM.x, pNextM.z - pPrevM.z);
    const barCnt = 5;
    const blockGrp = new THREE.Group();
    blockGrp.position.set(pMouth.x, pMouth.y, pMouth.z);
    blockGrp.rotation.y = mouthHd;
    for (let bi = 0; bi < barCnt; bi++) {
      const bx = (bi - (barCnt - 1) * 0.5) * 2.05;
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 1.08, 0.88),
        bi % 2 === 0 ? redBarrierMat : whiteBarrierMat,
      );
      block.position.set(bx, 0.54, 0);
      block.castShadow = true;
      blockGrp.add(block);
    }
    parent.add(blockGrp);

    for (let b = 0; b < 3; b++) {
      const frac = 0.08 + b * 0.04;
      const p = centerPts[Math.min(segs, Math.round(frac * segs))];
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1.15, 12), b % 2 ? darkMat : yellowMat);
      barrel.position.set(p.x - outX * 1.4, p.y + 0.58, p.z - outZ * 1.4);
      barrel.castShadow = true;
      parent.add(barrel);
    }

    // 匝道双侧简化护栏立柱杆
    for (const rSide of [-1, 1]) {
      const rPos = [], rIdx = [];
      for (let k = 0; k <= segs; k++) {
        const p = centerPts[k];
        const prev = centerPts[Math.max(0, k - 1)];
        const next = centerPts[Math.min(segs, k + 1)];
        const tl = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
        const rx = -(next.z - prev.z) / tl;
        const rz = (next.x - prev.x) / tl;
        const lat = rSide * (halfWidths[k] + 0.15);
        rPos.push(p.x + rx * lat, p.y + 0.35, p.z + rz * lat);
        rPos.push(p.x + rx * lat, p.y + 1.05, p.z + rz * lat);
      }
      for (let k = 0; k < segs; k++) {
        const a = k * 2;
        rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const gWall = new THREE.BufferGeometry();
      gWall.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      gWall.setIndex(rIdx);
      gWall.computeVertexNormals();
      const mWall = new THREE.Mesh(gWall, railMat);
      mWall.material.side = THREE.DoubleSide;
      parent.add(mWall);
    }

    // 匝道上方高速绿色指示龙门架
    const gIdx = Math.round(segs * 0.42);
    const gp = centerPts[gIdx];
    const gPrev = centerPts[gIdx - 1];
    const gNext = centerPts[gIdx + 1];
    const gHd = Math.atan2(gNext.x - gPrev.x, gNext.z - gPrev.z);
    const gantry = new THREE.Group();
    gantry.position.set(gp.x, gp.y, gp.z);
    gantry.rotation.y = gHd;
    const gHalf = halfWidths[gIdx] + 1.2;
    for (const sx of [-gHalf, gHalf]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.8, 8), steelMat);
      leg.position.set(sx, 4.4, 0);
      leg.castShadow = true;
      gantry.add(leg);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(gHalf * 2 + 1.2, 0.68, 0.68), steelMat);
    beam.position.set(0, 8.6, 0);
    gantry.add(beam);

    const signLabel = cfg.sign || (isEntry ? '高速入口' : '封闭出口');
    const signSub = isEntry ? '高速入口收费匝道' : '外接封闭匝道';
    const signMat = new THREE.MeshBasicMaterial({ map: gantryExitSignTex(signLabel, signSub), toneMapped: false, side: THREE.DoubleSide });
    const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 4.3), signMat);
    signBoard.position.set(0, 9.2, 0.42);
    const signBack = signBoard.clone();
    signBack.position.z = -0.42;
    signBack.rotation.y = Math.PI;
    gantry.add(signBoard, signBack);
    parent.add(gantry);

    // 若为入口六车道收费广场，在外端建完整收费站雨棚与岛台
    if (cfg.tollPlaza) {
      const pEnd = centerPts[segs];
      const pPrev = centerPts[segs - 2];
      const plazaHd = Math.atan2(pEnd.x - pPrev.x, pEnd.z - pPrev.z);
      const plazaGrp = new THREE.Group();
      plazaGrp.position.set(pEnd.x, pEnd.y, pEnd.z);
      plazaGrp.rotation.y = plazaHd;

      const plazaW = 42;
      const apron = new THREE.Mesh(new THREE.BoxGeometry(plazaW, 0.5, 22), darkMat);
      apron.position.y = -0.22;
      apron.receiveShadow = true;
      plazaGrp.add(apron);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(plazaW + 3, 2.2, 13.5), canopyMat);
      canopy.position.set(0, 7.6, 0);
      canopy.castShadow = true;
      plazaGrp.add(canopy);
      const roofEdge = new THREE.Mesh(new THREE.BoxGeometry(plazaW + 3.4, 1.3, 13.9), roofTrimMat);
      roofEdge.position.set(0, 8.5, 0);
      plazaGrp.add(roofEdge);

      const hdrMat = new THREE.MeshBasicMaterial({ map: tollPlazaHeaderTex(cfg.sign || '高速收费站'), toneMapped: false, side: THREE.DoubleSide });
      for (const sz of [-7.05, 7.05]) {
        const hdr = new THREE.Mesh(new THREE.PlaneGeometry(24, 3.8), hdrMat);
        hdr.position.set(0, 10.8, sz);
        if (sz < 0) hdr.rotation.y = Math.PI;
        plazaGrp.add(hdr);
      }

      // 6条收费通道分道岛与收费亭 + 纯中文通道顶牌（严禁任何英文缩写）
      const islandXs = [-16.5, -10, -3.5, 3.5, 10, 16.5];
      for (let i = 0; i < islandXs.length; i++) {
        const ix = islandXs[i];
        const island = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 11.5), yellowMat);
        island.position.set(ix, 0.22, 0);
        plazaGrp.add(island);
        const booth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.7, 3.4), canopyMat);
        booth.position.set(ix, 1.75, 0);
        booth.castShadow = true;
        plazaGrp.add(booth);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.0, 2.4), boothGlassMat);
        glass.position.set(ix, 2.25, 0);
        plazaGrp.add(glass);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.4, 8), steelMat);
        col.position.set(ix, 4.8, 0);
        plazaGrp.add(col);
      }
      const laneCenters = [-13.25, -6.75, 0, 6.75, 13.25];
      for (let l = 0; l < laneCenters.length; l++) {
        const lx = laneCenters[l];
        const autoLane = l < 2;
        const laneMat = new THREE.MeshBasicMaterial({
          map: tollLaneTagTex(autoLane ? '不停车通道' : '人工收费', autoLane),
          toneMapped: false,
          side: THREE.DoubleSide,
        });
        for (const sz of [-6.9, 6.9]) {
          const lTag = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.65), laneMat);
          lTag.position.set(lx, 6.7, sz);
          if (sz < 0) lTag.rotation.y = Math.PI;
          plazaGrp.add(lTag);
        }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), greenLampMat);
        lamp.position.set(lx, 5.5, 5.2);
        plazaGrp.add(lamp);
      }
      parent.add(plazaGrp);
    }

    // 记录外接匝道点集与占地半径，供小地图描边与植被避让使用
    track.decorPaths.push({
      kind: cfg.kind,
      tollPlaza: !!cfg.tollPlaza,
      r: cfg.tollPlaza ? 24 : 11,
      pts: centerPts.map((p) => [p.x, p.z]),
    });
  }
}
