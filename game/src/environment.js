import * as THREE from 'three';

// Meter scale audit: trees about 6.5–9.6 m, tents 4 m, lamps 6 m,
// and spectator figures about 1.7 m from foot to head.

const TREE_COUNT_PER_SIDE = 96;
const START_SIGHTLINE_START = .94;
const START_SIGHTLINE_END = .06;
const SURFACE_TEXTURES = new Map();

function paintedPineTexture() {
  if (SURFACE_TEXTURES.has('pine')) return SURFACE_TEXTURES.get('pine');
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d');
  const wash = context.createLinearGradient(0, 0, 128, 128);
  wash.addColorStop(0, '#173c35'); wash.addColorStop(.52, '#427654'); wash.addColorStop(1, '#17352e');
  context.fillStyle = wash; context.fillRect(0, 0, 128, 128);
  for (let stroke = 0; stroke < 46; stroke++) {
    const y = (stroke * 29) % 128;
    context.strokeStyle = stroke % 3 ? 'rgba(164,190,105,.48)' : 'rgba(17,50,44,.62)';
    context.lineWidth = 2 + stroke % 3;
    context.beginPath(); context.moveTo(8, y); context.lineTo(36 + stroke % 9 * 8, y + (stroke % 2 ? -5 : 6)); context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2); texture.anisotropy = 8;
  SURFACE_TEXTURES.set('pine', texture);
  return texture;
}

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
  const foliageTexture = mapId === 2 ? paintedPineTexture() : surfaceTexture('foliage');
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

function createPaintedPineGroves(scene, track, assets, count = 34) {
  const bark = new THREE.MeshStandardMaterial({ color: 0x745039, map: surfaceTexture('bark'), roughness: .96 });
  const needles = new THREE.MeshStandardMaterial({ color: 0xffffff, map: paintedPineTexture(), bumpMap: bumpClone(paintedPineTexture()), bumpScale: .09, roughness: .94, flatShading: true });
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.24, .42, 5, 8), bark, count);
  const layers = [0, 1, 2].map(index => new THREE.InstancedMesh(new THREE.ConeGeometry(2.8 - index * .48, 4.2, 8), needles, count));
  for (let index = 0; index < count; index++) {
    const progress = safeProgress(index, count);
    const side = index % 2 ? 1 : -1;
    const size = .82 + (index % 5) * .11;
    const lateral = side * (24 + index % 5 * 2.1);
    const trunkPosition = placeAtTrack(track, progress, lateral, 2.5 * size);
    setTransform(trunk, index, trunkPosition, size);
    for (let layer = 0; layer < layers.length; layer++) {
      const crown = placeAtTrack(track, progress, lateral, (4.8 + layer * 1.8) * size);
      setTransform(layers[layer], index, crown, size * (1.12 - layer * .13));
      const shade = .84 + (index % 4) * .045;
      layers[layer].setColorAt(index, new THREE.Color().setHSL(.39, .38, shade * .34));
    }
    registerAsset(assets, trunkPosition, progress, 3.1 * size);
  }
  scene.add(trunk, ...layers);
}

function createPalmGroves(scene, track, assets, count = 14) {
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x88603e, map: surfaceTexture('bark'), roughness: .95 });
  const palmLeaf = new THREE.MeshStandardMaterial({ color: 0x41935a, map: surfaceTexture('foliage'), roughness: .82, side: THREE.DoubleSide, flatShading: true });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.2, .43, 7, 9), trunkMaterial, count);
  const frondGeometry = new THREE.PlaneGeometry(.8, 3.8);
  const fronds = new THREE.InstancedMesh(frondGeometry, palmLeaf, count * 7);
  for (let index = 0; index < count; index++) {
    const progress = safeProgress(index, count);
    const side = index % 2 ? 1 : -1;
    const size = .82 + index % 4 * .12;
    const lateral = side * (22 + index % 4 * 2.6);
    const trunkPosition = placeAtTrack(track, progress, lateral, 3.5 * size);
    setTransform(trunks, index, trunkPosition, size);
    const crown = placeAtTrack(track, progress, lateral, 6.8 * size);
    for (let frond = 0; frond < 7; frond++) {
      const angle = frond / 7 * Math.PI * 2;
      const pose = new THREE.Object3D();
      pose.position.copy(crown).add(new THREE.Vector3(Math.cos(angle) * .75 * size, -.3 * size, Math.sin(angle) * .75 * size));
      pose.rotation.set(-.28, angle, -Math.PI / 2.7);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      fronds.setMatrixAt(index * 7 + frond, pose.matrix);
      fronds.setColorAt(index * 7 + frond, new THREE.Color().setHSL(.32 + (index % 3) * .015, .48, .36 + (frond % 3) * .035));
    }
    registerAsset(assets, trunkPosition, progress, 3.1 * size);
  }
  scene.add(trunks, fronds);
}

