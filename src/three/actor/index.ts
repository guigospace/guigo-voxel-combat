/** Bodies for combatants: `createActor(combatant, enemies.get('bandit').body)`. */
import { createCharacter } from 'guigo-voxel-character-creator';
import { createCreature } from 'guigo-voxel-creature-creator';
import { Group, Vector3, type Object3D } from 'three';
import { attacks, RIDE_RULES, type BodySpec, type Combatant } from '../../core/index.js';
import type { Actor } from '../contracts.js';
export { VIEW_HOLDS, type ViewHold } from './view-arms.js';
import { CreatureBody } from './creature.js';
import { HorseBody, type Steed } from './horse.js';
import { Humanoid } from './humanoid.js';
import { Outline } from './outline.js';
import { Tint } from './tint.js';
import { ViewArms } from './view-arms.js';
import { isGun } from './guns.js';

/** Bodies by combatant: a rider moves with the back of what it rides, already placed in this frame. */
const riders = new WeakSet<Combatant>(), ridden = new WeakMap<Combatant, { advance(seconds: number): void; steed: Steed }>();
const SEAT = new Vector3(), HAND = new Vector3();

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
  const key = (w: Combatant['weapon'], o: Combatant['offhand']): string => `${w?.id ?? ''}/${o?.id ?? ''}`, bodies = new Map<string, Single>(), group = new Group(), start = { weapon: combatant.weapon, offhand: combatant.offhand }; let shown = '', opacity = 1, line: number | null = null;
  const bodyFor = (id: string): Single => { let b = bodies.get(id); if (!b) { b = single(combatant, body); bodies.set(id, b); b.group.visible = false; group.add(b.group); } return b; };
  const show = (id: string, drawn: boolean): Single => { const old = bodies.get(shown), b = bodyFor(id); if (old) { old.look!(null, 0); old.group.visible = false; b.group.position.copy(old.group.position); b.group.rotation.copy(old.group.rotation); } shown = id; b.setOpacity(opacity); b.outline!(line); if (drawn) b.drawn(); return b; };
  for (const set of combatant.loadout) { combatant.weapon = set.weapon; combatant.offhand = set.offhand ?? null; bodyFor(key(set.weapon, set.offhand ?? null)); }
  combatant.weapon = start.weapon; combatant.offhand = start.offhand; show(key(start.weapon, start.offhand), false);
  riders.add(combatant);
  const now = (): Single => { const id = key(combatant.weapon, combatant.offhand); return id === shown ? bodies.get(id)! : show(id, true); };
  return {
    combatant, group, update: (s) => now().update(s), strikeSegment: (b, t) => now().strikeSegment(b, t), muzzle: (o) => now().muzzle(o), offHand: (o) => now().offHand?.(o) ?? now().muzzle(o), flash: (c, s) => now().flash(c, s), look: (e, s) => now().look!(e, s),
    outline(v) { if (v !== line) { line = v; now().outline!(v); } }, setOpacity(v) { opacity = v; now().setOpacity(v); }, dispose() { riders.delete(combatant); group.removeFromParent(); for (const b of bodies.values()) b.dispose(); },
  };
}
interface Single extends Actor { drawn(): void }
function single(combatant: Combatant, body: BodySpec): Single {
  const group = new Group(); let inner: Object3D, moving: Moving, dispose: () => void, natural: number;
  if (body.kind === 'character') {
    const right = combatant.weapon && combatant.weapon.hands !== 'left' ? combatant.weapon.model : '', left = combatant.offhand?.model ?? (combatant.weapon?.hands === 'left' ? combatant.weapon.model : '');
    const character = createCharacter({ ...body.config, rightWeapon: right, leftWeapon: left }, { cache: true }); natural = character.heightMeters; inner = character.group; dispose = () => character.dispose();
    moving = new Humanoid(combatant, inner, body.scale ?? combatant.height / natural, character);
  } else {
    const creature = createCreature(body.type, body.config, { cache: true }) as unknown as { group: Object3D; heightMeters: number; clips: Record<string, import('three').AnimationClip>; sockets: readonly { name: string; type: string; bone: string }[]; dispose(): void };
    natural = creature.heightMeters; inner = creature.group; dispose = () => creature.dispose(); moving = body.type === 'horse' ? new HorseBody(combatant, inner, body.scale ?? combatant.height / natural) : new CreatureBody(combatant, creature, body.scale ?? combatant.height / natural);
  }
  const scale = body.scale ?? combatant.height / natural, holder = new Group(); holder.scale.setScalar(scale); holder.add(inner); group.add(holder); moving.prepare(motionsOf(combatant)); const person = moving instanceof Humanoid ? moving : null;
  let arms: ViewArms | null = null, seeing = false, opacity = 1;
  const armsOf = (): ViewArms | null => {
    if (arms || body.kind !== 'character' || !isGun(combatant.weapon?.model)) return arms;
    arms = new ViewArms(combatant, createCharacter({ ...body.config, rightWeapon: combatant.weapon!.model, leftWeapon: '' }, { cache: true }), scale); arms.setOpacity(opacity); group.add(arms.group); return arms;
  };
  const tint = new Tint(inner), outline = new Outline(inner), at = combatant.seen; group.position.set(at.x, at.y, at.z); group.rotation.y = combatant.yaw;
  const place = (seconds: number): void => {
    const under = combatant.mount ? ridden.get(combatant.mount) : undefined; if (person) person.steed = under?.steed ?? null;
    if (under && person) {
      // sits on the back, that goes up and down with every step
      under.advance(seconds); const p = under.steed.saddle(SEAT), u = 1 - combatant.mountTime / RIDE_RULES.climb, k = u * u * (3 - 2 * u); p.y -= person.seatHeight; group.parent?.worldToLocal(p); group.position.set(at.x, at.y, at.z).lerp(p, k);
      const turn = combatant.seenYaw - group.rotation.y; group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-seconds * 40)); return;
    }
    const k = 1 - Math.exp(-seconds * 55), p = group.position, far = Math.hypot(at.x - p.x, at.z - p.z) > 2.5;
    if (far) p.set(at.x, at.y, at.z); else { p.x += (at.x - p.x) * k; p.z += (at.z - p.z) * k; p.y += (at.y - p.y) * (combatant.grounded ? 1 - Math.exp(-seconds * 22) : k); }
    const turn = combatant.seenYaw - group.rotation.y; group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-seconds * 40));
  };
  const advance = (seconds: number): void => {
    place(seconds); moving.update(seconds); tint.update(seconds); group.updateMatrixWorld(true);
    if (person?.steed) person.steed.reins?.(person.reinK > 0.5 ? person.skeleton.left.fore.localToWorld(HAND.fromArray(person.skeleton.left.fore.userData['hand'] as number[])) : null);
  };
  if (combatant.ride && (moving instanceof CreatureBody || moving instanceof HorseBody)) ridden.set(combatant, { advance, steed: moving });
  return {
    outline: (color) => outline.set(color),
    combatant, group, drawn: () => moving.drawWeapon?.(),
    // whoever rides it already moved it
    update(seconds) { if (!(combatant.rider && riders.has(combatant.rider))) advance(seconds); },
    strikeSegment: (base, tip) => !seeing && moving.strikeSegment(base, tip), muzzle: (out) => (seeing && arms ? arms : moving).muzzle(out), offHand: (out) => seeing && arms ? arms.offHand(out) : moving.offHand?.(out) ?? moving.muzzle(out),
    look(eye, seconds) {
      tint.hide(eye !== null); const shown = eye?.arms ? armsOf() : null; if (arms && arms !== shown) arms.group.visible = false; if (shown && !seeing) shown.raise(); seeing = shown !== null;
      if (shown) { shown.group.visible = true; shown.update(seconds, eye!); }
    },
    flash: (color, seconds) => { tint.flash(color, seconds); arms?.flash(color, seconds); }, setOpacity: (v) => { opacity = v; tint.setOpacity(v); arms?.setOpacity(v); group.visible = v > 0.01; },
    dispose() { group.removeFromParent(); moving.dispose?.(); arms?.dispose(); outline.dispose(); tint.dispose(); dispose(); },
  };
}
