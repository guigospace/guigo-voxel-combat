import { attacks, type AttackDefinition } from '../core/attack.js';
import type { Brain, Combatant } from '../core/combatant.js';
import { bodyOf, heightOf, jumpMount, RIDE_RULES, wayRound } from '../core/mount.js';
import { angleDelta, clamp, flatDistance, forward, yawTo, type Vec3 } from '../core/types.js';
import { spells } from '../core/spell.js';
import type { CombatWorld } from '../core/world.js';
import { hiveOf } from './hive.js';
import { Senses } from './perception.js';
import { AttackPicker, isSupport, rangeOf, tokenOf } from './picker.js';
import { BRAIN_RULES as R, CHARGE_RULES as C, SADDLE_RULES as S } from './rules.js';
import { goTo, steer } from './steering.js';

/** Personality. Behaviours are presets of these; `brainOptions` of an enemy changes any of them. */
export interface BrainStyle {
  /** Distance it likes to keep while it waits for its turn. */
  distance: [number, number];
  /** How much it walks around the target while waiting, 0 to 1. */
  circle: number;
  /** Multiplies the pause between attacks. */
  pause: number;
  /** Chances of reacting to an attack aimed at it. */
  parry: number; block: number; dodge: number;
  /** Walks backwards when closer than `distance`. */
  retreat: boolean;
  /** Seconds it moves away after attacking. */
  hitAndRun: number;
  /** Chance of linking another attack right away. */
  chain: number;
  /** Runs while approaching. */
  sprint: boolean;
  /** Waits hidden until someone is this near, metres; 0 does not hide. */
  ambush: number;
  /** Chance per opportunity of casting a spell instead of attacking. */
  spells: number;
  /** Health ratios that start a phase, and the attack that announces it. */
  phases: number[]; phaseAttack: string;
  /** Pause multiplier per phase already started. */
  phaseHaste: number;
  /** Against a group, for who fights it alone: how much shorter the pauses get for each opponent after the first; the chance of going after someone else after an attack; and the attack that brings help at each phase. */
  outnumbered: number; restless: number; reinforce: string;
  /** Points to walk between, relative to where it was born. Without them, wanders this many metres. */
  patrol: { x: number; z: number }[]; wander: number;
  /** Gunners: seconds at a cover before looking for a better one, how much they try to surround the target, and the chance of shooting at where it hid. */
  stay: number; flank: number; suppress: number;
}
export const DEFAULT_STYLE: BrainStyle = {
  distance: [2.6, 4], circle: 0.6, pause: 1, parry: 0, block: 0, dodge: 0, retreat: false, hitAndRun: 0, chain: 0, sprint: false, ambush: 0, spells: 0,
  phases: [], phaseAttack: '', phaseHaste: 0.8, outnumbered: 0, restless: 0, reinforce: '', patrol: [], wander: 2.5, stay: 7, flank: 0.7, suppress: 0.3,
};
export type BrainMode = 'idle' | 'search' | 'fight' | 'return';
export interface Plan { attack: AttackDefinition; giveUp: number }
interface Reaction { type: 'parry' | 'block' | 'dodge'; to: Combatant; run: object }

export class FighterBrain implements Brain {
  readonly senses = new Senses();
  picker: AttackPicker;
  mode: BrainMode = 'idle';
  target: Combatant | null = null;
  phase = 0;
  protected home: Vec3 | null = null; private homeYaw = 0;
  protected plan: Plan | null = null;
  protected wait = 0.4; protected side = 1; protected searching = 0; private retreat = 0; private sideTime = 0; private rest = 2; private goal: Vec3 | null = null; private leg = 0;
  private seen: object | null = null; private reaction: Reaction | null = null; private wasAttacking = false; private ambushing: boolean; private phasePending = false; private calling = false; private prey: { who: Combatant; until: number } | null = null;

  constructor(attackIds: readonly string[], readonly style: BrainStyle) { this.picker = new AttackPicker(attackIds); this.ambushing = style.ambush > 0; }

