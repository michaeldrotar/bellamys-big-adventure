import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHADOW_ONLY } from './visibility.js';
import { darkness, keepBelow } from './daylight.js';
import { RIM, smallShadowMap, softDot } from './materials.js';
import { smoothstep } from './noise.js';

// The sun and moon show no higher than this far below the top of the view, in radians, clear of
// the pictures there.
const BELOW_TOP = 0.16;

// Sky, light, fog, glow and drifting particles by day, at sunrise and sunset, and by night, when
// the moon lights the way. Motes are the sparkles or starlight that drift about, rising at `rise`.
const PALETTES = Object.fromEntries(Object.entries({
  day: {
    top: 0x6ec1ff, horizon: 0xffd6ec, bottom: 0xfff4fb, fog: 0xffe6f4, rim: 0xffffff,
    hemiSky: 0xffffff, hemiGround: 0xb5e3ff, hemi: 1.3, sun: 0xfff2d6, sunPower: 2.0, rimPower: 0.25, bloom: 0.35,
    mote: [1.3, 1.3, 1.3], rise: 0.25,
  },
  dusk: {
    top: 0x6a74d0, horizon: 0xffa88a, bottom: 0xffd2c0, fog: 0xf6b8b0, rim: 0xffd0a0,
    hemiSky: 0xffdcc8, hemiGround: 0x9a86c8, hemi: 1.25, sun: 0xffb070, sunPower: 1.3, rimPower: 0.35, bloom: 0.45,
    mote: [1.5, 1.2, 1.1], rise: 0.2,
  },
  night: {
    top: 0x0e1450, horizon: 0x5a48b0, bottom: 0x1a1f5a, fog: 0x2e2c78, rim: 0x9fb8ff,
    hemiSky: 0xb8c4ff, hemiGround: 0x4a4a9a, hemi: 1.6, sun: 0xd8e0ff, sunPower: 1.2, rimPower: 0.45, bloom: 0.55,
    mote: [1.3, 1.5, 2.2], rise: 0.2,
  },
}).map(([name, p]) => [name, Object.fromEntries(Object.entries(p).map(([k, v]) => [
  k, Array.isArray(v) ? new THREE.Color(...v) : v > 50 ? new THREE.Color(v) : v,
]))]));

// The sky's gradient follows the bell's own "up", since up changes as it walks around the planet.
function skyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      up: { value: new THREE.Vector3(0, 1, 0) },
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      bottom: { value: new THREE.Color() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 up;
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 bottom;
      varying vec3 vDir;
      void main() {
        float h = dot(normalize(vDir), up);
        vec3 color = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, bottom, pow(-h, 0.4));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        // The picture keeps few enough shades that the sky would show stripes, so grains as small as
        // the gap between two shades blend them together.
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        gl_FragColor.rgb += grain * exp2(floor(log2(max(gl_FragColor.rgb, 1e-4))) - vec3(6.0, 6.0, 5.0));
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), material);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}

export function smileySun() {
  const sun = new THREE.Group();
  const face = new THREE.MeshBasicMaterial({ color: 0x4a2a10, fog: false });
  const bright = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });
  sun.add(new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), bright(0xffe98a, 1.4)));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), face);
    eye.scale.set(1, 1.5, 0.5);
    eye.position.set(side * 5, 4, 15);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(2, 12, 8), bright(0xff9fb8, 1));
    cheek.scale.set(1.3, 0.8, 0.3);
    cheek.position.set(side * 9, -1, 13.5);
    sun.add(eye, cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(6, 0.9, 8, 24, Math.PI), face);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -1, 15);
  sun.add(smile);
  const rays = new THREE.Mesh(mergeGeometries(Array.from({ length: 12 }, (_, i) =>
    new THREE.ConeGeometry(2.4, 7, 6).translate(0, 21, 0).rotateZ((i / 12) * Math.PI * 2 - Math.PI / 2))), bright(0xffd34d, 1.2));
  sun.add(rays);
  sun.userData.rays = rays;
  return sun;
}