function createCypressGrove(scene, track, assets) {
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x79523c, map: surfaceTexture('bark'), roughness: .96 });
  const foliageMaterial = new THREE.MeshStandardMaterial({ color: 0x476b45, map: surfaceTexture('foliage'), roughness: .96, flatShading: true });
  const count = 12;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.28, .52, 6, 9), trunkMaterial, count);
  const crowns = [0, 1, 2].map(layer => new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), foliageMaterial, count));
  for (let index = 0; index < count; index++) {
    const progress = .84 + index / (count - 1) * .08;
    const side = index % 2 ? -1 : 1;
    const lateral = side * (31 + (index % 4) * 2.5);
    const size = .82 + index % 4 * .12;
    const base = placeAtTrack(track, progress, lateral, 3 * size);
    setTransform(trunks, index, base, size);
    for (let layer = 0; layer < 3; layer++) {
      const crown = placeAtTrack(track, progress, lateral, (4.1 + layer * 1.25) * size);
      setTransform(crowns[layer], index, crown, size * (1.5 - layer * .16));
      crowns[layer].setColorAt(index, new THREE.Color().setHSL(.30 + (index % 3) * .018, .34, .29 + layer * .045));
    }
    registerAsset(assets, base, progress, 3.4 * size);
  }
  scene.add(trunks, ...crowns);
  const kneeMaterial = new THREE.MeshStandardMaterial({ color: 0x73513d });
  for (let index = 0; index < 16; index++) {
    const progress = .85 + index / 15 * .07;
    const side = index % 2 ? -1 : 1;
    const knee = new THREE.Mesh(new THREE.ConeGeometry(.42, 1.25, 7), kneeMaterial);
    knee.position.copy(placeAtTrack(track, progress, side * (29 + index % 5 * 2.6), .62));
    scene.add(knee);
    registerAsset(assets, knee, progress, .5);
  }
}

function createFlowerPatches(scene, track, assets, mapId) {
  const flowerCount = 420;
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x3d7842, roughness: .95 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x4c914b, roughness: .92 });
  const petalPalette = mapId === 2
    ? [0xffd36c, 0xf3e5c9, 0xc77b52, 0x8da9cc]
    : mapId === 4
      ? [0xffd75a, 0xf3eee0, 0xe57a5a, 0xb56bce]
      : [0xf7df6b, 0xf5eee0, 0xf28372, 0xa77ad1];
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025, .045, .38, 6), stemMaterial, flowerCount);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), leafMaterial, flowerCount * 2);
  const petalGeometry = new THREE.SphereGeometry(1, 8, 6);
  const petals = new THREE.InstancedMesh(petalGeometry, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .72 }), flowerCount * 5);
  const centers = new THREE.InstancedMesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffc94c, roughness: .62 }), flowerCount);

  for (let index = 0; index < flowerCount; index++) {
    const progress = safeProgress(index, flowerCount);
    const side = index % 2 ? 1 : -1;
    const lateral = side * (19.5 + (index % 7) * 1.55);
    const size = .72 + (index % 5) * .1;
    const base = placeAtTrack(track, progress, lateral, .2);
    setTransform(stems, index, base.clone().add(new THREE.Vector3(0, .19 * size, 0)), size);

    for (let leaf = 0; leaf < 2; leaf++) {
      const leafPose = new THREE.Object3D();
      leafPose.position.copy(base).add(new THREE.Vector3(leaf ? .11 : -.11, .19 * size, leaf ? .02 : -.02));
      leafPose.scale.set(.16 * size, .045 * size, .07 * size);
      leafPose.rotation.z = leaf ? -.4 : .4;
      leafPose.updateMatrix();
      leaves.setMatrixAt(index * 2 + leaf, leafPose.matrix);
    }

    for (let petal = 0; petal < 5; petal++) {
      const angle = petal / 5 * Math.PI * 2;
      const petalPose = new THREE.Object3D();
      petalPose.position.copy(base).add(new THREE.Vector3(Math.cos(angle) * .14 * size, .4 * size, Math.sin(angle) * .14 * size));
      petalPose.scale.set(.13 * size, .065 * size, .095 * size);
      petalPose.rotation.y = -angle;
      petalPose.updateMatrix();
      const instance = index * 5 + petal;
      petals.setMatrixAt(instance, petalPose.matrix);
      petals.setColorAt(instance, new THREE.Color(petalPalette[(index + Math.floor(index / 7)) % petalPalette.length]));
    }

    const center = new THREE.Object3D();
    center.position.copy(base).add(new THREE.Vector3(0, .42 * size, 0));
    center.scale.setScalar(size);
    center.updateMatrix();
    centers.setMatrixAt(index, center.matrix);
    if (index % 18 === 0) registerAsset(assets, base, progress, .48);
  }
  scene.add(stems, leaves, petals, centers);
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

