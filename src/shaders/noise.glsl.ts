/**
 * Shared procedural GLSL noise, Voronoi, lighting, and analytical eclipse primitives.
 * Tuned for high visual fidelity and locked 60fps performance across desktop, mobile, and WebGL2.
 */
export const GLSL_NOISE_COMMON = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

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

  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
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

float fbm(vec3 p) {
  float val = 0.0;
  float amp = 0.52;
  float freq = 1.0;
  for (int i = 0; i < 5; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.06;
    amp *= 0.49;
  }
  return val;
}

float fbm4(vec3 p) {
  float val = 0.0;
  float amp = 0.54;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.08;
    amp *= 0.48;
  }
  return val;
}

float fbm3(vec3 p) {
  float val = 0.0;
  float amp = 0.56;
  float freq = 1.0;
  for (int i = 0; i < 3; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.12;
    amp *= 0.47;
  }
  return val;
}

float ridged3(vec3 p) {
  float val = 0.0;
  float amp = 0.58;
  float freq = 1.0;
  float weight = 1.0;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(snoise(p * freq));
    n = n * n * weight;
    weight = clamp(n * 1.75, 0.0, 1.0);
    val += n * amp;
    freq *= 2.15;
    amp *= 0.48;
  }
  return val;
}

vec3 hash33(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return fract(sin(p) * 43758.5453123);
}

/**
 * 3D Voronoi returning vec2(closestDist, borderDist) for glacial cracks and crystal facets.
 */
vec2 voronoi3D(vec3 x) {
  vec3 n = floor(x);
  vec3 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int k = -1; k <= 1; k++) {
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec3 g = vec3(float(i), float(j), float(k));
        vec3 o = hash33(n + g);
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
  }
  return vec2(sqrt(d1), sqrt(d2) - sqrt(d1));
}

/**
 * Analytical soft umbra/penumbra shadow cast by a spherical occluder along directional lightDir.
 * Returns 1.0 when fully lit, 0.0 in deep umbra.
 */
float sphereShadow(vec3 fragPos, vec3 lightDir, vec3 occluderPos, float occluderRadius, float softness) {
  vec3 toOcc = occluderPos - fragPos;
  float proj = dot(toOcc, lightDir);
  if (proj <= 0.0) return 1.0;
  vec3 closest = toOcc - lightDir * proj;
  float dist = length(closest);
  float penumbra = occluderRadius * softness + proj * 0.015;
  return smoothstep(occluderRadius - penumbra, occluderRadius + penumbra, dist);
}
`;

export const PLANET_VERTEX_SHADER = /* glsl */ `
varying vec3 vNormalWorld;
varying vec3 vTangentWorld;
varying vec3 vBitangentWorld;
varying vec3 vWorldPos;
varying vec3 vLocalPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 localN = normalize(position);
  vLocalPos = localN;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  mat3 worldRot = mat3(modelMatrix);
  vNormalWorld = normalize(worldRot * normal);

  vec3 upAxis = abs(localN.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 localT = normalize(cross(upAxis, localN));
  vec3 localB = cross(localN, localT);
  vTangentWorld = normalize(worldRot * localT);
  vBitangentWorld = normalize(worldRot * localB);

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;
