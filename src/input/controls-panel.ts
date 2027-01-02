/**
 * Window where the player chooses the keys and mouse buttons.
 *
 *   Object.assign(input.bindings, loadBindings('my-game-keys')); input.rebind();
 *   const panel = new ControlsPanel(input, { container: document.body, storage: 'my-game-keys' });
 *   panel.open = true;
 *
 * Browsers know five mouse buttons. Mice with more send the others as keys, chosen in their own program: those work too.
 */
import { DEFAULT_BINDINGS, type Action, type Bindings } from './bindings.js';
import { keyName, readKeyboard } from './key-names.js';
import type { PlayerInput } from './player-input.js';

/** What the window shows, in order. */
export const CONTROL_SECTIONS: readonly { name: string; actions: readonly (readonly [Action, string])[] }[] = [
  { name: 'Movimento', actions: [['forward', 'Para a frente'], ['back', 'Para trás'], ['left', 'Para a esquerda'], ['right', 'Para a direita'], ['sprint', 'Correr ou galopar'], ['jump', 'Pular'], ['dodge', 'Esquivar'], ['crouch', 'Agachar'], ['prone', 'Deitar'], ['cover', 'Proteger-se'], ['mount', 'Montar, desmontar ou chamar o cavalo']] },
  { name: 'Combate', actions: [['light', 'Atacar ou atirar'], ['heavy', 'Golpe pesado ou coronhada'], ['guard', 'Defender, aparar ou mirar'], ['lock', 'Travar alvo'], ['next', 'Próximo alvo'], ['previous', 'Alvo anterior'], ['grenade', 'Granada'], ['smoke', 'Fumaça'], ['aid', 'Curativo, ou arrastar quem caiu'], ['swap', 'Trocar de arma'], ['arsenal', 'Escolher armas'], ['reload', 'Recarregar'], ['sight', 'Trocar de mira']] },
  { name: 'Magias', actions: [['spell1', 'Magia 1'], ['spell2', 'Magia 2'], ['spell3', 'Magia 3'], ['spell4', 'Magia 4']] },
  { name: 'Grupo', actions: [['command', 'Visão tática'], ['switch', 'Trocar de personagem (segurar: escolher)'], ['tactics', 'Táticas do grupo (toque: focar; segurar: escolher)'], ['duo', 'Ataque combinado (segurar: escolher com quem)'], ['ability1', 'Sua habilidade'], ['ability2', 'Do primeiro aliado'], ['ability3', 'Do segundo aliado'], ['ability4', 'Do terceiro aliado']] },
  { name: 'Câmera', actions: [['view', 'Primeira ou terceira pessoa (com arma de fogo)'], ['shoulder', 'Trocar de ombro'], ['camera', 'Ajustar a câmera']] },
];
const ACTIONS = CONTROL_SECTIONS.flatMap((s) => s.actions.map(([a]) => a)), NAME = new Map(CONTROL_SECTIONS.flatMap((s) => s.actions));
type Saved = Pick<Bindings, 'keyboard' | 'mouse' | 'invertY' | 'crouchToggle'>;

/** Keeps only what makes sense, so that an old or damaged configuration never leaves the player without controls. */
export function cleanBindings(data: unknown): Partial<Saved> {
  if (typeof data !== 'object' || !data) return {};
  const d = data as Record<string, unknown>, out: Partial<Saved> = {}, keys = d['keyboard'];
  if (typeof keys === 'object' && keys) {
    const used = new Set<string>(), keyboard: Record<string, readonly string[]> = {};
    for (const a of ACTIONS) { const v = (keys as Record<string, unknown>)[a]; if (Array.isArray(v)) keyboard[a] = v.filter((c): c is string => typeof c === 'string' && /^\w{1,24}$/.test(c) && c !== 'Escape' && !used.has(c) && Boolean(used.add(c))); }
    // actions the configuration does not know, from before they existed, keep their keys if nobody took them
    for (const a of ACTIONS) keyboard[a] ??= (DEFAULT_BINDINGS.keyboard[a] ?? []).filter((c) => !used.has(c) && Boolean(used.add(c)));
    out.keyboard = keyboard;
  }
  if (typeof d['mouse'] === 'number' && Number.isFinite(d['mouse'])) out.mouse = Math.min(0.01, Math.max(0.0003, d['mouse']));
  for (const k of ['invertY', 'crouchToggle'] as const) if (typeof d[k] === 'boolean') out[k] = d[k];
  return out;
}
/** The configuration saved by the window. */
export function loadBindings(storage: string): Partial<Saved> { try { return cleanBindings(JSON.parse(localStorage.getItem(storage) ?? '{}')); } catch { return {}; } }
/** Gives `code` to `action`, in the place of `old` if there is one. Whoever had it loses it, and is returned. */
export function assignKey(keyboard: Bindings['keyboard'], action: Action, code: string, old?: string): Action | null {
  let from: Action | null = null;
  for (const a of Object.keys(keyboard) as Action[]) if (a !== action && keyboard[a]?.includes(code)) { keyboard[a] = keyboard[a]!.filter((c) => c !== code); from = a; }
  const codes = (keyboard[action] ?? []).filter((c) => c !== code || c === old), at = old === undefined ? -1 : codes.indexOf(old);
  keyboard[action] = at < 0 ? [...codes, code] : codes.map((c, i) => (i === at ? code : c)); return from;
}

