const HAND_TASKS_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const HAND_SIDES = ['Left', 'Right'];
let handModelAttempts = 0;

async function loadHandModel() {
  const attempt = handModelAttempts++;
  const bundle = HAND_TASKS_URL + '/vision_bundle.mjs';
  const { FilesetResolver, GestureRecognizer } = await import(attempt ? `${bundle}?retry=${attempt}` : bundle);
  const files = await FilesetResolver.forVisionTasks(HAND_TASKS_URL + '/wasm');
  return GestureRecognizer.createFromOptions(files, {
    baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.52,
  });
}

function readHands(result, aspect) {
  const handedness = result.handednesses ?? result.handedness;
  const found = result.landmarks.map((points, index) => {
    const label = handedness?.[index]?.[0];
    const gesture = result.gestures?.[index]?.[0];
    const palm = [0, 5, 9, 13, 17].reduce((center, joint) => ({
      x: center.x + points[joint].x / 5,
      y: center.y + points[joint].y / 5,
    }), { x: 0, y: 0 });
    const distance = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
    const scale = Math.max(distance(points[0], points[9]), distance(points[5], points[17]));
    const fingers = [5, 9, 13, 17].filter((base) => (
      distance(points[base], points[base + 3]) > scale * 0.53
      && distance(points[0], points[base + 3]) > distance(points[0], points[base + 1]) * 1.13
    ));
    return {
      points, palm, scale, side: label?.categoryName, confidence: label?.score || 0,
      open: (gesture?.categoryName === 'Open_Palm' && gesture.score >= 0.5)
        || (fingers.length === 4 && distance(points[4], points[5]) > scale * 0.39),
      pinched: scale > 0 && distance(points[4], points[8]) < scale * 0.24,
      victory: gesture?.categoryName === 'Victory' && gesture.score >= 0.63,
    };
  }).sort((a, b) => b.confidence - a.confidence);
  const sides = {};
  const unassigned = [];
  for (const hand of found) {
    if (HAND_SIDES.includes(hand.side) && !sides[hand.side]) sides[hand.side] = hand;
    else unassigned.push(hand);
  }
  return HAND_SIDES.map((side) => sides[side] ?? unassigned.shift() ?? null);
}

function screenPoint({ x, y }) {
  return { x: clamp(1 - x), y: clamp(y) };
}

function bothPalmsOpen([left, right]) {
  return Boolean(left?.open && right?.open && Math.abs(left.palm.x - right.palm.x) > 0.17);
}

function heartCenter(left, right, aspect) {
  const projection = ({ x, y }) => ({ x: x * aspect, y });
  const a = left.points.map(projection);
  const b = right.points.map(projection);
  const scale = (left.scale + right.scale) / 2;
  if (scale <= 0) return null;
  const vector = (p, q) => ({ x: q.x - p.x, y: q.y - p.y });
  const length = (v) => Math.hypot(v.x, v.y);
  const dot = (p, q) => p.x * q.x + p.y * q.y;
  const middle = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  if (length(vector(a[8], b[8])) > scale * 0.36 || length(vector(a[4], b[4])) > scale * 0.43) return null;

  const top = middle(a[8], b[8]);
  const bottom = middle(a[4], b[4]);
  const opening = vector(top, bottom);
  const height = length(opening);
  if (height < scale * 0.28 || height > scale * 1.9 || opening.y < height * 0.5) return null;

  // Index tips sit below their middle joints at the notch of the heart.
  const along = (p, q) => dot(opening, vector(p, q)) / height;
  const across = (p) => (opening.x * (p.y - top.y) - opening.y * (p.x - top.x)) / height;
  const notchA = along(a[6], a[8]);
  const notchB = along(b[6], b[8]);
  const sideA = across(a[6]);
  const sideB = across(b[6]);
  if (Math.min(notchA, notchB) < scale * 0.015 || notchA + notchB < scale * 0.11) return null;
  if (sideA * sideB >= 0 || Math.min(Math.abs(sideA), Math.abs(sideB)) < scale * 0.08) return null;

  function openFingers(points, handScale) {
    const aligned = (p, q) => dot(p, q) > length(p) * length(q) * 0.35;
    return [9, 13, 17].filter((base) => {
      const axis = vector(points[base], points[base + 3]);
      const first = vector(points[base], points[base + 1]);
      const rest = vector(points[base + 1], points[base + 3]);
      const last = vector(points[base + 2], points[base + 3]);
      return length(axis) > handScale * 0.33 && aligned(first, rest) && aligned(axis, last);
    }).length;
  }
  if (openFingers(a, left.scale) + openFingers(b, right.scale) < 3) return null;

  // An O can also bring the fingertips together, but its index tips rise at the top.
  const arcA = across(middle(a[6], a[3]));
  const arcB = across(middle(b[6], b[3]));
  const round = height >= scale * 0.34 && arcA * arcB < 0
    && Math.min(Math.abs(arcA), Math.abs(arcB)) > scale * 0.07 && Math.abs(arcA - arcB) > scale * 0.22;
  if (round && Math.min(along(a[8], a[7]), along(b[8], b[7])) > scale * 0.12) return null;
  return { x: (top.x + bottom.x) / (2 * aspect), y: (top.y + bottom.y) / 2 };
}

