import * as T from "three";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import { characterModelUrl, type CharacterLook } from "@/lib/characters";
import { prepare, dress } from "./heroRig";

// One offscreen WebGL atlas for the whole room. Only visible seats are registered.
// Flatten each rigid part once. The eyes, tails and expressions retain separate
// pivots so they can move independently without hundreds of draws per player.
const paint = new T.MeshToonMaterial({ vertexColors: true });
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
      !/^(Head|Arm[LR]|Leg[LR]|Torso|Eyes|Ribbon[LR]|Mood_.*)$/.test(owner.name)
    ) {
      if (!owner.visible) return;
      owner = owner.parent;
    }
    if (!owner) return;
    const geometry =
      node.geometry.attributes.position.count === 247 ? orb : node.geometry;
    const { position, normal: directions } = geometry.attributes;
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
      part.colors.push(color.r, color.g, color.b);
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
  const batch = Array.from(
    { length: Math.min(slots.length, capacity) },
    (_, i) => slots[(offset + i) % slots.length],
  );
  offset = (offset + batch.length) % slots.length;
  gl.setScissorTest(true);
  batch.forEach((slot, i) => {
    const x = (i % cols) * tile,
      y = Math.floor(i / cols) * tile;
    gl.setViewport(x, y, tile, tile);
    gl.setScissor(x, y, tile, tile);
    gl.clear(true, true, true);
    slot.draw(now);
  });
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
  if (!reduced.matches || slots.length > capacity) schedule();
}
export function mount(
  target: HTMLCanvasElement,
  look: CharacterLook,
  rank: number,
  event: string,
  podium: boolean,
  manual: () => string,
) {
  const ctx = target.getContext("2d");
  if (!ctx) return;
  if (!renderer) {
    renderer = new T.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    renderer.setSize(tile * cols, tile * cols, false);
    renderer.setClearColor(0x000000, 0);
  }
  const url = characterModelUrl(look.characterId);
  if (!models.has(url)) models.set(url, loader.loadAsync(url));
  let closed = false,
    dispose: (() => void) | undefined;
  models
    .get(url)!
    .then((gltf) => {
      if (closed) return;
      const rig = prepare(gltf);
      dress(rig, look, "Idle");
      const release = compact(rig);
      const mixer = new T.AnimationMixer(rig.root);
      const eyes = rig.root.getObjectByName("Eyes");
      const pivot = new T.Group();
      pivot.add(rig.root);
      const start = performance.now();
      let current = "",
        since = start;
      const slot: Slot = {
        ctx,
        target,
        stale: true,
        draw(now) {
          const still = reduced.matches,
            t = (now - start) / 1000,
            phase = t + rank * 0.73;
          const delay =
            event === "Run"
              ? 0
              : podium
                ? (2 - rank) * 1.25
                : 0.15 + (rank % 5) * 0.27;
          const time = t - delay;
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
              : time >= 0 && time < duration * (podium ? 2 : 1)
                ? event
                : phase % 12 > 10.8
                  ? "Wave"
                  : "Idle";
          if (clip !== current || slot.stale) {
            mixer.stopAllAction();
            const animation = gltf.animations.find((c) => c.name === clip)!;
            mixer.clipAction(animation).reset().play();
            dress(rig, look, clip);
            current = clip;
            since = now;
            target.dataset.clip = clip;
          }
          slot.stale = false;
          mixer.setTime(
            still
              ? 0
              : (now - since) / 1000 + (clip === "Idle" ? rank * 0.42 : 0),
          );
          if (eyes)
            eyes.scale.y = still
              ? 1
              : T.MathUtils.clamp(Math.abs((phase % 3.7) - 3.46) * 10, 0.06, 1);
          pivot.rotation.y =
            clip === "Run" ? 1.18 : still ? 0 : 0.22 * Math.sin(phase * 1.6);
          pivot.position.y = still ? 0 : 0.025 * Math.sin(phase * 3.2);
          const jump = ["Top move", "Win", "Cheer", "Backflip"].includes(clip);
          camera.position.set(
            0,
            jump ? 1.44 : 1.23,
            clip === "Backflip" ? 6.35 : jump ? 5.66 : 4.75,
          );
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
