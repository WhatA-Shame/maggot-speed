import { clamp } from './util.js';
import { buildSpringPads, updateSpringPads, buildRailway, buildBalloonCows, updateBalloonCows, buildHighwayRamps } from './trackExtras.js';
import { buildObstacles, resetObstacles, updateObstacles, resolveObstacleHits } from './obstacles.js';
import { buildMapHazards, resetMapHazards, updateMapHazards, resolveMapHazardHits } from './mapHazards.js';
import { buildVolcanoMechanics, resetVolcanoMechanics, resolveVolcanoMechanicsFixed, updateVolcanoMechanicsFrame } from './volcanoMechanics.js';

// 赛道交互点与动态机关统一插件总线：maps / obstacles / hazards / railway / lights 全在此挂载

export function buildTrackPlugins(track, trackCfg, groundFn, root, mapName) {
  buildSpringPads(track, trackCfg, root);
  buildRailway(track, trackCfg, groundFn, root, mapName);
  buildHighwayRamps(track, trackCfg, groundFn, root);
  buildBalloonCows(track, trackCfg, groundFn, root);
  buildObstacles(track, trackCfg, groundFn, root);
  buildMapHazards(track, trackCfg, root);
  buildVolcanoMechanics(track, trackCfg, groundFn, root);
}

export function resetTrackPlugins(track, racersOrPlayer, scene = null, envCtx = null) {
  const list = Array.isArray(racersOrPlayer) ? racersOrPlayer : racersOrPlayer ? [racersOrPlayer] : [];
  for (const r of list) {
    r._prevTrafficD = r.d;
    r.wantedCooldown = 0;
  }
  if (track?.trafficLights) {
    for (const tl of track.trafficLights) {
      tl.cycle = 0;
      tl.time = tl.offset ?? 0;
    }
  }
  const rails = track?.railways?.length ? track.railways : track?.railway ? [track.railway] : [];
  for (const rail of rails) {
    rail.time = rail.offset ?? 35;
    rail.trainActive = false;
    rail.warningActive = false;
    rail.trainGroup.visible = false;
    rail.roarPlayedCycle = -1;
    rail.bellTimer = 0;
    for (const cr of rail.crossings || []) {
      cr.warningActive = false;
      cr.trainBlocking = false;
      cr.etaSec = 99;
      cr.warnCycle = 0;
    }
  }
  if (track?.balloonCows) {
    for (const cow of track.balloonCows) {
      cow.cryT = 0;
      cow.squashT = 0;
      cow.hitCd = 0;
      cow.reinflateT = 0;
    }
  }
  resetObstacles(track);
  resetMapHazards(track);
  resetVolcanoMechanics(track, list, scene, envCtx);
  track?.resetTubeSpasms?.();
}

export function disposeTrackPlugins(track) {
  if (track?.trafficLights) {
    for (const tl of track.trafficLights) tl.screen?.tex?.dispose();
  }
  const rails = track?.railways?.length ? track.railways : track?.railway ? [track.railway] : [];
  for (const r of rails) r.railBoard?.tex?.dispose();
}

const OBSTACLE_OUTCOMES = {
  bump: { sfx: 'speedBump', shake: 0.42 },
  coneFly: { sfx: 'coneKnock', shake: 0.14 },
  coneHard: { sfx: 'obstacleHard', shake: 0.46 },
  iceBreak: { sfx: 'iceShatter', shake: 0.34 },
  iceHard: { sfx: 'obstacleHard', shake: 0.52 },
  oldPoopBreak: { sfx: 'poopSplat', shake: 0.28, filth: [0.38, 'old'] },
  oldPoopHard: { sfx: 'obstacleHard', shake: 0.48 },
  freshPoop: { sfx: 'poopSplat', shake: 0.30, filth: [1.0, 'fresh'] },
};

