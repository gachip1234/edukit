/** Mô hình lớp 8 và lớp 9 (SGK Toán Kết nối tri thức) */
import { BLUE, RED } from './model';
import { B, LETTERS, P, U, autoDeg, onCircle, rad, vi, type ModelDef } from './modelCore';

const G8A = 'Hình thang cân';
const G8B = 'Định lí Thalès trong tam giác';
const G8C = 'Đường trung bình của tam giác';
const G8D = 'Tính chất đường phân giác của tam giác';
const G8E = 'Tam giác đồng dạng: đo chiều cao bằng gương';
const G8F = 'Hình chóp tam giác đều, hình chóp tứ giác đều';
const G9A = 'Đường tròn';
const G9B = 'Tiếp tuyến của đường tròn';
const G9C = 'Góc ở tâm. Góc nội tiếp';
const G9D = 'Đường tròn ngoại tiếp và đường tròn nội tiếp';
const G9E = 'Vị trí tương đối của hai đường tròn';
const G9F = 'Đa giác đều';
const G9G = 'Hình trụ và hình nón';
const G9H = 'Hình cầu';

const tri6 = (g: string, defs: number[]) => ['ax', 'ay', 'bx', 'by', 'cx', 'cy'].map((id, i) => P(id, `Đỉnh ${'ABC'[i >> 1]}: vị trí ${i % 2 ? 'dọc' : 'ngang'}`, defs[i], 3, 97, g.split('|')[i >> 1]));
const px = (v: Record<string, number>, k: string, d: number) => (v[k] / 100) * d;
const ellK = (v: Record<string, number>) => v.k / 100;

