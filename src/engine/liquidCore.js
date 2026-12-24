import * as THREE from 'three';
import { FORMS, THEMES } from '../contracts.js';
import {
  CORE_VERTEX_SHADER,
  CORE_FRAGMENT_SHADER,
  CORONA_VERTEX_SHADER,
  CORONA_FRAGMENT_SHADER,
  PORTAL_VERTEX_SHADER,
  PORTAL_FRAGMENT_SHADER,
  createCoreUniforms,
  createCoronaUniforms,
  createPortalUniforms
} from '../shaders/coreShader.js';

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Per-form non-uniform core scale targets:
// 0 SINGULARITY (1.22 sphere), 1 STARGATE (0.22 collapsed pulsar),
// 2 HYPERCUBE (1.06 crystal cube), 3 HELIX (0.44 x 1.85 x 0.44 tall vertical spindle),
// 4 SERAPHIM (1.12 blazing compact reactor)
const FORM_SCALES = [
  [1.22, 1.22, 1.22],
  [0.22, 0.22, 0.22],
  [1.06, 1.06, 1.06],
  [0.44, 1.85, 0.44],
  [1.12, 1.12, 1.12]
];

export class LiquidCore {
  constructor(scene, theme = THEMES.CYAN_INDIGO, options = {}) {
    this.scene = scene;
    this.theme = theme || THEMES.CYAN_INDIGO;
    this.ecoMode = Boolean(options && options.ecoMode);

    this.group = new THREE.Group();
    this.group.name = 'LiquidCoreRoot';

    this.corePivot = new THREE.Group();
    this.corePivot.name = 'LiquidCorePivot';
    this.group.add(this.corePivot);

    // 1. Central Shape-Shifting Sculptural Singularity Core
    this.coreGeometry = new THREE.IcosahedronGeometry(1.0, this.ecoMode ? 28 : 56);
    this.coreUniforms = createCoreUniforms(this.theme);
    const initOpacity = this.theme.coreOpacity !== undefined ? this.theme.coreOpacity : 1.0;
    this.coreMaterial = new THREE.ShaderMaterial({
      uniforms: this.coreUniforms,
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      side: THREE.FrontSide,
      transparent: initOpacity < 0.992,
      depthWrite: true,
      depthTest: true
    });

    this.coreMesh = new THREE.Mesh(this.coreGeometry, this.coreMaterial);
    this.coreMesh.name = 'LiquidCoreSingularity';
    this.coreMesh.renderOrder = 1;
    this.corePivot.add(this.coreMesh);

    // 2. Volumetric Fresnel Corona Halo (BackSide additive rim — zero haze over core front)
    this.coronaGeometry = new THREE.SphereGeometry(1.42, this.ecoMode ? 28 : 48, this.ecoMode ? 28 : 48);
    this.coronaUniforms = createCoronaUniforms(this.theme);
    this.coronaMaterial = new THREE.ShaderMaterial({
      uniforms: this.coronaUniforms,
      vertexShader: CORONA_VERTEX_SHADER,
      fragmentShader: CORONA_FRAGMENT_SHADER,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    });

    this.coronaMesh = new THREE.Mesh(this.coronaGeometry, this.coronaMaterial);
    this.coronaMesh.name = 'LiquidCoreCorona';
    this.coronaMesh.renderOrder = 2;
    this.corePivot.add(this.coronaMesh);

    // 3. Stargate Event-Horizon Hollow Portal Ring (Form 1 ONLY, r = 2.18..3.12)
    this.portalGeometry = new THREE.RingGeometry(2.18, 3.12, 96, 4);
    this.portalUniforms = createPortalUniforms(this.theme);
    this.portalMaterial = new THREE.ShaderMaterial({
      uniforms: this.portalUniforms,
      vertexShader: PORTAL_VERTEX_SHADER,
      fragmentShader: PORTAL_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending
    });

    this.portalMesh = new THREE.Mesh(this.portalGeometry, this.portalMaterial);
    this.portalMesh.name = 'StargateEventHorizon';
    this.portalMesh.visible = false;
    this.portalMesh.renderOrder = 3;
    this.group.add(this.portalMesh);

    // Smooth Aurora Theme Crossfade Targets
    this._themeFadeSpeed = 1.6;
    this._targetMetalDark = new THREE.Color(this.theme.metalDark);
    this._targetMetalSpec = new THREE.Color(this.theme.metalSpec);
    this._targetPrimary = new THREE.Color(this.theme.primary);
    this._targetSecondary = new THREE.Color(this.theme.secondary);
    this._targetAccent = new THREE.Color(this.theme.accent);
    this._targetOverdrive = new THREE.Color(this.theme.overdrive);
    this._targetGlassClarity = this.theme.glassClarity !== undefined ? this.theme.glassClarity : 0.22;
    this._targetCoreOpacity = initOpacity;

    // Smoothed kinetic & audio state
    this._smoothBass = 0.0;
    this._smoothMid = 0.0;
    this._smoothTreble = 0.0;
    this._smoothEnergy = 0.0;
    this._smoothBeat = 0.0;
    this._smoothPulseBurst = 0.0;
    this._smoothVoiceGlow = 0.0;
    this._smoothPointerX = 0.0;
    this._smoothPointerY = 0.0;
    this._smoothScaleVec = new THREE.Vector3(...FORM_SCALES[0]);
    this._spinAngleY = 0.0;
    this._spinAngleX = 0.0;
    this._flowPhase = 0.0;
    this._formWeights = new Float32Array(5);

    this.corePivot.scale.copy(this._smoothScaleVec);
    if (this.scene) {
      this.scene.add(this.group);
    }
  }

