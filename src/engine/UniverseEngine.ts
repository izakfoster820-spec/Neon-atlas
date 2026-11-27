import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SUN_DIRECTION } from '../data/celestialData';
import { CinemaGradeShader } from '../shaders/post.glsl';
import { Environment } from './Environment';
import { CelestialSystem, EclipseStatus } from './CelestialSystem';
import { CameraRig, CameraTargetInfo } from './CameraRig';
import { SoundEngine } from './SoundEngine';
import { ReticleOverlay } from '../ui/ReticleOverlay';
import { ConstellationMap } from '../ui/ConstellationMap';

export interface EngineCallbacks {
  onSelectBody: (bodyId: string | null, fromUser: boolean) => void;
  onEclipseStateChange: (status: EclipseStatus) => void;
  onCinemaStateChange: (active: boolean, bodyId: string) => void;
  onFrameTick: (simTime: number, visualTime: number) => void;
  onWebGLError: (message: string) => void;
}

/**
 * Primary WebGL / Three.js orchestrator for ATLAS.
 * Coordinates procedural shaders, post-processing bloom & cinema grading,
 * smooth orbital time warps, raycast selection, and graceful WebGL resilience.
 */
export class UniverseEngine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly environment: Environment;
  public readonly system: CelestialSystem;
  public readonly cameraRig: CameraRig;
  public readonly sound: SoundEngine;
  public readonly reticles: ReticleOverlay;
  public readonly constellationMap: ConstellationMap;
  public readonly sunDir: THREE.Vector3;

  private mountEl: HTMLElement;
  private callbacks: EngineCallbacks;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  // Simulation state
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private visualTime = 0;
  private simTime = 0;
  private isPaused = false;
  private speedMultiplier = 1.0;

  // Smooth orbital warp for "Align Eclipse"
  private warpActive = false;
  private warpStartSimTime = 0;
  private warpTargetSimTime = 0;
  private warpElapsed = 0;
  private warpDuration = 1.45;

  // Selection, hover & discovery state
  public selectedBodyId: string | null = null;
  public trackedBodyId: string | null = 'aurelia';
  public hoveredBodyId: string | null = null;
  public constellationMode = false;
  public discoveredIds = new Set<string>(['aurelia']);
  public anomalyDiscovered = false;

  private resonancePulse = 0;
  private lastEclipseKey = 'none';
  private contextLost = false;

  constructor(
    mountEl: HTMLElement,
    reticleLayerEl: HTMLElement,
    constellationCanvasEl: HTMLCanvasElement,
    callbacks: EngineCallbacks
  ) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;
    this.sunDir = new THREE.Vector3(...SUN_DIRECTION).normalize();

    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;

    // 1. Initialize WebGLRenderer with safe capability detection
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // Handled cleanly in CinemaGradeShader
    mountEl.appendChild(this.renderer.domElement);

    // 2. Scene & Perspective Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04070C');
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.15, 900);

    // 3. Build Deep Space Cosmos & Living Celestial System
    this.environment = new Environment(this.sunDir);
    this.environment.bakeNebulaBackground(this.renderer, this.scene);
    this.scene.add(this.environment.group);

    this.system = new CelestialSystem(this.sunDir);
    this.scene.add(this.system.group);

    // 4. Camera Rig & Sound Synthesizer
    this.cameraRig = new CameraRig(this.camera, mountEl, this.sunDir);
    this.sound = new SoundEngine();

    // 5. Post-Processing Pipeline (Bloom + Cinema Grading)
    this.initPostProcessing(width, height);

    // 6. 3D-to-2D Reticle Overlay & Polar Constellation Chart
    this.reticles = new ReticleOverlay(reticleLayerEl, this.system.bodies);
    this.constellationMap = new ConstellationMap(
      constellationCanvasEl,
      this.system,
      this.sunDir,
      (bodyId) => this.selectBody(bodyId, true)
    );

    // 7. Wire interaction callbacks
    this.cameraRig.onTapSelect = (x, y) => this.handleTapSelect(x, y);
    this.cameraRig.onHoverMove = (x, y) => this.handleHoverMove(x, y);
    this.cameraRig.onCinemaBodyChange = (bodyId) => this.handleCinemaTransition(bodyId);
    this.cameraRig.onUserInteract = () => {
      if (this.cameraRig.isCinematic()) {
        this.setCinematicMode(false);
      }
    };

    // 8. Resize & WebGL context resilience
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private initPostProcessing(width: number, height: number): void {
    try {
      const composer = new EffectComposer(this.renderer);
      const renderPass = new RenderPass(this.scene, this.camera);
      composer.addPass(renderPass);

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.42, // refined cinema halation strength
        0.55, // radius
        0.64 // threshold — only glows bright stars, magma, auroras & highlights
      );
      composer.addPass(bloomPass);

      const gradePass = new ShaderPass(CinemaGradeShader);
      composer.addPass(gradePass);

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.gradePass = gradePass;
    } catch {
      // Fallback cleanly to direct WebGL rendering if post-processing buffers fail
      this.composer = null;
    }
  }

  /**
   * Warm-compiles shaders once before revealing the scene to avoid first-frame hitching.
   */
  public precompileAndStart(): void {
    this.system.update(this.simTime, this.visualTime, 0.016);
    this.cameraRig.playEntranceReveal();
    this.renderer.compile(this.scene, this.camera);
    this.lastTimestamp = performance.now();
    this.loop(this.lastTimestamp);
  }

  private loop = (timestamp: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    if (this.contextLost) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.06);

    this.visualTime += dt;

    // Advance orbital simulation clock or smooth eclipse warp
    if (this.warpActive) {
      this.warpElapsed += dt;
      const t = Math.min(this.warpElapsed / this.warpDuration, 1);
      // Cubic ease-in-out
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.simTime = THREE.MathUtils.lerp(this.warpStartSimTime, this.warpTargetSimTime, ease);
      if (t >= 1) {
        this.warpActive = false;
      }
    } else if (!this.isPaused) {
      this.simTime += dt * this.speedMultiplier;
    }

    // Decay harmonic anomaly resonance ring pulse
    if (this.resonancePulse > 0) {
      this.resonancePulse = Math.max(0, this.resonancePulse - dt * 0.55);
    }

    // 1. Update celestial mechanics, shaders, trails, and eclipses
    this.system.update(this.simTime, this.visualTime, dt);

    // 2. Update camera rig tracking the live target world
    const targetInfo = this.trackedBodyId ? this.getCameraTargetInfo(this.trackedBodyId) : null;
    this.cameraRig.update(dt, targetInfo);

    // 3. Update deep space environment & camera-reactive starfield
    this.environment.update(this.visualTime, this.camera, this.cameraRig.cameraSpeed);

    // 4. Render 3D scene via cinema post-processing pipeline
    if (this.composer && this.gradePass) {
      this.gradePass.uniforms.uTime.value = this.visualTime;
      this.gradePass.uniforms.uResonancePulse.value = this.resonancePulse;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 5. Project 2D targeting reticles & update polar constellation chart if active
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.reticles.update(
      this.system.bodies,
      this.camera,
      w,
      h,
      this.hoveredBodyId,
      this.selectedBodyId,
      this.constellationMode,
      this.cameraRig.isCinematic(),
      this.anomalyDiscovered
    );

    if (this.constellationMode) {
      this.constellationMap.render(
        this.selectedBodyId,
        this.discoveredIds,
        this.anomalyDiscovered,
        this.visualTime
      );
    }

    // 6. Emit eclipse state transitions
    const ecl = this.system.activeEclipse;
    const eclKey = `${ecl.type}:${ecl.bodyId ?? ''}`;
    if (eclKey !== this.lastEclipseKey) {
      this.lastEclipseKey = eclKey;
      this.callbacks.onEclipseStateChange(ecl);
    }

    // 7. Notify HUD for throttled live telemetry readout updates
    this.callbacks.onFrameTick(this.simTime, this.visualTime);
  };

  private getCameraTargetInfo(bodyId: string): CameraTargetInfo | null {
    const inst = this.system.bodyMap.get(bodyId);
    if (!inst) return null;
    return {
      id: inst.data.id,
      position: inst.worldPos,
      radius: inst.data.radius,
      focusDistanceMultiplier: inst.data.focusDistanceMultiplier,
      minZoomMultiplier: inst.data.minZoomMultiplier,
    };
  }

  public selectBody(bodyId: string, fromUser = true): void {
    const inst = this.system.bodyMap.get(bodyId);
    if (!inst) return;

    this.selectedBodyId = bodyId;
    this.trackedBodyId = bodyId;

    // Mark discovered and handle hidden Vespers-0 Easter Egg awakening
    const isNewDiscovery = !this.discoveredIds.has(bodyId);
    this.discoveredIds.add(bodyId);

    if (inst.data.isHidden && !this.anomalyDiscovered) {
      this.anomalyDiscovered = true;
      this.system.setVespersDiscovered(true);
      this.reticles.revealAnomalyLabel(inst.data.id, inst.data.name);
      this.resonancePulse = 1.0;
      this.sound.playAnomalyChord();
    } else if (fromUser) {
      this.sound.setWorldResonance(inst.data.audioFreqHz);
    }

    if (isNewDiscovery || fromUser) {
      this.reticles.triggerScanPulse(bodyId);
    }

    const target = this.getCameraTargetInfo(bodyId);
    if (target) {
      this.cameraRig.focusOnBody(target);
    }

    this.callbacks.onSelectBody(bodyId, fromUser);
  }

  public closeSelection(): void {
    this.selectedBodyId = null;
    this.callbacks.onSelectBody(null, true);
  }

  public resetCamera(): void {
    if (this.cameraRig.isCinematic()) {
      this.setCinematicMode(false);
    }
    this.selectedBodyId = null;
    this.trackedBodyId = 'aurelia';
    this.cameraRig.resetToOverview();
    this.sound.setWorldResonance(65.41);
    this.callbacks.onSelectBody(null, true);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public isSimulationPaused(): boolean {
    return this.isPaused;
  }

  public setSpeed(multiplier: number): void {
    this.speedMultiplier = THREE.MathUtils.clamp(multiplier, 0.1, 6.0);
  }

  public getSpeed(): number {
    return this.speedMultiplier;
  }

  public setConstellationMode(enabled: boolean): void {
    this.constellationMode = enabled;
    this.system.setConstellationVisible(enabled);
  }

  public setCinematicMode(enabled: boolean): void {
    this.cameraRig.setCinematicMode(enabled);
    if (!enabled) {
      this.callbacks.onCinemaStateChange(false, this.trackedBodyId ?? 'aurelia');
    }
  }

  private handleCinemaTransition(bodyId: string): void {
    const shot = this.cameraRig.getActiveCinemaShot();
    if (bodyId === 'overview') {
      this.trackedBodyId = 'aurelia';
      this.cameraRig.resetToOverview();
      this.callbacks.onCinemaStateChange(true, 'overview');
      return;
    }

    const target = this.getCameraTargetInfo(bodyId);
    if (target) {
      this.trackedBodyId = bodyId;
      this.cameraRig.focusOnBody(target, shot.polar, shot.azimuthOffset, shot.distanceMultiplier);
      const inst = this.system.bodyMap.get(bodyId);
      if (inst) {
        this.sound.setWorldResonance(inst.data.audioFreqHz);
      }
      this.callbacks.onCinemaStateChange(true, bodyId);
    }
  }

  /**
   * Smoothly warps the orbital clock directly to the next Thalassa solar eclipse across Aurelia.
   */
  public alignNextSolarEclipse(): void {
    if (this.cameraRig.isCinematic()) {
      this.setCinematicMode(false);
    }
    this.isPaused = false;
    this.warpStartSimTime = this.simTime;
    this.warpTargetSimTime = this.system.computeNextSolarEclipseTime(this.simTime);
    this.warpElapsed = 0;
    this.warpActive = true;

    this.trackedBodyId = 'aurelia';
    this.cameraRig.frameEclipseView();
    this.sound.playSelectChime(294);
  }

  // =========================================================================
  // Raycasting for Hover & Tap-to-Select
  // =========================================================================

  private raycastBodyAt(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.system.pickableMeshes, false);
    if (hits.length === 0) return null;

    const bodyId = hits[0].object.userData.bodyId as string | undefined;
    return bodyId ?? null;
  }

  private handleHoverMove(clientX: number, clientY: number): void {
    const hitId = this.raycastBodyAt(clientX, clientY);
    if (hitId !== this.hoveredBodyId) {
      this.hoveredBodyId = hitId;
      this.mountEl.classList.toggle('is-hovering-body', hitId !== null);
    }
  }

  private handleTapSelect(clientX: number, clientY: number): void {
    const hitId = this.raycastBodyAt(clientX, clientY);
    if (hitId) {
      if (this.cameraRig.isCinematic()) {
        this.setCinematicMode(false);
      }
      this.selectBody(hitId, true);
    }
  }

  // =========================================================================
  // Resize & WebGL Context Recovery
  // =========================================================================

  private handleResize = (): void => {
    const width = this.mountEl.clientWidth || window.innerWidth;
    const height = this.mountEl.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.environment.setPixelRatio(dpr);

    if (this.composer && this.bloomPass) {
      this.composer.setSize(width, height);
      this.bloomPass.setSize(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onWebGLError(
      'The WebGL graphics context was interrupted by the browser or GPU driver. Click retry to restore the observatory.'
    );
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.cameraRig.dispose();
    this.environment.dispose();
    this.system.dispose();
    this.constellationMap.dispose();
    this.sound.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