function handleObstacleHit(ctx, r, ob, outcome) {
  const spec = OBSTACLE_OUTCOMES[outcome] || { sfx: 'obstacleHard' };
  if (r.isPlayer) ctx.audio.play(spec.sfx);
  else ctx.sfx(spec.sfx, r);

  if (!r.isPlayer) return;
  if (spec.shake) ctx.addShake(spec.shake);
  if (spec.filth) ctx.hud.addFilth(spec.filth[0], spec.filth[1]);
}

export function stepTrackPluginsFixed(ctx) {
  const { track, racers, time, sunDir, fx, state, hud, audio } = ctx;
  const activeRacers = ctx.isNetRace ? racers.filter((r) => !r.isRemote) : racers;
  resolveObstacleHits(track, activeRacers, time, {
    pushRacer: (r, dx, dz) => ctx.pushRacer(r, dx, dz),
    fx,
    onHit: (r, ob, outcome) => handleObstacleHit(ctx, r, ob, outcome),
  });
  resolveMapHazardHits(track, activeRacers, time, sunDir, {
    pluginCtx: ctx,
    nowTime: time,
    pushRacer: (r, dx, dz) => ctx.pushRacer(r, dx, dz),
    fx,
    onAnimalFly: (r) => {
      if (r.isPlayer) {
        audio.play('animalFly');
        ctx.addShake(0.22);
      } else if (state === 'race') {
        ctx.sfx('animalFly', r);
      }
    },
    onAnimalSquash: (r) => {
      if (r.isPlayer) {
        audio.play('animalSquash');
        hud.flash();
        hud.addFilth(0.95, 'blood');
        ctx.addShake(0.55);
      } else if (state === 'race') {
        ctx.sfx('animalSquash', r);
      }
    },
    onExplode: (ex) => {
      const pl = ctx.player;
      if (pl && Math.hypot(ex.x - pl.x, ex.z - pl.z) < 160) audio.play('explode');
    },
    onExplodeRacer: (r) => {
      if (r.isPlayer) {
        hud.flash();
        ctx.addShake(0.72);
      }
    },
    onAcidHit: (r) => {
      if (r.isPlayer) {
        audio.play('acidFizz');
        hud.addFilth(0.45, 'acid');
        ctx.addShake(0.16);
      } else if (state === 'race') {
        ctx.sfx('acidFizz', r);
      }
    },
    onPustuleHit: (r) => {
      if (r.isPlayer) {
        audio.play('pustulePop');
        hud.flash();
        hud.addFilth(1.25, 'pus');
        ctx.addShake(0.88);
      } else if (state === 'race') {
        ctx.sfx('pustulePop', r);
      }
    },
    onDungTrap: (r) => {
      if (r.isPlayer) {
        audio.play('dungTrap');
        hud.flash();
        hud.addFilth(0.9, 'fresh');
        ctx.addShake(0.85);
      } else if (state === 'race') {
        ctx.sfx('dungTrap', r);
      }
    },
    onVilliGrab: (r) => {
      if (r.isPlayer) {
        audio.play('villiGrab');
        ctx.addShake(0.45);
      } else if (state === 'race') {
        ctx.sfx('villiGrab', r);
      }
    },
    onVilliBreak: (r) => {
      if (r.isPlayer) {
        audio.play('villiBreak');
        ctx.addShake(0.28);
      } else if (state === 'race') {
        ctx.sfx('villiBreak', r);
      }
    },
    onAscarisHit: (r) => {
      if (r.isPlayer) {
        audio.play('ascarisSquish');
        hud.addFilth(0.75, 'slime');
        ctx.addShake(0.36);
      } else if (state === 'race') {
        ctx.sfx('ascarisSquish', r);
      }
    },
    onAscarisSmack: (r) => {
      if (r.isPlayer) {
        audio.play('ascarisSmack');
        ctx.addShake(0.24);
      } else if (state === 'race') {
        ctx.sfx('ascarisSmack', r);
      }
    },
    onPoopFlood: (r) => {
      if (r.isPlayer) {
        audio.play('acidFizz');
        hud.addFilth(0.32, 'fresh');
        ctx.addShake(0.14);
      } else if (state === 'race') {
        ctx.sfx('acidFizz', r);
      }
    },
    onPoopFall: (r) => {
      if (r.isPlayer) {
        audio.play('dungTrap');
        hud.flash();
        hud.addFilth(0.95, 'fresh');
        ctx.addShake(0.62);
      } else if (state === 'race') {
        ctx.sfx('dungTrap', r);
      }
    },
    onShieldBlock: (r) => {
      if (r.isPlayer) {
        audio.play('shield');
        ctx.addShake(0.32);
      } else if (state === 'race') {
        ctx.sfx('shield', r);
      }
    },
  });
  resolveVolcanoMechanicsFixed(track, activeRacers, 1 / 60, time, ctx);
}

