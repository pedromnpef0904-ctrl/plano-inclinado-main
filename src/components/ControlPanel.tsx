import React, { useState } from 'react';
import {
  CircleDot,
  Compass,
  Gauge,
  Globe,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { GRAVITY_PRESETS, SURFACE_PRESETS } from '../physics/presets';
import type { SimulationParams } from '../physics/types';

interface ControlPanelProps {
  params: SimulationParams;
  onUpdateParams: (patch: Partial<SimulationParams>, resetMotion?: boolean) => void;
}

interface SliderFieldProps {
  label: string;
  symbol?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  accentColor: string;
  decimals?: number;
  compact?: boolean;
  onChange: (val: number) => void;
}

const GlassSliderField: React.FC<SliderFieldProps> = ({
  label,
  symbol,
  value,
  min,
  max,
  step,
  unit,
  accentColor,
  decimals = 2,
  compact = false,
  onChange,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [isHoverSlider, setIsHoverSlider] = useState(false);

  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;

  const commitDraft = () => {
    setIsEditing(false);
    const normalized = draft.replace(',', '.').trim();
    const parsed = parseFloat(normalized);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onChange(clamped);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const mult = e.shiftKey ? 5 : 1;
      const dir = e.key === 'ArrowUp' ? 1 : -1;
      const next = Math.min(max, Math.max(min, Number((value + dir * step * mult).toFixed(4))));
      onChange(next);
      setDraft(next.toFixed(decimals));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-1 text-xs">
        <span className="truncate font-medium text-[var(--text-secondary)]">
          {label}
          {symbol && (
            <span className="ml-1 font-mono-num text-[11px] text-[var(--text-muted)]">
              ({symbol})
            </span>
          )}
        </span>

        {/* Clean Liquid-Glass Numeric Pill (no buggy native spinner; free typing + ↑/↓) */}
        <div
          className="flex shrink-0 items-center gap-1 rounded-lg bg-black/15 px-2 py-0.5 ring-1 ring-white/12 transition focus-within:bg-black/25 focus-within:ring-2"
          style={
            {
              '--tw-ring-color': isEditing ? accentColor : undefined,
            } as React.CSSProperties
          }
        >
          <input
            type="text"
            inputMode="decimal"
            value={isEditing ? draft : value.toFixed(decimals)}
            onFocus={(e) => {
              setIsEditing(true);
              setDraft(value.toFixed(decimals));
              e.currentTarget.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={handleKeyDown}
            aria-label={label}
            className={`font-mono-num bg-transparent text-right text-xs font-semibold text-[var(--text-primary)] outline-none ${
              compact ? 'w-10' : 'w-12'
            }`}
          />
          {unit && (
            <span className="select-none text-[10px] font-medium text-[var(--text-muted)]">
              {unit}
            </span>
          )}
        </div>
      </div>

      {/* Pixel-perfect Custom Liquid-Glass Slider (zero browser inconsistencies) */}
      <div
        className="relative flex h-5 w-full items-center"
        onMouseEnter={() => setIsHoverSlider(true)}
        onMouseLeave={() => setIsHoverSlider(false)}
      >
        {/* Track background */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--slider-track)] ring-1 ring-white/8">
          <div
            className="h-full rounded-full"
            style={{
              width: `${pct}%`,
              background: accentColor,
              boxShadow: `0 0 10px ${accentColor}`,
            }}
          />
        </div>

        {/* Glossy liquid-glass thumb */}
        <div
          className="pointer-events-none absolute top-1/2 h-4 w-4 rounded-full border-2 border-white/95 transition-transform duration-100"
          style={{
            left: `calc(${pct}% + ${(8 - pct * 0.16).toFixed(2)}px)`,
            backgroundColor: accentColor,
            transform: `translate(-50%, -50%) scale(${isHoverSlider ? 1.18 : 1})`,
            boxShadow: isHoverSlider
              ? `0 2px 10px rgba(0,0,0,0.4), 0 0 0 4px color-mix(in srgb, ${accentColor} 30%, transparent)`
              : `0 2px 8px rgba(0,0,0,0.35), 0 0 0 2px color-mix(in srgb, ${accentColor} 22%, transparent)`,
          }}
        />

        {/* Invisible accessible native range input for smooth mouse/touch/keyboard dragging */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={`${label} controle deslizante`}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  params,
  onUpdateParams,
}) => {
  const [tab, setTab] = useState<'essential' | 'advanced'>('essential');

  const hasAdvancedActive =
    (params.pulleyEnabled && params.realPulley) ||
    params.initialVelocity !== 0 ||
    params.externalForce !== 0;

  return (
    <aside className="liquid-glass glass-scroll flex h-full flex-col gap-3 overflow-y-auto rounded-3xl p-3.5">
      {/* Zero-Scroll Segmented Tab Switcher */}
      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-2xl bg-black/15 p-1 ring-1 ring-white/10">
        <button
          type="button"
          onClick={() => setTab('essential')}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
            tab === 'essential'
              ? 'bg-white/18 text-[var(--text-primary)] shadow-sm ring-1 ring-white/20'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />
          Essencial
        </button>

        <button
          type="button"
          onClick={() => setTab('advanced')}
          className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
            tab === 'advanced'
              ? 'bg-white/18 text-[var(--text-primary)] shadow-sm ring-1 ring-white/20'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
          Avançado
          {hasAdvancedActive && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-violet-400 shadow-[0_0_6px_#c084fc]"
              title="Parâmetros avançados ativos"
            />
          )}
        </button>
      </div>

      {tab === 'essential' ? (
        <div className="flex flex-1 flex-col gap-2.5">
          {/* 1. Plano & Bloco Principal */}
          <section className="liquid-glass-subtle space-y-2.5 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500/20 text-[var(--accent-cyan)]">
                <Compass className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Plano & Bloco Principal
              </h2>
            </div>

            <GlassSliderField
              label="Ângulo"
              symbol="θ"
              value={params.angleDeg}
              min={0}
              max={85}
              step={0.5}
              unit="°"
              decimals={1}
              accentColor="var(--accent-cyan)"
              onChange={(angleDeg) => onUpdateParams({ angleDeg })}
            />

            <GlassSliderField
              label="Massa"
              symbol="m₁"
              value={params.mass1}
              min={0.1}
              max={50}
              step={0.1}
              unit="kg"
              decimals={1}
              accentColor="var(--accent-cyan)"
              onChange={(mass1) => onUpdateParams({ mass1 })}
            />
          </section>

          {/* 2. Polia & Contrapeso */}
          <section className="liquid-glass-subtle rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-rose-500/20 text-[var(--accent-rose)]">
                  <CircleDot className="h-3.5 w-3.5" />
                </span>
                <div>
                  <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Polia & Contrapeso
                  </h2>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={params.pulleyEnabled}
                onClick={() => onUpdateParams({ pulleyEnabled: !params.pulleyEnabled })}
                className={`relative h-5.5 w-10 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors ${
                  params.pulleyEnabled
                    ? 'bg-gradient-to-r from-violet-500 to-rose-500 shadow-md shadow-rose-500/30'
                    : 'bg-slate-500/35'
                }`}
              >
                <span
                  className={`block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
                    params.pulleyEnabled ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {params.pulleyEnabled && (
              <div className="mt-2.5 border-t border-white/10 pt-2.5">
                <GlassSliderField
                  label="Contrapeso"
                  symbol="m₂"
                  value={params.mass2}
                  min={0.1}
                  max={50}
                  step={0.1}
                  unit="kg"
                  decimals={1}
                  accentColor="var(--accent-rose)"
                  onChange={(mass2) => onUpdateParams({ mass2 })}
                />
              </div>
            )}
          </section>

          {/* 3. Superfície & Atrito (side-by-side compact sliders!) */}
          <section className="liquid-glass-subtle space-y-2.5 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-orange-500/20 text-[var(--accent-orange)]">
                <Layers className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Superfície & Atrito
              </h2>
            </div>

            <div className="flex flex-wrap gap-1">
              {SURFACE_PRESETS.map((surf) => {
                const active =
                  Math.abs(params.muStatic - surf.muStatic) < 0.005 &&
                  Math.abs(params.muKinetic - surf.muKinetic) < 0.005;
                return (
                  <button
                    key={surf.id}
                    type="button"
                    onClick={() =>
                      onUpdateParams({
                        muStatic: surf.muStatic,
                        muKinetic: surf.muKinetic,
                      })
                    }
                    className={`cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-orange-500/25 text-[var(--accent-orange)] ring-1 ring-orange-400/50'
                        : 'bg-white/6 text-[var(--text-muted)] hover:bg-white/12 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {surf.name}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <GlassSliderField
                label="Estático"
                symbol="μₛ"
                value={params.muStatic}
                min={0}
                max={1.2}
                step={0.01}
                unit=""
                decimals={2}
                compact
                accentColor="var(--accent-orange)"
                onChange={(muStatic) =>
                  onUpdateParams({
                    muStatic,
                    muKinetic: Math.min(params.muKinetic, muStatic),
                  })
                }
              />
              <GlassSliderField
                label="Cinético"
                symbol="μₖ"
                value={params.muKinetic}
                min={0}
                max={Math.max(0.01, params.muStatic)}
                step={0.01}
                unit=""
                decimals={2}
                compact
                accentColor="var(--accent-amber)"
                onChange={(muKinetic) =>
                  onUpdateParams({
                    muKinetic: Math.min(muKinetic, params.muStatic),
                  })
                }
              />
            </div>
          </section>

          {/* 4. Gravidade Rápida */}
          <section className="liquid-glass-subtle space-y-2 rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/20 text-[var(--accent-amber)]">
                  <Globe className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Gravidade
                </h2>
              </div>
              <span className="font-mono-num text-xs font-semibold text-[var(--accent-amber)]">
                g = {params.gravity.toFixed(2)} m/s²
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {GRAVITY_PRESETS.map((planet) => {
                const active = Math.abs(params.gravity - planet.gravity) < 0.05;
                return (
                  <button
                    key={planet.id}
                    type="button"
                    onClick={() => onUpdateParams({ gravity: planet.gravity })}
                    className={`cursor-pointer rounded-xl py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-amber-500/25 text-[var(--accent-amber)] ring-1 ring-amber-400/50'
                        : 'bg-white/6 text-[var(--text-muted)] hover:bg-white/12 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {planet.name}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* TAB 2: AVANÇADO (Geometria, Impulso, Gravidade Fina & Polia Real — Zero Scroll!) */
        <div className="flex flex-1 flex-col gap-2.5">
          {/* 1. Geometria & Condições Iniciais */}
          <section className="liquid-glass-subtle space-y-2.5 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/20 text-[var(--accent-emerald)]">
                <Gauge className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Rampa, Impulso & Força Externa
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <GlassSliderField
                label="Rampa"
                symbol="L"
                value={params.rampLength}
                min={3}
                max={25}
                step={0.5}
                unit="m"
                decimals={1}
                compact
                accentColor="var(--accent-emerald)"
                onChange={(rampLength) =>
                  onUpdateParams({
                    rampLength,
                    initialPosition: Math.min(params.initialPosition, rampLength),
                  })
                }
              />
              <GlassSliderField
                label="Posição"
                symbol="s₀"
                value={params.initialPosition}
                min={0}
                max={params.rampLength}
                step={0.1}
                unit="m"
                decimals={1}
                compact
                accentColor="var(--accent-emerald)"
                onChange={(initialPosition) => onUpdateParams({ initialPosition }, true)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <GlassSliderField
                label="Vel. inicial"
                symbol="v₀"
                value={params.initialVelocity}
                min={-15}
                max={15}
                step={0.5}
                unit="m/s"
                decimals={1}
                compact
                accentColor="var(--accent-cyan)"
                onChange={(initialVelocity) => onUpdateParams({ initialVelocity }, true)}
              />
              <GlassSliderField
                label="Externa"
                symbol="Fₑ"
                value={params.externalForce}
                min={-150}
                max={150}
                step={1}
                unit="N"
                decimals={0}
                compact
                accentColor="var(--accent-violet)"
                onChange={(externalForce) => onUpdateParams({ externalForce })}
              />
            </div>

            {(params.initialVelocity !== 0 || params.externalForce !== 0) && (
              <button
                type="button"
                onClick={() =>
                  onUpdateParams({ initialVelocity: 0, externalForce: 0 }, true)
                }
                className="w-full cursor-pointer rounded-xl bg-white/8 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:bg-white/15"
              >
                Zerar v₀ e Fₑ
              </button>
            )}
          </section>

          {/* 2. Gravidade Personalizada */}
          <section className="liquid-glass-subtle space-y-2 rounded-2xl p-3">
            <GlassSliderField
              label="Gravidade Personalizada"
              symbol="g"
              value={params.gravity}
              min={0.5}
              max={30}
              step={0.01}
              unit="m/s²"
              decimals={2}
              accentColor="var(--accent-amber)"
              onChange={(gravity) => onUpdateParams({ gravity })}
            />
          </section>

          {/* 3. Polia Real (Inércia & Atrito no Eixo) */}
          <section className="liquid-glass-subtle space-y-2.5 rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-500/20 text-[var(--accent-violet)]">
                  <CircleDot className="h-3.5 w-3.5" />
                </span>
                <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Modelo da Polia
                </h2>
              </div>
              {!params.pulleyEnabled && (
                <button
                  type="button"
                  onClick={() => onUpdateParams({ pulleyEnabled: true })}
                  className="cursor-pointer rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-rose)] transition hover:bg-rose-500/30"
                >
                  Ativar Polia
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!params.pulleyEnabled}
                onClick={() => onUpdateParams({ realPulley: false })}
                className={`cursor-pointer rounded-xl py-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
                  !params.realPulley
                    ? 'bg-cyan-500/25 text-[var(--accent-cyan)] ring-1 ring-cyan-400/50'
                    : 'bg-white/6 text-[var(--text-muted)] hover:bg-white/12'
                }`}
              >
                Ideal (mₚ = 0)
              </button>
              <button
                type="button"
                disabled={!params.pulleyEnabled}
                onClick={() => onUpdateParams({ realPulley: true })}
                className={`cursor-pointer rounded-xl py-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
                  params.realPulley
                    ? 'bg-violet-500/25 text-[var(--accent-violet)] ring-1 ring-violet-400/50'
                    : 'bg-white/6 text-[var(--text-muted)] hover:bg-white/12'
                }`}
              >
                Real (com Inércia)
              </button>
            </div>

            {params.pulleyEnabled && params.realPulley && (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <GlassSliderField
                    label="Massa"
                    symbol="mₚ"
                    value={params.pulleyMass}
                    min={0.2}
                    max={25}
                    step={0.2}
                    unit="kg"
                    decimals={1}
                    compact
                    accentColor="var(--accent-violet)"
                    onChange={(pulleyMass) => onUpdateParams({ pulleyMass })}
                  />
                  <GlassSliderField
                    label="Raio"
                    symbol="R"
                    value={params.pulleyRadius}
                    min={0.05}
                    max={0.8}
                    step={0.05}
                    unit="m"
                    decimals={2}
                    compact
                    accentColor="var(--accent-violet)"
                    onChange={(pulleyRadius) => onUpdateParams({ pulleyRadius })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['disk', 'Disco (½mR²)'],
                      ['hoop', 'Aro (mR²)'],
                    ] as const
                  ).map(([shape, label]) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => onUpdateParams({ pulleyShape: shape })}
                      className={`cursor-pointer rounded-lg py-1 text-[11px] font-medium transition ${
                        params.pulleyShape === shape
                          ? 'bg-violet-500/25 text-[var(--accent-violet)] ring-1 ring-violet-400/40'
                          : 'bg-white/6 text-[var(--text-muted)] hover:bg-white/12'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <GlassSliderField
                  label="Atrito no Eixo"
                  symbol="fₑ"
                  value={params.pulleyBearingFriction}
                  min={0}
                  max={15}
                  step={0.1}
                  unit="N"
                  decimals={1}
                  accentColor="var(--accent-orange)"
                  onChange={(pulleyBearingFriction) =>
                    onUpdateParams({ pulleyBearingFriction })
                  }
                />
              </div>
            )}
          </section>
        </div>
      )}
    </aside>
  );
};
