import { AdditiveBlending, BackSide, DoubleSide, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, type IUniform } from 'three';
import { COUNTRIES, COUNTRY_IDS, type CountryId } from '../core/countries';
import type { Ctl } from '../core/Input';
import { G } from '../core/globals';
import { damp, wrapPi } from '../core/math';
import { GLSL_PALETTE } from '../core/palette';
import { BG_VERT, Orbit, STARS_GLSL } from './Orbit';

const RAD = Math.PI / 180, dirOf = (lat: number, lon: number) => new Vector3(Math.sin(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD), Math.cos(lon * RAD) * Math.cos(lat * RAD));
/** Where each country's beacon stands on the unit globe. */
export const BEACONS = COUNTRY_IDS.map((id) => ({ id, dir: dirOf(COUNTRIES[id].lat, COUNTRIES[id].lon) }));

/** 12,700 km. A blue marble whose tides reach all the way down to the reef. */
export class PlanetWorld {
  readonly scene = new Scene(); readonly cam = new PerspectiveCamera(42, 1, 0.05, 200); readonly orbit = new Orbit(this.cam, 3.55, 0.008, 1.1, 1.2); /** The country the ocean below belongs to. */ readonly reef = BEACONS[0].dir.clone(); private home: CountryId = 'bahamas'; private lamps: Mesh<PlaneGeometry, ShaderMaterial>[] = []; private uSites = { value: BEACONS.map((b) => b.dir) }; private tide = [0, 1, 2, 3].map(() => new Vector4(0, 0, 1, -1)); private i = 0; private uStorm = { value: 0.25 }; t = 0;
  constructor() {
    const s = this.scene, sun = new Vector3(-0.62, 0.42, 0.66).normalize(), U = (x: Record<string, IUniform> = {}) => ({ uTime: G.uTime, uNoise3: G.uNoise3, uSun: { value: sun }, uTide: { value: this.tide }, uStorm: this.uStorm, uAur: G.uAurora, uSites: this.uSites, ...x }), H = `${GLSL_PALETTE} uniform float uTime, uStorm, uAur; uniform highp sampler3D uNoise3; uniform vec3 uSun, uSites[5]; uniform vec4 uTide[4];`, VS = 'varying vec3 vP, vW; void main(){ vP = normalize(position); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }';
    const bg = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthWrite: false, side: DoubleSide, uniforms: U(), vertexShader: BG_VERT, fragmentShader: `${H} varying vec3 vD; ${STARS_GLSL} void main(){ vec3 d = normalize(vD); float s = max(dot(d, uSun), 0.), n = texture(uNoise3, d * .7).r, b = exp(-pow(dot(d, normalize(vec3(.5, .7, .3))) * 2.8, 2.)); vec3 c = ABYSS * .12 + PELAGIC * .13 * b * smoothstep(.42, .8, n) + starfield(d, uTime) * .8; c += SOLAR * (pow(s, 60.) * .5 + pow(s, 900.) * 9.); gl_FragColor = vec4(c, 1.); }` })); bg.frustumCulled = false; bg.renderOrder = -5; s.add(bg);
    s.add(new Mesh(new SphereGeometry(1, 160, 112), new ShaderMaterial({ uniforms: U(), vertexShader: VS, fragmentShader: `${H} varying vec3 vP, vW;
      vec3 rot(vec3 p, vec3 a, float t){ float c = cos(t), s = sin(t); return p * c + cross(a, p) * s + a * dot(a, p) * (1. - c); }
      float n3(vec3 p){ return texture(uNoise3, p).r; }
      float land(vec3 p){ vec3 w = vec3(n3(p * .5 + .2), n3(p * .5 + .5), n3(p * .5 + .8)) - .5; vec3 q = p + w * .5; return n3(q * .42 + .11) * .58 + n3(q * 1.02) * .26 + n3(q * 2.3) * .11 + n3(q * 5.1) * .05; }
      float cloud(vec3 p){ vec3 q = p; vec3 cs[5] = vec3[5](normalize(vec3(-.45, .38, .8)), normalize(vec3(.62, -.42, .66)), normalize(vec3(.9, .35, -.3)), normalize(vec3(-.8, -.35, -.45)), normalize(vec3(.1, .5, -.86))); float eye = 0., wall = 0.;
        for (int i = 0; i < 5; i++) { float d = distance(p, cs[i]); float k = exp(-d * d * 26.); q = rot(q, cs[i], (cs[i].y > 0. ? 1. : -1.) * k * (3.4 + uStorm * 2.6) - uTime * .02 * k * (1. + uStorm * 3.)); eye = max(eye, exp(-d * d * 1500.)); float a = 0.; wall = max(wall, exp(-pow((d - .07) * 15., 2.)) * (.45 + .4 * uStorm)); }
        vec3 dr = vec3(uTime * .0016, 0., uTime * .0009); float lat = p.y; float a = n3(q * vec3(.62, 1.35, .62) + dr) * .52 + n3(q * vec3(1.6, 2.6, 1.6) - dr) * .27 + n3(q * 4.6 + dr * 2.) * .14 + n3(q * 10.) * .07; float band = .055 * cos(lat * 9.) + .06 * exp(-lat * lat * 90.) - .035 * exp(-pow((abs(lat) - .36) * 6., 2.)); return clamp(smoothstep(.535, .70, a + band + wall * .22) * (1. - eye), 0., 1.); }
      void main(){ vec3 p = normalize(vP), V = normalize(cameraPosition - vW), N = p; float h = land(p), nl = dot(p, uSun), th = .545; for (int i = 0; i < 5; i++) { float rd = distance(p, uSites[i]); rd *= rd; h = mix(h, .50 + .05 * n3(p * 9.) + .055 * exp(-rd * 2600.), exp(-rd * 105.)); }
        float depth = clamp((th - h) / .12, 0., 1.), isl = smoothstep(-.002, .002, h - th); vec3 sea = mix(SURF * 1.05, PELAGIC * .85, smoothstep(.0, .34, depth)); sea = mix(sea, vec3(.006, .045, .125), smoothstep(.25, 1., depth)); float reefs = smoothstep(.50, .62, n3(p * 8.) * .6 + n3(p * 19.) * .4) * smoothstep(.42, .05, depth); sea = mix(sea, SAND * .75 + SURF * .2, reefs * .55);
        float m = n3(p * 3.1), r = texture(uNoise3, p * 2.4).a; vec3 ld = mix(vec3(.055, .135, .035), vec3(.20, .25, .07), m); ld = mix(ld, SAND * .60, smoothstep(.42, .66, n3(p * 1.3 + .4) * .7 + n3(p * 5.7) * .22 + n3(p * 15.) * .1 + .10 * exp(-pow((abs(p.y) - .38) * 6., 2.)))); ld = mix(ld, vec3(.23, .165, .11), smoothstep(.60, .80, r) * .7); ld = mix(SAND * .85, ld, smoothstep(.0, .012, h - th)); float ice = smoothstep(.80, .88, abs(p.y) + (m - .5) * .22); vec3 alb = mix(sea, ld, isl); alb = mix(alb, vec3(.86, .92, .94), ice);
        float ex = 1e-2; if (isl > .5) { vec3 g = vec3(land(p + vec3(ex, 0, 0)), land(p + vec3(0, ex, 0)), land(p + vec3(0, 0, ex))) - h; N = normalize(p - (g - p * dot(g, p)) * 9.); }
        float foam = 0., glow = 0.; for (int i = 0; i < 4; i++) { if (uTide[i].w < 0.) continue; float a = acos(clamp(dot(p, uTide[i].xyz), -1., 1.)), t = uTide[i].w, k = exp(-t * .42); for (int j = 0; j < 4; j++) { float R = t * .62 - float(j) * .13; if (R < 0.) continue; float w = (a - R) * 40.; foam += exp(-w * w) * k * (1. - .2 * float(j)); glow += exp(-w * w * .16) * k * .13; } } foam *= (1. - isl) * (.45 + .9 * n3(p * 5. + uTime * .02));
        alb = mix(alb, mix(BIO, FOAM, .55), clamp(foam * .8, 0., .75));
        float cl = cloud(p), sh = cloud(normalize(p + (uSun - p * nl) * .022)); float df = smoothstep(-.10, .95, dot(N, uSun)) * 1.75 * smoothstep(-.14, .12, nl); vec3 c = alb * df * (1. - .62 * sh * (1. - cl)) * vec3(1.05, 1., .94);
        vec3 H = normalize(uSun + V); float nh = max(dot(normalize(p + (vec3(n3(p * 14. + uTime * .01), n3(p * 14. + .4), n3(p * 14. + .7)) - .5) * .05), H), 0.); c += (vec3(1., .86, .60) * (pow(nh, 260.) * 3.2 + pow(nh, 38.) * .34)) * (1. - isl) * (1. - ice) * (1. - cl) * smoothstep(0., .3, nl);
        float relief = clamp(.72 + (cl - sh) * 1.4, .45, 1.25); c = mix(c, vec3(1.02, 1.01, .98) * (smoothstep(-.12, .8, nl) * 1.35 * relief + .012), cl * .94); c += (BIO * .7 + SURF * .5) * (glow * .5 + foam * .7) * (1. - isl * .8) * (.35 + .65 * smoothstep(-.1, .4, nl));
        float mu = max(dot(p, V), 0.), f = pow(1. - mu, 2.6); vec3 air = mix(vec3(1., .40, .14), vec3(.22, .62, 1.), smoothstep(-.06, .30, nl)); c = mix(c, air * (.10 + 1.15 * smoothstep(-.16, .5, nl)), f * .72) + vec3(.05, .16, .30) * .22 * smoothstep(-.1, .7, nl);
        c += vec3(.004, .014, .024) * (1. - isl); c += SOLAR * vec3(1.2, .75, .3) * .9 * isl * smoothstep(.05, -.12, nl) * smoothstep(.66, .80, texture(uNoise3, p * 9.).b) * (1. - cl) * smoothstep(.45, .62, m);
        gl_FragColor = vec4(c, 1.); }` })));
    s.add(new Mesh(new SphereGeometry(1.10, 96, 64), new ShaderMaterial({ side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: U(), vertexShader: VS, fragmentShader: `${H} varying vec3 vP, vW; void main(){ vec3 d = normalize(vW - cameraPosition), q = cameraPosition - d * dot(cameraPosition, d); float b = length(q), h = max(b - 1., 0.); vec3 n = q / b; float nl = dot(n, uSun), day = smoothstep(-.22, .45, nl); float a = exp(-h * 34.) * 1.15 + exp(-h * 90.) * .8; a *= smoothstep(.10, .06, h); vec3 c = mix(vec3(1., .36, .10), mix(vec3(.16, .50, 1.), SURF, .22), smoothstep(-.10, .22, nl)); gl_FragColor = vec4(c * a * day, 1.); }` })));
    // Aurora: curtains that only light when the star has thrown something at you.
    s.add(new Mesh(new SphereGeometry(1.035, 128, 96), new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: U(), vertexShader: VS, fragmentShader: `${H} varying vec3 vP, vW; void main(){ vec3 p = normalize(vP), V = normalize(cameraPosition - vW); float an = atan(p.z, p.x), w = .06 * (texture(uNoise3, vec3(cos(an), sin(an), uTime * .02) * .5).r - .5) * 4.; float l = abs(p.y) + w, o = smoothstep(.70, .76, l) * smoothstep(.96, .80, l); float s = pow(texture(uNoise3, vec3(p.xz * 5., uTime * .03)).a, 2.) + .35; float e = 1. - abs(dot(p, V)); vec3 c = mix(SOLAR * 1.5, BIO, smoothstep(.76, .92, l) * .65); gl_FragColor = vec4(c * o * s * (.35 + 1.5 * e * e) * uAur * 1.25, 1.); }` })));
    // Beacons: a ring on the sea and a column of light, one per country.
    for (const { dir } of BEACONS) for (const kind of [0, 1]) {
      const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: G.uTime, uOn: { value: 0 }, uKind: { value: kind } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `${GLSL_PALETTE} varying vec2 q; uniform float uTime, uOn, uKind; void main(){ vec3 c = mix(BIO, SOLAR, uOn); float a; if (uKind < .5) { float r = length(q), w = fract(uTime * .45); a = exp(-pow((r - .50) * 15., 2.)) + .55 * (1. - w) * exp(-pow((r - .5 - w * .42) * 16., 2.)) + exp(-r * r * 60.) * 2.2 + .16 * smoothstep(.55, .0, r); a *= smoothstep(1., .85, r); } else { float y = q.y * .5 + .5; a = exp(-q.x * q.x * 22.) * pow(1. - y, 1.6) * 1.3 + exp(-q.x * q.x * 240.) * (1. - y) * 1.6; } gl_FragColor = vec4(c * a * (1.7 + .9 * uOn), 1.); }` }));
      if (kind) { m.scale.set(0.06, 0.26, 1); m.position.copy(dir).multiplyScalar(1.13); m.userData.beam = dir; } else { m.scale.setScalar(0.23); m.position.copy(dir).multiplyScalar(1.004); m.lookAt(dir.clone().multiplyScalar(3)); } m.renderOrder = 3; s.add(m); this.lamps.push(m);
    }
    this.reset();
  }
  /** Set which country lies below. */
  setHome(id: CountryId) { this.home = id; this.reef.copy(BEACONS.find((b) => b.id === id)!.dir); }
  /** Turn so the home beacon faces us while its neighbours stay in view. */
  faceHome() { const c = COUNTRIES[this.home]; this.orbit.yaw = 0.04 + c.lon * RAD * 0.3; this.orbit.pitch = 0.1 + c.lat * RAD * 0.3; this.orbit.vy = this.orbit.vp = 0; }
  /** Ease the globe round until a beacon is under the lens. */
  seek(id: CountryId, dt: number) { const c = COUNTRIES[id], o = this.orbit; o.yaw += wrapPi(c.lon * RAD * 0.85 - o.yaw) * (1 - Math.exp(-4.2 * dt)); o.pitch = damp(o.pitch, c.lat * RAD * 0.8, 4.2, dt); o.vy = o.vp = 0; }
  /** The beacon a dive would reach: whichever is nearest the lens, with a lean toward home. */
  focus(): CountryId { const d = this.orbit.dir(); let best: CountryId = this.home, bs = -9; for (const b of BEACONS) { const s = d.dot(b.dir) + (b.id === this.home ? 0.2 : 0); if (s > bs) { bs = s; best = b.id; } } return best; }
  reset() { this.faceHome(); for (const t of this.tide) t.w = -1; this.uStorm.value = 0.25; this.t = 0; }
  ability() { const d = this.orbit.dir(); d.lerp(this.reef, d.dot(this.reef) > 0.6 ? 0.8 : 0).normalize(); this.tide[this.i].set(d.x, d.y, d.z, 0); this.i = (this.i + 1) % 4; this.uStorm.value = 1; return 1; }
  step(dt: number, c: Ctl) { this.t += dt; this.orbit.step(dt, { x: -c.x, y: -c.y, boost: c.boost }); for (const t of this.tide) if (t.w >= 0) { t.w += dt; if (t.w > 7.5) t.w = -1; } this.uStorm.value = damp(this.uStorm.value, 0.25, 0.35, dt); }
  prepare(aspect: number) {
    this.orbit.apply(aspect, innerHeight <= 480 && aspect > 1.6 ? 0.24 : 0); /* phone landscape: clear the ladder */ const at = this.focus(), cam = this.cam.position; this.lamps.forEach((m, i) => { m.material.uniforms.uOn.value = BEACONS[i >> 1].id === at ? 1 : 0; const up = m.userData.beam as Vector3 | undefined; if (up) { const f = cam.clone().sub(m.position); f.addScaledVector(up, -f.dot(up)).normalize(); m.matrixAutoUpdate = true; const x = new Vector3().crossVectors(up, f); m.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, up, f)); } });
  }
}
