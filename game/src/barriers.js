import * as THREE from 'three';

// Meter scale audit: curb 0.50 × 0.12 m, rail 0.75 m high,
// tire stack Ø0.70 m, gantry 6.0 m high with pillars 2.4 m outside asphalt.

function poseAt(track, progress, lateralOffset, height = 0) {
  const position = track.point(progress);
  const side = track.side(progress);
  position.addScaledVector(side, lateralOffset);
  position.y += height;
  return { position, heading: Math.atan2(track.tangent(progress).x, track.tangent(progress).z) };
}

function setInstance(mesh, index, position, heading, scale = new THREE.Vector3(1, 1, 1)) {
  const transform = new THREE.Object3D();
  transform.position.copy(position);
  transform.rotation.y = heading;
  transform.scale.copy(scale);
  transform.updateMatrix();
  mesh.setMatrixAt(index, transform.matrix);
}

function addContinuousCurbs(scene, track, audit) {
  const blocksPerColor = 700;
  const curbGeometry = new THREE.BoxGeometry(.5, .12, 1.02);
  for (let colorIndex = 0; colorIndex < 2; colorIndex++) {
    const material = new THREE.MeshStandardMaterial({
      color: colorIndex === 0 ? 0xe8423f : 0xf5eee2,
      roughness: .75,
    });
    for (const edge of [-1, 1]) {
      const blocks = new THREE.InstancedMesh(curbGeometry, material, blocksPerColor);
      for (let index = 0; index < blocksPerColor; index++) {
        const progress = (index * 2 + colorIndex) / (blocksPerColor * 2);
        const lateral = edge * (track.roadHalfWidth + .72);
        const pose = poseAt(track, progress, lateral, .2);
        const safe = auditBarrierCenter(track, progress, pose.position, audit);
        setInstance(blocks, index, pose.position, pose.heading, new THREE.Vector3(1, safe ? 1 : 0, 1));
      }
      scene.add(blocks);
    }
  }
}
function addGuardrails(scene, track, audit) {
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0xd1d6d4, metalness: .5, roughness: .4 });
  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x76e8f2, emissive: 0x168eb2, emissiveIntensity: 1.8, metalness: .62, roughness: .22 });
  const postCount = 800;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, .75, .22), postMaterial, postCount * 2);
  const railSegments = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .12, 1.65), railMaterial, postCount * 2);
  for (let index = 0; index < postCount; index++) {
    const progress = index / postCount;
    const heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    for (const [sideIndex, sign] of [-1, 1].entries()) {
      const pose = poseAt(track, progress, sign * (track.roadHalfWidth + 1.75), .375);
      const safe = auditBarrierCenter(track, progress, pose.position, audit);
      setInstance(posts, index * 2 + sideIndex, pose.position, heading, new THREE.Vector3(1, safe ? 1 : 0, 1));
      const railPosition = pose.position.clone().add(new THREE.Vector3(0, .36, 0));
      setInstance(railSegments, index * 2 + sideIndex, railPosition, heading, new THREE.Vector3(1, safe ? 1 : 0, 1));
    }
  }
  scene.add(posts, railSegments);
}

function addTireStacks(scene, track, audit) {
  const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: .92 });
  const paintMaterials = [0xff604d, 0xf1d451, 0x3bc9c1].map(color => new THREE.MeshStandardMaterial({ color }));
  for (const [bendIndex, progress] of [.15, .43, .73].entries()) {
    for (const side of [-1, 1]) {
      const base = poseAt(track, progress, side * (track.roadHalfWidth + 4.1), .35);
      if (!auditBarrierCenter(track, progress, base.position, audit)) continue;
      for (let row = 0; row < 2; row++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(.25, .1, 8, 14), tireMaterial);
        tire.rotation.x = Math.PI / 2;
        tire.position.copy(base.position).add(new THREE.Vector3(0, row * .7, 0));
        scene.add(tire);
        if (row === 0) {
          const stripe = new THREE.Mesh(new THREE.TorusGeometry(.25, .025, 6, 14), paintMaterials[bendIndex]);
          stripe.rotation.x = Math.PI / 2;
          stripe.position.copy(tire.position).add(new THREE.Vector3(0, .03, 0));
          scene.add(stripe);
        }
      }
    }
  }
}

