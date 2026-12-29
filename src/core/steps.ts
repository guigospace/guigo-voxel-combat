/** The built-in attack steps. */
import { registerStep } from './attack.js';
import { shapeHits } from './shapes.js';
import { bodyOf, RIDE_RULES } from './mount.js';
import { clamp, flatDistance, forward, yawTo } from './types.js';

registerStep('strike', {
  start(c) { this.update!(c, 0); },
  update({ world, attacker, attack, step, memory }) {
    const m = attacker.mount, from = m ? { ...attacker.position, y: m.position.y } : attacker.position, reach = attacker.stat('reach') * (m ? RIDE_RULES.reachBonus : 1);
    for (const target of world.enemiesOf(attacker)) {
      if (memory.hit.has(target.id)) continue;
      if (!shapeHits(step.shape, from, attacker.yaw, reach, target.body)) continue;
      if (!world.arena.clear(attacker.center, target.center)) continue;
      memory.hit.add(target.id);
      world.hit(attacker, target, step.hit, { attack, power: attacker.attack?.power ?? 1 });
    }
  },
});
registerStep('lunge', {
  start({ attacker, step, memory }) {
    const target = attacker.lock, gap = target ? flatDistance(attacker.position, target.position) - target.radius - attacker.radius - 0.5 : step.distance;
    memory['speed'] = (step.toTarget && target ? clamp(gap, 0, step.distance) : step.distance) / (step.duration || 0.1);
  },
  update({ world, attacker, step, memory }, dt) {
    const speed = memory['speed'] as number, [x, z] = forward(attacker.yaw), t = attacker.lock;
    // never runs through who it is hitting
    if (speed > 0 && !step.toTarget && t && flatDistance(attacker.position, t.position) < t.radius + attacker.radius + 0.35 && Math.abs(t.position.y - attacker.position.y) < 1) return;
    world.move(attacker, x * speed * dt, z * speed * dt);
  },
});
registerStep('leap', {
  start({ attacker, step, memory }) {
    const time = step.duration || 0.5, t = attacker.lock;
    const distance = step.toTarget && t ? clamp(flatDistance(attacker.position, t.position) - t.radius - attacker.radius, 0, step.distance) : step.distance;
    if (t) attacker.yaw = yawTo(attacker.position, t.position);
    memory['speed'] = distance / time; memory['up'] = 0;
  },
  update({ world, attacker, step, memory }, dt) {
    const time = step.duration || 0.5, before = memory['up'] as number, after = Math.min(1, before + dt / time), [x, z] = forward(attacker.yaw), speed = memory['speed'] as number;
    memory['up'] = after; attacker.velocity.y = 0; attacker.grounded = false;
    attacker.position.y = Math.max(attacker.position.y + 4 * step.height * (after * (1 - after) - before * (1 - before)), world.arena.floor(attacker.position.x, attacker.position.z, attacker.position.y + 0.5));
    world.move(attacker, x * speed * dt, z * speed * dt);
  },
});
registerStep('projectile', {
  start({ world, attacker, attack, step }) {
    // enemies shoot with attacks, but the rounds come out of the same magazine
    const gun = attacker.gun; if (gun && !attack.free && attack.motion.startsWith('shoot')) { if (gun.ammo <= 0) { world.events.emit('dryFire', { combatant: attacker }); return; } gun.ammo--; }
    const n = step.count ?? 1, target = attacker.lock, draw = attack.charge?.draw, level = attacker.attack?.level ?? 1, power = attacker.attack?.power ?? 1;
    const projectile = attack.charge ? { ...step.projectile, speed: step.projectile.speed * (draw ? draw.speed + (1 - draw.speed) * level : 1), pierce: (step.projectile.pierce ?? 0) + (level >= 1 ? attack.charge.pierce ?? 0 : 0) } : step.projectile, aim = world.aimOf(attacker, projectile, draw ? 0.12 : Infinity);
    for (let i = 0; i < n; i++) {
      if (step.sky) {
        const centre = target?.position ?? { x: attacker.position.x + forward(attacker.yaw)[0] * 6, y: attacker.position.y, z: attacker.position.z + forward(attacker.yaw)[1] * 6 }, a = world.random() * Math.PI * 2, r = Math.sqrt(world.random()) * (step.scatter ?? 2);
        world.shoot(attacker, projectile, { x: centre.x + Math.cos(a) * r, y: centre.y + 9 + i * 1.2, z: centre.z + Math.sin(a) * r }, 0, -Math.PI / 2, attack, power);
      } else world.shoot(attacker, projectile, aim.from, aim.yaw + (((i - (n - 1) / 2) * (step.spread ?? 0)) * Math.PI) / 180, aim.pitch, attack, power);
    }
  },
});
registerStep('zone', {
  start({ world, attacker, attack, step }) {
    const [x, z] = forward(attacker.yaw), f = step.forward ?? 0, p = step.place === 'target' && attacker.lock ? { ...attacker.lock.position, y: bodyOf(attacker.lock).position.y } : { x: attacker.position.x + x * f, y: bodyOf(attacker).position.y, z: attacker.position.z + z * f };
    world.spawnZone(attacker, step.zone, p, attack);
  },
});
registerStep('effect', {
  start({ world, attacker, step }) {
    const range = step.range ?? 8;
    const who = step.on === 'self' ? [attacker] : step.on === 'target' ? (attacker.lock && flatDistance(attacker.position, attacker.lock.position) <= range ? [attacker.lock] : []) : world.combatants.filter((c) => c.alive && c.team === attacker.team && flatDistance(c.position, attacker.position) <= range);
    for (const c of who) world.applyEffect(c, step.effect, attacker, step.seconds);
  },
});
registerStep('summon', {
  start({ world, attacker, step }) {
    const near = world.combatants.filter((c) => c.alive && c.kind === step.enemy && c.team === attacker.team).length;
    for (let i = 0; i < Math.min(step.count, (step.limit ?? Infinity) - near); i++) {
      const a = attacker.yaw + ((i + 0.5) / step.count - 0.5) * 2.4;
      world.summoner?.(step.enemy, { x: attacker.position.x + Math.sin(a) * 2, y: attacker.position.y, z: attacker.position.z + Math.cos(a) * 2 }, attacker);
    }
  },
});
registerStep('pull', {
  update({ world, attacker, step }, dt) {
    for (const t of world.enemiesOf(attacker)) {
      const d = flatDistance(attacker.position, t.position);
      if (d > step.range || d < attacker.radius + t.radius + 0.4 || t.invulnerable > 0) continue;
      const k = Math.min((step.speed * dt) / t.stat('weight'), d) / d;
      world.move(t, (attacker.position.x - t.position.x) * k, (attacker.position.z - t.position.z) * k);
    }
  },
});
registerStep('heal', { start({ world, attacker, step }) { world.heal(attacker, step.amount); } });
