/** Numbers of the enemies' senses and behaviour. Change them directly: `BRAIN_RULES.meleeTokens = 1`. */
/** Fighting on horseback. Metres and seconds. */
export const SADDLE_RULES = {
  /** Circles who it fights at this distance while it waits, with a blade; from afar, between these two. */
  circle: 8, afar: [7, 16] as const,
  /** The last enemy of its side does not run in circles from who cannot catch it: it shoots from this near. */
  last: 4.5,
  /** With a blade: rides past, and turns back after this far or this long. */
  away: 10, pass: 2.2,
  /** Keeps this much breath of the mount: below it, only trots. */
  breath: 30,
  /** On what flies: metres above the target while it shoots or waits (a blade waits a little lower), from how far it comes down to strike, and share of the breath with which it takes off again. */
  above: 4.5, swoop: 13, rested: 0.75,
  /** Gives up only when this far from its post. */
  leash: 70,
};
/** On foot, against somebody who comes at a gallop. Metres and seconds. */
export const CHARGE_RULES = {
  /** Sees it coming this long before, and decides once. */
  see: 1.15,
  /** Chance of getting out of the way, besides the one of dodging blows; who has an attack for it (tag `brace`) stands firm this often. */
  evade: 0.55, brace: 0.75,
  /** Of the ones who get out: part that runs aside at once; the others roll at the last moment. */
  aside: 0.4, roll: 0.36,
  /** Thrown: goes back to its mount when it is this near and nobody else is. */
  remount: 14, alone: 5, rest: 3,
};
export const BRAIN_RULES = {
  /** Metres and half angle (radians) of the vision cone. */
  viewRange: 15, viewAngle: 1.1,
  /** Crouching multiplies how visible you are. */
  crouchVisibility: 0.5, proneVisibility: 0.32,
  /** Felt without looking, unless crouched. */
  touchRange: 1.4,
  /** Awareness per second, far and near. */
  noticeFar: 0.8, noticeNear: 4,
  /** Lost per second without seeing anything. */
  forget: 0.14,
  /** Seconds it still knows where someone is after losing sight. */
  memory: 3.5,
  /** Seconds a hit keeps a blind or fooled enemy aware. */
  hurtMemory: 0.8,
  searchTime: 6,
  /** Who notices someone warns allies this near, after a moment. */
  alertRange: 8, alertDelay: 0.5,
  /** Who made the most to deserve it seems this many metres nearer when choosing a target. */
  threatMetres: 8,
  /** Gives up when this far from its post. */
  leash: 32,
  /** Simultaneous attackers on the same target. */
  meleeTokens: 2, rangedTokens: 1,
  /** The same for those who fight with firearms from behind cover. */
  gunTokens: 3,
  /** Seconds a group of gunners keeps shooting positions around someone nobody sees any more, before going to look. */
  gunMemory: 11,
  /** Reloads when hidden with less than this part of the magazine. */
  gunReload: 0.35,
  /** Seconds between the starts of two attacks on the same target, whoever makes them; 0 lets them overlap. */
  attackGap: 1,
  /** The same two for who fights beside a player: they do not wait so much for each other. */
  partyTokens: 3, partyGap: 0.3,
  /** Longer pauses in a crowd: 0.4 adds 40% for each ally fighting the same target. */
  crowdPause: 0.4,
  /** Off: in a group, who is behind the target walks around to where it can be seen before attacking. */
  fromBehind: false,
  /** Seconds between attacks of the same enemy, [min, max]. */
  pause: [0.7, 1.6] as [number, number],
  /** Multiplies every pause: above 1 is an easier game. */
  pauseScale: 1,
};
