/** Các công cụ dựng hình: từ những chỗ người dùng bấm, tạo đối tượng kèm quan hệ hình học */
import type {
  AngleElement,
  CurveRef,
  FunctionElement,
  GeoElement,
  PointDef,
  PointElement,
} from '../types/geometry';
import { circumcircle, computeBindings, intersectionsOf, projectOnLine, solve, type Vec } from './dynamicGeometry';
import { crossingNear, findCrossings, type Crossing } from './crossings';
import { axesAt, graphGeometry } from './functionGraph';
import { findPointNear, findSnapTarget, getNextAvailableLabel } from './mathUtils';

/** Khoảng cách (px) để bấm trúng một điểm / một đường */
export const POINT_REACH = 12;
const CURVE_REACH = 10;
/** Khoảng cách (px) để hút vào chỗ hai đối tượng cắt nhau */
export const CROSSING_REACH = 11;

export interface CurveHit {
  id: string;
  edge?: number;
  axis?: 'x' | 'y';
  kind: 'segment' | 'line' | 'polygon' | 'circle' | 'graph' | 'axis';
  dist: number;
}

/** Đường thẳng "dựng được" trung điểm / đường vuông góc */
export const isStraight = (kind: CurveHit['kind']) => kind === 'segment' || kind === 'line' || kind === 'polygon';

export interface Built {
  elements: GeoElement[];
  select: string[];
}

export type BuildResult = Built | { error: string };

export const visibleElements = (elements: GeoElement[]) => elements.filter((e) => !e.hidden);

/** Đường (đoạn, đường thẳng, cạnh đa giác, đường tròn, đồ thị, trục tọa độ) gần chỗ bấm nhất */
export function curveAt(pos: Vec, elements: GeoElement[], range = CURVE_REACH): CurveHit | null {
  let best: CurveHit | null = null;
  const offer = (hit: CurveHit) => {
    if (hit.dist <= range && (!best || hit.dist < best.dist)) best = hit;
  };
  const toSegment = (a: Vec, b: Vec, minT: number, maxT: number) => {
    const { t } = projectOnLine(pos, a, b);
    const c = Math.max(minT, Math.min(maxT, t));
    return Math.hypot(pos.x - a.x - c * (b.x - a.x), pos.y - a.y - c * (b.y - a.y));
  };
  for (const el of visibleElements(elements)) {
    if (el.type === 'segment') {
      offer({ id: el.id, kind: 'segment', dist: toSegment({ x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }, 0, 1) });
    } else if (el.type === 'line') {
      const dist = toSegment({ x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }, el.isRay ? 0 : -Infinity, Infinity);
      offer({ id: el.id, kind: 'line', dist });
    } else if (el.type === 'circle') {
      offer({ id: el.id, kind: 'circle', dist: Math.abs(Math.hypot(pos.x - el.cx, pos.y - el.cy) - el.radius) });
    } else if (el.type === 'polygon') {
      const n = el.points.length / 2;
      for (let edge = 0; edge < n; edge++) {
        const j = (edge + 1) % n;
        const dist = toSegment(
          { x: el.points[2 * edge], y: el.points[2 * edge + 1] },
          { x: el.points[2 * j], y: el.points[2 * j + 1] },
          0,
          1,
        );
        offer({ id: el.id, edge, kind: 'polygon', dist });
      }
    } else if (el.type === 'function') {
      for (const branch of graphGeometry(el, elements).branches) {
        for (let i = 0; i + 3 < branch.length; i += 2) {
          const dist = toSegment({ x: branch[i], y: branch[i + 1] }, { x: branch[i + 2], y: branch[i + 3] }, 0, 1);
          offer({ id: el.id, kind: 'graph', dist });
        }
      }
      const axes = axesAt(el, elements);
      if (axes) {
        const x = toSegment({ x: axes.left, y: el.oy }, { x: axes.right, y: el.oy }, 0, 1);
        const y = toSegment({ x: el.ox, y: axes.top }, { x: el.ox, y: axes.bottom }, 0, 1);
        offer({ id: el.id, axis: 'x', kind: 'axis', dist: x });
        offer({ id: el.id, axis: 'y', kind: 'axis', dist: y });
      }
    }
  }
  return best;
}

