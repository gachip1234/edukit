/** Dữ liệu thuần của công cụ Tạo đề kiểm tra: ma trận, câu hỏi, thông tin đề, mẫu trình bày. */

export type QType = 'tn' | 'ds' | 'tln' | 'tl';
export type Level = 'biet' | 'hieu' | 'vd';

export const QTYPES: { id: QType; label: string; short: string }[] = [
  { id: 'tn', label: 'Trắc nghiệm nhiều lựa chọn', short: 'Nhiều lựa chọn' },
  { id: 'ds', label: 'Trắc nghiệm đúng – sai', short: 'Đúng – sai' },
  { id: 'tln', label: 'Trắc nghiệm trả lời ngắn', short: 'Trả lời ngắn' },
  { id: 'tl', label: 'Tự luận', short: 'Tự luận' },
];
export const LEVELS: { id: Level; label: string }[] = [
  { id: 'biet', label: 'Biết' },
  { id: 'hieu', label: 'Hiểu' },
  { id: 'vd', label: 'Vận dụng' },
];

export const cellKey = (type: QType, level: Level) => `${type}:${level}`;
export const typeLabel = (t: QType) => QTYPES.find((q) => q.id === t)!.label;
export const levelLabel = (l: Level) => LEVELS.find((x) => x.id === l)!.label;

export interface MatrixRow {
  id: string;
  /** Chủ đề / chương / nội dung kiến thức */
  topic: string;
  /** Đơn vị kiến thức (bài, mạch nội dung) */
  unit: string;
  /** Yêu cầu cần đạt (đặc tả) */
  spec: string;
  /** Số câu theo từng ô (loại:mức) */
  cells: Record<string, number>;
  /** Tổng điểm của từng ô (loại:mức) khi ma trận ghi điểm riêng, vd bài tự luận 2,5 điểm; không có thì lấy số câu × điểm mỗi câu */
  cellPoints?: Record<string, number>;
}

export interface ExamMeta {
  /** Cơ quan chủ quản, vd "SỞ GIÁO DỤC VÀ ĐÀO TẠO ..." */
  agency: string;
  school: string;
  examName: string;
  schoolYear: string;
  subject: string;
  grade: string;
  /** Thời gian làm bài, phút */
  minutes: number;
  /** Mã đề hiển thị trên đề (bỏ trống thì không in) */
  code: string;
}

export interface ExamConfig {
  totalPoints: number;
  /** Điểm mỗi câu theo loại (câu đúng–sai tính cả câu 4 ý) */
  points: Record<QType, number>;
}

export interface Statement {
  text: string;
  correct: boolean;
}

/** Hình vẽ kèm câu hỏi: mô tả JSON (spec) và ảnh PNG đã vẽ sẵn (data URL) để xuất không cần máy chủ */
export interface Figure {
  spec: string;
  png?: string;
  /** tỉ lệ cao/rộng của ảnh */
  ratio?: number;
  /** bề rộng khi in, cm */
  widthCm: number;
}

export interface Question {
  id: string;
  rowId: string;
  type: QType;
  level: Level;
  stem: string;
  /** Trắc nghiệm nhiều lựa chọn: 4 phương án (không kèm A., B.) */
  options: string[];
  /** tn: "A"–"D"; tln: đáp số */
  answer: string;
  /** Đúng–sai: 4 ý */
  statements: Statement[];
  /** Hướng dẫn giải / thang điểm (tự luận), lời giải ngắn (các loại khác) */
  solution: string;
  points: number;
  figure?: Figure;
  /** Tranh minh họa tình huống thực tế (Gemini vẽ), đặt trước hình vẽ */
  scene?: Figure;
}

export interface ExamTemplate {
  id: string;
  name: string;
  description: string;
  /** hai-cot: cơ quan + trường bên trái, tên kỳ thi bên phải; mot-cot: tiêu đề giữa trang */
  header: 'hai-cot' | 'mot-cot';
  fontSize: number;
  marginCm: number;
  lineSpacing: number;
  showStudentLine: boolean;
  showCode: boolean;
  showPointsInSection: boolean;
  showEndNote: boolean;
  /** Cách xếp phương án trắc nghiệm: 0 = tự chọn theo độ dài */
  optionColumns: 0 | 1 | 2 | 4;
  /** Phần đáp án và hướng dẫn chấm đi kèm */
  includeKey: boolean;
  includeMatrix: boolean;
  includeSpec: boolean;
  footerText: string;
  showPageNumber: boolean;
  /** Lời dẫn đầu mỗi phần; dùng {from}, {to}, {n}, {points}, {perQuestion} */
  intro: Record<QType, string>;
  /** Tên phần; dùng {roman} */
  sectionTitle: Record<QType, string>;
}

export interface ExamDoc {
  version: 1;
  meta: ExamMeta;
  config: ExamConfig;
  orientation: string;
  rows: MatrixRow[];
  questions: Question[];
  template: ExamTemplate;
}

let counter = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const emptyRow = (): MatrixRow => ({ id: newId('r'), topic: '', unit: '', spec: '', cells: {} });

export const emptyQuestion = (rowId: string, type: QType, level: Level, points: number): Question => ({
  id: newId('q'),
  rowId,
  type,
  level,
  stem: '',
  options: type === 'tn' ? ['', '', '', ''] : [],
  answer: '',
  statements: type === 'ds' ? [0, 1, 2, 3].map(() => ({ text: '', correct: true })) : [],
  solution: '',
  points,
});

