import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Draws Wibblewom in HDR, so bright things (lamps, windows, rainbows) can glow, then tone maps it
// onto the screen. Anything brighter than white is picked out at half size, blurred at that size and
// four smaller ones, and added back as it goes on the screen.

// How far each blur spreads, in pixels of its own size, the biggest picture first.
const BLURS = [6, 10, 14, 18, 22];

const quad = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])),
  defines,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
  depthTest: false,
  depthWrite: false,
}));

// `lost` is how much brightness rounding down has cost whatever's nearly white, on average. Plain white
// costs nothing and mustn't glow.
const bright = (lost) => quad({ picture: null, lost }, /* glsl */ `
  uniform sampler2D picture;
  uniform float lost;
  void main() {
    vec3 color = texture2D(picture, vUv).rgb;
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(color * smoothstep(1.0, 1.01, light + (color == vec3(1.0) ? 0.0 : lost)), 1.0);
  }`);

// A blur one way, reading two pixels at a time by sampling between them. Where colors are `coarse`, a
// little lost to rounding each time would add up to a duller glow, so grains as small as the gap
// between two shades make up for it.
function blur(spread, coarse) {
  const sigma = spread / 3;
  const share = (i) => (i < spread ? (0.39894 * Math.exp((-0.5 * i * i) / (sigma * sigma))) / sigma : 0);
  const offsets = [];
  const shares = [];
  for (let i = 1; i < spread; i += 2) {
    shares.push(share(i) + share(i + 1));
    offsets.push((i * share(i) + (i + 1) * share(i + 1)) / shares.at(-1));
  }
  return quad({ picture: null, step: new THREE.Vector2(), middle: share(0), offsets, shares }, /* glsl */ `
    uniform sampler2D picture;
    uniform vec2 step;
    uniform float middle;
    uniform float offsets[PAIRS];
    uniform float shares[PAIRS];
    void main() {
      vec3 sum = texture2D(picture, vUv).rgb * middle;
      for (int i = 0; i < PAIRS; i++) {
        vec2 away = step * offsets[i];
        sum += (texture2D(picture, vUv + away).rgb + texture2D(picture, vUv - away).rgb) * shares[i];
      }
      #ifdef COARSE
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        sum += grain * exp2(floor(log2(max(sum, 1e-4))) - vec3(6.0, 6.0, 5.0));
      #endif
      gl_FragColor = vec4(sum, 1.0);
    }`, { PAIRS: offsets.length, ...(coarse && { COARSE: true }) });
}

const gather = () => quad({ ...Object.fromEntries(BLURS.map((_, i) => [`blur${i}`, null])), strength: 0 }, /* glsl */ `
  ${BLURS.map((_, i) => `uniform sampler2D blur${i};`).join('\n')}
  uniform float strength;
  void main() {
    gl_FragColor = vec4(1.8 * strength * (${BLURS.map((_, i) => `texture2D(blur${i}, vUv).rgb`).join(' + ')}), 1.0);
  }`);

// three.js gives every target both colors and depths, though not all of them get used. These let one of
// them go, for good.
function dropFrom(renderer, target, drop) {
  const gl = renderer.getContext();
  renderer.initRenderTarget(target);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, renderer.properties.get(target).__webglFramebuffer);
  drop(gl);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
}
// The depths beside a smoothed picture. It's drawn with the depths of every sample instead.
const dropDepth = (renderer, target) => dropFrom(renderer, target, (gl) => {
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
  gl.deleteRenderbuffer(renderer.properties.get(target).__webglDepthbuffer);
});
// The colors beside a shadow map's depths.
export const dropColors = (renderer, target) => dropFrom(renderer, target, (gl) => {
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
  gl.deleteTexture(renderer.properties.get(target.texture).__webglTexture);
});

// Draws with `renderer`, smoothing edges with `samples` samples a pixel.
export function createPicture(renderer, samples) {
  // Half the memory of half floats, which every pixel's read and written in several times a frame.
  const coarse = renderer.extensions.has('EXT_color_buffer_float');
  const colors = coarse
    ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }
    : { type: THREE.HalfFloatType };
  const target = new THREE.WebGLRenderTarget(1, 1, { ...colors, samples, resolveDepthBuffer: false });
  const small = () => new THREE.WebGLRenderTarget(1, 1, { ...colors, depthBuffer: false });
  const steps = BLURS.map((spread) => ({ across: small(), down: small(), blur: blur(spread, coarse) }));
  const picked = bright(coarse ? 1 / 120 : 0);
  const glow = gather();
  // The glow's gathered where the first blur started, which is done with by then.
  const gathered = steps[0].across;
  steps.forEach(({ down }, i) => (glow.material.uniforms[`blur${i}`].value = down.texture));
  const output = new OutputPass();
  output.renderToScreen = true;
  output.uniforms.glow = { value: gathered.texture };
  output.material.fragmentShader = output.material.fragmentShader
    .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\nuniform sampler2D glow;')
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = texture2D( tDiffuse, vUv );\ngl_FragColor.rgb += texture2D( glow, vUv ).rgb;');

  function onto(place, pass) {
    renderer.setRenderTarget(place);
    pass.render(renderer);
  }

  return {
    target,
    // How strongly bright things glow.
    strength: 0,
    setSize(width, height) {
      if (target.width === width && target.height === height) return;
      target.setSize(width, height);
      if (target.samples) dropDepth(renderer, target);
      for (const { across, down, blur } of steps) {
        width = Math.round(width / 2);
        height = Math.round(height / 2);
        for (const place of [across, down]) place.setSize(width, height);
        blur.size = [1 / width, 1 / height];
      }
    },
    // Draw each of `views`, a [scene, camera], over the ones before it.
    draw(views) {
      renderer.setRenderTarget(target);
      for (const [scene, camera] of views) {
        renderer.autoClear = scene === views[0][0];
        if (!renderer.autoClear) renderer.clearDepth();
        renderer.render(scene, camera);
      }
      renderer.autoClear = false;
      let from = steps[0].down;
      picked.material.uniforms.picture.value = target.texture;
      onto(from, picked);
      for (const { across, down, blur } of steps) {
        const { picture, step } = blur.material.uniforms;
        picture.value = from.texture;
        step.value.set(blur.size[0], 0);
        onto(across, blur);
        picture.value = across.texture;
        step.value.set(0, blur.size[1]);
        onto(down, blur);
        from = down;
      }
      glow.material.uniforms.strength.value = this.strength;
      onto(gathered, glow);
      output.render(renderer, null, target);
      renderer.autoClear = true;
    },
  };
}
