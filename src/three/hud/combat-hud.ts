import { Vector3, type Camera, type PerspectiveCamera } from 'three';
import { AID_RULES, blockTop, enemies, heightOf, mountNear, RULES, scoped, sightOf, snapToCover, spreadOf, spells, type ActiveEffect, type Combatant, type CombatWorld, type HitResult } from '../../core/index.js';
import { DEFAULT_BINDINGS, type Action, type Bindings, type Device } from '../../input/bindings.js';
import { withKeys } from '../../input/key-names.js';
import type { ActorLookup } from '../contracts.js';
import { COMBAT_COLORS as C, statusOf, THREADS, threadOf } from '../fx/palette.js';
import { iconOf, PARTY_TEXT, PartyPanel, waitOf } from './party-panel.js';
import type { Party } from '../../party/party.js';
import type { PartySwitcher } from '../../party/switcher.js';
import { HUD_CSS } from './style.js';

/** What the interface needs from the input module. */
export interface HudInput { readonly device: Device; readonly bindings?: Bindings; /** Changes with the keys. */ readonly version?: number; touchButton?(action: Action): HTMLElement | null }
/** Comfort settings; the same object can go to the camera and the effects. All can change during the game. */
export interface AccessibilityOptions { shake: boolean; flashes: boolean; numbers: boolean; reducedMotion: boolean; controlsHint: boolean }
export const DEFAULT_ACCESSIBILITY: AccessibilityOptions = { shake: true, flashes: true, numbers: true, reducedMotion: false, controlsHint: true };
export interface HudOptions { world: CombatWorld; player: Combatant; camera: Camera; actors: ActorLookup; container: HTMLElement; input?: HudInput; accessibility?: Partial<AccessibilityOptions>; /** Shows the companions of the player. */ party?: Party; /** Shows the choice of character and the bar of slow motion. */ switcher?: PartySwitcher }

/** Texts, to translate or rename. */
export const HUD_TEXT = { chosen: '◎ alvo do grupo',
  denied: { stamina: 'Sem fôlego', mana: 'Mana insuficiente', cooldown: 'Ainda recarregando', target: 'Nenhum alvo', offBalance: 'Desequilibrado: não dá para atacar', ammo: 'Sem munição', cover: 'Nada para se proteger aqui', grenade: 'Sem granadas', mount: 'Nenhum cavalo por perto', hold: 'Segure para mirar a granada', ability: 'Não dá para usar a habilidade agora', union: 'A barra de união ainda não encheu', partner: 'Ninguém do grupo pode agora', bandage: 'Sem curativos', healthy: 'Ninguém precisa de curativo aqui', smoke: 'Sem fumaça' },
  charge: 'Carga', offBalance: 'Desequilibrado', broken: 'Guarda quebrada', counter: 'Contra-ataque', unseen: 'Furtivo', parry: 'Aparado', block: 'Defendido', perfect: 'Esquiva perfeita', spellTip: 'toque: no inimigo · segure: em você',
  head: 'Cabeça', crouching: 'Agachado', cover: 'Protegido', takeCover: 'Proteger-se', grenades: 'Granadas', letGo: 'Solte', throws: 'para lançar · defesa ou mira cancela', reloads: 'Recarregando', prone: 'Deitado', reloading: 'Recarregando', reload: 'Recarregue', empty: 'Sem munição',
  smokes: 'Fumaça', bandages: 'Curativos', pressure: 'Pressão', pinned: 'Sob pressão', pinnedFoe: 'Acuado', bandage: 'Fazer curativo', bandaging: 'Fazendo curativo · mova-se para parar', drag: 'arrastar', drop: 'Soltar',
  steed: 'Vida da montaria', steedBreath: 'Fôlego da montaria', ride: 'Montar:', health: 'Vida', stamina: 'Fôlego', mana: 'Mana', guard: 'Guarda',
};
/** Buttons and what they do. In the ones of the keyboard, `{lock}` becomes the keys of that action, whatever the player chose. */
export const CONTROL_HINTS: Record<Device, readonly (readonly [string, string])[]> = {
  keyboard: [['{1:forward} {1:left} {1:back} {1:right}', 'mover'], ['{1:light}', 'atacar'], ['Segurar {1:light}', 'encher a barra: golpe pesado ou arco'], ['{1:guard}', 'defender, aparar ou mirar'], ['{1:dodge}', 'esquivar'], ['{1:sprint}', 'correr'], ['{1:jump}', 'pular'], ['{crouch}', 'agachar'], ['{lock}', 'travar alvo'], ['Roda', 'trocar de alvo'], ['Segurar {1:grenade}', 'mirar granada (solte: lançar)'], ['{1:spell1} {1:spell2} {1:spell3} {1:spell4}', 'magias (segure: em você)'], ['{1:switch}', 'trocar de personagem (segure: escolher)'], ['{1:command}', 'visão tática: ordens vistas de cima'], ['{1:tactics}', 'táticas (segure: escolher)'], ['{1:duo}', 'ataque combinado (segure: com quem)'], ['{1:arsenal}', 'escolher armas'], ['{1:camera}', 'ajustar a câmera']],
  gamepad: [['X / segurar Y', 'leve / pesado'], ['LB', 'defender, aparar ou mirar'], ['B', 'esquivar (segure: correr)'], ['A', 'pular'], ['Analógico esq.', 'agachar'], ['Analógico dir.', 'travar alvo'], ['RB + A B X Y', 'magias (segure: em você)'], ['RB + segurar RT', 'mirar granada (solte: lançar)']],
  touch: [],
};
/** Shown instead while a firearm is in the hands. */
export const GUN_HINTS: Record<Device, readonly (readonly [string, string])[]> = {
  keyboard: [['{1:forward} {1:left} {1:back} {1:right}', 'mover'], ['{1:light}', 'atirar'], ['{1:guard}', 'mirar'], ['{1:cover}', 'proteger-se'], ['{lock}', 'travar alvo'], ['Segurar {1:grenade}', 'mirar granada (solte: lançar)'], ['Segurar {1:smoke}', 'mirar fumaça'], ['{1:aid}', 'curativo, ou arrastar quem caiu'], ['{1:reload}', 'recarregar'], ['{1:sight}', 'trocar de mira'], ['{1:swap}', 'trocar de arma'], ['{1:heavy}', 'coronhada'], ['{crouch}', 'agachar (segure: deitar)'], ['{1:prone}', 'deitar'], ['{1:dodge} / {1:sprint}', 'esquivar / correr'], ['{1:view}', 'primeira ou terceira pessoa'], ['{1:shoulder}', 'trocar de ombro'], ['{1:command}', 'visão tática: ordens vistas de cima'], ['{1:arsenal}', 'escolher armas'], ['{1:camera}', 'ajustar a câmera']],
  gamepad: [['RT', 'atirar'], ['LT', 'mirar'], ['LB', 'proteger-se'], ['RB + segurar RT', 'mirar granada (solte: lançar)'], ['RB + segurar Select', 'mirar fumaça'], ['RB + analógico esq.', 'curativo, ou arrastar quem caiu'], ['X', 'recarregar'], ['Direcional ↑ / ↓', 'trocar de arma / mira'], ['RB + Start', 'primeira ou terceira pessoa'], ['Y', 'coronhada'], ['Analógico esq.', 'agachar (segure: deitar)'], ['B', 'esquivar (segure: correr)']],
  touch: [],
};
/** And while riding, before the ones of the weapon. */
export const RIDE_HINTS: Record<Device, readonly (readonly [string, string])[]> = {
  keyboard: [['{1:forward} {1:left} {1:back} {1:right}', 'cavalgar'], ['{1:sprint}', 'galopar'], ['{1:jump}', 'saltar'], ['{1:mount} ou {1:cover}', 'desmontar'], ['{1:light}', 'atacar para onde olha'], ['{1:guard}', 'defender ou mirar'], ['{1:dodge}', 'esquivar na sela'], ['Segurar {1:grenade}', 'mirar granada (solte: lançar)'], ['{1:swap}', 'trocar de arma'], ['{lock}', 'travar alvo'], ['Roda', 'trocar de alvo'], ['{1:arsenal}', 'escolher armas'], ['{1:camera}', 'ajustar a câmera']],
  gamepad: [['Analógico esq.', 'cavalgar'], ['B (segurar)', 'galopar'], ['A', 'saltar'], ['Select', 'desmontar'], ['X ou RT', 'atacar para onde olha'], ['LT', 'defender ou mirar'], ['B (tocar)', 'esquivar na sela']],
  touch: [],
};
/** On a mount that flies. */
const FLY_HINTS: typeof RIDE_HINTS = {
  keyboard: [['{1:forward} {1:left} {1:back} {1:right}', 'guiar'], ['{1:jump}', 'decolar; segure para subir'], ['{1:prone}', 'descer e pousar'], ['{1:sprint}', 'acelerar'], ['{1:mount} ou {1:cover}', 'saltar da sela'], ['{1:light}', 'atacar para onde olha'], ['{1:guard}', 'defender ou mirar'], ['{1:dodge}', 'esquivar na sela'], ['Segurar {1:grenade}', 'mirar granada (solte: lançar)'], ['{1:swap}', 'trocar de arma'], ['{lock}', 'travar alvo'], ['{1:arsenal}', 'escolher armas']],
  gamepad: [['Analógico esq.', 'guiar'], ['A', 'decolar; segure para subir'], ['LB', 'descer e pousar'], ['B (segurar)', 'acelerar'], ['Select', 'saltar da sela'], ['X ou RT', 'atacar para onde olha'], ['LT', 'defender ou mirar'], ['B (tocar)', 'esquivar na sela']],
  touch: [],
};
interface Foe { root: HTMLElement; name: HTMLElement; health: Bar; guard: Bar; charge: HTMLElement; marks: Marks; eye: HTMLElement; after: HTMLElement; fill: HTMLElement; bars: HTMLElement; alert: number; hurt: number; dead: number }
interface Floating { el: HTMLElement; x: number; y: number; z: number; dx: number; age: number; life: number }
const V = new Vector3(), css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

