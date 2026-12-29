/** Inspection page for bodies and motions. From the console: `lab.sheet({ weapon: 'sword1H', motion: 'slashRight', view: 'front' })`. */
import { DEFAULT_CONFIG, RACES } from 'guigo-voxel-character-creator';
import { BIRD_PRESETS, DRAGON_PRESETS, OCTOPUS_PRESETS, QUADRUPED_PRESETS, SERPENT_PRESETS } from 'guigo-voxel-creature-creator';
import { AmbientLight, BufferGeometry, Color, DirectionalLight, GridHelper, Group, HemisphereLight, Line, LineBasicMaterial, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CombatWorld, FIREARMS, flatArena, MOTIONS, STEP, type BodySpec, type Combatant, type WeaponDefinition } from '../../src/index.js';
import { createActor } from '../../src/three/actor/index.js';
import type { Actor } from '../../src/three/contracts.js';

const PEOPLE: Record<string, Record<string, unknown>> = Object.fromEntries([['hero', { ...DEFAULT_CONFIG }], ['knight', { ...DEFAULT_CONFIG, outfit: 'knight', bottom: 'pants', breasts: false, hair: 'short', accessories: ['cape'] }], ...Object.entries(RACES as Record<string, { config: object }>).map(([k, r]) => [k, { ...DEFAULT_CONFIG, ...r.config }])]);
const CREATURES: Record<string, Record<string, object>> = { quadruped: QUADRUPED_PRESETS, dragon: DRAGON_PRESETS, bird: BIRD_PRESETS, serpent: SERPENT_PRESETS, octopus: OCTOPUS_PRESETS };
const LEFT = new Set(['bow', 'shield']), WEAPONS = ['', 'sword1H', 'dagger', 'spear', 'sword2H', 'axe2H', 'bow', 'crossbow', 'staff', 'wand', 'shield', ...FIREARMS.map((w) => w.id)];
export const STATES = ['idle', 'walk', 'run', 'sprint', 'strafe', 'backwards', 'crouch', 'guard', 'guardWalk', 'jump', 'dodgeF', 'dodgeB', 'dodgeL', 'dodgeR', 'flinch', 'staggerF', 'staggerL', 'knockdown', 'launch', 'broken', 'cast', 'castSelf', 'death', 'aim', 'aimUp', 'aimDown', 'fire', 'reload', 'lie', 'prone', 'crawl', 'proneFire', 'proneReload', 'rise', 'proneDeath'] as const;
interface Options { body?: string; weapon?: string; offhand?: string; motion?: string; state?: (typeof STATES)[number]; view?: 'front' | 'side' | 'back' | 'top' | 'three'; frames?: number; from?: number; to?: number; windup?: number; active?: number; recovery?: number; columns?: number; size?: number; trail?: boolean }

const held = (id: string | undefined, left = false): WeaponDefinition | null => FIREARMS.find((w) => w.id === id) ?? (id ? ({ id, name: id, model: id, hands: LEFT.has(id) ? 'left' : id === 'sword2H' || id === 'axe2H' || id === 'crossbow' ? 'two' : 'one', stats: {}, block: 0.5, ...(id === 'shield' ? { shield: true } : {}), ...(id === 'bow' || id === 'crossbow' ? { ranged: true } : {}), moves: { light: [], heavy: [], airLight: '', airHeavy: '', sneak: '', dash: '', finisher: '' } } satisfies WeaponDefinition) : left ? null : null);
function bodyOf(name: string): BodySpec { const [type, preset] = name.split(':'); if (type && CREATURES[type]) return { kind: 'creature', type, config: { ...(preset ? CREATURES[type][preset] : Object.values(CREATURES[type])[0]) } as Record<string, unknown>, scale: 1.2 }; return { kind: 'character', config: PEOPLE[name] ?? PEOPLE['hero']! }; }

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(renderer.domElement);
const scene = new Scene(); scene.background = new Color(0x2a303c); scene.add(new AmbientLight(0xffffff, 0.7), new HemisphereLight(0xffffff, 0x404858, 1.2)); const sun = new DirectionalLight(0xffffff, 2.2); sun.position.set(2, 4, 3); scene.add(sun); const grid = new GridHelper(12, 24, 0x8894aa, 0x444c5c); scene.add(grid);
const stage = new Group(); scene.add(stage); const camera = new OrthographicCamera(-1.25, 1.25, 1.9, -0.6, 0.01, 60);

