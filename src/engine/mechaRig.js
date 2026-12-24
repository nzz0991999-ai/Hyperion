import * as THREE from 'three';
import { FORMS, THEMES } from '../contracts.js';

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function isWhiteTheme(theme) {
  if (!theme) return false;
  if (theme.id === 'PURE_WHITE') return true;
  const c = new THREE.Color(theme.primary);
  return Math.min(c.r, c.g, c.b) > 0.72;
}

// --- LUMINOUS FLOWING ORBITAL PLASMA ENERGY RIBBON SHADERS ---
// Uses monotonic CPU-integrated uRibbonPhase (NEVER uTime * audio!)
const RIBBON_VERTEX_SHADER = /* glsl */`
uniform float uRibbonPhase;
uniform float uHelixPitch;
uniform float uHelixDir;
uniform float uWaveAmp;

varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;

  // Smoothly stretch flat orbital arc into a vertical 3D cosmic helix in Form 3 (HELIX)
  float centeredU = uv.x - 0.5;
  pos.z += centeredU * uHelixPitch * uHelixDir;

  // Delicate silky plasma undulation along the ribbon
  float ripple = sin(uv.x * 12.5663706 - uRibbonPhase * 1.45) * uWaveAmp;
  pos.z += ripple * sin(uv.x * 3.14159265);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */`
uniform float uRibbonPhase;
uniform float uPhaseOffset;
uniform float uIntensity;
uniform float uEnergy;
uniform float uBeatPulse;
uniform float uOverdrive;
uniform vec3 uPrimaryColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;
uniform vec3 uOverdriveColor;

varying vec2 vUv;

