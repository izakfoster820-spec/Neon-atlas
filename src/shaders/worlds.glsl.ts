import { GLSL_NOISE_COMMON } from './noise.glsl';

const LUNAR_ECLIPSE_FN = /* glsl */ `
float aureliaEclipse(vec3 worldPos, vec3 sunDir) {
  return sphereShadow(worldPos, sunDir, vec3(0.0), 4.98, 0.065);
}
`;

/**
 * 02. THALASSA — Glacial Ocean Moon with Voronoi Cryo-Fractures
 */
export const THALASSA_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}
${LUNAR_ECLIPSE_FN}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec3 warp = vec3(snoise(p * 2.4), snoise(p * 2.4 + 4.1), snoise(p * 2.4 - 2.9)) * 0.22;
  vec2 v1 = voronoi3D((p + warp) * 4.6);
  float fineRift = smoothstep(0.76, 0.94, 1.0 - abs(snoise((p + warp * 0.5) * 10.5)));

  float crackMajor = 1.0 - smoothstep(0.015, 0.09, v1.y);
  float iceVar = fbm3(p * 4.8) * 0.5 + 0.5;

  vec3 freshIce = vec3(0.80, 0.90, 0.96);
  vec3 slateIce = vec3(0.42, 0.58, 0.70);
  vec3 trenchCol = vec3(0.10, 0.38, 0.48);
  vec3 albedo = mix(slateIce, freshIce, smoothstep(0.24, 0.78, iceVar));
  albedo = mix(albedo, trenchCol, clamp(crackMajor * 0.82 + fineRift * 0.42, 0.0, 1.0));

  float eclipse = aureliaEclipse(vWorldPos, L);
  float ndotl = dot(N, L);
  float diffuse = smoothstep(-0.10, 0.92, ndotl) * eclipse;

  vec3 H = normalize(L + V);
  float iceSpec = pow(max(dot(N, H), 0.0), 42.0) * (1.0 - crackMajor * 0.7) * smoothstep(0.0, 0.3, ndotl) * eclipse;

  float pulse = 0.85 + 0.15 * sin(uTime * 1.1 + v1.x * 6.0);
  vec3 cryoGlow = vec3(0.24, 0.80, 0.88) * crackMajor * (0.30 + 0.48 * smoothstep(0.2, -0.3, ndotl)) * pulse;

  float inUmbra = (1.0 - eclipse) * smoothstep(-0.1, 0.5, ndotl);
  vec3 bloodTint = vec3(0.44, 0.11, 0.05) * inUmbra * 0.78;

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
  vec3 rim = vec3(0.46, 0.84, 0.96) * fresnel * (0.22 + 0.56 * diffuse);

  vec3 col = albedo * (0.055 + diffuse * vec3(1.04, 1.01, 0.96))
           + vec3(0.92, 0.98, 1.0) * iceSpec * 0.65
           + cryoGlow
           + bloodTint
           + rim;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * 03. VULCANIS — Tidally Heated Pyroclastic Forge
 */
