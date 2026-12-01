/** Giao điểm của đồ thị hàm số với đường thẳng, đường tròn hoặc đồ thị khác (giải số trên màn hình) */
import { compileExpression, type MathFn } from './expression';
import type { FunctionElement } from '../types/geometry';

export interface GraphCurve {
  kind: 'graph';
  /** Điểm trên đồ thị ứng với hoành độ x; null nếu không xác định */
  at: (x: number) => { x: number; y: number } | null;
  /** Tung độ màn hình của đồ thị tại hoành độ màn hình px; NaN nếu ngoài đoạn xác định */
  screenY: (px: number) => number;
  a: number;
  b: number;
}

const SAMPLES = 600;
const LIMIT = 30;

/** Độ dài đoạn đường cong ló ra ở mỗi đầu, tính theo đơn vị trục */
export const OVERHANG = 0.3;

/**
 * Khoảng hoành độ được vẽ. Khi không chấm đầu mút, đường cong ló thêm một đoạn dài OVERHANG ở mỗi đầu
 * (đo dọc theo đường cong); khi có chấm thì dừng đúng tại [a; b].
 */
export function drawnDomain(el: FunctionElement, f: MathFn): [number, number] {
  if (el.showEndpoints || !(el.xMax > el.xMin)) return [el.xMin, el.xMax];
  const usable = (y: number) => Number.isFinite(y) && Math.abs(y) <= LIMIT;
  const extend = (from: number, direction: 1 | -1) => {
    let x = from;
    let y = f(x);
    let left = OVERHANG;
    // Hết miền xác định (vd căn x) thì dừng ở đó
    while (usable(y) && left > 1e-6) {
      const next = x + direction * 0.005;
      const ny = f(next);
      if (!usable(ny)) break;
      const length = Math.hypot(next - x, ny - y);
      if (length > left) return x + ((next - x) * left) / length;
      left -= length;
      x = next;
      y = ny;
    }
    return x;
  };
  return [extend(el.xMin, -1), extend(el.xMax, 1)];
}

export function graphCurve(el: FunctionElement): GraphCurve | null {
  const f = compileExpression(el.expr);
  if (!f || !(el.xMax > el.xMin)) return null;
  const [a, b] = drawnDomain(el, f);
  const at = (x: number) => {
    const y = f(x);
    return Number.isFinite(y) && Math.abs(y) <= LIMIT ? { x: el.ox + x * el.unit, y: el.oy - y * el.unit } : null;
  };
  return {
    kind: 'graph',
    at,
    screenY: (px) => {
      const x = (px - el.ox) / el.unit;
      return x < a - 1e-9 || x > b + 1e-9 ? NaN : at(x)?.y ?? NaN;
    },
    a,
    b,
  };
}

/**
 * Các điểm trên đồ thị mà `gap` (khoảng cách có dấu tới đường kia, tính bằng px) bằng 0,
 * xếp theo hoành độ tăng dần. Bắt cả trường hợp tiếp xúc (gap không đổi dấu).
 */
export function graphHits(curve: GraphCurve, gap: (p: { x: number; y: number }) => number): { x: number; y: number }[] {
  const value = (x: number) => {
    const p = curve.at(x);
    return p ? gap(p) : NaN;
  };
  const step = (curve.b - curve.a) / SAMPLES;
  const xs = Array.from({ length: SAMPLES + 1 }, (_, i) => curve.a + i * step);
  const v = xs.map(value);
  const roots: number[] = [];
  const accept = (x: number, tolerance: number) => {
    if (Math.abs(value(x)) <= tolerance) roots.push(x);
  };
  for (let i = 0; i <= SAMPLES; i++) {
    if (!Number.isFinite(v[i])) continue;
    if (Math.abs(v[i]) < 1e-6) {
      roots.push(xs[i]);
      continue;
    }
    if (i < SAMPLES && Number.isFinite(v[i + 1]) && v[i] * v[i + 1] < 0) {
      let lo = xs[i];
      let hi = xs[i + 1];
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (value(mid) * value(lo) > 0) lo = mid;
        else hi = mid;
      }
      // Đổi dấu do tiệm cận đứng thì giá trị không về 0 → bỏ
      accept((lo + hi) / 2, 0.75);
    }
    // Tiếp xúc: |gap| đạt cực tiểu mà không đổi dấu
    const touching =
      i > 0 && i < SAMPLES && v[i - 1] * v[i] > 0 && v[i] * v[i + 1] > 0 &&
      Math.abs(v[i]) <= Math.abs(v[i - 1]) && Math.abs(v[i]) < Math.abs(v[i + 1]) && Math.abs(v[i]) < 6;
    if (touching) {
      let lo = xs[i - 1];
      let hi = xs[i + 1];
      for (let k = 0; k < 60; k++) {
        const m1 = lo + (hi - lo) / 3;
        const m2 = hi - (hi - lo) / 3;
        if (Math.abs(value(m1)) < Math.abs(value(m2))) hi = m2;
        else lo = m1;
      }
      accept((lo + hi) / 2, 0.35);
    }
  }
  const out: { x: number; y: number }[] = [];
  for (const x of roots.sort((p, q) => p - q)) {
    const p = curve.at(x);
    if (p && !out.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 2)) out.push(p);
  }
  return out;
}
