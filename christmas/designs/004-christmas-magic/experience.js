const ui = Object.fromEntries([
  'art', 'camera', 'pointer', 'video', 'camera-view', 'hand-count', 'guide', 'chapter', 'instruction',
  'gesture-key', 'pointer-actions', 'advance', 'decorations', 'live-actions', 'reset', 'leave', 'notice', 'chapters',
].map((id) => [id, document.getElementById(id)]));
const stage = ui.art.closest('.stage');
const artwork = createArtwork(ui.art);
const gestures = createGestureReader();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const ornamentRandom = makeRandom(727);
const ringRandom = makeRandom(241208);
const RING_SAMPLE_SECONDS = 0.4;
const now = () => performance.now() / 1000;
const names = { bell: '铃铛', bow: '蝴蝶结', gift: '礼物盒' };
const cameraLabel = ui.camera.innerHTML;
let mode = '';
let sessionId = 0;
let stream;
let model;
let modelPromise;
let lastVideo = -1;
let lastFrame = -Infinity;
let rightTracked = false;
let messageUntil = 0;
let pointerId = null;
let lastDecoration = -Infinity;

function freshState(phase) {
  return {
    phase,
    trail: { points: [], distanceSinceRing: 0, newStroke: true },
    travel: 0, weave: [], formedAt: Infinity, litAt: Infinity,
    ornaments: [], snowShowers: [], glowAt: -Infinity,
  };
}

let state = freshState('gallery');

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function notice(message = '') {
  ui.notice.hidden = !message;
  setText(ui.notice, message);
}

function canGrow() {
  return state.travel >= (mode === 'pointer' ? 0.36 : 0.30);
}

function refreshGuide() {
  const phase = state.phase;
  const gallery = phase === 'gallery';
  const mouse = mode === 'pointer';
  const chapter = { waiting: 1, painting: 2, forming: 3, formed: 4, lit: 4 }[phase];
  stage.dataset.phase = phase;
  stage.dataset.mode = mode;
  ui.guide.hidden = gallery;
  ui['live-actions'].hidden = gallery;
  ui['camera-view'].hidden = mode !== 'camera';
  ui['pointer-actions'].hidden = !mouse;
  ui.decorations.hidden = phase !== 'lit';
  ui.advance.hidden = phase !== 'painting' && phase !== 'formed';
  ui.advance.disabled = phase === 'painting' && !canGrow();
  setText(ui.advance, phase === 'formed' ? '点亮树顶' : '让树生长');
  ui['gesture-key'].hidden = mouse || phase !== 'lit';
  setText(ui['gesture-key'], '画圈飘雪 · 捏合挂铃铛 · 双手比心挂蝴蝶结 · 比耶放礼物 · 张掌洒星光');
  for (const [index, item] of [...ui.chapters.children].entries()) {
    if (index + 1 === chapter) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  }
  if (gallery) return;
  const label = { waiting: '01  /  AWAKENING', painting: '02  /  LIGHT PAINTING', forming: '03  /  FORMATION',
    formed: '04  /  CHRISTMAS AWAKENING', lit: 'CHRISTMAS AWAKENING' }[phase];
  const line = {
    waiting: mouse ? '在画面上移动鼠标，或用手指滑动' : '把右手伸到镜头前，唤出食指的光',
    painting: mouse ? (canGrow() ? '光已经够了，可以继续绘制，或让它长成树' : '移动指尖，让金色星光绕圈')
      : (canGrow() ? '双手张掌，停留约半秒，收笔成树' : rightTracked ? '移动右手食指，画出一串金色光环' : '把右手放回镜头里，继续绘光'),
    forming: mouse ? '光轨正在汇成圣诞树' : '放松双手，光轨正在汇成圣诞树',
    formed: mouse ? '点亮树顶，看看金光怎样落下来' : '再次双手张掌，停留约半秒，点亮树顶',
    lit: mouse ? '给你的圣诞树添上一件装饰' : '圣诞树已点亮，试试用手势装饰它',
  }[phase];
  setText(ui.chapter, label);
  if (now() >= messageUntil) setText(ui.instruction, line);
}

function say(message) {
  messageUntil = now() + 2.5;
  setText(ui.instruction, message);
}

function changePhase(phase) {
  state.phase = phase;
  if (phase !== 'formed') gestures.reset(mode === 'camera' && (phase === 'forming' || phase === 'lit'));
  refreshGuide();
}

function resetExperience() {
  state = freshState(mode ? 'waiting' : 'gallery');
  messageUntil = 0;
  lastDecoration = -Infinity;
  gestures.reset();
  refreshGuide();
}

function recordTip(target, at) {
  const track = state.trail;
  if (!target) {
    track.tip = undefined;
    return;
  }
  const gap = !track.tip || (mode === 'camera' && at - track.lastSeen > 0.28);
  track.lastSeen = at;
  const tip = gap || mode === 'pointer' ? target : { x: mix(track.tip.x, target.x, 0.69), y: mix(track.tip.y, target.y, 0.69) };
  track.tip = tip;
  if (gap) {
    track.distanceTip = tip;
    track.distanceSinceRing = 0;
    track.newStroke = true;
  } else {
    const distance = Math.hypot(tip.x - track.distanceTip.x, tip.y - track.distanceTip.y);
    if (distance >= 0.0075) {
      track.distanceTip = tip;
      track.distanceSinceRing += distance;
      state.travel += distance;
    }
  }
  sampleTip(at);
}