function createArenaFeatures(scene, track, assets) {
  const floodlightFrame = new THREE.MeshStandardMaterial({ color: 0x344859, metalness: .4, roughness: .4 });
  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xfff2bc, emissive: 0xffd56d, emissiveIntensity: 2.8 });
  for (let index = 0; index < 10; index++) {
    const progress = safeProgress(index, 10);
    const side = index % 2 ? 1 : -1;
    const base = placeAtTrack(track, progress, side * 23, 0);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(.22, .34, 13, 8), floodlightFrame);
    tower.position.copy(base).add(new THREE.Vector3(0, 6.5, 0));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(6.2, .42, .8), floodlightFrame);
    cap.position.copy(base).add(new THREE.Vector3(0, 12.8, 0));
    scene.add(tower, cap);
    for (let lamp = 0; lamp < 5; lamp++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), lampMaterial);
      bulb.position.copy(base).add(new THREE.Vector3(-2.3 + lamp * 1.15, 12.45, .48));
      scene.add(bulb);
      if (lamp === 2) {
        const light = new THREE.PointLight(0xffdfa0, 26, 38, 2);
        light.position.copy(bulb.position);
        scene.add(light);
      }
    }
    registerAsset(assets, base, progress, 1.1);
  }

  const bannerNames = ['SWEATY GAME', 'ARENA CUP', 'BOOST!'];
  for (let index = 0; index < 8; index++) {
    const progress = safeProgress(index, 8);
    const side = index % 2 ? 1 : -1;
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 160;
    const context = canvas.getContext('2d');
    context.fillStyle = index % 2 ? '#173c52' : '#8b293c';
    context.fillRect(0, 0, 512, 160);
    context.fillStyle = '#f7d66c';
    context.fillRect(0, 0, 512, 12);
    context.fillRect(0, 148, 512, 12);
    context.fillStyle = '#fff5dc';
    context.font = 'bold 58px system-ui';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText(bannerNames[index % bannerNames.length], 256, 83);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.11, .15, 5.5, 8), floodlightFrame);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.7), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    const group = new THREE.Group();
    pole.position.y = 2.75;
    flag.position.set(0, 4.1, .1);
    group.add(pole, flag);
    group.position.copy(placeAtTrack(track, progress, side * 24));
    group.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(group);
    registerAsset(assets, group, progress, 4.5);
  }

  const confettiPositions = [];
  const confettiColors = [];
  const palette = [0xff574d, 0xffd94c, 0x48e0ce, 0x79b7ff, 0xf4e8d1];
  const start = track.point(.04);
  const tangent = track.tangent(.04);
  const side = track.side(.04);
  for (let index = 0; index < 240; index++) {
    const along = (Math.random() - .5) * 94;
    const across = (Math.random() - .5) * 52;
    const point = start.clone().addScaledVector(tangent, along).addScaledVector(side, across);
    confettiPositions.push(point.x, 6 + Math.random() * 12, point.z);
    const color = new THREE.Color(palette[index % palette.length]);
    confettiColors.push(color.r, color.g, color.b);
  }
  const confettiGeometry = new THREE.BufferGeometry();
  confettiGeometry.setAttribute('position', new THREE.Float32BufferAttribute(confettiPositions, 3));
  confettiGeometry.setAttribute('color', new THREE.Float32BufferAttribute(confettiColors, 3));
  scene.add(new THREE.Points(confettiGeometry, new THREE.PointsMaterial({ size: .32, vertexColors: true, transparent: true, opacity: .9, depthWrite: false })));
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

