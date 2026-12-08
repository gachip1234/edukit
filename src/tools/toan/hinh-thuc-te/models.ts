/**
 * Mô hình hình học chuẩn có tham số: hình được dựng lại từ các thanh trượt nên luôn đúng quan hệ hình học
 * (tam giác đồng dạng, góc vuông…) và dịch/co giãn để khớp với vật trong ảnh. Vị trí tính theo % cỡ ảnh.
 */
import { BLUE, RED, type AngleMark, type Doc, type Fill, type Pt, type RightMark, type SceneId, type Seg, type TextItem } from './model';

export interface ParamDef { id: string; label: string; min: number; max: number; step: number; def: number; unit: string; group: string }
export interface ChoiceDef { id: string; label: string; def: number; options: { v: number; label: string }[] }
export interface LabelDef { id: string; label: string; def: string; hint?: string }
export type Values = Record<string, number>;
export type Labels = Record<string, string>;
export interface ModelState { id: string; values: Values; labels: Labels }
type Geo = Pick<Doc, 'pts' | 'segs' | 'rights' | 'angles' | 'texts' | 'fills'>;

export interface ModelDef {
  id: string;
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

const P = (id: string, label: string, def: number, min: number, max: number, group: string, unit = '%', step = 0.5): ParamDef => ({ id, label, def, min, max, step, unit, group });

// ---------- Công cụ dựng ----------
interface SegOpt { dashed?: boolean; label?: string; red?: boolean; side?: 1 | -1; t?: number }
class B {
  pts: Pt[] = []; segs: Seg[] = []; rights: RightMark[] = []; angles: AngleMark[] = []; texts: TextItem[] = []; fills: Fill[] = [];
  private ids: Record<string, string> = {};
  private w: number;
  private h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; }
  clampX = (x: number) => Math.min(this.w, Math.max(0, x));
  clampY = (y: number) => Math.min(this.h, Math.max(0, y));
  pt(name: string, x: number, y: number) {
    this.ids[name] = `m_${name}`;
    this.pts.push({ id: this.ids[name], name, x: this.clampX(x), y: this.clampY(y) });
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
  geo(): Geo { return { pts: this.pts, segs: this.segs, rights: this.rights, angles: this.angles, texts: this.texts, fills: this.fills }; }
}
const autoDeg = (label: string, b: B, a: string, v: string, c: string) => (label.trim() ? label : `${Math.round(b.deg(a, v, c))}°`);
const dirChoice = (id: string, label: string, a: string, bb: string): ChoiceDef => ({ id, label, def: 1, options: [{ v: 1, label: a }, { v: -1, label: bb }] });

export const MODELS: ModelDef[] = [
  {
    id: 'cay-bong',
    name: 'Đo chiều cao cây bằng bóng nắng',
    scene: 'cay-bong',
    problem: 'Một cọc cao 1,5 m có bóng dài 1,6 m. Cùng lúc đó cái cây có bóng dài 8 m. Tính chiều cao cái cây.',
    solution: '△ABC ∽ △DEF (g.g) ⇒ AB/DE = AC/DF ⇒ AB = 1,5 · 8 : 1,6 = 7,5 m.',
    prompt: 'Cảnh nhìn chính diện từ bên hông: mặt đất là một dải cỏ phẳng nằm ngang hoàn toàn, mép trên dải cỏ là đường thẳng ngang. Gốc một cái cây lớn ở bên trái và chân một cọc tiêu thẳng đứng sơn đỏ trắng cao khoảng 1,5 m ở giữa ảnh đều chạm đúng cùng một đường nằm ngang đó, nghĩa là gốc cây và chân cọc ở cùng độ cao trên ảnh. Nắng chiều tạo bóng cây và bóng cọc là các vệt dài nằm sát đường ngang đó, đổ sang bên phải. Thấy rõ gốc, ngọn cây, ngọn cọc và đầu hai bóng; nền trời quang, không có đồi dốc hay đường cong.',
    params: [
      P('gx', 'Gốc cây: vị trí ngang', 27.5, 2, 98, 'Cái cây'), P('gy', 'Gốc cây: vị trí dọc', 80, 20, 98, 'Cái cây'), P('tilt', 'Độ nghiêng mặt đất (phải xuống +)', 0, -30, 30, 'Cái cây', '°', 0.5),
      P('treeH', 'Chiều cao cây trên ảnh', 63.75, 5, 95, 'Cái cây'), P('shadowL', 'Độ dài bóng cây', 41.7, 3, 90, 'Cái cây'),
      P('stakeX', 'Cọc: vị trí ngang', 53.3, 2, 98, 'Cái cọc'), P('stakeH', 'Chiều cao cọc trên ảnh', 17.5, 2, 70, 'Cái cọc'),
    ],
    choices: [dirChoice('dir', 'Bóng đổ sang', 'bên phải', 'bên trái')],
    labels: [{ id: 'h', label: 'Chiều cao cây', def: 'h = ?' }, { id: 'ac', label: 'Bóng cây', def: '8 m' }, { id: 'de', label: 'Chiều cao cọc', def: '1,5 m' }, { id: 'df', label: 'Bóng cọc', def: '1,6 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), d = v.dir ?? 1;
      const gx = (v.gx / 100) * w, gy = (v.gy / 100) * h, th = (v.treeH / 100) * h, sl = (v.shadowL / 100) * w;
      const sx = (v.stakeX / 100) * w, sh = (v.stakeH / 100) * h;
      const tn = Math.tan(((v.tilt ?? 0) * Math.PI) / 180), gd = (x: number) => gy + (x - gx) * tn;
      const cx = gx + d * sl, fx = sx + d * sl * (sh / th);
      b.pt('A', gx, gy); b.pt('B', gx, gy - th); b.pt('C', cx, gd(cx));
      b.pt('D', sx, gd(sx)); b.pt('E', sx, gd(sx) - sh); b.pt('F', fx, gd(fx));
      b.seg('A', 'B', { label: l.h, red: true, side: -d as 1 | -1 }); b.seg('A', 'C', { label: l.ac, side: d as 1 | -1, t: 0.22 }); b.seg('B', 'C', { dashed: true });
      b.seg('D', 'E', { label: l.de, side: -d as 1 | -1 }); b.seg('D', 'F', { label: l.df, side: d as 1 | -1 }); b.seg('E', 'F', { dashed: true });
      b.right('B', 'A', 'C'); b.right('E', 'D', 'F');
      b.fill(['A', 'B', 'C'], BLUE); b.fill(['D', 'E', 'F'], RED);
      return b.geo();
    },
  },
  {
    id: 'toa-nha',
    name: 'Đo chiều cao tòa nhà bằng góc nâng',
    scene: 'toa-nha',
    problem: 'Từ mắt người quan sát (cao 1,6 m) đứng cách chân tòa nhà 40 m, nhìn thấy đỉnh tòa nhà dưới góc nâng 30°. Tính chiều cao tòa nhà.',
    solution: 'HT = EH · tan 30° = 40 · 0,577 ≈ 23,1 m ⇒ chiều cao = 23,1 + 1,6 ≈ 24,7 m.',
    prompt: 'Một tòa nhà cao tầng đứng bên phải khung hình trên mặt đường phẳng; bên trái là một người đứng cách xa tòa nhà nhìn lên đỉnh tòa nhà. Trời quang, góc chụp ngang, thấy toàn bộ tòa nhà từ chân đến nóc và người ở xa.',
    params: [
      P('bx', 'Chân tòa nhà: vị trí ngang', 69.2, 2, 98, 'Tòa nhà'), P('gy', 'Người đứng: vị trí dọc', 80, 20, 98, 'Tòa nhà'), P('tilt', 'Độ nghiêng mặt đất (phải xuống +)', 0, -30, 30, 'Tòa nhà', '°', 0.5), P('bh', 'Chiều cao tòa nhà trên ảnh', 60.8, 5, 95, 'Tòa nhà'),
      P('px', 'Người đứng: vị trí ngang', 25, 2, 98, 'Người quan sát'), P('eyeH', 'Độ cao mắt trên ảnh', 17.5, 2, 60, 'Người quan sát'),
    ],
    choices: [],
    labels: [{ id: 'eye', label: 'Chiều cao người', def: '1,6 m' }, { id: 'dist', label: 'Khoảng cách', def: '40 m' }, { id: 'ht', label: 'Phần cần tìm', def: 'HT = ?' }, { id: 'ang', label: 'Góc nâng (để trống = tự tính)', def: '', hint: 'Bỏ trống thì góc tự tính theo hình' }],
    build(v, l, w, h) {
      const b = new B(w, h);
      const bx = (v.bx / 100) * w, px = (v.px / 100) * w, gy = (v.gy / 100) * h, eye = (v.eyeH / 100) * h;
      const top = Math.min((v.bh / 100) * h, h);
      const s = Math.sign(bx - px) || 1;
      const gd = (x: number) => gy + (x - px) * Math.tan(((v.tilt ?? 0) * Math.PI) / 180);
      b.pt('P', px, gy); b.pt('E', px, gy - eye); b.pt('B', bx, gd(bx)); b.pt('H', bx, gd(bx) - eye); b.pt('T', bx, gd(bx) - Math.max(top, eye + 4));
      b.seg('P', 'E', { label: l.eye, side: -s as 1 | -1 }); b.seg('E', 'H', { dashed: true, label: l.dist, side: -s as 1 | -1 }); b.seg('E', 'T', { dashed: true });
      b.seg('H', 'T', { label: l.ht, red: true, side: s as 1 | -1 }); b.seg('H', 'B'); b.seg('P', 'B', { dashed: true });
      b.right('T', 'H', 'E');
      b.angle('H', 'E', 'T', autoDeg(l.ang, b, 'H', 'E', 'T'));
      b.fill(['E', 'H', 'T'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'song',
    name: 'Đo chiều rộng khúc sông',
    scene: 'song',
    problem: 'Để đo chiều rộng AC của khúc sông, người ta chọn điểm A và B trên bờ này sao cho AB = 50 m, AC ⊥ AB và đo được ∠ABC = 35°. Tính chiều rộng khúc sông.',
    solution: 'AC = AB · tan 35° ≈ 50 · 0,7 = 35 m.',
    prompt: 'Một khúc sông thẳng chảy ngang khung hình; bờ bên kia có một cây lớn ở giữa trái, bờ gần (phía dưới ảnh) là bãi cỏ phẳng. Trời quang, góc chụp từ bờ gần nhìn ngang sang bờ bên kia.',
    params: [
      P('ax', 'Điểm A: vị trí ngang', 33.3, 2, 98, 'Bờ bên này'), P('ay', 'Điểm A: vị trí dọc', 77.5, 20, 98, 'Bờ bên này'), P('tilt', 'Độ nghiêng mặt đất (phải xuống +)', 0, -30, 30, 'Bờ bên này', '°', 0.5), P('ab', 'Độ dài AB trên ảnh', 38.3, 3, 90, 'Bờ bên này'),
      P('ac', 'Chiều rộng sông AC trên ảnh', 40, 3, 90, 'Bờ bên kia'),
    ],
    choices: [dirChoice('dir', 'Điểm B nằm', 'bên phải A', 'bên trái A')],
    labels: [{ id: 'ac', label: 'Phần cần tìm', def: 'AC = ?' }, { id: 'ab', label: 'Đoạn đo được', def: '50 m' }, { id: 'ang', label: 'Góc B (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), d = v.dir ?? 1;
      const ax = (v.ax / 100) * w, ay = (v.ay / 100) * h;
      const bxp = ax + d * (v.ab / 100) * w;
      b.pt('C', ax, ay - (v.ac / 100) * h); b.pt('A', ax, ay); b.pt('B', bxp, ay + (bxp - ax) * Math.tan(((v.tilt ?? 0) * Math.PI) / 180));
      b.seg('A', 'C', { label: l.ac, red: true, side: -d as 1 | -1 }); b.seg('A', 'B', { label: l.ab, side: d as 1 | -1 }); b.seg('B', 'C', { dashed: true });
      b.right('C', 'A', 'B');
      b.angle('A', 'B', 'C', autoDeg(l.ang, b, 'A', 'B', 'C'));
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'thang',
    name: 'Thang dựa tường',
    scene: 'thang',
    problem: 'Một chiếc thang dài 5 m dựa vào tường thẳng đứng, chân thang cách tường 1,5 m. Hỏi đỉnh thang chạm tường ở độ cao bao nhiêu và thang tạo với mặt đất góc bao nhiêu?',
    solution: 'Định lí Pythagore: TW = √(5² − 1,5²) = √22,75 ≈ 4,77 m. cos α = 1,5/5 = 0,3 ⇒ α ≈ 72,5°.',
    prompt: 'Một bức tường gạch thẳng đứng ở bên phải khung hình và mặt sân phẳng; một chiếc thang gỗ dựa nghiêng vào tường, chân thang đặt trên sân cách tường một đoạn ngắn. Góc chụp ngang, thấy rõ chân thang, đỉnh thang và chân tường.',
    params: [
      P('wx', 'Chân tường: vị trí ngang', 58.3, 2, 98, 'Bức tường'), P('gy', 'Chân tường: vị trí dọc', 85, 20, 98, 'Bức tường'), P('tilt', 'Độ nghiêng mặt đất (phải xuống +)', 0, -30, 30, 'Bức tường', '°', 0.5),
      P('foot', 'Chân thang cách tường', 12.5, 1, 60, 'Cái thang'), P('topH', 'Đỉnh thang cao trên ảnh', 52.5, 5, 95, 'Cái thang'),
    ],
    choices: [dirChoice('dir', 'Bức tường ở bên', 'phải', 'trái')],
    labels: [{ id: 'len', label: 'Chiều dài thang', def: '5 m' }, { id: 'foot', label: 'Chân thang cách tường', def: '1,5 m' }, { id: 'tw', label: 'Phần cần tìm', def: 'TW = ?' }, { id: 'ang', label: 'Góc thang (để trống = tự tính)', def: 'α' }],
    build(v, l, w, h) {
      const b = new B(w, h), d = v.dir ?? 1;
      const wx = (v.wx / 100) * w, gy = (v.gy / 100) * h;
      const fx = wx - d * (v.foot / 100) * w;
      b.pt('F', fx, gy + (fx - wx) * Math.tan(((v.tilt ?? 0) * Math.PI) / 180)); b.pt('T', wx, gy - (v.topH / 100) * h); b.pt('W', wx, gy);
      b.seg('F', 'T', { label: l.len, side: -d as 1 | -1 }); b.seg('F', 'W', { label: l.foot, side: d as 1 | -1 }); b.seg('W', 'T', { label: l.tw, red: true, side: d as 1 | -1 });
      b.right('F', 'W', 'T');
      b.angle('W', 'F', 'T', autoDeg(l.ang, b, 'W', 'F', 'T'));
      b.fill(['F', 'W', 'T'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'tam-giac-vuong',
    name: 'Tam giác vuông (đặt lên bất kì vật nào)',
    scene: 'trong',
    problem: 'Mô hình tam giác vuông ABC (vuông tại A) có thể kéo, đổi cạnh và xoay để áp lên mái dốc, cầu thang, cột và bóng…',
    solution: 'BC² = AB² + AC²; tan B = AC/AB; sin B = AC/BC.',
    prompt: 'Một cảnh đời thường có mặt phẳng nghiêng hoặc vật thẳng đứng rõ ràng (mái nhà dốc, cầu thang, cột điện), góc chụp ngang, toàn cảnh.',
    params: [
      P('x', 'Đỉnh góc vuông A: vị trí ngang', 30, 0, 100, 'Vị trí'), P('y', 'Đỉnh góc vuông A: vị trí dọc', 75, 0, 100, 'Vị trí'),
      P('a', 'Cạnh AB', 40, 3, 100, 'Kích thước', '', 0.5), P('c', 'Cạnh AC', 40, 3, 100, 'Kích thước', '', 0.5),
      P('rot', 'Xoay cả hình', 0, -180, 180, 'Kích thước', '°', 1),
    ],
    choices: [{ id: 'flip', label: 'AC nằm về phía', def: 1, options: [{ v: 1, label: 'phía trên AB' }, { v: -1, label: 'phía dưới AB' }] }],
    labels: [{ id: 'ab', label: 'Cạnh AB', def: 'c' }, { id: 'ac', label: 'Cạnh AC', def: 'b' }, { id: 'bc', label: 'Cạnh BC', def: 'a' }, { id: 'ang', label: 'Góc B (để trống = tự tính)', def: 'β' }],
    build(v, l, w, h) {
      const b = new B(w, h);
      const u = Math.min(w, h) / 100, ax = (v.x / 100) * w, ay = (v.y / 100) * h, f = v.flip ?? 1;
      const r = ((v.rot ?? 0) * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
      const rot = (dx: number, dy: number) => [ax + dx * cs - dy * sn, ay + dx * sn + dy * cs];
      const [bx, by] = rot(v.a * u, 0), [cx, cy] = rot(0, -f * v.c * u);
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy);
      b.seg('A', 'B', { label: l.ab, side: f as 1 | -1 }); b.seg('A', 'C', { label: l.ac, side: -f as 1 | -1 }); b.seg('B', 'C', { label: l.bc, side: f as 1 | -1 });
      b.right('B', 'A', 'C');
      b.angle('A', 'B', 'C', autoDeg(l.ang, b, 'A', 'B', 'C'));
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
];

export const MODEL_MAP: Record<string, ModelDef> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export const defaultState = (m: ModelDef): ModelState => ({
  id: m.id,
  values: { ...Object.fromEntries(m.params.map((p) => [p.id, p.def])), ...Object.fromEntries(m.choices.map((c) => [c.id, c.def])) },
  labels: Object.fromEntries(m.labels.map((x) => [x.id, x.def])),
});

const isModelId = (id: string) => id.startsWith('m_');

/** Dựng lại phần hình của mô hình; giữ nguyên những gì người dùng tự thêm (id không bắt đầu bằng m_) */
export function withModel(d: Doc, m: ModelState): Doc {
  const g = MODEL_MAP[m.id].build(m.values, m.labels, d.w, d.h);
  const keep = <T extends { id: string }>(a: T[]) => a.filter((x) => !isModelId(x.id));
  return { ...d, model: m, pts: [...g.pts, ...keep(d.pts)], segs: [...g.segs, ...keep(d.segs)], rights: [...g.rights, ...keep(d.rights)], angles: [...g.angles, ...keep(d.angles)], texts: [...g.texts, ...keep(d.texts)], fills: [...g.fills, ...keep(d.fills)] };
}

/** Bỏ mọi hình của mô hình cũ (và phần người dùng thêm), dựng mô hình mới */
export function startModel(d: Doc, m: ModelDef, keepBg = true): Doc {
  const base: Doc = { ...d, pts: [], segs: [], rights: [], angles: [], texts: [], fills: [], model: undefined };
  const out = withModel(keepBg ? base : { ...base, w: 1200, h: 800 }, defaultState(m));
  return out;
}

/** Gỡ liên kết với mô hình: hình giữ nguyên nhưng chỉnh tay từng điểm được */
export function detachModel(d: Doc): Doc {
  const re = (s: string) => (isModelId(s) ? `f${s.slice(1)}` : s);
  return {
    ...d,
    model: undefined,
    pts: d.pts.map((p) => ({ ...p, id: re(p.id) })),
    segs: d.segs.map((s) => ({ ...s, id: re(s.id), a: re(s.a), b: re(s.b) })),
    rights: d.rights.map((r) => ({ ...r, id: re(r.id), a: re(r.a), v: re(r.v), b: re(r.b) })),
    angles: d.angles.map((g) => ({ ...g, id: re(g.id), a: re(g.a), v: re(g.v), b: re(g.b) })),
    texts: d.texts.map((t) => ({ ...t, id: re(t.id) })),
    fills: d.fills.map((f) => ({ ...f, id: re(f.id), pts: f.pts.map(re) })),
  };
}

export { isModelId };
