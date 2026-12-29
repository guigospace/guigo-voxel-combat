import type { Combatant, CombatWorld, Vec3 } from '../../core/index.js';
import { lookOf, LOOKS, threadOf } from './palette.js';

export interface SoundOptions { volume?: number; muted?: boolean }
interface Tone { wave?: OscillatorType; from: number; to?: number; time: number; gain: number; delay?: number; attack?: number }
interface Noise { from: number; to?: number; q?: number; type?: BiquadFilterType; time: number; gain: number; delay?: number; attack?: number }
type Part = ({ tone: Tone } | { noise: Noise });
/** Recipes of every sound, made of tones and filtered noise. Change or add entries to redesign them. */
export const SOUNDS: Record<string, readonly Part[]> = {
  whooshLight: [{ noise: { from: 900, to: 2600, q: 1.4, time: 0.13, gain: 0.16, attack: 0.04 } }],
  whooshHeavy: [{ noise: { from: 300, to: 1300, q: 1.2, time: 0.26, gain: 0.26, attack: 0.09 } }],
  hitLight: [{ noise: { from: 1900, to: 500, q: 0.7, time: 0.07, gain: 0.4 } }, { tone: { wave: 'triangle', from: 210, to: 90, time: 0.09, gain: 0.4 } }],
  hitHeavy: [{ noise: { from: 1200, to: 200, q: 0.6, time: 0.16, gain: 0.5 } }, { tone: { wave: 'sine', from: 150, to: 42, time: 0.24, gain: 0.8 } }],
  hitStealth: [{ noise: { from: 3200, to: 900, q: 2, time: 0.12, gain: 0.35 } }, { tone: { wave: 'sine', from: 170, to: 50, time: 0.3, gain: 0.7 } }, { tone: { wave: 'triangle', from: 880, to: 660, time: 0.3, gain: 0.12, delay: 0.03 } }],
  hurt: [{ noise: { from: 700, to: 180, q: 0.7, time: 0.16, gain: 0.5 } }, { tone: { wave: 'square', from: 130, to: 60, time: 0.18, gain: 0.25 } }],
  // one hoof on turf: a short low thump, the ground under it, and a little of the shoe; the rhythm comes from the legs
  hoof: [{ tone: { wave: 'sine', from: 96, to: 48, time: 0.11, gain: 0.6, attack: 0.006 } }, { noise: { type: 'lowpass', from: 520, to: 150, q: 0.4, time: 0.075, gain: 0.5, attack: 0.003 } }, { noise: { from: 1500, to: 900, q: 0.8, time: 0.022, gain: 0.07, attack: 0.002 } }],
  neigh: [{ tone: { wave: 'sawtooth', from: 980, to: 620, time: 0.2, gain: 0.1, attack: 0.03 } }, { tone: { wave: 'sawtooth', from: 860, to: 360, time: 0.5, gain: 0.12, delay: 0.17, attack: 0.02 } }, { noise: { from: 1700, to: 700, q: 2.5, time: 0.6, gain: 0.12, attack: 0.05 } }],
  paw: [{ noise: { type: 'lowpass', from: 420, to: 160, q: 0.4, time: 0.06, gain: 0.4, attack: 0.004 } }, { tone: { wave: 'sine', from: 80, to: 50, time: 0.07, gain: 0.25, attack: 0.006 } }],
  flap: [{ noise: { type: 'lowpass', from: 260, to: 620, q: 0.6, time: 0.13, gain: 0.5, attack: 0.05 } }, { noise: { type: 'lowpass', from: 560, to: 140, q: 0.5, time: 0.2, gain: 0.5, delay: 0.11, attack: 0.03 } }],
  growl: [{ tone: { wave: 'sawtooth', from: 92, to: 66, time: 0.5, gain: 0.22, attack: 0.05 } }, { noise: { from: 420, to: 240, q: 2.2, time: 0.5, gain: 0.3, attack: 0.06 } }],
  snap: [{ tone: { wave: 'sawtooth', from: 170, to: 90, time: 0.13, gain: 0.2, attack: 0.01 } }, { noise: { from: 2100, to: 800, q: 1.4, time: 0.05, gain: 0.35, delay: 0.1, attack: 0.003 } }],
  screech: [{ tone: { wave: 'sawtooth', from: 1900, to: 2500, time: 0.12, gain: 0.08, attack: 0.02 } }, { tone: { wave: 'sawtooth', from: 2500, to: 1300, time: 0.5, gain: 0.09, delay: 0.11, attack: 0.02 } }, { noise: { from: 3000, to: 1700, q: 3, time: 0.5, gain: 0.08, attack: 0.04 } }],
  bellow: [{ tone: { wave: 'sawtooth', from: 210, to: 80, time: 0.7, gain: 0.2, attack: 0.05 } }, { noise: { from: 900, to: 260, q: 1.4, time: 0.7, gain: 0.32, attack: 0.05 } }],
  whistle: [{ tone: { wave: 'sine', from: 1500, to: 2300, time: 0.16, gain: 0.2, attack: 0.02 } }, { tone: { wave: 'sine', from: 2300, to: 1700, time: 0.26, gain: 0.2, delay: 0.17, attack: 0.01 } }],
  saddle: [{ noise: { from: 900, to: 300, q: 1.5, time: 0.12, gain: 0.25, attack: 0.02 } }, { tone: { wave: 'sine', from: 140, to: 80, time: 0.1, gain: 0.3, delay: 0.05 } }],
  tick: [{ tone: { wave: 'sine', from: 520, to: 300, time: 0.07, gain: 0.08 } }],
  block: [{ noise: { from: 1000, to: 600, q: 3, time: 0.08, gain: 0.4 } }, { tone: { wave: 'square', from: 320, to: 210, time: 0.08, gain: 0.14 } }],
  parry: [{ tone: { wave: 'triangle', from: 1760, to: 1720, time: 0.5, gain: 0.26 } }, { tone: { wave: 'sine', from: 2637, time: 0.7, gain: 0.16 } }, { tone: { wave: 'sine', from: 3951, time: 0.35, gain: 0.08 } }, { noise: { from: 5000, q: 1, time: 0.05, gain: 0.35 } }],
  parryWeak: [{ tone: { wave: 'triangle', from: 980, to: 900, time: 0.2, gain: 0.2 } }, { noise: { from: 2600, q: 1.5, time: 0.07, gain: 0.3 } }],
  guardBreak: [{ noise: { from: 3500, to: 300, q: 0.6, time: 0.4, gain: 0.5 } }, { tone: { wave: 'sawtooth', from: 420, to: 60, time: 0.4, gain: 0.25 } }, { tone: { wave: 'triangle', from: 1400, to: 500, time: 0.25, gain: 0.2, delay: 0.04 } }],
  charged: [{ tone: { wave: 'triangle', from: 880, to: 1320, time: 0.16, gain: 0.2 } }, { tone: { wave: 'sine', from: 1760, time: 0.3, gain: 0.12, delay: 0.06 } }],
  charging: [{ noise: { from: 250, to: 1500, q: 2, time: 0.7, gain: 0.09, attack: 0.5 } }],
  offBalance: [{ tone: { wave: 'triangle', from: 420, to: 150, time: 0.35, gain: 0.2, delay: 0.05 } }],
  dodge: [{ noise: { from: 500, to: 1700, q: 0.9, time: 0.18, gain: 0.18, attack: 0.05 } }],
  dodgePerfect: [{ noise: { from: 500, to: 3200, q: 1.5, time: 0.3, gain: 0.2, attack: 0.08 } }, { tone: { wave: 'sine', from: 660, to: 1320, time: 0.3, gain: 0.18 } }],
  jump: [{ noise: { from: 400, to: 900, q: 1, time: 0.1, gain: 0.1 } }], land: [{ noise: { from: 420, to: 120, q: 0.6, time: 0.12, gain: 0.25 } }],
  telegraphParry: [{ tone: { wave: 'triangle', from: 1318, time: 0.16, gain: 0.16 } }, { tone: { wave: 'triangle', from: 1975, time: 0.2, gain: 0.13, delay: 0.07 } }],
  telegraphDodge: [{ tone: { wave: 'sawtooth', from: 233, to: 220, time: 0.16, gain: 0.16 } }, { tone: { wave: 'sawtooth', from: 233, to: 208, time: 0.22, gain: 0.18, delay: 0.19 } }],
  shoot: [{ noise: { from: 2400, to: 700, q: 1.2, time: 0.09, gain: 0.25 } }, { tone: { wave: 'triangle', from: 380, to: 160, time: 0.08, gain: 0.2 } }],
  // firearms: `gun_` and the id of the weapon; others use `gun_rifle`
  gun_pistol: [{ noise: { from: 2600, to: 500, q: 0.5, time: 0.12, gain: 0.6 } }, { tone: { wave: 'triangle', from: 320, to: 70, time: 0.1, gain: 0.5 } }],
  gun_smg: [{ noise: { from: 3000, to: 900, q: 0.6, time: 0.07, gain: 0.42 } }, { tone: { wave: 'square', from: 240, to: 90, time: 0.05, gain: 0.2 } }],
  gun_rifle: [{ noise: { from: 2200, to: 350, q: 0.5, time: 0.13, gain: 0.6 } }, { tone: { wave: 'triangle', from: 220, to: 55, time: 0.11, gain: 0.5 } }],
  gun_shotgun: [{ noise: { from: 1500, to: 140, q: 0.4, time: 0.34, gain: 0.95 } }, { tone: { wave: 'sine', from: 160, to: 38, time: 0.3, gain: 0.9 } }],
  gun_sniper: [{ noise: { from: 3200, to: 160, q: 0.4, time: 0.5, gain: 0.9 } }, { tone: { wave: 'sine', from: 200, to: 36, time: 0.35, gain: 0.9 } }, { noise: { from: 700, to: 200, q: 0.8, time: 0.9, gain: 0.16, delay: 0.12 } }],
  gun_rocketLauncher: [{ noise: { from: 500, to: 1800, q: 0.5, time: 0.6, gain: 0.6, attack: 0.03 } }, { tone: { wave: 'sine', from: 120, to: 45, time: 0.3, gain: 0.8 } }],
  gun_minigun: [{ noise: { from: 2500, to: 700, q: 0.7, time: 0.06, gain: 0.4 } }, { tone: { wave: 'square', from: 190, to: 80, time: 0.05, gain: 0.2 } }],
  explosion: [{ noise: { from: 900, to: 60, q: 0.4, time: 1, gain: 1 } }, { tone: { wave: 'sine', from: 110, to: 26, time: 0.7, gain: 1 } }],
  grenadePin: [{ noise: { from: 2600, to: 1700, q: 4, time: 0.05, gain: 0.3 } }, { tone: { wave: 'triangle', from: 2100, to: 1900, time: 0.09, gain: 0.1, delay: 0.05 } }],
  smokePop: [{ noise: { from: 1400, to: 500, q: 0.8, time: 0.12, gain: 0.5 } }, { noise: { type: 'highpass', from: 2600, to: 1500, q: 0.4, time: 1.6, gain: 0.14, attack: 0.1, delay: 0.05 } }],
  flashBang: [{ noise: { from: 3800, to: 500, q: 0.4, time: 0.35, gain: 0.9 } }, { tone: { wave: 'sine', from: 3100, to: 3000, time: 0.9, gain: 0.05, delay: 0.05 } }],
  bandage: [0, 0.42, 0.84].map((delay, i): Part => ({ noise: { from: 2300 - i * 200, to: 1200, q: 1.6, time: 0.26, gain: 0.16, attack: 0.08, delay } })),
  pinned: [{ noise: { from: 420, to: 160, q: 0.8, time: 0.3, gain: 0.3 } }, { tone: { wave: 'sine', from: 92, to: 60, time: 0.35, gain: 0.35 } }],
  // two short notes of a radio
  radio: [{ noise: { from: 1900, q: 5, time: 0.04, gain: 0.1 } }, { tone: { wave: 'square', from: 960, time: 0.035, gain: 0.035, delay: 0.03 } }, { tone: { wave: 'square', from: 1240, time: 0.045, gain: 0.035, delay: 0.09 } }],
  dryFire: [{ tone: { wave: 'square', from: 900, to: 700, time: 0.03, gain: 0.12 } }, { noise: { from: 3200, q: 2, time: 0.03, gain: 0.15 } }],
  reloadStart: [{ noise: { from: 1800, to: 900, q: 3, time: 0.06, gain: 0.3 } }, { noise: { from: 900, to: 500, q: 2, time: 0.08, gain: 0.25, delay: 0.14 } }],
  reloadRound: [{ noise: { from: 1300, to: 800, q: 4, time: 0.06, gain: 0.35 } }, { tone: { wave: 'square', from: 420, to: 300, time: 0.04, gain: 0.08 } }],
  reloadEnd: [{ noise: { from: 1500, to: 2600, q: 3, time: 0.06, gain: 0.35 } }, { noise: { from: 2400, to: 1200, q: 3, time: 0.06, gain: 0.35, delay: 0.1 } }],
  swap: [{ noise: { from: 700, to: 1500, q: 1.2, time: 0.14, gain: 0.18, attack: 0.05 } }], sight: [{ tone: { wave: 'square', from: 1200, time: 0.025, gain: 0.07 } }], ammo: [{ noise: { from: 1700, q: 4, time: 0.05, gain: 0.25 } }, { noise: { from: 2100, q: 4, time: 0.05, gain: 0.25, delay: 0.07 } }],
  prone: [{ noise: { from: 500, to: 160, q: 0.7, time: 0.25, gain: 0.25, attack: 0.06 } }], headshot: [{ tone: { wave: 'triangle', from: 1568, to: 1500, time: 0.12, gain: 0.22 } }],
  wave: [{ noise: { from: 240, to: 90, q: 0.5, time: 0.6, gain: 0.5 } }, { tone: { wave: 'sine', from: 70, to: 34, time: 0.5, gain: 0.6 } }],
  warn: [{ tone: { wave: 'sine', from: 180, to: 330, time: 0.4, gain: 0.12, attack: 0.2 } }],
  castStart: [{ tone: { wave: 'sine', from: 330, to: 520, time: 0.25, gain: 0.1, attack: 0.08 } }],
  weight: [{ tone: { wave: 'sine', from: 140, to: 38, time: 0.6, gain: 0.7 } }, { noise: { from: 260, to: 90, q: 1, time: 0.4, gain: 0.3 } }],
  echo: [0, 0.14, 0.28].map((delay, i): Part => ({ tone: { wave: 'triangle', from: 740, to: 700, time: 0.22, gain: 0.2 / (i + 1), delay } })),
  veil: [{ noise: { from: 2200, to: 300, q: 0.8, time: 0.6, gain: 0.22, attack: 0.15 } }, { tone: { wave: 'sine', from: 300, to: 190, time: 0.5, gain: 0.1 } }],
  bond: [{ tone: { wave: 'sawtooth', from: 260, to: 780, time: 0.18, gain: 0.12 } }, { tone: { wave: 'triangle', from: 780, to: 760, time: 0.25, gain: 0.16, delay: 0.16 } }],
  breath: [{ noise: { from: 500, to: 1100, q: 1.6, time: 0.5, gain: 0.25, attack: 0.2 } }, { tone: { wave: 'sine', from: 392, to: 588, time: 0.45, gain: 0.14, attack: 0.1 } }],
  magic: [{ tone: { wave: 'triangle', from: 520, to: 880, time: 0.3, gain: 0.18 } }],
  resonance: [{ tone: { wave: 'sine', from: 90, to: 40, time: 0.8, gain: 0.8 } }, { tone: { wave: 'triangle', from: 523, time: 0.7, gain: 0.18 } }, { tone: { wave: 'triangle', from: 784, time: 0.7, gain: 0.16, delay: 0.05 } }, { tone: { wave: 'triangle', from: 1175, time: 0.8, gain: 0.12, delay: 0.1 } }, { noise: { from: 2000, to: 200, q: 0.6, time: 0.6, gain: 0.35 } }],
  union: [{ tone: { wave: 'triangle', from: 784, to: 784, time: 0.2, gain: 0.14 } }, { tone: { wave: 'triangle', from: 1175, to: 1175, time: 0.35, gain: 0.14, delay: 0.1 } }],
  duoStart: [{ noise: { from: 400, to: 3000, q: 1, time: 0.4, gain: 0.25, attack: 0.2 } }, { tone: { wave: 'triangle', from: 392, to: 784, time: 0.35, gain: 0.2 } }],
  duoFinish: [{ tone: { wave: 'sine', from: 110, to: 34, time: 0.8, gain: 0.9, delay: 0.45 } }, { tone: { wave: 'triangle', from: 1175, time: 0.7, gain: 0.18, delay: 0.45 } }, { noise: { from: 2600, to: 200, q: 0.6, time: 0.5, gain: 0.45, delay: 0.45 } }],
  tactic: [{ tone: { wave: 'triangle', from: 520, to: 520, time: 0.09, gain: 0.14 } }, { tone: { wave: 'triangle', from: 780, to: 780, time: 0.16, gain: 0.14, delay: 0.1 } }],
  control: [{ tone: { wave: 'sine', from: 380, to: 760, time: 0.22, gain: 0.14 } }, { noise: { from: 500, to: 2400, q: 0.8, time: 0.3, gain: 0.08, attack: 0.08 } }],
  death: [{ tone: { wave: 'sawtooth', from: 200, to: 45, time: 0.5, gain: 0.2 } }, { noise: { from: 700, to: 100, q: 0.6, time: 0.5, gain: 0.35, attack: 0.05 } }],
  heal: [{ tone: { wave: 'sine', from: 660, time: 0.2, gain: 0.12 } }, { tone: { wave: 'sine', from: 990, time: 0.3, gain: 0.1, delay: 0.08 } }],
  alert: [{ tone: { wave: 'square', from: 620, to: 930, time: 0.12, gain: 0.09 } }], denied: [{ tone: { wave: 'square', from: 150, to: 120, time: 0.1, gain: 0.1 } }],
};

