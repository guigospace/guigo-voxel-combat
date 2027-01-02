import type { Object3D, Vector3 } from 'three';
import type { Combatant } from '../core/index.js';
import type { Eye } from './camera/follow-camera.js';

/** The visible body of a combatant. The animation module creates it; camera, effects and interface only use this. */
export interface Actor {
  readonly combatant: Combatant;
  /** Already placed and turned by `update`. */
  readonly group: Object3D;
  /** Follows the combatant. Once per frame, with the real time since the last one. */
  update(seconds: number): void;
  /** Ends of the blade (or fangs, claws, tail) in world coordinates, for trails. False when it has nothing to show. */
  strikeSegment(base: Vector3, tip: Vector3): boolean;
  /** Where projectiles and spells come out, in world coordinates. */
  muzzle(out: Vector3): Vector3;
  /** World position of the left hand, where a grenade is held. */
  offHand?(out: Vector3): Vector3;
  /** Tints the body for a moment. */
  flash(color: number, seconds: number): void;
  /** A line of this colour around the body; null takes it away. */
  outline?(color: number | null): void;
  /** 1 is solid; lower is see-through (hidden allies, dissolving corpses). */
  setOpacity(value: number): void;
  /** First person: `actor.look(follow.eye, seconds)`, every frame after the camera. Draws the arms instead of the body, that keeps its shadow; null goes back to the body. */
  look?(eye: Eye | null, seconds: number): void;
  dispose(): void;
}
export type ActorLookup = (combatant: Combatant) => Actor | undefined;
