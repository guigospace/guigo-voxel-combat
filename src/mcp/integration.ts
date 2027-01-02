/** Text of guide("integration"). The code is compiled by hand when the API changes: keep it complete. */
export const INTEGRATION = `# Game integration

| Import | Has |
|---|---|
| \`guigo-voxel-combat\` | rules, attacks, weapons, enemies, magic, \`loadContent\`. No Three.js |
| \`guigo-voxel-combat/three\` | \`createActor\`, \`FollowCamera\`, \`CombatFx\`, \`CombatSound\`, \`CombatHud\` |
| \`guigo-voxel-combat/input\` | \`createPlayerInput\`: keyboard and mouse, gamepad, touch |
| \`guigo-voxel-combat/scenery\` | \`createSceneryArena\`: adapter for guigo-voxel-world-creator |
| \`guigo-voxel-combat/node\` | simulator, timelines, MCP server |

## A complete fight

\`\`\`ts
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
  follow.update(dt, player); actorOf(player)?.look?.(follow.eye, dt); fx.update(dt); hud.update(dt);
  renderer.render(scene, camera);
});
\`\`\`

## Rules

- Order of a frame: input, simulation, bodies, camera, effects, interface, render.
- Never move \`combatant.position\` by hand during a fight: use \`world.move\`. Teleports and scene changes may set it.
- Change weapons outside an attack: \`player.weapon = weapons.get('spear')\`, then create the actor again.
- Scenery: \`createSceneryArena({ terrain, solids, bounds })\` with \`createTerrain\` and \`createCollisionWorld\` of the world creator, or any object with \`floor(x, z, limit)\`, \`pushOut(x, z, radius, feet, head)\` and \`clear(from, to)\`.
- Cover: \`player.press({ type: 'cover' })\` presses the body against the nearest wall (key E, LB with a firearm) and enemies with the \`gunner\` brain do the same. It is measured from the arena, nothing has to be marked. Call \`forgetCover(arena)\` after the scenery changes; \`coverMapOf({ arena }).near(centre, radius, Infinity)\` while loading measures it all at once.
- Mounts: \`const horse = spawnMount(world, 'horse', { x: 2 }, { owner: player })\` (also \`warhorse\`, \`dire_wolf\` and \`great_eagle\`; add yours to the registry \`mounts\`). It is a combatant with \`ride\`, on the side of its owner and never chosen as a target; draw it with \`createActor(horse, horse.ride.definition.body)\`, and update it like any other. \`player.press({ type: 'mount' })\` (T, Select, touch button) climbs on, gets off, or whistles when it is far; \`cover\` (E) also climbs on when a horse is beside; \`dodge\` ducks in the saddle and hops the horse aside. Abilities and the combined attack work mounted: those that need the feet begin with a leap off (\`mount\` event, phase \`leap\`). \`dire_wolf\` bites by itself (phase \`strike\`) and stays to fight beside its owner on foot. \`great_eagle\` flies: \`jump\` takes off, \`intent.rise\` (1 to -1) climbs, descends and lands, \`mount.ride.aloft\` says so and \`heightOf(world, c)\` how high; event \`flap\`. Set \`intent.rise\` yourself when you do not use the input module. Riding, \`intent.x/z\` steers, \`intent.sprint\` gallops and \`jump\` jumps; \`player.mount\` and \`horse.rider\` link both. Going fast into people runs them over; \`knockdown\` and \`launch\` blows, a broken guard or a dead horse throw the rider. Events: \`mount { combatant, mount, phase }\` and \`hoof\`. Numbers: \`RIDE_RULES\` and each \`MountDefinition\`. The \`horse\` body belongs to this package and needs no clips: its feet follow the distance covered, and \`hoof { mount, strength, leg }\` comes once per foot. Draw at \`combatant.seen\` and \`seenYaw\` (between simulation steps), not at \`position\`; \`createActor\` and \`FollowCamera\` already do. Give companions their own with \`party.add('guardian', { mount: 'horse' })\`: they climb on and get down with the leader, fight from the saddle, and \`party.ride(who, true | false | null)\` orders it. Enemies with \`mount\` in their definition arrive riding (\`rider\`, \`lancer\`, \`horse_archer\`, \`outrider\`, \`wolf_rider\`, \`sky_archer\`, \`sky_lancer\`; encounters \`riders\`, \`cavalry\`, \`gun_riders\`, \`wolf_riders\`, \`sky_riders\`). Their loose horses stay alive on their side, so check victory with \`c.alive && c.team === 'enemies' && !c.ride\`; the player can take the horse of a dead rider. On foot, brains get out of the way of a gallop or hold a spear against it: \`CHARGE_RULES\`.
- Companions: \`const party = new Party(world, player); party.add('healer', { ability: 'healer_mend', posture: 'support' })\`, up to three; roles \`guardian\`, \`duelist\`, \`assassin\`, \`marksman\`, \`healer\`, \`mage\`, postures \`aggressive\`, \`balanced\`, \`defensive\`, \`support\`, \`follow\`, five abilities per role (\`abilitiesOf(role)\`), one active in \`combatant.ability\` (\`party.setAbility\`). They fight alone; draw them with \`createActor(c, roles.get(c.role).body)\` and pass \`party\` to \`CombatHud\`. Give the player one with \`world.spawn({ ability: abilities.get('duelist_flash'), ...leaderOptions('duelist') })\`. \`player.press({ type: 'ability' })\` (5) uses its own; connect the others (6, 7, 8) with \`input.onOrder = (n) => party.order(n)\`. With companions, who loses all health is \`fallen\` (not \`alive\`) until a companion stays beside it, or \`player.press({ type: 'revive' })\` (also \`cover\`, E): do not remove a \`combatant.party\` on \`death\`, and lose only when \`party.defeated\`. Events: \`death\`, \`revive\`. Enemies choose by \`threat\`; add some with \`world.addThreat(enemy, who, points)\`. \`follow.blocks(c, player)\` tells which companion hides the view.
- Playing another companion: \`const switcher = new PartySwitcher(party, input)\`; each frame, after \`input.update(dt)\`, \`const time = dt * switcher.update(dt)\` and use \`time\` for the world, bodies and effects, but \`dt\` for camera and interface. Pass \`switcher\` to \`CombatHud\`. On the event \`control { combatant, from }\`: \`player = combatant; follow.follow(player); hud.follow(player); fx.options.player = player; input.stand()\`. Read \`party.leader\` after \`switcher.update\`, never a constant. H, RB + LB or a touch button: tap for the next, hold to choose in slow motion (\`SLOW_RULES\`). It also passes by itself when the leader falls. \`party.members\` keeps the order; \`party.companions\` are the ones nobody plays. How brains use each weapon: \`ARMS\`.
- Tactics: \`PartySwitcher\` also has the wheel of tactics (Y, RB + LT or a touch button; a tap focuses on the target of the leader). \`party.command('focus' | 'spread' | 'regroup' | 'hold' | 'flank' | 'cover_fire' | 'ambush')\` does the same from code; the one in use, asked again, ends. Add yours to the registry \`tactics\`; the event is \`tactic\`.
- Groups with firearms: roles \`assault\`, \`support\`, \`scout\`, \`sniper\`, \`medic\`, \`demolisher\` fight from cover around the leader. Spawn the player with \`blocks: 4, bandages: 2, smokes: 1\` for health in blocks and first aid; companions follow the leader. Actions \`smoke\` (U, held) and \`aid\` (N: bandage, or drag the fallen). Bullets that pass near fill \`combatant.pressure\`; full, \`pinned\`. The wheel of tactics changes by itself (\`tacticsFor(party.armed)\`): \`fire_move\`, \`pincer\`, \`hold_line\`, \`fall_back\`, \`flush\`, \`sync\`. Numbers in \`PRESSURE_RULES\`, \`AID_RULES\`, \`SQUAD_RULES\`; events \`pinned\`, \`aid\`, \`callout\` (words in \`CALLOUTS\`).
- Tactical view: \`createCommandMode({ party, input, camera, scene, element, container, actors, yaw, hud })\` from \`/three\` shows the fight from above at 5% speed to give orders with mouse, gamepad or touch. Each frame, after \`input.update(dt)\`: \`const time = dt * above.update(dt)\`; after the camera and the actors: \`above.draw(dt)\`. Toggle it when \`input.onView\` gets \`'command'\` (M, Start), hide it when the fight ends, \`dispose()\` it with the fight. From code, \`party.assign('move' | 'advance' | 'attack' | 'flank' | 'pin' | 'grenade' | 'cover' | ..., { who, at, target, queue, signal })\` returns who accepted or the reason of the refusal; \`party.stay()\`, \`setFire()\`, \`recall()\` and \`go()\` do the rest. \`foreseeTactic(party, id, how)\` and \`foreseeOrder(party, id, how)\` tell where each one would go before asking; the view already draws it.
- Combined attack: a bar fills with good plays (\`DUO_RULES.gain\`); full, J, RB + R3 or a touch button makes a companion open and the leader finish. \`PartySwitcher\` handles the button; from code, \`party.union.strike(companion?)\`. What each role does is in the registry \`duos\`; events \`union\` and \`duo\`.
- Rules of companions: \`party.setRules(index, [{ when, then }])\`, up to three, the first that happens and can be done wins. Registries \`conditions\` and \`responses\`; \`ruleFits(when, then)\` for menus; \`RULE_ADVICE[role]\` is a good start. Without rules, companions use abilities only when told (\`party.order(index)\`).
- Telling sides apart: with companions, \`CombatFx\` outlines enemies in red and companions in blue and marks the ground (\`sides\`: 'group', true or false; colours in \`COMBAT_COLORS.ally\` and \`.foe\`). \`outline\`, \`softness\` (0 solid to 1 faint) and \`marks\` in \`fx.options\` change while playing; \`CameraTuner\` shows settings of the game with \`extra\`.
- Bosses (\`boss: true\`) grow with the group: \`PARTY_RULES.boss\`, and \`group\` in the enemy. Create the party with \`new Party(world, player)\`, before or after them.
- Keys: \`new ControlsPanel(input, { container, storage })\` lets the player choose keys and mouse buttons; load them with \`Object.assign(input.bindings, loadBindings(storage)); input.rebind()\`. \`CombatHud\` hints follow the choice.
- Weapons in the middle of the game: \`world.equip(player, { weapon, offhand }, slot)\` changes what is carried in a place of the loadout (default: the hands); false in the middle of a blow or a fall, so try again in the next frame. \`new Arsenal({ container, player: () => player, equip, onOpen })\` from \`/three\` is a window for it; \`input.onView('arsenal')\` (Tab) opens it.
- First person: \`follow.view = 'first'\` or \`follow.toggleView()\` when \`input.onView\` gets \`'view'\` (P, RB + Start, touch button). It only happens with a firearm in the hands; with other weapons, or knocked down, the camera goes behind and comes back by itself. \`actor.look(follow.eye, dt)\`, each frame after the camera, draws the arms instead of the body, and also hides the body behind scopes; call \`look(null, 0)\` on whoever stops being the player. \`follow.aim()\` also returns \`face\`, that \`input.apply\` puts in \`intent.face\`: the body faces the aim while it walks sideways. Where each gun is held: \`VIEW_HOLDS\`.
- Grenades: spawn with \`grenades: 4\`. \`intent.throw\` held aims (G, RB + RT, touch button) and the command \`{ type: 'throw' }\` lets go; without the command it is put away. \`throwPath(world, player)\` gives the arc, the landing point, the radius and who would be caught; \`CombatFx\` draws it. Give more with \`addGrenades\`; other kinds go in the \`grenades\` registry.
- Lock: when the locked enemy dies it passes to the nearest one, or looks for one during \`RULES.relock\` seconds (0 turns it off).
- Pause by not calling \`world.update\`; slow motion by passing a smaller time.
- Your sound, quests and drops listen to \`world.events\`: attackStart, attackContact, hit, block, parry, dodge, guardBreak, death, effectStart, castEnd, resonance, alert, denied...
- Read the health with \`player.health\` and \`player.stat('maxHealth')\`; never write final stats, apply an effect.
- Shipping: load \`combat-content.json\` with \`loadContent\` before the first spawn.`;
