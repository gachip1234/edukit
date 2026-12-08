/**
 * Vẽ hình hình học và đồ thị hàm số thành SVG ngay trên trình duyệt (không cần máy chủ), nét đen nền trắng
 * theo kiểu hình trong đề thi, rồi đổi sang PNG để đưa vào Word/PDF.
 * Mô tả (spec) dùng chung định dạng với máy chủ Manim: points, segments, polygons, circles, right_angles, angles, ticks, texts, hide_labels, graph.
 */
export class SpecError extends Error {}

type V = [number, number];
export interface SvgImage {
  svg: string;
  w: number;
  h: number;
}

const FONT = "'Times New Roman', Tinos, 'Liberation Serif', serif";
const INK = '#111827';
const SW = 2.6;
const FS = 27;
const MAX_ITEMS = 60;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = (n: number) => String(Math.round(n * 100) / 100);

function num(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new SpecError(`${name} phải là số`);
  return v;
}
function pt(v: unknown): V {
  if (!Array.isArray(v) || v.length !== 2) throw new SpecError('Tọa độ phải có dạng [x, y]');
  return [num(v[0], 'Tọa độ'), num(v[1], 'Tọa độ')];
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
const len = (a: V) => Math.hypot(a[0], a[1]);
const unit = (a: V): V => {
  const l = len(a);
  return l < 1e-9 ? [0, 0] : [a[0] / l, a[1] / l];
};

// ---------- biểu thức hàm số (bộ phân tích riêng, không dùng eval) ----------
const FUNCS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
};

export function compileExpr(src: string): (x: number) => number {
  const toks = src.replace(/\*\*/g, '^').match(/\d+\.?\d*|\.\d+|[A-Za-z_]\w*|[-+*/^()]/g);
  if (!toks || toks.join('') !== src.replace(/\*\*/g, '^').replace(/\s+/g, '')) throw new SpecError('Biểu thức hàm số không hợp lệ');
  let i = 0;
  type Node = (x: number) => number;
  const peek = () => toks[i];
  const isStart = (t?: string) => !!t && (t === '(' || /^[A-Za-z_]/.test(t));
  const primary = (): Node => {
    const t = toks[i++];
    if (t === undefined) throw new SpecError('Biểu thức hàm số chưa đầy đủ');
    if (/^[\d.]/.test(t)) {
      const v = parseFloat(t);
      return () => v;
    }
    if (t === '(') {
      const e = sum();
      if (toks[i++] !== ')') throw new SpecError('Thiếu dấu đóng ngoặc trong biểu thức');
      return e;
    }
    if (t === 'x') return (x) => x;
    if (t === 'pi') return () => Math.PI;
    if (t === 'e') return () => Math.E;
    const fn = FUNCS[t];
    if (!fn) throw new SpecError(`Tên không được phép trong biểu thức: ${t}`);
    if (toks[i++] !== '(') throw new SpecError(`Sau ${t} cần dấu ngoặc`);
    const arg = sum();
    if (toks[i++] !== ')') throw new SpecError('Thiếu dấu đóng ngoặc trong biểu thức');
    return (x) => fn(arg(x));
  };
  const unary = (): Node => {
    if (peek() === '-') {
      i++;
      const e = unary();
      return (x) => -e(x);
    }
    if (peek() === '+') {
      i++;
      return unary();
    }
    return power();
  };
  const power = (): Node => {
    const base = primary();
    if (peek() === '^') {
      i++;
      const ex = unary();
      return (x) => Math.pow(base(x), ex(x));
    }
    return base;
  };
  const term = (): Node => {
    let l = unary();
    for (;;) {
      const t = peek();
      if (t === '*' || t === '/') {
        i++;
        const r = unary();
        const a = l;
        l = t === '*' ? (x) => a(x) * r(x) : (x) => a(x) / r(x);
      } else if (isStart(t)) {
        const r = power();
        const a = l;
        l = (x) => a(x) * r(x);
      } else return l;
    }
  };
  const sum = (): Node => {
    let l = term();
    for (;;) {
      const t = peek();
      if (t === '+' || t === '-') {
        i++;
        const r = term();
        const a = l;
        l = t === '+' ? (x) => a(x) + r(x) : (x) => a(x) - r(x);
      } else return l;
    }
  };
  const e = sum();
  if (i < toks.length) throw new SpecError('Biểu thức hàm số có phần thừa');
  return e;
}

