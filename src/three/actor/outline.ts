/** A line around a whole body that tells its side at a glance, even with many bodies together. */
import { BackSide, Color, Mesh, ShaderMaterial, type Object3D } from 'three';

/** How thick the line is, per metre of distance to the camera, and at least and at most, metres. `behind`: how far back it is drawn, so that it never crosses the body itself. */
export const OUTLINE = { width: 0.0042, least: 0.014, most: 0.085, behind: 0.55 };
let softness = 0;
/** 0 is a solid line; towards 1 it gets thinner and more see-through. For all bodies at once. */
export function softenOutlines(v: number): void {
  v = Math.min(1, Math.max(0, v || 0)); if (v === softness) return; softness = v; for (const m of materials.values()) dress(m);
}
function dress(m: ShaderMaterial): void { const thin = 1 - 0.55 * softness; m.uniforms['rule']!.value = [OUTLINE.width * thin, OUTLINE.least * thin, OUTLINE.most * thin, OUTLINE.behind]; m.uniforms['strength']!.value = 1 - 0.86 * softness; const t = softness > 0; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } }
const materials = new Map<number, ShaderMaterial>();
function materialOf(color: number): ShaderMaterial {
  let m = materials.get(color); if (m) return m;
  m = new ShaderMaterial({
    side: BackSide, uniforms: { tone: { value: new Color(color) }, rule: { value: [0, 0, 0, 0] }, strength: { value: 1 } },
    vertexShader: `uniform vec4 rule; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); p.xyz += n * clamp(-p.z * rule.x, rule.y, rule.z); vec4 c = projectionMatrix * p, b = projectionMatrix * vec4(p.xy, p.z - rule.w, 1.0); c.z = b.z / b.w * c.w; gl_Position = c; }`,
    fragmentShader: `uniform vec3 tone; uniform float strength; void main() { gl_FragColor = vec4(tone, strength);\n#include <colorspace_fragment>\n}`,
  });
  dress(m); materials.set(color, m); return m;
}

/** Shares the geometry of the body; made the first time it is shown. */
export class Outline {
  private shells: Mesh[] | null = null; private color: number | null = null;
  constructor(private readonly root: Object3D) {}
  set(color: number | null): void {
    if (color === this.color) return; this.color = color;
    if (color === null) { for (const s of this.shells ?? []) s.visible = false; return; }
    if (!this.shells) {
      const bodies: Mesh[] = []; this.root.traverse((o) => { const m = o as Mesh; if (m.isMesh && m.geometry.getAttribute('normal')) bodies.push(m); });
      this.shells = bodies.map((m) => { const s = new Mesh(m.geometry); s.name = 'Outline'; s.frustumCulled = false; s.raycast = () => {}; m.add(s); return s; });
    }
    for (const s of this.shells) { s.material = materialOf(color); s.visible = true; }
  }
  dispose(): void { for (const s of this.shells ?? []) s.removeFromParent(); this.shells = null; this.color = null; }
}
