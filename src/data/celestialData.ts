export interface AtmosphereComponent {
  formula: string;
  name: string;
  percentage: number;
  color: string;
}

export interface ScientificProfile {
  radiusKm: string;
  mass: string;
  orbitalPeriod: string;
  surfaceTemp: string;
  gravity: string;
  axialTilt: string;
  pressure: string;
  eccentricity: string;
}

export type CelestialShaderType =
  | 'aurelia'
  | 'thalassa'
  | 'vulcanis'
  | 'zephyra'
  | 'sylvaris'
  | 'obsidia'
  | 'vespers';

export interface CelestialBodyData {
  id: string;
  index: string;
  name: string;
  designation: string;
  classification: string;
  shaderType: CelestialShaderType;
  description: string;
  accentColor: string;
  trailColor: string;
  atmosphereColor: string;
  radius: number; // Scene units
  semiMajorAxis: number; // 0 for central world
  eccentricity: number;
  inclinationDeg: number;
  ascendingNodeDeg: number;
  orbitalSpeed: number; // rad / sim-sec
  initialPhase: number; // rad
  axialTiltDeg: number;
  rotationSpeed: number; // rad / sec
  focusDistanceMultiplier: number;
  minZoomMultiplier: number;
  hasRings?: boolean;
  ringInner?: number;
  ringOuter?: number;
  isHidden?: boolean;
  audioFreqHz: number;
  distanceScaleMm: number; // Scale factor from scene units to Mm
  velocityScaleKms: number; // Base orbital velocity in km/s
  atmosphere: AtmosphereComponent[];
  profile: ScientificProfile;
}

/**
 * Fixed distant stellar light source vector (Solis-IX).
 * Chosen for sculptural 3/4 rim-and-terminator lighting across Aurelia and its rings.
 */
export const SUN_DIRECTION: readonly [number, number, number] = [0.85, 0.17, 0.50];

