/** The playable arena: choose weapon, magic and opponents, and fight. Also the example of how a game puts the modules together. */
import * as THREE from 'three';
import { createCollisionWorld, createTerrain, resolveScene } from 'guigo-voxel-world-creator';
import { createAtmosphere, createWorldView, createWorldViewAsync } from 'guigo-voxel-world-creator/render';
import { abilities, abilitiesOf, CombatWorld, GUN_ROLES, conditions, coverMapOf, createMagicSystem, createSummoner, decoyOwner, encounters, enemies, leaderOptions, mounts, Party, PartySwitcher, postures, responses, roles, RULE_ADVICE, ruleFits, spawnEncounter, spawnMount, spells, weapons, type Arena, type BodySpec, type Combatant, type Loadout, type Rule } from '../../src/index.js';
import { ControlsPanel, createPlayerInput, keyName, loadBindings } from '../../src/input/index.js';
import { createSceneryArena } from '../../src/scenery/index.js';
import { Arsenal, CameraTuner, CombatFx, CombatHud, CombatSound, createActor, createCommandMode, FollowCamera, loadCameraOptions, type Actor, type CameraView, type CommandMode } from '../../src/three/index.js';
import { createCountry, createField, createPlace, FIELD, ROAM } from './place.js';

/** Phones draw less: no distant trees, smaller shadows. */
const PHONE = matchMedia('(pointer: coarse)').matches;
const HERO: BodySpec = { kind: 'character', config: { height: 'medium', hair: 'highPonytail', hairColor: '7A3B2E', outfit: 'adventurer', top: 'tunic', topColor1: '3F7D3A', topColor2: 'A8282C', bottom: 'pants', bottomColor1: '4A3B33', bottomColor2: '4A3B33', shoes: 'boots', shoeColor: '8B5A2B', gloves: 'bracers', gloveColor: '8B5A2B', headwear: 'none' } };
const HERO_NAME = 'Cora', HERO_HEIGHT = 1.72, SPELLS = ['weight', 'echo', 'veil', 'bond', 'breath'];

const game = document.querySelector<HTMLElement>('#game')!, menu = document.querySelector<HTMLElement>('#menu')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.25 : 1.75)); game.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
const resize = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
await new Promise((r) => setTimeout(r, 30));   // lets the loading text appear

/** The meadow, the open court, and the one with things to hide behind for gunfights. Each is made the first time it is needed. */
type Place = 'court' | 'barricaded' | 'field' | 'country';
/** Not a fight: a big map to ride, try the weapons and adjust the camera. */
const FREE = 'free_roam'; encounters.replace({ id: FREE, name: 'Mapa aberto, sem inimigos', enemies: [] });
const places = new Map<Place, { view: ReturnType<typeof createWorldView>; arena: Arena }>();
const viewOptions = (kind: Place): Parameters<typeof createWorldView>[1] => ({ instanceFrom: 1, wind: 0.01, ...(kind === 'country' ? { detail: 0.6 } : {}), ...(PHONE ? { backdrop: false } : {}) });
/** The big map takes a while: it is made little by little, telling how far it is. */
async function prepare(kind: Place, tell: (part: number) => void): Promise<void> {
  if (kind !== 'country' || places.has(kind)) return; tell(0); await new Promise((r) => setTimeout(r, 40)); const made = createCountry();
  placeFor(kind, made, await createWorldViewAsync(made, { ...viewOptions(kind), budgetMs: 40, onProgress: ({ done, total }) => tell(done / Math.max(1, total)) }));
}
function placeFor(kind: Place, ready?: ReturnType<typeof createCountry>, drawn?: ReturnType<typeof createWorldView>): { view: ReturnType<typeof createWorldView>; arena: Arena } {
  let p = places.get(kind); if (p) return p; const barricaded = kind === 'barricaded';
  const made = ready ?? (kind === 'country' ? createCountry() : kind === 'field' ? createField() : createPlace(barricaded)), resolved = resolveScene(made), terrain = createTerrain(resolved.terrain!.spec), solids = createCollisionWorld(resolved.models);
  places.set(kind, p = { view: drawn ?? createWorldView(made, viewOptions(kind)), arena: createSceneryArena({ terrain, solids, bounds: { x: 0, z: 0, radius: kind === 'country' ? ROAM : kind === 'field' ? FIELD : 26 } }) });
  scene.add(p.view.group); if (barricaded) coverMapOf(p).near({ x: 0, y: 5, z: 0 }, 18, Infinity); return p;
}
const ON_FIELD = new Set(['open_field', 'riders', 'cavalry', 'gun_riders', 'wolf_riders', 'sky_riders']);
const placeOf = (encounter: string): Place => (encounter === FREE ? 'country' : ON_FIELD.has(encounter) ? 'field' : gunfight(encounter) ? 'barricaded' : 'court');
const gunfight = (encounter: string): boolean => encounters.get(encounter).enemies.some(({ enemy }) => ['gunner', 'dummy'].includes(enemies.get(enemy).brain));
const doc = createPlace(); let { view, arena } = placeFor('barricaded');
const air = createAtmosphere(scene, { ...doc.weather, renderer, shadowReach: 26, shadowMapSize: PHONE ? 1024 : 2048, lamps: () => view.lights() });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const input = createPlayerInput({ element: renderer.domElement, touch: 'auto' }); input.enabled = false;
const KEYS_KEY = 'gvc-arena-keys'; Object.assign(input.bindings, loadBindings(KEYS_KEY)); input.rebind(); const keys = new ControlsPanel(input, { container: document.body, storage: KEYS_KEY });

