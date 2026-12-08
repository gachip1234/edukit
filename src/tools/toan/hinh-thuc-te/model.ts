/** Dữ liệu thuần của công cụ Hình thực tế: ảnh nền + mô hình toán vẽ chồng lên (toạ độ theo pixel của ảnh). */

export type SceneId = 'cay-bong' | 'toa-nha' | 'song' | 'thang' | 'trong';

export interface Pt { id: string; name: string; x: number; y: number; hide?: boolean }
export interface Seg { id: string; a: string; b: string; dashed?: boolean; color?: string; label?: string; side?: 1 | -1; t?: number }
export interface RightMark { id: string; a: string; v: string; b: string; color?: string }
export interface AngleMark { id: string; a: string; v: string; b: string; label: string; color?: string }
export interface TextItem { id: string; x: number; y: number; text: string; color?: string }
/** Đường tròn/elip: tâm c, điểm p trên đường (bán kính ngang = |cp|), k = tỉ lệ bán kính dọc/ngang, half = chỉ vẽ nửa trên/dưới */
export interface Circ { id: string; c: string; p: string; k?: number; half?: 'top' | 'bottom'; dashed?: boolean; color?: string }
export interface Fill { id: string; pts: string[]; color: string }

export type Background = { kind: 'builtin'; id: SceneId } | { kind: 'image'; src: string };

/** neon: nét phát sáng; dim: độ tối của ảnh nền (0–0,85) để nét neon nổi hơn */
export interface Style { lineWidth: number; labelSize: number; ink: string; showDots: boolean; neon: boolean; dim: number }

export interface Doc {
  /** Mô hình tham số đang gắn với hình (nếu có); hình của mô hình được dựng lại từ các thanh trượt */
  model?: { id: string; values: Record<string, number>; labels: Record<string, string>; /** màu người dùng chọn cho từng đối tượng của mô hình (id → #rrggbb) */ colors?: Record<string, string> };
  bg: Background;
  w: number;
  h: number;
  pts: Pt[];
  segs: Seg[];
  rights: RightMark[];
  angles: AngleMark[];
  texts: TextItem[];
  fills: Fill[];
  circles: Circ[];
  style: Style;
}

export const BASE_W = 1200;
export const BASE_H = 800;
export const INK = '#0f172a';
export const RED = '#dc2626';
export const BLUE = '#1d4ed8';
export const FONT = "'Times New Roman', Times, serif";

export const defaultStyle = (): Style => ({ lineWidth: 5, labelSize: 38, ink: INK, showDots: true, neon: false, dim: 0 });

