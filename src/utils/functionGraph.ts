/** Hình vẽ của đồ thị y = f(x) (hệ trục + đường cong), dùng chung cho bảng vẽ và xuất SVG / TikZ */
import type { FunctionElement, GeoElement } from '../types/geometry';
import { compileExpression } from './expression';

export interface Tick {
  value: number;
  x: number;
  y: number;
}

export interface GraphGeometry {
  /** Mỗi mảng [x1, y1, x2, y2, ...] là một nhánh liền của đồ thị */
  branches: number[][];
  endpoints: { x: number; y: number }[];
  axes: null | {
    left: number;
    right: number;
    top: number;
    bottom: number;
    xTicks: Tick[];
    yTicks: Tick[];
  };
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Giá trị lớn hơn mức này (đơn vị) coi như vượt khỏi hình */
const LIMIT = 30;
const STEPS = 240;

function sample(el: FunctionElement) {
  const fn = compileExpression(el.expr);
  const branches: number[][] = [];
  let yMin = 0;
  let yMax = 0;
  if (fn && el.xMax > el.xMin) {
    let current: number[] = [];
    let previous = 0;
    for (let i = 0; i <= STEPS; i++) {
      const x = el.xMin + (i * (el.xMax - el.xMin)) / STEPS;
      const y = fn(x);
      const ok = Number.isFinite(y) && Math.abs(y) <= LIMIT;
      // Nhảy đột ngột đổi dấu = đi qua tiệm cận đứng → ngắt nét
      const jump = current.length > 0 && Math.abs(y - previous) > LIMIT / 3 && y * previous < 0;
      if ((!ok || jump) && current.length) {
        branches.push(current);
        current = [];
      }
      if (ok) {
        current.push(el.ox + x * el.unit, el.oy - y * el.unit);
        previous = y;
        yMin = Math.min(yMin, y);
        yMax = Math.max(yMax, y);
      }
    }
    if (current.length) branches.push(current);
  }
  return { branches, yMin, yMax };
}

/**
 * Các đồ thị chung gốc tọa độ dùng chung một hệ trục, do đồ thị đầu tiên (đang hiện, có trục) vẽ.
 */
export function graphGeometry(el: FunctionElement, elements: GeoElement[]): GraphGeometry {
  const own = sample(el);
  const sameOrigin = elements.filter(
    (e): e is FunctionElement => e.type === 'function' && !e.hidden && Math.hypot(e.ox - el.ox, e.oy - el.oy) < 2.5,
  );
  const owner = sameOrigin.find((e) => e.showAxes);

  let axes: GraphGeometry['axes'] = null;
  if (owner?.id === el.id) {
    let xLo = -2;
    let xHi = 2;
    let yLo = -1.5;
    let yHi = 2;
    for (const other of sameOrigin) {
      const s = other.id === el.id ? own : sample(other);
      const k = other.unit / el.unit;
      xLo = Math.min(xLo, other.xMin * k);
      xHi = Math.max(xHi, other.xMax * k);
      yLo = Math.min(yLo, s.yMin * k);
      yHi = Math.max(yHi, s.yMax * k);
    }
    const x0 = Math.floor(xLo - 0.8);
    const x1 = Math.ceil(xHi + 0.8);
    const y0 = Math.floor(yLo - 0.5);
    const y1 = Math.ceil(yHi + 0.8);
    const ticks = (from: number, to: number) => {
      const step = Math.max(1, Math.ceil((to - from) / 20));
      const out: number[] = [];
      for (let v = Math.ceil((from + 0.3) / step) * step; v <= to - 0.3; v += step) if (v !== 0) out.push(v);
      return out;
    };
    axes = {
      left: el.ox + x0 * el.unit,
      right: el.ox + x1 * el.unit,
      top: el.oy - y1 * el.unit,
      bottom: el.oy - y0 * el.unit,
      xTicks: ticks(x0, x1).map((value) => ({ value, x: el.ox + value * el.unit, y: el.oy })),
      yTicks: ticks(y0, y1).map((value) => ({ value, x: el.ox, y: el.oy - value * el.unit })),
    };
  }

  const endpoints: { x: number; y: number }[] = [];
  if (el.showEndpoints && own.branches.length) {
    const first = own.branches[0];
    const last = own.branches[own.branches.length - 1];
    endpoints.push({ x: first[0], y: first[1] }, { x: last[last.length - 2], y: last[last.length - 1] });
  }

  const xs = [el.ox];
  const ys = [el.oy];
  for (const b of own.branches) for (let i = 0; i < b.length; i += 2) {
    xs.push(b[i]);
    ys.push(b[i + 1]);
  }
  if (axes) {
    xs.push(axes.left - 4, axes.right + 4);
    ys.push(axes.top - 4, axes.bottom + 4);
  }
  return {
    branches: own.branches,
    endpoints,
    axes,
    bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
  };
}