function createGestureReader() {
  let pose = '';
  let poseSince = 0;
  let poseFired = false;
  let circles = [[], []];
  let previous = -Infinity;
  let waitingForOpenRelease = false;
  let releaseSince = null;
  const duration = { grow: 0.45, light: 0.57, bow: 0.33, bell: 0.3, gift: 0.39, glow: 0.74 };

  function reset(requireOpenRelease = false) {
    pose = '';
    poseFired = false;
    circles = [[], []];
    previous = -Infinity;
    waitingForOpenRelease = requireOpenRelease;
    releaseSince = null;
  }

  function hold(candidate, at, origin) {
    if (candidate !== pose) {
      pose = candidate;
      poseSince = at;
      poseFired = false;
    }
    if (!candidate || poseFired || at - poseSince < duration[candidate]) return null;
    poseFired = true;
    return { kind: candidate, origin };
  }

  function traceCircle(history, tip, at, aspect) {
    while (history.length && history[0].at < at - 2.2) history.shift();
    const p = { x: tip.x * aspect, y: tip.y, at };
    const previous = history.at(-1);
    if (previous && Math.hypot(p.x - previous.x, p.y - previous.y) < 0.009) return false;
    history.push(p);
    if (history.length < 13) return false;
    // Check closing loops of several lengths, retaining an ongoing trace during direction changes.
    for (let start = 0; start < history.length - 12; start += 2) {
      const points = history.slice(start);
      if (at - points[0].at < 0.47) continue;
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const width = bounds[1] - bounds[0];
      const height = bounds[3] - bounds[2];
      const minor = Math.min(width, height);
      if (minor < 0.072 || Math.max(width, height) > minor * 2.2) continue;
      if (Math.hypot(p.x - points[0].x, p.y - points[0].y) > minor * 0.44) continue;
      const cx = (bounds[0] + bounds[1]) * 0.5;
      const cy = (bounds[2] + bounds[3]) * 0.5;
      let total = 0;
      let travel = 0;
      let angle = Math.atan2(points[0].y - cy, points[0].x - cx);
      for (const point of points.slice(1)) {
        const next = Math.atan2(point.y - cy, point.x - cx);
        const change = ((next - angle + 3 * Math.PI) % TWO_PI) - Math.PI;
        total += change;
        travel += Math.abs(change);
        angle = next;
      }
      if (Math.abs(total) > 5.10 && Math.abs(total) > travel * 0.83) return true;
    }
    return false;
  }

  function update(hands, phase, at, aspect, canGrow) {
    if (at - previous > 0.29) reset(waitingForOpenRelease);
    previous = at;
    const [a, b] = hands;
    const both = Boolean(a && b);
    const open = bothPalmsOpen(hands);
    if (waitingForOpenRelease) {
      if (open) releaseSince = null;
      else {
        releaseSince ??= at;
        if (at - releaseSince >= 0.18) waitingForOpenRelease = false;
      }
    }
    if (phase === 'painting') return hold(canGrow && open ? 'grow' : '', at);
    if (phase === 'formed') return hold(open && !waitingForOpenRelease ? 'light' : '', at);
    if (phase !== 'lit') return null;

    const heart = both && heartCenter(a, b, aspect);
    const palmsNear = both && Math.hypot((a.palm.x - b.palm.x) * aspect, a.palm.y - b.palm.y) < (a.scale + b.scale) * 0.55;
    const candidate = hands.find((hand) => hand?.pinched || hand?.victory);
    let action = '';
    let origin;
    if (heart || palmsNear) {
      action = 'bow';
      origin = screenPoint(heart || { x: (a.palm.x + b.palm.x) / 2, y: (a.palm.y + b.palm.y) / 2 });
    } else if (candidate) {
      action = candidate.pinched ? 'bell' : 'gift';
      origin = screenPoint(candidate.points[8]);
    } else if (open && !waitingForOpenRelease) action = 'glow';
    if (action) {
      circles = [[], []];
      return hold(action, at, origin);
    }
    hold('', at);
    for (const [i, hand] of hands.entries()) {
      if (hand && traceCircle(circles[i], hand.points[8], at, aspect)) {
        circles = [[], []];
        return { kind: 'snow', origin: screenPoint(hand.points[8]) };
      }
      if (!hand) circles[i] = [];
    }
    return null;
  }

  return { update, reset };
}
