import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from './util.js';
import { updateFlames, TUNE } from './vehicle.js';
import { getRacerStatProfile } from './charStats.js';

const _aiProj = {};
const _aiTubeB = {};
const _aiUp = new THREE.Vector3();
const _aiFwd = new THREE.Vector3();
const _aiLeft = new THREE.Vector3();
const _aiM4 = new THREE.Matrix4();
const _aiQSpin = new THREE.Quaternion();
const _aiAxisY = new THREE.Vector3(0, 1, 0);
const _aiAxisX = new THREE.Vector3(1, 0, 0);
const _aiAxisZ = new THREE.Vector3(0, 0, 1);

export const AI_PROFILES = [
  // 20 个新增车手（各名字对应不同打法）
  // 一、专门追着人踹
  { name: '专门踹人', isNew: true, style: 'kicker', chaseAggro: 1.0, kickFreq: 1.0, kickCdScale: 0.52, driftEager: 0.50, smallBoostProb: 0.45, nitroEager: 0.70, resetReaction: 1.30, resetDur: 0.88, padSeek: 0.30, laneAvoid: 0.0 },
  { name: '街溜子二狗', isNew: true, style: 'kicker', chaseAggro: 0.94, kickFreq: 0.96, kickCdScale: 0.56, driftEager: 0.60, smallBoostProb: 0.50, nitroEager: 0.68, resetReaction: 1.10, resetDur: 0.86, padSeek: 0.35, laneAvoid: 0.0 },
  { name: '大脚丫老王', isNew: true, style: 'kicker', chaseAggro: 0.90, kickFreq: 1.0, kickCdScale: 0.55, driftEager: 0.45, smallBoostProb: 0.40, nitroEager: 0.65, resetReaction: 1.35, resetDur: 0.90, padSeek: 0.25, laneAvoid: 0.0 },
  { name: '专治不服', isNew: true, style: 'kicker', chaseAggro: 0.96, kickFreq: 0.92, kickCdScale: 0.54, driftEager: 0.65, smallBoostProb: 0.55, nitroEager: 0.80, resetReaction: 0.95, resetDur: 0.84, padSeek: 0.40, laneAvoid: 0.0 },
  { name: '胡同踢馆王', isNew: true, style: 'kicker', chaseAggro: 0.92, kickFreq: 1.0, kickCdScale: 0.50, driftEager: 0.55, smallBoostProb: 0.50, nitroEager: 0.75, resetReaction: 1.20, resetDur: 0.88, padSeek: 0.30, laneAvoid: 0.0 },

  // 二、很喜欢玩小喷
  { name: '老爱瞎喷', isNew: true, style: 'booster', chaseAggro: 0.15, kickFreq: 0.35, kickCdScale: 1.10, driftEager: 1.0, smallBoostProb: 0.98, straightMicroDrift: 0.88, nitroEager: 0.90, resetReaction: 1.00, resetDur: 0.85, padSeek: 0.60, laneAvoid: 0.25 },
  { name: '放屁狂魔', isNew: true, style: 'booster', chaseAggro: 0.25, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.95, smallBoostProb: 0.96, straightMicroDrift: 0.78, nitroEager: 0.95, resetReaction: 1.10, resetDur: 0.86, padSeek: 0.50, laneAvoid: 0.15 },
  { name: '出弯就点喷', isNew: true, style: 'booster', chaseAggro: 0.10, kickFreq: 0.30, kickCdScale: 1.15, driftEager: 0.94, smallBoostProb: 1.0, straightMicroDrift: 0.52, nitroEager: 0.85, resetReaction: 0.90, resetDur: 0.84, padSeek: 0.70, laneAvoid: 0.35 },
  { name: '连喷不停嘴', isNew: true, style: 'booster', chaseAggro: 0.20, kickFreq: 0.40, kickCdScale: 1.05, driftEager: 0.98, smallBoostProb: 0.98, straightMicroDrift: 0.84, nitroEager: 1.0, resetReaction: 0.95, resetDur: 0.84, padSeek: 0.65, laneAvoid: 0.20 },

  // 三、反应很快能快速复位
  { name: '秒按复位', isNew: true, style: 'resetter', chaseAggro: 0.15, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.65, smallBoostProb: 0.72, nitroEager: 0.75, resetReaction: 0.08, resetDur: 0.44, resetExitBoost: 0.92, resetExitSpeed: 24, padSeek: 0.55, laneAvoid: 0.45 },
  { name: '滑不溜秋', isNew: true, style: 'resetter', chaseAggro: 0.10, kickFreq: 0.38, kickCdScale: 1.05, driftEager: 0.75, smallBoostProb: 0.78, nitroEager: 0.80, resetReaction: 0.12, resetDur: 0.48, resetExitBoost: 0.86, resetExitSpeed: 22, padSeek: 0.50, laneAvoid: 0.75 },
  { name: '死不吃亏', isNew: true, style: 'resetter', chaseAggro: 0.40, kickFreq: 0.65, kickCdScale: 0.85, driftEager: 0.65, smallBoostProb: 0.68, nitroEager: 0.80, resetReaction: 0.10, resetDur: 0.46, resetExitBoost: 0.90, resetExitSpeed: 23, padSeek: 0.50, laneAvoid: 0.25 },
  { name: '打不着我', isNew: true, style: 'resetter', chaseAggro: 0.05, kickFreq: 0.30, kickCdScale: 1.20, driftEager: 0.70, smallBoostProb: 0.75, nitroEager: 0.75, resetReaction: 0.11, resetDur: 0.46, resetExitBoost: 0.88, resetExitSpeed: 22, padSeek: 0.55, laneAvoid: 0.85 },

  // 四、猛冲抢道踩加速带
  { name: '见带就踩', isNew: true, style: 'charger', chaseAggro: 0.20, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.55, smallBoostProb: 0.60, nitroEager: 0.85, resetReaction: 0.75, resetDur: 0.78, padSeek: 1.0, laneAvoid: 0.10 },
  { name: '傻往前冲', isNew: true, style: 'charger', chaseAggro: 0.30, kickFreq: 0.50, kickCdScale: 0.95, driftEager: 0.30, smallBoostProb: 0.50, nitroEager: 1.0, resetReaction: 0.85, resetDur: 0.82, padSeek: 0.80, laneAvoid: 0.0, cornerBravado: 1.18 },
  { name: '抢道大爷', isNew: true, style: 'charger', chaseAggro: 0.55, kickFreq: 0.72, kickCdScale: 0.80, driftEager: 0.50, smallBoostProb: 0.60, nitroEager: 0.85, resetReaction: 0.80, resetDur: 0.80, padSeek: 0.85, laneAvoid: 0.0, cornerBravado: 1.12 },
  { name: '起步偷跑', isNew: true, style: 'charger', chaseAggro: 0.25, kickFreq: 0.50, kickCdScale: 0.95, driftEager: 0.60, smallBoostProb: 0.70, nitroEager: 0.90, resetReaction: 0.65, resetDur: 0.76, padSeek: 0.70, laneAvoid: 0.15, startBoostProb: 1.0 },

  // 五、偷阴丢道具与贴边躲人
  { name: '背后扔香蕉', isNew: true, style: 'tricky', chaseAggro: 0.15, kickFreq: 0.40, kickCdScale: 1.10, driftEager: 0.60, smallBoostProb: 0.60, nitroEager: 0.75, resetReaction: 0.70, resetDur: 0.78, padSeek: 0.50, laneAvoid: 0.55, itemFreq: 1.8, bananaTrap: true },
  { name: '贴边躲着跑', isNew: true, style: 'tricky', chaseAggro: 0.0, kickFreq: 0.22, kickCdScale: 1.35, driftEager: 0.55, smallBoostProb: 0.65, nitroEager: 0.75, resetReaction: 0.45, resetDur: 0.68, padSeek: 0.40, laneAvoid: 1.0 },
  { name: '专门阴头名', isNew: true, style: 'tricky', chaseAggro: 0.35, kickFreq: 0.55, kickCdScale: 0.92, driftEager: 0.65, smallBoostProb: 0.65, nitroEager: 0.85, resetReaction: 0.60, resetDur: 0.74, padSeek: 0.60, laneAvoid: 0.35, itemFreq: 2.0, snipeLead: true },

  // 原有 8 位车手保留并分配对应打法
  { name: '小橘子', isNew: false, style: 'booster', chaseAggro: 0.15, kickFreq: 0.35, kickCdScale: 1.05, driftEager: 0.75, smallBoostProb: 0.72, straightMicroDrift: 0.25, nitroEager: 0.80, resetReaction: 0.85, resetDur: 0.86, padSeek: 0.50, laneAvoid: 0.30 },
  { name: '秋名山车神', isNew: false, style: 'booster', chaseAggro: 0.20, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.90, smallBoostProb: 0.85, straightMicroDrift: 0.35, nitroEager: 0.85, resetReaction: 0.65, resetDur: 0.82, padSeek: 0.60, laneAvoid: 0.25 },
  { name: '漂移少女', isNew: false, style: 'booster', chaseAggro: 0.15, kickFreq: 0.35, kickCdScale: 1.10, driftEager: 0.92, smallBoostProb: 0.80, straightMicroDrift: 0.30, nitroEager: 0.75, resetReaction: 0.80, resetDur: 0.85, padSeek: 0.50, laneAvoid: 0.35 },
  { name: '氨气小王子', isNew: false, style: 'charger', chaseAggro: 0.25, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.60, smallBoostProb: 0.65, nitroEager: 1.0, resetReaction: 0.85, resetDur: 0.86, padSeek: 0.75, laneAvoid: 0.20 },
  { name: '风之子', isNew: false, style: 'resetter', chaseAggro: 0.15, kickFreq: 0.40, kickCdScale: 1.05, driftEager: 0.70, smallBoostProb: 0.70, nitroEager: 0.85, resetReaction: 0.28, resetDur: 0.58, resetExitBoost: 0.75, resetExitSpeed: 20, padSeek: 0.60, laneAvoid: 0.45 },
  { name: '夜の车神', isNew: false, style: 'kicker', chaseAggro: 0.45, kickFreq: 0.65, kickCdScale: 0.85, driftEager: 0.75, smallBoostProb: 0.65, nitroEager: 0.85, resetReaction: 0.80, resetDur: 0.85, padSeek: 0.50, laneAvoid: 0.15 },
  { name: '闪电旋风', isNew: false, style: 'charger', chaseAggro: 0.30, kickFreq: 0.50, kickCdScale: 0.95, driftEager: 0.65, smallBoostProb: 0.65, nitroEager: 0.90, resetReaction: 0.70, resetDur: 0.80, padSeek: 0.70, laneAvoid: 0.20 },
  { name: '小飞侠', isNew: false, style: 'resetter', chaseAggro: 0.20, kickFreq: 0.45, kickCdScale: 1.00, driftEager: 0.70, smallBoostProb: 0.70, nitroEager: 0.80, resetReaction: 0.34, resetDur: 0.62, resetExitBoost: 0.70, resetExitSpeed: 19, padSeek: 0.55, laneAvoid: 0.40 },
];

export const AI_NAMES = AI_PROFILES.map((p) => p.name);

const PROFILE_MAP = new Map(AI_PROFILES.map((p) => [p.name, p]));

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickAIProfiles(count, rnd) {
  const newPool = AI_PROFILES.filter((p) => p.isNew);
  const picked = [];
  const used = new Set();

  // 每局优先保证出现“追人踹、爱小喷、快复位”三种代表打法的新名字车手
  for (const st of ['kicker', 'booster', 'resetter']) {
    if (picked.length >= count) break;
    const cands = shuffle(newPool.filter((p) => p.style === st && !used.has(p.name)), rnd);
    if (cands.length) {
      picked.push(cands[0]);
      used.add(cands[0].name);
    }
  }

  const restNew = shuffle(newPool.filter((p) => !used.has(p.name)), rnd);
  for (const p of restNew) {
    if (picked.length >= count) break;
    picked.push(p);
    used.add(p.name);
  }

  if (picked.length < count) {
    const legacy = shuffle(AI_PROFILES.filter((p) => !used.has(p.name)), rnd);
    for (const p of legacy) {
      if (picked.length >= count) break;
      picked.push(p);
      used.add(p.name);
    }
  }

  return shuffle(picked, rnd);
}