export const newId = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`;

export const emptyDoc = (): Doc => ({
  model: undefined,
  bg: { kind: 'builtin', id: 'trong' },
  w: BASE_W,
  h: BASE_H,
  pts: [],
  segs: [],
  rights: [],
  angles: [],
  texts: [],
  fills: [],
  circles: [],
  style: defaultStyle(),
});

/** Tên điểm kế tiếp chưa dùng: A, B, C… rồi A1, B1… */
export function nextName(pts: Pt[]): string {
  const used = new Set(pts.map((p) => p.name));
  for (let r = 0; r < 10; r++) for (let i = 0; i < 26; i++) {
    const n = String.fromCharCode(65 + i) + (r ? String(r) : '');
    if (!used.has(n)) return n;
  }
  return 'P';
}

/** Xóa điểm kéo theo mọi đối tượng dùng điểm đó */
export function removePoint(d: Doc, id: string): Doc {
  return {
    ...d,
    pts: d.pts.filter((p) => p.id !== id),
    segs: d.segs.filter((s) => s.a !== id && s.b !== id),
    rights: d.rights.filter((r) => r.a !== id && r.v !== id && r.b !== id),
    angles: d.angles.filter((r) => r.a !== id && r.v !== id && r.b !== id),
    fills: d.fills.filter((f) => !f.pts.includes(id)),
    circles: d.circles.filter((c) => c.c !== id && c.p !== id),
  };
}

// ---------- Lịch sử hoàn tác ----------
export interface Hist { past: Doc[]; doc: Doc; future: Doc[] }
export type HistAction =
  | { type: 'set'; doc: Doc }
  | { type: 'begin' }
  | { type: 'live'; fn: (d: Doc) => Doc }
  | { type: 'cancel' }
  | { type: 'reset'; doc: Doc }
  | { type: 'undo' }
  | { type: 'redo' };

export const initHist = (doc: Doc): Hist => ({ past: [], doc, future: [] });

export function histReducer(h: Hist, a: HistAction): Hist {
  switch (a.type) {
    case 'set': return { past: [...h.past, h.doc].slice(-80), doc: a.doc, future: [] };
    case 'begin': return { past: [...h.past, h.doc].slice(-80), doc: h.doc, future: [] };
    case 'live': return { ...h, doc: a.fn(h.doc) };
    case 'cancel': return { ...h, past: h.past.slice(0, -1) };
    case 'reset': return initHist(a.doc);
    case 'undo': return h.past.length ? { past: h.past.slice(0, -1), doc: h.past[h.past.length - 1], future: [h.doc, ...h.future] } : h;
    case 'redo': return h.future.length ? { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) } : h;
  }
}

// ---------- Hình học để vẽ (dùng chung cho màn hình và xuất ảnh) ----------
/** Đối tượng mà một nét vẽ thuộc về, để chọn bằng cách bấm lên hình và làm sáng neon khi được chọn */
export interface Ref { kind: 'pt' | 'seg' | 'right' | 'angle' | 'text' | 'fill' | 'circle'; id: string }
export type Shape = (
  | { k: 'fill'; d: string; color: string }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; dashed: boolean; color: string; w: number }
  | { k: 'path'; d: string; color: string; w: number; dashed?: boolean }
  | { k: 'dot'; x: number; y: number; r: number; color: string }
  | { k: 'text'; x: number; y: number; text: string; size: number; color: string; italic: boolean }
) & { ref?: Ref };

const ptMap = (d: Doc) => new Map(d.pts.map((p) => [p.id, p]));
const fmt = (n: number) => Math.round(n * 10) / 10;

export function buildShapes(d: Doc): Shape[] {
  const P = ptMap(d);
  const { lineWidth: w, labelSize: fs, ink, showDots } = d.style;
  const out: Shape[] = [];

  for (const f of d.fills) {
    const ps = f.pts.map((i) => P.get(i)).filter(Boolean) as Pt[];
    if (ps.length >= 3) out.push({ k: 'fill', d: `M${ps.map((p) => `${fmt(p.x)} ${fmt(p.y)}`).join('L')}Z`, color: f.color, ref: { kind: 'fill', id: f.id } });
  }
  for (const c of d.circles) {
    const o = P.get(c.c), q = P.get(c.p);
    if (!o || !q) continue;
    const rx = Math.hypot(q.x - o.x, q.y - o.y), ry = rx * (c.k ?? 1);
    if (rx < 1) continue;
    const L = `${fmt(o.x - rx)} ${fmt(o.y)}`, R = `${fmt(o.x + rx)} ${fmt(o.y)}`, a = `${fmt(rx)} ${fmt(ry)} 0`;
    const dd = c.half === 'top' ? `M${L}A${a} 0 1 ${R}` : c.half === 'bottom' ? `M${L}A${a} 0 0 ${R}` : `M${L}A${a} 1 1 ${R}A${a} 1 1 ${L}`;
    out.push({ k: 'path', d: dd, color: c.color ?? ink, w, dashed: c.dashed, ref: { kind: 'circle', id: c.id } });
  }
  for (const s of d.segs) {
    const a = P.get(s.a), b = P.get(s.b);
    if (!a || !b) continue;
    const ref: Ref = { kind: 'seg', id: s.id };
    out.push({ k: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, dashed: !!s.dashed, color: s.color ?? ink, w, ref });
    if (s.label) {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const side = s.side ?? 1;
      const off = fs * 0.75;
      out.push({ k: 'text', x: a.x + dx * (s.t ?? 0.5) + (-dy / len) * off * side, y: a.y + dy * (s.t ?? 0.5) + (dx / len) * off * side + fs * 0.35, text: s.label, size: fs, color: s.color ?? ink, italic: false, ref });
    }
  }
  for (const r of d.rights) {
    const a = P.get(r.a), v = P.get(r.v), b = P.get(r.b);
    if (!a || !v || !b) continue;
    const ua = Math.hypot(a.x - v.x, a.y - v.y) || 1, ub = Math.hypot(b.x - v.x, b.y - v.y) || 1;
    const s = fs * 0.8;
    const e1 = { x: v.x + ((a.x - v.x) / ua) * s, y: v.y + ((a.y - v.y) / ua) * s };
    const e2 = { x: v.x + ((b.x - v.x) / ub) * s, y: v.y + ((b.y - v.y) / ub) * s };
    out.push({ k: 'path', d: `M${fmt(e1.x)} ${fmt(e1.y)}L${fmt(e1.x + e2.x - v.x)} ${fmt(e1.y + e2.y - v.y)}L${fmt(e2.x)} ${fmt(e2.y)}`, color: r.color ?? ink, w: Math.max(2, w - 1), ref: { kind: 'right', id: r.id } });
  }
  for (const g of d.angles) {
    const a = P.get(g.a), v = P.get(g.v), b = P.get(g.b);
    if (!a || !v || !b) continue;
    const t1 = Math.atan2(a.y - v.y, a.x - v.x), t2 = Math.atan2(b.y - v.y, b.x - v.x);
    const diff = ((t2 - t1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const r = fs * 1.7;
    const p1 = { x: v.x + r * Math.cos(t1), y: v.y + r * Math.sin(t1) };
    const p2 = { x: v.x + r * Math.cos(t1 + diff), y: v.y + r * Math.sin(t1 + diff) };
    const ref: Ref = { kind: 'angle', id: g.id };
    const col = g.color ?? ink;
    out.push({ k: 'path', d: `M${fmt(p1.x)} ${fmt(p1.y)}A${fmt(r)} ${fmt(r)} 0 0 ${diff > 0 ? 1 : 0} ${fmt(p2.x)} ${fmt(p2.y)}`, color: col, w: Math.max(2, w - 1), ref });
    if (g.label) {
      const mid = t1 + diff / 2, lr = r + fs * 0.95;
      out.push({ k: 'text', x: v.x + lr * Math.cos(mid), y: v.y + lr * Math.sin(mid) + fs * 0.35, text: g.label, size: Math.round(fs * 0.85), color: col, italic: false, ref });
    }
  }
  // Tên điểm đặt lệch ra xa các điểm được nối với nó
  for (const p of d.pts) {
    if (showDots) out.push({ k: 'dot', x: p.x, y: p.y, r: w * 1.15, color: ink, ref: { kind: 'pt', id: p.id } });
    if (p.hide) continue;
    const nb = d.segs.flatMap((s) => (s.a === p.id ? [P.get(s.b)] : s.b === p.id ? [P.get(s.a)] : [])).filter(Boolean) as Pt[];
    let vx = 0, vy = -1;
    if (nb.length) {
      const cx = nb.reduce((t, q) => t + q.x, 0) / nb.length, cy = nb.reduce((t, q) => t + q.y, 0) / nb.length;
      const l = Math.hypot(p.x - cx, p.y - cy);
      if (l > 1e-6) { vx = (p.x - cx) / l; vy = (p.y - cy) / l; }
    }
    out.push({ k: 'text', x: p.x + vx * fs * 0.95, y: p.y + vy * fs * 0.95 + fs * 0.35, text: p.name, size: fs, color: ink, italic: true, ref: { kind: 'pt', id: p.id } });
  }
  for (const t of d.texts) out.push({ k: 'text', x: t.x, y: t.y, text: t.text, size: fs, color: t.color ?? ink, italic: false, ref: { kind: 'text', id: t.id } });
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const dash = (w: number) => `${w * 3} ${w * 2.4}`;

/** Màu chữ viền quanh nét chữ: trắng trên nền sáng, tối khi ảnh nền đã được làm tối cho neon */
export const haloOf = (st: Style) => (st.dim >= 0.35 ? '#020617' : '#ffffff');
/** Màu phát sáng khi chọn: dùng chính màu của đối tượng, nếu quá tối thì dùng xanh neon */
export function glowColor(c: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (!m) return '#22d3ee';
  const lum = (0.2126 * parseInt(m[1], 16) + 0.7152 * parseInt(m[2], 16) + 0.0722 * parseInt(m[3], 16)) / 255;
  return lum < 0.3 ? '#22d3ee' : c;
}

/** Bộ lọc phát sáng neon (đặt trong <defs>); vùng lọc theo toạ độ ảnh để đường ngang/dọc không bị cắt mất */
export const neonDefs = (w: number, h: number) =>
  `<filter id="ht-neon" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><feGaussianBlur in="SourceGraphic" stdDeviation="3" result="a"/><feGaussianBlur in="SourceGraphic" stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="a"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
  `<filter id="ht-sel" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="a"/><feGaussianBlur in="SourceGraphic" stdDeviation="14" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="a"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

/** SVG hoàn chỉnh (ảnh nền + mô hình) để xuất PNG */
export function docToSvg(d: Doc, bgHref: string): string {
  const halo = haloOf(d.style);
  const one = (s: Shape) => {
    switch (s.k) {
      case 'fill': return `<path d="${s.d}" fill="${s.color}" fill-opacity="${d.style.neon ? 0.3 : 0.22}" stroke="none"/>`;
      case 'line': return `<line x1="${fmt(s.x1)}" y1="${fmt(s.y1)}" x2="${fmt(s.x2)}" y2="${fmt(s.y2)}" stroke="${s.color}" stroke-width="${s.w}" stroke-linecap="round"${s.dashed ? ` stroke-dasharray="${dash(s.w)}"` : ''}/>`;
      case 'path': return `<path d="${s.d}" fill="none" stroke="${s.color}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"${s.dashed ? ` stroke-dasharray="${dash(s.w)}"` : ''}/>`;
      case 'dot': return `<circle cx="${fmt(s.x)}" cy="${fmt(s.y)}" r="${fmt(s.r)}" fill="${s.color}" stroke="${halo}" stroke-width="2"/>`;
      case 'text': return `<text x="${fmt(s.x)}" y="${fmt(s.y)}" text-anchor="middle" font-family="${esc(FONT)}" font-size="${s.size}" font-weight="700"${s.italic ? ' font-style="italic"' : ''} fill="${s.color}" stroke="${halo}" stroke-width="${fmt(s.size / 5)}" paint-order="stroke" stroke-linejoin="round">${esc(s.text)}</text>`;
    }
  };
  const all = buildShapes(d);
  const fills = all.filter((s) => s.k === 'fill').map(one).join('');
  const strokes = all.filter((s) => s.k === 'line' || s.k === 'path' || s.k === 'dot').map(one).join('');
  const texts = all.filter((s) => s.k === 'text').map(one).join('');
  const dim = d.style.dim > 0 ? `<rect x="0" y="0" width="${d.w}" height="${d.h}" fill="#020617" fill-opacity="${d.style.dim}"/>` : '';
  const defs = d.style.neon ? `<defs>${neonDefs(d.w, d.h)}</defs>` : '';
  const body = `${fills}${d.style.neon ? `<g filter="url(#ht-neon)">${strokes}</g>` : strokes}${texts}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${defs}<image href="${bgHref}" x="0" y="0" width="${d.w}" height="${d.h}" preserveAspectRatio="none"/>${dim}${body}</svg>`;
}
