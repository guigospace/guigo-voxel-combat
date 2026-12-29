/** The combined attack: a bar that fills with good plays and, full, lets a companion open the way for a blow of the leader. */
import type { AttackDefinition, AttackStep, Motion } from '../core/attack.js';
import type { Combatant } from '../core/combatant.js';
import type { HitSpec } from '../core/hit.js';
import { bodyOf, seated, vault } from '../core/mount.js';
import { Registry } from '../core/registry.js';
import { flatDistance, forward, yawTo } from '../core/types.js';
import { hitOf } from '../attacks/patterns.js';
import './effects.js';
import './steps.js';
import { GUN_ROLE_OF } from './gun-roles.js';
import type { Party } from './party.js';

export interface DuoPart { name: string; description: string; attack: AttackDefinition }
/** What each role does in a combined attack: `opener` when it is the companion, `finisher` when it is the leader. The id is the one of the role. */
export interface DuoDefinition { id: string; name: string; opener: DuoPart; finisher: DuoPart }
export const duos = new Registry<DuoDefinition>('duo');

/** `gain`: parts of the bar for each thing the leader does; companions give `share` of it. Seconds and metres in the rest. */
export const DUO_RULES = {
  gain: { parry: 0.14, guardBreak: 0.2, resonance: 0.16, dodge: 0.08, revive: 0.1, surprise: 0.06, kill: 0.06, hit: 0.012, shot: 0.004, head: 0.02, flank: 0.03, pinned: 0.07 }, share: 0.4,
  range: 16, /** The same two with a firearm in the hands. */ gunRange: 30, gunReach: 26, /** Further than this from the target, or without a clear way, the companion appears beside the leader. */ reach: 12,
  /** From the contact of the opener to the start of the finisher, and how long the target is held. */ beat: 0.12, hold: 1.5, longest: 3.5,
};

type Hit = Omit<Parameters<typeof hitOf>[0], 'damage'> & { damage: number };
const hit = (o: Hit): HitSpec => ({ ...hitOf({ kind: 'finisher', stun: 'stagger', blockable: false, parryable: false, ...o }), power: 10 });
const part = (id: string, name: string, description: string, motion: Motion, windup: number, active: number, ...steps: AttackStep[]): DuoPart => ({ name, description, attack: { id: `duo_${id}`, name, motion, windup, active, recovery: 0.35, stamina: 0, armor: 9, tracking: 1440, noise: 10, steps } });
const run = (time = -0.22, distance = 14): AttackStep => ({ do: 'lunge', time, duration: 0.2, distance, toTarget: true });
const strike = (shape: Extract<AttackStep, { do: 'strike' }>['shape'], h: HitSpec, time = 0, duration = 0.12): AttackStep => ({ do: 'strike', time, duration, shape, hit: h });
const help = (effect: string, on: 'self' | 'allies' | 'target', seconds?: number): AttackStep => ({ do: 'effect', time: 0, effect, on, range: 18, ...(seconds ? { seconds } : {}) });
const quiet = { stun: 'none', push: 0, stop: 0 } as const;

