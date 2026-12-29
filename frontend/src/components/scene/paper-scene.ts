import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const INDIGO = "#3450d8";
const BRASS = "#d8a745";
const PLUM = "#c0479a";
const GREEN = "#12a875";

const PAGE = { width: 3.1, height: 4, top: 1.45, left: -1.15 };
/** The lines being written: whose cursor, how long, and which row. A story of three people on one page. */
const LINES = [
  { row: 0, width: 1.5, height: 0.2, color: "#1a2670", writer: 0 },
  { row: 1.25, width: 2.3, height: 0.09, color: "#94a3b8", writer: 0 },
  { row: 1.95, width: 2.05, height: 0.09, color: "#94a3b8", writer: 1 },
  { row: 2.65, width: 2.25, height: 0.09, color: "#94a3b8", writer: 2 },
  { row: 3.75, width: 1.1, height: 0.15, color: "#1a2670", writer: 1 },
  { row: 4.65, width: 2.1, height: 0.09, color: "#94a3b8", writer: 1 },
  { row: 5.35, width: 2.3, height: 0.09, color: "#94a3b8", writer: 2 },
  { row: 6.05, width: 1.4, height: 0.09, color: "#94a3b8", writer: 0 },
];
const WRITERS = [INDIGO, GREEN, PLUM];
const CYCLE = 15;
const LINE_TIME = 1.35;

const ease = (t: number) => 1 - (1 - t) ** 3;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function slab(w: number, h: number, r: number, depth: number, bevel: number) {
  const geometry = new THREE.ExtrudeGeometry(roundedRect(w, h, r), { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
  return geometry.translate(0, 0, -depth / 2);
}

function pointer() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.05, -0.5).lineTo(0.17, -0.37).lineTo(0.37, -0.36).closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 4 });
}

const BEND = 0.55;
/** Long enough to leave the picture at both ends. */
const REACH = 16;

/** One bent rail of the logo: up the left side, round the corner, along the top. */
class Rail extends THREE.Curve<THREE.Vector3> {
  getPoint(t: number, out = new THREE.Vector3()) {
    if (t < 0.05) return out.set(0, -REACH + (t / 0.05) * (REACH - BEND), 0);
    if (t > 0.95) return out.set(BEND + ((t - 0.95) / 0.05) * (REACH - BEND), 0, 0);
    const angle = Math.PI - ((t - 0.05) / 0.9) * (Math.PI / 2);
    return out.set(BEND + Math.cos(angle) * BEND, -BEND + Math.sin(angle) * BEND, 0);
  }
  /** Spends nearly every segment on the corner, which is the only part that needs them. */
  getPointAt(u: number, out?: THREE.Vector3) {
    return this.getPoint(u, out);
  }
  getTangentAt(u: number, out = new THREE.Vector3()) {
    if (u <= 0.05) return out.set(0, 1, 0);
    if (u >= 0.95) return out.set(1, 0, 0);
    const angle = Math.PI - ((u - 0.05) / 0.9) * (Math.PI / 2);
    return out.set(Math.sin(angle), -Math.cos(angle), 0);
  }
}

/**
 * Three people's cursors writing on one floating page, in front of the logo's metal rails.
 * Returns a function that stops it and frees the graphics memory. Throws if WebGL is unavailable.
 */
