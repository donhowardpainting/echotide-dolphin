import { begin, fail, note, NoWebGL } from './core/boot';
import { Game } from './game/Game';

declare global { interface Window { __GAME_READY__?: boolean; __GAME_DEBUG__?: Record<string, unknown>; __ECHOTIDE__?: Record<string, unknown>; __echotide?: Record<string, unknown> } }

window.__BOOTED__ = true; window.__GAME_READY__ = false;
try {
  if (new URLSearchParams(location.search).get('review') !== '1') { begin(); note(); }
  new Game(document.getElementById('view') as HTMLCanvasElement);
} catch (e) { fail(e instanceof NoWebGL ? 'webgl' : 'start', e); }
