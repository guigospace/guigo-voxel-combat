import { hiveOf } from '../ai/hive.js';
import { abilities, ABILITY } from '../core/ability.js';
import { enemies } from '../core/enemy.js';
import type { Combatant, CombatantOptions } from '../core/combatant.js';
import { grenades } from '../core/grenade.js';
import { idleIntent, angleDelta, flatDistance, forward, yawTo, type Vec3 } from '../core/types.js';
import { mounts, spawnMount } from '../core/mount.js';
import { weapons } from '../core/weapon.js';
import type { CombatWorld } from '../core/world.js';
import { abilitiesOf } from './abilities.js';
import './gun-abilities.js';
import './gun-roles.js';
import { Union } from './duo.js';
import { CompanionBrain, COMPANION_RULES, PLACES } from './companion.js';
import { assignment, orders, placesFor, shelterFor, type Fire, type OrderRefusal, type Post } from './orders.js';
import { roles } from './roles.js';
import { cleanRules, type Rule } from './rules.js';
import { hideaway, SQUAD_RULES, threatsAt, type Callout } from './gunfight.js';
import { imagineAll } from './forecast.js';
import { tactics, type ActiveTactic } from './tactics.js';

export const PARTY_RULES = { /** The leader leapt off the saddle to strike: the others get down too after this many seconds, if it did not climb again. */ leapt: 6, /** At most, besides the leader. */ companions: 3, /** Extra damage of assassins from behind, and the half angle that counts as behind, radians. */ backstab: 0.6, backAngle: 1.05, /** Extra damage of everyone from behind while flanking. */ flank: 0.3, /** Whoever nobody plays has this part of its strength. */ handicap: 0.65, /** Seconds after the leader falls until the player passes to someone else. */ passDelay: 1.3, /** What a boss gains for each companion: 0.5 is 50% more. */ boss: { health: 0.5, guard: 0.5, power: 0 } };
/** Seconds: to get in place before it can spring, that it waits at most, and that each one stays unseen after springing. */
export const AMBUSH = { arm: 1.5, longest: 25, surprise: 4 };
export interface AssignOptions { /** Everyone by default. */ who?: readonly Combatant[]; at?: Vec3 | null; target?: Combatant | null; /** After what they already have to do. */ queue?: boolean; /** Waits for `party.go()`. */ signal?: boolean }
export interface CompanionOptions { ability?: string; posture?: string; /** "If… then…", up to three. */ rules?: readonly Rule[]; /** Its own mount, that it rides when the leader does. */ mount?: string; options?: Partial<CombatantOptions> }

/**
 * Who fights beside a leader.
 *
 *   const party = new Party(world, player);
 *   party.add('healer', { ability: 'healer_mend', posture: 'support' });
 *   party.order(0);   // the first companion uses its ability
 */
