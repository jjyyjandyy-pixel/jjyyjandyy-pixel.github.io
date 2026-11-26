// Rachel World's arc menu, with the original dot colors, spacing and scramble.
const PIXEL_STEP = 2;
const SCRAMBLE_POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&/=+*";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const signal = getComputedStyle(document.documentElement).getPropertyValue("--signal-rgb").trim();
const [red, green, blue] = (signal || "255 26 0").split(/\s+/).map(Number);

function drawWord(reg, text) {
  const { off, o, c2, cv2, font, h } = reg;
  o.clearRect(0, 0, off.width, off.height);
  o.font = font;
  o.textBaseline = "middle";
  o.fillStyle = "#fff";
  o.fillText(text, 4, h / 2);
  const d = o.getImageData(0, 0, off.width, off.height).data;
  c2.clearRect(0, 0, cv2.width, cv2.height);
  for (let y = 0; y < off.height; y += PIXEL_STEP) {
    for (let x = 0; x < off.width; x += PIXEL_STEP) {
      if (d[(y * off.width + x) * 4 + 3] > 110) {
        const hot = Math.random() < 0.13;
        const glow = 0.86 + Math.random() * 0.14;
        c2.fillStyle = hot
          ? `rgb(${red},${(130 * glow) | 0},${(104 * glow) | 0})`
          : `rgb(${(red * glow) | 0},${(green * glow) | 0},${(blue * glow) | 0})`;
        c2.fillRect(x, y, 1, 1);
      }
    }
  }
}

function pixelizeMenu(target) {
  const title = target.querySelector(".menu-title") ?? target;
  const label = title.querySelector(".menu-label");
  const off = document.createElement("canvas");
  const cv2 = document.createElement("canvas");
  const o = off.getContext("2d", { willReadFrequently: true });
  const c2 = cv2.getContext("2d");
  if (!o || !c2) return;
  const reg = { text: label.textContent, off, o, cv2, c2, timer: null };

  function drawAtSize() {
    const style = getComputedStyle(label);
    const fs = parseFloat(style.fontSize);
    const font = `700 ${fs}px ${style.fontFamily}`;
    if (reg.font === font) return;
    clearInterval(reg.timer);
    reg.font = font;
    o.font = font;
    const w = Math.ceil(o.measureText(reg.text).width * 1.15) + 10;
    const h = Math.ceil(fs * 1.3);
    off.width = cv2.width = w;
    off.height = cv2.height = reg.h = h;
    drawWord(reg, reg.text);
  }

  drawAtSize();
  cv2.setAttribute("aria-hidden", "true");
  title.appendChild(cv2);
  title.classList.add("pixelized");
  new ResizeObserver(drawAtSize).observe(label);

  function scramble() {
    if (reducedMotion.matches) return;
    clearInterval(reg.timer);
    const steps = 22;
    let i = 0;
    reg.timer = setInterval(() => {
      const p = ++i / steps;
      if (p >= 1) {
        clearInterval(reg.timer);
        drawWord(reg, reg.text);
        return;
      }
      const scrambled = [...reg.text].map((ch, index) =>
        ch === " " || index / reg.text.length < p * 1.25
          ? ch
          : SCRAMBLE_POOL[(Math.random() * SCRAMBLE_POOL.length) | 0]
      ).join("");
      drawWord(reg, scrambled);
    }, 55);
  }
  function restore() {
    clearInterval(reg.timer);
    drawWord(reg, reg.text);
  }
  target.addEventListener("mouseenter", scramble);
  target.addEventListener("mouseleave", restore);
  target.addEventListener("focus", scramble);
  target.addEventListener("blur", restore);
}

await document.fonts.ready;
document.querySelectorAll(".hero-actions .menu-row, [data-pixel-title]").forEach(pixelizeMenu);
