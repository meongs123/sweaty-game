import * as THREE from 'three';

// Meter scale audit: trees about 6.5–9.6 m, tents 4 m, lamps 6 m,
// and spectator figures about 1.7 m from foot to head.

const TREE_COUNT_PER_SIDE = 96;
const START_SIGHTLINE_START = .94;
const START_SIGHTLINE_END = .06;
const SURFACE_TEXTURES = new Map();

function surfaceTexture(kind) {
  if (SURFACE_TEXTURES.has(kind)) return SURFACE_TEXTURES.get(kind);
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d');
  const palette = kind === 'bark' ? ['#573b2c', '#966442'] : kind === 'rock' ? ['#4b4c50', '#8a8983'] : ['#225f38', '#66a04d'];
  const gradient = context.createLinearGradient(0, 0, 128, 128);
  gradient.addColorStop(0, palette[0]); gradient.addColorStop(1, palette[1]);
  context.fillStyle = gradient; context.fillRect(0, 0, 128, 128);
  if (kind === 'bark') {
    context.strokeStyle = '#281d19'; context.lineWidth = 3;
    for (let x = 8; x < 128; x += 17) { context.beginPath(); context.moveTo(x, 0); context.lineTo(x + (x % 2 ? 5 : -3), 128); context.stroke(); }
  } else if (kind === 'rock') {
    context.strokeStyle = '#c2bba9'; context.lineWidth = 2;
    for (let y = 12; y < 128; y += 24) { context.beginPath(); context.moveTo(0, y); context.lineTo(128, y + Math.sin(y) * 5); context.stroke(); }
  } else {
    for (let leaf = 0; leaf < 90; leaf++) {
      context.fillStyle = leaf % 2 ? 'rgba(144,190,83,.55)' : 'rgba(8,57,43,.5)';
      context.beginPath(); context.ellipse(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 4, 5 + Math.random() * 7, Math.random() * Math.PI, 0, Math.PI * 2); context.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2); texture.anisotropy = 8;
  SURFACE_TEXTURES.set(kind, texture);
  return texture;
}

function bumpClone(texture) {
  const bump = texture.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;
  return bump;
}

function safeProgress(index, count) {
  return .07 + (index / Math.max(1, count - 1)) * .86;
}

function registerAsset(assets, object, progress, radius = 0) {
  const position = object.isVector3 ? object : object.position;
  if (!position || !Number.isFinite(progress)) {
    throw new TypeError('Environment asset registration requires a position and spline progress');
  }
  assets.push({ position: position.clone(), progress, radius });
}

function horizontalTrackDistance(track, position) {
  const nearest = track.nearest(position);
  const point = track.point(nearest.progress);
  return Math.hypot(position.x - point.x, position.z - point.z);
}

function placeAtTrack(track, progress, lateral, height = 0) {
  const position = track.point(progress);
  lateral += Math.sign(lateral || 1) * (track.environmentOffset || 0);
  position.addScaledVector(track.side(progress), lateral);
  position.y += height;
  return position;
}

function setTransform(instances, index, position, scale, rotationY = 0) {
  const transform = new THREE.Object3D();
  transform.position.copy(position);
  transform.scale.setScalar(scale);
  transform.rotation.y = rotationY;
  transform.updateMatrix();
  instances.setMatrixAt(index, transform.matrix);
}

function createSky(scene, track, mapId = 1) {
  const driftingClouds = [];
  const skyGeometry = new THREE.SphereGeometry(700, 36, 24);
  const palettes = {
    1: [0x8dbdde, 0x78bfe9, 0x3984c4],
    2: [0x9b778d, 0x9b5485, 0x313e63],
    3: [0x536c84, 0x526c91, 0x253b63],
    4: [0x78bbd5, 0x72c9eb, 0x368cc8],
  }[mapId];
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(palettes[0]) },
      uMiddle: { value: new THREE.Color(palettes[1]) },
      uZenith: { value: new THREE.Color(palettes[2]) },
    },
    vertexShader: `varying float vSkyHeight; void main(){ vSkyHeight=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uHorizon;
      uniform vec3 uMiddle;
      uniform vec3 uZenith;
      varying float vSkyHeight;
      void main() {
        float h = smoothstep(-.18, .62, vSkyHeight);
        vec3 sky = mix(uHorizon, uMiddle, h);
        sky = mix(sky, uZenith, smoothstep(.28, 1.0, vSkyHeight));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeometry, skyMaterial));

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(18, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffc06e }),
  );
  sun.position.set(-150, mapId === 3 ? 260 : mapId === 2 ? 52 : 120, -310);
  sun.visible = mapId !== 3;
  scene.add(sun);

  if (mapId === 3) {
    const moon = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 14), new THREE.MeshBasicMaterial({ color: 0xc8dcff }));
    moon.position.set(-125, 155, -360); scene.add(moon);
    const starPositions = new Float32Array(360 * 3);
    for (let index = 0; index < 360; index++) {
      const angle = Math.random() * Math.PI * 2;
      starPositions[index * 3] = Math.cos(angle) * (210 + Math.random() * 350);
      starPositions[index * 3 + 1] = 90 + Math.random() * 300;
      starPositions[index * 3 + 2] = Math.sin(angle) * (210 + Math.random() * 350);
    }
    const starGeometry = new THREE.BufferGeometry(); starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xd8e7ff, size: 1.8, sizeAttenuation: false })));
  }

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 128;
  cloudCanvas.height = 128;
  const cloudContext = cloudCanvas.getContext('2d');
  const cloudGradient = cloudContext.createRadialGradient(64, 64, 12, 64, 64, 62);
  const cloudColor = mapId === 3 ? '178,194,225' : mapId === 2 ? '242,181,194' : '255,245,238';
  cloudGradient.addColorStop(0, `rgba(${cloudColor},.92)`);
  cloudGradient.addColorStop(.58, `rgba(${cloudColor},.72)`);
  cloudGradient.addColorStop(1, `rgba(${cloudColor},0)`);
  cloudContext.fillStyle = cloudGradient;
  cloudContext.fillRect(0, 0, 128, 128);
  const cloudTexture = new THREE.CanvasTexture(cloudCanvas);
  const cloudMaterial = new THREE.SpriteMaterial({ map: cloudTexture, transparent: true, depthWrite: false, fog: false });
  for (let cloudIndex = 0; cloudIndex < 24; cloudIndex++) {
    const cloud = new THREE.Group();
    const puffCount = 3 + cloudIndex % 3;
    for (let puff = 0; puff < puffCount; puff++) {
      const lobe = new THREE.Sprite(cloudMaterial);
      lobe.position.set((puff - (puffCount - 1) / 2) * 5, puff % 2 * 1.8, 0);
      lobe.scale.set(16 + puff % 2 * 4, 8 + puff % 3 * 1.5, 1);
      cloud.add(lobe);
    }
    cloud.position.set(-400 + cloudIndex * 38, 85 + cloudIndex % 4 * 18, -360);
    scene.add(cloud);
    driftingClouds.push(cloud);
  }

  const rockTexture = surfaceTexture('rock');
  const hillMaterial = new THREE.MeshStandardMaterial({ color: mapId === 2 ? 0x8b8d8a : mapId === 4 ? 0x826c66 : 0x647084, map: rockTexture, bumpMap: bumpClone(rockTexture), bumpScale: .18, roughness: 1 });
  const hillGeometry = new THREE.SphereGeometry(1, 18, 12);
  const hillVertices = hillGeometry.attributes.position;
  for (let vertex = 0; vertex < hillVertices.count; vertex++) {
    const x = hillVertices.getX(vertex), y = hillVertices.getY(vertex), z = hillVertices.getZ(vertex);
    const roughness = 1 + Math.sin(x * 14 + z * 11) * .035 + Math.cos(y * 17 + x * 8) * .025;
    hillVertices.setXYZ(vertex, x * roughness, y * roughness, z * roughness);
  }
  hillVertices.needsUpdate = true;
  hillGeometry.computeVertexNormals();
  let minimumHillClearance = Infinity;
  for (let hillIndex = 0; hillIndex < 18; hillIndex++) {
    const hill = new THREE.Mesh(hillGeometry, hillMaterial);
    const angle = hillIndex / 18 * Math.PI * 2;
    hill.position.set(Math.cos(angle) * 500, -12, Math.sin(angle) * 500);
    hill.scale.set(75 + hillIndex % 3 * 18, 38 + hillIndex % 4 * 7, 65);
    scene.add(hill);
    const horizontalDistance = horizontalTrackDistance(track, hill.position);
    const hillRadius = Math.max(hill.scale.x, hill.scale.z);
    const clearance = horizontalDistance - hillRadius;
    minimumHillClearance = Math.min(minimumHillClearance, clearance);
    console.assert(clearance >= 40, `Hill clearance failed: ${horizontalDistance.toFixed(1)} m from road, radius ${hillRadius.toFixed(1)} m`);
  }
  createDistantSilhouette(scene, mapId);
  return { driftingClouds, minimumHillClearance };
}

function createDistantSilhouette(scene, mapId) {
  const material = new THREE.MeshBasicMaterial({ color: mapId === 4 ? 0x4b596b : mapId === 3 ? 0x343a52 : 0x3b435b });
  for (let index = 0; index < 48; index++) {
    const angle = index / 48 * Math.PI * 2;
    const radius = 360 + index % 3 * 12;
    const group = new THREE.Group();
    if (mapId === 2) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(28 + index % 4 * 7, 65 + index % 5 * 8, 5), material);
      peak.position.y = 27; group.add(peak);
    } else if (mapId === 3) {
      const building = new THREE.Mesh(new THREE.BoxGeometry(20 + index % 3 * 6, 35 + index % 6 * 9, 16), material);
      building.position.y = building.geometry.parameters.height / 2; group.add(building);
    } else {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), material);
      hill.scale.set(33, 18 + index % 4 * 4, 22); hill.position.y = 10; group.add(hill);
    }
    group.position.set(Math.cos(angle) * radius, -4, Math.sin(angle) * radius);
    scene.add(group);
  }
}

function createTreeInstances(scene, track, assets, mapId = 1) {
  const trunkGeometry = new THREE.CylinderGeometry(.3, .42, 3.8, 8);
  const canopyGeometry = mapId === 2
    ? new THREE.ConeGeometry(1, 2.1, 8)
    : new THREE.SphereGeometry(1, 10, 8);
  const canopyPositions = canopyGeometry.attributes.position;
  for (let vertex = 0; vertex < canopyPositions.count; vertex++) {
    const x = canopyPositions.getX(vertex), y = canopyPositions.getY(vertex), z = canopyPositions.getZ(vertex);
    const noise = 1 + Math.sin(x * 13.1 + z * 8.7 + y * 4.3) * .055;
    canopyPositions.setXYZ(vertex, x * noise, y * noise, z * noise);
  }
  canopyPositions.needsUpdate = true;
  canopyGeometry.computeVertexNormals();
  const barkTexture = surfaceTexture('bark');
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, map: barkTexture, bumpMap: bumpClone(barkTexture), bumpScale: .12, roughness: 1 });
  const branchMaterial = new THREE.MeshStandardMaterial({ color: 0x69452f, roughness: 1 });
  const canopyColors = mapId === 2
    ? [0x193c3c, 0x234e50, 0x2b6260, 0x39736d]
    : [0x236b43, 0x298350, 0x368f4d, 0x4b9a4c];
  const foliageTexture = surfaceTexture('foliage');
  const totalTrees = TREE_COUNT_PER_SIDE * 2;
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, totalTrees);
  const branches = new THREE.InstancedMesh(new THREE.CylinderGeometry(.08, .15, 1.15, 6), branchMaterial, totalTrees * 2);
  const canopies = canopyColors.map(color => new THREE.InstancedMesh(
    canopyGeometry,
    new THREE.MeshStandardMaterial({ color, map: foliageTexture, bumpMap: bumpClone(foliageTexture), bumpScale: .08, roughness: 1, flatShading: true }),
    totalTrees,
  ));

  for (let treeIndex = 0; treeIndex < totalTrees; treeIndex++) {
    const progress = safeProgress(treeIndex, totalTrees);
    const side = treeIndex % 2 === 0 ? -1 : 1;
    const lateral = side * (20 + (treeIndex % 4) * 2.2);
    const size = .8 + (treeIndex % 5) * .09;
    const base = placeAtTrack(track, progress, lateral, 1.9 * size);
    setTransform(trunks, treeIndex, base, size);
    for (let branch = 0; branch < 2; branch++) {
      const transform = new THREE.Object3D();
      transform.position.copy(base).add(new THREE.Vector3(branch ? .55 : -.55, .5 * size, 0));
      transform.scale.setScalar(size);
      transform.rotation.z = branch ? -.95 : .95;
      transform.updateMatrix();
      branches.setMatrixAt(treeIndex * 2 + branch, transform.matrix);
    }
    registerAsset(assets, base, progress, .5 * size);
    for (let cluster = 0; cluster < 4; cluster++) {
      const offsets = [-.82, .82, -.25, .28];
      const offsetX = offsets[cluster];
      const offsetY = cluster > 1 ? 4.65 : 3.65;
      const crown = base.clone().add(new THREE.Vector3(offsetX * size, offsetY * size, 0));
      const clusterScale = size * (cluster === 2 ? 1.48 : cluster === 3 ? 1.4 : 1.28);
      setTransform(canopies[cluster], treeIndex, crown, clusterScale);
      const variation = .88 + (treeIndex % 5) * .035;
      canopies[cluster].setColorAt(treeIndex, new THREE.Color().setHSL(.28 + (treeIndex % 3) * .012, .46, variation * .42));
      registerAsset(assets, crown, progress, clusterScale);
    }
  }
  scene.add(trunks, branches, ...canopies);
}

function createStripedTents(scene, track, assets) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ed5b4e';
  context.fillRect(0, 0, 128, 128);
  context.fillStyle = '#fff4d9';
  for (let stripe = 0; stripe < 8; stripe += 2) context.fillRect(stripe * 16, 0, 16, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const tentMaterial = new THREE.MeshStandardMaterial({ map: texture, bumpMap: bumpClone(texture), bumpScale: .035, side: THREE.DoubleSide, roughness: .75 });
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x39495b });
  const flagMaterial = new THREE.MeshStandardMaterial({ color: 0xffcf45, side: THREE.DoubleSide });
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(1.1, -.25);
  flagShape.lineTo(0, -.65);
  flagShape.closePath();
  const flagGeometry = new THREE.ShapeGeometry(flagShape);

  const tentProgresses = Array.from({ length: 18 }, (_, index) => safeProgress(index, 18));
  for (const [index, progress] of tentProgresses.entries()) {
    const side = index % 2 ? 1 : -1;
    const point = placeAtTrack(track, progress, side * 22);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(3.8, 4, 8), tentMaterial);
    tent.position.copy(point).add(new THREE.Vector3(0, 2, 0));
    scene.add(tent);
    registerAsset(assets, tent, progress, 3.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 5, 8), poleMaterial);
    pole.position.copy(point).add(new THREE.Vector3(0, 2.5, 0));
    scene.add(pole);
    registerAsset(assets, pole, progress);
    const flag = new THREE.Mesh(flagGeometry, flagMaterial);
    flag.position.copy(point).add(new THREE.Vector3(0, 4.9, .1));
    scene.add(flag);
    registerAsset(assets, flag, progress);
  }
}

function createGrandstand(scene, track, assets, wavingArms, progress = .015, lateral = -30) {
  const center = placeAtTrack(track, progress, lateral);
  const tangent = track.tangent(progress);
  const angle = Math.atan2(tangent.x, tangent.z);
  const stand = new THREE.Group();
  const benchMaterial = new THREE.MeshStandardMaterial({ color: 0x3e586a });
  for (let row = 0; row < 4; row++) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(16, .45, 1.5), benchMaterial);
    bench.position.set(0, .35 + row * 1.45, row * .9);
    stand.add(bench);
    for (let spectator = 0; spectator < 15; spectator++) {
      const color = [0xffd14f, 0xff5c67, 0x44d9ce, 0xf2e9d1][spectator % 4];
      const crowdMaterial = new THREE.MeshStandardMaterial({ color });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .98, 3, 6), crowdMaterial);
      body.position.set(-5.7 + spectator * .8, .78 + row * 1.45, row * .9 - .2);
      stand.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), crowdMaterial);
      head.position.set(-5.7 + spectator * .8, 1.57 + row * 1.45, row * .9 - .2);
      stand.add(head);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .42, 3, 5), crowdMaterial);
      arm.position.set(-5.7 + spectator * .8 + .25, 1.4 + row * 1.45, row * .9 - .2);
      arm.rotation.z = -.8;
      stand.add(arm);
      if (spectator % 3 === 0) wavingArms.push({ arm, phase: spectator * .4 });
    }
  }
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0xe8554c });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(18, .55, 5.2), roofMaterial);
  roof.position.set(0, 6.7, 1.5);
  stand.add(roof);
  for (const x of [-6.3, 6.3]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 6.2, 8), benchMaterial);
    post.position.set(x, 3.1, 1.5);
    stand.add(post);
  }
  stand.position.copy(center);
  stand.rotation.y = Math.PI + angle;
  scene.add(stand);
  registerAsset(assets, stand, progress, 9.2);
}

function createLampsAndContainers(scene, track, assets) {
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x384958, metalness: .35 });
  const glowMaterial = new THREE.MeshStandardMaterial({ color: 0x9ff7ff, emissive: 0x38dfff, emissiveIntensity: 2.4, roughness: .18 });
  const lampProgresses = Array.from({ length: 22 }, (_, index) => safeProgress(index, 22));
  for (const progress of lampProgresses) {
    for (const side of [-1, 1]) {
      const base = placeAtTrack(track, progress, side * 18);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.1, .15, 6, 8), poleMaterial);
      pole.position.copy(base).add(new THREE.Vector3(0, 3, 0));
      scene.add(pole);
      registerAsset(assets, pole, progress);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, .12, .12), poleMaterial);
      arm.position.copy(base).add(new THREE.Vector3(side * .8, 5.8, 0));
      scene.add(arm);
      const light = new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), glowMaterial);
      light.position.copy(base).add(new THREE.Vector3(side * 1.5, 5.7, 0));
      scene.add(light);
      registerAsset(assets, light, progress);
    }
  }

  const colors = [0xd94f42, 0xe9ae3e, 0x3d9294, 0x4d6684];
  for (let stack = 0; stack < 24; stack++) {
    const progress = .08 + stack * .036;
    for (let level = 0; level < 2; level++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 2.5, 2.5),
        new THREE.MeshStandardMaterial({ color: colors[(stack + level) % colors.length] }),
      );
      const point = placeAtTrack(track, progress, 23 + level * 2);
      crate.position.copy(point).add(new THREE.Vector3(0, 1.25 + level * 2.5, 0));
      scene.add(crate);
      registerAsset(assets, crate, progress, 3.5);
    }
  }
}

function createCornerSpectators(scene, track, assets, wavingArms) {
  const palette = [0xffd14f, 0xff5c67, 0x44d9ce, 0xf2e9d1, 0xa477ef];
  for (const [corner, progress] of [.15, .43, .73].entries()) {
    for (const side of [-1, 1]) {
      const center = placeAtTrack(track, progress, side * 20);
      const group = new THREE.Group();
      for (let person = 0; person < 5; person++) {
        const color = new THREE.MeshStandardMaterial({ color: palette[(person + corner) % palette.length] });
        const x = (person - 2) * .8;
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .98, 3, 6), color);
        body.position.set(x, .78, 0);
        group.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), color);
        head.position.set(x, 1.57, 0);
        group.add(head);
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .4, 3, 5), color);
        arm.position.set(x + .23, 1.4, 0);
        arm.rotation.z = -.8;
        group.add(arm);
        if (person % 2 === 0) wavingArms.push({ arm, phase: person + corner });
      }
      group.position.copy(center);
      scene.add(group);
      registerAsset(assets, group, progress);
    }
  }
}

function createGrassPatches(scene, track, assets) {
  const patchGeometry = new THREE.CircleGeometry(4, 12);
  const patchMaterials = [0x639650, 0x4b8347, 0x73a34f].map(color => new THREE.MeshBasicMaterial({ color }));
  for (let index = 0; index < 72; index++) {
    const progress = safeProgress(index, 72);
    for (const side of [-1, 1]) {
      const patch = new THREE.Mesh(patchGeometry, patchMaterials[index % patchMaterials.length]);
      patch.rotation.x = -Math.PI / 2;
      patch.position.copy(placeAtTrack(track, progress, side * (20 + index % 3 * 3)));
      patch.position.y = -.12;
      scene.add(patch);
      registerAsset(assets, patch, progress);
    }
  }
}

function createInstancedGroundDetails(scene, track, assets) {
  const bushGeometry = new THREE.SphereGeometry(1, 8, 6);
  const bushMaterials = [0x277a3d, 0x408d43, 0x5a9845].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  const bushCount = 260;
  for (const [materialIndex, material] of bushMaterials.entries()) {
    const bushes = new THREE.InstancedMesh(bushGeometry, material, bushCount);
    for (let index = 0; index < bushCount; index++) {
      const progress = safeProgress(index, bushCount);
      const side = index % 2 ? 1 : -1;
      const position = placeAtTrack(track, progress, side * (18.5 + (index % 8) * 2.4), .55);
      setTransform(bushes, index, position, .45 + (index % 5) * .12);
      if (materialIndex === 0) registerAsset(assets, position, progress, .9);
    }
    scene.add(bushes);
  }

  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x777b76, roughness: 1 });
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 150);
  for (let index = 0; index < 150; index++) {
    const progress = safeProgress(index, 150);
    const side = index % 2 ? 1 : -1;
    const position = placeAtTrack(track, progress, side * (18 + index % 6 * 2.8), .5);
    setTransform(rocks, index, position, .35 + index % 4 * .12, index * .63);
    registerAsset(assets, position, progress, .8);
  }
  scene.add(rocks);

  const flowerGeometry = new THREE.SphereGeometry(.09, 6, 5);
  const flowerMaterials = [0xffe15a, 0xff7f9a, 0xf8f4dc, 0x9e7bff].map(color => new THREE.MeshBasicMaterial({ color }));
  for (const material of flowerMaterials) {
    const flowers = new THREE.InstancedMesh(flowerGeometry, material, 180);
    for (let index = 0; index < 180; index++) {
      const progress = safeProgress(index, 180);
      const side = index % 2 ? 1 : -1;
      const offset = side * (16.5 + (index % 9) * 1.6);
      const position = placeAtTrack(track, progress, offset, .08);
      setTransform(flowers, index, position, 1);
      if (material === flowerMaterials[0]) registerAsset(assets, position, progress);
    }
    scene.add(flowers);
  }

  const fenceMaterial = new THREE.MeshStandardMaterial({ color: 0x785b3d });
  const fencePosts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1.1, .12), fenceMaterial, 300);
  const fenceRails = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .12, 1.4), fenceMaterial, 300);
  for (let index = 0; index < 300; index++) {
    const progress = safeProgress(index, 300);
    const side = index % 2 ? 1 : -1;
    const pose = placeAtTrack(track, progress, side * 18.5, .55);
    const heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    setTransform(fencePosts, index, pose, 1, heading);
    setTransform(fenceRails, index, pose.clone().add(new THREE.Vector3(0, .3, 0)), 1, heading);
    registerAsset(assets, pose, progress, .8);
  }
  scene.add(fencePosts, fenceRails);

  const coneMaterial = new THREE.MeshStandardMaterial({ color: 0xff7138, roughness: .55 });
  const coneGeometry = new THREE.ConeGeometry(.28, .8, 8);
  for (const progress of [.13, .4, .69]) {
    for (const side of [-1, 1]) {
      for (let coneIndex = 0; coneIndex < 5; coneIndex++) {
        const cone = new THREE.Mesh(coneGeometry, coneMaterial);
        const position = placeAtTrack(track, progress + coneIndex * .001, side * (16.5 + coneIndex * .65), .4);
        cone.position.copy(position);
        scene.add(cone);
        registerAsset(assets, cone, progress + coneIndex * .001);
      }
    }
  }

  const hayMaterial = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 1 });
  for (let index = 0; index < 54; index++) {
    const progress = safeProgress(index, 54);
    const side = index % 2 ? 1 : -1;
    const bale = new THREE.Mesh(new THREE.BoxGeometry(1.3, .9, .8), hayMaterial);
    bale.position.copy(placeAtTrack(track, progress, side * 18, .45));
    bale.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(bale);
    registerAsset(assets, bale, progress, .9);
  }
}

function createBuildingsAndBillboards(scene, track, assets, mapId = 1) {
  const wallColors = [0xf0c46c, 0xe57d63, 0x6eb7ae, 0xd1a1d5, 0xe8e0c3];
  const roofColors = [0x984f43, 0x3e6570, 0x5a6b45, 0x5d4b72];
  const houseCount = mapId === 3 ? 48 : 24;
  for (let index = 0; index < houseCount; index++) {
    const progress = safeProgress(index, houseCount);
    const side = index % 2 ? 1 : -1;
    const position = placeAtTrack(track, progress, side * (28 + index % 4 * 4));
    const house = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 6), new THREE.MeshStandardMaterial({ color: wallColors[index % wallColors.length] }));
    wall.position.y = 2;
    house.add(wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.2, 4), new THREE.MeshStandardMaterial({ color: roofColors[index % roofColors.length] }));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.1;
    house.add(roof);
    for (const x of [-2.2, 2.2]) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.1, .12), new THREE.MeshBasicMaterial({ color: 0x9fe3e8 }));
      window.position.set(x, 2.5, 3.08);
      house.add(window);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.5, .35, 1.15), new THREE.MeshStandardMaterial({ color: index % 2 ? 0xffe7a7 : 0xff765e }));
    awning.position.set(0, 1.65, 3.55);
    house.add(awning);
    house.position.copy(position);
    house.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(house);
    registerAsset(assets, house, progress, 6.2);
  }

  const billboardText = ['SWEATY', 'BOOST', 'DRIFT'];
  for (let index = 0; index < 12; index++) {
    const progress = safeProgress(index, 12);
    const side = index % 2 ? 1 : -1;
    const center = placeAtTrack(track, progress, side * 22, 4.2);
    const board = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, .25), new THREE.MeshStandardMaterial({ color: [0xe65a51, 0x2d8a70, 0xe8b43b][index % 3] }));
    board.add(panel);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff4d5';
    context.font = 'bold 92px system-ui';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(billboardText[index % billboardText.length], 256, 80);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.1), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    sign.position.z = .14;
    board.add(sign);
    board.position.copy(center);
    board.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(board);
    registerAsset(assets, board, progress, 2.8);
  }
}

function createPitArea(scene, track, assets) {
  const progress = .975;
  const colors = [0xe45646, 0x3c8795, 0xe1b449, 0x67778a];
  for (let index = 0; index < 12; index++) {
    const side = index % 2 ? 1 : -1;
    const position = placeAtTrack(track, progress + Math.floor(index / 2) * .002, side * (20 + index % 4 * 2), .45);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, .9, .8), new THREE.MeshStandardMaterial({ color: colors[index % colors.length] }));
    box.position.copy(position);
    box.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(box);
    registerAsset(assets, box, progress);
  }
}

function createBeachFeatures(scene, track, assets) {
  const waterSamples = 560;
  // track.side() is the driving-left edge; the sea starts just outside the rail
  // and extends 131 m into the left infield for a clear start-line sightline.
  const waterEdgeOffsets = [9, 140];
  const startTangent = track.tangent(0);
  const startScreenRight = new THREE.Vector3(-startTangent.z, 0, startTangent.x).normalize();
  console.assert(track.side(0).dot(startScreenRight) < -.99, 'Beach water offset must project to driving-left');
  const waterPositions = [];
  const waterIndices = [];
  for (let index = 0; index <= waterSamples; index++) {
    const progress = index / waterSamples;
    const center = track.point(progress);
    // Positive track side is screen-left when following the spline tangent.
    const left = track.side(progress);
    for (const offset of waterEdgeOffsets) {
      const vertex = center.clone().addScaledVector(left, offset);
      waterPositions.push(vertex.x, .25, vertex.z);
    }
    if (index < waterSamples) {
      const first = index * 2;
      waterIndices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  const waterGeometry = new THREE.BufferGeometry();
  waterGeometry.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
  waterGeometry.setIndex(waterIndices);
  waterGeometry.computeVertexNormals();
  const waterUniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x056481) },
    uShallowColor: { value: new THREE.Color(0x2edbc5) },
    uSunDirection: { value: new THREE.Vector3(-.42, .78, -.46).normalize() },
  };
  const water = new THREE.Mesh(waterGeometry, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      uniform vec3 uSunDirection;
      varying vec2 vWaterXZ;
      varying float vWave;
      varying vec3 vWaterViewPosition;
      varying vec3 vWaveNormal;
      varying vec3 vSunDirectionView;
      void main() {
        vec3 p = position;
        vWaterXZ = p.xz;
        float phaseA = p.x * .075 + p.z * .034 + uTime * 1.7;
        float phaseB = p.z * .11 - p.x * .025 - uTime * 1.25;
        float phaseC = p.x * .16 - p.z * .09 + uTime * .72;
        float waveA = sin(phaseA);
        float waveB = sin(phaseB);
        float waveC = sin(phaseC);
        vWave = waveA * .48 + waveB * .32 + waveC * .20;
        p.y += vWave * .14;
        vec3 slope = vec3(
          cos(phaseA) * .075 * .48 - cos(phaseB) * .025 * .32 + cos(phaseC) * .16 * .20,
          1.0,
          cos(phaseA) * .034 * .48 + cos(phaseB) * .11 * .32 - cos(phaseC) * .09 * .20
        );
        vWaveNormal = normalize(normalMatrix * normalize(slope));
        vSunDirectionView = normalize(mat3(viewMatrix) * uSunDirection);
        vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
        vWaterViewPosition = viewPosition.xyz;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSunDirection;
      varying vec2 vWaterXZ;
      varying float vWave;
      varying vec3 vWaterViewPosition;
      varying vec3 vWaveNormal;
      varying vec3 vSunDirectionView;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 uv = vWaterXZ * .045;
        float normalA = sin(uv.x * 5.0 + uv.y * 2.0 + uTime * 1.4);
        float normalB = cos(uv.y * 6.0 - uv.x * 3.0 - uTime * 1.05);
        vec3 normal = normalize(vWaveNormal + vec3(normalA * .14, 0.0, normalB * .14));
        vec3 viewDirection = normalize(-vWaterViewPosition);
        float fresnel = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);
        float sunSpecular = pow(max(dot(reflect(-normalize(vSunDirectionView), normal), viewDirection), 0.0), 42.0);
        float waveLight = smoothstep(-.7, .7, vWave + normalA * .12);
        float foam = smoothstep(.62, .9, vWave + sin(vWaterXZ.x * .2 + uTime * 2.0) * .12);
        float sparkle = step(.993, hash(floor(vWaterXZ * vec2(1.8, 2.1) + uTime * .8))) * .32;
        vec3 color = mix(uDeepColor, uShallowColor, waveLight);
        color = mix(color, vec3(.75, .98, 1.0), fresnel * .48 + foam * .58);
        color += vec3(1.0, .88, .67) * sunSpecular * .8 + sparkle;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }));
  water.userData.waterUniforms = waterUniforms;
  water.position.y = 0;
  const waterFallback = new THREE.Mesh(waterGeometry, new THREE.MeshBasicMaterial({
    color: 0x16b9c8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: .78,
    depthWrite: false,
  }));
  waterFallback.position.y = .21;
  waterFallback.renderOrder = 0;
  scene.add(waterFallback);
  scene.add(water);

  const foamGeometry = new THREE.BufferGeometry();
  const foamPositions = [];
  const foamIndices = [];
  for (let index = 0; index <= waterSamples; index++) {
    const progress = index / waterSamples;
    const center = track.point(progress);
    const left = track.side(progress);
    for (const offset of [9, 11]) {
      const vertex = center.clone().addScaledVector(left, offset);
      foamPositions.push(vertex.x, .27, vertex.z);
    }
    if (index < waterSamples) {
      const first = index * 2;
      foamIndices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  foamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(foamPositions, 3));
  foamGeometry.setIndex(foamIndices);
  foamGeometry.computeVertexNormals();
  const foam = new THREE.Mesh(foamGeometry, new THREE.MeshBasicMaterial({
    color: 0xeafff5,
    transparent: true,
    opacity: .86,
    side: THREE.DoubleSide,
  }));
  scene.add(foam);
  registerAsset(assets, track.point(.5).addScaledVector(track.side(.5), 69), .5);
  const waves = [water, foam];

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x98643d });
  const frondCanvas = document.createElement('canvas'); frondCanvas.width = 64; frondCanvas.height = 256;
  const frondContext = frondCanvas.getContext('2d');
  const frondGradient = frondContext.createLinearGradient(0, 0, 64, 256);
  frondGradient.addColorStop(0, '#50bc68'); frondGradient.addColorStop(1, '#126245');
  frondContext.fillStyle = frondGradient;
  frondContext.beginPath(); frondContext.moveTo(32, 0); frondContext.quadraticCurveTo(8, 95, 1, 244); frondContext.quadraticCurveTo(30, 220, 63, 244); frondContext.quadraticCurveTo(56, 92, 32, 0); frondContext.fill();
  frondContext.strokeStyle = '#a4df74'; frondContext.lineWidth = 3; frondContext.beginPath(); frondContext.moveTo(32, 12); frondContext.lineTo(32, 235); frondContext.stroke();
  const frondTexture = new THREE.CanvasTexture(frondCanvas); frondTexture.colorSpace = THREE.SRGBColorSpace;
  const frondMaterial = new THREE.MeshStandardMaterial({ map: frondTexture, transparent: true, alphaTest: .18, side: THREE.DoubleSide, roughness: .7 });
  for (let index = 0; index < 22; index++) {
    const progress = safeProgress(index, 22);
    const side = index % 2 ? 1 : -1;
    const base = placeAtTrack(track, progress, side * (24 + index % 4 * 2), 3.2);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.2, .32, 6.4, 8), trunkMaterial);
    trunk.position.copy(base);
    scene.add(trunk);
    const crown = new THREE.Group();
    crown.position.copy(base).add(new THREE.Vector3(0, 3.2, 0));
    for (let frond = 0; frond < 6; frond++) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(.85, 3.3), frondMaterial);
      const angle = frond * Math.PI / 3;
      leaf.rotation.z = -Math.PI / 2 + Math.sin(angle) * .62;
      leaf.rotation.y = angle;
      leaf.position.set(Math.cos(angle) * .55, -.15, Math.sin(angle) * .55);
      crown.add(leaf);
    }
    scene.add(crown);
    registerAsset(assets, base, progress, 2.2);
  }

  const umbrellaColors = [0xff694f, 0xffe16a, 0x48d7cf, 0xf5f1e7];
  for (let index = 0; index < 18; index++) {
    const progress = safeProgress(index, 18);
    const side = index % 2 ? 1 : -1;
    const base = placeAtTrack(track, progress, side * 21, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.1, 8), trunkMaterial);
    pole.position.copy(base).add(new THREE.Vector3(0, 1.05, 0));
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.7, .65, 8), new THREE.MeshStandardMaterial({ color: umbrellaColors[index % umbrellaColors.length] }));
    canopy.position.copy(base).add(new THREE.Vector3(0, 2.2, 0));
    scene.add(pole, canopy);
    registerAsset(assets, canopy, progress, 1.7);
  }

  const towerProgress = .22;
  const tower = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xe35e49 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffefcf });
  for (const x of [-2, 2]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.25, 4.2, .25), white);
    leg.position.set(x, 2.1, 0); tower.add(leg);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5, .35, 2.6), red); deck.position.y = 3.2; tower.add(deck);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.5, 4), red); roof.position.y = 5.2; roof.rotation.y = Math.PI / 4; tower.add(roof);
  tower.position.copy(placeAtTrack(track, towerProgress, -27));
  scene.add(tower);
  registerAsset(assets, tower, towerProgress, 3.2);

  const boatMaterial = new THREE.MeshStandardMaterial({ color: 0xf7f0d6 });
  for (let index = 0; index < 4; index++) {
    const progress = .12 + index * .19;
    const boat = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 4.2, 4, 8), boatMaterial);
    boat.position.copy(placeAtTrack(track, progress, 35, .35));
    boat.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z) + Math.PI / 2;
    scene.add(boat);
    registerAsset(assets, boat, progress, 3.3);
  }
  const hutColors = [0xff6a55, 0x4bb9ad, 0xffd262];
  for (let index = 0; index < 9; index++) {
    const progress = safeProgress(index, 9);
    const hut = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(5, 3.5, 4), new THREE.MeshStandardMaterial({ color: hutColors[index % hutColors.length] }));
    body.position.y = 1.75; hut.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0x8e493b }));
    roof.position.y = 4.5; roof.rotation.y = Math.PI / 4; hut.add(roof);
    hut.position.copy(placeAtTrack(track, progress, -24));
    hut.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(hut); registerAsset(assets, hut, progress, 3.5);
  }
  water.userData.waterUniforms = waterUniforms;
  return waves;
}

function createMountainFeatures(scene, track, assets) {
  const rockTexture = surfaceTexture('rock');
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xaaa9a3, map: rockTexture, bumpMap: bumpClone(rockTexture), bumpScale: .24, roughness: 1 });
  const cliffGeometry = new THREE.DodecahedronGeometry(1, 1);
  const cliffVertices = cliffGeometry.attributes.position;
  for (let vertex = 0; vertex < cliffVertices.count; vertex++) {
    const x = cliffVertices.getX(vertex), y = cliffVertices.getY(vertex), z = cliffVertices.getZ(vertex);
    const rough = 1 + Math.sin(x * 17 + z * 9) * .08 + Math.cos(y * 14) * .05;
    cliffVertices.setXYZ(vertex, x * rough, y * rough, z * rough);
  }
  cliffVertices.needsUpdate = true; cliffGeometry.computeVertexNormals();
  const snowMaterial = new THREE.MeshStandardMaterial({ color: 0xdce7ea, roughness: .9 });
  for (let index = 0; index < 28; index++) {
    const progress = index / 28;
    const tangent = track.tangent(progress);
    const heading = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const position = placeAtTrack(track, progress, side * (31 + index % 3 * 1.8), 7);
      const cliff = new THREE.Mesh(cliffGeometry, rockMaterial);
      cliff.scale.set(8.5, 9 + index % 4 * 1.5, 12);
      cliff.position.copy(position); cliff.rotation.y = heading; scene.add(cliff);
      registerAsset(assets, cliff, progress, 9);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(13, 32 + index % 5 * 5, 7), rockMaterial);
      peak.position.copy(position).add(new THREE.Vector3(0, 20, 0)); scene.add(peak);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(5, 10, 7), snowMaterial);
      cap.position.copy(position).add(new THREE.Vector3(0, 38 + index % 5 * 2, 0)); scene.add(cap);
    }
  }
  const signMaterial = new THREE.MeshStandardMaterial({ color: 0x795039 });
  for (const progress of [.12, .31, .57, .8]) {
    const sign = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 3, 8), signMaterial); post.position.y = 1.5; sign.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1, .2), new THREE.MeshStandardMaterial({ color: 0xc39a60 })); board.position.y = 2.7; sign.add(board);
    sign.position.copy(placeAtTrack(track, progress, -24)); scene.add(sign); registerAsset(assets, sign, progress, 2);
  }
}

function createCityFacadeTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 512;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 256, 512);
  gradient.addColorStop(0, '#34475a'); gradient.addColorStop(1, '#172235');
  context.fillStyle = gradient; context.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 12; row++) for (let col = 0; col < 6; col++) {
    context.fillStyle = (row + col) % 4 === 0 ? '#ffce78' : (row * 3 + col) % 5 === 0 ? '#87eaff' : '#304b62';
    context.fillRect(14 + col * 39, 12 + row * 41, 20, 26);
    context.strokeStyle = '#111a29'; context.lineWidth = 3; context.strokeRect(12 + col * 39, 10 + row * 41, 24, 30);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createCityFeatures(scene, track, assets) {
  const colors = [0x487c91, 0xd27a5c, 0x80699a, 0x5f968a, 0xd2a14d];
  const shopNames = ['NOVA MART', 'NIGHT CAFE', 'COMET SHOP'];
  const shopSignTextures = shopNames.map((name, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 112;
    const context = canvas.getContext('2d');
    context.fillStyle = ['#13263d', '#3d1835', '#173a38'][index];
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = ['#51efff', '#ff60c5', '#ffe36e'][index];
    context.lineWidth = 9;
    context.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
    context.fillStyle = '#fff8e8';
    context.font = 'bold 45px system-ui';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, canvas.width / 2, canvas.height / 2 + 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  });
  const doorFrameMaterial = new THREE.MeshStandardMaterial({ color: 0x101a26, roughness: .58 });
  const doorGlassMaterial = new THREE.MeshStandardMaterial({ color: 0x24465c, emissive: 0x15334a, emissiveIntensity: .45, metalness: .25, roughness: .25 });
  const signMaterials = shopSignTextures.map(texture => new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  const facade = createCityFacadeTexture();
  const facadeBump = bumpClone(facade);
  for (let index = 0; index < 54; index++) {
    const progress = safeProgress(index, 54);
    const side = index % 2 ? 1 : -1;
    const width = 9 + index % 4 * 2;
    const height = 22 + index % 6 * 5;
    const building = new THREE.Group();
    const towerMaterial = new THREE.MeshStandardMaterial({ map: facade, bumpMap: facadeBump, bumpScale: .035, color: colors[index % colors.length], emissive: 0x182139, emissiveMap: facade, emissiveIntensity: .32, roughness: .62 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(width, height, 10), towerMaterial);
    tower.position.y = height / 2; building.add(tower);
    const setback = new THREE.Mesh(new THREE.BoxGeometry(width * .72, 2.2, 8), towerMaterial);
    setback.position.set(0, height + 1.1, 0); building.add(setback);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(width * .8, .22, 8.4), new THREE.MeshStandardMaterial({ color: index % 2 ? 0x42ebff : 0xff4fbc, emissive: index % 2 ? 0x28bedb : 0xb72882, emissiveIntensity: 1.5 }));
    roofTrim.position.y = height + 2.3; building.add(roofTrim);
    const windowMaterial = new THREE.MeshBasicMaterial({ color: index % 3 ? 0xffdf83 : 0x9ee9ed });
    for (let row = 0; row < Math.floor(height / 4); row++) for (const x of [-width * .27, 0, width * .27]) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, .08), windowMaterial);
      window.position.set(x, 3 + row * 4, 5.05); building.add(window);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(width + 1, .5, 2), new THREE.MeshStandardMaterial({ color: [0xff6657, 0xffd456, 0x46c8c0][index % 3] }));
    awning.position.set(0, 4, 5.7); building.add(awning);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.8, .2), doorFrameMaterial);
    doorFrame.position.set(0, 1.45, 5.1);
    building.add(doorFrame);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.45, .08), doorGlassMaterial);
    doorGlass.position.set(0, 1.45, 5.22);
    building.add(doorGlass);
    const handle = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd77c, metalness: .75, roughness: .22 }));
    handle.position.set(.42, 1.42, 5.28);
    building.add(handle);
    const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.62), signMaterials[index % signMaterials.length]);
    shopSign.position.set(0, 6.15, 5.14);
    building.add(shopSign);
    building.position.copy(placeAtTrack(track, progress, side * (27 + index % 3 * 3)));
    building.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(building); registerAsset(assets, building, progress, width * .65);
  }
}

export function createEnvironment(scene, track, mapId = 1) {
  const registeredAssets = [];
  const wavingArms = [];
  const sky = createSky(scene, track, mapId);
  let beachWaves = [];
  if (mapId === 1) {
    createTreeInstances(scene, track, registeredAssets);
    createInstancedGroundDetails(scene, track, registeredAssets);
    createBuildingsAndBillboards(scene, track, registeredAssets);
    createStripedTents(scene, track, registeredAssets);
    createGrandstand(scene, track, registeredAssets, wavingArms);
    for (const [index, progress] of [.18, .38, .62, .82].entries()) createGrandstand(scene, track, registeredAssets, wavingArms, progress, index % 2 ? 30 : -30);
    createCornerSpectators(scene, track, registeredAssets, wavingArms);
    createLampsAndContainers(scene, track, registeredAssets);
    createPitArea(scene, track, registeredAssets);
  } else if (mapId === 2) {
    createTreeInstances(scene, track, registeredAssets, mapId);
    createMountainFeatures(scene, track, registeredAssets);
  } else if (mapId === 3) {
    createCityFeatures(scene, track, registeredAssets);
    createLampsAndContainers(scene, track, registeredAssets);
  } else if (mapId === 4) {
    beachWaves = createBeachFeatures(scene, track, registeredAssets);
  }

  const clearances = registeredAssets.map(asset => horizontalTrackDistance(track, asset.position) - asset.radius);
  const minimumLateralDistance = Math.min(...clearances);
  console.assert(minimumLateralDistance >= 16, `Environment asset is too close to road centerline: ${minimumLateralDistance.toFixed(2)} m`);
  for (const asset of registeredAssets) {
    const inStartSightline = asset.progress >= START_SIGHTLINE_START || asset.progress <= START_SIGHTLINE_END;
    if (inStartSightline) {
      const distance = horizontalTrackDistance(track, asset.position) - asset.radius;
      console.assert(distance >= 16, `Asset blocks the start sightline at ${asset.progress.toFixed(3)}`);
    }
  }
  return {
    minimumLateralDistance,
    minimumHillClearance: sky.minimumHillClearance,
    assetCount: registeredAssets.length,
    wavingArms,
    driftingClouds: sky.driftingClouds,
    beachWaves,
  };
}

export function createAmbientParticles(camera, mapId = 1) {
  const particleCount = 140;
  const positions = new Float32Array(particleCount * 3);
  for (let index = 0; index < particleCount; index++) {
    positions[index * 3] = (Math.random() - .5) * 34;
    positions[index * 3 + 1] = (Math.random() - .5) * 20;
    positions[index * 3 + 2] = -8 - Math.random() * 38;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const color = mapId === 2 ? 0xd8ecff : mapId === 3 ? 0x70efff : mapId === 4 ? 0xffd58c : 0xffefad;
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    color,
    size: .075,
    sizeAttenuation: false,
    transparent: true,
    opacity: .65,
    depthWrite: false,
  }));
  points.frustumCulled = false;
  camera.add(points);
  return points;
}

export function animateEnvironment(environment, time) {
  for (const { arm, phase } of environment.wavingArms) arm.rotation.z = -.8 + Math.sin(time * 4 + phase) * .45;
  for (const [index, cloud] of environment.driftingClouds.entries()) cloud.position.x += .003 + (index % 3) * .001;
  for (const [index, wave] of environment.beachWaves.entries()) {
    if (index === 0 && wave.userData.waterUniforms) wave.userData.waterUniforms.uTime.value = time;
    else wave.position.y = .17 + Math.sin(time * 2 + index * .7) * .04;
  }
  if (environment.ambientParticles) {
    environment.ambientParticles.rotation.z = Math.sin(time * .2) * .025;
    environment.ambientParticles.position.y = Math.sin(time * .8) * .35;
  }
}
