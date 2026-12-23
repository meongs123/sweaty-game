import * as THREE from 'three';

const OUTLINE_MATERIAL = new THREE.MeshBasicMaterial({
  color: 0x10131a,
  side: THREE.BackSide,
  depthWrite: false,
});
const TREAD_GEOMETRY = new THREE.BoxGeometry(.075, .055, .09);
const FINGER_GEOMETRY = new THREE.CapsuleGeometry(.025, .075, 3, 5);
const EAR_GEOMETRY = new THREE.SphereGeometry(.045, 8, 6);
const HUB_STRIPE_GEOMETRY = new THREE.TorusGeometry(.23, .025, 5, 14);
const TREAD_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: .96 });
const METAL_MATERIAL = new THREE.MeshStandardMaterial({ color: 0xc7d0d2, metalness: .65, roughness: .3 });
const RIVET_GEOMETRY = new THREE.SphereGeometry(.025, 6, 5);
const DIAL_GEOMETRY = new THREE.CylinderGeometry(.055, .055, .025, 12);
const SUSPENSION_GEOMETRY = new THREE.CylinderGeometry(.025, .025, .42, 6);
const HEADLIGHT_GEOMETRY = new THREE.SphereGeometry(.075, 10, 8);
const TOON_VERTEX_SHADER = `
  varying vec3 vNormalView;
  varying vec3 vViewDirection;
  varying vec2 vUvMap;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDirection = normalize(-viewPosition.xyz);
    vUvMap = uv;
    gl_Position = projectionMatrix * viewPosition;
  }
`;
const TOON_FRAGMENT_SHADER = `
  uniform vec3 uBaseColor;
  uniform sampler2D uPaintMap;
  uniform float uUseMap;
  varying vec3 vNormalView;
  varying vec3 vViewDirection;
  varying vec2 vUvMap;
  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vViewDirection);
    vec3 lightDirection = normalize(vec3(-0.35, 0.8, 0.48));
    float diffuse = max(dot(n, lightDirection), 0.0);
    float band = diffuse > 0.72 ? 1.0 : (diffuse > 0.34 ? 0.72 : 0.43);
    vec3 paint = uBaseColor * mix(vec3(1.0), texture2D(uPaintMap, vUvMap).rgb, uUseMap);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.6);
    vec3 reflected = reflect(-lightDirection, n);
    float specular = pow(max(dot(reflected, v), 0.0), 26.0) * 0.34;
    vec3 color = paint * band + vec3(0.22, 0.58, 0.82) * rim * 0.5 + vec3(specular);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createToonMaterial(color, map = null) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(color) },
      uPaintMap: { value: map },
      uUseMap: { value: map ? 1 : 0 },
    },
    vertexShader: TOON_VERTEX_SHADER,
    fragmentShader: TOON_FRAGMENT_SHADER,
  });
}
const BODY_RINGS = [
  { z: -1.36, width: .28, top: .48, bottom: .25 },
  { z: -1.03, width: .43, top: .57, bottom: .19 },
  { z: -.54, width: .61, top: .62, bottom: .16 },
  { z: .2, width: .68, top: .6, bottom: .16 },
  { z: .86, width: .58, top: .54, bottom: .19 },
  { z: 1.36, width: .4, top: .47, bottom: .24 },
];

function createSculptedBodyGeometry() {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let ring = 0; ring < BODY_RINGS.length; ring++) {
    const section = BODY_RINGS[ring];
    const points = [
      [-section.width * .8, section.bottom],
      [-section.width * .76, section.top],
      [section.width * .76, section.top],
      [section.width * .8, section.bottom],
    ];
    points.forEach(([x, y], edge) => {
      positions.push(x, y, section.z);
      uvs.push(edge / 3, ring / (BODY_RINGS.length - 1));
    });
    if (ring < BODY_RINGS.length - 1) {
      const start = ring * 4;
      for (let edge = 0; edge < 4; edge++) {
        const next = (edge + 1) % 4;
        indices.push(start + edge, start + next, start + 4 + edge, start + next, start + 4 + next, start + 4 + edge);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createPaintTexture(character) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = `#${(character.body ?? 0xf34d3d).toString(16).padStart(6, '0')}`;
  context.fillRect(0, 0, 256, 256);
  context.fillStyle = character.id === 'velocity-vex' ? '#ffe45c' : character.id === 'shadow-lynx' ? '#a663e6' : '#f3eee8';
  context.fillRect(20, 0, 22, 256);
  context.globalAlpha = .28;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 14, 256, 5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createCarbonTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = '#171923'; context.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) {
    context.fillStyle = (x + y) % 16 ? '#242835' : '#303442';
    context.fillRect(x, y, 4, 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function createSuitTexture(character) {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = `#${(character.suit ?? 0x27d7c5).toString(16).padStart(6, '0')}`;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = '#ffffff55'; context.lineWidth = 3;
  context.beginPath(); context.moveTo(12, 14); context.lineTo(30, 114); context.moveTo(116, 14); context.lineTo(98, 114); context.stroke();
  context.fillStyle = '#10151d'; context.fillRect(0, 104, 128, 9);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function addToonOutline(root, thickness = .035) {
  const sourceMeshes = [];
  root.traverse(object => {
    if (object.isMesh && !object.userData.noOutline) sourceMeshes.push(object);
  });
  for (const source of sourceMeshes) {
    source.castShadow = true;
    const outline = new THREE.Mesh(source.geometry, OUTLINE_MATERIAL);
    outline.position.copy(source.position);
    outline.quaternion.copy(source.quaternion);
    outline.scale.copy(source.scale).multiplyScalar(1 + thickness);
    outline.renderOrder = source.renderOrder - 1;
    outline.userData.isToonOutline = true;
    source.parent.add(outline);
  }
}

// Meter scale audit: chassis 2.2 m long × 1.4 m wide; rear tires Ø0.55 m,
// front tires Ø0.45 m; chibi helmet diameter about 0.62 m.
export function createKart(character = {}) {
  const root = new THREE.Group();
  const bodyMaterial = new THREE.MeshToonMaterial({ color: 0xffffff, map: createPaintTexture(character) });
  const darkMaterial = character.id === 'night-knight'
    ? new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: .85 })
    : new THREE.MeshStandardMaterial({ color: 0x1c2636, roughness: .8 });
  const suitMaterial = createToonMaterial(0xffffff, createSuitTexture(character));
  const helmetMaterial = new THREE.MeshPhysicalMaterial({
    color: character.helmet ?? 0xffd948,
    metalness: .12,
    roughness: .2,
    clearcoat: 1,
    clearcoatRoughness: .12,
  });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: character.skin ?? 0xf2b889, roughness: .72 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xfff2d1 });
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x172536, transparent: true, opacity: .24, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .04;
  shadow.scale.set(.86, 1.3, 1);
  shadow.renderOrder = 1;
  shadow.userData.noOutline = true;
  root.add(shadow);
  root.userData.blobShadow = shadow;
  const steeringArms = [];
  const eyePupils = [];

  function add(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }

  function limb(start, end, radius, material) {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = new THREE.Vector3().subVectors(to, from);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(.05, direction.length() - radius * 2), 5, 8), material);
    mesh.position.copy(from).add(to).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    root.add(mesh);
    return mesh;
  }

  add(createSculptedBodyGeometry(), bodyMaterial, 0, 0, 0);
  const roundedNose = add(new THREE.SphereGeometry(1, 20, 14), bodyMaterial, 0, .39, -1.06);
  roundedNose.scale.set(.45, .23, .5);
  const accentMaterial = new THREE.MeshStandardMaterial({ color: character.suit ?? 0xf1d36c, metalness: .3, roughness: .32 });
  const carbonMaterial = new THREE.MeshStandardMaterial({ map: createCarbonTexture(), color: 0xffffff, roughness: .58, metalness: .18 });
  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0xc6d0d3, metalness: .72, roughness: .28 });
  add(new THREE.BoxGeometry(1.12, .12, 1.88), carbonMaterial, 0, .2, .02); // chassis floor
  add(new THREE.BoxGeometry(1.18, .1, .28), darkMaterial, 0, .16, -1.32); // front splitter
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(.42, .08, .2), accentMaterial, side * .42, .14, -1.31);

  const tube = (points, radius = .045, material = frameMaterial) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    return add(new THREE.TubeGeometry(curve, Math.max(8, points.length * 5), radius, 8, false), material, 0, 0, 0);
  };
  for (const side of [-1, 1]) {
    tube([[side * .58, .24, -1.24], [side * .68, .34, -.72], [side * .66, .34, .65], [side * .58, .27, 1.2]], .055);
    tube([[side * .7, .24, -.74], [side * .78, .34, -.32], [side * .78, .34, .62], [side * .67, .24, .95]], .06, accentMaterial);
    tube([[side * .6, .28, -.82], [side * .38, .5, -.9], [side * .16, .24, -.98]], .035);
    tube([[side * .57, .3, .74], [side * .35, .52, .86], [side * .1, .28, .98]], .04);
  }
  tube([[-.6, .27, -1.26], [-.42, .12, -1.42], [0, .1, -1.48], [.42, .12, -1.42], [.6, .27, -1.26]], .07, darkMaterial);
  tube([[-.58, .26, 1.14], [-.3, .2, 1.28], [.3, .2, 1.28], [.58, .26, 1.14]], .055);
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 128; plateCanvas.height = 48;
  const plateContext = plateCanvas.getContext('2d');
  plateContext.fillStyle = '#10151d'; plateContext.fillRect(0, 0, 128, 48);
  plateContext.fillStyle = '#f7e9c7'; plateContext.font = 'bold 34px system-ui'; plateContext.textAlign = 'center'; plateContext.textBaseline = 'middle';
  const kartNumber = character.number ?? ({ 'captain-comet': 1, 'night-knight': 2, 'velocity-vex': 3, 'amazon-astra': 4, 'tide-king': 5, 'emerald-beacon': 6, 'steel-titan': 7, 'shadow-lynx': 8 }[character.id] || 1);
  plateContext.fillText(String(kartNumber).padStart(2, '0'), 64, 25);
  const plateTexture = new THREE.CanvasTexture(plateCanvas);
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  const numberPlate = add(new THREE.PlaneGeometry(.34, .13), new THREE.MeshBasicMaterial({ map: plateTexture }), 0, .47, -1.09);
  numberPlate.userData.noOutline = true;

  for (const side of [-1, 1]) {
    const sidePod = add(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshPhysicalMaterial({ map: createCarbonTexture(), color: character.body, roughness: .34, metalness: .35, clearcoat: .7 }), side * .53, .34, -.06);
    sidePod.scale.set(.16, .2, .76);
    const exhaust = add(new THREE.CylinderGeometry(.09, .09, .34, 12), darkMaterial, side * .37, .32, 1.16);
    exhaust.rotation.x = Math.PI / 2;
    const exhaustTip = add(new THREE.CylinderGeometry(.14, .11, .2, 14), new THREE.MeshStandardMaterial({ color: 0xe8b94e, metalness: .72, roughness: .24, emissive: 0x492604 }), side * .37, .32, 1.36);
    exhaustTip.rotation.x = Math.PI / 2;
    const exhaustLip = add(new THREE.TorusGeometry(.115, .025, 7, 14), new THREE.MeshStandardMaterial({ color: 0xffdf83, metalness: .8, roughness: .2 }), side * .37, .32, 1.46);
    const suspension = new THREE.Mesh(SUSPENSION_GEOMETRY, METAL_MATERIAL);
    suspension.position.set(side * .52, .32, .12);
    suspension.rotation.x = Math.PI / 2.8;
    root.add(suspension);
    const tailLamp = add(new THREE.BoxGeometry(.2, .08, .055), new THREE.MeshStandardMaterial({ color: 0xff473e, emissive: 0xd81721, emissiveIntensity: 1.2 }), side * .38, .48, 1.34);
    tailLamp.userData.noOutline = true;
    const frontLamp = add(HEADLIGHT_GEOMETRY, new THREE.MeshStandardMaterial({ color: 0xfff0a2, emissive: 0xffcf58, emissiveIntensity: 1.1 }), side * .42, .43, -1.14);
    frontLamp.scale.set(1.2, .7, .55);
  }
  const engine = add(new THREE.SphereGeometry(1, 16, 12), bodyMaterial, 0, .55, 1.03);
  engine.scale.set(.4, .28, .4);
  engine.userData.noOutline = true;
  add(new THREE.BoxGeometry(.68, .38, .14), bodyMaterial, 0, .72, .43);
  const fuelTank = add(new THREE.SphereGeometry(1, 14, 10), accentMaterial, 0, .39, -.43);
  fuelTank.scale.set(.22, .16, .32);
  const fuelCap = add(new THREE.CylinderGeometry(.075, .075, .035, 12), METAL_MATERIAL, 0, .56, -.43);
  fuelCap.rotation.x = Math.PI / 2;
  const engineSideMaterial = new THREE.MeshStandardMaterial({ color: 0x68777d, metalness: .64, roughness: .34 });
  for (const side of [-1, 1]) {
    const engineCase = add(new THREE.CylinderGeometry(.16, .2, .34, 12), engineSideMaterial, side * .42, .49, .97);
    engineCase.rotation.z = Math.PI / 2;
    for (let fin = 0; fin < 4; fin++) {
      add(new THREE.BoxGeometry(.035, .25, .3), METAL_MATERIAL, side * (.48 + fin * .025), .49, .97);
    }
  }
  for (let fin = 0; fin < 5; fin++) {
    add(new THREE.BoxGeometry(.52, .035, .035), darkMaterial, 0, .38 + fin * .045, .87);
  }
  const diffuser = add(new THREE.BoxGeometry(.72, .11, .25), darkMaterial, 0, .18, .93);
  for (let fin = 0; fin < 4; fin++) add(new THREE.BoxGeometry(.035, .12, .25), METAL_MATERIAL, (fin - 1.5) * .16, .16, .94);
  const rollHoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.42, .64, .52), new THREE.Vector3(-.42, 1.22, .52),
    new THREE.Vector3(-.2, 1.42, .52), new THREE.Vector3(.2, 1.42, .52),
    new THREE.Vector3(.42, 1.22, .52), new THREE.Vector3(.42, .64, .52),
  ]);
  add(new THREE.TubeGeometry(rollHoopCurve, 20, .045, 8, false), METAL_MATERIAL, 0, 0, 0);

  add(new THREE.BoxGeometry(.72, .48, .58), darkMaterial, 0, .53, .28);
  const coloredSeatShell = add(new THREE.SphereGeometry(1, 18, 12), bodyMaterial, 0, .68, .43);
  coloredSeatShell.scale.set(.49, .43, .17);
  const seatBack = add(new THREE.SphereGeometry(1, 16, 12), darkMaterial, 0, .77, .42);
  seatBack.scale.set(.37, .39, .13);
  add(new THREE.BoxGeometry(.58, .1, .16), accentMaterial, 0, 1.04, .47); // bucket headrest
  for (const side of [-1, 1]) {
    const harness = add(new THREE.BoxGeometry(.055, .46, .035), accentMaterial, side * .12, .83, .31);
    harness.rotation.z = side * -.24;
  }
  const driverStartIndex = root.children.length;
  const torso = add(new THREE.CapsuleGeometry(.19, .46, 5, 10), suitMaterial, 0, .82, -.12);
  torso.rotation.x = -.12;
  add(new THREE.CylinderGeometry(.075, .09, .14, 10), faceMaterial, 0, 1.12, -.1);
  add(new THREE.BoxGeometry(.38, .075, .25), darkMaterial, 0, .61, -.12);
  add(new THREE.BoxGeometry(.13, .11, .035), new THREE.MeshStandardMaterial({ color: 0xf4cf62, metalness: .4 }), 0, .61, -.27);
  add(new THREE.BoxGeometry(.045, .35, .025), trimMaterial, 0, .82, -.305);
  for (const side of [-1, 1]) {
    const shoulder = add(new THREE.SphereGeometry(.16, 12, 8), trimMaterial, side * .24, 1.02, -.08);
    shoulder.scale.set(1, .8, 1.1);
    limb([side * .25, 1.0, -.08], [side * .4, .78, -.26], .09, suitMaterial);
    const forearm = limb([side * .4, .78, -.26], [side * .39, .66, -.52], .085, suitMaterial);
    steeringArms.push({ mesh: forearm, base: forearm.quaternion.clone() });
    const glove = add(new THREE.SphereGeometry(.1, 10, 8), darkMaterial, side * .39, .66, -.52);
    glove.scale.set(1, .75, 1.2);
    for (let finger = 0; finger < 3; finger++) {
      const digit = new THREE.Mesh(FINGER_GEOMETRY, darkMaterial);
      digit.position.set(side * (.34 + finger * .035), .64 - finger * .012, -.59);
      digit.rotation.z = side * -.35;
      root.add(digit);
    }
    limb([side * .14, .62, .02], [side * .17, .43, -.2], .11, suitMaterial);
    limb([side * .17, .43, -.2], [side * .2, .38, -.55], .095, suitMaterial);
    const boot = add(new THREE.BoxGeometry(.22, .16, .32), darkMaterial, side * .2, .35, -.62);
    boot.rotation.x = -.15;
  }

  const steeringWheel = add(new THREE.TorusGeometry(.22, .035, 8, 18), darkMaterial, 0, .66, -.55);
  steeringWheel.rotation.x = .16;
  add(new THREE.SphereGeometry(.17, 16, 12), faceMaterial, 0, 1.28, -.1);
  const headTop = add(new THREE.SphereGeometry(.31, 24, 18), helmetMaterial, 0, 1.42, -.08);
  headTop.scale.set(1, .9, 1.04);
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x17212b, roughness: .35 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfff7eb, roughness: .4 });
  for (const side of [-1, 1]) {
    const eye = add(new THREE.SphereGeometry(.045, 10, 8), eyeWhite, side * .065, 1.305, -.24);
    eye.scale.set(1.15, .62, .5);
    const pupil = add(new THREE.SphereGeometry(.022, 8, 6), eyeMaterial, side * .065, 1.305, -.262);
    eyePupils.push({ mesh: pupil, baseX: side * .065 });
    const brow = add(new THREE.CapsuleGeometry(.018, .08, 3, 5), new THREE.MeshStandardMaterial({ color: character.hair ?? 0x33241e }), side * .065, 1.36, -.23);
    brow.rotation.z = side * -.14;
    add(new THREE.SphereGeometry(.035, 8, 6), faceMaterial, side * .15, 1.28, -.19);
    const ear = add(EAR_GEOMETRY, faceMaterial, side * .19, 1.29, -.07);
    ear.scale.set(.65, 1.2, .75);
  }
  add(new THREE.SphereGeometry(.12, 12, 8), faceMaterial, 0, 1.205, -.095).scale.set(.9, .62, .8);
  add(new THREE.ConeGeometry(.025, .08, 5), faceMaterial, 0, 1.25, -.27).rotation.x = -Math.PI / 2;
  const mouth = add(new THREE.BoxGeometry(.07, .012, .012), eyeMaterial, 0, 1.205, -.245);
  mouth.rotation.z = -.04;
  const visorMaterial = new THREE.MeshStandardMaterial({
    color: character.id === 'tide-king' ? 0x062b3a : 0x10151f,
    metalness: .28,
    roughness: .2,
    transparent: true,
    opacity: .78,
    depthWrite: false,
  });
  const visor = add(new THREE.SphereGeometry(.29, 20, 12, 0, Math.PI, .58, .58), visorMaterial, 0, 1.42, -.07);
  visor.scale.set(1.05, .92, 1.08);
  visor.rotation.y = Math.PI;
  const visorBand = add(new THREE.BoxGeometry(.52, .16, .045), visorMaterial, 0, 1.32, -.315);
  visorBand.rotation.z = -.03;
  const visorReflection = add(new THREE.BoxGeometry(.18, .025, .018), new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: .85 }), -.14, 1.36, -.345);
  visorReflection.rotation.z = -.25;
  const chinGuard = add(new THREE.BoxGeometry(.34, .1, .11), helmetMaterial, 0, 1.19, -.22);
  chinGuard.rotation.x = -.12;
  const glintColor = character.id === 'tide-king' ? 0x61efff : character.id === 'shadow-lynx' ? 0xd595ff : 0xa8dfff;
  add(new THREE.BoxGeometry(.28, .018, .018), new THREE.MeshBasicMaterial({ color: glintColor }), -.02, 1.46, -.31).rotation.z = -.08;
  const helmetStripeMaterial = new THREE.MeshStandardMaterial({ color: character.id === 'tide-king' ? 0xf4eed8 : character.suit ?? 0xf7f0e5, metalness: .18, roughness: .35 });
  for (const side of [-1, 1]) {
    const earPod = add(new THREE.CylinderGeometry(.07, .07, .08, 12), helmetStripeMaterial, side * .31, 1.4, -.07);
    earPod.rotation.z = Math.PI / 2;
  }
  if (['captain-comet', 'tide-king', 'emerald-beacon'].includes(character.id)) {
    for (const side of [-1, 1]) {
      const stripe = add(new THREE.BoxGeometry(.09, .025, .4), helmetStripeMaterial, side * .12, 1.68, -.06);
      stripe.rotation.x = -.15;
    }
  }
  if (character.id === 'captain-comet') {
    const star = add(new THREE.ConeGeometry(.09, .15, 5), new THREE.MeshStandardMaterial({ color: 0xffe264 }), 0, 1.69, -.28);
    star.rotation.z = Math.PI;
  } else if (character.id === 'velocity-vex') {
    for (const side of [-1, 1]) {
      const wing = add(new THREE.ConeGeometry(.09, .32, 4), new THREE.MeshStandardMaterial({ color: 0xf24534 }), side * .27, 1.44, -.05);
      wing.rotation.z = side * -.85;
    }
    add(new THREE.ConeGeometry(.075, .24, 4), new THREE.MeshStandardMaterial({ color: 0xe43a2f }), 0, 1.62, -.28).rotation.z = .4;
  } else if (character.id === 'steel-titan') {
    for (const side of [-1, 1]) {
      const plate = add(new THREE.BoxGeometry(.12, .27, .06), new THREE.MeshStandardMaterial({ color: 0xd84243, metalness: .28 }), side * .22, 1.4, -.24);
      plate.rotation.z = side * -.3;
      for (let rivet = 0; rivet < 4; rivet++) add(RIVET_GEOMETRY, METAL_MATERIAL, side * (.22 + (rivet % 2) * .05), 1.31 + Math.floor(rivet / 2) * .12, -.29);
    }
  } else if (character.id === 'night-knight') {
    const silver = new THREE.MeshStandardMaterial({ color: 0xd8e0e3, metalness: .35, roughness: .3 });
    for (const side of [-1, 1]) {
      const brow = add(new THREE.BoxGeometry(.3, .045, .04), silver, side * .12, 1.47, -.31);
      brow.rotation.z = side * -.3;
    }
  }
  const hairMaterial = new THREE.MeshStandardMaterial({ color: character.hair ?? 0x33241e, roughness: .8 });
  if (character.female) {
    for (const side of [-1, 1]) {
      const lock = add(new THREE.CapsuleGeometry(.055, .28, 4, 7), hairMaterial, side * .17, 1.22, -.02);
      lock.rotation.z = side * -.15;
    }
    const hairBack = add(new THREE.CapsuleGeometry(.11, .22, 4, 7), hairMaterial, 0, 1.23, .13);
    hairBack.rotation.x = Math.PI / 2;
    if (character.id === 'amazon-astra') {
      for (let flame = 0; flame < 7; flame++) {
        const angle = flame / 7 * Math.PI * 1.5 + Math.PI * .75;
        const lock = add(new THREE.ConeGeometry(.075, .34 + flame % 3 * .05, 5), hairMaterial, Math.cos(angle) * .23, 1.59, Math.sin(angle) * .22);
        lock.rotation.z = -Math.cos(angle) * .7;
        lock.rotation.x = Math.sin(angle) * .5;
      }
    }
  } else if (character.silhouette === 'stream') {
    for (const side of [-1, 1]) {
      const stripe = add(new THREE.ConeGeometry(.045, .34, 5), trimMaterial, side * .11, 1.36, .09);
      stripe.rotation.x = -Math.PI / 2;
    }
  }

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
    root.userData.cape = cape;
    const innerShape = new THREE.Shape();
    innerShape.moveTo(-.14, .82); innerShape.lineTo(.14, .82); innerShape.lineTo(.47, .24); innerShape.lineTo(-.47, .24); innerShape.closePath();
    const innerColor = character.id === 'night-knight' ? 0xffffff : character.suit ?? 0xffe5d5;
    const innerCape = new THREE.Mesh(new THREE.ShapeGeometry(innerShape), new THREE.MeshStandardMaterial({ color: innerColor, side: THREE.DoubleSide }));
    innerCape.position.set(0, .015, .435); root.add(innerCape);
    root.userData.innerCape = innerCape;
  }
  if (character.silhouette === 'ears') {
    for (const side of [-1, 1]) {
      const ear = add(new THREE.ConeGeometry(.12, .4, 5), helmetMaterial, side * .14, 1.63, -.08);
      ear.rotation.z = side * -.22;
    }
  }
  if (character.id === 'shadow-lynx') {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, .68, .45), new THREE.Vector3(.12, .72, .72),
      new THREE.Vector3(.28, .94, .88), new THREE.Vector3(.22, 1.08, .98),
    ]);
    add(new THREE.TubeGeometry(tailCurve, 12, .055, 8, false), helmetMaterial, 0, 0, 0);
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
  if (character.emblem === 'trident') {
    const tridentMaterial = new THREE.MeshStandardMaterial({ color: 0xf1d271, metalness: .55, roughness: .3 });
    const shaft = add(new THREE.CylinderGeometry(.025, .025, .7, 8), tridentMaterial, .67, .72, -.35);
    shaft.rotation.z = -.08;
    for (const side of [-1, 0, 1]) {
      const prong = add(new THREE.ConeGeometry(.045, .22, 5), tridentMaterial, .67 + side * .1, 1.15 - Math.abs(side) * .04, -.35);
      prong.rotation.z = Math.PI;
    }
  }
  if (character.female) {
    for (const side of [-1, 1]) {
      const bracelet = add(new THREE.TorusGeometry(.1, .025, 6, 12), trimMaterial, side * .4, .74, -.39);
      bracelet.rotation.y = Math.PI / 2;
    }
  }

  const driverGroup = new THREE.Group();
  const driverParts = root.children.slice(driverStartIndex);
  for (const part of driverParts) driverGroup.add(part);
  driverGroup.scale.setScalar(1.2);
  driverGroup.position.y = -.12;
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .27, 10), METAL_MATERIAL);
  steeringColumn.position.set(0, .64, -.43);
  steeringColumn.rotation.x = -.5;
  driverGroup.add(steeringColumn);
  for (let pedal = 0; pedal < 2; pedal++) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(.16, .045, .12), pedal ? accentMaterial : METAL_MATERIAL);
    face.position.set(pedal ? .19 : -.19, .16, -.76);
    face.rotation.x = -.22;
    driverGroup.add(face);
  }
  root.add(driverGroup);
  root.userData.driverGroup = driverGroup;

  const wingMaterial = character.id === 'night-knight' ? new THREE.MeshStandardMaterial({ color: 0x171b24, metalness: .3 }) : bodyMaterial;
  add(new THREE.BoxGeometry(1.35, .12, .22), wingMaterial, 0, .98, .88);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(.08, .42, .08), darkMaterial, side * .5, .78, .82);
  for (const side of [-1, 1]) {
    const endplate = add(new THREE.BoxGeometry(.11, .38, .2), wingMaterial, side * .68, 1.04, .88);
    endplate.rotation.z = side * -.12;
    add(new THREE.SphereGeometry(.065, 8, 6), helmetMaterial, side * .68, 1.05, .77);
  }
  const dashboard = add(new THREE.BoxGeometry(.52, .12, .18), darkMaterial, 0, .63, -.4);
  dashboard.rotation.x = -.2;
  for (let dial = 0; dial < 3; dial++) {
    const gauge = add(DIAL_GEOMETRY, new THREE.MeshStandardMaterial({ color: [0x61d8ec, 0xe9c75c, 0xeb6c5e][dial] }), (dial - 1) * .15, .705, -.43);
    gauge.rotation.x = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    const light = add(HEADLIGHT_GEOMETRY, new THREE.MeshStandardMaterial({ color: 0xfff0a2, emissive: 0xffcc56, emissiveIntensity: .5 }), side * .42, .43, -.92);
    light.scale.set(1.1, .7, .45);
  }
  if (character.id === 'night-knight' || character.id === 'shadow-lynx' || character.id === 'captain-comet') {
    for (const side of [-1, 1]) {
      const fin = add(new THREE.ConeGeometry(.24, .72, 4), character.id === 'shadow-lynx' ? helmetMaterial : wingMaterial, side * .56, 1.04, .87);
      fin.rotation.z = side * -.8;
      fin.rotation.x = Math.PI / 2;
    }
  }
  if (character.id === 'amazon-astra') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xf3cb58, metalness: .35 });
    for (const side of [-1, 1]) {
      const wing = add(new THREE.ConeGeometry(.25, .72, 5), gold, side * .72, .53, .2);
      wing.rotation.z = side * -.65;
      wing.rotation.x = -Math.PI / 2;
    }
    add(new THREE.BoxGeometry(.72, .12, .14), gold, 0, .52, .1);
  }

  const wheels = [];
  const boostFlames = [];
  for (const side of [-1, 1]) {
    const outerFlame = add(
      new THREE.ConeGeometry(.13, .58, 8),
      new THREE.MeshBasicMaterial({ color: 0xff7134 }),
      side * .37, .32, 1.62,
    );
    outerFlame.rotation.x = Math.PI / 2;
    const innerFlame = add(
      new THREE.ConeGeometry(.065, .38, 8),
      new THREE.MeshBasicMaterial({ color: 0xffed78 }),
      side * .37, .32, 1.58,
    );
    innerFlame.rotation.x = Math.PI / 2;
    outerFlame.visible = false;
    innerFlame.visible = false;
    outerFlame.userData.noOutline = true;
    innerFlame.userData.noOutline = true;
    boostFlames.push(outerFlame, innerFlame);
  }
  const tireSpecs = [
    { z: -.88, radius: character.id === 'velocity-vex' ? .205 : .225, width: .17 },
    { z: .91, radius: character.id === 'steel-titan' ? .4 : .37, width: .31 },
  ];
  const rearAxle = add(new THREE.CylinderGeometry(.075, .075, 1.34, 12), frameMaterial, 0, .325, .91);
  rearAxle.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const bearing = add(new THREE.CylinderGeometry(.13, .13, .12, 12), METAL_MATERIAL, side * .48, .325, .91);
    bearing.rotation.z = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    for (const spec of tireSpecs) {
      const tire = add(new THREE.CylinderGeometry(spec.radius, spec.radius, spec.width, 18), darkMaterial, side * .59, spec.radius, spec.z);
      tire.rotation.z = Math.PI / 2;
      const fender = add(new THREE.TorusGeometry(spec.radius * 1.12, .055, 7, 20, Math.PI), bodyMaterial, side * .59, spec.radius, spec.z);
      fender.rotation.y = Math.PI / 2;
      const hubMaterial = character.id === 'tide-king' ? new THREE.MeshStandardMaterial({ color: 0xf0cf69, metalness: .5 }) : trimMaterial;
      const hub = add(new THREE.CylinderGeometry(spec.radius * .42, spec.radius * .42, spec.width + .02, 14), hubMaterial, side * .59, spec.radius, spec.z);
      hub.rotation.z = Math.PI / 2;
      const disc = add(new THREE.CylinderGeometry(spec.radius * .62, spec.radius * .62, .045, 14), METAL_MATERIAL, side * .43, spec.radius, spec.z);
      disc.rotation.z = Math.PI / 2;
      const caliper = add(new THREE.BoxGeometry(.09, spec.radius * .48, .12), accentMaterial, side * .45, spec.radius * .55, spec.z - spec.radius * .3);
      caliper.userData.noOutline = true;
      const rimFaceX = side * (.59 + spec.width * .55);
      for (let spoke = 0; spoke < 6; spoke++) {
        const angle = spoke * Math.PI / 3;
        const bar = add(new THREE.BoxGeometry(.035, spec.radius * .72, .045), METAL_MATERIAL, rimFaceX, spec.radius * Math.cos(angle) * .42, spec.z + spec.radius * Math.sin(angle) * .42);
        bar.rotation.x = angle;
        bar.userData.noOutline = true;
      }
      const stripeColor = character.id === 'night-knight' || character.id === 'steel-titan' ? 0xe74449
        : character.id === 'captain-comet' ? 0xf6f3ec
          : character.id === 'velocity-vex' ? 0xffd64c
            : character.id === 'shadow-lynx' ? 0xa967ed : character.body;
      const sidewall = new THREE.Mesh(new THREE.TorusGeometry(spec.radius * .78, .018, 5, 14), new THREE.MeshStandardMaterial({ color: stripeColor }));
      sidewall.position.set(side * (.59 + spec.width * .58), spec.radius, spec.z); sidewall.rotation.y = Math.PI / 2; root.add(sidewall);
      const letteringCanvas = document.createElement('canvas');
      letteringCanvas.width = 128; letteringCanvas.height = 32;
      const letteringContext = letteringCanvas.getContext('2d');
      letteringContext.fillStyle = '#f4eee0';
      letteringContext.font = 'bold 22px system-ui';
      letteringContext.textAlign = 'center';
      letteringContext.textBaseline = 'middle';
      letteringContext.fillText('BOOM', 64, 16);
      const letteringTexture = new THREE.CanvasTexture(letteringCanvas);
      letteringTexture.colorSpace = THREE.SRGBColorSpace;
      const lettering = new THREE.Mesh(new THREE.PlaneGeometry(.3, .075), new THREE.MeshBasicMaterial({ map: letteringTexture, transparent: true, side: THREE.DoubleSide }));
      lettering.position.set(side * (.59 + spec.width * .57), spec.radius * .73, spec.z);
      lettering.rotation.y = side * Math.PI / 2;
      lettering.userData.noOutline = true;
      root.add(lettering);
      const hubMark = add(new THREE.SphereGeometry(.055, 8, 6), new THREE.MeshStandardMaterial({ color: stripeColor, emissive: character.id === 'emerald-beacon' ? 0x1c7542 : 0x000000 }), side * (.62 + spec.width * .65), spec.radius, spec.z);
      wheels.push(tire, hub);
      for (let tread = 0; tread < 10; tread++) {
        const angle = tread / 10 * Math.PI * 2;
        const block = new THREE.Mesh(TREAD_GEOMETRY, TREAD_MATERIAL);
        block.position.set(side * .56, spec.radius * Math.cos(angle), spec.z + spec.radius * Math.sin(angle));
        block.rotation.x = angle;
        root.add(block);
      }
      if (character.id === 'amazon-astra') {
        for (let spoke = 0; spoke < 6; spoke++) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(.025, spec.radius * .72, .035), METAL_MATERIAL);
          mesh.position.set(side * .68, spec.radius, spec.z);
          mesh.rotation.x = spoke * Math.PI / 6;
          root.add(mesh);
          wheels.push(mesh);
        }
      } else if (character.id === 'night-knight' || character.id === 'steel-titan') {
        const stripe = new THREE.Mesh(HUB_STRIPE_GEOMETRY, character.id === 'night-knight' ? new THREE.MeshStandardMaterial({ color: 0xd5464a }) : METAL_MATERIAL);
        stripe.position.set(side * .68, spec.radius, spec.z);
        stripe.rotation.y = Math.PI / 2;
        root.add(stripe); wheels.push(stripe);
      } else if (character.id === 'emerald-beacon') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(spec.radius * .3, .025, 6, 12), new THREE.MeshBasicMaterial({ color: 0x55ff9b }));
        ring.position.set(side * .68, spec.radius, spec.z); ring.rotation.y = Math.PI / 2; root.add(ring); wheels.push(ring);
      }
      wheels.push(disc, sidewall, hubMark);
    }
  }
  root.userData.wheels = wheels;
  root.userData.boostFlames = boostFlames;
  root.userData.steeringArms = steeringArms;
  root.userData.eyePupils = eyePupils;
  root.userData.driverHead = headTop;
  root.userData.driverTorso = torso;
  root.userData.animTime = 0;
  addToonOutline(root);
  return root;
}

