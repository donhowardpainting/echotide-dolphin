import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, NormalBlending, type Scene, type Vector3 } from 'three';

const RAYS = 11, STEPS = 12, LIFE = 4.5;
/** Jagged fissures that run out from a stomp, glow, and cool: a dark rent with a hot seam in it, laid over the ground as it is. */
export class Cracks {
  private readonly dark: Mesh<BufferGeometry, MeshBasicMaterial>; private readonly hot: Mesh<BufferGeometry, MeshBasicMaterial>; private t = 99;
  constructor(scene: Scene) {
    const make = (color: string, add: boolean) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(RAYS * STEPS * 18), 3)); const m = new Mesh(g, new MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: DoubleSide, fog: false, blending: add ? AdditiveBlending : NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.frustumCulled = false; m.renderOrder = add ? 16 : 15; scene.add(m); return m; };
    this.dark = make('#1a0d07', false); this.hot = make('#ff7a2a', true);
  }
  open(at: Vector3, r: number, ground: (x: number, z: number) => number) {
    this.t = 0; for (const [m, w] of [[this.dark, 0.034], [this.hot, 0.011]] as const) {
      const p = m.geometry.attributes.position as BufferAttribute; let n = 0; for (let i = 0; i < RAYS; i++) {
        let a = (i / RAYS) * Math.PI * 2 + Math.sin(i * 7.3) * 0.2, x = at.x + Math.cos(a) * r * 0.08, z = at.z + Math.sin(a) * r * 0.08; const long = r * (0.62 + 0.38 * Math.abs(Math.sin(i * 3.7)));
        for (let s = 0; s < STEPS; s++) {
          const k = s / STEPS, e = (s + 1) / STEPS, b = a + Math.sin(i * 12.9 + s * 4.1) * 0.62, d = long / STEPS, X = x + Math.cos(b) * d, Z = z + Math.sin(b) * d, w0 = r * w * (1 - k), w1 = r * w * (1 - e), c = -Math.sin(b), q = Math.cos(b), P = (u: number, v: number) => p.setXYZ(n++, u, ground(u, v) + 0.07, v);
          P(x + c * w0, z + q * w0); P(x - c * w0, z - q * w0); P(X + c * w1, Z + q * w1); P(X + c * w1, Z + q * w1); P(x - c * w0, z - q * w0); P(X - c * w1, Z - q * w1); x = X; z = Z; a += Math.sin(i * 5.1 + s) * 0.05;
        }
      } p.needsUpdate = true; m.visible = true;
    }
  }
  step(dt: number) {
    if (this.t > LIFE) return; this.t += dt; const k = this.t / LIFE, grow = Math.min(1, this.t / 0.28); if (k >= 1) { this.dark.visible = this.hot.visible = false; return; }
    this.dark.material.opacity = 0.85 * grow * Math.min(1, (1 - k) * 2); this.hot.material.opacity = 0.95 * grow * Math.pow(1 - k, 1.6);
  }
  get live() { return this.dark.visible; } clear() { this.t = 99; this.dark.visible = this.hot.visible = false; }
}
