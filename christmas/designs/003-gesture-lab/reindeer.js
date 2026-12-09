// Original reindeer sculpt and expression rig. The character faces +Z.
async function createReindeer(canvas, attempt = 0) {
  const source = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js";
  const THREE = await import(attempt ? source + "?retry=" + attempt : source);
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff5ed, 0x857f98, 1.63));
  const light = (color, strength, position) => {
    const lamp = new THREE.DirectionalLight(color, strength);
    lamp.position.set(...position);
    scene.add(lamp);
  };
  light(0xffeed7, 2.15, [-3, 4, 5]);
  light(0xc3d8ff, 0.52, [4, 1, 5]);
  light(0xffe8bc, 1.55, [2, 5, -4]);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 8;
  const anchor = new THREE.Group();
  const head = new THREE.Group();
  anchor.add(head);
  scene.add(anchor);
  const fingertipTrees = createFingertipTrees(THREE);
  scene.add(fingertipTrees.group);

  const material = (color, roughness = 0.75, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const fur = material(0xffffff);
  const antlerMaterial = material(0xffffff, 0.59);
  const ribbon = material(0xffffff, 0.49);
  const ribbonEdge = material(0xffffff, 0.57);
  const browMaterial = material(0xffffff, 0.87);
  const brass = material(0xefc466, 0.33, 0.44);
  const leather = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.32, clearcoat: 0.36, clearcoatRoughness: 0.26,
  });
  const sclera = material(0xfff0d7, 0.45);
  const irisMaterial = material(0x6e3824, 0.38);
  const pupilMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x130b13, roughness: 0.21, clearcoat: 0.34,
  });
  const catchlight = new THREE.MeshBasicMaterial({ color: 0xfdf6e8 });
  const lidMaterial = material(0x563125);
  const mouthMaterial = material(0x54242b, 0.88);
  const tongueMaterial = material(0xb85c70, 0.62);
  const sphere = new THREE.SphereGeometry(1, 36, 24);

  function oval(parent, mat, position, scale) {
    const mesh = new THREE.Mesh(sphere, mat);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  function taperedCurve(parent, mat, path, base, tip) {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
    const segments = 25;
    const sides = 14;
    const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
    const points = geometry.attributes.position;
    const offset = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const center = curve.getPointAt(t);
      const radius = lerp(base, tip, t ** 0.85);
      for (let j = 0; j <= sides; j++) {
        const index = i * (sides + 1) + j;
        offset.fromBufferAttribute(points, index).sub(center).multiplyScalar(radius).add(center);
        points.setXYZ(index, offset.x, offset.y, offset.z);
      }
    }
    geometry.computeVertexNormals();
    parent.add(new THREE.Mesh(geometry, mat));
    oval(parent, mat, path.at(-1), [tip, tip, tip]);
  }

  const gaussian = (value, center, radius) => Math.exp(-(((value - center) / radius) ** 2));
  const widthAt = (n) => 0.91 * (1 + 0.145 * n - 0.08 * gaussian(n, -0.60, 0.34));
  function coatDepth(x, y, z) {
    const face = smoothstep(z, 0, 0.64);
    const muzzle = 0.47 * gaussian(x, 0, 0.56) * gaussian(y, -0.34, 0.345);
    const bridge = 0.15 * gaussian(x, 0, 0.26) * gaussian(y, 0.13, 0.45);
    const socket = 0.091 * gaussian(Math.abs(x), 0.417, 0.19) * gaussian(y, 0.19, 0.27);
    return z * 0.655 + face * (muzzle + bridge - socket);
  }

  function surfaceDepth(x, y) {
    const unitY = clamp((y - 0.065) / 0.94, -1, 1);
    const unitX = x / widthAt(unitY);
    return coatDepth(x, y, Math.sqrt(Math.max(0, 1 - unitX * unitX - unitY * unitY)));
  }

  function paintMesh(geometry, colorAt) {
    const points = geometry.attributes.position;
    if (!geometry.attributes.color) {
      geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(points.count * 3), 3));
    }
    const colors = geometry.attributes.color;
    for (let i = 0; i < points.count; i++) {
      const color = colorAt(points.getX(i), points.getY(i), points.getZ(i));
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    colors.needsUpdate = true;
  }

  // One smooth surface forms the skull, cheeks, bridge, muzzle and chin.
  const faceGeometry = new THREE.SphereGeometry(1, 80, 58);
  const facePoints = faceGeometry.attributes.position;
  for (let i = 0; i < facePoints.count; i++) {
    const unitY = facePoints.getY(i);
    const x = facePoints.getX(i) * widthAt(unitY);
    const y = unitY * 0.94 + 0.065;
    facePoints.setXYZ(i, x, y, coatDepth(x, y, facePoints.getZ(i)));
  }
  faceGeometry.computeVertexNormals();

  const coat = new THREE.Color();
  const coatShadow = new THREE.Color();
  const fawn = new THREE.Color();
  const cheekTint = new THREE.Color();
  const paleFur = new THREE.Color(0xe9be90);
  const rosyFur = new THREE.Color(0xdc936d);
  const earInside = new THREE.Color(0xd49780);
  const vertexColor = new THREE.Color();
  const spotTints = [[0.54, 0.48, 0.030], [0.64, 0.42, 0.023], [0.47, 0.57, 0.021]];
  function faceColor(x, y, z) {
    const front = smoothstep(z, 0.06, 0.59);
    const almond = (x / 0.59) ** 2 + ((y + 0.405) / 0.505) ** 2;
    const cream = (1 - smoothstep(almond, 0.58, 1.15)) * front;
    const cheek = gaussian(Math.abs(x), 0.57, 0.26) * gaussian(y, -0.11, 0.31) * front;
    vertexColor.copy(coatShadow).lerp(coat, 0.27 + 0.70 * front)
      .lerp(cheekTint, 0.44 * cheek).lerp(fawn, cream);
    for (const [spotX, spotY, radius] of spotTints) {
      const spot = Math.hypot(Math.abs(x) - spotX, y - spotY);
      vertexColor.lerp(fawn, front * 0.82 * (1 - smoothstep(spot, radius * 0.50, radius * 1.37)));
    }
    return vertexColor;
  }

  function faceMorph(deform) {
    const target = faceGeometry.clone();
    const points = target.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setXYZ(i, ...deform(points.getX(i), points.getY(i), points.getZ(i)));
    }
    target.computeVertexNormals();
    return target;
  }

  const jawTarget = faceMorph((x, y, z) => {
    const weight = smoothstep(-y, 0.34, 0.88) * smoothstep(z, -0.23, 0.71);
    return [x, y - 0.187 * weight, z - 0.071 * weight];
  });
  const smileTargets = [-1, 1].map((side) => faceMorph((x, y, z) => {
    const weight = gaussian(x, side * 0.37, 0.23) * gaussian(y, -0.32, 0.27) * smoothstep(z, 0.28, 0.72);
    return [x + side * 0.039 * weight, y + 0.075 * weight, z + 0.020 * weight];
  }));
  const targets = [jawTarget, ...smileTargets];
  faceGeometry.morphAttributes.position = targets.map((geometry) => geometry.attributes.position);
  faceGeometry.morphAttributes.normal = targets.map((geometry) => geometry.attributes.normal);
  const sculpt = new THREE.Mesh(faceGeometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  head.add(sculpt);

  const neck = oval(head, fur, [0, -0.94, -0.13], [0.565, 0.49, 0.45]);
  neck.rotation.x = -0.18;
  oval(head, ribbon, [0, -1.14, -0.09], [0.571, 0.087, 0.458]);
  const bow = new THREE.Group();
  bow.position.set(0, -1.145, 0.36);
  bow.rotation.z = -0.105;
  head.add(bow);
  const loopShape = new THREE.Shape();
  loopShape.moveTo(0.035, -0.044);
  loopShape.bezierCurveTo(0.14, -0.064, 0.27, -0.145, 0.35, -0.12);
  loopShape.bezierCurveTo(0.41, -0.105, 0.39, 0.15, 0.333, 0.156);
  loopShape.bezierCurveTo(0.25, 0.174, 0.117, 0.064, 0.035, 0.037);
  loopShape.closePath();
  const loopGeometry = new THREE.ExtrudeGeometry(loopShape, {
    depth: 0.065, bevelThickness: 0.032, bevelSize: 0.031, bevelSegments: 4, curveSegments: 18,
  });
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeometry, ribbon);
    loop.scale.x = side;
    loop.rotation.y = side * 0.19;
    bow.add(loop);
    taperedCurve(bow, ribbonEdge, [[side * 0.06, 0.0, 0.10], [side * 0.13, 0.019, 0.075], [side * 0.24, 0.058, 0.047]], 0.013, 0.005);
  }
  oval(bow, ribbonEdge, [0, 0.005, 0.087], [0.075, 0.091, 0.060]);
  oval(head, brass, [0.018, -1.33, 0.38], [0.078, 0.084, 0.066]);
  oval(head, lidMaterial, [0.018, -1.361, 0.437], [0.035, 0.010, 0.007]);

  const earGeometry = new THREE.SphereGeometry(1, 35, 25);
  const earPoints = earGeometry.attributes.position;
  for (let i = 0; i < earPoints.count; i++) {
    const n = earPoints.getY(i);
    const x = earPoints.getX(i) * 0.34 * (1 - 0.27 * n);
    const y = n * 0.50 + 0.33;
    const z = earPoints.getZ(i);
    const bowl = gaussian(x, 0, 0.22) * gaussian(y, 0.39, 0.32) * smoothstep(z, 0, 0.7);
    earPoints.setXYZ(i, x, y, z * 0.14 - 0.088 * bowl + 0.07 * (y - 0.24) ** 2);
  }
  earGeometry.computeVertexNormals();
  function earColor(x, y, z) {
    const radius = (x / 0.262) ** 2 + ((y - 0.40) / 0.43) ** 2;
    const blend = (1 - smoothstep(radius, 0.45, 1.0)) * smoothstep(z, 0.012, 0.055);
    return vertexColor.copy(coatShadow).lerp(coat, 0.60).lerp(earInside, blend);
  }
  const earMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const antlers = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeometry, earMaterial);
    ear.position.set(side * 0.69, 0.40, 0.075);
    ear.rotation.set(-0.05, side * 0.27, -side * 1.19);
    head.add(ear);

    const antler = new THREE.Group();
    antler.scale.x = side;
    head.add(antler);
    antlers.push(antler);
    taperedCurve(antler, antlerMaterial, [[0.50,0.63,-0.18],[0.55,0.94,-0.22],[0.84,1.28,-0.25],[1.05,1.60,-0.28],[1.09,1.96,-0.32]], 0.143, 0.030);
    taperedCurve(antler, antlerMaterial, [[0.63,1.04,-0.22],[0.51,1.34,-0.20],[0.54,1.63,-0.16]], 0.083, 0.025);
    taperedCurve(antler, antlerMaterial, [[0.84,1.28,-0.25],[0.80,1.54,-0.29],[0.87,1.76,-0.31]], 0.066, 0.022);
    taperedCurve(antler, antlerMaterial, [[1.00,1.52,-0.27],[1.23,1.68,-0.29],[1.34,1.87,-0.31]], 0.067, 0.020);
  }

  const almond = sphere.clone();
  const almondPoints = almond.attributes.position;
  for (let i = 0; i < almondPoints.count; i++) {
    const x = almondPoints.getX(i);
    const taper = Math.max(0, 1 - x * x) ** 0.43;
    almondPoints.setY(i, almondPoints.getY(i) * taper);
  }
  almond.computeVertexNormals();

  function makeBrow(side) {
    const segments = 24;
    const geometry = new THREE.PlaneGeometry(1, 1, segments, 2);
    const points = geometry.attributes.position;
    points.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(geometry, browMaterial);
    mesh.frustumCulled = false;
    head.add(mesh);
    let previousLift;
    return (lift) => {
      if (lift === previousLift) return;
      previousLift = lift;
      for (let i = 0; i <= segments; i++) {
        const t = side > 0 ? i / segments : 1 - i / segments;
        const x = side * lerp(0.232, 0.61, t);
        const arch = Math.sin(Math.PI * t);
        const centerY = 0.393 + 0.063 * arch - 0.039 * t + 0.065 * lift;
        const halfWidth = 0.019 * (0.055 + arch ** 0.68) * (1 - 0.33 * t);
        for (let row = 0; row < 3; row++) {
          const y = centerY + (1 - row) * halfWidth;
          const z = surfaceDepth(x, y) + 0.007 + (row === 1 ? 0.010 * arch : 0);
          points.setXYZ(row * (segments + 1) + i, x, y, z);
        }
      }
      points.needsUpdate = true;
      geometry.computeVertexNormals();
    };
  }

  const eyes = [];
  for (const side of [-1, 1]) {
    const socket = new THREE.Group();
    socket.position.set(side * 0.409, 0.183, surfaceDepth(0.409, 0.183) + 0.032);
    socket.rotation.y = side * 0.26;
    socket.rotation.z = side * 0.11;
    head.add(socket);
    const open = new THREE.Group();
    socket.add(open);
    oval(open, lidMaterial, [0, 0, 0], [0.224, 0.147, 0.065]).geometry = almond;
    oval(open, sclera, [0, -0.008, 0.025], [0.210, 0.131, 0.061]).geometry = almond;
    const iris = new THREE.Group();
    iris.position.set(-side * 0.016, 0, 0.083);
    open.add(iris);
    oval(iris, irisMaterial, [0, 0, 0], [0.140, 0.111, 0.035]);
    oval(iris, pupilMaterial, [0, -0.003, 0.024], [0.103, 0.087, 0.030]);
    oval(iris, catchlight, [-0.040, 0.043, 0.051], [0.030, 0.025, 0.008]).rotation.z = -0.25;
    oval(iris, catchlight, [0.035, -0.032, 0.053], [0.012, 0.010, 0.006]);
    const shut = new THREE.Group();
    taperedCurve(shut, lidMaterial, [[-0.186,0.005,0.018],[-0.089,-0.033,0.070],[0,-0.044,0.081],[0.089,-0.033,0.070],[0.186,0.006,0.016]], 0.014, 0.008);
    socket.add(shut);
    eyes.push({ side, open, shut, iris, poseBrow: makeBrow(side) });
  }

  const nose = oval(head, leather, [0, -0.245, surfaceDepth(0, -0.245) + 0.010], [0.208, 0.120, 0.113]);
  nose.rotation.x = -0.12;
  const teeth = oval(head, sclera, [0, 0, 0], [0.16, 0.028, 0.024]);
  const tongue = oval(head, tongueMaterial, [0, 0, 0], [0.126, 0.042, 0.019]);
  const mouthColumns = 24;
  const mouthRows = 8;
  const mouthGeometry = new THREE.PlaneGeometry(1, 1, mouthColumns, mouthRows);
  mouthGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const mouth = new THREE.Mesh(mouthGeometry, mouthMaterial);
  mouth.frustumCulled = false;
  head.add(mouth);

  function poseMouth(jaw, smileLeft, smileRight) {
    sculpt.morphTargetInfluences[0] = jaw;
    sculpt.morphTargetInfluences[1] = smileLeft;
    sculpt.morphTargetInfluences[2] = smileRight;
    const smile = (smileLeft + smileRight) / 2;
    const halfWidth = 0.285 + 0.084 * smile;
    const mid = -0.465;
    const depthAt = (x, y) => surfaceDepth(x, y + 0.09 * jaw) + 0.023;
    const points = mouthGeometry.attributes.position;
    for (let j = 0; j <= mouthRows; j++) {
      const row = j / mouthRows;
      for (let i = 0; i <= mouthColumns; i++) {
        const t = i / mouthColumns * 2 - 1;
        const edge = Math.max(0, 1 - t * t) ** 0.65;
        const lift = (0.033 + 0.112 * lerp(smileLeft, smileRight, (t + 1) / 2)) * Math.abs(t) ** 1.4;
        const x = t * halfWidth;
        const top = mid + lift + edge * (0.012 + 0.026 * jaw);
        const bottom = mid + lift - edge * (0.018 + 0.245 * jaw);
        const y = lerp(top, bottom, row);
        points.setXYZ(j * (mouthColumns + 1) + i, x, y, depthAt(x, y));
      }
    }
    points.needsUpdate = true;
    mouthGeometry.computeVertexNormals();
    teeth.visible = jaw > 0.19;
    tongue.visible = jaw > 0.29;
    teeth.position.set(0, mid + 0.002 - 0.012 * jaw, depthAt(0, mid) + 0.009);
    teeth.scale.y = 0.021 * smoothstep(jaw, 0.17, 0.62);
    const tongueY = mid - 0.16 * jaw;
    tongue.position.set(0, tongueY, depthAt(0, tongueY) + 0.015);
    tongue.scale.y = 0.037 * smoothstep(jaw, 0.25, 0.86);
  }

  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Matrix4();
  const angles = new THREE.Euler(0, 0, 0, "YXZ");
  const targetRotation = new THREE.Vector3();
  const smoothedRotation = new THREE.Vector3();
  const targetPosition = new THREE.Vector3();
  const expressions = { eyeLeft: 0, eyeRight: 0, jaw: 0, smileLeft: 0, smileRight: 0 };
  let aspect = 4 / 3;
  let lastTracked = null;
  let lastRender = 0;
  let viewportWidth = 0;
  let viewportHeight = 0;
  let appliedSkin;

  function setColors({ skin, nose, antlers, bow, brows }) {
    if (skin !== appliedSkin) {
      appliedSkin = skin;
      coat.set(skin);
      coatShadow.copy(coat).multiplyScalar(0.54);
      cheekTint.copy(coat).lerp(rosyFur, 0.27);
      fawn.copy(paleFur).lerp(coat, 0.16);
      fur.color.copy(coat).multiplyScalar(0.80);
      paintMesh(faceGeometry, faceColor);
      paintMesh(earGeometry, earColor);
    }
    leather.color.set(nose);
    antlerMaterial.color.set(antlers);
    ribbon.color.set(bow);
    ribbonEdge.color.copy(ribbon.color).multiplyScalar(1.18);
    browMaterial.color.set(brows);
  }

  function draw(face, now, tips = [], showIdle = true) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    if (width !== viewportWidth || height !== viewportHeight) {
      viewportWidth = width;
      viewportHeight = height;
      aspect = width / height;
      camera.left = -aspect;
      camera.right = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }

    fingertipTrees.draw(tips, aspect, now);
    anchor.visible = Boolean(face) || showIdle;
    if (!anchor.visible) {
      lastTracked = null;
      renderer.render(scene, camera);
      return;
    }

    const dt = clamp(now - lastRender, 0, 100);
    lastRender = now;
    const snap = Boolean(face) !== lastTracked;
    lastTracked = Boolean(face);
    const move = snap ? 1 : 1 - Math.exp(-dt / 48);
    const blink = snap ? 1 : 1 - Math.exp(-dt / 20);
    let scale = Math.min(0.535, aspect * 0.54);
    targetPosition.set(0, -0.095, 0);
    targetRotation.set(0.045, -0.19, 0.035);
    if (face) {
      targetPosition.set((0.5 - face.x) * 2 * aspect, (0.5 - face.y) * 2 + 0.045, 0);
      scale = Math.max(face.height * 1.35, face.width * aspect * 1.05);
      targetRotation.set(0, 0, 0);
      if (face.matrix?.length === 16) {
        matrix.fromArray(face.matrix);
        angles.setFromRotationMatrix(rotation.extractRotation(matrix), "YXZ");
        targetRotation.set(angles.x, -angles.y, -angles.z).clampScalar(-0.72, 0.72);
      }
    }

    anchor.position.lerp(targetPosition, move);
    anchor.scale.setScalar(lerp(anchor.scale.x, scale, move));
    smoothedRotation.lerp(targetRotation, move);
    head.rotation.set(smoothedRotation.x, smoothedRotation.y, smoothedRotation.z, "YXZ");
    const antlerRoom = (0.92 - anchor.position.y) / anchor.scale.y;
    const antlerScale = clamp((antlerRoom - 0.63) / 1.33, 0.48, 1);
    for (const antler of antlers) {
      antler.scale.y = antlerScale;
      antler.position.y = (1 - antlerScale) * 0.63;
    }

    for (const key of Object.keys(expressions)) {
      expressions[key] = lerp(expressions[key], face?.[key] || 0, key.startsWith("eye") ? blink : move);
    }
    for (const [index, eye] of eyes.entries()) {
      const side = index === 0 ? "Left" : "Right";
      const closure = smoothstep(expressions["eye" + side], 0.17, 0.86);
      eye.open.position.y = -0.06 * closure;
      eye.open.scale.y = Math.max(0.026, 1 - closure);
      eye.open.visible = closure < 0.95;
      eye.shut.visible = closure >= 0.84;
      eye.iris.position.x = eye.side * (-0.016 + 0.041 * (face?.["lookX" + side] || 0));
      eye.iris.position.y = 0.034 * (face?.["lookY" + side] || 0);
      eye.poseBrow(face?.["brow" + side] || 0);
    }
    poseMouth(smoothstep(expressions.jaw, 0.045, 0.68), expressions.smileLeft, expressions.smileRight);
    renderer.render(scene, camera);
  }

  return { draw, setColors };
}
