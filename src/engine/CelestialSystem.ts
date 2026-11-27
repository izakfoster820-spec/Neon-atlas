import * as THREE from 'three';
import { CELESTIAL_BODIES, CelestialBodyData } from '../data/celestialData';
import { PLANET_VERTEX_SHADER } from '../shaders/noise.glsl';
import {
  ATMOSPHERE_FRAGMENT,
  ATMOSPHERE_VERTEX,
  AURELIA_CLOUDS_FRAGMENT,
  AURELIA_SURFACE_FRAGMENT,
  AURORA_FRAGMENT,
  AURORA_VERTEX,
  PLANETARY_RING_FRAGMENT,
  PLANETARY_RING_VERTEX,
} from '../shaders/aurelia.glsl';
import {
  ION_TAIL_FRAGMENT,
  ION_TAIL_VERTEX,
  OBSIDIA_FRAGMENT,
  SYLVARIS_FRAGMENT,
  THALASSA_FRAGMENT,
  VESPERS_CORE_FRAGMENT,
  VESPERS_LENSING_FRAGMENT,
  VULCANIS_FRAGMENT,
  ZEPHYRA_FRAGMENT,
} from '../shaders/worlds.glsl';

export interface EclipseStatus {
  type: 'none' | 'solar' | 'lunar';
  bodyId: string | null;
  bodyName: string | null;
  intensity: number; // 0..1
}

export interface LiveBodyTelemetry {
  distanceMm: number;
  illuminationPct: number;
  velocityKms: number;
  eclipseLabel: string;
}

export interface CelestialBodyInstance {
  data: CelestialBodyData;
  rootGroup: THREE.Group;
  tiltGroup: THREE.Group;
  spinMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  surfaceMat: THREE.ShaderMaterial;
  cloudMesh?: THREE.Mesh;
  cloudMat?: THREE.ShaderMaterial;
  ringMat?: THREE.ShaderMaterial;
  auroraMats?: THREE.ShaderMaterial[];
  ionTailGroup?: THREE.Group;
  ionTailMat?: THREE.ShaderMaterial;
  anomalyRings?: THREE.Mesh[];
  anomalyLensingMat?: THREE.ShaderMaterial;
  trailLine?: THREE.Line;
  trailPositions?: Float32Array;
  orbitLine?: THREE.Line;
  radialLine?: THREE.Line;
  radialPositions?: Float32Array;
  worldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
  instantSpeed: number;
  isEclipsedByPrime: boolean;
}

const TRAIL_SEGMENTS = 64;
const ORBIT_SEGMENTS = 160;
const OCCLUDER_COUNT = 5;

/**
 * Manages all celestial bodies, procedural GLSL materials, analytical Keplerian orbits,
 * dynamic fading orbital trails, real-time eclipse detection, and 3D constellation overlays.
 */
export class CelestialSystem {
  public readonly group = new THREE.Group();
  public readonly constellationGroup = new THREE.Group();
  public readonly bodies: CelestialBodyInstance[] = [];
  public readonly bodyMap = new Map<string, CelestialBodyInstance>();
  public readonly pickableMeshes: THREE.Object3D[] = [];

  private sunDir: THREE.Vector3;
  private occluderUniforms: THREE.Vector4[] = [];
  private constellationOpacity = 0;
  private targetConstellationOpacity = 0;
  private vespersDiscoveredValue = 0;
  private vespersTargetDiscovered = 0;

  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private upVec = new THREE.Vector3(0, 1, 0);

  public activeEclipse: EclipseStatus = {
    type: 'none',
    bodyId: null,
    bodyName: null,
    intensity: 0,
  };

  constructor(sunDir: THREE.Vector3) {
    this.sunDir = sunDir.clone().normalize();
    for (let i = 0; i < OCCLUDER_COUNT; i++) {
      this.occluderUniforms.push(new THREE.Vector4(0, 0, 0, 0));
    }

    this.constellationGroup.visible = false;
    this.group.add(this.constellationGroup);

    this.buildSolarVectorGuide();

    for (const data of CELESTIAL_BODIES) {
      const instance = this.buildBody(data);
      this.bodies.push(instance);
      this.bodyMap.set(data.id, instance);
      this.pickableMeshes.push(instance.hitMesh);
      this.group.add(instance.rootGroup);
    }

    // Initialize positions at simTime = 0
    this.update(0, 0, 0.016);
  }

