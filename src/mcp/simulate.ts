/** Headless fights between a scripted player and enemies, to balance numbers without playing. Free of Node imports. */
import {
  attacks, boxArena, clamp, CombatWorld, enemies, flatArena, hiddenAt, muzzleOf, type CoverSpot, type Box, flatDistance, forward, idleIntent, timeToContact, shapeHits, spawnEnemy, spells as spellRegistry, weapons, yawTo, type AttackDefinition, type Combatant, type HitResult,
} from '../core/index.js';
import { coverMapOf, eyeOf, judgeCover } from '../ai/cover-map.js';
import { prepareWorld } from './setup.js';

export const POLICIES = {
  aggressive: 'attacks whenever it can and avoids only part of the blows',
  defensive: 'dodges what comes, blocks what it cannot dodge and answers with short combos',
  parry: 'stands close, parries what can be parried, dodges the rest and punishes',
} as const;
export type Policy = keyof typeof POLICIES;
export interface SimulationOptions {
  /** Enemy ids and how many of each. */
  enemies: Readonly<Record<string, number>>;
  weapon: string; offhand?: string; spells?: readonly string[];
  policy?: Policy;
  /** 0 to 1: how often it reacts right and how fast. 0.7 is a decent player. */
  skill?: number;
  runs?: number; seed?: number;
  /** Limit of each fight in seconds of the game. */
  limit?: number;
  /** Limit of the whole call in real milliseconds. */
  budget?: number;
}
export interface AttackReport { uses: number; hits: number; blocked: number; parried: number; damage: number }
export interface SimulationReport {
  runs: number; requested: number; policy: Policy; skill: number;
  winRate: number; losses: number; timeouts: number;
  /** Averages. */
  seconds: number; secondsToWin: number | null; damageDealt: number; damageTaken: number; healthLeft: number; guardBreaks: { caused: number; suffered: number }; perfectDodges: number;
  playerAttacks: Record<string, AttackReport>; enemyAttacks: Record<string, AttackReport>;
  notes: string[];
}

const WARN_LATE = 0.12;
/** Where gunfights are simulated: low walls and some tall ones, about as many as a game would have. */
const low = (x: number, z: number, w = 3, d = 0.6): Box => ({ x, z, w, d, h: 1.05 }), tall = (x: number, z: number, w = 3, d = 0.5): Box => ({ x, z, w, d, h: 2.4 });
const FIELD: readonly Box[] = [low(0, -9), low(-6, -7), low(6, -6), low(-3, -2), low(4, -1), low(-7, 3), low(7, 4), low(0, 4), low(-3, 9), low(4, 9), low(-11, -2, 0.6, 3), low(11, -1, 0.6, 3), tall(-10, 7), tall(10, 9), tall(-8, -13), tall(8, -12), tall(0, 13), tall(0, -14)];
interface Threat { from: Combatant; attack: AttackDefinition; eta: number }

/** Presses buttons like a person: it sees attacks late, and sometimes reads them wrong. */
class Player {
  private seen = new Map<unknown, { plan: 'parry' | 'dodge' | 'none'; at: number }>();
  private pressed: unknown = null; private next = 0; private guardUntil = -1; private acted = 0; private hold = 0; private holdUntil = 0; private side: 1 | -1 = 1;
  constructor(private readonly gunfight: boolean, private readonly world: CombatWorld, private readonly me: Combatant, private readonly policy: Policy, private readonly skill: number, private readonly random: () => number) {}

