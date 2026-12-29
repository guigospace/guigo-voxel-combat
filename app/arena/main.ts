/** The playable arena: choose weapon, magic and opponents, and fight. Also the example of how a game puts the modules together. */
import * as THREE from 'three';
import { createCollisionWorld, createTerrain, resolveScene } from 'guigo-voxel-world-creator';
import { createAtmosphere, createWorldView } from 'guigo-voxel-world-creator/render';
import { CombatWorld, coverMapOf, createMagicSystem, createSummoner, decoyOwner, encounters, enemies, spawnEncounter, spells, weapons, type Arena, type BodySpec, type Combatant, type Loadout } from '../../src/index.js';
import { createPlayerInput } from '../../src/input/index.js';
import { createSceneryArena } from '../../src/scenery/index.js';
import { CameraTuner, CombatFx, CombatHud, CombatSound, createActor, FollowCamera, loadCameraOptions, type Actor } from '../../src/three/index.js';
import { createPlace } from './place.js';

/** Phones draw less: no distant trees, smaller shadows. */
const PHONE = matchMedia('(pointer: coarse)').matches;
const HERO: BodySpec = { kind: 'character', config: { height: 'medium', hair: 'highPonytail', hairColor: '7A3B2E', outfit: 'adventurer', top: 'tunic', topColor1: '3F7D3A', topColor2: 'A8282C', bottom: 'pants', bottomColor1: '4A3B33', bottomColor2: '4A3B33', shoes: 'boots', shoeColor: '8B5A2B', gloves: 'bracers', gloveColor: '8B5A2B', headwear: 'none' } };
const HERO_HEIGHT = 1.72, SPELLS = ['weight', 'echo', 'veil', 'bond', 'breath'];

const game = document.querySelector<HTMLElement>('#game')!, menu = document.querySelector<HTMLElement>('#menu')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.25 : 1.75)); game.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
const resize = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
await new Promise((r) => setTimeout(r, 30));   // lets the loading text appear

/** The open court, and the one with things to hide behind for gunfights. Each is made the first time it is needed. */
const places = new Map<boolean, { view: ReturnType<typeof createWorldView>; arena: Arena }>();
function placeFor(barricaded: boolean): { view: ReturnType<typeof createWorldView>; arena: Arena } {
  let p = places.get(barricaded); if (p) return p;
  const made = createPlace(barricaded), resolved = resolveScene(made), terrain = createTerrain(resolved.terrain!.spec), solids = createCollisionWorld(resolved.models);
  places.set(barricaded, p = { view: createWorldView(made, { instanceFrom: 1, wind: 0.01, ...(PHONE ? { backdrop: false } : {}) }), arena: createSceneryArena({ terrain, solids, bounds: { x: 0, z: 0, radius: 26 } }) });
  scene.add(p.view.group); if (barricaded) coverMapOf(p).near({ x: 0, y: 5, z: 0 }, 18, Infinity); return p;
}
const gunfight = (encounter: string): boolean => encounters.get(encounter).enemies.some(({ enemy }) => ['gunner', 'dummy'].includes(enemies.get(enemy).brain));
const doc = createPlace(); let { view, arena } = placeFor(true);
const air = createAtmosphere(scene, { ...doc.weather, renderer, shadowReach: 26, shadowMapSize: PHONE ? 1024 : 2048, lamps: () => view.lights() });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const input = createPlayerInput({ element: renderer.domElement, touch: 'auto' }); input.enabled = false;

interface Choice { weapon: string; second: string; shield: boolean; spells: string[]; encounter: string; mute: boolean }
let choice: Choice = { weapon: 'rifle', second: 'sword1H', shield: true, spells: SPELLS.slice(0, 4), encounter: 'gun_gang', mute: false };

interface Fight { world: CombatWorld; player: Combatant; follow: FollowCamera; fx: CombatFx; hud: CombatHud; sound: CombatSound; actors: Map<Combatant, Actor>; gone: { actor: Actor; age: number }[]; over: number; }
let fight: Fight | null = null;
const CAMERA_KEY = 'gvc-arena-camera'; let tuner: CameraTuner | null = null;
const makeTuner = (follow: FollowCamera): CameraTuner => new CameraTuner(follow, { container: document.body, storage: CAMERA_KEY, onOpen(open) { document.body.classList.toggle('tuning', open); if (open) { if (document.pointerLockElement) document.exitPointerLock(); } else if (fight && menu.hidden && !PHONE) input.capture(); } });
input.onView = (action) => { if (!fight || !tuner) return; if (action === 'camera') tuner.open = !tuner.open; else { fight.follow.options.side *= -1; tuner.refresh(); } };

