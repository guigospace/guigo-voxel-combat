# Game integration

| Import | Has |
|---|---|
| `guigo-voxel-combat` | rules, attacks, weapons, enemies, magic, `loadContent`. No Three.js |
| `guigo-voxel-combat/three` | `createActor`, `FollowCamera`, `CameraTuner`, `CombatFx`, `CombatSound`, `CombatHud` |
| `guigo-voxel-combat/input` | `createPlayerInput`: keyboard and mouse, gamepad, touch |
| `guigo-voxel-combat/scenery` | `createSceneryArena`: adapter for guigo-voxel-world-creator |
| `guigo-voxel-combat/node` | simulator, timelines, MCP server |

## A complete fight

```ts
import * as THREE from 'three';
import { CombatWorld, createMagicSystem, createSummoner, enemies, flatArena, spawnEncounter, weapons, type BodySpec, type Combatant } from 'guigo-voxel-combat';
import { CombatFx, CombatHud, CombatSound, createActor, FollowCamera, type Actor } from 'guigo-voxel-combat/three';
import { createPlayerInput } from 'guigo-voxel-combat/input';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 300);
scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 3));

const world = new CombatWorld({ arena: flatArena(20), seed: 1 }).use(createMagicSystem());
world.summoner = createSummoner(world);

// listen before spawning: every combatant gets a body
const HERO: BodySpec = { kind: 'character', config: { height: 'medium' } }, actors = new Map<Combatant, Actor>(), actorOf = (c: Combatant): Actor | undefined => actors.get(c);
world.events.on('spawn', ({ combatant }) => { const a = createActor(combatant, enemies.has(combatant.kind) ? enemies.get(combatant.kind).body : HERO); actors.set(combatant, a); scene.add(a.group); });
world.events.on('remove', ({ combatant }) => { actors.get(combatant)?.dispose(); actors.delete(combatant); });
world.events.on('death', ({ combatant }) => { if (combatant !== player) world.after(3, () => world.remove(combatant)); });

const player = world.spawn({ team: 'player', height: 1.6, weapon: weapons.get('sword1H'), offhand: weapons.get('shield'), spells: ['weight', 'echo', 'veil', 'bond'] });
spawnEncounter(world, 'duel', { z: 8 });

const input = createPlayerInput({ element: renderer.domElement }), follow = new FollowCamera(camera, world.arena);
follow.snap(player); follow.listen(world, player);
const fx = new CombatFx(world, scene, actorOf, { camera, player });
const hud = new CombatHud({ world, player, camera, actors: actorOf, container: document.body, input });
new CombatSound(world, () => ({ position: player.position, yaw: follow.yaw, combatant: player }));

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now); const dt = Math.min(timer.getDelta(), 0.1);
  input.update(dt); follow.rotate(input.look.yaw, input.look.pitch);
  input.apply(player, follow.yaw, follow.pitch, follow.aim(player));
  world.update(dt);                                   // fixed steps inside
  for (const a of actors.values()) a.update(dt);
  follow.update(dt, player); fx.update(dt); hud.update(dt);
  renderer.render(scene, camera);
});
```

## Rules

- Order of a frame: input, simulation, bodies, camera, effects, interface, render.
- Never move `combatant.position` by hand during a fight: use `world.move`. Teleports and scene changes may set it.
- Weapons carried: `world.spawn({ loadout: [{ weapon }, { weapon, offhand }] })`; the player swaps with `press({ type: 'swap' })` and the actor shows the right body. Outside of that, set `player.weapon` when not attacking.
- Firearms need `follow.listen(world, player)` (recoil) and `follow.aim(player)` (shots go under the crosshair). Hide the player's actor while `follow.firstPerson` (scopes). Ammunition found in the game: `addAmmo(world, player, 30)`. Numbers: `GUN_RULES`.
- Camera: `new CameraTuner(follow, { container, storage })` is a panel to adjust every number while playing; put what "Copiar" gives in `new FollowCamera(camera, arena, { ... })`. `input.onView` receives its key (`camera`) and the shoulder swap (`shoulder`).
- New fight with the same input: `input.reset()`.
- Scenery: `createSceneryArena({ terrain, solids, bounds })` with `createTerrain` and `createCollisionWorld` of the world creator, or any object with `floor(x, z, limit)`, `pushOut(x, z, radius, feet, head)` and `clear(from, to)`.
- Pause by not calling `world.update`; slow motion by passing a smaller time.
- Your sound, quests and drops listen to `world.events`: attackStart, attackContact, hit, block, parry, dodge, guardBreak, death, effectStart, castEnd, resonance, alert, denied...
- Read the health with `player.health` and `player.stat('maxHealth')`; never write final stats, apply an effect.
- Shipping: load `combat-content.json` with `loadContent` before the first spawn.