  // Smooth Aurora Theme Crossfader (zero instant snap; pass fadeSpeed <= 0 or Infinity to snap immediately)
  setTheme(theme, fadeSpeed = 1.6) {
    if (!theme) return;
    this.theme = theme;

    this._targetMetalDark.set(theme.metalDark);
    this._targetMetalSpec.set(theme.metalSpec);
    this._targetPrimary.set(theme.primary);
    this._targetSecondary.set(theme.secondary);
    this._targetAccent.set(theme.accent);
    this._targetOverdrive.set(theme.overdrive);
    this._targetGlassClarity = theme.glassClarity !== undefined ? theme.glassClarity : 0.22;
    this._targetCoreOpacity = theme.coreOpacity !== undefined ? theme.coreOpacity : 1.0;

    if (fadeSpeed <= 0 || !Number.isFinite(fadeSpeed)) {
      this._snapThemeUniforms();
      this._themeFadeSpeed = 1.6;
    } else {
      this._themeFadeSpeed = fadeSpeed;
    }
  }

  _snapThemeUniforms() {
    this.coreUniforms.uMetalDark.value.copy(this._targetMetalDark);
    this.coreUniforms.uMetalSpec.value.copy(this._targetMetalSpec);
    this.coreUniforms.uPrimaryColor.value.copy(this._targetPrimary);
    this.coreUniforms.uSecondaryColor.value.copy(this._targetSecondary);
    this.coreUniforms.uAccentColor.value.copy(this._targetAccent);
    this.coreUniforms.uOverdriveColor.value.copy(this._targetOverdrive);
    this.coreUniforms.uGlassClarity.value = this._targetGlassClarity;
    this.coreUniforms.uCoreOpacity.value = this._targetCoreOpacity;

    this.coronaUniforms.uGlassClarity.value = this._targetGlassClarity;
    this.coronaUniforms.uPrimaryColor.value.copy(this._targetPrimary);
    this.coronaUniforms.uSecondaryColor.value.copy(this._targetSecondary);
    this.coronaUniforms.uOverdriveColor.value.copy(this._targetOverdrive);

    this.portalUniforms.uPrimaryColor.value.copy(this._targetPrimary);
    this.portalUniforms.uSecondaryColor.value.copy(this._targetSecondary);
    this.portalUniforms.uAccentColor.value.copy(this._targetAccent);

    this._syncTransparencyState(this._targetCoreOpacity);
  }

  _syncTransparencyState(currentOpacity) {
    const wantTransparent = currentOpacity < 0.992;
    if (this.coreMaterial.transparent !== wantTransparent) {
      this.coreMaterial.transparent = wantTransparent;
      this.coreMaterial.depthWrite = true;
      this.coreMaterial.needsUpdate = true;
    }
  }

