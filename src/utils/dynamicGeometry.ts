/**
 * Bộ máy hình học động.
 *
 * Hình trên bảng vẫn lưu bằng tọa độ (tương thích file .edukit cũ). Quan hệ giữa chúng gồm:
 *  - Liên kết ngầm: đầu đoạn thẳng / đỉnh đa giác / tâm đường tròn trùng vị trí một điểm thì đi theo điểm đó.
 *  - Cách dựng lưu kèm điểm (`def`: trung điểm, chân đường vuông góc, giao điểm...) và đường tròn
 *    (qua một điểm, ngoại tiếp ba điểm).
 *  - Điểm trượt (`attachedTo`): chỉ chạy dọc đoạn thẳng / đường tròn chứa nó.
 *
 * Mọi thao tác kéo đều đi qua `dragElements` / `moveSelection` để các quan hệ được giữ nguyên.
 */
import type { CircleElement, CurveRef, GeoElement, PointDef, PointElement } from '../types/geometry';
import { graphGeometry } from './functionGraph';
import { graphCurve, graphHits, type GraphCurve } from './graphIntersections';
import { moveElements } from './mathUtils';

export interface Vec {
  x: number;
  y: number;
}

/** Khoảng cách (px) coi là "trùng vị trí" khi liên kết đầu mút với điểm */
const BIND = 2.5;
const EPS = 1e-6;

type ById = Map<string, GeoElement>;
const index = (els: GeoElement[]): ById => new Map(els.map((e) => [e.id, e]));
const pointOf = (map: ById, id: string | undefined): PointElement | undefined => {
  const el = id ? map.get(id) : undefined;
  return el?.type === 'point' ? el : undefined;
};
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/* ------------------------------------------------------------------ */
/* Công thức hình học                                                   */
/* ------------------------------------------------------------------ */

export function projectOnLine(p: Vec, a: Vec, b: Vec): Vec & { t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 < EPS ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  return { x: a.x + t * dx, y: a.y + t * dy, t };
}

export function circumcircle(a: Vec, b: Vec, c: Vec): { x: number; y: number; r: number } | null {
  const bx = b.x - a.x;
  const by = b.y - a.y;
  const cx = c.x - a.x;
  const cy = c.y - a.y;
  const d = 2 * (bx * cy - by * cx);
  // Ba điểm (gần) thẳng hàng
  if (Math.abs(d) < 1e-4 * Math.hypot(bx, by) * Math.hypot(cx, cy) + EPS) return null;
  const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d;
  const uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
  return { x: a.x + ux, y: a.y + uy, r: Math.hypot(ux, uy) };
}

export function lineLine(a: Vec, b: Vec, c: Vec, d: Vec): Vec | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-7 * Math.hypot(rx, ry) * Math.hypot(sx, sy) + EPS) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/** Giao của đường thẳng ab với đường tròn, xếp theo chiều từ a tới b */
export function lineCircle(a: Vec, b: Vec, o: Vec, r: number): Vec[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const A = dx * dx + dy * dy;
  if (A < EPS) return [];
  const foot = projectOnLine(o, a, b);
  const d = dist(foot, o);
  if (d > r + 0.5) return [];
  const half = Math.sqrt(Math.max(0, r * r - d * d)) / Math.sqrt(A);
  return [-half, half].map((h) => ({ x: foot.x + h * dx, y: foot.y + h * dy }));
}

export function circleCircle(o1: Vec, r1: number, o2: Vec, r2: number): Vec[] {
  const d = dist(o1, o2);
  if (d < EPS || d > r1 + r2 + 0.5 || d < Math.abs(r1 - r2) - 0.5) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const mx = o1.x + (a * (o2.x - o1.x)) / d;
  const my = o1.y + (a * (o2.y - o1.y)) / d;
  const px = (-h * (o2.y - o1.y)) / d;
  const py = (h * (o2.x - o1.x)) / d;
  return [
    { x: mx + px, y: my + py },
    { x: mx - px, y: my - py },
  ];
}

