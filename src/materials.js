import * as THREE from 'three';

// Shared cartoon materials. Cached so every prop reuses the same few GPU programs.
let gradientMap;
export function toonGradient() {
  if (!gradientMap) {
    gradientMap = new THREE.DataTexture(new Uint8Array([110, 170, 220, 255]), 4, 1, THREE.RedFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

// A soft glowing edge on everything lit, tinted by the mood of the world.
export const RIM = {
  color: { value: new THREE.Color(0xffffff) },
  strength: { value: 0.35 },
};

function addRim(shader) {
  shader.uniforms.rimColor = RIM.color;
  shader.uniforms.rimStrength = RIM.strength;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
    .replace(
      '#include <opaque_fragment>',
      'outgoingLight += rimColor * rimStrength * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\n#include <opaque_fragment>',
    );
}

export function rimmed(material) {
  material.onBeforeCompile = addRim;
  material.customProgramCacheKey = () => 'rim';
  return material;
}

// Wind that bends instanced things from the ground up: they lean along `dir` (a direction in the
// world), more the harder it blows, swaying as it gusts and lulls, and they bend out of the bell's
// way as it goes by.
export const WIND = {
  strength: { value: 0 },
  time: { value: 0 },
  dir: { value: new THREE.Vector3(1, 0, 0) },
};

function addSway(shader) {
  share(shader);
  shader.uniforms.windStrength = WIND.strength;
  shader.uniforms.windTime = WIND.time;
  shader.uniforms.windDir = WIND.dir;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float windStrength;\nuniform float windTime;\nuniform vec3 windDir;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        // The wind's direction in this copy's own space, so every copy leans the same way.
        mat3 windTurn = mat3(instanceMatrix);
        vec3 windLocal = transpose(windTurn) * windDir / dot(windTurn[0], windTurn[0]);
        float windPhase = dot(instanceMatrix[3].xyz, vec3(0.37, 0.23, 0.31));
        float windPush = windStrength * (0.6 + 0.4 * sin(windTime + windPhase)) + 0.04 * sin(windTime * 2.3 + windPhase * 1.7);
        float windHeight = max(position.y, 0.0);
        transformed.xz += windLocal.xz * windPush * (0.08 * windHeight + 0.02 * windHeight * windHeight);
        vec3 windAway = instanceMatrix[3].xyz - aliveBell;
        vec3 windAwayLocal = transpose(windTurn) * normalize(windAway + vec3(1e-4)) / dot(windTurn[0], windTurn[0]);
        transformed.xz += windAwayLocal.xz * smoothstep(1.6, 0.4, length(windAway)) * 0.5 * windHeight;
      #endif`,
    );
}

// Big things in Wibblewom are alive: each copy bobs and sways on its own beat, and bounces for
// joy when the bell comes close. Anything that moves at all jiggles when it's booped: the last few
// boops are where (xyz) and when (w) they happened.
const BOOPS = 8;
export const ALIVE = {
  time: { value: 0 },
  bell: { value: new THREE.Vector3(0, 1e6, 0) },
  boops: { value: Array.from({ length: BOOPS }, () => new THREE.Vector4(0, 1e6, 0, -100)) },
};
export const aliveMotion = (extent, scale) => (0.14 * extent + 0.35) * scale;
let nextBoop = 0;

// Boop whatever stands `at` this spot, so it jiggles and hops.
export function boop(at) {
  ALIVE.boops.value[nextBoop].set(at.x, at.y, at.z, ALIVE.time.value);
  nextBoop = (nextBoop + 1) % BOOPS;
}

// What everything that moves shares: the clock, where the bell is, and the boops.
function share(shader) {
  if (shader.uniforms.aliveTime) return;
  shader.uniforms.aliveTime = ALIVE.time;
  shader.uniforms.aliveBell = ALIVE.bell;
  shader.uniforms.aliveBoops = ALIVE.boops;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float aliveTime;
      uniform vec3 aliveBell;
      uniform vec4 aliveBoops[${BOOPS}];`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float boopAge = 100.0;
        for (int i = 0; i < ${BOOPS}; i++) {
          if (distance(instanceMatrix[3].xyz, aliveBoops[i].xyz) < 0.35) boopAge = min(boopAge, aliveTime - aliveBoops[i].w);
        }
        float boopFade = exp(-boopAge * 3.0);
        float boopWobble = sin(boopAge * 22.0) * boopFade;
        transformed.y = transformed.y * (1.0 + boopWobble * 0.18) + abs(sin(boopAge * 9.0)) * boopFade * 0.5;
        transformed.xz *= 1.0 - boopWobble * 0.1;
      #endif`,
    );
}

function addLife(shader) {
  share(shader);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 aliveAt = instanceMatrix[3].xyz;
        float alivePhase = dot(aliveAt, vec3(0.37, 0.23, 0.31));
        float aliveJoy = smoothstep(10.0, 4.0, distance(aliveAt, aliveBell));
        // Breathing in and out, and now and then a little hop: hop after hop when the bell is close.
        float aliveBreath = sin(aliveTime * 2.0 + alivePhase * 6.0);
        float aliveHappy = max(0.0, sin(aliveTime * 8.0 + alivePhase * 6.0));
        float aliveHop = max(pow(max(0.0, sin(aliveTime * 0.9 + alivePhase * 5.0)), 16.0), aliveJoy * aliveHappy);
        float aliveSquash = aliveBreath * 0.03 * (1.0 - aliveJoy) + aliveHop * 0.06;
        transformed.y = transformed.y * (1.0 + aliveSquash) + aliveHop * 0.35;
        transformed.xz *= 1.0 - aliveSquash * 0.5;
        transformed.x += sin(aliveTime * 1.3 + alivePhase * 4.0) * (0.015 + aliveJoy * 0.025) * transformed.y;
      #endif`,
  );
}

