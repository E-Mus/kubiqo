# WG-Zimmer · 3D Interior Planner

Maßstabsgetreue, interaktive 3D-Einrichtungsplanung für genau dieses WG-Zimmer
(18,1 m², 302 cm Deckenhöhe, Balkon, Doppelkastenfenster, Eingang in der Schräge).
Three.js + TypeScript + Vite, läuft komplett lokal, keine externen Dienste.

## Starten

```bash
npm install
npm run dev        # http://localhost:5183
npm run build      # Produktionsbuild nach dist/
npm run validate   # prüft alle sechs Varianten ohne Browser (Kollisionen, Wege, Kino, Ergonomie)
```

## Bedienung (Kurzfassung)

| Aktion | Eingabe |
|---|---|
| Ansichten | Toolbar oder `1` Perspektive · `2` Draufsicht · `3` Isometrie · `4` Begehen · `5` Schreibtisch · `6` Couch · `7` Hochbett |
| Werkzeuge | `V` Auswählen/Ziehen · `G` Verschieben-Gizmo · `E` Drehen-Gizmo · `M` Messen |
| Möbel | Ziehen = verschieben (rastet an Raster & Wänden ein, `Alt` = frei) · `R`/`⇧R` 15°/90° · Pfeile 1 cm (`⇧` 10 cm) · `⌘D` duplizieren · `Entf` löschen · `F` fokussieren |
| Verlauf | `⌘Z` / `⇧⌘Z` |
| Kino | `C` Kinomodus (Leinwand mit Standbild, alle Leuchten gedimmt, Kronleuchter aus) |
| Begehen | `WASD`/Pfeile, `Shift` schneller, Maus ziehen zum Umsehen |

Zahlenfelder lassen sich wie in Figma durch Ziehen am Feldnamen ändern. Felder mit
**A** markieren Annahmen, die noch nachgemessen werden müssen.

## Gestaltung & Möbel (Stand der Überarbeitung)

- **Hochbett** wie gebaut: Säulen, Balken, Kopfbänder 12 × 8 cm; die Längsbalken liegen oben auf den Säulen, plan mit der Matratzenoberkante; die Stirnbalken tragen tiefer Bretter → Lattenrost → Matratze. Kein Geländer.
  - **Oben** (über der Matratze) und **unten** (unter dem Bett) getrennt einstellbar – je Seite und mit eigenem Bretter-Stil, Material, Vorhangstoff und Zuziehgrad, damit sich alles mischen lässt.
  - **Stauraum**: Regalbretter zwischen den Säulen mit Anzahl, Höhenbereich (oder eigenen Höhen), Tiefe, Trennwänden, optional mit Rückwand und Bücher-Füllung.
  - **Licht am Bett**: Lichterkette (Rahmen, um die Säulen, Sternenhimmel unter der Decke, unter den Balken) mit Programmen Funkeln/Atmen/Lauflicht, LED-Streifen unter dem Bett.
  - **Leiter**: Kunststoff-Absperrschrankengitter hochkant und senkrecht (die Lamellen werden zu Sprossen) oder Holzleiter – an jeder Seite, am Kopf-/Fußende, mittig oder frei.
  - **Ablage oben**: Brett im Rahmen, Obstkiste, Brett quer über die Balken, Bord auf dem Balken, Hängeablage vorne/hinten – optional mit Leselampe.
  - **Varianten-Chips** im Eigenschaften-Panel: Pur, Koje, Bücherwand, Höhle, Holzkoje, Baustelle, Lattenwand + Leiter- und Ablage-Schnellwahl.
- **Doppelkastenfenster und Kastendoppel-Balkontür** mit Oberlichtern; beide Flügelebenen öffnen nach innen. Balkon über die ganze Breite.
- **Boden**: rot lackierte Dielen, Lack blättert ab (grau darunter) – Abnutzung einstellbar.
- **Hochebene**: zweite Ebene z. B. über der Eingangstür (Unterkante über der Tür), Ecke passend zur Schräge abschrägbar, Säulen/Kopfbänder/Wandauflager, Nutzung als Chill-Fläche oder Ablage.
- **Truhe** statt Couchtisch, **Obstkisten** statt Sideboard, **Vorhänge** für Fenster/Bett (Leinen, Voile, Samt, Bauplane, Absperrnetz).
- **Schreibtisch mit Kallax**: Das Regal ist fester Teil des Tischs (hinten darunter oder links/rechts daneben) und bewegt sich immer mit.
- **Lichtkonzepte** (Licht-Tab): Alles an, Gemütlich, Kino, Baustellen-Party, Arbeiten, Nachtlicht. Warnleuchten (auf Leitbake, Pfosten, solo, Wand, Kegel, Absperrung) mit Programmen Dauer/Blinken/Doppelblitz/Atmen/Lauflicht/Zufall und Versatz; bei „Baustellen-Party“ läuft ein Lauflicht einmal rund durch den Raum. LED-Streifen für indirektes Licht (Boden, Wand/Bias hinter dem Bild, Deckenvoute).
- **Baustelle & Straße**: Leitkegel mit Warnleuchte, Kabeltrommel, Europaletten, Getränkekisten, Gerüstbohlen-Regal, Ölfass, Verkehrsschild, Baustrahler, Absperrung.