function begin(): void {
  end();
  ({ view, arena } = placeFor(gunfight(choice.encounter))); for (const p of places.values()) p.view.group.visible = p.view === view;
  const world = new CombatWorld({ arena, seed: Date.now() }), actors = new Map<Combatant, Actor>(), gone: Fight['gone'] = [], lookup = (c: Combatant): Actor | undefined => actors.get(c);
  const bodyOf = (c: Combatant): BodySpec => { const owner = decoyOwner(c); return owner ? bodyOf(owner) : c.kind && enemies.has(c.kind) ? enemies.get(c.kind).body : HERO; };
  world.events.on('spawn', ({ combatant }) => { const a = createActor(combatant, bodyOf(combatant)); actors.set(combatant, a); scene.add(a.group); });
  world.events.on('remove', ({ combatant }) => { const a = actors.get(combatant); if (a) { actors.delete(combatant); scene.remove(a.group); a.dispose(); } });
  world.use(createMagicSystem()); world.summoner = createSummoner(world);
  const shield = weapons.get('shield'), set = (id: string): Loadout => { const weapon = weapons.get(id); return { weapon, offhand: choice.shield && weapon.hands === 'one' ? shield : null }; };
  const player = world.spawn({ team: 'player', name: 'Você', position: { x: 0, y: 5, z: -8 }, height: HERO_HEIGHT, loadout: [set(choice.weapon), ...(choice.second && choice.second !== choice.weapon ? [set(choice.second)] : [])], spells: choice.spells, grenades: 4 });
  spawnEncounter(world, choice.encounter, { x: 0, y: 5, z: 4 });
  world.events.on('death', ({ combatant }) => { if (combatant !== player) world.after(4, () => world.remove(combatant)); });
  const follow = new FollowCamera(camera, arena, { ...loadCameraOptions(CAMERA_KEY), reducedMotion }); tuner ? tuner.attach(follow) : tuner = makeTuner(follow); follow.snap(player); follow.listen(world, player);
  const fx = new CombatFx(world, scene, lookup, { camera, player, reducedMotion });
  const hud = new CombatHud({ world, player, camera, actors: lookup, container: game, input, accessibility: { reducedMotion } });
  const sound = new CombatSound(world, () => ({ position: player.position, yaw: follow.yaw, combatant: player }), { muted: choice.mute });
  fight = { world, player, follow, fx, hud, sound, actors, gone, over: 0 };
  if (player.gun) follow.pitch = -0.08;
  menu.hidden = true; input.reset(); input.enabled = true;
}
function end(): void {
  if (!fight) return;
  for (const part of [fight.fx, fight.hud, fight.sound, fight.follow]) (part as { dispose?(): void }).dispose?.();
  for (const a of fight.actors.values()) { scene.remove(a.group); a.dispose(); }
  if (tuner) tuner.open = false;
  fight = null;
}

function showMenu(title = 'Arena', lead = 'Escolha como lutar.', paused = false): void {
  if (tuner) tuner.open = false; input.enabled = false; if (document.pointerLockElement) document.exitPointerLock();
  const pick = (type: string, name: string, items: readonly { id: string; name: string }[], on: (id: string) => boolean): string => `<div class="picks">${items.map((i) => `<label><input type="${type}" name="${name}" value="${i.id}"${on(i.id) ? ' checked' : ''}><span>${i.name}</span></label>`).join('')}</div>`;
  menu.innerHTML = `<form><h1>${title}</h1><p class="lead">${lead}</p>
    <fieldset><legend>Arma</legend>${pick('radio', 'weapon', weapons.list(), (id) => id === choice.weapon)}</fieldset>
    <fieldset><legend>Segunda arma</legend>${pick('radio', 'second', [{ id: '', name: 'Nenhuma' }, ...weapons.list()], (id) => id === choice.second)}</fieldset>
    <fieldset><legend>Outra mão</legend>${pick('checkbox', 'shield', [{ id: 'yes', name: 'Escudo' }], () => choice.shield)}</fieldset>
    <fieldset><legend>Magias (até 4)</legend>${pick('checkbox', 'spell', SPELLS.map((id) => spells.get(id)), (id) => choice.spells.includes(id))}</fieldset>
    <fieldset><legend>Adversários</legend>${pick('radio', 'encounter', encounters.list(), (id) => id === choice.encounter)}</fieldset>
    <div class="row">${paused ? '<button type="button" class="resume">Continuar</button>' : ''}<button type="submit">${paused ? 'Nova luta' : 'Lutar'}</button><label><input type="checkbox" name="mute"${choice.mute ? ' checked' : ''}> Sem som</label></div></form>`;
  menu.hidden = false;
  const form = menu.querySelector('form')!;
  form.querySelector('.resume')?.addEventListener('click', () => { menu.hidden = true; input.enabled = true; if (!PHONE) input.capture(); });
  const refresh = (): void => {
    const data = new FormData(form), picked = data.getAll('spell') as string[], shield = form.querySelector<HTMLInputElement>('[name=shield]')!;
    shield.disabled = ![data.get('weapon'), data.get('second')].some((id) => id && weapons.get(id as string).hands === 'one');
    for (const box of form.querySelectorAll<HTMLInputElement>('[name=spell]')) box.disabled = picked.length >= 4 && !box.checked;
  };
  form.addEventListener('change', refresh); refresh();
  form.addEventListener('submit', (e) => {
    e.preventDefault(); const data = new FormData(form);
    choice = { weapon: data.get('weapon') as string, second: (data.get('second') as string | null) ?? '', shield: form.querySelector<HTMLInputElement>('[name=shield]')!.checked, spells: data.getAll('spell') as string[], encounter: data.get('encounter') as string, mute: data.has('mute') };
    begin(); if (!PHONE) input.capture();
  });
}