export type Curve = { kind: 'line'; a: Vec; b: Vec } | { kind: 'circle'; o: Vec; r: number } | GraphCurve;

export function curveOf(ref: CurveRef, map: ById): Curve | null {
  if ('pts' in ref) {
    const a = pointOf(map, ref.pts[0]);
    const b = pointOf(map, ref.pts[1]);
    return a && b ? { kind: 'line', a, b } : null;
  }
  const el = map.get(ref.id);
  if (!el) return null;
  if (el.type === 'function') {
    if (!ref.axis) return graphCurve(el);
    const a = { x: el.ox, y: el.oy };
    return { kind: 'line', a, b: ref.axis === 'x' ? { x: el.ox + el.unit, y: el.oy } : { x: el.ox, y: el.oy - el.unit } };
  }
  if (el.type === 'segment' || el.type === 'line') {
    return { kind: 'line', a: { x: el.x1, y: el.y1 }, b: { x: el.x2, y: el.y2 } };
  }
  if (el.type === 'circle') return { kind: 'circle', o: { x: el.cx, y: el.cy }, r: el.radius };
  if (el.type === 'polygon') {
    const n = el.points.length / 2;
    const i = (ref.edge ?? 0) % n;
    const j = (i + 1) % n;
    return {
      kind: 'line',
      a: { x: el.points[2 * i], y: el.points[2 * i + 1] },
      b: { x: el.points[2 * j], y: el.points[2 * j + 1] },
    };
  }
  return null;
}

/** Tất cả giao điểm của hai đường */
export function intersectionsOf(first: CurveRef, second: CurveRef, elements: GeoElement[] | ById): Vec[] {
  const map = elements instanceof Map ? elements : index(elements);
  const p = curveOf(first, map);
  const q = curveOf(second, map);
  if (!p || !q) return [];
  if (p.kind === 'graph' || q.kind === 'graph') {
    const graph = p.kind === 'graph' ? p : (q as GraphCurve);
    const other = p.kind === 'graph' ? q : p;
    if (other.kind === 'graph') return graphHits(graph, (v) => v.y - other.screenY(v.x));
    if (other.kind === 'circle') return graphHits(graph, (v) => dist(v, other.o) - other.r);
    const len = dist(other.a, other.b);
    if (len < EPS) return [];
    return graphHits(graph, (v) => ((v.x - other.a.x) * (other.b.y - other.a.y) - (v.y - other.a.y) * (other.b.x - other.a.x)) / len);
  }
  if (p.kind === 'line' && q.kind === 'line') {
    const x = lineLine(p.a, p.b, q.a, q.b);
    return x ? [x] : [];
  }
  if (p.kind === 'line' && q.kind === 'circle') return lineCircle(p.a, p.b, q.o, q.r);
  if (p.kind === 'circle' && q.kind === 'line') return lineCircle(q.a, q.b, p.o, p.r);
  if (p.kind === 'circle' && q.kind === 'circle') return circleCircle(p.o, p.r, q.o, q.r);
  return [];
}

