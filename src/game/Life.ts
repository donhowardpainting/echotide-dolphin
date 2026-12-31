import { Vector3 } from 'three';
import { isEraWorld, type FormId, type OceanForm } from '../core/forms';
import { settings } from '../core/Settings';
import { world } from '../core/WorldState';
import type { Creature } from '../creatures/Creature';
import { SaveManager } from '../save/SaveManager';
import { RunSummary } from '../survival/RunSummary';
import { Survival } from '../survival/Survival';
import { SurvivalHud } from '../survival/SurvivalHud';
import { AccountClient } from '../net/AccountClient';
import { AccountModal } from '../ui/AccountModal';
import { SaveModal } from '../ui/SaveModal';
import type { Game } from './Game';
import { magic } from '../ui/Magic';

export type PredatorScene = 'bug-water' | 'fish-bird' | 'shark-chase';
export const isScene = (s: unknown): s is PredatorScene => s === 'bug-water' || s === 'fish-bird' || s === 'shark-chase';
const V = new Vector3();

/** Survival mode and the saves, joined to the rest of the game: what is drawn, what opens when, and what each button leads to. */
export class Life {
  readonly survival: Survival; readonly saves: SaveManager; readonly hud: SurvivalHud; readonly summary: RunSummary; readonly modal: SaveModal; readonly account: AccountClient; readonly signIn: AccountModal;
  constructor(private readonly g: Game) {
    const root = g.hud.root, S = (this.survival = new Survival(g)), wake = () => g.input.onGesture(); this.saves = new SaveManager(g); this.account = new AccountClient(this.saves); this.hud = new SurvivalHud(root); this.summary = new RunSummary(root); this.modal = new SaveModal(root, this.saves, this.account); this.signIn = new AccountModal(root, this.account); this.signIn.onGesture = this.summary.onGesture = this.modal.onGesture = wake; this.hud.onMode = () => { wake(); g.openHub(); };
    const sheet = (on: boolean) => { g.sheeted(); if (!on) g.focus(); }; this.signIn.onToggle = this.summary.onToggle = this.modal.onToggle = sheet; S.onHit = () => this.hud.hit(); this.modal.onKept = () => { g.audio.chime(5); g.feel('gift', 0.7); }; S.onDeath = () => { g.audio.rumble(0.8); g.feel('ebb'); g.hud.clearToast(); g.hud.clearTrick(); g.dirty = 3; };
    this.summary.onPick = (k) => { if (k === 'load') { this.summary.toggle(false); this.modal.toggle(true); } else if (k === 'again') this.again(); else { this.summary.toggle(false); settings.set({ gameMode: 'explore' }); this.safe(); this.wake('Rest now. This water is safe'); } }; this.saves.onLoad = () => { this.summary.toggle(false); magic.veil('Right where you left it'); };
    let was = settings.gameMode; settings.onChange(() => { const m = settings.gameMode; if (m === was) return; was = m; this.summary.toggle(false); if (!g.staging) g.hud.toast(m === 'survival' ? 'Survival' : 'Explore', m === 'survival' ? 'Eat, hide and escape. You have a few seconds before anything notices you' : 'Nothing hunts you here. Take your time'); });
  }
  get open() { return this.summary.open || this.modal.open || this.signIn.open; } get sheet() { return this.signIn.open ? this.signIn.el : this.modal.open ? this.modal.el : this.summary.open ? this.summary.el : null; }
  /** Another life, in the same body, from a good place to begin. */
  again() { this.summary.toggle(false); this.survival.begin(); this.safe(); this.wake('The tide brings you back'); this.g.hud.toast('A new life', 'You have a few seconds before anything notices you'); }
  /** Eyes open somewhere kinder: deep water clears, and a few soft notes. */ private wake(words: string) { const g = this.g; magic.veil(words); g.audio.cue('swell', 1); g.feel('wake'); } private kept = 0;
  /** Back to where this animal belongs, out of reach of whatever had it. */
  private safe() { const g = this.g; if (g.eras.here) { const w = g.dir.world; if (isEraWorld(w)) g.arrive(w, g.form, true); } else if (g.dir.world === 'ocean') { if (g.earth.abroad) g.earth.arrive(g.earth.here); else { g.spawn(g.body); g.snapCam(); } } g.target = g.findTarget(); g.dirty = 3; g.clock.reset(); }
  frame(dt: number) {
    const g = this.g, S = this.survival, place = g.dir.world === 'ocean' || !!g.eras.here, t = S.threat; this.saves.frame(dt); if (this.saves.autosaves !== this.kept) { this.kept = this.saves.autosaves; g.hud.kept(); }
    /* It waits for whatever else is open, and comes back if that is closed without a way on being chosen. */ if (S.death && !this.summary.open && !this.modal.open && !g.sheet) this.summary.show(S.death);
    this.hud.frame({ shown: S.on && !S.death && place && !world.god, vitals: S.vitals.signs, winded: S.vitals.winded, grace: S.grace, eating: S.eating, time: S.run.time, threat: t && t.state !== 'unnoticed' ? { name: t.level > 1 ? `${t.predatorName} Lv ${t.level}` : t.predatorName, chance: t.chance, state: t.state, tip: t.escapeTip, distance: t.distance, bearing: this.bearing(t.at), incoming: t.phase === 'strike' } : null });
  }
  /** Which way to look for it. Straight up and down count too: a bird overhead is up. */
  private bearing(at: Vector3) { const g = this.g, cam = (g.eras.here ?? g.reef).cam; V.copy(at).applyMatrix4(cam.matrixWorldInverse); return Math.abs(V.y) > 1.2 * Math.hypot(V.x, V.z) ? (V.y > 0 ? 0 : Math.PI) : Math.atan2(V.x, -V.z); }

