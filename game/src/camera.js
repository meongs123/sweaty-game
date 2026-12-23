import * as THREE from 'three';
import { forwardVector } from './vehicle.js';

// Camera dimensions use meters: 7 m behind the kart and 2.6 m above ground.
export function updateChaseCamera(camera, vehicle, deltaTime, snap = false) {
  const forward = forwardVector(vehicle.heading);
  const speedRatio = Math.min(1, Math.abs(vehicle.speed) / 42);
  const pullBack = 7 + speedRatio * 1.2;
  const desired = new THREE.Vector3(
    vehicle.position.x - forward.x * pullBack,
    2.6,
    vehicle.position.z - forward.z * pullBack,
  );
  const smoothing = 1 - Math.exp(-5 * deltaTime);
  if (snap) camera.position.copy(desired);
  else camera.position.lerp(desired, smoothing);

  camera.up.set(0, 1, 0);
  camera.lookAt(
    vehicle.position.x + forward.x * 5,
    1.24,
    vehicle.position.z + forward.z * 5,
  );
  const targetFov = 68 + speedRatio * 14 + (vehicle.boost > 0 ? 3 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, deltaTime * 2.8);
  camera.updateProjectionMatrix();
}
