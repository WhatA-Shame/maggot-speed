import {
  丑黄蛤蟆模型,
  娃娃组装员模型,
  多脚纸箱模型,
  葱仔仔模型,
  白色大肥蛆模型,
  黄色史莱姆模型,
  轮椅大圣模型,
  杯杯菇模型,
  大脚牛模型,
  小肥石模型,
  袋鼠单王模型,
  智慧磁铁模型,
  雪松老师模型,
  漂浮大脑袋模型,
  漂浮女脑袋模型,
  半马人模型,
  暴走骷髅模型,
  椰子保龄球模型,
  纸札弟模型,
  小花鞋模型,
  心狠手辣喵模型,
  巨锹神模型,
  史太郎模型,
  天冬宝模型,
  木娃娃模型,
  电光独龙模型,
  转转光标模型,
  熊猫警察模型,
  狗熊警官模型,
  肥石巨人模型,
  粪海狂蛆模型,
  熔岩油桶怪模型,
  雪花冰箱精模型,
  穿山甲模型,
  红豆小蘑菇模型,
  金钱贝贝模型,
  苍蝇组长模型,
  苍蝇蛋模型,
  骷髅野牛模型,
  蓝高达战士模型,
  蓝射炮飞船模型,
  蓝磁暴兵模型,
  蓝光剑卫士模型,
  红暴龙骑士模型,
  红狙击弩车模型,
  红长矛手模型,
  红手斧勇士模型,
  仓鼠商人模型,
  蘑菇老登模型,
  小卖部模型,
  图书馆模型,
  蓝方主水晶模型,
  蓝方防御塔模型,
  红方主水晶模型,
  红方防御塔模型,
  外卖站模型,
  便利店模型,
  金针菇模型,
  自热火锅模型,
} from '../core/baseEntities.ts';
import { 绘画角色模型, 当前涂鸦 } from '../core/drawnCharacter.ts';
import { 装载涂鸦 } from '../core/doodleStore.ts';

// 角色自举注册表：新增或修改角色时只需维护本文件与 charStats.js，无需改动主循环、音效或特效文件
export const DEFAULT_CHAR_CONFIG = {
  id: 'car',
  name: '标准卡丁车',
  wackyType: null,
  body: 0xffffff,
  accent: 0x27c7ff,
  glow: 0x27c7ff,
  rim: 0x333333,
  selectable: false,
  tagY: 2.5,
  ribbonColor: [1.0, 0.42, 0.2],
  heavyTheme: { ring: 0xff5fa8, halo: 0xffd23a, chunks: [0xff5fa8, 0xffd23a, 0x38bdf8], scale: [1.0, 0.7, 1.0] },
  fx: {
    boostMode: 'standard',
    finishMode: null,
    sprintDustMode: null,
    sprintSparksMode: null,
    sparkDustRgb: [0.86, 0.79, 0.67],
    driftParticle: { additive: true, colors: [[0.5, 0.85, 1.0], [1.0, 0.85, 0.3]], s0: 0.42, s1: 0.1, grav: 8, life: 0.22, chance: 0.35, up: 2.5, spread: 3.0 },
  },
  audio: {
    isCar: true,
    idleRate: 4.0,
    stepRate: [4.0, 0, 1.0],
    skid: [1800, 1200, 3.0, 0.13],
    windBoostVol: 0.15,
    boostKind: 'standard',
    glide: null,
    boostSfx: (a, kind) => a.play(kind),
    stepSfx: null,
    landSfx: (a) => {
      a.tone(80, 0.2, 'sine', 0.4, 0.6);
      a.noiseBurst(0.15, 300, 1, 0.3, 'lowpass');
    },
  },
};