  _updateThemeCrossfade(dt) {
    const alpha = 1.0 - Math.exp(-dt * this._themeFadeSpeed * 2.0);
    const cu = this.coreUniforms;

    cu.uMetalDark.value.lerp(this._targetMetalDark, alpha);
    cu.uMetalSpec.value.lerp(this._targetMetalSpec, alpha);
    cu.uPrimaryColor.value.lerp(this._targetPrimary, alpha);
    cu.uSecondaryColor.value.lerp(this._targetSecondary, alpha);
    cu.uAccentColor.value.lerp(this._targetAccent, alpha);
    cu.uOverdriveColor.value.lerp(this._targetOverdrive, alpha);
    cu.uGlassClarity.value = lerp(cu.uGlassClarity.value, this._targetGlassClarity, alpha);
    cu.uCoreOpacity.value = lerp(cu.uCoreOpacity.value, this._targetCoreOpacity, alpha);

    this._syncTransparencyState(cu.uCoreOpacity.value);

    const hu = this.coronaUniforms;
    hu.uGlassClarity.value = cu.uGlassClarity.value;
    hu.uPrimaryColor.value.copy(cu.uPrimaryColor.value);
    hu.uSecondaryColor.value.copy(cu.uSecondaryColor.value);
    hu.uOverdriveColor.value.copy(cu.uOverdriveColor.value);

    const pu = this.portalUniforms;
    pu.uPrimaryColor.value.copy(cu.uPrimaryColor.value);
    pu.uSecondaryColor.value.copy(cu.uSecondaryColor.value);
    pu.uAccentColor.value.copy(cu.uAccentColor.value);
  }

  update(time, dt, morphState, audioFrame) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    const m = morphState || {};
    const a = audioFrame || {};

    // Smoothly glide palette colors & translucency
    this._updateThemeCrossfade(safeDt);

    const fromIdx = Number.isInteger(m.fromForm) ? Math.max(0, Math.min(FORMS.length - 1, m.fromForm)) : 0;
    const toIdx = Number.isInteger(m.toForm) ? Math.max(0, Math.min(FORMS.length - 1, m.toForm)) : 0;
    const progress = clamp01(m.progress !== undefined ? m.progress : 1.0);

    const fromCfg = FORMS[fromIdx];
    const toCfg = FORMS[toIdx];

    this._formWeights.fill(0.0);
    if (fromIdx === toIdx) {
      this._formWeights[toIdx] = 1.0;
    } else {
      this._formWeights[fromIdx] = 1.0 - progress;
      this._formWeights[toIdx] = progress;
    }

    const wSing = this._formWeights[0];
    const wGate = this._formWeights[1];
    const wCube = this._formWeights[2];
    const wHelix = this._formWeights[3];
    const wSera = this._formWeights[4];

    // Fluid audio envelope smoothing
    const rawBass = clamp01(a.bass || 0.0);
    const rawMid = clamp01(a.mid || 0.0);
    const rawTreble = clamp01(a.treble || 0.0);
    const rawEnergy = clamp01(a.energy || 0.0);
    const rawBeat = clamp01(a.beatPulse || 0.0);
    const rawPulseBurst = Math.max(0.0, Math.min(1.5, a.bassFlash || 0.0));
    const rawVoiceGlow = Math.max(0.0, Math.min(1.4, a.voiceGlow || 0.0));

    const attackAlpha = 1.0 - Math.exp(-safeDt * 18.0);
    const releaseAlpha = 1.0 - Math.exp(-safeDt * 5.5);
    const burstAtk = 1.0 - Math.exp(-safeDt * 28.0);
    const burstRel = 1.0 - Math.exp(-safeDt * 4.8);
    const voiceAtk = 1.0 - Math.exp(-safeDt * 10.0);
    const voiceRel = 1.0 - Math.exp(-safeDt * 3.6);

    this._smoothBass += (rawBass - this._smoothBass) * (rawBass > this._smoothBass ? attackAlpha : releaseAlpha);
    this._smoothMid += (rawMid - this._smoothMid) * (rawMid > this._smoothMid ? attackAlpha : releaseAlpha);
    this._smoothTreble += (rawTreble - this._smoothTreble) * (rawTreble > this._smoothTreble ? attackAlpha : releaseAlpha);
    this._smoothEnergy += (rawEnergy - this._smoothEnergy) * (rawEnergy > this._smoothEnergy ? attackAlpha : releaseAlpha);
    this._smoothBeat += (rawBeat - this._smoothBeat) * (rawBeat > this._smoothBeat ? attackAlpha : releaseAlpha);
    this._smoothPulseBurst += (rawPulseBurst - this._smoothPulseBurst) * (rawPulseBurst > this._smoothPulseBurst ? burstAtk : burstRel);
    this._smoothVoiceGlow += (rawVoiceGlow - this._smoothVoiceGlow) * (rawVoiceGlow > this._smoothVoiceGlow ? voiceAtk : voiceRel);