function updateTrafficLights(ctx, dt, racing) {
  const lights = ctx.track?.trafficLights;
  if (!lights || !lights.length) return;
  for (const tl of lights) {
    if (ctx.isNetRace) {
      const tVal = (tl.offset ?? 0) + Math.max(0, ctx.raceTime || 0);
      tl.cycle = Math.floor(tVal / 60);
      tl.time = tVal % 60;
    } else {
      const nextT = tl.time + dt;
      if (nextT >= 60) tl.cycle = (tl.cycle || 0) + 1;
      tl.time = nextT % 60;
    }
    const phase = tl.time < 45 ? 'green' : tl.time < 48 ? 'yellow' : 'red';
    const leftSec = phase === 'green' ? Math.ceil(45 - tl.time) : phase === 'yellow' ? Math.ceil(48 - tl.time) : Math.ceil(60 - tl.time);
    tl.phase = phase;
    tl.leftSec = leftSec;
    tl.redMat.emissiveIntensity = phase === 'red' ? 3.8 : 0.05;
    tl.yellowMat.emissiveIntensity = phase === 'yellow' ? 3.6 : 0.05;
    tl.greenMat.emissiveIntensity = phase === 'green' ? 3.4 : 0.05;
    tl.screen.update(phase, leftSec);
  }

  if (ctx.wantedCooldown > 0) ctx.setWantedCooldown(Math.max(0, ctx.wantedCooldown - dt));
  const L = ctx.track.length;
  const list = ctx.racers?.length ? ctx.racers : (ctx.player ? [ctx.player] : []);
  for (const r of list) {
    if (r.isRemote) continue;
    if (r.wantedCooldown > 0) r.wantedCooldown = Math.max(0, r.wantedCooldown - dt);
    const prevD = r._prevTrafficD ?? r.d;
    const curD = r.d;
    r._prevTrafficD = curD;
    if (!racing || r.isPolice || r.isKidneyGuard || r.policeStunned || r.finished || r.resetT > 0 || r.trainAirT > 0 || r.onMountain || r.activeBranch) continue;
    if ((r.wantedCooldown || 0) > 0) continue;
    if (r.isPlayer && ctx.wantedCooldown > 0) continue;
    const moved = ((curD - prevD) % L + L) % L;
    if (moved <= 0.01 || moved >= 35) continue;
    for (const tl of lights) {
      if (tl.phase !== 'red') continue;
      const toTl = ((tl.d - prevD) % L + L) % L;
      if (toTl <= moved) {
        r.wantedCooldown = r.isPlayer ? 2.5 : 4.5;
        ctx.onRedLightBreach(r);
        break;
      }
    }
  }
}

const RAIL_WARN_LEAD = 3.5;

const modPos = (v, p) => ((v % p) + p) % p;

function inCyclicWindow(phase, a, b, period) {
  const start = modPos(a, period);
  return modPos(phase - start, period) <= (b - a);
}

