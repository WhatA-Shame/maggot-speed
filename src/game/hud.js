import { formatTime } from './util.js';
import { ITEM_INFO } from './itemRegistry.js';

export { ITEM_INFO };
const $ = (id) => document.getElementById(id);

export class HUD {
  constructor() {
    this.el = $('hud');
    this.rank = $('rank');
    this.lap = $('lap');
    this.time = $('time');
    this.best = $('best');
    this.spd = $('spd');
    this.rk = $('rk');
    this.rkof = $('rkof');
    this.gaugeFill = $('gaugefill');
    this.gauge = $('gauge');
    this.n2o = [$('n2o0'), $('n2o1')];
    this.msgs = $('msgs');
    this.cd = $('countdown');
    this.warnEl = $('warn');
    this.finalEl = $('finalcount');
    this.vig = $('vignette');
    this.wantedGlow = $('wantedglow');
    this.hit = $('hitflash');
    this.items = $('items');
    this.slots = [$('slot0'), $('slot1')];
    this.keys = $('keys');
    this.songtip = $('songtip');
    this.mm = $('mm');
    this.mmx = this.mm.getContext('2d');
    this.sp = $('sp');
    this.spx = this.sp.getContext('2d');
    this.fx = $('fx');
    this.fxx = this.fx.getContext('2d');
    this.filthEl = $('filth');
    this.filthX = this.filthEl ? this.filthEl.getContext('2d') : null;
    this.filths = [];
    this.filthHadInk = false;
    this._filthAcc = 0;
    this._filthDirty = false;
    this.dungHaze = 0;
    this.lines = [];
    this.cache = {};
    this._spKmh = -1;
    this._spBoost = null;
    this.setupSpeedoBase();
    this.resizeFx();
    window.addEventListener('resize', () => this.resizeFx());
  }

