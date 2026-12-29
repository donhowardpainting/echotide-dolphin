/** Review bench: any animal, any angle, any moment of its stride, lit exactly as the game lights it. Never shipped: `vite build` only follows index.html. */
import { Mesh, NoToneMapping, PerspectiveCamera, PlaneGeometry, Scene, Vector3, Vector4, WebGLRenderer } from 'three';
import { COUNTRIES } from '../src/core/countries';
import { CLIMATES } from '../src/core/eras';
import { Bakes, G, setClimate } from '../src/core/globals';
import { seaMaterial } from '../src/core/materials';
import { Post } from '../src/core/Post';
import { makeSkin } from '../src/creatures/models';
import { setFurDetail } from '../src/creatures/lod';
import { setPlumage } from '../src/creatures/wild';
import { modelOf } from '../src/eras/beasts';
import { beastSkin } from '../src/eras/beastSkin';
import { eraUniforms } from '../src/eras/shade';
import { skyDome } from '../src/worlds/SeaSkin';

interface Shot { /** Era beasts by ModelId, sea creatures by form. */ id: string; yaw?: number; pitch?: number; dist?: number; at?: [number, number, number]; fov?: number; swim?: number[]; act?: number[]; dir?: number[]; sway?: number[]; t?: number; country?: string; above?: boolean }
const q = new URLSearchParams(location.search); setFurDetail(Number(q.get('detail') ?? 1));
const W = Number(q.get('w') ?? 640), H = Number(q.get('h') ?? 480), cv = document.getElementById('gl') as HTMLCanvasElement, r = new WebGLRenderer({ canvas: cv, antialias: false, depth: false, preserveDrawingBuffer: true }); r.toneMapping = NoToneMapping; r.setSize(W, H); r.debug.onShaderError = (gl, p, v, f) => { console.error('SHADER', gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); };
new Bakes(r, 256).caustics(); for (const w of G.uWild.value) w.set(0, 0, 0, 0); const post = new Post(r, Number(q.get('msaa') ?? 4), 4); post.setSize(W, H); post.noShafts();
const SEA = new Set(['custom', 'dolphin', 'whale', 'orca', 'shark', 'manta', 'turtle', 'fish', 'crab', 'octopus', 'squid', 'giant-squid', 'bird', 'butterfly', 'dragonfly']), DINO = new Set(['trex', 'velociraptor', 'hadrosaur', 'triceratops', 'pteranodon', 'mosasaurus', 'xiphactinus']);
const skins = new Map<string, any>(), cam = new PerspectiveCamera(40, W / H, 0.01, 2000);
async function shot(s: Shot) {
  const sea = SEA.has(s.id), wet = (sea && s.id !== 'bird' && s.id !== 'butterfly' && s.id !== 'dragonfly' && !s.above) || s.id === 'mosasaurus' || s.id === 'xiphactinus', scene = new Scene(); let k = skins.get(s.id); if (!k) { if (sea) k = makeSkin(s.id as any); else { const M = modelOf(s.id as any); k = beastSkin(M.geo, M.bones, M.unit, M.look, 'era'); } skins.set(s.id, k); }
  const C = sea ? (COUNTRIES as any)[s.country ?? 'bahamas'] : CLIMATES[DINO.has(s.id) ? 'cretaceous' : 'savanna']; if (sea) { setPlumage(C); G.uAir.value.set(0, 0, 0, 0); } else G.uAir.value.set(...(C.air as [number, number, number, number])); setClimate(C); G.uShadowM.value.makeTranslation(99, 99, 99); G.uTime.value = s.t ?? 1.3; G.uEchoK.value = 0;
  const g = k.mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox, len = b.max.z - b.min.z, y0 = wet ? -5 : 1000 * 0 + 6; k.mesh.position.set(0, y0, 0); scene.add(k.mesh);
  k.swim.set(...(s.swim ?? (sea ? [0.6, 0.09, 0, 0.16] : [0.4, wet ? 0.05 : 0, 0, 0.5]))); k.act.set(...(s.act ?? [0, sea ? 0 : 0.06, 0, 0])); k.dir.set(...(s.dir ?? (sea ? [1, 0, 0, 0] : [0, 0, 0, 1.15])));
  k.sway?.set(...((s.sway ?? [0, 0, 0, 0]) as [number, number, number, number]));
  if (!wet) { const dome = skyDome('vec3 c = sky(normalize(vec3(d.x, max(d.y, .012), d.z))); gl_FragColor = vec4(c, 1.);', '', {}); scene.add(dome); if (!sea) { const fl = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), seaMaterial({ uniforms: { ...eraUniforms }, frag: 'alb = vec3(.36, .27, .15) * (.8 + .4 * texture(uNoise, vW.xz * .3).r); gloss = 0.;', noFog: true })); fl.position.y = y0 + b.min.y; scene.add(fl); } } else { scene.add(skyDome('gl_FragColor = vec4(waterCol(d, 5.), 1.);', '', {})); }
  const at = new Vector3(...(s.at ?? [0, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2])), d = s.dist ?? len * 1.5, ya = s.yaw ?? 0.9, pi = s.pitch ?? 0.12; cam.fov = s.fov ?? 40; cam.near = d * 0.02; cam.updateProjectionMatrix(); at.y += y0; cam.position.set(at.x + Math.sin(ya) * Math.cos(pi) * d, at.y + Math.sin(pi) * d, at.z - Math.cos(ya) * Math.cos(pi) * d); cam.lookAt(at); cam.updateMatrixWorld();
  k.mesh.visible = true; r.info.autoReset = true; r.setRenderTarget(post.rtA); r.clear(); r.render(scene, cam); const tris = r.info.render.triangles, bad = post.audit(); post.compose({ on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'savanna' as any }, { exposure: sea ? 1.12 : 1, bloom: 0.3, wet: 0, rush: 0 }); scene.remove(k.mesh); return { tris, verts: g.attributes.position.count, bad: bad.scene, neg: bad.negative };
}
async function sheet(list: Shot[], cols = 3) {
  const c = document.createElement('canvas'), n = list.length; cols = Math.min(cols, n); c.width = W * cols; c.height = H * Math.ceil(n / cols); const x = c.getContext('2d')!, out: unknown[] = []; for (let i = 0; i < n; i++) { out.push(await shot(list[i])); x.drawImage(cv, (i % cols) * W, Math.floor(i / cols) * H); } return { png: c.toDataURL('image/png'), out };
}
(window as any).sheet = sheet; (window as any).__ready = true; void Vector4;