  think(world: CombatWorld, self: Combatant, dt: number): void { this.coursing = false; if (self.mount) self.mount.ride!.gap = Infinity; this.reason(world, self, dt); if (self.mount) this.drive(world, self, dt); }
  private reason(world: CombatWorld, self: Combatant, dt: number): void {
    this.home ??= { ...self.position }; if (world.time <= dt * 2) this.homeYaw = self.yaw;
    const i = self.intent; i.x = i.z = 0; i.sprint = i.guard = i.crouch = i.trigger = i.throw = i.smoke = false; i.throwAt = null; i.rise = 0; i.aimYaw = self.yaw;
    if (self.freeze > 0) return;
    // thrown far from its post: its place is here now
    if (self.mount) this.rode = true; else if (this.rode) { this.rode = false; this.home = { ...self.position }; }
    this.senses.update(world, self, dt);
    this.wait -= dt; this.retreat -= dt;
    if ((this.sideTime -= dt) <= 0) { this.sideTime = 1.5 + world.random() * 2; this.side = world.random() < 0.5 ? -1 : 1; }
    this.checkPhase(self);
    this.target = this.chooseTarget(world, self);
    if (self.lock !== this.target) world.setLock(self, this.target);
    if (self.state === 'attack' || self.state === 'cast') { this.wasAttacking = this.coursing = true; if (this.target && this.plan) hiveOf(world).acquire(self, this.target, tokenOf(this.plan.attack)); return; }
    if (this.wasAttacking) this.afterAttack(world, self);
    if (self.state !== 'free') { this.reaction = null; return; }
    if (self.gun && self.gun.ammo <= 0 && self.gun.reload < 0) self.press({ type: 'reload' });
    if (this.outOfTheWay(world, self)) { this.dropPlan(world, self); this.reaction = null; return; }
    if (this.duty(world, self, dt)) { this.dropPlan(world, self); this.reaction = null; return; }
    if (this.target) { this.mode = 'fight'; this.searching = R.searchTime; this.fight(world, self, this.target, dt); return; }
    this.dropPlan(world, self); this.reaction = null;
    if (this.mode === 'fight') this.mode = 'search';
    if (this.suspicious(world, self)) { if (this.mode !== 'search') this.searching = R.searchTime; this.mode = 'search'; }
    if (this.mode === 'search') this.search(world, self, dt); else this.idle(world, self, dt);
  }

  /** Something more important than fighting, for brains that have it. True when it is taking care of it. */
  protected duty(world: CombatWorld, self: Combatant, dt: number): boolean { return this.remount(world, self, dt); }
  private onFoot = 0; private rode = false;
  /** Was thrown: back to its own mount, if it is near and there is time. */
  private remount(world: CombatWorld, self: Combatant, dt: number): boolean {
    const s = self.steed; if (self.mount) { this.onFoot = 0; return false; } if (!s?.alive || s.rider || (this.onFoot += dt) < C.rest) return false;
    const d = flatDistance(self.position, s.position); if (d > C.remount || world.enemiesOf(self).some((o) => flatDistance(o.position, self.position) < C.alone || flatDistance(o.position, s.position) < C.alone * 0.6)) return false;
    // cannot get to it
    if (this.onFoot > C.rest + 8) { this.onFoot = -5; return false; }
    if (d < RIDE_RULES.reach * 0.9) { if (!self.buffered) self.press({ type: 'mount' }); } else { self.intent.sprint = true; goTo(world, self, s.position, 1, RIDE_RULES.reach * 0.8); } return true;
  }
  private incoming: { mount: Combatant; how: 'brace' | 'aside' | 'roll' | 'none'; until: number } | null = null;
  /** Somebody comes at a gallop: rolls, runs aside or stands firm. Only who saw it, once for each time it comes. */
  private outOfTheWay(world: CombatWorld, self: Combatant): boolean {
    if (self.mount || self.cover || self.flying || self.helping || self.dragging || self.stat('sight') <= 0) return false;
    for (const m of world.combatants) {
      const r = m.ride; if (!r || !m.rider || m.team === self.team || r.speed < r.definition.trample.speed) continue;
      const [fx, fz] = forward(m.yaw), x = self.position.x - m.position.x, z = self.position.z - m.position.z, ahead = x * fx + z * fz, side = x * fz - z * fx, time = (ahead - m.radius - self.radius) / r.speed;
      if (ahead < 0 || time > C.see || Math.abs(side) > m.radius * 0.8 + self.radius + 0.7 || Math.abs(m.position.y - self.position.y) > 1.2 || !self.notices(m.rider)) continue;
      const brace = this.picker.ids.map((id) => attacks.get(id)).find((a) => a.tags?.includes('brace')), reach = brace ? rangeOf(self, m.rider, brace).max : 0;
      if (this.incoming?.mount !== m || this.incoming.until < world.time) {
        const roll = world.random(), firm = brace !== undefined && (ahead - reach) / r.speed > brace.windup * 0.6 && world.random() < C.brace;
        this.incoming = { mount: m, until: world.time + 2.5, how: firm ? 'brace' : self.stat('weight') >= RIDE_RULES.heavy || roll > C.evade + this.style.dodge ? 'none' : world.random() < C.aside || self.exhausted ? 'aside' : 'roll' };
      }
      const { how } = this.incoming; if (how === 'none') return false;
      if (how === 'brace') { this.target = m.rider; if (self.lock !== m.rider) world.setLock(self, m.rider); self.intent.aimYaw = yawTo(self.position, m.position); if ((ahead - reach) / r.speed <= brace!.windup / self.stat('attackSpeed')) { this.incoming.how = 'none'; self.press({ type: 'attack', attack: brace!.id }); } return true; }
      const yaw = m.yaw + (side >= 0 ? 1 : -1) * (Math.PI / 2); self.intent.x = Math.sin(yaw); self.intent.z = Math.cos(yaw); self.intent.sprint = true;
      if (how === 'roll') { if (time > C.roll) { self.intent.x = self.intent.z = 0; self.intent.sprint = false; } else { this.incoming.how = 'none'; self.press({ type: 'dodge' }); } } return true;
    }
    return false;
  }
  /** In a group: is this a good place to strike from? By default, one where the target can see it. 0 when it is; otherwise where to go around to: 1 to its front, -1 to its back. */
  protected badPlace(world: CombatWorld, self: Combatant, target: Combatant, yaw: number): number { return !R.fromBehind && Math.abs(angleDelta(target.yaw, yaw + Math.PI)) > 1.4 && hiveOf(world).crowd(self, target) > 1 ? 1 : 0; }

