/** On-screen controls: floating stick on the left, camera drag on the right, buttons in an arc for the right thumb. */
import type { ActionState } from './actions.js';
import type { Action } from './bindings.js';

interface ButtonSpec { action: Action; label: string; icon: string; right: number; bottom: number; size: number }
/** Positions in units of `--u` (see CSS), from the bottom right corner. Edit to move the buttons. */
export const TOUCH_LAYOUT: readonly ButtonSpec[] = [
  { action: 'light', label: 'Atacar (segure até encher: pesado)', icon: '⚔', right: 5, bottom: 5, size: 21 },
  { action: 'dodge', label: 'Esquiva (segure: correr)', icon: '»', right: 29, bottom: 4, size: 14 },
  { action: 'jump', label: 'Pular; montaria que voa: decolar e subir', icon: '⤒', right: 5, bottom: 30, size: 13 },
  { action: 'guard', label: 'Defender ou mirar', icon: '⛨', right: 46, bottom: 4, size: 14 },
  { action: 'crouch', label: 'Agachar (segure: deitar); voando, descer', icon: '⤓', right: 63, bottom: 4, size: 11 },
  { action: 'lock', label: 'Travar mira (deslize: trocar)', icon: '◎', right: 5, bottom: 47, size: 12 },
  { action: 'reload', label: 'Recarregar', icon: '↻', right: 5, bottom: 61, size: 12 },
  { action: 'cover', label: 'Proteger-se ou levantar um aliado', icon: '▟', right: 77, bottom: 4, size: 11 },
  { action: 'swap', label: 'Trocar de arma', icon: '⇄', right: 20, bottom: 60, size: 12 },
  { action: 'sight', label: 'Trocar de mira', icon: '⊕', right: 34, bottom: 47, size: 10 },
  { action: 'view', label: 'Primeira ou terceira pessoa', icon: '◉', right: 48, bottom: 47, size: 10 },
  { action: 'grenade', label: 'Granada (segure e arraste para mirar, solte para lançar)', icon: '✹', right: 34, bottom: 60, size: 12 },
  { action: 'smoke', label: 'Fumaça (segure e arraste para mirar, solte para lançar)', icon: '☁', right: 34, bottom: 73, size: 12 },
  { action: 'aid', label: 'Curativo, ou arrastar quem caiu', icon: '✚', right: 5, bottom: 74, size: 11 },
  { action: 'mount', label: 'Montar, desmontar ou chamar a montaria', icon: '♞', right: 20, bottom: 73, size: 12 },
  { action: 'ability1', label: 'Sua habilidade', icon: '✦', right: 135, bottom: 4, size: 12.5 },
  { action: 'ability2', label: 'Habilidade do primeiro aliado', icon: '6', right: 121, bottom: 4, size: 12.5 },
  { action: 'ability3', label: 'Habilidade do segundo aliado', icon: '7', right: 107, bottom: 4, size: 12.5 },
  { action: 'ability4', label: 'Habilidade do terceiro aliado', icon: '8', right: 92.5, bottom: 4, size: 12.5 },
  { action: 'switch', label: 'Trocar de personagem (segure e arraste para escolher)', icon: '⇆', right: 135, bottom: 19, size: 12.5 },
  { action: 'tactics', label: 'Táticas (toque: todos no seu alvo; segure e arraste para escolher)', icon: '⚑', right: 121, bottom: 19, size: 12.5 },
  { action: 'duo', label: 'Ataque combinado (segure e arraste para escolher com quem)', icon: '⚭', right: 107, bottom: 19, size: 12.5 },
  { action: 'command', label: 'Visão tática: ver de cima e dar ordens', icon: '⌖', right: 92.5, bottom: 19, size: 12.5 },
  { action: 'spell1', label: 'Magia 1', icon: '1', right: 58, bottom: 21, size: 12.5 },
  { action: 'spell2', label: 'Magia 2', icon: '2', right: 43, bottom: 24, size: 12.5 },
  { action: 'spell3', label: 'Magia 3', icon: '3', right: 30, bottom: 32, size: 12.5 },
  { action: 'spell4', label: 'Magia 4', icon: '4', right: 20.5, bottom: 45, size: 12.5 },
];
const CSS = `
.gvt{--u:min(1vh,.72vw,5px);position:absolute;inset:0;pointer-events:none;z-index:20;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif}
.gvt[hidden],.gvt button[hidden]{display:none}
.gvt button{position:absolute;pointer-events:auto;touch-action:none;box-sizing:border-box;padding:0;color:#f4efe2;background:rgba(18,21,28,.52);border:2px solid var(--c,rgba(244,239,226,.45));border-radius:26%;line-height:1;-webkit-tap-highlight-color:transparent;overflow:hidden}
.gvt button.on{background:rgba(244,239,226,.32);transform:scale(.94)}
.gvt button::after{content:'';position:absolute;inset:auto 0 0 0;height:calc(var(--cd,0)*100%);background:rgba(8,10,14,.72)}
.gvt button.poor{opacity:.5}
.gvt button.hint{border-color:#ffd24a;color:#ffd24a}
.gvt button[data-action^=ability]{border-color:#7ee08a}
@media (orientation:portrait){.gvt button[data-action^=ability]{bottom:calc(var(--u)*44)!important}.gvt button[data-action=ability1]{right:calc(var(--u)*113)!important}.gvt button[data-action=ability2]{right:calc(var(--u)*99)!important}.gvt button[data-action=ability3]{right:calc(var(--u)*85)!important}.gvt button[data-action=ability4]{right:calc(var(--u)*70)!important}}
.gvt button[data-action=switch],.gvt button[data-action=tactics],.gvt button[data-action=duo],.gvt button[data-action=command]{border-color:#7ee08a}.gvt button[data-action=duo].ready{border-color:#ffd24a;background:#ffd24a;color:#1b1a12}
@media (orientation:portrait){.gvt button[data-action=duo]{bottom:calc(var(--u)*59)!important;right:calc(var(--u)*85)!important}.gvt button[data-action=command]{bottom:calc(var(--u)*59)!important;right:calc(var(--u)*70)!important}}
@media (orientation:portrait){.gvt button[data-action=switch]{bottom:calc(var(--u)*59)!important;right:calc(var(--u)*113)!important}.gvt button[data-action=tactics]{bottom:calc(var(--u)*59)!important;right:calc(var(--u)*99)!important}}
.gvt-stick{position:absolute;width:calc(var(--u)*30);height:calc(var(--u)*30);margin:calc(var(--u)*-15);border:2px solid rgba(244,239,226,.3);border-radius:30%;background:rgba(18,21,28,.28)}
.gvt-stick.idle{opacity:.45}
.gvt-knob{position:absolute;left:50%;top:50%;width:42%;height:42%;margin:-21%;border-radius:30%;background:rgba(244,239,226,.6)}`;

