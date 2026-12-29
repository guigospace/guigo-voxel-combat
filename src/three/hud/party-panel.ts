import { ABILITY, RULES, type AbilityDefinition, type Combatant } from '../../core/index.js';
import type { Action } from '../../input/bindings.js';
import type { Party } from '../../party/party.js';
import type { PartySwitcher } from '../../party/switcher.js';
import { placeOf } from '../../party/hold-choice.js';
import { roles } from '../../party/roles.js';

/** What the panel borrows from the interface around it. */
export interface PartyHost {
  el(className: string, parent?: HTMLElement): HTMLElement;
  /** Name of the button of an action, in the device in use. */
  keyOf(action: Action): string;
  touchButton(action: Action): HTMLElement | null;
  place(el: HTMLElement, x: number, y: number, z: number): boolean;
}
export const PARTY_TEXT = { go: 'Agora! (dar o sinal)', post: 'Esperando no lugar', quiet: 'Sem atacar', fallen: 'Caído', lifting: 'Sendo levantado', busy: 'Indo usar a habilidade', helping: 'Levantando', down: 'Você caiu', wait: 'O controle vai passar para outra pessoa do grupo', playing: 'Você está aqui', union: 'Ataque combinado', ready: 'Pronto', busy2: 'Não pode agora', stop: 'Em uso: escolha de novo para parar', again: 'Pronta em', coming: 'está levantando você', lift: 'Levantar', you: 'você', pinned: 'Acuado', tending: 'Fazendo curativo', dragging: 'Arrastando' };
/** What companions say, by the id of the event `callout`. */
export const CALLOUTS: Record<string, string> = { reload: 'Recarregando!', grenade: 'Granada! Saia daí!', smoke: 'Jogando fumaça!', flank_left: 'Flanco esquerdo!', flank_right: 'Flanco direito!', moving: 'Avançando!', pinned: 'Estou sob pressão!', rescue: 'Vou buscar você!', bandage: 'Fazendo curativo', sniper: 'Atirador!', down: 'Um a menos!', ready: 'Na mira!', throwing: 'Lá vai granada!', roger: 'Entendido!', no_way: 'Não consigo chegar lá!' };
export const iconOf = (role: string): string => (roles.has(role) ? roles.get(role).icon : '✦');
const text = (el: HTMLElement, v: string): void => { if (el.textContent !== v) el.textContent = v; }, flag = (el: HTMLElement, name: string, on: boolean): void => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }, value = (el: HTMLElement, name: string, v: number): void => { const s = v.toFixed(2); if (el.style.getPropertyValue(name) !== s) el.style.setProperty(name, s); };
/** Part of the pause still to go. */
export const waitOf = (c: Combatant, a: AbilityDefinition): number => Math.min(1, (c.cooldowns.get(ABILITY) ?? 0) / a.cooldown);

