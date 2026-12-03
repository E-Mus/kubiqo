/**
 * Ladebildschirm aus index.html. Beim Start deckt er alles ab, bis die erste Ansicht fertig ist;
 * beim Projektwechsel liegt er halbtransparent über der Oberfläche, bis Möbel und Materialien bereit sind.
 * Darin läuft das Möbel-Tetris; wer selbst spielt, verlässt den Bildschirm erst über „Zum Planer“.
 */
import { BootGame } from './boot/BootGame';

/** Nächster Frame; in Hintergrund-Tabs (keine Frames) spätestens nach 150 ms */
export const nextFrame = () => new Promise<void>((resolve) => {
  const timer = setTimeout(resolve, 150);
  requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
});

export class Loader {
  private readonly el: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly text: HTMLElement;
  private readonly game: BootGame | null;
  private busy = false;
  /** Laden ist fertig, der Nutzer spielt aber noch */
  private waiting = false;

  constructor(el = document.getElementById('boot')) {
    this.el = el ?? document.body.appendChild(document.createElement('div'));
    this.bar = this.el.querySelector<HTMLElement>('.boot__bar i') ?? document.createElement('i');
    this.text = this.el.querySelector<HTMLElement>('.boot__text') ?? document.createElement('div');
    const canvas = this.el.querySelector<HTMLCanvasElement>('.boot__game');
    this.game = canvas ? new BootGame(canvas, this.el.querySelector<HTMLElement>('.boot__hint')) : null;
    if (this.game) {
      this.game.onModeChange = (playing) => this.el.classList.toggle('playing', playing);
      this.game.onExit = () => { if (this.waiting) this.finish(); };
      this.el.querySelector('.boot__go')?.addEventListener('click', () => this.finish());
      if (!this.el.classList.contains('done')) this.game.start();
    }
  }

  /** Fortschritt (0…1) und Text setzen und den Browser einmal zeichnen lassen */
  async step(progress: number, label: string) {
    this.bar.style.width = `${Math.round(Math.max(0.05, Math.min(1, progress)) * 100)}%`;
    this.text.textContent = label;
    // zwei Frames: einer zum Übernehmen der Änderung, einer zum Zeichnen
    await nextFrame();
    await nextFrame();
  }

  show(overlay: boolean) {
    this.waiting = false;
    this.el.classList.toggle('overlay', overlay);
    this.el.classList.remove('done', 'ready');
    this.game?.start();
  }

  /** Ausblenden; läuft gerade ein selbst gespieltes Spiel, bleibt es offen, bis der Nutzer weitergeht */
  hide() {
    if (this.game?.playing) {
      this.waiting = true;
      this.el.classList.add('ready');
      this.text.textContent = 'Der Planer ist bereit.';
      return;
    }
    this.finish();
  }

  private finish() {
    this.waiting = false;
    this.el.classList.remove('ready', 'playing');
    this.el.classList.add('done');
    this.game?.stop();
  }

  /**
   * Führt eine Aktion hinter dem Ladebildschirm aus. `work` baut synchron um,
   * `ready` wartet, bis die Ansicht gezeichnet ist. Mindestdauer verhindert Flackern.
   */
  async run(label: string, work: () => void | string, ready: () => Promise<void>): Promise<void | string> {
    if (this.busy) return work();
    this.busy = true;
    const started = performance.now();
    try {
      this.show(true);
      await this.step(0.3, label);
      const result = work();
      await this.step(0.75, 'Möbel und Materialien werden vorbereitet …');
      await ready();
      await this.step(1, 'Fertig');
      const rest = 350 - (performance.now() - started);
      if (rest > 0) await new Promise((resolve) => setTimeout(resolve, rest));
      return result;
    } finally {
      this.hide();
      this.busy = false;
    }
  }
}
