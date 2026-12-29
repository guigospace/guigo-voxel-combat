import type { AttackDefinition, AttackStep } from '../core/attack.js';
import { enemies } from '../core/enemy.js';

const s = (v: number): string => `${Number(v.toFixed(2))}s`;
function what(step: AttackStep): string {
  switch (step.do) {
    case 'strike': { const { kind, ...dims } = step.shape; return `${kind} ${Object.entries(dims).map(([k, v]) => `${k} ${v}`).join(', ')}; damage x${step.hit.damage}, guard ${step.hit.guard ?? 8}, ${step.hit.stun ?? 'flinch'}${step.hit.blockable === false ? ', cannot be blocked' : ''}${step.hit.parryable === false ? ', cannot be parried' : ''}`; }
    case 'projectile': return `${step.count ?? 1}x ${step.projectile.look} at ${step.projectile.speed} m/s; damage x${step.projectile.hit.damage}${step.projectile.zone ? ', leaves an area' : ''}`;
    case 'zone': return `${step.zone.look} radius ${step.zone.radius}${step.zone.band ? ' ring' : ''}, warning ${s(step.zone.delay ?? 0)}, lasts ${s(step.zone.duration)}; damage x${step.zone.hit.damage}`;
    default: { const { do: _, time: __, duration: ___, ...rest } = step as unknown as Record<string, unknown>; return Object.entries(rest).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', '); }
  }
}
/** Problems of readability and rhythm. `side`: enemies must give time to react, players must not wait. */
export function fairness(a: AttackDefinition, side: 'enemy' | 'player'): string[] {
  const out: string[] = [], strikes = a.steps.filter((x) => x.do === 'strike'), hits = a.steps.flatMap((x) => x.do === 'strike' ? [x.hit] : x.do === 'projectile' ? [x.projectile.hit] : x.do === 'zone' ? [x.zone.hit] : []), harmful = hits.some((h) => h.damage > 0);
  if (a.steps.length === 0) out.push('has no steps: nothing happens');
  if (side === 'player') {
    if (a.windup > 0.45) out.push(`windup of ${s(a.windup)} feels slow for a player (light 0.12-0.2, heavy 0.3-0.4)`);
    if (a.windup < 0.06 && strikes.length) out.push(`windup of ${s(a.windup)} is too short to see the movement`);
    return out;
  }
  if (!harmful) return out;
  if (a.windup < 0.35) out.push(`windup of ${s(a.windup)} is below human reaction with a margin: use 0.4 or more (fast follow-ups excepted)`);
  const never = hits.length > 0 && hits.every((h) => h.parryable === false), all = hits.every((h) => h.parryable !== false);
  if (!a.telegraph) out.push('has no telegraph: enemies should warn with "parry" or "dodge"');
  if (a.telegraph === 'parry' && never) out.push('warns "parry" but no hit can be parried');
  if (a.telegraph === 'dodge' && all && strikes.length) out.push('warns "dodge" but its hits can be parried: set parryable false or warn "parry"');
  if (a.telegraph === 'dodge' && a.windup < 0.5) out.push(`only a dodge avoids it: a windup of ${s(a.windup)} is short, use 0.5 or more`);
  if (a.recovery < 0.35) out.push(`recovery of ${s(a.recovery)} leaves no opening to punish`);
  if (!a.ai) out.push('has no "ai" hints (min, max, cooldown): brains need them to choose it');
  for (const x of a.steps) if (x.do === 'zone' && x.place === 'target' && !x.zone.grow && (x.zone.delay ?? 0) < 0.4) out.push(`area under the target warns only ${s(x.zone.delay ?? 0)}: use a delay of 0.4 or more`);
  if (a.active > 1.2 && (a.trackingActive ?? 40) > 90) out.push('stays dangerous for long and still turns fast: hard to walk around');
  return out;
}
export const sideOf = (a: AttackDefinition): 'enemy' | 'player' => (a.ai || a.telegraph || enemies.list().some((e) => e.attacks.includes(a.id)) ? 'enemy' : 'player');

/** Text view: phases in one bar and each step in its own row. `!` marks the contact. */
export function timeline(a: AttackDefinition, side = sideOf(a), width = 60): string {
  const start = Math.min(-a.windup, ...a.steps.map((x) => x.time)), end = Math.max(a.active + a.recovery, ...a.steps.map((x) => x.time + (x.duration ?? 0))), total = end - start || 1, at = (t: number): number => Math.min(width - 1, Math.max(0, Math.round(((t - start) / total) * (width - 1))));
  const bar = Array.from({ length: width }, (_, i): string => { const t = start + (i / (width - 1)) * total; return t < 0 ? '-' : t <= a.active ? '#' : '.'; }); bar[at(0)] = '!';
  const label = 12, rows = a.steps.map((x) => { const from = at(x.time), to = Math.max(from, at(x.time + (x.duration ?? 0))); return `${x.do.padEnd(label).slice(0, label)}|${' '.repeat(from)}${'='.repeat(to - from + 1)}${' '.repeat(width - 1 - to)}| ${s(x.time)}${x.duration ? ` +${s(x.duration)}` : ''} ${what(x)}`; });
  const problems = fairness(a, side);
  return [
    `${a.id} (${a.name}) motion ${a.motion}, stamina ${a.stamina}${a.mana ? `, mana ${a.mana}` : ''}${a.charge ? `, held ${s(a.charge.seconds)}${a.charge.draw ? ' (any level shoots)' : ''}` : ''}${a.telegraph ? `, warns ${a.telegraph}` : ''}${a.armor ? `, armor ${a.armor}` : ''}${a.air ? `, air ${a.air}` : ''}`,
    `windup ${s(a.windup)} - contact ! - active ${s(a.active)} # - recovery ${s(a.recovery)} . (total ${s(a.windup + a.active + a.recovery)}, at attack speed 1)`,
    `${'phases'.padEnd(label)}|${bar.join('')}|`, ...rows,
    problems.length ? `Check (as ${side}):\n${problems.map((p) => `- ${p}`).join('\n')}` : `Check (as ${side}): fine`,
  ].join('\n');
}
