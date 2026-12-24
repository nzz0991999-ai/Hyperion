// v2.0 Cosmic Musical Synthesis Engine for HYPERION // QUANTUM NANITE CORE
// Aesthetic: Interstellar × Brian Eno Apollo × Max Richter × Nils Frahm translucent glass celesta.
// Features 8-bar evolving chord progressions across 5 megastructure forms, whisper-light breathing
// pure-sine sub-foundation (zero buzzing drone), ethereal choir shimmer pads, agile crystal
// glass-harp arpeggios, and floating lyrical starlight lead motifs.

const BPM = 88;
const STEP_DURATION = 60 / BPM / 4; // 16th note (~0.17045s); 1 bar = 2.727s, 2 bars/chord = 5.45s
const LOOKAHEAD_SEC = 0.14;

// Curated 8-bar (4 chords x 2 bars) cosmic harmonic journeys per megastructure form (0..4)
// Each chord specifies: bass (Hz), pad [3 voice-led mid voices], shimmer (octave starlight),
// arpScale (agile upper crystal celesta palette), leadNotes (poignant lyrical starlight tones).
const FORM_COMPOSITIONS = [
  {
    // 0: SINGULARITY — Mysterious dark open-5th / Dm9 deep-space awe
    key: 'SINGULARITY',
    padCutoff: 1950,
    padGain: 0.22,
    subPeak: 0.095,
    subFloor: 0.028,
    heartbeatPattern: [0.58, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.34, 0, 0, 0, 0, 0],
    arpMask: [1.0, 0, 0, 0.72, 0, 0, 0.85, 0, 0, 0.62, 0, 0.78, 0, 0, 0.68, 0],
    dropletSteps: [4, 11, 15],
    leadStep: 2,
    arpDecay: 1.05,
    arpDensity: 0.82,
    chords: [
      {
        // Dm9
        bass: 73.42,
        pad: [220.00, 329.63, 349.23],
        shimmer: 587.33,
        arp: [440.00, 523.25, 587.33, 659.25, 698.46, 880.00, 1046.50, 1318.51],
        lead: [659.25, 587.33]
      },
      {
        // Bbmaj7(#11)
        bass: 58.27,
        pad: [220.00, 293.66, 329.63],
        shimmer: 698.46,
        arp: [440.00, 466.16, 587.33, 659.25, 698.46, 880.00, 1174.66, 1318.51],
        lead: [698.46, 659.25]
      },
      {
        // Fmaj9
        bass: 87.31,
        pad: [220.00, 261.63, 392.00],
        shimmer: 659.25,
        arp: [440.00, 523.25, 659.25, 698.46, 783.99, 880.00, 1046.50, 1318.51],
        lead: [783.99, 659.25]
      },
      {
        // C6/9
        bass: 65.41,
        pad: [220.00, 293.66, 392.00],
        shimmer: 659.25,
        arp: [440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1174.66, 1318.51],
        lead: [587.33, 523.25]
      }
    ]
  },
  {
    // 1: STARGATE — Awe-inspiring D Lydian suspension & wormhole transcendence
    key: 'STARGATE',
    padCutoff: 2250,
    padGain: 0.23,
    subPeak: 0.105,
    subFloor: 0.032,
    heartbeatPattern: [0.64, 0, 0, 0, 0, 0, 0.38, 0, 0.56, 0, 0, 0, 0, 0, 0.34, 0],
    arpMask: [0.95, 0, 0.66, 0, 0.80, 0, 0.72, 0.52, 0.90, 0, 0.64, 0, 0.78, 0, 0.70, 0],
    dropletSteps: [3, 7, 11, 15],
    leadStep: 4,
    arpDecay: 0.92,
    arpDensity: 0.88,
    chords: [
      {
        // Dadd9(sus4)
        bass: 73.42,
        pad: [220.00, 329.63, 392.00],
        shimmer: 880.00,
        arp: [440.00, 587.33, 659.25, 783.99, 880.00, 1174.66, 1318.51, 1567.98],
        lead: [783.99, 880.00]
      },
      {
        // Gmaj9(#11) — luminous Lydian lift
        bass: 98.00,
        pad: [246.94, 369.99, 440.00],
        shimmer: 739.99,
        arp: [493.88, 554.37, 659.25, 739.99, 880.00, 1108.73, 1318.51, 1479.98],
        lead: [987.77, 880.00]
      },
      {
        // A6/9
        bass: 55.00,
        pad: [277.18, 329.63, 369.99],
        shimmer: 880.00,
        arp: [440.00, 493.88, 554.37, 659.25, 739.99, 880.00, 1108.73, 1318.51],
        lead: [739.99, 659.25]
      },
      {
        // Bm11
        bass: 61.74,
        pad: [293.66, 369.99, 440.00],
        shimmer: 659.25,
        arp: [493.88, 587.33, 659.25, 739.99, 880.00, 1174.66, 1318.51, 1479.98],
        lead: [659.25, 587.33]
      }
    ]
  },
  {
    // 2: HYPERCUBE — Crystalline Glass/Reich quartal arpeggios & 4D prism symmetry
    key: 'HYPERCUBE',
    padCutoff: 2450,
    padGain: 0.21,
    subPeak: 0.090,
    subFloor: 0.026,
    heartbeatPattern: [0.54, 0, 0, 0, 0, 0, 0.42, 0, 0, 0, 0, 0, 0.46, 0, 0, 0],
    // Graceful interlocking 3-over-4 crystalline prism pulse
    arpMask: [0.92, 0, 0, 0.80, 0, 0.62, 0.86, 0, 0, 0.78, 0, 0, 0.88, 0, 0.68, 0.56],
    dropletSteps: [2, 5, 8, 11, 14],
    leadStep: 6,
    arpDecay: 0.78,
    arpDensity: 0.94,
    chords: [
      {
        // Dm11 (stacked 4ths)
        bass: 73.42,
        pad: [196.00, 261.63, 349.23],
        shimmer: 880.00,
        arp: [392.00, 523.25, 587.33, 698.46, 783.99, 1046.50, 1174.66, 1567.98],
        lead: [1046.50, 880.00]
      },
      {
        // C6/9 (quartal)
        bass: 65.41,
        pad: [220.00, 293.66, 392.00],
        shimmer: 659.25,
        arp: [440.00, 523.25, 587.33, 783.99, 880.00, 1046.50, 1174.66, 1567.98],
        lead: [880.00, 783.99]
      },
      {
        // Bbmaj9
        bass: 58.27,
        pad: [220.00, 261.63, 349.23],
        shimmer: 587.33,
        arp: [440.00, 523.25, 587.33, 698.46, 880.00, 1046.50, 1174.66, 1396.91],
        lead: [698.46, 587.33]
      },
      {
        // Asus4(add9)
        bass: 55.00,
        pad: [196.00, 293.66, 329.63],
        shimmer: 880.00,
        arp: [392.00, 440.00, 587.33, 659.25, 783.99, 880.00, 1174.66, 1318.51],
        lead: [783.99, 659.25]
      }
    ]
  },
  {
    // 3: HELIX — Flowing celestial glass-harp spirals in luminous Fmaj9 / Dm9
    key: 'HELIX',
    padCutoff: 2200,
    padGain: 0.24,
    subPeak: 0.095,
    subFloor: 0.028,
    heartbeatPattern: [0.50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.36, 0, 0, 0],
    // Spiraling cascading harp contour
    arpMask: [0.90, 0, 0.72, 0.56, 0, 0.80, 0, 0.64, 0.86, 0, 0.70, 0, 0.78, 0.54, 0, 0.62],
    dropletSteps: [1, 6, 10, 14],
    leadStep: 0,
    arpDecay: 1.18,
    arpDensity: 0.86,
    chords: [
      {
        // Fmaj9
        bass: 87.31,
        pad: [220.00, 261.63, 392.00],
        shimmer: 659.25,
        arp: [440.00, 523.25, 659.25, 698.46, 783.99, 1046.50, 1318.51, 1567.98],
        lead: [880.00, 783.99]
      },
      {
        // Dm9
        bass: 73.42,
        pad: [220.00, 329.63, 349.23],
        shimmer: 523.25,
        arp: [440.00, 523.25, 587.33, 659.25, 698.46, 880.00, 1046.50, 1318.51],
        lead: [659.25, 587.33]
      },
      {
        // Am9
        bass: 55.00,
        pad: [196.00, 246.94, 329.63],
        shimmer: 523.25,
        arp: [392.00, 493.88, 523.25, 659.25, 783.99, 987.77, 1046.50, 1318.51],
        lead: [783.99, 659.25]
      },
      {
        // G9sus4
        bass: 98.00,
        pad: [220.00, 261.63, 293.66],
        shimmer: 698.46,
        arp: [392.00, 440.00, 523.25, 587.33, 698.46, 783.99, 1046.50, 1174.66],
        lead: [587.33, 659.25]
      }
    ]
  },
  {
    // 4: SERAPHIM — Soaring, majestic cosmic anthem chords with luminous wing-span shimmer
    key: 'SERAPHIM',
    padCutoff: 2650,
    padGain: 0.26,
    subPeak: 0.115,
    subFloor: 0.036,
    heartbeatPattern: [0.68, 0, 0, 0, 0.44, 0, 0, 0, 0.62, 0, 0, 0, 0.48, 0, 0.34, 0],
    arpMask: [1.0, 0, 0.76, 0, 0.88, 0, 0.72, 0.60, 0.94, 0, 0.78, 0, 0.86, 0, 0.74, 0.58],
    dropletSteps: [2, 6, 10, 14],
    leadStep: 0,
    arpDecay: 0.96,
    arpDensity: 0.92,
    chords: [
      {
        // Dm9 (wide majestic voicing)
        bass: 73.42,
        pad: [220.00, 349.23, 659.25],
        shimmer: 880.00,
        arp: [440.00, 587.33, 659.25, 698.46, 880.00, 1046.50, 1318.51, 1760.00],
        lead: [880.00, 1046.50]
      },
      {
        // Bbmaj9
        bass: 58.27,
        pad: [293.66, 349.23, 523.25],
        shimmer: 880.00,
        arp: [466.16, 523.25, 587.33, 698.46, 880.00, 1046.50, 1174.66, 1760.00],
        lead: [1174.66, 1046.50]
      },
      {
        // Fmaj9
        bass: 87.31,
        pad: [261.63, 392.00, 659.25],
        shimmer: 880.00,
        arp: [523.25, 659.25, 698.46, 783.99, 880.00, 1046.50, 1318.51, 1567.98],
        lead: [1318.51, 1046.50]
      },
      {
        // Cadd9
        bass: 65.41,
        pad: [196.00, 293.66, 659.25],
        shimmer: 783.99,
        arp: [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1567.98],
        lead: [987.77, 880.00]
      }
    ]
  }
];

