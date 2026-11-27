import { GLSL_NOISE_COMMON } from './noise.glsl';

/**
 * Deep Space Procedural Nebula Sky-Sphere
 * Rich astronomical obsidian-blue, deep teal interstellar gas, and faint warm cosmic bronze dust.
 * Deliberately avoids cliché purple/magenta washes.
 */
export const NEBULA_SKY_VERTEX = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize(position);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const NEBULA_SKY_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vDir;

${GLSL_NOISE_COMMON}

void main() {
  vec3 dir = normalize(vDir);
  vec3 L = normalize(uSunDir);

  // Tilted galactic plane coordinate
  vec3 gDir = normalize(vec3(
    dir.x * 0.86 - dir.y * 0.50,
    dir.x * 0.50 + dir.y * 0.86,
    dir.z
  ));

  float galacticBand = exp(-pow(gDir.y * 3.1, 2.0));
  vec3 warp = vec3(
    fbm4(gDir * 2.1 + vec3(1.2, 0.0, -0.7)),
    fbm4(gDir * 2.1 + vec3(-2.1, 1.4, 0.9)),
    fbm4(gDir * 2.1 + vec3(0.4, -1.8, 2.2))
  );

  float cloudA = fbm(gDir * 2.6 + warp * 0.55) * 0.5 + 0.5;
  float cloudB = fbm4(gDir * 5.2 - warp * 0.35) * 0.5 + 0.5;
  float dustLane = smoothstep(0.36, 0.68, fbm4(gDir * 4.4 + vec3(0.0, uTime * 0.002, 0.0)) * 0.5 + 0.5);

  vec3 voidBase = vec3(0.011, 0.017, 0.028);
  vec3 prussianNebula = vec3(0.028, 0.072, 0.118);
  vec3 tealFilament = vec3(0.045, 0.125, 0.155);
  vec3 bronzeDust = vec3(0.165, 0.108, 0.062);

  vec3 col = voidBase;
  col += prussianNebula * galacticBand * smoothstep(0.28, 0.82, cloudA) * 0.95;
  col += tealFilament * galacticBand * smoothstep(0.46, 0.88, cloudB) * 0.62;
  col += bronzeDust * galacticBand * smoothstep(0.54, 0.90, cloudA * cloudB * 1.4) * 0.68;

  // Dark absorbing interstellar dust lane slicing across the galactic plane
  float darkCore = exp(-pow(gDir.y * 9.5, 2.0)) * dustLane;
  col *= (1.0 - darkCore * 0.52);

  // Subtle scattered sunlight glow around distant Solis-IX
  float sunCos = max(dot(dir, L), 0.0);
  col += vec3(0.42, 0.32, 0.20) * pow(sunCos, 16.0) * 0.32;
  col += vec3(0.95, 0.82, 0.60) * pow(sunCos, 180.0) * 0.85;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Multi-Layer Camera-Reactive Procedural Starfield
 * Supports realistic stellar spectral tints, subtle twinkle, and parallax camera-velocity shimmer.
 */
export const STARFIELD_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;
uniform float uCamSpeed;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float twinkle = 0.78 + 0.22 * sin(uTime * (0.9 + fract(aPhase) * 1.6) + aPhase * 6.2831);
  float motionBoost = 1.0 + clamp(uCamSpeed * 0.35, 0.0, 0.55);
  vAlpha = twinkle * (0.72 + 0.28 * fract(aPhase * 3.17));

  gl_PointSize = clamp(aSize * uPixelRatio * motionBoost * (260.0 / max(-mvPosition.z, 18.0)), 1.35, 8.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const STARFIELD_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - vec2(0.5);
  float d = length(uv) * 2.0;
  if (d > 1.0) discard;

  // Crisp pinpoint star core with delicate optical Airy-disk halo
  float core = exp(-d * d * 11.5);
  float halo = exp(-d * 3.0) * 0.45;
  float intensity = core + halo;

  gl_FragColor = vec4(vColor * intensity * 1.75, clamp(intensity * vAlpha * 1.15, 0.0, 1.0));
}
`;

/**
 * Distant Primary Star Beacon (Solis-IX) Corona & Subtle Optical Diffraction Spikes
 */
export const SUN_CORONA_VERTEX = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SUN_CORONA_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;

  float angle = atan(p.y, p.x);

  // Hot white-gold stellar disc + soft atmospheric corona
  float core = smoothstep(0.11, 0.02, r);
  float innerGlow = exp(-r * 6.2) * 0.95;
  float outerGlow = exp(-r * 2.5) * 0.28;

  // Subtle 4-point astronomical telescope diffraction rays (rotated 14 deg)
  float ca = cos(0.24);
  float sa = sin(0.24);
  vec2 rp = mat2(ca, -sa, sa, ca) * p;
  float spikeH = exp(-abs(rp.y) * 58.0) * exp(-abs(rp.x) * 3.0) * 0.45;
  float spikeV = exp(-abs(rp.x) * 58.0) * exp(-abs(rp.y) * 3.0) * 0.45;

  // Gentle slow coronal rays shimmer
  float rays = (0.85 + 0.15 * sin(angle * 8.0 + uTime * 0.45)) * exp(-r * 4.4) * 0.16;

  vec3 warmCore = vec3(1.45, 1.32, 1.12);
  vec3 goldHalo = vec3(0.98, 0.76, 0.46);
  vec3 col = warmCore * (core + innerGlow * 0.65)
           + goldHalo * (outerGlow + spikeH + spikeV + rays);

  float alpha = clamp(core + innerGlow + outerGlow + spikeH + spikeV + rays, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;