  // ---- decisions ---------------------------------------------------------------------------------------------------
  protected chooseTarget(world: CombatWorld, self: Combatant): Combatant | null {
    if (self.taunt?.alive && self.taunt.team !== self.team && self.stat('sight') > 0) return self.taunt;
    if (this.home && flatDistance(self.position, this.home) > (self.mount ? S.leash : R.leash)) { for (const id of self.awareness.keys()) self.awareness.set(id, 0); this.mode = 'return'; return null; }
    let best: Combatant | null = null, score = Infinity, most = 10; for (const v of self.threat.values()) most = Math.max(most, v);
    for (const o of world.enemiesOf(self)) {
      if (!self.notices(o) || o.stat('visibility') <= 0 || self.stat('sight') <= 0) continue;
      const s = flatDistance(self.position, o.position) - (o === this.target ? 2 : 0) - (R.threatMetres * (self.threat.get(o.id) ?? 0)) / most - (this.prey?.who === o && this.prey.until > world.time ? 14 : 0); if (s < score) { score = s; best = o; }
    }
    return best;
  }
  private suspicious(world: CombatWorld, self: Combatant): boolean { return this.senses.lastKnown !== null && this.mode !== 'return' && world.enemiesOf(self).some((o) => (self.awareness.get(o.id) ?? 0) > 0.45); }
  private checkPhase(self: Combatant): void {
    const next = this.style.phases[this.phase];
    if (next !== undefined && self.health / self.stat('maxHealth') <= next) { this.phase++; this.phasePending = this.style.phaseAttack !== ''; this.calling = this.style.reinforce !== ''; }
  }
  protected pause(world: CombatWorld, self: Combatant): number { const [a, b] = R.pause; return (a + world.random() * (b - a)) * R.pauseScale * (this.target && !self.party ? 1 + R.crowdPause * (hiveOf(world).crowd(self, this.target) - 1) : 1) * this.style.pause * this.style.phaseHaste ** this.phase / (1 + this.style.outnumbered * Math.max(0, this.opponents(world, self) - 1)); }
  /** How many stand against it. */
  private opponents(world: CombatWorld, self: Combatant): number { let n = 0; for (const o of world.enemiesOf(self)) if (o.lock === self || (o.party && flatDistance(o.position, self.position) < 14)) n++; return n; }
  protected dropPlan(world: CombatWorld, self: Combatant): void { if (this.plan) { this.plan = null; hiveOf(world).release(self); } }
  protected afterAttack(world: CombatWorld, self: Combatant): void {
    this.wasAttacking = false; this.dropPlan(world, self);
    if (this.style.restless > 0 && world.random() < this.style.restless) { const others = world.enemiesOf(self).filter((o) => o !== this.target && self.notices(o) && o.stat('visibility') > 0 && flatDistance(o.position, self.position) < 16); const who = others[Math.floor(world.random() * others.length)]; if (who) this.prey = { who, until: world.time + 5 }; }
    this.wait = world.random() < this.style.chain ? 0.12 : this.pause(world, self); this.retreat = this.style.hitAndRun;
  }

