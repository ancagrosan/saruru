const canvas = document.getElementById("salt");
const ctx = canvas.getContext("2d");
const hand = document.getElementById("hand");
const TAU = Math.PI * 2;

// Culorile sunt preluate din main.css.
const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(name).trim();

const COLORS = {
  bg: color("--blue"),
  deep: color("--blue-dark"),
  salt: color("--salt"),
};

const LAYOUT = {
  wide: {
    tipX: 0.72,
    tipY: 0.34,
    waterTop: 0.82,
    fadeFrom: 0.3,
    fadeTo: 0.68,
    handWidth: [0.34, 520],
    handRange: 1,
  },
  narrow: {
    tipX: 0.42,
    tipY: 0.5,
    waterTop: 0.8,
    fadeFrom: 0.2,
    fadeTo: 0.6,
    handWidth: [1.05, 460],
    handRange: 0.7,
  },
};

// Dimensiunile viewBox-ului noului SVG.
// Punctul de plecare al sării este în zona vârfului degetelor.
const HAND = {
  width: 1772.06,
  height: 435.97,
  tip: { x: 14.56, y: 320.8 },
  top: 15,
};

const CONFIG = {
  startDelaySeconds: 0.9,
  rampSeconds: 0.5,
  grainsPerFrame: 12,
  gravity: 0.35,
  maxFallSpeed: 13,
  fan: 0.8,
  drift: -0.3,
  rippleChance: 0.005,
  maxRipples: 14,
  rippleSeconds: 2.6,
  fadeRange: 0.6,
};

let width, height, layout, tipX, tipY, waterTop, handTravel;
let grains = [];
let ripples = [];
let handProgress = 0;
let fadeProgress = 0;
let elapsed = 0;
let lastTime = 0;
let rafId = 0;

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

const ease = (t) => t * t * (3 - 2 * t);

/* ---------- Layout ---------- */

function handScale() {
  const [fraction, max] = layout.handWidth;
  return Math.min(width * fraction, max) / HAND.width;
}

function placeHand() {
  if (!hand.complete) return;

  const scale = handScale();
  const left = tipX - HAND.tip.x * scale;
  const fullWidth = HAND.width * scale;
  const visibleWidth = Math.min(fullWidth, width - left);

  hand.style.left = `${left}px`;
  hand.style.top = `${tipY - HAND.tip.y * scale}px`;
  hand.style.width = `${visibleWidth}px`;
  hand.style.height = `${HAND.height * scale}px`;

  handTravel = visibleWidth + 20;
  hand.classList.add("ready");
}

function layoutScene() {
  layout = width < 700 ? LAYOUT.narrow : LAYOUT.wide;

  tipX = width * layout.tipX;
  tipY = height * layout.tipY;
  waterTop = height * layout.waterTop;

  if (layout === LAYOUT.narrow) {
    const text = document.querySelector("main").lastElementChild;
    const textBottom = text.getBoundingClientRect().bottom + scrollY;

    tipY = Math.max(tipY, textBottom + 124 + (HAND.tip.y - HAND.top) * handScale());

    waterTop = Math.min(height - 40, Math.max(waterTop, tipY + 80));
  }

  placeHand();
  onScroll();
}

function init() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;

  const dpr = Math.min(devicePixelRatio || 1, 2);

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  grains = [];
  ripples = [];
  elapsed = -CONFIG.startDelaySeconds;

  layoutScene();
  wake();
}

/* ---------- Scroll ---------- */

function onScroll() {
  if (!height) return;

  handProgress = Math.min(1, scrollY / (height * layout.handRange));

  fadeProgress = Math.min(1, scrollY / (height * CONFIG.fadeRange));

  canvas.style.opacity = 1 - ease(fadeProgress);

  hand.style.transform = `translateX(${ease(handProgress) * handTravel}px)`;

  if (fadeProgress < 1) wake();
}

/* ---------- Animation loop ---------- */

function wake() {
  if (rafId) return;

  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 16.67, 3);

  lastTime = now;
  elapsed += dt / 60;

  update(dt);
  draw();

  const idle = fadeProgress >= 1 && !grains.length && !ripples.length;

  rafId = idle ? 0 : requestAnimationFrame(frame);
}

function pourRate() {
  const ramp = Math.min(1, Math.max(0, elapsed / CONFIG.rampSeconds));

  const swell = 0.7 + 0.2 * Math.sin(elapsed * 3.1) + 0.1 * Math.sin(elapsed * 7.3);

  return CONFIG.grainsPerFrame * ramp * swell * (1 - fadeProgress);
}

