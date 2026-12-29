import { BoxGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three';

const colors = new Map<number, Color>();
/** Linear colour of a hex, created once. */
export function colorOf(hex: number): Color { let c = colors.get(hex); if (!c) colors.set(hex, c = new Color(hex)); return c; }
const M = new Matrix4(), P = new Vector3(), S = new Vector3(), Q = new Quaternion(), UP = new Vector3(0, 1, 0), HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Cubes drawn again every frame from the state of the fight: `begin`, any number of `box`, `end`. */
export class CubeBatch {
  readonly mesh: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private count = 0;
  constructor(parent: Object3D, private readonly capacity: number, opacity = 1) {
    this.mesh = cubes(capacity, opacity); parent.add(this.mesh);
  }
  begin(): void { this.count = 0; }
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, yaw = 0): void { this.oriented(x, y, z, sx, sy, sz, color, Q.setFromAxisAngle(UP, yaw)); }
  oriented(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, q: Quaternion): void {
    if (this.count >= this.capacity || !(sx > 0 && sy > 0 && sz > 0)) return;
    this.mesh.setMatrixAt(this.count, M.compose(P.set(x, y, z), q, S.set(sx, sy, sz))); this.mesh.setColorAt(this.count++, colorOf(color));
  }
  end(): void { const m = this.mesh; m.count = this.count; m.visible = this.count > 0; if (!this.count) return; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

/** Loose cubes with speed and gravity, which shrink until they vanish. The oldest gives its place when full. */
export class CubeParticles {
  readonly mesh: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly data: Float32Array; private next = 0; private alive = 0;
  constructor(parent: Object3D, private readonly capacity: number) { this.mesh = cubes(capacity, 1); this.mesh.count = capacity; parent.add(this.mesh); this.data = new Float32Array(capacity * 11); for (let i = 0; i < capacity; i++) this.mesh.setMatrixAt(i, HIDDEN); this.mesh.visible = false; }
  /** `gravity` in m/s² (negative rises); `drag` per second. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: number, gravity = 9, drag = 1.5): void {
    const i = this.next, o = i * 11, d = this.data; this.next = (i + 1) % this.capacity;
    if (d[o + 6]! <= 0) this.alive++;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = life; d[o + 7] = life; d[o + 8] = size; d[o + 9] = gravity; d[o + 10] = drag;
    this.mesh.setColorAt(i, colorOf(color)); this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number): void {
    const { mesh, data: d } = this; mesh.visible = this.alive > 0; if (!this.alive) return;
    for (let i = 0; i < this.capacity; i++) {
      const o = i * 11; if (d[o + 6]! <= 0) continue;
      const life = d[o + 6] = d[o + 6]! - dt; if (life <= 0) { this.alive--; mesh.setMatrixAt(i, HIDDEN); continue; }
      const k = Math.exp(-d[o + 10]! * dt); d[o + 3]! *= k; d[o + 5]! *= k; d[o + 4] = d[o + 4]! * k - d[o + 9]! * dt;
      d[o]! += d[o + 3]! * dt; d[o + 1]! += d[o + 4]! * dt; d[o + 2]! += d[o + 5]! * dt;
      const s = d[o + 8]! * Math.min(1, (life / d[o + 7]!) * 1.6);
      mesh.setMatrixAt(i, M.compose(P.set(d[o]!, d[o + 1]!, d[o + 2]!), Q.setFromAxisAngle(UP, i + life * 5), S.set(s, s, s)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
function cubes(capacity: number, opacity: number): InstancedMesh<BoxGeometry, MeshBasicMaterial> {
  const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }), capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3); mesh.instanceColor.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = opacity < 1 ? 5 : 0;
  return mesh;
}
