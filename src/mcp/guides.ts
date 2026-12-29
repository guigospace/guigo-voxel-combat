/** Reference texts: served by the `guide` tool and written to the references of the skill by scripts/build-bundle.mjs. */
import { MOTIONS } from '../core/attack.js';
import { BASE_STATS } from '../core/stats.js';
import { describeFields } from './check.js';
import { BEHAVIOURS } from '../ai/behaviours.js';
import { BRAIN, contentFields, MOLD_NAMES, moldFields } from './content.js';
import { INTEGRATION } from './integration.js';
import { POLICIES } from './simulate.js';

const statList = Object.entries(BASE_STATS).map(([k, v]) => `${k} ${v}`).join(', ');
const own = (mold: (typeof MOLD_NAMES)[number]): string => { const c = new Set(Object.keys(moldFields('swing')).filter((k) => k in moldFields('breath'))); return Object.entries(moldFields(mold)).filter(([k]) => !c.has(k) || k === 'range!' || k === 'angle!').map((e) => describeFields(Object.fromEntries([e]))).join('; '); };
const shared = Object.fromEntries(Object.entries(moldFields('swing')).filter(([k]) => k in moldFields('breath') && k !== 'range!' && k !== 'angle!'));

export const GUIDES = {
  workflow: `# Workflow

1. \`catalog()\` for all ids, \`catalog({ query })\` to search, \`catalog({ id })\` for a full definition. Reuse before creating: an attack works for any body.
2. \`create_effect\`, \`create_attack\` (mold first, raw steps when no mold fits), \`create_weapon\`, \`create_enemy\`, in this order because each one refers to the previous ones by id. Everything goes to \`combat-content.json\` in the game folder. Existing ids need \`overwrite: true\`, which also changes the ones of the package for this game.
3. \`timeline({ attack })\` and fix what it points out.
4. \`simulate({ enemies: { wolf: 2 }, weapon: "sword", policy: "defensive" })\`. Compare policies, skills and weapons. Change one number at a time and simulate with the same seed.
5. \`validate\`, then \`export\`, or load the file directly in the game: \`loadContent(json)\`.

Policies of the simulated player:
${Object.entries(POLICIES).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

Targets for one ordinary enemy at skill 0.7: win rate above 0.9 and 10 to 25 s. For a boss: 60 to 150 s, win rate 0.3 to 0.6 the first time. If one policy wins everything and the others nothing, the enemy has a single answer: vary its attacks. The simulation is a rough player on flat ground (with low and tall walls when there are gunners): use it to compare numbers, not to judge fun.`,

  attacks: `# Attacks

An attack is a list of steps over a timeline. Time 0 is the moment of contact: negative is during the windup. Damage multiplies the \`power\` of who attacks and strike shapes multiply its \`reach\`, so the same attack serves a rat, a knight and a dragon.

Phases: windup (warning) - active (dangerous) - recovery (exposed). Players: light windup 0.12-0.2 s, heavy 0.3-0.4. Enemies: 0.4 or more, longer when stronger. \`telegraph\`: "parry" or "dodge" (then set \`parryable: false\`). Enemy attacks need \`ai: { min, max, cooldown, weight?, below? }\`: distances in metres, \`below\` = only under this part of the health.

Held attacks: \`charge: { seconds, draw?: { damage, speed }, pierce? }\` (in \`extra\` for molds) waits at the top of the windup until the bar fills. Players hold the button (0.6-1.1 s) and let go; before it is full they get a light attack, unless \`draw\` says how weak an early shot is (bows). Enemies let go by themselves and the contact comes at least 0.4 s after the bar is full: use 1 s or more, \`armor\` 1 and a recovery above 1. \`mana\`: cost for weapons of magic; without enough, \`moves.empty\` of the weapon is used.

## Molds

\`create_attack({ id, mold, params })\`. Common parameters (! = required):

${describeFields(shared)}

Own parameters:
${MOLD_NAMES.map((m) => `- **${m}**: ${own(m)}`).join('\n')}

leap: contact is the landing, and \`air\` must fit in the windup. vortex: \`seconds\` of pull must fit in the windup. shot, barrage, ground, quake: the damage of the common parameters is the one of the projectile or area.

Example, a bite with a small lunge: \`{ "id": "rat_bite", "mold": "swing", "params": { "motion": "bite", "windup": 0.45, "recovery": 0.5, "range": 1.2, "angle": 70, "damage": 0.8, "lunge": 0.6, "extra": { "telegraph": "parry", "ai": { "min": 0, "max": 1.6, "cooldown": 1.5 } } } }\`

## Raw steps

\`create_attack({ attack: { id, name, motion, windup, active, recovery, stamina, steps, ... } })\`. Every step has \`do\`, \`time\` and optional \`duration\`:
${Object.entries(contentFields.steps).map(([k, f]) => `- **${k}**: ${describeFields(f).replaceAll('\n', '; ')}`).join('\n')}

Shapes of a strike: ${Object.entries(contentFields.shapes).map(([k, f]) => `${k} (${describeFields(f).replaceAll('\n', '; ')})`).join('; ')}. \`low\` and \`high\` are heights from the feet: a high of 0.35 can be jumped.
Hit: ${describeFields(contentFields.hit).replaceAll('\n', '; ')}.

Motions, played by each body with the closest clip it has: ${MOTIONS.join(', ')}.

## In code

\`\`\`ts
import { attacks, combine, leap, shockwaveStep, swing, registerStep } from 'guigo-voxel-combat';
attacks.register(swing('wolf_bite', { motion: 'bite', windup: 0.45, range: 1.3, angle: 70, damage: 1 }));
attacks.register(combine(leap('boss_dive', { windup: 1, air: 0.7, height: 2.5, distance: 7, radius: 2, damage: 2 }), shockwaveStep({ damage: 1, radius: 6, speed: 7 })));
\`\`\`

A new kind of step: extend the interface \`StepTypes\` and call \`registerStep(kind, { start, update, end })\`.`,

  enemies: `# Enemies

An enemy is a body, numbers, a list of attack ids and a behaviour. Fields (! = required):

${describeFields(contentFields.enemies)}

- \`body\`: \`{ "kind": "character", "config": {...}, "scale"? }\` with a configuration of guigo-voxel-character-creator (no weapons in it: use \`weapon\` and \`offhand\`), or \`{ "kind": "creature", "type": "quadruped|dragon|bird|serpent|octopus", "config": {...}, "scale"? }\` of guigo-voxel-creature-creator.
- \`height\` and \`radius\` in metres, with the scale applied. \`flying\`: height above the ground.
- \`brain\`: ${Object.keys(BEHAVIOURS).join(', ')}, or one registered by the game. \`brainOptions\` adjusts it: ${describeFields(BRAIN).replaceAll('\n', '; ')}.
- Base stats, change only what differs: ${statList}.

Groups: \`BRAIN_RULES.meleeTokens\` and \`rangedTokens\` limit simultaneous attackers, \`attackGap\` spaces the starts, \`crowdPause\` lengthens pauses per ally, \`fromBehind: false\` makes them come into view first. Who is parried cannot attack for \`RULES.offBalance\` seconds.

Firearms: use \`brain: "gunner"\` with a weapon that has \`gun\`. It hides behind the scenery, comes out to shoot, reloads out of sight, spreads around the target with the others and never closes in. \`distance\` is where it wants to be, \`stay\` the seconds at each cover, \`flank\` how much it surrounds, \`suppress\` the chance of shooting at where the target hid. \`gunTokens\` limits how many shoot at once. Give it one close attack (kick_away) for who gets near.

A good enemy asks one question of the player (can you parry? can you close the distance?) and answers with 2 to 4 attacks of different ranges and timings, at least one that can be parried and one to dodge. Prefer attacks that already exist: change \`power\`, \`reach\` and \`attackSpeed\` before writing a new attack.

In code: \`enemies.register({...})\`, \`spawnEnemy(world, 'wolf', { x: 3, z: 5 })\`, \`registerBrain('my_brain', (definition) => ({ think(world, self, dt) { ... } }))\`. A brain only sets \`self.intent\`, \`world.setLock(self, target)\` and \`self.press({ type: 'attack', attack: id })\`: the rules are the same as the player's.`,

  weapons: `# Weapons

${describeFields(contentFields.weapons)}

- \`model\`: id of the character creator (sword1H, sword2H, spear, axe2H, dagger, bow, crossbow, staff, wand, shield, or one made with \`registerWeapon\`).
- \`stats\` replaces the base of who holds it (base player: ${statList}). An enemy with half the base power hits half as hard with any weapon.
- \`tier\` is the parry hierarchy: 1 dagger, 2 sword, 3 greatsword, 4 axe. A parry stops 85% of the damage of a lower tier, 60% of the same, 30% of a higher one; a shield stops everything.
- \`block\`: part stopped by holding the guard. \`ranged\`: the guard button aims.
- \`moves\`: attack ids. The \`heavy\` ones should have \`charge\`. \`light\` is the combo in order; \`airHeavy\` normally uses \`air: "plunge"\`; \`finisher\` is used on who has the guard broken.
- \`gun\`: makes it a firearm; the light button becomes a trigger and \`heavy\` moves are blows with the stock. Damage in \`projectile.hit\` is per projectile; damage per second = damage × power × pellets × rate. \`projectile.head\` multiplies hits on the head; \`falloff: [from, to, least]\` in metres and part of the damage left. \`spread\` in degrees (half angle), \`reloadEach\` for one round at a time. \`sights\`: iron, dot, scope, longScope, or others added with \`sights.register\`.
- Models of firearms: pistol, smg, rifle, shotgun, sniper, rocketLauncher, minigun. Enemies do not pull the trigger: give them the weapon and attacks such as gun_burst, gun_spray, gun_buckshot, heavy_snipe, heavy_blast; each shot takes a round from the magazine, and they reload.

Balance: tier and damage up, speed down. Compare \`secondsToWin\` between weapons with \`simulate\`, same enemies and seed; 25% apart is personality, 60% is a problem.

In code: \`weapons.extend('sword', { id: 'rapier', name: 'Rapier', stats: {...} })\` starts from another one.`,

  magic: `# Magic

Magic prepares, the weapon concludes. A spell has two sides: tap casts a debuff on the target, hold casts a buff on yourself. Two different debuffs on the same target resonate, and the next heavy, aerial, unseen or finisher hit sets off the effect of the pair.

Effects as data (\`create_effect\`):

${describeFields(contentFields.effects)}

\`multiply\` and \`add\` change any stat while it lasts. \`perTick\` covers poison and regeneration. Attacks apply effects with \`effects: [{ effect, seconds?, chance? }]\` in the hit, or with a step \`effect\` (on self, target or allies).

Reactions (\`onHit\`, \`onHurt\`, \`onParry\`, \`onDodge\`, \`onAttack\`, \`onTick\`, \`onApply\`, \`onExpire\`), new spells and new resonances need code:

\`\`\`ts
import { effects, spells } from 'guigo-voxel-combat';
effects.register({ id: 'thorns', name: 'Thorns', kind: 'buff', tags: ['thorns'], duration: 8,
  onHurt: ({ world, owner }, hit) => world.damage(hit.attacker, hit.damage * 0.3, owner) });
spells.register({ id: 'bramble', name: 'Bramble', mana: 25, castTime: 0.25, cooldown: 6, range: 10, color: '#5fae4b', onSelf: { name: 'Thorns', effect: 'thorns' } });
\`\`\`

Do not make a spell that is only a damage projectile: change a rule of the fight instead. See the catalogs \`spells\`, \`effects\` and \`resonances\` for what exists.`,

  integration: INTEGRATION,
};
export type GuideTopic = keyof typeof GUIDES;
export const GUIDE_TOPICS = Object.keys(GUIDES) as GuideTopic[];
