// v2.0 Cosmic Sci-Fi Transformation Foley Engine for HYPERION // QUANTUM NANITE CORE
// Musical, airy, translucent sound design: titanium glass-chime latches, crystalline harmonic
// shimmer swells, airy magnetic vacuum sweeps, celestial glass-harp cascades, refined deep
// sub-thumps, and awe-inspiring cosmic gravitational waves (zero harsh buzz or static hiss).

// Per-form cosmic harmonic cascades (0: SINGULARITY, 1: STARGATE, 2: HYPERCUBE, 3: HELIX, 4: SERAPHIM)
const FORM_CASCADE_SCALES = [
  // 0: SINGULARITY (Dm9 mysterious deep space)
  [587.33, 659.25, 698.46, 880.00, 1046.50, 1174.66, 1318.51, 1760.00],
  // 1: STARGATE (D Lydian luminous aperture)
  [587.33, 659.25, 739.99, 880.00, 1108.73, 1174.66, 1318.51, 1760.00],
  // 2: HYPERCUBE (Quartal 4D glass symmetry)
  [523.25, 587.33, 698.46, 783.99, 1046.50, 1174.66, 1567.98, 2093.00],
  // 3: HELIX (Fmaj9 celestial harp spiral)
  [523.25, 659.25, 698.46, 783.99, 880.00, 1046.50, 1318.51, 1567.98],
  // 4: SERAPHIM (Majestic soaring radiant D/A/E/F#)
  [587.33, 659.25, 880.00, 1046.50, 1174.66, 1318.51, 1760.00, 2349.32]
];

// Harmonic swell base triads per target megastructure (root, 5th, 9th)
const FORM_SWELL_CHORDS = [
  [146.83, 220.00, 329.63], // SINGULARITY: D3, A3, E4
  [146.83, 220.00, 369.99], // STARGATE: D3, A3, F#4 (Lydian glow)
  [196.00, 261.63, 349.23], // HYPERCUBE: G3, C4, F4 (quartal prism)
  [174.61, 261.63, 392.00], // HELIX: F3, C4, G4 (Fmaj9 glow)
  [220.00, 293.66, 440.00]  // SERAPHIM: A3, D4, A4 (radiant fanfare)
];

export class SciFiFoley {
  constructor(ctx, buses) {
    this.ctx = ctx;
    this.foleyBus = buses?.foleyBus ?? buses;
    this.reverbSend = buses?.reverbSend ?? null;
    this.delaySend = buses?.delaySend ?? null;

    this._disposed = false;
    this._activeVoices = new Set();
    this._maxFreq = Math.min(19500, ctx.sampleRate * 0.45);

    // Pre-allocate silky pink-air & micro-air buffers (zero runtime allocations)
    this._pinkAirBuf = this._createPinkAirBuffer(2.2);
    this._softAirBuf = this._createSoftAirBuffer(0.6);
  }

  _clampFreq(freq) {
    return Math.max(20, Math.min(this._maxFreq, Number.isFinite(freq) ? freq : 440));
  }