export const DUOS: readonly DuoDefinition[] = [
  { id: 'guardian', name: 'Guardião',
    opener: part('guardian_open', 'Investida', 'abre a guarda e derruba quem está junto', 'bash', 0.34, 0.14, run(), strike({ kind: 'circle', radius: 2.6 }, hit({ damage: 2, guard: 90, stun: 'knockdown', push: 1, stop: 0.08 }))),
    finisher: part('guardian_end', 'Queda do escudo', 'salta e faz o chão estourar em volta', 'overhead', 0.55, 0.14, { do: 'leap', time: -0.45, duration: 0.45, height: 2, distance: 14, toTarget: true }, strike({ kind: 'circle', radius: 4.6 }, hit({ damage: 7, guard: 80, stun: 'launch', push: 4, stop: 0.2 }))) },
  { id: 'duelist', name: 'Duelista',
    opener: part('duelist_open', 'Quebra-guarda', 'destrói a guarda do alvo', 'dashSlash', 0.32, 0.14, run(), strike({ kind: 'line', length: 2.8, width: 1.8 }, hit({ damage: 2, guard: 400, push: 0.5, stop: 0.1 }))),
    finisher: part('duelist_end', 'Corte final', 'um corte único, o mais forte de todos', 'finisher', 0.5, 0.14, run(-0.24), { do: 'execute', time: 0, range: 3.4, below: 0.3, bonus: 1.25, hit: hit({ damage: 9.5, guard: 60, stun: 'knockdown', push: 5, stop: 0.25 }) }) },
  { id: 'assassin', name: 'Assassino',
    opener: part('assassin_open', 'Ponto fraco', 'marca o alvo, que sofre 35% mais dano', 'stab', 0.32, 0.12, { do: 'blink', time: -0.12, behind: 0.4, range: 20 }, strike({ kind: 'line', length: 2.2, width: 1.6 }, hit({ damage: 2, guard: 20, push: 0, stop: 0.08, effects: [{ effect: 'marked' }] })), help('marked', 'target', 6)),
    finisher: part('assassin_end', 'Pelas sombras', 'reaparece nas costas do alvo e o faz sangrar', 'finisher', 0.42, 0.14, { do: 'blink', time: -0.14, behind: 0.4, range: 20 }, { do: 'execute', time: 0, range: 3.4, below: 0.4, bonus: 1.35, hit: hit({ damage: 8, guard: 40, push: 2, stop: 0.25, effects: [{ effect: 'bleed' }] }) }) },
  { id: 'marksman', name: 'Atirador',
    opener: part('marksman_open', 'Rede', 'prende o alvo e quem está perto dele', 'shoot', 0.34, 0.12, { do: 'zone', time: 0, place: 'target', zone: { radius: 4, duration: 0.2, height: 3, look: 'arrow', hit: hit({ damage: 1.2, guard: 20, push: 0, stop: 0, effects: [{ effect: 'netted' }] }) } }),
    finisher: part('marksman_end', 'Tiro de misericórdia', 'atravessa todos na linha do alvo', 'shoot', 0.5, 0.12, { do: 'projectile', time: 0, projectile: { speed: 60, radius: 0.4, life: 0.8, look: 'arrow', pierce: 12, hit: hit({ damage: 9, guard: 60, stun: 'knockdown', push: 6, stop: 0.12 }) } }) },
  { id: 'healer', name: 'Curandeiro',
    opener: part('healer_open', 'Bênção', 'cura 25% da vida do grupo e dá força ao seu golpe', 'castHeavy', 0.34, 0.12, { do: 'mend', time: 0, range: 18, health: 0.25 }, help('blessed', 'allies')),
    finisher: part('healer_end', 'Luz que cai', 'fere em volta do alvo e levanta quem caiu', 'castHeavy', 0.45, 0.14, { do: 'zone', time: 0, place: 'target', zone: { radius: 4.4, duration: 0.2, height: 4, look: 'holy', hit: hit({ damage: 6, guard: 50, stun: 'knockdown', push: 2, stop: 0.12 }) } }, { do: 'mend', time: 0, range: 20, health: 0.25, revive: 0.4 }) },
  { id: 'mage', name: 'Mago',
    opener: part('mage_open', 'Vórtice', 'junta os inimigos no alvo', 'castHeavy', 0.34, 0.4, { do: 'gather', time: 0, radius: 8, seconds: 0.4 }, { do: 'zone', time: 0.3, place: 'target', zone: { radius: 3, duration: 0.15, height: 3, look: 'arcaneBurst', hit: hit({ damage: 1.5, guard: 20, push: 0, stop: 0 }) } }),
    finisher: part('mage_end', 'Meteoro', 'cai sobre o alvo e tudo em volta', 'castHeavy', 0.5, 0.14, { do: 'zone', time: 0, place: 'target', zone: { radius: 4.8, delay: 0.25, duration: 0.15, height: 4, look: 'lava', hit: hit({ damage: 7.5, guard: 60, stun: 'knockdown', push: 5, stop: 0.12, effects: [{ effect: 'burn' }] }) } }, { do: 'projectile', time: 0, sky: true, scatter: 0, projectile: { speed: 30, radius: 0.5, life: 1, look: 'lava', hit: hit({ damage: 0.1, guard: 0, ...quiet }) } }) },
];
const rounds = (times: number, every: number, damage: number, more: { count?: number; spread?: number } = {}, last = 0): AttackStep[] => Array.from({ length: times }, (_, i): AttackStep => ({ do: 'projectile', time: i * every, projectile: { speed: 95, radius: 0.12, life: 0.6, look: 'bullet', ghost: true, pierce: 2, pressure: 0.1, hit: hit({ kind: 'ranged', damage: i === times - 1 && last ? last : damage, guard: 8, stun: i === times - 1 && last ? 'knockdown' : 'stagger', push: i === times - 1 && last ? 5 : 0.2, stop: 0.015 }) }, ...more }));
const gunPart = (...a: Parameters<typeof part>): DuoPart => { const p = part(...a); return { ...p, attack: { ...p.attack, free: true, noise: 24 } }; };
const boom = (radius: number, damage: number, time = 0, delay = 0): AttackStep => ({ do: 'zone', time, place: 'target', zone: { radius, duration: 0.1, height: 3, look: 'explosion', ...(delay ? { delay } : {}), hit: hit({ damage, guard: 70, stun: 'knockdown', push: 4, stop: 0.1 }) } });
/** With firearms: the companion exposes the target, and the leader has the last shot. */
export const GUN_DUOS: readonly DuoDefinition[] = [
  { id: 'assault', name: 'Assalto', opener: gunPart('assault_open', 'Fogo cruzado', 'uma rajada que tira o alvo da cobertura', 'shoot', 0.3, 0.5, ...rounds(6, 0.08, 0.4)), finisher: gunPart('assault_end', 'Pente inteiro', 'descarrega a arma no alvo', 'shoot', 0.35, 1.15, ...rounds(18, 0.06, 0.45, {}, 2.4)) },
  { id: 'support', name: 'Suporte', opener: gunPart('support_open', 'Chuva de balas', 'prende o alvo e todos em volta', 'shoot', 0.3, 0.5, { do: 'press', time: 0, radius: 8, amount: 1.2 }, ...rounds(8, 0.06, 0.25, { count: 2, spread: 4 })), finisher: gunPart('support_end', 'Muro de chumbo', 'varre o alvo e quem está perto dele', 'shoot', 0.4, 1.3, ...rounds(20, 0.06, 0.3, { count: 3, spread: 5 }, 0.9)) },
  { id: 'scout', name: 'Batedor', opener: gunPart('scout_open', 'Clarão', 'cega o alvo e quem está perto dele', 'throw', 0.3, 0.2, { do: 'zone', time: 0, place: 'target', zone: { radius: 5, duration: 0.1, height: 3, look: 'flash', hit: hit({ damage: 0.5, guard: 20, push: 0, stop: 0, effects: [{ effect: 'dazzled' }] }) } }), finisher: gunPart('scout_end', 'Pelo flanco', 'aparece ao lado do alvo e atira à queima-roupa', 'shoot', 0.35, 0.8, { do: 'blink', time: -0.2, behind: 1.6, range: 30 }, ...rounds(12, 0.06, 0.6, {}, 2.6)) },
  { id: 'sniper', name: 'Franco-atirador', opener: gunPart('sniper_open', 'Alvo exposto', 'o alvo sofre 50% mais dano', 'shoot', 0.32, 0.12, ...rounds(1, 0, 1.6), help('priority', 'target', 6)), finisher: gunPart('sniper_end', 'Um tiro só', 'atravessa paredes e todos na linha', 'shoot', 0.6, 0.12, { do: 'projectile', time: 0, projectile: { speed: 160, radius: 0.35, life: 0.4, look: 'bullet', ghost: true, pierce: 12, hit: hit({ damage: 10, guard: 80, stun: 'knockdown', push: 7, stop: 0.18 }) } }) },
  { id: 'medic', name: 'Médico', opener: gunPart('medic_open', 'Estimulante', 'recupera 20% da vida do grupo e dá força ao seu tiro', 'cast', 0.32, 0.12, { do: 'mend', time: 0, range: 24, health: 0.2 }, help('blessed', 'allies')), finisher: gunPart('medic_end', 'Último recurso', 'três tiros certeiros, e levanta quem caiu', 'shoot', 0.4, 0.5, ...rounds(3, 0.17, 2, {}, 3.6), { do: 'mend', time: 0.4, range: 24, revive: 0.4, health: 0.1 }) },
  { id: 'demolisher', name: 'Demolidor', opener: gunPart('demolisher_open', 'Granada no colo', 'uma explosão que abre a guarda', 'throw', 0.32, 0.14, boom(3.4, 2)), finisher: gunPart('demolisher_end', 'Arraso', 'três explosões no alvo e em volta', 'shoot', 0.45, 0.6, boom(3.6, 2), boom(4.2, 2.2, 0.22), boom(5, 4, 0.45)) },
];
for (const d of [...DUOS, ...GUN_DUOS]) duos.replace(d);
/** With a firearm in the hands, the one of its role or, when the role uses something else, the one of who uses that weapon. */
const partsOf = (c: Combatant): DuoDefinition => { const guns = GUN_DUOS.some((d) => d.id === c.role); return duos.get(c.gun ? (guns ? c.role : GUN_ROLE_OF[c.weapon!.id] ?? 'assault') : duos.has(c.role) && !guns ? c.role : 'duelist'); };