function evalDef(def: PointDef, map: ById): Vec | null {
  switch (def.kind) {
    case 'midpoint': {
      const a = pointOf(map, def.a);
      const b = pointOf(map, def.b);
      return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
    }
    case 'foot': {
      const p = pointOf(map, def.p);
      const a = pointOf(map, def.a);
      const b = pointOf(map, def.b);
      return p && a && b ? projectOnLine(p, a, b) : null;
    }
    case 'circumcenter': {
      const a = pointOf(map, def.a);
      const b = pointOf(map, def.b);
      const c = pointOf(map, def.c);
      return a && b && c ? circumcircle(a, b, c) : null;
    }
    case 'intersection': {
      const hits = intersectionsOf(def.first, def.second, map);
      return hits[Math.min(def.index, hits.length - 1)] ?? null;
    }
    case 'parallelogram': {
      const a = pointOf(map, def.a);
      const b = pointOf(map, def.b);
      const c = pointOf(map, def.c);
      return a && b && c ? { x: a.x + c.x - b.x, y: a.y + c.y - b.y } : null;
    }
    case 'tangent': {
      const m = pointOf(map, def.from);
      const circle = map.get(def.circle);
      if (!m || circle?.type !== 'circle') return null;
      const d = Math.hypot(m.x - circle.cx, m.y - circle.cy);
      // Điểm nằm trong đường tròn thì không có tiếp tuyến → giữ nguyên vị trí cũ
      if (d < circle.radius) return null;
      const angle = Math.atan2(m.y - circle.cy, m.x - circle.cx) + def.side * Math.acos(circle.radius / d);
      return { x: circle.cx + circle.radius * Math.cos(angle), y: circle.cy + circle.radius * Math.sin(angle) };
    }
  }
}

/** Mã các đối tượng mà cách dựng này dùng tới */
function defSources(def: PointDef): string[] {
  const curve = (c: CurveRef) => ('pts' in c ? c.pts : [c.id]);
  switch (def.kind) {
    case 'midpoint':
      return [def.a, def.b];
    case 'foot':
      return [def.p, def.a, def.b];
    case 'circumcenter':
    case 'parallelogram':
      return [def.a, def.b, def.c];
    case 'intersection':
      return [...curve(def.first), ...curve(def.second)];
    case 'tangent':
      return [def.from, def.circle];
  }
}

const circleSources = (c: CircleElement) =>
  !c.def ? [] : c.def.kind === 'through' ? [c.def.point] : [c.def.a, c.def.b, c.def.c];

/* ------------------------------------------------------------------ */
/* Liên kết ngầm giữa đối tượng và điểm                                 */
/* ------------------------------------------------------------------ */

/** Với mỗi đối tượng: mã điểm nằm tại từng vị trí neo của nó (undefined = không có) */
export type Bindings = Map<string, (string | undefined)[]>;

export function anchorsOf(el: GeoElement): Vec[] {
  switch (el.type) {
    case 'segment':
    case 'line':
      return [
        { x: el.x1, y: el.y1 },
        { x: el.x2, y: el.y2 },
      ];
    case 'polygon': {
      const out: Vec[] = [];
      for (let i = 0; i + 1 < el.points.length; i += 2) out.push({ x: el.points[i], y: el.points[i + 1] });
      return out;
    }
    case 'circle':
      return [{ x: el.cx, y: el.cy }];
    case 'angle':
    case 'right_angle':
      return [
        { x: el.vx, y: el.vy },
        { x: el.p1x, y: el.p1y },
        { x: el.p2x, y: el.p2y },
      ];
    case 'function':
      return [{ x: el.ox, y: el.oy }];
    default:
      return [];
  }
}

export function computeBindings(elements: GeoElement[]): Bindings {
  const points = elements.filter((e): e is PointElement => e.type === 'point');
  const map = index(elements);
  const nearest = (p: Vec, range: number) => {
    let best: string | undefined;
    let bestD = range;
    for (const q of points) {
      const d = dist(p, q);
      if (d <= bestD) {
        best = q.id;
        bestD = d;
      }
    }
    return best;
  };
  const out: Bindings = new Map();
  for (const el of elements) {
    const anchors = anchorsOf(el);
    if (anchors.length === 0) continue;
    const ids = anchors.map((a, i) => {
      if (el.type === 'angle' || el.type === 'right_angle') {
        // Ký hiệu góc ghi sẵn mã điểm: tin theo mã nếu điểm vẫn ở đúng chỗ
        const recorded = pointOf(map, [el.vertexId, el.p1Id, el.p2Id][i]);
        if (recorded && dist(recorded, a) < 10) return recorded.id;
      }
      return nearest(a, el.type === 'circle' ? 1.5 : BIND);
    });
    out.set(el.id, ids);
  }
  return out;
}

