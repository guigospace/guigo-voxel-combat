import { describe, expect, it } from 'vitest';
import { abilities, boxArena, CombatWorld, flatArena, flatDistance, Party, paceOf, spawnEnemy, spawnEncounter, spawnMount, weapons, type Arena, type Combatant } from '../src/index.js';
import { run, until } from './helpers.js';

const still = { think() { /* stands there */ } };
function setup(roles: string[], arena: Arena = flatArena(300), weapon = 'sword1H'): { world: CombatWorld; p: Combatant; h: Combatant; party: Party; pals: Combatant[] } {
  const world = new CombatWorld({ arena, seed: 5 }), p = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get(weapon) }), party = new Party(world, p);
  for (const r of roles) party.add(r, { mount: 'horse' }); const h = spawnMount(world, 'horse', { x: 1.3 }, { owner: p }); return { world, p, h, party, pals: party.companions };
}
const climb = (world: CombatWorld, p: Combatant): void => { p.press({ type: 'mount' }); expect(until(world, () => p.mount !== null, 2)).toBe(true); };
const up = (pals: Combatant[]): boolean => pals.every((c) => c.mount === c.steed);
const dummy = (world: CombatWorld, x: number, z: number, health = 4000): Combatant => world.spawn({ team: 'enemies', position: { x, z }, yaw: Math.PI, brain: still, stats: { maxHealth: health } });

describe('a group on horseback', () => {
  it('climbs with the leader, each one on its own, and gets down with it', () => {
    const { world, p, pals } = setup(['guardian', 'healer', 'assault']); climb(world, p); expect(until(world, () => up(pals), 8)).toBe(true);
    p.press({ type: 'mount' }); expect(until(world, () => pals.every((c) => !c.mount), 5)).toBe(true);
  });
  it('follows at a gallop, around walls, and stops beside', () => {
    const walls = [-30, 0, 30].map((x) => ({ x, z: 45, w: 12, d: 1, h: 4 })), { world, p, pals } = setup(['guardian', 'marksman', 'medic'], boxArena([...walls, { x: 15, z: 80, w: 40, d: 0.6, h: 0.9 }], 200)); climb(world, p); until(world, () => up(pals), 8);
    p.position.x = p.mount!.position.x = 14; run(world, 3); p.intent.z = 1; p.intent.sprint = true; let far = 0, jumps = 0; world.events.on('jump', () => { jumps++; });
    for (let n = 0; n < 12 * 60; n++) { if (Math.abs(p.position.z - 76) < 0.12) p.press({ type: 'jump' }); world.update(1 / 60); far = Math.max(far, ...pals.map((c) => flatDistance(c.position, p.position))); }
    expect(p.position.z).toBeGreaterThan(70); expect(far).toBeLessThan(25); expect(jumps).toBeGreaterThan(1); p.intent.z = 0; p.intent.sprint = false; run(world, 9); expect(up(pals)).toBe(true);
    for (const c of pals) { expect(flatDistance(c.position, p.position)).toBeLessThan(9); expect(paceOf(c.mount!)).toBeLessThan(0.1); }
  });
  it('does not trap the leader against a wall', () => {
    for (const [x, z] of [[0, -1], [1, 0], [-1, 0], [0.7, -0.7]] as const) {
      const { world, p, pals } = setup(['guardian', 'marksman', 'medic'], boxArena([{ x: 0, z: 40, w: 60, d: 1, h: 5 }], 120)); climb(world, p); until(world, () => up(pals), 8); p.intent.z = 1; p.intent.sprint = true; run(world, 8); const from = { ...p.position };
      p.intent.x = x; p.intent.z = z; run(world, 3.5); expect(flatDistance(p.position, from), `${x},${z}`).toBeGreaterThan(8);
    }
  });
  it('each weapon fights without getting down', () => {
    for (const role of ['guardian', 'duelist', 'assassin', 'marksman', 'mage', 'assault', 'support', 'scout', 'sniper', 'medic']) {
      const { world, p, pals } = setup([role]); climb(world, p); until(world, () => up(pals), 8); const t = dummy(world, 0, 12), c = pals[0]!; t.lock = p; t.awareness.set(p.id, 1); let hits = 0, moving = 0, n = 0; world.events.on('hit', (e) => { if (e.attacker === c && e.target === t) hits++; });
      for (let i = 0; i < 24 * 60; i++) { world.update(1 / 60); if (i % 30 === 0 && c.mount) { n++; if (paceOf(c.mount) > 0.2) moving++; } }
      expect(hits, role).toBeGreaterThan(2); expect(moving / n, role).toBeGreaterThan(0.6); expect(c.mount, role).toBe(c.steed);
    }
  });
  it('heals from the saddle, and leaps off it for what needs its feet, to climb on again', () => {
    const { world, p, party, pals } = setup(['healer']); climb(world, p); until(world, () => up(pals), 8); party.setAbility(pals[0]!, 'healer_mend'); expect(abilities.has('healer_mend')).toBe(true); let used = 0; world.events.on('attackStart', (e) => { if (e.attacker === pals[0] && e.attack === pals[0]!.ability!.attack) used++; });
    p.health = 30; party.order(0); expect(until(world, () => used > 0, 6)).toBe(true); expect(up(pals)).toBe(true);
    const g = setup(['guardian']); climb(g.world, g.p); until(g.world, () => up(g.pals), 8); g.party.setAbility(g.pals[0]!, 'guardian_rush'); const e = dummy(g.world, 0, 9); g.world.setLock(g.p, e); let leapt = false; g.world.events.on('mount', (m) => { if (m.phase === 'leap') leapt = true; }); g.party.order(0); expect(until(g.world, () => leapt, 6)).toBe(true); expect(until(g.world, () => up(g.pals), 9)).toBe(true);
  });
  it('gets down to lift who fell', () => {
    const { world, p, pals } = setup(['guardian', 'medic']); climb(world, p); until(world, () => up(pals), 8); world.damage(pals[0]!, 9999, null); expect(pals[0]!.fallen).toBe(true); expect(until(world, () => pals[0]!.alive, 15)).toBe(true); expect(until(world, () => up(pals), 12)).toBe(true);
  });
  it('goes on foot when its horse is dead, or was never given one', () => {
    const { world, p, party, pals } = setup(['guardian']); const walker = party.add('duelist'); world.damage(pals[0]!.steed!, 9999, null); climb(world, p); run(world, 5); expect(pals[0]!.mount).toBeNull(); expect(walker.mount).toBeNull(); expect(p.mount).toBe(p.steed);
  });
  it('the player and each companion keep to their own mounts', () => { const { world, p, h, pals } = setup(['guardian']); pals[0]!.steed!.position.x = 0.9; pals[0]!.steed!.position.z = 0.3; h.position.x = 1.9; p.press({ type: 'mount' }); run(world, 0.2); expect(p.mount).toBe(h); });
});