export class AdaptiveSynth {
  constructor(ctx, buses) {
    this.ctx = ctx;
    this.synthBus = buses?.synthBus ?? buses;
    this.reverbSend = buses?.reverbSend ?? null;
    this.delaySend = buses?.delaySend ?? null;

    this._disposed = false;
    this._running = false;
    this._sequencerEnabled = true;
    this._formId = 0;
    this._chordIndex = 0;
    this._maxFreq = Math.min(19500, ctx.sampleRate * 0.45);

    // 8-bar cosmic phrase scheduler state
    this._nextStepTime = 0;
    this._stepIndex = 0;       // 0..15 within bar
    this._phraseStep = 0;      // 0..127 across 8-bar progression
    this._arpCursor = 0;
    this._arpDirection = 1;

    // Continuous & one-shot node registries for zero-leak cleanup
    this._continuousNodes = [];
    this._continuousSources = [];
    this._activeOneShots = new Set();

    this._buildContinuousGraph();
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

  _buildContinuousGraph() {
    const ctx = this.ctx;
    const comp = FORM_COMPOSITIONS[0];
    const chord = comp.chords[0];

    // Master continuous bed envelope & EMP/morph ducking stage
    this._bedMasterGain = ctx.createGain();
    this._bedMasterGain.gain.value = 0.0001;

    this._duckGain = ctx.createGain();
    this._duckGain.gain.value = 1.0;

    // Dedicated FX send gates so FILE mode / pause silences synth wet reverb/delay cleanly
    this._reverbSendGate = null;
    this._delaySendGate = null;
    if (this.reverbSend) {
      this._reverbSendGate = ctx.createGain();
      this._reverbSendGate.gain.value = 0.0001;
      this._reverbSendGate.connect(this.reverbSend);
      this._continuousNodes.push(this._reverbSendGate);
    }
    if (this.delaySend) {
      this._delaySendGate = ctx.createGain();
      this._delaySendGate.gain.value = 0.0001;
      this._delaySendGate.connect(this.delaySend);
      this._continuousNodes.push(this._delaySendGate);
    }

    this._bedMasterGain.connect(this._duckGain);
    this._duckGain.connect(this.synthBus);
    this._continuousNodes.push(this._bedMasterGain, this._duckGain);

    // ==================================================================
    // LAYER 1: Whisper-Light Breathing Pure-Sine Cosmic Sub-Foundation
    // (Completely removes harsh continuous sawtooth Reese buzz!)
    // ==================================================================
    this._subOsc = ctx.createOscillator();
    this._subOsc.type = 'sine';
    this._subOsc.frequency.value = chord.bass;

    // Ultra-gentle warm triangle whisper an octave up for headphone clarity without hum
    this._subWarmOsc = ctx.createOscillator();
    this._subWarmOsc.type = 'triangle';
    this._subWarmOsc.frequency.value = chord.bass * 2;

    const subWarmGain = ctx.createGain();
    subWarmGain.gain.value = 0.16;

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.value = 210;
    subLp.Q.value = 0.5;

    const subHp = ctx.createBiquadFilter();
    subHp.type = 'highpass';
    subHp.frequency.value = 34;

    // Breathing amplitude envelope — blooms softly on chord root changes and exhales cleanly
    this._subBreathGain = ctx.createGain();
    this._subBreathGain.gain.value = comp.subFloor;

    // Slow subtle zero-gravity tidal LFO on sub filter warmth
    this._subLfo = ctx.createOscillator();
    this._subLfo.type = 'sine';
    this._subLfo.frequency.value = 0.075;
    const subLfoDepth = ctx.createGain();
    subLfoDepth.gain.value = 35;
    this._subLfo.connect(subLfoDepth);
    subLfoDepth.connect(subLp.frequency);

    this._subOsc.connect(subLp);
    this._subWarmOsc.connect(subWarmGain);
    subWarmGain.connect(subLp);
    subLp.connect(subHp);
    subHp.connect(this._subBreathGain);
    this._subBreathGain.connect(this._bedMasterGain);

    this._continuousSources.push(this._subOsc, this._subWarmOsc, this._subLfo);
    this._continuousNodes.push(
      this._subOsc,
      this._subWarmOsc,
      subWarmGain,
      subLp,
      subHp,
      this._subBreathGain,
      this._subLfo,
      subLfoDepth
    );

    // ==================================================================
    // LAYER 2: Ethereal Air & Starlight Shimmer Choir Pad
    // (Pure sine + warm triangle chorus pairs -> silky LP -> lush reverb)
    // ==================================================================
    this._padFilter = ctx.createBiquadFilter();
    this._padFilter.type = 'lowpass';
    this._padFilter.frequency.value = comp.padCutoff;
    this._padFilter.Q.value = 0.85; // Silky, airy, zero harsh resonance

    const padHp = ctx.createBiquadFilter();
    padHp.type = 'highpass';
    padHp.frequency.value = 165; // Keeps lower register spotless & light

    this._padGain = ctx.createGain();
    this._padGain.gain.value = comp.padGain;

    // Slow celestial breathing LFO gently opening & closing the pad shimmer
    this._padLfo = ctx.createOscillator();
    this._padLfo.type = 'sine';
    this._padLfo.frequency.value = 0.105;
    const padLfoDepth = ctx.createGain();
    padLfoDepth.gain.value = 220;
    this._padLfo.connect(padLfoDepth);
    padLfoDepth.connect(this._padFilter.frequency);

    this._padVoices = [];
    const voicePans = [-0.58, 0.0, 0.58];

    for (let i = 0; i < 3; i++) {
      const freq = chord.pad[i];

      const oscSine = ctx.createOscillator();
      oscSine.type = 'sine';
      oscSine.frequency.value = freq;
      oscSine.detune.value = -4.2;

      const oscTri = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscTri.frequency.value = freq;
      oscTri.detune.value = 4.2;

      const sineGain = ctx.createGain();
      sineGain.gain.value = 0.24;
      const triGain = ctx.createGain();
      triGain.gain.value = 0.14;

      const panner = this._createPanner(voicePans[i]);

      oscSine.connect(sineGain);
      sineGain.connect(panner);
      oscTri.connect(triGain);
      triGain.connect(panner);
      panner.connect(this._padFilter);

      this._padVoices.push({ oscSine, oscTri });
      this._continuousSources.push(oscSine, oscTri);
      this._continuousNodes.push(oscSine, oscTri, sineGain, triGain, panner);
    }

    // 4th Floating Starlight Shimmer Voice (octave-up angel choir overtone into reverb)
    this._shimmerOsc = ctx.createOscillator();
    this._shimmerOsc.type = 'sine';
    this._shimmerOsc.frequency.value = chord.shimmer;

    this._shimmerOscOct = ctx.createOscillator();
    this._shimmerOscOct.type = 'sine';
    this._shimmerOscOct.frequency.value = chord.shimmer * 2;
    this._shimmerOscOct.detune.value = 3.5;

    const shimmerOctGain = ctx.createGain();
    shimmerOctGain.gain.value = 0.52;

    this._shimmerGain = ctx.createGain();
    this._shimmerGain.gain.value = 0.105;

    // Gentle slow starlight twinkle AM LFO
    this._shimmerLfo = ctx.createOscillator();
    this._shimmerLfo.type = 'sine';
    this._shimmerLfo.frequency.value = 0.16;
    const shimmerLfoDepth = ctx.createGain();
    shimmerLfoDepth.gain.value = 0.042;
    this._shimmerLfo.connect(shimmerLfoDepth);
    shimmerLfoDepth.connect(this._shimmerGain.gain);

    this._shimmerOsc.connect(this._shimmerGain);
    this._shimmerOscOct.connect(shimmerOctGain);
    shimmerOctGain.connect(this._shimmerGain);
    this._shimmerGain.connect(this._padFilter);

    this._padFilter.connect(padHp);
    padHp.connect(this._padGain);

    // Warm airy pad dry mix + lush wet starlight reverb cloud!
    const padDryGain = ctx.createGain();
    padDryGain.gain.value = 0.68;
    this._padGain.connect(padDryGain);
    padDryGain.connect(this._bedMasterGain);

    if (this._reverbSendGate) {
      const padRevGain = ctx.createGain();
      padRevGain.gain.value = 0.78;
      this._padGain.connect(padRevGain);
      padRevGain.connect(this._reverbSendGate);
      this._continuousNodes.push(padRevGain);
    }
    if (this._delaySendGate) {
      const padDelGain = ctx.createGain();
      padDelGain.gain.value = 0.16;
      this._padGain.connect(padDelGain);
      padDelGain.connect(this._delaySendGate);
      this._continuousNodes.push(padDelGain);
    }

    this._continuousSources.push(
      this._padLfo,
      this._shimmerOsc,
      this._shimmerOscOct,
      this._shimmerLfo
    );
    this._continuousNodes.push(
      this._padFilter,
      padHp,
      this._padGain,
      padDryGain,
      this._padLfo,
      padLfoDepth,
      this._shimmerOsc,
      this._shimmerOscOct,
      shimmerOctGain,
      this._shimmerGain,
      this._shimmerLfo,
      shimmerLfoDepth
    );
  }

  start() {
    if (this._disposed || this._running) return;
    this._running = true;
    const now = this.ctx.currentTime;

    for (let i = 0; i < this._continuousSources.length; i++) {
      try {
        this._continuousSources[i].start(now);
      } catch (_) {
        // Already started
      }
    }

    this._bedMasterGain.gain.cancelScheduledValues(now);
    this._bedMasterGain.gain.setValueAtTime(0.0001, now);
    this._bedMasterGain.gain.setTargetAtTime(1.0, now, 0.28);

    if (this._reverbSendGate) {
      this._reverbSendGate.gain.cancelScheduledValues(now);
      this._reverbSendGate.gain.setValueAtTime(0.0001, now);
      this._reverbSendGate.gain.setTargetAtTime(1.0, now, 0.28);
    }
    if (this._delaySendGate) {
      this._delaySendGate.gain.cancelScheduledValues(now);
      this._delaySendGate.gain.setValueAtTime(0.0001, now);
      this._delaySendGate.gain.setTargetAtTime(1.0, now, 0.28);
    }

    this._applyChordVoicing(now, 0.45, true);
    this._nextStepTime = now + 0.04;
  }

  setSequencerEnabled(enabled) {
    this._sequencerEnabled = Boolean(enabled);
    if (this._sequencerEnabled && this._running) {
      this._nextStepTime = this.ctx.currentTime + 0.06;
    }
  }

  /**
   * Smoothly scales both dry beds and wet synth FX sends (clean crossfade for FILE mode / pause).
   */
  setOutputMix(level, tau = 0.24) {
    if (this._disposed) return;
    const now = this.ctx.currentTime;
    const target = Math.max(0.0001, Math.min(1.0, Number.isFinite(level) ? level : 0));
    const safeTau = Math.max(0.015, tau);

    this._bedMasterGain.gain.cancelScheduledValues(now);
    this._bedMasterGain.gain.setTargetAtTime(target, now, safeTau);
    if (this._reverbSendGate) {
      this._reverbSendGate.gain.cancelScheduledValues(now);
      this._reverbSendGate.gain.setTargetAtTime(target, now, safeTau);
    }
    if (this._delaySendGate) {
      this._delaySendGate.gain.cancelScheduledValues(now);
      this._delaySendGate.gain.setTargetAtTime(target, now, safeTau);
    }
  }

  setForm(formId) {
    const safeId = Math.max(0, Math.min(FORM_COMPOSITIONS.length - 1, Math.floor(Number(formId) || 0)));
    this._formId = safeId;
    if (this._disposed) return;

    const now = this.ctx.currentTime;
    this._applyChordVoicing(now, 0.55, true);
  }

  _applyChordVoicing(time, glideTau = 0.65, breatheSub = true) {
    const comp = FORM_COMPOSITIONS[this._formId] || FORM_COMPOSITIONS[0];
    const chord = comp.chords[this._chordIndex % comp.chords.length];

    // Smooth voice-leading glide for cosmic sub root & warm octave whisper
    this._subOsc.frequency.setTargetAtTime(this._clampFreq(chord.bass), time, glideTau * 0.6);
    this._subWarmOsc.frequency.setTargetAtTime(this._clampFreq(chord.bass * 2), time, glideTau * 0.6);

    // Gentle tidal swell on chord change — breathes in softly, then exhales so it NEVER drones!
    if (breatheSub) {
      this._subBreathGain.gain.cancelScheduledValues(time);
      this._subBreathGain.gain.setTargetAtTime(comp.subPeak, time, 0.95);
      this._subBreathGain.gain.setTargetAtTime(comp.subFloor, time + 2.4, 1.45);
    }

    // Smooth voice-led glide across the 3 stereo choir pad voices
    for (let i = 0; i < this._padVoices.length; i++) {
      const f = this._clampFreq(chord.pad[i]);
      const voice = this._padVoices[i];
      voice.oscSine.frequency.setTargetAtTime(f, time, glideTau);
      voice.oscTri.frequency.setTargetAtTime(f, time, glideTau);
    }

    // Starlight octave shimmer voice
    const shimmerHz = this._clampFreq(chord.shimmer);
    this._shimmerOsc.frequency.setTargetAtTime(shimmerHz, time, glideTau * 1.1);
    this._shimmerOscOct.frequency.setTargetAtTime(this._clampFreq(shimmerHz * 2), time, glideTau * 1.1);

    this._padGain.gain.setTargetAtTime(comp.padGain, time, 0.45);
  }

  /**
   * Gentle cinematic sidechain breath on EMP gravitational wave so space opens up cleanly.
   */
  triggerSidechainDuck(depth = 0.62, recoverySec = 1.1) {
    if (this._disposed || !this._running) return;
    const now = this.ctx.currentTime;
    const floor = Math.max(0.22, Math.min(0.95, 1 - depth));
    this._duckGain.gain.cancelScheduledValues(now);
    this._duckGain.gain.setTargetAtTime(floor, now, 0.04);
    this._duckGain.gain.setTargetAtTime(1.0, now + 0.30, Math.max(0.25, recoverySec * 0.55));
  }

  update(dt, morphState) {
    if (this._disposed || !this._running || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const comp = FORM_COMPOSITIONS[this._formId] || FORM_COMPOSITIONS[0];
    const chaos = Math.max(0, Math.min(1, Number.isFinite(morphState?.chaos) ? morphState.chaos : 0));
    const overdrive = Math.max(0, Math.min(1, Number.isFinite(morphState?.overdrive) ? morphState.overdrive : 0));
    const empPulse = Math.max(0, Math.min(1, Number.isFinite(morphState?.empPulse) ? morphState.empPulse : 0));

    // Gently bloom pad filter brightness like starlight parting nebula dust during morphs
    const targetPadCutoff = this._clampFreq(
      comp.padCutoff + chaos * 1450 + overdrive * 420 + empPulse * 600
    );
    const targetPadQ = 0.85 + chaos * 1.45;
    this._padFilter.frequency.setTargetAtTime(targetPadCutoff, now, 0.14);
    this._padFilter.Q.setTargetAtTime(targetPadQ, now, 0.14);

    if (!this._sequencerEnabled) return;

    // Guard against tab-backgrounding catch-up bursts
    if (this._nextStepTime < now - 0.30) {
      this._nextStepTime = now + 0.04;
    }

    let safetyCap = 0;
    while (this._nextStepTime < now + LOOKAHEAD_SEC && safetyCap < 5) {
      this._scheduleStep(this._stepIndex, this._phraseStep, this._nextStepTime, comp, chaos, overdrive);
      this._nextStepTime += STEP_DURATION;
      this._stepIndex = (this._stepIndex + 1) & 15;
      this._phraseStep = (this._phraseStep + 1) & 127; // 8-bar (128 sixteenth-note) progression
      safetyCap++;
    }
  }

  _registerOneShot(primarySource, allNodes, sources = [primarySource]) {
    const voice = { sources, nodes: allNodes };
    this._activeOneShots.add(voice);

    primarySource.onended = () => {
      if (!this._activeOneShots.has(voice)) return;
      this._activeOneShots.delete(voice);
      for (let i = 0; i < voice.nodes.length; i++) {
        try {
          voice.nodes[i].disconnect();
        } catch (_) {
          // Already disconnected
        }
      }
    };
  }

  _scheduleStep(step, phraseStep, time, comp, chaos, overdrive) {
    // Advance chord every 2 bars (32 sixteenth notes) across the 8-bar harmonic journey
    if (phraseStep % 32 === 0) {
      this._chordIndex = (phraseStep >> 5) & 3;
      this._applyChordVoicing(time, 0.75, true);
    }

    const chord = comp.chords[this._chordIndex % comp.chords.length];
    const barInChord = (phraseStep >> 4) & 1; // 0 = first bar of chord, 1 = second bar of chord

    // 1) Airy Zero-Gravity Velvet Heartbeat (subtle, light, non-boomy)
    const hbVel = comp.heartbeatPattern[step];
    if (hbVel > 0.01) {
      this._triggerCosmicHeartbeat(time, hbVel * (0.92 + overdrive * 0.15), chord.bass);
    }

    // 2) Crystal Space Celesta / Glass Harp Arpeggiator (nimble, organic phrasing!)
    const baseArpVel = comp.arpMask[step];
    const shouldPlayArp =
      (baseArpVel > 0.01 && Math.random() < Math.min(0.98, comp.arpDensity + chaos * 0.15)) ||
      (chaos > 0.45 && (step % 2 === 1) && Math.random() < chaos * 0.35);

    if (shouldPlayArp) {
      const palette = chord.arp;
      // Flowing serpentine / orbital melodic contour (not mechanical repeating scales!)
      if (this._formId === 2) {
        // HYPERCUBE: crisp symmetrical geometric leaps
        this._arpCursor = (this._arpCursor + (barInChord === 0 ? 2 : 3)) % palette.length;
      } else if (this._formId === 3) {
        // HELIX: smooth double-helix rising & falling harp spiral
        this._arpCursor += this._arpDirection;
        if (this._arpCursor >= palette.length - 1) {
          this._arpCursor = palette.length - 1;
          this._arpDirection = -1;
        } else if (this._arpCursor <= 0) {
          this._arpCursor = 0;
          this._arpDirection = 1;
        }
      } else {
        // SINGULARITY / STARGATE / SERAPHIM: expressive orbital arcs with graceful interval skips
        const leap = (step === 0 || step === 8) ? 2 : 1;
        this._arpCursor += leap * this._arpDirection;
        if (this._arpCursor >= palette.length) {
          this._arpCursor = Math.max(0, palette.length - 2);
          this._arpDirection = -1;
        } else if (this._arpCursor < 0) {
          this._arpCursor = Math.min(palette.length - 1, 1);
          this._arpDirection = 1;
        }
      }

      let noteHz = palette[this._arpCursor];
      // Occasional luminous octave lift on peak phrases
      if (barInChord === 1 && step >= 10 && noteHz < 950 && Math.random() < 0.38) {
        noteHz *= 2;
      }

      // Organic micro-timing rubato (±9ms) & breathing velocity swell
      const rubato = (Math.random() - 0.5) * 0.018;
      const dynWave = 0.76 + 0.24 * Math.sin(phraseStep * 0.22);
      const velocity = Math.max(0.28, Math.min(1.0, (baseArpVel || 0.62) * dynWave));
      const pan = Math.sin(this._arpCursor * 0.9 + phraseStep * 0.17) * 0.74;

      this._triggerGlassCelesta(
        Math.max(this.ctx.currentTime + 0.005, time + rubato),
        noteHz,
        velocity,
        pan,
        comp.arpDecay,
        chaos
      );
    }

    // 3) Floating Singing Cosmic Lead Motif (sparse, poignant high starlight melody)
    if (step === comp.leadStep) {
      const leadPair = chord.lead;
      const leadHz = leadPair[barInChord % leadPair.length];
      // Play gently on bar 0 of each chord, and softly answer on bar 1 ~65% of the time
      if (barInChord === 0 || Math.random() < 0.68) {
        const leadPan = barInChord === 0 ? -0.34 : 0.34;
        const leadDur = barInChord === 0 ? 2.55 : 2.15;
        this._triggerStarlightLead(time + 0.02, leadHz, leadPan, leadDur, 0.85 + overdrive * 0.15);
      }
    }

    // 4) Whisper-Delicate Stardust Crystal Droplets (airy orbital sparkle)
    if (comp.dropletSteps.includes(step) && Math.random() < (0.58 + chaos * 0.3)) {
      const topNote = chord.arp[chord.arp.length - 1];
      const dropletHz = topNote * (Math.random() < 0.5 ? 2 : 3);
      const pan = (Math.random() * 2 - 1) * 0.82;
      this._triggerStardustDroplet(time + 0.008, dropletHz, pan, 0.65 + chaos * 0.3);
    }
  }

  /**
   * Soft, airy zero-gravity heartbeat pulse (velvet sine, never heavy or industrial).
   */
  _triggerCosmicHeartbeat(startTime, velocity, rootHz) {
    const ctx = this.ctx;
    const nodes = [];
    const targetHz = Math.max(42, Math.min(82, rootHz));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(targetHz * 1.42, startTime);
    osc.frequency.exponentialRampToValueAtTime(targetHz, startTime + 0.085);

    const env = ctx.createGain();
    const peak = 0.135 * velocity;
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.012); // Soft velvet attack
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);

    osc.connect(env);
    env.connect(this.synthBus);
    nodes.push(osc, env);

    osc.start(startTime);
    osc.stop(startTime + 0.31);
    this._registerOneShot(osc, nodes, [osc]);
  }

