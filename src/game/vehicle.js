import * as THREE from 'three';
import { clamp, wrapAngle, damp } from './util.js';
import { getRacerStatProfile } from './charStats.js';

const _vLeft = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vTmp = new THREE.Vector3();
const _vAxisX = new THREE.Vector3(1, 0, 0);
const _vAxisZ = new THREE.Vector3(0, 0, 1);
const _m4 = new THREE.Matrix4();
const _qJolt = new THREE.Quaternion();
const _tubeB = {};
const _vProj = {};

// 手感参数（米/秒）。显示时速 = 速度 × 3.6
export const TUNE = {
  vmax: 55, // ~198 km/h
  vmaxNitro: 76, // ~274 km/h
  accel: 24,
  nitroAccel: 40,
  brake: 45,
  reverseMax: 12,
  roll: 2.2,
  turnRate: 1.9,
  grip: 12,
  driftMinSpeed: 13,
  driftYaw: 1.5,
  driftYawAlign: 0.85,
  driftGrip: 2.0,
  driftGripRelease: 5.2,
  maxDriftAngle: 1.15,
  smallWindow: 0.5,
  gaugeRate: 0.36,
  nitroTime: 2.8,
  gravity: 30,
};

export class PlayerCar {
  constructor(track, model, name, statProfile = null) {
    this.track = track;
    this.model = model;
    this.name = name;
    this.charStats = statProfile || getRacerStatProfile(model?.userData?.skin?.id, false);
    this.isPlayer = true;
    this.events = [];
    this.proj = {};
    this._rhProj = {};
    this._roadHeightFn = (wx, wz) => {
      if (!this.track) return 0;
      try {
        if (this.onMountain && this.track.mountainSurfaceAt) {
          return this.track.mountainSurfaceAt(wx, wz).y;
        }
        const seg = this.activeBranch || this.track;
        const segHint = this.activeBranch ? (this.branchHint ?? -1) : (this.hint ?? -1);
        const s = seg.project(wx, this.y || 0, wz, segHint, this._rhProj);
        if (!s) return 0;
        if (this.track.noWalls && this.track.groundFn) {
          const onBridge = this.track.bridge?.[s.i] && Math.abs(s.lat) <= seg.halfW + 0.5;
          if (!onBridge) {
            const ob = this.track.bridge?.[s.i] ? 1.0 : clamp((Math.abs(s.lat) - seg.halfW + 0.5) / 2.8, 0, 1);
            if (ob > 0.001) {
              let ty = this.track.groundFn(wx, wz);
              if (Array.isArray(this.track.lotusPads)) {
                for (let li = 0; li < this.track.lotusPads.length; li++) {
                  const lp = this.track.lotusPads[li];
                  const dx = wx - lp.x, dz = wz - lp.z;
                  if (dx * dx + dz * dz <= lp.r * lp.r && lp.y > ty) ty = lp.y;
                }
              }
              if (this.track.waterFloorY != null && ty < this.track.waterFloorY) ty = this.track.waterFloorY;
              return s.surfY * (1 - ob) + ty * ob;
            }
          }
        }
        return s.surfY;
      } catch {
        return 0;
      }
    };
    this.reset(0, 0);
  }

  reset(d, lat) {
    const s = this.track.surfaceOffset(d, lat, {});
    this.x = s.x;
    this.z = s.z;
    this.y = s.surfY + 0.05;
    this.h = s.hd;
    this.m = s.hd;
    this.s = 0;
    this.vy = 0;
    this.vyGround = 0;
    this.airborne = false;
    this.airTime = 0;
    this.steer = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.driftTime = 0;
    this.driftAngle = 0;
    this.gauge = 0;
    this.nitroCount = 0;
    this.nitroTime = 0;
    this.smallBoost = 0;
    this.smallBoostPower = 0;
    this.smallWindow = 0;
    this.windowKind = '';
    this.padTime = 0;
    this.startBoost = 0;
    this.spin = 0;
    this.shield = 0;
    this.slowTime = 0;
    this.magnet = 0;
    this.magnetTarget = null;
    this.hint = -1;
    this.impact = 0;
    this.wrongWay = 0;
    this.pitchVis = 0;
    this.rollVis = 0;
    this.throttle = 0;
    this.lastSpeed = 0;
    this.lastH = s.hd;
    this.attackDir = 0;
    this.attackT = 0;
    this.attackCd = 0;
    this.attackHit = new Set();
    this.attackedT = 0;
    this.attackedKind = '';
    this.attackedBy = null;
    this.wallHit = false;
    this.flyHeight = 0;
    this.resetT = 0;
    this.resetDur = 0.88;
    this.resetFrom = null;
    this.resetTo = null;
    this.resetLanded = false;
    this.resetPoseT = 0;
    this.standstillReady = false;
    this.standstillTimer = 0;
    this.standBoostCd = 0.5;
    this._prevUp = false;
    this.tubeMode = !!this.track?.isTube;
    this.theta = this.tubeMode ? wrapAngle(lat / this.track.tubeRadiusAt(d)) : 0;
    this.relH = 0;
    this.relM = 0;
    this.vx3 = 0;
    this.vy3 = 0;
    this.vz3 = 0;
    this._tubeAirInit = false;
    this._airUpX = 0;
    this._airUpY = 1;
    this._airUpZ = 0;
    this.springCd = 0;
    this.bumpJoltT = 0;
    this.dungBallT = 0;
    this.dungBallImmuneT = 0;
    this.dungBallRef = null;
    this.dungChurnT = 0;
    this.dungTrapAngle = 0;
    this.villiT = 0;
    this.villiImmuneT = 0;
    this.villiAnchor = null;
    this.trainAirT = 0;
    this.trainAirDur = 0;
    this.trainLockT = 0;
    this.trainImmuneT = 0;
    this.trainFrom = null;
    this.trainTo = null;
    this.trainKick = null;
    this.trainPeakH = 0;
    this.trainTumble = { x: 0, y: 0, z: 0 };
    this.trainRotVel = null;
    this.activeBranch = null;
    this.branchD = 0;
    this.branchHint = -1;
    this.onMountain = false;
    this.volcanoFreefall = false;
    this.volcanoFreefallT = 0;
    this.volcanoSlopeT = 0;
    this.volcanoSlopeVx = 0;
    this.volcanoSlopeVz = 0;
    this.blastVx = 0;
    this.blastVz = 0;
    this.blastAirLockT = 0;
    this.fireBoostT = 0;
    this.explodeGraceT = 0;
    this.fuelPluggedStation = null;
    this.track.project(this.x, this.y, this.z, -1, this.proj);
    this.hint = this.proj.i;
    this.d = this.proj.d;
    this.lastSafeRoadD = this.d;
    this.lat = this.proj.lat;
  }

  startReset(sample) {
    if (this.trainAirT > 0 || this.trainLockT > 0 || this.blastAirLockT > 0 || this.dungBallT > 0) return false;
    this.villiT = 0;
    this.villiAnchor = null;
    this.activeBranch = null;
    this.branchD = 0;
    this.branchHint = -1;
    this.onMountain = false;
    this.volcanoFreefall = false;
    this.volcanoFreefallT = 0;
    this.volcanoSlopeT = 0;
    this.volcanoSlopeVx = 0;
    this.volcanoSlopeVz = 0;
    this.blastVx = 0;
    this.blastVz = 0;
    const s = sample || this.track.sample(this.d, {});
    this.resetFrom = { x: this.x, y: this.y, z: this.z, h: this.h, theta: this.theta || 0 };
    this.resetTo = { x: s.x, y: s.y + 0.05, z: s.z, h: s.hd, d: s.d, hint: s.i };
    this.resetDur = 0.88 / (this.charStats?.resetSpeedMult || 1);
    this.resetT = this.resetDur;
    this.resetLanded = false;
    this.resetPoseT = 0;
    this.standstillReady = false;
    this.standstillTimer = 0;
    this.standBoostCd = 0;
    this.vy = 0;
    this.vyGround = 0;
    this.vx3 = 0;
    this.vy3 = 0;
    this.vz3 = 0;
    this._tubeAirInit = false;
    this.airborne = false;
    this.airTime = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.driftTime = 0;
    this.driftAngle = 0;
    this.smallWindow = 0;
    this.smallBoost = 0;
    this.padTime = 0;
    this.startBoost = 0;
    this.nitroTime = 0;
    this.spin = 0;
    this.slowTime = 0;
    this.attackT = 0;
    this.attackDir = 0;
    this.attackedT = 0;
    this.wallHit = false;
    this.impact = 0;
    this.wrongWay = 0;
    this.bumpJoltT = 0;
    this.s = 0;
    const w = this.model?.userData?.wacky;
    if (w) {
      w.设置动作('复活');
      w.动作计时 = 0;
    }
    return true;
  }

  startTrainFlight(rail, trainX, trainZ) {
    const tr = this.track;
    const L = tr.length;
    const dur = 5.2 + Math.random() * 0.8;

    // 确定碰车发生时最近的铁路道口及其前后朝向：哪边来撞回哪边
    let bestCr = null;
    if (rail?.crossings && rail.crossings.length) {
      let bestDistSq = Infinity;
      for (const cr of rail.crossings) {
        const dx = this.x - cr.x;
        const dz = this.z - cr.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestCr = cr;
        }
      }
    }

    const perp = (this.x - trainX) * rail.normX + (this.z - trainZ) * rail.normZ;
    let dirSign = -1;
    let trackDotNorm = 0;
    if (bestCr) {
      const crS = bestCr.s || tr.sample(bestCr.d, {});
      trackDotNorm = crS.tx * rail.normX + crS.tz * rail.normZ;
      const relD = ((this.d - bestCr.d + L * 1.5) % L) - L * 0.5;
      if (Math.abs(perp) >= 0.35 && Math.abs(trackDotNorm) >= 0.2) {
        // 车手在高铁靠近道口前侧 -> 往回撞飞（-1）；已在穿过道口后侧折返撞上 -> 往后半段撞飞（+1）
        dirSign = (perp * trackDotNorm) >= 0 ? 1 : -1;
      } else if (Math.abs(relD) >= 0.25) {
        dirSign = relD >= 0 ? 1 : -1;
      } else {
        const vAlongTrack = Math.cos(this.m - crS.hd) * this.s;
        dirSign = vAlongTrack >= 0 ? -1 : 1;
      }
    } else {
      const sampleAt = tr.sample(this.d, {});
      const vAlongTrack = Math.cos(this.m - sampleAt.hd) * this.s;
      dirSign = vAlongTrack >= 0 ? -1 : 1;
    }

