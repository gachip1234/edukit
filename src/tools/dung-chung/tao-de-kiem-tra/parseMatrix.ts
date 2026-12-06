/**
 * Đọc ma trận / bản đặc tả từ bảng thô (xlsx, csv, bảng trong docx).
 * Ma trận thật mỗi nơi một kiểu (ô gộp, hai ba hàng tiêu đề), nên bộ đọc nhận cột theo chữ trong tiêu đề
 * và báo lại những gì đã nhận để giáo viên sửa trên bảng nếu cần.
 */
import { QTYPES, cellKey, newId, type ExamMeta, type Level, type MatrixRow, type QType } from './model';

export type Grid = string[][];

export interface ParseResult {
  rows: MatrixRow[];
  /** Những gì đã nhận ra, để hiện cho người dùng kiểm tra */
  notes: string[];
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();

const clean = (v: unknown) => (v == null ? '' : String(v).replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim());

function typeOf(h: string): QType | null {
  if (/nhieu lua chon|nhieu phuong an|tnkq|trac nghiem khach quan/.test(h)) return 'tn';
  if (/dung\s*[-–/]?\s*sai/.test(h)) return 'ds';
  if (/tra loi ngan/.test(h)) return 'tln';
  if (/tu luan|\btl\b/.test(h)) return 'tl';
  if (/trac nghiem/.test(h)) return 'tn';
  return null;
}

function levelOf(h: string): Level | null {
  if (/\bvan dung\b/.test(h)) return 'vd';
  if (/\bhieu\b/.test(h)) return 'hieu';
  if (/\bbiet\b/.test(h)) return 'biet';
  return null;
}

const IGNORE = /tong|ti le|ty le|%|diem so|so diem/;

const isIndexRow = (row: string[]) => {
  const cells = row.filter(Boolean);
  return cells.length >= 3 && cells.every((c) => /^\(?\d+\)?$/.test(c));
};

const headerWords = /(biet|hieu|van dung|nhieu lua chon|dung.?sai|tra loi ngan|tu luan|tnkq|chu de|noi dung|yeu cau)/;

/**
 * Điền ngang cho ô gộp: ô trống nhận chữ của ô bên trái tới khi gặp ô có chữ khác,
 * hoặc khi hàng phía trên bắt đầu một nhóm mới ở cột đó.
 */
function fillRight(row: string[], width: number, above: string[][]) {
  const out: string[] = [];
  let last = '';
  for (let c = 0; c < width; c++) {
    if (above.some((a) => a[c])) last = '';
    if (row[c]) last = row[c];
    out.push(last);
  }
  return out;
}

export function parseGrid(input: Grid): ParseResult {
  const notes: string[] = [];
  const grid = input.map((r) => r.map(clean)).filter((r) => r.some(Boolean));
  if (grid.length < 2) return { rows: [], notes: ['Không thấy bảng có từ hai hàng trở lên.'] };
  const width = Math.max(...grid.map((r) => r.length));
  grid.forEach((r) => {
    while (r.length < width) r.push('');
  });

  // Hàng đầu tiên của phần dữ liệu: hàng có số ở cột số câu, sau ít nhất một hàng tiêu đề
  let firstData = -1;
  for (let i = 1; i < grid.length; i++) {
    const before = grid.slice(0, i).map((r) => fold(r.join(' ')));
    if (!before.some((t) => headerWords.test(t))) continue;
    const row = grid[i];
    if (isIndexRow(row)) continue;
    const numeric = row.filter((c) => /^\d{1,2}(\s*\(.*\))?$/.test(c)).length;
    if (numeric >= 1 && row.some((c) => c.length > 3 && !/^\d/.test(c))) {
      firstData = i;
      break;
    }
    if (numeric >= 2) {
      firstData = i;
      break;
    }
  }
  if (firstData < 0) return { rows: [], notes: ['Không nhận ra hàng tiêu đề (cần các cột Biết/Hiểu/Vận dụng và loại câu hỏi).'] };

  const header = grid.slice(0, firstData).filter((r) => !isIndexRow(r));
  // Gộp tiêu đề nhiều hàng thành một chuỗi cho từng cột
  const filled = header.map((r, i) => (i < header.length - 1 ? fillRight(r, width, header.slice(0, i)) : r)).map((r) => r.map(fold));
  // Tiêu đề của cột: lấy từ hàng dưới cùng có nhắc tới loại câu / mức độ
  const bottomUp = <T,>(c: number, fn: (h: string) => T | null): T | null => {
    for (let i = filled.length - 1; i >= 0; i--) {
      const v = fn(filled[i][c]);
      if (v) return v;
    }
    return null;
  };
  const colText = Array.from({ length: width }, (_, c) => {
    const parts: string[] = [];
    for (const r of filled) if (r[c] && !parts.includes(r[c])) parts.push(r[c]);
    return parts.join(' ');
  });
  // Hàng giữa cũng có thể là ô gộp dọc: đọc thêm tiêu đề nhóm ở hàng trên cho cột có mức
  const countCols: { col: number; type: QType | null; level: Level }[] = [];
  const textCols: { col: number; text: string }[] = [];
  const ignored: string[] = [];
  for (let c = 0; c < width; c++) {
    const h = colText[c];
    const level = bottomUp(c, levelOf);
    if (IGNORE.test(h)) {
      if (h) ignored.push(header[0]?.[c] || h);
      continue;
    }
    if (level) countCols.push({ col: c, type: bottomUp(c, typeOf), level });
    else textCols.push({ col: c, text: h });
  }
  if (countCols.length === 0) return { rows: [], notes: ['Không có cột nào mang tiêu đề Biết / Hiểu / Vận dụng.'] };

  const untyped = countCols.filter((c) => !c.type);
  if (untyped.length > 0) {
    notes.push('Không thấy tên loại câu hỏi trên một số cột, tạm tính là trắc nghiệm nhiều lựa chọn. Sửa lại trên bảng nếu khác.');
  }

  // Cột chữ: chủ đề, đơn vị kiến thức, yêu cầu cần đạt
  const only = textCols.filter((t) => !/^(tt|stt|so tt)$/.test(t.text) && t.col < Math.min(...countCols.map((c) => c.col)) + 1);
  const pick = (re: RegExp, taken: Set<number>) => only.find((t) => re.test(t.text) && !taken.has(t.col))?.col ?? -1;
  const taken = new Set<number>();
  let specCol = pick(/yeu cau|dac ta|muc do danh gia|chuan kien thuc/, taken);
  if (specCol >= 0) taken.add(specCol);
  let unitCol = pick(/don vi kien thuc|noi dung.*don vi|bai|chu de con|noi dung kien thuc/, taken);
  if (unitCol >= 0) taken.add(unitCol);
  let topicCol = pick(/chu de|chuong|mach noi dung|noi dung|linh vuc/, taken);
  if (topicCol >= 0) taken.add(topicCol);
  const rest = only.filter((t) => !taken.has(t.col)).map((t) => t.col);
  if (topicCol < 0 && rest.length) topicCol = rest.shift()!;
  if (unitCol < 0 && rest.length) unitCol = rest.shift()!;
  if (specCol < 0 && rest.length) specCol = rest.shift()!;
  // Nếu chỉ có hai cột chữ mà đơn vị kiến thức trùng chủ đề thì giữ một
  if (unitCol === topicCol) unitCol = -1;

  const rows: MatrixRow[] = [];
  let topic = '';
  let unit = '';
  for (let i = firstData; i < grid.length; i++) {
    const r = grid[i];
    if (isIndexRow(r)) continue;
    const joined = fold(r.slice(0, Math.max(1, Math.min(...countCols.map((c) => c.col)))).join(' '));
    if (/^(tong|ti le|ty le|cong)\b/.test(joined) || /\b(tong cong|ti le %|ti le chung)\b/.test(joined)) break;
    const topicCell = topicCol >= 0 ? r[topicCol] : '';
    const unitCell = unitCol >= 0 ? r[unitCol] : '';
    const specCell = specCol >= 0 ? r[specCol] : '';
    if (topicCell) {
      topic = topicCell;
      unit = '';
    }
    if (unitCell) unit = unitCell;
    const cells: Record<string, number> = {};
    for (const { col, type, level } of countCols) {
      const m = r[col].match(/\d+/);
      const n = m ? parseInt(m[0], 10) : 0;
      if (n > 0 && n < 100) {
        const key = cellKey(type ?? 'tn', level);
        cells[key] = (cells[key] ?? 0) + n;
      }
    }
    const hasCount = Object.keys(cells).length > 0;
    if (!hasCount && !specCell) continue;
    rows.push({ id: newId('r'), topic, unit: unitCell || unit, spec: specCell, cells });
  }

  notes.unshift(
    `Nhận ${rows.length} hàng nội dung và ${countCols.length} cột số câu (${[...new Set(countCols.map((c) => c.type ?? 'tn'))]
      .map((t) => QTYPES.find((q) => q.id === t)!.short)
      .join(', ')}).`,
  );
  if (ignored.length) notes.push(`Bỏ qua cột tổng/tỉ lệ: ${[...new Set(ignored)].slice(0, 4).join(', ')}.`);
  if (specCol < 0) notes.push('Chưa thấy cột "Yêu cầu cần đạt". Hãy bổ sung đặc tả ở bước Ma trận để AI ra câu sát hơn.');
  return { rows, notes };
}

// ---------- Đọc tệp ----------

/** CSV: tự nhận dấu phẩy, chấm phẩy hoặc tab; có dấu ngoặc kép */
export function readCsv(text: string): Grid {
  const src = text.replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const out: Grid = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out;
}

export async function readXlsxGrids(file: File): Promise<{ name: string; grid: Grid }[]> {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = await readXlsxFile(file);
  return sheets.map((s: { sheet: string; data: unknown[][] }) => ({
    name: s.sheet,
    grid: s.data.map((r) => r.map((c) => (c instanceof Date ? c.toLocaleDateString('vi-VN') : clean(c)))),
  }));
}

export interface DocxContent {
  tables: Grid[];
  paragraphs: string[];
}

/** Đọc .docx: bảng (có xử lý ô gộp) và các đoạn văn */
export async function readDocx(file: File): Promise<DocxContent> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer });
  return htmlToContent(html);
}