export class Party {
  /** Everyone, always in the same order: who started leading, then the ones added. */
  readonly members: Combatant[] = [];
  /** Who the player is not playing. */
  readonly companions: Combatant[] = [];
  private readonly undo: (() => void)[];
  /** The combined attack and its bar: `party.union.strike()`. */
  readonly union: Union;
  /** Kept even while something else drives the body. */
  private readonly brains = new Map<Combatant, CompanionBrain>();
  constructor(readonly world: CombatWorld, public leader: Combatant) {
    this.union = new Union(this); this.members.push(leader); this.brains.set(leader, new CompanionBrain(this, roles.get(leader.role || 'duelist')));
    this.riding = leader.mount !== null; this.undo = [world.events.on('spawn', ({ combatant }) => this.toughen(combatant)), world.events.on('death', ({ combatant }) => { if (this.tactic?.target === combatant) this.end(); if (combatant === this.leader) world.after(PARTY_RULES.passDelay, () => { if (combatant !== this.leader || combatant.alive) return; const to = this.next(); if (to) this.control(to); }); }), world.events.on('hit', (h) => {
      // from behind, those who live of surprises hurt more
      const how = this.companions.includes(h.attacker) ? this.brainOf(h.attacker).tactic : this.tactic;
      if (how?.definition.suppress && h.attacker !== this.leader && this.companions.includes(h.attacker) && (h.spec.kind === 'ranged' || h.spec.kind === 'magic') && !h.killed && h.target.team !== this.leader.team) world.applyEffect(h.target, 'pinned', h.attacker);
      const more = h.attacker.role === 'assassin' ? PARTY_RULES.backstab : how?.definition.flank ? PARTY_RULES.flank : how?.definition.sync && this.signal !== null ? SQUAD_RULES.sync : 0;
      if (!more || h.spec.damage <= 0 || h.damage <= 0 || h.killed || !this.all.includes(h.attacker) || (!how?.definition.sync && Math.abs(angleDelta(h.target.yaw, yawTo(h.attacker.position, h.target.position))) > PARTY_RULES.backAngle)) return;
      world.damage(h.target, h.damage * more, h.attacker);
    }), world.events.on('shot', (e) => { if (e.combatant === this.leader) this.sign(); }), world.events.on('attackContact', (e) => { if (e.attacker === this.leader) this.sign(); }),
    // thrown, they wait for it to climb again; without a mount, they go on foot with it
    world.events.on('mount', (e) => { if (e.combatant !== this.leader) return; if (e.phase === 'up') this.riding = true; else if (e.phase === 'leap') world.after(PARTY_RULES.leapt, () => { if (e.combatant === this.leader && !e.combatant.mount) this.riding = false; }); else if (e.phase === 'down' || (e.phase === 'thrown' && !e.mount.alive)) this.riding = false; }),
    // what they say
    world.events.on('reload', (e) => { if (e.phase === 'start' && this.fighting(e.combatant)) this.shout(e.combatant, 'reload'); }), world.events.on('pinned', (e) => { if (e.on && this.fighting(e.combatant)) this.shout(e.combatant, 'pinned'); }),
    world.events.on('death', (e) => { if (e.by && e.combatant.team !== this.leader.team && this.companions.includes(e.by)) this.shout(e.by, 'down'); }),
    world.events.on('lock', (e) => { if (e.target && e.combatant.weapon?.id === 'sniper' && this.members.includes(e.target) && e.combatant.team !== this.leader.team && !this.warned.has(e.combatant)) { const who = this.companions.filter((c) => c.alive && c.gun).sort((a, b) => Number(b.role === 'sniper') - Number(a.role === 'sniper'))[0]; if (who && this.shout(who, 'sniper', true)) this.warned.add(e.combatant); } })];
  }
  private readonly warned = new WeakSet<Combatant>(); private readonly said = new Map<Callout, number>(); private spoke = 0;
  private fighting(c: Combatant): boolean { return this.companions.includes(c) && c.lock !== null; }
  /** A companion says something short: event `callout`. Not everyone at once, nor the same thing again and again. */
  shout(c: Combatant, id: Callout, first = false): boolean {
    const { time } = this.world; if (c === this.leader || !c.alive || (!first && time < this.spoke) || time < (this.said.get(id) ?? 0)) return false;
    this.spoke = time + SQUAD_RULES.voice; this.said.set(id, time + SQUAD_RULES.repeat); this.world.events.emit('callout', { combatant: c, id }); return true;
  }
  /** Do most of them fight with firearms? It changes the tactics of the wheel. */
  get armed(): boolean { const all = this.all.filter((c) => c.alive); return all.filter((c) => c.gun).length * 2 >= Math.max(1, all.length); }
  /** Synchronised shot: everyone is aiming, and the leader has not shot yet. */
  get waiting(): boolean { return this.tactic?.definition.sync === true && this.signal === null; }
  private signal: number | null = null;
  private sign(): void { if (!this.waiting || this.world.time - this.tactic!.since < 0.5) return; this.signal = this.world.time; const t = this.tactic; this.world.after(SQUAD_RULES.volley, () => { if (this.tactic === t) this.end(); }); }
  /** The leader first. */
  get all(): Combatant[] { return [this.leader, ...this.companions]; }
  /** Nobody is left standing. */
  get defeated(): boolean { return !this.all.some((c) => c.alive); }

