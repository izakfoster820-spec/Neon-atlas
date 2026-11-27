/**
 * Subtle Cinema Grading Final Pass:
 * - Optical edge vignette (grounds dark space composition)
 * - Ultra-fine animated film grain (eliminates 8-bit dark gradient banding)
 * - Barely-perceptible optical edge chromatic precision
 * - Soft ACES filmic highlight rolloff
 */
export const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.018 },
    uResonancePulse: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uResonancePulse;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 acesFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Extremely subtle optical edge dispersion (only near corners)
      float ca = dist * dist * (0.0014 + uResonancePulse * 0.004);
      vec2 offset = centered * ca;

      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Harmonic anomaly discovery golden shimmer wave
      if (uResonancePulse > 0.001) {
        float ring = exp(-pow((dist - (1.0 - uResonancePulse) * 0.9) * 14.0, 2.0));
        col += vec3(0.88, 0.72, 0.42) * ring * uResonancePulse * 0.25;
      }

      // Filmic tone curve
      col = acesFilm(col * 1.06);

      // Optical lens vignette
      float vig = 1.0 - smoothstep(0.32, 0.98, dist) * uVignette;
      col *= vig;

      // Micro film grain (prevents dark space banding)
      float grain = (rand(vUv + fract(uTime * 0.37)) - 0.5) * uGrain;
      col += vec3(grain);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};
