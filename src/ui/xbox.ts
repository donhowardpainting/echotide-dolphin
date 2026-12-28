import './xbox.css';
import { svg } from './glyphs';

/** Every control with a picture of its own. */
export type Glyph = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'LS' | 'RS' | 'R3' | 'L3' | 'view' | 'menu' | 'dpad' | 'up' | 'down' | 'left' | 'right' | 'updown';
const CROSS = 'M9 3.500h6V9h5.500v6H15v5.500H9V15H3.500V9H9z', ARM: Record<string, string> = { up: 'M9 3.500h6V9l-3 3-3-3z', down: 'M9 20.500h6V15l-3-3-3 3z', left: 'M3.500 9v6H9l3-3-3-3z', right: 'M20.500 9v6H15l-3-3 3-3z' };
const cross = (...on: string[]) => svg(`<path class="xb-cross" d="${CROSS}"/>${on.map((k) => `<path class="xb-arm" d="${ARM[k]}"/>`).join('')}`);
const ART: Record<Glyph, [cls: string, html: string, name: string]> = {
  A: ['a', 'A', 'A button'], B: ['b', 'B', 'B button'], X: ['x', 'X', 'X button'], Y: ['y', 'Y', 'Y button'],
  LB: ['lb', 'LB', 'Left bumper'], RB: ['rb', 'RB', 'Right bumper'], LT: ['lt', 'LT', 'Left trigger'], RT: ['rt', 'RT', 'Right trigger'],
  LS: ['s', 'L', 'Left stick'], RS: ['s', 'R', 'Right stick'], R3: ['s press', 'R', 'Press the right stick'],
  L3: ['s press', 'L', 'Press the left stick'],
  view: ['o', svg('<rect x="5" y="5" width="9.500" height="8" rx="1.200"/><path d="M9.500 16v1.800c0 .7.500 1.200 1.200 1.200h7.100c.7 0 1.200-.5 1.200-1.200v-5.600c0-.7-.5-1.200-1.200-1.200H17"/>'), 'View button'], menu: ['o', svg('<path d="M6 8h12M6 12h12M6 16h12"/>'), 'Menu button'],
  dpad: ['d', cross(), 'D-pad'], up: ['d', cross('up'), 'D-pad up'], down: ['d', cross('down'), 'D-pad down'], left: ['d', cross('left'), 'D-pad left'], right: ['d', cross('right'), 'D-pad right'], updown: ['d', cross('up', 'down'), 'D-pad up and down'],
};
/** A key cap in the shape and colour of the real button. */
export const glyph = (g: Glyph) => `<kbd class="xb xb-${ART[g][0]}" data-xb="${g}" role="img" aria-label="${ART[g][2]}">${ART[g][1]}</kbd>`;
/** Turn an existing key cap into a button badge, or back into the key it was. */
export function swap(k: HTMLElement, g: Glyph | null) {
  if (g) { if (k.dataset.key === undefined) k.dataset.key = k.textContent ?? ''; const [cls, html, name] = ART[g]; k.className = `xb xb-${cls}`; k.dataset.xb = g; k.innerHTML = html; k.setAttribute('role', 'img'); k.setAttribute('aria-label', name); }
  else if (k.dataset.key !== undefined) { k.className = ''; k.textContent = k.dataset.key; delete k.dataset.key; delete k.dataset.xb; k.removeAttribute('role'); k.removeAttribute('aria-label'); if (!k.getAttribute('class')) k.removeAttribute('class'); }
}

/** What the buttons that change with the body do for this one; null where one does nothing. */
export interface PadVerbs { move: string; look: string | null; a: string; b: string | null; x: string; lt: string; rt: string; become: boolean; /** The second and third abilities, for a body that has them. */ kit: { two: string; three: string } | null; ladder: string }
/** The line of hints along the bottom, for a controller. `lo` ones give way first on a small screen. */
export function padHint(v: PadVerbs) {
  const k = (g: Glyph | Glyph[], t: string, lo = false) => `<span${lo ? ' class="lo"' : ''}>${[g].flat().map(glyph).join('')}${t}</span>`, same = v.x === v.lt.replace(', hold to rally', ''), all = same && v.a === v.x;
  return k('LS', v.move) + (v.look ? k('RS', v.look) : '') + (all ? '' : k('A', v.a)) + (v.b ? k('B', v.b) : '') + k(all ? ['A', 'X', 'LT'] : same ? ['X', 'LT'] : 'X', v.x) + (same ? '' : k('LT', v.lt, true)) + k('RT', v.rt) + (v.kit ? `<span class="duo">${glyph('LB')}hold,${glyph('Y')}become,${glyph('RB')}next</span>` : (v.become ? k('Y', 'become') : '') + k(['LB', 'RB'], 'creatures', true)) + (v.ladder ? k('updown', v.ladder, true) : '') + k('menu', 'controls');
}
/** How to get about a sheet with a controller; only shown to one. */
export function navHint(extra = '') { const f = document.createElement('p'); f.className = 'xnav'; f.innerHTML = `<span>${glyph('dpad')}move</span><span>${glyph('A')}choose</span>${extra}<span>${glyph('B')}close</span>`; return f; }