// ---------- hình hình học ----------
/**
 * Điểm có thể khai báo bằng tọa độ [x, y] hoặc dựng từ điểm khác (AI không phải tự tính lượng giác):
 *  {"from":"A","angle":60,"dist":4}   cách A một đoạn 4, tia hợp với chiều dương Ox góc 60° (ngược chiều kim đồng hồ)
 *  {"along":["A","B"],"dist":3}       trên tia AB, cách A một đoạn 3
 *  {"mid":["A","B"]}                  trung điểm
 *  {"on":["A","B"],"t":0.25}          A + t·(B − A)
 *  {"foot":"A","line":["B","C"]}      chân đường vuông góc hạ từ A xuống đường thẳng BC
 */
export function resolvePoints(raw: unknown): Map<string, V> {
  const P = new Map<string, V>();
  const src = Object.entries((raw as Record<string, unknown>) ?? {});
  let pending = src.slice();
  const need = (n: unknown): V | null => (typeof n === 'string' ? (P.get(n) ?? null) : null);
  for (let pass = 0; pass <= src.length && pending.length; pass++) {
    const next: [string, unknown][] = [];
    for (const [k, v] of pending) {
      if (Array.isArray(v)) {
        P.set(k, pt(v));
        continue;
      }
      if (typeof v !== 'object' || v === null) throw new SpecError(`Điểm ${k} phải có dạng [x, y] hoặc mô tả cách dựng`);
      const o = v as Record<string, unknown>;
      let r: V | null = null;
      if (typeof o.from === 'string') {
        const a = need(o.from);
        if (a) {
          const ang = (num(o.angle, 'angle') * Math.PI) / 180;
          const d = num(o.dist, 'dist');
          r = [a[0] + d * Math.cos(ang), a[1] + d * Math.sin(ang)];
        }
      } else if (Array.isArray(o.along) && o.along.length === 2) {
        const a = need(o.along[0]);
        const b = need(o.along[1]);
        if (a && b) {
          const u = unit(sub(b, a));
          const d = num(o.dist, 'dist');
          r = [a[0] + u[0] * d, a[1] + u[1] * d];
        }
      } else if (Array.isArray(o.mid) && o.mid.length === 2) {
        const a = need(o.mid[0]);
        const b = need(o.mid[1]);
        if (a && b) r = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      } else if (Array.isArray(o.on) && o.on.length === 2) {
        const a = need(o.on[0]);
        const b = need(o.on[1]);
        if (a && b) {
          const t = num(o.t, 't');
          r = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        }
      } else if (typeof o.foot === 'string' && Array.isArray(o.line) && o.line.length === 2) {
        const a = need(o.foot);
        const b = need(o.line[0]);
        const c = need(o.line[1]);
        if (a && b && c) {
          const d = sub(c, b);
          const t = ((a[0] - b[0]) * d[0] + (a[1] - b[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1);
          r = [b[0] + t * d[0], b[1] + t * d[1]];
        }
      } else throw new SpecError(`Không hiểu cách dựng điểm ${k}`);
      if (r) P.set(k, r);
      else next.push([k, v]);
    }
    pending = next;
  }
  if (pending.length) throw new SpecError(`Điểm ${pending[0][0]} dựng từ điểm chưa khai báo hoặc khai báo vòng tròn`);
  return P;
}

const angleDeg = (a: V, b: V, c: V) => {
  const u = unit(sub(a, b));
  const v = unit(sub(c, b));
  return (Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) * 180) / Math.PI;
};

/** Kiểm tra hình có khớp với số liệu ghi trên hình: góc, góc vuông, đoạn bằng nhau, số đo đoạn. Trả về danh sách điểm sai. */
export function checkSpec(spec: Record<string, unknown>): string[] {
  if (spec.graph || spec.scene || spec.chart) return [];
  const bad: string[] = [];
  const P = resolvePoints(spec.points);
  const g = (n: unknown) => P.get(String(n));
  const list = (k: string) => (Array.isArray(spec[k]) ? (spec[k] as unknown[]) : []);
  for (const a of list('angles')) {
    const an = a as { points?: unknown[]; label?: unknown };
    const m = String(an.label ?? '').match(/(\d+(?:[.,]\d+)?)\s*(?:°|độ)/);
    const pts = (an.points ?? []).map(g);
    if (!m || pts.length !== 3 || pts.some((p) => !p)) continue;
    const want = parseFloat(m[1].replace(',', '.'));
    const got = angleDeg(pts[0]!, pts[1]!, pts[2]!);
    if (Math.abs(got - want) > 1.5) bad.push(`Góc ${an.points!.join('')} ghi ${want}° nhưng theo tọa độ là ${Math.round(got * 10) / 10}°`);
  }
  for (const t of list('right_angles')) {
    const pts = (t as unknown[]).map(g);
    if (pts.length === 3 && pts.every(Boolean)) {
      const got = angleDeg(pts[0]!, pts[1]!, pts[2]!);
      if (Math.abs(got - 90) > 1.5) bad.push(`Góc vuông ${(t as unknown[]).join('')} nhưng theo tọa độ là ${Math.round(got * 10) / 10}°`);
    }
  }
  // số đo đoạn thẳng: độ dài trong hình phải tỉ lệ với số ghi (cùng đơn vị)
  const ratios = new Map<string, { seg: string; k: number }[]>();
  for (const lb of list('labels')) {
    const l = lb as { seg?: unknown[]; text?: unknown };
    const m = String(l.text ?? '').match(/^\s*(\d+(?:[.,]\d+)?)\s*([^\d\s]*)\s*$/);
    const a = l.seg ? g(l.seg[0]) : undefined;
    const b = l.seg ? g(l.seg[1]) : undefined;
    if (!m || !a || !b) continue;
    const val = parseFloat(m[1].replace(',', '.'));
    if (val <= 0) continue;
    const unitName = m[2];
    (ratios.get(unitName) ?? ratios.set(unitName, []).get(unitName)!).push({ seg: String(l.seg![0]) + String(l.seg![1]), k: len(sub(a, b)) / val });
  }
  for (const arr of ratios.values()) {
    if (arr.length < 2) continue;
    const base = arr[0];
    for (const x of arr.slice(1)) if (Math.abs(x.k / base.k - 1) > 0.06) bad.push(`Độ dài ${x.seg} không khớp tỉ lệ với ${base.seg} (số đo ghi trên hình và tọa độ mâu thuẫn)`);
  }
  return bad;
}

function geometry(spec: Record<string, unknown>): SvgImage {
  const P = resolvePoints(spec.points);
  if (P.size === 0) throw new SpecError("Cần ít nhất một điểm trong 'points'");
  if (P.size > MAX_ITEMS) throw new SpecError('Quá nhiều điểm');
  const get = (n: unknown): V => {
    const p = typeof n === 'string' ? P.get(n) : undefined;
    if (!p) throw new SpecError(`Điểm '${String(n)}' chưa được khai báo`);
    return p;
  };
  const list = (k: string) => (Array.isArray(spec[k]) ? (spec[k] as unknown[]) : []);

  const circles = list('circles').map((c) => {
    const o = get((c as { center?: unknown }).center);
    const cc = c as { radius?: unknown; through?: unknown };
    const r = cc.radius !== undefined ? num(cc.radius, 'Bán kính') : len(sub(get(cc.through), o));
    if (!(r > 0)) throw new SpecError('Bán kính phải dương');
    return { o, r };
  });

  const all = [...P.values()];
  let lo: V = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))];
  let hi: V = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
  for (const c of circles) {
    lo = [Math.min(lo[0], c.o[0] - c.r), Math.min(lo[1], c.o[1] - c.r)];
    hi = [Math.max(hi[0], c.o[0] + c.r), Math.max(hi[1], c.o[1] + c.r)];
  }
  const size: V = [Math.max(hi[0] - lo[0], 1e-6), Math.max(hi[1] - lo[1], 1e-6)];
  const MAXW = 470;
  const MAXH = 380;
  let s = Math.min(MAXW / size[0], MAXH / size[1]);
  if (!Number.isFinite(s) || s <= 0) s = 1;
  const PAD = 56;
  const w = Math.round(size[0] * s + PAD * 2);
  const h = Math.round(size[1] * s + PAD * 2);
  const T = (p: V): V => [PAD + (p[0] - lo[0]) * s, PAD + (hi[1] - p[1]) * s];
  const cen = T([all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length]);

  const out: string[] = [];
  const stroke = `stroke="${INK}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"`;
  const nb = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (a === b) return;
    (nb.get(a) ?? nb.set(a, new Set()).get(a)!).add(b);
    (nb.get(b) ?? nb.set(b, new Set()).get(b)!).add(a);
  };

  for (const poly of list('polygons')) {
    const names = poly as string[];
    if (!Array.isArray(names) || names.length < 3) throw new SpecError('Mỗi đa giác cần ít nhất 3 đỉnh');
    out.push(`<polygon points="${names.map((n) => T(get(n)).map(f).join(',')).join(' ')}" fill="#eef2f9" ${stroke}/>`);
    names.forEach((n, i) => link(n, names[(i + 1) % names.length]));
  }
  for (const c of circles) {
    const [cx, cy] = T(c.o);
    out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(c.r * s)}" fill="none" ${stroke}/>`);
  }
  for (const seg of list('segments')) {
    const sg = seg as unknown[];
    const a = T(get(sg[0]));
    const b = T(get(sg[1]));
    const dash = sg[2] === 'dashed' ? ' stroke-dasharray="9 7"' : '';
    out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" ${stroke}${dash}/>`);
    link(String(sg[0]), String(sg[1]));
  }
  for (const tri of list('right_angles')) {
    const [a, b, c] = (tri as unknown[]).map((n) => T(get(n)));
    const u = unit(sub(a, b));
    const v = unit(sub(c, b));
    const d = 15;
    const p1: V = [b[0] + u[0] * d, b[1] + u[1] * d];
    const p3: V = [b[0] + v[0] * d, b[1] + v[1] * d];
    const p2: V = [p1[0] + v[0] * d, p1[1] + v[1] * d];
    out.push(`<polyline points="${[p1, p2, p3].map((p) => p.map(f).join(',')).join(' ')}" fill="none" stroke="${INK}" stroke-width="${SW - 0.6}" stroke-linejoin="miter"/>`);
  }
  for (const ang of list('angles')) {
    const a = ang as { points?: unknown[]; label?: unknown };
    if (!Array.isArray(a.points) || a.points.length !== 3) throw new SpecError('Mỗi góc cần 3 điểm');
    const [p, b, q] = a.points.map((n) => T(get(n)));
    const u = unit(sub(p, b));
    const v = unit(sub(q, b));
    const r = 30;
    const cross = u[0] * v[1] - u[1] * v[0];
    out.push(`<path d="M${f(b[0] + u[0] * r)},${f(b[1] + u[1] * r)} A${r},${r} 0 0 ${cross > 0 ? 1 : 0} ${f(b[0] + v[0] * r)},${f(b[1] + v[1] * r)}" fill="none" stroke="${INK}" stroke-width="${SW - 0.6}"/>`);
    if (a.label) {
      const m = unit([u[0] + v[0], u[1] + v[1]]);
      const mm: V = len(m) < 1e-6 ? [-u[1], u[0]] : m;
      out.push(`<text x="${f(b[0] + mm[0] * (r + 22))}" y="${f(b[1] + mm[1] * (r + 22))}" font-size="${FS - 6}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" fill="${INK}">${esc(String(a.label))}</text>`);
    }
  }
  // Số đo trên đoạn thẳng: {"labels":[{"seg":["A","B"],"text":"5 m"}]}, đặt ở trung điểm, lệch ra phía ngoài hình
  for (const lb of list('labels')) {
    const l = lb as { seg?: unknown[]; text?: unknown };
    if (!Array.isArray(l.seg) || l.seg.length !== 2) throw new SpecError("Mỗi mục trong 'labels' cần 'seg' (hai điểm) và 'text'");
    const a = T(get(l.seg[0]));
    const b = T(get(l.seg[1]));
    const m: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = unit(sub(b, a));
    let nv: V = [-d[1], d[0]];
    if (nv[0] * (m[0] - cen[0]) + nv[1] * (m[1] - cen[1]) < 0) nv = [-nv[0], -nv[1]];
    out.push(`<text x="${f(m[0] + nv[0] * 24)}" y="${f(m[1] + nv[1] * 24)}" font-size="${FS - 5}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" fill="${INK}">${esc(String(l.text ?? ''))}</text>`);
  }
  for (const pair of list('ticks')) {
    const [a, b] = (pair as unknown[]).map((n) => T(get(n)));
    const m: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = unit(sub(b, a));
    const nv: V = [-d[1] * 8, d[0] * 8];
    out.push(`<line x1="${f(m[0] - nv[0])}" y1="${f(m[1] - nv[1])}" x2="${f(m[0] + nv[0])}" y2="${f(m[1] + nv[1])}" stroke="${INK}" stroke-width="${SW - 0.4}"/>`);
  }

  // Nhãn điểm: đặt ngược hướng các cạnh đi ra từ điểm, để không đè lên nét vẽ
  const hide = new Set(list('hide_labels').map(String));
  // Điểm phụ để dựng hình (chữ thường như x, y; hoặc A1, B2 không nằm trong đa giác nào) không chấm, không ghi nhãn
  const inPoly = new Set(list('polygons').flatMap((p) => (Array.isArray(p) ? p.map(String) : [])));
  for (const name of P.keys()) if (/^[a-z]/.test(name) || (/^[A-Z]\d+$/.test(name) && !inPoly.has(name))) hide.add(name);
  for (const [name, p] of P) {
    const [x, y] = T(p);
    if (hide.has(name)) continue; // điểm ẩn nhãn chỉ là điểm dựng hình, không chấm
    out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="3.8" fill="${INK}"/>`);
    let dir: V = [0, 0];
    for (const n of nb.get(name) ?? []) {
      const q = T(get(n));
      const u = unit([q[0] - x, q[1] - y]);
      dir = [dir[0] - u[0], dir[1] - u[1]];
    }
    const onCircle = circles.find((c) => Math.abs(len(sub(p, c.o)) - c.r) < 1e-6 * Math.max(1, c.r));
    if (len(dir) < 0.35) {
      // điểm giữa cạnh, điểm lẻ hoặc điểm trên đường tròn: đẩy ra xa tâm hình / tâm đường tròn
      const away: V = onCircle ? unit(sub(T(p), T(onCircle.o))) : unit([x - cen[0], y - cen[1]]);
      dir = len(away) < 1e-6 ? [0.7, -0.7] : away;
    }
    dir = unit(dir);
    const dist = 22;
    out.push(`<text x="${f(x + dir[0] * dist)}" y="${f(y + dir[1] * dist)}" font-size="${FS}" font-style="italic" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" fill="${INK}">${esc(name)}</text>`);
  }
  for (const t of list('texts')) {
    const tt = t as { at?: unknown; text?: unknown };
    const [x, y] = T(pt(tt.at));
    out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${FS - 3}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" fill="${INK}">${esc(String(tt.text ?? ''))}</text>`);
  }
  return wrap(out.join(''), w, h);
}

