# kubiqo

Maßstabsgetreue 3D-Einrichtungsplanung mit eigenen Projekten, live unter
https://e-mus.github.io/kubiqo/. Die App läuft im Browser mit Three.js, TypeScript und Vite.
Zwei Beispielprojekte mit Varianten sind enthalten.

Das Logo baut den Namen aus Möbeln: k = Bettpfosten mit Leiter, u = Sofa, b = Regal mit Schallplatte,
i = Stehlampe, q = Standspiegel, o = Sitzpouf (`src/ui/logo.ts`, dazu Ladebildschirm und Favicon in `index.html`).

## Starten

```bash
npm install
npm run dev        # http://localhost:5183
npm run build      # Produktionsbuild nach dist/
npm run validate   # prüft die synthetischen Beispielvarianten ohne Browser
npm run validate:projects  # prüft Migration, Grundrisse, Öffnungen und Starteinrichtungen
```

## Eigenes Projekt

1. Öffne den Projektnamen oben und wähle **Neues Projekt**.
2. Gib die Innenmaße in Zentimetern ein. Bei der L-Form misst du auch die Aussparung oben rechts. Bei der Form **Mit schräger Ecke** gibst du an, wie weit die Schräge unten links entlang der unteren und der linken Wand reicht. Fenster können ein- oder zweiflügelig sein.
3. Lege bei Bedarf Türen und Fenster an. Die Markierung in der Vorschau zeigt, von welcher Ecke der Abstand entlang der Wand gemessen wird.
4. Starte leer oder mit einer Einrichtung für Schlafzimmer, Wohnzimmer oder Arbeitszimmer. Der Assistent setzt nur Möbel ein, für die er eine freie Position findet.

Unter **Raum → Standort & Ausrichtung (optional)** wählst du eine ungefähre Region oder eigene Koordinaten mit Zeitzone und Sommerzeit sowie die Himmelsrichtung der oberen Wand. Ohne Angabe gilt Mitteleuropa (MEZ/MESZ). Die Angaben dienen nur dem Sonnenstand und bleiben im Browser. Ansichten, Lichtgruppen, Kinomodus und Sichtachsen erscheinen nur, wenn passende Möbel im Plan stehen. Wählst du die Sitz-, Schreibtisch- oder Bettansicht erneut, springt sie zum nächsten passenden Möbel.

Im Bereich **Raum** kannst du Maße und Öffnungen nachträglich bearbeiten. Vorhandene Möbel behalten ihre Positionen. Die Analyse zeigt Konflikte, falls sie nach einer Änderung in eine Wand oder einen Öffnungsbereich ragen. Der Möbelkatalog lässt sich durchsuchen. Maße, Ausführungen und Materialien stellst du in den Eigenschaften ein.

Möbel wachsen mit, statt sich zu strecken. Beim Bücherregal folgt die Zahl der Fächer der Höhe, ab 100 cm Breite kommen Trennwände dazu. Beim Kleiderschrank folgen die Türen der Breite, beim Sideboard die Fronten, bei der Kommode die Schubladen der Höhe. Bei der Couch werden die Sitzkissen mehr, während Armlehnen und Ottomane gleich bleiben. Die Automatik lässt sich je Möbel abschalten; dann gilt die zuletzt berechnete Anzahl. Regale füllen sich mit Büchern, Ordnern, Boxen oder Deko. Über den Eigenschaften steht, was daraus folgt, etwa „6 Fächer à 34 cm“. `npm run validate:furniture` baut alle Möbel mit minimalen und maximalen Maßen.

## Beispielprojekte, Löschen und Ladebildschirm

Beim ersten Start legt die App zwei frei entworfene Beispielprojekte an. Ein Studio mit Balkon zeigt mehrere Einrichtungsvarianten. Der zweite Raum zeigt den Umgang mit einem schrägen Grundriss. In der Projektübersicht fügst du unter **Beispielprojekte** jederzeit eine neue Kopie hinzu. Projekte löschst du in der Übersicht, Varianten unter **Varianten** mit dem Papierkorb. Das letzte Projekt bleibt erhalten.

In der Projektübersicht kannst du **Wohnungen** anlegen. Ordne vorhandene Räume über das Feld **Wohnung** zu oder lege innerhalb der Wohnung neue Räume an. Die Übersicht zeigt die Summe der Raumflächen. Jeder Raum hat einen eigenen Grundriss und eigene Varianten.

