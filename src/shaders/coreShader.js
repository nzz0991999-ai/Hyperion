import * as THREE from 'three';

// Shared 3D Simplex Noise (Ashima / Gustavson) — clean WebGL2 GLSL
const GLSL_SIMPLEX_3D = /* glsl */`
vec4 permute(vec4 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

vec4 taylorInvSqrt(vec4 r) {
  return 1.79284291400159 - 0.85373472095314 * r;
}

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod(i, 289.0);
  vec4 p = permute(
    permute(
      permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)
    )
    + i.x + vec4(0.0, i1.x, i2.x, 1.0)
  );

  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float ridgeNoise(vec3 p) {
  return 1.0 - abs(snoise(p));
}
`;

export const CORE_VERTEX_SHADER = /* glsl */`
uniform float uTime;
uniform float uFlowPhase;    // Monotonic CPU-integrated fluid phase (never uTime * audio!)
uniform vec4 uFormA;         // x: SINGULARITY, y: STARGATE, z: HYPERCUBE, w: HELIX
uniform float uFormSeraphim; // Form 4: SERAPHIM
uniform float uSpikeIntensity;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uBeatPulse;
uniform float uPulseBurst;
uniform float uVoiceGlow;
uniform float uChaos;
uniform float uOverdrive;
uniform float uEmpPulse;
uniform float uEmpStrength;
uniform vec2 uPointer;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjDir;
varying float vDisp;
varying float vValley;
varying float vSpikeMask;
varying float vEmpWave;

${GLSL_SIMPLEX_3D}

// True geometric shape-shifting surface evaluator across all 5 megastructure forms
vec3 evaluateCoreSurface(
  vec3 dir,
  out float outDisp,
  out float outValley,
  out float outSpike,
  out float outEmpWave
) {
  float wSing  = uFormA.x;
  float wGate  = uFormA.y;
  float wCube  = uFormA.z;
  float wHelix = uFormA.w;
  float wSera  = uFormSeraphim;

  float t = uFlowPhase;
  float audioBoost = 1.0 + uBass * 0.56 + uBeatPulse * 0.44 + uChaos * 0.38;
  float spikeAmp = uSpikeIntensity * audioBoost;

  // Magnetic dipole attraction axis following pointer
  vec3 magAxis = normalize(vec3(uPointer.x * 0.55, uPointer.y * 0.55, 1.0));
  float magAlign = abs(dot(dir, magAxis));

  // --- FORM 0: SINGULARITY (Deep ferrofluid chrome spikes & black-hole organic swells) ---
  float singDisp = 0.0;
  float singValley = 0.0;
  float singSpike = 0.0;
  if (wSing > 0.001) {
    vec3 fFlow = vec3(t * 0.26, -t * 0.34, t * 0.20);
    float n1 = snoise(dir * 2.75 + fFlow);
    float n2 = snoise(dir * 5.4 - fFlow * 1.42 + vec3(n1 * 0.44));
    float ridge1 = pow(clamp(1.0 - abs(n1), 0.0, 1.0), 3.05);
    float peakLobe = pow(max(0.0, n2 * 0.55 + 0.45), 2.65);
    float polarMod = 0.68 + 0.32 * pow(magAlign, 1.6);
    float spikeField = (ridge1 * 0.74 + peakLobe * 0.48) * polarMod;
    float sharpSpike = pow(clamp(spikeField, 0.0, 1.4), 1.82);
    float liquidSwell = sin(dir.y * 5.0 - t * 1.95 + n1 * 2.5) * (0.032 + uBass * 0.032);
    singDisp = (sharpSpike * 0.275 - 0.055) * spikeAmp + liquidSwell;
    singValley = 1.0 - smoothstep(-0.04, 0.14, sharpSpike * spikeAmp);
    singSpike = smoothstep(0.18, 0.85, sharpSpike);
  }

  // --- FORM 1: STARGATE (Collapsed hyper-dense pulsar seed at portal center) ---
  float gateDisp = 0.0;
  float gateValley = 0.0;
  float gateSpike = 0.0;
  if (wGate > 0.001) {
    float pWave = snoise(dir * 4.5 + vec3(0.0, t * 2.1, -t * 1.6));
    float pRidge = pow(clamp(1.0 - abs(pWave), 0.0, 1.0), 2.2);
    gateDisp = (pRidge * 0.16 - 0.02) * (0.7 + uMid * 0.55 + uBeatPulse * 0.48);
    gateValley = clamp(0.65 + pRidge * 0.35, 0.0, 1.0);
    gateSpike = pRidge;
  }

  // --- FORM 2: HYPERCUBE (Crisp faceted beveled geometric crystal cube / octahedron) ---
  float cubeDisp = 0.0;
  float cubeValley = 0.0;
  float cubeSpike = 0.0;
  if (wCube > 0.001) {
    float lInf = max(max(abs(dir.x), abs(dir.y)), max(abs(dir.z), 0.001));
    vec3 facePt = dir / lInf;
    vec3 gridLine = abs(sin(facePt * 6.2831853));
    float minGrid = min(
      abs(dir.x) < lInf - 0.01 ? gridLine.x : 1.0,
      min(
        abs(dir.y) < lInf - 0.01 ? gridLine.y : 1.0,
        abs(dir.z) < lInf - 0.01 ? gridLine.z : 1.0
      )
    );
    float groove = 1.0 - smoothstep(0.0, 0.11, minGrid);
    float pulseBreath = 0.015 * (uTreble + uBeatPulse);
    cubeDisp = -groove * 0.028 + pulseBreath;
    cubeValley = clamp(groove * 1.15, 0.0, 1.0);
    cubeSpike = 1.0 - groove;
  }

  // --- FORM 3: HELIX (Elongated vertical spindle with twin double-helical ridges) ---
  float helixDisp = 0.0;
  float helixValley = 0.0;
  float helixSpike = 0.0;
  if (wHelix > 0.001) {
    float phi = atan(dir.z, dir.x);
    float twist = phi - dir.y * 8.5 - t * 1.85;
    float strand1 = pow(clamp(cos(twist) * 0.5 + 0.5, 0.0, 1.0), 5.0);
    float strand2 = pow(clamp(cos(twist + 3.14159265) * 0.5 + 0.5, 0.0, 1.0), 5.0);
    float strands = max(strand1, strand2);
    float endTaper = pow(clamp(1.0 - abs(dir.y) * 0.92, 0.0, 1.0), 0.7);
    float ribbon = strands * endTaper;
    float pulseTravel = 0.7 + 0.3 * sin(dir.y * 12.0 - t * 4.0);
    helixDisp = (ribbon * 0.24 * pulseTravel - 0.03) * (0.75 + uMid * 0.45 + uBeatPulse * 0.35);
    helixValley = clamp(ribbon * 1.15, 0.0, 1.0);
    helixSpike = smoothstep(0.25, 0.85, ribbon);
  }

  // --- FORM 4: SERAPHIM (Super-condensed radiant winged-reactor core) ---
  float seraDisp = 0.0;
  float seraValley = 0.0;
  float seraSpike = 0.0;
  if (wSera > 0.001) {
    vec3 vFlow = vec3(t * 0.52, -t * 0.68, t * 0.44);
    float vn1 = snoise(dir * 3.1 + vFlow);
    float vn2 = snoise(dir * 6.4 - vFlow * 1.32);
    float vSpike = pow(clamp(1.0 - abs(vn1), 0.0, 1.0), 2.45);
    float fault = pow(clamp(1.0 - abs(vn2 + vn1 * 0.32), 0.0, 1.0), 4.0);
    float tremor = sin(uTime * 22.0 + dot(dir, vec3(17.0, 21.0, 15.0))) * 0.009 * (0.35 + uBeatPulse);
    seraDisp = (vSpike * 0.265 - fault * 0.095 - 0.025) * (0.85 + spikeAmp * 0.38) + tremor;
    seraValley = clamp(fault * 1.35 + (1.0 - vSpike) * 0.38, 0.0, 1.0);
    seraSpike = smoothstep(0.22, 0.88, vSpike);
  }

  float totalDisp =
    singDisp  * wSing  +
    gateDisp  * wGate  +
    cubeDisp  * wCube  +
    helixDisp * wHelix +
    seraDisp  * wSera;

  float totalValley =
    singValley  * wSing  +
    gateValley  * wGate  +
    cubeValley  * wCube  +
    helixValley * wHelix +
    seraValley  * wSera;

  float totalSpike =
    singSpike  * wSing  +
    gateSpike  * wGate  +
    cubeSpike  * wCube  +
    helixSpike * wHelix +
    seraSpike  * wSera;

  // Audio pulse burst & J.A.R.V.I.S. vocal cadence micro-swell (strictly monotonic uFlowPhase!)
  if (uPulseBurst > 0.001 || uVoiceGlow > 0.001) {
    float cubeDamp = 1.0 - wCube * 0.65;
    float voiceWave = sin(dir.y * 9.0 - t * 3.4) * 0.5 + 0.5;
    totalDisp += (0.042 + 0.068 * totalSpike) * uPulseBurst * cubeDamp;
    totalDisp += (0.018 + 0.022 * voiceWave) * uVoiceGlow * cubeDamp;
    totalValley = clamp(totalValley + uPulseBurst * 0.24 + uVoiceGlow * 0.14, 0.0, 1.0);
  }

  // Transition morph turbulence
  if (uChaos > 0.001) {
    float cNoise = snoise(dir * 4.4 + vec3(t * 1.6, -t * 1.9, t * 1.3));
    totalDisp += cNoise * 0.15 * uChaos;
    totalValley = clamp(totalValley + abs(cNoise) * 0.32 * uChaos, 0.0, 1.0);
  }

  // EMP shockwave sweeping vertically across the core
  float empWave = 0.0;
  if (uEmpPulse > 0.001) {
    float sweepCoord = dir.y * 0.5 + 0.5;
    float waveFront = clamp(uEmpPulse * 1.25 - 0.12, -0.2, 1.2);
    float dEmp = (sweepCoord - waveFront) * 9.5;
    float empRing = exp(-dEmp * dEmp);
    float empEnv = uEmpStrength > 0.001 ? uEmpStrength : sin(clamp(uEmpPulse, 0.0, 1.0) * 3.14159265);
    empWave = empRing * empEnv;
    totalDisp += empWave * 0.13;
  }

  // True Geometric Silhouette Shaping
  vec3 shapedPos = dir;
  if (wCube > 0.001) {
    float lInf = max(max(abs(dir.x), abs(dir.y)), max(abs(dir.z), 0.001));
    float l1 = max(abs(dir.x) + abs(dir.y) + abs(dir.z), 0.001);
    float boxR = 0.86 / lInf;
    float octChamferR = 1.82 / l1;
    float cubeR = min(boxR, octChamferR);
    vec3 cubePos = dir * cubeR;
    shapedPos = mix(shapedPos, cubePos, wCube);
  }
  if (wHelix > 0.001) {
    float spindlePinch = mix(1.0, 0.58 + 0.42 * pow(clamp(1.0 - abs(dir.y), 0.0, 1.0), 0.65), wHelix);
    shapedPos = vec3(shapedPos.x * spindlePinch, shapedPos.y, shapedPos.z * spindlePinch);
  }

  if (uChaos > 0.001) {
    float twistAmt = uChaos * 0.62 * sin(dir.y * 3.14159265);
    float ct = cos(twistAmt);
    float st = sin(twistAmt);
    shapedPos.xz = mat2(ct, -st, st, ct) * shapedPos.xz;
  }

  vec3 finalPos = shapedPos + dir * totalDisp;

  outDisp = totalDisp;
  outValley = clamp(totalValley, 0.0, 1.0);
  outSpike = clamp(totalSpike, 0.0, 1.0);
  outEmpWave = empWave;
  return finalPos;
}

void main() {
  vec3 dir = normalize(position);

  vec3 upRef = abs(dir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangent = normalize(cross(upRef, dir));
  vec3 bitangent = normalize(cross(dir, tangent));

  float eps = 0.014;
  vec3 dirT = normalize(dir + tangent * eps);
  vec3 dirB = normalize(dir + bitangent * eps);

  float disp0, valley0, spike0, emp0;
  float dT, vT, sT, eT;
  float dB, vB, sB, eB;

  vec3 p0 = evaluateCoreSurface(dir, disp0, valley0, spike0, emp0);
  vec3 pT = evaluateCoreSurface(dirT, dT, vT, sT, eT);
  vec3 pB = evaluateCoreSurface(dirB, dB, vB, sB, eB);

  vec3 rawNormal = cross(pT - p0, pB - p0);
  vec3 displacedNormal = normalize(rawNormal + dir * 0.0001);
  if (dot(displacedNormal, dir) < 0.0) {
    displacedNormal = -displacedNormal;
  }

  vec4 worldPos = modelMatrix * vec4(p0, 1.0);

  // Exact cofactor / inverse-transpose world normal for non-uniform scaling (Form 3 HELIX spindle!)
  mat3 m3 = mat3(modelMatrix);
  vec3 c0 = cross(m3[1], m3[2]);
  vec3 c1 = cross(m3[2], m3[0]);
  vec3 c2 = cross(m3[0], m3[1]);
  mat3 invTransM3 = mat3(c0, c1, c2);

  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(invTransM3 * displacedNormal + vec3(0.0, 0.0, 0.000001));
  vObjDir = dir;
  vDisp = disp0;
  vValley = valley0;
  vSpikeMask = spike0;
  vEmpWave = emp0;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const CORE_FRAGMENT_SHADER = /* glsl */`
