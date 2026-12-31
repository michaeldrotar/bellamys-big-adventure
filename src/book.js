import * as THREE from 'three';
import { paperTexture, slider } from './paper.js';
import { COVER, COVERS, PAGE, PAGES } from './story.js';

// A pop-up book that works like a real one: its pages are stiff card that turns about the spine, and
// everything standing on them folds down flat as they shut and stands up as they open. It lies in x
// and z with its spine along z, the bottom of its pages toward z, and its pictures popping up along
// y. Six leaves turn: the front cover with page 1 on its back, four with a page on each side, and
// page 10 with the back cover behind it.

const LEAVES = PAGES.length / 2 + 1;
// How thick a page and a cover are, and how far above its card the paper on a page lies.
const THICK = { page: 0.012, cover: 0.022, paper: 0.001 };
// Leaves turn at `slow` radians a second as they set off and land, and `fast` halfway over. The next
// in a run of them sets off once the last has turned by `follow`.
const TURN = { slow: 2.4, fast: 7.5, follow: 0.45 };
// Dragging a page this far across turns it all the way over, and `commit` of the way is far enough
// to let go. A drag shorter than `slop` is a tap.
const DRAG = { across: 1.3, commit: 0.18, slop: 0.04 };
// Standing cards lean this far back from upright, to look up at whoever's reading.
const LEAN = 0.38;
// How near a tab counts as touching it.
const TAB_REACH = 0.15;
// How the cards wobble when a tab's pulled or they're poked: `push` for each bit of pull, on a
// spring of `stiff`ness that settles by `damp`.
const WOBBLE = { push: 2.6, poke: 3, stiff: 160, damp: 5, most: 0.35 };
// Lying about on its own, the book's open here, with its tabs sliding to and fro.
const ON_SHOW = 5;
const SHOW_SLIDE = 0.55;

const clamp = THREE.MathUtils.clamp;

// Where scenery folded across the spine stands, with the left page turned to `left` and the right one
// to `right`, in radians round from lying flat on the right. Its two halves are hinged to the pages
// along lines that `slant` toward the top of the book, and it leans `lean` back when the book's flat
// open. Returns which way its fold goes up from the spine, `up`, and which way each hinge runs out,
// `outLeft` and `outRight`.
export function foldAt(left, right, { slant, lean }) {
  const hinge = (angle) => new THREE.Vector3(Math.cos(angle) * Math.cos(slant), Math.sin(angle) * Math.cos(slant), -Math.sin(slant));
  const middle = (left + right) / 2;
  // The fold keeps the same angle to both hinges, whatever the pages do.
  const a = Math.cos(slant) * Math.cos((left - right) / 2);
  const b = -Math.sin(slant);
  const tilt = Math.atan2(b, a) + Math.acos(clamp((Math.sin(slant) * Math.sin(lean)) / Math.hypot(a, b), -1, 1));
  const up = new THREE.Vector3(Math.cos(middle) * Math.cos(tilt), Math.sin(middle) * Math.cos(tilt), Math.sin(tilt));
  return { up, outLeft: hinge(left), outRight: hinge(right) };
}

// Paper with a picture on the front and plain on the back.
function paper(map, cut) {
  const material = new THREE.MeshLambertMaterial({ map, ...(cut && { side: THREE.DoubleSide, transparent: true, alphaTest: 0.35 }) });
  if (!cut) return material;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.94, 0.9, 0.84);');
  };
  material.customProgramCacheKey = () => 'paper';
  return material;
}

