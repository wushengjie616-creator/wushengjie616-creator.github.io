function createFingertipTrees(THREE) {
  const tree = new THREE.Group();
  const green = [0x174e34, 0x1c6644, 0x257b52, 0x32855b];
  const wood = new THREE.MeshStandardMaterial({ color: 0x82502d, roughness: 0.84 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffc651, metalness: 0.52, roughness: 0.3, emissive: 0xff9a21, emissiveIntensity: 0.35,
  });
  const berry = new THREE.MeshStandardMaterial({
    color: 0xc41b37, metalness: 0.18, roughness: 0.25, emissive: 0x8b1025, emissiveIntensity: 0.27,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.056, 0.23, 12), wood);
  trunk.position.y = 0.115;
  tree.add(trunk);

  const ornament = new THREE.SphereGeometry(0.023, 10, 8);
  for (const [index, [base, radius, height]] of [
    [0.14, 0.34, 0.39], [0.33, 0.274, 0.36], [0.50, 0.205, 0.33], [0.65, 0.135, 0.27],
  ].entries()) {
    const profile = [
      [0, 0], [0.82, 0.007], [1, 0.035], [0.76, height * 0.25],
      [0.43, height * 0.54], [0.17, height * 0.80], [0.02, height], [0, height],
    ].map(([r, y]) => new THREE.Vector2(r * radius, base + y));
    const geometry = new THREE.LatheGeometry(profile, 48);
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const z = vertices.getZ(i);
      const theta = Math.atan2(z, x);
      const scallop = 1 + 0.055 * Math.cos(theta * 9 + index) + 0.03 * Math.cos(theta * 5 - index);
      vertices.setX(i, x * scallop);
      vertices.setZ(i, z * scallop);
    }
    geometry.computeVertexNormals();
    tree.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: green[index], roughness: 0.89,
    })));

    const count = 7 - index;
    for (let n = 0; n < count; n++) {
      const angle = n * Math.PI * 2 / count + index * 0.91;
      const size = radius * 0.79;
      const globe = new THREE.Mesh(ornament, (n + index) % 3 === 1 ? berry : gold);
      globe.position.set(Math.cos(angle) * size, base + height * 0.25, Math.sin(angle) * size);
      globe.scale.setScalar(1 - index * 0.12);
      tree.add(globe);
    }
  }

  const outline = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + Math.PI * i / 5;
    const radius = i % 2 ? 0.052 : 0.114;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
    depth: 0.023, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.008, bevelThickness: 0.007,
  }), gold);
  star.position.set(0, 0.964, -0.0115);
  tree.add(star);

  const group = new THREE.Group();
  const models = [tree, tree.clone()];
  group.add(...models);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function draw(tips, aspect, now) {
    for (const model of models) model.visible = false;
    for (const tip of tips) {
      const model = models[tip.index];
      const y = (0.5 - tip.y) * 2;
      const elapsed = Math.max(0, now - tip.startedAt);
      const scale = Math.min(0.43, aspect * 0.51, Math.max(0.085, (1 - y) / 1.10));
      const progress = reducedMotion.matches ? 1 : Math.min(1, elapsed / 160);
      model.visible = true;
      // The image is mirrored at composition time. The tree's base remains at the tip.
      model.position.set((0.5 - tip.x) * 2 * aspect, y, 3.4);
      model.rotation.y = reducedMotion.matches ? 0.23 : 0.23 + elapsed * 0.0026;
      model.scale.setScalar(scale * (0.32 + 0.68 * progress));
    }
  }

  return { group, draw };
}
