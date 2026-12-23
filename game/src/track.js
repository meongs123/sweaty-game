import * as THREE from 'three';

export const MAPS = {
  1: { name: 'The Arena', theme: 'arena', difficulty: 'Easy', sky: 0xe89978, fog: 620, ground: 0x56864c, waypoints: [
  [-55, 0], [35, 0], [115, 12], [172, 48],
  [188, 100], [157, 150], [88, 178], [-25, 184],
  [-135, 176], [-195, 148], [-220, 112], [-220, 72],
  [-195, 38], [-150, 15], [-105, 3],
  ] },
  2: { name: 'The Mountain', theme: 'mountain', difficulty: 'Hard', sky: 0x89939a, fog: 330, ground: 0x64665f, waypoints: [
    [-95, 0], [-5, -8], [90, 12], [165, 52], [190, 112], [158, 165],
    [95, 190], [54, 154], [15, 120], [-42, 155], [-105, 188], [-170, 160],
    [-205, 105], [-183, 50], [-145, 16],
  ] },
  3: { name: 'The City', theme: 'city', difficulty: 'Medium', sky: 0xa9c5d4, fog: 430, ground: 0x626b68, waypoints: [
    [-100, 0], [-5, -5], [95, 15], [170, 52], [195, 110], [168, 165],
    [105, 195], [15, 205], [-85, 190], [-160, 155], [-195, 105], [-187, 55],
    [-150, 18],
  ] },
  4: { name: 'The Beach', theme: 'beach', difficulty: 'Easy', sky: 0x77c8df, fog: 680, ground: 0xd6bd79, waypoints: [
    [-90, 0], [0, -8], [90, 4], [165, 38], [192, 92], [175, 145],
    [118, 182], [35, 192], [-55, 184], [-137, 162], [-187, 124],
    [-200, 72], [-170, 28], [-132, 5],
  ] },
};

// Scale reference: 1 world unit = 1 meter; asphalt width = 14 m.
const ROAD_HALF_WIDTH = 7;
const SAMPLES = 420;
const CLEARANCE_SAMPLE_COUNT = 500;
const NEIGHBOR_SAMPLE_RANGE = 24;
const MINIMUM_TRACK_CLEARANCE = 30;

function sideOf(tangent) {
  return new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
}

function measureNonAdjacentClearance(spline) {
  let minimumDistance = Infinity;
  for (let firstIndex = 0; firstIndex < CLEARANCE_SAMPLE_COUNT; firstIndex++) {
    const first = spline.getPointAt(firstIndex / CLEARANCE_SAMPLE_COUNT);
    for (let secondIndex = firstIndex + 1; secondIndex < CLEARANCE_SAMPLE_COUNT; secondIndex++) {
      const sampleGap = secondIndex - firstIndex;
      const circularGap = Math.min(sampleGap, CLEARANCE_SAMPLE_COUNT - sampleGap);
      if (circularGap <= NEIGHBOR_SAMPLE_RANGE) continue;
      const second = spline.getPointAt(secondIndex / CLEARANCE_SAMPLE_COUNT);
      minimumDistance = Math.min(minimumDistance, first.distanceTo(second));
    }
  }
  return minimumDistance;
}

export function createTrack(scene, mapId = 1) {
  const map = MAPS[mapId] || MAPS[1];
  const points = map.waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const spline = new THREE.CatmullRomCurve3(points, true, 'catmullrom', .4);
  const minimumClearance = measureNonAdjacentClearance(spline);
  console.assert(
    minimumClearance > MINIMUM_TRACK_CLEARANCE,
    `Track sections are too close: ${minimumClearance.toFixed(2)} m`,
  );
  const positions = [];
  const indices = [];

  for (let index = 0; index <= SAMPLES; index++) {
    const progress = index / SAMPLES;
    const center = spline.getPointAt(progress);
    const side = sideOf(spline.getTangentAt(progress));
    positions.push(
      center.x - side.x * ROAD_HALF_WIDTH, .08, center.z - side.z * ROAD_HALF_WIDTH,
      center.x + side.x * ROAD_HALF_WIDTH, .08, center.z + side.z * ROAD_HALF_WIDTH,
    );
    if (index < SAMPLES) {
      const first = index * 2;
      indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeometry.setIndex(indices);
  roadGeometry.computeVertexNormals();
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x20232f, roughness: .2, metalness: .34, side: THREE.DoubleSide, emissive: 0x120b19, emissiveIntensity: .16 });
  const roadMesh = new THREE.Mesh(roadGeometry, asphalt);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  for (const [edgeIndex, edge] of [-1, 1].entries()) {
    const edgePositions = [];
    const edgeIndices = [];
    for (let index = 0; index <= SAMPLES; index++) {
      const progress = index / SAMPLES;
      const point = spline.getPointAt(progress);
      const side = sideOf(spline.getTangentAt(progress));
      const center = point.addScaledVector(side, edge * (ROAD_HALF_WIDTH - .12));
      const across = side.clone().multiplyScalar(.075);
      edgePositions.push(center.x - across.x, .15, center.z - across.z, center.x + across.x, .15, center.z + across.z);
      if (index < SAMPLES) {
        const first = index * 2;
        edgeIndices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
      }
    }
    const glowGeometry = new THREE.BufferGeometry();
    glowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    glowGeometry.setIndex(edgeIndices);
    glowGeometry.computeVertexNormals();
    const glowMaterial = new THREE.MeshBasicMaterial({ color: edgeIndex ? 0xff3fba : 0x37ecff, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(glowGeometry, glowMaterial));
  }

  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({ color: map.ground }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -.25;
  grass.receiveShadow = true;
  scene.add(grass);



  return {
    spline,
    map,
    mapId,
    environmentOffset: mapId === 2 ? 4 : 0,
    minimumClearance,
    point(progress) { return spline.getPointAt((progress % 1 + 1) % 1); },
    tangent(progress) { return spline.getTangentAt((progress % 1 + 1) % 1); },
    side(progress) { return sideOf(spline.getTangentAt((progress % 1 + 1) % 1)); },
    roadHalfWidth: ROAD_HALF_WIDTH,
    nearest(position) {
      let bestDistance = Infinity;
      let nearestProgress = 0;
      for (let index = 0; index < SAMPLES; index += 2) {
        const progress = index / SAMPLES;
        const point = spline.getPointAt(progress);
        const distance = point.distanceToSquared(position);
        if (distance < bestDistance) {
          bestDistance = distance;
          nearestProgress = progress;
        }
      }
      const point = spline.getPointAt(nearestProgress);
      const offset = new THREE.Vector3().subVectors(position, point).dot(sideOf(spline.getTangentAt(nearestProgress)));
      return { progress: nearestProgress, offset };
    },
  };
}