  private buildSolarVectorGuide(): void {
    // Subtle ecliptic compass rings & Solis-IX directional vector for Constellation Mode
    const compassRadii = [16.4, 31.2, 48.2];
    for (const r of compassRadii) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i++) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x7cc4d9,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      mat.userData.baseOpacity = 0.09;
      this.constellationGroup.add(new THREE.Line(geo, mat));
    }

    // Solis-IX direction line
    const sunPts = [
      new THREE.Vector3(0, 0, 0),
      this.sunDir.clone().multiplyScalar(68),
    ];
    const sunLineGeo = new THREE.BufferGeometry().setFromPoints(sunPts);
    const sunLineMat = new THREE.LineBasicMaterial({
      color: 0xe2b86b,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    sunLineMat.userData.baseOpacity = 0.42;
    this.constellationGroup.add(new THREE.Line(sunLineGeo, sunLineMat));
  }

  private buildBody(data: CelestialBodyData): CelestialBodyInstance {
    const rootGroup = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDeg);
    rootGroup.add(tiltGroup);

    const surfaceMat = this.createSurfaceMaterial(data);
    const segments = data.id === 'aurelia' ? 96 : data.id === 'zephyra' ? 64 : 48;

    let geometry: THREE.BufferGeometry;
    if (data.shaderType === 'vespers') {
      // Sculptural faceted geometric relic core for the hidden anomaly
      geometry = new THREE.OctahedronGeometry(data.radius * 0.78, 0);
    } else {
      geometry = new THREE.SphereGeometry(data.radius, segments, Math.round(segments * 0.72));
    }

    const spinMesh = new THREE.Mesh(geometry, surfaceMat);
    tiltGroup.add(spinMesh);

    // Slightly padded invisible hit sphere for effortless clicking/tapping
    const hitRadius = Math.max(data.radius * 1.42, 1.9);
    const hitGeo = new THREE.SphereGeometry(hitRadius, 14, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.bodyId = data.id;
    rootGroup.add(hitMesh);

    const instance: CelestialBodyInstance = {
      data,
      rootGroup,
      tiltGroup,
      spinMesh,
      hitMesh,
      surfaceMat,
      worldPos: new THREE.Vector3(),
      prevWorldPos: new THREE.Vector3(),
      instantSpeed: data.velocityScaleKms,
      isEclipsedByPrime: false,
    };

    // Hero Aurelia Layers: Clouds, Atmospheric Halo, Polar Auroras, Procedural Rings
    if (data.shaderType === 'aurelia') {
      const cloudGeo = new THREE.SphereGeometry(data.radius * 1.018, 72, 48);
      const cloudMat = new THREE.ShaderMaterial({
        vertexShader: PLANET_VERTEX_SHADER,
        fragmentShader: AURELIA_CLOUDS_FRAGMENT,
        uniforms: {
          uSunDir: { value: this.sunDir.clone() },
          uTime: { value: 0 },
          uOccluders: { value: this.occluderUniforms },
        },
        transparent: true,
        depthWrite: false,
      });
      const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      tiltGroup.add(cloudMesh);
      instance.cloudMesh = cloudMesh;
      instance.cloudMat = cloudMat;

      // Rayleigh/Mie Atmospheric Scattering Halo
      tiltGroup.add(
        this.createAtmosphereShell(
          data.radius * 1.088,
          new THREE.Color('#58B6E4'),
          new THREE.Color('#E88242'),
          0.95
        )
      );

      // Dual Polar Magnetospheric Aurora Curtains
      instance.auroraMats = [];
      for (const sign of [1, -1]) {
        const auroraGeo = new THREE.CylinderGeometry(
          data.radius * 0.34,
          data.radius * 0.44,
          data.radius * 0.24,
          72,
          1,
          true
        );
        const auroraMat = new THREE.ShaderMaterial({
          vertexShader: AURORA_VERTEX,
          fragmentShader: AURORA_FRAGMENT,
          uniforms: {
            uTime: { value: 0 },
            uSunDir: { value: this.sunDir.clone() },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
        auroraMesh.position.y = sign * data.radius * 0.965;
        if (sign < 0) auroraMesh.rotation.x = Math.PI;
        tiltGroup.add(auroraMesh);
        instance.auroraMats.push(auroraMat);
      }

      // Planetary Ring System
      if (data.hasRings && data.ringInner && data.ringOuter) {
        const { mesh, material } = this.createPlanetaryRing(
          data.ringInner,
          data.ringOuter,
          data.radius,
          new THREE.Color('#BFA98B'),
          new THREE.Color('#6F8B9C'),
          0.74
        );
        tiltGroup.add(mesh);
        instance.ringMat = material;
      }
    } else if (data.shaderType === 'vespers') {
      // Hidden Easter Egg Anomaly: Counter-rotating gold armillary rings + gravitational lensing shell
      instance.anomalyRings = [];
      const brassMat = new THREE.MeshBasicMaterial({
        color: 0xe2b86b,
        transparent: true,
        opacity: 0.72,
      });

      const ringConfigs = [
        { r: data.radius * 1.16, tube: 0.022, rx: 0.5, rz: 0.2 },
        { r: data.radius * 1.38, tube: 0.016, rx: -0.9, rz: 0.85 },
      ];
      for (const cfg of ringConfigs) {
        const torus = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 12, 96), brassMat);
        torus.rotation.set(cfg.rx, 0, cfg.rz);
        rootGroup.add(torus);
        instance.anomalyRings.push(torus);
      }

      const lensingMat = new THREE.ShaderMaterial({
        vertexShader: ATMOSPHERE_VERTEX,
        fragmentShader: VESPERS_LENSING_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uDiscovered: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
      });
      const lensingMesh = new THREE.Mesh(new THREE.SphereGeometry(data.radius * 1.56, 40, 32), lensingMat);
      rootGroup.add(lensingMesh);
      instance.anomalyLensingMat = lensingMat;
    } else {
      // Atmospheric scattering rims tailored to each orbiting world
      const atmoScale = data.shaderType === 'zephyra' ? 1.075 : data.shaderType === 'sylvaris' ? 1.08 : 1.065;
      const atmoStrength = data.shaderType === 'obsidia' ? 0.38 : data.shaderType === 'thalassa' ? 0.52 : 0.76;
      const twilightCol =
        data.shaderType === 'vulcanis'
          ? new THREE.Color('#FF6D2A')
          : data.shaderType === 'sylvaris'
            ? new THREE.Color('#E0BC64')
            : new THREE.Color('#D98752');

      tiltGroup.add(
        this.createAtmosphereShell(
          data.radius * atmoScale,
          new THREE.Color(data.atmosphereColor),
          twilightCol,
          atmoStrength
        )
      );

      // Zephyra icy ringlet
      if (data.hasRings && data.ringInner && data.ringOuter) {
        const { mesh, material } = this.createPlanetaryRing(
          data.ringInner,
          data.ringOuter,
          data.radius,
          new THREE.Color('#9EC0D1'),
          new THREE.Color('#698499'),
          0.56
        );
        tiltGroup.add(mesh);
        instance.ringMat = material;
      }

      // Obsidia anti-solar ionized comet tail
      if (data.shaderType === 'obsidia') {
        const tailGroup = new THREE.Group();
        const tailLen = 11.5;
        // Open cone extending along +Y from 0 to tailLen (aligned to -sunDir in update)
        const coneGeo = new THREE.CylinderGeometry(data.radius * 2.1, data.radius * 0.42, tailLen, 32, 16, true);
        coneGeo.translate(0, tailLen * 0.5, 0);
        const tailMat = new THREE.ShaderMaterial({
          vertexShader: ION_TAIL_VERTEX,
          fragmentShader: ION_TAIL_FRAGMENT,
          uniforms: {
            uTime: { value: 0 },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        const tailMesh = new THREE.Mesh(coneGeo, tailMat);
        tailGroup.add(tailMesh);
        rootGroup.add(tailGroup);
        instance.ionTailGroup = tailGroup;
        instance.ionTailMat = tailMat;
      }
    }

    // Dynamic luminous orbital trail + full constellation ellipse for orbiting worlds
    if (data.semiMajorAxis > 0) {
      const trailPositions = new Float32Array(TRAIL_SEGMENTS * 3);
      const trailColors = new Float32Array(TRAIL_SEGMENTS * 3);
      const baseColor = new THREE.Color(data.trailColor);

      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const frac = i / (TRAIL_SEGMENTS - 1); // 0 = oldest tail, 1 = planet position
        const fade = Math.pow(frac, 2.35) * (data.isHidden ? 0.35 : 0.72);
        trailColors[i * 3] = baseColor.r * fade;
        trailColors[i * 3 + 1] = baseColor.g * fade;
        trailColors[i * 3 + 2] = baseColor.b * fade;
      }

      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
      trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
      const trailMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: data.isHidden ? 0.42 : 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      trailLine.frustumCulled = false;
      this.group.add(trailLine);
      instance.trailLine = trailLine;
      instance.trailPositions = trailPositions;

      // Full analytical ellipse in constellation overlay
      const orbitPts: THREE.Vector3[] = [];
      for (let i = 0; i <= ORBIT_SEGMENTS; i++) {
        const theta = (i / ORBIT_SEGMENTS) * Math.PI * 2;
        const v = new THREE.Vector3();
        this.computeOrbitPositionAtAngle(data, theta, v);
        orbitPts.push(v);
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(data.accentColor),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      orbitMat.userData.baseOpacity = data.isHidden ? 0.32 : 0.38;
      const orbitLine = new THREE.Line(orbitGeo, orbitMat);
      this.constellationGroup.add(orbitLine);
      instance.orbitLine = orbitLine;

      // Live radial vector line from Aurelia to body
      const radialPositions = new Float32Array(6);
      const radialGeo = new THREE.BufferGeometry();
      radialGeo.setAttribute('position', new THREE.BufferAttribute(radialPositions, 3));
      const radialMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(data.accentColor),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      radialMat.userData.baseOpacity = 0.24;
      const radialLine = new THREE.Line(radialGeo, radialMat);
      radialLine.frustumCulled = false;
      this.constellationGroup.add(radialLine);
      instance.radialLine = radialLine;
      instance.radialPositions = radialPositions;
    }

    return instance;
  }

  private createSurfaceMaterial(data: CelestialBodyData): THREE.ShaderMaterial {
    const uniforms: Record<string, THREE.IUniform> = {
      uSunDir: { value: this.sunDir.clone() },
      uTime: { value: 0 },
    };

    let fragmentShader: string;
    switch (data.shaderType) {
      case 'aurelia':
        uniforms.uOccluders = { value: this.occluderUniforms };
        fragmentShader = AURELIA_SURFACE_FRAGMENT;
        break;
      case 'thalassa':
        fragmentShader = THALASSA_FRAGMENT;
        break;
      case 'vulcanis':
        fragmentShader = VULCANIS_FRAGMENT;
        break;
      case 'zephyra':
        fragmentShader = ZEPHYRA_FRAGMENT;
        break;
      case 'sylvaris':
        fragmentShader = SYLVARIS_FRAGMENT;
        break;
      case 'obsidia':
        fragmentShader = OBSIDIA_FRAGMENT;
        break;
      case 'vespers':
        uniforms.uDiscovered = { value: 0 };
        fragmentShader = VESPERS_CORE_FRAGMENT;
        break;
    }

    return new THREE.ShaderMaterial({
      vertexShader: PLANET_VERTEX_SHADER,
      fragmentShader,
      uniforms,
    });
  }

  private createAtmosphereShell(
    radius: number,
    dayColor: THREE.Color,
    twilightColor: THREE.Color,
    intensity: number
  ): THREE.Mesh {
    const geo = new THREE.SphereGeometry(radius, 48, 36);
    const mat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uDayColor: { value: dayColor },
        uTwilightColor: { value: twilightColor },
        uIntensity: { value: intensity },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Mesh(geo, mat);
  }

  private createPlanetaryRing(
    innerRadius: number,
    outerRadius: number,
    planetRadius: number,
    colorInner: THREE.Color,
    colorOuter: THREE.Color,
    opacity: number
  ): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
    const geo = new THREE.RingGeometry(innerRadius, outerRadius, 160, 8);
    const material = new THREE.ShaderMaterial({
      vertexShader: PLANETARY_RING_VERTEX,
      fragmentShader: PLANETARY_RING_FRAGMENT,
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uPlanetPos: { value: new THREE.Vector3(0, 0, 0) },
        uPlanetRadius: { value: planetRadius },
        uInnerRadius: { value: innerRadius },
        uOuterRadius: { value: outerRadius },
        uColorInner: { value: colorInner },
        uColorOuter: { value: colorOuter },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.rotation.x = -Math.PI / 2;
    return { mesh, material };
  }

  /**
   * Computes exact 3D Keplerian inclined elliptical position for a body at true anomaly theta.
   */
  public computeOrbitPositionAtAngle(data: CelestialBodyData, theta: number, out: THREE.Vector3): THREE.Vector3 {
    if (data.semiMajorAxis <= 0) {
      return out.set(0, 0, 0);
    }

    const e = data.eccentricity;
    const r = (data.semiMajorAxis * (1 - e * e)) / (1 + e * Math.cos(theta));
    const x0 = r * Math.cos(theta);
    const z0 = r * Math.sin(theta);

    const inc = THREE.MathUtils.degToRad(data.inclinationDeg);
    const node = THREE.MathUtils.degToRad(data.ascendingNodeDeg);

    const y1 = -z0 * Math.sin(inc);
    const z1 = z0 * Math.cos(inc);

    const cosN = Math.cos(node);
    const sinN = Math.sin(node);

    out.set(x0 * cosN + z1 * sinN, y1, -x0 * sinN + z1 * cosN);
    return out;
  }

  public setConstellationVisible(visible: boolean): void {
    this.targetConstellationOpacity = visible ? 1 : 0;
  }

  public setVespersDiscovered(discovered: boolean): void {
    this.vespersTargetDiscovered = discovered ? 1 : 0;
  }

  /**
   * Analytically solves for the nearest upcoming simTime where Thalassa crosses
   * directly in front of Solis-IX to cast a live solar eclipse across Aurelia.
   */
  public computeNextSolarEclipseTime(currentSimTime: number): number {
    const thalassa = this.bodyMap.get('thalassa');
    if (!thalassa) return currentSimTime;
    const data = thalassa.data;

    let bestTheta = 0;
    let bestPerpDist = Infinity;
    const probe = new THREE.Vector3();

    for (let i = 0; i < 360; i++) {
      const theta = (i / 360) * Math.PI * 2;
      this.computeOrbitPositionAtAngle(data, theta, probe);
      const proj = probe.dot(this.sunDir);
      if (proj <= 0) continue;
      // Distance from moon center to sun-Aurelia center ray
      const perpSq = Math.max(0, probe.lengthSq() - proj * proj);
      const perp = Math.sqrt(perpSq);
      if (perp < bestPerpDist) {
        bestPerpDist = perp;
        bestTheta = theta;
      }
    }

    // Offset slightly before peak conjunction so user watches the shadow glide onto Aurelia
    const targetTheta = bestTheta - 0.14;
    const period = (Math.PI * 2) / data.orbitalSpeed;
    const currentTheta = data.initialPhase + currentSimTime * data.orbitalSpeed;
    let deltaTheta = ((targetTheta - currentTheta) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    if (deltaTheta < 0.25) deltaTheta += Math.PI * 2;

    const deltaTime = deltaTheta / data.orbitalSpeed;
    return currentSimTime + Math.min(deltaTime, period * 1.1);
  }

  public getLiveTelemetry(bodyId: string): LiveBodyTelemetry | null {
    const inst = this.bodyMap.get(bodyId);
    if (!inst) return null;

    if (inst.data.semiMajorAxis <= 0) {
      const solarActive = this.activeEclipse.type === 'solar';
      return {
        distanceMm: 0,
        illuminationPct: solarActive ? 94 : 100,
        velocityKms: 0,
        eclipseLabel: solarActive ? `SOLAR ECLIPSE (${this.activeEclipse.bodyName?.toUpperCase()})` : 'PRIMARY ANCHOR',
      };
    }

    const rUnits = inst.worldPos.length();
    const ratio = rUnits / inst.data.semiMajorAxis;
    const distanceMm = inst.data.distanceScaleMm * ratio;
    // Vis-viva-style speed variation around elliptical orbit
    const velocityKms = inst.data.velocityScaleKms / Math.max(0.6, ratio);

    // Phase illumination fraction relative to Aurelia vantage (0..100%)
    const toPrime = this.tmpVecA.copy(inst.worldPos).negate().normalize();
    const cosPhase = THREE.MathUtils.clamp(toPrime.dot(this.sunDir), -1, 1);
    const illuminationPct = Math.round(((1 - cosPhase) * 0.5) * 100);

    let eclipseLabel = 'SOLAR LIT';
    if (inst.isEclipsedByPrime) {
      eclipseLabel = 'LUNAR BLOOD ECLIPSE';
    } else if (this.activeEclipse.type === 'solar' && this.activeEclipse.bodyId === bodyId) {
      eclipseLabel = 'CASTING SOLAR ECLIPSE';
    }

    return {
      distanceMm,
      illuminationPct,
      velocityKms,
      eclipseLabel,
    };
  }

  public update(simTime: number, visualTime: number, dt: number): void {
    const safeDt = Math.min(dt, 0.1);

    // Smoothly fade constellation overlay lines
    this.constellationOpacity = THREE.MathUtils.lerp(
      this.constellationOpacity,
      this.targetConstellationOpacity,
      1 - Math.exp(-safeDt * 7.5)
    );
    const showConstellation = this.constellationOpacity > 0.006;
    this.constellationGroup.visible = showConstellation;
    if (showConstellation) {
      this.constellationGroup.traverse((obj) => {
        if (obj instanceof THREE.Line && obj.material instanceof THREE.LineBasicMaterial) {
          const base = (obj.material.userData.baseOpacity as number) ?? 0.3;
          obj.material.opacity = base * this.constellationOpacity;
        }
      });
    }

    // Smoothly ramp anomaly discovery intensity
    this.vespersDiscoveredValue = THREE.MathUtils.lerp(
      this.vespersDiscoveredValue,
      this.vespersTargetDiscovered,
      1 - Math.exp(-safeDt * 3.0)
    );

    let occluderIdx = 0;
    let bestSolarEclipse: EclipseStatus = { type: 'none', bodyId: null, bodyName: null, intensity: 0 };
    let bestLunarEclipse: EclipseStatus = { type: 'none', bodyId: null, bodyName: null, intensity: 0 };

    const primeRadius = 5.0;

    for (const inst of this.bodies) {
      const { data } = inst;
      inst.prevWorldPos.copy(inst.worldPos);

      // 1. Update orbital world position
      if (data.semiMajorAxis > 0) {
        const theta = data.initialPhase + simTime * data.orbitalSpeed;
        this.computeOrbitPositionAtAngle(data, theta, inst.worldPos);
        inst.rootGroup.position.copy(inst.worldPos);

        // Update smooth analytical orbital trail wake
        if (inst.trailLine && inst.trailPositions) {
          const trailArc = data.id === 'thalassa' ? 1.55 : data.isHidden ? 1.2 : 1.15;
          const posAttr = inst.trailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < TRAIL_SEGMENTS; i++) {
            const frac = i / (TRAIL_SEGMENTS - 1);
            const sampleTheta = theta - (1 - frac) * trailArc;
            this.computeOrbitPositionAtAngle(data, sampleTheta, this.tmpVecA);
            inst.trailPositions[i * 3] = this.tmpVecA.x;
            inst.trailPositions[i * 3 + 1] = this.tmpVecA.y;
            inst.trailPositions[i * 3 + 2] = this.tmpVecA.z;
          }
          posAttr.needsUpdate = true;
        }

        // Update radial ephemeris vector
        if (inst.radialLine && inst.radialPositions && showConstellation) {
          const rAttr = inst.radialLine.geometry.getAttribute('position') as THREE.BufferAttribute;
          inst.radialPositions[3] = inst.worldPos.x;
          inst.radialPositions[4] = inst.worldPos.y;
          inst.radialPositions[5] = inst.worldPos.z;
          rAttr.needsUpdate = true;
        }

        // Feed the 5 primary orbiting worlds into Aurelia's analytical eclipse shader
        if (!data.isHidden && occluderIdx < OCCLUDER_COUNT) {
          this.occluderUniforms[occluderIdx].set(
            inst.worldPos.x,
            inst.worldPos.y,
            inst.worldPos.z,
            data.radius
          );
          occluderIdx++;
        }

        // Detect live Solar & Lunar Eclipses analytically
        const projOnSun = inst.worldPos.dot(this.sunDir);
        const perpDist = Math.sqrt(Math.max(0, inst.worldPos.lengthSq() - projOnSun * projOnSun));

        if (!data.isHidden && projOnSun > 0 && perpDist < primeRadius * 0.92) {
          const intensity = THREE.MathUtils.clamp(1 - perpDist / (primeRadius * 0.92), 0, 1);
          if (intensity > bestSolarEclipse.intensity) {
            bestSolarEclipse = {
              type: 'solar',
              bodyId: data.id,
              bodyName: data.name,
              intensity,
            };
          }
        }

        inst.isEclipsedByPrime = projOnSun < 0 && perpDist < primeRadius * 1.02;
        if (!data.isHidden && inst.isEclipsedByPrime) {
          const intensity = THREE.MathUtils.clamp(1 - perpDist / primeRadius, 0, 1);
          if (intensity > bestLunarEclipse.intensity) {
            bestLunarEclipse = {
              type: 'lunar',
              bodyId: data.id,
              bodyName: data.name,
              intensity,
            };
          }
        }
      }

      // 2. Axial rotation & shader uniforms
      inst.spinMesh.rotation.y += data.rotationSpeed * safeDt;
      inst.surfaceMat.uniforms.uTime.value = visualTime;

      if (inst.cloudMesh && inst.cloudMat) {
        inst.cloudMesh.rotation.y += data.rotationSpeed * 1.38 * safeDt;
        inst.cloudMat.uniforms.uTime.value = visualTime;
      }

      if (inst.auroraMats) {
        for (const aMat of inst.auroraMats) {
          aMat.uniforms.uTime.value = visualTime;
        }
      }

      if (inst.ringMat) {
        inst.ringMat.uniforms.uTime.value = visualTime;
        inst.ringMat.uniforms.uPlanetPos.value.copy(inst.worldPos);
      }

      if (inst.ionTailGroup && inst.ionTailMat) {
        // Orient comet tail cleanly away from Solis-IX
        this.tmpVecB.copy(this.sunDir).negate();
        this.tmpQuat.setFromUnitVectors(this.upVec, this.tmpVecB);
        inst.ionTailGroup.quaternion.copy(this.tmpQuat);
        inst.ionTailMat.uniforms.uTime.value = visualTime;
      }

      if (data.shaderType === 'vespers') {
        inst.surfaceMat.uniforms.uDiscovered.value = this.vespersDiscoveredValue;
        inst.spinMesh.rotation.x += 0.14 * safeDt;
        if (inst.anomalyRings) {
          inst.anomalyRings[0].rotation.y += 0.42 * safeDt;
          inst.anomalyRings[0].rotation.x += 0.18 * safeDt;
          inst.anomalyRings[1].rotation.y -= 0.34 * safeDt;
          inst.anomalyRings[1].rotation.z += 0.25 * safeDt;
          const ringMat = inst.anomalyRings[0].material as THREE.MeshBasicMaterial;
          ringMat.opacity = THREE.MathUtils.lerp(0.16, 0.84, this.vespersDiscoveredValue);
        }
        if (inst.anomalyLensingMat) {
          inst.anomalyLensingMat.uniforms.uTime.value = visualTime;
          inst.anomalyLensingMat.uniforms.uDiscovered.value = this.vespersDiscoveredValue;
        }
      }
    }

    // Prioritize Solar Eclipse over Lunar Eclipse for live telemetry banner
    this.activeEclipse =
      bestSolarEclipse.intensity > 0.08
        ? bestSolarEclipse
        : bestLunarEclipse.intensity > 0.12
          ? bestLunarEclipse
          : { type: 'none', bodyId: null, bodyName: null, intensity: 0 };
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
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