uniform float uTime;
uniform float uFlowPhase;    // Monotonic CPU-integrated fluid phase
uniform vec4 uFormA;         // x: SINGULARITY, y: STARGATE, z: HYPERCUBE, w: HELIX
uniform float uFormSeraphim; // Form 4: SERAPHIM
uniform float uCrackIntensity;
uniform float uBass;
uniform float uMid;
uniform float uTreble;
uniform float uEnergy;
uniform float uBeatPulse;
uniform float uPulseBurst;
uniform float uVoiceGlow;
uniform float uChaos;
uniform float uOverdrive;
uniform float uEmpStrength;

uniform float uGlassClarity;
uniform float uCoreOpacity;

uniform vec3 uMetalDark;
uniform vec3 uMetalSpec;
uniform vec3 uPrimaryColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;
uniform vec3 uOverdriveColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjDir;
varying float vDisp;
varying float vValley;
varying float vSpikeMask;
varying float vEmpWave;

${GLSL_SIMPLEX_3D}

// Procedural Sci-Fi Studio HDRI Environment Reflection
vec3 sampleSciFiStudioEnv(vec3 R, float overdriveMix, float isAlabaster) {
  vec3 rDir = normalize(R);
  float ry = rDir.y;
  float phi = atan(rDir.z, rDir.x);

  vec3 darkLow   = uMetalDark * 0.24;
  vec3 darkHigh  = uMetalDark * 0.72 + uSecondaryColor * 0.020;
  vec3 whiteLow  = vec3(0.14, 0.16, 0.20);
  vec3 whiteHigh = vec3(0.42, 0.46, 0.52);
  vec3 env = mix(
    mix(darkLow, darkHigh, smoothstep(-0.6, 0.8, ry)),
    mix(whiteLow, whiteHigh, smoothstep(-0.6, 0.8, ry)),
    isAlabaster
  );

  // Overhead studio softbox key panel
  float keyElev = smoothstep(0.32, 0.44, ry) * (1.0 - smoothstep(0.76, 0.88, ry));
  float keyAzim = smoothstep(0.45, 0.78, cos(phi - 0.65));
  env += uMetalSpec * (keyElev * keyAzim) * mix(0.70, 0.48, isAlabaster);

  // Left-back primary rim softbox bar
  float sideElev = smoothstep(-0.25, -0.08, ry) * (1.0 - smoothstep(0.42, 0.58, ry));
  float sideAzim = pow(clamp(cos(phi + 2.15), 0.0, 1.0), 10.0);
  vec3 activeRim = mix(uPrimaryColor, uOverdriveColor, overdriveMix * 0.75);
  env += activeRim * (sideElev * sideAzim) * mix(0.86, 0.45, isAlabaster);

  // Razor-thin liquid-chrome horizon accent strip
  float dHor = (ry - 0.03) * 24.0;
  float horizonBand = exp(-dHor * dHor);
  float horizonMod = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(phi * 2.0 + 0.55), 1.6);
  vec3 horizonCol = mix(uMetalSpec * 0.72 + uPrimaryColor * 0.40, uOverdriveColor * 0.88, overdriveMix * 0.65);
  env += horizonCol * horizonBand * horizonMod * mix(0.66, 0.42, isAlabaster);

  // Upper-right studio hair-light strip
  float dStrip = (ry - 0.52) * 16.0;
  float stripBand = exp(-dStrip * dStrip) * pow(clamp(cos(phi - 2.35), 0.0, 1.0), 14.0);
  env += uMetalSpec * stripBand * mix(0.76, 0.45, isAlabaster);

  // Subtle lower bounce
  float dUnder = (ry + 0.42) * 7.5;
  float underBounce = exp(-dUnder * dUnder) * (0.4 + 0.6 * (0.5 + 0.5 * sin(phi * 2.0 - 1.1)));
  vec3 underCol = mix(uSecondaryColor, uAccentColor, overdriveMix * 0.5);
  env += underCol * underBounce * mix(0.18, 0.14, isAlabaster);

  return env;
}

