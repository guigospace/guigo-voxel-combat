# Attacks

An attack is a list of steps over a timeline. Time 0 is the moment of contact: negative is during the windup. Damage multiplies the `power` of who attacks and strike shapes multiply its `reach`, so the same attack serves a rat, a knight and a dragon.

Phases: windup (warning) - active (dangerous) - recovery (exposed). Players: light windup 0.12-0.2 s, heavy 0.3-0.4. Enemies: 0.4 or more, longer when stronger. `telegraph`: "parry" or "dodge" (then set `parryable: false`). Enemy attacks need `ai: { min, max, cooldown, weight?, below? }`: distances in metres, `below` = only under this part of the health.

Held attacks: `charge: { seconds, draw?: { damage, speed }, pierce? }` (in `extra` for molds) waits at the top of the windup until the bar fills. Players hold the button (0.6-1.1 s) and let go; before it is full they get a light attack, unless `draw` says how weak an early shot is (bows). Enemies let go by themselves and the contact comes at least 0.4 s after the bar is full: use 1 s or more, `armor` 1 and a recovery above 1. `mana`: cost for weapons of magic; without enough, `moves.empty` of the weapon is used.

## Molds

`create_attack({ id, mold, params })`. Common parameters (! = required):

name: text
motion: text
windup!: number 0..20
active: number 0..20
recovery: number 0..20
damage!: number 0..100
guard: number 0..1000
stun: none|flinch|stagger|knockdown|launch
push: number -40..40
stop: number 0..0.5
kind: light|heavy|aerial|finisher|ranged|magic
blockable: boolean
parryable: boolean
effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }]
stamina: number 0..1000
extra: { mana: number 0..1000, charge: { seconds!: number 0.1..10, draw: { damage!: number 0..1, speed!: number 0.05..1 }, pierce: number 0..50 }, tracking: number 0..3600, trackingActive: number 0..3600, armor: number 0..9, telegraph: parry|dodge, air: hover|plunge, noise: number 0..100, free: boolean, arc: boolean, tags: [text], ai: { min!: number 0..100, max!: number 0..100, cooldown!: number 0..600, weight: number 0..100, below: number 0..1 } }

Own parameters:
- **swing**: range!: number 0..60; angle!: number 1..360; turn: number -360..360; lunge: number -20..20; low: number -20..20; high: number -20..40
- **thrust**: length!: number 0..60; width: number 0..60; lunge: number -20..20
- **flurry**: hits!: number 1..30; every!: number 0.03..5; range!: number 0..60; angle!: number 1..360; lunge: number -20..20
- **slam**: radius!: number 0..60; forward: number -60..60; lunge: number -20..20
- **charge**: distance!: number 0..60; width: number 0..60; seconds!: number 0.05..10
- **leap**: height!: number 0..40; distance!: number 0..60; air!: number 0.05..10; radius!: number 0..60
- **shot**: projectile!: { speed!: number 0.1..200, radius!: number 0.01..10, life!: number 0.05..60, gravity: number -50..50, homing: number 0..30, head: number 0..100, falloff: [number 0..1000], pierce: number 0..100, pressure: number 0..10, ghost: boolean, look!: text, zone: { radius!: number 0..60, grow: number -30..60, band: number 0..20, delay: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } } }; count: number 1..64; spread: number -360..360; volley: { times!: number 1..30, every!: number 0.03..5 }
- **barrage**: count!: number 1..64; scatter!: number 0..60; warning!: number 0..20; zone!: { radius!: number 0..60, grow: number -30..60, band: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text }; every: number 0..5
- **breath**: range!: number 0..60; angle!: number 1..360; seconds!: number 0.05..20; interval!: number 0.05..10
- **quake**: radius!: number 0..60; speed!: number 0.1..60; impact: number 0..60; forward: number -60..60; look: text
- **ground**: zone!: { radius!: number 0..60, grow: number -30..60, band: number 0..20, delay: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text }; place: self|target
- **vortex**: range!: number 0..60; speed!: number 0..60; seconds!: number 0.05..10; radius!: number 0..60

leap: contact is the landing, and `air` must fit in the windup. vortex: `seconds` of pull must fit in the windup. shot, barrage, ground, quake: the damage of the common parameters is the one of the projectile or area.

