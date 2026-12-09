import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { 预设模型目录 } from './baseEntities.ts';
import type { 动作类型, 基类模型 } from './entityShared.ts';

export interface 肖像机位配置 {
  瞄点: [number, number, number];
  距离: number;
  水平角: number;
  俯仰角: number;
  动作: 动作类型;
  时刻: number;
  速度?: number;
  转向?: number;
  预热步?: number;
  背景主色: string;
  背景副色: string;
  高光色: string;
  逆光色: number;
}

const 肖像机位表: Record<string, 肖像机位配置> = {
  frog: {
    瞄点: [0, 0.70, 0.45],
    距离: 2.45,
    水平角: 26,
    俯仰角: 8,
    动作: '嘲讽',
    时刻: 0.45,
    背景主色: '#c2186e',
    背景副色: '#3e072d',
    高光色: '#a3e635',
    逆光色: 0xa3e635,
  },
  mannequin: {
    瞄点: [0.02, 2.76, 0.24],
    距离: 2.08,
    水平角: 28,
    俯仰角: 6,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#d97706',
    背景副色: '#1e293b',
    高光色: '#38bdf8',
    逆光色: 0x38bdf8,
  },
  box: {
    瞄点: [0, 1.30, 0.14],
    距离: 4.05,
    水平角: 32,
    俯仰角: 16,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#b45309',
    背景副色: '#29170b',
    高光色: '#facc15',
    逆光色: 0xff6b2b,
  },
  scallion: {
    瞄点: [0, 1.16, 0.30],
    距离: 2.05,
    水平角: -25,
    俯仰角: 10,
    动作: '嘲讽',
    时刻: 0.42,
    背景主色: '#16a34a',
    背景副色: '#092e1a',
    高光色: '#fde047',
    逆光色: 0x86efac,
  },
  maggot: {
    瞄点: [0, 0.34, 1.48],
    距离: 1.92,
    水平角: 28,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.38,
    背景主色: '#ca8a04',
    背景副色: '#3b2406',
    高光色: '#fef08a',
    逆光色: 0xfde047,
  },
  slime: {
    瞄点: [0, 0.54, 0.62],
    距离: 2.35,
    水平角: -24,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#e11d48',
    背景副色: '#3b0722',
    高光色: '#fde047',
    逆光色: 0xfde047,
  },
  monkey: {
    瞄点: [0.02, 1.54, 0.04],
    距离: 1.88,
    水平角: 26,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.36,
    背景主色: '#6d28d9',
    背景副色: '#1e1b4b',
    高光色: '#facc15',
    逆光色: 0xfacc15,
  },
  mushroom: {
    瞄点: [0, 2.02, 0.42],
    距离: 3.75,
    水平角: -22,
    俯仰角: 2,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#9333ea',
    背景副色: '#220b3d',
    高光色: '#f472b6',
    逆光色: 0xe879f9,
  },
  cow: {
    瞄点: [0.24, 2.74, 0.22],
    距离: 2.08,
    水平角: 28,
    俯仰角: 6,
    动作: '嘲讽',
    时刻: 0.35,
    背景主色: '#0284c7',
    背景副色: '#0c1e38',
    高光色: '#fb923c',
    逆光色: 0xff8a00,
  },
  stone: {
    瞄点: [0, 1.72, 0.24],
    距离: 2.08,
    水平角: -25,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.38,
    背景主色: '#be123c',
    背景副色: '#1f1218',
    高光色: '#fde047',
    逆光色: 0xfde047,
  },
  kangaroo: {
    瞄点: [0, 1.78, 0.08],
    距离: 2.02,
    水平角: 30,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#ea580c',
    背景副色: '#2a1205',
    高光色: '#facc15',
    逆光色: 0xfacc15,
  },
  magnet: {
    瞄点: [0, 1.02, 1.48],
    距离: 2.85,
    水平角: 32,
    俯仰角: 12,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#0369a1',
    背景副色: '#081833',
    高光色: '#38bdf8',
    逆光色: 0x38bdf8,
  },
  boxtree: {
    瞄点: [-0.08, 1.46, 0.26],
    距离: 2.35,
    水平角: 22,
    俯仰角: -2,
    动作: '嘲讽',
    时刻: 0.15,
    预热步: 8,
    背景主色: '#0f766e',
    背景副色: '#092422',
    高光色: '#4ade80',
    逆光色: 0x4ade80,
  },
  bighead: {
    瞄点: [0, 1.32, 0.14],
    距离: 2.52,
    水平角: 26,
    俯仰角: 8,
    动作: '嘲讽',
    时刻: 0.38,
    背景主色: '#0284c7',
    背景副色: '#0f172a',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  girlhead: {
    瞄点: [0, 1.86, 0.14],
    距离: 3.65,
    水平角: -24,
    俯仰角: 6,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#e11d48',
    背景副色: '#36091e',
    高光色: '#fda4af',
    逆光色: 0xfb7185,
  },
  horseman: {
    瞄点: [0, 1.74, 0.86],
    距离: 2.18,
    水平角: 36,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.36,
    背景主色: '#991b1b',
    背景副色: '#1c0d0d',
    高光色: '#fbbf24',
    逆光色: 0xf59e0b,
  },
  skeleton: {
    瞄点: [0.06, 2.56, 0.36],
    距离: 2.24,
    水平角: 28,
    俯仰角: 6,
    动作: '嘲讽',
    时刻: 0.42,
    预热步: 6,
    背景主色: '#0f766e',
    背景副色: '#111827',
    高光色: '#ff5a1f',
    逆光色: 0xff4d1f,
  },
  coconut: {
    瞄点: [0, 1.42, 0.34],
    距离: 2.75,
    水平角: -24,
    俯仰角: 10,
    动作: '笑话',
    时刻: 0.42,
    背景主色: '#b45309',
    背景副色: '#1f1209',
    高光色: '#fde047',
    逆光色: 0xf59e0b,
  },
  paperboy: {
    瞄点: [0, 2.38, 0.14],
    距离: 1.96,
    水平角: 24,
    俯仰角: 6,
    动作: '待机',
    时刻: 0.55,
    背景主色: '#0f766e',
    背景副色: '#0c1530',
    高光色: '#2dd4bf',
    逆光色: 0x2dd4bf,
  },
  blackcat: {
    瞄点: [0, 0.88, 0.24],
    距离: 1.62,
    水平角: -28,
    俯仰角: 10,
    动作: '左攻击',
    时刻: 0.28,
    背景主色: '#9f1239',
    背景副色: '#11131a',
    高光色: '#facc15',
    逆光色: 0xfacc15,
  },
  stagbeetle: {
    瞄点: [0, 0.66, 0.88],
    距离: 2.42,
    水平角: 34,
    俯仰角: 18,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#ca8a04',
    背景副色: '#1c1206',
    高光色: '#fef08a',
    逆光色: 0xfde047,
  },
  dungbeetle: {
    瞄点: [0, 0.96, 0.42],
    距离: 1.92,
    水平角: -28,
    俯仰角: 12,
    动作: '待机',
    时刻: 0.36,
    背景主色: '#4d7c0f',
    背景副色: '#142009',
    高光色: '#bef264',
    逆光色: 0xa3e635,
  },
  tiandongbao: {
    瞄点: [-0.02, 0.96, 0.22],
    距离: 2.62,
    水平角: 14,
    俯仰角: 7,
    动作: '待机',
    时刻: 0.45,
    预热步: 18,
    背景主色: '#0284c7',
    背景副色: '#081b38',
    高光色: '#bae6fd',
    逆光色: 0x7dd3fc,
  },
  wooddoll: {
    瞄点: [0, 1.04, 0.08],
    距离: 1.32,
    水平角: -26,
    俯仰角: 8,
    动作: '跳舞',
    时刻: 0.44,
    背景主色: '#b45309',
    背景副色: '#291509',
    高光色: '#fcd34d',
    逆光色: 0xfbbf24,
  },
  thunderdragon: {
    瞄点: [0.02, 1.32, 1.50],
    距离: 3.15,
    水平角: 34,
    俯仰角: 20,
    动作: '嘲讽',
    时刻: 0.40,
    预热步: 10,
    背景主色: '#ea580c',
    背景副色: '#0b1936',
    高光色: '#38bdf8',
    逆光色: 0x38bdf8,
  },
  spincursor: {
    瞄点: [0.18, 1.32, 0.06],
    距离: 2.94,
    水平角: 10,
    俯仰角: 6,
    动作: '普通攻击',
    时刻: 0.28,
    预热步: 12,
    背景主色: '#0ea5e9',
    背景副色: '#1d4ed8',
    高光色: '#fde047',
    逆光色: 0x38bdf8,
  },
  panda: {
    瞄点: [0, 2.04, 0.14],
    距离: 2.08,
    水平角: 26,
    俯仰角: 6,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#1d4ed8',
    背景副色: '#0b132b',
    高光色: '#fb7185',
    逆光色: 0x3b82f6,
  },
  bear: {
    瞄点: [0, 2.04, 0.14],
    距离: 2.08,
    水平角: -26,
    俯仰角: 6,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#b91c1c',
    背景副色: '#181124',
    高光色: '#60a5fa',
    逆光色: 0x60a5fa,
  },
  npc_stone_golem: {
    瞄点: [0, 2.05, 0.12],
    距离: 4.15,
    水平角: 22,
    俯仰角: 7,
    动作: '待机',
    时刻: 0.40,
    预热步: 4,
    背景主色: '#57534e',
    背景副色: '#1c1917',
    高光色: '#fbbf24',
    逆光色: 0xf59e0b,
  },
  npc_dung_wyrm: {
    瞄点: [0, 1.48, 0.08],
    距离: 2.95,
    水平角: -26,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#65a30d',
    背景副色: '#1a2e05',
    高光色: '#bef264',
    逆光色: 0xa3e635,
  },
  npc_lava_barrel: {
    瞄点: [0, 1.38, 0.12],
    距离: 2.55,
    水平角: 24,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#dc2626',
    背景副色: '#2a0909',
    高光色: '#fb923c',
    逆光色: 0xf97316,
  },
  npc_frost_fridge: {
    瞄点: [0, 1.38, 0.12],
    距离: 2.55,
    水平角: -24,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#0284c7',
    背景副色: '#082038',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  npc_skull_buffalo: {
    瞄点: [0, 1.02, 0.24],
    距离: 2.55,
    水平角: 28,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#78350f',
    背景副色: '#1c1008',
    高光色: '#fca5a5',
    逆光色: 0xef4444,
  },
  npc_pangolin: {
    瞄点: [0, 0.86, 0.24],
    距离: 2.10,
    水平角: 30,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#9a5b25',
    背景副色: '#231407',
    高光色: '#fcd34d',
    逆光色: 0xf59e0b,
  },
  npc_red_mushroom: {
    瞄点: [0, 0.86, 0.14],
    距离: 1.95,
    水平角: -22,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#e11d48',
    背景副色: '#2e0815',
    高光色: '#fda4af',
    逆光色: 0xf43f5e,
  },
  npc_gold_clam: {
    瞄点: [0, 0.68, 0.12],
    距离: 1.90,
    水平角: 22,
    俯仰角: 12,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#d97706',
    背景副色: '#291705',
    高光色: '#fef08a',
    逆光色: 0xfacc15,
  },
  npc_fly_boss: {
    瞄点: [0, 1.02, 0.14],
    距离: 2.05,
    水平角: -26,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#15803d',
    背景副色: '#082012',
    高光色: '#fca5a5',
    逆光色: 0xef4444,
  },
  npc_fly_egg: {
    瞄点: [0, 0.64, 0.10],
    距离: 1.65,
    水平角: 20,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.40,
    背景主色: '#84cc16',
    背景副色: '#1a2806',
    高光色: '#fef08a',
    逆光色: 0xa3e635,
  },
  npc_blue_gundam: {
    瞄点: [0, 1.22, 0.10],
    距离: 2.86,
    水平角: 26,
    俯仰角: 8,
    动作: '普通攻击',
    时刻: 0.28,
    预热步: 18,
    背景主色: '#2563eb',
    背景副色: '#0c1c3e',
    高光色: '#f8fafc',
    逆光色: 0x38bdf8,
  },
  npc_blue_gunship: {
    瞄点: [0, 0.86, 0.10],
    距离: 1.98,
    水平角: 28,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#1d4ed8',
    背景副色: '#091534',
    高光色: '#e0f2fe',
    逆光色: 0x38bdf8,
  },
  npc_blue_tesla: {
    瞄点: [0, 0.84, 0.08],
    距离: 1.84,
    水平角: -26,
    俯仰角: 8,
    动作: '普通攻击',
    时刻: 0.28,
    预热步: 18,
    背景主色: '#0369a1',
    背景副色: '#09172d',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  npc_blue_shield: {
    瞄点: [0, 0.84, 0.08],
    距离: 1.82,
    水平角: 26,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#1e40af',
    背景副色: '#0a132c',
    高光色: '#e2e8f0',
    逆光色: 0x60a5fa,
  },
  npc_red_rex: {
    瞄点: [0, 1.18, 0.08],
    距离: 3.25,
    水平角: -28,
    俯仰角: 8,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#b91c1c',
    背景副色: '#111318',
    高光色: '#f87171',
    逆光色: 0xef4444,
  },
  npc_red_ballista: {
    瞄点: [0, 0.96, 0.06],
    距离: 2.68,
    水平角: 28,
    俯仰角: 18,
    动作: '待机',
    时刻: 0.35,
    背景主色: '#991b1b',
    背景副色: '#111318',
    高光色: '#f87171',
    逆光色: 0xef4444,
  },
  npc_red_spear: {
    瞄点: [0, 0.84, 0.10],
    距离: 1.98,
    水平角: -28,
    俯仰角: 8,
    动作: '普通攻击',
    时刻: 0.28,
    预热步: 17,
    背景主色: '#b91c1c',
    背景副色: '#111318',
    高光色: '#fca5a5',
    逆光色: 0xef4444,
  },
  npc_red_axe: {
    瞄点: [0, 0.84, 0.08],
    距离: 1.88,
    水平角: 26,
    俯仰角: 8,
    动作: '普通攻击',
    时刻: 0.28,
    预热步: 18,
    背景主色: '#991b1b',
    背景副色: '#111318',
    高光色: '#fca5a5',
    逆光色: 0xef4444,
  },
  npc_hamster_shopkeeper: {
    瞄点: [0, 0.44, 0.05],
    距离: 1.24,
    水平角: 24,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#d97706',
    背景副色: '#1c1205',
    高光色: '#fef08a',
    逆光色: 0xfbbf24,
  },
  npc_mushroom_librarian: {
    瞄点: [0, 1.08, 0.08],
    距离: 2.38,
    水平角: -24,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#4338ca',
    背景副色: '#14102b',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  npc_xiaohuaxie: {
    瞄点: [0, 1.92, 0.12],
    距离: 2.15,
    水平角: -22,
    俯仰角: 7,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#be185d',
    背景副色: '#1f0b18',
    高光色: '#f9a8d4',
    逆光色: 0xf472b6,
  },
  npc_enoki: {
    瞄点: [0, 1.95, 0.0],
    距离: 4.75,
    水平角: 24,
    俯仰角: 10,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#b45309',
    背景副色: '#1f1207',
    高光色: '#fef08a',
    逆光色: 0xfde68a,
  },
  npc_self_hotpot: {
    瞄点: [0, 0.70, 0.0],
    距离: 2.35,
    水平角: 26,
    俯仰角: 18,
    动作: '特殊攻击',
    时刻: 0.65,
    预热步: 12,
    背景主色: '#b91c1c',
    背景副色: '#18100c',
    高光色: '#fb923c',
    逆光色: 0xf97316,
  },
  npc_canteen_shop: {
    瞄点: [0, 1.38, 0.12],
    距离: 4.15,
    水平角: 28,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.5,
    背景主色: '#b45309',
    背景副色: '#231307',
    高光色: '#fef08a',
    逆光色: 0xf59e0b,
  },
  npc_library_shop: {
    瞄点: [0, 1.62, 0.12],
    距离: 4.55,
    水平角: -26,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.5,
    背景主色: '#1e3a8a',
    背景副色: '#0c142e',
    高光色: '#67e8f9',
    逆光色: 0x38bdf8,
  },
  npc_delivery_station: {
    瞄点: [-0.10, 1.08, 0.0],
    距离: 7.15,
    水平角: 25,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.5,
    背景主色: '#d97706',
    背景副色: '#111827',
    高光色: '#fef08a',
    逆光色: 0xfacc15,
  },
  npc_convenience_store: {
    瞄点: [0.06, 1.56, 0.02],
    距离: 7.10,
    水平角: -24,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.55,
    背景主色: '#15803d',
    背景副色: '#0c192c',
    高光色: '#fdba74',
    逆光色: 0x38bdf8,
  },
  npc_blue_nexus: {
    瞄点: [0, 1.85, 0.0],
    距离: 4.95,
    水平角: 26,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.55,
    背景主色: '#1d4ed8',
    背景副色: '#091124',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  npc_blue_tower: {
    瞄点: [0, 2.05, 0.08],
    距离: 5.10,
    水平角: 28,
    俯仰角: 12,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#2563eb',
    背景副色: '#0a1428',
    高光色: '#7dd3fc',
    逆光色: 0x38bdf8,
  },
  npc_red_nexus: {
    瞄点: [0, 1.75, 0.0],
    距离: 4.85,
    水平角: -24,
    俯仰角: 14,
    动作: '待机',
    时刻: 0.45,
    背景主色: '#991b1b',
    背景副色: '#1c0b09',
    高光色: '#fdba74',
    逆光色: 0xf97316,
  },
  npc_red_tower: {
    瞄点: [0, 2.15, 0.06],
    距离: 5.25,
    水平角: -26,
    俯仰角: 12,
    动作: '待机',
    时刻: 0.5,
    背景主色: '#dc2626',
    背景副色: '#1a0c0a',
    高光色: '#fca5a5',
    逆光色: 0xf97316,
  },
};

const 默认机位: 肖像机位配置 = {
  瞄点: [0, 1.2, 0.2],
  距离: 2.1,
  水平角: 28,
  俯仰角: 12,
  动作: '待机',
  时刻: 0.4,
  背景主色: '#2563eb',
  背景副色: '#0f172a',
  高光色: '#fbbf24',
  逆光色: 0x38bdf8,
};

const 肖像宽 = 320;
const 正方形高 = 320;
const 竖版高 = 560;

function 获取共享缓存(): Record<string, string> {
  const g = globalThis as any;
  if (!g.__WACKY_3D_PORTRAITS__) {
    try {
      const p = g.parent as any;
      if (p && p !== g && p.__WACKY_3D_PORTRAITS__) {
        g.__WACKY_3D_PORTRAITS__ = p.__WACKY_3D_PORTRAITS__;
        return g.__WACKY_3D_PORTRAITS__;
      }
    } catch {
      // ignore cross-origin access
    }
    g.__WACKY_3D_PORTRAITS__ = {};
  }
  return g.__WACKY_3D_PORTRAITS__;
}

function 获取共享竖版缓存(): Record<string, string> {
  const g = globalThis as any;
  if (!g.__WACKY_3D_RECT_PORTRAITS__) {
    try {
      const p = g.parent as any;
      if (p && p !== g && p.__WACKY_3D_RECT_PORTRAITS__) {
        g.__WACKY_3D_RECT_PORTRAITS__ = p.__WACKY_3D_RECT_PORTRAITS__;
        return g.__WACKY_3D_RECT_PORTRAITS__;
      }
    } catch {
      // ignore cross-origin access
    }
    g.__WACKY_3D_RECT_PORTRAITS__ = {};
  }
  return g.__WACKY_3D_RECT_PORTRAITS__;
}

type 监听器 = (id: string, squareUrl: string, rectUrl: string) => void;
const 监听器集合 = new Set<监听器>();
let 队列进行中: Promise<void> | null = null;
const 待拍队列: string[] = [];

export function 获取角色肖像(id: string): string | null {
  return 获取共享缓存()[id] ?? null;
}

export function 获取角色竖版肖像(id: string): string | null {
  return 获取共享竖版缓存()[id] ?? null;
}

export function 获取全部已拍肖像(): Record<string, string> {
  return { ...获取共享缓存() };
}

export function 获取全部已拍竖版肖像(): Record<string, string> {
  return { ...获取共享竖版缓存() };
}

export function 订阅肖像生成(cb: 监听器): () => void {
  监听器集合.add(cb);
  return () => 监听器集合.delete(cb);
}

function 通知监听器(id: string, squareUrl: string, rectUrl: string) {
  for (const cb of 监听器集合) {
    try {
      cb(id, squareUrl, rectUrl);
    } catch {
      // ignore listener errors
    }
  }
}

function 伪随机(种子: number): () => number {
  let s = (种子 ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function 哈希字符串(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function 输出编码(canvas: HTMLCanvasElement): string {
  try {
    const webp = canvas.toDataURL('image/webp', 0.92);
    if (webp.startsWith('data:image/webp')) return webp;
  } catch {
    // fallback to png
  }
  return canvas.toDataURL('image/png');
}

function 绘制波普成片(
  outCanvas: HTMLCanvasElement,
  rimCanvas: HTMLCanvasElement,
  fgCanvas: HTMLCanvasElement,
  id: string,
  cfg: 肖像机位配置
): string {
  const W = outCanvas.width;
  const H = outCanvas.height;
  const ctx = outCanvas.getContext('2d')!;
  const rand = 伪随机(哈希字符串(id));

  // 1. 波普撞色漫画背景
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, cfg.背景主色);
  bgGrad.addColorStop(1, cfg.背景副色);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. 放射速度线光束（中心锚定在头部区域）
  const cx = W * (0.46 + (rand() - 0.5) * 0.08);
  const cy = 正方形高 * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  const 光束数 = 16;
  const maxR = Math.hypot(W, H);
  for (let i = 0; i < 光束数; i++) {
    const a0 = (i * Math.PI * 2) / 光束数 + rand() * 0.14;
    const span = 0.06 + rand() * 0.09;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxR, a0, a0 + span);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.14)';
    ctx.fill();
  }
  ctx.restore();

  // 3. 波普网点矩阵
  const step = 11;
  ctx.fillStyle = 'rgba(0,0,0,0.17)';
  for (let y = 4; y < H; y += step) {
    const rowShift = ((y / step) | 0) % 2 ? step * 0.5 : 0;
    for (let x = 4; x < W; x += step) {
      const dx = (x - W * 0.5) / W;
      const dy = (y - 正方形高 * 0.48) / W;
      const d = Math.hypot(dx, dy);
      if (d > 0.24) {
        const rad = Math.min(3.1, (d - 0.24) * 6.5);
        ctx.beginPath();
        ctx.arc(x + rowShift, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4. 泼墨飞溅点缀
  for (let i = 0; i < 22; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = W * (0.34 + rand() * 0.36);
    const sx = cx + Math.cos(angle) * dist;
    const sy = cy + Math.sin(angle) * dist * (H / 正方形高 > 1.2 ? 1.25 : 1);
    const rad = 1.6 + rand() * 4.8;
    ctx.fillStyle = i % 3 === 0 ? cfg.高光色 : 'rgba(12,10,20,0.42)';
    ctx.globalAlpha = i % 3 === 0 ? 0.55 : 0.6;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 5. 头部区域反差辉光
  const glow = ctx.createRadialGradient(cx, cy, W * 0.04, cx, cy, W * 0.55);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 6. 叠合 3D 轮廓描边与风格化主体（正方形直接从长方形顶部裁剪）
  ctx.drawImage(rimCanvas, 0, 0, W, H, 0, 0, W, H);
  ctx.drawImage(fgCanvas, 0, 0, W, H, 0, 0, W, H);

  // 7. 暗角与画框收边
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8,6,18,0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

  return 输出编码(outCanvas);
}

function 风格化滤镜合成双版(
  srcCanvas: HTMLCanvasElement,
  rectCanvas: HTMLCanvasElement,
  squareCanvas: HTMLCanvasElement,
  id: string,
  cfg: 肖像机位配置
): { squareUrl: string; rectUrl: string } {
  const W = 肖像宽;
  const H = 竖版高;

  // 1. 读出透明底 3D 长方形渲染像素
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = W;
  fgCanvas.height = H;
  const fgCtx = fgCanvas.getContext('2d')!;
  fgCtx.drawImage(srcCanvas, 0, 0, W, H);
  const fgData = fgCtx.getImageData(0, 0, W, H);
  const px = fgData.data;

  const 数量 = W * H;
  const lum = new Float32Array(数量);
  const alpha = new Uint8Array(数量);

  let minX = W;
  let maxX = -1;
  let minY = H;
  let maxY = -1;

  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const idx = row + x;
      const o = idx * 4;
      const a = px[o + 3];
      alpha[idx] = a;
      lum[idx] = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2];
      if (a > 36) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // 2. 3D 轮廓阴影 + 高亮边缘描边 + 粗黑墨线外轮廓
  const rimCanvas = document.createElement('canvas');
  rimCanvas.width = W;
  rimCanvas.height = H;
  const rimCtx = rimCanvas.getContext('2d')!;

  const tmpCol = new THREE.Color(cfg.高光色);
  const hiR = Math.round(tmpCol.r * 255);
  const hiG = Math.round(tmpCol.g * 255);
  const hiB = Math.round(tmpCol.b * 255);

  const 阴影偏X = -6;
  const 阴影偏Y = 7;

  if (maxX >= minX && maxY >= minY) {
    const pad = 7;
    const x0 = Math.max(0, minX - pad);
    const x1 = Math.min(W - 1, maxX + pad);
    const y0 = Math.max(0, minY - pad);
    const y1 = Math.min(H - 1, maxY + pad);

    // 预计算每行水平最近不透明像素距离（两趟线性扫描，等价于 11x11 邻域但快 10 倍以上）
    const minAbsDx = new Uint8Array(数量);
    minAbsDx.fill(255);
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      let distL = 255;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        distL = alpha[idx] > 95 ? 0 : distL < 255 ? distL + 1 : 255;
        minAbsDx[idx] = distL;
      }
      let distR = 255;
      for (let x = x1; x >= x0; x--) {
        const idx = row + x;
        distR = alpha[idx] > 95 ? 0 : distR < 255 ? distR + 1 : 255;
        if (distR < minAbsDx[idx]) minAbsDx[idx] = distR;
      }
    }

    const rimImg = rimCtx.createImageData(W, H);
    const rpx = rimImg.data;
    const sy0 = Math.max(0, minY - 8);
    const sy1 = Math.min(H - 1, maxY + 8);
    const sx0 = Math.max(0, minX - 8);
    const sx1 = Math.min(W - 1, maxX + 8);

    for (let y = sy0; y <= sy1; y++) {
      const row = y * W;
      for (let x = sx0; x <= sx1; x++) {
        const idx = row + x;
        if (alpha[idx] > 36) continue;

        let hasNear3 = false;
        let hasNear6 = false;
        for (let dy = -5; dy <= 5; dy++) {
          const ny = y + dy;
          if (ny < y0 || ny > y1) continue;
          const dx = minAbsDx[ny * W + x];
          if (dx > 5) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 <= 9) {
            hasNear3 = true;
            break;
          }
          if (d2 <= 28) hasNear6 = true;
        }

        const o = idx * 4;
        if (hasNear3) {
          rpx[o] = 15;
          rpx[o + 1] = 12;
          rpx[o + 2] = 22;
          rpx[o + 3] = 245;
        } else if (hasNear6) {
          rpx[o] = hiR;
          rpx[o + 1] = hiG;
          rpx[o + 2] = hiB;
          rpx[o + 3] = 225;
        } else {
          const sx = x - 阴影偏X;
          const sy = y - 阴影偏Y;
          if (sx >= 0 && sx < W && sy >= 0 && sy < H && alpha[sy * W + sx] > 90) {
            rpx[o] = 10;
            rpx[o + 1] = 8;
            rpx[o + 2] = 18;
            rpx[o + 3] = 135;
          }
        }
      }
    }
    rimCtx.putImageData(rimImg, 0, 0);

    // 3. 对 3D 模型本身像素做赛璐珞色阶 + 饱和增强 + Sobel 内轮廓墨线提取
    const outFg = fgCtx.createImageData(W, H);
    const opx = outFg.data;

    for (let y = minY; y <= maxY; y++) {
      const row = y * W;
      for (let x = minX; x <= maxX; x++) {
        const idx = row + x;
        const o = idx * 4;
        const a = px[o + 3];
        if (a === 0) continue;

        let r = px[o];
        let g = px[o + 1];
        let b = px[o + 2];

        const l = lum[idx];
        const sat = 1.24;
        r = l + (r - l) * sat;
        g = l + (g - l) * sat;
        b = l + (b - l) * sat;

        const nl = Math.max(0.001, l / 255);
        const q = Math.round(nl * 6.5) / 6.5;
        const celRatio = 0.28;
        const boost = ((1 - celRatio) * nl + celRatio * q) / nl;
        r *= boost;
        g *= boost;
        b *= boost;

        r = Math.max(0, Math.min(255, (r - 128) * 1.12 + 132));
        g = Math.max(0, Math.min(255, (g - 128) * 1.12 + 132));
        b = Math.max(0, Math.min(255, (b - 128) * 1.12 + 132));

        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) {
          const iTL = (y - 1) * W + (x - 1);
          const iTC = iTL + 1;
          const iTR = iTL + 2;
          const iML = row + (x - 1);
          const iMR = iML + 2;
          const iBL = (y + 1) * W + (x - 1);
          const iBC = iBL + 1;
          const iBR = iBL + 2;

          const minNeighborA = Math.min(
            alpha[iTL],
            alpha[iTC],
            alpha[iTR],
            alpha[iML],
            alpha[iMR],
            alpha[iBL],
            alpha[iBC],
            alpha[iBR]
          );
          if (minNeighborA > 140) {
            const gx =
              -lum[iTL] +
              lum[iTR] -
              2 * lum[iML] +
              2 * lum[iMR] -
              lum[iBL] +
              lum[iBR];
            const gy =
              -lum[iTL] -
              2 * lum[iTC] -
              lum[iTR] +
              lum[iBL] +
              2 * lum[iBC] +
              lum[iBR];
            const edge = Math.sqrt(gx * gx + gy * gy);
            if (edge > 78) {
              const ink = Math.min(0.68, (edge - 78) / 210);
              r = r * (1 - ink) + 16 * ink;
              g = g * (1 - ink) + 12 * ink;
              b = b * (1 - ink) + 24 * ink;
            }
          }
        }

        opx[o] = r;
        opx[o + 1] = g;
        opx[o + 2] = b;
        opx[o + 3] = a;
      }
    }
    fgCtx.putImageData(outFg, 0, 0);
  }

  // 4. 先合成长方形立绘（320x560），再从同一渲染顶部裁剪生成正方形头像（320x320）
  const rectUrl = 绘制波普成片(rectCanvas, rimCanvas, fgCanvas, id, cfg);
  const squareUrl = 绘制波普成片(squareCanvas, rimCanvas, fgCanvas, id, cfg);

  return { squareUrl, rectUrl };
}

function 检测软件WebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function 确保全员肖像生成(优先Id?: string, 目标Ids?: string[]): Promise<void> {
  const squareCache = 获取共享缓存();
  const rectCache = 获取共享竖版缓存();
  const 工厂映射 = new Map<string, () => 基类模型>();
  for (const 项 of 预设模型目录) {
    工厂映射.set(项.id, 项.创建);
  }

  const 目标列表 = 目标Ids
    ? 目标Ids.filter((id) => 工厂映射.has(id))
    : 预设模型目录.map((项) => 项.id);

  if (目标Ids) {
    const 优先集合 = new Set(目标列表);
    const 前置 = 目标列表.filter((id) => !squareCache[id] || !rectCache[id]);
    const 其余 = 待拍队列.filter(
      (id) => !优先集合.has(id) && (!squareCache[id] || !rectCache[id])
    );
    待拍队列.length = 0;
    待拍队列.push(...前置, ...其余);
  } else {
    for (const id of 目标列表) {
      if ((!squareCache[id] || !rectCache[id]) && !待拍队列.includes(id)) {
        待拍队列.push(id);
      }
    }
  }

  if (优先Id && 工厂映射.has(优先Id) && (!squareCache[优先Id] || !rectCache[优先Id])) {
    const 已有索引 = 待拍队列.indexOf(优先Id);
    if (已有索引 > 0) 待拍队列.splice(已有索引, 1);
    if (已有索引 !== 0) 待拍队列.unshift(优先Id);
  }

  if (待拍队列.length === 0) return Promise.resolve();
  if (队列进行中) return 队列进行中;

  队列进行中 = (async () => {
    const W = 肖像宽;
    const H = 竖版高;
    const isSoftwareGl = 检测软件WebGL();
    const glCanvas = document.createElement('canvas');
    glCanvas.width = W;
    glCanvas.height = H;

    const renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      alpha: true,
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
    keyLight.position.set(4, 7, 5);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.05);
    scene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.72);
    fillLight.position.set(-4, 3, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 3.0);
    rimLight.position.set(-3, 4, -5);
    scene.add(rimLight);

    // 基准 320x320 正方形视口向下延伸至 320x560 长方形视口，保证顶部正方形裁剪与原版构图像素级一致
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
    camera.setViewOffset(W, 正方形高, 0, 0, W, H);
    camera.updateProjectionMatrix();

    const rectCanvas = document.createElement('canvas');
    rectCanvas.width = W;
    rectCanvas.height = H;

    const squareCanvas = document.createElement('canvas');
    squareCanvas.width = W;
    squareCanvas.height = 正方形高;

    try {
      while (待拍队列.length > 0) {
        const id = 待拍队列.shift()!;
        if (squareCache[id] && rectCache[id]) continue;
        const 工厂 = 工厂映射.get(id);
        if (!工厂) continue;

        const cfg = 肖像机位表[id] || 默认机位;
        const 模型 = 工厂();
        scene.add(模型.模型组);

        模型.设置动作(cfg.动作);
        const 步数 = cfg.预热步 ?? 2;
        const 时刻 = cfg.时刻;
        const 速度 = cfg.速度 ?? 0;
        const 转向 = cfg.转向 ?? 0;
        for (let k = 0; k < 步数; k++) {
          模型.更新(时刻 + k * 0.016, 0.016, 速度, 转向);
        }
        模型.模型组.updateMatrixWorld(true);

        rimLight.color.setHex(cfg.逆光色);
        const az = THREE.MathUtils.degToRad(cfg.水平角);
        const el = THREE.MathUtils.degToRad(cfg.俯仰角);
        const tx = cfg.瞄点[0];
        const ty = cfg.瞄点[1];
        const tz = cfg.瞄点[2];
        const cosEl = Math.cos(el);
        camera.position.set(
          tx + Math.sin(az) * cosEl * cfg.距离,
          ty + Math.sin(el) * cfg.距离,
          tz + Math.cos(az) * cosEl * cfg.距离
        );
        camera.lookAt(tx, ty, tz);
        camera.updateMatrixWorld(true);

        rimLight.position.set(
          tx - Math.sin(az) * 4.5,
          ty + 2.4,
          tz - Math.cos(az) * 4.5
        );

        renderer.clear();
        renderer.render(scene, camera);

        const { squareUrl, rectUrl } = 风格化滤镜合成双版(
          glCanvas,
          rectCanvas,
          squareCanvas,
          id,
          cfg
        );
        squareCache[id] = squareUrl;
        rectCache[id] = rectUrl;
        通知监听器(id, squareUrl, rectUrl);

        scene.remove(模型.模型组);
        模型.销毁();

        await new Promise((r) => setTimeout(r, 16));
      }
    } finally {
      envTex.dispose();
      renderer.dispose();
      const gl = renderer.getContext();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      队列进行中 = null;
    }
  })();

  return 队列进行中;
}
