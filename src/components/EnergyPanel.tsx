import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { ForceBreakdown, SimulationParams, SimulationState } from '../physics/types';
import { MathTex } from './MathTex';

interface EnergyPanelProps {
  params: SimulationParams;
  state: SimulationState;
  forces: ForceBreakdown;
}

export const EnergyPanel: React.FC<EnergyPanelProps> = ({
  params,
  state,
  forces,
}) => {
  const totalAccounted =
    forces.kineticTotal +
    forces.potentialTotal +
    state.frictionEnergyLoss +
    state.impactEnergyLoss;

  const totalBudget = Math.max(0.001, totalAccounted);

  const segments = [
    {
      id: 'kinetic',
      label: 'Cinética',
      symbol: 'E_c',
      value: forces.kineticTotal,
      color: 'var(--accent-cyan)',
    },
    {
      id: 'potential',
      label: 'Potencial',
      symbol: 'E_p',
      value: forces.potentialTotal,
      color: 'var(--accent-amber)',
    },
    {
      id: 'friction',
      label: 'Atrito',
      symbol: 'E_{\\text{atrito}}',
      value: state.frictionEnergyLoss,
      color: 'var(--accent-orange)',
    },
    {
      id: 'impact',
      label: 'Batente',
      symbol: 'E_{\\text{batente}}',
      value: state.impactEnergyLoss,
      color: 'var(--accent-rose)',
    },
  ];

  const hasExtWork = Math.abs(state.externalWork) > 0.05;
  const equationTex = hasExtWork
    ? `E_c + E_p + E_{\\text{atrito}} + E_{\\text{batente}} = ${totalAccounted.toFixed(1)}\\,\\text{J} = E_0 + W_{\\text{ext}}`
    : `E_c (${forces.kineticTotal.toFixed(1)}) + E_p (${forces.potentialTotal.toFixed(1)}) + E_{\\text{atrito}} (${state.frictionEnergyLoss.toFixed(1)}) + E_{\\text{batente}} (${state.impactEnergyLoss.toFixed(1)}) = \\mathbf{${totalAccounted.toFixed(1)}\\,\\text{J}}`;

  return (
    <div className="flex h-full flex-col justify-between gap-3">
      {/* Top: Live LaTeX Conservation Balance + Stacked Bar + Explicit Color Legend */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[12.5px] text-[var(--text-primary)]">
            <MathTex tex={equationTex} />
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--accent-emerald)]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Conservada (E₀ = {state.initialMechanicalEnergy.toFixed(1)} J)
          </span>
        </div>

        {/* Proportional Stacked Bar */}
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-black/20 p-0.5 ring-1 ring-white/10">
          {segments.map((seg) => {
            const pct = (seg.value / totalBudget) * 100;
            if (pct <= 0.15) return null;
            return (
              <div
                key={seg.id}
                style={{ width: `${pct}%`, backgroundColor: seg.color }}
                className="h-full transition-all duration-100 first:rounded-l-full last:rounded-r-full"
                title={`${seg.label}: ${seg.value.toFixed(2)} J (${pct.toFixed(0)}%)`}
              />
            );
          })}
        </div>

        {/* Explicit Color-Matched Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          {segments.map((seg) => {
            const pct = totalAccounted > 0.001 ? (seg.value / totalBudget) * 100 : 0;
            return (
              <span key={seg.id} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-medium text-[var(--text-secondary)]">{seg.label}</span>
                <span className="font-mono-num text-[var(--text-muted)]">
                  {pct.toFixed(0)}%
                </span>
              </span>
            );
          })}
          {hasExtWork && (
            <span className="ml-auto font-mono-num text-[11px] text-[var(--accent-violet)]">
              W_ext = {state.externalWork >= 0 ? '+' : ''}
              {state.externalWork.toFixed(1)} J
            </span>
          )}
        </div>
      </div>

      {/* 4 Breakdown Cards Matching the 4 Bar Segments 1-to-1 */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl bg-black/15 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-cyan)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-cyan)]" />
            Cinética (Movimento)
          </div>
          <div className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
            {forces.kineticTotal.toFixed(1)} J
          </div>
          <div className="font-mono-num mt-1 text-[10px] text-[var(--text-muted)]">
            m₁: {forces.kinetic1.toFixed(1)}J
            {params.pulleyEnabled ? ` • m₂: ${forces.kinetic2.toFixed(1)}J` : ''}
            {params.pulleyEnabled && params.realPulley
              ? ` • Polia: ${forces.kineticPulley.toFixed(1)}J`
              : ''}
          </div>
        </div>

        <div className="rounded-2xl bg-black/15 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-amber)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-amber)]" />
            Potencial (Altura)
          </div>
          <div className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
            {forces.potentialTotal.toFixed(1)} J
          </div>
          <div className="font-mono-num mt-1 text-[10px] text-[var(--text-muted)]">
            U₁: {forces.potential1.toFixed(1)}J
            {params.pulleyEnabled ? ` • U₂: ${forces.potential2.toFixed(1)}J` : ''}
          </div>
        </div>

        <div className="rounded-2xl bg-black/15 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-orange)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-orange)]" />
            Dissipada (Atrito)
          </div>
          <div className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
            {state.frictionEnergyLoss.toFixed(1)} J
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
            Convertida em calor no deslizamento
          </div>
        </div>

        <div className="rounded-2xl bg-black/15 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-rose)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-rose)]" />
            Absorvida (Batente)
          </div>
          <div className="font-mono-num mt-1 text-base font-bold text-[var(--text-primary)]">
            {state.impactEnergyLoss.toFixed(1)} J
          </div>
          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
            Colisão ao atingir fim da rampa
          </div>
        </div>
      </div>
    </div>
  );
};
