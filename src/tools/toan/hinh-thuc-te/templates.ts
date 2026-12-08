/** Mẫu bài toán thực tế: tự đặt điểm, đoạn, góc, số đo lên ảnh nền. Toạ độ ở hệ 1200×800, tự co theo cỡ ảnh. */
import { BLUE, RED, type AngleMark, type Doc, type Fill, type Pt, type RightMark, type SceneId, type Seg, type TextItem, newId } from './model';

export interface Template {
  id: string;
  name: string;
  scene: SceneId;
  /** Đề bài gợi ý, hiện cho giáo viên tham khảo */
  problem: string;
  solution: string;
  /** Mô tả cảnh để nhờ AI tạo ảnh có bố cục khớp mẫu */
  prompt: string;
  build: () => Pick<Doc, 'pts' | 'segs' | 'rights' | 'angles' | 'texts' | 'fills'>;
}

type Spec = {
  pts: Record<string, [number, number]>;
  segs?: (readonly [string, string] | readonly [string, string, { dashed?: boolean; label?: string; red?: boolean; side?: 1 | -1; t?: number }])[];
  rights?: [string, string, string][];
  angles?: [string, string, string, string][];
  texts?: [number, number, string, boolean?][];
  fills?: [string[], string][];
  hide?: string[];
};

function make(sp: Spec) {
  const ids: Record<string, string> = {};
  const pts: Pt[] = Object.entries(sp.pts).map(([name, [x, y]]) => {
    ids[name] = newId('p');
    return { id: ids[name], name, x, y, hide: sp.hide?.includes(name) };
  });
  const segs: Seg[] = (sp.segs ?? []).map((s) => {
    const o = (s[2] ?? {}) as { dashed?: boolean; label?: string; red?: boolean; side?: 1 | -1; t?: number };
    return { id: newId('s'), a: ids[s[0]], b: ids[s[1]], dashed: o.dashed, label: o.label, color: o.red ? RED : undefined, side: o.side, t: o.t };
  });
  const rights: RightMark[] = (sp.rights ?? []).map(([a, v, b]) => ({ id: newId('r'), a: ids[a], v: ids[v], b: ids[b] }));
  const angles: AngleMark[] = (sp.angles ?? []).map(([a, v, b, label]) => ({ id: newId('g'), a: ids[a], v: ids[v], b: ids[b], label }));
  const texts: TextItem[] = (sp.texts ?? []).map(([x, y, text, red]) => ({ id: newId('t'), x, y, text, color: red ? RED : undefined }));
  const fills: Fill[] = (sp.fills ?? []).map(([n, color]) => ({ id: newId('f'), pts: n.map((k) => ids[k]), color }));
  return { pts, segs, rights, angles, texts, fills };
}