export const DEFAULT_META: ExamMeta = {
  agency: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  school: 'TRƯỜNG ................',
  examName: 'KIỂM TRA GIỮA HỌC KÌ I',
  schoolYear: '2026 – 2027',
  subject: 'Toán',
  grade: '8',
  minutes: 90,
  code: '',
};

export const DEFAULT_CONFIG: ExamConfig = {
  totalPoints: 10,
  points: { tn: 0.25, ds: 1, tln: 0.5, tl: 1 },
};

export const emptyDoc = (template: ExamTemplate): ExamDoc => ({
  version: 1,
  meta: { ...DEFAULT_META },
  config: { ...DEFAULT_CONFIG, points: { ...DEFAULT_CONFIG.points } },
  orientation: '',
  rows: [emptyRow()],
  questions: [],
  template: structuredClone(template),
});

// ---------- Thống kê ma trận ----------

export const cellCount = (row: MatrixRow, type: QType, level: Level) => row.cells[cellKey(type, level)] ?? 0;
export const rowTypeCount = (row: MatrixRow, type: QType) => LEVELS.reduce((s, l) => s + cellCount(row, type, l.id), 0);
export const rowTotal = (row: MatrixRow) => QTYPES.reduce((s, t) => s + rowTypeCount(row, t.id), 0);
export const matrixTypeCount = (rows: MatrixRow[], type: QType) => rows.reduce((s, r) => s + rowTypeCount(r, type), 0);
export const matrixLevelCount = (rows: MatrixRow[], level: Level) =>
  rows.reduce((s, r) => s + QTYPES.reduce((a, t) => a + cellCount(r, t.id, level), 0), 0);

/** Điểm của một ô ma trận: điểm ghi trong ma trận nếu có, không thì số câu × điểm mỗi câu */
export const cellPointsOf = (row: MatrixRow, type: QType, level: Level, config: ExamConfig) =>
  row.cellPoints?.[cellKey(type, level)] ?? cellCount(row, type, level) * config.points[type];
/** Điểm một câu của ô ma trận (chia đều cho số câu trong ô) */
export const perQuestionPoints = (row: MatrixRow, type: QType, level: Level, config: ExamConfig) => {
  const n = cellCount(row, type, level);
  const total = row.cellPoints?.[cellKey(type, level)];
  return total !== undefined && n > 0 ? roundPoints(total / n) : config.points[type];
};
export const typePoints = (rows: MatrixRow[], type: QType, config: ExamConfig) =>
  rows.reduce((s, r) => s + LEVELS.reduce((a, l) => a + cellPointsOf(r, type, l.id, config), 0), 0);

/** Điểm theo ma trận */
export const plannedPoints = (rows: MatrixRow[], config: ExamConfig) => QTYPES.reduce((s, t) => s + typePoints(rows, t.id, config), 0);

export const roundPoints = (n: number) => Math.round(n * 100) / 100;
export const formatPoints = (n: number) => String(roundPoints(n)).replace('.', ',');

/** Các ô cần câu hỏi: số có và số còn thiếu */
export interface Need {
  row: MatrixRow;
  type: QType;
  level: Level;
  need: number;
  have: number;
}
export function needs(doc: ExamDoc): Need[] {
  const out: Need[] = [];
  for (const row of doc.rows) {
    for (const t of QTYPES) {
      for (const l of LEVELS) {
        const need = cellCount(row, t.id, l.id);
        if (need <= 0) continue;
        const have = doc.questions.filter((q) => q.rowId === row.id && q.type === t.id && q.level === l.id).length;
        out.push({ row, type: t.id, level: l.id, need, have });
      }
    }
  }
  return out;
}

const TYPE_ORDER: Record<QType, number> = { tn: 0, ds: 1, tln: 2, tl: 3 };
const LEVEL_ORDER: Record<Level, number> = { biet: 0, hieu: 1, vd: 2 };

/** Câu hỏi sắp theo loại, rồi theo thứ tự hàng ma trận, rồi theo mức (dễ → khó) */
export function orderedQuestions(doc: ExamDoc): Question[] {
  const rowIndex = new Map(doc.rows.map((r, i) => [r.id, i]));
  return doc.questions
    .filter((q) => rowIndex.has(q.rowId))
    .map((q, i) => ({ q, i }))
    .sort(
      (a, b) =>
        TYPE_ORDER[a.q.type] - TYPE_ORDER[b.q.type] ||
        rowIndex.get(a.q.rowId)! - rowIndex.get(b.q.rowId)! ||
        LEVEL_ORDER[a.q.level] - LEVEL_ORDER[b.q.level] ||
        a.i - b.i,
    )
    .map((x) => x.q);
}

export const totalQuestionPoints = (questions: Question[]) => questions.reduce((s, q) => s + q.points, 0);

/** Đồng bộ điểm của câu với cấu hình khi đổi điểm mỗi loại */
export const applyPointsConfig = (questions: Question[], config: ExamConfig, rows: MatrixRow[] = []): Question[] =>
  questions.map((q) => {
    const row = rows.find((r) => r.id === q.rowId);
    return { ...q, points: row ? perQuestionPoints(row, q.type, q.level, config) : config.points[q.type] };
  });

export function questionComplete(q: Question): boolean {
  if (!q.stem.trim()) return false;
  if (q.type === 'tn') return q.options.length === 4 && q.options.every((o) => o.trim()) && /^[A-D]$/.test(q.answer);
  if (q.type === 'ds') return q.statements.length === 4 && q.statements.every((s) => s.text.trim());
  if (q.type === 'tln') return !!q.answer.trim();
  return !!q.solution.trim();
}