export const DEFS_3: ModelDef[] = [
  {
    id: 'hinh-thang-can', grade: 8, lesson: G8A, name: 'Hình thang cân (mặt cắt mương nước)', scene: 'trong',
    problem: 'Mặt cắt ngang của một con mương là hình thang cân ABCD (AB // CD), miệng mương AB = 6 m, đáy CD = 4 m, cạnh bên 2,5 m. Tính độ sâu của mương.',
    solution: 'Kẻ đường cao AH: HD = (6 − 4) : 2 = 1 m. AH = √(2,5² − 1²) = √5,25 ≈ 2,29 m. Hai đường chéo AC = BD.',
    prompt: 'Mặt cắt ngang của một con mương dẫn nước nhìn chính diện như một lát cắt: lòng mương hình thang cân với miệng rộng ở trên, đáy hẹp ở dưới, nước xanh trong mương, hai bên là đất nâu và cỏ xanh.',
    params: [P('cx', 'Tâm: vị trí ngang', 50, 10, 90, 'Vị trí'), P('ty', 'Miệng mương: vị trí dọc', 32, 5, 80, 'Vị trí'), P('a', 'Miệng mương AB trên ảnh', 62, 10, 95, 'Kích thước', '', 0.5), P('b', 'Đáy mương CD trên ảnh', 36, 5, 90, 'Kích thước', '', 0.5), P('hh', 'Độ sâu trên ảnh', 34, 5, 70, 'Kích thước', '', 0.5)],
    choices: [], labels: [{ id: 'a', label: 'Miệng mương AB', def: '6 m' }, { id: 'b', label: 'Đáy mương CD', def: '4 m' }, { id: 'c', label: 'Cạnh bên', def: '2,5 m' }, { id: 'h', label: 'Độ sâu', def: 'AH = ?' }, { id: 'ang', label: 'Góc D (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), ty = px(v, 'ty', h), a = v.a * u, bb = v.b * u, hh = v.hh * u;
      b.pt('A', cx - a / 2, ty); b.pt('B', cx + a / 2, ty); b.pt('C', cx + bb / 2, ty + hh); b.pt('D', cx - bb / 2, ty + hh); b.pt('H', cx - a / 2, ty + hh);
      b.polySegs(['A', 'B', 'C', 'D'], [l.a, l.c, l.b, l.c]);
      b.seg('A', 'C', { dashed: true }); b.seg('B', 'D', { dashed: true });
      b.seg('A', 'H', { dashed: true, red: true, label: l.h, side: a >= bb ? 1 : -1, t: 0.8 }); b.right('A', 'H', a >= bb ? 'D' : 'C');
      b.angle('A', 'D', 'C', autoDeg(l.ang, b, 'A', 'D', 'C')); b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'thales', grade: 8, lesson: G8B, name: 'Định lí Thalès (khung mái nhà có thanh giằng)', scene: 'toa-nha',
    problem: 'Khung mái nhà hình tam giác ABC có thanh giằng DE song song với BC (D ∈ AB, E ∈ AC). Biết AD = 3 m, DB = 2 m, AE = 4,5 m. Tính EC.',
    solution: 'DE // BC nên AD/DB = AE/EC (định lí Thalès) ⇒ EC = DB · AE : AD = 2 · 4,5 : 3 = 3 m.',
    prompt: 'Khung mái nhà bằng gỗ hình tam giác nhìn chính diện, có một thanh giằng ngang song song với thanh đáy, các thanh gỗ nâu rõ ràng, nền trời xanh phía sau, đứng trên mặt đất bằng phẳng.',
    params: [...tri6('Đỉnh A|Đỉnh B|Đỉnh C', [50, 20, 20, 76, 80, 76]), P('t', 'Tỉ số AD/AB', 0.6, 0.1, 0.9, 'Thanh giằng DE', '', 0.05)],
    choices: [], labels: [{ id: 'ad', label: 'AD', def: '3 m' }, { id: 'db', label: 'DB', def: '2 m' }, { id: 'ae', label: 'AE', def: '4,5 m' }, { id: 'ec', label: 'EC', def: '?' }],
    build(v, l, w, h) {
      const b = new B(w, h), [ax, ay, bx, by, cx, cy] = [px(v, 'ax', w), px(v, 'ay', h), px(v, 'bx', w), px(v, 'by', h), px(v, 'cx', w), px(v, 'cy', h)], t = v.t;
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy); b.pt('D', ax + t * (bx - ax), ay + t * (by - ay)); b.pt('E', ax + t * (cx - ax), ay + t * (cy - ay));
      b.seg('A', 'D', { label: l.ad, side: -1 }); b.seg('D', 'B', { label: l.db, side: -1 }); b.seg('A', 'E', { label: l.ae, side: 1 }); b.seg('E', 'C', { label: l.ec, side: 1, red: l.ec.includes('?') }); b.seg('B', 'C'); b.seg('D', 'E', { red: true });
      b.fill(['A', 'D', 'E'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'duong-trung-binh', grade: 8, lesson: G8C, name: 'Đường trung bình (đo bề rộng ao)', scene: 'song',
    problem: 'Để đo khoảng cách BC giữa hai điểm hai bên ao, người ta chọn điểm A trên bờ, lấy M, N là trung điểm AB, AC và đo được MN = 25 m. Tính BC.',
    solution: 'MN là đường trung bình của △ABC nên MN // BC và MN = BC/2 ⇒ BC = 2 · 25 = 50 m.',
    prompt: 'Một cái ao lớn nhìn từ trên xuống, hai cọc tiêu đỏ ở hai đầu bờ ao đối diện nhau, một cọc tiêu thứ ba ở bãi cỏ phía trên ao; trên bãi cỏ có hai cọc tiêu nhỏ ở giữa quãng từ cọc trên xuống hai cọc đỏ.',
    params: tri6('Đỉnh A|Đỉnh B|Đỉnh C', [50, 18, 16, 74, 84, 74]),
    choices: [], labels: [{ id: 'mn', label: 'MN', def: '25 m' }, { id: 'bc', label: 'BC', def: 'BC = ?' }],
    build(v, l, w, h) {
      const b = new B(w, h), [ax, ay, bx, by, cx, cy] = [px(v, 'ax', w), px(v, 'ay', h), px(v, 'bx', w), px(v, 'by', h), px(v, 'cx', w), px(v, 'cy', h)];
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy); b.pt('M', (ax + bx) / 2, (ay + by) / 2); b.pt('N', (ax + cx) / 2, (ay + cy) / 2);
      b.seg('A', 'M'); b.seg('M', 'B'); b.seg('A', 'N'); b.seg('N', 'C'); b.seg('B', 'C', { dashed: true, red: true, label: l.bc, side: 1 }); b.seg('M', 'N', { label: l.mn, side: -1 });
      b.fill(['A', 'M', 'N'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'phan-giac', grade: 8, lesson: G8D, name: 'Đường phân giác (chia khu đất ở ngã ba)', scene: 'trong',
    problem: 'Khu đất hình tam giác ABC có AB = 40 m, AC = 60 m, BC = 50 m. Người ta chia đất bằng lối đi AD là phân giác góc A. Tính BD và DC.',
    solution: 'AD là phân giác nên BD/DC = AB/AC = 2/3. BD + DC = 50 ⇒ BD = 20 m, DC = 30 m.',
    prompt: 'Ngã ba đường nhìn từ trên xuống: hai con đường đất từ góc trên bên trái tỏa ra hai hướng xuống bờ kênh nằm ngang phía dưới, giữa hai con đường là một lối đi thẳng chia đôi góc, cỏ xanh hai bên.',
    params: tri6('Đỉnh A|Đỉnh B|Đỉnh C', [30, 20, 12, 76, 88, 76]),
    choices: [], labels: [{ id: 'ab', label: 'AB', def: '40 m' }, { id: 'ac', label: 'AC', def: '60 m' }, { id: 'bd', label: 'BD', def: 'BD = ?' }, { id: 'dc', label: 'DC', def: '30 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), [ax, ay, bx, by, cx, cy] = [px(v, 'ax', w), px(v, 'ay', h), px(v, 'bx', w), px(v, 'by', h), px(v, 'cx', w), px(v, 'cy', h)];
      const ab = Math.hypot(bx - ax, by - ay), ac = Math.hypot(cx - ax, cy - ay), k = ab / (ab + ac);
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy); b.pt('D', bx + k * (cx - bx), by + k * (cy - by));
      b.seg('A', 'B', { label: l.ab, side: -1 }); b.seg('A', 'C', { label: l.ac, side: 1 }); b.seg('B', 'D', { label: l.bd, side: 1, red: l.bd.includes('?') }); b.seg('D', 'C', { label: l.dc, side: 1 }); b.seg('A', 'D', { dashed: true });
      b.angle('B', 'A', 'D', 'α'); b.angle('D', 'A', 'C', 'α'); b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'guong', grade: 8, lesson: G8E, name: 'Đo chiều cao cây bằng gương đặt dưới đất', scene: 'cay-bong',
    problem: 'Đặt gương phẳng M trên mặt đất sao cho người đứng ở P (mắt cao 1,6 m) nhìn thấy ngọn cây trong gương. Biết PM = 2 m, MB = 6 m. Tính chiều cao cây.',
    solution: 'Tia tới và tia phản xạ tạo với mặt đất hai góc bằng nhau nên △EPM ∽ △HBM (g.g) ⇒ BH/EP = BM/PM ⇒ BH = 1,6 · 6 : 2 = 4,8 m.',
    prompt: 'Một cậu bé đứng bên trái khung hình, giữa ảnh có một tấm gương phẳng nhỏ đặt nằm trên mặt đất, bên phải là một cái cây cao; cả ba cùng đứng trên một bãi cỏ phẳng nằm ngang, nhìn từ bên hông, thấy rõ ngọn cây.',
    params: [P('px', 'Người: vị trí ngang', 12, 2, 60, 'Người'), P('gy', 'Mặt đất: vị trí dọc', 80, 30, 97, 'Người'), P('eye', 'Độ cao mắt trên ảnh', 22, 3, 60, 'Người'), P('mx', 'Gương: vị trí ngang', 34, 5, 90, 'Gương'), P('bx', 'Gốc cây: vị trí ngang', 66, 10, 97, 'Cái cây')],
    choices: [], labels: [{ id: 'pe', label: 'Chiều cao người', def: '1,6 m' }, { id: 'pm', label: 'PM', def: '2 m' }, { id: 'mb', label: 'MB', def: '6 m' }, { id: 'bh', label: 'Chiều cao cây', def: 'BH = ?' }, { id: 'ang', label: 'Góc phản xạ (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), p = px(v, 'px', w), gy = px(v, 'gy', h), eye = px(v, 'eye', h), m = px(v, 'mx', w), bx = px(v, 'bx', w);
      const tree = (eye * Math.max(bx - m, 1)) / Math.max(m - p, 1);
      b.pt('P', p, gy); b.pt('E', p, gy - eye); b.pt('M', m, gy); b.pt('B', bx, gy); b.pt('H', bx, gy - tree);
      b.seg('P', 'E', { label: l.pe, side: -1 }); b.seg('P', 'M', { label: l.pm, side: 1 }); b.seg('M', 'B', { label: l.mb, side: 1 }); b.seg('B', 'H', { red: true, label: l.bh, side: 1 });
      b.seg('E', 'M', { dashed: true }); b.seg('M', 'H', { dashed: true });
      b.right('E', 'P', 'M'); b.right('H', 'B', 'M');
      b.angle('P', 'M', 'E', autoDeg(l.ang, b, 'P', 'M', 'E')); b.angle('B', 'M', 'H', autoDeg(l.ang, b, 'B', 'M', 'H'));
      b.fill(['E', 'P', 'M'], BLUE); b.fill(['H', 'B', 'M'], RED);
      return b.geo();
    },
  },
  {
    id: 'chop-deu', grade: 8, lesson: G8F, name: 'Hình chóp tứ giác đều (kim tự tháp, mái đình)', scene: 'trong',
    problem: 'Kim tự tháp mô hình có đáy là hình vuông cạnh 40 m, chiều cao SO = 30 m. Tính độ dài trung đoạn SM và thể tích.',
    solution: 'OM = 40 : 2 = 20 m. SM = √(30² + 20²) = √1300 ≈ 36,1 m. V = (1/3) · 40² · 30 = 16 000 m³.',
    prompt: 'Một kim tự tháp bằng đá vàng dạng hình chóp tứ giác đều đứng trên sa mạc cát phẳng, nhìn hơi từ phía trước-trên để thấy hai mặt bên, bầu trời xanh, không có người.',
    params: [P('cx', 'Tâm đáy: vị trí ngang', 46, 15, 85, 'Vị trí'), P('y', 'Đáy (cạnh trước): vị trí dọc', 78, 30, 97, 'Vị trí'), P('a', 'Cạnh đáy AB trên ảnh', 46, 10, 80, 'Kích thước', '', 0.5), P('dp', 'Chiều sâu đáy (nhìn xiên)', 16, 5, 30, 'Kích thước', '', 0.5), P('sk', 'Độ lệch của đáy', 10, -20, 25, 'Kích thước', '', 0.5), P('hh', 'Chiều cao SO trên ảnh', 46, 8, 80, 'Kích thước', '', 0.5)],
    choices: [], labels: [{ id: 'a', label: 'Cạnh đáy', def: '40 m' }, { id: 'h', label: 'Chiều cao SO', def: '30 m' }, { id: 'sm', label: 'Trung đoạn SM', def: 'SM = ?' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), y = px(v, 'y', h), a = v.a * u, dp = v.dp * u, sk = v.sk * u, hh = v.hh * u;
      b.pt('A', cx - a / 2, y); b.pt('B', cx + a / 2, y); b.pt('C', cx + a / 2 + sk, y - dp); b.pt('D', cx - a / 2 + sk, y - dp);
      const ox = cx + sk / 2, oy = y - dp / 2;
      b.pt('O', ox, oy); b.pt('S', ox, oy - hh); b.pt('M', cx + a / 2 + sk / 2, y - dp / 2);
      b.seg('A', 'B', { label: l.a, side: 1 }); b.seg('B', 'C'); b.seg('C', 'D', { dashed: true }); b.seg('D', 'A', { dashed: true });
      b.seg('S', 'A'); b.seg('S', 'B'); b.seg('S', 'C'); b.seg('S', 'D', { dashed: true });
      b.seg('S', 'O', { dashed: true, label: l.h, side: 1 }); b.seg('O', 'M', { dashed: true }); b.seg('S', 'M', { dashed: true, red: true, label: l.sm, side: 1, t: 0.6 });
      b.right('S', 'O', 'M'); b.fill(['S', 'A', 'B'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'duong-tron', grade: 9, lesson: G9A, name: 'Đường tròn: bán kính, đường kính, dây (bánh xe, đồng hồ)', scene: 'trong',
    problem: 'Một bánh xe đạp có bán kính 35 cm. Tính đường kính và chu vi bánh xe. Dây CD là một nan hoa gãy: dây dài nhất của đường tròn là dây nào?',
    solution: 'Đường kính d = 2R = 70 cm. Chu vi C = 2πR ≈ 219,9 cm. Đường kính là dây lớn nhất của đường tròn.',
    prompt: 'Một chiếc bánh xe đạp tròn nhìn thẳng chính diện, lốp đen vành bạc, các nan hoa tỏa đều từ trục giữa ra vành, đặt dựa vào bức tường gạch đỏ, nền phẳng.',
    params: [P('cx', 'Tâm O: vị trí ngang', 50, 10, 90, 'Vị trí'), P('cy', 'Tâm O: vị trí dọc', 50, 10, 90, 'Vị trí'), P('r', 'Bán kính trên ảnh', 32, 6, 48, 'Kích thước', '', 0.5), P('phi', 'Xoay đường kính AB', 0, -90, 90, 'Đường kính AB', '°', 1), P('c1', 'Đầu C của dây (góc)', 120, -180, 180, 'Dây CD', '°', 1), P('c2', 'Đầu D của dây (góc)', 35, -180, 180, 'Dây CD', '°', 1)],
    choices: [], labels: [{ id: 'r', label: 'Bán kính', def: 'R = 35 cm' }, { id: 'cd', label: 'Dây CD', def: '' }, { id: 'd', label: 'Đường kính', def: 'd = 2R' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), cy = px(v, 'cy', h), r = v.r * u;
      b.pt('O', cx, cy); b.pt('A', ...onCircle(cx, cy, r, v.phi + 180)); b.pt('B', ...onCircle(cx, cy, r, v.phi)); b.pt('C', ...onCircle(cx, cy, r, v.c1)); b.pt('D', ...onCircle(cx, cy, r, v.c2));
      b.circ('O', 'B'); b.seg('A', 'O'); b.seg('O', 'B', { red: true, label: l.r, side: -1 }); b.seg('C', 'D', { dashed: true, label: l.cd || undefined, side: 1 });
      b.text(cx, cy + r + 54, l.d);
      return b.geo();
    },
  },
  {
    id: 'tiep-tuyen', grade: 9, lesson: G9B, name: 'Tiếp tuyến của đường tròn (bánh xe trên đường)', scene: 'trong',
    problem: 'Bánh xe tâm O bán kính 30 cm lăn trên mặt đường phẳng, chạm đường tại T. Từ điểm M trên đường vẽ thêm tiếp tuyến MT′ với bánh xe. Chứng minh OT ⊥ đường và MT = MT′.',
    solution: 'Đường thẳng tiếp xúc với đường tròn tại T thì vuông góc với bán kính OT tại T. Hai tiếp tuyến cắt nhau tại M có MT = MT′ và MO là phân giác của góc TMT′.',
    prompt: 'Một bánh xe tròn lớn đang đứng yên trên mặt đường nằm ngang, chạm mặt đường tại đúng một điểm, nhìn chính diện từ bên hông, mặt đường là một đường thẳng ngang rõ ràng, nền trời phía sau.',
    params: [P('cx', 'Tâm O: vị trí ngang', 40, 10, 90, 'Đường tròn'), P('cy', 'Tâm O: vị trí dọc', 45, 10, 90, 'Đường tròn'), P('r', 'Bán kính trên ảnh', 24, 6, 40, 'Đường tròn', '', 0.5), P('al', 'Vị trí tiếp điểm T (góc)', -90, -180, 180, 'Tiếp tuyến', '°', 1), P('len', 'Độ dài MT trên ảnh', 40, 5, 70, 'Tiếp tuyến', '', 0.5)],
    choices: [{ id: 'dir', label: 'Điểm M nằm về phía', def: 1, options: [{ v: 1, label: 'trái' }, { v: -1, label: 'phải' }] }], labels: [{ id: 'mt', label: 'MT', def: 'MT = ?' }, { id: 'r', label: 'Bán kính OT', def: '30 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), cy = px(v, 'cy', h), r = v.r * u, d = v.dir ?? 1, al = rad(v.al);
      const [tx, ty] = onCircle(cx, cy, r, v.al), tdx = Math.sin(al) * d, tdy = Math.cos(al) * d;
      const mx = tx + tdx * v.len * u, my = ty + tdy * v.len * u;
      // T′ đối xứng T qua đường thẳng OM
      const ex = mx - cx, ey = my - cy, k = ((tx - cx) * ex + (ty - cy) * ey) / (ex * ex + ey * ey);
      b.pt('O', cx, cy, true); b.pt('T', tx, ty, true); b.pt('M', mx, my, true); b.pt('T′', 2 * (cx + k * ex) - tx, 2 * (cy + k * ey) - ty, true);
      b.pt('X', tx - tdx * r * 1.1, ty - tdy * r * 1.1, true); b.at('X').hide = true;
      b.circ('O', 'T');
      b.seg('X', 'M'); b.seg('M', 'T′', { red: true }); b.seg('O', 'T', { label: l.r, side: -d as 1 | -1 }); b.seg('O', 'T′'); b.seg('O', 'M', { dashed: true });
      b.right('O', 'T', 'M'); b.right('O', 'T′', 'M');
      b.text((tx + mx) / 2, (ty + my) / 2 + (tdy * d <= 0 ? -34 : 52), l.mt, true);
      return b.geo();
    },
  },
  {
    id: 'goc-noi-tiep', grade: 9, lesson: G9C, name: 'Góc ở tâm, góc nội tiếp (sân khấu tròn, vòng quay)', scene: 'trong',
    problem: 'Hai ghế A, B trên vòng đu quay tâm O sao cho góc ở tâm AOB = 100°. Một người ngồi ở P trên vòng nhìn hai ghế A, B. Tính góc APB.',
    solution: 'Góc nội tiếp bằng nửa góc ở tâm cùng chắn cung AB: ∠APB = 100° : 2 = 50°. Các góc nội tiếp cùng chắn một cung thì bằng nhau.',
    prompt: 'Một vòng quay khổng lồ hình tròn nhìn chính diện với các cabin màu sắc gắn đều trên vành, khung thép đỡ ở phía dưới, trời quang, công viên giải trí phía xa.',
    params: [P('cx', 'Tâm O: vị trí ngang', 50, 10, 90, 'Đường tròn'), P('cy', 'Tâm O: vị trí dọc', 50, 10, 90, 'Đường tròn'), P('r', 'Bán kính trên ảnh', 32, 6, 46, 'Đường tròn', '', 0.5), P('rot', 'Vị trí điểm A (góc)', -20, -180, 180, 'Cung AB', '°', 1), P('arc', 'Số đo cung AB', 100, 20, 170, 'Cung AB', '°', 1), P('off', 'Vị trí điểm P trên cung lớn', 0, -70, 70, 'Điểm P', '°', 1)],
    choices: [], labels: [{ id: 'o', label: 'Góc ở tâm (để trống = tự tính)', def: '' }, { id: 'p', label: 'Góc nội tiếp (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), cy = px(v, 'cy', h), r = v.r * u;
      b.pt('O', cx, cy); b.pt('A', ...onCircle(cx, cy, r, v.rot)); b.pt('B', ...onCircle(cx, cy, r, v.rot + v.arc)); b.pt('P', ...onCircle(cx, cy, r, v.rot + v.arc / 2 + 180 + v.off));
      b.circ('O', 'A'); b.seg('O', 'A'); b.seg('O', 'B'); b.seg('P', 'A', { red: true }); b.seg('P', 'B', { red: true });
      b.angle('A', 'O', 'B', autoDeg(l.o, b, 'A', 'O', 'B')); b.angle('A', 'P', 'B', autoDeg(l.p, b, 'A', 'P', 'B')); b.fill(['O', 'A', 'B'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'ngoai-tiep', grade: 9, lesson: G9D, name: 'Đường tròn ngoại tiếp (trạm nước cách đều ba nhà)', scene: 'trong',
    problem: 'Ba ngôi nhà A, B, C không thẳng hàng. Cần đặt một trạm nước O cách đều cả ba nhà. Xác định vị trí O.',
    solution: 'O cách đều A, B, C nên O là giao của các đường trung trực của △ABC, tức là tâm đường tròn ngoại tiếp tam giác. OA = OB = OC = R.',
    prompt: 'Một làng nhỏ nhìn từ trên xuống: ba ngôi nhà mái đỏ cách xa nhau trên cánh đồng xanh, một ngôi ở trên, hai ngôi ở dưới trái và dưới phải, giữa ba nhà là bãi đất trống phẳng.',
    params: tri6('Nhà A|Nhà B|Nhà C', [46, 22, 26, 66, 74, 60]), choices: [], labels: [{ id: 'r', label: 'Bán kính R', def: 'R' }],
    build(v, l, w, h) {
      const b = new B(w, h), [ax, ay, bx, by, cx, cy] = [px(v, 'ax', w), px(v, 'ay', h), px(v, 'bx', w), px(v, 'by', h), px(v, 'cx', w), px(v, 'cy', h)];
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy);
      const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      b.polySegs(['A', 'B', 'C']);
      if (Math.abs(d) > 1e-6) {
        const sa = ax * ax + ay * ay, sb = bx * bx + by * by, sc = cx * cx + cy * cy;
        b.pt('O', (sa * (by - cy) + sb * (cy - ay) + sc * (ay - by)) / d, (sa * (cx - bx) + sb * (ax - cx) + sc * (bx - ax)) / d, true);
        b.circ('O', 'A'); b.seg('O', 'A', { dashed: true, label: l.r, side: 1, red: true }); b.seg('O', 'B', { dashed: true }); b.seg('O', 'C', { dashed: true });
      }
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'noi-tiep', grade: 9, lesson: G9D, name: 'Đường tròn nội tiếp (tấm biển tròn trong khung tam giác)', scene: 'trong',
    problem: 'Một khung kim loại hình tam giác ABC, người ta đặt vừa khít một đĩa tròn chạm cả ba cạnh. Đĩa đó là đường tròn gì của tam giác, tâm I nằm ở đâu?',
    solution: 'Đĩa tiếp xúc cả ba cạnh nên là đường tròn nội tiếp △ABC; tâm I là giao điểm ba đường phân giác, ID = IE = IF = r và vuông góc với các cạnh.',
    prompt: 'Một khung gỗ hình tam giác đặt đứng, bên trong là một chiếc đĩa tròn màu xanh vừa khít chạm vào cả ba cạnh khung, nhìn chính diện, nền tường kem.',
    params: tri6('Đỉnh A|Đỉnh B|Đỉnh C', [50, 14, 14, 80, 86, 80]), choices: [], labels: [{ id: 'r', label: 'Bán kính r', def: 'r' }],
    build(v, l, w, h) {
      const b = new B(w, h), [ax, ay, bx, by, cx, cy] = [px(v, 'ax', w), px(v, 'ay', h), px(v, 'bx', w), px(v, 'by', h), px(v, 'cx', w), px(v, 'cy', h)];
      const a = Math.hypot(bx - cx, by - cy), bb = Math.hypot(ax - cx, ay - cy), c = Math.hypot(ax - bx, ay - by), s = a + bb + c;
      if (s < 1e-6) return b.geo();
      const ix = (a * ax + bb * bx + c * cx) / s, iy = (a * ay + bb * by + c * cy) / s;
      const foot = (px1: number, py1: number, px2: number, py2: number): [number, number] => { const dx = px2 - px1, dy = py2 - py1, t = ((ix - px1) * dx + (iy - py1) * dy) / (dx * dx + dy * dy); return [px1 + t * dx, py1 + t * dy]; };
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy); b.pt('I', ix, iy); b.pt('D', ...foot(bx, by, cx, cy)); b.pt('E', ...foot(cx, cy, ax, ay)); b.pt('F', ...foot(ax, ay, bx, by));
      b.polySegs(['A', 'B', 'C']); b.circ('I', 'D');
      b.seg('I', 'D', { dashed: true, red: true, label: l.r, side: 1 }); b.seg('I', 'E', { dashed: true }); b.seg('I', 'F', { dashed: true });
      b.right('I', 'D', 'B'); b.right('I', 'E', 'C'); b.right('I', 'F', 'A'); b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hai-duong-tron', grade: 9, lesson: G9E, name: 'Hai đường tròn (bánh răng, hai bánh xe tiếp xúc)', scene: 'trong',
    problem: 'Hai bánh răng bán kính R = 22 cm và r = 14 cm ăn khớp với nhau. Khoảng cách hai tâm OO′ phải bằng bao nhiêu? Kéo thanh trượt để xem các vị trí tương đối của hai đường tròn.',
    solution: 'Hai đường tròn tiếp xúc ngoài khi OO′ = R + r = 36 cm; cắt nhau khi |R − r| < OO′ < R + r; tiếp xúc trong khi OO′ = R − r; ở ngoài nhau khi OO′ > R + r.',
    prompt: 'Hai bánh răng tròn kim loại lớn nhỏ khác nhau ăn khớp nhau, nhìn chính diện, các răng cưa rõ ràng, màu xám bạc, nền xưởng cơ khí đơn giản.',
    params: [P('x1', 'Tâm O: vị trí ngang', 30, 5, 80, 'Tâm O'), P('y', 'Hai tâm: vị trí dọc', 48, 10, 90, 'Tâm O'), P('R', 'Bán kính R', 22, 5, 40, 'Hai đường tròn', '', 0.5), P('r', 'Bán kính r', 14, 3, 40, 'Hai đường tròn', '', 0.5), P('d', 'Khoảng cách OO′', 36, 0, 80, 'Hai đường tròn', '', 0.5)],
    choices: [], labels: [{ id: 'R', label: 'R', def: 'R' }, { id: 'r', label: 'r', def: 'r' }, { id: 'd', label: 'OO′', def: 'OO′' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), ox = px(v, 'x1', w), oy = px(v, 'y', h), R = v.R * u, r = v.r * u, d = v.d * u;
      b.pt('O', ox, oy, true); b.pt('O′', ox + d, oy, true); b.pt('A', ox, oy - R, true); b.pt('B', ox + d, oy - r, true);
      b.circ('O', 'A'); b.circ('O′', 'B', { red: true });
      b.seg('O', 'A', { label: l.R, side: -1 }); b.seg('O′', 'B', { label: l.r, side: 1, red: true }); b.seg('O', 'O′', { dashed: true, label: l.d, side: -1 });
      const e = 0.35 * u;
      const rel = d > R + r + e ? 'Hai đường tròn ở ngoài nhau' : Math.abs(d - (R + r)) <= e ? 'Hai đường tròn tiếp xúc ngoài' : d > Math.abs(R - r) + e ? 'Hai đường tròn cắt nhau' : Math.abs(d - Math.abs(R - r)) <= e ? 'Hai đường tròn tiếp xúc trong' : 'Hai đường tròn đựng nhau';
      b.text(w / 2, h * 0.93, rel, true);
      return b.geo();
    },
  },
  {
    id: 'da-giac-deu', grade: 9, lesson: G9F, name: 'Đa giác đều (hoa văn, bánh, bồn hoa)', scene: 'trong',
    problem: 'Bồn hoa có dạng đa giác đều nội tiếp đường tròn tâm O. Kéo thanh trượt để chọn số cạnh n. Tính số đo mỗi góc của đa giác và số đo cung chắn một cạnh.',
    solution: 'Mỗi góc của đa giác đều n cạnh bằng (n − 2) · 180° : n. Mỗi cạnh chắn cung 360° : n. Với n = 6: góc 120°, cung 60°.',
    prompt: 'Một bồn hoa lớn nhìn thẳng từ trên xuống có hình đa giác đều viền gạch đỏ, bên trong trồng hoa nhiều màu xếp thành vòng tròn, xung quanh là lối đi lát gạch.',
    params: [P('cx', 'Tâm O: vị trí ngang', 50, 10, 90, 'Vị trí'), P('cy', 'Tâm O: vị trí dọc', 50, 10, 90, 'Vị trí'), P('r', 'Bán kính trên ảnh', 34, 8, 46, 'Kích thước', '', 0.5), P('n', 'Số cạnh n', 6, 3, 12, 'Kích thước', '', 1), P('rot', 'Xoay hình', 0, -90, 90, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'a', label: 'Số đo cạnh', def: 'a' }, { id: 'ang', label: 'Góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), cy = px(v, 'cy', h), r = v.r * u, n = Math.round(v.n);
      b.pt('O', cx, cy);
      const names = Array.from({ length: n }, (_, i) => LETTERS[i]);
      names.forEach((nm, i) => b.pt(nm, ...onCircle(cx, cy, r, 90 - v.rot - (360 / n) * i)));
      b.polySegs(names, [l.a]); b.circ('O', 'A', { dashed: true }); b.seg('O', 'A', { dashed: true }); b.seg('O', 'B', { dashed: true });
      b.angle(names[n - 1], 'A', 'B', l.ang.trim() ? l.ang : `${vi((180 * (n - 2)) / n)}°`);
      b.fill(names, BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-tru', grade: 9, lesson: G9G, name: 'Hình trụ (lon nước, thùng phuy)', scene: 'trong',
    problem: 'Một lon nước hình trụ có đường kính đáy 6,4 cm và chiều cao 12 cm. Tính diện tích xung quanh và thể tích của lon.',
    solution: 'Bán kính r = 3,2 cm. S xung quanh = 2πrh ≈ 241,3 cm². Thể tích V = πr²h ≈ 386,0 cm³.',
    prompt: 'Một lon nước ngọt bằng nhôm hình trụ đứng thẳng trên mặt bàn phẳng, nhìn chính diện ngang tầm, thấy rõ miệng lon hình elip và đáy, nền màu nhạt đơn giản.',
    params: [P('cx', 'Trục: vị trí ngang', 50, 10, 90, 'Vị trí'), P('by', 'Đáy: vị trí dọc', 78, 30, 95, 'Vị trí'), P('r', 'Bán kính đáy trên ảnh', 20, 4, 40, 'Kích thước', '', 0.5), P('hh', 'Chiều cao trên ảnh', 48, 8, 80, 'Kích thước', '', 0.5), P('k', 'Độ dẹt của mặt tròn (nhìn xiên)', 28, 8, 50, 'Kích thước', '%', 1)],
    choices: [], labels: [{ id: 'r', label: 'Bán kính r', def: 'r = 3,2 cm' }, { id: 'h', label: 'Chiều cao h', def: 'h = 12 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), by = px(v, 'by', h), r = v.r * u, hh = v.hh * u, k = ellK(v);
      b.pt('O′', cx, by); b.pt('O', cx, by - hh); b.pt('A', cx - r, by - hh); b.pt('B', cx + r, by - hh); b.pt('C', cx + r, by); b.pt('D', cx - r, by);
      b.seg('A', 'D'); b.seg('B', 'C'); b.circ('O', 'B', { k }); b.circ('O′', 'C', { k, half: 'bottom' }); b.circ('O′', 'C', { k, half: 'top', dashed: true });
      b.seg('O', 'O′', { dashed: true, label: l.h, side: -1 }); b.seg('O', 'B', { red: true, label: l.r, side: 1 });
      b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-non', grade: 9, lesson: G9G, name: 'Hình nón (nón lá, mũ sinh nhật, phễu)', scene: 'trong',
    problem: 'Một chiếc nón lá có bán kính đáy 20 cm, đường sinh dài 25 cm. Tính diện tích lá cần dùng (diện tích xung quanh) và chiều cao của nón.',
    solution: 'S xung quanh = πrl = π · 20 · 25 ≈ 1 570,8 cm². Chiều cao h = √(l² − r²) = √(25² − 20²) = 15 cm.',
    prompt: 'Một chiếc nón lá Việt Nam màu vàng nhạt đặt úp trên mặt bàn gỗ, nhìn chính diện ngang tầm để thấy rõ đỉnh nón, hai đường sinh hai bên và vành đáy tròn, nền đơn giản.',
    params: [P('cx', 'Trục: vị trí ngang', 50, 10, 90, 'Vị trí'), P('by', 'Đáy: vị trí dọc', 76, 30, 95, 'Vị trí'), P('r', 'Bán kính đáy trên ảnh', 28, 5, 45, 'Kích thước', '', 0.5), P('hh', 'Chiều cao trên ảnh', 46, 8, 80, 'Kích thước', '', 0.5), P('k', 'Độ dẹt của mặt tròn (nhìn xiên)', 28, 8, 50, 'Kích thước', '%', 1)],
    choices: [], labels: [{ id: 'r', label: 'Bán kính r', def: 'r = 20 cm' }, { id: 'h', label: 'Chiều cao h', def: 'h = ?' }, { id: 'l', label: 'Đường sinh l', def: 'l = 25 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), by = px(v, 'by', h), r = v.r * u, hh = v.hh * u, k = ellK(v);
      b.pt('S', cx, by - hh); b.pt('O', cx, by); b.pt('A', cx - r, by); b.pt('B', cx + r, by);
      b.circ('O', 'B', { k, half: 'bottom' }); b.circ('O', 'B', { k, half: 'top', dashed: true });
      b.seg('S', 'A'); b.seg('S', 'B', { label: l.l, side: 1 }); b.seg('S', 'O', { dashed: true, label: l.h, side: 1, red: l.h.includes('?') }); b.seg('O', 'B', { dashed: true, label: l.r, side: -1 });
      b.right('S', 'O', 'B'); b.fill(['S', 'A', 'B'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-cau', grade: 9, lesson: G9H, name: 'Hình cầu (quả bóng, địa cầu)', scene: 'trong',
    problem: 'Một quả bóng hình cầu có đường kính 22 cm. Tính diện tích bề mặt và thể tích của quả bóng.',
    solution: 'Bán kính R = 11 cm. S = 4πR² ≈ 1 520,5 cm². V = (4/3)πR³ ≈ 5 575,3 cm³.',
    prompt: 'Một quả bóng da hình cầu đặt trên mặt cỏ phẳng, nhìn chính diện ngang tầm, thấy rõ đường viền tròn của quả bóng, nền sân vận động mờ phía sau.',
    params: [P('cx', 'Tâm O: vị trí ngang', 50, 10, 90, 'Vị trí'), P('cy', 'Tâm O: vị trí dọc', 50, 10, 90, 'Vị trí'), P('r', 'Bán kính trên ảnh', 32, 6, 46, 'Kích thước', '', 0.5), P('k', 'Độ dẹt của đường xích đạo', 25, 8, 50, 'Kích thước', '%', 1)],
    choices: [], labels: [{ id: 'r', label: 'Bán kính R', def: 'R = 11 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = px(v, 'cx', w), cy = px(v, 'cy', h), r = v.r * u, k = ellK(v);
      b.pt('O', cx, cy); b.pt('A', cx + r, cy);
      b.circ('O', 'A'); b.circ('O', 'A', { k, half: 'bottom' }); b.circ('O', 'A', { k, half: 'top', dashed: true });
      b.seg('O', 'A', { red: true, label: l.r, side: -1 });
      return b.geo();
    },
  },
];
