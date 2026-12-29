/** "If… then…" for companions: what makes one react, and what it does then. Both are data; a game adds its own. */
import { enemies } from '../core/enemy.js';
import type { Combatant } from '../core/combatant.js';
import { Registry } from '../core/registry.js';
import { flatDistance, yawTo } from '../core/types.js';
import type { CombatWorld } from '../core/world.js';
import type { CompanionBrain } from './companion.js';
import type { Party } from './party.js';

export interface RuleContext { world: CombatWorld; self: Combatant; party: Party; brain: CompanionBrain }
export interface ConditionDefinition {
  id: string; name: string;
  /** Whom it finds: a foe, someone of the group, or nobody in particular. */
  about: 'foe' | 'friend' | 'none';
  /** Who it is about, true when it is about nobody, or false when it does not happen. */
  find(c: RuleContext): Combatant | boolean;
}
export interface ResponseDefinition {
  id: string; name: string; description: string;
  /** Only makes sense with a condition that finds one of these. */
  needs?: 'foe' | 'friend';
  /** Fights with this posture while the condition lasts; does not stop the rules below it. */
  stance?: string;
  /** False when it cannot now, and the next rule has its chance. */
  act?(c: RuleContext, who: Combatant | null): boolean;
}
export interface Rule { when: string; then: string }
export const RULE_LIMITS = { /** Rules for each companion. */ most: 3, /** Seconds between looks at the rules. */ every: 0.25, /** Metres around where a foe counts. */ sight: 18, /** Seconds falling back, and until it may do it again. */ flee: 2.5, rest: 5 };
export const conditions = new Registry<ConditionDefinition>('condition');
export const responses = new Registry<ResponseDefinition>('response');

const share = (c: Combatant): number => c.health / c.stat('maxHealth');
const foes = ({ world, self, party }: RuleContext, around: Combatant = self, range = RULE_LIMITS.sight): Combatant[] => world.enemiesOf(self).filter((o) => o.stat('visibility') > 0 && flatDistance(o.position, around.position) < range && (o.lock !== null && party.all.includes(o.lock) || self.notices(o)));
/** The nearest one that passes. */
const nearest = (c: RuleContext, test: (o: Combatant) => boolean): Combatant | false => foes(c).filter(test).sort((a, b) => flatDistance(a.position, c.self.position) - flatDistance(b.position, c.self.position))[0] ?? false;
/** With the least health, among the others of the group. */
const weakest = (list: Combatant[], below: number): Combatant | false => list.filter((c) => c.alive && share(c) < below).sort((a, b) => share(a) - share(b))[0] ?? false;
const attackers = (c: RuleContext, who: Combatant, range = 7): Combatant[] => foes(c, who, range).filter((o) => o.lock === who);

export const RULE_CONDITIONS: readonly ConditionDefinition[] = [
  { id: 'group_hurt', name: 'alguém do grupo tiver menos de 40% de vida', about: 'friend', find: ({ party }) => weakest(party.all, 0.4) },
  { id: 'leader_hurt', name: 'você tiver menos de 50% de vida', about: 'friend', find: ({ party }) => weakest([party.leader], 0.5) },
  { id: 'group_fallen', name: 'alguém do grupo cair', about: 'friend', find: ({ party }) => party.all.find((c) => c.fallen) ?? false },
  { id: 'group_pressed', name: 'alguém do grupo estiver com 2 ou mais inimigos', about: 'friend', find: (c) => c.party.all.find((o) => o !== c.self && o.alive && attackers(c, o).length >= 2) ?? false },
  { id: 'self_hurt', name: 'ele tiver menos de 35% de vida', about: 'none', find: ({ self }) => share(self) < 0.35 },
  { id: 'self_pressed', name: 'ele estiver com 2 ou mais inimigos', about: 'none', find: (c) => attackers(c, c.self, 5).length >= 2 },
  { id: 'foes_together', name: 'houver 3 ou mais inimigos juntos', about: 'foe', find: (c) => { const all = foes(c); return nearest(c, (o) => all.filter((x) => flatDistance(x.position, o.position) < 4).length >= 3); } },
  { id: 'foe_broken', name: 'um inimigo estiver com a guarda quebrada', about: 'foe', find: (c) => nearest(c, (o) => o.state === 'broken') },
  { id: 'foe_weak', name: 'um inimigo tiver menos de 30% de vida', about: 'foe', find: (c) => nearest(c, (o) => share(o) < 0.3) },
  { id: 'foe_ranged', name: 'um inimigo atacar de longe', about: 'foe', find: (c) => nearest(c, (o) => Boolean(o.gun || o.weapon?.ranged)) },
  { id: 'foe_boss', name: 'houver um chefe', about: 'foe', find: (c) => nearest(c, (o) => enemies.has(o.kind) && enemies.get(o.kind).boss === true) },
  { id: 'foe_covered', name: 'um inimigo estiver protegido', about: 'foe', find: (c) => nearest(c, (o) => o.cover !== null) },
  { id: 'foe_pinned', name: 'um inimigo estiver preso pelos tiros', about: 'foe', find: (c) => nearest(c, (o) => o.pinned) },
  { id: 'self_shot', name: 'ele estiver sob pressão dos tiros', about: 'none', find: ({ self }) => self.pressure >= 0.6 },
  { id: 'self_empty', name: 'o pente dele acabar', about: 'none', find: ({ self, brain }) => self.gun !== null && self.gun.ammo <= 0 && brain.target !== null },
  { id: 'fighting', name: 'estiver lutando', about: 'foe', find: ({ brain }) => (brain.target?.alive ? brain.target : false) },
];
for (const c of RULE_CONDITIONS) conditions.replace(c);