const CSS = `
.gvk{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:#0b0d12b8;color:#f4efe2;font:15px/1.35 "Trebuchet MS",system-ui,sans-serif;color-scheme:dark}
.gvk[hidden]{display:none}.gvk *{box-sizing:border-box}
.gvk>div{width:min(860px,96vw);max-height:94vh;display:flex;flex-direction:column;background:#12151c;border:2px solid #2c3340}
.gvk header,.gvk footer{padding:14px 18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.gvk header{justify-content:space-between;border-bottom:2px solid #2c3340}.gvk footer{border-top:2px solid #2c3340}
.gvk h2{margin:0;font-size:20px}.gvk h3{margin:0 0 6px;font-size:15px;color:#ffd24a}
.gvk .body{overflow:auto;padding:14px 18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:18px 28px;align-content:start;overscroll-behavior:contain}
.gvk .line{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 0;border-bottom:1px solid #232936;min-height:42px}
.gvk .keys{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.gvk button{font:inherit;color:inherit;background:#2c3340;border:0;padding:6px 11px;min-height:32px;cursor:pointer}
.gvk button:hover{background:#3d4759}.gvk :focus-visible{outline:2px solid #fff;outline-offset:1px}
.gvk .none{color:#ff9d8a;align-self:center;font-size:13px}
.gvk button.add{opacity:.75;padding:6px 10px}.gvk button.wait{background:#ffd24a;color:#12151c;font-weight:700}
.gvk input[type=range]{width:150px;accent-color:#ffd24a}.gvk input[type=checkbox]{width:20px;height:20px;accent-color:#ffd24a}
.gvk p{margin:0;flex:1 1 280px;font-size:14px;color:#c9c3b4;min-height:1.35em}`;
const TIP = 'Clique em um botão para trocar e em + para acrescentar outro. Clique com o direito para tirar.';

export interface ControlsPanelOptions { container: HTMLElement; /** Key of `localStorage` where it is saved. Without it, nothing is kept. */ storage?: string; onOpen?: (open: boolean) => void }
export class ControlsPanel {
  private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly note: HTMLElement; private readonly rows = new Map<Action, HTMLElement>(); private readonly refreshers: (() => void)[] = [];
  /** Called whenever something changes. */
  onSave: (() => void) | null = null;
  private waiting: { action: Action; old?: string } | null = null; private readonly undo: (() => void)[] = []; private from: HTMLElement | null = null;

