# Technische Architektur

## Grundprinzipien

- **Einheiten**: intern Meter, UI zeigt Zentimeter. Nur das Aufmaß in `config/room.ts`
  ist in cm notiert (so wie gemessen) und wird von `resolveRoom()` umgerechnet.
- **Koordinaten**: Ursprung oben links an der Balkonseite, `x` nach rechts, Skizzen-`y` = Three.js-`z`
  (nach unten / zur Tür). Drehung `rot` um +Y; `rot = 0` heißt: Vorderseite zeigt nach +z.
- **Projektzustand**: Jedes Projekt hält `RoomConfig`, `PlanState`, `Settings` und gespeicherte Varianten. Szene und Analyse werden daraus abgeleitet.
- **Parametrische Möbel**: Jedes Möbel ist eine Funktion `build(params, builder)`, die *gleichzeitig*
  Meshes und Kollisionskörper erzeugt. Dadurch passen Kollisionen immer zur Geometrie, und dieselbe
  Funktion läuft im Browser (mit Materialien) und in Node (nur Kollisionskörper, für `npm run validate`).

## Projektverwaltung und Assistent

- `core/projects.ts` definiert den Assistenten-Datentyp in Zentimetern, validiert Maße und Öffnungen und baut die Konfiguration. `config/room.ts` liefert die aufgelöste Geometrie in Metern. Öffnungen laufen vom Anfang des jeweils im Uhrzeigersinn nummerierten Wandsegments aus. Die L-Form verwendet eine Aussparung oben rechts, die Form `chamfer` eine schräge Wand unten links. Beim Wechsel der Form bleiben Öffnungen über `mapWallToShape` an derselben Raumseite. Fenster aus dem Assistenten haben einen oder zwei Flügel (`leaves`).
- `RoomConfig.layout === 'custom'` wählt den allgemeinen Grundriss mit `projectOpenings`. Konfigurationen ohne diesen Eintrag verwenden die WG-Maßkette und den bestehenden Balkonaufbau. `RoomBuilder` und die Analyse nutzen für beide dieselbe aufgelöste Geometrie.
- `ui/Projects.ts` kapselt Projektübersicht und Assistent. `ui/ProjectPlanPreview.ts` zeichnet die Vorschau, und `ui/App.ts` verbindet beide mit dem `Planner`. `layouts/starters.ts` definiert die Starteinrichtungen und verwendet dieselbe Platzierung wie der Editor.
- Beim ersten Start ohne frühere Daten legt `openProjectWorkspace` die Beispielprojekte aus `projects/examples.ts` an. Ihre Varianten sind gespeicherte Varianten. Die Einrichtungskonzepte in `layouts/presets.ts` erscheinen nicht mehr in der Oberfläche. Sie liefern die WG-Varianten des Beispiels und bleiben für `npm run validate` und die Showcases erhalten.
- `ui/logo.ts` enthält das kubiqo-Logo (Schriftzug und kompaktes „k“). `index.html` hat dieselbe Grafik für Ladebildschirm und Favicon.
- `ui/Loader.ts` steuert den Ladebildschirm aus `index.html`. `main.ts` lädt die App als eigenen Chunk nach. Start und Projektwechsel warten auf `Planner.prepareView()` (Shader kompilieren, Schatten, erstes Bild).
- `ui/boot/` enthält das Möbel-Tetris im Ladebildschirm. Ein Klick aufs Logo startet es, im Ladebildschirm oder über das Logo in der Kopfleiste (`Loader.openGame()`). Es liegt im kleinen Start-Chunk und ist deshalb schon spielbar, während die App lädt. `tetris.ts` enthält die Regeln ohne DOM: Jede Bewegung prüft vorher alle Zielzellen, sodass sich Steine nie überlappen. `pieces.ts` enthält Formen und Grafiken; abgelegte Zellen zeigen ihren Ausschnitt der vorgerenderten Grafik. `BootGame.ts` übernimmt Zeichnen und Eingabe. Solange jemand spielt, fängt es die Tasten ab, und `Loader.hide()` wartet auf **Zum Planer**.
- Der Speicher `roomplanner.projects.v1` enthält Projekte und die aktive Projekt-ID. Beim ersten Laden übernimmt der Planner die früheren `wgplanner.*`-Einträge. Beim Wechsel speichert er offene Änderungen und verwaltet den Undo-Verlauf je Projekt für die laufende Sitzung. Der JSON-Export bleibt beim Format `wg-zimmer-planner` Version 1 und ergänzt Projektname und Einstellungen.

## Darstellung und Kamerafahrt

- `scene/Planner.ts` fordert Frames bei Änderungen an. Ziehen und Gizmo bündeln Eingaben pro Frame. Die vollständige Analyse läuft am Ende der Interaktion. Animationen für Türen, Beleuchtung und den Tageslauf halten ihre Frames selbst aktiv.
- `render/Viewport.ts` verwendet beim Bewegen einen günstigeren Renderpfad ohne Ambient Occlusion. Bei Stillstand und für Screenshots greift die gewählte Bildqualität. Schattenkarten werden bei Licht- oder Geometrieänderungen aktualisiert.
- `ui/RoomTrailer.ts` nutzt eine eigene Kamera auf Basis der Raumgrenzen. Die Aufnahme verwendet `canvas.captureStream` und `MediaRecorder`. Für die Dev-Showcases wählst du den WG-Grundriss und das benötigte Einrichtungskonzept.

## Module

```
src/
├─ config/
│  ├─ room.ts          Zentrales Aufmaß (cm), Annahmen, resolveRoom() → Wände, Öffnungen,
│  │                   Flügel-Schwenkbereiche, Abweichungsprotokoll, Maßketten-Ausgleich
│  ├─ regions.ts       Ungefähre Regionen für den optionalen Standort (Breite, Länge, Zeitzone)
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
├─ projects/examples.ts Beispielprojekte „Altbau-Loft mit Balkon“ und „Plattenbude mit Schräge“ für den ersten Start und die Projektübersicht
├─ projects/olli.ts    Zimmer Olli: Aufmaß, Möbelbestand, Varianten A–D → projekte/zimmer-olli.json
├─ layouts/presets.ts  Varianten A–F (in cm wie in der Skizze), mit Begründung
├─ room/RoomBuilder.ts Wände als Extrusion mit Aussparungen + Gehrungsfüller, Kastenfenster,
│                      Balkontür, Eingangstür (animierte Flügel), Balkon, Decke, Boden
├─ render/
│  ├─ textures.ts      Prozedurale Canvas-Texturen (Buche, Eiche, Dielen, Bouclé, Teddy, Testbild …)
│  ├─ materials.ts     PBR-Materialbibliothek (MeshStandard/MeshPhysical mit Sheen/Clearcoat)
│  ├─ sun.ts           Sonnenstand aus Datum/Uhrzeit/Ort/Ausrichtung, Zeitzone + Sommerzeitregel (EU/US/Süd/keine)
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
- Sonnenstand ist eine Näherung (Zeitzone mit fester Sommerzeitregel, Umstellungsstunde genähert) – ausreichend für Raumwirkung.