let seconds = 0;
function frame(dt: number): void {
  seconds += dt;
  if (fight) {
    const { world, player, follow, fx, hud, sound, actors } = fight;
    input.update(dt); follow.rotate(input.look.yaw, input.look.pitch); input.apply(player, follow.yaw, follow.pitch, follow.aim(player));
    if ((menu.hidden || fight.over) && !tuner?.frozen) world.update(dt);
    for (const a of actors.values()) a.update(dt);
    follow.update(dt, player); const own = actors.get(player); if (own) own.group.visible = !follow.firstPerson; fx.update(dt); hud.update(dt); (sound as { update?(s: number): void }).update?.(dt);
    const won = !world.combatants.some((c) => c.alive && c.team === 'enemies') && !world.combatants.some((c) => c.kind === 'dummy');
    if ((won || !player.alive) && menu.hidden && (fight.over += dt) > 2.5) showMenu(won ? 'Vitória' : 'Você caiu', won ? 'Tente outra arma ou um encontro mais difícil.' : 'Observe o brilho antes do golpe: ele diz se dá para aparar.');
  } else { const a = seconds * 0.05; camera.position.set(Math.sin(a) * 13.5, 10.5, Math.cos(a) * 13.5); camera.lookAt(0, 6, 0); }
  const centre = fight?.player.position ?? { x: 0, y: 5, z: 0 };
  air.update(dt, camera, centre); view.setWind(air.wind); view.update(camera, seconds); renderer.render(scene, camera);
}
// leaving pointer lock pauses
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && fight && !fight.over && menu.hidden && !tuner?.open) showMenu('Pausa', 'Continue de onde parou ou comece outra luta.', true); });
// touch has no Esc
const pause = document.createElement('button'); pause.id = 'pause'; pause.type = 'button'; pause.setAttribute('aria-label', 'Pausar'); pause.textContent = 'II'; document.body.append(pause);
pause.addEventListener('click', () => { if (fight && !fight.over && menu.hidden) showMenu('Pausa', 'Continue de onde parou ou comece outra luta.', true); });
const tune = document.createElement('button'); tune.id = 'tune'; tune.type = 'button'; tune.textContent = 'Câmera'; document.body.append(tune); tune.addEventListener('click', () => { if (fight && menu.hidden && tuner) tuner.open = !tuner.open; });
let last = performance.now();
renderer.setAnimationLoop((now) => { frame(Math.min((now - last) / 1000, 0.1)); last = now; });
showMenu();

/** For automated checks: `arena.start({ weapon: 'axe2H', encounter: 'wolf_pack' })`, `arena.advance(2)`. */
Object.assign(window, { arena: {
  start(c: Partial<Choice>) { choice = { ...choice, ...c }; begin(); }, stop() { renderer.setAnimationLoop(null); },
  advance(s: number, step?: () => void) { for (let i = 0; i < s * 60; i++) { step?.(); frame(1 / 60); } }, get fight() { return fight; }, get tuner() { return tuner; }, input, renderer, scene, camera,
} });
