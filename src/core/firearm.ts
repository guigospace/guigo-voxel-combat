/** Firearms: magazine, rate of fire, spread, recoil, sights and reload. They shoot without leaving the `free` state, so walking, aiming and shooting mix. */
import type { ProjectileDefinition } from './attack.js';
import { COVER_RULES, HOT } from './cover.js';
import type { Combatant } from './combatant.js';
import { Registry } from './registry.js';
import { PRESSURE_RULES } from './suppression.js';
import { clamp, flatDistance, forward, yawTo, type Vec3 } from './types.js';
import type { CombatWorld } from './world.js';

export interface GunDefinition {
  magazine: number;
  /** Rounds carried besides the magazine at the start. It never holds more than 1.5 times this. */
  reserve: number;
  /** auto: shoots while the trigger is held. semi: one shot per press. */
  mode: 'auto' | 'semi';
  /** Shots per second. */
  rate: number;
  /** Projectiles per shot (shotguns). The damage in `projectile.hit` is of each one. */
  pellets?: number;
  projectile: ProjectileDefinition;
  /** Seconds to reload everything, or each round with `reloadEach`, which a shot interrupts. */
  reload: number; reloadEach?: boolean;
  /** Half angles in degrees: from the hip, aiming, what each shot adds, the most it can add, and how much of that goes away per second. */
  spread: { hip: number; aim: number; bloom: number; max: number; recover: number };
  /** Degrees the view climbs and shakes sideways per shot. */
  recoil: { up: number; side: number };
  /** Seconds turning before the first shot (rotary guns). */
  spinUp?: number;
  /** Part of the walking speed kept while aiming. Default 0.55. */
  aimSpeed?: number;
  /** Ids of `sights` that fit; the first one comes mounted. */
  sights: readonly string[];
  /** Radius within which others hear it. Default 24. */
  noise?: number;
}
export interface SightDefinition {
  id: string; name: string;
  /** Field of view while aiming, degrees. */
  fov: number;
  /** Seconds to bring it to the eye. */
  time: number;
  /** Multiplies the spread of who aims. */
  spread: number;
  /** Looks through it, in first person, with the view swaying this many degrees. */
  scope?: { sway: number };
}
export const sights = new Registry<SightDefinition>('sight');
for (const s of [
  { id: 'iron', name: 'Mira de ferro', fov: 42, time: 0.16, spread: 1 },
  { id: 'dot', name: 'Ponto vermelho', fov: 34, time: 0.2, spread: 0.8 },
  { id: 'scope', name: 'Luneta 3×', fov: 19, time: 0.28, spread: 0.45, scope: { sway: 0.22 } },
  { id: 'longScope', name: 'Luneta 6×', fov: 11, time: 0.38, spread: 0.12, scope: { sway: 0.3 } },
] satisfies SightDefinition[]) sights.register(s);

export interface GunState {
  ammo: number; reserve: number;
  /** Place in `definition.sights`. */
  sight: number;
  /** 0 from the hip, 1 with the sight at the eye. */
  aimed: number;
  cooldown: number; bloom: number;
  /** Turning speed of rotary guns, 0 to 1. */
  spin: number;
  /** Seconds into the reload, or -1. */
  reload: number; reloadTotal: number;
  /** Seconds the body still faces where it shot. */
  hot: number;
  /** A press waits this long for the gun to be ready. */
  wanted: number; pulled: boolean;
  /** Counts shots, for whoever draws them. */
  shots: number;
}
export const newGun = (d: GunDefinition): GunState => ({ ammo: d.magazine, reserve: d.reserve, sight: 0, aimed: 0, cooldown: 0, bloom: 0, spin: 0, reload: -1, reloadTotal: d.reload, hot: 0, wanted: 0, pulled: false, shots: 0 });