  /**
   * Translucent Crystal Space Celesta / Glass Harp bell voice.
   * Pure singing fundamental + glassy harmonic overtone shimmer echoing in stereo space.
   */
  _triggerGlassCelesta(startTime, freq, velocity, pan, decaySec, chaos) {
    const ctx = this.ctx;
    const nodes = [];
    const safeFreq = this._clampFreq(freq);

    // Pure singing crystal fundamental
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(safeFreq, startTime);

    // Delicate bell harmonic modulator (2.0x pure octave or 3.0x twelfth — always sweet & musical!)
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(this._clampFreq(safeFreq * 2.0), startTime);

    const modGain = ctx.createGain();
    const shimmerIndex = safeFreq * (0.34 + velocity * 0.28 + chaos * 0.26);
    modGain.gain.setValueAtTime(shimmerIndex, startTime);
    modGain.gain.exponentialRampToValueAtTime(0.4, startTime + Math.min(0.085, decaySec * 0.18));

    // Delicate crystalline 3rd harmonic halo (glass harp sparkle in 1.5kHz-4.5kHz range)
    const halo = ctx.createOscillator();
    halo.type = 'sine';
    halo.frequency.setValueAtTime(this._clampFreq(safeFreq * 3.0), startTime);

    const haloEnv = ctx.createGain();
    haloEnv.gain.setValueAtTime(0.0001, startTime);
    haloEnv.gain.linearRampToValueAtTime(0.052 * velocity, startTime + 0.007);
    haloEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec * 0.44);

