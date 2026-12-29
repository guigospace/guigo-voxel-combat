import { BEHAVIOURS } from '../ai/behaviours.js';
import { DEFAULT_STYLE, type BrainStyle } from '../ai/brain.js';
import { GunnerBrain } from '../ai/gunner.js';
import { AttackPicker } from '../ai/picker.js';
import { hiveOf } from '../ai/hive.js';
import { goTo, steer } from '../ai/steering.js';
import { ABILITY, type AbilityDefinition } from '../core/ability.js';
import { heightOf, RIDE_RULES, seated } from '../core/mount.js';
import type { Combatant } from '../core/combatant.js';
import { angleDelta, flatDistance, forward, yawTo, type Vec3 } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import { hideaway, inTheWay, offLine, SQUAD_RULES, threatsAt } from './gunfight.js';
import { ORDER_RULES, OrderBook, type Post } from './orders.js';
import type { Party } from './party.js';
import { postures, type PostureDefinition, type RoleDefinition } from './roles.js';
import type { ActiveTactic } from './tactics.js';
import type { Doing, Foreseen } from './forecast.js';
import { conditions, responses, RULE_LIMITS, type Rule } from './rules.js';

/** Places around the leader, metres: to its side and behind, out of the way of the camera. */
export const PLACES = [[-2.1, -0.5], [2.1, -0.5], [-3.7, -1.3]] as const;
/** On horseback there has to be more room. */
export const RIDE_PLACES = [[-3.4, 0.6], [3.4, 0.6], [-6.6, -0.4]] as const;
type Arms = Pick<RoleDefinition, 'attacks' | 'brain' | 'style'>;
const gun = (attack: string, style: Partial<BrainStyle>): Arms => ({ attacks: [attack, 'kick_away'], brain: 'gunner', style }), BOW: Arms = { attacks: ['arrow_shot', 'arrow_fan', 'arrow_volley', 'kick_away', 'heavy_arrow'], brain: 'ranged' }, MAGIC: Arms = { attacks: ['hex_bolts', 'fireball', 'kick_away', 'heavy_hex'], brain: 'caster' };
/** How a companion fights with each weapon when it is not the one of its role. Add the ones of your game. */
export const ARMS: Record<string, Arms> = {
  sword1H: { attacks: ['blade_cut', 'blade_backhand', 'blade_overhead', 'heavy_cleave'], brain: 'melee' }, sword2H: { attacks: ['blade_cut', 'blade_backhand', 'blade_combo', 'blade_overhead', 'heavy_cleave'], brain: 'melee' },
  axe2H: { attacks: ['blade_overhead', 'blade_whirl', 'heavy_crush'], brain: 'melee' }, spear: { attacks: ['pike_thrust', 'pike_dash', 'blade_whirl', 'heavy_pierce', 'pike_brace'], brain: 'melee' }, dagger: { attacks: ['stab_flurry', 'blade_backhand', 'heavy_frenzy'], brain: 'skirmisher' },
  shield: { attacks: ['shield_bash', 'kick_away'], brain: 'melee' }, bow: BOW, crossbow: BOW, staff: MAGIC, wand: MAGIC,
  pistol: gun('squad_pistol', { distance: [8, 14] }), smg: gun('squad_auto', { distance: [6, 11], flank: 1 }), rifle: gun('squad_burst', { distance: [8, 14] }), minigun: gun('squad_hose', { distance: [9, 17], suppress: 1, stay: 10 }),
  rocketLauncher: gun('squad_rocket', { distance: [9, 17], suppress: 1 }), shotgun: gun('squad_shells', { distance: [4, 8], flank: 1, stay: 4 }), sniper: gun('squad_snipe', { distance: [14, 24], stay: 12, suppress: 0 }),
};
/** Fire and movement: what changes in who stays shooting, and in who advances. */
const PIN: Partial<BrainStyle> = { suppress: 1, stay: 30, flank: 0.3 }, ADVANCE: Partial<BrainStyle> = { stay: 2.5, flank: 1.2 };
/** Metres: runs to catch up, gives up walking and appears near the leader. */
export const COMPANION_RULES = { hurry: 6, lost: 30, orderTime: 5, /** On horseback; how far it goes to fetch its mount; and seconds it stays on foot after getting down to do something. */ lostRiding: 45, fetch: 35, afoot: 1.5 };

