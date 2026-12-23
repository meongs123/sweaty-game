export const VEHICLE_CONFIG = {
  acceleration: 10.4,
  reverseAcceleration: 9,
  brakeAcceleration: 25,
  maximumSpeed: 42,
  drag: .004,
  rollingFriction: 1.8,
  steeringRate: 2.25,
  minimumSteeringSpeed: 0.42,
};

export function createVehicle(stats = null) {
  return {
    position: { x: 0, z: 0 },
    heading: 0,
    speed: 0,
    steerInput: 0,
    drifting: false,
    driftCharge: 0,
    boost: 0,
    controlLoss: 0,
    yawSpin: 0,
    screenShake: 0,
    barrierCooldown: 0,
    stats,
  };
}

export function inputFromKeys(keys) {
  return {
    throttle: Number(keys.has('KeyW') || keys.has('ArrowUp')),
    brake: Number(keys.has('KeyS') || keys.has('ArrowDown')),
    steer: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

export function stepVehicle(vehicle, input, deltaTime) {
  const config = VEHICLE_CONFIG;
  vehicle.controlLoss = Math.max(0, vehicle.controlLoss - deltaTime);
  if (vehicle.controlLoss > 0) input = { ...input, steer: 0 };
  vehicle.yawSpin *= Math.exp(-3 * deltaTime);
  vehicle.screenShake = Math.max(0, vehicle.screenShake - deltaTime * 2.5);
  vehicle.barrierCooldown = Math.max(0, vehicle.barrierCooldown - deltaTime);
  vehicle.steerInput += (input.steer - vehicle.steerInput) * Math.min(1, deltaTime * 7);

  if (input.throttle) {
    vehicle.speed += (vehicle.speed < 0 ? config.brakeAcceleration : config.acceleration * (vehicle.stats?.accel || 1)) * deltaTime;
  }
  if (input.brake) {
    const deceleration = (vehicle.speed > 0 ? config.brakeAcceleration : config.reverseAcceleration) * deltaTime;
    if (Math.abs(vehicle.speed) <= deceleration) vehicle.speed = 0;
    else vehicle.speed -= Math.sign(vehicle.speed) * deceleration;
  }
  if (vehicle.boost > 0) vehicle.speed += 16 * deltaTime * Math.sign(vehicle.speed || 1);

  const wasDrifting = vehicle.drifting;
  vehicle.drifting = Boolean(input.drift && Math.abs(input.steer) > .1 && Math.abs(vehicle.speed) > 8);
  if (vehicle.drifting) {
    vehicle.driftCharge = Math.min(1, vehicle.driftCharge + deltaTime * .55);
    vehicle.speed -= Math.sign(vehicle.speed) * 2.2 * deltaTime;
  } else if (wasDrifting && vehicle.driftCharge >= .25) {
    vehicle.boost = Math.max(vehicle.boost, 1.7);
    vehicle.driftCharge = 0;
  }

  vehicle.speed -= Math.sign(vehicle.speed) * vehicle.speed * vehicle.speed * config.drag * deltaTime;
  vehicle.boost = Math.max(0, vehicle.boost - deltaTime);
  if (!input.throttle && !input.brake) {
    vehicle.speed -= Math.sign(vehicle.speed) * config.rollingFriction * deltaTime;
  }
  const speedLimit = config.maximumSpeed * (vehicle.stats?.speed || 1) + (vehicle.boost > 0 ? 6 * (vehicle.stats?.boost || 1) : 0);
  vehicle.speed = Math.max(-12, Math.min(speedLimit, vehicle.speed));

  const steeringAuthority = Math.max(config.minimumSteeringSpeed, Math.abs(vehicle.speed) / config.maximumSpeed) * (vehicle.stats?.handling || 1);
  vehicle.heading -= vehicle.steerInput * config.steeringRate * steeringAuthority * deltaTime * Math.sign(vehicle.speed || 1);
  vehicle.heading += vehicle.yawSpin * deltaTime;

  // Heading zero points along world +Z. Positive input steers toward camera screen-right (-X).
  const forward = forwardVector(vehicle.heading);
  vehicle.position.x += forward.x * vehicle.speed * deltaTime;
  vehicle.position.z += forward.z * vehicle.speed * deltaTime;
  return vehicle;
}

export function resolveBarrierImpact(vehicle, track, nearest) {
  const side = track.side(nearest.progress);
  const outwardSpeed = Math.abs(vehicle.speed * (forwardVector(vehicle.heading).x * side.x + forwardVector(vehicle.heading).z * side.z));
  const headOn = outwardSpeed > Math.abs(vehicle.speed) * .55;
  const impact = Math.abs(vehicle.speed);
  const inward = -Math.sign(nearest.offset || 1);
  vehicle.position.x += side.x * inward * .35;
  vehicle.position.z += side.z * inward * .35;
  vehicle.speed *= headOn ? .3 : .85;
  vehicle.barrierCooldown = .22;
  if (headOn) {
    const forward = forwardVector(vehicle.heading);
    const normalX = -side.x * Math.sign(nearest.offset || 1);
    const normalZ = -side.z * Math.sign(nearest.offset || 1);
    const dot = forward.x * normalX + forward.z * normalZ;
    const reflectedX = forward.x - 2 * dot * normalX;
    const reflectedZ = forward.z - 2 * dot * normalZ;
    vehicle.heading = Math.atan2(reflectedX, reflectedZ);
    vehicle.yawSpin += Math.sign(nearest.offset || 1) * Math.min(5, impact * .08);
    vehicle.controlLoss = .4;
    vehicle.screenShake = 1;
  }
  return { headOn, impact, sparks: true, dust: true };
}

export function resolveKartCollision(a, b) {
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const distance = Math.hypot(dx, dz) || .001;
  const nx = dx / distance;
  const nz = dz / distance;
  const overlap = Math.max(0, 1.4 - distance);
  a.position.x -= nx * overlap * .5;
  a.position.z -= nz * overlap * .5;
  b.position.x += nx * overlap * .5;
  b.position.z += nz * overlap * .5;
  const va = forwardVector(a.heading);
  const vb = forwardVector(b.heading);
  const alongA = a.speed * (va.x * nx + va.z * nz);
  const alongB = b.speed * (vb.x * nx + vb.z * nz);
  const exchange = (alongA - alongB) * .72;
  a.speed -= exchange;
  b.speed += exchange;
  if (Math.abs(alongA - alongB) > 5) {
    a.yawSpin += (nz * va.x - nx * va.z) * .8;
    b.yawSpin -= (nz * vb.x - nx * vb.z) * .8;
  }
  return distance < 1.4;
}

export function resolveObjectCollision(vehicle, object) {
  if (object.kind === 'cone') {
    object.velocity = { x: forwardVector(vehicle.heading).x * vehicle.speed * .45, z: forwardVector(vehicle.heading).z * vehicle.speed * .45 };
    object.tumble = Math.min(8, Math.abs(vehicle.speed) * .25);
    vehicle.speed *= .96;
  } else if (object.kind === 'hay') {
    vehicle.speed *= .72;
    vehicle.yawSpin += (Math.random() - .5) * .35;
  }
  return object.kind;
}

export function forwardVector(heading) {
  return { x: Math.sin(heading), y: 0, z: Math.cos(heading) };
}

export function screenRightVector(heading) {
  const forward = forwardVector(heading);
  // Three.js screen-right is camera local +X, equal to forward × world-up.
  return { x: -forward.z, y: 0, z: forward.x };
}