## Was die App prüft

- **3D-Kollisionen** auf Bauteilebene (Säulen, Kopfbänder, Regale, Monitore, Armlehnen …) –
  ein Schreibtisch *unter* dem Hochbett ist keine Kollision, ein Monitor im Kopfband schon.
- **Lüften**: frei öffenbare Fläche (Balkontür, Oberlichter, Fenster) gegen einen Richtwert von 1/20 der Bodenfläche – inkl. Hinweis, ob die Oberlichter vom Hochbett aus erreichbar sind.
- **Fenster & Türen**: Schwenkbereiche der inneren Fensterflügel und Oberlichter, der Balkontür und der
  Eingangstür (inkl. Höhenbereich), dazu Schranktüren und Sideboard-Fronten.
- **Laufwege**: breitester Weg von der Eingangstür zu Fenster, Balkontür, Leiter,
  Arbeitsplatz, Couch, Schrank (5-cm-Raster, Hindernisse < 1 m Höhe) + Heatmap.
- **Arbeitsplatz**: Tischhöhe vs. Körpergröße, maximal fahrbare Tischhöhe (z. B. durch
  Kopfbänder begrenzt), Kopffreiheit unter dem Bett, Lichteinfall links/rechts, Bewegungsfläche.
- **Heimkino**: Projektionsverhältnis/Zoombereich, tatsächliche Bildgröße, Hindernisse im
  Lichtkegel, Kopfschatten, Bild auf Wandfläche/über Öffnungen, Sideboard unter dem Bild,
  Sichtachsen (Sehwinkel, seitlicher und vertikaler Winkel, Verdeckung) für alle Sitzplätze
  und das Hochbett.

## Sechs Einrichtungskonzepte

| | Konzept | Kern |
|---|---|---|
| A | Bestehende Einrichtung | Bett links Richtung Fenster, Arbeitsplatz darunter, Couch weiter unten, Bild rechts, Gang rechts |
| B | Arbeitsplatz am Fenster | Tisch direkt vor dem Fenster (Flügel schwenken über die Monitore), Bett quer hinten, Wohnbereich mit Bild links |
| C | Integriertes Büro | Bett parallel zur Fensterwand, Schreibtisch quer darunter, Regale zwischen den Säulen, L-Couch |
| D | Großzügige Lounge | L-Couch 260 + Ottomane 175 cm in der Versatznische, 195-cm-Bild direkt auf der Wand |
| E | Raumzonierung | Bett als Raumteiler mit Regalwand: Fensterzone · Arbeitszone · Wohnzone |
| F | Lounge-Loft | Arbeitshöhle unter dem Bett hinten, Tageslichtdrittel als Lounge, Kino links |
| G | Hochebene & Ankleide | Wie B, dazu Hochebene über der Eingangstür (232 cm) als Fortsetzung des Betts, Regalwand neben der Leiter, Ankleide unter dem Bett |
| H | Hochebene & Durchgang | Wie G, aber mit Einbauschrank in der Hochebene (Säulen = Schrankecken, Schalungsplatten, Gerüstrohr-Stange, Bauplane), offen zum Raum; Regale unter dem Bett an allen Wandseiten und hinter der Leiter; Weg vom Eingang unter dem Hochbett durch |
| I | Schrankwand & Eckcouch | Einbauschrank läuft 1,5 m vor dem Hochbett weiter: 40 cm Brüstung als Geländer/Sichtschutz, Stufe mit Absperrgitter-Leiter, begehbare Ankleide unter dem Bett; Eckcouch unter der Brüstung zum Draufspringen |
| J | Kaufmöbel: KLEPPSTAD & KALLAX | Wenig Eigenbau (nur Hochebene): IKEA KLEPPSTAD 79×55×176 + KALLAX 1×4 vor dem Fußende, zum Raum offen; Absperrgitter-Leiter an der Hochebene zwischen Schrank und Couch; Deko-Bretter zwischen den Säulen, sichtbar aus dem Eingangstunnel (ca. 125 €) |
| K | Kaufmöbel: PAX mit Vorhang | Wie J, aber PAX-Korpus 100×58×201 mit Vorhang statt Türen; Oberseite als Ablage neben dem Bett (ca. 100 € + Innenausstattung) |
| L | Kaufmöbel: Baumarkt & MULIG | Verzinktes Schwerlastregal 90×45×180 + MULIG-Kleiderständer im Tunnel als Ankleide (ca. 65 €) |
| M | Kallax-Wand & Eckcouch | KALLAX 5×5 + 1×4 über die ganze Bettlänge, Absperrgitter-Leiter davor, Eckcouch; Ecke über der Tür als eine 42-mm-Platte auf Bettniveau ohne Säule (Statik: `npm run plate`); offener Eingang, Ankleide unterm Bett |
| N | Kallax-Turm & Eckcouch | Wie M, aber KALLAX unten 4×4 + 2×4, oben 4×2 + 2×2 (223 × 223 cm): 11 cm über der Matratze als Geländer/Sichtschutz, oben offene Fächer vom Bett aus |
| O | Kallax-Turm, Couch links | Wie N gespiegelt: Eckcouch links in der Ecke an der KALLAX-Wand (Ottomane vor den Regalen), Leinwand rechts, Beamer über der Couch, Leiter vor dem 2×4 |
| P | Kallax-Turm mit Netz | Wie O, über der Tür ein Loftnetz auf 235 cm mit Rahmen vorne/bettseitig; Kräfte siehe `npm run plate` |
| Q | Kallax-Turm & Tunnel | Ganze KALLAX-Wand (4×4 + 2×4, oben 4×2 + 2×2) schließt die Diele, einziger Weg in den Raum ist der Tunnel unter dem Bett; Loftnetz über der Tür; Samtvorhänge an Deckenschienen über die ganze Raumbreite vor Bett/Netz und zwischen Bett und Netz; Eckcouch 250 rechts |
| R | Kallax-Treppe (Podest 191) – Showcase | KALLAX-Treppe mit Graffiti & Stickern und Griff am oberen 2×2, Netz-Ablage (nur Kissen) ohne Rahmen, Lichterkette an allen Säulen/Balken/Kopfbändern + Bettnische, Steuerterminal am Bett, Kopfende-Regal mit 5 Böden & Puppenköpfen, Lichttunnel an der Wandseite oben unterm Bett (Startbahn/statisch), Kronleuchter mit Sternburg-Kronkorken, Schreibtischlampe, moosgrüne Vorhänge (Öffnung am Einstieg), FRIHETEN, Medienbrett, Technikregal, überdachter weißer Balkon mit Eckbank, Kästen & Lichterkette, Außenwelt (4. Stock, Straße, Häuser) |
| S | Kallax-Treppe (Brüstung 224) | Wie R, aber 2×3 auf dem 3×4 (224): Einstieg ins Netz, Brüstung vor der Diele |