export function htmlToContent(html: string): DocxContent {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const tables: Grid[] = [];
  doc.querySelectorAll('table').forEach((table) => {
    const grid: Grid = [];
    table.querySelectorAll('tr').forEach((tr, r) => {
      grid[r] = grid[r] ?? [];
      let c = 0;
      tr.querySelectorAll('td,th').forEach((td) => {
        // Bỏ qua các ô đã bị ô gộp dọc của hàng trên chiếm chỗ
        while (grid[r][c] !== undefined) c++;
        const colspan = Math.max(1, parseInt(td.getAttribute('colspan') || '1', 10));
        const rowspan = Math.max(1, parseInt(td.getAttribute('rowspan') || '1', 10));
        const text = clean(td.textContent);
        for (let k = 0; k < colspan; k++) {
          grid[r][c + k] = k === 0 ? text : '';
          for (let d = 1; d < rowspan; d++) {
            grid[r + d] = grid[r + d] ?? [];
            grid[r + d][c + k] = '';
          }
        }
        c += colspan;
      });
    });
    tables.push(grid.map((row) => Array.from(row, (v) => v ?? '')));
  });
  doc.querySelectorAll('table').forEach((t) => t.remove());
  const paragraphs = [...doc.querySelectorAll('p,li,h1,h2,h3,h4')].map((p) => clean(p.textContent)).filter(Boolean);
  return { tables, paragraphs };
}

