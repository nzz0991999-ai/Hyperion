// HYPERION // QUANTUM NANITE CORE (v3.0) — Sci-Fi FUI Controller
// Manages all 5 megastructure HUD modules, 5-Color Jewel Swatch Bar,
// smooth aurora theme crossfades, PiP & OBS widget quick tools,
// Cinema Mode, high-DPI Dual Audio Visualizer, and live quantum telemetry.

import { FORMS, THEMES, THEME_ORDER } from '../contracts.js';

const SCOPE_W = 260;
const SCOPE_H = 78;
const BAR_COUNT = 48;
const TELEMETRY_INTERVAL = 0.075; // ~13.3 Hz crisp readable monospace cadence
const DEFAULT_THEME_ID = THEME_ORDER[0] || 'CYAN_INDIGO';
const DEFAULT_TRACK_NAME = 'HYPERION // COSMIC DSP';

const FORM_TELEMETRY = [
  { flux: 18.4, rpm: 4620, temp: 16.8 },  // MK-01 SINGULARITY
  { flux: 26.2, rpm: 8940, temp: 42.5 },  // MK-02 STARGATE
  { flux: 21.7, rpm: 5820, temp: 29.4 },  // MK-03 HYPERCUBE
  { flux: 15.3, rpm: 4950, temp: 23.8 },  // MK-04 HELIX
  { flux: 36.4, rpm: 13200, temp: 124.6 } // MK-05 SERAPHIM
];

const ICONS = {
  freq: `<svg class="fui-freq-icon" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 8h2.5l2-4.5 3 9 2-4.5H15"/></svg>`,
  audioOn: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6v4h3l3.5 3V3L5.5 6h-3z"/><path d="M11.5 5.6a3.5 3.5 0 0 1 0 4.8"/><path d="M13.5 3.8a6 6 0 0 1 0 8.4"/></svg>`,
  audioMute: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6v4h3l3.5 3V3L5.5 6h-3z"/><path d="M11.5 5.5l3.5 5M15 5.5l-3.5 5"/></svg>`,
  upload: `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10.5V2.5M4.8 5.5L8 2.3l3.2 3.2"/><path d="M2.5 11.5v2h11v-2"/></svg>`,
  resetCam: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="3.2"/><path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2"/></svg>`,
  cinema: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5.5V2.5h3M11 2.5h3v3M14 10.5v3h-3M5 13.5H2v-3"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/></svg>`,
  pip: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="1.2"/><rect x="8.2" y="7.4" width="4.6" height="4" rx="0.6" fill="currentColor" stroke="none"/></svg>`,
  obs: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.1" fill="currentColor" stroke="none"/><path d="M4.6 4.8a4.7 4.7 0 0 0 0 6.4M11.4 4.8a4.7 4.7 0 0 1 0 6.4"/><path d="M2.5 2.8a7.6 7.6 0 0 0 0 10.4M13.5 2.8a7.6 7.6 0 0 1 0 10.4"/></svg>`,
  emp: `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 1.5L3.8 8.8h4.1L6.8 14.5l5.4-7.3H8.1l1.1-5.7z"/></svg>`
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hexToRgb(hex, fallback) {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16)
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }
  return fallback;
}

function formatAngle(val) {
  const num = Number.isFinite(val) ? val : 0;
  const sign = num >= 0 ? '+' : '-';
  return `${sign}${Math.abs(num).toFixed(1).padStart(5, '0')}°`;
}

function resolveFormId(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return clamp(Math.round(input), 0, FORMS.length - 1);
  }
  if (typeof input === 'object' && input && typeof input.id === 'number') {
    return clamp(Math.round(input.id), 0, FORMS.length - 1);
  }
  if (typeof input === 'string') {
    const idx = FORMS.findIndex((f) => f.key === input || f.code === input);
    if (idx >= 0) return idx;
  }
  return 0;
}

export class FuiController {
  constructor(rootEl, callbacks = {}) {
    this.root = rootEl || document.getElementById('fui-root');
    this.callbacks = callbacks || {};

    this._cleanups = [];
    this._activeFormId = 0;
    this._theme = THEMES[DEFAULT_THEME_ID];
    this._autoShowcase = false;
    this._cinemaMode = false;
    this._pipActive = false;
    this._audioActive = false;
    this._audioMuted = false;
    this._audioMode = 'SYNTH';
    this._trackName = DEFAULT_TRACK_NAME;

    this._palette = {
      primary: [0, 229, 255],
      secondary: [59, 102, 255],
      accent: [99, 140, 255]
    };
    this._targetPalette = {
      primary: [0, 229, 255],
      secondary: [59, 102, 255],
      accent: [99, 140, 255]
    };

    // Smooth telemetry state
    this._tele = {
      flux: FORM_TELEMETRY[0].flux,
      rpm: FORM_TELEMETRY[0].rpm,
      coherence: 99.9,
      temp: FORM_TELEMETRY[0].temp
    };
    this._teleTimer = 0;
    this._cache = {};

    // Pre-allocated audio visualizer buffers (zero per-frame heap allocation)
    this._barLevels = new Float32Array(BAR_COUNT);
    this._barPeaks = new Float32Array(BAR_COUNT);
    this._barBinRanges = this._buildLogBinRanges(BAR_COUNT, 120);
    this._dpr = 1;
    this._empFlashTimer = null;
    this._themeShiftTimer = null;
    this._toastTimer = null;
    this._obsFlashTimer = null;
    this._toastSeq = 0;

    if (!this.root) return;

    this._buildDom();
    this._bindEvents();
    this._setupCanvas();

    // Initialize default visual states
    this.setTheme(document.body.dataset.theme || DEFAULT_THEME_ID, true);
    this.setActiveForm(0, true);
    this.setAutoShowcase(false);
    this.setCinemaMode(false);
    this.setPipActive(false);
    this.setAudioState(false, false, 'SYNTH', DEFAULT_TRACK_NAME);
  }

  _buildLogBinRanges(barCount, maxBin) {
    const ranges = new Array(barCount);
    for (let i = 0; i < barCount; i++) {
      const t0 = i / barCount;
      const t1 = (i + 1) / barCount;
      const b0 = Math.floor(Math.pow(t0, 1.52) * maxBin);
      const b1 = Math.max(b0 + 1, Math.floor(Math.pow(t1, 1.52) * maxBin));
      ranges[i] = { start: b0, end: Math.min(b1, 127) };
    }
    return ranges;
  }

  _on(target, type, handler, options) {
    if (!target) return;
    target.addEventListener(type, handler, options);
    this._cleanups.push(() => target.removeEventListener(type, handler, options));
  }

