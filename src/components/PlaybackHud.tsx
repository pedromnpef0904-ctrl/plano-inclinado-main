import React from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type {
  ForceBreakdown,
  MotionStatus,
  SimulationParams,
  SimulationState,
  VectorVisibility,
} from '../physics/types';

interface PlaybackHudProps {
  params: SimulationParams;
  state: SimulationState;
  forces: ForceBreakdown;
  visibility: VectorVisibility;
  isRunning: boolean;
  timeScale: number;
  onTogglePlay: () => void;
  onReset: () => void;
  onStep: () => void;
  onChangeTimeScale: (scale: number) => void;
}

const STATUS_META: Record<
  MotionStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  static_equilibrium: {
    label: 'Equilíbrio Estático',
    dotClass: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
    textClass: 'text-[var(--accent-emerald)]',
  },
  moving_up: {
    label: 'Subindo ↑',
    dotClass: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
    textClass: 'text-[var(--accent-cyan)]',
  },
  moving_down: {
    label: 'Descendo ↓',
    dotClass: 'bg-rose-400 shadow-[0_0_8px_#fb7185]',
    textClass: 'text-[var(--accent-rose)]',
  },
  at_bottom: {
    label: 'Na Base (s = 0)',
    dotClass: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
    textClass: 'text-[var(--accent-amber)]',
  },
  at_top: {
    label: 'No Topo (s = L)',
    dotClass: 'bg-violet-400 shadow-[0_0_8px_#c084fc]',
    textClass: 'text-[var(--accent-violet)]',
  },
};

const SPEEDS = [0.25, 0.5, 1, 2];

interface ForceBadge {
  symbol: string;
  value: number;
  color: string;
}

