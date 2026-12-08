/**
 * Mô hình hình học chuẩn có tham số: hình được dựng lại từ các thanh trượt nên luôn đúng quan hệ hình học
 * (tam giác đồng dạng, góc vuông…) và dịch/co giãn để khớp với vật trong ảnh. Vị trí tính theo % cỡ ảnh.
 */
import { RED, type AngleMark, type Circ, type Doc, type Fill, type Pt, type RightMark, type SceneId, type Seg, type TextItem } from './model';

export interface ParamDef { id: string; label: string; min: number; max: number; step: number; def: number; unit: string; group: string }
export interface ChoiceDef { id: string; label: string; def: number; options: { v: number; label: string }[] }
export interface LabelDef { id: string; label: string; def: string; hint?: string }
export type Values = Record<string, number>;
export type Labels = Record<string, string>;
export interface ModelState { id: string; values: Values; labels: Labels; colors?: Record<string, string> }
export type Geo = Pick<Doc, 'pts' | 'segs' | 'rights' | 'angles' | 'texts' | 'fills' | 'circles'>;

export interface ModelDef {
  id: string;
  /** Lớp (6–9) và tên bài theo SGK Toán Kết nối tri thức */
  grade: 6 | 7 | 8 | 9;
  lesson: string;
  name: string;
  scene: SceneId;
  problem: string;
  solution: string;
  /** Mô tả cảnh để nhờ AI tạo ảnh có bố cục gần với mô hình */
  prompt: string;
  params: ParamDef[];
  choices: ChoiceDef[];
  labels: LabelDef[];
  build: (v: Values, l: Labels, w: number, h: number) => Geo;
}

export const P = (id: string, label: string, def: number, min: number, max: number, group: string, unit = '%', step = 0.5): ParamDef => ({ id, label, def, min, max, step, unit, group });

// ---------- Công cụ dựng ----------
export interface SegOpt { dashed?: boolean; label?: string; red?: boolean; side?: 1 | -1; t?: number }
export class B {
  pts: Pt[] = []; segs: Seg[] = []; rights: RightMark[] = []; angles: AngleMark[] = []; texts: TextItem[] = []; fills: Fill[] = []; circles: Circ[] = [];
  private ids: Record<string, string> = {};
  private w: number;
  private h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; }
  clampX = (x: number) => Math.min(this.w, Math.max(0, x));
  clampY = (y: number) => Math.min(this.h, Math.max(0, y));
  /** free = true: không ép điểm nằm trong khung ảnh (tâm đường tròn ngoại tiếp có thể ở ngoài) */
  pt(name: string, x: number, y: number, free = false) {
    this.ids[name] = `m_${name}`;
    this.pts.push({ id: this.ids[name], name, x: free ? x : this.clampX(x), y: free ? y : this.clampY(y) });
  }
  at(name: string) { return this.pts.find((q) => q.id === this.ids[name])!; }
  /** Nối các điểm thành đa giác khép kín; số đo đặt phía ngoài đa giác */
  polySegs(names: string[], labels: (string | undefined)[] = [], dashed: boolean[] = []) {
    let area = 0;
    names.forEach((n, i) => { const p = this.at(n), q = this.at(names[(i + 1) % names.length]); area += p.x * q.y - q.x * p.y; });
    const out: 1 | -1 = area > 0 ? -1 : 1;
    names.forEach((n, i) => this.seg(n, names[(i + 1) % names.length], { label: labels[i] || undefined, side: out, dashed: dashed[i] }));
  }
  seg(a: string, b: string, o: SegOpt = {}) {
    this.segs.push({ id: `m_s_${a}${b}`, a: this.ids[a], b: this.ids[b], dashed: o.dashed, label: o.label, color: o.red ? RED : undefined, side: o.side, t: o.t });
  }
  right(a: string, v: string, b: string) { this.rights.push({ id: `m_r_${v}`, a: this.ids[a], v: this.ids[v], b: this.ids[b] }); }
  angle(a: string, v: string, b: string, label: string) { this.angles.push({ id: `m_g_${v}`, a: this.ids[a], v: this.ids[v], b: this.ids[b], label }); }
  fill(names: string[], color: string) { this.fills.push({ id: `m_f_${names.join('')}`, pts: names.map((n) => this.ids[n]), color }); }
  /** Góc (độ) tại đỉnh v giữa hai điểm a, b, đo trên ảnh */
  deg(a: string, v: string, b: string) {
    const p = (n: string) => this.pts.find((q) => q.id === this.ids[n])!;
    const A = p(a), V = p(v), C = p(b);
    const t1 = Math.atan2(A.y - V.y, A.x - V.x), t2 = Math.atan2(C.y - V.y, C.x - V.x);
    return Math.abs((((t2 - t1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 180 / Math.PI);
  }
  circ(c: string, p: string, o: { k?: number; half?: 'top' | 'bottom'; dashed?: boolean; red?: boolean } = {}) {
    this.circles.push({ id: `m_c_${c}${p}${o.half ?? ''}`, c: this.ids[c], p: this.ids[p], k: o.k, half: o.half, dashed: o.dashed, color: o.red ? RED : undefined });
  }
  text(x: number, y: number, text: string, red = false) { this.texts.push({ id: `m_t_${this.texts.length}`, x: this.clampX(x), y: this.clampY(y), text, color: red ? RED : undefined }); }
  has(name: string) { return name in this.ids; }
  geo(): Geo { return { pts: this.pts, segs: this.segs, rights: this.rights, angles: this.angles, texts: this.texts, fills: this.fills, circles: this.circles }; }
}
export const autoDeg = (label: string, b: B, a: string, v: string, c: string) => (label.trim() ? label : `${Math.round(b.deg(a, v, c))}°`);
export const dirChoice = (id: string, label: string, a: string, bb: string): ChoiceDef => ({ id, label, def: 1, options: [{ v: 1, label: a }, { v: -1, label: bb }] });


// ---------- Hàm hình học dùng chung cho các mô hình ----------
export const rad = (d: number) => (d * Math.PI) / 180;
/** Đơn vị dài: 1% cạnh ngắn của ảnh, để hình không bị méo khi ảnh dọc hay ngang */
export const U = (w: number, h: number) => Math.min(w, h) / 100;
/** Xoay điểm (x,y) quanh (ox,oy) góc deg (dương = theo chiều kim đồng hồ trên màn hình) */
export const rot = (x: number, y: number, ox: number, oy: number, deg: number): [number, number] => {
  const r = rad(deg), c = Math.cos(r), s = Math.sin(r);
  return [ox + (x - ox) * c - (y - oy) * s, oy + (x - ox) * s + (y - oy) * c];
};
/** Điểm trên đường tròn theo góc toán học (ngược chiều kim đồng hồ, 0° hướng sang phải) */
export const onCircle = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + r * Math.cos(rad(deg)), cy - r * Math.sin(rad(deg))];
export const vi = (n: number, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
export const LETTERS = 'ABCDEFGHIJKL';
