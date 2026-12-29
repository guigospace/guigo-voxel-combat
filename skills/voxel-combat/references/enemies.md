# Enemies

An enemy is a body, numbers, a list of attack ids and a behaviour. Fields (! = required):

id!: id
name!: text
description!: text
body!: object
height!: number 0.1..30
radius!: number 0.05..15
flying: number 0..30
stats!: { maxHealth: number -10000..1000000, maxStamina: number -10000..1000000, maxMana: number -10000..1000000, maxGuard: number -10000..1000000, staminaRegen: number -10000..1000000, manaRegen: number -10000..1000000, guardRegen: number -10000..1000000, power: number -10000..1000000, reach: number -10000..1000000, attackSpeed: number -10000..1000000, tier: number -10000..1000000, poise: number -10000..1000000, weight: number -10000..1000000, moveSpeed: number -10000..1000000, sprint: number -10000..1000000, dodgeDistance: number -10000..1000000, jumpHeight: number -10000..1000000, damageTaken: number -10000..1000000, staminaCost: number -10000..1000000, manaCost: number -10000..1000000, castSpeed: number -10000..1000000, magicArea: number -10000..1000000, magicDuration: number -10000..1000000, visibility: number -10000..1000000, sight: number -10000..1000000, sneak: number -10000..1000000, threat: number -10000..1000000, pressure: number -10000..1000000 }
weapon: id
offhand: id
mount: id
attacks!: [id]
spells: [id]
brain!: id
brainOptions: object
boss: boolean
group: { health: number -0.3..5, guard: number -0.3..5, power: number -0.3..5 }

- `body`: `{ "kind": "character", "config": {...}, "scale"? }` with a configuration of guigo-voxel-character-creator (no weapons in it: use `weapon` and `offhand`), or `{ "kind": "creature", "type": "quadruped|dragon|bird|serpent|octopus", "config": {...}, "scale"? }` of guigo-voxel-creature-creator.
- `height` and `radius` in metres, with the scale applied. `flying`: height above the ground.
- `brain`: melee, skirmisher, ranged, gunner, brute, flyer, ambusher, caster, boss, or one registered by the game. `brainOptions` adjusts it: distance: [number 0..100]; circle: number 0..100; pause: number 0..100; parry: number 0..100; block: number 0..100; dodge: number 0..100; retreat: boolean; hitAndRun: number 0..100; chain: number 0..100; sprint: boolean; ambush: number 0..100; spells: number 0..100; phases: [number 0..1]; phaseAttack: id; phaseHaste: number 0..100; outnumbered: number 0..100; restless: number 0..100; reinforce: id; patrol: [{ x!: number -10000..10000, z!: number -10000..10000 }]; wander: number 0..100; stay: number 0..100; flank: number 0..100; suppress: number 0..100.
- Base stats, change only what differs: maxHealth 100, maxStamina 100, maxMana 100, maxGuard 100, staminaRegen 38, manaRegen 1.5, guardRegen 22, power 10, reach 1, attackSpeed 1, tier 2, poise 0, weight 1, moveSpeed 3.6, sprint 1.65, dodgeDistance 3.4, jumpHeight 1.35, damageTaken 1, staminaCost 1, manaCost 1, castSpeed 1, magicArea 1, magicDuration 1, visibility 1, sight 1, sneak 2.5, threat 1, pressure 1.

Groups: `BRAIN_RULES.meleeTokens` and `rangedTokens` limit simultaneous attackers, `attackGap` spaces the starts, `crowdPause` lengthens pauses per ally, `fromBehind: false` makes them come into view first. Who is parried cannot attack for `RULES.offBalance` seconds.

Firearms: use `brain: "gunner"` with a weapon that has `gun`. It hides behind the scenery, comes out to shoot, reloads out of sight, spreads around the target with the others and never closes in. `distance` is where it wants to be, `stay` the seconds at each cover, `flank` how much it surrounds, `suppress` the chance of shooting at where the target hid. `gunTokens` limits how many shoot at once. Give it one close attack (kick_away) for who gets near.

A good enemy asks one question of the player (can you parry? can you close the distance?) and answers with 2 to 4 attacks of different ranges and timings, at least one that can be parried and one to dodge. Prefer attacks that already exist: change `power`, `reach` and `attackSpeed` before writing a new attack.

In code: `enemies.register({...})`, `spawnEnemy(world, 'wolf', { x: 3, z: 5 })`, `registerBrain('my_brain', (definition) => ({ think(world, self, dt) { ... } }))`. A brain only sets `self.intent`, `world.setLock(self, target)` and `self.press({ type: 'attack', attack: id })`: the rules are the same as the player's.
