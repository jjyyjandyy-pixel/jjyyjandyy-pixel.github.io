import { makeShoe } from "./shoe.js";

const stage = document.querySelector("[data-stage]");
const viewport = stage.querySelector(".stage-viewport");
const caption = stage.querySelector(".stage-caption");
const canvas = viewport.querySelector("canvas");
const poster = stage.querySelector("img");
const hint = stage.querySelector("#stage-hint");
const soleToggle = stage.querySelector("[data-sole-toggle]");
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const coarsePointer = matchMedia("(pointer: coarse)");
const initialRotation = [0.15, 0.27, -0.085];
const soleRotation = [-1.22, 0.45, -0.085];
const entranceDuration = 2400;
let setRotation;

function showPoster(sole) {
  poster.src = sole ? "/shoe-sole.webp" : "/shoe.webp";
}

soleToggle.addEventListener("click", () => {
  const sole = soleToggle.getAttribute("aria-pressed") !== "true";
  soleToggle.setAttribute("aria-pressed", String(sole));
  if (setRotation) setRotation(sole ? soleRotation : initialRotation);
  else showPoster(sole);
});
caption.hidden = false;
const contextAttributes = { alpha: true, antialias: !coarsePointer.matches, powerPreference: "low-power" };

function studioLighting(THREE, renderer) {
  const width = coarsePointer.matches ? 128 : 256;
  const height = width / 2;
  const pixels = new Uint16Array(width * height * 4);
  const panels = [
    { center: -1.85, elevation: 0.58, width: 0.49, height: 0.29, light: 5.8, color: [1, 0.91, 0.83] },
    { center: 1.09, elevation: 0.38, width: 0.23, height: 0.74, light: 4.6, color: [0.81, 0.87, 1] },
    { center: -0.33, elevation: 1.12, width: 0.63, height: 0.2, light: 2.9, color: [1, 0.99, 0.96] },
  ];
  const half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < height; y++) {
    const elevation = (y / height - 0.5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const azimuth = (x / width - 0.5) * Math.PI * 2;
      const color = [0.17, 0.16, 0.16];
      for (const panel of panels) {
        const horizontal = Math.abs(azimuth - panel.center) / panel.width;
        const vertical = Math.abs(elevation - panel.elevation) / panel.height;
        const edge = Math.max(horizontal, vertical);
        const light = Math.min(1, Math.max(0, (1 - edge) * 5)) * panel.light;
        for (let i = 0; i < color.length; i++) color[i] += light * panel.color[i];
      }
      const index = (y * width + x) * 4;
      pixels.set([...color.map(half), half(1)], index);
    }
  }
  const panorama = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  panorama.mapping = THREE.EquirectangularReflectionMapping;
  panorama.needsUpdate = true;
  const filter = new THREE.PMREMGenerator(renderer);
  const environment = filter.fromEquirectangular(panorama);
  panorama.dispose();
  filter.dispose();
  return environment;
}

