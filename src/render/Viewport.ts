import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Settings } from '../core/types';
import type { ResolvedRoom } from '../config/room';
import type { RoomView } from '../room/RoomBuilder';
import { compassToWorld, sunPositionAt, zoneOf } from './sun';
import { buildDaylightSite, sunVisibility, type DaylightSite } from './daylight';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function disposeComposer(composer: EffectComposer) {
  for (const pass of composer.passes) pass.dispose();
  composer.dispose();
}

export interface SunInfo {
  azimuth: number; altitude: number; tz: number;
  rise: number | null; set: number | null; noon: number | null; dawn: number | null; dusk: number | null;
  /** Anteil der Fensterfläche mit direkter Sonne (0..1) */
  direct: number; inside: number; facing: number; perWindow: number[];
  /** sichtbarer Himmelsanteil vor den Fenstern */
  skyView: number;
  phase: string;
}

export class Viewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly labels: CSS2DRenderer;
  readonly scene = new THREE.Scene();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xcfe0f5, 0x8a7a66, 0.4);
  readonly ceilingLight = new THREE.PointLight(0xffd2a1, 0, 9, 2);
  readonly projectorLight = new THREE.SpotLight(0xffffff, 0, 8, 0.4, 0.3, 1.2);
  private windowLights: THREE.RectAreaLight[] = [];
  private composer: EffectComposer | null = null;
  private gtao: GTAOPass | null = null;
  private renderPass: RenderPass | null = null;
  private composerCam: THREE.Camera | null = null;
  private aoEnabled = true;
  private readonly environment: THREE.WebGLRenderTarget;
  private shadowsDirty = true;
  private lastShadowFrame = -Infinity;
  private lightingRoom: ResolvedRoom | null = null;
  private lightingKey = '';
  daylight = 1;
  sunInfo: SunInfo = { azimuth: 0, altitude: 0, tz: 1, rise: null, set: null, noon: null, dawn: null, dusk: null, direct: 0, inside: 0, facing: 0, perWindow: [], skyView: 1, phase: 'Tag' };
  private site: DaylightSite | null = null;
  private nightMats: THREE.MeshStandardMaterial[] = [];

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = false;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add('viewport-canvas');

    this.labels = new CSS2DRenderer();
    this.labels.domElement.classList.add('viewport-labels');
    container.appendChild(this.labels.domElement);

    RectAreaLightUniformsLib.init();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const environment = new RoomEnvironment();
    this.environment = pmrem.fromScene(environment, 0.04, 0.1, 100, { size: 128 });
    environment.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.35;
    this.scene.background = new THREE.Color(0xdfe6ec);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    const sc = this.sun.shadow.camera;
    sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 0.5; sc.far = 40;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.ceilingLight, this.projectorLight, this.projectorLight.target);
    this.ceilingLight.castShadow = true;
    this.ceilingLight.shadow.mapSize.set(512, 512);
    this.ceilingLight.shadow.bias = -0.002;
    this.projectorLight.castShadow = false;
    this.projectorLight.shadow.mapSize.set(1024, 1024);
  }

  get canvas() {
    return this.renderer.domElement;
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.labels.setSize(w, h);
    this.composer?.setSize(w, h);
  }

  setAO(on: boolean) {
    this.aoEnabled = on;
  }

  private ensureComposer(camera: THREE.Camera) {
    if (!this.aoEnabled) return null;
    const isPersp = (camera as THREE.PerspectiveCamera).isPerspectiveCamera;
    const prevPersp = this.composerCam ? (this.composerCam as THREE.PerspectiveCamera).isPerspectiveCamera : null;
    if (this.composer && this.composerCam === camera) return this.composer;
    if (this.composer && prevPersp === isPersp && this.renderPass && this.gtao) {
      this.renderPass.camera = camera;
      this.gtao.camera = camera;
      this.composerCam = camera;
      return this.composer;
    }
    if (this.composer) disposeComposer(this.composer);
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    const { composer, gtao } = this.makeComposer(camera, w, h);
    this.renderPass = composer.passes[0] as RenderPass;
    this.composer = composer;
    this.gtao = gtao;
    this.composerCam = camera;
    return composer;
  }

  /** Composer mit GTAO (Hilfsgeometrie/Glas ausgenommen), optional Schärfentiefe */
  private makeComposer(camera: THREE.Camera, w: number, h: number, o: { samples?: number; pixelRatio?: number; aoSamples?: number; dof?: { focus: number; aperture: number; maxblur: number } | null; ao?: boolean; scene?: THREE.Scene } = {}) {
    const scene = o.scene ?? this.scene;
    const rt = new THREE.WebGLRenderTarget(w, h, { samples: o.samples ?? 2, type: THREE.HalfFloatType });
    const composer = new EffectComposer(this.renderer, rt);
    composer.setPixelRatio(o.pixelRatio ?? this.renderer.getPixelRatio());
    composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = o.ao === false ? null : new GTAOPass(scene, camera, w, h);
    if (gtao) {
      gtao.blendIntensity = 0.9;
      gtao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: o.aoSamples ?? 12, distanceFallOff: 1, screenSpaceRadius: false });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
      // Hilfsgeometrie, Glas und ausgeblendete Wände bleiben aus der AO-Normalenkarte.
      const g = gtao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
      const orig = g._overrideVisibility.bind(gtao);
      g._overrideVisibility = () => {
        orig();
        scene.traverseVisible((object) => {
          const m = (object as THREE.Mesh).material as THREE.Material | undefined;
          if (object.userData.noAO || (m && !Array.isArray(m) && (m.transparent || !m.colorWrite))) {
            object.visible = false;
            g._visibilityCache.push(object);
          }
        });
      };
      composer.addPass(gtao);
    }
    if (o.dof) composer.addPass(new BokehPass(scene, camera, o.dof));
    composer.addPass(new OutputPass());
    return { composer, gtao };
  }

  /**
   * Präsentations-Rendering in fester Auflösung ohne UI (nur 3D-Szene).
   * Gibt ein PNG/JPEG-Data-URL zurück; die Bildschirmgröße wird danach wiederhergestellt.
   */
  renderShot(camera: THREE.Camera, w: number, h: number, o: {
    dof?: { focus: number; aperture: number; maxblur: number } | null;
    ao?: boolean; type?: string; quality?: number; scene?: THREE.Scene; samples?: number; exposure?: number;
  } = {}) {
    const r = this.renderer;
    const prevPR = r.getPixelRatio();
    const prev = r.getSize(new THREE.Vector2());
    const prevExposure = r.toneMappingExposure;
    let composer: EffectComposer | undefined;
    try {
      r.setPixelRatio(1);
      r.setSize(w, h, false);
      r.toneMappingExposure = o.exposure ?? prevExposure;
      ({ composer } = this.makeComposer(camera, w, h, {
        samples: o.samples ?? 8, pixelRatio: 1, aoSamples: 24, dof: o.dof ?? null, ao: o.ao ?? this.aoEnabled, scene: o.scene,
      }));
      r.shadowMap.needsUpdate = true;
      composer.render();
      return r.domElement.toDataURL(o.type ?? 'image/png', o.quality ?? 0.92);
    } finally {
      if (composer) disposeComposer(composer);
      r.toneMappingExposure = prevExposure;
      r.setPixelRatio(prevPR);
      r.setSize(prev.x, prev.y, false);
      this.invalidateShadows();
    }
  }

  /** Schattenqualität für Präsentationsbilder (Map neu anlegen) */
  setShadowQuality(high: boolean) {
    const size = Math.min(high ? 8192 : 2048, this.renderer.capabilities.maxTextureSize);
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    (this.sun.shadow as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
    this.sun.shadow.radius = high ? 4 : 3;
    const cs = Math.min(high ? 2048 : 512, Math.floor(this.renderer.capabilities.maxTextureSize / 4));
    this.ceilingLight.shadow.mapSize.set(cs, cs);
    this.ceilingLight.shadow.map?.dispose();
    (this.ceilingLight.shadow as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
    this.invalidateShadows();
  }

  invalidateShadows() {
    this.shadowsDirty = true;
  }

  render(camera: THREE.Camera, interactive = false) {
    // Bewegungen ohne GTAO, Schatten bei Geometrie- und Lichtänderungen höchstens 20×/s.
    const now = performance.now();
    if (this.shadowsDirty && (!interactive || now - this.lastShadowFrame >= 50)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
      this.lastShadowFrame = now;
    }
    const comp = interactive ? null : this.ensureComposer(camera);
    if (comp) comp.render();
    else this.renderer.render(this.scene, camera);
    this.labels.render(this.scene, camera);
  }

  screenshot(camera: THREE.Camera): string {
    this.render(camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  setupWindowLights(room: RoomView) {
    for (const l of this.windowLights) { this.scene.remove(l); l.dispose(); }
    this.windowLights = room.windowLights.map((w) => {
      const l = new THREE.RectAreaLight(0xdfeaff, 2, w.width, w.height);
      l.position.copy(w.center).addScaledVector(w.normal, 0.02);
      l.lookAt(w.center.clone().add(w.normal));
      this.scene.add(l);
      return l;
    });
    this.site = buildDaylightSite(room);
    this.lightingRoom = null;
    this.invalidateShadows();
    this.nightMats = (room.exterior?.userData.nightMats as THREE.MeshStandardMaterial[] | undefined) ?? [];
  }

  /** Himmelsfarbe nach Sonnenhöhe (Nacht → Dämmerung → Tag) */
  private static SKY: [number, number][] = [[-18, 0x04060c], [-12, 0x0a1430], [-6, 0x22386a], [-3, 0x5d5688], [0, 0xd99372], [3, 0xf0bb8c], [8, 0xc9d6e4], [25, 0xb3cfee]];
  private skyColor(alt: number) {
    const S = Viewport.SKY;
    if (alt <= S[0][0]) return new THREE.Color(S[0][1]);
    for (let i = 1; i < S.length; i++) {
      if (alt <= S[i][0]) return new THREE.Color(S[i - 1][1]).lerp(new THREE.Color(S[i][1]), (alt - S[i - 1][0]) / (S[i][0] - S[i - 1][0]));
    }
    return new THREE.Color(S[S.length - 1][1]);
  }

  updateLighting(s: Settings, room: ResolvedRoom, force = false) {
    const key = [s.dayOfYear, s.hour, s.year, s.cinema, s.shadows, s.artificialLight, s.lightScene, s.lightGroups?.lamps, s.exposure].join('|');
    if (!force && this.lightingRoom === room && this.lightingKey === key) return;
    this.lightingRoom = room;
    this.lightingKey = key;
    this.invalidateShadows();
    const o = room.config.orientation;
    const sp = sunPositionAt(s.dayOfYear, s.hour, o.latitude, o.longitude ?? 10, s.year ?? 2026, zoneOf(o));
    const { azimuth, altitude } = sp;
    const [dx, dz] = compassToWorld(azimuth, o.balconyAzimuth);
    const altR = (altitude * Math.PI) / 180;
    const trueDir = new THREE.Vector3(dx * Math.cos(altR), Math.sin(altR), dz * Math.cos(altR)).normalize();
    const vis = this.site && altitude > -0.3 ? sunVisibility(this.site, trueDir) : { fraction: 0, inside: 0, facing: 0, perWindow: [] as number[] };
    const skyView = this.site?.skyView ?? 1;

    // Helligkeitsverläufe
    const twilight = smooth(-12, 0, altitude); // nautische Dämmerung → Horizont
    const day = smooth(-2, 15, altitude);
    const skyLum = 0.015 + 0.12 * twilight + 0.865 * day;
    const disk = smooth(-0.6, 5, altitude); // Sonnenscheibe über dem Horizont (Extinktion)
    this.daylight = s.cinema ? 0 : skyLum;
    const phase = altitude >= 0 ? (altitude < 6 ? 'Goldene Stunde' : 'Tag') : altitude >= -6 ? 'Bürgerliche Dämmerung' : altitude >= -12 ? 'Nautische Dämmerung' : altitude >= -18 ? 'Astronomische Dämmerung' : 'Nacht';
    this.sunInfo = {
      azimuth, altitude, tz: sp.tz, rise: sp.sun?.rise ?? null, set: sp.sun?.set ?? null, noon: sp.sun?.noon ?? null,
      dawn: sp.civil?.rise ?? null, dusk: sp.civil?.set ?? null, direct: vis.fraction, inside: vis.inside, facing: vis.facing, perWindow: vis.perWindow, skyView, phase,
    };

    // Direkte Sonne: nur der Anteil, der die Fenster wirklich erreicht (Gebäude gegenüber, Nachbarhäuser, eigene Fassade)
    const b = room.bounds;
    const center = new THREE.Vector3((b.minX + b.maxX) / 2, 1, (b.minZ + b.maxZ) / 2);
    const span = Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ, room.height);
    const shadowExtent = Math.max(6, span / 2 + 0.5);
    const shadowCamera = this.sun.shadow.camera;
    shadowCamera.left = shadowCamera.bottom = -shadowExtent;
    shadowCamera.right = shadowCamera.top = shadowExtent;
    shadowCamera.far = Math.max(40, span * 2);
    shadowCamera.updateProjectionMatrix();
    const lightDir = trueDir.clone();
    if (lightDir.y < 0.01) { lightDir.y = 0.01; lightDir.normalize(); }
    this.sun.position.copy(center).addScaledVector(lightDir, Math.max(14, span));
    this.sun.target.position.copy(center);
    const warm = smooth(0, 28, altitude);
    this.sun.color.copy(new THREE.Color(0xff6f35).lerp(new THREE.Color(0xffb46e), smooth(-0.5, 6, altitude)).lerp(new THREE.Color(0xfff2e2), warm));
    this.sun.intensity = s.cinema ? 0 : 11 * disk * vis.fraction;
    this.sun.castShadow = s.shadows && this.sun.intensity > 0;

    // Himmel / diffuses Licht, gedämpft durch den sichtbaren Himmelsanteil (Straßenschlucht + Balkondach)
    const sky = this.skyColor(altitude);
    const svf = 0.45 + 0.55 * Math.min(1, skyView / 0.5);
    this.hemi.color.copy(sky).lerp(new THREE.Color(0xffffff), 0.25 * day);
    this.hemi.groundColor.copy(new THREE.Color(0x8a7a66).multiplyScalar(0.3 + 0.7 * day));
    this.hemi.intensity = s.cinema ? 0.02 : (0.015 + 0.33 * skyLum) * svf;
    this.scene.environmentIntensity = s.cinema ? 0.015 : (0.02 + 0.19 * skyLum) * svf;
    (this.scene.background as THREE.Color).copy(s.cinema ? new THREE.Color(0x07080b) : sky);
    const bounce = 1.4 * disk * (0.35 * vis.fraction + 0.65 * vis.inside) * Math.max(0, vis.facing); // von Balkon/Fassade reflektiertes Sonnenlicht
    for (const l of this.windowLights) {
      l.color.copy(sky).lerp(new THREE.Color(0xffffff), 0.35 + 0.3 * day).lerp(new THREE.Color(0xffd9b0), Math.min(0.5, bounce * 0.3));
      l.intensity = s.cinema ? 0 : (0.08 + 5.3 * skyLum) * Math.min(1.3, skyView / 0.45) + bounce;
    }
    // beleuchtete Fenster gegenüber (nachts)
    const night = 1 - smooth(-8, 2, altitude);
    for (const m of this.nightMats) m.emissiveIntensity = 1.6 * night;

    const art = s.artificialLight && !s.cinema;
    this.ceilingLight.position.set(center.x, room.height - 0.45, center.z);
    const ceilF = { standard: 1, cozy: 0, cinema: 0, party: 0, work: 1, night: 0 }[s.lightScene ?? 'standard'] ?? 1;
    this.ceilingLight.intensity = art && (s.lightGroups?.lamps ?? true) ? 18 * ceilF : 0;
    this.ceilingLight.castShadow = this.ceilingLight.intensity > 0 && s.shadows;
    this.renderer.toneMappingExposure = s.exposure * (s.cinema ? 1.35 : 1);
    this.renderer.shadowMap.enabled = s.shadows;
  }

  dispose() {
    if (this.composer) disposeComposer(this.composer);
    this.environment.dispose();
    this.renderer.dispose();
  }
}
