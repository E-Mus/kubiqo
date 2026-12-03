# Raumplaner

Die App verwendet TypeScript, Vite und Three.js. Sie benötigt keinen Server für Projektdaten. Starte sie mit `npm run dev` und prüfe Änderungen mit `npm run check` und `npm run build`.

- Für Projektverwaltung, Einheiten, Migration und Renderpfade siehe [Technische Architektur](docs/ARCHITEKTUR.md).
- Benutzereingaben und Raumkonfiguration sind in Zentimetern. Aufgelöste Geometrie, Möbel und Kollisionen rechnen in Metern.
- Führe für Raum- und Projektänderungen `npm run validate:projects` aus. Prüfe im Browser einen Raum mit und ohne Öffnungen, Projektwechsel, Neuladen und Import sowie das Laden eines WG-Konzepts.
- `npm run validate` prüft die historischen WG-Varianten. Die Ausgangsversion meldet 40 Fehler aus den vorhandenen Geometrien und Einrichtungskonzepten. Vergleiche bei Änderungen die einzelnen Ergebnisse ebenfalls.
- Prüfe Möbeländerungen mit `npm run validate:furniture`. Möbel wachsen mit: Fächer, Türen, Fronten und Kissen ergeben sich über `autoCount`/`countFrom` aus `src/furniture/fill.ts`, statt Teile zu strecken. Inhalt von Fächern kommt aus `fillCompartment`.
- Lege Möbelmodelle über `FurnitureDef` und den gemeinsamen `PartBuilder` an. So bleiben die 3D-Geometrie und die Analyse konsistent. Die Registrierung und die Auswahl im Katalog stehen in `src/furniture/registry.ts`.
- Historische Bild- und Videoausgaben liegen lokal in `showcase` und `showcases`. Die Shot-Konfiguration und der App-Code für die Dev-Showcases sind versioniert.
