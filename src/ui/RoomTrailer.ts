import { PerspectiveCamera, Vector3 } from 'three';
import { download } from '../core/store';
import type { Planner } from '../scene/Planner';
import { h } from './dom';

const DURATION = 12_000;
const VIDEO_FORMATS = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export class RoomTrailer {
  private panel?: HTMLElement;
  private camera = new PerspectiveCamera(49, 1, 0.02, 300);
  private progress = h('progress', { max: 1, value: 0, 'aria-label': 'Fortschritt der Kamerafahrt' });
  private status = h('span', { 'aria-live': 'polite' });
  private frame = 0;
  private recorder?: MediaRecorder;
  private controls: HTMLElement[] = [];
  private focusBefore: HTMLElement | null = null;
  private preview = h('button', { type: 'button', class: 'btn', onclick: () => this.togglePlayback() }, 'Abspielen');
  private record = h('button', { type: 'button', class: 'btn primary', onclick: () => this.play(true) }, 'Video speichern');

  constructor(private planner: Planner, private root: HTMLElement, private viewport: HTMLElement) {}

  open() {
    if (this.panel || this.planner.presentation.active) return;
    this.focusBefore = document.activeElement as HTMLElement | null;
    const close = h('button', { type: 'button', class: 'btn', onclick: () => this.close() }, 'Schließen');
    const capture = typeof this.planner.viewport.canvas.captureStream === 'function' && typeof MediaRecorder !== 'undefined';
    this.record.disabled = !capture;
    this.status.textContent = capture ? '12 Sekunden · 3D-Rundflug' : '12 Sekunden · Videoexport wird von diesem Browser nicht unterstützt.';
    this.panel = h('section', { class: 'room-trailer', role: 'dialog', 'aria-labelledby': 'room-trailer-title' },
      h('div', { class: 'room-trailer-head' }, h('strong', { id: 'room-trailer-title' }, 'Automatische Kamerafahrt'), close),
      h('div', { class: 'room-trailer-status' }, this.status, this.progress),
      h('div', { class: 'row-btns' }, this.preview, this.record),
    );
    this.panel.addEventListener('keydown', (event) => event.stopPropagation());
    this.controls = [...this.root.querySelectorAll<HTMLElement>('.project-bar, .toolbar, .sidebar, .viewport, .view-hud')];
    for (const control of this.controls) control.inert = true;
    this.viewport.after(this.panel);
    document.addEventListener('keydown', this.handleKey, true);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.planner.presentation = { active: true, exterior: false, lightTime: null };
    this.planner.viewport.renderer.clippingPlanes = [];
    for (const helper of this.planner.showcaseInternals().helpers) helper.visible = false;
    this.draw(0);
    this.preview.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.play();
  }

  private handleKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.target === document.body) event.stopPropagation();
  };

  private handleVisibility = () => {
    if (document.hidden && this.frame) {
      this.stop();
      this.status.textContent = 'Kamerafahrt pausiert';
    }
  };

  private togglePlayback() {
    if (!this.frame) { this.play(); return; }
    this.stop();
    this.status.textContent = 'Kamerafahrt angehalten';
  }

  private play(record = false) {
    this.stop();
    this.draw(0);
    if (record && !this.startRecording()) return;
    this.status.textContent = record ? 'Video wird aufgenommen …' : 'Kamerafahrt läuft';
    this.preview.textContent = 'Anhalten';
    if (record) this.record.disabled = true;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      this.draw(t);
      if (t < 1) this.frame = requestAnimationFrame(step);
      else {
        this.stop(record);
        this.status.textContent = record ? 'Video wird gespeichert …' : 'Kamerafahrt beendet';
      }
    };
    this.frame = requestAnimationFrame(step);
  }

  private draw(t: number) {
    const { bounds: b, height } = this.planner.room;
    const aspect = Math.max(0.1, this.viewport.clientWidth / Math.max(1, this.viewport.clientHeight));
    const span = Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ);
    const target = new Vector3((b.minX + b.maxX) / 2, height * 0.23, (b.minZ + b.maxZ) / 2);
    const angle = 0.45 + t * Math.PI * 1.65;
    const radius = Math.max(span * 0.68, height) * (1 + 0.13 * Math.sin(t * Math.PI)) / Math.min(1, aspect);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(
      target.x + Math.sin(angle) * radius,
      height + radius * (0.45 + 0.27 * Math.sin(t * Math.PI)),
      target.z + Math.cos(angle) * radius,
    );
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    this.planner.applyVisibilityFor(this.camera, false, false, true);
    this.planner.viewport.render(this.camera, true);
    this.progress.value = t;
  }

  private startRecording(): boolean {
    let stream: MediaStream | undefined;
    try {
      stream = this.planner.viewport.canvas.captureStream(30);
      const mimeType = VIDEO_FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
      const chunks: Blob[] = [];
      const trackStream = stream;
      const name = this.planner.listProjects().find((p) => p.active)?.name ?? 'Raumplaner';
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        for (const track of trackStream.getTracks()) track.stop();
        if (!chunks.length) return;
        const type = recorder.mimeType || chunks[0].type;
        const filename = name.replace(/[^\p{L}\p{N}-]+/gu, '-');
        download(`${filename}-Kamerafahrt.${type.includes('mp4') ? 'mp4' : 'webm'}`, new Blob(chunks, { type }));
        this.status.textContent = 'Video gespeichert';
      };
      recorder.onerror = () => {
        this.stop();
        this.status.textContent = 'Die Videoaufnahme konnte nicht abgeschlossen werden.';
      };
      recorder.start();
      this.recorder = recorder;
      return true;
    } catch {
      for (const track of stream?.getTracks() ?? []) track.stop();
      this.status.textContent = 'Die Videoaufnahme konnte nicht gestartet werden.';
      return false;
    }
  }

  private stop(save = false) {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.recorder) {
      if (!save) {
        this.recorder.onstop = null;
        for (const track of this.recorder.stream.getTracks()) track.stop();
      }
      if (this.recorder.state !== 'inactive') this.recorder.stop();
      this.recorder = undefined;
    }
    this.preview.textContent = 'Abspielen';
    this.record.disabled = typeof this.planner.viewport.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined';
  }

  private close() {
    this.stop();
    this.panel?.remove();
    this.panel = undefined;
    document.removeEventListener('keydown', this.handleKey, true);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    for (const control of this.controls) control.inert = false;
    this.planner.endPresentation();
    this.focusBefore?.focus();
  }
}
