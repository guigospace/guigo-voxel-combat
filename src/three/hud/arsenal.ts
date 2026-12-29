/**
 * Window to change weapons in the middle of the game, without starting it again.
 *
 *   const arsenal = new Arsenal({ container: document.body, player: () => player, equip: (slot, set) => { … world.equip(player, set, slot) … } });
 *   input.onView = (action) => { if (action === 'arsenal') arsenal.open = !arsenal.open; };
 *
 * The game decides what happens meanwhile (`onOpen`): stopping the fight is the usual.
 */
import type { Combatant, Loadout } from '../../core/combatant.js';
import { weapons, type WeaponDefinition } from '../../core/weapon.js';

const CSS = `
.gva{position:fixed;inset:0;z-index:46;display:grid;place-items:center;background:#0b0d1299;color:#f4efe2;font:15px/1.35 "Trebuchet MS",system-ui,sans-serif}
.gva[hidden]{display:none}.gva *{box-sizing:border-box}
.gva>div{width:min(720px,96vw);max-height:94vh;overflow:auto;background:#12151cf2;border:2px solid #2c3340;padding:16px 18px;display:grid;gap:14px}
.gva header{display:flex;justify-content:space-between;align-items:center;gap:10px}.gva h2{margin:0;font-size:20px}
.gva h3{margin:0 0 6px;font-size:14px;color:#ffd24a}
.gva .row{display:flex;flex-wrap:wrap;gap:7px}
.gva button{font:inherit;color:inherit;background:#2c3340;border:2px solid transparent;padding:8px 13px;min-height:44px;cursor:pointer}
.gva button:hover{background:#3d4759}.gva button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.gva button[aria-pressed=true]{background:#ffd24a;color:#12151c;font-weight:700}
.gva .slot{flex:1 1 200px;text-align:left}.gva .slot small{display:block;font-weight:400;opacity:.8}
.gva p{margin:0;font-size:13px;color:#c9c3b4}`;

export interface ArsenalOptions {
  container: HTMLElement; player: () => Combatant | null;
  /** Puts this in that place of the loadout. */
  equip: (slot: number, set: Loadout) => void;
  onOpen?: (open: boolean) => void;
  /** Weapons to offer (default: all that fit the main hand). */
  list?: () => readonly WeaponDefinition[];
  /** How many weapons can be carried (default 2). */
  slots?: number;
  /** Key that also closes it, besides Esc. */
  closes?: (code: string) => boolean;
}
export class Arsenal {
  private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly box: HTMLElement; private slot = 0; private fresh = false; private from: HTMLElement | null = null; private readonly key: (e: KeyboardEvent) => void;
  constructor(private readonly o: ArsenalOptions) {
    const doc = o.container.ownerDocument; this.style = doc.createElement('style'); this.style.textContent = CSS; this.root = doc.createElement('div'); this.root.className = 'gva'; this.root.hidden = true;
    for (const [k, v] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', 'Escolher armas']] as const) this.root.setAttribute(k, v);
    this.box = doc.createElement('div'); this.root.append(this.box); o.container.append(this.style, this.root); this.root.addEventListener('click', (e) => { if (e.target === this.root) this.open = false; });
    // the press that opened it does not close it
    this.key = (e) => { if (!this.open || (e.code !== 'Escape' && !o.closes?.(e.code))) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat && !this.fresh) this.open = false; };
    doc.defaultView!.addEventListener('keydown', this.key, true);
  }
  get open(): boolean { return !this.root.hidden; }
  set open(v: boolean) {
    const p = this.o.player(); if (v === this.open || (v && !p)) return; const doc = this.root.ownerDocument;
    if (v) { this.from = doc.activeElement as HTMLElement | null; this.slot = p!.slot; this.root.hidden = false; this.draw(); this.fresh = true; setTimeout(() => { this.fresh = false; }, 0); } else { this.root.hidden = true; this.from?.focus?.(); }
    this.o.onOpen?.(v);
  }
  dispose(): void { this.root.ownerDocument.defaultView!.removeEventListener('keydown', this.key, true); this.root.remove(); this.style.remove(); }

  private draw(): void {
    const p = this.o.player(); if (!p) return; const doc = this.root.ownerDocument, { box } = this; box.textContent = '';
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = '', cls = ''): HTMLElementTagNameMap[K] => { const e = doc.createElement(tag); e.textContent = text; e.className = cls; parent.append(e); return e; };
    const button = (parent: HTMLElement, text: string, on: boolean | null, run: () => void, cls = ''): HTMLButtonElement => { const b = make('button', parent, text, cls); b.type = 'button'; if (on !== null) b.setAttribute('aria-pressed', `${on}`); b.addEventListener('click', run); return b; };
    const head = make('header', box); make('h2', head, 'Armas'); button(head, 'Fechar', null, () => { this.open = false; });
    const places = make('div', box, '', 'row'), count = Math.min(this.o.slots ?? 2, p.loadout.length + 1);
    for (let i = 0; i < count; i++) { const set = p.loadout[i], b = button(places, `${set?.weapon?.name ?? 'Vazio'}${set?.offhand && set.offhand.id !== set.weapon?.id ? ` + ${set.offhand.name.toLowerCase()}` : ''}`, i === this.slot, () => { this.slot = i; this.draw(); }, 'slot'); make('small', b, i === p.slot ? 'na mão' : 'guardada'); }
    const set = p.loadout[this.slot], shield = weapons.has('shield') ? weapons.get('shield') : null, list = (this.o.list?.() ?? weapons.list()).filter((w) => w.id !== 'shield');
    const put = (weapon: WeaponDefinition | null, offhand: WeaponDefinition | null): void => this.o.equip(this.slot, { weapon, offhand: weapon?.hands === 'one' ? offhand : null });
    let focus: HTMLElement | null = null;
    for (const [name, guns] of [['Corpo a corpo, arcos e magia', false], ['Armas de fogo', true]] as const) {
      const some = list.filter((w) => Boolean(w.gun) === guns); if (!some.length) continue; const part = make('section', box); make('h3', part, name); const row = make('div', part, '', 'row');
      for (const w of some) { const on = set?.weapon?.id === w.id, b = button(row, w.name, on, () => { put(w, set?.offhand ?? null); this.open = false; }); if (on) focus = b; }
    }
    if (shield && set?.weapon?.hands === 'one') { const part = make('section', box); make('h3', part, 'Outra mão'); button(make('div', part, '', 'row'), 'Escudo', set.offhand?.id === 'shield', () => { put(set.weapon, set.offhand ? null : shield); this.draw(); }); }
    make('p', box, 'Escolha qual das duas trocar e clique na arma nova.'); (focus ?? box.querySelector('button'))?.focus();
  }
}
