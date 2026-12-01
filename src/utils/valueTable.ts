/** Bảng giá trị của hàm số: chọn x đẹp, tính y, kích thước các ô */
import type { FunctionElement } from '../types/geometry';
import { compileExpression, type MathFn } from './expression';

export interface TableRow {
  x: number;
  /** NaN nếu hàm số không xác định tại x */
  y: number;
}

const COUNT = 5;
const MAX_CUSTOM = 9;
const usable = (v: number) => Number.isFinite(v) && Math.abs(v) < 1e5;
const tidy = (v: number) => +v.toFixed(6);

/** Hoành độ đỉnh nếu f là hàm bậc hai và đỉnh "đẹp" */
function parabolaVertex(f: MathFn): number | null {
  const [l, m, r] = [f(-1), f(0), f(1)];
  const a = (l + r) / 2 - m;
  const b = (r - l) / 2;
  if (![a, b, m].every(Number.isFinite) || Math.abs(a) < 1e-9) return null;
  const fits = [-3, 2, 3.5].every((x) => Math.abs(f(x) - (a * x * x + b * x + m)) < 1e-6 * (1 + Math.abs(f(x))));
  const h = -b / (2 * a);
  return fits && Math.abs(h * 4 - Math.round(h * 4)) < 1e-6 ? tidy(h) : null;
}

/** Năm giá trị x tiêu biểu trong đoạn [a; b]: quanh đỉnh / quanh số 0, ưu tiên bước đẹp */
export function autoTableXs(f: MathFn, a: number, b: number): number[] {
  const vertex = parabolaVertex(f);
  const center = vertex !== null && vertex >= a && vertex <= b ? vertex : a <= 0 && b >= 0 ? 0 : Math.round((a + b) / 2);
  for (const step of [1, 0.5, 2, 0.25, 5, 0.2, 10, 0.1]) {
    const values: number[] = [];
    for (let k = Math.ceil((a - center) / step - 1e-9); values.length < 400; k++) {
      const x = tidy(center + k * step);
      if (x > b + 1e-9) break;
      if (usable(f(x))) values.push(x);
    }
    if (values.length < COUNT) continue;
    // Đối xứng quanh tâm nếu được
    const around = [-2, -1, 0, 1, 2].map((k) => tidy(center + k * step));
    if (around.every((x) => values.includes(x))) return around;
    // Không đối xứng được (vd 1/x, căn x): rải đều năm giá trị gần tâm
    const near = [...values].sort((p, q) => Math.abs(p - center) - Math.abs(q - center)).slice(0, 8).sort((p, q) => p - q);
    return Array.from({ length: COUNT }, (_, i) => near[Math.round((i * (near.length - 1)) / (COUNT - 1))]);
  }
  const spread = Array.from({ length: 41 }, (_, i) => +(a + (i * (b - a)) / 40).toFixed(2)).filter((x) => usable(f(x)));
  if (spread.length <= COUNT) return spread;
  return Array.from({ length: COUNT }, (_, i) => spread[Math.round((i * (spread.length - 1)) / (COUNT - 1))]);
}

/** Đọc danh sách x người dùng nhập: "-2; -1; 1/2; 1,5". Trả về null nếu có mục không hiểu được */
export function parseTableXs(text: string): number[] | null {
  const parts = text.split(/[;\s]+/).filter(Boolean);
  if (parts.length === 0 || parts.length > MAX_CUSTOM) return null;
  const values = parts.map((part) => (/x/i.test(part.replace(/exp/gi, '')) ? NaN : compileExpression(part)?.(0) ?? NaN));
  return values.every((v) => Number.isFinite(v) && Math.abs(v) <= 50) ? values.map(tidy) : null;
}

export function tableRows(el: FunctionElement): TableRow[] {
  const f = compileExpression(el.expr);
  if (!f) return [];
  const custom = el.tableXs ? parseTableXs(el.tableXs) : null;
  const xs = custom ?? autoTableXs(f, el.xMin, el.xMax);
  return xs.map((x) => {
    const y = f(x);
    return { x, y: usable(y) ? tidy(y) : NaN };
  });
}

/** Số viết kiểu Việt Nam, tối đa 2 chữ số thập phân; thêm ≈ khi đã làm tròn */
export function formatValue(v: number): string {
  if (!Number.isFinite(v)) return '–';
  const rounded = Math.round(v * 100) / 100;
  const text = String(rounded === 0 ? 0 : rounded).replace('.', ',').replace('-', '−');
  return Math.abs(rounded - v) > 5e-6 ? `≈${text}` : text;
}

export interface TableCell {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  header: boolean;
}

export const TABLE_FONT = 14;
const ROW = 26;

/** Các ô của bảng 2 hàng (x, y), góc trên trái tại (left, top) */
export function tableLayout(rows: TableRow[], left: number, top: number) {
  const columns = [
    ['x', 'y'],
    ...rows.map((r) => [formatValue(r.x), formatValue(r.y)]),
  ];
  const cells: TableCell[] = [];
  let x = left;
  columns.forEach((column, i) => {
    const width = i === 0 ? 30 : Math.max(36, Math.max(...column.map((t) => t.length)) * 7.4 + 12);
    column.forEach((text, row) => cells.push({ x, y: top + row * ROW, width, height: ROW, text, header: i === 0 }));
    x += width;
  });
  return { cells, left, top, width: x - left, height: ROW * 2 };
}
