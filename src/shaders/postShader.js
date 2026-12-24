import * as THREE from 'three';

export const SciFiPostShader = {
  name: 'SciFiPostShader',

  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(1920.0, 1080.0) },
    uChaos: { value: 0.0 },
    uBeatPulse: { value: 0.0 },
    uPulseBurst: { value: 0.0 },
    uVoiceGlow: { value: 0.0 },
    uAudioPulseWave: { value: new THREE.Vector4(0.0, 0.0, 0.0, 0.0) }, // x: progress 0..1, y: strength, z: secondary progress, w: secondary strength
    uEmpPulse: { value: 0.0 },
    uEmpStrength: { value: 0.0 },
    uOverdrive: { value: 0.0 },
    uEnergy: { value: 0.0 },
    uTransparentMode: { value: 0.0 },
    uHasSceneAlpha: { value: 0.0 },
    uToneMappingExposure: { value: 1.06 },
    uPrimaryColor: { value: new THREE.Color('#00e5ff') },
    uAccentColor: { value: new THREE.Color('#6ff7ff') },
    uOverdriveColor: { value: new THREE.Color('#57c8ff') }
  },

  vertexShader: /* glsl */`
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uChaos;
    uniform float uBeatPulse;
    uniform float uPulseBurst;
    uniform float uVoiceGlow;
    uniform vec4 uAudioPulseWave;
    uniform float uEmpPulse;
    uniform float uEmpStrength;
    uniform float uOverdrive;
    uniform float uEnergy;
    uniform float uTransparentMode;
    uniform float uHasSceneAlpha;
    uniform float uToneMappingExposure;
    uniform vec3 uPrimaryColor;
    uniform vec3 uAccentColor;
    uniform vec3 uOverdriveColor;

    varying vec2 vUv;

    // Fast temporal micro-grain hash (clean cinema texture, zero pattern artifacts)
    float filmHash(vec2 coord, float timeSeed) {
      vec3 p3 = fract(vec3(coord.xyx) * 0.1031 + vec3(timeSeed * 0.071, timeSeed * 0.113, timeSeed * 0.059));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // Exact Three.js ACESFilmicToneMapping for transparent cutout pass (matches OutputPass 1:1)
    vec3 rrtAndOdtFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    vec3 applyAcesFilmic(vec3 col, float exposure) {
      const mat3 ACESInputMat = mat3(
        vec3(0.59719, 0.07600, 0.02840),
        vec3(0.35458, 0.90834, 0.13383),
        vec3(0.04823, 0.01566, 0.83777)
      );
      const mat3 ACESOutputMat = mat3(
        vec3( 1.60475, -0.10208, -0.00327),
        vec3(-0.53108,  1.10813, -0.07276),
        vec3(-0.07367, -0.00605,  1.07602)
      );
      vec3 c = col * (exposure / 0.6);
      c = ACESInputMat * c;
      c = rrtAndOdtFit(c);
      c = ACESOutputMat * c;
      return clamp(c, 0.0, 1.0);
    }

    // Exact IEC 61966-2-1 linear-to-sRGB transfer OETF
    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = pow(max(c, vec3(0.000001)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    // Helper for bright-pass extraction in anamorphic cinema lens streak
    float brightPassLuma(vec2 sampleUv) {
      vec3 c = texture2D(tDiffuse, clamp(sampleUv, vec2(0.002), vec2(0.998))).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      return smoothstep(0.58, 1.65, l) * l;
    }

    void main() {
      vec2 uv = vUv;
      float aspect = uResolution.x / max(uResolution.y, 1.0);

      vec2 centered = uv - vec2(0.5);
      vec2 aspectPos = vec2(centered.x * aspect, centered.y);
      float dist = length(aspectPos);
      vec2 radialDir = dist > 0.0001 ? normalize(centered) : vec2(0.0);

      // --- 1. RADIAL EMP SHOCKWAVE RING ---
      vec2 refractedUv = uv;
      float empWaveEnergy = 0.0;
      float empRimGlow = 0.0;
      float empTrailGlow = 0.0;
      float empEnv = 0.0;

      if (uEmpPulse > 0.001) {
        float pulseClamped = clamp(uEmpPulse, 0.0, 1.0);
        float edgeFade = smoothstep(0.0, 0.05, pulseClamped) * (1.0 - smoothstep(0.86, 1.0, pulseClamped));
        empEnv = uEmpStrength > 0.001 ? uEmpStrength * edgeFade : sin(pulseClamped * 3.14159265);

        float maxRadius = length(vec2(0.5 * aspect, 0.5)) * 1.18;
        float waveRadius = pulseClamped * maxRadius;
        float ringDelta = dist - waveRadius;

        float waveWidth = mix(0.048, 0.105, pulseClamped);
        float normDelta = ringDelta / max(waveWidth, 0.001);
        float waveBell = exp(-normDelta * normDelta);

        float lensDisplacement = sin(normDelta * 3.6) * waveBell * 0.032 * empEnv;
        refractedUv = uv - radialDir * lensDisplacement;

        float rimNorm = ringDelta / 0.017;
        empRimGlow = exp(-rimNorm * rimNorm) * empEnv;

        float trailDelta = (dist - max(0.0, waveRadius - 0.085)) / 0.032;
        empTrailGlow = exp(-trailDelta * trailDelta) * 0.42 * empEnv;

        empWaveEnergy = waveBell * empEnv;
      }

      // --- 1B. RESTRAINED AUDIO PULSE MICRO-REFRACTION & HALO WAVE ---
      float audioWaveRim = 0.0;
      float audioWaveEnergy = 0.0;
      float maxScreenR = length(vec2(0.5 * aspect, 0.5)) * 1.10;
      if (uAudioPulseWave.y > 0.004) {
        float pA = clamp(uAudioPulseWave.x, 0.0, 1.0);
        float sA = clamp(uAudioPulseWave.y, 0.0, 1.25);
        float wR = pA * maxScreenR;
        float dA = dist - wR;
        float wWidth = mix(0.038, 0.088, pA);
        float nA = dA / wWidth;
        float bellA = exp(-nA * nA);
        refractedUv -= radialDir * (sin(nA * 3.1) * bellA * 0.0085 * sA);
        audioWaveRim += exp(-pow(dA / 0.022, 2.0)) * sA;
        audioWaveEnergy += bellA * sA;
      }
      if (uAudioPulseWave.w > 0.004) {
        float pB = clamp(uAudioPulseWave.z, 0.0, 1.0);
        float sB = clamp(uAudioPulseWave.w, 0.0, 1.25);
        float wRB = pB * maxScreenR;
        float dB = dist - wRB;
        float wWidthB = mix(0.038, 0.088, pB);
        float nB = dB / wWidthB;
        float bellB = exp(-nB * nB);
        refractedUv -= radialDir * (sin(nB * 3.1) * bellB * 0.0065 * sB);
        audioWaveRim += exp(-pow(dB / 0.024, 2.0)) * sB * 0.85;
        audioWaveEnergy += bellB * sB * 0.85;
      }

      // --- 2. DYNAMIC CHROMATIC ABERRATION ---
      float caStrength = 0.0012
        + uChaos * 0.0068
        + uBeatPulse * 0.0022
        + uPulseBurst * 0.0032
        + audioWaveEnergy * 0.0048
        + uEmpStrength * 0.0065
        + empWaveEnergy * 0.0135;

      float radialCaMask = smoothstep(0.05, 0.92, dist) + empWaveEnergy * 1.35;
      vec2 caOffset = radialDir * caStrength * radialCaMask;

      vec2 uvR = clamp(refractedUv + caOffset, vec2(0.001), vec2(0.999));
      vec2 uvG = clamp(refractedUv, vec2(0.001), vec2(0.999));
      vec2 uvB = clamp(refractedUv - caOffset, vec2(0.001), vec2(0.999));

      vec4 centerSample = texture2D(tDiffuse, uvG);
      float rChan = texture2D(tDiffuse, uvR).r;
      float gChan = centerSample.g;
      float bChan = texture2D(tDiffuse, uvB).b;
      vec3 color = vec3(rChan, gChan, bChan);

      // --- 3. CINEMA ANAMORPHIC HORIZONTAL LENS STREAK (5 Bright-Pass Taps) ---
      float dStreakY = (uv.y - 0.5) * 4.4;
      float streakVertEnv = exp(-dStreakY * dStreakY);
      if (streakVertEnv > 0.01) {
        float stepScale = 1.0 / max(aspect, 0.85);
        float tap0 = brightPassLuma(refractedUv + vec2(-0.145 * stepScale, 0.0)) * 0.14;
        float tap1 = brightPassLuma(refractedUv + vec2(-0.068 * stepScale, 0.0)) * 0.24;
        float tap2 = brightPassLuma(refractedUv) * 0.28;
        float tap3 = brightPassLuma(refractedUv + vec2( 0.068 * stepScale, 0.0)) * 0.24;
        float tap4 = brightPassLuma(refractedUv + vec2( 0.145 * stepScale, 0.0)) * 0.14;

        float streakSum = tap0 + tap1 + tap2 + tap3 + tap4;
        float horizEnv = 1.0 - smoothstep(0.12, 0.62, abs(uv.x - 0.5));

        // Disciplined white-theme damping so PURE_WHITE stays pristine & never washes out
        float minPrim = min(uPrimaryColor.r, min(uPrimaryColor.g, uPrimaryColor.b));
        float whiteDamp = mix(1.0, 0.45, smoothstep(0.55, 0.80, minPrim));

        float streakDrive = (0.075 + uEnergy * 0.11 + uBeatPulse * 0.14 + uPulseBurst * 0.24 + uVoiceGlow * 0.08 + uChaos * 0.24 + uEmpStrength * 0.34) * whiteDamp;
        vec3 streakHue = mix(uPrimaryColor, uAccentColor, 0.42);
        color += streakHue * streakSum * streakVertEnv * horizEnv * streakDrive;
      }

      // --- 4. ADDITIVE ELECTRIC EMP & AUDIO PULSE CHROMATIC RIM WAVE ---
      if (audioWaveRim > 0.001) {
        float minPrimW = min(uPrimaryColor.r, min(uPrimaryColor.g, uPrimaryColor.b));
        float whitePulseDamp = mix(1.0, 0.38, smoothstep(0.55, 0.80, minPrimW));
        vec3 pulseRimCol = mix(uPrimaryColor, uAccentColor, 0.55);
        color += pulseRimCol * audioWaveRim * 0.17 * whitePulseDamp;
      }

      if (empRimGlow + empTrailGlow > 0.0005) {
        vec3 shockPrimary = mix(uPrimaryColor, uOverdriveColor, clamp(uOverdrive * 0.8 + 0.18, 0.0, 1.0));
        vec3 shockAccent = mix(uAccentColor, uOverdriveColor, 0.55);

        float angle = atan(aspectPos.y, aspectPos.x);
        float arcShimmer = 0.82 + 0.18 * sin(angle * 10.0 - uTime * 9.0);

        vec3 empTint = shockPrimary * empRimGlow * 0.48 + shockAccent * empTrailGlow * 0.34;
        color += empTint * arcShimmer;
      }

      color = max(color, vec3(0.0));

      // --- 5. TRANSPARENT ALPHA-CUTOUT MODE (OBS / Widget Overlay) vs NORMAL CINEMA MODE ---
      if (uTransparentMode > 0.5) {
        // Compute silky feathered luminance-driven optical alpha on linear HDR color
        // (Zero dark vignette / zero scanlines / zero grain -> pure void stays exact 0.0!)
        float peak = max(color.r, max(color.g, color.b));
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        float energyAlpha = smoothstep(0.015, 0.28, max(peak, luma * 1.15));

        // When scene.background is null, preserve dark solid obsidian/titanium silhouette cleanly
        if (uHasSceneAlpha > 0.5) {
          float solidAlpha = smoothstep(0.35, 0.95, centerSample.a) * 0.96;
          energyAlpha = max(energyAlpha, solidAlpha);
        }
        float outAlpha = clamp(energyAlpha, 0.0, 1.0);

        // Inline ACES Filmic tone mapping + sRGB transfer (OutputPass is bypassed in transparent mode!)
        vec3 mapped = applyAcesFilmic(color, uToneMappingExposure);
        vec3 srgbCol = linearToSrgb(mapped);

        // Clean premultiplied-safe void cutoff prevents dark background veil over OBS video feeds
        srgbCol *= smoothstep(0.0, 0.035, outAlpha);

        gl_FragColor = vec4(srgbCol, outAlpha);
        return;
      }

      // --- NORMAL FULLSCREEN CINEMA FINISHING (Passed to OutputPass) ---
      float vigMask = smoothstep(0.42, 1.36, dist);
      float vignette = 1.0 - vigMask * mix(0.38, 0.46, clamp(uOverdrive, 0.0, 1.0));
      color *= vignette;

      // Ultra-fine precision scanline sheen (0.022 max -> razor crisp!)
      float scanWave = 0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159265);
      color *= 1.0 - (1.0 - scanWave) * 0.022;

      // Luminance-aware cinema micro-grain
      float grain = filmHash(gl_FragCoord.xy, fract(uTime * 23.7)) - 0.5;
      float lumaNormal = dot(color, vec3(0.2126, 0.7152, 0.0722));
      float grainAmt = mix(0.0045, 0.0105, clamp(lumaNormal * 2.5, 0.0, 1.0));
      color += vec3(grain * grainAmt);

      color = max(color, vec3(0.0));
      gl_FragColor = vec4(color, 1.0);
    }
  `
};