  add(role: string, { ability, posture, rules, mount, options }: CompanionOptions = {}): Combatant {
    if (this.companions.length >= PARTY_RULES.companions) throw new Error(`party: at most ${PARTY_RULES.companions} companions`);
    const { world, leader } = this, d = roles.get(role), brain = new CompanionBrain(this, d), n = this.companions.length, [x, z] = forward(leader.yaw), [side, back] = PLACES[n]!, p = leader.position;
    const same = this.companions.filter((c) => c.role === role).length, [px, pz] = world.arena.pushOut(p.x - z * side + x * back, p.z + x * side + z * back, d.radius, p.y + 0.4, p.y + d.height);
    brain.setPosture(posture ?? 'balanced'); brain.rules = cleanRules(rules ?? []);
    const c = world.spawn({ team: leader.team, name: same ? `${d.companion} ${same + 1}` : d.companion, role, party: true, ability: abilities.get(ability ?? abilitiesOf(role)[0]!.id), position: { x: px, y: p.y, z: pz }, yaw: leader.yaw, height: d.height, radius: d.radius,
      stats: d.stats, weapon: weapons.get(d.weapon), ...(d.kit ? { loadout: [{ weapon: weapons.get(d.weapon) }, ...(d.kit.sidearm ? [{ weapon: weapons.get(d.kit.sidearm) }] : [])], grenades: d.kit.grenades, smokes: d.kit.smokes } : {}),
      blocks: leader.blocks, bandages: leader.blocks || d.kit ? d.kit?.bandages ?? 2 : 0, aid: d.aid ?? 1, offhand: d.offhand ? weapons.get(d.offhand) : null, spells: d.spells ?? [], brain, ...options });
    leader.party = true; this.brains.set(c, brain); this.companions.push(c); this.members.push(c); for (const o of world.combatants) this.toughen(o); if (mount) this.giveMount(c, mount); return c;
  }
  /** A mount of its own, that waits behind it. */
  giveMount(c: Combatant, id: string): Combatant {
    const { world } = this, p = c.position, [x, z] = forward(c.yaw), d = mounts.get(id), taken = world.combatants.filter((o) => o.ride), side = this.members.indexOf(c) - 1; let at = { x: p.x - x * 2.6, z: p.z - z * 2.6 };
    for (const [across, back] of [[0, 2.6], [1.5 * side, 3.2], [-2, 2.8], [2, 2.8], [0, 5], [-3, 5], [3, 5]] as const) {
      const wx = p.x - x * back - z * across, wz = p.z - z * back + x * across, [ox, oz] = world.arena.pushOut(wx, wz, d.radius, p.y + 0.4, p.y + d.height); if (Math.hypot(ox - wx, oz - wz) > 0.4 || Math.abs(world.arena.floor(ox, oz, p.y + 1) - p.y) > 1 || taken.some((o) => flatDistance(o.position, { x: ox, y: 0, z: oz }) < o.radius + d.radius + 0.4)) continue; at = { x: ox, z: oz }; break;
    }
    return spawnMount(world, id, { ...at, y: p.y }, { owner: c });
  }
  /** The group goes on horseback: the ones who have a mount climb on and get down with the leader. */
  riding = false;
  /** These ride, or go on foot, whatever the leader does; null leaves it to the leader again. False when none of them has a mount. */
  ride(who: readonly Combatant[] = this.companions, on: boolean | null = true): boolean {
    const able = who.filter((c) => c.alive && this.companions.includes(c) && (c.mount || c.steed?.alive)); for (const c of able) { this.brainOf(c).orders.saddle = on; this.world.events.emit('order', { combatant: c, order: on === false ? 'dismount' : 'mount', phase: 'given', target: null, place: null }); } return able.length > 0;
  }
  private readonly bosses = new WeakMap<Combatant, number>();
  /** A boss measures up to the group it has in front of it. */
  private toughen(c: Combatant): void {
    const d = c.team !== this.leader.team && enemies.has(c.kind) ? enemies.get(c.kind) : null, n = this.companions.length, before = this.bosses.get(c) ?? 0; if (!d?.boss || n === before) return; this.bosses.set(c, n);
    const r = { ...PARTY_RULES.boss, ...d.group }, k = (v: number): number => (1 + v * n) / (1 + v * before); c.base.maxHealth *= k(r.health); c.health *= k(r.health); c.base.maxGuard *= k(r.guard); c.guard *= k(r.guard); c.base.guardRegen *= k(r.guard); c.base.power *= k(r.power);
  }
  /** Who comes after the leader and stands. */
  next(): Combatant | null { const m = this.members, at = m.indexOf(this.leader); for (let i = 1; i < m.length; i++) { const c = m[(at + i) % m.length]!; if (c.alive) return c; } return null; }
  /** The player passes to this one; who led goes on alone, in the place it leaves. Tells with the event `control`. */
  control(to: Combatant): boolean {
    const { world, leader: from } = this, at = this.companions.indexOf(to); if (this.union.running || at < 0 || !to.alive || to.team !== from.team) return false;
    this.companions[at] = from; this.leader = to; const calm = (c: Combatant): void => { Object.assign(c.intent, idleIntent(), { aimYaw: c.yaw }); c.buffered = null; };
    this.brainOf(to).settle(world, to); to.brain = null; to.base.power /= PARTY_RULES.handicap; calm(to);
    const brain = this.brainOf(from); hiveOf(world).release(from); brain.settle(world, from); calm(from); from.brain = brain; from.base.power *= PARTY_RULES.handicap; brain.arm();
    world.events.emit('control', { combatant: to, from }); return true;
  }
  setRole(c: Combatant, role: string): void { if (c.role === role) return; const old = this.brainOf(c), brain = new CompanionBrain(this, roles.get(role)); brain.setPosture(old.posture.id); brain.rules = old.rules; this.brains.set(c, brain); c.role = role; c.aid = roles.get(role).aid ?? 1; if (c.brain === old) c.brain = brain; }
  /** What the group is doing together; null when each one decides. */
  tactic: ActiveTactic | null = null;
  /** @internal A tactic as it would be: on whom, and where. Null without a target. */
  picture(id: string, { target: chosen = null, at = null }: { target?: Combatant | null; at?: Vec3 | null } = {}): ActiveTactic | null {
    const { world, leader } = this, definition = tactics.get(id); let target: Combatant | null = null;
    if (definition.focus && chosen?.alive && chosen.team !== leader.team) target = chosen;
    else if (definition.focus) {
      const seen = (o: Combatant): boolean => o.alive && o.stat('visibility') > 0; target = leader.lock && seen(leader.lock) ? leader.lock : world.pickTarget(leader, leader.intent.aimYaw, 22, 0.6) ?? world.enemiesOf(leader).filter((o) => seen(o) && flatDistance(o.position, leader.position) < 22).sort((a, b) => flatDistance(a.position, leader.position) - flatDistance(b.position, leader.position))[0] ?? null;
      if (!target) return null;
    }
    const front = at ? this.front() : null, place = definition.around === 'place' ? { ...(at ?? (definition.fallback ? this.refuge() : leader.position)), yaw: at && front ? yawTo(at, front) : leader.yaw } : null; return { definition, target, place, since: world.time };
  }
  /** The whole group fights this way until told otherwise. The one in use, asked again, ends; `focus` on someone else only changes the target. */
  command(id: string, { target: chosen = null, at = null }: { target?: Combatant | null; at?: Vec3 | null } = {}): boolean {
    const { world, leader } = this, definition = tactics.get(id), now = this.tactic, drawn = this.picture(id, { target: chosen, at });
    if (!drawn) { world.events.emit('denied', { combatant: leader, reason: 'target' }); return false; } const { target } = drawn;
    if (now?.definition === definition && now.target === target && !at) { this.end(); return true; }
    if (world.time < (this.ready.get(id) ?? 0)) { world.events.emit('denied', { combatant: leader, reason: 'cooldown' }); return false; }
    if (now?.definition.ambush) this.end(); this.recall();
    if (definition.ambush) for (const c of this.companions) if (c.alive) world.applyEffect(c, 'hidden', c, AMBUSH.longest + AMBUSH.surprise);
    this.signal = null; const active = this.tactic = { ...drawn, since: world.time }; for (const f of imagineAll(this, this.companions.filter((c) => c.alive).map((c) => [c, active] as const))) this.brainOf(f.who).keepTo(world, f);
    if (definition.lasts) world.after(definition.lasts, () => { if (this.tactic === active) this.end(); });
    for (const c of this.companions) this.brainOf(c).regard(); if (definition.fallback) this.cover(); if (definition.flush && target) this.lob(target);
    world.events.emit('tactic', { leader, tactic: id, target, place: this.tactic.place, range: definition.range ?? 0 }); return true;
  }
  /** Foes that know of the group, and the point in the middle of them. */
  private front(): { x: number; y: number; z: number } | null { const { world, leader } = this, foes = world.enemiesOf(leader).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, leader.position) < 34 && (o.lock !== null || o.notices(leader))); if (!foes.length) return null; const n = foes.length; return { x: foes.reduce((s, o) => s + o.position.x, 0) / n, y: leader.position.y, z: foes.reduce((s, o) => s + o.position.z, 0) / n }; }
  /** Somewhere behind, out of sight if possible. */
  private refuge(): { x: number; y: number; z: number } {
    const { world, leader } = this, from = this.front(), a = from ? yawTo(from, leader.position) : leader.yaw + Math.PI, p = leader.position; let [x, z] = world.arena.pushOut(p.x + Math.sin(a) * SQUAD_RULES.back, p.z + Math.cos(a) * SQUAD_RULES.back, 0.4, p.y + 0.4, p.y + 1.7);
    const floor = world.arena.floor(x, z, p.y + 1); if (!Number.isFinite(floor)) { x = p.x; z = p.z; } const at = { x, y: Number.isFinite(floor) ? floor : p.y, z }; return hideaway(world, leader, at, threatsAt(world, leader, p), 8) ?? at;
  }
  /** Smoke between the group and the foes, from whoever is nearest to where it goes. */
  /** @internal */ screen(): { who: Combatant; at: Vec3 } | null {
    const { leader } = this, from = this.front(); if (!from) return null; const a = yawTo(leader.position, from), d = Math.min(6, flatDistance(leader.position, from) * 0.5), at = { x: leader.position.x + Math.sin(a) * d, y: leader.position.y, z: leader.position.z + Math.cos(a) * d };
    const able = this.companions.filter((c) => c.alive && !c.helping && flatDistance(c.position, at) > 3.5 && flatDistance(c.position, at) < 20), who = able.find((c) => c.smokes > 0) ?? able[0]; return who ? { who, at } : null;
  }
  private cover(): void { const s = this.screen(); if (!s) return; s.who.smokes = Math.max(1, s.who.smokes); this.brainOf(s.who).toss(this.world, s.who, s.at, true); }
  /** A grenade on someone, from whoever can throw it best. */
  /** @internal */ bomber(target: Combatant): Combatant | null {
    const near = (c: Combatant): number => Math.abs(flatDistance(c.position, target.position) - 11), able = this.companions.filter((c) => c.alive && !c.helping && flatDistance(c.position, target.position) > 4 && flatDistance(c.position, target.position) < 20).sort((a, b) => near(a) - near(b)), who = able.find((c) => c.grenades > 0) ?? able[0]; return who ?? null;
  }
  private lob(target: Combatant): void {
    const who = this.bomber(target); if (!who) return;
    if (!who.grenade) who.grenade = grenades.get('frag'); who.grenades = Math.max(1, who.grenades); this.brainOf(who).toss(this.world, who, target.position);
  }
  private readonly ready = new Map<string, number>();
  /** Seconds until this tactic can be used again. */
  waitOf(id: string): number { return Math.max(0, (this.ready.get(id) ?? 0) - this.world.time); }
  /** @internal An ambush springs when someone gets near, when someone hiding is found, or after a while. */
  watch(): void {
    const t = this.tactic; if (!t?.definition.ambush || !t.place) return; const { world } = this, time = world.time - t.since, hidden = this.companions.filter((c) => c.alive), reach = t.definition.range ?? 4.5;
    if (hidden.some((c) => !c.effect('hidden')) || time > AMBUSH.longest || (time > AMBUSH.arm && world.enemiesOf(this.leader).some((o) => flatDistance(o.position, t.place!) < reach))) this.end();
  }
  private end(): void {
    const t = this.tactic; if (t?.definition.cooldown) this.ready.set(t.definition.id, this.world.time + t.definition.cooldown);
    // still unseen for a moment: the first blow of each one is a surprise
    if (t?.definition.ambush) for (const c of this.companions) { const e = c.effect('hidden'); if (e) e.remaining = Math.min(e.remaining, AMBUSH.surprise); this.brainOf(c).regard(); }
    this.tactic = null; this.signal = null; this.world.events.emit('tactic', { leader: this.leader, tactic: null, target: null, place: null, range: 0 }); }
  /** @internal Who would do it, where and by which side. Nothing changes. */
  plan(id: string, { who = this.companions, at = null, target = null, queue = false }: AssignOptions = {}): { who: { c: Combatant; post: Post | null; side: -1 | 1 }[]; reason: OrderRefusal | null } {
    const { world } = this, d = orders.get(id), no = (reason: OrderRefusal): { who: never[]; reason: OrderRefusal } => ({ who: [], reason }), list = who.filter((c) => c.alive && this.companions.includes(c)); if (!list.length) return no('nobody');
    if (d.needs === 'place' && !at) return no('place'); const friend = target !== null && target.team === this.leader.team;
    if ((d.needs === 'foe' && (!target?.alive || friend)) || (d.needs === 'friend' && (!friend || !target!.alive)) || (d.needs === 'fallen' && (!friend || !target!.fallen))) return no('target');
    let reason: OrderRefusal | null = null, able = list.filter((c) => { if (id === 'guard' && c === target) return false; const why = d.refuses?.(c, world, target) ?? null; if (queue && why === 'cooldown') return true; reason ??= why; return !why; }); if (!able.length) return no(reason ?? 'nobody');
    const far = (c: Combatant): number => { const d2 = flatDistance(c.position, target?.position ?? at!); return at && !target ? Math.max(0, 5 - d2) * 4 + Math.max(0, d2 - 18) + d2 * 0.1 : d2; };
    if (d.one) { able.sort((a, b) => far(a) - far(b)); if (id === 'heal' && able.length > 1) able = able.filter((c) => c !== target); able = able.slice(0, 1); }
    const places = d.needs === 'place' && at ? (d.one ? new Map(able.map((c) => [c, { ...at, yaw: 0, cover: null }])) : placesFor(this, able, at)) : null, taken: Vec3[] = [], done: { c: Combatant; post: Post | null; side: -1 | 1 }[] = [];
    // around a foe, half goes by each side; alone, by the nearest one
    const turn = target ? able.map((c) => angleDelta(yawTo(target.position, this.leader.position), yawTo(target.position, c.position))) : []; const order = turn.map((_, i) => i).sort((a, b) => turn[a]! - turn[b]!);
    for (const [i, c] of able.entries()) {
      let post: Post | null = places?.get(c) ?? null; if (id === 'cover') { post = shelterFor(this, c, taken); if (!post) continue; taken.push(post); }
      done.push({ c, post, side: able.length < 2 ? (turn[i]! < 0 ? -1 : 1) : order.indexOf(i) < able.length / 2 ? -1 : 1 });
    }
    return done.length ? { who: done, reason: null } : no('cover');
  }
  /** Something for some companions, or all, to do now or after what they are doing. It is worth more than the tactic of the group. Tells who will do it, or why nobody can. */
  assign(id: string, how: AssignOptions = {}): { who: Combatant[]; reason: OrderRefusal | null } {
    const { world } = this, d = orders.get(id), { target = null, queue = false, signal = false } = how, plan = this.plan(id, how); if (!plan.who.length) return { who: [], reason: plan.reason };
    for (const { c, post, side } of plan.who) { this.brainOf(c).orders.give(assignment(d, { at: post, target, signal, side }), queue); world.events.emit('order', { combatant: c, order: id, phase: 'given', target, place: post }); }
    if (d.needs === 'foe' && d.tactic && !queue && !signal) for (const f of imagineAll(this, plan.who.map((o) => [o.c, d.tactic!(o.c, assignment(d, { target, side: o.side }))] as const))) this.brainOf(f.who).keepTo(world, f);
    this.shout(plan.who[0]!.c, 'roger'); return { who: plan.who.map((o) => o.c), reason: null };
  }
  /** These stay where they are, until told otherwise. */
  stay(who: readonly Combatant[] = this.companions): void { for (const c of who) if (c.alive && this.companions.includes(c)) { const { orders: o } = this.brainOf(c); o.queue.length = 0; o.stay({ ...c.position, yaw: c.yaw, cover: c.cover && c.cover.out < 0.5 ? { position: { ...c.cover.position }, yaw: c.cover.yaw, low: c.cover.low, height: c.cover.height } : null }); this.brainOf(c).regard(); this.world.events.emit('order', { combatant: c, order: 'stay', phase: 'given', target: null, place: c.position }); } }
  /** When these may attack. */
  setFire(who: readonly Combatant[], fire: Fire): void { for (const c of who) if (this.companions.includes(c)) { this.brainOf(c).orders.fire = fire; this.brainOf(c).regard(); } }
  /** Forgets their orders: they come back and decide for themselves. */
  recall(who: readonly Combatant[] = this.companions): void { for (const c of who) if (this.companions.includes(c)) { const b = this.brainOf(c); if (b.orders.any) this.world.events.emit('order', { combatant: c, order: null, phase: 'given', target: null, place: null }); b.orders.clear(); } }
  /** Someone waits for the sign. */
  get poised(): boolean { return this.companions.some((c) => c.alive && this.brainOf(c).orders.waiting); }
  /** The sign: everyone who waited for it begins. */
  go(): boolean { let any = false; for (const c of this.companions) if (c.alive && this.brainOf(c).orders.release()) any = true; if (any) this.world.events.emit('tactic', { leader: this.leader, tactic: 'go', target: null, place: this.tactic?.place ?? null, range: this.tactic?.definition.range ?? 0 }); return any; }
  /** Middle of the foes that know of the group, or null. */
  danger(): Vec3 | null { return this.front(); }
  /** Asks a companion to use its ability on the target of the leader, or on its own. Says why when it cannot. */
  order(index: number): boolean {
    const c = this.companions[index], a = c?.ability; if (!c || !a) return false; const { world, leader } = this, deny = (reason: 'cooldown' | 'target' | 'ability'): boolean => { world.events.emit('denied', { combatant: c, reason }); return false; };
    if (!c.alive) return deny('ability'); if (c.cooldowns.has(ABILITY)) return deny('cooldown'); let target: Combatant | null = null;
    if (a.aim === 'enemy' || a.near !== undefined) { target = leader.alive ? leader.lock ?? world.pickTarget(leader, leader.intent.aimYaw, 18, 0.5) : null; target ??= c.lock ?? world.enemiesOf(c).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, c.position) < 18).sort((x, y) => flatDistance(x.position, c.position) - flatDistance(y.position, c.position))[0] ?? null; if (!target) return deny('target'); }
    this.brainOf(c).order = { ability: a, target, until: world.time + COMPANION_RULES.orderTime }; return true;
  }
  setAbility(c: Combatant, id: string): void { c.ability = abilities.get(id); }
  setPosture(who: number | Combatant, id: string): void { const c = typeof who === 'number' ? this.companions[who] : who; if (c) this.brainOf(c).setPosture(id); }
  /** What a companion does by itself: the first rule that happens and can be done, wins. Works for the leader too, while someone else is played. */
  setRules(who: number | Combatant, rules: readonly Rule[]): void { const c = typeof who === 'number' ? this.companions[who] : who; if (c) this.brainOf(c).rules = cleanRules(rules); }
  brainOf(c: Combatant): CompanionBrain { return this.brains.get(c)!; }
  dispose(): void { this.union.dispose(); for (const f of this.undo) f(); }
}
