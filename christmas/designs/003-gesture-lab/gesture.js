const TASKS_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
const MODEL_ORIGIN = "https://storage.googleapis.com/mediapipe-models";
const STABLE_GESTURE_MS = 200;
const MIN_GESTURE_SCORE = 0.55;
const FACE_HOLD_MS = 150;

const elements = Object.fromEntries([
  "video", "video-size", "workspace", "placeholder", "device", "start", "stop", "retry", "notice",
  "hand-state", "left-hand", "right-hand", "face-state", "face-hint", "left-eye", "right-eye",
  "jaw", "smile", "avatar", "avatar-state", "composite", "palette",
  "love-balloons",
].map((id) => [id, document.getElementById(id)]));
const { video, workspace, placeholder, device, start, stop, retry, notice, avatar, composite, palette } = elements;
const background = composite.getContext("2d");
const swatches = [...palette.querySelectorAll('input[type="color"]')];
const loveEffects = createLoveEffects(elements["love-balloons"]);
const loveDetector = createLoveGestureDetector(loveEffects.play, loveEffects.playHeart);
const media = navigator.mediaDevices;
const supportedCamera = window.isSecureContext && Boolean(media?.getUserMedia);
const labels = new Map([
  ["Open_Palm", "张掌"], ["Closed_Fist", "握拳"], ["Victory", "比耶"],
  ["Pointing_Up", "食指向上"], ["Thumb_Up", "拇指向上"], ["Thumb_Down", "拇指向下"],
  ["ILoveYou", "拇指、食指、小指伸开"],
]);
const models = {
  hand: {
    exportName: "GestureRecognizer",
    asset: "gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
    options: { numHands: 2 },
    label: "双手",
    interval: 1000 / 14,
  },
  face: {
    exportName: "FaceLandmarker",
    asset: "face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    options: { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
    label: "面部",
    interval: 1000 / 28,
  },
};

let session = null;
let vision = null;
let bundleAttempt = 0;
let modelQueue = Promise.resolve();
let rig = null;
let rigLoading = null;
let rigError = false;
let rigAttempt = 0;
let cameraNotice = "";
let deviceListRequest = 0;
let gestures = { left: null, right: null };

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function updateNotice() {
  const failed = Object.values(models).filter((model) => model.error);
  const messages = [
    cameraNotice,
    failed.length ? failed.map((model) => model.label).join("、") + "识别暂时不可用，请检查模型下载或重试。" : "",
    rigError ? "麋鹿画面暂时不可用，请检查网络和浏览器的 WebGL 支持。" : "",
  ].filter(Boolean);
  setText(notice, messages.join(" "));
  notice.hidden = !messages.length;
  retry.hidden = !(rigError || (session?.ready && failed.length));
}

async function loadVision() {
  if (!vision) {
    const bundle = TASKS_URL + "/vision_bundle.mjs";
    try {
      const api = await import(bundleAttempt ? bundle + "?retry=" + bundleAttempt : bundle);
      const files = await api.FilesetResolver.forVisionTasks(TASKS_URL + "/wasm");
      vision = { api, files };
    } catch (error) {
      bundleAttempt += 1;
      throw error;
    }
  }
  return vision;
}

function loadModel(model) {
  if (model.task || model.loading) return;
  model.error = null;
  // MediaPipe tasks load the same WASM glue. Initialize their graphs in order.
  model.loading = modelQueue.then(async () => {
    const { api, files } = await loadVision();
    model.task = await api[model.exportName].createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL_ORIGIN + "/" + model.asset, delegate: "CPU" },
      runningMode: "VIDEO",
      ...model.options,
    });
  }).catch((error) => {
    model.error = error;
    console.error(model.label + "模型启动失败", error);
  }).finally(() => {
    model.loading = null;
    updateStatus(session);
    updateNotice();
  });
  modelQueue = model.loading;
}

function loadAvatar() {
  if (rig || rigLoading) return;
  rigError = false;
  setText(elements["avatar-state"], "加载麋鹿中");
  elements["avatar-state"].hidden = false;
  rigLoading = createReindeer(avatar, rigAttempt++).then((model) => {
    rig = model;
    applyPalette();
  }).catch((error) => {
    rigError = true;
    console.error("麋鹿模型启动失败", error);
  }).finally(() => {
    rigLoading = null;
    updateStatus(session);
    updateNotice();
  });
}

function applyPalette() {
  if (!rig) return;
  rig.setColors(Object.fromEntries(swatches.map((input) => [input.name, input.value])));
  rig.draw(session?.face ?? null, performance.now(), session?.trees, !session?.ready);
}

