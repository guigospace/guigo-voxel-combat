/** Bodies for combatants: `createActor(combatant, enemies.get('bandit').body)`. */
import { createCharacter } from 'guigo-voxel-character-creator';
import { createCreature } from 'guigo-voxel-creature-creator';
import { Group, type Object3D, type Vector3 } from 'three';
import { attacks, type BodySpec, type Combatant } from '../../core/index.js';
import type { Actor } from '../contracts.js';
import { CreatureBody } from './creature.js';
import { Humanoid } from './humanoid.js';
import { Tint } from './tint.js';

interface Moving { drawWeapon?(): void; update(dt: number): void; strikeSegment(base: Vector3, tip: Vector3): boolean; muzzle(out: Vector3): Vector3; offHand?(out: Vector3): Vector3; prepare(motions: Iterable<string>): void; dispose?(): void }

/** Motions the combatant can use, to build them before the fight. */
function motionsOf(c: Combatant): string[] {
  const names = new Set<string>(c.spells.length ? ['cast', 'castHeavy'] : []), m = c.weapon?.moves;
  if (m) for (const id of [...m.light, ...m.heavy, m.airLight, m.airHeavy, m.sneak, m.dash, m.finisher]) if (attacks.has(id)) names.add(attacks.get(id).motion);
  return [...names];
}

export function createActor(combatant: Combatant, body: BodySpec): Actor {
  if (body.kind !== 'character') return single(combatant, body);
  // one body per set of weapons, made before the fight: changing weapons only shows another one
  const key = (w: Combatant['weapon'], o: Combatant['offhand']): string => `${w?.id ?? ''}/${o?.id ?? ''}`, bodies = new Map<string, Single>(), group = new Group(), start = { weapon: combatant.weapon, offhand: combatant.offhand }; let shown = '', opacity = 1;
  const bodyFor = (id: string): Single => { let b = bodies.get(id); if (!b) { b = single(combatant, body); bodies.set(id, b); b.group.visible = false; group.add(b.group); } return b; };
  const show = (id: string, drawn: boolean): Single => { const old = bodies.get(shown), b = bodyFor(id); if (old) { old.group.visible = false; b.group.position.copy(old.group.position); b.group.rotation.copy(old.group.rotation); } shown = id; b.setOpacity(opacity); if (drawn) b.drawn(); return b; };
  for (const set of combatant.loadout) { combatant.weapon = set.weapon; combatant.offhand = set.offhand ?? null; bodyFor(key(set.weapon, set.offhand ?? null)); }
  combatant.weapon = start.weapon; combatant.offhand = start.offhand; show(key(start.weapon, start.offhand), false);
  const now = (): Single => { const id = key(combatant.weapon, combatant.offhand); return id === shown ? bodies.get(id)! : show(id, true); };
  return {
    combatant, group, update: (s) => now().update(s), strikeSegment: (b, t) => now().strikeSegment(b, t), muzzle: (o) => now().muzzle(o), offHand: (o) => now().offHand?.(o) ?? now().muzzle(o), flash: (c, s) => now().flash(c, s),
    setOpacity(v) { opacity = v; now().setOpacity(v); }, dispose() { group.removeFromParent(); for (const b of bodies.values()) b.dispose(); },
  };
}
interface Single extends Actor { drawn(): void }
function single(combatant: Combatant, body: BodySpec): Single {
  const group = new Group(); let inner: Object3D, moving: Moving, dispose: () => void, natural: number;
  if (body.kind === 'character') {
    const right = combatant.weapon && combatant.weapon.hands !== 'left' ? combatant.weapon.model : '', left = combatant.offhand?.model ?? (combatant.weapon?.hands === 'left' ? combatant.weapon.model : '');
    const character = createCharacter({ ...body.config, rightWeapon: right, leftWeapon: left }, { cache: true }); natural = character.heightMeters; inner = character.group; dispose = () => character.dispose();
    moving = new Humanoid(combatant, inner, body.scale ?? combatant.height / natural);
  } else {
    const creature = createCreature(body.type, body.config, { cache: true }) as unknown as { group: Object3D; heightMeters: number; clips: Record<string, import('three').AnimationClip>; sockets: readonly { name: string; type: string; bone: string }[]; dispose(): void };
    natural = creature.heightMeters; inner = creature.group; dispose = () => creature.dispose(); moving = new CreatureBody(combatant, creature, body.scale ?? combatant.height / natural);
  }
  const scale = body.scale ?? combatant.height / natural, holder = new Group(); holder.scale.setScalar(scale); holder.add(inner); group.add(holder); moving.prepare(motionsOf(combatant));
  const tint = new Tint(inner), at = combatant.position; group.position.set(at.x, at.y, at.z); group.rotation.y = combatant.yaw;
  return {
    combatant, group, drawn: () => moving.drawWeapon?.(),
    update(seconds) {
      // the simulation runs in steps of 1/60 s: this hides them on faster screens
      const k = 1 - Math.exp(-seconds * 55), p = group.position, far = Math.hypot(at.x - p.x, at.z - p.z) > 2.5;
      if (far) p.set(at.x, at.y, at.z); else { p.x += (at.x - p.x) * k; p.z += (at.z - p.z) * k; p.y += (at.y - p.y) * (combatant.grounded ? 1 - Math.exp(-seconds * 22) : k); }
      const turn = combatant.yaw - group.rotation.y; group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-seconds * 40));
      moving.update(seconds); tint.update(seconds); group.updateMatrixWorld(true);
    },
    strikeSegment: (base, tip) => moving.strikeSegment(base, tip), muzzle: (out) => moving.muzzle(out), offHand: (out) => moving.offHand?.(out) ?? moving.muzzle(out),
    flash: (color, seconds) => tint.flash(color, seconds), setOpacity: (v) => { tint.setOpacity(v); group.visible = v > 0.01; },
    dispose() { group.removeFromParent(); moving.dispose?.(); tint.dispose(); dispose(); },
  };
}