  _buildDom() {
    const firstForm = FORMS[0];

    const formButtonsHtml = FORMS.map((form) => {
      const shortCode = `MK-0${form.id + 1}`;
      return `
        <button
          type="button"
          class="fui-form-btn${form.id === 0 ? ' is-active' : ''}"
          data-form-id="${form.id}"
          aria-pressed="${form.id === 0 ? 'true' : 'false'}"
          title="${form.code} — ${form.subtitle}"
        >
          <span class="fui-form-btn-top">
            <span class="fui-form-key">[${form.id + 1}]</span>
            <span>${shortCode}</span>
          </span>
          <span class="fui-form-name">${form.name}</span>
        </button>
      `;
    }).join('');

    const swatchButtonsHtml = THEME_ORDER.map((themeId) => {
      const t = THEMES[themeId];
      if (!t) return '';
      const isDefault = themeId === DEFAULT_THEME_ID;
      return `
        <button
          type="button"
          class="fui-swatch-btn${isDefault ? ' is-active' : ''}"
          data-theme-id="${t.id}"
          style="--swatch-fill:${t.swatch}; --swatch-border:${t.swatchBorder};"
          aria-pressed="${isDefault ? 'true' : 'false'}"
          aria-label="${t.label}"
          title="${t.label} · ${t.code} [T]"
        >
          <span class="fui-swatch-gem" aria-hidden="true"></span>
          <span class="fui-swatch-text">${t.shortLabel || t.label}</span>
        </button>
      `;
    }).join('');

    this.root.innerHTML = `
      <!-- Perimeter Architectural Framing -->
      <div class="fui-frame" aria-hidden="true">
        <div class="fui-corner tl"></div>
        <div class="fui-corner tr"></div>
        <div class="fui-corner bl"></div>
        <div class="fui-corner br"></div>
        <div class="fui-top-axis">
          <span class="fui-axis-tag">HYPERION // QUANTUM CONTAINMENT FIELD</span>
        </div>
        <div class="fui-edge-ticks left"></div>
        <div class="fui-edge-ticks right"></div>
      </div>

      <!-- Zone 1: Top-Left Identity & Active Topology -->
      <section class="fui-module fui-tl" aria-label="Active Core Topology">
        <div class="fui-panel">
          <div class="fui-sys-tag">
            <span class="fui-led"></span>
            <span>HYPERION // MK-IV QUANTUM NANITE CORE</span>
          </div>

          <div class="fui-form-meta">
            <span class="fui-form-code" data-ref="formCode">${firstForm.code}</span>
            <span class="fui-form-index" data-ref="formIndex">01 / 0${FORMS.length}</span>
          </div>

          <div class="fui-form-title" data-ref="formTitle">${firstForm.name}</div>
          <div class="fui-form-subtitle" data-ref="formSubtitle">${firstForm.subtitle}</div>

          <div class="fui-freq-row">
            ${ICONS.freq}
            <span data-ref="formFreq">${firstForm.freqSignature}</span>
          </div>

          <div class="fui-morph-block">
            <div class="fui-morph-row">
              <span class="fui-status-pill" data-ref="morphPill">
                <span class="fui-status-dot"></span>
                <span data-ref="morphLabel">LOCKED // STABLE</span>
              </span>
              <span class="fui-morph-pct" data-ref="morphPct">100%</span>
            </div>
            <div class="fui-morph-track" data-ref="morphTrack">
              <div class="fui-morph-fill" data-ref="morphFill"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- Zone 2: Top-Right Telemetry Strip, 5-Color Jewel Swatches & Controls -->
      <section class="fui-module fui-tr" aria-label="System Controls">
        <div class="fui-panel fui-stats-strip" data-ref="statsStrip">
          <span class="fui-stat-item">
            <span class="fui-fps-dot" data-ref="fpsDot"></span>
            <span class="fui-stat-val" data-ref="fpsVal">60</span>
            <span class="fui-stat-unit">FPS</span>
          </span>
          <span class="fui-vdiv"></span>
          <span class="fui-stat-item">
            <span class="fui-stat-val" data-ref="particleVal">160,000</span>
            <span class="fui-stat-unit">NANITES</span>
          </span>
          <span class="fui-vdiv fui-director-sep" aria-hidden="true"></span>
          <span class="fui-director-pill" data-ref="directorPill">
            <span class="fui-director-dot" aria-hidden="true"></span>
            <span data-ref="directorLabel">AUTO // LIVE</span>
          </span>
        </div>

        <div class="fui-panel fui-ctrl-bar">
          <div class="fui-swatch-group" role="group" aria-label="Color Palettes">
            ${swatchButtonsHtml}
            <button type="button" class="fui-btn fui-swatch-cycle" data-action="themeCycle" title="循环切换配色方案 / Cycle Palette [T]">
              <span class="fui-keycap">[T]</span>
            </button>
          </div>

          <span class="fui-vdiv" aria-hidden="true"></span>

          <button type="button" class="fui-btn" data-action="auto" aria-pressed="false" title="自动演出模式 / Auto-Showcase [A]">
            <span class="fui-auto-dot"></span>
            <span>AUTO</span>
            <span class="fui-keycap">[A]</span>
          </button>

          <button type="button" class="fui-btn fui-btn-icon" data-action="resetCam" title="重置视角 / Reset Camera [R]">
            ${ICONS.resetCam}
            <span class="fui-keycap">[R]</span>
          </button>

          <button type="button" class="fui-btn fui-btn-icon" data-action="cinema" aria-pressed="false" title="纯净影院模式 / Cinema Mode [H]">
            ${ICONS.cinema}
            <span class="fui-keycap">[H]</span>
          </button>
        </div>

        <div class="fui-panel fui-audio-bar" data-ref="audioBar">
          <button type="button" class="fui-btn" data-action="mute" aria-pressed="false" title="静音或开启音频 / Toggle Audio Mute [M]">
            <span data-ref="audioIcon">${ICONS.audioOn}</span>
            <span data-ref="audioBtnText">AUDIO</span>
          </button>

          <div class="fui-slider-wrap" title="音量调节 / Master Volume">
            <input
              type="range"
              class="fui-vol-slider"
              data-ref="volSlider"
              min="0"
              max="1"
              step="0.01"
              value="0.75"
              aria-label="Master Volume"
            />
          </div>

          <button type="button" class="fui-btn" data-action="upload" title="导入本地 MP3 / WAV / OGG 音频">
            ${ICONS.upload}
            <span>MP3</span>
          </button>

          <button type="button" class="fui-btn fui-synth-pill" data-action="synth" title="切回内置宇宙生成式音频 / Return to Cosmic DSP">
            <span>SYNTH</span>
          </button>

          <input type="file" class="fui-file-input" data-ref="fileInput" accept="audio/*" />

          <span class="fui-vdiv" aria-hidden="true"></span>

          <button type="button" class="fui-btn fui-btn-stream fui-btn-pip" data-action="pip" aria-pressed="false" title="弹出置顶悬浮迷你小窗 / Floating PiP Mini-Window [P]">
            ${ICONS.pip}
            <span>PiP</span>
            <span class="fui-keycap">[P]</span>
          </button>

          <button type="button" class="fui-btn fui-btn-stream fui-btn-obs" data-action="obs" title="复制 OBS 透明悬浮小窗地址 / Copy OBS Widget URL">
            ${ICONS.obs}
            <span>OBS</span>
          </button>
        </div>

        <div class="fui-toast" data-ref="toast" role="status" aria-live="polite">
          <span class="fui-toast-dot" aria-hidden="true"></span>
          <span data-ref="toastText"></span>
        </div>
      </section>

      <!-- Zone 3: Bottom-Left High-DPI Dual Audio Visualizer -->
      <section class="fui-module fui-bl" aria-label="Audio Spectrum & Oscilloscope">
        <div class="fui-panel">
          <div class="fui-micro-head">
            <span>SPECTRAL // OSCILLOSCOPE</span>
            <span class="fui-audio-mode-tag is-idle" data-ref="audioModeTag">STANDBY</span>
          </div>

          <div class="fui-scope-shell">
            <canvas class="fui-scope-canvas" data-ref="scopeCanvas" width="260" height="78"></canvas>
          </div>

          <div class="fui-energy-meters">
            <div class="fui-meter is-sub">
              <div class="fui-meter-head">
                <span>SUB</span>
                <span class="fui-meter-val" data-ref="subVal">00</span>
              </div>
              <div class="fui-meter-track">
                <div class="fui-meter-fill" data-ref="subFill"></div>
              </div>
            </div>

            <div class="fui-meter is-mid">
              <div class="fui-meter-head">
                <span>MID</span>
                <span class="fui-meter-val" data-ref="midVal">00</span>
              </div>
              <div class="fui-meter-track">
                <div class="fui-meter-fill" data-ref="midFill"></div>
              </div>
            </div>

            <div class="fui-meter is-hi">
              <div class="fui-meter-head">
                <span>HI</span>
                <span class="fui-meter-val" data-ref="hiVal">00</span>
              </div>
              <div class="fui-meter-track">
                <div class="fui-meter-fill" data-ref="hiFill"></div>
              </div>
            </div>
          </div>

          <div class="fui-track-row" data-ref="trackRow">
            <span class="fui-track-bars" aria-hidden="true"><span></span><span></span><span></span></span>
            <span class="fui-track-name" data-ref="trackName" title="${DEFAULT_TRACK_NAME}">${DEFAULT_TRACK_NAME}</span>
          </div>
        </div>
      </section>

      <!-- Zone 4: Bottom-Center 5-Form Megastructure Morph Dock + EMP Trigger -->
      <nav class="fui-module fui-bc" aria-label="Morph Topology Selector">
        <div class="fui-panel fui-dock">
          <div class="fui-form-list" data-ref="formList">
            ${formButtonsHtml}
          </div>
          <span class="fui-dock-sep" aria-hidden="true"></span>
          <button type="button" class="fui-emp-btn" data-action="emp" title="触发全屏电磁冲击波 / Trigger EMP Shockwave [SPACE]">
            <span class="fui-emp-head">
              ${ICONS.emp}
              <span>EMP</span>
            </span>
            <span class="fui-emp-sub">[SPACE]</span>
          </button>
        </div>
      </nav>

      <!-- Zone 5: Bottom-Right Live Precision Telemetry -->
      <section class="fui-module fui-br" aria-label="Live Quantum Telemetry">
        <div class="fui-panel">
          <div class="fui-micro-head">
            <span>QUANTUM TELEMETRY // LIVE</span>
            <span class="fui-led"></span>
          </div>

          <div class="fui-telemetry-grid">
            <div class="fui-tele-cell" data-ref="cellFlux">
              <div class="fui-tele-label">MAGNETIC FLUX</div>
              <div class="fui-tele-readout">
                <span class="fui-tele-val" data-ref="valFlux">18.40</span>
                <span class="fui-tele-unit">T</span>
              </div>
              <div class="fui-tele-bar"><div class="fui-tele-bar-fill" data-ref="barFlux"></div></div>
            </div>

            <div class="fui-tele-cell" data-ref="cellRpm">
              <div class="fui-tele-label">CONTAINMENT</div>
              <div class="fui-tele-readout">
                <span class="fui-tele-val" data-ref="valRpm">4,620</span>
                <span class="fui-tele-unit">RPM</span>
              </div>
              <div class="fui-tele-bar"><div class="fui-tele-bar-fill" data-ref="barRpm"></div></div>
            </div>

            <div class="fui-tele-cell" data-ref="cellCoherence">
              <div class="fui-tele-label">COHERENCE</div>
              <div class="fui-tele-readout">
                <span class="fui-tele-val" data-ref="valCoherence">99.9</span>
                <span class="fui-tele-unit">%</span>
              </div>
              <div class="fui-tele-bar"><div class="fui-tele-bar-fill" data-ref="barCoherence"></div></div>
            </div>

            <div class="fui-tele-cell" data-ref="cellTemp">
              <div class="fui-tele-label">CORE TEMP</div>
              <div class="fui-tele-readout">
                <span class="fui-tele-val" data-ref="valTemp">16.8</span>
                <span class="fui-tele-unit">MK</span>
              </div>
              <div class="fui-tele-bar"><div class="fui-tele-bar-fill" data-ref="barTemp"></div></div>
            </div>
          </div>

          <div class="fui-cam-line">
            <span>CAM // ORBIT</span>
            <span class="fui-cam-coords" data-ref="camCoords">AZM +000.0° · ELV +009.4°</span>
          </div>
        </div>
      </section>

      <!-- Zone 6: Cinema Mode Floating Exit Pill -->
      <div class="fui-cinema-exit-zone">
        <button type="button" class="fui-cinema-exit-btn" data-action="exitCinema" title="退出纯净影院模式 / Exit Cinema Mode [H]">
          ${ICONS.cinema}
          <span>EXIT CINEMA [H]</span>
        </button>
      </div>
    `;

    // Cache all DOM element references once
    const q = (sel) => this.root.querySelector(sel);
    this.el = {
      formCode: q('[data-ref="formCode"]'),
      formIndex: q('[data-ref="formIndex"]'),
      formTitle: q('[data-ref="formTitle"]'),
      formSubtitle: q('[data-ref="formSubtitle"]'),
      formFreq: q('[data-ref="formFreq"]'),
      morphPill: q('[data-ref="morphPill"]'),
      morphLabel: q('[data-ref="morphLabel"]'),
      morphPct: q('[data-ref="morphPct"]'),
      morphTrack: q('[data-ref="morphTrack"]'),
      morphFill: q('[data-ref="morphFill"]'),

      statsStrip: q('[data-ref="statsStrip"]'),
      fpsDot: q('[data-ref="fpsDot"]'),
      fpsVal: q('[data-ref="fpsVal"]'),
      particleVal: q('[data-ref="particleVal"]'),
      directorPill: q('[data-ref="directorPill"]'),
      directorLabel: q('[data-ref="directorLabel"]'),
      swatchButtons: Array.from(this.root.querySelectorAll('.fui-swatch-btn')),
      btnThemeCycle: q('[data-action="themeCycle"]'),
      btnAuto: q('[data-action="auto"]'),
      btnResetCam: q('[data-action="resetCam"]'),
      btnCinema: q('[data-action="cinema"]'),
      btnExitCinema: q('[data-action="exitCinema"]'),

      audioBar: q('[data-ref="audioBar"]'),
      btnMute: q('[data-action="mute"]'),
      audioIcon: q('[data-ref="audioIcon"]'),
      audioBtnText: q('[data-ref="audioBtnText"]'),
      volSlider: q('[data-ref="volSlider"]'),
      btnUpload: q('[data-action="upload"]'),
      btnSynth: q('[data-action="synth"]'),
      fileInput: q('[data-ref="fileInput"]'),
      btnPip: q('[data-action="pip"]'),
      btnObs: q('[data-action="obs"]'),
      toast: q('[data-ref="toast"]'),
      toastText: q('[data-ref="toastText"]'),

      audioModeTag: q('[data-ref="audioModeTag"]'),
      scopeCanvas: q('[data-ref="scopeCanvas"]'),
      subVal: q('[data-ref="subVal"]'),
      midVal: q('[data-ref="midVal"]'),
      hiVal: q('[data-ref="hiVal"]'),
      subFill: q('[data-ref="subFill"]'),
      midFill: q('[data-ref="midFill"]'),
      hiFill: q('[data-ref="hiFill"]'),
      trackRow: q('[data-ref="trackRow"]'),
      trackName: q('[data-ref="trackName"]'),

      formButtons: Array.from(this.root.querySelectorAll('.fui-form-btn')),
      btnEmp: q('[data-action="emp"]'),

      cellFlux: q('[data-ref="cellFlux"]'),
      cellRpm: q('[data-ref="cellRpm"]'),
      cellCoherence: q('[data-ref="cellCoherence"]'),
      cellTemp: q('[data-ref="cellTemp"]'),
      valFlux: q('[data-ref="valFlux"]'),
      valRpm: q('[data-ref="valRpm"]'),
      valCoherence: q('[data-ref="valCoherence"]'),
      valTemp: q('[data-ref="valTemp"]'),
      barFlux: q('[data-ref="barFlux"]'),
      barRpm: q('[data-ref="barRpm"]'),
      barCoherence: q('[data-ref="barCoherence"]'),
      barTemp: q('[data-ref="barTemp"]'),
      camCoords: q('[data-ref="camCoords"]')
    };

    this._ctx = this.el.scopeCanvas ? this.el.scopeCanvas.getContext('2d') : null;
  }

