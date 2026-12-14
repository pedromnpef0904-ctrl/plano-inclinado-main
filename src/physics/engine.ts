import type {
  ForceBreakdown,
  MotionStatus,
  SimulationParams,
  SimulationState,
} from './types';

const EPS = 1e-9;

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getPulleyShapeFactor(shape: SimulationParams['pulleyShape']): number {
  return shape === 'hoop' ? 1.0 : 0.5;
}

export function getEffectiveKineticMu(params: SimulationParams): number {
  return Math.min(params.muKinetic, params.muStatic);
}

/**
 * Computes potential energy of block 1 and block 2 for a given ramp position s in [0, L].
 * Reference:
 *   U1(s) = m1 * g * (s * sin(theta))   >= 0
 *   U2(s) = m2 * g * (L - s)            >= 0 (height above lowest position at s = L)
 * Notice d(U1 + U2)/ds = m1*g*sin(theta) - m2*g, matching gravitational driving force exactly.
 */
export function computePotentials(
  params: SimulationParams,
  position: number
): { potential1: number; potential2: number } {
  const rad = degToRad(params.angleDeg);
  const s = clamp(position, 0, params.rampLength);
  const potential1 = params.mass1 * params.gravity * s * Math.sin(rad);
  const potential2 = params.pulleyEnabled
    ? params.mass2 * params.gravity * (params.rampLength - s)
    : 0;
  return { potential1, potential2 };
}

export function computeEffectiveMass(params: SimulationParams): {
  pulleyInertia: number;
  pulleyEffectiveMass: number;
  effectiveMass: number;
} {
  if (!params.pulleyEnabled) {
    return {
      pulleyInertia: 0,
      pulleyEffectiveMass: 0,
      effectiveMass: params.mass1,
    };
  }
  const k = getPulleyShapeFactor(params.pulleyShape);
  const pulleyInertia = params.realPulley
    ? k * params.pulleyMass * params.pulleyRadius * params.pulleyRadius
    : 0;
  const pulleyEffectiveMass = params.realPulley ? k * params.pulleyMass : 0;
  const effectiveMass = params.mass1 + params.mass2 + pulleyEffectiveMass;
  return { pulleyInertia, pulleyEffectiveMass, effectiveMass };
}

export function createInitialState(params: SimulationParams): SimulationState {
  const s0 = clamp(params.initialPosition, 0, params.rampLength);
  const v0 = params.initialVelocity;
  const { effectiveMass } = computeEffectiveMass(params);
  const { potential1, potential2 } = computePotentials(params, s0);
  const kineticTotal = 0.5 * effectiveMass * v0 * v0;

  return {
    time: 0,
    position: s0,
    velocity: v0,
    pulleyAngle: 0,
    frictionEnergyLoss: 0,
    impactEnergyLoss: 0,
    externalWork: 0,
    initialMechanicalEnergy: kineticTotal + potential1 + potential2,
    trail: [s0],
  };
}

/**
 * Pure analytical calculation of all Newtonian forces, tensions, accelerations,
 * motion regime, and energies for the current state and parameters.
 */