export const VULCANIS_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}
${LUNAR_ECLIPSE_FN}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec3 flow = vec3(
    snoise(p * 2.2 + vec3(uTime * 0.025, 0.0, 0.0)),
    snoise(p * 2.2 + vec3(2.4, -uTime * 0.02, 1.2)),
    snoise(p * 2.2 + vec3(-1.8, 3.1, uTime * 0.02))
  );

  float ridges = ridged3(p * 3.8 + flow * 0.45);
  float crustTex = fbm3(p * 6.2);

  float lavaHeat = smoothstep(0.56, 0.86, ridges);
  float caldera = smoothstep(0.68, 0.92, snoise(p * 2.6 - flow * 0.3) * 0.5 + 0.5);
  float molten = clamp(lavaHeat + caldera * 0.52, 0.0, 1.0);

  vec3 darkBasalt = vec3(0.08, 0.075, 0.075);
  vec3 ashRock = vec3(0.24, 0.19, 0.16);
  vec3 sulfurDust = vec3(0.46, 0.35, 0.18);
  vec3 rockCol = mix(darkBasalt, ashRock, smoothstep(-0.35, 0.45, crustTex));
  rockCol = mix(rockCol, sulfurDust, smoothstep(0.32, 0.68, crustTex) * 0.45);

  float pulse = 0.88 + 0.12 * sin(uTime * 1.9 + ridges * 12.0);
  vec3 emberRed = vec3(0.75, 0.13, 0.02);
  vec3 magmaOrange = vec3(1.22, 0.46, 0.06);
  vec3 whiteHot = vec3(1.58, 1.20, 0.60);
  vec3 lavaCol = mix(emberRed, magmaOrange, smoothstep(0.12, 0.58, molten));
  lavaCol = mix(lavaCol, whiteHot, smoothstep(0.62, 0.95, molten));
  lavaCol *= molten * pulse;

  float eclipse = aureliaEclipse(vWorldPos, L);
  float ndotl = dot(N, L);
  float diffuse = smoothstep(-0.10, 0.95, ndotl) * eclipse;

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 ashHaze = vec3(0.80, 0.36, 0.15) * fresnel * (0.30 + 0.42 * diffuse);

  vec3 col = rockCol * (0.06 + diffuse * vec3(1.06, 0.97, 0.88)) * (1.0 - molten * 0.75)
           + lavaCol
           + ashHaze;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * 04. ZEPHYRA — Banded Cerulean Gas Sovereign with Anticyclonic Great Storm Vortex
 */
export const ZEPHYRA_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}
${LUNAR_ECLIPSE_FN}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float lat = p.y;
  float lon = atan(p.z, p.x);

  float shear = fbm3(vec3(p.x * 2.4 + uTime * 0.02, p.y * 7.5, p.z * 2.4)) * 0.12;
  float fineEddy = snoise(vec3(p.x * 6.5 - uTime * 0.04, p.y * 16.0, p.z * 6.5)) * 0.035;
  float bandCoord = lat + shear + fineEddy;

  float b1 = sin(bandCoord * 16.5) * 0.5 + 0.5;
  float b2 = sin(bandCoord * 34.0 + 1.2) * 0.5 + 0.5;
  float b3 = fbm3(vec3(p.x * 3.8, bandCoord * 11.0, p.z * 3.8)) * 0.5 + 0.5;

  vec3 deepIndigo = vec3(0.08, 0.18, 0.28);
  vec3 slateTeal = vec3(0.22, 0.45, 0.55);
  vec3 ivoryMist = vec3(0.77, 0.84, 0.87);
  vec3 copperBand = vec3(0.66, 0.49, 0.34);

  vec3 albedo = mix(deepIndigo, slateTeal, b1);
  albedo = mix(albedo, ivoryMist, smoothstep(0.42, 0.84, b2 * b3));
  albedo = mix(albedo, copperBand, smoothstep(0.64, 0.90, sin(bandCoord * 11.0 - 0.8) * 0.5 + 0.5) * 0.58);
  albedo = mix(albedo, vec3(0.09, 0.17, 0.24), smoothstep(0.68, 0.96, abs(lat)));

  // Anticyclonic Great Storm Vortex
  vec2 stormDelta = vec2(atan(sin(lon - 0.6), cos(lon - 0.6)) * 0.55, (lat + 0.22) * 1.45);
  float stormDist = length(stormDelta);
  if (stormDist < 0.30) {
    float swirlAngle = (0.30 - stormDist) * 16.0 - uTime * 0.35;
    float sCos = cos(swirlAngle);
    float sSin = sin(swirlAngle);
    vec2 sp = mat2(sCos, -sSin, sSin, sCos) * stormDelta;
    float vortexTex = snoise(vec3(sp * 14.0, 1.5)) * 0.5 + 0.5;
    float stormMask = smoothstep(0.30, 0.06, stormDist);
    vec3 stormCol = mix(vec3(0.84, 0.64, 0.44), vec3(0.94, 0.91, 0.85), vortexTex);
    albedo = mix(albedo, stormCol, stormMask * 0.88);
  }

  float eclipse = aureliaEclipse(vWorldPos, L);
  float ndotl = dot(N, L);
  float diffuse = smoothstep(-0.14, 0.92, ndotl) * eclipse;

  float terminator = exp(-pow((ndotl - 0.02) * 5.2, 2.0)) * eclipse;
  float inUmbra = (1.0 - eclipse) * smoothstep(-0.1, 0.5, ndotl);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  vec3 limbGlow = vec3(0.50, 0.78, 0.90) * fresnel * (0.20 + 0.68 * diffuse);

  vec3 col = albedo * (0.055 + diffuse * vec3(1.04, 1.0, 0.95))
           + vec3(0.86, 0.54, 0.30) * terminator * 0.18
           + vec3(0.36, 0.11, 0.06) * inUmbra * 0.65
           + limbGlow;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * 05. SYLVARIS — Bioluminescent Emerald Archipelago World
 */
