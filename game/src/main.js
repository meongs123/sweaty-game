import * as THREE from 'three';
import { updateChaseCamera } from './camera.js';
import { createKart, updateKart } from './kart.js';
import { createTrack, MAPS } from './track.js';
import { animateEnvironment, createAmbientParticles, createEnvironment } from './environment.js';
import { createBarriers } from './barriers.js';
import { createRaceItems, updateRaceItems, collectItem } from './items.js';
import { CHARACTERS, characterById } from './characters.js';
import {
  createVehicle,
  forwardVector,
  inputFromKeys,
  screenRightVector,
  resolveBarrierImpact,
  resolveKartCollision,
  stepVehicle,
} from './vehicle.js';

const query = new URLSearchParams(location.search);
const testDirection = query.get('test');
const selfTest = query.has('selftest');
const demo = query.has('demo');
const shot = Number(query.get('shot') || 0);
const characterPreview = query.has('chars');
let selectedMap = Math.max(1, Math.min(4, Number(query.get('map') || 1)));
let titleActive = !query.has('map') && !characterPreview && !demo && !shot && !selfTest && !testDirection;
let characterSelectActive = (query.has('map') || characterPreview) && !query.has('character') && !demo && !shot && !selfTest && !testDirection;
let selectedCharacter = characterById(query.get('character'));
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.querySelector('#world').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const nightCity = selectedMap === 3;
const fogColor = nightCity ? 0x536c84 : selectedMap === 2 ? 0x9b778d : selectedMap === 4 ? 0x78bbd5 : 0x8dbdde;
scene.fog = new THREE.Fog(fogColor, nightCity ? 185 : 140, Math.min(MAPS[selectedMap].fog, nightCity ? 560 : 470));
scene.add(new THREE.HemisphereLight(nightCity ? 0x9ebbd5 : selectedMap === 2 ? 0xc2bdd1 : 0xd8eeff, nightCity ? 0x374456 : 0x534a54, nightCity ? 1.8 : selectedMap === 2 ? 1.7 : 2.35));
const sunlight = new THREE.DirectionalLight(nightCity ? 0xa9c6ec : selectedMap === 2 ? 0xf09b91 : 0xffcfaa, nightCity ? 1.05 : 3.1);
sunlight.position.set(-80, nightCity ? 100 : selectedMap === 2 ? 42 : 88, -90);
sunlight.castShadow = !nightCity;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -80;
sunlight.shadow.camera.right = 80;
sunlight.shadow.camera.top = 80;
sunlight.shadow.camera.bottom = -80;
sunlight.shadow.bias = -.00025;
sunlight.shadow.radius = 4;
scene.add(sunlight);
const rimLight = new THREE.DirectionalLight(0x62dfff, 2.1);
rimLight.position.set(55, 26, 45);
scene.add(rimLight);
const magentaFill = new THREE.PointLight(0xff4ebf, 75, 95, 2);
magentaFill.position.set(-38, 18, -22);
scene.add(magentaFill);
if (nightCity) {
  const cityFill = new THREE.PointLight(0x68dfff, 95, 150, 1.7);
  cityFill.position.set(42, 32, 10);
  scene.add(cityFill);
}

const track = createTrack(scene, selectedMap);
const environment = createEnvironment(scene, track, selectedMap);
createBarriers(scene, track);
const raceItems = createRaceItems(scene, track);
const vehicle = createVehicle(selectedCharacter.stats);
const initialPoint = track.point(0);
const initialTangent = track.tangent(0);
vehicle.position.x = initialPoint.x;
vehicle.position.z = initialPoint.z;
vehicle.heading = Math.atan2(initialTangent.x, initialTangent.z);

const kart = createKart(selectedCharacter);
scene.add(kart);
const botCharacters = CHARACTERS.filter(character => character.id !== selectedCharacter.id);
const botColors = botCharacters.map(character => character.body);
const bots = botCharacters.map((character, index) => {
  const name = character.name;
  const botVehicle = createVehicle(character.stats);
  const progress = (1 - (index + 1) * .002) % 1;
  const lane = index % 2 ? 2.2 : -2.2;
  const point = track.point(progress).addScaledVector(track.side(progress), lane);
  const tangent = track.tangent(progress);
  botVehicle.position.x = point.x;
  botVehicle.position.z = point.z;
  botVehicle.heading = Math.atan2(tangent.x, tangent.z);
  const botKart = createKart(character);
  scene.add(botKart);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeLabel(name), transparent: true, depthTest: false }));
  label.scale.set(1.2, .3, 1);
  botKart.add(label);
  label.position.set(0, 1.9, 0);
  return { name, skill: .88 + (index % 4) * .045, lane, vehicle: botVehicle, kart: botKart, progress, lap: 1 };
});
function makeLabel(text) {
  const canvas = document.createElement('canvas'); canvas.width = 192; canvas.height = 48;
  const context = canvas.getContext('2d');
  context.font = 'bold 32px system-ui'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.lineWidth = 5; context.strokeStyle = '#142235'; context.strokeText(text, 96, 25);
  context.fillStyle = '#fff'; context.fillText(text, 96, 25);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .1, 1100);