export const TEMPLATES: Template[] = [
  {
    id: 'cay-bong',
    name: 'Đo chiều cao cây bằng bóng nắng',
    scene: 'cay-bong',
    problem: 'Một cọc cao 1,5 m có bóng dài 1,6 m. Cùng lúc đó cái cây có bóng dài 8 m. Tính chiều cao cái cây.',
    solution: '△ABC ∽ △DEF (g.g) ⇒ AB/DE = AC/DF ⇒ AB = 1,5 · 8 : 1,6 = 7,5 m.',
    prompt: 'Một cái cây lớn đứng ở bên trái khung hình trên bãi cỏ bằng phẳng, nắng chiều tạo bóng cây đổ dài sang bên phải trên mặt đất; ở giữa ảnh có một cọc tiêu thẳng đứng sơn đỏ trắng cao khoảng 1,5 m cũng đổ bóng ngắn hơn sang phải. Góc chụp ngang, nhìn nghiêng từ xa, toàn cảnh thấy rõ gốc, ngọn cây và đầu bóng.',
    build: () => make({
      pts: { A: [330, 640], B: [330, 130], C: [830, 640], D: [640, 640], E: [640, 500], F: [786, 640] },
      segs: [['A', 'B', { label: 'h = ?', red: true, side: -1 }], ['A', 'C', { label: '8 m', side: 1, t: 0.22 }], ['B', 'C', { dashed: true }], ['D', 'E', { label: '1,5 m', side: -1 }], ['D', 'F', { label: '1,6 m', side: 1 }], ['E', 'F', { dashed: true }]],
      rights: [['B', 'A', 'C'], ['E', 'D', 'F']],
      fills: [[['A', 'B', 'C'], BLUE], [['D', 'E', 'F'], RED]],
      hide: [],
    }),
  },
  {
    id: 'toa-nha',
    name: 'Đo chiều cao tòa nhà bằng góc nâng',
    scene: 'toa-nha',
    problem: 'Từ mắt người quan sát (cao 1,6 m) đứng cách chân tòa nhà 40 m, nhìn thấy đỉnh tòa nhà dưới góc nâng 30°. Tính chiều cao tòa nhà.',
    solution: 'HT = EH · tan 30° = 40 · 0,577 ≈ 23,1 m ⇒ chiều cao = 23,1 + 1,6 ≈ 24,7 m.',
    prompt: 'Một tòa nhà cao tầng đứng bên phải khung hình trên mặt đường phẳng; bên trái là một người đứng cách xa tòa nhà nhìn lên đỉnh tòa nhà. Trời quang, góc chụp ngang, thấy toàn bộ tòa nhà từ chân đến nóc và người ở xa.',
    build: () => make({
      pts: { P: [300, 640], E: [300, 500], H: [830, 500], T: [830, 154], B: [830, 640] },
      segs: [['P', 'E', { label: '1,6 m', side: -1 }], ['E', 'H', { dashed: true, label: '40 m', side: -1 }], ['E', 'T', { dashed: true }], ['H', 'T', { label: 'HT = ?', red: true, side: 1 }], ['H', 'B', {}], ['P', 'B', { dashed: true }]],
      rights: [['T', 'H', 'E']],
      angles: [['H', 'E', 'T', '30°']],
      fills: [[['E', 'H', 'T'], BLUE]],
    }),
  },
  {
    id: 'song',
    name: 'Đo chiều rộng khúc sông',
    scene: 'song',
    problem: 'Để đo chiều rộng AC của khúc sông, người ta chọn điểm A và B trên bờ này sao cho AB = 50 m, AC ⊥ AB và đo được ∠ABC = 35°. Tính chiều rộng khúc sông.',
    solution: 'AC = AB · tan 35° ≈ 50 · 0,7 = 35 m.',
    prompt: 'Một khúc sông thẳng chảy ngang khung hình; bờ bên kia có một cây lớn ở giữa trái, bờ gần (phía dưới ảnh) là bãi cỏ phẳng. Trời quang, góc chụp từ bờ gần nhìn ngang sang bờ bên kia.',
    build: () => make({
      pts: { C: [400, 300], A: [400, 620], B: [860, 620] },
      segs: [['A', 'C', { label: 'AC = ?', red: true, side: -1 }], ['A', 'B', { label: '50 m', side: 1 }], ['B', 'C', { dashed: true }]],
      rights: [['C', 'A', 'B']],
      angles: [['A', 'B', 'C', '35°']],
      fills: [[['A', 'B', 'C'], BLUE]],
    }),
  },
  {
    id: 'thang',
    name: 'Thang dựa tường',
    scene: 'thang',
    problem: 'Một chiếc thang dài 5 m dựa vào tường thẳng đứng, chân thang cách tường 1,5 m. Hỏi đỉnh thang chạm tường ở độ cao bao nhiêu và thang tạo với mặt đất góc bao nhiêu?',
    solution: 'Định lí Pythagore: AB = √(5² − 1,5²) = √22,75 ≈ 4,77 m. cos α = 1,5/5 = 0,3 ⇒ α ≈ 72,5°.',
    prompt: 'Một bức tường gạch thẳng đứng ở bên phải khung hình và mặt sân phẳng; một chiếc thang gỗ dựa nghiêng vào tường, chân thang đặt trên sân cách tường một đoạn ngắn. Góc chụp ngang, thấy rõ chân thang, đỉnh thang và chân tường.',
    build: () => make({
      pts: { F: [550, 680], T: [700, 260], W: [700, 680] },
      segs: [['F', 'T', { label: '5 m', side: -1 }], ['F', 'W', { label: '1,5 m', side: 1 }], ['W', 'T', { label: 'TW = ?', red: true, side: 1 }]],
      rights: [['F', 'W', 'T']],
      angles: [['W', 'F', 'T', 'α']],
      fills: [[['F', 'W', 'T'], BLUE]],
    }),
  },
];

export const applyTemplate = (t: Template, w: number, h: number) => {
  const m = t.build();
  const sx = w / 1200, sy = h / 800;
  return { ...m, pts: m.pts.map((p) => ({ ...p, x: p.x * sx, y: p.y * sy })), texts: m.texts.map((x) => ({ ...x, x: x.x * sx, y: x.y * sy })) };
};
