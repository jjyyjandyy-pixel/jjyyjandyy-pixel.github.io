const explorer = document.querySelector("[data-city-explorer]");
if (explorer) mountCityStage(explorer);

async function mountCityStage(wrapper) {
  const stage = wrapper.querySelector(".city-stage");
  const canvas = stage?.querySelector("canvas");
  const poster = stage?.querySelector(".city-stage-poster img");
  const picker = wrapper.querySelector("[data-city-picker]");
  const openLink = wrapper.querySelector("[data-city-open]");
  let cities;
  try {
    cities = JSON.parse(document.querySelector("#city-art-data")?.textContent || "[]");
  } catch {
    return;
  }
  if (!stage || !canvas || !cities.length) return;

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const wrap = (value) => ((value + cities.length / 2) % cities.length + cities.length) % cities.length - cities.length / 2;
  const indexOf = (value) => ((Math.round(value) % cities.length) + cities.length) % cities.length;
  let selected = -1, position = 0, target = 0, frame = 0, lastTime = 0;
  let visible = true, contextLost = false, failed = false, drag = null;
  let ignoreClickUntil = 0, wheelTimer = 0, cardPixels = 220;
  let renderer, scene, camera, meshes, raycaster, pointer;
  let cardHeight = 3.8;
  canvas.hidden = true;
  canvas.tabIndex = -1;
  canvas.style.touchAction = "pan-y";
  stage.dataset.state = "fallback";

  function publish(index, notify = true) {
    if (index === selected) return;
    selected = index;
    const city = cities[index];
    for (const [selector, value] of [
      ["[data-city-name]", city.name], ["[data-city-country]", city.country],
      ["[data-city-count]", city.countLabel || String(city.count)],
      ["[data-city-position]", `${String(index + 1).padStart(2, "0")} / ${String(cities.length).padStart(2, "0")}`],
    ]) {
      const node = wrapper.querySelector(selector);
      if (node) node.textContent = value || "";
    }
    if (picker) picker.value = city.cityEn;
    if (poster) {
      poster.src = city.image;
      poster.alt = city.name;
    }
    if (openLink) {
      openLink.href = `#city-${city.id}`;
      openLink.dataset.city = city.cityEn;
      openLink.textContent = city.linkLabel;
    }
    canvas.setAttribute("aria-label", city.name);
    wrapper.style.setProperty("--city-cover", `url("${city.image}")`);
    if (notify) wrapper.dispatchEvent(new CustomEvent("city-stage-select", {
      bubbles: true, detail: { cityEn: city.cityEn, id: city.id },
    }));
  }

  function openCity() {
    const city = cities[selected];
    wrapper.dispatchEvent(new CustomEvent("city-stage-open", {
      bubbles: true, detail: { cityEn: city.cityEn, id: city.id },
    }));
  }

  function requestPaint() {
    if (!frame && renderer && visible && !document.hidden && !contextLost && !failed) {
      frame = requestAnimationFrame(paint);
    }
  }

  function go(index) {
    if (index < 0) return;
    clearTimeout(wheelTimer);
    wheelTimer = 0;
    target = Math.round(target) + wrap(index - Math.round(target));
    if (motion.matches || !renderer || contextLost || failed) {
      position = target;
      publish(indexOf(position));
    }
    requestPaint();
  }

  publish(0, false);
  wrapper.querySelector("[data-city-prev]")?.addEventListener("click", () => go(indexOf(target - 1)));
  wrapper.querySelector("[data-city-next]")?.addEventListener("click", () => go(indexOf(target + 1)));
  picker?.addEventListener("change", () => go(cities.findIndex((city) => city.cityEn === picker.value)));
  wrapper.addEventListener("city-stage-set", (event) => {
    go(cities.findIndex((city) => city.cityEn === event.detail?.cityEn));
  });
  openLink?.addEventListener("click", (event) => { event.preventDefault(); openCity(); }, { capture: true });
  wrapper.addEventListener("keydown", (event) => {
    if (event.target.closest("select, input, textarea") || event.altKey || event.ctrlKey || event.metaKey) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (delta) {
      event.preventDefault();
      go(indexOf(target + delta));
    }
  });

  function fallback() {
    failed = true;
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    stage.dataset.state = "fallback";
    position = target = Math.round(target);
    publish(indexOf(position));
  }

  let THREE;
  try {
    THREE = await import("./vendor/three.module.min.js");
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
    camera.position.z = 7;
    raycaster = new THREE.Raycaster();
    pointer = new THREE.Vector2();
  } catch {
    fallback();
    return;
  }

  const geometry = new THREE.PlaneGeometry(0.75, 1);
  const loader = new THREE.TextureLoader();
  const textures = new Map(), loading = new Set(), unavailable = new Set();
  meshes = cities.map((city, index) => {
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.index = index;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  function loadTexture(index) {
    if (textures.has(index) || loading.has(index) || unavailable.has(index)) return;
    loading.add(index);
    loader.load(cities[index].image, (texture) => {
      loading.delete(index);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      textures.set(index, texture);
      meshes[index].material.map = texture;
      meshes[index].material.needsUpdate = true;
      requestPaint();
    }, undefined, () => {
      loading.delete(index);
      unavailable.add(index);
      requestPaint();
    });
  }

  function paint(time) {
    frame = 0;
    if (!visible || document.hidden || contextLost || failed) return;
    const delta = Math.min(50, lastTime ? time - lastTime : 16.67);
    lastTime = time;
    if (!drag) position += (target - position) * (motion.matches ? 1 : 1 - Math.pow(0.88, delta / 16.67));
    const settling = Math.abs(target - position) > 0.002;
    if (!settling && !drag) position = target;
    const nearest = indexOf(position);
    loadTexture(nearest);
    for (let offset = 1; offset <= 5; offset++) {
      loadTexture(indexOf(nearest + offset));
      loadTexture(indexOf(nearest - offset));
    }
    for (let index = 0; index < meshes.length; index++) {
      const mesh = meshes[index], distance = wrap(index - position), amount = Math.abs(distance);
      mesh.visible = amount < 4.6 && textures.has(index);
      if (!mesh.visible) continue;
      const side = Math.sign(distance);
      const spacing = side * (1 - Math.pow(0.62, amount)) / (1 - 0.62);
      mesh.position.set(spacing * cardHeight * 0.75 * 0.66, 0, -Math.min(amount, 5) * 0.32);
      mesh.rotation.y = -side * Math.min(amount, 1) * THREE.MathUtils.degToRad(42);
      mesh.scale.setScalar(cardHeight * (0.66 + 0.34 * Math.exp(-1.8 * amount)));
      mesh.material.opacity = Math.min(1, 4.6 - amount);
      mesh.renderOrder = 100 - Math.round(amount * 10);
    }
    if (!drag && !wheelTimer && Math.abs(target - position) < 0.025) publish(nearest);
    try {
      renderer.render(scene, camera);
      const ready = textures.has(nearest);
      canvas.hidden = !ready;
      stage.dataset.state = ready ? "ready" : "fallback";
    } catch {
      fallback();
    }
    if (settling) requestPaint();
  }

  function resize() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height || contextLost || failed) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const viewHeight = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    cardHeight = Math.min(viewHeight * 0.86, viewHeight * camera.aspect * 0.86 / 0.75);
    cardPixels = cardHeight / viewHeight * height * 0.75;
    requestPaint();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    clearTimeout(wheelTimer);
    wheelTimer = 0;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, position, horizontal: false };
    target = position;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 6) ignoreClickUntil = performance.now() + 400;
    if (!drag.horizontal && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) drag.horizontal = true;
    if (!drag.horizontal) return;
    event.preventDefault();
    stage.classList.add("dragging");
    position = target = drag.position - dx / (cardPixels * 0.72);
    requestPaint();
  });
  function release(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    drag = null;
    stage.classList.remove("dragging");
    target = Math.round(position);
    requestPaint();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("click", (event) => {
    if (performance.now() < ignoreClickUntil || stage.dataset.state !== "ready") return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(meshes.filter((mesh) => mesh.visible && mesh.material.opacity > 0.5))[0];
    if (!hit) return;
    const index = hit.object.userData.index;
    if (index === selected && Math.abs(target - position) < 0.025) openCity();
    else go(index);
  });
  stage.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    target += event.deltaX / (cardPixels * 0.72);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelTimer = 0; target = Math.round(target); requestPaint(); }, 120);
    requestPaint();
  }, { passive: false });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    stage.dataset.state = "fallback";
  });
  canvas.addEventListener("webglcontextrestored", () => { contextLost = false; resize(); });
  motion.addEventListener("change", () => { if (motion.matches) position = target; requestPaint(); });
  document.addEventListener("visibilitychange", () => {
    lastTime = 0;
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else requestPaint();
  });
  new ResizeObserver(resize).observe(stage);
  if ("IntersectionObserver" in window) new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    lastTime = 0;
    if (!visible) { cancelAnimationFrame(frame); frame = 0; }
    else requestPaint();
  }, { rootMargin: "120px" }).observe(stage);
  resize();
}
