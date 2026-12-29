import { beforeAll, describe, expect, it } from 'vitest';
import { attacks, CombatWorld, effects, enemies, flatArena, spells, type Combatant, type CombatantOptions, type HitSpec } from '../src/core/index.js';
import { createMagicSystem, decoyOwner, defineThread, MAGIC_RULES, resonances } from '../src/magic/index.js';
import { run, testAttacks, weapon } from './helpers.js';

const brain = { think(): void {} }, sword = weapon('m_sword', { tier: 2 });
const THREADS = ['weight', 'echo', 'veil', 'bond', 'breath'], DEBUFF: Record<string, string> = { weight: 'heavy', echo: 'memory', veil: 'blind', bond: 'bound', breath: 'drained' };
const HEAVY: HitSpec = { damage: 1, guard: 0, kind: 'heavy', stun: 'none', push: 0 }, LIGHT: HitSpec = { ...HEAVY, kind: 'light' };
beforeAll(() => {
  for (const a of testAttacks()) attacks.replace(a);
  enemies.replace({ id: 'm_boss', name: '', description: '', body: { kind: 'creature', type: 'dragon', config: {} }, height: 2, radius: 1, stats: {}, attacks: [], brain: 'x', boss: true });
});

function scene(foes: Partial<CombatantOptions>[] = [{}, {}], player: Partial<CombatantOptions> = {}): { world: CombatWorld; me: Combatant; foes: Combatant[]; names: string[] } {
  const world = new CombatWorld({ arena: flatArena() }).use(createMagicSystem()), names: string[] = [];
  world.events.on('resonance', (e) => names.push(e.id));
  const me = world.spawn({ team: 'me', weapon: sword, spells: THREADS, ...player }); me.mana = 100;
  return { world, me, names, foes: foes.map((f, i) => { const c = world.spawn({ team: 'foes', brain, position: { x: i * 2, z: 1.5 }, yaw: Math.PI, ...f }); c.awareness.set(me.id, 1); return c; }) };
}
const cast = (world: CombatWorld, c: Combatant, id: string, self = false): void => { c.press({ type: 'cast', slot: THREADS.indexOf(id), self }); run(world, 0.3); };
/** Puts two debuffs on the first foe and strikes it hard. */
function resonate(a: string, b: string, foes?: Partial<CombatantOptions>[]): ReturnType<typeof scene> & { foe: Combatant } {
  const s = scene(foes), foe = s.foes[0]!;
  s.world.applyEffect(foe, DEBUFF[a]!, s.me); s.world.applyEffect(foe, DEBUFF[b]!, s.me); s.world.step(); foe.awareness.set(s.me.id, 1);
  s.world.hit(s.me, foe, HEAVY);
  return { ...s, foe };
}

