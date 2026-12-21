import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { castShadows, toon } from '../src/materials.js';
import { Kit, model, smiley } from '../src/props.js';

function smilingBox() {
  const kit = new Kit().add('base', new THREE.BoxGeometry(), 0xffffff);
  smiley(kit, { y: 0, depth: () => 0.5 });
  return kit.build();
}

describe('cast shadows', () => {
  it('casts the body and draws the whole face in the visible pass', () => {
    const [mesh] = model(smilingBox()).children;
    expect(mesh.geometry.attributes.position.count).toBeGreaterThan(36);
    mesh.onBeforeShadow();
    expect(mesh.geometry.drawRange.count).toBe(36);
    mesh.onAfterShadow();
    expect(mesh.geometry.drawRange.count).toBe(Infinity);
  });

  it('keeps shadow-only critter copies while omitting facial details', () => {
    const { base } = smilingBox();
    const mesh = new THREE.InstancedMesh(base, toon(0xffffff), 2);
    mesh.castShadow = true;
    mesh.count = 1;
    mesh.onBeforeShadow = () => { mesh.count = 2; };
    mesh.onAfterShadow = () => { mesh.count = 1; };
    castShadows(new THREE.Group().add(mesh));

    mesh.onBeforeShadow();
    expect(mesh.count).toBe(2);
    expect(base.drawRange.count).toBe(36);
    mesh.onAfterShadow();
    expect(mesh.count).toBe(1);
    expect(base.drawRange.count).toBe(Infinity);
  });
});