// The sleepy moon that lights Wibblewom at night.
export function sleepyMoon() {
  const moon = new THREE.Group();
  const flat = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false });
  moon.add(new THREE.Mesh(new THREE.SphereGeometry(7, 48, 32), flat(0xfff2c4, 1.5)));
  const ink = flat(0x5a4a7a);
  const arc = (r, tube) => new THREE.TorusGeometry(r, tube, 8, 20, Math.PI);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(arc(1, 0.2), ink);
    eye.position.set(side * 2.4, 1.2, 6.75);
    eye.rotation.z = Math.PI;
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), flat(0xffa8c8));
    cheek.scale.set(1.2, 0.7, 0.3);
    cheek.position.set(side * 3.8, -0.5, 6.1);
    moon.add(eye, cheek);
  }
  const smile = new THREE.Mesh(arc(0.9, 0.18), ink);
  smile.position.set(0, -1.2, 6.85);
  smile.rotation.z = Math.PI;
  moon.add(smile);
  return moon;
}

// Stars that come out at night, far beyond everything else.
function starryNight(count = 700) {
  const positions = new Float32Array(count * 3);
  const spot = new THREE.Vector3();
  for (let i = 0; i < count; i++) positions.set(spot.randomDirection().multiplyScalar(700).toArray(), i * 3);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    size: 3, sizeAttenuation: false, map: softDot(), color: 0xfff6d8, transparent: true, depthWrite: false, fog: false,
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false;
  return stars;
}

// Pastel planets hanging in Wibblewom's sky. They stay put while the bell walks, so they
// wheel overhead as it goes around the world.
export function skyPlanets() {
  const group = new THREE.Group();
  const specs = [
    [[-0.6, 0.7, -0.4], 22, 0xffb3d9, 0xfff1a8],
    [[0.7, -0.2, 0.7], 30, 0x9fe3ff, 0xc9b3ff],
    [[-0.3, -0.8, 0.5], 18, 0xa8f0c6, 0xffffff],
    [[0.4, 0.3, 0.85], 14, 0xffcf9e, 0xffb3d9],
  ];
  for (const [dir, size, body, ring] of specs) {
    const planet = new THREE.Group();
    planet.add(new THREE.Mesh(new THREE.SphereGeometry(size, 32, 20), new THREE.MeshBasicMaterial({ color: body, fog: false })));
    const band = new THREE.Mesh(new THREE.TorusGeometry(size * 1.6, size * 0.12, 6, 48), new THREE.MeshBasicMaterial({ color: ring, fog: false }));
    band.rotation.x = 1.2;
    planet.add(band);
    planet.position.set(...dir).normalize().multiplyScalar(620);
    group.add(planet);
  }
  return group;
}

// Motes kept in a box around the bell.
function drifters(count, color, amount) {
  const box = new THREE.Vector3(80, 34, 80);
  const offsets = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const pastel = [0xffffff, 0xffc4e1, 0xfff1a8, 0xc9b3ff, 0x9fe3ff].map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    offsets.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i * 3);
    const c = pastel[i % pastel.length];
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.45, map: softDot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const wrap = (v, size) => ((v % size) + size) % size;
  points.userData.update = ({ focus, up, forward, right, t, dt }) => {
    const rise = amount('rise');
    for (let i = 0; i < count; i++) {
      const k = i * 3;
      offsets[k] += Math.sin(t * 0.7 + i) * dt * 0.6;
      offsets[k + 1] += rise * dt * (0.5 + (i % 7) / 7);
      const x = wrap(offsets[k], box.x) - box.x / 2;
      const y = wrap(offsets[k + 1], box.y) - 6;
      const z = wrap(offsets[k + 2], box.z) - box.z / 2;
      positions[k] = focus.x + right.x * x + up.x * y + forward.x * z;
      positions[k + 1] = focus.y + right.y * x + up.y * y + forward.y * z;
      positions[k + 2] = focus.z + right.z * x + up.z * y + forward.z * z;
    }
    geometry.attributes.position.needsUpdate = true;
    color('mote', material.color);
  };
  return points;
}

