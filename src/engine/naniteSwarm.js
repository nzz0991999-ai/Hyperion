// HYPERION // QUANTUM NANITE CORE (v3.0)
// Zero-Stutter 160K GPU Morphing Nanites + Zero-Copy VBO Swapping + Cosmic Nebula + Dynamic Filaments

import * as THREE from 'three';
import { FORMS } from '../contracts.js';
import {
  NANITE_VERTEX_SHADER,
  NANITE_FRAGMENT_SHADER,
  FILAMENT_VERTEX_SHADER,
  FILAMENT_FRAGMENT_SHADER,
  DUST_VERTEX_SHADER,
  DUST_FRAGMENT_SHADER,
  NEBULA_VERTEX_SHADER,
  NEBULA_FRAGMENT_SHADER
} from '../shaders/naniteShader.js';

const PARTICLE_COUNT = 160000;
const DUST_COUNT = 3000;

const BAND_A_END = 83200;  // 52% — Primary megastructure silhouette
const BAND_B_END = 124800; // 26% — Secondary defining architecture
const BAND_C_END = 148800; // 15% — High-energy precision rails, rungs, jets, halos
// Band D: 148800..160000  //  7% — Pinpoint glints, ascending mist, speedline sparks

const PI = Math.PI;
const TAU = Math.PI * 2.0;

// Shared megastructure geometry constants (synchronized between 160k nanites & LineSegments)
const DISC_TILT_Z = 0.244; // ~14.0 deg Gargantua accretion disc tilt
const HELIX_HALF_H = 5.10;
const HELIX_TWIST = 2.5 * TAU; // 2.5 full revolutions bottom-to-top
const HELIX_RUNGS = 24;

// Seraphim 3-tier soaring wing arch definitions with radial pinion fan sweep (x = -6.8..+6.8, y = -3.4..+3.6)
const SERAPHIM_TIERS = [
  {
    // Tier 0: Colossal upper soaring primary wings (inner shoulder -> high wrist crest -> outer pinion fan)
    root: [1.55, 0.48, -0.06],
    ctrl: [3.20, 3.05, -0.26],
    tip:  [5.45, 3.25, -0.76],
    feathers: 10,
    minLen: 0.92,
    maxLen: 2.05,
    angleStart: -1.18, // -68 deg near inner shoulder
    angleEnd:    0.10, // +6 deg soaring outward primary wingtips!
    curveSign: -0.24,  // graceful avian crescent curve along feather
    halfW: 0.165
  },
  {
    // Tier 1: Wide horizontal mid battle wings sweeping behind twin halos
    root: [1.72, 0.02, -0.20],
    ctrl: [3.48, 0.72, -0.42],
    tip:  [5.18, 0.42, -0.86],
    feathers: 9,
    minLen: 0.86,
    maxLen: 1.82,
    angleStart: -1.26, // -72 deg
    angleEnd:   -0.22, // -13 deg wide sweeping mid pinions
    curveSign: -0.22,
    halfW: 0.150
  },
  {
    // Tier 2: Sweeping lower seraphim tail pinions
    root: [1.48, -0.44, -0.16],
    ctrl: [2.65, -1.32, -0.36],
    tip:  [4.05, -2.08, -0.70],
    feathers: 7,
    minLen: 0.82,
    maxLen: 1.62,
    angleStart: -1.42, // -81 deg
    angleEnd:   -0.68, // -39 deg sweeping down to y = -3.38
    curveSign: -0.18,
    halfW: 0.132
  }
];