// Thin-film liquid-chrome micro-iridescence modulated strictly within theme harmony
vec3 thinFilmIridescence(float NdotV, float disp, float phase, vec3 cA, vec3 cB, vec3 cC) {
  float opd = (1.0 - NdotV) * 5.2 + disp * 4.5 + phase * 0.35;
  float w1 = 0.5 + 0.5 * sin(opd);
  float w2 = 0.5 + 0.5 * cos(opd * 1.45 + 1.2);
  return mix(mix(cA, cB, w1), cC, w2 * 0.48);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float wGate  = uFormA.y;
  float wCube  = uFormA.z;
  float wHelix = uFormA.w;
  float wSera  = uFormSeraphim;

  // Razor-crisp faceted crystal cube face normals when in Form 2 (HYPERCUBE)
  if (wCube > 0.001) {
    vec3 flatN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)) + vec3(0.0, 0.0, 0.000001));
    if (dot(flatN, N) < 0.0) flatN = -flatN;
    N = normalize(mix(N, flatN, wCube * 0.92));
  }

  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float invNdotV = 1.0 - NdotV;
  float overdriveMix = clamp(max(uOverdrive, wSera * 0.9), 0.0, 1.0);

  // Detect PURE_WHITE alabaster theme & CRYSTAL_CRIMSON translucent ruby glass cleanly
  float minPrim = min(uPrimaryColor.r, min(uPrimaryColor.g, uPrimaryColor.b));
  float isAlabaster = smoothstep(0.55, 0.80, minPrim);
  float crystalFactor = smoothstep(0.45, 0.85, uGlassClarity);
  float subGlass = clamp(uGlassClarity * 0.55, 0.0, 0.55);

  vec3 energyCoreCol = mix(uPrimaryColor, uOverdriveColor, overdriveMix * 0.85);
  vec3 energyEdgeCol = mix(uSecondaryColor, uAccentColor, overdriveMix * 0.70);

  // --- 1. STUDIO REFLECTION, THIN-FILM IRIDESCENCE & 5-PALETTE MATERIAL RESPONSE ---
  vec3 R = reflect(-V, N);
  vec3 studioRefl = sampleSciFiStudioEnv(R, overdriveMix, isAlabaster);

  float fresnelBase = pow(invNdotV, 3.3);
  float fresnelSharp = pow(invNdotV, 4.7);
  float cavityAO = mix(0.24, 1.0, smoothstep(-0.14, 0.20, vDisp));
  float spikeTipPolish = 0.88 + 0.34 * vSpikeMask;

  // A. Obsidian Liquid Chrome / Satin Alabaster Ceramic Body
  vec3 obsidianBody = uMetalDark * (0.15 * cavityAO);
  vec3 Lkey = normalize(vec3(0.55, 0.74, 0.65));
  float lambert = clamp(dot(N, Lkey) * 0.5 + 0.5, 0.0, 1.0);
  vec3 alabasterBody = mix(vec3(0.14, 0.16, 0.20), vec3(0.44, 0.47, 0.52), lambert) * cavityAO;

  vec3 surfaceCol = mix(obsidianBody, alabasterBody, isAlabaster);
  float specReflectance = mix(mix(0.18, 0.95, fresnelBase), mix(0.24, 0.82, fresnelBase), isAlabaster);
  surfaceCol += studioRefl * specReflectance * cavityAO * spikeTipPolish;

  // Subtle liquid-chrome thin-film nano-iridescence on grazing angles (suppressed on PURE_WHITE!)
  vec3 iridTint = thinFilmIridescence(NdotV, vDisp, uFlowPhase, uPrimaryColor, uSecondaryColor, uAccentColor);
  float iridMask = pow(invNdotV, 2.7) * (1.0 - isAlabaster * 0.92) * (0.55 + 0.45 * vSpikeMask);
  surfaceCol += iridTint * iridMask * (0.26 + uEnergy * 0.12) * cavityAO;

  // Mid-clarity subsurface gem warmth (AMBER_GOLD honey glaze, etc.)
  float thinEdge = invNdotV * invNdotV * (0.4 + 0.6 * vSpikeMask);
  surfaceCol += uPrimaryColor * thinEdge * subGlass * (1.0 - isAlabaster) * 0.34;

  // B. Translucent Luminous Ruby Crystal Glass (CRYSTAL_CRIMSON: glassClarity ~ 0.88, coreOpacity ~ 0.78)
  if (crystalFactor > 0.001) {
    vec3 refrDir = refract(-V, N, 1.0 / 1.77);
    if (length(refrDir) < 0.001) refrDir = R;
    vec3 refrEnv = sampleSciFiStudioEnv(refrDir, overdriveMix, 0.0);

    float depthPath = mix(0.35, 1.15, NdotV) * mix(1.0, 0.55, vSpikeMask);
    vec3 rubyTransmit = exp(-depthPath * vec3(0.18, 2.35, 1.95));

    vec3 internalRuby =
      uPrimaryColor * (0.36 + 0.36 * pow(NdotV, 1.1) + 0.28 * vSpikeMask) +
      uSecondaryColor * (0.20 + 0.22 * invNdotV) +
      refrEnv * rubyTransmit * 1.18;

    float glassFresnel = mix(0.08, 0.96, pow(invNdotV, 3.0));
    vec3 glassRim = mix(uAccentColor, uMetalSpec, 0.58) * pow(invNdotV, 3.5) * 0.96;
    vec3 glassRefl = studioRefl * glassFresnel * 1.06;

    vec3 rubyGlassCol = internalRuby * (1.0 - glassFresnel * 0.44) + glassRefl + glassRim;
    surfaceCol = mix(surfaceCol, rubyGlassCol, crystalFactor);
  }

  // Crisp studio specular micro-glints
  vec3 H1 = normalize(Lkey + V);
  float spec1 = pow(max(dot(N, H1), 0.0), mix(135.0, 180.0, crystalFactor));

  vec3 Lrim = normalize(vec3(-0.72, 0.34, -0.58));
  vec3 H2 = normalize(Lrim + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 72.0);

  surfaceCol += uMetalSpec * spec1 * mix(0.90, 1.25, crystalFactor) * cavityAO;
  surfaceCol += energyCoreCol * spec2 * mix(0.56, 0.32, isAlabaster) * cavityAO;

  // Sculptural Fresnel rim outline (crisp readability even in compact widgets!)
  vec3 rimTint = mix(mix(energyCoreCol, iridTint, 0.30), uMetalSpec, isAlabaster * 0.85 + crystalFactor * 0.45 + 0.18);
  float pulseRimBoost = uPulseBurst * mix(0.82, 0.34, isAlabaster) + uVoiceGlow * mix(0.46, 0.20, isAlabaster);
  float rimPower = mix(0.56, 0.36, isAlabaster) + uEnergy * 0.22 + uBeatPulse * 0.24 + overdriveMix * 0.20 + pulseRimBoost;
  surfaceCol += rimTint * fresnelSharp * rimPower;

  // J.A.R.V.I.S. vocal cadence core luminescence (smooth sentence-level breathing, zero consonant flicker)
  if (uVoiceGlow > 0.002) {
    float voiceBand = 0.5 + 0.5 * sin(vObjDir.y * 10.5 - uFlowPhase * 3.1);
    float voiceEquat = pow(clamp(1.0 - abs(vObjDir.y), 0.0, 1.0), 1.35);
    float voiceRim = pow(invNdotV, 2.2) * (0.55 + 0.45 * voiceBand) + voiceEquat * 0.28;
    vec3 voiceHue = mix(energyCoreCol, uAccentColor, 0.48);
    surfaceCol += voiceHue * voiceRim * uVoiceGlow * mix(0.58, 0.24, isAlabaster);
  }

  // --- 2. INTERNAL SUBSURFACE DEPTH PARALLAX & FORM-SPECIFIC ENERGY FISSURES ---
  vec3 pObj = normalize(vObjDir);
  float t = uFlowPhase;

  // Deep internal parallax layer suspended below the obsidian chrome surface
  vec3 deepRefr = refract(-V, N, 1.0 / 1.45);
  vec3 parallaxCoord = pObj + deepRefr * 0.16;
  float deepVein = pow(clamp(ridgeNoise(parallaxCoord * 3.4 + vec3(t * 0.14, -t * 0.18, t * 0.11)), 0.0, 1.0), 4.6);
  vec3 deepSubsurface = energyEdgeCol * deepVein * (0.24 + uEnergy * 0.16) * (1.0 - isAlabaster * 0.65) * (1.0 - wCube * 0.75);

  float cField1 = ridgeNoise(pObj * 4.6 + vec3(t * 0.18, -t * 0.22, t * 0.14));
  float cField2 = ridgeNoise(pObj * 9.2 - vec3(t * 0.28, t * 0.22, -t * 0.16) + vec3(cField1 * 0.42));

  float crackSharp = pow(clamp(cField1, 0.0, 1.0), mix(10.8, 6.6, overdriveMix));
  float microCrack = pow(clamp(cField2, 0.0, 1.0), 13.0) * 0.62;
  float subsurfaceBleed = pow(clamp(cField1, 0.0, 1.0), 3.3) * 0.30;

  // Form 1 (STARGATE): tiny blazing hyper-condensed pulsar core glow
  float gatePulsar = wGate * (0.85 + 0.45 * pow(NdotV, 1.4) + 0.35 * sin(uTime * 7.5));

  // Form 2 (HYPERCUBE): laser-straight neon cube-edge borders & geometric crystal face circuits
  float cubeCircuit = 0.0;
  if (wCube > 0.001) {
    float lInf = max(max(abs(pObj.x), abs(pObj.y)), max(abs(pObj.z), 0.001));
    vec3 fc = abs(pObj / lInf);
    float maxA = max(fc.x, max(fc.y, fc.z));
    float minA = min(fc.x, min(fc.y, fc.z));
    float midA = fc.x + fc.y + fc.z - maxA - minA;

    float edgeBorder = smoothstep(0.86, 0.96, midA);
    float dSquare = abs(midA - 0.56);
    float innerSquare = 1.0 - smoothstep(0.012, 0.036, dSquare);
    float crossTrace = (1.0 - smoothstep(0.01, 0.028, minA)) * smoothstep(0.18, 0.26, midA);
    float scanWave = 0.72 + 0.28 * sin((pObj.y + pObj.x) * 14.0 - t * 3.8);

    cubeCircuit = (edgeBorder * 1.38 + innerSquare * 0.85 + crossTrace * 0.55) * scanWave * wCube;
  }

  // Form 3 (HELIX): twin luminous double-helical ribbons + glowing DNA base-pair rungs
  float helixGlow = 0.0;
  if (wHelix > 0.001) {
    float phi = atan(pObj.z, pObj.x);
    float twist = phi - pObj.y * 8.5 - t * 1.85;
    float s1 = pow(clamp(cos(twist) * 0.5 + 0.5, 0.0, 1.0), 10.0);
    float s2 = pow(clamp(cos(twist + 3.14159265) * 0.5 + 0.5, 0.0, 1.0), 10.0);
    float rungs = pow(clamp(abs(sin(pObj.y * 28.0)), 0.0, 1.0), 12.0) * 0.45;
    float travel = 0.65 + 0.35 * sin(pObj.y * 10.0 - t * 4.4);
    helixGlow = (max(s1, s2) * 1.48 + rungs) * travel * wHelix;
  }

  float organicMask = 1.0 - wCube * 0.88 - wHelix * 0.62;
  float valleyGate = mix(0.28, 1.0, smoothstep(0.18, 0.85, vValley));
  float combinedCrack = (crackSharp * valleyGate + microCrack * vValley) * max(organicMask, 0.0)
    + gatePulsar * 1.15
    + cubeCircuit
    + helixGlow;

  float pulseDrive = 0.74 + uMid * 0.46 + uBeatPulse * 0.50 + uPulseBurst * 0.98 + uVoiceGlow * 0.46 + uChaos * 0.38 + uEmpStrength * 0.38;
  float crackPower = uCrackIntensity * pulseDrive * mix(1.0, 0.64, isAlabaster);

  vec3 fissureColor =
    deepSubsurface * valleyGate +
    energyEdgeCol * (subsurfaceBleed * valleyGate * max(organicMask, 0.0) * crackPower * 0.58) +
    energyCoreCol * (combinedCrack * crackPower * 1.25);

  float hotCoreMask = smoothstep(0.55, 1.30, combinedCrack * crackPower);
  fissureColor += uMetalSpec * hotCoreMask * mix(0.52, 0.32, isAlabaster);

  // Subtle internal pulse flash lifting fissures cleanly on strong drum hits
  vec3 pulseCoreFlash = mix(energyCoreCol, uAccentColor, 0.50) * (uPulseBurst * (0.22 + 0.48 * fresnelBase) * mix(1.0, 0.36, isAlabaster));
  vec3 empFlash = mix(uPrimaryColor, uAccentColor, 0.4) * vEmpWave * 1.12;

  vec3 finalColor = surfaceCol + fissureColor + pulseCoreFlash + empFlash;

  // Disciplined soft HDR shoulder preserving crisp chrome highlights & preventing whiteout
  finalColor = finalColor / (vec3(1.0) + finalColor * mix(0.16, 0.30, isAlabaster));

  // Translucent glass alpha for CRYSTAL_CRIMSON (uCoreOpacity < 0.99); solid 1.0 for opaque themes
  float edgeOpacity = clamp(invNdotV * invNdotV * 0.65 + combinedCrack * 0.32 + spec1 * 0.4, 0.0, 1.0);
  float glassAlpha = mix(uCoreOpacity * 0.66, 0.96, edgeOpacity);
  float outAlpha = mix(1.0, glassAlpha, step(uCoreOpacity, 0.99));

  gl_FragColor = vec4(finalColor, outAlpha);
}
`;

export const CORONA_VERTEX_SHADER = /* glsl */`
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;

  mat3 m3 = mat3(modelMatrix);
  vec3 c0 = cross(m3[1], m3[2]);
  vec3 c1 = cross(m3[2], m3[0]);
  vec3 c2 = cross(m3[0], m3[1]);
  vWorldNormal = normalize(mat3(c0, c1, c2) * normal + vec3(0.0, 0.0, 0.000001));

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const CORONA_FRAGMENT_SHADER = /* glsl */`
uniform float uTime;
uniform float uFlowPhase;
uniform float uEnergy;
uniform float uMid;
uniform float uBeatPulse;
uniform float uPulseBurst;
uniform float uVoiceGlow;
uniform float uChaos;
uniform float uOverdrive;
uniform float uEmpPulse;
uniform float uEmpStrength;
uniform float uGlassClarity;
uniform vec3 uPrimaryColor;
uniform vec3 uSecondaryColor;
uniform vec3 uOverdriveColor;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalDir;

${GLSL_SIMPLEX_3D}

void main() {
  vec3 N = -normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float outerFade = smoothstep(0.0, 0.54, ndv);
  float coreHug = pow(ndv, 2.7) * outerFade;

  vec3 dir = normalize(vLocalDir);
  float t = uFlowPhase;
  float wisp1 = snoise(dir * 2.8 + vec3(t * 0.24, -t * 0.32, t * 0.17)) * 0.5 + 0.5;
  float wisp2 = snoise(dir * 5.2 - vec3(t * 0.36, t * 0.20, -t * 0.26)) * 0.5 + 0.5;
  float plasma = mix(0.64, 1.16, wisp1 * 0.65 + wisp2 * 0.35);

  float scanPos = sin(uTime * 0.85) * 0.55;
  float dScan = (dir.y - scanPos) * 18.0;
  float scanRing = exp(-dScan * dScan) * smoothstep(0.06, 0.45, ndv);
  float scanFlicker = 0.65 + 0.35 * sin(atan(dir.z, dir.x) * 6.0 - t * 4.0);

  float empEnv = uEmpStrength > 0.001
    ? uEmpStrength
    : (uEmpPulse > 0.001 ? sin(clamp(uEmpPulse, 0.0, 1.0) * 3.14159265) : 0.0);

  vec3 baseGlowCol = mix(uPrimaryColor, uOverdriveColor, clamp(uOverdrive, 0.0, 1.0));
  vec3 outerTintCol = mix(uSecondaryColor, uOverdriveColor, clamp(uOverdrive * 0.72, 0.0, 1.0));
  vec3 coronaColor = mix(outerTintCol, baseGlowCol, smoothstep(0.12, 0.68, ndv));

  float minPrim = min(uPrimaryColor.r, min(uPrimaryColor.g, uPrimaryColor.b));
  float isAlabaster = smoothstep(0.55, 0.80, minPrim);
  float clarityBoost = 1.0 + uGlassClarity * 0.22 - isAlabaster * 0.32;

  float energyScale = (0.20 + uEnergy * 0.14 + uMid * 0.12 + uBeatPulse * 0.12 + uPulseBurst * 0.24 + uVoiceGlow * 0.22 + uChaos * 0.16 + empEnv * 0.26) * clarityBoost;
  vec3 finalGlow = coronaColor * coreHug * plasma * energyScale;
  finalGlow += baseGlowCol * scanRing * scanFlicker * (0.18 + uBeatPulse * 0.14 + uPulseBurst * 0.24 + uVoiceGlow * 0.22 + uOverdrive * 0.14) * clarityBoost;

  gl_FragColor = vec4(finalGlow, 1.0);
}
`;