function createMountainFeatures(scene, track, assets) {
  const rockTexture = surfaceTexture('rock');
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xb9693d, map: rockTexture, bumpMap: bumpClone(rockTexture), bumpScale: .34, roughness: .96 });
  const strataMaterials = [0x8f452d, 0xd1844c, 0x6f3b31].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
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
      for (let layer = 0; layer < 3; layer++) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(10.2 + layer * .45, 11.2 + layer * .45, .48, 10), strataMaterials[(index + layer) % strataMaterials.length]);
        const bandPosition = position.clone().addScaledVector(track.side(progress), side * 9);
        band.position.copy(bandPosition).add(new THREE.Vector3(0, -2 + layer * 3.8, 0));
        band.rotation.y = heading;
        scene.add(band);
        registerAsset(assets, band, progress, 12.1 + layer * .45);
      }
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

  // Arches are high scenic landmarks: support feet sit beyond both rails and
  // the clear opening stays above the vehicle envelope.
  const archMaterial = new THREE.MeshStandardMaterial({ color: 0xc17a48, map: rockTexture, bumpMap: bumpClone(rockTexture), bumpScale: .18, roughness: 1 });
  const archFootMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4d35, roughness: 1 });
  const archHeight = 15.5;
  for (const progress of [.2, .52, .81]) {
    const center = track.point(progress);
    const side = track.side(progress);
    const start = center.clone().addScaledVector(side, -10.5); start.y = 8.2;
    const crownLeft = center.clone().addScaledVector(side, -6); crownLeft.y = 14.2;
    const crown = center.clone(); crown.y = archHeight;
    const crownRight = center.clone().addScaledVector(side, 6); crownRight.y = 14.2;
    const end = center.clone().addScaledVector(side, 10.5); end.y = 8.2;
    const archCurve = new THREE.CatmullRomCurve3([start, crownLeft, crown, crownRight, end]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 1.15, 10, false), archMaterial));
    for (const foot of [start, end]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.8, 8.3, 8), archFootMaterial);
      pillar.position.copy(foot).add(new THREE.Vector3(0, -4.15, 0));
      scene.add(pillar);
    }
    console.assert(archHeight > 8, 'Mountain arch opening must clear the kart and camera sightline');
  }

  const cactusMaterial = new THREE.MeshStandardMaterial({ color: 0x43864c, roughness: .9 });
  const cactusCount = 32;
  const cactusStem = new THREE.InstancedMesh(new THREE.CylinderGeometry(.22, .3, 2.2, 8), cactusMaterial, cactusCount);
  const cactusArms = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .13, .75, 7), cactusMaterial, cactusCount * 2);
  for (let index = 0; index < cactusCount; index++) {
    const progress = safeProgress(index, cactusCount);
    const sideSign = index % 2 ? 1 : -1;
    const position = placeAtTrack(track, progress, sideSign * (19 + index % 4 * 2.5), 1.1);
    setTransform(cactusStem, index, position, .72 + (index % 4) * .12, index * .31);
    for (let arm = 0; arm < 2; arm++) {
      const branch = new THREE.Object3D();
      branch.position.copy(position).add(new THREE.Vector3(arm ? .42 : -.42, .35, 0));
      branch.rotation.z = arm ? -.9 : .9;
      branch.scale.setScalar(.75 + (index % 3) * .1);
      branch.updateMatrix();
      cactusArms.setMatrixAt(index * 2 + arm, branch.matrix);
    }
    registerAsset(assets, position, progress, 1.5);
  }
  scene.add(cactusStem, cactusArms);

  const torchPostMaterial = new THREE.MeshStandardMaterial({ color: 0x674332, roughness: .9 });
  const torchGlowMaterial = new THREE.MeshStandardMaterial({ color: 0xffa13d, emissive: 0xff5116, emissiveIntensity: 2.8 });
  for (const progress of [.09, .26, .46, .66, .9]) {
    for (const side of [-1, 1]) {
      const base = placeAtTrack(track, progress, side * 19, 2.1);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.11, .18, 4.2, 7), torchPostMaterial);
      post.position.copy(base);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 8), torchGlowMaterial);
      flame.position.copy(base).add(new THREE.Vector3(0, 2.15, 0));
      const light = new THREE.PointLight(0xff7d2c, 12, 17, 2);
      light.position.copy(flame.position);
      scene.add(post, flame, light);
      registerAsset(assets, base, progress, .35);
    }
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

  const parkedColors = [0xe8575c, 0x46b8c2, 0xffcc55, 0x8d72d8, 0xeee5d0];
  for (let index = 0; index < 18; index++) {
    const progress = safeProgress(index, 18);
    const side = index % 2 ? 1 : -1;
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: parkedColors[index % parkedColors.length], roughness: .28, metalness: .16, clearcoat: .85 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, .62, 3.1), paint);
    chassis.position.y = .62;
    car.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.32, .62, 1.38), new THREE.MeshStandardMaterial({ color: 0x274459, metalness: .18, roughness: .22 }));
    cabin.position.set(0, 1.18, -.05);
    car.add(cabin);
    for (const wheelSide of [-1, 1]) for (const axle of [-1, 1]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(.31, .31, .2, 12), new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: .96 }));
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wheelSide * .88, .34, axle * 1.02);
      car.add(tire);
    }
    for (const frontSide of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(.28, .12, .045), new THREE.MeshBasicMaterial({ color: 0xffedbb }));
      lamp.position.set(frontSide * .55, .68, -1.56);
      car.add(lamp);
    }
    car.position.copy(placeAtTrack(track, progress, side * (21 + index % 3 * 1.2), 0));
    car.rotation.y = Math.PI + Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(car);
    registerAsset(assets, car, progress, 2.5);
  }

  for (const progress of [.32, .68]) {
    const crossing = new THREE.Group();
    const stripe = new THREE.MeshBasicMaterial({ color: 0xf3f0df });
    for (let bar = 0; bar < 8; bar++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(1.25, .035, .18), stripe);
      tile.position.set((bar - 3.5) * 1.42, .12, 0);
      crossing.add(tile);
    }
    crossing.position.copy(track.point(progress));
    crossing.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(crossing);
  }

  const bridgeProgress = .55;
  const bridgeCenter = track.point(bridgeProgress);
  const bridgeSide = track.side(bridgeProgress);
  const bridgePosts = new THREE.MeshStandardMaterial({ color: 0x36485a, metalness: .42, roughness: .38 });
  const bridgeGlow = new THREE.MeshStandardMaterial({ color: 0x56dfff, emissive: 0x1599c4, emissiveIntensity: 1.8, metalness: .36, roughness: .25 });
  for (const side of [-1, 1]) {
    const footing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.4, 1.25), bridgePosts);
    footing.position.copy(bridgeCenter).addScaledVector(bridgeSide, side * 11.8);
    footing.position.y = 4.2;
    scene.add(footing);
  }
  const overpass = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(24, .8, 2.8), bridgePosts);
  const trainCar = new THREE.Mesh(new THREE.BoxGeometry(19, 1.1, 2.3), new THREE.MeshPhysicalMaterial({ color: 0xd5dbe1, roughness: .3, metalness: .3, clearcoat: .7 }));
  trainCar.position.y = .78;
  const lightBand = new THREE.Mesh(new THREE.BoxGeometry(24.2, .12, 3), bridgeGlow);
  lightBand.position.y = -.48;
  overpass.add(deck, trainCar, lightBand);
  for (let window = 0; window < 6; window++) {
    const carWindow = new THREE.Mesh(new THREE.BoxGeometry(2.7, .9, 1.4), new THREE.MeshBasicMaterial({ color: window % 2 ? 0xffd076 : 0x8deaff }));
    carWindow.position.set(-8 + window * 3.2, .92, 0);
    overpass.add(carWindow);
  }
  overpass.position.copy(bridgeCenter);
  overpass.position.y = 9.2;
  overpass.rotation.y = Math.atan2(track.tangent(bridgeProgress).x, track.tangent(bridgeProgress).z);
  scene.add(overpass);
  console.assert(overpass.position.y - .8 > 7, 'City elevated train must clear racing line');

  for (let index = 0; index < 8; index++) {
    const progress = safeProgress(index, 8);
    const side = index % 2 ? 1 : -1;
    const board = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.11, .16, 4.8, 8), bridgePosts);
    post.position.y = 2.4;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.7), signMaterials[index % signMaterials.length]);
    panel.position.set(0, 5.1, .05);
    board.add(post, panel);
    board.position.copy(placeAtTrack(track, progress, side * 25));
    board.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(board);
    registerAsset(assets, board, progress, 3.1);
  }
}

