# Weapons

id!: id
name!: text
model!: text
hands!: one|two|left
stats!: { maxHealth: number -10000..100000, maxStamina: number -10000..100000, maxMana: number -10000..100000, maxGuard: number -10000..100000, staminaRegen: number -10000..100000, manaRegen: number -10000..100000, guardRegen: number -10000..100000, power: number -10000..100000, reach: number -10000..100000, attackSpeed: number -10000..100000, tier: number -10000..100000, poise: number -10000..100000, weight: number -10000..100000, moveSpeed: number -10000..100000, sprint: number -10000..100000, dodgeDistance: number -10000..100000, jumpHeight: number -10000..100000, damageTaken: number -10000..100000, staminaCost: number -10000..100000, manaCost: number -10000..100000, castSpeed: number -10000..100000, magicArea: number -10000..100000, magicDuration: number -10000..100000, visibility: number -10000..100000, sight: number -10000..100000, sneak: number -10000..100000, threat: number -10000..100000, pressure: number -10000..100000 }
block!: number 0..1
shield: boolean
ranged: boolean
draw: boolean
gun: { magazine!: number 1..1000, reserve!: number 0..100000, mode!: auto|semi, rate!: number 0.05..30, pellets: number 1..40, projectile!: { speed!: number 0.1..200, radius!: number 0.01..10, life!: number 0.05..60, gravity: number -50..50, homing: number 0..30, head: number 0..100, falloff: [number 0..1000], pierce: number 0..100, pressure: number 0..10, ghost: boolean, look!: text, zone: { radius!: number 0..60, grow: number -30..60, band: number 0..20, delay: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } }, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } }, reload!: number 0.05..30, reloadEach: boolean, spread!: { hip!: number 0..45, aim!: number 0..45, bloom!: number 0..45, max!: number 0..45, recover!: number 0..1000 }, recoil!: { up!: number 0..45, side!: number 0..45 }, spinUp: number 0..10, aimSpeed: number 0..2, sights!: [id], noise: number 0..100 }
moves!: { light!: [id], heavy!: [id], airLight!: id, airHeavy!: id, sneak!: id, dash!: id, finisher!: id, empty: id }

- `model`: id of the character creator (sword1H, sword2H, spear, axe2H, dagger, bow, crossbow, staff, wand, shield, or one made with `registerWeapon`).
- `stats` replaces the base of who holds it (base player: maxHealth 100, maxStamina 100, maxMana 100, maxGuard 100, staminaRegen 38, manaRegen 1.5, guardRegen 22, power 10, reach 1, attackSpeed 1, tier 2, poise 0, weight 1, moveSpeed 3.6, sprint 1.65, dodgeDistance 3.4, jumpHeight 1.35, damageTaken 1, staminaCost 1, manaCost 1, castSpeed 1, magicArea 1, magicDuration 1, visibility 1, sight 1, sneak 2.5, threat 1, pressure 1). An enemy with half the base power hits half as hard with any weapon.
- `tier` is the parry hierarchy: 1 dagger, 2 sword, 3 greatsword, 4 axe. A parry stops 85% of the damage of a lower tier, 60% of the same, 30% of a higher one; a shield stops everything.
- `block`: part stopped by holding the guard. `ranged`: the guard button aims.
- `moves`: attack ids. The `heavy` ones should have `charge`. `light` is the combo in order; `airHeavy` normally uses `air: "plunge"`; `finisher` is used on who has the guard broken.
- `gun`: makes it a firearm; the light button becomes a trigger and `heavy` moves are blows with the stock. Damage in `projectile.hit` is per projectile; damage per second = damage × power × pellets × rate. `projectile.head` multiplies hits on the head; `falloff: [from, to, least]` in metres and part of the damage left. `spread` in degrees (half angle), `reloadEach` for one round at a time. `sights`: iron, dot, scope, longScope, or others added with `sights.register`.
- Models of firearms: pistol, smg, rifle, shotgun, sniper, rocketLauncher, minigun. Enemies do not pull the trigger: give them the weapon and attacks such as gun_burst, gun_spray, gun_buckshot, heavy_snipe, heavy_blast; each shot takes a round from the magazine, and they reload.

Balance: tier and damage up, speed down. Compare `secondsToWin` between weapons with `simulate`, same enemies and seed; 25% apart is personality, 60% is a problem.

In code: `weapons.extend('sword', { id: 'rapier', name: 'Rapier', stats: {...} })` starts from another one.