// ---------- đồ thị hàm số ----------
const niceStep = (a: number, b: number) => {
  const raw = (b - a) / 8;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw) ?? mag;
};
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6).replace('.', ',').replace('-', '−');

function graph(spec: Record<string, unknown>): SvgImage {
  const gr = spec.graph as { expr?: unknown; x?: unknown; y?: unknown; points?: unknown };
  if (!Array.isArray(gr.x) || !Array.isArray(gr.y)) throw new SpecError("Đồ thị cần 'x' và 'y' dạng [min, max]");
  const [x0, x1] = [num(gr.x[0], 'x'), num(gr.x[1], 'x')];
  const [y0, y1] = [num(gr.y[0], 'y'), num(gr.y[1], 'y')];
  if (x1 <= x0 || y1 <= y0) throw new SpecError('Khoảng x, y không hợp lệ');
  const fn = compileExpr(String(gr.expr ?? ''));
  const W = 540;
  const H = Math.round(Math.min(480, Math.max(300, (W * (y1 - y0)) / (x1 - x0))));
  const L = 44;
  const R = 46;
  const Tm = 46;
  const B = 40;
  const w = W + L + R;
  const h = H + Tm + B;
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * W;
  const Y = (y: number) => Tm + ((y1 - y) / (y1 - y0)) * H;
  const ax = Math.min(Math.max(0, x0), x1);
  const ay = Math.min(Math.max(0, y0), y1);
  const sx = niceStep(x0, x1);
  const sy = niceStep(y0, y1);
  const out: string[] = [];
  out.push(`<defs><clipPath id="plot"><rect x="${L}" y="${Tm}" width="${W}" height="${H}"/></clipPath><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M0,1 L10,5 L0,9 z" fill="${INK}"/></marker></defs>`);
  const ticksX: number[] = [];
  for (let v = Math.ceil(x0 / sx) * sx; v <= x1 + 1e-9; v += sx) ticksX.push(Math.round(v / sx) * sx);
  const ticksY: number[] = [];
  for (let v = Math.ceil(y0 / sy) * sy; v <= y1 + 1e-9; v += sy) ticksY.push(Math.round(v / sy) * sy);
  for (const v of ticksX) out.push(`<line x1="${f(X(v))}" y1="${Tm}" x2="${f(X(v))}" y2="${Tm + H}" stroke="#e5e7eb" stroke-width="1.2"/>`);
  for (const v of ticksY) out.push(`<line x1="${L}" y1="${f(Y(v))}" x2="${L + W}" y2="${f(Y(v))}" stroke="#e5e7eb" stroke-width="1.2"/>`);
  out.push(`<line x1="${L - 8}" y1="${f(Y(ay))}" x2="${L + W + 14}" y2="${f(Y(ay))}" stroke="${INK}" stroke-width="2.2" marker-end="url(#ar)"/>`);
  out.push(`<line x1="${f(X(ax))}" y1="${Tm + H + 8}" x2="${f(X(ax))}" y2="${Tm - 14}" stroke="${INK}" stroke-width="2.2" marker-end="url(#ar)"/>`);
  const lab = (x: number, y: number, t: string, anchor = 'middle', size = FS - 8, italic = false) =>
    `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" dominant-baseline="central" font-family="${FONT}"${italic ? ' font-style="italic"' : ''} fill="${INK}">${esc(t)}</text>`;
  for (const v of ticksX) {
    if (Math.abs(v) < 1e-9) continue;
    out.push(`<line x1="${f(X(v))}" y1="${f(Y(ay) - 4)}" x2="${f(X(v))}" y2="${f(Y(ay) + 4)}" stroke="${INK}" stroke-width="1.8"/>`);
    out.push(lab(X(v), Y(ay) + 17, fmt(v)));
  }
  for (const v of ticksY) {
    if (Math.abs(v) < 1e-9) continue;
    out.push(`<line x1="${f(X(ax) - 4)}" y1="${f(Y(v))}" x2="${f(X(ax) + 4)}" y2="${f(Y(v))}" stroke="${INK}" stroke-width="1.8"/>`);
    out.push(lab(X(ax) - 9, Y(v), fmt(v), 'end'));
  }
  out.push(lab(X(ax) - 11, Y(ay) + 14, 'O', 'middle', FS - 4, true));
  out.push(lab(L + W + 32, Y(ay), 'x', 'middle', FS - 3, true));
  out.push(lab(X(ax), Tm - 30, 'y', 'middle', FS - 3, true));
  // đường cong: ngắt nét khi hàm không xác định hoặc nhảy qua tiệm cận
  const N = 800;
  const span = y1 - y0;
  let d = '';
  let pen = false;
  let prev = NaN;
  for (let i = 0; i <= N; i++) {
    const x = x0 + ((x1 - x0) * i) / N;
    const y = fn(x);
    const ok = Number.isFinite(y) && Math.abs(y - (y0 + y1) / 2) < span * 4 && !(pen && Math.abs(y - prev) > span * 1.5);
    if (!ok) {
      pen = false;
      prev = NaN;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${f(X(x))},${f(Y(y))}`;
    pen = true;
    prev = y;
  }
  if (!d) throw new SpecError('Không có giá trị nào của hàm số nằm trong khoảng đã cho');
  out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" clip-path="url(#plot)"/>`);
  for (const item of Array.isArray(gr.points) ? gr.points : []) {
    if (!Array.isArray(item)) continue;
    const px = num(item[0], 'x');
    const py = num(item[1], 'y');
    out.push(`<line x1="${f(X(px))}" y1="${f(Y(py))}" x2="${f(X(px))}" y2="${f(Y(ay))}" stroke="#6b7280" stroke-width="1.6" stroke-dasharray="6 5"/>`);
    out.push(`<line x1="${f(X(px))}" y1="${f(Y(py))}" x2="${f(X(ax))}" y2="${f(Y(py))}" stroke="#6b7280" stroke-width="1.6" stroke-dasharray="6 5"/>`);
    out.push(`<circle cx="${f(X(px))}" cy="${f(Y(py))}" r="4.5" fill="${INK}"/>`);
    if (item[2] !== undefined) out.push(lab(X(px) + 16, Y(py) + (py >= ay ? -18 : 20), String(item[2]), 'middle', FS - 3, true));
  }
  return wrap(out.join(''), w, h);
}

// ---------- biểu đồ thống kê (quạt tròn, cột) ----------
const FILLS = ['#bfdbfe', '#fde68a', '#bbf7d0', '#fecaca', '#ddd6fe', '#fed7aa', '#a5f3fc', '#e5e7eb'];

function chart(spec: Record<string, unknown>): SvgImage {
  const c = spec.chart as { type?: unknown; title?: unknown; data?: unknown; unit?: unknown; showValues?: unknown };
  const data = (c.type === 'bar' && Array.isArray((c as { series?: unknown }).series) ? [] : Array.isArray(c.data) ? c.data : []).map((d) => {
    if (!Array.isArray(d) || d.length < 2) throw new SpecError("Mỗi mục của 'data' có dạng [\"Tên\", giá trị]");
    return { name: String(d[0]), v: num(d[1], 'Giá trị') };
  });
  if (c.type === 'pie' && (data.length < 2 || data.length > 12)) throw new SpecError('Biểu đồ cần từ 2 đến 12 mục');
  if (data.some((d) => d.v < 0)) throw new SpecError('Giá trị không được âm');
  const unitS = typeof c.unit === 'string' ? c.unit : '';
  const title = typeof c.title === 'string' ? c.title : '';
  const out: string[] = [];
  const txt = (x: number, y: number, t: string, size: number, anchor = 'middle', weight = '') =>
    `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" dominant-baseline="central" font-family="${FONT}"${weight ? ` font-weight="${weight}"` : ''} fill="${INK}">${esc(t)}</text>`;
  const W = c.type === 'pie' ? 780 : 600;
  const top = title ? 50 : 20;
  if (c.type === 'pie') {
    const H = 440 + top - 20;
    const cx = W / 2;
    const cy = top + 190;
    const R = 140;
    const total = data.reduce((a, d) => a + d.v, 0) || 1;
    let a0 = -Math.PI / 2;
    data.forEach((d, i) => {
      const a1 = a0 + (d.v / total) * Math.PI * 2;
      const big = a1 - a0 > Math.PI ? 1 : 0;
      const p0: V = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)];
      const p1: V = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
      out.push(data.length === 1 || d.v >= total ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${FILLS[i % FILLS.length]}" stroke="${INK}" stroke-width="2.2"/>` : `<path d="M${cx},${cy} L${f(p0[0])},${f(p0[1])} A${R},${R} 0 ${big} 1 ${f(p1[0])},${f(p1[1])} Z" fill="${FILLS[i % FILLS.length]}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`);
      const mid = (a0 + a1) / 2;
      const lx = cx + (R + 34) * Math.cos(mid);
      const ly = cy + (R + 26) * Math.sin(mid);
      const pct = c.showValues === false ? '' : ` ${fmt(unitS === '%' ? d.v : Math.round((d.v / total) * 1000) / 10)}%`;
      out.push(txt(lx, ly, `${d.name}${pct}`, 21, Math.cos(mid) > 0.25 ? 'start' : Math.cos(mid) < -0.25 ? 'end' : 'middle'));
      a0 = a1;
    });
    if (title) out.push(txt(W / 2, 24, title, 24, 'middle', 'bold'));
    return wrap(out.join(''), W, H);
  }
  // biểu đồ cột (một dãy hoặc cột kép/nhiều dãy)
  const cc = c as { categories?: unknown; series?: unknown };
  let cats: string[];
  let series: { name: string; values: number[] }[];
  if (Array.isArray(cc.series) && Array.isArray(cc.categories)) {
    cats = cc.categories.map(String);
    series = cc.series.map((x) => {
      const o = x as { name?: unknown; values?: unknown };
      if (!Array.isArray(o.values) || o.values.length !== cats.length) throw new SpecError("Mỗi dãy trong 'series' cần 'values' có số phần tử bằng số 'categories'");
      return { name: String(o.name ?? ''), values: o.values.map((v) => num(v, 'Giá trị')) };
    });
  } else {
    cats = data.map((d) => d.name);
    series = [{ name: '', values: data.map((d) => d.v) }];
  }
  if (series.length < 1 || series.length > 4) throw new SpecError('Biểu đồ cột có từ 1 đến 4 dãy');
  const multi = series.length > 1;
  const slot = Math.max(86, Math.min(150, 560 / cats.length));
  const Wb = Math.round(110 + slot * cats.length);
  const hasUnit = !!unitS && unitS !== '%';
  const topB = (title ? 56 : 24) + (hasUnit ? 24 : 0) + (multi ? 34 : 0);
  const H = topB + 300 + 80;
  const L = 64;
  const B = topB + 300;
  const plotW = Wb - L - 24;
  const max = Math.max(...series.flatMap((x) => x.values)) || 1;
  const step = niceStep(0, max * 1.05);
  const yMax = Math.ceil((max * 1.02) / step) * step;
  const Y = (v: number) => B - (v / yMax) * 280;
  for (let v = 0; v <= yMax + 1e-9; v += step) {
    out.push(`<line x1="${L}" y1="${f(Y(v))}" x2="${L + plotW}" y2="${f(Y(v))}" stroke="${v === 0 ? INK : '#e5e7eb'}" stroke-width="${v === 0 ? 2.4 : 1.2}"/>`);
    out.push(txt(L - 10, Y(v), fmt(v), 19, 'end'));
  }
  out.push(`<line x1="${L}" y1="${f(Y(yMax) - 6)}" x2="${L}" y2="${B}" stroke="${INK}" stroke-width="2.4"/>`);
  const gw = plotW / cats.length;
  const bw = (gw * 0.76) / series.length;
  const fs = Math.max(15, Math.min(20, Math.floor((gw * 0.95) / 6.5)));
  const wrapLabel = (t: string) => {
    const maxChars = Math.max(5, Math.floor((gw * 0.95) / (fs * 0.5)));
    if (t.length <= maxChars) return [t];
    const words = t.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > maxChars) {
        lines.push(cur);
        cur = w;
      } else cur = cur ? cur + ' ' + w : w;
    }
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  };
  cats.forEach((name, i) => {
    const x0 = L + gw * i + gw * 0.12;
    series.forEach((sr, k) => {
      const v = sr.values[i];
      const x = x0 + bw * k;
      out.push(`<rect x="${f(x)}" y="${f(Y(v))}" width="${f(bw)}" height="${f(B - Y(v))}" fill="${FILLS[(multi ? k : i) % FILLS.length]}" stroke="${INK}" stroke-width="2"/>`);
      if (c.showValues !== false) out.push(txt(x + bw / 2, Y(v) - 12, fmt(v), Math.min(19, Math.floor(bw * 0.55) + 4)));
    });
    wrapLabel(name).forEach((ln, j) => out.push(txt(L + gw * i + gw / 2, B + 24 + j * (fs + 3), ln, fs)));
  });
  if (multi) {
    let lx = L;
    series.forEach((sr, k) => {
      out.push(`<rect x="${lx}" y="${topB - 36}" width="20" height="20" fill="${FILLS[k % FILLS.length]}" stroke="${INK}" stroke-width="1.8"/>`);
      out.push(txt(lx + 28, topB - 26, sr.name, 20, 'start'));
      lx += 52 + sr.name.length * 11;
    });
  }
  if (hasUnit) out.push(txt(L, topB - (multi ? 56 : 14) - 8, `(${unitS})`, 18, 'start'));
  if (title) out.push(txt(Wb / 2, 26, title, 24, 'middle', 'bold'));
  return wrap(out.join(''), Wb, H);
}

function wrap(body: string, w: number, h: number): SvgImage {
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`, w, h };
}

export function specToSvg(spec: Record<string, unknown>): SvgImage {
  return spec.chart ? chart(spec) : spec.graph ? graph(spec) : geometry(spec);
}

/** SVG → PNG (nền trắng, nét mịn: dựng ở gấp 3 lần kích thước) */
export function svgToPng(img: SvgImage, scale = 3): Promise<string> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.w * scale;
      c.height = img.h * scale;
      const g = c.getContext('2d');
      if (!g) return reject(new SpecError('Trình duyệt không tạo được ảnh.'));
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(el, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/png'));
    };
    el.onerror = () => reject(new SpecError('Không dựng được ảnh hình vẽ.'));
    el.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(img.svg)}`;
  });
}