export function startPaperScene(canvas: HTMLCanvasElement, { still, lift = 0 }: { still: boolean; lift?: number }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const environment = new THREE.PMREMGenerator(renderer);
  const room = environment.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.55;

  const key = new THREE.DirectionalLight("#ffffff", 2.4);
  key.position.set(-4, 6, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  const blue = new THREE.PointLight("#3b6cff", 60, 20);
  blue.position.set(5, 3, 3);
  const pink = new THREE.PointLight("#e04fae", 26, 16);
  pink.position.set(-4, -4, 3);
  scene.add(key, blue, pink);

  const world = new THREE.Group();
  world.position.y = lift;
  scene.add(world);
  const metal = (color: string) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.24, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // The rails, three to a colour, stepping back into the distance.
  const bar = new THREE.TubeGeometry(new Rail(), 60, 0.075, 16, false);
  const rails = [INDIGO, BRASS, PLUM].map((color, band) => {
    const group = new THREE.Group();
    const material = metal(color);
    for (let i = 0; i < 3; i++) {
      const at = band * 0.95 + i * 0.27;
      add(group, bar, material).position.set(-2.5 + at, 2.6 - at, -1.5 + band * 0.18);
    }
    world.add(group);
    return group;
  });

  // Two loose sheets behind the page being written.
  const sheet = slab(PAGE.width, PAGE.height, 0.2, 0.03, 0.02);
  const backs = ["#b9c7ff", "#f2dcaa"].map((color, i) => {
    const mesh = add(world, sheet, new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.3 }));
    mesh.position.z = -0.5 + i * 0.22;
    return mesh;
  });

  const page = new THREE.Group();
  world.add(page);
  add(page, sheet, new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.42, clearcoat: 0.35, emissive: "#ffffff", emissiveIntensity: 0.12 }));
  const lines = LINES.map(({ row, width, height, color }) => {
    // Grows from its left edge, like typing.
    const geometry = slab(width, height, height / 2.2, 0.015, 0.008).translate(width / 2, 0, 0);
    const mesh = add(page, geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    mesh.position.set(PAGE.left, PAGE.top - row * 0.42, 0.05);
    return mesh;
  });
  const arrow = pointer();
  const cursors = WRITERS.map((color, i) => {
    const mesh = add(page, arrow, metal(color));
    (mesh.material as THREE.MeshPhysicalMaterial).metalness = 0.25;
    mesh.position.set([1.75, -1.7, 1.5][i], [1.2, -0.3, -1.5][i], 0.5);
    return mesh;
  });
  const dot = add(world, new THREE.SphereGeometry(0.3, 40, 28), metal(GREEN));

  const target = new THREE.Vector2();
  const look = new THREE.Vector2();
  const point = new THREE.Vector3();

  function draw(time: number, delta: number) {
    const t = still ? 11.4 : time % CYCLE;
    const leaving = ease(clamp((t - (CYCLE - 1.1)) / 1));
    LINES.forEach(({ writer }, i) => {
      const progress = ease(clamp((t - 0.4 - i * LINE_TIME) / LINE_TIME));
      lines[i].scale.x = Math.max(0.001, progress * (1 - leaving));
      lines[i].visible = lines[i].scale.x > 0.01;
      if (progress > 0 && progress < 1) {
        point.set(PAGE.left + LINES[i].width * progress + 0.08, lines[i].position.y + 0.02, 0.24);
        cursors[writer].position.lerp(point, still ? 1 : 1 - Math.exp(-delta * 11));
      }
    });
    cursors.forEach((cursor, i) => {
      const writing = LINES.some((l, n) => l.writer === i && t > 0.4 + n * LINE_TIME && t < 0.4 + (n + 1) * LINE_TIME);
      if (writing) return;
      // Resting: drift beside the page.
      point.set([1.8, -1.95, 1.65][i], [1.1, -0.5, -1.35][i] + Math.sin(time * 0.9 + i * 2) * 0.14, 0.55);
      cursor.position.lerp(point, still ? 1 : 1 - Math.exp(-delta * 2.2));
    });

    look.lerp(target, 1 - Math.exp(-delta * 4));
    world.rotation.set(0.06 + look.y * 0.12, -0.42 + look.x * 0.22 + Math.sin(time * 0.35) * 0.05, 0.05);
    page.position.y = Math.sin(time * 0.8) * 0.06;
    backs.forEach((mesh, i) => {
      const side = i ? 1 : -1;
      mesh.rotation.z = side * (0.1 + Math.sin(time * 0.5 + i) * 0.025);
      mesh.position.x = side * 0.18;
      mesh.position.y = Math.sin(time * 0.7 + i * 1.6) * 0.07;
    });
    rails.forEach((group, i) => { group.position.z = Math.sin(time * 0.6 + i * 0.9) * 0.12; });
    dot.position.set(2.45 + Math.cos(time * 0.5) * 0.16, -1.7 + Math.sin(time * 0.9) * 0.14, 0.7);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keeps the whole page in view in wide and in tall panels.
    camera.position.set(0, 0, (lift ? 13.6 : 10.4) / Math.min(1, camera.aspect * 1.05));
    camera.updateProjectionMatrix();
    if (!frame) draw(elapsed, 0);
  }

  let frame = 0;
  let last = 0;
  let elapsed = 0;
  let onScreen = true;
  const loop = (now: number) => {
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += delta;
    draw(elapsed, delta);
    frame = requestAnimationFrame(loop);
  };
  /** Runs only while someone can see it. */
  function update() {
    const run = !still && onScreen && !document.hidden;
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const onMove = (e: PointerEvent) => target.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  const sizes = new ResizeObserver(resize);
  const views = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); });
  sizes.observe(canvas);
  views.observe(canvas);
  document.addEventListener("visibilitychange", update);
  if (!still) window.addEventListener("pointermove", onMove, { passive: true });
  resize();
  update();

  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    views.disconnect();
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("pointermove", onMove);
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    key.dispose();
    room.dispose();
    environment.dispose();
    renderer.dispose();
  };
}