    const ptrAlpha = 1.0 - Math.exp(-safeDt * 6.5);
    this._smoothPointerX += ((m.pointerNdcX || 0.0) - this._smoothPointerX) * ptrAlpha;
    this._smoothPointerY += ((m.pointerNdcY || 0.0) - this._smoothPointerY) * ptrAlpha;

    const chaos = clamp01(m.chaos || 0.0);
    const empPulse = clamp01(m.empPulse || 0.0);
    const empStrength = clamp01(m.empStrength || 0.0);
    const overdrive = clamp01(Math.max(m.overdrive || 0.0, wSera));

    const spikeIntensity = lerp(fromCfg.spikeIntensity, toCfg.spikeIntensity, progress);
    const crackIntensity = lerp(fromCfg.crackIntensity, toCfg.crackIntensity, progress);
    const spinRate = lerp(fromCfg.spinRate, toCfg.spinRate, progress);

    // Monotonic fluid flow phase (never uTime * audio -> zero rewind jitter!)
    this._flowPhase += safeDt * (1.0 + this._smoothEnergy * 0.48 + this._smoothBeat * 0.28 + this._smoothPulseBurst * 0.72 + this._smoothVoiceGlow * 0.32 + chaos * 0.85);

    // --- 1. RADICAL NON-UNIFORM SCALE MORPHING ---
    const targetSX =
      FORM_SCALES[0][0] * wSing +
      FORM_SCALES[1][0] * wGate +
      FORM_SCALES[2][0] * wCube +
      FORM_SCALES[3][0] * wHelix +
      FORM_SCALES[4][0] * wSera;
    const targetSY =
      FORM_SCALES[0][1] * wSing +
      FORM_SCALES[1][1] * wGate +
      FORM_SCALES[2][1] * wCube +
      FORM_SCALES[3][1] * wHelix +
      FORM_SCALES[4][1] * wSera;
    const targetSZ =
      FORM_SCALES[0][2] * wSing +
      FORM_SCALES[1][2] * wGate +
      FORM_SCALES[2][2] * wCube +
      FORM_SCALES[3][2] * wHelix +
      FORM_SCALES[4][2] * wSera;

    const scaleAlpha = 1.0 - Math.exp(-safeDt * 7.5);
    this._smoothScaleVec.x = lerp(this._smoothScaleVec.x, targetSX, scaleAlpha);
    this._smoothScaleVec.y = lerp(this._smoothScaleVec.y, targetSY, scaleAlpha);
    this._smoothScaleVec.z = lerp(this._smoothScaleVec.z, targetSZ, scaleAlpha);

    // Core reactive scale burst: ~22% smooth punch on bass drum onset + J.A.R.V.I.S. vocal breathing
    const dynamicPulse = 1.0
      + this._smoothBass * 0.055
      + this._smoothBeat * 0.035
      + Math.min(0.26, this._smoothPulseBurst * 0.215)
      + Math.min(0.11, this._smoothVoiceGlow * 0.075)
      + empStrength * 0.075
      + Math.sin(time * 1.9) * 0.010;

    this.corePivot.scale.set(
      this._smoothScaleVec.x * dynamicPulse,
      this._smoothScaleVec.y * dynamicPulse,
      this._smoothScaleVec.z * dynamicPulse
    );

    const coronaPulse = 1.0
      + this._smoothMid * 0.045
      + this._smoothBeat * 0.04
      + Math.min(0.24, this._smoothPulseBurst * 0.19)
      + Math.min(0.20, this._smoothVoiceGlow * 0.16)
      + overdrive * 0.06
      + wGate * 0.65;
    this.coronaMesh.scale.setScalar(coronaPulse);

    // --- 2. FORM-AWARE CORE ROTATION ---
    const effectiveSpin = spinRate * (0.42 + this._smoothEnergy * 0.32 + chaos * 0.85);
    this._spinAngleY += safeDt * effectiveSpin;
    this._spinAngleX += safeDt * (0.14 * spinRate + wCube * 0.22);

