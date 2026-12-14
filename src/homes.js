import * as THREE from 'three';
import { toonGradient } from './materials.js';
import { Kit, bellGeometry, bellRadiusAt, layerMaterial } from './props.js';
import { arcBetween, flatten } from './sphere.js';

// Bell homes you can walk into. Walk into a door and you're in a cosy room, far roomier than the
// house looks, with a bouncy bed. Walk back out through the door to leave.

const ROOM_RADIUS = 8;
const ROOM_HEIGHT = 11;
// How far from the middle of the room the bell can walk before it meets the wall.
const WALK_RADIUS = 6.3;
const DOOR_HALF_WIDTH = 1.1;
// The bell gets in when it walks into a house within this angle of its door.
const DOOR_FACING = Math.cos(0.6);
// Where the bell stands once it's in, a few steps from the door and facing into the room.
export const DOORSTEP = new THREE.Vector3(0, 0, WALK_RADIUS - 3.5);

// Things to climb on. The bed is bouncy.
const BED = { x: -4.2, z: -1.5, halfX: 1.2, halfZ: 1.7, top: 0.9, bouncy: true };
const TABLE = { x: 3.6, z: -2.4, halfX: 0.9, halfZ: 0.9, top: 0.6 };
const FURNITURE = [BED, TABLE];

const ROOM = { floor: 0xf3c99b, rug: 0xffb3d9, sheets: 0xffffff, blanket: 0x9fe3ff, wood: 0xc98f6b, light: 0xfff0c8, window: 0xbfe8ff, door: 0xfff6d8 };

const out = new THREE.Vector3();

// The home whose door the bell, at `dir` and walking along `heading`, has walked into: it's up
// against the house (within `reach` of its wall), in front of the door, and heading in.
export function doorAhead(homes, dir, heading, reach) {
  return homes.find((home) => {
    if (arcBetween(dir, home.dir) > home.r + reach) return false;
    flatten(out.subVectors(dir, home.dir), home.dir).normalize();
    return out.dot(home.door) > DOOR_FACING && heading.dot(out) < -0.3;
  }) ?? null;
}

// Keep the bell's spot in the room (x, z) off the walls. Returns true once it walks out the door.
export function stayInRoom(spot) {
  const distance = Math.hypot(spot.x, spot.z);
  if (distance <= WALK_RADIUS) return false;
  if (spot.z > 0 && Math.abs(spot.x) < DOOR_HALF_WIDTH) return true;
  spot.x *= WALK_RADIUS / distance;
  spot.z *= WALK_RADIUS / distance;
  return false;
}

// The furniture under a spot in the room, if any.
export const furnitureAt = (spot) =>
  FURNITURE.find((thing) => Math.abs(spot.x - thing.x) < thing.halfX && Math.abs(spot.z - thing.z) < thing.halfZ) ?? null;

const wallRadius = (height) => ROOM_RADIUS * bellRadiusAt(height / ROOM_HEIGHT);

// Whether a point is out past the room's curved walls, its floor or its lamp, where a camera
// can't go.
export const outsideRoom = (point) =>
  point.y < 0.4 || point.y > ROOM_HEIGHT * 0.6 || Math.hypot(point.x, point.z) > wallRadius(point.y) - 0.5;

function furnish(colors) {
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const cylinder = (top, bottom, height, segments = 20) => new THREE.CylinderGeometry(top, bottom, height, segments);
  const kit = new Kit();
  kit.add('base', new THREE.CircleGeometry(ROOM_RADIUS, 48), colors.floor, { rot: [-Math.PI / 2, 0, 0] });
  kit.add('base', new THREE.CircleGeometry(3, 40), colors.rug, { at: [0, 0.02, 0.5], rot: [-Math.PI / 2, 0, 0] });

  const { x, z, halfX, halfZ } = BED;
  kit.add('base', box(halfX * 2 + 0.2, 0.55, halfZ * 2 + 0.2), colors.wood, { at: [x, 0.28, z] });
  kit.add('base', box(halfX * 2, 0.35, halfZ * 2), colors.sheets, { at: [x, 0.72, z] });
  kit.add('base', box(halfX * 2 + 0.04, 0.38, halfZ * 1.2), colors.blanket, { at: [x, 0.74, z + halfZ * 0.4] });
  kit.add('base', new THREE.CapsuleGeometry(0.3, 1.2, 4, 12), colors.sheets, { at: [x, 1.0, z - halfZ + 0.45], rot: [0, 0, Math.PI / 2] });
  kit.add('base', box(halfX * 2 + 0.2, 1.5, 0.2), colors.wood, { at: [x, 0.75, z - halfZ - 0.1] });

  kit.add('base', cylinder(TABLE.halfX, TABLE.halfX, 0.12), colors.wood, { at: [TABLE.x, TABLE.top - 0.06, TABLE.z] });
  kit.add('base', cylinder(0.15, 0.22, TABLE.top - 0.12, 8), colors.wood, { at: [TABLE.x, (TABLE.top - 0.12) / 2, TABLE.z] });
  kit.add('base', bellGeometry(0.25, 0.4, 16), 0xffcf3d, { at: [TABLE.x, TABLE.top, TABLE.z] });

  // The way out glows with the world outside.
  kit.add('glow', new THREE.CapsuleGeometry(1, 1.4, 6, 16), colors.door, { at: [0, 1.5, wallRadius(1.5) - 0.05], scale: [1, 1, 0.1] });
  for (const a of [1.1, -1.1, 2.3, -2.3]) {
    const r = wallRadius(4) - 0.05;
    kit.add('glow', cylinder(0.8, 0.8, 0.1, 24), colors.window, { at: [Math.sin(a) * r, 4, Math.cos(a) * r], rot: [Math.PI / 2, a, 0], order: 'YXZ' });
  }
  // A lamp hangs from the crown like a bell's clapper.
  kit.add('base', cylinder(0.04, 0.04, 3.6, 6), 0x5a4a3a, { at: [0, ROOM_HEIGHT - 1.9, 0] });
  kit.add('glow', new THREE.SphereGeometry(0.6, 16, 12), colors.light, { at: [0, ROOM_HEIGHT - 3.9, 0] });

  const room = new THREE.Group();
  for (const [layer, geometry] of Object.entries(kit.build())) room.add(new THREE.Mesh(geometry, layerMaterial(layer)));
  return room;
}

// The inside of a home, in its own scene.
export function createInterior() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const profile = Array.from({ length: 25 }, (_, i) => new THREE.Vector2(wallRadius((i / 24) * ROOM_HEIGHT), (i / 24) * ROOM_HEIGHT));
  const paint = new THREE.MeshToonMaterial({ side: THREE.BackSide, gradientMap: toonGradient() });
  scene.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 48), paint), furnish(ROOM));
  const lamp = new THREE.PointLight(ROOM.light, 60, 0, 2);
  lamp.position.set(0, ROOM_HEIGHT - 4.2, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, ROOM.floor, 1.4), lamp);

  return {
    scene,
    // Paint the walls the house's own `color`.
    paint(color) {
      paint.color.setHex(color);
    },
  };
}
