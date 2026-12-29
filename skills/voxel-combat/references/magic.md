# Magic

Magic prepares, the weapon concludes. A spell has two sides: tap casts a debuff on the target, hold casts a buff on yourself. Two different debuffs on the same target resonate, and the next heavy, aerial, unseen or finisher hit sets off the effect of the pair.

Effects as data (`create_effect`):

id!: id
name!: text
kind!: buff|debuff
tags!: [text]
duration!: number 0.05..600
stacking: refresh|stack|ignore
maxStacks: number 1..99
multiply: { maxHealth: number 0..100, maxStamina: number 0..100, maxMana: number 0..100, maxGuard: number 0..100, staminaRegen: number 0..100, manaRegen: number 0..100, guardRegen: number 0..100, power: number 0..100, reach: number 0..100, attackSpeed: number 0..100, tier: number 0..100, poise: number 0..100, weight: number 0..100, moveSpeed: number 0..100, sprint: number 0..100, dodgeDistance: number 0..100, jumpHeight: number 0..100, damageTaken: number 0..100, staminaCost: number 0..100, manaCost: number 0..100, castSpeed: number 0..100, magicArea: number 0..100, magicDuration: number 0..100, visibility: number 0..100, sight: number 0..100, sneak: number 0..100, threat: number 0..100, pressure: number 0..100 }
add: { maxHealth: number -10000..10000, maxStamina: number -10000..10000, maxMana: number -10000..10000, maxGuard: number -10000..10000, staminaRegen: number -10000..10000, manaRegen: number -10000..10000, guardRegen: number -10000..10000, power: number -10000..10000, reach: number -10000..10000, attackSpeed: number -10000..10000, tier: number -10000..10000, poise: number -10000..10000, weight: number -10000..10000, moveSpeed: number -10000..10000, sprint: number -10000..10000, dodgeDistance: number -10000..10000, jumpHeight: number -10000..10000, damageTaken: number -10000..10000, staminaCost: number -10000..10000, manaCost: number -10000..10000, castSpeed: number -10000..10000, magicArea: number -10000..10000, magicDuration: number -10000..10000, visibility: number -10000..10000, sight: number -10000..10000, sneak: number -10000..10000, threat: number -10000..10000, pressure: number -10000..10000 }
noJump: boolean
noDodge: boolean
noCast: boolean
noMove: boolean
interval: number 0.05..60
perTick: { damage: number 0..10000, heal: number 0..10000, stamina: number -1000..1000, mana: number -1000..1000, guard: number 0..1000 }

`multiply` and `add` change any stat while it lasts. `perTick` covers poison and regeneration. Attacks apply effects with `effects: [{ effect, seconds?, chance? }]` in the hit, or with a step `effect` (on self, target or allies).

Reactions (`onHit`, `onHurt`, `onParry`, `onDodge`, `onAttack`, `onTick`, `onApply`, `onExpire`), new spells and new resonances need code:

```ts
import { effects, spells } from 'guigo-voxel-combat';
effects.register({ id: 'thorns', name: 'Thorns', kind: 'buff', tags: ['thorns'], duration: 8,
  onHurt: ({ world, owner }, hit) => world.damage(hit.attacker, hit.damage * 0.3, owner) });
spells.register({ id: 'bramble', name: 'Bramble', mana: 25, castTime: 0.25, cooldown: 6, range: 10, color: '#5fae4b', onSelf: { name: 'Thorns', effect: 'thorns' } });
```

Do not make a spell that is only a damage projectile: change a rule of the fight instead. See the catalogs `spells`, `effects` and `resonances` for what exists.
