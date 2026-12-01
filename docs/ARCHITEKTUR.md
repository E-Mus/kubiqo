# Technische Architektur

## Grundprinzipien

- **Einheiten**: intern Meter, UI zeigt Zentimeter. Nur das Aufmaß in `config/room.ts`
  ist in cm notiert (so wie gemessen) und wird von `resolveRoom()` umgerechnet.
- **Koordinaten**: Ursprung oben links an der Balkonseite, `x` nach rechts, Skizzen-`y` = Three.js-`z`
  (nach unten / zur Tür). Drehung `rot` um +Y; `rot = 0` heißt: Vorderseite zeigt nach +z.
- **Eine Quelle der Wahrheit**: Der Zustand (`PlanState`: Liste von `ItemState`) ist reines JSON.
  Szene, Analyse, Undo, Speicherung und Export leiten sich daraus ab.
- **Parametrische Möbel**: Jedes Möbel ist eine Funktion `build(params, builder)`, die *gleichzeitig*
  Meshes und Kollisionskörper erzeugt. Dadurch passen Kollisionen immer zur Geometrie, und dieselbe
  Funktion läuft im Browser (mit Materialien) und in Node (nur Kollisionskörper, für `npm run validate`).

## Module

```
src/
├─ config/
│  ├─ room.ts          Zentrales Aufmaß (cm), Annahmen, resolveRoom() → Wände, Öffnungen,
│  │                   Flügel-Schwenkbereiche, Abweichungsprotokoll, Maßketten-Ausgleich
│  └─ defaults.ts      UI-Einstellungen, Ergonomie- und Wegbreiten-Richtwerte
├─ core/
│  ├─ types.ts         Datentypen (ItemState, PlanState, Settings …)
│  ├─ math2d.ts        2D-Geometrie: SAT, Polygon-Tests, Strahlschnitte
│  └─ store.ts         Emitter, Undo/Redo (Snapshots), LocalStorage, JSON-Export
├─ furniture/
│  ├─ builder.ts       PartBuilder: box/beam/cylinder → Mesh + Kollisionskörper, metrische UVs
│  ├─ types.ts         FurnitureDef (Parameter-Schema, build, anchors, accessPoints, clearZones …)
│  ├─ registry.ts      Typ → Definition, Kollisionskörper-Cache
│  └─ defs/            Hochbett, Schreibtisch, Sitzmöbel, Stauraum, Heimkino, Deko
├─ collision/
│  └─ collision.ts     OBB + Höhenintervall je Bauteil, Möbel↔Möbel/Wand/Decke/Flügel/Freiflächen,
│                      Strahl↔OBB für Sichtachsen und Lichtkegel
├─ analysis/
│  ├─ clearance.ts     5-cm-Raster, Chamfer-Distanzfeld, Maximin-Dijkstra (breitester Weg)
│  └─ analysis.ts      Gesamtbericht: Kollisionen, Wege, Fenster, Ergonomie, Projektion, Sichtachsen
├─ layouts/presets.ts  Varianten A–F (in cm wie in der Skizze), mit Begründung
├─ room/RoomBuilder.ts Wände als Extrusion mit Aussparungen + Gehrungsfüller, Kastenfenster,
│                      Balkontür, Eingangstür (animierte Flügel), Balkon, Decke, Boden
├─ render/
│  ├─ textures.ts      Prozedurale Canvas-Texturen (Buche, Eiche, Dielen, Bouclé, Teddy, Testbild …)
│  ├─ materials.ts     PBR-Materialbibliothek (MeshStandard/MeshPhysical mit Sheen/Clearcoat)
│  ├─ sun.ts           Sonnenstand aus Datum/Uhrzeit/Breitengrad/Ausrichtung
│  └─ Viewport.ts      Renderer, weiche Schatten, GTAO, Tageslicht + Fenster-RectAreaLights, Kino
├─ scene/
│  ├─ CameraRig.ts     Orbit, Draufsicht/Isometrie (orthografisch), First-Person, Sitz-/Liegeperspektiven
│  ├─ Overlays.ts      Kollisionsboxen, Schwenkbereiche, Heatmap, Wege, Lichtkegel, Sichtachsen, Maße
│  └─ Planner.ts       Orchestrierung: Zustand ↔ Szene, Auswahl, Drag, Gizmo, Einrasten, Messen,
│                      Varianten, Import/Export, Render-Schleife (rendert nur bei Änderungen)
└─ ui/                 Vanilla-TS-Oberfläche (Toolbar, Seitenleisten, Eigenschaften, Analyse, Vergleich)
```

## Kollisionsmodell

Jedes Möbel liefert achsparallele Körper im lokalen System (z. B. Hochbett: 4 Säulen, 4 Rahmenbalken,
Lattenrost, Matratze, 8 Kopfbänder als je 4 gestufte Quader, Leiter gestuft, Absturzsicherung, Regalböden).
In der Welt werden sie zu orientierten Quadern mit Höhenintervall. Zwei Körper kollidieren, wenn sich die
Höhenintervalle **und** die Grundrisse (Separating Axis Theorem) um mehr als 2 mm überlappen.
Fenster- und Türflügel erzeugen Schwenkbereiche als konvexe Kreissektoren mit Höhenbereich; Möbel, die
hineinragen, blockieren das Öffnen. Zusätzlich prüft die Analyse die maximal fahrbare Tischhöhe, indem sie
den Schreibtisch virtuell von 62 bis 127 cm hochfährt.

## Implementierungsplan (umgesetzt)

1. **Geometrische Grundlage** – Kontur aus der Konfiguration, Wände mit Aussparungen, Boden/Decke,
   Kastenfenster/Balkontür/Eingangstür, Maßsystem, Abweichungsprotokoll, Kamera-Modi.
2. **Möbel** – parametrisches Hochbett (Säulen, Balken, Kopfbänder, Leiter, Regale, Absturzsicherung),
   höhenverstellbarer Schreibtisch mit Monitoren/PC/Eingabegeräten, KALLAX-artiges Regal, modulare Couch
   (gerade/L), Sessel, Couchtisch (rechteckig/rund/oval; Holz/Glas/Metall/Travertin), Sideboard,
   Kleiderschrank, Bücherregal, Beamer, Projektionsfläche, Teppich, Stehleuchte, Pflanze.
3. **Interaktion** – Auswahl per Raycasting, Drag auf der Bodenebene, TransformControls, Raster- und
   Wandeinrasten, numerische Eigenschaften, Duplizieren/Löschen/Sperren, Messwerkzeug, Undo/Redo,
   Speicherung.
4. **Raumplanung** – sechs Varianten, Laufwege, Fensterzugänglichkeit, Ergonomie, Vergleichstabelle.
5. **Heimkino & Visualisierung** – Beamersimulation, Lichtkegel, Hindernisse, Kopfschatten, Sichtachsen,
   Sitz-/Liegeperspektiven, Materialien, Tageslicht nach Uhrzeit, Kunstlicht, Kinomodus mit Testbild.

## Bekannte Vereinfachungen

- Schatten/Tageslicht ohne globale Beleuchtung; der Himmel fällt über RectAreaLights an den Öffnungen
  und eine Umgebungs-Map ein.
- Kollisionskörper runder Teile (ovaler Tisch, Pflanze) sind konservative Quader-Annäherungen.
- Wege werden auf 5 cm gerastert; Breiten sind auf ca. ±5 cm genau.
- Sonnenstand ist eine Näherung (Ortszeit ≈ MEZ/MESZ) – ausreichend für Raumwirkung, nicht für Statik.
