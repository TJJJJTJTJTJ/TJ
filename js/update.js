// Keeps an offline copy of the app and switches to a newer version when the app is idle.
import { state } from './state.js';

export async function keepUpToDate() {
  const { serviceWorker } = navigator;
  if (!serviceWorker) return;

  let running = Boolean(serviceWorker.controller);
  serviceWorker.addEventListener('controllerchange', () => {
    if (running) location.reload();
    running = true; // the very first copy needs no reload
  });

  const registration = await serviceWorker.register('sw.js').catch(() => null);
  if (!registration) return; // some private windows forbid it; the app works, just not offline
  const switchIfIdle = () => {
    const idle = state.profiles.length > 0 && state.sheets.length === 0;
    if (idle) registration.waiting?.postMessage('switch');
  };
  switchIfIdle();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    switchIfIdle();
    registration.update().catch(() => {}); // offline: try again next time
  });
}