export class CombatHud {
  readonly accessibility: AccessibilityOptions;
  private readonly doc: Document; private readonly root: HTMLElement; private readonly style: HTMLElement; private readonly undo: (() => void)[] = [];
  private readonly bars: Record<'health' | 'stamina' | 'mana' | 'guard', Bar>; private readonly count: HTMLElement; private readonly own: Marks;
  private readonly slots: { root: HTMLElement; spell: string; poor: boolean; cd: number }[] = []; private readonly spellBox: HTMLElement; private spellKey = '';
  private readonly foes = new Map<Combatant, Foe>(); private readonly numbers: Floating[] = []; private nextNumber = 0;
  private readonly lock: HTMLElement; private readonly cross: HTMLElement; private readonly charge: HTMLElement; private readonly note: HTMLElement; private readonly banner: HTMLElement; private readonly low: HTMLElement; private readonly help: HTMLElement; private readonly tip: HTMLElement; private readonly prompt: HTMLElement; private readonly promptKey: HTMLElement; private readonly promptWhat: HTMLElement; private looked = 0;
  private readonly boss: { root: HTMLElement; name: HTMLElement; health: Bar; guard: Bar; marks: Marks }; private bossId = 0;
  private readonly gun: { root: HTMLElement; name: HTMLElement; ammo: HTMLElement; reserve: HTMLElement; sight: HTMLElement; posture: HTMLElement; other: HTMLElement; grenades: HTMLElement; kit: HTMLElement; warn: HTMLElement; load: HTMLElement }; private readonly aim: HTMLElement; private readonly mark: HTMLElement; private readonly scope: HTMLElement; private markTime = 0; private gap = -1;
  /** Fast guns add up on one number instead of covering the screen. */
  private readonly sums = new Map<Combatant, { n: Floating; total: number; head: boolean; label: string }>(); private hinted: readonly unknown[] | null = null;
  private noteTime = 0; private bannerTime = 0; private device: Device | null = null; private width = 1; private height = 1; private measured = 9;