environment.ambientParticles = createAmbientParticles(camera, selectedMap);
const windStreaks = createWindStreaks(camera);
const impactParticles = [];
const audioContext = typeof AudioContext === 'undefined' ? null : new AudioContext();
let playerItem = null;
const bananas = [];
const missiles = [];
let shieldMesh = null;
let slipstreamCharge = 0;
let eventBannerTimer = 0;
const keys = new Set();
let frozen = Boolean(shot);
let countdown = demo ? 0 : 3;
let raceStarted = !titleActive && !characterSelectActive;
let raceFinished = false;
let raceTime = 0;
let lastProgress = 0;
let playerLap = 1;
let position = 8;
let testElapsed = 0;
let testStart = { x: vehicle.position.x, z: vehicle.position.z };
let testStartHeading = vehicle.heading;
const titleScreen = document.querySelector('#titleScreen');
if (!titleActive) titleScreen.style.display = 'none';
const characterScreen = document.querySelector('#characterScreen');
if (characterSelectActive) characterScreen.style.display = 'block';
function startMap(mapId) {
  const destination = new URL(location.href);
  destination.search = `?map=${mapId}`;
  location.assign(destination.href);
}
for (const [mapId, map] of Object.entries(MAPS)) {
  const card = document.createElement('button');
  card.className = `mapCard${Number(mapId) === selectedMap ? ' selected' : ''}`;
  card.innerHTML = `<canvas width="440" height="180"></canvas><strong>${mapId}. ${map.name}</strong>3 laps · ${map.difficulty}`;
  const canvas = card.querySelector('canvas'); const context = canvas.getContext('2d');
  const points = map.waypoints;
  context.strokeStyle = mapId === '4' ? '#51e0d0' : mapId === '2' ? '#8f979a' : mapId === '3' ? '#ffd45c' : '#56d6d0'; context.lineWidth = 12; context.beginPath();
  points.forEach(([x, z], index) => { const px = 220 + x * .75, py = 90 + z * .42; if (!index) context.moveTo(px, py); else context.lineTo(px, py); });
  context.closePath(); context.stroke();
  card.addEventListener('mouseenter', () => {
    selectedMap = Number(mapId);
    document.querySelectorAll('.mapCard').forEach((entry, index) => entry.classList.toggle('selected', index + 1 === selectedMap));
  });
  card.addEventListener('focus', () => {
    selectedMap = Number(mapId);
    document.querySelectorAll('.mapCard').forEach((entry, index) => entry.classList.toggle('selected', index + 1 === selectedMap));
  });
  card.addEventListener('click', () => startMap(Number(mapId)));
  document.querySelector('#mapCards').appendChild(card);
}
for (const [index, character] of CHARACTERS.entries()) {
  const card = document.createElement('button');
  card.className = `characterCard${character.id === selectedCharacter.id ? ' selected' : ''}`;
  const stats = character.stats;
  const portraitName = character.id.split('-').at(-1);
  card.innerHTML = `<img class="characterPortrait" src="assets/${portraitName}.jpg" alt="Full-body portrait of ${character.name}"><strong>${index + 1}. ${character.name}</strong><div class="stats">Speed ${Math.round(stats.speed * 100)}% · Accel ${Math.round(stats.accel * 100)}%<br>Handling ${Math.round(stats.handling * 100)}% · Boost ${Math.round(stats.boost * 100)}%</div>`;
  card.addEventListener('mouseenter', () => { selectedCharacter = character; document.querySelectorAll('.characterCard').forEach((entry, i) => entry.classList.toggle('selected', i === index)); });
  card.addEventListener('focus', () => { selectedCharacter = character; document.querySelectorAll('.characterCard').forEach((entry, i) => entry.classList.toggle('selected', i === index)); });
  card.addEventListener('click', () => startCharacter(character));
  document.querySelector('#characterCards').appendChild(card);
}
function startCharacter(character) {
  location.assign(`${location.pathname}?map=${selectedMap}&character=${character.id}`);
}
updateChaseCamera(camera, vehicle, 1 / 60, true);
let initialCameraRight = cameraRightFromWorldMatrix(camera);

