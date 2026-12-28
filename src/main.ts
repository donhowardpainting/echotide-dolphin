import { Game } from './game/Game';

declare global { interface Window { __GAME_READY__?: boolean; __GAME_DEBUG__?: Record<string, unknown>; __ECHOTIDE__?: Record<string, unknown>; __echotide?: Record<string, unknown> } }

window.__GAME_READY__ = false;
try {
  new Game(document.getElementById('view') as HTMLCanvasElement);
} catch (e) {
  console.error(e);
  const m = document.createElement('p');
  m.style.cssText = 'position:fixed;inset:auto 24px 45%;text-align:center;font-size:19px;line-height:1.5';
  m.textContent = 'Echotide needs WebGL 2. Turn on hardware acceleration, or try a current version of Chrome, Edge, Firefox or Safari.';
  document.body.append(m);
}