/** Fights beside a leader. With a firearm, from cover to cover around it; with anything else, like the others. Follows, chooses whom to fight by its role, lifts the fallen and obeys orders. */
export class CompanionBrain extends GunnerBrain {
  posture: PostureDefinition = postures.get('balanced');
  /** "If… then…", the first ones first. Set them with `party.setRules`. */
  rules: readonly Rule[] = [];
  /** Posture that a rule asked for, while it lasts. */
  stance: PostureDefinition | null = null;
  /** Told to use its ability: gets near enough and does it. */
  order: { ability: AbilityDefinition; target: Combatant | null; until: number } | null = null;
  /** What the player told this one to do, apart from the others. */
  readonly orders: OrderBook;
  /** Whose head this is, once it has thought. */
  body: Combatant | null = null;
  /** What it obeys: its own orders, or the ones of the group. */
  get tactic(): ActiveTactic | null { return this.imagined ?? this.orders.tactic ?? this.party.tactic; }
  /** Going to lift this one. */
  rescue: Combatant | null = null;
  private usual: BrainStyle;
  constructor(readonly party: Party, readonly role: RoleDefinition) {
    super(role.attacks, { ...DEFAULT_STYLE, ...BEHAVIOURS[role.brain], ...role.style, wander: 0 }); this.usual = { ...this.style }; this.orders = new OrderBook(this, party);
  }
  /** Fights with what is in the hands, that may not be the weapon of its role. */
  arm(): void { this.armed = null; }
  /** Has a firearm in the hands, and the feet on the ground: on horseback nobody hides. */
  private armedGun = false; private get gunning(): boolean { return this.armedGun && !this.riding; }
  private riding = false;
  protected override get covers(): boolean { return this.gunning; }
  private armed: string | null = null;
  private suit(self: Combatant): void {
    const id = self.weapon?.id ?? ''; if (id === this.armed) return; const own = id === this.role.weapon, a = own ? this.role : ARMS[id] ?? (self.gun ? ARMS['rifle']! : self.weapon?.ranged ? ARMS['bow']! : ARMS['sword2H']!); this.armed = id; this.armedGun = self.gun !== null;
    this.plan = null; this.picker = new AttackPicker(a.attacks); this.usual = { ...DEFAULT_STYLE, ...BEHAVIOURS[a.brain], ...a.style, wander: 0 }; this.setPosture(this.posture.id);
  }
  /** The player leaves this body to it, or takes it. */
  settle(world: CombatWorld, self: Combatant): void { this.orders.clear(); this.tucked = false; this.order = null; this.rescue = null; this.target = null; this.preferred = null; this.fleeing = 0; this.tossing = this.haven = null; this.setStance(null); if (this.spot) this.abandon(world, self); this.settled = false; this.dropPlan(world, self); hiveOf(world).release(self); }
  override think(world: CombatWorld, self: Combatant, dt: number): void {
    this.body = self; this.suit(self); if (this.target || this.orders.current || !this.orders.post) this.tucked = false;
    if (this.riding !== (self.mount !== null)) { if (this.spot) this.abandon(world, self); this.dropPlan(world, self); this.riding = self.mount !== null; this.adopt(); this.settled = false; }
    // out of the cover the player left it in
    if (self.cover && !self.buffered && !this.tucked && (!this.gunning || this.stage !== 'hold')) self.press({ type: 'cover' });
    this.takeTurns(world);
    if (self.alive) { this.party.watch(); this.consult(world, self); }
    // any other order now would take the place of this one
    if (self.buffered?.command.type === 'swap') return;
    super.think(world, self, dt);
  }
  setPosture(id: string): void { this.posture = postures.get(id); this.adopt(); }
  private setStance(p: PostureDefinition | null): void { if (p === this.stance) return; this.stance = p; this.adopt(); }

  // ---- rules ----
  private consulted = 0; private preferred: { who: Combatant; until: number } | null = null; private fleeing = 0; private rested = 0;
  /** The first rule that happens and can be done, wins. Postures are apart: the first one that happens counts, whatever the others do. */
  private consult(world: CombatWorld, self: Combatant): void {
    if (world.time < this.consulted) return; this.consulted = world.time + RULE_LIMITS.every; let stance: PostureDefinition | null = null, done = this.tactic?.definition.ambush === true || this.orders.current !== null || this.orders.fire === 'hold';
    const c = { world, self, party: this.party, brain: this };
    for (const rule of this.rules) {
      const then = responses.get(rule.then); if (then.stance ? stance : done) continue; const found = conditions.get(rule.when).find(c); if (!found) continue;
      if (then.stance) stance = postures.get(then.stance); else if (then.act?.(c, found === true ? null : found)) done = true;
    }
    this.setStance(stance);
  }
  /** Its ability on this one, or on whom it is fighting. False when it cannot now. */
  use(world: CombatWorld, self: Combatant, who: Combatant | null): boolean {
    const a = self.ability; if (this.order) return true; if (!a || self.cooldowns.has(ABILITY) || self.helping) return false; let target: Combatant | null = null;
    if (a.aim === 'enemy' || a.near !== undefined) { target = who && who.team !== self.team ? who : this.target; if (!target?.alive || flatDistance(target.position, self.position) > RULE_LIMITS.sight) return false; }
    else if (who && who.team === self.team && a.range > 0 && flatDistance(who.position, self.position) > a.range) return false;
    this.order = { ability: a, target, until: world.time + COMPANION_RULES.orderTime }; return true;
  }
  /** Fights this one for a moment; asked again, goes on. */
  prefer(world: CombatWorld, who: Combatant): boolean { this.preferred = { who, until: world.time + RULE_LIMITS.every * 3 }; return true; }
  /** Leaves the fight for a moment. */
  fallBack(world: CombatWorld): boolean { if (world.time < this.fleeing) return true; if (world.time < this.rested) return false; this.fleeing = world.time + RULE_LIMITS.flee; this.rested = this.fleeing + RULE_LIMITS.rest; return true; }
  private flee(world: CombatWorld, self: Combatant): boolean {
    if (world.time >= this.fleeing || this.orders.post || this.orders.current) return false; const near = world.enemiesOf(self).filter((o) => flatDistance(o.position, self.position) < 7).sort((a, b) => flatDistance(a.position, self.position) - flatDistance(b.position, self.position))[0];
    if (!near) return false; self.intent.sprint = true; if (flatDistance(self.position, this.anchor.position) > 11) goTo(world, self, this.post(), 1, 0.4); else steer(world, self, yawTo(near.position, self.position), 1); return true;
  }
  /** Those who fight from afar. */
  private get shoots(): boolean { return this.armedGun || this.usual.distance[0] >= 6; }
  protected override pause(world: CombatWorld, self: Combatant): number { return super.pause(world, self) * (this.tactic?.definition.suppress && this.shoots ? 0.6 : 1); }