/** Synthesised sounds of the fight, no files. Starts by itself on the first click, key or touch, as browsers demand. */
export class CombatSound {
  private context: AudioContext | null = null; private master: GainNode | null = null; private noise: AudioBuffer | null = null;
  private level: number; private silent: boolean; private voices = 0; private readonly last = new Map<string, number>();
  private readonly off: (() => void)[];

  /** `listener`: where the ears are (usually the player, with the yaw of the camera). */
  constructor(world: CombatWorld, private readonly listener: () => { position: Vec3; yaw: number; combatant?: Combatant } | null, options: SoundOptions = {}) {
    this.level = options.volume ?? 0.6; this.silent = options.muted ?? false;
    const { events } = world, at = (c: Combatant): Vec3 => c.position, mine = (c: Combatant): boolean => this.listener()?.combatant === c;
    this.off = [
      events.on('attackContact', ({ attacker, attack }) => { if (attack.steps.some((s) => s.do === 'strike')) this.play(attack.windup > 0.28 ? 'whooshHeavy' : 'whooshLight', at(attacker), 1, attacker.height); }),
      events.on('attackStart', ({ attacker, attack }) => { if (attacker.brain && !attacker.party && attack.telegraph) this.play(attack.telegraph === 'dodge' ? 'telegraphDodge' : 'telegraphParry', at(attacker), 0.9); }),
      events.on('hit', (h) => { if (h.spec.damage === 0) this.play('tick', at(h.target)); else if (mine(h.target)) this.play('hurt', at(h.target), 0.7 + h.damage / 60); else this.play(h.stealth === 'unseen' ? 'hitStealth' : h.spec.damage >= 1.7 ? 'hitHeavy' : 'hitLight', at(h.target), Math.min(1.3, 0.7 + h.spec.damage * 0.2), h.target.height); }),
      events.on('block', (h) => this.play('block', at(h.target))), events.on('parry', (h) => this.play(h.parryStrength >= 0.45 ? 'parry' : 'parryWeak', at(h.target), 0.6 + 0.5 * h.parryStrength)),
      events.on('charged', (e) => this.play('charged', at(e.combatant), e.combatant.brain ? 0.7 : 1)), events.on('offBalance', (e) => this.play('offBalance', at(e.combatant))),
      events.on('attackStart', ({ attacker, attack }) => { if (attack.charge && attacker.attack?.charge) this.play('charging', at(attacker)); }),
      events.on('guardBreak', (e) => this.play('guardBreak', at(e.combatant))), events.on('dodge', (e) => this.play(e.perfect ? 'dodgePerfect' : 'dodge', at(e.combatant))),
      events.on('jump', (e) => this.play('jump', at(e.combatant))), events.on('land', (e) => { if (e.speed > 3.5) this.play('land', at(e.combatant), Math.min(1.5, e.speed / 7)); }),
      events.on('projectile', ({ projectile: { owner, attack, definition } }) => { if (definition.look === 'grenade' || definition.look === 'canister') { this.play('whooshHeavy', at(owner)); return; } const gun = owner.weapon?.gun ? owner.weapon.id : ''; if (!gun) this.play('shoot', at(owner)); else if (attack) this.play(gunSound(gun), at(owner)); }),
      events.on('shot', (e) => this.play(gunSound(e.weapon.id), at(e.combatant))), events.on('dryFire', (e) => this.play('dryFire', at(e.combatant))),
      events.on('reload', (e) => { if (e.phase !== 'cancel') this.play(e.phase === 'start' ? 'reloadStart' : e.phase === 'round' ? 'reloadRound' : 'reloadEnd', at(e.combatant)); }),
      events.on('grenade', (e) => { if (e.phase === 'aim') this.play('grenadePin', at(e.combatant)); else if (e.phase === 'add' && mine(e.combatant)) this.play('ammo', at(e.combatant)); }),
      events.on('swap', (e) => this.play('swap', at(e.combatant))), events.on('sight', (e) => { if (mine(e.combatant)) this.play('sight', at(e.combatant)); }), events.on('ammo', (e) => { if (mine(e.combatant)) this.play('ammo', at(e.combatant)); }), events.on('prone', (e) => this.play('prone', at(e.combatant))), events.on('cover', (e) => { if (e.on) this.play('swap', at(e.combatant)); }),
      // hinds lower than fores, and never twice the same
      events.on('hoof', (e) => this.play((e.mount.ride?.definition.voice ?? 'horse') === 'horse' ? 'hoof' : 'paw', at(e.mount), (0.34 + 0.4 * e.strength) * (0.8 + Math.random() * 0.35), [1.75, 1.4, 1.9, 1.5][e.leg])),
      events.on('mount', (e) => { if (e.phase === 'call') this.play('whistle', at(e.combatant)); else if (e.phase === 'up' || e.phase === 'down' || e.phase === 'leap') this.play('saddle', at(e.mount)); else if (e.phase === 'strike') this.play('snap', at(e.mount)); else this.play(({ horse: 'neigh', wolf: 'growl', bird: 'screech', dragon: 'bellow' } as const)[e.mount.ride?.definition.voice ?? 'horse'], at(e.mount)); }), events.on('flap', (e) => this.play('flap', at(e.mount), 0.55 + Math.random() * 0.2)),
      events.on('hit', (h) => { if (h.head && h.attacker && mine(h.attacker)) this.play('headshot'); }),
      events.on('zone', ({ zone }) => this.play(zone.definition.smoke ? 'smokePop' : zone.definition.look === 'flash' ? 'flashBang' : zone.definition.trigger ? 'sight' : zone.definition.look === 'explosion' ? 'explosion' : zone.definition.band ? 'wave' : zone.definition.delay ? 'warn' : 'whooshHeavy', zone.position)),
      events.on('zoneEnd', ({ zone }) => { if (zone.definition.trigger && zone.armed) this.play('explosion', zone.position); }),
      events.on('aid', (e) => { if (e.phase === 'start') this.play('bandage', at(e.combatant)); else if (e.phase === 'end') this.play('heal', at(e.target)); else if (e.phase === 'add' && mine(e.combatant)) this.play('ammo'); }),
      events.on('pinned', (e) => { if (e.on && mine(e.combatant)) this.play('pinned'); }), events.on('callout', () => this.play('radio')), events.on('order', (e) => { if (e.phase === 'given') this.play('tick'); }),
      events.on('castStart', (e) => this.play('castStart', at(e.caster))), events.on('castEnd', (e) => { if (!e.interrupted) { const id = e.self ? e.spell.onSelf?.effect : e.spell.onTarget?.effect; this.play(threadIn(e.spell.id, id ? [...e.caster.effects, ...e.target?.effects ?? []].find((x) => x.definition.id === id)?.definition.tags : undefined), at(e.target ?? e.caster)); } }),
      events.on('resonance', (e) => this.play('resonance', at(e.target))), events.on('death', (e) => this.play('death', at(e.combatant), 1, e.combatant.height)),
      events.on('union', () => this.play('union')), events.on('duo', (e) => { if (e.phase !== 'end') this.play(e.phase === 'start' ? 'duoStart' : 'duoFinish', at(e.target)); }),
      events.on('tactic', (e) => { if (e.tactic) this.play('tactic', at(e.leader)); }),
      events.on('control', (e) => this.play('control', at(e.combatant))),
      events.on('heal', (e) => { if (e.amount >= 4) this.play('heal', at(e.combatant)); }), events.on('alert', (e) => { if (e.noticed) this.play('alert', at(e.combatant)); }), events.on('denied', (e) => { if (mine(e.combatant)) this.play('denied', at(e.combatant)); }),
    ];
    if (typeof window !== 'undefined') for (const type of ['pointerdown', 'keydown', 'touchend'] as const) { window.addEventListener(type, this.unlock); this.off.push(() => window.removeEventListener(type, this.unlock)); }
  }
  get volume(): number { return this.level; }
  set volume(v: number) { this.level = Math.min(1, Math.max(0, v)); this.applyVolume(); }
  get muted(): boolean { return this.silent; }
  set muted(v: boolean) { this.silent = v; this.applyVolume(); }

