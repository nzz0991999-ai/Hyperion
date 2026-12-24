// HYPERION // QUANTUM NANITE CORE (v3.0)
// Zero-Stutter Monotonic-Phase GPU Shaders: 160K Nanites, Filaments, Quantum Dust, & Volumetric Cosmic Nebula

export const NANITE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosFrom;
  attribute vec3 aPosTo;
  attribute vec4 aSeed; // x: morph delay 0..1, y: base size 0.62..2.40, z: energy role 0..1, w: band/layer ID 0..1

  uniform float uTime;
  uniform float uDiscPhase;
  uniform float uRimPhase;
  uniform float uWarpPhase;
  uniform float uHaloPhase;
  uniform float uWavePhase;
  uniform float uHelixAngle;

  uniform float uProgress;
  uniform float uChaos;
  uniform float uPixelRatio;
  uniform float uViewportScale;
  uniform float uParticleScale;

  uniform float uBass;
  uniform float uMid;
  uniform float uTreble;
  uniform float uEnergy;
  uniform float uBeatPulse;
  uniform float uPulseBurst;
  uniform float uVoiceGlow;
  uniform vec4 uAudioPulses[3]; // x: radius, y: strength, z: type (0=bass, 1=voice), w: age 0..1
  uniform float uOverdrive;
  uniform float uEmpPulse;
  uniform float uEmpStrength;

  uniform vec4 uFormWeights0; // x: Singularity, y: Stargate, z: Hypercube, w: Helix
  uniform float uFormWeight4; // Seraphim

  uniform vec3 uPointer;      // Local-space 3D pointer position on camera plane
  uniform vec3 uCamDir;       // Local-space camera view direction
  uniform float uPointerSpeed;
  uniform float uPointerActive;

  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorAccent;
  uniform vec3 uColorOverdrive;
  uniform float uGlassClarity;
  uniform float uBloomScale;
  uniform float uAlphaScale;

  varying vec3 vColor;
  varying vec3 vRimColor;
  varying float vAlpha;
  varying float vGlint;

  const float PI = 3.14159265;
  const float TAU = 6.28318530;

  vec3 safeNormalize(vec3 v) {
    float len = length(v);
    return len > 0.0001 ? v / len : vec3(0.0, 1.0, 0.0);
  }

  // Analytical divergence-free 3D trigonometric curl field (2 octaves)
  vec3 curlField(vec3 p) {
    float sx = sin(p.x), cx = cos(p.x);
    float sy = sin(p.y), cy = cos(p.y);
    float sz = sin(p.z), cz = cos(p.z);

    vec3 c1 = vec3(
      -sx * sy - cz * cx,
      -sy * sz - cx * cy,
      -sz * sx - cy * cz
    );

    vec3 q = p * 2.03 + vec3(1.73, -2.41, 3.17);
    float qsx = sin(q.x), qcx = cos(q.x);
    float qsy = sin(q.y), qcy = cos(q.y);
    float qsz = sin(q.z), qcz = cos(q.z);

    vec3 c2 = vec3(
      -qsx * qsy - qcz * qcx,
      -qsy * qsz - qcx * qcy,
      -qsz * qsx - qcy * qcz
    );

    return c1 * 0.68 + c2 * 0.32;
  }

  vec3 rotateY(vec3 p, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  vec3 rotateZ(vec3 p, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  }

  vec3 rotateAxis(vec3 p, vec3 axis, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1.0 - c);
  }

  void main() {
    // 1. Staggered per-particle morph timing so megastructures shatter & reassemble organically
    float delay = aSeed.x * 0.28;
    float localT = clamp((uProgress - delay) / 0.72, 0.0, 1.0);

    // Smooth C1 ease-in-out with crisp mechanical spring overshoot on arrival
    float baseEase = smoothstep(0.0, 0.84, localT);
    float overshootPhase = clamp((localT - 0.50) / 0.50, 0.0, 1.0);
    float overshootEnv = sin(overshootPhase * PI);
    float springBump = overshootEnv * overshootEnv * 0.062;
    float morphT = mix(baseEase, baseEase + springBump, smoothstep(0.0, 0.15, uChaos + 0.25));

    vec3 pos = mix(aPosFrom, aPosTo, morphT);

    // 2. Mid-morph curl vortex swarm shattering & spiral reassembly
    float localArc = sin(localT * PI);
    float chaosBoost = 0.42 + 0.88 * uChaos;
    float vortexAmp = localArc * chaosBoost * (1.0 + uBass * 0.32);

    if (vortexAmp > 0.0005) {
      float preR = length(pos);
      float swirlAngle = vortexAmp * (2.25 - 0.14 * clamp(preR, 0.0, 6.5) + 0.85 * aSeed.x);
      pos = rotateY(pos, swirlAngle);

      vec3 twistAxis = normalize(vec3(0.30, 0.91, -0.28));
      pos = rotateAxis(pos, twistAxis, vortexAmp * (0.62 * (aSeed.w - 0.5)));

      vec3 curlSample = pos * 0.58 + vec3(uTime * 0.55, -uTime * 0.46, uTime * 0.40) + vec3(aSeed.w * 2.1);
      pos += curlField(curlSample) * vortexAmp * (0.76 + 0.36 * aSeed.y * 0.5);

      vec3 rDir = safeNormalize(pos);
      pos += rDir * vortexAmp * (0.45 + 0.35 * aSeed.w);
    }

    // 3. Megastructure-Specific Continuous GPU Physics (100% monotonic CPU-integrated phases: ZERO stutter!)
    float formEnergyBoost = 0.0;

    // Form 0 (SINGULARITY): Monotonic Keplerian differential orbit inside the 14-deg tilted Gargantua disc
    if (uFormWeights0.x > 0.005) {
      float w0 = uFormWeights0.x;
      vec3 dPos = rotateZ(pos, -0.244);
      float discR = max(1.6, length(dPos.xz));

      // Band A (w < 0.52) & outer Band D (w > 0.93): strictly monotonic Keplerian shear via uDiscPhase
      float discMask = clamp((1.0 - smoothstep(0.50, 0.53, aSeed.w)) + smoothstep(0.92, 0.94, aSeed.w), 0.0, 1.0);
      if (discMask > 0.01) {
        float radialShear = 1.95 / (0.65 + discR * 0.55);
        float discAngle = mod(uDiscPhase * radialShear, TAU);
        vec3 spun = rotateY(dPos, discAngle);
        spun.y += sin(discR * 2.8 - uWavePhase * 1.15 + aSeed.x * TAU) * (0.022 + uBass * 0.036);
        dPos = mix(dPos, spun, w0 * discMask);
      }

      // Band C (0.78..0.93): polar relativistic jet streaming smoothly outward along +/-Y_disc
      float jetMask = smoothstep(0.77, 0.79, aSeed.w) * (1.0 - smoothstep(0.92, 0.94, aSeed.w));
      if (jetMask > 0.01) {
        float jetFlow = sin(abs(dPos.y) * 4.2 - uWavePhase * 3.4 + aSeed.x * TAU);
        vec3 jPos = rotateY(dPos, mod(uDiscPhase * 2.6 * sign(dPos.y), TAU));
        jPos.y += sign(dPos.y) * jetFlow * (0.048 + uBass * 0.055);
        dPos = mix(dPos, jPos, w0 * jetMask);
      }

      // Band B (0.52..0.78): smooth gravitational lensing shimmer along upper/lower photon arches
      float lensMask = smoothstep(0.51, 0.53, aSeed.w) * (1.0 - smoothstep(0.77, 0.79, aSeed.w));
      if (lensMask > 0.01) {
        float lWave = sin(atan(dPos.y, dPos.x) * 4.0 - uWavePhase * 1.1 + aSeed.x * TAU);
        dPos += safeNormalize(dPos) * lWave * (0.020 + uMid * 0.032) * w0 * lensMask;
      }

      pos = rotateZ(dPos, 0.244);
    }

    // Form 1 (STARGATE): Monotonic XY Portal Rim Z-Vortex + Receding Wormhole Tunnel Warp Scroll
    if (uFormWeights0.y > 0.005) {
      float w1 = uFormWeights0.y;
      // Band A (w < 0.52): Stargate annular rim swirling like liquid silk via monotonic uRimPhase
      float rimMask = 1.0 - smoothstep(0.50, 0.53, aSeed.w);
      if (rimMask > 0.01) {
        float xyR = length(pos.xy);
        float radialFactor = 1.0 + (4.4 - clamp(xyR, 2.5, 4.4)) * 0.34;
        float rimAngle = mod(uRimPhase * radialFactor, TAU);
        vec3 spunRim = rotateZ(pos, rimAngle);
        float rimRipple = sin(atan(pos.y, pos.x) * 8.0 - uWavePhase * 1.65) * (0.024 + uBass * 0.045);
        spunRim.z += rimRipple;
        pos = mix(pos, spunRim, w1 * rimMask);
      }

      // Band B, C, D (w >= 0.52): Receding wormhole rings & warp speedlines via monotonic uWarpPhase
      float tunnelMask = smoothstep(0.51, 0.54, aSeed.w);
      if (tunnelMask > 0.01) {
        float zShear = 1.0 + abs(pos.z) * 0.06;
        float warpAngle = mod(uWarpPhase * zShear, TAU);
        vec3 tPos = rotateZ(pos, warpAngle);
        float zWave = sin(tPos.z * 1.65 + uWavePhase * 2.55 + aSeed.x * TAU);
        float xyNorm = max(0.01, length(tPos.xy));
        tPos.xy += (tPos.xy / xyNorm) * zWave * (0.042 + uBass * 0.068);
        float streakMask = smoothstep(0.77, 0.80, aSeed.w);
        tPos.z += sin(uWavePhase * 2.1 + aSeed.x * TAU) * 0.22 * streakMask;
        formEnergyBoost += max(0.0, zWave) * 0.24 * w1 * tunnelMask;
        pos = mix(pos, tPos, w1 * tunnelMask);
      }
    }

    // Form 2 (HYPERCUBE): Crisp quantized rectilinear breathing
    if (uFormWeights0.z > 0.005) {
      float w2 = uFormWeights0.z;
      float quantPhase = floor(aSeed.w * 8.0) * 0.785;
      float crispPulse = (0.012 * sin(uTime * 2.2 + quantPhase) + uBass * 0.036) * w2;
      pos *= (1.0 + crispPulse);
    }

    // Form 3 (HELIX): Vertical DNA spire rotating smoothly around Y via monotonic uHelixAngle
    if (uFormWeights0.w > 0.005) {
      float w3 = uFormWeights0.w;
      vec3 hPos = rotateY(pos, uHelixAngle);

      // Ascending spiral stardust mist on Band D (w > 0.93)
      float mistMask = smoothstep(0.92, 0.94, aSeed.w);
      if (mistMask > 0.01) {
        float yNorm = fract((hPos.y + 5.35) / 10.7 + uTime * (0.075 + aSeed.x * 0.035));
        hPos.y = mix(hPos.y, yNorm * 10.7 - 5.35, mistMask);
      }

      pos = mix(pos, hPos, w3);

      float climbWave = sin(pos.y * 1.45 - uWavePhase * 1.85 + aSeed.w * 4.0);
      float climbGlow = max(0.0, climbWave);
      formEnergyBoost += (climbGlow * climbGlow) * (0.28 + uMid * 0.42) * w3;
    }

    // Form 4 (SERAPHIM): Symmetrical widescreen wing-beat + monotonic split +/-3.15 halo spin + railguns
    if (uFormWeight4 > 0.005) {
      float w4 = uFormWeight4;
      float absX = abs(pos.x);
      float absY = abs(pos.y);

      // Split left/right wing halos (Band C, centered at x = +/-3.15) via monotonic uHaloPhase
      float haloMask = smoothstep(0.77, 0.79, aSeed.w) * (1.0 - smoothstep(0.92, 0.94, aSeed.w))
        * smoothstep(1.1, 1.45, absX);
      if (haloMask > 0.01) {
        float sideSign = pos.x >= 0.0 ? 1.0 : -1.0;
        vec3 haloCenter = vec3(sideSign * 3.15, 0.0, 0.0);
        vec3 rel = rotateZ(pos - haloCenter, uHaloPhase * sideSign);
        pos = mix(pos, haloCenter + rel, w4 * haloMask);
      }

      // Colossal symmetrical feathered wings: graceful majestic wing-flex
      float wingMask = (1.0 - haloMask) * smoothstep(1.35, 2.0, absX);
      if (wingMask > 0.01) {
        float spanT = clamp((absX - 1.5) / 5.3, 0.0, 1.0);
        float flap = sin(uTime * 1.80 - spanT * 2.2) * (0.14 + uBass * 0.20) * spanT * spanT;
        float featherShimmer = sin(uWavePhase * 1.85 - spanT * 6.0 + aSeed.x * TAU) * (0.024 + uMid * 0.036) * spanT;
        pos.z += (flap * 1.42 + featherShimmer) * w4 * wingMask;
        pos.y += (flap * 0.52) * w4 * wingMask;
      }

      // Twin vertical polar railgun beams along +/-Y
      float railMask = (1.0 - smoothstep(0.55, 0.85, length(pos.xz))) * smoothstep(1.45, 1.85, absY);
      if (railMask > 0.01) {
        float surge = sin(absY * 4.2 - uWavePhase * 4.2 + aSeed.x * TAU);
        pos.y += sign(pos.y) * surge * (0.045 + uBass * 0.048) * w4 * railMask;
        formEnergyBoost += max(0.0, surge) * 0.30 * w4 * railMask;
      }
    }

    // 4. Global Audio Bass Breathing + Multi-Wave Radial Audio Pulses (uAudioPulses[3])
    float bassScale = 1.0 + uBass * 0.068 * (0.35 + 0.65 * aSeed.w) + uBeatPulse * 0.030;
    pos *= bassScale;

    float radialR = length(pos);
    vec3 radialDir = safeNormalize(pos);
    float pulseRingTotal = 0.0;
    float voiceRingTotal = 0.0;

    for (int i = 0; i < 3; i++) {
      vec4 ap = uAudioPulses[i];
      if (ap.y > 0.002) {
        float isVoice = step(0.5, ap.z);
        float halfW = mix(mix(0.34, 0.64, ap.w), 0.44, isVoice);
        float dP = (radialR - ap.x) / max(halfW, 0.05);
        float band = exp(-dP * dP) * ap.y;
        float dLead = (radialR - (ap.x + halfW * 0.30)) / max(halfW * 0.38, 0.05);
        float leadCrest = exp(-dLead * dLead) * ap.y * 0.46 * (1.0 - isVoice);
        pulseRingTotal += (band + leadCrest) * (1.0 - isVoice);
        voiceRingTotal += band * isVoice;
      }
    }
    pulseRingTotal = clamp(pulseRingTotal, 0.0, 1.35);
    voiceRingTotal = clamp(voiceRingTotal, 0.0, 0.90);

    // Smooth radial geometric bulge along the expanding pulse wavefront (zero stutter!)
    if (pulseRingTotal + voiceRingTotal > 0.002) {
      pos += radialDir * (pulseRingTotal * 0.38 + voiceRingTotal * 0.14);
      pos += cross(radialDir, vec3(0.0, 1.0, 0.0)) * (pulseRingTotal * 0.065 * (aSeed.x - 0.5));
    }

    // Inner-core J.A.R.V.I.S. vocal cadence aura for nanites orbiting near the heart
    float innerVoiceAura = exp(-radialR * radialR * 0.14) * uVoiceGlow;

    // 5. EMP Expanding Shockwave Pulse
    float empBand = 0.0;
    if (uEmpStrength > 0.002) {
      float empRadius = mix(1.25, 7.6, uEmpPulse);
      float dEmp = length(pos) - empRadius;
      empBand = exp(-dEmp * dEmp * 2.8) * uEmpStrength;
      pos += safeNormalize(pos) * empBand * 0.48;
      pos += cross(safeNormalize(pos), vec3(0.0, 1.0, 0.0)) * empBand * 0.14 * (aSeed.x - 0.5);
    }

    // 6. Pointer 3D Magnetic Vortex Field
    float ptrField = 0.0;
    if (uPointerActive > 0.005) {
      vec3 toPtr = pos - uPointer;
      float ptrDist2 = dot(toPtr, toPtr);
      float speedAmp = clamp(0.28 + uPointerSpeed * 2.0, 0.28, 1.80);
      ptrField = exp(-ptrDist2 * 0.24) * uPointerActive * speedAmp;
      vec3 swirlTangent = safeNormalize(cross(uCamDir, toPtr));
      vec3 pushDir = safeNormalize(toPtr);
      pos += swirlTangent * (ptrField * 0.42);
      pos += pushDir * (ptrField * 0.12 * sin(uTime * 4.2 + aSeed.x * TAU));
    }

    // 7. Monotonic Harmonic Energy Waves, Iridescent Sparkle & 5-Theme Optical Palette
    float waveCoord = dot(pos, vec3(0.45, 0.95, 0.42)) - uWavePhase + aSeed.w * TAU;
    float hw0 = max(0.0, 0.5 + 0.5 * sin(waveCoord));
    float harmonicWave = hw0 * hw0 * hw0;

    float sparkRole = smoothstep(0.74, 0.98, aSeed.z);
    float tw0 = max(0.0, sin(uTime * (6.8 + aSeed.x * 5.2) + aSeed.x * 62.831853));
    float tw2 = tw0 * tw0;
    float fastTwinkle = tw2 * tw2 * tw2;
    float glint = sparkRole * (0.20 + fastTwinkle * (0.48 + uTreble * 1.20) + uBeatPulse * 0.80);
    glint += formEnergyBoost * 0.65 + empBand * 1.20 + pulseRingTotal * 0.92 + voiceRingTotal * 0.38;
    glint = clamp(glint, 0.0, 1.85);

    // 5-Theme optically calibrated chromatic ramp
    float role = aSeed.z;
    vec3 shadowTone = mix(uColorSecondary * 0.74, uColorPrimary * 0.94, uGlassClarity * 0.75);
    vec3 bodyTone = mix(uColorSecondary, uColorPrimary, smoothstep(0.18, 0.68, role));
    vec3 baseCol = mix(shadowTone, bodyTone, smoothstep(0.04, 0.52, role));

    vec3 crispHighlight = mix(uColorPrimary, uColorAccent, 0.55 + 0.35 * uGlassClarity);
    baseCol = mix(baseCol, crispHighlight, smoothstep(0.62, 0.96, role) * 0.80);

    // Subtle iridescent optical shimmer along harmonic wave crests
    vec3 waveCol = mix(uColorPrimary, uColorAccent, 0.45);
    baseCol = mix(baseCol, waveCol * (1.08 + 0.16 * uGlassClarity), harmonicWave * (0.20 + uMid * 0.34));

    // Theme-respectful Overdrive
    float hotMask = smoothstep(0.28, 0.84, role + harmonicWave * 0.25 + formEnergyBoost * 0.35);
    float overdriveMix = clamp(uOverdrive * (0.20 + 0.75 * hotMask), 0.0, 0.90);
    vec3 themeOverdriveCol = mix(uColorOverdrive, uColorAccent, 0.42 + 0.44 * harmonicWave);
    baseCol = mix(baseCol, themeOverdriveCol, overdriveMix);

    // Morph vortex coherent streak tint
    vec3 morphTint = mix(uColorSecondary, uColorPrimary, 0.72);
    baseCol = mix(baseCol, morphTint, clamp(vortexAmp * 0.45, 0.0, 0.60));

    // Pointer magnetic aurora shimmer
    baseCol = mix(baseCol, mix(uColorPrimary, uColorAccent, 0.58), clamp(ptrField * 0.55, 0.0, 0.65));

    // Theme-harmonized Radial Audio Pulse Wavefront (crisp sculpted ring, never foggy whiteout!)
    float isAlabaster = smoothstep(0.60, 0.84, min(uColorPrimary.r, min(uColorPrimary.g, uColorPrimary.b)));
    if (pulseRingTotal + voiceRingTotal + innerVoiceAura > 0.002) {
      vec3 pulseHighlight = mix(uColorAccent, vec3(0.95, 0.98, 1.0), mix(0.24, 0.05, isAlabaster));
      float waveMix = clamp(pulseRingTotal * mix(0.72, 0.42, isAlabaster) + voiceRingTotal * 0.34, 0.0, 0.84);
      baseCol = mix(baseCol, pulseHighlight, waveMix);
      baseCol *= 1.0 + pulseRingTotal * mix(0.40, 0.18, isAlabaster) + innerVoiceAura * mix(0.26, 0.12, isAlabaster);
    }

    // Theme-harmonized EMP shockwave crest
    vec3 empCol = mix(uColorAccent, vec3(1.0), 0.44);
    baseCol = mix(baseCol, empCol, clamp(empBand * 0.86, 0.0, 0.92));

    // Selective crisp diamond pinpoint glint
    vec3 glintTint = mix(uColorAccent, vec3(1.0), 0.54 - 0.18 * uGlassClarity);
    baseCol = mix(baseCol, glintTint, clamp(glint * 0.36, 0.0, 0.58));

    // Gentle HDR energy lift proportional to theme bloomScale
    float hdrLift = 0.96 + 0.24 * uBloomScale + 0.18 * uGlassClarity;
    baseCol *= hdrLift;

    // Chromatic rim dispersion color for fragment shader bokeh (silky secondary -> iridescent accent fringe)
    float iridPhase = 0.5 + 0.5 * sin(uWavePhase * 0.65 + aSeed.x * TAU + aSeed.w * 4.5);
    vec3 rimCol = mix(uColorSecondary, uColorAccent, 0.26 + 0.42 * iridPhase * (0.4 + 0.6 * sparkRole));
    rimCol = mix(rimCol, themeOverdriveCol, overdriveMix * 0.72);
    rimCol = mix(rimCol, uColorAccent, clamp(pulseRingTotal * 0.58 + voiceRingTotal * 0.30, 0.0, 0.78));
    rimCol *= hdrLift * (1.0 + pulseRingTotal * mix(0.30, 0.14, isAlabaster));

    // 8. Projection & Viewport-Adaptive Jewel Point Size (crisp at 1440x900 AND 384x216 mini-window!)
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float viewDist = max(1.0, -mvPosition.z);

    float opticalBreath = 1.0 + 0.06 * sin(uTime * 2.6 + aSeed.x * TAU);
    float sizeBoost = opticalBreath
      + glint * 0.36
      + empBand * 0.44
      + pulseRingTotal * 0.44
      + voiceRingTotal * 0.20
      + innerVoiceAura * 0.12
      + vortexAmp * 0.14
      + uBeatPulse * 0.12 * sparkRole;

    float ptSize = aSeed.y * uParticleScale * sizeBoost * uPixelRatio * uViewportScale * (10.6 / viewDist);
    gl_PointSize = clamp(ptSize, 1.15 * uPixelRatio, 7.8 * uPixelRatio);

    // 5-Theme Photometric Alpha Budget
    float baseAlpha = mix(0.178, 0.360, role);
    baseAlpha *= (0.86 + 0.36 * harmonicWave + uEnergy * 0.18 + formEnergyBoost * 0.28);
    baseAlpha += glint * 0.21 + empBand * 0.32 + pulseRingTotal * mix(0.24, 0.14, isAlabaster) + voiceRingTotal * 0.12 + innerVoiceAura * 0.09 + ptrField * 0.11 + vortexAmp * 0.04;
    baseAlpha *= uAlphaScale;

    float nearFade = smoothstep(1.15, 2.60, viewDist);
    float densityComp = clamp(9.6 / max(viewDist, 4.2), 0.60, 1.26);

    vColor = baseCol;
    vRimColor = rimCol;
    vAlpha = clamp(baseAlpha * nearFade * densityComp, 0.0, mix(0.76, 0.83, clamp(pulseRingTotal, 0.0, 1.0)));
    vGlint = glint;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const NANITE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying vec3 vRimColor;
  varying float vAlpha;
  varying float vGlint;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;

    float d = sqrt(d2) * 2.0;
    float edgeMask = smoothstep(1.0, 0.66, d);

    // Multi-zone jewel bokeh: diamond-hot pinpoint core -> vibrant primary -> chromatic rim halo
    float core = exp(-d * d * 17.5);
    float body = exp(-d * d * 5.8) * 0.44;
    float rimHalo = exp(-d * 4.6) * 0.30;

    // Subtle 4-point optical diffraction glint ONLY on peak sparkling nodes
    float glintGate = smoothstep(0.58, 1.40, vGlint);
    float ax = abs(uv.x) * 2.0;
    float ay = abs(uv.y) * 2.0;
    float starCross = (exp(-ax * 14.0) * exp(-ay * 4.2) + exp(-ay * 14.0) * exp(-ax * 4.2)) * 0.24 * glintGate;

    float intensity = (core + body + rimHalo + starCross) * edgeMask;

    // Chromatic rim dispersion: silky secondary/iridescent outer bokeh -> primary body -> diamond core
    float rimWeight = smoothstep(0.18, 0.72, d) * 0.62;
    vec3 col = mix(vColor, vRimColor, rimWeight);
    col = mix(col, vec3(0.99, 0.995, 1.0), clamp(core * (0.20 + clamp(vGlint, 0.0, 1.2) * 0.40) + starCross * 0.85, 0.0, 0.92));

    float finalAlpha = clamp(intensity * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

// Secondary Precision Geometric & Megastructure Filament Shader (LineSegments)
export const FILAMENT_VERTEX_SHADER = /* glsl */ `
  attribute float aLineT;       // 0..1 normalized position along filament/edge/rung
  attribute float aLineSeed;    // per-filament phase seed 0..1
  attribute float aLineWeight;  // intensity / 4D depth / structural tier weight
  attribute float aFormTag;     // -1.0 = dedicated mesh, or 0/1/2/3/4 form tag

  uniform vec4 uFormWeights0;
  uniform float uFormWeight4;

  varying float vLineT;
  varying float vLineSeed;
  varying float vLineWeight;
  varying float vFormGate;
  varying float vRadius;
  varying float vDistAtten;

  void main() {
    float formGate = 1.0;
    if (aFormTag >= -0.5) {
      if (aFormTag < 0.5) {
        formGate = uFormWeights0.x;
      } else if (aFormTag < 1.5) {
        formGate = uFormWeights0.y;
      } else if (aFormTag < 2.5) {
        formGate = uFormWeights0.z;
      } else if (aFormTag < 3.5) {
        formGate = uFormWeights0.w;
      } else {
        formGate = uFormWeight4;
      }
    }

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vLineT = aLineT;
    vLineSeed = aLineSeed;
    vLineWeight = aLineWeight;
    vFormGate = formGate;
    vRadius = length(position);
    vDistAtten = clamp(11.2 / max(2.6, -mvPosition.z), 0.52, 1.24);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const FILAMENT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFilamentPhase;
  uniform float uOpacity;
  uniform float uPulseSpeed;
  uniform float uPulseSharpness;
  uniform float uBaseGlow;
  uniform float uMid;
  uniform float uTreble;
  uniform float uBeatPulse;
  uniform vec4 uAudioPulses[3];
  uniform float uOverdrive;
  uniform float uEmpPulse;
  uniform float uEmpStrength;

  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorAccent;
  uniform vec3 uColorOverdrive;
  uniform float uGlassClarity;
  uniform float uAlphaScale;

  varying float vLineT;
  varying float vLineSeed;
  varying float vLineWeight;
  varying float vFormGate;
  varying float vRadius;
  varying float vDistAtten;

  void main() {
    if (vFormGate * uOpacity < 0.004) discard;

    // 100% monotonic pixel-accurate traveling energy packet via uFilamentPhase (ZERO audio-phase jump!)
    float travelRate = uPulseSpeed * (0.72 + 0.65 * vLineSeed);
    float phase = fract(vLineT - uFilamentPhase * travelRate + vLineSeed * 7.31);
    float distToPeak = abs(phase - 0.5);
    float pulse = exp(-distToPeak * distToPeak * uPulseSharpness);

    float phase2 = fract(vLineT + uFilamentPhase * travelRate * 0.62 + vLineSeed * 3.17);
    float dist2 = abs(phase2 - 0.5);
    float pulse2 = exp(-dist2 * dist2 * (uPulseSharpness * 1.45)) * 0.42;

    float totalPulse = clamp(pulse + pulse2, 0.0, 1.35) * (0.65 + uMid * 0.62 + uTreble * 0.42 + uBeatPulse * 0.72);

    float empFlash = 0.0;
    if (uEmpStrength > 0.002) {
      float empR = mix(1.25, 7.6, uEmpPulse);
      float dE = vRadius - empR;
      empFlash = exp(-dE * dE * 2.6) * uEmpStrength;
    }

    float audioWaveFlash = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 ap = uAudioPulses[i];
      if (ap.y > 0.002) {
        float halfW = mix(0.55, 0.85, ap.w);
        float dA = (vRadius - ap.x) / halfW;
        audioWaveFlash += exp(-dA * dA) * ap.y * mix(1.0, 0.55, step(0.5, ap.z));
      }
    }
    audioWaveFlash = clamp(audioWaveFlash, 0.0, 1.45);

    vec3 baseCol = mix(uColorSecondary, uColorPrimary, clamp(0.35 + 0.65 * vLineWeight + 0.25 * uGlassClarity, 0.0, 1.0));
    vec3 pulseCol = mix(uColorPrimary, uColorAccent, 0.65);
    vec3 col = mix(baseCol, pulseCol, clamp(totalPulse * 0.78 + audioWaveFlash * 0.58, 0.0, 0.94));

    vec3 odCol = mix(uColorOverdrive, uColorAccent, 0.52);
    col = mix(col, odCol, clamp(uOverdrive * (0.32 + 0.55 * totalPulse), 0.0, 0.88));
    col = mix(col, mix(uColorAccent, vec3(1.0), 0.45), clamp(empFlash * 0.85 + audioWaveFlash * 0.36, 0.0, 0.92));

    float alpha = (uBaseGlow + totalPulse * 0.82 + audioWaveFlash * 0.76 + empFlash * 0.75) * vLineWeight * uOpacity * uAlphaScale * vFormGate * vDistAtten;
    alpha = clamp(alpha, 0.0, 0.95);
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

// Deep Space Quantum Dust Layer Shader (~3,000 distant parallax stars/dust)
export const DUST_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aDustSeed; // x: phase 0..1, y: size 0.65..2.0, z: color tint 0..1

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uViewportScale;
  uniform float uTreble;
  uniform float uEmpStrength;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorAccent;
  uniform float uAlphaScale;
  uniform float uTransparentScale;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;

    // Gentle constant-speed orbital parallax drift
    float drift = mod(uTime * (0.016 + aDustSeed.x * 0.014), 6.28318530);
    float c = cos(drift);
    float s = sin(drift);
    pos.xz = vec2(pos.x * c - pos.z * s, pos.x * s + pos.z * c);
    pos.y += sin(uTime * 0.24 + aDustSeed.x * 6.28318530) * 0.20;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float viewDist = max(4.0, -mvPosition.z);

    float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + aDustSeed.x * 2.4) + aDustSeed.x * 43.21);
    float dt0 = max(0.0, sin(uTime * 5.0 + aDustSeed.x * 31.4));
    float dt2 = dt0 * dt0;
    twinkle += uTreble * 0.32 * (dt2 * dt2);
    twinkle += uEmpStrength * 0.24;

    vec3 dustCol = mix(uColorSecondary, uColorPrimary, aDustSeed.z * 0.65);
    dustCol = mix(dustCol, uColorAccent, 0.25 + aDustSeed.z * 0.30);

    float ptSize = aDustSeed.y * uPixelRatio * uViewportScale * (34.0 / viewDist);
    gl_PointSize = clamp(ptSize, 0.85 * uPixelRatio, 3.6 * uPixelRatio);

    vColor = dustCol;
    vAlpha = clamp((0.09 + 0.16 * aDustSeed.z) * twinkle * uAlphaScale * uTransparentScale, 0.015, 0.32);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;

    float d = sqrt(d2) * 2.0;
    float glow = exp(-d * d * 10.5) * smoothstep(1.0, 0.65, d);

    gl_FragColor = vec4(vColor, clamp(glow * vAlpha, 0.0, 1.0));
  }
`;

// Deep-Space Volumetric Cosmic Nebula Sky-Dome Shader (Inverted BackSide Sphere, Additive Veil)
export const NEBULA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalDir;

  void main() {
    vLocalDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const NEBULA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uNebulaPhase;
  uniform float uEnergy;
  uniform float uBass;
  uniform float uPulseBurst;
  uniform float uEmpStrength;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;
  uniform vec3 uColorAccent;
  uniform float uGlassClarity;
  uniform float uAlphaScale;

  varying vec3 vLocalDir;

  // Smooth 3D value noise for organic Hubble/JWST volumetric cosmic nebula clouds (zero worm/contour artifacts)
  float hash31(vec3 p) {
    vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float vnoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);

    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }

  float nebulaFbm(vec3 p) {
    float acc = 0.0;
    float amp = 0.52;
    vec3 q = p;
    for (int i = 0; i < 4; i++) {
      acc += vnoise3(q) * amp;
      q = q * 2.04 + vec3(13.7, -9.2, 7.4);
      amp *= 0.50;
    }
    return acc;
  }

  void main() {
    vec3 dir = normalize(vLocalDir);

    // Imperceptibly slow cosmic sky-dome drift
    float drift = uNebulaPhase * 0.028;
    float cd = cos(drift);
    float sd = sin(drift);
    vec3 dRot = vec3(dir.x * cd + dir.z * sd, dir.y, -dir.x * sd + dir.z * cd);

    // Two-stage domain-warped volumetric cosmic dust clouds (feathery & billowy, never sharp lines)
    vec3 pBase = dRot * 2.4 + vec3(uNebulaPhase * 0.014, -uNebulaPhase * 0.009, uNebulaPhase * 0.011);
    float warpA = nebulaFbm(pBase);
    float warpB = nebulaFbm(pBase + vec3(5.2, 1.3, -3.7));
    float density = nebulaFbm(pBase * 1.45 + vec3(warpA * 1.15, warpB * 1.15, (warpA - warpB) * 0.85));

    // Tilted galactic stardust band concentrating soft mist diagonally across deep space
    vec3 galNormal = normalize(vec3(0.26, 0.90, -0.35));
    float galBand = exp(-abs(dot(dRot, galNormal)) * 2.6);

    float deepCloud = smoothstep(0.32, 0.88, density) * (0.28 + 0.72 * galBand);
    float softAurora = smoothstep(0.48, 0.96, density * 0.65 + warpB * 0.45) * (0.22 + 0.78 * galBand);
    float auroraSilky = softAurora * softAurora;

    // Subtle deep radial energy vignette behind the central megastructure (-Z hemisphere)
    float backFocus = max(0.0, -dir.z);
    float radialCorona = backFocus * backFocus * backFocus * (0.11 + uEnergy * 0.06 + uBass * 0.05 + uPulseBurst * 0.12);

    // Velvety dark-obsidian contrast: tasteful cosmic depth that frames foreground nanites without noise
    vec3 deepDust = uColorSecondary * (0.52 + 0.22 * uGlassClarity);
    vec3 auroraCol = mix(uColorPrimary, uColorAccent, 0.34);

    vec3 col = deepDust * deepCloud * 0.115;
    col += auroraCol * auroraSilky * (0.088 + uEnergy * 0.035 + uPulseBurst * 0.045);
    col += mix(uColorSecondary, uColorPrimary, 0.50) * radialCorona * 0.135;
    col += mix(uColorPrimary, uColorAccent, 0.58) * ((uEmpStrength * 0.055 + uPulseBurst * 0.040) * (0.30 + 0.70 * backFocus));

    float themeRestraint = mix(0.58, 1.0, smoothstep(0.72, 0.96, uAlphaScale));
    col *= themeRestraint * uAlphaScale;

    gl_FragColor = vec4(col, 1.0);
  }
`;