describe('threads', () => {
  it('registers five spells with two sides', () => { for (const id of THREADS) { const s = spells.get(id); expect(effects.get(s.onTarget!.effect!).kind).toBe('debuff'); expect(effects.get(s.onSelf!.effect!).kind).toBe('buff'); } });
  it('Pesado and Lastro move the hierarchy', () => {
    const { world, me, foes: [foe] } = scene([{ weapon: sword }]); cast(world, me, 'weight'); expect(foe!.stat('tier')).toBe(1); expect(foe!.forbids('noJump')).toBe(true); expect(me.mana).toBeLessThan(75);
    me.cooldowns.clear(); cast(world, me, 'weight', true); expect(me.stat('tier')).toBe(3); expect(world.stagger(me, 'flinch', 0)).toBe(false); expect(world.stagger(me, 'stagger', 0)).toBe(true);
  });
  it('Memória gives back part of the damage, once', () => {
    const { world, me, foes: [foe] } = scene(); world.applyEffect(foe!, 'memory', me); world.hit(me, foe!, LIGHT); world.hit(me, foe!, LIGHT); expect(foe!.health).toBeCloseTo(80); run(world, 4.3); expect(foe!.health).toBeCloseTo(74);
  });
  it('Memória on who dies does not kill twice', () => { const { world, me, foes: [foe] } = scene(); let deaths = 0; world.events.on('death', () => deaths++); world.applyEffect(foe!, 'memory', me); world.hit(me, foe!, LIGHT); world.hit(me, foe!, { ...LIGHT, damage: 50 }); run(world, 5); expect(deaths).toBe(1); });
  it('Repique repeats three blows and no more', () => {
    const { world, me, foes: [foe] } = scene(); let events = 0; world.events.on('hit', () => events++); world.applyEffect(me, 'recast', me);
    for (let i = 0; i < 4; i++) { world.hit(me, foe!, LIGHT); run(world, 0.6); }
    expect(events).toBe(7); expect(foe!.health).toBeCloseTo(100 - 40 - 15); expect(me.effect('recast')).toBeUndefined();
  });
  it('Cego loses you and opens a sneak attack', () => { const { world, me, foes: [foe] } = scene(); foe!.lock = me; cast(world, me, 'veil'); expect(foe!.lock).toBeNull(); expect(foe!.stat('sight')).toBe(0); expect(foe!.notices(me)).toBe(false); expect(world.hit(me, foe!, LIGHT)!.stealth).toBe('unseen'); });
  it('Oculto lasts through the blow and ends with it', () => {
    const { world, me, foes: [foe] } = scene([{ position: { z: 1.3 } }]); cast(world, me, 'veil', true); expect(me.stat('visibility')).toBe(0); let stealth = ''; world.events.on('hit', (h) => { stealth = h.stealth; });
    me.effect('hidden')!.remaining = 0.05; me.press({ type: 'light' }); run(world, 0.6); expect(stealth).toBe('unseen'); expect(me.effect('hidden')).toBeUndefined(); expect(foe!.notices(me)).toBe(true);
  });
  it('casting at someone ends Oculto', () => { const { world, me } = scene(); cast(world, me, 'veil', true); cast(world, me, 'weight'); expect(me.effect('hidden')).toBeUndefined(); });
  it('Atado shares damage and holds together, without loops', () => {
    const { world, me, foes } = scene([{}, {}, { position: { x: 30 } }]); let events = 0; world.events.on('hit', () => events++); cast(world, me, 'bond'); expect(foes.map((f) => Boolean(f.effect('bound')))).toEqual([true, true, false]);
    world.hit(me, foes[0]!, { ...LIGHT, stun: 'stagger' }); expect(events).toBe(2); expect(foes[1]!.health).toBeCloseTo(95); expect(foes[1]!.state).toBe('stun');
    foes[1]!.position.x = 7; run(world, 1.5); expect(foes[1]!.position.x - foes[0]!.position.x).toBeLessThan(5);
    run(world, 9); expect(foes.some((f) => f.effect('bound'))).toBe(false);
  });
  it('Atado finds another partner when one dies', () => { const { world, me, foes } = scene([{}, {}, { position: { x: 5, z: 1.5 } }]); world.applyEffect(foes[0]!, 'bound', me); world.kill(foes[1]!, me); run(world, 0.2); expect(foes[2]!.effect('bound')).toBeDefined(); });
  it('Fisgada moves the lighter one', () => {
    for (const [weight, mover] of [[4, 'me'], [0.4, 'foe']] as const) { const { world, me, foes: [foe] } = scene([{ position: { z: 8 }, stats: { weight } }]); cast(world, me, 'bond', true); run(world, 1); expect(foe!.position.z - me.position.z).toBeLessThan(2); expect(mover === 'me' ? me.position.z : 8 - foe!.position.z).toBeGreaterThan(5); }
  });
  it('Fisgada without a target gives the mana back', () => { const { world, me } = scene([{ position: { z: 40 } }]); me.mana = 50; cast(world, me, 'bond', true); expect(me.mana).toBeGreaterThanOrEqual(50); expect(me.cooldowns.has('bond')).toBe(false); expect(me.effect('hook')).toBeUndefined(); });
  it('Exausto doubles the cost of blocking', () => {
    const cost = (tired: boolean): number => { const { world, me, foes: [foe] } = scene([{ weapon: sword, brain: null }]); if (tired) world.applyEffect(foe!, 'drained', me); foe!.intent.guard = true; run(world, 0.4); world.hit(me, foe!, { ...LIGHT, guard: 10 }); return 100 - foe!.stamina; };
    expect(cost(true)).toBeCloseTo(cost(false) * 2);
  });
  it('Fervor gives stamina and health', () => { const { world, me, foes: [foe] } = scene(); me.stamina = 20; me.health = 50; world.applyEffect(me, 'fervor', me); world.hit(me, foe!, LIGHT); expect(me.stamina).toBe(28); expect(me.health).toBe(52.5); });
});

