/**
 * Panel to find the best camera while playing: every number of `FollowCamera` on a slider, seen at once.
 *
 *   const tuner = new CameraTuner(follow, { container: document.body, storage: 'my-game-camera' });
 *   tuner.open = true;
 *
 * What was chosen stays in the browser; "Copiar" gives the object to put in the code of the game.
 */
import { CAMERA_DEFAULTS, type CameraMode, type CameraOptions, type FollowCamera } from './follow-camera.js';

type NumberKey = { [K in keyof CameraOptions]: CameraOptions[K] extends number ? K : never }[keyof CameraOptions];
interface Slider { key: NumberKey; label: string; min: number; max: number; step: number; unit?: '°' | 'm' | 's' | '×' }
interface Section { mode: CameraMode | null; name: string; sliders: readonly Slider[] }
const s = (key: NumberKey, label: string, min: number, max: number, step: number, unit?: Slider['unit']): Slider => ({ key, label, min, max, step, ...(unit ? { unit } : {}) });
/** What the panel shows. `minPitch`, `maxPitch` and `lockPitch` are in radians in the options and in degrees here. */
export const CAMERA_SECTIONS: readonly Section[] = [
  { mode: 'walk', name: 'Andando', sliders: [s('distance', 'Distância', 1, 12, 0.1, 'm'), s('height', 'Altura', 0.3, 1.8, 0.01, '×'), s('shoulder', 'Para o lado', 0, 2, 0.05, 'm'), s('fov', 'Campo de visão', 30, 100, 1, '°'), s('crouchDrop', 'Desce ao agachar', 0, 1, 0.05, 'm')] },
  { mode: 'gun', name: 'Com arma de fogo', sliders: [s('gunDistance', 'Distância', 1, 10, 0.1, 'm'), s('gunShoulder', 'Para o lado', 0, 2, 0.05, 'm'), s('recoil', 'Coice', 0, 2, 0.05, '×')] },
  { mode: 'aim', name: 'Mirando', sliders: [s('aimDistance', 'Distância', 0.6, 6, 0.1, 'm'), s('aimShoulder', 'Para o lado', 0, 2, 0.05, 'm'), s('aimFov', 'Campo de visão (arco e besta)', 15, 90, 1, '°'), s('sightZoom', 'Campo das miras de arma', 0.4, 2, 0.05, '×'), s('sway', 'Balanço da luneta', 0, 2, 0.05, '×')] },
  { mode: 'first', name: 'Primeira pessoa', sliders: [s('eyeHeight', 'Altura dos olhos', 0.7, 1.05, 0.01, '×'), s('eyeFov', 'Campo de visão', 40, 100, 1, '°'), s('armsFov', 'Tamanho da arma (menor: mais perto)', 35, 80, 1, '°'), s('bob', 'Balanço da arma', 0, 2, 0.05, '×'), s('viewTime', 'Tempo para trocar de visão', 0, 1, 0.05, 's')] },
  { mode: 'lock', name: 'Alvo travado', sliders: [s('lockShoulder', 'Para o lado', 0, 3, 0.05, 'm'), s('lockSpread', 'Afasta por metro do alvo', 0, 1, 0.02), s('lockMax', 'Máximo que afasta', 0, 8, 0.1, 'm'), s('lockPitch', 'Inclinação', -1.2, 0.4, 0.01, '°'), s('lockTurn', 'Velocidade ao virar', 0.5, 20, 0.5)] },
  { mode: 'prone', name: 'Deitado', sliders: [s('proneDistance', 'Distância', 1, 8, 0.1, 'm'), s('proneHeight', 'Altura', 0.2, 2, 0.05, 'm'), s('proneShoulder', 'Para o lado', 0, 2, 0.05, 'm')] },
  { mode: 'cover', name: 'Na cobertura', sliders: [s('coverDistance', 'Distância', 1, 8, 0.1, 'm'), s('coverHeight', 'Altura', 0.4, 1.8, 0.01, '×'), s('coverShoulder', 'Para o lado', 0, 2, 0.05, 'm')] },
  { mode: 'ride', name: 'Montado', sliders: [s('rideDistance', 'Distância', 2, 12, 0.1, 'm'), s('rideSpread', 'Afasta no galope', 0, 5, 0.1, 'm'), s('rideShoulder', 'Para o lado', 0, 2, 0.05, 'm'), s('rideFov', 'Abre no galope', 0, 25, 1, '°'), s('rideTurn', 'Velocidade ao ir para trás do cavalo', 0, 8, 0.1)] },
  { mode: null, name: 'Movimento', sliders: [s('sensitivity', 'Sensibilidade', 0.2, 3, 0.05, '×'), s('aimSensitivity', 'Sensibilidade mirando', 0.1, 2, 0.05, '×'), s('smooth', 'Firmeza', 2, 40, 0.5), s('recentre', 'Volta sozinha para as costas', 0, 4, 0.1), s('recentreDelay', 'Espera antes de voltar', 0, 6, 0.1, 's'), s('minPitch', 'Olhar para baixo até', -1.5, -0.2, 0.01, '°'), s('maxPitch', 'Olhar para cima até', 0, 1.5, 0.01, '°'), s('shake', 'Tremor', 0, 2, 0.05, '×')] },
];
const RADIANS = new Set<NumberKey>(['lockPitch', 'minPitch', 'maxPitch']);
/** Starting points. What a preset does not say goes back to the default. */
export const CAMERA_PRESETS: Record<string, { name: string; options: Partial<CameraOptions> }> = {
  default: { name: 'Padrão', options: {} },
  close: { name: 'Sobre o ombro', options: { distance: 3, height: 0.95, shoulder: 0.65, fov: 60, gunDistance: 2.4, gunShoulder: 0.7, aimDistance: 1.7, aimShoulder: 0.6, lockShoulder: 1, lockSpread: 0.2, proneDistance: 2.2 } },
  far: { name: 'Afastada', options: { distance: 7.5, height: 1.05, shoulder: 0.2, fov: 52, gunDistance: 5, gunShoulder: 0.8, aimDistance: 3.4, lockSpread: 0.35, lockMax: 4, proneDistance: 4.5, proneHeight: 1.1 } },
  low: { name: 'Baixa e dramática', options: { distance: 4, height: 0.68, shoulder: 0.7, fov: 65, gunDistance: 3, aimDistance: 2, lockPitch: -0.16, proneHeight: 0.5 } },
  shooter: { name: 'Jogo de tiro', options: { distance: 3.4, shoulder: 0.6, fov: 65, gunDistance: 2.6, gunShoulder: 0.75, aimDistance: 1.6, aimShoulder: 0.55, coverDistance: 2.6, recentre: 0, smooth: 22, proneDistance: 2.4 } },
};
/** Keeps only known numbers inside the limits, so an old or mistyped configuration never breaks the camera. */
export function cleanCameraOptions(data: unknown): Partial<CameraOptions> {
  const out: Record<string, number | boolean> = {}; if (typeof data !== 'object' || !data) return {};
  for (const { sliders } of CAMERA_SECTIONS) for (const { key, min, max } of sliders) { const v = (data as Record<string, unknown>)[key]; if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v)); }
  const side = (data as { side?: unknown }).side; if (side === 1 || side === -1) out['side'] = side;
  return out as Partial<CameraOptions>;
}
/** The configuration saved by the panel. */
export function loadCameraOptions(storage: string): Partial<CameraOptions> { try { return cleanCameraOptions(JSON.parse(localStorage.getItem(storage) ?? '{}')); } catch { return {}; } }

