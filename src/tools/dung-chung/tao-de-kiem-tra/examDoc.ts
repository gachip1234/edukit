/**
 * Dựng đề thành các "khối" (đoạn, bảng, ô gộp…) độc lập với định dạng đầu ra.
 * Cùng một danh sách khối được dùng cho bản xem trước, Word (.docx) và PDF nên ba nơi luôn giống nhau.
 */
import {
  LEVELS,
  QTYPES,
  cellCount,
  formatPoints,
  matrixLevelCount,
  matrixTypeCount,
  typePoints,
  orderedQuestions,
  plannedPoints,
  rowTotal,
  typeLabel,
  type ExamDoc,
  type QType,
  type Question,
} from './model';
import { toPlainMath } from './plainMath';

export interface Run {
  /** Văn bản; với công thức (math) là mã LaTeX */
  t: string;
  b?: boolean;
  i?: boolean;
  u?: boolean;
  math?: boolean;
  /** Công thức đứng riêng một dòng ($$…$$) */
  display?: boolean;
}
export type Align = 'left' | 'center' | 'right' | 'justify';

export interface Cell {
  t: string;
  span?: number;
  b?: boolean;
  align?: Align;
}

export type Block =
  | { k: 'p'; runs: Run[]; align?: Align; indent?: number; before?: number; after?: number; size?: number; keepNext?: boolean }
  | { k: 'cols'; left: Block[]; right: Block[]; widths: [number, number] }
  | { k: 'options'; items: Run[][]; cols: 1 | 2 | 4 }
  | { k: 'table'; rows: Cell[][]; widths: number[]; headRows: number; size: number }
  | { k: 'img'; src: string; widthCm: number; ratio: number }
  | { k: 'rule' }
  | { k: 'break' };

const r = (t: string, o: Partial<Run> = {}): Run => ({ t, ...o });

const MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\\\n])+?\$)/g;

/** Tách văn bản thành chữ thường, **chữ đậm** và công thức $…$ / $$…$$ (LaTeX) */
export function parseRuns(s: string, base: Partial<Run> = {}): Run[] {
  const out: Run[] = [];
  const plain = (text: string) => {
    for (const part of text.split(/(\*\*[^*]+\*\*)/g)) {
      if (!part) continue;
      const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
      const t = (bold ? part.slice(2, -2) : part).replace(/\\\$/g, '$');
      out.push(r(t, bold ? { ...base, b: true } : base));
    }
  };
  s.split(MATH_RE).forEach((part, i) => {
    if (i % 2 === 0) return plain(part);
    const display = part.startsWith('$$') || part.startsWith('\\[');
    const inner = part.startsWith('$$') ? part.slice(2, -2) : part.startsWith('$') ? part.slice(1, -1) : part.slice(2, -2);
    const latex = inner.trim();
    if (latex) out.push({ t: latex, math: true, display, b: base.b, i: base.i });
  });
  return out;
}

/** Công thức đứng riêng tách thành đoạn căn giữa; phần chữ trước và sau giữ ở đoạn riêng */
function paraSplit(runs: Run[], o: Partial<Extract<Block, { k: 'p' }>> = {}): Block[] {
  if (!runs.some((x) => x.display)) return [para(runs, o)];
  const out: Block[] = [];
  let cur: Run[] = [];
  let first = true;
  const flush = () => {
    if (cur.some((x) => x.t.trim())) out.push(para(cur, first ? o : { ...o, before: 0 }));
    if (cur.length) first = false;
    cur = [];
  };
  for (const x of runs) {
    if (x.display) {
      flush();
      out.push(para([x], { align: 'center', before: 3, after: 3, keepNext: o.keepNext }));
      first = false;
    } else cur.push(x);
  }
  flush();
  return out;
}

const para = (runs: Run[], o: Partial<Extract<Block, { k: 'p' }>> = {}): Block => ({ k: 'p', runs, ...o });
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