  /** Plays a recipe. `size` in metres lowers the pitch of big bodies. */
  play(id: string, at?: Vec3, gain = 1, size = 1.6): void {
    const ctx = this.context, recipe = SOUNDS[id]; if (!ctx || !this.master || !recipe || this.silent || ctx.state !== 'running') return;
    const now = ctx.currentTime; if (this.voices > 28 || now - (this.last.get(id) ?? -1) < (id === 'hoof' ? 0.012 : 0.035)) return; this.last.set(id, now);
    const ears = this.listener(); let loud = gain, pan = 0;
    if (at && ears) { const dx = at.x - ears.position.x, dz = at.z - ears.position.z, d = Math.hypot(dx, dz); loud *= 1 / (1 + (d / 7) ** 2); if (loud < 0.02) return; if (d > 0.5) pan = Math.max(-0.8, Math.min(0.8, ((-Math.cos(ears.yaw) * dx + Math.sin(ears.yaw) * dz) / d) * Math.min(1, d / 5))); }
    const out = ctx.createGain(), panner = ctx.createStereoPanner(); out.gain.value = loud; panner.pan.value = pan; out.connect(panner).connect(this.master);
    const pitch = Math.max(0.55, Math.min(1.4, Math.sqrt(1.6 / Math.max(0.3, size)))) * (0.95 + Math.random() * 0.1); let pending = recipe.length;
    this.voices++; const done = (): void => { if (--pending) return; this.voices--; panner.disconnect(); out.disconnect(); };
    for (const part of recipe) {
      const p = 'tone' in part ? part.tone : part.noise, start = now + (p.delay ?? 0), end = start + p.time, env = ctx.createGain(); let source: AudioScheduledSourceNode, frequency: AudioParam;
      env.gain.setValueAtTime(0.0001, start); env.gain.exponentialRampToValueAtTime(p.gain, start + (p.attack ?? 0.004)); env.gain.exponentialRampToValueAtTime(0.0001, end); env.connect(out);
      if ('tone' in part) { const o = ctx.createOscillator(); o.type = part.tone.wave ?? 'sine'; frequency = o.frequency; o.connect(env); source = o; }
      else { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = part.noise.type ?? 'bandpass'; f.Q.value = part.noise.q ?? 1; frequency = f.frequency; s.connect(f).connect(env); source = s; }
      frequency.setValueAtTime(p.from * pitch, start); if (p.to) frequency.exponentialRampToValueAtTime(p.to * pitch, end);
      source.onended = () => { env.disconnect(); done(); }; 'tone' in part ? source.start(start) : (source as AudioBufferSourceNode).start(start, Math.random() * 0.9); source.stop(end + 0.02);
    }
  }
  dispose(): void { for (const f of this.off) f(); void this.context?.close(); this.context = this.master = this.noise = null; }
  private readonly unlock = (): void => {
    if (!this.context) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = this.context = new AudioContext(), limiter = ctx.createDynamicsCompressor(); this.master = ctx.createGain(); this.master.connect(limiter).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.applyVolume();
    }
    if (this.context.state === 'suspended') void this.context.resume();
  };
  private applyVolume(): void { if (this.master) this.master.gain.value = this.silent ? 0 : this.level; }
}
const gunSound = (id: string): string => (SOUNDS[`gun_${id}`] ? `gun_${id}` : 'gun_rifle');
function threadIn(id: string, tags: readonly string[] | undefined): string { const t = threadOf([...tags ?? [], id]); return t && SOUNDS[t] ? t : 'magic'; }
/** True when a look has its own drawing (handy to check custom projectiles). */
export const hasLook = (name: string): boolean => lookOf(name) !== LOOKS['default'];
