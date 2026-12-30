import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { puppetDepthMaterial, puppetMaterial, skipDetailShadows } from './materials.js';
import { SHADOW_ONLY } from './visibility.js';

// A character put together from lots of little parts, drawn all at once instead of part by part. Its
// parts are joined up into one shape, and each corner knows which joint moves it and which paint it
// wears, so it still moves, blinks and changes colour just as its parts did.

// How much further out than where its parts start a character might reach as it moves.
const ROOM = 1.2;
// The parts joined up, by what they are and which of them share a paint, for characters alike.
const shapes = new Map();

const isClear = (mesh) => mesh.material.transparent;

// Join up `parts`, each [mesh, joint, paint], putting those that cast a shadow first.
function join(parts, joints) {
  const inverse = joints.map((joint) => joint.matrixWorld.clone().invert());
  const shape = ([mesh, joint, paint]) => {
    const g = mesh.geometry.clone();
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse[joint], mesh.matrixWorld));
    const { index, attributes: { position, color } } = g;
    // A line round something is seen from the inside.
    if (mesh.material.side === THREE.BackSide) index.array.reverse();
    const part = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) part.set([joint, paint, mesh.material.vertexColors ? color.getX(i) : 1], i * 3);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    return g.setAttribute('part', new THREE.BufferAttribute(part, 3));
  };
  const casters = parts.filter(([mesh]) => mesh.castShadow).map(shape);
  const geometry = mergeGeometries([...casters, ...parts.filter(([mesh]) => !mesh.castShadow).map(shape)]);
  geometry.userData.shadowCorners = casters.reduce((sum, g) => sum + g.index.count, 0);
  return geometry;
}

// Draw everything in `object` so far at once. Only `joints`, some of the things in it, move, turn,
// grow or hide from here on, each carrying along whatever's in it, and the parts can change their
// colours but not whether they're see-through. Characters built the same way, of a `kind`, share
// one shape.
//
// Returns `cull(view)`, which gets it ready to draw if the `view` sees it, or its shadow, and hides
// it otherwise, and `follow(joint)`, a group to put more things in that goes wherever the joint does.
export function createPuppet(object, joints, kind) {
  // Its parts live on out of sight, where only the joints are left to work out.
  const rig = new THREE.Group().add(...object.children);
  rig.updateMatrixWorld(true);
  const all = [rig, ...joints];
  const meshes = [];
  rig.traverse((part) => part.isMesh && meshes.push(part));
  const jointOf = (part) => (all.includes(part) ? all.indexOf(part) : jointOf(part.parent));
  const paints = [...new Set(meshes.map((mesh) => mesh.material))];
  const parts = meshes.map((mesh) => [mesh, jointOf(mesh), paints.indexOf(mesh.material)]);
  // A part of each paint, to tell its colour by.
  const samples = paints.map((paint) => meshes.find((mesh) => mesh.material === paint));

  const key = `${kind}:${parts.map(([, , paint]) => paint)}`;
  if (!shapes.has(key)) {
    const layers = [parts.filter(([mesh]) => !isClear(mesh)), parts.filter(([mesh]) => isClear(mesh))];
    shapes.set(key, layers.filter((layer) => layer.length).map((layer) => join(layer, all)));
  }
  // Each joint takes three rows of a matrix, and each paint its colour and how it glows.
  const pose = { value: all.flatMap(() => [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]) };
  const colors = { value: paints.flatMap(() => [new THREE.Vector4(), new THREE.Vector4()]) };
  const corner = new THREE.Vector3();
  const bounds = new THREE.Sphere();
  const drawn = shapes.get(key).map((geometry, i) => {
    const mesh = new THREE.Mesh(geometry, puppetMaterial(pose, colors, i > 0));
    mesh.frustumCulled = false;
    if (!i) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = puppetDepthMaterial(pose);
      skipDetailShadows(mesh);
    }
    // Where a corner is now, for finding what a tap hits.
    const { position, part } = geometry.attributes;
    mesh.getVertexPosition = (n, out) => out.fromBufferAttribute(position, n).applyMatrix4(all[part.getX(n)].matrixWorld);
    return mesh;
  });
  for (const { geometry } of drawn) {
    if (geometry.boundingSphere) continue;
    const { position } = geometry.attributes;
    const box = new THREE.Box3();
    for (let n = 0; n < position.count; n++) box.expandByPoint(drawn.find((mesh) => mesh.geometry === geometry).getVertexPosition(n, corner));
    box.getBoundingSphere(geometry.boundingSphere = new THREE.Sphere()).radius += ROOM;
  }

  // The parts themselves are done with, but for the joints and the samples' colours.
  for (const mesh of meshes.reverse()) {
    mesh.geometry = null;
    if (!all.includes(mesh) && !mesh.children.length) mesh.removeFromParent();
  }
  object.add(...drawn);
  const followers = [];
  let drawnBefore = false;

  return {
    follow(joint) {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      object.add(group);
      followers.push([group, joint]);
      return group;
    },
    cull(view) {
      object.updateWorldMatrix(true, false);
      bounds.copy(drawn[0].geometry.boundingSphere).applyMatrix4(object.matrixWorld);
      // The first time, it's drawn wherever it is, so nothing's left to get ready once play starts.
      const seen = !drawnBefore || view.sees(bounds);
      drawnBefore = true;
      const shown = seen || view.casts(bounds);
      for (const mesh of [...drawn, ...followers.map(([group]) => group)]) mesh.visible = shown;
      for (const mesh of drawn) mesh.layers.set(seen ? 0 : SHADOW_ONLY);
      if (!shown) return;
      rig.updateMatrixWorld();
      all.forEach((joint, i) => {
        // Whatever's hidden shrinks away to nothing.
        const e = joint.matrixWorld.elements;
        const size = joint.visible ? 1 : 0;
        for (let row = 0; row < 3; row++) pose.value[i * 3 + row].set(e[row], e[row + 4], e[row + 8], e[row + 12]).multiplyScalar(size);
      });
      samples.forEach(({ material }, i) => {
        const { color, emissive, opacity } = material;
        const [paint, glow] = [colors.value[i * 2], colors.value[i * 2 + 1]];
        // Anything unlit shines in its own colour and nothing else.
        if (emissive) {
          paint.set(color.r, color.g, color.b, opacity);
          glow.set(emissive.r, emissive.g, emissive.b, 1);
        } else {
          paint.set(0, 0, 0, opacity);
          glow.set(color.r, color.g, color.b, 0);
        }
      });
      for (const [group, joint] of followers) {
        group.matrix.copy(joint.matrixWorld);
        group.matrixWorldNeedsUpdate = true;
      }
    },
  };
}
