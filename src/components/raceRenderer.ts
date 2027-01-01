import * as T from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { characterModelUrl, type CharacterLook } from "@/lib/characters";
import { prepare, dress } from "./heroRig";
import {createTugGripPose} from "./tugGripPose";

// One offscreen WebGL atlas for the whole room. Only visible seats are registered.
// Flatten each rigid part once. The eyes, tails and expressions retain separate
// pivots so they can move independently without hundreds of draws per player.
const paint = new T.MeshLambertMaterial({ vertexColors: true });
const orb = new T.SphereGeometry(1, 9, 6);
function compact(rig: ReturnType<typeof prepare>) {
  const groups = new Map<
    T.Object3D,
    { points: number[]; normals: number[]; colors: number[]; indices: number[] }
  >();
  const relative = new T.Matrix4(),
    normal = new T.Matrix3(),
    v = new T.Vector3();
  rig.root.updateMatrixWorld(true);
  const remove: T.Mesh[] = [];
  rig.root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    remove.push(node);
    if (node.material.side === T.BackSide) return;
    let owner = node.parent;
    while (
      owner &&
      !/^(Head|Arm[LR]|Leg[LR]|Elbow[LR]|Forearm[LR]|Hand[LR]|Knee[LR]|Ankle[LR]|Wrist[LR]|Torso|Eyes|Ribbon[LR]|Mood_.*)$/.test(
        owner.name,
      )
    ) {
      if (!owner.visible) return;
      owner = owner.parent;
    }
    if (!owner) return;
    const geometry =
      node.geometry.attributes.position.count === 247 ? orb : node.geometry;
    const { position, normal: directions } = geometry.attributes;
    if (node.material.transparent) return;
    const color = node.material.color;
    relative.copy(owner.matrixWorld).invert().multiply(node.matrixWorld);
    normal.getNormalMatrix(relative);
    if (!groups.has(owner))
      groups.set(owner, { points: [], normals: [], colors: [], indices: [] });
    const part = groups.get(owner)!;
    const base = part.points.length / 3;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(relative);
      part.points.push(v.x, v.y, v.z);
      v.fromBufferAttribute(directions, i).applyNormalMatrix(normal);
      part.normals.push(v.x, v.y, v.z);
      const tint = geometry.attributes.color;
      if (tint)
        part.colors.push(
          color.r * tint.getX(i),
          color.g * tint.getY(i),
          color.b * tint.getZ(i),
        );
      else part.colors.push(color.r, color.g, color.b);
    }
    const ix = geometry.index;
    for (let i = 0; i < (ix?.count ?? position.count); i++)
      part.indices.push(base + (ix ? ix.getX(i) : i));
  });
  for (const mesh of remove) mesh.removeFromParent();
  const buffers: T.BufferGeometry[] = [];
  for (const [node, part] of groups) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(part.points, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(part.normals, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(part.colors, 3));
    geo.setIndex(part.indices);
    node.add(new T.Mesh(geo, paint));
    buffers.push(geo);
  }
  return () => buffers.forEach((geo) => geo.dispose());
}

const tile = 128,
  cols = 4,
  capacity = 16;
const models = new Map<string, Promise<GLTF>>();
const loader = new GLTFLoader();
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(32, 1, 0.1, 20);
const key = new T.DirectionalLight(0xffffff, 2.15);
key.position.set(2.5, 5, 4);
scene.add(key, new T.AmbientLight(0xffffff, 1.18));
let renderer: T.WebGLRenderer | undefined;
// A genuinely unsupported GPU should not trigger a WebGL creation attempt for
// every newly visible row. The existing picture and CSS motion remain usable.
let rendererUnavailable = false;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
type Slot = {
  target: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  draw: (now: number) => void;
  stale: boolean;
};
const active = new Set<Slot>();
let frame = 0,
  last = 0,
  offset = 0;