// Form 1 (STARGATE) Hollow Event-Horizon Portal Aperture Ring Shader
export const PORTAL_VERTEX_SHADER = /* glsl */`
varying vec2 vLocalPos;

void main() {
  vLocalPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PORTAL_FRAGMENT_SHADER = /* glsl */`
uniform float uTime;
uniform float uFlowPhase;
uniform float uPortalAlpha;
uniform float uEnergy;
uniform float uMid;
uniform float uBeatPulse;
uniform float uVoiceGlow;
uniform vec4 uAudioPulses[3];
uniform float uEmpStrength;
uniform vec3 uPrimaryColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;

varying vec2 vLocalPos;

${GLSL_SIMPLEX_3D}

void main() {
  float r = length(vLocalPos);
  float angle = atan(vLocalPos.y, vLocalPos.x);

  float innerEdge = smoothstep(2.22, 2.52, r);
  float outerEdge = 1.0 - smoothstep(2.74, 3.08, r);
  float band = innerEdge * outerEdge;

  float dLip = (r - 2.56) * 14.0;
  float hotLip = exp(-dLip * dLip);

  float t = uFlowPhase;
  vec3 pNoise = vec3(cos(angle) * 2.2, sin(angle) * 2.2, r * 1.4 - t * 0.85);
  float swirl = snoise(pNoise + vec3(0.0, 0.0, t * 0.35)) * 0.5 + 0.5;
  float ripple = 0.5 + 0.5 * sin(r * 22.0 - t * 4.8 + swirl * 3.5);
  float chevronHarmonic = 0.72 + 0.28 * cos(angle * 8.0 - uTime * 1.8);

  float portalWave = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 ap = uAudioPulses[i];
    if (ap.y > 0.002) {
      float dP = (r - ap.x) / 0.58;
      portalWave += exp(-dP * dP) * ap.y;
    }
  }
  portalWave = clamp(portalWave, 0.0, 1.4);

  vec3 col = mix(uSecondaryColor, uPrimaryColor, clamp(swirl * 0.7 + ripple * 0.35, 0.0, 1.0));
  col = mix(col, uAccentColor, clamp(hotLip * 0.75 + portalWave * 0.55, 0.0, 1.0));

  float intensity = (band * (0.42 + ripple * 0.38) + hotLip * 0.85)
    * chevronHarmonic
    * (0.76 + uMid * 0.35 + uBeatPulse * 0.32 + portalWave * 0.92 + uVoiceGlow * 0.35 + uEnergy * 0.2 + uEmpStrength * 0.45);

  vec3 finalGlow = col * intensity * uPortalAlpha;
  gl_FragColor = vec4(finalGlow, clamp(intensity * uPortalAlpha, 0.0, 1.0));
}
`;

export function createCoreUniforms(theme) {
  return {
    uTime: { value: 0.0 },
    uFlowPhase: { value: 0.0 },
    uFormA: { value: new THREE.Vector4(1.0, 0.0, 0.0, 0.0) },
    uFormSeraphim: { value: 0.0 },
    uSpikeIntensity: { value: 1.15 },
    uCrackIntensity: { value: 0.58 },
    uBass: { value: 0.0 },
    uMid: { value: 0.0 },
    uTreble: { value: 0.0 },
    uEnergy: { value: 0.0 },
    uBeatPulse: { value: 0.0 },
    uPulseBurst: { value: 0.0 },
    uVoiceGlow: { value: 0.0 },
    uChaos: { value: 0.0 },
    uOverdrive: { value: 0.0 },
    uEmpPulse: { value: 0.0 },
    uEmpStrength: { value: 0.0 },
    uPointer: { value: new THREE.Vector2(0.0, 0.0) },
    uGlassClarity: { value: theme.glassClarity !== undefined ? theme.glassClarity : 0.22 },
    uCoreOpacity: { value: theme.coreOpacity !== undefined ? theme.coreOpacity : 1.0 },
    uMetalDark: { value: new THREE.Color(theme.metalDark) },
    uMetalSpec: { value: new THREE.Color(theme.metalSpec) },
    uPrimaryColor: { value: new THREE.Color(theme.primary) },
    uSecondaryColor: { value: new THREE.Color(theme.secondary) },
    uAccentColor: { value: new THREE.Color(theme.accent) },
    uOverdriveColor: { value: new THREE.Color(theme.overdrive) }
  };
}

export function createCoronaUniforms(theme) {
  return {
    uTime: { value: 0.0 },
    uFlowPhase: { value: 0.0 },
    uEnergy: { value: 0.0 },
    uMid: { value: 0.0 },
    uBeatPulse: { value: 0.0 },
    uPulseBurst: { value: 0.0 },
    uVoiceGlow: { value: 0.0 },
    uChaos: { value: 0.0 },
    uOverdrive: { value: 0.0 },
    uEmpPulse: { value: 0.0 },
    uEmpStrength: { value: 0.0 },
    uGlassClarity: { value: theme.glassClarity !== undefined ? theme.glassClarity : 0.22 },
    uPrimaryColor: { value: new THREE.Color(theme.primary) },
    uSecondaryColor: { value: new THREE.Color(theme.secondary) },
    uOverdriveColor: { value: new THREE.Color(theme.overdrive) }
  };
}

export function createPortalUniforms(theme) {
  return {
    uTime: { value: 0.0 },
    uFlowPhase: { value: 0.0 },
    uPortalAlpha: { value: 0.0 },
    uEnergy: { value: 0.0 },
    uMid: { value: 0.0 },
    uBeatPulse: { value: 0.0 },
    uVoiceGlow: { value: 0.0 },
    uAudioPulses: {
      value: [
        new THREE.Vector4(0, 0, 0, 1),
        new THREE.Vector4(0, 0, 0, 1),
        new THREE.Vector4(0, 0, 0, 1)
      ]
    },
    uEmpStrength: { value: 0.0 },
    uPrimaryColor: { value: new THREE.Color(theme.primary) },
    uSecondaryColor: { value: new THREE.Color(theme.secondary) },
    uAccentColor: { value: new THREE.Color(theme.accent) }
  };
}
