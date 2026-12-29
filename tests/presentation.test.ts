import { Color, Object3D, PerspectiveCamera, Scene, type Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { attacks, barrage, breath, CombatWorld, effects, flatArena, idleIntent, quake, shot, boxArena, CommandView, Party, spells, swing, weapons, type Arena, type Combatant } from '../src/index.js';
import { createPlayerInput } from '../src/input/index.js';
import { FollowCamera } from '../src/three/camera/index.js';
import type { Actor } from '../src/three/contracts.js';
import { CombatFx, lookOf, LOOKS } from '../src/three/fx/index.js';
import { CombatHud } from '../src/three/hud/index.js';
import { createCommandMode, createCommandScreen } from '../src/three/command/index.js';
import { testAttacks, weapon } from './helpers.js';

/** Just enough DOM for the interface to run. */
class FakeElement extends EventTarget {
  children: FakeElement[] = []; parent: FakeElement | null = null; className = ''; hidden = false; title = ''; type = ''; dataset: Record<string, string> = {}; attributes: Record<string, string> = {}; clientWidth = 800; clientHeight = 600; offsetWidth = 120; private own = '';
  style: Record<string, unknown> = { setProperty(this: Record<string, unknown>, k: string, v: string) { this[k] = v; } };
  constructor(readonly tagName: string, readonly ownerDocument: FakeDocument) { super(); }
  get parentElement(): FakeElement | null { return this.parent; }
  get textContent(): string { return this.own + this.children.map((c) => c.textContent).join(''); } set textContent(v: string) { this.children = []; this.own = v; }
  classList = { toggle: (n: string, on: boolean): void => { const s = new Set(this.className.split(' ').filter(Boolean)); if (on) s.add(n); else s.delete(n); this.className = [...s].join(' '); }, add: (n: string): void => this.classList.toggle(n, true), remove: (n: string): void => this.classList.toggle(n, false), contains: (n: string): boolean => this.className.split(' ').includes(n) };
  append(...list: FakeElement[]): void { for (const e of list) { e.remove(); e.parent = this; this.children.push(e); } }
  insertBefore(e: FakeElement, before: FakeElement | null): void { e.remove(); e.parent = this; const n = before ? this.children.indexOf(before) : -1; this.children.splice(n < 0 ? this.children.length : n, 0, e); }
  get firstChild(): FakeElement | null { return this.children[0] ?? null; }
  closest(): FakeElement | null { return this.dataset['press'] ? this : this.parent?.closest() ?? null; }
  remove(): void { const p = this.parent; if (p) p.children = p.children.filter((c) => c !== this); this.parent = null; }
  setAttribute(k: string, v: string): void { this.attributes[k] = v; }
  getBoundingClientRect(): object { return { left: 0, top: 0, width: 800, height: 600 }; }
}
class FakeDocument extends EventTarget { defaultView = new EventTarget(); hidden = false; pointerLockElement = null; createElement(t: string): FakeElement { return new FakeElement(t, this); } createElementNS(_: string, t: string): FakeElement { return new FakeElement(t, this); } }

const fakeActor = (c: Combatant): Actor => ({ combatant: c, group: new Object3D(), update() {}, strikeSegment(base: Vector3, tip: Vector3) { base.set(c.position.x, 1, c.position.z); tip.set(c.position.x + Math.sin(c.attack?.time ?? 0), 1.2, c.position.z + 1); return true; }, muzzle: (o) => o.set(c.position.x, 1, c.position.z), flash() {}, setOpacity() {}, dispose() {} });

beforeAll(() => {
  for (const a of testAttacks()) attacks.replace(a);
  attacks.replace(swing('p_warned', { windup: 0.5, range: 2, angle: 90, damage: 1, extra: { telegraph: 'parry' } }));
  attacks.replace(quake('p_quake', { windup: 0.4, damage: 1, radius: 6, speed: 8, extra: { telegraph: 'dodge' } }));
  attacks.replace(shot('p_shot', { windup: 0.2, damage: 0.4, count: 3, spread: 12, projectile: { speed: 12, radius: 0.15, life: 2, look: 'venom_big' } }));
  attacks.replace(barrage('p_rain', { windup: 0.2, damage: 0.5, count: 4, scatter: 2, warning: 0.6, zone: { radius: 1.2, duration: 0.5, look: 'fire' } }));
  attacks.replace(breath('p_breath', { windup: 0.3, damage: 0.2, range: 4, angle: 50, seconds: 1, interval: 0.25 }));
  for (const [i, t] of ['weight', 'echo', 'veil', 'bond', 'breath', 'poison', 'unheard-of'].entries()) effects.replace({ id: `p_${t}`, name: t, kind: i % 2 ? 'buff' : 'debuff', tags: [t], duration: 3, ...(t === 'veil' ? { multiply: { visibility: 0 } } : {}), ...(t === 'poison' ? { interval: 0.5, onTick: ({ world, owner, effect }) => world.damage(owner, 1, effect.source) } : {}) });
  spells.replace({ id: 'p_weight', name: 'Peso', mana: 10, castTime: 0.2, cooldown: 1, range: 12, color: '#9a7bd6', onTarget: { name: 'Pesado', effect: 'p_weight' }, onSelf: { name: 'Lastro', effect: 'p_echo' } });
});

/** A noisy fight of 12 seconds with everything on. */
function fight(frame: (world: CombatWorld, player: Combatant, t: number) => void, before: (world: CombatWorld, player: Combatant) => void = () => {}): void {
  const world = new CombatWorld({ arena: flatArena(), seed: 4 }), player = world.spawn({ team: 'players', weapon: weapon('s'), offhand: weapon('sh', {}, { shield: true }), spells: ['p_weight'], stats: { maxHealth: 900 } });
  const foes = [2, 4, 6].map((z, i) => world.spawn({ team: 'enemies', name: `Inimigo ${i}`, position: { x: i - 1, z }, yaw: Math.PI, stats: { maxHealth: i ? 400 : 40 }, brain: { think() {} } })); before(world, player);
  const enemy = ['p_warned', 'p_quake', 'p_shot', 'p_rain', 'p_breath'], tags = [...effects.list()].filter((e) => e.id.startsWith('p_'));
  for (let i = 0; i < 720; i++) {
    for (const [n, f] of foes.entries()) { f.lock = player; if ((i + n * 20) % 70 === 0) f.press({ type: 'attack', attack: enemy[(Math.floor(i / 70) + n) % enemy.length]! }); }
    player.intent = { ...idleIntent(), x: Math.sin(i / 50), z: Math.cos(i / 40), guard: i % 200 > 150 };
    if (i % 23 === 0) player.press({ type: i % 46 ? 'light' : 'heavy' }); if (i % 97 === 0) player.press({ type: i % 2 ? 'jump' : 'dodge' }); if (i % 150 === 0) player.press({ type: 'cast', slot: 0, self: i % 300 === 0 }); if (i === 10) player.press({ type: 'lock' });
    if (i % 60 === 0) world.applyEffect(foes[(i / 60) % 3]!, tags[(i / 60) % tags.length]!.id, player); if (i === 400) world.damageGuard(foes[1]!, 999, player); if (i === 500) world.events.emit('resonance', { target: foes[1]!, by: player, id: 'x', name: 'Queda' });
    world.update(1 / 60); frame(world, player, i / 60);
  }
}

describe('camera', () => {
  it('stays finite and out of walls', () => {
    // wall behind the player, at z = -1.5
    const flat = flatArena(), arena: Arena = { ...flat, clear: (a, b) => a.z > -1.5 && b.z > -1.5 }, camera = new PerspectiveCamera(), follow = new FollowCamera(camera, arena); let first = true;
    fight((_w, player, t) => { if (first) { player.position.z = 0; follow.yaw = 0; first = false; } follow.rotate(Math.sin(t) * 0.02, 0.001); follow.impulse(1, t); follow.fovKick(5); if (player.position.z < -1) player.position.z = 0; follow.update(t % 1 < 0.02 ? 0 : 1 / 60, player); for (const v of [...camera.position.toArray(), camera.fov, follow.yaw]) expect(Number.isFinite(v)).toBe(true); expect(camera.position.y).toBeGreaterThan(-0.3); });
  });
  it('turns to frame the locked target', () => {
    const world = new CombatWorld({ arena: flatArena() }), a = world.spawn({ team: 'a' }), b = world.spawn({ team: 'b', position: { x: 5 } }), follow = new FollowCamera(new PerspectiveCamera(), world.arena); a.lock = b;
    for (let i = 0; i < 120; i++) follow.update(1 / 60, a); expect(follow.yaw).toBeCloseTo(Math.PI / 2, 1);
  });
  it('stops at a wall', () => {
    const world = new CombatWorld({ arena: { ...flatArena(), clear: (_a, b) => b.z > -1 } }), a = world.spawn({ team: 'a' }), camera = new PerspectiveCamera(), follow = new FollowCamera(camera, world.arena);
    for (let i = 0; i < 60; i++) follow.update(1 / 60, a); expect(camera.position.z).toBeGreaterThan(-1);
  });
});

describe('effects and interface', () => {
  it('survive a whole fight and clean up', () => {
    const scene = new Scene(), camera = new PerspectiveCamera(), doc = new FakeDocument(), container = doc.createElement('div'); let fx!: CombatFx, hud!: CombatHud; const actors = new Map<Combatant, Actor>(), texts = new Set<string>(); camera.position.set(0, 3, -6); camera.lookAt(0, 1, 3);
    fight((_w, _p, t) => { fx.update(1 / 60); hud.update(1 / 60); if (Math.floor(t * 60) % 10 === 0) texts.add(container.textContent); }, (world, player) => {
      const look = (c: Combatant): Actor => { let a = actors.get(c); if (!a) actors.set(c, a = fakeActor(c)); return a; };
      fx = new CombatFx(world, scene, look, { camera, player }); hud = new CombatHud({ world, player, camera, actors: look, container: container as unknown as HTMLElement });
    });
    const all = [...texts].join(); expect(all).toContain('Guarda quebrada'); expect(all).toContain('Queda'); expect(all).toContain('Inimigo 1');
    fx.dispose(); hud.dispose(); expect(scene.children).toHaveLength(0); expect(container.children).toHaveLength(0);
  });
  it('finds a look for any name', () => { expect(lookOf('venom_big')).toBe(LOOKS['venom']); expect(lookOf('zzz')).toBe(LOOKS['default']); expect(new Color(lookOf('x').color).r).toBeGreaterThan(0); });
});

describe('touch controls', () => {
  it('moves with one finger, turns with another and presses buttons', () => {
    const doc = new FakeDocument(), host = doc.createElement('div'), canvas = doc.createElement('canvas'); host.append(canvas); const input = createPlayerInput({ element: canvas as unknown as HTMLElement, touch: true, gamepads: () => [] }), world = new CombatWorld({ arena: flatArena() }), c = world.spawn({ team: 'a' }), commands: unknown[] = []; c.press = (x) => { commands.push(x); };
    const f = (t: EventTarget, type: string, pointerId: number, clientX: number, clientY: number): void => { t.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, pointerType: 'touch' })); };
    f(canvas, 'pointerdown', 1, 100, 400); f(canvas, 'pointermove', 1, 100, 300); f(canvas, 'pointerdown', 2, 600, 300); f(canvas, 'pointermove', 2, 640, 300); input.update(1 / 60); input.apply(c, 0, 0);
    expect(input.device).toBe('touch'); expect(c.intent.z).toBeCloseTo(1); expect(input.look.yaw).toBeLessThan(0);
    const light = input.touchButton('light')!; f(light, 'pointerdown', 3, 0, 0); input.update(0.1); f(light, 'pointerup', 3, 0, 0); input.apply(c, 0, 0);
    const lock = input.touchButton('lock')!; f(lock, 'pointerdown', 4, 0, 0); f(lock, 'pointermove', 4, 40, 0); f(lock, 'pointerup', 4, 40, 0); input.apply(c, 0, 0); expect(commands).toEqual([{ type: 'light' }, { type: 'lock', direction: 1 }]);
    f(canvas, 'pointerup', 1, 100, 300); input.update(1 / 60); input.apply(c, 0, 0); expect(c.intent.z).toBeCloseTo(0); input.dispose(); expect(host.children).toHaveLength(1);
  });
});