function sampleTip(at) {
  const track = state.trail;
  if (!track.tip || (!track.newStroke && track.distanceSinceRing < 0.014)) return;
  const previous = track.points.at(-1);
  if (previous && at < previous.t + RING_SAMPLE_SECONDS) return;
  const energy = track.newStroke ? 0.18 : clamp(track.distanceSinceRing / (at - previous.t), 0.12, 1);
  let duration = 1;
  if (!track.newStroke) {
    const { width, height } = ui.art.getBoundingClientRect();
    const dx = (track.tip.x - previous.x) * width;
    const dy = (track.tip.y - previous.y) * height;
    const displacement = Math.hypot(dx, dy) / Math.max(1, Math.min(width, height));
    duration = mix(1, RING_MAX_SECONDS, clamp((displacement - 0.025) / 0.31));
  }
  track.points.push({
    ...track.tip, t: at, energy, duration,
    radius: mix(0.132, 0.352, ringRandom()),
    angle: ringRandom() * TWO_PI,
  });
  track.distanceSinceRing = 0;
  track.newStroke = false;
  if (track.points.length > 100) track.points.shift();
}

function grow(at) {
  if (state.phase !== 'painting' || !canGrow()) return;
  state.weave = state.trail.points.flatMap((ring) => Array.from({ length: 6 }, (_, i) => ({
    ...ring,
    angle: ring.angle + i * TWO_PI / 6,
    turn: Math.sin(ring.x * 13 + ring.y * 8 + i),
    bright: i === 0 || (i === 3 && ring.energy > 0.48),
  })));
  state.formedAt = at;
  changePhase('forming');
}

function light(at) {
  if (state.phase !== 'formed') return;
  state.litAt = at;
  changePhase('lit');
  say('圣诞快乐，你亲手点亮了它');
}

function decorate(kind, at, origin = { x: 0.5, y: 0.44 }) {
  if (state.phase !== 'lit' || at - lastDecoration < 0.75) return;
  if (!names[kind] && kind !== 'snow' && kind !== 'glow') return;
  lastDecoration = at;
  if (kind === 'snow') {
    state.snowShowers = state.snowShowers.filter((shower) => at - shower.born < SNOW_SHOWER_SECONDS);
    state.snowShowers.push({ born: at, origin });
    say('细雪洒进树枝之间');
  } else if (kind === 'glow') {
    state.glowAt = at;
    say('星光从树顶洒下');
  } else {
    if (state.ornaments.length === 12) state.ornaments.shift();
    const theta = ornamentRandom() * TWO_PI;
    const y = kind === 'gift' ? 0 : 0.21 + ornamentRandom() * 0.60;
    const radius = kind === 'gift' ? (0.29 + ornamentRandom() * 0.10) : 0.34 * (1 - y) + 0.018;
    state.ornaments.push({ kind, born: at, origin, target: { x: Math.cos(theta) * radius, y, z: Math.sin(theta) * radius } });
    say(kind === 'gift' ? '一份礼物落到树下' : `一枚${names[kind]}落在枝头`);
  }
}

function readVideo(at) {
  if (mode !== 'camera' || ui.video.readyState < 2 || !model || at - lastFrame < 1 / 22 || lastVideo === ui.video.currentTime) return;
  lastVideo = ui.video.currentTime;
  lastFrame = at;
  const aspect = ui.video.videoWidth / ui.video.videoHeight || 1;
  const hands = readHands(model.recognizeForVideo(ui.video, at * 1000), aspect);
  const [left, right] = hands;
  const rightTip = right?.side === 'Right' ? right.points[8] : null;
  setText(ui['hand-count'], rightTip ? (left ? '双手已入镜' : '右手已入镜') : '等待右手');
  if (Boolean(rightTip) !== rightTracked) {
    rightTracked = Boolean(rightTip);
    refreshGuide();
  }
  if (state.phase === 'waiting' && rightTip) changePhase('painting');
  if (state.phase === 'painting') {
    const ready = canGrow();
    recordTip(rightTip && !bothPalmsOpen(hands) ? screenPoint(rightTip) : null, at);
    if (ready !== canGrow()) refreshGuide();
  }
  const action = gestures.update(hands, state.phase, at, aspect, canGrow());
  if (!action) return;
  if (action.kind === 'grow') grow(at);
  else if (action.kind === 'light') light(at);
  else decorate(action.kind, at, action.origin);
}

function restoreCameraButton() {
  ui.camera.disabled = false;
  if (ui.camera.innerHTML !== cameraLabel) ui.camera.innerHTML = cameraLabel;
}

function closeCamera() {
  sessionId += 1;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = undefined;
  ui.video.srcObject = null;
  lastVideo = -1;
  rightTracked = false;
  setText(ui['hand-count'], '等待右手');
  restoreCameraButton();
}

