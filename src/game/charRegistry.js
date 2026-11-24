import { 绘画角色模型, 当前涂鸦 } from '../core/drawnCharacter.ts';
import { 装载涂鸦 } from '../core/doodleStore.ts';
import {
  丑黄蛤蟆模型,
  跑步假人模型,
  多脚纸箱模型,
  葱仔仔模型,
  白色大肥蛆模型,
  黄色史莱姆模型,
  轮椅大圣模型,
  杯杯菇模型,
  大脚牛模型,
  小肥石模型,
  袋鼠单王模型,
  熊猫警察模型,
  狗熊警官模型,
} from '../core/baseEntities.ts';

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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    name: '跑步假人',
    wackyType: 'mannequin',
    body: 0xd2a679,
    accent: 0x888888,
    glow: 0xff6600,
    rim: 0xd2a679,
    createModel: () => new 跑步假人模型(),
    tagY: 2.5,
    ribbonColor: [0.94, 0.27, 0.27],
    heavyTheme: { ring: 0xef4444, halo: 0xfef08a, chunks: [0xd2a679, 0xdc2626, 0xd97706], scale: [1.3, 0.55, 0.65] },
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'poop', finishMode: 'poopFountain', sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: 'monkeyWheel' },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: 'mushroomRoll', sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: 'contactGround', sparkDustRgb: [0.86, 0.79, 0.67] },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: 'contactGround', sparkDustRgb: [0.76, 0.72, 0.66] },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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
    fx: { boostMode: 'standard', finishMode: null, sprintDustMode: null, sprintSparksMode: null },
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





];

// 玩家在编辑器里画的那个角色。模型是运行时从 localStorage 重建的，
// 所以 createModel 要保证 当前涂鸦 已经装好 —— 没装就先装一次。
// fx / audio / heavyTheme 全部继承一个现成角色，涂鸦角色不需要自己的一套特效。
{
  const 底 = CHAR_DEFINITIONS.find((d) => d.id === 'frog') || CHAR_DEFINITIONS[0];
  CHAR_DEFINITIONS.push({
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
  });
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
