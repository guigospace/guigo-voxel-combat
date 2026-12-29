/**
 * The view from above, ready to use.
 *
 *   const above = createCommandMode({ party, input, camera, scene, element: renderer.domElement, container, actors, yaw: () => follow.yaw, hud });
 *   input.onView = (action) => { if (action === 'command') above.toggle(); };
 *   // each frame
 *   input.update(dt); const time = dt * above.update(dt);   // instead of dt, for the world and the actors
 *   world.update(time); follow.update(dt, player); above.draw(dt);
 */
import { Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { CommandControls } from '../../input/command-controls.js';
import type { PlayerInput } from '../../input/player-input.js';
import { CommandView } from '../../party/command-view.js';
import type { Party } from '../../party/party.js';
import type { ActorLookup } from '../contracts.js';
import type { CombatHud } from '../hud/combat-hud.js';
import { CommandCamera, createCommandScreen } from './command-camera.js';
import { CommandHud } from './command-hud.js';
import { CommandMarks } from './command-marks.js';

export * from './command-camera.js';
export * from './command-hud.js';
export * from './command-marks.js';

export interface CommandModeOptions {
  party: Party; input: PlayerInput; camera: PerspectiveCamera; scene: Object3D;
  /** The canvas, and where the interface goes. */
  element: HTMLElement; container: HTMLElement;
  /** Foes that nobody of the group sees are not drawn. */
  actors?: ActorLookup;
  /** Where the camera of the game looks to: up is the same direction. */
  yaw?: () => number;
  /** Hidden meanwhile. */
  hud?: CombatHud; reducedMotion?: boolean;
}
export interface CommandMode { readonly view: CommandView; readonly controls: CommandControls; readonly open: boolean; toggle(): void; hide(): void; /** Real seconds in; the speed of time out. */ update(dt: number): number; /** After the camera of the game and the actors. */ draw(dt: number): void; dispose(): void }
const V = new Vector3();
export function createCommandMode(o: CommandModeOptions): CommandMode {
  const view = new CommandView(o.party), { camera, element, input } = o, { world } = o.party, screen = createCommandScreen(camera, view, element, world.arena, (x, y, queue) => hud.press(x, y, queue)), controls = new CommandControls(view, screen, input.bindings);
  const rig = new CommandCamera(camera, view, o.reducedMotion), marks = new CommandMarks(o.scene, view, o.reducedMotion);
  const hud = new CommandHud({ container: o.container, view, controls, bindings: input.bindings, project(x, y, z) { V.set(x, y, z).project(camera); return V.z > 1 ? null : { x: (V.x * 0.5 + 0.5) * screen.width, y: (-V.y * 0.5 + 0.5) * screen.height }; } });
  const hidden = new Set<Object3D>(); view.onChange = (open) => { input.commander = open ? controls : null; element.style.cursor = open ? 'none' : ''; };
  return {
    view, controls, get open() { return view.open; }, toggle() { view.toggle(o.yaw?.()); }, hide() { view.hide(); }, update: (dt) => view.update(dt),
    draw(dt) {
      rig.update(dt); marks.update(dt); if (o.hud) o.hud.hidden = view.open;
      for (const g of hidden) g.visible = true; hidden.clear();
      if (rig.part > 0 && o.actors) for (const c of world.combatants) { const g = o.actors(c)?.group; if (!g) continue; if (view.knows(c)) g.visible = true; else { g.visible = false; hidden.add(g); } }
      hud.update(dt);
    },
    dispose() { view.onChange = null; element.style.cursor = ''; input.commander = null; for (const g of hidden) g.visible = true; marks.dispose(); hud.dispose(); },
  };
}
