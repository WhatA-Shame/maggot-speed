import * as THREE from 'three';
import { clamp, wrapAngle, damp } from './util.js';
import { updateFlames } from './vehicle.js';

const _vUp = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vLeft = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _tubeB = {};

// 联机远端车手（用于渲染其他真实玩家，或非房主客户端镜像房主同步过来的电脑车手）
export class RemoteCar {
  constructor(track, model, name, charStats, opts = {}) {
    this.track = track;
    this.model = model;
    this.name = name || '联机车手';
    this.charStats = charStats || {};
    this.isPlayer = false;
    this.isRemote = true;
    this.isRemoteHuman = !!opts.isHuman;
    this.netId = opts.netId || null;
    this.isPolice = !!opts.isPolice;
    this.slot = opts.slot ?? 0;

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.h = 0;
    this.s = 0;
    this.d = 0;
    this.dist = 0;
    this.lat = 0;
    this.latV = 0;
    this.progress = 0;
    this.lapsDone = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapTimes = [];
    this.items = [];
    this.stats = { drift: 0, small: 0, perfect: 0, double: 0, nitro: 0, crash: 0, top: 0, land: 0, attack: 0, perfectAtk: 0 };

    // 插值目标
    this.tx = 0;
    this.ty = 0;
    this.tz = 0;
    this.th = 0;
    this.ts = 0;
    this.tPitch = 0;
    this.tRoll = 0;
    this.pitchVis = 0;
    this.rollVis = 0;
    this.steer = 0;
    this.driftDir = 0;
    this.drifting = false;
    this.nitroTime = 0;
    this.smallBoost = 0;
    this.padTime = 0;
    this.startBoost = 0;
    this.spin = 0;
    this.spinAng = 0;
    this.resetT = 0;
    this.attackT = 0;
    this.attackDir = 0;
    this.shield = 0;
    this.airborne = false;
    this.flyHeight = 0;
    this.trainAirT = 0;
    this.dungBallT = 0;
    this.bumpJoltT = 0;
    this.onMountain = false;
    this.theta = 0;
    this.policeStunned = false;
    this.policeGone = false;
    this.hint = 0;
    this.activeBranch = null;
    this.lastSnapMs = 0;

    this._roadHeightFn = (wx, wz) => {
      if (this.onMountain && this.track?.mountainSurfaceAt) {
        return this.track.mountainSurfaceAt(wx, wz, (this.y ?? 0) + 6).y;
      }
      if (this.track?.roadHeightAt) return this.track.roadHeightAt(wx, wz, this.y, this.hint);
      return this.y;
    };
  }

  reset(d, lat) {
    const s = this.track.sample(d, {});
    const off = this.track.surfaceOffset(s, lat, {});
    this.x = off.x;
    this.y = off.surfY;
    this.z = off.z;
    this.tx = this.x;
    this.ty = this.y;
    this.tz = this.z;
    this.h = s.hd;
    this.th = s.hd;
    this.s = 0;
    this.ts = 0;
    this.d = s.d;
    this.dist = d;
    this.progress = d;
    this.lapsDone = d < 0 ? -1 : 0;
    this.lat = lat;
    this.hint = s.i;
    this.theta = off.theta || 0;
    this.finished = false;
    this.finishTime = 0;
    this.lastSnapMs = performance.now();
  }

  applySnapshot(arr) {
    if (!Array.isArray(arr) || arr.length < 21) return;
    this.tx = arr[0];
    this.ty = arr[1];
    this.tz = arr[2];
    this.th = arr[3];
    this.ts = arr[4];
    this.tPitch = arr[5] || 0;
    this.tRoll = arr[6] || 0;
    const dDir = arr[7] || 0;
    this.drifting = dDir !== 0;
    this.driftDir = dDir;
    this.nitroTime = arr[8] ? 0.5 : 0;
    this.smallBoost = arr[9] ? 0.4 : 0;
    this.spin = arr[10] ? 0.5 : 0;
    this.resetT = arr[11] ? 0.4 : 0;
    const atkDir = arr[12] || 0;
    if (atkDir !== 0 && this.attackT <= 0) {
      this.attackT = 0.48;
      this.attackDir = atkDir;
    } else if (atkDir === 0) {
      this.attackDir = 0;
    }
    this.shield = arr[13] ? 1 : 0;
    this.airborne = !!arr[14];
    this.flyHeight = arr[15] || 0;
    this.trainAirT = arr[16] ? 0.5 : 0;
    if (arr[17] && !this.finished) this.finished = true;
    this.progress = arr[18] || 0;
    this.lapsDone = arr[19] || 0;
    this.steer = arr[20] || 0;
    this.onMountain = !!arr[21];
    this.theta = arr[22] || 0;
    this.policeStunned = !!arr[24];
    this.lastSnapMs = performance.now();

    // 若落差太大（刚开局或复位传送）直接瞬移对齐，不做慢速漂移插值
    const gap = Math.hypot(this.tx - this.x, this.tz - this.z);
    if (gap > 28) {
      this.x = this.tx;
      this.y = this.ty;
      this.z = this.tz;
      this.h = this.th;
      this.s = this.ts;
    }
  }

  startAttack(dir) {
    this.attackT = 0.48;
    this.attackDir = dir;
    return true;
  }

