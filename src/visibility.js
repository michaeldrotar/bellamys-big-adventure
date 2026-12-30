import * as THREE from 'three';
import { SEE } from './materials.js';
import { PLANET_RADIUS } from './sphere.js';

export const SHADOW_ONLY = 1;

export function extentFromOrigin(meshes) {
  return meshes.reduce((largest, { geometry }) => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere;
    return Math.max(largest, center.length() + radius);
  }, 0);
}

export function setCopy(meshes, i, pose, color) {
  for (const mesh of meshes) {
    mesh.setMatrixAt(i, pose);
    if (mesh.instanceColor) mesh.setColorAt(i, color);
  }
}

// Visible copies go first in the buffer, followed by copies that only cast a shadow.
export function prepareCopyShadows(meshes) {
  for (const mesh of meshes) {
    if (!mesh.castShadow) continue;
    mesh.onBeforeShadow = () => (mesh.count = mesh.userData.shadowCount);
    mesh.onAfterShadow = () => (mesh.count = mesh.userData.visibleCount);
  }
}

export function showCopies(meshes, visible, total) {
  for (const mesh of meshes) {
    const shadow = mesh.castShadow ? total : visible;
    mesh.visible = shadow > 0;
    mesh.layers.set(visible ? 0 : SHADOW_ONLY);
    mesh.count = mesh.userData.visibleCount = visible;
    mesh.userData.shadowCount = shadow;
    if (!mesh.visible) continue;
    for (const buffer of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!buffer) continue;
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, total * buffer.itemSize);
      buffer.needsUpdate = true;
    }
  }
}

// This sphere sits below the lowest terrain, including the bottoms of ponds.
const planet = new THREE.Sphere(new THREE.Vector3(), PLANET_RADIUS - 6);

export function createVisibility(occluders) {
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const opening = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  const blockers = [planet, ...occluders].map((sphere) => ({ sphere, axis: new THREE.Vector3() }));
  const active = [];
  let shadows;

  return {
    update(camera, light) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      eye.copy(camera.position);
      if (light) {
        light.updateMatrixWorld();
        light.target.updateMatrixWorld();
        light.shadow.updateMatrices(light);
      }
      shadows = light?.shadow.getFrustum();

      opening.subVectors(SEE.at.value, eye);
      const openingDistance = opening.length();
      opening.normalize();
      const clip = camera.near * Math.hypot(1, 1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
      active.length = 0;
      for (const blocker of blockers) {
        const { sphere } = blocker;
        if (!frustum.intersectsSphere(sphere)) continue;
        axis.subVectors(sphere.center, eye);
        const distance = axis.length();
        if (distance <= sphere.radius + clip) continue;
        if (sphere !== planet) {
          // Houses open a window in front of Bellamy. Use the solid part only when the
          // window cannot cut into our blocker.
          const along = axis.dot(opening);
          if (along - sphere.radius < openingDistance - SEE.gap &&
              axis.lengthSq() - along * along <= (sphere.radius + SEE.radius) ** 2) continue;
        }
        blocker.axis.copy(axis).divideScalar(distance);
        blocker.sin = sphere.radius / distance;
        blocker.cos = Math.sqrt(1 - blocker.sin ** 2);
        blocker.tangent = distance * blocker.cos;
        active.push(blocker);
      }
    },

    sees(bounds, motion = 0) {
      if (!frustum.intersectsSphere(bounds)) return false;
      const radius = bounds.radius + motion;
      toTarget.subVectors(bounds.center, eye);
      const distance = toTarget.length();
      if (distance <= radius) return true;
      toTarget.divideScalar(distance);
      const sin = radius / distance;
      const cos = Math.sqrt(1 - sin ** 2);
      for (const blocker of active) {
        // The whole target must lie behind the tangent to the blocker and inside its silhouette.
        if (distance - radius > blocker.tangent && sin < blocker.sin &&
            toTarget.dot(blocker.axis) > cos * blocker.cos + sin * blocker.sin) return false;
      }
      return true;
    },

    casts(bounds) {
      return shadows?.intersectsSphere(bounds) ?? false;
    },
  };
}