Alle Varianten sind kollisionsfrei, halten Fenster, Balkontür und Eingangstür frei und werden
im Dialog **Varianten vergleichen** nebeneinander bewertet. Verbleibende Hinweise sind
echte Zielkonflikte (z. B. eingeschränkte Sicht vom Hochbett bei diagonal liegender
Projektionsfläche) und werden bewusst angezeigt statt kaschiert.

## Abweichungen im Aufmaß (dokumentiert, nicht ignoriert)

1. **Schräge Eingangswand**: gemessen 135 cm, aus den Eckpunkten ergeben sich 128,4 cm (Δ −6,6 cm).
   Die Kontur bleibt vorerst wie angegeben; Korrektur über *Raum → Raumkontur*.
2. **Maßkette Fensterwand**: 20,5 + 119,5 + 53,5 + 127,5 + 46,5 = 367,5 cm statt 357,4 cm (Δ −10,1 cm).
   Vorläufig werden nur die Wandstücke skaliert (Faktor 0,916), Fenster- und Türbreite bleiben
   wie gemessen. Alternativ wählbar: ganze Kette skalieren / linkes bzw. rechtes Wandstück anpassen.

Alle Annahmen (Wandstärken, Brüstung, Fensterhöhe, Türband, Balkontiefe, Himmelsrichtung,
Kopfband-Maße, lichte Höhe unter dem Bett …) stehen zentral in
[`src/config/room.ts`](src/config/room.ts) bzw. als Parameter der Möbel und sind in der
Oberfläche editierbar.

## Daten

- Automatisches Speichern im LocalStorage (aktueller Plan, Raumgeometrie, Einstellungen, Varianten).
- JSON-Export/-Import (Raum + Plan + gespeicherte Varianten), PNG-Screenshot.

Technische Details: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).


## Statik-Überschlag Platte über der Tür

`npm run plate` rechnet die „Hochebene“ als eine einzige Platte (Trägerrost im 4-cm-Raster, Biege- und Drillsteifigkeit, Balken als Stäbe) für mehrere Plattenstärken und Auflagerkombinationen. Lasten: 2,0 kN/m² Fläche und 2,0 kN Einzellast auf 12 × 12 cm an der ungünstigsten Stelle, γG 1,35 / γQ 1,5, kmod 0,8, γM 1,3. Materialwerte sind konservativ angesetzt. Das ist ein Überschlag und ersetzt keine Statik.