function header(doc: ExamDoc): Block[] {
  const { meta, template: t } = doc;
  const out: Block[] = [];
  const time = `Thời gian làm bài: ${meta.minutes} phút`;
  if (t.header === 'hai-cot') {
    const left: Block[] = [];
    if (meta.agency) left.push(para([r(meta.agency)], { align: 'center' }));
    if (meta.school) left.push(para([r(meta.school, { b: true })], { align: 'center' }));
    left.push(para([r('——————', { b: true })], { align: 'center' }));
    const right: Block[] = [
      para([r(meta.examName, { b: true })], { align: 'center' }),
      para([r(`NĂM HỌC ${meta.schoolYear}`, { b: true })], { align: 'center' }),
      para([r(`Môn: ${meta.subject}${meta.grade ? ` – Lớp ${meta.grade}` : ''}`)], { align: 'center' }),
      para([r(time, { i: true })], { align: 'center' }),
    ];
    out.push({ k: 'cols', left, right, widths: [42, 58] });
  } else {
    if (meta.agency) out.push(para([r(meta.agency)], { align: 'center' }));
    if (meta.school) out.push(para([r(meta.school, { b: true })], { align: 'center' }));
    out.push(para([r(meta.examName, { b: true })], { align: 'center', before: 8, size: 1.15 }));
    out.push(para([r(`Môn: ${meta.subject}${meta.grade ? ` – Lớp ${meta.grade}` : ''} – Năm học ${meta.schoolYear}`)], { align: 'center' }));
    out.push(para([r(time, { i: true })], { align: 'center' }));
  }
  if (t.showCode && meta.code.trim()) out.push(para([r(`Mã đề: ${meta.code}`, { b: true })], { align: 'right', before: 4 }));
  if (t.showStudentLine) {
    out.push(para([r('Họ và tên: ……………………………………   Lớp: ………   Số báo danh: ………')], { before: 8, after: 4 }));
  }
  out.push({ k: 'rule' });
  return out;
}

function optionColumns(q: Question, forced: 0 | 1 | 2 | 4): 1 | 2 | 4 {
  if (forced) return forced;
  const longest = Math.max(...q.options.map((o) => o.length));
  if (longest <= 16 && !q.options.some((o) => o.includes('\n'))) return 4;
  if (longest <= 42 && !q.options.some((o) => o.includes('\n'))) return 2;
  return 1;
}

function questionBlocks(doc: ExamDoc, q: Question, n: number): Block[] {
  const out: Block[] = [];
  const lines = q.stem.split(/\n+/).filter(Boolean);
  const label = q.type === 'tl' && doc.template.showPointsInSection ? `Câu ${n}. (${formatPoints(q.points)} điểm) ` : `Câu ${n}. `;
  lines.forEach((line, i) => {
    out.push(...paraSplit(i === 0 ? [r(label, { b: true }), ...parseRuns(line)] : parseRuns(line), { align: 'justify', before: i === 0 ? 4 : 0, keepNext: q.type !== 'tl' }));
  });
  if (q.scene?.png) out.push({ k: 'img', src: q.scene.png, widthCm: q.scene.widthCm, ratio: q.scene.ratio || 0.67 });
  if (q.figure?.png) out.push({ k: 'img', src: q.figure.png, widthCm: q.figure.widthCm, ratio: q.figure.ratio || 0.75 });
  if (q.type === 'tn') {
    out.push({ k: 'options', items: q.options.map((o, i) => [r(`${'ABCD'[i]}. `, { b: true }), ...parseRuns(o)]), cols: optionColumns(q, doc.template.optionColumns) });
  } else if (q.type === 'ds') {
    q.statements.forEach((s, i) => out.push(...paraSplit([r(`${'abcd'[i]}) `, { b: true }), ...parseRuns(s.text)], { indent: 0.6, align: 'justify' })));
  }
  return out;
}

export interface BuildParts {
  exam: boolean;
  key: boolean;
  matrix: boolean;
  spec: boolean;
}

export function sectionsOf(doc: ExamDoc) {
  const qs = orderedQuestions(doc);
  let n = 0;
  const sections: { type: QType; roman: string; questions: { q: Question; n: number }[] }[] = [];
  for (const t of QTYPES) {
    const items = qs.filter((q) => q.type === t.id).map((q) => ({ q, n: ++n }));
    if (items.length) sections.push({ type: t.id, roman: ROMAN[sections.length], questions: items });
  }
  return sections;
}

function examBlocks(doc: ExamDoc): Block[] {
  const t = doc.template;
  const out: Block[] = header(doc);
  const sections = sectionsOf(doc);
  if (sections.length === 0) out.push(para([r('(Chưa có câu hỏi nào. Quay lại bước Câu hỏi để tạo hoặc nhập câu.)', { i: true })], { align: 'center', before: 12 }));
  for (const s of sections) {
    const pts = s.questions.reduce((a, x) => a + x.q.points, 0);
    const vars = {
      roman: s.roman,
      from: s.questions[0].n,
      to: s.questions[s.questions.length - 1].n,
      n: s.questions.length,
      points: t.showPointsInSection ? `(${formatPoints(pts)} điểm)` : '',
      perQuestion: formatPoints(s.questions[0].q.points),
    };
    out.push(para([r(fill(t.sectionTitle[s.type], vars), { b: true })], { before: 8, keepNext: true }));
    const intro = fill(t.intro[s.type], vars).replace(/\s+/g, ' ').trim();
    if (intro) out.push(para([r(intro, { i: true })], { keepNext: true }));
    for (const { q, n } of s.questions) out.push(...questionBlocks(doc, q, n));
  }
  if (t.showEndNote) {
    out.push(para([r('——— HẾT ———', { b: true })], { align: 'center', before: 12 }));
    out.push(para([r('Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.', { i: true })], { align: 'center' }));
  }
  return out;
}

