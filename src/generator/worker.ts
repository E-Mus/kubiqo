/// <reference lib="webworker" />

import { generateVariants, type GeneratedVariant, type GeneratorRequest } from './generate';

export type GeneratorWorkerMessage =
  | { type: 'progress'; progress: number }
  | { type: 'result'; variants: GeneratedVariant[] }
  | { type: 'error'; message: string };

const worker = self as unknown as DedicatedWorkerGlobalScope;
const post = (message: GeneratorWorkerMessage) => worker.postMessage(message);

worker.onmessage = ({ data }: MessageEvent<GeneratorRequest>) => {
  try {
    let lastProgress = -1;
    const variants = generateVariants(data, (completed, total) => {
      if (total <= 0) return;
      const progress = Math.min(1, Math.max(0, completed / total));
      const rounded = Math.round(progress * 100);
      if (rounded === lastProgress) return;
      lastProgress = rounded;
      post({ type: 'progress', progress });
    });
    post({ type: 'result', variants });
  } catch (error) {
    post({
      type: 'error',
      message: error instanceof Error ? error.message : 'Unbekannter Fehler bei der Variantensuche.',
    });
  }
};
