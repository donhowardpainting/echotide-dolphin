import { CATEGORIES, type Discovery } from '../core/discoveries';
import { clamp, TAU } from '../core/math';
import { LANDS } from '../core/lands';
import { REGIONS, type RegionId, type SeaId } from '../core/regions';
import type { Geo } from '../core/voyage';
import type { Chart } from '../worlds/chart';
import { svg } from './glyphs';
import './minimap.css';

/** Metres from the middle of the map to its rim, at each step in. */
export const SPANS = [120, 80, 48, 28] as const;
const NAMES = ['1×', '1.5×', '2.5×', '4×'], /** Seconds between redraws: markers do not need every frame. */ BEAT = 1 / 24;
const WONDER = CATEGORIES.wonder.color;
const NAV = svg('<path d="M12 3.500 18.500 20 12 16.200 5.500 20z" fill="currentColor"/>');
const FONT = '"Avenir Next", Avenir, "Segoe UI Variable Display", "Segoe UI", "Nunito Sans", Roboto, sans-serif';

/** A sea's colour, lifted enough to read as small type on the dark rim. */
const ink = (hex: string) => { const n = parseInt(hex.slice(1), 16), up = (v: number) => Math.round(v + (255 - v) * 0.38); return `rgb(${up(n >> 16)},${up((n >> 8) & 255)},${up(n & 255)})`; };

export interface Giant { x: number; z: number; yaw: number; /** Metres from nose to tail. */ long: number; color: string }
export interface MiniModel {
  chart: Chart; x: number; z: number; yaw: number; finds: { d: Discovery; x: number; z: number; found: boolean; /** One of the ten natural wonders: a diamond, and never hidden behind a question mark. */ wonder: boolean }[];
  /** The hunt, if there is one: x, z for each orca, and what they are after. */ orcas: readonly [ArrayLike<number>, ArrayLike<number>, number][]; giants: readonly Giant[];
  /** The sea straight ahead, and how far. */ ahead: () => { to: SeaId; metres: number };
}
/** The same chart out in the open: the Earth itself, with the way across it. */
export interface Crossing { at: Geo; line: readonly Geo[]; /** How much of it is behind you, 0..1. */ km: number; to: SeaId; from: SeaId; far: number; /** True bearing of the body, radians clockwise from north. */ course: number }
/** Degrees from the middle to the rim, at each step in. */ const DEGREES = [70, 42, 24, 12] as const;