const CSS = `
.gvct{position:absolute;top:0;right:0;bottom:0;width:min(330px,88vw);z-index:45;display:flex;flex-direction:column;background:#12151ce8;color:#f4efe2;font:14px/1.35 "Trebuchet MS",system-ui,sans-serif;overscroll-behavior:contain;color-scheme:dark}
.gvct[hidden]{display:none}.gvct *{box-sizing:border-box}
.gvct header{padding:14px 14px 10px;display:grid;gap:10px;border-bottom:2px solid #2c3340}
.gvct h2{margin:0;font-size:18px;display:flex;justify-content:space-between;align-items:center}
.gvct .body{overflow:auto;padding:6px 14px 14px;flex:1}
.gvct section{padding:10px 0 12px;border-bottom:1px solid #2c3340}
.gvct h3{margin:0 0 8px;font-size:15px;color:#ffd24a;display:flex;justify-content:space-between;align-items:center;gap:8px}
.gvct label.line{display:grid;grid-template-columns:1fr auto;gap:0 8px;margin:0 0 7px}
.gvct label.line output{font-variant-numeric:tabular-nums}
.gvct label.line.changed output{color:#ffd24a;font-weight:700}
.gvct input[type=range]{grid-column:1/-1;width:100%;margin:2px 0;accent-color:#ffd24a;height:20px}
.gvct input[type=checkbox]{width:20px;height:20px;margin:0;accent-color:#ffd24a}
.gvct button,.gvct select{font:inherit;color:inherit;background:#2c3340;border:0;padding:7px 11px;min-height:34px;cursor:pointer}
.gvct button:hover,.gvct select:hover{background:#3d4759}.gvct :focus-visible{outline:2px solid #fff;outline-offset:1px}
.gvct button[aria-pressed=true]{background:#ffd24a;color:#12151c;font-weight:700}
.gvct h3 button{font-size:12px;padding:3px 9px;min-height:26px}
.gvct .row{display:flex;gap:8px;flex-wrap:wrap}.gvct .row>*{flex:1}
.gvct footer{padding:12px 14px;display:grid;gap:8px;border-top:2px solid #2c3340}
.gvct p{margin:0;font-size:13px;color:#c9c3b4;min-height:1.35em}`;

