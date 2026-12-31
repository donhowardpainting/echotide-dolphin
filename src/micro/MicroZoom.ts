import { DepthTexture, HalfFloatType, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three';
import type { FormId } from '../core/forms';
import { clamp, damp, smooth } from '../core/math';
import { B } from '../core/Pad';
import { samplesFor } from '../core/Post';
import { settings, type MicroQuality } from '../core/Settings';
import { EXPOSURE, type Game } from '../game/Game';
import { MicroLog, MICRO } from './microCodex';
import { MicroHUD } from './MicroHUD';
import { MicroScene } from './MicroScene';
import { dressed } from './organism';
import { DEEPEST_LEVEL, findSubject, LEVELS, measure, spanOf, SUBJECTS, subject as byId, subjectOf, type Subject, type SubjectId } from './MicroSubjects';

/** Seconds to go in or come out. */ const DOOR = 0.85;
const RANK: MicroQuality[] = ['low', 'medium', 'high'];
export interface MicroState { open: boolean; phase: 'off' | 'in' | 'on' | 'out'; subject: SubjectId | null; name: string | null; depth: number; target: number; level: number; levelId: string | null; levelName: string | null; element: string | null; orbital: string | null; molecule: string | null; /** Metres across the middle of the picture. */ span: number; scaleBar: { text: string; value: number; unit: string; px: number } | null; quality: MicroQuality; instances: number; instanceCap: number; drawCalls: number; triangles: number; built: number[]; labels: string[]; frameMs: number; cpuMs: number; fps: number; frames: number; found: number; total: number; foundIds: string[] }

/**
 * The Micro-Lens: point it at anything, and go from the whole of it down to one of its atoms. While it is up the sea is neither
 * stepped nor drawn, and what it shows is built when it opens and thrown away when it shuts.
 */
export class MicroZoom {
  readonly hud: MicroHUD; readonly log = new MicroLog(); private scene: MicroScene | null = null; private spare: WebGLRenderTarget | null = null; private phase: MicroState['phase'] = 'off'; private p = 0; private at = { cx: 0.5, cy: 0.5 }; /** Where the zoom is, and where it is going. */ private t = 0; private goal = 0; private who: Subject = SUBJECTS[0]; private spinX = 0; private spinY = 0; private idle = 0; private dwell = 0; private stop = 0; private stale = false; private then: (() => void) | null = null;
  private readonly keys = new Set<string>(); private readonly slow = matchMedia('(prefers-reduced-motion: reduce)'); private readonly times: number[] = []; private cpu = 0; private count = 0; private w = 0; private h = 0; private readonly warm = { n: 0 };
  constructor(private readonly g: Game) {
    const H = (this.hud = new MicroHUD(g.hud.root)); H.onGesture = () => g.input.onGesture(); H.onExit = () => this.close(); H.onInside = (f) => { g.microbe.enter(f); }; H.onZoom = (d) => this.zoom(d); H.onSeek = (t) => this.seek(t); H.onSubject = (id) => this.look(id); H.onStep = (d) => this.next(d); H.onCodex = () => g.earth.open(true, 'micro'); H.onTurn = (x, y) => this.turn(-x * 0.007, y * 0.006); H.onPinch = (k) => this.zoom(k * 0.42, true);
    addEventListener('keydown', (e) => this.key(e), true); addEventListener('keyup', (e) => this.keys.delete(e.code), true); addEventListener('blur', () => this.keys.clear());
    addEventListener('wheel', (e) => { if (!this.on || g.sheet) return; if ((e.target as Element | null)?.closest?.('.mz-list')) { e.stopImmediatePropagation(); return; } e.preventDefault(); e.stopImmediatePropagation(); g.input.onGesture(); this.zoom(clamp(-e.deltaY * (e.deltaMode === 1 ? 20 : 1), -160, 160) * 0.0022, true); }, { capture: true, passive: false }); settings.onChange(() => { if (this.on && this.scene && this.scene.quality !== this.quality) this.rebuild(); });
  }
  get on() { return this.phase !== 'off'; }
  /** As chosen, but never more than the machine and the screen have room for. */
  get quality(): MicroQuality { const top = this.g.tier === 'low' || this.g.tier === 'lite' ? 0 : Math.min(innerWidth, innerHeight) <= 480 ? 1 : 2; return RANK[Math.min(top, RANK.indexOf(settings.microQuality))]; }

  // ------------------------------------------------------------ keys, wheel and pad
  private key(e: KeyboardEvent) {
    const g = this.g, c = e.code; if (e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target; if ((t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLTextAreaElement) return;
    if (!this.on) { if (c !== 'Digit8' || g.microbe?.on || e.repeat || g.sheet || g.quest.photo.open || settings.action(c)) return; e.preventDefault(); e.stopImmediatePropagation(); g.input.pad.typed(); g.input.onGesture(); this.open(); return; }
    if (g.sheet || c === 'Tab' || c === 'Enter' || c === 'F5' || c === 'F11' || c === 'F12') return; e.stopImmediatePropagation(); if (c === 'Space' && t instanceof HTMLButtonElement) return; e.preventDefault(); g.input.pad.typed(); g.input.onGesture(); this.keys.add(c); if (e.repeat) return;
    if (c === 'Escape' || c === 'KeyV' || c === 'Digit8') { if (this.hud.picking) this.hud.pick(false); else this.close(); } else if (c === 'Comma') this.next(-1); else if (c === 'Period') this.next(1); else if (c === 'KeyM') g.earth.open(true, 'micro'); else if (c === 'Digit0') g.input.onMute(); else if (/^Digit[1-5]$/.test(c)) this.seek(Number(c[5]) - 1);
  }
  /** A button on the pad while the lens is up. */
  press(b: number) { const g = this.g; if (b === B.B || b === B.Menu || b === B.View) { g.input.pad.spend(b); this.close(); } else if (b === B.LB || b === B.Left) this.next(-1); else if (b === B.RB || b === B.Right) this.next(1); else if (b === B.A || b === B.Down) this.seek(Math.min(DEEPEST_LEVEL, Math.floor(this.goal + 0.02) + 1)); else if (b === B.X || b === B.Up) this.seek(Math.max(0, Math.ceil(this.goal - 0.02) - 1)); else if (b === B.Y) g.earth.open(true, 'micro'); }
  private held(dt: number) {
    const K = this.keys, p = this.g.input.pad, is = (...c: string[]) => Number(c.some((k) => K.has(k))), a = (n: 'up' | 'down' | 'left' | 'right') => is(settings.bindings[n]), z = is('BracketRight', 'Equal', 'NumpadAdd', 'KeyZ', 'PageDown') - is('BracketLeft', 'Minus', 'NumpadSubtract', 'KeyX', 'PageUp') + p.thrust - p.pull + p.right.y; if (Math.abs(z) > 0.02) this.zoom(z * dt * 0.95, true);
    const x = Math.max(is('ArrowRight'), a('right')) - Math.max(is('ArrowLeft'), a('left')) + p.left.x + p.right.x, y = Math.max(is('ArrowUp'), a('up')) - Math.max(is('ArrowDown'), a('down')) + p.left.y; if (x || y) this.turn(x * dt * 1.7, y * dt * 1.3);
  }
  private turn(x: number, y: number) { const s = this.scene; if (!s) return; s.yaw += x; s.pitch = clamp(s.pitch + y, -1.25, 1.25); this.spinX = x * 6; this.spinY = y * 6; this.idle = 0; }
  /** Nudge the zoom. `fine` keeps up with a hand; otherwise it is a step. */ zoom(d: number, fine = false) { if (!this.on || this.phase === 'out') return; this.goal = clamp((fine ? this.goal : Math.round((this.goal + d) * 2) / 2 || 0) + (fine ? d : 0), 0, DEEPEST_LEVEL); }
  seek(t: number) { if (Number.isFinite(t)) this.goal = clamp(t, 0, DEEPEST_LEVEL); }

  // ------------------------------------------------------------ what it is pointed at
  /** Whatever is in the frame, or else whatever is nearest: the reef, the weed, the sand, or only the water. */
  private aim(): Subject {
    const g = this.g; if (g.fungi.inside) return byId('mushroom')!; const t = g.target ?? g.findTarget(); if (t?.form) return dressed(byId(subjectOf(t.form))!, t.form, g.nameOf(t.form, t)); const me = g.me, own = () => dressed(byId(subjectOf(g.form))!, g.form, g.nameOf(g.form, me)); if (g.eras.here) return own(); if (g.dir.world !== 'ocean') return byId('water')!; const p = me.pos, up = p.y - g.reef.groundAt(p.x, p.z), here = g.reef.biomes.here, near = 5 + g.body.size; if (p.y > 0.3) return g.body.flyer ? own() : byId('sand')!; if (up > near) return byId(here === 'kelp' && up < near * 3 ? 'kelp' : 'water')!; return byId(here === 'kelp' ? 'kelp' : here === 'shallows' && g.form !== 'crab' ? 'coral' : 'sand')!;
  }
  /** Raise the lens. With no subject it looks at whatever is in front of you. */
  open(id?: string, depth = 0): boolean {
    const g = this.g, s = id ? findSubject(id) : null; if (id && !s) return false; if (this.on) { if (this.phase === 'out') { this.phase = 'in'; this.then = null; } if (s) this.look(s.id); this.seek(depth); return true; }
    if (!id && g.dir.world !== 'ocean' && !g.eras.here) { g.hud.toast('Nothing to point the lens at', 'The Micro-Lens works wherever there is life around you'); return false; } if (g.busy && !id) return false; if (g.busy) g.settle();
    const who = s ?? this.aim(), t = g.target, cam = (g.eras.here ?? g.reef).cam; this.at = { cx: 0.5, cy: 0.5 }; if (t && !s && !g.fungi.inside) { const v = new Vector3().copy(t.pos).project(cam); if (v.z < 1) this.at = { cx: clamp(v.x * 0.5 + 0.5, 0.15, 0.85), cy: clamp(v.y * 0.5 + 0.5, 0.15, 0.85) }; }
    if (g.earth.map.open) g.earth.map.toggle(false); g.shut(); g.quest.photo.toggle(false); g.input.release(); g.hud.clearToast(); this.who = who; this.t = this.goal = 0; this.seek(depth); if (this.goal > 0) this.t = Math.max(0, this.goal - 0.6); this.phase = 'in'; this.p = 0; this.dwell = 0; this.stop = -1; this.count = 0; this.times.length = 0; this.keys.clear(); this.stale = false; this.w = innerWidth; this.h = innerHeight; this.hud.show(true); this.rebuild(); g.audio.shift(true, 0.9); g.feel('possess', 0.6); g.clock.reset(); return true;
  }
  /** Put it away; the sea is just as it was. */
  close(then?: () => void) { if (!this.on) { then?.(); return; } if (then) this.then = then; if (this.phase === 'out') return; this.phase = 'out'; this.p = Math.min(1, this.p); this.stale = true; this.keys.clear(); this.g.audio.shift(false, 0.8); }
  /** At once, without the journey. */
  quit() { if (!this.on) return; const g = this.g; this.phase = 'off'; this.p = 0; this.keys.clear(); this.scene?.dispose(); this.scene = null; this.spare?.dispose(); this.spare?.depthTexture?.dispose(); this.spare = null; this.hud.show(false); g.dirty = 3; g.clock.reset(); g.focus(); const f = this.then; this.then = null; f?.(); }
  /** Another subject, at the depth you are at. */ look(id: string) { const s = findSubject(id); if (!s || !this.on || (s.id === this.who.id && s.form === this.who.form)) return; this.who = s; this.dwell = 0; this.rebuild(); this.g.audio.tick(); }
  next(d: 1 | -1) { const n = SUBJECTS.length, i = SUBJECTS.findIndex((s) => s.id === this.who.id); this.look(SUBJECTS[(i + d + n) % n].id); }
  /** From the codex: to where this can be seen. */ visit(id: string) { const d = MICRO.find((m) => m.id === id); if (!d) return false; const has = this.on && d.subjects.includes(this.who.id) ? this.who.id : d.subjects[0]; if (this.on) { this.look(has); this.seek(d.level); return true; } return this.open(has, d.level); }
  private rebuild() { const was = this.scene, s = new MicroScene(this.g.r, this.who, this.quality); if (was) { s.yaw = was.yaw; s.pitch = was.pitch; was.dispose(); } this.scene = s; s.calm = this.slow.matches; s.need(clamp(Math.round(this.t), 0, DEEPEST_LEVEL)); this.warm.n = 0; }

  // ------------------------------------------------------------ time
  frame(real: number) {
    const g = this.g, s = this.scene; if (!s) return; const begun = performance.now(), dt = Math.min(real, 0.25), quick = this.slow.matches; if (!g.sheet) this.held(dt); if (this.w !== innerWidth || this.h !== innerHeight) { this.w = innerWidth; this.h = innerHeight; this.stale = true; if (s.quality !== this.quality) { this.rebuild(); return; } }
    this.p = clamp(this.p + (this.phase === 'out' ? -1 : 1) * (quick ? 1 : dt / DOOR), 0, 1); if (this.phase === 'in' && this.p >= 1) this.phase = 'on'; if (this.phase === 'out' && this.p <= 0) { this.quit(); return; }
    this.t = Math.abs(this.goal - this.t) < 0.002 ? this.goal : damp(this.t, this.goal, quick ? 14 : 4.2, dt); this.idle += dt; if (this.idle > 0.02) { s.yaw += this.spinX * dt * 2; s.pitch += this.spinY * dt * 2; this.spinX = damp(this.spinX, 0, 5, dt); this.spinY = damp(this.spinY, 0, 5, dt); } if (this.idle > 2.5 && !quick) s.yaw += dt * 0.07 * smooth(2.5, 5, this.idle);
    s.fit(this.hud.frame); s.step(this.t, dt); this.draw(); if (this.warm.n++ % 3 === 2) s.prepare(this.t, this.goal, g.post.rtA); if (!g.sheet) this.notice(dt);
    this.hud.update({ subject: this.who, t: this.t, perPx: spanOf(this.who, this.t) / (2 * s.scale), labels: this.phase === 'on' ? s.labels() : [], orbital: s.detail.orbital, found: this.log.count, total: this.log.total, device: g.input.pad.device }, dt); this.count++; this.times.push(real * 1000); if (this.times.length > 90) this.times.shift(); this.cpu = damp(this.cpu || performance.now() - begun, performance.now() - begun, 3, dt);
  }
  /** Stay a moment at a level and what is there is written down, one thing at a time. */
  private notice(dt: number) {
    const i = Math.round(this.t), g = this.g; if (this.phase !== 'on' || Math.abs(this.t - i) > 0.2) { this.dwell = 0; return; } if (i !== this.stop) { if (this.stop >= 0) { g.audio.chime(2 + i * 2); g.feel('pulse', 0.4); this.hud.arrived(this.who.color); } this.stop = i; this.dwell = 0; g.progress.note('micro', 1, `level-${i}`); } this.dwell += dt; if (this.dwell < 1.1) return; const d = this.log.next(this.who.id, i); if (!d) return; this.dwell = -3.4; this.log.find(d.id); this.hud.found(d, this.log.count, this.log.total); g.audio.fanfare(0); g.audio.orb(); g.feel('wonder'); g.journal.add(250); g.kits.earn(10);
  }
  /** Compose the picture; on the way in and out it opens and shuts inside the sea's last one. */
  draw() {
    const g = this.g, P = g.post, s = this.scene; if (!s) return; const door = this.p < 1, k = this.p * this.p * (3 - 2 * this.p); if (door && this.stale) { this.stale = false; P.noShafts(); g.draw(g.dir.world, P.rtA, innerWidth / innerHeight); } if (!door) P.noShafts();
    s.draw(door ? P.rtB : P.rtA, () => this.half()); P.compose(door ? { on: true, ...this.at, p: k, inner: 'micro' } : { on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'ocean' }, { exposure: door ? g.exposure + (EXPOSURE.micro - g.exposure) * k : EXPOSURE.micro, bloom: 0.3, wet: 0, rush: 0 });
  }
  /** Somewhere to keep the upper level while the lower one opens. Only there while the lens is up. */
  private half() { const a = this.g.post.rtA; if (!this.spare) { this.spare = new WebGLRenderTarget(a.width, a.height, { type: HalfFloatType, samples: samplesFor(a.samples, a.width * a.height), depthBuffer: true }); this.spare.depthTexture = new DepthTexture(a.width, a.height, UnsignedIntType); } if (this.spare.width !== a.width || this.spare.height !== a.height) this.spare.setSize(a.width, a.height); return this.spare; }

  get state(): MicroState {
    const s = this.scene, on = this.on && !!s, i = Math.round(this.t), T = this.times, ms = T.length ? T.reduce((a, b) => a + b, 0) / T.length : 0, w = this.who, b = this.hud.bar;
    return { open: on, phase: this.phase, subject: on ? w.id : null, name: on ? w.name : null, depth: +this.t.toFixed(3), target: +this.goal.toFixed(3), level: i, levelId: on ? LEVELS[i].id : null, levelName: on ? LEVELS[i].name : null, element: on ? w.element : null, orbital: on ? s.detail.orbital ?? null : null, molecule: on ? w.molecule : null, span: on ? spanOf(w, this.t) : 0, scaleBar: on && b.unit ? { ...b, px: +b.px.toFixed(1) } : null, quality: this.quality, instances: on ? s.instances : 0, instanceCap: on ? s.cap : 0, drawCalls: on ? s.calls : 0, triangles: on ? s.triangles : 0, built: on ? s.built : [], labels: on ? s.labels().filter((l) => l.k > 0.3).map((l) => l.text) : [], frameMs: +ms.toFixed(1), cpuMs: +this.cpu.toFixed(2), fps: ms ? +(1000 / ms).toFixed(1) : 0, frames: this.count, found: this.log.count, total: this.log.total, foundIds: this.log.ids };
  }
  /** For review: be at this depth now. */ jump(t: number) { this.seek(t); this.t = this.goal; this.dwell = 0; return this.goal; }
  static readonly measure = measure; static readonly form = (f: FormId) => subjectOf(f);
}
