import './styles/main.css';
import { UniverseEngine } from './engine/UniverseEngine';
import { HUDController } from './ui/HUDController';

function checkWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function showFatalFallback(message: string): void {
  const preloader = document.getElementById('preloader');
  if (preloader) preloader.classList.add('is-hidden');

  const fallback = document.getElementById('error-fallback');
  const errorMsg = document.getElementById('error-message');
  if (errorMsg) errorMsg.textContent = message;
  if (fallback) fallback.hidden = false;
}

function updateLoader(pct: number, statusText: string): void {
  const fill = document.getElementById('preloader-fill');
  const status = document.getElementById('preloader-status');
  if (fill) fill.style.width = `${pct}%`;
  if (status) status.textContent = statusText;
}

function bootstrap(): void {
  const retryBtn = document.getElementById('btn-retry-webgl');
  retryBtn?.addEventListener('click', () => window.location.reload());

  if (!checkWebGLSupport()) {
    showFatalFallback(
      'WebGL is unavailable or disabled in this browser environment. Enable hardware acceleration or open ATLAS in a WebGL-compatible browser.'
    );
    return;
  }

  const mountEl = document.getElementById('canvas-mount');
  const reticleLayerEl = document.getElementById('reticle-layer');
  const constellationCanvasEl = document.getElementById('constellation-canvas') as HTMLCanvasElement | null;
  const preloaderEl = document.getElementById('preloader');

  if (!mountEl || !reticleLayerEl || !constellationCanvasEl) {
    showFatalFallback('Required application viewport containers could not be mounted.');
    return;
  }

  updateLoader(38, 'SYNTHESIZING PROCEDURAL WORLDS');

  let engine: UniverseEngine | null = null;
  let hud: HUDController | null = null;

  try {
    engine = new UniverseEngine(mountEl, reticleLayerEl, constellationCanvasEl, {
      onSelectBody: (bodyId) => hud?.handleBodySelected(bodyId),
      onEclipseStateChange: (status) => hud?.handleEclipseChange(status),
      onCinemaStateChange: (active, bodyId) => hud?.handleCinemaChange(active, bodyId),
      onFrameTick: (simTime, visualTime) => hud?.handleFrameTick(simTime, visualTime),
      onWebGLError: (message) => showFatalFallback(message),
    });

    hud = new HUDController(engine);

    updateLoader(76, 'COMPILING ATMOSPHERIC SHADERS');

    // Allow loader bar to paint cleanly, then compile shaders & reveal living universe
    window.requestAnimationFrame(() => {
      try {
        engine?.precompileAndStart();
        updateLoader(100, 'OBSERVATORY ONLINE');

        window.setTimeout(() => {
          preloaderEl?.classList.add('is-hidden');
        }, 320);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected WebGL compilation error.';
        showFatalFallback(`Shader initialization failed: ${msg}`);
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected graphics initialization error.';
    showFatalFallback(`Unable to initialize 3D universe: ${msg}`);
  }

  window.addEventListener('beforeunload', () => {
    hud?.dispose();
    engine?.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