/** What is going on between the two. */
export interface DuoRun { leader: Combatant; partner: Combatant; target: Combatant; name: string; /** The leader had nobody locked. */ lent: boolean; until: number; phase: 'open' | 'finish' }

/** `party.union`: the bar, and the attack that spends it. */
export class Union {
  /** 0 to 1. */
  value = 0;
  running: DuoRun | null = null;
  private readonly undo: (() => void)[];
  constructor(private readonly party: Party) {
    const { events } = party.world, g = DUO_RULES.gain, foe = (c: Combatant): boolean => c.team !== party.leader.team;
    this.undo = [
      events.on('parry', (h) => this.earn(h.target, g.parry)), events.on('guardBreak', (e) => { if (foe(e.combatant)) this.earn(e.by, g.guardBreak); }), events.on('resonance', (e) => this.earn(e.by, g.resonance)),
      events.on('dodge', (e) => { if (e.perfect) this.earn(e.combatant, g.dodge); }), events.on('revive', (e) => this.earn(e.by, g.revive)), events.on('death', (e) => { if (foe(e.combatant)) this.earn(e.by, g.kill); }),
      events.on('hit', (h) => { if (h.spec.damage > 0 && foe(h.target)) this.earn(h.attacker, h.stealth !== 'none' ? (h.attacker.gun ? g.surprise / 3 : g.surprise) : (h.attacker.gun && h.spec.kind === 'ranged' ? g.shot : g.hit) + (h.head ? g.head : 0) + (h.flank ? g.flank : 0)); }),
      events.on('pinned', (e) => { if (e.on && foe(e.combatant)) this.earn(e.by, g.pinned); }),
      events.on('attackContact', (e) => this.contact(e.attacker, e.attack)), events.on('attackEnd', (e) => { const r = this.running; if (r?.phase === 'finish' && e.attacker === r.leader && e.attack.id === partsOf(r.leader).finisher.attack.id) this.finish(); }),
    ];
  }
  get full(): boolean { return this.value >= 1; }
  private earn(who: Combatant | null, amount: number): void {
    const { party } = this; if (!who || this.running || this.full || !party.companions.length || !party.all.includes(who)) return;
    this.value = Math.min(1, this.value + amount * (who === party.leader ? 1 : DUO_RULES.share)); if (this.value > 0.999) { this.value = 1; party.world.events.emit('union', { leader: party.leader }); }
  }
  /** Can take part now? */
  able(c: Combatant): boolean { return c !== this.party.leader && c.alive && !c.helping && c.state !== 'broken' && c.state !== 'stun'; }
  /** What it would be with this companion. */
  nameWith(c: Combatant): string { return `${partsOf(c).opener.name} + ${partsOf(this.party.leader).finisher.name}`; }
  describe(c: Combatant): string { return partsOf(c).opener.description; }