/** Ô bảng là chữ thường: công thức trong ô được đổi sang ký tự Unicode */
const cell = (t: string, o: Partial<Cell> = {}): Cell => ({ t: toPlainMath(t), ...o });

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

function keyBlocks(doc: ExamDoc): Block[] {
  const out: Block[] = [
    para([r('ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM', { b: true })], { align: 'center', size: 1.15 }),
    para([r(`${doc.meta.examName} – Môn ${doc.meta.subject}${doc.meta.grade ? ` ${doc.meta.grade}` : ''} – Năm học ${doc.meta.schoolYear}`, { i: true })], { align: 'center', after: 6 }),
  ];
  for (const s of sectionsOf(doc)) {
    const pts = s.questions.reduce((a, x) => a + x.q.points, 0);
    out.push(para([r(`PHẦN ${s.roman}. ${typeLabel(s.type)} (${formatPoints(pts)} điểm)`, { b: true })], { before: 8, keepNext: true }));
    if (s.type === 'tn') {
      for (const part of chunk(s.questions, 10)) {
        out.push({
          k: 'table',
          size: 11,
          headRows: 1,
          widths: [1.4, ...Array(10).fill(1)],
          rows: [
            [cell('Câu', { b: true, align: 'center' }), ...part.map((x) => cell(String(x.n), { b: true, align: 'center' })), ...Array(10 - part.length).fill(cell(''))],
            [cell('Đáp án', { b: true, align: 'center' }), ...part.map((x) => cell(x.q.answer, { align: 'center' })), ...Array(10 - part.length).fill(cell(''))],
          ],
        });
        out.push(para([r('')], { after: 2 }));
      }
      out.push(para([r(`Mỗi câu đúng được ${formatPoints(s.questions[0].q.points)} điểm.`, { i: true })]));
    } else if (s.type === 'ds') {
      out.push({
        k: 'table',
        size: 11,
        headRows: 1,
        widths: [1, 1, 1, 1, 1],
        rows: [
          ['Câu', 'a)', 'b)', 'c)', 'd)'].map((t) => cell(t, { b: true, align: 'center' })),
          ...s.questions.map((x) => [cell(String(x.n), { b: true, align: 'center' }), ...x.q.statements.map((st) => cell(st.correct ? 'Đúng' : 'Sai', { align: 'center' }))]),
        ],
      });
      if (s.questions[0].q.points === 1) {
        out.push(para([r('Điểm tối đa của mỗi câu là 1 điểm. Chọn đúng 1 ý được 0,1 điểm; đúng 2 ý được 0,25 điểm; đúng 3 ý được 0,5 điểm; đúng cả 4 ý được 1 điểm.', { i: true })], { before: 3 }));
      }
    } else if (s.type === 'tln') {
      out.push({
        k: 'table',
        size: 11,
        headRows: 1,
        widths: [1, 3],
        rows: [[cell('Câu', { b: true, align: 'center' }), cell('Đáp số', { b: true, align: 'center' })], ...s.questions.map((x) => [cell(String(x.n), { align: 'center' }), cell(x.q.answer, { align: 'center' })])],
      });
      out.push(para([r(`Mỗi câu đúng được ${formatPoints(s.questions[0].q.points)} điểm.`, { i: true })], { before: 3 }));
    } else {
      for (const { q, n } of s.questions) {
        out.push(para([r(`Câu ${n} (${formatPoints(q.points)} điểm)`, { b: true })], { before: 5, keepNext: true }));
        q.solution.split(/\n+/).filter(Boolean).forEach((l) => out.push(...paraSplit(parseRuns(l), { align: 'justify', indent: 0.4 })));
      }
    }
  }
  return out;
}

