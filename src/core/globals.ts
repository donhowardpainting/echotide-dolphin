import { Color, DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, Vector3, Vector4, WebGL3DRenderTarget, WebGLRenderTarget, type ShaderMaterialParameters, type Texture, type WebGLRenderer } from 'three';
import type { Climate } from './countries';
import { noise2 } from './math';
import causticSrc from '../shaders/caustic.glsl?raw';
import noise3Src from '../shaders/noise3.glsl?raw';

const v4s = (n: number) => Array.from({ length: n }, () => new Vector4(0, 0, 0, -1));
const sun = new Vector3(-0.34, 0.8, -0.62).normalize();
/** Sun direction after refraction at a flat surface: steeper, and what everything underwater is lit by. */
const sunW = new Vector3();
const refractSun = () => { sunW.set(sun.x / 1.33, 0, sun.z / 1.33); sunW.y = Math.sqrt(1 - sunW.x ** 2 - sunW.z ** 2); };
refractSun();
/** Where that sun stands under water, without moving the one in the sky. */
export function sunUnder(c: Climate) { const s = new Vector3(...c.sky.sun).normalize(); s.set(s.x / 1.33, 0, s.z / 1.33); s.y = Math.sqrt(1 - s.x ** 2 - s.z ** 2); return s; }
/** Point the sun this way: for easing from one sky into another. */
export function turnSun(to: Vector3) { sun.copy(to).normalize(); refractSun(); }

/** Uniform objects shared by reference across every material. */
export const G = {
  uTime: { value: 0 }, uSun: { value: sun }, uSunW: { value: sunW },
  uNoise: { value: null as Texture | null }, uNoise3: { value: null as Texture | null }, uCaustic: { value: null as Texture | null },
  uShadow: { value: null as Texture | null }, uShadowM: { value: new Matrix4() },
  /** Travelling sound/energy fronts: xyz origin, w radius (-1 = off); colour rgb, a = strength. */
  uPulse: { value: v4s(4) }, uPulseC: { value: v4s(4) },
  /** Soft creature shadows: xyz, w radius. */
  uBlob: { value: v4s(10) },
  /** Splash foam: x, z, age, strength. */
  uSplash: { value: v4s(6) },
  uEnergy: { value: 0 }, uAurora: { value: 0 }, uPx: { value: 900 },
  /** Climate of the current country. Water: surface, open sea, abyss. Sky: zenith, horizon, haze, sunlight. Land: sand, rock, leaf. */
  uWater: { value: [new Vector3(), new Vector3(), new Vector3()] }, uAbsorb: { value: new Vector3() }, uSky: { value: [new Vector3(), new Vector3(), new Vector3(), new Vector3()] }, uCloud: { value: 0 },
  uLand: { value: [new Vector3(), new Vector3(), new Vector3()] }, /** snowline, horizon stack width, stack height, unused */ uLandK: { value: new Vector4(999, 1, 1, 0) },
  /** Light under this country's water: strength of the sunbeams, of the caustics, how thick the drift of plankton is, and how far down daylight carries. */
  /** Metres kept clear round the lens: weed parts and coral dissolves inside it. Follows the size of the body being played. */ uLens: { value: 2 },
  uMood: { value: new Vector4(1, 1, 1, 1) }, /** Colour of a sunbeam. */ uBeam: { value: new Vector3(0.62, 0.95, 0.92) },
  /** Haze of the land eras: colour, then density per metre. */ uAir: { value: new Vector4(1, 0.8, 0.5, 0.004) },
  /** Echolocation front (origin, radius), and how bright what it has touched still is. */ uEcho: { value: new Vector4(0, 0, 0, -1) }, uEchoK: { value: 0 },
  /** Feet pressing grass aside: xyz, radius. */ uTread: { value: new Vector4(0, -999, 0, 1) }, /** 0 golden hour .. 1 dusk. */ uDusk: { value: 0 },
  /** What the other scales are doing to this world, all 0..1 (see WorldState): [bio, night, abyss, storm], [ember, ice, tropic, aurora], [moon, quake, flash, -]. */ uWild: { value: [new Vector4(), new Vector4(), new Vector4()] },
  /** A sound in the dark: origin and radius (-1 = off), and how bright what it has touched still is. */ uSonar: { value: new Vector4(0, 0, 0, -1) }, uSonarK: { value: 0 }, /** Height of the swell as a multiple of an ordinary day, and how sharp its crests are. */ uSwell: { value: new Vector4(1, 1, 0, 0) },
  /** How rich the picture is: x = 0 plain (phones), 1 full, 2 everything; y = how much things may sway (little, for anybody who asked for less motion). */ uFx: { value: new Vector4(0, 1, 0, 0) },
  /** Seabed and island height in metres; lets the water know where the shore is. */
  uHeight: { value: null as Texture | null },
  /** Whichever living world last wrote its light, ground and shadows here. */ host: null as object | null,
};

