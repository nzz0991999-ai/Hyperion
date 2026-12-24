// Master Web Audio DSP Engine, Real-Time FFT/Onset Analyzer & File Streamer
// for HYPERION // QUANTUM NANITE CORE.
// Signal Chain:
//   [synthBus + foleyBus] -> Soft Tanh WaveShaper -> ┐
//   [reverbSend] -> 3.2s Stereo Cathedral Convolver -> ├──> Master DynamicsCompressor -> Analyser -> MasterGain -> Out
//   [delaySend]  -> Stereo Ping-Pong LP Delay (0.28/0.42s) -> ┤
//   [fileBus]    -> (clean direct path) ──────────────┘

import { FORMS } from '../contracts.js';
import { SciFiFoley } from './scifiFoley.js';
import { AdaptiveSynth } from './adaptiveSynth.js';

const DEFAULT_TRACK_NAME = 'HYPERION // COSMIC DSP';
const FORM_FALLBACK_FREQS = [58.3, 146.8, 293.7, 110.0, 440.0];

export class AudioEngine {
  constructor() {
    this._ctx = null;
    this._initPromise = null;
    this._initialized = false;
    this._disposed = false;

    // Public playback & mixer state
    this._muted = false;
    this._volume = 0.82;
    this._currentForm = 0;
    this._mode = 'SYNTH'; // 'SYNTH' | 'FILE'
    this._trackName = DEFAULT_TRACK_NAME;
    this._isPlaying = false;

    // Master DSP nodes
    this._synthBus = null;
    this._foleyBus = null;
    this._fileBus = null;
    this._preSumBus = null;
    this._saturationShaper = null;
    this._reverbSend = null;
    this._delaySend = null;
    this._convolver = null;
    this._compressor = null;
    this._analyser = null;
    this._masterGain = null;
    this._dspNodes = [];

    // Sub-engines
    this._foley = null;
    this._synth = null;

    // External audio file playback state (MediaElement primary + AudioBuffer fallback)
    this._mediaEl = null;
    this._mediaSource = null;
    this._objectUrl = null;
    this._fallbackBuffer = null;
    this._fallbackSource = null;
    this._fallbackStartCtxTime = 0;
    this._fallbackOffset = 0;
    this._usingBufferFallback = false;

    // Real-time FFT / Waveform & Onset Analysis buffers (zero per-frame allocations)
    this._rawSpectrum = new Uint8Array(512);
    this._rawWaveform = new Float32Array(1024);
    this._smoothBass = 0;
    this._smoothMid = 0;
    this._smoothTreble = 0;
    this._smoothEnergy = 0;
    this._rollingOnsetAvg = 0.12;
    this._prevTransient = 0;
    this._beatPulse = 0;
    this._onsetCooldown = 0;
    this._smoothPeakFreq = 58.3;

    // Silent-mode organic procedural fallback state
    this._fallbackTime = 0;
    this._fallbackBeatAccum = 0;
    this._silentPulseBoost = 0;
    this._silentEmpBoost = 0;

    // Multi-Wave Radial Pulse Reactivity (v3.1) — 3-slot concurrent wave queue + vocal cadence state
    this._pulseIntensity = 1.0;       // user-tunable visual pulse gain (0.4..1.8, default 1.0)
    this._bassFlash = 0.0;            // fast-attack smooth-decay core burst + UI BASS LED
    this._voiceStage1 = 0.0;          // 2-stage syllable-rejecting vocal cadence envelope
    this._voiceGlow = 0.0;            // smooth J.A.R.V.I.S. speech glow 0..1
    this._voiceActive = 0.0;          // 0..1 indicator for UI VOICE LED
    this._voicePrev = 0.0;
    this._voiceCooldown = 0.0;
    this._testVoiceBurst = 0.0;       // manual "模拟脉冲测试" vocal glow burst
    this._testPulseSeq = 0;
    this._pulseSlots = [
      { active: false, radius: 0, strength: 0, baseStrength: 0, type: 0, age: 1, duration: 0.95, maxRadius: 7.2 },
      { active: false, radius: 0, strength: 0, baseStrength: 0, type: 0, age: 1, duration: 0.95, maxRadius: 7.2 },
      { active: false, radius: 0, strength: 0, baseStrength: 0, type: 0, age: 1, duration: 0.95, maxRadius: 7.2 }
    ];

    // Live External Audio Input (Microphone / Loopback / Audio Interface) state
    // Zero-echo: routed strictly to dedicated AnalyserNode, NEVER connected to speakers!
    this._liveInputMode = false;
    this._liveStream = null;
    this._liveSource = null;
    this._liveAnalyser = null;
    this._liveDeviceId = '';
    this._liveDeviceLabel = '';
    this._liveInputError = '';
    this._liveInputGain = 1.0;        // input gain & trigger sensitivity (0.4..2.4)
    this._livePresence = 0.0;         // 0 = gentle cosmic breathing, 1 = full live audio reactivity
    this._liveSilenceHold = 0.0;      // phrase hold before fading back to quiet cosmic idle
    this._liveAgcRms = 0.09;          // slow soft-AGC envelope preventing music+voice saturation
    this._livePrevBass = 0.0;
    this._liveBassFluxAvg = 0.08;
    this._liveBeatCooldown = 0.0;
    this._liveSignalLevel = 0.0;      // 0..1 smoothed input meter for hover UI
    this._liveStage1Bass = 0.0;
    this._liveStage1Mid = 0.0;
    this._liveStage1Treble = 0.0;
    this._liveFallbackScratch = {
      bass: 0,
      mid: 0,
      treble: 0,
      energy: 0,
      beatPulse: 0,
      peakFreq: 58.3,
      waveform: new Float32Array(128),
      spectrum: new Uint8Array(128)
    };
  }

  /**
   * Creates or resumes AudioContext, constructs the full master DSP chain, and fades in over 0.8s.
   * Safe to call multiple times or concurrently.
   */
  async init() {
    if (this._disposed) return false;
    if (this._initPromise) return this._initPromise;

    this._initPromise = this._initInternal();
    try {
      return await this._initPromise;
    } finally {
      this._initPromise = null;
    }
  }