function createRng(seed) {
  let s = seed >>> 0;
  return function rand() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  return (rand() + rand() + rand() - 1.5) * 0.6666667;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Buttery exponential attack/release audio envelope smoother (prevents raw FFT twitching)
function smoothAudio(current, target, dt, attackRate = 10.0, releaseRate = 3.5) {
  const rate = target > current ? attackRate : releaseRate;
  const k = 1.0 - Math.exp(-dt * rate);
  return current + (target - current) * k;
}

function clampFormIndex(idx) {
  const n = Math.round(Number(idx) || 0);
  return ((n % FORMS.length) + FORMS.length) % FORMS.length;
}

function evalQuadBezier(p0, p1, p2, t, out3, offset) {
  const inv = 1.0 - t;
  const w0 = inv * inv;
  const w1 = 2.0 * inv * t;
  const w2 = t * t;
  out3[offset] = w0 * p0[0] + w1 * p1[0] + w2 * p2[0];
  out3[offset + 1] = w0 * p0[1] + w1 * p1[1] + w2 * p2[1];
  out3[offset + 2] = w0 * p0[2] + w1 * p1[2] + w2 * p2[2];
}

// Helper for Helix radius taper along normalized height u in [0..1] (stays within 1.65..2.35)
function helixStrandRadius(u) {
  return 1.92 + 0.16 * Math.sin(u * PI);
}

// ---------------------------------------------------------------------------
// 5 Radically Distinct Megastructure Topologies (160,000 * 3 Float32Array each)
// ---------------------------------------------------------------------------

// Form 0: SINGULARITY — Gargantua Relativistic Tilted Accretion Disc + Lensed Photon Arches + Polar Jets
function generateSingularity(rand) {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  const cT = Math.cos(DISC_TILT_Z);
  const sT = Math.sin(DISC_TILT_Z);

  function writeTilted(idx, lx, ly, lz) {
    out[idx] = lx * cT - ly * sT;
    out[idx + 1] = lx * sT + ly * cT;
    out[idx + 2] = lz;
  }

  // Band A (52%): Wide Sweeping Relativistic Accretion Disc (r = 1.95..5.80, |y| < 0.24, tilted 14 deg in Z)
  for (let i = 0; i < BAND_A_END; i++) {
    const p = rand();
    let r, phi, ly;

    if (p < 0.24) {
      // Blazing Innermost Stable Circular Orbit (ISCO) photon edge hugging r = 1.95..2.42
      const u = rand();
      r = 1.95 + u * u * 0.48 + gauss(rand) * 0.025;
      phi = rand() * TAU;
      ly = gauss(rand) * 0.048;
    } else if (p < 0.80) {
      // 8 sculpted Keplerian logarithmic spiral plasma lanes with bright/dark shear bands (r = 2.15..5.65)
      const arm = i % 8;
      const t = Math.pow(rand(), 0.88);
      r = 2.12 + t * 3.55;
      // Subtle radial resonance density lanes
      r += 0.065 * Math.sin(r * 4.8) + gauss(rand) * 0.055;
      r = clamp(r, 1.95, 5.80);
      const radialFrac = (r - 1.95) / 3.85;
      phi = (arm / 8.0) * TAU + Math.log(r) * 3.65 + gauss(rand) * (0.14 + 0.16 * radialFrac);
      ly = gauss(rand) * (0.042 + 0.145 * radialFrac);
    } else {
      // Outer sweeping tidal accretion dust wisps out to r = 5.80
      const u = rand();
      r = 4.15 + u * 1.65;
      const arm = i % 4;
      phi = (arm / 4.0) * TAU + Math.log(r) * 3.2 + gauss(rand) * 0.36;
      ly = gauss(rand) * 0.18;
    }

    ly = clamp(ly, -0.23, 0.23);
    writeTilted(i * 3, r * Math.cos(phi), ly, r * Math.sin(phi));
  }

  // Band B (26%): Gravitational Lensing Photon-Ring Arches (curving OVER & UNDER black hole!)
  for (let i = BAND_A_END; i < BAND_B_END; i++) {
    const p = rand();
    let lx, ly, lz;

    if (p < 0.20) {
      // Razor-sharp 360-deg Einstein photon ring outlining the black hole shadow (r = 1.72..1.84)
      const ang = rand() * TAU;
      const r = 1.74 + rand() * rand() * 0.12 + gauss(rand) * 0.018;
      lx = r * Math.cos(ang);
      ly = r * Math.sin(ang);
      lz = gauss(rand) * 0.065;
    } else if (p < 0.64) {
      // Upper gravitational lensing arch (far accretion disc bent dramatically OVER top of black hole)
      const t = rand();
      const ang = 0.05 * PI + t * 0.90 * PI; // 9 deg -> 171 deg over +Y
      const archSin = Math.sin(ang);
      const bandT = rand() * rand(); // concentrate tightly along luminous inner lensing crest
      const r = 1.76 + bandT * (0.38 + 0.72 * archSin) + gauss(rand) * 0.028;
      lx = r * Math.cos(ang);
      ly = r * Math.sin(ang);
      // Graceful curved halo depth behind/over event horizon
      lz = -0.38 * archSin + gauss(rand) * 0.13;
    } else {
      // Lower gravitational lensing arch (far accretion disc bent cleanly UNDER bottom of black hole)
      const t = rand();
      const ang = -(0.06 * PI + t * 0.88 * PI);
      const archSin = Math.abs(Math.sin(ang));
      const bandT = rand() * rand();
      const r = 1.76 + bandT * (0.30 + 0.56 * archSin) + gauss(rand) * 0.026;
      lx = r * Math.cos(ang);
      ly = r * Math.sin(ang);
      lz = -0.28 * archSin + gauss(rand) * 0.12;
    }

    writeTilted(i * 3, lx, ly, lz);
  }

  // Band C (15%): Crisp Narrow Polar Relativistic Jets (y = ±1.70..±4.95 along tilted spin axis)
  for (let i = BAND_B_END; i < BAND_C_END; i++) {
    const sign = (i & 1) === 0 ? 1.0 : -1.0;
    const s = Math.pow(rand(), 0.90);
    const ly = sign * (1.70 + s * 3.25); // ±1.70 .. ±4.95
    let rho, phi;

    const part = rand();
    if (part < 0.52) {
      // Ultra-collimated relativistic plasma core needle
      rho = (0.028 + rand() * rand() * 0.155) * (0.78 + 0.65 * s);
      phi = rand() * TAU;
    } else if (part < 0.84) {
      // Twin tight helical magnetic pinch filaments spiraling up the jet
      const strand = (i >> 1) & 1;
      phi = sign * s * 11.5 + strand * PI + gauss(rand) * 0.09;
      rho = 0.09 + 0.24 * s + gauss(rand) * 0.022;
    } else {
      // 6 discrete Mach relativistic shock-diamond knots along each jet
      const knot = Math.floor(rand() * 6);
      const ks = (knot + 0.35) / 6.0;
      const ky = sign * (1.82 + ks * 3.05) + gauss(rand) * 0.025;
      rho = (0.14 + 0.22 * ks) + gauss(rand) * 0.024;
      phi = rand() * TAU;
      writeTilted(i * 3, rho * Math.cos(phi), ky, rho * Math.sin(phi));
      continue;
    }

    writeTilted(i * 3, rho * Math.cos(phi), ly, rho * Math.sin(phi));
  }

  // Band D (7%): Relativistic Doppler-Crest Sparks & Jet Discharge Glints
  for (let i = BAND_C_END; i < PARTICLE_COUNT; i++) {
    if (rand() < 0.72) {
      const r = 1.98 + rand() * 3.85;
      const phi = rand() * TAU;
      const ly = gauss(rand) * 0.20;
      writeTilted(i * 3, r * Math.cos(phi), ly, r * Math.sin(phi));
    } else {
      const sign = (i & 1) === 0 ? 1.0 : -1.0;
      const s = rand();
      const ly = sign * (2.25 + s * 2.90);
      const rho = 0.06 + s * 0.42 + Math.abs(gauss(rand)) * 0.08;
      const phi = rand() * TAU;
      writeTilted(i * 3, rho * Math.cos(phi), ly, rho * Math.sin(phi));
    }
  }

  return out;
}

// Form 1: STARGATE — Giant Hollow Open Portal (r < 2.20 100% OPEN) + 14 Receding Wormhole Rings (z = 0..-10.5)
function generateStargate(rand) {
  const out = new Float32Array(PARTICLE_COUNT * 3);

  // Band A (52%): Razor-Sharp XY Stargate Portal Rim (r = 2.65..4.35, z ≈ 0, center r < 2.2 100% HOLLOW)
  for (let i = 0; i < BAND_A_END; i++) {
    const idx = i * 3;
    const mode = rand();

    if (mode < 0.42) {
      // Three razor-sharp concentric Stargate portal bezel tracks (inner aperture 2.68, mid 3.48, outer 4.28)
      const track = rand();
      const baseR = track < 0.44 ? 2.68 : track < 0.72 ? 3.48 : 4.28;
      const phi = rand() * TAU;
      const r = Math.max(2.58, baseR + gauss(rand) * 0.038);
      out[idx] = r * Math.cos(phi);
      out[idx + 1] = r * Math.sin(phi);
      out[idx + 2] = gauss(rand) * 0.065;
    } else if (mode < 0.82) {
      // 16 sweeping annular vortex energy streams whirling inside the Stargate rim (r = 2.66..4.32)
      const stream = i % 16;
      const t = rand();
      const r = 2.66 + t * 1.66;
      const phi = (stream / 16.0) * TAU + t * 1.15 + gauss(rand) * 0.085;
      out[idx] = r * Math.cos(phi);
      out[idx + 1] = r * Math.sin(phi);
      out[idx + 2] = Math.sin(t * PI) * 0.10 * ((stream & 1) === 0 ? 1.0 : -1.0) + gauss(rand) * 0.048;
    } else {
      // 8 architectural Stargate radial chevron lock wedges around the rim (angle = k * PI / 4)
      const chev = i % 8;
      const baseAng = (chev / 8.0) * TAU;
      const t = rand(); // 0 at inner aperture tip (2.62), 1 at outer bezel crown (4.48)
      const r = 2.62 + t * 1.86;
      const angularHalfW = 0.025 + t * 0.095;
      const edgeBias = rand() < 0.65 ? ((i & 8) === 0 ? 1.0 : -1.0) : (rand() * 2.0 - 1.0);
      const phi = baseAng + edgeBias * angularHalfW + gauss(rand) * 0.008;
      out[idx] = r * Math.cos(phi);
      out[idx + 1] = r * Math.sin(phi);
      out[idx + 2] = (1.0 - t) * 0.14 + gauss(rand) * 0.035;
    }
  }

  // Band B (26%): 14 Receding Concentric Cosmic Warp-Tunnel Rings stretching from z = -0.65 to z = -10.50
  const ringCount = 14;
  for (let i = BAND_A_END; i < BAND_B_END; i++) {
    const k = i % ringCount;
    const u = k / (ringCount - 1); // 0 -> 1
    const z = -0.68 - Math.pow(u, 1.06) * 9.82; // -0.68 .. -10.50
    const phi = rand() * TAU;
    // Perspective taper keeps central optical tunnel wide open (R = 3.28 down to 1.84)
    const baseR = 3.28 - u * 1.44;
    const lobe = 0.075 * Math.cos(8.0 * phi + k * 0.42);
    const r = baseR + lobe + gauss(rand) * 0.032;

    const idx = i * 3;
    out[idx] = r * Math.cos(phi);
    out[idx + 1] = r * Math.sin(phi);
    out[idx + 2] = z + gauss(rand) * 0.038;
  }

  // Band C (15%): 24 Hyperspace Starlight Speedlines & Helical Wormhole Tunnel Rails (z = 0..-10.50)
  for (let i = BAND_B_END; i < BAND_C_END; i++) {
    const idx = i * 3;
    if (rand() < 0.84) {
      // 24 perspective speedline rails plunging deep into the cosmic wormhole
      const rail = i % 24;
      const u = rand(); // 0 at portal -> 1 at deep tunnel z = -10.50
      const z = -0.10 - u * 10.40;
      const r = (3.18 - u * 1.40) + gauss(rand) * 0.035;
      const phi = (rail / 24.0) * TAU + u * 1.75 + gauss(rand) * 0.015;
      out[idx] = r * Math.cos(phi);
      out[idx + 1] = r * Math.sin(phi);
      out[idx + 2] = z;
    } else {
      // 8 outer portal stabilizer fin rails framing the Stargate exterior
      const fin = i % 8;
      const u = rand();
      const phi = (fin / 8.0) * TAU + gauss(rand) * 0.010;
      const r = 4.34 + 0.24 * Math.sin(u * PI) + gauss(rand) * 0.020;
      out[idx] = r * Math.cos(phi);
      out[idx + 1] = r * Math.sin(phi);
      out[idx + 2] = 0.26 - u * 2.15;
    }
  }

  // Band D (7%): High-Velocity Starlight Warp Sparks lining the wormhole walls (hollow center strictly open)
  for (let i = BAND_C_END; i < PARTICLE_COUNT; i++) {
    const idx = i * 3;
    const u = rand();
    const z = 0.25 - u * 10.85;
    const minWallR = 2.65 - u * 0.90;
    const r = minWallR + rand() * (1.85 - u * 0.55);
    const phi = rand() * TAU;
    out[idx] = r * Math.cos(phi);
    out[idx + 1] = r * Math.sin(phi);
    out[idx + 2] = z;
  }

  return out;
}

function buildCubeEdges(h) {
  const v = [
    [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
    [-h, -h, h],  [h, -h, h],  [h, h, h],  [-h, h, h]
  ];
  const pairs = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  return { v, pairs };
}

// Form 2: HYPERCUBE — Brutalist Architectural 4D Monolith (outer=2.65, inner=1.32, ZERO round rings!)
function generateHypercube(rand) {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  const H_OUT = 2.65;
  const H_IN = 1.32;

  const outerCube = buildCubeEdges(H_OUT);
  const innerCube = buildCubeEdges(H_IN);

  const outerEnd = Math.floor(BAND_A_END * 0.46);
  const innerEnd = Math.floor(BAND_A_END * 0.72);

  // Band A1: Monumental Outer Cube Double-Rail Girder Edges (half = 2.65)
  for (let i = 0; i < outerEnd; i++) {
    const eIdx = i % 12;
    const pA = outerCube.v[outerCube.pairs[eIdx][0]];
    const pB = outerCube.v[outerCube.pairs[eIdx][1]];
    const t = rand();

    let x = pA[0] + (pB[0] - pA[0]) * t;
    let y = pA[1] + (pB[1] - pA[1]) * t;
    let z = pA[2] + (pB[2] - pA[2]) * t;

    // 38% stepped dual architectural flange rails along each monolith edge
    if (rand() < 0.38) {
      const sign = (i & 1) === 0 ? 1.0 : -1.0;
      const off = 0.088 * sign;
      if (Math.abs(pB[0] - pA[0]) < 0.01) x += (x > 0 ? off : -off);
      if (Math.abs(pB[1] - pA[1]) < 0.01) y += (y > 0 ? off : -off);
      if (Math.abs(pB[2] - pA[2]) < 0.01) z += (z > 0 ? off : -off);
    }

    const idx = i * 3;
    out[idx] = x + gauss(rand) * 0.018;
    out[idx + 1] = y + gauss(rand) * 0.018;
    out[idx + 2] = z + gauss(rand) * 0.018;
  }

  // Band A2: Crisp Inner Cube Edges (half = 1.32, edge midpoints clear core at r >= 1.867)
  for (let i = outerEnd; i < innerEnd; i++) {
    const eIdx = i % 12;
    const pA = innerCube.v[innerCube.pairs[eIdx][0]];
    const pB = innerCube.v[innerCube.pairs[eIdx][1]];
    const t = rand();

    const idx = i * 3;
    out[idx] = pA[0] + (pB[0] - pA[0]) * t + gauss(rand) * 0.014;
    out[idx + 1] = pA[1] + (pB[1] - pA[1]) * t + gauss(rand) * 0.014;
    out[idx + 2] = pA[2] + (pB[2] - pA[2]) * t + gauss(rand) * 0.014;
  }

  // Band A3: 8 Dense Laser-Straight Hyper-Diagonal Struts connecting (±1.32) -> (±2.65)
  for (let i = innerEnd; i < BAND_A_END; i++) {
    const cIdx = i % 8;
    const pA = innerCube.v[cIdx];
    const pB = outerCube.v[cIdx];
    const t = rand() < 0.24
      ? (Math.floor(rand() * 5) + 1) / 6.0 + gauss(rand) * 0.016
      : rand();

    const idx = i * 3;
    out[idx] = pA[0] + (pB[0] - pA[0]) * t + gauss(rand) * 0.016;
    out[idx + 1] = pA[1] + (pB[1] - pA[1]) * t + gauss(rand) * 0.016;
    out[idx + 2] = pA[2] + (pB[2] - pA[2]) * t + gauss(rand) * 0.016;
  }

  // Band B (26%): Crisp Rectilinear Floating Coordinate Planes & Monolith Face Grids (ZERO circles!)
  const faceGridEnd = BAND_A_END + Math.floor((BAND_B_END - BAND_A_END) * 0.62);
  const gridStep = 0.53; // 10 exact subdivisions across [-2.65, +2.65]

  for (let i = BAND_A_END; i < faceGridEnd; i++) {
    const face = i % 6;
    const axis = face >> 1;
    const sign = (face & 1) === 0 ? 1.0 : -1.0;

    const lineIdx = Math.floor(rand() * 9) - 4;
    const fixedCoord = lineIdx * gridStep;
    const along = rand() < 0.22
      ? (Math.floor(rand() * 9) - 4) * gridStep + gauss(rand) * 0.016
      : (rand() * 2.0 - 1.0) * H_OUT;
    const horizontal = (i & 2) === 0;

    const u = horizontal ? along : fixedCoord;
    const v = horizontal ? fixedCoord : along;
    const j1 = gauss(rand) * 0.010;
    const j2 = gauss(rand) * 0.010;
    const j3 = gauss(rand) * 0.010;

    const idx = i * 3;
    if (axis === 0) {
      out[idx] = sign * H_OUT + j1;
      out[idx + 1] = u + j2;
      out[idx + 2] = v + j3;
    } else if (axis === 1) {
      out[idx] = u + j1;
      out[idx + 1] = sign * H_OUT + j2;
      out[idx + 2] = v + j3;
    } else {
      out[idx] = u + j1;
      out[idx + 1] = v + j2;
      out[idx + 2] = sign * H_OUT + j3;
    }
  }

  // 3 Orthogonal Rectilinear Coordinate Slice Planes with SQUARE inner cutout (max(|u|,|v|) >= 1.48)
  const sqCut = 1.48;
  for (let i = faceGridEnd; i < BAND_B_END; i++) {
    const plane = i % 3;
    const lineIdx = Math.floor(rand() * 9) - 4;
    const fixedCoord = lineIdx * gridStep;
    const along = (rand() * 2.0 - 1.0) * H_OUT;
    const horizontal = (i & 1) === 0;

    let u = horizontal ? along : fixedCoord;
    let v = horizontal ? fixedCoord : along;

    // Snap interior points cleanly onto the razor-sharp SQUARE bezel (±1.48) — pure brutalist architecture!
    const au = Math.abs(u);
    const av = Math.abs(v);
    if (au < sqCut && av < sqCut) {
      if (au >= av) {
        u = (u >= 0 ? 1.0 : -1.0) * sqCut + gauss(rand) * 0.014;
      } else {
        v = (v >= 0 ? 1.0 : -1.0) * sqCut + gauss(rand) * 0.014;
      }
    }

    const j = gauss(rand) * 0.010;
    const idx = i * 3;
    if (plane === 0) {
      out[idx] = j; out[idx + 1] = u; out[idx + 2] = v;
    } else if (plane === 1) {
      out[idx] = u; out[idx + 1] = j; out[idx + 2] = v;
    } else {
      out[idx] = u; out[idx + 1] = v; out[idx + 2] = j;
    }
  }

  // Band C (15%): Crisp Hypercube Vertices + 8 Outer Architectural Corner Lock Brackets (half = 3.05)
  const vertEnd = BAND_B_END + Math.floor((BAND_C_END - BAND_B_END) * 0.52);
  for (let i = BAND_B_END; i < vertEnd; i++) {
    const isOuter = (i & 1) === 0;
    const corner = (i >> 1) % 8;
    const baseV = isOuter ? outerCube.v[corner] : innerCube.v[corner];
    const idx = i * 3;

    if (rand() < 0.50) {
      // Cubic micro-crystal vertex cluster
      const s = isOuter ? 0.075 : 0.048;
      out[idx] = baseV[0] + (rand() * 2.0 - 1.0) * s;
      out[idx + 1] = baseV[1] + (rand() * 2.0 - 1.0) * s;
      out[idx + 2] = baseV[2] + (rand() * 2.0 - 1.0) * s;
    } else {
      // Sharp 3-axis rectilinear corner crosshair needles
      const ax = i % 3;
      const tick = (rand() * 2.0 - 1.0) * (isOuter ? 0.38 : 0.22);
      out[idx] = baseV[0] + (ax === 0 ? tick : gauss(rand) * 0.009);
      out[idx + 1] = baseV[1] + (ax === 1 ? tick : gauss(rand) * 0.009);
      out[idx + 2] = baseV[2] + (ax === 2 ? tick : gauss(rand) * 0.009);
    }
  }

  // 8 Stepped Outer Brutalist Corner L-Brackets framing MechaRig's corner locks
  const H_BRACKET = 3.06;
  for (let i = vertEnd; i < BAND_C_END; i++) {
    const corner = i % 8;
    const sx = (corner & 1) === 0 ? -1.0 : 1.0;
    const sy = (corner & 2) === 0 ? -1.0 : 1.0;
    const sz = (corner & 4) === 0 ? -1.0 : 1.0;
    const ax = Math.floor(rand() * 3);
    const len = rand() * 0.88;

    const idx = i * 3;
    out[idx] = sx * (H_BRACKET - (ax === 0 ? len : 0.0)) + gauss(rand) * 0.013;
    out[idx + 1] = sy * (H_BRACKET - (ax === 1 ? len : 0.0)) + gauss(rand) * 0.013;
    out[idx + 2] = sz * (H_BRACKET - (ax === 2 ? len : 0.0)) + gauss(rand) * 0.013;
  }

  // Band D (7%): Quantized Rectilinear Voxel Data Nodes (cubic shell max(|x|,|y|,|z|) in [2.80, 4.25])
  const vStep = 0.53;
  for (let i = BAND_C_END; i < PARTICLE_COUNT; i++) {
    let gx, gy, gz, m;
    let tries = 0;
    do {
      gx = (Math.floor(rand() * 17) - 8) * vStep;
      gy = (Math.floor(rand() * 17) - 8) * vStep;
      gz = (Math.floor(rand() * 17) - 8) * vStep;
      m = Math.max(Math.abs(gx), Math.abs(gy), Math.abs(gz));
      tries++;
    } while ((m < 2.80 || m > 4.25) && tries < 10);

    if (m < 2.80 || m > 4.25) {
      const faceAxis = i % 3;
      const sign = (i & 1) === 0 ? 1.0 : -1.0;
      gx = (Math.floor(rand() * 11) - 5) * vStep;
      gy = (Math.floor(rand() * 11) - 5) * vStep;
      gz = (Math.floor(rand() * 11) - 5) * vStep;
      if (faceAxis === 0) gx = sign * 3.18;
      else if (faceAxis === 1) gy = sign * 3.18;
      else gz = sign * 3.18;
    }

    const idx = i * 3;
    out[idx] = gx + (rand() * 2.0 - 1.0) * 0.032;
    out[idx + 1] = gy + (rand() * 2.0 - 1.0) * 0.032;
    out[idx + 2] = gz + (rand() * 2.0 - 1.0) * 0.032;
  }

  return out;
}

// Form 3: HELIX — Monumental Vertical Cosmic Double-Helix Spire (y = -5.1..+5.1, r = 1.65..2.35, 2.5 turns, 24 rungs)
function generateHelix(rand) {
  const out = new Float32Array(PARTICLE_COUNT * 3);

  // Band A (52%): Twin Thick Luminous Triple-Braided DNA Strands (2.5 full revolutions bottom-to-top)
  for (let i = 0; i < BAND_A_END; i++) {
    const strand = i & 1; // 0: Strand A, 1: Strand B (180 deg antipodal)
    const fiber = (i >> 1) % 3; // 3 tightly braided luminous sub-ribbons per strand
    const u = rand();
    const y = -HELIX_HALF_H + u * (HELIX_HALF_H * 2.0);
    const theta = u * HELIX_TWIST + strand * PI;
    const rCenter = helixStrandRadius(u);

    // Local triple-braid offset wrapping around each backbone centerline
    const subAngle = u * 28.0 * PI + (fiber / 3.0) * TAU;
    const braidR = 0.175 + gauss(rand) * 0.022;
    const dr = Math.cos(subAngle) * braidR;
    const dy = Math.sin(subAngle) * braidR * 0.72;
    const dPhi = (Math.sin(subAngle) * 0.075) + gauss(rand) * 0.018;

    const r = clamp(rCenter + dr + gauss(rand) * 0.028, 1.65, 2.35);
    const ang = theta + dPhi;

    const idx = i * 3;
    out[idx] = r * Math.cos(ang);
    out[idx + 1] = y + dy + gauss(rand) * 0.024;
    out[idx + 2] = r * Math.sin(ang);
  }

  // Band B (26%): 24 Razor-Crisp Horizontal Base-Pair Laser Rungs Bridging Strand A <-> Strand B
  for (let i = BAND_A_END; i < BAND_B_END; i++) {
    const rungIdx = i % HELIX_RUNGS;
    const u = (rungIdx + 0.5) / HELIX_RUNGS;
    const y = -HELIX_HALF_H + u * (HELIX_HALF_H * 2.0);
    const theta = u * HELIX_TWIST;
    const rMax = helixStrandRadius(u);
    const ct = Math.cos(theta);
    const st = Math.sin(theta);

    // Leave clean energy-clamp gap around central core (coreScale = 0.88) for rungs near |y| < 1.12
    const nearCore = Math.abs(y) < 1.12;
    let s; // -1.0 (Strand B) -> +1.0 (Strand A)

    if (nearCore) {
      const side = (i & 1) === 0 ? 1.0 : -1.0;
      const frac = rand();
      s = side * (0.58 + frac * 0.42); // clears r >= 1.15 outside core
    } else {
      const p = rand();
      if (p < 0.14) {
        // Blazing central hydrogen-bond codex node at s = 0
        s = gauss(rand) * 0.07;
      } else if (p < 0.28) {
        // Twin docking sockets fusing rung into backbone strands
        const side = (i & 1) === 0 ? 1.0 : -1.0;
        s = side * (0.88 + rand() * 0.12);
      } else {
        s = rand() * 2.0 - 1.0;
      }
    }

    const r = s * rMax;
    const jPerp = gauss(rand) * 0.020;
    const idx = i * 3;
    out[idx] = r * ct - jPerp * st;
    out[idx + 1] = y + gauss(rand) * 0.020;
    out[idx + 2] = r * st + jPerp * ct;
  }

  // Band C (15%): Twin Outer Delicate Helical Guard Rails + 3 Stepped Vertical Containment Halo Rings
  const guardEnd = BAND_B_END + Math.floor((BAND_C_END - BAND_B_END) * 0.56);
  for (let i = BAND_B_END; i < guardEnd; i++) {
    const strand = i & 1;
    const u = rand();
    const y = -HELIX_HALF_H + u * (HELIX_HALF_H * 2.0);
    const theta = u * HELIX_TWIST + strand * PI + 0.28 * ((i & 2) === 0 ? 1.0 : -1.0);
    const r = 2.30 + gauss(rand) * 0.024;

    const idx = i * 3;
    out[idx] = r * Math.cos(theta);
    out[idx + 1] = y + gauss(rand) * 0.022;
    out[idx + 2] = r * Math.sin(theta);
  }

  // 3 stepped horizontal containment halo rings at y = -3.45, 0.0, +3.45 (echoing MechaRig's tiered rings)
  const tierYs = [-3.45, 0.0, 3.45];
  for (let i = guardEnd; i < BAND_C_END; i++) {
    const tier = i % 3;
    const phi = rand() * TAU;
    const r = 2.34 + gauss(rand) * 0.026;
    const idx = i * 3;
    out[idx] = r * Math.cos(phi);
    out[idx + 1] = tierYs[tier] + gauss(rand) * 0.024;
    out[idx + 2] = r * Math.sin(phi);
  }

  // Band D (7%): Delicate Ascending Spiral Stardust Mist wrapping upward around the vertical spire
  for (let i = BAND_C_END; i < PARTICLE_COUNT; i++) {
    const u = rand();
    const y = -5.35 + u * 10.70;
    const arm = i % 4;
    const theta = u * (HELIX_TWIST * 1.15) + (arm / 4.0) * TAU + gauss(rand) * 0.34;
    const r = 2.05 + rand() * 1.12;
    const idx = i * 3;
    out[idx] = r * Math.cos(theta);
    out[idx + 1] = y;
    out[idx + 2] = r * Math.sin(theta);
  }

  return out;
}

// Form 4: SERAPHIM — Colossal Symmetrical 6-Winged Seraphim (x=-6.8..+6.8) + Twin +/-3.15 Halos + Polar Railguns
function generateSeraphim(rand) {
  const out = new Float32Array(PARTICLE_COUNT * 3);
  const sparTmp = new Float32Array(3);

  // Band A (52%): 3 Layered Pairs of Sweeping Feathered Holographic Wings (52 radial fanned crescent feathers!)
  for (let i = 0; i < BAND_A_END; i++) {
    const side = (i & 1) === 0 ? 1.0 : -1.0;
    const pTier = rand();
    const tier = pTier < 0.44 ? SERAPHIM_TIERS[0] : pTier < 0.78 ? SERAPHIM_TIERS[1] : SERAPHIM_TIERS[2];

    const fIdx = Math.floor(rand() * tier.feathers);
    const s = 0.08 + (fIdx / (tier.feathers - 1)) * 0.92; // mount position along soaring arch spar
    evalQuadBezier(tier.root, tier.ctrl, tier.tip, s, sparTmp, 0);

    // Radial feather fan angle & majestic outer pinion elongation
    const fanAngle = tier.angleStart + (tier.angleEnd - tier.angleStart) * Math.pow(s, 0.85);
    const featherLen = tier.minLen + (tier.maxLen - tier.minLen) * Math.pow(s, 0.72);
    const u = rand(); // 0 at spar root -> 1 at razor wingtip

    // Sculpt each feather as a luminous crescent energy blade (quill spine + crisp blade edges + glowing vane fill)
    const part = rand();
    let v;
    let spread = 0.017;
    if (part < 0.34) {
      v = 0.0;
      spread = 0.015;
    } else if (part < 0.68) {
      v = (i & 2) === 0 ? 1.0 : -1.0;
      spread = 0.016;
    } else {
      v = rand() * 2.0 - 1.0;
      spread = 0.028;
    }

    // Crescent curvature sweeps each feather tip smoothly into a dynamic avian scythe
    const angU = fanAngle + tier.curveSign * u * u;
    const dirX = Math.cos(angU);
    const dirY = Math.sin(angU);
    const perpX = -dirY;
    const perpY = dirX;

    const bladeHalfW = tier.halfW * Math.sin(Math.pow(u, 0.65) * PI) * (0.72 + 0.38 * s);
    const along = u * featherLen;

    const fx = sparTmp[0] + dirX * along + perpX * (v * bladeHalfW);
    const fy = sparTmp[1] + dirY * along + perpY * (v * bladeHalfW);
    const fz = sparTmp[2] - (0.22 * u + 0.14 * u * u) * featherLen + gauss(rand) * spread;

    const idx = i * 3;
    out[idx] = side * clamp(fx + gauss(rand) * spread, 1.48, 6.85);
    out[idx + 1] = clamp(fy + gauss(rand) * spread, -3.48, 3.65);
    out[idx + 2] = fz;
  }

  // Band B (26%): Twin Radiant Vertical Orbital Railgun Beams (y = -5.6..+5.6) + Primary Wing Leading Spars
  const railEnd = BAND_A_END + Math.floor((BAND_B_END - BAND_A_END) * 0.68);
  for (let i = BAND_A_END; i < railEnd; i++) {
    const sign = (i & 1) === 0 ? 1.0 : -1.0;
    const s = rand();
    const y = sign * (1.58 + s * 4.02); // ±1.58 .. ±5.60
    const part = rand();
    const idx = i * 3;

    if (part < 0.38) {
      // Blinding central railgun plasma lance
      const rho = (0.018 + rand() * rand() * 0.14) * (1.0 - 0.30 * s);
      const phi = rand() * TAU;
      out[idx] = rho * Math.cos(phi);
      out[idx + 1] = y;
      out[idx + 2] = rho * Math.sin(phi);
    } else if (part < 0.66) {
      // 4 crisp vertical electromagnetic guide rails
      const rail = (i >> 1) % 4;
      const phi = (rail * PI) * 0.5 + gauss(rand) * 0.022;
      const rho = (0.42 - 0.14 * s) + gauss(rand) * 0.017;
      out[idx] = rho * Math.cos(phi);
      out[idx + 1] = y;
      out[idx + 2] = rho * Math.sin(phi);
    } else if (part < 0.84) {
      // 9 accelerator focus collar rings per barrel
      const ring = Math.floor(rand() * 9);
      const rs = (ring + 0.30) / 9.0;
      const ry = sign * (1.68 + rs * 3.82) + gauss(rand) * 0.016;
      const rho = (0.46 - 0.13 * rs) + gauss(rand) * 0.018;
      const phi = rand() * TAU;
      out[idx] = rho * Math.cos(phi);
      out[idx + 1] = ry;
      out[idx + 2] = rho * Math.sin(phi);
    } else {
      // Double-helical containment coil spiraling along barrel
      const strand = (i >> 1) & 1;
      const phi = sign * s * 15.0 + strand * PI + gauss(rand) * 0.055;
      const rho = (0.27 - 0.07 * s) + gauss(rand) * 0.018;
      out[idx] = rho * Math.cos(phi);
      out[idx + 1] = y;
      out[idx + 2] = rho * Math.sin(phi);
    }
  }

  // Band B2: Blazing Primary Leading-Edge Wing Energy Spars outlining all 6 Seraphim wing arches
  for (let i = railEnd; i < BAND_B_END; i++) {
    const side = (i & 1) === 0 ? 1.0 : -1.0;
    const tier = SERAPHIM_TIERS[(i >> 1) % 3];
    const s = rand();
    evalQuadBezier(tier.root, tier.ctrl, tier.tip, s, sparTmp, 0);

    const idx = i * 3;
    out[idx] = side * (sparTmp[0] + gauss(rand) * 0.032);
    out[idx + 1] = sparTmp[1] + gauss(rand) * 0.032;
    out[idx + 2] = sparTmp[2] + gauss(rand) * 0.032;
  }

  // Band C (15%): Dual Glowing Halo Rings Circling Left/Right Wing Halos (x = ±3.15) + Upper Seraphic Crown
  const twinHaloEnd = BAND_B_END + Math.floor((BAND_C_END - BAND_B_END) * 0.78);
  for (let i = BAND_B_END; i < twinHaloEnd; i++) {
    const side = (i & 1) === 0 ? 1.0 : -1.0;
    const tier = rand();
    const ringR = tier < 0.52 ? 1.56 : tier < 0.80 ? 1.18 : 1.82;
    // Crisp segmented seraphic glyph ticks around primary halo
    const phi = rand() < 0.24
      ? (Math.floor(rand() * 24) / 24.0) * TAU + gauss(rand) * 0.016
      : rand() * TAU;

    const r = ringR + gauss(rand) * 0.024;
    const lx = r * Math.cos(phi);
    const ly = r * Math.sin(phi);
    const lz = gauss(rand) * 0.026;

    // Gentle ±11 deg inward cup toward camera around local halo Y axis
    const cup = -side * 0.19;
    const cC = Math.cos(cup), sC = Math.sin(cup);
    const rx = lx * cC + lz * sC;
    const rz = -lx * sC + lz * cC;

    const idx = i * 3;
    out[idx] = side * 3.15 + rx;
    out[idx + 1] = ly;
    out[idx + 2] = rz;
  }

  // Upper & lower seraphic crown halos framing the central core & railguns
  for (let i = twinHaloEnd; i < BAND_C_END; i++) {
    const signY = (i & 1) === 0 ? 1.0 : -1.0;
    const phi = rand() * TAU;
    const r = 1.38 + gauss(rand) * 0.024;
    const idx = i * 3;
    out[idx] = r * Math.cos(phi);
    out[idx + 1] = signY * 1.86 + gauss(rand) * 0.022;
    out[idx + 2] = r * Math.sin(phi);
  }

  // Band D (7%): Radiant Wingtip Plume Sparks & Railgun Muzzle Flares
  for (let i = BAND_C_END; i < PARTICLE_COUNT; i++) {
    const idx = i * 3;
    const p = rand();
    if (p < 0.65) {
      const side = (i & 1) === 0 ? 1.0 : -1.0;
      const tier = SERAPHIM_TIERS[(i >> 1) % 3];
      const s = 0.35 + rand() * 0.65;
      evalQuadBezier(tier.root, tier.ctrl, tier.tip, s, sparTmp, 0);
      out[idx] = side * (sparTmp[0] + rand() * 0.55 + gauss(rand) * 0.18);
      out[idx + 1] = sparTmp[1] - rand() * 1.15 + gauss(rand) * 0.24;
      out[idx + 2] = sparTmp[2] - rand() * 0.45 + gauss(rand) * 0.18;
    } else {
      const sign = (i & 1) === 0 ? 1.0 : -1.0;
      const ext = rand();
      const y = sign * (4.65 + ext * 1.25);
      const rho = 0.06 + ext * 0.58 + Math.abs(gauss(rand)) * 0.12;
      const phi = rand() * TAU;
      out[idx] = rho * Math.cos(phi);
      out[idx + 1] = y;
      out[idx + 2] = rho * Math.sin(phi);
    }
  }

  return out;
}

// ---------------------------------------------------------------------------
// NaniteSwarm Engine Class (Exact Public API Preserved)
// ---------------------------------------------------------------------------

export class NaniteSwarm {
  constructor(scene, theme, options = {}) {
    this.scene = scene || null;
    this.ecoMode = Boolean(options && options.ecoMode);
    this._activeParticleCount = this.ecoMode ? Math.ceil(PARTICLE_COUNT / 3) : PARTICLE_COUNT;
    this.root = new THREE.Group();
    this.root.name = 'HyperionNaniteSwarm';

    this._currentFrom = 0;
    this._currentTo = 0;
    this._pointerActive = 0.0;
    this._themeFadeSpeed = 1.6;
    this._transparentMode = false;

    // Smoothed audio envelope state (exponential attack 10/s, release 3.5/s)
    this._sBass = 0.0;
    this._sMid = 0.0;
    this._sTreble = 0.0;
    this._sEnergy = 0.0;
    this._sBeat = 0.0;

    // Strictly monotonic CPU-integrated phase accumulators (ZERO phase-jump stutter forever!)
    this._discPhase = 0.0;
    this._rimPhase = 0.0;
    this._warpPhase = 0.0;
    this._haloPhase = 0.0;
    this._wavePhase = 0.0;
    this._filamentPhase = 0.0;
    this._helixAngle = 0.0;
    this._nebulaPhase = 0.0;
    this._tessXW = 0.0;
    this._tessYW = 0.0;
    this._tessZW = 0.0;
    this._tessXY = 0.0;

    // Reusable scratch objects (zero per-frame allocations)
    this._tmpRayOrigin = new THREE.Vector3();
    this._tmpRayDir = new THREE.Vector3();
    this._tmpCamDir = new THREE.Vector3();
    this._tmpPointerWorld = new THREE.Vector3();
    this._tmpInvQuat = new THREE.Quaternion();
    this._tmpNdc = new THREE.Vector3();
    this._formWeights = [1.0, 0.0, 0.0, 0.0, 0.0];
    this._pulseVecs = [
      new THREE.Vector4(0, 0, 0, 1),
      new THREE.Vector4(0, 0, 0, 1),
      new THREE.Vector4(0, 0, 0, 1)
    ];
    this._sPulseBurst = 0.0;
    this._sVoiceGlow = 0.0;

    // 5-Theme Optical Calibration State (smoothly crossfaded via setTheme(theme, fadeSpeed))
    const palette = this._extractPalette(theme);
    this._currentColors = {
      primary: palette.primary.clone(),
      secondary: palette.secondary.clone(),
      accent: palette.accent.clone(),
      overdrive: palette.overdrive.clone()
    };
    this._targetColors = {
      primary: palette.primary.clone(),
      secondary: palette.secondary.clone(),
      accent: palette.accent.clone(),
      overdrive: palette.overdrive.clone()
    };
    this._currentOptics = {
      glassClarity: palette.glassClarity,
      bloomScale: palette.bloomScale,
      alphaScale: palette.alphaScale
    };
    this._targetOptics = {
      glassClarity: palette.glassClarity,
      bloomScale: palette.bloomScale,
      alphaScale: palette.alphaScale
    };

    // 1. Precompute all 5 megastructure formations & persistent static GPU BufferAttributes (ZERO-COPY morph swaps!)
    const rng = createRng(0x48595032); // 'HYP2'
    this._formPositions = [
      generateSingularity(rng),
      generateStargate(rng),
      generateHypercube(rng),
      generateHelix(rng),
      generateSeraphim(rng)
    ];
    this.formations = this._formPositions;
    this._formAttributes = this._formPositions.map(
      (arr) => new THREE.BufferAttribute(arr, 3)
    );

    // 2. Build deep-space volumetric cosmic nebula sky-dome (rendered behind core, hidden in transparent mode)
    this._initCosmicNebula();

    // 3. Build primary 160,000 GPU Morphing Nanite Points (zero-copy attribute references)
    this._initNanitePoints(rng);

    // 4. Build dedicated precision megastructure filament layers (LineSegments)
    this._initTesseractWireframe();    // Form 2 (HYPERCUBE) real-time 4D projection
    this._initHelixFilaments();        // Form 3 (HELIX) twin backbone splines + 24 base-pair rungs
    this._initMegastructureFilaments();// Forms 0 (SINGULARITY), 1 (STARGATE), 4 (SERAPHIM)

    // 5. Build subtle deep space quantum dust (~3,000 distant parallax stars)
    this._initDeepSpaceDust(rng);

    if (this.scene) {
      this.scene.add(this.root);
    }
  }

  _extractPalette(theme) {
    const t = theme && typeof theme === 'object' ? theme : {};
    const id = String(t.id || '').toUpperCase();
    const glassClarity = Number.isFinite(t.glassClarity) ? clamp(t.glassClarity, 0.0, 1.0) : 0.22;
    const bloomScale = Number.isFinite(t.bloomScale) ? clamp(t.bloomScale, 0.4, 1.4) : 0.90;

    // Curated per-theme optical alpha discipline:
    // - ABYSS: restrained mysterious silver-indigo twilight stardust (0.76)
    // - PURE_WHITE: diamond-crisp alabaster starlight, zero additive white fog (0.72)
    // - CRYSTAL_CRIMSON / AMBER_GOLD / CYAN_INDIGO: luminous high-contrast presence
    let alphaScale = clamp(bloomScale * 1.08, 0.72, 1.04);
    if (id === 'ABYSS') {
      alphaScale = 0.76;
    } else if (id === 'PURE_WHITE') {
      alphaScale = 0.72;
    } else if (id === 'CRYSTAL_CRIMSON') {
      alphaScale = 0.96;
    } else if (id === 'AMBER_GOLD') {
      alphaScale = 0.96;
    } else if (id === 'CYAN_INDIGO') {
      alphaScale = 1.00;
    }

    return {
      primary: new THREE.Color(t.primary || '#00e5ff'),
      secondary: new THREE.Color(t.secondary || '#3b66ff'),
      accent: new THREE.Color(t.accent || '#6ff7ff'),
      overdrive: new THREE.Color(t.overdrive || '#57c8ff'),
      glassClarity,
      bloomScale,
      alphaScale
    };
  }

  _initCosmicNebula() {
    const geo = new THREE.SphereGeometry(62, 32, 24);
    this._nebulaUniforms = {
      uNebulaPhase: { value: 0.0 },
      uEnergy: { value: 0.0 },
      uBass: { value: 0.0 },
      uPulseBurst: { value: 0.0 },
      uEmpStrength: { value: 0.0 },
      uColorPrimary: { value: this._currentColors.primary.clone() },
      uColorSecondary: { value: this._currentColors.secondary.clone() },
      uColorAccent: { value: this._currentColors.accent.clone() },
      uGlassClarity: { value: this._currentOptics.glassClarity },
      uAlphaScale: { value: this._currentOptics.alphaScale }
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERTEX_SHADER,
      fragmentShader: NEBULA_FRAGMENT_SHADER,
      uniforms: this._nebulaUniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.nebulaGeometry = geo;
    this.nebulaMaterial = mat;
    this.nebulaMesh = new THREE.Mesh(geo, mat);
    this.nebulaMesh.name = 'DeepSpaceCosmicNebula';
    this.nebulaMesh.renderOrder = -10;
    this.nebulaMesh.frustumCulled = false;
    this.nebulaMesh.visible = !this._transparentMode;
    this.root.add(this.nebulaMesh);
  }

  _initNanitePoints(rng) {
    const geometry = new THREE.BufferGeometry();

    // Per-particle seed attribute: x=morph phase 0..1, y=size 0.62..2.40, z=energy role 0..1, w=band ID 0..1
    const seeds = new Float32Array(PARTICLE_COUNT * 4);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s4 = i * 4;
      seeds[s4] = rng();

      if (i < BAND_A_END) {
        const rSize = rng();
        seeds[s4 + 1] = 0.62 + rSize * rSize * 0.88; // 0.62..1.50
        seeds[s4 + 2] = 0.06 + rng() * 0.64;
        seeds[s4 + 3] = (i / BAND_A_END) * 0.52;
      } else if (i < BAND_B_END) {
        const rSize = rng();
        seeds[s4 + 1] = 0.76 + rSize * 0.86;         // 0.76..1.62
        seeds[s4 + 2] = 0.30 + rng() * 0.54;
        seeds[s4 + 3] = 0.52 + ((i - BAND_A_END) / (BAND_B_END - BAND_A_END)) * 0.26;
      } else if (i < BAND_C_END) {
        const rSize = rng();
        seeds[s4 + 1] = 0.88 + rSize * 0.96;         // 0.88..1.84
        seeds[s4 + 2] = 0.56 + rng() * 0.38;
        seeds[s4 + 3] = 0.78 + ((i - BAND_B_END) / (BAND_C_END - BAND_B_END)) * 0.15;
      } else {
        const rSize = rng();
        seeds[s4 + 1] = 1.12 + rSize * 1.28;         // 1.12..2.40
        seeds[s4 + 2] = 0.82 + rng() * 0.18;
        seeds[s4 + 3] = 0.93 + ((i - BAND_C_END) / (PARTICLE_COUNT - BAND_C_END)) * 0.07;
      }
    }

    // Zero-copy static VBO attribute references (position stays on form 0; aPosFrom/aPosTo swap references cleanly)
    geometry.setAttribute('position', this._formAttributes[0]);
    geometry.setAttribute('aPosFrom', this._formAttributes[0]);
    geometry.setAttribute('aPosTo', this._formAttributes[0]);
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    // Eco mode: strided 1-in-3 index buffer preserves exact band proportions at 1/3 GPU cost
    if (this.ecoMode) {
      const ecoIndices = new Uint32Array(this._activeParticleCount);
      for (let k = 0; k < this._activeParticleCount; k++) {
        ecoIndices[k] = k * 3;
      }
      geometry.setIndex(new THREE.BufferAttribute(ecoIndices, 1));
    }
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 12.0);

    const pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const viewportScale = typeof window !== 'undefined'
      ? clamp(Math.sqrt((window.innerHeight || 860) / 860), 0.62, 1.22)
      : 1.0;

    this._naniteUniforms = {
      uTime: { value: 0.0 },
      uDiscPhase: { value: 0.0 },
      uRimPhase: { value: 0.0 },
      uWarpPhase: { value: 0.0 },
      uHaloPhase: { value: 0.0 },
      uWavePhase: { value: 0.0 },
      uHelixAngle: { value: 0.0 },

      uProgress: { value: 1.0 },
      uChaos: { value: 0.0 },
      uPixelRatio: { value: pixelRatio },
      uViewportScale: { value: viewportScale },
      uParticleScale: { value: FORMS[0].particleScale },

      uBass: { value: 0.0 },
      uMid: { value: 0.0 },
      uTreble: { value: 0.0 },
      uEnergy: { value: 0.0 },
      uBeatPulse: { value: 0.0 },
      uPulseBurst: { value: 0.0 },
      uVoiceGlow: { value: 0.0 },
      uAudioPulses: { value: this._pulseVecs },
      uOverdrive: { value: 0.0 },
      uEmpPulse: { value: 0.0 },
      uEmpStrength: { value: 0.0 },

      uFormWeights0: { value: new THREE.Vector4(1.0, 0.0, 0.0, 0.0) },
      uFormWeight4: { value: 0.0 },

      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uCamDir: { value: new THREE.Vector3(0, 0, -1) },
      uPointerSpeed: { value: 0.0 },
      uPointerActive: { value: 0.0 },

      uColorPrimary: { value: this._currentColors.primary.clone() },
      uColorSecondary: { value: this._currentColors.secondary.clone() },
      uColorAccent: { value: this._currentColors.accent.clone() },
      uColorOverdrive: { value: this._currentColors.overdrive.clone() },
      uGlassClarity: { value: this._currentOptics.glassClarity },
      uBloomScale: { value: this._currentOptics.bloomScale },
      uAlphaScale: { value: this._currentOptics.alphaScale }
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: NANITE_VERTEX_SHADER,
      fragmentShader: NANITE_FRAGMENT_SHADER,
      uniforms: this._naniteUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.naniteGeo = geometry;
    this.pointsGeometry = geometry;
    this.pointsMaterial = material;
    this.points = new THREE.Points(geometry, material);
    this.points.name = 'NaniteSwarmPoints';
    this.points.frustumCulled = false;
    this.nanitePoints = this.points;
    this.root.add(this.points);
  }

  _createFilamentMaterial(opts) {
    return new THREE.ShaderMaterial({
      vertexShader: FILAMENT_VERTEX_SHADER,
      fragmentShader: FILAMENT_FRAGMENT_SHADER,
      uniforms: {
        uFilamentPhase: { value: 0.0 },
        uOpacity: { value: opts.opacity ?? 0.0 },
        uPulseSpeed: { value: opts.pulseSpeed ?? 0.45 },
        uPulseSharpness: { value: opts.pulseSharpness ?? 36.0 },
        uBaseGlow: { value: opts.baseGlow ?? 0.20 },
        uMid: { value: 0.0 },
        uTreble: { value: 0.0 },
        uBeatPulse: { value: 0.0 },
        uAudioPulses: { value: this._pulseVecs },
        uOverdrive: { value: 0.0 },
        uEmpPulse: { value: 0.0 },
        uEmpStrength: { value: 0.0 },
        uFormWeights0: { value: new THREE.Vector4(1.0, 0.0, 0.0, 0.0) },
        uFormWeight4: { value: 0.0 },
        uColorPrimary: { value: this._currentColors.primary.clone() },
        uColorSecondary: { value: this._currentColors.secondary.clone() },
        uColorAccent: { value: this._currentColors.accent.clone() },
        uColorOverdrive: { value: this._currentColors.overdrive.clone() },
        uGlassClarity: { value: this._currentOptics.glassClarity },
        uAlphaScale: { value: this._currentOptics.alphaScale }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  // Form 2 (HYPERCUBE): Real-time 4D-rotated Tesseract wireframe (16 outer + 16 inner 4D vertices, 80 edges)
  _initTesseractWireframe() {
    const verts4D = new Float32Array(32 * 4);
    const innerScale = 0.52;

    for (let i = 0; i < 16; i++) {
      const x = (i & 1) ? 1.0 : -1.0;
      const y = (i & 2) ? 1.0 : -1.0;
      const z = (i & 4) ? 1.0 : -1.0;
      const w = (i & 8) ? 1.0 : -1.0;

      const o4 = i * 4;
      verts4D[o4] = x; verts4D[o4 + 1] = y; verts4D[o4 + 2] = z; verts4D[o4 + 3] = w;

      const i4 = (16 + i) * 4;
      verts4D[i4] = x * innerScale;
      verts4D[i4 + 1] = y * innerScale;
      verts4D[i4 + 2] = z * innerScale;
      verts4D[i4 + 3] = w * innerScale;
    }

    const edgePairs = [];
    for (let a = 0; a < 16; a++) {
      for (let bit = 0; bit < 4; bit++) {
        const b = a ^ (1 << bit);
        if (a < b) edgePairs.push([a, b, 1.0]);
      }
    }
    for (let a = 0; a < 16; a++) {
      for (let bit = 0; bit < 4; bit++) {
        const b = a ^ (1 << bit);
        if (a < b) edgePairs.push([16 + a, 16 + b, 0.74]);
      }
    }
    for (let a = 0; a < 16; a++) {
      edgePairs.push([a, 16 + a, 0.62]);
    }

    const edgeCount = edgePairs.length; // 80
    const vertCount = edgeCount * 2;    // 160

    this._tessVerts4D = verts4D;
    this._tessProjected = new Float32Array(32 * 4);
    this._tessEdgePairs = edgePairs;

    this._tessPosBuf = new Float32Array(vertCount * 3);
    this._tessWeightBuf = new Float32Array(vertCount);
    const lineT = new Float32Array(vertCount);
    const lineSeed = new Float32Array(vertCount);
    const formTag = new Float32Array(vertCount);

    for (let e = 0; e < edgeCount; e++) {
      const v0 = e * 2;
      const v1 = v0 + 1;
      lineT[v0] = 0.0;
      lineT[v1] = 1.0;
      const seed = (e * 0.6180339) % 1.0;
      lineSeed[v0] = seed;
      lineSeed[v1] = seed;
      formTag[v0] = -1.0;
      formTag[v1] = -1.0;
    }

    const geo = new THREE.BufferGeometry();
    this._tessPosAttr = new THREE.BufferAttribute(this._tessPosBuf, 3);
    this._tessWeightAttr = new THREE.BufferAttribute(this._tessWeightBuf, 1);
    this._tessPosAttr.setUsage(THREE.DynamicDrawUsage);
    this._tessWeightAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', this._tessPosAttr);
    geo.setAttribute('aLineT', new THREE.BufferAttribute(lineT, 1));
    geo.setAttribute('aLineSeed', new THREE.BufferAttribute(lineSeed, 1));
    geo.setAttribute('aLineWeight', this._tessWeightAttr);
    geo.setAttribute('aFormTag', new THREE.BufferAttribute(formTag, 1));

    this._tesseractMat = this._createFilamentMaterial({
      opacity: 0.0,
      pulseSpeed: 0.54,
      pulseSharpness: 34.0,
      baseGlow: 0.28
    });

    this.tesseractLines = new THREE.LineSegments(geo, this._tesseractMat);
    this.tesseractLines.name = 'Hypercube4DWireframe';
    this.tesseractLines.frustumCulled = false;
    this.tesseractLines.visible = false;
    this.root.add(this.tesseractLines);

    this._updateTesseract4D(0.0, 0.0, 0.0);
  }

  _updateTesseract4D(dt, bass, mid) {
    const verts4D = this._tessVerts4D;
    const proj = this._tessProjected;

    // Monotonic 4D plane angle integration (zero audio-phase jerk!)
    this._tessXW = (this._tessXW + dt * (0.52 + mid * 0.24)) % TAU;
    this._tessYW = (this._tessYW + dt * (0.39 + bass * 0.10)) % TAU;
    this._tessZW = (this._tessZW + dt * (0.29 + bass * 0.18)) % TAU;
    this._tessXY = (this._tessXY + dt * 0.16) % TAU;

    const cXW = Math.cos(this._tessXW), sXW = Math.sin(this._tessXW);
    const cYW = Math.cos(this._tessYW), sYW = Math.sin(this._tessYW);
    const cZW = Math.cos(this._tessZW), sZW = Math.sin(this._tessZW);
    const cXY = Math.cos(this._tessXY), sXY = Math.sin(this._tessXY);

    // Sized to command the giant half=2.65 Hypercube Monolith
    const wDist = 3.65;
    const projScale = 7.05 * (1.0 + bass * 0.055);

    for (let i = 0; i < 32; i++) {
      const o4 = i * 4;
      let x = verts4D[o4];
      let y = verts4D[o4 + 1];
      let z = verts4D[o4 + 2];
      let w = verts4D[o4 + 3];

      let nx = x * cXW - w * sXW;
      let nw = x * sXW + w * cXW;
      x = nx; w = nw;

      let ny = y * cYW - w * sYW;
      nw = y * sYW + w * cYW;
      y = ny; w = nw;

      let nz = z * cZW - w * sZW;
      nw = z * sZW + w * cZW;
      z = nz; w = nw;

      nx = x * cXY - y * sXY;
      ny = x * sXY + y * cXY;
      x = nx; y = ny;

      const invW = projScale / (wDist - w);
      proj[o4] = x * invW;
      proj[o4 + 1] = y * invW;
      proj[o4 + 2] = z * invW;
      proj[o4 + 3] = clamp((w + 2.0) * 0.25, 0.30, 1.0);
    }

    const posBuf = this._tessPosBuf;
    const weightBuf = this._tessWeightBuf;
    const pairs = this._tessEdgePairs;

    for (let e = 0; e < pairs.length; e++) {
      const a = pairs[e][0] * 4;
      const b = pairs[e][1] * 4;
      const tierWeight = pairs[e][2];

      const p0 = e * 6;
      posBuf[p0] = proj[a];
      posBuf[p0 + 1] = proj[a + 1];
      posBuf[p0 + 2] = proj[a + 2];
      posBuf[p0 + 3] = proj[b];
      posBuf[p0 + 4] = proj[b + 1];
      posBuf[p0 + 5] = proj[b + 2];

      const w0 = e * 2;
      weightBuf[w0] = proj[a + 3] * tierWeight;
      weightBuf[w0 + 1] = proj[b + 3] * tierWeight;
    }

    this._tessPosAttr.needsUpdate = true;
    this._tessWeightAttr.needsUpdate = true;
  }

  // Form 3 (HELIX): Luminous Double-Helix Backbone Splines + 24 Pulsing Horizontal Base-Pair Rungs
  _initHelixFilaments() {
    const posArr = [];
    const tArr = [];
    const seedArr = [];
    const weightArr = [];
    const tagArr = [];

    function pushSeg(x0, y0, z0, x1, y1, z1, t0, t1, seed, weight) {
      posArr.push(x0, y0, z0, x1, y1, z1);
      tArr.push(t0, t1);
      seedArr.push(seed, seed);
      weightArr.push(weight, weight);
      tagArr.push(-1.0, -1.0);
    }

    // Twin continuous double-helix backbone splines (84 smooth steps each) + outer delicate guide rails
    const steps = 84;
    for (let strand = 0; strand < 2; strand++) {
      const phase = strand * PI;
      const seed = strand === 0 ? 0.14 : 0.64;
      for (let s = 0; s < steps; s++) {
        const u0 = s / steps;
        const u1 = (s + 1) / steps;
        const y0 = -HELIX_HALF_H + u0 * (HELIX_HALF_H * 2.0);
        const y1 = -HELIX_HALF_H + u1 * (HELIX_HALF_H * 2.0);
        const a0 = u0 * HELIX_TWIST + phase;
        const a1 = u1 * HELIX_TWIST + phase;
        const r0 = helixStrandRadius(u0);
        const r1 = helixStrandRadius(u1);

        // Primary luminous backbone spline
        pushSeg(
          r0 * Math.cos(a0), y0, r0 * Math.sin(a0),
          r1 * Math.cos(a1), y1, r1 * Math.sin(a1),
          u0, u1, seed, 0.96
        );
        // Delicate outer offset rail
        const or0 = r0 + 0.24;
        const or1 = r1 + 0.24;
        pushSeg(
          or0 * Math.cos(a0 + 0.12), y0, or0 * Math.sin(a0 + 0.12),
          or1 * Math.cos(a1 + 0.12), y1, or1 * Math.sin(a1 + 0.12),
          u0, u1, (seed + 0.25) % 1.0, 0.45
        );
      }
    }

    // 24 razor-crisp horizontal base-pair laser rungs with climbing traveling data packets
    for (let k = 0; k < HELIX_RUNGS; k++) {
      const u = (k + 0.5) / HELIX_RUNGS;
      const y = -HELIX_HALF_H + u * (HELIX_HALF_H * 2.0);
      const a = u * HELIX_TWIST;
      const r = helixStrandRadius(u);
      const ca = Math.cos(a), sa = Math.sin(a);
      const seed = (k * 0.29 + 0.08) % 1.0;

      if (Math.abs(y) < 1.12) {
        // Split around central liquid core (r >= 1.15)
        const rIn = 1.15;
        pushSeg(rIn * ca, y, rIn * sa, r * ca, y, r * sa, 0.0, 1.0, seed, 0.85);
        pushSeg(-rIn * ca, y, -rIn * sa, -r * ca, y, -r * sa, 0.0, 1.0, (seed + 0.5) % 1.0, 0.85);
      } else {
        pushSeg(-r * ca, y, -r * sa, r * ca, y, r * sa, 0.0, 1.0, seed, 0.88);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    geo.setAttribute('aLineT', new THREE.Float32BufferAttribute(tArr, 1));
    geo.setAttribute('aLineSeed', new THREE.Float32BufferAttribute(seedArr, 1));
    geo.setAttribute('aLineWeight', new THREE.Float32BufferAttribute(weightArr, 1));
    geo.setAttribute('aFormTag', new THREE.Float32BufferAttribute(tagArr, 1));

    this._helixMat = this._createFilamentMaterial({
      opacity: 0.0,
      pulseSpeed: 0.62,
      pulseSharpness: 44.0,
      baseGlow: 0.22
    });

    this.helixLines = new THREE.LineSegments(geo, this._helixMat);
    this.helixLines.name = 'HelixSpireFilaments';
    this.helixLines.frustumCulled = false;
    this.helixLines.visible = false;
    this.root.add(this.helixLines);
  }

  // Forms 0 (SINGULARITY), 1 (STARGATE), 4 (SERAPHIM) precision megastructure vector filaments
  _initMegastructureFilaments() {
    const posArr = [];
    const tArr = [];
    const seedArr = [];
    const weightArr = [];
    const tagArr = [];

    function pushSeg(x0, y0, z0, x1, y1, z1, t0, t1, seed, weight, tag) {
      posArr.push(x0, y0, z0, x1, y1, z1);
      tArr.push(t0, t1);
      seedArr.push(seed, seed);
      weightArr.push(weight, weight);
      tagArr.push(tag, tag);
    }

    // --- FORM 0 (SINGULARITY): Tilted Gargantua Orbital Ellipses + Einstein Ring + Polar Jet Axes ---
    const cT = Math.cos(DISC_TILT_Z);
    const sT = Math.sin(DISC_TILT_Z);
    function pushTilted(lx0, ly0, lz0, lx1, ly1, lz1, t0, t1, seed, weight) {
      pushSeg(
        lx0 * cT - ly0 * sT, lx0 * sT + ly0 * cT, lz0,
        lx1 * cT - ly1 * sT, lx1 * sT + ly1 * cT, lz1,
        t0, t1, seed, weight, 0.0
      );
    }

    const discRadii = [2.04, 3.62, 5.42];
    const discSteps = 72;
    for (let rIdx = 0; rIdx < discRadii.length; rIdx++) {
      const rad = discRadii[rIdx];
      const seed = rIdx * 0.31;
      for (let s = 0; s < discSteps; s++) {
        if (rIdx === 2 && s % 2 === 1) continue; // outer precision dashed rim
        const a0 = (s / discSteps) * TAU;
        const a1 = ((s + 1) / discSteps) * TAU;
        pushTilted(
          rad * Math.cos(a0), 0.0, rad * Math.sin(a0),
          rad * Math.cos(a1), 0.0, rad * Math.sin(a1),
          s / discSteps, (s + 1) / discSteps, seed, rIdx === 0 ? 0.85 : 0.56
        );
      }
    }
    // Tilted Einstein photon-ring arc framing the black hole
    const einSteps = 48;
    for (let s = 0; s < einSteps; s++) {
      const a0 = (s / einSteps) * TAU;
      const a1 = ((s + 1) / einSteps) * TAU;
      pushTilted(
        1.78 * Math.cos(a0), 1.78 * Math.sin(a0), -0.18 * Math.abs(Math.sin(a0)),
        1.78 * Math.cos(a1), 1.78 * Math.sin(a1), -0.18 * Math.abs(Math.sin(a1)),
        s / einSteps, (s + 1) / einSteps, 0.55, 0.78
      );
    }
    // Polar relativistic jet collimation vectors
    pushTilted(0.0, 1.74, 0.0, 0.0, 5.05, 0.0, 0.0, 1.0, 0.15, 0.90);
    pushTilted(0.0, -1.74, 0.0, 0.0, -5.05, 0.0, 0.0, 1.0, 0.65, 0.90);

    // --- FORM 1 (STARGATE): 8 Radial Chevron Lock Vectors + Portal Bezels + Receding Wormhole Rails ---
    const gateSteps = 72;
    for (const rGate of [2.68, 4.30]) {
      for (let s = 0; s < gateSteps; s++) {
        const a0 = (s / gateSteps) * TAU;
        const a1 = ((s + 1) / gateSteps) * TAU;
        pushSeg(
          rGate * Math.cos(a0), rGate * Math.sin(a0), 0.0,
          rGate * Math.cos(a1), rGate * Math.sin(a1), 0.0,
          s / gateSteps, (s + 1) / gateSteps, rGate < 3.0 ? 0.12 : 0.62, 0.86, 1.0
        );
      }
    }
    // 8 crisp radial Stargate chevron vectors & triangular lock brackets
    for (let c = 0; c < 8; c++) {
      const a = (c / 8.0) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const aL = a - 0.11, aR = a + 0.11;
      const seed = (c * 0.23) % 1.0;
      pushSeg(2.64 * ca, 2.64 * sa, 0.04, 4.54 * ca, 4.54 * sa, 0.0, 0.0, 1.0, seed, 0.95, 1.0);
      pushSeg(2.68 * ca, 2.68 * sa, 0.06, 4.36 * Math.cos(aL), 4.36 * Math.sin(aL), 0.0, 0.0, 1.0, seed, 0.72, 1.0);
      pushSeg(2.68 * ca, 2.68 * sa, 0.06, 4.36 * Math.cos(aR), 4.36 * Math.sin(aR), 0.0, 0.0, 1.0, seed, 0.72, 1.0);
    }
    // 8 receding perspective wormhole rails (z = 0 -> -10.50)
    const railSegs = 12;
    for (let rail = 0; rail < 8; rail++) {
      const basePhi = (rail / 8.0) * TAU;
      const seed = (rail * 0.37) % 1.0;
      for (let s = 0; s < railSegs; s++) {
        const u0 = s / railSegs;
        const u1 = (s + 1) / railSegs;
        const z0 = -u0 * 10.50;
        const z1 = -u1 * 10.50;
        const r0 = 3.24 - u0 * 1.40;
        const r1 = 3.24 - u1 * 1.40;
        const p0 = basePhi + u0 * 1.75;
        const p1 = basePhi + u1 * 1.75;
        pushSeg(
          r0 * Math.cos(p0), r0 * Math.sin(p0), z0,
          r1 * Math.cos(p1), r1 * Math.sin(p1), z1,
          u0, u1, seed, 0.78 * (1.0 - 0.35 * u0), 1.0
        );
      }
    }
    // 7 receding perspective wormhole wireframe rings
    const wRingSteps = 40;
    for (let k = 0; k < 7; k++) {
      const u = (k + 0.5) / 7.0;
      const z = -0.85 - u * 9.55;
      const r = 3.24 - u * 1.40;
      const seed = (k * 0.19) % 1.0;
      for (let s = 0; s < wRingSteps; s++) {
        const a0 = (s / wRingSteps) * TAU;
        const a1 = ((s + 1) / wRingSteps) * TAU;
        pushSeg(
          r * Math.cos(a0), r * Math.sin(a0), z,
          r * Math.cos(a1), r * Math.sin(a1), z,
          s / wRingSteps, (s + 1) / wRingSteps, seed, 0.62 * (1.0 - 0.32 * u), 1.0
        );
      }
    }

    // --- FORM 4 (SERAPHIM): Sweeping Wing-Feather Laser Spines + Twin +/-3.15 Halos + Railgun Rails ---
    const tmpA = new Float32Array(3);
    const tmpB = new Float32Array(3);
    for (const side of [-1.0, 1.0]) {
      for (let tIdx = 0; tIdx < SERAPHIM_TIERS.length; tIdx++) {
        const tier = SERAPHIM_TIERS[tIdx];
        const sparSegs = 14;
        const seed = (tIdx * 0.31 + (side > 0 ? 0.0 : 0.5)) % 1.0;

        // Primary wing leading arch laser spine
        for (let s = 0; s < sparSegs; s++) {
          const u0 = s / sparSegs;
          const u1 = (s + 1) / sparSegs;
          evalQuadBezier(tier.root, tier.ctrl, tier.tip, u0, tmpA, 0);
          evalQuadBezier(tier.root, tier.ctrl, tier.tip, u1, tmpB, 0);
          pushSeg(
            side * tmpA[0], tmpA[1], tmpA[2],
            side * tmpB[0], tmpB[1], tmpB[2],
            u0, u1, seed, 0.94, 4.0
          );
        }

        // Sweeping radial crescent feather-quill laser spines (synchronized 1-to-1 with Band A feathers!)
        const fCount = tier.feathers;
        for (let f = 0; f < fCount; f++) {
          const sf = 0.08 + (f / (fCount - 1)) * 0.92;
          evalQuadBezier(tier.root, tier.ctrl, tier.tip, sf, tmpA, 0);
          const fanAngle = tier.angleStart + (tier.angleEnd - tier.angleStart) * Math.pow(sf, 0.85);
          const fLen = tier.minLen + (tier.maxLen - tier.minLen) * Math.pow(sf, 0.72);
          const fSeed = (sf * 0.73 + tIdx * 0.21) % 1.0;

          let px = tmpA[0], py = tmpA[1], pz = tmpA[2];
          for (let seg = 1; seg <= 4; seg++) {
            const u = seg / 4.0;
            const angU = fanAngle + tier.curveSign * u * u;
            const nx = tmpA[0] + Math.cos(angU) * (u * fLen);
            const ny = tmpA[1] + Math.sin(angU) * (u * fLen);
            const nz = tmpA[2] - (0.22 * u + 0.14 * u * u) * fLen;
            pushSeg(
              side * px, py, pz,
              side * nx, ny, nz,
              (seg - 1) / 4.0, u, fSeed, 0.48, 4.0
            );
            px = nx; py = ny; pz = nz;
          }
        }
      }

      // Twin left & right wing halo precision rings centered at x = ±3.15
      const cup = -side * 0.19;
      const cC = Math.cos(cup), sC = Math.sin(cup);
      const hSteps = 48;
      for (const hR of [1.18, 1.58]) {
        for (let s = 0; s < hSteps; s++) {
          const a0 = (s / hSteps) * TAU;
          const a1 = ((s + 1) / hSteps) * TAU;
          const x0 = hR * Math.cos(a0), y0 = hR * Math.sin(a0);
          const x1 = hR * Math.cos(a1), y1 = hR * Math.sin(a1);
          pushSeg(
            side * 3.15 + x0 * cC, y0, -x0 * sC,
            side * 3.15 + x1 * cC, y1, -x1 * sC,
            s / hSteps, (s + 1) / hSteps, hR > 1.3 ? 0.18 : 0.68, 0.82, 4.0
          );
        }
      }
    }

    // Twin vertical orbital railgun boresight rails (y = ±1.60 .. ±5.65)
    for (const sign of [-1.0, 1.0]) {
      for (let rIdx = 0; rIdx < 4; rIdx++) {
        const ang = (rIdx * PI) * 0.5;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        pushSeg(
          0.44 * ca, sign * 1.60, 0.44 * sa,
          0.28 * ca, sign * 5.65, 0.28 * sa,
          0.0, 1.0, (rIdx * 0.25 + (sign > 0 ? 0.0 : 0.5)) % 1.0, 0.88, 4.0
        );
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    geo.setAttribute('aLineT', new THREE.Float32BufferAttribute(tArr, 1));
    geo.setAttribute('aLineSeed', new THREE.Float32BufferAttribute(seedArr, 1));
    geo.setAttribute('aLineWeight', new THREE.Float32BufferAttribute(weightArr, 1));
    geo.setAttribute('aFormTag', new THREE.Float32BufferAttribute(tagArr, 1));

    this._megaMat = this._createFilamentMaterial({
      opacity: 0.48,
      pulseSpeed: 0.48,
      pulseSharpness: 34.0,
      baseGlow: 0.18
    });

    this.megastructureLines = new THREE.LineSegments(geo, this._megaMat);
    this.megastructureLines.name = 'MegastructureFilaments';
    this.megastructureLines.frustumCulled = false;
    this.root.add(this.megastructureLines);
  }

  // Deep Space Quantum Dust (~3,000 faint distant parallax particles, r = 13..36)
  _initDeepSpaceDust(rng) {
    const positions = new Float32Array(DUST_COUNT * 3);
    const seeds = new Float32Array(DUST_COUNT * 3);

    for (let i = 0; i < DUST_COUNT; i++) {
      const u = rng() * 2.0 - 1.0;
      const sinT = Math.sqrt(Math.max(0.0, 1.0 - u * u));
      const phi = rng() * TAU;
      const r = 13.0 + Math.pow(rng(), 0.75) * 23.0;

      const p3 = i * 3;
      positions[p3] = r * sinT * Math.cos(phi);
      positions[p3 + 1] = r * u * 0.82;
      positions[p3 + 2] = r * sinT * Math.sin(phi);

      seeds[p3] = rng();
      seeds[p3 + 1] = 0.65 + rng() * 1.35;
      seeds[p3 + 2] = rng();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aDustSeed', new THREE.BufferAttribute(seeds, 3));

    const pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const viewportScale = typeof window !== 'undefined'
      ? clamp(Math.sqrt((window.innerHeight || 860) / 860), 0.62, 1.22)
      : 1.0;

    this._dustUniforms = {
      uTime: { value: 0.0 },
      uPixelRatio: { value: pixelRatio },
      uViewportScale: { value: viewportScale },
      uTreble: { value: 0.0 },
      uEmpStrength: { value: 0.0 },
      uColorPrimary: { value: this._currentColors.primary.clone() },
      uColorSecondary: { value: this._currentColors.secondary.clone() },
      uColorAccent: { value: this._currentColors.accent.clone() },
      uAlphaScale: { value: this._currentOptics.alphaScale },
      uTransparentScale: { value: this._transparentMode ? 0.32 : 1.0 }
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      uniforms: this._dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.dustGeometry = geo;
    this.dustMaterial = mat;
    this.dustPoints = new THREE.Points(geo, mat);
    this.dustPoints.name = 'DeepSpaceQuantumDust';
    this.dustPoints.frustumCulled = false;
    this.root.add(this.dustPoints);
  }

  // ZERO-COPY GPU morph buffer swap (eliminates 3.84MB CPU copy & PCIe upload hitch on morph start!)
  setMorphTargets(fromForm, toForm) {
    const fIdx = clampFormIndex(fromForm);
    const tIdx = clampFormIndex(toForm);

    if (fIdx !== this._currentFrom) {
      this.naniteGeo.setAttribute('aPosFrom', this._formAttributes[fIdx]);
      this._currentFrom = fIdx;
    }

    if (tIdx !== this._currentTo) {
      this.naniteGeo.setAttribute('aPosTo', this._formAttributes[tIdx]);
      this._currentTo = tIdx;
    }
  }

  // Smoothly crossfades target colors & 5-theme optical parameters (fadeSpeed=0.75 slow aurora, 2.6 brisk click)
  setTheme(theme, fadeSpeed = 1.6) {
    const palette = this._extractPalette(theme);
    this._targetColors.primary.copy(palette.primary);
    this._targetColors.secondary.copy(palette.secondary);
    this._targetColors.accent.copy(palette.accent);
    this._targetColors.overdrive.copy(palette.overdrive);
    this._targetOptics.glassClarity = palette.glassClarity;
    this._targetOptics.bloomScale = palette.bloomScale;
    this._targetOptics.alphaScale = palette.alphaScale;
    if (Number.isFinite(fadeSpeed) && fadeSpeed > 0.0) {
      this._themeFadeSpeed = fadeSpeed;
    }
  }

  // Transparent widget / OBS overlay mode: hides volumetric nebula dome & subtly dims distant dust
  setTransparentMode(enabled) {
    this._transparentMode = Boolean(enabled);
    if (this.nebulaMesh) {
      this.nebulaMesh.visible = !this._transparentMode;
    }
    if (this._dustUniforms) {
      this._dustUniforms.uTransparentScale.value = this._transparentMode ? 0.32 : 1.0;
    }
  }

  _syncFilamentUniforms(mat, filamentPhase, mid, treble, beatPulse, overdrive, empPulse, empStrength, w) {
    const u = mat.uniforms;
    u.uFilamentPhase.value = filamentPhase;
    u.uMid.value = mid;
    u.uTreble.value = treble;
    u.uBeatPulse.value = beatPulse;
    u.uOverdrive.value = overdrive;
    u.uEmpPulse.value = empPulse;
    u.uEmpStrength.value = empStrength;
    u.uFormWeights0.value.set(w[0], w[1], w[2], w[3]);
    u.uFormWeight4.value = w[4];
    u.uColorPrimary.value.copy(this._currentColors.primary);
    u.uColorSecondary.value.copy(this._currentColors.secondary);
    u.uColorAccent.value.copy(this._currentColors.accent);
    u.uColorOverdrive.value.copy(this._currentColors.overdrive);
    u.uGlassClarity.value = this._currentOptics.glassClarity;
    u.uAlphaScale.value = this._currentOptics.alphaScale;
  }

  update(time, dt, morphState, audioFrame, camera) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0.0, 0.1);
    const t = Number.isFinite(time) ? time : 0.0;

    // 1. Silky smooth theme color & optical crossfading (driven by _themeFadeSpeed)
    const colorLerp = 1.0 - Math.exp(-safeDt * this._themeFadeSpeed);
    this._currentColors.primary.lerp(this._targetColors.primary, colorLerp);
    this._currentColors.secondary.lerp(this._targetColors.secondary, colorLerp);
    this._currentColors.accent.lerp(this._targetColors.accent, colorLerp);
    this._currentColors.overdrive.lerp(this._targetColors.overdrive, colorLerp);
    this._currentOptics.glassClarity += (this._targetOptics.glassClarity - this._currentOptics.glassClarity) * colorLerp;
    this._currentOptics.bloomScale += (this._targetOptics.bloomScale - this._currentOptics.bloomScale) * colorLerp;
    this._currentOptics.alphaScale += (this._targetOptics.alphaScale - this._currentOptics.alphaScale) * colorLerp;

    // 2. Read MorphState & synchronize zero-copy GPU morph attributes
    const ms = morphState || {};
    const fromForm = clampFormIndex(ms.fromForm !== undefined ? ms.fromForm : this._currentFrom);
    const toForm = clampFormIndex(ms.toForm !== undefined ? ms.toForm : this._currentTo);
    if (fromForm !== this._currentFrom || toForm !== this._currentTo) {
      this.setMorphTargets(fromForm, toForm);
    }

    const easedProgress = clamp(ms.progress !== undefined ? ms.progress : 1.0, 0.0, 1.0);
    let rawProgress = clamp(
      ms.rawProgress !== undefined ? ms.rawProgress : easedProgress,
      0.0,
      1.0
    );
    if (ms.isTransitioning === false && easedProgress >= 0.999) {
      rawProgress = 1.0;
    }

    const chaos = clamp(ms.chaos || 0.0, 0.0, 1.6);
    const empPulse = clamp(ms.empPulse || 0.0, 0.0, 1.0);
    const empStrength = clamp(ms.empStrength || 0.0, 0.0, 1.5);
    const overdrive = clamp(ms.overdrive || 0.0, 0.0, 1.5);

    // 3. Per-form blend weights w[0..4]
    const w = this._formWeights;
    w[0] = 0.0; w[1] = 0.0; w[2] = 0.0; w[3] = 0.0; w[4] = 0.0;
    if (fromForm === toForm) {
      w[toForm] = 1.0;
    } else {
      w[fromForm] = 1.0 - easedProgress;
      w[toForm] = easedProgress;
    }

    // 4. Smooth AudioFrame with buttery exponential attack/release (attack 10/s, release 3.5/s)
    const af = audioFrame || {};
    const rawBass = clamp(af.bass || 0.0, 0.0, 2.0);
    const rawMid = clamp(af.mid || 0.0, 0.0, 2.0);
    const rawTreble = clamp(af.treble || 0.0, 0.0, 2.0);
    const rawEnergy = clamp(af.energy || 0.0, 0.0, 2.0);
    const rawBeat = clamp(af.beatPulse || 0.0, 0.0, 2.0);
    const rawPulseBurst = clamp(af.bassFlash || 0.0, 0.0, 1.5);
    const rawVoiceGlow = clamp(af.voiceGlow || 0.0, 0.0, 1.4);

    this._sBass = smoothAudio(this._sBass, rawBass, safeDt, 10.0, 3.5);
    this._sMid = smoothAudio(this._sMid, rawMid, safeDt, 10.0, 3.5);
    this._sTreble = smoothAudio(this._sTreble, rawTreble, safeDt, 11.0, 3.8);
    this._sEnergy = smoothAudio(this._sEnergy, rawEnergy, safeDt, 9.0, 3.2);
    this._sBeat = smoothAudio(this._sBeat, rawBeat, safeDt, 12.0, 4.0);
    this._sPulseBurst = smoothAudio(this._sPulseBurst, rawPulseBurst, safeDt, 24.0, 4.6);
    this._sVoiceGlow = smoothAudio(this._sVoiceGlow, rawVoiceGlow, safeDt, 9.5, 3.4);

    // Sync 3-slot concurrent radial audio pulses in-place (shared across points & filaments, zero GC!)
    const pulses = af.pulses;
    for (let i = 0; i < 3; i++) {
      const slot = pulses && pulses[i];
      if (slot && slot.active && slot.strength > 0.001) {
        this._pulseVecs[i].set(slot.radius, slot.strength, slot.type, slot.age);
      } else {
        this._pulseVecs[i].set(0, 0, 0, 1);
      }
    }

    const bass = this._sBass;
    const mid = this._sMid;
    const treble = this._sTreble;
    const energy = this._sEnergy;
    const beatPulse = this._sBeat;
    const pulseBurst = this._sPulseBurst;
    const voiceGlow = this._sVoiceGlow;

    // 5. Coordinate-locked alignment with MechaRig + strictly monotonic CPU-integrated phase accumulators
    const fromCfg = FORMS[fromForm];
    const toCfg = FORMS[toForm];
    const spinRate = fromCfg.spinRate + (toCfg.spinRate - fromCfg.spinRate) * easedProgress;
    const particleScale = fromCfg.particleScale + (toCfg.particleScale - fromCfg.particleScale) * easedProgress;

    const ptrNdcX = clamp(ms.pointerNdcX || 0.0, -1.2, 1.2);
    const ptrNdcY = clamp(ms.pointerNdcY || 0.0, -1.2, 1.2);
    const ptrSpeed = clamp(ms.pointerSpeed || 0.0, 0.0, 3.0);

    const tiltAlpha = 1.0 - Math.exp(-safeDt * 4.0);
    this.root.rotation.y += (ptrNdcX * 0.16 - this.root.rotation.y) * tiltAlpha;
    this.root.rotation.x += (-ptrNdcY * 0.12 - this.root.rotation.x) * tiltAlpha;

    // Strictly monotonic phase integrators (guarantees ZERO forward/backward stutter even after 24h nonstop!)
    this._discPhase += safeDt * (0.42 + mid * 0.14);
    this._rimPhase += safeDt * (0.38 + mid * 0.16);
    this._warpPhase += safeDt * (0.26 + mid * 0.14);
    this._haloPhase = (this._haloPhase + safeDt * (0.85 + mid * 0.28)) % TAU;
    this._wavePhase = (this._wavePhase + safeDt * (2.2 + mid * 1.1)) % (TAU * 256.0);
    this._filamentPhase += safeDt * (1.0 + mid * 0.30);
    this._helixAngle = (this._helixAngle + safeDt * (0.34 * spinRate + mid * 0.14 + bass * 0.08)) % TAU;
    this._nebulaPhase += safeDt * (1.0 + energy * 0.22);

    // 6. Project NDC pointer onto camera-facing origin plane -> swarm local coordinates
    const hasPtrMotion = ptrSpeed > 0.002 || Math.abs(ptrNdcX) > 0.002 || Math.abs(ptrNdcY) > 0.002;
    const targetPtrActive = hasPtrMotion ? clamp(0.38 + ptrSpeed * 1.4, 0.38, 1.0) : 0.0;
    this._pointerActive += (targetPtrActive - this._pointerActive) * (1.0 - Math.exp(-safeDt * 7.0));

    if (camera) {
      camera.getWorldDirection(this._tmpCamDir);
      this._tmpRayOrigin.copy(camera.position);
      this._tmpNdc.set(ptrNdcX, ptrNdcY, 0.5).unproject(camera);
      this._tmpRayDir.copy(this._tmpNdc).sub(this._tmpRayOrigin).normalize();

      const denom = this._tmpRayDir.dot(this._tmpCamDir);
      if (Math.abs(denom) > 0.0001) {
        const rayT = -this._tmpRayOrigin.dot(this._tmpCamDir) / denom;
        this._tmpPointerWorld.copy(this._tmpRayOrigin).addScaledVector(this._tmpRayDir, clamp(rayT, 1.0, 26.0));
      } else {
        this._tmpPointerWorld.set(ptrNdcX * 4.5, ptrNdcY * 3.5, 0.0);
      }

      this._tmpInvQuat.copy(this.root.quaternion).invert();
      this._tmpPointerWorld.sub(this.root.position).applyQuaternion(this._tmpInvQuat);
      this._tmpCamDir.applyQuaternion(this._tmpInvQuat).normalize();
    } else {
      this._tmpPointerWorld.set(ptrNdcX * 4.5, ptrNdcY * 3.5, 0.0);
      this._tmpCamDir.set(0.0, 0.0, -1.0);
    }

    // 7. Upload Nanite Swarm Uniforms (viewport-adaptive scaling for both 1440x900 & 320x320 mini-windows!)
    const pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const viewportScale = typeof window !== 'undefined'
      ? clamp(Math.sqrt((window.innerHeight || 860) / 860), 0.62, 1.22)
      : 1.0;

    const u = this._naniteUniforms;
    u.uTime.value = t;
    u.uDiscPhase.value = this._discPhase;
    u.uRimPhase.value = this._rimPhase;
    u.uWarpPhase.value = this._warpPhase;
    u.uHaloPhase.value = this._haloPhase;
    u.uWavePhase.value = this._wavePhase;
    u.uHelixAngle.value = this._helixAngle;

    u.uProgress.value = rawProgress;
    u.uChaos.value = chaos;
    u.uPixelRatio.value = pixelRatio;
    u.uViewportScale.value = viewportScale;
    u.uParticleScale.value = particleScale;

    u.uBass.value = bass;
    u.uMid.value = mid;
    u.uTreble.value = treble;
    u.uEnergy.value = energy;
    u.uBeatPulse.value = beatPulse;
    u.uPulseBurst.value = pulseBurst;
    u.uVoiceGlow.value = voiceGlow;
    u.uOverdrive.value = overdrive;
    u.uEmpPulse.value = empPulse;
    u.uEmpStrength.value = empStrength;

    u.uFormWeights0.value.set(w[0], w[1], w[2], w[3]);
    u.uFormWeight4.value = w[4];

    u.uPointer.value.copy(this._tmpPointerWorld);
    u.uCamDir.value.copy(this._tmpCamDir);
    u.uPointerSpeed.value = ptrSpeed;
    u.uPointerActive.value = this._pointerActive;

    u.uColorPrimary.value.copy(this._currentColors.primary);
    u.uColorSecondary.value.copy(this._currentColors.secondary);
    u.uColorAccent.value.copy(this._currentColors.accent);
    u.uColorOverdrive.value.copy(this._currentColors.overdrive);
    u.uGlassClarity.value = this._currentOptics.glassClarity;
    u.uBloomScale.value = this._currentOptics.bloomScale;
    u.uAlphaScale.value = this._currentOptics.alphaScale * (this.ecoMode ? 1.26 : 1.0);

    // 8. Update Secondary Precision Megastructure Filaments (using monotonic _filamentPhase)
    // 8a. Form 2 (HYPERCUBE): Real-time 4D-rotated Tesseract wireframe
    const hyperWeight = w[2];
    if (hyperWeight > 0.004) {
      this.tesseractLines.visible = true;
      this._updateTesseract4D(safeDt, bass, mid);
      this._tesseractMat.uniforms.uOpacity.value = hyperWeight * (0.64 + beatPulse * 0.20);
      this._syncFilamentUniforms(this._tesseractMat, this._filamentPhase, mid, treble, beatPulse, overdrive, empPulse, empStrength, w);
    } else {
      this.tesseractLines.visible = false;
    }

    // 8b. Form 3 (HELIX): Luminous double-helix backbone splines + 24 pulsing base-pair rungs
    const helixWeight = w[3];
    if (helixWeight > 0.004) {
      this.helixLines.visible = true;
      this.helixLines.rotation.y = this._helixAngle;
      this._helixMat.uniforms.uOpacity.value = helixWeight * (0.92 + mid * 0.28);
      this._syncFilamentUniforms(this._helixMat, this._filamentPhase, mid, treble, beatPulse, overdrive, empPulse, empStrength, w);
    } else {
      this.helixLines.visible = false;
    }

    // 8c. Forms 0 (SINGULARITY), 1 (STARGATE), 4 (SERAPHIM) precision vector filaments
    const megaWeight = w[0] + w[1] + w[4];
    if (megaWeight > 0.004) {
      this.megastructureLines.visible = true;
      this._megaMat.uniforms.uOpacity.value = 0.42 + w[1] * 0.14 + w[4] * 0.14 + beatPulse * 0.10;
      this._syncFilamentUniforms(this._megaMat, this._filamentPhase, mid, treble, beatPulse, overdrive, empPulse, empStrength, w);
    } else {
      this.megastructureLines.visible = false;
    }

    // 9. Update Deep Space Quantum Dust
    this._dustUniforms.uTime.value = t;
    this._dustUniforms.uPixelRatio.value = pixelRatio;
    this._dustUniforms.uViewportScale.value = viewportScale;
    this._dustUniforms.uTreble.value = treble;
    this._dustUniforms.uEmpStrength.value = empStrength;
    this._dustUniforms.uColorPrimary.value.copy(this._currentColors.primary);
    this._dustUniforms.uColorSecondary.value.copy(this._currentColors.secondary);
    this._dustUniforms.uColorAccent.value.copy(this._currentColors.accent);
    this._dustUniforms.uAlphaScale.value = this._currentOptics.alphaScale;
    this._dustUniforms.uTransparentScale.value = this._transparentMode ? 0.32 : 1.0;

    // 10. Update Deep-Space Volumetric Cosmic Nebula Sky-Dome
    if (this.nebulaMesh && this.nebulaMesh.visible) {
      const nu = this._nebulaUniforms;
      nu.uNebulaPhase.value = this._nebulaPhase;
      nu.uEnergy.value = energy;
      nu.uBass.value = bass;
      nu.uPulseBurst.value = pulseBurst;
      nu.uEmpStrength.value = empStrength;
      nu.uColorPrimary.value.copy(this._currentColors.primary);
      nu.uColorSecondary.value.copy(this._currentColors.secondary);
      nu.uColorAccent.value.copy(this._currentColors.accent);
      nu.uGlassClarity.value = this._currentOptics.glassClarity;
      nu.uAlphaScale.value = this._currentOptics.alphaScale;
    }
  }

  getParticleCount() {
    return this._activeParticleCount;
  }

  dispose() {
    if (this.scene && this.root.parent === this.scene) {
      this.scene.remove(this.root);
    } else if (this.root.parent) {
      this.root.parent.remove(this.root);
    }

    if (this.naniteGeo) this.naniteGeo.dispose();
    if (this.pointsMaterial) this.pointsMaterial.dispose();

    if (this.nebulaGeometry) this.nebulaGeometry.dispose();
    if (this.nebulaMaterial) this.nebulaMaterial.dispose();

    if (this.tesseractLines) {
      this.tesseractLines.geometry.dispose();
      this._tesseractMat.dispose();
    }

    if (this.helixLines) {
      this.helixLines.geometry.dispose();
      this._helixMat.dispose();
    }

    if (this.megastructureLines) {
      this.megastructureLines.geometry.dispose();
      this._megaMat.dispose();
    }

    if (this.dustGeometry) this.dustGeometry.dispose();
    if (this.dustMaterial) this.dustMaterial.dispose();

    this._formAttributes = null;
    this._formPositions = null;
    this.formations = null;
  }
}