  private adopt(): void {
    const p = this.stance ?? this.posture, u = { ...this.usual, ...(this.turn && this.gunning ? this.turn === 'pin' ? PIN : { ...ADVANCE, distance: [Math.max(3, this.usual.distance[0] - 3), Math.max(6, this.usual.distance[1] - 5)] as [number, number] } : {}) }, chance = (v: number): number => Math.min(0.85, Math.max(0, v + (v > 0 ? p.defend : 0)));
    Object.assign(this.style, u, p.style, { pause: u.pause * p.pause * (this.turn === 'pin' && this.gunning ? 0.45 : 1), parry: chance(u.parry), block: chance(u.block), dodge: chance(u.dodge) });
  }
  /** A new tactic: thinks again whom to fight. */
  regard(): void { this.target = null; this.settled = false; }
  /** The point the group stays around, and where it looks. */
  private get anchor(): { position: Vec3; yaw: number } { const { leader } = this.party, { tactic } = this; return tactic?.place ? { position: tactic.place, yaw: tactic.place.yaw } : leader; }
  /** Nobody of the group is forgotten: what one knows, all know. */
  private engaged(o: Combatant): boolean { return this.party.all.some((c) => c.alive && (o.lock === c || (o.brain !== null && o.notices(c)))); }

  protected override chooseTarget(world: CombatWorld, self: Combatant): Combatant | null {
    const think = this.imagined !== null, duo = think ? null : this.party.union.running; if (duo?.partner === self && duo.target.alive) return duo.target;
    const order = think ? null : this.order; if (order?.target?.alive) return order.target;
    const fire = think ? 'free' : this.orders.fire, now = think ? null : this.orders.current, asked = now?.tactic?.definition.focus === true; if (this.tactic?.definition.quiet || (now?.definition.id === 'advance' && now.notes.walking)) return null;
    if (!asked && (fire === 'hold' || (fire === 'return' && !this.provoked(world, self)))) return null;
    if (this.tactic?.definition.ambush) return null; const { leader, all } = this.party, { tactic } = this, p = this.stance ?? this.posture, t = this.role.taste ?? {}, d = tactic?.definition, centre = tactic?.place ? { position: tactic.place } : leader.alive ? leader : self, range = this.gunning ? Math.max(18, (d?.range ?? p.range) * (d?.range ? 1 : 1.7)) : d?.range ?? p.range, watch = d?.sectors ? this.sector() : null;
    if (d?.focus && tactic!.target?.alive && tactic!.target.stat('visibility') > 0 && self.stat('sight') > 0) { self.awareness.set(tactic!.target.id, 1); return tactic!.target; }
    const own = this.preferred; if (own && own.until > world.time && own.who.alive && own.who.stat('visibility') > 0 && self.stat('sight') > 0 && (!d?.around || flatDistance(own.who.position, centre.position) <= range)) { self.awareness.set(own.who.id, 1); return own.who; }
    let best: Combatant | null = null, score = Infinity;
    if (self.stat('sight') <= 0) return null;
    for (const o of world.enemiesOf(self)) {
      const away = flatDistance(o.position, centre.position), after = o.lock !== null && all.includes(o.lock);
      if (o.stat('visibility') <= 0 || away > range + (o === this.target ? 3 : 0) || !this.engaged(o) || (!after && (d ? d.suppress && !this.shoots : p.onlyThreats))) continue;
      const crowd = all.filter((c) => c !== self && (d?.spread || c !== leader) && c.alive && (this.aims?.has(c) ? this.aims.get(c) : c.lock) === o).length;
      const s = flatDistance(self.position, o.position) - (o === this.target ? 2.5 : 0) - (leader.lock === o ? t.leader ?? 0 : 0) - (after && o.lock !== self ? t.loose ?? 0 : 0) - (o.lock === self ? t.mine ?? 1 : 0)
        - (o.state === 'broken' ? t.broken ?? 1 : 0) - (1 - o.health / o.stat('maxHealth')) * (t.weak ?? 0) - away * (t.far ?? 0) + crowd * (d?.spread ? 40 : t.crowd ?? 2)
        // in a line, each one looks to its own side
        + (watch === null ? 0 : Math.abs(angleDelta(watch, yawTo(this.anchor.position, o.position))) * 9)
        // who has its eyes on someone else shows its back; who is after the leader has to be held
        - (d?.flank && o.lock !== self && o.lock ? 6 : 0) - (d?.suppress && o.lock === leader ? 8 : 0) - (tactic?.ward && o.lock === tactic.ward ? 12 : 0);
      if (s < score) { score = s; best = o; }
    }
    if (best) self.awareness.set(best.id, 1);
    return best;
  }
  /** Someone attacked it a moment ago, or is doing it now. */
  private provoked(world: CombatWorld, self: Combatant): boolean { return self.sinceHurt < ORDER_RULES.answer || self.pressure > 0.1 || world.enemiesOf(self).some((o) => o.lock === self && o.state === 'attack' && flatDistance(o.position, self.position) < 4); }
  /** The assassin wants the opposite of the others: not to be seen. */
  protected override badPlace(world: CombatWorld, self: Combatant, target: Combatant, yaw: number): number {
    const flank = this.tactic?.definition.flank && !this.shoots && target.lock !== self; if (!(this.role.behind || flank) || target.state === 'broken' || target.state === 'stun') return 0;
    return Math.abs(angleDelta(target.yaw, yaw)) > 1 && world.time < (this.plan?.giveUp ?? 0) - 0.5 ? -1 : 0;
  }