if (testDirection === 'right' || testDirection === 'left') {
  const direction = testDirection === 'right' ? 1 : -1;
  keys.add('KeyW');
  keys.add(direction > 0 ? 'KeyD' : 'KeyA');
  initialCameraRight = cameraRightFromWorldMatrix(camera);
}

function createWindStreaks(activeCamera) {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0xe9f8ff, transparent: true, opacity: .72 });
  const streaks = [];
  for (let index = 0; index < 32; index++) {
    const length = .5 + (index % 4) * .28;
    const streak = new THREE.Mesh(new THREE.BoxGeometry(.018, .018, length), material);
    streak.position.set((index % 8 - 3.5) * 1.15, (Math.floor(index / 8) - 1.5) * .65, -4 - (index % 5) * 2.1);
    group.add(streak);
    streaks.push(streak);
  }
  group.visible = false;
  activeCamera.add(group);
  return { group, streaks };
}

function updateWindStreaks(wind, speed, deltaTime) {
  wind.group.visible = Math.abs(speed) > 24;
  if (!wind.group.visible) return;
  for (const streak of wind.streaks) {
    streak.position.z += deltaTime * Math.abs(speed) * 1.4;
    if (streak.position.z > -2) streak.position.z -= 12;
  }
}

function cameraRightFromWorldMatrix(activeCamera) {
  activeCamera.updateMatrixWorld(true);
  const elements = activeCamera.matrixWorld.elements;
  return { x: elements[0], y: elements[1], z: elements[2] };
}

function showSteeringResult() {
  const displacementX = vehicle.position.x - testStart.x;
  const displacementZ = vehicle.position.z - testStart.z;
  const lateralDisplacement = displacementX * initialCameraRight.x + displacementZ * initialCameraRight.z;
  const headingChange = vehicle.heading - testStartHeading;
  const headingLabel = `Heading change ${headingChange.toFixed(3)} rad`;
  const lateralLabel = `Screen-right displacement ${lateralDisplacement.toFixed(2)} m`;
  document.querySelector('#readout').textContent = `${testDirection.toUpperCase()} TEST · ${headingLabel} · ${lateralLabel}`;
  frozen = true;
}

function runSelfTest() {
  const runDirection = direction => {
    const testVehicle = createVehicle();
    const testCamera = new THREE.PerspectiveCamera(60, 1, .1, 100);
    updateChaseCamera(testCamera, testVehicle, 1 / 60, true);
    testCamera.updateMatrixWorld(true);
    const elements = testCamera.matrixWorld.elements;
    for (let step = 0; step < 120; step++) {
      stepVehicle(testVehicle, { throttle: 1, brake: 0, steer: direction }, 1 / 60);
    }
    const forward = forwardVector(testVehicle.heading);
    return testVehicle.speed * (forward.x * elements[0] + forward.z * elements[2]);
  };
  const accelerationVehicle = createVehicle();
  let secondsTo100 = Infinity;
  for (let step = 1; step <= 360; step++) {
    stepVehicle(accelerationVehicle, { throttle: 1, brake: 0, steer: 0 }, 1 / 60);
    if (accelerationVehicle.speed >= 100 / 3.6 && secondsTo100 === Infinity) secondsTo100 = step / 60;
  }
  const rightProjection = runDirection(1);
  const leftProjection = runDirection(-1);
  const topSpeedOver40 = accelerationVehicle.speed > 40;
  const zeroTo100AtMost3_5 = secondsTo100 <= 3.5;
  const result = {
    rightTurnsRight: rightProjection > 0,
    leftTurnsLeft: leftProjection < 0,
    topSpeedOver40,
    zeroTo100AtMost3_5,
    secondsTo100: Number(secondsTo100.toFixed(2)),
  };
  const headOnVehicle = createVehicle();
  headOnVehicle.speed = 20;
  const side = track.side(0);
  headOnVehicle.position.x = track.point(0).x + side.x * (track.roadHalfWidth + .2);
  headOnVehicle.position.z = track.point(0).z + side.z * (track.roadHalfWidth + .2);
  const headOn = resolveBarrierImpact(headOnVehicle, track, { progress: 0, offset: track.roadHalfWidth + .2 });
  const glancingVehicle = createVehicle();
  glancingVehicle.speed = 20;
  glancingVehicle.heading = Math.atan2(track.tangent(0).x, track.tangent(0).z);
  const glancing = resolveBarrierImpact(glancingVehicle, track, { progress: 0, offset: track.roadHalfWidth + .2 });
  const kartA = createVehicle();
  const kartB = createVehicle();
  kartA.position.x = -0.4;
  kartB.position.x = 0.4;
  const kartCollision = resolveKartCollision(kartA, kartB);
  result.headOnSpeedLoss = headOnVehicle.speed < 7;
  result.glancingLessLoss = glancingVehicle.speed > headOnVehicle.speed;
  result.kartCollisionSeparation = kartCollision && kartB.position.x - kartA.position.x >= 1.39;
  document.title = JSON.stringify(result);
  console.assert(result.headOnSpeedLoss, 'Head-on barrier impact must cut speed by 70%');
  console.assert(result.glancingLessLoss, 'Glancing impact must lose less speed than head-on');
  console.assert(result.kartCollisionSeparation, 'Kart collision must separate overlapping karts');
  console.assert(result.rightTurnsRight, 'D / Right must project onto camera-right');
  console.assert(result.leftTurnsLeft, 'A / Left must project onto camera-left');
  console.assert(result.topSpeedOver40, 'Kart must reach more than 40 m/s');
  console.assert(result.zeroTo100AtMost3_5, '0–100 km/h should take at most 3.5 seconds');
  console.log('vehicle performance self-test', result);
}