  constructor(private readonly input: PlayerInput, private readonly o: ControlsPanelOptions) {
    const doc = o.container.ownerDocument, win = doc.defaultView!, make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => { const e = doc.createElement(tag); if (text) e.textContent = text; parent.append(e); return e; };
    const button = (parent: HTMLElement, text: string, run: () => void): HTMLButtonElement => { const b = make('button', parent, text); b.type = 'button'; b.addEventListener('click', run); return b; };
    this.style = doc.createElement('style'); this.style.textContent = CSS; this.root = doc.createElement('div'); this.root.className = 'gvk'; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-label', 'Configurar botões'); o.container.append(this.style, this.root);
    const box = make('div', this.root), head = make('header', box); make('h2', head, 'Teclado e mouse'); button(head, 'Fechar', () => { this.open = false; });
    const body = make('div', box); body.className = 'body'; const line = (parent: HTMLElement, name: string): HTMLElement => { const l = make('div', parent); l.className = 'line'; make('span', l, name); return l; };
    for (const { name, actions } of CONTROL_SECTIONS) { const s = make('section', body); make('h3', s, name); for (const [a, what] of actions) { const keys = make('div', line(s, what)); keys.className = 'keys'; this.rows.set(a, keys); } }
    const more = make('section', body); make('h3', more, 'Mouse e modo de agachar'); const { bindings } = input;
    const speed = make('input', line(more, 'Velocidade do mouse')); Object.assign(speed, { type: 'range', min: '0.2', max: '3', step: '0.05' }); speed.setAttribute('aria-label', 'Velocidade do mouse'); speed.addEventListener('input', () => { bindings.mouse = DEFAULT_BINDINGS.mouse * Number(speed.value); this.save(); }); this.refreshers.push(() => { speed.value = `${bindings.mouse / DEFAULT_BINDINGS.mouse}`; });
    for (const [key, what] of [['invertY', 'Inverter para cima e para baixo'], ['crouchToggle', 'Agachar com um toque (desligado: só enquanto segura)']] as const) { const check = make('input', line(more, what)); check.type = 'checkbox'; check.setAttribute('aria-label', what); check.addEventListener('change', () => { bindings[key] = check.checked; this.save(); }); this.refreshers.push(() => { check.checked = bindings[key]; }); }
    const foot = make('footer', box); this.note = make('p', foot, TIP); this.note.setAttribute('role', 'status'); button(foot, 'Voltar ao padrão', () => { this.stopWaiting(); Object.assign(bindings, { keyboard: copy(DEFAULT_BINDINGS.keyboard), mouse: DEFAULT_BINDINGS.mouse, invertY: DEFAULT_BINDINGS.invertY, crouchToggle: DEFAULT_BINDINGS.crouchToggle }); this.save(); this.refresh(); this.note.textContent = 'Tudo voltou ao padrão.'; });

    // while it waits, whatever is pressed is the answer, before anybody else sees it
    const on = (type: string, run: (e: never) => void): void => { const f = run as (e: Event) => void; win.addEventListener(type, f, { capture: true, passive: false }); this.undo.push(() => win.removeEventListener(type, f, { capture: true })); };
    const stop = (e: Event): void => { e.preventDefault(); e.stopImmediatePropagation(); }; let swallow = false;
    on('keydown', (e: KeyboardEvent) => { if (!this.open) return; if (this.waiting) { stop(e); if (!e.repeat) this.take(e.code); } else if (e.code === 'Escape') { stop(e); this.open = false; } });
    on('mousedown', (e: MouseEvent) => { if (!this.waiting) return; stop(e); swallow = true; this.take(`Mouse${e.button}`); });
    // the same press also releases, clicks, goes back a page or opens a menu
    for (const type of ['mouseup', 'click', 'auxclick', 'contextmenu']) on(type, (e: MouseEvent) => { if (!swallow && !(this.open && e.button > 2)) return; stop(e); if (type !== 'mouseup') swallow = false; else setTimeout(() => { swallow = false; }, 60); });
    on('wheel', (e: WheelEvent) => { if (!this.waiting) return; stop(e); if (e.deltaY) this.take(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); });
    on('blur', () => this.stopWaiting()); void readKeyboard().then(() => this.refresh()); this.refresh();
  }
  get open(): boolean { return !this.root.hidden; }
  set open(v: boolean) {
    if (v === this.open) return; const doc = this.root.ownerDocument; this.stopWaiting(); this.root.hidden = !v; this.note.textContent = TIP;
    if (v) { this.from = doc.activeElement as HTMLElement | null; this.refresh(); this.root.querySelector('button')?.focus(); } else this.from?.focus?.(); this.o.onOpen?.(v);
  }
  refresh(): void {
    const doc = this.root.ownerDocument, { keyboard } = this.input.bindings;
    for (const [action, keys] of this.rows) {
      keys.textContent = ''; const codes = keyboard[action] ?? [], chip = (text: string, old?: string): void => {
        const b = doc.createElement('button'), wait = this.waiting?.action === action && this.waiting.old === old; b.type = 'button'; b.textContent = wait ? 'Aperte…' : text; b.className = wait ? 'wait' : old === undefined ? 'add' : ''; b.setAttribute('aria-label', old === undefined ? `Acrescentar botão: ${NAME.get(action)}` : `${text}: ${NAME.get(action)}. Trocar`);
        b.addEventListener('click', () => { this.waiting = old === undefined ? { action } : { action, old }; this.note.textContent = `Aperte a tecla ou o botão do mouse para: ${NAME.get(action)}. Esc cancela.`; this.refresh(); });
        if (old !== undefined) b.addEventListener('contextmenu', (e) => { e.preventDefault(); keyboard[action] = codes.filter((c) => c !== old); this.save(); this.refresh(); this.note.textContent = `${text} não faz mais nada.`; });
        keys.append(b); if (wait) b.focus();
      };
      if (!codes.length && this.waiting?.action !== action) { const s = doc.createElement('span'); s.className = 'none'; s.textContent = 'sem botão'; keys.append(s); }
      for (const c of codes) chip(keyName(c), c); if (codes.length < 3) chip('+');
    }
    for (const f of this.refreshers) f();
  }
  dispose(): void { for (const f of this.undo) f(); this.root.remove(); this.style.remove(); }

  private take(code: string): void {
    const w = this.waiting; if (!w) return; if (code === 'Escape' || !code) { this.stopWaiting(); this.note.textContent = TIP; return; }
    this.waiting = null; const lost = assignKey(this.input.bindings.keyboard, w.action, code, w.old); this.save(); this.refresh();
    this.note.textContent = `${keyName(code)}: ${NAME.get(w.action)}.${lost ? ` Antes era de: ${NAME.get(lost)}${this.input.bindings.keyboard[lost]?.length ? '' : ', que ficou sem botão'}.` : ''}`;
  }
  private stopWaiting(): void { if (!this.waiting) return; this.waiting = null; this.refresh(); }
  private save(): void {
    this.input.rebind(); this.onSave?.(); if (!this.o.storage) return; const { keyboard, mouse, invertY, crouchToggle } = this.input.bindings;
    try { localStorage.setItem(this.o.storage, JSON.stringify({ keyboard, mouse, invertY, crouchToggle })); } catch { /* private window */ }
  }
}
const copy = (k: Bindings['keyboard']): Bindings['keyboard'] => Object.fromEntries(Object.entries(k).map(([a, c]) => [a, [...c]]));
