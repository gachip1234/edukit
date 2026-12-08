/** Mô hình lớp 6 và lớp 7 (SGK Toán Kết nối tri thức) */
import { BLUE, RED } from './model';
import { B, P, U, autoDeg, onCircle, rad, rot, type ModelDef } from './modelCore';

const G6A = 'Hình tam giác đều, hình vuông, hình lục giác đều';
const G6B = 'Hình chữ nhật, hình thoi';
const G7A = 'Hai đường thẳng song song';
const G7B = 'Hai tam giác bằng nhau';
const G7C = 'Tam giác cân';
const G7D = 'Quan hệ giữa ba cạnh của một tam giác';
const G7E = 'Sự đồng quy của ba đường trung tuyến';
const G7F = 'Hình hộp chữ nhật và hình lập phương, lăng trụ đứng';

export const DEFS_2: ModelDef[] = [
  {
    id: 'tam-giac-deu', grade: 6, lesson: G6A, name: 'Tam giác đều (biển báo, khung treo)', scene: 'trong',
    problem: 'Biển báo nguy hiểm hình tam giác đều có cạnh 70 cm. Mỗi góc của biển bằng bao nhiêu độ? Chu vi biển là bao nhiêu?',
    solution: 'Ba cạnh bằng nhau, ba góc bằng nhau và bằng 60°. Chu vi = 3 · 70 = 210 cm.',
    prompt: 'Một biển báo giao thông nguy hiểm hình tam giác đều viền đỏ nền vàng, gắn trên cột kim loại bên vệ đường, nhìn chính diện, biển hướng thẳng về phía người xem, không có ký hiệu hay chữ bên trong biển.',
    params: [P('cx', 'Tâm biển: vị trí ngang', 50, 5, 95, 'Vị trí'), P('cy', 'Đáy biển: vị trí dọc', 62, 20, 95, 'Vị trí'), P('a', 'Độ dài cạnh trên ảnh', 40, 8, 90, 'Kích thước', '', 0.5), P('rot', 'Xoay hình', 0, -60, 60, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'a', label: 'Số đo cạnh', def: '70 cm' }, { id: 'ang', label: 'Góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = (v.cx / 100) * w, cy = (v.cy / 100) * h, a = v.a * u, gy = cy - (a * Math.sqrt(3)) / 6;
      const R = (x: number, y: number) => rot(x, y, cx, gy, v.rot);
      b.pt('A', ...R(cx, cy - (a * Math.sqrt(3)) / 2)); b.pt('B', ...R(cx - a / 2, cy)); b.pt('C', ...R(cx + a / 2, cy));
      b.polySegs(['A', 'B', 'C'], [l.a, l.a, l.a]);
      b.angle('A', 'B', 'C', autoDeg(l.ang, b, 'A', 'B', 'C')); b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'luc-giac-deu', grade: 6, lesson: G6A, name: 'Lục giác đều (tổ ong, gạch lát)', scene: 'trong',
    problem: 'Một viên gạch lát nền hình lục giác đều có cạnh 20 cm. Tính chu vi viên gạch và số đo mỗi góc của nó.',
    solution: 'Chu vi = 6 · 20 = 120 cm. Mỗi góc = (6 − 2) · 180° : 6 = 120°. Sáu tam giác đều OAB, OBC… bằng nhau.',
    prompt: 'Một tấm gạch lát nền hình lục giác đều màu cam nằm giữa khung hình, nhìn thẳng từ trên xuống, chung quanh là mặt sàn bằng các viên gạch lục giác khác nhỏ hơn.',
    params: [P('cx', 'Tâm: vị trí ngang', 50, 5, 95, 'Vị trí'), P('cy', 'Tâm: vị trí dọc', 50, 5, 95, 'Vị trí'), P('r', 'Bán kính trên ảnh', 34, 8, 60, 'Kích thước', '', 0.5), P('rot', 'Xoay hình', 0, -30, 30, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'a', label: 'Số đo cạnh', def: '20 cm' }, { id: 'ang', label: 'Góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = (v.cx / 100) * w, cy = (v.cy / 100) * h, r = v.r * u;
      b.pt('O', cx, cy);
      'ABCDEF'.split('').forEach((n, i) => b.pt(n, ...onCircle(cx, cy, r, 90 - v.rot - 60 * i)));
      b.polySegs(['A', 'B', 'C', 'D', 'E', 'F'], [l.a]);
      b.seg('A', 'D', { dashed: true }); b.seg('B', 'E', { dashed: true }); b.seg('C', 'F', { dashed: true });
      b.angle('F', 'A', 'B', autoDeg(l.ang, b, 'F', 'A', 'B')); b.fill(['A', 'B', 'C', 'D', 'E', 'F'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-chu-nhat', grade: 6, lesson: G6B, name: 'Hình chữ nhật (mảnh vườn, khung cửa)', scene: 'trong',
    problem: 'Một mảnh vườn hình chữ nhật dài 30 m, rộng 18 m. Tính chu vi, diện tích và độ dài đường chéo (đường đi tắt).',
    solution: 'Chu vi = 2(30 + 18) = 96 m. Diện tích = 30 · 18 = 540 m². Hai đường chéo bằng nhau, cắt nhau tại trung điểm.',
    prompt: 'Một mảnh vườn rau hình chữ nhật nhìn thẳng từ trên xuống, chia thành các luống rau xanh song song, có hàng rào gỗ bao quanh, bên ngoài là bãi cỏ.',
    params: [P('cx', 'Tâm: vị trí ngang', 50, 5, 95, 'Vị trí'), P('cy', 'Tâm: vị trí dọc', 52, 5, 95, 'Vị trí'), P('wd', 'Chiều dài trên ảnh', 60, 8, 95, 'Kích thước', '', 0.5), P('ht', 'Chiều rộng trên ảnh', 36, 5, 90, 'Kích thước', '', 0.5), P('rot', 'Xoay hình', 0, -45, 45, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'ab', label: 'Chiều dài', def: '30 m' }, { id: 'bc', label: 'Chiều rộng', def: '18 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = (v.cx / 100) * w, cy = (v.cy / 100) * h, a = v.wd * u, c = v.ht * u;
      const R = (x: number, y: number) => rot(x, y, cx, cy, v.rot);
      b.pt('A', ...R(cx - a / 2, cy - c / 2)); b.pt('B', ...R(cx + a / 2, cy - c / 2)); b.pt('C', ...R(cx + a / 2, cy + c / 2)); b.pt('D', ...R(cx - a / 2, cy + c / 2)); b.pt('O', cx, cy);
      b.polySegs(['A', 'B', 'C', 'D'], [l.ab, l.bc]);
      b.seg('A', 'C', { dashed: true }); b.seg('B', 'D', { dashed: true });
      b.right('D', 'A', 'B'); b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-thoi', grade: 6, lesson: G6B, name: 'Hình thoi (cánh diều, mặt gạch)', scene: 'trong',
    problem: 'Một cánh diều hình thoi có hai đường chéo dài 60 cm và 40 cm. Tính diện tích tấm giấy làm diều.',
    solution: 'Hai đường chéo của hình thoi vuông góc với nhau tại trung điểm. S = (60 · 40) : 2 = 1 200 cm².',
    prompt: 'Một cánh diều hình thoi nhiều màu bay giữa bầu trời xanh có mây trắng, dây diều kéo xuống một cậu bé trên đồi cỏ ở góc dưới, nhìn chính diện cánh diều.',
    params: [P('cx', 'Tâm: vị trí ngang', 50, 5, 95, 'Vị trí'), P('cy', 'Tâm: vị trí dọc', 45, 5, 95, 'Vị trí'), P('d1', 'Đường chéo ngang trên ảnh', 56, 8, 95, 'Kích thước', '', 0.5), P('d2', 'Đường chéo dọc trên ảnh', 70, 8, 95, 'Kích thước', '', 0.5), P('rot', 'Xoay hình', 0, -45, 45, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'd1', label: 'Đường chéo ngang', def: '60 cm' }, { id: 'd2', label: 'Đường chéo dọc', def: '40 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = (v.cx / 100) * w, cy = (v.cy / 100) * h, p = (v.d1 * u) / 2, q = (v.d2 * u) / 2;
      const R = (x: number, y: number) => rot(x, y, cx, cy, v.rot);
      b.pt('A', ...R(cx, cy - q)); b.pt('B', ...R(cx + p, cy)); b.pt('C', ...R(cx, cy + q)); b.pt('D', ...R(cx - p, cy)); b.pt('O', cx, cy);
      b.polySegs(['A', 'B', 'C', 'D']);
      b.seg('B', 'D', { dashed: true, label: l.d1, side: 1, t: 0.22 }); b.seg('A', 'C', { dashed: true, label: l.d2, side: -1, t: 0.22 });
      b.right('A', 'O', 'B'); b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hinh-binh-hanh', grade: 6, lesson: 'Hình bình hành', name: 'Hình bình hành (cổng xếp, khung giá đỡ)', scene: 'trong',
    problem: 'Một mảnh ruộng hình bình hành có cạnh đáy 50 m và chiều cao 30 m. Tính diện tích mảnh ruộng.',
    solution: 'Hai cặp cạnh đối song song và bằng nhau. S = đáy · chiều cao = 50 · 30 = 1 500 m².',
    prompt: 'Một mảnh ruộng bậc thang nhìn từ trên xuống có hình bình hành nghiêng, các luống lúa xanh chạy song song theo cạnh dài, bờ ruộng đất nâu nổi rõ, xung quanh là cỏ.',
    params: [P('x', 'Đỉnh A: vị trí ngang', 22, 2, 80, 'Vị trí'), P('y', 'Đỉnh A: vị trí dọc', 75, 20, 95, 'Vị trí'), P('a', 'Cạnh đáy AB trên ảnh', 46, 8, 90, 'Kích thước', '', 0.5), P('hh', 'Chiều cao trên ảnh', 36, 5, 80, 'Kích thước', '', 0.5), P('sk', 'Độ nghiêng của hình', 16, -40, 40, 'Kích thước', '', 0.5)],
    choices: [], labels: [{ id: 'ab', label: 'Cạnh đáy', def: '50 m' }, { id: 'ad', label: 'Cạnh bên', def: '' }, { id: 'h', label: 'Chiều cao', def: '30 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), ax = (v.x / 100) * w, ay = (v.y / 100) * h, a = v.a * u, hh = v.hh * u, sk = v.sk * u;
      b.pt('A', ax, ay); b.pt('B', ax + a, ay); b.pt('C', ax + a + sk, ay - hh); b.pt('D', ax + sk, ay - hh); b.pt('H', ax + sk, ay);
      b.polySegs(['A', 'B', 'C', 'D'], [l.ab, l.ad, '', l.ad]);
      b.at('H').hide = true; b.seg('D', 'H', { dashed: true, label: l.h, side: sk >= 0 ? 1 : -1 }); b.right('D', 'H', sk >= 0 ? 'A' : 'B');
      b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'goc', grade: 6, lesson: 'Góc. Số đo góc', name: 'Góc và số đo góc (cánh cửa, kim đồng hồ)', scene: 'trong',
    problem: 'Cánh cửa lớp học mở ra tạo với khung cửa một góc. Dùng thước đo độ, đọc số đo góc mở và cho biết đó là góc nhọn, vuông hay tù.',
    solution: 'Góc nhọn nếu < 90°, góc vuông nếu = 90°, góc tù nếu 90° < số đo < 180°.',
    prompt: 'Một cánh cửa gỗ đang mở nhìn từ trên xuống: bản lề ở góc dưới bên trái, cánh cửa là một thanh gỗ dài mở ra một góc nhọn so với khung cửa nằm ngang, sàn gạch caro bao quanh.',
    params: [P('ox', 'Đỉnh góc O: vị trí ngang', 30, 2, 90, 'Vị trí'), P('oy', 'Đỉnh góc O: vị trí dọc', 70, 10, 95, 'Vị trí'), P('L', 'Độ dài hai cạnh trên ảnh', 46, 8, 90, 'Kích thước', '', 0.5), P('ang', 'Số đo góc', 40, 5, 175, 'Kích thước', '°', 1), P('rot', 'Xoay cạnh OA', 0, -90, 90, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'ang', label: 'Số đo góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), ox = (v.ox / 100) * w, oy = (v.oy / 100) * h, L = v.L * u;
      b.pt('O', ox, oy); b.pt('A', ox + L * Math.cos(rad(v.rot)), oy - L * Math.sin(rad(v.rot))); b.pt('B', ox + L * Math.cos(rad(v.rot + v.ang)), oy - L * Math.sin(rad(v.rot + v.ang)));
      b.seg('O', 'A'); b.seg('O', 'B', { red: true }); b.angle('A', 'O', 'B', autoDeg(l.ang, b, 'A', 'O', 'B'));
      return b.geo();
    },
  },
  {
    id: 'song-song', grade: 7, lesson: G7A, name: 'Hai đường thẳng song song (đường ray, vạch kẻ đường)', scene: 'trong',
    problem: 'Hai thanh ray a và b song song, bị một đường c cắt. Biết góc tạo bởi c và a là 60°. Tìm góc đồng vị tạo bởi c và b, và góc trong cùng phía.',
    solution: 'a // b nên các góc đồng vị bằng nhau: 60°. Hai góc trong cùng phía bù nhau: 60° + 120° = 180°.',
    prompt: 'Hai thanh ray tàu hỏa song song nằm ngang trải dài qua khung hình, một con đường nhỏ lát đá cắt chéo qua hai thanh ray, nhìn thẳng từ trên xuống, nền sỏi, không có tàu.',
    params: [P('mx', 'Giao điểm M: vị trí ngang', 56, 20, 85, 'Vị trí'), P('y1', 'Đường a: vị trí dọc', 36, 8, 70, 'Vị trí'), P('gap', 'Khoảng cách a và b', 26, 8, 50, 'Vị trí'), P('th', 'Góc giữa c và a', 60, 20, 160, 'Đường c', '°', 1), P('rot', 'Xoay cả hình', 0, -20, 20, 'Đường c', '°', 0.5)],
    choices: [], labels: [{ id: 'ang', label: 'Số đo góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), y1 = (v.y1 / 100) * h, gp = (v.gap / 100) * h, mx = (v.mx / 100) * w, th = rad(v.th);
      const R = (x: number, y: number) => rot(x, y, w / 2, h / 2, v.rot);
      const ux = Math.cos(th), uy = -Math.sin(th), ext = 18 * u;
      const nx = mx - gp / Math.tan(th), ny = y1 + gp;
      b.pt('a1', ...R(w * 0.05, y1), true); b.pt('a2', ...R(w * 0.95, y1), true); b.pt('b1', ...R(w * 0.05, ny), true); b.pt('b2', ...R(w * 0.95, ny), true);
      b.pt('M', ...R(mx, y1)); b.pt('N', ...R(nx, ny)); b.pt('c1', ...R(mx + ux * ext, y1 + uy * ext)); b.pt('c2', ...R(nx - ux * ext, ny - uy * ext));
      b.pts.filter((p) => ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'].some((n) => `m_${n}` === p.id)).forEach((p) => { p.hide = true; });
      b.seg('a1', 'a2'); b.seg('b1', 'b2'); b.seg('c2', 'c1', { red: true });
      const t = (n: string, s: string) => { const p = b.at(n); b.text(p.x + 40, p.y - 26, s); };
      t('a1', 'a'); t('b1', 'b');
      b.angle('a2', 'M', 'c1', autoDeg(l.ang, b, 'a2', 'M', 'c1')); b.angle('b2', 'N', 'M', autoDeg(l.ang, b, 'b2', 'N', 'M'));
      return b.geo();
    },
  },
  {
    id: 'bang-nhau', grade: 7, lesson: G7B, name: 'Hai tam giác bằng nhau (đo khoảng cách qua ao)', scene: 'song',
    problem: 'Không thể đi thẳng từ A đến B vì có ao. Chọn điểm O, lấy A′ đối xứng A qua O và B′ đối xứng B qua O. Đo được A′B′ = 35 m. Tính AB.',
    solution: 'OA = OA′, OB = OB′ và ∠AOB = ∠A′OB′ (đối đỉnh) nên △OAB = △OA′B′ (c.g.c). Suy ra AB = A′B′ = 35 m.',
    prompt: 'Một cái ao tròn lớn màu xanh lam ở giữa khung hình, hai cây cọc gỗ cắm ở hai bờ đối diện của ao trên bãi cỏ, một cây cọc thứ ba cắm ở bãi cỏ phía dưới ao, nhìn thẳng từ trên xuống.',
    params: [P('ox', 'Điểm O: vị trí ngang', 50, 10, 90, 'Điểm O'), P('oy', 'Điểm O: vị trí dọc', 55, 10, 90, 'Điểm O'), P('ax', 'Điểm A: vị trí ngang', 32, 5, 95, 'Hai bờ ao'), P('ay', 'Điểm A: vị trí dọc', 26, 5, 95, 'Hai bờ ao'), P('bx', 'Điểm B: vị trí ngang', 68, 5, 95, 'Hai bờ ao'), P('by', 'Điểm B: vị trí dọc', 30, 5, 95, 'Hai bờ ao')],
    choices: [], labels: [{ id: 'ab', label: 'Đoạn cần tìm', def: 'AB = ?' }, { id: 'ab1', label: 'Đoạn đo được', def: '35 m' }, { id: 'ang', label: 'Góc (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), ox = (v.ox / 100) * w, oy = (v.oy / 100) * h, ax = (v.ax / 100) * w, ay = (v.ay / 100) * h, bx = (v.bx / 100) * w, by = (v.by / 100) * h;
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('O', ox, oy); b.pt('A′', 2 * ox - ax, 2 * oy - ay, true); b.pt('B′', 2 * ox - bx, 2 * oy - by, true);
      b.seg('A', 'B', { red: true, label: l.ab, side: -1 }); b.seg('A′', 'B′', { label: l.ab1, side: 1 });
      b.seg('A', 'A′', { dashed: true }); b.seg('B', 'B′', { dashed: true });
      b.angle('A', 'O', 'B', autoDeg(l.ang, b, 'A', 'O', 'B')); b.angle('A′', 'O', 'B′', autoDeg(l.ang, b, 'A′', 'O', 'B′'));
      b.fill(['A', 'O', 'B'], BLUE); b.fill(['A′', 'O', 'B′'], RED);
      return b.geo();
    },
  },
  {
    id: 'tam-giac-can', grade: 7, lesson: G7C, name: 'Tam giác cân (mái nhà, khung chữ A)', scene: 'toa-nha',
    problem: 'Mái nhà có mặt cắt là tam giác cân ABC (AB = AC = 5 m), đáy BC = 8 m. Tính chiều cao AM của mái và số đo góc ở đáy.',
    solution: 'M là trung điểm BC nên AM ⊥ BC, BM = 4 m. AM = √(5² − 4²) = 3 m. cos B = 4/5 ⇒ góc B ≈ 36,9° và góc C = góc B.',
    prompt: 'Một ngôi nhà nhỏ có mái ngói đỏ hình tam giác cân nhìn chính diện, tường trắng, cửa chính ở giữa, đứng trên bãi cỏ phẳng, thấy rõ mái nhà từ hai chân mái đến đỉnh.',
    params: [P('cx', 'Tâm đáy: vị trí ngang', 50, 10, 90, 'Vị trí'), P('by', 'Đáy: vị trí dọc', 62, 25, 95, 'Vị trí'), P('bw', 'Độ dài đáy BC trên ảnh', 60, 10, 95, 'Kích thước', '', 0.5), P('hh', 'Chiều cao AM trên ảnh', 22.5, 5, 80, 'Kích thước', '', 0.5), P('rot', 'Xoay hình', 0, -30, 30, 'Kích thước', '°', 1)],
    choices: [], labels: [{ id: 'l', label: 'Cạnh bên', def: '5 m' }, { id: 'base', label: 'Cạnh đáy', def: '8 m' }, { id: 'hm', label: 'Đường cao', def: 'AM = ?' }, { id: 'ang', label: 'Góc đáy (để trống = tự tính)', def: '' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), cx = (v.cx / 100) * w, by = (v.by / 100) * h, bw = v.bw * u, hh = v.hh * u;
      const R = (x: number, y: number) => rot(x, y, cx, by, v.rot);
      b.pt('A', ...R(cx, by - hh)); b.pt('B', ...R(cx - bw / 2, by)); b.pt('C', ...R(cx + bw / 2, by)); b.pt('M', ...R(cx, by));
      b.polySegs(['A', 'B', 'C'], [l.l, l.base, l.l]);
      b.at('M').hide = true; b.seg('A', 'M', { dashed: true, label: l.hm, side: -1 }); b.right('A', 'M', 'C');
      b.angle('A', 'B', 'C', autoDeg(l.ang, b, 'A', 'B', 'C')); b.angle('B', 'C', 'A', autoDeg(l.ang, b, 'B', 'C', 'A'));
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'bat-dang-thuc-tam-giac', grade: 7, lesson: G7D, name: 'Bất đẳng thức tam giác (đi tắt qua bãi cỏ)', scene: 'trong',
    problem: 'Từ cổng A đến lớp học B, Nam đi đường thẳng AB còn Lan đi vòng qua căng tin C. Ai đi quãng đường dài hơn? Vì sao?',
    solution: 'Trong tam giác ABC có AB < AC + CB (bất đẳng thức tam giác), nên đường đi vòng của Lan dài hơn đường đi thẳng của Nam.',
    prompt: 'Sân trường nhìn từ trên xuống: cổng trường ở góc dưới bên trái, tòa nhà lớp học ở bên phải, căng tin nhỏ ở phía trên giữa; lối đi lát gạch uốn quanh, giữa các tòa nhà là bãi cỏ xanh.',
    params: [P('ax', 'Cổng A: vị trí ngang', 16, 3, 95, 'Điểm A'), P('ay', 'Cổng A: vị trí dọc', 72, 5, 95, 'Điểm A'), P('bx', 'Lớp B: vị trí ngang', 82, 3, 95, 'Điểm B'), P('by', 'Lớp B: vị trí dọc', 64, 5, 95, 'Điểm B'), P('cx', 'Căng tin C: vị trí ngang', 48, 3, 95, 'Điểm C'), P('cy', 'Căng tin C: vị trí dọc', 24, 5, 95, 'Điểm C')],
    choices: [], labels: [{ id: 'ab', label: 'Đường thẳng AB', def: '130 m' }, { id: 'ac', label: 'Đoạn AC', def: '100 m' }, { id: 'cb', label: 'Đoạn CB', def: '90 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), p = (k: string, d: number) => (v[k] / 100) * d;
      b.pt('A', p('ax', w), p('ay', h)); b.pt('B', p('bx', w), p('by', h)); b.pt('C', p('cx', w), p('cy', h));
      b.polySegs(['A', 'B', 'C'], [l.ab, l.cb, l.ac]);
      const s = b.segs.find((x) => x.id === 'm_s_AB'); if (s) s.color = RED;
      b.text(w / 2, h * 0.93, 'AB < AC + CB', true); b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'dong-quy', grade: 7, lesson: G7E, name: 'Trọng tâm tam giác (tấm bìa cân bằng)', scene: 'trong',
    problem: 'Một tấm bìa hình tam giác ABC. Để đặt tấm bìa thăng bằng trên đầu ngón tay, phải đặt ngón tay ở đâu?',
    solution: 'Ba đường trung tuyến AM, BN, CP đồng quy tại trọng tâm G, với AG = 2/3 AM. Đặt ngón tay tại G.',
    prompt: 'Một tấm bìa cứng hình tam giác màu vàng được đặt thăng bằng trên đầu một ngón tay của bàn tay hoạt hình, nhìn chính diện, nền sáng đơn giản.',
    params: [P('ax', 'Đỉnh A: vị trí ngang', 50, 3, 97, 'Đỉnh A'), P('ay', 'Đỉnh A: vị trí dọc', 18, 3, 97, 'Đỉnh A'), P('bx', 'Đỉnh B: vị trí ngang', 18, 3, 97, 'Đỉnh B'), P('by', 'Đỉnh B: vị trí dọc', 76, 3, 97, 'Đỉnh B'), P('cx', 'Đỉnh C: vị trí ngang', 84, 3, 97, 'Đỉnh C'), P('cy', 'Đỉnh C: vị trí dọc', 70, 3, 97, 'Đỉnh C')],
    choices: [], labels: [{ id: 'ag', label: 'AG', def: '2 phần' }, { id: 'gm', label: 'GM', def: '1 phần' }],
    build(v, l, w, h) {
      const b = new B(w, h), p = (k: string, d: number) => (v[k] / 100) * d;
      const [ax, ay, bx, by, cx, cy] = [p('ax', w), p('ay', h), p('bx', w), p('by', h), p('cx', w), p('cy', h)];
      b.pt('A', ax, ay); b.pt('B', bx, by); b.pt('C', cx, cy);
      b.pt('M', (bx + cx) / 2, (by + cy) / 2); b.pt('N', (ax + cx) / 2, (ay + cy) / 2); b.pt('P', (ax + bx) / 2, (ay + by) / 2);
      b.pt('G', (ax + bx + cx) / 3, (ay + by + cy) / 3);
      b.polySegs(['A', 'B', 'C']);
      b.seg('A', 'G', { red: true, label: l.ag, side: 1 }); b.seg('G', 'M', { label: l.gm, side: 1 }); b.seg('B', 'G', { dashed: true }); b.seg('G', 'N', { dashed: true }); b.seg('C', 'G', { dashed: true }); b.seg('G', 'P', { dashed: true });
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'hop-chu-nhat', grade: 7, lesson: G7F, name: 'Hình hộp chữ nhật (bể cá, thùng hàng)', scene: 'trong',
    problem: 'Một bể cá hình hộp chữ nhật dài 80 cm, rộng 40 cm, cao 50 cm. Tính thể tích bể và diện tích kính cần dùng (bể không nắp).',
    solution: 'V = 80 · 40 · 50 = 160 000 cm³. Diện tích xung quanh = 2(80 + 40) · 50 = 12 000 cm²; cộng đáy 80 · 40 = 3 200 ⇒ 15 200 cm².',
    prompt: 'Một bể cá kính hình hộp chữ nhật đặt trên bàn gỗ, trong bể có nước trong, cá vàng và rong xanh, nhìn chính diện hơi từ trên xuống, thấy rõ ba kích thước dài, rộng, cao của bể.',
    params: [P('x', 'Góc trước-dưới-trái: ngang', 18, 2, 70, 'Vị trí'), P('y', 'Góc trước-dưới-trái: dọc', 80, 25, 97, 'Vị trí'), P('a', 'Chiều dài trên ảnh', 46, 8, 90, 'Kích thước', '', 0.5), P('c', 'Chiều cao trên ảnh', 36, 5, 80, 'Kích thước', '', 0.5), P('dx', 'Chiều rộng: lệch ngang', 18, 3, 40, 'Kích thước', '', 0.5), P('dy', 'Chiều rộng: lệch dọc', 12, 3, 30, 'Kích thước', '', 0.5)],
    choices: [], labels: [{ id: 'a', label: 'Chiều dài AB', def: '80 cm' }, { id: 'b', label: 'Chiều rộng BB′', def: '40 cm' }, { id: 'c', label: 'Chiều cao AD', def: '50 cm' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), x = (v.x / 100) * w, y = (v.y / 100) * h, a = v.a * u, c = v.c * u, dx = v.dx * u, dy = v.dy * u;
      b.pt('A', x, y); b.pt('B', x + a, y); b.pt('C', x + a, y - c); b.pt('D', x, y - c);
      b.pt('A′', x + dx, y - dy); b.pt('B′', x + a + dx, y - dy); b.pt('C′', x + a + dx, y - c - dy); b.pt('D′', x + dx, y - c - dy);
      b.seg('A', 'B', { label: l.a, side: 1 }); b.seg('B', 'C'); b.seg('C', 'D'); b.seg('A', 'D', { label: l.c, side: -1 });
      b.seg('B', 'B′', { label: l.b, side: 1 }); b.seg('C', 'C′'); b.seg('D', 'D′'); b.seg('D′', 'C′'); b.seg('C′', 'B′');
      b.seg('A', 'A′', { dashed: true }); b.seg('A′', 'B′', { dashed: true }); b.seg('A′', 'D′', { dashed: true });
      b.fill(['A', 'B', 'C', 'D'], BLUE);
      return b.geo();
    },
  },
  {
    id: 'lang-tru', grade: 7, lesson: G7F, name: 'Lăng trụ đứng tam giác (lều trại, hộp bánh)', scene: 'trong',
    problem: 'Một chiếc lều trại có dạng lăng trụ đứng tam giác: đáy tam giác cân rộng 2 m, cao 1,5 m, lều dài 3 m. Tính thể tích không khí trong lều.',
    solution: 'Diện tích đáy = (2 · 1,5) : 2 = 1,5 m². Thể tích V = S đáy · chiều cao lăng trụ = 1,5 · 3 = 4,5 m³.',
    prompt: 'Một chiếc lều cắm trại màu cam có dạng hình lăng trụ đứng tam giác, cửa lều hình tam giác hướng về phía người xem, dựng trên bãi cỏ trong khu rừng thưa, nhìn hơi chếch từ trên xuống.',
    params: [P('x', 'Đáy trái B: vị trí ngang', 20, 2, 70, 'Vị trí'), P('y', 'Đáy trái B: vị trí dọc', 80, 25, 97, 'Vị trí'), P('bw', 'Độ rộng đáy BC', 36, 8, 80, 'Kích thước', '', 0.5), P('hh', 'Chiều cao tam giác', 32, 5, 70, 'Kích thước', '', 0.5), P('dx', 'Chiều dài lều: lệch ngang', 20, 3, 40, 'Kích thước', '', 0.5), P('dy', 'Chiều dài lều: lệch dọc', 11, 3, 30, 'Kích thước', '', 0.5)],
    choices: [], labels: [{ id: 'a', label: 'Cạnh đáy BC', def: '2 m' }, { id: 'h', label: 'Chiều cao AH', def: '1,5 m' }, { id: 'len', label: 'Chiều dài lều AA′', def: '3 m' }],
    build(v, l, w, h) {
      const b = new B(w, h), u = U(w, h), x = (v.x / 100) * w, y = (v.y / 100) * h, bw = v.bw * u, hh = v.hh * u, dx = v.dx * u, dy = v.dy * u;
      b.pt('B', x, y); b.pt('C', x + bw, y); b.pt('A', x + bw / 2, y - hh); b.pt('H', x + bw / 2, y);
      b.pt('B′', x + dx, y - dy); b.pt('C′', x + bw + dx, y - dy); b.pt('A′', x + bw / 2 + dx, y - hh - dy);
      b.seg('B', 'C', { label: l.a, side: 1 }); b.seg('A', 'B'); b.seg('A', 'C'); b.seg('A', 'A′', { label: l.len, side: -1 }); b.seg('C', 'C′'); b.seg('A′', 'C′');
      b.seg('B', 'B′', { dashed: true }); b.seg('B′', 'C′', { dashed: true }); b.seg('A′', 'B′', { dashed: true });
      b.at('H').hide = true; b.seg('A', 'H', { dashed: true, label: l.h, side: 1, t: 0.62 }); b.right('A', 'H', 'C');
      b.fill(['A', 'B', 'C'], BLUE);
      return b.geo();
    },
  },
];