/** Tunable numbers, like `RULES`. */
export const GUN_RULES = {
  /** Multiply the spread. */
  moving: 1.5, air: 2.4, crouching: 0.75, prone: 0.5,
  /** Recoil of who is steady. */
  crouchRecoil: 0.8, proneRecoil: 0.5,
  /** Reloading an empty gun takes longer. */
  emptyReload: 1.2,
  /** Part of a magazine given by each enemy defeated. */
  ammoOnKill: 0.5,
  /** Reloads by itself when the trigger is pulled with the magazine empty. */
  autoReload: true,
  /** Extra damage of a shot from the side or the back of who is behind a cover, and the angle that counts, radians. */
  flank: 1.3, flankAngle: 1.15,
  swapTime: 0.45, proneDown: 0.6, proneUp: 0.5, proneSpeed: 0.24,
};

export const sightOf = (c: Combatant): SightDefinition | null => { const d = c.weapon?.gun, g = c.gun; return d && g ? sights.get(d.sights[g.sight] ?? d.sights[0]!) : null; };
/** Looking through a scope right now. */
export const scoped = (c: Combatant): boolean => Boolean(c.aiming && c.gun && c.gun.aimed > 0.85 && c.gun.reload < 0 && sightOf(c)?.scope);
/** Half angle of the cone where shots go now, in degrees. The crosshair draws it. */
export function spreadOf(c: Combatant): number {
  const d = c.weapon?.gun, g = c.gun; if (!d || !g) return 0;
  const s = d.spread, steady = c.prone ? GUN_RULES.prone : c.crouching ? GUN_RULES.crouching : 1, still = Math.hypot(c.velocity.x, c.velocity.z) > 0.6 ? GUN_RULES.moving : 1;
  return (s.hip + (s.aim * sightOf(c)!.spread - s.hip) * g.aimed) * steady * still * (c.grounded ? 1 : GUN_RULES.air) * (c.pinned ? PRESSURE_RULES.spread : 1) + g.bloom * steady;
}
/** Where shots come from: the height of the gun in each posture, ahead of the body. */
export function muzzleOf(c: Combatant, yaw = c.yaw): Vec3 {
  const [x, z] = forward(yaw), ahead = c.prone ? 0.9 : c.radius + 0.3;
  return { x: c.position.x + x * ahead, y: c.position.y + (c.prone ? 0.24 : c.height * (c.crouching ? 0.56 : 0.78)), z: c.position.z + z * ahead };
}

export function startReload(world: CombatWorld, c: Combatant): boolean {
  const d = c.weapon?.gun, g = c.gun; if (!d || !g || g.reload >= 0 || g.ammo >= d.magazine || c.state !== 'free' || c.swapTime > 0) return false;
  if (g.reserve <= 0 && !c.brain) { world.events.emit('denied', { combatant: c, reason: 'ammo' }); return false; }
  g.reload = 0; g.wanted = 0; g.reloadTotal = d.reload * (g.ammo === 0 && !d.reloadEach ? GUN_RULES.emptyReload : 1);
  world.events.emit('reload', { combatant: c, phase: 'start', seconds: g.reloadTotal }); return true;
}
/** Gives rounds to a gun: ammunition found in the game. Without `weapon`, to the one in the hands. */
export function addAmmo(world: CombatWorld, c: Combatant, amount: number, weapon = c.weapon): void {
  if (!weapon?.gun) return;
  const g = c.gunOf(weapon), before = g.reserve; g.reserve = Math.min(Math.ceil(weapon.gun.reserve * 1.5), g.reserve + amount);
  if (g.reserve > before) world.events.emit('ammo', { combatant: c, weapon, amount: g.reserve - before });
}

