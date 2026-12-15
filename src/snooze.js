import * as THREE from 'three';

// A soft "z" to float up from a sleeper.
function snoozeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  g.font = '900 52px ui-rounded, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#5a4fc8';
  g.strokeText('z', 32, 34);
  g.fillStyle = '#ffffff';
  g.fillText('z', 32, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let snooze;

// Soft "z"s that float up and away from `at` on a sleeper, `size` big, swaying in their own way
// (`sway`). Returns a function that floats them along at `t`, shown only while it's `sleeping`.
export function addSnooze(parent, at, { size = 1, sway = 0 } = {}) {
  snooze ??= new THREE.SpriteMaterial({ map: snoozeTexture(), transparent: true, depthWrite: false });
  const zs = [0, 1, 2].map((k) => {
    const z = new THREE.Sprite(snooze.clone());
    z.userData.phase = k / 3;
    parent.add(z);
    return z;
  });
  return (t, sleeping) => {
    for (const z of zs) {
      z.visible = sleeping;
      if (!sleeping) continue;
      const k = (t * 0.35 + z.userData.phase) % 1;
      z.position.set(at[0] + (0.5 + Math.sin(k * 6 + sway) * 0.3 + k * 0.6) * size, at[1] + k * 1.8 * size, at[2]);
      z.scale.setScalar((0.35 + k * 0.45) * size);
      z.material.opacity = Math.sin(k * Math.PI);
    }
  };
}
