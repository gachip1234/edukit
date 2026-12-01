/**
 * Nét đứt mảnh kéo dài đoạn thẳng / cạnh / tia tới giao điểm hoặc chân đường vuông góc nằm ngoài nó
 * (vd đường cao của tam giác tù có chân trên phần kéo dài của cạnh đáy).
 * Không lưu thành đối tượng: tính lại từ hình đang có nên luôn đi theo khi kéo.
 */
import type { CurveRef, GeoElement, PointElement } from '../types/geometry';
import type { Vec } from './dynamicGeometry';

export const EXTENSION_DASH = [6, 4];

export interface Extension {
  /** [đầu mút đang có, điểm cần nối tới] */
  points: [number, number, number, number];
  stroke: string;
  width: number;
  /** Đối tượng được kéo dài */
  sourceId: string;
  /** Các điểm nằm trên phần kéo dài này */
  pointIds: string[];
}

/** Một nét thẳng đang vẽ trên bảng, chạy từ tham số `min` tới `max` của đường ab */
interface Stroke {
  id: string;
  edge?: number;
  a: Vec;
  b: Vec;
  min: number;
  max: number;
  stroke: string;
  strokeWidth: number;
}

/** Sai số (px) khi xét thẳng hàng và trùng đầu mút */
const TOL = 1;

function strokesOf(elements: GeoElement[]): Stroke[] {
  const out: Stroke[] = [];
  for (const el of elements) {
    if (el.hidden) continue;
    const look = { id: el.id, stroke: el.stroke, strokeWidth: el.strokeWidth };
    if (el.type === 'segment' || el.type === 'line') {
      const a = { x: el.x1, y: el.y1 };
      const b = { x: el.x2, y: el.y2 };
      const endless = el.type === 'line';
      out.push({ ...look, a, b, min: endless && !el.isRay ? -Infinity : 0, max: endless ? Infinity : 1 });
    } else if (el.type === 'polygon') {
      const n = el.points.length / 2;
      for (let edge = 0; edge < (el.closed ? n : n - 1); edge++) {
        const j = (edge + 1) % n;
        const a = { x: el.points[2 * edge], y: el.points[2 * edge + 1] };
        const b = { x: el.points[2 * j], y: el.points[2 * j + 1] };
        out.push({ ...look, edge, a, b, min: 0, max: 1 });
      }
    }
  }
  return out;
}

export function extensionLines(elements: GeoElement[]): Extension[] {
  const strokes = strokesOf(elements);
  if (!strokes.length) return [];
  const map = new Map(elements.map((e) => [e.id, e]));
  const found = new Map<string, Extension & { length: number }>();

  /** Đường qua a, b mà điểm p phải nằm trên đó; `own` là nét được chỉ đích danh */
  const reach = (p: PointElement, a: Vec, b: Vec, own?: { id: string; edge?: number }) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < TOL) return;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const along = (v: Vec) => (v.x - a.x) * ux + (v.y - a.y) * uy;
    const off = (v: Vec) => Math.abs((v.x - a.x) * uy - (v.y - a.y) * ux);
    // Hai đường đã song song thì điểm giữ chỗ cũ, không còn nằm trên đường
    if (off(p) > TOL) return;
    // Mọi nét đang vẽ nằm trên đường thẳng này, tính theo khoảng cách dọc đường
    const covered = strokes.flatMap((s) => {
      if (off(s.a) > TOL || off(s.b) > TOL) return [];
      const at = (t: number) =>
        Number.isFinite(t)
          ? along({ x: s.a.x + t * (s.b.x - s.a.x), y: s.a.y + t * (s.b.y - s.a.y) })
          : Math.sign(t * along({ x: a.x + s.b.x - s.a.x, y: a.y + s.b.y - s.a.y })) * Infinity;
      const [lo, hi] = [at(s.min), at(s.max)].sort((m, n) => m - n);
      return [{ s, lo, hi }];
    });
    // Đối tượng được nói tới phải đang hiện: nét chỉ đích danh, hoặc có nét nằm giữa a và b
    const drawn = own
      ? covered.some((c) => c.s.id === own.id && c.s.edge === own.edge)
      : covered.some((c) => Math.min(c.hi, len) - Math.max(c.lo, 0) > TOL);
    if (!drawn) return;
    const target = along(p);
    if (covered.some((c) => target >= c.lo - TOL && target <= c.hi + TOL)) return;
    // Kéo từ đầu mút gần điểm nhất
    let best: { end: number; s: Stroke } | null = null;
    for (const c of covered) {
      for (const end of [c.lo, c.hi]) {
        if (Number.isFinite(end) && (!best || Math.abs(end - target) < Math.abs(best.end - target))) {
          best = { end, s: c.s };
        }
      }
    }
    if (!best) return;
    const from = { x: a.x + best.end * ux, y: a.y + best.end * uy };
    const direction = Math.atan2(uy, ux) + (target > best.end ? 0 : Math.PI);
    // Nhiều điểm cùng phía của một đầu mút: chỉ vẽ một nét tới điểm xa nhất (nét đứt chồng nhau sẽ thành nét liền)
    const key = `${Math.round(from.x)},${Math.round(from.y)},${Math.round((Math.cos(direction) + 2) * 50)},${Math.round((Math.sin(direction) + 2) * 50)}`;
    const length = Math.abs(target - best.end);
    const old = found.get(key);
    const pointIds = old ? [...new Set([...old.pointIds, p.id])] : [p.id];
    if (old && old.length >= length) {
      old.pointIds = pointIds;
      return;
    }
    found.set(key, {
      points: [from.x, from.y, p.x, p.y],
      stroke: best.s.stroke,
      width: Math.max(1, Math.min(1.3, best.s.strokeWidth * 0.6)),
      sourceId: best.s.id,
      pointIds,
      length,
    });
  };

  const point = (id: string) => {
    const el = map.get(id);
    return el?.type === 'point' ? el : null;
  };
  const between = (p: PointElement, first: string, second: string) => {
    const a = point(first);
    const b = point(second);
    if (a && b) reach(p, a, b);
  };
  const onCurve = (p: PointElement, ref: CurveRef) => {
    if ('pts' in ref) return between(p, ref.pts[0], ref.pts[1]);
    const el = map.get(ref.id);
    if (el?.type === 'segment' || el?.type === 'line') {
      reach(p, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }, { id: el.id });
    } else if (el?.type === 'polygon') {
      const n = el.points.length / 2;
      const edge = (ref.edge ?? 0) % n;
      const j = (edge + 1) % n;
      const a = { x: el.points[2 * edge], y: el.points[2 * edge + 1] };
      reach(p, a, { x: el.points[2 * j], y: el.points[2 * j + 1] }, { id: el.id, edge });
    }
  };

  for (const p of elements) {
    if (p.type !== 'point' || p.hidden || !p.def) continue;
    if (p.def.kind === 'foot') between(p, p.def.a, p.def.b);
    else if (p.def.kind === 'intersection') {
      onCurve(p, p.def.first);
      onCurve(p, p.def.second);
    }
  }
  return [...found.values()].map(({ points, stroke, width, sourceId, pointIds }) => ({
    points,
    stroke,
    width,
    sourceId,
    pointIds,
  }));
}