  protected override duty(world: CombatWorld, self: Combatant): boolean {
    if (this.leaveDanger(world, self) || this.flee(world, self)) { this.breakCover(world, self); return true; }
    if (this.obey(world, self)) return true;
    if (this.tossing) { if (self.mount && this.target) this.coursing = true; return this.throwIt(world, self); }
    if (this.saddle(world, self)) return true;
    if (this.orders.step(world, self)) return true;
    if (this.lift(world, self)) { this.breakCover(world, self); return true; }
    if (this.treat(world, self)) return true;
    if (this.gunning) this.rearm(self);
    if (this.comeBack(world, self)) { this.breakCover(world, self); return true; }
    return false;
  }
  /** On its feet: what it does now is somewhere else. */
  private breakCover(world: CombatWorld, self: Combatant): void { if (this.spot) this.abandon(world, self); else if (self.cover && !self.buffered) self.press({ type: 'cover' }); }

  // ---- on horseback ----
  private afoot = 0; private whistled = 0; private fetching = 0;
  /** Would ride now, by order or because the leader rides. */
  private get rides(): boolean { return (this.orders.saddle ?? this.party.riding) && !this.tactic?.definition.ambush; }
  /** Gets down to do something, and does not climb again at once. */
  private getDown(world: CombatWorld, self: Combatant): void { this.afoot = world.time + COMPANION_RULES.afoot; self.intent.sprint = false; self.intent.x = self.intent.z = 0; this.landing = world.time + 0.5; if (!self.mount?.ride?.aloft && (self.mount?.ride?.speed ?? 0) < 3.5 && !self.buffered) self.press({ type: 'mount' }); }
  /** Climbs or gets down when it has to. True while it takes care of that. */
  private saddle(world: CombatWorld, self: Combatant): boolean {
    const { post, current } = this.orders, hide = this.armedGun ? post?.cover ?? current?.at?.cover ?? null : null, wall = hide !== null && flatDistance(self.position, hide.position) < 12;
    if (self.mount) { if (this.rides && !(wall && flatDistance(self.position, hide.position) < 3.5)) return false; this.getDown(world, self); return true; }
    const s = self.steed; if (!this.rides || wall || !s?.alive || s.rider || world.time < this.afoot || this.rescue || self.helping || self.dragging || self.tending || this.order) { this.fetching = 0; return false; }
    const d = flatDistance(self.position, s.position); if (d > COMPANION_RULES.fetch) return false;
    // cannot get to it: goes on without
    if (!this.fetching) this.fetching = world.time; else if (world.time - this.fetching > 9) { this.fetching = 0; this.afoot = world.time + 8; return false; }
    this.breakCover(world, self); if (d < RIDE_RULES.reach * 0.9) { if (!self.buffered) self.press({ type: 'mount' }); return true; }
    if (d > 4 && !s.ride!.called && world.time > this.whistled && !self.buffered) { this.whistled = world.time + 5; self.press({ type: 'mount' }); }
    self.intent.sprint = d > 3.5; goTo(world, self, s.position, 1, RIDE_RULES.reach * 0.8); return true;
  }
  /** As high as the leader. */
  protected override cruise(world: CombatWorld, _self: Combatant): number { const l = this.party.leader; return l.mount?.ride?.aloft ? Math.max(2.5, heightOf(world, l) + 0.4) : 0; }
  /** Beside the leader, at its pace. */
  private rideAlong(world: CombatWorld, self: Combatant): void {
    const { leader } = this.party, m = self.mount!, held = this.tactic?.ward ? null : this.tactic?.place ?? null, to = this.post(), off = flatDistance(self.position, to), i = self.intent, v = leader.velocity, pace = held ? 0 : Math.hypot(v.x, v.z);
    if (!held && flatDistance(self.position, leader.position) > COMPANION_RULES.lostRiding) { const [x, z] = world.arena.pushOut(to.x, to.z, m.radius, leader.position.y + 0.4, leader.position.y + self.height), y = world.arena.floor(x, z, leader.position.y + 1); if (Number.isFinite(y)) { Object.assign(m.position, { x, y, z }); m.yaw = leader.yaw; } return; }
    if (pace < 1) { if (off < (this.settled ? 4 : 2)) { this.settled = true; return; } this.settled = false; i.sprint = off > 12; goTo(world, self, to, 1, 1.7); return; }
    // moving: looks a little ahead of its place, and waits for it when it got in front
    const yaw = Math.atan2(v.x, v.z), ahead = (self.position.x - to.x) * Math.sin(yaw) + (self.position.z - to.z) * Math.cos(yaw), k = Math.max(2.5, pace * 0.8), spot = { x: to.x + Math.sin(yaw) * k, y: to.y, z: to.z + Math.cos(yaw) * k }, d = m.ride!.definition; this.settled = false;
    const wanted = pace - ahead * 0.8; i.sprint = wanted > d.trot + 0.4; steer(world, self, ahead > k * 0.8 ? yaw : yawTo(self.position, spot), wanted > d.walk + 0.6 ? 1 : 0.5);
  }