function mount(THREE, renderer) {
  const { Scene, PerspectiveCamera, HemisphereLight, DirectionalLight } = THREE;
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.set(0, 0.83, 6.35);
  camera.lookAt(0, 0.10, 0);

  const environment = studioLighting(THREE, renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.88;
  scene.add(new HemisphereLight(0xffe5d2, 0x6d4650, 1.1));
  const key = new DirectionalLight(0xffebe1, 1.55);
  key.position.set(-3.8, 5.1, 4.7);
  scene.add(key);
  const rim = new DirectionalLight(0xe7ecff, 1.25);
  rim.position.set(3.6, 2.1, -3.2);
  scene.add(rim);

  const shoe = makeShoe(THREE);
  shoe.rotation.set(...initialRotation);
  scene.add(shoe);

  let pendingFrame = 0;
  let drag = null;
  let visible = true;
  let entrance = !motionPreference.matches;
  let entranceStart;

  function paint(time) {
    pendingFrame = 0;
    if (!visible) return;
    if (entrance) {
      entranceStart ??= time;
      const progress = Math.min((time - entranceStart) / entranceDuration, 1);
      const sweep = Math.sin(Math.PI * progress) ** 2;
      const [pitch, yaw, roll] = initialRotation;
      shoe.rotation.set(pitch - .16 * sweep, yaw + .52 * sweep, roll);
      entrance = progress < 1;
    }
    renderer.render(scene, camera);
    if (entrance) schedule();
  }

  function schedule() {
    if (visible && !pendingFrame) pendingFrame = requestAnimationFrame(paint);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const maximumRatio = coarsePointer.matches ? 1 : 1.5;
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio || 1, maximumRatio));
    schedule();
  }

  const resizeObserver = new ResizeObserver(resize);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  });
  const events = new AbortController();

  setRotation = (rotation) => {
    entrance = false;
    shoe.rotation.set(...rotation);
    schedule();
  };
  if (soleToggle.getAttribute("aria-pressed") === "true") setRotation(soleRotation);

  function rotate(yaw, pitch) {
    entrance = false;
    soleToggle.setAttribute("aria-pressed", "false");
    shoe.rotation.y = (shoe.rotation.y + yaw) % (Math.PI * 2);
    shoe.rotation.x = Math.max(-1.38, Math.min(1.32, shoe.rotation.x + pitch));
    schedule();
  }

  viewport.addEventListener("pointerdown", (event) => {
    if (drag || event.button !== 0) return;
    entrance = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    viewport.setPointerCapture(event.pointerId);
  }, { signal: events.signal });

  viewport.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    rotate((event.clientX - drag.x) * 0.011, (event.clientY - drag.y) * 0.008);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }, { signal: events.signal });

  viewport.addEventListener("lostpointercapture", () => { drag = null; }, { signal: events.signal });

  const rotationKeys = new Map([
    ["ArrowLeft", [-0.19, 0]], ["ArrowRight", [0.19, 0]],
    ["ArrowUp", [0, -0.12]], ["ArrowDown", [0, 0.12]],
  ]);
  viewport.addEventListener("keydown", (event) => {
    const rotation = rotationKeys.get(event.key);
    if (!rotation) return;
    event.preventDefault();
    rotate(...rotation);
  }, { signal: events.signal });

  function fallback() {
    events.abort();
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    cancelAnimationFrame(pendingFrame);
    environment.dispose();
    renderer.dispose();
    const materials = new Set();
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) materials.add(object.material);
    });
    for (const material of materials) material.dispose();
    showFallback();
  }

  canvas.addEventListener("webglcontextlost", fallback, { once: true });
  viewport.hidden = false;
  resize();
  renderer.render(scene, camera);
  stage.dataset.stage = "ready";
  stage.dataset.renderer = "webgl";
  hint.hidden = false;
  resizeObserver.observe(viewport);
  visibilityObserver.observe(viewport);
}

function showFallback(animate = false) {
  setRotation = undefined;
  viewport.hidden = true;
  hint.hidden = true;
  stage.dataset.stage = "fallback";
  const sole = soleToggle.getAttribute("aria-pressed") === "true";
  if (animate && !sole && !motionPreference.matches) {
    poster.src = "/shoe-turn.webp";
  } else {
    showPoster(sole);
  }
}

async function start() {
  let renderer;
  try {
    stage.dataset.stage = "loading";
    const context = canvas.getContext("webgl2", contextAttributes);
    if (!context) {
      showFallback(true);
      return;
    }
    const THREE = await import("./vendor/three.module.min.js");
    renderer = new THREE.WebGLRenderer({ canvas, context, ...contextAttributes });
    renderer.setClearColor(0x000000, 0);
    mount(THREE, renderer);
  } catch (error) {
    renderer?.dispose();
    showFallback(true);
    console.warn("The interactive stage could not be started.", error);
  }
}

if (navigator.connection?.saveData) {
  stage.dataset.stage = "reduced";
} else {
  const nearViewport = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    start();
  }, { rootMargin: "80px" });
  nearViewport.observe(stage);
}