describe('the view from above', () => {
  const setup = (boxes: { x: number; z: number; w: number; d: number; h: number }[] = []) => {
    const world = new CombatWorld({ arena: boxArena([{ x: 0, z: -24, w: 60, d: 1, h: 9 }, ...boxes]), seed: 5 }), player = world.spawn({ team: 'player', name: 'Cora', height: 1.72, weapon: weapons.get('sword1H') }), party = new Party(world, player); for (const r of ['guardian', 'duelist', 'mage']) party.add(r);
    const still = { think() { /* stands there */ } }, seen = world.spawn({ team: 'enemies', name: 'Visto', height: 1.75, position: { x: 1, z: 7 }, brain: still }), hidden = world.spawn({ team: 'enemies', name: 'Escondido', height: 1.75, position: { x: 0, z: -34 }, yaw: Math.PI, brain: still }); seen.awareness.set(player.id, 1); world.update(1 / 60);
    const doc = new FakeDocument(), container = doc.createElement('div'), canvas = doc.createElement('canvas'), camera = new PerspectiveCamera(50, 800 / 600, 0.1, 300), scene = new Scene(), actors = new Map(world.combatants.map((c) => [c, fakeActor(c)] as const)); camera.position.set(0, 2, -5); camera.lookAt(0, 1, 0);
    const input = createPlayerInput({ element: canvas as unknown as HTMLElement, touch: false, gamepads: () => [] }), hud = new CombatHud({ container: container as unknown as HTMLElement, world, player, camera, actors: (c) => actors.get(c) }), above = createCommandMode({ party, input, camera, scene, element: canvas as unknown as HTMLElement, container: container as unknown as HTMLElement, actors: (c) => actors.get(c), yaw: () => 0, hud });
    const frame = (seconds: number): void => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) { input.update(1 / 60); world.update((1 / 60) * above.update(1 / 60)); camera.position.set(0, 2, -5); camera.lookAt(0, 1, 0); above.draw(1 / 60); } }; return { world, player, party, seen, hidden, doc, container, canvas, camera, scene, actors, input, hud, above, frame };
  };
  const all = (e: FakeElement): FakeElement[] => [e, ...e.children.flatMap(all)];
  it('goes up, slows time almost to a stop, hides who nobody sees and gives everything back', () => {
    const s = setup(), things = s.scene.children.length, group = (c: Combatant): Object3D => s.actors.get(c)!.group; s.above.toggle(); s.frame(0.8); expect(s.camera.position.y).toBeGreaterThan(15); expect(s.above.update(1 / 60)).toBeLessThan(0.08); expect(s.hud.hidden).toBe(true); expect(s.input.commander).toBe(s.above.controls); expect(group(s.seen).visible).toBe(true); expect(group(s.hidden).visible).toBe(false);
    s.above.toggle(); s.frame(0.8); expect(s.camera.position.y).toBeCloseTo(2); expect(s.above.update(1 / 60)).toBeCloseTo(1, 1); expect(s.hud.hidden).toBe(false); expect(s.input.commander).toBeNull(); expect(group(s.hidden).visible).toBe(true); s.above.dispose(); expect(s.scene.children.length).toBeLessThanOrEqual(things); expect(all(s.container).some((e) => e.className.startsWith('gvc'))).toBe(false);
  });
  it('shows what each one was told, and why something was refused', () => {
    const s = setup(); s.above.toggle(); s.frame(0.6); const { view } = s.above; view.select(s.party.companions[0]!); view.aim(s.seen.position, s.seen); view.smart(); s.frame(0.05); const root = all(s.container).find((e) => e.className.startsWith('gvc '))!; expect(root.textContent).toContain('Atacar: Visto'); expect(root.textContent).toContain('Granada');
    expect(all(root).filter((e) => e.className.includes('gvc-tag')).map((e) => e.textContent)).not.toContain('Escondido'); const grenade = all(root).find((e) => e.tagName === 'button' && e.textContent.includes('Granada'))!; grenade.dispatchEvent(new Event('click', { cancelable: true })); s.frame(0.05); expect(view.armed).toBeNull(); expect(all(root).find((e) => e.className === 'note')).toMatchObject({ hidden: false, textContent: 'Sem granadas' });
  });
  it('presses its buttons with the captured mouse', () => { const s = setup(); s.above.toggle(); s.frame(0.6); const flank = all(s.container).find((e) => e.tagName === 'button' && e.textContent.includes('Flanquear'))!; Object.assign(s.doc, { elementFromPoint: () => flank.children[1] }); s.above.controls.button(0, true); expect(s.above.view.armed?.id).toBe('flank'); expect(s.above.view.party.brainOf(s.party.companions[0]!).orders.current).toBeNull(); });
  it('finds people, the ground, and the ground beside a wall', () => {
    const { party, camera, canvas, world, seen } = setup([{ x: 6, z: 3, w: 4, d: 1, h: 1 }]), view = new CommandView(party); view.show(0); view.update(1 / 60); camera.position.set(0, 22, -8); camera.lookAt(0, 0, 3); camera.updateMatrixWorld(); const screen = createCommandScreen(camera, view, canvas as unknown as HTMLElement, world.arena), px = (x: number, y: number, z: number): [number, number] => { const v = camera.position.clone().set(x, y, z).project(camera); return [(v.x * 0.5 + 0.5) * 800, (-v.y * 0.5 + 0.5) * 600]; };
    expect(screen.pick(...px(1, 0.9, 7))?.who).toBe(seen); const g = screen.pick(...px(-6, 0, 9))!; expect(g.who).toBeNull(); expect(g.at.x).toBeCloseTo(-6, 0); expect(g.at.z).toBeCloseTo(9, 0); const w = screen.pick(...px(6, 1, 3))!; expect(w.at.y).toBeCloseTo(0, 1); expect(Math.abs(w.at.z - 3)).toBeGreaterThan(0.5);
  });
});