interface Row { root: HTMLElement; card: HTMLElement; key: HTMLElement; icon: HTMLElement; name: HTMLElement; ability: HTMLElement; health: HTMLElement; over: HTMLElement; tag: HTMLElement; bar: HTMLElement; talk: HTMLElement }
/** Companions: health, what they are doing and the button of the ability of each one. Also the marks above them. */
export class PartyPanel {
  private readonly rows = new Map<Combatant, Row>(); private readonly root: HTMLElement; private readonly down: HTMLElement; private readonly downText: HTMLElement; private readonly downBar: HTMLElement;
  constructor(private readonly host: PartyHost, parent: HTMLElement, private readonly over: HTMLElement, private readonly party: Party, private readonly switcher?: PartySwitcher) {
    this.line = host.el('gvh-tactic', parent); this.line.hidden = true; this.root = host.el('gvh-party', parent); this.down = host.el('gvh-down', over); this.down.hidden = true; const title = host.el('title', this.down); title.textContent = PARTY_TEXT.down; this.downText = host.el('what', this.down); this.downBar = host.el('gvh-charge', this.down); this.downBar.append(parent.ownerDocument.createElement('i'));
    const u = this.union = { root: host.el('gvh-union', parent) } as typeof this.union; u.key = host.el('key', u.root); const body = host.el('body', u.root); u.name = host.el('what', body); const ub = host.el('gvh-bar', body); u.fill = parent.ownerDocument.createElement('i'); ub.append(u.fill);
    this.tint = host.el('gvh-slow', over); this.wheel = host.el('gvh-wheel', over); this.wheel.hidden = true; const bar = this.slow = host.el('gvh-bar gvh-time', over); bar.append(parent.ownerDocument.createElement('i')); bar.hidden = true;
  }
  private readonly tint: HTMLElement; private readonly wheel: HTMLElement; private readonly slow: HTMLElement; private readonly choices: { root: HTMLElement; icon: HTMLElement; name: HTMLElement; what: HTMLElement; bar: HTMLElement }[] = []; private leader: Combatant | null = null;
  private readonly line: HTMLElement; private readonly union: { root: HTMLElement; key: HTMLElement; name: HTMLElement; fill: HTMLElement };
  private updateUnion(): void {
    const { party, host, union: u } = this, { value: v, full } = party.union, none = !party.companions.length, b = host.touchButton('duo'); if (u.root.hidden !== none) u.root.hidden = none; if (none) return;
    text(u.key, host.keyOf('duo')); text(u.name, full ? `${PARTY_TEXT.union}: ${PARTY_TEXT.ready.toLowerCase()}` : PARTY_TEXT.union); value(u.fill, '--v', v); flag(u.root, 'ready', full); if (b) { value(b, '--cd', 1 - v); flag(b, 'ready', full); }
  }
  private updateChoice(): void {
    const s = this.switcher, { party } = this; if (!s) return; const kind = s.choosing ? 'people' : s.tactics.choosing ? 'tactics' : s.duo.choosing ? 'duo' : '', dim = s.slow.scale < 1 ? 1 - s.slow.scale : 0;
    if (this.tint.style.opacity !== dim.toFixed(2)) this.tint.style.opacity = dim.toFixed(2);
    const full = s.slow.share >= 0.999; if (this.slow.hidden !== full) this.slow.hidden = full; if (!full) { value(this.slow.firstChild as HTMLElement, '--v', s.slow.share); flag(this.slow, 'low', s.slow.left <= 0); }
    if (this.wheel.hidden !== !kind) this.wheel.hidden = !kind; if (!kind) return;
    if (kind === 'tactics') { const list = s.tactics.options; for (let n = 0; n < Math.max(list.length, this.choices.length); n++) { const t = list[n], r = this.choice(n), now = party.tactic?.definition === t; r.root.hidden = !t; if (!t) continue; text(r.icon, t.icon); text(r.name, t.name); const wait = party.waitOf(t.id); this.put(r.root, n, list.length); text(r.what, wait > 0 ? `${PARTY_TEXT.again} ${Math.ceil(wait)} s` : now ? PARTY_TEXT.stop : t.description); (r.bar.parentElement!).hidden = true; flag(r.root, 'marked', s.tactics.marked === t); flag(r.root, 'fallen', wait > 0); flag(r.root, 'now', false); flag(r.root, 'using', now); } return; }
    for (let n = 0; n < Math.max(party.members.length, this.choices.length); n++) {
      const c = party.members[n], r = this.choice(n); this.put(r.root, n, party.members.length); r.root.hidden = !c; if (!c) continue; r.bar.parentElement!.hidden = false; flag(r.root, 'using', false);
      text(r.icon, iconOf(c.role)); text(r.name, c.name); const duo = kind === 'duo'; text(r.what, c === party.leader ? PARTY_TEXT.playing : c.fallen ? PARTY_TEXT.fallen : duo ? (party.union.able(c) ? party.union.describe(c) : PARTY_TEXT.busy2) : c.weapon?.name ?? ''); value(r.bar, '--v', c.health / c.stat('maxHealth')); flag(r.root, 'marked', (duo ? s.duo : s).marked === c); flag(r.root, 'fallen', c.fallen || (duo && c !== party.leader && !party.union.able(c))); flag(r.root, 'now', c === party.leader);
    }
  }
  /** Around the middle, where the mouse has to go. */
  private put(el: HTMLElement, n: number, count: number): void { const a = placeOf(n, count), many = count > 4, x = `${(Math.sin(a) * (many ? 13.8 : 9.6)).toFixed(1)}em`, y = `${(-Math.cos(a) * (many ? 10 : 8)).toFixed(1)}em`; if (el.style.left !== x) el.style.left = x; if (el.style.top !== y) el.style.top = y; flag(this.wheel, 'many', many); }
  private choice(n: number): (typeof this.choices)[number] {
    let r = this.choices[n]; if (r) return r; const { host } = this, root = host.el('pick', this.wheel), key = host.el('key', root); key.textContent = `${n + 1}`; const icon = host.el('icon', root), name = host.el('who', root), what = host.el('what', root), bar = host.el('gvh-bar', root), fill = root.ownerDocument.createElement('i'); bar.append(fill); return this.choices[n] = r = { root, icon, name, what, bar: fill };
  }
  /** What the player asked of this one, if anything. */
  private told(c: Combatant): string | null { const b = this.party.brainOf(c).orders, o = b.current; return o ? `${o.definition.icon} ${o.definition.name}` : b.post ? `⚑ ${PARTY_TEXT.post}` : b.fire === 'hold' ? `○ ${PARTY_TEXT.quiet}` : null; }
  private row(c: Combatant, n: number): Row {
    let r = this.rows.get(c); if (r) return r; const h = this.host, root = h.el('ally', this.root), card = h.el('card', root), body = h.el('body', root), top = h.el('top', body), name = h.el('who', top), ability = h.el('ability', top), bar = h.el('gvh-bar', body), health = root.ownerDocument.createElement('i'), over = h.el('gvh-at', this.over), box = h.el('gvh-ally', over), talk = h.el('talk', box), tag = h.el('name', box), small = h.el('gvh-bar', box), fill = root.ownerDocument.createElement('i');
    bar.append(health); small.append(fill); this.rows.set(c, r = { root, card, icon: h.el('icon', card), key: h.el('key', card), name, ability, health, over, tag, bar: fill, talk }); talk.hidden = true;
    const b = h.touchButton(`ability${n + 2}` as Action); if (b) b.hidden = false; return r;
  }
  private readonly spoken = new Map<Combatant, { text: string; until: number }>(); private now = 0;
  /** Words over the head of a companion, for a moment. */
  say(c: Combatant, id: string, seconds = 2): void { const t = CALLOUTS[id]; if (t) this.spoken.set(c, { text: t, until: this.now + seconds }); }
  update(dt = 1 / 60): void {
    this.now += dt;
    const t = this.party.tactic, poised = this.party.poised; if (this.line.hidden !== !(t || poised)) this.line.hidden = !(t || poised); if (poised) text(this.line, `${this.host.keyOf('tactics')} ${PARTY_TEXT.go}`.trim()); else if (t) text(this.line, `${t.definition.icon} ${t.definition.name}${t.target ? `: ${t.target.name}` : ''}`);
    this.updateUnion(); this.updateChoice(); if (this.leader !== this.party.leader) { this.leader = this.party.leader; for (const r of this.rows.values()) { r.root.remove(); r.over.remove(); } this.rows.clear(); }
    const { party, host } = this, { leader } = party, helper = (c: Combatant): Combatant | undefined => party.all.find((o) => o.helping?.target === c);
    for (const [n, c] of party.companions.entries()) {
      const r = this.row(c, n), a = c.ability, share = c.health / c.stat('maxHealth'), busy = party.brainOf(c).order !== null || Boolean(c.attack?.ability), wait = a ? waitOf(c, a) : 1, action = `ability${n + 2}` as Action, icon = iconOf(c.role), by = c.fallen ? helper(c) : undefined;
      text(r.name, `${c.name}${c.blocks > 0 ? ` ✚${c.bandages}` : ''}${c.mount ? ' ♞' : ''}`); text(r.icon, icon); text(r.key, host.keyOf(action)); text(r.ability, c.fallen ? (by ? PARTY_TEXT.lifting : PARTY_TEXT.fallen) : c.helping ? PARTY_TEXT.helping : c.tending ? PARTY_TEXT.tending : c.dragging ? `${PARTY_TEXT.dragging} ${c.dragging.name}` : c.pinned ? PARTY_TEXT.pinned : this.told(c) ?? a?.name ?? '');
      value(r.health, '--v', share); value(r.bar, '--v', share); value(r.card, '--cd', wait); flag(r.root, 'fallen', c.fallen); flag(r.root, 'weak', c.alive && share < 0.35); flag(r.card, 'busy', busy && c.alive); flag(r.card, 'ready', wait <= 0 && c.alive && !busy);
      const b = host.touchButton(action); if (b) { text(b, icon); value(b, '--cd', wait); flag(b, 'poor', !c.alive); if (a) { const label = `${c.name}: ${a.name}`; if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label); } }
      const words = this.spoken.get(c), talks = words !== undefined && words.until > this.now && c.alive; if (r.talk.hidden === talks) r.talk.hidden = !talks; if (talks) text(r.talk, words.text);
      const d = Math.hypot(c.position.x - leader.position.x, c.position.z - leader.position.z); r.over.hidden = !(c.fallen || share < 0.35 || talks || d < 12) || !host.place(r.over, c.position.x, c.position.y + (c.fallen ? 0.9 : c.height + 0.45), c.position.z); if (r.over.hidden) continue;
      text(r.tag, c.fallen ? `✚ ${c.name}` : `${icon} ${c.name}`); flag(r.over, 'fallen', c.fallen); flag(r.over, 'whole', share > 0.99);
    }
    const off = !leader.fallen; if (this.down.hidden !== off) this.down.hidden = off; if (off) return;
    const by = helper(leader); text(this.downText, by ? `${by.name} ${PARTY_TEXT.coming}` : PARTY_TEXT.wait); value(this.downBar.firstChild as HTMLElement, '--v', by ? by.helping!.time / RULES.reviveTime : 0);
  }
}