function playImpactSound(headOn) {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = headOn ? 'sawtooth' : 'triangle';
  oscillator.frequency.setValueAtTime(headOn ? 92 : 150, audioContext.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(38, audioContext.currentTime + .12);
  gain.gain.setValueAtTime(headOn ? .16 : .06, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .14);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + .15);
}

function playGameTone(frequency, duration = .16) {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'triangle'; oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.12, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
}

function feed(message) {
  document.querySelector('#hudTop').textContent = message;
  const banner = document.querySelector('#hudCount');
  banner.classList.remove('countdownNotice');
  banner.classList.add('eventNotice');
  banner.textContent = message;
  banner.style.opacity = '1';
  eventBannerTimer = .9;
}

function useItem(owner, item, isPlayer = false) {
  if (!item) return;
  if (item === 'BOOST') {
    owner.boost = Math.max(owner.boost, 2.2); playGameTone(520); feed(`${isPlayer ? 'YOU' : 'RIVAL'} BOOST!`);
  } else if (item === 'SHIELD') {
    owner.shield = 1;
    if (isPlayer) {
      if (shieldMesh) scene.remove(shieldMesh);
      shieldMesh = new THREE.Group();
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.38, 24, 16), new THREE.MeshBasicMaterial({ color: 0x43dcff, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide }));
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.42, 20, 14), new THREE.MeshBasicMaterial({ color: 0x7af2ff, transparent: true, opacity: .58, wireframe: true, depthWrite: false }));
      shieldMesh.add(bubble, shell, new THREE.PointLight(0x38dfff, 5, 5));
      kart.add(shieldMesh); playGameTone(720); feed('SHIELD ACTIVE');
    }
  } else if (item === 'BANANA') {
    const forward = forwardVector(owner.heading);
    const position = new THREE.Vector3(owner.position.x - forward.x * 2.4, .55, owner.position.z - forward.z * 2.4);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.58, -.08, 0), new THREE.Vector3(-.34, .22, 0),
      new THREE.Vector3(.06, .32, 0), new THREE.Vector3(.42, .12, 0),
      new THREE.Vector3(.57, -.2, 0),
    ]);
    const mesh = new THREE.Group();
    const peel = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, .19, 10, false), new THREE.MeshStandardMaterial({ color: 0xffdf28, emissive: 0xa75e05, emissiveIntensity: .35, roughness: .42 }));
    mesh.add(peel);
    mesh.add(new THREE.PointLight(0xffd51c, 5, 4));
    mesh.position.copy(position);
    scene.add(mesh); bananas.push({ mesh, position, owner });
    playGameTone(260); feed(`${isPlayer ? 'YOU' : 'RIVAL'} DROPPED BANANA`);
  } else if (item === 'MISSILE') {
    const candidates = bots.filter(bot => bot.vehicle !== owner && bot.progress > track.nearest(new THREE.Vector3(owner.position.x, 0, owner.position.z)).progress);
    const target = candidates.sort((a, b) => a.progress - b.progress)[0];
    if (target) {
      const missile = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.CapsuleGeometry(.18, .75, 5, 10), new THREE.MeshStandardMaterial({ color: 0xff634c, emissive: 0xe82d1b, emissiveIntensity: 1.25, metalness: .35, roughness: .24 }));
      shell.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(.2, .42, 10), new THREE.MeshBasicMaterial({ color: 0xffeb9c }));
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = -.55;
      const trail = new THREE.Mesh(new THREE.ConeGeometry(.2, 1.15, 9), new THREE.MeshBasicMaterial({ color: 0xffa231, transparent: true, opacity: .8 }));
      trail.rotation.x = Math.PI / 2;
      trail.position.z = .82;
      missile.add(shell, nose, trail, new THREE.PointLight(0xff582e, 8, 6));
      missile.position.set(owner.position.x, 1.05, owner.position.z);
      scene.add(missile);
      missiles.push({ target, time: 1.1, owner, mesh: missile });
    }
    playGameTone(390); feed(target ? 'MISSILE INCOMING!' : 'MISSILE FIRED');
  }
}