    const env = ctx.createGain();
    const peak = 0.122 * velocity;
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.008); // Soft mallet bloom, zero harsh click
    env.gain.exponentialRampToValueAtTime(peak * 0.34, startTime + decaySec * 0.36);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

    const panner = this._createPanner(pan);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    carrier.connect(env);
    env.connect(panner);
    halo.connect(haloEnv);
    haloEnv.connect(panner);

    // Subtle dry presence + lush stereo ping-pong delay & cathedral reverb
    const dryTap = ctx.createGain();
    dryTap.gain.value = 0.72;
    panner.connect(dryTap);
    dryTap.connect(this.synthBus);

    nodes.push(carrier, mod, modGain, halo, haloEnv, env, panner, dryTap);

    if (this._delaySendGate) {
      const delTap = ctx.createGain();
      delTap.gain.value = 0.56;
      panner.connect(delTap);
      delTap.connect(this._delaySendGate);
      nodes.push(delTap);
    }
    if (this._reverbSendGate) {
      const revTap = ctx.createGain();
      revTap.gain.value = 0.62;
      panner.connect(revTap);
      revTap.connect(this._reverbSendGate);
      nodes.push(revTap);
    }

    const stopAt = startTime + decaySec + 0.05;
    carrier.start(startTime);
    mod.start(startTime);
    halo.start(startTime);
    carrier.stop(stopAt);
    mod.stop(stopAt);
    halo.stop(startTime + decaySec * 0.42 + 0.03);

    this._registerOneShot(carrier, nodes, [carrier, mod, halo]);
  }

  /**
   * Floating lyrical cosmic lead note — singing flute/starlight sine with slow expressive vibrato.
   */
  _triggerStarlightLead(startTime, freq, pan, durationSec, velocity) {
    const ctx = this.ctx;
    const nodes = [];
    const safeFreq = this._clampFreq(freq);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq, startTime);

    // Subtle breathy triangle overtone a fifth/octave gently low-passed
    const warm = ctx.createOscillator();
    warm.type = 'triangle';
    warm.frequency.setValueAtTime(this._clampFreq(safeFreq * 2.0), startTime);

    const warmGain = ctx.createGain();
    warmGain.gain.value = 0.28;

    // Gentle singing vibrato fading in after initial attack
    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(4.6, startTime);

    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0.0001, startTime);
    vibDepth.gain.linearRampToValueAtTime(safeFreq * 0.0045, startTime + 0.85);
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(this._clampFreq(2400), startTime);

    const env = ctx.createGain();
    const peak = 0.082 * velocity;
    const attack = Math.min(0.55, durationSec * 0.25);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(peak * 0.45, startTime + durationSec * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const panner = this._createPanner(pan);

    osc.connect(lp);
    warm.connect(warmGain);
    warmGain.connect(lp);
    lp.connect(env);
    env.connect(panner);

    const dryTap = ctx.createGain();
    dryTap.gain.value = 0.45;
    panner.connect(dryTap);
    dryTap.connect(this.synthBus);

    nodes.push(osc, warm, warmGain, vib, vibDepth, lp, env, panner, dryTap);

    if (this._reverbSendGate) {
      const revTap = ctx.createGain();
      revTap.gain.value = 0.85;
      panner.connect(revTap);
      revTap.connect(this._reverbSendGate);
      nodes.push(revTap);
    }
    if (this._delaySendGate) {
      const delTap = ctx.createGain();
      delTap.gain.value = 0.36;
      panner.connect(delTap);
      delTap.connect(this._delaySendGate);
      nodes.push(delTap);
    }

    const stopAt = startTime + durationSec + 0.06;
    osc.start(startTime);
    warm.start(startTime);
    vib.start(startTime);
    osc.stop(stopAt);
    warm.stop(stopAt);
    vib.stop(stopAt);

    this._registerOneShot(osc, nodes, [osc, warm, vib]);
  }

  /**
   * Whisper-delicate orbital stardust glass droplet.
   */
  _triggerStardustDroplet(startTime, freq, pan, velocity) {
    const ctx = this.ctx;
    const nodes = [];
    const safeFreq = this._clampFreq(Math.min(7400, freq));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq, startTime);

    const env = ctx.createGain();
    const peak = 0.056 * velocity;
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

    const panner = this._createPanner(pan);

    osc.connect(env);
    env.connect(panner);
    panner.connect(this.synthBus);
    nodes.push(osc, env, panner);

    if (this._delaySendGate) {
      const delTap = ctx.createGain();
      delTap.gain.value = 0.45;
      panner.connect(delTap);
      delTap.connect(this._delaySendGate);
      nodes.push(delTap);
    }
    if (this._reverbSendGate) {
      const revTap = ctx.createGain();
      revTap.gain.value = 0.55;
      panner.connect(revTap);
      revTap.connect(this._reverbSendGate);
      nodes.push(revTap);
    }

    osc.start(startTime);
    osc.stop(startTime + 0.17);
    this._registerOneShot(osc, nodes, [osc]);
  }

  dispose() {
    this._disposed = true;
    this._running = false;
    this._sequencerEnabled = false;

    for (let i = 0; i < this._continuousSources.length; i++) {
      try {
        this._continuousSources[i].stop();
      } catch (_) {
        // Already stopped
      }
    }
    for (let i = 0; i < this._continuousNodes.length; i++) {
      try {
        this._continuousNodes[i].disconnect();
      } catch (_) {
        // Already disconnected
      }
    }
    this._continuousSources.length = 0;
    this._continuousNodes.length = 0;

    for (const voice of this._activeOneShots) {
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
    this._activeOneShots.clear();
  }
}
