const canvas = document.getElementById("salt");
const ctx = canvas.getContext("2d");
const hand = document.getElementById("hand");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;

// Colors come from main.css, so there is a single source of truth.
const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(name).trim();
const COLORS = {
  bg: color("--blue"),
  deep: color("--blue-dark"), // the water, and the shadow under each grain
  salt: color("--salt"),
};

// Layout as fractions of the viewport. tipX/tipY: where the fingertips are.
// waterTop: where the water starts. fadeFrom/fadeTo: how the water fades in from the left.
// handWidth: [fraction of the viewport width, max in px] for the hand (arm excluded).
// handRange: how far the page scrolls (as a fraction of the screen height) before the hand
// has slid completely off the screen. Bigger means slower.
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

// assets/images/hand.svg (SVG units): where the salt leaves the fingertips (see the comment at
// the top of the file), the highest drawn point, and how wide the hand is, arm excluded.
const HAND = { tip: { x: 49.8, y: 95.1 }, top: 6, drawnWidth: 560 };

const CONFIG = {
  startDelaySeconds: 0.9, // the hand slides in first, then the salt starts
  rampSeconds: 0.5,
  grainsPerFrame: 12,
  gravity: 0.35,
  maxFallSpeed: 13,
  fan: 0.8, // sideways spread of the pour
  drift: -0.3, // leans left, away from the hand
  rippleChance: 0.005,
  maxRipples: 14,
  rippleSeconds: 2.6,
  fadeRange: 0.6, // the water and the pour are gone after scrolling this fraction of the screen height
};

let width, height, layout, tipX, tipY, waterTop, handTravel;
let grains = [];
let ripples = [];
let handProgress = 0; // 0 at the top of the page, 1 once the hand is off the screen
let fadeProgress = 0; // 0 at the top of the page, 1 once the water has faded away
let elapsed = 0;
let lastTime = 0;
let rafId = 0; // 0 while the loop is stopped

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // about -1..1
const ease = (t) => t * t * (3 - 2 * t);

/* ---------- Layout ---------- */

function handScale() {
  const [fraction, max] = layout.handWidth;
  return Math.min(width * fraction, max) / HAND.drawnWidth;
}

// Sizes the hand and moves it so its fingertips sit exactly on (tipX, tipY).
function placeHand() {
  if (!hand.naturalWidth) return; // image not loaded (yet)
  const scale = handScale();
  const left = tipX - HAND.tip.x * scale;
  // The arm is very long, so it is cropped at the screen edge (object-fit: cover in main.css)
  // rather than sticking out: on phones, content wider than the screen makes the page zoom out.
  const visibleWidth = Math.min(hand.naturalWidth * scale, width - left);

  hand.style.left = `${left}px`;
  hand.style.top = `${tipY - HAND.tip.y * scale}px`;
  hand.style.width = `${visibleWidth}px`;
  hand.style.height = `${hand.naturalHeight * scale}px`;
  handTravel = visibleWidth + 20; // how far to the right it must go to be off screen
  hand.classList.add("ready"); // only now is it shown, and its slide-in starts
}

function layoutScene() {
  layout = width < 700 ? LAYOUT.narrow : LAYOUT.wide;
  tipX = width * layout.tipX;
  tipY = height * layout.tipY;
  waterTop = height * layout.waterTop;

  if (layout === LAYOUT.narrow) {
    // On a phone the text spans the whole width, so the hand starts below the last line of it.
    const text = document.querySelector("main").lastElementChild;
    const textBottom = text.getBoundingClientRect().bottom + scrollY;
    tipY = Math.max(tipY, textBottom + 124 + (HAND.tip.y - HAND.top) * handScale());
    waterTop = Math.min(height - 40, Math.max(waterTop, tipY + 80));
  }
  placeHand();
  onScroll();
}

function init() {
  // The canvas is 100lvh tall in main.css, so these stay constant when a phone's address
  // bar slides in and out. (window.innerHeight does not.)
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  grains = [];
  ripples = [];
  elapsed = reduceMotion ? CONFIG.rampSeconds : -CONFIG.startDelaySeconds;
  layoutScene();

  if (reduceMotion) {
    for (let i = 0; i < 200; i++) update(1);
    draw();
  } else {
    wake();
  }
}

/* ---------- Scroll: the hand slides away and the water fades, and both come back ---------- */

function onScroll() {
  if (!height) return;
  handProgress = Math.min(1, scrollY / (height * layout.handRange));
  fadeProgress = Math.min(1, scrollY / (height * CONFIG.fadeRange));
  canvas.style.opacity = 1 - ease(fadeProgress);

  if (reduceMotion) {
    hand.style.opacity = 1 - handProgress; // fade instead of sliding
  } else {
    hand.style.transform = `translateX(${ease(handProgress) * handTravel}px)`;
    if (fadeProgress < 1) wake();
  }
}

/* ---------- Animation loop (stops by itself when there is nothing left to move) ---------- */

function wake() {
  if (rafId || reduceMotion) return;
  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 16.67, 3); // 1 = one frame at 60fps
  lastTime = now;
  elapsed += dt / 60;
  update(dt);
  draw();

  const idle = fadeProgress >= 1 && !grains.length && !ripples.length;
  rafId = idle ? 0 : requestAnimationFrame(frame);
}

function pourRate() {
  const ramp = Math.min(1, Math.max(0, elapsed / CONFIG.rampSeconds));
  const swell = 0.7 + 0.2 * Math.sin(elapsed * 3.1) + 0.1 * Math.sin(elapsed * 7.3); // uneven pour
  return CONFIG.grainsPerFrame * ramp * swell * (1 - fadeProgress); // stops as the water fades
}

function spawnGrains(dt) {
  if (elapsed < 0) return;
  const x = tipX + ease(handProgress) * handTravel; // the pour follows the hand
  const count = Math.round(pourRate() * dt + Math.random() * (1 - fadeProgress));
  for (let i = 0; i < count; i++) {
    const z = 0.7 + Math.random() * 0.3; // grain "weight": smaller grains are slower
    grains.push({
      x: x + gauss() * 3,
      y: tipY + 1,
      vx: gauss() * CONFIG.fan + CONFIG.drift,
      vy: 3 + Math.random() * 2,
      z,
      r: (1.1 + Math.random() * 1.4) * z,
      depth: 8 + Math.random() * 20, // how far it sinks before vanishing
    });
  }
}

// Removes item i by swapping in the last one (order does not matter).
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

// Horizontal gradient from the page color to `to`, across the water's fade zone.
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

// Fills all grains in `list` as one path (fast). dx/dy/grow offset and enlarge them.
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
  for (const g of grains) (g.y <= waterTop ? inAir : sinking).push(g);

  // Dark teal (not the light oat color) so each white grain keeps a visible edge on the blue.
  fillGrains(inAir, COLORS.deep, 0.3, 0.4, 1.2, 0.3); // soft shadow
  fillGrains(inAir, COLORS.deep, 0.5, 0, 0, 0.6); // thin outline keeps each grain distinct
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

// Phones fire "resize" whenever the address bar slides away while scrolling. The canvas keeps
// its size then, so only start over when the size really changed (rotation, window resize).
let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) init();
  }, 200);
});

// The fonts arrive after the first render and change the height of the text, so measure again.
document.fonts?.ready.then(() => width && layoutScene());

// Start once the hand image is ready, so it can be measured.
if (hand.complete) init();
else {
  hand.addEventListener("load", init, { once: true });
  hand.addEventListener("error", init, { once: true });
}