  constructor(private readonly o: HudOptions) {
    this.accessibility = { ...DEFAULT_ACCESSIBILITY, ...o.accessibility }; this.doc = o.container.ownerDocument;
    this.style = this.doc.createElement('style'); this.style.textContent = HUD_CSS; this.root = this.el('gvh'); o.container.append(this.style, this.root);
    this.low = this.el('gvh-low', this.root); this.scope = this.el('gvh-scope', this.root); this.scope.hidden = true;
    const panel = this.el('gvh-panel', this.root), row = (): HTMLElement => this.el('gvh-row', panel); this.own = new Marks(this, panel, 'gvh-self', 6);
    if (o.party) this.party = new PartyPanel({ el: (name, parent) => this.el(name, parent), keyOf: (action) => this.keyOf(action), touchButton: (action) => o.input?.touchButton?.(action) ?? null, place: (el, x, y, z) => this.place(el, x, y, z) }, panel, this.root, o.party, o.switcher);
    const h = row(), healthBar = new Bar(this, h, C.health, 'big', true, HUD_TEXT.health); this.count = this.el('gvh-num', h);
    this.bars = { health: healthBar, stamina: new Bar(this, panel, C.stamina, '', false, HUD_TEXT.stamina), mana: new Bar(this, panel, C.mana, '', false, HUD_TEXT.mana), guard: new Bar(this, panel, C.guard, '', false, HUD_TEXT.guard) };
    const press = this.press = { root: this.el('gvh-press', this.root), label: null as unknown as HTMLElement, bar: null as unknown as Bar, tint: this.el('gvh-dim', this.root) }; press.label = this.el('name', press.root); press.bar = new Bar(this, press.root, 0xc9ccd4, '', false, HUD_TEXT.pressure); press.root.hidden = true;
    const steed = this.steed = this.el('gvh-steed', panel); steed.hidden = true; const steedName = this.steedName = this.el('name', steed); void steedName; this.steedBars = [new Bar(this, steed, C.health, '', true, HUD_TEXT.steed), new Bar(this, steed, C.stamina, '', false, HUD_TEXT.steedBreath)];
    this.spellBox = this.el('gvh-spells', this.root); this.tip = this.el('gvh-tip', this.root); this.tip.textContent = HUD_TEXT.spellTip; this.prompt = this.el('gvh-prompt', this.root); this.prompt.hidden = true; const what = this.promptWhat = this.doc.createElement('span'); what.textContent = HUD_TEXT.takeCover; this.promptKey = this.doc.createElement('b'); this.prompt.append(this.promptKey, what);
    for (let i = 0; i < 28; i++) { const el = this.el('gvh-at gvh-hit', this.root); el.hidden = true; this.numbers.push({ el, x: 0, y: 0, z: 0, dx: 0, age: 1, life: 0 }); }
    this.lock = this.el('gvh-at', this.root); this.el('gvh-lock', this.lock); this.lock.hidden = true; this.cross = this.el('gvh-cross', this.root); this.cross.hidden = true;
    this.aim = this.el('gvh-aim', this.root); for (let i = 0; i < 5; i++) this.aim.append(this.doc.createElement('i')); this.aim.hidden = true; this.mark = this.el('gvh-mark-hit', this.root); this.mark.style.opacity = '0';
    const g = this.el('gvh-gun', this.root), line = this.el('line', g); g.hidden = true; this.gun = { root: g, ammo: this.el('ammo', line), reserve: this.el('reserve', line), name: this.el('name', g), sight: this.el('sight', g), posture: this.el('posture', g), other: this.el('other', g), grenades: this.el('grenades', g), kit: this.el('kit', g), warn: this.el('gvh-warn', this.root), load: this.el('gvh-load', this.root) }; this.gun.load.append(this.doc.createElement('i')); this.gun.load.hidden = this.gun.warn.hidden = true;
    this.charge = this.el('gvh-charge self', this.root); this.charge.append(this.doc.createElement('i')); this.charge.hidden = true;
    const boss = this.el('gvh-boss', this.root); boss.hidden = true; this.boss = { root: boss, name: this.el('name', boss), health: new Bar(this, boss, C.health, '', true), guard: new Bar(this, boss, C.guard, 'guard'), marks: new Marks(this, boss, 'gvh-marks', 2) };
    this.note = this.el('gvh-note', this.root); this.banner = this.el('gvh-banner', this.root); this.help = this.el('gvh-help', this.root);
    const { events } = o.world, on: typeof events.on = (type, f) => { const stop = events.on(type, f); this.undo.push(stop); return stop; };
    on('hit', (r) => this.showHit(r)); on('block', (r) => this.showHit(r)); on('parry', (r) => this.showHit(r));
    on('heal', (e) => { if (e.combatant === o.player ? e.amount >= 1 : o.party?.companions.includes(e.combatant) && e.amount >= 6) this.number(e.combatant, `+${Math.round(e.amount)}`, C.heal, ''); });
    on('guardBreak', (e) => { this.number(e.combatant, HUD_TEXT.broken, C.guardBreak, 'big', 1.2); });
    on('dodge', (e) => { if (e.perfect && e.combatant === o.player) this.number(e.combatant, HUD_TEXT.perfect, C.dodge, '', 1); });
    on('denied', (e) => { if (e.combatant === o.player) this.say(HUD_TEXT.denied[e.reason]); else if (o.party?.companions.includes(e.combatant) && !OWN_BUSINESS.has(e.reason)) this.say(`${e.combatant.name}: ${HUD_TEXT.denied[e.reason].toLowerCase()}`); });
    on('resonance', (e) => { this.banner.textContent = e.name; this.banner.style.opacity = '1'; this.bannerTime = 1.3; });
    on('duo', (e) => { if (e.phase !== 'start') return; this.banner.textContent = e.name; this.banner.style.opacity = '1'; this.bannerTime = 1.6; });
    on('alert', (e) => { const f = this.foes.get(e.combatant) ?? this.foe(e.combatant); if (e.target === o.player && e.noticed) f.alert = 0.9; });
    on('offBalance', (e) => { if (e.combatant === o.player || e.by === o.player) this.number(e.combatant, HUD_TEXT.offBalance, e.combatant === o.player ? C.hurt : C.parry, 'small', 1.1); });
    // the best moment to leave a cover
    on('reload', (e) => { if (e.phase === 'start' && e.combatant.team !== o.player.team) this.number(e.combatant, HUD_TEXT.reloads, C.parry, 'small', 1.4); });
    on('callout', (e) => this.party?.say(e.combatant, e.id));
    on('pinned', (e) => { if (e.on && e.combatant.team !== o.player.team) this.number(e.combatant, HUD_TEXT.pinnedFoe, 0xdfe3ea, 'small', 1); });
    on('remove', (e) => this.forget(e.combatant));
  }
  private readonly party: PartyPanel | null = null;
  /** The player passed to another character. */
  follow(player: Combatant): void { this.o.player = player; this.spellKey = '-'; this.root.classList.remove('riding'); this.steed.hidden = true; }
  private keyOf(action: Action): string { const pad: Partial<Record<Action, string>> = { ability1: 'RB ↑', ability2: 'RB ←', ability3: 'RB ↓', ability4: 'RB →', switch: 'RB + LB', tactics: 'RB + LT', command: 'Start', duo: 'RB + R3', smoke: 'RB + Select', aid: 'RB + L3', cover: 'LB' }; return this.device === 'gamepad' ? pad[action] ?? '' : this.keys(`{1:${action}}`); }
  private ability: { root: HTMLElement; button: HTMLElement | null } | null = null;
  private updateAbility(): void {
    const p = this.o.player, a = p.ability; if (!this.ability || !a) return; const wait = Math.round(waitOf(p, a) * 50) / 50, far = !p.alive || (a.aim === 'enemy' && this.o.world.abilityTarget(p) === null);
    for (const e of [this.ability.root, this.ability.button]) if (e) { if (e.style.getPropertyValue('--cd') !== `${wait}`) e.style.setProperty('--cd', `${wait}`); e.classList.toggle('poor', far); }
  }
  private readonly press: { root: HTMLElement; label: HTMLElement; bar: Bar; tint: HTMLElement };
  /** How close the shots are; only while there is something to show. */
  private updatePressure(dt: number): void {
    const p = this.o.player, { root, label, bar, tint } = this.press, off = !p.alive || (p.pressure < 0.04 && !p.pinned); if (root.hidden !== off) root.hidden = off; opacity(tint, off ? 0 : Math.min(1, p.pressure) * 0.75); if (off) return;
    bar.set(p.pressure, dt); bar.low(p.pinned); text(label, p.pinned ? HUD_TEXT.pinned : HUD_TEXT.pressure); if (root.classList.contains('full') !== p.pinned) root.classList.toggle('full', p.pinned);
  }
  private readonly steed: HTMLElement; private readonly steedName: HTMLElement; private readonly steedBars: readonly [Bar, Bar];
  private updateSteed(dt: number): void {
    const m = this.o.player.mount; if (this.steed.hidden === (m !== null)) { this.steed.hidden = m === null; this.root.classList.toggle('riding', m !== null); } if (!m) return;
    text(this.steedName, m.ride!.aloft ? `${m.name} · ${Math.round(heightOf(this.o.world, m))} m` : m.name); const [health, breath] = this.steedBars, share = m.health / m.stat('maxHealth'); health.set(share, dt); health.low(share < 0.3); breath.set(m.stamina / m.stat('maxStamina'), dt); breath.low(m.exhausted);
  }
  /** Everything out of sight: menus, the view from above. */
  get hidden(): boolean { return this.root.style.visibility === 'hidden'; }
  set hidden(v: boolean) { if (v !== this.hidden) this.root.style.visibility = v ? 'hidden' : ''; }
  /** Short message near the centre. */
  say(text: string, seconds = 0.9): void { this.note.textContent = text; this.note.style.opacity = '1'; this.noteTime = seconds; }

