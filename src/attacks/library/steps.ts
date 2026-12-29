/** Steps the core does not have. They are registered exactly as a game would register its own. */
import { registerStep } from '../../core/attack.js';
import { clamp, flatDistance, forward, yawTo } from '../../core/types.js';

declare module '../../core/attack.js' {
  interface StepTypes {
    /** Dives from the current height to `low` metres above the ground and climbs back, going up to `distance` metres. */
    swoop: { distance: number; low?: number };
    /** Vanishes and appears `behind` metres behind the target (negative: in front). Without target, does nothing. */
    blink: { behind: number; range: number };
  }
}

registerStep('swoop', {
  start({ attacker, step, memory }) {
    const t = attacker.lock;
    // passes a little beyond the target, so it does not stop on top of it
    memory['speed'] = (t ? clamp(flatDistance(attacker.position, t.position) + 1.5, 0, step.distance) : step.distance) / (step.duration || 0.5);
    memory['from'] = attacker.position.y; memory['time'] = 0;
  },
  update({ world, attacker, step, memory }, dt) {
    const p = attacker.position, speed = memory['speed'] as number, [x, z] = forward(attacker.yaw), k = Math.min(1, ((memory['time'] as number) += dt) / (step.duration || 0.5)), dip = Math.sin(Math.PI * Math.min(1, k * 1.15)), floor = world.arena.floor(p.x, p.z, p.y + 0.5);
    world.move(attacker, x * speed * dt, z * speed * dt);
    p.y = Math.max(floor, (memory['from'] as number) * (1 - dip) + (floor + (step.low ?? 0.4)) * dip);
  },
});
registerStep('blink', {
  start({ world, attacker, step }) {
    const t = attacker.lock;
    if (!t || flatDistance(attacker.position, t.position) > step.range) return;
    const [x, z] = forward(t.yaw), gap = step.behind + Math.sign(step.behind) * (t.radius + attacker.radius), [px, pz] = world.arena.pushOut(t.position.x - x * gap, t.position.z - z * gap, attacker.radius, t.position.y + 0.4, t.position.y + attacker.height);
    // never through a wall
    if (!world.arena.clear(t.center, { x: px, y: t.center.y, z: pz })) return;
    attacker.position.x = px; attacker.position.z = pz; attacker.position.y = world.arena.floor(px, pz, t.position.y + 0.6) + attacker.flying; attacker.yaw = yawTo(attacker.position, t.position);
  },
});
