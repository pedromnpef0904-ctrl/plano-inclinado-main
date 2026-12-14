import React, { useEffect, useRef, useState } from 'react';
import { clamp, degToRad } from '../physics/engine';
import type {
  ForceBreakdown,
  SimulationParams,
  SimulationState,
  VectorVisibility,
} from '../physics/types';

interface SimulationCanvasProps {
  params: SimulationParams;
  state: SimulationState;
  forces: ForceBreakdown;
  visibility: VectorVisibility;
  theme: 'dark' | 'light';
  onDragPositionStart?: () => void;
  onDragPosition: (newPosition: number) => void;
  onDragPositionEnd?: () => void;
  onDragAngle: (newAngleDeg: number) => void;
}

interface Palette {
  grid: string;
  gridMajor: string;
  rampFillTop: string;
  rampFillBottom: string;
  rampStroke: string;
  rampSurface: string;
  benchFill: string;
  benchStroke: string;
  textPrimary: string;
  textMuted: string;
  labelBg: string;
  labelBorder: string;
  rope: string;
  ropeHighlight: string;
  pulleyRim: string;
  pulleyBody: string;
  pulleySpoke: string;
  block1Fill: string;
  block1Glow: string;
  block1Stroke: string;
  block2Fill: string;
  block2Glow: string;
  block2Stroke: string;
  vecWeight: string;
  vecComp: string;
  vecNormal: string;
  vecFriction: string;
  vecTension: string;
  vecResultant: string;
  vecExternal: string;
  protractorFill: string;
  protractorStroke: string;
  handleGlow: string;
}

const DARK_PALETTE: Palette = {
  grid: 'rgba(148, 163, 184, 0.065)',
  gridMajor: 'rgba(148, 163, 184, 0.14)',
  rampFillTop: 'rgba(30, 41, 59, 0.72)',
  rampFillBottom: 'rgba(15, 23, 42, 0.88)',
  rampStroke: 'rgba(148, 163, 184, 0.34)',
  rampSurface: 'rgba(56, 189, 248, 0.55)',
  benchFill: 'rgba(15, 23, 42, 0.78)',
  benchStroke: 'rgba(148, 163, 184, 0.24)',
  textPrimary: '#f8fafc',
  textMuted: '#94a3b8',
  labelBg: 'rgba(7, 11, 24, 0.82)',
  labelBorder: 'rgba(255, 255, 255, 0.16)',
  rope: '#c084fc',
  ropeHighlight: '#e9d5ff',
  pulleyRim: '#e2e8f0',
  pulleyBody: 'rgba(30, 41, 59, 0.92)',
  pulleySpoke: '#38bdf8',
  block1Fill: 'rgba(6, 182, 212, 0.34)',
  block1Glow: 'rgba(34, 211, 238, 0.45)',
  block1Stroke: '#22d3ee',
  block2Fill: 'rgba(244, 63, 94, 0.34)',
  block2Glow: 'rgba(251, 113, 133, 0.45)',
  block2Stroke: '#fb7185',
  vecWeight: '#fbbf24',
  vecComp: '#fde68a',
  vecNormal: '#34d399',
  vecFriction: '#fb923c',
  vecTension: '#c084fc',
  vecResultant: '#a3e635',
  vecExternal: '#38bdf8',
  protractorFill: 'rgba(34, 211, 238, 0.14)',
  protractorStroke: '#22d3ee',
  handleGlow: 'rgba(34, 211, 238, 0.5)',
};

const LIGHT_PALETTE: Palette = {
  grid: 'rgba(15, 23, 42, 0.055)',
  gridMajor: 'rgba(15, 23, 42, 0.12)',
  rampFillTop: 'rgba(255, 255, 255, 0.85)',
  rampFillBottom: 'rgba(226, 232, 240, 0.88)',
  rampStroke: 'rgba(15, 23, 42, 0.22)',
  rampSurface: 'rgba(8, 145, 178, 0.65)',
  benchFill: 'rgba(226, 232, 240, 0.72)',
  benchStroke: 'rgba(15, 23, 42, 0.16)',
  textPrimary: '#0f172a',
  textMuted: '#475569',
  labelBg: 'rgba(255, 255, 255, 0.90)',
  labelBorder: 'rgba(15, 23, 42, 0.14)',
  rope: '#9333ea',
  ropeHighlight: '#d8b4fe',
  pulleyRim: '#334155',
  pulleyBody: 'rgba(255, 255, 255, 0.94)',
  pulleySpoke: '#0891b2',
  block1Fill: 'rgba(8, 145, 178, 0.24)',
  block1Glow: 'rgba(8, 145, 178, 0.30)',
  block1Stroke: '#0891b2',
  block2Fill: 'rgba(225, 29, 72, 0.22)',
  block2Glow: 'rgba(225, 29, 72, 0.28)',
  block2Stroke: '#e11d48',
  vecWeight: '#d97706',
  vecComp: '#b45309',
  vecNormal: '#059669',
  vecFriction: '#ea580c',
  vecTension: '#9333ea',
  vecResultant: '#4d7c0f',
  vecExternal: '#0284c7',
  protractorFill: 'rgba(8, 145, 178, 0.14)',
  protractorStroke: '#0891b2',
  handleGlow: 'rgba(8, 145, 178, 0.4)',
};

