import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CollapsibleInsightsDock } from './components/CollapsibleInsightsDock';
import { ControlPanel } from './components/ControlPanel';
import { HeaderBar } from './components/HeaderBar';
import { PhysicsChatWidget } from './components/PhysicsChatWidget';
import { MobilePlaybackBar, PlaybackHud } from './components/PlaybackHud';
import { SimulationCanvas } from './components/SimulationCanvas';
import type { ChatAction } from './chat/localTutor';
import { computeForces, createInitialState, stepSimulation } from './physics/engine';
import { DEFAULT_PARAMS, SCENARIO_PRESETS } from './physics/presets';
import type {
  ScenarioPreset,
  SimulationParams,
  SimulationState,
  TelemetrySample,
  VectorVisibility,
} from './physics/types';

function makeSample(
  state: SimulationState,
  params: SimulationParams
): TelemetrySample {
  const f = computeForces(params, state);
  return {
    t: state.time,
    s: state.position,
    v: state.velocity,
    a: f.acceleration,
    kinetic: f.kineticTotal,
    potential: f.potentialTotal,
    dissipated: state.frictionEnergyLoss,
    mechanical: f.mechanicalTotal,
    friction: f.frictionForce,
    tension1: f.tension1,
    tension2: f.tension2,
    netForce: f.netForce1,
  };
}