describe('orders about riding', () => {
  it('some ride and others do not, until they are called back', () => {
    const { world, p, party, pals } = setup(['guardian', 'marksman']); expect(party.ride([pals[1]!])).toBe(true); expect(until(world, () => pals[1]!.mount !== null, 8)).toBe(true); expect(pals[0]!.mount).toBeNull();
    climb(world, p); until(world, () => up(pals), 8); party.ride([pals[0]!], false); expect(until(world, () => !pals[0]!.mount, 4)).toBe(true); run(world, 3); expect(pals[0]!.mount).toBeNull(); party.recall(); expect(until(world, () => up(pals), 8)).toBe(true);
  });
  it('says no without a mount', () => { const { party } = setup([]); const c = party.add('guardian'); expect(party.ride([c])).toBe(false); });
  it('goes on horseback to where it is told, and waits there', () => { const { world, p, party, pals } = setup(['guardian']); climb(world, p); until(world, () => up(pals), 8); party.assign('move', { at: { x: 0, y: 0, z: 40 } }); run(world, 12); expect(flatDistance(pals[0]!.position, { x: 0, y: 0, z: 40 })).toBeLessThan(3.5); expect(up(pals)).toBe(true); });
  it('gets down to hide behind the cover it was sent to', () => {
    const { world, p, party, pals } = setup(['assault'], boxArena([{ x: 0, z: 25, w: 4, d: 0.6, h: 1.2 }], 60), 'rifle'); climb(world, p); until(world, () => up(pals), 8); party.assign('move', { at: { x: 0, y: 0, z: 24 } }); expect(until(world, () => pals[0]!.cover !== null, 20)).toBe(true); expect(pals[0]!.mount).toBeNull();
  });
});

describe('passing to someone else on horseback', () => {
  it('who was left goes on riding, and the group stays on horseback', () => {
    const { world, p, party, pals } = setup(['guardian', 'marksman']); climb(world, p); until(world, () => up(pals), 8); const to = pals[0]!; party.control(to); run(world, 1); expect(to.mount).toBe(to.steed); expect(p.mount).toBe(p.steed);
    to.intent.z = 1; to.intent.sprint = true; run(world, 6); expect(flatDistance(p.position, to.position)).toBeLessThan(18); to.intent.z = 0; to.intent.sprint = false; run(world, 1.5); to.press({ type: 'mount' }); expect(until(world, () => !p.mount, 5)).toBe(true);
  });
});

it('brains on horseback do the same with the same seed', () => {
  const go = (): string => { const { world, p, pals } = setup(['guardian', 'assault', 'mage']); climb(world, p); spawnEncounter(world, 'open_field', { z: 20 }); spawnEnemy(world, 'bandit', { z: 14 }).awareness.set(p.id, 1); run(world, 12); return JSON.stringify(pals.map((c) => [c.position, c.health])); };
  expect(go()).toBe(go());
});
