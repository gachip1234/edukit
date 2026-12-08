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
function geometry(spec: Record<string, unknown>): SvgImage {
  const P = new Map<string, V>();
  for (const [k, v] of Object.entries((spec.points as Record<string, unknown>) ?? {})) P.set(k, pt(v));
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

function wrap(body: string, w: number, h: number): SvgImage {
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`, w, h };
}

export function specToSvg(spec: Record<string, unknown>): SvgImage {
  return spec.graph ? graph(spec) : geometry(spec);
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