interface Take { actor: Actor; world: CombatWorld; c: Combatant; at(t: number, dt: number): void; end: number; start: number }
function take(o: Options): Take {
  const world = new CombatWorld({ arena: flatArena() }), body = bodyOf(o.body ?? 'hero'), creature = body.kind === 'creature';
  const c = world.spawn({ team: 'a', height: 1.6, weapon: held(o.weapon), offhand: held(o.offhand, true), brain: null, spells: ['x'] });
  if (creature) (c as { flying: number }).flying = o.body?.startsWith('bird') || o.body?.startsWith('dragon:wyvern') ? 0.8 : 0;
  const actor = createActor(c, body); stage.add(actor.group);
  if (o.motion) {
    const windup = o.windup ?? 0.4, active = o.active ?? 0.1, recovery = o.recovery ?? 0.45;
    c.state = 'attack'; c.attack = { definition: { id: 'x', name: 'x', motion: o.motion, windup, active, recovery, steps: [], stamina: 0 }, time: -windup, running: new Map(), started: new Set(), finished: new Set(), rushed: false, contacted: false, level: 1, power: 1 };
    if (/air|plunge/i.test(o.motion)) { c.position.y = 0.6; c.grounded = false; }
    return { actor, world, c, start: -windup, end: active + recovery, at(t) { if (t > active + recovery) { c.attack = null; c.state = 'free'; } else c.attack!.time = t; if (o.motion === 'plunge') { c.position.y = Math.max(0, -t * 1.8); c.grounded = t >= 0; } } };
  }
  const s = o.state ?? 'idle'; let begun = false; const speed: Record<string, [number, number]> = { walk: [0, 1.4], run: [0, 3.6], sprint: [0, 5.9], strafe: [1.9, 0], backwards: [0, -1.8], guardWalk: [1.4, 1] };
  return {
    actor, world, c, start: 0, end: { knockdown: 1.7, launch: 1.8, death: 1.4, broken: 2, reload: 2.4, proneReload: 2.4, lie: 0.7, rise: 0.6, crawl: 1.6, proneDeath: 0.8, idle: 2, cast: 0.9, castSelf: 0.9 }[s as string] ?? 0.8,
    at(t, dt) {
      const v = speed[s]; if (v) { c.velocity.x = v[0]; c.velocity.z = v[1]; c.sprinting = s === 'sprint'; c.guarding = s === 'guardWalk'; return; }
      if (s === 'crouch') { c.crouching = true; c.velocity.z = 1.2; return; } if (s === 'guard') { c.guarding = true; return; }
      if (/^(aim|fire|reload|lie|prone|crawl|rise)/.test(s)) {
        const low = /^(prone|crawl|rise)/.test(s), g = c.gun; if (!begun) { begun = true; if (low) { c.prone = true; c.intent.prone = true; } if (g && s.toLowerCase().includes('reload')) { g.ammo = 1; c.press({ type: 'reload' }); } }
        c.intent.guard = s.startsWith('aim') || s === 'fire'; c.intent.aimPitch = s === 'aimUp' ? 0.6 : s === 'aimDown' ? -0.6 : 0; c.intent.trigger = /fire$/i.test(s) && Math.floor(t * 8) % 2 === 0; c.intent.prone = s === 'lie' ? t > 0.03 : s === 'rise' ? t < 0.03 : low; c.intent.z = s === 'crawl' ? 1 : 0;
        if (s === 'proneDeath' && t > 0.05 && c.alive) world.kill(c, null); world.step(); c.position.x = c.position.z = 0; return;
      }
      if (s === 'jump') { if (!begun) { begun = true; c.press({ type: 'jump' }); } world.step(); return; }
      if (s.startsWith('dodge')) { if (!begun) { begun = true; const a = { F: 0, B: Math.PI, L: Math.PI / 2, R: -Math.PI / 2 }[s[5] as 'F']; c.intent.x = Math.sin(a); c.intent.z = Math.cos(a); c.press({ type: 'dodge' }); } world.step(); c.intent.x = c.intent.z = 0; if (c.state === 'free') c.yaw = 0; c.position.x = c.position.z = 0; return; }
      if (s.startsWith('cast')) { if (t < 0.3) { c.state = 'cast'; c.casting ??= { spell: 'x', slot: 0, self: s === 'castSelf' }; c.stateDuration = 0.3; c.stateTime = t; } else { c.casting = null; c.state = 'free'; } return; }
      if (!begun && s !== 'idle' && t > 0.03) { begun = true; const yaw = s === 'staggerL' ? Math.PI / 2 : Math.PI; if (s === 'death') { c.stunYaw = yaw; world.kill(c, null); } else if (s === 'broken') world.damageGuard(c, 999, null); else world.stagger(c, s === 'flinch' ? 'flinch' : s.startsWith('stagger') ? 'stagger' : (s as 'knockdown'), yaw, 0); }
      if (begun) world.step(); void dt; c.position.x = c.position.z = 0;
    },
  };
}
const VIEWS = { front: [0, 0.25, 1], side: [-1, 0.15, 0.02], back: [0, 0.35, -1], top: [0, 1, 0.01], three: [-0.75, 0.4, 0.8] } as const;
function look(view: Options['view'], y = 0): void { const v = VIEWS[view ?? 'three']; camera.position.set(v[0] * 20, v[1] * 20 + 0.65 + y, v[2] * 20); camera.lookAt(0, 0.65 + y, 0); }
let playing: { stop(): void } | null = null;
const clear = (): void => { playing?.stop(); playing = null; stage.clear(); };