// Big things open a soft round window wherever they come between the camera and the bell, about
// the bell's size on screen, so it's never lost behind a house or a tree. `at` is the middle of the
// bell; anything within `gap` of it in front stays.
export const SEE = { at: { value: new THREE.Vector3(0, 1e6, 0) }, radius: 1.7, gap: 1.3 };

function addWindow(shader) {
  shader.uniforms.seeAt = SEE.at;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 seeView;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nseeView = mvPosition.xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 seeAt;\nvarying vec3 seeView;')
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
      vec3 seeBell = (viewMatrix * vec4(seeAt, 1.0)).xyz;
      float seeFar = length(seeBell);
      vec3 seeWay = seeBell / seeFar;
      float seeAlong = dot(seeView, seeWay);
      if (seeAlong > 0.0 && seeAlong < seeFar - ${SEE.gap.toFixed(2)}) {
        // How far this is from the line to the bell, as if it were as far away as the bell, so the
        // window is the same size on screen however near it is. Its edge is speckled soft.
        float seeOff = length(seeView - seeWay * seeAlong) * seeFar / seeAlong;
        float seeSpeckle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (seeOff < ${SEE.radius.toFixed(2)} * (0.75 + 0.25 * seeSpeckle)) discard;
      }`,
    );
}

// Chain a shader change onto a material's own, under its own program name.
function extend(material, name, change) {
  const before = material.onBeforeCompile;
  const key = `${material.customProgramCacheKey()}+${name}`;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    change(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

const cache = new Map();
const shadowMotion = new WeakMap();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

// Instanced things can `sway` in the wind and be `alive`, and big things let the bell be `seen`
// through them.
function moving(material, { sway, alive, see }) {
  if (sway) extend(material, 'sway', addSway);
  if (alive) extend(material, 'alive', addLife);
  if (see) extend(material, 'see', addWindow);
  return material;
}

// Copies each tinted their own colour (`tint`) get a material of their own, so drawing them never
// swaps programs back and forth with copies that aren't.
export function toon(
  color, { vertexColors = false, emissive = 0x000000, side = THREE.FrontSide, rim = true, opacity = 1, sway = false, alive = false, see = false, tint = false } = {},
) {
  return cached(`toon:${color}:${vertexColors}:${emissive}:${side}:${rim}:${opacity}:${sway}:${alive}:${see}:${tint}`, () => {
    const material = new THREE.MeshToonMaterial({
      color, vertexColors, emissive, side, opacity, transparent: opacity < 1, gradientMap: toonGradient(),
    });
    material.customProgramCacheKey = () => 'toon';
    if (rim) rimmed(material);
    if (sway || alive) shadowMotion.set(material, { sway, alive });
    return moving(material, { sway, alive, see });
  });
}

// Faces and other thin details sit at the end of the geometry so shadows can skip them.
export function skipDetailShadows(mesh) {
  const { drawRange, userData } = mesh.geometry;
  const { shadowVertices } = userData;
  if (shadowVertices === undefined) return;
  const { onBeforeShadow, onAfterShadow } = mesh;
  let visibleCount;
  mesh.onBeforeShadow = (...args) => {
    onBeforeShadow.apply(mesh, args);
    visibleCount = drawRange.count;
    drawRange.count = Math.max(0, Math.min(visibleCount, shadowVertices - drawRange.start));
  };
  mesh.onAfterShadow = (...args) => {
    drawRange.count = visibleCount;
    onAfterShadow.apply(mesh, args);
  };
}

// Copies bend the same way when they draw and when they cast a shadow.
export function castShadows(root) {
  root.traverse((object) => {
    if (!object.isInstancedMesh || !object.castShadow) return;
    skipDetailShadows(object);
    const { sway = false, alive = false } = shadowMotion.get(object.material) ?? {};
    const tint = Boolean(object.instanceColor);
    object.customDepthMaterial = cached(`depth:${tint}:${sway}:${alive}`, () =>
      moving(new THREE.MeshDepthMaterial(), { sway, alive }));
  });
}

// Unlit and brighter than white, so the bloom pass makes it glow.
export function glow(color, { intensity = 1, opacity = 1, vertexColors = false, sway = false, alive = false, see = false } = {}) {
  return cached(`glow:${color}:${intensity}:${opacity}:${vertexColors}:${sway}:${alive}:${see}`, () => {
    const material = new THREE.MeshBasicMaterial({ vertexColors, transparent: opacity < 1, opacity });
    material.customProgramCacheKey = () => 'glow';
    material.color.set(color).multiplyScalar(intensity);
    return moving(material, { sway, alive, see });
  });
}

// What a hand-drawn edge is drawn in: ink, unless it's given a `color`.
export const lineMaterial = (color = 0x2b1a2f) =>
  cached(`outline:${color}`, () => new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));

// Inverted-hull line, ink unless it's given a `color`, that gives characters a hand-drawn edge.
export function addOutline(mesh, scale = 1.06, color = 0x2b1a2f) {
  const shell = new THREE.Mesh(mesh.geometry, lineMaterial(color));
  shell.scale.setScalar(scale);
  mesh.add(shell);
  return shell;
}

// Round, soft-edged sprite for sparkles and embers.
export function softDot() {
  return cached('dot', () => {
    const size = 32;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
        const a = Math.max(0, 1 - d) ** 1.8;
        data.set([255, 255, 255, Math.floor(a * 255)], (y * size + x) * 4);
      }
    }
    const texture = new THREE.DataTexture(data, size, size);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  });
}