  _bindEvents() {
    // Blur button after pointer clicks so [SPACE] always triggers global EMP cleanly
    const clickAction = (el, fn) => {
      this._on(el, 'click', (e) => {
        if (e.detail > 0) el.blur();
        fn(e);
      });
    };

    for (const btn of this.el.formButtons) {
      clickAction(btn, () => {
        const id = parseInt(btn.dataset.formId, 10);
        if (Number.isFinite(id)) {
          this.callbacks.onSelectForm?.(id);
        }
      });
    }

    // 5-Color Jewel Swatch Selector
    for (const swatchBtn of this.el.swatchButtons) {
      clickAction(swatchBtn, () => {
        const themeId = swatchBtn.dataset.themeId;
        if (!themeId) return;
        if (typeof this.callbacks.onSelectTheme === 'function') {
          this.callbacks.onSelectTheme(themeId);
        } else {
          this.callbacks.onCycleTheme?.();
        }
      });
    }

    clickAction(this.el.btnThemeCycle, () => this.callbacks.onCycleTheme?.());

    clickAction(this.el.btnEmp, () => {
      this._flashEmpButton();
      this.callbacks.onTriggerEmp?.();
    });

    clickAction(this.el.btnAuto, () => this.callbacks.onToggleAutoShowcase?.());
    clickAction(this.el.btnResetCam, () => this.callbacks.onResetCamera?.());
    clickAction(this.el.btnCinema, () => this.callbacks.onToggleCinemaMode?.());
    clickAction(this.el.btnExitCinema, () => this.callbacks.onToggleCinemaMode?.());
    clickAction(this.el.btnMute, () => this.callbacks.onToggleAudioMute?.());
    clickAction(this.el.btnSynth, () => this.callbacks.onReturnToSynth?.());
    clickAction(this.el.btnUpload, () => this.el.fileInput?.click());
    clickAction(this.el.btnPip, () => this.callbacks.onTogglePip?.());
    clickAction(this.el.btnObs, () => this._handleCopyObsUrl());

    // Volume slider
    this._on(this.el.volSlider, 'pointerdown', (e) => e.stopPropagation());
    this._on(this.el.volSlider, 'input', (e) => {
      const val = clamp(parseFloat(e.target.value), 0, 1);
      e.target.style.setProperty('--vol-pct', `${Math.round(val * 100)}%`);
      this.callbacks.onSetVolume?.(val);
    });

    // Audio file selector
    this._on(this.el.fileInput, 'change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        this.callbacks.onAudioFileSelected?.(file);
      }
      e.target.value = '';
    });

    // Maintain crisp High-DPI Canvas on display zoom / window resize
    this._on(window, 'resize', () => this._setupCanvas(), { passive: true });
  }

  _setupCanvas() {
    if (!this.el?.scopeCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this._dpr = dpr;
    const targetW = Math.round(SCOPE_W * dpr);
    const targetH = Math.round(SCOPE_H * dpr);
    if (this.el.scopeCanvas.width !== targetW || this.el.scopeCanvas.height !== targetH) {
      this.el.scopeCanvas.width = targetW;
      this.el.scopeCanvas.height = targetH;
    }
  }

  _flashEmpButton() {
    if (!this.el?.btnEmp) return;
    if (this._empFlashTimer !== null) {
      window.clearTimeout(this._empFlashTimer);
    }
    this.el.btnEmp.classList.add('is-firing');
    this._empFlashTimer = window.setTimeout(() => {
      this._empFlashTimer = null;
      this.el?.btnEmp?.classList.remove('is-firing');
    }, 260);
  }

  _handleCopyObsUrl() {
    if (this.el?.btnObs) {
      if (this._obsFlashTimer !== null) {
        window.clearTimeout(this._obsFlashTimer);
      }
      this.el.btnObs.classList.add('is-copied');
      this._obsFlashTimer = window.setTimeout(() => {
        this._obsFlashTimer = null;
        this.el?.btnObs?.classList.remove('is-copied');
      }, 420);
    }

    const fallbackMsg = 'OBS WIDGET URL COPIED // 透明悬浮小窗地址已复制';
    if (typeof this.callbacks.onCopyWidgetUrl === 'function') {
      const seqBefore = this._toastSeq;
      Promise.resolve(this.callbacks.onCopyWidgetUrl())
        .then(() => {
          if (this._toastSeq === seqBefore) {
            this.showToast(fallbackMsg);
          }
        })
        .catch(() => {
          if (this._toastSeq === seqBefore) {
            this.showToast(fallbackMsg);
          }
        });
      return;
    }

    const baseOrigin =
      window.location && window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'http://127.0.0.1:8765';
    const widgetUrl = `${baseOrigin}/?widget=1&transparent=1&auto=1`;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(widgetUrl).catch(() => {});
    }
    this.showToast(fallbackMsg);
  }

  /* ========================================================================
     Public API
     ======================================================================== */

  setActiveForm(formId, silentInit = false) {
    const idx = resolveFormId(formId);
    const form = FORMS[idx] || FORMS[0];
    const changed = idx !== this._activeFormId;
    this._activeFormId = idx;

    if (!this.el) return;

    this.el.formCode.textContent = form.code;
    this.el.formIndex.textContent = `0${idx + 1} / 0${FORMS.length}`;
    this.el.formTitle.textContent = form.name;
    this.el.formSubtitle.textContent = form.subtitle;
    this.el.formFreq.textContent = form.freqSignature;

    if (changed && !silentInit) {
      this.el.formTitle.classList.remove('is-flash');
      void this.el.formTitle.offsetWidth;
      this.el.formTitle.classList.add('is-flash');
    }

    for (const btn of this.el.formButtons) {
      const isMatch = parseInt(btn.dataset.formId, 10) === idx;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    }

    this.root.classList.toggle('is-overdrive', idx === 4);
  }

  setTheme(theme, immediate = false) {
    const themeId = typeof theme === 'string' ? theme : (theme?.id || DEFAULT_THEME_ID);
    const fallbackTheme = THEMES[DEFAULT_THEME_ID];
    const themeObj = THEMES[themeId] || (typeof theme === 'object' && theme?.id ? theme : fallbackTheme);
    const changed = !this._theme || this._theme.id !== themeObj.id;
    this._theme = themeObj;

    if (!immediate && changed && this.root) {
      if (this._themeShiftTimer !== null) {
        window.clearTimeout(this._themeShiftTimer);
      }
      this.root.classList.add('is-theme-shifting');
      this._themeShiftTimer = window.setTimeout(() => {
        this._themeShiftTimer = null;
        this.root?.classList.remove('is-theme-shifting');
      }, 1850);
    }

    document.body.dataset.theme = themeObj.id;

    const targetPrimary = hexToRgb(themeObj.hudPrimary || themeObj.primary, [0, 229, 255]);
    const targetSecondary = hexToRgb(themeObj.secondary, [59, 102, 255]);
    const targetAccent = hexToRgb(themeObj.hudAccent || themeObj.accent, [99, 140, 255]);

    this._targetPalette.primary = targetPrimary;
    this._targetPalette.secondary = targetSecondary;
    this._targetPalette.accent = targetAccent;

    if (immediate) {
      this._palette.primary = targetPrimary.slice();
      this._palette.secondary = targetSecondary.slice();
      this._palette.accent = targetAccent.slice();
    }

    if (this.el?.swatchButtons) {
      for (const btn of this.el.swatchButtons) {
        const isMatch = btn.dataset.themeId === themeObj.id;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      }
    }
  }

  setAutoShowcase(enabled) {
    this._autoShowcase = Boolean(enabled);
    if (!this.el?.btnAuto) return;
    this.el.btnAuto.classList.toggle('is-active', this._autoShowcase);
    this.el.btnAuto.setAttribute('aria-pressed', this._autoShowcase ? 'true' : 'false');
    if (this.el.statsStrip) {
      this.el.statsStrip.classList.toggle('is-director-live', this._autoShowcase);
    }
  }

  setCinemaMode(enabled) {
    this._cinemaMode = Boolean(enabled);
    if (!this.root) return;
    this.root.classList.toggle('cinema-mode', this._cinemaMode);
    if (this.el?.btnCinema) {
      this.el.btnCinema.classList.toggle('is-active', this._cinemaMode);
      this.el.btnCinema.setAttribute('aria-pressed', this._cinemaMode ? 'true' : 'false');
    }
  }

  setPipActive(active) {
    this._pipActive = Boolean(active);
    if (!this.el?.btnPip) return;
    this.el.btnPip.classList.toggle('is-active', this._pipActive);
    this.el.btnPip.setAttribute('aria-pressed', this._pipActive ? 'true' : 'false');
  }

  showToast(message, durationMs = 2400) {
    if (!this.el?.toast || !this.el?.toastText || !message) return;
    this._toastSeq += 1;
    if (this._toastTimer !== null) {
      window.clearTimeout(this._toastTimer);
    }
    this.el.toastText.textContent = String(message);
    this.el.toast.classList.add('is-visible');
    const hold = clamp(Number.isFinite(durationMs) ? durationMs : 2400, 800, 8000);
    this._toastTimer = window.setTimeout(() => {
      this._toastTimer = null;
      this.el?.toast?.classList.remove('is-visible');
    }, hold);
  }

  setAudioState(active, muted, mode = 'SYNTH', trackName = DEFAULT_TRACK_NAME) {
    this._audioActive = Boolean(active);
    this._audioMuted = Boolean(muted);
    this._audioMode = mode || 'SYNTH';
    this._trackName = trackName || DEFAULT_TRACK_NAME;

    if (!this.el) return;

    const isFile = this._audioMode === 'FILE';
    const isAudible = this._audioActive && !this._audioMuted;

    this.el.audioBar.classList.toggle('is-muted', this._audioMuted || !this._audioActive);
    this.el.btnMute.classList.toggle('is-muted', this._audioMuted);
    this.el.btnMute.classList.toggle('is-active', isAudible);
    this.el.btnMute.setAttribute('aria-pressed', this._audioMuted ? 'true' : 'false');

    this.el.audioIcon.innerHTML = this._audioMuted || !this._audioActive ? ICONS.audioMute : ICONS.audioOn;
    this.el.audioBtnText.textContent = !this._audioActive ? 'OFF' : (this._audioMuted ? 'MUTED' : 'AUDIO');

    this.el.btnSynth.classList.toggle('is-visible', isFile);

    // Bottom-left audio mode tag & track readout
    this.el.audioModeTag.classList.toggle('is-file', isFile && isAudible);
    this.el.audioModeTag.classList.toggle('is-idle', !isAudible);
    if (!this._audioActive) {
      this.el.audioModeTag.textContent = 'STANDBY';
    } else if (this._audioMuted) {
      this.el.audioModeTag.textContent = 'MUTED';
    } else {
      this.el.audioModeTag.textContent = isFile ? 'EXT STREAM' : 'COSMIC DSP';
    }

    this.el.trackRow.classList.toggle('is-live', isAudible);
    this.el.trackName.textContent = this._trackName;
    this.el.trackName.title = this._trackName;
  }

  update(time, dt, morphState, audioFrame, stats) {
    if (!this.el || !this.root) return;

    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0.004, 0.1);
    const safeTime = Number.isFinite(time) ? time : 0;

    // 0. Smoothly crossfade Canvas2D spectrum/oscilloscope colors (~1.8s aurora glide)
    const palLerp = 1 - Math.exp(-2.6 * safeDt);
    for (let c = 0; c < 3; c++) {
      this._palette.primary[c] += (this._targetPalette.primary[c] - this._palette.primary[c]) * palLerp;
      this._palette.secondary[c] += (this._targetPalette.secondary[c] - this._palette.secondary[c]) * palLerp;
      this._palette.accent[c] += (this._targetPalette.accent[c] - this._palette.accent[c]) * palLerp;
    }

    // 1. Update Morph Phase Pill & Progress Bar (GPU scaleX every frame)
    this._updateMorphStatus(morphState);

    // 2. Update Audio Visualizer Canvas & Energy Bars (60fps)
    this._updateAudioMeters(audioFrame);
    this._renderAudioCanvas(safeTime, safeDt, audioFrame, morphState);

    // 3. Smoothly integrate quantum telemetry values every frame
    const bass = audioFrame?.bass || 0;
    const energy = audioFrame?.energy || 0;
    const chaos = morphState?.chaos || 0;
    const empPulse = morphState?.empPulse || 0;
    const overdrive = morphState?.overdrive || (this._activeFormId === 4 ? 1 : 0);

    const base = FORM_TELEMETRY[this._activeFormId] || FORM_TELEMETRY[0];
    const targetFlux = base.flux + bass * 5.4 + empPulse * 21.5 + chaos * 4.2 + Math.sin(safeTime * 2.7) * 0.18;
    const targetRpm = base.rpm + energy * 1680 + chaos * 2450 + overdrive * 1850 + empPulse * 3900;
    const targetCoherence = clamp(99.9 - chaos * 29.5 - empPulse * 18.0 - (overdrive * 2.6 + energy * 1.1), 54.0, 99.9);
    const targetTemp = base.temp + overdrive * 34.0 + energy * 11.5 + empPulse * 38.0 + chaos * 9.5;

    const smooth = 1 - Math.exp(-8.5 * safeDt);
    this._tele.flux += (targetFlux - this._tele.flux) * smooth;
    this._tele.rpm += (targetRpm - this._tele.rpm) * smooth;
    this._tele.coherence += (targetCoherence - this._tele.coherence) * (chaos > 0.04 ? smooth * 1.4 : smooth * 1.8);
    this._tele.temp += (targetTemp - this._tele.temp) * smooth;

    // GPU-composited micro telemetry bars
    this.el.barFlux.style.transform = `scaleX(${clamp(this._tele.flux / 48, 0.05, 1).toFixed(3)})`;
    this.el.barRpm.style.transform = `scaleX(${clamp(this._tele.rpm / 16000, 0.05, 1).toFixed(3)})`;
    this.el.barCoherence.style.transform = `scaleX(${clamp(this._tele.coherence / 100, 0.05, 1).toFixed(3)})`;
    this.el.barTemp.style.transform = `scaleX(${clamp(this._tele.temp / 165, 0.05, 1).toFixed(3)})`;

    // Live EMP button pulse feedback
    if (empPulse > 0.12) {
      this.el.btnEmp.classList.add('is-firing');
    } else if (this._cache.empWasHigh) {
      this.el.btnEmp.classList.remove('is-firing');
    }
    this._cache.empWasHigh = empPulse > 0.12;

    // 4. Throttled crisp monospace text readouts (~13 Hz)
    this._teleTimer += safeDt;
    if (this._teleTimer >= TELEMETRY_INTERVAL) {
      this._teleTimer = 0;
      this._flushTelemetryText(stats, audioFrame);
    }
  }

  _updateMorphStatus(morphState) {
    const isTransitioning = Boolean(morphState?.isTransitioning);
    const empPulse = morphState?.empPulse || 0;
    const progress = clamp(morphState?.progress ?? 1, 0, 1);
    const isSeraphim = this._activeFormId === 4 || (morphState?.overdrive || 0) > 0.55;

    let stateKey = 'locked';
    let label = 'LOCKED // STABLE';

    if (empPulse > 0.1) {
      stateKey = 'emp';
      label = 'EMP DISCHARGE // SHOCKWAVE';
    } else if (isTransitioning) {
      stateKey = 'morphing';
      if (progress < 0.34) {
        label = 'MORPHING // DECOUPLE';
      } else if (progress < 0.72) {
        label = 'MORPHING // QUANTUM FLUX';
      } else {
        label = 'MORPHING // REASSEMBLE';
      }
    } else if (isSeraphim) {
      stateKey = 'overdrive';
      label = 'SERAPHIM // DEPLOYED';
    }

    if (this._cache.morphStateKey !== stateKey || this._cache.morphLabel !== label) {
      this._cache.morphStateKey = stateKey;
      this._cache.morphLabel = label;
      this.el.morphLabel.textContent = label;
      this.el.morphPill.classList.toggle('is-morphing', stateKey === 'morphing');
      this.el.morphPill.classList.toggle('is-emp', stateKey === 'emp');
      this.el.morphPill.classList.toggle('is-overdrive', stateKey === 'overdrive');
      this.el.morphTrack.classList.toggle('is-morphing', stateKey === 'morphing' || stateKey === 'emp');
    }

    const barVal = isTransitioning ? progress : 1;
    this.el.morphFill.style.transform = `scaleX(${clamp(barVal, 0.02, 1).toFixed(3)})`;

    const pctStr = `${Math.round(barVal * 100)}%`;
    if (this._cache.morphPct !== pctStr) {
      this._cache.morphPct = pctStr;
      this.el.morphPct.textContent = pctStr;
    }
  }

  _updateAudioMeters(audioFrame) {
    const active = Boolean(audioFrame?.active) && !this._audioMuted;
    const bass = active ? clamp(audioFrame.bass || 0, 0, 1) : 0;
    const mid = active ? clamp(audioFrame.mid || 0, 0, 1) : 0;
    const hi = active ? clamp(audioFrame.treble || 0, 0, 1) : 0;

    this.el.subFill.style.transform = `scaleX(${Math.max(0.03, bass).toFixed(3)})`;
    this.el.midFill.style.transform = `scaleX(${Math.max(0.03, mid).toFixed(3)})`;
    this.el.hiFill.style.transform = `scaleX(${Math.max(0.03, hi).toFixed(3)})`;
  }

  _flushTelemetryText(stats, audioFrame) {
    // FPS & Particle Count
    const fps = Math.round(Number.isFinite(stats?.fps) ? stats.fps : 60);
    const fpsStr = String(fps);
    if (this._cache.fps !== fpsStr) {
      this._cache.fps = fpsStr;
      this.el.fpsVal.textContent = fpsStr;
      this.el.fpsDot.classList.toggle('is-warn', fps >= 30 && fps < 50);
      this.el.fpsDot.classList.toggle('is-low', fps < 30);
    }

    const pCount = Number.isFinite(stats?.particleCount) && stats.particleCount > 0
      ? Math.round(stats.particleCount)
      : 160000;
    const pStr = pCount.toLocaleString('en-US');
    if (this._cache.pStr !== pStr) {
      this._cache.pStr = pStr;
      this.el.particleVal.textContent = pStr;
    }

    // Live Auto-Showcase Director Act readout (when active)
    if (this._autoShowcase && this.el.directorLabel) {
      const rawAct = typeof stats?.directorAct === 'string' ? stats.directorAct.trim().toUpperCase() : '';
      const actStr = rawAct
        ? (rawAct.startsWith('AUTO') ? rawAct : `AUTO // ${rawAct}`)
        : 'AUTO // LIVE';
      if (this._cache.directorAct !== actStr) {
        this._cache.directorAct = actStr;
        this.el.directorLabel.textContent = actStr;
      }
    }

    // Audio energy mini numerals
    const active = Boolean(audioFrame?.active) && !this._audioMuted;
    const subTxt = String(Math.round((active ? (audioFrame.bass || 0) : 0) * 99)).padStart(2, '0');
    const midTxt = String(Math.round((active ? (audioFrame.mid || 0) : 0) * 99)).padStart(2, '0');
    const hiTxt = String(Math.round((active ? (audioFrame.treble || 0) : 0) * 99)).padStart(2, '0');
    if (this._cache.subTxt !== subTxt) { this._cache.subTxt = subTxt; this.el.subVal.textContent = subTxt; }
    if (this._cache.midTxt !== midTxt) { this._cache.midTxt = midTxt; this.el.midVal.textContent = midTxt; }
    if (this._cache.hiTxt !== hiTxt) { this._cache.hiTxt = hiTxt; this.el.hiVal.textContent = hiTxt; }

    // 2x2 Telemetry grid readouts & alert thresholds
    const fluxStr = this._tele.flux.toFixed(2);
    const rpmStr = Math.round(this._tele.rpm).toLocaleString('en-US');
    const cohStr = this._tele.coherence.toFixed(1);
    const tempStr = this._tele.temp.toFixed(1);

    if (this._cache.fluxStr !== fluxStr) { this._cache.fluxStr = fluxStr; this.el.valFlux.textContent = fluxStr; }
    if (this._cache.rpmStr !== rpmStr) { this._cache.rpmStr = rpmStr; this.el.valRpm.textContent = rpmStr; }
    if (this._cache.cohStr !== cohStr) { this._cache.cohStr = cohStr; this.el.valCoherence.textContent = cohStr; }
    if (this._cache.tempStr !== tempStr) { this._cache.tempStr = tempStr; this.el.valTemp.textContent = tempStr; }

    this.el.cellFlux.classList.toggle('is-alert', this._tele.flux > 29);
    this.el.cellRpm.classList.toggle('is-alert', this._tele.rpm > 10500);
    this.el.cellCoherence.classList.toggle('is-alert', this._tele.coherence < 92 && this._tele.coherence >= 76);
    this.el.cellCoherence.classList.toggle('is-critical', this._tele.coherence < 76);
    this.el.cellTemp.classList.toggle('is-alert', this._tele.temp >= 65 && this._tele.temp < 112);
    this.el.cellTemp.classList.toggle('is-critical', this._tele.temp >= 112);

    // Camera azimuth & elevation
    const azm = formatAngle(stats?.camAzimuth ?? 0);
    const elv = formatAngle(stats?.camElevation ?? 0);
    const camStr = `AZM ${azm} · ELV ${elv}`;
    if (this._cache.camStr !== camStr) {
      this._cache.camStr = camStr;
      this.el.camCoords.textContent = camStr;
    }
  }

  _renderAudioCanvas(time, dt, audioFrame, morphState) {
    const ctx = this._ctx;
    if (!ctx) return;

    const W = SCOPE_W;
    const H = SCOPE_H;
    const pr = Math.round(this._palette.primary[0]);
    const pg = Math.round(this._palette.primary[1]);
    const pb = Math.round(this._palette.primary[2]);
    const ar = Math.round(this._palette.accent[0]);
    const ag = Math.round(this._palette.accent[1]);
    const ab = Math.round(this._palette.accent[2]);

    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Calibrated micro-grid backdrop
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.08)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.25); ctx.lineTo(W, H * 0.25);
    ctx.moveTo(0, H * 0.75); ctx.lineTo(W, H * 0.75);
    for (let gx = 1; gx < 6; gx++) {
      const x = Math.round((W / 6) * gx) + 0.5;
      ctx.moveTo(x, 0); ctx.lineTo(x, H);
    }
    ctx.stroke();

    // Center 0dB axis hairline
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.16)`;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(H * 0.5) + 0.5);
    ctx.lineTo(W, Math.round(H * 0.5) + 0.5);
    ctx.stroke();

    const isLive = Boolean(audioFrame?.active) && !this._audioMuted;
    const spectrum = audioFrame?.spectrum;
    const waveform = audioFrame?.waveform;
    const beatPulse = isLive ? clamp(audioFrame?.beatPulse || 0, 0, 1) : 0;
    const empPulse = clamp(morphState?.empPulse || 0, 0, 1);

    // 2. Subtle bottom energy wash on beat / EMP
    const glowPower = Math.max(beatPulse * 0.35, empPulse * 0.55);
    if (glowPower > 0.02) {
      const wash = ctx.createLinearGradient(0, H, 0, H * 0.25);
      if (empPulse > beatPulse) {
        wash.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${glowPower.toFixed(3)})`);
        wash.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
      } else {
        wash.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, ${glowPower.toFixed(3)})`);
        wash.addColorStop(1, `rgba(${pr}, ${pg}, ${pb}, 0)`);
      }
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);
    }

    // 3. 48-Bar Log-Like FFT Spectrum + Floating Peak-Hold Caps
    const padX = 4;
    const usableW = W - padX * 2;
    const slotW = usableW / BAR_COUNT;
    const barW = Math.max(2, Math.floor(slotW - 1.4));
    const maxBarH = H - 8;

    const attack = 1 - Math.exp(-30 * dt);
    const release = 1 - Math.exp(-10 * dt);

    const barGrad = ctx.createLinearGradient(0, H - 2, 0, 6);
    barGrad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.18)`);
    barGrad.addColorStop(0.55, `rgba(${pr}, ${pg}, ${pb}, 0.68)`);
    barGrad.addColorStop(0.88, `rgba(${ar}, ${ag}, ${ab}, 0.88)`);
    barGrad.addColorStop(1, 'rgba(255, 255, 255, 0.96)');

    for (let i = 0; i < BAR_COUNT; i++) {
      let target = 0;
      if (isLive && spectrum && spectrum.length > 0) {
        const range = this._barBinRanges[i];
        let acc = 0;
        let peak = 0;
        const count = Math.max(1, range.end - range.start);
        for (let b = range.start; b < range.end; b++) {
          const v = (spectrum[b] || 0) / 255;
          acc += v;
          if (v > peak) peak = v;
        }
        const avg = acc / count;
        // Blend peak & mean with mild spectral tilt so highs sparkle cleanly
        const tilt = 0.86 + (i / (BAR_COUNT - 1)) * 0.44;
        target = clamp((avg * 0.55 + peak * 0.45) * tilt, 0, 1);
      } else {
        // Subtle living standby carrier noise floor
        const envelope = Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
        target = (0.04 + 0.045 * (0.5 + 0.5 * Math.sin(time * 2.2 + i * 0.34))) * (0.35 + 0.65 * envelope);
      }

      const prev = this._barLevels[i];
      const next = prev + (target - prev) * (target > prev ? attack : release);
      this._barLevels[i] = next;

      // Peak hold with smooth gravity fall
      const prevPeak = this._barPeaks[i];
      this._barPeaks[i] = next >= prevPeak ? next : Math.max(next, prevPeak - 0.52 * dt);

      const x = Math.round(padX + i * slotW);
      const barH = Math.max(1.5, next * maxBarH);
      const y = H - 2 - barH;

      ctx.fillStyle = barGrad;
      ctx.fillRect(x, y, barW, barH);

      // Crisp floating peak-hold pixel cap
      const peakY = Math.round(H - 2 - this._barPeaks[i] * maxBarH) - 2;
      if (this._barPeaks[i] > 0.08 && peakY >= 2) {
        const hot = this._barPeaks[i] > 0.72;
        ctx.fillStyle = hot
          ? `rgba(${ar}, ${ag}, ${ab}, 0.95)`
          : `rgba(${pr}, ${pg}, ${pb}, 0.85)`;
        ctx.fillRect(x, peakY, barW, 1.5);
      }
    }

    // 4. Super-Sharp Real-Time Oscilloscope Waveform Overlay
    const midY = H * 0.48;
    const amp = H * 0.36;
    const hasWave = isLive && waveform && waveform.length > 1;
    const samples = hasWave ? waveform.length : 64;

    const traceWavePath = () => {
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const t = i / (samples - 1);
        const x = padX + t * usableW;
        let sample = 0;
        if (hasWave) {
          sample = clamp(waveform[i] || 0, -1, 1);
        } else {
          // Graceful idle quantum carrier wave
          const env = Math.sin(t * Math.PI);
          sample = (
            Math.sin(t * Math.PI * 4 - time * 2.8) * 0.14 +
            Math.sin(t * Math.PI * 10 + time * 4.2) * 0.045
          ) * env;
        }
        const y = midY - sample * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };

    // Outer phosphor glow pass
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = empPulse > 0.15
      ? `rgba(${ar}, ${ag}, ${ab}, 0.42)`
      : `rgba(${pr}, ${pg}, ${pb}, ${isLive ? 0.34 : 0.20})`;
    traceWavePath();
    ctx.stroke();

    // Inner laser-sharp core pass (pure monochrome white — zero cyan tint across all 5 palettes)
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = isLive
      ? 'rgba(255, 255, 255, 0.96)'
      : `rgba(${pr}, ${pg}, ${pb}, 0.72)`;
    traceWavePath();
    ctx.stroke();
  }

  dispose() {
    if (this._empFlashTimer !== null) {
      window.clearTimeout(this._empFlashTimer);
      this._empFlashTimer = null;
    }
    if (this._themeShiftTimer !== null) {
      window.clearTimeout(this._themeShiftTimer);
      this._themeShiftTimer = null;
    }
    if (this._toastTimer !== null) {
      window.clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    if (this._obsFlashTimer !== null) {
      window.clearTimeout(this._obsFlashTimer);
      this._obsFlashTimer = null;
    }
    for (const cleanup of this._cleanups) {
      try {
        cleanup();
      } catch (_) {
        // Ignore teardown errors
      }
    }
    this._cleanups.length = 0;
    if (this.root) {
      this.root.classList.remove('cinema-mode', 'is-overdrive', 'is-theme-shifting');
      this.root.innerHTML = '';
    }
    this.el = null;
    this._ctx = null;
  }
}
