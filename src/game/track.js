import * as THREE from 'three';
import { clamp, wrapAngle } from './util.js';
import { roadTexture, intestineNormalTexture, ironPipeTexture, ironPipeNormalTexture, wallTexture, curbTexture, checkerTexture, boostPadTexture, sideBoostPadTexture, tunnelTexture, groundTexture, crosswalkTexture, createTrafficCountdownTex } from './textures.js';

const TEX_LEN = 24; // 路面贴图沿路长度（米）
const WALL_TEX_LEN = 16;

const _mTmp = {};
const _mProj = {};

function smoothstep01(a, b, x) {
  const t = clamp((x - a) / Math.max(1e-5, b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

class TrackBranch {
  constructor(mainTrack, cfg) {
    this.mainTrack = mainTrack;
    this.id = cfg.id || 'branch';
    this.type = cfg.type || 'fork';
    this.label = cfg.label || cfg.name || '超级近道';
    this.entryClosed = false;
    this.halfW = (cfg.width || (mainTrack.isTube ? (cfg.tubeRadius || 9.0) * 1.8 : 16)) / 2;
    this.wallH = mainTrack.wallH;
    this.isBranch = true;
    this.isTube = !!mainTrack.isTube;
    this.tubeRadius = cfg.tubeRadius || 9.0;
    this.tubeMaxTheta = this.isTube ? Math.PI : 0;

    const curve = new THREE.CatmullRomCurve3(
      cfg.points.map((p) => new THREE.Vector3(p[0], p[2] || 0, p[1])),
      false,
      'centripetal',
    );
    curve.arcLengthDivisions = 2400;
    curve.updateArcLengths();
    const approxLen = curve.getLength();
    const N = Math.max(24, Math.round(approxLen / 1.5) + 1);
    const pts = curve.getSpacedPoints(N - 1);
    this.N = N;
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.pz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.px[i] = pts[i].x;
      this.py[i] = pts[i].y;
      this.pz[i] = pts[i].z;
    }
    let len = 0;
    for (let i = 0; i < N - 1; i++) {
      len += Math.hypot(this.px[i + 1] - this.px[i], this.pz[i + 1] - this.pz[i]);
    }
    this.length = len;
    this.ds = len / (N - 1);

    // 首尾衔接端路面高度平滑贴合主路面/主肠管底面（在计算 slope/vcurv 前执行）
    for (let i = 0; i < N; i++) {
      const bd = i * this.ds;
      let w = 0;
      if (bd < 28) w = 1 - smoothstep01(4, 28, bd);
      else if (this.length - bd < 28) w = 1 - smoothstep01(4, 28, this.length - bd);
      if (w > 0) {
        const mp = mainTrack.project(this.px[i], this.py[i], this.pz[i], -1, _mProj);
        if (this.isTube) {
          if (Math.abs(mp.horizLat) < mainTrack.tubeRadiusAt(mp) + this.tubeRadius + 2 && Math.abs(mp.y - this.py[i]) < 8.0) {
            this.py[i] = this.py[i] * (1 - w) + mp.y * w;
          }
        } else if (Math.abs(mp.horizLat) < mainTrack.halfW + this.halfW + 1.5 && Math.abs(mp.y - this.py[i]) < 4.5) {
          this.py[i] = this.py[i] * (1 - w) + mp.surfY * w;
        }
      }
    }

    this.hd = new Float32Array(N);
    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    this.rx = new Float32Array(N);
    this.rz = new Float32Array(N);
    this.curv = new Float32Array(N);
    this.bank = new Float32Array(N);
    this.slope = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(N - 1, i + 1);
      const h = Math.atan2(this.px[b] - this.px[a], this.pz[b] - this.pz[a]);
      this.hd[i] = h;
      this.tx[i] = Math.sin(h);
      this.tz[i] = Math.cos(h);
      this.rx[i] = -Math.cos(h);
      this.rz[i] = Math.sin(h);
      const segD = Math.max(0.5, (b - a) * this.ds);
      this.slope[i] = (this.py[b] - this.py[a]) / segD;
    }
    const raw = new Float32Array(N);
    for (let i = 0; i < N - 1; i++) raw[i] = wrapAngle(this.hd[i + 1] - this.hd[i]) / this.ds;
    raw[N - 1] = raw[Math.max(0, N - 2)];
    const W = 5;
    for (let i = 0; i < N; i++) {
      let s = 0, c = 0;
      for (let k = -W; k <= W; k++) {
        const idx = clamp(i + k, 0, N - 1);
        s += raw[idx];
        c++;
      }
      this.curv[i] = s / c;
    }
    if (!this.isTube) {
      const bk = new Float32Array(N);
      for (let i = 0; i < N; i++) bk[i] = clamp(this.curv[i] * 5.0, -0.11, 0.11);
      for (let i = 0; i < N; i++) {
        let s = 0, c = 0;
        for (let k = -8; k <= 8; k++) {
          s += bk[clamp(i + k, 0, N - 1)];
          c++;
        }
        this.bank[i] = s / c;
      }
    }
    const sy = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let a = 0, c = 0;
      for (let k = -3; k <= 3; k++) { a += this.py[clamp(i + k, 0, N - 1)]; c++; }
      sy[i] = a / c;
    }
    this.vcurv = new Float32Array(N);
    this.sslope = new Float32Array(N);
    const K = 3;
    for (let i = 0; i < N; i++) {
      const i0 = Math.max(0, i - K), i1 = Math.min(N - 1, i + K);
      const s0 = (sy[i] - sy[i0]) / Math.max(1, (i - i0) * this.ds);
      const s1 = (sy[i1] - sy[i]) / Math.max(1, (i1 - i) * this.ds);
      this.vcurv[i] = (i > K && i < N - 1 - K) ? (s1 - s0) / (K * this.ds) : 0;
      const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
      this.sslope[i] = (sy[b] - sy[a]) / Math.max(0.5, (b - a) * this.ds);
    }
    this.bridge = new Uint8Array(N);
    if (!this.isTube) {
      for (let i = 0; i < N; i++) {
        const mp = mainTrack._nearestMain(this.px[i], this.pz[i], 30);
        if (this.py[i] >= 7.5 || (mp && Math.abs(this.py[i] - mainTrack.py[mp.i]) > 3.5)) this.bridge[i] = 1;
      }
    }

    this.cell = 16;
    this.grid = new Map();
    for (let i = 0; i < N; i++) {
      const k = mainTrack._key(Math.floor(this.px[i] / this.cell), Math.floor(this.pz[i] / this.cell));
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(i);
    }

    const mp0 = mainTrack.project(this.px[0], this.py[0], this.pz[0], -1, {});
    const mp1 = mainTrack.project(this.px[N - 1], this.py[N - 1], this.pz[N - 1], -1, {});
    this.splitD = mp0.d;
    this.mergeD = mp1.d;
    this.spanD = ((this.mergeD - this.splitD) % mainTrack.length + mainTrack.length) % mainTrack.length;
    if (this.spanD < 1) this.spanD = this.length;
    this.entryHd = this.hd[0];
    this.exitHd = this.hd[N - 1];
    let gateD = cfg.type === 'super' ? Math.min(86, this.length * 0.18) : 0;
    if (cfg.type === 'super') {
      const scanLim = Math.min(N - 10, Math.round((this.length * 0.35) / this.ds));
      for (let i = 10; i < scanLim; i++) {
        const mp = mainTrack.project(this.px[i], this.py[i], this.pz[i], mp0.i, _mProj);
        if (Math.abs(mp.horizLat) >= mainTrack.halfW + this.halfW + 1.8) {
          gateD = i * this.ds;
          break;
        }
      }
    }
    this.gateD = gateD;

    let splitSide = 1;
    for (let i = 1; i < N - 1; i++) {
      if (i * this.ds > 140) break;
      const mp = mainTrack.project(this.px[i], this.py[i], this.pz[i], mp0.i, _mProj);
      if (Math.abs(mp.horizLat) > (this.isTube ? 2.5 : 4.0)) { splitSide = mp.horizLat >= 0 ? 1 : -1; break; }
    }
    let mergeSide = splitSide;
    for (let i = N - 2; i >= 1; i--) {
      if ((N - 1 - i) * this.ds > 140) break;
      const mp = mainTrack.project(this.px[i], this.py[i], this.pz[i], mp1.i, _mProj);
      if (Math.abs(mp.horizLat) > (this.isTube ? 2.5 : 4.0)) { mergeSide = mp.horizLat >= 0 ? 1 : -1; break; }
    }
    this.splitSide = splitSide;
    this.mergeSide = mergeSide;

    // 预计算支线左右护栏与主干路重叠的豁口（管道支线无普通护栏，置空）
    if (!this.isTube) {
      this.wallOpen = [new Uint8Array(N), new Uint8Array(N)];
      for (let sIdx = 0; sIdx < 2; sIdx++) {
        const side = sIdx === 0 ? -1 : 1;
        const rawOpen = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          const sb = Math.sin(this.bank[i]);
          let hit = false;
          for (const latOff of [side * (this.halfW - 0.55), side * this.halfW, side * (this.halfW + 0.65)]) {
            const wx = this.px[i] + this.rx[i] * latOff;
            const wz = this.pz[i] + this.rz[i] * latOff;
            const wy = this.py[i] + latOff * sb;
            const mp = mainTrack.project(wx, wy, wz, -1, _mProj);
            if (Math.abs(mp.horizLat) <= mainTrack.halfW + 1.55 && Math.abs(mp.y - wy) < 3.8) {
              hit = true;
              break;
            }
          }
          if (hit) rawOpen[i] = 1;
        }
        for (let i = 0; i < N; i++) {
          if (rawOpen[i] || (i > 0 && rawOpen[i - 1]) || (i + 1 < N && rawOpen[i + 1])) {
            this.wallOpen[sIdx][i] = 1;
          }
        }
      }
    } else {
      this.wallOpen = null;
    }
    this._tmp = { i: 0, t: 0, d: 0, lat: 0, horizLat: 0, theta: 0, y: 0, surfY: 0, x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0, bank: 0, slope: 0, hd: 0 };
  }

  mainDAtBranchD(bd) {
    const u = clamp(bd / Math.max(1, this.length), 0, 1);
    return (this.splitD + u * this.spanD) % this.mainTrack.length;
  }

  nearest(x, z, maxDist = 60) {
    const r = Math.ceil(maxDist / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = maxDist * maxDist, bi = -1;
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const arr = this.grid.get(this.mainTrack._key(cx + a, cz + b));
        if (!arr) continue;
        for (const i of arr) {
          const dx = this.px[i] - x, dz = this.pz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
    return bi < 0 ? null : { dist: Math.sqrt(best), i: bi };
  }

  forEachNear(x, z, maxDist, fn) {
    const r = Math.ceil(maxDist / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    const md2 = maxDist * maxDist;
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const arr = this.grid.get(this.mainTrack._key(cx + a, cz + b));
        if (!arr) continue;
        for (const i of arr) {
          const dx = this.px[i] - x, dz = this.pz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < md2) fn(i, Math.sqrt(d2));
        }
      }
  }

  sample(d, out = this._tmp) {
    d = clamp(d, 0, this.length);
    const N = this.N;
    const f = clamp(d / this.ds, 0, N - 1.0001);
    const i = Math.floor(f);
    const j = Math.min(N - 1, i + 1);
    const t = f - i;
    out.i = i;
    out.t = t;
    out.d = d;
    out.x = this.px[i] + (this.px[j] - this.px[i]) * t;
    out.z = this.pz[i] + (this.pz[j] - this.pz[i]) * t;
    out.y = this.py[i] + (this.py[j] - this.py[i]) * t;
    const h = this.hd[i] + wrapAngle(this.hd[j] - this.hd[i]) * t;
    out.hd = h;
    out.tx = Math.sin(h);
    out.tz = Math.cos(h);
    out.rx = -out.tz;
    out.rz = out.tx;
    out.bank = this.bank[i] + (this.bank[j] - this.bank[i]) * t;
    out.slope = this.slope[i] + (this.slope[j] - this.slope[i]) * t;
    out.lat = 0;
    out.horizLat = 0;
    out.theta = 0;
    out.surfY = out.y;
    return out;
  }

  tubeRadiusAt(dOrSample) {
    return this.tubeRadius;
  }

  gravityScaleAt(dOrSample) {
    if (!this.isTube) return 1;
    const d = typeof dOrSample === 'object' && dOrSample !== null ? (dOrSample.d || 0) : Number(dOrSample || 0);
    return this.mainTrack.gravityScaleAt(this.mainDAtBranchD(d));
  }

  isLowGravityAt(dOrSample) {
    return this.gravityScaleAt(dOrSample) < 0.72;
  }

  surfaceOffset(dOrSample, lat = 0, out = {}) {
    let s;
    if (typeof dOrSample === 'number') {
      s = this.sample(dOrSample, out);
    } else {
      s = dOrSample;
      out.i = s.i; out.d = s.d;
      out.x = s.x; out.y = s.y; out.z = s.z;
      out.hd = s.hd; out.tx = s.tx; out.tz = s.tz; out.rx = s.rx; out.rz = s.rz;
      out.bank = s.bank; out.slope = s.slope ?? this.slope[s.i];
    }
    if (this.isTube) {
      const R = this.tubeRadiusAt(s);
      const theta = lat / R;
      const horiz = R * Math.sin(theta);
      const yOff = R * (1 - Math.cos(theta));
      out.tubeR = R;
      out.lat = lat; out.theta = theta; out.horiz = horiz;
      out.x = s.x + s.rx * horiz;
      out.z = s.z + s.rz * horiz;
      out.surfY = s.y + yOff;
      out.y = out.surfY;
      out.rotX = -Math.atan(out.slope || 0);
      out.rotY = s.hd;
      out.rotZ = -theta;
      return out;
    }
    out.tubeR = this.tubeRadius;
    out.lat = lat; out.theta = 0; out.horiz = lat;
    out.x = s.x + s.rx * lat;
    out.z = s.z + s.rz * lat;
    out.surfY = s.y + lat * Math.sin(s.bank);
    out.y = out.surfY;
    out.rotX = -Math.atan(out.slope || 0);
    out.rotY = s.hd;
    out.rotZ = -s.bank;
    return out;
  }

  tubeBasis(dOrSample, theta = 0, out = {}) {
    if (typeof dOrSample === 'number') {
      this.sample(dOrSample, out);
    } else {
      out.i = dOrSample.i; out.t = dOrSample.t; out.d = dOrSample.d;
      out.x = dOrSample.x; out.y = dOrSample.y; out.z = dOrSample.z;
      out.hd = dOrSample.hd; out.tx = dOrSample.tx; out.tz = dOrSample.tz;
      out.rx = dOrSample.rx; out.rz = dOrSample.rz;
      out.bank = dOrSample.bank;
      out.slope = dOrSample.slope ?? this.slope[dOrSample.i];
    }
    const R = this.tubeRadiusAt(out);
    const slope = out.slope || 0;
    const invTl = 1 / Math.hypot(out.tx, slope, out.tz);
    const Tx = out.tx * invTl, Ty = slope * invTl, Tz = out.tz * invTl;
    const Rx = out.rx, Rz = out.rz;
    const Ux = -Rz * Ty, Uy = Rz * Tx - Rx * Tz, Uz = Rx * Ty;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    const Nx = -sinT * Rx + cosT * Ux, Ny = cosT * Uy, Nz = -sinT * Rz + cosT * Uz;
    const Lx = -cosT * Rx - sinT * Ux, Ly = -sinT * Uy, Lz = -cosT * Rz - sinT * Uz;
    out.tubeR = R;
    out.Tx = Tx; out.Ty = Ty; out.Tz = Tz;
    out.Ux = Ux; out.Uy = Uy; out.Uz = Uz;
    out.Nx = Nx; out.Ny = Ny; out.Nz = Nz;
    out.Lx = Lx; out.Ly = Ly; out.Lz = Lz;
    out.tThetaX = -Lx; out.tThetaY = -Ly; out.tThetaZ = -Lz;
    out.theta = theta;
    out.lat = theta * R;
    out.surfX = out.x + Rx * (R * sinT);
    out.surfY = out.y + R * (1 - cosT);
    out.surfZ = out.z + Rz * (R * sinT);
    return out;
  }

  project(x, y, z, hint, out) {
    const N = this.N;
    let bi = 0, best = Infinity;
    if (hint >= 0 && hint < N) {
      const i0 = Math.max(0, hint - 30), i1 = Math.min(N - 1, hint + 30);
      for (let i = i0; i <= i1; i++) {
        const dx = this.px[i] - x, dz = this.pz[i] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; }
      }
    }
    if (hint < 0 || hint >= N || best > 36 * 36) {
      best = Infinity;
      const tubeC = this.isTube ? this.tubeRadius : 0;
      const near = this.nearest(x, z, 72);
      if (near) {
        const i0 = Math.max(0, near.i - 10);
        const i1 = Math.min(N - 1, near.i + 10);
        for (let i = i0; i <= i1; i++) {
          const dx = this.px[i] - x, dz = this.pz[i] - z, dy = (this.py[i] + tubeC - y) * 2.5;
          const d2 = dx * dx + dz * dz + dy * dy;
          if (d2 < best) { best = d2; bi = i; }
        }
      } else {
        for (let i = 0; i < N; i++) {
          const dx = this.px[i] - x, dz = this.pz[i] - z, dy = (this.py[i] + tubeC - y) * 2.5;
          const d2 = dx * dx + dz * dz + dy * dy;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
    }
    let i = Math.min(N - 2, bi);
    let j = i + 1;
    let ex = this.px[j] - this.px[i], ez = this.pz[j] - this.pz[i];
    let t = ((x - this.px[i]) * ex + (z - this.pz[i]) * ez) / Math.max(1e-6, ex * ex + ez * ez);
    if (t < 0 && i > 0) {
      i = bi - 1;
      j = bi;
      ex = this.px[j] - this.px[i];
      ez = this.pz[j] - this.pz[i];
      t = ((x - this.px[i]) * ex + (z - this.pz[i]) * ez) / Math.max(1e-6, ex * ex + ez * ez);
    }
    t = clamp(t, 0, 1);
    const s = this.sample((i + t) * this.ds, out);
    const horizLat = (x - s.x) * s.rx + (z - s.z) * s.rz;
    const alongOff = (x - s.x) * s.tx + (z - s.z) * s.tz;
    s.alongOff = alongOff;
    s.horizLat = horizLat;
    if (this.isTube) {
      const R = this.tubeRadiusAt(s);
      const rY = y - (s.y + R);
      s.tubeR = R;
      s.radial = Math.hypot(horizLat, rY);
      const theta = Math.atan2(horizLat, -rY);
      s.theta = theta;
      s.lat = theta * R;
      s.surfX = s.x + s.rx * (R * Math.sin(theta));
      s.surfY = s.y + R * (1 - Math.cos(theta));
      s.surfZ = s.z + s.rz * (R * Math.sin(theta));
    } else {
      s.tubeR = this.tubeRadius;
      s.theta = 0;
      s.radial = 0;
      s.lat = horizLat;
      s.surfX = x;
      s.surfZ = z;
      s.surfY = s.y + s.lat * Math.sin(s.bank);
    }
    return s;
  }

  curvAhead(d, range) {
    const N = this.N;
    const i0 = clamp(Math.floor(d / this.ds), 0, N - 1);
    const steps = Math.max(1, Math.floor(range / this.ds));
    let m = 0;
    for (let k = 0; k < steps && i0 + k < N; k += 2) {
      const c = this.curv[i0 + k];
      if (Math.abs(c) > Math.abs(m)) m = c;
    }
    return m;
  }

  isWallSuppressedAt(i, side) {
    if (!this.wallOpen) return false;
    const idx = clamp(i, 0, this.N - 1);
    return this.wallOpen[side < 0 ? 0 : 1][idx] === 1;
  }
}

export class Track {
  constructor(layout, cfg = {}) {
    this.halfW = layout.width / 2;
    this.wallH = cfg.wallH ?? 1.25;
    this.isTube = !!cfg.tube;
    this.tubeRadius = cfg.tube?.radius || 13.5;
    this.tubeMaxTheta = this.isTube ? Math.PI : 0;
    this.ironPipe = cfg.tube?.ironPipe || null;
    this.perforations = Array.isArray(cfg.tube?.perforations) ? cfg.tube.perforations : [];
    this.gravityZones = Array.isArray(cfg.tube?.gravityZones) ? cfg.tube.gravityZones : [];
    this.tubeLandmarks = Array.isArray(cfg.tube?.landmarks) ? cfg.tube.landmarks : [];
    this.tubeSpasmSlots = [];
    this.tubeUniforms = null;
    this.tubeMat = null;
    this.superGates = [];
    this.mountainPeaks = Array.isArray(cfg.mountainPeaks) ? cfg.mountainPeaks : [];
    this.noWalls = !!cfg.noWalls;
    this.canyonMode = !!cfg.canyonMode;
    this.abyssY = cfg.abyssY ?? null;
    this.waterFloorY = cfg.waterFloorY ?? null;
    this.solidObstacles = [];
    this.lotusPads = [];
    this.keyPoints = [];
    this.decorPaths = [];
    const curve = new THREE.CatmullRomCurve3(
      layout.points.map((p) => new THREE.Vector3(p[0], p[2] || 0, p[1])),
      true,
      'centripetal',
    );
    curve.arcLengthDivisions = 6000;
    curve.updateArcLengths();
    const approxLen = curve.getLength();
    const N = Math.round(approxLen / 1.5);
    const pts = curve.getSpacedPoints(N).slice(0, N);
    this.N = N;
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.pz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.px[i] = pts[i].x;
      this.py[i] = pts[i].y;
      this.pz[i] = pts[i].z;
    }
    let len = 0;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      len += Math.hypot(this.px[j] - this.px[i], this.pz[j] - this.pz[i]);
    }
    this.length = len;
    this.ds = len / N;

    this.hd = new Float32Array(N);
    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    this.rx = new Float32Array(N);
    this.rz = new Float32Array(N);
    this.curv = new Float32Array(N);
    this.bank = new Float32Array(N);
    this.slope = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const h = Math.atan2(this.px[b] - this.px[a], this.pz[b] - this.pz[a]);
      this.hd[i] = h;
      this.tx[i] = Math.sin(h);
      this.tz[i] = Math.cos(h);
      this.rx[i] = -Math.cos(h);
      this.rz[i] = Math.sin(h);
      this.slope[i] = (this.py[b] - this.py[a]) / (2 * this.ds);
    }
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) raw[i] = wrapAngle(this.hd[(i + 1) % N] - this.hd[i]) / this.ds;
    const W = 7;
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let k = -W; k <= W; k++) s += raw[(i + k + N) % N];
      this.curv[i] = s / (2 * W + 1);
    }
    // 弯道外侧抬高（路面倾角；圆形封闭管道自带弧形坡度，中心倾角保持 0 保证截面完全圆）
    if (!this.isTube) {
      const bk = new Float32Array(N);
      for (let i = 0; i < N; i++) bk[i] = clamp(this.curv[i] * 5.5, -0.13, 0.13);
      for (let i = 0; i < N; i++) {
        let s = 0;
        for (let k = -12; k <= 12; k++) s += bk[(i + k + N) % N];
        this.bank[i] = s / 25;
      }
      // 平交道口附近路面渐平消坡，防止弯道外侧抬高吞没直行铁轨与道口铺装
      const railCfgs = Array.isArray(cfg.railways) ? cfg.railways : cfg.railway ? [cfg.railway] : [];
      if (railCfgs.length) {
        const L = this.length;
        for (const rc of railCfgs) {
          for (const pt of rc.crossings || []) {
            let bestI = 0, bestD2 = 1e18;
            for (let i = 0; i < N; i++) {
              const dx = this.px[i] - pt[0], dz = this.pz[i] - pt[1];
              const d2 = dx * dx + dz * dz;
              if (d2 < bestD2) { bestD2 = d2; bestI = i; }
            }
            const cd = bestI * this.ds;
            for (let i = 0; i < N; i++) {
              let dd = Math.abs(i * this.ds - cd);
              if (dd > L * 0.5) dd = L - dd;
              if (dd < 34) {
                const keep = smoothstep01(14, 34, dd);
                this.bank[i] *= keep;
              }
            }
          }
        }
      }
    }
    // 竖直曲率（平滑后）：v²·κ > g 时车辆会腾空（跳台）
    const sy = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let a = 0;
      for (let k = -3; k <= 3; k++) a += this.py[(i + k + N) % N];
      sy[i] = a / 7;
    }
    this.vcurv = new Float32Array(N);
    this.sslope = new Float32Array(N);
    const K = 4;
    for (let i = 0; i < N; i++) {
      const s0 = (sy[i] - sy[(i - K + N) % N]) / (K * this.ds);
      const s1 = (sy[(i + K) % N] - sy[i]) / (K * this.ds);
      this.vcurv[i] = (s1 - s0) / (K * this.ds);
      this.sslope[i] = (sy[(i + 1) % N] - sy[(i - 1 + N) % N]) / (2 * this.ds);
    }
    this.bridge = new Uint8Array(N);
    if (cfg.isBridge) for (let i = 0; i < N; i++) this.bridge[i] = cfg.isBridge(this.px[i], this.pz[i], this.py[i]) ? 1 : 0;
    this.volcanoCrater = cfg.volcanoCrater || null;
    this.lavaTunnelTextures = [];
    this.jumpGap = new Uint8Array(N);
    if (cfg.jumpGap) {
      for (let i = 0; i < N; i++) {
        this.jumpGap[i] = cfg.jumpGap(this.px[i], this.pz[i], this.py[i], i / N) ? 1 : 0;
      }
    }
    this.cliffDrop = [new Uint8Array(N), new Uint8Array(N)];
    this.hasCliffDrop = false;
    if (cfg.cliffDrop) {
      for (let i = 0; i < N; i++) {
        for (let side = -1; side <= 1; side += 2) {
          if (cfg.cliffDrop(this.px[i], this.pz[i], this.py[i], side, this.rx[i], this.rz[i], i / N)) {
            this.cliffDrop[side < 0 ? 0 : 1][i] = 1;
            this.hasCliffDrop = true;
          }
        }
      }
    }

    // 可变管径剖面：支持直线刚性铁管通道 + 十二指肠各生理分段粗细平滑过渡
    this.tubeRadii = new Float32Array(N);
    if (this.isTube) {
      const baseR = this.tubeRadius;
      const zones = cfg.tube?.zones;
      const ironR = this.ironPipe?.r ?? baseR;
      const rawR = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const f = i / N;
        let r = baseR;
        if (Array.isArray(zones) && zones.length) {
          let wSum = 0;
          let acc = 0;
          for (let k = 0; k < zones.length; k++) {
            const z = zones[k];
            let df = Math.abs(f - z.f);
            if (df > 0.5) df = 1 - df;
            const sigma = Math.max(0.015, z.w || 0.06);
            const g = Math.exp(-(df * df) / (2 * sigma * sigma));
            wSum += g;
            acc += g * (z.r - baseR);
          }
          r = baseR + acc / Math.max(1, wSum);
        }
        r += Math.sin(f * Math.PI * 2 * 5) * 0.42 + Math.cos(f * Math.PI * 2 * 9) * 0.22;
        const organicR = clamp(r, 6.8, 38.0);
        const wMetal = this.tubeIronWeightAt(f);
        rawR[i] = organicR + (ironR - organicR) * wMetal;
      }
      const smW = 4;
      for (let i = 0; i < N; i++) {
        const wMetal = this.tubeIronWeightAt(i / N);
        if (wMetal >= 0.999) {
          this.tubeRadii[i] = ironR;
          continue;
        }
        let sum = 0;
        for (let k = -smW; k <= smW; k++) sum += rawR[(i + k + N) % N];
        const smoothed = sum / (smW * 2 + 1);
        this.tubeRadii[i] = smoothed + (ironR - smoothed) * wMetal;
      }
    } else {
      this.tubeRadii.fill(this.tubeRadius);
    }

    // 空间哈希，用于地形压平 / 摆放物件避让
    this.cell = 16;
    this.grid = new Map();
    for (let i = 0; i < N; i++) {
      const k = this._key(Math.floor(this.px[i] / this.cell), Math.floor(this.pz[i] / this.cell));
      let arr = this.grid.get(k);
      if (!arr) this.grid.set(k, (arr = []));
      arr.push(i);
    }
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < N; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minZ = Math.min(minZ, this.pz[i]); maxZ = Math.max(maxZ, this.pz[i]);
    }
    this._tmp = { i: 0, t: 0, d: 0, lat: 0, horizLat: 0, theta: 0, y: 0, surfY: 0, x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0, bank: 0, slope: 0, hd: 0 };

    // 分叉支线 / 180度漂移窄幅近道 / 管道细洞岔管
    this.branches = Array.isArray(layout.branches)
      ? layout.branches.map((bCfg) => new TrackBranch(this, bCfg))
      : [];
    for (const br of this.branches) {
      for (let i = 0; i < br.N; i++) {
        minX = Math.min(minX, br.px[i]); maxX = Math.max(maxX, br.px[i]);
        minZ = Math.min(minZ, br.pz[i]); maxZ = Math.max(maxZ, br.pz[i]);
      }
    }
    this.bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };

    // 预计算主线左右护栏豁口（对每个分岔支线检查墙面及内侧 0.55m~外侧 0.65m 包络，保证渲染与碰撞一致）
    this.mainWallOpen = [new Uint8Array(N), new Uint8Array(N)];
    if (this.branches.length && !this.isTube) {
      for (let sIdx = 0; sIdx < 2; sIdx++) {
        const side = sIdx === 0 ? -1 : 1;
        const rawOpen = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          const sb = Math.sin(this.bank[i]);
          let hit = false;
          for (const latOff of [side * (this.halfW + 0.1), side * (this.halfW + 0.65)]) {
            const wx = this.px[i] + this.rx[i] * latOff;
            const wz = this.pz[i] + this.rz[i] * latOff;
            const wy = this.py[i] + latOff * sb;
            for (const br of this.branches) {
              const bp = br.project(wx, wy, wz, -1, _mProj);
              if (Math.abs(bp.alongOff || 0) <= 1.4 && Math.abs(bp.horizLat) <= br.halfW + 0.55 && Math.abs(bp.y - wy) < 3.8) {
                hit = true;
                break;
              }
            }
            if (hit) break;
          }
          if (hit) rawOpen[i] = 1;
        }
        for (let i = 0; i < N; i++) {
          const prev = (i - 1 + N) % N;
          const next = (i + 1) % N;
          if (rawOpen[i] || rawOpen[prev] || rawOpen[next]) this.mainWallOpen[sIdx][i] = 1;
        }
      }
    }

    // 预解析山体隧道区间（供地形生成与山体高度场掘进避让使用）
    this.tunnelZones = [];
    if (!this.isTube && Array.isArray(cfg.tunnels)) {
      for (const tn of cfg.tunnels) {
        let d0 = tn.from ? this.dAt(tn.from[0], tn.from[1]) : tn.f0 * this.length;
        let d1 = tn.to ? this.dAt(tn.to[0], tn.to[1]) : tn.f1 * this.length;
        if (d1 < d0) d1 += this.length;
        this.tunnelZones.push({ d0, d1, h: tn.h || cfg.tunnelH || 9.5, style: tn.style || 'default' });
      }
    }
  }

  tunnelZoneAt(d, pad = 0) {
    if (!this.tunnelZones.length) return null;
    const L = this.length;
    const dm = ((d % L) + L) % L;
    for (const tz of this.tunnelZones) {
      if ((dm >= tz.d0 - pad && dm <= tz.d1 + pad) || (dm + L >= tz.d0 - pad && dm + L <= tz.d1 + pad)) {
        return tz;
      }
    }
    return null;
  }

  inTunnel(d, pad = 0) {
    if (this.tunnelZoneAt(d, pad)) return true;
    if (!this.tunnels) return false;
    for (const [a, b] of this.tunnels) if ((d > a - pad && d < b + pad) || (d + this.length > a - pad && d + this.length < b + pad)) return true;
    return false;
  }

  _rawPeakHeight(x, z) {
    if (!this.mountainPeaks.length) return -1e9;
    let maxH = -1e9;
    for (const pk of this.mountainPeaks) {
      const rx = pk.rx || 180;
      const rz = pk.rz || 165;
      const dx = x - pk.x;
      const dz = z - pk.z;
      const rot = pk.rot || 0;
      const c = Math.cos(rot), sn = Math.sin(rot);
      const lx = dx * c + dz * sn;
      const lz = -dx * sn + dz * c;
      const rn = Math.hypot(lx / rx, lz / rz);
      if (rn < 1.0) {
        const bell = Math.pow(Math.max(0, 1 - rn * rn), 1.55);
        const ridge = 1.0
          + 0.16 * Math.sin(x * 0.038 + z * 0.029)
          + 0.09 * Math.cos(x * 0.088 - z * 0.072)
          + 0.08 * Math.abs(Math.sin(x * 0.022 - z * 0.026));
        const hVal = (pk.baseY ?? 2.2) + pk.h * bell * ridge;
        if (hVal > maxH) maxH = hVal;
      }
      if (Array.isArray(pk.subPeaks)) {
        for (const sp of pk.subPeaks) {
          const srx = sp.rx || 110, srz = sp.rz || 100;
          const sdx = x - sp.x, sdz = z - sp.z;
          const srn = Math.hypot(sdx / srx, sdz / srz);
          if (srn < 1.0) {
            const sbell = Math.pow(Math.max(0, 1 - srn * srn), 1.5);
            const sridge = 1.0 + 0.12 * Math.sin(x * 0.045 - z * 0.036);
            const shVal = (pk.baseY ?? 2.2) + sp.h * sbell * sridge;
            if (shVal > maxH) maxH = shVal;
          }
        }
      }
    }
    return maxH;
  }

  mountainHeightAt(x, z, checkY = 1e9) {
    if (!this.mountainPeaks.length) return -1e9;
    let mH = this._rawPeakHeight(x, z);
    if (mH <= -1e8) return -1e9;

    const n = this._nearestMain(x, z, this.halfW + 34);
    if (n) {
      const s = this.sample(n.i * this.ds, _mTmp);
      const latDist = Math.abs((x - s.x) * s.rx + (z - s.z) * s.rz);
      const tz = this.tunnelZoneAt(s.d, 16);
      if (tz) {
        const L = this.length;
        let dm = s.d;
        if (dm < tz.d0 - 16) dm += L;
        const distIn = Math.min(dm - tz.d0, tz.d1 - dm);
        if (distIn > -1.0 && latDist < this.halfW + 3.5 && checkY < s.y + tz.h + 1.4) {
          return -1e9;
        }
        const portalMask = smoothstep01(-0.8, 10.5, distIn);
        const latMask = smoothstep01(this.halfW + 1.5, this.halfW + 24, latDist);
        const combMask = Math.max(portalMask, latMask);
        const roadBase = s.y - 0.5;
        mH = roadBase + Math.max(0, mH - roadBase) * combMask;
        if (distIn >= -0.6 && latDist < this.halfW + 14) {
          const minRoof = s.y + tz.h + 4.8 + 2.4 * portalMask;
          mH = Math.max(mH, minRoof);
        }
      } else {
        const latMask = smoothstep01(this.halfW + 2, this.halfW + 26, latDist);
        const roadBase = s.y - 0.5;
        mH = roadBase + Math.max(0, mH - roadBase) * latMask;
      }
    }

    for (const br of this.branches) {
      const bn = br.nearest(x, z, br.halfW + 26);
      if (bn) {
        const bs = br.sample(bn.i * br.ds, _mTmp);
        const bLat = Math.abs((x - bs.x) * bs.rx + (z - bs.z) * bs.rz);
        const bMask = smoothstep01(br.halfW + 1.5, br.halfW + 22, bLat);
        const roadBase = bs.y - 0.5;
        mH = roadBase + Math.max(0, mH - roadBase) * bMask;
      }
    }
    return mH;
  }

  mountainSurfaceAt(x, z) {
    const baseGround = this.groundFn ? this.groundFn(x, z) : 0;
    const mH = this.mountainHeightAt(x, z, 1e9);
    const isMountain = mH > baseGround + 1.5;
    const y = Math.max(baseGround, mH);
    const eps = 1.6;
    const hx0 = Math.max(this.groundFn ? this.groundFn(x - eps, z) : 0, this.mountainHeightAt(x - eps, z, 1e9));
    const hx1 = Math.max(this.groundFn ? this.groundFn(x + eps, z) : 0, this.mountainHeightAt(x + eps, z, 1e9));
    const hz0 = Math.max(this.groundFn ? this.groundFn(x, z - eps) : 0, this.mountainHeightAt(x, z - eps, 1e9));
    const hz1 = Math.max(this.groundFn ? this.groundFn(x, z + eps) : 0, this.mountainHeightAt(x, z + eps, 1e9));
    const gx = (hx1 - hx0) / (2 * eps);
    const gz = (hz1 - hz0) / (2 * eps);
    const nLen = Math.hypot(-gx, 1, -gz) || 1;
    return {
      y,
      isMountain,
      gx,
      gz,
      nx: -gx / nLen,
      ny: 1 / nLen,
      nz: -gz / nLen,
    };
  }

  findMountainLanding(baseD, dirSign, awaySign, rx, rz, rail) {
    if (!this.mountainPeaks.length) return null;
    const baseS = this.sample(baseD, {});
    const backX = baseS.tx * dirSign;
    const backZ = baseS.tz * dirSign;
    let bestCand = null;
    let bestScore = -1e9;
    for (const pk of this.mountainPeaks) {
      const candidates = [
        [pk.x, pk.z],
        [pk.x + 36, pk.z - 28],
        [pk.x - 36, pk.z + 28],
        [pk.x + 28, pk.z + 36],
        [pk.x - 28, pk.z - 36],
      ];
      if (Array.isArray(pk.subPeaks)) {
        for (const sp of pk.subPeaks) candidates.push([sp.x, sp.z]);
      }
      for (const [cx, cz] of candidates) {
        const dx = cx - rx;
        const dz = cz - rz;
        const dist = Math.hypot(dx, dz);
        if (dist < 75 || dist > 490) continue;
        const dirDot = (dx * backX + dz * backZ) / dist;
        if (dirDot < 0.15) continue;
        const surf = this.mountainSurfaceAt(cx, cz);
        const slopeMag = Math.hypot(surf.gx, surf.gz);
        if (!surf.isMountain || surf.y < 24 || slopeMag > 0.82) continue;
        const score = dirDot * 220 + Math.min(60, surf.y) - Math.abs(dist - 220) * 0.25;
        if (score > bestScore) {
          bestScore = score;
          const mProj = this.project(cx, surf.y, cz, -1, {});
          bestCand = {
            x: cx,
            y: surf.y + 0.08,
            z: cz,
            h: Math.atan2(mProj.x - cx, mProj.z - cz),
            d: mProj.d,
            hint: mProj.i,
            lat: 0,
            onMountain: true,
          };
        }
      }
    }
    return bestCand;
  }

  branchById(id) {
    return this.branches.find((b) => b.id === id) || null;
  }

  isMainWallOpenAt(i, side) {
    if (!this.branches.length || !this.mainWallOpen) return false;
    const idx = ((i % this.N) + this.N) % this.N;
    return this.mainWallOpen[side < 0 ? 0 : 1][idx] === 1;
  }

  isJumpGapAt(i) {
    if (!this.jumpGap) return false;
    const idx = ((i % this.N) + this.N) % this.N;
    return this.jumpGap[idx] === 1;
  }

  isCliffDropAt(i, side) {
    if (!this.hasCliffDrop || !this.cliffDrop) return false;
    const idx = ((i % this.N) + this.N) % this.N;
    return this.cliffDrop[side < 0 ? 0 : 1][idx] === 1;
  }

  resolveOpenRoadAt(x, y, z, excludeSeg = null) {
    if (!this.branches.length) return null;
    let bestSeg = null;
    let bestMargin = -1e9;
    if (excludeSeg !== this) {
      const mp = this.project(x, y, z, -1, _mProj);
      const margin = (this.halfW - 0.15) - Math.abs(mp.horizLat);
      if (margin >= 0 && Math.abs(mp.surfY - y) <= 3.6 && margin > bestMargin) {
        bestMargin = margin;
        bestSeg = this;
      }
    }
    for (const br of this.branches) {
      if (br === excludeSeg) continue;
      const bp = br.project(x, y, z, -1, _mProj);
      if (Math.abs(bp.alongOff || 0) > 1.8) continue;
      if (br.type === 'super' && br.entryClosed && bp.d < (br.gateD || 55) + 1.5) continue;
      const margin = (br.halfW - 0.15) - Math.abs(bp.horizLat);
      if (margin >= 0 && Math.abs(bp.surfY - y) <= 3.6 && margin > bestMargin) {
        bestMargin = margin;
        bestSeg = br;
      }
    }
    return bestSeg;
  }

  checkBranchEntry(r) {
    if (!this.branches.length || r.activeBranch) return null;
    const L = this.length;
    for (const br of this.branches) {
      if (!this.noWalls) {
        const dsSplit = Math.abs(((r.d - br.splitD + L * 1.5) % L) - L * 0.5);
        const dsMerge = Math.abs(((r.d - br.mergeD + L * 1.5) % L) - L * 0.5);
        if (dsSplit > 95 && dsMerge > 95) continue;
      }
      const bp = br.project(r.x, r.y, r.z, -1, _mProj);
      if (Math.abs(bp.alongOff || 0) > 1.8 || Math.abs(bp.y - r.y) > 4.0) continue;
      // 超级近道关闭时允许进入大门前喇叭口撞红光闸，但禁止从门后或出口绕进未开放区间
      const gateD = br.gateD || 55;
      if (br.type === 'super' && br.entryClosed && bp.d >= gateD - 1.5) continue;
      const latIn = Math.abs(bp.horizLat) < br.halfW - 0.15;
      const sideOverlap = (r.lat * br.splitSide > 0.5 && bp.d >= 6 && bp.d <= 85 && Math.abs(bp.horizLat) < br.halfW + 0.8);
      const wallCross = (Math.abs(r.lat) > this.halfW - 2.4 && Math.abs(bp.horizLat) < br.halfW + 1.8 && bp.d >= 3 && bp.d <= br.length - 3);
      if ((latIn && bp.d >= 3 && bp.d <= br.length - 3) || sideOverlap || wallCross) {
        if (Math.abs(bp.horizLat) < Math.abs(r.lat) || Math.abs(r.lat) > this.halfW - 2.2 || br.type === 'shortcut') {
          return { branch: br, proj: bp };
        }
      }
    }
    return null;
  }

  checkBranchExit(r) {
    const br = r.activeBranch;
    if (!br) return null;
    if (r.branchD >= br.length - 6) {
      const mp = this.project(r.x, r.y, r.z, -1, _mProj);
      if (Math.abs(mp.horizLat) < this.halfW + 2.0 && Math.abs(mp.y - r.y) < 3.8) return mp;
    }
    if (r.branchD > br.length - 48) {
      const mp = this.project(r.x, r.y, r.z, -1, _mProj);
      if (Math.abs(mp.horizLat) < this.halfW - 1.2 && Math.abs(mp.y - r.y) < 3.8) return mp;
    }
    if (r.branchD <= 6.0 && r.s < 0) {
      const mp = this.project(r.x, r.y, r.z, -1, _mProj);
      if (Math.abs(mp.horizLat) < this.halfW + 1.5 && Math.abs(mp.y - r.y) < 3.8) return mp;
    }
    return null;
  }

  checkTubeBranchEntry(r) {
    if (!this.isTube || !this.branches.length || r.activeBranch) return null;
    const L = this.length;
    const mp = this.project(r.x, r.y, r.z, r.hint ?? -1, _mTmp);
    const mainR = this.tubeRadiusAt(mp);
    for (const br of this.branches) {
      const dsSplit = Math.abs(((r.d - br.splitD + L * 1.5) % L) - L * 0.5);
      const dsMerge = Math.abs(((r.d - br.mergeD + L * 1.5) % L) - L * 0.5);
      if (dsSplit > 130 && dsMerge > 130) continue;
      const bp = br.project(r.x, r.y, r.z, -1, _mProj);
      if (Math.abs(bp.alongOff || 0) > 2.4) continue;
      if (bp.d < 3.5 || bp.d > br.length - 3.5) continue;
      const brR = br.tubeRadiusAt(bp);
      if (bp.radial > brR * 1.15) continue;
      const nearMouthOut = mp.radial >= mainR - 0.85 && bp.radial < brR + 0.65;
      const closerToBranch = bp.radial < mp.radial * 0.88 && bp.d >= 6 && bp.d <= br.length - 6;
      if (nearMouthOut || closerToBranch) {
        return { branch: br, proj: bp };
      }
    }
    return null;
  }

  checkTubeBranchExit(r) {
    const br = r.activeBranch;
    if (!this.isTube || !br) return null;
    const mp = this.project(r.x, r.y, r.z, -1, _mProj);
    const mainR = this.tubeRadiusAt(mp);
    if (r.branchD >= br.length - 3.5) {
      if (mp.radial < mainR + 2.5) return mp;
    }
    if (r.branchD > br.length - 68 && mp.radial < mainR * 0.86) {
      return mp;
    }
    if (r.branchD <= 4.0 && (r.s || 0) < 0 && mp.radial < mainR + 2.0) {
      return mp;
    }
    return null;
  }

  tubeIronWeightAt(f01) {
    if (!this.isTube || !this.ironPipe) return 0;
    const f = ((f01 % 1) + 1) % 1;
    const { fromF, toF, fadeF = 0.014 } = this.ironPipe;
    const wraps = fromF > toF;
    const inside = wraps ? (f >= fromF || f <= toF) : (f >= fromF && f <= toF);
    if (inside) return 1;
    const dist = (a, b) => {
      const df = Math.abs(a - b);
      return df > 0.5 ? 1 - df : df;
    };
    const dEdge = Math.min(dist(f, fromF), dist(f, toF));
    if (dEdge >= fadeF) return 0;
    return 1 - smoothstep01(0, fadeF, dEdge);
  }

  gravityScaleAt(dOrSample) {
    if (!this.gravityZones.length || !this.length) return 1;
    const L = this.length;
    const d = typeof dOrSample === 'object' && dOrSample !== null ? (dOrSample.d || 0) : Number(dOrSample || 0);
    const f = (((d % L) + L) % L) / L;
    let best = 1;
    for (const gz of this.gravityZones) {
      const f0 = gz.f0 ?? 0;
      const f1 = gz.f1 ?? 1;
      const fade = Math.max(0.004, gz.fade ?? 0.025);
      const scale = gz.scale ?? 0.4;
      const wraps = f0 > f1;
      const inside = wraps ? (f >= f0 || f <= f1) : (f >= f0 && f <= f1);
      let w = 0;
      if (inside) {
        const dIn0 = wraps ? (f >= f0 ? f - f0 : f + 1 - f0) : (f - f0);
        const dIn1 = wraps ? (f <= f1 ? f1 - f : f1 + 1 - f) : (f1 - f);
        w = smoothstep01(0, fade, Math.min(dIn0, dIn1));
      }
      const val = 1 + (scale - 1) * w;
      if (val < best) best = val;
    }
    return best;
  }

  isLowGravityAt(dOrSample) {
    return this.gravityScaleAt(dOrSample) < 0.72;
  }

  tubeRadiusAt(dOrSample) {
    if (!this.isTube || !this.tubeRadii) return this.tubeRadius;
    const N = this.N;
    if (typeof dOrSample === 'object' && dOrSample !== null && typeof dOrSample.i === 'number') {
      const i = ((dOrSample.i % N) + N) % N;
      const t = dOrSample.t;
      if (typeof t === 'number' && t > 0) {
        const j = (i + 1) % N;
        return this.tubeRadii[i] + (this.tubeRadii[j] - this.tubeRadii[i]) * t;
      }
      return this.tubeRadii[i];
    }
    const L = this.length;
    const d = ((Number(dOrSample || 0) % L) + L) % L;
    const f = d / this.ds;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    return this.tubeRadii[i] + (this.tubeRadii[j] - this.tubeRadii[i]) * t;
  }

  triggerTubeSpasm(d, duration = 4.6, strength = 1.45, radius = 44) {
    if (!this.isTube || !this.tubeUniforms) return;
    const L = this.length;
    const center01 = (((d % L) + L) % L) / L;
    const radius01 = radius / L;
    while (this.tubeSpasmSlots.length < 4) {
      this.tubeSpasmSlots.push({ center01: 0, strength: 0, radius01: 0.03, timeLeft: 0, totalDur: 1, elapsed: 0 });
    }
    let pick = this.tubeSpasmSlots[0];
    for (const s of this.tubeSpasmSlots) {
      if (s.timeLeft <= 0) { pick = s; break; }
      if (s.timeLeft < pick.timeLeft) pick = s;
    }
    pick.center01 = center01;
    pick.strength = strength;
    pick.radius01 = radius01;
    pick.timeLeft = duration;
    pick.totalDur = duration;
    pick.elapsed = 0;
  }

  resetTubeSpasms() {
    for (const s of this.tubeSpasmSlots) {
      s.timeLeft = 0;
      s.strength = 0;
      s.elapsed = 0;
    }
    if (this.tubeUniforms?.uSpasms) {
      for (const v of this.tubeUniforms.uSpasms.value) v.set(0, 0, 0.03, 0);
    }
    if (this.tubeUniforms?.uHasSpasm) this.tubeUniforms.uHasSpasm.value = 0;
  }

  updateTubeSpasms(dt) {
    if (!this.tubeUniforms?.uSpasms) return;
    const arr = this.tubeUniforms.uSpasms.value;
    let active = 0;
    for (let k = 0; k < 4; k++) {
      const s = this.tubeSpasmSlots[k];
      if (!s || s.timeLeft <= 0) {
        arr[k].set(0, 0, 0.03, 0);
        continue;
      }
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      s.elapsed += dt;
      const inEnv = Math.min(1, s.elapsed / 0.16);
      const outEnv = Math.min(1, s.timeLeft / Math.max(0.6, s.totalDur * 0.45));
      const amp = s.strength * inEnv * outEnv;
      arr[k].set(s.center01, amp, s.radius01, s.elapsed);
      if (amp > 0.001) active = 1;
    }
    if (this.tubeUniforms.uHasSpasm) this.tubeUniforms.uHasSpasm.value = active;
  }

  activeSpasmIntensityAt(d) {
    if (!this.isTube || !this.tubeSpasmSlots.length) return 0;
    const L = this.length;
    const f = (((d % L) + L) % L) / L;
    let maxI = 0;
    for (const s of this.tubeSpasmSlots) {
      if (s.timeLeft <= 0) continue;
      let df = Math.abs(f - s.center01);
      if (df > 0.5) df = 1 - df;
      const w = Math.exp(-(df * df) / Math.max(1e-5, s.radius01 * s.radius01));
      const outEnv = Math.min(1, s.timeLeft / Math.max(0.6, s.totalDur * 0.45));
      maxI = Math.max(maxI, w * outEnv * (s.strength / 1.45));
    }
    return maxI;
  }

  _key(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }

  // 距离 (x,z) 最近的主赛道采样点（maxDist 内），返回 {dist,i} 或 null
  _nearestMain(x, z, maxDist = 60) {
    const r = Math.ceil(maxDist / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = maxDist * maxDist, bi = -1;
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const arr = this.grid.get(this._key(cx + a, cz + b));
        if (!arr) continue;
        for (const i of arr) {
          const dx = this.px[i] - x, dz = this.pz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
    return bi < 0 ? null : { dist: Math.sqrt(best), i: bi };
  }

  // 距离 (x,z) 最近的赛道采样点（含主线与支线岔道，供植被避让与地形查距）
  nearest(x, z, maxDist = 60) {
    let best = this._nearestMain(x, z, maxDist);
    for (const br of this.branches) {
      const bn = br.nearest(x, z, maxDist);
      if (bn && (!best || bn.dist < best.dist)) best = bn;
    }
    return best;
  }

  // 遍历 maxDist 内所有采样点
  forEachNear(x, z, maxDist, fn) {
    const r = Math.ceil(maxDist / this.cell);
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    const md2 = maxDist * maxDist;
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const arr = this.grid.get(this._key(cx + a, cz + b));
        if (!arr) continue;
        for (const i of arr) {
          const dx = this.px[i] - x, dz = this.pz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < md2) fn(i, Math.sqrt(d2));
        }
      }
  }

  // 沿赛道距离 d 处的中心线状态
  sample(d, out = this._tmp) {
    const L = this.length;
    d = ((d % L) + L) % L;
    const f = d / this.ds;
    const i = Math.floor(f) % this.N;
    const j = (i + 1) % this.N;
    const t = f - Math.floor(f);
    out.i = i;
    out.t = t;
    out.d = d;
    out.x = this.px[i] + (this.px[j] - this.px[i]) * t;
    out.z = this.pz[i] + (this.pz[j] - this.pz[i]) * t;
    out.y = this.py[i] + (this.py[j] - this.py[i]) * t;
    const h = this.hd[i] + wrapAngle(this.hd[j] - this.hd[i]) * t;
    out.hd = h;
    out.tx = Math.sin(h);
    out.tz = Math.cos(h);
    out.rx = -out.tz;
    out.rz = out.tx;
    out.bank = this.bank[i] + (this.bank[j] - this.bank[i]) * t;
    out.slope = this.slope[i] + (this.slope[j] - this.slope[i]) * t;
    out.lat = 0;
    out.horizLat = 0;
    out.theta = 0;
    out.surfY = out.y;
    return out;
  }

  // 根据 (d 或 sample, 横向偏移 lat) 计算贴合路面/管道内壁的三维位置与欧拉角
  surfaceOffset(dOrSample, lat = 0, out = {}) {
    let s;
    if (typeof dOrSample === 'number') {
      s = this.sample(dOrSample, out);
    } else {
      s = dOrSample;
      out.i = s.i;
      out.d = s.d;
      out.x = s.x;
      out.y = s.y;
      out.z = s.z;
      out.hd = s.hd;
      out.tx = s.tx;
      out.tz = s.tz;
      out.rx = s.rx;
      out.rz = s.rz;
      out.bank = s.bank;
      out.slope = s.slope ?? this.slope[s.i];
    }
    if (this.isTube) {
      const R = this.tubeRadiusAt(s);
      const theta = lat / R;
      const horiz = R * Math.sin(theta);
      const yOff = R * (1 - Math.cos(theta));
      out.tubeR = R;
      out.lat = lat;
      out.theta = theta;
      out.horiz = horiz;
      out.x = s.x + s.rx * horiz;
      out.z = s.z + s.rz * horiz;
      out.surfY = s.y + yOff;
      out.y = out.surfY;
      out.rotX = -Math.atan(out.slope || 0);
      out.rotY = s.hd;
      out.rotZ = -s.bank - theta;
    } else {
      out.tubeR = this.tubeRadius;
      out.lat = lat;
      out.theta = 0;
      out.horiz = lat;
      out.x = s.x + s.rx * lat;
      out.z = s.z + s.rz * lat;
      out.surfY = s.y + lat * Math.sin(s.bank);
      out.y = out.surfY;
      out.rotX = -Math.atan(out.slope || 0);
      out.rotY = s.hd;
      out.rotZ = -s.bank;
    }
    return out;
  }

  // 获取圆形管道截面在 (d 或 sample, theta) 处的正交三维标架与贴壁坐标（支持完整 360 度及可变管径）
  tubeBasis(dOrSample, theta = 0, out = {}) {
    if (typeof dOrSample === 'number') {
      this.sample(dOrSample, out);
    } else {
      out.i = dOrSample.i;
      out.t = dOrSample.t;
      out.d = dOrSample.d;
      out.x = dOrSample.x;
      out.y = dOrSample.y;
      out.z = dOrSample.z;
      out.hd = dOrSample.hd;
      out.tx = dOrSample.tx;
      out.tz = dOrSample.tz;
      out.rx = dOrSample.rx;
      out.rz = dOrSample.rz;
      out.bank = dOrSample.bank;
      out.slope = dOrSample.slope ?? this.slope[dOrSample.i];
    }
    const R = this.tubeRadiusAt(out);
    const slope = out.slope || 0;
    const invTl = 1 / Math.hypot(out.tx, slope, out.tz);
    const Tx = out.tx * invTl;
    const Ty = slope * invTl;
    const Tz = out.tz * invTl;
    const Rx = out.rx;
    const Rz = out.rz;
    // U = R × T（垂直于 T 与水平右法线 Rx,0,Rz 的向上法线）
    const Ux = -Rz * Ty;
    const Uy = Rz * Tx - Rx * Tz;
    const Uz = Rx * Ty;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    // 朝向管轴内侧的法线 N_in（车辆本地 +Y）
    const Nx = -sinT * Rx + cosT * Ux;
    const Ny = cosT * Uy;
    const Nz = -sinT * Rz + cosT * Uz;
    // 表面左向 L_surf = N_in × T（车辆本地 +X）
    const Lx = -cosT * Rx - sinT * Ux;
    const Ly = -sinT * Uy;
    const Lz = -cosT * Rz - sinT * Uz;
    out.tubeR = R;
    out.Tx = Tx; out.Ty = Ty; out.Tz = Tz;
    out.Ux = Ux; out.Uy = Uy; out.Uz = Uz;
    out.Nx = Nx; out.Ny = Ny; out.Nz = Nz;
    out.Lx = Lx; out.Ly = Ly; out.Lz = Lz;
    out.tThetaX = -Lx; out.tThetaY = -Ly; out.tThetaZ = -Lz;
    out.theta = theta;
    out.lat = theta * R;
    out.surfX = out.x + Rx * (R * sinT);
    out.surfY = out.y + R * (1 - cosT);
    out.surfZ = out.z + Rz * (R * sinT);
    return out;
  }

  // 投影世界坐标到赛道；hint 为上次的采样序号（局部搜索），-1 表示全局搜索
  project(x, y, z, hint, out, skipJumpGap = false) {
    const N = this.N;
    let bi = 0, best = Infinity;
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) {
        const i = (hint + k + N) % N;
        if (skipJumpGap && this.jumpGap?.[i]) continue;
        const dx = this.px[i] - x, dz = this.pz[i] - z;
        const d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; }
      }
    }
    if (hint < 0 || best > 36 * 36) {
      best = Infinity;
      // 优先利用 2D 空间哈希（±3 格 ≈ ±48 米），把全局投影从 O(N) 降为 O(1)
      const cx = Math.floor(x / this.cell);
      const cz = Math.floor(z / this.cell);
      for (let gx = cx - 3; gx <= cx + 3; gx++) {
        for (let gz = cz - 3; gz <= cz + 3; gz++) {
          const arr = this.grid.get(this._key(gx, gz));
          if (!arr) continue;
          for (let a = 0; a < arr.length; a++) {
            const i = arr[a];
            if (skipJumpGap && this.jumpGap?.[i]) continue;
            const tubeC = this.isTube ? this.tubeRadii[i] : 0;
            const dx = this.px[i] - x, dz = this.pz[i] - z, dy = (this.py[i] + tubeC - y) * 2.5;
            const d2 = dx * dx + dz * dz + dy * dy;
            if (d2 < best) { best = d2; bi = i; }
          }
        }
      }
      if (!Number.isFinite(best)) {
        for (let i = 0; i < N; i++) {
          if (skipJumpGap && this.jumpGap?.[i]) continue;
          const tubeC = this.isTube ? this.tubeRadii[i] : 0;
          const dx = this.px[i] - x, dz = this.pz[i] - z, dy = (this.py[i] + tubeC - y) * 2.5;
          const d2 = dx * dx + dz * dz + dy * dy;
          if (d2 < best) { best = d2; bi = i; }
        }
      }
    }
    // 在 bi 前后两段上精确投影
    let i = bi;
    let j = (i + 1) % N;
    let ex = this.px[j] - this.px[i], ez = this.pz[j] - this.pz[i];
    let t = ((x - this.px[i]) * ex + (z - this.pz[i]) * ez) / (ex * ex + ez * ez);
    if (t < 0) {
      i = (bi - 1 + N) % N;
      j = bi;
      ex = this.px[j] - this.px[i];
      ez = this.pz[j] - this.pz[i];
      t = ((x - this.px[i]) * ex + (z - this.pz[i]) * ez) / (ex * ex + ez * ez);
    }
    t = clamp(t, 0, 1);
    const s = this.sample((i + t) * this.ds, out);
    const horizLat = (x - s.x) * s.rx + (z - s.z) * s.rz;
    s.horizLat = horizLat;
    if (this.isTube) {
      const R = this.tubeRadiusAt(s);
      const rY = y - (s.y + R);
      s.tubeR = R;
      s.radial = Math.hypot(horizLat, rY);
      const theta = Math.atan2(horizLat, -rY);
      s.theta = theta;
      s.lat = theta * R;
      s.surfX = s.x + s.rx * (R * Math.sin(theta));
      s.surfY = s.y + R * (1 - Math.cos(theta));
      s.surfZ = s.z + s.rz * (R * Math.sin(theta));
    } else {
      s.tubeR = this.tubeRadius;
      s.theta = 0;
      s.radial = 0;
      s.lat = horizLat;
      s.surfX = x;
      s.surfZ = z;
      s.surfY = s.y + s.lat * Math.sin(s.bank);
    }
    return s;
  }

  surfaceY(s, lat) {
    if (this.isTube) {
      const R = this.tubeRadiusAt(s);
      return s.y + R * (1 - Math.cos(lat / R));
    }
    return s.y + lat * Math.sin(s.bank);
  }
  find(x, z, hint = -1) { return this.project(x, 0, z, hint); }

  // 前方一段距离内的最大曲率（带符号：取绝对值最大的那个）
  curvAhead(d, range) {
    const N = this.N;
    const i0 = Math.floor((((d % this.length) + this.length) % this.length) / this.ds);
    const steps = Math.max(1, Math.floor(range / this.ds));
    let m = 0;
    for (let k = 0; k < steps; k += 2) {
      const c = this.curv[(i0 + k) % N];
      if (Math.abs(c) > Math.abs(m)) m = c;
    }
    return m;
  }

  // ---------- 网格构建 ----------
  build(theme, groundFn) {
    this.groundFn = groundFn;
    const group = new THREE.Group();
    const N = this.N, hw = this.halfW;
    const rows = N + 1;

    if (this.isTube) {
      this.buildTubeTrack(group, theme);
    } else {
      // 路面
      {
        const pos = new Float32Array(rows * 2 * 3), uv = new Float32Array(rows * 2 * 2);
        for (let r = 0; r < rows; r++) {
          const i = r % N;
          const sb = Math.sin(this.bank[i]);
          for (let s = 0; s < 2; s++) {
            const wob = this.noWalls
              ? (0.90 + 0.16 * Math.sin(i * 0.15 + s * 2.1) + 0.09 * Math.cos(i * 0.37 - s * 1.3))
              : 1.0;
            const lat = (s ? hw : -hw) * wob;
            const o = (r * 2 + s) * 3;
            pos[o] = this.px[i] + this.rx[i] * lat;
            pos[o + 1] = this.py[i] + lat * sb + (this.noWalls ? 0.04 : 0);
            pos[o + 2] = this.pz[i] + this.rz[i] * lat;
            uv[(r * 2 + s) * 2] = s;
            uv[(r * 2 + s) * 2 + 1] = (r * this.ds) / TEX_LEN;
          }
        }
        const idx = [];
        for (let r = 0; r < N; r++) {
          if (this.jumpGap[r] || this.jumpGap[(r + 1) % N]) continue;
          const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, b, c, b, d, c);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({
          map: roadTexture(theme.road),
          roughness: theme.roadRough ?? 0.85,
          metalness: theme.roadMetal ?? 0.0,
          polygonOffset: this.noWalls,
          polygonOffsetFactor: this.noWalls ? -1 : 0,
          polygonOffsetUnits: this.noWalls ? -1 : 0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.name = 'road';
        group.add(mesh);
      }

    // 悬崖人工石砌路基托裙（无围栏不挡车，但路面下方有厚实粗粝山石砌筑路基，显出高空峭壁筑路感）
    if (this.noWalls && this.canyonMode) {
      const posD = [], idxD = [];
      const push = (arr, x, y, z) => arr.push(x, y, z);
      for (let side = -1; side <= 1; side += 2) {
        const startD = posD.length / 3;
        for (let r = 0; r < rows; r++) {
          const i = r % N;
          const sb = Math.sin(this.bank[i]);
          const wob = 0.90 + 0.16 * Math.sin(i * 0.15 + (side > 0 ? 2.1 : 0)) + 0.09 * Math.cos(i * 0.37 - (side > 0 ? 1.3 : 0));
          const latOut = side * hw * wob;
          const yTop = this.py[i] + latOut * sb + 0.02;
          const baseDepth = this.bridge[i] ? 3.2 : 13.5;
          push(posD, this.px[i] + this.rx[i] * latOut, yTop, this.pz[i] + this.rz[i] * latOut);
          push(posD, this.px[i] + this.rx[i] * (latOut + side * (this.bridge[i] ? 0.5 : 2.6)), yTop - baseDepth, this.pz[i] + this.rz[i] * (latOut + side * (this.bridge[i] ? 0.5 : 2.6)));
        }
        for (let r = 0; r < N; r++) {
          const a = startD + r * 2, b = a + 2;
          if (side > 0) idxD.push(a, a + 1, b, b, a + 1, b + 1);
          else idxD.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      // 桥底封底，避免从低处仰望桥面透明
      const startB = posD.length / 3;
      for (let r = 0; r < rows; r++) {
        const i = r % N;
        const depth = this.bridge[i] ? 3.2 : 13.5;
        push(posD, this.px[i] - this.rx[i] * hw, this.py[i] - depth, this.pz[i] - this.rz[i] * hw);
        push(posD, this.px[i] + this.rx[i] * hw, this.py[i] - depth, this.pz[i] + this.rz[i] * hw);
      }
      for (let r = 0; r < N; r++) {
        const a = startB + r * 2, b = a + 2;
        idxD.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const gd = new THREE.BufferGeometry();
      gd.setAttribute('position', new THREE.Float32BufferAttribute(posD, 3));
      gd.setIndex(idxD);
      gd.computeVertexNormals();
      const deckMesh = new THREE.Mesh(gd, new THREE.MeshStandardMaterial({ color: theme.deckColor || 0x6f685c, roughness: 0.94, side: THREE.DoubleSide }));
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      group.add(deckMesh);
    }

    // 护栏 + 路基（无围栏自由野地地图跳过护栏与路基；悬崖外沿与跳台飞跃缺口不立实心高墙）
    if (!this.noWalls) {
      const th = 0.6, H = this.wallH, base = 1.6;
      const posW = [], uvW = [], idxW = [];
      const posD = [], idxD = [];
      const push = (arr, x, y, z) => arr.push(x, y, z);
      for (let side = -1; side <= 1; side += 2) {
        const startW = posW.length / 3;
        for (let r = 0; r < rows; r++) {
          const i = r % N;
          const sb = Math.sin(this.bank[i]);
          const latIn = side * hw, latOut = side * (hw + th);
          const yIn = this.py[i] + latIn * sb, yOut = this.py[i] + latOut * sb;
          const v = (side > 0 ? -1 : 1) * (r * this.ds) / WALL_TEX_LEN;
          // 内侧面 (底, 顶)
          push(posW, this.px[i] + this.rx[i] * latIn, yIn - 0.05, this.pz[i] + this.rz[i] * latIn);
          push(posW, this.px[i] + this.rx[i] * latIn, yIn + H, this.pz[i] + this.rz[i] * latIn);
          // 顶面外沿
          push(posW, this.px[i] + this.rx[i] * latOut, yOut + H, this.pz[i] + this.rz[i] * latOut);
          uvW.push(v, 0, v, 1, v, 1);
        }
        const openWall = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
          openWall[i] = (this.isMainWallOpenAt(i, side) || this.jumpGap[i] || this.isCliffDropAt(i, side)) ? 1 : 0;
        }
        for (let r = 0; r < N; r++) {
          const i = r % N, j = (r + 1) % N;
          if (openWall[i] || openWall[j]) continue;
          const a = startW + r * 3, b = a + 3;
          if (side < 0) {
            idxW.push(a, a + 1, b, b, a + 1, b + 1);
            idxW.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
          } else {
            idxW.push(a, b, a + 1, b, b + 1, a + 1);
            idxW.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
          }
        }
        // 外侧路基面（悬崖边依然保留路沿下方厚度，但不立高护栏）
        const startD = posD.length / 3;
        for (let r = 0; r < rows; r++) {
          const i = r % N;
          const sb = Math.sin(this.bank[i]);
          const latOut = side * (hw + th);
          const yOut = this.py[i] + latOut * sb;
          const topY = this.isCliffDropAt(i, side) ? yOut + 0.14 : yOut + H;
          push(posD, this.px[i] + this.rx[i] * latOut, topY, this.pz[i] + this.rz[i] * latOut);
          push(posD, this.px[i] + this.rx[i] * latOut, this.py[i] - base, this.pz[i] + this.rz[i] * latOut);
        }
        for (let r = 0; r < N; r++) {
          const i = r % N, j = (r + 1) % N;
          if (this.jumpGap[i] || this.jumpGap[j]) continue;
          if (this.isMainWallOpenAt(i, side) || this.isMainWallOpenAt(j, side)) continue;
          const a = startD + r * 2, b = a + 2;
          if (side > 0) idxD.push(a, a + 1, b, b, a + 1, b + 1);
          else idxD.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      // 路基底面
      const startB = posD.length / 3;
      for (let r = 0; r < rows; r++) {
        const i = r % N;
        const l = -(hw + th), rr = hw + th;
        push(posD, this.px[i] + this.rx[i] * l, this.py[i] - base, this.pz[i] + this.rz[i] * l);
        push(posD, this.px[i] + this.rx[i] * rr, this.py[i] - base, this.pz[i] + this.rz[i] * rr);
      }
      for (let r = 0; r < N; r++) {
        if (this.jumpGap[r] || this.jumpGap[(r + 1) % N]) continue;
        const a = startB + r * 2, b = a + 2;
        idxD.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const gw = new THREE.BufferGeometry();
      gw.setAttribute('position', new THREE.Float32BufferAttribute(posW, 3));
      gw.setAttribute('uv', new THREE.Float32BufferAttribute(uvW, 2));
      gw.setIndex(idxW);
      gw.computeVertexNormals();
      const wm = new THREE.MeshStandardMaterial({ map: wallTexture(theme.wall), roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
      const wall = new THREE.Mesh(gw, wm);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
      const gd = new THREE.BufferGeometry();
      gd.setAttribute('position', new THREE.Float32BufferAttribute(posD, 3));
      gd.setIndex(idxD);
      gd.computeVertexNormals();
      const dm = new THREE.MeshStandardMaterial({ color: theme.deckColor || 0x9a9aa2, roughness: 0.9, side: THREE.DoubleSide });
      const deck = new THREE.Mesh(gd, dm);
      deck.receiveShadow = true;
      deck.castShadow = true;
      group.add(deck);

      // 悬崖外沿稀疏矮警示桩（视觉提醒这是真能掉下去的绝壁悬崖边）
      if (this.hasCliffDrop) {
        const postMats = [];
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < N; i += 14) {
            if (!this.isCliffDropAt(i, side) || this.jumpGap[i] || this.isMainWallOpenAt(i, side)) continue;
            const lat = side * (hw + 0.25);
            const sb = Math.sin(this.bank[i]);
            postMats.push({
              x: this.px[i] + this.rx[i] * lat,
              y: this.py[i] + lat * sb + 0.42,
              z: this.pz[i] + this.rz[i] * lat,
              hd: this.hd[i],
            });
          }
        }
        if (postMats.length) {
          const pGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.85, 6);
          const pMat = new THREE.MeshStandardMaterial({ color: 0xff6a18, emissive: 0x551800, emissiveIntensity: 0.45, roughness: 0.5 });
          const inst = new THREE.InstancedMesh(pGeo, pMat, postMats.length);
          const m4 = new THREE.Matrix4();
          for (let k = 0; k < postMats.length; k++) {
            const pm = postMats[k];
            m4.makeTranslation(pm.x, pm.y, pm.z);
            inst.setMatrixAt(k, m4);
          }
          inst.instanceMatrix.needsUpdate = true;
          group.add(inst);
        }
      }
    }
    } // end !isTube

    // 弯心路肩（非管道且有护栏的普通赛道才铺，无围栏土路不铺红白赛车路肩）
    if (!this.isTube && !this.noWalls) {
      const pos = [], uv = [], idx = [];
      const cw = 1.3;
      const pt = {};
      for (let side = -1; side <= 1; side += 2) {
        let run = null;
        const flush = () => {
          if (!run || run.length < 8) { run = null; return; }
          const start = pos.length / 3;
          for (let k = 0; k < run.length; k++) {
            const i = run[k];
            const l0 = side * (hw - cw), l1 = side * hw;
            const sBase = { x: this.px[i], y: this.py[i], z: this.pz[i], rx: this.rx[i], rz: this.rz[i], bank: this.bank[i], slope: this.slope[i], hd: this.hd[i], i };
            const p0 = this.surfaceOffset(sBase, l0, pt);
            pos.push(p0.x - this.rx[i] * Math.sin(p0.theta) * 0.04, p0.surfY + Math.cos(p0.theta) * 0.04, p0.z - this.rz[i] * Math.sin(p0.theta) * 0.04);
            const p1 = this.surfaceOffset(sBase, l1, pt);
            pos.push(p1.x - this.rx[i] * Math.sin(p1.theta) * 0.04, p1.surfY + Math.cos(p1.theta) * 0.04, p1.z - this.rz[i] * Math.sin(p1.theta) * 0.04);
            const v = (k * this.ds) / 3.2;
            uv.push(side < 0 ? 1 : 0, v, side < 0 ? 0 : 1, v);
          }
          for (let k = 0; k < run.length - 1; k++) {
            const a = start + k * 2;
            if (side < 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
            else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
          run = null;
        };
        for (let i = 0; i < N; i++) {
          // 左转 curv>0，弯心在左侧 (side=-1)
          const inner = !this.jumpGap[i] && this.curv[i] * -side > 0.011;
          if (inner) (run ||= []).push(i);
          else flush();
        }
        flush();
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.MeshStandardMaterial({
          map: curbTexture(theme.curbA, theme.curbB),
          roughness: 0.7,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(g, m);
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }

    // 起终点线
    group.add(this.roadDecal(0, 0, hw * 2 - 0.6, 3.2, new THREE.MeshStandardMaterial({
      map: (() => { const t = checkerTexture(theme.checkerA || '#111', theme.checkerB || '#fff', 16, 2).clone(); t.needsUpdate = true; return t; })(),
      roughness: 0.6,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    })));

    // 加速带（普通路面超级显眼铺面 + 靠边斜坡贴合加速带，不在旁边加围栏或立柱）
    this.boostPads = [];
    this.boostTextures = [];
    if (theme.boostPads) {
      const boostHex = theme.boostColor || '#27c7ff';
      const boostColor = new THREE.Color(boostHex);
      const tex = boostPadTexture(boostHex);
      const sideTex = sideBoostPadTexture(boostHex);
      this.boostTextures.push(tex, sideTex);

      const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, metalness: 0.65, roughness: 0.3, side: THREE.DoubleSide });
      const glowBorderMat = new THREE.MeshBasicMaterial({
        color: boostColor,
        transparent: true,
        opacity: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      const padMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: false,
        color: new THREE.Color(1.5, 1.5, 1.5),
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      const sidePadMat = new THREE.MeshBasicMaterial({
        map: sideTex,
        transparent: false,
        color: new THREE.Color(1.55, 1.55, 1.55),
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        toneMapped: false,
        side: THREE.DoubleSide,
      });

      for (const bp of theme.boostPads) {
        const targetTrack = bp.branch ? (this.branchById(bp.branch) || this) : this;
        const d = bp.at ? targetTrack.dAt(bp.at[0], bp.at[1]) : bp.f * targetTrack.length;
        const side = bp.side ? Math.sign(bp.side) : 0;
        if (side !== 0) {
          const rampW = bp.width || 3.8;
          const len = bp.len || 15;
          const rampH = 0.88;
          const latCenter = side * (targetTrack.halfW - rampW * 0.5);
          this.buildSideBoostPad(group, d, side, rampW, len, rampH, sidePadMat, frameMat, targetTrack);
          this.boostPads.push({
            branch: bp.branch || null,
            trackObj: targetTrack,
            d,
            side,
            lat: latCenter,
            rampW,
            rampH,
            len,
            halfW: rampW * 0.5,
            mat: sidePadMat,
          });
        } else {
          const width = bp.width || 6.0;
          const len = bp.len || 12.5;
          const lat = bp.lat || 0;
          this.buildRoadBoostPad(group, d, lat, width, len, padMat, frameMat, glowBorderMat, targetTrack);
          this.boostPads.push({
            branch: bp.branch || null,
            trackObj: targetTrack,
            d,
            side: 0,
            lat,
            len,
            halfW: width * 0.5 + 0.1,
            mat: padMat,
          });
        }
      }
    }

    // 红绿灯 + 人行横道
    this.trafficLights = [];
    if (theme.trafficLights && theme.trafficLights.length) {
      const cwTex = crosswalkTexture();
      const postMat = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.45, metalness: 0.65 });
      const boxMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.5, metalness: 0.4 });
      const hoodMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.6, side: THREE.DoubleSide });
      const s = {};
      for (const tl of theme.trafficLights) {
        const d = tl.at ? this.dAt(tl.at[0], tl.at[1]) : tl.f * this.length;
        this.sample(d, s);
        const cwMat = new THREE.MeshStandardMaterial({
          map: cwTex,
          transparent: true,
          roughness: 0.72,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        const cwMesh = this.roadDecal(d - 3.6, 0, hw * 2 - 0.8, 7.6, cwMat);
        group.add(cwMesh);

        const gantry = new THREE.Group();
        gantry.position.set(s.x, s.y, s.z);
        gantry.rotation.y = s.hd;

        const span = hw * 2 + 2.6;
        const beamH = 8.4;
        const postGeo = new THREE.CylinderGeometry(0.28, 0.34, beamH + 0.6, 10);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(side * (hw + 1.3), (beamH + 0.6) * 0.5 - 0.3, 0);
          post.castShadow = true;
          gantry.add(post);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 0.55, 0.55), postMat);
        beam.position.set(0, beamH, 0);
        beam.castShadow = true;
        gantry.add(beam);

        const housing = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.75, 0.85), boxMat);
        housing.position.set(0, beamH + 0.1, 0);
        housing.castShadow = true;
        gantry.add(housing);

        const screen = createTrafficCountdownTex();
        const screenMat = new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false });
        for (const zDir of [-1, 1]) {
          const board = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.3), screenMat);
          board.position.set(0, beamH + 0.1, zDir * 0.44);
          if (zDir < 0) board.rotation.y = Math.PI;
          gantry.add(board);
        }

        const redMat = new THREE.MeshStandardMaterial({ color: 0x2b0a0f, emissive: 0xff1e38, emissiveIntensity: 0.05, roughness: 0.3 });
        const yellowMat = new THREE.MeshStandardMaterial({ color: 0x2b2006, emissive: 0xffc820, emissiveIntensity: 0.05, roughness: 0.3 });
        const greenMat = new THREE.MeshStandardMaterial({ color: 0x072914, emissive: 0x1eff6a, emissiveIntensity: 3.4, roughness: 0.3 });

        const lampGeo = new THREE.CircleGeometry(0.46, 20);
        const hoodGeo = new THREE.CylinderGeometry(0.50, 0.50, 0.55, 14, 1, true, -Math.PI * 0.15, Math.PI * 1.3);
        const lampDefs = [
          { dx: -1.15, mat: redMat },
          { dx: 0, mat: yellowMat },
          { dx: 1.15, mat: greenMat },
        ];
        for (const sideX of [-3.9, 3.9]) {
          for (const zDir of [-1, 1]) {
            for (const ld of lampDefs) {
              const lx = sideX + ld.dx * (zDir < 0 ? -1 : 1);
              const disc = new THREE.Mesh(lampGeo, ld.mat);
              disc.position.set(lx, beamH + 0.1, zDir * 0.45);
              if (zDir < 0) disc.rotation.y = Math.PI;
              gantry.add(disc);
              if (zDir < 0) {
                const hood = new THREE.Mesh(hoodGeo, hoodMat);
                hood.rotation.x = Math.PI / 2;
                hood.rotation.z = Math.PI / 2;
                hood.position.set(lx, beamH + 0.1, -0.68);
                gantry.add(hood);
              }
            }
          }
        }

        group.add(gantry);
        const offset = tl.offset || 0;
        const initMod = ((offset % 60) + 60) % 60;
        const initPhase = initMod < 45 ? 'green' : initMod < 48 ? 'yellow' : 'red';
        const initSec = initPhase === 'green' ? Math.ceil(45 - initMod) : initPhase === 'yellow' ? Math.ceil(48 - initMod) : Math.ceil(60 - initMod);
        redMat.emissiveIntensity = initPhase === 'red' ? 3.8 : 0.05;
        yellowMat.emissiveIntensity = initPhase === 'yellow' ? 3.6 : 0.05;
        greenMat.emissiveIntensity = initPhase === 'green' ? 3.4 : 0.05;
        screen.update(initPhase, initSec);

        this.trafficLights.push({
          d,
          offset,
          time: offset,
          phase: initPhase,
          leftSec: initSec,
          redMat,
          yellowMat,
          greenMat,
          screen,
        });
      }
    }

    // 隧道（圆形管道本身即全封闭）
    if (!this.isTube && theme.tunnels)
      for (const tn of theme.tunnels) {
        let d0 = tn.from ? this.dAt(tn.from[0], tn.from[1]) : tn.f0 * this.length;
        let d1 = tn.to ? this.dAt(tn.to[0], tn.to[1]) : tn.f1 * this.length;
        if (d1 < d0) d1 += this.length;
        group.add(this.buildTunnel(d0, d1, theme, tn));
      }

    // 真实高耸山体三维地块（带隧道穿孔切口与山脊岩草渐变）
    if (!this.isTube && this.mountainPeaks.length) {
      this.buildMountainMassifs(group, theme);
    }

    // 岔路支线 / 180度漂移窄幅近道 / 管道细洞岔道
    if (this.branches.length) {
      if (this.isTube) this.buildTubeBranches(group, theme);
      else this.buildBranches(group, theme, groundFn);
    }

    // 路肩人行道（桥段及圆形管道不铺）
    if (!this.isTube && theme.shoulder) group.add(this.buildShoulders(theme.shoulder));
    // 桥墩（圆形管道无室外地形）
    if (!this.isTube && groundFn) group.add(this.buildPillars(groundFn, theme));

    this.group = group;
    return group;
  }

  // 圆形封闭管道跑道（直铁管起终点通道刚性铆接铁壁 + 有机肠腔 360 度蠕动粘膜褶皱 + 底部防晕车胃线 + 分段视锥剔除 + 岔洞/胃穿孔平滑曲面融合）
  buildTubeTrack(group, theme) {
    const rowsD = Math.max(Math.round(this.length / 2.2), Math.round(this.N * 0.68));
    const M = 36;
    const FILLET_K = 5.0;
    const FADE_DIST = FILLET_K * 1.45;
    this.tubeChunks = [];
    const vertCount = (rowsD + 1) * (M + 1);
    const pos = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const phaseAttr = new Float32Array(vertCount);
    const metalAttr = new Float32Array(vertCount);
    const bottomArcAttr = new Float32Array(vertCount);
    const worldDAttr = new Float32Array(vertCount);
    const inNormAttr = new Float32Array(vertCount * 3);
    const ringMetal = new Float32Array(rowsD + 1);
    const ringR = new Float32Array(rowsD + 1);
    const sTmp = {};

    const foldCount = Math.max(1, Math.round(this.length / 3.2));
    const periCount = Math.max(1, Math.round(this.length / 22.0));
    const foldLoops = foldCount * Math.PI * 2;
    const periLoops = periCount * Math.PI * 2;
    const texRepV = Math.max(1, Math.round(this.length / TEX_LEN));

    // 预备支管岔洞与胃穿孔天窗融合裁切参数
    const L = this.length;
    const brMouths = this.branches.map((br) => ({
      br,
      splitD: br.splitD,
      mergeD: br.mergeD,
    }));
    const holes = (this.perforations || []).map((h) => ({
      d: (((h.f || 0) % 1) + 1) % 1 * L,
      theta: h.theta ?? -Math.PI * 0.72,
      rd: Math.max(4, h.rd || 14),
      rx: Math.max(4, h.rx || 11),
    }));
    const _bProj = {};
    const _mProj2 = {};

    // 支管埋入主腔端头的同心微缩收口，确保主壁与支壁隐式曲面完全一致且不在主腔底面切出退化细缝
    const branchCutRadius = (br, bd) => {
      const dEdge = Math.min(bd, br.length - bd);
      return br.tubeRadius - 0.75 * (1 - smoothstep01(3.0, 14.0, dEdge));
    };

    // 支管圆柱隐式有符号距离：>0 在支管外（保留主壁），<0 在支管内（切开洞口）
    const evalBranchPhi = (br, x, y, z, hint, outP) => {
      const bp = br.project(x, y, z, hint, outP);
      const rCut = branchCutRadius(br, bp.d);
      const dRad = bp.radial - rCut;
      const ao = bp.alongOff || 0;
      if (bp.d <= 0.05 && ao < -0.01) {
        const cap = -ao;
        return dRad < 0 ? cap : Math.hypot(dRad, cap);
      }
      if (bp.d >= br.length - 0.05 && ao > 0.01) {
        const cap = ao;
        return dRad < 0 ? cap : Math.hypot(dRad, cap);
      }
      return dRad;
    };

    // 沿原三角形边做精确零点细化 + 纯径向贴合交线（绝不沿切线滑过顶点，保证零翻转零缝隙）
    let _snapMHint = -1;
    let _snapBHint = -1;
    const refineEdgeToSeam = (br, ax, ay, az, bx, by, bz, tInit, onMain, outPt) => {
      let t = clamp(tInit, 0.005, 0.995);
      // 2 步割线/牛顿沿边求根，把点精确锁定在交线零等值面上且严格留在边内部
      let tLo = 0, tHi = 1;
      const evalS = (tt) => {
        const px = ax + (bx - ax) * tt;
        const py = ay + (by - ay) * tt;
        const pz = az + (bz - az) * tt;
        if (onMain) {
          const v = evalBranchPhi(br, px, py, pz, _snapBHint, _bProj);
          _snapBHint = _bProj.i;
          return v;
        }
        const mp = this.project(px, py, pz, _snapMHint, _mProj2);
        _snapMHint = mp.i;
        return mp.radial - this.tubeRadiusAt(mp);
      };
      const vLo = evalS(0);
      for (let it = 0; it < 3; it++) {
        const vm = evalS(t);
        if ((vm >= 0) === (vLo >= 0)) tLo = t; else tHi = t;
        t = (tLo + tHi) * 0.5;
      }
      outPt[0] = ax + (bx - ax) * t;
      outPt[1] = ay + (by - ay) * t;
      outPt[2] = az + (bz - az) * t;
      // 仅沿自身圆柱纯法向做微小贴面（约 0.02 米），消除弦差且绝不引起切向翻转
      if (onMain) {
        const mp = this.project(outPt[0], outPt[1], outPt[2], _snapMHint, _mProj2);
        _snapMHint = mp.i;
        const eM = clamp(mp.radial - this.tubeRadiusAt(mp), -0.25, 0.25);
        const sM = Math.sin(mp.theta), cM = Math.cos(mp.theta);
        outPt[0] -= eM * mp.rx * sM;
        outPt[1] += eM * cM;
        outPt[2] -= eM * mp.rz * sM;
      } else {
        const bp = br.project(outPt[0], outPt[1], outPt[2], _snapBHint, _bProj);
        _snapBHint = bp.i;
        const eB = clamp(bp.radial - branchCutRadius(br, bp.d), -0.25, 0.25);
        const sB = Math.sin(bp.theta), cB = Math.cos(bp.theta);
        outPt[0] -= eB * bp.rx * sB;
        outPt[1] += eB * cB;
        outPt[2] -= eB * bp.rz * sB;
      }
      return t;
    };

    // 预记录每个主壁顶点的最近支管隐式距离与所属支管（便于精确平滑褶皱过渡与三角形级裁剪）
    const vBranchPhi = new Float32Array(vertCount);
    const vBranchIdx = new Int16Array(vertCount);
    vBranchPhi.fill(999);
    vBranchIdx.fill(-1);
    const vPerfPhi = new Float32Array(vertCount);
    vPerfPhi.fill(999);
    const brHints = new Int32Array(brMouths.length);
    brHints.fill(-1);

    for (let r = 0; r <= rowsD; r++) {
      const p01 = (r % rowsD) / rowsD;
      const d = p01 * L;
      const s = this.sample(d, sTmp);
      const R = this.tubeRadiusAt(s);
      const wMetal = this.tubeIronWeightAt(p01);
      ringMetal[r] = wMetal;
      ringR[r] = R;
      const worldD = (r / rowsD) * L;

      // 先对整环中心做一次粗筛（跳过不靠近支管的环，提速 5 倍以上）
      let rowBranches = null;
      if (wMetal < 0.35 && brMouths.length) {
        for (let idx = 0; idx < brMouths.length; idx++) {
          const bm = brMouths[idx];
          let dS = Math.abs(d - bm.splitD); if (dS > L * 0.5) dS = L - dS;
          let dM = Math.abs(d - bm.mergeD); if (dM > L * 0.5) dM = L - dM;
          if (dS < 115 || dM < 115) {
            const cPhi = evalBranchPhi(bm.br, s.x, s.y + R, s.z, brHints[idx], _bProj);
            brHints[idx] = _bProj.i;
            if (cPhi < R + FADE_DIST + 4.0) {
              if (!rowBranches) rowBranches = [];
              rowBranches.push(idx);
            }
          }
        }
      }
      const rowHoles = wMetal < 0.25 && holes.length
        ? holes.filter((h) => {
          let dd = Math.abs(d - h.d); if (dd > L * 0.5) dd = L - dd;
          return dd <= h.rd * 1.45;
        })
        : null;

      for (let m = 0; m <= M; m++) {
        // a 从 -π (管顶) -> 0 (底面正中) -> +π (管顶)
        const a = -Math.PI + (m / M) * Math.PI * 2;
        const sinA = Math.sin(a), cosA = Math.cos(a);
        const baseX = s.x + s.rx * (R * sinA);
        const baseY = s.y + R * (1 - cosA);
        const baseZ = s.z + s.rz * (R * sinA);

        const vIdx = r * (M + 1) + m;
        let foldScale = 1.0;

        if (rowBranches) {
          let bestPhi = 999;
          let bestBi = -1;
          for (let k = 0; k < rowBranches.length; k++) {
            const bi = rowBranches[k];
            const phi = evalBranchPhi(brMouths[bi].br, baseX, baseY, baseZ, brHints[bi], _bProj);
            brHints[bi] = _bProj.i;
            if (phi < bestPhi) {
              bestPhi = phi;
              bestBi = bi;
            }
          }
          vBranchPhi[vIdx] = bestPhi;
          vBranchIdx[vIdx] = bestBi;
          if (bestPhi < FADE_DIST) {
            foldScale = Math.min(foldScale, smoothstep01(0, FILLET_K * 1.25, Math.max(0, bestPhi)));
          }
        }

        if (rowHoles && rowHoles.length) {
          const midA = wrapAngle(a);
          let bestP = 999;
          for (let hk = 0; hk < rowHoles.length; hk++) {
            const h = rowHoles[hk];
            let dd = Math.abs(d - h.d); if (dd > L * 0.5) dd = L - dd;
            const dTh = wrapAngle(midA - h.theta);
            const pVal = (dd / h.rd) ** 2 + ((dTh * R) / h.rx) ** 2 - 1.0;
            if (pVal < bestP) bestP = pVal;
          }
          vPerfPhi[vIdx] = bestP;
          if (bestP < 0.75) {
            foldScale = Math.min(foldScale, smoothstep01(0, 0.75, Math.max(0, bestP)));
          }
        }

        const wobble =
          Math.sin(a * 6 + Math.cos(p01 * foldLoops * 0.25)) * 0.34 +
          Math.sin(a * 15 - p01 * foldLoops * 0.125) * 0.14;
        const foldWave = 0.5 + 0.5 * Math.sin(p01 * foldLoops + wobble);
        // 肠肉褶皱凹槽向外凹出，岔口融合区与铁管通道平滑归零保证零缝对接
        const fleshRad = R + ((1 - Math.pow(foldWave, 1.35)) * 0.44 - 0.03) * foldScale;
        const ironRad = R - 0.02;
        const rad = fleshRad + (ironRad - fleshRad) * wMetal;
        const horiz = rad * sinA;
        const yOff = R - rad * cosA;

        pos[vIdx * 3] = s.x + s.rx * horiz;
        pos[vIdx * 3 + 1] = s.y + yOff;
        pos[vIdx * 3 + 2] = s.z + s.rz * horiz;
        uv[vIdx * 2] = (m / M) * 3;
        uv[vIdx * 2 + 1] = (r / rowsD) * texRepV;
        phaseAttr[vIdx] = r / rowsD;
        metalAttr[vIdx] = wMetal;
        bottomArcAttr[vIdx] = a * R;
        worldDAttr[vIdx] = worldD;
        inNormAttr[vIdx * 3] = -s.rx * sinA;
        inNormAttr[vIdx * 3 + 1] = cosA;
        inNormAttr[vIdx * 3 + 2] = -s.rz * sinA;
      }
    }

    // 在完整未裁切的连续管道上一次性算好无缝平滑法线（避免裁切边界法线偏折）
    const fullIdx = new Uint32Array(rowsD * M * 6);
    let fiPtr = 0;
    for (let r = 0; r < rowsD; r++) {
      for (let m = 0; m < M; m++) {
        const a = r * (M + 1) + m;
        const b = a + M + 1;
        const c = a + 1;
        const dIdx = b + 1;
        fullIdx[fiPtr++] = a; fullIdx[fiPtr++] = c; fullIdx[fiPtr++] = b;
        fullIdx[fiPtr++] = c; fullIdx[fiPtr++] = dIdx; fullIdx[fiPtr++] = b;
      }
    }
    const normGeo = new THREE.BufferGeometry();
    normGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    normGeo.setIndex(new THREE.BufferAttribute(fullIdx, 1));
    normGeo.computeVertexNormals();
    const fullNormals = normGeo.attributes.normal.array;
    normGeo.dispose();

    const tex = roadTexture(theme.road);
    tex.repeat.set(1, 1);
    const normTex = intestineNormalTexture();
    const uniforms = {
      uTime: { value: 0 },
      uPScale: { value: periLoops },
      uRScale: { value: foldLoops },
      uHasSpasm: { value: 0 },
      uLightPos: { value: new THREE.Vector3(0, 12, 0) },
      uLightCol: { value: new THREE.Color(0xffcfc4) },
      uSpasms: {
        value: [
          new THREE.Vector4(0, 0, 0.03, 0),
          new THREE.Vector4(0, 0, 0.03, 0),
          new THREE.Vector4(0, 0, 0.03, 0),
          new THREE.Vector4(0, 0, 0.03, 0),
        ],
      },
    };
    this.tubeUniforms = uniforms;

    // 使用轻量高帧率 MeshPhongMaterial 替代全 PBR + 环境立方体贴图，保留法线凹凸与湿滑粘膜高光 + 零开销解析车灯补光
    const mat = new THREE.MeshPhongMaterial({
      map: tex,
      normalMap: normTex,
      normalScale: new THREE.Vector2(1.35, 1.35),
      specular: new THREE.Color(0x6e3542),
      shininess: 36,
      emissive: new THREE.Color(0x1f080d),
      emissiveIntensity: 0.45,
      side: THREE.FrontSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uPScale = uniforms.uPScale;
      shader.uniforms.uRScale = uniforms.uRScale;
      shader.uniforms.uHasSpasm = uniforms.uHasSpasm;
      shader.uniforms.uLightPos = uniforms.uLightPos;
      shader.uniforms.uLightCol = uniforms.uLightCol;
      shader.uniforms.uSpasms = uniforms.uSpasms;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aPhase;
attribute float aMetal;
attribute float aBottomArc;
attribute float aWorldD;
attribute vec3 aInNormal;
varying float vBottomArc;
varying float vWorldD;
varying vec3 vTubeWorldPos;
uniform float uTime;
uniform float uPScale;
uniform float uRScale;
uniform float uHasSpasm;
uniform vec4 uSpasms[4];`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vBottomArc = aBottomArc;
vWorldD = aWorldD;
float pWave = sin(aPhase * uPScale - uTime * 2.4);
float pSqueeze = smoothstep(-0.15, 1.0, pWave);
float pRing = 0.5 + 0.5 * sin(aPhase * uRScale - uTime * 3.6);
float squeeze = pSqueeze * (0.14 + 0.34 * pRing);
float spasmDisp = 0.0;
if (uHasSpasm > 0.5) {
  for (int k = 0; k < 4; k++) {
    vec4 sp = uSpasms[k];
    if (sp.y > 0.001) {
      float pd = abs(aPhase - sp.x);
      pd = min(pd, 1.0 - pd);
      float span = max(0.001, sp.z * 2.6);
      if (pd < span) {
        float u = pd / span;
        float m = 1.0 - u * u;
        float mask = m * m * m;
        float wave = sin(pd * 120.0 - sp.w * 15.5);
        spasmDisp += mask * sp.y * (0.76 + 0.78 * wave);
      }
    }
  }
}
float gRidge = max(0.0, 1.0 - aBottomArc * aBottomArc * 0.75) * 0.045;
transformed += aInNormal * ((squeeze + spasmDisp + gRidge) * (1.0 - aMetal));
vTubeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vBottomArc;
varying float vWorldD;
varying vec3 vTubeWorldPos;
uniform vec3 uLightPos;
uniform vec3 uLightCol;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float gAbs = abs(vBottomArc);
float gBorder = smoothstep(1.48, 1.05, gAbs) * (1.0 - smoothstep(0.90, 0.68, gAbs));
float gCore = smoothstep(0.92, 0.50, gAbs);
float gSpine = smoothstep(0.28, 0.07, gAbs);
float gChevP = fract((vWorldD - gAbs * 1.25) / 7.5);
float gChev = smoothstep(0.72, 0.48, gAbs) * smoothstep(0.05, 0.14, gChevP) * (1.0 - smoothstep(0.24, 0.36, gChevP));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.30, gBorder * 0.90);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.88, 0.54), gCore * 0.90);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.80), max(gSpine * 0.65, gChev * 0.92));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
vec3 tDv = uLightPos - vTubeWorldPos;
float tAtt = 1.0 / (1.0 + dot(tDv, tDv) * 0.00032);
totalEmissiveRadiance += diffuseColor.rgb * (0.28 + uLightCol * tAtt * 0.68) + vec3(0.42, 0.36, 0.14) * gCore + vec3(0.34, 0.30, 0.11) * gChev;`,
        );
    };
    mat.customProgramCacheKey = () => 'intestine-tube-peristalsis-phong-v5';
    this.tubeMat = mat;

    const ironTex = ironPipeTexture();
    const ironNorm = ironPipeNormalTexture();
    const ironMat = new THREE.MeshPhongMaterial({
      map: ironTex,
      normalMap: ironNorm,
      normalScale: new THREE.Vector2(1.15, 1.15),
      specular: new THREE.Color(0x88a4be),
      shininess: 64,
      emissive: new THREE.Color(0x182534),
      emissiveIntensity: 0.42,
      side: THREE.FrontSide,
    });
    ironMat.onBeforeCompile = (shader) => {
      shader.uniforms.uLightPos = uniforms.uLightPos;
      shader.uniforms.uLightCol = uniforms.uLightCol;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aBottomArc;
attribute float aWorldD;
varying float vBottomArc;
varying float vWorldD;
varying vec3 vIronWorldPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vBottomArc = aBottomArc;
vWorldD = aWorldD;
vIronWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vBottomArc;
varying float vWorldD;
varying vec3 vIronWorldPos;
uniform vec3 uLightPos;
uniform vec3 uLightCol;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float iAbs = abs(vBottomArc);
float iEdge = smoothstep(1.15, 0.85, iAbs) * (1.0 - smoothstep(0.72, 0.56, iAbs));
float iF = fract(vWorldD / 7.5);
float iDash = smoothstep(0.04, 0.10, iF) * (1.0 - smoothstep(0.56, 0.64, iF));
float iLine = smoothstep(0.68, 0.48, iAbs) * (0.45 + 0.55 * iDash);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.08, 0.10), iEdge * 0.85);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.86, 0.28), iLine * 0.92);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
vec3 iDv = uLightPos - vIronWorldPos;
float iAtt = 1.0 / (1.0 + dot(iDv, iDv) * 0.00032);
totalEmissiveRadiance += diffuseColor.rgb * (0.18 + uLightCol * iAtt * 0.55) + vec3(0.42, 0.34, 0.08) * iLine;`,
        );
    };
    ironMat.customProgramCacheKey = () => 'intestine-iron-pipe-phong-v3';

    // 对主壁与支壁施加完全对称的二次贝塞尔有机圆角融合 + 共用交线法线插值 + 交线蠕动归零（严格保雅可比 > 0 零翻转）
    let _filMHint = -1;
    let _filBHint = -1;
    const applySymmetricFillet = (pArr, nArr, inArr, idx, br, distOut) => {
      const i3 = idx * 3;
      const px = pArr[i3], py = pArr[i3 + 1], pz = pArr[i3 + 2];
      const mp = this.project(px, py, pz, _filMHint, _mProj2);
      _filMHint = mp.i;
      const bp = br.project(px, py, pz, _filBHint, _bProj);
      _filBHint = bp.i;
      const sM = Math.sin(mp.theta), cM = Math.cos(mp.theta);
      const nMx = mp.rx * sM, nMy = -cM, nMz = mp.rz * sM;
      const sB = Math.sin(bp.theta), cB = Math.cos(bp.theta);
      const nBx = bp.rx * sB, nBy = -cB, nBz = bp.rz * sB;
      const cosA = clamp(nMx * nBx + nMy * nBy + nMz * nBz, -0.5, 1.0);
      const w = clamp(1 - distOut / FILLET_K, 0, 1);
      if (w > 0) {
        // 锐角夹缝处按 (1 - cosA) 上限 1.0 且系数 0.16*K，确保双向切线连续且绝不折返翻转
        const disp = (FILLET_K * 0.16) * Math.min(1.0, 1 - cosA) * (w * w);
        pArr[i3] = px + disp * (nMx + nBx);
        pArr[i3 + 1] = py + disp * (nMy + nBy);
        pArr[i3 + 2] = pz + disp * (nMz + nBz);

        let bx = -(nMx + nBx), by = -(nMy + nBy), bz = -(nMz + nBz);
        const bLen = Math.hypot(bx, by, bz);
        if (bLen > 1e-4) {
          bx /= bLen; by /= bLen; bz /= bLen;
          const nw = w * w * (3 - 2 * w);
          let nx = nArr[i3] + (bx - nArr[i3]) * nw;
          let ny = nArr[i3 + 1] + (by - nArr[i3 + 1]) * nw;
          let nz = nArr[i3 + 2] + (bz - nArr[i3 + 2]) * nw;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nArr[i3] = nx / nLen;
          nArr[i3 + 1] = ny / nLen;
          nArr[i3 + 2] = nz / nLen;
        }
      }
      const periFade = smoothstep01(0, FADE_DIST, distOut);
      inArr[i3] *= periFade;
      inArr[i3 + 1] *= periFade;
      inArr[i3 + 2] *= periFade;
    };

    // 共享给 buildTubeBranches，保证主壁与支壁使用完全一致的沿边求根与圆角融合算法
    this._tubeJunctionOps = {
      FILLET_K,
      FADE_DIST,
      branchCutRadius,
      refineEdgeToSeam,
      applySymmetricFillet,
    };

    // 分 24 段构造视锥可剔除管壁块；跨岔洞/天窗轮廓的三角形按精确零等值面切分并平滑圆角融合
    const CHUNKS = 24;
    const ringStride = M + 1;
    const _ptTmp = [0, 0, 0];

    for (let cId = 0; cId < CHUNKS; cId++) {
      const r0 = Math.floor((cId * rowsD) / CHUNKS);
      const r1 = cId === CHUNKS - 1 ? rowsD : Math.floor(((cId + 1) * rowsD) / CHUNKS);
      const vStart = r0 * ringStride;
      const vEnd = (r1 + 1) * ringStride;
      const baseLen = vEnd - vStart;

      // 拷贝本段基础顶点并支持按需追加精确裁切边界顶点
      const cPos = Array.from(pos.subarray(vStart * 3, vEnd * 3));
      const cNorm = Array.from(fullNormals.subarray(vStart * 3, vEnd * 3));
      const cUv = Array.from(uv.subarray(vStart * 2, vEnd * 2));
      const cPhase = Array.from(phaseAttr.subarray(vStart, vEnd));
      const cMetal = Array.from(metalAttr.subarray(vStart, vEnd));
      const cBottomArc = Array.from(bottomArcAttr.subarray(vStart, vEnd));
      const cWorldD = Array.from(worldDAttr.subarray(vStart, vEnd));
      const cInNorm = Array.from(inNormAttr.subarray(vStart * 3, vEnd * 3));
      const cBrPhi = Array.from(vBranchPhi.subarray(vStart, vEnd));
      const cBrIdx = Array.from(vBranchIdx.subarray(vStart, vEnd));
      const cPerfPhi = Array.from(vPerfPhi.subarray(vStart, vEnd));
      let curVCount = baseLen;

      const edgeCache = new Map();
      const interpVert = (ia, ib, tInit, snapBr, isPerf) => {
        const key = `${ia < ib ? ia : ib}_${ia < ib ? ib : ia}_${snapBr ? snapBr.id : (isPerf ? 'p' : 'n')}`;
        const hit = edgeCache.get(key);
        if (hit !== undefined) return hit;
        const a3 = ia * 3, b3 = ib * 3;
        const a2 = ia * 2, b2 = ib * 2;
        let t = tInit;
        if (snapBr) {
          t = refineEdgeToSeam(snapBr, cPos[a3], cPos[a3 + 1], cPos[a3 + 2], cPos[b3], cPos[b3 + 1], cPos[b3 + 2], tInit, true, _ptTmp);
        } else {
          _ptTmp[0] = cPos[a3] + (cPos[b3] - cPos[a3]) * t;
          _ptTmp[1] = cPos[a3 + 1] + (cPos[b3 + 1] - cPos[a3 + 1]) * t;
          _ptTmp[2] = cPos[a3 + 2] + (cPos[b3 + 2] - cPos[a3 + 2]) * t;
        }

        let nx = cNorm[a3] + (cNorm[b3] - cNorm[a3]) * t;
        let ny = cNorm[a3 + 1] + (cNorm[b3 + 1] - cNorm[a3 + 1]) * t;
        let nz = cNorm[a3 + 2] + (cNorm[b3 + 2] - cNorm[a3 + 2]) * t;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;

        let ix = cInNorm[a3] + (cInNorm[b3] - cInNorm[a3]) * t;
        let iy = cInNorm[a3 + 1] + (cInNorm[b3 + 1] - cInNorm[a3 + 1]) * t;
        let iz = cInNorm[a3 + 2] + (cInNorm[b3 + 2] - cInNorm[a3 + 2]) * t;
        const il = Math.hypot(ix, iy, iz) || 1;
        ix /= il; iy /= il; iz /= il;

        const id = curVCount++;
        cPos.push(_ptTmp[0], _ptTmp[1], _ptTmp[2]);
        cNorm.push(nx, ny, nz);
        cUv.push(cUv[a2] + (cUv[b2] - cUv[a2]) * t, cUv[a2 + 1] + (cUv[b2 + 1] - cUv[a2 + 1]) * t);
        cPhase.push(cPhase[ia] + (cPhase[ib] - cPhase[ia]) * t);
        cMetal.push(cMetal[ia] + (cMetal[ib] - cMetal[ia]) * t);
        cBottomArc.push(cBottomArc[ia] + (cBottomArc[ib] - cBottomArc[ia]) * t);
        cWorldD.push(cWorldD[ia] + (cWorldD[ib] - cWorldD[ia]) * t);
        cInNorm.push(ix, iy, iz);
        cBrPhi.push(snapBr ? 0 : cBrPhi[ia] + (cBrPhi[ib] - cBrPhi[ia]) * t);
        cBrIdx.push(snapBr ? brMouths.findIndex((bm) => bm.br === snapBr) : (cBrIdx[ia] >= 0 ? cBrIdx[ia] : cBrIdx[ib]));
        cPerfPhi.push(isPerf ? 0 : cPerfPhi[ia] + (cPerfPhi[ib] - cPerfPhi[ia]) * t);
        edgeCache.set(key, id);
        return id;
      };

      const clipTri = (i0, i1, i2, s0, s1, s2, snapBr, isPerf, outArr) => {
        const p0 = s0 >= 0, p1 = s1 >= 0, p2 = s2 >= 0;
        const cnt = (p0 ? 1 : 0) + (p1 ? 1 : 0) + (p2 ? 1 : 0);
        if (cnt === 0) return;
        if (cnt === 3) { outArr.push(i0, i1, i2); return; }
        if (cnt === 1) {
          let a, b, c, sa, sb, sc;
          if (p0) { a = i0; b = i1; c = i2; sa = s0; sb = s1; sc = s2; }
          else if (p1) { a = i1; b = i2; c = i0; sa = s1; sb = s2; sc = s0; }
          else { a = i2; b = i0; c = i1; sa = s2; sb = s0; sc = s1; }
          const ab = interpVert(a, b, clamp(sa / Math.max(1e-6, sa - sb), 0, 1), snapBr, isPerf);
          const ac = interpVert(a, c, clamp(sa / Math.max(1e-6, sa - sc), 0, 1), snapBr, isPerf);
          outArr.push(a, ab, ac);
        } else {
          let a, b, c, sa, sb, sc;
          if (!p2) { a = i0; b = i1; c = i2; sa = s0; sb = s1; sc = s2; }
          else if (!p0) { a = i1; b = i2; c = i0; sa = s1; sb = s2; sc = s0; }
          else { a = i2; b = i0; c = i1; sa = s2; sb = s0; sc = s1; }
          const ac = interpVert(a, c, clamp(sa / Math.max(1e-6, sa - sc), 0, 1), snapBr, isPerf);
          const bc = interpVert(b, c, clamp(sb / Math.max(1e-6, sb - sc), 0, 1), snapBr, isPerf);
          outArr.push(a, b, bc, a, bc, ac);
        }
      };

      const mIdx = [];
      const iIdx = [];
      const tmpTris = [];

      for (let r = r0; r < r1; r++) {
        const mAvg = (ringMetal[r] + ringMetal[r + 1]) * 0.5;
        const targetArr = mAvg >= 0.55 ? iIdx : mIdx;
        const locR = (r - r0) * ringStride;
        for (let m = 0; m < M; m++) {
          const a = locR + m;
          const b = a + ringStride;
          const c = a + 1;
          const dIdx = b + 1;

          // 检查本四边面是否跨分支洞口或胃穿孔洞口（绝大多数走零开销快路径）
          const minB = Math.min(cBrPhi[a], cBrPhi[b], cBrPhi[c], cBrPhi[dIdx]);
          const minP = Math.min(cPerfPhi[a], cPerfPhi[b], cPerfPhi[c], cPerfPhi[dIdx]);
          if (minB >= 0 && minP >= 0) {
            targetArr.push(a, c, b, c, dIdx, b);
            continue;
          }

          // 两只基础三角形：(a, c, b) 与 (c, dIdx, b)
          const tris = [a, c, b, c, dIdx, b];
          let curTris = tris;

          if (minB < 0) {
            tmpTris.length = 0;
            const bi = cBrIdx[a] >= 0 ? cBrIdx[a] : cBrIdx[b] >= 0 ? cBrIdx[b] : cBrIdx[c] >= 0 ? cBrIdx[c] : cBrIdx[dIdx];
            const snapBr = bi >= 0 ? brMouths[bi].br : null;
            for (let t = 0; t < curTris.length; t += 3) {
              const t0 = curTris[t], t1 = curTris[t + 1], t2 = curTris[t + 2];
              clipTri(t0, t1, t2, cBrPhi[t0], cBrPhi[t1], cBrPhi[t2], snapBr, false, tmpTris);
            }
            curTris = tmpTris.slice();
          }

          if (minP < 0 && curTris.length) {
            tmpTris.length = 0;
            for (let t = 0; t < curTris.length; t += 3) {
              const t0 = curTris[t], t1 = curTris[t + 1], t2 = curTris[t + 2];
              clipTri(t0, t1, t2, cPerfPhi[t0], cPerfPhi[t1], cPerfPhi[t2], null, true, tmpTris);
            }
            curTris = tmpTris.slice();
          }

          for (let t = 0; t < curTris.length; t++) targetArr.push(curTris[t]);
        }
      }

      if (!mIdx.length && !iIdx.length) continue;

      // 对本段内所有位于融合带内的顶点执行对称二次贝塞尔圆角融合与天窗柔和卷边
      for (let vi = 0; vi < curVCount; vi++) {
        const bpVal = cBrPhi[vi];
        const bi = cBrIdx[vi];
        if (bi >= 0 && bpVal >= -0.01 && bpVal < FADE_DIST) {
          applySymmetricFillet(cPos, cNorm, cInNorm, vi, brMouths[bi].br, Math.max(0, bpVal));
        } else {
          const ppVal = cPerfPhi[vi];
          if (ppVal >= -0.01 && ppVal < 0.65) {
            const w = clamp(1 - Math.max(0, ppVal) / 0.65, 0, 1);
            const i3 = vi * 3;
            const roll = 0.62 * w * w;
            // 沿外法线轻柔外翻形成圆润肉唇
            cPos[i3] -= cInNorm[i3] * roll;
            cPos[i3 + 1] -= cInNorm[i3 + 1] * roll;
            cPos[i3 + 2] -= cInNorm[i3 + 2] * roll;
            const pFade = smoothstep01(0, 0.65, Math.max(0, ppVal));
            cInNorm[i3] *= pFade;
            cInNorm[i3 + 1] *= pFade;
            cInNorm[i3 + 2] *= pFade;
          }
        }
      }

      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cPos), 3));
      cGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cNorm), 3));
      cGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cUv), 2));
      cGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(cPhase), 1));
      cGeo.setAttribute('aMetal', new THREE.BufferAttribute(new Float32Array(cMetal), 1));
      cGeo.setAttribute('aBottomArc', new THREE.BufferAttribute(new Float32Array(cBottomArc), 1));
      cGeo.setAttribute('aWorldD', new THREE.BufferAttribute(new Float32Array(cWorldD), 1));
      cGeo.setAttribute('aInNormal', new THREE.BufferAttribute(new Float32Array(cInNorm), 3));

      const use32 = curVCount > 65535;
      const totalLen = mIdx.length + iIdx.length;
      const locIdx = use32 ? new Uint32Array(totalLen) : new Uint16Array(totalLen);
      for (let k = 0; k < mIdx.length; k++) locIdx[k] = mIdx[k];
      for (let k = 0; k < iIdx.length; k++) locIdx[mIdx.length + k] = iIdx[k];
      cGeo.setIndex(new THREE.BufferAttribute(locIdx, 1));

      let meshMat;
      if (mIdx.length && iIdx.length) {
        cGeo.clearGroups();
        cGeo.addGroup(0, mIdx.length, 0);
        cGeo.addGroup(mIdx.length, iIdx.length, 1);
        meshMat = [mat, ironMat];
      } else {
        meshMat = iIdx.length ? ironMat : mat;
      }
      cGeo.computeBoundingSphere();

      const mesh = new THREE.Mesh(cGeo, meshMat);
      mesh.receiveShadow = false;
      mesh.name = cId === 0 ? 'road' : `roadChunk_${cId}`;
      group.add(mesh);
      if (cGeo.boundingSphere) {
        const bs = cGeo.boundingSphere;
        this.tubeChunks.push({ mesh, cx: bs.center.x, cy: bs.center.y, cz: bs.center.z, r: bs.radius });
      }
    }
  }

  buildTubeBranches(group, theme) {
    if (!this.branches.length) return;
    const mat = this.tubeMat || new THREE.MeshPhongMaterial({
      map: roadTexture(theme.road),
      normalMap: intestineNormalTexture(),
      specular: new THREE.Color(0x6e4a52),
      shininess: 32,
      side: THREE.FrontSide,
    });
    const arrowForkMat = new THREE.MeshBasicMaterial({
      map: boostPadTexture('#45f7be'),
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const arrowShortMat = new THREE.MeshBasicMaterial({
      map: boostPadTexture('#ffaa22'),
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      toneMapped: false,
      side: THREE.DoubleSide,
    });

    const ops = this._tubeJunctionOps;
    const FILLET_K = ops ? ops.FILLET_K : 5.0;
    const FADE_DIST = ops ? ops.FADE_DIST : 7.25;
    const branchCutRadius = ops ? ops.branchCutRadius : ((br) => br.tubeRadius);
    const refineEdgeToSeam = ops ? ops.refineEdgeToSeam : ((_b, ax, ay, az, bx, by, bz, t, _m, out) => {
      out[0] = ax + (bx - ax) * t; out[1] = ay + (by - ay) * t; out[2] = az + (bz - az) * t; return t;
    });
    const applySymmetricFillet = ops ? ops.applySymmetricFillet : (() => {});

    const sTmp = {};
    const _mp = {};
    const _ptTmp = [0, 0, 0];

    for (const br of this.branches) {
      const rowsD = Math.max(120, Math.round(br.length / 2.0));
      const M = 30;
      const vertCount = (rowsD + 1) * (M + 1);
      const pos = new Float32Array(vertCount * 3);
      const uv = new Float32Array(vertCount * 2);
      const phaseAttr = new Float32Array(vertCount);
      const metalAttr = new Float32Array(vertCount);
      const bottomArcAttr = new Float32Array(vertCount);
      const worldDAttr = new Float32Array(vertCount);
      const inNormAttr = new Float32Array(vertCount * 3);
      const vMainPsi = new Float32Array(vertCount);
      vMainPsi.fill(999);

      const foldCount = Math.max(1, Math.round(br.length / 3.0));
      const foldLoops = foldCount * Math.PI * 2;
      const texRepV = Math.max(1, Math.round(br.length / TEX_LEN));
      let mHint = -1;

      for (let r = 0; r <= rowsD; r++) {
        const u01 = r / rowsD;
        const d = u01 * br.length;
        const s = br.sample(d, sTmp);
        const R0 = br.tubeRadius;
        const R = branchCutRadius(br, d);
        let nearEnd = d < 105 || d > br.length - 105;
        if (nearEnd) {
          const cmp = this.project(s.x, s.y + R0, s.z, mHint, _mp);
          mHint = cmp.i;
          if (cmp.radial - this.tubeRadiusAt(cmp) > R0 + FADE_DIST + 4.0) nearEnd = false;
        }

        for (let m = 0; m <= M; m++) {
          const a = -Math.PI + (m / M) * Math.PI * 2;
          const sinA = Math.sin(a), cosA = Math.cos(a);
          // 围绕真实中心 (s.x, s.y + R0, s.z) 同心缩放，保证端头完全缩入主腔内部且与主壁隐式曲面 100% 一致
          const baseX = s.x + s.rx * (R * sinA);
          const baseY = (s.y + R0) - R * cosA;
          const baseZ = s.z + s.rz * (R * sinA);

          const vIdx = r * (M + 1) + m;
          let foldScale = 1.0;
          if (nearEnd) {
            const mp = this.project(baseX, baseY, baseZ, mHint, _mp);
            mHint = mp.i;
            const psi = mp.radial - this.tubeRadiusAt(mp);
            vMainPsi[vIdx] = psi;
            if (psi < FADE_DIST) {
              foldScale = smoothstep01(0, FILLET_K * 1.25, Math.max(0, psi));
            }
          }

          const wobble = Math.sin(a * 5 + Math.cos(u01 * foldLoops * 0.25)) * 0.30;
          const foldWave = 0.5 + 0.5 * Math.sin(u01 * foldLoops + wobble);
          const rad = R + ((1 - Math.pow(foldWave, 1.3)) * 0.34 - 0.02) * foldScale;
          const horiz = rad * sinA;
          const yOff = R0 - rad * cosA;

          pos[vIdx * 3] = s.x + s.rx * horiz;
          pos[vIdx * 3 + 1] = s.y + yOff;
          pos[vIdx * 3 + 2] = s.z + s.rz * horiz;
          uv[vIdx * 2] = (m / M) * 2.2;
          uv[vIdx * 2 + 1] = u01 * texRepV;
          phaseAttr[vIdx] = u01;
          metalAttr[vIdx] = 0;
          bottomArcAttr[vIdx] = a * R0;
          worldDAttr[vIdx] = d;
          inNormAttr[vIdx * 3] = -s.rx * sinA;
          inNormAttr[vIdx * 3 + 1] = cosA;
          inNormAttr[vIdx * 3 + 2] = -s.rz * sinA;
        }
      }

      // 在完整支管网格上一次性算好平滑基础法线
      const fullBrIdx = new Uint32Array(rowsD * M * 6);
      let fi = 0;
      for (let r = 0; r < rowsD; r++) {
        for (let m = 0; m < M; m++) {
          const a = r * (M + 1) + m;
          const b = a + M + 1;
          const c = a + 1;
          const dIdx = b + 1;
          fullBrIdx[fi++] = a; fullBrIdx[fi++] = c; fullBrIdx[fi++] = b;
          fullBrIdx[fi++] = c; fullBrIdx[fi++] = dIdx; fullBrIdx[fi++] = b;
        }
      }
      const normGeo = new THREE.BufferGeometry();
      normGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      normGeo.setIndex(new THREE.BufferAttribute(fullBrIdx, 1));
      normGeo.computeVertexNormals();
      const brNormals = normGeo.attributes.normal.array;
      normGeo.dispose();

      const BR_CHUNKS = 4;
      const ringStride = M + 1;

      for (let cId = 0; cId < BR_CHUNKS; cId++) {
        const r0 = Math.floor((cId * rowsD) / BR_CHUNKS);
        const r1 = cId === BR_CHUNKS - 1 ? rowsD : Math.floor(((cId + 1) * rowsD) / BR_CHUNKS);
        const vStart = r0 * ringStride;
        const vEnd = (r1 + 1) * ringStride;
        const baseLen = vEnd - vStart;

        const cPos = Array.from(pos.subarray(vStart * 3, vEnd * 3));
        const cNorm = Array.from(brNormals.subarray(vStart * 3, vEnd * 3));
        const cUv = Array.from(uv.subarray(vStart * 2, vEnd * 2));
        const cPhase = Array.from(phaseAttr.subarray(vStart, vEnd));
        const cMetal = Array.from(metalAttr.subarray(vStart, vEnd));
        const cBottomArc = Array.from(bottomArcAttr.subarray(vStart, vEnd));
        const cWorldD = Array.from(worldDAttr.subarray(vStart, vEnd));
        const cInNorm = Array.from(inNormAttr.subarray(vStart * 3, vEnd * 3));
        const cPsi = Array.from(vMainPsi.subarray(vStart, vEnd));
        let curVCount = baseLen;

        const edgeCache = new Map();
        const interpVert = (ia, ib, tInit) => {
          const key = ia < ib ? `${ia}_${ib}` : `${ib}_${ia}`;
          const hit = edgeCache.get(key);
          if (hit !== undefined) return hit;
          const a3 = ia * 3, b3 = ib * 3;
          const a2 = ia * 2, b2 = ib * 2;
          const t = refineEdgeToSeam(br, cPos[a3], cPos[a3 + 1], cPos[a3 + 2], cPos[b3], cPos[b3 + 1], cPos[b3 + 2], tInit, false, _ptTmp);

          let nx = cNorm[a3] + (cNorm[b3] - cNorm[a3]) * t;
          let ny = cNorm[a3 + 1] + (cNorm[b3 + 1] - cNorm[a3 + 1]) * t;
          let nz = cNorm[a3 + 2] + (cNorm[b3 + 2] - cNorm[a3 + 2]) * t;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;

          let ix = cInNorm[a3] + (cInNorm[b3] - cInNorm[a3]) * t;
          let iy = cInNorm[a3 + 1] + (cInNorm[b3 + 1] - cInNorm[a3 + 1]) * t;
          let iz = cInNorm[a3 + 2] + (cInNorm[b3 + 2] - cInNorm[a3 + 2]) * t;
          const il = Math.hypot(ix, iy, iz) || 1;
          ix /= il; iy /= il; iz /= il;

          const id = curVCount++;
          cPos.push(_ptTmp[0], _ptTmp[1], _ptTmp[2]);
          cNorm.push(nx, ny, nz);
          cUv.push(cUv[a2] + (cUv[b2] - cUv[a2]) * t, cUv[a2 + 1] + (cUv[b2 + 1] - cUv[a2 + 1]) * t);
          cPhase.push(cPhase[ia] + (cPhase[ib] - cPhase[ia]) * t);
          cMetal.push(0);
          cBottomArc.push(cBottomArc[ia] + (cBottomArc[ib] - cBottomArc[ia]) * t);
          cWorldD.push(cWorldD[ia] + (cWorldD[ib] - cWorldD[ia]) * t);
          cInNorm.push(ix, iy, iz);
          cPsi.push(0);
          edgeCache.set(key, id);
          return id;
        };

        const cArr = [];
        const seamEdges = [];
        const clipTriBr = (i0, i1, i2) => {
          const s0 = cPsi[i0], s1 = cPsi[i1], s2 = cPsi[i2];
          const p0 = s0 >= 0, p1 = s1 >= 0, p2 = s2 >= 0;
          const cnt = (p0 ? 1 : 0) + (p1 ? 1 : 0) + (p2 ? 1 : 0);
          if (cnt === 0) return;
          if (cnt === 3) { cArr.push(i0, i1, i2); return; }
          if (cnt === 1) {
            let a, b, c, sa, sb, sc;
            if (p0) { a = i0; b = i1; c = i2; sa = s0; sb = s1; sc = s2; }
            else if (p1) { a = i1; b = i2; c = i0; sa = s1; sb = s2; sc = s0; }
            else { a = i2; b = i0; c = i1; sa = s2; sb = s0; sc = s1; }
            const ab = interpVert(a, b, clamp(sa / Math.max(1e-6, sa - sb), 0, 1));
            const ac = interpVert(a, c, clamp(sa / Math.max(1e-6, sa - sc), 0, 1));
            cArr.push(a, ab, ac);
            seamEdges.push(ab, ac);
          } else {
            let a, b, c, sa, sb, sc;
            if (!p2) { a = i0; b = i1; c = i2; sa = s0; sb = s1; sc = s2; }
            else if (!p0) { a = i1; b = i2; c = i0; sa = s1; sb = s2; sc = s0; }
            else { a = i2; b = i0; c = i1; sa = s2; sb = s0; sc = s1; }
            const ac = interpVert(a, c, clamp(sa / Math.max(1e-6, sa - sc), 0, 1));
            const bc = interpVert(b, c, clamp(sb / Math.max(1e-6, sb - sc), 0, 1));
            cArr.push(a, b, bc, a, bc, ac);
            seamEdges.push(bc, ac);
          }
        };

        for (let r = r0; r < r1; r++) {
          const locR = (r - r0) * ringStride;
          for (let m = 0; m < M; m++) {
            const a = locR + m;
            const b = a + ringStride;
            const c = a + 1;
            const dIdx = b + 1;
            const minP = Math.min(cPsi[a], cPsi[b], cPsi[c], cPsi[dIdx]);
            if (minP >= 0) {
              cArr.push(a, c, b, c, dIdx, b);
            } else {
              clipTriBr(a, c, b);
              clipTriBr(c, dIdx, b);
            }
          }
        }

        if (!cArr.length) continue;

        // 对所有接近交线的支壁顶点施加与主壁完全一致的对称二次贝塞尔圆角融合
        for (let vi = 0; vi < curVCount; vi++) {
          const psiVal = cPsi[vi];
          if (psiVal >= -0.01 && psiVal < FADE_DIST) {
            applySymmetricFillet(cPos, cNorm, cInNorm, vi, br, Math.max(0, psiVal));
          }
        }

        // 沿交线外侧贴主壁背面延伸 0.72 米隐形防漏褶裙，彻底封死曲面离散弦差导致的任何像素细缝且绝不穿模闪面
        if (seamEdges.length) {
          const hemMap = new Map();
          const _bpHem = {};
          let hMHint = -1, hBHint = -1;
          const getHemVert = (vi) => {
            const hit = hemMap.get(vi);
            if (hit !== undefined) return hit;
            const i3 = vi * 3, i2 = vi * 2;
            const px = cPos[i3], py = cPos[i3 + 1], pz = cPos[i3 + 2];
            const mp = this.project(px, py, pz, hMHint, _mp);
            hMHint = mp.i;
            const bp = br.project(px, py, pz, hBHint, _bpHem);
            hBHint = bp.i;
            const sM = Math.sin(mp.theta), cM = Math.cos(mp.theta);
            const nMx = mp.rx * sM, nMy = -cM, nMz = mp.rz * sM;
            const sB = Math.sin(bp.theta), cB = Math.cos(bp.theta);
            const nBx = bp.rx * sB, nBy = -cB, nBz = bp.rz * sB;
            const dotMB = nBx * nMx + nBy * nMy + nBz * nMz;
            let tx = nBx - dotMB * nMx, ty = nBy - dotMB * nMy, tz = nBz - dotMB * nMz;
            const tLen = Math.hypot(tx, ty, tz);
            if (tLen > 1e-4) { tx /= tLen; ty /= tLen; tz /= tLen; }
            else { tx = nBx; ty = nBy; tz = nBz; }
            const id = curVCount++;
            cPos.push(px + tx * 0.72 + nMx * 0.14, py + ty * 0.72 + nMy * 0.14, pz + tz * 0.72 + nMz * 0.14);
            cNorm.push(-nMx, -nMy, -nMz);
            cUv.push(cUv[i2], cUv[i2 + 1] + 0.04);
            cPhase.push(cPhase[vi]);
            cMetal.push(0);
            cBottomArc.push(cBottomArc[vi]);
            cWorldD.push(cWorldD[vi]);
            cInNorm.push(0, 0, 0);
            cPsi.push(0);
            hemMap.set(vi, id);
            return id;
          };
          for (let ei = 0; ei < seamEdges.length; ei += 2) {
            const u = seamEdges[ei], v = seamEdges[ei + 1];
            if (u === v) continue;
            const u2 = getHemVert(u), v2 = getHemVert(v);
            const u3 = u * 3, v3 = v * 3, v23 = v2 * 3;
            const e1x = cPos[v3] - cPos[u3], e1y = cPos[v3 + 1] - cPos[u3 + 1], e1z = cPos[v3 + 2] - cPos[u3 + 2];
            const e2x = cPos[v23] - cPos[u3], e2y = cPos[v23 + 1] - cPos[u3 + 1], e2z = cPos[v23 + 2] - cPos[u3 + 2];
            const fnx = e1y * e2z - e1z * e2y;
            const fny = e1z * e2x - e1x * e2z;
            const fnz = e1x * e2y - e1y * e2x;
            const vnx = cNorm[u3] + cNorm[v3] + cNorm[v23];
            const vny = cNorm[u3 + 1] + cNorm[v3 + 1] + cNorm[v23 + 1];
            const vnz = cNorm[u3 + 2] + cNorm[v3 + 2] + cNorm[v23 + 2];
            if (fnx * vnx + fny * vny + fnz * vnz >= 0) {
              cArr.push(u, v, v2, u, v2, u2);
            } else {
              cArr.push(v, u, u2, v, u2, v2);
            }
          }
        }

        const cGeo = new THREE.BufferGeometry();
        cGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cPos), 3));
        cGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cNorm), 3));
        cGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cUv), 2));
        cGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(cPhase), 1));
        cGeo.setAttribute('aMetal', new THREE.BufferAttribute(new Float32Array(cMetal), 1));
        cGeo.setAttribute('aBottomArc', new THREE.BufferAttribute(new Float32Array(cBottomArc), 1));
        cGeo.setAttribute('aWorldD', new THREE.BufferAttribute(new Float32Array(cWorldD), 1));
        cGeo.setAttribute('aInNormal', new THREE.BufferAttribute(new Float32Array(cInNorm), 3));
        const use32 = curVCount > 65535;
        const locIdx = use32 ? new Uint32Array(cArr.length) : new Uint16Array(cArr.length);
        for (let k = 0; k < cArr.length; k++) locIdx[k] = cArr[k];
        cGeo.setIndex(new THREE.BufferAttribute(locIdx, 1));
        cGeo.computeBoundingSphere();

        const mesh = new THREE.Mesh(cGeo, mat);
        mesh.receiveShadow = false;
        mesh.name = cId === 0 ? `branchTube_${br.id}` : `branchTube_${br.id}_${cId}`;
        group.add(mesh);
        if (this.tubeChunks && cGeo.boundingSphere) {
          const bs = cGeo.boundingSphere;
          this.tubeChunks.push({ mesh, cx: bs.center.x, cy: bs.center.y, cz: bs.center.z, r: bs.radius });
        }
      }

      // 动态定位洞口地面导引箭头（紧贴平滑融合后的真实岔口底面，不再放突兀悬浮硬环）
      let entryArrowD = 26;
      for (let dScan = 16; dScan < 90; dScan += 2) {
        const sb = br.sample(dScan, sTmp);
        const mp = this.project(sb.x, sb.y, sb.z, -1, _mp);
        if (Math.abs(mp.horizLat) >= this.tubeRadiusAt(mp) * 0.55) { entryArrowD = dScan; break; }
      }
      let exitArrowD = br.length - 26;
      for (let dScan = br.length - 16; dScan > br.length - 90; dScan -= 2) {
        const sb = br.sample(dScan, sTmp);
        const mp = this.project(sb.x, sb.y, sb.z, -1, _mp);
        if (Math.abs(mp.horizLat) >= this.tubeRadiusAt(mp) * 0.55) { exitArrowD = dScan; break; }
      }
      const arrowMat = br.type === 'shortcut' ? arrowShortMat : arrowForkMat;
      group.add(this.roadDecal(entryArrowD, 0, br.tubeRadius * 0.86, 11, arrowMat, 0.14, br));
      group.add(this.roadDecal(exitArrowD, 0, br.tubeRadius * 0.86, 11, arrowMat, 0.14, br));
    }
  }

  // 贴在路面上的四边形（沿路跟随曲率，支持主线与支线）
  roadDecal(d, lat, width, length, material, yLift = 0.05, targetTrack = this) {
    const segs = Math.max(2, Math.ceil(length / 1.5));
    const latSegs = targetTrack.isTube ? Math.max(6, Math.ceil(width / 2)) : 1;
    const pos = [], uv = [], idx = [];
    const s = {}, pt = {};
    for (let k = 0; k <= segs; k++) {
      targetTrack.sample(d + (k / segs) * length - length / 2, s);
      for (let e = 0; e <= latSegs; e++) {
        const frac = e / latSegs;
        const l = lat + (frac - 0.5) * width;
        targetTrack.surfaceOffset(s, l, pt);
        pos.push(
          pt.x - s.rx * Math.sin(pt.theta) * yLift,
          pt.surfY + Math.cos(pt.theta) * yLift,
          pt.z - s.rz * Math.sin(pt.theta) * yLift,
        );
        uv.push(frac, k / segs);
      }
    }
    const stride = latSegs + 1;
    for (let k = 0; k < segs; k++) {
      for (let e = 0; e < latSegs; e++) {
        const a = k * stride + e;
        const b = a + stride;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    m.material.side = THREE.DoubleSide;
    return m;
  }

  // 普通路面加速带：外缘发光晕边 + 深色衬底 + 高亮大箭头主带
  buildRoadBoostPad(group, d, lat, width, length, padMat, frameMat, glowBorderMat, targetTrack = this) {
    const liftOff = targetTrack.isTube ? 0.09 : 0;
    group.add(this.roadDecal(d, lat, width + 1.25, length + 1.1, glowBorderMat, 0.032 + liftOff, targetTrack));
    group.add(this.roadDecal(d, lat, width + 0.55, length + 0.65, frameMat, 0.052 + liftOff, targetTrack));
    group.add(this.roadDecal(d, lat, width, length, padMat, 0.085 + liftOff, targetTrack));
  }

  // 侧边斜坡加速带：仅铺贴紧原有护栏的楔形斜坡带
  buildSideBoostPad(group, d, side, rampW, length, rampH, sidePadMat, frameMat, targetTrack = this) {
    const hw = targetTrack.halfW;
    const segs = Math.max(6, Math.ceil(length / 1.4));
    const latInner = side * (hw - rampW);
    const latWall = side * (hw - 0.06);
    const posRamp = [], uvRamp = [], idxRamp = [];
    const posTrim = [], idxTrim = [];
    const s = {};

    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const taper = u < 0.14 ? u / 0.14 : u > 0.86 ? (1 - u) / 0.14 : 1;
      const curH = rampH * taper;
      targetTrack.sample(d + (u - 0.5) * length, s);
      const sb = Math.sin(s.bank);

      const yIn = s.y + latInner * sb + 0.05;
      const yOut = s.y + latWall * sb + 0.05 + curH;
      if (side > 0) {
        posRamp.push(
          s.x + s.rx * latInner, yIn, s.z + s.rz * latInner,
          s.x + s.rx * latWall, yOut, s.z + s.rz * latWall,
        );
        uvRamp.push(0, u * 1.4, 1, u * 1.4);
      } else {
        posRamp.push(
          s.x + s.rx * latWall, yOut, s.z + s.rz * latWall,
          s.x + s.rx * latInner, yIn, s.z + s.rz * latInner,
        );
        uvRamp.push(0, u * 1.4, 1, u * 1.4);
      }

      const t0 = side * (hw - rampW - 0.34);
      const t1 = latInner;
      posTrim.push(
        s.x + s.rx * t0, s.y + t0 * sb + 0.036, s.z + s.rz * t0,
        s.x + s.rx * t1, s.y + t1 * sb + 0.052, s.z + s.rz * t1,
      );
    }

    for (let k = 0; k < segs; k++) {
      const a = k * 2;
      idxRamp.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      idxTrim.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }

    const gRamp = new THREE.BufferGeometry();
    gRamp.setAttribute('position', new THREE.Float32BufferAttribute(posRamp, 3));
    gRamp.setAttribute('uv', new THREE.Float32BufferAttribute(uvRamp, 2));
    gRamp.setIndex(idxRamp);
    gRamp.computeVertexNormals();
    const rampMesh = new THREE.Mesh(gRamp, sidePadMat);
    rampMesh.receiveShadow = true;
    group.add(rampMesh);

    const gTrim = new THREE.BufferGeometry();
    gTrim.setAttribute('position', new THREE.Float32BufferAttribute(posTrim, 3));
    gTrim.setIndex(idxTrim);
    gTrim.computeVertexNormals();
    group.add(new THREE.Mesh(gTrim, frameMat));
  }

  buildBranches(group, theme, groundFn) {
    this.superGates = [];
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTexture(theme.road),
      roughness: theme.roadRough ?? 0.85,
      metalness: theme.roadMetal ?? 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(theme.wall), roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide });
    const deckMat = new THREE.MeshStandardMaterial({ color: theme.deckColor || 0x9a9aa2, roughness: 0.9, side: THREE.DoubleSide });
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTexture(theme.curbA, theme.curbB),
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const shoulderMat = theme.shoulder
      ? new THREE.MeshStandardMaterial({ map: groundTexture(theme.shoulder.tex), roughness: 0.9, side: THREE.DoubleSide })
      : null;

    const pillarCollect = [];
    for (const br of this.branches) {
      const N = br.N, hw = br.halfW;
      // 1. 支线路面（首尾重叠段平滑贴合主路面，避免闪烁与错位）
      {
        const pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2);
        const sMp = {};
        for (let r = 0; r < N; r++) {
          const sb = Math.sin(br.bank[r]);
          const bd = r * br.ds;
          const endBlend = bd < 32 ? smoothstep01(4, 32, bd) : (bd > br.length - 32 ? smoothstep01(4, 32, br.length - bd) : 1);
          for (let s = 0; s < 2; s++) {
            const wob = this.noWalls
              ? (0.90 + 0.16 * Math.sin(r * 0.17 + s * 1.9) + 0.08 * Math.cos(r * 0.35))
              : 1.0;
            const lat = (s ? hw : -hw) * wob;
            const wx = br.px[r] + br.rx[r] * lat;
            const wz = br.pz[r] + br.rz[r] * lat;
            let wy = br.py[r] + lat * sb + (this.noWalls ? 0.06 : 0.02);
            if (endBlend < 0.999) {
              const mp = this.project(wx, wy, wz, -1, sMp);
              if (Math.abs(mp.horizLat) < this.halfW + 1.5 && Math.abs(mp.y - wy) < 3.5) {
                wy = mp.surfY + 0.025 * endBlend;
              }
            }
            const o = (r * 2 + s) * 3;
            pos[o] = wx;
            pos[o + 1] = wy;
            pos[o + 2] = wz;
            uv[(r * 2 + s) * 2] = s;
            uv[(r * 2 + s) * 2 + 1] = (r * br.ds) / TEX_LEN;
          }
        }
        const idx = [];
        for (let r = 0; r < N - 1; r++) {
          const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, b, c, b, d, c);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, roadMat);
        mesh.receiveShadow = true;
        group.add(mesh);
      }

      // 2. 支线护栏 + 路基（无围栏野土路跳过护栏与裙边）
      if (!this.noWalls) {
        const th = 0.6, H = br.wallH, base = 1.6;
        const posW = [], uvW = [], idxW = [];
        const posD = [], idxD = [];
        const push = (arr, x, y, z) => arr.push(x, y, z);
        const bothSup = new Uint8Array(N);
        for (let side = -1; side <= 1; side += 2) {
          const openW = new Uint8Array(N);
          for (let i = 0; i < N; i++) {
            const sup = br.isWallSuppressedAt(i, side) ? 1 : 0;
            openW[i] = sup;
            if (sup) bothSup[i] |= (side < 0 ? 1 : 2);
          }
          const startW = posW.length / 3;
          for (let r = 0; r < N; r++) {
            const sb = Math.sin(br.bank[r]);
            const latIn = side * hw, latOut = side * (hw + th);
            const yIn = br.py[r] + latIn * sb, yOut = br.py[r] + latOut * sb;
            const v = (side > 0 ? -1 : 1) * (r * br.ds) / WALL_TEX_LEN;
            push(posW, br.px[r] + br.rx[r] * latIn, yIn - 0.05, br.pz[r] + br.rz[r] * latIn);
            push(posW, br.px[r] + br.rx[r] * latIn, yIn + H, br.pz[r] + br.rz[r] * latIn);
            push(posW, br.px[r] + br.rx[r] * latOut, yOut + H, br.pz[r] + br.rz[r] * latOut);
            uvW.push(v, 0, v, 1, v, 1);
          }
          for (let r = 0; r < N - 1; r++) {
            if (openW[r] || openW[r + 1]) continue;
            const a = startW + r * 3, b = a + 3;
            if (side < 0) {
              idxW.push(a, a + 1, b, b, a + 1, b + 1);
              idxW.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
            } else {
              idxW.push(a, b, a + 1, b, b + 1, a + 1);
              idxW.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
            }
          }

          const startD = posD.length / 3;
          for (let r = 0; r < N; r++) {
            const sb = Math.sin(br.bank[r]);
            const latOut = side * (hw + th);
            const yOut = br.py[r] + latOut * sb;
            push(posD, br.px[r] + br.rx[r] * latOut, yOut + H, br.pz[r] + br.rz[r] * latOut);
            push(posD, br.px[r] + br.rx[r] * latOut, br.py[r] - base, br.pz[r] + br.rz[r] * latOut);
          }
          for (let r = 0; r < N - 1; r++) {
            if (openW[r] || openW[r + 1]) continue;
            const a = startD + r * 2, b = a + 2;
            if (side > 0) idxD.push(a, a + 1, b, b, a + 1, b + 1);
            else idxD.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
        const startB = posD.length / 3;
        for (let r = 0; r < N; r++) {
          const l = -(hw + th), rr = hw + th;
          push(posD, br.px[r] + br.rx[r] * l, br.py[r] - base, br.pz[r] + br.rz[r] * l);
          push(posD, br.px[r] + br.rx[r] * rr, br.py[r] - base, br.pz[r] + br.rz[r] * rr);
        }
        for (let r = 0; r < N - 1; r++) {
          if (bothSup[r] === 3 || bothSup[r + 1] === 3) continue;
          const a = startB + r * 2, b = a + 2;
          idxD.push(a, a + 1, b, b, a + 1, b + 1);
        }
        if (idxW.length) {
          const gw = new THREE.BufferGeometry();
          gw.setAttribute('position', new THREE.Float32BufferAttribute(posW, 3));
          gw.setAttribute('uv', new THREE.Float32BufferAttribute(uvW, 2));
          gw.setIndex(idxW);
          gw.computeVertexNormals();
          const wall = new THREE.Mesh(gw, wallMat);
          wall.castShadow = true;
          wall.receiveShadow = true;
          group.add(wall);
        }
        if (idxD.length) {
          const gd = new THREE.BufferGeometry();
          gd.setAttribute('position', new THREE.Float32BufferAttribute(posD, 3));
          gd.setIndex(idxD);
          gd.computeVertexNormals();
          const deck = new THREE.Mesh(gd, deckMat);
          deck.castShadow = true;
          deck.receiveShadow = true;
          group.add(deck);
        }
      }

      // 3. 支线弯心路肩
      if (!this.noWalls) {
        const pos = [], uv = [], idx = [];
        const cw = 1.15;
        const pt = {};
        for (let side = -1; side <= 1; side += 2) {
          let run = null;
          const flush = () => {
            if (!run || run.length < 6) { run = null; return; }
            const start = pos.length / 3;
            for (let k = 0; k < run.length; k++) {
              const i = run[k];
              const l0 = side * (hw - cw), l1 = side * hw;
              const sBase = { x: br.px[i], y: br.py[i], z: br.pz[i], rx: br.rx[i], rz: br.rz[i], bank: br.bank[i], slope: br.slope[i], hd: br.hd[i], i };
              const p0 = br.surfaceOffset(sBase, l0, pt);
              pos.push(p0.x, p0.surfY + 0.04, p0.z);
              const p1 = br.surfaceOffset(sBase, l1, pt);
              pos.push(p1.x, p1.surfY + 0.04, p1.z);
              const v = (k * br.ds) / 3.2;
              uv.push(side < 0 ? 1 : 0, v, side < 0 ? 0 : 1, v);
            }
            for (let k = 0; k < run.length - 1; k++) {
              const a = start + k * 2;
              if (side < 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
              else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            }
            run = null;
          };
          for (let i = 0; i < N; i++) {
            const inner = br.curv[i] * -side > 0.011 && !br.isWallSuppressedAt(i, side);
            if (inner) (run ||= []).push(i);
            else flush();
          }
          flush();
        }
        if (pos.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx);
          g.computeVertexNormals();
          const m = new THREE.Mesh(g, curbMat);
          m.receiveShadow = true;
          group.add(m);
        }
      }

      // 4. 支线路肩
      if (shoulderMat && theme.shoulder) {
        const shW = theme.shoulder.width;
        const pos = [], uv = [], idx = [];
        for (let side = -1; side <= 1; side += 2) {
          let run = [];
          const flush = () => {
            if (run.length > 3) {
              const start = pos.length / 3;
              for (let k = 0; k < run.length; k++) {
                const i = run[k];
                const sb = Math.sin(br.bank[i]);
                for (const l of [hw + 0.6, hw + 0.6 + shW]) {
                  const lat = side * l;
                  pos.push(br.px[i] + br.rx[i] * lat, br.py[i] + side * (hw + 0.6) * sb - 0.02 - (l > hw + 0.6 ? 0.15 : 0), br.pz[i] + br.rz[i] * lat);
                  uv.push((br.px[i] + br.rx[i] * lat) / 8, (br.pz[i] + br.rz[i] * lat) / 8);
                }
              }
              for (let k = 0; k < run.length - 1; k++) {
                const a = start + k * 2;
                if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
                else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
              }
            }
            run = [];
          };
          for (let i = 0; i < N; i++) {
            const ox = br.px[i] + br.rx[i] * side * (hw + 0.6 + shW * 0.55);
            const oz = br.pz[i] + br.rz[i] * side * (hw + 0.6 + shW * 0.55);
            const mp = this._nearestMain(ox, oz, this.halfW + 1.8);
            const nearMain = mp && Math.abs(this.py[mp.i] - br.py[i]) < 4.5;
            if (br.bridge[i] || br.isWallSuppressedAt(i, side) || nearMain) flush();
            else run.push(i);
          }
          flush();
        }
        if (idx.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
          g.setIndex(idx);
          g.computeVertexNormals();
          const m = new THREE.Mesh(g, shoulderMat);
          m.receiveShadow = true;
          group.add(m);
        }
      }

      // 5. 支线桥墩（飞跃坡段与高架段）
      if (groundFn) {
        for (let i = 8; i < N - 8; i += 12) {
          const x = br.px[i], z = br.pz[i], y = br.py[i];
          const gy = groundFn(x, z);
          const top = y - 1.6;
          if (top - gy < 1.2) continue;
          const mp = this._nearestMain(x, z, this.halfW + 6);
          if (mp && this.py[mp.i] < y - 2.5) continue;
          pillarCollect.push({ x, z, gy, top, hd: br.hd[i], hw });
        }
      }

      // 6. 180度漂移窄幅近道入口发光门柱与导引地面贴花（仅视觉识别，无任何弹窗小字）
      if (br.type === 'shortcut') {
        const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, metalness: 0.45, roughness: 0.4 });
        const amberGlow = new THREE.MeshStandardMaterial({ color: 0xffaa22, emissive: 0xff8800, emissiveIntensity: 2.2, roughness: 0.25 });
        const sIn = br.sample(Math.min(18, br.length * 0.12), {});
        for (const side of [-1, 1]) {
          const px = sIn.x + sIn.rx * side * (hw + 0.9);
          const pz = sIn.z + sIn.rz * side * (hw + 0.9);
          const py = sIn.y + side * hw * Math.sin(sIn.bank);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.2, 0.75), pylonMat);
          post.position.set(px, py + 2.1, pz);
          post.rotation.y = sIn.hd;
          post.castShadow = true;
          group.add(post);
          const ring = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.75, 0.86), amberGlow);
          ring.position.set(px, py + 3.6, pz);
          ring.rotation.y = sIn.hd;
          group.add(ring);
        }
        const entryPadMat = new THREE.MeshBasicMaterial({
          map: boostPadTexture('#ff9a1f'),
          transparent: true,
          opacity: 0.85,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
          toneMapped: false,
          side: THREE.DoubleSide,
        });
        group.add(this.roadDecal(Math.min(20, br.length * 0.14), 0, hw * 1.35, 9, entryPadMat, 0.06, br));
      }

      // 7. 超级通道专属入口龙门闸门（前几圈青绿开放，最后一圈首车冲线关闭入口光栅，通道内车辆可继续驶出）
      if (br.type === 'super') {
        const gateD = br.gateD || Math.min(86, br.length * 0.18);
        const sg = br.sample(gateD, {});
        const gateGrp = new THREE.Group();
        gateGrp.position.set(sg.x, sg.y, sg.z);
        gateGrp.rotation.y = sg.hd;

        const archSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
        const beaconMat = new THREE.MeshStandardMaterial({
          color: 0x00f5d4,
          emissive: 0x00f5d4,
          emissiveIntensity: 2.6,
          roughness: 0.25,
        });
        const gateH = 8.4;
        const spanHalf = hw + 1.0;
        for (const side of [-1, 1]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, gateH, 1.3), archSteel);
          col.position.set(side * spanHalf, gateH * 0.5, 0);
          col.castShadow = true;
          gateGrp.add(col);
          const strip = new THREE.Mesh(new THREE.BoxGeometry(1.22, gateH - 1.2, 0.45), beaconMat);
          strip.position.set(side * spanHalf, gateH * 0.5, 0);
          gateGrp.add(strip);
        }
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 1.8, 1.25, 1.45), archSteel);
        topBeam.position.set(0, gateH + 0.4, 0);
        topBeam.castShadow = true;
        gateGrp.add(topBeam);

        const openTex = this._makeSuperGateTex(br.label || '中央超级近道', false);
        const closedTex = this._makeSuperGateTex(br.label || '中央超级近道', true);
        const signMat = new THREE.MeshBasicMaterial({ map: openTex, toneMapped: false, side: THREE.DoubleSide });
        const signFront = new THREE.Mesh(new THREE.PlaneGeometry(spanHalf * 1.55, 2.75), signMat);
        signFront.position.set(0, gateH + 0.55, 0.78);
        const signBack = signFront.clone();
        signBack.position.z = -0.78;
        signBack.rotation.y = Math.PI;
        gateGrp.add(signFront, signBack);

        // 入口关闭时的激光拦截光栅栏（仅关闭入口时亮起阻挡外观，已进通道的车辆出口完全畅通）
        const curtain = new THREE.Group();
        const barMat = new THREE.MeshStandardMaterial({
          color: 0xff2a44,
          emissive: 0xff1e38,
          emissiveIntensity: 3.0,
          roughness: 0.2,
          transparent: true,
          opacity: 0.85,
        });
        for (let b = 0; b < 3; b++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 1.92, 0.38, 0.42), barMat);
          bar.position.set(0, 1.15 + b * 1.25, 0);
          curtain.add(bar);
        }
        const shieldMat = new THREE.MeshBasicMaterial({
          color: 0xff2238,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const shieldPlane = new THREE.Mesh(new THREE.PlaneGeometry(spanHalf * 1.9, 4.4), shieldMat);
        shieldPlane.position.set(0, 2.25, 0);
        curtain.add(shieldPlane);
        curtain.visible = !!br.entryClosed;
        gateGrp.add(curtain);
        group.add(gateGrp);

        this.superGates.push({
          br,
          curtain,
          beaconMat,
          signMat,
          openTex,
          closedTex,
        });
      }
    }

    if (pillarCollect.length) {
      const col = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: theme.deckColor || 0xaaaaaa, roughness: 0.9 }), pillarCollect.length * 2);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      let k = 0;
      for (const it of pillarCollect) {
        const h = it.top - it.gy + 0.5;
        e.set(0, it.hd, 0);
        q.setFromEuler(e);
        p.set(it.x, it.gy + h / 2 - 0.5, it.z);
        sc.set(2.8, h, 2.8);
        col.setMatrixAt(k++, m4.compose(p, q, sc));
        p.set(it.x, it.top - 0.5, it.z);
        sc.set(it.hw * 1.7, 1.4, 3.2);
        col.setMatrixAt(k++, m4.compose(p, q, sc));
      }
      col.count = k;
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);
    }
  }

  // 真实高耸三维山体（带隧道穿山避让口、坡度分层岩草着色，支持落山顶停留并沿山坡开下路面）
  buildMountainMassifs(group, theme) {
    if (!this.mountainPeaks.length) return;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const col = new THREE.Color();
    const sTmp = {};
    const step = 4.2;

    for (const pk of this.mountainPeaks) {
      let minX = pk.x - (pk.rx || 180) - 24;
      let maxX = pk.x + (pk.rx || 180) + 24;
      let minZ = pk.z - (pk.rz || 165) - 24;
      let maxZ = pk.z + (pk.rz || 165) + 24;
      if (Array.isArray(pk.subPeaks)) {
        for (const sp of pk.subPeaks) {
          minX = Math.min(minX, sp.x - (sp.rx || 110) - 20);
          maxX = Math.max(maxX, sp.x + (sp.rx || 110) + 20);
          minZ = Math.min(minZ, sp.z - (sp.rz || 100) - 20);
          maxZ = Math.max(maxZ, sp.z + (sp.rz || 100) + 20);
        }
      }
      const nx = Math.max(8, Math.ceil((maxX - minX) / step));
      const nz = Math.max(8, Math.ceil((maxZ - minZ) / step));
      const stride = nx + 1;
      const vertCount = (nx + 1) * (nz + 1);
      const pos = new Float32Array(vertCount * 3);
      const colors = new Float32Array(vertCount * 3);
      const H = new Float32Array(vertCount);
      const skipVert = new Uint8Array(vertCount);

      for (let j = 0; j <= nz; j++) {
        const z = minZ + (maxZ - minZ) * (j / nz);
        for (let i = 0; i <= nx; i++) {
          const x = minX + (maxX - minX) * (i / nx);
          const vId = j * stride + i;
          const groundY = this.groundFn ? this.groundFn(x, z) : (pk.baseY ?? 2.2);
          const mH = this.mountainHeightAt(x, z, 1e9);
          const y = mH > -1e8 ? Math.max(groundY - 0.6, mH) : (groundY - 0.8);
          H[vId] = y;
          pos[vId * 3] = x;
          pos[vId * 3 + 1] = y;
          pos[vId * 3 + 2] = z;

          // 判断是否在山体隧道洞口门扇区域内：仅裁掉穿过洞门平面的一窄条，上方和两侧由 _buildPortalCliffCaps 与混凝土洞门无缝封实
          const n = this._nearestMain(x, z, this.halfW + 3.5);
          if (n) {
            const s = this.sample(n.i * this.ds, sTmp);
            const latDist = Math.abs((x - s.x) * s.rx + (z - s.z) * s.rz);
            const tz = this.tunnelZoneAt(s.d, 10);
            if (tz) {
              const L = this.length;
              let dm = s.d;
              if (dm < tz.d0 - 16) dm += L;
              const distIn = Math.min(dm - tz.d0, tz.d1 - dm);
              if (distIn >= -1.2 && distIn <= 4.2 && latDist < this.halfW + 2.0) {
                skipVert[vId] = 1;
              }
            }
          }
        }
      }

      for (let j = 0; j <= nz; j++) {
        const z = minZ + (maxZ - minZ) * (j / nz);
        for (let i = 0; i <= nx; i++) {
          const x = minX + (maxX - minX) * (i / nx);
          const vId = j * stride + i;
          const y = H[vId];
          const hx = H[j * stride + Math.min(nx, i + 1)] - H[j * stride + Math.max(0, i - 1)];
          const hz = H[Math.min(nz, j + 1) * stride + i] - H[Math.max(0, j - 1) * stride + i];
          const slopeMag = Math.hypot(hx, hz) / (2 * step);
          const hRel = y - (pk.baseY ?? 2.2);
          const grain = Math.sin(x * 0.14 + z * 0.11) * 0.04;
          if (hRel > 62) {
            // 高海拔灰白石灰岩峰顶
            col.setRGB(0.49 + grain, 0.51 + grain, 0.47 + grain);
          } else if (slopeMag > 0.52) {
            // 陡峭岩壁石壁色
            col.setRGB(0.36 + grain, 0.37 + grain, 0.34 + grain);
          } else if (hRel < 16) {
            // 山脚草坡衔接原地形
            col.setRGB(0.28 + grain, 0.49 + grain, 0.25 + grain);
          } else {
            // 山腰林地苔绿
            col.setRGB(0.24 + grain, 0.44 + grain, 0.23 + grain);
          }
          colors[vId * 3] = clamp(col.r, 0.1, 0.95);
          colors[vId * 3 + 1] = clamp(col.g, 0.1, 0.95);
          colors[vId * 3 + 2] = clamp(col.b, 0.1, 0.95);
        }
      }

      const idx = [];
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          const a = j * stride + i;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          if (skipVert[a] || skipVert[b] || skipVert[c] || skipVert[d]) continue;
          const hA = H[a], hB = H[b], hC = H[c], hD = H[d];
          const groundCheck = (pk.baseY ?? 2.2) + 0.8;
          if (hA <= groundCheck && hB <= groundCheck && hC <= groundCheck && hD <= groundCheck) continue;
          idx.push(a, c, b, b, c, d);
        }
      }

      if (!idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = 'mountainMassif';
      group.add(mesh);
    }

    // 沿山体隧道轴向贴合补建高密度岩石崖壁顶盖，严丝合缝封住洞门上方与山体网格衔接处的全部空洞
    this._buildPortalCliffCaps(group, mat);
  }

  _buildPortalCliffCaps(group, mat) {
    if (!this.tunnelZones.length || !this.mountainPeaks.length) return;
    const hw = this.halfW + 0.6;
    const col = new THREE.Color();
    const sTmp = {};
    const nu = 14;
    const nv = 28;
    const uMin = -2.0;
    const uMax = 14.5;
    const vHalf = hw + 22.0;
    const stride = nv + 1;

    for (const tz of this.tunnelZones) {
      if (tz.style !== 'mountain') continue;
      const hTop = tz.h || 9.8;
      for (let pi = 0; pi < 2; pi++) {
        const dd = pi === 0 ? tz.d0 : tz.d1;
        const inSign = pi === 0 ? 1 : -1;
        const sc0 = this.sample(dd, {});
        if (this._rawPeakHeight(sc0.x, sc0.z) <= -1e8) continue;

        const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
        const colors = new Float32Array((nu + 1) * (nv + 1) * 3);
        const Y = new Float32Array((nu + 1) * (nv + 1));

        for (let iu = 0; iu <= nu; iu++) {
          const u = uMin + (uMax - uMin) * (iu / nu);
          const sc = this.sample(dd + inSign * u, sTmp);
          const archCeil = sc.y + hTop;
          const lipFloor = archCeil + 2.6;
          const riseT = smoothstep01(-1.4, 9.2, u);
          const uBackW = smoothstep01(7.5, uMax - 1.2, u);

          for (let iv = 0; iv <= nv; iv++) {
            const v = -vHalf + (vHalf * 2) * (iv / nv);
            const wx = sc.x + sc.rx * v;
            const wz = sc.z + sc.rz * v;
            const groundY = this.groundFn ? this.groundFn(wx, wz) : 2.2;
            const mtnRaw = this.mountainHeightAt(wx, wz, 1e9);
            const mtnY = mtnRaw > -1e8 ? Math.max(groundY - 0.2, mtnRaw) : groundY;
            const absV = Math.abs(v);
            const vEdgeW = smoothstep01(hw + 11.5, vHalf - 2.0, absV);
            const edgeBlend = Math.max(uBackW, vEdgeW);

            const crag = (1 - edgeBlend) * riseT * (
              1.6 * Math.sin(wx * 0.16 + wz * 0.13)
              + 0.9 * Math.cos(wx * 0.31 - wz * 0.25)
            );
            const targetTop = Math.max(lipFloor, mtnY);
            let cliffY = lipFloor + (targetTop - lipFloor) * Math.pow(riseT, 0.72) + crag;
            let y = cliffY * (1 - edgeBlend) + (mtnY - 0.25) * edgeBlend;
            if (absV <= hw + 2.5) y = Math.max(y, archCeil + 2.2);

            const vid = iu * stride + iv;
            Y[vid] = y;
            pos[vid * 3] = wx;
            pos[vid * 3 + 1] = y;
            pos[vid * 3 + 2] = wz;
          }
        }

        const duApprox = (uMax - uMin) / nu;
        const dvApprox = (vHalf * 2) / nv;
        for (let iu = 0; iu <= nu; iu++) {
          for (let iv = 0; iv <= nv; iv++) {
            const vid = iu * stride + iv;
            const wx = pos[vid * 3];
            const y = Y[vid];
            const wz = pos[vid * 3 + 2];
            const hyU = Y[Math.min(nu, iu + 1) * stride + iv] - Y[Math.max(0, iu - 1) * stride + iv];
            const hyV = Y[iu * stride + Math.min(nv, iv + 1)] - Y[iu * stride + Math.max(0, iv - 1)];
            const slopeMag = Math.hypot(hyU / (2 * duApprox), hyV / (2 * dvApprox));
            const hRel = y - 2.2;
            const grain = Math.sin(wx * 0.14 + wz * 0.11) * 0.04;
            if (hRel > 62) {
              col.setRGB(0.49 + grain, 0.51 + grain, 0.47 + grain);
            } else if (slopeMag > 0.52) {
              col.setRGB(0.36 + grain, 0.37 + grain, 0.34 + grain);
            } else if (hRel < 16) {
              col.setRGB(0.28 + grain, 0.49 + grain, 0.25 + grain);
            } else {
              col.setRGB(0.24 + grain, 0.44 + grain, 0.23 + grain);
            }
            colors[vid * 3] = clamp(col.r, 0.1, 0.95);
            colors[vid * 3 + 1] = clamp(col.g, 0.1, 0.95);
            colors[vid * 3 + 2] = clamp(col.b, 0.1, 0.95);
          }
        }

        const idx = [];
        for (let iu = 0; iu < nu; iu++) {
          for (let iv = 0; iv < nv; iv++) {
            const a = iu * stride + iv;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            if (inSign > 0) idx.push(a, c, b, b, c, d);
            else idx.push(a, b, c, b, d, c);
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = 'mountainPortalCliff';
        group.add(mesh);
      }
    }
  }

  buildTunnel(d0, d1, theme, tn = null) {
    const grp = new THREE.Group();
    const M = 16;
    const hw = this.halfW + 0.6;
    const hTop = tn?.h || theme.tunnelH || 9.8;
    const tStyle = tn?.style || theme.tunnelStyle || 'default';
    const segs = Math.ceil((d1 - d0) / 3);
    const s = {};

    if (tStyle === 'glassLava') {
      // 透明玻璃钢岩浆海底穿山隧道：内层透明钢化玻璃穹顶 + 粗重深色钢骨拱肋 + 外层紧贴翻涌岩浆腔与浮岩
      const posG = [], uvG = [], posL = [], uvL = [], idx = [];
      const lavaR = hw + 7.2;
      const lavaH = hTop + 6.8;
      for (let k = 0; k <= segs; k++) {
        this.sample(d0 + ((d1 - d0) * k) / segs, s);
        for (let m = 0; m <= M; m++) {
          const a = Math.PI * (m / M);
          const lat = -Math.cos(a) * hw;
          const y = s.y + this.wallH + Math.sin(a) * (hTop - this.wallH);
          posG.push(s.x + s.rx * lat, y, s.z + s.rz * lat);
          uvG.push((m / M) * 4, (k * 3) / 10);

          const latL = -Math.cos(a) * lavaR;
          const yL = s.y + this.wallH + Math.sin(a) * (lavaH - this.wallH) - (m === 0 || m === M ? 3.2 : 0);
          posL.push(s.x + s.rx * latL, yL, s.z + s.rz * latL);
          uvL.push((m / M) * 3.5, (k * 3) / 22);
        }
      }
      for (let k = 0; k < segs; k++) {
        for (let m = 0; m < M; m++) {
          const a = k * (M + 1) + m, b = a + M + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }

      // 1. 贴在玻璃钢外壳外的滚烫岩浆腔内壁（直接自发光流动岩浆纹，隔着玻璃满眼通红沸腾）
      const lavaCv = document.createElement('canvas');
      lavaCv.width = 256;
      lavaCv.height = 256;
      const lg = lavaCv.getContext('2d');
      if (lg) {
        const grad = lg.createLinearGradient(0, 0, 256, 256);
        grad.addColorStop(0, '#c82604');
        grad.addColorStop(0.5, '#ff590a');
        grad.addColorStop(1, '#d83006');
        lg.fillStyle = grad;
        lg.fillRect(0, 0, 256, 256);
        // 炽热黄亮岩浆流脉
        for (let bi = 0; bi < 42; bi++) {
          const bx = ((bi * 73) % 256);
          const by = ((bi * 137) % 256);
          const rad = 18 + (bi % 5) * 10;
          const rg = lg.createRadialGradient(bx, by, 2, bx, by, rad);
          rg.addColorStop(0, 'rgba(255,244,120,0.95)');
          rg.addColorStop(0.45, 'rgba(255,130,22,0.72)');
          rg.addColorStop(1, 'rgba(255,60,0,0)');
          lg.fillStyle = rg;
          lg.beginPath();
          lg.arc(bx, by, rad, 0, Math.PI * 2);
          lg.fill();
        }
        // 漂浮暗黑玄武岩焦壳碎块（衬托亮红岩浆强烈对比）
        lg.fillStyle = 'rgba(34,12,8,0.62)';
        for (let ci = 0; ci < 26; ci++) {
          const cx = ((ci * 97 + 31) % 256);
          const cy = ((ci * 53 + 19) % 256);
          lg.beginPath();
          lg.ellipse(cx, cy, 12 + (ci % 4) * 5, 7 + (ci % 3) * 4, (ci % 6) * 0.5, 0, Math.PI * 2);
          lg.fill();
        }
      }
      const lavaTex = new THREE.CanvasTexture(lavaCv);
      lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
      lavaTex.colorSpace = THREE.SRGBColorSpace;
      this.lavaTunnelTextures.push(lavaTex);

      const gLava = new THREE.BufferGeometry();
      gLava.setAttribute('position', new THREE.Float32BufferAttribute(posL, 3));
      gLava.setAttribute('uv', new THREE.Float32BufferAttribute(uvL, 2));
      gLava.setIndex(idx);
      gLava.computeVertexNormals();
      const lavaShell = new THREE.Mesh(
        gLava,
        new THREE.MeshBasicMaterial({ map: lavaTex, side: THREE.DoubleSide })
      );
      grp.add(lavaShell);

      // 1b. 外侧深色火山玄武岩包壳（从山外看是浑然一体的火山岩壁，不会裸露一大截发光橙色管壳）
      const posRock = [];
      const rockR = lavaR + 1.25;
      const rockH = lavaH + 1.25;
      for (let k = 0; k <= segs; k++) {
        this.sample(d0 + ((d1 - d0) * k) / segs, s);
        for (let m = 0; m <= M; m++) {
          const a = Math.PI * (m / M);
          const jitter = Math.sin(k * 1.9 + m * 2.7) * 0.75 + Math.cos(k * 0.8 - m * 1.6) * 0.55;
          const latR = -Math.cos(a) * (rockR + jitter);
          const yR = s.y + this.wallH + Math.sin(a) * (rockH - this.wallH + jitter * 0.85) - (m === 0 || m === M ? 4.2 : 0);
          posRock.push(s.x + s.rx * latR, yR, s.z + s.rz * latR);
        }
      }
      const gRock = new THREE.BufferGeometry();
      gRock.setAttribute('position', new THREE.Float32BufferAttribute(posRock, 3));
      gRock.setIndex(idx);
      gRock.computeVertexNormals();
      const rockShell = new THREE.Mesh(
        gRock,
        new THREE.MeshStandardMaterial({ color: 0x352522, roughness: 0.94, metalness: 0.04, flatShading: true, side: THREE.DoubleSide })
      );
      grp.add(rockShell);

      // 2. 玻璃外翻滚的发光岩浆泡/熔岩块（疾驰穿过时产生强烈视差）
      const blobGeo = new THREE.IcosahedronGeometry(1.4, 0);
      const blobMatHot = new THREE.MeshBasicMaterial({ color: 0xffd244 });
      const blobMatDark = new THREE.MeshStandardMaterial({ color: 0x2a1410, emissive: 0xaa2804, emissiveIntensity: 0.6, roughness: 0.8 });
      const blobSteps = Math.max(12, Math.floor((d1 - d0) / 14));
      for (let bi = 0; bi < blobSteps; bi++) {
        const bd = d0 + 12 + ((d1 - d0 - 24) * bi) / Math.max(1, blobSteps - 1);
        this.sample(bd, s);
        for (let pair = 0; pair < 2; pair++) {
          const ang = 0.22 + (((bi * 1.37 + pair * 1.91) % 1) * (Math.PI - 0.44));
          const radOff = hw + 2.4 + ((bi + pair * 3) % 3) * 1.25;
          const bMesh = new THREE.Mesh(blobGeo, (bi + pair) % 2 === 0 ? blobMatHot : blobMatDark);
          const lat = -Math.cos(ang) * radOff;
          const by = s.y + this.wallH + Math.sin(ang) * (hTop - this.wallH + 2.6);
          bMesh.position.set(s.x + s.rx * lat, by, s.z + s.rz * lat);
          const sc = 0.8 + ((bi * 7 + pair * 3) % 5) * 0.35;
          bMesh.scale.set(sc * 1.2, sc * 0.75, sc * 1.4);
          grp.add(bMesh);
        }
      }

      // 3. 透明玻璃钢弧形罩（带淡淡反光条纹与接缝线，高透明度不挡外侧滚烫岩浆）
      const glCv = document.createElement('canvas');
      glCv.width = 256;
      glCv.height = 256;
      const gg = glCv.getContext('2d');
      if (gg) {
        gg.fillStyle = 'rgba(145, 225, 255, 0.24)';
        gg.fillRect(0, 0, 256, 256);
        gg.strokeStyle = 'rgba(210, 245, 255, 0.55)';
        gg.lineWidth = 4;
        gg.strokeRect(2, 2, 252, 252);
        gg.fillStyle = 'rgba(255, 255, 255, 0.16)';
        gg.beginPath();
        gg.moveTo(28, 0); gg.lineTo(74, 0); gg.lineTo(18, 256); gg.lineTo(-10, 256);
        gg.closePath();
        gg.fill();
      }
      const glTex = new THREE.CanvasTexture(glCv);
      glTex.wrapS = glTex.wrapT = THREE.RepeatWrapping;
      glTex.colorSpace = THREE.SRGBColorSpace;

      const gGlass = new THREE.BufferGeometry();
      gGlass.setAttribute('position', new THREE.Float32BufferAttribute(posG, 3));
      gGlass.setAttribute('uv', new THREE.Float32BufferAttribute(uvG, 2));
      gGlass.setIndex(idx);
      gGlass.computeVertexNormals();
      const glassMesh = new THREE.Mesh(
        gGlass,
        new THREE.MeshStandardMaterial({
          map: glTex,
          color: 0xb5ecff,
          transparent: true,
          opacity: 0.34,
          roughness: 0.08,
          metalness: 0.18,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      glassMesh.renderOrder = 3;
      grp.add(glassMesh);

      // 4. 粗重玻璃钢暗黑钢骨架拱肋 + 纵梁 + 内侧暖橙警示灯条
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.42, metalness: 0.78 });
      const ribGeo = new THREE.TorusGeometry(hw + 0.2, 0.42, 7, 22, Math.PI);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false });
      const lampGeo = new THREE.BoxGeometry(0.9, 0.22, 2.4);
      const yScale = (hTop - this.wallH + 0.2) / (hw + 0.2);
      for (let ld = d0 + 6; ld <= d1 - 6; ld += 13) {
        this.sample(ld, s);
        const rib = new THREE.Mesh(ribGeo, ribMat);
        rib.scale.set(1, yScale, 1);
        rib.position.set(s.x, s.y + this.wallH, s.z);
        rib.rotation.y = s.hd;
        grp.add(rib);

        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(s.x, s.y + hTop - 0.52, s.z);
        lamp.rotation.y = s.hd;
        grp.add(lamp);
      }

      // 3 条贯穿全长的纵梁把钢拱肋锁成一个玻璃钢笼子
      const railAngles = [Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75];
      for (const ra of railAngles) {
        const bPos = [], bIdx = [];
        const bHalf = 0.28;
        for (let k = 0; k <= segs; k++) {
          this.sample(d0 + ((d1 - d0) * k) / segs, s);
          const lat = -Math.cos(ra) * (hw + 0.12);
          const y = s.y + this.wallH + Math.sin(ra) * (hTop - this.wallH + 0.12);
          const cx = s.x + s.rx * lat, cz = s.z + s.rz * lat;
          bPos.push(cx, y - bHalf, cz, cx, y + bHalf, cz);
        }
        for (let k = 0; k < segs; k++) {
          const a = k * 2;
          bIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
        bg.setIndex(bIdx);
        bg.computeVertexNormals();
        grp.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.45, metalness: 0.75, side: THREE.DoubleSide })));
      }

      // 5. 隧道两端厚重钢铁防爆洞门框（牢牢咬入山脚火山岩体）
      const portalMat = new THREE.MeshStandardMaterial({ color: 0x333a44, roughness: 0.5, metalness: 0.72 });
      const warnMat = new THREE.MeshStandardMaterial({ color: 0xff9d1a, emissive: 0x552200, emissiveIntensity: 0.45, roughness: 0.45 });
      for (let pi = 0; pi < 2; pi++) {
        const dd = pi === 0 ? d0 : d1;
        this.sample(dd, s);
        const frame = new THREE.Mesh(new THREE.TorusGeometry(hw + 1.4, 1.85, 8, 22, Math.PI), portalMat);
        frame.scale.set(1, (hTop - this.wallH + 1.5) / (hw + 1.4), 1);
        frame.position.set(s.x, s.y + this.wallH, s.z);
        frame.rotation.y = s.hd;
        grp.add(frame);

        const collar = new THREE.Mesh(new THREE.TorusGeometry(hw + 0.4, 0.42, 6, 22, Math.PI), warnMat);
        collar.scale.set(1, (hTop - this.wallH + 0.4) / (hw + 0.4), 1);
        collar.position.set(s.x, s.y + this.wallH, s.z);
        collar.rotation.y = s.hd;
        grp.add(collar);
      }

      this.tunnels = this.tunnels || [];
      this.tunnels.push([d0, d1]);
      return grp;
    }

    const posI = [], uvI = [], posO = [], idx = [];
    for (let k = 0; k <= segs; k++) {
      this.sample(d0 + ((d1 - d0) * k) / segs, s);
      for (let m = 0; m <= M; m++) {
        const a = Math.PI * (m / M);
        const lat = -Math.cos(a) * hw;
        const y = s.y + this.wallH + Math.sin(a) * (hTop - this.wallH);
        posI.push(s.x + s.rx * lat, y, s.z + s.rz * lat);
        uvI.push((m / M) * 3, (k * 3) / 8);
        const lo = -Math.cos(a) * (hw + 2.5);
        posO.push(s.x + s.rx * lo, s.y + this.wallH + Math.sin(a) * (hTop + 2.5 - this.wallH) - (m === 0 || m === M ? 1.5 : 0), s.z + s.rz * lo);
      }
    }
    for (let k = 0; k < segs; k++)
      for (let m = 0; m < M; m++) {
        const a = k * (M + 1) + m, b = a + M + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const gi = new THREE.BufferGeometry();
    gi.setAttribute('position', new THREE.Float32BufferAttribute(posI, 3));
    gi.setAttribute('uv', new THREE.Float32BufferAttribute(uvI, 2));
    gi.setIndex(idx);
    gi.computeVertexNormals();
    const tt = tunnelTexture(tStyle);
    const emInt = tStyle === 'mountain' ? 0.16 : tStyle === 'intestine' ? 0.12 : 0.35;
    const rough = tStyle === 'intestine' ? 0.35 : 0.85;
    const inner = new THREE.Mesh(gi, new THREE.MeshStandardMaterial({ map: tt, emissiveMap: tt, emissive: 0xffffff, emissiveIntensity: emInt, roughness: rough, side: THREE.DoubleSide }));
    inner.castShadow = true;
    grp.add(inner);

    const hasSculptedMountain = this.mountainPeaks.length > 0 && tStyle === 'mountain';
    if (!hasSculptedMountain) {
      const go = new THREE.BufferGeometry();
      go.setAttribute('position', new THREE.Float32BufferAttribute(posO, 3));
      go.setIndex(idx);
      go.computeVertexNormals();
      const outerCol = tn?.outer ?? theme.tunnelOuter ?? (tStyle === 'intestine' ? 0x431921 : tStyle === 'mountain' ? 0x454a42 : 0x8d8478);
      const outer = new THREE.Mesh(go, new THREE.MeshStandardMaterial({ color: outerCol, roughness: tStyle === 'intestine' ? 0.48 : 1, side: THREE.DoubleSide }));
      outer.castShadow = true;
      outer.receiveShadow = true;
      grp.add(outer);
    }

    // 隧道内顶部琥珀警示照明灯条
    if (tStyle === 'mountain') {
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb74d, toneMapped: false });
      const lampGeo = new THREE.BoxGeometry(1.1, 0.22, 2.2);
      for (let ld = d0 + 10; ld <= d1 - 10; ld += 22) {
        this.sample(ld, s);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(s.x, s.y + hTop - 0.45, s.z);
        lamp.rotation.y = s.hd;
        grp.add(lamp);
      }
    }

    // 洞口挡土端墙 + 翼墙 + 拱圈门框
    const portalMat = theme.portalMat || new THREE.MeshStandardMaterial({
      color: tStyle === 'intestine' ? 0x4d1d26 : tStyle === 'mountain' ? 0x5c626a : 0xe8e2d4,
      roughness: tStyle === 'intestine' ? 0.45 : 0.85,
    });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x4e545c, roughness: 0.9 });
    for (let pi = 0; pi < 2; pi++) {
      const dd = pi === 0 ? d0 : d1;
      this.sample(dd, s);
      if (tStyle === 'mountain') {
        const portalGrp = new THREE.Group();
        portalGrp.position.set(s.x, s.y, s.z);
        portalGrp.rotation.y = s.hd + (pi === 0 ? 0 : Math.PI);

        // 厚重山体混凝土挡土墙（按隧道实际半椭圆拱顶挖空洞门，杜绝顶部月牙空隙；顶与两侧深深咬入山体岩壁）
        const wallShape = new THREE.Shape();
        const spanW = hw + 15.0;
        const topWallH = hTop + 7.5;
        wallShape.moveTo(-spanW, -2.8);
        wallShape.lineTo(spanW, -2.8);
        wallShape.lineTo(spanW, topWallH);
        wallShape.lineTo(-spanW, topWallH);
        wallShape.closePath();

        const holePath = new THREE.Path();
        holePath.moveTo(-hw, -0.5);
        holePath.lineTo(-hw, this.wallH);
        for (let m = 1; m < M; m++) {
          const a = Math.PI * (m / M);
          holePath.lineTo(-Math.cos(a) * hw, this.wallH + Math.sin(a) * (hTop - this.wallH));
        }
        holePath.lineTo(hw, this.wallH);
        holePath.lineTo(hw, -0.5);
        holePath.closePath();
        wallShape.holes.push(holePath);

        const headGeo = new THREE.ExtrudeGeometry(wallShape, { depth: 7.6, bevelEnabled: false });
        headGeo.translate(0, 0, -2.8);
        const headMesh = new THREE.Mesh(headGeo, portalMat);
        headMesh.castShadow = true;
        headMesh.receiveShadow = true;
        portalGrp.add(headMesh);

        // 顶部混凝土帽檐挑梁（卡住岩石崖底）
        const coping = new THREE.Mesh(new THREE.BoxGeometry(spanW * 2 + 0.6, 1.35, 3.2), wingMat);
        coping.position.set(0, topWallH, -1.6);
        coping.castShadow = true;
        coping.receiveShadow = true;
        portalGrp.add(coping);

        // 左右对称八字斜向翼墙贴入山脚两侧护坡
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, hTop + 4.8, 12.4), wingMat);
          wing.position.set(side * (hw + 3.4), (hTop + 4.8) * 0.5 - 1.2, -7.8);
          wing.rotation.y = -side * 0.28;
          wing.castShadow = true;
          wing.receiveShadow = true;
          portalGrp.add(wing);
        }

        // 洞口正立面拱圈警示凸缘（贴于洞门外侧前立面）
        const trim = new THREE.Mesh(
          new THREE.TorusGeometry(hw + 0.55, 0.72, 8, 22, Math.PI),
          new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.7 }),
        );
        trim.scale.set(1, (hTop - this.wallH + 0.65) / (hw + 0.55), 1);
        trim.position.set(0, this.wallH, -2.82);
        portalGrp.add(trim);
        grp.add(portalGrp);
      } else {
        const frame = new THREE.Mesh(
          new THREE.TorusGeometry(hw + 1.2, 1.3, 8, 20, Math.PI),
          portalMat,
        );
        frame.scale.set(1, (hTop - this.wallH + 1.2) / (hw + 1.2), 1);
        frame.position.set(s.x, s.y + this.wallH, s.z);
        frame.rotation.y = s.hd;
        frame.castShadow = true;
        grp.add(frame);
      }
    }
    this.tunnels = this.tunnels || [];
    this.tunnels.push([d0, d1]);
    return grp;
  }

  dAt(x, z) {
    const n = this._nearestMain(x, z, 400);
    return n ? n.i * this.ds : 0;
  }

  buildShoulders(cfg) {
    const N = this.N, hw = this.halfW + 0.6, w = cfg.width;
    const pos = [], uv = [], idx = [];
    for (let side = -1; side <= 1; side += 2) {
      let run = [];
      const flush = () => {
        if (run.length > 3) {
          const start = pos.length / 3;
          for (let k = 0; k < run.length; k++) {
            const i = run[k] % N;
            const sb = Math.sin(this.bank[i]);
            for (const l of [hw, hw + w]) {
              const lat = side * l;
              pos.push(this.px[i] + this.rx[i] * lat, this.py[i] + side * hw * sb - 0.02 - (l > hw ? 0.15 : 0), this.pz[i] + this.rz[i] * lat);
              uv.push((this.px[i] + this.rx[i] * lat) / 8, (this.pz[i] + this.rz[i] * lat) / 8);
            }
          }
          for (let k = 0; k < run.length - 1; k++) {
            const a = start + k * 2;
            if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        }
        run = [];
      };
      for (let r = 0; r <= N; r++) {
        const i = r % N;
        let blocked = this.bridge[i] || this.jumpGap[i] || this.isMainWallOpenAt(i, side) || this.isCliffDropAt(i, side);
        if (!blocked && this.branches.length) {
          const ox = this.px[i] + this.rx[i] * side * (hw + w * 0.6);
          const oz = this.pz[i] + this.rz[i] * side * (hw + w * 0.6);
          for (const br of this.branches) {
            const bn = br.nearest(ox, oz, br.halfW + 1.6);
            if (bn && Math.abs(br.py[bn.i] - this.py[i]) < 4.5) { blocked = true; break; }
          }
        }
        if (blocked) flush();
        else run.push(r);
      }
      flush();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const t = groundTexture(cfg.tex);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }

  buildPillars(groundFn, theme) {
    const N = this.N;
    const mats = [];
    const step = 12;
    for (let i = 0; i < N; i += step) {
      if (this.jumpGap[i]) continue;
      const x = this.px[i], z = this.pz[i], y = this.py[i];
      if (this.volcanoCrater && Math.hypot(x - this.volcanoCrater.x, z - this.volcanoCrater.z) < 470 && y > 16) continue;
      const gy = groundFn(x, z);
      const top = y - 1.6;
      if (top - gy < 1.2) continue;
      // 立交处下方有另一段赛道时不放
      let blocked = false;
      this.forEachNear(x, z, this.halfW + 6, (j) => {
        const di = Math.abs(j - i);
        if (Math.min(di, N - di) > 40 && this.py[j] < y - 3) blocked = true;
      });
      if (blocked) continue;
      mats.push({ x, z, gy, top, hd: this.hd[i] });
    }
    const grp = new THREE.Group();
    if (!mats.length) return grp;
    const col = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: theme.deckColor || 0xaaaaaa, roughness: 0.9 }), mats.length * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    let k = 0;
    for (const it of mats) {
      const h = it.top - it.gy + 0.5;
      e.set(0, it.hd, 0);
      q.setFromEuler(e);
      p.set(it.x, it.gy + h / 2 - 0.5, it.z);
      sc.set(3.2, h, 3.2);
      col.setMatrixAt(k++, m4.compose(p, q, sc));
      p.set(it.x, it.top - 0.5, it.z);
      sc.set(this.halfW * 1.7, 1.4, 3.6);
      col.setMatrixAt(k++, m4.compose(p, q, sc));
    }
    col.count = k;
    col.castShadow = true;
    col.receiveShadow = true;
    grp.add(col);
    return grp;
  }

  _makeSuperGateTex(label, closed) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 144;
    const g = c.getContext('2d');
    g.fillStyle = closed ? '#450a0a' : '#064e3b';
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = closed ? '#ff4b5c' : '#2ee6b8';
    g.lineWidth = 8;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.fillStyle = '#ffffff';
    g.font = '900 44px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, c.width / 2, 48);
    g.fillStyle = closed ? '#ff9ea8' : '#7ef9dc';
    g.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(closed ? '最后一圈入口已关闭' : '超级近道开放中', c.width / 2, 102);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  hasOpenSuperGate() {
    return this.branches.some((b) => b.type === 'super' && !b.entryClosed);
  }

  setSuperGateClosed(closed) {
    const transitioned = [];
    for (const br of this.branches) {
      if (br.type !== 'super') continue;
      if (!!closed && !br.entryClosed) transitioned.push(br.label || '超级通道');
      br.entryClosed = !!closed;
    }
    for (const sg of this.superGates) {
      const isClosed = !!sg.br.entryClosed;
      sg.curtain.visible = isClosed;
      sg.beaconMat.color.setHex(isClosed ? 0xff2238 : 0x00f5d4);
      sg.beaconMat.emissive.setHex(isClosed ? 0xff1e38 : 0x00f5d4);
      sg.signMat.map = isClosed ? sg.closedTex : sg.openTex;
      sg.signMat.needsUpdate = true;
    }
    return transitioned;
  }

  // 生成开赛前房间赛道俯瞰图点位标注列表（带①②编号、弯道/直线/岔路/隧道/近道坐标）
  getPreviewAnnotations(mapCfg) {
    const cfg = mapCfg?.track || mapCfg || {};
    const raw = [];
    const L = this.length;
    const sStart = this.sample(0, {});
    raw.push({
      d: 0,
      x: sStart.x,
      z: sStart.z,
      nx: sStart.rx,
      nz: sStart.rz,
      kind: 'start',
      title: this.ironPipe ? '直线铁管起终点' : '起终点线',
      prio: 10,
    });

    if (Array.isArray(mapCfg?.keyPoints) && mapCfg.keyPoints.length) {
      for (let i = 0; i < mapCfg.keyPoints.length; i++) {
        const kp = mapCfg.keyPoints[i];
        const seg = kp.branch ? (this.branches?.find((b) => b.id === kp.branch) || this) : this;
        const d = ((kp.f || 0) % 1) * seg.length;
        const sp = seg.sample(d, {});
        raw.push({
          d: kp.branch ? (seg.mainDAtBranchD?.(d) ?? d) : d,
          x: sp.x + sp.rx * (kp.lat || 0),
          z: sp.z + sp.rz * (kp.lat || 0),
          nx: sp.rx * (kp.side || 1),
          nz: sp.rz * (kp.side || 1),
          kind: 'start',
          title: kp.phase === 'final' ? `末圈点 ${kp.title}` : `必经点 ${kp.title}`,
          prio: 10,
        });
      }
    }

    if (this.isTube && this.tubeLandmarks.length) {
      for (const lm of this.tubeLandmarks) {
        const d = ((lm.f || 0) % 1) * L;
        const sp = this.sample(d, {});
        raw.push({
          d,
          x: sp.x,
          z: sp.z,
          nx: sp.rx,
          nz: sp.rz,
          kind: lm.kind || 'bend',
          title: lm.title,
          prio: 9,
        });
      }
    }

    if (this.isTube && this.perforations.length) {
      for (const pf of this.perforations) {
        const d = ((pf.f || 0) % 1) * L;
        const sp = this.sample(d, {});
        raw.push({
          d,
          x: sp.x,
          z: sp.z,
          nx: sp.rx,
          nz: sp.rz,
          kind: 'perforation',
          title: pf.label || '胃穿孔破洞',
          prio: 9,
        });
      }
    }

    // 1. 红绿灯
    if (Array.isArray(cfg.trafficLights)) {
      for (let i = 0; i < cfg.trafficLights.length; i++) {
        const tl = cfg.trafficLights[i];
        const d = tl.at ? this.dAt(tl.at[0], tl.at[1]) : (tl.f || 0) * L;
        const sp = this.sample(d, {});
        raw.push({
          d,
          x: sp.x,
          z: sp.z,
          nx: -sp.rx,
          nz: -sp.rz,
          kind: 'light',
          title: '红绿灯',
          prio: 8,
        });
      }
    }

    // 2. 山体/普通隧道
    for (let i = 0; i < this.tunnelZones.length; i++) {
      const tz = this.tunnelZones[i];
      const dMid = ((tz.d0 + tz.d1) * 0.5) % L;
      const sp = this.sample(dMid, {});
      raw.push({
        d: dMid,
        x: sp.x,
        z: sp.z,
        nx: sp.rx,
        nz: sp.rz,
        kind: 'tunnel',
        title: tz.style === 'mountain' ? '山体隧道' : '弯道暗洞',
        prio: 8,
      });
    }

    // 3. 分叉支路、180度漂移窄近道与超级近道 / 管道细洞岔道
    for (const br of this.branches) {
      const spIn = this.sample(br.splitD, {});
      const spMid = br.sample(br.length * 0.5, {});
      raw.push({
        d: br.splitD,
        x: spIn.x,
        z: spIn.z,
        nx: br.splitSide * spIn.rx,
        nz: br.splitSide * spIn.rz,
        kind: br.type,
        title: this.isTube
          ? `${br.label || '细洞岔管'}入口`
          : br.type === 'super'
            ? `${br.label || '超级近道'}入口`
            : br.type === 'shortcut'
              ? '180度漂移窄近道入口'
              : `${br.label || '岔路'}分流口`,
        prio: 9,
      });
      raw.push({
        d: (br.splitD + br.spanD * 0.5) % L,
        x: spMid.x,
        z: spMid.z,
        nx: br.splitSide * spMid.rx,
        nz: br.splitSide * spMid.rz,
        kind: br.type,
        title: br.label || (br.type === 'super' ? '超级通道' : br.type === 'shortcut' ? '180度漂移近道' : '岔路通道'),
        prio: 9,
      });
    }

    // 4. 外接高速收费站与封闭出口匝道
    if (Array.isArray(cfg.highwayRamps)) {
      for (const rm of cfg.highwayRamps) {
        const d = rm.at ? this.dAt(rm.at[0], rm.at[1]) : (rm.f || 0) * L;
        const sp = this.sample(d, {});
        raw.push({
          d,
          x: sp.x,
          z: sp.z,
          nx: (rm.side ?? -1) * sp.rx,
          nz: (rm.side ?? -1) * sp.rz,
          kind: 'ramp',
          title: rm.sign || (rm.kind === 'entry' ? '高速收费站' : '封闭出口'),
          prio: 7,
        });
      }
    }

    // 5. 高铁道口与弹簧跳台
    const railCfgs = Array.isArray(cfg.railways)
      ? cfg.railways
      : (cfg.railway ? [cfg.railway] : []);
    for (const rw of railCfgs) {
      if (!Array.isArray(rw.crossings)) continue;
      for (const cr of rw.crossings) {
        const d = this.dAt(cr[0], cr[1]);
        const sp = this.sample(d, {});
        raw.push({
          d,
          x: sp.x,
          z: sp.z,
          nx: sp.rx,
          nz: sp.rz,
          kind: 'rail',
          title: `${rw.stationName || '高铁'}平交口`,
          prio: 6,
        });
      }
    }

    // 6. 自动扫描主线曲率极值弯道与较长直道（避免和已有地标太近）
    const N = this.N;
    const minGap = Math.max(95, L / 24);
    for (let i = 4; i < N - 4; i += 4) {
      const c = this.curv[i];
      const ac = Math.abs(c);
      if (ac > 0.017) {
        const prevAc = Math.abs(this.curv[(i - 4 + N) % N]);
        const nextAc = Math.abs(this.curv[(i + 4) % N]);
        if (ac >= prevAc && ac >= nextAc) {
          const d = i * this.ds;
          const tooClose = raw.some((item) => {
            const diff = Math.abs(((d - item.d + L * 1.5) % L) - L * 0.5);
            return diff < minGap;
          });
          if (!tooClose) {
            const sp = this.sample(d, {});
            const turnRight = c < 0;
            const label = ac > 0.032 ? (turnRight ? '右急折弯' : '左急折弯') : (turnRight ? '右弯道' : '左弯道');
            raw.push({
              d,
              x: sp.x,
              z: sp.z,
              nx: (turnRight ? -1 : 1) * sp.rx,
              nz: (turnRight ? -1 : 1) * sp.rz,
              kind: 'bend',
              title: label,
              prio: 4,
            });
          }
        }
      }
    }

    // 长直道段扫面（连续曲率低于阈值且足够长）
    let stStart = -1;
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      if (Math.abs(this.curv[k]) < 0.0065 && i < N) {
        if (stStart < 0) stStart = i;
      } else if (stStart >= 0) {
        const span = (i - stStart) * this.ds;
        if (span >= 145) {
          const midI = Math.floor((stStart + i) * 0.5) % N;
          const d = midI * this.ds;
          const tooClose = raw.some((item) => {
            const diff = Math.abs(((d - item.d + L * 1.5) % L) - L * 0.5);
            return diff < minGap * 0.9;
          });
          if (!tooClose) {
            const sp = this.sample(d, {});
            raw.push({
              d,
              x: sp.x,
              z: sp.z,
              nx: sp.rx,
              nz: sp.rz,
              kind: 'straight',
              title: '高速直段',
              prio: 5,
            });
          }
        }
        stStart = -1;
      }
    }

    raw.sort((a, b) => a.d - b.d);

    // 空间去重（距离极近低优先级点位并入高优先级点位，保持图面编号清晰可读）
    const out = [];
    for (const pt of raw) {
      let merged = false;
      for (const kept of out) {
        if (Math.hypot(pt.x - kept.x, pt.z - kept.z) < 58 && kept.kind === pt.kind) {
          merged = true;
          break;
        }
        if (Math.hypot(pt.x - kept.x, pt.z - kept.z) < 42 && pt.prio <= 5 && kept.prio > 5) {
          merged = true;
          break;
        }
      }
      if (!merged) out.push(pt);
    }

    // 限制上限保证图面编号工整美观（最多 24 个核心标号）
    while (out.length > 24) {
      let dropIdx = -1;
      let minScore = 999;
      for (let i = 1; i < out.length; i++) {
        if (out[i].prio < minScore) {
          minScore = out[i].prio;
          dropIdx = i;
        }
      }
      if (dropIdx > 0) out.splice(dropIdx, 1);
      else break;
    }

    for (let i = 0; i < out.length; i++) out[i].num = i + 1;
    return out;
  }
}
