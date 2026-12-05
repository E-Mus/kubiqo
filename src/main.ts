import './styles.css';
import { Loader } from './ui/Loader';
import { initTheme } from './ui/theme';

function isMobileDevice() {
  const { userAgent, platform, maxTouchPoints, userAgentData } = navigator as Navigator & {
    userAgentData?: { mobile?: boolean; platform?: string };
  };
  return userAgentData?.mobile === true
    || /^(Android|iOS|iPadOS)$/i.test(userAgentData?.platform ?? '')
    || /Android|Mobi|Tablet|iPhone|iPad|iPod|IEMobile|Windows Phone|BlackBerry|webOS/i.test(userAgent)
    // iPadOS verwendet in Safari häufig die Desktop-Kennung von macOS.
    || (maxTouchPoints > 1 && (platform === 'MacIntel' || /Macintosh/i.test(userAgent)));
}

function showDesktopNotice() {
  document.getElementById('boot')?.remove();
  document.getElementById('app')?.remove();
  document.getElementById('desktop-notice')!.hidden = false;
  void import('./ui/Legal').then(({ legalLinks }) => {
    document.getElementById('desktop-notice-content')?.append(legalLinks());
  });
}

async function start(boot: Loader) {
  await boot.step(0.2, 'Programm wird geladen …');
  // Die App lädt als eigener Baustein, damit der Ladebildschirm sofort erscheint
  const [{ App }, { openWorkspaceStorage }] = await Promise.all([import('./ui/App'), import('./core/workspaceStorage')]);
  await boot.step(0.35, 'Projekte werden geladen …');
  const opened = await openWorkspaceStorage();
  await boot.step(0.5, 'Raum und Möbel werden aufgebaut …');
  const root = document.getElementById('app')!;
  const app = new App(root, opened, boot);
  // für Kamerafahrten (Showcase-Video) und Debugging
  (window as unknown as { wgApp: typeof app }).wgApp = app;
  await boot.step(0.8, 'Materialien und Schatten werden vorbereitet …');
  await app.planner.prepareView();
  await boot.step(1, 'Fertig');
  boot.hide();
  app.welcome();
  // Präsentations-Renderings (nur Dev-Server)
  if ((import.meta as unknown as { env: { DEV: boolean } }).env.DEV) void import('./showcase/showcase').then((m) => m.install(app.planner));
}

if (isMobileDevice()) {
  showDesktopNotice();
} else {
  initTheme();
  const boot = new Loader();
  void start(boot).catch((error: unknown) => {
    console.error(error);
    void boot.step(1, `Laden fehlgeschlagen: ${(error as Error)?.message ?? error}. Bitte Seite neu laden.`);
  });
}
