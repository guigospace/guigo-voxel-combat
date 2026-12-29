---
name: voxel-combat
description: Builds and balances third-person action combat with guigo-voxel-combat - weapons and combos, parry hierarchy, dodge, stealth, guard break, stamina and mana, reusable attacks, enemies and bosses with behaviours, buffs, debuffs and magic - and puts it in Three.js voxel games with keyboard, gamepad and touch. Use whenever the user wants fights, enemies, bosses, attacks, weapons, spells or combat balance in a game made with guigo-voxel-engine, or mentions this package or its MCP tools.
---

# Voxel combat

Do not write a combat system or an attack from zero before looking at the catalog. Attacks are lists of steps over a timeline (strike, lunge, leap, projectile, zone, effect, summon, pull...) with values relative to who uses them, so one attack serves people, creatures and bosses.

## Choose the door

- **MCP tools available** (`catalog`, `create_attack`, `simulate`...): use them for content and balance. Call `guide("workflow")` once, then follow the loop.
- **No MCP**: `npx guigo-voxel-combat list|describe|simulate|validate|guide`.
- **Writing game code**: read [references/game-integration.md](references/game-integration.md).
- **Creating content**: [attacks](references/attacks.md), [enemies](references/enemies.md), [weapons](references/weapons.md), [magic](references/magic.md). Read only the one you need.

## Loop

1. **Find**: `catalog({ query })`, then `catalog({ id })`.
2. **Reuse, then adjust, then create**: an existing attack in a new enemy → different `stats` → an attack from a mold → raw steps → a new kind of step in code.
3. **Read it**: `timeline({ attack })`. An enemy attack must warn long enough and leave an opening.
4. **Fight it**: `simulate` with at least two policies and the same seed. Change one number at a time.
5. **Deliver**: `validate`, then `export`, or load `combat-content.json` with `loadContent`.
6. Play it in the game before saying it is good: the simulation measures numbers, not fun.

## Rules that must survive any change

- The simulation (`CombatWorld`) knows nothing about Three.js. Views, sound and interface listen to `world.events`; never put rules in them.
- Players and enemies follow the same rules: both only set `intent` and call `press`.
- Pressing repeatedly must not be better than pressing in time.
- Every enemy attack is announced and has an answer: parry, dodge, jump or walk away.
- Magic changes a rule of the fight and the weapon profits from it. No spell that is only a damage projectile.

## Conventions

Metres, seconds, radians for yaw (0 looks at +Z, PI/2 at +X), degrees inside attack definitions. Time 0 of an attack is the contact. Damage multiplies `power`; sizes multiply `reach`. Ids are unique per catalog. `register` refuses an id that exists; `replace` and `extend` change it on purpose. Global numbers of the rules are in `RULES`.