  setupSpeedoBase() {
    const W = this.sp.width, c = W / 2, R = W * 0.4;
    const off = document.createElement('canvas');
    off.width = off.height = W;
    const g = off.getContext('2d');
    const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
    g.lineCap = 'round';
    g.lineWidth = 26;
    g.strokeStyle = 'rgba(8,20,50,.7)';
    g.beginPath();
    g.arc(c, c, R, a0, a0 + sweep);
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.font = 'italic 900 20px Arial Black, Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let k = 0; k <= 10; k++) {
      const a = a0 + (sweep * k) / 10;
      const r1 = R - 26, r2 = R - (k % 2 ? 34 : 42);
      g.beginPath();
      g.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      g.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
      g.stroke();
      if (k % 2 === 0) g.fillText(String(k * 30), c + Math.cos(a) * (R - 62), c + Math.sin(a) * (R - 62));
    }
    this.spBase = off;
  }

  resizeFx() {
    const r = Math.min(window.devicePixelRatio || 1, 1.5);
    this.fx.width = Math.floor(window.innerWidth * r);
    this.fx.height = Math.floor(window.innerHeight * r);
    if (this.filthEl) {
      // 屏幕污渍不需要高分屏全像素重绘，降分辨率大幅减轻每帧光栅化与上传开销
      const sf = Math.min(0.55, 860 / Math.max(1, window.innerWidth));
      this.filthEl.width = Math.max(320, Math.floor(window.innerWidth * sf));
      this.filthEl.height = Math.max(180, Math.floor(window.innerHeight * sf));
      this._filthDirty = true;
    }
  }

  show(v) { this.el.classList.toggle('hidden', !v); if (!v) { this.clearFx(); this.clearFilth(); this.setWanted(false); } }

  setWanted(on) {
    if (!this.wantedGlow) return;
    const b = !!on;
    if (this.cache.wanted === b) return;
    this.cache.wanted = b;
    this.wantedGlow.classList.toggle('on', b);
  }

  set(key, el, val, prop = 'textContent') {
    if (this.cache[key] === val) return;
    this.cache[key] = val;
    el[prop] = val;
  }

  setItemMode(on, showBoth = false) {
    this.items.classList.toggle('hidden', !on && !showBoth);
    $('gaugebox').classList.toggle('hidden', on && !showBoth);
    this.cache = {};
  }

  setupMinimap(track) {
    const W = this.mm.width, pad = 26;
    const b = track.bounds;
    let minX = b.minX, maxX = b.maxX, minZ = b.minZ, maxZ = b.maxZ;
    if (Array.isArray(track.decorPaths)) {
      for (const dp of track.decorPaths) {
        if (!dp.pts) continue;
        for (const p of dp.pts) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minZ) minZ = p[1];
          if (p[1] > maxZ) maxZ = p[1];
        }
      }
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const sc = (W - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
    this.mmT = (x, z) => [W / 2 + (x - cx) * sc, W / 2 + (z - cz) * sc];
    const off = document.createElement('canvas');
    off.width = off.height = W;
    const g = off.getContext('2d');
    const path = () => {
      g.beginPath();
      for (let i = 0; i <= track.N; i += 2) {
        const k = i % track.N;
        const [x, y] = this.mmT(track.px[k], track.pz[k]);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    g.lineJoin = 'round';
    // 高速进出口装饰匝道（灰线）
    if (Array.isArray(track.decorPaths) && track.decorPaths.length) {
      g.save();
      g.strokeStyle = 'rgba(155,165,180,0.48)';
      g.lineWidth = 5;
      for (const dp of track.decorPaths) {
        if (!dp.pts || dp.pts.length < 2) continue;
        g.beginPath();
        for (let i = 0; i < dp.pts.length; i++) {
          const [x, y] = this.mmT(dp.pts[i][0], dp.pts[i][1]);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
      g.restore();
    }
    if (track.isTube) {
      const steps = 180;
      const pts = [];
      const spTmp = {};
      for (let i = 0; i < steps; i++) {
        const d = (i / steps) * track.length;
        track.sample(d, spTmp);
        const hp = Math.max(3.0, Math.min(14.5, track.tubeRadiusAt(d) * sc * 0.56));
        const [cxp, cyp] = this.mmT(spTmp.x, spTmp.z);
        pts.push([cxp, cyp, hp, spTmp.rx, spTmp.rz]);
      }
      for (let pass = 0; pass < 2; pass++) {
        const pad = pass === 0 ? 2.8 : 0;
        g.fillStyle = pass === 0 ? 'rgba(28, 5, 11, 0.85)' : 'rgba(214, 102, 128, 0.92)';
        for (let i = 0; i < steps; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % steps];
          const wa = a[2] + pad;
          const wb = b[2] + pad;
          g.beginPath();
          g.moveTo(a[0] - a[3] * wa, a[1] - a[4] * wa);
          g.lineTo(b[0] - b[3] * wb, b[1] - b[4] * wb);
          g.lineTo(b[0] + b[3] * wb, b[1] + b[4] * wb);
          g.lineTo(a[0] + a[3] * wa, a[1] + a[4] * wa);
          g.closePath();
          g.fill();
        }
      }
      g.strokeStyle = 'rgba(255, 238, 152, 0.9)';
      g.lineWidth = 2.2;
      path();
      g.stroke();
      if (track.ironPipe) {
        const d0 = (track.ironPipe.fromF ?? 0.986) * track.length;
        const d1 = (track.ironPipe.toF ?? 0.066) * track.length;
        const span = d1 >= d0 ? (d1 - d0) : (track.length - d0 + d1);
        g.save();
        g.beginPath();
        let st = false;
        for (let dd = 0; dd <= span; dd += 5) {
          const sp = track.sample(d0 + dd, {});
          const [x, y] = this.mmT(sp.x, sp.z);
          if (!st) { g.moveTo(x, y); st = true; } else g.lineTo(x, y);
        }
        g.strokeStyle = '#9bb8d6';
        g.lineWidth = 10;
        g.stroke();
        g.strokeStyle = '#ffe568';
        g.lineWidth = 2;
        g.stroke();
        g.restore();
      }
    } else {
      g.strokeStyle = 'rgba(0,0,0,.55)';
      g.lineWidth = 16;
      path();
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.92)';
      g.lineWidth = 9;
      path();
      g.stroke();
    }
    // 岔路口与漂移窄幅近道（超级通道在 drawMinimap 中按实时开关状态重绘）
    if (Array.isArray(track.branches) && track.branches.length) {
      for (const br of track.branches) {
        if (br.type === 'super') continue;
        const isShort = br.type === 'shortcut';
        g.save();
        g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.lineWidth = isShort ? 9 : 11;
        g.beginPath();
        for (let i = 0; i < br.N; i += 2) {
          const [x, y] = this.mmT(br.px[i], br.pz[i]);
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
        g.strokeStyle = isShort ? 'rgba(255,168,38,0.95)' : 'rgba(220,244,255,0.9)';
        g.lineWidth = isShort ? 5 : 6;
        if (isShort) g.setLineDash([7, 5]);
        g.stroke();
        g.restore();
      }
    }
    // 高架段着色
    g.strokeStyle = 'rgba(39,199,255,.9)';
    g.lineWidth = 5;
    for (let i = 0; i < track.N; i++) {
      if (!track.bridge[i]) continue;
      const [x1, y1] = this.mmT(track.px[i], track.pz[i]);
      const j = (i + 1) % track.N;
      const [x2, y2] = this.mmT(track.px[j], track.pz[j]);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    const s = track.sample(0, {});
    const [sx, sy] = this.mmT(s.x, s.z);
    g.save();
    g.translate(sx, sy);
    g.rotate(-s.hd + Math.PI / 2);
    g.fillStyle = '#111';
    g.fillRect(-3, -12, 6, 24);
    g.fillStyle = '#fff';
    for (let k = 0; k < 4; k++) g.fillRect(k % 2 ? 0 : -3, -12 + k * 6, 3, 6);
    g.restore();
    this.mmBase = off;
    this.mmTrack = track;
  }

  drawMinimap(racers, player) {
    const g = this.mmx, W = this.mm.width;
    g.clearRect(0, 0, W, W);
    if (this.mmBase) g.drawImage(this.mmBase, 0, 0);
    // 超级通道实时状态图层（开启为青金色，最后一圈入口关闭后改为暗红虚线并在入口画封锁杠）
    const branches = this.mmTrack?.branches;
    if (Array.isArray(branches) && branches.length) {
      for (const br of branches) {
        if (br.type !== 'super') continue;
        g.save();
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(0,0,0,0.55)';
        g.lineWidth = 12;
        g.beginPath();
        for (let i = 0; i < br.N; i += 2) {
          const [bx, by] = this.mmT(br.px[i], br.pz[i]);
          if (i === 0) g.moveTo(bx, by);
          else g.lineTo(bx, by);
        }
        g.stroke();
        g.strokeStyle = br.entryClosed ? 'rgba(255,75,92,0.75)' : 'rgba(0,245,212,0.96)';
        g.lineWidth = 6.5;
        if (br.entryClosed) g.setLineDash([8, 6]);
        g.stroke();
        if (br.entryClosed) {
          const [ex, ey] = this.mmT(br.px[0], br.pz[0]);
          g.setLineDash([]);
          g.strokeStyle = '#ff2a3c';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(ex - 7, ey - 7);
          g.lineTo(ex + 7, ey + 7);
          g.moveTo(ex + 7, ey - 7);
          g.lineTo(ex - 7, ey + 7);
          g.stroke();
        }
        g.restore();
      }
    }
    // 必经关键点位实时状态（只高亮本圈需要踩的活点：外环金菱形、末圈瀑布亮青菱形，踩过变绿圆，踩齐闪绿圈）
    const kps = this.mmTrack?.keyPoints;
    if (Array.isArray(kps) && kps.length) {
      const hits = player?.keyPointsHit;
      const actives = player?.keyPointsActive;
      const reqTotal = player?.keyPointsRequired || kps.length;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
      for (let i = 0; i < kps.length; i++) {
        if (actives && !actives[i]) continue;
        const kp = kps[i];
        const [kx, ky] = this.mmT(kp.x, kp.z);
        const done = !!(hits && hits[i]);
        const isFinalPt = kp.phase === 'final';
        g.save();
        g.translate(kx, ky);
        if (done) {
          g.fillStyle = '#28ff8c';
          g.strokeStyle = '#093822';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(0, 0, 9.5, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        } else {
          g.strokeStyle = isFinalPt
            ? `rgba(46, 242, 255, ${0.48 + pulse * 0.48})`
            : `rgba(255, 206, 46, ${0.42 + pulse * 0.48})`;
          g.lineWidth = 3.2;
          g.beginPath();
          g.arc(0, 0, 12 + pulse * 4.5, 0, Math.PI * 2);
          g.stroke();
          g.fillStyle = isFinalPt ? '#2ef2ff' : '#ffc820';
          g.strokeStyle = isFinalPt ? '#062c38' : '#2d1800';
          g.lineWidth = 2.8;
          g.beginPath();
          g.moveTo(0, -11.5);
          g.lineTo(11.5, 0);
          g.lineTo(0, 11.5);
          g.lineTo(-11.5, 0);
          g.closePath();
          g.fill();
          g.stroke();
        }
        g.restore();
      }
      if ((player?.keyPointsCount || 0) >= reqTotal) {
        const s0 = this.mmTrack.sample(0, {});
        const [fx, fy] = this.mmT(s0.x, s0.z);
        g.save();
        g.strokeStyle = `rgba(40, 255, 140, ${0.55 + pulse * 0.45})`;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(fx, fy, 15 + pulse * 5, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    }
    for (const r of racers) {
      if (r === player || r.isKidneyGuard) continue;
      const [x, y] = this.mmT(r.x, r.z);
      g.fillStyle = '#' + r.model.userData.skin.body.toString(16).padStart(6, '0');
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    const [x, y] = this.mmT(player.x, player.z);
    g.save();
    g.translate(x, y);
    g.rotate(-player.h);
    g.fillStyle = '#ffd23a';
    g.strokeStyle = '#000';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 16);
    g.lineTo(11, -11);
    g.lineTo(0, -5);
    g.lineTo(-11, -11);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  drawSpeedo(kmh, boost) {
    const kRound = Math.round(kmh);
    const bFlag = !!boost;
    if (this._spKmh === kRound && this._spBoost === bFlag) return;
    this._spKmh = kRound;
    this._spBoost = bFlag;
    const g = this.spx, W = this.sp.width, c = W / 2, R = W * 0.4;
    g.clearRect(0, 0, W, W);
    if (this.spBase) g.drawImage(this.spBase, 0, 0);
    const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5, maxK = 300;
    const f = Math.min(1, kmh / maxK);
    if (f <= 0.002) return;
    g.lineCap = 'round';
    // 软发光底层弧替代高耗 CPU shadowBlur
    g.strokeStyle = bFlag ? 'rgba(39,199,255,0.28)' : 'rgba(255,138,0,0.28)';
    g.lineWidth = 28;
    g.beginPath();
    g.arc(c, c, R, a0, a0 + sweep * f);
    g.stroke();
    const grd = g.createLinearGradient(0, W, W, 0);
    if (bFlag) { grd.addColorStop(0, '#27c7ff'); grd.addColorStop(1, '#ffffff'); }
    else { grd.addColorStop(0, '#27c7ff'); grd.addColorStop(0.6, '#ffd23a'); grd.addColorStop(1, '#ff5a1f'); }
    g.strokeStyle = grd;
    g.lineWidth = 18;
    g.beginPath();
    g.arc(c, c, R, a0, a0 + sweep * f);
    g.stroke();
  }

  update(st) {
    this.set('lap', this.lap, st.lap);
    this.set('time', this.time, formatTime(st.time));
    this.set('best', this.best, '最佳单圈 ' + formatTime(st.best));
    this.set('spd', this.spd, String(Math.round(st.kmh)));
    this.set('rk', this.rk, String(st.rank));
    this.set('rkof', this.rkof, '/' + st.total);
    const gw = Math.round(st.gauge * 100);
    this.set('gauge', this.gaugeFill.style, gw + '%', 'width');
    this.gauge.classList.toggle('full', st.gauge >= 0.999);
    for (let k = 0; k < 2; k++) this.n2o[k].classList.toggle('on', st.nitro > k);
    const rows = st.standings.map((r, i) => `<div class="row${r.me ? ' me' : ''}${r.fin ? ' fin' : ''}"><span class="p">${i + 1}</span><span class="dot" style="background:${r.color}"></span><span class="n">${r.name}</span></div>`).join('');
    this.set('rows', this.rank, rows, 'innerHTML');
    if (st.items) {
      for (let k = 0; k < 2; k++) {
        const it = st.items[k];
        const html = it ? `${ITEM_INFO[it].icon}<small>${ITEM_INFO[it].name}</small>` : '';
        this.set('slot' + k, this.slots[k], html, 'innerHTML');
      }
    }
    this.vig.style.opacity = st.nitroOn ? 1 : st.smallOn ? 0.8 : 0;
    this.vig.classList.toggle('small', !st.nitroOn && st.smallOn);
  }

  message(text, color = '#27c7ff', small = false) {
    const d = document.createElement('div');
    d.className = 'msg' + (small ? ' sm' : '');
    d.style.setProperty('--c', color);
    d.textContent = text;
    this.msgs.appendChild(d);
    while (this.msgs.children.length > 3) this.msgs.firstChild.remove();
    setTimeout(() => d.remove(), 1150);
  }

  countdown(t) {
    this.cd.innerHTML = t ? `<span>${t}</span>` : '';
  }

  warn(text) {
    if (this.cache.warn === text) return;
    this.cache.warn = text;
    this.warnEl.classList.toggle('hidden', !text);
    if (text) this.warnEl.textContent = text;
  }

  finalCount(text) {
    if (this.cache.fc === text) return;
    this.cache.fc = text;
    this.finalEl.classList.toggle('hidden', !text);
    if (text) this.finalEl.textContent = text;
  }

  flash() {
    this.hit.style.transition = 'none';
    this.hit.style.opacity = 1;
    requestAnimationFrame(() => {
      this.hit.style.transition = 'opacity .5s';
      this.hit.style.opacity = 0;
    });
  }

  song(name) {
    this.songtip.textContent = '♪ ' + name;
    this.songtip.classList.add('show');
    clearTimeout(this.songT);
    this.songT = setTimeout(() => this.songtip.classList.remove('show'), 2200);
  }

  toggleKeys() { this.keys.classList.toggle('hidden'); }

  clearFx() { this.fxx.clearRect(0, 0, this.fx.width, this.fx.height); this.lines.length = 0; }

  clearFilth() {
    this.filths.length = 0;
    this.dungHaze = 0;
    if (this.filthX && this.filthEl && this.filthHadInk) {
      this.filthX.clearRect(0, 0, this.filthEl.width, this.filthEl.height);
      this.filthHadInk = false;
    }
  }

  addFilth(strength = 1.0, kind = 'fresh') {
    const isFresh = kind === 'fresh';
    const isBlood = kind === 'blood';
    const isAcid = kind === 'acid';
    const isPus = kind === 'pus';
    const isSlime = kind === 'slime';
    const count = isPus ? 11 : isFresh ? 10 : isBlood ? 7 : isSlime ? 6 : isAcid ? 5 : 4;
    const baseLife = isFresh ? 3.8 : isPus ? 3.4 : isAcid ? 2.5 : isSlime ? 2.5 : isBlood ? 2.4 : 2.3;
    const maxS = Math.min(this.filths.length + count, 24);
    while (this.filths.length >= maxS) this.filths.shift();
    this._filthDirty = true;

    for (let i = 0; i < count; i++) {
      let cx, cy;
      if (isFresh || isPus) {
        // 新鲜便便 / 脓疱爆浆：大面积糊在屏幕中央与四周，强遮挡视线
        cx = 0.14 + Math.random() * 0.72;
        cy = 0.12 + Math.random() * 0.74;
      } else if (isBlood) {
        // 碾压爆浆血液：飞溅铺散开来
        const edge = i % 3 === 0;
        cx = edge ? (Math.random() < 0.5 ? 0.10 + Math.random() * 0.24 : 0.66 + Math.random() * 0.24) : 0.20 + Math.random() * 0.60;
        cy = 0.14 + Math.random() * 0.70;
      } else {
        // 小幅污秽阻隔（陈年便便 / 绿酸液）：偏边缘和零散小块
        const edge = i % 2 === 0;
        cx = edge ? (Math.random() < 0.5 ? 0.12 + Math.random() * 0.22 : 0.66 + Math.random() * 0.22) : 0.26 + Math.random() * 0.48;
        cy = 0.15 + Math.random() * 0.68;
      }
      const rNorm = isPus
        ? (0.055 + Math.random() * 0.072) * Math.max(0.75, Math.min(1.3, strength))
        : isFresh
          ? (0.065 + Math.random() * 0.085) * Math.max(0.7, strength)
          : isBlood
            ? (0.042 + Math.random() * 0.046) * Math.max(0.75, Math.min(1.2, strength))
            : (0.030 + Math.random() * 0.036) * Math.max(0.65, Math.min(1.15, strength));
      const lobes = [];
      const nLobes = isPus || isFresh ? 7 : isBlood ? 6 : 5;
      for (let k = 0; k < nLobes; k++) {
        lobes.push({
          a: (k / nLobes) * Math.PI * 2 + (Math.random() - 0.5) * 0.4,
          d: 0.35 + Math.random() * 0.55,
          r: 0.32 + Math.random() * 0.42,
        });
      }
      const drips = [];
      const nDrips = isPus || isFresh ? 2 + (Math.random() < 0.6 ? 1 : 0) : isBlood ? 1 + (Math.random() < 0.65 ? 1 : 0) : (Math.random() < 0.55 ? 1 : 0);
      for (let k = 0; k < nDrips; k++) {
        drips.push({
          ox: (Math.random() - 0.5) * 0.9,
          len: (isPus || isFresh ? 1.35 : isBlood ? 1.15 : 0.85) + Math.random() * (isPus || isFresh ? 1.7 : 1.2),
          w: 0.11 + Math.random() * 0.10,
        });
      }
      const veins = [];
      if (isPus) {
        const nVeins = 2 + (i % 2);
        for (let k = 0; k < nVeins; k++) {
          const va = Math.random() * Math.PI * 2;
          const vlen = 0.65 + Math.random() * 0.75;
          veins.push({
            x1: Math.cos(va) * 0.25,
            y1: Math.sin(va) * 0.25,
            cx: Math.cos(va + 0.35) * vlen * 0.65,
            cy: Math.sin(va + 0.35) * vlen * 0.65,
            x2: Math.cos(va - 0.22) * vlen,
            y2: Math.sin(va - 0.22) * vlen,
            col: i % 2 === 0 ? 'rgba(155, 10, 22, 0.82)' : 'rgba(215, 22, 34, 0.78)',
          });
        }
      }
      let pal, hiCol;
      if (isPus) {
        const isRedBlob = i % 5 === 1 || i % 5 === 3;
        if (isRedBlob) {
          pal = ['#dc2626', '#991b1b', '#b91c1c'][i % 3];
          hiCol = 'rgba(255,120,120,0.48)';
        } else {
          pal = ['#facc15', '#eab308', '#ca8a04'][i % 3];
          hiCol = 'rgba(255,248,180,0.58)';
        }
      } else if (isFresh) {
        pal = ['#7c4610', '#995c16', '#66380a'][i % 3];
        hiCol = 'rgba(224,162,72,0.45)';
      } else if (isBlood) {
        pal = ['#b80d18', '#dc1926', '#8a060e'][i % 3];
        hiCol = 'rgba(255,92,98,0.48)';
      } else if (isAcid) {
        pal = ['#44c412', '#62e820', '#2e960e'][i % 3];
        hiCol = 'rgba(182,255,112,0.45)';
      } else if (isSlime) {
        pal = ['#f472b6', '#bef264', '#f9a8d4'][i % 3];
        hiCol = 'rgba(255,240,248,0.52)';
      } else {
        pal = ['#5e4d38', '#4f402d', '#6e5e47'][i % 3];
        hiCol = 'rgba(135,120,96,0.32)';
      }
      this.filths.push({
        cx, cy, rNorm, lobes, drips, veins, pal, hiCol,
        age: 0,
        maxLife: baseLife * (0.88 + Math.random() * 0.24),
        rot: Math.random() * Math.PI * 2,
        dripOff: 0,
      });
    }
  }

  updateFilth(dt, clearMult = 1.0, inDungBall = false) {
    if (!this.filthX || !this.filthEl) return;
    const g = this.filthX;
    const W = this.filthEl.width, H = this.filthEl.height;
    const prevHaze = this.dungHaze;
    this.dungHaze = inDungBall ? Math.min(1, this.dungHaze + dt * 8) : Math.max(0, this.dungHaze - dt * 4);
    if (!this.filths.length && this.dungHaze <= 0.005) {
      if (this.filthHadInk) {
        g.clearRect(0, 0, W, H);
        this.filthHadInk = false;
        this._filthAcc = 0;
        this._filthDirty = false;
      }
      return;
    }

    let anyWipe = false;
    for (let i = this.filths.length - 1; i >= 0; i--) {
      const f = this.filths[i];
      f.age += dt * clearMult;
      if (f.age >= f.maxLife) {
        this.filths.splice(i, 1);
        this._filthDirty = true;
        continue;
      }
      if (f.age / f.maxLife > 0.35) anyWipe = true;
      f.dripOff = Math.min(0.14, f.dripOff + dt * 0.025);
    }

    if (!this.filths.length && this.dungHaze <= 0.005) {
      if (this.filthHadInk) {
        g.clearRect(0, 0, W, H);
        this.filthHadInk = false;
      }
      return;
    }

    // 限制在约 20Hz 重绘（刚溅上或雾度剧变时立刻刷新），视觉顺滑且 CPU/合成器开销降 20 倍以上
    this._filthAcc += dt;
    if (!this._filthDirty && Math.abs(this.dungHaze - prevHaze) < 0.06 && this._filthAcc < 0.048) {
      return;
    }
    this._filthAcc = 0;
    this._filthDirty = false;

    g.clearRect(0, 0, W, H);
    if (this.dungHaze > 0.005) {
      const grad = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.14, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.56);
      grad.addColorStop(0, `rgba(74, 42, 11, ${(0.34 * this.dungHaze).toFixed(3)})`);
      grad.addColorStop(1, `rgba(38, 20, 4, ${(0.72 * this.dungHaze).toFixed(3)})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
    }
    const dim = Math.min(W, H);

    for (let i = this.filths.length - 1; i >= 0; i--) {
      const f = this.filths[i];
      const u = f.age / f.maxLife;
      const alpha = u < 0.45 ? 0.92 : Math.max(0, 0.92 * (1 - (u - 0.45) / 0.55));
      const x = f.cx * W;
      const y = (f.cy + f.dripOff) * H;
      const R = f.rNorm * dim;

      g.globalAlpha = alpha;
      g.fillStyle = f.pal;

      // 主团 + 所有边缘肉瓣 + 下淌流条合并在单次 beginPath/fill 中绘制
      g.beginPath();
      g.moveTo(x + R * 0.72, y);
      g.arc(x, y, R * 0.72, 0, Math.PI * 2);
      for (let k = 0; k < f.lobes.length; k++) {
        const lb = f.lobes[k];
        const a = lb.a + f.rot;
        const lx = x + Math.cos(a) * R * lb.d;
        const ly = y + Math.sin(a) * R * lb.d;
        const lr = R * lb.r;
        g.moveTo(lx + lr, ly);
        g.arc(lx, ly, lr, 0, Math.PI * 2);
      }
      for (let k = 0; k < f.drips.length; k++) {
        const dr = f.drips[k];
        const dx = x + dr.ox * R;
        const dw = R * dr.w;
        const dl = R * dr.len * (0.45 + u * 0.65);
        g.rect(dx - dw, y, dw * 2, dl);
      }
      g.fill();

      // 炸裂红血丝血管纹理（脓疱爆浆）
      if (f.veins && f.veins.length) {
        g.lineCap = 'round';
        g.lineWidth = Math.max(1.2, R * 0.065);
        g.strokeStyle = f.veins[0].col;
        g.beginPath();
        for (let k = 0; k < f.veins.length; k++) {
          const v = f.veins[k];
          g.moveTo(x + v.x1 * R, y + v.y1 * R);
          g.quadraticCurveTo(x + v.cx * R, y + v.cy * R, x + v.x2 * R, y + v.y2 * R);
        }
        g.stroke();
      }
      // 湿润反光高光点
      g.fillStyle = f.hiCol;
      g.beginPath();
      g.ellipse(x - R * 0.2, y - R * 0.22, R * 0.26, R * 0.14, -0.45, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;

    // 后半程擦拭清扫条纹动画
    if (anyWipe && this.filths.length) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      const maxU = this.filths.reduce((m, it) => Math.max(m, it.age / it.maxLife), 0);
      if (maxU > 0.35) {
        const wipeP = (maxU - 0.35) / 0.65;
        const nBands = 5;
        g.strokeStyle = 'rgba(0,0,0,0.65)';
        g.lineCap = 'round';
        g.lineWidth = dim * (0.04 + wipeP * 0.08);
        g.beginPath();
        for (let b = 0; b < nBands; b++) {
          const sx = W * (0.1 + b * 0.2 + Math.sin(wipeP * 9 + b) * 0.08);
          const sy = H * 0.1;
          const ex = sx - W * 0.12;
          const ey = H * (0.15 + wipeP * 0.85);
          g.moveTo(sx, sy);
          g.lineTo(ex, ey);
        }
        g.stroke();
      }
      g.restore();
    }

    this.filthHadInk = this.filths.length > 0 || this.dungHaze > 0.005;
  }

  // 速度线
  speedLines(dt, k, color) {
    const g = this.fxx, W = this.fx.width, H = this.fx.height;
    g.clearRect(0, 0, W, H);
    if (k <= 0.01 && !this.lines.length) return;
    const cx = W / 2, cy = H * 0.45;
    const spawn = k * 75 * dt;
    for (let i = 0; i < spawn && this.lines.length < 90; i++)
      this.lines.push({ a: Math.random() * Math.PI * 2, r: 0.35 + Math.random() * 0.2, v: 1.8 + Math.random() * 1.6, l: 0.08 + Math.random() * 0.14, w: 1 + Math.random() * 2.5 });
    const D = Math.hypot(W, H) / 2;
    g.strokeStyle = color;
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const L = this.lines[i];
      L.r += L.v * dt;
      if (L.r > 1.2) { this.lines.splice(i, 1); continue; }
      const r1 = L.r * D, r2 = (L.r + L.l) * D;
      g.globalAlpha = Math.min(1, k * 1.2) * Math.min(1, (L.r - 0.3) * 3) * 0.55;
      g.lineWidth = L.w * (W / 1400);
      g.beginPath();
      g.moveTo(cx + Math.cos(L.a) * r1, cy + Math.sin(L.a) * r1 * 0.75);
      g.lineTo(cx + Math.cos(L.a) * r2, cy + Math.sin(L.a) * r2 * 0.75);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}
