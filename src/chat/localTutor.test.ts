import { describe, expect, it } from 'vitest';
import { computeForces, createInitialState } from '../physics/engine';
import { DEFAULT_PARAMS } from '../physics/presets';
import { answerLocally } from './localTutor';

describe('Local Physics Tutor & Command Parser', () => {
  it('parses compound natural commands (planet + surface + pulley + mass2)', () => {
    const state = createInitialState(DEFAULT_PARAMS);
    const forces = computeForces(DEFAULT_PARAMS, state);

    const res = answerLocally(
      'coloca na Lua com gelo e ativa a polia com contrapeso de 8 kg',
      DEFAULT_PARAMS,
      state,
      forces
    );

    expect(res.source).toBe('local');
    expect(res.actions?.params?.gravity).toBeCloseTo(1.62, 2);
    expect(res.actions?.params?.muStatic).toBeCloseTo(0.05, 2);
    expect(res.actions?.params?.pulleyEnabled).toBe(true);
    expect(res.actions?.params?.mass2).toBeCloseTo(8, 1);
  });

  it('computes exact critical sliding angle when asked', () => {
    const params = { ...DEFAULT_PARAMS, pulleyEnabled: false, muStatic: 0.5 };
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    const res = answerLocally('Qual o ângulo mínimo para escorregar?', params, state, forces);
    // atan(0.5) ≈ 26.6 deg
    expect(res.reply).toContain('26.6');
  });

  it('explains static equilibrium accurately', () => {
    const params = { ...DEFAULT_PARAMS, pulleyEnabled: false, angleDeg: 15, muStatic: 0.5 };
    const state = createInitialState(params);
    const forces = computeForces(params, state);

    const res = answerLocally('Por que o bloco não está se mexendo?', params, state, forces);
    expect(res.reply).toContain('equilíbrio estático');
  });
});