export function updateKart(kart, speed, steer, deltaTime) {
  kart.userData.animTime += deltaTime;
  for (const wheel of kart.userData.wheels) wheel.rotation.x += speed * deltaTime * 2;
  kart.rotation.z += (steer * .08 - kart.rotation.z) * Math.min(1, deltaTime * 8);
  for (const flame of kart.userData.boostFlames) flame.visible = kart.userData.boosting;
  const bob = Math.sin(kart.userData.animTime * 7) * .012;
  if (kart.userData.driverTorso) {
    kart.userData.driverTorso.position.y = .82 + bob;
    kart.userData.driverTorso.rotation.z = -steer * .08;
  }
  if (kart.userData.driverHead) {
    kart.userData.driverHead.position.y = 1.42 + bob * .7;
    kart.userData.driverHead.rotation.z = -steer * .1;
  }
  for (const eye of kart.userData.eyePupils) eye.mesh.position.x = eye.baseX + steer * .018;
  for (const arm of kart.userData.steeringArms) {
    const steeringRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), steer * .12);
    arm.mesh.quaternion.copy(arm.base).multiply(steeringRotation);
  }
  const shadow = kart.userData.blobShadow;
  if (shadow) {
    const speedFactor = Math.min(1, Math.abs(speed) / 42);
    shadow.scale.set(.72 + speedFactor * .12, 1.08 + speedFactor * .26, 1);
    shadow.material.opacity = .24 - speedFactor * .08;
  }
  const boostSquash = kart.userData.boosting ? .96 : 1;
  kart.scale.y += (boostSquash - kart.scale.y) * Math.min(1, deltaTime * 8);
  if (kart.userData.cape) {
    const wave = Math.sin(performance.now() * .004 + speed * .05) * Math.min(.16, Math.abs(speed) * .004);
    kart.userData.cape.rotation.z = wave;
    if (kart.userData.innerCape) kart.userData.innerCape.rotation.z = wave;
  }
}