interface SceneLayout {
  pxPerMeter: number;
  originX: number;
  originY: number;
  blockW: number;
  blockH: number;
  block2Size: number;
  pulleyR: number;
  padStart: number;
  padEnd: number;
  ux: number;
  uy: number; // math coords (+y up)
  nx: number;
  ny: number;
  pulleyCx: number;
  pulleyCy: number;
  block1WorldX: number;
  block1WorldY: number;
  block2WorldX: number;
  block2WorldY: number;
  topVertexX: number;
  topVertexY: number;
  toScreen: (wx: number, wy: number) => { x: number; y: number };
  toWorld: (sx: number, sy: number) => { x: number; y: number };
}

function computeLayout(
  width: number,
  height: number,
  params: SimulationParams,
  state: SimulationState
): SceneLayout {
  const rad = degToRad(params.angleDeg);
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const nx = -Math.sin(rad);
  const ny = Math.cos(rad);

  const L = params.rampLength;
  const baseScale = L * 0.11;
  // Subtle mass-dependent visual sizing (cube-root so 0.5kg..50kg stays crisp)
  const m1Factor = clamp(Math.cbrt(params.mass1 / 5), 0.72, 1.48);
  const m2Factor = clamp(Math.cbrt(params.mass2 / 5), 0.72, 1.48);

  const blockW = baseScale * 1.15 * m1Factor;
  const blockH = baseScale * 0.78 * m1Factor;
  const block2Size = baseScale * 0.88 * m2Factor;

  const pulleyR = params.realPulley
    ? clamp(params.pulleyRadius * 1.6, baseScale * 0.34, baseScale * 0.68)
    : baseScale * 0.42;

  const padStart = blockW * 0.65;
  const padEnd = blockW * 0.65 + pulleyR * 0.45;
  // Base vertex sits exactly at world (0, 0) on the ground; usable track [0, L] starts at padStart up the ramp
  const sPulley = padStart + L + padEnd;

  // Exact tangent geometry: rope from center of block1 (height blockH/2 above ramp)
  // meets pulley rim at tangent point sPulley*u + (blockH/2)*n
  const ropeOffset = blockH * 0.5;
  const pulleyCx = sPulley * ux + (ropeOffset - pulleyR) * nx;
  const pulleyCy = sPulley * uy + (ropeOffset - pulleyR) * ny;

  const topVertexX = sPulley * ux;
  const topVertexY = sPulley * uy;

  const block1Dist = padStart + state.position;
  const block1WorldX = block1Dist * ux + (blockH * 0.5) * nx;
  const block1WorldY = block1Dist * uy + (blockH * 0.5) * ny;

  const dropClearance = pulleyR + block2Size * 0.85;
  const block2WorldX = pulleyCx + pulleyR;
  const block2WorldY = pulleyCy - (dropClearance + state.position);

  const isNarrow = width < 640;

  // Bounding box in world coordinates so the full motion range is ALWAYS visible
  // without wasting dead margin around the ramp (especially on mobile screens)
  const minWorldX = isNarrow ? -blockW * 0.15 : -blockW * 0.65;
  const maxWorldX = params.pulleyEnabled
    ? pulleyCx + pulleyR + block2Size * (isNarrow ? 0.8 : 1.35)
    : topVertexX + blockW * (isNarrow ? 0.25 : 0.85);

  const lowestCounterweightY = params.pulleyEnabled
    ? pulleyCy - (dropClearance + L + block2Size * 0.6)
    : -0.15;
  const minWorldY = params.pulleyEnabled
    ? Math.min(-0.25, lowestCounterweightY)
    : -0.15;
  const maxWorldY = params.pulleyEnabled
    ? Math.max(topVertexY + blockH * 1.15, pulleyCy + pulleyR + blockH * 0.85) + blockH * 0.15
    : topVertexY + blockH * (isNarrow ? 0.95 : 1.6);

  const worldW = Math.max(1, maxWorldX - minWorldX);
  const worldH = Math.max(1, maxWorldY - minWorldY);

  // On mobile, playback bar sits below the canvas container so padBottom is minimal!
  const padLeft = isNarrow ? 8 : 32;
  const padRight = isNarrow ? 8 : 32;
  const padTop = isNarrow ? 70 : 74;
  const padBottom = isNarrow ? 12 : 76;

  const availW = Math.max(120, width - padLeft - padRight);
  const availH = Math.max(120, height - padTop - padBottom);

  const pxPerMeter = Math.min(availW / worldW, availH / worldH);

  const usedW = worldW * pxPerMeter;
  const usedH = worldH * pxPerMeter;

  const offsetX = padLeft + (availW - usedW) * 0.5;
  // On mobile without pulley, anchor the ramp base flush near the bottom edge (zero dead space!)
  const verticalBias = !params.pulleyEnabled ? (isNarrow ? 1.0 : 0.62) : isNarrow ? 0.65 : 0.52;
  const offsetY = padTop + (availH - usedH) * verticalBias;

  const originX = offsetX - minWorldX * pxPerMeter;
  const originY = offsetY + maxWorldY * pxPerMeter;

  const toScreen = (wx: number, wy: number) => ({
    x: originX + wx * pxPerMeter,
    y: originY - wy * pxPerMeter,
  });

  const toWorld = (sx: number, sy: number) => ({
    x: (sx - originX) / pxPerMeter,
    y: (originY - sy) / pxPerMeter,
  });

  return {
    pxPerMeter,
    originX,
    originY,
    blockW,
    blockH,
    block2Size,
    pulleyR,
    padStart,
    padEnd,
    ux,
    uy,
    nx,
    ny,
    pulleyCx,
    pulleyCy,
    block1WorldX,
    block1WorldY,
    block2WorldX,
    block2WorldY,
    topVertexX,
    topVertexY,
    toScreen,
    toWorld,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawForceArrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  dirX: number, // screen unit vector
  dirY: number,
  lengthPx: number,
  color: string,
  label: string,
  palette: Palette,
  options?: { dashed?: boolean; lineWidth?: number; labelOffsetPx?: number; perpShiftPx?: number }
) {
  if (lengthPx < 6) return;
  const dashed = options?.dashed ?? false;
  const lineWidth = options?.lineWidth ?? 2.6;
  const perpShift = options?.perpShiftPx ?? 0;

  // Optional subtle perpendicular shift so parallel vectors don't completely overlap
  const px = -dirY * perpShift;
  const py = dirX * perpShift;

  const sx = startX + px;
  const sy = startY + py;
  const ex = sx + dirX * lengthPx;
  const ey = sy + dirY * lengthPx;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = dashed ? 4 : 10;

  if (dashed) {
    ctx.setLineDash([5, 4]);
  }

  const headLen = Math.min(11, Math.max(7, lengthPx * 0.28));
  const shaftEndX = ex - dirX * (headLen * 0.7);
  const shaftEndY = ey - dirY * (headLen * 0.7);

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(shaftEndX, shaftEndY);
  ctx.stroke();

  // Arrowhead
  ctx.setLineDash([]);
  const angle = Math.atan2(dirY, dirX);
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(
    ex - headLen * Math.cos(angle - Math.PI / 6.5),
    ey - headLen * Math.sin(angle - Math.PI / 6.5)
  );
  ctx.lineTo(
    ex - headLen * Math.cos(angle + Math.PI / 6.5),
    ey - headLen * Math.sin(angle + Math.PI / 6.5)
  );
  ctx.closePath();
  ctx.fill();

  // Compact symbol-only badge near arrow tip (numeric values live cleanly in the HUD)
  ctx.shadowBlur = 0;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  const metrics = ctx.measureText(label);
  const padX = 5;
  const pillW = Math.max(20, metrics.width + padX * 2);
  const pillH = 18;
  const labelDist = options?.labelOffsetPx ?? 14;
  const lx = ex + dirX * labelDist;
  const ly = ey + dirY * labelDist;

  drawRoundedRect(ctx, lx - pillW / 2, ly - pillH / 2, pillW, pillH, 6);
  ctx.fillStyle = palette.labelBg;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, lx, ly + 0.5);

  ctx.restore();
}