  // ---- with firearms ----
  /** In fire and movement: does it pin the foes now, or advance? */
  private turn: 'pin' | 'advance' | null = null;
  private get place(): number { return Math.max(0, this.party.companions.findIndex((c) => c.brain === this)); }
  private turnOf(world: CombatWorld): 'pin' | 'advance' | null { const t = this.tactic; return !this.gunning || !t ? null : t.definition.bound ? ((this.place + Math.floor((world.time - t.since) / SQUAD_RULES.bound)) % 2 === 0 ? 'advance' : 'pin') : t.definition.flush || t.definition.pin ? 'pin' : null; }
  private imagined: ActiveTactic | null = null; private aims: ReadonlyMap<Combatant, Combatant | null> | null = null;
  /** Where it is, or is going, to hide. */
  get hideout(): Vec3 | null { return this.gunning && this.target ? this.spot?.position ?? null : null; }
  /** @internal Goes where the player was shown that it would. */
  keepTo(world: CombatWorld, f: Foreseen): void { if (this.gunning && f.at.cover) this.head(world, f.who, f.at.cover); }
  /** @internal What it would do with this tactic. Nothing changes. */
  imagine(world: CombatWorld, self: Combatant, t: ActiveTactic, places: readonly Vec3[], aims: ReadonlyMap<Combatant, Combatant | null>, before: readonly Foreseen[]): Foreseen {
    const { turn, cold, target } = this, known = new Map(self.awareness); this.imagined = t; this.aims = aims; this.target = null; this.cold = 0; this.turn = this.turnOf(world); this.adopt();
    try {
      const d = t.definition, foe = this.chooseTarget(world, self), a = this.anchor, away = flatDistance(self.position, a.position), at = foe ? hiveOf(world).contact(foe)?.position ?? foe.position : null; let to: Post | null = null, does: Doing, sure = true;
      const stand = (): Post => {
        const p = this.post(), [x, z] = world.arena.pushOut(p.x, p.z, self.radius, p.y + 0.4, p.y + self.height), y = world.arena.floor(x, z, p.y + 1); to = { x, y: Number.isFinite(y) ? y : p.y, z, yaw: a.yaw, cover: null };
        // around someone, near is enough: stops on the way
        if (!t.place) { const near = d.leash && away > d.leash ? d.leash * 0.6 : 3.5, dist = flatDistance(self.position, to); for (let u = 0; u < dist; u += 0.25) { const k = u / dist, q = { x: self.position.x + (x - self.position.x) * k, y: self.position.y + (to.y - self.position.y) * k, z: self.position.z + (z - self.position.z) * k }, off = flatDistance(q, a.position); if (off < near && off > 1.1) return { ...q, yaw: a.yaw, cover: null }; } }
        return to;
      };
      if (at && this.gunning) {
        const s = this.choose(world, self, foe!, at, places); does = this.turn ?? (d.flank || d.pincer ? 'flank' : 'shoot');
        if (s) to = { ...s.position, yaw: s.yaw, cover: s }; else { sure = false; to = away > this.roam ? stand() : { ...self.position, yaw: self.yaw, cover: null }; }
      } else if (at && !d.around) {
        // hand to hand, or shooting from as far as it likes
        sure = false; const own = flatDistance(self.position, at), round = d.flank === true && !this.shoots && foe!.lock !== self; does = round ? 'flank' : d.suppress && this.shoots ? 'pin' : 'attack';
        const reach = this.shoots ? Math.min(Math.max(own, this.style.distance[0]), this.style.distance[1]) : foe!.radius + self.radius + 0.7; let yaw = round ? foe!.yaw + Math.PI : own > 0.3 ? yawTo(at, self.position) : self.yaw + Math.PI;
        const point = (): Vec3 => ({ x: at.x + Math.sin(yaw) * reach, y: at.y, z: at.z + Math.cos(yaw) * reach }); for (let n = 0; n < 5 && before.some((b) => flatDistance(b.at, point()) < 1); n++) yaw += (n % 2 ? -1 : 1) * (n + 1) * 0.75;
        const p = point(), [x, z] = world.arena.pushOut(p.x, p.z, self.radius, p.y + 0.4, p.y + self.height); to = { x, y: p.y, z, yaw: yaw + Math.PI, cover: null };
      } else { to = stand(); does = d.ambush ? 'hide' : d.sectors ? 'watch' : d.around === 'leader' ? 'near' : at && !d.around ? 'attack' : 'stay'; }
      const look = d.sectors ? this.sector() : foe && !d.ambush && flatDistance(foe.position, to) > 0.3 ? yawTo(to, at!) : to.yaw; if (d.sectors) does = 'watch'; return { who: self, at: to, look, target: foe, does, sure };
    } finally { this.imagined = this.aims = null; this.turn = turn; this.cold = cold; this.target = target; self.awareness.clear(); for (const [k, v] of known) self.awareness.set(k, v); this.adopt(); }
  }
  private takeTurns(world: CombatWorld): void {
    const next = this.turnOf(world);
    if (next !== this.turn) { this.turn = next; if (next === 'advance') this.restless = true; this.adopt(); }
  }
  protected override get patience(): number { return this.orders.post && !this.orders.current ? Infinity : 5; }
  /** Goes further for a foe that nobody can hit from here. */
  private get roam(): number { return this.ground + (this.tactic?.definition.around ? 0 : Math.min(14, Math.max(0, this.cold - 5) * 1.5)); }
  private get ground(): number { const d = this.tactic?.definition; return this.turn === 'pin' && d?.bound ? 14 : d?.leash ?? d?.roam ?? (this.stance ?? this.posture).roam ?? (this.stance ?? this.posture).range; }
  /** Direction it watches in a line. */
  private sector(): number { const n = this.party.companions.length; return this.anchor.yaw + (this.place - (n - 1) / 2) * 1.2; }
  protected override around(): Vec3 { return this.anchor.position; }
  protected override get furthest(): number { return 40; }
  protected override get waits(): boolean { return this.party.waiting && !this.orders.tactic; }
  protected override masked(_world: CombatWorld, self: Combatant, target: Combatant): boolean { return inTheWay(self, target, this.party.all); }
  protected override astray(self: Combatant): boolean { return flatDistance(self.position, this.anchor.position) > this.roam + 3; }
  /** Near enough to the leader, out of its line of fire, and where the tactic asks for. */
  protected override judge(_world: CombatWorld, self: Combatant, at: Vec3, known: Vec3): number | null {
    const { leader } = this.party, { tactic } = this, d = tactic?.definition, away = flatDistance(at, this.anchor.position); if (away > this.roam) return null;
    let cost = away * 0.08; if (leader !== self && leader.alive && flatDistance(at, leader.position) < flatDistance(leader.position, known) && offLine(at, leader.position, known) < 1.3) cost += 7;
    if (this.turn === 'advance') cost += flatDistance(at, known) * 0.5;
    if (d?.pincer) cost += Math.abs(angleDelta(yawTo(known, leader.position) + (tactic!.side ?? (this.place % 2 ? -1 : 1)) * 1.25, yawTo(known, at))) * 6;
    return cost;
  }
  protected override moved(_world: CombatWorld, self: Combatant, to: Vec3, known: Vec3): void {
    const a = angleDelta(yawTo(known, this.party.leader.position), yawTo(known, to)); if (flatDistance(self.position, to) < 4) return;
    this.party.shout(self, Math.abs(a) > 0.6 ? (a < 0 ? 'flank_left' : 'flank_right') : 'moving');
  }
  private tossing: { at: Vec3; smoke: boolean; until: number } | null = null; /** @internal World time when it may throw again. */ tossed = 0;
  /** Throws a grenade, or smoke, to a place. False when it cannot now. */
  toss(world: CombatWorld, self: Combatant, at: Vec3, smoke = false): boolean {
    const d = flatDistance(self.position, at); if (this.tossing) return true;
    if (world.time < this.tossed || (smoke ? self.smokes : self.grenades) <= 0 || d < 3.5 || d > 20 || self.helping || self.dragging || self.tending) return false;
    this.tossing = { at: { ...at }, smoke, until: world.time + 3 }; this.party.shout(self, smoke ? 'smoke' : 'grenade'); return true;
  }
  private throwIt(world: CombatWorld, self: Combatant): boolean {
    const t = this.tossing!, i = self.intent; if (world.time > t.until) { this.tossing = null; this.tossed = world.time + 2; return false; }
    if (self.throwing?.phase === 'throw') { this.tossing = null; this.tossed = world.time + SQUAD_RULES.tossRest; return true; }
    i.throw = true; i.smoke = t.smoke; i.throwAt = t.at; i.aimYaw = yawTo(self.position, t.at); if (self.throwing && self.throwing.time > 0.35) self.press({ type: 'throw' }); return true;
  }
  /** Goes to another cover when it can. False when it is already on its way, or nowhere. */
  relocate(): boolean { if (!this.gunning || this.stage !== 'hold') return false; this.restless = true; return true; }
  private swapped = 0;
  /** Takes another weapon with rounds. */
  swap(world: CombatWorld, self: Combatant, keep = false): boolean {
    if (self.swapTime > 0 || self.state !== 'free' || (!keep && world.time < this.swapped)) return false; const to = self.loadout.findIndex((l, n) => n !== self.slot && l.weapon && (!l.weapon.gun || self.gunOf(l.weapon).ammo > 0)); if (to < 0) return false;
    if (self.gun && self.gun.reload >= 0) self.gun.reload = -1; this.swapped = world.time + 4; this.lent = !keep; self.press({ type: 'swap', slot: to }); return true;
  }
  private lent = false;
  /** Back to the weapon it fights best with, when nobody looks. */
  private rearm(self: Combatant): void {
    if (!this.lent || (this.target && !this.sheltered(self))) return; const own = self.loadout.findIndex((l) => l.weapon?.id === this.role.weapon);
    if (own < 0 || own === self.slot) { this.lent = false; return; } if (this.party.world.time > this.swapped - 1 && !self.buffered && !this.plan) self.press({ type: 'swap', slot: own });
  }
  /** Bandages: itself when out of sight, and the others when it is its job. */
  private treat(world: CombatWorld, self: Combatant): boolean {
    if (self.tending) return true; if (self.bandages <= 0 || (self.mount && this.target) || self.offBalance > 0 || self.dragging || world.fallenNear(self)) return false;
    const share = (c: Combatant): number => c.health / c.stat('maxHealth'), limit = this.target ? SQUAD_RULES.bandage : SQUAD_RULES.calmBandage;
    const safe = (c: Combatant): boolean => !this.target || ((c === self ? this.sheltered(self) : c.cover !== null && c.cover.out < 0.5) || !threatsAt(world, self, c.position).length) && !world.enemiesOf(self).some((o) => flatDistance(o.position, c.position) < 5);
    if (share(self) < limit && safe(self)) { if (self.mount) { this.getDown(world, self); return true; } if (!self.buffered) self.press({ type: 'aid' }); this.party.shout(self, 'bandage'); return true; }
    if (!this.role.nurse || this.orders.current || this.orders.post) return false;
    const who = this.party.all.filter((c) => c !== self && c.alive && !c.tending && share(c) < limit && flatDistance(c.position, self.position) < 16 && !this.party.companions.some((o) => o.tending?.target === c) && safe(c)).sort((a, b) => share(a) - share(b))[0]; if (!who) return false;
    if (self.mount && flatDistance(who.position, self.position) < 3.5) { this.getDown(world, self); return true; }
    if (flatDistance(who.position, self.position) < 1.5) { if (!self.buffered) self.press({ type: 'aid' }); this.party.shout(self, 'bandage'); return true; }
    this.breakCover(world, self); this.walkTo(world, self, who.position, 1.4); return true;
  }
  /** Round what is in the way. True when there. */
  private walkTo(world: CombatWorld, self: Combatant, to: Vec3, stop: number): boolean {
    const d = flatDistance(self.position, to); if (!this.gunning || d < 2.5 || world.arena.clear(self.center, { ...to, y: to.y + 0.9 })) { if (goTo(world, self, to, 1, stop)) return true; self.intent.sprint = d > 3; return false; }
    super.approach(world, self, to); self.intent.sprint = true; return false;
  }
  /** @internal Goes to a place, round walls, whatever it fights with. True when there. */
  march(world: CombatWorld, self: Combatant, to: Vec3, stop: number): boolean {
    const d = flatDistance(self.position, to); if (d <= (self.mount ? Math.max(stop, 2) : stop)) return true; this.breakCover(world, self);
    if (d < 1.3) goTo(world, self, to, 1, stop); else super.approach(world, self, to); self.intent.sprint = d > 2.2; return false;
  }
  /** Who keeps a place does not leave it to look for a foe. */
  protected override approach(world: CombatWorld, self: Combatant, to: Vec3): void { if (this.orders.post && !this.orders.current && flatDistance(self.position, this.orders.post) > 1.5) return; super.approach(world, self, to); }
  /** Out of the areas that are about to hurt. */
  private leaveDanger(world: CombatWorld, self: Combatant): boolean {
    const z = world.zones.find((o) => o.owner.team !== self.team && !o.definition.band && !o.definition.smoke && !o.definition.trigger && flatDistance(o.position, self.position) < o.definition.radius + self.radius + 0.3); if (!z) return false;
    self.intent.sprint = true; steer(world, self, flatDistance(z.position, self.position) < 0.1 ? self.yaw : yawTo(z.position, self.position), 1); return true;
  }
  /** With the group told to stay together: not far from there. */
  private comeBack(world: CombatWorld, self: Combatant): boolean {
    const d = this.tactic?.definition, leash = d?.around && d.leash ? d.leash : this.gunning && this.party.leader.alive ? this.roam + 4 : 0; if (!leash) { this.coming = false; return false; } const away = flatDistance(self.position, this.anchor.position);
    if (away > leash) this.coming = true; else if (away < leash * 0.6) this.coming = false; if (!this.coming) return false;
    if (this.gunning) this.walkTo(world, self, this.post(), 0.4); else { self.intent.sprint = true; goTo(world, self, this.post(), 1, 0.4); } return true;
  }
  private coming = false;
  private obey(world: CombatWorld, self: Combatant): boolean {
    const o = this.order; if (!o) return false;
    // done, too late or without a target
    if (self.cooldowns.has(ABILITY) || world.time > o.until || (o.target && !o.target.alive)) { this.order = null; return false; }
    const line = (t: Combatant): boolean => o.ability.attack.arc === true || world.arena.clear(self.center, t.center) || (self.gun !== null && world.exposed({ ...self.position, y: self.position.y + self.height * 0.78 }, t) !== null);
    if (o.target && (flatDistance(self.position, o.target.position) - o.target.radius > (o.ability.aim === 'enemy' ? o.ability.range * 0.85 : o.ability.near ?? 99) || !line(o.target))) { this.breakCover(world, self); if (this.gunning) { this.walkTo(world, self, o.target.position, 1.5); return true; } self.intent.sprint = true; steer(world, self, yawTo(self.position, o.target.position), 1); return true; }
    // some need a leap off the saddle: climbs again after it
    if (self.mount && !seated(o.ability.attack)) this.afoot = world.time + o.ability.attack.windup + o.ability.attack.active + COMPANION_RULES.afoot; self.press({ type: 'ability' }); return true;
  }
  /** @internal Lifts this one, and nobody else goes. */
  fetch(world: CombatWorld, self: Combatant, who: Combatant): void {
    if (this.rescue !== who) { for (const c of this.party.companions) { const b = c.brain; if (b instanceof CompanionBrain && b.rescue === who) b.rescue = null; } this.rescue = who; this.hauled = this.screened = false; this.party.shout(self, 'rescue'); } this.breakCover(world, self); this.lift(world, self);
  }
  private lift(world: CombatWorld, self: Combatant): boolean {
    if (self.helping) return true; if (self.dragging) return this.haul(world, self);
    const { all } = this.party; let r = this.rescue; if (r && !r.fallen) r = this.rescue = null;
    if (!r) {
      // the nearest one that is free goes, and healers go first
      const cost = (c: Combatant, to: Combatant): number => flatDistance(c.position, to.position) - (c.role === 'healer' || c.role === 'medic' ? 6 : 0) + (c.brain instanceof CompanionBrain && c.brain.orders.any ? (c.brain.orders.current ? 60 : 12) : 0);
      for (const f of all) { if (!f.fallen || all.some((c) => c.alive && (c.helping?.target === f || (c.brain as CompanionBrain | null)?.rescue === f))) continue; const free = all.filter((c) => c.alive && c.brain instanceof CompanionBrain && !c.brain.rescue).sort((a, b) => cost(a, f) - cost(b, f)); if (free[0] === self) { this.rescue = r = f; this.hauled = this.screened = false; this.party.shout(self, 'rescue'); break; } }
    }
    if (!r) return false; if (self.mount && flatDistance(self.position, r.position) < 3.5) { this.getDown(world, self); return true; }
    const d = flatDistance(self.position, r.position), shots = this.hauled && this.screened ? [] : threatsAt(world, self, r.position);
    // under fire: smoke first, then out of sight, and only then on its feet
    if (shots.length && !this.screened && self.smokes > 0 && d > 3.5) { const a = yawTo(r.position, shots[0]!.position); if (this.toss(world, self, { x: r.position.x + Math.sin(a) * 1.4, y: r.position.y, z: r.position.z + Math.cos(a) * 1.4 }, true)) { this.screened = true; return this.throwIt(world, self); } }
    if (!this.walkTo(world, self, r.position, 1.3) || self.buffered) return true;
    if (shots.length && !this.hauled) { this.hauled = true; const to = hideaway(world, self, r.position, shots); if (to && flatDistance(to, r.position) > 1.2) { this.haven = to; this.hauling = world.time + SQUAD_RULES.haulTime; self.press({ type: 'aid' }); return true; } }
    self.press({ type: 'revive' }); return true;
  }
  private haven: Vec3 | null = null; private hauling = 0; private hauled = false; private screened = false;
  private haul(world: CombatWorld, self: Combatant): boolean {
    if (!this.haven || world.time > this.hauling || goTo(world, self, this.haven, 1, 0.6)) { if (!self.buffered) self.press({ type: 'revive' }); this.haven = null; } return true;
  }

