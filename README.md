# ATLAS — A Living Universe of Exploration

An interactive 3D WebGL planetary observatory crafted with Three.js, custom GLSL procedural shaders, analytical orbital mechanics, and a minimalist astronomical HUD.

## Experience Highlights

- **Procedural Central World (`Aurelia`)**: Real-time GLSL multi-biome terrain with 3-tap finite-difference alpine normal relief, animated ocean specular glints, Coriolis-warped cloud deck, twilight Rayleigh/Mie atmospheric scattering, nocturnal geothermal/archive veins, polar magnetospheric aurora curtains, and a resonant planetary ring system with curved planetary shadow projection.
- **Distinct Orbiting Celestial Bodies**: Five unique custom-shader worlds (`Thalassa`, `Vulcanis`, `Zephyra`, `Sylvaris`, `Obsidia`) on inclined elliptical Keplerian orbits—each with its own atmospheric rim, dynamic fading orbital wake, live telemetry profile, and bespoke visual phenomena (Voronoi cryo-fractures, turbulent incandescent lava rivers, banded gas-giant Great Storm vortex & icy ringlet, nocturnal bioluminescent canopy, and an anti-solar ionized comet tail).
- **Real-Time Analytical Eclipse Physics**: Exact ray-sphere umbra/penumbra occlusion casts moving circular solar eclipse shadows from orbiting moons across Aurelia's oceans and clouds, and renders coppery blood-red lunar eclipses when moons enter Aurelia's shadow cone. Includes one-click **Align Solar Eclipse (`E`)**.
- **Interactive Constellation & Ephemeris Chart (`M`)**: Toggles 3D orbital ellipse overlays, radial telemetry vectors, and a clickable 2D Polar Star Chart displaying live orbits, the Solis-IX incidence vector, and Aurelia's shadow corridor.
- **Hidden Gravitational Anomaly (`Vespers-0`)**: Survey all six primary worlds—or spot its faint pulsing gravitational-lensing signature in deep space / on the Constellation Chart—to uncover an uncatalogued obsidian-and-brass harmonic relic.
- **Cinematic Tour Mode (`C`) & Procedural Soundscape (`S`)**: Autonomous damped camera choreography with letterbox framing, paired with an optional zero-asset Web Audio API harmonic space synthesizer.

## Controls

| Input | Action |
| --- | --- |
| Drag / Single-finger touch | Orbit and inspect freely |
| Scroll / Two-finger pinch | Smooth logarithmic zoom |
| Click / Tap celestial body | Focus camera and inspect scientific dossier |
| `Space` | Pause / resume orbital motion |
| `←` / `→` or `1`–`7` | Navigate between celestial bodies |
| `M` | Toggle Constellation Chart & 3D orbital overlay |
| `E` | Align next Solar Eclipse |
| `C` | Toggle Cinematic Tour mode |
| `S` | Toggle procedural ambient soundscape |
| `R` / `Esc` | Reset camera overview / close inspector |
| `?` | Open Controls & Exploration manual |

## Running Locally

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

### Production Build

```bash
npm run build
npm run preview
```

## Architecture

- `src/shaders/` — Procedural GLSL simplex/Voronoi/ridged noise, analytical spherical shadow occlusion, Aurelia multi-layer shaders, bespoke world shaders, deep-space nebula & starfield shaders, and a custom ACES cinema post-processing pass.
- `src/engine/` — `UniverseEngine` (Three.js WebGL2/WebGL renderer + selective `UnrealBloomPass`), `CelestialSystem` (Keplerian orbits, trails, eclipse math), `Environment` (nebula skybox, layered parallax starfield, Solis-IX beacon), `CameraRig` (damped spherical orbit + touch + cinematic tour), and `SoundEngine` (Web Audio synthesizer).
- `src/ui/` — `HUDController`, `ReticleOverlay` (3D-to-2D projected targeting brackets), and `ConstellationMap` (2D interactive polar orrery).
- `src/data/celestialData.ts` — Scientific profiles, atmospheric compositions, and orbital mechanics parameters.