describe('limits', () => {
  it('the same debuff again lasts half, also when refreshed', () => {
    const { world, me, foes: [foe] } = scene(); world.applyEffect(foe!, 'heavy', me); world.step(); expect(foe!.effect('heavy')!.remaining).toBeCloseTo(6, 1);
    run(world, 5); world.applyEffect(foe!, 'heavy', me); world.step(); expect(foe!.effect('heavy')!.remaining).toBeCloseTo(3, 1);
    run(world, 14); world.applyEffect(foe!, 'heavy', me); world.step(); expect(foe!.effect('heavy')!.remaining).toBeCloseTo(6, 1);
  });
  it('bosses resist control and lose guard', () => {
    const { world, me, foes: [boss] } = scene([{ kind: 'm_boss' }]); world.applyEffect(boss!, 'heavy', me); world.step(); expect(boss!.effect('heavy')!.remaining).toBeCloseTo(3, 1); expect(boss!.guard).toBe(88);
    world.applyEffect(boss!, 'blind', me); world.step(); world.hit(me, boss!, HEAVY); run(world, 0.1); expect(boss!.state).not.toBe('stun'); expect(boss!.guard).toBeLessThan(45);
  });
  it('a perfect dodge shortens your debuffs', () => { const { world, me, foes: [foe] } = scene(); world.applyEffect(me, 'heavy', foe!); world.step(); me.press({ type: 'dodge' }); world.step(); world.hit(foe!, me, LIGHT); expect(me.effect('heavy')!.remaining).toBeCloseTo(3, 1); });
  it('enemies can use every thread on the player', () => { for (const id of THREADS) { const { world, me, foes: [foe] } = scene([{ spells: THREADS }]); foe!.mana = 100; foe!.lock = me; cast(world, foe!, id); expect(me.effect(DEBUFF[id]!), id).toBeDefined(); world.hit(foe!, me, HEAVY); run(world, 9); expect(me.effects).toHaveLength(0); } });
  it('works after the caster is gone', () => { const { world, me, foes: [foe] } = scene(); for (const id of Object.values(DEBUFF)) world.applyEffect(foe!, id, me); world.kill(me, null); world.remove(me); run(world, 10); expect(foe!.effects).toHaveLength(0); });
});