interface Choice { weapon: string; second: string; shield: boolean; spells: string[]; mount: string; ridden: boolean; encounter: string; mute: boolean; role: string; ability: string; posture: string; rules: Rule[]; allies: Ally[] }
/** A companion; without `role`, the place is empty. */
interface Ally { role: string; ability: string; posture: string; rules?: Rule[] }
const ally = (role: string, ability: string, posture = 'balanced'): Ally => ({ role, ability, posture });
let choice: Choice = { role: 'duelist', ability: 'duelist_flash', posture: 'balanced', rules: [], allies: [ally('guardian', 'guardian_rush'), ally('assassin', 'assassin_ambush'), ally('healer', 'healer_mend', 'support')], weapon: 'sword1H', second: 'rifle', shield: true, spells: SPELLS.slice(0, 4), mount: 'horse', ridden: true, encounter: 'great_battle', mute: false };

/** Whole groups to start from. */
const KITS: readonly { name: string; choice: Partial<Choice> }[] = [
  { name: 'Armas de fogo', choice: { weapon: 'rifle', second: 'pistol', shield: false, role: 'assault', ability: 'assault_grenade', posture: 'balanced', allies: [ally('support', 'support_barrage'), ally('scout', 'scout_spot'), ally('medic', 'medic_kit')], encounter: 'gun_war' } },
  { name: 'Armas de fogo, de longe', choice: { weapon: 'sniper', second: 'smg', shield: false, role: 'sniper', ability: 'sniper_dead_eye', posture: 'support', allies: [ally('assault', 'assault_storm'), ally('demolisher', 'demolisher_flush'), ally('medic', 'medic_screen')], encounter: 'gun_war' } },
  { name: 'Espadas e magia', choice: { weapon: 'sword1H', second: 'rifle', shield: true, role: 'duelist', ability: 'duelist_flash', posture: 'balanced', allies: [ally('guardian', 'guardian_rush'), ally('assassin', 'assassin_ambush'), ally('healer', 'healer_mend', 'support')], encounter: 'great_battle' } },
];

