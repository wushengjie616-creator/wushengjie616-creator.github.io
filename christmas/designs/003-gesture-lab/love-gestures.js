// MediaPipe landmark indices. Measure directions in image space so horizontal means
// horizontal on screen, even when the camera aspect ratio differs from the viewport.
function detectHandEffects(sides, aspect) {
  const fingers = { index: 5, middle: 9, ring: 13, pinky: 17 };
  const freeFingers = [fingers.middle, fingers.ring, fingers.pinky];
  const direction = (a, b) => ({ x: b.x - a.x, y: b.y - a.y });
  const length = (v) => Math.hypot(v.x, v.y);
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const cosine = (a, b) => dot(a, b) / (length(a) * length(b));
  const distance = (a, b) => length(direction(a, b));
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function measure(record) {
    if (!record?.points || record.points.length < 21) return null;
    const points = record.points.map(({ x, y }) => ({ x: x * aspect, y }));
    const scale = Math.max(distance(points[0], points[9]), distance(points[5], points[17]));
    return scale > 0 ? { points, scale } : null;
  }

  function extended({ points: p, scale }, base, alignment = 0.68, reach = 0.46) {
    const axis = direction(p[base], p[base + 3]);
    const proximal = direction(p[base], p[base + 1]);
    const distal = direction(p[base + 1], p[base + 3]);
    const tip = direction(p[base + 2], p[base + 3]);
    return length(axis) > scale * reach && cosine(proximal, distal) > alignment && cosine(axis, tip) > alignment;
  }

  function matchesL(hand) {
    const { points: p, scale } = hand;
    if (!extended(hand, fingers.index, 0.54)) return false;
    const thumb = direction(p[2], p[4]);
    const index = direction(p[5], p[8]);
    const sideways = (point) => Math.abs(cross(index, direction(p[5], point))) / length(index);
    // A thumb tucked into a pointing pose stays close to its base on this axis.
    const thumbSpread = sideways(p[4]) - sideways(p[2]);
    return thumbSpread > scale * 0.15
      && Math.abs(cosine(thumb, index)) <= 0.62
      && freeFingers.every((finger) => !extended(hand, finger));
  }

  function pointingTip(hand, isL) {
    if (!hand || isL || !extended(hand, fingers.index)) return null;
    const p = hand.points;
    const index = direction(p[5], p[8]);
    return -index.y >= length(index) * 0.87
      && freeFingers.every((finger) => !extended(hand, finger))
      ? { x: p[8].x / aspect, y: p[8].y } : null;
  }

  function matchesE(hand) {
    const p = hand.points;
    const sign = Math.sign(p[8].x - p[5].x);
    return [fingers.index, fingers.middle, fingers.ring].every((finger) => {
      const axis = direction(p[finger], p[finger + 3]);
      return extended(hand, finger) && sign * axis.x >= length(axis) * 0.89;
    }) && !extended(hand, fingers.pinky);
  }

  function joinedFingertips(a, b) {
    const p = a.points;
    const q = b.points;
    const scale = (a.scale + b.scale) / 2;
    const indexGap = distance(p[8], q[8]) / scale;
    const thumbGap = distance(p[4], q[4]) / scale;
    if (indexGap > 0.36 || thumbGap > 0.43) return null;

    const indexContact = midpoint(p[8], q[8]);
    const thumbContact = midpoint(p[4], q[4]);
    const opening = direction(indexContact, thumbContact);
    return { indexContact, thumbContact, opening, height: length(opening), scale };
  }

  function locateHeart(a, b, { indexContact, thumbContact, opening, height, scale }) {
    if (height < 0.28 * scale || height > 1.9 * scale || opening.y < height * 0.5) return null;

    // Each index fingertip dips below its middle joint (PIP, landmark 6).
    // Project onto the heart's axis so the notch survives a tilted pose.
    const indexPip = fingers.index + 1;
    const notchDepth = ({ points: p }) => dot(opening, direction(p[indexPip], p[8])) / height;
    const leftDepth = notchDepth(a);
    const rightDepth = notchDepth(b);
    if (Math.min(leftDepth, rightDepth) < scale * 0.015 || leftDepth + rightDepth < scale * 0.11) return null;

    const sideOf = ({ points: p }) => cross(opening, direction(indexContact, p[indexPip])) / height;
    const leftSide = sideOf(a);
    const rightSide = sideOf(b);
    if (leftSide * rightSide >= 0 || Math.min(Math.abs(leftSide), Math.abs(rightSide)) < scale * 0.08) return null;

    // A few partly extended fingers across either hand distinguish an open heart from O.
    const openFingers = (hand) => freeFingers.filter((finger) => extended(hand, finger, 0.35, 0.33)).length;
    if (openFingers(a) + openFingers(b) < 3) return null;

    const center = midpoint(indexContact, thumbContact);
    return { x: center.x / aspect, y: center.y };
  }

  function matchesO(a, b, { indexContact, opening, height, scale }) {
    if (height < 0.34 * scale || height > 1.9 * scale) return false;

    // Both hands must bow away from the line between the two points of contact.
    // The projected opening can be narrow when the hands turn away from the camera.
    const sideOf = (point) => cross(opening, direction(indexContact, point)) / height;
    const aSide = sideOf(midpoint(a.points[6], a.points[3]));
    const bSide = sideOf(midpoint(b.points[6], b.points[3]));
    return aSide * bSide < 0 && Math.min(Math.abs(aSide), Math.abs(bSide)) > 0.07 * scale
      && Math.abs(aSide - bSide) > 0.22 * scale;
  }

  function hasRoundedTop(a, b, { opening, height, scale }) {
    // If both index tips rise clearly from their last joint, the outline closes
    // at the top of an O even if the spare fingers are extended.
    const tipRise = ({ points: p }) => dot(opening, direction(p[8], p[7])) / height;
    return Math.min(tipRise(a), tipRise(b)) > 0.12 * scale;
  }

  function matchesV(a, b) {
    const p = a.points;
    const q = b.points;
    if (!extended(a, fingers.index) || !extended(b, fingers.index)) return false;

    const pAxis = direction(p[5], p[8]);
    const qAxis = direction(q[5], q[8]);
    const opening = cosine(pAxis, qAxis);
    if (pAxis.y > -0.42 * length(pAxis) || qAxis.y > -0.42 * length(qAxis)
      || opening > 0.91 || opening < -0.48) return false;

    // A crossing between the knuckle and PIP on each finger leaves both upper
    // joints above it. Crossing near the tips makes an X instead.
    const r = direction(p[5], p[6]);
    const s = direction(q[5], q[6]);
    const denominator = cross(r, s);
    if (Math.abs(denominator) < 0.000001) return false;
    const gap = direction(p[5], q[5]);
    const t = cross(gap, s) / denominator;
    const u = cross(gap, r) / denominator;
    if (t < 0 || t >= 1 || u < 0 || u >= 1) return false;
    const intersectionY = p[5].y + t * r.y;
    return Math.max(p[6].y, p[7].y, q[6].y, q[7].y) < intersectionY;
  }

  const left = measure(sides.Left);
  const right = measure(sides.Right);
  const joined = left && right && joinedFingertips(left, right);
  const isO = joined && matchesO(left, right, joined);
  const heart = joined && locateHeart(left, right, joined);
  if (heart && !(isO && hasRoundedTop(left, right, joined))) return { letters: [], tips: [null, null], heart };

  const leftL = left && matchesL(left);
  const rightL = right && matchesL(right);
  const tips = [pointingTip(left, leftL), pointingTip(right, rightL)];
  // Keep the existing priority for two-hand letter poses.
  if (isO) return { letters: ["O"], tips };
  if (left && right && matchesV(left, right)) return { letters: ["V"], tips };
  const letters = [];
  if (leftL || rightL) letters.push("L");
  if (left && sides.Left.side === "Left" && matchesE(left)) letters.push("E");
  return { letters, tips };
}

