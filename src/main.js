import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  FORMS,
  THEMES,
  THEME_ORDER,
  createEmptyAudioFrame,
  createInitialMorphState
} from './contracts.js';
import { NaniteSwarm } from './engine/naniteSwarm.js';
import { LiquidCore } from './engine/liquidCore.js';
import { MechaRig } from './engine/mechaRig.js';
import { PostPipeline } from './engine/postPipeline.js';
import { AudioEngine } from './audio/audioEngine.js';
import { FuiController } from './ui/fuiController.js';

const MANUAL_MORPH_DURATION = 1.95; // Snappy yet majestic manual click morph
const AUTO_MORPH_DURATION = 3.40;   // Slow-motion silky cinema morph in Auto-Showcase
const EMP_DURATION = 1.38;

const DIRECTOR_ACTS = {
  BREATHE: 'BREATHE',
  CHROMATIC: 'CHROMATIC',
  GLIDE: 'GLIDE',
  MORPH: 'MORPH'
};

// C2-continuous Quintic Smootherstep (vel(0)=0, vel(1)=0, accel(0)=0, accel(1)=0)
function smootherstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickDifferentRandom(pool, currentVal) {
  const candidates = pool.filter((item) => item !== currentVal);
  if (candidates.length === 0) return currentVal;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

class HyperionApp {
  constructor() {
    this.stageEl = document.getElementById('webgl-stage');
    this.fuiRootEl = document.getElementById('fui-root');
    this.ignitionEl = document.getElementById('ignition-overlay');
    this.dropOverlayEl = document.getElementById('drop-overlay');
    this.btnIgnite = document.getElementById('btn-ignite');
    this.btnIgniteSilent = document.getElementById('btn-ignite-silent');

    // Parse Compact Widget / OBS Browser Source URL parameters
    const params = new URLSearchParams(window.location.search);
    this.widgetMode = params.get('widget') === '1' || params.get('obs') === '1';
    this.transparentMode =
      params.get('transparent') === '1' ||
      params.get('bg') === 'transparent' ||
      params.get('alpha') === '1';
    this.ecoMode = params.get('eco') === '1' || params.get('lite') === '1';
    this.liveInputParam = params.get('input') === '1' || params.get('mic') === '1' || params.get('capture') === '1';
    const rawFps = parseInt(params.get('fps') || (this.ecoMode ? '30' : '0'), 10);
    this.targetFps = Number.isFinite(rawFps) && rawFps >= 15 && rawFps <= 120 ? rawFps : 0;
    this._frameIntervalMs = this.targetFps > 0 ? 1000 / this.targetFps : 0;
    this._lastFrameTs = 0;
    this._lastRenderWallTs = performance.now();
    this._occlusionWatchdogId = 0;
    const rawScale = parseFloat(params.get('scale') || '1.0');
    this.internalScale = Number.isFinite(rawScale)
      ? THREE.MathUtils.clamp(rawScale, 0.35, 1.85)
      : 1.0;

    // Initial Theme & Form from URL if specified
    const paramTheme = (params.get('theme') || '').toUpperCase();
    const initialThemeIdx = THEME_ORDER.indexOf(paramTheme);
    this.themeIndex = initialThemeIdx >= 0 ? initialThemeIdx : 0;
    this.theme = THEMES[THEME_ORDER[this.themeIndex]];

    const paramForm = parseInt(params.get('form') || '0', 10);
    const initialForm = Number.isInteger(paramForm) && paramForm >= 0 && paramForm < FORMS.length ? paramForm : 0;

    // Apply widget & transparent body classes immediately before first render (zero splash flash!)
    document.body.setAttribute('data-theme', this.theme.id);
    if (this.widgetMode) {
      document.body.classList.add('is-widget-mode');
    }
    if (this.transparentMode) {
      document.body.classList.add('is-transparent-mode');
    }
    if (this.liveInputParam) {
      document.body.classList.add('has-live-input');
    }

    // Hover-only widget live audio controls
    this.widgetAudioBar = document.getElementById('widget-audio-bar');
    this.widgetAudioLed = document.getElementById('widget-audio-led');
    this.widgetAudioSelect = document.getElementById('widget-audio-select');
    this.widgetAudioConnectBtn = document.getElementById('widget-audio-connect');
    this.widgetAudioTestBtn = document.getElementById('widget-audio-test');
    this.widgetBadgeBass = document.getElementById('widget-badge-bass');
    this.widgetBadgeVoice = document.getElementById('widget-badge-voice');
    this.widgetAudioMeter = document.getElementById('widget-audio-meter');
    this.widgetAudioStatus = document.getElementById('widget-audio-status');
    this.widgetPulseStrength = document.getElementById('widget-pulse-strength');
    this.widgetPulseStrengthVal = document.getElementById('widget-pulse-strength-val');
    this.widgetAudioGain = document.getElementById('widget-audio-gain');
    this.widgetAudioGainVal = document.getElementById('widget-audio-gain-val');

    this.morphState = createInitialMorphState();
    this.morphState.fromForm = initialForm;
    this.morphState.toForm = initialForm;
    this.audioFrame = createEmptyAudioFrame();

    // Morph & EMP runtime clocks
    this.activeMorphDuration = MANUAL_MORPH_DURATION;
    this.morphElapsed = this.activeMorphDuration;
    this.morphLockFired = true;
    this.empElapsed = EMP_DURATION;
    this.empActive = false;
    this.empOverdriveBoost = 0;

    // Smooth Theme Color Crossfade state (background & fog)
    this._bgCurrent = new THREE.Color(this.theme.bgHex);
    this._bgTarget = new THREE.Color(this.theme.bgHex);
    this._fogCurrent = new THREE.Color(this.theme.fogHex);
    this._fogTarget = new THREE.Color(this.theme.fogHex);
    this._themeFadeSpeed = 1.6;

    // 4-Act Choreographed Auto-Showcase Director (zero sudden overlapping transitions!)
    this.autoShowcase = false;
    this.directorAct = DIRECTOR_ACTS.BREATHE;
    this.directorTimer = 0;
    this.directorActDuration = 8.0;
    this.directorEmpFired = false;
    this.autoCamPauseTimer = 0;
    this.cinemaMode = this.widgetMode;
    this.ignited = false;

    // Picture-in-Picture floating mini-window state
    this.pipVideo = null;
    this.pipStream = null;
    this.pipActive = false;

    // Steadicam C2 Quintic Spherical Camera Trajectory & Shake
    this.userDraggingCamera = false;
    this.userCustomCamera = false;
    this._camGlideActive = false;
    this._camGlideElapsed = 0;
    this._camGlideDuration = 2.4;
    this._camGlideStartSph = new THREE.Spherical();
    this._camGlideEndSph = new THREE.Spherical();
    this._camSphWork = new THREE.Spherical();
    this.cameraBaseOffset = new THREE.Vector3();
    this.shakeIntensity = 0;

    this.pointerTargetX = 0;
    this.pointerTargetY = 0;
    this.pointerPrevX = 0;
    this.pointerPrevY = 0;

    // FPS tracking
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fpsValue = 60;
    this.clock = new THREE.Clock();
    this.elapsedTime = 0;
    this.rafId = 0;

    this._initScene(initialForm);
    this._initSubsystems(initialForm);
    this._bindEvents();
    this._exposeDebugHooks();

    // Initial UI sync
    this.fui.setTheme(this.theme);
    this.fui.setActiveForm(initialForm, true);
    this.fui.setAutoShowcase(false);
    this.fui.setCinemaMode(this.cinemaMode);
    this.fui.setPipActive(false);
    this.fui.setAudioState(false, true, 'MUTED', 'HYPERION // STANDBY');

    // Auto-start cleanly in Widget / OBS Mode (or if ?auto=1 is passed!)
    const autoParam = params.get('auto');
    if (this.widgetMode) {
      const wantSynthAudio = params.get('audio') === '1' && !this.liveInputParam;
      this.ignite(wantSynthAudio, true);
      if (autoParam !== '0') {
        this._enableAutoShowcase(true);
      }
      if (this.liveInputParam) {
        this._initWidgetLiveAudio();
      }
      this._startOcclusionWatchdog();
    } else if (autoParam === '1') {
      this._enableAutoShowcase(false);
    }

    this._animate();
  }

  _getResponsiveCameraPos(formId, rawVec = null) {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    // Compensate cleanly for square/vertical widgets AND give tall HELIX (Form 3) extra headroom in 16:9 mini-widgets
    let aspectFactor = aspect < 1.48
      ? Math.min(2.25, Math.pow(1.48 / Math.max(0.42, aspect), 0.80))
      : 1.0;
    if (this.widgetMode && formId === 3 && aspect >= 1.45) {
      aspectFactor *= 1.14;
    }
    const scaleFactor = 1.0 / Math.max(0.35, this.internalScale);

    const v = rawVec ? rawVec.clone() : new THREE.Vector3(...FORMS[formId].cameraPos);
    v.multiplyScalar(aspectFactor * scaleFactor);
    return v;
  }

  // Backup watchdog: if the OS/browser throttles rAF while the widget sits behind other windows,
  // keep the 3D scene smoothly ticking via interval until rAF resumes!
  _startOcclusionWatchdog() {
    if (this._occlusionWatchdogId) return;
    const stepMs = this.targetFps > 0 ? Math.max(25, Math.round(1000 / this.targetFps)) : 33;
    this._occlusionWatchdogId = window.setInterval(() => {
      const now = performance.now();
      if (now - this._lastRenderWallTs > Math.max(110, stepMs * 2.5)) {
        this._renderStep(now);
      }
    }, stepMs);
  }

  async _initWidgetLiveAudio() {
    if (!this.widgetAudioBar) return;
    this.widgetAudioBar.setAttribute('aria-hidden', 'false');

    // Restore saved pulse intensity & trigger sensitivity
    let savedDeviceId = '';
    try {
      savedDeviceId = window.localStorage.getItem('hyperion_live_device_id') || '';
      const savedGain = parseFloat(window.localStorage.getItem('hyperion_live_gain') || '1.0');
      if (Number.isFinite(savedGain) && savedGain >= 0.4 && savedGain <= 2.4) {
        this.audioEngine.setInputGain(savedGain);
        if (this.widgetAudioGain) this.widgetAudioGain.value = String(savedGain);
        if (this.widgetAudioGainVal) this.widgetAudioGainVal.textContent = `${savedGain.toFixed(1)}x`;
      }
      const savedPulse = parseFloat(window.localStorage.getItem('hyperion_pulse_intensity') || '1.0');
      if (Number.isFinite(savedPulse) && savedPulse >= 0.4 && savedPulse <= 1.8) {
        this.audioEngine.setPulseIntensity(savedPulse);
        if (this.widgetPulseStrength) this.widgetPulseStrength.value = String(savedPulse);
        if (this.widgetPulseStrengthVal) this.widgetPulseStrengthVal.textContent = `${savedPulse.toFixed(1)}x`;
      }
    } catch (_) {
      // Ignore storage failures
    }

    const populateDevices = async (activeId = '') => {
      if (!this.widgetAudioSelect) return;
      const list = await this.audioEngine.listAudioInputs();
      this.widgetAudioSelect.innerHTML = '';
      if (list.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '未检测到音频输入设备';
        this.widgetAudioSelect.appendChild(opt);
        return;
      }
      for (const dev of list) {
        const opt = document.createElement('option');
        opt.value = dev.deviceId;
        opt.textContent = dev.label;
        if (dev.deviceId === activeId) opt.selected = true;
        this.widgetAudioSelect.appendChild(opt);
      }
    };

    const connectDevice = async (devId = '') => {
      const res = await this.audioEngine.initLiveInput(devId);
      if (res.ok) {
        this.widgetAudioBar.classList.remove('needs-gesture');
        if (this.widgetAudioConnectBtn) this.widgetAudioConnectBtn.textContent = '重连';
        try {
          if (res.deviceId) window.localStorage.setItem('hyperion_live_device_id', res.deviceId);
        } catch (_) {}
        await populateDevices(res.deviceId);
      } else {
        this.widgetAudioBar.classList.add('needs-gesture');
        if (this.widgetAudioConnectBtn) this.widgetAudioConnectBtn.textContent = '授权音源';
        if (this.widgetAudioStatus) this.widgetAudioStatus.textContent = 'WAIT AUTH';
        if (this.widgetAudioLed) this.widgetAudioLed.className = 'widget-audio-led is-error';
        await populateDevices('');
        // Auto-hide prompt after 8s so it never photobombs a live stream; hovering always brings it back
        window.setTimeout(() => {
          if (this.widgetAudioBar) this.widgetAudioBar.classList.remove('needs-gesture');
        }, 8000);
      }
    };

    this.widgetAudioConnectBtn?.addEventListener('click', () => {
      const chosen = this.widgetAudioSelect?.value || '';
      connectDevice(chosen);
    });

    this.widgetAudioTestBtn?.addEventListener('click', () => {
      this.audioEngine.triggerTestPulse('auto');
      this.widgetAudioTestBtn.classList.add('is-firing');
      window.setTimeout(() => {
        this.widgetAudioTestBtn?.classList.remove('is-firing');
      }, 220);
    });

    this.widgetAudioSelect?.addEventListener('change', () => {
      const chosen = this.widgetAudioSelect.value;
      if (chosen) connectDevice(chosen);
    });

    this.widgetPulseStrength?.addEventListener('input', () => {
      const p = parseFloat(this.widgetPulseStrength.value);
      this.audioEngine.setPulseIntensity(p);
      if (this.widgetPulseStrengthVal) this.widgetPulseStrengthVal.textContent = `${p.toFixed(1)}x`;
      try {
        window.localStorage.setItem('hyperion_pulse_intensity', String(p));
      } catch (_) {}
    });

    this.widgetAudioGain?.addEventListener('input', () => {
      const g = parseFloat(this.widgetAudioGain.value);
      this.audioEngine.setInputGain(g);
      if (this.widgetAudioGainVal) this.widgetAudioGainVal.textContent = `${g.toFixed(1)}x`;
      try {
        window.localStorage.setItem('hyperion_live_gain', String(g));
      } catch (_) {}
    });

    // Auto-refresh device list when audio input devices are plugged in or toggled
    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        const cur = this.audioEngine.getLiveInputState();
        populateDevices(cur.deviceId || '');
      });
    }

    // Attempt automatic silent attach on load (succeeds immediately once profile remembers mic permission!)
    await connectDevice(savedDeviceId);
  }

  _initScene(initialForm) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.scene = new THREE.Scene();
    if (this.transparentMode) {
      this.scene.background = null;
      this.scene.fog = null;
    } else {
      this.scene.background = this._bgCurrent.clone();
      this.scene.fog = new THREE.FogExp2(this._fogCurrent.getHex(), 0.020);
    }

    this.camera = new THREE.PerspectiveCamera(45, w / Math.max(h, 1), 0.1, 180);
    this.camera.position.copy(this._getResponsiveCameraPos(initialForm));

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: this.transparentMode,
      premultipliedAlpha: true,
      stencil: false
    });
    this.renderer.setPixelRatio(this.ecoMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x000000, this.transparentMode ? 0 : 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.stageEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 36.0;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.24;

    this.controls.addEventListener('start', () => {
      this.userDraggingCamera = true;
      this.userCustomCamera = true;
      this._camGlideActive = false;
      this.autoCamPauseTimer = 6.0;
    });
    this.controls.addEventListener('end', () => {
      this.userDraggingCamera = false;
      if (this.autoShowcase) {
        this.autoCamPauseTimer = 6.0;
      }
    });
  }

  _initSubsystems(initialForm) {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.naniteSwarm = new NaniteSwarm(this.scene, this.theme, { ecoMode: this.ecoMode });
    this.liquidCore = new LiquidCore(this.scene, this.theme, { ecoMode: this.ecoMode });
    this.mechaRig = new MechaRig(this.scene, this.theme);
    this.postPipeline = new PostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      w,
      h,
      this.theme
    );
    this.audioEngine = new AudioEngine();
    try {
      const savedPulse = parseFloat(window.localStorage.getItem('hyperion_pulse_intensity') || '1.0');
      if (Number.isFinite(savedPulse) && savedPulse >= 0.4 && savedPulse <= 1.8) {
        this.audioEngine.setPulseIntensity(savedPulse);
      }
    } catch (_) {}

    if (initialForm !== 0) {
      this.naniteSwarm.setMorphTargets(initialForm, initialForm);
    }

    if (this.transparentMode) {
      this.naniteSwarm.setTransparentMode?.(true);
      this.postPipeline.setTransparentMode?.(true);
    }

    this.fui = new FuiController(this.fuiRootEl, {
      onSelectForm: (id) => this.selectForm(id, true),
      onTriggerEmp: () => this.triggerEmp(1.0),
      onToggleAutoShowcase: () => this.toggleAutoShowcase(),
      onCycleTheme: () => this.cycleTheme(),
      onSelectTheme: (themeId) => this.setThemeById(themeId, false, 2.4),
      onToggleAudioMute: () => this.toggleAudioMute(),
      onSetVolume: (v) => this.audioEngine.setVolume(v),
      onToggleCinemaMode: () => this.toggleCinemaMode(),
      onTogglePip: () => this.togglePip(),
      onCopyWidgetUrl: () => this.copyWidgetUrl(),
      onAudioFileSelected: (file) => this.handleAudioFile(file),
      onReturnToSynth: () => this.returnToSynth(),
      onResetCamera: () => this.resetCamera()
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._onResize());

    window.addEventListener('pointermove', (e) => {
      this.pointerTargetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this.pointerTargetY = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    });

    this.btnIgnite?.addEventListener('click', async () => {
      await this.ignite(true, false);
    });
    this.btnIgniteSilent?.addEventListener('click', async () => {
      await this.ignite(false, false);
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      if (!this.ignited) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.ignite(true, false);
        }
        return;
      }

      if (e.key >= '1' && e.key <= '5') {
        const idx = parseInt(e.key, 10) - 1;
        this.selectForm(idx, true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.triggerEmp(1.0);
      } else if (e.key === 'a' || e.key === 'A') {
        this.toggleAutoShowcase();
      } else if (e.key === 'h' || e.key === 'H') {
        this.toggleCinemaMode();
      } else if (e.key === 't' || e.key === 'T') {
        this.cycleTheme();
      } else if (e.key === 'm' || e.key === 'M') {
        this.toggleAudioMute();
      } else if (e.key === 'r' || e.key === 'R') {
        this.resetCamera();
      } else if (e.key === 'p' || e.key === 'P') {
        this.togglePip();
      } else if (e.key === '[' || e.key === '-') {
        this.adjustInternalScale(-0.12);
      } else if (e.key === ']' || e.key === '=') {
        this.adjustInternalScale(0.12);
      } else if (e.code === 'ArrowRight') {
        this.selectForm((this.morphState.toForm + 1) % FORMS.length, true);
      } else if (e.code === 'ArrowLeft') {
        this.selectForm((this.morphState.toForm + FORMS.length - 1) % FORMS.length, true);
      }
    });

    // Drag & Drop Audio Files
    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      if (this.widgetMode) return;
      dragCounter++;
      this._setDropOverlay(true);
    });
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) this._setDropOverlay(false);
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      this._setDropOverlay(false);
      if (this.widgetMode) return;
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        const audioFile = Array.from(files).find(
          (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|webm)$/i.test(f.name)
        );
        if (audioFile) {
          this.handleAudioFile(audioFile);
        }
      }
    });
  }

  _setDropOverlay(visible) {
    if (!this.dropOverlayEl) return;
    this.dropOverlayEl.setAttribute('aria-hidden', visible ? 'false' : 'true');
    this.dropOverlayEl.classList.toggle('active', visible);
  }

  async ignite(withAudio, quietStart = false) {
    if (this.ignited) return;
    this.ignited = true;

    if (this.ignitionEl) {
      this.ignitionEl.classList.add('hidden');
      this.ignitionEl.setAttribute('aria-hidden', 'true');
    }

    if (withAudio) {
      try {
        await this.audioEngine.init();
        this.audioEngine.setForm(this.morphState.toForm);
        this.fui.setAudioState(true, false, 'SYNTH', 'HYPERION // COSMIC DSP');
      } catch (err) {
        console.warn('[HYPERION] Audio init fallback:', err);
        this.fui.setAudioState(false, true, 'MUTED', 'AUDIO BLOCKED');
      }
    } else {
      this.fui.setAudioState(false, true, 'MUTED', 'SILENT VISUAL MODE');
    }

    if (!quietStart) {
      this._fireEmpWave(0.58, false);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.06);
    }
  }

  _startCameraGlide(targetVec3, duration = 4.8) {
    this._camGlideStartSph.setFromVector3(this.camera.position);
    this._camGlideEndSph.setFromVector3(targetVec3);

    // Ensure shortest-arc continuous orbit around Y (never snaps 360 deg or clips through center)
    const dTheta = Math.atan2(
      Math.sin(this._camGlideEndSph.theta - this._camGlideStartSph.theta),
      Math.cos(this._camGlideEndSph.theta - this._camGlideStartSph.theta)
    );
    this._camGlideEndSph.theta = this._camGlideStartSph.theta + dTheta;
    this._camGlideElapsed = 0;
    this._camGlideDuration = Math.max(0.8, duration);
    this._camGlideActive = true;
  }

  _pickCuratedCameraPos(formId) {
    const base = FORMS[formId].cameraPos;
    const baseDist = Math.hypot(base[0], base[1], base[2]);

    // Gentle varied distance: intimate hero shot to wide cosmic vista
    const radius = THREE.MathUtils.clamp(baseDist * randRange(0.92, 1.18), 7.6, 15.2);

    // Pick a fresh azimuth noticeably separated from current angle, while avoiding sudden 180-deg whiplash
    const curAzim = Math.atan2(this.camera.position.x, this.camera.position.z);
    const isFrontalHero = formId === 1 || formId === 4;
    let azim = curAzim + (Math.random() < 0.5 ? 1 : -1) * randRange(0.75, 1.65);

    if (isFrontalHero && Math.random() < 0.72) {
      // Showcase Stargate portal aperture or Seraphim full wingspan from majestic front / 3/4 angles
      azim = randRange(-0.98, 0.98);
      if (Math.abs(azim - curAzim) < 0.45) {
        azim = curAzim >= 0 ? -randRange(0.45, 0.95) : randRange(0.45, 0.95);
      }
    }

    // Tasteful elevation range (-24 deg heroic low-angle to +34 deg dramatic overlook)
    const elev = randRange(-0.42, 0.58);
    const phi = Math.PI * 0.5 - elev;
    const rawPos = new THREE.Vector3().setFromSpherical(new THREE.Spherical(radius, phi, azim));
    return this._getResponsiveCameraPos(formId, rawPos);
  }

  selectForm(formId, fromUser = false, options = {}) {
    const targetId = Math.max(0, Math.min(FORMS.length - 1, formId));
    if (targetId === this.morphState.toForm && !this.morphState.isTransitioning) {
      this.audioEngine.triggerUiTick(1.12);
      this._fireEmpWave(0.42, false);
      return;
    }

    const fromId = this.morphState.toForm;
    this.morphState.fromForm = fromId;
    this.morphState.toForm = targetId;
    this.morphState.rawProgress = 0.0;
    this.morphState.progress = 0.0;
    this.morphState.chaos = 0.0;
    this.morphState.isTransitioning = true;

    this.activeMorphDuration = options.duration || (fromUser ? MANUAL_MORPH_DURATION : AUTO_MORPH_DURATION);
    this.morphElapsed = 0.0;
    this.morphLockFired = false;

    this.naniteSwarm.setMorphTargets(fromId, targetId);
    this.fui.setActiveForm(targetId);

    // On manual switch, glide smoothly to hero angle; in Auto Mode, camera stays steady as a witness (or gently adjusts distance only)
    if (!options.keepCamera && !this.userDraggingCamera) {
      this.userCustomCamera = false;
      const targetPos = options.cameraPos || this._getResponsiveCameraPos(targetId);
      this._startCameraGlide(targetPos, fromUser ? 2.2 : 4.2);
    } else if (options.keepCamera && !this.userDraggingCamera && this.autoCamPauseTimer <= 0) {
      // Gently adapt ONLY camera distance to the new megastructure's ideal framing radius without changing angle
      const curSph = new THREE.Spherical().setFromVector3(this.camera.position);
      const idealDist = this._getResponsiveCameraPos(targetId).length();
      if (Math.abs(curSph.radius - idealDist) > 1.2) {
        curSph.radius = THREE.MathUtils.lerp(curSph.radius, idealDist, 0.65);
        this._startCameraGlide(new THREE.Vector3().setFromSpherical(curSph), 3.6);
      }
    }

    this.audioEngine.setForm(targetId);
    this.audioEngine.triggerMorphFoley(fromId, targetId);

    // If user manually picks a form during Auto-Showcase, gently reset director to BREATHE so it doesn't interrupt them
    if (fromUser && this.autoShowcase) {
      this.directorAct = DIRECTOR_ACTS.BREATHE;
      this.directorTimer = 0;
      this.directorActDuration = randRange(7.5, 11.0);
      this.directorEmpFired = false;
    }
  }

  _fireEmpWave(strength = 1.0, playAudio = true) {
    this.empActive = true;
    this.empElapsed = 0;
    this.morphState.empPulse = 0.001;
    this.morphState.empStrength = strength;
    this.empOverdriveBoost = Math.max(this.empOverdriveBoost, strength * 0.80);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.11 * strength);

    if (playAudio) {
      this.audioEngine.triggerEmpBlast();
    }
  }

  triggerEmp(strength = 1.0) {
    this._fireEmpWave(strength, true);
  }

  _enableAutoShowcase(silent = false) {
    this.autoShowcase = true;
    this.directorAct = DIRECTOR_ACTS.BREATHE;
    this.directorTimer = 0;
    // Brief warm-up breath before entering the first smooth Chromatic Melt so user immediately feels life
    this.directorActDuration = randRange(2.4, 3.6);
    this.directorEmpFired = false;
    this.autoCamPauseTimer = 0;
    this.fui.setAutoShowcase(true);
    if (!silent) {
      this.audioEngine.triggerUiTick(1.25);
    }
  }

  toggleAutoShowcase() {
    if (!this.autoShowcase) {
      this._enableAutoShowcase(false);
    } else {
      this.autoShowcase = false;
      this.fui.setAutoShowcase(false);
      this.audioEngine.triggerUiTick(0.85);
    }
  }

  cycleTheme() {
    this.themeIndex = (this.themeIndex + 1) % THEME_ORDER.length;
    this.setThemeById(THEME_ORDER[this.themeIndex], false, 2.4);
  }

  setThemeById(themeId, silent = false, fadeSpeed = 2.2) {
    const idx = THEME_ORDER.indexOf(themeId);
    if (idx === -1) return;
    this.themeIndex = idx;
    this.theme = THEMES[themeId];
    this._themeFadeSpeed = Math.max(0.25, fadeSpeed);

    document.body.setAttribute('data-theme', this.theme.id);
    this._bgTarget.set(this.theme.bgHex);
    this._fogTarget.set(this.theme.fogHex);

    this.naniteSwarm.setTheme(this.theme, this._themeFadeSpeed);
    this.liquidCore.setTheme(this.theme, this._themeFadeSpeed);
    this.mechaRig.setTheme(this.theme, this._themeFadeSpeed);
    this.postPipeline.setTheme(this.theme, this._themeFadeSpeed);
    this.fui.setTheme(this.theme);

    if (!silent) {
      this.audioEngine.triggerUiTick(1.1);
    }
  }

  adjustInternalScale(delta) {
    this.internalScale = THREE.MathUtils.clamp(
      Math.round((this.internalScale + delta) * 100) / 100,
      0.35,
      1.85
    );
    const curSph = new THREE.Spherical().setFromVector3(this.camera.position);
    const targetDist = this._getResponsiveCameraPos(this.morphState.toForm).length();
    curSph.radius = targetDist;
    this._startCameraGlide(new THREE.Vector3().setFromSpherical(curSph), 1.0);
    this.fui.showToast?.(`CORE SCALE // ${Math.round(this.internalScale * 100)}%`);
  }

  async togglePip() {
    if (this.pipActive || document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch (err) {
        console.warn('[HYPERION] Exit PiP warning:', err);
      }
      return;
    }

    if (!document.pictureInPictureEnabled || typeof this.renderer.domElement.captureStream !== 'function') {
      this.fui.showToast?.('当前浏览器不支持画中画，推荐使用 OBS 浏览器源或 start_widget.bat');
      return;
    }

    try {
      if (!this.pipVideo) {
        this.pipVideo = document.createElement('video');
        this.pipVideo.muted = true;
        this.pipVideo.playsInline = true;
        this.pipVideo.autoplay = true;
        this.pipVideo.style.position = 'fixed';
        this.pipVideo.style.width = '1px';
        this.pipVideo.style.height = '1px';
        this.pipVideo.style.opacity = '0';
        this.pipVideo.style.pointerEvents = 'none';
        document.body.appendChild(this.pipVideo);

        this.pipVideo.addEventListener('enterpictureinpicture', () => {
          this.pipActive = true;
          this.fui.setPipActive?.(true);
          this.fui.showToast?.('FLOATING MINI-WINDOW ACTIVE // 可自由拖拽与超小缩放');
        });
        this.pipVideo.addEventListener('leavepictureinpicture', () => {
          this.pipActive = false;
          this.fui.setPipActive?.(false);
        });
      }

      if (!this.pipStream) {
        this.pipStream = this.renderer.domElement.captureStream(60);
        this.pipVideo.srcObject = this.pipStream;
      }

      await this.pipVideo.play();
      await this.pipVideo.requestPictureInPicture();
    } catch (err) {
      console.warn('[HYPERION] PiP failed:', err);
      this.fui.showToast?.('悬浮窗拉起受限，请直接用 OBS 浏览器源或双击 start_widget.bat');
    }
  }

  async copyWidgetUrl() {
    const base = window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://127.0.0.1:8765';
    const url = `${base}/?widget=1&transparent=1&auto=1&eco=1&fps=30`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      this.fui.showToast?.('OBS WIDGET URL COPIED // 透明悬浮小窗地址已复制');
      this.audioEngine.triggerUiTick(1.22);
    } catch {
      this.fui.showToast?.(`OBS URL: ${url}`, 4200);
    }
  }

  async toggleAudioMute() {
    if (!this.audioFrame.active && this.audioEngine.isMuted()) {
      await this.audioEngine.init();
      this.audioEngine.setMuted(false);
      this.audioEngine.setForm(this.morphState.toForm);
      this.fui.setAudioState(true, false, this.audioFrame.mode === 'FILE' ? 'FILE' : 'SYNTH', this.audioFrame.trackName);
      return;
    }

    if (!this.audioFrame.active) {
      await this.audioEngine.init();
      this.audioEngine.setMuted(false);
      this.audioEngine.setForm(this.morphState.toForm);
      this.fui.setAudioState(true, false, 'SYNTH', 'HYPERION // COSMIC DSP');
      return;
    }

    const nextMuted = !this.audioEngine.isMuted();
    this.audioEngine.setMuted(nextMuted);
    this.fui.setAudioState(
      !nextMuted,
      nextMuted,
      nextMuted ? 'MUTED' : this.audioFrame.mode,
      this.audioFrame.trackName
    );
  }

  async handleAudioFile(file) {
    if (!this.ignited) {
      await this.ignite(true, false);
    }
    try {
      await this.audioEngine.loadAudioFile(file);
      this.audioEngine.setMuted(false);
      this.fui.setAudioState(true, false, 'FILE', file.name.toUpperCase());
      this._fireEmpWave(0.55, false);
    } catch (err) {
      console.error('[HYPERION] Failed to load audio file:', err);
    }
  }

  returnToSynth() {
    this.audioEngine.switchToSynthMode();
    this.fui.setAudioState(true, this.audioEngine.isMuted(), 'SYNTH', 'HYPERION // COSMIC DSP');
    this.audioEngine.triggerUiTick(0.95);
  }

  toggleCinemaMode(force) {
    this.cinemaMode = typeof force === 'boolean' ? force : !this.cinemaMode;
    this.fui.setCinemaMode(this.cinemaMode);
    this.audioEngine.triggerUiTick(this.cinemaMode ? 0.8 : 1.2);
  }

  resetCamera() {
    this.userCustomCamera = false;
    this._startCameraGlide(this._getResponsiveCameraPos(this.morphState.toForm), 1.8);
    this.audioEngine.triggerUiTick(1.0);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postPipeline.setSize(w, h);

    // Keep megastructure perfectly framed if resized to a square/vertical mini-window
    if (!this.userDraggingCamera && !this.userCustomCamera) {
      const curSph = new THREE.Spherical().setFromVector3(this.camera.position);
      curSph.radius = this._getResponsiveCameraPos(this.morphState.toForm).length();
      this.camera.position.setFromSpherical(curSph);
    }
  }

  _updateChoreographedDirector(dt) {
    if (!this.autoShowcase || !this.ignited) return;

    this.directorTimer += dt;
    if (this.autoCamPauseTimer > 0 && !this.userDraggingCamera) {
      this.autoCamPauseTimer = Math.max(0, this.autoCamPauseTimer - dt);
    }

    // Subtle occasional EMP breath during calm BREATHE phase (~30% of cycles)
    if (
      this.directorAct === DIRECTOR_ACTS.BREATHE &&
      !this.directorEmpFired &&
      this.directorActDuration > 5.0 &&
      this.directorTimer > this.directorActDuration * 0.58
    ) {
      this.directorEmpFired = true;
      if (Math.random() < 0.32 && !this.morphState.isTransitioning) {
        this.triggerEmp(0.72);
      }
    }

    if (this.directorTimer < this.directorActDuration) return;
    this.directorTimer = 0;

    // 4-Act Staggered Cinema Progression — ONE clean artistic shift per act, NEVER colliding!
    switch (this.directorAct) {
      case DIRECTOR_ACTS.BREATHE: {
        // ACT II: Slow 4-second Aurora Chromatic Melt (form & camera stay calm!)
        this.directorAct = DIRECTOR_ACTS.CHROMATIC;
        this.directorActDuration = randRange(6.8, 9.2);
        const nextTheme = pickDifferentRandom(THEME_ORDER, this.theme.id);
        this.setThemeById(nextTheme, true, 0.68);
        break;
      }

      case DIRECTOR_ACTS.CHROMATIC: {
        // ACT III: Single Silky C2 Spherical Steadicam Crane Glide (form & color stay steady!)
        this.directorAct = DIRECTOR_ACTS.GLIDE;
        const glideDuration = randRange(5.2, 6.8);
        this.directorActDuration = glideDuration + randRange(1.6, 2.6);
        if (!this.userDraggingCamera && this.autoCamPauseTimer <= 0) {
          this.userCustomCamera = false;
          const nextPos = this._pickCuratedCameraPos(this.morphState.toForm);
          this._startCameraGlide(nextPos, glideDuration);
        }
        break;
      }

      case DIRECTOR_ACTS.GLIDE: {
        // ACT IV: Grand 3.4s Slow-Motion Megastructure Morph (color & camera stay calmly anchored!)
        this.directorAct = DIRECTOR_ACTS.MORPH;
        this.directorActDuration = AUTO_MORPH_DURATION + randRange(2.4, 3.6);
        const formIds = FORMS.map((f) => f.id);
        const nextForm = pickDifferentRandom(formIds, this.morphState.toForm);
        this.selectForm(nextForm, false, {
          duration: AUTO_MORPH_DURATION,
          keepCamera: true
        });
        break;
      }

      case DIRECTOR_ACTS.MORPH:
      default: {
        // ACT I: Serene Establish & Breathe (savor the new megastructure peacefully!)
        this.directorAct = DIRECTOR_ACTS.BREATHE;
        this.directorActDuration = randRange(7.5, 11.2);
        this.directorEmpFired = false;
        break;
      }
    }
  }

  _updateMorphAndEmp(dt) {
    // 1) Update Morph Transition (Quintic Smootherstep for silky liquid-silk acceleration/deceleration!)
    if (this.morphState.isTransitioning) {
      this.morphElapsed += dt;
      const raw = Math.min(1.0, this.morphElapsed / Math.max(0.5, this.activeMorphDuration));
      this.morphState.rawProgress = raw;
      this.morphState.progress = smootherstep(raw);
      // Gentler, broader bell curve for curl vortex during slow cinema morphs
      this.morphState.chaos = Math.pow(Math.sin(raw * Math.PI), 1.48);

      // Fire subtle lock-in pulse at t=0.78 synced to acoustic resonance
      if (!this.morphLockFired && raw >= 0.78) {
        this.morphLockFired = true;
        const lockStrength = this.morphState.toForm === 4 ? 0.68 : 0.42;
        this._fireEmpWave(lockStrength, false);
      }

      if (raw >= 1.0) {
        this.morphState.isTransitioning = false;
        this.morphState.fromForm = this.morphState.toForm;
        this.morphState.progress = 1.0;
        this.morphState.rawProgress = 1.0;
        this.morphState.chaos = 0.0;
      }
    }

    // 2) Update Expanding EMP Shockwave
    if (this.empActive) {
      this.empElapsed += dt;
      const p = this.empElapsed / EMP_DURATION;
      if (p >= 1.0) {
        this.empActive = false;
        this.morphState.empPulse = 0.0;
        this.morphState.empStrength = 0.0;
      } else {
        this.morphState.empPulse = p;
        this.morphState.empStrength *= Math.exp(-dt * 1.45);
      }
    }

    // 3) Smooth Overdrive Blend
    this.empOverdriveBoost *= Math.exp(-dt * 2.0);
    const targetOverdrive = Math.min(
      1.0,
      (this.morphState.toForm === 4 ? 1.0 : 0.0) + this.empOverdriveBoost * 0.55
    );
    this.morphState.overdrive += (targetOverdrive - this.morphState.overdrive) * (1.0 - Math.exp(-dt * 3.2));

    // 4) Smooth Background & Fog Aurora Crossfade (non-transparent mode only)
    if (!this.transparentMode) {
      const bgAlpha = 1.0 - Math.exp(-dt * this._themeFadeSpeed);
      this._bgCurrent.lerp(this._bgTarget, bgAlpha);
      this._fogCurrent.lerp(this._fogTarget, bgAlpha);
      if (this.scene.background && this.scene.background.isColor) {
        this.scene.background.copy(this._bgCurrent);
      }
      if (this.scene.fog) {
        this.scene.fog.color.copy(this._fogCurrent);
      }
    }

    // 5) Pointer NDC Smoothing & Speed
    const dx = this.pointerTargetX - this.pointerPrevX;
    const dy = this.pointerTargetY - this.pointerPrevY;
    const rawSpeed = Math.min(1.0, Math.hypot(dx, dy) * 12.0);
    this.pointerPrevX = this.pointerTargetX;
    this.pointerPrevY = this.pointerTargetY;

    const ptrAlpha = 1.0 - Math.exp(-dt * 6.5);
    this.morphState.pointerNdcX += (this.pointerTargetX - this.morphState.pointerNdcX) * ptrAlpha;
    this.morphState.pointerNdcY += (this.pointerTargetY - this.morphState.pointerNdcY) * ptrAlpha;
    this.morphState.pointerSpeed += (rawSpeed - this.morphState.pointerSpeed) * (1.0 - Math.exp(-dt * 5.5));

    // 6) Choreographed 4-Act Auto-Showcase Director
    this._updateChoreographedDirector(dt);
  }

  _updateCamera(dt) {
    const activeForm = this.morphState.toForm;
    const isFrontalHero = activeForm === 1 || activeForm === 4;

    if (this._camGlideActive && !this.userDraggingCamera) {
      this.controls.autoRotate = false;
      this._camGlideElapsed += dt;
      const rawT = Math.min(1.0, this._camGlideElapsed / this._camGlideDuration);
      // C2 Quintic Smootherstep: smooth acceleration from 0 -> silky mid-cruise -> weightless brake to 0
      const u = smootherstep(rawT);

      this._camSphWork.radius = THREE.MathUtils.lerp(this._camGlideStartSph.radius, this._camGlideEndSph.radius, u);
      this._camSphWork.phi = THREE.MathUtils.lerp(this._camGlideStartSph.phi, this._camGlideEndSph.phi, u);
      this._camSphWork.theta = THREE.MathUtils.lerp(this._camGlideStartSph.theta, this._camGlideEndSph.theta, u);
      this._camSphWork.makeSafe();

      this.camera.position.setFromSpherical(this._camSphWork);
      if (rawT >= 1.0) {
        this._camGlideActive = false;
      }
    } else if (!this.userDraggingCamera && !this.userCustomCamera) {
      if (isFrontalHero && !this.autoShowcase) {
        this.controls.autoRotate = false;
        const base = this._getResponsiveCameraPos(activeForm);
        const swayAmp = (activeForm === 1 ? 1.35 : 1.85) / Math.max(0.5, this.internalScale);
        const swayX = Math.sin(this.elapsedTime * 0.22) * swayAmp;
        const swayY = base.y + Math.sin(this.elapsedTime * 0.15) * 0.28;
        this.camera.position.x += (base.x + swayX - this.camera.position.x) * (1.0 - Math.exp(-dt * 0.75));
        this.camera.position.y += (swayY - this.camera.position.y) * (1.0 - Math.exp(-dt * 0.75));
      } else {
        // Serene, unhurried Steadicam orbital drift (slow & hypnotic!)
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = this.autoShowcase ? 0.18 : 0.26;
      }
    } else {
      this.controls.autoRotate = false;
    }

    this.controls.update();

    // Subtle damped impact camera recoil
    if (this.shakeIntensity > 0.001) {
      this.shakeIntensity *= Math.exp(-dt * 9.0);
      const t = this.elapsedTime * 42.0;
      this.controls.target.set(
        Math.sin(t) * this.shakeIntensity,
        Math.cos(t * 1.29) * this.shakeIntensity * 0.85,
        Math.sin(t * 0.77) * this.shakeIntensity * 0.6
      );
    } else if (this.controls.target.lengthSq() > 0.00001) {
      this.controls.target.lerp(this.cameraBaseOffset, 1.0 - Math.exp(-dt * 8.0));
    }
  }

  _animate(nowTs = performance.now()) {
    this.rafId = requestAnimationFrame((ts) => this._animate(ts));
    this._renderStep(nowTs);
  }

  _renderStep(nowTs = performance.now()) {
    // Optional frame-pacing cap (e.g. ?fps=30 for lower GPU overhead in widget / OBS mode)
    if (this._frameIntervalMs > 0) {
      if (this._lastFrameTs > 0 && (nowTs - this._lastFrameTs) < (this._frameIntervalMs - 1.5)) {
        return;
      }
      this._lastFrameTs = nowTs;
    }
    this._lastRenderWallTs = nowTs;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);
    this.elapsedTime += dt;

    // FPS meter
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.fpsValue = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this._updateMorphAndEmp(dt);
    this.audioEngine.update(dt, this.morphState, this.audioFrame);
    this._updateCamera(dt);

    // Update all 3D visual subsystems in lockstep
    this.liquidCore.update(this.elapsedTime, dt, this.morphState, this.audioFrame);
    this.mechaRig.update(this.elapsedTime, dt, this.morphState, this.audioFrame);
    this.naniteSwarm.update(this.elapsedTime, dt, this.morphState, this.audioFrame, this.camera);
    this.postPipeline.update(this.elapsedTime, this.morphState, this.audioFrame);

    // Render post-processed frame
    this.postPipeline.render();

    // Update lightweight hover-only widget live audio indicator if enabled
    if (this.widgetMode && this.liveInputParam && this.widgetAudioBar) {
      const liveState = this.audioEngine.getLiveInputState();
      if (this.widgetBadgeBass) {
        this.widgetBadgeBass.classList.toggle('is-hot', this.audioFrame.bassFlash > 0.16);
      }
      if (this.widgetBadgeVoice) {
        this.widgetBadgeVoice.classList.toggle('is-hot', this.audioFrame.voiceActive > 0.18);
      }
      if (liveState.connected) {
        if (this.widgetAudioMeter) {
          this.widgetAudioMeter.style.width = `${Math.round(liveState.signalLevel * 100)}%`;
        }
        const isHot = liveState.presence > 0.25;
        if (this.widgetAudioLed) {
          this.widgetAudioLed.className = isHot ? 'widget-audio-led is-live' : 'widget-audio-led is-idle';
        }
        if (this.widgetAudioStatus) {
          this.widgetAudioStatus.textContent = isHot ? 'LIVE SYNC' : 'COSMIC IDLE';
        }
      }
    }

    // Skip DOM HUD churn in headless widget mode
    if (!this.widgetMode) {
      const camPos = this.camera.position;
      const camAzimuth = Math.atan2(camPos.x, camPos.z) * (180 / Math.PI);
      const camElevation = Math.atan2(camPos.y, Math.hypot(camPos.x, camPos.z)) * (180 / Math.PI);

      this.fui.update(this.elapsedTime, dt, this.morphState, this.audioFrame, {
        fps: this.fpsValue,
        particleCount: this.naniteSwarm.getParticleCount(),
        camAzimuth,
        camElevation,
        directorAct: this.autoShowcase ? `AUTO // ${this.directorAct}` : ''
      });
    }
  }

  _exposeDebugHooks() {
    window.__HYPERION__ = {
      ignite: (withAudio = false) => this.ignite(withAudio, false),
      selectForm: (id) => this.selectForm(id, true),
      triggerEmp: (strength = 1.0) => this.triggerEmp(strength),
      triggerTestPulse: (kind = 'auto') => this.audioEngine.triggerTestPulse(kind),
      setPulseIntensity: (val) => this.audioEngine.setPulseIntensity(val),
      setInputGain: (val) => this.audioEngine.setInputGain(val),
      getLiveInputState: () => this.audioEngine.getLiveInputState(),
      getPulseSnapshot: () => ({
        bassFlash: this.audioFrame.bassFlash,
        voiceGlow: this.audioFrame.voiceGlow,
        voiceActive: this.audioFrame.voiceActive,
        presence: this.audioFrame.presence,
        pulseStrength: this.audioFrame.pulseStrength,
        pulses: this.audioFrame.pulses.map((p) => ({ ...p }))
      }),
      setTheme: (themeId, fadeSpeed = 2.2) => this.setThemeById(themeId, false, fadeSpeed),
      setCinemaMode: (flag) => this.toggleCinemaMode(flag),
      setAutoShowcase: (flag) => {
        if (this.autoShowcase !== flag) this.toggleAutoShowcase();
      },
      adjustScale: (delta) => this.adjustInternalScale(delta),
      getState: () => ({
        ignited: this.ignited,
        widgetMode: this.widgetMode,
        transparentMode: this.transparentMode,
        internalScale: this.internalScale,
        theme: this.theme.id,
        form: this.morphState.toForm,
        formKey: FORMS[this.morphState.toForm].key,
        directorAct: this.autoShowcase ? this.directorAct : 'MANUAL',
        fps: this.fpsValue,
        particles: this.naniteSwarm.getParticleCount(),
        audioMode: this.audioFrame.mode,
        isTransitioning: this.morphState.isTransitioning,
        cinemaMode: this.cinemaMode
      })
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HyperionApp();
});