/** Vị trí con trỏ sau khi hút vào điểm hoặc đường gần đó */
export function snapPosition(pos: Vec, elements: GeoElement[]): { x: number; y: number; hit?: string } {
  const visible = visibleElements(elements);
  const point = findPointNear(visible, pos, POINT_REACH);
  if (point) return { x: point.x, y: point.y, hit: point.label ? `điểm ${point.label}` : 'điểm' };
  const crossing = crossingNear(visible, pos, CROSSING_REACH);
  if (crossing) return { x: crossing.x, y: crossing.y, hit: 'giao điểm' };
  const snap = findSnapTarget(pos, visible, CURVE_REACH);
  if (snap) return { x: snap.x, y: snap.y, hit: snap.desc.toLowerCase() };
  return { x: pos.x, y: pos.y };
}

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++counter).toString(36)}`;

const POINT_STYLE = { radius: 4.5, stroke: '#0f172a', strokeWidth: 2, strokeStyle: 'solid' } as const;
const SHAPE_STYLE = { stroke: '#0f172a', strokeWidth: 2, strokeStyle: 'solid' } as const;

/** Bản nháp đang dựng: thêm dần điểm và hình rồi trả về danh sách mới */
export class Sketch {
  list: GeoElement[];

  constructor(elements: GeoElement[]) {
    this.list = [...elements];
  }

  add<T extends GeoElement>(el: T): T {
    this.list.push(el);
    return el;
  }

  /** Tên điểm: ưu tiên chữ quen dùng (M, H, O...), hết thì lấy chữ cái kế tiếp */
  private label(preferred: string[] = []): string {
    const used = new Set(this.list.flatMap((e) => (e.type === 'point' && e.label ? [e.label] : [])));
    return preferred.find((l) => !used.has(l)) ?? getNextAvailableLabel(this.list);
  }

  private newPoint(pos: Vec, extra: Partial<PointElement> = {}, preferred?: string[]): PointElement {
    return this.add({
      id: newId('pt'),
      type: 'point',
      x: pos.x,
      y: pos.y,
      label: this.label(preferred),
      ...POINT_STYLE,
      ...extra,
    });
  }

  existingPoint(pos: Vec, range = POINT_REACH): PointElement | undefined {
    return findPointNear(visibleElements(this.list), pos, range);
  }

  /** Điểm tại chỗ hai đối tượng cắt nhau (đi theo khi hình thay đổi) */
  crossing(c: Crossing): PointElement | null {
    return this.derived({ kind: 'intersection', first: c.first, second: c.second, index: c.index });
  }

  /** Điểm tại chỗ bấm: dùng lại điểm sẵn có, lấy giao điểm, gắn lên đường gần đó, hoặc tạo điểm tự do */
  point(pos: Vec): PointElement {
    const existing = this.existingPoint(pos);
    if (existing) return existing;
    const crossing = crossingNear(this.list, pos, CROSSING_REACH);
    const joint = crossing && this.crossing(crossing);
    if (joint) return joint;
    const snap = findSnapTarget(pos, visibleElements(this.list), CURVE_REACH);
    if (snap) return this.newPoint(snap, { attachedTo: snap.attachedTo, constraintMode: 'attached' });
    return this.newPoint(pos);
  }

  /**
   * Điểm dựng theo quan hệ hình học. Chỉ dùng lại điểm đã có khi nó được dựng đúng cách ấy:
   * trùng vị trí tình cờ (vd chân đường cao trùng trung điểm) vẫn phải là điểm riêng.
   */
  derived(def: PointDef, preferred?: string[]): PointElement | null {
    const probe: PointElement = { id: newId('probe'), type: 'point', x: 0, y: 0, def, ...POINT_STYLE };
    const solved = solve([...this.list, probe], [...this.list, probe]).find((e) => e.id === probe.id) as PointElement;
    if (solved.x === 0 && solved.y === 0) return null;
    const same = this.list.find(
      (e): e is PointElement => e.type === 'point' && !e.hidden && JSON.stringify(e.def) === JSON.stringify(def),
    );
    return same ?? this.newPoint(solved, { def }, preferred);
  }

  /** Hai điểm ở hai đầu một đoạn / đường / cạnh (tạo điểm nếu đầu mút chưa có tên) */
  edgePoints(hit: { id: string; edge?: number }): [PointElement, PointElement] | null {
    const el = this.list.find((e) => e.id === hit.id);
    if (!el || (el.type !== 'segment' && el.type !== 'line' && el.type !== 'polygon')) return null;
    const bound = computeBindings(this.list).get(el.id) ?? [];
    const n = el.type === 'polygon' ? el.points.length / 2 : 2;
    const i = el.type === 'polygon' ? (hit.edge ?? 0) % n : 0;
    const ends = [i, (i + 1) % n].map((k) => {
      const found = this.list.find((e): e is PointElement => e.type === 'point' && e.id === bound[k]);
      if (found) return found;
      const pos =
        el.type === 'polygon'
          ? { x: el.points[2 * k], y: el.points[2 * k + 1] }
          : k === 0
          ? { x: el.x1, y: el.y1 }
          : { x: el.x2, y: el.y2 };
      return this.newPoint(pos);
    });
    return [ends[0], ends[1]];
  }

  segment(a: PointElement, b: PointElement, strokeStyle: 'solid' | 'dashed' = 'solid') {
    return this.add({
      id: newId('seg'),
      type: 'segment',
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      ...SHAPE_STYLE,
      strokeStyle,
    });
  }

  done(...select: string[]): Built {
    return { elements: this.list, select };
  }
}

/* ---------------------------- Từng công cụ ---------------------------- */

export function buildPoint(elements: GeoElement[], pos: Vec): Built {
  const sketch = new Sketch(elements);
  const p = sketch.point(pos);
  return sketch.done(p.id);
}

/** Đoạn thẳng, nét đứt, đường thẳng, tia: nối hai điểm */
export function buildStraight(
  elements: GeoElement[],
  tool: 'segment' | 'dashed' | 'line' | 'ray',
  from: Vec,
  to: Vec,
): BuildResult {
  const sketch = new Sketch(elements);
  const a = sketch.point(from);
  const b = sketch.point(to);
  if (a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y) < 2) return { error: 'Hãy chọn hai điểm khác nhau.' };
  if (tool === 'segment' || tool === 'dashed') {
    return sketch.done(sketch.segment(a, b, tool === 'dashed' ? 'dashed' : 'solid').id);
  }
  const line = sketch.add({
    id: newId('line'),
    type: 'line',
    ...(tool === 'ray' ? { isRay: true } : {}),
    x1: a.x,
    y1: a.y,
    x2: b.x,
    y2: b.y,
    ...SHAPE_STYLE,
  });
  return sketch.done(line.id);
}

/** Đường tròn biết tâm và một điểm nằm trên nó */
export function buildCircle(elements: GeoElement[], center: Vec, rim: Vec): BuildResult {
  const sketch = new Sketch(elements);
  let o = sketch.existingPoint(center);
  if (!o) {
    o = sketch.point(center);
    // Điểm vừa tạo làm tâm: đặt tên theo thói quen O, I, K
    const used = new Set(elements.flatMap((e) => (e.type === 'point' && e.label ? [e.label] : [])));
    o.label = ['O', 'I', 'K', 'J'].find((l) => !used.has(l)) ?? o.label;
  }
  const p = sketch.point(rim);
  const radius = Math.hypot(p.x - o.x, p.y - o.y);
  if (p.id === o.id || radius < 3) return { error: 'Bán kính quá nhỏ.' };
  const circle = sketch.add({
    id: newId('circle'),
    type: 'circle',
    cx: o.x,
    cy: o.y,
    radius,
    fill: 'transparent',
    ...SHAPE_STYLE,
    // Điểm trượt sẵn trên đường khác vẫn có thể định bán kính
    def: { kind: 'through', point: p.id },
  });
  return sketch.done(circle.id);
}

export function buildMidpoint(elements: GeoElement[], target: [Vec, Vec] | CurveHit): BuildResult {
  const sketch = new Sketch(elements);
  const ends = Array.isArray(target)
    ? ([sketch.point(target[0]), sketch.point(target[1])] as const)
    : sketch.edgePoints(target);
  if (!ends || ends[0].id === ends[1].id) return { error: 'Hãy chọn hai điểm khác nhau hoặc một đoạn thẳng.' };
  const m = sketch.derived({ kind: 'midpoint', a: ends[0].id, b: ends[1].id }, ['M', 'N', 'P', 'Q']);
  return m ? sketch.done(m.id) : { error: 'Không dựng được trung điểm.' };
}

/** Kẻ đường vuông góc (đường cao) từ một điểm xuống đường đáy */
export function buildPerpendicular(elements: GeoElement[], from: Vec, base: [Vec, Vec] | CurveHit): BuildResult {
  const sketch = new Sketch(elements);
  const p = sketch.point(from);
  const ends = Array.isArray(base) ? ([sketch.point(base[0]), sketch.point(base[1])] as const) : sketch.edgePoints(base);
  if (!ends || ends[0].id === ends[1].id) return { error: 'Hãy chọn đường đáy (một đoạn thẳng hoặc hai điểm).' };
  const [a, b] = ends;
  const foot = projectOnLine(p, a, b);
  if (Math.hypot(foot.x - p.x, foot.y - p.y) < 3) return { error: 'Điểm đã nằm trên đường đáy.' };
  const h = sketch.derived({ kind: 'foot', p: p.id, a: a.id, b: b.id }, ['H', 'K', 'I', 'E', 'F']);
  if (!h) return { error: 'Không dựng được chân đường vuông góc.' };
  const seg = sketch.segment(p, h);
  const arm = Math.hypot(a.x - h.x, a.y - h.y) > Math.hypot(b.x - h.x, b.y - h.y) ? a : b;
  const mark: AngleElement = {
    id: newId('angle'),
    type: 'right_angle',
    vx: h.x,
    vy: h.y,
    p1x: p.x,
    p1y: p.y,
    p2x: arm.x,
    p2y: arm.y,
    vertexId: h.id,
    p1Id: p.id,
    p2Id: arm.id,
    size: 12,
    stroke: '#dc2626',
    strokeWidth: 1.5,
    strokeStyle: 'solid',
    fill: 'transparent',
  };
  sketch.add(mark);
  return sketch.done(seg.id);
}

export function buildCircumcircle(elements: GeoElement[], picks: [Vec, Vec, Vec]): BuildResult {
  const sketch = new Sketch(elements);
  const [a, b, c] = picks.map((p) => sketch.point(p));
  const cc = new Set([a.id, b.id, c.id]).size === 3 ? circumcircle(a, b, c) : null;
  if (!cc) return { error: 'Cần ba điểm không thẳng hàng.' };
  const circle = sketch.add({
    id: newId('circle'),
    type: 'circle',
    cx: cc.x,
    cy: cc.y,
    radius: cc.r,
    fill: 'transparent',
    ...SHAPE_STYLE,
    def: { kind: 'circumcircle', a: a.id, b: b.id, c: c.id },
  });
  sketch.derived({ kind: 'circumcenter', a: a.id, b: b.id, c: c.id }, ['O', 'I', 'K', 'J']);
  return sketch.done(circle.id);
}

export function buildIntersection(elements: GeoElement[], first: CurveHit, second: CurveHit): BuildResult {
  if (first.id === second.id && first.edge === second.edge && first.axis === second.axis) {
    return { error: 'Hãy chọn hai đường khác nhau.' };
  }
  const sketch = new Sketch(elements);
  const a: CurveRef = { id: first.id, edge: first.edge, axis: first.axis };
  const b: CurveRef = { id: second.id, edge: second.edge, axis: second.axis };
  const hits = intersectionsOf(a, b, sketch.list);
  if (hits.length === 0) return { error: 'Hai đường này không cắt nhau.' };
  const created: string[] = [];
  hits.forEach((hit, index) => {
    // Giao điểm trùng điểm đã có (vd đỉnh chung) thì không tạo thêm
    if (sketch.existingPoint(hit, 1.5)) return;
    const p = sketch.derived({ kind: 'intersection', first: a, second: b, index });
    if (p) created.push(p.id);
  });
  return created.length ? sketch.done(...created) : { error: 'Giao điểm đã có sẵn trên hình.' };
}

/** Lấy các giao điểm đã tìm thấy (một chạm, hoặc tất cả giao điểm của đối tượng đang chọn) */
export function buildCrossings(elements: GeoElement[], crossings: Crossing[]): BuildResult {
  const sketch = new Sketch(elements);
  const created: string[] = [];
  for (const c of crossings) {
    if (sketch.existingPoint(c, 2.5)) continue;
    const p = sketch.crossing(c);
    if (p) created.push(p.id);
  }
  return created.length ? sketch.done(...created) : { error: 'Giao điểm đã có sẵn trên hình.' };
}

/**
 * Giao điểm cho các đối tượng đang chọn: một đối tượng → mọi chỗ nó cắt hình khác;
 * nhiều đối tượng → chỗ chúng cắt lẫn nhau.
 */
export function selectionCrossings(elements: GeoElement[], ids: string[]): Crossing[] {
  if (ids.length === 0) return [];
  const all = findCrossings(elements, ids);
  if (ids.length === 1) return all;
  const id = (ref: CurveRef) => ('id' in ref ? ref.id : '');
  const among = all.filter((c) => ids.includes(id(c.first)) && ids.includes(id(c.second)));
  if (among.length) return among;
  // Khoanh vùng chọn hai đoạn thì dính cả các điểm đầu mút: chỉ xét phần không phải điểm
  const shapes = ids.filter((i) => elements.some((e) => e.id === i && e.type !== 'point'));
  return shapes.length === 2 ? extendedCrossing(elements, shapes[0], shapes[1]) : [];
}

/** Xa hơn mức này (px) coi như hai đường gần song song, không gợi ý */
const EXTENSION_LIMIT = 1500;

/** Hai đoạn / tia / đường được chọn chỉ cắt nhau khi kéo dài: giao điểm nằm trên phần kéo dài */
function extendedCrossing(elements: GeoElement[], a: string, b: string): Crossing[] {
  const pair = [a, b].map((id) => elements.find((e) => e.id === id));
  const straight = pair.flatMap((e) => (e && !e.hidden && (e.type === 'segment' || e.type === 'line') ? [e] : []));
  if (straight.length !== 2) return [];
  const first = { id: a };
  const second = { id: b };
  const hit = intersectionsOf(first, second, elements)[0];
  if (!hit) return [];
  /** Khoảng cách từ giao điểm tới phần đang vẽ của đối tượng */
  const gaps = straight.map((el) => {
    const { t } = projectOnLine(hit, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 });
    const min = el.type === 'line' && !el.isRay ? -Infinity : 0;
    const max = el.type === 'line' ? Infinity : 1;
    return Math.max(0, min - t, t - max) * Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
  });
  const taken = elements.some((e) => e.type === 'point' && !e.hidden && Math.hypot(e.x - hit.x, e.y - hit.y) < 2.5);
  if (taken || Math.max(...gaps) < 0.6 || Math.max(...gaps) > EXTENSION_LIMIT) return [];
  return [{ x: hit.x, y: hit.y, first, second, index: 0 }];
}

export function buildPolygon(elements: GeoElement[], vertices: Vec[]): BuildResult {
  const sketch = new Sketch(elements);
  const polyId = newId('poly');
  const used: PointElement[] = [];
  vertices.forEach((v, i) => {
    let p = sketch.existingPoint(v);
    if (!p) {
      p = sketch.point(v);
      // Đỉnh không nằm trên hình có sẵn: là đỉnh điều khiển của đa giác
      if (!p.attachedTo && !p.def) {
        p.attachedTo = { elementId: polyId, type: 'polygon', edgeIndex: i };
        p.constraintMode = 'control';
      }
    }
    if (!used.includes(p)) used.push(p);
  });
  if (used.length < 3) return { error: 'Đa giác cần ít nhất 3 đỉnh khác nhau.' };
  sketch.add({
    id: polyId,
    type: 'polygon',
    points: used.flatMap((p) => [p.x, p.y]),
    stroke: '#2563eb',
    strokeWidth: 2,
    strokeStyle: 'solid',
    fill: 'rgba(59, 130, 246, 0.2)',
    closed: true,
  });
  return sketch.done(polyId);
}

export interface FunctionParams {
  expr: string;
  xMin: number;
  xMax: number;
  unit: number;
  showAxes: boolean;
  showEndpoints: boolean;
  color: string;
  name?: string;
  showFormula?: boolean;
  showTable?: boolean;
  showTablePoints?: boolean;
  tableXs?: string;
  yFrom?: number;
  yTo?: number;
}

/** Đồ thị hàm số gắn với điểm gốc O (dùng lại điểm O nếu đã có) */
export function buildFunction(elements: GeoElement[], params: FunctionParams, preferredOrigin: Vec): Built {
  const sketch = new Sketch(elements);
  let origin = elements.find(
    (e): e is PointElement => e.type === 'point' && e.label === 'O' && !e.def && !e.hidden,
  );
  if (!origin) {
    origin = sketch.add({
      id: newId('pt'),
      type: 'point',
      x: preferredOrigin.x,
      y: preferredOrigin.y,
      // Tên O đã dùng cho điểm khác (vd tâm đường tròn) thì thêm dấu phẩy để không trùng
      label: elements.some((e) => e.type === 'point' && e.label === 'O') ? "O'" : 'O',
      labelOffset: { x: -16, y: 5 },
      ...POINT_STYLE,
    });
  }
  const { color, ...rest } = params;
  const graph: FunctionElement = {
    id: newId('func'),
    type: 'function',
    ox: origin.x,
    oy: origin.y,
    stroke: color,
    strokeWidth: 2,
    strokeStyle: 'solid',
    ...rest,
  };
  sketch.add(graph);
  return sketch.done(graph.id);
}
