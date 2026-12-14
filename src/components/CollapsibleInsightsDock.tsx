import React, { useState } from 'react';
import { Activity, ChevronUp, Sigma, Zap } from 'lucide-react';
import type {
  ForceBreakdown,
  SimulationParams,
  SimulationState,
  TelemetrySample,
} from '../physics/types';
import { EnergyPanel } from './EnergyPanel';
import { LiveCharts } from './LiveCharts';
import { LiveEquations } from './LiveEquations';

interface CollapsibleInsightsDockProps {
  params: SimulationParams;
  state: SimulationState;
  forces: ForceBreakdown;
  samples: TelemetrySample[];
}

type InsightTab = 'charts' | 'equations' | 'energy';

export const CollapsibleInsightsDock: React.FC<CollapsibleInsightsDockProps> = ({
  params,
  state,
  forces,
  samples,
}) => {
  // Starts COLLAPSED by default so theoretical content & charts never clutter the visual canvas
  const [activeTab, setActiveTab] = useState<InsightTab | null>(null);

  const toggleTab = (tab: InsightTab) => {
    setActiveTab((prev) => (prev === tab ? null : tab));
  };

  return (
    <div className="liquid-glass rounded-3xl p-2.5 transition-all">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['charts', 'Gráficos em Tempo Real', Activity, 'var(--accent-cyan)'],
              ['equations', 'Equações & Forças', Sigma, 'var(--accent-violet)'],
              ['energy', 'Balanço Energético', Zap, 'var(--accent-amber)'],
            ] as const
          ).map(([id, label, Icon, accent]) => {
            const isOpen = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleTab(id)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  isOpen
                    ? 'bg-white/16 text-[var(--text-primary)] ring-1 ring-white/25'
                    : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/12 hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" style={{ color: accent }} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== null ? (
          <button
            type="button"
            onClick={() => setActiveTab(null)}
            className="flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] transition hover:bg-white/10 hover:text-[var(--text-primary)]"
          >
            <span>Recolher</span>
            <ChevronUp className="h-3.5 w-3.5 rotate-180" />
          </button>
        ) : (
          <span className="hidden pr-2 text-[11px] text-[var(--text-muted)] md:inline">
            Painéis teóricos e gráficos recolhidos — clique para expandir
          </span>
        )}
      </div>

      {activeTab !== null && (
        <div className="mt-3 border-t border-white/10 pt-3 md:h-[268px] md:overflow-hidden">
          {activeTab === 'charts' && <LiveCharts samples={samples} params={params} />}
          {activeTab === 'equations' && <LiveEquations params={params} forces={forces} />}
          {activeTab === 'energy' && (
            <EnergyPanel params={params} state={state} forces={forces} />
          )}
        </div>
      )}
    </div>
  );
};