void main() {
  // Silky head/tail fade (zero hard cutoff)
  float endFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));

  // Razor-bright plasma core filament + soft glowing aura sheath across ribbon width
  float dCore = (vUv.y - 0.5) * 6.8;
  float coreLine = exp(-dCore * dCore);
  float dAura = (vUv.y - 0.5) * 2.6;
  float auraSheath = exp(-dAura * dAura);

  // Flowing multi-harmonic energy streams driven by monotonic CPU-integrated uRibbonPhase
  float flowCoord = vUv.x * 6.2831853 - uRibbonPhase + uPhaseOffset;
  float stream1 = 0.5 + 0.5 * sin(flowCoord * 2.0);
  float stream2 = 0.5 + 0.5 * sin(flowCoord * 5.0 + 1.7);
  float pulsePacket = pow(clamp(0.5 + 0.5 * cos(vUv.x * 6.2831853 - uRibbonPhase * 1.65 + uPhaseOffset), 0.0, 1.0), 4.0);

  float flowEnergy = 0.42 + stream1 * 0.32 + stream2 * 0.18 + pulsePacket * 0.72;

  // Color harmony blends smoothly with active theme crossfade + Seraphim overdrive
  vec3 activePrim = mix(uPrimaryColor, uOverdriveColor, clamp(uOverdrive * 0.75, 0.0, 1.0));
  vec3 col = mix(uSecondaryColor, activePrim, clamp(0.35 + stream1 * 0.45 + coreLine * 0.35, 0.0, 1.0));
  col = mix(col, uAccentColor, clamp(coreLine * (0.45 + pulsePacket * 0.45), 0.0, 1.0));

  float brightness = (coreLine * 1.05 + auraSheath * 0.34)
    * endFade
    * flowEnergy
    * uIntensity
    * (0.72 + uEnergy * 0.38 + uBeatPulse * 0.35);

  gl_FragColor = vec4(col * brightness, clamp(brightness, 0.0, 1.0));
}
`;

// Build normalized radius=1.0 tapered curved orbital ribbon geometry in XY plane
function createOrbitalRibbonGeometry(arcRad = 4.95, halfWidth = 0.072, segments = 96) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = (u - 0.5) * arcRad;
    const c = Math.cos(angle);
    const s = Math.sin(angle);

    // Graceful tapered needle tips at both ends of the orbital ribbon
    const taper = Math.pow(Math.max(0.0, Math.sin(u * Math.PI)), 0.55);
    const hw = halfWidth * (0.12 + 0.88 * taper);

    const rIn = 1.0 - hw;
    const rOut = 1.0 + hw;

    positions.push(c * rIn, s * rIn, 0);
    uvs.push(u, 0);

    positions.push(c * rOut, s * rOut, 0);
    uvs.push(u, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Procedural high-contrast studio HDRI-style equirectangular reflection texture for brushed titanium
function createStudioEnvTexture(theme) {
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);

  const darkCol = new THREE.Color(theme.metalDark);
  const specCol = new THREE.Color(theme.metalSpec);
  const primCol = new THREE.Color(theme.primary);
  const secCol = new THREE.Color(theme.secondary);
  const accCol = new THREE.Color(theme.accent);
  const whiteMode = isWhiteTheme(theme);

  const tmp = new THREE.Color();

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const elev = (v - 0.5) * Math.PI;
    const ry = Math.sin(elev);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const phi = (u - 0.5) * Math.PI * 2.0;

      const domeMix = clamp01((ry + 0.6) / 1.4);
      let r = whiteMode ? lerp(0.16, 0.44, domeMix) : darkCol.r * lerp(0.18, 0.52, domeMix);
      let g = whiteMode ? lerp(0.18, 0.47, domeMix) : darkCol.g * lerp(0.18, 0.52, domeMix);
      let b = whiteMode ? lerp(0.22, 0.53, domeMix) : darkCol.b * lerp(0.18, 0.52, domeMix);

      const keyElev = THREE.MathUtils.smoothstep(ry, 0.30, 0.52) * (1.0 - THREE.MathUtils.smoothstep(ry, 0.74, 0.92));
      const keyAzim = THREE.MathUtils.smoothstep(Math.cos(phi - 0.65), 0.28, 0.78);
      const keyPanel = keyElev * keyAzim * (whiteMode ? 0.62 : 0.92);
      r += specCol.r * keyPanel;
      g += specCol.g * keyPanel;
      b += specCol.b * keyPanel;

      const sideElev = THREE.MathUtils.smoothstep(ry, -0.28, 0.02) * (1.0 - THREE.MathUtils.smoothstep(ry, 0.42, 0.64));
      const sideAzim = Math.pow(Math.max(0.0, Math.cos(phi + 2.1)), 6.0);
      const sidePanel = sideElev * sideAzim * (whiteMode ? 0.48 : 0.88);
      r += primCol.r * sidePanel;
      g += primCol.g * sidePanel;
      b += primCol.b * sidePanel;

      const rightAzim = Math.pow(Math.max(0.0, Math.cos(phi - 2.2)), 8.0);
      const rightPanel = sideElev * rightAzim * (whiteMode ? 0.42 : 0.68);
      r += (specCol.r * 0.5 + secCol.r * 0.5) * rightPanel;
      g += (specCol.g * 0.5 + secCol.g * 0.5) * rightPanel;
      b += (specCol.b * 0.5 + secCol.b * 0.5) * rightPanel;

      const dHor = (ry - 0.02) * 18.0;
      const horizon = Math.exp(-dHor * dHor) * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.cos(phi * 2.0 + 0.6), 1.5)) * (whiteMode ? 0.48 : 0.75);
      r += (specCol.r * 0.7 + primCol.r * 0.3) * horizon;
      g += (specCol.g * 0.7 + primCol.g * 0.3) * horizon;
      b += (specCol.b * 0.7 + primCol.b * 0.3) * horizon;

      const dUnder = (ry + 0.44) * 6.5;
      const under = Math.exp(-dUnder * dUnder) * 0.16;
      r += (secCol.r * 0.65 + accCol.r * 0.35) * under;
      g += (secCol.g * 0.65 + accCol.g * 0.35) * under;
      b += (secCol.b * 0.65 + accCol.b * 0.35) * under;

      tmp.setRGB(
        r / (1.0 + r * 0.45),
        g / (1.0 + g * 0.45),
        b / (1.0 + b * 0.45)
      );
      tmp.convertLinearToSRGB();

      const idx = (y * width + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(tmp.r * 255)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(tmp.g * 255)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(tmp.b * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Procedural brushed CNC titanium bump & roughness map
function createBrushedMetalTexture() {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, 256, 256);

      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let i = 0; i < 650; i++) {
        const y = rand() * 256;
        const lum = Math.round(112 + rand() * 62);
        ctx.fillStyle = `rgba(${lum},${lum},${lum},0.30)`;
        ctx.fillRect(0, y, 256, 1 + rand() * 1.4);
      }

      ctx.strokeStyle = 'rgba(42,42,42,0.40)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 64);
      ctx.lineTo(256, 64);
      ctx.moveTo(0, 192);
      ctx.lineTo(256, 192);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.stroke();

      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      tex.needsUpdate = true;
      return tex;
    }
  }

  const size = 64;
  const buf = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const rowVal = 122 + ((y * 37) % 34);
    for (let x = 0; x < size; x++) {
      const v = Math.min(255, rowVal + ((x * 7 + y * 13) % 14));
      const i = (y * size + x) * 4;
      buf[i] = v;
      buf[i + 1] = v;
      buf[i + 2] = v;
      buf[i + 3] = 255;
    }
  }
  const fallback = new THREE.DataTexture(buf, size, size, THREE.RGBAFormat);
  fallback.wrapS = THREE.RepeatWrapping;
  fallback.wrapT = THREE.RepeatWrapping;
  fallback.needsUpdate = true;
  return fallback;
}

// Create a beveled extruded annular arc segment (or full 360° ring with clean hole) centered around Z = 0
function createBeveledArcGeometry(innerR, outerR, startAngle, endAngle, depth, bevel = 0.015, curveSegments = 24) {
  const shape = new THREE.Shape();
  const isFullCircle = Math.abs(endAngle - startAngle) >= Math.PI * 2.0 - 0.0001;

  if (isFullCircle) {
    shape.absarc(0, 0, outerR, 0, Math.PI * 2.0, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2.0, true);
    shape.holes.push(hole);
  } else {
    shape.absarc(0, 0, outerR, startAngle, endAngle, false);
    shape.absarc(0, 0, innerR, endAngle, startAngle, true);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
    curveSegments
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

// Sculpted tapered curved titanium armor petal plate (+Y = hinge->tip, +X = exterior armor, -X = inner conduit)
function createArmorPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.lineTo(0.115, 0.04);
  shape.quadraticCurveTo(0.14, 0.42, 0.055, 0.80);
  shape.lineTo(-0.045, 1.06);
  shape.lineTo(-0.105, 1.04);
  shape.quadraticCurveTo(-0.015, 0.68, 0.012, 0.34);
  shape.lineTo(-0.025, 0.06);
  shape.closePath();

  const width = 0.38;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 16
  });
  geo.translate(0, 0, -width * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp01(y / 1.08);
    const taper = 1.0 + Math.sin(t * Math.PI) * 0.12 - Math.pow(t, 1.55) * 0.62;
    pos.setZ(i, z * taper);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createPetalConduitGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.012, 0.14);
  shape.quadraticCurveTo(0.012, 0.48, -0.045, 0.94);
  shape.lineTo(-0.068, 0.92);
  shape.quadraticCurveTo(-0.012, 0.48, -0.032, 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.054,
    bevelEnabled: false,
    curveSegments: 14
  });
  geo.translate(0, 0, -0.027);
  return geo;
}

function createVernierTicksGeometry(radius, tickCount, majorEvery = 6, minorLen = 0.055, majorLen = 0.13, arcSegments = 4) {
  const verts = [];

  for (let i = 0; i < tickCount; i++) {
    const angle = (i / tickCount) * Math.PI * 2.0;
    const isMajor = (i % majorEvery) === 0;
    const len = isMajor ? majorLen : minorLen;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    verts.push(c * radius, s * radius, 0);
    verts.push(c * (radius + len), s * (radius + len), 0);
  }

  const arcR = radius + minorLen * 0.45;
  const segStep = (Math.PI * 2.0) / arcSegments;
  const subDiv = 18;
  for (let a = 0; a < arcSegments; a++) {
    const start = a * segStep + 0.14;
    const end = (a + 1) * segStep - 0.14;
    for (let k = 0; k < subDiv; k++) {
      const t0 = lerp(start, end, k / subDiv);
      const t1 = lerp(start, end, (k + 1) / subDiv);
      verts.push(Math.cos(t0) * arcR, Math.sin(t0) * arcR, 0);
      verts.push(Math.cos(t1) * arcR, Math.sin(t1) * arcR, 0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

function createHypercubeLatticeGeometry(outerHalf = 2.25, innerHalf = 1.28) {
  const verts = [];

  const addCubeEdges = (h) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      pts.push([
        (i & 1) ? h : -h,
        (i & 2) ? h : -h,
        (i & 4) ? h : -h
      ]);
    }
    for (let i = 0; i < 8; i++) {
      for (let bit = 0; bit < 3; bit++) {
        const j = i | (1 << bit);
        if (j !== i) {
          verts.push(...pts[i], ...pts[j]);
        }
      }
    }
    return pts;
  };

  const outerPts = addCubeEdges(outerHalf);
  const innerPts = addCubeEdges(innerHalf);
  for (let i = 0; i < 8; i++) {
    verts.push(...outerPts[i], ...innerPts[i]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

const CUBE_CORNERS = [
  [-1, -1, -1],
  [ 1, -1, -1],
  [-1,  1, -1],
  [ 1,  1, -1],
  [-1, -1,  1],
  [ 1, -1,  1],
  [-1,  1,  1],
  [ 1,  1,  1]
];

const SERAPHIM_WINGS = [
  { side: -1, tier: 0, x: -1.90, y:  0.85, z: -0.15 },
  { side: -1, tier: 1, x: -2.85, y:  0.25, z: -0.38 },
  { side: -1, tier: 2, x: -3.80, y: -0.35, z: -0.62 },
  { side: -1, tier: 3, x: -4.70, y: -0.95, z: -0.88 },
  { side:  1, tier: 0, x:  1.90, y:  0.85, z: -0.15 },
  { side:  1, tier: 1, x:  2.85, y:  0.25, z: -0.38 },
  { side:  1, tier: 2, x:  3.80, y: -0.35, z: -0.62 },
  { side:  1, tier: 3, x:  4.70, y: -0.95, z: -0.88 }
];

// Compute target titanium PBR & studio light profile for a given theme
function computeThemeRigProfile(theme) {
  const whiteMode = isWhiteTheme(theme);
  const rubyMode = (theme.glassClarity !== undefined ? theme.glassClarity : 0.22) > 0.65;
  const amberMode = theme.id === 'AMBER_GOLD';
  const abyssMode = theme.id === 'ABYSS';

  const darkBase = new THREE.Color(theme.metalDark);
  const specBase = new THREE.Color(theme.metalSpec);
  const primBase = new THREE.Color(theme.primary);

  let darkCol, midCol, carbonCol;
  let darkMetalness, darkRoughness, darkEnvInt;
  let midMetalness, midRoughness, midEnvInt;
  let carbonMetalness, carbonRoughness;

  if (whiteMode) {
    darkCol = new THREE.Color('#8492a8');
    darkMetalness = 0.56;
    darkRoughness = 0.36;
    darkEnvInt = 1.48;

    midCol = new THREE.Color('#bac7db');
    midMetalness = 0.64;
    midRoughness = 0.34;
    midEnvInt = 1.62;

    carbonCol = new THREE.Color('#384254');
    carbonMetalness = 0.44;
    carbonRoughness = 0.52;
  } else if (rubyMode) {
    darkCol = darkBase.clone();
    darkMetalness = 0.88;
    darkRoughness = 0.32;
    darkEnvInt = 1.88;

    midCol = darkBase.clone().lerp(specBase, 0.16);
    midMetalness = 0.90;
    midRoughness = 0.32;
    midEnvInt = 1.92;

    carbonCol = darkBase.clone().multiplyScalar(0.55);
    carbonMetalness = 0.42;
    carbonRoughness = 0.54;
  } else if (amberMode) {
    darkCol = darkBase.clone();
    darkMetalness = 0.90;
    darkRoughness = 0.33;
    darkEnvInt = 1.85;

    midCol = darkBase.clone().lerp(primBase, 0.22);
    midMetalness = 0.92;
    midRoughness = 0.32;
    midEnvInt = 1.92;

    carbonCol = darkBase.clone().multiplyScalar(0.52);
    carbonMetalness = 0.42;
    carbonRoughness = 0.56;
  } else {
    darkCol = darkBase.clone();
    darkMetalness = 0.90;
    darkRoughness = 0.34;
    darkEnvInt = abyssMode ? 1.76 : 1.84;

    midCol = darkBase.clone().lerp(specBase, abyssMode ? 0.10 : 0.14);
    midMetalness = 0.92;
    midRoughness = 0.32;
    midEnvInt = abyssMode ? 1.84 : 1.90;

    carbonCol = darkBase.clone().multiplyScalar(0.52);
    carbonMetalness = 0.42;
    carbonRoughness = 0.56;
  }

  return {
    darkCol,
    darkMetalness,
    darkRoughness,
    darkEnvInt,
    midCol,
    midMetalness,
    midRoughness,
    midEnvInt,
    carbonCol,
    carbonMetalness,
    carbonRoughness,
    conduitOpacity: rubyMode ? 0.88 : 1.0,
    whiteBlend: whiteMode ? 1.0 : 0.0,
    keyLightInt: whiteMode ? 1.85 : 2.55,
    hemiLightInt: whiteMode ? 0.55 : 0.34,
    specCol: specBase.clone(),
    primaryCol: primBase.clone(),
    secondaryCol: new THREE.Color(theme.secondary),
    accentCol: new THREE.Color(theme.accent),
    overdriveCol: new THREE.Color(theme.overdrive),
    metalDarkCol: darkBase.clone()
  };
}

export class MechaRig {
  constructor(scene, theme = THEMES.CYAN_INDIGO) {
    this.scene = scene;
    this.theme = theme || THEMES.CYAN_INDIGO;

    this._disposables = {
      geometries: [],
      materials: [],
      textures: []
    };

    this.root = new THREE.Group();
    this.root.name = 'MechaRigRoot';

    this.lightsGroup = new THREE.Group();
    this.lightsGroup.name = 'MechaStudioLights';

    // 1. Pre-build & cache ALL 5 theme studio envMaps ONCE (zero CPU stall on theme switch!)
    this._envMaps = {};
    for (const key of Object.keys(THEMES)) {
      const tex = createStudioEnvTexture(THEMES[key]);
      this._envMaps[THEMES[key].id || key] = tex;
      this._disposables.textures.push(tex);
    }
    this.envMap = this._getOrBuildEnvMap(this.theme);

    this.brushedTex = createBrushedMetalTexture();
    this._disposables.textures.push(this.brushedTex);

    // 2. Hard-Surface Titanium & Theme-Adaptive Accent Materials
    this._initMaterials();

    // 3. Studio PBR Lighting Rig + Dynamic Core & Orbital PointLights
    this._initLights();

    // 4. Build 3 Concentric Machined Containment Gimbal Rings (r = 1.95, 2.55, 3.18)
    this.rings = [];
    this._initGimbalRings();

    // 5. Build 8 Independent Articulated Curved Titanium Armor Petals
    this.petals = [];
    this._initArmorPetals();

    // 6. Build 3 Luminous Flowing Orbital Plasma Energy Ribbons (5-form 3D morphing!)
    this.ribbons = [];
    this._initOrbitalRibbons();

    // 7. Build Polar Emitter Pylons, Holographic Precision Arcs & Hypercube 4D Lattice
    this.northPylon = null;
    this.southPylon = null;
    this.holoEquatorialInner = null;
    this.holoEquatorialOuter = null;
    this.hypercubeLattice = null;
    this._initPolarPylonsAndHolo();

    // Smooth Aurora Theme Crossfade State
    this._themeFadeSpeed = 1.6;
    this._currentProfile = computeThemeRigProfile(this.theme);
    this._targetProfile = computeThemeRigProfile(this.theme);
    this._currentConduitOpacity = this._currentProfile.conduitOpacity;
    this._currentWhiteBlend = this._currentProfile.whiteBlend;

    // Smooth Audio Envelope Filter State (attack ~ 10/s, release ~ 4/s -> velvety fluid breathing!)
    this._smoothBass = 0.0;
    this._smoothMid = 0.0;
    this._smoothTreble = 0.0;
    this._smoothEnergy = 0.0;
    this._smoothBeat = 0.0;

    // Kinetic & monotonic phase state
    this._prevEmpPulse = 0.0;
    this._prevChaos = 0.0;
    this._crownAngle = 0.0;
    this._helixSpin = 0.0;
    this._ribbonPhase = 0.0;
    this._polarY = 2.05;
    this._polarVel = 0.0;
    this._formWeights = new Float32Array(5);

    // Reusable scratch objects (zero GC overhead in frame loop)
    this._colWorkA = new THREE.Color();
    this._colWorkB = new THREE.Color();
    this._vPosA = new THREE.Vector3();
    this._vPosB = new THREE.Vector3();
    this._vPosBlend = new THREE.Vector3();
    this._vScaleA = new THREE.Vector3();
    this._vScaleB = new THREE.Vector3();
    this._vScaleBlend = new THREE.Vector3();
    this._qA = new THREE.Quaternion();
    this._qB = new THREE.Quaternion();
    this._qBlend = new THREE.Quaternion();
    this._eTmp = new THREE.Euler(0, 0, 0, 'YXZ');
    this._mBasis = new THREE.Matrix4();
    this._bX = new THREE.Vector3();
    this._bY = new THREE.Vector3();
    this._bZ = new THREE.Vector3();
    this._vTmp1 = new THREE.Vector3();
    this._vTmp2 = new THREE.Vector3();

    this._applyProfileImmediate(this._currentProfile);
    this._snapInitialPose();

    if (this.scene) {
      this.scene.add(this.lightsGroup);
      this.scene.add(this.root);
    }
  }

  _getOrBuildEnvMap(theme) {
    const id = theme && theme.id;
    if (id && this._envMaps[id]) {
      return this._envMaps[id];
    }
    const custom = createStudioEnvTexture(theme);
    if (id) this._envMaps[id] = custom;
    this._disposables.textures.push(custom);
    return custom;
  }

  _trackGeo(geo) {
    this._disposables.geometries.push(geo);
    return geo;
  }

  _trackMat(mat) {
    this._disposables.materials.push(mat);
    return mat;
  }

  _initMaterials() {
    this.titaniumDarkMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.metalDark),
      metalness: 0.90,
      roughness: 0.34,
      bumpMap: this.brushedTex,
      bumpScale: 0.013,
      roughnessMap: this.brushedTex,
      envMap: this.envMap,
      envMapIntensity: 1.82
    }));

    this.titaniumMidMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.metalDark),
      metalness: 0.92,
      roughness: 0.32,
      bumpMap: this.brushedTex,
      bumpScale: 0.010,
      envMap: this.envMap,
      envMapIntensity: 1.90
    }));

    this.carbonMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x090d16),
      metalness: 0.42,
      roughness: 0.56,
      envMap: this.envMap,
      envMapIntensity: 0.72
    }));

    // 3 independent emissive ring materials so radial pulses illuminate Inner -> Mid -> Outer sequentially!
    this.emissiveRingMats = [0, 1, 2].map(() => this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x05090f),
      emissive: new THREE.Color(this.theme.primary),
      emissiveIntensity: 1.45,
      metalness: 0.2,
      roughness: 0.24
    })));
    this.emissiveRingMat = this.emissiveRingMats[0];

    this.emissivePetalMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x05090f),
      emissive: new THREE.Color(this.theme.primary),
      emissiveIntensity: 1.55,
      metalness: 0.2,
      roughness: 0.22
    }));

    this.emissiveAccentMat = this._trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0a0705),
      emissive: new THREE.Color(this.theme.accent),
      emissiveIntensity: 1.30,
      metalness: 0.2,
      roughness: 0.25
    }));

    this.laserBeamMat = this._trackMat(new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.theme.primary),
      transparent: true,
      opacity: 0.60,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));

    this.holoLineMat = this._trackMat(new THREE.LineBasicMaterial({
      color: new THREE.Color(this.theme.primary),
      transparent: true,
      opacity: 0.40,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));

    this.holoAccentLineMat = this._trackMat(new THREE.LineBasicMaterial({
      color: new THREE.Color(this.theme.secondary),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));

    this.hypercubeLineMat = this._trackMat(new THREE.LineBasicMaterial({
      color: new THREE.Color(this.theme.primary),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
  }

  _initLights() {
    this.keyLight = new THREE.DirectionalLight(this.theme.metalSpec, 2.55);
    this.keyLight.position.set(6.5, 8.2, 7.2);
    this.lightsGroup.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(this.theme.primary, 2.25);
    this.rimLight.position.set(-7.5, 4.2, -6.5);
    this.lightsGroup.add(this.rimLight);

    this.underLight = new THREE.DirectionalLight(this.theme.secondary, 1.0);
    this.underLight.position.set(0.5, -7.2, 3.8);
    this.lightsGroup.add(this.underLight);

    this.hemiLight = new THREE.HemisphereLight(this.theme.metalSpec, this.theme.metalDark, 0.34);
    this.lightsGroup.add(this.hemiLight);

    this.corePointLight = new THREE.PointLight(this.theme.primary, 3.2, 14.0, 1.75);
    this.corePointLight.position.set(0, 0, 0);
    this.lightsGroup.add(this.corePointLight);

    this.orbitPointLight = new THREE.PointLight(this.theme.secondary, 2.0, 12.0, 1.85);
    this.orbitPointLight.position.set(3.2, 1.4, 2.4);
    this.lightsGroup.add(this.orbitPointLight);
  }

  _buildMachinedGimbalRing(config, ringIndex = 0) {
    const {
      radius,
      arcCount,
      gapRad,
      width,
      depth,
      hasSensorPods,
      hasTrunnions,
      hasOuterFins,
      hasVernier
    } = config;
    const ringEmissiveMat = this.emissiveRingMats[ringIndex] || this.emissiveRingMat;

    const frame = new THREE.Group();
    const spinner = new THREE.Group();
    frame.add(spinner);

    const step = (Math.PI * 2.0) / arcCount;
    const arcSpan = step - gapRad;
    const innerR = radius - width * 0.5;
    const outerR = radius + width * 0.5;

    const mainArcGeo = this._trackGeo(
      createBeveledArcGeometry(innerR, outerR, -arcSpan * 0.5, arcSpan * 0.5, depth, 0.014, 20)
    );
    const spineGeo = this._trackGeo(
      createBeveledArcGeometry(innerR - 0.042, innerR + 0.008, -arcSpan * 0.46, arcSpan * 0.46, depth * 0.52, 0.006, 16)
    );
    const trackGeo = this._trackGeo(
      createBeveledArcGeometry(radius - 0.014, radius + 0.014, -arcSpan * 0.43, arcSpan * 0.43, 0.016, 0.0, 16)
    );

    const bracketGeo = this._trackGeo(new THREE.BoxGeometry(width * 1.18, 0.14, depth * 1.28));
    const bracketNotchGeo = this._trackGeo(new THREE.BoxGeometry(width * 0.52, 0.075, depth * 1.46));
    const pinGeo = this._trackGeo(new THREE.CylinderGeometry(0.018, 0.026, 0.11, 8));

    const podBodyGeo = hasSensorPods ? this._trackGeo(new THREE.CylinderGeometry(0.056, 0.068, 0.22, 12)) : null;
    const podCollarGeo = hasSensorPods ? this._trackGeo(new THREE.CylinderGeometry(0.074, 0.074, 0.045, 12)) : null;
    const podLensGeo = hasSensorPods ? this._trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12)) : null;
    const podFinGeo = hasSensorPods ? this._trackGeo(new THREE.BoxGeometry(0.018, 0.14, 0.12)) : null;

    const trunnionBaseGeo = hasTrunnions ? this._trackGeo(new THREE.BoxGeometry(0.24, 0.34, depth * 1.65)) : null;
    const trunnionBarGeo = hasTrunnions ? this._trackGeo(new THREE.BoxGeometry(0.05, 0.20, depth * 1.76)) : null;
    const finGeo = hasOuterFins ? this._trackGeo(new THREE.BoxGeometry(0.095, 0.045, depth * 0.85)) : null;

    for (let i = 0; i < arcCount; i++) {
      const midAngle = i * step;

      const arcMesh = new THREE.Mesh(mainArcGeo, this.titaniumDarkMat);
      arcMesh.rotation.z = midAngle;
      spinner.add(arcMesh);

      const spineMesh = new THREE.Mesh(spineGeo, this.titaniumMidMat);
      spineMesh.rotation.z = midAngle;
      spinner.add(spineMesh);

      const trackFront = new THREE.Mesh(trackGeo, ringEmissiveMat);
      trackFront.rotation.z = midAngle;
      trackFront.position.z = depth * 0.5 + 0.008;
      spinner.add(trackFront);

      const trackRear = new THREE.Mesh(trackGeo, ringEmissiveMat);
      trackRear.rotation.z = midAngle;
      trackRear.position.z = -(depth * 0.5 + 0.008);
      spinner.add(trackRear);

      const gapAngle = midAngle + step * 0.5;
      const jointGroup = new THREE.Group();
      jointGroup.position.set(Math.cos(gapAngle) * radius, Math.sin(gapAngle) * radius, 0);
      jointGroup.rotation.z = gapAngle;
      spinner.add(jointGroup);

      if (hasSensorPods) {
        const podBody = new THREE.Mesh(podBodyGeo, this.titaniumDarkMat);
        podBody.rotation.z = Math.PI * 0.5;
        jointGroup.add(podBody);

        const collar = new THREE.Mesh(podCollarGeo, this.titaniumMidMat);
        collar.rotation.z = Math.PI * 0.5;
        collar.position.x = -0.04;
        jointGroup.add(collar);

        const lens = new THREE.Mesh(podLensGeo, ringEmissiveMat);
        lens.rotation.z = Math.PI * 0.5;
        lens.position.x = -0.115;
        jointGroup.add(lens);

        const finTop = new THREE.Mesh(podFinGeo, this.titaniumMidMat);
        finTop.position.set(0.03, 0.08, 0);
        jointGroup.add(finTop);

        const finBot = new THREE.Mesh(podFinGeo, this.titaniumMidMat);
        finBot.position.set(0.03, -0.08, 0);
        jointGroup.add(finBot);
      } else {
        jointGroup.add(new THREE.Mesh(bracketGeo, this.titaniumMidMat));
        jointGroup.add(new THREE.Mesh(bracketNotchGeo, this.carbonMat));

        const pin = new THREE.Mesh(pinGeo, this.emissiveAccentMat);
        pin.rotation.z = Math.PI * 0.5;
        pin.position.x = -width * 0.72;
        jointGroup.add(pin);
      }

      if (hasTrunnions && (i % 2 === 0)) {
        const trunnion = new THREE.Group();
        trunnion.position.set(Math.cos(midAngle) * (radius + 0.02), Math.sin(midAngle) * (radius + 0.02), 0);
        trunnion.rotation.z = midAngle;
        trunnion.add(new THREE.Mesh(trunnionBaseGeo, this.titaniumMidMat));
        const bar = new THREE.Mesh(trunnionBarGeo, this.emissiveAccentMat);
        bar.position.x = 0.07;
        trunnion.add(bar);
        spinner.add(trunnion);
      }

      if (hasOuterFins) {
        for (const offset of [-0.14, 0.14]) {
          const fa = midAngle + offset;
          const fin = new THREE.Mesh(finGeo, this.titaniumMidMat);
          fin.position.set(Math.cos(fa) * (outerR + 0.035), Math.sin(fa) * (outerR + 0.035), 0);
          fin.rotation.z = fa;
          spinner.add(fin);
        }
      }
    }

    if (hasVernier) {
      const vernierGeo = this._trackGeo(createVernierTicksGeometry(outerR + 0.08, 72, 6, 0.055, 0.13, 4));
      spinner.add(new THREE.LineSegments(vernierGeo, this.holoLineMat));
    }

    this.root.add(frame);
    return {
      frame,
      spinner,
      baseRadius: radius,
      spinAngle: 0.0,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      scale: new THREE.Vector3(1, 1, 1),
      scaleVel: new THREE.Vector3(),
      quat: new THREE.Quaternion()
    };
  }

  _initGimbalRings() {
    this.rings.push(this._buildMachinedGimbalRing({
      radius: 1.95,
      arcCount: 4,
      gapRad: 0.26,
      width: 0.16,
      depth: 0.115,
      hasSensorPods: false,
      hasTrunnions: false,
      hasOuterFins: false,
      hasVernier: false
    }, 0));

    this.rings.push(this._buildMachinedGimbalRing({
      radius: 2.55,
      arcCount: 6,
      gapRad: 0.22,
      width: 0.15,
      depth: 0.095,
      hasSensorPods: true,
      hasTrunnions: false,
      hasOuterFins: false,
      hasVernier: false
    }, 1));

    this.rings.push(this._buildMachinedGimbalRing({
      radius: 3.18,
      arcCount: 8,
      gapRad: 0.16,
      width: 0.135,
      depth: 0.082,
      hasSensorPods: false,
      hasTrunnions: true,
      hasOuterFins: true,
      hasVernier: true
    }, 2));
  }

  _initArmorPetals() {
    const petalPlateGeo = this._trackGeo(createArmorPetalGeometry());
    const conduitGeo = this._trackGeo(createPetalConduitGeometry());
    const dorsalRibGeo = this._trackGeo(new THREE.BoxGeometry(0.055, 0.62, 0.065));
    const hingeKnuckleGeo = this._trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 12));
    const hingeYokeGeo = this._trackGeo(new THREE.BoxGeometry(0.14, 0.10, 0.34));
    const carbonChannelGeo = this._trackGeo(new THREE.BoxGeometry(0.025, 0.72, 0.11));
    const sideVentGeo = this._trackGeo(new THREE.BoxGeometry(0.032, 0.24, 0.024));

    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      group.name = `ArmorPetal_${i}`;

      const yoke = new THREE.Mesh(hingeYokeGeo, this.titaniumMidMat);
      yoke.position.set(0.04, 0, 0);
      group.add(yoke);

      const knuckle = new THREE.Mesh(hingeKnuckleGeo, this.carbonMat);
      knuckle.rotation.x = Math.PI * 0.5;
      group.add(knuckle);

      group.add(new THREE.Mesh(petalPlateGeo, this.titaniumDarkMat));

      const dorsalRib = new THREE.Mesh(dorsalRibGeo, this.titaniumMidMat);
      dorsalRib.position.set(0.115, 0.44, 0);
      dorsalRib.rotation.z = 0.14;
      group.add(dorsalRib);

      const channel = new THREE.Mesh(carbonChannelGeo, this.carbonMat);
      channel.position.set(-0.005, 0.50, 0);
      channel.rotation.z = 0.09;
      group.add(channel);

      group.add(new THREE.Mesh(conduitGeo, this.emissivePetalMat));

      const ventLeft = new THREE.Mesh(sideVentGeo, this.emissiveAccentMat);
      ventLeft.position.set(0.055, 0.40, 0.145);
      ventLeft.rotation.z = 0.12;
      group.add(ventLeft);

      const ventRight = new THREE.Mesh(sideVentGeo, this.emissiveAccentMat);
      ventRight.position.set(0.055, 0.40, -0.145);
      ventRight.rotation.z = 0.12;
      group.add(ventRight);

      this.root.add(group);
      this.petals.push({
        index: i,
        group,
        isUpper: (i % 2 === 0),
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scale: 1.0,
        scaleVel: 0.0,
        phase: i * 0.785
      });
    }
  }

  _initOrbitalRibbons() {
    // Shared sleek tapered curved orbital ribbon geometry (normalized radius = 1.0)
    const ribbonGeo = this._trackGeo(createOrbitalRibbonGeometry(4.95, 0.046, 96));

    const helixDirs = [1.0, -1.0, 1.0];
    const phaseOffsets = [0.0, 2.094395, 4.18879];

    for (let i = 0; i < 3; i++) {
      const uniforms = {
        uRibbonPhase: { value: 0.0 },
        uPhaseOffset: { value: phaseOffsets[i] },
        uHelixPitch: { value: 0.0 },
        uHelixDir: { value: helixDirs[i] },
        uWaveAmp: { value: 0.025 },
        uIntensity: { value: 0.85 },
        uEnergy: { value: 0.0 },
        uBeatPulse: { value: 0.0 },
        uOverdrive: { value: 0.0 },
        uPrimaryColor: { value: new THREE.Color(this.theme.primary) },
        uSecondaryColor: { value: new THREE.Color(this.theme.secondary) },
        uAccentColor: { value: new THREE.Color(this.theme.accent) },
        uOverdriveColor: { value: new THREE.Color(this.theme.overdrive) }
      };

      const mat = this._trackMat(new THREE.ShaderMaterial({
        uniforms,
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending
      }));

      const frame = new THREE.Group();
      frame.name = `OrbitalPlasmaRibbon_${i}`;
      const spinner = new THREE.Group();
      frame.add(spinner);

      const mesh = new THREE.Mesh(ribbonGeo, mat);
      mesh.renderOrder = 4;
      spinner.add(mesh);

      this.root.add(frame);
      this.ribbons.push({
        frame,
        spinner,
        mesh,
        uniforms,
        spinAngle: i * 2.094,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 2.5,
        scaleVel: 0.0,
        quat: new THREE.Quaternion()
      });
    }
  }

  _buildPolarAssembly(isNorth) {
    const group = new THREE.Group();
    const dir = isNorth ? 1.0 : -1.0;

    const crownGeo = this._trackGeo(
      createBeveledArcGeometry(0.56, 0.72, 0, Math.PI * 2.0, 0.09, 0.014, 6)
    );
    const crownMesh = new THREE.Mesh(crownGeo, this.titaniumDarkMat);
    crownMesh.rotation.x = Math.PI * 0.5;
    group.add(crownMesh);

    const apertureGeo = this._trackGeo(new THREE.TorusGeometry(0.47, 0.017, 10, 42));
    const apertureMesh = new THREE.Mesh(apertureGeo, this.emissivePetalMat);
    apertureMesh.rotation.x = Math.PI * 0.5;
    apertureMesh.position.y = -0.02 * dir;
    group.add(apertureMesh);

    const strutGeo = this._trackGeo(new THREE.BoxGeometry(0.38, 0.055, 0.075));
    const tipPinGeo = this._trackGeo(new THREE.BoxGeometry(0.06, 0.09, 0.04));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2.0 + Math.PI * 0.25;
      const strutHolder = new THREE.Group();
      strutHolder.rotation.y = a;

      const strut = new THREE.Mesh(strutGeo, this.titaniumMidMat);
      strut.position.set(0.46, 0.08 * dir, 0);
      strut.rotation.z = -0.34 * dir;
      strutHolder.add(strut);

      const accentTip = new THREE.Mesh(tipPinGeo, this.emissiveAccentMat);
      accentTip.position.set(0.68, 0.02 * dir, 0);
      strutHolder.add(accentTip);

      group.add(strutHolder);
    }

    const spireGeo = this._trackGeo(new THREE.CylinderGeometry(0.016, 0.055, 0.44, 8));
    const spireMesh = new THREE.Mesh(spireGeo, this.titaniumMidMat);
    spireMesh.position.y = 0.08 * dir;
    if (isNorth) {
      spireMesh.rotation.x = Math.PI;
    }
    group.add(spireMesh);

    const laserGeo = this._trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.72, 8));
    const laserMesh = new THREE.Mesh(laserGeo, this.laserBeamMat);
    laserMesh.position.y = -0.46 * dir;
    group.add(laserMesh);

    const polarHoloGeo = this._trackGeo(createVernierTicksGeometry(1.06, 36, 3, 0.045, 0.11, 4));
    const polarHolo = new THREE.LineSegments(polarHoloGeo, this.holoAccentLineMat);
    polarHolo.rotation.x = Math.PI * 0.5;
    polarHolo.position.y = -0.05 * dir;
    group.add(polarHolo);

    return { group, laserMesh, polarHolo };
  }

  _initPolarPylonsAndHolo() {
    this.northPylon = this._buildPolarAssembly(true);
    this.northPylon.group.position.y = 2.05;
    this.root.add(this.northPylon.group);

    this.southPylon = this._buildPolarAssembly(false);
    this.southPylon.group.position.y = -2.05;
    this.root.add(this.southPylon.group);

    const innerHoloGeo = this._trackGeo(createVernierTicksGeometry(2.24, 48, 4, 0.038, 0.095, 6));
    this.holoEquatorialInner = new THREE.LineSegments(innerHoloGeo, this.holoAccentLineMat);
    this.holoEquatorialInner.rotation.x = Math.PI * 0.5;
    this.root.add(this.holoEquatorialInner);

    const outerHoloGeo = this._trackGeo(createVernierTicksGeometry(3.46, 96, 8, 0.042, 0.125, 8));
    this.holoEquatorialOuter = new THREE.LineSegments(outerHoloGeo, this.holoLineMat);
    this.holoEquatorialOuter.rotation.x = Math.PI * 0.5;
    this.root.add(this.holoEquatorialOuter);

    const latticeGeo = this._trackGeo(createHypercubeLatticeGeometry(2.25, 1.28));
    this.hypercubeLattice = new THREE.LineSegments(latticeGeo, this.hypercubeLineMat);
    this.hypercubeLattice.visible = false;
    this.root.add(this.hypercubeLattice);
  }

  // Compute exact 3D target (pos, quat, scale) for Ring i (0..2) in Form formId (0..4)
  _computeRingFormPose(ringIdx, formId, time, outPos, outQuat, outScale) {
    const halfPi = Math.PI * 0.5;

    if (formId === 0) {
      outPos.set(0, 0, 0);
      if (ringIdx === 0) {
        outScale.set(0.95, 0.95, 0.95);
        this._eTmp.set(0.45 + Math.sin(time * 0.34) * 0.16, 0.22 + Math.cos(time * 0.27) * 0.20, 0);
      } else if (ringIdx === 1) {
        outScale.set(1.00, 1.00, 1.00);
        this._eTmp.set(1.22 + Math.cos(time * 0.25) * 0.10, -0.18 + Math.sin(time * 0.21) * 0.14, 0);
      } else {
        outScale.set(1.02, 1.02, 1.02);
        this._eTmp.set(-0.52 + Math.sin(time * 0.18) * 0.14, 0.48 + Math.cos(time * 0.16) * 0.16, 0);
      }
      outQuat.setFromEuler(this._eTmp);
      return;
    }

    if (formId === 1) {
      const zOffsets = [0.28, 0.0, -0.28];
      const scales = [1.32, 1.24, 1.18];
      outPos.set(0, 0, zOffsets[ringIdx]);
      outScale.set(scales[ringIdx], scales[ringIdx], scales[ringIdx]);
      outQuat.identity();
      return;
    }

    if (formId === 2) {
      outPos.set(0, 0, 0);
      const compactScales = [0.56, 0.44, 0.36];
      const s = compactScales[ringIdx];
      outScale.set(s, s, 0.26);
      if (ringIdx === 0) {
        this._eTmp.set(0, 0, 0);
      } else if (ringIdx === 1) {
        this._eTmp.set(0, halfPi, 0);
      } else {
        this._eTmp.set(halfPi, 0, 0);
      }
      outQuat.setFromEuler(this._eTmp);
      return;
    }

    if (formId === 3) {
      const yTiers = [-2.45, 0.0, 2.45];
      const tierScales = [0.92, 1.02, 0.78];
      const s = tierScales[ringIdx];
      outPos.set(0, yTiers[ringIdx], 0);
      outScale.set(s, s, s);
      this._eTmp.set(halfPi, 0, 0);
      outQuat.setFromEuler(this._eTmp);
      return;
    }

    if (ringIdx === 0) {
      outPos.set(0, 0, 0);
      outScale.set(0.96, 0.96, 0.96);
      this._eTmp.set(0, 0, 0);
    } else if (ringIdx === 1) {
      outPos.set(-3.15, 0.25, -0.35);
      outScale.set(0.96, 0.96, 0.96);
      this._eTmp.set(0.06, 0.28, 0);
    } else {
      outPos.set(3.15, 0.25, -0.35);
      outScale.set(0.78, 0.78, 0.78);
      this._eTmp.set(0.06, -0.28, 0);
    }
    outQuat.setFromEuler(this._eTmp);
  }

  // Compute exact 3D target (pos, quat, radius) for Orbital Plasma Ribbon i (0..2) in Form formId (0..4)
  _computeRibbonFormPose(ribbonIdx, formId, time, outPos, outQuat) {
    const halfPi = Math.PI * 0.5;

    if (formId === 0) {
      // Form 0 (SINGULARITY): Relativistic glowing arcs skimming the tilted accretion plane
      outPos.set(0, 0, 0);
      const radii = [2.36, 2.96, 3.60];
      if (ribbonIdx === 0) {
        this._eTmp.set(1.24 + Math.sin(time * 0.28) * 0.08, 0.14, 0);
      } else if (ribbonIdx === 1) {
        this._eTmp.set(1.12 - Math.cos(time * 0.24) * 0.08, -0.22, 0);
      } else {
        this._eTmp.set(1.36 + Math.sin(time * 0.20) * 0.06, 0.34, 0);
      }
      outQuat.setFromEuler(this._eTmp);
      return radii[ribbonIdx];
    }

    if (formId === 1) {
      // Form 1 (STARGATE): Luminous energy vortex arcs hugging the open hollow Stargate aperture
      const zOffsets = [0.20, 0.0, -0.20];
      const radii = [2.62, 3.24, 3.88];
      outPos.set(0, 0, zOffsets[ribbonIdx]);
      outQuat.identity();
      return radii[ribbonIdx];
    }

    if (formId === 2) {
      // Form 2 (HYPERCUBE): Crisp orthogonal floating quantum frame-arcs sweeping outside the 4D cube
      outPos.set(0, 0, 0);
      const radii = [3.16, 3.34, 3.52];
      if (ribbonIdx === 0) {
        this._eTmp.set(0, 0, 0);
      } else if (ribbonIdx === 1) {
        this._eTmp.set(0, halfPi, 0);
      } else {
        this._eTmp.set(halfPi, 0, 0);
      }
      outQuat.setFromEuler(this._eTmp);
      return radii[ribbonIdx];
    }

    if (formId === 3) {
      // Form 3 (HELIX): Graceful counter-spiraling vertical energy ribbons climbing the double helix!
      outPos.set(0, 0, 0);
      const radii = [1.48, 2.06, 2.64];
      this._eTmp.set(halfPi, 0, 0);
      outQuat.setFromEuler(this._eTmp);
      return radii[ribbonIdx];
    }

    // Form 4 (SERAPHIM): Center aura arc + Radiant Twin Wing-Halo energy trails at x = ±3.15!
    if (ribbonIdx === 0) {
      outPos.set(0, 0, 0.16);
      this._eTmp.set(0, 0, 0);
      outQuat.setFromEuler(this._eTmp);
      return 2.18;
    }
    if (ribbonIdx === 1) {
      outPos.set(-3.15, 0.25, -0.24);
      this._eTmp.set(0.06, 0.28, 0);
      outQuat.setFromEuler(this._eTmp);
      return 2.84;
    }
    outPos.set(3.15, 0.25, -0.24);
    this._eTmp.set(0.06, -0.28, 0);
    outQuat.setFromEuler(this._eTmp);
    return 2.84;
  }

  _setBasisQuat(outX, tipY, outQuat) {
    this._bY.copy(tipY).normalize();
    const d = outX.dot(this._bY);
    this._bX.copy(outX).addScaledVector(this._bY, -d);
    if (this._bX.lengthSq() < 0.0001) {
      this._bX.set(0, 0, 1).cross(this._bY);
      if (this._bX.lengthSq() < 0.0001) {
        this._bX.set(1, 0, 0).cross(this._bY);
      }
    }
    this._bX.normalize();
    this._bZ.crossVectors(this._bX, this._bY).normalize();
    this._mBasis.makeBasis(this._bX, this._bY, this._bZ);
    outQuat.setFromRotationMatrix(this._mBasis);
  }

  _computePetalFormPose(petalIdx, formId, time, beatPulse, energy, outPos, outQuat) {
    const isUpper = (petalIdx % 2 === 0);
    const signY = isUpper ? 1.0 : -1.0;

    if (formId === 0) {
      const a = (petalIdx / 8) * Math.PI * 2.0 + this._crownAngle;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const openAngle = 0.18 + beatPulse * 0.04 + Math.sin(time * 2.1 + petalIdx * 0.785) * 0.015;

      outPos.set(ca * 1.62, -0.34 * signY, sa * 1.62);
      this._vTmp1.set(ca * Math.sin(openAngle), signY * Math.cos(openAngle), sa * Math.sin(openAngle));
      this._vTmp2.set(ca * Math.cos(openAngle), -signY * Math.sin(openAngle), sa * Math.cos(openAngle));
      this._setBasisQuat(this._vTmp2, this._vTmp1, outQuat);
      return 1.0;
    }

    if (formId === 1) {
      const a = (petalIdx / 8) * Math.PI * 2.0 + Math.PI * 0.125;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const radialPulse = beatPulse * 0.08;
      outPos.set(ca * (4.20 + radialPulse), sa * (4.20 + radialPulse), 0.08);
      this._vTmp1.set(-ca, -sa, 0.0);
      this._vTmp2.set(0.0, 0.0, 1.0);
      this._setBasisQuat(this._vTmp2, this._vTmp1, outQuat);
      return 1.06;
    }

    if (formId === 2) {
      const corner = CUBE_CORNERS[petalIdx];
      const cx = corner[0] * 2.25;
      const cy = corner[1] * 2.25;
      const cz = corner[2] * 2.25;

      const invLen = 1.0 / Math.sqrt(cx * cx + cy * cy + cz * cz);
      const dx = cx * invLen;
      const dy = cy * invLen;
      const dz = cz * invLen;

      const hover = 0.06 * Math.sin(time * 1.8 + petalIdx * 0.9) + beatPulse * 0.06;
      outPos.set(cx + dx * (0.48 + hover), cy + dy * (0.48 + hover), cz + dz * (0.48 + hover));
      this._vTmp1.set(-dx, -dy, -dz);
      this._vTmp2.set(dx * 0.2, corner[1], dz * 0.2);
      this._setBasisQuat(this._vTmp2, this._vTmp1, outQuat);
      return 1.18;
    }

    if (formId === 3) {
      const u = petalIdx / 7.0;
      const y = lerp(-2.45, 2.45, u);
      const a = petalIdx * (Math.PI * 0.5) + this._helixSpin;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      this._vTmp1.set(-sa, 0.46, ca).normalize();
      this._vTmp2.set(ca, 0.0, sa);
      outPos.set(ca * 1.78, y, sa * 1.78).addScaledVector(this._vTmp1, -0.46);
      this._setBasisQuat(this._vTmp2, this._vTmp1, outQuat);
      return 1.04;
    }

    const w = SERAPHIM_WINGS[petalIdx];
    const wingBeat = Math.sin(time * 2.4 - w.tier * 0.45) * (0.045 + energy * 0.03) + beatPulse * 0.06;
    const fanPitch = lerp(0.32, -0.22, w.tier / 3.0) + wingBeat;
    const sweepBack = -0.36 - w.tier * 0.09;

    outPos.set(w.x, w.y + wingBeat * 0.35, w.z);
    this._vTmp1.set(w.side * 0.92, fanPitch, sweepBack).normalize();
    this._vTmp2.set(0.0, 0.32, -0.95);
    this._setBasisQuat(this._vTmp2, this._vTmp1, outQuat);
    return 1.32 - w.tier * 0.04;
  }

  _snapInitialPose() {
    for (let i = 0; i < 3; i++) {
      const r = this.rings[i];
      this._computeRingFormPose(i, 0, 0, r.pos, r.quat, r.scale);
      r.frame.position.copy(r.pos);
      r.frame.quaternion.copy(r.quat);
      r.frame.scale.copy(r.scale);

      const rb = this.ribbons[i];
      rb.scale = this._computeRibbonFormPose(i, 0, 0, rb.pos, rb.quat);
      rb.frame.position.copy(rb.pos);
      rb.frame.quaternion.copy(rb.quat);
      rb.frame.scale.setScalar(rb.scale);
    }
    for (let i = 0; i < 8; i++) {
      const p = this.petals[i];
      p.scale = this._computePetalFormPose(i, 0, 0, 0, 0, p.pos, p.quat);
      p.group.position.copy(p.pos);
      p.group.quaternion.copy(p.quat);
      p.group.scale.setScalar(p.scale);
    }
  }

  _applyProfileImmediate(prof) {
    this.titaniumDarkMat.color.copy(prof.darkCol);
    this.titaniumDarkMat.metalness = prof.darkMetalness;
    this.titaniumDarkMat.roughness = prof.darkRoughness;
    this.titaniumDarkMat.envMapIntensity = prof.darkEnvInt;

    this.titaniumMidMat.color.copy(prof.midCol);
    this.titaniumMidMat.metalness = prof.midMetalness;
    this.titaniumMidMat.roughness = prof.midRoughness;
    this.titaniumMidMat.envMapIntensity = prof.midEnvInt;

    this.carbonMat.color.copy(prof.carbonCol);
    this.carbonMat.metalness = prof.carbonMetalness;
    this.carbonMat.roughness = prof.carbonRoughness;

    this._currentConduitOpacity = prof.conduitOpacity;
    this._currentWhiteBlend = prof.whiteBlend;
    this._syncConduitOpacity(this._currentConduitOpacity);

    for (let i = 0; i < this.emissiveRingMats.length; i++) {
      this.emissiveRingMats[i].emissive.copy(prof.primaryCol);
    }
    this.emissivePetalMat.emissive.copy(prof.primaryCol);
    this.emissiveAccentMat.emissive.copy(prof.accentCol);
    this.laserBeamMat.color.copy(prof.primaryCol);
    this.holoLineMat.color.copy(prof.primaryCol);
    this.holoAccentLineMat.color.copy(prof.secondaryCol);
    this.hypercubeLineMat.color.copy(prof.primaryCol);

    this.keyLight.color.copy(prof.specCol);
    this.keyLight.intensity = prof.keyLightInt;
    this.rimLight.color.copy(prof.primaryCol);
    this.underLight.color.copy(prof.secondaryCol);
    this.hemiLight.color.copy(prof.specCol);
    this.hemiLight.groundColor.copy(prof.metalDarkCol);
    this.hemiLight.intensity = prof.hemiLightInt;
    this.corePointLight.color.copy(prof.primaryCol);
    this.orbitPointLight.color.copy(prof.secondaryCol);

    for (const rb of this.ribbons) {
      rb.uniforms.uPrimaryColor.value.copy(prof.primaryCol);
      rb.uniforms.uSecondaryColor.value.copy(prof.secondaryCol);
      rb.uniforms.uAccentColor.value.copy(prof.accentCol);
      rb.uniforms.uOverdriveColor.value.copy(prof.overdriveCol);
    }
  }

  _syncConduitOpacity(op) {
    const wantTrans = op < 0.992;
    const mats = [...this.emissiveRingMats, this.emissivePetalMat, this.emissiveAccentMat];
    for (const mat of mats) {
      mat.opacity = op;
      if (mat.transparent !== wantTrans) {
        mat.transparent = wantTrans;
        mat.needsUpdate = true;
      }
    }
  }

  // Zero-Stall EnvMap Swap + Smooth Aurora Color Crossfade
  setTheme(theme, fadeSpeed = 1.6) {
    if (!theme) return;
    this.theme = theme;

    // Instant zero-allocation swap to pre-cached envMap texture!
    const cachedEnv = this._getOrBuildEnvMap(theme);
    if (this.envMap !== cachedEnv) {
      this.envMap = cachedEnv;
      this.titaniumDarkMat.envMap = cachedEnv;
      this.titaniumMidMat.envMap = cachedEnv;
      this.carbonMat.envMap = cachedEnv;
    }

    this._targetProfile = computeThemeRigProfile(theme);

    if (fadeSpeed <= 0 || !Number.isFinite(fadeSpeed)) {
      this._currentProfile = computeThemeRigProfile(theme);
      this._applyProfileImmediate(this._currentProfile);
      this._themeFadeSpeed = 1.6;
    } else {
      this._themeFadeSpeed = fadeSpeed;
    }
  }

  _updateThemeCrossfade(dt) {
    const alpha = 1.0 - Math.exp(-dt * this._themeFadeSpeed * 2.0);
    const cur = this._currentProfile;
    const tgt = this._targetProfile;

    cur.darkCol.lerp(tgt.darkCol, alpha);
    cur.darkMetalness = lerp(cur.darkMetalness, tgt.darkMetalness, alpha);
    cur.darkRoughness = lerp(cur.darkRoughness, tgt.darkRoughness, alpha);
    cur.darkEnvInt = lerp(cur.darkEnvInt, tgt.darkEnvInt, alpha);

    cur.midCol.lerp(tgt.midCol, alpha);
    cur.midMetalness = lerp(cur.midMetalness, tgt.midMetalness, alpha);
    cur.midRoughness = lerp(cur.midRoughness, tgt.midRoughness, alpha);
    cur.midEnvInt = lerp(cur.midEnvInt, tgt.midEnvInt, alpha);

    cur.carbonCol.lerp(tgt.carbonCol, alpha);
    cur.carbonMetalness = lerp(cur.carbonMetalness, tgt.carbonMetalness, alpha);
    cur.carbonRoughness = lerp(cur.carbonRoughness, tgt.carbonRoughness, alpha);

    cur.specCol.lerp(tgt.specCol, alpha);
    cur.primaryCol.lerp(tgt.primaryCol, alpha);
    cur.secondaryCol.lerp(tgt.secondaryCol, alpha);
    cur.accentCol.lerp(tgt.accentCol, alpha);
    cur.overdriveCol.lerp(tgt.overdriveCol, alpha);
    cur.metalDarkCol.lerp(tgt.metalDarkCol, alpha);

    cur.keyLightInt = lerp(cur.keyLightInt, tgt.keyLightInt, alpha);
    cur.hemiLightInt = lerp(cur.hemiLightInt, tgt.hemiLightInt, alpha);
    this._currentConduitOpacity = lerp(this._currentConduitOpacity, tgt.conduitOpacity, alpha);
    this._currentWhiteBlend = lerp(this._currentWhiteBlend, tgt.whiteBlend, alpha);

    // Apply smoothly interpolated PBR parameters
    this.titaniumDarkMat.color.copy(cur.darkCol);
    this.titaniumDarkMat.metalness = cur.darkMetalness;
    this.titaniumDarkMat.roughness = cur.darkRoughness;
    this.titaniumDarkMat.envMapIntensity = cur.darkEnvInt;

    this.titaniumMidMat.color.copy(cur.midCol);
    this.titaniumMidMat.metalness = cur.midMetalness;
    this.titaniumMidMat.roughness = cur.midRoughness;
    this.titaniumMidMat.envMapIntensity = cur.midEnvInt;

    this.carbonMat.color.copy(cur.carbonCol);
    this.carbonMat.metalness = cur.carbonMetalness;
    this.carbonMat.roughness = cur.carbonRoughness;

    this._syncConduitOpacity(this._currentConduitOpacity);

    this.keyLight.color.copy(cur.specCol);
    this.keyLight.intensity = cur.keyLightInt;
    this.underLight.color.copy(cur.secondaryCol);
    this.hemiLight.color.copy(cur.specCol);
    this.hemiLight.groundColor.copy(cur.metalDarkCol);
    this.hemiLight.intensity = cur.hemiLightInt;
  }

  update(time, dt, morphState, audioFrame) {
    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.08);
    const m = morphState || {};
    const a = audioFrame || {};

    // Smoothly glide theme colors, roughness/metalness, and studio lights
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

    // Smooth audio envelope filtering (attack ~ 10/s, release ~ 4/s -> zero mechanical twitch!)
    const rawBass = clamp01(a.bass || 0.0);
    const rawMid = clamp01(a.mid || 0.0);
    const rawTreble = clamp01(a.treble || 0.0);
    const rawEnergy = clamp01(a.energy || 0.0);
    const rawBeat = clamp01(a.beatPulse || 0.0);

    const attackAlpha = 1.0 - Math.exp(-safeDt * 10.0);
    const releaseAlpha = 1.0 - Math.exp(-safeDt * 4.0);

    this._smoothBass += (rawBass - this._smoothBass) * (rawBass > this._smoothBass ? attackAlpha : releaseAlpha);
    this._smoothMid += (rawMid - this._smoothMid) * (rawMid > this._smoothMid ? attackAlpha : releaseAlpha);
    this._smoothTreble += (rawTreble - this._smoothTreble) * (rawTreble > this._smoothTreble ? attackAlpha : releaseAlpha);
    this._smoothEnergy += (rawEnergy - this._smoothEnergy) * (rawEnergy > this._smoothEnergy ? attackAlpha : releaseAlpha);
    this._smoothBeat += (rawBeat - this._smoothBeat) * (rawBeat > this._smoothBeat ? attackAlpha : releaseAlpha);

    const bass = this._smoothBass;
    const mid = this._smoothMid;
    const treble = this._smoothTreble;
    const energy = this._smoothEnergy;
    const beatPulse = this._smoothBeat;
    const bassFlash = Math.max(0.0, Math.min(1.5, a.bassFlash || 0.0));
    const voiceGlow = Math.max(0.0, Math.min(1.4, a.voiceGlow || 0.0));
    const pulses = Array.isArray(a.pulses) ? a.pulses : null;

    // Helper: evaluate concurrent radial audio wavefront energy at world radius r
    const evalRadialWave = (r) => {
      if (!pulses) return 0.0;
      let sum = 0.0;
      for (let p = 0; p < 3; p++) {
        const slot = pulses[p];
        if (!slot || !slot.active || slot.strength <= 0.002) continue;
        const isVoice = slot.type > 0.5;
        const halfW = isVoice ? 0.58 : 0.78;
        const d = (r - slot.radius) / halfW;
        sum += Math.exp(-d * d) * slot.strength * (isVoice ? 0.55 : 1.0);
      }
      return Math.min(1.55, sum);
    };

    const chaos = clamp01(m.chaos || 0.0);
    const empPulse = clamp01(m.empPulse || 0.0);
    const empStrength = clamp01(m.empStrength || 0.0);
    const overdrive = clamp01(Math.max(m.overdrive || 0.0, wSera));
    const spinRate = lerp(fromCfg.spinRate, toCfg.spinRate, progress);

    // Advance monotonic continuous rotation & plasma ribbon phases (boosted smoothly on passing waves!)
    const midRibbonWave = evalRadialWave(2.75);
    this._crownAngle += safeDt * (0.14 * spinRate);
    this._helixSpin += safeDt * (0.42 * spinRate + energy * 0.22 + bassFlash * 0.25);
    this._ribbonPhase += safeDt * (1.25 + energy * 1.15 + beatPulse * 0.85 + midRibbonWave * 2.85 + bassFlash * 1.35 + voiceGlow * 0.55 + chaos * 1.85 + wGate * 0.65 + wSera * 0.55);

    const empTriggered = empPulse > 0.005 && this._prevEmpPulse <= 0.005;
    const morphKick = (chaos - this._prevChaos) > 0.08;
    this._prevEmpPulse = empPulse;
    this._prevChaos = chaos;

    const springK = 42.0;
    const springDamp = 8.4;
    const quatAlpha = 1.0 - Math.exp(-safeDt * 7.8);
    const halfPi = Math.PI * 0.5;

    // --- 1. UPDATE 3 MACHINED GIMBAL RINGS (Sequential Wavefront Sweep Inner -> Mid -> Outer!) ---
    const ringSpinDirs = [1.0, -1.42, 0.88];
    const ringWaves = [0, 0, 0];

    for (let i = 0; i < 3; i++) {
      const rObj = this.rings[i];

      this._computeRingFormPose(i, fromIdx, time, this._vPosA, this._qA, this._vScaleA);
      if (fromIdx === toIdx) {
        this._vPosBlend.copy(this._vPosA);
        this._qBlend.copy(this._qA);
        this._vScaleBlend.copy(this._vScaleA);
      } else {
        this._computeRingFormPose(i, toIdx, time, this._vPosB, this._qB, this._vScaleB);
        this._vPosBlend.copy(this._vPosA).lerp(this._vPosB, progress);
        this._qBlend.copy(this._qA).slerp(this._qB, progress);
        this._vScaleBlend.copy(this._vScaleA).lerp(this._vScaleB, progress);
      }

      if (chaos > 0.001) {
        const arcAngle = time * 2.2 + i * 2.094;
        this._vPosBlend.x += Math.cos(arcAngle) * chaos * 0.42;
        this._vPosBlend.y += Math.sin(arcAngle * 1.3) * chaos * 0.36;
        this._vPosBlend.z += Math.sin(arcAngle) * chaos * 0.42;
        this._vScaleBlend.multiplyScalar(1.0 + chaos * 0.14);
      }

      if (empTriggered) {
        rObj.scaleVel.addScalar(2.4);
      } else if (morphKick) {
        rObj.scaleVel.addScalar(1.2);
      }

      this._vTmp1.subVectors(this._vPosBlend, rObj.pos).multiplyScalar(springK).addScaledVector(rObj.vel, -springDamp);
      rObj.vel.addScaledVector(this._vTmp1, safeDt);
      rObj.pos.addScaledVector(rObj.vel, safeDt);

      this._vTmp1.subVectors(this._vScaleBlend, rObj.scale).multiplyScalar(springK).addScaledVector(rObj.scaleVel, -springDamp);
      rObj.scaleVel.addScaledVector(this._vTmp1, safeDt);
      rObj.scale.addScaledVector(rObj.scaleVel, safeDt);
      rObj.scale.x = Math.max(0.18, rObj.scale.x);
      rObj.scale.y = Math.max(0.18, rObj.scale.y);
      rObj.scale.z = Math.max(0.12, rObj.scale.z);

      rObj.quat.slerp(this._qBlend, quatAlpha);

      const avgScale = (rObj.scale.x + rObj.scale.y) * 0.5;
      const effRingR = Math.max(rObj.baseRadius * avgScale, rObj.pos.length());
      const rWave = evalRadialWave(effRingR);
      ringWaves[i] = rWave;

      rObj.frame.position.copy(rObj.pos);
      rObj.frame.quaternion.copy(rObj.quat);
      const empPulseScale = 1.0 + empStrength * 0.045 + rWave * 0.052;
      rObj.frame.scale.set(
        rObj.scale.x * empPulseScale,
        rObj.scale.y * empPulseScale,
        rObj.scale.z * empPulseScale
      );

      const ringVel = ringSpinDirs[i] * spinRate * (0.58 + energy * 0.38 + rWave * 0.72 + chaos * 1.15 + wGate * 0.65 + wSera * 0.55);
      rObj.spinAngle += safeDt * ringVel;

      if (wCube > 0.01) {
        const snapped = Math.round(rObj.spinAngle / halfPi) * halfPi;
        rObj.spinner.rotation.z = lerp(rObj.spinAngle, snapped, wCube * 0.85);
      } else {
        rObj.spinner.rotation.z = rObj.spinAngle;
      }
    }

    // --- 2. UPDATE 8 INDEPENDENT ARTICULATED TITANIUM ARMOR PETALS ---
    for (let i = 0; i < 8; i++) {
      const p = this.petals[i];

      const sA = this._computePetalFormPose(i, fromIdx, time, beatPulse, energy, this._vPosA, this._qA);
      let targetScale = sA;
      if (fromIdx === toIdx) {
        this._vPosBlend.copy(this._vPosA);
        this._qBlend.copy(this._qA);
      } else {
        const sB = this._computePetalFormPose(i, toIdx, time, beatPulse, energy, this._vPosB, this._qB);
        this._vPosBlend.copy(this._vPosA).lerp(this._vPosB, progress);
        this._qBlend.copy(this._qA).slerp(this._qB, progress);
        targetScale = lerp(sA, sB, progress);
      }

      if (chaos > 0.001) {
        const dirLen = this._vPosBlend.length();
        if (dirLen > 0.01) {
          this._vTmp1.copy(this._vPosBlend).divideScalar(dirLen);
        } else {
          const fallbackA = (i / 8) * Math.PI * 2.0;
          this._vTmp1.set(Math.cos(fallbackA), 0, Math.sin(fallbackA));
        }
        this._vPosBlend.addScaledVector(this._vTmp1, chaos * 0.95);
        this._vPosBlend.y += Math.sin(time * 3.8 + p.phase) * chaos * 0.42;
      }

      if (empTriggered) {
        const dLen = p.pos.length();
        if (dLen > 0.01) {
          p.vel.addScaledVector(p.pos, 4.8 / dLen);
        }
        p.scaleVel += 1.6;
      } else if (morphKick) {
        const dLen = p.pos.length();
        if (dLen > 0.01) {
          p.vel.addScaledVector(p.pos, 2.2 / dLen);
        }
      }

      this._vTmp1.subVectors(this._vPosBlend, p.pos).multiplyScalar(springK).addScaledVector(p.vel, -springDamp);
      p.vel.addScaledVector(this._vTmp1, safeDt);
      p.pos.addScaledVector(p.vel, safeDt);

      const sAccel = (targetScale - p.scale) * springK - p.scaleVel * springDamp;
      p.scaleVel += sAccel * safeDt;
      p.scale = Math.max(0.4, p.scale + p.scaleVel * safeDt);

      p.quat.slerp(this._qBlend, quatAlpha);

      p.group.position.copy(p.pos);
      p.group.quaternion.copy(p.quat);
      p.group.scale.setScalar(p.scale);
    }

    // --- 3. UPDATE 3 LUMINOUS FLOWING ORBITAL PLASMA ENERGY RIBBONS ---
    const ribbonSpinDirs = [1.15, -1.55, 0.95];
    const curProf = this._currentProfile;
    const ribbonWhiteAtten = lerp(1.0, 0.62, this._currentWhiteBlend);

    for (let i = 0; i < 3; i++) {
      const rb = this.ribbons[i];

      const radA = this._computeRibbonFormPose(i, fromIdx, time, this._vPosA, this._qA);
      let targetRad = radA;
      if (fromIdx === toIdx) {
        this._vPosBlend.copy(this._vPosA);
        this._qBlend.copy(this._qA);
      } else {
        const radB = this._computeRibbonFormPose(i, toIdx, time, this._vPosB, this._qB);
        this._vPosBlend.copy(this._vPosA).lerp(this._vPosB, progress);
        this._qBlend.copy(this._qA).slerp(this._qB, progress);
        targetRad = lerp(radA, radB, progress);
      }

      if (chaos > 0.001) {
        targetRad *= (1.0 + chaos * 0.18);
      }
      if (empTriggered) {
        rb.scaleVel += 2.6;
      }

      this._vTmp1.subVectors(this._vPosBlend, rb.pos).multiplyScalar(36.0).addScaledVector(rb.vel, -7.8);
      rb.vel.addScaledVector(this._vTmp1, safeDt);
      rb.pos.addScaledVector(rb.vel, safeDt);

      const rsAccel = (targetRad - rb.scale) * 36.0 - rb.scaleVel * 7.8;
      rb.scaleVel += rsAccel * safeDt;
      rb.scale = Math.max(0.8, rb.scale + rb.scaleVel * safeDt);

      rb.quat.slerp(this._qBlend, quatAlpha);

      const effRibbonR = Math.max(rb.scale, rb.pos.length());
      const rbWave = evalRadialWave(effRibbonR);

      rb.frame.position.copy(rb.pos);
      rb.frame.quaternion.copy(rb.quat);
      rb.frame.scale.setScalar(rb.scale * (1.0 + empStrength * 0.06 + rbWave * 0.065));

      rb.spinAngle += safeDt * ribbonSpinDirs[i] * (0.48 + spinRate * 0.42 + energy * 0.35 + rbWave * 1.15 + chaos * 0.95);
      rb.spinner.rotation.z = rb.spinAngle;

      // Update GPU ribbon shader uniforms (monotonic uRibbonPhase + smooth aurora colors!)
      const ru = rb.uniforms;
      ru.uRibbonPhase.value = this._ribbonPhase;
      // Scale pitch inversely with radius so all 3 counter-spiraling Helix ribbons span y = -2.6..+2.6 cleanly
      ru.uHelixPitch.value = (5.2 / Math.max(rb.scale, 1.0)) * wHelix;
      ru.uWaveAmp.value = (0.022 + energy * 0.018 + rbWave * 0.032 + chaos * 0.04) * (1.0 - wCube * 0.7);
      ru.uIntensity.value = (0.76 + wGate * 0.20 + wHelix * 0.16 + wSera * 0.24 + rbWave * 0.78 + voiceGlow * 0.22 + empStrength * 0.38) * ribbonWhiteAtten;
      ru.uEnergy.value = energy;
      ru.uBeatPulse.value = Math.min(1.4, beatPulse + rbWave * 0.65);
      ru.uOverdrive.value = overdrive;
      ru.uPrimaryColor.value.copy(curProf.primaryCol);
      ru.uSecondaryColor.value.copy(curProf.secondaryCol);
      ru.uAccentColor.value.copy(curProf.accentCol);
      ru.uOverdriveColor.value.copy(curProf.overdriveCol);
    }

    // --- 4. UPDATE POLAR EMITTER PYLONS ---
    const targetPolarY =
      wSing * 2.05 +
      wGate * 4.05 +
      wCube * 2.95 +
      wHelix * 3.85 +
      wSera * 2.45;

    const pAccel = (targetPolarY - this._polarY) * 34.0 - this._polarVel * 7.6;
    this._polarVel += pAccel * safeDt;
    this._polarY += this._polarVel * safeDt;

    this.northPylon.group.position.y = this._polarY;
    this.southPylon.group.position.y = -this._polarY;

    const polarScale = 1.0 - wGate * 0.28 + wSera * 0.08;
    this.northPylon.group.scale.setScalar(polarScale);
    this.southPylon.group.scale.setScalar(polarScale);

    const polarSpin = safeDt * (0.35 * spinRate + wHelix * 0.55);
    this.northPylon.group.rotation.y += polarSpin;
    this.southPylon.group.rotation.y -= polarSpin;

    const gateDim = 1.0 - THREE.MathUtils.smoothstep(wGate, 0.10, 0.85);
    const laserLen = (0.85 + wHelix * 1.45 + wSera * 0.95 + beatPulse * 0.25 + empStrength * 0.45) * (0.15 + 0.85 * gateDim);
    const laserThick = (0.85 + wSera * 0.72 + beatPulse * 0.30) * (0.2 + 0.8 * gateDim);
    this.northPylon.laserMesh.scale.set(laserThick, laserLen, laserThick);
    this.southPylon.laserMesh.scale.set(laserThick, laserLen, laserThick);
    this.laserBeamMat.opacity = Math.min(0.92, (0.38 + energy * 0.22 + beatPulse * 0.22 + wSera * 0.34 + wHelix * 0.22) * gateDim);

    // --- 5. HOLOGRAPHIC PRECISION ARCS & HYPERCUBE 4D LATTICE ---
    const holoTiltTarget = (wGate + wSera) > 0.5 ? 0.0 : halfPi;
    const holoTiltAlpha = 1.0 - Math.exp(-safeDt * 6.0);
    this.holoEquatorialInner.rotation.x = lerp(this.holoEquatorialInner.rotation.x, holoTiltTarget, holoTiltAlpha);
    this.holoEquatorialOuter.rotation.x = lerp(this.holoEquatorialOuter.rotation.x, holoTiltTarget, holoTiltAlpha);

    const innerHoloScale = wSing * 1.0 + wGate * 1.08 + wCube * 0.65 + wHelix * 0.95 + wSera * 0.86;
    const outerHoloScale = wSing * 1.0 + wGate * 1.15 + wCube * 0.78 + wHelix * 0.85 + wSera * 1.08;
    this.holoEquatorialInner.scale.setScalar(innerHoloScale);
    this.holoEquatorialOuter.scale.setScalar(outerHoloScale);
    this.holoEquatorialInner.rotation.z += safeDt * (0.26 * spinRate + wGate * 0.65);
    this.holoEquatorialOuter.rotation.z -= safeDt * (0.15 * spinRate + wSera * 0.48);

    const cubeWireAlpha = THREE.MathUtils.smoothstep(wCube, 0.12, 0.88);
    this.hypercubeLattice.visible = cubeWireAlpha > 0.002;
    if (this.hypercubeLattice.visible) {
      this.hypercubeLineMat.opacity = cubeWireAlpha * (0.42 + beatPulse * 0.18 + energy * 0.12);
      this.hypercubeLattice.scale.setScalar(0.92 + cubeWireAlpha * 0.08 + beatPulse * 0.02);
    }

    const px = m.pointerNdcX || 0.0;
    const py = m.pointerNdcY || 0.0;
    const rigTiltAlpha = 1.0 - Math.exp(-safeDt * 4.2);
    this.root.rotation.y = lerp(this.root.rotation.y, px * 0.15, rigTiltAlpha);
    this.root.rotation.x = lerp(this.root.rotation.x, -py * 0.11, rigTiltAlpha);

    // --- 6. SYNC SMOOTHLY CROSSFADED EMISSIVES & DYNAMIC POINT LIGHTS ---
    const themeEmissiveScale = lerp(1.0, 0.68, this._currentWhiteBlend);
    const lightWhiteScale = lerp(1.0, 0.72, this._currentWhiteBlend);

    this._colWorkA.copy(curProf.primaryCol).lerp(curProf.overdriveCol, overdrive * 0.85);
    this._colWorkB.copy(curProf.accentCol).lerp(curProf.overdriveCol, overdrive * 0.70);

    const ringHypercubeDim = lerp(1.0, 0.22, wCube);
    const basePulse = 1.04 + mid * 0.44 + beatPulse * 0.52 + overdrive * 0.52 + empStrength * 0.68;

    // Sequential wavefront flash across Inner (0) -> Mid (1) -> Outer (2) rings!
    for (let i = 0; i < this.emissiveRingMats.length; i++) {
      const rw = ringWaves[i] || 0;
      const ringMat = this.emissiveRingMats[i];
      ringMat.emissive.copy(this._colWorkA).lerp(curProf.accentCol, clamp01(rw * 0.68));
      const voiceRingBoost = voiceGlow * (i === 0 ? 0.52 : (i === 1 ? 0.22 : 0.08));
      ringMat.emissiveIntensity = (basePulse * ringHypercubeDim + rw * 2.15 + voiceRingBoost) * themeEmissiveScale;
    }

    const petalWave = evalRadialWave(2.25);
    this.emissivePetalMat.emissive.copy(this._colWorkA).lerp(curProf.accentCol, clamp01(petalWave * 0.55));
    this.emissivePetalMat.emissiveIntensity = (basePulse + petalWave * 1.45 + voiceGlow * 0.48 + wCube * 0.25 + wSera * 0.28) * themeEmissiveScale;

    this.emissiveAccentMat.emissive.copy(this._colWorkB);
    this.emissiveAccentMat.emissiveIntensity = (0.92 + treble * 0.46 + beatPulse * 0.44 + bassFlash * 0.95 + overdrive * 0.65) * themeEmissiveScale;

    this.laserBeamMat.color.copy(this._colWorkA);
    this.holoLineMat.color.copy(this._colWorkA);
    this.holoLineMat.opacity = Math.min(0.85, (0.26 + wGate * 0.18 + wSera * 0.16 + beatPulse * 0.10 + ringWaves[2] * 0.34) * (1.0 - wCube * 0.65));
    this.holoAccentLineMat.color.copy(curProf.secondaryCol).lerp(curProf.overdriveCol, overdrive * 0.65);
    this.holoAccentLineMat.opacity = Math.min(0.82, (0.22 + wHelix * 0.16 + wSera * 0.14 + ringWaves[1] * 0.30) * (1.0 - wCube * 0.65));
    this.hypercubeLineMat.color.copy(this._colWorkA);

    this.corePointLight.color.copy(this._colWorkA);
    this.corePointLight.intensity = (2.3 + bass * 2.0 + beatPulse * 1.65 + bassFlash * 3.25 + voiceGlow * 1.65 + overdrive * 1.8 + empStrength * 2.6) * lightWhiteScale;

    const orbitAngle = time * (0.62 + spinRate * 0.34);
    this.orbitPointLight.position.set(
      Math.cos(orbitAngle) * 3.4,
      Math.sin(orbitAngle * 0.7) * 2.0,
      Math.sin(orbitAngle) * 3.4
    );
    this.orbitPointLight.color.copy(curProf.secondaryCol).lerp(curProf.overdriveCol, overdrive * 0.72);
    this.orbitPointLight.intensity = (1.6 + energy * 1.25 + beatPulse * 1.05 + overdrive * 0.9) * lightWhiteScale;

    this.rimLight.color.copy(curProf.primaryCol).lerp(curProf.overdriveCol, overdrive * 0.65);
    this.rimLight.intensity = (2.1 + energy * 0.52 + overdrive * 0.45) * lightWhiteScale;
  }

  dispose() {
    if (this.scene) {
      this.scene.remove(this.root);
      this.scene.remove(this.lightsGroup);
    }
    this._envMaps = {};
    this.envMap = null;
    for (const tex of this._disposables.textures) {
      tex.dispose();
    }
    for (const geo of this._disposables.geometries) {
      geo.dispose();
    }
    for (const mat of this._disposables.materials) {
      mat.dispose();
    }
    this._disposables.textures.length = 0;
    this._disposables.geometries.length = 0;
    this._disposables.materials.length = 0;
  }
}