function spinTarget(target, message) {
  if (target.shield) {
    target.shield = 0;
    if (target === vehicle && shieldMesh) { kart.remove(shieldMesh); shieldMesh = null; }
    playGameTone(760); feed('SHIELD BLOCKED HIT'); return;
  }
  target.yawSpin += 8; target.speed *= .45; target.controlLoss = .65; playGameTone(110); feed(message);
}

function spawnImpactParticles(position, color) {
  const material = new THREE.MeshBasicMaterial({ color });
  for (let index = 0; index < 10; index++) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(.08, 5, 4), material);
    particle.position.set(position.x, .4 + Math.random() * .7, position.z);
    particle.userData.velocity = new THREE.Vector3((Math.random() - .5) * 7, Math.random() * 4, (Math.random() - .5) * 7);
    particle.userData.life = .35 + Math.random() * .25;
    scene.add(particle);
    impactParticles.push(particle);
  }
}
function update(deltaTime) {
  if (eventBannerTimer > 0) {
    eventBannerTimer -= deltaTime;
    if (eventBannerTimer <= 0 && raceStarted) {
      document.querySelector('#hudCount').textContent = '';
      document.querySelector('#hudCount').style.opacity = '0';
    }
  }
  updateRaceItems(raceItems, deltaTime, raceTime);
  raceTime += raceStarted ? deltaTime : 0;
  if (!titleActive && !characterSelectActive && !raceStarted && !raceFinished) {
    countdown -= deltaTime;
    const countdownBanner = document.querySelector('#hudCount');
    countdownBanner.classList.remove('eventNotice');
    countdownBanner.classList.add('countdownNotice');
    countdownBanner.style.opacity = '1';
    countdownBanner.textContent = countdown > 0 ? String(Math.ceil(countdown)) : 'GO!';
    if (countdown <= -.65) {
      raceStarted = true;
      document.querySelector('#hudCount').textContent = '';
      document.querySelector('#hudCount').classList.remove('countdownNotice');
      document.querySelector('#readout').style.display = 'none';
    }
  }
  let input = inputFromKeys(keys);
  if (demo && raceStarted) {
    const target = track.point((track.nearest(new THREE.Vector3(vehicle.position.x, 0, vehicle.position.z)).progress + .025) % 1);
    const desired = Math.atan2(target.x - vehicle.position.x, target.z - vehicle.position.z);
    let difference = desired - vehicle.heading;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    input = { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, -difference * 2.2)), drift: Math.abs(difference) > .4 };
  }
  if (!raceStarted || raceFinished || shot) input = { throttle: 0, brake: 0, steer: 0, drift: false };
  const oldProgress = track.nearest(new THREE.Vector3(vehicle.position.x, 0, vehicle.position.z)).progress;
  stepVehicle(vehicle, input, deltaTime);
  const nearest = track.nearest(new THREE.Vector3(vehicle.position.x, 0, vehicle.position.z));
  if (raceStarted && !shot) {
    const pickup = collectItem(raceItems, vehicle, track, position);
    if (pickup) { playerItem = pickup; document.querySelector('#hudItem').innerHTML = `ITEM<br>${pickup}`; playGameTone(880); feed(`ITEM GET: ${pickup}`); }
    for (const pad of raceItems.pads) {
      let gap = Math.abs(nearest.progress - pad.progress); gap = Math.min(gap, 1 - gap);
      if (!pad.cooldown && gap < .009 && Math.abs(nearest.offset) < 6) { vehicle.boost = 2.2; pad.cooldown = 2; playGameTone(610); feed('BOOST PAD!'); }
    }
  }
  if (raceStarted && oldProgress > .82 && nearest.progress < .18 && vehicle.speed > 0) {
    playerLap++;
    if (playerLap > 3) {
      playerLap = 3;
      raceFinished = true;
      document.querySelector('#hudTop').textContent = `FINISH · ${position}TH · ${raceTime.toFixed(1)}s · PRESS R`;
    }
  }
  if (Math.abs(nearest.offset) > track.roadHalfWidth * .86) vehicle.speed *= 1 - deltaTime * .45;
  if (Math.abs(nearest.offset) > track.roadHalfWidth && vehicle.barrierCooldown <= 0) {
    const impact = resolveBarrierImpact(vehicle, track, nearest);
    spawnImpactParticles(vehicle.position, impact.headOn ? 0xffc04a : 0xffe7a0);
    if (impact.headOn) playImpactSound(true);
  }
  for (const bot of bots) {
    const botNearest = track.nearest(new THREE.Vector3(bot.vehicle.position.x, 0, bot.vehicle.position.z));
    bot.progress = botNearest.progress;
    const target = track.point((bot.progress + .018) % 1).addScaledVector(track.side(bot.progress), bot.lane);
    const desired = Math.atan2(target.x - bot.vehicle.position.x, target.z - bot.vehicle.position.z);
    let difference = desired - bot.vehicle.heading;
    while (difference > Math.PI) difference -= Math.PI * 2;
    while (difference < -Math.PI) difference += Math.PI * 2;
    const bend = Math.abs(track.tangent((bot.progress + .01) % 1).x - track.tangent(bot.progress).x);
    const botInput = raceStarted && !raceFinished && !shot
      ? { throttle: 1, brake: bend > .16 ? 1 : 0, steer: Math.max(-1, Math.min(1, -difference * 2)), drift: false }
      : { throttle: 0, brake: 0, steer: 0, drift: false };
    bot.vehicle.speed += (30 * bot.skill - bot.vehicle.speed) * deltaTime * .12;
    const botPickup = raceStarted && !shot ? collectItem(raceItems, bot.vehicle, track, position) : null;
    if (botPickup) { bot.item = botPickup; feed(`${bot.name} GOT ${botPickup}`); }
    bot.itemTimer = Math.max(0, (bot.itemTimer || 0) - deltaTime);
    if (raceStarted && !shot && !bot.item && Math.random() < deltaTime * .18) bot.item = ['BOOST', 'MISSILE', 'BANANA', 'SHIELD'][Math.floor(Math.random() * 4)];
    if (raceStarted && !shot && bot.item && bot.itemTimer <= 0) { useItem(bot.vehicle, bot.item); bot.item = null; bot.itemTimer = 5; }
    stepVehicle(bot.vehicle, botInput, deltaTime);
    bot.kart.position.set(bot.vehicle.position.x, 0, bot.vehicle.position.z);
    bot.kart.rotation.y = Math.PI + bot.vehicle.heading;
    updateKart(bot.kart, bot.vehicle.speed, botInput.steer, deltaTime);
    if (Math.abs(botNearest.offset) > track.roadHalfWidth) {
      const side = track.side(bot.progress);
      bot.vehicle.position.x -= side.x * Math.sign(botNearest.offset) * .2;
      bot.vehicle.position.z -= side.z * Math.sign(botNearest.offset) * .2;
      bot.vehicle.speed *= .98;
    }
    if (raceStarted && bot.progress < .04 && botNearest.progress > .8) bot.lap++;
    const playerDistance = Math.hypot(bot.vehicle.position.x - vehicle.position.x, bot.vehicle.position.z - vehicle.position.z);
    if (playerDistance < 1.4) resolveKartCollision(vehicle, bot.vehicle);
  }
  for (let first = 0; first < bots.length; first++) for (let second = first + 1; second < bots.length; second++) {
    const a = bots[first].vehicle, b = bots[second].vehicle;
    if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < 1.4) resolveKartCollision(a, b);
  }
  for (let index = bananas.length - 1; index >= 0; index--) {
    const banana = bananas[index];
    const hitPlayer = banana.owner !== vehicle && Math.hypot(vehicle.position.x - banana.position.x, vehicle.position.z - banana.position.z) < 1.35;
    const hitBot = bots.find(bot => bot.vehicle !== banana.owner && Math.hypot(bot.vehicle.position.x - banana.position.x, bot.vehicle.position.z - banana.position.z) < 1.35);
    if (hitPlayer) { spinTarget(vehicle, 'BANANA HIT!'); scene.remove(banana.mesh); bananas.splice(index, 1); }
    else if (hitBot) { spinTarget(hitBot.vehicle, `${hitBot.name} HIT BANANA`); scene.remove(banana.mesh); bananas.splice(index, 1); }
  }
  for (let index = missiles.length - 1; index >= 0; index--) {
    const missile = missiles[index];
    missile.time -= deltaTime;
    const targetPosition = missile.target.vehicle.position;
    const launchPosition = missile.owner.position;
    const travel = THREE.MathUtils.clamp(1 - missile.time / 1.1, 0, 1);
    missile.mesh.position.set(
      THREE.MathUtils.lerp(launchPosition.x, targetPosition.x, travel),
      1.05 + Math.sin(travel * Math.PI) * 1.7,
      THREE.MathUtils.lerp(launchPosition.z, targetPosition.z, travel),
    );
    missile.mesh.lookAt(targetPosition.x, 1, targetPosition.z);
    if (missile.time <= 0) {
      spinTarget(missile.target.vehicle, 'MISSILE HIT!');
      scene.remove(missile.mesh);
      missiles.splice(index, 1);
    }
  }
  const closeRivalBehind = bots.some(bot => {
    const gap = Math.hypot(bot.vehicle.position.x - vehicle.position.x, bot.vehicle.position.z - vehicle.position.z);
    const ahead = (bot.progress - nearest.progress + 1) % 1;
    return gap < 8 && ahead > .94;
  });
  if (closeRivalBehind && raceStarted) { slipstreamCharge += deltaTime; if (slipstreamCharge > 1.5) { vehicle.boost = Math.max(vehicle.boost, .7); slipstreamCharge = 0; feed('SLIPSTREAM!'); } }
  kart.position.set(vehicle.position.x, 0, vehicle.position.z);
  kart.rotation.y = Math.PI + vehicle.heading;
  kart.userData.boosting = vehicle.boost > 0;
  updateKart(kart, vehicle.speed, input.steer, deltaTime);
  updateChaseCamera(camera, vehicle, deltaTime, true);
  if (vehicle.screenShake > 0) {
    camera.position.x += (Math.random() - .5) * vehicle.screenShake * .35;
    camera.position.y += (Math.random() - .5) * vehicle.screenShake * .2;
  }
  for (let index = impactParticles.length - 1; index >= 0; index--) {
    const particle = impactParticles[index];
    particle.userData.life -= deltaTime;
    particle.position.addScaledVector(particle.userData.velocity, deltaTime);
    particle.userData.velocity.y -= 12 * deltaTime;
    if (particle.userData.life <= 0) {
      scene.remove(particle);
      impactParticles.splice(index, 1);
    }
  }
  updateWindStreaks(windStreaks, vehicle.speed, deltaTime);
  const standings = [{ progress: (playerLap - 1) + nearest.progress, player: true }, ...bots.map(bot => ({ progress: (bot.lap - 1) + bot.progress }))].sort((a, b) => b.progress - a.progress);
  position = standings.findIndex(entry => entry.player) + 1;
  updateHud(nearest.progress);
  if (!testDirection && !selfTest) document.querySelector('#readout').textContent = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h · DRIFT ${Math.round(vehicle.driftCharge * 100)}%`;
}

function updateHud(playerProgress) {
  const ordinal = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH'][position - 1] || '8TH';
  const minutes = String(Math.floor(raceTime / 60)).padStart(2, '0');
  const seconds = String(Math.floor(raceTime % 60)).padStart(2, '0');
  document.querySelector('#hudRace').innerHTML = `LAP ${playerLap} / 3 · ${minutes}:${seconds}`;
  if (!testDirection && !selfTest) document.querySelector('#readout').textContent = `${Math.round(Math.abs(vehicle.speed) * 3.6)} km/h · DRIFT ${Math.round(vehicle.driftCharge * 100)}%`;
  document.querySelector('#hudPosition').textContent = ordinal;
  const canvas = document.querySelector('#hudMap'), context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height); context.strokeStyle = '#fff'; context.lineWidth = 9;
  context.beginPath();
  track.spline.getPoints(150).forEach((point, index) => { const x = (point.x + 250) / 500 * canvas.width; const y = (point.z + 30) / 250 * canvas.height; if (!index) context.moveTo(x, y); else context.lineTo(x, y); });
  context.closePath(); context.stroke();
  const racers = [{ vehicle, color: '#ffdf48' }, ...bots.map((bot, index) => ({ vehicle: bot.vehicle, color: `#${botColors[index].toString(16).padStart(6, '0')}` }))];
  for (const racer of racers) { const p = track.nearest(new THREE.Vector3(racer.vehicle.position.x, 0, racer.vehicle.position.z)); const point = track.point(p.progress); context.fillStyle = racer.color; context.beginPath(); context.arc((point.x + 250) / 500 * canvas.width, (point.z + 30) / 250 * canvas.height, 7, 0, Math.PI * 2); context.fill(); }
  void playerProgress;
}

