import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FORMS, THEMES } from '../contracts.js';
import { SciFiPostShader } from '../shaders/postShader.js';

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class PostPipeline {
  constructor(renderer, scene, camera, width, height, theme = THEMES.CYAN_INDIGO) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.theme = theme || THEMES.CYAN_INDIGO;

    const w = Math.max(1, Math.floor(width || window.innerWidth || 1280));
    const h = Math.max(1, Math.floor(height || window.innerHeight || 720));
    const pr = renderer.getPixelRatio();

    // Explicit RGBA HalfFloat render target ensures clean alpha passthrough for OBS transparent mode
    const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)), {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType
    });
    rt.texture.name = 'HyperionComposer.rt1';

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);

    // 1. Base HDR Linear Scene Render Pass
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // 2. Disciplined Theme-Aware UnrealBloomPass
    const initBloomScale = this.theme.bloomScale !== undefined ? this.theme.bloomScale : 1.0;
    const initStrength = FORMS[0].bloomStrength * initBloomScale;
    const initRadius = FORMS[0].bloomRadius;
    const initThreshold = FORMS[0].bloomThreshold;

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), initStrength, initRadius, initThreshold);
    if (this.bloomPass.highPassUniforms && this.bloomPass.highPassUniforms.smoothWidth) {
      this.bloomPass.highPassUniforms.smoothWidth.value = 0.08;
    }
    this.composer.addPass(this.bloomPass);

    // 3. Custom Sci-Fi Finishing ShaderPass (Anamorphic Streak, Radial EMP, Dynamic CA, Transparent OBS Cutout)
    this.postPass = new ShaderPass(SciFiPostShader);
    this.postPass.uniforms.uResolution.value.set(w, h);
    this.postPass.material.blending = THREE.NoBlending;
    this.postPass.material.transparent = false;
    this.composer.addPass(this.postPass);

    // 4. Final ACES Filmic Tone Mapping & sRGB Output Pass (disabled cleanly in Transparent Mode)
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Smooth Aurora Theme Crossfade Targets
    this._themeFadeSpeed = 1.6;
    this._targetPrimary = new THREE.Color(this.theme.primary);
    this._targetAccent = new THREE.Color(this.theme.accent);
    this._targetOverdrive = new THREE.Color(this.theme.overdrive);
    this._targetBloomScale = initBloomScale;
    this._currentBloomScale = initBloomScale;

    this._smoothStrength = initStrength;
    this._smoothRadius = initRadius;
    this._smoothThreshold = initThreshold;
    this._prevTime = null;

    // Transparent OBS Widget Cutout State
    this._transparentMode = false;
    this._transparentClearColor = new THREE.Color(0x000000);

    // Snap initial theme colors immediately
    this.setTheme(this.theme, 0);
  }

  setSize(width, height) {
    const w = Math.max(1, Math.floor(width || 1));
    const h = Math.max(1, Math.floor(height || 1));

    if (this.renderer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    this.composer.setSize(w, h);
    this.postPass.uniforms.uResolution.value.set(w, h);
  }

  // Smooth Aurora Theme Crossfader (pass fadeSpeed <= 0 or Infinity for immediate snap)
  setTheme(theme, fadeSpeed = 1.6) {
    if (!theme) return;
    this.theme = theme;

    this._targetPrimary.set(theme.primary);
    this._targetAccent.set(theme.accent);
    this._targetOverdrive.set(theme.overdrive);
    this._targetBloomScale = theme.bloomScale !== undefined ? theme.bloomScale : 1.0;

    if (fadeSpeed <= 0 || !Number.isFinite(fadeSpeed)) {
      const u = this.postPass.uniforms;
      u.uPrimaryColor.value.copy(this._targetPrimary);
      u.uAccentColor.value.copy(this._targetAccent);
      u.uOverdriveColor.value.copy(this._targetOverdrive);
      this._currentBloomScale = this._targetBloomScale;
      this._themeFadeSpeed = 1.6;
    } else {
      this._themeFadeSpeed = fadeSpeed;
    }
  }

  // Enable/disable true transparent alpha-cutout mode for OBS / transparent widget overlays
  setTransparentMode(enabled) {
    this._transparentMode = !!enabled;

    this.postPass.uniforms.uTransparentMode.value = this._transparentMode ? 1.0 : 0.0;
    // Bypass OutputPass's opaque alpha=1 overwrite when transparent cutout is active
    this.outputPass.enabled = !this._transparentMode;

    // Clear render target cleanly to transparent black in transparent mode
    this.renderPass.clearColor = this._transparentMode ? this._transparentClearColor : null;
    this.renderPass.clearAlpha = this._transparentMode ? 0.0 : null;
  }

  update(time, morphState, audioFrame) {
    const t = time || 0.0;
    let safeDt = 0.016;
    if (this._prevTime !== null) {
      safeDt = clamp(t - this._prevTime, 0.001, 0.1);
    }
    this._prevTime = t;

    // Smoothly glide theme colors & bloomScale
    const u = this.postPass.uniforms;
    const themeAlpha = 1.0 - Math.exp(-safeDt * this._themeFadeSpeed * 2.0);
    u.uPrimaryColor.value.lerp(this._targetPrimary, themeAlpha);
    u.uAccentColor.value.lerp(this._targetAccent, themeAlpha);
    u.uOverdriveColor.value.lerp(this._targetOverdrive, themeAlpha);
    this._currentBloomScale = lerp(this._currentBloomScale, this._targetBloomScale, themeAlpha);

    const m = morphState || {};
    const a = audioFrame || {};

    const fromIdx = Number.isInteger(m.fromForm) ? clamp(m.fromForm, 0, FORMS.length - 1) : 0;
    const toIdx = Number.isInteger(m.toForm) ? clamp(m.toForm, 0, FORMS.length - 1) : 0;
    const progress = clamp(m.progress !== undefined ? m.progress : 1.0, 0.0, 1.0);

    const fromCfg = FORMS[fromIdx];
    const toCfg = FORMS[toIdx];

    const beatPulse = clamp(a.beatPulse || 0.0, 0.0, 1.0);
    const energy = clamp(a.energy || 0.0, 0.0, 1.0);
    const pulseBurst = clamp(a.bassFlash || 0.0, 0.0, 1.5);
    const voiceGlow = clamp(a.voiceGlow || 0.0, 0.0, 1.4);
    const chaos = clamp(m.chaos || 0.0, 0.0, 1.0);
    const empPulse = clamp(m.empPulse || 0.0, 0.0, 1.0);
    const empStrength = clamp(m.empStrength || 0.0, 0.0, 1.0);
    const formSeraphimWeight = (fromIdx === 4 ? (1.0 - progress) : 0.0) + (toIdx === 4 ? progress : 0.0);
    const overdrive = clamp(Math.max(m.overdrive || 0.0, formSeraphimWeight), 0.0, 1.0);

    const formBloomStrength = lerp(fromCfg.bloomStrength, toCfg.bloomStrength, progress);
    const formBloomRadius = lerp(fromCfg.bloomRadius, toCfg.bloomRadius, progress);
    const formBloomThreshold = lerp(fromCfg.bloomThreshold, toCfg.bloomThreshold, progress);

    const targetStrength = clamp(
      (formBloomStrength + beatPulse * 0.07 + pulseBurst * 0.10 + voiceGlow * 0.04 + chaos * 0.08 + empStrength * 0.22) * this._currentBloomScale,
      0.32,
      1.22
    );
    const targetRadius = clamp(formBloomRadius + pulseBurst * 0.02 + empStrength * 0.08, 0.28, 0.60);
    const targetThreshold = clamp(formBloomThreshold - pulseBurst * 0.01 - empStrength * 0.04, 0.48, 0.76);

    const bloomAlpha = 1.0 - Math.exp(-safeDt * 9.0);
    this._smoothStrength = lerp(this._smoothStrength, targetStrength, bloomAlpha);
    this._smoothRadius = lerp(this._smoothRadius, targetRadius, bloomAlpha);
    this._smoothThreshold = lerp(this._smoothThreshold, targetThreshold, bloomAlpha);

    this.bloomPass.strength = this._smoothStrength;
    this.bloomPass.radius = this._smoothRadius;
    this.bloomPass.threshold = this._smoothThreshold;

    // Pack the 2 strongest active bass radial pulses into uAudioPulseWave for restrained screen-space halo
    let pA = 0.0;
    let sA = 0.0;
    let pB = 0.0;
    let sB = 0.0;
    const pulses = a.pulses;
    if (Array.isArray(pulses)) {
      for (let i = 0; i < pulses.length; i++) {
        const slot = pulses[i];
        if (!slot || !slot.active || slot.type > 0.5 || slot.strength <= 0.02) continue;
        // Fade cleanly near spawn & screen edge
        const edgeEnv = Math.min(1.0, slot.age / 0.08) * (1.0 - Math.max(0.0, (slot.age - 0.80) / 0.20));
        const effStr = slot.strength * edgeEnv;
        if (effStr > sA) {
          pB = pA; sB = sA;
          pA = slot.age; sA = effStr;
        } else if (effStr > sB) {
          pB = slot.age; sB = effStr;
        }
      }
    }

    // Update SciFiPostShader uniforms
    u.uTime.value = t;
    u.uChaos.value = chaos;
    u.uBeatPulse.value = beatPulse;
    u.uPulseBurst.value = pulseBurst;
    u.uVoiceGlow.value = voiceGlow;
    u.uAudioPulseWave.value.set(pA, sA, pB, sB);
    u.uEmpPulse.value = empPulse;
    u.uEmpStrength.value = empStrength;
    u.uOverdrive.value = overdrive;
    u.uEnergy.value = energy;
  }

  render() {
    const u = this.postPass.uniforms;
    if (this.renderer) {
      u.uToneMappingExposure.value = this.renderer.toneMappingExposure !== undefined
        ? this.renderer.toneMappingExposure
        : 1.06;
    }
    if (this.scene) {
      u.uHasSceneAlpha.value = this.scene.background === null ? 1.0 : 0.0;
    }
    this.composer.render();
  }

  dispose() {
    this.bloomPass?.dispose();
    this.postPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
  }
}
