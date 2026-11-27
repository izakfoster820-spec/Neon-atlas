import * as THREE from 'three';

export interface CameraTargetInfo {
  id: string;
  position: THREE.Vector3;
  radius: number;
  focusDistanceMultiplier: number;
  minZoomMultiplier: number;
}

export interface CinemaShot {
  bodyId: string;
  azimuthOffset: number;
  polar: number;
  distanceMultiplier: number;
  driftSpeed: number;
  durationSec: number;
}

const CINEMA_SEQUENCE: CinemaShot[] = [
  { bodyId: 'aurelia', azimuthOffset: 0.42, polar: 1.24, distanceMultiplier: 3.35, driftSpeed: 0.075, durationSec: 11 },
  { bodyId: 'thalassa', azimuthOffset: 0.62, polar: 1.32, distanceMultiplier: 3.8, driftSpeed: 0.11, durationSec: 9.5 },
  { bodyId: 'vulcanis', azimuthOffset: -0.78, polar: 1.38, distanceMultiplier: 3.7, driftSpeed: -0.1, durationSec: 9.5 },
  { bodyId: 'zephyra', azimuthOffset: 0.55, polar: 1.18, distanceMultiplier: 3.9, driftSpeed: 0.085, durationSec: 10 },
  { bodyId: 'sylvaris', azimuthOffset: -0.68, polar: 1.26, distanceMultiplier: 3.8, driftSpeed: 0.095, durationSec: 9.5 },
  { bodyId: 'obsidia', azimuthOffset: 0.92, polar: 1.30, distanceMultiplier: 4.5, driftSpeed: 0.1, durationSec: 9.5 },
  { bodyId: 'overview', azimuthOffset: 0.35, polar: 1.06, distanceMultiplier: 1.0, driftSpeed: 0.055, durationSec: 10 },
];

