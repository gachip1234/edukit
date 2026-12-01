/**
 * Nhận ra cách dựng của hình do máy tạo (AI, bộ giải đề, lệnh gõ, mẫu hình) từ chính tọa độ của nó,
 * để khi kéo điểm gốc thì trung điểm, chân đường cao, giao điểm, tiếp điểm... vẫn đúng.
 *
 * Quy tắc an toàn: một điểm chỉ được dựng từ các điểm tạo TRƯỚC nó (điểm gốc luôn tự do,
 * không tạo vòng phụ thuộc), và cách dựng nào làm hình bị xê dịch thì bị bỏ.
 */
import type { CircleDef, CircleElement, GeoElement, PointDef, PointElement } from '../types/geometry';
import { circumcircle, computeBindings, intersectionsOf, projectOnLine, solve, type Vec } from './dynamicGeometry';

/** Sai số tọa độ (px) — hình máy tạo được làm tròn tới 0.1px */
const TOL = 0.8;
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

interface Edge {
  /** Điểm ở hai đầu */
  a: PointElement;
  b: PointElement;
  elementId: string;
  type: 'segment' | 'line' | 'polygon';
  edgeIndex?: number;
  ticks?: number;
}

export function inferDependencies(elements: GeoElement[], protectedIds: ReadonlySet<string> = new Set()): GeoElement[] {
  const bindings = computeBindings(elements);
  const points = elements.filter((e): e is PointElement => e.type === 'point');
  const order = new Map(points.map((p, i) => [p.id, i]));
  const byId = new Map(points.map((p) => [p.id, p]));

  const edges: Edge[] = [];
  for (const el of elements) {
    const ids = bindings.get(el.id) ?? [];
    const add = (i: number, j: number, type: Edge['type'], edgeIndex?: number) => {
      const a = byId.get(ids[i] ?? '');
      const b = byId.get(ids[j] ?? '');
      if (a && b && a !== b) {
        edges.push({ a, b, elementId: el.id, type, edgeIndex, ticks: el.type === 'segment' ? el.ticks : undefined });
      }
    };
    if (el.type === 'segment' || el.type === 'line') add(0, 1, el.type);
    if (el.type === 'polygon') ids.forEach((_, i) => add(i, (i + 1) % ids.length, 'polygon', i));
  }
  const circles = elements.filter((e): e is CircleElement => e.type === 'circle');
  const rightAngles = elements.filter((e) => e.type === 'right_angle');

  const defs = new Map<string, PointDef>();
  const circleDefs = new Map<string, CircleDef>();
  const sliders = new Map<string, NonNullable<PointElement['attachedTo']>>();
  const settled = (p: PointElement) => protectedIds.has(p.id) || !!p.def || !!p.attachedTo;

  /** Điểm p nằm trên cạnh e, không trùng đầu mút (đường thẳng: được nằm ngoài khoảng ab) */
  const within = (p: PointElement, e: Edge) => {
    if (e.a === p || e.b === p) return false;
    const f = projectOnLine(p, e.a, e.b);
    if (dist(f, p) > TOL) return false;
    return e.type === 'line' || (f.t > 0.01 && f.t < 0.99);
  };

  for (const p of points) {
    if (settled(p)) continue;
    const earlier = (...qs: PointElement[]) => qs.every((q) => order.get(q.id)! < order.get(p.id)!);
    const isMid = (a: Vec, b: Vec) => dist(p, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) <= TOL;
    const others = edges.filter((e) => within(p, e) && earlier(e.a, e.b));

    // 1. Trung điểm được đánh dấu hai nửa bằng nhau
    const halves = edges.filter((e) => e.ticks && (e.a === p || e.b === p));
    const far = (e: Edge) => (e.a === p ? e.b : e.a);
    let found: PointDef | undefined;
    for (const h of halves) {
      for (const k of halves) {
        if (found || h === k || h.ticks !== k.ticks) continue;
        const a = far(h);
        const b = far(k);
        if (a !== b && earlier(a, b) && isMid(a, b)) found = { kind: 'midpoint', a: a.id, b: b.id };
      }
    }

    // 2. Giao điểm của hai đường cắt nhau tại đây
    for (let i = 0; !found && i < others.length; i++) {
      for (let j = i + 1; !found && j < others.length; j++) {
        const e = others[i];
        const f = others[j];
        const sin =
          Math.abs((e.b.x - e.a.x) * (f.b.y - f.a.y) - (e.b.y - e.a.y) * (f.b.x - f.a.x)) /
          (dist(e.a, e.b) * dist(f.a, f.b));
        if (sin > 0.05) {
          found = { kind: 'intersection', first: { pts: [e.a.id, e.b.id] }, second: { pts: [f.a.id, f.b.id] }, index: 0 };
        }
      }
    }

    // 3. Tiếp điểm và chân đường vuông góc (nhận ra từ ký hiệu góc vuông tại p)
    for (const mark of rightAngles) {
      if (found) break;
      const ids = bindings.get(mark.id) ?? [];
      if (ids[0] !== p.id) continue;
      const arms = [byId.get(ids[1] ?? ''), byId.get(ids[2] ?? '')].filter((q): q is PointElement => !!q);
      if (arms.length !== 2) continue;
      for (const c of circles) {
        const o = byId.get(bindings.get(c.id)?.[0] ?? '');
        const m = arms.find((q) => q !== o);
        if (found || !o || !m || !arms.includes(o) || Math.abs(dist(p, o) - c.radius) > TOL) continue;
        if (!earlier(o, m) || dist(m, o) <= c.radius + TOL) continue;
        const cross = (m.x - c.cx) * (p.y - c.cy) - (m.y - c.cy) * (p.x - c.cx);
        found = { kind: 'tangent', from: m.id, circle: c.id, side: cross >= 0 ? 1 : -1 };
      }
      // Đường đáy: cạnh chứa p, hoặc đường qua hai điểm cũ mà p nằm trên đó
      for (const source of arms) {
        const along = arms.find((q) => q !== source)!;
        const base =
          others.find((e) => dist(projectOnLine(source, e.a, e.b), p) <= TOL) ??
          edges.find(
            (e) =>
              (e.a === along || e.b === along) &&
              e.a !== p &&
              e.b !== p &&
              earlier(e.a, e.b) &&
              dist(projectOnLine(source, e.a, e.b), p) <= TOL,
          );
        if (!found && base && earlier(source) && source !== base.a && source !== base.b) {
          found = { kind: 'foot', p: source.id, a: base.a.id, b: base.b.id };
        }
      }
    }

    // 4. Trung điểm của một cạnh có sẵn
    const midEdge = !found && others.find((e) => isMid(e.a, e.b));
    if (midEdge) found = { kind: 'midpoint', a: midEdge.a.id, b: midEdge.b.id };

    // 5. Đỉnh thứ tư của hình bình hành
    if (!found) {
      const neighbours = edges.filter((e) => e.a === p || e.b === p).map(far);
      for (const a of neighbours) {
        for (const c of neighbours) {
          if (found || a === c || !earlier(a, c)) continue;
          for (const e of edges) {
            if (found || (e.a !== a && e.b !== a)) continue;
            const b = e.a === a ? e.b : e.a;
            if (b === p || b === c || !earlier(b)) continue;
            const closes = edges.some((f) => (f.a === b && f.b === c) || (f.a === c && f.b === b));
            if (closes && dist(p, { x: a.x + c.x - b.x, y: a.y + c.y - b.y }) <= TOL) {
              found = { kind: 'parallelogram', a: a.id, b: b.id, c: c.id };
            }
          }
        }
      }
    }

    if (found) defs.set(p.id, found);
    else if (others.length) {
      const e = others[0];
      sliders.set(p.id, { elementId: e.elementId, type: e.type, edgeIndex: e.edgeIndex });
    }
  }

  /** Điểm q có phụ thuộc (trực tiếp hoặc gián tiếp) vào điểm target không */
  const dependsOn = (q: string, target: string, seen = new Set<string>()): boolean => {
    if (q === target) return true;
    if (seen.has(q)) return false;
    seen.add(q);
    const d = defs.get(q) ?? byId.get(q)?.def;
    if (!d) return false;
    const refs = Object.values(d).flatMap((v) =>
      typeof v === 'string' ? [v] : typeof v === 'object' && 'pts' in v ? (v.pts as string[]) : [],
    );
    return refs.some((r) => byId.has(r) && dependsOn(r, target, seen));
  };

  for (const c of circles) {
    if (protectedIds.has(c.id) || c.def) continue;
    const center = byId.get(bindings.get(c.id)?.[0] ?? '');
    const on = points.filter((p) => p !== center && Math.abs(dist(p, { x: c.cx, y: c.cy }) - c.radius) <= TOL);
    /** Điểm chưa có quan hệ nào — có thể dùng để định đường tròn */
    const definers = on.filter((p) => !p.def && !p.attachedTo && !defs.has(p.id) && !sliders.has(p.id));
    let used: string[] = [];
    const centerIsOwn = !!center && !settled(center) && !defs.has(center.id) && !sliders.has(center.id);
    const centerDepends = !!center && !centerIsOwn;
    if ((!center || centerIsOwn) && definers.length >= 3) {
      const [a, b, d] = definers;
      const cc = circumcircle(a, b, d);
      if (cc && Math.hypot(cc.x - c.cx, cc.y - c.cy) <= TOL * 2) {
        circleDefs.set(c.id, { kind: 'circumcircle', a: a.id, b: b.id, c: d.id });
        if (center) defs.set(center.id, { kind: 'circumcenter', a: a.id, b: b.id, c: d.id });
        used = [a.id, b.id, d.id];
      }
    } else if (centerDepends && definers.length >= 1) {
      // Tâm đã được dựng / có sẵn → đường tròn đi qua một điểm nằm trên nó
      const through = definers.find((p) => dependsOn(center.id, p.id)) ?? definers[0];
      circleDefs.set(c.id, { kind: 'through', point: through.id });
      used = [through.id];
    }
    // Các điểm còn lại trên đường tròn trở thành điểm trượt
    for (const p of definers) {
      if (used.includes(p.id) || settled(p) || (center && dependsOn(center.id, p.id))) continue;
      sliders.set(p.id, { elementId: c.id, type: 'circle' });
    }
  }

  const apply = (): GeoElement[] =>
    elements.map((el) => {
      if (el.type === 'point') {
        const def = defs.get(el.id);
        if (def) return { ...el, def };
        const attachedTo = sliders.get(el.id);
        if (attachedTo) return { ...el, attachedTo, constraintMode: 'attached' as const };
      }
      if (el.type === 'circle' && circleDefs.has(el.id)) return { ...el, def: circleDefs.get(el.id) };
      return el;
    });

  // Kiểm tra: tính lại hình không được làm điểm nào xê dịch đáng kể
  let result = apply();
  for (let pass = 0; pass < 3; pass++) {
    const solved = solve(result, result);
    const bad = result.filter((el, i) => {
      const s = solved[i];
      return el.type === 'point' && s.type === 'point' && dist(el, s) > 2;
    });
    // Giao điểm có hai nghiệm: chọn đúng nghiệm
    for (const el of bad) {
      const d = defs.get(el.id);
      if (d?.kind === 'intersection') {
        const hits = intersectionsOf(d.first, d.second, result);
        const i = hits.findIndex((h) => dist(h, el as PointElement) <= 2);
        if (i >= 0) {
          defs.set(el.id, { ...d, index: i });
          continue;
        }
      }
      defs.delete(el.id);
      sliders.delete(el.id);
    }
    if (bad.length === 0) break;
    result = apply();
  }
  return result;
}