export function computeForces(
  params: SimulationParams,
  state: SimulationState
): ForceBreakdown {
  const angleRad = degToRad(params.angleDeg);
  const sinT = Math.sin(angleRad);
  const cosT = Math.cos(angleRad);

  const weight1 = params.mass1 * params.gravity;
  const weight1Parallel = weight1 * sinT;
  const weight1Perp = weight1 * cosT;
  const normal = weight1Perp;
  const weight2 = params.pulleyEnabled ? params.mass2 * params.gravity : 0;

  const muK = getEffectiveKineticMu(params);
  const maxStaticFriction = params.muStatic * normal;
  const kineticFrictionMag = muK * normal;
  const pulleyBearingMag =
    params.pulleyEnabled && params.realPulley ? Math.max(0, params.pulleyBearingFriction) : 0;

  const { pulleyInertia, pulleyEffectiveMass, effectiveMass } = computeEffectiveMass(params);

  // Total driving force along +s (up the ramp) before friction
  const drivingForce = params.externalForce + weight2 - weight1Parallel;

  const atBottom = state.position <= EPS;
  const atTop = state.position >= params.rampLength - EPS;

  let acceleration = 0;
  let frictionForce = 0;
  let pulleyFrictionForce = 0;
  let status: MotionStatus = 'static_equilibrium';
  let isStaticFriction = false;

  const v = Math.abs(state.velocity) <= EPS ? 0 : state.velocity;

  if (v !== 0) {
    const dir = v > 0 ? 1 : -1;
    // Check if pinned at a boundary trying to move further into it
    if ((atBottom && dir < 0) || (atTop && dir > 0)) {
      status = atBottom ? 'at_bottom' : 'at_top';
      acceleration = 0;
      frictionForce = 0;
      pulleyFrictionForce = 0;
    } else {
      frictionForce = -dir * kineticFrictionMag;
      pulleyFrictionForce = -dir * pulleyBearingMag;
      const net = drivingForce + frictionForce + pulleyFrictionForce;
      acceleration = net / effectiveMass;
      status = dir > 0 ? 'moving_up' : 'moving_down';
    }
  } else {
    // Currently at rest (v = 0): check boundaries first, then static friction threshold
    const totalMaxStatic = maxStaticFriction + pulleyBearingMag;

    if (atBottom && drivingForce < -EPS) {
      // Pushing into bottom bumper
      status = 'at_bottom';
      acceleration = 0;
      // Static friction absorbs up to its limit, bumper absorbs remainder
      frictionForce = Math.min(maxStaticFriction, -drivingForce);
      pulleyFrictionForce = 0;
      isStaticFriction = true;
    } else if (atTop && drivingForce > EPS) {
      // Pushing into top pulley bumper
      status = 'at_top';
      acceleration = 0;
      frictionForce = -Math.min(maxStaticFriction, drivingForce);
      pulleyFrictionForce = 0;
      isStaticFriction = true;
    } else if (Math.abs(drivingForce) <= totalMaxStatic + EPS) {
      // Static equilibrium!
      status = 'static_equilibrium';
      acceleration = 0;
      isStaticFriction = true;
      // Distribute static resistance between ramp friction and pulley bearing friction
      if (totalMaxStatic > EPS) {
        const ratio = Math.min(1, Math.abs(drivingForce) / totalMaxStatic);
        const signOpp = drivingForce >= 0 ? -1 : 1;
        frictionForce = signOpp * ratio * maxStaticFriction;
        pulleyFrictionForce = signOpp * ratio * pulleyBearingMag;
      } else {
        frictionForce = 0;
        pulleyFrictionForce = 0;
      }
    } else {
      // Breaks static friction — starts moving in sign(drivingForce)
      const dir = drivingForce > 0 ? 1 : -1;
      frictionForce = -dir * kineticFrictionMag;
      pulleyFrictionForce = -dir * pulleyBearingMag;
      const net = drivingForce + frictionForce + pulleyFrictionForce;
      acceleration = net / effectiveMass;
      status = dir > 0 ? 'moving_up' : 'moving_down';
    }
  }

  // Compute exact rope tensions
  let tension1 = 0;
  let tension2 = 0;
  if (params.pulleyEnabled) {
    if (status === 'at_bottom' || status === 'at_top') {
      tension2 = Math.max(0, weight2);
      tension1 = Math.max(0, weight2);
    } else {
      // Block 2 vertical equation: m2*g - T2 = m2*a  =>  T2 = m2*(g - a)
      tension2 = params.mass2 * (params.gravity - acceleration);
      // Block 1 ramp equation: T1 + F_ext - m1*g*sin(theta) + f_a = m1*a
      tension1 =
        params.mass1 * acceleration +
        weight1Parallel -
        frictionForce -
        params.externalForce;

      // Clamp microscopic floating-point negative zero
      if (Math.abs(tension1) < EPS) tension1 = 0;
      if (Math.abs(tension2) < EPS) tension2 = 0;
    }
  }

  const netForce1 = params.mass1 * acceleration;
  const systemNetForce = effectiveMass * acceleration;
  const r = Math.max(0.01, params.pulleyRadius);
  const angularVelocity = params.pulleyEnabled ? v / r : 0;
  const angularAcceleration = params.pulleyEnabled ? acceleration / r : 0;

  // Energies
  const kinetic1 = 0.5 * params.mass1 * v * v;
  const kinetic2 = params.pulleyEnabled ? 0.5 * params.mass2 * v * v : 0;
  const kineticPulley = params.pulleyEnabled
    ? 0.5 * pulleyEffectiveMass * v * v
    : 0;
  const kineticTotal = kinetic1 + kinetic2 + kineticPulley;

  const { potential1, potential2 } = computePotentials(params, state.position);
  const potentialTotal = potential1 + potential2;
  const mechanicalTotal = kineticTotal + potentialTotal;

  const conservationError =
    mechanicalTotal -
    state.initialMechanicalEnergy +
    state.frictionEnergyLoss +
    state.impactEnergyLoss -
    state.externalWork;

  return {
    angleRad,
    weight1,
    weight1Parallel,
    weight1Perp,
    normal,
    weight2,
    maxStaticFriction,
    kineticFrictionMag,
    frictionForce,
    pulleyFrictionForce,
    drivingForce,
    netForce1,
    systemNetForce,
    tension1,
    tension2,
    pulleyInertia,
    pulleyEffectiveMass,
    effectiveMass,
    acceleration,
    angularVelocity,
    angularAcceleration,
    status,
    isStaticFriction,
    kinetic1,
    kinetic2,
    kineticPulley,
    kineticTotal,
    potential1,
    potential2,
    potentialTotal,
    mechanicalTotal,
    conservationError,
  };
}

