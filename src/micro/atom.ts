import { Color, SphereGeometry, Vector3, Vector4 } from 'three';
import type { V3 } from '../creatures/Geo';
import { inBall, Kit, type Item, type Stage } from './MicroKit';
import { orbital, SPARK, stuff, type Cloud } from './microMaterials';
import { ELEMENTS } from './MicroSubjects';

/** Seconds each orbital is shown for, and how long one takes to turn into the next. */ const HOLD = 6.5, MELT = 1.6;
const angle = (c: number, d: V3) => (c === 0 ? 0.56 : c < 4 ? d[c - 1] : c === 4 ? 2 * d[0] * d[1] : c === 5 ? (3 * d[1] * d[1] - 1) * 0.55 : c === 6 ? 2 * d[0] * d[2] : 0.58);

/** One atom. The cloud is where its outer electrons are likely to be; the nucleus is drawn far too big, or it could not be seen at all. */
export function atom(o: Stage) {
  const E = ELEMENTS[o.s.element], R = o.R, tint = new Color(E.color), u: Cloud = { uA: { value: new Vector4(0, 0, 0.5, 0.5) }, uMix: { value: 0 }, uPos: { value: tint.clone().multiplyScalar(1.15) }, uNeg: { value: new Color('#ff5fc8').lerp(new Color('#ff9a3a'), E.id === 'O' || E.id === 'Fe' ? 0 : 0.35).multiplyScalar(1.1) }, uEye: { value: new Vector3(0, 0, 4) }, uSteps: { value: o.steps } };
  o.one(new SphereGeometry(1.32, 24, 16), o.own(orbital(u)), {}, undefined, 3); const nuc = o.group(); o.spin(nuc, 0.5, [0.3, 1, 0.1]);
  // Protons and neutrons, packed.
  const n = E.z + E.n, r = 0.034, big = r * Math.cbrt(n) * 1.02, at: V3[] = []; for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), l = big * Math.cbrt((((i * 7) % n) + 0.6) / n); at.push([Math.cos(a) * q * l, y * l, Math.sin(a) * q * l]); }
  for (let t = 0; t < 40; t++) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const d = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]) || 1e-4, over = (r * 1.75 - d) / 2; if (over > 0) for (let c = 0; c < 3; c++) { const v = ((at[i][c] - at[j][c]) / d) * over; at[i][c] += v; at[j][c] -= v; } }
  const mix = at.map((_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
  const g = new Kit(); g.ball([0, 0, 0], 1, 1 + o.det); o.put(g, stuff('nucleon', { gloss: 0.6, sss: 0.6, vert: 'p += .10 * vec3(sin(uT * 9. + h * 40.), sin(uT * 8. + h * 70.), sin(uT * 10. + h * 20.)) * (1. - uCalm);', frag: 'emis = vC * (.22 + .14 * sin(uT * 3. + vH * 9.)) + vC * pow(fres, 2.) * .6;' }), at.map((p, i) => ({ p, s: r, c: mix[i] < E.z ? '#e8502a' : '#4a80e8' })), nuc); o.sparks(SPARK('halo', '', 'a = .20 * pow(max(0., 1. - d), 2.5) + .10 * exp(-d * d * 26.);'), [{ p: [0, 0, 0], s: 0.62, c: '#ffb070' }]);
  // Glimpses of electrons, more of them where the cloud is thick; each stays only a moment.
  const inner: Item[] = [], outer: Item[] = [], N = o.n(560), per = Math.ceil(N / E.orbitals.length); E.orbitals.forEach((b) => { for (let i = 0; i < per; i++) for (let t = 0; t < 400; t++) { const p = inBall(R, 1.25, 0.12), l = Math.hypot(...p), d: V3 = [p[0] / l, p[1] / l, p[2] / l], x = (l - b.r) / (b.r * 0.42); if (R() < angle(b.c, d) ** 2 * Math.exp(-x * x)) { outer.push({ p, s: 0.012 + R() * 0.012, c: angle(b.c, d) > 0 ? tint.getStyle() : '#ffa0dc' }); break; } } });
  for (let i = 0; i < o.n(90); i++) inner.push({ p: inBall(R, 0.3, 0.17), s: 0.010 + R() * 0.008, c: '#ffffff' }); const flick = 'float c = uT * (.9 + h * .8) + h * 17., f = fract(c); w.xyz += .035 * (vec3(hash(id + floor(c)), hash(id * 1.7 + floor(c)), hash(id * 2.3 + floor(c))) - .5); vA = smoothstep(0., .15, f) * smoothstep(1., .45, f);', which = { value: new Vector4(0, 0, per, 0) };
  const mat = o.own(SPARK(`electron-${per}`, `${flick} float ob = floor(id / uWho.z); vA *= mix(ob == uWho.x ? 1. : 0., ob == uWho.y ? 1. : 0., uWho.w);`).clone()); mat.uniforms.uWho = which; mat.vertexShader = `uniform vec4 uWho; ${mat.vertexShader}`; for (const k of ['uT', 'uCalm', 'uRimC']) mat.uniforms[k] = SPARK(`electron-${per}`).uniforms[k]; o.sparks(mat, outer); o.sparks(SPARK('inner', flick), inner);
  o.mark('Nucleus', [0, -big * 0.7, 0]); o.mark('Electron cloud', [0.62, 0.42, 0.2]); o.root.userData.orbital = E.orbitals[0].name; const L = E.orbitals.length, eye = new Vector3();
  o.tick = (t, _dt, e) => { const c = t / HOLD, i = Math.floor(c) % L, j = (i + 1) % L, f = Math.min(1, Math.max(0, ((c % 1) * HOLD - (HOLD - MELT)) / MELT)), k = f * f * (3 - 2 * f), a = E.orbitals[i], b = E.orbitals[j]; u.uA.value.set(a.c, b.c, a.r, b.r); u.uMix.value = k; which.value.set(i, j, per, k); o.root.userData.orbital = (k > 0.5 ? b : a).name; o.root.updateWorldMatrix(true, false); u.uEye.value.copy(o.root.worldToLocal(eye.copy(e))); };
}