describe('resonances', () => {
  it('has one for each pair', () => { expect(resonances.list()).toHaveLength(10); for (const [i, a] of THREADS.entries()) for (const b of THREADS.slice(i + 1)) { const r = resonate(a, b); expect(r.names, `${a}+${b}`).toHaveLength(1); expect(r.foe.effects.filter((e) => Object.values(DEBUFF).includes(e.definition.id))).toHaveLength(0); run(r.world, 12); expect(r.names).toHaveLength(1); expect(r.foe.team).toBe('foes'); } });
  it('needs a strong blow', () => { const { world, me, names, foes: [foe] } = scene(); world.applyEffect(foe!, 'heavy', me); world.applyEffect(foe!, 'memory', me); world.hit(me, foe!, LIGHT); expect(names).toEqual([]); });
  it('survives a killing blow', () => { for (const [i, a] of THREADS.entries()) for (const b of THREADS.slice(i + 1)) { const r = resonate(a, b, [{ stats: { maxHealth: 5 } }, {}]); run(r.world, 8); expect(r.foe.state).toBe('dead'); expect(r.names).toHaveLength(1); } });
  it('Colapso hurts around and pulls', () => { const { world, foes } = resonate('weight', 'echo'); const x = foes[1]!.position.x; run(world, 0.5); expect(foes[1]!.health).toBeCloseTo(100 - 6 - 6); expect(foes[1]!.position.x).toBeLessThan(x - 0.8); });
  it('Queda knocks down', () => { const { world, foe } = resonate('weight', 'veil'); run(world, 0.2); expect(foe.stun).toBe('knockdown'); });
  it('Âncora brings the tied together', () => { const { world, foes } = resonate('weight', 'bond', [{}, { position: { x: 6, z: 1.5 } }]); run(world, 0.6); expect(Math.abs(foes[1]!.position.x - foes[0]!.position.x)).toBeLessThan(1.5); });
  it('Esmagar takes most of the guard', () => { const { world, foe } = resonate('weight', 'breath'); run(world, 0.1); expect(foe.guard).toBe(30); });
  it('Duplo distracts and goes away', () => {
    const { world, me, foes } = resonate('echo', 'veil'); run(world, 0.1); const decoy = world.combatants.find((c) => c.kind === 'decoy')!;
    expect(decoyOwner(decoy)).toBe(me); expect(foes.every((f) => f.taunt === decoy)).toBe(true); run(world, MAGIC_RULES.resonance.decoyTime + 0.2); expect(world.combatants).not.toContain(decoy); expect(foes.every((f) => f.taunt === null)).toBe(true);
  });
  it('Ricochete repeats the blow on the tied', () => { const { world, foes } = resonate('echo', 'bond'); run(world, 0.5); expect(foes[1]!.health).toBeCloseTo(90); });
  it('Refluxo gives back the stamina spent', () => { const { world, me, foes: [foe] } = scene(); me.base = { ...me.base, staminaRegen: 0 }; run(world, 0.1); world.spendStamina(me, 40); world.applyEffect(foe!, 'memory', me); world.applyEffect(foe!, 'drained', me); run(world, 0.5); world.hit(me, foe!, HEAVY); run(world, 0.1); expect(me.stamina).toBeCloseTo(100); });
  it('Pânico turns the tied against each other and ends', () => {
    const { world, foes } = resonate('veil', 'bond', [{}, {}, { position: { x: 20 } }]); run(world, 0.1); const [a, b, c] = foes as [Combatant, Combatant, Combatant];
    expect(a.taunt).toBe(b); expect(b.taunt).toBe(a); expect(world.enemiesOf(a)).toContain(b); expect(world.hit(a, b, LIGHT)).not.toBeNull(); expect(c.team).toBe('foes');
    world.kill(b, a); expect(b.team).toBe('foes'); run(world, 3.2); expect(a.team).toBe('foes'); expect(a.taunt).toBeNull(); expect(world.enemiesOf(a)).not.toContain(c);
  });
  it('Torpor holds until the next blow, which is a surprise', () => { const { world, me, foe } = resonate('veil', 'breath'); run(world, 2); expect(foe.state).toBe('stun'); expect(world.hit(me, foe, LIGHT)!.stealth).toBe('unseen'); expect(foe.effect('torpor')).toBeUndefined(); run(world, 0.5); expect(foe.state).toBe('free'); });
  it('Dreno heals for each one tied', () => { const s = scene(); s.me.health = 40; s.world.applyEffect(s.foes[0]!, 'bound', s.me); s.world.applyEffect(s.foes[0]!, 'drained', s.me); s.world.hit(s.me, s.foes[0]!, HEAVY); run(s.world, 0.1); expect(s.me.health).toBe(64); });
});

it('games add threads and resonances', () => {
  defineThread({ id: 'frost', name: 'Geada', color: '#fff', mana: 10, cooldown: 1, onTarget: { id: 'chilled', name: 'Gelado', duration: 5, multiply: { moveSpeed: 0.5 } } });
  resonances.register({ id: 'shatter', name: 'Estilhaço', pair: ['frost', 'weight'], run: ({ area }) => { area(3).damage(20); } });
  const { world, me, names, foes: [foe] } = scene(); world.applyEffect(foe!, 'heavy', me); world.applyEffect(foe!, 'chilled', me); world.hit(me, foe!, HEAVY); run(world, 0.1); expect(names).toEqual(['shatter']); expect(foe!.health).toBeCloseTo(70);
});