  private spot: CoverSpot | null = null; private search = 0; private trouble = 0; private health = 0;
  /** Gunfight: goes to a cover, comes out when nobody is about to shoot at it, hides to reload, moves when it is flanked. */
  private takeCover(foes: readonly Combatant[]): boolean {
    const { world, me, skill } = this, i = me.intent, gun = me.gun!, map = coverMapOf(world), dt = 1 / 60; world.setLock(me, null);
    if (me.health < this.health && (me.cover?.out ?? 1) < 0.3) this.trouble += 1; this.health = me.health; this.trouble = Math.max(0, this.trouble - dt * 0.3);
    const danger = foes[0]!; if ((this.search -= dt) <= 0) {
      this.search = 0.8; const bad = !this.spot || this.trouble > 1.5 || !hiddenAt(world.arena, me, this.spot, eyeOf(danger.position, danger.height));
      if (bad) {
        const list = map.near(me.position, 9, Infinity).filter((s) => flatDistance(s.position, danger.position) > 5 && (this.trouble < 1.5 || !this.spot || flatDistance(s.position, this.spot.position) > 2)).map((s) => ({ s, w: flatDistance(s.position, me.position) - foes.filter((f) => hiddenAt(world.arena, me, s, eyeOf(f.position, f.height))).length * 5 })).sort((a, b) => a.w - b.w);
        const next = list.slice(0, 12).find(({ s }) => judgeCover(world.arena, me, s, danger.position, danger.height).line !== 'none') ?? list[0]; this.trouble = 0; if (next) { this.spot = next.s; if (me.cover) me.press({ type: 'cover' }); }
      }
    }
    const spot = this.spot; if (!spot) return false;
    const off = flatDistance(me.position, spot.position);
    if (!me.cover) { if (off < 0.6 && me.state === 'free') me.press({ type: 'cover' }); else { const way = map.path(me.position, spot.position), to = way?.find((p) => flatDistance(p, me.position) > 0.5) ?? spot.position, a = yawTo(me.position, to); i.x = Math.sin(a); i.z = Math.cos(a); i.sprint = off > 1.5 && me.stamina > 15; } return true; }
    if (gun.reload >= 0) return true;
    if (gun.ammo < me.weapon!.gun!.magazine * 0.3) { me.press({ type: 'reload' }); return true; }
    // sees who raises the gun, and hides if it reacts in time
    const warned = foes.some((f) => f.attack && (f.attack.charge ? timeToContact(f.attack) : -f.attack.time) < 0.45 && f.attack.time < f.attack.definition.active + 0.1 && this.once(f.attack, 'dodge') === 'dodge'); if (warned) return true;
    const eye = eyeOf(me.position, me.height), seen = foes.find((f) => world.exposed(eye, f)) ?? (Math.floor(world.time / 1.2) % 3 === 0 ? danger : null); if (!seen) return true;
    const from = muzzleOf(me), at = world.exposed(me.cover.out > 0.7 ? from : eye, seen), d = flatDistance(me.position, seen.position), yaw = yawTo(me.position, seen.position), shake = (4 - 3.2 * skill) * (Math.PI / 180) * Math.min(1, 6 / d), t = world.time * 2.3, y = (at ?? seen.center).y;
    i.guard = true; i.aimYaw = yaw + shake * Math.sin(t); i.aimPitch = Math.atan2(y - from.y, d) + shake * 0.6 * Math.cos(t * 1.4);
    i.trigger = at !== null && gun.aimed > 0.6 && (me.weapon!.gun!.mode === 'auto' || Math.floor(world.time * 12) % 2 === 0); return true;
  }
  /** Attacks and projectiles that will reach it soon. */
  private threats(): Threat[] {
    const { world, me } = this, list: Threat[] = [];
    for (const e of world.enemiesOf(me)) {
      const a = e.attack; if (!a) continue;
      const last = a.definition.steps.reduce((m, s) => Math.max(m, s.time + (s.duration ?? 0)), 0);
      if (a.time > last) continue;
      const now = a.charge ? -timeToContact(a) : a.time;
      for (const s of a.definition.steps) {
        if (s.do !== 'strike' || s.time + (s.duration ?? 0) < now) continue;
        const eta = Math.max(0, s.time - now) / Math.max(0.1, e.stat('attackSpeed'));
        // movement of the attack itself, counted generously
        const travel = a.definition.steps.reduce((m, x) => m + ((x.do === 'lunge' || x.do === 'leap') && x.distance > 0 ? x.distance : 0), 0), d = flatDistance(e.position, me.position), [x, z] = forward(yawTo(e.position, me.position)), step = Math.min(travel, Math.max(0, d - e.radius - me.radius));
        if (shapeHits(s.shape, { x: e.position.x + x * step, y: e.position.y, z: e.position.z + z * step }, e.yaw, e.stat('reach'), { ...me.position, y: Math.max(e.position.y, me.position.y), radius: me.radius + 0.3, height: me.height })) { list.push({ from: e, attack: a.definition, eta }); break; }
      }
    }
    for (const p of world.projectiles) {
      if (p.owner.team === me.team) continue;
      const dx = me.position.x - p.position.x, dz = me.position.z - p.position.z, v = Math.hypot(p.velocity.x, p.velocity.z) || 0.1, along = (dx * p.velocity.x + dz * p.velocity.z) / v, off = Math.abs(dx * p.velocity.z - dz * p.velocity.x) / v;
      if (along > 0 && off < me.radius + p.definition.radius + 0.4 && p.attack) list.push({ from: p.owner, attack: { ...p.attack, telegraph: p.definition.hit.parryable === false ? 'dodge' : 'parry' }, eta: along / v });
    }
    return list.sort((a, b) => a.eta - b.eta);
  }