// Compact Everyone may have more than sixteen visible rows on a projector.
// Keep atlas work within a soft CPU budget on slower/software GPUs instead
// of letting a large batch monopolize the rank-animation/UI thread.
let tileCostMs = 0;
function schedule() {
  if (!frame && active.size && !document.hidden)
    frame = requestAnimationFrame(render);
}
function reset() {
  for (const slot of active) slot.stale = true;
  schedule();
}
reduced.addEventListener("change", reset);
document.addEventListener("visibilitychange", schedule);
function render(now: number) {
  frame = 0;
  const gl = renderer;
  if (!gl || !active.size || document.hidden) return;
  if (now - last < 42) {
    schedule();
    return;
  }
  last = now;
  const slots = [...active].filter((s) => s.stale || !reduced.matches);
  if (!slots.length) return;
  const crowded = slots.length > 10;
  const wanted = Math.min(slots.length, capacity,
    crowded && tileCostMs ? Math.max(2, Math.floor(20 / tileCostMs)) : capacity);
  const batch: Slot[] = [];
  const started = performance.now();
  gl.setScissorTest(true);
  for (let i = 0; i < wanted; i++) {
    // The first sample is uncalibrated; bound it too. At least two tiles
    // progress on each turn, preserving round-robin fairness.
    if (crowded && i >= 2 && performance.now() - started >= 18) break;
    const slot = slots[(offset + i) % slots.length];
    const x = (i % cols) * tile,
      y = Math.floor(i / cols) * tile;
    gl.setViewport(x, y, tile, tile);
    gl.setScissor(x, y, tile, tile);
    gl.clear(true, true, true);
    slot.draw(now);
    batch.push(slot);
  }
  offset = (offset + batch.length) % slots.length;
  batch.forEach(({ ctx, target }, i) => {
    ctx.clearRect(0, 0, tile, tile);
    ctx.drawImage(
      gl.domElement,
      (i % cols) * tile,
      (cols - 1 - Math.floor(i / cols)) * tile,
      tile,
      tile,
      0,
      0,
      tile,
      tile,
    );
    if (!target.dataset.ready) target.dataset.ready = "true";
  });
  const sample = (performance.now() - started) / Math.max(1, batch.length);
  tileCostMs = tileCostMs ? tileCostMs * 0.8 + sample * 0.2 : sample;
  if (!reduced.matches || slots.length > batch.length) schedule();
}
export function mount(
  target: HTMLCanvasElement,
  look: CharacterLook,
  rank: number,
  getEvent: () => string,
  podium: boolean,
  manual: () => string,
  tugGrip?:0|1,
) {
  if (rendererUnavailable) {
    target.dataset.failed = "true";
    return;
  }
  if (!renderer) {
    try {
      renderer = new T.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      renderer.setSize(tile * cols, tile * cols, false);
      renderer.setClearColor(0x000000, 0);
    } catch {
      renderer?.dispose();
      renderer = undefined;
      rendererUnavailable = true;
      target.dataset.failed = "true";
      return;
    }
  }
  const ctx = target.getContext("2d");
  if (!ctx) return;
  const url = characterModelUrl(look.characterId);
  if (!models.has(url)) models.set(url, loader.loadAsync(url));
  let closed = false,
    dispose: (() => void) | undefined;
  models
    .get(url)!
    .then((gltf) => {
      if (closed) return;
      const rig = prepare(gltf, true);
      const lips = rig.root.getObjectByName("Voice");
      if (lips) lips.visible = false;
      dress(rig, look, "Idle");
      // Hide held props before compact() reparents meshes to their arm bones.
      const grip=tugGrip===undefined?undefined:createTugGripPose(rig.root,tugGrip);
      const release = compact(rig);
      const mixer = new T.AnimationMixer(rig.root);
      const eyes = rig.root.getObjectByName("Eyes");
      const pivot = new T.Group();
      pivot.add(rig.root);
      const start = performance.now();
      let lastFrame = start,
        playing: T.AnimationAction | undefined,
        viewZ = 4.9,
        viewY = 1.23;
      let current = "", lastEvent = getEvent(), eventStart = start;
      const slot: Slot = {
        ctx,
        target,
        stale: true,
        draw(now) {
          const event = getEvent();
          if (event !== lastEvent) {
            lastEvent = event;
            eventStart = now;
          }
          const still = reduced.matches,
            t = (now - start) / 1000,
            phase = t + rank * 0.73;
          const delay =
            event === "Run"
              ? 0
              : podium
                ? (2 - rank) * 1.25
                : 0.15 + (rank % 5) * 0.27;
          const time = (now - eventStart) / 1000 - delay;
          const tap = manual();
          const duration =
            event === "Run"
              ? 2
              : event === "Top move"
                ? 3
                : event === "Cheer"
                  ? 1.5
                  : 1.2;
          const clip = still
            ? "Idle"
            : tap !== "Idle"
              ? tap
              : tugGrip!==undefined
                ? event
              : time >= 0 && time < duration * (podium ? 2 : 1)
                ? event
                : phase % 12 > 10.8
                  ? "Wave"
                  : "Idle";
          if (clip !== current || slot.stale) {
            if (still) mixer.stopAllAction();
            else playing?.fadeOut(0.14);
            // Cheer/Win normally jump with raised arms. Keep the grounded idle
            // body while tugging; dress still applies the happy/sad expression.
            const animation = gltf.animations.find((c) => c.name === (tugGrip!==undefined?"Idle":clip))!;
            playing = mixer.clipAction(animation).reset().fadeIn(0.14).play();
            if (clip === "Idle" && !still) playing.time = rank * 0.42;
            dress(rig, look, clip);
            current = clip;
            target.dataset.clip = clip;
          }
          slot.stale = false;
          const delta = Math.min(0.12, (now - lastFrame) * 0.001);
          lastFrame = now;
          if (still && playing) {
            playing.stopFading().setEffectiveWeight(1);
            playing.time = 0;
          }
          if(tugGrip!==undefined)pivot.rotation.y=tugGrip===0?.26:-.26;
          grip?.reset();
          mixer.update(still ? 0 : delta);
          grip?.apply();
          if (eyes)
            eyes.scale.y = still
              ? 1
              : T.MathUtils.clamp(Math.abs((phase % 3.7) - 3.46) * 10, 0.06, 1);
          pivot.rotation.y = tugGrip!==undefined?(tugGrip===0?.26:-.26):
            clip === "Run" ? 1.18 : still ? 0 : 0.22 * Math.sin(phase * 1.6);
          pivot.position.y = still ? 0 : 0.025 * Math.sin(phase * 3.2);
          const jump = ["Top move", "Win", "Cheer", "Backflip"].includes(clip);
          viewZ = T.MathUtils.damp(
            viewZ,
            clip === "Backflip" ? 6.35 : jump ? 5.76 : 4.9,
            13,
            delta,
          );
          viewY = T.MathUtils.damp(viewY, jump ? 1.44 : 1.23, 13, delta);
          camera.position.set(0, viewY, viewZ);
          scene.add(pivot);
          renderer!.render(scene, camera);
          scene.remove(pivot);
        },
      };
      active.add(slot);
      schedule();
      dispose = () => {
        active.delete(slot);
        mixer.stopAllAction();
        mixer.uncacheRoot(rig.root);
        release();
      };
    })
    .catch(() => {
      models.delete(url);
      target.dataset.failed = "true";
    });
  return () => {
    closed = true;
    dispose?.();
    delete target.dataset.ready;
    delete target.dataset.clip;
  };
}
