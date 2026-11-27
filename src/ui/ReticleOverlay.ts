import * as THREE from 'three';
import { CelestialBodyInstance } from '../engine/CelestialSystem';

interface ReticleNode {
  el: HTMLDivElement;
  bodyId: string;
  scanTimeout: number | null;
}

/**
 * Projects 3D celestial body coordinates into crisp minimalist 2D targeting brackets
 * for hovered bodies, newly discovered lock-on scans, and Constellation Chart mode.
 */
export class ReticleOverlay {
  private container: HTMLElement;
  private nodes = new Map<string, ReticleNode>();
  private projVec = new THREE.Vector3();

  constructor(container: HTMLElement, bodies: CelestialBodyInstance[]) {
    this.container = container;
    this.container.innerHTML = '';

    for (const inst of bodies) {
      const el = document.createElement('div');
      el.className = 'celestial-reticle';
      el.innerHTML = `
        <div class="reticle-ring">
          <span class="reticle-tick reticle-tick--t"></span>
          <span class="reticle-tick reticle-tick--b"></span>
          <span class="reticle-tick reticle-tick--l"></span>
          <span class="reticle-tick reticle-tick--r"></span>
        </div>
        <div class="reticle-tag">
          <span class="reticle-tag-index">${inst.data.index}</span>
          <span class="reticle-tag-name">${inst.data.isHidden ? '???' : inst.data.name}</span>
        </div>
      `;
      this.container.appendChild(el);
      this.nodes.set(inst.data.id, { el, bodyId: inst.data.id, scanTimeout: null });
    }
  }

  public revealAnomalyLabel(bodyId: string, name: string): void {
    const node = this.nodes.get(bodyId);
    if (!node) return;
    const nameEl = node.el.querySelector('.reticle-tag-name');
    if (nameEl) nameEl.textContent = name;
  }

  public triggerScanPulse(bodyId: string): void {
    const node = this.nodes.get(bodyId);
    if (!node) return;
    node.el.classList.remove('is-scanning');
    // Force reflow so animation replays cleanly
    void node.el.offsetWidth;
    node.el.classList.add('is-scanning');

    if (node.scanTimeout !== null) {
      window.clearTimeout(node.scanTimeout);
    }
    node.scanTimeout = window.setTimeout(() => {
      node.el.classList.remove('is-scanning');
      node.scanTimeout = null;
    }, 920);
  }

  public update(
    bodies: CelestialBodyInstance[],
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    hoveredId: string | null,
    selectedId: string | null,
    constellationMode: boolean,
    cinematicMode: boolean,
    anomalyDiscovered: boolean
  ): void {
    for (const inst of bodies) {
      const node = this.nodes.get(inst.data.id);
      if (!node) continue;

      const isHovered = inst.data.id === hoveredId;
      const isSelected = inst.data.id === selectedId;
      const isScanning = node.el.classList.contains('is-scanning');

      // Show only when hovered, actively scanning, or in Constellation Mode (never cluttering Cinematic Mode)
      const shouldShow =
        !cinematicMode &&
        (isHovered || isScanning || (constellationMode && (!inst.data.isHidden || anomalyDiscovered || isHovered)));

      if (!shouldShow) {
        node.el.classList.remove('is-visible', 'is-hovered', 'is-selected', 'is-chart-only');
        continue;
      }

      this.projVec.copy(inst.worldPos).project(camera);

      // Hide if behind camera frustum
      if (this.projVec.z > 1.0) {
        node.el.classList.remove('is-visible');
        continue;
      }

      const x = (this.projVec.x * 0.5 + 0.5) * width;
      const y = (-this.projVec.y * 0.5 + 0.5) * height;

      if (x < -80 || x > width + 80 || y < -80 || y > height + 80) {
        node.el.classList.remove('is-visible');
        continue;
      }

      node.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      node.el.classList.add('is-visible');
      node.el.classList.toggle('is-hovered', isHovered);
      node.el.classList.toggle('is-selected', isSelected);
      node.el.classList.toggle('is-chart-only', constellationMode && !isHovered && !isScanning);
    }
  }
}
