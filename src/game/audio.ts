/**
 * Zero-dependency Web Audio API synthesizer for《三界御劍行》.
 * Generates sword qi whistles, ink/gold hit impacts, jade shatter,
 * ancient bronze temple bells, vermilion seal stamp thuds, and pentatonic chimes.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    return this.ctx;
  }

  /** 揮劍清嘯聲：高頻掃頻濾波噪訊 + 清越劍鳴泛音 */
  public playSwordSlash(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // 1. High-frequency swept bandpass noise (whoosh)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(4.2, now);
    filter.frequency.setValueAtTime(2800 + Math.random() * 400, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.14);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.17);

    // 2. Crisp spirit-sword metallic shimmer
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 1320 + Math.random() * 180;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.14);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(0.001, now);
    oGain.gain.linearRampToValueAtTime(0.055, now + 0.012);
    oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** 劍氣命中爆裂聲 */
  public playHit(killed = false, isBoss = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Punchy body impact
    const osc = ctx.createOscillator();
    osc.type = killed ? 'sawtooth' : 'sine';
    const startFreq = isBoss ? 190 : killed ? 260 : 320;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(killed ? 52 : 85, now + (killed ? 0.19 : 0.1));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(killed ? 1200 : 900, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(killed ? 0.18 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (killed ? 0.21 : 0.11));

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);

    // Ink splash / spark crackle
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.8, now);
    bp.frequency.setValueAtTime(killed ? 1850 : 2400, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + (killed ? 0.22 : 0.11));

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(killed ? 0.16 : 0.09, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (killed ? 0.23 : 0.12));

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.24);

    // Crisp harmonic chime on demon vanquish
    if (killed) {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      const notes = [587.33, 659.25, 783.99, 880];
      chime.frequency.setValueAtTime(
        notes[Math.floor(Math.random() * notes.length)],
        now + 0.015,
      );
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.045, now + 0.015);
      cGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
      chime.connect(cGain);
      cGain.connect(ctx.destination);
      chime.start(now + 0.015);
      chime.stop(now + 0.29);
    }
  }

  /** 護體真氣玉受損聲 */
  public playDamage(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [118, 169, 92];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.36);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 1 ? 0.06 : 0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  /** 硃砂印章蓋落聲 */
  public playStamp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(750, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    noise.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.1);
  }

  /** 過關低沉古鐘聲（青銅梵鐘多泛音合成） */
  public playClearBell(grand = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = grand ? 130.81 : 146.83; // C3 or D3
    const partials = [
      { ratio: 1.0, amp: 0.2, decay: grand ? 3.2 : 2.3 },
      { ratio: 2.0, amp: 0.11, decay: grand ? 2.6 : 1.9 },
      { ratio: 2.756, amp: 0.065, decay: grand ? 2.0 : 1.45 },
      { ratio: 4.07, amp: 0.04, decay: grand ? 1.5 : 1.0 },
      { ratio: 5.42, amp: 0.025, decay: 0.7 },
    ];

    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * p.ratio, now);
      // Slight gentle shimmer detune
      osc.frequency.linearRampToValueAtTime(base * p.ratio * 0.9985, now + p.decay);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(p.amp, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0006, now + p.decay);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    });
  }

  /** 《三界九天圖》垂直攀升五聲音階清音 */
  public playAscend(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Chinese pentatonic D-E-F#-A-B-D
    const notes = [293.66, 329.63, 369.99, 440.0, 587.33];
    notes.forEach((freq, i) => {
      const t = now + i * 0.17;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.75);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  /** 九天魔尊降臨戰鼓聲 */
  public playBossWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [0, 0.28, 0.56].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 2 ? 105 : 88, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.35);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 2 ? 0.3 : 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  /** 妖魔遠程施法發射聲 */
  public playEnemyShoot(isBoss = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    const startF = isBoss ? 280 : 420 + Math.random() * 70;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 110 : 175, now + (isBoss ? 0.24 : 0.16));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isBoss ? 900 : 1100, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isBoss ? 0.085 : 0.042, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + (isBoss ? 0.25 : 0.17));

    osc.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isBoss ? 0.26 : 0.18));
  }

  /** 修為突破升級清亮五聲琶音 */
  public playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [440, 523.25, 587.33, 659.25, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = idx >= 4 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx === 5 ? 0.14 : 0.085, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (idx === 5 ? 0.9 : 0.42));

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  /** 靈石吸入玉石清響 */
  public playStoneCollect(pitchStep = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const scale = [783.99, 880, 987.77, 1174.66, 1318.51, 1567.98];
    const freq = scale[pitchStep % scale.length] * (1 + (Math.random() - 0.5) * 0.02);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.08);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** 服用丹藥音效（回血溫潤 / 狂靈激昂） */
  public playPotionUse(kind: 'heal' | 'fury'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (kind === 'heal') {
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const t = now + i * 0.055;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    } else {
      [196, 293.66, 392, 587.33].forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i < 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f * 0.85, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.28);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
        osc.connect(lp);
        lp.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      });
    }
  }

  /** 仙坊購買／換裝／加點清脆玉磬聲 */
  public playPurchase(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /** 掩體受擊石屑敲擊聲／碎裂崩塌聲 */
  public playCoverHit(shattered = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    if (shattered) {
      // Low stone collapse boom + crisp gravel cascade
      const boom = ctx.createOscillator();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(128, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.34);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.24, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      boom.connect(bg);
      bg.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.38);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(680, now);
      bp.frequency.exponentialRampToValueAtTime(220, now + 0.32);
      bp.Q.setValueAtTime(0.9, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.36);
    } else {
      // Crisp muted stone chip impact
      const thud = ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(210 + Math.random() * 55, now);
      thud.frequency.exponentialRampToValueAtTime(75, now + 0.08);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.11, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      thud.connect(tg);
      tg.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.1);

      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1350, now);
      hp.Q.setValueAtTime(1.6, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.075, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.07);
    }
  }

  /** 御空跳躍輕盈步風聲 */
  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.6, now);
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + 0.14);

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.095, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.2);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.13);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.048, now + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** 連擊暴擊清脆金鳴聲 */
  public playCritHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [987.77, 1479.98];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.018);
      osc.frequency.exponentialRampToValueAtTime(f * 1.16, now + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.018);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.055, now + idx * 0.018 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.018);
      osc.stop(now + 0.2);
    });
  }

  /** 魔王魔核破綻三倍擊破聲 */
  public playCoreBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
      const t = now + idx * 0.025;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.095, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** 秘境九座掩體全破陣震鳴鐘聲 */
  public playAllCoversBroken(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [196, 293.66, 392, 587.33, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.992, now + 1.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.18 : 0.08, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 1.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.3);
    });
  }

  /** 五雷轟頂符：九霄天雷炸裂全場霹靂聲 */
  public playThunderTalisman(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    // Deep thunder rumble + sharp crackle
    const rumble = ctx.createOscillator();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(160, now);
    rumble.frequency.exponentialRampToValueAtTime(32, now + 0.65);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(0.26, now + 0.015);
    rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + 0.75);

    // Dual crackle bursts
    [0, 0.08].forEach((offset, i) => {
      const t = now + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 2200 : 1400, t);
      bp.Q.setValueAtTime(1.1, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(i === 0 ? 0.24 : 0.16, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.48);
    });
  }

  /** 禦風翻滾：貼地急閃衣袂破風聲 */
  public playDodgeRoll(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.4, now);
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.12);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.11, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.28);
  }

  /** 劍氣凌空劈散敵彈：清越金鐵交鳴聲 */
  public playBulletParry(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const base = 1520 + Math.random() * 260;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.65, now + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** 打物掉寶吸取靈光法寶聲 */
  public playPickupCollect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [659.25, 880, 1174.66].forEach((f, i) => {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  /** 建築木石壓垮坍塌聲：依物件體積（large / medium / small）產生分級多層次轟隆與木石斷裂聲 */
  public playBuildingCollapse(tier: 'large' | 'medium' | 'small' = 'large'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    if (tier === 'small') {
      // 小型酒桶／石燈籠／松竹：短促有力的木桶／石柱碎裂衝擊聲
      const thud = ctx.createOscillator();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(145, now);
      thud.frequency.exponentialRampToValueAtTime(48, now + 0.18);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.22, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      thud.connect(tg);
      tg.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.21);

      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.4, now);
      bp.frequency.setValueAtTime(1480, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.22);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.2, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      crack.connect(bp);
      bp.connect(cg);
      cg.connect(ctx.destination);
      crack.start(now);
      crack.stop(now + 0.26);
      return;
    }

    const isLarge = tier === 'large';

    // 1. 重低音地基震動（90Hz -> 28Hz 沉降長鳴）
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(isLarge ? 90 : 98, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.72);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(isLarge ? 0.38 : 0.27, now + 0.03);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.78);

    // 2. 低通濾波動態滾落噪訊（180Hz -> 45Hz，模擬磚瓦滾落與土地轟鳴）
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.setValueAtTime(1.15, now);
    lp.frequency.setValueAtTime(isLarge ? 180 : 210, now);
    lp.frequency.exponentialRampToValueAtTime(45, now + 0.75);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(isLarge ? 0.34 : 0.24, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    rumble.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    rumble.start(now);
    rumble.stop(now + 0.78);

    // 3. 2～3 段交錯尖銳木樑斷裂／瓦片碎裂瞬態衝擊
    const snapOffsets = isLarge ? [0.06, 0.23, 0.43] : [0.06, 0.27];
    snapOffsets.forEach((offset, idx) => {
      const t = now + offset;
      const snapNoise = ctx.createBufferSource();
      snapNoise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.8, t);
      bp.frequency.setValueAtTime(1650 - idx * 240, t);
      bp.frequency.exponentialRampToValueAtTime(480, t + 0.11);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime((isLarge ? 0.22 : 0.16) * (1 - idx * 0.15), t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      snapNoise.connect(bp);
      bp.connect(sg);
      sg.connect(ctx.destination);
      snapNoise.start(t);
      snapNoise.stop(t + 0.14);
    });
  }
}

export const soundEngine = new SoundEngine();

