/**
 * Prüft die öffentlichen Beispielvarianten ohne Browser:
 *   npm run validate
 *   npm run validate -- --baseline scripts/layout-error-baseline.json
 *   npm run validate -- --write-baseline scripts/layout-error-baseline.json
 * Gibt Kollisionen, Laufweg-Engstellen, Heimkino- und Ergonomie-Hinweise aus.
 * Baseline nur bei bewusst akzeptierten Änderungen aktualisieren und den Diff prüfen.
 */
declare const process: { argv: string[]; exitCode?: number };
import { analyzePlan } from '../src/analysis/analysis';
import { resolveRoom } from '../src/config/room';
import type { Warning } from '../src/core/types';
import { EXAMPLE_PROJECTS } from '../src/projects/examples';

const { readFileSync, writeFileSync } = (await import('node:fs' as string)) as {
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
};

type LayoutError = Pick<Warning, 'category' | 'message'>;
type LayoutBaseline = Record<string, LayoutError[]>;

function parseOptions(args: string[]) {
  let filter: string | undefined;
  let baselinePath: string | undefined;
  let writePath: string | undefined;
  let verbose = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-v') {
      verbose = true;
    } else if (arg === '--baseline' || arg === '--write-baseline') {
      const path = args[++i];
      if (!path || path.startsWith('-')) throw new Error(`${arg} braucht einen Dateipfad.`);
      if (baselinePath || writePath) throw new Error('Nur eine Baseline-Option pro Aufruf verwenden.');
      if (arg === '--baseline') baselinePath = path;
      else writePath = path;
    } else {
      if (arg.startsWith('-') || filter !== undefined) throw new Error(`Unbekanntes Argument: ${arg}`);
      filter = arg;
    }
  }
  if (writePath && filter !== undefined) throw new Error('Eine Baseline muss alle Varianten enthalten.');
  return { filter, baselinePath, writePath, verbose };
}

function isLayoutError(value: unknown): value is LayoutError {
  return !!value && typeof value === 'object'
    && 'category' in value && typeof value.category === 'string'
    && 'message' in value && typeof value.message === 'string';
}

function readBaseline(path: string): LayoutBaseline {
  const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)
    || !Object.values(data).every((entries) => Array.isArray(entries) && entries.every(isLayoutError))) {
    throw new Error(`Ungültige Layout-Baseline: ${path}`);
  }
  return data as LayoutBaseline;
}

function extraErrors(actual: LayoutError[], expected: LayoutError[]) {
  const counts = new Map<string, number>();
  const keyOf = ({ category, message }: LayoutError) => JSON.stringify([category, message]);
  // Preset-Möbel-IDs stammen aus einem laufenden Zähler und ändern sich bei gefilterten Läufen.
  for (const error of expected) {
    const key = keyOf(error);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return actual.filter((error) => {
    const key = keyOf(error);
    const count = counts.get(key) ?? 0;
    if (count === 0) return true;
    counts.set(key, count - 1);
    return false;
  });
}

const { filter, baselinePath, writePath, verbose } = parseOptions(process.argv.slice(2));
const cases = EXAMPLE_PROJECTS.flatMap((example) => {
  const project = example.build();
  const room = resolveRoom(project.room);
  return project.variants.map((variant) => ({
    id: `${example.id}/${variant.id}`, plan: variant.plan, room, settings: project.settings,
  }));
});
const selected = cases.filter(({ id, plan }) => !filter || [id, plan.name.toLowerCase()].some((value) => value.includes(filter.toLowerCase())));
if (!selected.length) throw new Error(`Keine Variante passt zum Filter „${filter}“.`);
const baseline = baselinePath ? readBaseline(baselinePath) : undefined;
const current = new Map<string, LayoutError[]>();
let errors = 0;
for (const { id, plan, room, settings } of selected) {
  const r = analyzePlan(plan, room, settings);
  const layoutErrors: LayoutError[] = [];
  current.set(id, layoutErrors);
  console.log(`\n=== ${id} · ${plan.name} (${r.durationMs.toFixed(0)} ms) ===`);
  for (const c of r.checks) console.log(`  [${c.severity.padEnd(5)}] ${c.label}: ${c.value}`);
  for (const w of r.warnings) {
    if (w.severity === 'error') layoutErrors.push({ category: w.category, message: w.message });
    if (w.severity === 'info' && !verbose) continue;
    console.log(`   ${w.severity === 'error' ? '✗' : w.severity === 'warn' ? '!' : '·'} ${w.category}: ${w.message}`);
  }
  for (const t of r.targets) console.log(`    → ${t.label}: ${(t.width * 100).toFixed(0)} cm${t.reachable ? '' : ' (unerreichbar)'}`);
  if (r.projection) {
    const pr = r.projection;
    console.log(`    Beamer: Abstand ${((pr.throwDistance ?? 0) * 100).toFixed(0)} cm, TR ${pr.throwNeeded?.toFixed(2)}, ${pr.fits}, frei ${(100 - pr.blockedFraction * 100).toFixed(0)} %`);
  }
  for (const v of r.viewers) console.log(`    👁 ${v.label}: ${v.hAngle.toFixed(0)}° breit, ${v.offAxis.toFixed(0)}° seitlich, v ${v.vAngle.toFixed(0)}°, sichtbar ${(v.visible * 100).toFixed(0)} % ${v.blockers.join(',')}`);
  errors += layoutErrors.length;
}
console.log(`\n${errors} Fehler insgesamt`);

if (writePath) {
  writeFileSync(writePath, `${JSON.stringify(Object.fromEntries(current), null, 2)}\n`);
  console.log(`Baseline gespeichert: ${writePath}`);
}

if (baseline) {
  let added = 0;
  let resolved = 0;
  for (const [id, layoutErrors] of current) {
    const expected = Object.hasOwn(baseline, id) ? baseline[id] : [];
    for (const error of extraErrors(layoutErrors, expected)) {
      console.error(`  ${id}: ${error.category}: ${error.message}`);
      added++;
    }
    resolved += extraErrors(expected, layoutErrors).length;
  }
  if (added) {
    console.error(`\nNeue oder geänderte Fehler gegenüber der Layout-Baseline (${added}).`);
    process.exitCode = 1;
  } else console.log('Keine neuen oder geänderten Fehler gegenüber der Layout-Baseline.');
  if (resolved) console.log(`Entfallene Baseline-Einträge (${resolved}). Baseline bei gewollter Änderung aktualisieren.`);
}