function sheet(options: Options | Options[]): string {
  clear(); const rows = Array.isArray(options) ? options : [options], n = rows[0]!.frames ?? 10, columns = rows[0]!.columns ?? n, lines = Math.ceil(n / columns), w = Math.floor(innerWidth / columns), h = Math.floor(Math.min(rows[0]!.size ?? w * 1.1, innerHeight / (rows.length * lines)));
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.setScissorTest(true); renderer.setClearColor(0x12151c); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissor(0, 0, innerWidth, innerHeight); renderer.clear();
  const half = 0.98, aspect = w / h; camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half; camera.updateProjectionMatrix();
  rows.forEach((o, r) => {
    const t = take(o), from = o.from ?? t.start, to = o.to ?? t.end; let now = t.start - 0.2, k = 0; look(o.view); const path: Vector3[] = [], base = new Vector3(), tip = new Vector3();
    // half a second of rest before, so that what is seen starts from a real stance
    const run = t.c.attack, state = t.c.state; if (run) { t.c.attack = null; t.c.state = 'free'; } for (let i = 0; i < 30; i++) { if (/^(prone|crawl|rise)/.test(o.state ?? '')) t.c.prone = true; t.actor.update(STEP); } if (run) { t.c.attack = run; t.c.state = state; } now = t.start;
    const line = new Line(new BufferGeometry(), new LineBasicMaterial({ color: 0xffd060, depthTest: false })); if (o.trail !== false) stage.add(line);
    while (k < n && now < to + 0.5) {
      const due = from + ((to - from) * k) / (n - 1); t.at(now, STEP); t.actor.update(STEP);
      if (t.actor.strikeSegment(base, tip)) path.push(tip.clone());
      if (now >= due - STEP / 2) {
        line.geometry.dispose(); line.geometry = new BufferGeometry().setFromPoints(path.slice(-12)); const x = (k % columns) * w, y = innerHeight - (r * lines + Math.floor(k / columns) + 1) * h;
        renderer.setViewport(x, y, w - 1, h - 1); renderer.setScissor(x, y, w - 1, h - 1); renderer.render(scene, camera); k++;
      }
      now += STEP;
    }
    stage.clear(); t.actor.dispose();
  });
  return `${rows.length} x ${n}`;
}
function play(o: Options): void {
  clear(); renderer.setScissorTest(false); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight); renderer.setViewport(0, 0, innerWidth, innerHeight); const a = innerWidth / innerHeight; camera.left = -1.5 * a; camera.right = 1.5 * a; camera.top = 1.5; camera.bottom = -1.5; camera.updateProjectionMatrix(); look(o.view);
  let on = true, t = take(o), now = t.start, last = performance.now(); playing = { stop: () => { on = false; t.actor.dispose(); } };
  const frame = (at: number): void => { if (!on) return; requestAnimationFrame(frame); const dt = Math.min(0.05, (at - last) / 1000) * Number(slow.value); last = at; now += dt; if (now > t.end + 0.5) { if (o.motion) { t.actor.dispose(); t = take(o); now = t.start; } else if (!['walk', 'run', 'sprint', 'strafe', 'backwards', 'crouch', 'guard', 'guardWalk', 'idle'].includes(o.state ?? 'idle')) { t.actor.dispose(); t = take(o); now = 0; } } t.at(now, dt); t.actor.update(dt); renderer.render(scene, camera); };
  requestAnimationFrame(frame);
}
/** Milliseconds per frame of `n` bodies attacking and running. */
function benchmark(n = 12): string { clear(); const all = Array.from({ length: n }, (_, i) => take(i % 3 === 0 ? { state: 'run', weapon: 'sword1H', offhand: 'shield' } : i % 3 === 1 ? { body: 'quadruped:wolf', state: 'run' } : { motion: 'slashRight', weapon: 'axe2H' })); const start = performance.now(); for (let f = 0; f < 300; f++) for (const t of all) { if (t.c.attack) t.c.attack.time = ((f / 60) % 0.9) - 0.4; else t.at(f / 60, STEP); t.actor.update(STEP); } const ms = (performance.now() - start) / 300; for (const t of all) t.actor.dispose(); return `${ms.toFixed(2)} ms`; }