  // ---- on horseback ----
  /** The fight leads the mount; otherwise it goes where the intent says. */
  protected coursing = false; private passing = 0; private passYaw = 0; private balk = 0; private round: 1 | -1 = 1;
  /** Someone of its own side is in the way of the shot. */
  protected masked(_world: CombatWorld, _self: Combatant, _target: Combatant): boolean { return false; }
  /** Never stands still: with a blade it rides past and turns back, and from afar it circles. */
  private rideFight(world: CombatWorld, self: Combatant, target: Combatant): void {
    this.coursing = true; const m = self.mount!, hive = hiveOf(world), d = flatDistance(self.position, target.position); self.intent.aimYaw = yawTo(self.position, target.position);
    if (!self.weapon?.ranged && this.react(world, self, target, d)) return;
    if (self.offBalance > 0) { this.dropPlan(world, self); this.wait = Math.max(this.wait, self.offBalance + 0.15); return; }
    if (!this.plan && this.wait <= 0 && world.time >= this.passing) { this.makePlan(world, self, target); if (this.plan) (this.plan as Plan).giveUp += 3; } if (!this.plan) return;
    const { attack } = this.plan, range = rangeOf(self, target, attack), kind = tokenOf(attack);
    if (world.time > this.plan.giveUp || !hive.acquire(self, target, kind)) { this.dropPlan(world, self); this.wait = 0.3; return; }
    if (kind === 'ranged') { if (d < range.min) { this.dropPlan(world, self); this.wait = 0.2; return; } if (!isSupport(attack) && (d > range.max || !world.arena.clear(self.center, target.center) || this.masked(world, self, target))) return; }
    else {
      // begins before getting there, for the blow to land while passing
      const t = attack.windup / self.stat('attackSpeed'), x = target.position.x + target.velocity.x * t - m.position.x - m.velocity.x * t, z = target.position.z + target.velocity.z * t - m.position.z - m.velocity.z * t;
      if (Math.hypot(x, z) > range.max || Math.abs(angleDelta(m.yaw, Math.atan2(x, z))) > 1.9) return;
    }
    // in a group, not from where the target cannot see it coming
    if (!self.party && kind === 'melee' && this.badPlace(world, self, target, yawTo(self.position, target.position)) !== 0) return;
    if (!hive.turn(target, self)) return; this.picker.used(world, attack); self.press({ type: 'attack', attack: attack.id });
  }
  private course(world: CombatWorld, self: Combatant, target: Combatant): void {
    const m = self.mount!, r = m.ride!, i = self.intent, p = m.position, t = target.position, d = flatDistance(p, t), to = yawTo(p, t), fresh = !m.exhausted && m.stamina > S.breath;
    const go = (yaw: number, sprint: boolean): void => { i.x = Math.sin(yaw); i.z = Math.cos(yaw); i.sprint = sprint; };
    if (world.time < this.passing) { if (d < S.away) { go(this.passYaw, fresh); return; } this.passing = 0; }
    if (this.plan && tokenOf(this.plan.attack) === 'melee') {
      if (d > 4) this.round = angleDelta(to, m.yaw) >= 0 ? 1 : -1; const off = target.radius + m.radius * 0.8 + 0.3, near = d < off + 1;
      go(yawTo(p, { x: t.x + Math.cos(to) * off * this.round, y: t.y, z: t.z - Math.sin(to) * off * this.round }), fresh && d > 4); if (near) { this.passing = world.time + S.pass; this.passYaw = m.yaw; } return;
    }
    const [a, b] = this.style.distance, alone = this.lone(world, self), far = self.weapon?.ranged ? (alone ? S.last : clamp((a + b) / 2, ...S.afar)) : S.circle; if (d > far + 8) { go(to, fresh); return; }
    go(to + Math.PI + this.round * (Math.PI / 2 + clamp((d - far) / 5, -1, 1) * 1.15), false); if (r.speed > 0.5 && d < 3) i.sprint = fresh;
  }
  /** Seconds of the world until which it wants to be on the ground. */
  protected landing = 0; private winded = false;
  /** How high it flies when it is not fighting. */
  protected cruise(_world: CombatWorld, _self: Combatant): number { return 0; }
  /** The last of its side standing. */
  private lone(world: CombatWorld, self: Combatant): boolean { return !self.party && !world.combatants.some((c) => c !== self && c.alive && !c.ride && c.team === self.team); }
  /** On a mount that flies: how high to be. Swoops to strike, shoots from above, and lands to rest. */
  private pilot(world: CombatWorld, self: Combatant): void {
    const m = self.mount!, r = m.ride!; if (!r.definition.fly) return; const share = m.stamina / m.stat('maxStamina'), t = this.coursing && this.target?.alive ? this.target : null;
    if (m.exhausted || share < 0.12) this.winded = true; else if (share > S.rested) this.winded = false;
    let want = 0; if (!this.winded && world.time >= this.landing) {
      if (!t) want = this.cruise(world, self); else { const over = Math.max(0, bodyOf(t).position.y - m.position.y + heightOf(world, m)), strikes = !self.weapon?.ranged; want = over + (!strikes ? S.above * (this.lone(world, self) ? 0.5 : 1) : (this.plan && flatDistance(t.position, m.position) < S.swoop) || self.attack ? RIDE_RULES.hover : S.above * 0.7); }
    }
    want = Math.min(want, r.definition.fly.ceiling); if (!r.aloft) { if (want > 0.5 && m.grounded && self.mountTime <= 0 && r.rearing <= 0) jumpMount(world, m); return; }
    self.intent.rise = want <= 0 ? -1 : clamp((want - heightOf(world, m)) / 1.5, -1, 1);
  }
  /** Out of reach of a blade: up in the air. */
  private tooHigh(self: Combatant, target: Combatant): boolean { return bodyOf(target).position.y - bodyOf(self).position.y > 1.9 && !self.flying && !self.mount?.ride?.definition.fly; }
  /** Takes the mount where the intent says: around walls and the mounts of the others, slowing down to stop. */
  private drive(world: CombatWorld, self: Combatant, dt: number): void {
    // the hop goes where the dodge says
    if (self.buffered?.command.type === 'dodge') return;
    const m = self.mount!, r = m.ride!, i = self.intent; if (this.coursing && this.target?.alive) { r.gap = Infinity; this.course(world, self, this.target); }
    this.pilot(world, self);
    let s = Math.min(1, Math.hypot(i.x, i.z)); if (s < 0.05) { this.balk = 0; return; } let yaw = Math.atan2(i.x, i.z);
    if (r.gap < 8) i.sprint = false; if (r.gap < 1.2 + (r.speed * r.speed) / (2 * r.definition.brake)) s = Math.min(s, 0.5);
    // does not get anywhere: the other way round
    if (r.speed < 0.7 && r.rearing <= 0 && self.mountTime <= 0) { if ((this.balk += dt) > 1.2) { this.balk = 0; this.passing = 0; this.round = this.round > 0 ? -1 : 1; } } else this.balk = Math.max(0, this.balk - dt);
    for (const o of world.combatants) {
      if (!o.ride || o === m || !o.alive || o.team !== m.team) continue; const near = flatDistance(o.position, m.position), off = angleDelta(yaw, yawTo(m.position, o.position)); if (near < 2.6 + r.speed * 0.2 && Math.abs(off) < 0.9) { yaw -= (off >= 0 ? 1 : -1) * 0.6; break; }
    }
    yaw = wayRound(world, m, yaw, r.gap, this.round); i.x = Math.sin(yaw) * s; i.z = Math.cos(yaw) * s;
  }