export interface CameraTunerOptions { container: HTMLElement; /** Key of `localStorage` where it is saved. Without it, nothing is kept. */ storage?: string; onOpen?: (open: boolean) => void; /** More settings of the game, shown first in the same panel, that change while playing. */ extra?: { name: string; settings: readonly ExtraSetting[] } }
/** A slider, or a box to tick when `max` is missing. The game keeps the value. */
export interface ExtraSetting { label: string; min?: number; max?: number; step?: number; unit?: string; get(): number | boolean; set(value: number | boolean): void }
export class CameraTuner {
  private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly note: HTMLElement; private readonly preset: HTMLSelectElement;
  /** The player asked to stop the fight meanwhile. The game reads it. */
  frozen = false; private readonly hold: HTMLButtonElement;
  private readonly rows: { slider: Slider; line: HTMLElement; input: HTMLInputElement; output: HTMLElement }[] = []; private readonly views: { mode: CameraMode; button: HTMLElement }[] = []; private readonly sides: { side: number; button: HTMLElement }[] = [];
  private readonly extras: (() => void)[] = [];
  constructor(private follow: FollowCamera, private readonly o: CameraTunerOptions) {
    const doc = o.container.ownerDocument, make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => { const e = doc.createElement(tag); if (text) e.textContent = text; parent.append(e); return e; };
    const button = (parent: HTMLElement, text: string, run: () => void): HTMLButtonElement => { const b = make('button', parent, text); b.type = 'button'; b.addEventListener('click', run); return b; };
    this.style = doc.createElement('style'); this.style.textContent = CSS; this.root = doc.createElement('aside'); this.root.className = 'gvct'; this.root.hidden = true; this.root.setAttribute('aria-label', 'Ajustar a câmera'); o.container.append(this.style, this.root);
    const head = make('header', this.root), title = make('h2', head, o.extra ? 'Visual' : 'Câmera'); button(title, 'Fechar', () => { this.open = false; });
    this.preset = make('select', head); this.preset.setAttribute('aria-label', 'Ponto de partida'); this.preset.append(new Option('Começar de…', '')); for (const [id, p] of Object.entries(CAMERA_PRESETS)) this.preset.append(new Option(p.name, id));
    this.preset.addEventListener('change', () => { const p = CAMERA_PRESETS[this.preset.value]; if (p) this.apply(p.options); this.preset.value = ''; });
    const shoulders = make('div', head); shoulders.className = 'row'; for (const [side, name] of [[-1, 'Ombro esquerdo'], [1, 'Ombro direito']] as const) this.sides.push({ side, button: button(shoulders, name, () => { this.follow.options.side = side; this.changed(); }) });
    this.hold = make('button', head, 'Pausar a luta enquanto ajusto'); this.hold.type = 'button'; this.hold.addEventListener('click', () => { this.frozen = !this.frozen; this.refresh(); });
    const body = make('div', this.root); body.className = 'body';
    if (o.extra) {
      const box = make('section', body); make('h3', box, o.extra.name);
      for (const x of o.extra.settings) {
        const line = make('label', box); line.className = 'line'; make('span', line, x.label); const tick = x.max === undefined, output = tick ? null : make('output', line), input = make('input', line); if (tick) input.type = 'checkbox'; else Object.assign(input, { type: 'range', min: `${x.min ?? 0}`, max: `${x.max}`, step: `${x.step ?? 1}` });
        input.addEventListener('input', () => { x.set(tick ? input.checked : Number(input.value)); this.refresh(); });
        this.extras.push(() => { const v = x.get(); if (tick) input.checked = Boolean(v); else input.value = `${v}`; if (output) output.textContent = `${v}${x.unit ?? ''}`; });
      }
    }
    for (const section of CAMERA_SECTIONS) {
      const box = make('section', body), name = make('h3', box, section.name), { mode } = section;
      if (mode) { const b = button(name, 'Ver agora', () => { this.follow.preview = this.follow.preview === mode ? null : mode; this.refresh(); }); b.title = 'Mostra esta câmera mesmo parado, para ajustar'; this.views.push({ mode, button: b }); }
      for (const slider of section.sliders) {
        const line = make('label', box); line.className = 'line'; make('span', line, slider.label); const output = make('output', line), input = make('input', line); Object.assign(input, { type: 'range', min: `${slider.min}`, max: `${slider.max}`, step: `${slider.step}` });
        input.addEventListener('input', () => { this.follow.options[slider.key] = Number(input.value); if (mode && this.follow.preview) this.follow.preview = mode; this.changed(); });
        line.addEventListener('dblclick', () => { this.follow.options[slider.key] = CAMERA_DEFAULTS[slider.key]; this.changed(); });
        this.rows.push({ slider, line, input, output });
      }
    }
    const foot = make('footer', this.root), row = make('div', foot); row.className = 'row';
    button(row, 'Copiar', () => { void this.copy(); }); button(row, 'Colar', () => { void this.paste(); }); button(row, 'Voltar ao padrão', () => this.apply({}));
    this.note = make('p', foot, 'Clique no jogo para olhar em volta e Esc para voltar ao painel. Clique duplo em uma linha volta só aquele valor.'); this.refresh();
    // sliders keep the arrows; everything else keeps moving the character
    this.root.addEventListener('pointerup', () => { const a = doc.activeElement as HTMLElement | null; if (a && this.root.contains(a) && a !== this.preset) a.blur(); });
  }
  get open(): boolean { return !this.root.hidden; }
  set open(v: boolean) { if (v === this.open) return; this.root.hidden = !v; if (!v) { this.follow.preview = null; this.frozen = false; } this.refresh(); this.o.onOpen?.(v); }
  /** Another fight, another camera: the panel goes on with it. */
  attach(follow: FollowCamera): void { this.follow = follow; this.refresh(); }
  /** Only what differs from the default: what goes in the code of the game. */
  get changes(): Partial<CameraOptions> { const { options } = this.follow, out: Record<string, number> = {}; for (const { slider: { key } } of this.rows) if (Math.abs(options[key] - CAMERA_DEFAULTS[key]) > 1e-6) out[key] = options[key]; if (options.side !== CAMERA_DEFAULTS.side) out['side'] = options.side; return out as Partial<CameraOptions>; }
  /** Defaults plus these changes. */
  apply(changes: Partial<CameraOptions>): void { for (const { slider: { key } } of this.rows) this.follow.options[key] = changes[key] ?? CAMERA_DEFAULTS[key]; this.follow.options.side = changes.side ?? CAMERA_DEFAULTS.side; this.changed(); }
  /** Shows the numbers again, after the game changed them. */
  refresh(): void {
    for (const show of this.extras) show(); const { options, preview } = this.follow;
    for (const { slider, line, input, output } of this.rows) { const v = options[slider.key], shown = RADIANS.has(slider.key) ? (v * 180) / Math.PI : v; input.value = `${v}`; output.textContent = `${Number(shown.toFixed(RADIANS.has(slider.key) ? 0 : 2))}${slider.unit ? (slider.unit === '°' ? '°' : ` ${slider.unit}`) : ''}`; line.classList.toggle('changed', Math.abs(v - CAMERA_DEFAULTS[slider.key]) > 1e-6); }
    this.hold.setAttribute('aria-pressed', `${this.frozen}`);
    for (const v of this.views) v.button.setAttribute('aria-pressed', `${preview === v.mode}`); for (const v of this.sides) v.button.setAttribute('aria-pressed', `${options.side === v.side}`);
  }
  dispose(): void { this.root.remove(); this.style.remove(); }

  private changed(): void { this.refresh(); if (this.o.storage) try { localStorage.setItem(this.o.storage, JSON.stringify(this.changes)); } catch { /* private window */ } }
  private async copy(): Promise<void> { const text = JSON.stringify(this.changes, null, 2); try { await navigator.clipboard.writeText(text); this.note.textContent = 'Copiado. Cole no código em new FollowCamera(camera, arena, { … }).'; } catch { this.note.textContent = text; } }
  private async paste(): Promise<void> { try { const data = cleanCameraOptions(JSON.parse(await navigator.clipboard.readText())); this.apply(data); this.note.textContent = `Aplicado: ${Object.keys(data).length} valores.`; } catch { this.note.textContent = 'O que está copiado não é uma configuração de câmera.'; } }
}