  /** With this companion, or the nearest one to the target. Says why when it cannot. */
  strike(partner?: Combatant, on: Combatant | null = null): boolean {
    const { world, leader, companions } = this.party, deny = (reason: 'union' | 'partner' | 'target' | 'ability'): boolean => { world.events.emit('denied', { combatant: leader, reason }); return false; };
    if (this.running) return false; if (!this.full) return deny('union'); if (!leader.alive || leader.helping || leader.state === 'stun' || leader.state === 'broken') return deny('ability');
    const near = (o: Combatant | null): Combatant | null => (o?.alive && o.stat('visibility') > 0 && flatDistance(o.position, leader.position) < (leader.gun ? DUO_RULES.gunRange : DUO_RULES.range) ? o : null), target = near(on) ?? near(leader.lock) ?? near(world.pickTarget(leader, leader.intent.aimYaw, leader.gun ? DUO_RULES.gunRange : DUO_RULES.range, 1)) ?? near(world.pickTarget(leader, leader.yaw, DUO_RULES.range));
    if (!target) return deny('target');
    const who = partner ? (this.able(partner) ? partner : undefined) : companions.filter((c) => this.able(c)).sort((a, b) => flatDistance(a.position, target.position) - flatDistance(b.position, target.position))[0]; if (!who) return deny('partner');
    this.value = 0; const r = this.running = { leader, partner: who, target, name: this.nameWith(who), lent: leader.lock !== target, until: world.time + DUO_RULES.longest, phase: 'open' } satisfies DuoRun;
    if (flatDistance(who.position, target.position) > (who.gun ? DUO_RULES.gunReach : DUO_RULES.reach) || (!who.gun && !world.arena.clear(who.center, target.center))) { if (who.mount) vault(world, who); const [x, z] = forward(yawTo(leader.position, target.position)), p = bodyOf(leader).position, [px, pz] = world.arena.pushOut(p.x + z * 1.6, p.z - x * 1.6, who.radius, p.y + 0.4, p.y + who.height); Object.assign(who.position, { x: px, z: pz, y: world.arena.floor(px, pz, p.y + 1) }); }
    for (const c of [leader, who]) { if (c.effect('hidden')) world.removeEffect(c, 'hidden'); world.applyEffect(c, 'united', c, DUO_RULES.longest); }
    world.events.emit('duo', { leader, partner: who, target, name: r.name, phase: 'start' }); this.begin(who, target, partsOf(who).opener.attack);
    // whatever happens, it ends
    world.after(DUO_RULES.longest, () => { if (this.running === r) this.finish(); }); return true;
  }
  private begin(c: Combatant, target: Combatant, attack: AttackDefinition): void {
    const { world } = this.party, bow = c.weapon?.ranged && !c.gun; world.interrupt(c); c.buffered = null; c.crouching = false; if (c.mount && !seated(attack)) vault(world, c); world.setLock(c, target); c.yaw = yawTo(c.position, target.position);
    world.startAttack(c, attack.motion === 'shoot' && !bow && !(attack.free && c.gun) ? { ...attack, motion: 'cast' } : attack);
  }
  private contact(c: Combatant, attack: AttackDefinition): void {
    const r = this.running; if (!r || r.phase !== 'open' || c !== r.partner || attack.id !== partsOf(c).opener.attack.id) return; const { world } = this.party, seconds = attack.active + DUO_RULES.beat; r.phase = 'finish';
    world.after(0.03, () => { if (this.running === r && r.target.alive) world.stagger(r.target, 'stagger', yawTo(r.partner.position, r.target.position), 0, DUO_RULES.hold, true); });
    world.after(seconds, () => {
      if (this.running !== r) return; if (!r.leader.alive) { this.finish(); return; }
      // fell with the first blow: the second goes to who was beside it
      if (!r.target.alive) { const next = world.enemiesOf(r.leader).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, r.target.position) < 8).sort((a, b) => flatDistance(a.position, r.target.position) - flatDistance(b.position, r.target.position))[0]; if (!next) { this.finish(); return; } r.target = next; }
      world.events.emit('duo', { leader: r.leader, partner: r.partner, target: r.target, name: r.name, phase: 'finish' }); const { attack: last } = partsOf(r.leader).finisher; this.begin(r.leader, r.target, last);
    });
  }
  private finish(): void {
    const r = this.running; if (!r) return; this.running = null; const { world } = this.party; for (const c of [r.leader, r.partner]) if (c.effect('united')) world.removeEffect(c, 'united');
    if (r.lent && !r.leader.brain && r.leader.lock === r.target) world.setLock(r.leader, null); world.events.emit('duo', { ...r, phase: 'end' });
  }
  dispose(): void { for (const f of this.undo) f(); }
}