interface Fight { world: CombatWorld; /** Who is being played now, and who the menu calls "você". */ player: Combatant; hero: Combatant; party: Party; switcher: PartySwitcher; /** The view from above. */ above: CommandMode; follow: FollowCamera; fx: CombatFx; hud: CombatHud; sound: CombatSound; actors: Map<Combatant, Actor>; gone: { actor: Actor; age: number }[]; over: number; }
let fight: Fight | null = null;
const CAMERA_KEY = 'gvc-arena-camera'; let tuner: CameraTuner | null = null;
/** How the sides are told apart, kept in the browser. */
const LOOK_KEY = 'gvc-arena-look', look = { outline: true, softness: 35, marks: true }; try { const v = JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') as Partial<typeof look>; if (typeof v.outline === 'boolean') look.outline = v.outline; if (typeof v.marks === 'boolean') look.marks = v.marks; if (typeof v.softness === 'number' && v.softness >= 0 && v.softness <= 100) look.softness = v.softness; } catch { /* nothing saved */ }
const setLook = (change: Partial<typeof look>): void => { Object.assign(look, change); if (fight) Object.assign(fight.fx.options, { outline: look.outline, marks: look.marks, softness: look.softness / 100 }); try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch { /* private window */ } };
const LOOK_PANEL = { name: 'Aliados e inimigos', settings: [
  { label: 'Linha em volta dos personagens', get: () => look.outline, set: (v: number | boolean) => setLook({ outline: Boolean(v) }) },
  { label: 'Suavidade da linha', min: 0, max: 100, step: 5, unit: '%', get: () => look.softness, set: (v: number | boolean) => setLook({ softness: Number(v) }) },
  { label: 'Marcas no chão', get: () => look.marks, set: (v: number | boolean) => setLook({ marks: Boolean(v) }) },
] };
/** First or third person, kept in the browser. */
const VIEW_KEY = 'gvc-arena-view'; let eyes: CameraView = 'third'; try { if (localStorage.getItem(VIEW_KEY) === 'first') eyes = 'first'; } catch { /* nothing saved */ }
const setView = (v: CameraView): void => { eyes = v; if (fight) fight.follow.view = v; try { localStorage.setItem(VIEW_KEY, v); } catch { /* private window */ } };
const makeTuner = (follow: FollowCamera): CameraTuner => new CameraTuner(follow, { container: document.body, storage: CAMERA_KEY, extra: LOOK_PANEL, onOpen(open) { document.body.classList.toggle('tuning', open); if (open) { if (document.pointerLockElement) document.exitPointerLock(); } else if (fight && menu.hidden && !PHONE) input.capture(); } });
input.onOrder = (n) => { if (fight && !fight.over) fight.party.order(n); };
input.onView = (action) => { if (!fight || !tuner) return; if (action === 'command') { if (menu.hidden && !fight.over && !tuner.open && !arsenal.open) fight.above.toggle(); } else if (action === 'arsenal') { if (menu.hidden && !fight.over) arsenal.open = true; } else if (action === 'camera') tuner.open = !tuner.open; else if (action === 'view') { if (menu.hidden && !fight.above.open) setView(fight.follow.toggleView()); } else { fight.follow.options.side *= -1; tuner.refresh(); } };

const carried = (): Loadout[] => [choice.weapon, ...(choice.second && choice.second !== choice.weapon ? [choice.second] : [])].map((id) => { const weapon = weapons.get(id); return { weapon, offhand: choice.shield && weapon.hands === 'one' ? weapons.get('shield') : null }; });
/** Changes asked in the middle of the fight, made as soon as the character is free to. */
const wanted = new Map<number, Loadout>(); /** Gave up the second weapon. */ let single = false; /** Who is changing weapons. */ let dressing: Combatant | null = null;
const arsenal = new Arsenal({
  container: document.body, player: () => fight?.player ?? null, closes: (code) => input.bindings.keyboard.arsenal?.includes(code) === true,
  equip(slot, set) { if (!fight) return; single = false; dressing = fight.player; if (!fight.world.equip(fight.player, set, slot)) wanted.set(slot, set); if (fight.player !== fight.hero) return; if (slot === 0) choice.weapon = set.weapon!.id; else choice.second = set.weapon!.id; if (set.weapon!.hands === 'one') choice.shield = Boolean(set.offhand); },
  onOpen(open) { input.enabled = !open && menu.hidden; if (open) { if (document.pointerLockElement) document.exitPointerLock(); } else if (fight && menu.hidden && !PHONE) input.capture(); },
});

function begin(): void {
  end();
  ({ view, arena } = placeFor(placeOf(choice.encounter))); for (const p of places.values()) p.view.group.visible = p.view === view;
  const world = new CombatWorld({ arena, seed: Date.now() }), actors = new Map<Combatant, Actor>(), gone: Fight['gone'] = [], lookup = (c: Combatant): Actor | undefined => actors.get(c);
  const bodyOf = (c: Combatant): BodySpec => { const owner = decoyOwner(c); return owner ? bodyOf(owner) : c.party && c !== player && roles.has(c.role) ? roles.get(c.role).body : c.ride ? c.ride.definition.body : c.kind && enemies.has(c.kind) ? enemies.get(c.kind).body : HERO; };
  world.events.on('spawn', ({ combatant }) => { const a = createActor(combatant, bodyOf(combatant)); actors.set(combatant, a); scene.add(a.group); });
  world.events.on('remove', ({ combatant }) => { const a = actors.get(combatant); if (a) { actors.delete(combatant); scene.remove(a.group); a.dispose(); } });
  world.use(createMagicSystem()); world.summoner = createSummoner(world);
  // who comes armed for a gunfight brings what it asks for: health in blocks, bandages and smoke
  const armed = Boolean(weapons.get(choice.weapon).gun) || GUN_ROLES.some((r) => r.id === choice.role), field = armed ? { blocks: 4, bandages: 2, smokes: 1 } : {};
  const player = world.spawn({ team: 'player', name: HERO_NAME, position: { x: 0, y: 5, z: -8 }, height: HERO_HEIGHT, loadout: carried(), spells: choice.spells, grenades: 4, ...field, ...leaderOptions(choice.role), ability: abilities.get(choice.ability) });
  const party = new Party(world, player); for (const a of choice.allies) if (a.role) party.add(a.role, { ability: a.ability, posture: a.posture, rules: a.rules ?? [], ...(choice.mount && choice.ridden ? { mount: choice.mount } : {}) }); party.setPosture(player, choice.posture); party.setRules(player, choice.rules);
  const switcher = new PartySwitcher(party, input);
  world.events.on('control', ({ combatant }) => { if (!fight) return; fight.player = combatant; follow.follow(combatant); hud.follow(combatant); fx.options.player = combatant; input.stand(); });
  if (choice.mount) spawnMount(world, choice.mount, { x: 2, y: 5, z: -8.6 }, { owner: player });
  spawnEncounter(world, choice.encounter, { x: 0, y: 5, z: 4 });
  world.events.on('death', ({ combatant }) => { if (combatant !== player && !combatant.party) world.after(4, () => world.remove(combatant)); });
  const follow = new FollowCamera(camera, arena, { ...loadCameraOptions(CAMERA_KEY), reducedMotion }); tuner ? tuner.attach(follow) : tuner = makeTuner(follow); follow.view = eyes; follow.snap(player); follow.listen(world, player);
  const fx = new CombatFx(world, scene, lookup, { camera, player, reducedMotion, outline: look.outline, marks: look.marks, softness: look.softness / 100 });
  const hud = new CombatHud({ world, player, camera, actors: lookup, container: game, input, party, switcher, accessibility: { reducedMotion } });
  const sound = new CombatSound(world, () => { const c = fight?.player ?? player; return { position: c.position, yaw: follow.yaw, combatant: c }; }, { muted: choice.mute });
  const above = createCommandMode({ party, input, camera, scene, element: renderer.domElement, container: game, actors: lookup, yaw: () => follow.yaw, hud, reducedMotion });
  fight = { world, player, hero: player, party, switcher, above, follow, fx, hud, sound, actors, gone, over: 0 };
  if (player.gun) follow.pitch = -0.08;
  menu.hidden = true; input.reset(); input.enabled = true;
}
function end(): void {
  if (!fight) return;
  for (const part of [fight.above, fight.fx, fight.hud, fight.sound, fight.follow]) (part as { dispose?(): void }).dispose?.();
  for (const a of fight.actors.values()) { scene.remove(a.group); a.dispose(); }
  if (tuner) tuner.open = false;
  arsenal.open = false; wanted.clear(); single = false; fight = null;
}

/** Three rows of "Se… então…"; a condition without a possible response never shows. */
function rulesEditor(root: HTMLDetailsElement, role: () => string): { root: HTMLElement; get(): Rule[]; set(rules: readonly Rule[]): void } {
  const rows = [...root.querySelectorAll<HTMLElement>('.rule')].map((el) => ({ when: el.querySelector<HTMLSelectElement>('[name=when]')!, then: el.querySelector<HTMLSelectElement>('[name=then]')! }));
  const get = (): Rule[] => rows.filter((r) => r.when.value).map((r) => ({ when: r.when.value, then: r.then.value }));
  const show = (): void => { const n = get().length; root.querySelector('summary')!.textContent = n ? `Regras: ${n}` : 'Regras: nenhuma'; };
  const answers = (r: typeof rows[number], then = r.then.value): void => { const fit = responses.list().filter((x) => ruleFits(r.when.value, x.id)); r.then.disabled = !fit.length; r.then.replaceChildren(...(fit.length ? fit.map((x) => new Option(x.name, x.id, false, x.id === then)) : [new Option('—', '')])); };
  const set = (rules: readonly Rule[]): void => { rows.forEach((r, i) => { r.when.value = rules[i]?.when ?? ''; answers(r, rules[i]?.then); }); show(); };
  for (const r of rows) { r.when.replaceChildren(new Option('(sem regra)', ''), ...conditions.list().map((c) => new Option(c.name, c.id))); r.when.addEventListener('change', () => { answers(r); show(); }); }
  root.querySelector('button')!.addEventListener('click', () => set(RULE_ADVICE[role()] ?? [])); set([]); return { root, get, set };
}

function showMenu(title = 'Arena', lead = 'Escolha como lutar.', paused = false): void {
  if (tuner) tuner.open = false; arsenal.open = false; input.enabled = false; if (document.pointerLockElement) document.exitPointerLock();
  const pick = (type: string, name: string, items: readonly { id: string; name: string }[], on: (id: string) => boolean): string => `<div class="picks">${items.map((i) => `<label><input type="${type}" name="${name}" value="${i.id}"${on(i.id) ? ' checked' : ''}><span>${i.name}</span></label>`).join('')}</div>`;
  const options = (items: readonly { id: string; name: string }[], on: string): string => items.map((i) => `<option value="${i.id}"${i.id === on ? ' selected' : ''}>${i.name}</option>`).join('');
  const member = (label: string, role: string, ability: string, posture: string, fixed = false, optional = false): string => `<div class="member"><b>${label}</b><select name="role" aria-label="Papel: ${label}"${fixed ? ' disabled' : ''}>${options([...(optional ? [{ id: '', name: 'Ninguém' }] : []), ...roles.list().map((r) => ({ id: r.id, name: !optional ? r.name : `${r.name} (${r.companion})` }))], role)}</select><select name="ability" aria-label="Habilidade: ${label}">${options(abilitiesOf(role), ability)}</select><select name="posture" aria-label="Postura: ${label}"${optional ? '' : ' title="Como luta enquanto você joga com outra pessoa"'}>${options(postures.list(), posture)}</select><small></small><details class="rules"><summary></summary><p>Vale a primeira regra que acontecer e puder ser cumprida.${optional ? '' : ' As suas valem enquanto você joga com outra pessoa.'}</p>${[1, 2, 3].map((n) => `<div class="rule"><span>Se</span><select name="when" aria-label="Condição da regra ${n}: ${label}"></select><span>então</span><select name="then" aria-label="Resposta da regra ${n}: ${label}"></select></div>`).join('')}<button type="button">Usar a sugestão para este papel</button></details></div>`;
  menu.innerHTML = `<form><h1>${title}</h1><p class="lead">${lead}</p>${paused ? '' : `
    <fieldset class="kits"><legend>Grupos prontos</legend>${KITS.map((k, i) => `<button type="button" value="${i}">${k.name}</button>`).join('')}<small>Preenchem as armas, os papéis e os adversários abaixo. Depois, mude o que quiser.</small></fieldset>`}
    <fieldset><legend>Arma</legend>${pick('radio', 'weapon', weapons.list(), (id) => id === choice.weapon)}</fieldset>
    <fieldset><legend>Segunda arma</legend>${pick('radio', 'second', [{ id: '', name: 'Nenhuma' }, ...weapons.list()], (id) => id === choice.second)}</fieldset>
    <fieldset><legend>Outra mão</legend>${pick('checkbox', 'shield', [{ id: 'yes', name: 'Escudo' }], () => choice.shield)}</fieldset>
    <fieldset><legend>Magias (até 4)</legend>${pick('checkbox', 'spell', SPELLS.map((id) => spells.get(id)), (id) => choice.spells.includes(id))}</fieldset>
    <fieldset><legend>Montaria</legend>${pick('radio', 'mount', [{ id: '', name: 'Nenhuma' }, ...mounts.list().filter((m) => !enemies.list().some((e) => e.mount === m.id))], (id) => id === choice.mount)}<label class="with"><input type="checkbox" name="ridden" ${choice.ridden ? 'checked' : ''}> Uma para cada aliado: montam e descem com você</label></fieldset>
    <fieldset class="team"><legend>Você e o grupo</legend>${member(HERO_NAME, choice.role, choice.ability, choice.posture)}${choice.allies.map((a, i) => member(`Aliado ${i + 1}`, a.role, a.ability, a.posture, paused, true)).join('')}</fieldset>
    <fieldset><legend>Adversários</legend>${pick('radio', 'encounter', encounters.list(), (id) => id === choice.encounter)}</fieldset>
    <div class="row">${paused ? '<button type="button" class="resume">Continuar</button>' : ''}<button type="submit">${paused ? 'Nova luta' : 'Lutar'}</button><button type="button" class="keys">Configurar botões</button><button type="button" class="camera">Ajustar câmera e linha</button><label><input type="checkbox" name="mute"${choice.mute ? ' checked' : ''}> Sem som</label></div></form>`;
  menu.hidden = false;
  const form = menu.querySelector('form')!;
  form.querySelector('.resume')?.addEventListener('click', () => { apply(); menu.hidden = true; input.enabled = true; if (!PHONE) input.capture(); });
  // the mouse is free here: the camera panel opens over the game, that goes on
  form.querySelector('.camera')!.addEventListener('click', () => { if (paused) { apply(); menu.hidden = true; input.enabled = true; tuner!.open = true; } else void play().then((on) => { if (on) tuner!.open = true; }); });
  for (const b of form.querySelectorAll<HTMLButtonElement>('.kits button')) b.addEventListener('click', () => { choose(); const k = KITS[Number(b.value)]!; choice = { ...choice, ...k.choice, allies: k.choice.allies!.map((a) => ({ ...a, rules: [...(RULE_ADVICE[a.role] ?? [])] })), rules: [] }; showMenu(title, `${k.name}: pronto. É só lutar, ou mude algo abaixo.`); });
  form.querySelector('.keys')!.addEventListener('click', () => { keys.open = true; });
  const members = [...form.querySelectorAll<HTMLElement>('.member')].map((el) => { const at = (name: string): HTMLSelectElement | null => el.querySelector(`[name=${name}]`); return { role: at('role')!, ability: at('ability')!, posture: at('posture'), note: el.querySelector('small')!, rules: rulesEditor(el.querySelector('details')!, () => at('role')!.value) }; });
  const describe = (m: typeof members[number]): void => { const on = m.role.value !== ''; m.ability.hidden = !on; if (m.posture) m.posture.hidden = !on; m.rules.root.hidden = !on; m.note.textContent = on ? [roles.get(m.role.value).description, `${abilities.get(m.ability.value).name}: ${abilities.get(m.ability.value).description} Recarga: ${abilities.get(m.ability.value).cooldown} s.`, ...(m.posture ? [`${postures.get(m.posture.value).name}: ${postures.get(m.posture.value).description}`] : [])].join(' ') : ''; };
  members.forEach((m, i) => m.rules.set(i ? choice.allies[i - 1]?.rules ?? [] : choice.rules));
  for (const m of members) { describe(m); m.role.addEventListener('change', () => { m.ability.innerHTML = m.role.value ? options(abilitiesOf(m.role.value), '') : ''; describe(m); }); for (const s of [m.ability, m.posture]) s?.addEventListener('change', () => describe(m)); }
  const refresh = (): void => {
    const data = new FormData(form), picked = data.getAll('spell') as string[], shield = form.querySelector<HTMLInputElement>('[name=shield]')!;
    shield.disabled = ![data.get('weapon'), data.get('second')].some((id) => id && weapons.get(id as string).hands === 'one');
    for (const box of form.querySelectorAll<HTMLInputElement>('[name=spell]')) box.disabled = picked.length >= 4 && !box.checked;
  };
  form.addEventListener('change', refresh); refresh();
  const choose = (): void => {
    const data = new FormData(form);
    const [own, ...others] = members.map((m) => ({ role: m.role.value, ability: m.ability.value, posture: m.posture?.value || 'balanced', rules: m.rules.get() }));
    choice = { role: own!.role, ability: own!.ability, posture: own!.posture, rules: own!.rules, allies: others, weapon: data.get('weapon') as string, second: (data.get('second') as string | null) ?? '', shield: form.querySelector<HTMLInputElement>('[name=shield]')!.checked, spells: data.getAll('spell') as string[], mount: (data.get('mount') as string | null) ?? '', ridden: data.has('ridden'), encounter: data.get('encounter') as string, mute: data.has('mute') };
  };
  // weapons, spells, abilities and postures change in the same fight; the mount, who the companions are and the opponents, only in a new one
  const apply = (): void => {
    if (!fight) return; const { mount, ridden, encounter } = choice, before = JSON.stringify([choice.weapon, choice.second, choice.shield]); choose(); Object.assign(choice, { mount, ridden, encounter }); fight.hero.spells = [...choice.spells]; fight.sound.muted = choice.mute;
    const { party, hero } = fight; party.setRole(hero, choice.role); party.setPosture(hero, choice.posture); party.setRules(hero, choice.rules); hero.base.threat = leaderOptions(choice.role).stats?.threat ?? 1; hero.ability = abilities.get(choice.ability); let n = 1; for (const a of choice.allies) if (a.role) { party.setAbility(party.members[n]!, a.ability); party.setRules(party.members[n]!, a.rules ?? []); party.setPosture(party.members[n++]!, a.posture); }
    if (JSON.stringify([choice.weapon, choice.second, choice.shield]) === before) return; const { world, hero: player } = fight, sets = carried(); wanted.clear(); dressing = player;
    single = sets.length < player.loadout.length;
    for (const [slot, set] of sets.entries()) if (!world.equip(player, set, slot)) wanted.set(slot, set);
  };
  let busy = false;
  const play = async (): Promise<boolean> => {
    if (busy) return false; busy = true; choose(); const lead = form.querySelector('.lead')!; lead.setAttribute('role', 'status');
    try { await prepare(placeOf(choice.encounter), (part) => { for (const b of form.querySelectorAll('button')) b.disabled = true; lead.textContent = `Montando o mapa: ${Math.round(part * 100)}%`; menu.scrollTop = 0; }); begin(); return true; }
    catch (e) { console.error(e); lead.textContent = 'Não foi possível montar o mapa. Tente de novo.'; for (const b of form.querySelectorAll('button')) b.disabled = false; busy = false; return false; }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); void play().then((on) => { if (on && !PHONE) input.capture(); }); });
}

