/** Hình vẽ của đồ thị y = f(x) (hệ trục, đường cong, bảng giá trị, công thức), dùng chung cho bảng vẽ và xuất SVG / TikZ */
import type { FunctionElement, GeoElement } from '../types/geometry';
import { compileExpression, functionLatex } from './expression';
import { drawnDomain, OVERHANG } from './graphIntersections';
import { cachedLatexSize } from './latexRenderer';
import { formatValue, tableLayout, tableRows, type TableCell, type TableRow } from './valueTable';

export interface Tick {
  value: number;
  x: number;
  y: number;
}

/** Điểm của bảng giá trị trên đồ thị, kèm nét dóng xuống hai trục */
export interface GraphMark {
  x: number;
  y: number;
  guides: number[][];
  /** Điểm nằm trên trục: hướng nên đẩy số ghi trên trục để tránh đường cong */
  shiftX?: -1 | 1;
  shiftY?: -1 | 1;
}

/** Số ghi trên trục (vạch chia và giá trị của bảng); (x, y) là tâm của chữ */
export interface AxisValue {
  x: number;
  y: number;
  text: string;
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
  marks: GraphMark[];
  axisValues: AxisValue[];
  table: null | { cells: TableCell[]; left: number; top: number; width: number; height: number };
  formula: null | { latex: string; x: number; y: number; width: number; height: number };
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Giá trị lớn hơn mức này (đơn vị) coi như vượt khỏi hình */
export const GRAPH_LIMIT = 30;
/** Cỡ chữ công thức trên bảng vẽ: màn hình điện thoại (dọc hoặc ngang) dùng chữ nhỏ hơn */
export const formulaSize = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(max-width: 639px), (max-height: 500px) and (pointer: coarse)').matches
    ? 14
    : 18;
/** Đồ thị kéo dài quá (tiệm cận, giá trị rất lớn) được cắt ở mức này khi không có đồ thị nào cần cao hơn */
export const AUTO_LIMIT = 5;
const STEPS = 240;

/** Khoảng tung độ được vẽ */
interface YWindow {
  lo: number;
  hi: number;
  /** Do người dùng đặt */
  manual?: boolean;
}

/** Khung tự động chừa thêm chỗ cho đoạn ló ra của đồ thị bình thường; khoảng người dùng đặt thì giữ đúng */
const slack = (el: FunctionElement, view: YWindow | null) =>
  view && !view.manual && !el.showEndpoints && !diverges(el) ? OVERHANG : 0;

/**
 * Đường cong trong khoảng tung độ cho phép, cắt gọn đúng tại mép.
 * `exact`: chỉ lấy đúng đoạn [a; b] (để tính phạm vi hệ trục, không kể đoạn ló ra).
 */
function sample(el: FunctionElement, view: YWindow | null = null, exact = false) {
  const fn = compileExpression(el.expr);
  const extra = exact ? 0 : slack(el, view);
  const lo = (view?.lo ?? -GRAPH_LIMIT) - extra;
  const hi = (view?.hi ?? GRAPH_LIMIT) + extra;
  const [a, b] = !fn || exact ? [el.xMin, el.xMax] : drawnDomain(el, fn);
  const branches: number[][] = [];
  const seen = { xMin: 0, xMax: 0, yMin: 0, yMax: 0 };
  /** Đầu trái / đầu phải bị cắt ở mép (không phải đầu mút thật của đồ thị) */
  let startCut = false;
  let endCut = false;
  let cut = false;
  if (fn && b > a) {
    const inside = (y: number) => Number.isFinite(y) && y >= lo - 1e-9 && y <= hi + 1e-9;
    /** Hoành độ xa nhất còn nằm trong khung khi đi từ `from` (trong) về phía `to` (ngoài) */
    const edge = (from: number, to: number) => {
      for (let k = 0; k < 40; k++) {
        const mid = (from + to) / 2;
        const y = fn(mid);
        if (inside(y) && Math.abs(y - fn(from)) < (hi - lo) / 2) from = mid;
        else to = mid;
      }
      return from;
    };
    let current: number[] = [];
    let previous = 0;
    const push = (x: number, y: number) => {
      current.push(el.ox + x * el.unit, el.oy - y * el.unit);
      previous = y;
      seen.xMin = Math.min(seen.xMin, x);
      seen.xMax = Math.max(seen.xMax, x);
      seen.yMin = Math.min(seen.yMin, y);
      seen.yMax = Math.max(seen.yMax, y);
    };
    const close = (clipped: boolean) => {
      branches.push(current);
      current = [];
      endCut = clipped;
      cut ||= clipped;
    };
    let before = a;
    for (let i = 0; i <= STEPS; i++) {
      const x = a + (i * (b - a)) / STEPS;
      const y = fn(x);
      const ok = inside(y);
      // Nhảy đột ngột đổi dấu = đi qua tiệm cận đứng → ngắt nét
      const jump = current.length > 0 && Math.abs(y - previous) > GRAPH_LIMIT / 3 && y * previous < 0;
      if (current.length && (!ok || jump)) {
        // Ra khỏi khung (NaN là hết miền xác định, không phải bị cắt)
        const out = !Number.isNaN(y);
        if (!ok) {
          const last = edge(before, x);
          if (last > before) push(last, fn(last));
        }
        close(out);
      }
      if (ok) {
        if (!current.length && i > 0) {
          const first = edge(x, before);
          const entered = !Number.isNaN(fn(before));
          cut ||= entered;
          if (!branches.length) startCut = entered;
          if (first < x) push(first, fn(first));
        }
        push(x, y);
        endCut = false;
      } else if (i === 0 && !Number.isNaN(y)) cut = true;
      before = x;
    }
    if (current.length) branches.push(current);
  }
  return { branches, startCut, endCut, cut, ...seen };
}

/** Đồ thị có chạy ra vô cùng (tiệm cận) hoặc vượt quá giới hạn vẽ không */
export function diverges(el: Pick<FunctionElement, 'expr' | 'xMin' | 'xMax'>) {
  const fn = compileExpression(el.expr);
  if (!fn) return false;
  return Array.from({ length: STEPS + 1 }, (_, i) => fn(el.xMin + (i * (el.xMax - el.xMin)) / STEPS)).some(
    (y) => !Number.isNaN(y) && Math.abs(y) > GRAPH_LIMIT,
  );
}

/**
 * Khoảng tung độ chung của các đồ thị cùng gốc, theo đơn vị `unit`. Trả về null khi không cần cắt.
 * Tự động: chỉ đồ thị kéo dài quá bị cắt; khung luôn đủ chứa trọn các đồ thị bình thường và điểm của bảng.
 */
function viewWindow(group: FunctionElement[], unit: number): YWindow | null {
  const manual = group.filter((g) => g.yFrom !== undefined && g.yTo !== undefined);
  if (manual.length) {
    return {
      lo: Math.min(...manual.map((g) => (g.yFrom! * g.unit) / unit)),
      hi: Math.max(...manual.map((g) => (g.yTo! * g.unit) / unit)),
      manual: true,
    };
  }
  const long = new Set(group.filter(diverges));
  if (!long.size) return null;
  let lo = -AUTO_LIMIT;
  let hi = AUTO_LIMIT;
  for (const g of group) {
    const k = g.unit / unit;
    const values = g.showTablePoints ? plotted(tableRows(g)).map((r) => r.y) : [];
    if (!long.has(g)) {
      const s = sample(g, null, true);
      values.push(s.yMin, s.yMax);
    }
    for (const y of values) {
      lo = Math.min(lo, y * k);
      hi = Math.max(hi, y * k);
    }
  }
  return { lo, hi };
}

/** Đổi khung sang đơn vị của đồ thị `el` */
const scaled = (view: YWindow | null, from: number, el: FunctionElement): YWindow | null =>
  view && { ...view, lo: (view.lo * from) / el.unit, hi: (view.hi * from) / el.unit };

/** Các đồ thị cùng gốc với `el`, trục đang vẽ bởi ai, và khung tung độ chung */
function frameOf(el: FunctionElement, elements: GeoElement[]) {
  const group = sameOriginAs(el, elements);
  const owner = group.find((e) => e.showAxes);
  const unit = (owner ?? group[0] ?? el).unit;
  const view = viewWindow(group, unit);
  const draw = (g: FunctionElement) => sample(g, scaled(view, unit, g));
  return { group, owner, view: scaled(view, unit, el), shared: owner ? axesOf(owner, group, scaled(view, unit, owner)) : null, draw };
}

/** Các giá trị của bảng vẽ được thành điểm trên đồ thị */
const plotted = (rows: TableRow[], view: YWindow | null = null) =>
  rows.filter(
    (r) => Number.isFinite(r.y) && r.y >= (view?.lo ?? -GRAPH_LIMIT) - 1e-9 && r.y <= (view?.hi ?? GRAPH_LIMIT) + 1e-9,
  );

const sameOriginAs = (el: FunctionElement, elements: GeoElement[]) =>
  elements.filter(
    (e): e is FunctionElement => e.type === 'function' && !e.hidden && Math.hypot(e.ox - el.ox, e.oy - el.oy) < 2.5,
  );

/** Hệ trục chung của các đồ thị cùng gốc, tính theo đơn vị của đồ thị `owner` */
function axesOf(owner: FunctionElement, group: FunctionElement[], view: YWindow | null): NonNullable<GraphGeometry['axes']> {
  let xLo = -2;
  let xHi = 2;
  let yLo = view?.manual ? view.lo : -1.5;
  let yHi = view?.manual ? view.hi : 2;
  for (const other of group) {
    const own = scaled(view, owner.unit, other);
    const s = sample(other, own, true);
    const k = other.unit / owner.unit;
    // Đồ thị bị cắt thì trục Ox chỉ cần dài tới phần còn vẽ
    xLo = Math.min(xLo, (s.cut ? s.xMin : other.xMin) * k);
    xHi = Math.max(xHi, (s.cut ? s.xMax : other.xMax) * k);
    if (!view?.manual) {
      yLo = Math.min(yLo, s.yMin * k);
      yHi = Math.max(yHi, s.yMax * k);
    }
    if (other.showTablePoints) {
      for (const r of plotted(tableRows(other), own)) {
        xLo = Math.min(xLo, r.x * k);
        xHi = Math.max(xHi, r.x * k);
        yLo = Math.min(yLo, r.y * k);
        yHi = Math.max(yHi, r.y * k);
      }
    }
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
  const { ox, oy, unit } = owner;
  return {
    left: ox + x0 * unit,
    right: ox + x1 * unit,
    top: oy - y1 * unit,
    bottom: oy - y0 * unit,
    xTicks: ticks(x0, x1).map((value) => ({ value, x: ox + value * unit, y: oy })),
    yTicks: ticks(y0, y1).map((value) => ({ value, x: ox, y: oy - value * unit })),
  };
}

/**
 * Xếp các số trên hai trục: số được đặt tránh phía có nét dóng đi qua, để nét đứt không gạch ngang chữ.
 * Số 0 đã có nhãn gốc tọa độ nên không ghi.
 */
function numberLabels(
  owner: FunctionElement,
  axes: GraphGeometry['axes'],
  points: GraphMark[],
): AxisValue[] {
  const { ox, oy, unit } = owner;
  type Side = { at: number; minus: boolean; plus: boolean; shift?: number };
  const xs = new Map<number, Side>();
  const ys = new Map<number, Side>();
  const entry = (map: Map<number, Side>, at: number) => {
    const key = Math.round(at * 10);
    const found = map.get(key) ?? { at, minus: false, plus: false };
    map.set(key, found);
    return found;
  };
  for (const t of axes?.xTicks ?? []) entry(xs, t.x);
  for (const t of axes?.yTicks ?? []) entry(ys, t.y);
  for (const p of points) {
    const offX = Math.abs(p.x - ox) > 1;
    const offY = Math.abs(p.y - oy) > 1;
    if (offX) {
      const side = entry(xs, p.x);
      // plus: có nét dóng phía dưới trục Ox (nơi mặc định ghi số)
      if (offY) side[p.y > oy ? 'plus' : 'minus'] = true;
      side.shift ??= p.shiftX;
    }
    if (offY) {
      const side = entry(ys, p.y);
      // minus: có nét dóng bên trái trục Oy (nơi mặc định ghi số)
      if (offX) side[p.x < ox ? 'minus' : 'plus'] = true;
      side.shift ??= p.shiftY;
    }
  }
  const half = (text: string) => text.length * 3 + 5;
  const labels: AxisValue[] = [];
  for (const s of xs.values()) {
    const text = formatValue((s.at - ox) / unit);
    // Nét dóng ở dưới trục thì số nhảy lên trên; hai phía đều có thì số lệch sang bên
    const above = s.plus && !s.minus;
    const aside = s.plus || s.minus ? (s.plus && s.minus ? 1 : 0) : s.shift ?? 0;
    labels.push({ x: s.at + aside * half(text), y: oy + (above ? -10 : 11), text });
  }
  for (const s of ys.values()) {
    const text = formatValue((oy - s.at) / unit);
    const right = s.minus && !s.plus;
    const dy = s.minus && s.plus ? -8 : s.minus || s.plus ? 0 : 8 * (s.shift ?? 0);
    labels.push({ x: ox + (right ? half(text) : -half(text) - 1), y: s.at + dy, text });
  }
  return labels;
}

/**
 * Các đồ thị chung gốc tọa độ dùng chung một hệ trục, do đồ thị đầu tiên (đang hiện, có trục) vẽ.
 */
export function graphGeometry(el: FunctionElement, elements: GeoElement[]): GraphGeometry {
  const { group, owner, view, shared, draw } = frameOf(el, elements);
  const own = sample(el, view);
  const axes = owner?.id === el.id ? shared : null;

  const endpoints: { x: number; y: number }[] = [];
  if (el.showEndpoints && own.branches.length) {
    const first = own.branches[0];
    const last = own.branches[own.branches.length - 1];
    if (!own.startCut) endpoints.push({ x: first[0], y: first[1] });
    if (!own.endCut) endpoints.push({ x: last[last.length - 2], y: last[last.length - 1] });
  }

  const rows = el.showTable || el.showTablePoints ? tableRows(el) : [];

  // Điểm tọa độ và nét dóng
  const marksOf = (graph: FunctionElement, from: TableRow[]) => {
    const f = compileExpression(graph.expr);
    return plotted(from, graph === el ? view : frameOf(graph, elements).view).map((r): GraphMark => {
      const x = graph.ox + r.x * graph.unit;
      const y = graph.oy - r.y * graph.unit;
      const offX = Math.abs(x - graph.ox) > 1;
      const offY = Math.abs(y - graph.oy) > 1;
      // Nét dóng vẽ từ trục ra điểm: các nét chồng nhau trùng nhịp đứt, không bị thành nét liền
      const mark: GraphMark = { x, y, guides: offX && offY ? [[x, graph.oy, x, y], [graph.ox, y, x, y]] : [] };
      if (f && !offY) {
        // Cắt trục Ox: ghi số về phía đường cong không đi xuống dưới trục
        const [before, after] = [f(r.x - 0.2), f(r.x + 0.2)];
        if (before < 0 !== after < 0) mark.shiftX = after < 0 ? -1 : 1;
      }
      // Cắt trục Oy: ghi số (bên trái trục) tránh nhánh đường cong phía bên trái
      if (f && !offX) mark.shiftY = f(r.x - 0.2) >= r.y ? 1 : -1;
      return mark;
    });
  };
  const marks = el.showTablePoints ? marksOf(el, rows) : [];

  // Số trên trục: đồ thị vẽ hệ trục ghi cho cả nhóm; không có hệ trục thì mỗi đồ thị tự ghi
  const axisValues = axes
    ? numberLabels(
        el,
        axes,
        group.flatMap((g) => (g.showTablePoints ? marksOf(g, tableRows(g)) : [])),
      )
    : !owner && marks.length
    ? numberLabels(el, null, marks)
    : [];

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
  for (const m of marks) {
    xs.push(m.x - 4, m.x + 4);
    ys.push(m.y - 4, m.y + 4);
  }
  for (const v of axisValues) {
    xs.push(v.x - 18, v.x + 18);
    ys.push(v.y - 8, v.y + 8);
  }

  // Bảng giá trị: mặc định nằm dưới hình, nhiều bảng cùng gốc thì xếp chồng
  let table: GraphGeometry['table'] = null;
  if (el.showTable && rows.length) {
    const probe = tableLayout(rows, 0, 0);
    let left = el.ox - probe.width / 2;
    const lowest = Math.max(shared?.bottom ?? el.oy, ...group.map((g) => g.oy - draw(g).yMin * g.unit));
    const above = group.filter((g) => g.showTable && !g.tableOffset);
    let top = lowest + 22 + Math.max(0, above.findIndex((g) => g.id === el.id)) * (probe.height + 10);
    if (el.tableOffset) {
      left = el.ox + el.tableOffset.x;
      top = el.oy + el.tableOffset.y;
    }
    table = tableLayout(rows, left, top);
    xs.push(left - 1, left + table.width + 1);
    ys.push(top - 1, top + table.height + 1);
  }

  // Công thức: mặc định đặt cạnh đầu mút bên phải của đồ thị
  let formula: GraphGeometry['formula'] = null;
  if (el.showFormula && own.branches.length) {
    const latex = functionLatex(el.expr, el.name);
    const last = own.branches[own.branches.length - 1];
    const fontSize = formulaSize();
    const size = cachedLatexSize(latex, fontSize, el.stroke) ?? {
      // Ước lượng (hơi dư) theo cỡ chữ, dùng khi ảnh công thức chưa dựng xong
      width: Math.min(260, (latex.replace(/\\[a-z]+|[{}^]/gi, '').length * fontSize) / 2 + 24),
      height: Math.round(((latex.includes('frac') ? 44 : 24) * fontSize) / 18) + 8,
    };
    const x = el.formulaOffset ? el.ox + el.formulaOffset.x : last[last.length - 2] + 8;
    let y = el.formulaOffset ? el.oy + el.formulaOffset.y : last[last.length - 1] - size.height / 2;
    // Vị trí mặc định không đè lên trục Ox và chữ "x": đẩy hẳn lên trên hoặc xuống dưới trục
    const onAxis = shared && x < shared.right + 4 && x + size.width > shared.left && y < el.oy + 24 && y + size.height > el.oy - 8;
    if (!el.formulaOffset && onAxis) y = last[last.length - 1] > el.oy ? el.oy + 24 : el.oy - 8 - size.height;
    formula = { latex, x, y, ...size };
    xs.push(x, x + size.width);
    ys.push(y, y + size.height);
  }

  return {
    branches: own.branches,
    endpoints,
    axes,
    marks,
    axisValues,
    table,
    formula,
    bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
  };
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlaps = (a: Box, b: Box, gap = 3) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** Khoảng cách từ khung chữ đến các nhánh đường cong */
function distance(box: Box, branches: number[][]) {
  let best = Infinity;
  for (const b of branches) {
    for (let i = 0; i < b.length; i += 2) {
      const dx = Math.max(box.x - b[i], 0, b[i] - box.x - box.width);
      const dy = Math.max(box.y - b[i + 1], 0, b[i + 1] - box.y - box.height);
      best = Math.min(best, Math.hypot(dx, dy));
    }
  }
  return best;
}

/**
 * Tìm chỗ trống gần đồ thị `el` nhất cho công thức: trong màn hình, không đè lên công thức khác,
 * bảng giá trị, đường cong, trục tọa độ và các số ghi trên trục.
 */
function freeSpot(el: FunctionElement, elements: GeoElement[], size: Box, taken: Box[], right: number) {
  const { group, shared } = frameOf(el, elements);
  const graphs = group.map((g) => ({ id: g.id, graph: graphGeometry(g, elements) }));
  const own = graphs.find((g) => g.id === el.id)!.graph;
  const others = graphs.filter((g) => g.id !== el.id).flatMap((g) => g.graph.branches);
  const curves = graphs.flatMap((g) => g.graph.branches);
  const blocked = [...taken];
  for (const { graph } of graphs) {
    for (const m of graph.marks) blocked.push({ x: m.x - 4, y: m.y - 4, width: 8, height: 8 });
    for (const v of graph.axisValues) blocked.push({ x: v.x - 9, y: v.y - 6, width: 18, height: 12 });
  }
  if (shared) {
    // Trục Ox kèm số và chữ "x" phía dưới, trục Oy kèm số bên trái và chữ "y" bên phải
    blocked.push({ x: shared.left, y: el.oy - 5, width: shared.right - shared.left, height: 24 });
    blocked.push({ x: el.ox - 18, y: shared.top - 4, width: 36, height: shared.bottom - shared.top + 8 });
  }

  const { bounds } = own;
  const top = Math.max(4, Math.min(bounds.minY, shared?.top ?? bounds.minY) - 3 * size.height);
  const bottom = Math.max(bounds.maxY, shared?.bottom ?? bounds.maxY) + 3 * size.height;
  const end = own.branches[own.branches.length - 1];
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = top; y <= bottom; y += 6) {
    for (let x = 4; x + size.width <= right; x += 6) {
      const box = { x, y, width: size.width, height: size.height };
      if (blocked.some((b) => overlaps(box, b, 1))) continue;
      const near = distance(box, own.branches);
      if (near < 4 || distance(box, curves) < 4) continue;
      // Gần đường cong của mình hơn đường khác (khỏi nhầm), rồi ưu tiên phía đầu mút bên phải
      const confused = others.length && distance(box, others) < near + 6 ? 40 : 0;
      const toEnd = Math.hypot(x + size.width / 2 - end[end.length - 2], y + size.height / 2 - end[end.length - 1]);
      const score = near + confused + toEnd * 0.15;
      if (!best || score < best.score) best = { x, y, score };
    }
  }
  return best;
}

/**
 * Xếp công thức khi dựng, sửa đồ thị hoặc bật công thức. Chỗ mặc định tràn khỏi mép `right` (màn hình hẹp,
 * khung chat che) hoặc đè lên công thức / bảng giá trị khác thì chuyển đến chỗ trống gần đó; trên điện thoại
 * còn tránh cả chữ bị đường cong cắt ngang. Chỗ máy đã xếp được tính lại, chỗ kéo bằng tay giữ nguyên.
 */
export function keepFormulaVisible(elements: GeoElement[], ids: string[], right: number): GeoElement[] {
  const auto = new Set(elements.flatMap((e) => (e.type === 'function' && e.formulaAuto ? [e.id] : [])));
  let result = elements.map((e) =>
    auto.has(e.id) ? { ...e, formulaOffset: undefined, formulaAuto: undefined } : e,
  );
  const graphs = result.filter((e): e is FunctionElement => e.type === 'function' && !e.hidden);
  const taken: Box[] = [];
  for (const g of graphs) {
    const { table, formula } = graphGeometry(g, result);
    if (table) taken.push({ x: table.left, y: table.top, width: table.width, height: table.height });
    if (formula && g.formulaOffset) taken.push(formula);
  }
  const compact = formulaSize() < 18;
  // Công thức có sẵn giữ chỗ trước, công thức của đồ thị mới xếp sau
  const queue = graphs.filter((g) => !g.formulaOffset);
  queue.sort((a, b) => Number(ids.includes(a.id)) - Number(ids.includes(b.id)));
  for (const g of queue) {
    const el = result.find((e) => e.id === g.id) as FunctionElement;
    const { formula } = graphGeometry(el, result);
    if (!formula) continue;
    const outside =
      (ids.includes(el.id) || auto.has(el.id)) && (formula.x + formula.width > right || formula.y < 4);
    const crossed =
      compact && distance(formula, frameOf(el, result).group.flatMap((o) => graphGeometry(o, result).branches)) < 1;
    const spot =
      outside || crossed || taken.some((b) => overlaps(formula, b))
        ? freeSpot(el, result, formula, taken, right)
        : null;
    if (!spot) {
      taken.push(formula);
      continue;
    }
    taken.push({ ...formula, x: spot.x, y: spot.y });
    result = result.map((e) =>
      e.id === el.id ? { ...el, formulaOffset: { x: spot.x - el.ox, y: spot.y - el.oy }, formulaAuto: true } : e,
    );
  }
  return result;
}

/** Đồ thị đang vẽ hệ trục tại gốc của `el` (nếu có) và phạm vi hệ trục đó */
export function axesAt(el: FunctionElement, elements: GeoElement[]) {
  const { owner, shared } = frameOf(el, elements);
  return owner?.id === el.id ? shared : null;
}

/** Mép trên, dưới (px) của phần đồ thị được vẽ; null khi đồ thị không bị giới hạn */
export function clipOf(el: FunctionElement, elements: GeoElement[]) {
  const { view } = frameOf(el, elements);
  const extra = slack(el, view);
  return view && { top: el.oy - (view.hi + extra) * el.unit, bottom: el.oy - (view.lo - extra) * el.unit };
}

/** Khoảng trục Oy người dùng đã đặt cho hệ trục của `el`, theo đơn vị của `el` */
export function axisRange(el: FunctionElement, elements: GeoElement[]) {
  const { view } = frameOf(el, elements);
  return view?.manual ? { from: +view.lo.toFixed(4), to: +view.hi.toFixed(4) } : null;
}

/** Đặt (hoặc bỏ) khoảng trục Oy cho mọi đồ thị chung gốc với đồ thị `id` */
export function setAxisRange(elements: GeoElement[], id: string, range: { from: number; to: number } | null): GeoElement[] {
  const target = elements.find((e): e is FunctionElement => e.id === id && e.type === 'function');
  if (!target) return elements;
  const ids = new Set([id, ...sameOriginAs(target, elements).map((g) => g.id)]);
  return elements.map((el) =>
    el.type === 'function' && ids.has(el.id)
      ? {
          ...el,
          yFrom: range ? (range.from * target.unit) / el.unit : undefined,
          yTo: range ? (range.to * target.unit) / el.unit : undefined,
        }
      : el,
  );
}
