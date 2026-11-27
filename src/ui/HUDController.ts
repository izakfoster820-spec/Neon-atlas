import * as THREE from 'three';
import { CELESTIAL_BODIES, CelestialBodyData, PRIMARY_BODY_IDS } from '../data/celestialData';
import { EclipseStatus } from '../engine/CelestialSystem';
import { UniverseEngine } from '../engine/UniverseEngine';

const SPEED_PRESETS = [0.25, 0.5, 1.0, 2.5, 5.0];

/**
 * Orchestrates all minimalist HUD controls, scientific body inspector drawer,
 * live telemetry readouts, keyboard shortcuts, discovery progression, and Easter Egg alerts.
 */
export class HUDController {
  private engine: UniverseEngine;

  // DOM References
  private viewportEl: HTMLElement;
  private epochEl: HTMLElement;
  private coordsEl: HTMLElement;
  private discoveryEl: HTMLElement;
  private eventBannerEl: HTMLElement;
  private eventBannerTextEl: HTMLElement;
  private eventActionBtn: HTMLButtonElement;

  private audioBtn: HTMLButtonElement;
  private constellationBtn: HTMLButtonElement;
  private eclipseBtn: HTMLButtonElement;
  private cinemaBtn: HTMLButtonElement;
  private resetBtn: HTMLButtonElement;
  private helpBtn: HTMLButtonElement;
  private coordsSecretBtn: HTMLButtonElement;

  private constellationPanelEl: HTMLElement;
  private closeChartBtn: HTMLButtonElement;

  private inspectorEl: HTMLElement;
  private closeInspectorBtn: HTMLButtonElement;
  private inspectorIndexEl: HTMLElement;
  private inspectorClassEl: HTMLElement;
  private inspectorNameEl: HTMLElement;
  private inspectorDesignationEl: HTMLElement;
  private inspectorDescEl: HTMLElement;
  private inspectorAtmoPressureEl: HTMLElement;
  private inspectorAtmoBarEl: HTMLElement;
  private inspectorAtmoLegendEl: HTMLElement;
  private inspectorStatusEl: HTMLElement;
  private inspectorMetricsEl: HTMLElement;
  private inspectorEclipseEl: HTMLElement;
  private liveDistEl: HTMLElement;
  private livePhaseEl: HTMLElement;
  private liveVelEl: HTMLElement;
  private inspectorPrevBtn: HTMLButtonElement;
  private inspectorOverviewBtn: HTMLButtonElement;
  private inspectorNextBtn: HTMLButtonElement;

  private bodyRailEl: HTMLElement;
  private prevBodyBtn: HTMLButtonElement;
  private nextBodyBtn: HTMLButtonElement;
  private playPauseBtn: HTMLButtonElement;
  private speedSlider: HTMLInputElement;
  private speedCycleBtn: HTMLButtonElement;

  private cinemaIndexEl: HTMLElement;
  private cinemaTitleEl: HTMLElement;
  private cinemaSubtitleEl: HTMLElement;
  private exitCinemaBtn: HTMLButtonElement;

  private helpModalEl: HTMLElement;
  private closeHelpBtn: HTMLButtonElement;

  // State
  private lastTelemetryUpdate = 0;
  private anomalyPromptShown = false;
  private coordsClickCount = 0;
  private coordsClickTimer: number | null = null;
  private secretBuffer = '';
  private activeBannerPriority: 'none' | 'eclipse' | 'anomaly' = 'none';