/** Point every shared uniform at a country's light, water and land. */
export function setClimate(c: Climate) {
  const hex = (v: Vector3, h: string) => { const k = new Color(h); v.set(k.r, k.g, k.b); }, W = G.uWater.value, S = G.uSky.value, L = G.uLand.value;
  hex(W[0], c.water.surf); hex(W[1], c.water.pelagic); hex(W[2], c.water.abyss); G.uAbsorb.value.set(...c.water.absorb);
  S[0].set(...c.sky.zenith); S[1].set(...c.sky.horizon); S[2].set(...c.sky.haze); S[3].set(...c.sky.light); G.uCloud.value = c.sky.cloud;
  G.uMood.value.set(...c.light.mood); G.uBeam.value.set(...c.light.beam); L[0].set(...c.land.sand); L[1].set(...c.land.rock); L[2].set(...c.land.veg); G.uLandK.value.set(c.land.snowline, c.land.stackWide, c.land.stackTall, 0);
  sun.set(...c.sky.sun).normalize(); refractSun();
}

export const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`;
const plane = new PlaneGeometry(2, 2);
export function fsQuad(p: ShaderMaterialParameters) { const m = new Mesh(plane, new ShaderMaterial({ vertexShader: FS_VERT, depthTest: false, depthWrite: false, ...p })); m.frustumCulled = false; return m; }
export const flatCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Tiling 256² noise. R fbm, G ridged, B/A = d(fbm)/dx, d(fbm)/dy for cheap detail normals. */
function noiseTexture() {
  const N = 256, h = new Float32Array(N * N), g = new Float32Array(N * N), data = new Uint8Array(N * N * 4), b = (v: number) => Math.max(0, Math.min(255, v));
  const per = (x: number, y: number, f: number, o: number) => { const u = x / N, v = y / N, s = (a: number, c: number) => noise2((u + a) * f + o, (v + c) * f + o * 1.7); return s(0, 0) * (1 - u) * (1 - v) + s(-1, 0) * u * (1 - v) + s(0, -1) * (1 - u) * v + s(-1, -1) * u * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, r = 0, am = 0.5, f = 5; for (let o = 0; o < 5; o++) { const n = per(x, y, f, o * 13.7); a += am * n; r += am * (1 - Math.abs(n) * 2.1); am *= 0.5; f *= 2; } h[y * N + x] = a; g[y * N + x] = r; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    data[i * 4] = b(128 + h[i] * 210); data[i * 4 + 1] = b(g[i] * 245); data[i * 4 + 2] = b(128 + dx * 900); data[i * 4 + 3] = b(128 + dy * 900);
  }
  const t = new DataTexture(data, N, N, RGBAFormat, UnsignedByteType); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** Things that are baked on the GPU: one 3D noise volume at boot, one caustic tile per frame. */
export class Bakes {
  private scene = new Scene(); private rt: WebGLRenderTarget; private vol: WebGL3DRenderTarget;
  constructor(private r: WebGLRenderer, causticSize: number) {
    G.uNoise.value = noiseTexture();
    this.vol = new WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false }); const t = this.vol.texture; t.wrapS = t.wrapT = RepeatWrapping; t.wrapR = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; G.uNoise3.value = t; this.volume();
    this.rt = new WebGLRenderTarget(causticSize, causticSize, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping }); this.rt.texture.anisotropy = 8;
    G.uCaustic.value = this.rt.texture; this.scene.add(fsQuad({ uniforms: { uTime: G.uTime }, fragmentShader: causticSrc, blending: NoBlending }));
  }
  volume() { const s = new Scene(), q = fsQuad({ uniforms: { uSlice: { value: 0 } }, fragmentShader: noise3Src, blending: NoBlending }); s.add(q); for (let i = 0; i < 64; i++) { q.material.uniforms.uSlice.value = (i + 0.5) / 64; this.r.setRenderTarget(this.vol, i); this.r.render(s, flatCam); } this.r.setRenderTarget(null); q.material.dispose(); }
  caustics() { this.r.setRenderTarget(this.rt); this.r.render(this.scene, flatCam); }
}
