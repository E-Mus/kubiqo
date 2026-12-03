/** Bricht ab, solange Impressum-Pflichtangaben in src/config/legal.ts fehlen (vor dem Deploy). */
import { missingLegalFields } from '../src/config/legal';

declare const process: { exitCode?: number };
const missing = missingLegalFields();
if (missing.length) {
  console.error(`Impressum unvollständig, bitte in src/config/legal.ts ergänzen: ${missing.join(', ')}`);
  process.exitCode = 1;
} else console.log('Impressum und Datenschutz: Pflichtangaben vollständig.');