export const SYLVARIS_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}
${LUNAR_ECLIPSE_FN}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float h = fbm4(p * 2.35) + ridged3(p * 4.2) * 0.22 - 0.10;
  float landMask = smoothstep(0.02, 0.08, h);

  vec3 ocean = mix(vec3(0.03, 0.13, 0.18), vec3(0.08, 0.33, 0.36), smoothstep(-0.26, 0.03, h));
  vec3 canopy = mix(vec3(0.11, 0.34, 0.24), vec3(0.25, 0.54, 0.37), smoothstep(0.05, 0.36, h));
  vec3 mistPeak = vec3(0.68, 0.74, 0.66);
  vec3 land = mix(canopy, mistPeak, smoothstep(0.32, 0.54, h));

  float cloudAngle = uTime * 0.022;
  vec3 cp = p;
  cp.xz = mat2(cos(cloudAngle), -sin(cloudAngle), sin(cloudAngle), cos(cloudAngle)) * cp.xz;
  float clouds = smoothstep(0.16, 0.62, fbm3(cp * 3.1 + vec3(0.0, 1.2, 0.0)));

  vec3 albedo = mix(ocean, land, landMask);
  albedo = mix(albedo, vec3(0.92, 0.90, 0.80), clouds * 0.58);

  float eclipse = aureliaEclipse(vWorldPos, L);
  float ndotl = dot(N, L);
  float diffuse = smoothstep(-0.10, 0.92, ndotl) * eclipse;

  float nightMask = smoothstep(0.08, -0.24, ndotl);
  float bioPattern = smoothstep(0.45, 0.85, snoise(p * 9.5) * 0.5 + 0.5) * landMask;
  float bioPulse = 0.82 + 0.18 * sin(uTime * 1.4 + p.x * 8.0 + p.z * 6.0);
  vec3 bioGlow = mix(vec3(0.20, 0.88, 0.72), vec3(0.88, 0.76, 0.34), smoothstep(0.2, 0.5, h))
               * bioPattern * (1.0 - clouds * 0.7) * nightMask * bioPulse * 0.65;

  float inUmbra = (1.0 - eclipse) * smoothstep(-0.1, 0.5, ndotl);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
  vec3 rim = vec3(0.44, 0.82, 0.66) * fresnel * (0.20 + 0.65 * diffuse);

  vec3 col = albedo * (0.055 + diffuse * vec3(1.05, 1.0, 0.90))
           + bioGlow
           + vec3(0.40, 0.12, 0.06) * inUmbra * 0.65
           + rim;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * 06. OBSIDIA — Faceted Crystalline Mineral Nomad
 */