export const CHAR_DEFINITIONS = [
  {
    id: 'frog',
    name: '丑黄蛤蟆',
    wackyType: 'frog',
    body: 0xc8b22e,
    accent: 0xead86e,
    glow: 0x27c7ff,
    rim: 0x4a4014,
    createModel: () => new 丑黄蛤蟆模型(),
    tagY: 2.5,
    ribbonColor: [0.64, 0.90, 0.21],
    heavyTheme: { ring: 0xa3e635, halo: 0xfef08a, chunks: [0xd9f99d, 0x84cc16, 0x4d7c0f], scale: [1.0, 0.8, 1.0] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.32, 0.38, 0.10], [0.46, 0.52, 0.16]], s0: 0.26, s1: 0.08, grav: 16, life: 0.28, chance: 0.50, up: 3.2, spread: 3.2 },
    },
    audio: {
      idleRate: 2.4,
      stepRate: [2.0, 6.8, 1.32],
      skid: [720, 420, 1.6, 0.11],
      windBoostVol: 0.07,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(96, 175, 0.16, 'sawtooth', 0.32, 460, 'bandpass', 3.8, 0);
          a.filteredTone(115, 210, 0.24, 'sawtooth', 0.34, 520, 'bandpass', 3.6, 0.13);
          a.noiseBurst(0.32, 720, 1.4, 0.28, 'bandpass', 1.6);
        } else if (kind === 'double') {
          a.filteredTone(118, 195, 0.12, 'sawtooth', 0.28, 500, 'bandpass', 4.0, 0);
          a.filteredTone(138, 235, 0.18, 'sawtooth', 0.30, 560, 'bandpass', 4.0, 0.10);
        } else {
          a.filteredTone(110, 188, 0.16, 'sawtooth', 0.28, 480, 'bandpass', 4.0, 0);
          a.noiseBurst(0.18, 800, 1.4, 0.20, 'bandpass', 1.4);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const side = s % 2 === 0 ? 1.0 : 0.88;
        a.tone(102 * side, 0.065, 'sine', 0.14 * spK, 0.46);
        a.noiseBurst(0.04, 680 * side, 1.8, 0.09 * spK, 'bandpass', 0.7);
        if (s % 4 === 0 || (boosting && s % 2 === 0)) {
          a.filteredTone(112, 168, 0.085, 'sawtooth', 0.13, 460, 'bandpass', 4.2, 0.01);
          a.filteredTone(126, 195, 0.09, 'sawtooth', 0.11, 520, 'bandpass', 4.0, 0.10);
        }
      },
      landSfx: (a) => {
        a.tone(95, 0.18, 'sine', 0.35, 0.5);
        a.filteredTone(115, 175, 0.12, 'sawtooth', 0.2, 460, 'bandpass', 3.8, 0.03);
      },
    },
  },
  {
    id: 'mannequin',
    name: '娃娃组装员',
    wackyType: 'mannequin',
    body: 0x254b7c,
    accent: 0xf59e0b,
    glow: 0xf97316,
    rim: 0xd97706,
    createModel: () => new 娃娃组装员模型(),
    tagY: 2.55,
    ribbonColor: [0.98, 0.56, 0.16],
    heavyTheme: { ring: 0xf97316, halo: 0xfef08a, chunks: [0x254b7c, 0xf59e0b, 0xd1d5db], scale: [1.25, 0.65, 0.7] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.82, 0.20, 0.16], [0.78, 0.62, 0.42]], s0: 0.20, s1: 0.07, grav: 14, life: 0.24, chance: 0.44, up: 2.4, spread: 2.8 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.8, 9.5, 1.32],
      skid: [1500, 700, 2.2, 0.10],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        const steps = kind === 'nitro' ? 6 : kind === 'double' ? 4 : 3;
        for (let i = 0; i < steps; i++) {
          const d = i * 0.055;
          a.tone(175 + i * 18, 0.05, 'sine', 0.22, 0.45, d);
          a.filteredTone(580 + i * 40, 340, 0.04, 'triangle', 0.18, 1500, 'bandpass', 2.6, d);
        }
        a.noiseBurst(kind === 'nitro' ? 0.45 : 0.22, 1400, 1.1, 0.32, 'bandpass', 2.2);
      },
      stepSfx: (a, { step: s, speedRatio, spK }) => {
        const lr = s % 2 === 0 ? 1.05 : 0.93;
        const fastVol = 0.13 + Math.min(0.08, speedRatio * 0.07);
        a.tone(148 * lr, 0.055, 'sine', fastVol, 0.42);
        a.filteredTone(560 * lr, 340 * lr, 0.038, 'triangle', 0.11, 1400, 'bandpass', 3.0);
        a.noiseBurst(0.028, 1750 * lr, 1.5, 0.07 * spK, 'bandpass', 0.75);
      },
      landSfx: (a) => {
        a.tone(80, 0.2, 'sine', 0.4, 0.6);
        a.noiseBurst(0.15, 300, 1, 0.3, 'lowpass');
      },
    },
  },
  {
    id: 'box',
    name: '多脚纸箱',
    wackyType: 'box',
    body: 0xb3864a,
    accent: 0x8a6231,
    glow: 0xff3300,
    rim: 0x222222,
    createModel: () => new 多脚纸箱模型(),
    tagY: 2.5,
    ribbonColor: [0.96, 0.62, 0.04],
    heavyTheme: { ring: 0xf59e0b, halo: 0xffffff, chunks: [0xc2955d, 0xf8fafc, 0xef4444], scale: [1.45, 0.25, 1.25] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.76, 0.58, 0.34], [0.92, 0.88, 0.78]], s0: 0.26, s1: 0.14, grav: 6, life: 0.36, chance: 0.42, up: 3.0, spread: 3.4 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [4.0, 10.5, 1.32],
      skid: [2200, 900, 1.3, 0.10],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        const clicks = kind === 'nitro' ? 7 : 4;
        for (let i = 0; i < clicks; i++) {
          a.filteredTone(1500 + i * 140, 950, 0.03, 'square', 0.11, 2200, 'highpass', 1.2, i * 0.042);
        }
        a.tone(210, 0.14, 'triangle', 0.24, 0.55);
        a.noiseBurst(kind === 'nitro' ? 0.5 : 0.25, 1600, 1.0, 0.35, 'bandpass', 2.0);
      },
      stepSfx: (a, { step: s }) => {
        const jit = 0.88 + (s % 3) * 0.11;
        a.tone(185 * jit, 0.048, 'triangle', 0.12, 0.58);
        a.filteredTone(1450 * jit, 920 * jit, 0.022, 'square', 0.045, 2200, 'highpass', 1.2);
        a.filteredTone(1920 / jit, 1280, 0.02, 'square', 0.04, 2400, 'highpass', 1.2, 0.028);
        if (s % 3 === 0) a.noiseBurst(0.035, 950, 1.2, 0.06, 'bandpass', 0.65);
      },
      landSfx: (a) => {
        a.tone(175, 0.16, 'triangle', 0.34, 0.5);
        a.filteredTone(1450, 900, 0.04, 'square', 0.1, 2000, 'highpass', 1.2, 0.02);
      },
    },
  },
  {
    id: 'scallion',
    name: '葱仔仔',
    wackyType: 'scallion',
    body: 0x2fa84f,
    accent: 0xf5faea,
    glow: 0x66ff33,
    rim: 0x2fa84f,
    createModel: () => new 葱仔仔模型(),
    tagY: 5.25,
    ribbonColor: [0.29, 0.87, 0.50],
    heavyTheme: { ring: 0x4ade80, halo: 0xfef08a, chunks: [0x22c55e, 0xf8fafc, 0xfacc15], scale: [1.35, 0.45, 0.7] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.24, 0.82, 0.22], [0.68, 0.96, 0.42]], s0: 0.24, s1: 0.08, grav: 12, life: 0.28, chance: 0.50, up: 3.0, spread: 3.0 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.6, 7.8, 1.32],
      skid: [2600, 1100, 1.0, 0.10],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.02 + speedRatio * 0.055 + (boosting ? 0.03 : 0),
        freq: 1900 + speedRatio * 1400,
        q: 1.0,
      }),
      boostSfx: (a, kind) => {
        a.noiseBurst(kind === 'nitro' ? 0.65 : 0.3, 1900, 1.1, 0.45, 'bandpass', 2.1);
        a.tone(360, 0.14, 'triangle', 0.20, 1.75);
        if (kind === 'double' || kind === 'nitro') {
          a.tone(480, 0.18, 'triangle', 0.18, 1.85, 0.09);
        }
      },
      stepSfx: (a, { step: s, spK }) => {
        const p = s % 2 === 0 ? 1.0 : 1.12;
        a.tone(285 * p, 0.04, 'triangle', 0.09, 0.62);
        a.noiseBurst(0.065, 2300 * p, 1.3, 0.11 * spK, 'bandpass', 1.25);
      },
      landSfx: (a) => {
        a.tone(80, 0.2, 'sine', 0.4, 0.6);
        a.noiseBurst(0.15, 300, 1, 0.3, 'lowpass');
      },
    },
  },
  {
    id: 'maggot',
    name: '白色大肥蛆',
    wackyType: 'maggot',
    body: 0xfefae8,
    accent: 0xe6caa0,
    glow: 0xfef3c7,
    rim: 0xc2b380,
    createModel: () => new 白色大肥蛆模型(),
    tagY: 2.5,
    ribbonColor: [0.92, 0.70, 0.03],
    heavyTheme: { ring: 0xeab308, halo: 0xfef9c3, chunks: [0xfef3c7, 0x713f12, 0xd97706], scale: [1.15, 0.85, 1.15] },
    fx: {
      boostMode: 'poop',
      finishMode: 'poopFountain',
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.84, 0.78, 0.34], [0.64, 0.58, 0.20]], s0: 0.28, s1: 0.12, grav: 18, life: 0.28, chance: 0.52, up: 2.2, spread: 2.6 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [1.8, 6.4, 1.32],
      skid: [460, 340, 2.0, 0.11],
      windBoostVol: 0.045,
      boostKind: 'fart',
      glide: (speedRatio) => ({
        vol: 0.015 + speedRatio * 0.035,
        freq: 340 + speedRatio * 260,
        q: 2.2,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'double') a.play('fartDouble');
        else if (kind === 'nitro') a.play('fartNitro');
        else a.play('fartSmall');
      },
      stepSfx: (a, { step: s, spK }) => {
        if (s % 2 === 0) {
          a.tone(190, 0.075, 'sine', 0.11 * spK, 1.75);
          a.noiseBurst(0.06, 720, 2.2, 0.08 * spK, 'bandpass', 1.4);
        } else {
          a.tone(82, 0.085, 'sine', 0.16 * spK, 0.48);
          a.noiseBurst(0.055, 440, 1.8, 0.09 * spK, 'bandpass', 0.6);
        }
      },
      landSfx: (a) => {
        a.tone(95, 0.22, 'sine', 0.36, 0.45);
        a.noiseBurst(0.18, 420, 1.6, 0.26, 'bandpass', 0.6);
      },
    },
  },
  {
    id: 'slime',
    name: '黄色史莱姆',
    wackyType: 'slime',
    body: 0xfacc15,
    accent: 0xfef08a,
    glow: 0xfde047,
    rim: 0xa16207,
    createModel: () => new 黄色史莱姆模型(),
    tagY: 2.5,
    ribbonColor: [0.98, 0.80, 0.08],
    heavyTheme: { ring: 0xfacc15, halo: 0xfef9c3, chunks: [0xfef08a, 0xfacc15, 0xf97316], scale: [1.25, 0.55, 1.25] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[1.0, 0.84, 0.14], [1.0, 0.94, 0.44]], s0: 0.34, s1: 0.10, grav: 14, life: 0.26, chance: 0.55, up: 3.4, spread: 3.2 },
    },
    audio: {
      idleRate: 3.2,
      stepRate: [2.8, 8.2, 1.32],
      skid: [580, 560, 2.4, 0.12],
      windBoostVol: 0.045,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.025 + speedRatio * 0.065 + (boosting ? 0.035 : 0),
        freq: 420 + speedRatio * 750 + Math.sin(t * 9) * 90,
        q: 2.6,
      }),
      boostSfx: (a, kind) => {
        const n = kind === 'nitro' ? 5 : kind === 'double' ? 4 : 2;
        for (let i = 0; i < n; i++) {
          a.tone(240 + i * 75, 0.09, 'sine', 0.24, 2.2, i * 0.065);
        }
        a.tone(110, 0.22, 'sine', 0.22, 0.55);
        a.noiseBurst(kind === 'nitro' ? 0.48 : 0.22, 760, 2.2, 0.28, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, spK, drifting }) => {
        const baseBubble = 230 + ((s * 67) % 190);
        a.tone(baseBubble, 0.06, 'sine', 0.12 * spK, 1.9);
        a.tone(88, 0.075, 'sine', 0.11 * spK, 0.68);
        if (s % 3 === 0) a.tone(baseBubble * 1.38, 0.05, 'sine', 0.09 * spK, 1.75, 0.032);
        if (drifting) a.noiseBurst(0.055, 860, 2.4, 0.08, 'bandpass', 1.35);
      },
      landSfx: (a) => {
        a.tone(160, 0.2, 'sine', 0.34, 0.42);
        a.tone(240, 0.12, 'sine', 0.22, 1.85, 0.04);
        a.noiseBurst(0.18, 650, 1.8, 0.25, 'bandpass', 0.7);
      },
    },
  },
  {
    id: 'monkey',
    name: '轮椅大圣',
    wackyType: 'monkey',
    body: 0x8b5220,
    accent: 0xfacc15,
    glow: 0x38bdf8,
    rim: 0xdce2ea,
    createModel: () => new 轮椅大圣模型(),
    tagY: 2.5,
    ribbonColor: [0.96, 0.62, 0.04],
    heavyTheme: { ring: 0xfacc15, halo: 0x38bdf8, chunks: [0xfacc15, 0xe2e8f0, 0xef4444], scale: [1.0, 0.65, 1.0] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: 'monkeyWheel',
      driftParticle: { additive: true, colors: [[1.0, 0.88, 0.30], [1.0, 0.96, 0.68]], s0: 0.38, s1: 0.10, grav: 3.5, life: 0.30, chance: 0.48, up: 2.8, spread: 3.0 },
    },
    audio: {
      idleRate: 6.5,
      stepRate: [4.5, 14.5, 1.48],
      skid: [1950, 850, 2.8, 0.11],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.022 + speedRatio * 0.068 + (boosting ? 0.04 : 0),
        freq: 520 + speedRatio * 1150 + (boosting ? 320 : 0),
        q: 1.9,
      }),
      boostSfx: (a, kind) => {
        const clicks = kind === 'nitro' ? 8 : kind === 'double' ? 6 : 4;
        for (let i = 0; i < clicks; i++) {
          const d = i * 0.032;
          a.filteredTone(980 + i * 160, 620, 0.025, 'triangle', 0.16, 1900, 'bandpass', 2.4, d);
        }
        a.filteredTone(620, 1080, 0.11, 'sawtooth', 0.22, 1600, 'bandpass', 3.2, 0.02);
        if (kind === 'nitro' || kind === 'double') {
          a.filteredTone(880, 1280, 0.13, 'sawtooth', 0.20, 1750, 'bandpass', 3.0, 0.11);
        }
        a.noiseBurst(kind === 'nitro' ? 0.52 : 0.24, 1500, 1.1, 0.34, 'bandpass', 2.1);
      },
      stepSfx: (a, { step: s, speedRatio, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.04 : 0.92;
        const fastVol = 0.09 + Math.min(0.08, speedRatio * 0.08);
        a.filteredTone(1120 * p, 640 * p, 0.022, 'triangle', fastVol, 1800, 'bandpass', 2.6);
        a.noiseBurst(0.024, 2100 * p, 1.6, 0.065 * spK, 'bandpass', 0.8);
        if (s % 5 === 0 || (boosting && s % 3 === 0)) {
          a.filteredTone(560, 920, 0.075, 'sawtooth', 0.11, 1450, 'bandpass', 3.4, 0.01);
          a.filteredTone(780, 520, 0.065, 'sawtooth', 0.09, 1300, 'bandpass', 3.2, 0.07);
        }
      },
      landSfx: (a) => {
        a.tone(135, 0.14, 'triangle', 0.32, 0.6);
        a.filteredTone(1250, 740, 0.045, 'square', 0.12, 1800, 'bandpass', 2.2, 0.01);
        a.filteredTone(640, 960, 0.08, 'sawtooth', 0.14, 1500, 'bandpass', 3.0, 0.04);
      },
    },
  },
  {
    id: 'mushroom',
    name: '杯杯菇',
    wackyType: 'mushroom',
    body: 0x7e22ce,
    accent: 0xf6eedb,
    glow: 0xc084fc,
    rim: 0xd8b4fe,
    createModel: () => new 杯杯菇模型(),
    tagY: 2.5,
    ribbonColor: [0.75, 0.52, 0.99],
    heavyTheme: { ring: 0xc084fc, halo: 0xf5d0fe, chunks: [0x9333ea, 0xf6eedb, 0xf472b6], scale: [1.1, 0.9, 1.1] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: 'mushroomRoll',
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[0.82, 0.42, 1.0], [1.0, 0.54, 0.86]], s0: 0.34, s1: 0.08, grav: -2.2, life: 0.42, chance: 0.58, up: 2.2, spread: 2.8 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [3.4, 10.5, 1.55],
      skid: [640, 480, 1.9, 0.11],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: boosting ? 0.06 + speedRatio * 0.05 : 0.015 + speedRatio * 0.03,
        freq: boosting ? 240 + speedRatio * 280 : 380 + speedRatio * 340,
        q: boosting ? 2.4 : 1.6,
      }),
      boostSfx: (a, kind) => {
        a.tone(95, 0.18, 'sine', 0.34, 0.45);
        a.tone(240, 0.12, 'triangle', 0.22, 1.55, 0.04);
        a.noiseBurst(kind === 'nitro' ? 0.56 : 0.26, 480, 1.4, 0.36, 'lowpass', 1.6);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        if (boosting) {
          a.tone(76 + (s % 2) * 14, 0.08, 'sine', 0.17 * spK, 0.52);
          a.noiseBurst(0.05, 360, 1.5, 0.09 * spK, 'lowpass', 0.7);
        } else {
          const p = s % 2 === 0 ? 1.06 : 0.94;
          a.tone(135 * p, 0.055, 'sine', 0.13 * spK, 1.45);
          a.noiseBurst(0.03, 520 * p, 1.6, 0.06 * spK, 'bandpass', 0.7);
        }
      },
      landSfx: (a) => {
        a.tone(92, 0.22, 'sine', 0.38, 1.35);
        a.noiseBurst(0.16, 420, 1.6, 0.28, 'lowpass');
      },
    },
  },
  {
    id: 'cow',
    name: '大脚牛',
    wackyType: 'cow',
    body: 0xc88a5b,
    accent: 0x38bdf8,
    glow: 0xff9e00,
    rim: 0x3f2518,
    createModel: () => new 大脚牛模型(),
    tagY: 3.15,
    ribbonColor: [1.0, 0.42, 0.0],
    heavyTheme: { ring: 0x38bdf8, halo: 0xff8a00, chunks: [0x38bdf8, 0xfacc15, 0xb45309], scale: [1.2, 0.55, 0.9] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.86, 0.79, 0.67],
      driftParticle: { additive: false, colors: [[0.20, 0.66, 0.92], [0.82, 0.72, 0.56]], s0: 0.24, s1: 0.08, grav: 16, life: 0.28, chance: 0.52, up: 3.2, spread: 3.4 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.8, 8.6, 1.42],
      skid: [1350, 680, 2.0, 0.11],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.020 + speedRatio * 0.055 + (boosting ? 0.035 : 0),
        freq: 420 + speedRatio * 680,
        q: 1.5,
      }),
      boostSfx: (a, kind) => {
        const slaps = kind === 'nitro' ? 6 : kind === 'double' ? 4 : 3;
        for (let i = 0; i < slaps; i++) {
          const d = i * 0.058;
          a.tone(96 + i * 8, 0.06, 'sine', 0.24, 0.45, d);
          a.filteredTone(480 + i * 35, 200, 0.032, 'triangle', 0.18, 1450, 'bandpass', 2.2, d + 0.018);
        }
        a.filteredTone(360, 310, kind === 'nitro' ? 0.28 : 0.18, 'sawtooth', 0.18, 1050, 'bandpass', 3.4, 0.02);
        a.noiseBurst(kind === 'nitro' ? 0.48 : 0.22, 1400, 1.2, 0.32, 'bandpass', 1.9);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const lr = s % 2 === 0 ? 1.05 : 0.93;
        a.tone(86 * lr, 0.075, 'sine', 0.16 * spK, 0.45);
        a.filteredTone(420 * lr, 180 * lr, 0.028, 'triangle', 0.12 * spK, 1200, 'bandpass', 2.0);
        a.noiseBurst(0.032, 1600 * lr, 1.4, 0.09 * spK, 'bandpass', 0.75);
        a.filteredTone(520 * lr, 240 * lr, 0.024, 'triangle', 0.10 * spK, 1500, 'bandpass', 2.2, 0.046);
        if (s % 5 === 0 || (boosting && s % 3 === 0)) {
          a.filteredTone(345, 285, 0.12, 'sawtooth', 0.10, 950, 'bandpass', 3.4, 0.02);
        }
      },
      landSfx: (a) => {
        a.tone(74, 0.22, 'sine', 0.40, 0.5);
        a.filteredTone(460, 210, 0.045, 'triangle', 0.22, 1400, 'bandpass', 2.2, 0.02);
        a.filteredTone(380, 310, 0.14, 'sawtooth', 0.15, 1050, 'bandpass', 3.4, 0.04);
      },
    },
  },
  {
    id: 'stone',
    name: '小肥石',
    wackyType: 'stone',
    body: 0x6c727c,
    accent: 0xfde047,
    glow: 0xe11d48,
    rim: 0x464a52,
    createModel: () => new 小肥石模型(),
    tagY: 2.85,
    ribbonColor: [0.98, 0.45, 0.09],
    heavyTheme: { ring: 0xfde047, halo: 0xf97316, chunks: [0x64748b, 0xfde047, 0xe11d48], scale: [1.35, 1.25, 1.35] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.76, 0.72, 0.66],
      driftParticle: { additive: false, colors: [[0.44, 0.46, 0.50], [0.68, 0.66, 0.62]], s0: 0.28, s1: 0.10, grav: 22, life: 0.30, chance: 0.60, up: 3.6, spread: 3.6 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.6, 8.2, 1.45],
      skid: [980, 540, 1.5, 0.12],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.024 + speedRatio * 0.058 + (boosting ? 0.038 : 0),
        freq: 340 + speedRatio * 620,
        q: 1.4,
      }),
      boostSfx: (a, kind) => {
        const slams = kind === 'nitro' ? 6 : kind === 'double' ? 4 : 3;
        for (let i = 0; i < slams; i++) {
          const d = i * 0.062;
          a.tone(62 + i * 5, 0.085, 'sine', 0.28, 0.42, d);
          a.filteredTone(260 + i * 24, 130, 0.04, 'triangle', 0.16, 850, 'lowpass', 1.8, d + 0.012);
        }
        a.filteredTone(460, 1080, 0.065, 'sine', 0.18, 2400, 'bandpass', 2.6, 0.02);
        if (kind === 'nitro') {
          a.filteredTone(520, 1180, 0.06, 'sine', 0.16, 2400, 'bandpass', 2.6, 0.18);
        }
        a.noiseBurst(kind === 'nitro' ? 0.52 : 0.24, 920, 1.1, 0.36, 'bandpass', 1.7);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const lr = s % 2 === 0 ? 1.04 : 0.92;
        a.tone(58 * lr, 0.095, 'sine', 0.19 * spK, 0.42);
        a.noiseBurst(0.045, 280 * lr, 1.3, 0.12 * spK, 'lowpass', 0.65);
        a.noiseBurst(0.032, 1150 * lr, 1.5, 0.07 * spK, 'bandpass', 0.8);
        if (s % 4 === 0 || (boosting && s % 2 === 0)) {
          a.filteredTone(420, 980, 0.045, 'sine', 0.12, 2200, 'bandpass', 2.4, 0.02);
        }
      },
      landSfx: (a) => {
        a.tone(54, 0.26, 'sine', 0.46, 0.44);
        a.noiseBurst(0.22, 260, 1.1, 0.38, 'lowpass', 0.65);
        a.filteredTone(440, 980, 0.055, 'sine', 0.16, 2200, 'bandpass', 2.4, 0.03);
      },
    },
  },
  {
    id: 'kangaroo',
    name: '袋鼠单王',
    wackyType: 'kangaroo',
    body: 0xfacc15,
    accent: 0xc98a4b,
    glow: 0xf59e0b,
    rim: 0x18181b,
    createModel: () => new 袋鼠单王模型(),
    tagY: 2.90,
    ribbonColor: [0.98, 0.78, 0.10],
    heavyTheme: { ring: 0xfacc15, halo: 0xf97316, chunks: [0xfacc15, 0xf8fafc, 0xc98a4b], scale: [1.15, 0.85, 1.05] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.94, 0.74, 0.20], [0.64, 0.56, 0.44]], s0: 0.22, s1: 0.08, grav: 12, life: 0.26, chance: 0.42, up: 2.6, spread: 2.8 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [3.4, 9.5, 1.45],
      skid: [1650, 900, 2.6, 0.11],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.022 + speedRatio * 0.056 + (boosting ? 0.035 : 0),
        freq: 720 + speedRatio * 1150 + (boosting ? 340 : 0),
        q: 2.4,
      }),
      boostSfx: (a, kind) => {
        a.filteredTone(340, 960, kind === 'nitro' ? 0.34 : 0.20, 'triangle', 0.24, 2200, 'bandpass', 2.2);
        a.tone(1820, 0.13, 'sine', 0.18, 1.02, 0.01);
        a.tone(1820, 0.13, 'sine', 0.16, 1.02, 0.11);
        a.noiseBurst(kind === 'nitro' ? 0.50 : 0.24, 2400, 1.1, 0.34, 'bandpass', 1.6);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.06 : 0.96;
        a.filteredTone(260 * p, 390 * p, 0.055, 'triangle', 0.10 * spK, 1400, 'bandpass', 2.4);
        a.noiseBurst(0.036, 2600 * p, 1.3, 0.075 * spK, 'bandpass', 1.15);
        if (s % 6 === 0 || (boosting && s % 3 === 0)) {
          a.tone(1760, 0.11, 'sine', 0.12, 1.01, 0.01);
          a.tone(2640, 0.09, 'sine', 0.08, 1.01, 0.015);
        }
      },
      landSfx: (a) => {
        a.tone(110, 0.16, 'sine', 0.36, 0.55);
        a.noiseBurst(0.14, 2400, 1.2, 0.26, 'bandpass', 0.8);
        a.tone(1760, 0.10, 'sine', 0.14, 1.01, 0.02);
      },
    },
  },
  {
    id: 'magnet',
    name: '智慧磁铁',
    wackyType: 'magnet',
    body: 0xfacc15,
    accent: 0xdc2626,
    glow: 0x38bdf8,
    rim: 0x2563eb,
    createModel: () => new 智慧磁铁模型(),
    tagY: 2.85,
    ribbonColor: [0.22, 0.74, 0.97],
    heavyTheme: { ring: 0x38bdf8, halo: 0xef4444, chunks: [0xdc2626, 0x2563eb, 0xfacc15], scale: [1.15, 0.85, 1.05] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[0.22, 0.82, 1.0], [1.0, 0.22, 0.28]], s0: 0.34, s1: 0.08, grav: 4, life: 0.24, chance: 0.50, up: 2.5, spread: 3.0 },
    },
    audio: {
      idleRate: 4.0,
      stepRate: [3.2, 10.0, 1.4],
      skid: [1550, 820, 2.2, 0.11],
      windBoostVol: 0.14,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.024 + speedRatio * 0.056 + (boosting ? 0.038 : 0),
        freq: 280 + speedRatio * 560 + Math.sin(t * 14) * 35,
        q: 2.8,
      }),
      boostSfx: (a, kind) => {
        a.filteredTone(165, 620, kind === 'nitro' ? 0.36 : 0.22, 'sawtooth', 0.22, 1200, 'bandpass', 2.8);
        a.tone(860, 0.12, 'sine', 0.18, 1.35, 0.01);
        if (kind === 'double' || kind === 'nitro') {
          a.tone(1140, 0.16, 'sine', 0.18, 1.25, 0.09);
        }
        a.noiseBurst(kind === 'nitro' ? 0.48 : 0.24, 1800, 1.2, 0.30, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.04 : 0.94;
        a.tone(220 * p, 0.038, 'triangle', 0.09 * spK, 0.72);
        a.filteredTone(125 * p, 145 * p, 0.05, 'sawtooth', 0.08 * spK, 460, 'lowpass', 2.2);
        if (s % 4 === 0 || (boosting && s % 2 === 0)) {
          a.tone(920, 0.06, 'sine', 0.09, 1.15, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(74, 0.20, 'sine', 0.42, 0.45);
        a.noiseBurst(0.16, 340, 1.1, 0.30, 'lowpass', 0.7);
        a.filteredTone(780, 480, 0.11, 'triangle', 0.18, 1400, 'bandpass', 2.6, 0.015);
      },
    },
  },
  {
    id: 'boxtree',
    name: '雪松老师',
    wackyType: 'boxtree',
    body: 0x16803c,
    accent: 0x4ade80,
    glow: 0x22c55e,
    rim: 0xc25937,
    createModel: () => new 雪松老师模型(),
    tagY: 3.35,
    ribbonColor: [0.18, 0.85, 0.36],
    heavyTheme: { ring: 0x4ade80, halo: 0xfef08a, chunks: [0x15803d, 0xc25937, 0x8b5a2b], scale: [1.25, 0.85, 1.15] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: 'contactGround',
      driftParticle: { additive: false, colors: [[0.62, 0.32, 0.18], [0.36, 0.24, 0.14]], s0: 0.22, s1: 0.08, grav: 15, life: 0.26, chance: 0.48, up: 2.6, spread: 2.8 },
    },
    audio: {
      idleRate: 2.2,
      stepRate: [2.2, 6.2, 1.38],
      skid: [1450, 750, 1.8, 0.12],
      windBoostVol: 0.12,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.020 + speedRatio * 0.052 + (boosting ? 0.032 : 0),
        freq: 420 + speedRatio * 780,
        q: 1.6,
      }),
      boostSfx: (a, kind) => {
        const hits = kind === 'nitro' ? 3 : 2;
        for (let i = 0; i < hits; i++) {
          const d = i * 0.068;
          a.shovelClang({
            intensity: (kind === 'nitro' ? 1.0 : 0.85) * (1 - i * 0.14),
            pitch: (kind === 'nitro' ? 1.06 : 0.96) + i * 0.04,
            delay: d,
          });
        }
        a.noiseBurst(kind === 'nitro' ? 0.44 : 0.22, kind === 'nitro' ? 1550 : 1200, 1.4, 0.30, 'bandpass', 1.5);
      },
      stepSfx: (a, { step: s, spK }) => {
        const p = s % 2 === 0 ? 1.04 : 0.93;
        a.tone(72 * p, 0.062, 'sine', 0.12 * spK, 0.48);
        a.noiseBurst(0.028, 2100 * p, 1.6, 0.045 * spK, 'bandpass', 0.9);
      },
      landSfx: (a) => {
        a.tone(68, 0.22, 'sine', 0.36, 0.46);
        a.shovelClang({ intensity: 1.1, pitch: 0.94, delay: 0.008 });
        a.noiseBurst(0.14, 480, 1.1, 0.22, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'bighead',
    name: '漂浮大脑袋',
    wackyType: 'bighead',
    body: 0xf2b992,
    accent: 0x38bdf8,
    glow: 0x7dd3fc,
    rim: 0x2b1e16,
    createModel: () => new 漂浮大脑袋模型(),
    tagY: 3.18,
    ribbonColor: [0.36, 0.78, 1.0],
    heavyTheme: { ring: 0xfef08a, halo: 0x38bdf8, chunks: [0xf2b992, 0xfef08a, 0x38bdf8], scale: [1.3, 1.1, 1.25] },
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null, attackMode: 'spit', driftParticle: null },
    audio: {
      idleRate: 2.0,
      stepRate: [2.4, 5.2, 1.35],
      skid: [980, 560, 1.5, 0.09],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.022 + speedRatio * 0.052 + (boosting ? 0.042 : 0),
        freq: 260 + speedRatio * 480 + Math.sin(t * 9) * 35,
        q: 2.4,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(145, 360, 0.36, 'sawtooth', 0.26, 980, 'bandpass', 3.2, 0);
          a.filteredTone(260, 520, 0.28, 'triangle', 0.20, 1300, 'bandpass', 2.8, 0.08);
          a.noiseBurst(0.46, 1100, 1.2, 0.32, 'bandpass', 1.6);
        } else {
          a.filteredTone(180, 320, 0.20, 'triangle', 0.22, 860, 'bandpass', 3.0, 0);
          a.noiseBurst(0.24, 920, 1.4, 0.24, 'bandpass', 1.3);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.06 : 0.92;
        a.filteredTone(138 * p, 175 * p, 0.055, 'triangle', 0.08 * spK, 640, 'bandpass', 3.2);
        a.noiseBurst(0.04, 520 * p, 1.4, 0.055 * spK, 'bandpass', 1.1);
        if (boosting && s % 2 === 0) {
          a.filteredTone(240, 340, 0.07, 'sine', 0.09, 900, 'bandpass', 2.6, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(72, 0.20, 'sine', 0.38, 0.45);
        a.filteredTone(220, 95, 0.16, 'triangle', 0.24, 620, 'lowpass', 2.0, 0.01);
        a.noiseBurst(0.14, 380, 1.1, 0.24, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'girlhead',
    name: '漂浮女脑袋',
    wackyType: 'girlhead',
    body: 0xffe1d2,
    accent: 0xf43f5e,
    glow: 0xfb7185,
    rim: 0x462217,
    createModel: () => new 漂浮女脑袋模型(),
    tagY: 3.18,
    ribbonColor: [0.96, 0.36, 0.56],
    heavyTheme: { ring: 0xf43f5e, halo: 0xfef08a, chunks: [0xffe1d2, 0xf43f5e, 0xfef08a], scale: [1.25, 1.08, 1.2] },
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null, attackMode: 'kiss', driftParticle: null },
    audio: {
      idleRate: 2.2,
      stepRate: [2.6, 5.5, 1.35],
      skid: [1120, 680, 1.6, 0.08],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.020 + speedRatio * 0.048 + (boosting ? 0.040 : 0),
        freq: 330 + speedRatio * 520 + Math.sin(t * 10) * 38,
        q: 2.5,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(240, 560, 0.34, 'triangle', 0.24, 1280, 'bandpass', 3.0, 0);
          a.filteredTone(420, 780, 0.26, 'sine', 0.18, 1650, 'bandpass', 2.6, 0.07);
          a.noiseBurst(0.42, 1300, 1.2, 0.28, 'bandpass', 1.6);
        } else {
          a.filteredTone(260, 440, 0.18, 'sine', 0.20, 1100, 'bandpass', 2.8, 0);
          a.noiseBurst(0.22, 1100, 1.4, 0.20, 'bandpass', 1.3);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.12 : 0.96;
        a.filteredTone(210 * p, 270 * p, 0.05, 'sine', 0.075 * spK, 860, 'bandpass', 3.0);
        a.noiseBurst(0.035, 680 * p, 1.4, 0.045 * spK, 'bandpass', 1.1);
        if (boosting && s % 2 === 0) {
          a.filteredTone(340, 490, 0.065, 'sine', 0.085, 1180, 'bandpass', 2.6, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(86, 0.18, 'sine', 0.34, 0.42);
        a.filteredTone(290, 130, 0.14, 'triangle', 0.20, 780, 'lowpass', 2.0, 0.01);
        a.noiseBurst(0.12, 460, 1.1, 0.20, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'horseman',
    name: '半马人',
    wackyType: 'horseman',
    body: 0xeab38f,
    accent: 0x7c3f1d,
    glow: 0xdc2626,
    rim: 0x1a1412,
    createModel: () => new 半马人模型(),
    tagY: 2.95,
    ribbonColor: [0.86, 0.32, 0.18],
    heavyTheme: { ring: 0xdc2626, halo: 0xf59e0b, chunks: [0xeab38f, 0x7c3f1d, 0xdc2626], scale: [1.3, 1.0, 1.4] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: 'horseStomp',
      sprintSparksMode: null,
      sparkDustRgb: [0.78, 0.68, 0.54],
      driftParticle: { additive: false, colors: [[0.56, 0.44, 0.32], [0.84, 0.74, 0.60]], s0: 0.34, s1: 0.11, grav: 12, life: 0.28, chance: 0.55, up: 2.2, spread: 3.4 },
    },
    audio: {
      idleRate: 2.8,
      stepRate: [3.2, 8.6, 1.5],
      skid: [960, 520, 1.8, 0.11],
      windBoostVol: 0.18,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(580, 940, 0.14, 'sawtooth', 0.18, 1700, 'bandpass', 3.4, 0);
          a.filteredTone(920, 440, 0.28, 'sawtooth', 0.20, 1450, 'bandpass', 3.2, 0.11);
          a.noiseBurst(0.45, 920, 1.1, 0.32, 'bandpass', 1.5);
        } else {
          a.filteredTone(420, 680, 0.12, 'sawtooth', 0.16, 1400, 'bandpass', 3.2, 0);
          a.noiseBurst(0.22, 820, 1.3, 0.24, 'bandpass', 1.2);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        // 四拍子真马蹄声节奏：前掌清脆轻拍 + 后脚跟沉闷厚踏
        const isHind = s % 4 < 2;
        const f0 = isHind ? 115 : 175;
        const dur = isHind ? 0.068 : 0.048;
        a.filteredTone(f0, f0 * 0.56, dur, 'triangle', (isHind ? 0.16 : 0.11) * spK, isHind ? 480 : 780, 'lowpass', 2.4);
        a.noiseBurst(0.036, isHind ? 340 : 620, 1.3, 0.065 * spK, 'bandpass', 1.1);
        if (boosting && s % 4 === 0) {
          a.noiseBurst(0.07, 1100, 1.5, 0.07, 'bandpass', 1.4, 0.02);
        }
      },
      landSfx: (a) => {
        a.tone(72, 0.22, 'sine', 0.40, 0.50);
        a.filteredTone(190, 88, 0.15, 'triangle', 0.24, 520, 'lowpass', 2.0, 0.01);
        a.noiseBurst(0.14, 420, 1.1, 0.26, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'skeleton',
    name: '暴走骷髅',
    wackyType: 'skeleton',
    body: 0xefe7d6,
    accent: 0xdc2626,
    glow: 0xff3b1f,
    rim: 0x3b3228,
    createModel: () => new 暴走骷髅模型(),
    tagY: 2.55,
    ribbonColor: [0.98, 0.35, 0.14],
    heavyTheme: { ring: 0xff4500, halo: 0xfef3c7, chunks: [0xefe7d6, 0xdc2626, 0xff5722], scale: [1.3, 0.55, 0.65] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.84, 0.78, 0.68],
      driftParticle: { additive: false, colors: [[0.86, 0.80, 0.68], [0.92, 0.34, 0.14]], s0: 0.24, s1: 0.08, grav: 13, life: 0.26, chance: 0.48, up: 2.5, spread: 2.9 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.8, 9.8, 1.32],
      skid: [1750, 820, 2.5, 0.10],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        const steps = kind === 'nitro' ? 7 : kind === 'double' ? 5 : 3;
        for (let i = 0; i < steps; i++) {
          const d = i * 0.048;
          a.filteredTone(720 + i * 70, 410, 0.036, 'triangle', 0.20, 1850, 'bandpass', 3.4, d);
          a.filteredTone(1350 + i * 95, 860, 0.025, 'square', 0.09, 2400, 'highpass', 1.6, d + 0.012);
        }
        a.noiseBurst(kind === 'nitro' ? 0.45 : 0.22, 1650, 1.2, 0.30, 'bandpass', 2.0);
      },
      stepSfx: (a, { step: s, speedRatio, spK }) => {
        const lr = s % 2 === 0 ? 1.07 : 0.92;
        const fastVol = 0.12 + Math.min(0.08, speedRatio * 0.07);
        a.filteredTone(640 * lr, 360 * lr, 0.034, 'triangle', fastVol, 1650, 'bandpass', 3.6);
        a.filteredTone(1240 * lr, 780 * lr, 0.024, 'square', 0.055 * spK, 2200, 'highpass', 1.5, 0.01);
        a.noiseBurst(0.024, 1950 * lr, 1.5, 0.06 * spK, 'bandpass', 0.7);
      },
      landSfx: (a) => {
        a.tone(92, 0.18, 'sine', 0.36, 0.52);
        a.filteredTone(680, 320, 0.06, 'triangle', 0.22, 1600, 'bandpass', 3.2, 0.01);
        a.filteredTone(1180, 640, 0.045, 'square', 0.10, 2100, 'highpass', 1.4, 0.03);
        a.noiseBurst(0.14, 520, 1.1, 0.24, 'lowpass');
      },
    },
  },
  {
    id: 'coconut',
    name: '椰子保龄球',
    wackyType: 'coconut',
    body: 0x5c3317,
    accent: 0xf7eed8,
    glow: 0xf59e0b,
    rim: 0x261308,
    createModel: () => new 椰子保龄球模型(),
    tagY: 3.30,
    ribbonColor: [0.96, 0.62, 0.08],
    heavyTheme: { ring: 0xf59e0b, halo: 0xf7eed8, chunks: [0x5c3317, 0xf7eed8, 0xf59e0b], scale: [0.92, 0.92, 0.92] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.88, 0.78, 0.62],
      driftParticle: { additive: false, colors: [[0.42, 0.24, 0.12], [0.96, 0.92, 0.82]], s0: 0.26, s1: 0.08, grav: 15, life: 0.26, chance: 0.52, up: 2.8, spread: 3.1 },
    },
    audio: {
      idleRate: 3.0,
      stepRate: [2.6, 8.2, 1.38],
      skid: [860, 460, 1.8, 0.12],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        const knocks = kind === 'nitro' ? 4 : 2;
        for (let i = 0; i < knocks; i++) {
          a.filteredTone(340 + i * 45, 220, 0.055, 'triangle', 0.26, 980, 'bandpass', 4.2, i * 0.065);
        }
        a.filteredTone(95, 168, kind === 'nitro' ? 0.34 : 0.20, 'sine', 0.28, 420, 'lowpass', 2.0, 0.02);
        a.noiseBurst(kind === 'nitro' ? 0.42 : 0.20, 680, 1.2, 0.24, 'bandpass', 1.4);
      },
      stepSfx: (a, { step: s, speedRatio, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.05 : 0.93;
        a.filteredTone(310 * p, 195 * p, 0.042, 'triangle', 0.14 * spK, 880, 'bandpass', 4.0);
        a.tone(82 * p, 0.065, 'sine', (0.11 + Math.min(0.06, speedRatio * 0.05)) * spK, 0.42);
        if (boosting && s % 2 === 0) {
          a.filteredTone(420, 260, 0.045, 'triangle', 0.12, 1100, 'bandpass', 3.8, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(74, 0.22, 'sine', 0.44, 0.48);
        a.filteredTone(330, 185, 0.075, 'triangle', 0.28, 920, 'bandpass', 4.0, 0.01);
        a.noiseBurst(0.14, 420, 1.1, 0.24, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'paperboy',
    name: '纸札弟',
    wackyType: 'paperboy',
    body: 0x1b377c,
    accent: 0xeab308,
    glow: 0x2dd4bf,
    rim: 0x0f172a,
    createModel: () => new 纸札弟模型(),
    tagY: 2.92,
    ribbonColor: [0.18, 0.84, 0.76],
    heavyTheme: { ring: 0x2dd4bf, halo: 0xeab308, chunks: [0xf7dce0, 0x1b377c, 0x2dd4bf], scale: [1.05, 1.1, 0.95] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: null,
    },
    audio: {
      idleRate: 1.8,
      stepRate: [2.2, 4.8, 1.3],
      skid: [1420, 760, 2.2, 0.08],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.022 + speedRatio * 0.052 + (boosting ? 0.044 : 0),
        freq: 360 + speedRatio * 540 + Math.sin(t * 7.2) * 44,
        q: 3.1,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(310, 620, 0.34, 'triangle', 0.22, 1450, 'bandpass', 3.4, 0);
          a.filteredTone(520, 960, 0.28, 'sine', 0.16, 1850, 'bandpass', 3.2, 0.07);
          a.noiseBurst(0.42, 1600, 1.4, 0.28, 'bandpass', 1.8);
        } else {
          a.filteredTone(260, 440, 0.20, 'triangle', 0.18, 1180, 'bandpass', 3.2, 0);
          a.noiseBurst(0.22, 1380, 1.5, 0.20, 'bandpass', 1.4);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.08 : 0.92;
        a.noiseBurst(0.048, 1450 * p, 1.7, 0.068 * spK, 'bandpass', 1.2);
        a.filteredTone(190 * p, 260 * p, 0.045, 'triangle', 0.062 * spK, 920, 'bandpass', 3.5);
        if (boosting && s % 2 === 0) {
          a.filteredTone(420, 610, 0.06, 'sine', 0.08, 1420, 'bandpass', 3.0, 0.01);
        }
      },
      landSfx: (a) => {
        a.filteredTone(260, 120, 0.14, 'triangle', 0.22, 760, 'bandpass', 2.6, 0.01);
        a.noiseBurst(0.11, 1180, 1.4, 0.20, 'bandpass', 0.9);
      },
    },
  },
  {
    id: 'blackcat',
    name: '心狠手辣喵',
    wackyType: 'blackcat',
    body: 0x11131a,
    accent: 0x9f1239,
    glow: 0xfacc15,
    rim: 0x1e293b,
    createModel: () => new 心狠手辣喵模型(),
    tagY: 2.55,
    ribbonColor: [0.62, 0.07, 0.22],
    heavyTheme: { ring: 0x9f1239, halo: 0xfacc15, chunks: [0x11131a, 0x9f1239, 0xdbeafe], scale: [1.0, 0.9, 1.05] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[0.88, 0.11, 0.28], [0.98, 0.80, 0.08]], s0: 0.30, s1: 0.06, grav: 4, life: 0.20, chance: 0.45, up: 2.0, spread: 2.4 },
    },
    audio: {
      idleRate: 2.6,
      stepRate: [3.2, 8.6, 1.5],
      skid: [1850, 980, 2.8, 0.09],
      windBoostVol: 0.14,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.018 + speedRatio * 0.048 + (boosting ? 0.04 : 0),
        freq: 420 + speedRatio * 740 + (boosting ? 260 : 0),
        q: 2.6,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(780, 2100, 0.16, 'triangle', 0.20, 2600, 'bandpass', 4.5, 0);
          a.filteredTone(960, 2400, 0.18, 'triangle', 0.18, 2800, 'bandpass', 4.2, 0.07);
          a.noiseBurst(0.36, 1800, 1.4, 0.26, 'bandpass', 1.6);
        } else {
          a.filteredTone(680, 1750, 0.14, 'triangle', 0.17, 2200, 'bandpass', 4.0, 0);
          a.noiseBurst(0.18, 1500, 1.5, 0.18, 'bandpass', 1.3);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.08 : 0.94;
        a.noiseBurst(0.032, 960 * p, 1.8, 0.07 * spK, 'bandpass', 1.0);
        a.tone(118 * p, 0.04, 'sine', 0.075 * spK, 0.3);
        if (boosting && s % 2 === 0) {
          a.filteredTone(1240, 2100, 0.045, 'triangle', 0.09, 2500, 'bandpass', 4.2, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(92, 0.12, 'sine', 0.24, 0.35);
        a.noiseBurst(0.08, 920, 1.5, 0.16, 'bandpass', 0.8);
      },
    },
  },
  {
    id: 'stagbeetle',
    name: '巨锹神',
    wackyType: 'stagbeetle',
    body: 0xeab308,
    accent: 0xfacc15,
    glow: 0xfde047,
    rim: 0x24170c,
    createModel: () => new 巨锹神模型(),
    tagY: 2.85,
    ribbonColor: [0.96, 0.78, 0.08],
    heavyTheme: { ring: 0xfacc15, halo: 0xfef08a, chunks: [0xeab308, 0xfacc15, 0x422006], scale: [1.35, 0.72, 1.35] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[0.98, 0.82, 0.08], [0.70, 0.45, 0.06]], s0: 0.34, s1: 0.08, grav: 8, life: 0.24, chance: 0.50, up: 2.4, spread: 2.8 },
    },
    audio: {
      idleRate: 3.0,
      stepRate: [4.2, 11.0, 1.45],
      skid: [1320, 640, 2.2, 0.11],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.022 + speedRatio * 0.055 + (boosting ? 0.05 : 0),
        freq: 165 + speedRatio * 240 + Math.sin(t * 26) * 28,
        q: 2.8,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(145, 290, 0.34, 'sawtooth', 0.26, 540, 'bandpass', 3.4, 0);
          a.filteredTone(780, 360, 0.08, 'square', 0.14, 1500, 'bandpass', 3.0, 0.01);
          a.noiseBurst(0.42, 920, 1.3, 0.28, 'bandpass', 1.6);
        } else {
          a.filteredTone(620, 280, 0.07, 'square', 0.14, 1300, 'bandpass', 2.8, 0);
          a.tone(110, 0.16, 'triangle', 0.22, 0.52, 0.02);
          a.noiseBurst(0.20, 1100, 1.4, 0.20, 'bandpass', 1.3);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.08 : 0.92;
        a.filteredTone(540 * p, 310 * p, 0.028, 'triangle', 0.09 * spK, 1350, 'bandpass', 2.8);
        a.tone(86 * p, 0.048, 'sine', 0.10 * spK, 0.38);
        if (boosting && s % 2 === 0) {
          a.filteredTone(155, 210, 0.055, 'sawtooth', 0.10, 460, 'bandpass', 3.2, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(76, 0.18, 'sine', 0.38, 0.45);
        a.filteredTone(480, 220, 0.06, 'triangle', 0.22, 1100, 'bandpass', 2.4, 0.01);
        a.noiseBurst(0.12, 640, 1.2, 0.22, 'lowpass', 0.8);
      },
    },
  },
  {
    id: 'dungbeetle',
    name: '史太郎',
    wackyType: 'dungbeetle',
    body: 0x1e3522,
    accent: 0x7c4e22,
    glow: 0xa3e635,
    rim: 0x142619,
    createModel: () => new 史太郎模型(),
    tagY: 2.95,
    ribbonColor: [0.56, 0.72, 0.20],
    heavyTheme: { ring: 0x7c4e22, halo: 0xa3e635, chunks: [0x6b421c, 0x1e3522, 0xd9b648], scale: [1.35, 0.85, 1.35] },
    fx: {
      boostMode: 'poop',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.55, 0.38, 0.18],
      driftParticle: { additive: false, colors: [[0.48, 0.30, 0.12], [0.68, 0.56, 0.22]], s0: 0.28, s1: 0.10, grav: 16, life: 0.30, chance: 0.55, up: 2.6, spread: 3.0 },
    },
    audio: {
      idleRate: 2.8,
      stepRate: [3.8, 10.2, 1.42],
      skid: [920, 460, 2.0, 0.12],
      windBoostVol: 0.12,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.020 + speedRatio * 0.052 + (boosting ? 0.042 : 0),
        freq: 145 + speedRatio * 210 + Math.sin(t * 22) * 24,
        q: 2.5,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(135, 255, 0.32, 'sawtooth', 0.24, 520, 'bandpass', 3.2, 0);
          a.tone(86, 0.22, 'sine', 0.28, 0.55, 0.02);
          a.noiseBurst(0.38, 760, 1.3, 0.26, 'bandpass', 1.5);
        } else {
          a.filteredTone(160, 260, 0.16, 'triangle', 0.20, 620, 'bandpass', 2.8, 0);
          a.noiseBurst(0.18, 680, 1.4, 0.18, 'bandpass', 1.2);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.06 : 0.92;
        a.tone(82 * p, 0.058, 'sine', 0.13 * spK, 0.45);
        a.noiseBurst(0.036, 480 * p, 1.6, 0.075 * spK, 'bandpass', 0.8);
        if (boosting && s % 2 === 0) {
          a.filteredTone(145, 195, 0.055, 'sawtooth', 0.09, 440, 'bandpass', 3.0, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(72, 0.22, 'sine', 0.40, 0.48);
        a.noiseBurst(0.16, 420, 1.3, 0.28, 'lowpass', 0.7);
      },
    },
  },
  {
    id: 'tiandongbao',
    name: '天冬宝',
    wackyType: 'tiandongbao',
    body: 0x7dd3fc,
    accent: 0xe0f2fe,
    glow: 0x38bdf8,
    rim: 0x0284c7,
    createModel: () => new 天冬宝模型(),
    tagY: 2.35,
    ribbonColor: [0.35, 0.82, 0.98],
    heavyTheme: { ring: 0x38bdf8, halo: 0xe0f2fe, chunks: [0x7dd3fc, 0x38bdf8, 0xf8fcff], scale: [1.05, 0.95, 1.05] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: 'frostTrail',
      sprintSparksMode: null,
      sparkDustRgb: [0.76, 0.92, 1.0],
      driftParticle: { additive: true, colors: [[0.55, 0.88, 1.0], [0.92, 0.98, 1.0]], s0: 0.28, s1: 0.06, grav: 2, life: 0.24, chance: 0.48, up: 2.2, spread: 2.6 },
    },
    audio: {
      idleRate: 2.2,
      stepRate: [2.4, 6.2, 1.35],
      skid: [2100, 1300, 2.8, 0.075],
      windBoostVol: 0.14,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.018 + speedRatio * 0.044 + (boosting ? 0.036 : 0),
        freq: 620 + speedRatio * 680 + Math.sin(t * 9.2) * 55,
        q: 3.4,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.filteredTone(784, 1046, 0.14, 'sine', 0.16, 2600, 'bandpass', 3.4, 0);
          a.filteredTone(1046, 1318, 0.16, 'sine', 0.16, 2800, 'bandpass', 3.4, 0.06);
          a.filteredTone(1318, 1568, 0.20, 'triangle', 0.14, 3000, 'bandpass', 3.0, 0.12);
          a.noiseBurst(0.36, 2200, 1.2, 0.20, 'bandpass', 1.6);
        } else {
          a.filteredTone(659, 988, 0.15, 'sine', 0.15, 2200, 'bandpass', 3.2, 0);
          a.filteredTone(988, 1175, 0.14, 'triangle', 0.12, 2400, 'bandpass', 3.0, 0.05);
          a.noiseBurst(0.18, 1850, 1.3, 0.14, 'bandpass', 1.3);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const notes = [587, 659, 784, 880];
        const f = notes[s % notes.length];
        a.filteredTone(f, f * 1.04, 0.055, 'sine', 0.065 * spK, 2200, 'bandpass', 3.6);
        a.noiseBurst(0.032, 2400, 1.6, 0.045 * spK, 'bandpass', 1.1);
        if (boosting && s % 2 === 0) {
          a.filteredTone(f * 1.5, f * 1.6, 0.065, 'sine', 0.065, 2800, 'bandpass', 3.8, 0.015);
        }
      },
      landSfx: (a) => {
        a.tone(520, 0.14, 'sine', 0.18, 0.72);
        a.noiseBurst(0.11, 1450, 1.3, 0.14, 'lowpass', 0.8);
      },
    },
  },
  {
    id: 'wooddoll',
    name: '木娃娃',
    wackyType: 'wooddoll',
    body: 0xf2cfa0,
    accent: 0xd4af37,
    glow: 0xfbbf24,
    rim: 0x7c4a24,
    createModel: () => new 木娃娃模型(),
    tagY: 2.08,
    ribbonColor: [0.96, 0.74, 0.16],
    heavyTheme: { ring: 0xfbbf24, halo: 0xfef08a, chunks: [0xf2cfa0, 0xd4af37, 0xef4444], scale: [0.95, 0.75, 0.95] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.88, 0.74, 0.52],
      driftParticle: { additive: false, colors: [[0.82, 0.56, 0.24], [0.96, 0.82, 0.52]], s0: 0.18, s1: 0.06, grav: 14, life: 0.24, chance: 0.45, up: 2.4, spread: 2.6 },
    },
    audio: {
      idleRate: 4.5,
      stepRate: [3.6, 12.2, 1.35],
      skid: [1650, 780, 2.4, 0.09],
      windBoostVol: 0.12,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => {
        const ticks = kind === 'nitro' ? 8 : kind === 'double' ? 5 : 4;
        for (let i = 0; i < ticks; i++) {
          const d = i * 0.042;
          a.filteredTone(720 + i * 55, 420, 0.03, 'triangle', 0.18, 1800, 'bandpass', 3.4, d);
          a.filteredTone(1450 + i * 90, 920, 0.022, 'square', 0.09, 2500, 'highpass', 1.5, d + 0.01);
        }
        a.noiseBurst(kind === 'nitro' ? 0.36 : 0.18, 1500, 1.2, 0.22, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, speedRatio, spK }) => {
        const lr = s % 2 === 0 ? 1.12 : 0.94;
        const fastVol = 0.10 + Math.min(0.06, speedRatio * 0.05);
        a.filteredTone(680 * lr, 360 * lr, 0.032, 'triangle', fastVol, 1750, 'bandpass', 3.8);
        a.tone(185 * lr, 0.04, 'sine', 0.09 * spK, 0.45);
        if (s % 3 === 0) {
          a.filteredTone(1580, 1120, 0.018, 'square', 0.045, 2400, 'highpass', 1.4, 0.012);
        }
      },
      landSfx: (a) => {
        a.tone(140, 0.14, 'sine', 0.28, 0.5);
        a.filteredTone(640, 320, 0.055, 'triangle', 0.18, 1500, 'bandpass', 3.2, 0.01);
      },
    },
  },
  {
    id: 'thunderdragon',
    name: '电光独龙',
    wackyType: 'thunderdragon',
    body: 0x2563eb,
    accent: 0x38bdf8,
    glow: 0x7dd3fc,
    rim: 0x1e3a8a,
    createModel: () => new 电光独龙模型(),
    tagY: 2.65,
    ribbonColor: [0.22, 0.74, 1.0],
    heavyTheme: { ring: 0x38bdf8, halo: 0xe0f2fe, chunks: [0x2563eb, 0x38bdf8, 0x132240], scale: [1.3, 0.8, 1.3] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.46, 0.36, 0.24],
      driftParticle: { additive: true, colors: [[0.22, 0.78, 1.0], [0.85, 0.96, 1.0]], s0: 0.34, s1: 0.08, grav: 10, life: 0.24, chance: 0.52, up: 2.8, spread: 3.0 },
    },
    audio: {
      idleRate: 2.8,
      stepRate: [3.2, 9.6, 1.42],
      skid: [1480, 720, 2.2, 0.11],
      windBoostVol: 0.16,
      boostKind: 'standard',
      glide: (speedRatio, boosting, t) => ({
        vol: 0.024 + speedRatio * 0.058 + (boosting ? 0.048 : 0),
        freq: 220 + speedRatio * 480 + Math.sin(t * 24) * 45,
        q: 2.6,
      }),
      boostSfx: (a, kind) => {
        if (kind === 'nitro') {
          a.tone(64, 0.30, 'sine', 0.42, 0.45);
          a.filteredTone(1120, 320, 0.18, 'sawtooth', 0.24, 2400, 'bandpass', 3.4, 0.01);
          a.filteredTone(1680, 480, 0.22, 'square', 0.16, 2800, 'bandpass', 3.2, 0.06);
          a.noiseBurst(0.48, 1800, 1.2, 0.36, 'bandpass', 1.8);
        } else {
          a.tone(82, 0.16, 'sine', 0.30, 0.48);
          a.filteredTone(780, 290, 0.12, 'sawtooth', 0.18, 1900, 'bandpass', 3.0, 0.01);
          a.noiseBurst(0.24, 1250, 1.3, 0.22, 'bandpass', 1.4);
        }
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        const p = s % 2 === 0 ? 1.04 : 0.92;
        a.tone(68 * p, 0.075, 'sine', 0.16 * spK, 0.44);
        a.noiseBurst(0.036, 360 * p, 1.4, 0.10 * spK, 'lowpass', 0.7);
        if (boosting || s % 4 === 0) {
          a.filteredTone(860 * p, 420 * p, 0.042, 'sawtooth', 0.08 * spK, 2100, 'bandpass', 3.4, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(62, 0.24, 'sine', 0.44, 0.46);
        a.noiseBurst(0.20, 340, 1.2, 0.32, 'lowpass', 0.7);
        a.filteredTone(920, 360, 0.09, 'sawtooth', 0.16, 2200, 'bandpass', 3.2, 0.02);
      },
    },
  },
  {
    id: 'spincursor',
    name: '转转光标',
    wackyType: 'spincursor',
    body: 0xfafcff,
    accent: 0x0d1017,
    glow: 0x38bdf8,
    rim: 0x0d1017,
    createModel: () => new 转转光标模型(),
    tagY: 2.28,
    ribbonColor: [0.92, 0.96, 1.0],
    heavyTheme: { ring: 0x38bdf8, halo: 0xffffff, chunks: [0xfafcff, 0x0d1017, 0x38bdf8], scale: [1.0, 0.9, 1.0] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      sparkDustRgb: [0.82, 0.88, 0.96],
      driftParticle: { additive: true, colors: [[0.92, 0.98, 1.0], [0.22, 0.74, 1.0]], s0: 0.24, s1: 0.06, grav: 12, life: 0.22, chance: 0.48, up: 2.2, spread: 2.5 },
    },
    audio: {
      idleRate: 4.4,
      stepRate: [3.6, 11.4, 1.38],
      skid: [1850, 880, 2.5, 0.09],
      windBoostVol: 0.14,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.018 + speedRatio * 0.048 + (boosting ? 0.036 : 0),
        freq: 360 + speedRatio * 680 + (boosting ? 240 : 0),
        q: 2.4,
      }),
      boostSfx: (a, kind) => {
        // 清脆鼠标点击+拉弓嗡鸣
        a.filteredTone(1480, 2240, 0.045, 'square', 0.16, 2600, 'bandpass', 3.2);
        a.filteredTone(220, kind === 'nitro' ? 680 : 480, kind === 'nitro' ? 0.34 : 0.18, 'triangle', 0.24, 1600, 'bandpass', 2.4, 0.02);
        a.noiseBurst(kind === 'nitro' ? 0.38 : 0.18, 1750, 1.2, 0.22, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, speedRatio, spK }) => {
        const hi = s % 2 === 0;
        a.filteredTone(hi ? 1320 : 1060, hi ? 840 : 680, 0.024, 'square', 0.065 + Math.min(0.05, speedRatio * 0.04), 2400, 'bandpass', 3.5);
        a.tone(hi ? 175 : 155, 0.04, 'sine', 0.09 * spK, 0.45);
      },
      landSfx: (a) => {
        a.tone(135, 0.14, 'sine', 0.30, 0.48);
        a.filteredTone(1240, 620, 0.048, 'square', 0.14, 2200, 'bandpass', 3.0, 0.01);
      },
    },
  },
  {
    id: 'panda',
    name: '熊猫警察',
    wackyType: 'panda',
    body: 0xf8fafc,
    accent: 0x1e3a8a,
    glow: 0x3b82f6,
    rim: 0x111317,
    selectable: false,
    createModel: () => new 熊猫警察模型(),
    tagY: 3.15,
    ribbonColor: [0.22, 0.52, 1.0],
    heavyTheme: { ring: 0x3b82f6, halo: 0xff1e38, chunks: [0xf8fafc, 0x1e3a8a, 0xff1e38], scale: [1.3, 1.05, 1.2] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[1.0, 0.18, 0.26], [0.22, 0.56, 1.0]], s0: 0.36, s1: 0.08, grav: 5, life: 0.24, chance: 0.52, up: 2.6, spread: 2.8 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.8, 8.0, 1.45],
      skid: [1480, 850, 2.4, 0.12],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.026 + speedRatio * 0.064 + (boosting ? 0.04 : 0),
        freq: 480 + speedRatio * 920 + (boosting ? 280 : 0),
        q: 2.0,
      }),
      boostSfx: (a, kind) => {
        a.filteredTone(210, 560, kind === 'nitro' ? 0.36 : 0.22, 'sawtooth', 0.22, 1300, 'lowpass', 2.0);
        const chirps = kind === 'nitro' ? 4 : 2;
        for (let i = 0; i < chirps; i++) {
          a.filteredTone(i % 2 === 0 ? 980 : 720, i % 2 === 0 ? 890 : 790, 0.11, 'triangle', 0.20, 2200, 'bandpass', 2.8, i * 0.11);
        }
        a.noiseBurst(kind === 'nitro' ? 0.52 : 0.24, 1500, 1.1, 0.34, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        a.filteredTone(165, 220, 0.06, 'sawtooth', 0.10 * spK, 760, 'lowpass', 2.2);
        if (s % 2 === 0 || boosting) {
          const hi = s % 4 === 0;
          a.filteredTone(hi ? 940 : 690, hi ? 880 : 740, 0.075, 'triangle', 0.11, 2100, 'bandpass', 3.0, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(86, 0.20, 'sine', 0.42, 0.48);
        a.noiseBurst(0.16, 480, 1.2, 0.32, 'lowpass', 0.7);
        a.filteredTone(920, 720, 0.10, 'triangle', 0.16, 2000, 'bandpass', 2.6, 0.02);
      },
    },
  },
  {
    id: 'bear',
    name: '狗熊警官',
    wackyType: 'bear',
    body: 0x734522,
    accent: 0x1e3a8a,
    glow: 0x3b82f6,
    rim: 0x111317,
    selectable: false,
    createModel: () => new 狗熊警官模型(),
    tagY: 3.15,
    ribbonColor: [0.22, 0.52, 1.0],
    heavyTheme: { ring: 0x3b82f6, halo: 0xff1e38, chunks: [0x734522, 0x1e3a8a, 0xff1e38], scale: [1.3, 1.05, 1.2] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: true, colors: [[1.0, 0.18, 0.26], [0.22, 0.56, 1.0]], s0: 0.36, s1: 0.08, grav: 5, life: 0.24, chance: 0.52, up: 2.6, spread: 2.8 },
    },
    audio: {
      idleRate: 4.2,
      stepRate: [2.8, 8.0, 1.45],
      skid: [1480, 850, 2.4, 0.12],
      windBoostVol: 0.15,
      boostKind: 'standard',
      glide: (speedRatio, boosting) => ({
        vol: 0.026 + speedRatio * 0.064 + (boosting ? 0.04 : 0),
        freq: 480 + speedRatio * 920 + (boosting ? 280 : 0),
        q: 2.0,
      }),
      boostSfx: (a, kind) => {
        a.filteredTone(210, 560, kind === 'nitro' ? 0.36 : 0.22, 'sawtooth', 0.22, 1300, 'lowpass', 2.0);
        const chirps = kind === 'nitro' ? 4 : 2;
        for (let i = 0; i < chirps; i++) {
          a.filteredTone(i % 2 === 0 ? 980 : 720, i % 2 === 0 ? 890 : 790, 0.11, 'triangle', 0.20, 2200, 'bandpass', 2.8, i * 0.11);
        }
        a.noiseBurst(kind === 'nitro' ? 0.52 : 0.24, 1500, 1.1, 0.34, 'bandpass', 1.8);
      },
      stepSfx: (a, { step: s, spK, boosting }) => {
        a.filteredTone(165, 220, 0.06, 'sawtooth', 0.10 * spK, 760, 'lowpass', 2.2);
        if (s % 2 === 0 || boosting) {
          const hi = s % 4 === 0;
          a.filteredTone(hi ? 940 : 690, hi ? 880 : 740, 0.075, 'triangle', 0.11, 2100, 'bandpass', 3.0, 0.01);
        }
      },
      landSfx: (a) => {
        a.tone(86, 0.20, 'sine', 0.42, 0.48);
        a.noiseBurst(0.16, 480, 1.2, 0.32, 'lowpass', 0.7);
        a.filteredTone(920, 720, 0.10, 'triangle', 0.16, 2000, 'bandpass', 2.6, 0.02);
      },
    },
  },
  // ---------- MOBA 野怪（不可选用，等级从大到小） ----------
  ...[
    { id: 'npc_stone_golem', name: '肥石巨人', body: 0x57534e, accent: 0xf59e0b, glow: 0xf59e0b, rim: 0x292524, tagY: 3.3, npcRole: 'jungle', npcTier: 10, createModel: () => new 肥石巨人模型() },
    { id: 'npc_dung_wyrm', name: '粪海狂蛆', body: 0xe7d39a, accent: 0x84cc16, glow: 0xa3e635, rim: 0x4a3519, tagY: 2.8, npcRole: 'jungle', npcTier: 9, createModel: () => new 粪海狂蛆模型() },
    { id: 'npc_lava_barrel', name: '熔岩油桶怪', body: 0xb91c1c, accent: 0xf97316, glow: 0xf97316, rim: 0x27272a, tagY: 2.5, npcRole: 'jungle', npcTier: 8, createModel: () => new 熔岩油桶怪模型() },
    { id: 'npc_frost_fridge', name: '雪花冰箱精', body: 0x0284c7, accent: 0x7dd3fc, glow: 0x38bdf8, rim: 0x082f49, tagY: 2.5, npcRole: 'jungle', npcTier: 7, createModel: () => new 雪花冰箱精模型() },
    { id: 'npc_skull_buffalo', name: '骷髅野牛', body: 0xe2d5b8, accent: 0xef4444, glow: 0xf59e0b, rim: 0x44403c, tagY: 2.25, npcRole: 'jungle', npcTier: 6, createModel: () => new 骷髅野牛模型() },
    { id: 'npc_pangolin', name: '穿山甲', body: 0x9a5b25, accent: 0xd6b07c, glow: 0xfbbf24, rim: 0x451a03, tagY: 1.9, npcRole: 'jungle', npcTier: 5, createModel: () => new 穿山甲模型() },
    { id: 'npc_red_mushroom', name: '红豆小蘑菇', body: 0xdc2626, accent: 0xfef3c7, glow: 0xfb7185, rim: 0x7f1d1d, tagY: 1.7, npcRole: 'jungle', npcTier: 4, createModel: () => new 红豆小蘑菇模型() },
    { id: 'npc_gold_clam', name: '金钱贝贝', body: 0xfdba74, accent: 0xfacc15, glow: 0xfde047, rim: 0x9a3412, tagY: 1.5, npcRole: 'jungle', npcTier: 3, createModel: () => new 金钱贝贝模型() },
    { id: 'npc_fly_boss', name: '苍蝇组长', body: 0x14532d, accent: 0xef4444, glow: 0xf87171, rim: 0x052e16, tagY: 1.8, npcRole: 'jungle', npcTier: 2, createModel: () => new 苍蝇组长模型() },
    { id: 'npc_fly_egg', name: '苍蝇蛋', body: 0xfef9c3, accent: 0x65a30d, glow: 0xa3e635, rim: 0x3f6212, tagY: 1.35, npcRole: 'jungle', npcTier: 1, createModel: () => new 苍蝇蛋模型() },
    // ---------- MOBA 蓝色小兵套装（不可选用，蓝白配色） ----------
    { id: 'npc_blue_gundam', name: '蓝高达战士', body: 0x2563eb, accent: 0xf8fafc, glow: 0x38bdf8, rim: 0x1e3a8a, tagY: 2.42, npcRole: 'minion_blue', npcTier: 4, createModel: () => new 蓝高达战士模型() },
    { id: 'npc_blue_gunship', name: '蓝射炮飞船', body: 0x2563eb, accent: 0xf8fafc, glow: 0x38bdf8, rim: 0x1e3a8a, tagY: 1.75, npcRole: 'minion_blue', npcTier: 3, createModel: () => new 蓝射炮飞船模型() },
    { id: 'npc_blue_shield', name: '蓝光剑卫士', body: 0x2563eb, accent: 0xf8fafc, glow: 0x60a5fa, rim: 0x1e3a8a, tagY: 1.65, npcRole: 'minion_blue', npcTier: 2, createModel: () => new 蓝光剑卫士模型() },
    { id: 'npc_blue_tesla', name: '蓝磁暴兵', body: 0x2563eb, accent: 0xf8fafc, glow: 0x38bdf8, rim: 0x1e3a8a, tagY: 1.65, npcRole: 'minion_blue', npcTier: 1, createModel: () => new 蓝磁暴兵模型() },
    // ---------- MOBA 红色小兵套装（不可选用，红黑配色） ----------
    { id: 'npc_red_rex', name: '红暴龙骑士', body: 0xdc2626, accent: 0x18181b, glow: 0xef4444, rim: 0x111318, tagY: 2.62, npcRole: 'minion_red', npcTier: 4, createModel: () => new 红暴龙骑士模型() },
    { id: 'npc_red_ballista', name: '红狙击弩车', body: 0xdc2626, accent: 0x18181b, glow: 0xef4444, rim: 0x111318, tagY: 1.7, npcRole: 'minion_red', npcTier: 3, createModel: () => new 红狙击弩车模型() },
    { id: 'npc_red_spear', name: '红长矛手', body: 0xdc2626, accent: 0x18181b, glow: 0xef4444, rim: 0x111318, tagY: 1.65, npcRole: 'minion_red', npcTier: 2, createModel: () => new 红长矛手模型() },
    { id: 'npc_red_axe', name: '红手斧勇士', body: 0xdc2626, accent: 0x18181b, glow: 0xef4444, rim: 0x111318, tagY: 1.65, npcRole: 'minion_red', npcTier: 1, createModel: () => new 红手斧勇士模型() },
    // ---------- 商店 NPC 与建筑（不可选用） ----------
    { id: 'npc_hamster_shopkeeper', name: '仓鼠商人', body: 0xf59e0b, accent: 0x0f766e, glow: 0xfacc15, rim: 0x78350f, tagY: 1.15, npcRole: 'npc', npcTier: 2, createModel: () => new 仓鼠商人模型() },
    { id: 'npc_mushroom_librarian', name: '蘑菇老登', body: 0x4338ca, accent: 0xfef3c7, glow: 0x38bdf8, rim: 0x1e293b, tagY: 2.25, npcRole: 'npc', npcTier: 2, createModel: () => new 蘑菇老登模型() },
    { id: 'npc_xiaohuaxie', name: '小花鞋', body: 0xec4899, accent: 0xfdf4f6, glow: 0xf472b6, rim: 0x18181b, tagY: 2.65, npcRole: 'npc', npcTier: 2, createModel: () => new 小花鞋模型() },
    { id: 'npc_enoki', name: '金针菇', body: 0xfef3c7, accent: 0x73481f, glow: 0xfde68a, rim: 0x5b3716, tagY: 4.15, npcRole: 'npc', npcTier: 2, createModel: () => new 金针菇模型() },
    { id: 'npc_self_hotpot', name: '自热火锅', body: 0x18181b, accent: 0xdc2626, glow: 0xf97316, rim: 0x7f1d1d, tagY: 1.65, npcRole: 'npc', npcTier: 2, createModel: () => new 自热火锅模型() },
    { id: 'npc_canteen_shop', name: '小卖部', body: 0xb45309, accent: 0xdc2626, glow: 0xf59e0b, rim: 0x451a03, tagY: 3.65, npcRole: 'npc', npcTier: 3, createModel: () => new 小卖部模型() },
    { id: 'npc_library_shop', name: '图书馆', body: 0x1e3a8a, accent: 0xfacc15, glow: 0x06b6d4, rim: 0x475569, tagY: 4.05, npcRole: 'npc', npcTier: 3, createModel: () => new 图书馆模型() },
    { id: 'npc_delivery_station', name: '外卖站', body: 0xfacc15, accent: 0x0ea5e9, glow: 0xf97316, rim: 0x1e293b, tagY: 3.75, npcRole: 'npc', npcTier: 3, createModel: () => new 外卖站模型() },
    { id: 'npc_convenience_store', name: '便利店', body: 0xf8fafc, accent: 0x16a34a, glow: 0xf97316, rim: 0x0284c7, tagY: 3.80, npcRole: 'npc', npcTier: 3, createModel: () => new 便利店模型() },
    // ---------- MOBA 蓝红方主水晶与防御塔（不可选用） ----------
    { id: 'npc_blue_nexus', name: '蓝方主水晶', body: 0x1d4ed8, accent: 0xf1f5f9, glow: 0x38bdf8, rim: 0x1e293b, tagY: 4.35, npcRole: 'structure_blue', npcTier: 5, createModel: () => new 蓝方主水晶模型() },
    { id: 'npc_blue_tower', name: '蓝方防御塔', body: 0x2563eb, accent: 0xf1f5f9, glow: 0x38bdf8, rim: 0x1e293b, tagY: 4.60, npcRole: 'structure_blue', npcTier: 4, createModel: () => new 蓝方防御塔模型() },
    { id: 'npc_red_nexus', name: '红方主水晶', body: 0x991b1b, accent: 0xe7d5b8, glow: 0xf97316, rim: 0x292524, tagY: 4.10, npcRole: 'structure_red', npcTier: 5, createModel: () => new 红方主水晶模型() },
    { id: 'npc_red_tower', name: '红方防御塔', body: 0xdc2626, accent: 0x6b3e22, glow: 0xf97316, rim: 0x292524, tagY: 4.70, npcRole: 'structure_red', npcTier: 4, createModel: () => new 红方防御塔模型() },
  ].map((npc) => ({
    ...npc,
    wackyType: npc.id,
    // 野怪 / 小兵 / 商店 NPC 都是赛车尺度（实测 0.9~3.9 米），可以当彩蛋角色开；
    // 建筑（水晶、防御塔、小卖部、图书馆、外卖站、便利店）底面积 3~4.8 米，
    // 塞进赛道会卡墙，只在编辑器里陈列，不进选角色列表。
    selectable: !['npc_canteen_shop', 'npc_library_shop', 'npc_blue_nexus', 'npc_blue_tower', 'npc_red_nexus', 'npc_red_tower', 'npc_delivery_station', 'npc_convenience_store'].includes(npc.id),
    ribbonColor:
      npc.npcRole === 'minion_blue' || npc.npcRole === 'structure_blue'
        ? [0.22, 0.56, 1.0]
        : npc.npcRole === 'minion_red' || npc.npcRole === 'structure_red'
          ? [0.95, 0.24, 0.24]
          : [0.96, 0.72, 0.22],
    heavyTheme: { ring: npc.glow, halo: npc.accent, chunks: [npc.body, npc.accent, npc.rim], scale: [1.0, 0.85, 1.0] },
    fx: {
      boostMode: 'standard',
      finishMode: null,
      sprintDustMode: null,
      sprintSparksMode: null,
      driftParticle: { additive: false, colors: [[0.65, 0.65, 0.65], [0.45, 0.45, 0.45]], s0: 0.20, s1: 0.06, grav: 12, life: 0.20, chance: 0.35, up: 2.0, spread: 2.2 },
    },
    audio: {
      idleRate: 3.5,
      stepRate: [2.6, 8.2, 1.3],
      skid: [1200, 620, 2.0, 0.08],
      windBoostVol: 0.1,
      boostKind: 'standard',
      glide: null,
      boostSfx: (a, kind) => a.play(kind),
      stepSfx: (a, { spK }) => a.tone(130, 0.04, 'sine', 0.08 * spK, 0.45),
      landSfx: (a) => a.tone(90, 0.14, 'sine', 0.25, 0.45),
    },
  })),
];

// 玩家在编辑器里画的那个角色。模型是运行时从 localStorage 重建的，
// 所以 createModel 要保证 当前涂鸦 已经装好 —— 没装就先装一次。
// fx / audio / heavyTheme 全部继承一个现成角色，涂鸦角色不需要自己的一套特效。
{
  const 底 = CHAR_DEFINITIONS.find((d) => d.id === 'frog') || CHAR_DEFINITIONS[0];
  const 涂鸦定义 = {
    ...底,
    id: 'doodle',
    name: '我的涂鸦',
    wackyType: 'doodle',
    createModel: () => {
      // 没画过就选这个角色：不能甩一个灰盒子出去，退回默认角色
      if (!当前涂鸦 && !装载涂鸦()) return 底.createModel();
      return new 绘画角色模型();
    },
    tagY: 2.6,
    ribbonColor: [0.98, 0.75, 0.29],
  };
  // 插在"角色"和"野怪/小兵"之间，别让涂鸦被挤到列表最末尾
  const 首个NPC = CHAR_DEFINITIONS.findIndex((d) => d.npcRole);
  CHAR_DEFINITIONS.splice(首个NPC < 0 ? CHAR_DEFINITIONS.length : 首个NPC, 0, 涂鸦定义);
}

export const CHAR_REGISTRY = Object.fromEntries(CHAR_DEFINITIONS.map((def) => [def.id, def]));

export const CAR_SKINS = CHAR_DEFINITIONS.map((def) => ({
  id: def.id,
  name: def.name,
  wackyType: def.wackyType,
  body: def.body,
  accent: def.accent,
  glow: def.glow,
  rim: def.rim,
  ...(def.selectable === false ? { selectable: false } : {}),
}));

export function getCharConfig(charType) {
  return CHAR_REGISTRY[charType] || DEFAULT_CHAR_CONFIG;
}