const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:8px;top:8px;display:flex;gap:6px;flex-wrap:wrap;font:13px system-ui;color:#fff'; document.body.append(bar);
const select = (label: string, values: readonly string[]): HTMLSelectElement => { const s = document.createElement('select'); s.ariaLabel = label; for (const v of values) s.add(new Option(v || `(${label})`, v)); s.onchange = () => play(chosen()); bar.append(s); return s; };
const body = select('body', [...Object.keys(PEOPLE), ...Object.entries(CREATURES).flatMap(([t, p]) => Object.keys(p).map((k) => `${t}:${k}`))]), weapon = select('weapon', WEAPONS), offhand = select('offhand', ['', 'shield', 'dagger']), state = select('state', STATES), motion = select('motion', ['', ...MOTIONS]), view = select('view', ['three', 'front', 'side', 'back', 'top']), slow = select('speed', ['1', '0.5', '0.25', '0.1']);
const chosen = (): Options => ({ body: body.value, weapon: weapon.value, offhand: offhand.value, state: state.value as 'idle', ...(motion.value ? { motion: motion.value } : {}), view: view.value as 'front' });
const button = document.createElement('button'); button.textContent = 'Contact sheet'; button.onclick = () => sheet(chosen()); bar.append(button);
const many = (weapon: string, motions: readonly string[], view: Options['view'] = 'three', extra: Options = {}): string => sheet(motions.map((motion) => ({ weapon, motion, view, frames: 9, from: -0.24, to: 0.3, ...extra })));
const states = (names: readonly string[], extra: Options = {}): string => sheet(names.map((state) => ({ state: state as 'idle', frames: 9, ...extra })));
Object.assign(window, { lab: { sheet, many, states, play, benchmark, bar: (on: boolean) => { bar.style.display = on ? 'flex' : 'none'; } } }); play(chosen());
