import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, type IUniform } from 'three';
import { G } from '../core/globals';
import { SEA, seaUniforms } from '../core/materials';
import surfaceFrag from '../shaders/surface.frag.glsl?raw';
import { GROUND_GLSL, SHOAL_GLSL } from './grid';
import { WAVE_GLSL } from './Waves';

let rings: BufferGeometry | null = null;
/** Rings that widen with distance, displaced where they stand. */
function ringGeometry() {
  if (rings) return rings; const ringN = 170, seg = 180, pos = new Float32Array((ringN * seg + 1) * 3), idx: number[] = [];
  for (let i = 0; i < ringN; i++) { const r = 0.25 * Math.pow(9200, i / (ringN - 1)) + i * 0.22; for (let j = 0; j < seg; j++) { const a = ((j + (i % 2) * 0.5) / seg) * Math.PI * 2; pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], (i * seg + j + 1) * 3); } }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j); for (let i = 0; i < ringN - 1; i++) for (let j = 0; j < seg; j++) { const a = 1 + i * seg + j, b = 1 + i * seg + ((j + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
  rings = new BufferGeometry(); rings.setAttribute('position', new BufferAttribute(pos, 3)); rings.setIndex(idx); return rings;
}
/** The surface of the sea, following the camera out to the horizon. `calm` scales the swell. */
export function oceanSkin(calm = 1) {
  const m = new Mesh(ringGeometry(), new ShaderMaterial({ side: DoubleSide, transparent: true, depthWrite: true, uniforms: seaUniforms({ uSplash: G.uSplash }), defines: { NO_SHADOW: '' },
    vertexShader: `uniform float uTime; varying vec3 vW; varying vec2 vQ; varying float vFade, vDeep; ${GROUND_GLSL}${SHOAL_GLSL}${WAVE_GLSL} void main(){ vec2 q = position.xz + cameraPosition.xz; float r = length(position.xz); vDeep = -groundAt(q); vFade = (1. - smoothstep(90., 620., r)) * shoal(vDeep)${calm === 1 ? '' : ` * ${calm.toFixed(3)}`}; vec3 n; float c; vec3 d = gerstner(q, uTime, vFade, n, c); vQ = q; vW = vec3(q.x, 0., q.y) + d; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: SEA + WAVE_GLSL + surfaceFrag }));
  m.frustumCulled = false; m.renderOrder = 10; return m;
}
const SEA_SKY = 'gl_FragColor = vec4(uAbove > .5 ? (d.y > 0. ? sky(d) : mix(sky(vec3(d.x, .02, d.z)), PELAGIC * .8, smoothstep(0., -.03, d.y))) : waterCol(d, max(0., -cameraPosition.y)), 1.);';
/** Everything behind everything: sky, or open water when the lens is under it. */
export function skyDome(frag = SEA_SKY, head = '', extra: Record<string, IUniform> = {}) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new Mesh(g, new ShaderMaterial({ side: DoubleSide, depthWrite: false, uniforms: seaUniforms({ uAbove: { value: 0 }, ...extra }), defines: { NO_SHADOW: '' }, vertexShader: 'varying vec3 vD; void main(){ gl_Position = vec4(position.xy, .99999, 1.); vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1., 1.); vD = transpose(mat3(viewMatrix)) * (v.xyz / v.w); }', fragmentShader: `${SEA} varying vec3 vD; uniform float uAbove; ${head} void main(){ vec3 d = normalize(vD); ${frag} }` }));
  m.frustumCulled = false; m.renderOrder = 5; return m;
}
