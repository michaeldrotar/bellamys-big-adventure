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
// world), more the harder it blows, swaying as it gusts and lulls.
export const WIND = {
  strength: { value: 0 },
  time: { value: 0 },
  dir: { value: new THREE.Vector3(1, 0, 0) },
};

function addSway(shader) {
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
      #endif`,
    );
}

// Big things in Jinglewood are alive: each copy bobs and sways on its own beat, and bounces for
// joy when the bell comes close.
export const ALIVE = {
  time: { value: 0 },
  bell: { value: new THREE.Vector3(0, 1e6, 0) },
};

function addLife(shader) {
  shader.uniforms.aliveTime = ALIVE.time;
  shader.uniforms.aliveBell = ALIVE.bell;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float aliveTime;\nuniform vec3 aliveBell;')
    .replace(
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

// Chain a vertex change onto a material's own, under its own program name.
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
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

// Instanced things can `sway` in the wind and be `alive`.
function moving(material, { sway, alive }) {
  if (sway) extend(material, 'sway', addSway);
  if (alive) extend(material, 'alive', addLife);
  return material;
}

export function toon(
  color, { vertexColors = false, emissive = 0x000000, side = THREE.FrontSide, rim = true, opacity = 1, sway = false, alive = false } = {},
) {
  return cached(`toon:${color}:${vertexColors}:${emissive}:${side}:${rim}:${opacity}:${sway}:${alive}`, () => {
    const material = new THREE.MeshToonMaterial({
      color, vertexColors, emissive, side, opacity, transparent: opacity < 1, gradientMap: toonGradient(),
    });
    material.customProgramCacheKey = () => 'toon';
    if (rim) rimmed(material);
    return moving(material, { sway, alive });
  });
}

// Unlit and brighter than white, so the bloom pass makes it glow.
export function glow(color, { intensity = 1, opacity = 1, vertexColors = false, sway = false, alive = false } = {}) {
  return cached(`glow:${color}:${intensity}:${opacity}:${vertexColors}:${sway}:${alive}`, () => {
    const material = new THREE.MeshBasicMaterial({ vertexColors, transparent: opacity < 1, opacity });
    material.customProgramCacheKey = () => 'glow';
    material.color.set(color).multiplyScalar(intensity);
    return moving(material, { sway, alive });
  });
}

// Inverted-hull ink line that gives characters a hand-drawn edge.
export function addOutline(mesh, scale = 1.06) {
  const shell = new THREE.Mesh(
    mesh.geometry,
    cached('outline', () => new THREE.MeshBasicMaterial({ color: 0x2b1a2f, side: THREE.BackSide })),
  );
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
