import * as THREE from 'three';
import type { FloorFinish } from '../config/room';
import type { MaterialProvider } from '../furniture/builder';
import { capTexture, drumTexture, fabricTexture, facadeTexture, floorTexture, graffitiTexture, herringboneTexture, mineralFloorTexture, paintedFloorTextures, plasterTexture, signTexture, sprayTexture, stripeTexture, terminalTexture, testPatternTexture, desktopTexture, epaperTexture, travertineTexture, woodTexture } from './textures';

type Factory = () => THREE.Material;

/**
 * PBR-Materialbibliothek. Materialien werden bei Bedarf erzeugt und geteilt.
 */
export class MaterialLibrary implements MaterialProvider {
  private cache = new Map<string, THREE.Material>();
  private factories = new Map<string, Factory>();
  private warned = new Set<string>();
  private patternTexture: THREE.Texture | null = null;
  readonly screenSurface: THREE.MeshStandardMaterial;
  readonly monitorScreen: THREE.MeshStandardMaterial;
  readonly monitorScreen2: THREE.MeshStandardMaterial;
  private desktops: THREE.Texture[];

  constructor() {
    this.screenSurface = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.92, metalness: 0, emissive: 0x000000 });
    this.monitorScreen = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.18, metalness: 0.1, emissive: 0x000000 });
    this.cache.set('screenSurface', this.screenSurface);
    this.monitorScreen2 = this.monitorScreen.clone();
    this.desktops = [desktopTexture(0), desktopTexture(1)];
    this.cache.set('monitorScreen', this.monitorScreen);
    this.cache.set('monitorScreen2', this.monitorScreen2);
    this.register();
  }

  get testPattern(): THREE.Texture {
    return this.patternTexture ??= testPatternTexture();
  }

  /** Bodenbelag nach Raumkonfiguration */
  /** White-Model-Modus: alle Oberflächen weiß, nur Glas, Linsen und Leuchtflächen behalten ihren Charakter */
  white = false;
  private whiteMats = new Map<string, THREE.Material>();
  private static KEEP = /glass|crystal|lens|led|beacon|warnLens|floodGlass|lampShade|terminal|ceramicGlow/i;
  setWhite(on: boolean) { this.white = on; }
  private whiteFor(key: string, src: THREE.Material): THREE.Material {
    const side = (src as THREE.MeshStandardMaterial).side ?? THREE.FrontSide;
    const k = `${side}`;
    let m = this.whiteMats.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: 0xf3f2ef, roughness: 0.88, metalness: 0, side });
      m.name = `white_${k}`;
      this.whiteMats.set(k, m);
    }
    void key;
    return m;
  }

  floorMaterial(finish: FloorFinish, wear: number): THREE.Material {
    if (this.white) return this.whiteFor('floor', this.get('wall'));
    if (finish !== 'paintedRed') {
      const key = `floor_${finish}`;
      return this.get(this.factories.has(key) ? key : 'floor');
    }
    const key = `floor_painted_${Math.round(wear * 20)}`;
    let m = this.cache.get(key);
    if (!m) {
      const t = paintedFloorTextures(Math.round(wear * 20) / 20);
      m = new THREE.MeshPhysicalMaterial({ map: t.map, roughnessMap: t.roughnessMap, roughness: 1, bumpMap: t.bumpMap, bumpScale: 1.2, clearcoat: 0.12, clearcoatRoughness: 0.6 });
      m.name = key;
      this.cache.set(key, m);
    }
    return m;
  }

  get(key: string): THREE.Material {
    if (this.white && !MaterialLibrary.KEEP.test(key)) return this.whiteFor(key, this.getColor(key));
    return this.getColor(key);
  }

  private getColor(key: string): THREE.Material {
    let m = this.cache.get(key);
    if (m) return m;
    if (key.startsWith('sign_')) {
      m = new THREE.MeshStandardMaterial({ map: signTexture(key.slice(5)), transparent: true, alphaTest: 0.5, roughness: 0.35, side: THREE.FrontSide });
      this.cache.set(key, m);
      return m;
    }
    const f = this.factories.get(key);
    if (!f) {
      if (!this.warned.has(key)) { console.warn('Unbekanntes Material', key); this.warned.add(key); }
      m = new THREE.MeshStandardMaterial({ color: 0xff00ff, roughness: 0.6 });
    } else m = f();
    m.name = key;
    this.cache.set(key, m);
    return m;
  }

  /** Kinomodus: Testbild auf der Leinwand, Monitore aus */
  setCinema(on: boolean, intensity = 1) {
    const texture = on ? this.testPattern : null;
    if (this.screenSurface.map === texture) {
      if (on) this.screenSurface.emissiveIntensity = 1.15 * intensity;
      return;
    }
    if (on) {
      this.screenSurface.map = texture;
      this.screenSurface.emissiveMap = texture;
      this.screenSurface.emissive.set(0xffffff);
      this.screenSurface.emissiveIntensity = 1.15 * intensity;
      this.screenSurface.color.set(0xffffff);
    } else {
      this.screenSurface.map = null;
      this.screenSurface.emissiveMap = null;
      this.screenSurface.emissive.set(0x000000);
      this.screenSurface.color.set(0xf4f4f2);
    }
    this.screenSurface.needsUpdate = true;
  }

  /** Monitore an: Desktop-Inhalt als Leuchtbild; aus: dunkles Glas */
  setMonitorsOn(on: boolean) {
    [this.monitorScreen, this.monitorScreen2].forEach((m, i) => {
      const texture = on ? this.desktops[i] : null;
      if (m.map === texture) return;
      m.map = texture;
      m.emissiveMap = texture;
      m.color.set(on ? 0x000000 : 0x07080a);
      m.emissive.set(on ? 0xffffff : 0x000000);
      m.emissiveIntensity = on ? 0.85 : 0;
      m.needsUpdate = true;
    });
  }

  private register() {
    const F = this.factories;
    const std = (p: THREE.MeshStandardMaterialParameters) => () => new THREE.MeshStandardMaterial(p);
    const phys = (p: THREE.MeshPhysicalMaterialParameters) => () => new THREE.MeshPhysicalMaterial(p);

    // Holz
    const wood = (k: 'beech' | 'oak' | 'walnut', rough: number) => () => {
      const map = woodTexture(k);
      return new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0, bumpMap: map, bumpScale: 0.25 });
    };
    F.set('beech', wood('beech', 0.62));
    F.set('oak', () => {
      const map = woodTexture('oak');
      return new THREE.MeshPhysicalMaterial({ map, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.5, bumpMap: map, bumpScale: 0.35 });
    });
    F.set('walnut', wood('walnut', 0.5));
    F.set('floor', () => {
      const map = floorTexture();
      return new THREE.MeshPhysicalMaterial({ map, roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.45, bumpMap: map, bumpScale: 0.4 });
    });
    const floorSurface = (texture: () => THREE.Texture, roughness: number, bumpScale: number, color = 0xffffff) => () => {
      const map = texture();
      return new THREE.MeshStandardMaterial({ color, map, roughness, bumpMap: map, bumpScale });
    };
    F.set('floor_herringbone', floorSurface(herringboneTexture, 0.56, 0.23));
    F.set('floor_laminate', floorSurface(() => floorTexture(true), 0.63, 0.16));
    F.set('floor_concrete', floorSurface(() => mineralFloorTexture(false), 0.86, 0.16));
    F.set('floor_tile', floorSurface(() => mineralFloorTexture(true), 0.56, 0.2));
    F.set('floor_carpet', floorSurface(() => {
      const texture = fabricTexture('rug');
      texture.repeat.set(3.2, 3.2);
      return texture;
    }, 0.98, 1.1, 0xdfd2bd));
    F.set('travertine', () => new THREE.MeshStandardMaterial({ map: travertineTexture(), roughness: 0.7 }));

    // Wände
    const plaster = plasterTexture();
    F.set('wall', () => new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.94, bumpMap: plaster, bumpScale: 0.6 }));
    F.set('wallExterior', std({ color: 0xe6ded2, roughness: 0.95 }));
    F.set('ceiling', () => new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.96, side: THREE.DoubleSide, bumpMap: plaster, bumpScale: 0.4 }));
    F.set('reveal', std({ color: 0xeee8de, roughness: 0.92 }));
    F.set('windowFrame', std({ color: 0xf5f3ee, roughness: 0.45 }));
    F.set('doorLeaf', std({ color: 0xf2efe8, roughness: 0.5 }));
    F.set('doorHandle', std({ color: 0xb8b2a8, roughness: 0.3, metalness: 0.9 }));
    F.set('glass', phys({ color: 0xdfeef0, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    F.set('railing', std({ color: 0x2c2c2e, roughness: 0.5, metalness: 0.6 }));
    F.set('balconyFloor', std({ color: 0x9b968c, roughness: 0.9 }));
    F.set('ground', std({ color: 0x7b8a66, roughness: 1 }));
    F.set('facade', std({ color: 0xd9cfbf, roughness: 0.95 }));

    // Metall & Kunststoff
    F.set('blackMetal', std({ color: 0x1b1b1d, roughness: 0.42, metalness: 0.65 }));
    F.set('whiteMetal', std({ color: 0xeeeeea, roughness: 0.35, metalness: 0.3 }));
    F.set('greyMetal', std({ color: 0x8d8f92, roughness: 0.35, metalness: 0.7 }));
    F.set('chrome', std({ color: 0xd8d8d8, roughness: 0.12, metalness: 1 }));
    F.set('mirror', std({ color: 0xf2f5f6, roughness: 0.03, metalness: 1 }));
    F.set('brass', std({ color: 0xc7a46a, roughness: 0.28, metalness: 1 }));
    F.set('blackPlastic', std({ color: 0x151517, roughness: 0.55 }));
    F.set('monitorBody', std({ color: 0x1a1b1e, roughness: 0.4, metalness: 0.2 }));
    F.set('pcCase', std({ color: 0x0f1012, roughness: 0.35, metalness: 0.5 }));
    F.set('pcGlass', phys({ color: 0x223040, roughness: 0.08, transparent: true, opacity: 0.55 }));
    F.set('ledWhite', std({ color: 0xffffff, emissive: 0xbfe2ff, emissiveIntensity: 2.5 }));
    F.set('lensGlass', phys({ color: 0x1b2633, roughness: 0.05, metalness: 0.2, clearcoat: 1 }));
    F.set('keyboard', std({ color: 0x2a2b2e, roughness: 0.6 }));
    F.set('felt', () => new THREE.MeshStandardMaterial({ color: 0x3d3f43, roughness: 1, bumpMap: fabricTexture('felt'), bumpScale: 0.6 }));
    F.set('velvet', std({ color: 0x0b0b0c, roughness: 1 }));
    F.set('shadowGap', std({ color: 0x15120f, roughness: 1 }));
    F.set('markerLine', std({ color: 0xd8d3ca, roughness: 0.9 }));
    F.set('ceramic', std({ color: 0xe9e4da, roughness: 0.35 }));
    F.set('lampShade', std({ color: 0xf3e8d6, roughness: 0.9, emissive: 0x000000, side: THREE.DoubleSide }));

    // Lacke
    F.set('whiteLacquer', std({ color: 0xf2f0eb, roughness: 0.55 }));
    F.set('blackLacquer', std({ color: 0x232220, roughness: 0.55 }));
    F.set('sageLacquer', std({ color: 0x9aa58e, roughness: 0.55 }));

    // Textilien
    const fabric = (color: number, kind: Parameters<typeof fabricTexture>[0], sheen: number, bump = 1.2, seed = 1) => () => {
      const t = fabricTexture(kind, seed);
      t.repeat.set(kind === 'cord' ? 6 : 3, kind === 'cord' ? 6 : 3);
      const col = new THREE.Color(color);
      return new THREE.MeshPhysicalMaterial({
        color: col, roughness: 0.92, bumpMap: t, bumpScale: bump, map: t,
        sheen, sheenRoughness: 0.75, sheenColor: col.clone().lerp(new THREE.Color(0xffffff), 0.45),
      });
    };
    F.set('fabric_boucle', fabric(0xefe6d6, 'boucle', 0.9, 1.6, 2));
    F.set('fabric_teddy', fabric(0xd8c3a2, 'teddy', 1, 1.4, 3));
    F.set('fabric_fleece', fabric(0xd2d1cd, 'fleece', 1, 0.8, 4));
    F.set('fabric_sage', fabric(0xa2ad94, 'boucle', 0.9, 1.6, 5));
    F.set('fabric_moss', fabric(0x56663a, 'cord', 0.8, 1.2, 12));
    F.set('fabric_forest', fabric(0x2f5a45, 'boucle', 0.85, 1.6, 13));
    F.set('fabric_olive', fabric(0x7b7d3c, 'linen', 0.7, 1.0, 14));
    // Sprühlack für KALLAX & Co.
    const SPRAY: [string, string, string][] = [
      ['pink', '#ef5b9c', '#ffd0e6'], ['yellow', '#f5c518', '#fff2a8'], ['mint', '#5fd3b3', '#d7fff2'], ['orange', '#ff7a1a', '#ffd2a6'],
      ['blue', '#2d6cdf', '#a9c7ff'], ['purple', '#8b5cf6', '#dccfff'], ['red', '#e03131', '#ffb3b3'], ['black', '#1d1d1f', '#5a5a5e'],
      ['green', '#3fa34d', '#c8f2c1'], ['white', '#f2f2ef', '#d9d9d4'],
    ];
    SPRAY.forEach(([k, a, m], i) => F.set(`spray_${k}`, () => new THREE.MeshStandardMaterial({ map: sprayTexture(a, m, i + 1), roughness: 0.42, metalness: 0.02 })));
    // Graffiti & Sticker, verschiedene Grundtöne
    const GBASE = ['#2b2b2e', '#d9d4c7', '#1f3b2c', '#3a1f2b', '#202a44', '#efe8d8', '#4a4a44', '#16161a'];
    GBASE.forEach((b, i) => F.set(`graffiti_${i + 1}`, () => new THREE.MeshStandardMaterial({ map: graffitiTexture(i + 1, b), roughness: 0.55, metalness: 0.02 })));
    F.set('terminalEpaper', () => { const t = epaperTexture(); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffe2bd, emissiveIntensity: 0.1, roughness: 0.85, metalness: 0 }); });
    F.set('terminalScreen', () => new THREE.MeshStandardMaterial({ color: 0x0b0f14, emissiveMap: terminalTexture(), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2 }));
    F.set('capSternburg', () => new THREE.MeshStandardMaterial({ map: capTexture(), roughness: 0.35, metalness: 0.6 }));
    F.set('capRim', std({ color: 0xbdb7a8, roughness: 0.3, metalness: 0.85 }));
    F.set('crystal', () => new THREE.MeshPhysicalMaterial({ color: 0xf4f8ff, roughness: 0.0, metalness: 0.1, transmission: 0.55, thickness: 0.03, ior: 1.65, transparent: true, opacity: 0.9, clearcoat: 1, clearcoatRoughness: 0, specularIntensity: 1, side: THREE.DoubleSide, envMapIntensity: 3.5, iridescence: 0.35, iridescenceIOR: 1.4 }));
    F.set('goldSubtle', std({ color: 0xb79a5b, roughness: 0.38, metalness: 0.85 }));
    F.set('candleWhite', std({ color: 0xf3eee2, roughness: 0.6 }));
    F.set('flameGlow', std({ color: 0xffe2a8, emissive: 0xffc070, emissiveIntensity: 0.4, roughness: 0.3 }));
    F.set('mannequinWhite', std({ color: 0xf1f0ec, roughness: 0.28, metalness: 0.02 }));
    F.set('mannequinBlack', std({ color: 0x1b1b1d, roughness: 0.25, metalness: 0.05 }));
    F.set('balconyWhite', std({ color: 0xf2f1ec, roughness: 0.85 }));
    F.set('asphalt', std({ color: 0x3a3c40, roughness: 0.95 }));
    F.set('sidewalk', std({ color: 0x9c9a94, roughness: 0.9 }));
    F.set('laneWhite', std({ color: 0xe8e8e2, roughness: 0.8 }));
    F.set('treeCrown', std({ color: 0x4f6e3a, roughness: 0.9 }));
    F.set('treeTrunk', std({ color: 0x5a4632, roughness: 0.9 }));
    F.set('carPaint', std({ color: 0x5b6670, roughness: 0.35, metalness: 0.6 }));
    F.set('roofDark', std({ color: 0x5c4d45, roughness: 0.9 }));
    const FACADES: [string, string][] = [['#d8c8a8', 'a'], ['#b9a38a', 'b'], ['#cfd2cc', 'c'], ['#c98f6e', 'd'], ['#e6dfcf', 'e'], ['#a9b4b8', 'f']];
    FACADES.forEach(([w, k], i) => F.set(`facade_${k}`, () => { const t = facadeTexture(i + 1, w); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); }));
    F.set('fabric_rust', fabric(0xa65a35, 'cord', 0.7, 1.2, 6));
    F.set('leather_pistachio', () => new THREE.MeshPhysicalMaterial({ color: 0xb8c2a0, roughness: 0.62, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.6, sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xe4ead6) }));
    F.set('leather_cognac', () => new THREE.MeshPhysicalMaterial({ color: 0x8a4f2a, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5 }));
    F.set('leather_black', () => new THREE.MeshPhysicalMaterial({ color: 0x1c1b1b, roughness: 0.45, clearcoat: 0.2, clearcoatRoughness: 0.45 }));
    F.set('fabric_microfaser_anthrazit', fabric(0x3b3742, 'fleece', 0.55, 0.45, 16)); // Velours-Mikrofaser (Kleinanzeige Rudow)
    F.set('fabric_mustard', fabric(0xa8843c, 'cord', 0.75, 0.85, 15)); // Breitcord beige-senf (Kleinanzeige R6)
    F.set('fabric_cord_salbei', fabric(0x8a9a7c, 'cord', 0.78, 0.85, 15)); // Cord salbeigrün (Elmau)
    F.set('fabric_cord_gruen', fabric(0x4f6b4a, 'cord', 0.78, 0.85, 15)); // Cord grün (Sara, Genua)
    F.set('fabric_charcoal', fabric(0x4a4a4c, 'boucle', 0.8, 1.6, 7));
    F.set('mesh_black', fabric(0x222224, 'linen', 0.4, 0.6, 8));
    F.set('mattress', fabric(0xf2f0ea, 'linen', 0.5, 0.5, 9));
    F.set('linen_white', fabric(0xf4f1ea, 'linen', 0.6, 0.7, 10));
    F.set('linen_sand', fabric(0xd9c8ab, 'linen', 0.6, 0.7, 11));
    F.set('linen_sage', fabric(0xb5bea6, 'linen', 0.6, 0.7, 12));
    F.set('linen_grey', fabric(0xb9b9b6, 'linen', 0.6, 0.7, 13));
    F.set('linen_rust', fabric(0xb56b45, 'linen', 0.6, 0.7, 14));
    F.set('rug_cream', fabric(0xece4d3, 'rug', 1, 2, 15));
    F.set('rug_sand', fabric(0xcdb894, 'rug', 1, 2, 16));
    F.set('rug_grey', fabric(0x9c9a95, 'rug', 1, 2, 17));
    F.set('rug_rust', fabric(0xa35b38, 'rug', 1, 2, 18));

    // Bücher
    const books = [0x7d3b2b, 0x2f4a5f, 0xd8cfbd, 0x51603f, 0x1f1f22];
    ['a', 'b', 'c', 'd', 'e'].forEach((k, i) => F.set(`book_${k}`, std({ color: books[i], roughness: 0.75 })));

    // Baustelle & Straße
    const woodStd = (k: Parameters<typeof woodTexture>[0], rough: number) => () => { const map = woodTexture(k); return new THREE.MeshStandardMaterial({ map, roughness: rough, bumpMap: map, bumpScale: 0.5 }); };
    F.set('pine', woodStd('pine', 0.75));
    F.set('weatheredWood', woodStd('weathered', 0.9));
    F.set('crateWood', woodStd('crate', 0.85));
    F.set('chestWood', woodStd('chest', 0.6));
    F.set('plywood', woodStd('plywood', 0.8));
    F.set('formwork', woodStd('formwork', 0.55));
    F.set('armyGreen', std({ color: 0x4b5233, roughness: 0.75 }));
    F.set('iron', std({ color: 0x2b2926, roughness: 0.55, metalness: 0.8 }));
    F.set('galvanized', std({ color: 0xb9bcbd, roughness: 0.38, metalness: 0.9 }));
    F.set('coneOrange', std({ color: 0xff5a14, roughness: 0.5 }));
    F.set('reflectWhite', std({ color: 0xf3f3ee, roughness: 0.2, metalness: 0.1, emissive: 0x222222 }));
    F.set('rubberBlack', std({ color: 0x1c1c1c, roughness: 0.95 }));
    F.set('beaconAmber', std({ color: 0xffb200, roughness: 0.2, emissive: 0x000000, transparent: true, opacity: 0.92 }));
    F.set('floodHousing', std({ color: 0xf0b400, roughness: 0.45, metalness: 0.3 }));
    F.set('floodGlass', std({ color: 0xfff5dc, roughness: 0.1, emissive: 0x000000 }));
    F.set('barrierWhite', std({ color: 0xefefea, roughness: 0.42 }));
    F.set('barrierBand', () => new THREE.MeshStandardMaterial({ map: stripeTexture('#cf1a1f', '#f1f1ec', 6), roughness: 0.3, metalness: 0.05, emissive: 0x111111 }));
    F.set('stripeRW', () => new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.4 }));
    F.set('stripeRWdiag', () => new THREE.MeshStandardMaterial({ map: stripeTexture('#d71920', '#f4f4f0', 4, true), roughness: 0.4 }));
    F.set('brickRed', std({ color: 0xa3492f, roughness: 0.95 }));
    F.set('concreteBlock', std({ color: 0x9a9890, roughness: 1 }));
    const crates: [string, number][] = [['red', 0xc0221c], ['green', 0x1f6b3a], ['yellow', 0xe8b80f], ['blue', 0x1d4f9c], ['brown', 0x5b3a22], ['black', 0x1c1c1e]];
    for (const [k, c] of crates) F.set(`crate_${k}`, std({ color: c, roughness: 0.55 }));
    F.set('bottleBrown', phys({ color: 0x4a2408, roughness: 0.15, transmission: 0, metalness: 0, clearcoat: 1 }));
    F.set('capGold', std({ color: 0xc9a14a, roughness: 0.3, metalness: 0.9 }));
    const drums: [string, string, number][] = [['blue', '#1d4f9c', 0.4], ['red', '#b41f1a', 0.4], ['yellow', '#d9a90f', 0.5], ['black', '#1b1b1b', 0.3], ['rust', '#6e3a1a', 1.6]];
    drums.forEach(([k, c, r], i) => F.set(`drum_${k}`, () => new THREE.MeshStandardMaterial({ map: drumTexture(c, r, i + 3), roughness: 0.55, metalness: 0.55 })));
    F.set('warnLens', phys({ color: 0xffc14a, roughness: 0.2, transmission: 0, transparent: true, opacity: 0.95, emissive: 0x000000 }));
    F.set('ledDiffuser', std({ color: 0xf4f4f0, roughness: 0.3, emissive: 0x000000 }));
    F.set('cableBlack', std({ color: 0x151515, roughness: 0.6 }));
    F.set('cableOrange', std({ color: 0xff6a00, roughness: 0.6 }));
    // Vorhänge (beidseitig)
    const curtain = (color: number, kind: Parameters<typeof fabricTexture>[0], opts: THREE.MeshPhysicalMaterialParameters = {}) => () => {
      const t = fabricTexture(kind, 40);
      t.repeat.set(4, 4);
      return new THREE.MeshPhysicalMaterial({ color, roughness: 0.9, map: t, bumpMap: t, bumpScale: 0.4, sheen: 0.6, sheenRoughness: 0.8, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4), side: THREE.DoubleSide, ...opts });
    };
    F.set('curtain_linen', curtain(0xeee6d6, 'linen'));
    F.set('curtain_sheer', curtain(0xf7f5ef, 'linen', { transparent: true, opacity: 0.45, depthWrite: false }));
    F.set('curtain_velvet', curtain(0x6d1a1d, 'fleece', { roughness: 0.8, sheen: 1 }));
    F.set('curtain_greenLinen', curtain(0x7d8a5c, 'linen'));
    F.set('curtain_moss', curtain(0x56663a, 'linen'));
    F.set('curtain_greenVelvet', curtain(0x23493a, 'fleece', { roughness: 0.8, sheen: 1 }));
    F.set('curtain_black', curtain(0x1d1d1f, 'fleece'));
    F.set('curtain_tarpBlue', () => new THREE.MeshStandardMaterial({ color: 0x1f5fb0, roughness: 0.55, side: THREE.DoubleSide }));
    F.set('curtain_tarpGreen', () => new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.55, side: THREE.DoubleSide }));
    F.set('curtain_netOrange', () => new THREE.MeshStandardMaterial({ color: 0xff5a00, roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.7, depthWrite: false }));

    // Pflanzen
    F.set('leaf', std({ color: 0x3f6b3a, roughness: 0.6, side: THREE.DoubleSide }));
    F.set('leafDark', std({ color: 0x2b4a2a, roughness: 0.6, side: THREE.DoubleSide }));
  }
}