function matrixBlocks(doc: ExamDoc): Block[] {
  const types = QTYPES.filter((t) => matrixTypeCount(doc.rows, t.id) > 0);
  const out: Block[] = [para([r('MA TRẬN ĐỀ KIỂM TRA', { b: true })], { align: 'center', size: 1.15 }), para([r(`Môn ${doc.meta.subject}${doc.meta.grade ? ` – Lớp ${doc.meta.grade}` : ''} – ${doc.meta.examName}`, { i: true })], { align: 'center', after: 6 })];
  const head1: Cell[] = [cell('TT', { b: true, align: 'center' }), cell('Chủ đề / Đơn vị kiến thức', { b: true, align: 'center' })];
  const head2: Cell[] = [cell(''), cell('')];
  for (const t of types) {
    head1.push(cell(t.short, { b: true, span: 3, align: 'center' }));
    LEVELS.forEach((l) => head2.push(cell(l.label, { b: true, align: 'center' })));
  }
  head1.push(cell('Tổng', { b: true, align: 'center' }));
  head2.push(cell(''));
  const rows: Cell[][] = [head1, head2];
  doc.rows.forEach((row, i) => {
    const name = [row.topic, row.unit && row.unit !== row.topic ? row.unit : ''].filter(Boolean).join('\n');
    const line: Cell[] = [cell(String(i + 1), { align: 'center' }), cell(name)];
    for (const t of types) for (const l of LEVELS) line.push(cell(String(cellCount(row, t.id, l.id) || ''), { align: 'center' }));
    line.push(cell(String(rowTotal(row) || ''), { b: true, align: 'center' }));
    rows.push(line);
  });
  const total = (fn: (t: QType, l: (typeof LEVELS)[number]['id']) => number) => {
    const out: Cell[] = [];
    for (const t of types) for (const l of LEVELS) out.push(cell(String(fn(t.id, l.id) || ''), { align: 'center', b: true }));
    return out;
  };
  const sumTotal = doc.rows.reduce((a, x) => a + rowTotal(x), 0);
  rows.push([cell('Tổng số câu', { b: true, span: 2 }), ...total((t, l) => doc.rows.reduce((a, x) => a + cellCount(x, t, l), 0)), cell(String(sumTotal), { b: true, align: 'center' })]);
  const pts = plannedPoints(doc.rows, doc.config);
  rows.push([
    cell('Số điểm', { b: true, span: 2 }),
    ...types.map((t) => cell(formatPoints(typePoints(doc.rows, t.id, doc.config)), { b: true, span: 3, align: 'center' })),
    cell(formatPoints(pts), { b: true, align: 'center' }),
  ]);
  const totalQ = Math.max(1, sumTotal);
  rows.push([
    cell('Tỉ lệ Biết / Hiểu / Vận dụng', { b: true, span: 2 }),
    cell(LEVELS.map((l) => `${Math.round((matrixLevelCount(doc.rows, l.id) / totalQ) * 100)}%`).join(' / '), { span: types.length * 3 + 1, align: 'center' }),
  ]);
  out.push({ k: 'table', rows, widths: [0.6, 3.2, ...types.flatMap(() => [1, 1, 1]), 1], headRows: 2, size: 9.5 });
  return out;
}

function specBlocks(doc: ExamDoc): Block[] {
  const out: Block[] = [para([r('BẢN ĐẶC TẢ ĐỀ KIỂM TRA', { b: true })], { align: 'center', size: 1.15 }), para([r(`Môn ${doc.meta.subject}${doc.meta.grade ? ` – Lớp ${doc.meta.grade}` : ''} – ${doc.meta.examName}`, { i: true })], { align: 'center', after: 6 })];
  const head = ['TT', 'Chủ đề / Đơn vị kiến thức', 'Yêu cầu cần đạt', ...LEVELS.map((l) => l.label)].map((t) => cell(t, { b: true, align: 'center' }));
  const rows: Cell[][] = [head];
  doc.rows.forEach((row, i) => {
    const name = [row.topic, row.unit && row.unit !== row.topic ? row.unit : ''].filter(Boolean).join('\n');
    const line = [cell(String(i + 1), { align: 'center' }), cell(name), cell(row.spec || '')];
    for (const l of LEVELS) {
      const parts = QTYPES.map((t) => ({ t, n: cellCount(row, t.id, l.id) })).filter((x) => x.n > 0).map((x) => `${x.n} ${x.t.short.toLowerCase()}`);
      line.push(cell(parts.join('\n'), { align: 'center' }));
    }
    rows.push(line);
  });
  out.push({ k: 'table', rows, widths: [0.6, 2.4, 4.2, 1.3, 1.3, 1.3], headRows: 1, size: 10 });
  return out;
}

export function buildBlocks(doc: ExamDoc, parts: BuildParts = { exam: true, key: doc.template.includeKey, matrix: doc.template.includeMatrix, spec: doc.template.includeSpec }): Block[] {
  const groups: Block[][] = [];
  if (parts.exam) groups.push(examBlocks(doc));
  if (parts.key) groups.push(keyBlocks(doc));
  if (parts.matrix) groups.push(matrixBlocks(doc));
  if (parts.spec) groups.push(specBlocks(doc));
  const out: Block[] = [];
  groups.forEach((g, i) => {
    if (i > 0) out.push({ k: 'break' });
    out.push(...g);
  });
  return out;
}

/** Có công thức LaTeX trong đề không (để chỉ tải MathJax khi cần) */
export function hasMath(blocks: Block[]): boolean {
  const inRuns = (rs: Run[]) => rs.some((x) => x.math);
  return blocks.some((b) => (b.k === 'p' ? inRuns(b.runs) : b.k === 'cols' ? hasMath([...b.left, ...b.right]) : b.k === 'options' ? b.items.some(inRuns) : false));
}
