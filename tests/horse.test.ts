import { Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { advanceGait, CombatWorld, dutyOf, flatArena, legPhase, mounts, newClock, spawnMount, weapons } from '../src/index.js';
import { createActor } from '../src/three/actor/index.js';

const HERO = { kind: 'character', config: { height: 'medium', bottom: 'pants' } } as const;
function riding(id = 'horse') {
  const world = new CombatWorld({ arena: flatArena() }), player = world.spawn({ team: 'player', height: 1.72, weapon: weapons.get('sword1H') }), horse = spawnMount(world, id, { x: 1.5 }, { owner: player });
  const body = createActor(horse, mounts.get(id).body), hero = createActor(player, HERO as never), advance = (s: number, dt = 1 / 60, each?: () => void): void => { for (let t = 0; t < s - 1e-9; t += dt) { world.update(dt); body.update(dt); hero.update(dt); each?.(); } };
  advance(0.1); player.press({ type: 'mount' }); advance(1); expect(player.mount).toBe(horse); return { world, player, horse, body, hero, advance };
}
const place = (root: Object3D, name: string): Vector3 => root.getObjectByName(name)!.getWorldPosition(new Vector3());

describe('gaits', () => {
  const beats = (gait: number, metres: number): number[] => { const g = { ...newClock(), gait }, out: number[] = []; for (let i = 0; i < 600; i++) advanceGait(g, metres / 60, gait, 1 / 60, (leg) => out.push(leg)); return out; };
  it('lands each foot once per cycle, in the order of the gait', () => {
    expect(beats(0, 1.7).slice(0, 8).join('')).toMatch(/^(0321|3210|2103|1032|0123|1230|2301|3012){2}$/); const run = beats(2, 9), count = [0, 1, 2, 3].map((l) => run.filter((x) => x === l).length); expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1); expect(count[0]).toBeGreaterThan(20);
  });
  it('changes from one gait to another without any foot jumping', () => {
    const g = newClock(); let last = [0, 1, 2, 3].map((l) => legPhase(g.phase, g.gait, l));
    for (let i = 0; i < 400; i++) { advanceGait(g, Math.min(9, 1 + i * 0.05) / 60, i < 60 ? 0 : i < 160 ? 1 : 2, 1 / 60, () => undefined); const now = [0, 1, 2, 3].map((l) => legPhase(g.phase, g.gait, l)); for (let l = 0; l < 4; l++) { let d = Math.abs(now[l]! - last[l]!); d = Math.min(d, 1 - d); expect(d).toBeLessThan(0.08); } last = now; }
  });
});
describe('the horse and who rides it', () => {
  it.each(['horse', 'warhorse'])('sits on the back of the %s, not inside it', (id) => {
    const { player, body, hero } = riding(id), top = body.group.getObjectByName('Corpo')!.localToWorld(new Vector3(0, 11.5 * 0.025, 0)).y, hip = place(hero.group, 'Quadril');
    expect(hip.y - top).toBeGreaterThan(0.05); expect(hip.y - top).toBeLessThan(0.22);
    // the rules agree with what is seen: blows and shots look for the body there
    const feet = hero.group.children.find((o) => o.visible)!; expect(Math.abs(feet.position.y - player.position.y)).toBeLessThan(0.08);
    // knees ahead of the hips and outside the barrel, feet below
    for (const [s, k] of [['D', -1], ['E', 1]] as const) { const knee = hero.group.worldToLocal(place(hero.group, `Canela${s}`)), pelvis = hero.group.worldToLocal(hip.clone()); expect(knee.z - pelvis.z).toBeGreaterThan(0.08); expect((knee.x - pelvis.x) * k).toBeGreaterThan(0.15); }
  });
  it('keeps each hoof still while it is on the ground', () => {
    const { player, horse, body, advance } = riding(); player.intent.z = 1; advance(2.5); let slid = 0, held = 0; const last: (Vector3 | null)[] = [null, null, null, null];
    advance(1.5, 1 / 60, () => ['ET', 'EF', 'DT', 'DF'].forEach((id, leg) => { const at = place(body.group, `Casco${id}`), t = legPhase(horse.ride!.clock.phase, horse.ride!.clock.gait, leg) / dutyOf(horse.ride!.clock.gait), was = last[leg]; if (t > 0.2 && t < 0.55) { if (was) { slid += Math.abs(at.z - was.z); held++; } last[leg] = at; } else last[leg] = null; }));
    // the body does more than 7 cm in each of these frames
    expect(held).toBeGreaterThan(20); expect(slid / held).toBeLessThan(0.02);
  });
  it.each([60, 75, 144])('moves evenly on a screen of %i Hz', (hz) => {
    const { player, horse, body, advance } = riding(); player.intent.z = 1; player.intent.sprint = true; advance(3, 1 / hz); const steps: number[] = []; let z = body.group.position.z;
    advance(0.6, 1 / hz, () => { steps.push(body.group.position.z - z); z = body.group.position.z; }); const mean = steps.reduce((a, b) => a + b) / steps.length; expect(horse.ride!.speed).toBeCloseTo(9);
    expect(mean * hz).toBeCloseTo(9, 0); for (const s of steps) expect(Math.abs(s - mean)).toBeLessThan(mean * 0.06);
  });
  it('glides over the steps of the ground', () => {
    const base = flatArena(), world = new CombatWorld({ arena: { ...base, floor: (_x, z) => Math.max(0, Math.floor(z) * 0.25) } }), c = world.spawn({ team: 'player', position: { z: 0.2 } }); c.intent.z = 1; let y = 0, most = 0, off = 0;
    for (let i = 0; i < 400; i++) { world.update(1 / 144); most = Math.max(most, Math.abs(c.seen.y - y)); y = c.seen.y; off = Math.max(off, Math.abs(c.seen.y - c.position.y)); }
    expect(c.position.y).toBeGreaterThan(1); expect(most).toBeLessThan(0.06); expect(off).toBeLessThan(0.3); c.intent.z = 0; for (let i = 0; i < 60; i++) world.update(1 / 60); expect(c.seen.y).toBeCloseTo(c.position.y, 2);
  });
  it('says when each hoof lands', () => {
    const { world, player, advance } = riding(), legs: number[] = []; world.events.on('hoof', (e) => legs.push(e.leg)); advance(1); expect(legs.length).toBe(0); player.intent.z = 1; advance(3); for (const l of [0, 1, 2, 3]) expect(legs.filter((x) => x === l).length).toBeGreaterThan(3);
  });
  it('lies down when it dies and stays valid', () => {
    const { world, horse, body, advance } = riding(); world.damage(horse, 9999, null); advance(1.5); const p = place(body.group, 'Corpo'); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); expect(body.group.getObjectByName('Corpo')!.getWorldQuaternion(body.group.quaternion.clone()).w).toBeLessThan(0.9);
  });
});
