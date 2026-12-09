const TWO_PI = Math.PI * 2;
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const GROWTH_SECONDS = 3.05;
const STARDUST_BURST_SECONDS = 1.08;
const SPIRAL_START_SECONDS = 0.90;
const SNOW_SHOWER_SECONDS = 6.4;
const RING_MAX_SECONDS = 2;
const RING_FADE_START = 0.75;

function makeRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function helix(u, offset = 0) {
  const angle = 0.7 + u * TWO_PI * 5.75 + offset;
  const radius = 0.35 * (1 - u) ** 0.93 + 0.008;
  return { x: Math.cos(angle) * radius, y: u, z: Math.sin(angle) * radius };
}

function createArtwork(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const backdrop = document.createElement('canvas');

  function makeGlow(stops) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 80;
    const context = sprite.getContext('2d');
    const gradient = context.createRadialGradient(40, 40, 0, 40, 40, 40);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 80, 80);
    return sprite;
  }

  const halo = makeGlow([[0, '#fff4c9'], [0.12, '#ffd289b8'], [0.34, '#e2a54736'], [1, '#e2a54700']]);
  const snowGrain = makeGlow([[0, '#fffefa'], [0.36, '#f7fbffed'], [0.67, '#eaf3ff6b'], [1, '#eaf3ff00']]);
  const coloredGlows = ['49b1a6', '638cdb', 'a485e0', 'd37e9b', 'd2a277', '75a682'].map((color) => (
    makeGlow([[0, `#${color}dd`], [0.35, `#${color}87`], [0.72, `#${color}20`], [1, `#${color}00`]])
  ));
  // Overlapping, elongated glows keep the background lights outside the focal plane.
  const lightBands = [
    { x: 0.01, y: 0.24, rx: 0.23, ry: 0.15, color: 0, light: 0.32, tilt: -0.35 },
    { x: 0.16, y: 0.17, rx: 0.20, ry: 0.095, color: 1, light: 0.25, tilt: -0.24 },
    { x: 0.30, y: 0.12, rx: 0.17, ry: 0.085, color: 2, light: 0.18, tilt: -0.16 },
    { x: 0.79, y: 0.24, rx: 0.17, ry: 0.105, color: 2, light: 0.21, tilt: 0.26 },
    { x: 0.94, y: 0.34, rx: 0.22, ry: 0.15, color: 3, light: 0.26, tilt: 0.33 },
    { x: 0.10, y: 0.77, rx: 0.25, ry: 0.13, color: 1, light: 0.24, tilt: 0.27 },
    { x: 0.31, y: 0.84, rx: 0.19, ry: 0.10, color: 0, light: 0.21, tilt: 0.12 },
    { x: 0.71, y: 0.85, rx: 0.19, ry: 0.10, color: 5, light: 0.21, tilt: -0.16 },
    { x: 0.91, y: 0.73, rx: 0.23, ry: 0.13, color: 4, light: 0.28, tilt: -0.38 },
  ];
  const glitterRandom = makeRandom(81226);
  const fieldStars = Array.from({ length: 68 }, () => ({
    x: glitterRandom(), y: mix(0.09, 0.9, glitterRandom()), phase: glitterRandom() * TWO_PI,
    size: 0.64 + glitterRandom() ** 3 * 1.65, light: mix(0.18, 0.63, glitterRandom()),
  }));
  const ringGlitter = Array.from({ length: 160 }, (_, i) => ({
    turn: i % 3 === 0 ? glitterRandom() : ((i % 5) / 5 + (glitterRandom() - glitterRandom()) * 0.105 + 1) % 1,
    spread: glitterRandom() + glitterRandom() - 1,
    lift: glitterRandom() + glitterRandom() - 1,
    size: 0.61 + glitterRandom() ** 2.8 * 2.5,
    phase: glitterRandom() * TWO_PI,
  }));

  const rnd = makeRandom(241227);
  const branchDust = [];
  for (let tier = 0; tier < 20; tier++) {
    const level = (tier + 0.35) / 20;
    const radius = 0.35 * (1 - level) ** 0.98;
    for (let i = 0; i < 178; i++) {
      const spoke = Math.floor(rnd() * 24);
      const along = 0.14 + rnd() ** 0.43 * 0.88;
      const theta = spoke * TWO_PI / 24 + tier * 1.48 + (rnd() - 0.5) * (0.46 - 0.2 * along);
      const r = radius * along * (0.86 + 0.16 * Math.sin(spoke * 4 + tier) + rnd() * 0.16);
      branchDust.push({
        x: Math.cos(theta) * r, z: Math.sin(theta) * r,
        y: level + (rnd() - 0.25) * 0.059 + (1 - along) ** 2 * 0.043,
        size: 0.39 + rnd() ** 3 * 1.65, light: (0.16 + rnd() ** 2 * 0.81) * (0.45 + along * 0.55),
        warm: Math.floor(rnd() * 4),
      });
    }
  }
  // Dust around the spiral gives the ribbon a soft, irregular edge.
  const ribbons = Array.from({ length: 670 }, (_, i) => {
    const u = (i + rnd()) / 670;
    const p = helix(u, (rnd() - 0.32) * 0.68);
    return { ...p, y: p.y + (rnd() - 0.5) * 0.027, size: 0.4 + rnd() ** 2 * 1.22, light: 0.11 + rnd() ** 2 * 0.6 };
  });
  const spiral = Array.from({ length: 3 }, (_, pass) => (
    Array.from({ length: 306 }, (_, i) => helix(i / 305, pass * 0.20 - 0.11))
  ));
  const lamps = Array.from({ length: 30 }, (_, i) => ({
    ...helix((i + rnd() * 0.75) / 30, (rnd() - 0.5) * 0.29), phase: rnd() * TWO_PI,
  }));
  const ambientSnow = Array.from({ length: 24 }, () => ({
    x: rnd(), y: rnd(), z: rnd(), speed: 0.014 + rnd() * 0.032, phase: rnd() * TWO_PI,
  }));
  const sky = Array.from({ length: 145 }, () => ({ x: rnd(), y: rnd(), size: 0.25 + rnd() ** 5 * 1.38, light: rnd() ** 2 }));
  const sparks = Array.from({ length: 36 }, () => ({
    angle: rnd() * TWO_PI, distance: 0.08 + rnd() ** 1.7 * 0.43, size: 0.3 + rnd() * 1.2,
  }));
  const groundDust = Array.from({ length: 430 }, () => ({
    x: rnd() + rnd() - 1, z: rnd() + rnd() - 1, light: rnd() ** 3, size: 0.25 + rnd() ** 3 * 1.4,
  }));
  const dustColors = ['#f1ba66', '#c8853e', '#b7b487', '#ffe4a7'];
  const snowRandom = makeRandom(251224);
  const showerGrains = Array.from({ length: 245 }, (_, i) => ({
    delay: i < 28 ? snowRandom() * 0.31 : 0.17 + snowRandom() * 2.05,
    duration: 2.3 + snowRandom() * 1.8,
    height: 0.42 + snowRandom() * 0.55,
    across: (snowRandom() + snowRandom() - 1) * 0.93,
    depth: (snowRandom() - 0.5) * 0.64,
    swing: snowRandom() * TWO_PI,
    size: 1.05 + snowRandom() ** 2.2 * 4.55,
    opacity: 0.40 + snowRandom() * 0.58,
    nearHand: i < 28,
  }));

  let w = 1;
  let h = 1;
  let pixelRatio = 1;
  let tree;
  let gallery;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (rect.width === w && rect.height === h && ratio === pixelRatio) return;
    w = rect.width;
    h = rect.height;
    pixelRatio = ratio;
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    gallery = null;
  }

  function layout(isGallery) {
    const compact = matchMedia('(max-width: 600px)').matches;
    const center = isGallery && !compact ? w * 0.695 : w * 0.5;
    const height = isGallery && compact
      ? Math.min(h * 0.52, w * 0.98)
      : Math.min(h * 0.71, w * (isGallery ? 0.58 : 1.07));
    tree = { center, height, base: h * (isGallery && compact ? 0.61 : 0.835) };
  }

  function makeBackdrop() {
    const bw = Math.max(1, Math.round(w * 0.72));
    const bh = Math.max(1, Math.round(h * 0.72));
    backdrop.width = bw;
    backdrop.height = bh;
    const c = backdrop.getContext('2d');
    const image = c.createImageData(bw, bh);
    const pixels = image.data;
    const random = makeRandom(41);
    const xCenter = tree.center / w;
    for (let y = 0; y < bh; y++) {
      const v = y / bh;
      for (let x = 0; x < bw; x++) {
        const u = x / bw;
        const dx = (u - xCenter) * w / h;
        const radial = Math.exp(-((dx / 0.56) ** 2 + ((v - 0.52) / 0.69) ** 2) * 1.35);
        const plume = Math.exp(-(((dx + 0.12 - (0.5 - v) * 0.19) / 0.27) ** 2)) * (1 - v);
        const horizon = Math.exp(-((v - 0.865 + 0.08 * dx) ** 2) * 440) * Math.exp(-dx * dx * 7);
        const mist = (Math.sin(u * 11 + v * 18) * Math.sin(u * 15 - v * 6) + 1) * radial;
        const grain = (random() - 0.5) * (4 + radial * 3);
        const index = (y * bw + x) * 4;
        pixels[index] = 4 + radial * 11 + plume * 6 + mist * 2 + horizon * 12 + grain;
        pixels[index + 1] = 12 + radial * 25 + plume * 9 + mist * 3 + horizon * 9 + grain;
        pixels[index + 2] = 10 + radial * 13 + plume * 3 + mist * 1.4 + horizon * 3 + grain;
        pixels[index + 3] = 255;
      }
    }
    c.putImageData(image, 0, 0);
  }

  function project({ x, y, z }, rotation) {
    const side = x * rotation.cos + z * rotation.sin;
    const depth = z * rotation.cos - x * rotation.sin;
    const perspective = 1 / (1 - 0.38 * depth);
    return {
      x: tree.center + side * tree.height * perspective,
      y: tree.base - (y * 0.997 - depth * 0.18) * tree.height * perspective,
      depth, perspective,
    };
  }

  function dot(x, y, radius, color, opacity) {
    if (opacity <= 0 || radius <= 0) return;
    ctx.globalAlpha = clamp(opacity);
    ctx.fillStyle = color;
    ctx.fillRect(x - radius / 2, y - radius / 2, radius, radius);
  }

  function bloom(x, y, radius, opacity) {
    ctx.globalAlpha = clamp(opacity);
    ctx.drawImage(halo, x - radius, y - radius, radius * 2, radius * 2);
  }

  function crossGlint(x, y, radius, opacity) {
    ctx.beginPath();
    ctx.moveTo(x - radius * 0.83, y);
    ctx.lineTo(x + radius * 0.83, y);
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x, y + radius);
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = '#fff0bf';
    ctx.lineWidth = 0.66;
    ctx.stroke();
  }

  function drawPaintingAtmosphere(time, opacity, burst) {
    for (const band of lightBands) {
      const breath = Math.sin(time * 0.37 + band.y * 19 + band.color);
      ctx.save();
      ctx.translate((band.x + breath * 0.012) * w, band.y * h);
      ctx.rotate(band.tilt);
      ctx.globalAlpha = opacity * band.light * (0.89 + 0.11 * breath) * (burst?.background ?? 1);
      ctx.drawImage(coloredGlows[band.color], -band.rx * w, -band.ry * h, 2 * band.rx * w, 2 * band.ry * h);
      ctx.restore();
    }
    for (const p of fieldStars) {
      const twinkle = 0.32 + Math.sin(time * 0.85 + p.phase) ** 4 * 0.68;
      const { x, y } = burstPoint({
        x: (p.x + Math.sin(time * 0.24 + p.phase) * 0.009) * w,
        y: (p.y + Math.cos(time * 0.29 + p.phase) * 0.009) * h,
      }, burst, p.phase * 9.71);
      const light = p.light * twinkle * opacity * (burst?.light ?? 1);
      if (p.size > 1.6) bloom(x, y, 7 + p.size, light * 0.5);
      if (p.size > 1.92 && twinkle > 0.78) crossGlint(x, y, p.size * 1.7, light * 0.43);
      dot(x, y, p.size, '#ffde9c', light);
    }
  }

  function star(x, y, radius, rotation, color, inner = 0.38) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? radius * inner : radius;
      const a = (i / 10 - 0.25) * TWO_PI + rotation;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function hangingStar(x, y, r, time, opacity) {
    bloom(x, y, r * 4.3, 0.63 * opacity);
    ctx.globalAlpha = opacity;
    const gold = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    gold.addColorStop(0, '#fff7d5');
    gold.addColorStop(0.43, '#f6d99d');
    gold.addColorStop(0.56, '#b67937');
    gold.addColorStop(1, '#f9dba0');
    star(x, y, r, 0, gold, 0.43);
    star(x, y, r * 0.64, 0, '#fff0bf', 0.29);
    const beam = r * (1.35 + Math.sin(time * 1.6) * 0.16);
    dot(x, y, r * 0.28, '#fffef1', 0.85 * opacity);
    ctx.globalAlpha = 0.34 * opacity;
    ctx.strokeStyle = '#fff2c7';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x - beam, y);
    ctx.lineTo(x + beam, y);
    ctx.moveTo(x, y - beam * 1.24);
    ctx.lineTo(x, y + beam * 1.24);
    ctx.stroke();
    ctx.globalAlpha = 0.16 * opacity;
    ctx.beginPath();
    ctx.moveTo(x - beam * 0.58, y - beam * 0.53);
    ctx.lineTo(x + beam * 0.58, y + beam * 0.53);
    ctx.moveTo(x - beam * 0.53, y + beam * 0.58);
    ctx.lineTo(x + beam * 0.53, y - beam * 0.58);
    ctx.stroke();
  }

  function drawTree(time, growth, lit, rotation) {
    const k = tree.height / 479;
    const ground = tree.base + tree.height * 0.06;
    ctx.save();
    ctx.translate(tree.center, ground);
    ctx.scale(1, 0.198);
    bloom(0, 0, tree.height * 0.72, (0.17 + lit * 0.30) * growth);
    ctx.restore();
    for (const grain of groundDust) {
      const x = tree.center + grain.x * tree.height * 0.59;
      const y = ground + grain.z * tree.height * 0.11;
      dot(x, y, grain.size * k, '#d9ae6b', grain.light * (0.16 + lit * 0.27) * growth);
    }
    for (const p of branchDust) {
      if (p.y > growth) continue;
      const front = ease(clamp((growth - p.y) * 14));
      const v = project(p, rotation);
      const litHere = ease(clamp((lit - (1 - p.y) * 0.85) * 6));
      if (p.light > 0.43 && p.size > 1 && litHere > 0) bloom(v.x, v.y, 4.1 * k, p.light * litHere * 0.33);
      dot(v.x, v.y, p.size * k * v.perspective, dustColors[p.warm],
        1.36 * p.light * front * (0.65 + 0.40 * v.depth) * (0.56 + litHere * 0.56));
    }
    for (const p of ribbons) {
      if (p.y > growth) continue;
      const v = project(p, rotation);
      const wave = 0.80 + 0.2 * Math.cos(time * 1.8 - p.y * 22 + v.depth * 7);
      const litHere = ease(clamp((lit - (1 - p.y) * 0.85) * 6));
      const brightness = p.light * wave * (0.84 + v.depth * 1.30) * (0.5 + litHere * 0.52);
      if (brightness > 0.28) bloom(v.x, v.y, k * (3 + p.size * 3.2), brightness * 0.7);
      dot(v.x, v.y, p.size * k, '#ffe0a1', brightness * 1.25);
    }
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) {
      const count = Math.floor(growth * 305);
      for (let i = 1; i <= count; i++) {
        const u = i / 305;
        const a = project(spiral[pass][i - 1], rotation);
        const b = project(spiral[pass][i], rotation);
        const light = (0.60 + b.depth * 1.4) * (0.80 + 0.20 * Math.cos(u * 45 - time * 1.7));
        const litHere = ease(clamp((lit - (1 - u) * 0.85) * 6));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        if (pass === 1 && litHere > 0) {
          ctx.globalAlpha = light * litHere * 0.12;
          ctx.lineWidth = 5.8 * k;
          ctx.strokeStyle = '#f4a74d';
          ctx.stroke();
        }
        ctx.globalAlpha = clamp(light * (0.38 + litHere * 0.72) * (pass === 1 ? 1 : 0.37));
        ctx.lineWidth = Math.max(0.4, k * (pass === 1 ? 1.27 + b.depth * 1.2 : 0.72));
        ctx.strokeStyle = pass === 1 ? '#ffda91' : '#d89a53';
        ctx.stroke();
      }
    }
    for (const lamp of lamps) {
      if (lamp.y > growth) continue;
      const litHere = ease(clamp((lit - (1 - lamp.y) * 0.85) * 5.5));
      const v = project(lamp, rotation);
      const flicker = (0.48 + 0.52 * Math.sin(lamp.phase + time * 0.9) ** 4) * (0.81 + v.depth * 0.53);
      if (litHere <= 0) continue;
      bloom(v.x, v.y, k * (6 + flicker * 9), 0.79 * litHere * flicker);
      dot(v.x, v.y, k * (1.05 + flicker * 1.28), '#fff3d0', litHere * flicker);
    }
    if (growth > 0.98) {
      const crown = project({ x: 0, y: 1.032, z: 0 }, rotation);
      if (lit > 0) hangingStar(crown.x, crown.y, tree.height * 0.032, time, clamp(lit * 8));
      else dot(crown.x, crown.y, k * 2, '#d8ae65', 0.55);
    }
  }

  function ringPoint(x, y, radius, angle) {
    const depth = Math.sin(angle);
    const perspective = 1 + depth * 0.095;
    return {
      x: x + Math.cos(angle) * radius * perspective,
      y: y + depth * radius * 0.25 * perspective,
      depth,
    };
  }

  function formationBurst(elapsed, rotation) {
    return {
      elapsed,
      target: project(spiral[1][0], rotation),
      scale: Math.min(w, h),
      kick: 1 - (1 - clamp(elapsed / 0.25)) ** 2.4,
      ribbon: 1 - ease(clamp(elapsed / 0.15)),
      background: 1 - ease(clamp(elapsed / 0.62)),
      light: 1 - ease(clamp((elapsed - 0.91) / (STARDUST_BURST_SECONDS - 0.91))),
    };
  }

  function burstPoint(point, burst, seed) {
    if (!burst) return point;
    const variance = 0.5 + 0.5 * Math.sin(seed * 7.73);
    const launch = 0.17 + variance * 0.115;
    const arrival = 0.89 + variance * 0.13;
    const pull = ease(clamp((burst.elapsed - launch) / (arrival - launch))) ** 1.28;
    const spread = burst.kick * burst.scale * mix(0.039, 0.21, variance);
    const dx = Math.cos(seed);
    const dy = Math.sin(seed);
    const lift = Math.sin(Math.PI * pull) * burst.scale;
    return {
      x: mix(point.x + dx * spread, burst.target.x, pull) + dy * lift * 0.086,
      y: mix(point.y + dy * spread * 0.85, burst.target.y, pull) - (0.05 + variance * 0.055) * lift,
      depth: point.depth,
    };
  }

  function drawLightRing(ring, time, burst) {
    const progress = (time - ring.t) / ring.duration;
    if (progress < 0 || progress >= 1) return;
    const fade = 1 - ease(clamp((progress - RING_FADE_START) / (1 - RING_FADE_START)));
    const brightness = fade * mix(0.48, 1, ease(clamp(progress * 12))) * (burst?.light ?? 1);
    const x = ring.x * w;
    const y = ring.y * h;
    const radius = ring.radius * Math.min(w, h);
    const first = Math.max(0, progress - 0.95);
    const segments = Math.max(1, Math.ceil((progress - first) * (63 + Math.min(45, radius * 0.18))));
    const pointAt = (angle) => ringPoint(x, y, radius, angle);
    const ribbon = burst?.ribbon ?? 1;
    let tail = pointAt(ring.angle + first * TWO_PI);
    ctx.lineCap = 'round';
    for (let i = 1; i <= segments; i++) {
      const turn = mix(first, progress, i / segments);
      const angle = ring.angle + turn * TWO_PI;
      const point = pointAt(angle);
      const strength = (1 - (progress - turn) / 0.98) ** 1.18;
      const pulse = 0.5 + 0.5 * Math.sin(angle * 4.7 + Math.sin(angle * 7.1) * 0.8);
      const light = brightness * strength * (0.78 + 0.22 * point.depth) * (0.49 + 0.51 * pulse);
      if (ribbon > 0) {
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(point.x, point.y);
        ctx.globalAlpha = light * ribbon * 0.18;
        ctx.strokeStyle = '#d99a3f';
        ctx.lineWidth = 3.3 + strength * (3.3 + 5.4 * pulse);
        ctx.stroke();
        ctx.globalAlpha = light * ribbon * 0.90;
        ctx.strokeStyle = '#ffe2a2';
        ctx.lineWidth = 0.65 + strength * (1.18 + 1.68 * pulse + ring.energy * 0.42);
        ctx.stroke();
      }
      if (burst && ribbon < 1) {
        const fleck = burstPoint(point, burst, angle * 23.53 + i * 3.81);
        const flash = light * (1 - ribbon);
        const size = 0.78 + 1.8 * pulse;
        if (i % 7 === 0) bloom(fleck.x, fleck.y, 4.4 + size, flash * 0.65);
        dot(fleck.x, fleck.y, size, i % 4 === 0 ? '#fff4cc' : '#efb65b', flash);
      }
      tail = point;
    }

    for (const mote of ringGlitter) {
      const turn = mote.turn;
      if (turn < first || turn > progress) continue;
      const angle = ring.angle + turn * TWO_PI;
      const age = (progress - turn) * ring.duration;
      const scatter = mote.spread * (2.8 + radius * 0.10 + age * 8);
      const yOffset = mote.lift * (3 + radius * 0.055 + age * 5);
      const p = burstPoint(ringPoint(x, y + yOffset, radius + scatter, angle), burst, mote.phase * 17.1 + angle * 2.27);
      const twinkle = 0.50 + 0.5 * Math.sin(mote.phase + age * 3.5) ** 4;
      const strength = (1 - (progress - turn) / 0.98) ** 1.06;
      const light = brightness * strength * twinkle * (0.81 + p.depth * 0.19);
      if (mote.size > 2.0) bloom(p.x, p.y, 4 + mote.size * 1.3, light * 0.82);
      if (mote.size > 2.7 && twinkle > 0.84) crossGlint(p.x, p.y, mote.size * 1.55, light * 0.72);
      dot(p.x, p.y, mote.size, mote.phase < 2.7 ? '#e3ad55' : '#fff0c6', light);
    }

    const head = burstPoint(pointAt(ring.angle + progress * TWO_PI), burst, ring.angle * 12.77);
    bloom(head.x, head.y, mix(7, 16 + radius * 0.085, ribbon), brightness * 0.96);
    dot(head.x, head.y, mix(1.8, 2.5, ribbon), '#fff5d5', brightness);
    crossGlint(head.x, head.y, mix(2.5, 4.8, ribbon), brightness * 0.62);
  }

  function drawTrail({ points, tip }, time, burst) {
    if (tip) {
      const { x, y } = burstPoint({ x: tip.x * w, y: tip.y * h }, burst, 2.71);
      const light = burst?.light ?? 1;
      bloom(x, y, 10 + 2 * Math.sin(time * 3.2), light * 0.58);
      dot(x, y, 1.8, '#ffedbe', light * 0.8);
    }
    let first = points.length;
    while (first > 0 && time < points[first - 1].t + RING_MAX_SECONDS) first--;
    for (let i = first; i < points.length; i++) drawLightRing(points[i], time, burst);
  }

  function drawSpiralLead(growth, elapsed, rotation) {
    const light = ease(clamp((elapsed - SPIRAL_START_SECONDS) / 0.20)) * (1 - ease(clamp((growth - 0.94) / 0.06)));
    if (light <= 0) return;
    const start = Math.max(0, growth - 0.16);
    const scale = clamp(tree.height / 530, 0.65, 1.25);
    const onRibbon = (u) => project(helix(u, 0.09), rotation);
    let from = onRibbon(start);
    ctx.lineCap = 'round';
    for (let i = 1; i <= 42; i++) {
      const weight = (i / 42) ** 1.45;
      const to = onRibbon(mix(start, growth, i / 42));
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.globalAlpha = light * weight * 0.23;
      ctx.strokeStyle = '#efa748';
      ctx.lineWidth = (3 + weight * 7) * scale;
      ctx.stroke();
      ctx.globalAlpha = light * weight * 0.94;
      ctx.strokeStyle = '#ffe6a7';
      ctx.lineWidth = (0.8 + weight * 2.0) * scale;
      ctx.stroke();
      if (i % 4 === 0) {
        const drift = Math.sin(i * 7.23) * (4 + 6 * (1 - weight)) * scale;
        dot(to.x + drift, to.y - drift * 0.63, 1.1 + weight * scale, '#fff0be', light * weight * 0.76);
      }
      from = to;
    }
    bloom(from.x, from.y, 29 * scale, light * 0.92);
    dot(from.x, from.y, 2.9 * scale, '#fff6d0', light);
    crossGlint(from.x, from.y, 6.5 * scale, light * 0.7);
  }

  function drawGrain(x, y, size, opacity) {
    ctx.globalAlpha = clamp(opacity);
    ctx.drawImage(snowGrain, x - size * 0.5, y - size * 0.5, size, size);
  }

  function drawAmbientSnow(time, veil, front) {
    for (const p of ambientSnow) {
      if ((p.z > 0.58) !== front) continue;
      const x = (p.x + Math.sin(time * 0.31 + p.phase) * 0.017) * w;
      const y = ((p.y + time * p.speed) % 1.06 - 0.03) * h;
      drawGrain(x, y, 1.25 + p.z * 2.8, (0.19 + p.z * 0.46) * veil);
    }
  }

  function drawSnowShower({ origin, born }, time, rotation, front) {
    const age = time - born;
    if (age < 0 || age > SNOW_SHOWER_SECONDS) return;
    const fromX = origin.x * w;
    const fromY = origin.y * h;
    const scale = clamp(tree.height / 490, 0.82, 1.32);
    for (const grain of showerGrains) {
      const elapsed = age - grain.delay;
      const progress = elapsed / grain.duration;
      if (progress <= 0 || progress >= 1) continue;

      const drift = Math.sin(grain.swing + elapsed * 2.1 + born) * 0.039;
      const level = mix(grain.height, -0.075, progress ** 1.12);
      const scatter = 0.09 + (1 - level) * 0.43;
      const flake = project({
        x: grain.across * scatter + drift + progress * 0.055,
        y: level,
        z: grain.depth * (0.48 + progress * 0.67),
      }, rotation);
      if ((flake.depth >= 0 || (grain.nearHand && progress < 0.22)) !== front) continue;

      const handWeight = (grain.nearHand ? 1 : 0.12) * (1 - ease(clamp(elapsed * 1.6)));
      const x = mix(flake.x, fromX + Math.cos(grain.swing) * 16 * scale, handWeight);
      const y = mix(flake.y, fromY + Math.sin(grain.swing) * 11 * scale + elapsed * 12, handWeight);
      const opacity = ease(clamp(elapsed * 7)) * (1 - ease(clamp((progress - 0.65) / 0.35)));
      const depthLight = front ? 1 : 0.67;
      drawGrain(x, y, grain.size * scale * flake.perspective, opacity * grain.opacity * depthLight);
    }
  }

  function fallingStarlight(start, time, rotation, stronger) {
    const age = time - start;
    if (age < 0 || age > 4.3) return;
    const crown = project({ x: 0, y: 1.032, z: 0 }, rotation);
    const k = tree.height;
    const expansion = ease(clamp(age * 1.2));
    for (const p of sparks) {
      const i = p.distance / 0.51;
      const x = crown.x + Math.cos(p.angle) * p.distance * k * expansion * 0.77;
      const y = crown.y + Math.sin(p.angle) * p.distance * k * expansion * 0.33 + age * age * k * (0.025 + i * 0.035);
      const opacity = clamp((4.1 - age) * 0.36) * (stronger ? 1 : 0.78);
      if (p.size > 1.1) bloom(x, y, p.size * 4.4, opacity);
      dot(x, y, p.size + 0.3, '#ffdf95', opacity);
    }
  }

  function metalFill(x1, y1, x2, y2, stops) {
    const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  function ornamentEdge(color = '#f5cd85', width = 0.65) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function drawBell() {
    ctx.beginPath();
    ctx.ellipse(0, -11.3, 2.2, 2.9, 0, 0, TWO_PI);
    ornamentEdge('#ffe6ad', 0.82);

    ctx.beginPath();
    ctx.moveTo(-10, 6.4);
    ctx.bezierCurveTo(-5.2, 3.6, -8.2, -9.7, -0.2, -10.1);
    ctx.bezierCurveTo(7.6, -10.6, 5, 3.3, 10.1, 6.4);
    ctx.quadraticCurveTo(0, 10, -10, 6.4);
    ctx.closePath();
    metalFill(-8, -5, 9, -1, [[0, '#74502c'], [0.29, '#d1a05b'], [0.43, '#fff0bd'], [0.6, '#e5b36a'], [1, '#684629']]);
    ornamentEdge('#f2ca8a');

    ctx.beginPath();
    ctx.ellipse(0, 6.4, 10, 2.75, 0, 0, TWO_PI);
    metalFill(0, 4, 0, 9.4, [[0, '#6d4724'], [0.62, '#302015'], [1, '#8e5725']]);
    ornamentEdge('#ffe1a5', 0.8);

    ctx.beginPath();
    ctx.ellipse(0, 8.2, 1.75, 2, 0, 0, TWO_PI);
    metalFill(-1.5, 6, 1.8, 9.6, [[0, '#fff0b8'], [0.55, '#d3a15c'], [1, '#805127']]);
  }

  function drawBow() {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(7.8, 3.3, 10, 13.5);
      ctx.lineTo(6.2, 11.4);
      ctx.lineTo(3.4, 14.7);
      ctx.quadraticCurveTo(4.3, 7.2, -1, 3.1);
      ctx.closePath();
      metalFill(1, 2, 11, 12, [[0, '#76502b'], [0.42, '#c99a58'], [0.68, '#ffe5a7'], [1, '#926436']]);
      ornamentEdge('#d7a860', 0.55);

      ctx.beginPath();
      ctx.moveTo(-0.9, 0.2);
      ctx.bezierCurveTo(6.2, -5.7, 11.6, -8.7, 14.7, -7.3);
      ctx.bezierCurveTo(16.2, -4.9, 15.1, 1, 12.9, 3.4);
      ctx.bezierCurveTo(9.2, 5.5, 4.9, 2.8, -0.9, 2.6);
      ctx.closePath();
      metalFill(8, -7.8, 9, 4.5, [[0, '#fff1c1'], [0.27, '#d4a163'], [0.52, '#976034'], [0.78, '#efc88d'], [1, '#b5814b']]);
      ornamentEdge('#ffdb9b', 0.66);
      ctx.beginPath();
      ctx.moveTo(2.1, 0.9);
      ctx.quadraticCurveTo(7.4, -2.9, 12.8, -3.9);
      ornamentEdge('#ffdf9d9c', 0.5);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.ellipse(0, 1, 2.7, 3.35, -0.25, 0, TWO_PI);
    metalFill(-3, -1, 3, 4, [[0, '#fff0bd'], [0.49, '#d4a467'], [1, '#946535']]);
    ornamentEdge('#ffe5a8', 0.6);
  }

  function drawGift() {
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(-2, -11.5);
    ctx.lineTo(15, -9.5);
    ctx.lineTo(7, -4);
    ctx.lineTo(7, 9);
    ctx.lineTo(-10, 6.7);
    ctx.closePath();
    metalFill(-10, -7, 9, 7, [[0, '#d4ad71'], [0.53, '#b1844e'], [1, '#6f4e32']]);
    ornamentEdge('#e7bf7c');

    ctx.beginPath();
    ctx.moveTo(7, -4);
    ctx.lineTo(15, -9.5);
    ctx.lineTo(15, 3);
    ctx.lineTo(7, 9);
    ctx.closePath();
    metalFill(7, -3, 15, 4, [[0, '#9e6a3d'], [1, '#533925']]);
    ornamentEdge('#ca9756');

    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.lineTo(-2, -11.5);
    ctx.lineTo(15, -9.5);
    ctx.lineTo(7, -4);
    ctx.closePath();
    metalFill(-6, -11, 9, -4, [[0, '#f5d799'], [0.4, '#d4a061'], [1, '#a57544']]);
    ornamentEdge('#f4cc8d');

    ctx.beginPath();
    ctx.moveTo(-1.6, 7.8);
    ctx.lineTo(-1.6, -5.1);
    ctx.lineTo(6, -10.55);
    ctx.moveTo(-6, -8.65);
    ctx.lineTo(11, -6.75);
    ctx.lineTo(11, 6);
    ornamentEdge('#ffe5ab', 1.9);
    ctx.beginPath();
    ctx.moveTo(2, -7.6);
    ctx.bezierCurveTo(-8.2, -9.1, -3.7, -14.5, 2, -7.6);
    ctx.bezierCurveTo(9.4, -14.5, 12.4, -9.1, 2, -7.6);
    ornamentEdge('#fff0c1', 0.94);
  }

  const ornamentPaint = { bell: drawBell, bow: drawBow, gift: drawGift };

  function drawOrnament(item, time, target) {
    const age = time - item.born;
    const u = ease(clamp((age - 0.19) / 1.11));
    const size = clamp(tree.height / 450, 0.67, 1.8) * target.perspective;
    const floor = target.y + tree.height * 0.048;
    const restY = item.kind === 'gift' ? floor - 8 * size : target.y;
    const x = mix(item.origin.x * w, target.x, u);
    const y = mix(item.origin.y * h, restY, u) - Math.sin(u * Math.PI) * 29;
    const opacity = 0.57 + 0.43 * clamp(target.depth * 2.2 + 0.52);
    if (age < 1.18) {
      for (let i = 0; i < 13; i++) {
        const a = TWO_PI * i / 13 + age * 5;
        const radius = (1 - u) * (13 + i % 4 * 6) * (0.7 + Math.min(age, 0.4));
        dot(x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.69, 1.4, '#ffdfa2', Math.min(age * 4, 1) * (1 - u));
      }
    }
    if (age < 0.25) return;
    const visible = opacity * ease(clamp((age - 0.25) * 2.5));
    const gleam = 0.53 + 0.47 * Math.sin(time * 1.8 + item.born) ** 6;
    if (item.kind === 'gift' && u > 0.8) {
      ctx.save();
      ctx.translate(target.x + 2 * size, floor + size);
      ctx.scale(1, 0.21);
      bloom(0, 0, 32 * size, visible * (u - 0.8) * 2.5);
      ctx.restore();
    }
    bloom(x, y, (25 + 6 * gleam) * size, visible * (0.43 + gleam * 0.25));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(Math.sin(age * 9) * 0.25 * (1 - u) + Math.sin(time * 1.3 + item.born) * 0.055);
    ctx.globalAlpha = visible;
    if (item.kind !== 'gift') {
      ctx.beginPath();
      ctx.moveTo(0, item.kind === 'bell' ? -13.9 : -0.5);
      ctx.quadraticCurveTo(-3, -13, 2.7, -20.5);
      ornamentEdge('#fff0b981', 0.55);
    }
    ornamentPaint[item.kind]();
    const glintX = item.kind === 'bow' ? -10.5 : -3;
    bloom(glintX, -6.5, 8 + gleam * 5, visible * gleam * 0.82);
    dot(glintX, -6.5, 0.65 + gleam, '#fff4cf', visible * gleam);
    ctx.restore();
  }

  function render(state, time, motionTime) {
    const isGallery = state.phase === 'gallery';
    const painting = state.phase === 'painting';
    const forming = state.phase === 'forming';
    if (gallery !== isGallery) {
      gallery = isGallery;
      layout(isGallery);
      makeBackdrop();
    }
    const angle = isGallery ? motionTime * 0.14 - 0.23 : motionTime * 0.105;
    const rotation = { sin: Math.sin(angle), cos: Math.cos(angle) };
    const elapsed = time - state.formedAt;
    const burst = forming && elapsed < STARDUST_BURST_SECONDS ? formationBurst(elapsed, rotation) : null;
    // Reuse the exact visible pieces at release, including partially drawn rings.
    const trailTime = burst ? state.formedAt : time;
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, w, h);
    if (painting || burst) {
      const firstRing = state.trail.points[0];
      if (firstRing) drawPaintingAtmosphere(motionTime, ease(clamp((trailTime - firstRing.t) * 2.5)), burst);
    }
    for (const p of sky) {
      const veil = isGallery ? (p.x > 0.43 ? 0.58 : 0.21) : 0.32;
      dot(p.x * w, p.y * h, p.size, '#c6b884', p.light * veil * (0.82 + 0.18 * Math.sin(p.y * 37 + motionTime)));
    }
    const growth = isGallery ? 1 : ease(clamp((elapsed - SPIRAL_START_SECONDS) / (GROWTH_SECONDS - SPIRAL_START_SECONDS)));
    const lit = isGallery ? 1 : clamp((time - state.litAt) / 2.15);
    const decorations = state.ornaments.map((item) => {
      const target = project(item.target, rotation);
      return { item, target, front: target.depth >= 0 || time - item.born < 1.3 };
    }).sort((a, b) => a.target.depth - b.target.depth);
    const snowfall = lit > 0 && !isGallery;
    if (snowfall) {
      drawAmbientSnow(motionTime, ease(lit), false);
      for (const shower of state.snowShowers) drawSnowShower(shower, time, rotation, false);
    }
    for (const { item, target, front } of decorations) {
      if (!front) drawOrnament(item, time, target);
    }
    if (growth > 0) drawTree(motionTime, growth, lit, rotation);
    if (painting || burst) drawTrail(state.trail, trailTime, burst);
    if (forming) drawSpiralLead(growth, elapsed, rotation);
    if (snowfall) {
      fallingStarlight(state.litAt, time, rotation, false);
      if (state.glowAt > -Infinity) fallingStarlight(state.glowAt, time, rotation, true);
    }
    for (const { item, target, front } of decorations) {
      if (front) drawOrnament(item, time, target);
    }
    if (snowfall) {
      drawAmbientSnow(motionTime, ease(lit), true);
      for (const shower of state.snowShowers) drawSnowShower(shower, time, rotation, true);
    }
    ctx.globalAlpha = 1;
  }

  return { resize, render };
}