  update(dt) {
    if (this.attackT > 0) this.attackT = Math.max(0, this.attackT - dt);
    if (this.spin > 0) this.spinAng = (this.spinAng || 0) + 10 * dt;
    else this.spinAng = 0;

    // 速度前向预测 + 平滑纠偏（消除网络发包间隔带来的锯齿顿挫）
    const age = clamp((performance.now() - this.lastSnapMs) * 0.001, 0, 0.14);
    const predX = this.tx + Math.sin(this.th) * this.ts * age;
    const predZ = this.tz + Math.cos(this.th) * this.ts * age;
    this.x = damp(this.x, predX, 18, dt);
    this.y = damp(this.y, this.ty, 18, dt);
    this.z = damp(this.z, predZ, 18, dt);
    const dh = wrapAngle(this.th - this.h);
    this.h = wrapAngle(this.h + dh * Math.min(1, 18 * dt));
    this.s = damp(this.s, this.ts, 14, dt);

    const n = this.track?.nearest?.(this.x, this.z, 36);
    if (n && !n.branch) {
      this.hint = n.i;
      this.d = n.i * this.track.ds;
      this.dist = this.d;
    }
  }

  syncModel(dt, opts = {}) {
    const m = this.model;
    const u = m.userData;
    const tr = this.track;
    this.pitchVis = damp(this.pitchVis || 0, this.tPitch || 0, 14, dt);
    this.rollVis = damp(this.rollVis || 0, this.tRoll || 0, 14, dt);

    if (tr.isTube && !this.airborne) {
      tr.tubeBasis(this.d, this.theta || 0, _tubeB);
      _vUp.set(_tubeB.Nx, _tubeB.Ny, _tubeB.Nz);
      _vFwd.set(Math.sin(this.h), 0, Math.cos(this.h)).normalize();
      _vLeft.crossVectors(_vUp, _vFwd).normalize();
      _vFwd.crossVectors(_vLeft, _vUp).normalize();
      _m4.makeBasis(_vLeft, _vUp, _vFwd);
      m.quaternion.setFromRotationMatrix(_m4);
      m.position.set(this.x, this.y, this.z);
    } else {
      m.position.set(this.x, this.y, this.z);
      m.rotation.set(this.pitchVis, this.h + (this.spinAng || 0), this.rollVis, 'YXZ');
    }

    const sp = Math.abs(this.s);
    const lean = this.drifting ? this.driftDir * 0.28 : this.steer * 0.2 * clamp(sp / 18, 0.4, 1.2);
    if (!u.wacky) {
      u.root.rotation.z = damp(u.root.rotation.z, lean, 10, dt);
    } else {
      u.root.rotation.set(0, 0, 0);
      let act = sp < 1 ? '待机' : '行走';
      if (opts.isCountdown) act = '行走';
      else if (this.trainAirT > 0 || this.spin > 0) act = '失控';
      else if (this.finished) act = '庆祝';
      else if (this.resetT > 0) act = '复活';
      else if (this.attackT > 0) act = this.attackDir > 0 ? '左攻击' : '右攻击';
      else if (this.flyHeight > 0) act = '滞空';
      else if (this.nitroTime > 0 && this.smallBoost > 0) act = '中加速';
      else if (this.nitroTime > 0) act = '大加速';
      else if (this.smallBoost > 0) act = '小加速';
      else if (this.drifting) act = this.driftDir > 0 ? '左拐' : '右拐';
      else if (Math.abs(this.steer) > 0.15) act = this.steer > 0 ? '左拐' : '右拐';
      u.wacky.设置动作(act);

      const safeDt = Math.max(0.001, dt);
      const ax = (this.s - (this.lastSpeed ?? this.s)) / safeDt;
      this.lastSpeed = this.s;
      const yawVel = wrapAngle(this.h - (this.lastH ?? this.h)) / safeDt;
      this.lastH = this.h;
      const 获得路面高度 = tr.isTube ? undefined : this._roadHeightFn;
      u.wacky.更新(performance.now() * 0.001, dt, sp, this.steer || 0, {
        纵向加速度: ax,
        油门: sp > 5 ? 1 : 0,
        横向过载: clamp((this.s * yawVel) / 14, -6.5, 6.5),
        转向角速度: yawVel,
        漂移侧滑角: this.drifting ? (this.driftDir || 0) * 0.4 : 0,
        是否氨气: this.nitroTime > 0,
        是否腾空: !!this.airborne || this.flyHeight > 0 || this.trainAirT > 0,
        飞行高度: this.flyHeight || 0,
        捣乱方向: this.attackT > 0 ? this.attackDir : 0,
        坡度俯仰: this.pitchVis,
        侧倾角: this.rollVis,
        获得路面高度,
        车体世界坐标: m.position,
        车体世界四元数: m.quaternion,
      });
    }

    for (const w of u.wheels) {
      w.spin.rotation.x += (this.s * dt) / 0.47;
      if (w.front) w.steer.rotation.y = this.drifting ? -this.driftDir * 0.45 : this.steer * 0.42;
    }
    updateFlames(u, this.nitroTime > 0, this.smallBoost > 0);
    u.shield.visible = this.shield > 0;
    if (u.shield.visible) u.shield.rotation.y += dt * 2.2;
  }
}
