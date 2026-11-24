// 全部音效与背景音乐都由 WebAudio 实时合成，无外部资源
import { getCharConfig } from './charRegistry.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const SONGS = [
  { name: '高速平原', bpm: 132, root: 57, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: [0, 7, 12, 7, 10, 7, 3, 7], bassPat: [1, 0, 1, 1, 0, 1, 1, 0], style: 0 },
  { name: '火山熔岩', bpm: 136, root: 55, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]], lead: [0, 1, 4, 5, 7, 8, 7, 4], bassPat: [1, 1, 0, 1, 1, 0, 1, 1], style: 2 },
  { name: '肠胃狂奔', bpm: 120, root: 52, prog: [[0, 3, 6], [1, 4, 7], [0, 3, 6], [-1, 2, 5]], lead: [0, 3, 6, 3, 1, 4, 7, 4], bassPat: [1, 0, 1, 0, 1, 0, 1, 1], style: 1 },
  { name: '乱跑大飙', bpm: 140, root: 60, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], lead: [7, 12, 16, 12, 14, 12, 11, 7], bassPat: [1, 0, 1, 0, 1, 1, 1, 0], style: 3 },
];

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.song = 0;
    this.nextNoteTime = 0;
    this.step = 0;
    this.charType = 'car';
    this._lastEngineT = 0;
    this._charPhase = 0;
    this._charStep = 0;
  }

  get songs() { return SONGS; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.32;
    this.music.connect(this.master);

    // 噪声缓冲
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // 引擎：锯齿 + 方波，低通
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 900;
    this.engFilter.Q.value = 4;
    this.eng1 = ctx.createOscillator();
    this.eng1.type = 'sawtooth';
    this.eng2 = ctx.createOscillator();
    this.eng2.type = 'square';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.eng1.connect(this.engFilter);
    this.eng2.connect(g2).connect(this.engFilter);
    this.engFilter.connect(this.engGain).connect(this.sfx);
    this.eng1.start();
    this.eng2.start();

    // 漂移胎噪
    this.skidSrc = ctx.createBufferSource();
    this.skidSrc.buffer = this.noise;
    this.skidSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2300;
    bp.Q.value = 3;
    this.skidFilter = bp;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(bp).connect(this.skidGain).connect(this.sfx);
    this.skidSrc.start();

    // 氨气持续呼啸
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = this.noise;
    this.windSrc.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 700;
    hp.Q.value = 0.7;
    this.windFilter = hp;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSrc.connect(hp).connect(this.windGain).connect(this.sfx);
    this.windSrc.start();

    // 贴地滑行/叶片摩擦连续底层（史莱姆粘液滑行、葱仔仔风吹叶片沙沙声等）
    this.glideSrc = ctx.createBufferSource();
    this.glideSrc.buffer = this.noise;
    this.glideSrc.loop = true;
    const gf = ctx.createBiquadFilter();
    gf.type = 'bandpass';
    gf.frequency.value = 600;
    gf.Q.value = 1.4;
    this.glideFilter = gf;
    this.glideGain = ctx.createGain();
    this.glideGain.gain.value = 0;
    this.glideSrc.connect(gf).connect(this.glideGain).connect(this.sfx);
    this.glideSrc.start();

    // 通缉持续警笛（高/低音调频呜哇循环）
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0;
    const sirenFilter = ctx.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1750;
    sirenFilter.Q.value = 1.8;
    this.sirenOsc1 = ctx.createOscillator();
    this.sirenOsc1.type = 'sawtooth';
    this.sirenOsc1.frequency.value = 840;
    this.sirenOsc2 = ctx.createOscillator();
    this.sirenOsc2.type = 'triangle';
    this.sirenOsc2.frequency.value = 846;
    this.sirenLfo = ctx.createOscillator();
    this.sirenLfo.type = 'sine';
    this.sirenLfo.frequency.value = 1.65;
    const sirenLfoGain = ctx.createGain();
    sirenLfoGain.gain.value = 210;
    this.sirenLfo.connect(sirenLfoGain);
    sirenLfoGain.connect(this.sirenOsc1.frequency);
    sirenLfoGain.connect(this.sirenOsc2.frequency);
    this.sirenOsc1.connect(sirenFilter);
    this.sirenOsc2.connect(sirenFilter);
    sirenFilter.connect(this.sirenGain).connect(this.sfx);
    this.sirenOsc1.start();
    this.sirenOsc2.start();
    this.sirenLfo.start();

    this.schedTimer = setInterval(() => this.schedule(), 25);
  }

  setEngine(speedRatio, throttle, boosting, drifting, active, charType = 'car') {
    if (!this.ctx) return;
    if (typeof charType === 'boolean') charType = charType ? 'maggot' : 'car';
    this.charType = charType || 'car';
    const t = this.ctx.currentTime;
    const dt = this._lastEngineT ? Math.min(0.08, Math.max(0, t - this._lastEngineT)) : 0.016;
    this._lastEngineT = t;

    const isCar = this.charType === 'car';
    if (isCar) {
      // 传统四轮跑车：6 档换挡锯齿+方波引擎声
      const gears = 6;
      const g = Math.min(gears - 1, Math.floor(speedRatio * gears * 0.999));
      const inGear = speedRatio * gears - g;
      const rpm = 0.3 + inGear * 0.7 * (0.75 + g * 0.05);
      const base = 55 + rpm * 130 + (boosting ? 35 : 0);
      this.eng1.frequency.setTargetAtTime(base, t, 0.05);
      this.eng2.frequency.setTargetAtTime(base * 0.5, t, 0.05);
      this.engFilter.frequency.setTargetAtTime(500 + rpm * 1600 + (throttle > 0 ? 500 : 0), t, 0.08);
      this.engGain.gain.setTargetAtTime(active ? 0.085 + (throttle > 0 ? 0.05 : 0) : 0, t, 0.1);
      this.glideGain.gain.setTargetAtTime(0, t, 0.06);
    } else {
      // 搞怪角色：彻底关掉汽车马达声
      this.engGain.gain.setTargetAtTime(0, t, 0.04);

      // 按角色定制贴地滑行底噪（从角色注册表读取）
      const charAudio = getCharConfig(this.charType).audio;
      let glideVol = 0;
      let glideFreq = 600;
      let glideQ = 1.4;
      if (active && (speedRatio > 0.03 || throttle > 0.1) && charAudio.glide) {
        const g = charAudio.glide(speedRatio, boosting, t);
        glideVol = g.vol;
        glideFreq = g.freq;
        glideQ = g.q;
      }
      this.glideFilter.frequency.setTargetAtTime(glideFreq, t, 0.08);
      this.glideFilter.Q.setTargetAtTime(glideQ, t, 0.08);
      this.glideGain.gain.setTargetAtTime(active && this.sfxOn ? glideVol : 0, t, 0.08);

      // 周期步态 / 蛙鸣 / 肉蠕 / 气泡 / 手摇棘轮 / 菇筒滚动节拍（从角色注册表读取配置）
      if (active && this.sfxOn && (speedRatio > 0.03 || throttle > 0.1)) {
        let rateHz = 4.0;
        if (speedRatio <= 0.04) {
          rateHz = charAudio.idleRate ?? 4.2;
        } else {
          const [baseHz, spanHz, boostMul] = charAudio.stepRate || [3.0, 8.0, 1.32];
          rateHz = (baseHz + speedRatio * spanHz) * (boosting ? boostMul : 1.0);
        }
        this._charPhase += dt * rateHz;
        if (this._charPhase >= 1) {
          this._charPhase = this._charPhase % 1;
          this._charStep++;
          this.triggerCharStep(this.charType, speedRatio, throttle, boosting, drifting);
        }
      } else {
        this._charPhase = 0.75;
      }
    }

    // 漂移地面摩擦声按角色注册表区分
    const skidCfg = (!isCar && getCharConfig(this.charType).audio.skid) || [1800, 1200, 3.0, 0.13];
    const skidFreq = skidCfg[0] + speedRatio * skidCfg[1];
    const skidQ = skidCfg[2];
    const skidVol = skidCfg[3];
    this.skidFilter.frequency.setTargetAtTime(skidFreq, t, 0.1);
    this.skidFilter.Q.setTargetAtTime(skidQ, t, 0.1);
    this.skidGain.gain.setTargetAtTime(drifting && active ? skidVol : 0, t, 0.05);

    const windBoostVol = boosting ? (getCharConfig(this.charType).audio.windBoostVol ?? 0.15) : 0;
    const windBaseVol = isCar ? speedRatio * 0.05 : speedRatio * 0.025;
    this.windGain.gain.setTargetAtTime(active ? windBaseVol + windBoostVol : 0, t, 0.15);
  }

  setWanted(on) {
    if (!this.ctx || !this.sirenGain) return;
    const t = this.ctx.currentTime;
    this.sirenGain.gain.setTargetAtTime(on && this.sfxOn ? 0.16 : 0, t, 0.06);
  }

  silence() {
    this._lastEngineT = 0;
    this.setWanted(false);
    this.setEngine(0, 0, false, false, false, this.charType || 'car');
  }

  // ---------- 各角色实时步态/移动发声 ----------
  filteredTone(freq, endFreq, dur, type, vol, filterFreq, filterType = 'lowpass', Q = 2, delay = 0) {
    if (!this.ctx || !this.sfxOn) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (endFreq && endFreq !== freq) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    flt.Q.setValueAtTime(Q, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(flt).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  triggerCharStep(type, speedRatio, throttle, boosting, drifting) {
    if (!this.ctx || !this.sfxOn) return;
    const stepFn = getCharConfig(type).audio?.stepSfx;
    if (stepFn) {
      const spK = 0.55 + Math.min(1.0, speedRatio) * 0.45;
      stepFn(this, { step: this._charStep, speedRatio, throttle, boosting, drifting, spK });
    }
  }

  // ---------- 音效 ----------
  tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst(dur, freq, q, vol, type = 'bandpass', sweep = 0) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  // 合成湿润噗嗤放屁声（低频颤动锯齿波 + 扑哧湿噪声）
  fartSound({ dur = 0.36, fStart = 96, fEnd = 46, flutterHz = 28, wet = 0.5, delay = 0, vol = 0.62 } = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;

    // 1. 低频噗噜噗噜声带颤音
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t + dur);

    // 屁瓣抖动调制（让声音听起来一突一突噗噜响）
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(flutterHz, t);
    lfo.frequency.linearRampToValueAtTime(Math.max(12, flutterHz * 0.65), t + dur);

    const lfoPitchGain = ctx.createGain();
    lfoPitchGain.gain.setValueAtTime(fStart * 0.32, t);
    lfo.connect(lfoPitchGain).connect(osc.frequency);

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.setValueAtTime(5.2, t);
    flt.frequency.setValueAtTime(520, t);
    flt.frequency.exponentialRampToValueAtTime(190, t + dur);

    const gOsc = ctx.createGain();
    gOsc.gain.setValueAtTime(0.0001, t);
    gOsc.gain.linearRampToValueAtTime(vol, t + 0.018);
    gOsc.gain.setValueAtTime(vol * 0.88, t + dur * 0.6);
    gOsc.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(flt).connect(gOsc).connect(this.sfx);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);

    // 2. 夹带喷屎水花“噗嗤啪”湿气噪声
    if (wet > 0) {
      const ns = ctx.createBufferSource();
      ns.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(3.2, t);
      bp.frequency.setValueAtTime(880, t);
      bp.frequency.exponentialRampToValueAtTime(280, t + dur);

      const gN = ctx.createGain();
      gN.gain.setValueAtTime(0.0001, t);
      gN.gain.linearRampToValueAtTime(vol * wet * 0.85, t + 0.025);
      gN.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      ns.connect(bp).connect(gN).connect(this.sfx);
      ns.start(t, Math.random());
      ns.stop(t + dur + 0.05);
    }
  }

  playBoost(kind, charType = 'car') {
    if (!this.ctx || !this.sfxOn) return;
    const boostFn = getCharConfig(charType).audio?.boostSfx;
    if (boostFn) {
      boostFn(this, kind);
      return;
    }
    this.play(kind);
  }

  play(name, arg) {
    if (!this.ctx) return;
    switch (name) {
      case 'count': this.tone(660, 0.25, 'square', 0.18); break;
      case 'go': this.tone(1320, 0.6, 'square', 0.2); this.tone(990, 0.6, 'square', 0.1); break;
      case 'nitro':
        this.noiseBurst(0.9, 300, 0.8, 0.9, 'lowpass', 8);
        this.tone(90, 0.5, 'sawtooth', 0.25, 2.5);
        break;
      case 'small':
        this.noiseBurst(0.35, 900, 1, 0.6, 'bandpass', 3);
        this.tone(420, 0.18, 'triangle', 0.18, 2);
        break;
      case 'double':
        this.tone(880, 0.12, 'square', 0.12);
        this.tone(1320, 0.2, 'square', 0.12, 1, 0.08);
        break;
      case 'fartSmall':
        this.fartSound({ dur: 0.34, fStart: 102, fEnd: 46, flutterHz: 28, wet: 0.52, vol: 0.62 });
        break;
      case 'fartDouble':
        this.fartSound({ dur: 0.18, fStart: 118, fEnd: 68, flutterHz: 34, wet: 0.45, delay: 0, vol: 0.55 });
        this.fartSound({ dur: 0.40, fStart: 92, fEnd: 38, flutterHz: 24, wet: 0.65, delay: 0.12, vol: 0.68 });
        break;
      case 'fartNitro':
        this.fartSound({ dur: 0.95, fStart: 86, fEnd: 34, flutterHz: 25, wet: 0.72, delay: 0, vol: 0.72 });
        this.fartSound({ dur: 0.24, fStart: 120, fEnd: 54, flutterHz: 32, wet: 0.8, delay: 0.16, vol: 0.45 });
        this.fartSound({ dur: 0.28, fStart: 98, fEnd: 42, flutterHz: 22, wet: 0.85, delay: 0.40, vol: 0.48 });
        this.fartSound({ dur: 0.26, fStart: 110, fEnd: 36, flutterHz: 26, wet: 0.9, delay: 0.66, vol: 0.50 });
        break;
      case 'gauge':
        [1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.2, 1, i * 0.06));
        break;
      case 'crash':
        this.noiseBurst(0.35, 400, 0.8, Math.min(1, 0.3 + (arg || 0) * 0.03), 'lowpass', 0.3);
        this.tone(70, 0.25, 'sine', 0.4, 0.5);
        break;
      case 'scrape': this.noiseBurst(0.12, 3000, 2, 0.12); break;
      case 'lap': [784, 988, 1175].forEach((f, i) => this.tone(f, 0.22, 'square', 0.12, 1, i * 0.1)); break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'square', 0.13, 1, i * 0.13));
        break;
      case 'pad': this.noiseBurst(0.4, 1500, 1, 0.5, 'bandpass', 3); this.tone(600, 0.25, 'sawtooth', 0.1, 2); break;
      case 'land': {
        const ct = typeof arg === 'string' ? arg : this.charType;
        const landFn = getCharConfig(ct).audio?.landSfx;
        if (landFn) landFn(this);
        else {
          this.tone(80, 0.2, 'sine', 0.4, 0.6);
          this.noiseBurst(0.15, 300, 1, 0.3, 'lowpass');
        }
        break;
      }
      case 'item': this.tone(880, 0.08, 'square', 0.12); this.tone(1175, 0.12, 'square', 0.12, 1, 0.07); break;
      case 'missile': this.noiseBurst(1.0, 500, 1, 0.5, 'bandpass', 4); break;
      case 'boom': this.noiseBurst(0.8, 200, 0.7, 1, 'lowpass', 0.2); this.tone(55, 0.6, 'sine', 0.5, 0.4); break;
      case 'banana': this.tone(300, 0.3, 'triangle', 0.25, 0.4); break;
      case 'shield': [660, 880, 1100].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.15, 1, i * 0.05)); break;
      case 'atkSwing':
        this.noiseBurst(0.14, 720, 1.4, 0.28, 'bandpass', 1.8);
        this.tone(240, 0.11, 'triangle', 0.14, 0.55);
        break;
      case 'atkHit':
        this.tone(155, 0.14, 'triangle', 0.34, 0.42);
        this.noiseBurst(0.10, 1200, 1.2, 0.30, 'bandpass', 0.5);
        break;
      case 'atkPerfect':
        this.tone(72, 0.28, 'sine', 0.56, 0.34);
        this.tone(128, 0.22, 'sawtooth', 0.24, 0.42);
        this.tone(540, 0.14, 'square', 0.20, 1.45);
        this.noiseBurst(0.22, 1650, 1.0, 0.48, 'bandpass', 0.45);
        break;
      case 'atkClash':
        this.tone(310, 0.18, 'square', 0.22, 0.65);
        this.tone(215, 0.22, 'triangle', 0.34, 0.50);
        this.noiseBurst(0.18, 1900, 1.1, 0.40, 'bandpass', 0.6);
        break;
      case 'reset':
        this.tone(520, 0.12, 'triangle', 0.18, 1.6);
        this.tone(110, 0.18, 'sine', 0.32, 0.55, 0.08);
        this.noiseBurst(0.14, 900, 1.2, 0.25, 'bandpass', 0.1);
        break;
      case 'click': this.tone(1200, 0.05, 'square', 0.08); break;
      case 'wrong': this.tone(220, 0.3, 'square', 0.1); break;
      case 'wanted':
        for (let i = 0; i < 4; i++) {
          const hi = i % 2 === 0;
          this.filteredTone(hi ? 1020 : 710, hi ? 860 : 810, 0.14, 'sawtooth', 0.22, 2400, 'bandpass', 2.6, i * 0.13);
        }
        break;
      case 'springJump':
        this.filteredTone(210, 740, 0.28, 'triangle', 0.34, 2400, 'lowpass', 2.2);
        this.filteredTone(420, 980, 0.20, 'sine', 0.20, 2600, 'lowpass', 1.8, 0.04);
        this.noiseBurst(0.24, 1400, 1.2, 0.36, 'bandpass', 2.4);
        break;
      case 'mushroomJump':
        this.filteredTone(115, 430, 0.26, 'sine', 0.42, 1400, 'lowpass', 3.0);
        this.filteredTone(185, 520, 0.18, 'triangle', 0.22, 1600, 'lowpass', 2.0, 0.03);
        this.noiseBurst(0.18, 680, 1.4, 0.24, 'bandpass', 1.6);
        break;
      case 'railBell':
        this.tone(1380, 0.22, 'sine', 0.16);
        this.tone(2760, 0.16, 'sine', 0.07);
        break;
      case 'railPass':
        this.filteredTone(410, 385, 0.55, 'sawtooth', 0.22, 1500, 'lowpass', 2.2);
        this.filteredTone(515, 490, 0.55, 'sawtooth', 0.18, 1700, 'lowpass', 2.2);
        this.noiseBurst(1.1, 460, 0.8, 0.48, 'bandpass', 1.9);
        break;
      case 'railHit':
        this.tone(54, 0.65, 'sine', 0.65, 0.35);
        this.filteredTone(340, 95, 0.45, 'sawtooth', 0.36, 1200, 'lowpass', 2.5);
        this.noiseBurst(0.95, 240, 0.7, 0.95, 'lowpass', 0.25);
        break;
      case 'cowBellyHit':
        // 气球大肚皮砰咚回弹加噗噗喷道具声
        this.filteredTone(145, 72, 0.26, 'sine', 0.54, 650, 'lowpass', 2.4);
        this.filteredTone(420, 980, 0.14, 'triangle', 0.28, 2200, 'bandpass', 2.6, 0.02);
        this.filteredTone(580, 1180, 0.14, 'sine', 0.22, 2400, 'bandpass', 2.0, 0.10);
        this.noiseBurst(0.18, 920, 1.3, 0.34, 'bandpass', 1.6);
        break;
      case 'cowCry':
        // 牛牛委屈哭唧唧哞呜颤音
        this.filteredTone(360, 215, 0.34, 'sawtooth', 0.20, 1100, 'lowpass', 2.6, 0.04);
        this.filteredTone(330, 175, 0.38, 'triangle', 0.22, 950, 'lowpass', 2.4, 0.36);
        this.filteredTone(290, 145, 0.42, 'sawtooth', 0.18, 860, 'lowpass', 2.2, 0.72);
        break;
      case 'speedBump':
        // 压过黑黄减速带：连续两下闷响抖动
        this.filteredTone(115, 58, 0.09, 'triangle', 0.34, 480, 'lowpass', 1.8);
        this.filteredTone(105, 52, 0.11, 'triangle', 0.32, 440, 'lowpass', 1.8, 0.075);
        this.noiseBurst(0.14, 340, 1.1, 0.26, 'bandpass', 1.2);
        break;
      case 'coneKnock':
        // 撞飞蓝白路障：空心轻脆塑料弹飞声
        this.filteredTone(360, 620, 0.09, 'triangle', 0.26, 1800, 'bandpass', 2.2);
        this.filteredTone(440, 260, 0.12, 'sine', 0.20, 1500, 'bandpass', 2.0, 0.06);
        break;
      case 'obstacleHard':
        // 撞上固定坚硬障碍物：沉重闷撞
        this.tone(74, 0.22, 'sine', 0.46, 0.45);
        this.filteredTone(220, 90, 0.14, 'sawtooth', 0.22, 760, 'lowpass', 2.0);
        this.noiseBurst(0.16, 420, 1.1, 0.36, 'lowpass', 0.7);
        break;
      case 'iceShatter':
        // 高速撞碎冰柱：清脆碎冰叮当哗啦声
        this.noiseBurst(0.24, 3600, 1.3, 0.42, 'highpass', 1.1);
        this.filteredTone(2200, 950, 0.10, 'triangle', 0.24, 4200, 'bandpass', 3.0);
        this.filteredTone(3100, 1450, 0.12, 'sine', 0.18, 4800, 'bandpass', 2.6, 0.04);
        break;
      case 'poopSplat':
        // 踩碎或压扁便便：湿滑黏糊噗叽声
        this.filteredTone(240, 82, 0.16, 'sawtooth', 0.26, 620, 'bandpass', 3.2);
        this.noiseBurst(0.18, 520, 1.4, 0.34, 'bandpass', 2.2);
        break;
      case 'explode':
        // 油桶炸药大爆炸：沉闷低频爆轰+火花爆裂
        this.tone(48, 0.55, 'sine', 0.65, 0.32);
        this.filteredTone(180, 42, 0.42, 'sawtooth', 0.34, 620, 'lowpass', 1.8);
        this.noiseBurst(0.75, 280, 0.7, 0.92, 'lowpass', 0.35);
        break;
      case 'animalFly':
        // 捣乱把小动物打飞上太阳：清脆击飞+高空咻哨声
        this.tone(180, 0.12, 'triangle', 0.32, 0.65);
        this.filteredTone(360, 1680, 0.48, 'sine', 0.26, 2600, 'bandpass', 1.8, 0.04);
        this.noiseBurst(0.16, 1400, 1.2, 0.28, 'bandpass', 1.4);
        break;
      case 'animalSquash':
        // 直接碾扁小动物：闷撞实感+爆浆噗嗤一声
        this.tone(78, 0.22, 'sine', 0.52, 0.38);
        this.filteredTone(260, 58, 0.22, 'sawtooth', 0.34, 720, 'bandpass', 2.4);
        this.noiseBurst(0.24, 620, 1.3, 0.44, 'bandpass', 1.6);
        break;
      case 'acidFizz':
        // 踩到酸液体：吱吱腐蚀冒泡声
        this.noiseBurst(0.28, 2200, 1.4, 0.36, 'bandpass', 1.9);
        this.filteredTone(480, 260, 0.16, 'sine', 0.16, 1400, 'bandpass', 2.4);
        this.tone(720, 0.08, 'sine', 0.12, 1.45, 0.05);
        break;
      case 'pustulePop':
        // 脓疱爆破：闷弹肉膜破裂 + 粘稠噗嗤爆浆 + 肠壁颤震低鸣
        this.filteredTone(210, 48, 0.26, 'sawtooth', 0.44, 680, 'lowpass', 2.8);
        this.noiseBurst(0.32, 760, 1.2, 0.56, 'bandpass', 1.7);
        this.filteredTone(115, 52, 0.45, 'triangle', 0.30, 320, 'lowpass', 2.0, 0.08);
        break;
      case 'dungTrap':
        // 被卷进翻滚粪球：厚重粘液吞没闷响 + 噗噜糊脸声
        this.tone(62, 0.36, 'sine', 0.55, 0.45);
        this.fartSound({ dur: 0.48, fStart: 88, fEnd: 36, flutterHz: 18, wet: 0.85, vol: 0.62 });
        this.noiseBurst(0.35, 420, 1.3, 0.46, 'lowpass', 0.7);
        break;
      case 'dungChurn':
        // 在粪球里贴着烂东西滚动搅和的恶心咕唧声
        this.fartSound({ dur: 0.26, fStart: 98, fEnd: 52, flutterHz: 22, wet: 0.78, vol: 0.42 });
        this.noiseBurst(0.22, 540, 1.8, 0.32, 'bandpass', 1.35);
        break;
      case 'dungEscape':
        // 满 4 秒被粪球吐出摔回肠壁：吸盘拔出“啵”声 + 喷出响声
        this.filteredTone(140, 520, 0.18, 'triangle', 0.36, 1400, 'bandpass', 2.4);
        this.fartSound({ dur: 0.28, fStart: 124, fEnd: 48, flutterHz: 28, wet: 0.75, delay: 0.06, vol: 0.52 });
        break;
      case 'villiGrab':
        // 肠道绒毛触手啪啪甩过来黏住车身节点
        this.filteredTone(380, 140, 0.16, 'sawtooth', 0.26, 1200, 'bandpass', 2.5);
        this.filteredTone(460, 180, 0.14, 'triangle', 0.22, 1500, 'bandpass', 2.2, 0.06);
        this.noiseBurst(0.20, 980, 1.6, 0.34, 'bandpass', 0.8);
        break;
      case 'villiBreak':
        // 氨气硬扯断绒毛触手或挣脱：弹性扯断啪响
        this.filteredTone(220, 680, 0.16, 'triangle', 0.30, 1800, 'bandpass', 2.2);
        this.noiseBurst(0.18, 1650, 1.4, 0.36, 'bandpass', 1.6);
        break;
      case 'ascarisSquish':
        // 压到蛔虫宝宝：Q弹粘滑挤压唧咕声 + 微弱弹跳噗响
        this.filteredTone(340, 160, 0.18, 'sine', 0.34, 1100, 'bandpass', 2.4);
        this.filteredTone(560, 820, 0.12, 'triangle', 0.22, 1600, 'bandpass', 2.0, 0.04);
        this.noiseBurst(0.16, 780, 1.5, 0.30, 'bandpass', 1.4);
        break;
      case 'ascarisSmack':
        // 挥手拍飞蛔虫宝宝：脆响巴掌甩飞 + 高音呼啸飞走
        this.noiseBurst(0.12, 2400, 1.8, 0.42, 'bandpass', 2.2);
        this.filteredTone(320, 1180, 0.22, 'triangle', 0.28, 2200, 'bandpass', 1.8, 0.03);
        break;
      case 'stoneBonk':
        // 肾结石守卫大石锤砸中：闷重石头砸响 + 碎石脆响
        this.tone(155, 0.16, 'triangle', 0.42, 0.35);
        this.filteredTone(260, 88, 0.22, 'sawtooth', 0.30, 760, 'lowpass', 1.8);
        this.noiseBurst(0.14, 1350, 1.8, 0.36, 'bandpass', 1.4, 0.02);
        break;
      case 'stoneDown':
        // 撞翻小肥石肾结石守卫：沉闷石块翻滚咕噜倒地声
        this.filteredTone(210, 95, 0.18, 'triangle', 0.34, 920, 'lowpass', 1.6);
        this.noiseBurst(0.18, 1100, 1.4, 0.32, 'bandpass', 1.1, 0.03);
        this.tone(120, 0.20, 'sine', 0.26, 0.55, 0.08);
        break;
      case 'fuelPlug':
        // 智能机械触手插进车身：清脆气动卡扣声 + 管路吸合声
        this.noiseBurst(0.10, 2600, 2.0, 0.36, 'bandpass', 1.8);
        this.filteredTone(240, 680, 0.12, 'triangle', 0.32, 1800, 'bandpass', 2.4, 0.02);
        this.tone(520, 0.10, 'sine', 0.22, 1.25, 0.09);
        break;
      case 'fuelPump':
        // 机械触手高速灌气噗噗声
        this.filteredTone(340, 560, 0.09, 'triangle', 0.20, 1500, 'bandpass', 2.6);
        this.noiseBurst(0.07, 1900, 1.8, 0.16, 'bandpass', 2.0, 0.02);
        break;
      case 'flameWash':
        // 冲过喷火加速通道：烈焰轰燃咆哮声
        this.noiseBurst(0.55, 820, 0.9, 0.46, 'bandpass', 0.8);
        this.filteredTone(160, 480, 0.42, 'sawtooth', 0.24, 1250, 'lowpass', 1.6);
        this.tone(110, 0.35, 'triangle', 0.28, 1.6, 0.04);
        break;
      case 'puffballScream':
        // 马勃胡阿巴冲锋怪叫：滑稽高亢的升调大喊
        this.filteredTone(520, 1080, 0.24, 'sawtooth', 0.24, 2100, 'bandpass', 3.2);
        this.filteredTone(880, 1340, 0.26, 'triangle', 0.26, 2600, 'bandpass', 2.8, 0.18);
        this.filteredTone(1120, 740, 0.18, 'sawtooth', 0.20, 1900, 'bandpass', 2.6, 0.38);
        break;
      case 'puffballBoom':
        // 马勃胡阿巴自爆：闷胀孢子蓬爆 + 炸药炸响
        this.tone(135, 0.28, 'sine', 0.46, 0.25);
        this.noiseBurst(0.45, 760, 0.8, 0.50, 'lowpass', 0.9);
        this.noiseBurst(0.32, 2200, 1.4, 0.32, 'bandpass', 1.5, 0.04);
        break;
      case 'tankerHiss':
        // 油罐车起火失控嘶鸣
        this.noiseBurst(0.36, 3200, 1.4, 0.36, 'highpass', 1.2);
        this.filteredTone(780, 1480, 0.32, 'sawtooth', 0.20, 2400, 'bandpass', 2.8);
        break;
      case 'tankerBoom':
        // 油罐车或大储油罐惊天连环大爆
        this.tone(92, 0.62, 'sine', 0.56, 0.22);
        this.tone(140, 0.45, 'sawtooth', 0.32, 0.28, 0.03);
        this.noiseBurst(0.75, 580, 0.7, 0.58, 'lowpass', 0.65);
        this.noiseBurst(0.48, 1600, 1.1, 0.36, 'bandpass', 1.0, 0.08);
        break;
      case 'stationBoom':
        // 加油站雨棚震歪塌响
        this.tone(110, 0.38, 'triangle', 0.44, 0.30);
        this.noiseBurst(0.46, 940, 1.0, 0.46, 'bandpass', 0.85);
        break;
      case 'lavaLaunch':
        // 火山口热浪喷口一飞冲天
        this.noiseBurst(0.50, 980, 1.1, 0.40, 'bandpass', 0.9);
        this.filteredTone(190, 740, 0.44, 'sawtooth', 0.26, 1650, 'lowpass', 1.5);
        this.tone(240, 0.38, 'triangle', 0.26, 2.2, 0.05);
        break;
    }
  }

  // ---------- 背景音乐（前瞻调度的步进音序器）----------
  setSong(i) {
    this.song = ((i % SONGS.length) + SONGS.length) % SONGS.length;
    this.step = 0;
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
    return SONGS[this.song].name;
  }

  startMusic() {
    if (!this.ctx) return;
    this.playing = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
  }

  stopMusic() { this.playing = false; }

  schedule() {
    if (!this.ctx || !this.playing || !this.musicOn) return;
    const song = SONGS[this.song];
    const spb = 60 / song.bpm / 4; // 16 分音符
    // 标签页在后台时定时器被节流，回来后不要把积压的音符一次性补发
    if (this.nextNoteTime < this.ctx.currentTime - 0.2) this.nextNoteTime = this.ctx.currentTime + 0.05;
    while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
      this.playStep(song, this.step, this.nextNoteTime, spb);
      this.nextNoteTime += spb;
      this.step++;
    }
  }

  playStep(song, step, t, spb) {
    const ctx = this.ctx;
    const bar = Math.floor(step / 16) % 4;
    const s16 = step % 16;
    const chord = song.prog[bar];
    const root = song.root;
    // 底鼓
    if (s16 % 4 === 0) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(this.music);
      o.start(t);
      o.stop(t + 0.2);
    }
    // 军鼓 / 拍手
    if (s16 === 4 || s16 === 12) this.musicNoise(t, 0.12, 1800, 0.35, 'bandpass');
    // 踩镲
    if (s16 % 2 === 1 || song.style === 3) this.musicNoise(t, 0.03, 8000, s16 % 4 === 2 ? 0.18 : 0.1, 'highpass');
    // 贝斯
    const bi = Math.floor(s16 / 2);
    if (s16 % 2 === 0 && song.bassPat[bi % 8]) {
      const n = root - 24 + chord[0] + (bi % 4 === 3 ? 12 : 0);
      this.musicTone(t, NOTE(n), spb * 1.8, 'sawtooth', 0.22, 600);
    }
    // 和弦垫（每小节）
    if (s16 === 0)
      for (const c of chord) this.musicTone(t, NOTE(root + c), spb * 15, song.style === 1 ? 'triangle' : 'sawtooth', 0.045, 1400, true);
    // 琶音主旋律
    if (s16 % 2 === 0) {
      const li = (s16 / 2 + bar * 2) % song.lead.length;
      const n = root + 12 + chord[0] + song.lead[li];
      this.musicTone(t, NOTE(n), spb * 1.6, song.style === 2 ? 'triangle' : 'square', 0.06, 3000);
    }
  }

  musicTone(t, f, dur, type, vol, cutoff, pad = false) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (pad ? 0.2 : 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl).connect(g).connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  musicNoise(t, dur, f, vol, type) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(this.music);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.02);
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    if (this.music) this.music.gain.setTargetAtTime(this.musicOn ? 0.32 : 0, this.ctx.currentTime, 0.1);
    if (this.musicOn && this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.1;
    return this.musicOn;
  }
}
