import { lerp, smoothstep } from './util.js';

export const MAPS = [
  {
    id: 'highway',
    name: '高速平原',
    desc: '弯道一个接一个根本没直路歇脚，得抢两个岔路口、甩尾一百八十度钻窄近道，还要钻进真大山洞、扛过唯一红绿灯和三条高铁。',
    cardBg: 'linear-gradient(135deg,#1b5e20,#2e7d32 52%,#66bb6a)',
    layout: 'highway',
    sky: { top: '#2473de', horizon: '#cfe8ff', bottom: '#8cc0de', sun: [0.42, 0.62, -0.55], sunColor: '#fff5df', sunI: 2.8 },
    hemi: ['#dff1ff', '#5d7c49', 1.15],
    fog: ['#cfe6f8', 580, 3600],
    ground: 'grass',
    groundTint: '#ffffff',
    terrain: {
      size: 4600,
      seg: 240,
      repeat: 22,
      baseFn: (noise, cx, cz) => (x, z) =>
        1.5 + noise.fbm(x * 0.003, z * 0.003, 3) * 3.8 + Math.max(0, Math.hypot(x - cx, z - cz) - 1280) * 0.12,
      tintFn: (noise) => (x, z, h, col) => {
        const n = noise(x * 0.02, z * 0.02);
        col.setRGB(0.84 + n * 0.16, 0.98 + n * 0.08, 0.78 + n * 0.06);
      },
    },
    mountains: { color: 0x5c8c72, r0: 2250, r1: 580, h0: 140, h1: 210 },
    track: {
      road: 'highway',
      wall: 'highway',
      curbA: '#f57c00',
      curbB: '#ffffff',
      deckColor: 0xa2a9b4,
      checkerA: '#111111',
      checkerB: '#ffffff',
      boostColor: '#27c7ff',
      boostPads: [
        { at: [-50, -540], lat: 0 },
        { at: [131, -538], lat: -4 },
        { at: [245, -414], lat: 4 },
        { at: [437, -311], lat: 0 },
        { at: [441, -36], lat: -4 },
        { at: [437, 99], lat: 5 },
        { at: [518, 297], lat: 0 },
        { at: [338, 410], lat: 0 },
        { at: [117, 452], lat: -4 },
        { at: [124, 630], lat: 4 },
        { at: [0, 691], lat: -4 },
        { at: [-187, 612], side: 1, len: 14 },
        { at: [-297, 455], lat: 0 },
        { at: [-491, 383], lat: -4 },
        { at: [-657, 59], lat: 4 },
        { at: [-484, -347], lat: 0 },
        { at: [-356, -529], side: -1, len: 14 },
        { branch: 'fork_east', f: 0.48, lat: 0 },
        { branch: 'fork_east', f: 0.72, lat: 3 },
        { branch: 'fork_west', f: 0.50, lat: 0 },
        { branch: 'shortcut_180', f: 0.45, lat: 0 },
        { branch: 'shortcut_180', f: 0.78, lat: 0 },
        { branch: 'super_channel', f: 0.42, lat: 0 },
        { branch: 'super_channel', f: 0.68, lat: 0 },
      ],
      springPads: [],
      mountainPeaks: [
        {
          x: 333,
          z: 383,
          rx: 168,
          rz: 150,
          h: 76,
          baseY: 2.2,
          subPeaks: [
            { x: 392, z: 338, rx: 100, rz: 92, h: 52 },
            { x: 270, z: 356, rx: 96, rz: 90, h: 48 },
          ],
        },
        {
          x: -500,
          z: -347,
          rx: 168,
          rz: 158,
          h: 84,
          baseY: 2.2,
          subPeaks: [
            { x: -549, z: -297, rx: 100, rz: 96, h: 58 },
            { x: -455, z: -401, rx: 100, rz: 92, h: 50 },
          ],
        },
      ],
      tunnels: [
        { from: [401, 398], to: [275, 418], style: 'mountain' },
        { from: [-491, -293], to: [-475, -405], style: 'mountain' },
      ],
      railways: [
        { crossings: [[189, -536], [-581, 347]], period: 42, leadDelay: 9, speed: 152, stationName: '平原西站' },
        { crossings: [[482, -293], [-590, -135]], period: 46, leadDelay: 22, speed: 156, stationName: '高速中站' },
        { crossings: [[126, 662], [-189, 585]], period: 50, leadDelay: 33, speed: 148, stationName: '山脚北站' },
      ],
      highwayRamps: [
        { at: [9, -540], kind: 'entry', side: -1, length: 155, tollPlaza: true, sign: '高速收费站' },
        { at: [374, -331], kind: 'exit', side: -1, length: 125, sign: '东北封闭出口' },
        { at: [-113, 711], kind: 'exit', side: -1, length: 125, sign: '南岸封闭出口' },
      ],
      balloonCows: [],
      animals: [
        { at: [-77, -540], kind: 'rabbit', speed: 6.2, phase: 0.2 },
        { at: [126, -538], kind: 'duck', speed: 5.0, phase: 1.7 },
        { at: [239, -446], kind: 'dog', speed: 6.8, phase: 0.9 },
        { at: [324, -333], kind: 'rabbit', speed: 5.6, phase: 2.5 },
        { at: [482, -288], kind: 'duck', speed: 4.8, phase: 0.4 },
        { at: [446, -36], kind: 'dog', speed: 6.4, phase: 1.1 },
        { at: [428, 95], kind: 'rabbit', speed: 5.8, phase: 2.2 },
        { at: [518, 293], kind: 'duck', speed: 5.2, phase: 0.7 },
        { at: [126, 617], kind: 'dog', speed: 6.5, phase: 1.9 },
        { at: [59, 707], kind: 'rabbit', speed: 6.0, phase: 0.3 },
        { at: [-63, 698], kind: 'duck', speed: 4.9, phase: 2.8 },
        { at: [-171, 671], kind: 'dog', speed: 6.4, phase: 1.4 },
        { at: [-189, 581], kind: 'rabbit', speed: 5.5, phase: 2.1 },
        { at: [-293, 455], kind: 'duck', speed: 5.1, phase: 0.6 },
        { at: [-437, 468], kind: 'dog', speed: 6.2, phase: 2.4 },
        { at: [-536, 356], kind: 'rabbit', speed: 5.7, phase: 1.2 },
        { at: [-653, 104], kind: 'duck', speed: 5.3, phase: 0.1 },
        { at: [-617, -27], kind: 'dog', speed: 6.6, phase: 1.8 },
        { at: [-396, -509], kind: 'rabbit', speed: 5.9, phase: 2.7 },
        { at: [-230, -511], kind: 'duck', speed: 5.0, phase: 0.9 },
      ],
      obstacles: [
        { at: [-36, -540], lat: 0, width: 14, kind: 'speedBump' },
        { at: [239, -410], lat: -6, kind: 'coneBlue' },
        { at: [239, -410], lat: 6, kind: 'coneBlue' },
        { at: [419, -18], lat: 6, kind: 'coneOrange' },
        { at: [113, 585], lat: 0, width: 13, kind: 'speedBump' },
        { at: [-14, 689], lat: -6, kind: 'coneBlue' },
        { at: [-14, 689], lat: 6, kind: 'coneOrange' },
        { at: [-464, 437], lat: 0, width: 14, kind: 'speedBump' },
        { at: [-657, 59], lat: -5, kind: 'coneOrange' },
        { at: [-311, -509], lat: 0, width: 13, kind: 'speedBump' },
        { branch: 'shortcut_180', f: 0.62, lat: -3.2, kind: 'coneBlue' },
        { branch: 'shortcut_180', f: 0.62, lat: 3.2, kind: 'coneBlue' },
      ],
      trafficLights: [{ at: [86, -540], offset: 40 }],
      shoulder: { width: 4, tex: 'grass' },
      tunnelOuter: 0x4b5349,
    },
    isBridge: (x, z, y) => y >= 8.5,
    bgm: 0,
  },
  {
    id: 'volcano',
    name: '火山加油站',
    desc: '盘山绕上冒烟的大火山口，一脚油门跳崖飞过滚烫岩浆再一头扎进山洞。路边有三座加油站，慢下来停进加油道会伸出机械触手猛灌氨气，也能冲喷火通道着火狂飙，或者直接撞油泵把整座站炸上天，还得提防路上乱窜的大油罐车和喊着冲过来自爆的马勃胡阿巴。',
    cardBg: 'linear-gradient(135deg,#3d100a,#b71c1c 55%,#ff6f00)',
    layout: 'volcano',
    sky: { top: '#4a1b14', horizon: '#e86a32', bottom: '#2b0d09', sun: [0.32, 0.36, -0.7], sunColor: '#ffaa4a', sunI: 2.5 },
    hemi: ['#ff9c6e', '#3a1a14', 1.05],
    fog: ['#9a3c20', 460, 2850],
    ground: 'volcano',
    groundTint: '#ffffff',
    terrain: {
      size: 4600,
      seg: 220,
      repeat: 28,
      baseFn: (noise) => (x, z) => {
        // 外围三分之二开阔平地（y≈3..7）+ 左下角大火山周边略微低洼岩浆护城河
        const dVolc = Math.hypot(x + 380, z - 240);
        const outerEdge = Math.hypot(x - 120, z - 120);
        const gentle = noise.fbm(x * 0.0032, z * 0.0032, 3) * 4.5;
        const moat = outerEdge > 1180 ? lerp(0, -14, smoothstep(1180, 1520, outerEdge)) : 0;
        const craterDip = dVolc < 130 ? lerp(-10, 0, smoothstep(70, 130, dVolc)) : 0;
        return 3.8 + gentle + moat + craterDip;
      },
      tintFn: (noise) => (x, z, h, col) => {
        const n = noise(x * 0.016, z * 0.016);
        const dVolc = Math.hypot(x + 380, z - 240);
        if (h < -2.0) col.setRGB(1.22, 0.44, 0.16);
        else if (dVolc < 520) col.setRGB(0.45 + n * 0.12, 0.34 + n * 0.09, 0.31 + n * 0.08);
        else col.setRGB(0.66 + n * 0.16, 0.53 + n * 0.12, 0.47 + n * 0.10);
      },
    },
    mountains: { color: 0x3b2420, cap: 0xc23c14, r0: 2150, r1: 580, h0: 190, h1: 310 },
    water: { lava: true, color: '#ff5210', deep: '#240702', y: -3.8 },
    volcanoCrater: {
      x: -380,
      z: 240,
      lavaR: 94,
      lavaY: 175,
      resetAt: [-525, 385],
    },
    track: {
      road: 'volcano',
      wall: 'volcano',
      curbA: '#ff6a18',
      curbB: '#261e1d',
      deckColor: 0x453532,
      checkerA: '#1c120d',
      checkerB: '#ff9a1f',
      boostColor: '#ff8a1f',
      boostPads: [
        { at: [30, -180], lat: 0, len: 14 },
        { at: [405, -405], lat: 0, len: 14 },
        { at: [615, 65], lat: -4, len: 14 },
        { at: [565, 395], lat: 4, len: 14 },
        { at: [215, 665], lat: 0, len: 14 },
        { at: [-290, 420], lat: 0, len: 16 },
        { at: [-790, 340], lat: -3, len: 14 },
        { at: [-200, 610], lat: 0, len: 14 },
        { at: [-380, -35], lat: 0, len: 14 },
        { at: [-645, 240], lat: 0, len: 14 },
        { at: [-205, 355], lat: 0, len: 14 },
        { at: [-560, 275], lat: 0, width: 10, len: 18 },
        { at: [-515, 375], lat: 0, width: 12, len: 22 },
        { at: [-155, 5], lat: 0, width: 10, len: 16 },
      ],
      springPads: [],
      tunnels: [
        { from: [-174, 566], to: [-618, 2], style: 'glassLava', h: 11.8 },
      ],
      balloonCows: [
        { at: [75, -220], side: -1 },
        { at: [605, -345], side: -1 },
        { at: [495, 195], side: 1 },
        { at: [105, 660], side: -1 },
      ],
      volcanoStations: [
        { at: [195, -320], side: 1 },
        { at: [435, 585], side: 1 },
        { at: [-670, -30], side: -1 },
      ],
      volcanoLavaPools: [
        { at: [295, -368], lat: -4.5, width: 11.5, length: 22 },
        { at: [678, -55], lat: 4.0, width: 12.0, length: 24 },
        { at: [345, 635], lat: -4.5, width: 11.5, length: 22 },
        { at: [-55, 630], lat: 3.5, width: 12.0, length: 24 },
        { at: [-735, 45], lat: 4.0, width: 11.5, length: 22 },
        { at: [-50, 230], lat: -3.0, width: 11.0, length: 20 },
      ],
      volcanoFanZones: [
        { at: [195, -320], side: -1, fwdOff: 8, banner: '冲啊别怂', puffCount: 2 },
        { at: [435, 585], side: -1, fwdOff: 6, banner: '加满再跑', puffCount: 2 },
        { at: [-670, -30], side: 1, fwdOff: 6, banner: '别炸我呀', puffCount: 2 },
        { at: [30, -180], side: 1, fwdOff: 0, banner: '飞跃火山', puffCount: 2 },
      ],
      tankerTrucks: [
        { sFrac: 0.09, speed: 20, lat: -5, swayAmp: 5.0, swayFreq: 0.55 },
        { sFrac: 0.23, speed: 22, lat: 4, swayAmp: 5.5, swayFreq: 0.62 },
        { sFrac: 0.36, speed: 19, lat: -4, swayAmp: 4.8, swayFreq: 0.52 },
        { sFrac: 0.58, speed: 20, lat: 3, swayAmp: 4.2, swayFreq: 0.60 },
        { sFrac: 0.76, speed: 18, lat: -3, swayAmp: 4.0, swayFreq: 0.58 },
      ],
      volcanoLaunchers: [
        { at: [-464, 324], width: 24, length: 22, vy: 22, minSpeed: 80, speedDependent: true, reqSpeed: 40 },
      ],
      explosives: [
        { at: [115, -255], lat: 6 },
        { at: [310, -375], lat: -6 },
        { at: [515, -385], lat: 5 },
        { at: [675, -80], lat: -5 },
        { at: [535, 295], lat: 6 },
        { at: [325, 640], lat: -5 },
        { at: [-65, 625], lat: 5 },
        { at: [-785, 225], lat: -4 },
        { at: [-570, 600], lat: 4 },
        { at: [-90, 520], lat: -3 },
        { at: [-70, 150], lat: 3 },
        { at: [-490, -5], lat: -4 },
        { at: [-605, 345], lat: 3 },
        { at: [-275, 415], lat: -3 },
        { at: [-240, 125], lat: 3 },
      ],
      obstacles: [
        { at: [300, -372], lat: 0, width: 15, kind: 'speedBump' },
        { at: [668, -240], lat: 6, kind: 'coneOrange' },
        { at: [565, 130], lat: -6, kind: 'coneBlue' },
        { at: [565, 130], lat: 6, kind: 'coneBlue' },
        { at: [115, 662], lat: 0, width: 15, kind: 'speedBump' },
        { at: [-740, 450], lat: -5, kind: 'coneOrange' },
        { at: [-280, -15], lat: 5, kind: 'coneBlue' },
      ],
      shoulder: { width: 4, tex: 'volcano' },
      tunnelOuter: 0x2d211e,
    },
    isBridge: (x, z, y) => y >= 13.5,
    jumpGap: (x, z, y, f) => f > 0.915 && f < 0.992 && y > 36 && y < 257 && x > -456 && x < -204 && z < 316 && z > 64,
    cliffDrop: (x, z, y, side, rx, rz, f) => {
      if (y < 28 || y > 250 || f > 0.92) return false;
      const vx = x + 380;
      const vz = z - 240;
      return (vx * (side * rx) + vz * (side * rz)) > 0;
    },
    bgm: 1,
  },
  {
    id: 'intestine',
    name: '十二指大道',
    desc: '照着人体十二指肠大弯套出来的圆管赛道，头尾缺口用一根直铁管当起终点接起来。宽大球腔和失重悬浮大腔里连着三条窄洞岔管，管壁上烂出胃穿孔大破洞，一路经过大落差降部、大血管夹道缩口和扯着十二指肠悬肌往上爬的升部，路上全是酸水、便便、爆浆脓疱、喷胆汁的乳头、大粪球、绒毛触手和满地乱扭的蛔虫宝宝。',
    cardBg: 'linear-gradient(135deg,#24080e,#5e1924 58%,#4c6b20)',
    layout: 'intestine',
    hideOutdoor: true,
    noClouds: true,
    sky: { top: '#2b0d14', horizon: '#3c151f', bottom: '#22090f', sun: [0.3, 0.85, -0.4], sunColor: '#ffd4c8', sunI: 1.55, noSun: true },
    hemi: ['#f2a2a8', '#7d3f48', 1.85],
    fog: ['#3f141e', 110, 460],
    ground: 'intestine',
    groundTint: '#ffffff',
    terrain: {
      size: 3200,
      seg: 200,
      repeat: 26,
      baseFn: (noise, cx, cz) => (x, z) =>
        3.5 + noise.fbm(x * 0.006, z * 0.006, 4) * 14 + Math.max(0, Math.hypot(x - cx, z - cz) - 520) * 0.16,
      tintFn: (noise) => (x, z, h, col) => {
        const n = noise(x * 0.02, z * 0.02);
        if (n > 0.22) col.setRGB(0.72, 0.62, 0.34);
        else col.setRGB(0.82 + n * 0.2, 0.44 + n * 0.1, 0.48 + n * 0.1);
      },
    },
    mountains: { color: 0x381018, r0: 950, r1: 350, h0: 95, h1: 170 },
    track: {
      road: 'intestine',
      wall: 'intestine',
      curbA: '#8b2f3c',
      curbB: '#4a1821',
      deckColor: 0x3b151b,
      checkerA: '#1d070b',
      checkerB: '#d8be7c',
      boostColor: '#a6ff2e',
      tube: {
        radius: 21.5,
        ironPipe: {
          fromF: 0.986,
          toF: 0.066,
          r: 16.5,
          fadeF: 0.012,
          label: '直线铁管通道口',
        },
        zones: [
          { f: 0.095, r: 6.2, w: 0.020, label: '幽门进肠缩口' },
          { f: 0.168, r: 32.5, w: 0.056, label: '十二指肠球部巨腔' },
          { f: 0.258, r: 13.5, w: 0.028, label: '上曲急拐弯' },
          { f: 0.362, r: 23.0, w: 0.055, label: '十二指肠降部' },
          { f: 0.480, r: 5.8, w: 0.026, label: '大血管夹道细管' },
          { f: 0.585, r: 31.5, w: 0.062, label: '水平失重悬浮大腔' },
          { f: 0.725, r: 21.5, w: 0.048, label: '升部内凹深钩' },
          { f: 0.848, r: 24.0, w: 0.046, label: '悬肌空肠曲' },
        ],
        perforations: [
          { f: 0.172, theta: -2.18, rd: 22, rx: 16, label: '胃穿孔大破洞' },
          { f: 0.365, theta: -2.55, rd: 16, rx: 11, label: '降部肠壁天窗' },
          { f: 0.578, theta: 2.08, rd: 20, rx: 15, label: '胃穿孔渗雾口' },
          { f: 0.635, theta: -2.75, rd: 16, rx: 12, label: '失重腔顶破洞' },
          { f: 0.835, theta: 2.22, rd: 15, rx: 11, label: '空肠曲悬肌天窗' },
        ],
        gravityZones: [
          { f0: 0.30, f1: 0.44, scale: 0.46, fade: 0.024, label: '降部失重滑翔段' },
          { f0: 0.52, f1: 0.69, scale: 0.28, fade: 0.026, label: '水平部失重悬浮大腔' },
          { f0: 0.74, f1: 0.91, scale: 0.36, fade: 0.024, label: '升部空肠曲轻身段' },
        ],
        landmarks: [
          { f: 0.066, kind: 'tunnel', title: '出铁管进肠口' },
          { f: 0.168, kind: 'bend', title: '十二指肠球部巨腔' },
          { f: 0.258, kind: 'bend', title: '上曲急拐弯' },
          { f: 0.362, kind: 'ramp', title: '降部大落差长坡' },
          { f: 0.480, kind: 'shortcut', title: '大血管夹道细管' },
          { f: 0.585, kind: 'super', title: '水平部分失重浮腔' },
          { f: 0.740, kind: 'bend', title: '升部内凹深钩弯' },
          { f: 0.848, kind: 'fork', title: '悬肌吊起空肠曲' },
          { f: 0.986, kind: 'tunnel', title: '进直铁管冲线口' },
        ],
      },
      boostPads: [
        { f: 0.165, lat: 0, width: 7.4, len: 16 },
        { f: 0.345, lat: 0, width: 7.0, len: 15 },
        { f: 0.585, lat: 0, width: 7.8, len: 16 },
        { f: 0.825, lat: 0, width: 7.0, len: 15 },
        { branch: 'branch_perforation_bypass', f: 0.48, lat: 0, width: 5.2, len: 13 },
        { branch: 'branch_bile_duct', f: 0.50, lat: 0, width: 5.2, len: 14 },
        { branch: 'branch_mesentery_cave', f: 0.52, lat: 0, width: 5.2, len: 13 },
      ],
      springPads: [],
      tunnels: [],
      bileJets: [
        { f: 0.330, theta: -0.92, phase: 0.0, period: 4.4, name: '大乳头喷汁口' },
        { f: 0.398, theta: -0.78, phase: 2.1, period: 4.4, name: '小乳头喷汁口' },
      ],
      acidPools: [
        { f: 0.115, theta: -0.34, r: 5.4 },
        { f: 0.158, theta: 0.32, r: 6.2 },
        { f: 0.205, theta: -0.28, r: 6.2 },
        { f: 0.255, theta: 0.32, r: 4.8 },
        { f: 0.315, theta: -0.28, r: 5.2 },
        { f: 0.375, theta: 0.28, r: 5.4 },
        { f: 0.425, theta: -0.28, r: 5.0 },
        { f: 0.545, theta: -0.34, r: 6.2 },
        { f: 0.602, theta: 0.34, r: 6.4 },
        { f: 0.658, theta: -0.28, r: 5.6 },
        { f: 0.735, theta: 0.28, r: 5.2 },
        { f: 0.818, theta: -0.28, r: 5.4 },
        { f: 0.915, theta: 0.24, r: 4.6 },
      ],
      pustules: [
        { f: 0.105, theta: 0.36, r: 2.4 },
        { f: 0.175, theta: -0.45, r: 3.1 },
        { f: 0.232, theta: 0.40, r: 2.8 },
        { f: 0.302, theta: -0.36, r: 2.5 },
        { f: 0.388, theta: 0.42, r: 2.8 },
        { f: 0.478, theta: 0.22, r: 1.8 },
        { f: 0.558, theta: -0.48, r: 3.1 },
        { f: 0.625, theta: 0.46, r: 3.0 },
        { f: 0.715, theta: -0.36, r: 2.6 },
        { f: 0.805, theta: 0.38, r: 2.8 },
        { f: 0.902, theta: -0.30, r: 2.4 },
      ],
      dungBalls: [
        { f: 0.28, theta: 0, speed: 11.5 },
        { f: 0.56, theta: 0, speed: 12.0 },
        { f: 0.82, theta: 0, speed: 12.2 },
      ],
      poopFloods: [
        { f0: 0.140, f1: 0.195, theta: 0.0, halfArc: 0.42, flow: 1.0, push: 5.0 },
        { f0: 0.305, f1: 0.378, theta: -0.04, halfArc: 0.48, flow: 1.45, push: 7.4 },
        { f0: 0.405, f1: 0.452, theta: 0.05, halfArc: 0.44, flow: 1.35, push: 6.6 },
        { f0: 0.542, f1: 0.625, theta: 0.0, halfArc: 0.46, flow: 1.10, push: 4.8 },
        { f0: 0.715, f1: 0.772, theta: -0.04, halfArc: 0.44, flow: -0.95, push: -4.2 },
      ],
      poopFalls: [
        { f: 0.172, theta: -0.16, w: 7.4 },
        { f: 0.365, theta: 0.18, w: 6.8 },
        { f: 0.578, theta: -0.20, w: 8.2 },
        { f: 0.635, theta: 0.20, w: 7.2 },
        { f: 0.835, theta: 0.02, w: 7.0 },
      ],
      villiPatches: [
        { f: 0.135, theta: 0.46, r: 4.2 },
        { f: 0.195, theta: -0.46, r: 4.4 },
        { f: 0.268, theta: 0.38, r: 3.5 },
        { f: 0.352, theta: -0.44, r: 3.8 },
        { f: 0.420, theta: 0.40, r: 3.5 },
        { f: 0.468, theta: -0.24, r: 2.4 },
        { f: 0.535, theta: 0.50, r: 4.2 },
        { f: 0.598, theta: -0.52, r: 4.4 },
        { f: 0.695, theta: 0.44, r: 3.8 },
        { f: 0.785, theta: -0.42, r: 3.8 },
        { f: 0.890, theta: 0.34, r: 3.2 },
      ],
      ascarisBabies: [
        { f: 0.145, theta: -0.28, dir: 1 },
        { f: 0.190, theta: 0.32, dir: -1 },
        { f: 0.320, theta: -0.20, dir: 1 },
        { f: 0.390, theta: 0.26, dir: -1 },
        { f: 0.565, theta: -0.26, dir: 1 },
        { f: 0.630, theta: 0.30, dir: -1 },
        { f: 0.745, theta: -0.32, dir: 1 },
        { f: 0.845, theta: 0.24, dir: -1 },
        { branch: 'branch_perforation_bypass', f: 0.55, theta: -0.15, dir: 1 },
        { branch: 'branch_bile_duct', f: 0.62, theta: 0.18, dir: -1 },
        { branch: 'branch_mesentery_cave', f: 0.45, theta: -0.20, dir: 1 },
      ],
      kidneyGuards: [
        { f: 0.142, theta: 0.28 },
        { f: 0.222, theta: -0.26 },
        { f: 0.342, theta: 0.24 },
        { f: 0.562, theta: -0.28 },
        { f: 0.652, theta: 0.28 },
        { f: 0.768, theta: -0.24 },
        { f: 0.878, theta: 0.22 },
      ],
      obstacles: [
        { f: 0.110, theta: 0.25, kind: 'freshPoop' },
        { f: 0.148, theta: -0.32, kind: 'oldPoop' },
        { f: 0.188, theta: 0.36, kind: 'freshPoop' },
        { f: 0.235, theta: -0.30, kind: 'oldPoop' },
        { f: 0.285, theta: 0.28, kind: 'freshPoop' },
        { f: 0.335, theta: -0.28, kind: 'oldPoop' },
        { f: 0.382, theta: 0.34, kind: 'freshPoop' },
        { f: 0.432, theta: -0.32, kind: 'oldPoop' },
        { f: 0.472, theta: 0.18, kind: 'freshPoop' },
        { f: 0.525, theta: -0.26, kind: 'oldPoop' },
        { f: 0.568, theta: 0.36, kind: 'freshPoop' },
        { f: 0.615, theta: -0.36, kind: 'oldPoop' },
        { f: 0.668, theta: 0.34, kind: 'freshPoop' },
        { f: 0.722, theta: -0.32, kind: 'oldPoop' },
        { f: 0.775, theta: 0.32, kind: 'freshPoop' },
        { f: 0.832, theta: -0.30, kind: 'oldPoop' },
        { f: 0.888, theta: 0.28, kind: 'freshPoop' },
        { f: 0.935, theta: -0.24, kind: 'oldPoop' },
      ],
      shoulder: null,
      tunnelOuter: 0x451820,
    },
    isBridge: () => false,
    bgm: 2,
  },
  {
    id: 'playground',
    name: '试炼场',
    desc: '专门用来瞎跑试招的大场地，没终点可以一直冲线，五种掉落物和加速带都摆齐了。',
    cardBg: 'linear-gradient(135deg,#e65100,#ff9800 55%,#ffd54f)',
    layout: 'playground',
    freeRoam: true,
    sky: { top: '#2b7de0', horizon: '#d6eeff', bottom: '#8fc0de', sun: [0.42, 0.58, -0.52], sunColor: '#fff4dc', sunI: 2.7 },
    hemi: ['#dff0ff', '#6e8c58', 1.15],
    fog: ['#d4ebfc', 460, 2600],
    ground: 'grass',
    groundTint: '#ffffff',
    terrain: {
      size: 3600,
      seg: 220,
      repeat: 22,
      baseFn: (noise, cx, cz) => (x, z) => {
        const dist = Math.hypot(x - cx, z - cz);
        return noise.fbm(x * 0.004, z * 0.004, 3) * 3.5 + Math.max(0, dist - 880) * 0.12;
      },
      tintFn: (noise) => (x, z, h, col) => {
        const n = noise(x * 0.02, z * 0.02);
        if (h < -0.8) col.setRGB(1.25, 1.1, 0.8);
        else col.setRGB(0.88 + n * 0.2, 0.97 + n * 0.08, 0.86);
      },
    },
    mountains: { color: 0x739c70, r0: 1650, r1: 520, h0: 120, h1: 180 },
    track: {
      road: 'playground', wall: 'playground', curbA: '#ff8a00', curbB: '#ffffff', deckColor: 0xb9c0cc,
      checkerA: '#111111', checkerB: '#ffffff', boostColor: '#27c7ff',
      boostPads: [
        { at: [-260, -400], lat: -12 },
        { at: [-260, -400], lat: 0 },
        { at: [-260, -400], lat: 12 },
        { at: [-215, -400], side: -1, len: 16 },
        { at: [-215, -400], side: 1, len: 16 },
        { at: [195, -400], side: -1, len: 16 },
        { at: [250, -400], side: 1, len: 16 },
        { at: [340, -400], lat: 0 },
        { at: [400, -400], lat: 0 },
        { at: [610, -255], side: -1, len: 15 },
        { at: [610, -48], lat: 0 },
        { at: [610, 155], side: 1, len: 15 },
        { at: [230, 345], lat: 0 },
        { at: [-130, 335], lat: 0 },
        { at: [-330, 405], side: 1, len: 15 },
        { at: [-600, 165], lat: 0 },
        { at: [-600, -180], side: -1, len: 15 },
      ],
      springPads: [
        { at: [-180, -400], lat: -9, style: 'mushroom', jumpHeight: 14 },
        { at: [-180, -400], lat: 9, style: 'spring', jumpHeight: 14 },
        { at: [38, -400], lat: 0, style: 'spring', jumpHeight: 14 },
        { at: [115, 405], lat: 0, style: 'mushroom', jumpHeight: 14 },
        { at: [-600, -50], lat: 0, style: 'spring', jumpHeight: 14 },
      ],
      tunnels: [{ from: [-600, 145], to: [-600, 5] }],
      trafficLights: [{ at: [-40, -400], offset: 40 }, { at: [610, -175], offset: 15 }],
      railway: { crossings: [[85, -400], [52, 424]], period: 45, offset: 35, speed: 135 },
      balloonCows: [
        { at: [-335, -400], side: 1 },
        { at: [140, -400], side: -1 },
        { at: [305, -400], side: 1 },
        { at: [610, -305], side: -1 },
      ],
      obstacles: [
        { at: [-300, -400], lat: 0, width: 16, kind: 'speedBump' },
        { at: [-285, -400], lat: -11, kind: 'coneBlue' },
        { at: [-285, -400], lat: 11, kind: 'coneBlue' },
        { at: [-135, -400], lat: -13, kind: 'coneBlue' },
        { at: [-135, -400], lat: -9, kind: 'coneBlue' },
        { at: [-135, -400], lat: -3, kind: 'coneOrange' },
        { at: [-110, -400], lat: 4, kind: 'icePillar' },
        { at: [-110, -400], lat: 12, kind: 'icePillar' },
        { at: [-85, -400], lat: -10, kind: 'oldPoop' },
        { at: [-85, -400], lat: 8, kind: 'freshPoop' },
        { at: [15, -400], lat: -6, width: 14, kind: 'speedBump' },
        { at: [15, -400], lat: 11, kind: 'coneOrange' },
        { at: [22, -400], lat: 3, kind: 'freshPoop' },
        { at: [460, -395], lat: -8, kind: 'icePillar' },
        { at: [460, -395], lat: 9, kind: 'oldPoop' },
        { at: [610, -140], lat: -8, kind: 'coneBlue' },
        { at: [610, -140], lat: 8, kind: 'coneBlue' },
        { at: [610, 115], lat: 0, width: 18, kind: 'speedBump' },
        { at: [410, 405], lat: -7, kind: 'coneOrange' },
        { at: [410, 405], lat: 6, kind: 'freshPoop' },
        { at: [165, 375], lat: -8, kind: 'icePillar' },
        { at: [165, 375], lat: 8, kind: 'oldPoop' },
        { at: [-220, 385], lat: 0, width: 16, kind: 'speedBump' },
        { at: [-470, 360], lat: -10, kind: 'coneBlue' },
        { at: [-470, 360], lat: 0, kind: 'coneOrange' },
        { at: [-470, 360], lat: 10, kind: 'freshPoop' },
        { at: [-600, -120], lat: -11, kind: 'icePillar' },
        { at: [-600, -120], lat: 11, kind: 'oldPoop' },
      ],
      shoulder: { width: 6, tex: 'plaza' },
      tunnelOuter: 0x7b8391,
    },
    isBridge: (x, z, y) => x < -530 && z < -120 && z > -330 && y > 3.5,
    bgm: 3,
  },
  {
    id: 'midi_falls',
    name: '密地寺瀑布',
    layout: 'midi_falls',
    noWalls: true,
    canyonMode: true,
    abyssY: -22,
    cardBg: 'linear-gradient(135deg,#0f8eb8,#2cb87a 52%,#f4c74e)',
    sky: {
      top: '#0c72eb',
      mid: '#64d0ff',
      horizon: '#fff1cc',
      sun: [0.44, 0.72, -0.50],
      sunColor: '#fff6da',
      sunI: 2.48,
    },
    hemi: ['#d8f3ff', '#4b7e48', 1.52],
    fog: ['#d6f2fc', 1650, 4400],
    ground: 'canyon_moss',
    water: { y: -124, color: '#14bdd0', deep: '#063d5c' },
    terrain: {
      size: 5600,
      seg: 240,
      repeat: 34,
      baseFn: (noise, cx, cz) => (x, z) => {
        // 全尺寸 ~4450m 大峡谷地形：南岸绿谷(33m) -> 东岸巨莲湖(15m底/22.2m水面) -> 东西大弯爬升 -> 北巅 166m 单边悬崖(外侧实心高山 280m+，内侧直坠 -116m 深谷！)
        const rCenter = Math.hypot(x - cx, z - cz);

        // 1) 中央瀑布云海深渊（紧贴 166m 北崖路内侧边缘，车轮内侧紧挨 280m 垂直绝壁与翻涌云海！）
        const dxG = (x + 15) / 405;
        const dzG = (z + 235) / 505;
        const dGorge = Math.hypot(dxG, dzG);
        const gorgeMask = dGorge < 1.04
          ? Math.pow(Math.max(0, 1 - Math.max(0, dGorge - 0.78) / 0.26), 1.25)
          : 0;

        // 2) 东岸巨型荷花翡翠浅潭盆地（水面在 y=22.2m，潭底稳在 y=15.0m，开阔清澈）
        const dxPool = (x - 455) / 215;
        const dzPool = (z - 45) / 280;
        const dPool = Math.hypot(dxPool, dzPool);
        const poolMask = dPool < 1.22
          ? Math.pow(Math.max(0, 1 - Math.max(0, dPool - 0.56) / 0.66), 1.25)
          : 0;

        // 3) 渐进拔高的北部高山脊（外侧稳固山体一直拔高到 270~360m，成为北崖悬崖路绝对可靠的靠山岩壁！）
        const northRamp = z < -100 ? Math.min(155, Math.pow(Math.max(0, -100 - z) / 610, 1.36) * 134) : 0;
        const northBackWall = z < -706 ? Math.min(210, Math.pow(Math.max(0, -706 - z), 1.14) * 1.15) : 0;
        const eastHill = x > 665 ? Math.min(165, (x - 665) * 0.52) : 0;
        const westHill = x < -665 ? Math.min(160, (-665 - x) * 0.52) : 0;
        const southHill = z > 560 ? Math.min(140, (z - 560) * 0.42) : 0;
        const farPeaks = Math.max(0, rCenter - 1050) * 0.44;
        const gentleRoll = noise.fbm(x * 0.0022, z * 0.0022, 3) * 16
          + Math.abs(noise(x * 0.006, z * 0.006)) * 5;

        let h = 32.0 + northRamp + northBackWall + eastHill + westHill + southHill + farPeaks + gentleRoll;

        if (poolMask > 0.001) {
          const poolFloor = 15.0 + noise(x * 0.012, z * 0.012) * 1.8;
          h = h * (1 - poolMask) + poolFloor * poolMask;
        }
        // 北崖外侧 z < -704 绝对保留实心高山崖壁，而内侧 z > -688 立刻陡降进 280m 云海大峡谷！
        const northKeepWall = z < -688 ? Math.min(1, (-688 - z) / 20) : 0;
        const effGorge = gorgeMask * (1 - northKeepWall);
        if (effGorge > 0.001) {
          const abyssFloor = -118 + noise(x * 0.008, z * 0.008) * 14;
          h = h * (1 - effGorge) + abyssFloor * effGorge;
        }
        return h;
      },
      tintFn: (noise) => (x, z, h, col) => {
        const n = noise(x * 0.010, z * 0.010);
        if (h < -18) {
          col.setRGB(0.36 + n * 0.08, 0.45 + n * 0.08, 0.52);
        } else if (h > 170) {
          col.setRGB(0.76 + n * 0.1, 0.77 + n * 0.08, 0.74);
        } else if (h > 96) {
          col.setRGB(0.54 + n * 0.12, 0.68 + n * 0.1, 0.52 + n * 0.08);
        } else {
          col.setRGB(0.52 + n * 0.12, 0.86 + n * 0.08, 0.44 + n * 0.08);
        }
      },
    },
    mountains: { color: 0x3a736e, r0: 2150, r1: 980, h0: 240, h1: 480 },
    isBridge: (x, z) => (
      // 西岸跨瀑彩虹大石拱桥
      (x > -465 && x < -290 && z > 10 && z < 285)
      // 东岸巨型荷花翡翠浅潭浮道
      || (x > 465 && x < 630 && z > -145 && z < 265)
      // 中央巨瀑穿心密道架空段
      || (x > -310 && x < 395 && z > -190 && z < 205)
    ),
    // 六个关键点位：前面所有圈只走外环四个高山云海点位(early)，最后一圈切换改走中央大瀑布穿心两个点位(final)！
    keyPoints: [
      { id: 'kp_1', phase: 'early', f: 0.12, lat: 0, side: 1, offset: 38, solidR: 15, radius: 34, kind: 'cathedral_pagoda', title: '南崖圣光金佛殿' },
      { id: 'kp_2', phase: 'early', f: 0.28, lat: 0, side: 1, offset: 38, solidR: 15, radius: 34, kind: 'mosque_taoist', title: '东潭巨莲清真观' },
      { id: 'kp_3', phase: 'early', f: 0.58, lat: 0, side: 1, offset: 40, solidR: 15, radius: 36, kind: 'hindu_belfry', title: '云端山巅神塔阁' },
      { id: 'kp_4', phase: 'early', f: 0.915, lat: 0, side: 1, offset: 40, solidR: 14.5, radius: 36, kind: 'lotus_mosque_bagua', title: '跨瀑彩虹莲花桥' },
      { id: 'kp_5', phase: 'final', branch: 'branch_waterfall_core', f: 0.52, lat: 0, side: 0, offset: 0, solidR: 0, radius: 36, kind: 'waterfall_grotto_beacon', title: '巨瀑水帘穿心台' },
      { id: 'kp_6', phase: 'final', branch: 'branch_waterfall_core', f: 0.80, lat: 0, side: 0, offset: 0, solidR: 0, radius: 36, kind: 'five_faith_arch', title: '瀑心万教大牌坊' },
    ],
    track: {
      road: 'stone_mountain',
      roadRough: 0.88,
      wall: 'highway',
      curbA: '#ffd24a',
      curbB: '#262930',
      deckColor: 0x3b4048,
      checkerA: '#1d2026',
      checkerB: '#fff2cc',
      boostColor: '#ffd43b',
      boostPads: [
        { f: 0.06, lat: 0, width: 6.2, len: 18 },
        { f: 0.20, lat: 0, width: 6.2, len: 18 },
        { f: 0.37, lat: 0, width: 6.2, len: 18 },
        { f: 0.54, lat: 0, width: 6.2, len: 18 },
        { f: 0.72, lat: 0, width: 6.2, len: 18 },
        { f: 0.85, lat: 0, width: 6.2, len: 18 },
        { f: 0.96, lat: 0, width: 6.2, len: 18 },
        { branch: 'branch_cliff_ascent', f: 0.45, lat: 0, width: 5.0, len: 16 },
        { branch: 'branch_cliff_descent', f: 0.45, lat: 0, width: 5.0, len: 16 },
        { branch: 'branch_waterfall_core', f: 0.26, lat: 0, width: 5.8, len: 16 },
        { branch: 'branch_waterfall_core', f: 0.66, lat: 0, width: 5.8, len: 16 },
      ],
      springPads: [],
      tunnels: [],
      obstacles: [],
    },
    bgm: 0,
  },
];

export const MODES = [
  { id: 'speed', name: '竞速模式', desc: '全员属性一样，纯拼漂移拐弯真本事' },
  { id: 'item', name: '道具模式', desc: '全员属性一样，导弹、香蕉皮、天使、磁铁、氨气' },
  { id: 'wild', name: '狂野模式', desc: '各有八项真本事，能打能扛充气快慢全不同' },
];
