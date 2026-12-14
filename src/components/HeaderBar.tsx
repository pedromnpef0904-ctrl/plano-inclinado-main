import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  Eye,
  Moon,
  Sparkles,
  Sun,
  TriangleRight,
} from 'lucide-react';
import { SCENARIO_PRESETS } from '../physics/presets';
import type { ScenarioPreset, VectorVisibility } from '../physics/types';

interface HeaderBarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  visibility: VectorVisibility;
  onChangeVisibility: (next: VectorVisibility) => void;
  activePresetId: string | null;
  onSelectPreset: (preset: ScenarioPreset) => void;
  isChatOpen: boolean;
  onToggleChat: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  theme,
  onToggleTheme,
  visibility,
  onChangeVisibility,
  activePresetId,
  onSelectPreset,
  isChatOpen,
  onToggleChat,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'presets' | 'layers'>('none');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleLayer = (key: keyof VectorVisibility) => {
    onChangeVisibility({ ...visibility, [key]: !visibility[key] });
  };

  return (
    <header className="relative z-30 flex items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-2.5">
      {/* Brand */}
      <div className="liquid-glass flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-1.5 sm:gap-3 sm:px-3.5 sm:py-2">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-violet-500 to-rose-500 text-white shadow-lg shadow-cyan-500/25 sm:h-8 sm:w-8">
          <TriangleRight className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={2.4} />
        </div>
        <div className="min-w-0 leading-tight">
          <h1 className="font-display truncate text-xs font-bold tracking-tight sm:text-base">
            Plano Inclinado
          </h1>
          <p className="hidden text-[11px] font-medium text-[var(--text-muted)] sm:block">
            Simulador Físico Interativo
          </p>
        </div>
      </div>

      {/* Right actions */}
      <div ref={menuRef} className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Scenario Presets Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'presets' ? 'none' : 'presets')}
            aria-label="Cenários prontos"
            className="liquid-glass flex cursor-pointer items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold transition hover:brightness-110 sm:gap-2 sm:px-3.5 sm:text-sm"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent-violet)]" />
            <span className="hidden min-[400px]:inline">Cenários</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform ${
                openMenu === 'presets' ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openMenu === 'presets' && (
            <div className="liquid-glass-strong fixed top-14 right-3 left-3 z-50 max-h-[75dvh] overflow-y-auto rounded-2xl p-2 sm:absolute sm:top-auto sm:right-0 sm:left-auto sm:mt-2 sm:w-96">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Experimentos Prontos
              </div>
              <div className="mt-1 flex flex-col gap-1">
                {SCENARIO_PRESETS.map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onSelectPreset(preset);
                        setOpenMenu('none');
                      }}
                      className={`flex cursor-pointer items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                        isActive
                          ? 'bg-cyan-500/18 ring-1 ring-cyan-400/50'
                          : 'hover:bg-white/10'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                          {preset.subtitle}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-violet)]">
                        {preset.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Visual Layers Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'layers' ? 'none' : 'layers')}
            aria-label="Camadas visuais"
            className="liquid-glass flex cursor-pointer items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold transition hover:brightness-110 sm:gap-2 sm:px-3.5 sm:text-sm"
          >
            <Eye className="h-4 w-4 text-[var(--accent-cyan)]" />
            <span className="hidden sm:inline">Camadas</span>
            <ChevronDown
              className={`hidden h-3.5 w-3.5 text-[var(--text-muted)] transition-transform sm:block ${
                openMenu === 'layers' ? 'rotate-180' : ''
              }`}
            />
          </button>

          {openMenu === 'layers' && (
            <div className="liquid-glass-strong fixed top-14 right-3 left-3 z-50 rounded-2xl p-2.5 sm:absolute sm:top-auto sm:right-0 sm:left-auto sm:mt-2 sm:w-64">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Elementos no Canvas
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                {(
                  [
                    ['showVectors', 'Vetores de Força (DCL)', 'var(--accent-amber)'],
                    ['showComponents', 'Decomposição Px e Py', 'var(--accent-orange)'],
                    ['showResultant', 'Força Resultante (Fres)', 'var(--accent-lime)'],
                    ['showTrail', 'Rastro do Movimento', 'var(--accent-cyan)'],
                    ['showGrid', 'Grade Métrica', 'var(--accent-violet)'],
                  ] as const
                ).map(([key, label, dotColor]) => {
                  const active = visibility[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleLayer(key)}
                      className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition hover:bg-white/10"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: dotColor }}
                        />
                        {label}
                      </span>
                      <span
                        className={`h-4 w-7 rounded-full p-0.5 transition-colors ${
                          active ? 'bg-cyan-500' : 'bg-slate-500/35'
                        }`}
                      >
                        <span
                          className={`block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                            active ? 'translate-x-3' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Tutor IA Toggle Button (collapsed by default) */}
        <button
          type="button"
          onClick={onToggleChat}
          aria-label="Abrir Tutor de Física"
          className={`liquid-glass flex cursor-pointer items-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-semibold transition hover:brightness-110 sm:px-3 sm:text-sm ${
            isChatOpen ? 'ring-1 ring-cyan-400/60' : ''
          }`}
        >
          <Bot className="h-4 w-4 text-[var(--accent-cyan)]" />
          <span className="hidden sm:inline">Tutor IA</span>
        </button>

        {/* Theme Switch */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
          aria-label="Alternar tema claro e escuro"
          className="liquid-glass flex h-8 w-8 cursor-pointer items-center justify-center rounded-2xl transition hover:scale-105 hover:brightness-110 sm:h-9 sm:w-9"
        >
          {theme === 'dark' ? (
            <Sun className="h-4.5 w-4.5 text-amber-400" />
          ) : (
            <Moon className="h-4.5 w-4.5 text-indigo-600" />
          )}
        </button>
      </div>
    </header>
  );
};
