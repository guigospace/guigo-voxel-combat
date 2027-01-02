/** What moves in a firearm when it shoots and reloads, the same for the whole body and for the arms of the first person. */
import type { Object3D } from 'three';
import { clamp, type Combatant } from '../../core/index.js';
import type { GunPose } from './guns.js';
import { VOXEL } from './skeleton.js';

/** Damped spring that comes back to zero. */
export class Spring { x = 0; v = 0; constructor(private readonly k: number, private readonly d: number) {} step(dt: number): number { this.v += (-this.k * this.x - this.d * this.v) * dt; return (this.x += this.v * dt); } }
const smooth = (x: number): number => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
type Part = { node: Object3D; y: number } | null;

export class GunMotion {
  /** Seconds since the last shot. */
  sinceShot = 9; readonly kick = new Spring(520, 30);
  /** How much of the reload pose, 0 to 1. */
  reloading = 0;
  /** How far the pump is pulled, voxels: the left hand goes with it. */
  pump = 0;
  private shots: number; private readonly parts: Record<'Ferrolho' | 'Telha' | 'Canos' | 'Missil' | 'Clarao', Part>;
  constructor(private readonly c: Combatant, root: Object3D, private readonly gun: GunPose) {
    const part = (n: string): Part => { const node = root.getObjectByName(n); return node ? { node, y: node.position.y } : null; };
    this.parts = { Ferrolho: part('Ferrolho'), Telha: part('Telha'), Canos: part('Canos'), Missil: part('Missil'), Clarao: part('Clarao') }; this.shots = c.gun?.shots ?? 0;
  }
  step(dt: number): void {
    const { c } = this, g = c.gun; this.sinceShot += dt;
    // enemies shoot with attacks: each step that starts is a shot
    const run = c.attack, shots = run?.definition.motion.startsWith('shoot') ? run.started.size + 1e6 : g?.shots ?? 0;
    if (shots !== this.shots) { if (shots > this.shots && shots !== 1e6) { this.sinceShot = 0; this.kick.v += 30; } this.shots = shots; }
    this.kick.step(Math.min(dt, 1 / 30)); this.reloading += ((g && g.reload >= 0 ? 1 : 0) - this.reloading) * (1 - Math.exp(-dt * 12));
    const { Ferrolho, Telha, Canos, Missil, Clarao } = this.parts, t = this.sinceShot, cycle = this.gun.cycle, open = cycle ? Math.sin(Math.PI * clamp((t - cycle[0]) / (cycle[1] - cycle[0]), 0, 1)) : 0;
    if (Clarao) { Clarao.node.visible = t < 0.045; if (t < 0.045) { Clarao.node.rotation.y = this.shots * 2.4; Clarao.node.scale.setScalar(0.8 + ((this.shots * 7) % 5) * 0.12); } }
    if (Ferrolho) Ferrolho.node.position.y = Ferrolho.y - VOXEL * (cycle ? 3 * open : 2 * Math.max(0, 1 - t / 0.09));
    if (Telha) Telha.node.position.y = Telha.y - VOXEL * 3 * open;
    this.pump = Telha ? 3 * open : 0;
    if (Canos && g) Canos.node.rotation.y += dt * 40 * g.spin;
    if (Missil) Missil.node.visible = !g || g.ammo > 0 || (g.reload >= 0 && g.reload / g.reloadTotal > 0.62);
  }
  /** The left hand leaves the gun, finds the ammunition and brings it: how far it is, and the push that locks it in place, 0 to 1. */
  get hand(): { away: number; push: number } {
    const g = this.c.gun, u = g && g.reload >= 0 ? clamp(g.reload / g.reloadTotal, 0, 1) : 1;
    return { away: smooth((u - 0.12) / 0.2) * (1 - smooth((u - 0.55) / 0.2)) * this.reloading, push: Math.sin(Math.PI * clamp((u - 0.72) / 0.14, 0, 1)) * this.reloading };
  }
}