Example, a bite with a small lunge: `{ "id": "rat_bite", "mold": "swing", "params": { "motion": "bite", "windup": 0.45, "recovery": 0.5, "range": 1.2, "angle": 70, "damage": 0.8, "lunge": 0.6, "extra": { "telegraph": "parry", "ai": { "min": 0, "max": 1.6, "cooldown": 1.5 } } } }`

## Raw steps

`create_attack({ attack: { id, name, motion, windup, active, recovery, stamina, steps, ... } })`. Every step has `do`, `time` and optional `duration`:
- **strike**: shape!: object; hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] }
- **lunge**: distance!: number -40..40; toTarget: boolean
- **leap**: height!: number 0..40; distance!: number -40..60; toTarget: boolean
- **projectile**: projectile!: { speed!: number 0.1..200, radius!: number 0.01..10, life!: number 0.05..60, gravity: number -50..50, homing: number 0..30, head: number 0..100, falloff: [number 0..1000], pierce: number 0..100, pressure: number 0..10, ghost: boolean, look!: text, zone: { radius!: number 0..60, grow: number -30..60, band: number 0..20, delay: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } }, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } }; count: number 1..64; spread: number -360..360; sky: boolean; scatter: number 0..60
- **zone**: zone!: { radius!: number 0..60, grow: number -30..60, band: number 0..20, delay: number 0..20, duration!: number 0..120, interval: number 0.05..60, height: number 0..50, smoke: boolean, trigger: number 0.1..20, look!: text, hit!: { damage!: number 0..100, guard: number 0..1000, stun: none|flinch|stagger|knockdown|launch, push: number -40..40, blockable: boolean, parryable: boolean, tier: number 0..10, kind: light|heavy|aerial|finisher|ranged|magic, stop: number 0..0.5, effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }] } }; place: self|target; forward: number -60..60
- **effect**: effect!: id; on!: self|target|allies; seconds: number 0.05..600; range: number 0..60
- **summon**: enemy!: id; count!: number 1..20; limit: number 1..50
- **pull**: range!: number 0..60; speed!: number 0..60
- **heal**: amount!: number 0..100000
- **swoop**: distance!: number 0..60; low: number 0..30
- **blink**: behind!: number -20..20; range!: number 0..60

Shapes of a strike: arc (range!: number 0..60; angle!: number 1..360; turn: number -360..360; low: number -20..20; high: number -20..40); line (length!: number 0..60; width!: number 0..60; low: number -20..20; high: number -20..40); circle (radius!: number 0..60; forward: number -60..60; inner: number 0..60; low: number -20..20; high: number -20..40). `low` and `high` are heights from the feet: a high of 0.35 can be jumped.
Hit: damage!: number 0..100; guard: number 0..1000; stun: none|flinch|stagger|knockdown|launch; push: number -40..40; blockable: boolean; parryable: boolean; tier: number 0..10; kind: light|heavy|aerial|finisher|ranged|magic; stop: number 0..0.5; effects: [{ effect!: id, seconds: number 0.05..600, chance: number 0..1 }].

Motions, played by each body with the closest clip it has: slashRight, slashLeft, diagonalRight, diagonalLeft, risingRight, risingLeft, spinDown, spin, overhead, uppercut, thrust, stab, stabLeft, heavySlash, heavyThrust, bash, kick, airSlash, plunge, sneak, finisher, dashSlash, shoot, shootAir, throw, cast, castHeavy, bite, claw, pounce, charge, tail, breath, stomp, roar, lash, grab, peck, dive.

## In code

```ts
import { attacks, combine, leap, shockwaveStep, swing, registerStep } from 'guigo-voxel-combat';
attacks.register(swing('wolf_bite', { motion: 'bite', windup: 0.45, range: 1.3, angle: 70, damage: 1 }));
attacks.register(combine(leap('boss_dive', { windup: 1, air: 0.7, height: 2.5, distance: 7, radius: 2, damage: 2 }), shockwaveStep({ damage: 1, radius: 6, speed: 7 })));
```

A new kind of step: extend the interface `StepTypes` and call `registerStep(kind, { start, update, end })`.