export function createBook() {
  const object = new THREE.Group();
  // Shut, the book moves over to sit in the middle.
  const body = new THREE.Group();
  object.add(body);

  // Pictures used more than once are only painted once.
  const papers = new Map();
  function materialFor(picture) {
    if (!papers.has(picture)) papers.set(picture, paper(paperTexture(picture), picture.cut));
    return papers.get(picture);
  }
  // A picture `size` times as big, standing on its pivot.
  function card(picture, size = 1) {
    const { w, h, pivot } = picture;
    const geometry = new THREE.PlaneGeometry(w / 100, h / 100).translate((0.5 - pivot[0]) * (w / 100), (0.5 - pivot[1]) * (h / 100), 0).scale(size, size, 1);
    const mesh = new THREE.Mesh(geometry, materialFor(picture));
    mesh.castShadow = picture.cut;
    mesh.receiveShadow = true;
    return mesh;
  }

  const leaves = Array.from({ length: LEAVES }, (_, i) => {
    const group = new THREE.Group();
    const cover = i === 0 || i === LEAVES - 1;
    const { w, h } = cover ? COVER : PAGE;
    const thick = cover ? THICK.cover : THICK.page;
    const stiff = new THREE.Mesh(new THREE.BoxGeometry(w, thick, h).translate(w / 2, 0, 0), new THREE.MeshLambertMaterial({ color: cover ? 0x7a52d1 : 0xfff4df }));
    stiff.castShadow = stiff.receiveShadow = true;
    // Each side has its own space, with y up out of it.
    const sides = [0, Math.PI].map((turn) => {
      const side = new THREE.Group();
      side.rotation.z = turn;
      side.position.y = (turn ? -1 : 1) * (thick / 2 + THICK.paper);
      return side;
    });
    group.add(stiff, ...sides);
    body.add(group);
    return { group, sides, angle: 0 };
  });
  const printOn = (side, picture) => side.add(card(picture).rotateX(-Math.PI / 2));
  printOn(leaves[0].sides[0], COVERS.front);
  printOn(leaves.at(-1).sides[1], COVERS.back);

  // Every card that can be poked.
  const pokeable = [];
  const pages = PAGES.map((page, i) => {
    const left = i % 2 === 0;
    const side = left ? leaves[i / 2].sides[1] : leaves[(i + 1) / 2].sides[0];
    printOn(side, page.floor);
    const folds = page.scenery.map((def) => {
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.add(card(def.art));
      body.add(group);
      return { def, group };
    });
    const cards = [];
    function stand({ art: picture, size, at: [x, y], out = 0, flip, move, parts = [] }, parent, root) {
      const pose = new THREE.Group();
      const mesh = card(picture, size);
      mesh.scale.x = flip ? -1 : 1;
      pose.add(mesh);
      parent.add(pose);
      const made = { pose, rest: new THREE.Vector3(x, y, out), move, wobble: null };
      cards.push(made);
      made.wobble = root ?? { turn: 0, speed: 0, way: cards.length % 2 ? 1 : -1, own: made };
      mesh.userData.poke = () => (made.wobble.speed += WOBBLE.poke * made.wobble.way);
      pokeable.push(mesh);
      for (const part of parts) stand({ ...part, size: part.size * size, at: [part.at[0] * size * (flip ? -1 : 1), part.at[1] * size] }, pose, made.wobble);
      return made;
    }
    const hinges = [];
    for (const def of page.pops) {
      if (def.on !== undefined) {
        stand(def, folds[def.on].group);
        continue;
      }
      const hinge = new THREE.Group();
      hinge.position.set(def.at[0], 0, def.at[1]);
      side.add(hinge);
      hinges.push(hinge);
      stand({ ...def, at: [0, 0] }, hinge);
    }
    const { from, to } = page.tab;
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(to[0] - from[0] + 0.05, 0.022).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6a4a80 }));
    slot.position.set((from[0] + to[0]) / 2, 0.002, (from[1] + to[1]) / 2);
    const tab = card(slider).rotateX(-Math.PI / 2);
    side.add(slot, tab);
    return { left, side, folds, hinges, cards, tab, from, to, opens: page.opens, pulls: page.pulls, pull: 0, was: 0, touched: false };
  });

  let turned = ON_SHOW;
  // The last place it lay open.
  let opened = ON_SHOW;
  let onShow = true;
  let tell = () => {};
  // The leaf being dragged, and how far round.
  let held = null;
  let settled = true;
  // When whatever's showing last had something done to it, for hinting at what to try.
  let quiet = 0;
  for (const [i, leaf] of leaves.entries()) leaf.angle = i < turned ? Math.PI : 0;

  // Whether a card can be seen, with everything it's part of.
  const shown = (part) => part === object || !part.parent || (part.visible && shown(part.parent));

  // The pages at either side of the spine with `n` leaves turned, if the book's open.
  const spread = (n) => (n > 0 && n < LEAVES ? [pages[n * 2 - 2], pages[n * 2 - 1]] : []);

  function turnLeaves(dt) {
    let still = !held;
    leaves.forEach((leaf, i) => {
      if (held?.leaf === leaf) {
        leaf.angle += (held.angle - leaf.angle) * (1 - Math.exp(-22 * dt));
        return;
      }
      const over = i < turned;
      const goal = over ? Math.PI : 0;
      if (leaf.angle === goal) return;
      still = false;
      const ahead = over ? leaves[i - 1] : leaves[i + 1];
      if (ahead && (over ? ahead.angle < TURN.follow : ahead.angle > Math.PI - TURN.follow)) return;
      const step = dt * THREE.MathUtils.lerp(TURN.slow, TURN.fast, Math.sin(leaf.angle));
      leaf.angle = over ? Math.min(goal, leaf.angle + step) : Math.max(goal, leaf.angle - step);
    });
    return still;
  }

  function place(t, dt) {
    body.position.x = (leaves.at(-1).angle > 0 ? 1 - Math.cos(leaves.at(-1).angle) : -1 - Math.cos(leaves[0].angle)) * 0.25 * PAGE.w;
    // Left alone, the page to turn next lifts a little, now and then, to show it can.
    const next = settled && !onShow && quiet > 2.5 ? Math.max(0, Math.sin((quiet - 2.5) * 1.8)) ** 6 * 0.16 : 0;
    const angles = leaves.map((leaf, i) => leaf.angle + (i === turned ? next : 0));
    leaves.forEach(({ group }, i) => {
      const over = angles[i] / Math.PI;
      group.rotation.z = angles[i];
      // The leaves lie on top of one another in a pile either side.
      group.position.y = THREE.MathUtils.lerp(LEAVES - 1 - i, i, over) * THICK.page;
    });
    pages.forEach((page, i) => {
      const k = page.left ? i / 2 : (i - 1) / 2;
      const [left, right] = [angles[k], angles[k + 1]];
      const open = left - right;
      const seen = open > 0.02;
      page.side.visible = seen;
      for (const { group } of page.folds) group.visible = seen;
      if (!seen) return;
      page.folds.forEach(({ def, group }) => {
        const { up, outLeft, outRight } = foldAt(left, right, def);
        const across = page.left ? outLeft.negate() : outRight;
        group.matrix.makeBasis(across, up, new THREE.Vector3().crossVectors(across, up).normalize());
        group.matrix.setPosition(0, (leaves[k].group.position.y + leaves[k + 1].group.position.y) / 2 + THICK.page / 2, def.z);
        group.matrixWorldNeedsUpdate = true;
      });
      const standing = open / Math.PI;
      for (const hinge of page.hinges) hinge.rotation.x = -(Math.PI / 2) * (1 - standing) - LEAN * standing;
      movePage(page, t, dt);
    });
  }

  function movePage(page, t, dt) {
    if (onShow) page.pull = 0.5 - 0.5 * Math.cos(t * SHOW_SLIDE + (page.left ? 0 : 1.5));
    const pulled = page.pull - page.was;
    page.was = page.pull;
    const now = { t, pull: page.pull };
    for (const made of page.cards) {
      const { pose, rest, move, wobble } = made;
      pose.position.copy(rest);
      pose.rotation.z = 0;
      pose.scale.setScalar(1);
      pose.visible = true;
      move?.(pose, now);
      if (wobble.own !== made) continue;
      wobble.speed += (onShow ? 0 : pulled * WOBBLE.push * wobble.way) - wobble.turn * WOBBLE.stiff * dt;
      wobble.speed *= Math.exp(-WOBBLE.damp * dt);
      wobble.turn = clamp(wobble.turn + wobble.speed * dt, -WOBBLE.most, WOBBLE.most);
      pose.rotation.z += wobble.turn;
    }
    // Till it's been tried, a tab wiggles to be noticed.
    const wiggle = onShow || page.touched ? 0 : Math.max(0, Math.sin(t * 2.4)) ** 3 * Math.sin(t * 16) * 0.012;
    page.tab.position.set(THREE.MathUtils.lerp(page.from[0], page.to[0], page.pull) + wiggle, 0.01, THREE.MathUtils.lerp(page.from[1], page.to[1], page.pull));
  }

  function turnTo(n) {
    if (n < 0) return;
    if (n > LEAVES) {
      tell('done');
      return;
    }
    turned = n;
    settled = false;
    quiet = 0;
    tell('turn');
  }

  // Pull a page's tab along to `to`, from 0 to 1, saying whatever's heard on the way.
  function slide(page, to) {
    const from = page.pull;
    page.pull = clamp(to, 0, 1);
    page.touched = true;
    quiet = 0;
    for (const [at, sound] of page.pulls) if (from < at !== page.pull < at) tell('say', sound);
  }

  const raycaster = new THREE.Raycaster();
  const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const toLocal = new THREE.Matrix4();
  // Where a `ray` meets the pages lying open.
  function onPages(ray, out = new THREE.Vector3()) {
    const local = ray.clone().applyMatrix4(toLocal.copy(object.matrixWorld).invert());
    return local.intersectPlane(flat, out);
  }

  // Take hold of whatever `ray` points at: a tab to slide, or anywhere else, to drag the page over
  // with. Returns `move(ray)` for wherever it's dragged and `drop()` for when it's let go, or null
  // if there's nothing there. Let go without dragging it's a tap, which pokes a card that pops up, or
  // turns the page.
  function grab(ray) {
    const from = onPages(ray);
    if (!from) return null;
    const page = settled && spread(turned).find(({ tab }) => Math.hypot(from.x - tab.position.x, from.z - tab.position.z) < TAB_REACH);
    if (page) {
      const offset = page.tab.position.x - from.x;
      const at = new THREE.Vector3();
      return {
        move: (next) => onPages(next, at) && slide(page, (at.x + offset - page.from[0]) / (page.to[0] - page.from[0])),
        drop() {},
      };
    }
    let mine = null;
    let across = 0;
    const at = new THREE.Vector3();
    return {
      move(next) {
        if (!onPages(next, at)) return;
        across = at.x - from.x;
        if (!mine) {
          if (Math.abs(across) < DRAG.slop || held || !settled) return;
          const forward = across < 0;
          const leaf = leaves[forward ? turned : turned - 1];
          if (!leaf) return;
          mine = held = { leaf, forward, angle: leaf.angle };
          settled = false;
          tell('turn');
        }
        const over = clamp((mine.forward ? -across : across) / DRAG.across, 0, 1);
        mine.angle = Math.PI * (mine.forward ? over : 1 - over);
        mine.over = over;
      },
      drop() {
        quiet = 0;
        if (mine) {
          held = null;
          if (mine.over > DRAG.commit) turned += mine.forward ? 1 : -1;
          return;
        }
        if (!settled) return;
        // Dragged past the last page, or before the first.
        if (Math.abs(across) >= DRAG.slop) {
          if (turned === LEAVES && across < 0) tell('done');
          return;
        }
        raycaster.ray.copy(ray);
        const poked = raycaster.intersectObjects(pokeable.filter(shown))[0];
        if (poked) {
          poked.object.userData.poke();
          tell('poke');
        } else {
          turnTo(turned + (from.x > 0 || turned === 0 ? 1 : -1));
        }
      },
    };
  }

  // Every picture, how sharply it's painted, and how many leaves are turned wherever it's to be seen.
  const pictures = [...papers.values()].map((material) => ({ material, map: material.map, sharp: 0, seenAt: new Set() }));
  const seen = (n, part) => part.traverse(({ material }) => pictures.find((picture) => picture.material === material)?.seenAt.add(n));
  seen(0, leaves[0].sides[0]);
  seen(LEAVES, leaves.at(-1).sides[1]);
  for (let n = 1; n < LEAVES; n++) for (const page of spread(n)) for (const part of [page.side, ...page.folds.map(({ group }) => group)]) seen(n, part);
  pictures.sort((a, b) => b.seenAt.has(ON_SHOW) - a.seenAt.has(ON_SHOW));

  place(0, 0);
  return {
    object,
    leaves: LEAVES,
    // Shut the book on its front cover to read it from the start, telling `on(what, kind)` as it goes:
    // a page beginning to `turn`, the book lying `open` at the pages with these `sounds`, a tab or a
    // page with something to `say`, a card that's had a `poke`, and `done`, past the back cover.
    begin(on) {
      tell = on;
      onShow = false;
      for (const page of pages) Object.assign(page, { pull: 0, was: 0, touched: false });
      turnTo(0);
    },
    // Lie open on show again.
    show() {
      tell = () => {};
      onShow = true;
      held = null;
      turned = ON_SHOW;
    },
    next: () => !held && turnTo(turned + 1),
    back: () => !held && turnTo(turned - 1),
    grab,
    // Slide the tab on the `left` or the right page lying open `by` this much of the way, back if it's
    // less than 0.
    pull(left, by) {
      const page = settled && spread(turned).find((shown) => shown.left === left);
      if (page && by) slide(page, page.pull + by);
    },
    // Everything on the pages lying open hops.
    cheer() {
      for (const mesh of pokeable.filter(shown)) mesh.userData.poke();
    },
    // How many leaves have been turned, from 0 with the front cover up to all of them with the back.
    get turned() {
      return turned;
    },
    get settled() {
      return settled;
    },
    update(t, dt) {
      const was = settled;
      settled = turnLeaves(dt);
      quiet = settled ? quiet + dt : 0;
      place(t, dt);
      if (!settled || was || opened === turned) return;
      opened = turned;
      tell('open', spread(turned).flatMap(({ opens }) => opens));
    },
    // Paint the next picture that isn't as sharp as it's wanted, sharper ones first, in pixels to a page's
    // width: `shown` for those on show, `rest` for the others, if they're wanted at all, and at least `open`
    // for those on the pages lying open and on either side of them. Returns its texture, or none once
    // they're all painted.
    paint({ shown = 800, rest = shown, open = 0 } = {}) {
      const wanted = ({ seenAt }) => Math.max(seenAt.has(ON_SHOW) ? shown : rest, [-1, 0, 1].some((by) => seenAt.has(turned + by)) ? open : 0);
      const next = pictures.find((picture) => picture.sharp < wanted(picture)) ?? pictures.find((picture) => wanted(picture) && picture.sharp > wanted(picture));
      if (!next) return;
      next.sharp = wanted(next);
      next.map.userData.paint(next.sharp);
      return next.map;
    },
    // Let go of every painted picture, to paint again when it's next needed.
    blank() {
      for (const picture of pictures) {
        if (picture.sharp) picture.map.userData.blank();
        picture.sharp = 0;
      }
    },
  };
}