export const CELESTIAL_BODIES: CelestialBodyData[] = [
  {
    id: 'aurelia',
    index: '01',
    name: 'Aurelia',
    designation: 'ATLAS-I · Primary Oceanic Tectonic Archive',
    classification: 'SUPER-TERRESTRIAL',
    shaderType: 'aurelia',
    description:
      'A deep-ocean super-terrestrial world ringed by resonant silicate ice. Geothermal fracture networks illuminate its night hemisphere while polar magnetospheric curtains shimmer beneath a nitrogen-oxygen sky.',
    accentColor: '#7CC4D9',
    trailColor: '#7CC4D9',
    atmosphereColor: '#5EB4DC',
    radius: 5.0,
    semiMajorAxis: 0,
    eccentricity: 0,
    inclinationDeg: 0,
    ascendingNodeDeg: 0,
    orbitalSpeed: 0,
    initialPhase: 0,
    axialTiltDeg: 14.5,
    rotationSpeed: 0.042,
    focusDistanceMultiplier: 3.9,
    minZoomMultiplier: 1.55,
    hasRings: true,
    ringInner: 7.1,
    ringOuter: 13.0,
    audioFreqHz: 65.41, // C2
    distanceScaleMm: 0,
    velocityScaleKms: 0,
    atmosphere: [
      { formula: 'N₂', name: 'Nitrogen', percentage: 71.4, color: '#6DAAC4' },
      { formula: 'O₂', name: 'Oxygen', percentage: 23.8, color: '#9BD2DF' },
      { formula: 'Ar', name: 'Argon', percentage: 3.6, color: '#D8B572' },
      { formula: 'H₂O', name: 'Vapor', percentage: 1.2, color: '#E4EDF2' },
    ],
    profile: {
      radiusKm: '9,420 km',
      mass: '2.84 M⊕',
      orbitalPeriod: 'Primary Anchor',
      surfaceTemp: '286 K (13 °C)',
      gravity: '12.6 m/s²',
      axialTilt: '14.5°',
      pressure: '1.38 bar',
      eccentricity: '0.000',
    },
  },
  {
    id: 'thalassa',
    index: '02',
    name: 'Thalassa',
    designation: 'ATLAS-Ib · Pelagic Cryo-Shell Satellite',
    classification: 'GLACIAL OCEAN MOON',
    shaderType: 'thalassa',
    description:
      'Shepherding the outer margin of Aurelia’s ring plane, Thalassa’s fractured ice lithosphere flexes under intense tidal shear, venting translucent cryovolcanic vapor along luminescent teal ridge lines.',
    accentColor: '#8ED8E3',
    trailColor: '#67BACB',
    atmosphereColor: '#86D5E6',
    radius: 1.38,
    semiMajorAxis: 16.4,
    eccentricity: 0.03,
    inclinationDeg: 3.2,
    ascendingNodeDeg: 18,
    orbitalSpeed: 0.27,
    initialPhase: 2.15,
    axialTiltDeg: 4.1,
    rotationSpeed: 0.09,
    focusDistanceMultiplier: 4.5,
    minZoomMultiplier: 1.9,
    audioFreqHz: 82.41, // E2
    distanceScaleMm: 18.4,
    velocityScaleKms: 14.8,
    atmosphere: [
      { formula: 'H₂O', name: 'Water Vapor', percentage: 64.0, color: '#8ED8E3' },
      { formula: 'O₂', name: 'Radiolytic O₂', percentage: 28.5, color: '#C1E6EE' },
      { formula: 'CO₂', name: 'Carbon Dioxide', percentage: 7.5, color: '#9AA8B5' },
    ],
    profile: {
      radiusKm: '2,180 km',
      mass: '0.041 M⊕',
      orbitalPeriod: '4.12 days',
      surfaceTemp: '118 K (−155 °C)',
      gravity: '1.92 m/s²',
      axialTilt: '4.1°',
      pressure: '0.004 bar',
      eccentricity: '0.030',
    },
  },
  {
    id: 'vulcanis',
    index: '03',
    name: 'Vulcanis',
    designation: 'ATLAS-Ic · Tidally Heated Basalt Forge',
    classification: 'PYROCLASTIC WORLD',
    shaderType: 'vulcanis',
    description:
      'Locked in an eccentric resonance with Thalassa, Vulcanis kneads its silicate mantle into restless rivers of incandescent basalt. Its sulfur-ash veil glows embers-deep even when eclipsed inside Aurelia’s umbra.',
    accentColor: '#E8834A',
    trailColor: '#D9723B',
    atmosphereColor: '#DF6D36',
    radius: 1.68,
    semiMajorAxis: 22.8,
    eccentricity: 0.11,
    inclinationDeg: -6.4,
    ascendingNodeDeg: 122,
    orbitalSpeed: 0.185,
    initialPhase: 0.92,
    axialTiltDeg: 7.8,
    rotationSpeed: 0.068,
    focusDistanceMultiplier: 4.4,
    minZoomMultiplier: 1.85,
    audioFreqHz: 73.42, // D2
    distanceScaleMm: 27.6,
    velocityScaleKms: 11.4,
    atmosphere: [
      { formula: 'SO₂', name: 'Sulfur Dioxide', percentage: 68.2, color: '#E8834A' },
      { formula: 'CO₂', name: 'Carbon Dioxide', percentage: 24.4, color: '#B57B5A' },
      { formula: 'SiO', name: 'Silicate Ash', percentage: 7.4, color: '#6E6966' },
    ],
    profile: {
      radiusKm: '3,040 km',
      mass: '0.16 M⊕',
      orbitalPeriod: '8.74 days',
      surfaceTemp: '742 K (469 °C)',
      gravity: '4.18 m/s²',
      axialTilt: '7.8°',
      pressure: '0.62 bar',
      eccentricity: '0.110',
    },
  },
  {
    id: 'zephyra',
    index: '04',
    name: 'Zephyra',
    designation: 'ATLAS-Id · Banded Cerulean Sub-Giant',
    classification: 'ICE-GAS COMPANION',
    shaderType: 'zephyra',
    description:
      'A dense atmospheric sovereign banded by supersonic slate-teal and copper jet streams. Its persistent anticyclonic vortex rotates steadily within a whisper-thin ringlet of captured frost grains.',
    accentColor: '#A9C7D4',
    trailColor: '#7FA5B8',
    atmosphereColor: '#7EAEC9',
    radius: 2.75,
    semiMajorAxis: 31.2,
    eccentricity: 0.045,
    inclinationDeg: 5.5,
    ascendingNodeDeg: 245,
    orbitalSpeed: 0.125,
    initialPhase: 3.15,
    axialTiltDeg: 19.2,
    rotationSpeed: 0.11,
    focusDistanceMultiplier: 4.35,
    minZoomMultiplier: 1.85,
    hasRings: true,
    ringInner: 3.55,
    ringOuter: 5.25,
    audioFreqHz: 55.0, // A1
    distanceScaleMm: 42.1,
    velocityScaleKms: 8.6,
    atmosphere: [
      { formula: 'H₂', name: 'Hydrogen', percentage: 78.6, color: '#7CA8BF' },
      { formula: 'He', name: 'Helium', percentage: 17.8, color: '#C7CFD6' },
      { formula: 'CH₄', name: 'Methane', percentage: 2.8, color: '#4B7D96' },
      { formula: 'NH₃', name: 'Ammonia', percentage: 0.8, color: '#D4A570' },
    ],
    profile: {
      radiusKm: '18,900 km',
      mass: '14.2 M⊕',
      orbitalPeriod: '19.3 days',
      surfaceTemp: '164 K (−109 °C)',
      gravity: '10.8 m/s²',
      axialTilt: '19.2°',
      pressure: 'Deep Envelope',
      eccentricity: '0.045',
    },
  },
  {
    id: 'sylvaris',
    index: '05',
    name: 'Sylvaris',
    designation: 'ATLAS-Ie · Bioluminescent Archipelago World',
    classification: 'VERDANT BIOSPHERE',
    shaderType: 'sylvaris',
    description:
      'Shrouded in golden aerosol haze and high-altitude cirrus ribbons, Sylvaris harbors dense jade archipelagos whose nocturnal canopy radiates faint cyan-amber bioluminescence across its shadowed seas.',
    accentColor: '#69BFA0',
    trailColor: '#56A88B',
    atmosphereColor: '#76C9A8',
    radius: 1.92,
    semiMajorAxis: 39.8,
    eccentricity: 0.06,
    inclinationDeg: -9.8,
    ascendingNodeDeg: 52,
    orbitalSpeed: 0.088,
    initialPhase: 2.85,
    axialTiltDeg: 11.4,
    rotationSpeed: 0.056,
    focusDistanceMultiplier: 4.3,
    minZoomMultiplier: 1.8,
    audioFreqHz: 98.0, // G2
    distanceScaleMm: 58.3,
    velocityScaleKms: 6.7,
    atmosphere: [
      { formula: 'N₂', name: 'Nitrogen', percentage: 66.5, color: '#69BFA0' },
      { formula: 'O₂', name: 'Oxygen', percentage: 27.1, color: '#A1DFC7' },
      { formula: 'CO₂', name: 'Carbon Dioxide', percentage: 4.2, color: '#D8BD77' },
      { formula: 'Ne', name: 'Neon', percentage: 2.2, color: '#DCE5E1' },
    ],
    profile: {
      radiusKm: '5,680 km',
      mass: '0.82 M⊕',
      orbitalPeriod: '34.8 days',
      surfaceTemp: '294 K (21 °C)',
      gravity: '8.74 m/s²',
      axialTilt: '11.4°',
      pressure: '1.64 bar',
      eccentricity: '0.060',
    },
  },
  {
    id: 'obsidia',
    index: '06',
    name: 'Obsidia',
    designation: 'ATLAS-If · Crystalline Outrider Cometoid',
    classification: 'MINERAL NOMAD',
    shaderType: 'obsidia',
    description:
      'Sweeping an inclined elliptical arc through the outer halo, Obsidia’s faceted quartz-basalt crust sublimates volatile frost directly into the solar wind, streaming an anti-solar plasma veil thousands of kilometers long.',
    accentColor: '#D6BE8A',
    trailColor: '#C5AC78',
    atmosphereColor: '#BBD0DF',
    radius: 1.24,
    semiMajorAxis: 48.2,
    eccentricity: 0.19,
    inclinationDeg: 16.5,
    ascendingNodeDeg: 196,
    orbitalSpeed: 0.062,
    initialPhase: 5.55,
    axialTiltDeg: 31.0,
    rotationSpeed: 0.14,
    focusDistanceMultiplier: 5.0,
    minZoomMultiplier: 2.1,
    audioFreqHz: 110.0, // A2
    distanceScaleMm: 79.4,
    velocityScaleKms: 5.1,
    atmosphere: [
      { formula: 'CO', name: 'Carbon Monoxide', percentage: 54.0, color: '#B7CEDE' },
      { formula: 'H₂O', name: 'Sublimated Ice', percentage: 35.5, color: '#E3EDF2' },
      { formula: 'Na', name: 'Ionized Sodium', percentage: 10.5, color: '#E2B86B' },
    ],
    profile: {
      radiusKm: '1,410 km',
      mass: '0.011 M⊕',
      orbitalPeriod: '61.2 days',
      surfaceTemp: '84 K (−189 °C)',
      gravity: '0.94 m/s²',
      axialTilt: '31.0°',
      pressure: 'Exosphere',
      eccentricity: '0.190',
    },
  },
  {
    id: 'vespers',
    index: '07',
    name: 'Vespers-0',
    designation: 'ANOMALY-Ω · Uncatalogued Harmonic Relic',
    classification: 'GRAVITATIONAL ANOMALY',
    shaderType: 'vespers',
    description:
      'Suspended on a polar resonance orbit impervious to tidal drift, Vespers-0 bends starlight around nested obsidian geometry and counter-rotating brass harmonics. Its spectral emission matches no known astrophysical formation.',
    accentColor: '#E2B86B',
    trailColor: '#E2B86B',
    atmosphereColor: '#E2B86B',
    radius: 1.45,
    semiMajorAxis: 54.0,
    eccentricity: 0.08,
    inclinationDeg: 48.0,
    ascendingNodeDeg: 118,
    orbitalSpeed: 0.042,
    initialPhase: 1.18,
    axialTiltDeg: 0,
    rotationSpeed: 0.24,
    focusDistanceMultiplier: 4.8,
    minZoomMultiplier: 2.2,
    isHidden: true,
    audioFreqHz: 146.83, // D3 harmonic resonance
    distanceScaleMm: 51.9,
    velocityScaleKms: 7.4,
    atmosphere: [
      { formula: 'Φ', name: 'Metric Distortion', percentage: 62.0, color: '#E2B86B' },
      { formula: 'γ', name: 'Coherent Photons', percentage: 26.0, color: '#F5E3B8' },
      { formula: '∅', name: 'Hard Vacuum', percentage: 12.0, color: '#5A6775' },
    ],
    profile: {
      radiusKm: '1,820 km (Est.)',
      mass: 'Indeterminate',
      orbitalPeriod: '47.0 days',
      surfaceTemp: '2.73 K (CMB)',
      gravity: 'Anomalous',
      axialTilt: 'Locked',
      pressure: 'Zero',
      eccentricity: '0.080',
    },
  },
];

export const PRIMARY_BODY_IDS = CELESTIAL_BODIES.filter((b) => !b.isHidden).map((b) => b.id);