Die Projekte werden in IndexedDB im Browser gespeichert. Unter **Einstellungen** siehst du den Speicherstatus. Mit **Alle Projekte exportieren** in der Projektübersicht speicherst du eine JSON-Sicherung mit Wohnungen, Grundrissen, Möbeln, Varianten und Einstellungen. Über **Exportieren** in einer Wohnung sicherst du nur deren Räume. **Sicherung importieren** fügt die gesicherten Wohnungen und Projekte als Kopien hinzu und öffnet einen Raum aus der Sicherung. Einzelne Projekte lassen sich über die JSON-Schaltflächen in der Kopfleiste exportieren und importieren.

## PDF-Berichte drucken

Über **PDF-Bericht erstellen** in der Kopfleiste wählst du ein Variantendossier oder einen Variantenvergleich. Aus dem Vergleichsdialog öffnet **PDF-Bericht** direkt den Variantenvergleich. Beide PDFs verwenden A4 Hochformat und können 3D-Ansichten einbetten.

Im Vergleich stehen gleich skalierte Grundrisse, Flächen-Heatmaps und 3D-Ansichten der gewählten Varianten nebeneinander. Das Dossier vertieft eine Variante mit bemaßtem Grundriss, Schnittzeichnungen, mehreren Blickrichtungen und einer Lichtstudie zum Sonnendatum des Projekts. Die Lichtgrundrisse zeigen die sichtbare Verglasung auf Arbeitshöhe sowie den geometrisch berechneten direkten Sonneneinfall auf den Boden zu festen Ortszeiten. Maße, Möbelliste und Analysebefunde stehen auf den Detailseiten. Wähle im Druckdialog **Tatsächliche Größe** oder **100 %**, damit der aufgedruckte Maßstab gilt.

Im PDF-Dialog kannst du die Basisvariante für die Änderungsliste wählen und die Abschnitte anpassen. Preis, Produktlink und Notiz eines Möbels erfasst du in dessen Eigenschaften. Eingetragene Preise fließen in die Summe ein. Die Stauraumangabe schätzt das nutzbare Volumen aus den Modellmaßen.

## Räume modellieren, bearbeiten und teilen

Im Projektassistenten lassen sich Ecken eines freien Grundrisses und Öffnungen in der Vorschau verschieben. Im Reiter **Raum** stellst du Boden und Wandfarben ein und ergänzt Dachschrägen, feste Bauteile sowie Elektroanschlüsse. Im Reiter **Szene** wählst du mit Umschalt mehrere Möbel aus. Dort kannst du sie gruppieren und über die Eigenschaften ausrichten oder verteilen.

**Projekt teilen und 3D exportieren** erzeugt einen Link, der Raum, Einrichtung und Varianten als komprimierte Daten im URL-Fragment enthält. Wer den Link hat, kann das Projekt importieren. Aus demselben Dialog kannst du die eingerichtete Innenhülle als GLB herunterladen.

## Einrichtungsvarianten vorschlagen

Unter **Varianten → Varianten vorschlagen** arbeitest du mit den Möbeln aus deinem Entwurf oder wählst eine Raumvorlage. Sperre Möbel in der Objektliste, um ihre Position und Ausrichtung in die Vorschläge zu übernehmen. Stell ein, wie wichtig dir freie Fläche, ein fensternaher Arbeitsplatz und gut erreichbare Sitzplätze sind.

Jeder Vorschlag zeigt einen Grundriss und die Gründe für seine Bewertung. Du kannst einzelne Vorschläge als Varianten speichern und danach im Planer laden, vergleichen oder als PDF exportieren.

Beim Start und beim Wechsel des Projekts zeigt die App einen Ladebildschirm, bis Möbel, Materialien und das erste Bild bereit sind. Ein Klick oder Tipp aufs Logo startet ein Möbel-Tetris, im Ladebildschirm ebenso wie jederzeit oben links in der App, mit Regal, Kommode, Bett, TV-Board, Schreibtisch, Sofa, Stuhl, Stehlampe und Pflanze. Pfeiltasten oder Wischen schieben, Tippen oder ↑ dreht, Leertaste oder Wischen nach unten lässt fallen, Esc beendet. Ist die App fertig geladen, während jemand spielt, erscheint **Zum Planer** statt eines Abbruchs.