export function stepGun(world: CombatWorld, c: Combatant, dt: number): void {
  const d = c.weapon?.gun, g = c.gun; if (!d || !g) return;
  g.cooldown -= dt; g.hot = Math.max(0, g.hot - dt); g.wanted = Math.max(0, g.wanted - dt);
  if (g.cooldown < 0) g.bloom = Math.max(0, g.bloom - d.spread.recover * dt);
  const able = c.state === 'free' && !c.throwing && c.swapTime <= 0 && c.postureTime <= 0, trigger = c.intent.trigger, aim = c.aiming && g.reload < 0 ? 1 : 0, reach = dt / Math.max(0.05, sightOf(c)!.time);
  g.aimed = clamp(g.aimed + (aim ? reach : -reach * 1.4), 0, 1);
  if (trigger && !g.pulled) g.wanted = Math.max(g.wanted, 0.18);
  g.pulled = trigger;
  if (!able) { if (g.reload >= 0 && c.state !== 'free') { g.reload = -1; world.events.emit('reload', { combatant: c, phase: 'cancel', seconds: 0 }); } g.spin = Math.max(0, g.spin - dt * 2); return; }
  const wants = g.wanted > 0 || (trigger && d.mode === 'auto');
  if (g.reload >= 0) {
    if (d.reloadEach && wants && g.ammo > 0) { g.reload = -1; world.events.emit('reload', { combatant: c, phase: 'end', seconds: 0 }); }
    else {
      if ((g.reload += dt) < g.reloadTotal) return;
      const n = Math.min(d.reloadEach ? 1 : d.magazine - g.ammo, c.brain ? Infinity : g.reserve); g.ammo += n; if (!c.brain) g.reserve -= n;   // enemies always carry more
      if (d.reloadEach && g.ammo < d.magazine && (g.reserve > 0 || c.brain)) { g.reload = 0; world.events.emit('reload', { combatant: c, phase: 'round', seconds: g.reloadTotal }); }
      else { g.reload = -1; world.events.emit('reload', { combatant: c, phase: 'end', seconds: 0 }); }
      return;
    }
  }
  if (d.spinUp) { g.spin = clamp(g.spin + (wants && g.ammo > 0 ? dt / d.spinUp : -dt * 1.5), 0, 1); if (wants) g.hot = Math.max(g.hot, 0.4); if (g.spin < 1 && g.ammo > 0) return; }
  if (!wants || g.cooldown > 0) return;
  // behind something: first comes out
  if (c.cover && c.cover.out < COVER_RULES.ready) { g.wanted = Math.max(g.wanted, 0.1); return; }
  if (g.ammo <= 0) {
    g.wanted = 0; g.cooldown = 0.3;
    if (!(GUN_RULES.autoReload && startReload(world, c))) world.events.emit('dryFire', { combatant: c });
    return;
  }
  fire(world, c, d, g);
}
function fire(world: CombatWorld, c: Combatant, d: GunDefinition, g: GunState): void {
  // the rest of the last step counts, or the rate would depend on the length of the step
  g.cooldown = Math.max(g.cooldown, -1 / 60) + 1 / d.rate; g.wanted = 0; g.hot = HOT; g.ammo--; g.shots++;
  // with the sight at the eye shots go to the crosshair; from the hip, to who is locked
  const target = !c.aiming && c.lock?.alive ? c.lock : null; let yaw = c.intent.aimYaw, pitch = c.intent.aimPitch;
  if (target) { const from = muzzleOf(c, yawTo(c.position, target.position)), at = world.exposed(from, target) ?? target.center; yaw = yawTo(c.position, target.position); pitch = Math.atan2(at.y - from.y, Math.max(0.1, flatDistance(from, at))); }
  let from = muzzleOf(c, yaw); if (!world.arena.clear(c.center, from)) from = { ...c.position, y: from.y };
  const cone = (spreadOf(c) * Math.PI) / 180;
  for (let i = 0; i < (d.pellets ?? 1); i++) { const a = world.random() * Math.PI * 2, r = cone * Math.sqrt(world.random()); world.shoot(c, d.projectile, from, yaw + (Math.cos(a) * r) / Math.max(0.2, Math.cos(pitch)), clamp(pitch + Math.sin(a) * r, -1.5, 1.5)); }
  g.bloom = Math.min(d.spread.max, g.bloom + d.spread.bloom);
  const k = c.prone ? GUN_RULES.proneRecoil : c.crouching ? GUN_RULES.crouchRecoil : 1;
  world.events.emit('shot', { combatant: c, weapon: c.weapon!, up: d.recoil.up * k, side: d.recoil.side * k * (world.random() * 2 - 1) });
  world.events.emit('noise', { position: c.position, radius: d.noise ?? 24, by: c });
}
