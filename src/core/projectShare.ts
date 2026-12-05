import { EXPORT_FORMAT, type ExportFile } from './store';

const SHARE_PREFIX = '#p=';
const MAX_PROJECT_BYTES = 16 * 1024 * 1024;

export function hasProjectLink(hash: string): boolean {
  return hash.startsWith(SHARE_PREFIX);
}

export async function makeProjectLink(project: ExportFile, address: string): Promise<string> {
  const source = new Blob([JSON.stringify(project)]);
  if (source.size > MAX_PROJECT_BYTES) throw new Error('Das Projekt ist für einen Link zu groß. Exportiere es als JSON.');
  const stream = source.stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)));
  }
  const url = new URL(address);
  url.hash = SHARE_PREFIX + btoa(parts.join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return url.href;
}

export async function readProjectLink(hash: string): Promise<{ project: ExportFile; text: string }> {
  if (!hasProjectLink(hash)) throw new Error('Der Link enthält kein Projekt.');
  const data = hash.slice(SHARE_PREFIX.length);
  if (data.length > 2 * MAX_PROJECT_BYTES || !/^[\w-]+$/.test(data)) throw new Error('Der Projektlink ist ungültig oder zu groß.');
  const binary = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (value) => value.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  const parts: string[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_PROJECT_BYTES) {
        await reader.cancel();
        throw new Error('Der Projektlink ist zu groß.');
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
  } finally {
    reader.releaseLock();
  }
  const text = parts.join('');
  const project = JSON.parse(text) as ExportFile;
  if (project?.format !== EXPORT_FORMAT || project.version !== 1 || !Array.isArray(project.plan?.items)) {
    throw new Error('Der Link enthält kein unterstütztes Raumplaner-Projekt.');
  }
  return { project, text };
}