function createFarmFeatures(scene, track, assets) {
  const barnRed = new THREE.MeshStandardMaterial({ color: 0xb84f3c, roughness: .82 });
  const barnTrim = new THREE.MeshStandardMaterial({ color: 0xf1e6c7, roughness: .78 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x343d40, metalness: .18, roughness: .7 });
  const siloMaterial = new THREE.MeshStandardMaterial({ color: 0x9daaa0, metalness: .38, roughness: .42 });
  const barnSites = [[.14, -1], [.62, 1]];
  for (const [index, [progress, side]] of barnSites.entries()) {
    const barn = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 8), barnRed);
    body.position.y = 4;
    barn.add(body);
    const leftRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, .38, 9), roofMaterial);
    leftRoof.position.set(-2.7, 8.35, 0); leftRoof.rotation.z = -.56; barn.add(leftRoof);
    const rightRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, .38, 9), roofMaterial);
    rightRoof.position.set(2.7, 8.35, 0); rightRoof.rotation.z = .56; barn.add(rightRoof);
    for (const x of [-1.35, 1.35]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.55, 4.5, .16), barnTrim);
      door.position.set(x, 2.35, 4.1); barn.add(door);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.5, .24, .2), barnTrim);
    crossBeam.position.set(0, 4.4, 4.2); barn.add(crossBeam);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 10, 16), siloMaterial);
    silo.position.set(side * 9.1, 5, -1); barn.add(silo);
    const siloRoof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.8, 16), roofMaterial);
    siloRoof.position.set(side * 9.1, 10.9, -1); barn.add(siloRoof);
    barn.position.copy(placeAtTrack(track, progress, side * 31));
    barn.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(barn);
    registerAsset(assets, barn, progress, 12.2);
    void index;
  }

  const shedSites = [.04, .22, .39, .56, .73, .9, .97];
  for (const [index, progress] of shedSites.entries()) {
    const side = index % 2 ? 1 : -1;
    const shed = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.1, 6.2), barnRed);
    body.position.y = 2.55; shed.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 3, 4), roofMaterial);
    roof.position.y = 6.55; roof.rotation.y = Math.PI / 4; shed.add(roof);
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.55, 8.5, 14), siloMaterial);
    silo.position.set(side * 5.2, 4.25, .1); shed.add(silo);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.4, 14), roofMaterial);
    cap.position.set(side * 5.2, 9.2, .1); shed.add(cap);
    shed.position.copy(placeAtTrack(track, progress, side * 29));
    shed.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(shed); registerAsset(assets, shed, progress, 7.2);
  }

  const farmhouse = new THREE.Group();
  const farmhouseWall = new THREE.MeshStandardMaterial({ color: 0xe4d4ad, roughness: .8 });
  const house = new THREE.Mesh(new THREE.BoxGeometry(9, 5.5, 7), farmhouseWall);
  house.position.y = 2.75; farmhouse.add(house);
  const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(7.1, 3.6, 4), new THREE.MeshStandardMaterial({ color: 0x873e35 }));
  houseRoof.position.y = 7.1; houseRoof.rotation.y = Math.PI / 4; farmhouse.add(houseRoof);
  for (const x of [-2.6, 2.6]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.3, .08), new THREE.MeshBasicMaterial({ color: 0xffd77a }));
    window.position.set(x, 3.25, 3.56); farmhouse.add(window);
  }
  const farmhouseProgress = .42;
  farmhouse.position.copy(placeAtTrack(track, farmhouseProgress, -29));
  farmhouse.rotation.y = Math.atan2(track.tangent(farmhouseProgress).x, track.tangent(farmhouseProgress).z);
  scene.add(farmhouse); registerAsset(assets, farmhouse, farmhouseProgress, 7.5);

  const windmillProgress = .83;
  const windmillCenter = placeAtTrack(track, windmillProgress, -36);
  const windmill = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(.65, 1.25, 12, 10), barnTrim);
  tower.position.y = 6; windmill.add(tower);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(.48, 12, 10), roofMaterial);
  hub.position.set(0, 12, 1.15); windmill.add(hub);
  for (let blade = 0; blade < 4; blade++) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(.34, 5.6, .16), barnTrim);
    vane.position.set(0, 12, 1.25);
    vane.rotation.z = blade * Math.PI / 2;
    windmill.add(vane);
  }
  windmill.position.copy(windmillCenter);
  scene.add(windmill); registerAsset(assets, windmillCenter, windmillProgress, 4.2);
  const farWindmillProgress = .36;
  const farWindmill = windmill.clone(true);
  farWindmill.position.copy(placeAtTrack(track, farWindmillProgress, 38));
  farWindmill.rotation.y = Math.atan2(track.tangent(farWindmillProgress).x, track.tangent(farWindmillProgress).z);
  scene.add(farWindmill); registerAsset(assets, farWindmill, farWindmillProgress, 4.2);

  const fenceMaterial = new THREE.MeshStandardMaterial({ color: 0x795239, roughness: .94 });
  const fencePost = new THREE.InstancedMesh(new THREE.BoxGeometry(.14, 1.25, .14), fenceMaterial, 220);
  const fenceRail = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .14, 2.5), fenceMaterial, 220);
  for (let index = 0; index < 220; index++) {
    const progress = index / 220;
    const side = index % 2 ? 1 : -1;
    const position = placeAtTrack(track, progress, side * 19.5, .62);
    const heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    setTransform(fencePost, index, position, 1, heading);
    setTransform(fenceRail, index, position.clone().add(new THREE.Vector3(0, .42, 0)), 1, heading);
    if (index % 12 === 0) registerAsset(assets, position, progress, .7);
  }
  scene.add(fencePost, fenceRail);

  const cropGeometry = new THREE.ConeGeometry(.14, 1.8, 5);
  const cropMaterials = [0x598340, 0xc1a34e, 0x76964a].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  for (let row = 0; row < 10; row++) {
    const cropRow = new THREE.InstancedMesh(cropGeometry, cropMaterials[row % cropMaterials.length], 64);
    for (let index = 0; index < 64; index++) {
      const progress = safeProgress(index, 64);
      const side = row % 2 ? 1 : -1;
      const lateral = side * (18.8 + row * 1.25);
      const position = placeAtTrack(track, progress, lateral, .9);
      setTransform(cropRow, index, position, .8 + (index % 3) * .1, index * .25);
      if (index % 12 === 0) registerAsset(assets, position, progress, .4);
    }
    scene.add(cropRow);
  }

  const hayMaterial = new THREE.MeshStandardMaterial({ color: 0xd4ad59, roughness: 1 });
  for (let index = 0; index < 52; index++) {
    const progress = safeProgress(index, 52);
    const side = index % 2 ? 1 : -1;
    const bale = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1.35, 12), hayMaterial);
    bale.rotation.z = Math.PI / 2;
    bale.position.copy(placeAtTrack(track, progress, side * (19 + index % 3 * 2), .8));
    scene.add(bale); registerAsset(assets, bale, progress, 1.1);
  }

  const tractorProgress = .78;
  const tractor = new THREE.Group();
  const tractorPaint = new THREE.MeshPhysicalMaterial({ color: 0x3c8a47, roughness: .3, metalness: .12, clearcoat: .8 });
  const tractorBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, .9, 2.8), tractorPaint);
  tractorBody.position.y = .8; tractor.add(tractorBody);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.2, 1.35), new THREE.MeshStandardMaterial({ color: 0x527181, metalness: .18, roughness: .24 }));
  cab.position.set(0, 1.8, -.1); tractor.add(cab);
  for (const side of [-1, 1]) for (const axle of [-1, 1]) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(axle > 0 ? .72 : .42, axle > 0 ? .72 : .42, .32, 14), new THREE.MeshStandardMaterial({ color: 0x202329, roughness: .96 }));
    tire.rotation.z = Math.PI / 2;
    tire.position.set(side * .95, axle > 0 ? .72 : .42, axle * .92);
    tractor.add(tire);
  }
  tractor.position.copy(placeAtTrack(track, tractorProgress, 24));
  tractor.rotation.y = Math.PI + Math.atan2(track.tangent(tractorProgress).x, track.tangent(tractorProgress).z);
  scene.add(tractor); registerAsset(assets, tractor, tractorProgress, 2.4);

  const animalColors = { cow: 0xf1ece0, pig: 0xe89d9a };
  for (let index = 0; index < 12; index++) {
    const progress = safeProgress(index, 12);
    const isPig = index % 3 === 0;
    const animal = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshStandardMaterial({ color: isPig ? animalColors.pig : animalColors.cow, roughness: .84 }));
    body.scale.set(.72, .48, 1.05); body.position.y = .72; animal.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 8), new THREE.MeshStandardMaterial({ color: isPig ? 0xefb0a8 : 0xf1ece0 }));
    head.position.set(0, .83, -.9); animal.add(head);
    for (const x of [-.38, .38]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .55, 6), new THREE.MeshStandardMaterial({ color: 0x493c36 }));
      leg.position.set(x, .28, 0); animal.add(leg);
    }
    animal.position.copy(placeAtTrack(track, progress, index % 2 ? 23 : -23));
    scene.add(animal); registerAsset(assets, animal, progress, 1.3);
  }

  const pondProgress = .92;
  const pond = new THREE.Mesh(new THREE.CircleGeometry(7, 32), new THREE.MeshStandardMaterial({ color: 0x4baab0, roughness: .22, metalness: .18, transparent: true, opacity: .86, side: THREE.DoubleSide }));
  pond.rotation.x = -Math.PI / 2;
  pond.position.copy(placeAtTrack(track, pondProgress, -39));
  pond.position.y = -.08;
  scene.add(pond); registerAsset(assets, pond, pondProgress, 7);
}