/** Điểm trượt: bị ràng buộc chạy trên một đối tượng và không phải điểm tạo nên đối tượng đó */
export function isSlider(pt: PointElement, map: ById, bindings: Bindings): boolean {
  if (pt.def || !pt.attachedTo || pt.constraintMode === 'control') return false;
  const host = map.get(pt.attachedTo.elementId);
  if (!host || !['segment', 'line', 'circle', 'polygon'].includes(host.type)) return false;
  if (bindings.get(host.id)?.includes(pt.id)) return false;
  if (host.type === 'circle' && circleSources(host).includes(pt.id)) return false;
  return true;
}

/** Tham số vị trí của điểm trên đối tượng chứa nó: t (đường) hoặc góc (đường tròn) */
function hostParam(p: Vec, pt: PointElement, host: GeoElement): number | null {
  if (host.type === 'circle') return Math.atan2(p.y - host.cy, p.x - host.cx);
  const curve = curveOf({ id: host.id, edge: pt.attachedTo?.edgeIndex }, new Map([[host.id, host]]));
  if (!curve || curve.kind !== 'line') return null;
  const { t } = projectOnLine(p, curve.a, curve.b);
  if (host.type === 'line') return host.isRay ? Math.max(0, t) : t;
  return Math.max(0, Math.min(1, t));
}

function atParam(param: number, pt: PointElement, host: GeoElement): Vec | null {
  if (host.type === 'circle') {
    return { x: host.cx + host.radius * Math.cos(param), y: host.cy + host.radius * Math.sin(param) };
  }
  const curve = curveOf({ id: host.id, edge: pt.attachedTo?.edgeIndex }, new Map([[host.id, host]]));
  if (!curve || curve.kind !== 'line') return null;
  return { x: curve.a.x + param * (curve.b.x - curve.a.x), y: curve.a.y + param * (curve.b.y - curve.a.y) };
}

/* ------------------------------------------------------------------ */
/* Tính lại hình sau khi thay đổi                                       */
/* ------------------------------------------------------------------ */

const changed = (a: number, b: number) => Math.abs(a - b) > 1e-4;
const moved = (a: Vec | undefined, b: Vec | undefined) => !!a && !!b && (changed(a.x, b.x) || changed(a.y, b.y));

/**
 * Tính lại các đối tượng phụ thuộc.
 * `before`: hình trước khi sửa (dùng để biết cái gì đang gắn với cái gì).
 * `next`: hình sau khi người dùng dời một số điểm / đối tượng.
 */
