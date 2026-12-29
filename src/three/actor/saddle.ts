/** What a mount wears: blanket, saddle, girth and stirrups, in boxes of the size of its body. */
import { BoxGeometry, Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';

/** Metres before the scale of the body, from the middle of its back: x, y, z, width, height, length, colour. */
const PARTS: readonly (readonly [x: number, y: number, z: number, w: number, h: number, l: number, color: number])[] = [
  [0, -0.045, -0.05, 0.335, 0.125, 0.35, 0x8a2a2c], [0, -0.1, -0.05, 0.345, 0.025, 0.36, 0xc9a227],
  [0, 0.03, -0.05, 0.21, 0.035, 0.275, 0x5a3420], [0, 0.06, 0.075, 0.09, 0.06, 0.035, 0x3f2416], [0, 0.065, -0.175, 0.2, 0.07, 0.035, 0x3f2416],
  [0, -0.14, 0.02, 0.325, 0.25, 0.04, 0x3a2318], [0.18, -0.12, 0, 0.018, 0.2, 0.03, 0x3a2318], [-0.18, -0.12, 0, 0.018, 0.2, 0.03, 0x3a2318], [0.18, -0.225, 0, 0.06, 0.02, 0.07, 0x9aa0a8], [-0.18, -0.225, 0, 0.06, 0.02, 0.07, 0x9aa0a8],
];
/** `top`: height of the back in the frame of `body`; `along`: how far ahead of its middle; `wide`: for thicker bodies. Returns the function that frees it. */
export function addSaddle(body: Object3D, top: number, along = 0, wide = 1): () => void {
  const made: Mesh<BoxGeometry, MeshStandardMaterial>[] = [];
  for (const [x, y, z, w, h, l, color] of PARTS) {
    const m = new Mesh(new BoxGeometry(w * wide, h, l), new MeshStandardMaterial({ color: new Color(color), roughness: 0.9 })); m.position.set(x * wide, top + y, z + along); m.castShadow = m.receiveShadow = true; body.add(m); made.push(m);
  }
  return () => { for (const m of made) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } };
}