export function createEnvironment(scene, track, mapId = 1) {
  const registeredAssets = [];
  const wavingArms = [];
  const sky = createSky(scene, track, mapId);
  if (mapId === 1) {
    createTreeInstances(scene, track, registeredAssets);
    createPaintedPineGroves(scene, track, registeredAssets, 30);
    createPalmGroves(scene, track, registeredAssets, 12);
    createFlowerPatches(scene, track, registeredAssets, mapId);
    createInstancedGroundDetails(scene, track, registeredAssets);
    createBuildingsAndBillboards(scene, track, registeredAssets);
    createStripedTents(scene, track, registeredAssets);
    createGrandstand(scene, track, registeredAssets, wavingArms);
    for (const [index, progress] of [.18, .38, .62, .82].entries()) createGrandstand(scene, track, registeredAssets, wavingArms, progress, index % 2 ? 30 : -30);
    createCornerSpectators(scene, track, registeredAssets, wavingArms);
    createLampsAndContainers(scene, track, registeredAssets);
    createPitArea(scene, track, registeredAssets);
    createArenaFeatures(scene, track, registeredAssets);
  } else if (mapId === 2) {
    createTreeInstances(scene, track, registeredAssets, mapId);
    createFlowerPatches(scene, track, registeredAssets, mapId);
    createMountainFeatures(scene, track, registeredAssets);
  } else if (mapId === 3) {
    createCityFeatures(scene, track, registeredAssets);
    createLampsAndContainers(scene, track, registeredAssets);
  } else if (mapId === 4) {
    createTreeInstances(scene, track, registeredAssets, mapId);
    createPalmGroves(scene, track, registeredAssets, 16);
    createCypressGrove(scene, track, registeredAssets);
    createFlowerPatches(scene, track, registeredAssets, mapId);
    createFarmFeatures(scene, track, registeredAssets);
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
  const color = mapId === 2 ? 0xf5a35b : mapId === 3 ? 0x70efff : mapId === 4 ? 0xffd58c : 0xffefad;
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
  if (environment.ambientParticles) {
    environment.ambientParticles.rotation.z = Math.sin(time * .2) * .025;
    environment.ambientParticles.position.y = Math.sin(time * .8) * .35;
  }
}