  update(seconds: number): void {
    const dt = Math.min(0.1, Math.max(0, seconds || 0)), { player: p, world, camera } = this.o, a = this.accessibility; this.o.camera.updateMatrixWorld();
    // the size only changes when the window does
    if ((this.measured += dt) > 0.5) { this.measured = 0; this.width = this.o.container.clientWidth || 1; this.height = this.o.container.clientHeight || 1; this.root.classList.toggle('calm', a.reducedMotion); }
    this.showDevice(this.o.input?.device ?? 'keyboard');
    const max = p.stat('maxHealth'), share = p.health / max; this.bars.health.set(share, dt); this.bars.health.low(share < 0.3 && p.alive); this.bars.health.blocks(p.blocks, p.alive ? blockTop(p) / max : 0);
    this.bars.stamina.set(p.stamina / p.stat('maxStamina'), dt); this.bars.stamina.low(p.exhausted); this.bars.mana.set(p.mana / p.stat('maxMana'), dt); this.bars.guard.set(p.guard / p.stat('maxGuard'), dt); this.bars.guard.low(p.state === 'broken');
    text(this.count, `${Math.ceil(p.health)}`); opacity(this.low, p.alive && share < 0.35 ? (0.35 - share) * 2.4 : 0); this.own.set(p.effects, true);
    this.updateSpells(); this.updateAbility(); this.party?.update(dt); this.updateSteed(dt); this.updateGun(dt); this.updatePressure(dt); this.cross.hidden = !p.aiming || p.gun !== null; showCharge(this.charge, p);
    if (this.noteTime > 0 && (this.noteTime -= dt) <= 0) this.note.style.opacity = '0'; if (this.bannerTime > 0 && (this.bannerTime -= dt) <= 0) this.banner.style.opacity = '0';
    let boss: Combatant | null = null;
    for (const c of world.combatants) if (c.team !== p.team) { if (c.alive && enemies.has(c.kind) && enemies.get(c.kind).boss && !boss) boss = c; this.updateFoe(c, dt); }
    this.boss.root.hidden = !boss;
    if (boss) { if (this.bossId !== boss.id) { this.bossId = boss.id; this.boss.name.textContent = boss.name; } this.boss.health.set(boss.health / boss.stat('maxHealth'), dt); this.boss.guard.set(boss.guard / boss.stat('maxGuard'), dt); this.boss.marks.set(boss.effects); }
    const t = p.lock; this.lock.hidden = !t || !this.place(this.lock, t.position.x, t.position.y + t.height * 0.55, t.position.z);
    for (const n of this.numbers) {
      if (n.age >= n.life) { if (!n.el.hidden) n.el.hidden = true; continue; }
      n.age += dt; const u = n.age / n.life, rise = a.reducedMotion ? 0.2 : 1 - (1 - u) ** 3; n.el.hidden = n.age >= n.life || !this.place(n.el, n.x, n.y + rise * 0.55, n.z, n.dx * rise); n.el.style.opacity = `${Math.min(1, (1 - u) * 2.5)}`;
    }
    void camera;
  }
  dispose(): void { for (const f of this.undo) f(); this.root.remove(); this.style.remove(); this.foes.clear(); }