  _createPanner(pan) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      return p;
    }
    const g = this.ctx.createGain();
    g.gain.value = 1;
    return g;
  }

  _createPinkAirBuffer(durationSec) {
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.10;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
    }
    return buf;
  }

  _createSoftAirBuffer(durationSec) {
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * durationSec));
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        lp += 0.38 * (w - lp);
        data[i] = lp;
      }
    }
    return buf;
  }

  _registerVoice(primarySource, allNodes, sources = [primarySource]) {
    const voice = { sources, nodes: allNodes };
    this._activeVoices.add(voice);

    const cleanup = () => {
      if (!this._activeVoices.has(voice)) return;
      this._activeVoices.delete(voice);
      for (let i = 0; i < voice.nodes.length; i++) {
        try {
          voice.nodes[i].disconnect();
        } catch (_) {
          // Already disconnected
        }
      }
    };

    primarySource.onended = cleanup;
    return voice;
  }

  _connectSends(outputNode, reverbAmount = 0, delayAmount = 0, nodesList = []) {
    if (this.reverbSend && reverbAmount > 0.001) {
      const revGain = this.ctx.createGain();
      revGain.gain.value = reverbAmount;
      outputNode.connect(revGain);
      revGain.connect(this.reverbSend);
      nodesList.push(revGain);
    }
    if (this.delaySend && delayAmount > 0.001) {
      const delGain = this.ctx.createGain();
      delGain.gain.value = delayAmount;
      outputNode.connect(delGain);
      delGain.connect(this.delaySend);
      nodesList.push(delGain);
    }
  }

  /**
   * 1.55s synchronized cosmic transformation sequence:
   * titanium glass-chime latches -> crystalline harmonic shimmer swell + magnetic vacuum sweep ->
   * celestial glass-harp nanite cascade -> refined clean deep cinematic sub-thump + crystal bell.
   */
  playMorphSequence(fromId = 0, toId = 1) {
    if (this._disposed || this.ctx.state !== 'running') return;

    const safeTo = Math.max(0, Math.min(4, Math.floor(Number(toId) || 0)));
    const safeFrom = Math.max(0, Math.min(4, Math.floor(Number(fromId) || 0)));
    const isSeraphim = safeTo === 4;
    const t0 = this.ctx.currentTime + 0.012;
    const scale = FORM_CASCADE_SCALES[safeTo] || FORM_CASCADE_SCALES[0];

    // ------------------------------------------------------------------
    // STAGE 1 (t + 0.00s): Delicate Titanium Glass-Chime Latches + Harmonic Glide
    // ------------------------------------------------------------------
    const latchTimes = [0.0, 0.042, 0.088];
    const latchFreqs = [scale[3] * 2, scale[4] * 2, scale[6] * 2];
    const latchPans = [-0.42, 0.38, -0.14];

    for (let i = 0; i < 3; i++) {
      this._triggerTitaniumGlassLatch(
        t0 + latchTimes[i],
        latchFreqs[i],
        latchPans[i],
        0.075 - i * 0.01
      );
    }
    this._triggerMagneticServoGlide(t0 + 0.018, safeFrom, safeTo);

    // ------------------------------------------------------------------
    // STAGE 2 (t + 0.08s): Crystalline Harmonic Shimmer Swell + Airy Vacuum Sweep
    // ------------------------------------------------------------------
    this._triggerHarmonicShimmerSwell(t0 + 0.08, 1.04, safeTo, isSeraphim);
    this._triggerMagneticVacuumSweep(t0 + 0.09, 1.03, isSeraphim);

    // ------------------------------------------------------------------
    // STAGE 3 (t + 0.42s): Celestial Nanite Glass-Harp Cascade (12-14 chimes)
    // ------------------------------------------------------------------
    const grainCount = isSeraphim ? 14 : 12;
    const cascadeStart = t0 + 0.42;
    const cascadeSpan = 0.67;

    for (let i = 0; i < grainCount; i++) {
      const u = i / (grainCount - 1);
      const eased = Math.pow(u, 0.80);
      const grainTime = cascadeStart + eased * cascadeSpan;
      const scaleIdx = Math.min(
        scale.length - 1,
        Math.floor(u * (scale.length - 1) + ((i % 3) === 1 ? 1 : 0))
      );
      const freq = scale[scaleIdx];
      const spread = (1 - u * 0.62) * 0.82;
      const pan = (i % 2 === 0 ? -1 : 1) * spread;
      const gain = (0.036 + u * 0.032) * (isSeraphim ? 1.12 : 1.0);
      this._triggerCrystalHarpPing(grainTime, freq, pan, gain, 0.14 + (1 - u) * 0.12);
    }

    // ------------------------------------------------------------------
    // STAGE 4 (t + 1.15s): Refined Clean Deep Sub-Thump + Titanium Crystal Bell
    // ------------------------------------------------------------------
    this._triggerCosmicLockIn(t0 + 1.15, safeTo, isSeraphim);
  }

  _triggerTitaniumGlassLatch(startTime, freq, pan, peakGain) {
    const ctx = this.ctx;
    const nodes = [];
    const safeFreq = this._clampFreq(freq);

    // Pure crystalline titanium bell overtone
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq * 1.01, startTime);
    osc.frequency.exponentialRampToValueAtTime(safeFreq, startTime + 0.018);

    const harm = ctx.createOscillator();
    harm.type = 'sine';
    harm.frequency.setValueAtTime(this._clampFreq(safeFreq * 1.5), startTime);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.34;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);

    // Whisper-tight precision air click (clean CNC interlock)
    const air = ctx.createBufferSource();
    air.buffer = this._softAirBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(this._clampFreq(Math.min(5200, safeFreq * 1.2)), startTime);
    bp.Q.setValueAtTime(7.5, startTime);

    const airEnv = ctx.createGain();
    airEnv.gain.setValueAtTime(0.0001, startTime);
    airEnv.gain.linearRampToValueAtTime(peakGain * 0.65, startTime + 0.0015);
    airEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.016);

    const panner = this._createPanner(pan);

    osc.connect(env);
    harm.connect(harmGain);
    harmGain.connect(env);
    env.connect(panner);

    air.connect(bp);
    bp.connect(airEnv);
    airEnv.connect(panner);

    panner.connect(this.foleyBus);
    nodes.push(osc, harm, harmGain, env, air, bp, airEnv, panner);
    this._connectSends(panner, 0.36, 0.24, nodes);

    const stopAt = startTime + 0.088;
    osc.start(startTime);
    harm.start(startTime);
    air.start(startTime, Math.random() * 0.35, 0.024);
    osc.stop(stopAt);
    harm.stop(stopAt);

    this._registerVoice(osc, nodes, [osc, harm, air]);
  }

  _triggerMagneticServoGlide(startTime, fromId, toId) {
    const ctx = this.ctx;
    const nodes = [];
    const dur = 0.26;
    const ascending = toId >= fromId;

    const startHz = ascending ? 220 : 349.23;
    const peakHz = ascending ? 440 : 293.66;
    const endHz = ascending ? 329.63 : 220;

    // Pure magnetic sine + soft triangle fifth (zero harsh sawtooth buzz)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, startTime);
    osc.frequency.exponentialRampToValueAtTime(peakHz, startTime + 0.12);
    osc.frequency.exponentialRampToValueAtTime(endHz, startTime + dur);

    const fifth = ctx.createOscillator();
    fifth.type = 'triangle';
    fifth.frequency.setValueAtTime(startHz * 1.5, startTime);
    fifth.frequency.exponentialRampToValueAtTime(peakHz * 1.5, startTime + 0.12);
    fifth.frequency.exponentialRampToValueAtTime(endHz * 1.5, startTime + dur);

    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.28;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, startTime);
    lp.frequency.exponentialRampToValueAtTime(2200, startTime + 0.12);
    lp.frequency.exponentialRampToValueAtTime(850, startTime + dur);
    lp.Q.setValueAtTime(1.4, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.068, startTime + 0.045);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(lp);
    fifth.connect(fifthGain);
    fifthGain.connect(lp);
    lp.connect(env);
    env.connect(this.foleyBus);

    nodes.push(osc, fifth, fifthGain, lp, env);
    this._connectSends(env, 0.34, 0.14, nodes);

    const stopAt = startTime + dur + 0.03;
    osc.start(startTime);
    fifth.start(startTime);
    osc.stop(stopAt);
    fifth.stop(stopAt);

    this._registerVoice(osc, nodes, [osc, fifth]);
  }

  /**
   * Translucent 3-voice crystalline harmonic shimmer swell rising cleanly into the morph lock-in.
   */
  _triggerHarmonicShimmerSwell(startTime, duration, toId, isSeraphim) {
    const ctx = this.ctx;
    const nodes = [];
    const peakTime = startTime + duration - 0.034;
    const endTime = startTime + duration;
    const baseTriad = FORM_SWELL_CHORDS[toId] || FORM_SWELL_CHORDS[0];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, startTime);
    lp.frequency.exponentialRampToValueAtTime(isSeraphim ? 4400 : 3600, peakTime);
    lp.Q.setValueAtTime(1.5, startTime);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(140, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(0.042, startTime + duration * 0.45);
    env.gain.exponentialRampToValueAtTime(isSeraphim ? 0.115 : 0.095, peakTime);
    env.gain.linearRampToValueAtTime(0.0001, endTime); // Clean zero-gravity breath before impact

    const sources = [];
    const pans = [-0.46, 0.0, 0.46];

    for (let i = 0; i < baseTriad.length; i++) {
      const f0 = this._clampFreq(baseTriad[i]);
      const f1 = this._clampFreq(f0 * 2.0); // Smoothly glides up one luminous octave

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(f0, startTime);
      oscA.frequency.exponentialRampToValueAtTime(f1, peakTime);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(f0 * 1.003, startTime);
      oscB.frequency.exponentialRampToValueAtTime(f1 * 1.003, peakTime);

      const bGain = ctx.createGain();
      bGain.gain.value = 0.28;

      const panner = this._createPanner(pans[i]);

      oscA.connect(panner);
      oscB.connect(bGain);
      bGain.connect(panner);
      panner.connect(lp);

      nodes.push(oscA, oscB, bGain, panner);
      sources.push(oscA, oscB);

      const stopAt = endTime + 0.025;
      oscA.start(startTime);
      oscB.start(startTime);
      oscA.stop(stopAt);
      oscB.stop(stopAt);
    }

    lp.connect(hp);
    hp.connect(env);
    env.connect(this.foleyBus);

    nodes.push(lp, hp, env);
    this._connectSends(env, 0.62, 0.22, nodes);

    this._registerVoice(sources[0], nodes, sources);
  }

  /**
   * Silky stereo-swept airy magnetic vacuum whoosh (pink air, zero harsh static).
   */
  _triggerMagneticVacuumSweep(startTime, duration, isSeraphim) {
    const ctx = this.ctx;
    const nodes = [];
    const peakTime = startTime + duration - 0.04;
    const endTime = startTime + duration;

    const src = ctx.createBufferSource();
    src.buffer = this._pinkAirBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(260, startTime);
    bp.frequency.exponentialRampToValueAtTime(isSeraphim ? 2500 : 2100, peakTime);
    bp.frequency.exponentialRampToValueAtTime(860, endTime);
    bp.Q.setValueAtTime(1.9, startTime);

    const panner = this._createPanner(-0.68);
    if (panner.pan) {
      panner.pan.setValueAtTime(-0.68, startTime);
      panner.pan.linearRampToValueAtTime(0.68, peakTime);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(0.085, startTime + duration * 0.62);
    env.gain.linearRampToValueAtTime(isSeraphim ? 0.125 : 0.10, peakTime);
    env.gain.linearRampToValueAtTime(0.0001, endTime);

    src.connect(bp);
    bp.connect(env);
    env.connect(panner);
    panner.connect(this.foleyBus);

    nodes.push(src, bp, env, panner);
    this._connectSends(panner, 0.44, 0.12, nodes);

    src.start(startTime, Math.random() * 0.6, duration + 0.03);
    this._registerVoice(src, nodes, [src]);
  }

  _triggerCrystalHarpPing(startTime, carrierFreq, pan, peakGain, decaySec) {
    const ctx = this.ctx;
    const nodes = [];
    const safeFreq = this._clampFreq(carrierFreq);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(safeFreq, startTime);

    // Pure 2.0x harmonic glass bell FM shimmer
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(this._clampFreq(safeFreq * 2.0), startTime);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(safeFreq * 0.65, startTime);
    modGain.gain.exponentialRampToValueAtTime(0.4, startTime + Math.min(0.045, decaySec * 0.35));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

    const panner = this._createPanner(pan);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(panner);
    panner.connect(this.foleyBus);

    nodes.push(carrier, mod, modGain, env, panner);
    this._connectSends(panner, 0.56, 0.48, nodes);

    const stopAt = startTime + decaySec + 0.03;
    carrier.start(startTime);
    mod.start(startTime);
    carrier.stop(stopAt);
    mod.stop(stopAt);

    this._registerVoice(carrier, nodes, [carrier, mod]);
  }

  /**
   * Refined, clean deep cinematic sub-thump paired with a radiant titanium crystal resonance bell.
   */
  _triggerCosmicLockIn(startTime, toId, isSeraphim) {
    const ctx = this.ctx;
    const nodes = [];
    const scale = FORM_CASCADE_SCALES[toId] || FORM_CASCADE_SCALES[0];

    // 1) Clean, tight cinematic deep sub-thump (112Hz -> 38Hz, velvety & controlled)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(118, startTime);
    subOsc.frequency.exponentialRampToValueAtTime(38.89, startTime + 0.58);

    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0.0001, startTime);
    subEnv.gain.linearRampToValueAtTime(isSeraphim ? 0.39 : 0.34, startTime + 0.008);
    subEnv.gain.exponentialRampToValueAtTime(0.14, startTime + 0.22);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.68);

    subOsc.connect(subEnv);
    subEnv.connect(this.foleyBus);
    nodes.push(subOsc, subEnv);

    // 2) Luminous Brushed-Titanium Crystal Resonance Bell (harmonic chord bloom)
    const bellNotes = [
      scale[0] * 0.5, // Warm low-mid anchor (~293Hz)
      scale[3] * 0.5, // Fifth (~440Hz)
      scale[1],       // Ninth shimmer (~659Hz)
      scale[3],       // Radiant octave (~880Hz)
      scale[6]        // Glass halo (~1318Hz)
    ];
    const bellAmps = [0.068, 0.062, 0.048, 0.036, 0.022];
    const bellDecays = [0.85, 0.72, 0.62, 0.48, 0.35];

    const bellBus = ctx.createGain();
    bellBus.gain.value = 1.0;

    const bellLp = ctx.createBiquadFilter();
    bellLp.type = 'lowpass';
    bellLp.frequency.setValueAtTime(4800, startTime);
    bellLp.frequency.exponentialRampToValueAtTime(1450, startTime + 0.85);

    const sources = [subOsc];

    for (let i = 0; i < bellNotes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      const f = this._clampFreq(bellNotes[i]);
      osc.frequency.setValueAtTime(f * 1.006, startTime);
      osc.frequency.exponentialRampToValueAtTime(f, startTime + 0.045);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(bellAmps[i], startTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + bellDecays[i]);

      osc.connect(g);
      g.connect(bellLp);
      nodes.push(osc, g);
      sources.push(osc);

      osc.start(startTime);
      osc.stop(startTime + bellDecays[i] + 0.04);
    }

    // Subtle crisp silver transient accent (never noisy)
    const snap = ctx.createBufferSource();
    snap.buffer = this._softAirBuf;
    const snapBp = ctx.createBiquadFilter();
    snapBp.type = 'bandpass';
    snapBp.frequency.setValueAtTime(2600, startTime);
    snapBp.Q.setValueAtTime(3.2, startTime);

    const snapEnv = ctx.createGain();
    snapEnv.gain.setValueAtTime(0.0001, startTime);
    snapEnv.gain.linearRampToValueAtTime(0.095, startTime + 0.003);
    snapEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.042);

    snap.connect(snapBp);
    snapBp.connect(snapEnv);
    snapEnv.connect(bellLp);
    nodes.push(snap, snapBp, snapEnv);
    sources.push(snap);

    bellLp.connect(bellBus);
    bellBus.connect(this.foleyBus);
    nodes.push(bellLp, bellBus);
    this._connectSends(bellBus, 0.72, 0.34, nodes);

    subOsc.start(startTime);
    snap.start(startTime, Math.random() * 0.25, 0.06);
    subOsc.stop(startTime + 0.92);

    this._registerVoice(subOsc, nodes, sources);
  }

  /**
   * Cosmic Gravitational Wave Blast:
   * 0.25s zero-gravity breath intake -> crystalline harmonic starburst cascade -> deep clean sub wave.
   */
  playEmpBlast() {
    if (this._disposed || this.ctx.state !== 'running') return;

    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.012;
    const detonateAt = t0 + 0.25;

    // ------------------------------------------------------------------
    // 1) 0.25s Zero-Gravity Breath Intake
    // ------------------------------------------------------------------
    {
      const nodes = [];
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this._pinkAirBuf;

      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.setValueAtTime(300, t0);
      airBp.frequency.exponentialRampToValueAtTime(2800, detonateAt - 0.014);
      airBp.Q.setValueAtTime(2.0, t0);

      const airEnv = ctx.createGain();
      airEnv.gain.setValueAtTime(0.0004, t0);
      airEnv.gain.exponentialRampToValueAtTime(0.14, detonateAt - 0.016);
      airEnv.gain.linearRampToValueAtTime(0.0001, detonateAt - 0.006);

      // Pure harmonic downward gravitational inhalation
      const pullOsc = ctx.createOscillator();
      pullOsc.type = 'sine';
      pullOsc.frequency.setValueAtTime(587.33, t0);
      pullOsc.frequency.exponentialRampToValueAtTime(146.83, detonateAt - 0.012);

      const pullEnv = ctx.createGain();
      pullEnv.gain.setValueAtTime(0.0004, t0);
      pullEnv.gain.exponentialRampToValueAtTime(0.10, detonateAt - 0.016);
      pullEnv.gain.linearRampToValueAtTime(0.0001, detonateAt - 0.006);

      airSrc.connect(airBp);
      airBp.connect(airEnv);
      airEnv.connect(this.foleyBus);

      pullOsc.connect(pullEnv);
      pullEnv.connect(this.foleyBus);

      nodes.push(airSrc, airBp, airEnv, pullOsc, pullEnv);
      this._connectSends(airEnv, 0.36, 0.0, nodes);

      airSrc.start(t0, Math.random() * 0.7, 0.26);
      pullOsc.start(t0);
      pullOsc.stop(detonateAt);

      this._registerVoice(pullOsc, nodes, [airSrc, pullOsc]);
    }

    // ------------------------------------------------------------------
    // 2) Deep Clean Gravitational Sub-Wave (135Hz -> 32Hz)
    // ------------------------------------------------------------------
    {
      const nodes = [];
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, detonateAt);
      sub.frequency.exponentialRampToValueAtTime(52, detonateAt + 0.26);
      sub.frequency.exponentialRampToValueAtTime(32.7, detonateAt + 1.15);

      const subEnv = ctx.createGain();
      subEnv.gain.setValueAtTime(0.0001, detonateAt);
      subEnv.gain.linearRampToValueAtTime(0.44, detonateAt + 0.010);
      subEnv.gain.exponentialRampToValueAtTime(0.20, detonateAt + 0.38);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, detonateAt + 1.24);

      // Gentle warm octave body so wave feels vast on headphones
      const warm = ctx.createOscillator();
      warm.type = 'triangle';
      warm.frequency.setValueAtTime(146.83, detonateAt);
      warm.frequency.exponentialRampToValueAtTime(73.42, detonateAt + 0.42);

      const warmLp = ctx.createBiquadFilter();
      warmLp.type = 'lowpass';
      warmLp.frequency.setValueAtTime(360, detonateAt);
      warmLp.frequency.exponentialRampToValueAtTime(120, detonateAt + 0.55);

      const warmEnv = ctx.createGain();
      warmEnv.gain.setValueAtTime(0.0001, detonateAt);
      warmEnv.gain.linearRampToValueAtTime(0.14, detonateAt + 0.012);
      warmEnv.gain.exponentialRampToValueAtTime(0.0001, detonateAt + 0.62);

      sub.connect(subEnv);
      subEnv.connect(this.foleyBus);

      warm.connect(warmLp);
      warmLp.connect(warmEnv);
      warmEnv.connect(this.foleyBus);

      nodes.push(sub, subEnv, warm, warmLp, warmEnv);

      sub.start(detonateAt);
      warm.start(detonateAt);
      sub.stop(detonateAt + 1.28);
      warm.stop(detonateAt + 0.68);

      this._registerVoice(sub, nodes, [sub, warm]);
    }

    // ------------------------------------------------------------------
    // 3) Crystalline Harmonic Starburst Cascade + Silky Ionized Air Shimmer
    // ------------------------------------------------------------------
    {
      // Rapid blooming cosmic Lydian starburst across stereo panorama
      const starburstNotes = [293.66, 440.00, 659.25, 739.99, 880.00, 1108.73, 1318.51, 1760.00];
      for (let i = 0; i < starburstNotes.length; i++) {
        const delay = i * 0.026;
        const pan = ((i % 2 === 0 ? -1 : 1) * (0.22 + (i / starburstNotes.length) * 0.62));
        const gain = 0.048 / (1 + i * 0.14);
        this._triggerCrystalHarpPing(detonateAt + delay, starburstNotes[i], pan, gain, 0.85 - i * 0.05);
      }

      // Silky airy shockwave shimmer (restrained pink air, zero harsh crackle!)
      const nodes = [];
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this._pinkAirBuf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(650, detonateAt);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900, detonateAt);
      bp.frequency.exponentialRampToValueAtTime(880, detonateAt + 0.78);
      bp.Q.setValueAtTime(1.4, detonateAt);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, detonateAt);
      env.gain.linearRampToValueAtTime(0.13, detonateAt + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, detonateAt + 0.82);

      airSrc.connect(hp);
      hp.connect(bp);
      bp.connect(env);
      env.connect(this.foleyBus);

      nodes.push(airSrc, hp, bp, env);
      this._connectSends(env, 0.76, 0.36, nodes);

      airSrc.start(detonateAt, Math.random() * 0.6, 0.88);
      this._registerVoice(airSrc, nodes, [airSrc]);
    }
  }

  /**
   * Restrained, crystalline 20ms HUD glass droplet tick.
   */
  playUiTick(pitchFactor = 1.0) {
    if (this._disposed || this.ctx.state !== 'running') return;

    const ctx = this.ctx;
    const pf = Math.max(0.5, Math.min(2.4, Number.isFinite(pitchFactor) ? pitchFactor : 1.0));
    const t0 = ctx.currentTime + 0.004;
    const nodes = [];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this._clampFreq(2349.32 * pf), t0);
    osc.frequency.exponentialRampToValueAtTime(this._clampFreq(1760.0 * pf), t0 + 0.018);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.042, t0 + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);

    osc.connect(env);
    env.connect(this.foleyBus);
    nodes.push(osc, env);
    this._connectSends(env, 0.16, 0.06, nodes);

    osc.start(t0);
    osc.stop(t0 + 0.03);

    this._registerVoice(osc, nodes, [osc]);
  }

  dispose() {
    this._disposed = true;
    for (const voice of this._activeVoices) {
      for (let i = 0; i < voice.sources.length; i++) {
        try {
          voice.sources[i].onended = null;
          voice.sources[i].stop();
        } catch (_) {
          // Already stopped
        }
      }
      for (let i = 0; i < voice.nodes.length; i++) {
        try {
          voice.nodes[i].disconnect();
        } catch (_) {
          // Already disconnected
        }
      }
    }
    this._activeVoices.clear();
  }
}
