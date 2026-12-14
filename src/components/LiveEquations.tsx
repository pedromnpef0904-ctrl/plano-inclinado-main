import React from 'react';
import { getEffectiveKineticMu } from '../physics/engine';
import type { ForceBreakdown, SimulationParams } from '../physics/types';
import { MathTex } from './MathTex';

interface LiveEquationsProps {
  params: SimulationParams;
  forces: ForceBreakdown;
}

export const LiveEquations: React.FC<LiveEquationsProps> = ({ params, forces }) => {
  const muK = getEffectiveKineticMu(params);
  const fDriveAbs = Math.abs(forces.drivingForce);
  const staticMax =
    forces.maxStaticFriction +
    (params.pulleyEnabled && params.realPulley ? params.pulleyBearingFriction : 0);

  const fDriveFormula = [
    params.pulleyEnabled ? 'P_2' : '',
    params.externalForce !== 0 ? '+ F_e' : '',
    '- P_{1x}',
  ]
    .filter(Boolean)
    .join(' ');

  const signStr = (n: number, decimals = 2) =>
    `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}`;

  const mEffTex = params.pulleyEnabled
    ? params.realPulley
      ? `M_{\\text{eff}} = m_1 + m_2 + \\tfrac{I}{R^2} = ${forces.effectiveMass.toFixed(2)}\\,\\text{kg}`
      : `M_{\\text{eff}} = m_1 + m_2 = ${forces.effectiveMass.toFixed(2)}\\,\\text{kg}`
    : `M_{\\text{eff}} = m_1 = ${forces.effectiveMass.toFixed(2)}\\,\\text{kg}`;

  const shapeCoeffTex = params.pulleyShape === 'hoop' ? '1' : '\\tfrac{1}{2}';

  return (
    <div className="grid h-full gap-3 md:grid-cols-3">
      {/* Card 1: Decomposição & Normal */}
      <div className="flex h-full flex-col justify-between rounded-2xl bg-black/15 p-3.5 ring-1 ring-white/10">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
          1. Decomposição & Normal
        </div>
        <div className="mt-2 flex flex-1 flex-col justify-center space-y-2 text-[12.5px] text-[var(--text-secondary)]">
          <div className="py-0.5">
            <MathTex
              tex={`P_1 = m_1 g = ${params.mass1.toFixed(1)} \\cdot ${params.gravity.toFixed(2)} = \\mathbf{${forces.weight1.toFixed(1)}\\,\\text{N}}`}
            />
          </div>
          <div className="py-0.5">
            <MathTex
              tex={`P_{1x} = P_1 \\sin(${params.angleDeg.toFixed(1)}^\\circ) = \\mathbf{${forces.weight1Parallel.toFixed(1)}\\,\\text{N}}`}
            />
          </div>
          <div className="py-0.5 text-[var(--accent-emerald)]">
            <MathTex
              tex={`N = P_{1y} = P_1 \\cos(${params.angleDeg.toFixed(1)}^\\circ) = \\mathbf{${forces.normal.toFixed(1)}\\,\\text{N}}`}
            />
          </div>
          {params.pulleyEnabled && (
            <div className="py-0.5 text-[var(--accent-rose)]">
              <MathTex
                tex={`P_2 = m_2 g = ${params.mass2.toFixed(1)} \\cdot ${params.gravity.toFixed(2)} = \\mathbf{${forces.weight2.toFixed(1)}\\,\\text{N}}`}
              />
            </div>
          )}
        </div>
      </div>

      {/* Card 2: Critério de Atrito */}
      <div className="flex h-full flex-col justify-between rounded-2xl bg-black/15 p-3.5 ring-1 ring-white/10">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-orange)]">
          2. Força Motriz vs. Atrito
        </div>
        <div className="mt-2 flex flex-1 flex-col justify-center space-y-2 text-[12.5px] text-[var(--text-secondary)]">
          <div className="py-0.5">
            <MathTex
              tex={`F_{\\text{motriz}} = ${fDriveFormula} = \\mathbf{${signStr(forces.drivingForce, 1)}\\,\\text{N}}`}
            />
          </div>
          <div className="py-0.5 text-[var(--accent-orange)]">
            <MathTex
              tex={`f_{s,\\text{máx}} = \\mu_s N = ${params.muStatic.toFixed(2)} \\cdot ${forces.normal.toFixed(1)} = \\mathbf{${forces.maxStaticFriction.toFixed(1)}\\,\\text{N}}`}
            />
          </div>
          <div className="py-0.5 text-[var(--accent-amber)]">
            <MathTex
              tex={`f_k = \\mu_k N = ${muK.toFixed(2)} \\cdot ${forces.normal.toFixed(1)} = \\mathbf{${forces.kineticFrictionMag.toFixed(1)}\\,\\text{N}}`}
            />
          </div>
          <div className="pt-0.5">
            {forces.status === 'static_equilibrium' ? (
              <span className="inline-block rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-emerald)]">
                <MathTex
                  tex={`|F_{\\text{motriz}}| (${fDriveAbs.toFixed(1)}) \\le ${staticMax.toFixed(1)}\\,\\text{N} \\Rightarrow a = 0`}
                />
              </span>
            ) : (
              <span className="inline-block rounded-lg bg-cyan-500/20 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-cyan)]">
                <MathTex
                  tex={`f_a^{\\text{${forces.isStaticFriction ? 'est' : 'cin'}}} = ${signStr(forces.frictionForce, 1)}\\,\\text{N}`}
                />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card 3: 2ª Lei de Newton & Tração */}
      <div className="flex h-full flex-col justify-between rounded-2xl bg-black/15 p-3.5 ring-1 ring-white/10">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-violet)]">
          3. Dinâmica {params.pulleyEnabled && params.realPulley ? '& Rotação da Polia' : '& Tração'}
        </div>
        <div className="mt-2 flex flex-1 flex-col justify-center space-y-2 text-[12.5px] text-[var(--text-secondary)]">
          <div className="py-0.5">
            <MathTex tex={mEffTex} />
          </div>
          <div className="py-0.5 text-[var(--accent-lime)]">
            <MathTex
              tex={`a = \\frac{\\sum F}{M_{\\text{eff}}} = \\mathbf{${signStr(forces.acceleration, 2)}\\,\\text{m/s}^2}`}
            />
          </div>
          {params.pulleyEnabled && !params.realPulley && (
            <div className="py-0.5 text-[var(--accent-violet)]">
              <MathTex
                tex={`T = m_2(g - a) = \\mathbf{${forces.tension1.toFixed(1)}\\,\\text{N}}`}
              />
            </div>
          )}
          {params.pulleyEnabled && params.realPulley && (
            <>
              <div className="py-0.5 text-[var(--accent-violet)]">
                <MathTex
                  tex={`T_1 = \\mathbf{${forces.tension1.toFixed(1)}\\,\\text{N}},\\; T_2 = \\mathbf{${forces.tension2.toFixed(1)}\\,\\text{N}}`}
                />
              </div>
              <div className="py-0.5 text-[var(--accent-cyan)]">
                <MathTex
                  tex={`I = ${shapeCoeffTex} m_p R^2 = ${forces.pulleyInertia.toFixed(2)}\\,\\text{kg}\\cdot\\text{m}^2,\\; \\alpha = ${forces.angularAcceleration.toFixed(1)}\\,\\text{rad/s}^2`}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