if (shot) {
  const stagedProgress = shot === 3 ? .42 : shot === 4 ? .97 : .01;
  const playerPoint = track.point(stagedProgress);
  vehicle.position.x = playerPoint.x;
  vehicle.position.z = playerPoint.z;
  vehicle.heading = Math.atan2(track.tangent(stagedProgress).x, track.tangent(stagedProgress).z);
  vehicle.speed = shot === 2 ? 45 : shot === 3 ? 24 : 0;
  if (shot === 2) vehicle.boost = 2;
  if (shot === 3) { vehicle.drifting = true; vehicle.driftCharge = .8; }
  kart.position.set(vehicle.position.x, 0, vehicle.position.z);
  kart.rotation.y = Math.PI + vehicle.heading;
  kart.userData.boosting = shot === 2;
  if (shot === 3) kart.rotation.z = -.16;
  updateKart(kart, vehicle.speed, shot === 3 ? 1 : 0, 1 / 60);
  if (shot === 3) spawnImpactParticles(vehicle.position, 0x55d9ff);
  for (const [index, bot] of bots.entries()) {
    const progress = (stagedProgress + .012 + index * .003) % 1;
    const lane = index % 2 ? 2.3 : -2.3;
    const point = track.point(progress).addScaledVector(track.side(progress), lane);
    bot.vehicle.position.x = point.x; bot.vehicle.position.z = point.z;
    bot.vehicle.heading = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    bot.kart.position.set(point.x, 0, point.z); bot.kart.rotation.y = Math.PI + bot.vehicle.heading;
  }
  playerLap = shot === 3 ? 2 : shot === 4 ? 3 : 1;
  position = shot === 4 ? 1 : shot === 2 || shot === 3 ? 3 : 8;
  raceTime = shot * 21;
  document.querySelector('#hudTop').textContent = shot === 4 ? 'FINISH · RESULTS' : shot === 3 ? 'NEXT: HAIRPIN · THEN: FINISH' : 'NEXT: HAIRPIN · THEN: START';
  document.querySelector('#hudItem').innerHTML = shot === 2 ? 'ITEM<br>BOOST' : 'ITEM<br>—';
  updateChaseCamera(camera, vehicle, 1 / 60, true);
  document.querySelector('#readout').style.display = 'none';
  updateHud(track.nearest(new THREE.Vector3(vehicle.position.x, 0, vehicle.position.z)).progress);
  if (shot === 4) document.querySelector('#hudTop').textContent = '1ST · YOU WIN · 02:14.8';
}