/**
 * Solves s + v*t + 0.5*a*t^2 = target for the smallest positive root t in (0, maxDt].
 */
function solveSmallestPositiveRoot(
  s: number,
  v: number,
  a: number,
  target: number,
  maxDt: number
): number | null {
  const c = s - target;
  if (Math.abs(a) <= EPS) {
    if (Math.abs(v) <= EPS) return null;
    const t = -c / v;
    return t > EPS && t <= maxDt + EPS ? Math.min(t, maxDt) : null;
  }

  const disc = v * v - 2 * a * c;
  if (disc < -1e-12) return null;
  const sqrtDisc = Math.sqrt(Math.max(0, disc));
  const t1 = (-v - sqrtDisc) / a;
  const t2 = (-v + sqrtDisc) / a;

  let best: number | null = null;
  for (const t of [t1, t2]) {
    if (t > EPS && t <= maxDt + EPS) {
      if (best === null || t < best) {
        best = Math.min(t, maxDt);
      }
    }
  }
  return best;
}

/**
 * Advances the physical simulation by dt seconds using exact piecewise-analytical
 * Newtonian integration with zero-crossing stick-slip detection and exact boundary stops.
 */
export function stepSimulation(
  params: SimulationParams,
  prevState: SimulationState,
  dt: number
): SimulationState {
  if (dt <= 0) return prevState;

  let time = prevState.time;
  let position = prevState.position;
  let velocity = Math.abs(prevState.velocity) <= EPS ? 0 : prevState.velocity;
  let pulleyAngle = prevState.pulleyAngle;
  let frictionEnergyLoss = prevState.frictionEnergyLoss;
  let impactEnergyLoss = prevState.impactEnergyLoss;
  let externalWork = prevState.externalWork;

  const { effectiveMass } = computeEffectiveMass(params);
  const r = Math.max(0.01, params.pulleyRadius);
  let remainingDt = dt;

  // At most 4 sub-events per step (e.g. decelerate -> zero-crossing -> accelerate -> boundary)
  for (let iter = 0; iter < 4 && remainingDt > EPS; iter++) {
    const tempState: SimulationState = {
      ...prevState,
      time,
      position,
      velocity,
      pulleyAngle,
      frictionEnergyLoss,
      impactEnergyLoss,
      externalWork,
    };

    const forces = computeForces(params, tempState);

    // If stationary and zero acceleration, advance clock cleanly
    if (
      Math.abs(velocity) <= EPS &&
      (forces.status === 'static_equilibrium' ||
        forces.status === 'at_bottom' ||
        forces.status === 'at_top' ||
        Math.abs(forces.acceleration) <= EPS)
    ) {
      time += remainingDt;
      velocity = 0;
      remainingDt = 0;
      break;
    }

    const a = forces.acceleration;
    let segDt = remainingDt;
    let hitsZero = false;

    // 1. Check exact zero-crossing of velocity (stick-slip transition)
    if (Math.abs(velocity) > EPS && velocity * a < -EPS) {
      const tStop = -velocity / a;
      if (tStop > EPS && tStop <= segDt + EPS) {
        segDt = Math.min(tStop, remainingDt);
        hitsZero = true;
      }
    }

    // 2. Check exact boundary hit at s = 0 or s = rampLength within segDt
    let hitBoundary: 'bottom' | 'top' | null = null;
    const tBottom =
      position > EPS ? solveSmallestPositiveRoot(position, velocity, a, 0, segDt) : null;
    const tTop =
      position < params.rampLength - EPS
        ? solveSmallestPositiveRoot(position, velocity, a, params.rampLength, segDt)
        : null;

    if (tBottom !== null && (tTop === null || tBottom <= tTop)) {
      segDt = tBottom;
      hitBoundary = 'bottom';
      hitsZero = false;
    } else if (tTop !== null) {
      segDt = tTop;
      hitBoundary = 'top';
      hitsZero = false;
    }

    // 3. Exact analytical displacement over segDt
    const ds = velocity * segDt + 0.5 * a * segDt * segDt;
    const nextPos = hitBoundary === 'bottom'
      ? 0
      : hitBoundary === 'top'
        ? params.rampLength
        : clamp(position + ds, 0, params.rampLength);

    const actualDs = nextPos - position;
    const nextVel = hitsZero ? 0 : velocity + a * segDt;

    // Accumulate exact work & dissipated energy
    const frictionTotalMag =
      Math.abs(forces.frictionForce) + Math.abs(forces.pulleyFrictionForce);
    frictionEnergyLoss += frictionTotalMag * Math.abs(actualDs);
    externalWork += params.externalForce * actualDs;

    position = nextPos;
    time += segDt;
    if (params.pulleyEnabled) {
      pulleyAngle += actualDs / r;
    }
    remainingDt = Math.max(0, remainingDt - segDt);

    if (hitBoundary !== null) {
      // Inelastic stop against end bumper: record exact kinetic energy absorbed
      impactEnergyLoss += 0.5 * effectiveMass * nextVel * nextVel;
      velocity = 0;
    } else {
      velocity = Math.abs(nextVel) <= EPS ? 0 : nextVel;
    }
  }

  // Update visual motion trail (keep up to 42 points, spaced out)
  const prevTrail = prevState.trail;
  const lastTrailPos = prevTrail[prevTrail.length - 1];
  let trail = prevTrail;
  if (lastTrailPos === undefined || Math.abs(position - lastTrailPos) >= params.rampLength * 0.012) {
    trail = [...prevTrail.slice(-41), position];
  }

  return {
    ...prevState,
    time,
    position,
    velocity,
    pulleyAngle,
    frictionEnergyLoss,
    impactEnergyLoss,
    externalWork,
    trail,
  };
}