function updateStatus(active) {
  if (active?.ready) {
    const handCount = active.handCount;
    const handStatus = [
      [models.hand.error, "双手识别不可用"],
      [!models.hand.task, "加载双手模型中"],
      [handCount === 2, "双手入镜 · 42 个关键点"],
      [handCount === 1, "单手入镜 · 21 个关键点"],
    ].find(([condition]) => condition);
    setText(elements["hand-state"], handStatus?.[1] || "等待手进入镜头");

    const faceStatus = [
      [models.face.error, "面部识别不可用"],
      [!models.face.task, "加载面部模型中"],
      [active.face, "面部追踪中"],
    ].find(([condition]) => condition);
    setText(elements["face-state"], faceStatus?.[1] || "等待脸进入镜头");
  } else {
    setText(elements["hand-state"], "等待摄像头");
    setText(elements["face-state"], "等待摄像头");
  }

  const isTracking = Boolean(active?.face);
  const hint = isTracking ? "试试单独眨眼、微笑或缓慢左右转头。" : "让脸和双手完整进入镜头，头顶可留些空间给鹿角。";
  setText(elements["face-hint"], hint);
  avatar.style.visibility = !active?.ready || isTracking || active.trees.length ? "" : "hidden";
  const avatarState = rigError ? "麋鹿显示不可用" : "加载麋鹿中";
  setText(elements["avatar-state"], avatarState);
  elements["avatar-state"].hidden = Boolean(rig);
}

function publishGestures(left, right) {
  if (left === gestures.left && right === gestures.right) return;
  const previousHands = gestures;
  gestures = { left, right };
  document.dispatchEvent(new CustomEvent("gesturechange", {
    detail: {
      gesture: left || right,
      previousGesture: previousHands.left || previousHands.right,
      hands: { ...gestures },
      previousHands: { ...previousHands },
    },
  }));
}

function clearReadouts() {
  publishGestures(null, null);
  for (const id of ["left-hand", "right-hand", "left-eye", "right-eye", "jaw", "smile"]) {
    setText(elements[id], "—");
    delete elements[id].dataset.gesture;
  }
}

function updateHands(active, detection, now) {
  // Use the task's anatomical side for the unmirrored model input, regardless of detection order.
  const handedness = detection.handednesses ?? detection.handedness;
  const seen = detection.landmarks.map((points, index) => {
    const hand = handedness?.[index]?.[0];
    return { points, category: detection.gestures[index]?.[0], side: hand?.categoryName, handednessScore: hand?.score ?? 0 };
  }).sort((a, b) => b.handednessScore - a.handednessScore);
  const sides = { Left: null, Right: null };
  const unassigned = [];
  for (const hand of seen) {
    if ((hand.side === "Left" || hand.side === "Right") && !sides[hand.side]) sides[hand.side] = hand;
    else unassigned.push(hand);
  }
  // If both estimates give the same side, keep the higher-confidence side assignment.
  for (const side of ["Left", "Right"]) {
    if (!sides[side]) sides[side] = unassigned.shift();
  }
  active.handCount = seen.length;

  for (const side of ["Left", "Right"]) {
    const slot = active.hands[side];
    const hand = sides[side];
    const category = hand?.category;
    const candidate = labels.has(category?.categoryName) && category.score >= MIN_GESTURE_SCORE ? category.categoryName : null;
    if (slot.candidate !== candidate) {
      slot.candidate = candidate;
      slot.since = now;
    }
    if (!hand || now - slot.since >= STABLE_GESTURE_MS) slot.stable = candidate;
    const target = elements[side.toLowerCase() + "-hand"];
    const label = slot.stable ? labels.get(slot.stable) : hand ? "已入镜" : "—";
    const confidence = slot.stable && slot.stable === candidate ? " " + Math.round(category.score * 100) + "%" : "";
    setText(target, label + confidence);
    if (slot.stable) target.dataset.gesture = slot.stable;
    else delete target.dataset.gesture;
  }
  publishGestures(active.hands.Left.stable, active.hands.Right.stable);
  const effects = detectHandEffects(sides, video.videoWidth / video.videoHeight || 1);
  loveDetector.update(effects, now);
  active.trees = active.trackFingertips(effects.tips, now);
}

