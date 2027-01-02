/** Own copies of the materials of a body, so that one can flash or fade without touching the others. */
import { Color, type Material, type Mesh, type Object3D } from 'three';

interface Lit extends Material { emissive?: Color; emissiveIntensity?: number; color?: Color }
export class Tint {
  private readonly materials: { m: Lit; emissive: Color | null; color: Color | null; transparent: boolean }[] = [];
  private readonly flashColor = new Color(); private left = 0; private total = 1; private opacity = 1;
  private unseen = false;
  get all(): readonly Material[] { return this.materials.map((x) => x.m); }
  constructor(root: Object3D) {
    const copies = new Map<Material, Material>();
    const own = (m: Material): Material => {
      let c = copies.get(m) as Lit | undefined;
      if (!c) {
        c = m.clone() as Lit; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; copies.set(m, c);
        this.materials.push({ m: c, emissive: c.emissive?.clone() ?? null, color: c.color?.clone() ?? null, transparent: m.transparent });
      }
      return c;
    };
    root.traverse((o) => { const mesh = o as Mesh; if (!mesh.isMesh) return; mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; });
  }
  flash(color: number, seconds: number): void { this.flashColor.set(color); this.left = this.total = Math.max(0.01, seconds); this.paint(1); }
  setOpacity(value: number): void {
    if (value === this.opacity) return; this.opacity = value;
    for (const { m, transparent } of this.materials) { const t = transparent || value < 1; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = value; m.depthWrite = value > 0.4 && !this.unseen; }
  }
  /** Draws nothing but the shadow. */
  hide(on: boolean): void { if (on === this.unseen) return; this.unseen = on; for (const { m } of this.materials) { m.colorWrite = !on; m.depthWrite = !on && this.opacity > 0.4; } }
  update(dt: number): void { if (this.left <= 0) return; this.left = Math.max(0, this.left - dt); this.paint(this.left / this.total); }
  private paint(k: number): void { for (const { m, emissive, color } of this.materials) if (m.emissive && emissive) m.emissive.copy(emissive).lerp(this.flashColor, k * 0.38); else if (m.color && color) m.color.copy(color).lerp(this.flashColor, k * 0.5); }
  dispose(): void { for (const { m } of this.materials) m.dispose(); }
}