/** A round chart in the corner, north up, with you in the middle. The ground is a picture made once for each sea; only the marks on it move. */
export class Minimap {
  readonly el = document.createElement('div'); onOpen = () => {}; onZoom = () => {}; onThumb = (_: PointerEvent) => {}; zoom = 1; shown = false; /** Milliseconds of the last redraw. */ drawMs = 0; drawn = 0; orcas = 0; /** Marked just now, wherever they are. */ wonders: string[] = [];
  private readonly cv: HTMLCanvasElement; private readonly g: CanvasRenderingContext2D; private readonly ring = document.createElement('canvas'); private ringKey = ''; private readonly say: HTMLElement; private readonly nav: HTMLElement; private readonly step: HTMLElement; private t = 0; private span: number = SPANS[1]; private size = 0; private dpr = 1; private band = 0; private last = ''; private readonly icons = new Map<string, Path2D>();
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'mm'; e.id = 'minimap'; e.innerHTML = `<p class="mm-way"><i>${NAV}</i><b></b><span></span></p><div class="mm-disc"><button class="mm-map" aria-label="Minimap. Open the World Map" title="World Map (M)"><canvas></canvas></button><button class="mm-zoom" title="Zoom (; and ')"></button></div>`;
    this.cv = e.querySelector('canvas')!; this.g = this.cv.getContext('2d')!; this.say = e.querySelector('.mm-way')!; this.nav = e.querySelector('.mm-way i')!; this.step = e.querySelector('.mm-zoom')!; root.append(e);
    const map = e.querySelector<HTMLElement>('.mm-map')!; map.addEventListener('click', () => this.onOpen()); /* a thumb that lands here and drags is swimming */ map.addEventListener('pointerdown', (v) => { if (v.pointerType !== 'mouse') this.onThumb(v); }); this.step.addEventListener('click', () => { this.onZoom(); this.zoomTo((this.zoom + 1) % SPANS.length); }); e.addEventListener('wheel', (v) => { v.preventDefault(); v.stopPropagation(); if (Math.abs(v.deltaY) > 2) this.zoomBy(v.deltaY < 0 ? 1 : -1); }, { passive: false });
    for (const [k, c] of Object.entries(CATEGORIES)) this.icons.set(k, new Path2D(/ d="([^"]+)"/.exec(c.icon)![1])); addEventListener('resize', () => { this.size = 0; }); this.label();
  }
  /** @returns whether there was any further to go. */
  zoomBy(d: 1 | -1) { return this.zoomTo(clamp(this.zoom + d, 0, SPANS.length - 1)); }
  zoomTo(i: number) { if (i === this.zoom) return false; this.zoom = i; this.label(); this.t = 0; return true; }
  private label() { this.step.textContent = NAMES[this.zoom]; this.step.setAttribute('aria-label', `Zoom ${NAMES[this.zoom]}. Change`); }
  show(on: boolean) { if (on === this.shown) return; this.shown = on; this.root.classList.toggle('mini', on); this.size = 0; this.t = 0; }

  /** Nothing to draw on yet: the ground is still being read. */ blank() { if (this.fit()) this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.el.classList.add('wait'); this.t = 0; }
  frame(dt: number, model: () => MiniModel) {
    if (!this.shown) return; const want = SPANS[this.zoom]; if (this.span !== want) { this.span += (want - this.span) * (1 - Math.exp(-14 * Math.min(dt, 0.1))); if (Math.abs(this.span - want) < 0.3) this.span = want; } if ((this.t -= dt) > 0) return; this.t = BEAT; if (!this.fit()) return; this.el.classList.remove('wait'); const t0 = performance.now(), m = model(); this.draw(m); this.words(m); this.drawMs = performance.now() - t0; this.drawn++;
  }
  private coast: Path2D | null = null; private deg = 42;
  /** The ocean chart, in place of the sea's own. */
  sail(dt: number, model: () => Crossing) {
    if (!this.shown) return; const want = DEGREES[this.zoom]; this.deg += (want - this.deg) * (1 - Math.exp(-10 * Math.min(dt, 0.1))); if ((this.t -= dt) > 0) return; this.t = BEAT * 2; if (!this.fit()) return; this.el.classList.remove('wait'); const t0 = performance.now(), m = model(), g = this.g, S = this.size, D = this.dpr, c = S / 2, R = c - this.band, k = R / this.deg;
    if (!this.coast) { const p = (this.coast = new Path2D()); for (const l of LANDS) { for (let i = 0; i < l.length; i += 2) p[i ? 'lineTo' : 'moveTo'](l[i], -l[i + 1]); p.closePath(); } } const small = S < 140;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(c, c, R + 0.5, 0, TAU); g.clip(); const sea = g.createRadialGradient(c, c, 4, c, c, R); sea.addColorStop(0, '#1a7199'); sea.addColorStop(1, '#0a3a5c'); g.fillStyle = sea; g.fillRect(0, 0, S, S);
    /* degrees of longitude close up toward the poles, so the coasts keep their shape */ const kx = k * Math.max(0.25, Math.cos((m.at.lat * Math.PI) / 180)), near = (lon: number) => { let d = lon - m.at.lon; while (d > 180) d -= 360; while (d < -180) d += 360; return d; }; g.lineJoin = 'round';
    for (const turn of [-360, 0, 360]) { if (Math.abs(turn - m.at.lon) > 180 + R / kx) continue; g.save(); g.translate(c, c); g.scale(kx, k); g.translate(turn - m.at.lon, m.at.lat); g.fillStyle = '#b9c49a'; g.fill(this.coast); g.restore(); }
    g.beginPath(); let last = 0; m.line.forEach((p, i) => { let d = near(p.lon); if (i) { while (d - last > 180) d -= 360; while (d - last < -180) d += 360; } last = d; g[i ? 'lineTo' : 'moveTo'](c + d * kx, c - (p.lat - m.at.lat) * k); }); g.lineWidth = small ? 2 : 2.4; g.lineCap = 'round'; g.setLineDash([0.5, small ? 4.5 : 6]); g.strokeStyle = '#ffd27a'; g.stroke(); g.setLineDash([]);
    for (const id of [m.from, m.to]) { const r = REGIONS[id]; let x = near(r.lon) * kx, y = -(r.lat - m.at.lat) * k; const d = Math.hypot(x, y), max = R - 7; if (d > max) { x *= max / d; y *= max / d; } g.beginPath(); g.arc(c + x, c + y, small ? 3.6 : 5, 0, TAU); g.fillStyle = r.color; g.fill(); g.lineWidth = 1.6; g.strokeStyle = id === m.to ? '#fff' : 'rgba(4,22,36,.9)'; g.stroke(); }
    const a = small ? 6.5 : 8; g.translate(c, c); g.rotate(m.course); g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.72, a * 0.8); g.lineTo(0, a * 0.42); g.lineTo(-a * 0.72, a * 0.8); g.closePath(); g.lineWidth = 3; g.strokeStyle = 'rgba(4,20,33,.95)'; g.stroke(); g.fillStyle = '#ffb84d'; g.fill(); g.restore(); this.rim('open-ocean'); g.drawImage(this.ring, 0, 0, S, S);
    if (this.say.offsetParent) { const km = Math.max(1, Math.round(m.far / (m.far > 400 ? 10 : 1)) * (m.far > 400 ? 10 : 1)), key = `${m.to}|${km}km`; this.nav.style.transform = `rotate(${((m.course * 180) / Math.PI).toFixed(0)}deg)`; if (key !== this.last) { this.last = key; const r = REGIONS[m.to]; this.say.style.setProperty('--c', ink(r.color)); this.say.querySelector('b')!.textContent = r.short; this.say.querySelector('span')!.textContent = `${km.toLocaleString('en')} km`; } }
    this.wonders = []; this.orcas = 0; this.drawMs = performance.now() - t0; this.drawn++;
  }
  /** Size the picture to the space the page gives it. @returns false while there is none. */
  private fit() { if (this.size) return true; const s = this.cv.clientWidth; if (!s) return false; this.size = s; this.dpr = Math.min(2.5, devicePixelRatio || 1); this.cv.width = this.cv.height = Math.round(s * this.dpr); this.band = s >= 140 ? 15 : s >= 70 ? 11 : 3; return true; }
  private words(m: MiniModel) { if (!this.say.offsetParent) return; const a = m.ahead(), near = Math.max(5, Math.round(a.metres / 5) * 5), key = `${a.to}|${near}`; this.nav.style.transform = `rotate(${(-m.yaw * 180 / Math.PI).toFixed(0)}deg)`; if (key === this.last) return; this.last = key; const r = REGIONS[a.to]; this.say.style.setProperty('--c', ink(r.color)); this.say.querySelector('b')!.textContent = r.short; this.say.querySelector('span')!.textContent = `${near} m`; }

  private draw(m: MiniModel) {
    const g = this.g, S = this.size, D = this.dpr, c = S / 2, R = c - this.band, k = R / this.span, C = m.chart, X = (x: number) => c + (x - m.x) * k, Z = (z: number) => c + (z - m.z) * k, small = S < 140; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(c, c, R + 0.5, 0, TAU); g.clip(); g.fillStyle = '#051421'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(C.canvas, X(C.x), Z(C.z), C.canvas.width * C.m * k, C.canvas.height * C.m * k);
    /* the way out: the edge of this sea, in the colour of whichever lies over it */ g.save(); g.translate(X(0), Z(0)); g.scale(k, k); g.lineWidth = 2 / k; for (const e of C.edges) { g.strokeStyle = REGIONS[e.to].color; g.stroke(e.path); } g.restore();

    this.wonders = m.finds.filter((f) => f.wonder).map((f) => f.d.id); const r = small ? 6 : 7.5; for (const f of m.finds) {
      let x = X(f.x) - c, y = Z(f.z) - c; const d = Math.hypot(x, y), max = R - r - 1.5, far = d > max; if (far) { x *= max / d; y *= max / d; } const q = far ? r * 0.8 : r, col = CATEGORIES[f.d.category].color; g.globalAlpha = far ? 0.8 : 1; if (f.wonder) { this.gem(c + x, c + y, q, f.found); g.globalAlpha = 1; continue; } g.beginPath(); g.arc(c + x, c + y, q, 0, TAU); g.fillStyle = 'rgba(4,22,36,.88)'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = f.found ? col : 'rgba(255,255,255,.85)'; g.stroke();
      if (f.found) { const s = (q * 1.3) / 24; g.save(); g.translate(c + x - 12 * s, c + y - 12 * s); g.scale(s, s); g.lineWidth = 1.15 / s; g.lineCap = g.lineJoin = 'round'; g.stroke(this.icons.get(f.d.category)!); g.restore(); } else { g.fillStyle = '#fff'; g.font = `800 ${(q * 1.6).toFixed(1)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('?', c + x, c + y + q * 0.57); } g.globalAlpha = 1;
    }
    let n = 0; g.beginPath(); const dot = small ? 1.5 : 1.9; for (const [ox, oz, count] of m.orcas) for (let i = 0; i < count; i++) { const x = X(ox[i]), y = Z(oz[i]); n++; if ((x - c) ** 2 + (y - c) ** 2 > R * R) continue; g.moveTo(x + dot, y); g.arc(x, y, dot, 0, TAU); } if (n) { g.lineWidth = 1.6; g.strokeStyle = 'rgba(3,14,26,.85)'; g.stroke(); g.fillStyle = '#fff'; g.fill(); } this.orcas = n;
    for (const o of m.giants) { let x = X(o.x), y = Z(o.z); const d = Math.hypot(x - c, y - c), max = R - 7; if (d > max) { x = c + ((x - c) * max) / d; y = c + ((y - c) * max) / d; } const l = Math.max(small ? 7 : 9, (o.long / 2) * k); g.save(); g.translate(x, y); g.rotate(-o.yaw); g.beginPath(); g.moveTo(0, -l); g.bezierCurveTo(l * 0.36, -l * 0.7, l * 0.26, l * 0.3, 0, l * 0.8); g.lineTo(l * 0.3, l); g.lineTo(-l * 0.3, l); g.lineTo(0, l * 0.8); g.bezierCurveTo(-l * 0.26, l * 0.3, -l * 0.36, -l * 0.7, 0, -l); g.fillStyle = o.color; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(3,14,26,.9)'; g.stroke(); g.restore(); }

    /* you */ const a = small ? 6.5 : 8; g.save(); g.translate(c, c); g.rotate(-m.yaw); const beam = g.createRadialGradient(0, 0, 2, 0, 0, a * 3.6); beam.addColorStop(0, 'rgba(255,255,255,.42)'); beam.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = beam; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, a * 3.6, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.fill(); g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.72, a * 0.8); g.lineTo(0, a * 0.42); g.lineTo(-a * 0.72, a * 0.8); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,20,33,.95)'; g.stroke(); g.fillStyle = '#ffb84d'; g.fill(); g.restore(); g.restore();
    this.rim(C.region); g.drawImage(this.ring, 0, 0, S, S);
  }
  /** A natural wonder: a cut stone with a spark in it, filled with light once it has been seen. */
  private gem(x: number, y: number, q: number, found: boolean) {
    const g = this.g, w = q * 1.05, h = q * 1.3, spark = (s: number) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, l = i % 2 ? s * 0.26 : s; g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); } g.closePath(); g.fill(); };
    g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w, y); g.lineTo(x, y + h); g.lineTo(x - w, y); g.closePath(); g.fillStyle = found ? WONDER : 'rgba(4,30,46,.92)'; g.fill(); g.lineJoin = 'round'; g.lineWidth = 1.5; g.strokeStyle = found ? '#fff' : WONDER; g.stroke(); g.fillStyle = found ? '#04263a' : '#fff'; spark(q * 0.72);
  }
  /** The compass round it never turns, so it is drawn once: four points, and on a big enough map the sea that lies each way. */
  private rim(id: RegionId) {
    const S = this.size, key = `${id}|${S}|${this.dpr}`; if (key === this.ringKey) return; this.ringKey = key; const v = this.ring; v.width = v.height = this.cv.width; const g = v.getContext('2d')!, c = S / 2, B = this.band, mid = c - B / 2 - 0.5; g.scale(this.dpr, this.dpr); g.lineWidth = B - 1; g.strokeStyle = 'rgba(5,24,38,.86)'; g.beginPath(); g.arc(c, c, mid, 0, TAU); g.stroke(); g.lineWidth = 1; g.strokeStyle = 'rgba(191,246,255,.34)'; for (const r of [c - 0.6, c - B]) { g.beginPath(); g.arc(c, c, r, 0, TAU); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const named = S >= 140, px = named ? 10 : 8.5; (['N', 'E', 'S', 'W'] as const).forEach((way, i) => {
      const r = REGIONS[REGIONS[id].next[way]], a = (i * Math.PI) / 2; if (B < 8) return; if (!named) { g.font = `800 ${px}px ${FONT}`; g.fillStyle = way === 'N' || id === 'open-ocean' ? '#fff' : ink(r.color); g.fillText(way, c + Math.sin(a) * mid, c - Math.cos(a) * mid + px * 0.36); return; }
      /* set along the curve, letter by letter; the southern one is turned to read the right way up */ const flip = way === 'S', text = id === 'open-ocean' ? way : `${way}  ${r.short}`, at = mid + (flip ? px * 0.36 : -px * 0.36); g.font = `700 ${px}px ${FONT}`; const wide = [...text].map((t) => g.measureText(t).width + 0.35), all = wide.reduce((p, q) => p + q, 0); let u = -all / 2; [...text].forEach((t, j) => { const o = (u + wide[j] / 2) / at; u += wide[j]; const q = flip ? a - o : a + o; g.save(); g.translate(c + Math.sin(q) * at, c - Math.cos(q) * at); g.rotate(flip ? q + Math.PI : q); g.fillStyle = j ? ink(r.color) : '#fff'; g.fillText(t, 0, 0); g.restore(); });
    });
  }
}