let seconds = 0;
function frame(dt: number): void {
  seconds += dt;
  if (fight) {
    const { world, party, switcher, above, follow, fx, hud, sound, actors } = fight; if (fight.over) above.hide(); document.body.classList.toggle('above', above.open);
    input.update(dt); const busy = !(menu.hidden || fight.over) || tuner?.frozen || arsenal.open, fast = busy ? 0 : above.update(dt), slow = dt * fast * switcher.update(busy ? 0 : dt * fast), player = fight.player; follow.rotate(input.look.yaw, input.look.pitch); input.apply(player, follow.yaw, follow.pitch, follow.aim(player));
    for (const [slot, set] of wanted) if (!dressing?.alive || world.equip(dressing, set, slot)) wanted.delete(slot);
    if (single && !wanted.size && dressing) { if (dressing.slot > 0) dressing.press({ type: 'swap', slot: 0 }); else { dressing.loadout.length = 1; single = false; } }
    if ((menu.hidden || fight.over) && !tuner?.frozen && !arsenal.open) world.update(slow);
    for (const a of actors.values()) a.update(slow);
    follow.update(dt, player); const own = actors.get(player); if (own) { own.group.visible = true; own.look?.(above.open ? null : follow.eye, slow); } for (const c of party.companions) { const a = actors.get(c); if (a) { a.look?.(null, 0); a.group.visible = !follow.blocks(c, player); } } above.draw(busy ? 0 : dt); fx.update(slow); hud.update(dt); (sound as { update?(s: number): void }).update?.(dt);
    const won = choice.encounter !== FREE && !world.combatants.some((c) => c.alive && c.team === 'enemies' && !c.ride) && !world.combatants.some((c) => c.kind === 'dummy');
    if ((won || party.defeated) && menu.hidden && (fight.over += dt) > 2.5) showMenu(won ? 'Vitória' : party.companions.length ? 'O grupo caiu' : 'Você caiu', won ? 'Tente outra arma ou um encontro mais difícil.' : 'Observe o brilho antes do golpe: ele diz se dá para aparar.');
  } else { const a = seconds * 0.05; camera.position.set(Math.sin(a) * 13.5, 10.5, Math.cos(a) * 13.5); camera.lookAt(0, 6, 0); }
  const centre = (fight?.above.open ? fight.above.view.focus : fight?.player.position) ?? { x: 0, y: 5, z: 0 };
  air.update(dt, camera, centre); view.setWind(air.wind); view.update(camera, seconds); renderer.render(scene, camera);
}
// leaving pointer lock pauses
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && fight && !fight.over && menu.hidden && !tuner?.open && !arsenal.open) showMenu('Pausa', 'Troque armas, magias, habilidades e posturas e continue. Montaria, aliados e adversários mudam em uma nova luta.', true); });
// touch has no Esc
const pause = document.createElement('button'); pause.id = 'pause'; pause.type = 'button'; pause.setAttribute('aria-label', 'Pausar'); pause.textContent = 'II'; document.body.append(pause);
const arms = document.createElement('button'); arms.id = 'arms'; arms.type = 'button'; arms.textContent = 'Armas'; document.body.append(arms); arms.addEventListener('click', () => { if (fight && !fight.over && menu.hidden) arsenal.open = true; });
pause.addEventListener('click', () => { if (fight && !fight.over && menu.hidden) showMenu('Pausa', 'Troque armas, magias, habilidades e posturas e continue. Montaria, aliados e adversários mudam em uma nova luta.', true); });
const tune = document.createElement('button'); tune.id = 'tune'; tune.type = 'button'; const nameTune = (): void => { const k = keyName(input.bindings.keyboard.camera?.[0] ?? ''); tune.textContent = PHONE || !k ? 'Visual' : `Visual (${k})`; const a = keyName(input.bindings.keyboard.arsenal?.[0] ?? ''); arms.textContent = PHONE || !a ? 'Armas' : `Armas (${a})`; }; document.body.append(tune); tune.addEventListener('click', () => { if (fight && menu.hidden && tuner) tuner.open = !tuner.open; });
nameTune(); keys.onSave = nameTune;
let last = performance.now();
renderer.setAnimationLoop((now) => { frame(Math.min((now - last) / 1000, 0.1)); last = now; });
showMenu();

/** For automated checks: `arena.start({ weapon: 'axe2H', encounter: 'wolf_pack' })`, `arena.advance(2)`. */
Object.assign(window, { arena: {
  start(c: Partial<Choice>) { choice = { ...choice, ...c }; begin(); }, stop() { renderer.setAnimationLoop(null); },
  advance(s: number, step?: () => void) { for (let i = 0; i < s * 60; i++) { step?.(); frame(1 / 60); } }, get fight() { return fight; }, get tuner() { return tuner; }, input, keys, arsenal, renderer, scene, camera,
} });
