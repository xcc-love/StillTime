/**
 * 纯 Web Audio API 3D 生态鱼缸实时合成音频引擎（零外部音频文件、完全离线）
 * 1. 音效轨（sfxEnabled）：
 *    - 柔和的水下暗流白噪音（粉红噪声 + 双阶低通 + 超慢呼吸 LFO 调制）
 *    - 随机上升的清脆气泡“咕噜/啵”声（Minnaert 物理水泡频扫 + 立体声微声像）
 *    - 单击投食清脆水滴落水声 & 双击惊散柔和水波涌动声
 * 2. 背景音乐轨（musicEnabled + musicMode 三选一，支持平滑交叉淡入淡出）：
 *    - 'ambient'：空灵舒缓的五声音阶水下氛围音（温暖大九和弦 Pad + 空灵风铃/柔电钢旋律 + 立体声延迟混响）
 *    - 'stream' ：持续水流声（多层溪流/过滤瀑布流水声 + 交错潺潺脉动 + 细碎水面飞沫）
 *    - 'aerator'：持续真实鱼缸打氧气泡声（气石水中细微低频振感 + 连续密集气泡柱颗粒流 + 频密气泡爆裂）
 */
export class AquariumAudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = false;
    this.musicEnabled = false;
    this.musicMode = 'ambient'; // 'ambient' | 'stream' | 'aerator'
    this.paused = false;

    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;

    // 3 种背景音乐独立子轨（统一汇入 musicGain，实现丝滑交叉淡入淡出）
    this.ambientTrackGain = null;
    this.streamTrackGain = null;
    this.aeratorTrackGain = null;
    this.musicDryGain = null;
    this.musicWetInput = null;

    this._persistentNodes = [];
    this._bubbleTimer = null;
    this._melodyTimer = null;
    this._padTimer = null;
    this._streamDropTimer = null;
    this._aeratorBubbleTimer = null;

    // 五声音阶（C4 ~ C6，空灵清澈的水下调性）
    this._scaleHz = [
      261.63, // C4
      293.66, // D4
      329.63, // E4
      392.0,  // G4
      440.0,  // A4
      523.25, // C5
      587.33, // D5
      659.25, // E5
      783.99, // G5
      880.0,  // A5
      1046.5, // C6
    ];
    this._lastNoteIdx = 5;

    // 温暖水下大九和弦进行（Cmaj9 -> Am9 -> Fmaj9 -> G6add9）
    this._chords = [
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 164.81, 196.0, 246.94, 261.63],
      [174.61, 220.0, 261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66, 329.63, 440.0],
    ];
    this._chordIdx = 0;
  }

  /**
   * 构造无缝循环的立体声粉红噪声缓冲（避免循环接缝爆音）
   */
  _createPinkNoiseBuffer(seconds = 4) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = sr * seconds;
    const buffer = ctx.createBuffer(2, len, sr);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.048;
        b6 = white * 0.115926;
      }
      const fadeSamples = Math.floor(sr * 0.15);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        data[i] = data[i] * t + data[len - fadeSamples + i] * (1 - t);
      }
    }
    return buffer;
  }

  /**
   * 懒初始化 AudioContext（必须在用户手势后调用，避免浏览器自动播放拦截）
   */
  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.paused ? 0.0001 : 1.0;
      this.masterGain.connect(this.ctx.destination);

      // 音效总轨
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.0001;
      this.sfxGain.connect(this.masterGain);

      // 背景音乐总轨
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.0001;
      this.musicGain.connect(this.masterGain);

      // 三种背景音乐子轨
      this.ambientTrackGain = this.ctx.createGain();
      this.ambientTrackGain.gain.value = 0.0001;
      this.ambientTrackGain.connect(this.musicGain);

      this.streamTrackGain = this.ctx.createGain();
      this.streamTrackGain.gain.value = 0.0001;
      this.streamTrackGain.connect(this.musicGain);

      this.aeratorTrackGain = this.ctx.createGain();
      this.aeratorTrackGain.gain.value = 0.0001;
      this.aeratorTrackGain.connect(this.musicGain);

      // 共享立体声粉红噪声源缓冲
      const pinkBuffer = this._createPinkNoiseBuffer(4);

      this._initAmbientReverbDelay();
      this._initUnderwaterCurrentNoise(pinkBuffer);
      this._initContinuousStreamNoise(pinkBuffer);
      this._initContinuousAeratorNoise(pinkBuffer);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  /**
   * 模式 1（ambient）：立体声水下延迟混响网络
   */
  _initAmbientReverbDelay() {
    const ctx = this.ctx;
    this.musicDryGain = ctx.createGain();
    this.musicDryGain.gain.value = 0.78;
    this.musicDryGain.connect(this.ambientTrackGain);

    this.musicWetInput = ctx.createGain();
    this.musicWetInput.gain.value = 0.52;

    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.value = 0.42;
    delayR.delayTime.value = 0.61;

    const dampL = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampL.frequency.value = 1750;
    const dampR = ctx.createBiquadFilter();
    dampR.type = 'lowpass';
    dampR.frequency.value = 1550;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.44;
    fbR.gain.value = 0.42;

    const panL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const panR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panL && panR) {
      panL.pan.value = -0.58;
      panR.pan.value = 0.58;
    }

    this.musicWetInput.connect(delayL);
    delayL.connect(dampL);
    dampL.connect(fbL);
    fbL.connect(delayR);

    delayR.connect(dampR);
    dampR.connect(fbR);
    fbR.connect(delayL);

    if (panL && panR) {
      dampL.connect(panL);
      dampR.connect(panR);
      panL.connect(this.ambientTrackGain);
      panR.connect(this.ambientTrackGain);
    } else {
      dampL.connect(this.ambientTrackGain);
      dampR.connect(this.ambientTrackGain);
    }
  }

  /**
   * 音效轨底层：柔和的水下暗流白噪音
   */
  _initUnderwaterCurrentNoise(pinkBuffer) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuffer;
    src.loop = true;

    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 310;
    lp1.Q.value = 0.85;

    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 460;
    lp2.Q.value = 0.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(lp1.frequency);

    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.42;

    src.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(waterGain);
    waterGain.connect(this.sfxGain);

    src.start();
    lfo.start();
    this._persistentNodes.push(src, lfo);
  }

  /**
   * 模式 2（stream）：持续溪流 / 鱼缸过滤瀑布流水声
   * 由三层交错频段构成：温厚底层水流 + 潺潺起伏中频水波 + 柔和清澈水面细沫
   */
  _initContinuousStreamNoise(pinkBuffer) {
    const ctx = this.ctx;

    // 1. 底层温厚水流主体
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = pinkBuffer;
    bodySrc.loop = true;
    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.value = 420;
    bodyLp.Q.value = 0.7;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.56;
    bodySrc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(this.streamTrackGain);

    // 2. 中频潺潺脉动水声（双异步 LFO 调制带通，模拟真实溪水高低起伏流动）
    const babbleSrc = ctx.createBufferSource();
    babbleSrc.buffer = pinkBuffer;
    babbleSrc.loop = true;
    const babbleBp = ctx.createBiquadFilter();
    babbleBp.type = 'bandpass';
    babbleBp.frequency.value = 920;
    babbleBp.Q.value = 1.15;

    const babbleLfo = ctx.createOscillator();
    const babbleLfoG = ctx.createGain();
    babbleLfo.type = 'sine';
    babbleLfo.frequency.value = 0.27;
    babbleLfoG.gain.value = 340;
    babbleLfo.connect(babbleLfoG);
    babbleLfoG.connect(babbleBp.frequency);

    const babbleGain = ctx.createGain();
    babbleGain.gain.value = 0.34;
    babbleSrc.connect(babbleBp);
    babbleBp.connect(babbleGain);
    babbleGain.connect(this.streamTrackGain);

    // 3. 高频柔和清澈水沫声（赋予流水空气感与清凉听感）
    const mistSrc = ctx.createBufferSource();
    mistSrc.buffer = pinkBuffer;
    mistSrc.loop = true;
    const mistHp = ctx.createBiquadFilter();
    mistHp.type = 'highpass';
    mistHp.frequency.value = 1650;
    const mistLp = ctx.createBiquadFilter();
    mistLp.type = 'lowpass';
    mistLp.frequency.value = 4600;
    const mistGain = ctx.createGain();
    mistGain.gain.value = 0.13;

    const mistLfo = ctx.createOscillator();
    const mistLfoG = ctx.createGain();
    mistLfo.type = 'sine';
    mistLfo.frequency.value = 0.19;
    mistLfoG.gain.value = 0.045;
    mistLfo.connect(mistLfoG);
    mistLfoG.connect(mistGain.gain);

    mistSrc.connect(mistHp);
    mistHp.connect(mistLp);
    mistLp.connect(mistGain);
    mistGain.connect(this.streamTrackGain);

    bodySrc.start(0, 0.3);
    babbleSrc.start(0, 1.4);
    mistSrc.start(0, 2.5);
    babbleLfo.start();
    mistLfo.start();
    this._persistentNodes.push(bodySrc, babbleSrc, mistSrc, babbleLfo, mistLfo);
  }

  /**
   * 模式 3（aerator）：持续真实鱼缸打氧气泡声
   * 静音气石水中细微低频振感 + 连续密集微泡柱嘶嘶流动声（叠加高速随机气泡爆裂群）
   */
  _initContinuousAeratorNoise(pinkBuffer) {
    const ctx = this.ctx;

    // 1. 静音气石在水中释放气柱的极柔和低频微振底噪
    const stoneHum = ctx.createOscillator();
    stoneHum.type = 'sine';
    stoneHum.frequency.value = 108;
    const stoneHumGain = ctx.createGain();
    stoneHumGain.gain.value = 0.022;
    stoneHum.connect(stoneHumGain);
    stoneHumGain.connect(this.aeratorTrackGain);

    // 2. 细密气泡柱连续翻涌的颗粒水流声（中高频带通 + 快速轻微颤动）
    const fizzSrc = ctx.createBufferSource();
    fizzSrc.buffer = pinkBuffer;
    fizzSrc.loop = true;

    const fizzBp = ctx.createBiquadFilter();
    fizzBp.type = 'bandpass';
    fizzBp.frequency.value = 1180;
    fizzBp.Q.value = 0.95;

    const fizzLp = ctx.createBiquadFilter();
    fizzLp.type = 'lowpass';
    fizzLp.frequency.value = 3200;

    const fizzGain = ctx.createGain();
    fizzGain.gain.value = 0.32;

    const jitterLfo = ctx.createOscillator();
    const jitterLfoG = ctx.createGain();
    jitterLfo.type = 'sine';
    jitterLfo.frequency.value = 4.6;
    jitterLfoG.gain.value = 0.06;
    jitterLfo.connect(jitterLfoG);
    jitterLfoG.connect(fizzGain.gain);

    fizzSrc.connect(fizzBp);
    fizzBp.connect(fizzLp);
    fizzLp.connect(fizzGain);
    fizzGain.connect(this.aeratorTrackGain);

    // 3. 水面气泡持续涌动低中频滚水感
    const churnSrc = ctx.createBufferSource();
    churnSrc.buffer = pinkBuffer;
    churnSrc.loop = true;
    const churnBp = ctx.createBiquadFilter();
    churnBp.type = 'bandpass';
    churnBp.frequency.value = 380;
    churnBp.Q.value = 1.3;
    const churnGain = ctx.createGain();
    churnGain.gain.value = 0.36;
    churnSrc.connect(churnBp);
    churnBp.connect(churnGain);
    churnGain.connect(this.aeratorTrackGain);

    stoneHum.start();
    fizzSrc.start(0, 0.7);
    churnSrc.start(0, 1.9);
    jitterLfo.start();
    this._persistentNodes.push(stoneHum, fizzSrc, churnSrc, jitterLfo);
  }

  /**
   * 开关水下音效（暗流白噪音 + 随机清脆上升气泡 + 投食水滴声）
   */
  setSfxEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.sfxEnabled === next) return;
    this.sfxEnabled = next;

    if (next) {
      if (!this._ensureContext()) return;
      const now = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(0.85, now, 0.35);
      this._scheduleNextBubble(500);
    } else {
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer);
        this._bubbleTimer = null;
      }
      if (this.ctx && this.sfxGain) {
        const now = this.ctx.currentTime;
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setTargetAtTime(0.0001, now, 0.22);
      }
    }
  }

  /**
   * 开关背景音乐（支持 'ambient' | 'stream' | 'aerator' 三种模式）
   */
  setMusicEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.musicEnabled === next) return;
    this.musicEnabled = next;

    if (next) {
      if (!this._ensureContext()) return;
      const now = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(0.82, now, 0.45);
      this._applyMusicModeMix();
    } else {
      this._stopAllMusicTimers();
      if (this.ctx && this.musicGain) {
        const now = this.ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(0.0001, now, 0.30);
      }
    }
  }

  /**
   * 切换背景音乐类型：'ambient'（空灵轻音乐）| 'stream'（持续水流声）| 'aerator'（持续打氧气泡声）
   */
  setMusicMode(mode) {
    if (!['ambient', 'stream', 'aerator'].includes(mode)) return;
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (this.musicEnabled) {
      if (!this._ensureContext()) return;
      this._applyMusicModeMix();
    }
  }

  _stopAllMusicTimers() {
    if (this._melodyTimer) {
      clearTimeout(this._melodyTimer);
      this._melodyTimer = null;
    }
    if (this._padTimer) {
      clearTimeout(this._padTimer);
      this._padTimer = null;
    }
    if (this._streamDropTimer) {
      clearTimeout(this._streamDropTimer);
      this._streamDropTimer = null;
    }
    if (this._aeratorBubbleTimer) {
      clearTimeout(this._aeratorBubbleTimer);
      this._aeratorBubbleTimer = null;
    }
  }

  /**
   * 在三种背景音乐子轨之间进行平滑交叉淡入淡出，并启停对应动态事件调度器
   */
  _applyMusicModeMix() {
    if (!this.ctx || !this.musicEnabled) return;
    this._stopAllMusicTimers();

    const now = this.ctx.currentTime;
    const tc = 0.32;
    this.ambientTrackGain.gain.cancelScheduledValues(now);
    this.streamTrackGain.gain.cancelScheduledValues(now);
    this.aeratorTrackGain.gain.cancelScheduledValues(now);

    this.ambientTrackGain.gain.setTargetAtTime(this.musicMode === 'ambient' ? 0.95 : 0.0001, now, tc);
    this.streamTrackGain.gain.setTargetAtTime(this.musicMode === 'stream' ? 0.92 : 0.0001, now, tc);
    this.aeratorTrackGain.gain.setTargetAtTime(this.musicMode === 'aerator' ? 0.95 : 0.0001, now, tc);

    if (this.musicMode === 'ambient') {
      this._playWarmPadChord();
      this._scheduleNextPad();
      this._scheduleNextMelody(850);
    } else if (this.musicMode === 'stream') {
      this._scheduleNextStreamTrickle(320);
    } else if (this.musicMode === 'aerator') {
      this._scheduleNextAeratorBurst(80);
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.paused ? 0.0001 : 1.0, now, 0.18);
  }

  /**
   * 音效轨：定时触发随机上升的清脆气泡“咕噜/啵”声
   */
  _scheduleNextBubble(delayMs = null) {
    if (!this.sfxEnabled) return;
    if (this._bubbleTimer) clearTimeout(this._bubbleTimer);
    const wait = delayMs ?? (1350 + Math.random() * 2600);
    this._bubbleTimer = setTimeout(() => {
      if (!this.sfxEnabled) return;
      if (!this.paused && this.ctx && this.ctx.state === 'running') {
        const burst = Math.random() < 0.36 ? (Math.random() < 0.45 ? 3 : 2) : 1;
        const pan = (Math.random() - 0.5) * 1.1;
        for (let i = 0; i < burst; i++) {
          const offset = i * (0.09 + Math.random() * 0.08);
          const baseFreq = 320 + Math.random() * 340 + i * 75;
          this._triggerBubblePop(offset, baseFreq, pan, 0.065 + Math.random() * 0.045, this.sfxGain);
        }
      }
      this._scheduleNextBubble();
    }, wait);
  }

  /**
   * 持续水流模式：点缀柔和细碎的溪流飞溅小水滴声
   */
  _scheduleNextStreamTrickle(delayMs = null) {
    if (!this.musicEnabled || this.musicMode !== 'stream') return;
    if (this._streamDropTimer) clearTimeout(this._streamDropTimer);
    const wait = delayMs ?? (420 + Math.random() * 980);
    this._streamDropTimer = setTimeout(() => {
      if (!this.musicEnabled || this.musicMode !== 'stream') return;
      if (!this.paused && this.ctx && this.ctx.state === 'running') {
        const pan = (Math.random() - 0.5) * 1.3;
        const f = 520 + Math.random() * 580;
        this._triggerBubblePop(0, f, pan, 0.022 + Math.random() * 0.024, this.streamTrackGain);
        if (Math.random() < 0.42) {
          this._triggerBubblePop(0.06 + Math.random() * 0.07, f * 1.22, pan * 0.7, 0.018, this.streamTrackGain);
        }
      }
      this._scheduleNextStreamTrickle();
    }, wait);
  }

  /**
   * 持续打氧气泡模式：高频连续密集的真实气石水泡“咕噜噜/啵啵”爆裂群
   */
  _scheduleNextAeratorBurst(delayMs = null) {
    if (!this.musicEnabled || this.musicMode !== 'aerator') return;
    if (this._aeratorBubbleTimer) clearTimeout(this._aeratorBubbleTimer);
    const wait = delayMs ?? (70 + Math.random() * 115);
    this._aeratorBubbleTimer = setTimeout(() => {
      if (!this.musicEnabled || this.musicMode !== 'aerator') return;
      if (!this.paused && this.ctx && this.ctx.state === 'running') {
        // 气石位置略偏一侧但立体声自然弥散，每次冒出 1~3 颗大小不一的连续气泡
        const count = Math.random() < 0.55 ? 2 : (Math.random() < 0.35 ? 3 : 1);
        for (let i = 0; i < count; i++) {
          const offset = i * (0.022 + Math.random() * 0.032);
          const isLarge = Math.random() < 0.28;
          const baseFreq = isLarge ? (230 + Math.random() * 190) : (420 + Math.random() * 520);
          const pan = (Math.random() - 0.5) * 0.95;
          const amp = isLarge ? (0.048 + Math.random() * 0.032) : (0.026 + Math.random() * 0.026);
          this._triggerBubblePop(offset, baseFreq, pan, amp, this.aeratorTrackGain, isLarge ? 0.075 : 0.042);
        }
      }
      this._scheduleNextAeratorBurst();
    }, wait);
  }

  /**
   * 单颗气泡物理频扫（Minnaert 共振快速上扬）
   */
  _triggerBubblePop(delaySec, startFreq, panVal, peakGain, destNode = this.sfxGain, customDur = null) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delaySec;
    const dur = customDur ?? (0.065 + Math.random() * 0.04);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(startFreq * (1.85 + Math.random() * 0.5), t0 + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(env);
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, panVal));
      env.connect(panner);
      panner.connect(destNode);
    } else {
      env.connect(destNode);
    }

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /**
   * 单击投食时的清脆水滴落水声（仅在音效开启时播放）
   */
  playWaterDrop(normX = 0) {
    if (!this.sfxEnabled || this.paused) return;
    if (!this._ensureContext()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const panVal = Math.max(-0.75, Math.min(0.75, normX * 0.65));

    const dropOsc = ctx.createOscillator();
    dropOsc.type = 'sine';
    const fStart = 600 + Math.random() * 140;
    dropOsc.frequency.setValueAtTime(fStart, now);
    dropOsc.frequency.exponentialRampToValueAtTime(fStart * 2.25, now + 0.085);

    const dropEnv = ctx.createGain();
    dropEnv.gain.setValueAtTime(0.0001, now);
    dropEnv.gain.linearRampToValueAtTime(0.14, now + 0.007);
    dropEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    const plopOsc = ctx.createOscillator();
    plopOsc.type = 'sine';
    plopOsc.frequency.setValueAtTime(210, now);
    plopOsc.frequency.exponentialRampToValueAtTime(92, now + 0.09);

    const plopEnv = ctx.createGain();
    plopEnv.gain.setValueAtTime(0.0001, now);
    plopEnv.gain.linearRampToValueAtTime(0.085, now + 0.01);
    plopEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    const outNode = ctx.createStereoPanner ? ctx.createStereoPanner() : this.sfxGain;
    if (outNode !== this.sfxGain) {
      outNode.pan.value = panVal;
      outNode.connect(this.sfxGain);
    }

    dropOsc.connect(dropEnv);
    dropEnv.connect(outNode);
    plopOsc.connect(plopEnv);
    plopEnv.connect(outNode);

    dropOsc.start(now);
    dropOsc.stop(now + 0.16);
    plopOsc.start(now);
    plopOsc.stop(now + 0.13);

    this._triggerBubblePop(0.075, 480 + Math.random() * 160, panVal, 0.06, this.sfxGain);
  }

  /**
   * 双击惊散鱼群时的柔和划水波纹声（仅在音效开启时播放）
   */
  playWaterSplash(normX = 0) {
    if (!this.sfxEnabled || this.paused) return;
    if (!this._ensureContext()) return;
    const panVal = Math.max(-0.75, Math.min(0.75, normX * 0.65));
    this._triggerBubblePop(0.0, 290, panVal - 0.12, 0.11, this.sfxGain);
    this._triggerBubblePop(0.06, 430, panVal + 0.10, 0.09, this.sfxGain);
    this._triggerBubblePop(0.13, 610, panVal, 0.07, this.sfxGain);
  }

  /**
   * 空灵轻音乐底层：温暖舒缓的水下大九和弦 Pad
   */
  _scheduleNextPad() {
    if (!this.musicEnabled || this.musicMode !== 'ambient') return;
    if (this._padTimer) clearTimeout(this._padTimer);
    const wait = 8200 + Math.random() * 2800;
    this._padTimer = setTimeout(() => {
      if (!this.musicEnabled || this.musicMode !== 'ambient') return;
      if (!this.paused && this.ctx && this.ctx.state === 'running') {
        this._chordIdx = (this._chordIdx + 1) % this._chords.length;
        this._playWarmPadChord();
      }
      this._scheduleNextPad();
    }, wait);
  }

  _playWarmPadChord() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = this._chords[this._chordIdx];
    const totalDur = 9.6;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(760, now + 3.6);
    filter.frequency.linearRampToValueAtTime(440, now + totalDur);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.055, now + 2.6);
    chordGain.gain.setValueAtTime(0.055, now + 5.2);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    filter.connect(chordGain);
    chordGain.connect(this.musicDryGain);
    chordGain.connect(this.musicWetInput);

    for (let i = 0; i < chord.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = chord[i] * (1 + (i - 2) * 0.0012);
      const noteG = ctx.createGain();
      noteG.gain.value = i === 0 ? 0.42 : 0.24;
      osc.connect(noteG);
      noteG.connect(filter);
      osc.start(now);
      osc.stop(now + totalDur + 0.1);
    }
  }

  /**
   * 空灵轻音乐上层：五声音阶风铃/柔电钢即兴旋律（自然步进，无限不重复）
   */
  _scheduleNextMelody(delayMs = null) {
    if (!this.musicEnabled || this.musicMode !== 'ambient') return;
    if (this._melodyTimer) clearTimeout(this._melodyTimer);
    const wait = delayMs ?? (2100 + Math.random() * 2500);
    this._melodyTimer = setTimeout(() => {
      if (!this.musicEnabled || this.musicMode !== 'ambient') return;
      if (!this.paused && this.ctx && this.ctx.state === 'running') {
        const steps = [-2, -1, -1, 1, 1, 2, 3];
        const step = steps[Math.floor(Math.random() * steps.length)];
        let nextIdx = this._lastNoteIdx + step;
        if (nextIdx < 2) nextIdx = 3 + Math.floor(Math.random() * 3);
        if (nextIdx >= this._scaleHz.length) nextIdx = this._scaleHz.length - 3 - Math.floor(Math.random() * 2);
        this._lastNoteIdx = nextIdx;

        const freq = this._scaleHz[nextIdx];
        const pan = (Math.random() - 0.5) * 0.85;
        this._playChimeNote(0, freq, 0.075 + Math.random() * 0.035, pan);

        if (Math.random() < 0.35) {
          const pairIdx = Math.min(this._scaleHz.length - 1, Math.max(0, nextIdx + (Math.random() < 0.5 ? 2 : -2)));
          this._playChimeNote(0.32 + Math.random() * 0.28, this._scaleHz[pairIdx], 0.052, -pan * 0.6);
        }
      }
      this._scheduleNextMelody();
    }, wait);
  }

  _playChimeNote(delaySec, freq, velocity, panVal) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delaySec;
    const decay = 3.2 + Math.random() * 1.4;

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, t0);

    const over = ctx.createOscillator();
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2.0, t0);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.0001, t0);
    overGain.gain.linearRampToValueAtTime(velocity * 0.22, t0 + 0.025);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + decay * 0.45);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(velocity, t0 + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

    fund.connect(env);
    over.connect(overGain);
    overGain.connect(env);

    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.8, Math.min(0.8, panVal));
      env.connect(panner);
      panner.connect(this.musicDryGain);
      panner.connect(this.musicWetInput);
    } else {
      env.connect(this.musicDryGain);
      env.connect(this.musicWetInput);
    }

    fund.start(t0);
    over.start(t0);
    fund.stop(t0 + decay + 0.08);
    over.stop(t0 + decay * 0.5 + 0.08);
  }

  dispose() {
    if (this._bubbleTimer) clearTimeout(this._bubbleTimer);
    this._stopAllMusicTimers();
    for (const node of this._persistentNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
    }
    this._persistentNodes = [];
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
