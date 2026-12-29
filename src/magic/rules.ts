/** Tunable numbers of the magic. Games change them directly: `MAGIC_RULES.memoryShare = 0.5`. */
export const MAGIC_RULES = {
  /** Part of the damage taken that Memória gives back at the end. */
  memoryShare: 0.3,
  /** Repique: blows repeated, delay in seconds, part of the damage. */
  recastHits: 3, recastDelay: 0.4, recastShare: 0.5,
  /** Atado: how far it looks for a partner, slack of the tether (m), its pull (m/s) and the part of the damage the others also take. */
  boundRange: 8, boundSlack: 4, boundPull: 7, boundShare: 0.5,
  /** Fisgada: reach (m), speed (m/s) and where it lets go (m between bodies). */
  hookRange: 14, hookSpeed: 16, hookGap: 0.7,
  /** Fervor: given back per hit. */
  fervorStamina: 8, fervorHealth: 2.5,
  /** The same debuff again within this time lasts this part. */
  repeatWindow: 10, repeatFactor: 0.5,
  /** Bosses: debuffs last this part and also hurt the guard; controls they shrug off hurt it more. */
  bossDuration: 0.5, bossGuard: 12, bossControlGuard: 35,
  /** A perfect dodge leaves this part of the time of your debuffs. */
  dodgeCleanse: 0.5,
  resonance: {
    collapseRadius: 4, collapseStored: 2, collapsePower: 0.6, collapsePull: 2.5,
    fallTime: 2,
    anchorRadius: 5, anchorPower: 0.4,
    crushGuard: 70, crushPower: 0.5,
    decoyTime: 5, decoyRange: 14, decoyHealth: 45,
    refluxWindow: 3,
    panicTime: 3, panicRange: 8,
    torporTime: 4, torporPlayerTime: 1.2,
    drainHeal: 12, drainPower: 0.6,
  },
};