  update(): void {
    const { world, me, policy, skill } = this, target = world.enemiesOf(me).sort((a, b) => flatDistance(a.position, me.position) - flatDistance(b.position, me.position))[0];
    const i = me.intent = idleIntent(); if (!target) return;
    if (me.lock !== target) world.setLock(me, target);
    const d = flatDistance(me.position, target.position), gap = d - me.radius - target.radius, yaw = yawTo(me.position, target.position), [fx, fz] = forward(yaw), ranged = Boolean(me.weapon?.ranged);
    i.aimYaw = yaw;
    // keeps the button down until the bar is where it wants
    if (this.hold) { const level = me.chargeLevel; if (level !== null ? level >= this.hold : !me.buffered || world.time > this.holdUntil) this.hold = 0; else i.charge = true; }
    const go = (ahead: number, aside = 0): void => { i.x = fx * ahead + fz * aside; i.z = fz * ahead - fx * aside; };

    if (this.gunfight && me.gun && d > 3 && this.takeCover(world.enemiesOf(me).sort((a, b) => flatDistance(a.position, me.position) - flatDistance(b.position, me.position)))) return;
    // ground: leave areas, jump rings
    for (const z of world.zones) {
      if (z.owner.team === me.team) continue;
      const def = z.definition, dz = flatDistance(z.position, me.position);
      if (def.band) { if (me.grounded && z.age >= (def.delay ?? 0) && Math.abs(dz - z.radius) < (def.grow ?? 1) * 0.16 + 0.3 && dz > z.radius - 0.2 && this.once(z, 'dodge') !== 'none') me.press({ type: 'jump' }); continue; }
      if (dz < z.radius + (def.grow ?? 0) * 0.5 + me.radius + 0.3) { const away = dz > 0.05 ? yawTo(z.position, me.position) : yaw + Math.PI / 2; i.x = Math.sin(away); i.z = Math.cos(away); i.sprint = me.stamina > 40; if ((def.delay ?? 0) - z.age < 0.15 && this.once(z, 'dodge') === 'dodge') me.press({ type: 'dodge' }); return; }
    }

    const threat = this.threats()[0];
    if (threat && threat.eta < 0.6) {
      const can = threat.attack.telegraph !== 'dodge' && !ranged && !threat.attack.steps.some((s) => s.do === 'strike' && s.hit.parryable === false), run = threat.from.attack ?? threat.attack, plan = this.once(run, policy === 'parry' && can ? 'parry' : 'dodge');
      if (plan === 'parry' && threat.eta <= WARN_LATE) this.guardUntil = world.time + 0.22;
      if (plan === 'dodge' && threat.eta <= WARN_LATE && this.pressed !== run) {
        this.pressed = run; this.side = this.random() < 0.5 ? 1 : -1;
        if (me.stamina > 24) { go(-0.3, this.side); me.press({ type: 'dodge' }); return; }
        if (can) this.guardUntil = world.time + 0.6;
      }
      // long ones (breaths) are walked around
      if (plan !== 'none' && threat.attack.active > 0.6 && threat.eta < 0.3 && me.state === 'free') { go(d > 3 ? 0.4 : 0, this.side); i.sprint = me.stamina > 20; return; }
      if (plan !== 'none' && policy !== 'aggressive') { i.guard = world.time < this.guardUntil; if (!me.attack) return; }
    }
    if (world.time < this.guardUntil) { i.guard = true; return; }

    // position
    const reach = ranged ? 9 : this.reach();
    if (ranged) go(d > 11 ? 1 : d < 5 ? -1 : 0, 0.4 * this.side); else if (gap > reach) { go(1); if (this.gunfight && !coverMapOf(world).straight(me.position, target.position)) { const to = coverMapOf(world).path(me.position, target.position)?.find((p) => flatDistance(p, me.position) > 0.6); if (to) { const a = yawTo(me.position, to); i.x = Math.sin(a); i.z = Math.cos(a); } } i.sprint = gap > 4 && me.stamina > 50; } else go(0, 0.35 * this.side);
    if (ranged) i.guard = d > 3; if (me.chargeLevel !== null) return;
    if (world.time < this.next || threat && policy !== 'aggressive' && threat.eta < 0.5) return;

    // offence
    if (me.spells.length && me.state === 'free' && this.random() < 0.02) {
      const slot = Math.floor(this.random() * me.spells.length), spell = spellRegistry.get(me.spells[slot]!), self = !spell.onTarget || (Boolean(spell.onSelf) && this.random() < 0.4);
      if (me.mana >= spell.mana * me.stat('manaCost') && !me.cooldowns.has(spell.id) && d < spell.range) { me.press({ type: 'cast', slot, self }); this.next = world.time + 0.3; return; }
    }
    if (me.gun) {
      // hands shake: the aim wanders around the target, more in bad players
      const off = (4.5 - 3.6 * skill) * (Math.PI / 180), t = world.time * 2.3; world.setLock(me, null);
      i.aimYaw = yaw + off * Math.sin(t) * Math.min(1, 5 / d); i.aimPitch = Math.atan2(target.center.y - me.position.y - me.height * 0.78, d) + off * 0.6 * Math.cos(t * 1.4) * Math.min(1, 5 / d);
      i.trigger = d < 22 && (me.weapon!.gun!.mode === 'auto' || Math.floor(world.time * 12) % 2 === 0); if (d < 1.8 && !me.buffered) me.press({ type: 'heavy' });
      return;
    }
    if (gap > (ranged ? 12 : reach) || me.buffered) return;
    const a = me.attack; if (a ? a.time < a.definition.active : me.state !== 'free') return;
    if (me.stamina < (policy === 'aggressive' ? 14 : 34) && target.state !== 'broken') { if (!a) this.next = world.time + 0.35; return; }
    const open = target.state === 'broken' || target.state === 'stun', heavy = target.state === 'broken' || this.random() < (policy === 'aggressive' ? 0.18 : 0.12);
    // the one who parries lets the other start, but not forever
    const punish = open || me.counter > 0 || Boolean(target.attack && target.attack.time > target.attack.definition.active);
    if (policy === 'parry' && !ranged && !punish && !a && world.time - this.acted < 1.3) return;
    // holds only when there is room for it; a bow always draws
    const room = open || !world.enemiesOf(me).some((e) => flatDistance(e.position, me.position) < 3 && e.attack && e.attack.time < 0), draw = me.weapon?.draw === true;
    if (me.offBalance > 0) return;
    if (draw || (heavy && target.state !== 'broken' && room)) { this.hold = draw && !open ? (gap > 3 ? 0.75 + 0.25 * skill : 0.4) : 1; this.holdUntil = world.time + 0.6; i.charge = true; me.press({ type: 'charge', heavy: !draw || (heavy && gap < 5) }); }
    else me.press({ type: target.state === 'broken' ? 'heavy' : 'light' });
    this.acted = world.time;
    // people hesitate a little, and careful ones stop after a couple of blows
    this.next = world.time + 0.05 + this.random() * 0.12 * (1.6 - skill);
    if (policy !== 'aggressive' && !open && me.combo >= (policy === 'parry' ? 1 : 2)) this.next = world.time + 0.6 + this.random() * 0.4;
  }
  /** Decides how to answer something the first time it is seen, and remembers. */
  private once(what: unknown, plan: 'parry' | 'dodge'): 'parry' | 'dodge' | 'none' {
    let s = this.seen.get(what);
    if (!s) {
      const chance = this.policy === 'aggressive' ? 0.25 + 0.35 * this.skill : 0.35 + 0.6 * this.skill;
      this.seen.set(what, s = { plan: this.random() < chance ? plan : 'none', at: this.world.time + 0.32 - 0.14 * this.skill });
      if (this.seen.size > 200) this.seen.delete(this.seen.keys().next().value);
    }
    return this.world.time >= s.at ? s.plan : 'none';
  }
  private reach(): number {
    const m = this.me.weapon?.moves, first = m?.light[0]; if (!first) return 0.6;
    let r = 0.6;
    for (const s of attacks.get(first).steps) if (s.do === 'strike') r = Math.max(r, (s.shape.kind === 'arc' ? s.shape.range : s.shape.kind === 'line' ? s.shape.length : s.shape.radius + (s.shape.forward ?? 0)) * this.me.stat('reach'));
    return clamp(r - this.me.radius - 0.15, 0.3, 6);
  }
}