  // ---- parts -------------------------------------------------------------------------------------------------------
  /** @internal */ el(className: string, parent?: HTMLElement): HTMLElement { const e = this.doc.createElement('div'); e.className = className; parent?.append(e); return e; }
  /** @internal Pixel drawing as SVG. */
  glyph(rows: readonly string[]): SVGElement {
    const NS = 'http://www.w3.org/2000/svg', svg = this.doc.createElementNS(NS, 'svg'), path = this.doc.createElementNS(NS, 'path'); let d = '';
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') d += `M${x} ${y}h1.02v1.02h-1.02z`; }));
    svg.setAttribute('viewBox', `0 0 ${rows[0]?.length ?? 1} ${rows.length}`); path.setAttribute('d', d); path.setAttribute('fill', 'currentColor'); svg.append(path); return svg;
  }
  /** Moves an element to a point of the world. False when it is out of view. */
  private place(el: HTMLElement, x: number, y: number, z: number, dx = 0): boolean {
    V.set(x, y, z).project(this.o.camera); if (!(V.z > -1 && V.z < 1) || Math.abs(V.x) > 1.15 || Math.abs(V.y) > 1.2) return false;
    el.style.transform = `translate(${((V.x * 0.5 + 0.5) * this.width + dx).toFixed(1)}px,${((0.5 - V.y * 0.5) * this.height).toFixed(1)}px)`; return true;
  }
  private keysVersion = -1;
  private keys(text: string): string { return withKeys(text, this.o.input?.bindings ?? DEFAULT_BINDINGS); }
  private showDevice(device: Device): void {
    const hint = this.accessibility.controlsHint && CONTROL_HINTS[device].length > 0; if (this.help.hidden === hint) this.help.hidden = !hint;
    const hints = (this.o.player.mount ? (this.o.player.mount.ride!.definition.fly ? FLY_HINTS : RIDE_HINTS) : this.o.player.gun ? GUN_HINTS : CONTROL_HINTS)[device]; const version = this.o.input?.version ?? 0; if (device === this.device && hints === this.hinted && version === this.keysVersion) return;
    this.hinted = hints; this.keysVersion = version; this.device = device; this.root.classList.toggle('touch', device === 'touch'); this.spellKey = ''; this.help.textContent = '';
    for (const [key, what] of hints) { const b = this.doc.createElement('b'), s = this.doc.createElement('span'); b.textContent = this.keys(key); s.textContent = what; this.help.append(b, s); }
  }
  private updateSpells(): void {
    const p = this.o.player, key = `${p.spells.join()}|${p.role}|${p.ability?.id ?? ''}`; this.tip.hidden = !p.spells.length;
    if (key !== this.spellKey) {
      this.spellKey = key; this.spellBox.textContent = ''; this.slots.length = 0; this.ability = null; const a = p.ability, own = this.o.input?.touchButton?.('ability1') ?? null; if (own) own.hidden = !a;
      if (a) { const root = this.el('gvh-spell gvh-own', this.spellBox), slot = this.doc.createElement('b'), icon = this.el('icon', root), name = this.doc.createElement('small'); slot.textContent = this.keyOf('ability1'); icon.textContent = iconOf(a.role); name.textContent = a.name; root.title = a.description; root.append(slot, name); if (own) { own.textContent = icon.textContent; own.setAttribute('aria-label', a.name); } this.ability = { root, button: own }; }
      for (const [i, id] of p.spells.entries()) {
        const s = spells.get(id), thread = THREADS[threadOf([id]) ?? ''], root = this.el('gvh-spell', this.spellBox), name = this.doc.createElement('small'), cost = this.doc.createElement('u'), slot = this.doc.createElement('b'); root.style.setProperty('--c', s.color);
        name.textContent = s.name; cost.textContent = `${s.mana}`; slot.textContent = this.device === 'gamepad' ? 'ABXY'[i] ?? '' : this.keys(`{1:spell${i + 1}}`); root.append(slot, cost, this.glyph(thread?.glyph ?? ['.#.', '###', '.#.']), name); root.title = `${s.onTarget?.name ?? '—'} / ${s.onSelf?.name ?? '—'}`;
        this.slots.push({ root, spell: id, poor: false, cd: 0 });
        const button = this.o.input?.touchButton?.(`spell${i + 1}` as Action); if (button) { button.textContent = ''; const g = this.glyph(thread?.glyph ?? ['.#.', '###', '.#.']); g.setAttribute('style', 'width:62%;height:62%;display:block;margin:auto'); button.append(g); button.style.setProperty('--c', s.color); button.style.color = s.color; button.setAttribute('aria-label', `${s.name} (segure: em você)`); }
      }
      for (let i = p.spells.length; i < 4; i++) { const b = this.o.input?.touchButton?.(`spell${i + 1}` as Action); if (b) b.hidden = true; }
    }
    for (const [i, s] of this.slots.entries()) {
      const d = spells.get(s.spell), poor = p.mana < d.mana * p.stat('manaCost') || p.forbids('noCast'), cd = Math.round(((p.cooldowns.get(s.spell) ?? 0) / (d.cooldown || 1)) * 50) / 50; if (poor === s.poor && cd === s.cd) continue;
      s.poor = poor; s.cd = cd; for (const e of [s.root, this.o.input?.touchButton?.(`spell${i + 1}` as Action)]) if (e) { e.classList.toggle('poor', poor); e.style.setProperty('--cd', `${cd}`); }
    }
  }
  /** Says when there is something to hide behind, with the button that does it. */
  private offerCover(dt: number): void {
    const p = this.o.player, device = this.o.input?.device ?? 'keyboard';
    if (p.throwing?.phase === 'aim') { this.looked = 0; this.prompt.hidden = device === 'touch'; text(this.promptKey, HUD_TEXT.letGo); text(this.promptWhat, HUD_TEXT.throws); return; }
    if (p.tending || p.dragging) { this.looked = 0; this.prompt.hidden = device === 'touch' && !p.tending; text(this.promptKey, device === 'touch' ? '✚' : this.keyOf('aid')); text(this.promptWhat, p.tending ? HUD_TEXT.bandaging : `${HUD_TEXT.drop} ${p.dragging!.name}`); return; }
    if ((this.looked -= dt) > 0) return; this.looked = 0.25;
    const down = p.state === 'free' && !p.helping ? this.o.world.fallenNear(p) : null; if (down) { this.o.input?.touchButton?.('cover')?.classList.add('hint'); this.prompt.hidden = device === 'touch'; text(this.promptWhat, `${PARTY_TEXT.lift} ${down.name}${device === 'touch' ? '' : ` · ${this.keyOf('aid')} ${HUD_TEXT.drag}`}`); this.o.input?.touchButton?.('aid')?.classList.add('hint'); text(this.promptKey, device === 'gamepad' ? 'LB' : this.keys('{1:cover}')); return; }
    const hurt = p.state === 'free' && p.blocks > 0 && p.bandages > 0 && p.sinceHurt > 1 && p.health < p.stat('maxHealth') * 0.6; this.o.input?.touchButton?.('aid')?.classList.toggle('hint', hurt);
    if (hurt && (p.cover || !p.lock || p.sinceHurt > 3)) { this.prompt.hidden = device === 'touch' || !this.accessibility.controlsHint; text(this.promptWhat, HUD_TEXT.bandage); text(this.promptKey, this.keyOf('aid')); return; }
    const ride = p.state === 'free' && !p.prone ? mountNear(this.o.world, p) : null; this.o.input?.touchButton?.('mount')?.classList.toggle('hint', ride !== null);
    if (ride) { this.prompt.hidden = device === 'touch' || !this.accessibility.controlsHint; text(this.promptWhat, `${HUD_TEXT.ride} ${ride.name.toLowerCase()}`); text(this.promptKey, device === 'gamepad' ? 'Select' : this.keys('{1:cover}')); return; }
    const show = p.gun !== null && !p.mount && !p.cover && p.state === 'free' && !p.prone && !p.sprinting && !p.aiming && snapToCover(this.o.world.arena, p, p.position) !== null;
    this.o.input?.touchButton?.('cover')?.classList.toggle('hint', show); this.prompt.hidden = !show || device === 'touch' || !this.accessibility.controlsHint; text(this.promptWhat, HUD_TEXT.takeCover); text(this.promptKey, device === 'gamepad' ? 'LB' : this.keys('{1:cover}'));
  }
  private updateGun(dt: number): void {
    const p = this.o.player, g = p.gun, d = p.weapon?.gun, { root, name, ammo, reserve, sight, posture, other, grenades, kit, warn, load } = this.gun, several = p.loadout.length > 1;
    root.hidden = !g && !several && !p.prone && !p.grenade; grenades.hidden = !p.grenade; if (p.grenade) { text(grenades, `✹ ${p.grenades} ${HUD_TEXT.grenades}`); grenades.classList.toggle('low', p.grenades === 0); this.o.input?.touchButton?.('grenade')?.classList.toggle('poor', p.grenades === 0); } text(posture, p.cover ? HUD_TEXT.cover : p.prone ? HUD_TEXT.prone : p.crouching ? HUD_TEXT.crouching : ''); text(name, p.weapon?.name ?? '');
    const aid = p.blocks > 0; kit.hidden = !aid && !p.smokes; if (!kit.hidden) { text(kit, [`☁ ${p.smokes} ${HUD_TEXT.smokes}`, ...(aid ? [`✚ ${p.bandages} ${HUD_TEXT.bandages}`] : [])].join(' · ')); this.o.input?.touchButton?.('aid')?.classList.toggle('poor', p.bandages === 0 && !p.dragging && !this.o.world.fallenNear(p)); }
    if (several) { const next = p.loadout[(p.slot + 1) % p.loadout.length]!.weapon; text(other, `⇄ ${next?.name ?? '—'}`); } else text(other, '');
    if (this.markTime > 0 && (this.markTime -= dt) <= 0) this.mark.style.opacity = '0';
    const glass = g !== null && scoped(p); this.scope.hidden = !glass; this.root.classList.toggle('scoped', glass);
    this.offerCover(dt);
    if (!g || !d) { ammo.hidden = reserve.hidden = sight.hidden = warn.hidden = load.hidden = this.aim.hidden = true; return; }
    ammo.hidden = reserve.hidden = sight.hidden = false; text(ammo, `${g.ammo}`); text(reserve, `/ ${g.reserve}`); ammo.classList.toggle('low', g.ammo <= d.magazine * 0.25); text(sight, sightOf(p)!.name);
    load.hidden = g.reload < 0; if (g.reload >= 0) (load.firstChild as HTMLElement).style.setProperty('--v', `${Math.min(1, g.reload / g.reloadTotal).toFixed(3)}`);
    const empty = g.ammo === 0 && g.reload < 0; warn.hidden = !empty; if (empty) text(warn, g.reserve > 0 ? HUD_TEXT.reload : HUD_TEXT.empty);
    // locked from the hip, the mark on the target already says where shots go
    this.aim.hidden = glass || p.throwing !== null || p.sprinting || (p.lock !== null && !p.aiming); if (this.aim.hidden) return;
    const fov = (this.o.camera as PerspectiveCamera).fov || 55, gap = Math.round(3 + (Math.tan((spreadOf(p) * Math.PI) / 180) / Math.tan((fov * Math.PI) / 360)) * (this.height / 2)); if (gap !== this.gap) { this.gap = gap; this.aim.style.setProperty('--g', `${gap}px`); }
  }
  private foe(c: Combatant): Foe {
    let f = this.foes.get(c); if (f) return f;
    const root = this.el('gvh-at', this.root), box = this.el('gvh-foe', root), eye = this.el('gvh-eye', box), fill = this.doc.createElement('span'), marks = new Marks(this, box, 'gvh-marks', 2), bars = this.el('', box), name = this.el('name', bars), after = this.el('after', bars); eye.append(fill); name.textContent = c.name; root.hidden = true; box.classList.toggle('steed', c.ride !== null);
    f = { root, name, after, eye, fill, marks, bars, health: new Bar(this, bars, C.health, '', true), guard: new Bar(this, bars, C.guard, 'guard'), charge: this.el('gvh-charge', box), alert: 0, hurt: 0, dead: 0 }; this.foes.set(c, f); return f;
  }
  private forget(c: Combatant): void { this.foes.get(c)?.root.remove(); this.foes.delete(c); this.sums.delete(c); }
  private updateFoe(c: Combatant, dt: number): void {
    const p = this.o.player, f = this.foe(c), d = Math.hypot(c.position.x - p.position.x, c.position.z - p.position.z); f.alert = Math.max(0, f.alert - dt); f.hurt = Math.max(0, f.hurt - dt); if (!c.alive) f.dead += dt;
    const seen = c.awareness.get(p.id) ?? 0, sneaking = c.brain !== null && seen < 1, boss = c.id === this.bossId && !this.boss.root.hidden, bars = !boss && (p.lock === c || f.hurt > 0 || (!c.ride && d < 14 && seen >= 1)), eye = c.alive && !c.ride && (f.alert > 0 || (sneaking && (seen > 0.02 || p.crouching) && d < 20));
    if (this.party) { const to = c.lock, who = c.alive && to ? (to === p ? PARTY_TEXT.you : this.o.party!.companions.includes(to) ? to.name : '') : ''; text(f.after, who ? `▸ ${who}` : ''); f.after.classList.toggle('me', to === p); const known = p.lock === c, chosen = this.o.party!.tactic?.target === c; if (chosen) text(f.after, HUD_TEXT.chosen); else if (known && c.pinned) text(f.after, HUD_TEXT.pinnedFoe); f.after.classList.toggle('chosen', chosen); f.name.hidden = !known; f.after.hidden = !known && !chosen && to !== p; }
    if (!f.charge.firstChild) f.charge.append(this.doc.createElement('i')); const charging = c.alive && d < 22 && showCharge(f.charge, c);
    const visible = (charging || bars || eye || (!boss && c.effects.length > 0 && d < 20)) && f.dead < 0.7 && c.stat('visibility') > 0.05 && !this.o.world.smoked(p.center, c.center) && this.place(f.root, c.position.x, c.position.y + (c.ride && c.rider ? c.height * 0.55 : c.height + (c.attack?.definition.telegraph ? (charging ? 1.2 : 0.95) : 0.55)), c.position.z);
    if (f.root.hidden === visible) f.root.hidden = !visible; if (!visible) return;
    if (f.bars.hidden === bars) f.bars.hidden = !bars; f.eye.style.visibility = eye ? '' : 'hidden';
    if (eye) { const alert = f.alert > 0; f.fill.hidden = alert; if (alert !== (f.eye.dataset['alert'] === '1')) { f.eye.dataset['alert'] = alert ? '1' : ''; if (alert) { f.eye.textContent = '!'; f.eye.append(f.fill); } else { f.eye.textContent = ''; f.eye.append(f.fill); } } f.fill.style.setProperty('--v', seen.toFixed(2)); }
    if (bars) { f.health.set(c.health / c.stat('maxHealth'), dt); f.guard.set(c.guard / c.stat('maxGuard'), dt); f.guard.low(c.state === 'broken'); }
    if (!boss) f.marks.set(c.effects); else f.marks.set(NONE);
  }
  private showHit(r: HitResult): void {
    const p = this.o.player, steed = r.target === p.mount || r.target === p.steed; if (r.target !== p && r.attacker !== p && !steed && r.target.team === p.team) return;
    if (r.target !== p && !steed) this.foe(r.target).hurt = 4;
    if (r.attacker === p && p.gun && r.spec.kind !== 'light' && r.spec.damage > 0 && r.outcome === 'hit') { this.markTime = 0.16; this.mark.className = `gvh-mark-hit${!r.target.alive ? ' kill' : r.head ? ' head' : ''}`; this.mark.style.opacity = '1'; }
    if (!this.accessibility.numbers) return;
    const amount = Math.round(r.damage), mine = r.target === p || steed;
    if (r.outcome === 'parry') { this.number(r.target, amount ? `${HUD_TEXT.parry} ${amount}` : HUD_TEXT.parry, C.parry, r.parryStrength > 0.6 ? 'big' : '', 0.9); return; }
    if (r.outcome === 'block') { this.number(r.target, amount ? `${HUD_TEXT.block} ${amount}` : HUD_TEXT.block, C.block, 'small'); return; }
    if (r.attacker === p && r.spec.kind === 'ranged' && p.gun && !mine && r.stealth === 'none') {
      const old = this.sums.get(r.target), going = old && old.n.age < 0.4 && old.n.el.textContent === old.label ? old : null, total = (going?.total ?? 0) + r.damage, head = (going?.head ?? false) || Boolean(r.head), n = going?.n ?? this.numbers[this.nextNumber]!, label = head ? `${HUD_TEXT.head} ${Math.round(total)}` : `${Math.round(total)}`;
      if (going) { n.age = Math.min(n.age, 0.12); n.el.textContent = label; n.el.className = `gvh-at gvh-hit ${head || total >= 25 ? 'big' : ''}`; n.el.style.setProperty('--c', css(head ? C.parry : 0xffffff)); } else this.number(r.target, label, head ? C.parry : 0xffffff, head || total >= 25 ? 'big' : '');
      this.sums.set(r.target, { n, total, head, label }); return;
    }
    if (amount < 1) return;
    // what companions do is there, but does not shout
    if (r.attacker !== p && r.target.team !== p.team) { this.number(r.target, `${amount}`, C.ally, 'small', 0.5); return; }
    const label = r.stealth === 'unseen' ? `${HUD_TEXT.unseen} ${amount}` : r.counter ? `${HUD_TEXT.counter} ${amount}` : `${amount}`;
    this.number(r.target, label, mine ? C.hurt : r.stealth !== 'none' ? C.stealth : r.counter ? C.counterTrail : r.spec.damage === 0 ? 0xe8a0ff : 0xffffff, r.stealth === 'unseen' || r.counter || r.spec.damage >= 1.8 ? 'big' : r.spec.damage === 0 ? 'small' : '');
  }
  private number(c: Combatant, label: string, color: number, size: string, life = 0.8): void {
    const n = this.numbers[this.nextNumber]!; this.nextNumber = (this.nextNumber + 1) % this.numbers.length; const side = this.nextNumber % 2 ? 1 : -1;
    n.x = c.position.x; n.y = c.position.y + c.height * 0.8; n.z = c.position.z; n.dx = side * (24 + (this.nextNumber % 5) * 9); n.age = 0; n.life = life; n.el.textContent = label; n.el.className = `gvh-at gvh-hit ${size}`; n.el.style.setProperty('--c', css(color));
  }
}
const NONE: ActiveEffect[] = [];
/** What companions cannot do and sort out by themselves: not worth a message. */
const OWN_BUSINESS: ReadonlySet<string> = new Set(['cover', 'ammo', 'grenade', 'smoke', 'bandage', 'healthy', 'mount', 'hold']);
/** One small bar for both things: how full a held attack is, or how long it still cannot attack after being parried. */
function showCharge(el: HTMLElement, c: Combatant): boolean {
  const help = c.helping ?? c.tending, held = c.attack?.charge, level = help ? help.time / (c.helping ? RULES.reviveTime : AID_RULES.bandage) : held && held.time > 0.1 ? c.chargeLevel : null, off = level === null && c.alive && c.offBalance > 0, on = level !== null || off;
  if (el.hidden === on) el.hidden = !on; if (!on) return false;
  const kind = help ? 'help' : off ? 'off' : level! >= 1 ? 'full' : ''; if (el.dataset['kind'] !== kind) el.dataset['kind'] = kind;
  (el.firstChild as HTMLElement).style.setProperty('--v', (off ? c.offBalance / c.offBalanceTotal : level!).toFixed(3)); return true;
}
const text = (el: HTMLElement, value: string): void => { if (el.textContent !== value) el.textContent = value; };
const opacity = (el: HTMLElement, v: number): void => { const s = v.toFixed(2); if (el.style.opacity !== s) el.style.opacity = s; };