    const uprightLock = 1.0 - wHelix * 0.92;
    this.coreMesh.rotation.y = this._spinAngleY + this._smoothPointerX * 0.30 * uprightLock;
    this.coreMesh.rotation.x = (Math.sin(this._spinAngleX) * (0.22 + wCube * 0.25) - this._smoothPointerY * 0.26) * uprightLock;
    this.coreMesh.rotation.z = (Math.cos(time * 0.45) * 0.12 + wCube * 0.38) * uprightLock;

    this.coronaMesh.rotation.y = -this._spinAngleY * 0.32;
    this.coronaMesh.rotation.z = this._spinAngleX * 0.18 * uprightLock;

    // --- 3. STARGATE HOLLOW EVENT-HORIZON PORTAL RING (FORM 1 ONLY) ---
    const portalAlpha = THREE.MathUtils.smoothstep(wGate, 0.08, 0.90);
    this.portalMesh.visible = portalAlpha > 0.002;
    if (this.portalMesh.visible) {
      const portalScale = 0.88 + portalAlpha * 0.12 + this._smoothBeat * 0.025 + this._smoothPulseBurst * 0.045 + empStrength * 0.04;
      this.portalMesh.scale.setScalar(portalScale);
      this.portalMesh.rotation.z = time * 0.18;
      this.portalMesh.rotation.y = this._smoothPointerX * 0.12;
      this.portalMesh.rotation.x = -this._smoothPointerY * 0.10;

      const pu = this.portalUniforms;
      pu.uTime.value = time;
      pu.uFlowPhase.value = this._flowPhase;
      pu.uPortalAlpha.value = portalAlpha;
      pu.uEnergy.value = this._smoothEnergy;
      pu.uMid.value = this._smoothMid;
      pu.uBeatPulse.value = this._smoothBeat;
      pu.uVoiceGlow.value = this._smoothVoiceGlow;
      pu.uEmpStrength.value = empStrength;

      const pulses = a.pulses;
      const pArr = pu.uAudioPulses.value;
      for (let i = 0; i < 3; i++) {
        const slot = pulses && pulses[i];
        if (slot && slot.active && slot.strength > 0.001) {
          pArr[i].set(slot.radius, slot.strength, slot.type, slot.age);
        } else {
          pArr[i].set(0, 0, 0, 1);
        }
      }
    }

    // --- 4. UPDATE CORE & CORONA UNIFORMS ---
    const cu = this.coreUniforms;
    cu.uTime.value = time;
    cu.uFlowPhase.value = this._flowPhase;
    cu.uFormA.value.set(wSing, wGate, wCube, wHelix);
    cu.uFormSeraphim.value = wSera;
    cu.uSpikeIntensity.value = spikeIntensity;
    cu.uCrackIntensity.value = crackIntensity;
    cu.uBass.value = this._smoothBass;
    cu.uMid.value = this._smoothMid;
    cu.uTreble.value = this._smoothTreble;
    cu.uEnergy.value = this._smoothEnergy;
    cu.uBeatPulse.value = this._smoothBeat;
    cu.uPulseBurst.value = this._smoothPulseBurst;
    cu.uVoiceGlow.value = this._smoothVoiceGlow;
    cu.uChaos.value = chaos;
    cu.uOverdrive.value = overdrive;
    cu.uEmpPulse.value = empPulse;
    cu.uEmpStrength.value = empStrength;
    cu.uPointer.value.set(this._smoothPointerX, this._smoothPointerY);

    const hu = this.coronaUniforms;
    hu.uTime.value = time;
    hu.uFlowPhase.value = this._flowPhase;
    hu.uEnergy.value = this._smoothEnergy;
    hu.uMid.value = this._smoothMid;
    hu.uBeatPulse.value = this._smoothBeat;
    hu.uPulseBurst.value = this._smoothPulseBurst;
    hu.uVoiceGlow.value = this._smoothVoiceGlow;
    hu.uChaos.value = chaos;
    hu.uOverdrive.value = overdrive;
    hu.uEmpPulse.value = empPulse;
    hu.uEmpStrength.value = empStrength;
  }

  dispose() {
    if (this.scene && this.group) {
      this.scene.remove(this.group);
    }
    this.coreGeometry?.dispose();
    this.coreMaterial?.dispose();
    this.coronaGeometry?.dispose();
    this.coronaMaterial?.dispose();
    this.portalGeometry?.dispose();
    this.portalMaterial?.dispose();
  }
}