export const RULE_RESPONSES: readonly ResponseDefinition[] = [
  { id: 'ability', name: 'usar a habilidade', description: 'Usa a habilidade ativa assim que estiver pronta.', act: ({ brain, self, world }, who) => brain.use(world, self, who) },
  { id: 'attack', name: 'atacar esse inimigo', description: 'Passa a lutar com ele.', needs: 'foe', act: ({ brain, world }, who) => brain.prefer(world, who!) },
  { id: 'protect', name: 'proteger essa pessoa', description: 'Ataca quem está atrás dela.', needs: 'friend', act: (c, who) => { const o = attackers(c, who!, 14).sort((a, b) => flatDistance(a.position, who!.position) - flatDistance(b.position, who!.position))[0]; return o ? c.brain.prefer(c.world, o) : false; } },
  { id: 'grenade', name: 'jogar granada nele', description: 'Joga uma granada nesse inimigo, se tiver alguma.', needs: 'foe', act: ({ brain, self, world }, who) => brain.toss(world, self, who!.position) },
  { id: 'smoke', name: 'jogar fumaça', description: 'Fecha com fumaça a frente dele, ou de quem precisa.', act: ({ brain, self, world }, who) => { const to = brain.target; if (!to) return false; const at = who && who.team === self.team ? who.position : self.position, a = yawTo(at, to.position); return brain.toss(world, self, { x: at.x + Math.sin(a) * 4, y: at.y, z: at.z + Math.cos(a) * 4 }, true); } },
  { id: 'relocate', name: 'mudar de cobertura', description: 'Vai para outro lugar protegido.', act: ({ brain }) => brain.relocate() },
  { id: 'swap', name: 'trocar de arma', description: 'Pega a outra arma em vez de recarregar.', act: ({ brain, self, world }) => brain.swap(world, self) },
  { id: 'retreat', name: 'recuar', description: 'Afasta-se dos inimigos por alguns segundos.', act: ({ brain, world }) => brain.fallBack(world) },
  { id: 'defend', name: 'lutar na defensiva', description: 'Usa a postura Defensivo enquanto durar.', stance: 'defensive' },
  { id: 'press', name: 'lutar com agressividade', description: 'Usa a postura Agressivo enquanto durar.', stance: 'aggressive' },
];
for (const r of RULE_RESPONSES) responses.replace(r);

/** Can these two go together? */
export const ruleFits = (when: string, then: string): boolean => { if (!conditions.has(when) || !responses.has(then)) return false; const { needs } = responses.get(then); return !needs || needs === conditions.get(when).about; };
/** Only the ones that exist and make sense, up to the limit. */
export const cleanRules = (rules: readonly Rule[]): Rule[] => rules.filter((r) => ruleFits(r.when, r.then)).slice(0, RULE_LIMITS.most).map(({ when, then }) => ({ when, then }));
const r = (when: string, then: string): Rule => ({ when, then });
/** A good start for each role. */
export const RULE_ADVICE: Record<string, readonly Rule[]> = {
  guardian: [r('leader_hurt', 'protect'), r('group_pressed', 'ability'), r('self_hurt', 'defend')],
  duelist: [r('foe_broken', 'attack'), r('fighting', 'ability'), r('self_hurt', 'defend')],
  assassin: [r('self_pressed', 'retreat'), r('foe_ranged', 'attack'), r('fighting', 'ability')],
  marksman: [r('foes_together', 'ability'), r('foe_ranged', 'attack'), r('self_pressed', 'retreat')],
  healer: [r('group_hurt', 'ability'), r('group_fallen', 'ability'), r('self_pressed', 'retreat')],
  mage: [r('foes_together', 'ability'), r('foe_boss', 'ability'), r('self_pressed', 'retreat')],
  assault: [r('foe_covered', 'grenade'), r('self_shot', 'relocate'), r('fighting', 'ability')],
  support: [r('foes_together', 'ability'), r('leader_hurt', 'protect'), r('self_empty', 'swap')],
  scout: [r('foe_pinned', 'attack'), r('self_shot', 'relocate'), r('fighting', 'ability')],
  sniper: [r('foe_ranged', 'ability'), r('self_pressed', 'retreat'), r('self_empty', 'swap')],
  medic: [r('group_hurt', 'ability'), r('group_fallen', 'smoke'), r('self_shot', 'relocate')],
  demolisher: [r('foe_covered', 'grenade'), r('foes_together', 'ability'), r('self_empty', 'swap')],
};
