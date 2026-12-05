/**
 * Impressum und Datenschutzerklärung als Dialog. Die Texte beschreiben, was die App tatsächlich tut:
 * keine Cookies, kein Tracking, keine externen Inhalte, Projekte nur im localStorage des Browsers.
 */
import { LEGAL } from '../config/legal';
import { PROJECT_STORAGE_KEY } from '../core/storageKeys';
import { THEME_STORAGE_KEY } from './theme';
import { h, icon } from './dom';
import { I } from './icons';

export type LegalPage = 'impressum' | 'datenschutz';

const missing = (value: string, label: string) => value.trim() || `[${label} fehlt]`;

function email() {
  const value = LEGAL.email.trim();
  return h('p', null, 'E-Mail: ', value ? h('a', { href: `mailto:${value}` }, value) : '[E-Mail fehlt]');
}

function address() {
  return [
    h('p', null, missing(LEGAL.name, 'Name'), h('br'), missing(LEGAL.street, 'Straße'), h('br'), missing(LEGAL.city, 'PLZ und Ort')),
    email(),
  ];
}

const section = (title: string, ...body: (Node | string)[]) => h('section', { class: 'legal-section' }, h('h3', null, title), ...body);
const p = (...body: (Node | string)[]) => h('p', null, ...body);
const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

function impressum() {
  return [
    section('Angaben gemäß § 5 DDG', ...address()),
    section('Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV', p(missing(LEGAL.name, 'Name'), ', Anschrift wie oben.')),
    section('Hinweis', p('kubiqo ist ein privates, nicht kommerzielles Projekt zur 3D-Raumplanung. Die Beispielprojekte zeigen Planungsideen. Alle Angaben ohne Gewähr.')),
    section('Haftung für Links', p('Diese Seite verlinkt auf Seiten Dritter, auf deren Inhalte ich keinen Einfluss habe. Für diese Inhalte ist der jeweilige Anbieter verantwortlich. Bei Bekanntwerden von Rechtsverletzungen entferne ich solche Links umgehend.')),
  ];
}

function datenschutz() {
  return [
    section('Verantwortlicher', p(missing(LEGAL.name, 'Name')), email(),
      h('button', { type: 'button', class: 'link-btn', onclick: () => openLegal('impressum') }, 'Anschrift im Impressum')),
    section('Kurz gesagt',
      p('kubiqo läuft vollständig in deinem Browser. Ich erhebe selbst keine personenbezogenen Daten. Es gibt keine Cookies, kein Tracking, keine Analyse-Werkzeuge, keine Konten und keine Inhalte von fremden Servern wie Schriften oder Karten.'),
    ),
    section('Hosting durch GitHub Pages',
      p('Die Website liegt bei GitHub Pages, einem Dienst der GitHub, Inc. (USA). Beim Aufruf verarbeitet GitHub technisch notwendige Daten in Server-Protokollen, insbesondere deine IP-Adresse, Datum und Uhrzeit, die abgerufene Datei und Angaben zu Browser und Betriebssystem. Das dient der sicheren und stabilen Bereitstellung der Seite. Rechtsgrundlage ist mein berechtigtes Interesse an einem zuverlässigen Betrieb nach Art. 6 Abs. 1 lit. f DSGVO.'),
      p('Dabei können Daten in die USA übermittelt werden. GitHub ist nach dem EU-US Data Privacy Framework zertifiziert. Einzelheiten: ',
        link('https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement', 'Datenschutzerklärung von GitHub'), '.'),
    ),
    section('Speicherung im Browser',
      p(`Deine Projekte (Raummaße, Türen und Fenster, Möbel, Varianten und Einstellungen) speichert die App im lokalen Speicher deines Browsers (localStorage, Schlüssel „${PROJECT_STORAGE_KEY}“). Das gilt auch für den optionalen ungefähren Standort, den du für den Sonnenstand einstellen kannst, und für das gewählte Erscheinungsbild (Schlüssel „${THEME_STORAGE_KEY}“). Diese Daten verlassen dein Gerät nicht und werden nicht an mich oder Dritte übertragen.`),
      p('Du kannst sie jederzeit löschen: einzelne Projekte und Varianten in der App oder alles über die Website-Daten in den Einstellungen deines Browsers. Rechtsgrundlage ist § 25 Abs. 2 Nr. 2 TDDDG, da die Speicherung für die von dir gewünschte Funktion unbedingt erforderlich ist.'),
    ),
    section('Import, Export, Bilder und Videos',
      p('JSON-Import und -Export, Screenshots und Kamerafahrt-Videos verarbeitet die App nur lokal. Dateien landen in deinem Download-Ordner, es wird nichts hochgeladen.'),
    ),
    section('Deine Rechte',
      p('Du hast das Recht auf Auskunft, Berichtigung, Löschung und Einschränkung der Verarbeitung sowie auf Widerspruch (Art. 15–18 und 21 DSGVO). Wende dich dafür an die oben genannte E-Mail-Adresse. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO).'),
    ),
    p(h('span', { class: 'muted small' }, `Stand: ${LEGAL.updated}`)),
  ];
}

export function openLegal(page: LegalPage) {
  document.querySelector('.legal-backdrop')?.remove();
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  const overlay = h('div', { class: 'modal-backdrop legal-backdrop', onclick: (e: Event) => { if (e.target === overlay) close(); } });
  const title = page === 'impressum' ? 'Impressum' : 'Datenschutzerklärung';
  overlay.append(h('div', { class: 'modal legal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-head' },
      h('h2', null, title),
      h('button', { class: 'link-btn', onclick: () => openLegal(page === 'impressum' ? 'datenschutz' : 'impressum') }, page === 'impressum' ? 'Datenschutz' : 'Impressum'),
      h('button', { class: 'icon-btn', 'aria-label': 'Schließen', onclick: close }, icon(I.x)),
    ),
    h('div', { class: 'modal-body legal-body' }, ...(page === 'impressum' ? impressum() : datenschutz())),
  ));
  document.addEventListener('keydown', onKey, true);
  // über der Projektübersicht (<dialog> im Top-Layer) anzeigen
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
  (dialog ?? document.body).append(overlay);
}

/** Links für Fußzeilen */
export function legalLinks(className = 'legal-links') {
  const a = (page: LegalPage, text: string) => h('button', { type: 'button', class: 'link-btn', onclick: () => openLegal(page) }, text);
  return h('span', { class: className }, a('impressum', 'Impressum'), h('span', { 'aria-hidden': 'true' }, ' · '), a('datenschutz', 'Datenschutz'));
}