export class AICar {
  constructor(track, model, nameOrProfile, skill, rnd, statProfile = null) {
    this.track = track;
    this.model = model;
    this.charStats = statProfile || getRacerStatProfile(model?.userData?.skin?.id, false);
    if (typeof nameOrProfile === 'string') {
      this.name = nameOrProfile;
      this.profile = PROFILE_MAP.get(nameOrProfile) || AI_PROFILES[0];
    } else {
      this.profile = nameOrProfile || AI_PROFILES[0];
      this.name = this.profile.name;
    }
    this.skill = skill; // 0.55 ~ 1.38
    this.rnd = rnd;
    this.isPlayer = false;
    this.personal = (rnd() - 0.5) * 0.6;
    if (this.profile.style === 'tricky' && this.profile.laneAvoid > 0.8) {
      this.personal = (rnd() < 0.5 ? -1 : 1) * (0.65 + rnd() * 0.2);
    }
    this.s2 = {};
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
        return s ? s.surfY : 0;
      } catch {
        return 0;
      }
    };
    this.reset(0, 0);
  }

  reset(d, lat) {
    const p = this.profile || AI_PROFILES[0];
    this.dist = d; // 累计行驶距离（可为负：发车格在起点线后）
    this.lat = lat;
    this.latV = 0;
    this.s = 0;
    this.nitroTime = 0;
    this.nitroCd = (6 + this.rnd() * 6) / ((0.6 + (p.nitroEager ?? 0.7) * 0.6) * (this.charStats?.chargeMult || 1));
    this.smallBoost = 0;
    this.smallBoostPower = 0;
    this.smallWindow = 0;
    this.smallDelay = 0;
    this.justSmallBoosted = false;
    this.justResetLanded = false;
    this.driftTime = 0;
    this.wasDrifting = false;
    this.microDriftCd = 1.0 + this.rnd() * 1.4;
    this.microDriftT = 0;
    this.microDriftDir = this.rnd() < 0.5 ? 1 : -1;
    this.yawOff = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.y = 0;
    this.vy = 0;
    this.vyGround = 0;
    this.airborne = false;
    this.airTime = 0;
    this.spin = 0;
    this.spinAng = 0;
    this.slowTime = 0;
    this.shield = 0;
    this.magnet = 0;
    this.pushD = 0;
    this.padTime = 0;
    this.startBoost = 0;
    this.startBoostFired = false;
    this.pitchVis = 0;
    this.rollVis = 0;
    this.leanVis = 0;
    this.lastSpeed = 0;
    this.startDelay = p.startBoostProb
      ? 0.0
      : p.style === 'booster'
        ? 0.03 + this.rnd() * 0.12
        : 0.05 + this.rnd() * 0.25;
    this.itemTimer = (2 + this.rnd() * 3) / (p.itemFreq || 1.0);
    this.attackDir = 0;
    this.attackT = 0;
    this.attackCd = (1.6 + this.rnd() * 2.2) * (p.kickCdScale ?? 1.0);
    this.attackHit = new Set();
    this.attackedT = 0;
    this.attackedKind = '';
    this.attackedBy = null;
    this.grudgeTarget = null;
    this.wallHit = false;
    this.cowKickRate = p.style === 'kicker' ? 0.56 : p.style === 'tricky' ? 0.48 : p.style === 'charger' ? 0.34 : 0.24;
    this.cowDecisionIdx = -1;
    this.cowDecisionWant = false;
    this.flyHeight = 0;
    this.resetT = 0;
    this.resetDur = (p.resetDur ?? 0.88) / (this.charStats?.resetSpeedMult || 1);
    this.resetFrom = null;
    this.resetTo = null;
    this.resetLanded = false;
    this.badStateT = 0;
    this.resetAiCd = 2.0;
    this.redWaitingTl = null;
    this.redStopLat = 0;
    this.redPassGrace = 0;
    this.tlDecisionKey = '';
    this.tlDecisionIgnore = false;
    this.railWaiting = null;
    this.railStopLat = 0;
    this.railPassGrace = 0;
    this.railDecisionKey = '';
    this.railDecisionIgnore = false;
    this.wantedCooldown = 0;
    this.policeChaseTime = 0;
    this.policeTargetHits = 0;
    this.isRedReset = false;
    this.policeStunTimer = 0;
    this.policeFleeDir = 1;
    this.policeGone = false;
    this.policeChaseDir = 1;
    this.policeTurnYaw = 0;
    this.springCd = 0;
    this.bumpJoltT = 0;
    this.dungBallT = 0;
    this.dungBallImmuneT = 0;
    this.dungBallRef = null;
    this.dungTrapAngle = 0;
    this.villiT = 0;
    this.villiImmuneT = 0;
    this.villiAnchor = null;
    this.justSpringJumped = null;
    this.justTrainLanded = false;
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
    this.fireBoostT = 0;
    this.explodeGraceT = 0;
    this.fuelPluggedStation = null;
    this.aiRefuelStation = null;
    this.aiRefuelDecisionKey = '';
    this.aiRefuelWant = false;
    this.aiFuelCharge = 0;
    this.aiRefuelCd = 0;
    this.blastLatV = 0;
    this.blastPushV = 0;
    this.blastTumbleT = 0;
    this.blastTumbleMax = 1.0;
    this.blastAirLockT = 0;
    this.blastTumbleAng = { x: 0, y: 0, z: 0 };
    this.blastTumbleVel = { x: 0, y: 0, z: 0 };
    this._hazMissMap = new Map();
    this.aiRefuelWaitT = 0;
    this.pendingBranch = null;
    this.branchCheckCd = 0;
    this.mountainExitTimer = 0;
    this.mountainDriveTimer = 0;
    const roamModes = ['weave', 'brawl', 'boost', 'zigzag', 'chill'];
    this.roamMode = roamModes[Math.floor(this.rnd() * roamModes.length)];
    this.roamTimer = 1.5 + this.rnd() * 3.0;
    this.roamLat = (this.rnd() - 0.5) * 1.65;
    this.roamSpeed = 0.78 + this.rnd() * 0.34;
    // 圆形管道内的个性走线：平时略微散开，小概率突然乱跑爬壁或 360 度螺旋前进
    this.tubeWildMode = 'normal';
    this.tubeWildT = 0;
    this.tubeWildCd = 2.8 + this.rnd() * 5.2;
    this.tubeSpiralDir = this.rnd() < 0.5 ? 1 : -1;
    this.tubeSpiralRate = 1.9 + this.rnd() * 0.65;
    this.tubeSpiralTheta = 0;
    this.tubeWanderPhase = this.rnd() * 6.28;
    this.tubeLaneBias = (this.rnd() - 0.5) * 0.95;
    const s = this.track.surfaceOffset(d, lat, this.s2);
    this.y = s.surfY;
    this.x = s.x;
    this.z = s.z;
    this.h = s.hd;
    this.trackHd = s.hd;
    this.slope = tr_slope(this.track, s.i);
    this.bank = s.bank;
    this.d = s.d;
    this.hint = s.i;
    if (this.model) {
      this.model.position.set(this.x, this.y, this.z);
      this.model.rotation.set(s.rotX || 0, this.h, s.rotZ || 0, 'YXZ');
    }
  }

  startReset() {
    if (this.trainAirT > 0 || this.trainLockT > 0 || this.blastAirLockT > 0 || this.dungBallT > 0) return false;
    this.villiT = 0;
    this.villiAnchor = null;
    this.activeBranch = null;
    this.branchD = 0;
    this.branchHint = -1;
    this.onMountain = false;
    this.pendingBranch = null;
    this.mountainExitTimer = 0;
    this.mountainDriveTimer = 0;
    const p = this.profile || AI_PROFILES[0];
    const s = this.track.sample(this.dist, this.s2);
    this.isRedReset = false;
    this.resetFrom = { x: this.x, y: this.y, z: this.z, h: this.h, lat: this.lat };
    this.resetTo = { x: s.x, y: s.y, z: s.z, h: s.hd, d: s.d, hint: s.i, lat: 0 };
    this.resetDur = (p.resetDur ?? 0.88) / (this.charStats?.resetSpeedMult || 1);
    this.resetT = this.resetDur;
    this.resetLanded = false;
    this.resetAiCd = p.style === 'resetter' ? 3.0 : 6.5;
    this.badStateT = 0;
    this.vy = 0;
    this.vyGround = 0;
    this.airborne = false;
    this.airTime = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.microDriftT = 0;
    this.smallWindow = 0;
    this.spin = 0;
    this.spinAng = 0;
    this.blastTumbleT = 0;
    this.blastTumbleAng = { x: 0, y: 0, z: 0 };
    this.blastLatV = 0;
    this.blastPushV = 0;
    this.slowTime = 0;
    this.attackT = 0;
    this.attackDir = 0;
    this.attackedT = 0;
    this.wallHit = false;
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
    const dur = 5.2 + this.rnd() * 0.8;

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
        dirSign = (perp * trackDotNorm) >= 0 ? 1 : -1;
      } else if (Math.abs(relD) >= 0.25) {
        dirSign = relD >= 0 ? 1 : -1;
      } else {
        const vAlongTrack = Math.cos(this.h - crS.hd) * this.s;
        dirSign = vAlongTrack >= 0 ? -1 : 1;
      }
    } else {
      const sampleAt = tr.sample(this.d, this.s2);
      const vAlongTrack = Math.cos(this.h - sampleAt.hd) * this.s;
      dirSign = vAlongTrack >= 0 ? -1 : 1;
    }

    const throwDist = 200 + this.rnd() * 320;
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
      const landLat = (this.rnd() - 0.5) * 2 * Math.max(2, tr.halfW - 2.8);
      const s = tr.surfaceOffset(landD, landLat, this.s2);
      targetTo = {
        x: s.x,
        y: s.surfY,
        z: s.z,
        h: s.hd,
        d: s.d,
        hint: s.i,
        lat: landLat,
        onMountain: false,
      };
    }
    this.trainFrom = { x: this.x, y: this.y, z: this.z, h: this.h, lat: this.lat, d: this.d };
    this.trainTo = targetTo;
    this.trainKick = {
      x: (rail.dirX * 0.72 + awaySign * rail.normX * 0.68) * 26,
      z: (rail.dirZ * 0.72 + awaySign * rail.normZ * 0.68) * 26,
    };
    this.trainPeakH = mtnLand
      ? Math.max(42, targetTo.y - this.y + 24)
      : 34 + this.rnd() * 10;
    this.trainAirDur = dur;
    this.trainAirT = dur;
    this.trainLockT = dur;
    this.trainTumble = { x: 0, y: 0, z: 0 };
    this.trainRotVel = {
      x: (this.rnd() < 0.5 ? 1 : -1) * (4.2 + this.rnd() * 1.6),
      y: (this.rnd() < 0.5 ? 1 : -1) * (5.8 + this.rnd() * 2.0),
      z: (this.rnd() < 0.5 ? 1 : -1) * (3.6 + this.rnd() * 1.6),
    };
    this.isRedReset = false;
    this.redWaitingTl = null;
    this.resetT = 0;
    this.resetFrom = null;
    this.resetTo = null;
    this.badStateT = 0;
    this.vy = 0;
    this.vyGround = 0;
    this.airborne = true;
    this.airTime = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.microDriftT = 0;
    this.smallWindow = 0;
    this.nitroTime = 0;
    this.smallBoost = 0;
    this.padTime = 0;
    this.startBoost = 0;
    this.spin = 0;
    this.spinAng = 0;
    this.slowTime = 0;
    this.attackT = 0;
    this.attackDir = 0;
    this.attackedT = 0;
    this.wallHit = false;
    this.bumpJoltT = 0;
    this.dungBallT = 0;
    this.dungBallRef = null;
    this.villiT = 0;
    this.villiAnchor = null;
    this.s = 0;
    this.latV = 0;
    const w = this.model?.userData?.wacky;
    if (w) {
      w.设置动作('失控');
      w.动作计时 = 0;
    }
  }

  startAttack(dir) {
    if (this.attackCd > 0 || this.attackT > 0 || this.spin > 0 || this.resetT > 0 || this.dungBallT > 0) return false;
    const cdScale = this.profile?.kickCdScale ?? 1.0;
    this.attackDir = dir > 0 ? 1 : -1;
    this.attackT = 0.0001;
    this.attackCd = (1.5 + (1.2 - this.skill) * 1.4) * cdScale;
    this.attackHit.clear();
    const w = this.model?.userData?.wacky;
    if (w && (w.当前动作 === '左攻击' || w.当前动作 === '右攻击')) {
      w.动作计时 = 0;
    }
    return true;
  }

  get speedKmh() { return this.s * 3.6; }

  update(dt, active, raceTime, rubber, racers = null) {
    const tr = this.track;
    const prof = this.profile || AI_PROFILES[0];
    if (this.resetAiCd > 0) this.resetAiCd = Math.max(0, this.resetAiCd - dt);
    if (this.springCd > 0) this.springCd = Math.max(0, this.springCd - dt);
    if (this.bumpJoltT > 0) this.bumpJoltT = Math.max(0, this.bumpJoltT - dt);
    if (this.dungBallImmuneT > 0) this.dungBallImmuneT = Math.max(0, this.dungBallImmuneT - dt);
    if (this.villiImmuneT > 0) this.villiImmuneT = Math.max(0, this.villiImmuneT - dt);
    if (this.trainImmuneT > 0) this.trainImmuneT = Math.max(0, this.trainImmuneT - dt);
    if (this.trainLockT > 0) this.trainLockT = Math.max(0, this.trainLockT - dt);
    if (this.blastAirLockT > 0) {
      if (!this.airborne) this.blastAirLockT = 0;
      else this.blastAirLockT = Math.max(0, this.blastAirLockT - dt);
    }
    if (this.wantedCooldown > 0) this.wantedCooldown = Math.max(0, this.wantedCooldown - dt);
    if (this.isPolice && !this.policeStunned && this.policeTarget && !this.policeTarget.isPlayer && active) {
      this.policeChaseTime = (this.policeChaseTime || 0) + dt;
      if (this.policeChaseTime > 15.0 || (this.policeTargetHits || 0) >= 3 || this.policeTarget.finished || this.policeTarget.policeGone) {
        this.policeStunned = true;
        this.policeStunTimer = 1.65;
        this.policeFleeDir = this.lat >= 0 ? 1 : -1;
        this.nitroTime = 0;
        this.s = 0;
        return;
      }
    }

    if (this.dungBallT > 0 && this.dungBallRef) {
      this.dungBallT = Math.max(0, this.dungBallT - dt);
      if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
      const db = this.dungBallRef;
      const s = tr.sample(db.d, this.s2);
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
      this.s = 0;
      this.trainTumble.x += dt * 4.8;
      this.trainTumble.y += dt * 3.6;
      this.trainTumble.z += dt * 5.2;
      if (this.dungBallT <= 0) {
        const localR = tr.tubeRadiusAt(db.d);
        const exitLat = (this.slot % 2 === 0 ? 1 : -1) * Math.min(localR * 0.65, 6.5);
        const off = tr.surfaceOffset(db.d, exitLat, this.s2);
        const baseLap = this.lapsDone !== undefined ? this.lapsDone : Math.floor(this.dist / tr.length);
        this.dist = baseLap * tr.length + off.d;
        this.x = off.x;
        this.y = off.surfY;
        this.z = off.z;
        this.h = off.hd;
        this.d = off.d;
        this.hint = off.i;
        this.lat = exitLat;
        this.latV = 0;
        this.airborne = false;
        this.vy = 0;
        this.s = 12;
        this.spin = 0.55;
        this.dungBallRef = null;
        this.dungBallImmuneT = 2.4;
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
      if (this.trainAirT <= 0) {
        const L = tr.length;
        const fromD = from.d ?? this.d;
        const deltaD = ((to.d - fromD + L * 1.5) % L) - L * 0.5;
        this.dist += deltaD;
        this.x = to.x;
        this.y = to.y;
        this.z = to.z;
        this.h = to.h;
        this.d = to.d;
        this.hint = to.hint;
        this.lat = to.lat;
        this.latV = 0;
        this.activeBranch = null;
        this.branchD = 0;
        this.branchHint = -1;
        this.pendingBranch = null;
        this.onMountain = !!to.onMountain;
        this.mountainExitTimer = to.onMountain ? (1.4 + this.rnd() * 1.2) : 0;
        this.mountainDriveTimer = 0;
        this.airborne = false;
        this.airTime = 0;
        this.vy = 0;
        this.s = to.onMountain ? 0 : 9;
        this.spin = to.onMountain ? 0.6 : 1.1;
        this.justTrainLanded = true;
        this.trainLockT = 0;
        this.trainImmuneT = 1.6;
        this.trainFrom = null;
        this.trainTo = null;
        this.trainKick = null;
      }
      return;
    }

    if (this.isPolice && this.policeStunned) {
      this.policeStunTimer = (this.policeStunTimer || 0) + dt;
      this.s = 0;
      this.nitroTime = 0;
      this.smallBoost = 0;
      this.padTime = 0;
      this.startBoost = 0;
      this.attackT = 0;
      this.attackDir = 0;
      this.drifting = false;
      this.spin = 0;
      this.spinAng = 0;
      this.latV = 0;
      const s = tr.sample(this.dist, this.s2);
      this.d = s.d;
      this.hint = s.i;
      this.trackHd = s.hd;
      this.slope = tr.slope[s.i];
      this.bank = s.bank;
      const dir = this.policeFleeDir || (this.lat >= 0 ? 1 : -1);
      if (this.policeStunTimer < 1.65) {
        this.h = s.hd + (this.policeTurnYaw || 0);
        const off = tr.surfaceOffset(s, clamp(this.lat, -tr.halfW, tr.halfW), this.s2Off || (this.s2Off = {}));
        this.x = off.x;
        this.z = off.z;
        this.y = off.surfY;
      } else {
        this.lat += dir * 24 * dt;
        const fleeHead = s.hd - dir * (Math.PI * 0.5);
        this.h = this.h + wrapAngle(fleeHead - this.h) * Math.min(1, 10 * dt);
        if (tr.isTube) {
          const off = tr.surfaceOffset(s, clamp(this.lat, -tr.halfW, tr.halfW), this.s2Off || (this.s2Off = {}));
          this.x = off.x;
          this.z = off.z;
          this.y = off.surfY;
        } else {
          this.x = s.x + s.rx * this.lat;
          this.z = s.z + s.rz * this.lat;
          this.y = s.y + clamp(this.lat, -tr.halfW, tr.halfW) * Math.sin(s.bank);
        }
        if (Math.abs(this.lat) > tr.halfW + 46 || this.policeStunTimer > 4.8) {
          this.policeGone = true;
        }
      }
      return;
    }

    if (this.isKidneyGuard && this.guardKnocked) {
      this.s = 0;
      this.nitroTime = 0;
      this.smallBoost = 0;
      this.padTime = 0;
      this.startBoost = 0;
      this.attackT = 0;
      this.attackDir = 0;
      this.drifting = false;
      this.spin = 0;
      this.spinAng = 0;
      this.latV = 0;
      if (this.guardState === 'knocked') {
        this.guardKnockT = (this.guardKnockT || 0) + dt;
        if (Math.abs(this.guardKnockVelD || 0) > 0.25) {
          this.dist += this.guardKnockVelD * dt;
          this.guardKnockVelD = damp(this.guardKnockVelD, 0, 5.5, dt);
        } else {
          this.guardKnockVelD = 0;
        }
        if (this.guardKnockT >= 2.6) {
          this.guardState = 'gettingUp';
          this.guardGetupT = 0;
          this.guardKnockVelD = 0;
        }
      } else {
        this.guardGetupT = (this.guardGetupT || 0) + dt;
        if (this.guardGetupT >= 0.95) {
          this.guardKnocked = false;
          this.guardState = 'returning';
          this.guardCooldown = 2.5;
        }
      }
      const s = tr.sample(this.dist, this.s2);
      this.d = s.d;
      this.hint = s.i;
      this.trackHd = s.hd;
      this.slope = tr.slope[s.i];
      this.bank = s.bank;
      this.h = s.hd + (this.policeTurnYaw || 0);
      const limLat = tr.isTube ? tr.tubeRadiusAt(s.d) * 0.85 : tr.halfW;
      this.lat = clamp(this.lat, -limLat, limLat);
      const off = tr.surfaceOffset(s, this.lat, this.s2Off || (this.s2Off = {}));
      this.x = off.x;
      this.z = off.z;
      this.y = off.surfY;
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
        this.lat = lerp(from.lat, to.lat ?? 0, e);
        this.latV = 0;
        this.x = from.x + (to.x - from.x) * e;
        this.z = from.z + (to.z - from.z) * e;
        const sampleDist = this.isRedReset && to.dist !== undefined ? lerp(this.dist, to.dist, e) : this.dist;
        const s = tr.surfaceOffset(sampleDist, this.lat, this.s2);
        this.y = Math.max(from.y + (to.y - from.y) * e, s.surfY) + arcH;
        this.h = from.h + wrapAngle(to.h - from.h) * e;
        this.s = 0;
      } else {
        const toLat = to.lat ?? 0;
        const exitSpeed = this.isRedReset ? 0 : (prof.resetExitSpeed ?? 12);
        if (!this.resetLanded) {
          this.resetLanded = true;
          this.justResetLanded = true;
          if (this.isRedReset && to.dist !== undefined) {
            this.dist = to.dist;
          }
          this.lat = toLat;
          this.latV = 0;
          this.x = to.x;
          this.z = to.z;
          this.y = to.y;
          this.h = to.h;
          this.d = to.d;
          this.hint = to.hint;
          if (!this.isRedReset && prof.resetExitBoost) {
            this.startBoost = Math.max(this.startBoost, prof.resetExitBoost);
          }
        } else if (!this.isRedReset) {
          const q = (u - 0.68) / 0.32;
          this.s = exitSpeed * Math.min(1, q);
          this.dist += this.s * dt;
          const s = tr.sample(this.dist, this.s2);
          this.d = s.d;
          this.hint = s.i;
          this.x = s.x;
          this.z = s.z;
          this.y = s.y;
          this.h = s.hd;
        } else {
          this.s = 0;
        }
      }
      if (this.resetT <= 0) {
        this.s = this.isRedReset ? 0 : (prof.resetExitSpeed ?? 12);
        this.isRedReset = false;
        this.resetFrom = null;
        this.resetTo = null;
      }
      return;
    }

    if (this.redPassGrace > 0) this.redPassGrace = Math.max(0, this.redPassGrace - dt);
    if (this.railPassGrace > 0) this.railPassGrace = Math.max(0, this.railPassGrace - dt);
    if (this.branchCheckCd > 0) this.branchCheckCd = Math.max(0, this.branchCheckCd - dt);

    // 停留在实心山体上方并寻找下山路回赛道
    if (this.onMountain && tr.mountainSurfaceAt) {
      if (this.nitroTime > 0) this.nitroTime = Math.max(0, this.nitroTime - dt);
      if (this.smallBoost > 0) this.smallBoost = Math.max(0, this.smallBoost - dt);
      if (this.padTime > 0) this.padTime = Math.max(0, this.padTime - dt);
      if (this.startBoost > 0) this.startBoost = Math.max(0, this.startBoost - dt);
      if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
      if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
      if (this.attackedT > 0) this.attackedT = Math.max(0, this.attackedT - dt);
      if (this.spin > 0) this.spin = Math.max(0, this.spin - dt);

      if (this.mountainExitTimer > 0) {
        this.mountainExitTimer = Math.max(0, this.mountainExitTimer - dt);
        this.s = 0;
        this.drifting = false;
        return;
      }

      this.mountainDriveTimer = (this.mountainDriveTimer || 0) + dt;
      if (this.mountainDriveTimer > 9.0) {
        this.startReset();
        return;
      }

      const st = this.charStats || getRacerStatProfile(null, false);
      const mp = tr.project(this.x, this.y, this.z, this.hint, _aiProj);
      const dirToRoad = Math.atan2(mp.x - this.x, mp.z - this.z);
      const ms = tr.mountainSurfaceAt(this.x, this.z);
      const downAngle = Math.atan2(-ms.gx, -ms.gz);
      const gMag = Math.hypot(ms.gx, ms.gz);
      const steerTarget = gMag > 0.14 ? wrapAngle(dirToRoad + wrapAngle(downAngle - dirToRoad) * 0.32) : dirToRoad;
      const hErr = wrapAngle(steerTarget - this.h);
      this.h = wrapAngle(this.h + clamp(hErr, -1.9 * dt, 1.9 * dt));
      const slopeFwd = ms.gx * Math.sin(this.h) + ms.gz * Math.cos(this.h);
      const targetSpd = this.spin > 0 ? 4 : (active ? 22 : 0);
      if (this.s < targetSpd) this.s += 18 * st.accelMult * dt;
      else this.s -= Math.min(this.s - targetSpd, 22 * dt);
      this.s -= slopeFwd * 11 * dt;
      this.s = clamp(this.s, 0, 52);

      this.x += Math.sin(this.h) * this.s * dt;
      this.z += Math.cos(this.h) * this.s * dt;
      const msNext = tr.mountainSurfaceAt(this.x, this.z);
      this.y = msNext.y;
      const mpNext = tr.project(this.x, this.y, this.z, this.hint, _aiProj);
      this.hint = mpNext.i;
      this.d = mpNext.d;
      this.lat = mpNext.horizLat;
      this.trackHd = this.h;
      this.slope = -slopeFwd;
      this.bank = 0;
      this.curvNow = 0;
      this.drifting = false;
      this.leanVis = 0;

      if (Math.abs(mpNext.horizLat) <= tr.halfW - 0.3 && Math.abs(this.y - mpNext.surfY) < 0.85 && !tr.inTunnel(mpNext.d, 8)) {
        const L = tr.length;
        const baseLap = this.lapsDone !== undefined ? this.lapsDone : Math.floor(this.dist / L);
        let newDist = baseLap * L + mpNext.d;
        if (newDist < this.dist - L * 0.45) newDist += L;
        if (newDist > this.dist + L * 0.55) newDist -= L;
        this.dist = newDist;
        this.onMountain = false;
        this.lat = mpNext.horizLat;
        this.latV = 0;
        this.y = mpNext.surfY;
      }
      return;
    }

    const isSpecial = !!(this.isPolice || this.isKidneyGuard);

    // 起步抢跑小喷
    if (active && !this.startBoostFired && !isSpecial && raceTime >= this.startDelay) {
      this.startBoostFired = true;
      const prob = prof.startBoostProb ?? (prof.style === 'booster' ? 0.55 : prof.style === 'charger' ? 0.45 : 0.16);
      if (this.rnd() < prob) {
        this.startBoost = 1.25;
        this.s = Math.max(this.s, 15);
        this.justSmallBoosted = true;
      }
    }

    const activeSeg = this.activeBranch || tr;
    const activeD = this.activeBranch ? this.branchD : this.d;
    const hw = tr.isTube ? Math.max(4.5, (activeSeg.tubeRadiusAt ? activeSeg.tubeRadiusAt(activeD) : tr.tubeRadiusAt(this.d)) * 0.88) : (activeSeg.halfW - 2.0);

    // 正常 AI 自然刹车等候红灯与高铁道口，各自独立有 15% 概率未及时刹车直接冲线/撞火车（严禁瞬移复位）
    let redApproaching = null;
    if (!isSpecial && !this.policeStunned && active && !this.activeBranch && tr.trafficLights && tr.trafficLights.length) {
      const L = tr.length;
      if (this.redWaitingTl) {
        const passed = ((this.d - this.redWaitingTl.d) % L + L) % L;
        if (this.redWaitingTl.phase === 'green' || (passed >= 0.01 && passed < 45)) {
          this.redWaitingTl = null;
          this.redPassGrace = 5.0;
        }
      } else if (this.redPassGrace <= 0) {
        for (let tlIdx = 0; tlIdx < tr.trafficLights.length; tlIdx++) {
          const tl = tr.trafficLights[tlIdx];
          if (tl.phase !== 'red') continue;
          const dd = ((tl.d - this.d) % L + L) % L;
          if (dd >= 4 && dd <= 84) {
            const cKey = `${tlIdx}-${tl.cycle || 0}`;
            if (this.tlDecisionKey !== cKey) {
              this.tlDecisionKey = cKey;
              this.tlDecisionIgnore = this.rnd() < 0.15;
            }
            if (!this.tlDecisionIgnore) {
              const cols = 4;
              const slot = this.slot ?? 0;
              const col = slot % cols;
              const row = Math.floor(slot / cols);
              const laneLat = clamp(((col + 0.5) / cols - 0.5) * 2 * (hw * 0.85), -hw, hw);
              const stopOffset = 8.5 + row * 4.2;
              if (dd <= stopOffset + 1.4) {
                this.redWaitingTl = tl;
                this.redStopLat = laneLat;
              } else {
                redApproaching = { dd, stopOffset, laneLat };
              }
            }
            break;
          }
        }
      }
    }

    let railApproaching = null;
    const rails = tr.railways?.length ? tr.railways : tr.railway ? [tr.railway] : [];
    if (!isSpecial && !this.policeStunned && active && !this.activeBranch && rails.length) {
      const L = tr.length;
      if (this.railWaiting) {
        const { cr: wCr } = this.railWaiting;
        const passed = ((this.d - wCr.d) % L + L) % L;
        if ((!wCr.warningActive && !wCr.trainBlocking) || (passed >= 0.01 && passed < 45)) {
          this.railWaiting = null;
          this.railPassGrace = 3.5;
        }
      } else if (this.railPassGrace <= 0) {
        for (let rIdx = 0; rIdx < rails.length && !railApproaching && !this.railWaiting; rIdx++) {
          const rail = rails[rIdx];
          const crosses = rail.crossings || [];
          for (let cIdx = 0; cIdx < crosses.length; cIdx++) {
            const cr = crosses[cIdx];
            if (!cr.warningActive && !cr.trainBlocking) continue;
            const dd = ((cr.d - this.d) % L + L) % L;
            if (dd >= 5 && dd <= 86) {
              const rKey = `${rIdx}-${cIdx}-${cr.warnCycle ?? Math.floor((rail.time || 0) / Math.max(1, rail.period || 45))}`;
              // 初次遇到警告且离铁轨已不足 14 米、高速可抢在车头前 1.2 秒安全穿过时直接放行，避免中途撤掉刹车
              if (this.railDecisionKey !== rKey && dd <= 14 && !cr.trainBlocking && (cr.etaSec ?? 0) > 1.2 && this.s > 32) {
                this.railDecisionKey = rKey;
                this.railDecisionIgnore = true;
                continue;
              }
              if (this.railDecisionKey !== rKey) {
                this.railDecisionKey = rKey;
                this.railDecisionIgnore = this.rnd() < 0.15;
              }
              if (!this.railDecisionIgnore) {
                const cols = 4;
                const slot = this.slot ?? 0;
                const col = slot % cols;
                const row = Math.floor(slot / cols);
                const laneLat = clamp(((col + 0.5) / cols - 0.5) * 2 * (hw * 0.85), -hw, hw);
                const stopOffset = 10 + row * 4.2;
                if (dd <= stopOffset + 1.4) {
                  this.railWaiting = { rail, cr, stopOffset, laneLat };
                  this.railStopLat = laneLat;
                } else {
                  railApproaching = { dd, stopOffset, laneLat };
                }
              }
              break;
            }
          }
        }
      }
    }

    if (this.aiRefuelCd > 0) this.aiRefuelCd = Math.max(0, this.aiRefuelCd - dt);
    let refuelApproaching = null;
    let isRefuelWaiting = false;
    if (!isSpecial && !this.policeStunned && active && !this.activeBranch && tr.volcanoStations && tr.volcanoStations.length) {
      const L = tr.length;
      if (this.aiRefuelStation) {
        const stRef = this.aiRefuelStation;
        const ddFwd = ((stRef.d - this.d) % L + L) % L;
        const passed = ((this.d - stRef.d) % L + L) % L;
        if (ddFwd <= 32 || passed <= 28 || this.s < 12.0) {
          this.aiRefuelWaitT = (this.aiRefuelWaitT || 0) + dt;
        }
        const done =
          stRef.state !== 'intact' ||
          this.aiFuelCharge >= 1 ||
          this.nitroTime > 0.6 ||
          this.aiRefuelWaitT >= 2.1 ||
          (passed > 24 && passed < L * 0.5);
        if (done) {
          this.aiRefuelStation = null;
          this.aiFuelCharge = 0;
          this.aiRefuelWaitT = 0;
          this.aiRefuelWant = false;
          this.aiRefuelCd = 14.0;
          if (this.s < 20) this.s = 22;
        } else if (ddFwd <= 19.0 || passed <= 18.0) {
          isRefuelWaiting = true;
        } else if (ddFwd <= 130) {
          refuelApproaching = { dd: ddFwd, stopOffset: 6.0, laneLat: stRef.refuelLat };
        } else {
          this.aiRefuelStation = null;
          this.aiRefuelWaitT = 0;
          this.aiRefuelWant = false;
          this.aiRefuelCd = 8.0;
        }
      } else if (this.aiRefuelCd <= 0 && this.nitroTime <= 0.45 && this.fireBoostT <= 0) {
        for (let si = 0; si < tr.volcanoStations.length; si++) {
          const stRef = tr.volcanoStations[si];
          if (stRef.state !== 'intact') continue;
          const dd = ((stRef.d - this.d) % L + L) % L;
          if (dd >= 16 && dd <= 125) {
            const lapNum = Math.floor(Math.max(0, this.dist) / Math.max(1, L));
            const key = `${si}-${lapNum}`;
            if (this.aiRefuelDecisionKey !== key) {
              this.aiRefuelDecisionKey = key;
              this.aiRefuelWant = this.rnd() < 0.58;
            }
            if (this.aiRefuelWant) {
              this.aiRefuelStation = stRef;
              this.aiFuelCharge = 0;
              this.aiRefuelWaitT = 0;
              refuelApproaching = { dd, stopOffset: 6.0, laneLat: stRef.refuelLat };
            }
            break;
          }
        }
      }
    }

    const isWaitingSignal = !!(this.redWaitingTl || this.railWaiting || isRefuelWaiting);
    let signalApproaching = (redApproaching && railApproaching)
      ? (redApproaching.dd <= railApproaching.dd ? redApproaching : railApproaching)
      : (redApproaching || railApproaching);
    if (refuelApproaching && (!signalApproaching || refuelApproaching.dd < signalApproaching.dd)) {
      signalApproaching = refuelApproaching;
    }

    // 快速复位检测（等待红灯/高铁/停车加油和彻底晕眩的警察、绒毛拉扯中不自动复位）
    const inTrouble =
      !isWaitingSignal &&
      !signalApproaching &&
      !this.aiRefuelStation &&
      !this.policeStunned &&
      !this.isKidneyGuard &&
      this.trainAirT <= 0 &&
      this.trainLockT <= 0 &&
      this.dungBallT <= 0 &&
      this.villiT <= 0 &&
      (this.blastTumbleT || 0) <= 0 &&
      (this.blastAirLockT || 0) <= 0 &&
      !this.airborne &&
      (this.spin > 0.12 ||
        this.slowTime > 0.35 ||
        (this.attackedT > 0.25 && Math.abs(this.lat) > hw * 0.82) ||
        (!isSpecial && active && raceTime > 2.2 && this.s < 9.5));
    if (active && inTrouble && this.resetAiCd <= 0) {
      this.badStateT += dt;
      const react = prof.resetReaction ?? 1.15;
      if (this.badStateT >= react) {
        if (prof.style === 'resetter' || this.spin > 0.25 || this.s < 8 || this.rnd() < 0.6) {
          this.startReset();
          return;
        }
        this.badStateT = 0;
        this.resetAiCd = 2.5;
      }
    } else {
      this.badStateT = Math.max(0, this.badStateT - dt * 2);
    }

    // 试炼场自由乱跑状态切换：随机变道、忽快忽慢、故意凑近打架或满场溜达
    const isFreeRoam = !!tr.freeRoam && !isSpecial;
    if (isFreeRoam && active) {
      this.roamTimer -= dt;
      if (this.roamTimer <= 0) {
        const roamModes = ['weave', 'brawl', 'boost', 'zigzag', 'chill'];
        this.roamMode = roamModes[Math.floor(this.rnd() * roamModes.length)];
        this.roamTimer = 2.2 + this.rnd() * 3.6;
        this.roamLat = (this.rnd() - 0.5) * 1.72;
        this.roamSpeed =
          this.roamMode === 'chill' ? 0.62 + this.rnd() * 0.22
            : this.roamMode === 'boost' ? 1.05 + this.rnd() * 0.14
              : 0.82 + this.rnd() * 0.30;
        if (this.roamMode === 'boost' && this.nitroTime <= 0 && this.rnd() < 0.7) {
          this.nitroTime = 2.2;
        }
      }
    }

    const st = this.charStats || getRacerStatProfile(null, false);
    let vmaxBase = TUNE.vmax * (isSpecial ? 1 : st.vmaxMult) * (0.8 + 0.2 * this.skill) * rubber * (isFreeRoam ? (this.roamSpeed || 1.0) : 1.0);
    if (this.isPolice && !this.policeStunned) {
      // 警察追捕时拥有无限喷气加速
      this.nitroTime = 2.5;
      vmaxBase = 86;
    }
    if (this.nitroTime > 0 && !isSpecial) { vmaxBase += 17 * st.vmaxMult; this.nitroTime -= dt; }
    if (this.smallBoost > 0) { vmaxBase += (this.smallBoostPower || 9) * (isSpecial ? 1 : st.vmaxMult); this.smallBoost -= dt; }
    if (this.padTime > 0) { vmaxBase += 12 * (isSpecial ? 1 : st.vmaxMult); this.padTime = Math.max(0, this.padTime - dt); }
    if (this.startBoost > 0) { vmaxBase += 10 * (isSpecial ? 1 : st.vmaxMult); this.startBoost = Math.max(0, this.startBoost - dt); }
    if (this.magnet > 0) { vmaxBase += 10; this.magnet -= dt; }
    if (this.explodeGraceT > 0) this.explodeGraceT = Math.max(0, this.explodeGraceT - dt);
    if (this.fireBoostT > 0) { vmaxBase += 20 * (isSpecial ? 1 : st.vmaxMult); this.fireBoostT = Math.max(0, this.fireBoostT - dt); }
    if (this.slowTime > 0) { vmaxBase *= 0.55; this.slowTime -= dt; }
    if (this.villiT > 0) {
      if (this.nitroTime > 0) {
        this.villiT = 0;
        this.villiAnchor = null;
        this.villiImmuneT = 2.0;
        this.s = Math.max(this.s, 36);
      } else {
        this.villiT = Math.max(0, this.villiT - dt);
        vmaxBase *= 0.28;
        if (!isSpecial && active && this.nitroCd <= 0 && this.villiT < 2.6) {
          this.nitroTime = 2.4;
          this.nitroCd = 8.0;
          this.villiT = 0;
          this.villiAnchor = null;
          this.villiImmuneT = 2.0;
          this.s = Math.max(this.s, 36);
        } else if (this.villiT <= 0) {
          this.villiAnchor = null;
          this.villiImmuneT = 2.0;
        }
      }
    }
    if (this.shield > 0) this.shield -= dt;
    if (this.attackCd > 0) this.attackCd = Math.max(0, this.attackCd - dt);
    if (this.attackedT > 0) this.attackedT = Math.max(0, this.attackedT - dt);
    if (this.attackT > 0) {
      this.attackT += dt;
      if (this.attackT >= 0.5 || this.spin > 0) {
        this.attackT = 0;
        this.attackDir = 0;
      }
    }

    const d = this.activeBranch ? this.branchD : this.dist;
    const s0 = activeSeg.sample(d, this.s2);

    // 寻路、追击目标、躲避与踩加速带决策
    let chaseLat = null;
    let chaseSpeedBias = 0;
    let avoidLat = null;
    let policeTargetSpeed = null;
    const effChaseAggro = isFreeRoam && this.roamMode === 'brawl' ? Math.max(prof.chaseAggro ?? 0, 0.92) : (prof.chaseAggro ?? 0);

    if (this.isPolice) {
      if (this.policeStunned) {
        policeTargetSpeed = 0;
        this.nitroTime = 0;
        this.smallBoost = 0;
        this.padTime = 0;
        this.startBoost = 0;
        this.drifting = false;
      } else if (this.policeTarget && active) {
        const tgt = this.policeTarget;
        const dp = (tgt.progress ?? 0) - (this.progress ?? this.dist);
        const tgtRelH = wrapAngle((tgt.h ?? s0.hd) - s0.hd);
        const tgtCos = Math.cos(tgtRelH);
        const tgtWrongWay = tgtCos < -0.25;
        if (this.policeChaseDir === undefined) this.policeChaseDir = 1;
        if (this.policeChaseDir === 1) {
          if (dp < -7.5 || (dp < -2.2 && tgtWrongWay)) this.policeChaseDir = -1;
        } else {
          if (dp > 5.0 || (dp > -1.0 && !tgtWrongWay)) this.policeChaseDir = 1;
        }

        const side = this.policeSide || 1;
        let prefLat = clamp(tgt.lat + side * 2.55, -hw, hw);
        if (Math.abs(prefLat - tgt.lat) < 1.5) {
          prefLat = clamp(tgt.lat - side * 2.55, -hw, hw);
        }
        chaseLat = prefLat;

        const tgtFwdS = (tgt.s ?? 0) * tgtCos;
        if (this.policeChaseDir === 1) {
          if (dp > 30) policeTargetSpeed = 115;
          else if (dp > 8) policeTargetSpeed = Math.max(tgtFwdS + 26, 86);
          else if (dp > 1.2) policeTargetSpeed = tgtFwdS + 11;
          else if (dp >= -1.2) policeTargetSpeed = clamp(tgtFwdS + dp * 3.0, -24, 86);
          else policeTargetSpeed = clamp(tgtFwdS * 0.65 + dp * 4.5, -34, -4);
          if (policeTargetSpeed < -1) this.nitroTime = 0;
        } else {
          const dirDist = -dp;
          const tgtBackS = -tgtFwdS;
          const turnErr = Math.abs(Math.PI - (this.policeTurnYaw || 0));
          if (turnErr >= 0.85) {
            policeTargetSpeed = 0;
          } else if (dirDist > 30) {
            policeTargetSpeed = -115;
          } else if (dirDist > 8) {
            policeTargetSpeed = -Math.max(tgtBackS + 26, 86);
          } else if (dirDist > 1.2) {
            policeTargetSpeed = -(tgtBackS + 11);
          } else if (dirDist >= -1.5) {
            policeTargetSpeed = -clamp(tgtBackS + dirDist * 3.0, -20, 86);
          } else {
            policeTargetSpeed = -clamp(tgtBackS * 0.5 - Math.abs(dirDist) * 2.0, 0, Math.max(0, tgtBackS - 8));
          }
        }
      }
    } else if (this.isKidneyGuard) {
      const L = tr.length;
      const wrapD = (dd) => {
        let v = ((dd % L) + L) % L;
        if (v > L * 0.5) v -= L;
        return v;
      };
      if (this.guardCooldown > 0) this.guardCooldown = Math.max(0, this.guardCooldown - dt);
      if (this.guardState === 'idle') {
        policeTargetSpeed = 0;
        chaseLat = this.guardHomeLat;
        this.policeChaseDir = 1;
        if (active && this.guardCooldown <= 0 && racers) {
          let bestTgt = null;
          let bestDist = 42;
          for (const t of racers) {
            if (t === this || t.isPolice || t.isKidneyGuard || t.finished || t.resetT > 0 || t.dungBallT > 0 || t.activeBranch) continue;
            const d3 = Math.hypot(t.x - this.x, t.y - this.y, t.z - this.z);
            if (d3 < bestDist) {
              bestDist = d3;
              bestTgt = t;
            }
          }
          if (bestTgt) {
            this.guardTarget = bestTgt;
            this.guardState = 'chasing';
            this.guardChaseT = 0;
            this.guardHitsOnTarget = 0;
            this.guardPostHitT = 0;
            this.guardSide = (bestTgt.lat >= this.lat ? -1 : 1);
          }
        }
      } else if (this.guardState === 'chasing') {
        const tgt = this.guardTarget;
        const dp = tgt ? wrapD(tgt.d - this.d) : 0;
        const homeDist = Math.abs(wrapD(this.d - this.guardHomeD));
        if ((this.guardHitsOnTarget || 0) >= 1) {
          this.guardPostHitT = Math.max(0, (this.guardPostHitT || 0) - dt);
          policeTargetSpeed = Math.max(0, this.s * 0.85);
          chaseLat = this.lat;
          if (this.guardPostHitT <= 0) {
            this.guardState = 'returning';
            this.guardTarget = null;
            this.guardCooldown = 4.8;
          }
        } else {
          this.guardChaseT = (this.guardChaseT || 0) + dt;
          const invalid = !tgt || tgt.finished || tgt.resetT > 0 || tgt.dungBallT > 0 || tgt.activeBranch;
          if (invalid || homeDist > 118 || this.guardChaseT > 5.0 || Math.abs(dp) > 62) {
            this.guardState = 'returning';
            this.guardTarget = null;
            this.guardCooldown = 3.2;
          } else {
            const tgtRelH = wrapAngle((tgt.h ?? s0.hd) - s0.hd);
            const tgtCos = Math.cos(tgtRelH);
            const tgtFwdS = (tgt.s ?? 0) * tgtCos;
            const tgtWrongWay = tgtCos < -0.25;
            if (this.policeChaseDir === undefined) this.policeChaseDir = 1;
            if (this.policeChaseDir === 1) {
              if (dp < -9.0 && tgtFwdS < 8) this.policeChaseDir = -1;
              else if (dp < -3.0 && tgtWrongWay) this.policeChaseDir = -1;
            } else {
              if (dp > 4.0 || (dp > -1.5 && !tgtWrongWay && tgtFwdS > 10)) this.policeChaseDir = 1;
            }
            const side = this.guardSide || 1;
            let prefLat = clamp(tgt.lat + side * 2.55, -hw, hw);
            if (Math.abs(prefLat - tgt.lat) < 1.5) {
              prefLat = clamp(tgt.lat - side * 2.55, -hw, hw);
            }
            chaseLat = prefLat;
            if (this.policeChaseDir === 1) {
              if (dp > 14) policeTargetSpeed = clamp(tgtFwdS + 16, 50, 66);
              else if (dp > 1.5) policeTargetSpeed = clamp(tgtFwdS + 10, 42, 64);
              else if (dp >= -2.0) policeTargetSpeed = clamp(tgtFwdS + dp * 3.0, 12, 62);
              else if (tgtFwdS > 12) policeTargetSpeed = clamp(tgtFwdS * 0.65 + dp * 0.45, 16, 48);
              else policeTargetSpeed = clamp(tgtFwdS * 0.7 + dp * 3.5, -24, 24);
            } else {
              const dirDist = -dp;
              const tgtBackS = -tgtFwdS;
              const turnErr = Math.abs(Math.PI - (this.policeTurnYaw || 0));
              if (turnErr >= 0.85) policeTargetSpeed = 0;
              else if (dirDist > 12) policeTargetSpeed = -clamp(tgtBackS + 14, 34, 54);
              else if (dirDist > 1.5) policeTargetSpeed = -clamp(tgtBackS + 8, 22, 48);
              else policeTargetSpeed = -clamp(tgtBackS + dirDist * 3.0, -14, 44);
            }
          }
        }
      } else if (this.guardState === 'returning') {
        const ddHome = wrapD(this.guardHomeD - this.d);
        const dLat = this.guardHomeLat - this.lat;
        chaseLat = this.guardHomeLat;
        if (Math.abs(ddHome) < 2.6 && Math.abs(dLat) < 2.2) {
          this.guardState = 'idle';
          this.policeChaseDir = 1;
          policeTargetSpeed = 0;
          this.s = 0;
          this.latV = 0;
        } else {
          const wantBack = ddHome < -2.2;
          this.policeChaseDir = wantBack ? -1 : 1;
          const targetYaw = wantBack ? Math.PI : 0;
          const turnErr = Math.abs(targetYaw - (this.policeTurnYaw || 0));
          if (turnErr >= 0.85) {
            policeTargetSpeed = 0;
          } else {
            const spd = clamp(Math.abs(ddHome) * 2.2, 10, 26);
            policeTargetSpeed = wantBack ? -spd : spd;
          }
        }
      }
    }

    const revChase = isSpecial && this.policeChaseDir === -1;
    const cNow = revChase ? -activeSeg.curvAhead(d - 8, 8) : activeSeg.curvAhead(d, 8);
    const look = 24 + Math.abs(this.s) * 1.45;
    const cAhead = revChase ? -activeSeg.curvAhead(d - look, look) : activeSeg.curvAhead(d, look);
    const cPeak = Math.max(Math.abs(cNow), Math.abs(cAhead));

    if (!isSpecial && racers && active && this.spin <= 0 && !isWaitingSignal) {
      if (effChaseAggro > 0.35) {
        let bestScore = -1e9;
        let prey = null;
        for (const t of racers) {
          if (t === this || t.finished || t.resetT > 0 || t.isPolice || t.isKidneyGuard) continue;
          const dp = (t.progress ?? 0) - (this.progress ?? this.dist);
          if (dp < -20 || dp > 36) continue;
          let score = 40 - Math.abs(dp);
          if (t.isPlayer) score += 16;
          if (t === this.grudgeTarget) score += 26;
          if (score > bestScore) {
            bestScore = score;
            prey = t;
          }
        }
        if (prey) {
          const dp = (prey.progress ?? 0) - (this.progress ?? this.dist);
          const rightSide = prey.lat - 2.7;
          const leftSide = prey.lat + 2.7;
          if (Math.abs(leftSide) <= hw && Math.abs(rightSide) <= hw) {
            chaseLat = Math.abs(this.lat - leftSide) < Math.abs(this.lat - rightSide) ? leftSide : rightSide;
          } else {
            chaseLat = Math.abs(leftSide) <= hw ? leftSide : rightSide;
          }
          chaseLat = clamp(chaseLat, -hw, hw);
          if (dp > 1.5 && dp < 28) chaseSpeedBias = 5.5 * effChaseAggro;
          else if (dp < -2.0 && dp > -14 && effChaseAggro > 0.8) chaseSpeedBias = -3.0;
        }
      } else if ((prof.laneAvoid ?? 0) > 0.35) {
        let nearest = null;
        let minDist = 1e9;
        for (const t of racers) {
          if (t === this || t.finished || t.resetT > 0) continue;
          const dp = Math.abs((t.progress ?? 0) - (this.progress ?? this.dist));
          const dl = Math.abs((t.lat ?? 0) - this.lat);
          if (dp < 14 && dl < 4.6) {
            const dTot = dp + dl * 2;
            if (dTot < minDist) {
              minDist = dTot;
              nearest = t;
            }
          }
        }
        if (nearest) {
          const pushDir = this.lat >= nearest.lat ? 1 : -1;
          avoidLat = clamp(nearest.lat + pushDir * 5.2, -hw, hw);
        }
      }
    }

    vmaxBase += chaseSpeedBias;

    // 贴近真实人类手感的过弯极限：必须提前收油减速过急弯，禁止开着氮气硬贴死轨高速甩过发卡弯！
    const bravado = clamp(prof.cornerBravado ?? 1.0, 0.88, 1.12);
    const A = this.isPolice ? 54 : this.isKidneyGuard ? 48 : (11.5 + 11.5 * this.skill) * bravado * clamp(st.turnMult, 0.85, 1.15);
    const vCorner = Math.sqrt(A / Math.max(cPeak, 1e-4));
    let vt = policeTargetSpeed !== null
      ? Math.sign(policeTargetSpeed) * Math.min(Math.abs(policeTargetSpeed), vCorner + 12)
      : Math.min(vmaxBase, vCorner);
    // 正在真实漂移过弯时像人类一样产生漂移降速阻力，并禁止在急弯里硬续氮气冲刺
    if (!isSpecial && this.drifting && this.microDriftT <= 0) {
      vt = Math.min(vt, vmaxBase * 0.88);
    }
    if (!isSpecial && cPeak > 0.012 && this.s > vCorner + 3.5 && this.nitroTime > 0.2) {
      this.nitroTime = Math.min(this.nitroTime, 0.2);
    }
    // 火山山顶悬崖跳台冲刺段：电脑保持高车速飞跃火山口，不提前减速刹车
    if (!isSpecial && tr.jumpGap && !this.activeBranch) {
      const idxNow = Math.floor((((this.d % tr.length) + tr.length) % tr.length) / tr.ds);
      for (let k = 0; k < 58; k += 4) {
        if (tr.jumpGap[(idxNow + k) % tr.N]) {
          vt = Math.max(vt, 74);
          break;
        }
      }
    }
    if (isWaitingSignal) {
      vt = 0;
      this.nitroTime = 0;
      this.smallBoost = 0;
      this.padTime = 0;
      this.startBoost = 0;
    } else if (signalApproaching) {
      const brakeRoom = Math.max(0, signalApproaching.dd - signalApproaching.stopOffset);
      vt = Math.min(vt, clamp(Math.sqrt(2 * 56 * brakeRoom), 0, 68));
      if (this.s > vt + 2) {
        this.nitroTime = 0;
        this.smallBoost = 0;
        this.padTime = 0;
        this.startBoost = 0;
      }
    }
    let spinning = false;
    if (this.spin > 0) { this.spin = Math.max(0, this.spin - dt); vt = this.policeStunned ? 0 : 5; spinning = true; }
    if ((this.blastTumbleT || 0) > 0) {
      this.blastTumbleT = Math.max(0, this.blastTumbleT - dt);
      if (!this.blastTumbleAng) this.blastTumbleAng = { x: 0, y: 0, z: 0 };
      const bv = this.blastTumbleVel || { x: 7, y: 3, z: 7 };
      this.blastTumbleAng.x += bv.x * dt;
      this.blastTumbleAng.y += bv.y * dt;
      this.blastTumbleAng.z += bv.z * dt;
      vt = Math.min(vt, 6);
      spinning = true;
      if (this.blastTumbleT <= 0) {
        this.blastTumbleAng.x = 0;
        this.blastTumbleAng.y = 0;
        this.blastTumbleAng.z = 0;
      }
    }
    if (!active || (!isSpecial && raceTime < this.startDelay)) vt = 0;
    if (isSpecial) {
      const diff = vt - this.s;
      const rate = this.isPolice ? 68 : 54;
      this.s += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
    } else if (!this.airborne) {
      const accelExtra = this.smallBoost > 0 ? 12 : 0;
      const accelRate = (this.nitroTime > 0 ? 34 : 20 + 4 * this.skill + accelExtra) * st.accelMult;
      const decelRate = (isWaitingSignal || signalApproaching) ? 75 : spinning ? 50 : 30 * st.brakeMult;
      if (this.s < vt) this.s += accelRate * (1 - Math.pow(this.s / Math.max(vt, 1), 2) * 0.7) * dt;
      else this.s -= Math.min(this.s - vt, decelRate * dt);
      this.s = Math.max(0, this.s);
    } else if (st.airAccel > 0 && active && !spinning) {
      const airVmax = Math.min(98, vt + st.airVmaxBonus);
      if (this.s < airVmax) this.s += st.airAccel * (1 - Math.pow(Math.max(0, this.s) / Math.max(1, airVmax), 2) * 0.7) * dt;
    }

    // 真正的大直道才放氨气，且冷却符合真实人类集气节奏，禁止全程疯狂连喷加速
    this.nitroCd -= dt;
    const nitroNeedStraight = lerp(0.0028, 0.0056, prof.nitroEager ?? 0.65);
    if (
      active &&
      !isSpecial &&
      !isWaitingSignal &&
      !signalApproaching &&
      this.nitroCd <= 0 &&
      Math.abs(activeSeg.curvAhead(d, 175)) < nitroNeedStraight &&
      cPeak < 0.0085 &&
      this.s > 34
    ) {
      this.nitroTime = 2.4;
      this.nitroCd = (10.5 + this.rnd() * 9.0) / (clamp(this.skill, 0.5, 1.35) * (0.72 + (prof.nitroEager ?? 0.65) * 0.45) * st.chargeMult);
    }

    // 小喷触发器（仅在真实出弯/落地后给一次自然小喷，禁止无线刷屏）
    if (this.smallWindow > 0) {
      this.smallWindow -= dt;
      this.smallDelay -= dt;
      if (this.smallDelay <= 0 && active && !spinning) {
        if (this.rnd() < (prof.smallBoostProb ?? 0.45) * 0.85) {
          const perfect = prof.style === 'booster' || this.rnd() < this.skill * 0.45;
          const dbl = this.nitroTime > 0;
          this.smallBoost = perfect ? 0.82 : 0.62;
          this.smallBoostPower = (perfect ? 9 : 6.5) + (dbl ? 3.5 : 0);
          this.s += perfect ? 3.8 : 2.6;
          if (dbl) this.nitroTime += 0.2;
          this.justSmallBoosted = true;
        }
        this.smallWindow = 0;
      }
    }

    // 赛车线：出入弯走内线 + 高速过弯自然外甩推头 + 踩加速带 + 追人或躲人修正
    const inside = -Math.sign(cAhead) * clamp(Math.abs(cAhead) * 42, 0, 1) * hw * 0.72;
    const latLoad = this.s * this.s * Math.abs(cNow);
    const understeerPush = !isSpecial && Math.abs(cNow) > 0.005 && this.s > 24
      ? Math.sign(cNow) * clamp((latLoad - A * 0.68) * 0.14, 0, 1) * hw * 0.58
      : 0;
    let target = isFreeRoam
      ? clamp(
        this.roamMode === 'zigzag'
          ? Math.sin(raceTime * 2.2 + this.personal * 7) * hw * 0.82
          : (this.roamLat ?? 0) * hw + inside * 0.3,
        -hw,
        hw
      )
      : clamp(inside + understeerPush + this.personal * hw * 0.76, -hw, hw);

    // 圆形管道内打破电脑死贴中线：平时在管底两侧自然散开，小概率触发乱跑爬壁或 360 度螺旋前进
    if (tr.isTube && !isSpecial && !this.policeStunned && active) {
      const segR = activeSeg.tubeRadiusAt ? activeSeg.tubeRadiusAt(activeD) : tr.tubeRadiusAt(this.d);
      if (this.activeBranch || this.pendingBranch || this.spin > 0 || this.s < 20) {
        if (this.tubeWildMode !== 'normal') {
          this.tubeWildMode = 'normal';
          this.tubeWildT = 0;
          this.tubeWildCd = 3.0 + this.rnd() * 4.0;
        }
      } else if (this.tubeWildT > 0) {
        this.tubeWildT -= dt;
        if (this.tubeWildT <= 0) {
          this.tubeWildMode = 'normal';
          this.tubeWildCd = 4.2 + this.rnd() * 5.8;
          this.tubeLaneBias = (this.rnd() - 0.5) * 1.05;
        }
      } else {
        this.tubeWildCd -= dt;
        if (this.tubeWildCd <= 0) {
          const rRoll = this.rnd();
          if (rRoll < 0.12 && segR >= 13.5 && this.s > 28) {
            // 小概率 360 度螺旋绕管前进
            this.tubeWildMode = 'spiral';
            this.tubeWildT = 3.2 + this.rnd() * 1.8;
            this.tubeSpiralDir = this.rnd() < 0.5 ? 1 : -1;
            this.tubeSpiralRate = 1.95 + this.rnd() * 0.65;
            this.tubeSpiralTheta = clamp(this.lat / Math.max(6, segR), -1.4, 1.4);
          } else if (rRoll < 0.30) {
            // 小概率乱跑蛇形爬侧壁
            this.tubeWildMode = 'wander';
            this.tubeWildT = 2.8 + this.rnd() * 2.4;
            this.tubeWanderPhase = this.rnd() * 6.28;
          } else {
            this.tubeWildCd = 3.5 + this.rnd() * 4.5;
            this.tubeLaneBias = (this.rnd() - 0.5) * 1.05;
          }
        }
      }

      if (this.tubeWildMode === 'wander') {
        const wAmp = Math.min(segR * 1.28, Math.max(hw * 1.32, 8.5));
        target = Math.sin(raceTime * 2.35 + this.tubeWanderPhase) * wAmp;
      } else if (this.tubeWildMode === 'normal') {
        const organicDrift = (this.tubeLaneBias + Math.sin(raceTime * 0.75 + this.tubeWanderPhase) * 0.32) * Math.min(hw * 0.72, segR * 0.52);
        target = clamp(target * 0.55 + organicDrift, -hw, hw);
      }
    }

    const effPadSeek = isFreeRoam && this.roamMode === 'boost' ? Math.max(prof.padSeek ?? 0, 0.9) : (prof.padSeek ?? 0);
    if (tr.boostPads && !this.isKidneyGuard && active && effPadSeek > 0.25) {
      const curBranchId = this.activeBranch ? this.activeBranch.id : null;
      const curD = this.activeBranch ? this.branchD : this.d;
      let bestPad = null;
      let bestD = 68;
      for (const bp of tr.boostPads) {
        if ((bp.branch || null) !== curBranchId) continue;
        let dd = bp.d - curD;
        if (dd < 0 && !this.activeBranch) dd += tr.length;
        if (dd > 4 && dd < bestD) {
          bestD = dd;
          bestPad = bp;
        }
      }
      if (bestPad) {
        const padTargetLat = bestPad.side ? bestPad.side * (activeSeg.halfW - 1.35) : clamp(bestPad.lat, -hw, hw);
        target = lerp(target, padTargetLat, effPadSeek);
      }
    }

    // 岔路口、超级近道、点间近道与密地寺分阶段动态路线选线（绝不允许 AI 前几圈钻最后一圈瀑布捷径逃圈！）
    if (active && !isSpecial && !isWaitingSignal && !this.activeBranch && tr.branches?.length) {
      const hasPhasedKps = !!(
        tr.keyPoints &&
        tr.keyPoints.some((k) => k.phase === 'final') &&
        tr.keyPoints.some((k) => k.phase === 'early')
      );
      const totalLaps = Math.max(1, tr.totalLaps || 3);
      const aiLapNow = Math.max(1, (this.lapsDone || 0) + 1);
      const aiOnFinalRoute = hasPhasedKps && totalLaps >= 2 && aiLapNow >= totalLaps;

      if (this.pendingBranch && this.pendingBranch.type === 'super' && this.pendingBranch.entryClosed) {
        this.pendingBranch = null;
      }
      if (this.pendingBranch && this.pendingBranch.id === 'branch_waterfall_core' && hasPhasedKps && !aiOnFinalRoute) {
        this.pendingBranch = null;
      }
      if (!this.pendingBranch && this.branchCheckCd <= 0) {
        for (const br of tr.branches) {
          if (br.type === 'super' && br.entryClosed) continue;
          const isWfCore = br.id === 'branch_waterfall_core';
          if (isWfCore && hasPhasedKps && !aiOnFinalRoute) continue;
          if (aiOnFinalRoute && !isWfCore) continue;
          const dd = ((br.splitD - this.d) % tr.length + tr.length) % tr.length;
          const maxLook = isWfCore && aiOnFinalRoute ? 128 : 68;
          if (dd >= 6 && dd <= maxLook) {
            const prob = isWfCore && aiOnFinalRoute
              ? 1.0
              : br.type === 'super'
                ? 0.85
                : br.type === 'shortcut'
                  ? ((this.skill >= 0.9 || prof.style === 'booster') ? 0.28 : 0.08)
                  : 0.45;
            if (this.rnd() < prob) {
              this.pendingBranch = br;
            } else {
              this.branchCheckCd = 4.2;
            }
            break;
          }
        }
      }
      if (this.pendingBranch) {
        const br = this.pendingBranch;
        const dd = ((br.splitD - this.d) % tr.length + tr.length) % tr.length;
        const maxKeep = br.id === 'branch_waterfall_core' ? 140 : 75;
        if ((br.type === 'super' && br.entryClosed) || (dd > maxKeep && dd < tr.length - 18)) {
          this.pendingBranch = null;
        } else {
          target = tr.isTube ? br.splitSide * Math.min(hw * 0.65, 11.0) : br.splitSide * (hw * 0.94);
        }
      }
    }

    // 部分AI看到前方没在冷却的大肚皮牛牛时，有一定几率贴过去准备挥手踹一脚捡道具
    let cowSeekLat = null;
    if (!isSpecial && !this.policeStunned && active && this.spin <= 0 && !isWaitingSignal && tr.balloonCows && tr.balloonCows.length) {
      let nearestCow = null;
      let nearestDd = 66;
      for (const cow of tr.balloonCows) {
        let dd = cow.d - this.d;
        if (dd < 0) dd += tr.length;
        if (dd > 1 && dd < nearestDd) {
          nearestDd = dd;
          nearestCow = cow;
        }
      }
      if (nearestCow) {
        if (this.cowDecisionIdx !== nearestCow.idx) {
          this.cowDecisionIdx = nearestCow.idx;
          if (nearestCow.hitCd > 0) {
            this.cowDecisionWant = false;
          } else {
            const itemNeed = (this.items?.length ?? 0) === 0 ? 1.25 : (this.items?.length ?? 0) === 1 ? 0.85 : 0.35;
            const freeBoost = isFreeRoam && (this.roamMode === 'brawl' || this.roamMode === 'chill') ? 0.2 : 0;
            const prob = clamp((this.cowKickRate ?? 0.3) * itemNeed + freeBoost, 0.08, 0.85);
            this.cowDecisionWant = this.rnd() < prob;
          }
        }
        if (this.cowDecisionWant && nearestCow.hitCd <= 0 && nearestDd < 58) {
          cowSeekLat = nearestCow.side * hw;
        }
      } else {
        this.cowDecisionIdx = -1;
        this.cowDecisionWant = false;
      }
    }

    let obAvoidLat = null;
    if (!isSpecial && !this.policeStunned && active && this.spin <= 0 && !isWaitingSignal) {
      let bestObLat = null;
      let bestDd = 44;
      if (tr.obstacles && tr.obstacles.length) {
        for (const ob of tr.obstacles) {
          if (ob.state !== 'active') continue;
          if (ob.kind === 'coneBlue' || ob.kind === 'speedBump') continue;
          if ((ob.kind === 'icePillar' || ob.kind === 'oldPoop') && this.s >= 38 && this.nitroTime > 0) continue;
          let dd = ob.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - ob.lat) < 3.4) {
            bestDd = dd;
            bestObLat = ob.lat;
          }
        }
      }
      const shouldDodgeHaz = (key, chance) => {
        if (!this._hazMissMap) this._hazMissMap = new Map();
        const rec = this._hazMissMap.get(key);
        if (rec && raceTime - rec.t < 5.5) return rec.dodge;
        const dodge = this.rnd() < chance;
        this._hazMissMap.set(key, { dodge, t: raceTime });
        if (this._hazMissMap.size > 48) {
          for (const [k, v] of this._hazMissMap) {
            if (raceTime - v.t > 6.5) this._hazMissMap.delete(k);
          }
        }
        return dodge;
      };
      if (tr.explosives && tr.explosives.length) {
        for (let ei = 0; ei < tr.explosives.length; ei++) {
          const ex = tr.explosives[ei];
          if (!ex.active) continue;
          let dd = ex.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < Math.min(bestDd, 23) && Math.abs(this.lat - ex.lat) < 3.5) {
            if (!shouldDodgeHaz(`ex_${ei}`, 0.36 + 0.16 * this.skill)) continue;
            bestDd = dd;
            bestObLat = ex.lat;
          }
        }
      }
      if (tr.acidPools && tr.acidPools.length) {
        for (const ap of tr.acidPools) {
          let dd = ap.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - ap.lat) < ap.r + 1.8) {
            bestDd = dd;
            bestObLat = ap.lat;
          }
        }
      }
      if (tr.pustules && tr.pustules.length) {
        for (const pu of tr.pustules) {
          if (!pu.active) continue;
          let dd = pu.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - pu.lat) < pu.r + 1.8) {
            bestDd = dd;
            bestObLat = pu.lat;
          }
        }
      }
      if (tr.villiPatches && tr.villiPatches.length && this.nitroTime <= 0) {
        for (const vp of tr.villiPatches) {
          let dd = vp.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - vp.lat) < vp.r + 2.0) {
            bestDd = dd;
            bestObLat = vp.lat;
          }
        }
      }
      let avoidSpread = 4.8;
      if (tr.dungBalls && tr.dungBalls.length) {
        for (const db of tr.dungBalls) {
          let dd = db.d - this.d;
          if (dd < 0) dd += tr.length;
          const ballLat = (db.theta || 0) * tr.tubeRadiusAt(db.d);
          if (dd > 2 && dd < 68 && Math.abs(this.lat - ballLat) < db.radius + 3.2) {
            bestDd = Math.min(bestDd, dd);
            bestObLat = ballLat;
            avoidSpread = Math.max(avoidSpread, db.radius + 3.8);
          }
        }
      }
      if (tr.bileJets && tr.bileJets.length) {
        for (const bj of tr.bileJets) {
          if (!bj.spurtActive) continue;
          let dd = bj.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - bj.avoidLat) < 4.0) {
            bestDd = dd;
            bestObLat = bj.avoidLat;
            avoidSpread = Math.max(avoidSpread, 5.2);
          }
        }
      }
      if (tr.poopFalls && tr.poopFalls.length && this.tubeWildMode !== 'wander') {
        for (const wf of tr.poopFalls) {
          let dd = wf.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 2 && dd < 58 && Math.abs(this.lat - wf.lat) < wf.hitR + 2.4) {
            bestDd = Math.min(bestDd, dd);
            bestObLat = wf.lat;
            avoidSpread = Math.max(avoidSpread, wf.hitR + 3.2);
          }
        }
      }
      if (tr.ascarisBabies && tr.ascarisBabies.length) {
        const curBranchId = this.activeBranch ? this.activeBranch.id : null;
        for (const wb of tr.ascarisBabies) {
          if (wb.state !== 'roaming') continue;
          if ((wb.branch || null) !== curBranchId) continue;
          let dd = wb.d - activeD;
          if (dd < 0 && !this.activeBranch) dd += activeSeg.length;
          if (dd > 2 && dd < bestDd && Math.abs(this.lat - wb.lat) < 3.6) {
            bestDd = dd;
            bestObLat = wb.lat;
          }
        }
      }
      if (tr.tankerTrucks && tr.tankerTrucks.length && this.fireBoostT <= 0) {
        for (let ti = 0; ti < tr.tankerTrucks.length; ti++) {
          const tk = tr.tankerTrucks[ti];
          if (tk.state === 'respawning') continue;
          let dd = tk.d - this.d;
          if (dd < 0) dd += tr.length;
          if (dd > 3 && dd < 30 && Math.abs(this.lat - tk.lat) < 4.5) {
            if (!shouldDodgeHaz(`tk_${ti}`, 0.34 + 0.18 * this.skill)) continue;
            bestDd = Math.min(bestDd, dd);
            bestObLat = tk.lat;
            avoidSpread = Math.max(avoidSpread, 5.2);
          }
        }
      }
      if (tr.puffballBombers && tr.puffballBombers.length && this.fireBoostT <= 0) {
        for (let pi = 0; pi < tr.puffballBombers.length; pi++) {
          const pb = tr.puffballBombers[pi];
          if (pb.state !== 'charging') continue;
          const distSq = (pb.x - this.x) ** 2 + (pb.z - this.z) ** 2;
          if (distSq < 15 * 15) {
            if (!shouldDodgeHaz(`pb_${pi}`, 0.30 + 0.15 * this.skill)) continue;
            const pLat = pb.lat ?? 0;
            bestObLat = pLat;
            avoidSpread = Math.max(avoidSpread, 4.8);
          }
        }
      }
      if (tr.volcanoEruption?.active && tr.volcanoEruption.fireballs) {
        for (let fi = 0; fi < tr.volcanoEruption.fireballs.length; fi++) {
          const fb = tr.volcanoEruption.fireballs[fi];
          if (!fb.active) continue;
          const distSq = (fb.tx - this.x) ** 2 + (fb.tz - this.z) ** 2;
          if (distSq < 13 * 13 && Math.abs(fb.ty - this.y) < 12) {
            if (!shouldDodgeHaz(`fb_${fi}_${Math.round(fb.tx)}`, 0.32 + 0.12 * this.skill)) continue;
            const fbLat = tr.project ? tr.project(fb.tx, fb.ty, fb.tz, this.hint, _aiProj).horizLat : 0;
            bestObLat = fbLat;
            avoidSpread = Math.max(avoidSpread, 6.0);
          }
        }
      }
      if (bestObLat !== null) {
        const pushDir = this.lat >= bestObLat
          ? (bestObLat + avoidSpread <= hw ? 1 : -1)
          : (bestObLat - avoidSpread >= -hw ? -1 : 1);
        obAvoidLat = clamp(bestObLat + pushDir * avoidSpread, -hw, hw);
      }
    }

    // 路遇穿行小动物或蛔虫宝宝：爱打架的电脑车手有概率顺手挥手拍飞
    if (!isSpecial && !this.policeStunned && active && this.attackCd <= 0 && this.attackT <= 0 && this.spin <= 0) {
      if (tr.animals && tr.animals.length) {
        for (const a of tr.animals) {
          if (a.state !== 'roaming') continue;
          const distSq = (a.x - this.x) ** 2 + (a.z - this.z) ** 2;
          if (distSq < 7.5 * 7.5 && Math.abs(a.y - this.y) < 2.2) {
            if (this.rnd() < (prof.style === 'kicker' ? 0.55 : 0.25)) {
              this.startAttack(a.lat >= this.lat ? 1 : -1);
            }
            break;
          }
        }
      } else if (tr.ascarisBabies && tr.ascarisBabies.length) {
        for (const wb of tr.ascarisBabies) {
          if (wb.state !== 'roaming') continue;
          const distSq = (wb.x - this.x) ** 2 + (wb.z - this.z) ** 2;
          if (distSq < 7.8 * 7.8 && Math.abs(wb.y - this.y) < 2.8) {
            if (this.rnd() < (prof.style === 'kicker' ? 0.60 : 0.28)) {
              this.startAttack(wb.lat >= this.lat ? 1 : -1);
            }
            break;
          }
        }
      }
    }

    const turnSafe = clamp(1 - Math.abs(cAhead) * 26, 0.28, 1);
    if (this.redWaitingTl) {
      target = this.redStopLat;
    } else if (this.railWaiting) {
      target = this.railStopLat;
    } else if (isRefuelWaiting && this.aiRefuelStation) {
      target = this.aiRefuelStation.refuelLat;
    } else if (signalApproaching) {
      target = signalApproaching.laneLat;
    } else if (cowSeekLat !== null) {
      target = lerp(target, cowSeekLat, 0.88 * Math.max(0.55, turnSafe));
    } else if (chaseLat !== null) {
      target = lerp(target, chaseLat, isSpecial ? 1.0 : effChaseAggro * turnSafe);
    } else if (avoidLat !== null) {
      target = lerp(target, avoidLat, prof.laneAvoid * turnSafe);
    }
    if (obAvoidLat !== null && !isWaitingSignal && !signalApproaching) {
      const avoidW = clamp((0.55 + 0.45 * this.skill) * Math.max(0.5, turnSafe), 0.35, 0.96);
      target = lerp(target, obAvoidLat, avoidW);
    }

    const latGain = (isWaitingSignal ? 6.0 : this.isPolice ? 4.4 : this.isKidneyGuard ? 4.0 : (tr.isTube && this.tubeWildMode === 'wander') ? 3.5 : prof.style === 'kicker' || (isFreeRoam && this.roamMode === 'zigzag') ? 3.2 : prof.style === 'tricky' ? 2.8 : 2.2) * (isSpecial ? 1 : clamp(st.turnMult, 0.78, 1.3));
    const accLat = clamp((target - this.lat) * latGain - this.latV * 2.4, -18, 18);
    this.latV += accLat * dt;
    let extraLatStep = 0;
    let extraPushStep = 0;
    if (this.blastLatV || this.blastPushV) {
      extraLatStep = this.blastLatV * dt;
      extraPushStep = this.blastPushV * dt;
      const bDecay = Math.exp(-(this.airborne ? 0.65 : 6.0) * dt);
      this.blastLatV *= bDecay;
      this.blastPushV *= bDecay;
      if (Math.abs(this.blastLatV) < 0.1 && Math.abs(this.blastPushV) < 0.1) {
        this.blastLatV = 0;
        this.blastPushV = 0;
      }
    }
    this.lat += this.latV * dt + extraLatStep;
    const edge = (tr.isTube && this.tubeWildMode === 'wander')
      ? Math.max(hw, (activeSeg.tubeRadiusAt ? activeSeg.tubeRadiusAt(activeD) : tr.tubeRadiusAt(this.d)) * 1.42)
      : (this.attackedT > 0 ? activeSeg.halfW - 1.1 : hw);
    if (Math.abs(this.lat) > edge) {
      this.lat = Math.sign(this.lat) * edge;
      this.latV *= -0.3;
      this.blastLatV *= -0.35;
      if (this.attackedT > 0) this.wallHit = true;
    }

    const stepD = this.s * dt + this.pushD + extraPushStep;
    this.pushD = 0;
    let s;
    let gy;
    if (this.activeBranch) {
      const br = this.activeBranch;
      this.branchD += stepD;
      this.dist += stepD * (br.spanD / Math.max(1, br.length));
      s = br.sample(this.branchD, this.s2);
      const off = br.surfaceOffset(s, this.lat, this.s2Off || (this.s2Off = {}));
      this.branchD = s.d;
      this.branchHint = s.i;
      this.x = off.x;
      this.z = off.z;
      gy = off.surfY;
      this.d = br.mainDAtBranchD(s.d);
      const mp = tr.project(this.x, gy, this.z, this.hint, _aiProj);
      this.hint = mp.i;
      if (this.branchD >= br.length - 1.5) {
        const exitP = tr.project(this.x, gy, this.z, -1, _aiProj);
        this.activeBranch = null;
        this.branchD = 0;
        this.branchHint = -1;
        this.branchCheckCd = 3.0;
        this.d = exitP.d;
        this.hint = exitP.i;
        if (tr.isTube) {
          const mainR = tr.tubeRadiusAt(exitP);
          this.lat = clamp(exitP.lat, -(mainR * 0.88), mainR * 0.88);
        } else {
          this.lat = clamp(exitP.horizLat, -(tr.halfW - 2.2), tr.halfW - 2.2);
        }
      }
    } else {
      this.dist += stepD;
      s = tr.sample(this.dist, this.s2);
      if (tr.isTube && this.tubeWildMode === 'spiral') {
        const curR = tr.tubeRadiusAt(s.d);
        if (this.tubeWildT < 0.85) {
          // 螺旋尾声顺滑回落到底部弧段
          this.tubeSpiralTheta = wrapAngle(this.tubeSpiralTheta + wrapAngle(0 - this.tubeSpiralTheta) * Math.min(1, dt * 4.2));
        } else {
          this.tubeSpiralTheta = wrapAngle(this.tubeSpiralTheta + this.tubeSpiralDir * this.tubeSpiralRate * dt);
        }
        tr.tubeBasis(s.d, this.tubeSpiralTheta, _aiTubeB);
        this.d = s.d;
        this.hint = s.i;
        this.x = _aiTubeB.surfX;
        this.z = _aiTubeB.surfZ;
        gy = _aiTubeB.surfY;
        this.lat = clamp(this.tubeSpiralTheta * curR, -curR * 0.88, curR * 0.88);
        this.latV = this.tubeSpiralDir * this.tubeSpiralRate * curR;
      } else {
        const off = tr.surfaceOffset(s, this.lat, this.s2Off || (this.s2Off = {}));
        this.d = s.d;
        this.hint = s.i;
        this.x = off.x;
        this.z = off.z;
        gy = off.surfY;
        if (tr.isTube) {
          this.tubeSpiralTheta = wrapAngle(this.lat / Math.max(5, tr.tubeRadiusAt(s.d)));
        }
      }
      if (this.pendingBranch) {
        const br = this.pendingBranch;
        if (br.type === 'super' && br.entryClosed) {
          this.pendingBranch = null;
        } else {
          const bp = br.project(this.x, gy, this.z, -1, _aiProj);
          if (tr.isTube) {
            const brR = br.tubeRadiusAt(bp);
            if (bp.d >= 2 && bp.d < 44 && bp.radial < brR + 2.5 && Math.abs(bp.y - gy) < 7.5) {
              this.activeBranch = br;
              this.branchD = bp.d;
              this.branchHint = bp.i;
              this.lat = clamp(bp.lat, -(brR * 0.88), brR * 0.88);
              this.pendingBranch = null;
              s = bp;
            }
          } else if (
            bp.d >= 1 &&
            bp.d < (br.id === 'branch_waterfall_core' ? 46 : 36) &&
            Math.abs(bp.horizLat) < br.halfW + (br.id === 'branch_waterfall_core' ? 3.5 : 1.5) &&
            Math.abs(bp.y - gy) < (br.id === 'branch_waterfall_core' ? 6.0 : 4.0)
          ) {
            this.activeBranch = br;
            this.branchD = bp.d;
            this.branchHint = bp.i;
            this.lat = clamp(bp.horizLat, -(br.halfW - 1.8), br.halfW - 1.8);
            this.pendingBranch = null;
            s = bp;
          }
        }
      }
    }

    // 加速带判定（含靠边斜坡/围栏加速带及支路加速带）
    this.sideSlopeY = 0;
    this.sideSlopeRoll = 0;
    if (tr.boostPads && !this.isKidneyGuard && !this.airborne) {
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
            if (this.padTime < 0.6) this.s = Math.min(this.s + 6 * (this.isPolice ? 1 : st.accelMult), 72 * (this.isPolice ? 1 : st.vmaxMult));
            this.padTime = 1.1;
          }
        } else if (Math.abs(this.lat - bp.lat) < bp.halfW + 0.6) {
          if (this.padTime < 0.6) this.s = Math.min(this.s + 6 * (this.isPolice ? 1 : st.accelMult), 72 * (this.isPolice ? 1 : st.vmaxMult));
          this.padTime = 1.1;
        }
      }
    }

    // 弹簧台判定（大蘑菇 / 弹簧：高跳 + 等效小喷）
    if (tr.springPads && !this.isKidneyGuard && !this.airborne && this.springCd <= 0 && active) {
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
          this.drifting = false;
          this.wasDrifting = false;
          this.smallBoost = Math.max(this.smallBoost, 0.85);
          this.smallBoostPower = Math.max(this.smallBoostPower, 9.5);
          this.s = Math.max(this.s, 18) + 4.5;
          this.justSpringJumped = pad.style;
          break;
        }
      }
    }

    // 腾空（支持部分失重区低重力滑翔与坡顶轻身起跳）
    const wasAir = this.airborne;
    const gravScale = tr.gravityScaleAt ? tr.gravityScaleAt(this.d) : 1;
    const effGravity = TUNE.gravity * gravScale;
    if (this.airborne) {
      this.vy -= effGravity * (this.isPolice ? 1 : st.gravityMult) * dt;
      if (!this.isPolice && st.glideMaxFall > 0 && active && this.vy < -st.glideMaxFall) {
        this.vy = damp(this.vy, -st.glideMaxFall, 6, dt);
      }
      this.y += this.vy * dt;
      if (tr.isTube) {
        const segR = activeSeg.tubeRadiusAt ? activeSeg.tubeRadiusAt(s) : tr.tubeRadiusAt(s);
        const maxAiY = s.y + segR * 1.75;
        if (this.y > maxAiY) {
          this.y = maxAiY;
          this.vy = Math.min(this.vy, 0);
        }
      }
      this.airTime += dt;
      if (this.y <= gy) {
        this.y = gy;
        this.airborne = false;
        this.vy = 0;
        this.vyGround = 0;
        if (this.airTime > 0.25 && (prof.smallBoostProb ?? 0) > 0.3) {
          this.smallWindow = 0.45;
          this.smallDelay = prof.style === 'booster' ? 0.04 + this.rnd() * 0.07 : 0.14 + this.rnd() * 0.2;
        }
        this.airTime = 0;
      }
    } else if (this.s > 18 && this.s * this.s * -(activeSeg.vcurv[s.i] || 0) > Math.max(8, effGravity)) {
      this.airborne = true;
      this.airTime = 0;
      this.vy = (activeSeg.sslope[s.i] || 0) * this.s;
      this.y = gy + this.vy * dt;
    } else {
      this.y = gy;
    }
    void wasAir;

    // 视觉漂移与小喷爱好者直线微漂（大幅降低直道无脑刷小喷频率，避免全程加速）
    if ((prof.straightMicroDrift ?? 0) > 0) {
      this.microDriftCd -= dt;
      if (
        active &&
        this.microDriftCd <= 0 &&
        this.microDriftT <= 0 &&
        !this.drifting &&
        !this.airborne &&
        !spinning &&
        this.s > 28 &&
        Math.abs(cAhead) < 0.0045 &&
        this.smallBoost <= 0 &&
        this.smallWindow <= 0
      ) {
        if (this.rnd() < prof.straightMicroDrift * 0.55) {
          this.microDriftT = 0.28 + this.rnd() * 0.12;
          this.microDriftDir = this.lat >= 0 ? -1 : 1;
        }
        this.microDriftCd = 4.5 + this.rnd() * 4.2;
      }
    }
    let microActive = false;
    if (this.microDriftT > 0) {
      this.microDriftT = Math.max(0, this.microDriftT - dt);
      microActive = this.microDriftT > 0 && !this.airborne && !spinning && this.s > 20;
    }

    const isWacky = !!this.model?.userData?.wacky;
    const driftThresh = lerp(0.015, 0.0068, prof.driftEager ?? 0.5);
    const wantDrift = !isWaitingSignal && !this.policeStunned && !this.isKidneyGuard && ((Math.abs(cNow) > driftThresh && Math.abs(this.s) > 23) || microActive) && !this.airborne && !spinning;
    if (wantDrift) {
      this.driftTime += dt;
    } else if (this.wasDrifting && this.driftTime > 0.30 && (prof.smallBoostProb ?? 0) > 0.25) {
      this.smallWindow = 0.45;
      this.smallDelay = prof.style === 'booster' ? 0.06 + this.rnd() * 0.08 : 0.16 + this.rnd() * 0.22;
      this.driftTime = 0;
    } else if (!wantDrift) {
      this.driftTime = 0;
    }
    this.wasDrifting = wantDrift;

    this.drifting = wantDrift;
    this.driftDir = microActive ? this.microDriftDir : Math.sign(cNow);
    const maxYaw = isWacky ? 0.14 : 0.62;
    const yawAmt = microActive ? (isWacky ? 0.10 : 0.34) * this.microDriftDir : Math.sign(cNow) * Math.min(maxYaw, Math.abs(cNow) * (isWacky ? 8 : 22));
    const yawT = wantDrift ? yawAmt : 0;
    this.yawOff = damp(this.yawOff, yawT, 6, dt);
    if (isSpecial) {
      const targetTurnYaw = this.policeChaseDir === -1 ? Math.PI : 0;
      this.policeTurnYaw = damp(this.policeTurnYaw || 0, targetTurnYaw, 7.5, dt);
    } else {
      this.policeTurnYaw = 0;
    }
    const turnYaw = this.policeTurnYaw || 0;
    const turnedAround = turnYaw > Math.PI * 0.5;
    const latHead = turnedAround
      ? (this.s < -2 ? Math.atan2(this.latV, Math.abs(this.s)) : 0)
      : (this.s > 2 ? -Math.atan2(this.latV, this.s) : 0);
    this.h = s.hd + turnYaw + latHead + this.yawOff;
    if (spinning) this.spinAng = (this.spinAng || 0) + 10 * dt;
    else this.spinAng = 0;
    this.slope = activeSeg.slope[s.i];
    this.bank = s.bank;
    this.trackHd = s.hd;
    this.curvNow = cNow;
  }

  syncModel(dt, opts = {}) {
    const m = this.model;
    const u = m.userData;
    const inTrainFlight = this.trainAirT > 0 || this.dungBallT > 0;
    const rel = this.h - this.trackHd;
    const tr = this.track;
    const tubeSeg = this.activeBranch || tr;
    const tubeD = this.activeBranch ? this.branchD : this.d;
    const tubeTheta = tr.isTube ? clamp(this.lat / tubeSeg.tubeRadiusAt(tubeD), -2.4, 2.4) : 0;
    let pitchT;
    let rollT;
    if (this.onMountain && tr.mountainSurfaceAt) {
      const ms = tr.mountainSurfaceAt(this.x, this.z);
      const sinH = Math.sin(this.h), cosH = Math.cos(this.h);
      const slopeAlong = ms.gx * sinH + ms.gz * cosH;
      const slopeRight = -ms.gx * cosH + ms.gz * sinH;
      pitchT = this.airborne ? clamp(-this.vy * 0.012, -0.3, 0.3) : -Math.atan(slopeAlong);
      rollT = this.airborne ? 0 : -Math.atan(slopeRight);
    } else {
      pitchT = this.airborne ? clamp(-this.vy * 0.012, -0.3, 0.3) : -Math.atan(this.slope * Math.cos(rel)) + tubeTheta * Math.sin(rel);
      const bankAlong = this.bank * Math.cos(rel);
      const slopeRoll = this.airborne ? 0 : (this.sideSlopeRoll || 0) * Math.cos(rel);
      rollT = -bankAlong - tubeTheta * Math.cos(rel) + slopeRoll;
    }
    this.pitchVis = damp(this.pitchVis || 0, pitchT, 10, dt);
    this.rollVis = damp(this.rollVis || 0, rollT, 12, dt);
    const stunnedPolice = !!(this.isPolice && this.policeStunned);
    const knockedGuard = !!(this.isKidneyGuard && this.guardKnocked);
    const stunT = this.policeStunTimer || 0;
    const fleeDir = this.policeFleeDir || (this.lat >= 0 ? 1 : -1);
    const inBlastTumble = (this.blastTumbleT || 0) > 0 && !inTrainFlight;
    if (inTrainFlight) {
      m.position.set(this.x, this.y, this.z);
      m.rotation.set(this.trainTumble.x, this.h + this.trainTumble.y, this.trainTumble.z, 'YXZ');
    } else if (inBlastTumble) {
      const fade = clamp(this.blastTumbleT / Math.min(0.42, this.blastTumbleMax || 1), 0, 1);
      const ang = this.blastTumbleAng || { x: 0, y: 0, z: 0 };
      const lift = this.airborne ? 0 : Math.sin(fade * Math.PI) * 0.55;
      m.position.set(this.x, this.y + lift, this.z);
      m.rotation.set(
        this.pitchVis * (1 - fade) + ang.x * fade,
        this.h + ang.y * fade,
        this.rollVis * (1 - fade) + ang.z * fade,
        'YXZ'
      );
    } else if (stunnedPolice) {
      if (stunT < 1.65) {
        const k = clamp(stunT / 0.25, 0, 1);
        m.position.set(this.x, this.y + k * 0.36, this.z);
        m.rotation.set(this.pitchVis * (1 - k), this.h, fleeDir * 1.48 * k, 'YXZ');
      } else {
        const up = clamp((stunT - 1.65) / 0.32, 0, 1);
        const hop = Math.abs(Math.sin(stunT * 16)) * 0.22 * up;
        m.position.set(this.x, this.y + (1 - up) * 0.36 + hop, this.z);
        m.rotation.set(0, this.h, fleeDir * 1.48 * (1 - up), 'YXZ');
      }
    } else if (knockedGuard) {
      const isGettingUp = this.guardState === 'gettingUp';
      let fallFactor = 1;
      let wobble = 0;
      if (!isGettingUp) {
        fallFactor = clamp((this.guardKnockT || 0) / 0.26, 0, 1);
      } else {
        const up = clamp((this.guardGetupT || 0) / 0.95, 0, 1);
        const ease = up * up * (3 - 2 * up);
        fallFactor = 1 - ease;
        wobble = Math.sin(up * Math.PI * 3) * 0.12 * (1 - up);
      }
      const fallAngle = (this.guardFallDir || 1) * 1.45 * fallFactor + wobble;
      const lift = 0.42 * fallFactor;
      if (tr.isTube) {
        const curTheta = wrapAngle(this.lat / Math.max(5, tubeSeg.tubeRadiusAt(tubeD)));
        tubeSeg.tubeBasis(tubeD, curTheta, _aiTubeB);
        _aiUp.set(_aiTubeB.Nx, _aiTubeB.Ny, _aiTubeB.Nz);
        const relHeading = wrapAngle(this.h - this.trackHd);
        const cH = Math.cos(relHeading), sH = Math.sin(relHeading);
        _aiFwd.set(
          cH * _aiTubeB.Tx + sH * _aiTubeB.Lx,
          cH * _aiTubeB.Ty + sH * _aiTubeB.Ly,
          cH * _aiTubeB.Tz + sH * _aiTubeB.Lz,
        ).normalize();
        _aiLeft.crossVectors(_aiUp, _aiFwd).normalize();
        _aiFwd.crossVectors(_aiLeft, _aiUp).normalize();
        _aiM4.makeBasis(_aiLeft, _aiUp, _aiFwd);
        m.quaternion.setFromRotationMatrix(_aiM4);
        _aiQSpin.setFromAxisAngle(_aiAxisZ, fallAngle);
        m.quaternion.multiply(_aiQSpin);
        m.position.set(
          this.x + _aiTubeB.Nx * lift,
          this.y + _aiTubeB.Ny * lift,
          this.z + _aiTubeB.Nz * lift,
        );
      } else {
        m.position.set(this.x, this.y + lift, this.z);
        m.rotation.set(this.pitchVis * (1 - fallFactor), this.h, fallAngle, 'YXZ');
      }
    } else if (tr.isTube && !this.airborne) {
      const joltEnv = this.bumpJoltT > 0 ? clamp(this.bumpJoltT / 0.40, 0, 1) : 0;
      const joltT = performance.now() * 0.001;
      const joltPitch = joltEnv > 0 ? Math.sin(joltT * 42) * 0.12 * joltEnv : 0;
      const joltRoll = joltEnv > 0 ? Math.sin(joltT * 58) * 0.14 * joltEnv : 0;
      const curTheta = this.tubeWildMode === 'spiral' && !this.activeBranch
        ? (this.tubeSpiralTheta || 0)
        : wrapAngle(this.lat / Math.max(5, tubeSeg.tubeRadiusAt(tubeD)));
      tubeSeg.tubeBasis(tubeD, curTheta, _aiTubeB);
      _aiUp.set(_aiTubeB.Nx, _aiTubeB.Ny, _aiTubeB.Nz);
      const relHeading = wrapAngle((this.h - this.trackHd) + (this.spinAng || 0));
      const cH = Math.cos(relHeading), sH = Math.sin(relHeading);
      _aiFwd.set(
        cH * _aiTubeB.Tx + sH * _aiTubeB.Lx,
        cH * _aiTubeB.Ty + sH * _aiTubeB.Ly,
        cH * _aiTubeB.Tz + sH * _aiTubeB.Lz,
      ).normalize();
      _aiLeft.crossVectors(_aiUp, _aiFwd).normalize();
      _aiFwd.crossVectors(_aiLeft, _aiUp).normalize();
      _aiM4.makeBasis(_aiLeft, _aiUp, _aiFwd);
      m.quaternion.setFromRotationMatrix(_aiM4);
      if (joltEnv > 0) {
        _aiQSpin.setFromAxisAngle(_aiAxisX, joltPitch);
        m.quaternion.multiply(_aiQSpin);
        _aiQSpin.setFromAxisAngle(_aiAxisZ, joltRoll);
        m.quaternion.multiply(_aiQSpin);
      }
      const joltLift = joltEnv > 0 ? Math.abs(Math.sin(joltT * 48)) * 0.34 * joltEnv : 0;
      m.position.set(
        this.x + _aiTubeB.Nx * joltLift,
        this.y + _aiTubeB.Ny * joltLift,
        this.z + _aiTubeB.Nz * joltLift,
      );
      void _aiAxisY;
    } else {
      const joltEnv = this.bumpJoltT > 0 ? clamp(this.bumpJoltT / 0.40, 0, 1) : 0;
      const joltT = performance.now() * 0.001;
      const joltY = joltEnv > 0 ? Math.abs(Math.sin(joltT * 48)) * 0.34 * joltEnv : 0;
      const joltPitch = joltEnv > 0 ? Math.sin(joltT * 42) * 0.12 * joltEnv : 0;
      const joltRoll = joltEnv > 0 ? Math.sin(joltT * 58) * 0.14 * joltEnv : 0;
      m.position.set(this.x, this.y + (this.airborne ? 0 : (this.sideSlopeY || 0)) + joltY, this.z);
      m.rotation.set(this.pitchVis + joltPitch, this.h + (this.spinAng || 0), this.rollVis + joltRoll, 'YXZ');
    }

    const leanTarget = clamp((this.curvNow || 0) * 18, -0.8, 0.8);
    this.leanVis = damp(this.leanVis || 0, leanTarget, 8, dt);
    const lean = clamp(this.leanVis * 0.3, -0.25, 0.25);
    if (!u.wacky) {
      u.root.rotation.z = damp(u.root.rotation.z, inTrainFlight ? 0 : lean, 8, dt);
    } else {
      u.root.rotation.set(0, 0, 0);
    }
    if (u.wacky) {
      let act = '待机';
      if (inTrainFlight || inBlastTumble) act = '失控';
      else if (opts.isCountdown && !this.isKidneyGuard) act = '行走';
      else if (stunnedPolice) act = stunT < 1.65 ? '眩晕' : '待机';
      else if (knockedGuard) act = this.guardState === 'gettingUp' ? '待机' : '眩晕';
      else if (this.spinAng > 0) act = '失控';
      else if (this.finished) act = '庆祝';
      else if (this.resetT > 0) act = '复活';
      else if (this.attackT > 0) act = this.attackDir > 0 ? '左攻击' : '右攻击';
      else if (this.flyHeight > 0) act = '滞空';
      else if (this.nitroTime > 0 && (this.smallBoost > 0 || Math.abs(this.s) > 28)) act = '中加速';
      else if (this.nitroTime > 0) act = '大加速';
      else if (this.smallBoost > 0.75) act = '中加速';
      else if (this.smallBoost > 0 || this.padTime > 0 || this.startBoost > 0) act = '小加速';
      else if (this.drifting || Math.abs(this.leanVis) > 0.22) act = this.leanVis >= 0 ? '左拐' : '右拐';
      else if (Math.abs(this.s) < 1) act = '待机';
      else act = '行走';
      u.wacky.设置动作(act);

      // AI车辆核心受力分析与地面高度补偿
      const 安全Dt = Math.max(0.001, dt);
      const fwdMoveS = (this.isPolice || this.isKidneyGuard) && (this.policeTurnYaw || 0) > Math.PI * 0.5 ? -this.s : this.s;
      const visSp = stunnedPolice ? (stunT >= 1.65 ? 24 : 0) : knockedGuard ? 0 : Math.abs(this.s);
      const 纵向加速度 = (fwdMoveS - (this.lastSpeed ?? fwdMoveS)) / 安全Dt;
      this.lastSpeed = fwdMoveS;
      const 转向角速度 = wrapAngle(this.h - (this.lastH ?? this.h)) / 安全Dt;
      this.lastH = this.h;
      const 漂移侧滑角 = this.drifting ? (this.driftDir || 0) * 0.45 : 0;
      const 横向过载 = clamp(
        (fwdMoveS * 转向角速度) / 14 + (fwdMoveS * (this.leanVis || 0)) / 11 + 漂移侧滑角 * Math.min(Math.abs(fwdMoveS), 60) * 0.12,
        -6.5,
        6.5
      );
      const 获得路面高度 = tr.isTube ? undefined : this._roadHeightFn;
      const resetProgress = this.resetT > 0 ? clamp(1 - this.resetT / (this.resetDur || 0.88), 0, 1) : 0;
      u.wacky.更新(performance.now() * 0.001, dt, visSp, (stunnedPolice || knockedGuard) ? 0 : (this.leanVis || 0), {
        纵向加速度,
        油门: (!stunnedPolice && !knockedGuard && !inTrainFlight && !inBlastTumble && !this.drifting && !this.spinAng && Math.abs(this.s) > 8 && Math.abs(this.curvNow || 0) < 0.04) ? 1 : 0,
        横向过载,
        转向角速度,
        漂移侧滑角,
        是否氨气: !stunnedPolice && !knockedGuard && this.nitroTime > 0,
        是否腾空: inTrainFlight || inBlastTumble || !!this.airborne || this.flyHeight > 0 || (this.resetT > 0 && resetProgress < 0.68),
        飞行高度: this.flyHeight || 0,
        捣乱方向: this.attackT > 0 ? this.attackDir : 0,
        复位进度: this.resetT > 0 ? resetProgress : undefined,
        坡度俯仰: this.pitchVis,
        侧倾角: this.rollVis,
        获得路面高度,
        车体世界坐标: m.position,
        车体世界四元数: m.quaternion,
      });
    }
    for (const w of u.wheels) {
      w.spin.rotation.x += (this.s * dt) / 0.47;
      if (w.front) w.steer.rotation.y = this.drifting ? -this.driftDir * 0.3 : clamp(wrapAngle(this.yawOff) * 2, -0.4, 0.4);
    }
    updateFlames(u, this.nitroTime > 0, this.smallBoost > 0 || this.padTime > 0 || this.startBoost > 0);
    u.shield.visible = this.shield > 0;
    if (u.shield.visible) u.shield.rotation.y += dt * 2.2;
  }
}

function tr_slope(tr, i) {
  return tr && tr.slope ? tr.slope[i] || 0 : 0;
}