function readFace(result) {
  const points = result.faceLandmarks[0];
  if (!points?.length) return null;
  const scores = new Map(result.faceBlendshapes?.[0]?.categories.map((category) => [category.categoryName, category.score]));
  const score = (name) => scores.get(name) || 0;
  const forehead = points[10];
  const chin = points[152];
  const leftEdge = points[234];
  const rightEdge = points[454];
  return {
    x: (leftEdge.x + rightEdge.x) / 2,
    y: (forehead.y + chin.y) / 2,
    width: Math.abs(rightEdge.x - leftEdge.x),
    height: Math.abs(chin.y - forehead.y),
    matrix: result.facialTransformationMatrixes?.[0]?.data,
    eyeLeft: score("eyeBlinkLeft"),
    eyeRight: score("eyeBlinkRight"),
    jaw: score("jawOpen"),
    smileLeft: score("mouthSmileLeft"),
    smileRight: score("mouthSmileRight"),
    lookXLeft: score("eyeLookOutLeft") - score("eyeLookInLeft"),
    lookXRight: score("eyeLookOutRight") - score("eyeLookInRight"),
    lookYLeft: score("eyeLookUpLeft") - score("eyeLookDownLeft"),
    lookYRight: score("eyeLookUpRight") - score("eyeLookDownRight"),
    browLeft: score("browOuterUpLeft") - score("browDownLeft"),
    browRight: score("browOuterUpRight") - score("browDownRight"),
  };
}

function updateFace(active, detection, now) {
  const face = readFace(detection);
  if (face) {
    active.face = face;
    active.lastFaceSeen = now;
  } else if (now - active.lastFaceSeen >= FACE_HOLD_MS) {
    active.face = null;
  }
  const current = active.face;
  const values = {
    "left-eye": current?.eyeLeft, "right-eye": current?.eyeRight,
    jaw: current?.jaw, smile: current && (current.smileLeft + current.smileRight) / 2,
  };
  for (const [id, value] of Object.entries(values)) {
    setText(elements[id], current ? Math.round(value * 100) + "%" : "—");
  }
}

function updateVideoSize() {
  const { videoWidth, videoHeight } = video;
  if (!(videoWidth && videoHeight)) return;
  if (composite.width !== videoWidth || composite.height !== videoHeight) {
    composite.width = videoWidth;
    composite.height = videoHeight;
  }
  workspace.style.setProperty("--camera-aspect", videoWidth + " / " + videoHeight);
  setText(elements["video-size"], videoWidth + " × " + videoHeight + " · 镜像");
}

function paintVideo(face) {
  const { width, height } = composite;
  background.save();
  background.setTransform(-1, 0, 0, 1, width, 0);
  background.drawImage(video, 0, 0, width, height);
  if (face && rig && "filter" in background) {
    // Soften residual facial details at the edges of the modeled head.
    background.beginPath();
    background.ellipse(face.x * width, face.y * height, face.width * width * 0.54, face.height * height * 0.54, 0, 0, Math.PI * 2);
    background.clip();
    background.filter = "blur(" + Math.max(10, Math.round(face.width * width * 0.14)) + "px)";
    background.drawImage(video, 0, 0, width, height);
  }
  background.restore();
}

function runTracking(active) {
  let lastVideoTime = -1;
  let lastFaceAt = -Infinity;
  let lastHandsAt = -Infinity;

  function fail(model, error) {
    model.error = error;
    const task = model.task;
    model.task = null;
    try {
      task.close();
    } catch (closeError) {
      console.debug(model.label + "模型释放失败", closeError);
    }
    console.error(model.label + "识别中断", error);
    updateNotice();
  }

  function frame(now) {
    if (session !== active) return;
    if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const faceModel = models.face;
      const handModel = models.hand;
      if (faceModel.task && now - lastFaceAt >= faceModel.interval) {
        lastFaceAt = now;
        try {
          updateFace(active, faceModel.task.detectForVideo(video, now), now);
        } catch (error) {
          fail(faceModel, error);
          active.lastFaceSeen = -Infinity;
          updateFace(active, { faceLandmarks: [] }, now);
        }
      }
      if (handModel.task && now - lastHandsAt >= handModel.interval) {
        lastHandsAt = now;
        try {
          updateHands(active, handModel.task.recognizeForVideo(video, now), now);
        } catch (error) {
          fail(handModel, error);
          updateHands(active, { landmarks: [] }, now);
        }
      }
      paintVideo(active.face);
      updateStatus(active);
    }
    if (active.trees.length && now - lastHandsAt > 260) {
      active.trees = [];
      updateStatus(active);
    }
    if (active.face || active.trees.length) rig?.draw(active.face, now, active.trees, false);
    active.frame = requestAnimationFrame(frame);
  }

  active.frame = requestAnimationFrame(frame);
}