const generator = (seed: number) => (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const round = (v: number, n = 2): number => Number(v.toFixed(n));

export function simulate(options: SimulationOptions): SimulationReport {
  const policy = options.policy ?? 'defensive', skill = clamp(options.skill ?? 0.7, 0, 1), requested = clamp(Math.floor(options.runs ?? 10), 1, 100), limit = clamp(options.limit ?? 90, 5, 300), budget = options.budget ?? 20_000;
  const team = Object.entries(options.enemies); let count = 0;
  for (const [id, n] of team) { enemies.get(id); if (!Number.isInteger(n) || n < 1) throw new Error(`enemies.${id}: must be a whole number from 1`); count += n; }
  if (!count || count > 20) throw new Error('enemies: choose 1 to 20 enemies, for example { "wolf": 2 }');
  const weapon = weapons.get(options.weapon), offhand = options.offhand ? weapons.get(options.offhand) : null;
  for (const s of options.spells ?? []) spellRegistry.get(s);

  const gunfight = team.some(([id]) => enemies.get(id).brain === 'gunner'), field = gunfight ? boxArena(FIELD, 18) : flatArena(16);
  const mine: Record<string, AttackReport> = {}, theirs: Record<string, AttackReport> = {}, entry = (of: Record<string, AttackReport>, id: string): AttackReport => of[id] ??= { uses: 0, hits: 0, blocked: 0, parried: 0, damage: 0 };
  let runs = 0, wins = 0, losses = 0, timeouts = 0, seconds = 0, winSeconds = 0, dealt = 0, taken = 0, left = 0, caused = 0, suffered = 0, perfect = 0;
  const started = Date.now();
  for (let r = 0; r < requested; r++) {
    if (r && Date.now() - started > budget) break;
    const seed = ((options.seed ?? 1) + r * 7919) >>> 0, world = new CombatWorld({ arena: field, seed });
    prepareWorld(world);
    const me = world.spawn({ team: 'player', name: 'player', weapon, offhand, spells: options.spells ?? [], position: { x: 0, z: gunfight ? -10 : -4 } });
    let n = 0;
    for (const [id, amount] of team) for (let k = 0; k < amount; k++, n++) {
      const a = (n - (count - 1) / 2) * 0.5, e = spawnEnemy(world, id, gunfight ? { x: (n - (count - 1) / 2) * 3.2, z: 7 } : { x: Math.sin(a) * 7, z: Math.cos(a) * 7 - 4 }, { yaw: Math.PI });
      e.awareness.set(me.id, 1);
    }
    const start = me.health, side = (r: HitResult): AttackReport | null => (r.attack ? entry(r.attacker === me ? mine : theirs, r.attack.id) : null);
    world.events.on('attackStart', (e) => { if (e.attacker === me || e.attacker.team !== me.team) entry(e.attacker === me ? mine : theirs, e.attack.id).uses++; });
    const count_ = (key: 'hits' | 'blocked' | 'parried') => (h: HitResult): void => {
      const s = side(h); if (s) { s[key]++; s.damage += h.damage; }
      if (h.target === me) taken += h.damage; else if (h.target.team !== me.team) dealt += h.damage;
    };
    world.events.on('hit', count_('hits')); world.events.on('block', count_('blocked')); world.events.on('parry', count_('parried'));
    world.events.on('guardBreak', (e) => { if (e.combatant === me) suffered++; else caused++; });
    world.events.on('dodge', (e) => { if (e.perfect && e.combatant === me) perfect++; });
    const player = new Player(gunfight, world, me, policy, skill, generator(seed ^ 0x5bd1e995));
    while (world.time < limit && me.alive && world.enemiesOf(me).length) { player.update(); world.step(); }
    runs++; seconds += world.time;
    if (!me.alive) losses++; else if (world.enemiesOf(me).length) timeouts++; else { wins++; winSeconds += world.time; }
    left += me.health / start;
  }

  const notes: string[] = [];
  if (runs < requested) notes.push(`Stopped after ${runs} runs: time budget of ${budget} ms.`);
  if (timeouts) notes.push(`${timeouts} fight(s) reached ${limit} s without a winner.`);
  if (!Object.keys(theirs).length) notes.push('Enemies never attacked: check brain, ai distances and cooldowns.');
  for (const id of new Set(team.flatMap(([e]) => enemies.get(e).attacks))) if (Object.keys(theirs).length && !theirs[id]) notes.push(`Enemy attack "${id}" was never used.`);
  for (const [id, a] of Object.entries(theirs)) if (a.uses >= 5 && a.damage > 0 && a.hits / a.uses > 0.8) notes.push(`Enemy attack "${id}" almost always lands: longer windup or less reach?`);
  const tidy = (of: Record<string, AttackReport>): Record<string, AttackReport> => Object.fromEntries(Object.entries(of).sort((a, b) => b[1].damage - a[1].damage).map(([k, v]) => [k, { ...v, damage: round(v.damage, 1) }]));
  return {
    runs, requested, policy, skill, winRate: round(wins / runs), losses, timeouts, seconds: round(seconds / runs, 1), secondsToWin: wins ? round(winSeconds / wins, 1) : null,
    damageDealt: round(dealt / runs, 1), damageTaken: round(taken / runs, 1), healthLeft: round(left / runs), guardBreaks: { caused: round(caused / runs), suffered: round(suffered / runs) }, perfectDodges: round(perfect / runs),
    playerAttacks: tidy(mine), enemyAttacks: tidy(theirs), notes,
  };
}