Die frei entworfenen Beispielprojekte werden in `src/projects/examples.ts` registriert.

## Veröffentlichen auf GitHub Pages

Der Workflow `.github/workflows/pages.yml` baut die App bei jedem Push auf `main` und veröffentlicht `dist/`. Einmalig im Repository unter **Settings → Pages** als Quelle **GitHub Actions** wählen. Impressum und Datenschutzerklärung erreichst du über die Links in der Statusleiste und in der Projektübersicht. Die Pflichtangaben stehen in `src/config/legal.ts`; solange dort etwas fehlt, bricht `npm run check:legal` und damit der Deploy ab. Die App nutzt relative Pfade (`base: './'`) und läuft deshalb unter `https://<konto>.github.io/<repo>/`. Projekte bleiben im Browser der Besucher gespeichert.

Bei Pull Requests prüft ein eigener Workflow den Build, Projekte, Möbel und die Fehlerreferenz der synthetischen Beispielvarianten. Den Abgleich mit den bekannten Konflikten startest du lokal mit `npm run validate -- --baseline scripts/layout-error-baseline.json`.

Das Film-Symbol im Projektkopf öffnet eine automatische zwölf Sekunden lange Kamerafahrt. Mit **Video speichern** zeichnet der Browser die Fahrt auf und lädt sie als WebM oder MP4 herunter. Das verfügbare Format hängt vom Browser ab.

## Bedienung (Kurzfassung)

| Aktion | Eingabe |
|---|---|
| Ansichten | Toolbar oder `1` Perspektive · `2` Draufsicht · `3` Isometrie · `4` Begehen · `5` Schreibtisch · `6` Sitzmöbel · `7` Bett |
| Werkzeuge | `V` Auswählen/Ziehen · `G` Verschieben-Gizmo · `E` Drehen-Gizmo · `M` Messen |
| Möbel | Ziehen = verschieben (rastet an Raster & Wänden ein, `Alt` = frei) · `R`/`⇧R` 15°/90° · Pfeile 1 cm (`⇧` 10 cm) · `⌘D` duplizieren · `Entf` löschen · `F` fokussieren |
| Verlauf | `⌘Z` / `⇧⌘Z` |
| Kino | `C` Kinomodus (Leinwand mit Standbild, alle Leuchten gedimmt, Kronleuchter aus) |
| Begehen | `WASD`/Pfeile, `Shift` schneller, Maus ziehen zum Umsehen |

Zahlenfelder lassen sich wie in Figma durch Ziehen am Feldnamen ändern. Felder mit
**A** markieren Annahmen, die noch nachgemessen werden müssen.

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

## Daten

- Projekte mit Raum, Plan, Einstellungen und Varianten werden automatisch im Browser gespeichert. Beim ersten Start unter derselben Adresse werden vorhandene WG-Daten aus diesem Browser übernommen.
- Der JSON-Export sichert das geöffnete Projekt. Vollständige JSON-Dateien werden als zusätzliche Projekte geöffnet. Ältere Dateien, die nur Möbel enthalten, laden den Plan im geöffneten Projekt. Ein PNG-Screenshot ist ebenfalls verfügbar.

Technische Details: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md).


## Darstellung: Farbe ⇄ White Model

Der Würfel-Knopf mit Punkt in der Werkzeugleiste schaltet zwischen der farbigen Darstellung und einem weißen Architekturmodell um. Geometrie, Einrichtung und Lichter (inkl. Animationen und Lichtfarben) bleiben gleich, nur die Materialien wechseln.
Fenster- und Türflügel öffnen sich nur so weit, wie Möbel es zulassen.

## Standort und Tageslicht

Im Bereich **Raum** legst du Nordrichtung, Region und Zeitzone fest. Der Bereich **Tageslicht** zeigt den Sonnenstand für Datum und Uhrzeit. Im Bericht ergänzt eine eigene Lichtseite die 3D-Ansicht um maßstäbliche Lichtgrundrisse.

## Showcase-Bildserie

Der Entwicklungsserver kann Demo-Ansichten aus `src/showcase/shots.ts` rendern. Mit `await wgShowcase.renderAll()` speicherst du Bilder lokal. `wgShowcase.end()` stellt die vorherige Ansicht wieder her.
