# Abnahme der Raumplaner-Erweiterung

## Produktionsbuild

TypeScript, Build und Pflichtangabenprüfung liefen erfolgreich. Die Projektprüfung umfasst Raumformen, Öffnungen, Dachschrägen, feste Bauteile, JSON-Sicherungen, Wohnungen und die Migration des Browserspeichers. Die Möbelprüfung baut 66 Typen in 544 Maßkombinationen. Die öffentliche Layoutreferenz enthält acht synthetische Varianten und ergibt null Analysefehler. In 36 Kombinationen aus Raumform, Öffnungen und Vorlage lieferte die Suche jeweils drei unterschiedliche Vorschläge ohne Analysefehler.

## Prüfung im Browser

Ein neutraler Prüfraum ließ sich anlegen, auf 286 cm lichte Höhe ändern und mit verschobenen Möbeln wieder laden. Der Web Worker erzeugte speicherbare Varianten. Projektlinks wurden im selben Tab importiert. Die heruntergeladene GLB-Datei enthielt ein lesbares glTF-Modell.

Die Bearbeitung wurde mit Mehrfachauswahl, Gruppierung, Ausrichtung, numerischen Abständen, Undo/Redo und Kopieren zwischen Projekten geprüft. Eine Wohnung ließ sich mit ihren Räumen sichern und wieder importieren.

Beide öffentlichen Beispielprojekte wurden über die Anwendung als Variantenvergleich und als Einzeldossier exportiert. Die PDFs nutzen A4-Hochformat und eingebettete Schrift. Lesezeichen und die Vorgabe für 100 % Druckmaßstab sind in den Dateien gespeichert. Grundrisse, Flächen-Heatmaps und Schnitte sind Vektorzeichnungen. Das Dossier enthält Ansichten aus der 3D-Szene und Lichtgrundrisse für Verglasung und direkte Sonne. Plan, Auswahl, Kamera und Undo-Verlauf wurden nach dem Export abgeglichen.

## Umfang der Prüfung

- Die Druckausgabe wurde digital geprüft. Ein physischer Probedruck steht aus.
- Die Tageslichtstudie zeigt die geometrische Sicht auf die Verglasung und direkte Sonnenflecken auf dem Boden zu drei Ortszeiten.
- Wohnungen fassen separat bearbeitbare Räume und deren Varianten in einer Übersicht und einer gemeinsamen Sicherung zusammen. Ein durchgehender Wohnungsgrundriss gehört zum verbleibenden Ausbau.
- Das historische WG-Aufmaß kann über vorhandene Projektdateien weiterverwendet werden. Die öffentliche Beispielbibliothek und deren Tests verwenden fiktive Geometrien. Die historische Fehlerreferenz wurde vor der Umstellung auf fiktive Beispiele separat abgeglichen.