function updateRailway(ctx, dt, active) {
  const { track, racers, time, fx, hud, audio, state } = ctx;
  const rails = track?.railways?.length ? track.railways : track?.railway ? [track.railway] : [];
  if (!rails.length) return;
  const P = ctx.player;
  for (const rail of rails) {
    if (ctx.isNetRace) {
      rail.time = (rail.offset ?? 35) + (active ? Math.max(0, ctx.raceTime || 0) : 0);
    } else if (active) {
      rail.time += dt;
    }
    const period = rail.period || 45;
    const phase = modPos(rail.time, period);
    const enterPhase = period - rail.transitDur;
    const halfLen = rail.trainHalfLen;
    const spd = rail.speed;
    const crossMargin = rail.crossMargin ?? 15;

    // 站台大屏按列车头抵达站台及车尾驶离站台的真实时刻精确计时
    const stT = rail.stationT ?? -64;
    const stArr = enterPhase + (stT - 34 - halfLen - rail.sStart) / spd;
    const stClr = enterPhase + (stT + 34 + halfLen - rail.sStart) / spd;
    const stWarn = stArr - RAIL_WARN_LEAD;
    const stWarning = inCyclicWindow(phase, stWarn, stClr, period);
    const stBlocking = inCyclicWindow(phase, stArr, stClr, period);
    const stRemain = stBlocking ? 0 : Math.max(1, Math.ceil(modPos(stArr - phase, period)));
    rail.railBoard.update(stWarning, stRemain);

    // 每个平交道口独立判定：仅在列车车头抵达前 3.5 秒至车尾完全驶离该道口期间拉响警报与闪烁
    let anyWarning = false;
    let nearPlayerWarning = false;
    for (const cr of rail.crossings || []) {
      const arrPhase = enterPhase + (cr.t - halfLen - crossMargin - rail.sStart) / spd;
      const clrPhase = enterPhase + (cr.t + halfLen + crossMargin - rail.sStart) / spd;
      const warnPhase = arrPhase - RAIL_WARN_LEAD;
      const blocking = inCyclicWindow(phase, arrPhase, clrPhase, period);
      const crWarn = inCyclicWindow(phase, warnPhase, clrPhase, period);
      cr.trainBlocking = blocking;
      cr.warningActive = crWarn;
      cr.etaSec = blocking ? 0 : modPos(arrPhase - phase, period);
      cr.warnCycle = Math.floor((rail.time - warnPhase) / period);
      if (crWarn) {
        anyWarning = true;
        if (P && Math.hypot(cr.x - P.x, cr.z - P.z) < 210) nearPlayerWarning = true;
      }
      const lamps = cr.lamps || [];
      for (let i = 0; i < lamps.length; i++) {
        if (crWarn) {
          const on = (Math.floor(time * 6) + i) % 2 === 0;
          lamps[i].emissiveIntensity = on ? 4.4 : 0.1;
        } else {
          lamps[i].emissiveIntensity = 0.08;
        }
      }
    }
    rail.warningActive = anyWarning;

    if (nearPlayerWarning && active && state === 'race' && P) {
      rail.bellTimer -= dt;
      if (rail.bellTimer <= 0) {
        rail.bellTimer = 0.48;
        audio.play('railBell');
      }
    }

    if (phase >= enterPhase) {
      const cycle = Math.floor(rail.time / rail.period);
      const centerT = rail.sStart + (phase - enterPhase) * rail.speed;
      const trainX = rail.p0.x + rail.dirX * centerT;
      const trainZ = rail.p0.z + rail.dirZ * centerT;
      const trainY = rail.railYAt ? rail.railYAt(centerT) : rail.railY;
      rail.trainGroup.position.set(trainX, trainY, trainZ);
      rail.trainGroup.visible = true;
      rail.trainActive = true;
      rail.trainCenterT = centerT;

      if (active && state === 'race' && P) {
        const pdx = P.x - trainX;
        const pdz = P.z - trainZ;
        const pAlong = pdx * rail.dirX + pdz * rail.dirZ;
        const pPerp = pdx * rail.normX + pdz * rail.normZ;
        const clampedAlong = clamp(pAlong, -rail.trainHalfLen, rail.trainHalfLen);
        const distToTrain = Math.hypot(pAlong - clampedAlong, pPerp);
        if (rail.roarPlayedCycle !== cycle && distToTrain < 260) {
          rail.roarPlayedCycle = cycle;
          rail.roarPulseT = 1.05;
          audio.play('railPass');
        } else if (distToTrain < 110) {
          rail.roarPulseT = (rail.roarPulseT || 0) - dt;
          if (rail.roarPulseT <= 0) {
            rail.roarPulseT = 1.05;
            audio.play('railPass');
          }
        }
      }

      if (active) {
        for (const r of racers) {
          if (r.isRemote || r.isKidneyGuard || r.trainAirT > 0 || r.trainImmuneT > 0 || r.resetT > 0 || r.policeGone) continue;
          const dx = r.x - trainX;
          const dz = r.z - trainZ;
          const along = dx * rail.dirX + dz * rail.dirZ;
          const perp = dx * rail.normX + dz * rail.normZ;
          const localRailY = rail.railYAt ? rail.railYAt(centerT + along) : rail.railY;
          if (r.y > localRailY + 4.95 || r.y < localRailY - 3.0) continue;
          if (Math.abs(along) <= rail.trainHalfLen + 1.0 && Math.abs(perp) <= rail.trainHalfW + 1.25) {
            fx.explode(r.x, r.y + 1.2, r.z);
            fx.sparks(r.x, r.y + 1.2, r.z, 26);
            r.startTrainFlight(rail, trainX, trainZ);
            if (r.isPlayer) {
              hud.flash();
              ctx.setShake(0.55);
              audio.play('railHit');
            } else if (state === 'race' && P && Math.hypot(r.x - P.x, r.z - P.z) < 160) {
              audio.play('railHit');
            }
          }
        }
      }
    } else {
      rail.trainGroup.visible = false;
      rail.trainActive = false;
    }
  }
}

