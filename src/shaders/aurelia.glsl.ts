import { GLSL_NOISE_COMMON } from './noise.glsl';

/**
 * ATLAS PRIME (Aurelia) — Hero central super-terrestrial world
 * Optimized for 60fps real-time rendering while preserving satellite-grade terrain relief,
 * bathymetric oceans, specular wave glints, nocturnal veins, twilight scattering, and real eclipses.
 */
export const AURELIA_SURFACE_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
uniform vec4 uOccluders[5];

varying vec3 vNormalWorld;
varying vec3 vTangentWorld;
varying vec3 vBitangentWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec2 vUv;

${GLSL_NOISE_COMMON}

float fastRelief(vec3 p) {
  return snoise(p * 3.8) * 0.65 + (1.0 - abs(snoise(p * 7.6))) * 0.35;
}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Single-pass domain-warped continental & alpine elevation
  vec3 warp = vec3(
    snoise(p * 1.45 + vec3(2.1, -1.3, 0.7)),
    snoise(p * 1.45 + vec3(-3.4, 2.8, 1.9)),
    snoise(p * 1.45 + vec3(0.5, -2.7, -1.4))
  );
  vec3 pw = p * 1.65 + warp * 0.42;
  float base = fbm4(pw);
  float ridges = ridged3(p * 3.35 + warp * 0.24);
  float h0 = base * 0.78 + ridges * 0.36 - 0.14;

  float landMask = smoothstep(0.015, 0.048, h0);
  float lat = abs(p.y);
  float moisture = snoise(p * 2.6 + vec3(5.2, -2.1, 3.3)) * 0.5 + 0.5;
  float iceLat = smoothstep(0.73 - h0 * 0.14, 0.87 - h0 * 0.10, lat + snoise(p * 4.5) * 0.055);

  // Fast tangent-space micro-relief normal perturbation
  vec3 upAxis = abs(p.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 Tlocal = normalize(cross(upAxis, p));
  vec3 Blocal = cross(p, Tlocal);
  float eps = 0.016;
  float r0 = fastRelief(p);
  float rx = fastRelief(normalize(p + Tlocal * eps));
  float ry = fastRelief(normalize(p + Blocal * eps));

  vec3 NworldT = normalize(vTangentWorld);
  vec3 NworldB = normalize(vBitangentWorld);
  float reliefScale = mix(0.14, 1.45, landMask);
  float waveRipple = snoise(p * 24.0 + vec3(uTime * 0.16, -uTime * 0.12, 0.0)) * (1.0 - landMask) * 0.022;
  vec3 Nbump = normalize(N - (NworldT * ((rx - r0) * reliefScale + waveRipple) + NworldB * ((ry - r0) * reliefScale - waveRipple)));

  // Ocean bathymetry palette
  float depth = clamp(-h0 * 2.4, 0.0, 1.0);
  vec3 deepOcean = vec3(0.018, 0.072, 0.145);
  vec3 midOcean = vec3(0.045, 0.20, 0.32);
  vec3 shelfOcean = vec3(0.11, 0.40, 0.47);
  vec3 oceanCol = mix(shelfOcean, midOcean, smoothstep(0.0, 0.24, depth));
  oceanCol = mix(oceanCol, deepOcean, smoothstep(0.22, 0.82, depth));

  // Natural satellite biome palette
  vec3 coastalSand = vec3(0.59, 0.52, 0.39);
  vec3 verdantLow = vec3(0.13, 0.28, 0.24);
  vec3 borealMid = vec3(0.19, 0.32, 0.25);
  vec3 aridPlateau = vec3(0.47, 0.39, 0.29);
  vec3 alpineRock = vec3(0.34, 0.37, 0.40);
  vec3 alpineSnow = vec3(0.85, 0.90, 0.94);

  vec3 landCol = mix(aridPlateau, verdantLow, smoothstep(0.26, 0.68, moisture));
  landCol = mix(coastalSand, landCol, smoothstep(0.03, 0.10, h0));
  landCol = mix(landCol, borealMid, smoothstep(0.12, 0.26, h0) * 0.65);
  landCol = mix(landCol, alpineRock, smoothstep(0.25, 0.42, h0));
  landCol = mix(landCol, alpineSnow, smoothstep(0.39, 0.55, h0));

  vec3 albedo = mix(oceanCol, landCol, landMask);
  albedo = mix(albedo, vec3(0.84, 0.90, 0.95), iceLat * 0.92);

  // Subtle projected shadow from swirling cloud deck
  float cAngle = uTime * 0.016;
  mat2 cRot = mat2(cos(cAngle), -sin(cAngle), sin(cAngle), cos(cAngle));
  vec3 cloudSample = p;
  cloudSample.xz = cRot * cloudSample.xz;
  float cloudDensity = smoothstep(0.18, 0.64, fbm3(cloudSample * 2.5));
  float cloudShadow = 1.0 - cloudDensity * 0.24;

  // Analytical real-time eclipse shadows from orbiting moons
  float eclipse = 1.0;
  for (int i = 0; i < 5; i++) {
    if (uOccluders[i].w > 0.01) {
      eclipse *= sphereShadow(vWorldPos, L, uOccluders[i].xyz, uOccluders[i].w, 0.12);
    }
  }

  // Lighting: diffuse, twilight scattering, and ocean specular glint
  float ndotlRaw = dot(N, L);
  float ndotlBump = dot(Nbump, L);
  float diffuse = smoothstep(-0.08, 0.94, ndotlBump) * max(smoothstep(-0.14, 0.18, ndotlRaw), 0.0);

  // Ocean sun specular glint
  vec3 H = normalize(L + V);
  float specMask = (1.0 - landMask) * (1.0 - iceLat) * (1.0 - cloudDensity * 0.65);
  float specPow = pow(max(dot(Nbump, H), 0.0), 44.0) * 0.88 + pow(max(dot(Nbump, H), 0.0), 132.0) * 0.62;
  vec3 specular = vec3(1.0, 0.93, 0.80) * specPow * specMask * smoothstep(0.0, 0.25, ndotlRaw);

  // Warm atmospheric twilight scattering band along terminator
  float terminatorBand = exp(-pow((ndotlRaw - 0.03) * 6.2, 2.0)) * eclipse;
  vec3 twilightTint = vec3(0.92, 0.45, 0.19) * terminatorBand * 0.34;

  // Ambient deep-space fill so night hemisphere remains sculptural
  vec3 nightAmbient = albedo * vec3(0.052, 0.078, 0.12);

  // Night-hemisphere coastal constellations & tectonic geothermal veins
  float nightMask = smoothstep(0.06, -0.22, ndotlRaw);
  float coastalBelt = smoothstep(0.02, 0.09, h0) * (1.0 - smoothstep(0.15, 0.31, h0)) * (1.0 - iceLat);
  float cityNet = 1.0 - abs(snoise(p * 14.0));
  float cityClusters = smoothstep(0.84, 0.96, cityNet) * smoothstep(0.28, 0.72, moisture);
  vec3 nightGlow = vec3(0.96, 0.70, 0.34) * cityClusters * coastalBelt * nightMask * 0.95;
  float riftVeins = smoothstep(0.76, 0.92, ridges) * landMask * (1.0 - iceLat) * nightMask;
  nightGlow += vec3(0.38, 0.78, 0.86) * riftVeins * 0.30;

  // Fresnel atmospheric veil hugging the planet limb
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
  float sunLimb = smoothstep(-0.25, 0.55, ndotlRaw);
  vec3 atmoRim = mix(vec3(0.15, 0.34, 0.58), vec3(0.44, 0.80, 0.98), sunLimb) * fresnel * (0.28 + 0.78 * sunLimb * eclipse);
  atmoRim += vec3(0.92, 0.48, 0.22) * fresnel * terminatorBand * 0.65;

  vec3 sunColor = vec3(1.12, 1.04, 0.95);
  vec3 litSurface = albedo * sunColor * diffuse * cloudShadow * eclipse;
  litSurface += specular * cloudShadow * eclipse;

  // Subtle reddish-amber penumbra tint during solar eclipse
  float eclipseEdge = (1.0 - eclipse) * smoothstep(-0.02, 0.25, ndotlRaw);
  vec3 color = nightAmbient + litSurface + twilightTint + nightGlow + atmoRim;
  color = mix(color, color * vec3(0.75, 0.48, 0.38), eclipseEdge * 0.42);

  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Swirling translucent atmospheric cloud shell for Aurelia
 */
export const AURELIA_CLOUDS_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
uniform vec4 uOccluders[5];

varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}