function addChevronSigns(scene, track, audit) {
  const signMaterial = new THREE.MeshStandardMaterial({ color: 0xff75d3, emissive: 0xa11e77, emissiveIntensity: 1.6 });
  const arrowMaterial = new THREE.MeshStandardMaterial({ color: 0x27364a });
  for (const progress of [.12, .4, .69]) {
    const heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    for (const side of [-1, 1]) {
      const signProgress = (progress - .018 + 1) % 1;
      const pose = poseAt(track, signProgress, side * (track.roadHalfWidth + 5.2), 2.3);
      if (!auditBarrierCenter(track, signProgress, pose.position, audit)) continue;
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, .18), signMaterial);
      board.position.copy(pose.position);
      board.rotation.y = heading;
      scene.add(board);
      for (let arrow = 0; arrow < 2; arrow++) {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(.28, .9, .22), arrowMaterial);
        mark.position.copy(pose.position);
        mark.position.x += (arrow - .5) * .62;
        mark.rotation.z = -.75;
        mark.rotation.y = heading;
        scene.add(mark);
      }
    }
  }
}

function addStartFinish(scene, track) {
  const progress = 0;
  const heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
  const center = track.point(progress);
  const gantry = new THREE.Group();
  const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x34465b });
  const bannerMaterial = new THREE.MeshStandardMaterial({ color: 0xe45a51 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(.85, 6, .85), pillarMaterial);
    pillar.position.x = side * 9.4;
    gantry.add(pillar);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(20, .5, .9), bannerMaterial);
  beam.position.y = 5.75;
  gantry.add(beam);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff4d0';
  context.font = 'bold 74px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('SWEATY GAME', 512, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(19.5, 1.15),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }),
  );
  banner.position.set(0, 5.75, .49);
  gantry.add(banner);
  gantry.position.copy(center);
  gantry.rotation.y = Math.PI + heading;
  scene.add(gantry);

  const lineMaterials = [0x172235, 0xffffff].map(color => new THREE.MeshBasicMaterial({ color }));
  for (let index = 0; index < 20; index++) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(.56, .055, .8), lineMaterials[(index + (index >> 1)) % 2]);
    const lateral = -5.7 + index * .6;
    tile.position.copy(center).addScaledVector(track.side(progress), lateral);
    tile.position.y = .16;
    tile.rotation.y = heading;
    scene.add(tile);
  }
}

function auditBarrierCenter(track, progress, position, audit) {
  const nearest = track.nearest(position);
  let progressDifference = Math.abs(nearest.progress - progress);
  progressDifference = Math.min(progressDifference, 1 - progressDifference);
  const lateralDistance = Math.abs(nearest.offset);
  const safe = lateralDistance >= track.roadHalfWidth + .6 && progressDifference <= .012;
  if (safe) audit.push(lateralDistance);
  return safe;
}

