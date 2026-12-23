import * as THREE from 'three';

// Meter scale audit: chassis 2.2 m long × 1.4 m wide; rear tires Ø0.55 m,
// front tires Ø0.45 m; driver head Ø0.28 m with a Ø0.36 m helmet.
export function createKart(character = {}) {
  const root = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: character.body ?? 0xf34d3d, roughness: .48 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x1c2636, roughness: .8 });
  const suitMaterial = new THREE.MeshStandardMaterial({ color: character.suit ?? 0x27d7c5 });
  const helmetMaterial = new THREE.MeshStandardMaterial({ color: character.helmet ?? 0xffd948, roughness: .35 });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xf2b889 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xfff2d1 });
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x172536, transparent: true, opacity: .24, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .04;
  shadow.scale.set(.72, 1.08, 1);
  shadow.renderOrder = 1;
  root.add(shadow);

  function add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }

  const chassis = add(new THREE.SphereGeometry(1, 18, 12), bodyMaterial, 0, .38, 0);
  chassis.scale.set(.68, .22, 1.02);
  const nose = add(new THREE.ConeGeometry(.46, .65, 14), bodyMaterial, 0, .39, -.78);
  nose.rotation.x = -Math.PI / 2;
  nose.scale.z = .82;

  for (const side of [-1, 1]) {
    const sidePod = add(new THREE.SphereGeometry(1, 14, 10), bodyMaterial, side * .53, .34, -.06);
    sidePod.scale.set(.16, .2, .76);
    const arm = add(new THREE.CapsuleGeometry(.105, .4, 5, 8), suitMaterial, side * .3, .83, -.08);
    arm.rotation.z = side * -.52;
    const exhaust = add(new THREE.CylinderGeometry(.055, .055, .22, 10), darkMaterial, side * .32, .25, .92);
    exhaust.rotation.x = Math.PI / 2;
  }

  add(new THREE.BoxGeometry(.72, .48, .58), darkMaterial, 0, .53, .28);
  const torso = add(new THREE.CapsuleGeometry(.19, .46, 5, 10), suitMaterial, 0, .82, -.12);
  torso.rotation.x = -.12;
  add(new THREE.SphereGeometry(.14, 14, 10), faceMaterial, 0, 1.27, -.11);
  add(new THREE.SphereGeometry(.18, 16, 12), helmetMaterial, 0, 1.37, -.1);
  add(new THREE.BoxGeometry(.09, .34, .3), trimMaterial, 0, 1.37, -.1);

  const emblemColors = { star: 0xffed70, moon: 0xb7d4e8, bolt: 0xffe44d, sun: 0xffd15d, trident: 0x6ce6d8, ring: 0x59ffc0, shield: 0xf5f3e9, paw: 0xd6a9ff };
  const emblemMaterial = new THREE.MeshStandardMaterial({ color: emblemColors[character.emblem] || 0xfff2d1, emissive: character.emblem === 'ring' ? 0x1d8b55 : 0x000000 });
  const emblemGeometry = character.emblem === 'ring'
    ? new THREE.TorusGeometry(.17, .045, 6, 12)
    : character.emblem === 'bolt'
      ? new THREE.ConeGeometry(.13, .38, 4)
      : character.emblem === 'shield'
        ? new THREE.ConeGeometry(.2, .36, 5)
        : new THREE.SphereGeometry(.14, 8, 6);
  const emblem = add(emblemGeometry, emblemMaterial, 0, .88, -.29);
  if (character.emblem === 'bolt') emblem.rotation.z = -.35;
  if (character.emblem === 'ring') emblem.rotation.x = Math.PI / 2;

  if (character.cape) {
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-.2, .95); capeShape.lineTo(.2, .95); capeShape.lineTo(.62, .18); capeShape.lineTo(-.62, .18); capeShape.closePath();
    const cape = new THREE.Mesh(new THREE.ShapeGeometry(capeShape), new THREE.MeshStandardMaterial({ color: character.cape, side: THREE.DoubleSide }));
    cape.position.set(0, 0, .42); cape.rotation.x = .08; root.add(cape);
  }
  if (character.silhouette === 'ears') {
    for (const side of [-1, 1]) {
      const ear = add(new THREE.ConeGeometry(.12, .4, 5), helmetMaterial, side * .14, 1.63, -.08);
      ear.rotation.z = side * -.22;
    }
  }
  if (character.silhouette === 'tiara') {
    const tiara = add(new THREE.BoxGeometry(.36, .08, .12), trimMaterial, 0, 1.53, -.12);
    tiara.rotation.z = -.08;
  }
  if (character.silhouette === 'crest') add(new THREE.ConeGeometry(.12, .55, 5), trimMaterial, 0, 1.68, -.04);
  if (character.silhouette === 'glow') add(new THREE.TorusGeometry(.24, .035, 6, 14), emblemMaterial, 0, 1.37, -.1).rotation.x = Math.PI / 2;
  if (character.silhouette === 'armor') {
    for (const side of [-1, 1]) add(new THREE.SphereGeometry(.14, 8, 6), trimMaterial, side * .32, 1.17, -.1);
  }

  add(new THREE.BoxGeometry(1.35, .12, .22), bodyMaterial, 0, .98, .88);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(.08, .42, .08), darkMaterial, side * .5, .78, .82);

  const wheels = [];
  const boostFlames = [];
  for (const side of [-1, 1]) {
    const outerFlame = add(
      new THREE.ConeGeometry(.13, .58, 8),
      new THREE.MeshBasicMaterial({ color: 0xff7134 }),
      side * .29, .27, 1.17,
    );
    outerFlame.rotation.x = Math.PI / 2;
    const innerFlame = add(
      new THREE.ConeGeometry(.065, .38, 8),
      new THREE.MeshBasicMaterial({ color: 0xffed78 }),
      side * .29, .27, 1.12,
    );
    innerFlame.rotation.x = Math.PI / 2;
    outerFlame.visible = false;
    innerFlame.visible = false;
    boostFlames.push(outerFlame, innerFlame);
  }
  const tireSpecs = [
    { z: -.64, radius: .225 },
    { z: .66, radius: .275 },
  ];
  for (const side of [-1, 1]) {
    for (const spec of tireSpecs) {
      const tire = add(new THREE.CylinderGeometry(spec.radius, spec.radius, .18, 16), darkMaterial, side * .56, spec.radius, spec.z);
      tire.rotation.z = Math.PI / 2;
      const hub = add(new THREE.CylinderGeometry(spec.radius * .42, spec.radius * .42, .2, 12), trimMaterial, side * .56, spec.radius, spec.z);
      hub.rotation.z = Math.PI / 2;
      wheels.push(tire, hub);
    }
  }
  root.userData.wheels = wheels;
  root.userData.boostFlames = boostFlames;
  return root;
}

export function updateKart(kart, speed, steer, deltaTime) {
  for (const wheel of kart.userData.wheels) wheel.rotation.x += speed * deltaTime * 2;
  kart.rotation.z += (steer * .08 - kart.rotation.z) * Math.min(1, deltaTime * 8);
  for (const flame of kart.userData.boostFlames) flame.visible = kart.userData.boosting;
}