function releaseModel() {
  model?.close();
  model = undefined;
  modelPromise = undefined;
}

function enter(nextMode) {
  mode = nextMode;
  notice();
  resetExperience();
  ui.leave.focus({ preventScroll: true });
}

function goToGallery(message = '') {
  const active = mode;
  closeCamera();
  mode = '';
  resetExperience();
  notice(message);
  if (active === 'camera') ui.camera.focus({ preventScroll: true });
  if (active === 'pointer') ui.pointer.focus({ preventScroll: true });
}

async function startCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    notice('摄像头需要从本机服务或 HTTPS 页面打开。也可以直接用鼠标或触屏体验。');
    return;
  }
  closeCamera();
  const id = sessionId;
  notice();
  ui.camera.disabled = true;
  setText(ui.camera, '等待摄像头权限…');
  try {
    const input = await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    if (id !== sessionId) {
      input.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = input;
    input.getVideoTracks().forEach((track) => track.addEventListener('ended', () => {
      if (id === sessionId) goToGallery('摄像头已断开，可以重新开启或继续用鼠标体验。');
    }, { once: true }));
    ui.video.srcObject = input;
    await ui.video.play();
    if (id !== sessionId) return;
    setText(ui.camera, '正在加载手势识别…');
    modelPromise ??= loadHandModel().catch((error) => {
      modelPromise = undefined;
      throw error;
    });
    const loaded = await modelPromise;
    if (id !== sessionId) return;
    model = loaded;
    restoreCameraButton();
    enter('camera');
  } catch (error) {
    if (id !== sessionId) return;
    const messages = {
      NotAllowedError: '摄像头权限未开启。可以在浏览器中允许摄像头，或用鼠标或触屏体验。',
      NotFoundError: '没有找到摄像头，可以用鼠标或触屏体验。',
      NotReadableError: '摄像头暂时无法读取，请检查其他应用是否正在使用它。',
    };
    goToGallery(messages[error.name] || '手势识别暂时不可用。请检查网络后重试，也可以用鼠标或触屏体验。');
    ui.camera.focus({ preventScroll: true });
  }
}

function paintPointer(event) {
  if (mode !== 'pointer' || (event.pointerType !== 'mouse' && event.pointerId !== pointerId)) return;
  if (state.phase === 'waiting') changePhase('painting');
  if (state.phase !== 'painting') return;
  const rect = ui.art.getBoundingClientRect();
  const ready = canGrow();
  recordTip({ x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) }, now());
  if (ready !== canGrow()) refreshGuide();
}

ui.camera.addEventListener('click', startCamera);
ui.pointer.addEventListener('click', () => {
  closeCamera();
  enter('pointer');
});
ui.reset.addEventListener('click', resetExperience);
ui.leave.addEventListener('click', () => goToGallery());
ui.art.addEventListener('pointerdown', (event) => {
  if (mode !== 'pointer' || event.pointerType === 'mouse' || pointerId !== null) return;
  pointerId = event.pointerId;
  ui.art.setPointerCapture(pointerId);
  paintPointer(event);
});
ui.art.addEventListener('pointermove', paintPointer);
ui.art.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && pointerId === null) recordTip(null, now());
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  ui.art.addEventListener(type, (event) => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    recordTip(null, now());
  });
}
ui.advance.addEventListener('click', () => {
  if (state.phase === 'painting') grow(now());
  else light(now());
  if (ui.advance.hidden) ui.reset.focus({ preventScroll: true });
});
ui.decorations.addEventListener('click', (event) => {
  const button = event.target.closest('[data-decoration]');
  if (button) decorate(button.dataset.decoration, now());
});
window.addEventListener('pagehide', () => {
  if (mode === 'camera' || stream || ui.camera.disabled) goToGallery();
  if (model) releaseModel();
});

const begun = now();
let animationFrame = 0;
function frame() {
  const at = now();
  if (mode === 'camera') {
    try {
      readVideo(at);
    } catch (error) {
      goToGallery('手势识别中断了。可以重新开启摄像头，或切换到鼠标体验。');
      releaseModel();
    }
  }
  if (state.phase === 'painting') sampleTip(at);
  if (state.phase === 'forming' && at - state.formedAt >= GROWTH_SECONDS) {
    changePhase('formed');
    if (mode === 'pointer' && document.activeElement === ui.reset) ui.advance.focus({ preventScroll: true });
  }
  if (messageUntil && at > messageUntil) {
    messageUntil = 0;
    refreshGuide();
  }
  artwork.render(state, at, reducedMotion.matches ? 2 : at - begun);
  animationFrame = requestAnimationFrame(frame);
}
new ResizeObserver(artwork.resize).observe(ui.art);
window.addEventListener('resize', artwork.resize);
// Skip the idle animation in hidden tabs while keeping the media clock monotonic on return.
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(animationFrame);
  if (!document.hidden) animationFrame = requestAnimationFrame(frame);
});
artwork.resize();
refreshGuide();
animationFrame = requestAnimationFrame(frame);
