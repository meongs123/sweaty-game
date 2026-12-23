import * as THREE from 'three';
import { addToonOutline } from './kart.js';

const ITEM_TYPES = ['BOOST', 'MISSILE', 'BANANA', 'SHIELD'];

export function createRaceItems(scene, track) {
  const boxes = [];
  const pads = [];
  const questionMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cubeMaterial = new THREE.MeshStandardMaterial({ color: 0x68ff9a, emissive: 0x0cce57, emissiveIntensity: 2.1, transparent: true, opacity: .94, roughness: .18, metalness: .08 });
  const glowMaterial = new THREE.MeshBasicMaterial({ color: 0x43ff9b, transparent: true, opacity: .76, depthWrite: false });
  const haloGeometry = new THREE.TorusGeometry(1.02, .055, 8, 28);
  for (const progress of [.18, .47, .76]) {
    for (const lane of [-4.5, -2.25, 0, 2.25, 4.5]) {
      const group = new THREE.Group();
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.48, 1.48), cubeMaterial);
      const halo = new THREE.Mesh(haloGeometry, glowMaterial);
      halo.rotation.x = Math.PI / 2;
      halo.userData.noOutline = true;
      const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
      const context = canvas.getContext('2d'); context.font = 'bold 100px system-ui'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#fff'; context.fillText('?', 64, 68);
      const question = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
      question.scale.set(.95, .95, 1); question.position.y = .05;
      group.add(cube, halo, question);
      addToonOutline(cube, .07);
      const point = track.point(progress).addScaledVector(track.side(progress), lane);
      group.position.copy(point); group.position.y = 1.1;
      scene.add(group);
      boxes.push({ progress, lane, group, ready: true, respawn: 0, spin: Math.random() * 6 });
    }
  }
  for (const progress of [.29, .58, .88]) {
    const group = new THREE.Group();
    for (let arrow = 0; arrow < 5; arrow++) {
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(1.2, .07, .32), new THREE.MeshStandardMaterial({ color: 0xff813d, emissive: 0xff3c92, emissiveIntensity: 1.7, roughness: .25 }));
      chevron.rotation.y = Math.PI / 4;
      chevron.position.set((arrow - 2) * 1.5, .13, 0);
      group.add(chevron);
    }
    group.position.copy(track.point(progress));
    group.position.y = .04;
    group.rotation.y = Math.atan2(track.tangent(progress).x, track.tangent(progress).z);
    scene.add(group);
    pads.push({ progress, group, cooldown: 0 });
  }
  return { boxes, pads };
}

export function updateRaceItems(items, deltaTime, time) {
  for (const box of items.boxes) {
    if (!box.ready) {
      box.respawn -= deltaTime;
      if (box.respawn <= 0) { box.ready = true; box.group.visible = true; }
    }
    if (box.ready) {
      box.group.rotation.y = time * 1.2 + box.spin;
      box.group.position.y = 1.1 + Math.sin(time * 2 + box.spin) * .18;
    }
  }
  for (const pad of items.pads) pad.cooldown = Math.max(0, pad.cooldown - deltaTime);
}

export function collectItem(items, vehicle, track, position) {
  const nearest = track.nearest(new THREE.Vector3(vehicle.position.x, 0, vehicle.position.z));
  for (const box of items.boxes) {
    if (!box.ready) continue;
    let progressGap = Math.abs(nearest.progress - box.progress);
    progressGap = Math.min(progressGap, 1 - progressGap);
    if (progressGap < .009 && Math.abs(nearest.offset - box.lane) < 1.7) {
      box.ready = false; box.respawn = 5; box.group.visible = false;
      const weights = position >= 6 ? ['BOOST', 'MISSILE', 'MISSILE', 'BANANA', 'SHIELD'] : ['BOOST', 'BOOST', 'MISSILE', 'BANANA', 'SHIELD'];
      return weights[Math.floor(Math.random() * weights.length)];
    }
  }
  return null;
}

export function itemNames() { return ITEM_TYPES; }
