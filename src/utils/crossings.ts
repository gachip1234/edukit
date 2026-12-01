/** Tìm những chỗ các đối tượng đang cắt nhau trên bảng mà chưa có điểm */
import type { CurveRef, GeoElement } from '../types/geometry';
import { curveOf, intersectionsOf, projectOnLine, type Vec } from './dynamicGeometry';
import { axesAt, clipOf } from './functionGraph';

export interface Crossing extends Vec {
  first: CurveRef;
  second: CurveRef;
  /** Thứ tự trong các giao điểm của hai đường */
  index: number;
}

interface Item {
  ref: CurveRef;
  /** Mã đối tượng sở hữu đường này */
  id: string;
  graph?: boolean;
  /** Điểm có nằm trên phần được vẽ không (đường thẳng toán học dài vô hạn) */
  contains: (p: Vec) => boolean;
  /** Hai đầu mút (đoạn thẳng, cạnh) */
  ends: Vec[];
}

const TOL = 0.6;

function segmentItem(ref: CurveRef, id: string, a: Vec, b: Vec, min = 0, max = 1): Item {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return {
    ref,
    id,
    contains: (p) => {
      const { t } = projectOnLine(p, a, b);
      return t >= min - TOL / len && t <= max + TOL / len;
    },
    ends: [min === 0 ? a : null, max === 1 ? b : null].filter((v): v is Vec => v !== null),
  };
}

function itemsOf(elements: GeoElement[]): Item[] {
  const items: Item[] = [];
  for (const el of elements) {
    if (el.hidden) continue;
    if (el.type === 'segment') {
      items.push(segmentItem({ id: el.id }, el.id, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }));
    } else if (el.type === 'line') {
      const a = { x: el.x1, y: el.y1 };
      const b = { x: el.x2, y: el.y2 };
      items.push(segmentItem({ id: el.id }, el.id, a, b, el.isRay ? 0 : -Infinity, Infinity));
    } else if (el.type === 'polygon') {
      const n = el.points.length / 2;
      for (let edge = 0; edge < (el.closed ? n : n - 1); edge++) {
        const j = (edge + 1) % n;
        const a = { x: el.points[2 * edge], y: el.points[2 * edge + 1] };
        const b = { x: el.points[2 * j], y: el.points[2 * j + 1] };
        items.push(segmentItem({ id: el.id, edge }, el.id, a, b));
      }
    } else if (el.type === 'circle') {
      items.push({ ref: { id: el.id }, id: el.id, contains: () => true, ends: [] });
    } else if (el.type === 'function') {
      const clip = clipOf(el, elements);
      const drawn = (p: Vec) => !clip || (p.y >= clip.top - TOL && p.y <= clip.bottom + TOL);
      items.push({ ref: { id: el.id }, id: el.id, graph: true, contains: drawn, ends: [] });
      const axes = axesAt(el, elements);
      if (!axes) continue;
      // Trục chỉ dùng để lấy giao điểm với đồ thị (nghiệm, tung độ gốc)
      items.push(
        { ref: { id: el.id, axis: 'x' }, id: el.id, contains: (p) => p.x >= axes.left && p.x <= axes.right, ends: [] },
        { ref: { id: el.id, axis: 'y' }, id: el.id, contains: (p) => p.y >= axes.top && p.y <= axes.bottom, ends: [] },
      );
    }
  }
  return items;
}

const isAxis = (item: Item) => 'axis' in item.ref && !!item.ref.axis;

/**
 * Mọi giao điểm thật sự (nằm trên phần được vẽ) chưa có điểm nào đặt vào.
 * `only`: chỉ lấy giao điểm có dính tới các đối tượng này.
 */
export function findCrossings(elements: GeoElement[], only?: string[]): Crossing[] {
  if (only) return search(elements, only);
  // Di chuột khi đang dựng hình gọi liên tục: hình không đổi thì dùng lại kết quả
  const same = last && last.from.length === elements.length && elements.every((e, i) => e === last!.from[i]);
  if (!same) last = { from: elements.slice(), found: search(elements) };
  return last!.found;
}

let last: { from: GeoElement[]; found: Crossing[] } | null = null;

function search(elements: GeoElement[], only?: string[]): Crossing[] {
  const items = itemsOf(elements);
  const map = new Map(elements.map((e) => [e.id, e]));
  const curves = items.map((item) => curveOf(item.ref, map));
  const taken: Vec[] = elements.flatMap((e) => (e.type === 'point' && !e.hidden ? [e] : []));
  const out: Crossing[] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const p = items[i];
      const q = items[j];
      const axis = isAxis(p) || isAxis(q);
      if (axis ? !(p.graph || q.graph) : p.id === q.id) continue;
      if (only && !(only.includes(p.id) && !isAxis(p)) && !(only.includes(q.id) && !isAxis(q))) continue;
      if (!curves[i] || !curves[j]) continue;
      intersectionsOf(p.ref, q.ref, map).forEach((hit, index) => {
        if (!p.contains(hit) || !q.contains(hit)) return;
        const atEnd = (item: Item) => item.ends.some((e) => Math.hypot(e.x - hit.x, e.y - hit.y) < 2);
        // Chỗ hai cạnh chung đầu mút không phải là "cắt nhau"
        if (atEnd(p) && atEnd(q)) return;
        const near = (v: Vec) => Math.hypot(v.x - hit.x, v.y - hit.y) < 2.5;
        if (taken.some(near) || out.some(near)) return;
        out.push({ x: hit.x, y: hit.y, first: p.ref, second: q.ref, index });
      });
    }
  }
  return out;
}

export function crossingNear(elements: GeoElement[], pos: Vec, range: number): Crossing | undefined {
  let best: Crossing | undefined;
  let bestDistance = range;
  for (const c of findCrossings(elements)) {
    const d = Math.hypot(c.x - pos.x, c.y - pos.y);
    if (d <= bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