  async _initInternal() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this._ctx) {
      this._ctx = new AudioCtx({ latencyHint: 'interactive' });
      this._buildMasterDspGraph();

      const buses = {
        synthBus: this._synthBus,
        foleyBus: this._foleyBus,
        reverbSend: this._reverbSend,
        delaySend: this._delaySend
      };

      this._foley = new SciFiFoley(this._ctx, buses);
      this._synth = new AdaptiveSynth(this._ctx, buses);
      this._synth.setForm(this._currentForm);
      this._synth.start();
      this._initialized = true;
    }

    if (this._ctx.state === 'suspended') {
      try {
        await this._ctx.resume();
      } catch (_) {
        // Browser may still block resume if called outside a user gesture
      }
    }

    if (this._ctx.state === 'running') {
      this._isPlaying = true;
      const now = this._ctx.currentTime;
      const targetMaster = this._muted ? 0.0001 : this._computeVolumeGain(this._volume);

      // Smooth 0.8s cinematic fade-in on startup
      this._masterGain.gain.cancelScheduledValues(now);
      this._masterGain.gain.setValueAtTime(Math.max(0.0001, this._masterGain.gain.value), now);
      this._masterGain.gain.linearRampToValueAtTime(targetMaster, now + 0.8);

      if (this._mode === 'SYNTH' && this._synth) {
        this._synth.setSequencerEnabled(true);
        this._synth.setOutputMix(1.0, 0.25);
        this._synthBus.gain.setTargetAtTime(1.0, now, 0.2);
      }
      return true;
    }

    return false;
  }

  _buildMasterDspGraph() {
    const ctx = this._ctx;

    // ------------------------------------------------------------------
    // 1) Input Summing Buses (synthBus, foleyBus, fileBus)
    // ------------------------------------------------------------------
    this._synthBus = ctx.createGain();
    this._synthBus.gain.value = 1.0;

    this._foleyBus = ctx.createGain();
    this._foleyBus.gain.value = 1.0;

    this._fileBus = ctx.createGain();
    this._fileBus.gain.value = 0.0001;

    this._preSumBus = ctx.createGain();
    this._preSumBus.gain.value = 0.78;

    this._synthBus.connect(this._preSumBus);
    this._foleyBus.connect(this._preSumBus);

    // ------------------------------------------------------------------
    // 2) Ultra-Clean Analog Gloss WaveShaper (Subtle Soft Tanh)
    // ------------------------------------------------------------------
    this._saturationShaper = ctx.createWaveShaper();
    this._saturationShaper.curve = this._createWarmTanhCurve(1.18, 2049);
    this._saturationShaper.oversample = '2x';

    const dryBusGain = ctx.createGain();
    dryBusGain.gain.value = 0.94;

    this._preSumBus.connect(this._saturationShaper);
    this._saturationShaper.connect(dryBusGain);

    // ------------------------------------------------------------------
    // 3) Parallel Algorithmic Stereo Cosmic Cathedral Reverb (3.4s Silky Space)
    // ------------------------------------------------------------------
    this._reverbSend = ctx.createGain();
    this._reverbSend.gain.value = 1.0;

    // Gentle global cosmic halo tap from preSumBus
    const globalRoomTap = ctx.createGain();
    globalRoomTap.gain.value = 0.10;
    this._preSumBus.connect(globalRoomTap);
    globalRoomTap.connect(this._reverbSend);

    const reverbPreHp = ctx.createBiquadFilter();
    reverbPreHp.type = 'highpass';
    reverbPreHp.frequency.value = 140;

    const reverbPreLp = ctx.createBiquadFilter();
    reverbPreLp.type = 'lowpass';
    reverbPreLp.frequency.value = Math.min(7200, ctx.sampleRate * 0.42);

    this._convolver = ctx.createConvolver();
    this._convolver.normalize = false; // We RMS-normalize procedurally for exact balance
    this._convolver.buffer = this._createSciFiHallImpulse(3.4);

    const reverbWetGain = ctx.createGain();
    reverbWetGain.gain.value = 0.58;

    this._reverbSend.connect(reverbPreHp);
    reverbPreHp.connect(reverbPreLp);
    reverbPreLp.connect(this._convolver);
    this._convolver.connect(reverbWetGain);

    // ------------------------------------------------------------------
    // 4) Parallel Stereo Ping-Pong Filtered Delay (88 BPM 2:3 Cosmic Echo)
    // ------------------------------------------------------------------
    this._delaySend = ctx.createGain();
    this._delaySend.gain.value = 1.0;

    const delayPreHp = ctx.createBiquadFilter();
    delayPreHp.type = 'highpass';
    delayPreHp.frequency.value = 210;

    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.341; // 8th note at 88 BPM

    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.511; // Dotted 8th note at 88 BPM (golden 2:3 stereo bounce)

    const delayLpL = ctx.createBiquadFilter();
    delayLpL.type = 'lowpass';
    delayLpL.frequency.value = 3200;
    delayLpL.Q.value = 0.65;

    const delayLpR = ctx.createBiquadFilter();
    delayLpR.type = 'lowpass';
    delayLpR.frequency.value = 3200;
    delayLpR.Q.value = 0.65;

    const fbLtoR = ctx.createGain();
    fbLtoR.gain.value = 0.38;

    const fbRtoL = ctx.createGain();
    fbRtoL.gain.value = 0.38;

    const delayMerger = ctx.createChannelMerger(2);
    const delayWetGain = ctx.createGain();
    delayWetGain.gain.value = 0.30;

    this._delaySend.connect(delayPreHp);
    delayPreHp.connect(delayL);

    // Ping-pong cross-feedback loop: L -> LP -> R -> LP -> L
    delayL.connect(delayLpL);
    delayLpL.connect(delayMerger, 0, 0);
    delayLpL.connect(fbLtoR);
    fbLtoR.connect(delayR);

    delayR.connect(delayLpR);
    delayLpR.connect(delayMerger, 0, 1);
    delayLpR.connect(fbRtoL);
    fbRtoL.connect(delayL);

    delayMerger.connect(delayWetGain);

    // ------------------------------------------------------------------
    // 5) Master Summing -> DynamicsCompressor -> Analyser -> MasterGain
    // ------------------------------------------------------------------
    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.value = -14;
    this._compressor.knee.value = 18;
    this._compressor.ratio.value = 4.5;
    this._compressor.attack.value = 0.005;
    this._compressor.release.value = 0.16;

    dryBusGain.connect(this._compressor);
    reverbWetGain.connect(this._compressor);
    delayWetGain.connect(this._compressor);
    this._fileBus.connect(this._compressor);

    this._analyser = ctx.createAnalyser();
    this._analyser.fftSize = 512;
    this._analyser.smoothingTimeConstant = 0.78;
    this._analyser.minDecibels = -88;
    this._analyser.maxDecibels = -10;

    // Transparent brickwall safety ceiling limiter (linear up to +/-0.76, asymptotic <= 0.94 -> ZERO clipping ever)
    this._safetyLimiter = ctx.createWaveShaper();
    this._safetyLimiter.curve = this._createSafetyLimiterCurve(0.76, 0.94, 4097);
    this._safetyLimiter.oversample = '2x';

    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = 0.0001; // Fades smoothly in during init()

    this._compressor.connect(this._safetyLimiter);
    this._safetyLimiter.connect(this._analyser);
    this._analyser.connect(this._masterGain);
    this._masterGain.connect(ctx.destination);

    this._dspNodes.push(
      this._synthBus,
      this._foleyBus,
      this._fileBus,
      this._preSumBus,
      this._saturationShaper,
      dryBusGain,
      this._reverbSend,
      globalRoomTap,
      reverbPreHp,
      reverbPreLp,
      this._convolver,
      reverbWetGain,
      this._delaySend,
      delayPreHp,
      delayL,
      delayR,
      delayLpL,
      delayLpR,
      fbLtoR,
      fbRtoL,
      delayMerger,
      delayWetGain,
      this._compressor,
      this._safetyLimiter,
      this._analyser,
      this._masterGain
    );
  }

  _createSafetyLimiterCurve(knee = 0.76, ceiling = 0.94, samples = 4097) {
    const curve = new Float32Array(samples);
    const headroom = Math.max(0.02, ceiling - knee);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      const ax = Math.abs(x);
      if (ax <= knee) {
        curve[i] = x;
      } else {
        const excess = (ax - knee) / headroom;
        curve[i] = Math.sign(x) * (knee + headroom * Math.tanh(excess));
      }
    }
    return curve;
  }

  _createWarmTanhCurve(drive = 1.45, samples = 2049) {
    const curve = new Float32Array(samples);
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  /**
   * Procedurally generates a silky 3.4s stereo cosmic cathedral impulse response:
   * smooth 55ms starlight pre-delay bloom + stereo-decorrelated silk tail + gentle asymmetric
   * early reflections + progressive warm high-end shimmer rolloff (zero hiss or low-end mud).
   */
  _createSciFiHallImpulse(durationSec = 3.4) {
    const ctx = this._ctx;
    const sr = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sr * durationSec));
    const ir = ctx.createBuffer(2, length, sr);

    const earlyL = [
      [0.018, 0.26], [0.034, -0.22], [0.053, 0.19],
      [0.074, -0.15], [0.095, 0.13], [0.118, -0.10]
    ];
    const earlyR = [
      [0.022, -0.25], [0.039, 0.21], [0.059, -0.18],
      [0.081, 0.14], [0.103, -0.12], [0.126, 0.09]
    ];
    const earlySets = [earlyL, earlyR];

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);

      // Cascaded 2-pole silky lowpass damping + clean 110Hz highpass guard
      let lp1 = 0;
      let lp2 = 0;
      let hpState = 0;
      let prevIn = 0;
      const hpCoeff = Math.exp((-2 * Math.PI * 110) / sr);
      let energySum = 0;

      for (let i = 0; i < length; i++) {
        const t = i / sr;
        const u = i / length;

        // Smooth 55ms zero-gravity bloom so direct glass notes stay pristine
        const attackEnv = t < 0.055 ? Math.pow(t / 0.055, 1.7) : 1.0;
        const tailFade = u > 0.86 ? Math.cos(((u - 0.86) / 0.14) * Math.PI * 0.5) : 1.0;
        const decayEnv =
          (0.48 * Math.exp(-t / 0.65) + 0.52 * Math.exp(-t / 1.38)) * attackEnv * tailFade;

        const white = Math.random() * 2 - 1;
        const sample = white * decayEnv;

        // Silky high-end shimmer without hiss: 6600Hz early -> 1050Hz velvety cosmic tail
        const cutoffHz = 1050 + 5550 * Math.exp(-t * 1.25);
        const alpha = 1 - Math.exp((-2 * Math.PI * Math.min(cutoffHz, sr * 0.42)) / sr);
        lp1 += alpha * (sample - lp1);
        lp2 += alpha * (lp1 - lp2);

        const hpOut = hpCoeff * (hpState + lp2 - prevIn);
        prevIn = lp2;
        hpState = hpOut;

        data[i] = hpOut;
        energySum += hpOut * hpOut;
      }

      // Stamp silk-smoothed early reflections
      const taps = earlySets[ch];
      for (let k = 0; k < taps.length; k++) {
        const idx = Math.floor(taps[k][0] * sr);
        const amp = taps[k][1] * 0.28;
        if (idx > 2 && idx < length - 3) {
          data[idx - 1] += amp * 0.25;
          data[idx] += amp * 0.50;
          data[idx + 1] += amp * 0.25;
        }
      }

      // Equal-power total-energy normalization (exact unity convolution gain across all sample rates!)
      const totalEnergy = Math.sqrt(energySum) || 1;
      const normGain = 1.15 / totalEnergy;
      for (let i = 0; i < length; i++) {
        data[i] = Math.max(-1, Math.min(1, data[i] * normGain));
      }
    }

    return ir;
  }

  _computeVolumeGain(v) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.8));
    // Perceptually natural taper while preserving crisp unity at 1.0
    return Math.pow(clamped, 1.35);
  }

  _isAudioActive() {
    return Boolean(
      this._ctx &&
      this._ctx.state === 'running' &&
      !this._muted &&
      this._isPlaying
    );
  }

  setMuted(muted) {
    this._muted = Boolean(muted);
    if (!this._ctx || !this._masterGain) return;

    const now = this._ctx.currentTime;
    const target = this._muted ? 0.0001 : this._computeVolumeGain(this._volume);
    this._masterGain.gain.cancelScheduledValues(now);
    this._masterGain.gain.setTargetAtTime(target, now, 0.025);
  }

  isMuted() {
    return this._muted;
  }

  setVolume(v) {
    this._volume = Math.max(0, Math.min(1, Number.isFinite(v) ? v : this._volume));
    if (!this._ctx || !this._masterGain || this._muted) return;

    const now = this._ctx.currentTime;
    const target = this._computeVolumeGain(this._volume);
    this._masterGain.gain.cancelScheduledValues(now);
    this._masterGain.gain.setTargetAtTime(target, now, 0.03);
  }

  setForm(formId) {
    const safeId = Math.max(0, Math.min(FORMS.length - 1, Math.floor(Number(formId) || 0)));
    this._currentForm = safeId;
    if (this._synth) {
      this._synth.setForm(safeId);
    }
  }

  triggerMorphFoley(fromId, toId) {
    this._silentPulseBoost = Math.max(this._silentPulseBoost, 0.72);
    if (!this._ctx || !this._foley || this._muted) return;
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().then(() => {
        if (!this._disposed && !this._muted && this._foley) {
          this._foley.playMorphSequence(fromId, toId);
        }
      }).catch(() => {});
      return;
    }
    this._foley.playMorphSequence(fromId, toId);
  }

  triggerEmpBlast() {
    this._silentEmpBoost = 1.0;
    this._silentPulseBoost = 1.0;
    if (!this._ctx || !this._foley || this._muted) return;
    const fire = () => {
      if (this._disposed || this._muted || !this._foley) return;
      this._foley.playEmpBlast();
      if (this._synth && this._mode === 'SYNTH') {
        this._synth.triggerSidechainDuck(0.76, 1.0);
      }
    };
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().then(fire).catch(() => {});
      return;
    }
    fire();
  }

  triggerUiTick(pitchFactor = 1.0) {
    if (!this._ctx || !this._foley || this._muted) return;
    if (this._ctx.state !== 'running') return;
    this._foley.playUiTick(pitchFactor);
  }

  _formatTrackName(file) {
    const raw = (file && typeof file.name === 'string' && file.name.trim())
      ? file.name.trim()
      : 'EXTERNAL AUDIO STREAM';
    const noExt = raw.replace(/\.[^/.]+$/, '');
    const cleaned = noExt.replace(/[_-]+/g, ' ').trim();
    const upper = (cleaned || raw).toUpperCase();
    return upper.length > 36 ? `${upper.slice(0, 33)}...` : upper;
  }

  _stopBufferFallback(savePosition = false) {
    if (this._fallbackSource) {
      if (savePosition && this._ctx && this._fallbackBuffer && this._fallbackBuffer.duration > 0) {
        const elapsed = this._ctx.currentTime - this._fallbackStartCtxTime;
        this._fallbackOffset = (this._fallbackOffset + Math.max(0, elapsed)) % this._fallbackBuffer.duration;
      }
      try {
        this._fallbackSource.onended = null;
        this._fallbackSource.stop();
        this._fallbackSource.disconnect();
      } catch (_) {
        // Already stopped
      }
      this._fallbackSource = null;
    }
  }

  _startBufferFallback(offsetSec = 0) {
    if (!this._ctx || !this._fallbackBuffer || !this._fileBus) return false;
    this._stopBufferFallback(false);

    const src = this._ctx.createBufferSource();
    src.buffer = this._fallbackBuffer;
    src.loop = true;
    src.connect(this._fileBus);

    const safeOffset = this._fallbackBuffer.duration > 0
      ? offsetSec % this._fallbackBuffer.duration
      : 0;
    src.start(0, safeOffset);

    this._fallbackSource = src;
    this._fallbackOffset = safeOffset;
    this._fallbackStartCtxTime = this._ctx.currentTime;
    return true;
  }

  _ensureMediaElement() {
    if (this._mediaEl) return this._mediaEl;
    const el = document.createElement('audio');
    el.loop = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.volume = 1.0;

    this._mediaEl = el;
    this._mediaSource = this._ctx.createMediaElementSource(el);
    this._mediaSource.connect(this._fileBus);
    return el;
  }

  /**
   * Loads & plays a dropped local MP3 / WAV / OGG / FLAC audio file through fileBus -> Analyser -> Master Bus,
   * crossfading out the generative synth while keeping SciFiFoley active on top.
   */
  async loadAudioFile(file) {
    if (!file || this._disposed) return false;

    // Ensure AudioContext and DSP graph are initialized
    await this.init();
    if (!this._ctx) return false;

    if (this._ctx.state === 'suspended') {
      try {
        await this._ctx.resume();
      } catch (_) {
        // Continue gracefully
      }
    }

    // If user previously entered silent/muted state, unmute cleanly when they explicitly inject a track
    if (this._muted) {
      this.setMuted(false);
    }

    // Release previous external audio resources cleanly
    this._stopBufferFallback(false);
    this._fallbackBuffer = null;
    this._usingBufferFallback = false;
    if (this._mediaEl) {
      this._mediaEl.pause();
    }
    if (this._objectUrl) {
      URL.revokeObjectURL(this._objectUrl);
      this._objectUrl = null;
    }

    const trackName = this._formatTrackName(file);
    let loaded = false;

    // Primary Path: <audio> MediaElementAudioSourceNode (instant streaming for large MP3/FLAC/OGG)
    try {
      const el = this._ensureMediaElement();
      const url = URL.createObjectURL(file);
      this._objectUrl = url;
      el.src = url;
      el.currentTime = 0;
      await el.play();
      loaded = true;
    } catch (_) {
      // Fallback Path: decodeAudioData into AudioBufferSourceNode
      if (this._mediaEl) {
        this._mediaEl.pause();
        this._mediaEl.removeAttribute('src');
        this._mediaEl.load();
      }
      if (this._objectUrl) {
        URL.revokeObjectURL(this._objectUrl);
        this._objectUrl = null;
      }

      try {
        const arrayBuf = await file.arrayBuffer();
        const decoded = await this._ctx.decodeAudioData(arrayBuf.slice(0));
        this._fallbackBuffer = decoded;
        this._fallbackOffset = 0;
        this._usingBufferFallback = true;
        loaded = this._startBufferFallback(0);
      } catch (_) {
        loaded = false;
      }
    }

    if (!loaded) {
      return false;
    }

    // Smooth crossfade: Generative Synth out, External File in (foleyBus remains untouched at 1.0!)
    const now = this._ctx.currentTime;
    this._mode = 'FILE';
    this._trackName = trackName;
    this._isPlaying = true;

    this._synthBus.gain.cancelScheduledValues(now);
    this._synthBus.gain.setTargetAtTime(0.0001, now, 0.22);
    if (this._synth) {
      this._synth.setOutputMix(0.0001, 0.22);
      this._synth.setSequencerEnabled(false);
    }

    this._fileBus.gain.cancelScheduledValues(now);
    this._fileBus.gain.setTargetAtTime(1.0, now, 0.22);

    return {
      mode: this._mode,
      trackName: this._trackName
    };
  }

  /**
   * Crossfades cleanly out of external file playback and returns to procedural AdaptiveSynth.
   */
  switchToSynthMode() {
    this._mode = 'SYNTH';
    this._trackName = DEFAULT_TRACK_NAME;

    if (this._mediaEl) {
      try {
        this._mediaEl.pause();
      } catch (_) {
        // Ignore
      }
    }
    this._stopBufferFallback(false);

    if (!this._ctx || !this._initialized) return;

    const now = this._ctx.currentTime;
    this._isPlaying = true;

    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }

    this._fileBus.gain.cancelScheduledValues(now);
    this._fileBus.gain.setTargetAtTime(0.0001, now, 0.20);

    this._synthBus.gain.cancelScheduledValues(now);
    this._synthBus.gain.setTargetAtTime(1.0, now, 0.24);

    if (this._synth) {
      this._synth.setOutputMix(1.0, 0.24);
      this._synth.setSequencerEnabled(true);
    }
  }

  /**
   * Toggles play/pause cleanly for whichever mode is active (FILE or SYNTH).
   */
  togglePlayback() {
    if (this._disposed) return false;

    if (!this._ctx) {
      this.init();
      return true;
    }

    const now = this._ctx.currentTime;

    if (this._mode === 'FILE') {
      if (this._isPlaying) {
        if (this._usingBufferFallback) {
          this._stopBufferFallback(true);
        } else if (this._mediaEl) {
          this._mediaEl.pause();
        }
        this._isPlaying = false;
      } else {
        if (this._ctx.state === 'suspended') {
          this._ctx.resume().catch(() => {});
        }
        if (this._usingBufferFallback) {
          this._startBufferFallback(this._fallbackOffset);
        } else if (this._mediaEl) {
          this._mediaEl.play().catch(() => {});
        }
        this._isPlaying = true;
      }
      return this._isPlaying;
    }

    // SYNTH mode pause/resume
    if (this._isPlaying) {
      this._isPlaying = false;
      this._synthBus.gain.cancelScheduledValues(now);
      this._synthBus.gain.setTargetAtTime(0.0001, now, 0.12);
      if (this._synth) {
        this._synth.setOutputMix(0.0001, 0.12);
        this._synth.setSequencerEnabled(false);
      }
    } else {
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      this._isPlaying = true;
      this._synthBus.gain.cancelScheduledValues(now);
      this._synthBus.gain.setTargetAtTime(1.0, now, 0.16);
      if (this._synth) {
        this._synth.setOutputMix(1.0, 0.16);
        this._synth.setSequencerEnabled(true);
      }
    }
    return this._isPlaying;
  }

  /**
   * Per-frame DSP scheduler tick & real-time FFT / waveform / beat-onset analysis
   * (with organic procedural fallback when silent, muted, or uninitialized).
   */
  update(dt, morphState, audioFrame) {
    const safeDt = Math.max(0.001, Math.min(0.1, Number.isFinite(dt) ? dt : 0.016));

    // Step procedural synth engine whenever active in SYNTH mode
    if (this._ctx && this._ctx.state === 'running' && this._synth && this._mode === 'SYNTH' && this._isPlaying) {
      this._synth.update(safeDt, morphState);
    }

    if (!audioFrame) return;

    audioFrame.mode = this._mode;
    audioFrame.trackName = this._trackName;

    if (this._liveInputMode && this._liveAnalyser) {
      audioFrame.mode = 'LIVE_INPUT';
      audioFrame.trackName = this._liveDeviceLabel
        ? `LIVE // ${this._liveDeviceLabel}`
        : 'LIVE // AUDIO INPUT';
      audioFrame.active = true;
      this._updateLiveInputAnalysis(safeDt, morphState, audioFrame);
      this._stepPulseSystem(safeDt, audioFrame);
      return;
    }

    if (this._isAudioActive() && this._analyser) {
      audioFrame.active = true;
      this._updateLiveAnalysis(safeDt, audioFrame);
      audioFrame.presence = 1.0;
    } else {
      audioFrame.active = false;
      this._updateSilentFallback(safeDt, morphState, audioFrame);
      audioFrame.presence = 0.0;
      this._voiceStage1 *= Math.exp(-safeDt * 3.2);
      this._voiceGlow *= Math.exp(-safeDt * 2.8);
    }

    this._stepPulseSystem(safeDt, audioFrame);
  }

  /**
   * Emits a radial audio pulse wave into the 3-slot concurrent queue.
   * type 0 = Music Bass Shockwave (r: 0 -> 7.2 over ~0.95s)
   * type 1 = Soft Vocal Phrase Halo (r: 0 -> 2.85 over ~0.72s)
   */
  _emitPulse(baseStrength, type = 0) {
    const clamped = Math.max(0.18, Math.min(1.0, Number(baseStrength) || 0.7));
    let target = null;
    let oldestAge = -1;

    for (let i = 0; i < this._pulseSlots.length; i++) {
      const s = this._pulseSlots[i];
      if (!s.active) {
        target = s;
        break;
      }
      if (s.age > oldestAge) {
        oldestAge = s.age;
        target = s;
      }
    }
    if (!target) return;

    const isVoice = type >= 0.5;
    target.active = true;
    target.age = 0.0;
    target.radius = 0.0;
    target.type = isVoice ? 1.0 : 0.0;
    target.baseStrength = clamped;
    target.strength = clamped * this._pulseIntensity;
    target.duration = isVoice ? 0.72 : (0.99 - clamped * 0.09); // ~0.90s-0.96s balanced sweep
    target.maxRadius = isVoice ? 2.85 : 7.2;
  }

  /**
   * Manual diagnostic trigger ("模拟脉冲测试" button / debug hook):
   * Fires a realistic radial shockwave + optional vocal cadence shimmer even with no audio connected.
   */
  triggerTestPulse(kind = 'auto') {
    this._testPulseSeq += 1;
    if (kind === 'voice') {
      this._testVoiceBurst = 0.92;
      this._voiceActive = 1.0;
      this._emitPulse(0.62, 1);
      return;
    }

    const strength = kind === 'strong' ? 1.0 : 0.92;
    this._emitPulse(strength, 0);
    this._bassFlash = Math.max(this._bassFlash, strength);
    this._beatPulse = Math.max(this._beatPulse, strength * 0.95);
    this._silentPulseBoost = Math.max(this._silentPulseBoost, strength * 0.85);

    // Every second click (or auto) also layers a gentle vocal cadence glow so both LEDs & core glow verify cleanly
    if (kind === 'auto') {
      this._testVoiceBurst = Math.max(this._testVoiceBurst, 0.78);
      this._voiceActive = Math.max(this._voiceActive, 0.85);
    }
  }

  setPulseIntensity(val) {
    const n = Number(val);
    if (Number.isFinite(n)) {
      this._pulseIntensity = Math.max(0.35, Math.min(1.85, n));
    }
  }

  getPulseIntensity() {
    return this._pulseIntensity;
  }

  /**
   * Advances the 3-slot concurrent radial pulse waves & bass/voice envelopes monotonically (zero stutter).
   */
  _stepPulseSystem(dt, audioFrame) {
    // Decay manual test vocal burst smoothly like a natural spoken phrase
    if (this._testVoiceBurst > 0.001) {
      this._testVoiceBurst *= Math.exp(-dt * 2.1);
      if (this._testVoiceBurst < 0.002) this._testVoiceBurst = 0;
    }

    // Smooth decay of bass flash & voice active indicators
    this._bassFlash *= Math.exp(-dt * 4.6);
    if (this._bassFlash < 0.001) this._bassFlash = 0;

    // Combine real vocal glow with manual test burst
    const effectiveVoiceGlow = Math.min(
      1.35,
      Math.max(this._voiceGlow, this._testVoiceBurst) * this._pulseIntensity
    );
    const effectiveBassFlash = Math.min(1.45, this._bassFlash * this._pulseIntensity);

    // Decay voiceActive gently when neither live speech nor test burst is active
    const targetVoiceLed = Math.max(this._voiceGlow > 0.14 ? Math.min(1.0, this._voiceGlow * 1.65) : 0.0, this._testVoiceBurst);
    const ledRate = targetVoiceLed > this._voiceActive ? 11.0 : 3.8;
    this._voiceActive += (targetVoiceLed - this._voiceActive) * (1 - Math.exp(-dt * ledRate));
    if (this._voiceActive < 0.004) this._voiceActive = 0;

    // Advance 3 concurrent radial pulse slots
    const outPulses = audioFrame.pulses;
    for (let i = 0; i < this._pulseSlots.length; i++) {
      const slot = this._pulseSlots[i];
      if (slot.active) {
        slot.age += dt / Math.max(0.25, slot.duration);
        if (slot.age >= 1.0) {
          slot.active = false;
          slot.age = 1.0;
          slot.radius = slot.maxRadius;
          slot.strength = 0.0;
        } else {
          // Brisk launch from core -> graceful unhurried outer glide
          const easeR = 1.0 - Math.pow(1.0 - slot.age, 1.32);
          slot.radius = easeR * slot.maxRadius;
          const rise = Math.min(1.0, slot.age / 0.045);
          const fade = Math.pow(1.0 - slot.age, 1.12);
          slot.strength = slot.baseStrength * rise * fade * this._pulseIntensity;
        }
      } else {
        slot.strength = 0.0;
      }

      if (outPulses && outPulses[i]) {
        const dst = outPulses[i];
        dst.active = slot.active;
        dst.radius = slot.radius;
        dst.strength = slot.strength;
        dst.type = slot.type;
        dst.age = slot.age;
        dst.duration = slot.duration;
      }
    }

    audioFrame.pulseStrength = this._pulseIntensity;
    audioFrame.bassFlash = effectiveBassFlash;
    audioFrame.voiceGlow = effectiveVoiceGlow;
    audioFrame.voiceActive = this._voiceActive;

    // Ensure manual test pulse visually drives beatPulse even in silent/idle mode
    if (effectiveBassFlash > audioFrame.beatPulse) {
      audioFrame.beatPulse = Math.min(1.0, effectiveBassFlash);
    }
  }

  /**
   * Lists available browser audio input devices (Microphones, Audio Interfaces, Virtual Cables, Loopback).
   */
  async listAudioInputs() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Audio Input ${idx + 1}`
        }));
    } catch (_) {
      return [];
    }
  }

  /**
   * Connects to a live external audio input (microphone, loopback, virtual cable, or audio interface).
   * Strictly analysis-only (ZERO speaker output -> ZERO echo) and disables browser voice filtering
   * so music bass/melody and vocal dynamics stay intact.
   */
  async initLiveInput(preferredDeviceId = '') {
    if (this._disposed) return { ok: false, error: 'DISPOSED' };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this._liveInputError = '当前环境不支持音频输入采集';
      return { ok: false, error: this._liveInputError };
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      this._liveInputError = 'Web Audio 不可用';
      return { ok: false, error: this._liveInputError };
    }

    // Stop any previous live stream cleanly
    this.stopLiveInput();

    // Pause internal synth cleanly so zero CPU is wasted on synth/reverb in widget input mode
    if (this._synth) {
      this._synth.setOutputMix(0.0001, 0.08);
      this._synth.setSequencerEnabled(false);
    }

    try {
      const targetDeviceId = preferredDeviceId || '';

      const buildConstraints = (devId) => ({
        audio: {
          ...(devId ? { deviceId: { exact: devId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: { ideal: 2 }
        },
        video: false
      });

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(buildConstraints(targetDeviceId));
      } catch (err) {
        // Fallback to default device if a saved exact deviceId was unplugged/renamed
        if (targetDeviceId) {
          stream = await navigator.mediaDevices.getUserMedia(buildConstraints(''));
        } else {
          throw err;
        }
      }

      if (!this._ctx) {
        this._ctx = new AudioCtx({ latencyHint: 'interactive' });
      }
      if (this._ctx.state === 'suspended') {
        await this._ctx.resume().catch(() => {});
      }

      const analyser = this._ctx.createAnalyser();
      analyser.fftSize = 1024;               // 46.9 Hz/bin at 48kHz -> clean 25-155Hz kick vs 200-1600Hz speech separation!
      analyser.smoothingTimeConstant = 0.62; // Crisp onset transients while JS envelopes keep visuals silky
      analyser.minDecibels = -88;
      analyser.maxDecibels = -10;

      const source = this._ctx.createMediaStreamSource(stream);
      // STRICT ZERO-ECHO: source -> analyser ONLY (never connected to ctx.destination!)
      source.connect(analyser);

      const activeTrack = stream.getAudioTracks()[0];
      this._liveStream = stream;
      this._liveSource = source;
      this._liveAnalyser = analyser;
      this._liveDeviceLabel = activeTrack?.label || 'LIVE AUDIO';
      this._liveDeviceId = activeTrack?.getSettings?.()?.deviceId || targetDeviceId || '';
      this._liveInputError = '';
      this._liveInputMode = true;
      this._mode = 'LIVE_INPUT';
      this._trackName = `LIVE // ${this._liveDeviceLabel}`;

      // Reset anti-twitch envelopes cleanly
      this._liveAgcRms = 0.09;
      this._livePresence = 0.0;
      this._liveSilenceHold = 0.0;
      this._liveBeatCooldown = 0.0;

      return {
        ok: true,
        deviceId: this._liveDeviceId,
        deviceLabel: this._liveDeviceLabel
      };
    } catch (err) {
      this._liveInputMode = false;
      this._liveInputError = err?.name === 'NotAllowedError'
        ? '需点击授权音频输入权限'
        : (err?.message || '无法打开音频输入设备');
      return { ok: false, error: this._liveInputError };
    }
  }

  async selectAudioInput(deviceId) {
    return this.initLiveInput(deviceId || '');
  }

  setInputGain(gain) {
    const v = Number(gain);
    if (Number.isFinite(v)) {
      this._liveInputGain = Math.max(0.35, Math.min(2.5, v));
    }
  }

  getLiveInputState() {
    return {
      connected: Boolean(this._liveInputMode && this._liveAnalyser),
      deviceId: this._liveDeviceId,
      deviceLabel: this._liveDeviceLabel,
      signalLevel: this._liveSignalLevel,
      presence: this._livePresence,
      gain: this._liveInputGain,
      pulseIntensity: this._pulseIntensity,
      bassFlash: Math.min(1, this._bassFlash * this._pulseIntensity),
      voiceActive: this._voiceActive,
      error: this._liveInputError
    };
  }

  stopLiveInput() {
    this._liveInputMode = false;
    if (this._liveSource) {
      try {
        this._liveSource.disconnect();
      } catch (_) {
        // Ignore
      }
      this._liveSource = null;
    }
    if (this._liveAnalyser) {
      try {
        this._liveAnalyser.disconnect();
      } catch (_) {
        // Ignore
      }
      this._liveAnalyser = null;
    }
    if (this._liveStream) {
      try {
        this._liveStream.getTracks().forEach((tr) => tr.stop());
      } catch (_) {
        // Ignore
      }
      this._liveStream = null;
    }
    this._livePresence = 0;
    this._liveSignalLevel = 0;
    this._voiceStage1 = 0;
    this._voiceGlow = 0;
    this._voiceActive = 0;
    this._bassFlash = 0;
  }

  /**
   * Dual-Channel Music + Speech Pulse DSP:
   * - Channel 1 (25-155Hz): Music low-end drum/kick onset detector -> launches radial shockwaves (240ms cooldown).
   * - Channel 2 (200-1600Hz): Speech/vocal cadence tracker -> smooth core breathing + soft inner halo.
   * - Soft Adaptive AGC prevents clipping/pinning when loud music and speaking overlap.
   * - High contrast between serene COSMIC IDLE and vivid LIVE SYNC pulse reactivity.
   */
  _updateLiveInputAnalysis(dt, morphState, audioFrame) {
    const analyser = this._liveAnalyser;
    const binCount = analyser.frequencyBinCount;
    const fftSize = analyser.fftSize;
    if (this._rawSpectrum.length !== binCount) {
      this._rawSpectrum = new Uint8Array(binCount);
    }
    if (this._rawWaveform.length !== fftSize) {
      this._rawWaveform = new Float32Array(fftSize);
    }
    const freqData = this._rawSpectrum;
    const waveData = this._rawWaveform;

    analyser.getByteFrequencyData(freqData);
    analyser.getFloatTimeDomainData(waveData);

    // 1) Compute true time-domain RMS for clean silence gating & Soft AGC
    let sumSq = 0;
    for (let i = 0; i < waveData.length; i++) {
      const s = waveData[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / waveData.length);

    // Smooth signal level meter for hover UI
    const levelNorm = Math.min(1, rms * 5.6 * this._liveInputGain);
    this._liveSignalLevel += (levelNorm - this._liveSignalLevel) * (1 - Math.exp(-dt * 10.0));

    // Noise gate with 1.5s phrase hold so natural pauses stay silky before settling into calm idle
    const isSignalActive = rms > 0.0036;
    if (isSignalActive) {
      this._liveSilenceHold = 1.50;
    } else {
      this._liveSilenceHold = Math.max(0, this._liveSilenceHold - dt);
    }

    const targetPresence = this._liveSilenceHold > 0 ? 1.0 : 0.0;
    const presenceRate = targetPresence > this._livePresence ? 4.2 : 0.72;
    this._livePresence += (targetPresence - this._livePresence) * (1 - Math.exp(-dt * presenceRate));

    // 2) Slow Soft AGC (tracks overall loudness over ~3s so music+voice overlap never pins flat)
    if (isSignalActive) {
      const agcRate = rms > this._liveAgcRms ? 0.55 : 0.22;
      this._liveAgcRms += (rms - this._liveAgcRms) * (1 - Math.exp(-dt * agcRate));
    }
    const safeAgc = Math.max(0.020, Math.min(0.42, this._liveAgcRms));
    const sens = this._liveInputGain;
    const agcGain = Math.max(0.55, Math.min(2.85, (0.128 / safeAgc) * Math.pow(sens, 0.75)));

    // 3) Dual-Channel Spectral Bands (fftSize=1024 -> ~46.9 Hz/bin at 48kHz):
    //    BASS (25-155Hz): kick drums & sub bass (below vocal formants)
    //    VOCAL/MID (200-1600Hz): speaking cadence, vocal body & melody
    //    HI (1800-9500Hz): percussion air & shimmer
    const sr = this._ctx?.sampleRate || 48000;
    const binHz = sr / fftSize;
    const bassStart = Math.max(1, Math.round(25 / binHz));
    const bassEnd = Math.max(bassStart + 1, Math.min(binCount - 1, Math.round(155 / binHz)));
    const vocalStart = Math.max(bassEnd + 1, Math.min(binCount - 1, Math.round(200 / binHz)));
    const vocalEnd = Math.max(vocalStart + 2, Math.min(binCount - 1, Math.round(1600 / binHz)));
    const trebleEnd = Math.max(vocalEnd + 4, Math.min(binCount - 1, Math.round(9500 / binHz)));

    let bassSum = 0;
    let bassPeak = 0;
    let bassCount = 0;
    for (let i = bassStart; i <= bassEnd; i++) {
      const v = freqData[i];
      bassSum += v;
      if (v > bassPeak) bassPeak = v;
      bassCount++;
    }
    let midSum = 0;
    let midPeak = 0;
    let midCount = 0;
    for (let i = vocalStart; i <= vocalEnd; i++) {
      const v = freqData[i];
      midSum += v;
      if (v > midPeak) midPeak = v;
      midCount++;
    }
    let trebleSum = 0;
    let trebleCount = 0;
    for (let i = vocalEnd + 1; i <= trebleEnd; i++) {
      trebleSum += freqData[i];
      trebleCount++;
    }

    const softKnee = (x) => {
      const clamped = Math.max(0, x);
      return Math.min(0.98, clamped / (1.0 + 0.36 * clamped));
    };

    const bassAvgNorm = (bassSum / Math.max(1, bassCount)) / 255;
    const bassPeakNorm = bassPeak / 255;
    const midAvgNorm = (midSum / Math.max(1, midCount)) / 255;
    const midPeakNorm = midPeak / 255;
    const trebleAvgNorm = (trebleSum / Math.max(1, trebleCount)) / 255;

    // Blend average + peak for punchy kick transients while keeping body stable
    const rawBass = softKnee((bassAvgNorm * 0.62 + bassPeakNorm * 0.38) * 1.24 * agcGain);
    const rawMid = softKnee((midAvgNorm * 0.68 + midPeakNorm * 0.32) * 1.18 * agcGain);
    const rawTreble = softKnee(trebleAvgNorm * 1.32 * agcGain);

    // 4) Smooth Asymmetric Envelopes (lively attack, silky release, zero consonant jitter)
    const viscousStep = (cur, target, atkRate, relRate, maxUpSlope) => {
      const rate = target > cur ? atkRate : relRate;
      const proposed = cur + (target - cur) * (1 - Math.exp(-dt * rate));
      const maxUp = cur + maxUpSlope * dt;
      return proposed > maxUp ? maxUp : proposed;
    };

    this._liveStage1Bass = viscousStep(this._liveStage1Bass, rawBass, 11.5, 3.6, 4.2);
    this._liveStage1Mid = viscousStep(this._liveStage1Mid, rawMid, 6.2, 2.7, 2.1);
    this._liveStage1Treble = viscousStep(this._liveStage1Treble, rawTreble, 6.8, 3.2, 2.4);

    this._smoothBass = viscousStep(this._smoothBass, this._liveStage1Bass, 9.5, 2.8, 3.6);
    this._smoothMid = viscousStep(this._smoothMid, this._liveStage1Mid, 5.2, 2.2, 1.85);
    this._smoothTreble = viscousStep(this._smoothTreble, this._liveStage1Treble, 5.5, 2.5, 2.0);

    const liveEnergy = Math.min(0.96, this._smoothBass * 0.44 + this._smoothMid * 0.34 + this._smoothTreble * 0.22);
    this._smoothEnergy += (liveEnergy - this._smoothEnergy) * (1 - Math.exp(-dt * 5.2));

    // 5) CHANNEL 1 — Music Low-Frequency Drum/Kick Onset -> Radial Expanding Shockwave (240ms cooldown)
    const bassFlux = Math.max(0, rawBass - this._livePrevBass);
    this._livePrevBass = rawBass;
    this._liveBassFluxAvg += (rawBass - this._liveBassFluxAvg) * (1 - Math.exp(-dt * 1.85));
    this._liveBeatCooldown = Math.max(0, this._liveBeatCooldown - dt);

    const sensScale = Math.sqrt(Math.max(0.4, sens));
    const minBassFloor = Math.max(0.11, 0.19 / sensScale);
    const fluxThresh = 0.052 / sensScale;
    const ratioThresh = Math.max(1.08, 1.18 - 0.05 * (sens - 1.0));

    let liveBeat = this._beatPulse * Math.exp(-dt * 4.5);
    const isFluxHit = bassFlux > fluxThresh && rawBass > this._liveBassFluxAvg * ratioThresh && rawBass > minBassFloor;
    const isSurgeHit = rawBass > this._liveBassFluxAvg * (ratioThresh + 0.18) && bassFlux > fluxThresh * 0.48 && rawBass > minBassFloor * 1.15;

    if (isSignalActive && this._liveBeatCooldown <= 0 && (isFluxHit || isSurgeHit)) {
      const punch = Math.min(
        1.0,
        Math.max(0.46, 0.44 + bassFlux * 2.15 + Math.max(0, rawBass - this._liveBassFluxAvg) * 1.15)
      );
      this._emitPulse(punch, 0);
      this._bassFlash = Math.max(this._bassFlash, punch);
      liveBeat = Math.max(liveBeat, punch * 0.92);
      this._liveBeatCooldown = 0.24; // 240ms refractory window: crisp rhythm, zero strobing
    }
    this._beatPulse = liveBeat < 0.001 ? 0 : liveBeat;

    // 6) CHANNEL 2 — Vocal / Speech Cadence Tracker (200-1600Hz -> J.A.R.V.I.S. core breathing)
    // Suppresses pure bass-drum bleed using mid-vs-bass spectral ratio + 2-stage phrase smoothing
    const vocalDominance = rawMid / (rawMid + rawBass * 0.48 + 0.08);
    const rawVoice = isSignalActive ? Math.min(1.0, rawMid * (0.48 + 0.68 * vocalDominance)) : 0.0;
    this._voiceStage1 = viscousStep(this._voiceStage1, rawVoice, 6.8, 2.8, 2.4);
    this._voiceGlow = viscousStep(this._voiceGlow, this._voiceStage1, 5.2, 2.1, 1.95);

    const voiceFlux = Math.max(0, this._voiceStage1 - this._voicePrev);
    this._voicePrev = this._voiceStage1;
    this._voiceCooldown = Math.max(0, this._voiceCooldown - dt);

    // Subtle soft inner core wave on clear spoken phrase onset (does not compete with big bass shockwaves)
    if (
      isSignalActive &&
      this._voiceCooldown <= 0 &&
      voiceFlux > (0.042 / sensScale) &&
      this._voiceStage1 > (0.20 / sensScale) &&
      vocalDominance > 0.46
    ) {
      const vStr = Math.min(0.62, 0.30 + this._voiceStage1 * 0.42);
      this._emitPulse(vStr, 1);
      this._voiceCooldown = 0.56;
    }

    // 7) High-Contrast Blend between Serene COSMIC IDLE and Vivid LIVE SYNC
    const fb = this._liveFallbackScratch;
    this._updateSilentFallback(dt, morphState, fb);

    const p = this._livePresence;
    const invP = 1.0 - p;

    // Keep silent COSMIC IDLE intentionally calm (0.26x) so real audio instantly wakes the core up!
    audioFrame.bass = fb.bass * 0.26 * invP + this._smoothBass * p;
    audioFrame.mid = fb.mid * 0.28 * invP + this._smoothMid * p;
    audioFrame.treble = fb.treble * 0.26 * invP + this._smoothTreble * p;
    audioFrame.energy = fb.energy * 0.26 * invP + this._smoothEnergy * p;
    audioFrame.beatPulse = fb.beatPulse * 0.14 * invP + this._beatPulse * p;
    audioFrame.presence = p;
    audioFrame.peakFreq = fb.peakFreq;

    // Populate spectrum & waveform smoothly for HUD/visualizer if ever visible
    const outSpec = audioFrame.spectrum;
    if (outSpec && outSpec.length >= 128) {
      const stride = Math.max(1, Math.floor(binCount / 128));
      for (let i = 0; i < 128; i++) {
        const srcIdx = Math.min(binCount - 1, i < 64 ? i : 64 + (i - 64) * stride);
        const liveBin = freqData[srcIdx];
        outSpec[i] = Math.round(fb.spectrum[i] * 0.35 * invP + Math.min(255, liveBin * agcGain * 0.85) * p);
      }
    }
    const outWave = audioFrame.waveform;
    if (outWave && outWave.length >= 128) {
      const wStride = Math.max(1, Math.floor(waveData.length / 128));
      for (let i = 0; i < 128; i++) {
        outWave[i] = fb.waveform[i] * 0.35 * invP + Math.max(-1, Math.min(1, (waveData[i * wStride] || 0) * agcGain)) * p;
      }
    }
  }

  _updateLiveAnalysis(dt, audioFrame) {
    const analyser = this._analyser;
    const binCount = analyser.frequencyBinCount; // 256
    const fftSize = analyser.fftSize;            // 512
    if (this._rawSpectrum.length !== binCount) {
      this._rawSpectrum = new Uint8Array(binCount);
    }
    if (this._rawWaveform.length !== fftSize) {
      this._rawWaveform = new Float32Array(fftSize);
    }
    const freqData = this._rawSpectrum;
    const waveData = this._rawWaveform;

    analyser.getByteFrequencyData(freqData);
    analyser.getFloatTimeDomainData(waveData);

    const sr = this._ctx.sampleRate || 48000;
    const binHz = sr / fftSize;

    // 1) Write 128-bin HUD spectrum in-place (high low-end resolution + full upper sweep)
    const outSpec = audioFrame.spectrum;
    if (outSpec && outSpec.length >= 128) {
      for (let i = 0; i < 64; i++) {
        outSpec[i] = freqData[i];
      }
      for (let i = 64; i < 128; i++) {
        const srcIdx = 64 + (i - 64) * 2;
        const a = freqData[Math.min(binCount - 1, srcIdx)];
        const b = freqData[Math.min(binCount - 1, srcIdx + 1)];
        outSpec[i] = (a + b) >> 1;
      }
    }

    // 2) Write 128-sample zero-crossing stabilized oscilloscope waveform in-place
    const outWave = audioFrame.waveform;
    if (outWave && outWave.length >= 128) {
      let startIdx = 0;
      const searchEnd = Math.min(240, waveData.length - 256);
      for (let i = 1; i < searchEnd; i++) {
        if (waveData[i - 1] <= 0 && waveData[i] > 0) {
          startIdx = i;
          break;
        }
      }
      for (let i = 0; i < 128; i++) {
        outWave[i] = waveData[startIdx + i * 2] || 0;
      }
    }

    // 3) Extract Balanced Musical Bands: SUB (20-200Hz), MID (200-1350Hz), HI (1350-10000Hz)
    const bassEnd = Math.max(2, Math.min(binCount - 1, Math.round(200 / binHz)));
    const midEnd = Math.max(bassEnd + 2, Math.min(binCount - 1, Math.round(1350 / binHz)));
    const trebleEnd = Math.max(midEnd + 4, Math.min(binCount - 1, Math.round(10000 / binHz)));

    let bassSum = 0;
    let bassPeak = 0;
    let bassCount = 0;
    for (let i = 0; i <= bassEnd; i++) {
      const v = freqData[i];
      bassSum += v;
      if (v > bassPeak) bassPeak = v;
      bassCount++;
    }
    const bassAvg = bassSum / Math.max(1, bassCount) / 255;
    // Restrained low-end metering so SUB breathes naturally in 0.30-0.65 instead of pinning high
    const rawBass = Math.min(1, (bassAvg * 0.72 + (bassPeak / 255) * 0.28) * 0.68);

    let midSum = 0;
    let midPeak = 0;
    let midCount = 0;
    for (let i = bassEnd + 1; i <= midEnd; i++) {
      const v = freqData[i];
      midSum += v;
      if (v > midPeak) midPeak = v;
      midCount++;
    }
    const midAvg = midSum / Math.max(1, midCount) / 255;
    const rawMid = Math.min(1, (midAvg * 0.62 + (midPeak / 255) * 0.38) * 0.96);

    let trebleSum = 0;
    let treblePeak = 0;
    let trebleCount = 0;
    for (let i = midEnd + 1; i <= trebleEnd; i++) {
      const v = freqData[i];
      trebleSum += v;
      if (v > treblePeak) treblePeak = v;
      trebleCount++;
    }
    const trebleAvg = trebleSum / Math.max(1, trebleCount) / 255;
    // Perceptual high-band metering so crystal celesta / starlight chimes dance vividly in HI (0.25-0.65)
    const rawTreble = Math.min(1, (trebleAvg * 0.40 + (treblePeak / 255) * 0.60) * 1.55);

    // Responsive exponential smoothing
    const smoothRate = 1 - Math.exp(-dt * 12);
    this._smoothBass += (rawBass - this._smoothBass) * smoothRate;
    this._smoothMid += (rawMid - this._smoothMid) * smoothRate;
    this._smoothTreble += (rawTreble - this._smoothTreble) * smoothRate;

    const rawEnergy = Math.min(1, rawBass * 0.34 + rawMid * 0.40 + rawTreble * 0.26);
    this._smoothEnergy += (rawEnergy - this._smoothEnergy) * smoothRate;

    // 4) Dominant peak frequency with parabolic interpolation
    let peakBin = 1;
    let peakVal = -1;
    const peakLimit = Math.min(binCount - 2, trebleEnd);
    for (let i = 1; i <= peakLimit; i++) {
      const v = freqData[i];
      if (v > peakVal) {
        peakVal = v;
        peakBin = i;
      }
    }
    let refinedBin = peakBin;
    if (peakVal > 8 && peakBin > 0 && peakBin < binCount - 1) {
      const left = freqData[peakBin - 1];
      const center = freqData[peakBin];
      const right = freqData[peakBin + 1];
      const denom = left - 2 * center + right;
      if (Math.abs(denom) > 0.001) {
        const shift = 0.5 * (left - right) / denom;
        refinedBin = peakBin + Math.max(-0.5, Math.min(0.5, shift));
      }
    }
    const targetPeakHz = peakVal > 8
      ? Math.max(32, refinedBin * binHz)
      : (FORM_FALLBACK_FREQS[this._currentForm] || 58.3);
    this._smoothPeakFreq += (targetPeakHz - this._smoothPeakFreq) * (1 - Math.exp(-dt * 7));

    // 5) Adaptive Musical Onset / Beat Detector (tracks both gentle sub heartbeat & sparkling celesta attacks)
    const transient = rawBass * 0.46 + rawMid * 0.36 + rawTreble * 0.18;
    const flux = Math.max(0, transient - this._prevTransient);
    this._prevTransient = transient;

    const avgRate = 1 - Math.exp(-dt * 2.6);
    this._rollingOnsetAvg += (transient - this._rollingOnsetAvg) * avgRate;
    this._onsetCooldown = Math.max(0, this._onsetCooldown - dt);

    const isRatioSpike = transient > this._rollingOnsetAvg * 1.22 && transient > 0.15;
    const isFluxSpike = flux > 0.085 && transient > 0.16;

    if (this._onsetCooldown <= 0 && (isRatioSpike || isFluxSpike)) {
      const excess = Math.max(flux * 2.6, transient - this._rollingOnsetAvg);
      const jump = Math.min(1.0, 0.64 + excess * 1.40);
      this._beatPulse = Math.max(this._beatPulse, jump);
      this._onsetCooldown = this._mode === 'FILE' ? 0.22 : 0.28;

      // Drive multi-wave radial pulses on MP3 & Synth beats too (gentle on cosmic synth, punchy on MP3)
      const pulseStr = this._mode === 'FILE' ? Math.min(1.0, jump * 0.96) : Math.min(0.68, jump * 0.58);
      this._emitPulse(pulseStr, 0);
      this._bassFlash = Math.max(this._bassFlash, pulseStr);
    } else {
      this._beatPulse *= Math.exp(-dt * 5.8);
      if (this._beatPulse < 0.001) this._beatPulse = 0;
    }

    // Track melodic / vocal glow smoothly in FILE & SYNTH modes too
    const melodyTarget = this._mode === 'FILE' ? Math.min(0.85, rawMid * 0.92) : Math.min(0.45, rawMid * 0.48);
    this._voiceGlow += (melodyTarget - this._voiceGlow) * (1 - Math.exp(-dt * 4.5));

    audioFrame.bass = this._smoothBass;
    audioFrame.mid = this._smoothMid;
    audioFrame.treble = this._smoothTreble;
    audioFrame.energy = this._smoothEnergy;
    audioFrame.beatPulse = this._beatPulse;
    audioFrame.peakFreq = Math.round(this._smoothPeakFreq * 10) / 10;
  }

  /**
   * Organic, musical procedural fallback signal for Silent Visual Mode, muted playback, or headless QA.
   */
  _updateSilentFallback(dt, morphState, audioFrame) {
    this._fallbackTime += dt;
    const t = this._fallbackTime;

    const chaos = Math.max(0, Math.min(1, Number.isFinite(morphState?.chaos) ? morphState.chaos : 0));
    const overdrive = Math.max(0, Math.min(1, Number.isFinite(morphState?.overdrive) ? morphState.overdrive : 0));
    const empPulse = Math.max(0, Math.min(1, Number.isFinite(morphState?.empPulse) ? morphState.empPulse : 0));
    const formIntensity = 0.75 + this._currentForm * 0.11 + overdrive * 0.25;

    // Simulated 88 BPM cosmic pulse (~0.6818s beat; spacious breathing feel across all forms)
    const beatPeriod = (this._currentForm === 1 || this._currentForm === 4) ? 0.6818 : 1.3636;
    this._fallbackBeatAccum += dt;
    if (this._fallbackBeatAccum >= beatPeriod) {
      this._fallbackBeatAccum %= beatPeriod;
      this._beatPulse = Math.max(this._beatPulse, 0.50 + formIntensity * 0.14);
    }

    // Absorb triggered morph/EMP boosts cleanly even in silent mode
    if (this._silentPulseBoost > 0.01) {
      this._beatPulse = Math.max(this._beatPulse, this._silentPulseBoost);
      this._silentPulseBoost *= Math.exp(-dt * 4.8);
    }
    this._silentEmpBoost *= Math.exp(-dt * 2.4);
    this._beatPulse *= Math.exp(-dt * 5.0);

    const empCombined = Math.max(empPulse, this._silentEmpBoost);

    // Balanced cosmic breathing bands (SUB 0.30-0.60, MID 0.35-0.70, HI 0.28-0.62)
    const bass = Math.min(
      1,
      0.30 +
      0.09 * Math.sin(t * 0.92) +
      0.04 * Math.sin(t * 1.85 + 0.6) +
      this._beatPulse * 0.18 +
      chaos * 0.16 +
      empCombined * 0.28
    );

    const mid = Math.min(
      1,
      0.38 +
      0.11 * Math.sin(t * 1.38 + 1.2) +
      0.06 * Math.sin(t * 2.75 + 0.5) +
      this._beatPulse * 0.14 +
      chaos * 0.22 +
      overdrive * 0.10
    );

    const treble = Math.min(
      1,
      0.30 +
      0.10 * Math.sin(t * 2.25 + 2.0) +
      0.07 * Math.sin(t * 4.30 + 0.8) +
      this._beatPulse * 0.10 +
      chaos * 0.26 +
      empCombined * 0.22 +
      overdrive * 0.10
    );

    const energy = Math.min(1, bass * 0.34 + mid * 0.40 + treble * 0.26);
    const baseHz = FORM_FALLBACK_FREQS[this._currentForm] || 58.3;
    const peakFreq = Math.round((baseHz + Math.sin(t * 0.8) * 6.0 + chaos * 58 + empCombined * 82) * 10) / 10;

    audioFrame.bass = bass;
    audioFrame.mid = mid;
    audioFrame.treble = treble;
    audioFrame.energy = energy;
    audioFrame.beatPulse = Math.min(1, this._beatPulse + empCombined * 0.35);
    audioFrame.peakFreq = peakFreq;

    // Populate smooth multi-harmonic oscilloscope waveform (128 samples)
    const outWave = audioFrame.waveform;
    if (outWave && outWave.length >= 128) {
      const f1 = 2 + this._currentForm * 0.4;
      const f2 = f1 * 2.5;
      const f3 = f1 * 5.0;
      for (let i = 0; i < 128; i++) {
        const u = i / 128;
        const angle = u * Math.PI * 2;
        const w =
          Math.sin(angle * f1 + t * 5.2) * (0.28 + bass * 0.42) +
          Math.sin(angle * f2 - t * 8.4) * (0.12 + mid * 0.25) +
          Math.sin(angle * f3 + t * 14.0) * (0.05 + treble * 0.16);
        outWave[i] = Math.max(-0.98, Math.min(0.98, w * 0.85));
      }
    }

    // Populate clean pink-sloped spectral bars with resonant form peaks (128 bins)
    const outSpec = audioFrame.spectrum;
    if (outSpec && outSpec.length >= 128) {
      const formPeakCenter = 12 + this._currentForm * 11;
      for (let i = 0; i < 128; i++) {
        const u = i / 127;
        const subBell = Math.exp(-Math.pow((i - 4) / 8, 2)) * bass * 1.15;
        const midBell = Math.exp(-Math.pow((i - formPeakCenter) / 18, 2)) * mid * 0.95;
        const airBell = Math.exp(-Math.pow((i - 84) / 28, 2)) * treble * 0.82;
        const ripple = 0.08 * Math.sin(i * 0.34 - t * 6.5) + 0.05 * Math.cos(i * 0.19 + t * 3.8);
        const slope = Math.pow(1 - u * 0.72, 1.35);
        const level = Math.max(0, Math.min(1, (subBell + midBell + airBell) + Math.max(0, ripple) * slope * energy));
        outSpec[i] = Math.round(level * 245);
      }
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._isPlaying = false;

    this.stopLiveInput();

    if (this._foley) {
      this._foley.dispose();
      this._foley = null;
    }
    if (this._synth) {
      this._synth.dispose();
      this._synth = null;
    }

    this._stopBufferFallback(false);
    this._fallbackBuffer = null;

    if (this._mediaEl) {
      try {
        this._mediaEl.pause();
        this._mediaEl.removeAttribute('src');
        this._mediaEl.load();
      } catch (_) {
        // Ignore
      }
      this._mediaEl = null;
    }
    if (this._mediaSource) {
      try {
        this._mediaSource.disconnect();
      } catch (_) {
        // Ignore
      }
      this._mediaSource = null;
    }
    if (this._objectUrl) {
      URL.revokeObjectURL(this._objectUrl);
      this._objectUrl = null;
    }

    for (let i = 0; i < this._dspNodes.length; i++) {
      try {
        this._dspNodes[i].disconnect();
      } catch (_) {
        // Already disconnected
      }
    }
    this._dspNodes.length = 0;

    if (this._ctx) {
      const ctx = this._ctx;
      this._ctx = null;
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }
  }
}
