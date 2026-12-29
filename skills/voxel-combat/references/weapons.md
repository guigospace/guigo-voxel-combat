# Weapons

id!: id
name!: text
model!: text
hands!: one|two|left
stats!: { maxHealth: number -10000..100000, maxStamina: number -10000..100000, maxMana: number -10000..100000, maxGuard: number -10000..100000, staminaRegen: number -10000..100000, manaRegen: number -10000..100000, guardRegen: number -10000..100000, power: number -10000..100000, reach: number -10000..100000, attackSpeed: number -10000..100000, tier: number -10000..100000, poise: number -10000..100000, weight: number -10000..100000, moveSpeed: number -10000..100000, sprint: number -10000..100000, dodgeDistance: number -10000..100000, jumpHeight: number -10000..100000, damageTaken: number -10000..100000, staminaCost: number -10000..100000, manaCost: number -10000..100000, castSpeed: number -10000..100000, magicArea: number -10000..100000, magicDuration: number -10000..100000, visibility: number -10000..100000, sight: number -10000..100000, sneak: number -10000..100000 }
block!: number 0..1
shield: boolean
ranged: boolean
draw: boolean
moves!: { light!: [id], heavy!: [id], airLight!: id, airHeavy!: id, sneak!: id, dash!: id, finisher!: id, empty: id }

- `model`: id of the character creator (sword1H, sword2H, spear, axe2H, dagger, bow, crossbow, staff, wand, shield, or one made with `registerWeapon`).
- `stats` replaces the base of who holds it (base player: maxHealth 100, maxStamina 100, maxMana 100, maxGuard 100, staminaRegen 38, manaRegen 1.5, guardRegen 22, power 10, reach 1, attackSpeed 1, tier 2, poise 0, weight 1, moveSpeed 3.6, sprint 1.65, dodgeDistance 3.4, jumpHeight 1.35, damageTaken 1, staminaCost 1, manaCost 1, castSpeed 1, magicArea 1, magicDuration 1, visibility 1, sight 1, sneak 2.5). An enemy with half the base power hits half as hard with any weapon.
- `tier` is the parry hierarchy: 1 dagger, 2 sword, 3 greatsword, 4 axe. A parry stops 85% of the damage of a lower tier, 60% of the same, 30% of a higher one; a shield stops everything.
- `block`: part stopped by holding the guard. `ranged`: the guard button aims.
- `moves`: attack ids. The `heavy` ones should have `charge`. `light` is the combo in order; `airHeavy` normally uses `air: "plunge"`; `finisher` is used on who has the guard broken.

Balance: tier and damage up, speed down. Compare `secondsToWin` between weapons with `simulate`, same enemies and seed; 25% apart is personality, 60% is a problem.

In code: `weapons.extend('sword', { id: 'rapier', name: 'Rapier', stats: {...} })` starts from another one.
