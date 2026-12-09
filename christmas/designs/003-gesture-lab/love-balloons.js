function createLoveEffects(canvas) {
  const context = canvas.getContext("2d");
  const shapes = [
    { shape: "M -22 -46 C -24 -19 -24 15 -22 34 Q -21 45 -9 45 L 25 45",
      shine: "M -29 -45 Q -32 -26 -31 -9 M -12 35 Q 2 38 22 38", knot: [24, 58], tilt: -0.17 },
    { shape: "M 0 -45 C 24 -45 32 -26 32 0 C 32 27 22 45 0 45 C -24 45 -32 26 -32 0 C -32 -29 -21 -45 0 -45 Z",
      shine: "M -36 -18 Q -34 -42 -10 -50 M 28 19 Q 24 40 11 45", knot: [1, 59], tilt: 0.12 },
    { shape: "M -30 -45 C -22 -18 -10 19 -1 42 Q 0 46 2 42 C 13 20 25 -19 32 -45",
      shine: "M -36 -46 Q -30 -24 -23 -8 M 25 -39 Q 20 -20 15 -9", knot: [1, 59], tilt: -0.10 },
    { shape: "M 25 -45 L -19 -45 Q -25 -45 -25 -36 L -25 34 Q -25 45 -16 45 L 25 45 M -23 -1 L 15 -1",
      shine: "M -22 -51 Q -1 -54 21 -51 M -32 -24 L -33 -4 M -13 36 L 21 37", knot: [23, 58], tilt: 0.15 },
  ].map((item) => ({ ...item, shape: new Path2D(item.shape), shine: new Path2D(item.shine) }));
  // Two materials in rows, with nine rendered views of the same model in each row.
  const heartAtlas = new Image();
  heartAtlas.src = "heart-particles.webp";
  const heartFrameSize = 144;
  const maxHeartFrame = 8;
  const heartFallback = new Path2D("M 0 .88 C -.25 .67 -1 .15 -1 -.37 C -1 -.96 -.3 -1.08 0 -.52 C .3 -1.08 1 -.96 1 -.37 C 1 .15 .25 .67 0 .88 Z");
  const heartShades = [
    ["#ff9b9d", "#cb3350", "#610d27"],
    ["#fffaf7", "#e2d8dd", "#837e93"],
  ];
  const lastLaunch = shapes.map(() => -Infinity);
  const maxBalloons = 12;
  const heartsPerBurst = 18;
  const maxHearts = heartsPerBurst * 3;
  let active = [];
  let hearts = [];
  let frameId = 0;
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");

  function drawBalloon(balloon, time, index) {
    const [x, y] = balloon.knot;

    context.strokeStyle = "#ffccd2ad";
    context.lineWidth = 1.35;
    context.beginPath();
    context.moveTo(x, y + 5);
    const sway = Math.sin(time * 3 + index) * 13;
    context.bezierCurveTo(x + sway * 0.65, y + 19, x - sway, y + 32, x + sway, y + 48);
    context.stroke();

    context.fillStyle = "#a81433";
    context.beginPath();
    context.moveTo(x, y - 4);
    context.lineTo(x - 5, y + 7);
    context.quadraticCurveTo(x, y + 10, x + 5, y + 7);
    context.closePath();
    context.fill();

    context.lineJoin = "round";
    context.lineCap = "round";
    context.strokeStyle = "#5c071b";
    context.lineWidth = 30;
    context.stroke(balloon.shape);

    const foil = context.createLinearGradient(-33, -53, 44, 55);
    foil.addColorStop(0, "#ffb1b9");
    foil.addColorStop(0.15, "#f63853");
    foil.addColorStop(0.5, "#cd1536");
    foil.addColorStop(0.76, "#a30929");
    foil.addColorStop(0.91, "#d92747");
    foil.addColorStop(1, "#840921");
    context.strokeStyle = foil;
    context.lineWidth = 27;
    context.stroke(balloon.shape);

    context.save();
    context.translate(-2, -3);
    const reflection = context.createLinearGradient(-34, -54, 36, 52);
    reflection.addColorStop(0, "#fff0eea0");
    reflection.addColorStop(0.25, "#ff526d7c");
    reflection.addColorStop(0.57, "#ff587e20");
    reflection.addColorStop(1, "#ff839c58");
    context.strokeStyle = reflection;
    context.lineWidth = 17;
    context.stroke(balloon.shape);
    context.restore();

    context.strokeStyle = "#ffe4e7aa";
    context.lineWidth = 3.1;
    context.stroke(balloon.shine);
  }

  function clear() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    active = [];
    hearts = [];
    lastLaunch.fill(-Infinity);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
  }

  function draw(now) {
    frameId = 0;
    active = active.filter(({ start, duration }) => now - start < duration);
    hearts = hearts.filter(({ start, duration }) => now - start < duration);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!active.length && !hearts.length) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const unit = Math.min(width / 535, height / 355);
    for (const { shape, lane, start, duration, reducedMotion } of active) {
      const elapsed = Math.max(0, now - start);
      const time = elapsed / 1000;
      const drift = reducedMotion ? 0 : Math.sin(time * 2.35 + lane * 0.9);
      const centerX = width * (0.175 + lane * 0.215 + drift * 0.023);
      const centerY = reducedMotion ? height * 0.46 : height + 15 * unit - (height + 126 * unit) * (elapsed / duration);
      context.save();
      context.globalAlpha = reducedMotion ? Math.min(1, elapsed / 180, (duration - elapsed) / 300) : 1;
      context.translate(centerX, centerY);
      context.rotate(shape.tilt + drift * 0.07);
      context.scale(unit, unit);
      drawBalloon(shape, reducedMotion ? 0 : time, lane);
      context.restore();
    }
    const shortEdge = Math.min(width, height);
    const atlasReady = heartAtlas.complete && heartAtlas.naturalWidth === (maxHeartFrame + 1) * heartFrameSize
      && heartAtlas.naturalHeight === heartShades.length * heartFrameSize;
    for (const heart of hearts) {
      const elapsed = now - heart.start;
      if (elapsed < 0) continue;
      const progress = elapsed / heart.duration;
      const spread = heart.reducedMotion ? 0.36 : 1 - (1 - progress) ** 2;
      const distance = spread * heart.travel * shortEdge;
      const rise = heart.reducedMotion ? 0 : progress * shortEdge * 0.19;
      const size = heart.size * shortEdge * (heart.reducedMotion ? 1 : Math.min(1, 0.35 + elapsed / 135));
      if (!size) continue;
      context.save();
      context.globalAlpha = Math.min(elapsed / 110, 1, (1 - progress) / 0.46);
      context.translate(heart.x * width + Math.cos(heart.angle) * distance, heart.y * height + Math.sin(heart.angle) * distance - rise);
      context.rotate(heart.tilt + (heart.reducedMotion ? 0 : progress * heart.spin));
      if (atlasReady) {
        const yaw = heart.angle + (heart.reducedMotion ? 0 : progress * (1.5 + Math.abs(heart.spin)));
        const view = Math.round((Math.sin(yaw) + 1) * maxHeartFrame / 2);
        const halfFrame = size * 1.375;
        context.drawImage(heartAtlas, view * heartFrameSize, heart.material * heartFrameSize,
          heartFrameSize, heartFrameSize, -halfFrame, -halfFrame, halfFrame * 2, halfFrame * 2);
      } else {
        context.scale(size, size);
        const [light, base, shade] = heartShades[heart.material];
        const glaze = context.createRadialGradient(-0.38, -0.5, 0.06, 0.12, 0.02, 1.2);
        glaze.addColorStop(0, light);
        glaze.addColorStop(0.47, base);
        glaze.addColorStop(1, shade);
        context.fillStyle = glaze;
        context.fill(heartFallback);
      }
      context.restore();
    }
    frameId = requestAnimationFrame(draw);
  }

  function play(letter, now = performance.now()) {
    const index = ["L", "O", "V", "E"].indexOf(letter);
    if (index < 0) return;
    // Spread closely spaced launches so repeated letters can also be read separately.
    const lane = now - lastLaunch[index] >= 720 ? index : lastLaunch.indexOf(Math.min(...lastLaunch));
    lastLaunch[lane] = now;
    const reducedMotion = motionPreference.matches;
    active.push({ shape: shapes[index], lane, start: now, duration: reducedMotion ? 1800 : 3600, reducedMotion });
    if (active.length > maxBalloons) active.shift();
    if (!frameId) frameId = requestAnimationFrame(draw);
  }

  function playHeart({ x, y }, now) {
    const reducedMotion = motionPreference.matches;
    const phase = Math.random() * Math.PI * 2;
    for (let index = 0; index < heartsPerBurst; index += 1) {
      hearts.push({
        // The camera feeds unmirrored landmarks to MediaPipe, while the effect view is mirrored.
        x: 1 - x, y,
        angle: phase + (index + Math.random() * 0.6) / heartsPerBurst * Math.PI * 2,
        material: index % heartShades.length,
        size: 0.016 + Math.random() * 0.039,
        travel: 0.075 + Math.random() * 0.26,
        tilt: (Math.random() - 0.5) * 0.9,
        spin: (Math.random() - 0.5) * 1.1,
        start: now + (reducedMotion ? 0 : Math.random() * 220),
        duration: 1080 + Math.random() * 820,
        reducedMotion,
      });
    }
    hearts = hearts.slice(-maxHearts);
    if (!frameId) frameId = requestAnimationFrame(draw);
  }

  return { play, playHeart, clear };
}
