import { describe, expect, it } from 'vitest';
import { computeForces, createInitialState, degToRad, stepSimulation } from './engine';
import { DEFAULT_PARAMS } from './presets';
import type { SimulationParams } from './types';

function makeParams(overrides: Partial<SimulationParams>): SimulationParams {
  return { ...DEFAULT_PARAMS, ...overrides };
}

describe('Inclined Plane Physics Engine', () => {
  it('computes exact frictionless acceleration a = -g * sin(theta) without pulley', () => {
    const params = makeParams({
      angleDeg: 30,
      mass1: 5,
      muStatic: 0,
      muKinetic: 0,
      gravity: 9.81,
      pulleyEnabled: false,
      initialPosition: 8,
    });
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    expect(forces.acceleration).toBeCloseTo(-9.81 * Math.sin(degToRad(30)), 8);
    expect(forces.normal).toBeCloseTo(5 * 9.81 * Math.cos(degToRad(30)), 8);
    expect(forces.frictionForce).toBeCloseTo(0, 8);
    expect(forces.status).toBe('moving_down');
  });

  it('maintains static equilibrium when tan(theta) <= mu_s', () => {
    // tan(30°) ≈ 0.57735 < 0.60 => stays in static equilibrium
    const params = makeParams({
      angleDeg: 30,
      mass1: 10,
      muStatic: 0.6,
      muKinetic: 0.4,
      pulleyEnabled: false,
      initialPosition: 5,
    });
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    expect(forces.status).toBe('static_equilibrium');
    expect(forces.acceleration).toBe(0);
    expect(forces.isStaticFriction).toBe(true);
    // Friction exactly balances P1x
    expect(forces.frictionForce).toBeCloseTo(forces.weight1Parallel, 8);

    const next = stepSimulation(params, state, 2.0);
    expect(next.position).toBeCloseTo(5, 8);
    expect(next.velocity).toBe(0);
  });

  it('breaks static friction when tan(theta) > mu_s and accelerates with mu_k', () => {
    const params = makeParams({
      angleDeg: 35,
      mass1: 10,
      muStatic: 0.5, // tan(35°) ≈ 0.7002 > 0.5
      muKinetic: 0.3,
      gravity: 10,
      pulleyEnabled: false,
      initialPosition: 8,
    });
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    const rad = degToRad(35);
    const expectedA = -10 * (Math.sin(rad) - 0.3 * Math.cos(rad));
    expect(forces.status).toBe('moving_down');
    expect(forces.acceleration).toBeCloseTo(expectedA, 8);
  });

  it('handles uphill launch, exact zero-crossing stop, and sticking under static friction', () => {
    // tan(20°) ≈ 0.364 < muStatic 0.5 => after slowing to stop, block must stick!
    const params = makeParams({
      angleDeg: 20,
      rampLength: 20,
      mass1: 2,
      initialPosition: 1,
      initialVelocity: 5,
      muStatic: 0.5,
      muKinetic: 0.2,
      gravity: 10,
      pulleyEnabled: false,
    });
    let state = createInitialState(params);
    const rad = degToRad(20);
    const aDecel = -10 * (Math.sin(rad) + 0.2 * Math.cos(rad));
    const expectedStopTime = -5 / aDecel;
    const expectedStopPos = 1 + (5 * 5) / (2 * Math.abs(aDecel));

    // Step past stopping time in 60Hz steps
    for (let i = 0; i < 180; i++) {
      state = stepSimulation(params, state, 1 / 60);
    }

    expect(state.time).toBeGreaterThan(expectedStopTime);
    expect(state.velocity).toBe(0);
    expect(state.position).toBeCloseTo(expectedStopPos, 5);
    const forces = computeForces(params, state);
    expect(forces.status).toBe('static_equilibrium');
    expect(forces.conservationError).toBeCloseTo(0, 6);
  });

  it('solves Modified Atwood Machine (theta = 0 deg) with ideal pulley exactly', () => {
    const params = makeParams({
      angleDeg: 0,
      mass1: 8,
      mass2: 4,
      muStatic: 0.25,
      muKinetic: 0.2,
      gravity: 10,
      pulleyEnabled: true,
      realPulley: false,
      initialPosition: 1,
    });
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    // a = (m2*g - mu_k*m1*g) / (m1 + m2) = (40 - 16) / 12 = 2.0 m/s²
    expect(forces.acceleration).toBeCloseTo(2.0, 8);
    // T1 = T2 = m2*(g - a) = 4 * 8 = 32 N
    expect(forces.tension1).toBeCloseTo(32.0, 8);
    expect(forces.tension2).toBeCloseTo(32.0, 8);
    expect(forces.status).toBe('moving_up');
  });

  it('solves Real Pulley with rotational inertia (T2 != T1 and (T2 - T1)*R = I*alpha)', () => {
    const params = makeParams({
      angleDeg: 30,
      mass1: 4,
      mass2: 6,
      muStatic: 0.1,
      muKinetic: 0.1,
      gravity: 10,
      pulleyEnabled: true,
      realPulley: true,
      pulleyMass: 4, // solid disk => I/R² = 0.5 * 4 = 2 kg
      pulleyRadius: 0.25,
      pulleyShape: 'disk',
      pulleyBearingFriction: 0,
      initialPosition: 1,
    });
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    const rad = degToRad(30);
    const fDrive = 6 * 10 - 4 * 10 * Math.sin(rad); // 60 - 20 = 40 N
    const fK = 0.1 * 4 * 10 * Math.cos(rad);
    const expectedMeff = 4 + 6 + 0.5 * 4; // 12 kg
    const expectedA = (fDrive - fK) / expectedMeff;

    expect(forces.effectiveMass).toBeCloseTo(expectedMeff, 8);
    expect(forces.acceleration).toBeCloseTo(expectedA, 8);
    expect(forces.tension2).toBeGreaterThan(forces.tension1);
    expect((forces.tension2 - forces.tension1) * params.pulleyRadius).toBeCloseTo(
      forces.pulleyInertia * forces.angularAcceleration,
      8
    );
  });

  it('conserves total energy (mechanical + dissipated + impact = initial) to high precision', () => {
    const params = makeParams({
      angleDeg: 32,
      rampLength: 10,
      mass1: 5,
      mass2: 7,
      muStatic: 0.25,
      muKinetic: 0.18,
      gravity: 9.81,
      pulleyEnabled: true,
      realPulley: true,
      pulleyMass: 3,
      pulleyRadius: 0.2,
      pulleyShape: 'hoop',
      pulleyBearingFriction: 0.6,
      initialPosition: 1.5,
      initialVelocity: -1.5, // starts sliding down, stops, reverses uphill, and hits top!
    });

    let state = createInitialState(params);
    for (let i = 0; i < 600; i++) {
      state = stepSimulation(params, state, 1 / 60);
      const forces = computeForces(params, state);
      expect(Math.abs(forces.conservationError)).toBeLessThan(1e-5);
    }

    // Should have reached the top cleanly with zero residual velocity
    expect(state.position).toBeCloseTo(params.rampLength, 6);
    expect(state.velocity).toBe(0);
    expect(state.frictionEnergyLoss).toBeGreaterThan(0);
    expect(state.impactEnergyLoss).toBeGreaterThan(0);
  });
});