    const throwDist = 200 + Math.random() * 320;
    const baseD = bestCr ? bestCr.d : this.d;
    let landD = ((baseD + dirSign * throwDist) % L + L) % L;
    if (rail?.crossings) {
      for (let guard = 0; guard < 3; guard++) {
        let hit = false;
        for (const cr of rail.crossings) {
          const diff = Math.abs(((landD - cr.d + L * 1.5) % L) - L * 0.5);
          if (diff < 32) {
            landD = ((landD + dirSign * 48) % L + L) % L;
            hit = true;
            break;
          }
        }
        if (!hit) break;
      }
    }
    const awaySign = Math.abs(perp) >= 0.35
      ? (perp >= 0 ? 1 : -1)
      : (dirSign * (trackDotNorm || 1) >= 0 ? 1 : -1);
    const mtnLand = tr.findMountainLanding?.(baseD, dirSign, awaySign, this.x, this.z, rail);
    let targetTo;
    if (mtnLand) {
      targetTo = mtnLand;
    } else {
      const landLat = (Math.random() - 0.5) * 2 * Math.max(2, tr.halfW - 2.8);
      const s = tr.surfaceOffset(landD, landLat, {});
      targetTo = {
        x: s.x,
        y: s.surfY + 0.05,
        z: s.z,
        h: s.hd,
        d: s.d,
        hint: s.i,
        lat: landLat,
        onMountain: false,
      };
    }
    this.trainFrom = { x: this.x, y: this.y, z: this.z, h: this.h, d: this.d };
    this.trainTo = targetTo;
    this.trainKick = {
      x: (rail.dirX * 0.72 + awaySign * rail.normX * 0.68) * 26,
      z: (rail.dirZ * 0.72 + awaySign * rail.normZ * 0.68) * 26,
    };
    this.trainPeakH = mtnLand
      ? Math.max(42, targetTo.y - this.y + 24)
      : 34 + Math.random() * 10;
    this.trainAirDur = dur;
    this.trainAirT = dur;
    this.trainLockT = dur;
    this.trainTumble = { x: 0, y: 0, z: 0 };
    this.trainRotVel = {
      x: (Math.random() < 0.5 ? 1 : -1) * (4.2 + Math.random() * 1.6),
      y: (Math.random() < 0.5 ? 1 : -1) * (5.8 + Math.random() * 2.0),
      z: (Math.random() < 0.5 ? 1 : -1) * (3.6 + Math.random() * 1.6),
    };
    this.resetT = 0;
    this.resetFrom = null;
    this.resetTo = null;
    this.vy = 0;
    this.vyGround = 0;
    this.volcanoFreefall = false;
    this.volcanoFreefallT = 0;
    this.volcanoSlopeT = 0;
    this.volcanoSlopeVx = 0;
    this.volcanoSlopeVz = 0;
    this.airborne = true;
    this.airTime = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.driftTime = 0;
    this.driftAngle = 0;
    this.smallWindow = 0;
    this.smallBoost = 0;
    this.padTime = 0;
    this.startBoost = 0;
    this.nitroTime = 0;
    this.spin = 0;
    this.slowTime = 0;
    this.attackT = 0;
    this.attackDir = 0;
    this.attackedT = 0;
    this.wallHit = false;
    this.impact = 0;
    this.wrongWay = 0;
    this.bumpJoltT = 0;
    this.dungBallT = 0;
    this.dungBallRef = null;
    this.villiT = 0;
    this.villiAnchor = null;
    this.s = 0;
    const w = this.model?.userData?.wacky;
    if (w) {
      w.设置动作('失控');
      w.动作计时 = 0;
    }
  }

  startAttack(dir) {
    if (this.attackCd > 0 || this.attackT > 0 || this.spin > 0 || this.resetT > 0 || this.dungBallT > 0) return false;
    this.attackDir = dir > 0 ? 1 : -1;
    this.attackT = 0.0001;
    this.attackCd = 0.78;
    this.attackHit.clear();
    const w = this.model?.userData?.wacky;
    if (w && (w.当前动作 === '左攻击' || w.当前动作 === '右攻击')) {
      w.动作计时 = 0;
    }
    this.emit('attackStart', { dir: this.attackDir });
    return true;
  }

  emit(type, data) { this.events.push({ type, data }); }

  get speedKmh() { return Math.abs(this.s) * 3.6; }
  get boosting() { return this.nitroTime > 0 || this.smallBoost > 0 || this.padTime > 0 || this.startBoost > 0 || this.fireBoostT > 0; }

  triggerNitro(fromItem = false) {
    if (!fromItem) {
      if (this.nitroCount <= 0) return false;
      this.nitroCount--;
    }
    const st = this.charStats || getRacerStatProfile(null, false);
    const wasSmall = this.smallBoost > 0.35;
    this.nitroTime = Math.min(4.5, Math.max(0, this.nitroTime) + TUNE.nitroTime);
    this.s = Math.max(this.s, 20 * st.vmaxMult) + 4 * st.accelMult;
    this.emit('nitro', { double: wasSmall });
    if (wasSmall) this.emit('double', {});
    return true;
  }

  endDrift(clean = true) {
    if (!this.drifting) return;
    this.drifting = false;
    if (clean && this.driftTime > 0.22) {
      this.smallWindow = TUNE.smallWindow;
      this.windowKind = 'drift';
    }
    this.emit('driftEnd', { time: this.driftTime });
  }

  update(dt, inp, active, itemMode) {
    const T = TUNE;
    const tr = this.track;
    this.rawInput = inp;
    if (!active) inp = NO_INPUT;
    if (this.springCd > 0) this.springCd = Math.max(0, this.springCd - dt);
    if (this.bumpJoltT > 0) this.bumpJoltT = Math.max(0, this.bumpJoltT - dt);
    if (this.dungBallImmuneT > 0) this.dungBallImmuneT = Math.max(0, this.dungBallImmuneT - dt);
    if (this.villiImmuneT > 0) this.villiImmuneT = Math.max(0, this.villiImmuneT - dt);
    if (this.trainImmuneT > 0) this.trainImmuneT = Math.max(0, this.trainImmuneT - dt);
    if (this.trainLockT > 0) this.trainLockT = Math.max(0, this.trainLockT - dt);
    if (this.blastAirLockT > 0) {
      if (!this.airborne && !this.volcanoFreefall) this.blastAirLockT = 0;
      else this.blastAirLockT = Math.max(0, this.blastAirLockT - dt);
    }
    if (this.standBoostCd > 0) this.standBoostCd = Math.max(0, this.standBoostCd - dt);
    if (this.resetPoseT > 0) this.resetPoseT = Math.max(0, this.resetPoseT - dt);
    if (this.explodeGraceT > 0) this.explodeGraceT = Math.max(0, this.explodeGraceT - dt);

    if (this.dungBallT > 0 && this.dungBallRef) {
      this.dungBallT = Math.max(0, this.dungBallT - dt);
      if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
      const db = this.dungBallRef;
      const s = tr.sample(db.d, this.proj);
      this.d = s.d;
      this.hint = s.i;
      const orbA = (db.spinAng || 0) * 1.15 + (this.dungTrapAngle || 0);
      const orbR = db.radius * 0.28;
      const ax = Math.cos(orbA) * orbR;
      const ay = Math.sin(orbA) * orbR;
      const sideOff = Math.sin((4.0 - this.dungBallT) * 3.1 + (this.dungTrapAngle || 0)) * (db.radius * 0.22);
      this.x = db.cx + tr.tx[s.i] * ax + tr.rx[s.i] * sideOff;
      this.y = db.cy + ay;
      this.z = db.cz + tr.tz[s.i] * ax + tr.rz[s.i] * sideOff;
      this.lat = sideOff;
      this.theta = db.theta || 0;
      this.s = 0;
      this.throttle = 0;
      this.steer = 0;
      this.drifting = false;
      this.trainTumble.x += dt * 4.8;
      this.trainTumble.y += dt * 3.6;
      this.trainTumble.z += dt * 5.2;
      this.dungChurnT -= dt;
      if (this.dungChurnT <= 0) {
        this.dungChurnT = 0.65;
        this.emit('dungChurn', {});
      }
      if (this.dungBallT <= 0) {
        const localR = tr.tubeRadiusAt(db.d);
        const exitTheta = (this.slot % 2 === 0 ? 1 : -1) * 0.62;
        tr.tubeBasis(db.d, exitTheta, _tubeB);
        this.x = _tubeB.surfX;
        this.y = _tubeB.surfY;
        this.z = _tubeB.surfZ;
        this.d = _tubeB.d;
        this.hint = _tubeB.i;
        this.theta = exitTheta;
        this.lat = exitTheta * localR;
        this.h = _tubeB.hd;
        this.m = _tubeB.hd;
        this.relH = 0;
        this.relM = 0;
        this.lastD = _tubeB.d;
        this.airborne = false;
        this.airTime = 0;
        this.vy = 0;
        this._tubeAirInit = false;
        this.s = 12;
        this.spin = 0.55;
        this.dungBallRef = null;
        this.dungBallImmuneT = 2.4;
        this.emit('dungEscape', {});
      }
      return;
    }

    if (this.trainAirT > 0 && this.trainFrom && this.trainTo) {
      this.trainAirT = Math.max(0, this.trainAirT - dt);
      if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
      const u = clamp(1 - this.trainAirT / this.trainAirDur, 0, 1);
      const ease = u * u * (3 - 2 * u);
      const from = this.trainFrom;
      const to = this.trainTo;
      const kick = this.trainKick;
      const kickW = 4 * u * (1 - u);
      const arc = 4 * u * (1 - u) * this.trainPeakH;
      this.x = from.x + (to.x - from.x) * ease + (kick ? kick.x * kickW : 0);
      this.z = from.z + (to.z - from.z) * ease + (kick ? kick.z * kickW : 0);
      this.y = from.y + (to.y - from.y) * u + arc;
      if (this.trainRotVel) {
        this.trainTumble.x += this.trainRotVel.x * dt;
        this.trainTumble.y += this.trainRotVel.y * dt;
        this.trainTumble.z += this.trainRotVel.z * dt;
      }
      this.s = 0;
      this.throttle = 0;
      this.steer = 0;
      if (this.trainAirT <= 0) {
        this.x = to.x;
        this.y = to.y;
        this.z = to.z;
        this.h = to.h;
        this.m = to.h;
        this.d = to.d;
        this.hint = to.hint;
        this.lat = to.lat;
        this.activeBranch = null;
        this.branchD = 0;
        this.branchHint = -1;
        this.onMountain = !!to.onMountain;
        this.theta = tr.isTube ? wrapAngle(to.lat / tr.tubeRadiusAt(to.d)) : 0;
        this.relH = 0;
        this.relM = 0;
        this.lastD = from.d ?? this.lastD ?? to.d;
        this.airborne = false;
        this.airTime = 0;
        this.vy = 0;
        this._tubeAirInit = false;
        this.s = to.onMountain ? 0 : 9;
        this.spin = to.onMountain ? 0.6 : 1.1;
        this.trainLockT = 0;
        this.trainImmuneT = 1.6;
        this.trainFrom = null;
        this.trainTo = null;
        this.trainKick = null;
        this.emit('trainLand', { x: to.x, y: to.y, z: to.z, onMountain: !!to.onMountain });
      }
      return;
    }
    if (this.resetT > 0 && this.resetFrom && this.resetTo) {
      this.resetT = Math.max(0, this.resetT - dt);
      const u = clamp(1 - this.resetT / this.resetDur, 0, 1);
      const from = this.resetFrom;
      const to = this.resetTo;
      if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);

      if (u < 0.68) {
        const p = u / 0.68;
        const e = p * p * (3 - 2 * p);
        const dist = Math.hypot(to.x - from.x, to.z - from.z);
        const arcH = Math.sin(p * Math.PI) * clamp(2.2 + dist * 0.25, 2.6, 5.5);
        this.x = from.x + (to.x - from.x) * e;
        this.z = from.z + (to.z - from.z) * e;
        const baseY = from.y + (to.y - from.y) * e;
        const pCur = tr.project(this.x, baseY, this.z, this.hint, this.proj);
        this.hint = pCur.i;
        this.d = pCur.d;
        if (tr.isTube) {
          const localR = tr.tubeRadiusAt(pCur);
          this.theta = (from.theta || 0) * (1 - e);
          this.lat = this.theta * localR;
          this.y = clamp(baseY + arcH * 0.55, to.y, pCur.y + localR * 1.82);
        } else {
          this.lat = pCur.lat;
          const surfY = pCur.surfY;
          this.y = Math.max(baseY, surfY) + arcH;
        }
        this.h = from.h + wrapAngle(to.h - from.h) * e;
        this.m = this.h;
        this.s = 0;
        this.steer = damp(this.steer, 0, 12, dt);
        this.throttle = 0;
      } else {
        // 复位落回地面：不再强行把速度拉到 12，速度归零，不按前进就站着不动
        this.resetLanded = true;
        this.x = to.x;
        this.z = to.z;
        this.y = to.y;
        this.h = to.h;
        this.m = to.h;
        this.d = to.d;
        this.hint = to.hint;
        this.lat = 0;
        this.theta = 0;
        this.relH = 0;
        this.relM = 0;
        this.vx3 = 0;
        this.vy3 = 0;
        this.vz3 = 0;
        this._tubeAirInit = false;
        this.s = 0;
        this.vy = 0;
        this.airborne = false;
        this.steer = damp(this.steer, 0, 12, dt);
        this.throttle = 0;
        this.resetT = 0;
        this.resetPoseT = this.resetDur * 0.32;
        this.resetFrom = null;
        this.resetTo = null;
        this.standstillReady = !inp.up;
        this.standstillTimer = 0;
        this._prevUp = !!inp.up;
        this.emit('resetLand', { x: to.x, y: to.y, z: to.z });
      }
      return;
    }
    const spinning = this.spin > 0;
    if (spinning) {
      this.spin -= dt;
      inp = NO_INPUT;
    }

    // 完全静止后按前进触发起步加速
    const atRest = !this.airborne && !this.drifting && !spinning && Math.abs(this.s) <= 0.12;
    if (active && atRest && !inp.up && !inp.down && this.standBoostCd <= 0) {
      this.standstillTimer += dt;
      if (this.standstillTimer >= 0.05) this.standstillReady = true;
    } else if (!atRest || inp.down) {
      this.standstillTimer = 0;
      if (!atRest) this.standstillReady = false;
    }
    const upEdge = !!inp.upPressed || (!!inp.up && !this._prevUp);
    this._prevUp = !!inp.up;
    if (active && !spinning && this.standstillReady && upEdge && this.standBoostCd <= 0 && this.startBoost <= 0) {
      this.standstillReady = false;
      this.standstillTimer = 0;
      this.standBoostCd = 1.5;
      this.resetPoseT = 0;
      this.emit('standStartBoost', {});
    }

    // 平滑转向
    const steerT = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    this.steer = damp(this.steer, steerT, 12, dt);

    const st = this.charStats || getRacerStatProfile(null, false);
    // 各种加速状态
    let vmax = T.vmax * st.vmaxMult, acc = T.accel * st.accelMult;
    if (this.nitroTime > 0) { vmax = T.vmaxNitro * st.vmaxMult; acc = T.nitroAccel * st.accelMult; this.nitroTime -= dt; }
    if (this.smallBoost > 0) { vmax += this.smallBoostPower * st.vmaxMult; acc += 14 * st.accelMult; this.smallBoost -= dt; }
    if (this.padTime > 0) { vmax += 12 * st.vmaxMult; acc += 20 * st.accelMult; this.padTime -= dt; }
    if (this.startBoost > 0) { vmax += 10 * st.vmaxMult; acc += 26 * st.accelMult; this.startBoost -= dt; }
    if (this.magnet > 0) { vmax += 10; acc += 12 * st.accelMult; this.magnet -= dt; }
    if (this.fireBoostT > 0) { vmax += 20 * st.vmaxMult; acc += 24 * st.accelMult; this.fireBoostT = Math.max(0, this.fireBoostT - dt); }
    vmax = Math.min(vmax, (this.fireBoostT > 0 ? 96 : 86) * st.vmaxMult);
    if (this.slowTime > 0) { vmax *= 0.55; this.slowTime -= dt; }
    if (this.shield > 0) this.shield -= dt;
    if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
    if (this.attackedT > 0) this.attackedT = Math.max(0, this.attackedT - dt);
    if (this.resetT > 0) this.resetT = Math.max(0, this.resetT - dt);
    if (this.attackT > 0) {
      this.attackT += dt;
      if (this.attackT >= 0.5 || spinning) {
        this.attackT = 0;
        this.attackDir = 0;
      }
    }
    if (active && !spinning) {
      if (inp.attackLeftPressed) this.startAttack(1);
      else if (inp.attackRightPressed) this.startAttack(-1);
    }
    this.vmaxNow = vmax;

    // 小喷 / 落地喷窗口
    if (this.smallWindow > 0) {
      this.smallWindow -= dt;
      if (inp.upPressed || inp.wPressed) {
        const elapsed = (this.windowKind === 'drift' ? T.smallWindow : 0.45) - this.smallWindow;
        const perfect = elapsed < 0.2;
        const dbl = this.nitroTime > 0;
        this.smallBoost = perfect ? 1.0 : 0.75;
        this.smallBoostPower = (perfect ? 11 : 8) + (dbl ? 5 : 0);
        this.s += perfect ? 5.5 : 4;
        if (dbl) this.nitroTime += 0.3;
        this.emit(this.windowKind === 'land' ? 'landBoost' : 'smallBoost', { perfect, double: dbl });
        if (dbl) this.emit('double', {});
        this.smallWindow = 0;
      }
    }
    if (inp.nitroPressed && !itemMode) this.triggerNitro();

    // 肠道绒毛拉扯减速；开启氨气可直接扯断挣脱
    if (this.villiT > 0) {
      if (this.nitroTime > 0) {
        this.villiT = 0;
        this.villiAnchor = null;
        this.villiImmuneT = 2.0;
        this.s = Math.max(this.s, 36);
        this.emit('villiBreak', { nitro: true });
      } else {
        this.villiT = Math.max(0, this.villiT - dt);
        vmax *= 0.28;
        acc *= 0.42;
        this.vmaxNow = vmax;
        if (this.s > vmax) this.s = damp(this.s, vmax, 8, dt);
        if (this.villiT <= 0) {
          this.villiAnchor = null;
          this.villiImmuneT = 2.0;
          this.emit('villiBreak', { nitro: false });
        }
      }
    }

    const onGround = !this.airborne;
    const gravScale = tr.gravityScaleAt ? tr.gravityScaleAt(this.d) : 1;
    const effGravity = T.gravity * gravScale;
    this._tubeBrCd = Math.max(0, (this._tubeBrCd || 0) - dt);
    // 纵向
    this.throttle = inp.up ? 1 : inp.down ? -1 : 0;
    if (this.resetPoseT > 0 && (Math.abs(this.s) > 0.8 || this.throttle !== 0 || this.attackT > 0 || this.drifting)) {
      this.resetPoseT = 0;
    }
    if (onGround) {
      if (inp.up) {
        if (this.s < 0) this.s += T.brake * st.brakeMult * dt;
        else if (this.s < vmax) this.s += acc * (1 - Math.pow(this.s / vmax, 2) * 0.85) * dt;
      } else if (inp.down) {
        if (this.s > 0.5) this.s -= T.brake * st.brakeMult * dt;
        else this.s = Math.max(-T.reverseMax, this.s - 14 * st.accelMult * dt);
      } else {
        const dec = (T.roll + Math.abs(this.s) * 0.06) * dt;
        this.s = Math.abs(this.s) <= dec ? 0 : this.s - Math.sign(this.s) * dec;
      }
      if (this.s > vmax) this.s -= (this.s - vmax) * 1.1 * dt;
      // 坡度影响（管内爬壁往顶上开时真重力分力吃掉部分速度，俯冲回底部加快；失重段按当地重力缩放）
      if (tr.isTube) {
        const slopeSeg = this.activeBranch || tr;
        const slopeIdx = this.activeBranch ? clamp(this.branchHint, 0, slopeSeg.N - 1) : clamp(this.hint, 0, slopeSeg.N - 1);
        this.s -= (slopeSeg.slope[slopeIdx] || 0) * Math.cos(this.relM) * 6 * gravScale * dt;
        this.s += effGravity * 0.48 * Math.sin(this.theta) * Math.sin(this.relM) * dt;
      } else if (!this.onMountain) {
        const seg = this.activeBranch || tr;
        const segI = this.activeBranch ? clamp(this.branchHint, 0, seg.N - 1) : this.hint;
        this.s -= (seg.slope[segI] || 0) * Math.cos(this.h - seg.hd[segI]) * 6 * dt;
      }
    } else if (st.airAccel > 0 && inp.up) {
      const airVmax = Math.min(98, vmax + st.airVmaxBonus);
      if (this.s < airVmax) {
        this.s += st.airAccel * (1 - Math.pow(Math.max(0, this.s) / Math.max(1, airVmax), 2) * 0.72) * dt;
      }
    }

    // 进入漂移：Shift + 方向
    if (!this.drifting && inp.shift && steerT !== 0 && this.s > T.driftMinSpeed && onGround && !spinning) {
      this.drifting = true;
      this.driftDir = steerT;
      this.driftTime = 0;
      this.releaseTime = 0;
      this.smallWindow = 0;
      if (tr.isTube) this.relH += this.driftDir * 0.07;
      else this.h += this.driftDir * 0.07;
      this.emit('driftStart', {});
    }

    if (tr.isTube) {
      // 圆形管道 360 度曲面转向与漂移（保持真实重力 T.gravity = 30，靠离心向心力与表面航向整圈跑壁/贴顶）
      if (this.drifting) {
        const align = steerT * this.driftDir;
        const held = inp.shift;
        if (held) this.releaseTime = 0;
        else this.releaseTime += dt;
        const yaw = (held ? T.driftYaw + T.driftYawAlign * align : (0.45 + 0.9 * align) * Math.exp(-2.2 * this.releaseTime)) * st.turnMult;
        this.relH = wrapAngle(this.relH + this.driftDir * yaw * clamp(this.s / 26, 0.35, 1) * dt * (onGround ? 1 : (gravScale < 0.72 ? 0.55 : 0.4)));
        const k = (held ? T.driftGrip : T.driftGripRelease) * clamp(st.turnMult, 0.75, 1.35);
        this.relM = wrapAngle(this.relM + wrapAngle(this.relH - this.relM) * (1 - Math.exp(-k * dt)));
        let a = wrapAngle(this.relH - this.relM);
        if (Math.abs(a) > T.maxDriftAngle) {
          this.relM = wrapAngle(this.relH - Math.sign(a) * T.maxDriftAngle);
          a = Math.sign(a) * T.maxDriftAngle;
        }
        this.driftAngle = a;
        const sa = Math.abs(Math.sin(a));
        if (onGround) this.s -= (2.5 + 11 * sa) * dt;
        if (!itemMode && onGround) {
          this.gauge += dt * T.gaugeRate * st.chargeMult * (0.3 + sa * 1.7) * clamp(this.s / 35, 0.3, 1.1);
          while (this.gauge >= 1) {
            if (this.nitroCount < 2) {
              this.nitroCount++;
              this.gauge -= 1;
              this.emit('gaugeFull', {});
            } else {
              this.gauge = 1;
              break;
            }
          }
        }
        this.driftTime += dt;
        if ((!held && (Math.abs(a) < 0.1 || (align < 0 && Math.abs(a) < 0.26))) || this.s < 7) this.endDrift(this.s >= 7);
      } else {
        this.driftAngle = damp(this.driftAngle, 0, 10, dt);
        const dir = this.s >= 0 ? 1 : -1;
        const sp = Math.abs(this.s);
        const turn = T.turnRate * 0.86 * st.turnMult * clamp(sp / 9, 0, 1) * (1 - 0.55 * clamp(sp / (T.vmax * st.vmaxMult), 0, 1.3));
        this.relH = wrapAngle(this.relH + this.steer * turn * dt * dir * (onGround ? 1 : (gravScale < 0.72 ? 0.55 : 0.35)));
        // 松开方向键时温和回正航向并微向管底胃线靠拢，避免稍微一偏就不停绕圈转晕
        if (onGround && !spinning && Math.abs(steerT) < 0.05 && this.s > 4) {
          this.relH = damp(this.relH, 0, 2.7, dt);
          if (Math.abs(this.theta) < 1.45) {
            this.relH = wrapAngle(this.relH + Math.sin(this.theta) * 0.42 * clamp(sp / 32, 0.3, 1) * dt);
          }
        }
        const gripK = T.grip * clamp(st.turnMult, 0.75, 1.35);
        if (this.s >= 0) this.relM = wrapAngle(this.relM + wrapAngle(this.relH - this.relM) * (1 - Math.exp(-gripK * dt)));
        else this.relM = this.relH;
      }
      if (spinning) this.relH = wrapAngle(this.relH + 9 * dt);

      const curTube = this.activeBranch || tr;
      const curD = this.activeBranch ? this.branchD : this.d;
      const R = curTube.tubeRadiusAt(curD);
      this.impact = 0;

      if (this.airborne) {
        if (!this._tubeAirInit) {
          this._tubeAirInit = true;
          curTube.tubeBasis(curD, this.theta, _tubeB);
          const dirS = this.s >= 0 ? 1 : -1;
          const mvR = this.s >= 0 ? this.relM : this.relH;
          const vS0 = Math.cos(mvR) * Math.abs(this.s) * dirS;
          const vTh0 = -Math.sin(mvR) * Math.abs(this.s) * dirS;
          const jumpV = Math.max(0, this.vy);
          this.vx3 = vS0 * _tubeB.Tx + vTh0 * _tubeB.tThetaX + _tubeB.Nx * jumpV;
          this.vy3 = vS0 * _tubeB.Ty + vTh0 * _tubeB.tThetaY + _tubeB.Ny * jumpV;
          this.vz3 = vS0 * _tubeB.Tz + vTh0 * _tubeB.tThetaZ + _tubeB.Nz * jumpV;
          this.vy = this.vy3;
          this._airUpX = _tubeB.Nx;
          this._airUpY = _tubeB.Ny;
          this._airUpZ = _tubeB.Nz;
        }
        this.vy3 -= effGravity * st.gravityMult * dt;
        if (st.glideMaxFall > 0 && inp.up && this.vy3 < -st.glideMaxFall) {
          this.vy3 = damp(this.vy3, -st.glideMaxFall, 6, dt);
        }
        this.x += this.vx3 * dt;
        this.y += this.vy3 * dt;
        this.z += this.vz3 * dt;
        this.vy = this.vy3;
        this.airTime += dt;

        const p = curTube.project(this.x, this.y, this.z, this.activeBranch ? this.branchHint : this.hint, this.proj);
        if (this.activeBranch) {
          this.branchHint = p.i;
          this.branchD = p.d;
          this.d = this.activeBranch.mainDAtBranchD(p.d);
          this.hint = tr.project(this.x, this.y, this.z, this.hint, _vProj).i;
        } else {
          this.hint = p.i;
          this.d = p.d;
        }
        this.theta = p.theta;
        this.lat = p.lat;
        this.h = wrapAngle(p.hd + this.relH);
        this.m = wrapAngle(p.hd + this.relM);

        if (this.airTime > 0.08 && p.radial >= R) {
          curTube.tubeBasis(p, p.theta, _tubeB);
          this.x = _tubeB.surfX;
          this.y = _tubeB.surfY;
          this.z = _tubeB.surfZ;
          const vDotN = this.vx3 * _tubeB.Nx + this.vy3 * _tubeB.Ny + this.vz3 * _tubeB.Nz;
          const vS = this.vx3 * _tubeB.Tx + this.vy3 * _tubeB.Ty + this.vz3 * _tubeB.Tz;
          const vTh = this.vx3 * _tubeB.tThetaX + this.vy3 * _tubeB.tThetaY + this.vz3 * _tubeB.tThetaZ;
          const tangSpd = Math.hypot(vS, vTh);
          this.s = tangSpd;
          this.relM = tangSpd > 0.5 ? Math.atan2(-vTh, vS) : 0;
          this.relH = this.relM;
          this.h = wrapAngle(_tubeB.hd + this.relH);
          this.m = wrapAngle(_tubeB.hd + this.relM);
          this.airborne = false;
          this._tubeAirInit = false;
          this.vy = 0;
          this.vyGround = 0;
          this.vx3 = 0;
          this.vy3 = 0;
          this.vz3 = 0;
          this.emit('land', { air: this.airTime, v: vDotN });
          if (this.airTime > 0.3) {
            this.smallWindow = 0.45;
            this.windowKind = 'land';
          }
          this.airTime = 0;
        }
      } else {
        const dirSign = this.s >= 0 ? 1 : -1;
        const mvRel = this.s >= 0 ? this.relM : this.relH;
        const spAbs = Math.abs(this.s);
        const vS = Math.cos(mvRel) * spAbs * dirSign;
        const vTh = -Math.sin(mvRel) * spAbs * dirSign;

        const pCur = curTube.sample(curD, this.proj);
        if (this.activeBranch) this.branchHint = pCur.i;
        else this.hint = pCur.i;
        const curv = curTube.curv[pCur.i] || 0;
        const normalForce = (vTh * vTh) / R + effGravity * Math.cos(this.theta) + vS * vS * curv * Math.sin(this.theta);
        const crestDrop = vS > 18 && vS * vS * -(curTube.vcurv[pCur.i] || 0) > Math.max(4, normalForce);

        if (normalForce < -0.5 || crestDrop) {
          // 真实重力脱离：顶上或侧壁离心力不足以抵消重力时物理掉下来
          curTube.tubeBasis(pCur, this.theta, _tubeB);
          this.airborne = true;
          this._tubeAirInit = true;
          this.airTime = 0;
          this.vx3 = vS * _tubeB.Tx + vTh * _tubeB.tThetaX;
          this.vy3 = vS * _tubeB.Ty + vTh * _tubeB.tThetaY;
          this.vz3 = vS * _tubeB.Tz + vTh * _tubeB.tThetaZ;
          this.vy = this.vy3;
          this._airUpX = _tubeB.Nx;
          this._airUpY = _tubeB.Ny;
          this._airUpZ = _tubeB.Nz;
          this.x = _tubeB.surfX + this.vx3 * dt;
          this.y = _tubeB.surfY + this.vy3 * dt;
          this.z = _tubeB.surfZ + this.vz3 * dt;
          if (this.drifting) this.endDrift(false);
        } else {
          // 低速停在陡壁时真重力拉回管底；高速松开方向键且在下半管壁时温和回落到底部胃线防止晕车，主动拐弯/漂移仍可360度爬墙
          const lowSpdSlide = Math.sin(this.theta) * 10.5 * gravScale * (1 - clamp(spAbs / 22, 0, 1));
          const handsOffSettle = (!this.drifting && !spinning && Math.abs(steerT) < 0.05 && Math.abs(this.theta) < 1.45)
            ? Math.sin(this.theta) * (4.6 + 3.2 * gravScale)
            : 0;
          const slideRate = lowSpdSlide + handsOffSettle;
          if (this.activeBranch) {
            this.branchD = clamp(this.branchD + vS * dt, 0, curTube.length);
            this.d = curTube.mainDAtBranchD(this.branchD);
            this.theta = wrapAngle(this.theta + ((vTh - slideRate) / R) * dt);
            curTube.tubeBasis(this.branchD, this.theta, _tubeB);
            this.branchHint = _tubeB.i;
            this.x = _tubeB.surfX;
            this.y = _tubeB.surfY;
            this.z = _tubeB.surfZ;
            this.hint = tr.project(this.x, this.y, this.z, this.hint, _vProj).i;
          } else {
            const L = tr.length;
            this.d = ((this.d + vS * dt) % L + L) % L;
            this.theta = wrapAngle(this.theta + ((vTh - slideRate) / R) * dt);
            tr.tubeBasis(this.d, this.theta, _tubeB);
            this.hint = _tubeB.i;
            this.x = _tubeB.surfX;
            this.y = _tubeB.surfY;
            this.z = _tubeB.surfZ;
          }
          this.lat = this.theta * R;
          this.h = wrapAngle(_tubeB.hd + this.relH);
          this.m = wrapAngle(_tubeB.hd + this.relM);
          this.vy = 0;
        }
      }

      // 窄洞分支管无缝切入/切出（保留真实三维航向与速度矢量，绝不生硬瞬移或反折）
      if (this._tubeBrCd <= 0) {
        if (this.activeBranch) {
          const exitP = tr.checkTubeBranchExit?.(this);
          if (exitP) {
            const oldBr = this.activeBranch;
            oldBr.tubeBasis(this.branchD, this.theta || 0, _tubeB);
            const cH = Math.cos(this.relH), sH = Math.sin(this.relH);
            const cM = Math.cos(this.relM), sM = Math.sin(this.relM);
            const fhX = cH * _tubeB.Tx + sH * _tubeB.Lx, fhY = cH * _tubeB.Ty + sH * _tubeB.Ly, fhZ = cH * _tubeB.Tz + sH * _tubeB.Lz;
            const mvX = cM * _tubeB.Tx + sM * _tubeB.Lx, mvY = cM * _tubeB.Ty + sM * _tubeB.Ly, mvZ = cM * _tubeB.Tz + sM * _tubeB.Lz;

            this.activeBranch = null;
            this.branchD = 0;
            this.branchHint = -1;
            this._tubeBrCd = 0.45;
            this.d = exitP.d;
            this.hint = exitP.i;
            this.theta = exitP.theta;
            this.lat = exitP.lat;
            const bNew = tr.tubeBasis(exitP, exitP.theta, _tubeB);
            const mainR = bNew.tubeR;
            this.relH = Math.atan2(fhX * bNew.Lx + fhY * bNew.Ly + fhZ * bNew.Lz, fhX * bNew.Tx + fhY * bNew.Ty + fhZ * bNew.Tz);
            this.relM = Math.atan2(mvX * bNew.Lx + mvY * bNew.Ly + mvZ * bNew.Lz, mvX * bNew.Tx + mvY * bNew.Ty + mvZ * bNew.Tz);
            this.h = wrapAngle(bNew.hd + this.relH);
            this.m = wrapAngle(bNew.hd + this.relM);
            if (!this.airborne && exitP.radial < mainR - 1.8) {
              this.airborne = true;
              this._tubeAirInit = true;
              this.airTime = 0;
              const spAbs = Math.abs(this.s) * (this.s >= 0 ? 1 : -1);
              this.vx3 = mvX * spAbs;
              this.vy3 = mvY * spAbs;
              this.vz3 = mvZ * spAbs;
              this.vy = this.vy3;
            }
          }
        } else {
          const ent = tr.checkTubeBranchEntry?.(this);
          if (ent) {
            tr.tubeBasis(this.d, this.theta || 0, _tubeB);
            const cH = Math.cos(this.relH), sH = Math.sin(this.relH);
            const cM = Math.cos(this.relM), sM = Math.sin(this.relM);
            const fhX = cH * _tubeB.Tx + sH * _tubeB.Lx, fhY = cH * _tubeB.Ty + sH * _tubeB.Ly, fhZ = cH * _tubeB.Tz + sH * _tubeB.Lz;
            const mvX = cM * _tubeB.Tx + sM * _tubeB.Lx, mvY = cM * _tubeB.Ty + sM * _tubeB.Ly, mvZ = cM * _tubeB.Tz + sM * _tubeB.Lz;

            const br = ent.branch;
            const bp = ent.proj;
            this.activeBranch = br;
            this.branchD = bp.d;
            this.branchHint = bp.i;
            this._tubeBrCd = 0.45;
            this.d = br.mainDAtBranchD(bp.d);
            this.theta = bp.theta;
            this.lat = bp.lat;
            const bNew = br.tubeBasis(bp, bp.theta, _tubeB);
            this.relH = Math.atan2(fhX * bNew.Lx + fhY * bNew.Ly + fhZ * bNew.Lz, fhX * bNew.Tx + fhY * bNew.Ty + fhZ * bNew.Tz);
            this.relM = Math.atan2(mvX * bNew.Lx + mvY * bNew.Ly + mvZ * bNew.Lz, mvX * bNew.Tx + mvY * bNew.Ty + mvZ * bNew.Tz);
            this.h = wrapAngle(bNew.hd + this.relH);
            this.m = wrapAngle(bNew.hd + this.relM);
            if (!this.airborne) {
              this.x = bNew.surfX;
              this.y = bNew.surfY;
              this.z = bNew.surfZ;
            }
          }
        }
      }

      // 逆行检测（管内按曲面航向相对赛道切线方向）
      const fwdDot = Math.cos(this.relH);
      if (fwdDot < -0.35 && this.s > 4) this.wrongWay += dt;
      else this.wrongWay = Math.max(0, this.wrongWay - dt * 2);
    } else {
      if (this.drifting) {
        const align = steerT * this.driftDir;
        const held = inp.shift;
        if (held) this.releaseTime = 0;
        else this.releaseTime += dt;
        const yaw = (held ? T.driftYaw + T.driftYawAlign * align : (0.45 + 0.9 * align) * Math.exp(-2.2 * this.releaseTime)) * st.turnMult;
        this.h += this.driftDir * yaw * clamp(this.s / 26, 0.35, 1) * dt * (onGround ? 1 : 0.4);
        const k = (held ? T.driftGrip : T.driftGripRelease) * clamp(st.turnMult, 0.75, 1.35);
        this.m += wrapAngle(this.h - this.m) * (1 - Math.exp(-k * dt));
        let a = wrapAngle(this.h - this.m);
        if (Math.abs(a) > T.maxDriftAngle) {
          this.m = this.h - Math.sign(a) * T.maxDriftAngle;
          a = Math.sign(a) * T.maxDriftAngle;
        }
        this.driftAngle = a;
        const sa = Math.abs(Math.sin(a));
        if (onGround) this.s -= (2.5 + 11 * sa) * dt;
        if (!itemMode && onGround) {
          this.gauge += dt * T.gaugeRate * st.chargeMult * (0.3 + sa * 1.7) * clamp(this.s / 35, 0.3, 1.1);
          while (this.gauge >= 1) {
            if (this.nitroCount < 2) {
              this.nitroCount++;
              this.gauge -= 1;
              this.emit('gaugeFull', {});
            } else {
              this.gauge = 1;
              break;
            }
          }
        }
        this.driftTime += dt;
        if ((!held && (Math.abs(a) < 0.1 || (align < 0 && Math.abs(a) < 0.26))) || this.s < 7) this.endDrift(this.s >= 7);
      } else {
        this.driftAngle = damp(this.driftAngle, 0, 10, dt);
        const dir = this.s >= 0 ? 1 : -1;
        const sp = Math.abs(this.s);
        const turn = T.turnRate * st.turnMult * clamp(sp / 9, 0, 1) * (1 - 0.55 * clamp(sp / (T.vmax * st.vmaxMult), 0, 1.3));
        this.h += this.steer * turn * dt * dir * (onGround ? 1 : 0.35);
        const gripK = T.grip * clamp(st.turnMult, 0.75, 1.35);
        if (this.s >= 0) this.m += wrapAngle(this.h - this.m) * (1 - Math.exp(-gripK * dt));
        else this.m = this.h;
      }
      if (spinning) this.h += 9 * dt;

      // 位置积分
      const dirSign = this.s >= 0 ? 1 : -1;
      const mv = this.s >= 0 ? this.m : this.h;
      let vx = Math.sin(mv) * Math.abs(this.s) * dirSign;
      let vz = Math.cos(mv) * Math.abs(this.s) * dirSign;
      if (this.blastVx || this.blastVz) {
        vx += this.blastVx;
        vz += this.blastVz;
        const bDecay = Math.exp(-(this.airborne ? 0.52 : 6.2) * dt);
        this.blastVx *= bDecay;
        this.blastVz *= bDecay;
        if (Math.abs(this.blastVx) < 0.08 && Math.abs(this.blastVz) < 0.08) {
          this.blastVx = 0;
          this.blastVz = 0;
        }
      }
      this.x += vx * dt;
      this.z += vz * dt;

      if (this.onMountain && tr.mountainSurfaceAt) {
        // 实心山体坡面行驶物理（停驻山顶 / 沿陡坡下滑冲回地面并接回主路或支路）
        this.impact = 0;
        const ms = tr.mountainSurfaceAt(this.x, this.z);
        const slopeFwd = ms.gx * Math.sin(this.h) + ms.gz * Math.cos(this.h);
        if (!this.airborne && (Math.abs(this.s) > 0.45 || Math.abs(slopeFwd) > 0.56 || this.throttle !== 0)) {
          this.s -= slopeFwd * 13.5 * dt;
        }
        const groundY = ms.y;
        if (this.airborne) {
          this.vy -= T.gravity * st.gravityMult * dt;
          if (st.glideMaxFall > 0 && inp.up && this.vy < -st.glideMaxFall) {
            this.vy = damp(this.vy, -st.glideMaxFall, 6, dt);
          }
          this.y += this.vy * dt;
          this.airTime += dt;
          if (this.y <= groundY) {
            this.y = groundY;
            this.airborne = false;
            const hard = this.vy;
            this.vy = 0;
            this.vyGround = 0;
            this.emit('land', { air: this.airTime, v: hard });
            if (this.airTime > 0.3) {
              this.smallWindow = 0.45;
              this.windowKind = 'land';
            }
            this.airTime = 0;
          }
        } else if (this.y > groundY + 0.85) {
          this.airborne = true;
          this.airTime = 0;
          this.vy = -Math.max(0, this.s * slopeFwd * 0.4);
          if (this.drifting) this.endDrift(false);
        } else {
          this.y = groundY;
        }

        const mp = tr.project(this.x, this.y, this.z, this.hint, this.proj);
        this.hint = mp.i;
        this.d = mp.d;
        this.lat = mp.horizLat;
        this.wrongWay = 0;

        if (!this.airborne) {
          if (Math.abs(mp.horizLat) <= tr.halfW - 0.3 && Math.abs(this.y - mp.surfY) < 0.85 && !tr.inTunnel(mp.d, 8)) {
            this.onMountain = false;
            this.lat = mp.horizLat;
            this.y = mp.surfY;
          } else if (tr.branches?.length) {
            for (const br of tr.branches) {
              const bp = br.project(this.x, this.y, this.z, -1, _vProj);
              if (Math.abs(bp.alongOff || 0) > 1.8) continue;
              if (br.type === 'super' && br.entryClosed && bp.d < (br.gateD || 55) + 1.5) continue;
              if (Math.abs(bp.horizLat) <= br.halfW - 0.3 && Math.abs(this.y - bp.surfY) < 0.85) {
                this.onMountain = false;
                this.activeBranch = br;
                this.branchD = bp.d;
                this.branchHint = bp.i;
                this.lat = bp.horizLat;
                this.y = bp.surfY;
                break;
              }
            }
          }
        }
      } else if (this.volcanoFreefall) {
        // 火山绝壁掉崖 / 山顶悬崖飞越岩浆口自由落体：可落到下层盘山道继续跑、撞在实体火山岩坡上弹跳滚落，或坠入岩浆口复位
        this.impact = 0;
        const prevY = this.y;
        this.volcanoFreefallT = (this.volcanoFreefallT || 0) + dt;
        this.vy -= T.gravity * st.gravityMult * dt;
        if (st.glideMaxFall > 0 && inp.up && this.vy < -st.glideMaxFall) {
          this.vy = damp(this.vy, -st.glideMaxFall, 6, dt);
        }
        if (this.volcanoSlopeVx || this.volcanoSlopeVz) {
          this.x += this.volcanoSlopeVx * dt;
          this.z += this.volcanoSlopeVz * dt;
          this.volcanoSlopeVx *= Math.exp(-1.1 * dt);
          this.volcanoSlopeVz *= Math.exp(-1.1 * dt);
        }
        this.y += this.vy * dt;
        this.airTime += dt;
        this.airborne = true;

        const fp = tr.project(this.x, this.y, this.z, -1, this.proj, true);
        const startY = this.volcanoFreefallStartY ?? 9999;
        const clearedLip = this.volcanoFreefallT > 0.42 || fp.surfY < startY - 5.0;
        const dxSeg = this.x - tr.px[fp.i];
        const dzSeg = this.z - tr.pz[fp.i];
        const alongSeg = dxSeg * tr.tx[fp.i] + dzSeg * tr.tz[fp.i];
        const onSolidRoad =
          !tr.jumpGap?.[fp.i] &&
          Math.abs(fp.lat) <= tr.halfW + 0.9 &&
          Math.abs(alongSeg) <= tr.ds * 1.6 + 1.5 &&
          clearedLip &&
          prevY >= fp.surfY - 2.8 &&
          this.y <= fp.surfY + 0.95 &&
          this.vy <= 4.5;

        const getSafeVolcanoResetSample = () => {
          const L = tr.length || 1;
          let safeD = Number.isFinite(this.lastSafeRoadD) ? this.lastSafeRoadD : this.d;
          safeD = ((safeD - 8) % L + L) % L;
          if (tr.jumpGap) {
            for (let step = 0; step < 30; step++) {
              const idx = Math.floor(safeD / tr.ds) % tr.N;
              if (!tr.jumpGap[idx]) break;
              safeD = ((safeD - 6) % L + L) % L;
            }
          }
          return tr.sample(safeD, {});
        };

        if (onSolidRoad) {
          this.volcanoFreefall = false;
          this.volcanoFreefallT = 0;
          this.volcanoSlopeT = 0;
          this.volcanoSlopeVx = 0;
          this.volcanoSlopeVz = 0;
          this.blastVx = 0;
          this.blastVz = 0;
          this.y = fp.surfY;
          this.airborne = false;
          this.blastAirLockT = 0;
          const hard = this.vy;
          this.vy = 0;
          this.vyGround = 0;
          this.hint = fp.i;
          this.d = fp.d;
          this.lastSafeRoadD = fp.d;
          this.lat = clamp(fp.lat, -(tr.halfW - 1.2), tr.halfW - 1.2);
          this.emit('land', { air: this.airTime, v: hard });
          if (this.airTime > 0.35) {
            this.smallWindow = 0.55;
            this.windowKind = 'land';
          }
          this.airTime = 0;
        } else {
          const cr = tr.volcanoCrater;
          if (cr) {
            const dCr = Math.hypot(this.x - cr.x, this.z - cr.z);
            if (dCr < cr.lavaR && this.y <= cr.lavaY + 3.0) {
              this.volcanoFreefall = false;
              this.volcanoFreefallT = 0;
              this.volcanoSlopeT = 0;
              this.volcanoSlopeVx = 0;
              this.volcanoSlopeVz = 0;
              this.blastAirLockT = 0;
              this.emit('volcanoLavaSplash', { x: this.x, y: cr.lavaY, z: this.z });
              const resetSample = cr.resetAt
                ? tr.sample(tr.dAt(cr.resetAt[0], cr.resetAt[1]), {})
                : getSafeVolcanoResetSample();
              this.startReset(resetSample);
              return;
            }
          }

          // 实体火山山体碰撞：掉下悬崖撞在山坡上会真实反弹、沿着陡坡向外滚滑，绝不穿模进山体内！
          const mSurf = tr.volcanoSurfaceAt?.(this.x, this.z, this.y);
          if (mSurf && this.y <= mSurf.y + 0.72) {
            this.y = mSurf.y + 0.72;
            const fwdVx = Math.sin(this.h) * this.s + (this.volcanoSlopeVx || 0);
            const fwdVz = Math.cos(this.h) * this.s + (this.volcanoSlopeVz || 0);
            const vn = fwdVx * mSurf.nx + this.vy * mSurf.ny + fwdVz * mSurf.nz;
            if (vn < -4.5) {
              this.emit('wall', { p: clamp(-vn / 24, 0.25, 1.0), x: this.x, y: this.y, z: this.z });
            }
            if (vn < 0) {
              const bounce = Math.abs(vn) > 9 ? 0.26 : 0.0;
              const imp = -(1 + bounce) * vn;
              this.vy += imp * mSurf.ny;
              this.volcanoSlopeVx = (this.volcanoSlopeVx || 0) + imp * mSurf.nx * 0.65;
              this.volcanoSlopeVz = (this.volcanoSlopeVz || 0) + imp * mSurf.nz * 0.65;
            }
            // 沿山坡最陡下坡方向重力加速滑滚
            const slopeMag = Math.hypot(mSurf.nx, mSurf.nz);
            if (slopeMag > 0.08) {
              const downAccel = T.gravity * Math.min(1.0, slopeMag * 1.15);
              this.volcanoSlopeVx = (this.volcanoSlopeVx || 0) + (mSurf.nx / slopeMag) * downAccel * dt;
              this.volcanoSlopeVz = (this.volcanoSlopeVz || 0) + (mSurf.nz / slopeMag) * downAccel * dt;
            }
            this.s *= Math.exp(-2.8 * dt);
            this.volcanoSlopeT = (this.volcanoSlopeT || 0) + dt;
            if (this.volcanoSlopeT > 2.35) {
              this.volcanoFreefall = false;
              this.volcanoFreefallT = 0;
              this.volcanoSlopeT = 0;
              this.volcanoSlopeVx = 0;
              this.volcanoSlopeVz = 0;
              this.blastAirLockT = 0;
              this.startReset(getSafeVolcanoResetSample());
              return;
            }
          }

          if (this.y <= 3.2 || this.volcanoFreefallT > 11.0) {
            this.volcanoFreefall = false;
            this.volcanoFreefallT = 0;
            this.volcanoSlopeT = 0;
            this.volcanoSlopeVx = 0;
            this.volcanoSlopeVz = 0;
            this.blastAirLockT = 0;
            if (this.finished || (!tr.jumpGap?.[fp.i] && Math.abs(fp.lat) <= tr.halfW + 4.5 && fp.surfY < 16)) {
              const sp = tr.sample(fp.d, {});
              this.x = this.finished ? sp.x : this.x;
              this.z = this.finished ? sp.z : this.z;
              this.y = this.finished ? sp.y : fp.surfY;
              this.airborne = false;
              this.vy = 0;
              this.vyGround = 0;
              this.hint = fp.i;
              this.d = fp.d;
              this.lastSafeRoadD = fp.d;
              this.lat = this.finished ? 0 : clamp(fp.lat, -(tr.halfW - 1.2), tr.halfW - 1.2);
              this.emit('land', { air: this.airTime, v: -20 });
              this.airTime = 0;
            } else {
              if (this.y <= -0.5) {
                this.emit('volcanoLavaSplash', { x: this.x, y: 0, z: this.z });
              }
              this.startReset(getSafeVolcanoResetSample());
              return;
            }
          }
        }
        this.wrongWay = 0;
      } else if (this.activeBranch) {
        // 岔路口与 180° 漂移窄幅近道驾驶物理（零瞬移自由穿行，闭合超级近道闸门按实心红光幕阻挡）
        const br = this.activeBranch;
        const prevBranchD = this.branchD ?? 0;
        let bp = br.project(this.x, this.y, this.z, this.branchHint, this.proj);

        if (br.type === 'super' && br.entryClosed && br.gateD > 0 && prevBranchD <= br.gateD && bp.d > br.gateD - 1.2) {
          const gd = Math.max(2, br.gateD - 1.5);
          const gs = br.sample(gd, _vProj);
          const clampLat = clamp(bp.lat, -(br.halfW - 1.4), br.halfW - 1.4);
          this.x = gs.x + gs.rx * clampLat;
          this.z = gs.z + gs.rz * clampLat;
          this.y = gs.y + clampLat * Math.sin(gs.bank);
          const sp = Math.max(8, Math.abs(this.s));
          this.s = -Math.min(26, sp * 0.45);
          this.impact = sp * 0.5;
          if (this.drifting) this.endDrift(false);
          this.emit('crash', { power: sp * 0.65, x: this.x + gs.tx * 1.0, z: this.z + gs.tz * 1.0 });
          bp = br.project(this.x, this.y, this.z, gs.i, this.proj);
        }

        this.branchHint = bp.i;
        this.branchD = bp.d;
        this.d = br.mainDAtBranchD(bp.d);
        const mp = tr.project(this.x, this.y, this.z, this.hint, _vProj);
        this.hint = mp.i;

        if (tr.noWalls && Array.isArray(tr.solidObstacles) && tr.solidObstacles.length) {
          for (let oi = 0; oi < tr.solidObstacles.length; oi++) {
            const ob = tr.solidObstacles[oi];
            if (ob.yMin != null && this.y < ob.yMin) continue;
            if (ob.yMax != null && this.y > ob.yMax) continue;
            const dx = this.x - ob.x;
            const dz = this.z - ob.z;
            const minR = (ob.r || 6) + 1.35;
            const d2 = dx * dx + dz * dz;
            if (d2 < minR * minR && d2 > 1e-6) {
              const dist = Math.sqrt(d2);
              const nx = dx / dist, nz = dz / dist;
              this.x = ob.x + nx * minR;
              this.z = ob.z + nz * minR;
              const vn = vx * nx + vz * nz;
              if (vn < 0) {
                const sp = Math.max(1, Math.hypot(vx, vz));
                const imp = -vn / sp;
                vx -= nx * vn * 1.25;
                vz -= nz * vn * 1.25;
                const keep = 1 - 0.35 * imp;
                vx *= keep;
                vz *= keep;
                const ns = Math.hypot(vx, vz);
                if (this.s >= 0) {
                  this.s = ns;
                  if (ns > 0.5) this.m = Math.atan2(vx, vz);
                } else this.s = -ns;
                this.impact = imp * sp;
                if (imp * sp > 7) this.emit('crash', { power: imp * sp, x: this.x - nx * 0.9, z: this.z - nz * 0.9 });
              }
              bp = br.project(this.x, this.y, this.z, this.branchHint, this.proj);
            }
          }
        }

        const lim = br.halfW - 1.1;
        this.impact = 0;
        let switchedSeg = null;
        if (Math.abs(bp.lat) > lim) {
          const sg = Math.sign(bp.lat);
          const openRoad = tr.resolveOpenRoadAt?.(this.x, this.y, this.z, br);
          if (openRoad) {
            switchedSeg = openRoad;
            if (openRoad === tr) {
              this.activeBranch = null;
              this.branchD = 0;
              this.branchHint = -1;
              this.d = mp.d;
              this.hint = mp.i;
              this.lat = mp.lat;
            } else {
              const nbp = openRoad.project(this.x, this.y, this.z, -1, _vProj);
              this.activeBranch = openRoad;
              this.branchD = nbp.d;
              this.branchHint = nbp.i;
              this.d = openRoad.mainDAtBranchD(nbp.d);
              this.lat = nbp.lat;
            }
          } else if (tr.noWalls) {
            if (Math.abs(bp.lat) > br.halfW + 0.6) {
              switchedSeg = tr;
              this.activeBranch = null;
              this.branchD = 0;
              this.branchHint = -1;
              this.d = mp.d;
              this.hint = mp.i;
              this.lat = mp.lat;
            }
          } else if (!br.isWallSuppressedAt?.(bp.i, sg)) {
            const nx = bp.rx * sg, nz = bp.rz * sg;
            const over = Math.min(Math.abs(bp.lat) - lim, 1.5);
            this.x -= nx * over;
            this.z -= nz * over;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
              const sp = Math.max(1, Math.hypot(vx, vz));
              const impact = vn / sp;
              vx -= nx * vn * 1.25;
              vz -= nz * vn * 1.25;
              const keep = 1 - 0.45 * impact;
              vx *= keep;
              vz *= keep;
              const ns = Math.hypot(vx, vz);
              if (this.s >= 0) {
                this.s = ns;
                if (ns > 0.5) this.m = Math.atan2(vx, vz);
                const th = Math.abs(wrapAngle(this.h - bp.hd)) < Math.PI / 2 ? bp.hd : bp.hd + Math.PI;
                this.h += wrapAngle(th - this.h) * Math.min(0.45, 0.35 * impact + 0.04);
              } else this.s = -ns;
              this.impact = impact * sp;
              if (impact > 0.3 && this.drifting) this.endDrift(false);
              if (impact * sp > 6) this.emit('crash', { power: impact * sp, x: this.x - nx * 0.9, z: this.z - nz * 0.9 });
              else if (sp > 8) this.emit('scrape', { x: this.x + nx * 1.0, z: this.z + nz * 1.0 });
            }
            if (this.attackedT > 0) this.wallHit = true;
            bp.lat = sg * lim;
            bp.surfY = bp.y + bp.lat * Math.sin(bp.bank);
          }
        }
        if (!switchedSeg) this.lat = bp.lat;

        const curSeg = this.activeBranch || tr;
        const curP = switchedSeg ? curSeg.project(this.x, this.y, this.z, -1, _vProj) : bp;
        let groundY = curP.surfY;
        if (switchedSeg === tr && tr.noWalls && tr.groundFn) {
          let terY = tr.groundFn(this.x, this.z);
          if (Array.isArray(tr.lotusPads)) {
            for (let li = 0; li < tr.lotusPads.length; li++) {
              const lp = tr.lotusPads[li];
              const dx = this.x - lp.x, dz = this.z - lp.z;
              if (dx * dx + dz * dz <= lp.r * lp.r && lp.y > terY) terY = lp.y;
            }
          }
          groundY = terY;
          if (tr.canyonMode && groundY < this.y - 2.2) {
            this.airborne = true;
            this.airTime = 0;
            this.vy = Math.min(0, this.vy || 0);
          }
        }
        if (this.airborne) {
          this.vy -= T.gravity * st.gravityMult * dt;
          if (st.glideMaxFall > 0 && inp.up && this.vy < -st.glideMaxFall) {
            this.vy = damp(this.vy, -st.glideMaxFall, 6, dt);
          }
          this.y += this.vy * dt;
          this.airTime += dt;
          if (this.y <= groundY) {
            this.y = groundY;
            this.airborne = false;
            this.blastAirLockT = 0;
            const hard = this.vy;
            this.vy = 0;
            this.vyGround = 0;
            this.emit('land', { air: this.airTime, v: hard });
            if (this.airTime > 0.3) {
              this.smallWindow = 0.45;
              this.windowKind = 'land';
            }
            this.airTime = 0;
          }
        } else {
          const va = this.s * Math.cos(this.m - curP.hd);
          if (va > 18 && va * va * -curSeg.vcurv[curP.i] > T.gravity) {
            this.airborne = true;
            this.airTime = 0;
            this.vy = curSeg.sslope[curP.i] * va;
            this.y = groundY + this.vy * dt;
            if (this.drifting) this.endDrift(false);
          } else {
            this.y = groundY;
          }
        }

        const fwdDot = Math.cos(wrapAngle(this.h - curP.hd));
        if (fwdDot < -0.35 && this.s > 4) this.wrongWay += dt;
        else this.wrongWay = Math.max(0, this.wrongWay - dt * 2);

        if (this.activeBranch === br) {
          const exitP = tr.checkBranchExit(this);
          if (exitP) {
            this.activeBranch = null;
            this.branchD = 0;
            this.branchHint = -1;
            this.d = exitP.d;
            this.hint = exitP.i;
            this.lat = exitP.lat;
          }
        }
      } else {
        const p = tr.project(this.x, this.y, this.z, this.hint, this.proj);
        if (tr.jumpGap?.[p.i]) {
          this.volcanoFreefall = true;
          this.volcanoFreefallT = 0;
          this.volcanoFreefallStartY = this.y;
          this.airborne = true;
          this.airTime = 0;
          this.hint = -1;
          if (this.drifting) this.endDrift(false);
          if (this.vy < -1) this.vy = Math.max(0, this.s * 0.14);
          this.y += this.vy * dt;
          this.lat = p.lat;
          this.d = p.d;
        } else {
        this.hint = p.i;
        this.d = p.d;

        // 护栏碰撞（无围栏自由野地地图允许随便跑偏越野；有围栏地图按护栏或悬崖规则判定）
        const lim = tr.halfW - 1.1;
        this.impact = 0;
        let droppedCliff = false;
        this.offRoadBlend = 0;
        this.inShallowWater = false;
        if (tr.noWalls) {
          // 无围栏野地：允许自由驶入草坡/山谷，对所有山石、崖壁、庙基座做实心防穿模碰撞（支持多层高度区间）+ 远端山谷边界兜底
          if (Array.isArray(tr.solidObstacles) && tr.solidObstacles.length) {
            for (let oi = 0; oi < tr.solidObstacles.length; oi++) {
              const ob = tr.solidObstacles[oi];
              if (ob.yMin != null && this.y < ob.yMin) continue;
              if (ob.yMax != null && this.y > ob.yMax) continue;
              const dx = this.x - ob.x;
              const dz = this.z - ob.z;
              const minR = (ob.r || 6) + 1.35;
              const d2 = dx * dx + dz * dz;
              if (d2 < minR * minR && d2 > 1e-6) {
                const dist = Math.sqrt(d2);
                const nx = dx / dist, nz = dz / dist;
                this.x = ob.x + nx * minR;
                this.z = ob.z + nz * minR;
                const vn = vx * nx + vz * nz;
                if (vn < 0) {
                  const sp = Math.max(1, Math.hypot(vx, vz));
                  const imp = -vn / sp;
                  vx -= nx * vn * 1.25;
                  vz -= nz * vn * 1.25;
                  const keep = 1 - 0.35 * imp;
                  vx *= keep;
                  vz *= keep;
                  const ns = Math.hypot(vx, vz);
                  if (this.s >= 0) {
                    this.s = ns;
                    if (ns > 0.5) this.m = Math.atan2(vx, vz);
                  } else this.s = -ns;
                  this.impact = imp * sp;
                  if (imp * sp > 7) this.emit('crash', { power: imp * sp, x: this.x - nx * 0.9, z: this.z - nz * 0.9 });
                }
              }
            }
          }
          // 山谷远端软边界兜底，按赛道实际尺寸自适应避免无限冲出地图边缘
          const bdx = this.x - tr.bounds.cx;
          const bdz = this.z - tr.bounds.cz;
          const bDist = Math.hypot(bdx, bdz);
          const maxValleyR = Math.max(920, (tr.bounds?.r || 600) + 420);
          if (bDist > maxValleyR) {
            const nx = bdx / bDist, nz = bdz / bDist;
            this.x = tr.bounds.cx + nx * maxValleyR;
            this.z = tr.bounds.cz + nz * maxValleyR;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
              vx -= nx * vn * 1.2;
              vz -= nz * vn * 1.2;
              this.s = Math.hypot(vx, vz) * (this.s >= 0 ? 1 : -1);
              if (Math.abs(this.s) > 0.5) this.m = Math.atan2(vx, vz);
            }
          }
          const onBridgeSurf = !!(tr.bridge?.[p.i] && Math.abs(p.lat) <= tr.halfW + 0.55);
          const offDist = Math.abs(p.lat) - tr.halfW;
          const offBlend = onBridgeSurf ? 0 : (tr.bridge?.[p.i] ? 1 : clamp((offDist + 0.5) / 2.8, 0, 1));
          this.offRoadBlend = offBlend;
          // 悬崖靠山石路：当外侧是陡峭实心山体崖壁时，允许车安全贴靠山壁滑行，既不会爬上绝壁也不会弹飞掉下另一侧悬崖
          if (tr.canyonMode && tr.groundFn && offDist > 0.2 && !tr.bridge?.[p.i]) {
            const sg = Math.sign(p.lat) || 1;
            const terHere = tr.groundFn(this.x, this.z);
            const terOut = tr.groundFn(this.x + p.rx * sg * 4.5, this.z + p.rz * sg * 4.5);
            const riseSlope = (terOut - terHere) / 4.5;
            if (riseSlope > 0.65 && terOut > p.surfY + 2.8) {
              const wallLim = tr.halfW + 1.8;
              if (Math.abs(p.lat) > wallLim) {
                const nx = p.rx * sg, nz = p.rz * sg;
                const over = Math.min(Math.abs(p.lat) - wallLim, 2.5);
                this.x -= nx * over;
                this.z -= nz * over;
                const vn = vx * nx + vz * nz;
                if (vn > 0) {
                  vx -= nx * vn * 1.08;
                  vz -= nz * vn * 1.08;
                  const ns = Math.hypot(vx, vz) * 0.95;
                  if (this.s >= 0) {
                    this.s = ns;
                    if (ns > 0.5) this.m = Math.atan2(vx, vz);
                  } else this.s = -ns;
                  if (vn > 7) this.emit('scrape', { x: this.x + nx * 0.9, z: this.z + nz * 0.9 });
                }
                p.lat = sg * wallLim;
                p.surfY = p.y + p.lat * Math.sin(p.bank);
                this.offRoadBlend = 0.22;
              }
            }
          }
          if (this.offRoadBlend > 0.25) {
            const rawTerY = tr.groundFn ? tr.groundFn(this.x, this.z) : p.surfY;
            const inWater = tr.waterFloorY != null && rawTerY < tr.waterFloorY + 0.15;
            this.inShallowWater = inWater;
            const drag = inWater ? 0.52 : 0.11;
            this.s *= Math.max(0, 1 - drag * this.offRoadBlend * dt);
          }
        } else if (Math.abs(p.lat) > lim) {
          const sg = Math.sign(p.lat);
          const openRoad = tr.resolveOpenRoadAt?.(this.x, this.y, this.z, tr);
          if (openRoad && openRoad.isBranch) {
            const bp = openRoad.project(this.x, this.y, this.z, -1, _vProj);
            this.activeBranch = openRoad;
            this.branchD = bp.d;
            this.branchHint = bp.i;
            this.lat = bp.lat;
          } else if (tr.isCliffDropAt?.(p.i, sg)) {
            if (Math.abs(p.lat) > tr.halfW + 0.35) {
              this.volcanoFreefall = true;
              this.volcanoFreefallT = 0;
              this.volcanoFreefallStartY = this.y;
              this.airborne = true;
              this.airTime = 0;
              this.hint = -1;
              if (this.drifting) this.endDrift(false);
              this.x += p.rx * sg * 0.85;
              this.z += p.rz * sg * 0.85;
              this.vy = Math.min(this.vy || 0, -1.5);
              droppedCliff = true;
            }
          } else if (!tr.isMainWallOpenAt?.(p.i, sg)) {
            const nx = p.rx * sg, nz = p.rz * sg;
            const over = Math.min(Math.abs(p.lat) - lim, 1.5);
            this.x -= nx * over;
            this.z -= nz * over;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
              const sp = Math.max(1, Math.hypot(vx, vz));
              const impact = vn / sp;
              vx -= nx * vn * 1.25;
              vz -= nz * vn * 1.25;
              const keep = 1 - 0.45 * impact;
              vx *= keep;
              vz *= keep;
              const ns = Math.hypot(vx, vz);
              if (this.s >= 0) {
                this.s = ns;
                if (ns > 0.5) this.m = Math.atan2(vx, vz);
                // 车头顺着墙柔和摆正
                const th = Math.abs(wrapAngle(this.h - p.hd)) < Math.PI / 2 ? p.hd : p.hd + Math.PI;
                this.h += wrapAngle(th - this.h) * Math.min(0.45, 0.35 * impact + 0.04);
              } else this.s = -ns;
              this.impact = impact * sp;
              if (impact > 0.3 && this.drifting) this.endDrift(false);
              if (impact * sp > 6) this.emit('crash', { power: impact * sp, x: this.x - nx * 0.9, z: this.z - nz * 0.9 });
              else if (sp > 8) this.emit('scrape', { x: this.x + nx * 1.0, z: this.z + nz * 1.0 });
            }
            if (this.attackedT > 0) this.wallHit = true;
            p.lat = sg * lim;
            p.surfY = p.y + p.lat * Math.sin(p.bank);
          }
        }
        if (!this.activeBranch) this.lat = p.lat;

        // 垂直：贴地 / 巨莲承托 / 悬崖飞坠 / 云海深渊回拉
        let groundY = p.surfY;
        if (tr.noWalls && tr.groundFn && this.offRoadBlend > 0.001) {
          let terY = tr.groundFn(this.x, this.z);
          if (Array.isArray(tr.lotusPads)) {
            for (let li = 0; li < tr.lotusPads.length; li++) {
              const lp = tr.lotusPads[li];
              const dx = this.x - lp.x, dz = this.z - lp.z;
              if (dx * dx + dz * dz <= lp.r * lp.r && lp.y > terY) terY = lp.y;
            }
          }
          if (tr.waterFloorY != null && terY < tr.waterFloorY) terY = tr.waterFloorY;
          groundY = p.surfY * (1 - this.offRoadBlend) + terY * this.offRoadBlend;
        }
        if (droppedCliff) {
          this.y += this.vy * dt;
        } else if (this.airborne) {
          this.vy -= T.gravity * st.gravityMult * dt;
          if (st.glideMaxFall > 0 && inp.up && this.vy < -st.glideMaxFall) {
            this.vy = damp(this.vy, -st.glideMaxFall, 6, dt);
          }
          this.y += this.vy * dt;
          this.airTime += dt;
          if (this.y <= groundY) {
            this.y = groundY;
            this.airborne = false;
            this.blastAirLockT = 0;
            const hard = this.vy;
            this.vy = 0;
            this.vyGround = 0;
            this.emit('land', { air: this.airTime, v: hard });
            if (this.airTime > 0.3) {
              this.smallWindow = 0.45;
              this.windowKind = 'land';
            }
            this.airTime = 0;
          }
        } else {
          // 冲下大峡谷峭壁或大桥边缘时真实腾空自由坠落
          if (tr.canyonMode && groundY < this.y - 2.4) {
            this.airborne = true;
            this.airTime = 0;
            this.vy = Math.min(0, this.vy || 0);
            this.y += this.vy * dt;
            if (this.drifting) this.endDrift(false);
          } else {
            // 沿赛道方向的速度分量；竖直向心加速度超过重力即腾空
            const va = this.s * Math.cos(this.m - p.hd);
            if (!this.offRoadBlend && va > 18 && va * va * -tr.vcurv[p.i] > T.gravity) {
              this.airborne = true;
              this.airTime = 0;
              this.vy = tr.sslope[p.i] * va;
              this.y = groundY + this.vy * dt;
              if (this.drifting) this.endDrift(false);
            } else {
              this.y = groundY;
              if (!this.activeBranch && !tr.jumpGap?.[p.i] && Math.abs(p.lat) <= tr.halfW - 0.5) {
                this.lastSafeRoadD = p.d;
              }
            }
          }
        }

        // 掉入无底悬崖云层后自动拉回最近的安全石板山路
        if (tr.abyssY != null && this.y < tr.abyssY) {
          const safeD = Number.isFinite(this.lastSafeRoadD) ? this.lastSafeRoadD : p.d;
          const sp = tr.sample(safeD, _vProj);
          this.x = sp.x;
          this.z = sp.z;
          this.y = sp.y + 0.55;
          this.h = sp.hd;
          this.m = sp.hd;
          this.s = Math.min(Math.max(0, this.s * 0.35), 10);
          this.vy = 0;
          this.airborne = false;
          this.airTime = 0;
          this.activeBranch = null;
          this.branchD = 0;
          this.branchHint = -1;
          this.hint = sp.i;
          this.d = sp.d;
          this.lat = 0;
          if (this.drifting) this.endDrift(false);
          this.emit('abyssFall', {});
        }

        // 逆行检测（无围栏自由野地允许任意方向找五个点，不乱报方向错误）
        if (tr.noWalls) {
          this.wrongWay = 0;
        } else {
          const fwdDot = Math.cos(wrapAngle(this.h - p.hd));
          if (fwdDot < -0.35 && this.s > 4) this.wrongWay += dt;
          else this.wrongWay = Math.max(0, this.wrongWay - dt * 2);
        }

        const ent = tr.checkBranchEntry?.(this);
        if (ent) {
          this.activeBranch = ent.branch;
          this.branchD = ent.proj.d;
          this.branchHint = ent.proj.i;
          this.lat = ent.proj.lat;
        }
        }
      }
    }

    // 加速带（含靠边斜坡/围栏加速带及支路专属加速带）
    this.sideSlopeY = 0;
    this.sideSlopeRoll = 0;
    if (tr.boostPads && !this.airborne && !this.onMountain) {
      const curBranchId = this.activeBranch ? this.activeBranch.id : null;
      const curTrack = this.activeBranch || tr;
      const curD = this.activeBranch ? this.branchD : this.d;
      for (const bp of tr.boostPads) {
        if ((bp.branch || null) !== curBranchId) continue;
        let dd = curD - (bp.d - bp.len / 2);
        if (dd < 0 && !this.activeBranch) dd += curTrack.length;
        if (dd < 0 || dd >= bp.len) continue;
        if (bp.side) {
          const wallDist = bp.side > 0 ? curTrack.halfW - this.lat : curTrack.halfW + this.lat;
          if (wallDist <= (bp.rampW || 3.6) + 0.55) {
            const tRamp = clamp(1 - Math.max(0, wallDist - 1.1) / Math.max(0.8, (bp.rampW || 3.6) - 1.1), 0, 1);
            this.sideSlopeY = Math.max(this.sideSlopeY, tRamp * 0.42);
            this.sideSlopeRoll = -bp.side * tRamp * 0.25;
            if (this.padTime < 0.6) {
              this.emit('pad', {});
              this.s = Math.min(this.s + 6 * st.accelMult, 72 * st.vmaxMult);
            }
            this.padTime = 1.1;
          }
        } else if (Math.abs(this.lat - bp.lat) < bp.halfW + 0.6) {
          if (this.padTime < 0.6) {
            this.emit('pad', {});
            this.s = Math.min(this.s + 6 * st.accelMult, 72 * st.vmaxMult);
          }
          this.padTime = 1.1;
        }
      }
    }

    // 弹簧台（大蘑菇 / 弹簧：高跳 + 等效小喷）
    if (tr.springPads && !this.airborne && this.springCd <= 0 && active) {
      for (const pad of tr.springPads) {
        const dx = this.x - pad.x;
        const dz = this.z - pad.z;
        const limR = pad.radius + 0.9;
        if (dx * dx + dz * dz < limR * limR && Math.abs(this.y - pad.y) < 3.4) {
          this.springCd = 0.55;
          pad.bounceT = 1.0;
          this.airborne = true;
          this.airTime = 0;
          this.vy = pad.vy;
          this.y = pad.y + 0.45;
          if (this.drifting) this.endDrift(false);
          this.smallBoost = Math.max(this.smallBoost, 0.85);
          this.smallBoostPower = Math.max(this.smallBoostPower, 9.5);
          this.s = Math.max(this.s, 18) + 4.5;
          this.emit('springPad', { style: pad.style, jumpHeight: pad.jumpHeight, x: pad.x, y: pad.y, z: pad.z });
          break;
        }
      }
    }
  }

  // 同步 3D 模型
  syncModel(dt, opts = {}) {
    const mdl = this.model;
    const u = mdl.userData;
    const tr = this.track;
    const i = this.hint;
    const inTrainFlight = this.trainAirT > 0 || this.dungBallT > 0;
    const joltEnv = !inTrainFlight && this.bumpJoltT > 0 ? clamp(this.bumpJoltT / 0.40, 0, 1) : 0;
    const joltT = performance.now() * 0.001;
    const joltY = joltEnv > 0 ? Math.abs(Math.sin(joltT * 48)) * 0.34 * joltEnv : 0;
    const joltPitch = joltEnv > 0 ? Math.sin(joltT * 42) * 0.12 * joltEnv : 0;
    const joltRoll = joltEnv > 0 ? Math.sin(joltT * 58) * 0.14 * joltEnv : 0;

    if (inTrainFlight) {
      mdl.position.set(this.x, this.y, this.z);
      mdl.rotation.set(this.trainTumble.x, this.h + this.trainTumble.y, this.trainTumble.z, 'YXZ');
    } else if (tr.isTube) {
      if (this.airborne) {
        this._airUpX = damp(this._airUpX ?? 0, 0, 4.2, dt);
        this._airUpY = damp(this._airUpY ?? 1, 1, 4.2, dt);
        this._airUpZ = damp(this._airUpZ ?? 0, 0, 4.2, dt);
        _vUp.set(this._airUpX, this._airUpY, this._airUpZ);
        if (_vUp.lengthSq() < 1e-4) _vUp.set(0, 1, 0);
        else _vUp.normalize();
        const fwdLen = Math.hypot(this.vx3, this.vz3);
        if (fwdLen > 1) _vFwd.set(this.vx3, this.vy3 * 0.22, this.vz3);
        else _vFwd.set(Math.sin(this.h), 0, Math.cos(this.h));
        _vTmp.copy(_vUp).multiplyScalar(_vFwd.dot(_vUp));
        _vFwd.sub(_vTmp);
        if (_vFwd.lengthSq() < 1e-4) _vFwd.set(Math.sin(this.h), 0, Math.cos(this.h));
        else _vFwd.normalize();
        _vLeft.crossVectors(_vUp, _vFwd).normalize();
        _vFwd.crossVectors(_vLeft, _vUp).normalize();
        _m4.makeBasis(_vLeft, _vUp, _vFwd);
        mdl.quaternion.setFromRotationMatrix(_m4);
        mdl.position.set(this.x, this.y, this.z);
        this.pitchVis = 0;
        this.rollVis = 0;
      } else {
        const curTube = this.activeBranch || tr;
        const curD = this.activeBranch ? this.branchD : this.d;
        curTube.tubeBasis(curD, this.theta || 0, _tubeB);
        _vUp.set(_tubeB.Nx, _tubeB.Ny, _tubeB.Nz);
        const cH = Math.cos(this.relH || 0), sH = Math.sin(this.relH || 0);
        _vFwd.set(
          cH * _tubeB.Tx + sH * _tubeB.Lx,
          cH * _tubeB.Ty + sH * _tubeB.Ly,
          cH * _tubeB.Tz + sH * _tubeB.Lz
        ).normalize();
        _vLeft.crossVectors(_vUp, _vFwd).normalize();
        _vFwd.crossVectors(_vLeft, _vUp).normalize();
        _m4.makeBasis(_vLeft, _vUp, _vFwd);
        mdl.quaternion.setFromRotationMatrix(_m4);
        if (joltEnv > 0) {
          _qJolt.setFromAxisAngle(_vAxisX, joltPitch);
          mdl.quaternion.multiply(_qJolt);
          _qJolt.setFromAxisAngle(_vAxisZ, joltRoll);
          mdl.quaternion.multiply(_qJolt);
        }
        const lift = joltY;
        mdl.position.set(this.x + _vUp.x * lift, this.y + _vUp.y * lift, this.z + _vUp.z * lift);
        this._airUpX = _vUp.x;
        this._airUpY = _vUp.y;
        this._airUpZ = _vUp.z;
        this.pitchVis = 0;
        this.rollVis = 0;
      }
    } else if (this.onMountain && tr.mountainSurfaceAt) {
      mdl.position.set(this.x, this.y + joltY, this.z);
      const ms = tr.mountainSurfaceAt(this.x, this.z);
      const sinH = Math.sin(this.h), cosH = Math.cos(this.h);
      const slopeAlong = ms.gx * sinH + ms.gz * cosH;
      const slopeRight = -ms.gx * cosH + ms.gz * sinH;
      const pitchT = this.airborne ? clamp(-this.vy * 0.012, -0.3, 0.3) : -Math.atan(slopeAlong);
      this.pitchVis = damp(this.pitchVis, pitchT, 10, dt);
      const rollT = this.airborne ? 0 : -Math.atan(slopeRight);
      this.rollVis = damp(this.rollVis, rollT, 12, dt);
      mdl.rotation.set(this.pitchVis + joltPitch, this.h, this.rollVis + joltRoll, 'YXZ');
    } else {
      mdl.position.set(this.x, this.y + (this.airborne ? 0 : (this.sideSlopeY || 0)) + joltY, this.z);
      const seg = this.activeBranch || tr;
      const segI = this.activeBranch ? clamp(this.branchHint, 0, seg.N - 1) : clamp(i, 0, seg.N - 1);
      const rel = this.h - seg.hd[segI];
      let slopeAlong = seg.slope[segI] * Math.cos(rel);
      let bankAlong = seg.bank[segI] * Math.cos(rel);
      if (tr.noWalls && tr.groundFn && (this.offRoadBlend || 0) > 0.05) {
        const eps = 2.0;
        const fx = Math.sin(this.h), fz = Math.cos(this.h);
        const rx = -Math.cos(this.h), rz = Math.sin(this.h);
        const qH = (qx, qz) => {
          const hy = tr.groundFn(qx, qz);
          return tr.waterFloorY != null && hy < tr.waterFloorY ? tr.waterFloorY : hy;
        };
        const tSlope = clamp((qH(this.x + fx * eps, this.z + fz * eps) - qH(this.x - fx * eps, this.z - fz * eps)) / (eps * 2), -0.45, 0.45);
        const tBank = clamp((qH(this.x + rx * eps, this.z + rz * eps) - qH(this.x - rx * eps, this.z - rz * eps)) / (eps * 2), -0.38, 0.38);
        const ob = this.offRoadBlend;
        slopeAlong = slopeAlong * (1 - ob) + tSlope * ob;
        bankAlong = bankAlong * (1 - ob) + tBank * ob;
      }
      const pitchT = this.airborne ? clamp(-this.vy * 0.012, -0.35, 0.35) : -Math.atan(slopeAlong);
      this.pitchVis = damp(this.pitchVis, pitchT, 10, dt);
      const slopeRoll = this.airborne ? 0 : (this.sideSlopeRoll || 0) * Math.cos(rel);
      this.rollVis = damp(this.rollVis, this.volcanoFreefall ? 0 : -bankAlong + slopeRoll, 12, dt);
      mdl.rotation.set(this.pitchVis + joltPitch, this.h, this.rollVis + joltRoll, 'YXZ');
    }
    // 车身动态：转向侧倾、加减速俯仰
    const sp = Math.abs(this.s);
    const rawSteer = (this.rawInput?.left ? 1 : 0) - (this.rawInput?.right ? 1 : 0);
    const effectiveSteer = opts.isCountdown && opts.waitCancelled
      ? rawSteer
      : (this.drifting ? this.driftDir * 0.9 : this.steer);
    const lean = this.drifting ? this.driftDir * 0.28 : this.steer * 0.22 * clamp(sp / 18, 0.4, 1.2);
    const pitchDyn = clamp(-this.throttle * 0.05, -0.06, 0.06);
    if (!u.wacky) {
      u.root.rotation.z = damp(u.root.rotation.z, inTrainFlight ? 0 : lean, 10, dt);
      u.root.rotation.x = damp(u.root.rotation.x, inTrainFlight ? 0 : pitchDyn - (this.nitroTime > 0 ? 0.04 : 0), 8, dt);
    } else {
      u.root.rotation.set(0, 0, 0);
    }
    const resetActive = this.resetT > 0 || (this.resetPoseT > 0 && sp < 0.8 && this.throttle === 0 && !this.drifting && this.attackT <= 0);
    const resetProgress = this.resetT > 0
      ? clamp(1 - this.resetT / (this.resetDur || 0.88), 0, 1)
      : this.resetPoseT > 0
        ? clamp(1 - this.resetPoseT / (this.resetDur || 0.88), 0.68, 1)
        : 0;
    if (u.wacky) {
      let act = '待机';
      if (inTrainFlight) {
        act = '失控';
      } else if (opts.isCountdown) {
        if (!opts.waitCancelled) {
          act = '行走';
        } else if (this.rawInput?.down) {
          act = '急停';
        } else if (this.rawInput?.left || this.rawInput?.right) {
          act = this.rawInput?.left ? '左拐' : '右拐';
        } else {
          act = '待机';
        }
      } else {
        const rawUp = this.rawInput?.up;
        if (this.impact > 3 || this.spin > 0) act = '失控';
        else if (this.finished) act = '庆祝';
        else if (resetActive) act = '复活';
        else if (this.attackT > 0) act = this.attackDir > 0 ? '左攻击' : '右攻击';
        else if (this.flyHeight > 0) act = '滞空';
        else if (this.nitroTime > 0 && this.smallBoost > 0) act = '中加速';
        else if (this.nitroTime > 0) act = '大加速';
        else if (this.smallBoost > 0.75) act = '中加速';
        else if (this.smallBoost > 0 || this.padTime > 0 || this.startBoost > 0) act = '小加速';
        else if (this.drifting) act = this.driftDir > 0 ? '左拐' : '右拐';
        else if (Math.abs(this.steer) > 0.15) act = this.steer > 0 ? '左拐' : '右拐';
        else if (this.throttle < 0 && this.s > 3) act = '急停';
        else if (sp < 1) act = '待机';
        else act = '行走';
      }
      u.wacky.设置动作(act);

      // 核心物理受力分析与真实赛道地形高度补偿
      const 安全Dt = Math.max(0.001, dt);
      const 纵向加速度 = (this.s - (this.lastSpeed ?? this.s)) / 安全Dt;
      this.lastSpeed = this.s;
      const 转向角速度 = wrapAngle(this.h - (this.lastH ?? this.h)) / 安全Dt;
      this.lastH = this.h;
      const 漂移侧滑角 = this.driftAngle || 0;
      const 横向过载 = clamp(
        (this.s * 转向角速度) / 14 + (this.s * (effectiveSteer || 0)) / 12 + 漂移侧滑角 * Math.min(sp, 60) * 0.14,
        -6.5,
        6.5
      );
      const 获得路面高度 = tr.isTube ? undefined : this._roadHeightFn;
      u.wacky.更新(performance.now() * 0.001, dt, sp, effectiveSteer || 0, {
        纵向加速度,
        油门: this.throttle,
        横向过载,
        转向角速度,
        漂移侧滑角,
        是否氨气: this.nitroTime > 0,
        是否腾空: inTrainFlight || !!this.airborne || this.flyHeight > 0 || (this.resetT > 0 && resetProgress < 0.68),
        飞行高度: this.flyHeight || 0,
        捣乱方向: this.attackT > 0 ? this.attackDir : 0,
        复位进度: resetActive ? resetProgress : undefined,
        坡度俯仰: this.pitchVis,
        侧倾角: this.rollVis,
        获得路面高度,
        车体世界坐标: mdl.position,
        车体世界四元数: mdl.quaternion,
      });
    }
    for (const w of u.wheels) {
      w.spin.rotation.x += (this.s * dt) / 0.47;
      if (w.front) w.steer.rotation.y = this.drifting ? -this.driftDir * 0.45 : this.steer * 0.42;
    }
    updateFlames(u, this.nitroTime > 0, this.smallBoost > 0 || this.padTime > 0 || this.startBoost > 0);
    u.shield.visible = this.shield > 0;
    if (u.shield.visible) u.shield.rotation.y += dt * 2.2;
  }
}

export function updateFlames(u, nitro, small) {
  const on = nitro || small;
  const t = performance.now() * 0.001;
  for (const f of u.flames) {
    f.visible = on;
    if (on) {
      const k = nitro ? 0.75 : 0.5;
      const fl = 0.85 + Math.sin(t * 60 + f.position.x * 10) * 0.12 + Math.random() * 0.12;
      f.scale.set(k * fl, k * fl, k * (0.85 + Math.random() * 0.35));
    }
  }
  u.flameMatOuter.color.setHex(nitro ? 0x2288dd : 0xff7722).multiplyScalar(1.0);
}

export const NO_INPUT = {
  up: false,
  down: false,
  left: false,
  right: false,
  shift: false,
  upPressed: false,
  wPressed: false,
  nitroPressed: false,
  swapPressed: false,
  attackLeftPressed: false,
  attackRightPressed: false,
  resetPressed: false,
};
