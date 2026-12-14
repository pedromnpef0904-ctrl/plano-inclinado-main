import React, { useMemo, useState } from 'react';
import type { SimulationParams, TelemetrySample } from '../physics/types';

interface LiveChartsProps {
  samples: TelemetrySample[];
  params: SimulationParams;
}

type ChartMode = 'kinematics' | 'energy' | 'forces';

interface SeriesDef {
  key: keyof TelemetrySample;
  label: string;
  unit: string;
  color: string;
  dashed?: boolean;
}

export const LiveCharts: React.FC<LiveChartsProps> = ({ samples, params }) => {
  const [mode, setMode] = useState<ChartMode>('kinematics');

  const series = useMemo<SeriesDef[]>(() => {
    if (mode === 'kinematics') {
      return [
        { key: 's', label: 's(t)', unit: 'm', color: 'var(--accent-cyan)' },
        { key: 'v', label: 'v(t)', unit: 'm/s', color: 'var(--accent-rose)' },
        { key: 'a', label: 'a(t)', unit: 'm/s²', color: 'var(--accent-lime)' },
      ];
    }
    if (mode === 'energy') {
      return [
        { key: 'kinetic', label: 'Ec', unit: 'J', color: 'var(--accent-cyan)' },
        { key: 'potential', label: 'Ep', unit: 'J', color: 'var(--accent-amber)' },
        { key: 'dissipated', label: 'Atrito', unit: 'J', color: 'var(--accent-orange)' },
        { key: 'mechanical', label: 'Emec', unit: 'J', color: 'var(--accent-violet)', dashed: true },
      ];
    }
    const forceSeries: SeriesDef[] = [
      { key: 'friction', label: 'fₐ(t)', unit: 'N', color: 'var(--accent-orange)' },
      { key: 'netForce', label: 'Fres(t)', unit: 'N', color: 'var(--accent-lime)' },
    ];
    if (params.pulleyEnabled) {
      forceSeries.push({
        key: 'tension1',
        label: params.realPulley ? 'T₁(t)' : 'T(t)',
        unit: 'N',
        color: 'var(--accent-violet)',
      });
      if (params.realPulley) {
        forceSeries.push({
          key: 'tension2',
          label: 'T₂(t)',
          unit: 'N',
          color: 'var(--accent-rose)',
          dashed: true,
        });
      }
    }
    return forceSeries;
  }, [mode, params.pulleyEnabled, params.realPulley]);

  const width = 760;
  const height = 180;
  const padL = 48;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minY, maxY, maxT, paths, latest } = useMemo(() => {
    const data = samples.length > 0 ? samples : [];
    const maxTime = Math.max(2, data[data.length - 1]?.t ?? 2);
    let lo = 0;
    let hi = 1;
    let first = true;

    for (const sample of data) {
      for (const s of series) {
        const val = sample[s.key] as number;
        if (first) {
          lo = val;
          hi = val;
          first = false;
        } else {
          if (val < lo) lo = val;
          if (val > hi) hi = val;
        }
      }
    }

    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
    const span = Math.max(1, hi - lo);
    lo -= span * 0.08;
    hi += span * 0.1;

    const toX = (t: number) => padL + (t / maxTime) * plotW;
    const toY = (v: number) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;

    const computedPaths = series.map((s) => {
      if (data.length === 0) return '';
      return data
        .map((d, idx) => {
          const x = toX(d.t).toFixed(1);
          const y = toY(d[s.key] as number).toFixed(1);
          return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join(' ');
    });

    return {
      minY: lo,
      maxY: hi,
      maxT: maxTime,
      paths: computedPaths,
      latest: data[data.length - 1] ?? null,
    };
  }, [samples, series, plotH, plotW]);

  const zeroY =
    minY <= 0 && maxY >= 0
      ? padT + plotH - ((0 - minY) / (maxY - minY)) * plotH
      : null;

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Consistent single-row controls & legend bar across Cinemática / Energias / Forças */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-black/15 p-1">
          {(
            [
              ['kinematics', 'Cinemática (s, v, a)'],
              ['energy', 'Energias (J)'],
              ['forces', 'Forças (N)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                mode === id
                  ? 'bg-cyan-500/25 text-[var(--accent-cyan)] ring-1 ring-cyan-400/40'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex min-h-[24px] flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {series.map((s) => {
            const val = latest ? (latest[s.key] as number) : 0;
            return (
              <span key={s.key} className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[var(--text-muted)]">{s.label}:</span>
                <strong className="font-mono-num" style={{ color: s.color }}>
                  {val.toFixed(2)} {s.unit}
                </strong>
              </span>
            );
          })}
        </div>
      </div>

      {/* Responsive SVG Plot filling exact uniform remaining height */}
      <div className="flex h-[196px] min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black/15 p-2 ring-1 ring-white/10 md:h-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full w-full"
        >
          {/* Horizontal guide lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const y = padT + frac * plotH;
            const val = maxY - frac * (maxY - minY);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.09}
                  strokeDasharray="3 4"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Zero axis */}
          {zeroY !== null && (
            <line
              x1={padL}
              x2={width - padR}
              y1={zeroY}
              y2={zeroY}
              stroke="currentColor"
              strokeOpacity={0.28}
              strokeWidth={1.2}
            />
          )}

          {/* Time axis labels */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const x = padL + frac * plotW;
            const tVal = frac * maxT;
            return (
              <text
                key={frac}
                x={x}
                y={height - 6}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="10"
                fontFamily="var(--font-mono)"
              >
                {tVal.toFixed(1)}s
              </text>
            );
          })}

          {/* Data series polylines */}
          {series.map((s, idx) =>
            paths[idx] ? (
              <path
                key={s.key}
                d={paths[idx]}
                fill="none"
                stroke={s.color}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={s.dashed ? '6 4' : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ) : null
          )}

          {samples.length <= 1 && (
            <text
              x={padL + plotW / 2}
              y={padT + plotH / 2}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize="12"
            >
              Clique em Simular para registrar as curvas ao longo do tempo
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};
