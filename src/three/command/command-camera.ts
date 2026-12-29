import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Arena, Combatant, Vec3 } from '../../core/index.js';
import { VIEW_RULES, type CommandView } from '../../party/command-view.js';
import type { CommandScreen } from '../../input/command-controls.js';

const M = new Matrix4(), Q = new Quaternion(), P = new Vector3(), T = new Vector3(), UP = new Vector3(0, 1, 0), V = new Vector3();
/** Seconds of the trip up and down. */
export const COMMAND_CAMERA = { travel: 0.4, smooth: 12 };

/** Flies from wherever the camera of the game is to above the group, and back. Call it after the other camera, every frame. */
export class CommandCamera {
  /** 0 is the camera of the game, 1 is all the way up. */
  part = 0;
  private readonly at = new Vector3(); private yaw = 0; private height: number = VIEW_RULES.height;
  constructor(readonly camera: PerspectiveCamera, private readonly view: CommandView, private readonly reducedMotion = false) {}
  update(dt: number): void {
    const { view: v, camera } = this; if (v.open && this.part <= 0) { this.at.set(v.focus.x, v.focus.y, v.focus.z); this.yaw = v.yaw; this.height = v.height; }
    this.part = Math.min(1, Math.max(0, this.part + ((v.open ? 1 : -1) * dt) / (this.reducedMotion ? 0.01 : COMMAND_CAMERA.travel))); if (this.part <= 0) return;
    const k = 1 - Math.exp(-COMMAND_CAMERA.smooth * dt), turn = Math.atan2(Math.sin(v.yaw - this.yaw), Math.cos(v.yaw - this.yaw)); this.at.lerp(P.set(v.focus.x, v.focus.y, v.focus.z), k); this.yaw += turn * k; this.height += (v.height - this.height) * k;
    // a phone held upright sees little to the sides: from higher
    const high = this.height * Math.max(1, Math.min(1.6, 0.75 / camera.aspect)), flat = high / Math.tan(VIEW_RULES.tilt), low = high * 0.13; T.set(this.at.x - Math.sin(this.yaw) * low, this.at.y + 0.8, this.at.z - Math.cos(this.yaw) * low); P.set(T.x - Math.sin(this.yaw) * flat, T.y + high, T.z - Math.cos(this.yaw) * flat); Q.setFromRotationMatrix(M.lookAt(P, T, UP));
    const u = this.part, e = u * u * (3 - 2 * u); camera.position.lerp(P, e); camera.quaternion.slerp(Q, e); camera.updateMatrixWorld();
  }
}

/** Finds the ground and the people under a point of the screen. */
export function createCommandScreen(camera: PerspectiveCamera, view: CommandView, element: HTMLElement, arena: Arena, press?: (x: number, y: number, queue: boolean) => boolean): CommandScreen {
  const size = (): [number, number] => [element.clientWidth || 1, element.clientHeight || 1];
  /** Pixels; null behind the camera. */
  const project = (x: number, y: number, z: number): { x: number; y: number } | null => { V.set(x, y, z).project(camera); if (V.z > 1) return null; const [w, h] = size(); return { x: (V.x * 0.5 + 0.5) * w, y: (-V.y * 0.5 + 0.5) * h }; };
  const people = (): Combatant[] => view.party.world.combatants.filter((c) => !c.ride && (c.alive || c.fallen) && view.knows(c));
  const ground = (x: number, y: number): Vec3 | null => {
    const [w, h] = size(); V.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); const o = camera.position, d = { x: V.x, y: V.y, z: V.z }; if (d.y > -0.05) return null;
    const under = (t: number): number | null => { const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t, f = arena.floor(px, pz, py + 0.3); return Number.isFinite(f) && py <= f + 0.02 ? f : null; };
    for (let t = 0.6, last = 0; t < 130; last = t, t += 0.6) {
      if (under(t) === null) continue; let a = last, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (under(m) === null) a = m; else b = m; }
      const at = { x: o.x + d.x * b, y: under(b)!, z: o.z + d.z * b };
      // on top of a box or a wall: they mean the ground beside it
      const [px, pz] = arena.pushOut(at.x, at.z, 0.35, at.y - 0.5, at.y - 0.1); if (Math.hypot(px - at.x, pz - at.z) > 0.02) { const f = arena.floor(px, pz, at.y - 0.05); if (Number.isFinite(f) && at.y - f < 4) return { x: px, y: f, z: pz }; }
      return at;
    }
    return null;
  };
  return {
    get width() { return size()[0]; }, get height() { return size()[1]; },
    pick(x, y) {
      let who: Combatant | null = null, near = 1;
      for (const c of people()) {
        const p = c.position, a = project(p.x, p.y, p.z), b = project(p.x, p.y + (c.fallen ? 0.4 : c.height), p.z); if (!a || !b) continue; const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const reach = Math.max(17, (Math.hypot(dx, dy) * c.radius * 1.3) / Math.max(0.5, c.height)) + (c.fallen ? 10 : 0), d = Math.hypot(x - a.x - dx * u, y - a.y - dy * u) / reach; if (d < near) { near = d; who = c; }
      }
      const at = who ? { ...who.position } : ground(x, y); return at ? { at, who } : null;
    },
    inside(x0, y0, x1, y1) { return view.party.companions.filter((c) => { if (!c.alive) return false; const p = project(c.position.x, c.position.y + c.height * 0.5, c.position.z); return p !== null && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; }); },
    ...(press ? { press } : {}),
  };
}