void main() {
  vec3 p = normalize(vLocalPos);
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float twist = p.y * 0.62 + uTime * 0.012;
  vec3 q = p;
  float ct = cos(twist * 0.24);
  float st = sin(twist * 0.24);
  q.xz = mat2(ct, -st, st, ct) * q.xz;

  vec3 warp = vec3(
    snoise(q * 2.0 + vec3(uTime * 0.012, 0.0, 0.0)),
    snoise(q * 2.0 + vec3(3.1, -uTime * 0.008, 1.7)),
    snoise(q * 2.0 + vec3(-2.4, 1.3, uTime * 0.01))
  );

  float c = fbm4(q * 2.55 + warp * 0.52);
  float alpha = smoothstep(0.16, 0.64, c);
  if (alpha < 0.01) discard;

  float eclipse = 1.0;
  for (int i = 0; i < 5; i++) {
    if (uOccluders[i].w > 0.01) {
      eclipse *= sphereShadow(vWorldPos, L, uOccluders[i].xyz, uOccluders[i].w, 0.14);
    }
  }

  float ndotl = dot(N, L);
  float lit = smoothstep(-0.14, 0.72, ndotl) * eclipse;
  float terminator = exp(-pow((ndotl - 0.02) * 5.8, 2.0)) * eclipse;

  vec3 dayCloud = vec3(0.95, 0.97, 1.0);
  vec3 sunsetCloud = vec3(0.96, 0.54, 0.28);
  vec3 nightCloud = vec3(0.05, 0.08, 0.13);

  vec3 col = mix(nightCloud, dayCloud, lit);
  col = mix(col, sunsetCloud, terminator * 0.55);

  float edgeFade = smoothstep(0.0, 0.28, max(dot(N, V), 0.0));
  gl_FragColor = vec4(col, alpha * 0.56 * edgeFade);
}
`;

/**
 * Analytical Atmospheric Scattering Halo (Back-side Fresnel rim shell)
 */
export const ATMOSPHERE_VERTEX = /* glsl */ `
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const ATMOSPHERE_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uDayColor;
uniform vec3 uTwilightColor;
uniform float uIntensity;

varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalWorld);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float viewDot = clamp(dot(-N, V), 0.0, 1.0);
  // Smooth optical outer horizon fade so atmosphere dissolves seamlessly into deep space
  float outerFade = smoothstep(0.0, 0.36, viewDot);
  float innerFalloff = pow(1.0 - viewDot, 3.5);
  float rim = outerFade * innerFalloff * 2.55;

  float sunAlign = dot(N, L);
  float dayFactor = smoothstep(-0.32, 0.58, sunAlign);
  float twilightFactor = exp(-pow((sunAlign + 0.02) * 4.2, 2.0));

  vec3 col = mix(uDayColor * 0.28, uDayColor, dayFactor);
  col = mix(col, uTwilightColor, twilightFactor * 0.55);

  float alpha = rim * uIntensity * (0.20 + 0.88 * dayFactor + 0.26 * twilightFactor);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

/**
 * Polar Magnetospheric Aurora Curtains
 */
export const AURORA_VERTEX = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalWorld;

void main() {
  vUv = uv;
  vec3 displaced = position;
  float wave = sin(uv.x * 18.8495 + uTime * 0.85) * 0.09 + cos(uv.x * 31.4159 - uTime * 0.6) * 0.05;
  displaced.xz += normalize(displaced.xz + vec2(0.0001)) * wave * uv.y;
  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const AURORA_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vNormalWorld;

${GLSL_NOISE_COMMON}

void main() {
  float theta = vUv.x * 6.2831853;
  vec3 sampleP = vec3(cos(theta) * 2.2, sin(theta) * 2.2, uTime * 0.16);
  float curtains = snoise(sampleP * 2.4) * 0.5 + 0.5;
  float fineRays = snoise(vec3(cos(theta) * 10.0, sin(theta) * 10.0, uTime * 0.35)) * 0.5 + 0.5;

  float vert = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.85);
  float intensity = curtains * (0.45 + 0.55 * fineRays) * vert;

  vec3 radial = normalize(vWorldPos);
  float nightBoost = mix(1.0, 0.32, smoothstep(-0.22, 0.38, dot(radial, normalize(uSunDir))));

  vec3 lowCol = vec3(0.18, 0.92, 0.72);
  vec3 highCol = vec3(0.32, 0.72, 0.94);
  vec3 col = mix(lowCol, highCol, smoothstep(0.18, 0.85, vUv.y));

  float alpha = intensity * nightBoost * 0.56;
  if (alpha < 0.005) discard;
  gl_FragColor = vec4(col * alpha * 1.5, alpha);
}
`;

/**
 * Procedural Planetary Ring System with Resonant Gaps, Ice Shimmer, and Real Planet Shadow
 */
export const PLANETARY_RING_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const PLANETARY_RING_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uPlanetPos;
uniform float uPlanetRadius;
uniform float uInnerRadius;
uniform float uOuterRadius;
uniform vec3 uColorInner;
uniform vec3 uColorOuter;
uniform float uOpacity;
uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vLocalPos;

${GLSL_NOISE_COMMON}

void main() {
  float r = length(vLocalPos.xy);
  float t = clamp((r - uInnerRadius) / max(uOuterRadius - uInnerRadius, 0.001), 0.0, 1.0);

  float edgeMask = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.91, 1.0, t));
  if (edgeMask <= 0.001) discard;

  float band1 = sin(t * 95.0) * 0.5 + 0.5;
  float band2 = sin(t * 240.0 + 1.4) * 0.5 + 0.5;
  float band3 = snoise(vec3(t * 28.0, 1.3, 0.0)) * 0.5 + 0.5;

  float density = (0.38 + 0.34 * band1 + 0.16 * band2 + 0.25 * band3);

  // Prominent Cassini-style resonance gap + outer Encke division
  float cassiniGap = 1.0 - exp(-pow((t - 0.56) * 26.0, 2.0)) * 0.92;
  float enckeGap = 1.0 - exp(-pow((t - 0.83) * 52.0, 2.0)) * 0.78;
  float crepeThin = smoothstep(0.04, 0.22, t) * 0.75 + 0.25;

  density *= cassiniGap * enckeGap * crepeThin;

  float angle = atan(vLocalPos.y, vLocalPos.x);
  float glint = pow(max(0.0, snoise(vec3(cos(angle) * 26.0, sin(angle) * 26.0, t * 44.0 + uTime * 0.08))), 4.0);

  // Analytical curved shadow cast by the host planet across its ring plane
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float planetShadow = sphereShadow(vWorldPos, L, uPlanetPos, uPlanetRadius * 0.995, 0.035);

  float forwardScatter = pow(max(dot(-V, L), 0.0), 4.0) * 0.42;

  vec3 baseCol = mix(uColorInner, uColorOuter, t);
  baseCol += vec3(0.18, 0.22, 0.26) * band2 * 0.32;
  baseCol += vec3(0.95, 0.88, 0.75) * glint * 0.55;

  vec3 finalCol = baseCol * (0.055 + (0.96 + forwardScatter) * planetShadow);
  float alpha = clamp(density * edgeMask * uOpacity, 0.0, 0.88);
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(finalCol, alpha);
}
`;