function addTrackDetails(scene, track) {
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff713b });
  const coneGeometry = new THREE.ConeGeometry(.38, 1.1, 8);
  for (const progress of [.025, .045, .11, .26, .52, .78, .95]) {
    for (const side of [-1, 1]) {
      const pose = poseAt(track, progress, side * (track.roadHalfWidth + 2.2), .55);
      const cone = new THREE.Mesh(coneGeometry, orange);
      cone.position.copy(pose.position);
      scene.add(cone);
    }
  }

  const edgeLineGeometry = new THREE.BoxGeometry(.12, .035, 1.25);
  for (const side of [-1, 1]) {
    const edgeLine = new THREE.InstancedMesh(edgeLineGeometry, white, 520);
    for (let index = 0; index < 520; index++) {
      const progress = index / 520;
      const edgeOffset = side * (track.roadHalfWidth - .18);
      const pose = poseAt(track, progress, edgeOffset, .17);
      const nearest = track.nearest(pose.position);
      const safe = Math.abs(nearest.offset) <= track.roadHalfWidth && Math.abs(nearest.offset) > 2;
      setInstance(edgeLine, index, pose.position, pose.heading, new THREE.Vector3(1, safe ? 1 : 0, 1));
    }
    scene.add(edgeLine);
  }

  const centerDashCount = 100;
  const centerDashes = new THREE.InstancedMesh(new THREE.BoxGeometry(.14, .045, 2.1), white, centerDashCount);
  for (let index = 0; index < centerDashCount; index++) {
    const progress = index / centerDashCount;
    const pose = poseAt(track, progress, 0, .18);
    const nearest = track.nearest(pose.position);
    const lateral = Math.abs(nearest.offset);
    const safe = lateral <= 2 && lateral < track.roadHalfWidth;
    console.assert(safe, `Center dash outside center zone at ${progress.toFixed(3)}`);
    setInstance(centerDashes, index, pose.position, pose.heading, new THREE.Vector3(1, safe ? 1 : 0, 1));
  }
  scene.add(centerDashes);

  const lightMaterials = [0xf23f3f, 0xffcf3a, 0x48df82].map(color => new THREE.MeshBasicMaterial({ color }));
  for (let light = 0; light < 3; light++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 8), lightMaterials[light]);
    lamp.position.set((light - 1) * .8, 5.75, -.52);
    // Convert the gantry-local lamp position into world coordinates at start/finish.
    const pose = poseAt(track, 0, 0, 0);
    const tangent = track.tangent(0);
    const gantry = new THREE.Group();
    gantry.position.copy(pose.position);
    gantry.rotation.y = Math.PI + Math.atan2(tangent.x, tangent.z);
    gantry.add(lamp);
    scene.add(gantry);
  }

  const buntingMaterial = [0xff5a4e, 0xffdc56, 0x45d9ce].map(color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(-.25, .24);
  pennantShape.lineTo(.25, .24);
  pennantShape.lineTo(0, -.25);
  pennantShape.closePath();
  const pennantGeometry = new THREE.ShapeGeometry(pennantShape);
  const buntingProgress = .075;
  const buntingSide = -1;
  const buntingStart = poseAt(track, buntingProgress, buntingSide * 15, 7.2).position;
  const buntingEnd = poseAt(track, buntingProgress + .018, buntingSide * 15, 7.2).position;
  const buntingVector = new THREE.Vector3().subVectors(buntingEnd, buntingStart);
  const buntingLine = new THREE.Mesh(
    new THREE.CylinderGeometry(.025, .025, buntingVector.length(), 6),
    new THREE.MeshBasicMaterial({ color: 0xfff1c9 }),
  );
  buntingLine.position.copy(buntingStart).add(buntingEnd).multiplyScalar(.5);
  buntingLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), buntingVector.normalize());
  scene.add(buntingLine);
  for (let index = 0; index < 10; index++) {
    const progress = buntingProgress + index * .002;
    const pennant = new THREE.Mesh(pennantGeometry, buntingMaterial[index % buntingMaterial.length]);
    pennant.position.copy(poseAt(track, progress, buntingSide * 15, 7.05).position);
    pennant.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(pennant);
  }

  for (const [index, progress] of [.025, .035, .045].entries()) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, .15), new THREE.MeshStandardMaterial({ color: [0x326982, 0xe6a13b, 0xe55a50][index] }));
    const pose = poseAt(track, progress, -9.5, 1.8);
    board.position.copy(pose.position);
    board.rotation.y = pose.heading;
    scene.add(board);
  }
}

export function createBarriers(scene, track) {
  const auditedCenters = [];
  addContinuousCurbs(scene, track, auditedCenters);
  addGuardrails(scene, track, auditedCenters);
  addTireStacks(scene, track, auditedCenters);
  addChevronSigns(scene, track, auditedCenters);
  addStartFinish(scene, track);
  addTrackDetails(scene, track);
  const minimumLateral = Math.min(...auditedCenters);
  console.assert(minimumLateral >= track.roadHalfWidth + .6, `Barrier center intrudes toward asphalt: ${minimumLateral.toFixed(2)} m`);
  return { minimumLateral, auditedCount: auditedCenters.length };
}