function spawnGrains(dt) {
  if (elapsed < 0) return;

  // Sarea urmează poziția degetelor când mâna se deplasează.
  const x = tipX + ease(handProgress) * handTravel;

  const count = Math.round(pourRate() * dt + Math.random() * (1 - fadeProgress));

  for (let i = 0; i < count; i++) {
    const z = 0.7 + Math.random() * 0.3;

    grains.push({
      x: x + gauss() * 3,
      y: tipY + 1,
      vx: gauss() * CONFIG.fan + CONFIG.drift,
      vy: 3 + Math.random() * 2,
      z,
      r: (1.1 + Math.random() * 1.4) * z,
      depth: 8 + Math.random() * 20,
    });
  }
}

function removeAt(list, i) {
  list[i] = list[list.length - 1];
  list.pop();
}

function update(dt) {
  spawnGrains(dt);

  for (let i = grains.length - 1; i >= 0; i--) {
    const g = grains[i];
    g.vy = Math.min(g.vy + CONFIG.gravity * dt, CONFIG.maxFallSpeed * g.z);
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    if (g.y < waterTop + g.depth) continue;

    if (Math.random() < CONFIG.rippleChance && ripples.length < CONFIG.maxRipples) {
      ripples.push({ x: g.x, y: g.y, age: 0, maxRadius: 55 + Math.random() * 55 });
    }
    removeAt(grains, i);
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    ripples[i].age += dt / 60;
    if (ripples[i].age >= CONFIG.rippleSeconds) removeAt(ripples, i);
  }
}

/* ---------- Drawing ---------- */

function fadeIn(to) {
  const gradient = ctx.createLinearGradient(width * layout.fadeFrom, 0, width * layout.fadeTo, 0);

  gradient.addColorStop(0, COLORS.bg);
  gradient.addColorStop(1, to);

  return gradient;
}

function drawWater() {
  ctx.fillStyle = fadeIn(COLORS.deep);
  ctx.fillRect(0, waterTop, width, height - waterTop);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = fadeIn(COLORS.salt);
  ctx.fillRect(0, waterTop, width, 1);
  ctx.globalAlpha = 1;
}

function ring(x, y, radius, alpha) {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.28, 0, 0, TAU); // a circle seen at an angle
  ctx.stroke();
}

function drawRipples() {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, waterTop, width, height - waterTop);
  ctx.clip();
  ctx.strokeStyle = COLORS.salt;
  ctx.lineWidth = 1.3;
  for (const r of ripples) {
    const progress = r.age / CONFIG.rippleSeconds;
    const radius = r.maxRadius * (1 - (1 - progress) ** 2); // ease-out
    const alpha = (1 - progress) ** 1.6;
    ring(r.x, r.y, radius, alpha * 0.9);
    ring(r.x, r.y, radius * 0.6, alpha * 0.5);
  }
  ctx.restore();
}

function fillGrains(list, fill, alpha, dx = 0, dy = 0, grow = 0) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();

  for (const g of list) {
    ctx.moveTo(g.x + dx + g.r + grow, g.y + dy);
    ctx.arc(g.x + dx, g.y + dy, g.r + grow, 0, TAU);
  }

  ctx.fill();
}

const inAir = [];
const sinking = [];

function drawGrains() {
  inAir.length = sinking.length = 0;

  for (const g of grains) {
    (g.y <= waterTop ? inAir : sinking).push(g);
  }

  fillGrains(inAir, COLORS.deep, 0.3, 0.4, 1.2, 0.3);
  fillGrains(inAir, COLORS.deep, 0.5, 0, 0, 0.6);
  fillGrains(inAir, COLORS.salt, 1);

  for (const g of sinking) {
    fillGrains([g], COLORS.salt, Math.max(0, 1 - (g.y - waterTop) / g.depth));
  }

  ctx.globalAlpha = 1;
}

function draw() {
  ctx.clearRect(0, 0, width, height);

  drawWater();
  drawRipples();
  drawGrains();
}

/* ---------- Start ---------- */

addEventListener("scroll", onScroll, { passive: true });

let resizeTimer;

addEventListener("resize", () => {
  clearTimeout(resizeTimer);

  resizeTimer = setTimeout(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      init();
    }
  }, 200);
});

document.fonts?.ready.then(() => {
  if (width) layoutScene();
});

if (hand.complete) {
  init();
} else {
  hand.addEventListener("load", init, { once: true });
  hand.addEventListener("error", init, { once: true });
}