export class TouchControls {
  readonly buttons = new Map<Action, HTMLElement>();
  /** Stick, -1 to 1: right and forward. */
  x = 0; y = 0;
  lookX = 0; lookY = 0;
  private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly stick: HTMLElement; private readonly knob: HTMLElement;
  private readonly fingers = new Map<number, { kind: 'stick' | 'look'; x: number; y: number }>();
  private readonly undo: (() => void)[] = [];

  constructor(element: HTMLElement, private readonly actions: ActionState, private readonly used: () => void) {
    const doc = element.ownerDocument;
    this.style = doc.createElement('style'); this.style.textContent = CSS;
    this.root = doc.createElement('div'); this.root.className = 'gvt'; this.root.hidden = true;
    this.stick = doc.createElement('div'); this.stick.className = 'gvt-stick idle'; this.knob = doc.createElement('div'); this.knob.className = 'gvt-knob';
    this.stick.append(this.knob); this.root.append(this.stick); this.restStick();
    for (const spec of TOUCH_LAYOUT) this.addButton(doc, spec);
    const host = element.parentElement ?? element; host.append(this.style, this.root);
    const on = (type: string, run: (e: PointerEvent) => void): void => { const f = (e: Event): void => run(e as PointerEvent); element.addEventListener(type, f); this.undo.push(() => element.removeEventListener(type, f)); };
    on('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.used(); e.preventDefault(); element.setPointerCapture?.(e.pointerId);
      const box = element.getBoundingClientRect(), left = e.clientX - box.left < box.width * 0.42 && ![...this.fingers.values()].some((f) => f.kind === 'stick');
      this.fingers.set(e.pointerId, { kind: left ? 'stick' : 'look', x: e.clientX, y: e.clientY });
      if (left) { this.stick.className = 'gvt-stick'; Object.assign(this.stick.style, { left: `${e.clientX - box.left}px`, top: `${e.clientY - box.top}px`, bottom: 'auto' }); }
    });
    on('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId); if (!f) return;
      if (f.kind === 'look') { this.lookX += e.clientX - f.x; this.lookY += e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; return; }
      const reach = Math.max(24, (this.stick.offsetWidth || 120) * 0.42), dx = (e.clientX - f.x) / reach, dy = (e.clientY - f.y) / reach, n = Math.max(1, Math.hypot(dx, dy));
      this.x = dx / n; this.y = -dy / n; this.knob.style.transform = `translate(${this.x * reach}px,${-this.y * reach}px)`;
    });
    const end = (e: PointerEvent): void => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.kind === 'stick') { this.x = this.y = 0; this.restStick(); } };
    on('pointerup', end); on('pointercancel', end);
  }
  set visible(v: boolean) { this.root.hidden = !v; }

  /** Buttons that only some weapons use. */
  show(cover: boolean, gun: boolean, swap: boolean, grenade: boolean, mount = false, party = false, smoke = false, aid = false): void { if (!gun && this.aiming) this.aim(false); for (const [a, on] of [['reload', gun], ['sight', gun], ['view', gun], ['cover', cover], ['swap', swap], ['grenade', grenade], ['mount', mount], ['smoke', smoke], ['aid', aid], ['switch', party], ['tactics', party], ['duo', party], ['command', party]] as const) { const b = this.buttons.get(a); if (b && b.hidden === on) b.hidden = !on; } }
  /** With firearms the aim button stays on, so that the same thumb can shoot. */
  private aiming = false;
  private aim(on: boolean): void { this.aiming = on; this.buttons.get('guard')?.classList.toggle('on', on); if (on) this.actions.down('guard', 'touch'); else this.actions.up('guard', 'touch'); }
  private restStick(): void {
    this.stick.className = 'gvt-stick idle'; this.knob.style.transform = '';
    Object.assign(this.stick.style, { left: 'calc(env(safe-area-inset-left,0px) + var(--u)*24)', top: 'auto', bottom: 'calc(env(safe-area-inset-bottom,0px) + var(--u)*9)' });
  }
  private addButton(doc: Document, s: ButtonSpec): void {
    const b = doc.createElement('button'), u = (n: number): string => `calc(var(--u)*${n})`;
    b.type = 'button'; b.dataset['action'] = s.action; b.hidden = s.action.startsWith('ability') || s.action === 'switch' || s.action === 'tactics' || s.action === 'duo' || s.action === 'command'; b.textContent = s.icon; b.setAttribute('aria-label', s.label);
    Object.assign(b.style, { width: u(s.size), height: u(s.size), fontSize: u(s.size * 0.46), right: `calc(env(safe-area-inset-right,0px) + ${u(s.right)})`, bottom: `calc(env(safe-area-inset-bottom,0px) + ${u(s.bottom)})` });
    let start = 0, swiped = false, x = 0, y = 0;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.used(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); start = x = e.clientX; y = e.clientY; swiped = false; if (s.action === 'guard' && this.actions.gun) { this.aim(!this.aiming); return; } if (s.action !== 'lock') this.actions.down(s.action, 'touch'); });
    b.addEventListener('pointermove', (e) => {
      // the thumb that shoots or holds a grenade also aims
      if ((s.action === 'grenade' || s.action === 'smoke' || s.action === 'switch' || s.action === 'tactics' || s.action === 'duo' || (s.action === 'light' && this.actions.gun)) && b.classList.contains('on')) { this.lookX += e.clientX - x; this.lookY += e.clientY - y; x = e.clientX; y = e.clientY; return; }
      const d = e.clientX - start; if (s.action !== 'lock' || swiped || !b.classList.contains('on') || Math.abs(d) < 22) return;
      const a = d > 0 ? 'next' : 'previous'; swiped = true; this.actions.down(a, 'touch'); this.actions.up(a, 'touch');
    });
    const up = (cancelled: boolean) => (): void => { if (!b.classList.contains('on') || (s.action === 'guard' && this.actions.gun)) return; b.classList.remove('on'); if (s.action !== 'lock') this.actions.up(s.action, 'touch'); else if (!swiped && !cancelled) { this.actions.down('lock', 'touch'); this.actions.up('lock', 'touch'); } };
    b.addEventListener('pointerup', up(false)); b.addEventListener('pointercancel', up(true)); b.addEventListener('contextmenu', (e) => e.preventDefault());
    this.buttons.set(s.action, b); this.root.append(b);
  }
  release(): void { this.aiming = false; this.fingers.clear(); this.x = this.y = this.lookX = this.lookY = 0; this.restStick(); for (const b of this.buttons.values()) b.classList.remove('on'); }
  dispose(): void { for (const f of this.undo) f(); this.root.remove(); this.style.remove(); }
}
