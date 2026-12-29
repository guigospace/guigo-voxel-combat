import type { Combatant } from '../../core/index.js';
import type { CommandControls, WheelOption } from '../../input/command-controls.js';
import type { Bindings, Device } from '../../input/bindings.js';
import { keyName } from '../../input/key-names.js';
import { FIRE_ICONS, FIRE_NAMES, VIEW_COMMANDS, type CommandView, type ViewCommand, type ViewRefusal } from '../../party/command-view.js';
import { placeOf } from '../../party/hold-choice.js';
import type { Doing } from '../../party/forecast.js';
import type { Party } from '../../party/party.js';
import type { TacticDefinition } from '../../party/tactics.js';
import { iconOf } from '../hud/party-panel.js';

/** Texts, to translate or rename. */
export const COMMAND_TEXT = {
  title: 'Visão tática', all: 'Todos', alone: 'Por conta própria', waiting: 'Esperando', fallen: 'Caído', signed: 'espera o sinal', group: 'Grupo', where: 'Escolha onde', whom: 'Escolha quem', you: 'você',
  does: { go: '', shoot: 'atira', pin: 'atira sem parar', advance: 'avança', attack: 'ataca', flank: 'pelo flanco', watch: 'vigia', hide: 'se esconde', near: 'fica perto', throw: 'joga a granada', smoke: 'joga a fumaça', help: 'ajuda', ability: 'habilidade', stay: 'fica' } satisfies Record<Doing, string>, again: 'toque de novo para confirmar', ends: 'Encerrar',
  chain: 'Em sequência', sign: 'Ao meu sinal', go: 'Agora!', recall: 'Voltar para mim', close: 'Fechar',
  smart: { move: 'Mover para cá', attack: 'Atacar', lift: 'Levantar', guard: 'Proteger' },
  refusals: { nobody: 'Ninguém disponível', target: 'Aponte para um inimigo', place: 'Escolha um lugar', cooldown: 'Ainda não está pronto', grenade: 'Sem granadas', smoke: 'Sem fumaça', bandage: 'Sem curativos', healthy: 'Não precisa de curativo', weapon: 'Não com essa arma', cover: 'Nenhum abrigo por perto', ability: 'Sem habilidade', union: 'A barra de união ainda não encheu', tactic: 'Não dá para fazer isso agora', mount: 'Sem montaria' } satisfies Record<ViewRefusal, string>,
  hints: {
    keyboard: [['Clique', 'escolher aliado'], ['Botão direito', 'mover ou atacar'], ['Arrastar', 'escolher vários'], ['Roda', 'aproximar'], ['Botão do meio', 'girar']],
    gamepad: [['← ↓ →', 'escolher aliado'], ['↑', 'todos'], ['RB / LB', 'próximo alvo'], ['A', ''], ['Segurar Y', 'ações'], ['Segurar X', 'comportamento'], ['Segurar Select', 'grupo'], ['LT', 'em sequência'], ['RT', 'ao meu sinal'], ['Segurar B', 'voltar para mim']],
    touch: [],
  } as Record<Device, readonly (readonly [string, string])[]>,
};
/** What a companion is doing for the player, in a few words. */
export function doingOf(party: Party, c: Combatant): string { return `${c.mount ? '♞ ' : ''}${taskOf(party, c)}`; }
function taskOf(party: Party, c: Combatant): string {
  if (c.fallen) return COMMAND_TEXT.fallen; const book = party.brainOf(c).orders, o = book.queue[0]; if (!o) return book.post ? COMMAND_TEXT.waiting : party.tactic?.definition.name ?? COMMAND_TEXT.alone;
  const more = book.queue.length - 1; return `${o.definition.name}${o.target && o.target !== c ? `: ${o.target === party.leader ? COMMAND_TEXT.you : o.target.name}` : ''}${o.signal ? ` (${COMMAND_TEXT.signed})` : ''}${more ? ` +${more}` : ''}`;
}
const CSS = `
.gvc{--ink:#12151c;--paper:#f4efe2;--cut:polygon(4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px),0 4px,4px 4px);
position:absolute;inset:0;z-index:15;overflow:hidden;pointer-events:none;color:var(--paper);font:600 clamp(12px,1.55vmin,16px)/1.25 "Trebuchet MS",system-ui,sans-serif;user-select:none;-webkit-user-select:none;box-shadow:inset 0 0 18vmin 2vmin rgba(16,38,66,.6)}
.gvc[hidden],.gvc [hidden]{display:none!important}.gvc *{box-sizing:border-box}
.gvc button{font:inherit;color:inherit;border:0;margin:0;cursor:none;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.gvc.touch button{cursor:pointer}
.gvc-top{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + .8em);transform:translateX(-50%);display:grid;justify-items:center;gap:.35em;text-align:center;text-shadow:0 1px 2px #000,0 0 3px #000}
.gvc-top b{font-size:1.25em}.gvc-top .note{padding:.25em .8em;background:#ff8a6a;color:#1b1a16;text-shadow:none;clip-path:var(--cut)}.gvc-top .ask{padding:.25em .8em;background:#ffd24a;color:#1b1a16;text-shadow:none;clip-path:var(--cut)}
.gvc-who{position:absolute;left:calc(env(safe-area-inset-left,0px) + 1em);top:calc(env(safe-area-inset-top,0px) + .8em);display:grid;gap:.4em;width:16.5em}
.gvc-who button{position:relative;display:grid;grid-template-columns:2.1em 1fr;gap:.1em .5em;align-items:center;text-align:left;padding:.45em .6em;min-height:3.1em;background:rgba(18,21,28,.8);clip-path:var(--cut);border-left:.3em solid transparent}
.gvc-who button.on{background:rgba(12,62,102,.94);border-color:#3fb8ff}.gvc-who button.fallen{color:#ff8a6a}.gvc-who button.all{min-height:2.3em}
.gvc-who .icon{grid-row:1/4;font-size:1.5em;text-align:center}.gvc-who .all .icon{grid-row:1}.gvc-who .name{display:flex;justify-content:space-between;gap:.5em}.gvc-who .name u{text-decoration:none;color:#ffd24a;font-size:.85em}
.gvc-who .bar{height:.45em;background:rgba(0,0,0,.5)}.gvc-who .bar i{display:block;height:100%;transform-origin:0 50%;transform:scaleX(var(--v,1));background:#3fb8ff}
.gvc-who .doing{font-size:.82em;opacity:.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gvc-low{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + .8em);display:grid;justify-items:center;gap:.45em;padding:0 calc(env(safe-area-inset-right,0px) + 1em) 0 calc(env(safe-area-inset-left,0px) + 1em)}
.gvc-row{display:flex;flex-wrap:wrap;justify-content:center;gap:.3em;max-width:100%}
.gvc-row button{position:relative;min-width:5.6em;height:3.9em;padding:.3em .5em;background:rgba(18,21,28,.84);clip-path:var(--cut);display:grid;justify-items:center;align-content:center;gap:.05em}
.gvc-row button .icon{font-size:1.25em;line-height:1;color:#7fd2ff}.gvc-row button .name{font-size:.8em;white-space:nowrap}.gvc-row button u{position:absolute;left:.4em;top:.2em;font-size:.74em;text-decoration:none;color:#ffd24a}
.gvc-row.group button,.gvc-row.ways button{min-width:0;height:2.2em;grid-auto-flow:column;gap:.45em;padding:.2em .8em}.gvc-row.group button .icon,.gvc-row.ways button .icon{font-size:1em}.gvc-row.ways button u{position:static}.gvc-row.group span.label{align-self:center;font-size:.85em;text-shadow:0 1px 2px #000,0 0 3px #000}
.gvc-row button.hot,.gvc-row button.hot :is(.icon,u){background:#ffd24a;color:#1b1a16}.gvc-row button.hot :is(.icon,u){background:none}.gvc-row button.poor{opacity:.5}.gvc-row button.over{box-shadow:inset 0 0 0 .18em #f4efe2}
.gvc-hints{display:flex;flex-wrap:wrap;justify-content:center;gap:.3em 1em;font-size:.86em;text-shadow:0 1px 2px #000,0 0 3px #000}.gvc-hints b{color:#ffd24a;margin-right:.4em}
.gvc.gamepad .gvc-row{display:none}.gvc.gamepad .gvc-hints{font-size:1em;padding:.5em 1em;background:rgba(18,21,28,.8);clip-path:var(--cut)}
.gvc-at{position:absolute;left:0;top:0;will-change:transform}.gvc-tag{transform:translate(-50%,-100%);text-align:center;font-size:.84em;white-space:nowrap;text-shadow:0 1px 2px #000,0 0 3px #000}.gvc-tag .bar{height:.35em;width:5em;margin:.1em auto 0;background:rgba(0,0,0,.6)}.gvc-tag .bar i{display:block;height:100%;transform-origin:0 50%;transform:scaleX(var(--v,1));background:#ff5a48}.gvc-tag.friend .bar i{background:#3fb8ff}.gvc-tag.friend span{padding:0 .35em;background:rgba(12,62,102,.85)}
.gvc-ghost{transform:translate(-50%,-100%);padding:.05em .45em;white-space:nowrap;font-size:.82em;background:rgba(244,239,226,.92);color:#12151c;clip-path:var(--cut)}
.gvc-arrow{width:1.5em;height:1.5em;background:#f4efe2;clip-path:polygon(0 0,100% 38%,55% 52%,40% 100%);filter:drop-shadow(0 0 1px #000)}
.gvc-say{position:absolute;left:1.7em;top:.9em;white-space:nowrap;padding:.15em .6em;background:rgba(18,21,28,.88);clip-path:var(--cut)}.gvc-say.foe{background:rgba(150,38,24,.94)}.gvc-say.armed{background:#ffd24a;color:#1b1a16}
.gvc-box{position:absolute;border:2px solid #3fb8ff;background:rgba(63,184,255,.16)}
.gvc-wheel{position:absolute;left:50%;top:46%;font-size:1.05em}.gvc-wheel .pick{position:absolute;width:10.4em;height:5em;margin:-2.5em 0 0 -5.2em;padding:.4em;background:rgba(18,21,28,.9);clip-path:var(--cut);display:grid;justify-items:center;align-content:center;text-align:center}
.gvc-wheel .icon{font-size:1.4em;line-height:1;color:#7fd2ff}.gvc-wheel .what{font-size:.72em;opacity:.85;line-height:1.15}.gvc-wheel .on{background:#ffd24a;color:#1b1a16}.gvc-wheel .on .icon{color:#1b1a16}.gvc-wheel .poor{opacity:.55}.gvc-wheel.sure .pick:not(.on){opacity:.28}
.gvc-leave{position:absolute;left:50%;top:60%;width:14em;margin-left:-7em;text-align:center;text-shadow:0 1px 2px #000,0 0 3px #000}.gvc-leave .bar{height:.5em;margin-top:.2em;background:rgba(0,0,0,.6)}.gvc-leave i{display:block;height:100%;background:#ffd24a;transform-origin:0 50%;transform:scaleX(var(--v,0))}
.gvc.touch .gvc-low{gap:.3em;justify-items:stretch}.gvc.touch .gvc-row{flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;pointer-events:auto;touch-action:pan-x;scrollbar-width:none}.gvc.touch .gvc-row button{flex:none;height:46px}.gvc.touch .gvc-row u,.gvc.touch .gvc-who u,.gvc.touch .gvc-at.pointer{display:none}
.gvc.touch .gvc-who{width:13em;gap:.25em}.gvc.touch .gvc-who button{min-height:44px;padding:.25em .5em}.gvc.touch .gvc-who button.all{min-height:40px}
@media (orientation:portrait){.gvc.touch .gvc-top{top:calc(env(safe-area-inset-top,0px) + 4.6em);left:auto;right:1em;transform:none;justify-items:end;text-align:right;max-width:calc(100% - 15.5em)}}
@media (max-height:480px){.gvc.touch .gvc-low{grid-template-columns:auto minmax(0,1fr);gap:.3em .8em}.gvc.touch .gvc-row.bar{grid-column:1/3}.gvc.touch .gvc-row.ways{grid-row:2;grid-column:1}.gvc.touch .gvc-row.group{grid-row:2;grid-column:2}.gvc.touch .gvc-row.ways button{min-width:44px}.gvc.touch .gvc-row.ways .name{display:none}.gvc.touch .gvc-row.ways .icon{font-size:1.4em}.gvc.touch .gvc-who{width:11.5em}.gvc.touch .gvc-who .doing{font-size:.76em}}`;
const text = (el: HTMLElement, v: string): void => { if (el.textContent !== v) el.textContent = v; }, flag = (el: HTMLElement, name: string, on: boolean): void => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }, show = (el: HTMLElement, on: boolean): void => { if (el.hidden === on) el.hidden = !on; };
interface Card { root: HTMLElement; icon: HTMLElement; name: HTMLElement; key: HTMLElement; bar: HTMLElement; doing: HTMLElement }
interface Tool { root: HTMLElement; icon: HTMLElement; name: HTMLElement; key: HTMLElement; update(root: HTMLElement): void }
export interface CommandHudOptions { container: HTMLElement; view: CommandView; controls: CommandControls; bindings: Bindings; /** Pixels of a point of the world, or null behind the camera. */ project(x: number, y: number, z: number): { x: number; y: number } | null }