/**
 * Bespoke damped spherical orbital CameraRig with:
 * - Seamless tracking of orbiting celestial bodies while allowing free user inspection
 * - Smooth golden-angle arrival flights toward selected targets
 * - Unified desktop mouse + mobile single-finger orbit & two-finger pinch zoom
 * - Autonomous Cinematic Mode choreography
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private sunDir: THREE.Vector3;

  // Spherical coordinates around current focus target
  private azimuth = 0.55;
  private targetAzimuth = 0.55;
  private polar = 1.18;
  private targetPolar = 1.18;
  private distance = 68; // Starts pulled back for dramatic entrance reveal
  private targetDistance = 24.5;

  private minDistance = 8.0;
  private maxDistance = 135;

  // Focus world tracking
  private focusPos = new THREE.Vector3(0, 0, 0);
  private desiredFocusPos = new THREE.Vector3(0, 0, 0);
  private lookAtPos = new THREE.Vector3(0, 0, 0);
  private prevCameraPos = new THREE.Vector3();
  public cameraSpeed = 0;

  // Pointer & touch gesture tracking
  private activePointers = new Map<number, { x: number; y: number }>();
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private pointerMovedDist = 0;
  private lastPinchDist = 0;

  // Cinematic mode state
  private cinematicActive = false;
  private cinemaShotIdx = 0;
  private cinemaShotTimer = 0;

  // Callbacks
  public onTapSelect: ((clientX: number, clientY: number) => void) | null = null;
  public onHoverMove: ((clientX: number, clientY: number) => void) | null = null;
  public onCinemaBodyChange: ((bodyId: string) => void) | null = null;
  public onUserInteract: (() => void) | null = null;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement, sunDir: THREE.Vector3) {
    this.camera = camera;
    this.domElement = domElement;
    this.sunDir = sunDir.clone().normalize();

    this.bindEvents();
    this.updateCameraTransform(1.0);
    this.prevCameraPos.copy(this.camera.position);
  }

  /**
   * Dramatic initial reveal glide from deep space to iconic establishing shot of Aurelia & rings.
   */
  public playEntranceReveal(): void {
    const sunAzimuth = Math.atan2(this.sunDir.x, this.sunDir.z);
    this.azimuth = sunAzimuth - 0.88;
    this.polar = 1.06;
    this.distance = 44;

    this.targetAzimuth = sunAzimuth - 0.56;
    this.targetPolar = 1.22;
    this.targetDistance = 23.6;
    this.minDistance = 7.8;
    this.maxDistance = 135;
  }

  /**
   * Reset camera cleanly to wide establishing overview of the entire living universe.
   */
  public resetToOverview(): void {
    const sunAzimuth = Math.atan2(this.sunDir.x, this.sunDir.z);
    this.desiredFocusPos.set(0, 0, 0);
    this.targetAzimuth = this.shortestAngleTarget(this.azimuth, sunAzimuth - 0.52);
    this.targetPolar = 1.15;
    this.targetDistance = 36.5;
    this.minDistance = 7.8;
    this.maxDistance = 135;
  }

  /**
   * Frame an eclipse vantage showing Aurelia's sunlit face and the transiting moon shadow clearly.
   */
  public frameEclipseView(): void {
    const sunAzimuth = Math.atan2(this.sunDir.x, this.sunDir.z);
    this.desiredFocusPos.set(0, 0, 0);
    this.targetAzimuth = this.shortestAngleTarget(this.azimuth, sunAzimuth - 0.34);
    this.targetPolar = 1.28;
    this.targetDistance = 23.0;
    this.minDistance = 7.8;
  }

  /**
   * Smoothly fly the camera toward a selected celestial body, framed on its sculptural 3/4 twilight side.
   */
  public focusOnBody(target: CameraTargetInfo, customPolar?: number, customAzimuthOffset?: number, customDistMult?: number): void {
    this.desiredFocusPos.copy(target.position);
    const sunAzimuth = Math.atan2(this.sunDir.x, this.sunDir.z);
    const azOffset = customAzimuthOffset ?? (target.id === 'aurelia' ? -0.58 : 0.62);

    this.targetAzimuth = this.shortestAngleTarget(this.azimuth, sunAzimuth + azOffset);
    this.targetPolar = customPolar ?? (target.id === 'aurelia' ? 1.24 : 1.28);
    this.targetDistance = target.radius * (customDistMult ?? target.focusDistanceMultiplier);
    this.minDistance = Math.max(2.2, target.radius * target.minZoomMultiplier);
    this.maxDistance = 135;
  }

  public setCinematicMode(enabled: boolean): void {
    this.cinematicActive = enabled;
    if (enabled) {
      this.cinemaShotIdx = 0;
      this.cinemaShotTimer = 0;
      this.applyCinemaShot(CINEMA_SEQUENCE[0]);
    }
  }

  public isCinematic(): boolean {
    return this.cinematicActive;
  }

  private applyCinemaShot(shot: CinemaShot): void {
    if (this.onCinemaBodyChange) {
      this.onCinemaBodyChange(shot.bodyId);
    }
  }

  public getActiveCinemaShot(): CinemaShot {
    return CINEMA_SEQUENCE[this.cinemaShotIdx];
  }

  /**
   * Called every frame with live world position of currently tracked body.
   */
  public update(dt: number, trackedTarget: CameraTargetInfo | null): void {
    const safeDt = Math.min(dt, 0.08);

    // Track moving target continuously
    if (trackedTarget) {
      this.desiredFocusPos.copy(trackedTarget.position);
    } else {
      this.desiredFocusPos.set(0, 0, 0);
    }

    // Autonomous cinematic mode progression & gentle orbital drift
    if (this.cinematicActive) {
      const shot = CINEMA_SEQUENCE[this.cinemaShotIdx];
      this.cinemaShotTimer += safeDt;
      this.targetAzimuth += shot.driftSpeed * safeDt;
      this.targetPolar = shot.polar + Math.sin(this.cinemaShotTimer * 0.32) * 0.06;

      if (this.cinemaShotTimer >= shot.durationSec) {
        this.cinemaShotTimer = 0;
        this.cinemaShotIdx = (this.cinemaShotIdx + 1) % CINEMA_SEQUENCE.length;
        this.applyCinemaShot(CINEMA_SEQUENCE[this.cinemaShotIdx]);
      }
    }

    // Exponential critically-damped smoothing (frame-rate independent)
    const angleSmooth = 1 - Math.exp(-safeDt * (this.cinematicActive ? 2.4 : 6.2));
    const distSmooth = 1 - Math.exp(-safeDt * (this.cinematicActive ? 2.1 : 5.4));
    const focusSmooth = 1 - Math.exp(-safeDt * (this.cinematicActive ? 2.8 : 5.8));

    this.targetPolar = THREE.MathUtils.clamp(this.targetPolar, 0.16, Math.PI - 0.16);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance, this.minDistance, this.maxDistance);

    this.azimuth += (this.targetAzimuth - this.azimuth) * angleSmooth;
    this.polar += (this.targetPolar - this.polar) * angleSmooth;
    this.distance += (this.targetDistance - this.distance) * distSmooth;
    this.focusPos.lerp(this.desiredFocusPos, focusSmooth);

    this.updateCameraTransform(safeDt);
  }

  private updateCameraTransform(dt: number): void {
    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    const sinA = Math.sin(this.azimuth);
    const cosA = Math.cos(this.azimuth);

    this.camera.position.set(
      this.focusPos.x + this.distance * sinP * sinA,
      this.focusPos.y + this.distance * cosP,
      this.focusPos.z + this.distance * sinP * cosA
    );

    this.lookAtPos.copy(this.focusPos);
    this.camera.lookAt(this.lookAtPos);

    if (dt > 0.0001) {
      const moved = this.camera.position.distanceTo(this.prevCameraPos);
      const instantSpeed = moved / dt;
      this.cameraSpeed = THREE.MathUtils.lerp(this.cameraSpeed, Math.min(instantSpeed * 0.06, 2.5), 0.12);
    }
    this.prevCameraPos.copy(this.camera.position);
  }

  private shortestAngleTarget(current: number, desired: number): number {
    const twoPi = Math.PI * 2;
    let delta = ((desired - current + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
    return current + delta;
  }

  // =========================================================================
  // Pointer, Mouse Wheel & Multi-Touch Handlers
  // =========================================================================

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.domElement.setPointerCapture?.(e.pointerId);
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1) {
      this.isDragging = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      this.pointerMovedDist = 0;
      this.domElement.classList.add('is-dragging');
    } else if (this.activePointers.size === 2) {
      this.lastPinchDist = this.getPinchDistance();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.activePointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse' && this.onHoverMove) {
        this.onHoverMove(e.clientX, e.clientY);
      }
      return;
    }

    const prev = this.activePointers.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1 && this.isDragging) {
      this.pointerMovedDist += Math.hypot(dx, dy);

      if (this.pointerMovedDist > 3 && this.cinematicActive && this.onUserInteract) {
        this.onUserInteract();
      }

      const rotSpeed = 0.0052;
      this.targetAzimuth -= dx * rotSpeed;
      this.targetPolar -= dy * rotSpeed;
      this.targetPolar = THREE.MathUtils.clamp(this.targetPolar, 0.16, Math.PI - 0.16);
    } else if (this.activePointers.size === 2) {
      const pinchDist = this.getPinchDistance();
      if (this.lastPinchDist > 0 && pinchDist > 0) {
        const scale = this.lastPinchDist / pinchDist;
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * scale, this.minDistance, this.maxDistance);
      }
      this.lastPinchDist = pinchDist;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const wasTracked = this.activePointers.has(e.pointerId);
    this.activePointers.delete(e.pointerId);

    if (wasTracked && this.activePointers.size === 0) {
      const elapsed = performance.now() - this.pointerDownPos.time;
      const isTap = this.pointerMovedDist < 7 && elapsed < 360;
      this.isDragging = false;
      this.domElement.classList.remove('is-dragging');

      if (isTap && this.onTapSelect) {
        this.onTapSelect(e.clientX, e.clientY);
      }
    }

    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.cinematicActive && this.onUserInteract) {
      this.onUserInteract();
    }
    const delta = THREE.MathUtils.clamp(e.deltaY, -160, 160);
    const zoomFactor = Math.exp(delta * 0.00125);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * zoomFactor, this.minDistance, this.maxDistance);
  };

  private getPinchDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
  }
}