/** Bar with an optional light strip that shows what was just lost. */
class Bar {
  private readonly root: HTMLElement; private readonly fill: HTMLElement; private readonly late: HTMLElement | null; private value = -1; private slow = 1; private wait = 0; private shown = -1; private warned = false;
  constructor(hud: CombatHud, parent: HTMLElement, color: number, extra: string, late = false, label = '') {
    const doc = parent.ownerDocument; this.root = hud.el(`gvh-bar ${extra}`, parent); this.root.style.setProperty('--c', css(color)); if (label) this.root.setAttribute('aria-label', label);
    this.late = late ? doc.createElement('i') : null; if (this.late) { this.late.className = 'late'; this.root.append(this.late); } this.fill = doc.createElement('i'); this.root.append(this.fill);
  }
  private parts = 0; private top: HTMLElement | null = null; private reach = -1;
  /** Health in blocks: divisions, and faintly how far it recovers by itself. */
  blocks(count: number, reach: number): void {
    if (count !== this.parts) { this.parts = count; this.root.classList.toggle('blocks', count > 0); this.root.style.setProperty('--n', `${count || 1}`); if (count && !this.top) { this.top = this.root.ownerDocument.createElement('i'); this.top.className = 'top'; this.root.prepend(this.top); } }
    if (this.top && Math.abs(reach - this.reach) > 0.002) { this.reach = reach; this.top.style.setProperty('--v', (count ? reach : 0).toFixed(3)); }
  }
  set(value: number, dt: number): void {
    const v = Math.min(1, Math.max(0, value || 0)); if (Math.abs(v - this.value) > 0.002 || (v === 0 && this.value !== 0)) { if (v < this.value) this.wait = 0.45; this.value = v; this.fill.style.setProperty('--v', v.toFixed(3)); }
    if (!this.late) return; if ((this.wait -= dt) <= 0) this.slow += (v - this.slow) * Math.min(1, dt * 7); this.slow = Math.max(this.slow, v); if (Math.abs(this.slow - this.shown) > 0.003) { this.shown = this.slow; this.late.style.setProperty('--v', this.slow.toFixed(3)); }
  }
  low(on: boolean): void { if (on === this.warned) return; this.warned = on; this.root.classList.toggle('low', on); }
}
/** Symbols of effects. Two different threads as debuffs: resonance ready. */
class Marks {
  private readonly root: HTMLElement; private key = '';
  constructor(private readonly hud: CombatHud, parent: HTMLElement, className: string, private readonly limit: number) { this.root = hud.el(className, parent); }
  set(list: readonly ActiveEffect[], all = false): void {
    let key = ''; for (const e of list) if (all || e.definition.kind === 'debuff') key += `${e.definition.id},`; if (key === this.key) return; this.key = key; this.root.textContent = '';
    // threads first: they are what resonates
    const shown = list.filter((e) => all || e.definition.kind === 'debuff').sort((a, b) => Number(threadOf(b.definition.tags) !== null) - Number(threadOf(a.definition.tags) !== null)).slice(0, this.limit), threads = new Set<string>();
    for (const e of shown) { const t = threadOf(e.definition.tags), m = this.hud.el('gvh-mark', this.root); if (t && e.definition.kind === 'debuff') threads.add(t); m.style.setProperty('--c', css(t ? THREADS[t]!.color : statusOf(e.definition.tags, e.definition.kind).color)); m.title = e.definition.name; m.append(this.hud.glyph(t ? THREADS[t]!.glyph : e.definition.kind === 'buff' ? ['..#..', '.###.', '#####', '..#..', '..#..'] : ['..#..', '..#..', '#####', '.###.', '..#..'])); }
    this.root.classList.toggle('ready', !all && threads.size > 1);
  }
}