function createLoveGestureDetector(onLetter, onHeart) {
  const states = new Map([..."LOVE", "heart"].map((name) => [name, { active: false, changedAt: null }]));
  const holdTime = 100;
  const releaseTime = 185;
  const maxFrameGap = 260;
  let lastFrame = -Infinity;

  function reset() {
    lastFrame = -Infinity;
    for (const state of states.values()) {
      state.active = false;
      state.changedAt = null;
    }
  }

  function update({ letters, heart }, now) {
    const interrupted = now - lastFrame > maxFrameGap;
    lastFrame = now;
    for (const [name, state] of states) {
      const held = name === "heart" ? Boolean(heart) : letters.includes(name);
      if (held === state.active) {
        state.changedAt = null;
        continue;
      }
      if (interrupted || state.changedAt === null) state.changedAt = now;
      if (now - state.changedAt < (held ? holdTime : releaseTime)) continue;
      state.active = held;
      state.changedAt = null;
      if (held && name === "heart") onHeart(heart, now);
      else if (held) onLetter(name, now);
    }
  }

  return { update, reset };
}

function createFingertipTracker() {
  const holdTime = 300;
  const tracks = [{}, {}];
  let lastFrame = -Infinity;
  return (tips, now) => {
    const stale = now - lastFrame > 260;
    lastFrame = now;
    const visible = [];
    for (const [index, tip] of tips.entries()) {
      if (!tip) {
        tracks[index] = {};
        continue;
      }
      const track = tracks[index];
      if (stale || track.since === undefined) {
        tracks[index] = { ...tip, since: now };
        continue;
      }
      track.x += (tip.x - track.x) * 0.56;
      track.y += (tip.y - track.y) * 0.56;
      if (now - track.since >= holdTime) {
        visible.push({ index, x: track.x, y: track.y, startedAt: track.since + holdTime });
      }
    }
    return visible;
  };
}
