import { Vector3 } from 'three';
import type { Creature } from '../creatures/Creature';
import type { Game } from '../game/Game';
import { hostOf } from './forms';
import { MICROBE_ICON } from './MicrobeHUD';

/** Everything the button must not cover. */ const TAKEN = '.id, .tr > *, #online-pill, .crest button, .feat, .rail, .rail-pill, #region-pill, #minimap, .toast.on, .trick.on, .pad button, .kit, .dock .hint, .thint, .meter, .cf-line.on, .cf-panel, .deck, .gbar, .wbadge, .sv, .sv-threat, .ret .tag, .camo.on, #depth-meter, #sonar-btn';
/** A glow at the mouth of the animal in front of you, near enough to be swum into, and a button beside it. */
export class WayIn {
  readonly el = document.createElement('button'); readonly spot = document.createElement('span'); /** Never by itself in a review, unless asked. */ on: boolean; private t = 0; private at: { x: number; y: number } | null = null; private readonly v = new Vector3();
  constructor(private readonly g: Game, ask: string | null) { this.on = ask === '1' || (ask !== '0' && !g.review && !navigator.webdriver); const e = this.el; e.className = 'go-in'; e.id = 'go-inside'; e.innerHTML = `${MICROBE_ICON.bacterium}<span>Go inside</span><kbd>9</kbd>`; e.addEventListener('click', () => { e.blur(); g.input.onGesture(); g.microbe.enter(); }); this.spot.className = 'go-spot'; this.spot.setAttribute('aria-hidden', 'true'); g.hud.root.append(this.spot, e); }
  private show(on: boolean) { this.el.classList.toggle('on', on); this.spot.classList.toggle('on', on); if (!on) this.at = null; }
  frame(dt: number) {
    const g = this.g, c = g.target as Creature | null, W = innerWidth, H = innerHeight; if (!this.on || g.dir.world !== 'ocean' || g.fungi.inside || g.busy || g.menu || g.sheet || g.quest.photo.open || g.quest.hunt.active || g.survival.threat || g.tutorial.on || !c || !hostOf(c.form) || !('mouth' in c) || c.pos.distanceTo(g.body.pos) > 7 + c.size * 1.1 + g.body.size) { this.show(false); return; }
    const v = c.mouth(this.v).project(g.reef.cam), x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H; if (v.z > 1 || x < 20 || x > W - 20 || y < 60 || y > H - 60) { this.show(false); return; } this.spot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; this.t -= dt;
    /* where there is room beside it is looked for a few times a second; in between it rides along */ if (this.t <= 0 || !this.at) {
      this.t = 0.25; const w = this.el.offsetWidth || 130, h = 36, boxes = [...g.hud.root.querySelectorAll(TAKEN)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1); this.at = null; for (const [dx, dy] of [[18, -h / 2], [-18 - w, -h / 2], [-w / 2, -h - 18], [-w / 2, 18], [18, -h - 40], [-18 - w, -h - 40], [18, 40], [-18 - w, 40]]) { const l = x + dx, t = y + dy; if (l < 10 || t < 10 || l + w > W - 10 || t + h > H - 10 || boxes.some((b) => l < b.right + 8 && l + w > b.left - 8 && t < b.bottom + 8 && t + h > b.top - 8)) continue; this.at = { x: dx, y: dy }; break; }
    } this.show(true); this.el.classList.toggle('on', !!this.at); if (this.at) this.el.style.transform = `translate(${(x + this.at.x).toFixed(1)}px, ${(y + this.at.y).toFixed(1)}px)`;
  }
}