export function createAtmosphere(scene, picture) {
  // The two palettes the sky is between right now, and how far from the first to the second.
  const sky = { from: PALETTES.day, to: PALETTES.dusk, k: 0 };
  const color = (key, out) => out.copy(sky.from[key]).lerp(sky.to[key], sky.k);
  const amount = (key) => THREE.MathUtils.lerp(sky.from[key], sky.to[key], sky.k);
  const dome = skyDome();
  const sun = smileySun();
  const moon = sleepyMoon();
  moon.scale.setScalar(2.4);
  const stars = starryNight();
  const planets = skyPlanets();
  const particles = drifters(800, color, amount);
  scene.add(dome, stars, sun, moon, planets, particles);

  const hemi = new THREE.HemisphereLight();
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  smallShadowMap(light, 2048);
  const cam = light.shadow.camera;
  cam.layers.enable(SHADOW_ONLY);
  cam.left = cam.bottom = -24;
  cam.right = cam.top = 24;
  cam.near = 1;
  cam.far = 160;
  cam.updateProjectionMatrix();
  light.shadow.bias = -0.001;
  light.shadow.normalBias = 0.12;
  scene.add(hemi, light, light.target);
  scene.fog = new THREE.Fog(0xffffff, 45, 170);

  const tmp = new THREE.Color();
  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3();
  const east = new THREE.Vector3();
  const look = new THREE.Vector3();
  const shown = new THREE.Vector3();
  return {
    light,
    // `up` is the bell's up; `north` is a direction along the ground that travels with it, so the
    // sun and moon keep to the same path across the bell's sky wherever it wanders. `sunAngle`
    // and `sunHeight` say where the sun is in its day.
    update({ camera, focus, up, north, sunAngle, sunHeight, t, dt }) {
      // Dusk around the horizon, day above it and night below.
      Object.assign(sky, sunHeight >= 0
        ? { from: PALETTES.dusk, to: PALETTES.day, k: smoothstep(0, 0.45, sunHeight) }
        : { from: PALETTES.dusk, to: PALETTES.night, k: smoothstep(0, 0.35, -sunHeight) });
      const dark = darkness(sunHeight);

      dome.position.copy(camera.position);
      const u = dome.material.uniforms;
      u.up.value.copy(up);
      color('top', u.top.value);
      color('horizon', u.horizon.value);
      color('bottom', u.bottom.value);
      color('fog', scene.fog.color);
      scene.fog.near = THREE.MathUtils.lerp(45, 35, dark);
      scene.fog.far = THREE.MathUtils.lerp(170, 120, dark);
      color('rim', RIM.color.value);
      RIM.strength.value = amount('rimPower');
      picture.strength = amount('bloom');

      hemi.color.copy(color('hemiSky', tmp));
      hemi.groundColor.copy(color('hemiGround', tmp));
      hemi.intensity = amount('hemi');
      hemi.position.copy(up);

      // The sun rises in the east and sets in the west, and the moon follows the other way round.
      east.crossVectors(north, up);
      sunDir.copy(east).multiplyScalar(Math.cos(sunAngle)).addScaledVector(up, sunHeight).addScaledVector(north, 0.35).normalize();
      moonDir.copy(east).multiplyScalar(-Math.cos(sunAngle)).addScaledVector(up, -sunHeight - 0.1).addScaledVector(north, -0.35).normalize();
      light.color.copy(color('sun', tmp));
      light.intensity = amount('sunPower') * (0.3 + 0.7 * smoothstep(0, 0.2, Math.abs(sunHeight)));
      const lightDir = sunHeight >= 0 ? sunDir : moonDir;
      // Long shadows from light near the horizon stay faint against the painted surfaces.
      light.shadow.intensity = THREE.MathUtils.lerp(0.2, 0.8, smoothstep(0, 0.5, lightDir.dot(up)));
      light.target.position.copy(focus);
      light.position.copy(focus).addScaledVector(lightDir, 70);
      light.shadow.camera.up.copy(north);

      // However high they are, the sun and moon show a little below the top of the view, so
      // they can always be seen by looking their way, facing the camera the same way up as it is,
      // so they're always smiling.
      camera.getWorldDirection(look);
      const highest = Math.asin(THREE.MathUtils.clamp(look.dot(up), -1, 1)) + THREE.MathUtils.degToRad(camera.fov / 2) - BELOW_TOP;
      const shining = smoothstep(-0.25, 0.05, sunHeight);
      sun.visible = shining > 0;
      sun.scale.setScalar(Math.max(0.001, shining));
      sun.position.copy(camera.position).addScaledVector(keepBelow(sunDir, up, highest, shown), 400);
      sun.up.copy(camera.up);
      sun.lookAt(camera.position);
      sun.userData.rays.rotation.z = t * 0.2;
      const glowing = smoothstep(0.2, -0.1, sunHeight);
      moon.visible = glowing > 0;
      moon.scale.setScalar(Math.max(0.001, 2.4 * glowing));
      moon.position.copy(camera.position).addScaledVector(keepBelow(moonDir, up, highest, shown), 380);
      moon.up.copy(camera.up);
      moon.lookAt(camera.position);
      stars.position.copy(camera.position);
      stars.visible = dark > 0;
      stars.material.opacity = dark;
      planets.position.copy(camera.position);
      particles.userData.update({ focus, up, forward: north, right: east, t, dt });
    },
  };
}