/** Interface of the view from above: companions, commands, the pointer, the wheels of the gamepad and names over people. */
export class CommandHud {
  private readonly doc: Document; private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly note: HTMLElement; private readonly ask: HTMLElement; private readonly cards: HTMLElement; private readonly all: HTMLElement; private readonly rows = new Map<Combatant, Card>(); private readonly tools: Tool[] = []; private readonly groupRow: HTMLElement; private groupKey = '';
  private readonly hints: HTMLElement; private readonly pointer: HTMLElement; private readonly say: HTMLElement; private readonly box: HTMLElement; private readonly wheel: HTMLElement; private readonly picks: { root: HTMLElement; icon: HTMLElement; name: HTMLElement; what: HTMLElement }[] = []; private readonly leave: HTMLElement; private readonly tags = new Map<Combatant, { root: HTMLElement; name: HTMLElement; bar: HTMLElement }>();
  private readonly ghosts: { root: HTMLElement; tag: HTMLElement }[] = []; private readonly ids = new WeakMap<HTMLElement, ViewCommand>();
  private readonly actions = new WeakMap<HTMLElement, (queue: boolean) => void>(); private refused = 0; private noteTime = 0; private device: Device | null = null; private readonly allKey: HTMLElement; private order = ''; private over: HTMLElement | null = null;
  constructor(private readonly o: CommandHudOptions) {
    const { container, view } = o; this.doc = container.ownerDocument; this.style = this.doc.createElement('style'); this.style.textContent = CSS; this.root = this.doc.createElement('div'); this.root.className = 'gvc'; this.root.hidden = true; container.append(this.style, this.root);
    const top = this.el('gvc-top', this.root), title = this.doc.createElement('b'); title.textContent = COMMAND_TEXT.title; top.append(title); this.ask = this.el('ask', top); this.note = this.el('note', top); this.note.hidden = this.ask.hidden = true;
    this.cards = this.el('gvc-who', this.root); this.all = this.button(this.cards, 'all', () => view.select(null)); text(this.el('icon', this.all), '✱'); const n = this.el('name', this.all), key = this.allKey = this.doc.createElement('u'), label = this.doc.createElement('span'); label.textContent = COMMAND_TEXT.all; n.append(label, key);
    const low = this.el('gvc-low', this.root), bar = this.el('gvc-row bar', low); this.groupRow = this.el('gvc-row group', low); const ways = this.el('gvc-row ways', low); this.hints = this.el('gvc-hints', low);
    for (const c of VIEW_COMMANDS) if (c.bar) this.command(bar, c, keyName(c.key));
    this.tool(ways, '⋯', COMMAND_TEXT.chain, 'Shift', () => { view.chain = !view.chain; }, (r) => flag(r, 'hot', o.controls.queue));
    this.tool(ways, '⚐', COMMAND_TEXT.sign, 'Espaço', () => { view.sign(); }, (r) => { const poised = view.party.poised; text(r.children[2] as HTMLElement, poised ? COMMAND_TEXT.go : COMMAND_TEXT.sign); flag(r, 'hot', view.signal || poised); });
    this.tool(ways, '⇲', COMMAND_TEXT.recall, 'Z', () => view.recall(), () => undefined); this.tool(ways, '✕', COMMAND_TEXT.close, keyName(o.bindings.keyboard.command?.[0] ?? ''), () => view.hide(), () => undefined);
    this.box = this.el('gvc-box', this.root); this.box.hidden = true; this.wheel = this.el('gvc-wheel', this.root); this.wheel.hidden = true; this.leave = this.el('gvc-leave', this.root); this.leave.hidden = true; text(this.el('', this.leave), COMMAND_TEXT.recall); this.el('bar', this.leave).append(this.doc.createElement('i'));
    this.pointer = this.el('gvc-at pointer', this.root); this.el('gvc-arrow', this.pointer); this.say = this.el('gvc-say', this.pointer);
  }
  private el(className: string, parent: HTMLElement): HTMLElement { const e = this.doc.createElement('div'); e.className = className; parent.append(e); return e; }
  private button(parent: HTMLElement, className: string, run: (queue: boolean) => void): HTMLElement {
    const b = this.doc.createElement('button'); b.type = 'button'; b.className = className; b.dataset['press'] = '1'; b.tabIndex = -1; this.actions.set(b, run); parent.append(b);
    // with the mouse captured these never come: the pointer of the view presses them through `press`
    b.addEventListener('click', (e) => { e.preventDefault(); run(this.o.controls.queue); }); return b;
  }
  /** Presses what is under a point of the canvas. */
  press(x: number, y: number, queue: boolean): boolean { const b = this.at(x, y); if (!b) return false; this.actions.get(b)?.(queue); return true; }
  private at(x: number, y: number): HTMLElement | null { const r = this.root.getBoundingClientRect(), e = this.doc.elementFromPoint?.(r.left + x, r.top + y); return (e?.closest('[data-press]') as HTMLElement | null | undefined) ?? null; }
  private tool(parent: HTMLElement, icon: string, name: string, key: string, run: (queue: boolean) => void, update: Tool['update']): Tool { const root = this.button(parent, '', run), k = this.doc.createElement('u'); k.textContent = key; root.append(k); const i = this.el('icon', root), n = this.el('name', root); i.textContent = icon; n.textContent = name; if (name) root.setAttribute('aria-label', name); const t = { root, icon: i, name: n, key: k, update }; this.tools.push(t); return t; }
  private command(parent: HTMLElement, c: ViewCommand, key: string): void {
    const { view } = this.o, t: Tool = this.tool(parent, c.icon, c.name, key, (queue) => view.press(c, queue), (r) => {
      flag(r, 'hot', view.armed === c || (c.id === 'stay' && view.chosen.every((o) => view.party.brainOf(o).orders.post)) || (c.id === 'fire' && view.fire !== 'free')); const who = view.chosen, one = who.length === 1 ? who[0]! : null;
      if (c.id === 'fire') { text(t.icon, FIRE_ICONS[view.fire]); text(t.name, FIRE_NAMES[view.fire]); } else if (c.state) text(t.name, `${c.name}: ${c.state(view)}`); if (c.id === 'ability') { text(t.name, one?.ability?.name ?? c.name); }
      flag(r, 'poor', view.barred(c) !== null);
    }); t.root.title = c.description; this.ids.set(t.root, c);
  }
  /** Tactics that need to know where, or on whom, wait for the next click like the other commands. */
  private updateGroup(): void {
    const { view } = this.o, list = view.tactics, key = list.map((t) => t.id).join(); if (key === this.groupKey) return; this.groupKey = key; for (const c of [...this.groupRow.children]) c.remove(); for (let i = this.tools.length - 1; i >= 0; i--) if (!this.tools[i]!.root.parentElement) this.tools.splice(i, 1);
    const label = this.doc.createElement('span'); label.className = 'label'; label.textContent = COMMAND_TEXT.group; this.groupRow.append(label);
    for (const t of list as readonly TacticDefinition[]) { const c: ViewCommand = { id: `tactic_${t.id}`, name: t.name, icon: t.icon, description: t.description, key: '', needs: t.focus ? 'foe' : t.around === 'place' && !t.fallback ? 'place' : 'none', wheel: null, bar: true, run: (v) => { v.tactic(t); return null; } }; const b = this.tool(this.groupRow, t.icon, t.name, '', (queue) => {
      // a finger cannot rest on a button to see: the first touch shows, the second one does
      if (this.device !== 'touch' || c.needs !== 'none') view.press(c, queue); else if (view.armed?.id === c.id) view.run(c, queue); else view.armed = c;
    }, (r) => { flag(r, 'hot', view.armed?.id === c.id || view.party.tactic?.definition === t); flag(r, 'poor', view.party.waitOf(t.id) > 0); }); b.root.title = t.description; this.ids.set(b.root, c); }
  }
  private card(c: Combatant): Card {
    let r = this.rows.get(c); if (r) return r; const { view } = this.o, root = this.button(this.cards, '', (queue) => (this.device === 'touch' ? view.select(c, view.selected.length > 0) : view.select(c, queue))), icon = this.el('icon', root), top = this.el('name', root), name = this.doc.createElement('span'), key = this.doc.createElement('u'), bar = this.el('bar', root), fill = this.doc.createElement('i'), doing = this.el('doing', root); top.append(name, key); bar.append(fill);
    this.rows.set(c, r = { root, icon, name, key, bar: fill, doing }); return r;
  }
  update(dt: number): void {
    const { view, controls } = this.o; show(this.root, view.open); if (!view.open) { if (this.tags.size) { for (const t of this.tags.values()) t.root.remove(); this.tags.clear(); } return; }
    const { party, cursor } = view; if (this.device !== controls.device) { this.device = controls.device; for (const d of ['keyboard', 'gamepad', 'touch']) flag(this.root, d, d === this.device); this.hint(); }
    const people = party.companions.map((c) => c.id).join(); if (people !== this.order) { this.order = people; for (const r of this.rows.values()) r.root.remove(); this.rows.clear(); }
    text(this.allKey, this.device === 'gamepad' ? '↑' : '4'); flag(this.all, 'on', !view.selected.length);
    for (const [i, c] of party.companions.entries()) { const r = this.card(c), book = party.brainOf(c).orders; text(r.icon, iconOf(c.role)); text(r.name, c.name); text(r.key, `${book.fire === 'free' ? '' : `${FIRE_ICONS[book.fire]} `}${this.device === 'gamepad' ? ['←', '↓', '→'][i] ?? '' : i + 1}`); text(r.doing, doingOf(party, c)); r.bar.style.setProperty('--v', (c.health / c.stat('maxHealth')).toFixed(2)); flag(r.root, 'on', view.selected.includes(c)); flag(r.root, 'fallen', c.fallen); }
    this.updateGroup(); for (const t of this.tools) t.update(t.root); if (this.device === 'gamepad') this.hint();
    // ---- messages ----
    if (view.refusal.at !== this.refused) { this.refused = view.refusal.at; text(this.note, COMMAND_TEXT.refusals[view.refusal.reason]); this.noteTime = 1.6; } this.noteTime = Math.max(0, this.noteTime - dt); show(this.note, this.noteTime > 0);
    const a = view.armed; show(this.ask, a !== null || view.signal); if (a) text(this.ask, `${a.icon} ${a.name}: ${(a.needs === 'none' ? COMMAND_TEXT.again : a.needs === 'place' ? COMMAND_TEXT.where : COMMAND_TEXT.whom).toLowerCase()}`); else if (view.signal) text(this.ask, `⚐ ${COMMAND_TEXT.sign}`);
    // ---- pointer ----
    const mouse = this.device === 'keyboard', at = mouse ? controls.pointer : this.o.project(cursor.at.x, cursor.at.y, cursor.at.z), over = mouse ? this.at(controls.pointer.x, controls.pointer.y) : null; if (over !== this.over) { this.over?.classList.remove('over'); over?.classList.add('over'); this.over = over; }
    // resting on a button shows what it would do; the ground under the bar means nothing
    const c = over ? this.ids.get(over) : null; view.pointing = !over ? null : c && c.needs === 'none' && c.id !== view.armed?.id ? c.id : 'none';
    show(this.pointer, at !== null && this.device !== 'touch' && !controls.wheel); if (at) this.pointer.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`; show(this.pointer.firstChild as HTMLElement, mouse); show(this.say, !over && view.chosen.length > 0);
    const w = cursor.who, what = view.obvious; text(this.say, a ? a.name : `${COMMAND_TEXT.smart[what]}${what === 'move' || !w ? '' : `: ${w === party.leader ? COMMAND_TEXT.you : w.name}`}`); flag(this.say, 'foe', !a && what === 'attack'); flag(this.say, 'armed', a !== null);
    const b = controls.box; show(this.box, b !== null); if (b) { const p = controls.pointer; Object.assign(this.box.style, { left: `${Math.min(b.x, p.x)}px`, top: `${Math.min(b.y, p.y)}px`, width: `${Math.abs(b.x - p.x)}px`, height: `${Math.abs(b.y - p.y)}px` }); }
    this.updateGhosts(); this.updateWheel(); show(this.leave, controls.leaving > 0.25); (this.leave.children[1]!.firstChild as HTMLElement).style.setProperty('--v', controls.leaving.toFixed(2)); this.updateTags();
  }
  private hint(): void {
    const d = this.device ?? 'keyboard', { view } = this.o, list = COMMAND_TEXT.hints[d], what = COMMAND_TEXT.smart[view.obvious].toLowerCase(), key = `${d}${d === 'gamepad' ? what + String(view.party.poised) : ''}`; if (this.hints.dataset['for'] === key) return; this.hints.dataset['for'] = key; for (const c of [...this.hints.children]) c.remove();
    for (const [k, does] of list) { const s = this.doc.createElement('span'), b = this.doc.createElement('b'), t = this.doc.createElement('span'); b.textContent = k; t.textContent = k === 'A' ? what : k === 'RT' && view.party.poised ? COMMAND_TEXT.go : does; s.append(b, t); this.hints.append(s); }
  }
  /** Who each doll is, and what it will be doing there. */
  private updateGhosts(): void {
    const { view, project } = this.o, f = view.preview(), list = f?.moves.filter((m) => m.does !== 'stay') ?? []; let used = 0;
    const put = (at: { x: number; y: number; z: number }, words: string): void => { const p = project(at.x, at.y, at.z); if (!p) return; let g = this.ghosts[used]; if (!g) { const root = this.el('gvc-at', this.root); g = this.ghosts[used] = { root, tag: this.el('gvc-ghost', root) }; this.root.insertBefore(root, this.root.firstChild); } const wide = words.length * 7 + 14; let y = p.y; for (let n = 0; n < 4 && this.ghostPlaces.some((o) => Math.abs(o.x - p.x) < (o.wide + wide) / 2 && Math.abs(o.y - y) < 20); n++) y -= 21; this.ghostPlaces.push({ x: p.x, y, wide }); show(g.root, true); g.root.style.transform = `translate(${p.x.toFixed(1)}px,${y.toFixed(1)}px)`; text(g.tag, words); used++; };
    this.ghostPlaces.length = 0; for (const m of list) { const does = COMMAND_TEXT.does[m.does]; put({ ...m.at, y: m.at.y + m.who.height * (m.at.cover?.low ? 0.66 : 1) + 0.2 }, does ? `${m.who.name}: ${does}` : m.who.name); } if (f?.ends) put(view.party.leader.position, COMMAND_TEXT.ends);
    for (let i = used; i < this.ghosts.length; i++) show(this.ghosts[i]!.root, false);
  }
  private readonly ghostPlaces: { x: number; y: number; wide: number }[] = [];
  private updateWheel(): void {
    const w = this.o.controls.wheel; show(this.wheel, w !== null); if (!w) return; flag(this.wheel, 'sure', w.marked >= 0); const n = w.options.length;
    for (let i = 0; i < Math.max(n, this.picks.length); i++) {
      let p = this.picks[i]; if (!p) { const root = this.el('pick', this.wheel); p = this.picks[i] = { root, icon: this.el('icon', root), name: this.el('name', root), what: this.el('what', root) }; } const o: WheelOption | undefined = w.options[i]; show(p.root, o !== undefined); if (!o) continue;
      const a = placeOf(i, n); p.root.style.left = `${(Math.sin(a) * 15).toFixed(1)}em`; p.root.style.top = `${(-Math.cos(a) * 11).toFixed(1)}em`; text(p.icon, o.icon); text(p.name, o.name); text(p.what, o.state); flag(p.root, 'on', i === w.marked); flag(p.root, 'poor', !o.ready);
    }
  }
  private updateTags(): void {
    const { view, project } = this.o, { party } = view, people = [...view.foes, ...party.all.filter((c) => c.alive || c.fallen)];
    for (const [c, t] of this.tags) if (!people.includes(c)) { t.root.remove(); this.tags.delete(c); }
    for (const c of people) {
      let t = this.tags.get(c); if (!t) { const root = this.el('gvc-at', this.root), tag = this.el(`gvc-tag${c.team === party.leader.team ? ' friend' : ''}`, root), name = this.doc.createElement('span'), bar = this.el('bar', tag), fill = this.doc.createElement('i'); bar.append(fill); tag.insertBefore(name, bar); this.tags.set(c, t = { root, name, bar: fill }); this.root.insertBefore(root, this.root.firstChild); }
      const p = project(c.position.x, c.position.y + (c.fallen ? 0.6 : c.height) + 0.25, c.position.z); show(t.root, p !== null); if (!p) continue; t.root.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; text(t.name, c.fallen ? `✚ ${c.name}` : c.name); t.bar.style.setProperty('--v', (c.health / c.stat('maxHealth')).toFixed(2));
    }
  }
  dispose(): void { this.root.remove(); this.style.remove(); }
}