  /** Set out one of three meetings, with the grace already spent. */
  stage(s: PredatorScene) {
    const g = this.g, R = g.reef, be = (f: OceanForm) => { if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); g.earth.home(); if (g.body.form !== f) g.possess(R.find(f, g.body.pos, g.body)); g.settle(); }, put = (f: OceanForm, x: number, y: number, z: number, yaw: number): Creature => { const c = R.creatures.filter((k) => k.form === f && k !== g.body && !k.isCalf).sort((a, b) => a.id - b.id)[0]; c.yours = false; c.follow = null; if (c.away > 0) R.eco.comeBack(c); c.place(x, y, z, yaw); this.survival.starve(c); c.pose(0.016); return c; };
    g.hold = false; if (settings.gameMode !== 'survival') settings.set({ gameMode: 'survival' }); if (this.survival.death) this.again(); const me: Record<PredatorScene, [FormId, number, number, number]> = { 'bug-water': ['butterfly', 1.5, 0.45, 17], 'fish-bird': ['fish', 1.5, -0.9, 17], 'shark-chase': ['dolphin', 1.5, -5.6, 17] }, [f, x, y, z] = me[s]; be(f as OceanForm);
    /* nobody else is near enough to have a say */ for (const c of R.creatures) if (c !== g.body && !c.podId && c.pos.distanceTo(V.set(x, y, z)) < 62) { if (c.form === 'bird') c.place(-90 - c.id, 16, -30, 0); else if (c.form === 'shark' || c.form === 'dolphin' || c.form === 'squid') c.place(56 + (c.id % 5) * 3, -8, -62, 0); else if (c.form === 'fish') c.place(c.anchor.x, c.depth, c.anchor.z, 0); }
    g.body.place(x, y + (s === 'shark-chase' ? 0 : R.env.surf(x, z)), z, 0.02); g.body.speed = g.body.m.cruise; if (s === 'bug-water') put('fish', x + 1.6, -1.1, z + 1.2, 0.9); else if (s === 'fish-bird') put('bird', x - 4, 12, z - 9, Math.PI); else put('shark', x + 1, -6, z + 9, 0.1); g.snapCam(); g.target = g.findTarget(); g.dirty = 3; return this.survival.expose();
  }
}
