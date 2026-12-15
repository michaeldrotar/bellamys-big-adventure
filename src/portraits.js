import * as THREE from 'three';
import { createBell } from './bell.js';
import { hat } from './hats.js';
import { goldenBell } from './prizes.js';
import { jingleTower } from './props.js';
import { rabbit } from './race.js';

const FIELD_OF_VIEW = 30;

// Pictures of Bellamy, a bell friend, the Jingle Tower and things to do in Jinglewood, drawn from
// their 3D models, so the cards and HUD can show who's who and what's what instead of saying it.
// Returns image URLs by name, or none if the pictures can't be drawn.
export function drawPortraits(size = 256) {
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(2, 4, 5);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc4b0ff, 1.1), sun);
    const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
    const bounds = new THREE.Sphere();

    // Frame just the solid parts, leaving out sparkles.
    const draw = (object) => {
      scene.add(object);
      object.updateWorldMatrix(true, true);
      const box = new THREE.Box3();
      object.traverse((part) => {
        if (part.isPoints) part.visible = false;
        if (part.isMesh) box.expandByObject(part);
      });
      box.getBoundingSphere(bounds);
      // A bounding sphere is roomier than the model, so come in a little closer than it.
      const distance = 0.8 * bounds.radius / Math.sin(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
      camera.position.set(0.9, 0.35, 1).setLength(distance).add(bounds.center);
      camera.lookAt(bounds.center);
      renderer.render(scene, camera);
      scene.remove(object);
      return renderer.domElement.toDataURL();
    };

    const bell = createBell();
    bell.animate({ t: 0, dt: 0, speed: 0, grounded: true, vy: 0 });
    const friend = createBell({ color: 0x5ec8ff });
    friend.animate({ t: 0, dt: 0, speed: 0, grounded: true, vy: 0 });
    const portraits = {
      bell: draw(bell.object),
      friend: draw(friend.object),
      tower: draw(jingleTower().object),
      gold: draw(goldenBell()),
      hat: draw(hat('wizard hat')),
      game: draw(rabbit().group),
    };
    renderer.dispose();
    renderer.forceContextLoss();
    return portraits;
  } catch {
    return {};
  }
}
