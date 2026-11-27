import * as THREE from 'three';
import { CelestialSystem } from '../engine/CelestialSystem';

interface PlottedNode {
  id: string;
  x: number;
  y: number;
  hitRadius: number;
}

/**
 * Interactive 2D Polar Constellation & Ephemeris Chart.
 * Visualizes live orbital ellipses, Solis-IX light direction, Aurelia's shadow cone,
 * and allows clicking any world (including the faint uncatalogued anomaly blip) to engage transit.
 */
export class ConstellationMap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private system: CelestialSystem;
  private sunDir: THREE.Vector3;
  private onSelectBody: (bodyId: string) => void;
  private plotted: PlottedNode[] = [];
  private size = 300;
  private tmpVec = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    system: CelestialSystem,
    sunDir: THREE.Vector3,
    onSelectBody: (bodyId: string) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to initialize 2D context for ConstellationMap');
    }
    this.ctx = context;
    this.system = system;
    this.sunDir = sunDir.clone().normalize();
    this.onSelectBody = onSelectBody;

    this.resizeCanvas();
    this.canvas.addEventListener('click', this.handleClick);
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = 252;
    this.canvas.width = Math.round(this.size * dpr);
    this.canvas.height = Math.round(this.size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private handleClick = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.size / rect.width;
    const scaleY = this.size / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    let closest: PlottedNode | null = null;
    let closestDist = Infinity;

    for (const node of this.plotted) {
      const d = Math.hypot(mx - node.x, my - node.y);
      if (d <= node.hitRadius && d < closestDist) {
        closest = node;
        closestDist = d;
      }
    }

    if (closest) {
      this.onSelectBody(closest.id);
    }
  };

  public render(
    selectedId: string | null,
    discoveredIds: Set<string>,
    anomalyDiscovered: boolean,
    visualTime: number
  ): void {
    const ctx = this.ctx;
    const s = this.size;
    const cx = s * 0.5;
    const cy = s * 0.5;
    const maxWorldR = 62;
    const scale = (s * 0.44) / maxWorldR;

    ctx.clearRect(0, 0, s, s);

    // Subtle radial coordinate graticule
    ctx.strokeStyle = 'rgba(238, 242, 246, 0.065)';
    ctx.lineWidth = 1;
    for (const frac of [0.32, 0.64, 0.96]) {
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.44 * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshair axes
    ctx.beginPath();
    ctx.moveTo(cx, 10);
    ctx.lineTo(cx, s - 10);
    ctx.moveTo(10, cy);
    ctx.lineTo(s - 10, cy);
    ctx.stroke();

    // Solis-IX light vector & Aurelia's eclipse shadow corridor
    const sunAngle = Math.atan2(this.sunDir.z, this.sunDir.x);
    const cosS = Math.cos(sunAngle);
    const sinS = Math.sin(sunAngle);

    // Shadow cone behind Aurelia (anti-solar direction)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sunAngle + Math.PI);
    const shadowGrad = ctx.createLinearGradient(0, 0, s * 0.46, 0);
    shadowGrad.addColorStop(0, 'rgba(124, 196, 217, 0.14)');
    shadowGrad.addColorStop(1, 'rgba(124, 196, 217, 0.0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.moveTo(0, -5 * scale);
    ctx.lineTo(s * 0.46, -6.5 * scale);
    ctx.lineTo(s * 0.46, 6.5 * scale);
    ctx.lineTo(0, 5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Solar incidence ray
    ctx.strokeStyle = 'rgba(226, 184, 107, 0.42)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + cosS * (s * 0.47), cy + sinS * (s * 0.47));
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw analytical orbit projections
    for (const inst of this.system.bodies) {
      if (inst.data.semiMajorAxis <= 0) continue;
      if (inst.data.isHidden && !anomalyDiscovered) continue;

      ctx.strokeStyle =
        inst.data.id === selectedId
          ? 'rgba(226, 184, 107, 0.58)'
          : inst.data.isHidden
            ? 'rgba(226, 184, 107, 0.22)'
            : 'rgba(238, 242, 246, 0.15)';
      ctx.lineWidth = inst.data.id === selectedId ? 1.2 : 0.8;
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const theta = (i / steps) * Math.PI * 2;
        this.system.computeOrbitPositionAtAngle(inst.data, theta, this.tmpVec);
        const px = cx + this.tmpVec.x * scale;
        const py = cy + this.tmpVec.z * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Aurelia ring envelope
    ctx.strokeStyle = 'rgba(226, 184, 107, 0.28)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 10 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Plot interactive body dots
    this.plotted.length = 0;
    for (const inst of this.system.bodies) {
      const px = cx + inst.worldPos.x * scale;
      const py = cy + inst.worldPos.z * scale;
      const isSelected = inst.data.id === selectedId;
      const isDiscovered = discoveredIds.has(inst.data.id);

      // Hidden anomaly appears as a subtle pulsing gold blip on the star chart for attentive explorers
      if (inst.data.isHidden && !anomalyDiscovered) {
        const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(visualTime * 3.0));
        ctx.strokeStyle = `rgba(226, 184, 107, ${(pulse * 0.7).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 4.5 + pulse * 3.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(226, 184, 107, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, 2.0, 0, Math.PI * 2);
        ctx.fill();

        this.plotted.push({ id: inst.data.id, x: px, y: py, hitRadius: 13 });
        continue;
      }

      const dotR = inst.data.id === 'aurelia' ? 5.2 : Math.max(2.6, inst.data.radius * 1.15);

      if (isSelected) {
        ctx.strokeStyle = '#E2B86B';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, dotR + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = inst.data.accentColor;
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();

      // Index micro-label
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = isSelected
        ? '#E2B86B'
        : isDiscovered
          ? 'rgba(238, 242, 246, 0.76)'
          : 'rgba(238, 242, 246, 0.45)';
      ctx.fillText(inst.data.index, px + dotR + 4, py + 3);

      this.plotted.push({
        id: inst.data.id,
        x: px,
        y: py,
        hitRadius: Math.max(dotR + 9, 13),
      });
    }
  }

  public dispose(): void {
    this.canvas.removeEventListener('click', this.handleClick);
  }
}
