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
    trait: '穿蓝色背带工装裤的娃娃组装员，扣着安全帽和护目镜，右手拎着大扳手，左手还托着自己刚拼好的小巧木头机械娃娃，背后发条跟着咔哒直转，提速贼快就是身板不算扛揍',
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
  magnet: {
    topSpeed: 72,
    accel: 78,
    charge: 66,
    resist: 64,
    handling: 42,
    attack: 68,
    reach: 74,
    flight: 72,
    trait: '前面大磁铁死命吸住车头铁块往前硬拽，半空还能把空车吊起来滑着飞',
  },
  boxtree: {
    topSpeed: 68,
    accel: 62,
    charge: 58,
    resist: 86,
    handling: 44,
    attack: 92,
    reach: 88,
    flight: 38,
    trait: '雪松老师顶着层层松针和圆框眼镜，拿大铁锹死磕地面撑跳狂飙，跳起三百六十度回旋抡锹拍人最狠',
  },
  bighead: {
    topSpeed: 68,
    accel: 70,
    charge: 74,
    resist: 66,
    handling: 62,
    attack: 82,
    reach: 64,
    flight: 88,
    trait: '一颗漂浮的巨大人头，飘在半空不沾地，瞪眼瘪嘴冲人猛啃一口，落空还能飘着滑行',
  },
  girlhead: {
    topSpeed: 70,
    accel: 74,
    charge: 78,
    resist: 58,
    handling: 74,
    attack: 76,
    reach: 68,
    flight: 90,
    trait: '扎着双马尾蝴蝶结的漂浮女脑袋，长睫毛大眼睛表情戏足，捣乱朝旁边抛飞吻炸飞对手',
  },
  horseman: {
    topSpeed: 84,
    accel: 82,
    charge: 66,
    resist: 72,
    handling: 68,
    attack: 82,
    reach: 80,
    flight: 42,
    trait: '顶着大马脑袋大马脖子、四只人手人脚撅着屁股完全按马步态狂奔的怪东西，冲线直接人立而起，捣乱朝旁边尥蹶子飞踹',
  },
  skeleton: {
    topSpeed: 76,
    accel: 88,
    charge: 64,
    resist: 30,
    handling: 72,
    attack: 66,
    reach: 54,
    flight: 34,
    trait: '浑身透风减重跑到飞起，撒腿蹬得贼猛，就是骨头架子经不起重撞，一撞就散架',
  },
  coconut: {
    topSpeed: 76,
    accel: 54,
    charge: 66,
    resist: 88,
    handling: 52,
    attack: 90,
    reach: 58,
    flight: 24,
    trait: '长着一身椰子毛却硬得像铁球，三个洞眼睛嘴巴瞪得老大，贴地咕噜噜滚起来撞谁谁飞',
  },
  paperboy: {
    topSpeed: 68,
    accel: 74,
    charge: 78,
    resist: 32,
    handling: 82,
    attack: 74,
    reach: 72,
    flight: 86,
    trait: '双脚不沾地贴着路面幽幽往前飘，白纸巴掌一挥阴风阵阵，就是纸糊身子最怕被硬茬撞飞',
  },
  blackcat: {
    topSpeed: 74,
    accel: 86,
    charge: 78,
    resist: 34,
    handling: 86,
    attack: 88,
    reach: 58,
    flight: 48,
    trait: '弓着黑背鬼鬼祟祟贴地窜得飞快，手里的双匕首捅人贼疼，就是小身板薄不太耐撞',
  },
  stagbeetle: {
    topSpeed: 80,
    accel: 76,
    charge: 74,
    resist: 88,
    handling: 66,
    attack: 94,
    reach: 78,
    flight: 84,
    trait: '平时六条腿爬得稳稳当当，小加速直接立起来两只脚狂奔，大加速掀开硬壳展开内翅贴地飞得飞快，大钳子夹人贼狠',
  },
  dungbeetle: {
    topSpeed: 74,
    accel: 68,
    charge: 78,
    resist: 84,
    handling: 64,
    attack: 82,
    reach: 74,
    flight: 58,
    trait: '开局踩在小粪球上面摇摇晃晃，跑起来直接跳到后面倒立推球狂奔，球越滚越大，撞到障碍物粪球就会啪叽瘪掉变小',
  },
  tiandongbao: {
    topSpeed: 74,
    accel: 82,
    charge: 88,
    resist: 36,
    handling: 90,
    attack: 72,
    reach: 68,
    flight: 90,
    trait: '圆滚滚软绵绵的天蓝色小精灵，没长腿脚也没长翅膀，连嘴都没有，就手里抱把冰笛子，屁股后面的小鞭毛咕噜噜转着喷出一串冰雪拖尾，就是软身子被狠撞会弹瘪',
  },
  wooddoll: {
    topSpeed: 70,
    accel: 86,
    charge: 78,
    resist: 32,
    handling: 92,
    attack: 54,
    reach: 42,
    flight: 48,
    trait: '只有娃娃组装员一半高的木头小人，靠背后大发条和胸口齿轮咔哒狂奔，拐弯灵巧得像个小陀螺，就是小身板太轻容易被撞飞',
  },
  thunderdragon: {
    topSpeed: 84,
    accel: 80,
    charge: 76,
    resist: 86,
    handling: 62,
    attack: 80,
    reach: 74,
    flight: 38,
    trait: '蓝石头节肢石龙，尾巴跟着前头一节带一节甩着走，小加速半截身子钻地冒电光残影，大加速整条钻进土里只剩尖角劈开土堆炸出惊雷',
  },
  spincursor: {
    topSpeed: 76,
    accel: 82,
    charge: 78,
    resist: 48,
    handling: 90,
    attack: 72,
    reach: 66,
    flight: 60,
    trait: '黑白鼠标光标背着反曲大弓与白手套指针箭，踩着帆布鞋哒哒狂奔，加速就原地高速陀螺转，指哪拐哪灵活得很',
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