export const SimulationCanvas: React.FC<SimulationCanvasProps> = ({
  params,
  state,
  forces,
  visibility,
  theme,
  onDragPositionStart,
  onDragPosition,
  onDragPositionEnd,
  onDragAngle,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layoutRef = useRef<SceneLayout | null>(null);
  const [dragMode, setDragMode] = useState<'none' | 'block' | 'angle'>('none');
  const [hoverTarget, setHoverTarget] = useState<'none' | 'block' | 'angle'>('none');
  const [size, setSize] = useState({ width: 800, height: 520 });

  // Track container resize cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        const nextW = Math.round(rect.width);
        const nextH = Math.round(rect.height);
        setSize((prev) =>
          prev.width === nextW && prev.height === nextH
            ? prev
            : { width: nextW, height: nextH }
        );
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Main high-DPI Canvas render pass
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = size;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const palette = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
    const layout = computeLayout(width, height, params, state);
    layoutRef.current = layout;

    const { toScreen, pxPerMeter, ux, uy, nx, ny } = layout;

    // 1. Subtle metric blueprint grid
    if (visibility.showGrid) {
      const meterStep = pxPerMeter < 26 ? 2 : 1;
      const topLeft = layout.toWorld(0, 0);
      const bottomRight = layout.toWorld(width, height);
      const startX = Math.floor(topLeft.x / meterStep) * meterStep;
      const endX = Math.ceil(bottomRight.x / meterStep) * meterStep;
      const startY = Math.floor(bottomRight.y / meterStep) * meterStep;
      const endY = Math.ceil(topLeft.y / meterStep) * meterStep;

      ctx.save();
      for (let gx = startX; gx <= endX; gx += meterStep) {
        const sx = toScreen(gx, 0).x;
        ctx.strokeStyle = gx % (meterStep * 5) === 0 ? palette.gridMajor : palette.grid;
        ctx.lineWidth = gx === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
        ctx.stroke();
      }
      for (let gy = startY; gy <= endY; gy += meterStep) {
        const sy = toScreen(0, gy).y;
        ctx.strokeStyle = gy % (meterStep * 5) === 0 ? palette.gridMajor : palette.grid;
        ctx.lineWidth = gy === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Lab Bench / Ground Platform (extends up to the right edge before counterweight drop)
    const benchLeftScreen = toScreen(layout.toWorld(0, 0).x, 0);
    const rampBaseLeft = toScreen(-layout.padStart * ux - 0.35, 0);
    const rampBaseRightX = params.pulleyEnabled
      ? layout.pulleyCx + layout.pulleyR * 0.12
      : layout.topVertexX + 0.6;
    const benchRightScreen = toScreen(rampBaseRightX, 0);
    const benchTopY = toScreen(0, 0).y;

    ctx.save();
    const benchGrad = ctx.createLinearGradient(0, benchTopY, 0, height);
    benchGrad.addColorStop(0, palette.benchFill);
    benchGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = benchGrad;

    if (params.pulleyEnabled) {
      // Sleek elevated optical lab table with crisp vertical drop on the right
      const benchW = Math.max(40, benchRightScreen.x - benchLeftScreen.x);
      ctx.fillRect(benchLeftScreen.x, benchTopY, benchW, height - benchTopY);
      ctx.strokeStyle = palette.benchStroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(benchLeftScreen.x, benchTopY);
      ctx.lineTo(benchRightScreen.x, benchTopY);
      ctx.lineTo(benchRightScreen.x, height);
      ctx.stroke();
    } else {
      ctx.fillRect(0, benchTopY, width, height - benchTopY);
      ctx.strokeStyle = palette.benchStroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, benchTopY);
      ctx.lineTo(width, benchTopY);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Inclined Plane Geometry (Exact right triangle anchored at (0, 0) on y = 0)
    const rampStart = toScreen(0, 0);
    const rampEnd = toScreen(layout.topVertexX, layout.topVertexY);
    const rampRightFoot = toScreen(layout.topVertexX, 0);
    const rampLeftFoot = rampStart;

    ctx.save();
    const wedgeGrad = ctx.createLinearGradient(rampStart.x, rampEnd.y, rampEnd.x, rampRightFoot.y);
    wedgeGrad.addColorStop(0, palette.rampFillTop);
    wedgeGrad.addColorStop(1, palette.rampFillBottom);

    if (params.angleDeg > 0.5) {
      ctx.beginPath();
      ctx.moveTo(rampLeftFoot.x, rampLeftFoot.y);
      ctx.lineTo(rampEnd.x, rampEnd.y);
      ctx.lineTo(rampRightFoot.x, rampRightFoot.y);
      ctx.closePath();
      ctx.fillStyle = wedgeGrad;
      ctx.fill();
      ctx.strokeStyle = palette.rampStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      // Horizontal bench top rail at 0°
      const railH = Math.max(10, layout.blockH * 0.25 * pxPerMeter);
      ctx.fillStyle = wedgeGrad;
      ctx.fillRect(rampLeftFoot.x, rampLeftFoot.y, rampRightFoot.x - rampLeftFoot.x, railH);
      ctx.strokeStyle = palette.rampStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rampLeftFoot.x, rampLeftFoot.y, rampRightFoot.x - rampLeftFoot.x, railH);
    }

    // Glowing active ramp track surface (strictly collinear with hypotenuse!)
    const s0Pt = toScreen(layout.padStart * ux, layout.padStart * uy);
    const sLPt = toScreen(
      (layout.padStart + params.rampLength) * ux,
      (layout.padStart + params.rampLength) * uy
    );
    ctx.beginPath();
    ctx.moveTo(rampStart.x, rampStart.y);
    ctx.lineTo(rampEnd.x, rampEnd.y);
    // Color intensity shifts from icy cyan (low mu) to warm amber-orange (high mu)
    const muNorm = clamp(params.muStatic / 0.9, 0, 1);
    const surfR = Math.round(34 + muNorm * 217);
    const surfG = Math.round(211 - muNorm * 85);
    const surfB = Math.round(238 - muNorm * 185);
    ctx.strokeStyle = `rgba(${surfR}, ${surfG}, ${surfB}, 0.85)`;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle friction micro-hatch ticks along underside of track when friction > 0
    if (params.muStatic > 0.01) {
      const tickSpacing = Math.max(8, 22 - muNorm * 12);
      const trackLenPx = Math.hypot(rampEnd.x - rampStart.x, rampEnd.y - rampStart.y);
      const count = Math.floor(trackLenPx / tickSpacing);
      ctx.strokeStyle = `rgba(${surfR}, ${surfG}, ${surfB}, ${0.2 + muNorm * 0.35})`;
      ctx.lineWidth = 1;
      for (let i = 1; i < count; i++) {
        const frac = i / count;
        const tx = rampStart.x + (rampEnd.x - rampStart.x) * frac;
        const ty = rampStart.y + (rampEnd.y - rampStart.y) * frac;
        // Normal pointing into ramp in screen coords is (-nx, ny)
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - nx * 6 - ux * 3, ty + ny * 6 + uy * 3);
        ctx.stroke();
      }
    }

    // Meter ruler ticks along [0, L]
    const rulerStep = params.rampLength <= 6 ? 1 : params.rampLength <= 15 ? 2 : 5;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let m = 0; m <= params.rampLength + 1e-6; m += rulerStep) {
      const d = layout.padStart + m;
      const pt = toScreen(d * ux, d * uy);
      const tickEnd = toScreen(d * ux - nx * 0.16, d * uy - ny * 0.16);
      const lblPt = toScreen(d * ux - nx * 0.38, d * uy - ny * 0.38);
      ctx.strokeStyle = palette.rampStroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(tickEnd.x, tickEnd.y);
      ctx.stroke();
      if (params.angleDeg > 8 || m % (rulerStep * 2) === 0 || m === params.rampLength) {
        ctx.fillText(`${m}m`, lblPt.x, lblPt.y);
      }
    }

    // End bumper stops at s = 0 and s = L
    const drawStop = (pt: { x: number; y: number }) => {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(-degToRad(params.angleDeg));
      ctx.fillStyle = palette.rampStroke;
      ctx.fillRect(-2, -7, 4, 7);
      ctx.restore();
    };
    drawStop(s0Pt);
    drawStop(sLPt);
    ctx.restore();

    // 4. Angle Protractor Arc at base vertex
    if (params.angleDeg >= 1) {
      const arcR = Math.min(56, Math.max(30, params.rampLength * pxPerMeter * 0.18));
      const vertex = rampLeftFoot;
      const rad = degToRad(params.angleDeg);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(vertex.x, vertex.y);
      ctx.arc(vertex.x, vertex.y, arcR, 0, -rad, true);
      ctx.closePath();
      ctx.fillStyle = palette.protractorFill;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(vertex.x, vertex.y, arcR, 0, -rad, true);
      ctx.strokeStyle = palette.protractorStroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      const midAngle = -rad * 0.5;
      const labelR = arcR + 22;
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.protractorStroke;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `${params.angleDeg.toFixed(1)}°`,
        vertex.x + Math.cos(midAngle) * labelR,
        vertex.y + Math.sin(midAngle) * labelR
      );
      ctx.restore();
    }

    // Interactive Angle Drag Handle at upper corner (when pulley disabled or slightly inset)
    const angleHandlePos = rampEnd;
    ctx.save();
    ctx.beginPath();
    ctx.arc(
      angleHandlePos.x,
      angleHandlePos.y,
      hoverTarget === 'angle' || dragMode === 'angle' ? 11 : 8,
      0,
      Math.PI * 2
    );
    ctx.fillStyle =
      hoverTarget === 'angle' || dragMode === 'angle'
        ? palette.protractorStroke
        : palette.labelBg;
    ctx.shadowColor = palette.handleGlow;
    ctx.shadowBlur = hoverTarget === 'angle' || dragMode === 'angle' ? 16 : 6;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.protractorStroke;
    ctx.stroke();
    ctx.restore();

    // 5. Subtle Motion Trail along ramp
    if (visibility.showTrail && state.trail.length > 1) {
      ctx.save();
      for (let i = 0; i < state.trail.length; i++) {
        const d = layout.padStart + state.trail[i];
        const alpha = ((i + 1) / state.trail.length) * 0.45;
        const p = toScreen(
          d * ux + (layout.blockH * 0.5) * nx,
          d * uy + (layout.blockH * 0.5) * ny
        );
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle =
          theme === 'dark'
            ? `rgba(34, 211, 238, ${alpha})`
            : `rgba(8, 145, 178, ${alpha})`;
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Pulley + Taut Rope + Hanging Counterweight (m2)
    const block1Center = toScreen(layout.block1WorldX, layout.block1WorldY);
    const block2Center = toScreen(layout.block2WorldX, layout.block2WorldY);
    const pulleyCenter = toScreen(layout.pulleyCx, layout.pulleyCy);
    const pulleyRPx = layout.pulleyR * pxPerMeter;

    if (params.pulleyEnabled) {
      const tangentRamp = toScreen(
        layout.pulleyCx + layout.pulleyR * nx,
        layout.pulleyCy + layout.pulleyR * ny
      );
      const tangentVert = toScreen(layout.pulleyCx + layout.pulleyR, layout.pulleyCy);

      // Bracket arm connecting ramp top corner to pulley axle
      ctx.save();
      ctx.strokeStyle = palette.rampStroke;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rampEnd.x, rampEnd.y);
      ctx.lineTo(pulleyCenter.x, pulleyCenter.y);
      ctx.stroke();
      ctx.restore();

      // Rope segments (glowing taut violet cord)
      ctx.save();
      ctx.strokeStyle = palette.rope;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = palette.rope;
      ctx.shadowBlur = 8;

      // Segment 1: Block 1 to pulley ramp tangent
      ctx.beginPath();
      ctx.moveTo(block1Center.x, block1Center.y);
      ctx.lineTo(tangentRamp.x, tangentRamp.y);
      ctx.stroke();

      // Segment 2: Pulley wrap arc (from ramp tangent clockwise to vertical tangent)
      // In screen coordinates (+y down):
      // Ramp tangent angle around pulley center is -(PI/2 + theta)
      // Vertical right tangent angle is 0
      const startArc = -(Math.PI / 2 + degToRad(params.angleDeg));
      ctx.beginPath();
      ctx.arc(pulleyCenter.x, pulleyCenter.y, pulleyRPx, startArc, 0, false);
      ctx.stroke();

      // Segment 3: Pulley vertical tangent down to counterweight m2
      ctx.beginPath();
      ctx.moveTo(tangentVert.x, tangentVert.y);
      ctx.lineTo(block2Center.x, block2Center.y - (layout.block2Size * pxPerMeter) * 0.5);
      ctx.stroke();
      ctx.restore();

      // Pulley Wheel with rotating spokes (visually shows angular rotation!)
      ctx.save();
      ctx.translate(pulleyCenter.x, pulleyCenter.y);
      ctx.rotate(state.pulleyAngle);

      // Outer rim
      ctx.beginPath();
      ctx.arc(0, 0, pulleyRPx, 0, Math.PI * 2);
      ctx.fillStyle = palette.pulleyBody;
      ctx.fill();
      ctx.lineWidth = params.realPulley ? 3.5 : 2.2;
      ctx.strokeStyle = params.realPulley ? palette.vecTension : palette.pulleyRim;
      ctx.stroke();

      // Inner groove ring (thicker hoop look if pulleyShape === 'hoop')
      if (params.realPulley && params.pulleyShape === 'hoop') {
        ctx.beginPath();
        ctx.arc(0, 0, pulleyRPx * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = palette.rampStroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // 4 rotating spokes
      const spokeCount = params.realPulley ? 6 : 4;
      ctx.strokeStyle = palette.pulleySpoke;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < spokeCount; i++) {
        const a = (i * Math.PI * 2) / spokeCount;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (pulleyRPx - 3), Math.sin(a) * (pulleyRPx - 3));
        ctx.stroke();
      }

      // Center axle pin
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, pulleyRPx * 0.18), 0, Math.PI * 2);
      ctx.fillStyle = palette.pulleyRim;
      ctx.fill();
      ctx.restore();

      // Hanging Counterweight Block 2 (m2)
      const b2Px = layout.block2Size * pxPerMeter;
      ctx.save();
      ctx.translate(block2Center.x, block2Center.y);

      // Attachment hook ring at top of m2
      ctx.beginPath();
      ctx.arc(0, -b2Px / 2 - 2, 4, 0, Math.PI * 2);
      ctx.strokeStyle = palette.block2Stroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      drawRoundedRect(ctx, -b2Px / 2, -b2Px / 2, b2Px, b2Px, 9);
      ctx.fillStyle = palette.block2Fill;
      ctx.shadowColor = palette.block2Glow;
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.block2Stroke;
      ctx.stroke();

      // Specular glass sheen inside block 2
      drawRoundedRect(ctx, -b2Px / 2 + 3, -b2Px / 2 + 3, b2Px - 6, b2Px * 0.38, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fill();

      // Label inside block 2
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('m₂', 0, -6);
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = palette.block2Stroke;
      ctx.fillText(`${params.mass2.toFixed(1)}kg`, 0, 9);
      ctx.restore();
    }

    // 7. Main Block 1 (m1) on Inclined Plane
    const b1W = layout.blockW * pxPerMeter;
    const b1H = layout.blockH * pxPerMeter;
    ctx.save();
    ctx.translate(block1Center.x, block1Center.y);
    ctx.rotate(-degToRad(params.angleDeg));

    drawRoundedRect(ctx, -b1W / 2, -b1H / 2, b1W, b1H, 9);
    ctx.fillStyle = palette.block1Fill;
    ctx.shadowColor = palette.block1Glow;
    ctx.shadowBlur = hoverTarget === 'block' || dragMode === 'block' ? 26 : 18;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = hoverTarget === 'block' || dragMode === 'block' ? 2.8 : 2;
    ctx.strokeStyle = palette.block1Stroke;
    ctx.stroke();

    // Specular liquid glass highlight along top edge of block 1
    drawRoundedRect(ctx, -b1W / 2 + 3, -b1H / 2 + 3, b1W - 6, b1H * 0.38, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();

    // Label inside block 1
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('m₁', 0, -6);
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.block1Stroke;
    ctx.fillText(`${params.mass1.toFixed(1)}kg`, 0, 9);
    ctx.restore();

    // 8. Real-Time Free Body Diagram (FBD) Force Vectors
    if (visibility.showVectors) {
      // Lock vector reference scale strictly to static scenario parameters so
      // direction reversals or boundary stops never cause arrows to jump/rescale.
      const maxRefForce = Math.max(
        params.mass1 * params.gravity,
        params.pulleyEnabled ? params.mass2 * params.gravity : 0,
        Math.abs(params.externalForce),
        10
      );
      const maxArrowPx = clamp(Math.min(width, height) * 0.21, 72, 132);
      const scaleForce = (magnitudeN: number) => {
        const absF = Math.abs(magnitudeN);
        if (absF < 0.05) return 0;
        const ratio = absF / maxRefForce;
        // Smooth power curve so small forces remain legible while staying proportional
        return clamp(Math.pow(ratio, 0.72) * maxArrowPx, 22, maxArrowPx * 1.25);
      };

      // Screen-space unit vectors (remember screen +Y is DOWN!)
      const upRampX = ux;
      const upRampY = -uy;
      const normalOutX = nx;
      const normalOutY = -ny;

      // Weight P1 (straight down: dir = (0, 1))
      drawForceArrow(
        ctx,
        block1Center.x,
        block1Center.y,
        0,
        1,
        scaleForce(forces.weight1),
        palette.vecWeight,
        'P₁',
        palette,
        { labelOffsetPx: 14 }
      );

      // Optional P1x & P1y dashed components
      if (visibility.showComponents && params.angleDeg > 0.5) {
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          -upRampX,
          -upRampY,
          scaleForce(forces.weight1Parallel),
          palette.vecComp,
          'Px',
          palette,
          { dashed: true, lineWidth: 1.9, perpShiftPx: -9, labelOffsetPx: 14 }
        );
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          -normalOutX,
          -normalOutY,
          scaleForce(forces.weight1Perp),
          palette.vecComp,
          'Py',
          palette,
          { dashed: true, lineWidth: 1.9, labelOffsetPx: 14 }
        );
      }

      // Normal Force N (perpendicular out of ramp)
      drawForceArrow(
        ctx,
        block1Center.x,
        block1Center.y,
        normalOutX,
        normalOutY,
        scaleForce(forces.normal),
        palette.vecNormal,
        'N',
        palette,
        { labelOffsetPx: 14 }
      );

      // Friction force fa (along +s or -s)
      if (Math.abs(forces.frictionForce) > 0.05) {
        const fDir = forces.frictionForce >= 0 ? 1 : -1;
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          upRampX * fDir,
          upRampY * fDir,
          scaleForce(forces.frictionForce),
          palette.vecFriction,
          'fₐ',
          palette,
          { perpShiftPx: 10, labelOffsetPx: 14 }
        );
      }

      // External force F_ext (if non-zero)
      if (Math.abs(params.externalForce) > 0.05) {
        const eDir = params.externalForce >= 0 ? 1 : -1;
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          upRampX * eDir,
          upRampY * eDir,
          scaleForce(params.externalForce),
          palette.vecExternal,
          'Fₑ',
          palette,
          { perpShiftPx: -16, labelOffsetPx: 14 }
        );
      }

      // Tension T1 on block 1 (always up ramp when pulley enabled)
      if (params.pulleyEnabled && forces.tension1 > 0.05) {
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          upRampX,
          upRampY,
          scaleForce(forces.tension1),
          palette.vecTension,
          params.realPulley ? 'T₁' : 'T',
          palette,
          { labelOffsetPx: 14 }
        );
      }

      // Resultant Force Fres on block 1 (optional toggle)
      if (visibility.showResultant && Math.abs(forces.netForce1) > 0.05) {
        const rDir = forces.netForce1 >= 0 ? 1 : -1;
        drawForceArrow(
          ctx,
          block1Center.x,
          block1Center.y,
          upRampX * rDir,
          upRampY * rDir,
          scaleForce(forces.netForce1),
          palette.vecResultant,
          'Fᵣ',
          palette,
          { lineWidth: 3.0, perpShiftPx: -18, labelOffsetPx: 15 }
        );
      }

      // Counterweight m2 forces: P2 (down) and T2 (up)
      if (params.pulleyEnabled) {
        drawForceArrow(
          ctx,
          block2Center.x,
          block2Center.y,
          0,
          1,
          scaleForce(forces.weight2),
          palette.vecWeight,
          'P₂',
          palette,
          { labelOffsetPx: 14 }
        );
        if (forces.tension2 > 0.05) {
          drawForceArrow(
            ctx,
            block2Center.x,
            block2Center.y,
            0,
            -1,
            scaleForce(forces.tension2),
            palette.vecTension,
            params.realPulley ? 'T₂' : 'T',
            palette,
            { labelOffsetPx: 14 }
          );
        }
      }
    }

    // Center dot on block 1
    ctx.save();
    ctx.beginPath();
    ctx.arc(block1Center.x, block1Center.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = palette.textPrimary;
    ctx.fill();
    ctx.restore();

    void rampBaseLeft;
  }, [size, params, state, forces, visibility, theme, hoverTarget, dragMode]);

  // Direct pointer manipulation on canvas (drag m1 along ramp or drag angle handle)
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const hitTest = (sx: number, sy: number): 'block' | 'angle' | 'none' => {
    const layout = layoutRef.current;
    if (!layout) return 'none';
    const blockScreen = layout.toScreen(layout.block1WorldX, layout.block1WorldY);
    const hitRadiusBlock = Math.max(30, layout.blockW * layout.pxPerMeter * 0.7);
    if (Math.hypot(sx - blockScreen.x, sy - blockScreen.y) <= hitRadiusBlock) {
      return 'block';
    }
    const handleScreen = layout.toScreen(layout.topVertexX, layout.topVertexY);
    if (Math.hypot(sx - handleScreen.x, sy - handleScreen.y) <= 26) {
      return 'angle';
    }
    return 'none';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    const target = hitTest(pt.x, pt.y);
    if (target !== 'none') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragMode(target);
      if (target === 'block') {
        onDragPositionStart?.();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    const layout = layoutRef.current;
    if (!layout) return;

    if (dragMode === 'none') {
      setHoverTarget(hitTest(pt.x, pt.y));
      return;
    }

    const world = layout.toWorld(pt.x, pt.y);
    if (dragMode === 'block') {
      // Project world point onto ramp axis u (offset by padStart from (0,0) base vertex)
      const projectedS = world.x * layout.ux + world.y * layout.uy - layout.padStart;
      const clampedS = Math.round(clamp(projectedS, 0, params.rampLength) * 20) / 20;
      onDragPosition(clampedS);
    } else if (dragMode === 'angle') {
      const dx = Math.max(0.2, world.x);
      const dy = Math.max(0, world.y);
      const angleDeg = clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 85);
      onDragAngle(Math.round(angleDeg * 2) / 2);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragMode !== 'none') {
      const prevMode = dragMode;
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragMode('none');
      if (prevMode === 'block') {
        onDragPositionEnd?.();
      }
    }
  };

  const cursorClass =
    dragMode !== 'none'
      ? 'cursor-grabbing'
      : hoverTarget !== 'none'
        ? 'cursor-grab'
        : 'cursor-default';

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (dragMode === 'none') setHoverTarget('none');
        }}
        className={`block h-full w-full touch-none ${cursorClass}`}
      />
      {/* Subtle interactive hint */}
      <div className="pointer-events-none absolute bottom-3 right-4 hidden text-[11px] text-[var(--text-muted)] opacity-75 sm:block">
        Arraste <span className="font-semibold text-[var(--accent-cyan)]">m₁</span> na rampa ou a quina para ajustar θ
      </div>
    </div>
  );
};
