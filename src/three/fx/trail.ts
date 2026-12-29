import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D, type Vector3 } from 'three';
import { colorOf } from './batch.js';

/** Samples kept, and slices drawn between two of them so that fast arcs look round. */
const POINTS = 18, SLICES = 4, DRAWN = (POINTS - 1) * SLICES + 1;
const curve = (a: number, b: number, c: number, d: number, t: number): number => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
/** Ribbon left by a blade. Reused from attack to attack. */
export class Trail {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** Who is drawing with it; null is free. */
  owner: object | null = null;
  private readonly points = new Float32Array(POINTS * 6); private readonly ages = new Float32Array(POINTS); private used = 0;
  constructor(parent: Object3D) {
    const g = new BufferGeometry(), index: number[] = [];
    for (let i = 0; i < DRAWN - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(DRAWN * 6), 3).setUsage(DynamicDrawUsage)); g.setAttribute('color', new BufferAttribute(new Float32Array(DRAWN * 8), 4).setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; parent.add(this.mesh);
  }
  get busy(): boolean { return this.owner !== null || this.used > 0; }
  start(owner: object): void { this.owner = owner; this.used = 0; }
  add(base: Vector3, tip: Vector3): void {
    this.points.copyWithin(6, 0, (POINTS - 1) * 6); this.ages.copyWithin(1, 0, POINTS - 1);
    // the inner part of the blade does not leave a trail
    const k = 0.35, p = this.points; p[0] = base.x + (tip.x - base.x) * k; p[1] = base.y + (tip.y - base.y) * k; p[2] = base.z + (tip.z - base.z) * k; p[3] = tip.x; p[4] = tip.y; p[5] = tip.z;
    this.ages[0] = 0; this.used = Math.min(POINTS, this.used + 1);
  }
  update(dt: number, color: number, life = 0.17): void {
    while (this.used && this.ages[this.used - 1]! + dt >= life) this.used--;
    const n = this.used; this.mesh.visible = n > 1; if (n < 1) return;
    const g = this.mesh.geometry, pos = g.getAttribute('position') as BufferAttribute, col = g.getAttribute('color') as BufferAttribute, c = colorOf(color);
    for (let i = 0; i < n; i++) this.ages[i]! += dt;
    const p = this.points, last = n - 1, drawn = last * SLICES + 1, out = pos.array as Float32Array;
    for (let j = 0; j < drawn; j++) {
      const i = Math.min(last, Math.floor(j / SLICES)), t = j / SLICES - i, next = Math.min(last, i + 1), a = Math.max(0, i - 1) * 6, b = i * 6, d = next * 6, e = Math.min(last, i + 2) * 6;
      for (let k = 0; k < 6; k++) out[j * 6 + k] = curve(p[a + k]!, p[b + k]!, p[d + k]!, p[e + k]!, t);
      const age = this.ages[i]! + (this.ages[next]! - this.ages[i]!) * t, alpha = Math.max(0, 1 - age / life) * (1 - (i + t) / POINTS);
      col.setXYZW(j * 2, c.r, c.g, c.b, 0); col.setXYZW(j * 2 + 1, c.r, c.g, c.b, alpha * 0.85);
    }
    g.setDrawRange(0, Math.max(0, drawn - 1) * 6); pos.needsUpdate = true; col.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
