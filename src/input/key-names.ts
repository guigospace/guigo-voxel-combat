import type { Action, Bindings } from './bindings.js';

const NAMES: Record<string, string> = {
  Mouse0: 'Clique', Mouse1: 'Botão do meio', Mouse2: 'Botão direito', Mouse3: 'Botão lateral 1', Mouse4: 'Botão lateral 2', WheelUp: 'Roda para cima', WheelDown: 'Roda para baixo',
  Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift direito', ControlLeft: 'Ctrl', ControlRight: 'Ctrl direito', AltLeft: 'Alt', AltRight: 'Alt direito', MetaLeft: 'Windows', MetaRight: 'Windows direito',
  Tab: 'Tab', CapsLock: 'Caps Lock', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', NumpadEnter: 'Enter numérico', NumpadAdd: '+ numérico', NumpadSubtract: '− numérico', NumpadMultiply: '* numérico', NumpadDivide: '/ numérico', NumpadDecimal: ', numérico',
};
/** Letters printed on the keys of this keyboard, where the browser tells them; until then, those of the usual place. */
let printed: { get(code: string): string | undefined } | null = null;
/** Asks the browser for the letters of the keyboard in use. */
export async function readKeyboard(): Promise<void> { try { printed = await (navigator as unknown as { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap() ?? null; } catch { /* the usual names stay */ } }
/** How a key or button is called: `KeyW` → W, `Mouse3` → Botão lateral 1. */
export function keyName(code: string): string {
  const mouse = /^Mouse(\d+)$/.exec(code);
  return NAMES[code] ?? (mouse ? `Botão ${Number(mouse[1]) + 1} do mouse` : printed?.get(code)?.toUpperCase() ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad(.)$/, '$1 numérico'));
}
/** Text with the buttons in the place of the actions: `{lock}` → "Q ou Botão do meio"; `{1:lock}` only the first one. */
export function withKeys(text: string, bindings: Pick<Bindings, 'keyboard'>): string {
  return text.replace(/\{(1:)?(\w+)\}/g, (_, one: string | undefined, action: string) => { const codes = bindings.keyboard[action as Action] ?? [], names = [...new Set(codes.map(keyName))]; return names.length ? (one ? names[0]! : names.slice(0, 2).join(' ou ')) : '—'; });
}