let frameTime = 0;
function frame() {
  frameTime += 1 / 60;
  animateEnvironment(environment, frameTime);
  if (!frozen) {
    if (testDirection === 'right' || testDirection === 'left') {
      const step = 1 / 60;
      update(step);
      testElapsed += step;
      if (testElapsed >= 2) showSteeringResult();
    } else if (!selfTest) {
      update(1 / 60);
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', event => {
  if (event.code === 'KeyR') { location.reload(); return; }
  if (characterSelectActive && /^Digit[1-8]$/.test(event.code)) {
    const character = CHARACTERS[Number(event.code.slice(-1)) - 1];
    startCharacter(character);
    return;
  }
  if (event.code === 'Space' && playerItem && raceStarted && !shot) {
    useItem(vehicle, playerItem, true);
    playerItem = null;
    document.querySelector('#hudItem').innerHTML = 'ITEM<br>—';
    return;
  }
  if (titleActive && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(event.code)) {
    selectedMap = Number(event.code.slice(-1));
    document.querySelectorAll('.mapCard').forEach((card, index) => card.classList.toggle('selected', index + 1 === selectedMap));
    startMap(selectedMap);
  }
  if (titleActive && event.code === 'Enter') { startMap(selectedMap); return; }
  if (characterSelectActive && event.code === 'Enter') { startCharacter(selectedCharacter); return; }
  keys.add(event.code);
});
document.querySelector('#hudItem').addEventListener('click', () => {
  if (!playerItem || !raceStarted || shot) return;
  useItem(vehicle, playerItem, true);
  playerItem = null;
  document.querySelector('#hudItem').innerHTML = 'ITEM<br>—';
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

if (selfTest) runSelfTest();
requestAnimationFrame(frame);