export const OBSIDIA_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}
${LUNAR_ECLIPSE_FN}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  vec2 vCell = voronoi3D(p * 5.2);
  float vein = 1.0 - smoothstep(0.015, 0.075, vCell.y);
  float micro = fbm3(p * 8.0) * 0.5 + 0.5;

  vec3 facetShift = hash33(floor(p * 5.2 + 0.5)) - 0.5;
  vec3 Nfacet = normalize(N + facetShift * 0.22);

  vec3 obsidian = vec3(0.11, 0.13, 0.17);
  vec3 quartz = vec3(0.46, 0.52, 0.58);
  vec3 goldSeam = vec3(0.86, 0.72, 0.44);

  vec3 albedo = mix(obsidian, quartz, smoothstep(0.28, 0.80, vCell.x * 0.7 + micro * 0.4));
  albedo = mix(albedo, goldSeam, vein * 0.72);

  float eclipse = aureliaEclipse(vWorldPos, L);
  float ndotl = dot(Nfacet, L);
  float diffuse = smoothstep(-0.12, 0.92, ndotl) * eclipse;

  vec3 H = normalize(L + V);
  float spec = pow(max(dot(Nfacet, H), 0.0), 58.0) * (0.45 + 0.95 * vein) * smoothstep(-0.05, 0.25, ndotl) * eclipse;

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
  vec3 rim = vec3(0.76, 0.84, 0.92) * fresnel * (0.20 + 0.55 * diffuse);

  vec3 col = albedo * (0.065 + diffuse * vec3(1.06, 1.02, 0.96))
           + vec3(1.0, 0.92, 0.76) * spec
           + goldSeam * vein * 0.08 * (0.8 + 0.2 * sin(uTime * 1.4))
           + rim;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Obsidia Anti-Solar Ionized Comet Tail Shader
 */
export const ION_TAIL_VERTEX = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec3 pos = position;
  float flutter = sin(uv.y * 7.5 - uTime * 2.2) * 0.28 * uv.y * uv.y;
  pos.x += flutter;
  pos.z += cos(uv.y * 5.2 - uTime * 1.6) * 0.22 * uv.y * uv.y;
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const ION_TAIL_FRAGMENT = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

${GLSL_NOISE_COMMON}

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float lengthFade = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.75);
  float edgeSoft = pow(abs(dot(N, V)), 0.85);
  float streaks = snoise(vec3(vUv.x * 10.0, vUv.y * 3.5 - uTime * 0.85, 0.5)) * 0.5 + 0.5;

  vec3 nearCol = vec3(0.84, 0.90, 0.96);
  vec3 farCol = vec3(0.42, 0.72, 0.88);
  vec3 col = mix(nearCol, farCol, vUv.y);

  float alpha = lengthFade * edgeSoft * (0.45 + 0.55 * streaks) * 0.36;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * alpha * 1.35, alpha);
}
`;

/**
 * 07. VESPERS-0 (Hidden Easter Egg Anomaly) — Obsidian Harmonic Relic Core
 */
export const VESPERS_CORE_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
uniform float uDiscovered;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float contourA = abs(sin((p.y * 14.0 + p.x * 6.0) + uTime * 0.6));
  float contourB = abs(sin((p.z * 14.0 - p.y * 6.0) - uTime * 0.45));
  float lineMask = smoothstep(0.95, 0.996, max(contourA, contourB));

  float ndotl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 80.0);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  vec3 obsidian = vec3(0.035, 0.042, 0.058);
  vec3 brass = vec3(0.96, 0.78, 0.42);

  float energy = mix(0.48, 1.32, uDiscovered);
  vec3 col = obsidian * (0.35 + ndotl * 0.7)
           + vec3(0.92, 0.84, 0.68) * spec * 0.8
           + brass * lineMask * energy
           + brass * fresnel * 0.70 * energy;

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Vespers-0 Analytical Gravitational Lensing / Einstein Ring Halo
 */
export const VESPERS_LENSING_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uDiscovered;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float rim = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
  float einsteinRing = exp(-pow((rim - 0.86) * 16.0, 2.0));
  float halo = pow(rim, 4.2) * 0.45;
  float shimmer = 0.82 + 0.18 * sin(uTime * 2.1 + vWorldPos.y * 4.0);

  vec3 gold = vec3(0.92, 0.76, 0.46);
  vec3 pale = vec3(0.84, 0.90, 0.96);
  vec3 col = mix(gold, pale, einsteinRing * 0.55);

  float boost = mix(0.55, 1.18, uDiscovered);
  float alpha = clamp((einsteinRing * 0.88 + halo) * shimmer * boost, 0.0, 0.92);
  gl_FragColor = vec4(col * alpha * 1.4, alpha);
}
`;