  // ---- fight -------------------------------------------------------------------------------------------------------
  protected fight(world: CombatWorld, self: Combatant, target: Combatant, _dt: number): void {
    if (self.mount) { this.rideFight(world, self, target); return; }
    const s = this.style, d = flatDistance(self.position, target.position), yaw = yawTo(self.position, target.position), hive = hiveOf(world);
    if (this.ambushing) { if (d > s.ambush && !this.hurt(self)) { self.intent.crouch = true; return; } this.ambushing = false; this.wait = 0; }
    if (this.react(world, self, target, d)) return;
    // parried: gives ground until it can attack again
    if (self.offBalance > 0) { this.dropPlan(world, self); this.wait = Math.max(this.wait, self.offBalance + 0.15); this.hold(world, self, target, d, yaw); return; }
    if (this.phasePending && !self.exhausted) { this.phasePending = false; self.press({ type: 'attack', attack: s.phaseAttack }); return; }
    if (this.calling && !self.exhausted) { this.calling = false; if (this.opponents(world, self) > 1) { self.press({ type: 'attack', attack: s.reinforce }); return; } }
    if (!this.plan && this.wait <= 0) this.makePlan(world, self, target);
    if (this.plan && tokenOf(this.plan.attack) === 'melee' && this.tooHigh(self, target)) { this.dropPlan(world, self); this.wait = 0.3; }
    if (this.plan) {
      const { attack } = this.plan, range = rangeOf(self, target, attack), ranged = tokenOf(attack) === 'ranged'; let around = 0;
      if (world.time > this.plan.giveUp || !hive.acquire(self, target, tokenOf(attack))) { this.dropPlan(world, self); this.wait = 0.3; }
      else if (d > range.max || (ranged && !isSupport(attack) && !world.arena.clear(self.center, target.center))) { self.intent.sprint = s.sprint && d > range.max + 1.5; steer(world, self, yaw, 1, this.side); return; }
      else if (d < range.min) { this.dropPlan(world, self); this.wait = 0.15; }
      else if ((around = this.badPlace(world, self, target, yaw)) !== 0) { steer(world, self, yaw + around * (angleDelta(target.yaw, yaw + Math.PI) > 0 ? 1 : -1) * (Math.PI / 2), 1, this.side); return; }
      else if (Math.abs(angleDelta(self.yaw, yaw)) < 0.5 || attack.tags?.includes('back')) { if (!hive.turn(target, self)) { this.hold(world, self, target, d, yaw); return; } this.picker.used(world, attack); self.press({ type: 'attack', attack: attack.id }); return; }
      else return;
    }
    this.hold(world, self, target, d, yaw);
  }
  private hurt(self: Combatant): boolean { return self.health < self.stat('maxHealth'); }
  private makePlan(world: CombatWorld, self: Combatant, target: Combatant): void {
    if (self.spells.length && world.random() < this.style.spells && this.cast(world, self, target)) { this.wait = this.pause(world, self); return; }
    let attack = this.picker.pick(world, self, target);
    // who has hands throws what it finds on the ground at who is up there
    if (this.tooHigh(self, target) && (!attack || tokenOf(attack) === 'melee')) attack = self.weapon && !self.mount && flatDistance(self.position, target.position) < 14 ? attacks.get('stone_throw') : null;
    if (!attack || !hiveOf(world).acquire(self, target, tokenOf(attack))) { this.wait = 0.25; return; }
    this.plan = { attack, giveUp: world.time + 3.5 };
  }
  private cast(world: CombatWorld, self: Combatant, target: Combatant): boolean {
    const options = self.spells.flatMap((id, slot) => {
      if (!spells.has(id) || self.cooldowns.has(id)) return [];
      const spell = spells.get(id); if (self.mana < spell.mana * self.stat('manaCost')) return [];
      const near = flatDistance(self.position, target.position) <= spell.range && world.arena.clear(self.center, target.center);
      return [...(spell.onTarget && near && !(spell.onTarget.effect && target.effect(spell.onTarget.effect)) ? [{ slot, self: false }] : []), ...(spell.onSelf && !(spell.onSelf.effect && self.effect(spell.onSelf.effect)) ? [{ slot, self: true }] : [])];
    }), pick = options[Math.floor(world.random() * options.length)];
    if (!pick) return false;
    self.press({ type: 'cast', ...pick }); return true;
  }
  /** Waiting for its turn: keeps the distance and circles. */
  private hold(world: CombatWorld, self: Combatant, target: Combatant, d: number, yaw: number): void {
    const s = this.style, extra = self.radius + target.radius - 0.7, near = s.distance[0] + Math.max(0, extra), far = s.distance[1] + Math.max(0, extra);
    if (this.retreat > 0 && d < far + 2) { steer(world, self, yaw + Math.PI + this.side * 0.5, 1, this.side); return; }
    if (d > far || !world.arena.clear(self.center, target.center)) { self.intent.sprint = s.sprint && d > far + 3; steer(world, self, yaw, d > far + 1.5 ? 1 : 0.6, this.side); return; }
    if (d < near) { steer(world, self, yaw + Math.PI + this.side * 0.4, s.retreat ? 1 : 0.6, this.side); return; }
    if (s.circle > 0) steer(world, self, yaw + (this.side * Math.PI) / 2, s.circle * 0.7, this.side);
  }
  /** Sees an attack coming and maybe defends itself. Decides once per attack. */
  protected react(world: CombatWorld, self: Combatant, target: Combatant, d: number): boolean {
    const s = this.style, run = target.attack;
    if (run && run !== this.seen && !run.charge && run.time < -0.03 && d < 3.6 + self.radius && Math.abs(angleDelta(target.yaw, yawTo(target.position, self.position))) < 1) {
      this.seen = run; const roll = world.random();
      this.reaction = roll < s.parry ? { type: 'parry', to: target, run } : roll < s.parry + s.dodge && !self.exhausted ? { type: 'dodge', to: target, run } : roll < s.parry + s.dodge + s.block ? { type: 'block', to: target, run } : null;
      if (this.reaction) this.dropPlan(world, self);
    }
    const r = this.reaction; if (!r) return false;
    if (r.to.attack !== r.run || !r.to.attack) { this.reaction = null; return false; }
    const { time } = r.to.attack, { active } = r.to.attack.definition;
    if (time > active + 0.1) { this.reaction = null; return false; }
    if (r.type === 'dodge') {
      if (time < -0.1) return true;
      const away = yawTo(r.to.position, self.position) + this.side * 0.7; self.intent.x = Math.sin(away); self.intent.z = Math.cos(away);
      self.press({ type: 'dodge' }); this.reaction = null; return true;
    }
    if (r.type === 'block' || time > -0.1) self.intent.guard = true;
    return true;
  }

