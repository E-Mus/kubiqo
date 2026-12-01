import './styles.css';
import { App } from './ui/App';

const root = document.getElementById('app')!;
const app = new App(root);
// für Kamerafahrten (Showcase-Video) und Debugging
(window as unknown as { wgApp: App }).wgApp = app;
// Präsentations-Renderings (nur Dev-Server)
if ((import.meta as unknown as { env: { DEV: boolean } }).env.DEV) void import('./showcase/showcase').then((m) => m.install(app.planner));
