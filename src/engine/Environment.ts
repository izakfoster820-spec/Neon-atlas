import * as THREE from 'three';
import {
  NEBULA_SKY_FRAGMENT,
  NEBULA_SKY_VERTEX,
  STARFIELD_FRAGMENT,
  STARFIELD_VERTEX,
  SUN_CORONA_FRAGMENT,
  SUN_CORONA_VERTEX,
} from '../shaders/cosmos.glsl';

/**
 * Builds the deep space cosmos:
 * - Procedural volumetric-feel nebula skybox baked once into a CubeTexture for zero per-frame background cost
 * - 3 layered camera-reactive star & dust fields with blackbody spectral colors
 * - Distant luminous Solis-IX primary star beacon
 */
export class Environment {
  public readonly group = new THREE.Group();
  public readonly sunDirection: THREE.Vector3;

  private nebulaCubeTarget: THREE.WebGLCubeRenderTarget | null = null;
  private starMaterials: THREE.ShaderMaterial[] = [];
  private dustPoints: THREE.Points;
  private sunSprite: THREE.Mesh;
  private sunMat: THREE.ShaderMaterial;

  constructor(sunDir: THREE.Vector3) {
    this.sunDirection = sunDir.clone().normalize();

    // 1. Layered Procedural Starfields (Far, Mid, and Near Spatial Dust)
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const farStars = this.createStarLayer(4200, 185, 340, 1.35, 3.1, pixelRatio, true);
    const midStars = this.createStarLayer(1300, 68, 178, 1.0, 2.5, pixelRatio, false);
    this.dustPoints = this.createStarLayer(480, 15, 76, 0.75, 1.65, pixelRatio, false, 0.48);

    this.group.add(farStars, midStars, this.dustPoints);

    // 2. Distant Solis-IX Stellar Beacon (faces camera each frame)
    const sunGeo = new THREE.PlaneGeometry(66, 66);
    this.sunMat = new THREE.ShaderMaterial({
      vertexShader: SUN_CORONA_VERTEX,
      fragmentShader: SUN_CORONA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sunSprite = new THREE.Mesh(sunGeo, this.sunMat);
    this.sunSprite.position.copy(this.sunDirection).multiplyScalar(255);
    this.sunSprite.renderOrder = 2;
    this.group.add(this.sunSprite);
  }

  /**
   * Renders the rich procedural deep-space nebula once into a CubeRenderTarget
   * and binds it directly as scene.background (eliminates 1M+ fragment noise calls per frame).
   */
  public bakeNebulaBackground(renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    const tempScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(50, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_SKY_VERTEX,
      fragmentShader: NEBULA_SKY_FRAGMENT,
      uniforms: {
        uSunDir: { value: this.sunDirection.clone() },
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    tempScene.add(skyMesh);

    const cubeTarget = new THREE.WebGLCubeRenderTarget(512, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      colorSpace: THREE.SRGBColorSpace,
    });

    const cubeCam = new THREE.CubeCamera(0.1, 100, cubeTarget);
    cubeCam.update(renderer, tempScene);

    skyGeo.dispose();
    skyMat.dispose();

    this.nebulaCubeTarget = cubeTarget;
    scene.background = cubeTarget.texture;
  }

  private createStarLayer(
    count: number,
    minRadius: number,
    maxRadius: number,
    minSize: number,
    maxSize: number,
    pixelRatio: number,
    galacticConcentration: boolean,
    brightnessScale = 1.0
  ): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    // Blackbody stellar spectral classes (O/B blue-white, A/F crisp white, G cream, K amber)
    const spectralPalette = [
      new THREE.Color('#B5D7FF'),
      new THREE.Color('#DCEBFF'),
      new THREE.Color('#F5F8FC'),
      new THREE.Color('#FFF4DF'),
      new THREE.Color('#F2D2A2'),
      new THREE.Color('#E3B17C'),
    ];

    let seed = count * 131 + Math.round(minRadius * 17);
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tempVec = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const u = nextRand();
      const v = nextRand();
      const theta = u * Math.PI * 2;
      let cosPhi = 2 * v - 1;

      if (galacticConcentration && nextRand() < 0.42) {
        cosPhi *= Math.pow(nextRand(), 1.9) * 0.42;
      }

      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const r = minRadius + Math.pow(nextRand(), 0.72) * (maxRadius - minRadius);

      tempVec.set(
        r * sinPhi * Math.cos(theta),
        r * cosPhi,
        r * sinPhi * Math.sin(theta)
      );

      if (galacticConcentration) {
        const x = tempVec.x * 0.86 + tempVec.y * 0.5;
        const y = -tempVec.x * 0.5 + tempVec.y * 0.86;
        tempVec.x = x;
        tempVec.y = y;
      }

      positions[i * 3] = tempVec.x;
      positions[i * 3 + 1] = tempVec.y;
      positions[i * 3 + 2] = tempVec.z;

      const colorRoll = nextRand();
      const paletteIdx =
        colorRoll < 0.14
          ? 0
          : colorRoll < 0.34
            ? 1
            : colorRoll < 0.64
              ? 2
              : colorRoll < 0.82
                ? 3
                : colorRoll < 0.94
                  ? 4
                  : 5;

      const c = spectralPalette[paletteIdx];
      const mag = (0.42 + Math.pow(nextRand(), 1.8) * 0.78) * brightnessScale;
      colors[i * 3] = c.r * mag;
      colors[i * 3 + 1] = c.g * mag;
      colors[i * 3 + 2] = c.b * mag;

      sizes[i] = minSize + Math.pow(nextRand(), 2.6) * (maxSize - minSize);
      phases[i] = nextRand() * 10.0;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERTEX,
      fragmentShader: STARFIELD_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uCamSpeed: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starMaterials.push(material);
    return new THREE.Points(geometry, material);
  }

  public setPixelRatio(ratio: number): void {
    for (const mat of this.starMaterials) {
      mat.uniforms.uPixelRatio.value = ratio;
    }
  }

  public update(elapsedTime: number, camera: THREE.PerspectiveCamera, cameraSpeed: number): void {
    this.sunMat.uniforms.uTime.value = elapsedTime;

    for (const mat of this.starMaterials) {
      mat.uniforms.uTime.value = elapsedTime;
      mat.uniforms.uCamSpeed.value = cameraSpeed;
    }

    this.dustPoints.rotation.y = elapsedTime * 0.004;
    this.dustPoints.rotation.x = Math.sin(elapsedTime * 0.006) * 0.03;

    this.sunSprite.lookAt(camera.position);
  }

  public dispose(): void {
    this.nebulaCubeTarget?.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else {
          mat.dispose();
        }
      }
    });
  }
}