export const PlaybackHud: React.FC<PlaybackHudProps> = ({
  params,
  state,
  forces,
  visibility,
  isRunning,
  timeScale,
  onTogglePlay,
  onReset,
  onStep,
  onChangeTimeScale,
}) => {
  const statusInfo = STATUS_META[forces.status];

  const activeForceBadges: ForceBadge[] = [];
  if (visibility.showVectors) {
    activeForceBadges.push({
      symbol: 'P₁',
      value: forces.weight1,
      color: 'var(--accent-amber)',
    });
    if (visibility.showComponents && params.angleDeg > 0.5) {
      activeForceBadges.push(
        { symbol: 'Px', value: forces.weight1Parallel, color: 'var(--accent-amber)' },
        { symbol: 'Py', value: forces.weight1Perp, color: 'var(--accent-amber)' }
      );
    }
    activeForceBadges.push({
      symbol: 'N',
      value: forces.normal,
      color: 'var(--accent-emerald)',
    });
    if (Math.abs(forces.frictionForce) > 0.05) {
      activeForceBadges.push({
        symbol: 'fₐ',
        value: Math.abs(forces.frictionForce),
        color: 'var(--accent-orange)',
      });
    }
    if (params.pulleyEnabled) {
      activeForceBadges.push({
        symbol: 'P₂',
        value: forces.weight2,
        color: 'var(--accent-rose)',
      });
      if (params.realPulley) {
        activeForceBadges.push(
          { symbol: 'T₁', value: forces.tension1, color: 'var(--accent-violet)' },
          { symbol: 'T₂', value: forces.tension2, color: 'var(--accent-violet)' }
        );
      } else {
        activeForceBadges.push({
          symbol: 'T',
          value: forces.tension1,
          color: 'var(--accent-violet)',
        });
      }
    }
    if (Math.abs(params.externalForce) > 0.05) {
      activeForceBadges.push({
        symbol: 'Fₑ',
        value: Math.abs(params.externalForce),
        color: 'var(--accent-cyan)',
      });
    }
    if (visibility.showResultant) {
      activeForceBadges.push({
        symbol: 'Fᵣ',
        value: Math.abs(forces.netForce1),
        color: 'var(--accent-lime)',
      });
    }
  }

  return (
    <>
      {/* Top Floating Telemetry + Clean Force Values Bar */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-20 flex flex-col gap-1.5 sm:top-3 sm:right-3 sm:left-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-2">
        {/* Left: Status + Kinematics */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="liquid-glass pointer-events-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs">
            <span className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`} />
            <span className={statusInfo.textClass}>{statusInfo.label}</span>
          </div>

          <div className="liquid-glass pointer-events-auto flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] sm:gap-2.5 sm:px-3 sm:py-1.5 sm:text-xs">
            <span className="flex items-center gap-0.5 sm:gap-1">
              <span className="text-[var(--text-muted)]">a</span>
              <strong className="font-mono-num text-[var(--accent-lime)]">
                {forces.acceleration >= 0 ? '+' : ''}
                {forces.acceleration.toFixed(2)}
              </strong>
              <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">m/s²</span>
            </span>

            <span className="h-3 w-px bg-[var(--glass-border)]" />

            <span className="flex items-center gap-0.5 sm:gap-1">
              <span className="text-[var(--text-muted)]">v</span>
              <strong className="font-mono-num text-[var(--accent-cyan)]">
                {state.velocity >= 0 ? '+' : ''}
                {state.velocity.toFixed(2)}
              </strong>
              <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">m/s</span>
            </span>

            <span className="h-3 w-px bg-[var(--glass-border)]" />

            <span className="flex items-center gap-0.5 sm:gap-1">
              <span className="text-[var(--text-muted)]">s</span>
              <strong className="font-mono-num text-[var(--text-primary)]">
                {state.position.toFixed(2)}
              </strong>
              <span className="text-[10px] text-[var(--text-muted)]">m</span>
            </span>
          </div>
        </div>

        {/* Right: Clean Legend with Live Force Magnitudes (single scrollable row on mobile) */}
        {activeForceBadges.length > 0 && (
          <div className="liquid-glass no-scrollbar pointer-events-auto flex max-w-full flex-nowrap items-center gap-x-2.5 overflow-x-auto rounded-2xl px-2.5 py-1 text-[10.5px] sm:flex-wrap sm:gap-y-1 sm:overflow-visible sm:px-3 sm:py-1.5 sm:text-[11px]">
            {activeForceBadges.map((item) => (
              <span key={item.symbol} className="flex shrink-0 items-center gap-1 whitespace-nowrap">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-mono-num font-bold" style={{ color: item.color }}>
                  {item.symbol}
                </span>
                <span className="font-mono-num text-[var(--text-secondary)]">
                  {item.value.toFixed(1)}N
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Playback Bar: docked cleanly below canvas on mobile, floating inside on desktop */}
      <div className="pointer-events-none hidden sm:block sm:absolute sm:bottom-3 sm:left-1/2 sm:z-20 sm:-translate-x-1/2">
        <div className="liquid-glass-strong pointer-events-auto flex items-center gap-1 rounded-full px-1.5 py-1 sm:gap-2 sm:px-2.5 sm:py-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-lg transition active:scale-95 sm:px-4 sm:text-sm ${
              isRunning
                ? 'bg-gradient-to-r from-rose-500 to-orange-500 shadow-rose-500/30'
                : 'bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 shadow-cyan-500/30'
            }`}
          >
            {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
            <span>{isRunning ? 'Pausar' : 'Simular'}</span>
          </button>

          <button
            type="button"
            onClick={onStep}
            title="Avançar passo (+0,05 s)"
            aria-label="Avançar um passo"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-white/12 hover:text-[var(--text-primary)]"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Reiniciar simulação (R)"
            aria-label="Reiniciar simulação"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-white/12 hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          {/* Compact mobile speed cycle pill */}
          <button
            type="button"
            onClick={() => {
              const idx = SPEEDS.indexOf(timeScale);
              onChangeTimeScale(SPEEDS[(idx + 1) % SPEEDS.length]);
            }}
            title="Alterar velocidade da simulação"
            className="font-mono-num flex h-7 cursor-pointer items-center justify-center rounded-full bg-white/10 px-2 text-[11px] font-semibold text-[var(--text-primary)] sm:hidden"
          >
            {timeScale}×
          </button>

          <span className="mx-0.5 hidden h-4 w-px bg-[var(--glass-border)] sm:inline-block" />

          {/* Desktop time scale pills */}
          <div className="hidden items-center rounded-full bg-black/15 p-0.5 sm:flex">
            {SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeTimeScale(spd)}
                className={`cursor-pointer rounded-full px-2 py-0.5 font-mono-num text-[11px] font-semibold transition ${
                  timeScale === spd
                    ? 'bg-white/20 text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>

          <span className="mx-0.5 h-4 w-px bg-[var(--glass-border)]" />

          <span className="font-mono-num pr-1.5 text-[11px] font-semibold text-[var(--text-secondary)] sm:pr-2 sm:text-xs">
            {state.time.toFixed(2)}s
          </span>
        </div>
      </div>
    </>
  );
};

/**
 * Compact mobile-only playback bar placed directly below the canvas stage
 * so it never steals vertical canvas space on small phone screens.
 */
export const MobilePlaybackBar: React.FC<{
  time: number;
  isRunning: boolean;
  timeScale: number;
  onTogglePlay: () => void;
  onReset: () => void;
  onStep: () => void;
  onChangeTimeScale: (scale: number) => void;
}> = ({
  time,
  isRunning,
  timeScale,
  onTogglePlay,
  onReset,
  onStep,
  onChangeTimeScale,
}) => (
  <div className="liquid-glass-strong flex items-center justify-between gap-1.5 rounded-2xl px-2.5 py-1.5 sm:hidden">
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onTogglePlay}
        className={`flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-lg transition active:scale-95 ${
          isRunning
            ? 'bg-gradient-to-r from-rose-500 to-orange-500 shadow-rose-500/30'
            : 'bg-gradient-to-r from-cyan-500 via-blue-500 to-violet-500 shadow-cyan-500/30'
        }`}
      >
        {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        <span>{isRunning ? 'Pausar' : 'Simular'}</span>
      </button>

      <button
        type="button"
        onClick={onStep}
        title="Avançar passo (+0,05 s)"
        aria-label="Avançar um passo"
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-white/12 hover:text-[var(--text-primary)]"
      >
        <SkipForward className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onReset}
        title="Reiniciar simulação"
        aria-label="Reiniciar simulação"
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-white/12 hover:text-[var(--text-primary)]"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>

    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => {
          const idx = SPEEDS.indexOf(timeScale);
          onChangeTimeScale(SPEEDS[(idx + 1) % SPEEDS.length]);
        }}
        className="font-mono-num flex h-7 cursor-pointer items-center justify-center rounded-full bg-white/10 px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
      >
        {timeScale}×
      </button>
      <span className="font-mono-num pr-1 text-xs font-semibold text-[var(--text-secondary)]">
        {time.toFixed(2)}s
      </span>
    </div>
  </div>
);