  constructor(engine: UniverseEngine) {
    this.engine = engine;

    this.viewportEl = this.mustGet('viewport');
    this.epochEl = this.mustGet('hud-epoch');
    this.coordsEl = this.mustGet('hud-coords');
    this.discoveryEl = this.mustGet('hud-discovery');
    this.eventBannerEl = this.mustGet('event-banner');
    this.eventBannerTextEl = this.mustGet('event-banner-text');
    this.eventActionBtn = this.mustGet('btn-event-action') as HTMLButtonElement;

    this.audioBtn = this.mustGet('btn-audio') as HTMLButtonElement;
    this.constellationBtn = this.mustGet('btn-constellation') as HTMLButtonElement;
    this.eclipseBtn = this.mustGet('btn-eclipse') as HTMLButtonElement;
    this.cinemaBtn = this.mustGet('btn-cinema') as HTMLButtonElement;
    this.resetBtn = this.mustGet('btn-reset') as HTMLButtonElement;
    this.helpBtn = this.mustGet('btn-help') as HTMLButtonElement;
    this.coordsSecretBtn = this.mustGet('btn-coords-secret') as HTMLButtonElement;

    this.constellationPanelEl = this.mustGet('constellation-panel');
    this.closeChartBtn = this.mustGet('btn-close-chart') as HTMLButtonElement;

    this.inspectorEl = this.mustGet('inspector-drawer');
    this.closeInspectorBtn = this.mustGet('btn-close-inspector') as HTMLButtonElement;
    this.inspectorIndexEl = this.mustGet('inspector-index');
    this.inspectorClassEl = this.mustGet('inspector-class');
    this.inspectorNameEl = this.mustGet('inspector-name');
    this.inspectorDesignationEl = this.mustGet('inspector-designation');
    this.inspectorDescEl = this.mustGet('inspector-description');
    this.inspectorAtmoPressureEl = this.mustGet('inspector-atmo-pressure');
    this.inspectorAtmoBarEl = this.mustGet('inspector-atmo-bar');
    this.inspectorAtmoLegendEl = this.mustGet('inspector-atmo-legend');
    this.inspectorStatusEl = this.mustGet('inspector-status-badge');
    this.inspectorMetricsEl = this.mustGet('inspector-metrics');
    this.inspectorEclipseEl = this.mustGet('inspector-eclipse-state');
    this.liveDistEl = this.mustGet('live-distance');
    this.livePhaseEl = this.mustGet('live-phase');
    this.liveVelEl = this.mustGet('live-velocity');
    this.inspectorPrevBtn = this.mustGet('btn-inspector-prev') as HTMLButtonElement;
    this.inspectorOverviewBtn = this.mustGet('btn-inspector-overview') as HTMLButtonElement;
    this.inspectorNextBtn = this.mustGet('btn-inspector-next') as HTMLButtonElement;

    this.bodyRailEl = this.mustGet('body-rail');
    this.prevBodyBtn = this.mustGet('btn-prev-body') as HTMLButtonElement;
    this.nextBodyBtn = this.mustGet('btn-next-body') as HTMLButtonElement;
    this.playPauseBtn = this.mustGet('btn-play-pause') as HTMLButtonElement;
    this.speedSlider = this.mustGet('speed-slider') as HTMLInputElement;
    this.speedCycleBtn = this.mustGet('btn-speed-cycle') as HTMLButtonElement;

    this.cinemaIndexEl = this.mustGet('cinema-index');
    this.cinemaTitleEl = this.mustGet('cinema-title');
    this.cinemaSubtitleEl = this.mustGet('cinema-subtitle');
    this.exitCinemaBtn = this.mustGet('btn-exit-cinema') as HTMLButtonElement;

    this.helpModalEl = this.mustGet('help-modal');
    this.closeHelpBtn = this.mustGet('btn-close-help') as HTMLButtonElement;

    this.renderBodyRail();
    this.updateDiscoveryCounter();
    this.bindEvents();
  }

  private mustGet(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required HUD element #${id}`);
    return el;
  }

  private getNavigableBodies(): CelestialBodyData[] {
    return CELESTIAL_BODIES.filter((b) => !b.isHidden || this.engine.anomalyDiscovered);
  }

