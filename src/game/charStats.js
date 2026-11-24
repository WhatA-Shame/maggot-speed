import { clamp, lerp } from './util.js';

export const STAT_DIMS = [
  { key: 'topSpeed', label: '速度上限' },
  { key: 'accel', label: '加速度' },
  { key: 'charge', label: '氨气充能' },
  { key: 'resist', label: '抗击打' },
  { key: 'handling', label: '操控力' },
  { key: 'attack', label: '攻击力' },
  { key: 'reach', label: '武器长度' },
  { key: 'flight', label: '飞行力' },
];

export const UNIFORM_SCORES = {
  topSpeed: 50,
  accel: 50,
  charge: 50,
  resist: 50,
  handling: 50,
  attack: 50,
  reach: 50,
  flight: 50,
  trait: '全员一个模子刻出来的手感，纯拼漂移拐弯真本事',
};

export const WILD_CHAR_STATS = {
  frog: {
    topSpeed: 56,
    accel: 68,
    charge: 62,
    resist: 54,
    handling: 84,
    attack: 60,
    reach: 60,
    flight: 36,
    trait: '弯道稳得像吸在地上，蹦跶拐弯一点不飘',
  },
  mannequin: {
    topSpeed: 74,
    accel: 90,
    charge: 56,
    resist: 34,
    handling: 70,
    attack: 50,
    reach: 52,
    flight: 30,
    trait: '起步蹬腿贼猛提速飞快，木头身子不算扛打',
  },
  box: {
    topSpeed: 54,
    accel: 60,
    charge: 55,
    resist: 72,
    handling: 78,
    attack: 44,
    reach: 36,
    flight: 26,
    trait: '十二条铁腿扒地稳当，转弯刹车复位不慢半拍',
  },
  scallion: {
    topSpeed: 58,
    accel: 80,
    charge: 68,
    resist: 26,
    handling: 88,
    attack: 42,
    reach: 78,
    flight: 34,
    trait: '踩着滑板轻巧灵动，大葱抽人老远但怕被撞飞',
  },
  maggot: {
    topSpeed: 56,
    accel: 62,
    charge: 98,
    resist: 60,
    handling: 48,
    attack: 48,
    reach: 40,
    flight: 20,
    trait: '一边蠕动一边憋臭屁，氨气充能慢不下来比谁都快',
  },
  slime: {
    topSpeed: 48,
    accel: 54,
    charge: 64,
    resist: 98,
    handling: 68,
    attack: 46,
    reach: 56,
    flight: 24,
    trait: '软塌塌一团怎么打都弹不远，越挨揍越稳当',
  },
  monkey: {
    topSpeed: 76,
    accel: 64,
    charge: 58,
    resist: 52,
    handling: 44,
    attack: 74,
    reach: 94,
    flight: 28,
    trait: '大棒子一伸扫出去半条道，飙起来后轮直冒火星',
  },
  mushroom: {
    topSpeed: 72,
    accel: 48,
    charge: 74,
    resist: 78,
    handling: 38,
    attack: 66,
    reach: 46,
    flight: 22,
    trait: '横倒变身大滚筒又沉又抗撞，转弯沉甸甸不太灵活',
  },
  cow: {
    topSpeed: 78,
    accel: 52,
    charge: 48,
    resist: 76,
    handling: 42,
    attack: 84,
    reach: 70,
    flight: 18,
    trait: '大长腿跨开跑得贼快，一记大拖鞋把人踹得老远',
  },
  stone: {
    topSpeed: 52,
    accel: 46,
    charge: 42,
    resist: 88,
    handling: 32,
    attack: 98,
    reach: 22,
    flight: 16,
    trait: '力大无穷一拳砸飞人，就是胳膊太短得贴脸才打着',
  },
  kangaroo: {
    topSpeed: 70,
    accel: 76,
    charge: 60,
    resist: 44,
    handling: 74,
    attack: 62,
    reach: 76,
    flight: 32,
    trait: '电驴拧到底提速又拐弯贼溜，外卖袋甩人顺手得很',
  },
  panda: {
    topSpeed: 70,
    accel: 74,
    charge: 80,
    resist: 82,
    handling: 66,
    attack: 86,
    reach: 86,
    flight: 24,
    trait: '警车抓人专克捣乱分子',
  },
  bear: {
    topSpeed: 70,
    accel: 74,
    charge: 80,
    resist: 84,
    handling: 64,
    attack: 88,
    reach: 86,
    flight: 24,
    trait: '警车抓人专克捣乱分子',
  },
};

export function getCharScores(skinId, wildMode = true) {
  if (!wildMode) return UNIFORM_SCORES;
  return WILD_CHAR_STATS[skinId] || UNIFORM_SCORES;
}

export function computeStatMultipliers(scores) {
  const s = scores || UNIFORM_SCORES;
  const vmaxMult = 1 + (s.topSpeed - 50) * 0.0028;
  const accelMult = 1 + (s.accel - 50) * 0.0065;
  const chargeMult = s.charge >= 50
    ? 1 + (s.charge - 50) * 0.018
    : Math.max(0.45, 1 + (s.charge - 50) * 0.011);
  const knockResistMult = clamp(1 - (s.resist - 50) * 0.013, 0.25, 1.45);
  const stunResistMult = clamp(1 - (s.resist - 50) * 0.009, 0.45, 1.25);
  const turnMult = 1 + (s.handling - 50) * 0.0065;
  const brakeMult = 1 + (s.handling - 50) * 0.008;
  const resetSpeedMult = 1 + (s.handling - 50) * 0.0085;
  const filthClearMult = clamp(1 + (s.handling - 50) * 0.015, 0.58, 1.85);
  const atkPowerMult = clamp(1 + (s.attack - 50) * 0.0125, 0.55, 1.75);
  const reachMult = clamp(1 + (s.reach - 50) * 0.010, 0.55, 1.60);

  let gravityMult = 1;
  let glideMaxFall = 0;
  let airAccel = 0;
  let airVmaxBonus = 0;
  if (s.flight > 50) {
    const f = clamp((s.flight - 50) / 50, 0, 1);
    gravityMult = 1 - f * 0.62;
    glideMaxFall = lerp(24, 5.5, f);
    airAccel = f * 22;
    airVmaxBonus = f * 18;
  } else if (s.flight < 50) {
    gravityMult = 1 + (50 - s.flight) * 0.0018;
  }

  return {
    vmaxMult,
    accelMult,
    chargeMult,
    knockResistMult,
    stunResistMult,
    turnMult,
    brakeMult,
    resetSpeedMult,
    filthClearMult,
    atkPowerMult,
    reachMult,
    gravityMult,
    glideMaxFall,
    airAccel,
    airVmaxBonus,
  };
}

export function getRacerStatProfile(skinId, wildMode = false) {
  const scores = getCharScores(skinId, wildMode);
  return {
    wildMode: !!wildMode,
    scores,
    ...computeStatMultipliers(scores),
  };
}