  // ---- out of the fight ----
  private post(): Vec3 { const { position: p, yaw } = this.anchor; if (this.tactic?.exact) return p; const [side, ahead] = (this.riding && !this.tactic?.place ? RIDE_PLACES : PLACES)[this.place % PLACES.length]!, [x, z] = forward(yaw); return { x: p.x - z * side + x * ahead, y: p.y, z: p.z + x * side + z * ahead }; }
  protected override search(world: CombatWorld, self: Combatant, dt: number): void { this.mode = 'idle'; this.idle(world, self, dt); }
  protected override idle(world: CombatWorld, self: Combatant, _dt: number): void {
    const { leader } = this.party, held = this.tactic?.ward ? null : this.tactic?.place ?? null, d = flatDistance(self.position, this.anchor.position), to = this.post(); this.mode = 'idle'; hiveOf(world).release(self);
    if (!leader.alive) return; if (self.gun && self.gun.reload < 0 && self.gun.ammo < self.weapon!.gun!.magazine * 0.7) self.press({ type: 'reload' }); if (this.lent) this.rearm(self);
    if (self.mount) { this.rideAlong(world, self); return; }
    if (d > COMPANION_RULES.lost && !held) { const s = self.steed; if (s?.alive && !s.rider && flatDistance(s.position, leader.position) > COMPANION_RULES.fetch) { const [hx, hz] = world.arena.pushOut(to.x - Math.sin(leader.yaw) * 2, to.z - Math.cos(leader.yaw) * 2, s.radius, leader.position.y + 0.4, leader.position.y + s.height), hy = world.arena.floor(hx, hz, leader.position.y + 1); if (Number.isFinite(hy)) Object.assign(s.position, { x: hx, y: hy, z: hz }); } const [x, z] = world.arena.pushOut(to.x, to.z, self.radius, leader.position.y + 0.4, leader.position.y + self.height); self.position.x = x; self.position.z = z; self.position.y = world.arena.floor(x, z, leader.position.y + 1); return; }
    const own = this.orders.post, wall = own?.cover ?? null; if (own && wall && this.gunning && flatDistance(self.position, own) < 0.6) { this.tucked = true; if (!self.cover && !self.buffered) self.press({ type: 'cover' }); return; } if (own && wall?.low) self.intent.crouch = flatDistance(self.position, own) < 1;
    // does not chase its place for every small step or turn of the leader
    const off = flatDistance(self.position, to), walking = !held && Math.hypot(leader.velocity.x, leader.velocity.z) > 0.6; self.intent.crouch = (leader.crouching && !leader.helping) || (this.tactic?.definition.ambush === true && off < 1.6);
    if (off < 0.6 || (!walking && !held && d < 3.6 && d > 1.1)) { this.settled = true; return; }
    if (this.settled && off < 1.6) return; this.settled = false;
    self.intent.sprint = !self.intent.crouch && (d > COMPANION_RULES.hurry || (!held && leader.sprinting)); goTo(world, self, to, Math.min(1, 0.45 + off * 0.25), 0.4);
  }
  private settled = true;
  /** Hidden at the place it was told to keep, with nobody to fight. */
  private tucked = false;
}