## Darstellung: Farbe ⇄ White Model

Der Würfel-Knopf mit Punkt in der Werkzeugleiste schaltet zwischen der farbigen Darstellung und einem weißen Architekturmodell um. Geometrie, Einrichtung und Lichter (inkl. Animationen und Lichtfarben) bleiben gleich, nur die Materialien wechseln.
Fenster- und Türflügel öffnen sich nur so weit, wie Möbel es zulassen.

## Standort, Tageslicht und Verschattung

**Standort:** Schnellerstraße 62, 12439 Berlin, 4. OG. Daten aus OpenStreetMap (© OSM-Mitwirkende, ODbL), Gebäude-Way 542920507 bei 52,4527° N / 13,5251° O.

| Wert | Stand | Quelle |
|---|---|---|
| Fassadennormale (Balkonseite) | 18,6° (NNO, Richtung Spree) | OSM-Umriss |
| Häuser gegenüber | Fassaden ab ca. 21,4–22,8 m | OSM |
| Straßenmitte | 12,6 m vor der Fassade | OSM |
| Grundrisse der Umgebung | 22 Gebäude | OSM, `src/config/siteData.ts` |
| Geschosse gegenüber | 5 + Dach | eigene Angabe (OSM nennt 3–4 + Dach) |
| Fußboden über Straße | 14,2 m | geschätzt |
| Geschosshöhe | 3,30 m | geschätzt |
| Dachgeschoss | 3,50 m | geschätzt |
| Gehweg / Fahrbahn | 6,1 m / 13 m | geschätzt |
| Lage des Zimmers in der Fassade | 10,2 m ab Ostende | geschätzt |

Alle geschätzten Werte lassen sich unter **Raum → Standort & Umgebung** ändern; sie sind dort mit **A** markiert.

**Sonnenstand:**
- NOAA-Algorithmus mit Refraktion (`src/render/sun.ts`).
- Ortszeit MEZ/MESZ mit automatischer Sommerzeit.
- Liefert Auf- und Untergang sowie die bürgerliche Dämmerung.

**Verschattung** (`src/render/daylight.ts`):
- Von je 3 × 3 Punkten auf Fenster und Balkontür geht ein Strahl zur Sonne.
- Er wird gegen die OSM-Prismen getestet: Grundriss × (Geschosse × Geschosshöhe) plus Dach.
- Direktes Licht gibt es nur, wenn die Sonnenscheibe frei ist.
- Steht die Sonne hinter dem eigenen Haus (Azimut außerhalb 18,6° ± 90°), gibt es keine direkte Sonne.
- Balkondach und Seitenwände werfen echte Schatten über die Schattenkarte.
- Der sichtbare Himmelsanteil (Straßenschlucht plus Balkon, ca. 55 %) dämpft das diffuse Licht.
- Ergebnis für dieses Zimmer: direkte Sonne nur an Sommermorgen (etwa Mai bis August, ca. 6–8 Uhr), und auch dann nur als kleine Flecken. Abends steht die Sonne zwar vor der Fassade, die Balkon-Seitenwand verdeckt sie aber. Von Oktober bis Februar gibt es keine direkte Sonne.

**Bedienung unter Licht:**
- Uhrzeit-Regler in 1-Minuten-Schritten und Datum.
- Sprünge zu Aufgang, Mittag, Untergang, Nacht und Jetzt; Schnellwahl für die Jahreszeiten.
- Zeitraffer: 24 h in 20 s, 1, 3 oder 10 min, wahlweise in Schleife.
- Kunstlicht ist unabhängig von der Tageszeit. Lichtmodi und Gruppen (Lichterketten, LED, Baustellenlampen, Kronleuchter, Leuchten) lassen sich einzeln schalten.

## Showcase-Bildserie

- **Einstellungen:** `src/showcase/shots.ts`, 42 Shots in den Gruppen A Planung, B Atmosphäre, C Details, D Lichtstudien. Jeder Shot legt fest: Kamera, Brennweite, Modus, Datum und Uhrzeit, Lichtmodus, Schnitt und Beschriftung.
- **Renderer:** `src/showcase/showcase.ts`, läuft nur im Dev-Server.
  - In der Browser-Konsole: `await wgShowcase.renderAll()`, danach `wgShowcase.end()` (stellt den Planer wieder her).
  - Einzelbild: `await wgShowcase.render('B1')`.
- **Ausgabe:**
  - `showcase/renders/*.png`: 3840 × 2160, ohne Bedienoberfläche.
  - `showcase/preview/*.jpg`: 1920 px.
  - `showcase/portfolio/`: Portfolio-Seite.
- Gespeichert wird über den Dev-Server-Endpunkt `/__showcase-save` (siehe `vite.config.ts`, nur `serve`).