export function updateTrackPluginsFrame(ctx, dt, { racing, railActive }) {
  const { track, time, groundAt, racers, player } = ctx;
  updateTrafficLights(ctx, dt, racing);
  updateSpringPads(track, dt, time);
  updateBalloonCows(track, dt, time);
  updateObstacles(track, dt, time, groundAt);
  updateMapHazards(track, dt, time, racers, player);
  updateVolcanoMechanicsFrame(track, dt, time, ctx.camera?.position, ctx.fx, racers, ctx.scene, ctx);
  updateRailway(ctx, dt, railActive);

  track?.updateTubeSpasms?.(dt);
  if (racing && player && track?.activeSpasmIntensityAt) {
    const spasmI = track.activeSpasmIntensityAt(player.d);
    if (spasmI > 0.05) ctx.addShake(spasmI * 0.42);
  }

  if (track.tubeUniforms) {
    track.tubeUniforms.uTime.value = time;
  }
  if (track.tubeChunks && track.tubeChunks.length) {
    const ref = player || (racers && racers[0]) || ctx.camera?.position;
    if (ref) {
      const rx = ref.x, ry = ref.y, rz = ref.z;
      const localR = (player && typeof player.d === 'number' && track.tubeRadiusAt) ? track.tubeRadiusAt(player.d) : 20;
      const range = localR < 13 ? 230 : 350;
      for (let i = 0; i < track.tubeChunks.length; i++) {
        const ch = track.tubeChunks[i];
        const dx = ch.cx - rx, dy = ch.cy - ry, dz = ch.cz - rz;
        const lim = ch.r + range;
        ch.mesh.visible = (dx * dx + dy * dy + dz * dz) <= lim * lim;
      }
    }
  }
  if (track.lavaTunnelTextures && track.lavaTunnelTextures.length) {
    for (const lt of track.lavaTunnelTextures) {
      lt.offset.y = -time * 0.16;
      lt.offset.x = Math.sin(time * 0.42) * 0.12;
    }
  }
  if (track.boostTextures) {
    for (const tex of track.boostTextures) tex.offset.y = -time * 1.85;
  } else if (track.boostPads) {
    for (const bp of track.boostPads) bp.mat.map.offset.y = -time * 1.6;
  }
}