  private renderBodyRail(): void {
    const list = this.getNavigableBodies();
    this.bodyRailEl.innerHTML = '';

    for (const body of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'body-tab';
      btn.id = `tab-body-${body.id}`;
      btn.setAttribute('role', 'tab');
      btn.dataset.bodyId = body.id;

      if (body.isHidden) btn.classList.add('is-anomaly');
      if (this.engine.selectedBodyId === body.id) {
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
      } else {
        btn.setAttribute('aria-selected', 'false');
      }
      if (this.engine.discoveredIds.has(body.id)) {
        btn.classList.add('is-discovered');
      }

      btn.innerHTML = `
        <span class="body-tab-dot" style="background:${body.accentColor};color:${body.accentColor}"></span>
        <span class="body-tab-index">${body.index}</span>
        <span class="body-tab-name">${body.name}</span>
      `;
      btn.addEventListener('click', () => this.engine.selectBody(body.id, true));
      this.bodyRailEl.appendChild(btn);
    }
  }

  private bindEvents(): void {
    this.audioBtn.addEventListener('click', () => this.toggleAudio());
    this.constellationBtn.addEventListener('click', () => this.toggleConstellation());
    this.closeChartBtn.addEventListener('click', () => this.setConstellation(false));
    this.eclipseBtn.addEventListener('click', () => this.triggerEclipseAlignment());
    this.cinemaBtn.addEventListener('click', () => this.toggleCinema());
    this.exitCinemaBtn.addEventListener('click', () => this.setCinema(false));
    this.resetBtn.addEventListener('click', () => this.engine.resetCamera());
    this.helpBtn.addEventListener('click', () => this.toggleHelpModal());
    this.closeHelpBtn.addEventListener('click', () => this.setHelpModal(false));

    this.helpModalEl.addEventListener('click', (e) => {
      if (e.target === this.helpModalEl) this.setHelpModal(false);
    });

    this.closeInspectorBtn.addEventListener('click', () => this.engine.closeSelection());
    this.inspectorPrevBtn.addEventListener('click', () => this.stepBody(-1));
    this.inspectorNextBtn.addEventListener('click', () => this.stepBody(1));
    this.inspectorOverviewBtn.addEventListener('click', () => this.engine.resetCamera());

    this.prevBodyBtn.addEventListener('click', () => this.stepBody(-1));
    this.nextBodyBtn.addEventListener('click', () => this.stepBody(1));

    this.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
    this.speedSlider.addEventListener('input', () => {
      const val = parseFloat(this.speedSlider.value);
      this.applySpeed(val);
    });
    this.speedCycleBtn.addEventListener('click', () => this.cycleSpeedPreset());

    // Subtle observatory Easter Egg trigger: triple-click coordinates
    this.coordsSecretBtn.addEventListener('click', () => {
      this.coordsClickCount++;
      if (this.coordsClickTimer !== null) window.clearTimeout(this.coordsClickTimer);
      this.coordsClickTimer = window.setTimeout(() => {
        this.coordsClickCount = 0;
      }, 900);
      if (this.coordsClickCount >= 3) {
        this.coordsClickCount = 0;
        this.engine.selectBody('vespers', true);
      }
    });

    window.addEventListener('keydown', this.handleKeyDown);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      if (e.key === 'Escape') target.blur();
      return;
    }