  // ---- out of the fight ----------------------------------------------------------------------------------------------
  protected search(world: CombatWorld, self: Combatant, dt: number): void {
    const at = this.senses.lastKnown;
    if (!at || (this.searching -= dt) <= 0) { this.mode = 'return'; this.senses.lastKnown = null; for (const [id, v] of self.awareness) self.awareness.set(id, Math.min(v, 0.3)); return; }
    const arrived = goTo(world, self, at, 0.75, 1.4);
    if (self.stat('sight') <= 0) {
      // blind: hits where it believes the other one is
      if (this.wait <= 0 && flatDistance(self.position, at) < 3) { const melee = this.picker.available(world, self).filter((a) => tokenOf(a) === 'melee' && !isSupport(a)); const a = melee[Math.floor(world.random() * melee.length)]; if (a) { self.press({ type: 'attack', attack: a.id }); this.wait = 1; } }
    } else if (arrived) { this.look(self, dt); }
  }
  /** Turns slowly on the spot. */
  private look(self: Combatant, dt: number): void { self.yaw += this.side * dt * 1.6; }
  protected idle(world: CombatWorld, self: Combatant, dt: number): void {
    const home = this.home!, s = this.style; self.intent.crouch = this.ambushing;
    if (this.mode === 'return') { if (goTo(world, self, home, 0.7, 0.8)) { this.mode = 'idle'; this.ambushing = s.ambush > 0; this.rest = 1; } return; }
    if (this.ambushing) return;
    if (this.goal) { if (goTo(world, self, this.goal, 0.4) || (this.rest -= dt) < -6) { this.goal = null; this.rest = 1.5 + world.random() * 3; } return; }
    if ((this.rest -= dt) > 0) return;
    const p = s.patrol[this.leg % Math.max(1, s.patrol.length)];
    if (p) { this.leg++; this.goal = { x: home.x + p.x, y: home.y, z: home.z + p.z }; }
    else if (s.wander > 0) { const a = world.random() * Math.PI * 2, r = world.random() * s.wander; this.goal = { x: home.x + Math.sin(a) * r, y: home.y, z: home.z + Math.cos(a) * r }; }
    else self.yaw += angleDelta(self.yaw, this.homeYaw) * Math.min(1, dt * 4);
    this.rest = 0;
  }
}
