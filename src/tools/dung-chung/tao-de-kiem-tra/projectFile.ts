/** Lưu và mở tệp đề (.edukitde). Tệp do người dùng đưa vào nên kiểm tra kỹ từng trường. */
import { DEFAULT_CONFIG, DEFAULT_META, LEVELS, QTYPES, newId, type ExamDoc, type ExamMeta, type MatrixRow, type Question, type Figure } from './model';
import { BUILTIN_TEMPLATES, normalizeTemplate } from './templates';

const APP_NAME = 'EduKit Exam';
export const PROJECT_EXT = '.edukitde';

export const serializeExam = (doc: ExamDoc) => JSON.stringify({ appName: APP_NAME, ...doc }, null, 2);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const LONG = 20000;

function figureOf(v: unknown): { figure?: Figure } {
  if (!isRecord(v) || typeof v.spec !== 'string') return {};
  const png = typeof v.png === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v.png) && v.png.length < 6_000_000 ? v.png : undefined;
  return { figure: { spec: v.spec.slice(0, 6000), png, ratio: num(v.ratio, 0.2, 3, 0.75), widthCm: num(v.widthCm, 2, 17, 8) } };
}

export function parseExam(raw: string): ExamDoc {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('Tệp không đọc được. Hãy chọn đúng tệp đề .edukitde do EduKit lưu.');
  }
  if (!isRecord(data) || data.appName !== APP_NAME) throw new Error('Đây không phải tệp đề của EduKit.');

  const m = isRecord(data.meta) ? data.meta : {};
  const meta: ExamMeta = {
    agency: text(m.agency, 120, DEFAULT_META.agency),
    school: text(m.school, 120, DEFAULT_META.school),
    examName: text(m.examName, 160, DEFAULT_META.examName),
    schoolYear: text(m.schoolYear, 30, DEFAULT_META.schoolYear),
    subject: text(m.subject, 60, DEFAULT_META.subject),
    grade: text(m.grade, 10, DEFAULT_META.grade),
    minutes: Math.round(num(m.minutes, 5, 300, DEFAULT_META.minutes)),
    code: text(m.code, 12),
  };

  const c = isRecord(data.config) ? data.config : {};
  const p = isRecord(c.points) ? c.points : {};
  const config = {
    totalPoints: num(c.totalPoints, 1, 100, DEFAULT_CONFIG.totalPoints),
    points: Object.fromEntries(QTYPES.map((t) => [t.id, num(p[t.id], 0, 20, DEFAULT_CONFIG.points[t.id])])) as ExamDoc['config']['points'],
  };

  const rows: MatrixRow[] = (Array.isArray(data.rows) ? data.rows : []).slice(0, 200).filter(isRecord).map((r) => {
    const cells: Record<string, number> = {};
    if (isRecord(r.cells)) {
      for (const t of QTYPES) {
        for (const l of LEVELS) {
          const key = `${t.id}:${l.id}`;
          const n = num(r.cells[key], 0, 50, 0);
          if (n > 0) cells[key] = Math.round(n);
        }
      }
    }
    let cellPoints: Record<string, number> | undefined;
    if (isRecord(r.cellPoints)) {
      for (const t of QTYPES) {
        for (const l of LEVELS) {
          const key = `${t.id}:${l.id}`;
          const v = r.cellPoints[key];
          if (cells[key] && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100) (cellPoints ??= {})[key] = Math.round(v * 100) / 100;
        }
      }
    }
    return { id: text(r.id, 40) || newId('r'), topic: text(r.topic, 300), unit: text(r.unit, 300), spec: text(r.spec, 2000), cells, ...(cellPoints ? { cellPoints } : {}) };
  });
  const rowIds = new Set(rows.map((r) => r.id));

  const questions: Question[] = (Array.isArray(data.questions) ? data.questions : [])
    .slice(0, 500)
    .filter(isRecord)
    .flatMap((q) => {
      const type = QTYPES.find((t) => t.id === q.type)?.id;
      const level = LEVELS.find((l) => l.id === q.level)?.id;
      const rowId = text(q.rowId, 40);
      if (!type || !level || !rowIds.has(rowId)) return [];
      const options = Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => text(o, 1000)) : [];
      const statements = (Array.isArray(q.statements) ? q.statements : []).slice(0, 4).filter(isRecord).map((s) => ({ text: text(s.text, 1000), correct: s.correct === true }));
      return [
        {
          id: text(q.id, 40) || newId('q'),
          rowId,
          type,
          level,
          stem: text(q.stem, LONG),
          options: type === 'tn' ? [...options, '', '', '', ''].slice(0, 4) : [],
          answer: text(q.answer, 200),
          statements: type === 'ds' ? [...statements, ...Array(4).fill({ text: '', correct: true })].slice(0, 4) : [],
          solution: text(q.solution, LONG),
          points: num(q.points, 0, 20, config.points[type]),
          ...figureOf(q.figure),
          ...(figureOf(q.scene).figure ? { scene: figureOf(q.scene).figure } : {}),
        },
      ];
    });

  const template = normalizeTemplate(isRecord(data.template) ? (data.template as never) : BUILTIN_TEMPLATES[0]);
  return { version: 1, meta, config, orientation: text(data.orientation, 6000), rows, questions, template };
}