    // Secret keyword detection ("atlas") to lock hidden anomaly
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      this.secretBuffer = (this.secretBuffer + e.key.toLowerCase()).slice(-5);
      if (this.secretBuffer === 'atlas') {
        this.secretBuffer = '';
        this.engine.selectBody('vespers', true);
        return;
      }
    }

    switch (e.key) {
      case ' ':
        e.preventDefault();
        this.togglePlayPause();
        break;
      case 'ArrowRight':
        e.preventDefault();
        this.stepBody(1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        this.stepBody(-1);
        break;
      case 'r':
      case 'R':
        this.engine.resetCamera();
        break;
      case 'c':
      case 'C':
        this.toggleCinema();
        break;
      case 'm':
      case 'M':
        this.toggleConstellation();
        break;
      case 'e':
      case 'E':
        this.triggerEclipseAlignment();
        break;
      case 's':
      case 'S':
        this.toggleAudio();
        break;
      case '?':
        this.toggleHelpModal();
        break;
      case 'Escape':
        if (!this.helpModalEl.hidden) {
          this.setHelpModal(false);
        } else if (this.engine.cameraRig.isCinematic()) {
          this.setCinema(false);
        } else if (this.engine.selectedBodyId) {
          this.engine.closeSelection();
        } else if (this.engine.constellationMode) {
          this.setConstellation(false);
        }
        break;
      default: {
        const num = parseInt(e.key, 10);
        if (num >= 1 && num <= 7) {
          const list = this.getNavigableBodies();
          const body = list[num - 1];
          if (body) this.engine.selectBody(body.id, true);
        }
      }
    }
  };

  public stepBody(delta: number): void {
    const list = this.getNavigableBodies();
    if (list.length === 0) return;

    const currentId = this.engine.selectedBodyId ?? this.engine.trackedBodyId ?? list[0].id;
    const idx = list.findIndex((b) => b.id === currentId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    this.engine.selectBody(list[nextIdx].id, true);
  }

  private toggleAudio(): void {
    const active = this.engine.sound.toggle();
    this.audioBtn.setAttribute('aria-pressed', String(active));
  }

  private toggleConstellation(): void {
    this.setConstellation(!this.engine.constellationMode);
  }

  private setConstellation(enabled: boolean): void {
    this.engine.setConstellationMode(enabled);
    this.constellationBtn.setAttribute('aria-pressed', String(enabled));
    this.constellationPanelEl.hidden = !enabled;
  }

  private triggerEclipseAlignment(): void {
    this.engine.alignNextSolarEclipse();
    this.playPauseBtn.setAttribute('aria-pressed', 'false');
    this.playPauseBtn.setAttribute('aria-label', 'Pause orbital motion');
    this.showBanner('eclipse', 'ALIGNING SOLAR ECLIPSE · THALASSA CONJUNCTION');
  }

  private toggleCinema(): void {
    this.setCinema(!this.engine.cameraRig.isCinematic());
  }

  private setCinema(enabled: boolean): void {
    this.engine.setCinematicMode(enabled);
    this.cinemaBtn.setAttribute('aria-pressed', String(enabled));
    this.viewportEl.classList.toggle('is-cinematic', enabled);
  }

  private togglePlayPause(): void {
    const nextPaused = !this.engine.isSimulationPaused();
    this.engine.setPaused(nextPaused);
    this.playPauseBtn.setAttribute('aria-pressed', String(nextPaused));
    this.playPauseBtn.setAttribute('aria-label', nextPaused ? 'Resume orbital motion' : 'Pause orbital motion');
  }

  private applySpeed(val: number): void {
    this.engine.setSpeed(val);
    this.speedSlider.value = val.toFixed(1);
    this.speedCycleBtn.textContent = `${val < 1 ? val.toFixed(2).replace(/0$/, '') : val.toFixed(1)}×`;
  }

  private cycleSpeedPreset(): void {
    const curr = this.engine.getSpeed();
    const next = SPEED_PRESETS.find((p) => p > curr + 0.05) ?? SPEED_PRESETS[0];
    this.applySpeed(next);
  }

  private toggleHelpModal(): void {
    this.setHelpModal(this.helpModalEl.hidden);
  }

  private setHelpModal(open: boolean): void {
    this.helpModalEl.hidden = !open;
    this.helpBtn.setAttribute('aria-pressed', String(open));
  }

  // =========================================================================
  // Callbacks invoked by UniverseEngine
  // =========================================================================

  public handleBodySelected(bodyId: string | null): void {
    this.renderBodyRail();
    this.updateDiscoveryCounter();

    if (!bodyId) {
      this.inspectorEl.classList.remove('is-open');
      this.inspectorEl.setAttribute('aria-hidden', 'true');
      return;
    }

    const body = CELESTIAL_BODIES.find((b) => b.id === bodyId);
    if (!body) return;

    this.populateInspector(body);
    this.inspectorEl.classList.add('is-open');
    this.inspectorEl.setAttribute('aria-hidden', 'false');

    // Scroll active tab neatly into view on compact screens
    const activeTab = document.getElementById(`tab-body-${body.id}`);
    activeTab?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

    // Trigger anomaly discovery alert once all 6 primary worlds have been visited
    const allPrimaryVisited = PRIMARY_BODY_IDS.every((id) => this.engine.discoveredIds.has(id));
    if (allPrimaryVisited && !this.engine.anomalyDiscovered && !this.anomalyPromptShown) {
      this.anomalyPromptShown = true;
      this.showBanner('anomaly', 'ANOMALOUS SIGNAL DETECTED · SECTOR 07', 'LOCK SIGNAL', () => {
        this.engine.selectBody('vespers', true);
      });
    } else if (body.id === 'vespers') {
      this.showBanner('anomaly', 'ANOMALY ARCHIVED · VESPERS-0 HARMONIC LOCK');
      window.setTimeout(() => {
        if (this.activeBannerPriority === 'anomaly') this.hideBanner();
      }, 5200);
    }
  }

  public handleEclipseChange(status: EclipseStatus): void {
    if (this.activeBannerPriority === 'anomaly') return;

    if (status.type === 'solar' && status.bodyName) {
      this.showBanner('eclipse', `SOLAR ECLIPSE IN PROGRESS · ${status.bodyName.toUpperCase()} TRANSIT`);
    } else if (status.type === 'lunar' && status.bodyName) {
      this.showBanner('eclipse', `LUNAR BLOOD ECLIPSE · ${status.bodyName.toUpperCase()} IN UMBRA`);
    } else if (this.activeBannerPriority === 'eclipse') {
      this.hideBanner();
    }
  }

  public handleCinemaChange(active: boolean, bodyId: string): void {
    this.cinemaBtn.setAttribute('aria-pressed', String(active));
    this.viewportEl.classList.toggle('is-cinematic', active);
    if (!active) return;

    if (bodyId === 'overview') {
      this.cinemaIndexEl.textContent = 'SYSTEM';
      this.cinemaTitleEl.textContent = 'ATLAS Observatory';
      this.cinemaSubtitleEl.textContent = 'Complete Orbital Architecture';
      return;
    }

    const body = CELESTIAL_BODIES.find((b) => b.id === bodyId);
    if (body) {
      this.cinemaIndexEl.textContent = `BODY ${body.index}`;
      this.cinemaTitleEl.textContent = body.name;
      this.cinemaSubtitleEl.textContent = body.designation;
    }
  }

  public handleFrameTick(simTime: number, visualTime: number): void {
    // Throttle DOM telemetry updates to ~6Hz for smooth zero-jank rendering
    if (visualTime - this.lastTelemetryUpdate < 0.16) return;
    this.lastTelemetryUpdate = visualTime;

    // Live astronomical epoch clock
    const epochVal = (4029.14 + simTime * 0.012).toFixed(2);
    this.epochEl.textContent = `EP ${epochVal}`;

    // Subtle live Right Ascension readout reflecting camera azimuth
    const camPos = this.engine.camera.position;
    const raHours = ((Math.atan2(camPos.z, camPos.x) / (Math.PI * 2) + 1) % 1) * 24;
    const h = Math.floor(raHours);
    const m = Math.floor((raHours - h) * 60);
    const dec = Math.round(
      THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(camPos.y / Math.max(camPos.length(), 0.01), -1, 1)))
    );
    const decSign = dec >= 0 ? '+' : '−';
    this.coordsEl.textContent = `RA ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m · DEC ${decSign}${Math.abs(dec)}°`;

    // Live telemetry inside open Inspector Drawer
    if (this.engine.selectedBodyId) {
      const live = this.engine.system.getLiveTelemetry(this.engine.selectedBodyId);
      if (live) {
        this.liveDistEl.textContent = live.distanceMm > 0 ? `${live.distanceMm.toFixed(1)} Mm` : '0.0 Mm';
        this.livePhaseEl.textContent = `${live.illuminationPct}%`;
        this.liveVelEl.textContent = `${live.velocityKms.toFixed(1)} km/s`;
        this.inspectorEclipseEl.textContent = live.eclipseLabel;
      }
    }
  }

  private populateInspector(body: CelestialBodyData): void {
    this.inspectorIndexEl.textContent = body.isHidden ? 'ANOMALY 07' : `BODY ${body.index}`;
    this.inspectorClassEl.textContent = body.classification;
    this.inspectorNameEl.textContent = body.name;
    this.inspectorDesignationEl.textContent = body.designation;
    this.inspectorDescEl.textContent = body.description;
    this.inspectorAtmoPressureEl.textContent = body.profile.pressure;
    this.inspectorStatusEl.textContent = body.isHidden ? 'HARMONIC LOCK' : 'ORBITAL LOCK';

    // Atmospheric proportional bar + chemical legend
    this.inspectorAtmoBarEl.innerHTML = body.atmosphere
      .map(
        (comp) =>
          `<span class="atmo-segment" style="width:${comp.percentage}%;background:${comp.color}" title="${comp.name} ${comp.percentage}%"></span>`
      )
      .join('');

    this.inspectorAtmoLegendEl.innerHTML = body.atmosphere
      .map(
        (comp) =>
          `<span class="atmo-item"><span class="atmo-swatch" style="background:${comp.color}"></span>${comp.formula} ${comp.percentage.toFixed(1)}%</span>`
      )
      .join('');

    // Scientific telemetry grid
    const metrics: [string, string][] = [
      ['Mean Radius', body.profile.radiusKm],
      ['Mass', body.profile.mass],
      ['Orbital Period', body.profile.orbitalPeriod],
      ['Surface Temp', body.profile.surfaceTemp],
      ['Surface Gravity', body.profile.gravity],
      ['Axial Tilt', body.profile.axialTilt],
    ];
    this.inspectorMetricsEl.innerHTML = metrics
      .map(
        ([label, value]) =>
          `<div class="metric-cell"><dt class="metric-label">${label}</dt><dd class="metric-value">${value}</dd></div>`
      )
      .join('');
  }

  private updateDiscoveryCounter(): void {
    const primaryCount = PRIMARY_BODY_IDS.filter((id) => this.engine.discoveredIds.has(id)).length;
    if (this.engine.anomalyDiscovered) {
      this.discoveryEl.textContent = `${String(primaryCount + 1).padStart(2, '0')} / 07 ARCHIVED · Ω`;
    } else {
      this.discoveryEl.textContent = `${String(primaryCount).padStart(2, '0')} / 06 ARCHIVED`;
    }
  }

  private showBanner(
    priority: 'eclipse' | 'anomaly',
    text: string,
    actionLabel?: string,
    actionHandler?: () => void
  ): void {
    this.activeBannerPriority = priority;
    this.eventBannerTextEl.textContent = text;
    this.eventBannerEl.hidden = false;

    if (actionLabel && actionHandler) {
      this.eventActionBtn.textContent = actionLabel;
      this.eventActionBtn.hidden = false;
      this.eventActionBtn.onclick = () => {
        actionHandler();
        this.hideBanner();
      };
    } else {
      this.eventActionBtn.hidden = true;
      this.eventActionBtn.onclick = null;
    }
  }

  private hideBanner(): void {
    this.activeBannerPriority = 'none';
    this.eventBannerEl.hidden = true;
    this.eventActionBtn.hidden = true;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