export function solve(before: GeoElement[], next: GeoElement[]): GeoElement[] {
  const bindings = computeBindings(before);
  const oldMap = index(before);
  const nextMap = index(next);
  const work = index(next);

  const userMoved = (id: string) => moved(pointOf(oldMap, id), pointOf(nextMap, id));

  const sliders = new Map<string, number>();
  for (const el of before) {
    if (el.type === 'point' && isSlider(el, oldMap, bindings)) {
      const param = hostParam(el, el, oldMap.get(el.attachedTo!.elementId)!);
      if (param !== null) sliders.set(el.id, param);
    }
  }

  const put = (el: GeoElement) => work.set(el.id, el);

  const updatePoint = (pt: PointElement): boolean => {
    let target: Vec | null = null;
    if (pt.def) {
      target = evalDef(pt.def, work);
    } else if (sliders.has(pt.id)) {
      const host = work.get(pt.attachedTo!.elementId);
      if (!host) return false;
      const dragged = userMoved(pt.id) ? hostParam(pointOf(nextMap, pt.id)!, pt, host) : null;
      target = atParam(dragged ?? sliders.get(pt.id)!, pt, host);
    } else if (pt.attachedTo && pt.constraintMode === 'control' && !userMoved(pt.id)) {
      // Điểm điều khiển trên đường tròn đi theo tâm
      const oldHost = oldMap.get(pt.attachedTo.elementId);
      const host = work.get(pt.attachedTo.elementId);
      const start = pointOf(oldMap, pt.id);
      if (oldHost?.type === 'circle' && host?.type === 'circle' && start && !host.def) {
        target = { x: start.x + host.cx - oldHost.cx, y: start.y + host.cy - oldHost.cy };
      }
    }
    if (!target || (!changed(target.x, pt.x) && !changed(target.y, pt.y))) return false;
    put({ ...pt, x: target.x, y: target.y });
    return true;
  };

  /** Vị trí mới của các điểm neo: theo điểm liên kết, nếu không có thì giữ như `next` */
  const updateShape = (el: GeoElement): boolean => {
    const base = nextMap.get(el.id)!;
    const ids = bindings.get(el.id) ?? [];
    const bound = (i: number) => pointOf(work, ids[i]);
    switch (el.type) {
      case 'segment':
      case 'line': {
        if (base.type !== el.type) return false;
        const old = oldMap.get(el.id);
        const ends = anchorsOf(base);
        const out = ends.map((end, i) => {
          const p = bound(i);
          if (p) return { x: p.x, y: p.y };
          // Đầu chỉ hướng của đường thẳng / tia đi theo đầu còn lại để giữ nguyên phương
          const other = bound(1 - i);
          const otherStart = pointOf(oldMap, ids[1 - i]);
          if (el.type === 'line' && other && otherStart && old && !moved(anchorsOf(old)[i], end)) {
            return { x: end.x + other.x - otherStart.x, y: end.y + other.y - otherStart.y };
          }
          return end;
        });
        const [a, b] = out;
        if (![changed(a.x, el.x1), changed(a.y, el.y1), changed(b.x, el.x2), changed(b.y, el.y2)].some(Boolean)) return false;
        put({ ...el, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        return true;
      }
      case 'polygon': {
        if (base.type !== 'polygon') return false;
        const pts = anchorsOf(base).flatMap((v, i) => {
          const p = bound(i) ?? v;
          return [p.x, p.y];
        });
        if (!pts.some((v, i) => changed(v, el.points[i]))) return false;
        put({ ...el, points: pts });
        return true;
      }
      case 'circle': {
        if (base.type !== 'circle') return false;
        const center = bound(0);
        let cx = center?.x ?? base.cx;
        let cy = center?.y ?? base.cy;
        let radius = base.radius;
        if (el.def?.kind === 'circumcircle') {
          const a = pointOf(work, el.def.a);
          const b = pointOf(work, el.def.b);
          const c = pointOf(work, el.def.c);
          const cc = a && b && c ? circumcircle(a, b, c) : null;
          if (cc) ({ x: cx, y: cy, r: radius } = cc);
          else ({ cx, cy, radius } = el);
        } else if (el.def?.kind === 'through') {
          const p = pointOf(work, el.def.point);
          if (p) radius = Math.hypot(p.x - cx, p.y - cy);
        } else {
          for (const p of work.values()) {
            if (p.type === 'point' && p.attachedTo?.elementId === el.id && p.constraintMode === 'control' && userMoved(p.id)) {
              radius = Math.max(5, Math.hypot(p.x - cx, p.y - cy));
            }
          }
        }
        if (!changed(cx, el.cx) && !changed(cy, el.cy) && !changed(radius, el.radius)) return false;
        put({ ...el, cx, cy, radius });
        return true;
      }
      case 'angle':
      case 'right_angle': {
        if (base.type !== 'angle' && base.type !== 'right_angle') return false;
        const old = oldMap.get(el.id);
        const vertex = bound(0);
        const vertexStart = pointOf(oldMap, ids[0]);
        const out = anchorsOf(base).map((a, i) => {
          const p = bound(i);
          if (p) return { x: p.x, y: p.y };
          if (vertex && vertexStart && old && !moved(anchorsOf(old)[i], a)) {
            return { x: a.x + vertex.x - vertexStart.x, y: a.y + vertex.y - vertexStart.y };
          }
          return a;
        });
        const now = anchorsOf(el);
        if (!out.some((v, i) => moved(v, now[i]))) return false;
        const [v, p1, p2] = out;
        put({ ...el, vx: v.x, vy: v.y, p1x: p1.x, p1y: p1.y, p2x: p2.x, p2y: p2.y });
        return true;
      }
      case 'function': {
        const p = bound(0);
        if (!p || (!changed(p.x, el.ox) && !changed(p.y, el.oy))) return false;
        put({ ...el, ox: p.x, oy: p.y });
        return true;
      }
      default:
        return false;
    }
  };

  // Lặp tới khi ổn định (chuỗi phụ thuộc dài nhất không vượt quá số đối tượng)
  const rounds = Math.min(40, next.length + 2);
  for (let i = 0; i < rounds; i++) {
    let any = false;
    for (const { id } of next) {
      const el = work.get(id)!;
      if (el.type === 'point' ? updatePoint(el) : updateShape(el)) any = true;
    }
    if (!any) break;
  }
  return next.map((e) => work.get(e.id)!);
}

/* ------------------------------------------------------------------ */
/* Cụm hình liên kết, kéo thả                                           */
/* ------------------------------------------------------------------ */

/** Mã đối tượng ứng với một nút trên bảng (tên điểm, bảng giá trị, công thức đồ thị đều thuộc về đối tượng) */
export const ownerId = (targetId: string) => targetId.replace(/^(label|table|formula)-/, '');

/** Mọi đối tượng liên kết (trực tiếp hoặc gián tiếp) với các đối tượng cho trước */
export function connectedComponent(elements: GeoElement[], startIds: string[]): Set<string> {
  const bindings = computeBindings(elements);
  const map = index(elements);
  const graph = new Map<string, Set<string>>();
  const link = (a: string, b: string | undefined) => {
    if (!b || a === b || !map.has(a) || !map.has(b)) return;
    if (!graph.has(a)) graph.set(a, new Set());
    if (!graph.has(b)) graph.set(b, new Set());
    graph.get(a)!.add(b);
    graph.get(b)!.add(a);
  };
  const groups = new Map<string, string>();
  for (const el of elements) {
    if (el.groupId) {
      if (groups.has(el.groupId)) link(el.id, groups.get(el.groupId));
      else groups.set(el.groupId, el.id);
    }
    bindings.get(el.id)?.forEach((id) => link(el.id, id));
    if (el.type === 'point') {
      if (el.def) defSources(el.def).forEach((id) => link(el.id, id));
      if (el.attachedTo) link(el.id, el.attachedTo.elementId);
    }
    if (el.type === 'circle') circleSources(el).forEach((id) => link(el.id, id));
    // Ký hiệu góc chọn theo cạnh (không có điểm ở đỉnh) vẫn đi theo đoạn thẳng chứa đỉnh
    if ((el.type === 'angle' || el.type === 'right_angle') && !bindings.get(el.id)?.[0]) {
      for (const s of elements) {
        if (s.type !== 'segment') continue;
        const f = projectOnLine({ x: el.vx, y: el.vy }, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });
        if (f.t > -0.01 && f.t < 1.01 && Math.hypot(f.x - el.vx, f.y - el.vy) < BIND) link(el.id, s.id);
      }
    }
  }
  const seen = new Set(startIds.filter((id) => map.has(id)));
  const queue = [...seen];
  while (queue.length) {
    for (const n of graph.get(queue.pop()!) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

export function translateElement(el: GeoElement, dx: number, dy: number): GeoElement {
  switch (el.type) {
    case 'point':
    case 'latex':
      return { ...el, x: el.x + dx, y: el.y + dy };
    case 'segment':
    case 'line':
      return { ...el, x1: el.x1 + dx, y1: el.y1 + dy, x2: el.x2 + dx, y2: el.y2 + dy };
    case 'polygon':
      return { ...el, points: el.points.map((v, i) => v + (i % 2 === 0 ? dx : dy)) };
    case 'circle':
      return { ...el, cx: el.cx + dx, cy: el.cy + dy };
    case 'angle':
    case 'right_angle':
      return {
        ...el,
        vx: el.vx + dx,
        vy: el.vy + dy,
        p1x: el.p1x + dx,
        p1y: el.p1y + dy,
        p2x: el.p2x + dx,
        p2y: el.p2y + dy,
      };
    case 'function':
      return { ...el, ox: el.ox + dx, oy: el.oy + dy };
  }
}

/** Tịnh tiến nguyên cụm hình liên kết — mọi tính chất hình học được bảo toàn */
export function translateComponent(elements: GeoElement[], ids: string[], dx: number, dy: number): GeoElement[] {
  const set = connectedComponent(elements, ids);
  return elements.map((el) => (set.has(el.id) ? translateElement(el, dx, dy) : el));
}

/**
 * Kéo một đối tượng từ vị trí ban đầu đi (dx, dy).
 *  - Điểm tự do / điểm trượt: biến đổi hình.
 *  - Điểm phụ thuộc, đoạn thẳng, đường tròn..., hoặc khi `wholeGroup`: tịnh tiến cả cụm.
 */
export function dragElements(
  before: GeoElement[],
  targetId: string,
  dx: number,
  dy: number,
  wholeGroup = false,
): GeoElement[] {
  const el = before.find((e) => e.id === targetId);
  if (!el) return before;
  if (el.type === 'point' && !el.def && !wholeGroup) {
    return solve(
      before,
      before.map((e) => (e.id === targetId ? translateElement(e, dx, dy) : e)),
    );
  }
  // Chữ / LaTeX và ký hiệu góc đứng riêng chỉ di chuyển chính nó
  if (el.type === 'latex' && !wholeGroup) {
    return before.map((e) => (e.id === targetId ? translateElement(e, dx, dy) : e));
  }
  return translateComponent(before, [targetId], dx, dy);
}

/** Dời nhiều đối tượng đang chọn (kéo nhóm hoặc phím mũi tên) */
export function moveSelection(
  before: GeoElement[],
  ids: string[],
  dx: number,
  dy: number,
  wholeGroup = false,
): GeoElement[] {
  // Bảng giá trị / công thức được kéo riêng, không dời đồ thị
  const part = ids.length === 1 ? ids[0].match(/^(table|formula)-(.+)$/) : null;
  if (part) {
    return before.map((el) => {
      if (el.id !== part[2] || el.type !== 'function') return el;
      const graph = graphGeometry(el, before);
      if (part[1] === 'table') {
        if (!graph.table) return el;
        return { ...el, tableOffset: { x: graph.table.left - el.ox + dx, y: graph.table.top - el.oy + dy } };
      }
      if (!graph.formula) return el;
      return {
        ...el,
        formulaOffset: { x: graph.formula.x - el.ox + dx, y: graph.formula.y - el.oy + dy },
        formulaAuto: undefined,
      };
    });
  }
  const shapeIds = ids.filter((id) => !id.startsWith('label-'));
  if (shapeIds.length === 0) return moveElements(before, ids, dx, dy);
  if (wholeGroup) return translateComponent(before, shapeIds, dx, dy);
  if (ids.length === 1) return dragElements(before, ids[0], dx, dy);
  const result = solve(before, moveElements(before, ids, dx, dy));
  // Chỉ chọn toàn đối tượng phụ thuộc (không dời riêng được) → dời cả cụm
  return result.every((e, i) => JSON.stringify(e) === JSON.stringify(before[i]))
    ? translateComponent(before, shapeIds, dx, dy)
    : result;
}

/** Bỏ mọi ràng buộc của một điểm để nó thành điểm tự do */
export function releasePoint(elements: GeoElement[], id: string): GeoElement[] {
  return elements.map((e) => {
    if (e.id !== id || e.type !== 'point') return e;
    const { def: _def, attachedTo: _attached, ...rest } = e;
    return rest;
  });
}

export type PointRole = 'free' | 'slider' | 'dependent';

export function pointRole(pt: PointElement, elements: GeoElement[], bindings = computeBindings(elements)): PointRole {
  if (pt.def) return 'dependent';
  return isSlider(pt, index(elements), bindings) ? 'slider' : 'free';
}

/** Sau khi xóa đối tượng: bỏ các quan hệ trỏ tới thứ không còn nữa */
export function pruneRelations(elements: GeoElement[]): GeoElement[] {
  const map = index(elements);
  return elements.map((el) => {
    if (el.type === 'point') {
      let next = el;
      if (next.def && defSources(next.def).some((id) => !map.has(id))) {
        const { def: _def, ...rest } = next;
        next = rest;
      }
      if (next.attachedTo && !map.has(next.attachedTo.elementId)) {
        const { attachedTo: _attached, ...rest } = next;
        next = rest;
      }
      return next;
    }
    if (el.type === 'circle' && el.def && circleSources(el).some((id) => !map.has(id))) {
      const { def: _def, ...rest } = el;
      return rest;
    }
    return el;
  });
}

/**
 * Bản sao của các đối tượng, dời đi (offset, offset). Quan hệ giữa các bản sao được giữ;
 * quan hệ với đối tượng không được sao thì bỏ (nếu không bản sao sẽ bị hút về chỗ cũ).
 */
export function duplicateElements(targets: GeoElement[], makeId: (type: string) => string, offset = 25): GeoElement[] {
  const ids = new Map(targets.map((el) => [el.id, makeId(el.type)]));
  const groups = new Map<string, string>();
  const re = (id: string) => ids.get(id) ?? '';
  const reCurve = (c: CurveRef): CurveRef =>
    'pts' in c ? { pts: [re(c.pts[0]), re(c.pts[1])] } : { ...c, id: re(c.id) };
  const reDef = (d: PointDef): PointDef => {
    switch (d.kind) {
      case 'midpoint':
        return { ...d, a: re(d.a), b: re(d.b) };
      case 'foot':
        return { ...d, p: re(d.p), a: re(d.a), b: re(d.b) };
      case 'circumcenter':
      case 'parallelogram':
        return { ...d, a: re(d.a), b: re(d.b), c: re(d.c) };
      case 'intersection':
        return { ...d, first: reCurve(d.first), second: reCurve(d.second) };
      case 'tangent':
        return { ...d, from: re(d.from), circle: re(d.circle) };
    }
  };

  const copies = targets.map((el) => {
    const copy = translateElement(structuredClone(el), offset, offset);
    copy.id = ids.get(el.id)!;
    if (copy.groupId) {
      if (!groups.has(copy.groupId)) groups.set(copy.groupId, makeId('group'));
      copy.groupId = groups.get(copy.groupId);
    }
    if (copy.type === 'point') {
      if (copy.def) copy.def = reDef(copy.def);
      if (copy.attachedTo) copy.attachedTo = { ...copy.attachedTo, elementId: re(copy.attachedTo.elementId) };
    }
    if (copy.type === 'circle' && copy.def) {
      copy.def =
        copy.def.kind === 'through'
          ? { kind: 'through', point: re(copy.def.point) }
          : { kind: 'circumcircle', a: re(copy.def.a), b: re(copy.def.b), c: re(copy.def.c) };
    }
    if (copy.type === 'angle' || copy.type === 'right_angle') {
      for (const key of ['vertexId', 'p1Id', 'p2Id'] as const) {
        const old = copy[key];
        if (old) copy[key] = ids.get(old);
      }
    }
    return copy;
  });
  return pruneRelations(copies);
}