/** Chọn bảng giống ma trận nhất: nhiều ô số và nhiều từ khóa tiêu đề */
export function bestTable(tables: Grid[]): Grid | null {
  let best: Grid | null = null;
  let score = 0;
  for (const t of tables) {
    const text = fold(t.slice(0, 5).map((r) => r.join(' ')).join(' '));
    const keywords = (text.match(/biet|hieu|van dung|nhieu lua chon|dung.?sai|tra loi ngan|tu luan|tnkq/g) ?? []).length;
    const nums = t.flat().filter((c) => /^\d{1,2}$/.test(clean(c))).length;
    const s = keywords * 5 + Math.min(nums, 40);
    if (keywords >= 2 && s > score) {
      best = t;
      score = s;
    }
  }
  return best;
}

/** Tìm thông tin đề (môn, lớp, thời gian, tên kỳ thi…) trong văn bản định hướng */
export function extractMeta(text: string): Partial<ExamMeta> {
  const out: Partial<ExamMeta> = {};
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const m = (re: RegExp) => text.match(re);
  const time = m(/th[ờơ]i gian(?: l[àa]m b[àa]i)?\s*[:\-–]?\s*(\d{2,3})\s*ph[úu]t/i);
  if (time) out.minutes = parseInt(time[1], 10);
  const grade = m(/l[ớo]p\s*[:\-–]?\s*(\d{1,2})\b/i);
  if (grade) out.grade = grade[1];
  const year = m(/n[ăa]m h[ọo]c\s*[:\-–]?\s*(\d{4}\s*[-–]\s*\d{4})/i);
  if (year) out.schoolYear = year[1].replace(/\s*[-–]\s*/, ' – ');
  const subject = m(/m[ôo]n(?: h[ọo]c)?\s*[:\-–]\s*([^\n,;()\-–|]{2,40})/i);
  if (subject) out.subject = subject[1].trim().replace(/\s+l[ớo]p.*$/i, '');
  const agency = lines.find((l) => /^(s[ởo]|ph[òo]ng)\s+(gi[áa]o d[ụu]c|gd)/i.test(l));
  if (agency) out.agency = agency.toUpperCase();
  const school = lines.find((l) => /^tr[ưu][ờo]ng\s+/i.test(l));
  if (school) out.school = school.toUpperCase();
  const exam = lines.find((l) => /(ki[ểe]m tra|kh[ảa]o s[áa]t|thi)\s+.*(h[ọo]c k[ìỳi]|gi[ữu]a|cu[ốo]i|th[ửu]|th[ưu][ờo]ng xuy[êe]n|15|45)/i.test(l) && l.length < 90);
  if (exam) out.examName = exam.replace(/^[-•\s]+/, '').toUpperCase();
  return out;
}

export const TEMPLATE_CSV = [
  'Chủ đề,Đơn vị kiến thức,Yêu cầu cần đạt,Nhiều lựa chọn - Biết,Nhiều lựa chọn - Hiểu,Nhiều lựa chọn - Vận dụng,Đúng sai - Biết,Đúng sai - Hiểu,Đúng sai - Vận dụng,Trả lời ngắn - Biết,Trả lời ngắn - Hiểu,Trả lời ngắn - Vận dụng,Tự luận - Biết,Tự luận - Hiểu,Tự luận - Vận dụng',
  'Số hữu tỉ,Các phép tính với số hữu tỉ,Thực hiện được các phép tính cộng trừ nhân chia số hữu tỉ; vận dụng giải bài toán thực tế,3,2,0,0,1,0,1,0,0,0,0,1',
  'Số hữu tỉ,Lũy thừa của số hữu tỉ,Nhận biết và tính được lũy thừa với số mũ tự nhiên,2,1,0,0,0,0,0,1,0,0,0,0',
  'Hình học,Tam giác bằng nhau,Chứng minh được hai tam giác bằng nhau; vận dụng vào bài toán chứng minh,1,1,0,0,0,1,0,0,0,0,1,1',
]
  .map((l) => l)
  .join('\r\n');