export const App: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialState(DEFAULT_PARAMS)
  );
  const [isRunning, setIsRunning] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    SCENARIO_PRESETS[0].id
  );
  const [visibility, setVisibility] = useState<VectorVisibility>({
    showVectors: true,
    showComponents: true,
    showResultant: false,
    showGrid: true,
    showTrail: true,
  });
  const [samples, setSamples] = useState<TelemetrySample[]>(() => [
    makeSample(createInitialState(DEFAULT_PARAMS), DEFAULT_PARAMS),
  ]);

  const paramsRef = useRef(params);
  paramsRef.current = params;
  const timeScaleRef = useRef(timeScale);
  timeScaleRef.current = timeScale;
  const isRunningRef = useRef(isRunning);
  isRunningRef.current = isRunning;
  const simTimeRef = useRef(simState.time);
  simTimeRef.current = simState.time;
  const isDraggingBlockRef = useRef(false);
  const lastSampleTimeRef = useRef(0);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const forces = useMemo(
    () => computeForces(params, simState),
    [params, simState]
  );

  const resetSimulation = useCallback(
    (nextParams: SimulationParams = paramsRef.current) => {
      const fresh = createInitialState(nextParams);
      setIsRunning(false);
      setSimState(fresh);
      lastSampleTimeRef.current = 0;
      setSamples([makeSample(fresh, nextParams)]);
    },
    []
  );

  const handleUpdateParams = useCallback(
    (patch: Partial<SimulationParams>, resetMotion = false) => {
      setActivePresetId(null);
      setParams((prev) => {
        const next: SimulationParams = { ...prev, ...patch };
        if (next.muKinetic > next.muStatic) {
          next.muKinetic = next.muStatic;
        }
        if (resetMotion) {
          const fresh = createInitialState(next);
          setIsRunning(false);
          setSimState(fresh);
          lastSampleTimeRef.current = 0;
          setSamples([makeSample(fresh, next)]);
        } else {
          // Keep current position clamped inside new rampLength & refresh baseline if at t=0
          setSimState((curr) => {
            if (curr.time === 0) {
              const fresh = createInitialState(next);
              setSamples([makeSample(fresh, next)]);
              return fresh;
            }
            const clampedPos = Math.min(curr.position, next.rampLength);
            const updatedBase: SimulationState = { ...curr, position: clampedPos };
            const recalcForces = computeForces(next, updatedBase);
            return {
              ...updatedBase,
              initialMechanicalEnergy:
                recalcForces.mechanicalTotal +
                curr.frictionEnergyLoss +
                curr.impactEnergyLoss -
                curr.externalWork,
            };
          });
        }
        return next;
      });
    },
    []
  );

  const handleSelectPreset = useCallback((preset: ScenarioPreset) => {
    const next: SimulationParams = { ...DEFAULT_PARAMS, ...preset.params };
    setParams(next);
    setActivePresetId(preset.id);
    const fresh = createInitialState(next);
    setIsRunning(false);
    setSimState(fresh);
    lastSampleTimeRef.current = 0;
    setSamples([makeSample(fresh, next)]);
  }, []);

  const handleStep = useCallback(() => {
    setIsRunning(false);
    setSimState((curr) => {
      const next = stepSimulation(paramsRef.current, curr, 0.05);
      setSamples((prev) => [...prev.slice(-399), makeSample(next, paramsRef.current)]);
      lastSampleTimeRef.current = next.time;
      return next;
    });
  }, []);

  // Main 60fps requestAnimationFrame loop
  useEffect(() => {
    if (!isRunning) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const realDt = Math.min((now - lastTs) / 1000, 0.05); // clamp dt on tab switch
      lastTs = now;

      // Hold physics stepping while user drags m1, then resume seamlessly on drop!
      if (!isDraggingBlockRef.current) {
        const simDt = realDt * timeScaleRef.current;

        setSimState((curr) => {
          const next = stepSimulation(paramsRef.current, curr, simDt);
          if (next.time - lastSampleTimeRef.current >= 0.03) {
            lastSampleTimeRef.current = next.time;
            setSamples((prev) => [
              ...prev.slice(-450),
              makeSample(next, paramsRef.current),
            ]);
          }
          return next;
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isRunning]);

  // Keyboard shortcuts: Space (Play/Pause), R (Reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsRunning((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        resetSimulation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetSimulation]);

  // Interactive Canvas drag handlers:
  // If simulation is running (or already past t=0), dragging m1 repositions it live
  // and seamlessly continues physics from the drop point when released!
  const handleDragPositionStart = useCallback(() => {
    isDraggingBlockRef.current = true;
  }, []);

  const handleDragPosition = useCallback((newPosition: number) => {
    const p = paramsRef.current;

    // Before simulation starts (t = 0 and paused): cleanly update initialPosition s0
    if (!isRunningRef.current && simTimeRef.current === 0) {
      const nextParams = { ...p, initialPosition: newPosition };
      setActivePresetId(null);
      setParams(nextParams);
      const fresh = createInitialState(nextParams);
      setSimState(fresh);
      setSamples([makeSample(fresh, nextParams)]);
      return;
    }

    // While running or paused mid-simulation: move block smoothly with pointer,
    // rotate pulley proportionally, zero velocity (held by hand), and start a fresh
    // energy accounting baseline from the new drop position (no stale friction/impact!).
    setSimState((curr) => {
      const deltaS = newPosition - curr.position;
      const r = Math.max(0.01, p.pulleyRadius);
      const moved: SimulationState = {
        ...curr,
        position: newPosition,
        velocity: 0,
        pulleyAngle: p.pulleyEnabled ? curr.pulleyAngle + deltaS / r : curr.pulleyAngle,
        frictionEnergyLoss: 0,
        impactEnergyLoss: 0,
        externalWork: 0,
        trail: [newPosition],
      };
      const recalc = computeForces(p, moved);
      return {
        ...moved,
        initialMechanicalEnergy: recalc.mechanicalTotal,
      };
    });
  }, []);

  const handleDragPositionEnd = useCallback(() => {
    isDraggingBlockRef.current = false;
  }, []);

  const handleDragAngle = useCallback(
    (newAngleDeg: number) => {
      handleUpdateParams({ angleDeg: newAngleDeg }, false);
    },
    [handleUpdateParams]
  );

  const handleChatAction = useCallback(
    (action: ChatAction) => {
      if (action.params) {
        handleUpdateParams(action.params, action.playback === 'reset');
      }
      if (action.playback === 'play') {
        setIsRunning(true);
      } else if (action.playback === 'pause') {
        setIsRunning(false);
      } else if (action.playback === 'reset' && !action.params) {
        resetSimulation();
      }
    },
    [handleUpdateParams, resetSimulation]
  );

  return (
    <div className="relative flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      {/* Ambient Liquid Glass Mesh Background */}
      <div className="ambient-mesh" aria-hidden="true" />

      {/* Top Navigation */}
      <HeaderBar
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        visibility={visibility}
        onChangeVisibility={setVisibility}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen((o) => !o)}
      />

      {/* Main Responsive Workspace */}
      <main className="relative z-10 flex flex-1 flex-col gap-3 px-3 pb-4 lg:min-h-0 lg:flex-row lg:px-5">
        {/* Left/Center Visual Column: Hero Canvas + Collapsible Bottom Insights */}
        <div className="flex flex-col gap-2.5 lg:min-h-0 lg:flex-1 lg:gap-3">
          {/* Interactive Liquid-Glass Physics Stage */}
          <div className="liquid-glass relative h-[350px] w-full overflow-hidden rounded-3xl sm:h-[440px] lg:h-auto lg:min-h-0 lg:flex-1">
            <SimulationCanvas
              params={params}
              state={simState}
              forces={forces}
              visibility={visibility}
              theme={theme}
              onDragPositionStart={handleDragPositionStart}
              onDragPosition={handleDragPosition}
              onDragPositionEnd={handleDragPositionEnd}
              onDragAngle={handleDragAngle}
            />
            <PlaybackHud
              params={params}
              state={simState}
              forces={forces}
              visibility={visibility}
              isRunning={isRunning}
              timeScale={timeScale}
              onTogglePlay={() => setIsRunning((r) => !r)}
              onReset={() => resetSimulation()}
              onStep={handleStep}
              onChangeTimeScale={setTimeScale}
            />
          </div>

          {/* Mobile-only Playback Bar directly below canvas (keeps canvas 100% unobstructed!) */}
          <MobilePlaybackBar
            time={simState.time}
            isRunning={isRunning}
            timeScale={timeScale}
            onTogglePlay={() => setIsRunning((r) => !r)}
            onReset={() => resetSimulation()}
            onStep={handleStep}
            onChangeTimeScale={setTimeScale}
          />

          {/* Collapsible Theoretical Dock (Collapsed by Default!) */}
          <CollapsibleInsightsDock
            params={params}
            state={simState}
            forces={forces}
            samples={samples}
          />
        </div>

        {/* Right Parameter Sidebar */}
        <div className="w-full shrink-0 lg:h-full lg:w-[348px] xl:w-[372px]">
          <ControlPanel params={params} onUpdateParams={handleUpdateParams} />
        </div>
      </main>

      {/* Collapsible Floating Liquid-Glass Physics Tutor */}
      <PhysicsChatWidget
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        params={params}
        state={simState}
        forces={forces}
        onApplyAction={handleChatAction}
      />
    </div>
  );
};

export default App;