function releaseStream(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function stopCamera() {
  const active = session;
  session = null;
  cancelAnimationFrame(active?.frame ?? 0);
  releaseStream(active?.stream);
  video.pause();
  video.srcObject = null;
  workspace.style.removeProperty("--camera-aspect");
  setText(placeholder, "摄像头尚未开启");
  placeholder.hidden = false;
  start.disabled = !supportedCamera;
  stop.disabled = true;
  setText(elements["video-size"], "镜像预览");
  clearReadouts();
  loveDetector.reset();
  loveEffects.clear();
  background.clearRect(0, 0, composite.width, composite.height);
  cameraNotice = "";
  updateStatus(null);
  updateNotice();
  rig?.draw(null, performance.now());
}

function cameraError(error) {
  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "摄像头权限未开启。请检查浏览器对当前页面的授权，以及系统隐私设置中对浏览器的授权。";
    case "NotFoundError":
    case "OverconstrainedError":
      return "找不到所选摄像头。请接好摄像头，或切回默认摄像头后重试。";
    case "NotReadableError":
    case "AbortError":
      return "摄像头暂时无法读取。请关闭正在使用摄像头的应用，或尝试切换设备。";
    default:
      return "摄像头开启失败。请检查系统摄像头设置后重试。";
  }
}

async function refreshDevices() {
  const request = ++deviceListRequest;
  let inputs;
  try {
    inputs = await media.enumerateDevices();
  } catch (error) {
    console.debug("无法列出摄像头", error);
    return;
  }
  if (request !== deviceListRequest) return;
  const preferredId = session?.stream?.getVideoTracks()[0]?.getSettings().deviceId || device.value;
  const cameras = inputs.filter((input) => input.kind === "videoinput" && input.deviceId);
  device.replaceChildren(new Option("默认摄像头", ""), ...cameras.map((camera, index) => (
    new Option(camera.label || "摄像头 " + (index + 1), camera.deviceId)
  )));
  device.value = cameras.some((camera) => camera.deviceId === preferredId) ? preferredId : "";
  device.disabled = cameras.length < 2;
}

async function startCamera(deviceId) {
  stopCamera();
  const active = {
    stream: null, frame: 0, ready: false, handCount: 0, face: null, lastFaceSeen: -Infinity,
    trees: [], trackFingertips: createFingertipTracker(),
    hands: {
      Left: { candidate: null, stable: null, since: 0 },
      Right: { candidate: null, stable: null, since: 0 },
    },
  };
  session = active;
  start.disabled = true;
  stop.disabled = false;
  setText(placeholder, "请允许浏览器使用摄像头");
  try {
    const constraints = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
    if (deviceId) constraints.deviceId = { exact: deviceId };
    else constraints.facingMode = { ideal: "user" };
    const stream = await media.getUserMedia({ video: constraints, audio: false });
    if (session !== active) {
      releaseStream(stream);
      return;
    }
    active.stream = stream;
    const [track] = stream.getVideoTracks();
    track.addEventListener("ended", () => {
      if (session !== active) return;
      stopCamera();
      cameraNotice = "摄像头已断开或权限已收回。请重新选择并开启摄像头。";
      updateNotice();
      void refreshDevices();
    });
    video.srcObject = stream;
    await video.play();
    if (session !== active) return;
    updateVideoSize();
    placeholder.hidden = true;
    active.ready = true;
    void refreshDevices();
    loadModel(models.face);
    loadModel(models.hand);
    loadAvatar();
    updateStatus(active);
    runTracking(active);
  } catch (error) {
    if (session !== active) return;
    stopCamera();
    cameraNotice = cameraError(error);
    updateNotice();
  }
}

palette.addEventListener("input", applyPalette);
palette.addEventListener("change", applyPalette);
loadAvatar();
new ResizeObserver(() => { if (!session?.ready) rig?.draw(null, performance.now()); }).observe(avatar);
retry.addEventListener("click", () => {
  loadAvatar();
  if (session?.ready) {
    loadModel(models.face);
    loadModel(models.hand);
  }
  updateStatus(session);
  updateNotice();
});

if (supportedCamera) {
  start.addEventListener("click", () => void startCamera(device.value));
  stop.addEventListener("click", stopCamera);
  device.addEventListener("change", () => { if (session) void startCamera(device.value); });
  media.addEventListener("devicechange", () => void refreshDevices());
  video.addEventListener("resize", updateVideoSize);
  window.addEventListener("pagehide", stopCamera);
  void refreshDevices();
} else {
  start.disabled = true;
  cameraNotice = "当前页面无法使用摄像头。请从本机地址打开，或使用支持摄像头的浏览器访问 HTTPS 页面。";
  updateNotice();
}
