/** Công cụ Tạo đề kiểm tra: ma trận + đặc tả + định hướng → đề Word/PDF. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Download, FileDown, FileText, FileUp, FolderOpen, House, Plus, Save, Trash2 } from 'lucide-react';
import { subjectHref } from '../../../app/router';
import { downloadBlob } from '../../toan/hinh-khong-gian/exportImage';
import {
  LEVELS,
  cellCount,
  QTYPES,
  applyPointsConfig,
  cellKey,
  emptyDoc,
  emptyRow,
  formatPoints,
  matrixTypeCount,
  needs,
  newId,
  orderedQuestions,
  plannedPoints,
  questionComplete,
  roundPoints,
  rowTotal,
  totalQuestionPoints,
  type ExamDoc,
  type ExamMeta,
  type ExamTemplate,
  type QType,
} from './model';
import { BUILTIN_TEMPLATES, loadCustomTemplates, normalizeTemplate, saveCustomTemplates } from './templates';
import { TEMPLATE_CSV, allocateEssayPoints, extractMeta, parseDocxTables, parseGrid, readCsv, readDocx, readXlsxGrids } from './parseMatrix';
import { buildBlocks, hasMath } from './examDoc';
import { useMathEngine } from './useMath';
import { Preview } from './Preview';
import { QuestionsStep } from './QuestionsStep';
import { PROJECT_EXT, parseExam, serializeExam } from './projectFile';
import { areaCls, btnCls, cardCls, inputCls, primaryCls } from './ui';

const STORAGE = 'edukit_exam_doc';
const STEPS = ['Thông tin', 'Ma trận', 'Câu hỏi', 'Trình bày và xuất'] as const;

function loadSaved(): ExamDoc {
  try {
    const raw = localStorage.getItem(STORAGE);
    if (raw) return parseExam(raw);
  } catch {
    /* bỏ qua, bắt đầu đề mới */
  }
  return emptyDoc(BUILTIN_TEMPLATES[0]);
}

const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className }) => (
  <label className={`flex flex-col gap-1 text-xs font-semibold text-slate-600 ${className ?? ''}`}>
    {label}
    {children}
  </label>
);

const Toggle: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 min-h-10 text-sm text-slate-800">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5" />
    {label}
  </label>
);

export const ExamApp: React.FC = () => {
  const [doc, setDocState] = useState<ExamDoc>(loadSaved);
  const [step, setStep] = useState(0);
  const [toast, setToast] = useState<{ text: string; error?: boolean; id: number } | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [undoRows, setUndoRows] = useState<ExamDoc['rows'] | null>(null);
  const [busy, setBusy] = useState<'docx' | 'pdf' | 'import' | null>(null);
  const [custom, setCustom] = useState<ExamTemplate[]>(loadCustomTemplates);
  const matrixFile = useRef<HTMLInputElement>(null);
  const orientFile = useRef<HTMLInputElement>(null);
  const projectFile = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const notify = (text: string, error = false) => setToast({ text, error, id: Date.now() });
  const setDoc = (update: (d: ExamDoc) => ExamDoc) => setDocState(update);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Tự lưu vào trình duyệt
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE, serializeExam(doc));
      } catch {
        /* bộ nhớ đầy hoặc bị chặn */
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [doc]);

  const meta = (patch: Partial<ExamMeta>) => setDoc((d) => ({ ...d, meta: { ...d.meta, ...patch } }));
  const tpl = (patch: Partial<ExamTemplate>) => setDoc((d) => ({ ...d, template: { ...d.template, ...patch } }));

  // ---------- Nạp tệp ----------
  const importMatrix = async (file: File) => {
    setBusy('import');
    try {
      const name = file.name.toLowerCase();
      let result;
      let paragraphs: string[] = [];
      if (name.endsWith('.csv') || name.endsWith('.txt')) {
        result = parseGrid(readCsv(await file.text()));
      } else if (name.endsWith('.xlsx')) {
        const sheets = await readXlsxGrids(file);
        for (const s of sheets) {
          const r = parseGrid(s.grid);
          if (r.rows.length > 0) {
            result = r;
            result.notes.unshift(`Đọc từ trang tính "${s.name}".`);
            break;
          }
        }
        result ??= { rows: [], notes: ['Không trang tính nào có dạng ma trận (cần cột Biết/Hiểu/Vận dụng và loại câu hỏi).'] };
      } else if (name.endsWith('.docx')) {
        const content = await readDocx(file);
        paragraphs = content.paragraphs;
        result = parseDocxTables(content.tables);
      } else {
        throw new Error('Chỉ nhận tệp .xlsx, .csv hoặc .docx.');
      }
      allocateEssayPoints(result, doc.config);
      setNotes(result.notes);
      if (result.rows.length === 0) {
        notify('Chưa đọc được ma trận. Xem ghi chú bên dưới hoặc dùng tệp CSV mẫu.', true);
        return;
      }
      const found = paragraphs.length ? extractMeta(paragraphs.join('\n')) : {};
      setUndoRows(doc.rows);
      setDoc((d) => ({ ...d, rows: result.rows, questions: [], meta: { ...d.meta, ...found } }));
      notify(`Đã nạp ${result.rows.length} hàng ma trận. Kiểm tra lại số câu và yêu cầu cần đạt.`);
    } catch (e) {
      notify((e as Error).message || 'Không đọc được tệp.', true);
    } finally {
      setBusy(null);
    }
  };

  const importOrientation = async (file: File) => {
    try {
      const name = file.name.toLowerCase();
      let text = '';
      if (name.endsWith('.docx')) {
        const c = await readDocx(file);
        text = [...c.paragraphs, ...c.tables.flatMap((t) => t.map((r) => r.filter(Boolean).join(' | ')))].join('\n');
      } else if (name.endsWith('.txt') || name.endsWith('.md')) text = await file.text();
      else throw new Error('Chỉ nhận tệp .docx hoặc .txt.');
      const found = extractMeta(text);
      setDoc((d) => ({ ...d, orientation: text.slice(0, 6000), meta: { ...d.meta, ...found } }));
      const keys = Object.keys(found);
      notify(keys.length ? `Đã nạp định hướng và điền ${keys.length} mục trên đầu đề. Kiểm tra lại bên dưới.` : 'Đã nạp định hướng. Chưa tự nhận được thông tin đầu đề, hãy điền tay.');
    } catch (e) {
      notify((e as Error).message || 'Không đọc được tệp.', true);
    }
  };

  const downloadTemplateCsv = () => downloadBlob(new Blob(['﻿' + TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }), 'ma-tran-mau.csv');

  // ---------- Ma trận ----------
  const setCell = (rowId: string, type: QType, level: (typeof LEVELS)[number]['id'], n: number) =>
    setDoc((d) => ({
      ...d,
      rows: d.rows.map((r) => {
        if (r.id !== rowId) return r;
        const cells = { ...r.cells };
        const v = Math.max(0, Math.min(50, Math.round(n) || 0));
        if (v > 0) cells[cellKey(type, level)] = v;
        else delete cells[cellKey(type, level)];
        // đổi số câu thì điểm ghi trong ma trận của ô này không còn đúng, quay về điểm mỗi câu
        const cellPoints = r.cellPoints ? { ...r.cellPoints } : undefined;
        if (cellPoints) delete cellPoints[cellKey(type, level)];
        return { ...r, cells, cellPoints };
      }),
    }));
  const setRow = (rowId: string, patch: Partial<{ topic: string; unit: string; spec: string }>) => setDoc((d) => ({ ...d, rows: d.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }));
  const setPoints = (type: QType, v: number) =>
    setDoc((d) => {
      const config = { ...d.config, points: { ...d.config.points, [type]: Math.max(0, Math.min(20, v)) } };
      return { ...d, config, questions: applyPointsConfig(d.questions, config, d.rows) };
    });
  const planned = plannedPoints(doc.rows, doc.config);
  /** Chia lại điểm tự luận để tổng đúng bằng tổng điểm của đề */
  const balanceEssay = () => {
    // chỉ chia cho các ô chưa có điểm ghi sẵn trong ma trận
    const nTl = doc.rows.reduce((a, r) => a + LEVELS.reduce((b, l) => b + (r.cellPoints?.[cellKey('tl', l.id)] === undefined ? cellCount(r, 'tl', l.id) : 0), 0), 0);
    if (!nTl) return notify('Điểm tự luận đã lấy theo ma trận hoặc ma trận không có câu tự luận.', true);
    const others = planned - nTl * doc.config.points.tl;
    const each = roundPoints((doc.config.totalPoints - others) / nTl);
    if (each <= 0) return notify('Điểm các phần trắc nghiệm đã vượt tổng điểm, hãy giảm điểm mỗi câu.', true);
    setPoints('tl', each);
  };

  // ---------- Xuất ----------
  const blocks = useMemo(() => buildBlocks(doc), [doc]);
  const engine = useMathEngine(step === 3 && hasMath(blocks));
  const asked = needs(doc);
  const missing = asked.reduce((s, n) => s + Math.max(0, n.need - n.have), 0);
  const incomplete = orderedQuestions(doc).filter((q) => !questionComplete(q)).length;
  const actualPoints = totalQuestionPoints(orderedQuestions(doc));
  const warnings: string[] = [];
  if (orderedQuestions(doc).length === 0) warnings.push('Đề chưa có câu hỏi nào.');
  if (orderedQuestions(doc).length > 0 && !orderedQuestions(doc).some((q) => q.type === 'tl')) warnings.push('Đề chưa có phần Tự luận. Thêm câu tự luận ở ma trận (cột Tự luận) rồi tạo câu ở bước Câu hỏi.');
  if (missing > 0) warnings.push(`Còn thiếu ${missing} câu so với ma trận.`);
  if (incomplete > 0) warnings.push(`${incomplete} câu chưa đủ nội dung (thiếu phương án, đáp án hoặc lời giải).`);
  if (orderedQuestions(doc).length > 0 && Math.abs(actualPoints - doc.config.totalPoints) > 0.001) warnings.push(`Tổng điểm các câu là ${formatPoints(actualPoints)}, khác ${formatPoints(doc.config.totalPoints)} điểm của đề.`);

  const fileBase = () => `de-${doc.meta.subject || 'kiem-tra'}-${doc.meta.grade}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const exportAs = async (kind: 'docx' | 'pdf') => {
    setBusy(kind);
    try {
      const blob = kind === 'docx' ? await (await import('./exportDocx')).buildDocx(doc) : await (await import('./exportPdf')).buildPdf(doc);
      downloadBlob(blob, `${fileBase()}.${kind}`);
      notify(kind === 'docx' ? 'Đã tải tệp Word (.docx).' : 'Đã tải tệp PDF.');
    } catch (e) {
      notify((e as Error).message || 'Không tạo được tệp.', true);
    } finally {
      setBusy(null);
    }
  };

  const saveProject = () => {
    downloadBlob(new Blob([serializeExam(doc)], { type: 'application/json' }), `${fileBase()}${PROJECT_EXT}`);
    notify(`Đã tải tệp ${PROJECT_EXT} về máy.`);
  };
  const openProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      setDocState(parseExam(await f.text()));
      notify(`Đã mở: ${f.name}`);
    } catch (err) {
      notify((err as Error).message, true);
    }
  };
  const newExam = () => {
    setDocState(emptyDoc(doc.template));
    setNotes([]);
    setStep(0);
    notify('Đã bắt đầu đề mới (giữ mẫu trình bày).');
  };

  // ---------- Mẫu ----------
  const templates = [...BUILTIN_TEMPLATES, ...custom];
  const pickTemplate = (t: ExamTemplate) => setDoc((d) => ({ ...d, template: structuredClone(normalizeTemplate(t)) }));
  const saveAsMine = () => {
    const name = window.prompt('Đặt tên cho mẫu của bạn', doc.template.name.replace(/ \(của tôi\)$/, '') + ' (của tôi)');
    if (!name?.trim()) return;
    const mine: ExamTemplate = { ...structuredClone(doc.template), id: newId('t'), name: name.trim().slice(0, 60) };
    const next = [...custom, mine];
    setCustom(next);
    saveCustomTemplates(next);
    setDoc((d) => ({ ...d, template: mine }));
    notify('Đã lưu mẫu. Mẫu nằm trong trình duyệt này.');
  };
  const removeMine = (id: string) => {
    const next = custom.filter((t) => t.id !== id);
    setCustom(next);
    saveCustomTemplates(next);
  };

  const t = doc.template;
  const stepButton = (i: number) => (
    <button key={i} type="button" onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined} className={`shrink-0 h-11 px-4 rounded-xl text-sm font-semibold flex items-center gap-2 ${step === i ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
      <span className={`w-6 h-6 rounded-full text-xs flex items-center justify-center ${step === i ? 'bg-white text-blue-700' : 'bg-slate-200 text-slate-700'}`}>{i + 1}</span>
      {STEPS[i]}
    </button>
  );

  return (
    <div className="flex flex-col w-full overflow-hidden bg-slate-50" style={{ height: 'var(--app-h, 100%)' }}>
      <header className="shrink-0 h-14 px-2 md:px-4 flex items-center gap-1.5 md:gap-2 border-b border-slate-200 bg-white">
        <a href={subjectHref('dung-chung')} title="Về danh sách công cụ dùng chung" aria-label="Về danh sách công cụ dùng chung" className="w-10 h-10 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center">
          <House className="w-5 h-5" />
        </a>
        <span className="hidden md:inline text-sm text-blue-700 px-1">Dùng chung /</span>
        <h1 className="text-sm md:text-base font-bold text-slate-900 truncate">Tạo đề kiểm tra</h1>
        <span className="flex-1" />
        <button type="button" onClick={newExam} className={btnCls} title="Bắt đầu đề mới"><Plus className="w-4 h-4" /><span className="hidden lg:inline">Đề mới</span></button>
        <button type="button" onClick={() => projectFile.current?.click()} className={btnCls} title={`Mở tệp ${PROJECT_EXT}`} aria-label="Mở tệp đề"><FolderOpen className="w-4 h-4" /><span className="hidden lg:inline">Mở</span></button>
        <button type="button" onClick={saveProject} className={btnCls} title={`Lưu tệp ${PROJECT_EXT}`} aria-label="Lưu tệp đề"><Save className="w-4 h-4" /><span className="hidden lg:inline">Lưu</span></button>
      </header>

      <nav aria-label="Các bước" className="shrink-0 flex gap-1 p-2 overflow-x-auto bg-white border-b border-slate-200 no-scrollbar">
        {STEPS.map((_, i) => stepButton(i))}
      </nav>

      <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[1120px] mx-auto px-3 md:px-6 py-4 flex flex-col gap-4">
          {step === 0 && (
            <>
              <section className={`${cardCls} flex flex-col gap-4`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-56">
                    <h2 className="text-lg font-bold text-slate-900">Thông tin đầu đề</h2>
                    <p className="text-sm text-slate-600">Hiện trên đầu đề thi. Có thể nạp tệp định hướng (.docx/.txt) để tự điền.</p>
                  </div>
                  <button type="button" onClick={() => orientFile.current?.click()} className={btnCls}><FileUp className="w-4 h-4" /> Nạp định hướng</button>
                </div>
                <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
                  <Field label="Cơ quan chủ quản"><input value={doc.meta.agency} onChange={(e) => meta({ agency: e.target.value })} className={inputCls} /></Field>
                  <Field label="Trường"><input value={doc.meta.school} onChange={(e) => meta({ school: e.target.value })} className={inputCls} /></Field>
                  <Field label="Tên kỳ kiểm tra"><input value={doc.meta.examName} onChange={(e) => meta({ examName: e.target.value })} className={inputCls} /></Field>
                  <Field label="Năm học"><input value={doc.meta.schoolYear} onChange={(e) => meta({ schoolYear: e.target.value })} className={inputCls} /></Field>
                  <Field label="Môn"><input value={doc.meta.subject} onChange={(e) => meta({ subject: e.target.value })} className={inputCls} /></Field>
                  <Field label="Lớp"><input value={doc.meta.grade} onChange={(e) => meta({ grade: e.target.value })} className={inputCls} /></Field>
                  <Field label="Thời gian (phút)"><input type="number" min={5} max={300} value={doc.meta.minutes} onChange={(e) => meta({ minutes: Math.max(5, Math.min(300, Number(e.target.value) || 45)) })} className={inputCls} /></Field>
                  <Field label="Mã đề (không bắt buộc)"><input value={doc.meta.code} onChange={(e) => meta({ code: e.target.value })} className={inputCls} /></Field>
                </div>
              </section>
              <section className={`${cardCls} flex flex-col gap-2`}>
                <h2 className="text-lg font-bold text-slate-900">Định hướng của bài kiểm tra</h2>
                <p className="text-sm text-slate-600">Mục tiêu, phạm vi kiến thức, phong cách ra đề, lưu ý cho AI (ví dụ: ưu tiên bài toán thực tế, tránh mẹo tính nhanh). Nội dung này được gửi kèm khi AI sinh câu hỏi.</p>
                <textarea value={doc.orientation} onChange={(e) => setDoc((d) => ({ ...d, orientation: e.target.value.slice(0, 6000) }))} rows={7} className={areaCls} placeholder="Ví dụ: Kiểm tra giữa kì I, nội dung chương 1–2. Đề phân hóa, 60% biết–hiểu, 40% vận dụng. Ưu tiên tình huống thực tế gần gũi học sinh." />
              </section>
            </>
          )}

          {step === 1 && (
            <>
              <section className={`${cardCls} flex flex-col gap-3`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-56">
                    <h2 className="text-lg font-bold text-slate-900">Ma trận và bản đặc tả</h2>
                    <p className="text-sm text-slate-600">Nạp tệp Excel/CSV/Word hoặc nhập trực tiếp trên bảng. Mỗi hàng là một đơn vị kiến thức, các ô là số câu theo loại và mức độ.</p>
                  </div>
                  <button type="button" onClick={() => matrixFile.current?.click()} disabled={busy === 'import'} className={primaryCls}><FileUp className="w-4 h-4" /> {busy === 'import' ? 'Đang đọc…' : 'Nạp ma trận'}</button>
                  <button type="button" onClick={downloadTemplateCsv} className={btnCls}><Download className="w-4 h-4" /> Tệp CSV mẫu</button>
                </div>
                {notes.length > 0 && (
                  <div role="status" className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-sm text-blue-900 flex flex-col gap-1">
                    {notes.map((n, i) => <p key={i}>{n}</p>)}
                    {undoRows && <button type="button" onClick={() => { setDoc((d) => ({ ...d, rows: undoRows })); setUndoRows(null); setNotes([]); }} className="self-start text-blue-800 font-semibold underline">Hoàn tác lần nạp này</button>}
                  </div>
                )}
              </section>

              <section className={`${cardCls} overflow-x-auto`}>
                <table className="w-full min-w-[980px] text-sm border-separate border-spacing-0">
                  <thead>
                    <tr className="text-xs text-slate-600">
                      <th rowSpan={2} className="text-left p-1.5 w-10">TT</th>
                      <th rowSpan={2} className="text-left p-1.5 min-w-40">Chủ đề / Đơn vị</th>
                      <th rowSpan={2} className="text-left p-1.5 min-w-52">Yêu cầu cần đạt</th>
                      {QTYPES.map((q) => <th key={q.id} colSpan={3} className="p-1.5 text-center border-l border-slate-200">{q.short}</th>)}
                      <th rowSpan={2} className="p-1.5 w-12">Tổng</th>
                      <th rowSpan={2} className="w-9" />
                    </tr>
                    <tr className="text-[11px] text-slate-500">
                      {QTYPES.flatMap((q) => LEVELS.map((l, i) => <th key={q.id + l.id} className={`p-1 text-center font-medium ${i === 0 ? 'border-l border-slate-200' : ''}`}>{l.label === 'Vận dụng' ? 'VD' : l.label}</th>))}
                    </tr>
                  </thead>
                  <tbody>
                    {doc.rows.map((row, i) => (
                      <tr key={row.id} className="align-top">
                        <td className="p-1.5 text-slate-500 font-semibold">{i + 1}</td>
                        <td className="p-1 flex flex-col gap-1">
                          <input value={row.topic} onChange={(e) => setRow(row.id, { topic: e.target.value })} placeholder="Chủ đề" aria-label={`Chủ đề hàng ${i + 1}`} className={inputCls} />
                          <input value={row.unit} onChange={(e) => setRow(row.id, { unit: e.target.value })} placeholder="Đơn vị kiến thức" aria-label={`Đơn vị kiến thức hàng ${i + 1}`} className={inputCls} />
                        </td>
                        <td className="p-1"><textarea value={row.spec} onChange={(e) => setRow(row.id, { spec: e.target.value })} rows={3} placeholder="Học sinh cần làm được gì" aria-label={`Yêu cầu cần đạt hàng ${i + 1}`} className={areaCls} /></td>
                        {QTYPES.flatMap((q) => LEVELS.map((l, k) => (
                          <td key={q.id + l.id} className={`p-0.5 ${k === 0 ? 'border-l border-slate-200' : ''}`}>
                            <input type="number" min={0} max={50} value={row.cells[cellKey(q.id, l.id)] ?? ''} onChange={(e) => setCell(row.id, q.id, l.id, Number(e.target.value))} aria-label={`${q.short}, ${l.label}, hàng ${i + 1}`} className="w-11 h-10 text-center rounded-lg border border-slate-300 bg-white text-sm text-slate-900" />
                          </td>
                        )))}
                        <td className="p-1.5 text-center font-bold text-slate-800">{rowTotal(row) || ''}</td>
                        <td className="p-0.5"><button type="button" onClick={() => setDoc((d) => ({ ...d, rows: d.rows.filter((r) => r.id !== row.id), questions: d.questions.filter((q) => q.rowId !== row.id) }))} aria-label={`Xóa hàng ${i + 1}`} title="Xóa hàng (kèm các câu của hàng)" className="w-9 h-9 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button></td>
                      </tr>
                    ))}
                    <tr className="font-bold text-slate-900">
                      <td colSpan={3} className="p-1.5 text-right">Tổng số câu</td>
                      {QTYPES.flatMap((q) => LEVELS.map((l) => <td key={q.id + l.id} className="p-1.5 text-center">{doc.rows.reduce((s, r) => s + (r.cells[cellKey(q.id, l.id)] ?? 0), 0) || ''}</td>))}
                      <td className="p-1.5 text-center">{doc.rows.reduce((s, r) => s + rowTotal(r), 0)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
                <button type="button" onClick={() => setDoc((d) => ({ ...d, rows: [...d.rows, emptyRow()] }))} className={`${btnCls} mt-3`}><Plus className="w-4 h-4" /> Thêm hàng</button>
              </section>

              <section className={`${cardCls} flex flex-col gap-3`}>
                <h2 className="text-lg font-bold text-slate-900">Thang điểm</h2>
                <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
                  <Field label="Tổng điểm của đề"><input type="number" min={1} max={100} step={0.5} value={doc.config.totalPoints} onChange={(e) => setDoc((d) => ({ ...d, config: { ...d.config, totalPoints: Math.max(1, Number(e.target.value) || 10) } }))} className={inputCls} /></Field>
                  {QTYPES.map((q) => (
                    <Field key={q.id} label={`Điểm mỗi câu ${q.short.toLowerCase()}`}><input type="number" min={0} max={20} step={0.05} value={doc.config.points[q.id]} onChange={(e) => setPoints(q.id, Number(e.target.value) || 0)} className={inputCls} /></Field>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className={`font-bold ${Math.abs(planned - doc.config.totalPoints) < 0.001 ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {Math.abs(planned - doc.config.totalPoints) < 0.001 ? <Check className="inline w-4 h-4 mr-1" /> : <AlertTriangle className="inline w-4 h-4 mr-1" />}
                    Điểm theo ma trận: {formatPoints(planned)} / {formatPoints(doc.config.totalPoints)}
                  </span>
                  <button type="button" onClick={balanceEssay} className={btnCls}>Chia lại điểm tự luận cho đủ tổng</button>
                </div>
                {matrixTypeCount(doc.rows, 'tl') === 0 && (
                  <p role="status" className="text-sm font-semibold text-amber-700"><AlertTriangle className="inline w-4 h-4 mr-1" />Ma trận chưa có câu tự luận. Nhập số câu vào cột Tự luận ở bảng trên để đề có phần Tự luận.</p>
                )}
                <p className="text-xs text-slate-500">Câu đúng–sai tính điểm cả câu bốn ý. Điểm từng câu có thể sửa riêng ở bước Câu hỏi.</p>
              </section>
            </>
          )}

          {step === 2 && <QuestionsStep doc={doc} setDoc={setDoc} notify={notify} />}

          {step === 3 && (
            <>
              <section className={`${cardCls} flex flex-col gap-3`}>
                <h2 className="text-lg font-bold text-slate-900">Chọn mẫu trình bày</h2>
                <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
                  {templates.map((x) => {
                    const mine = custom.some((c) => c.id === x.id);
                    return (
                      <div key={x.id} className={`rounded-xl border p-3 flex flex-col gap-1.5 ${doc.template.id === x.id ? 'border-blue-600 bg-blue-50' : 'border-slate-200'}`}>
                        <button type="button" onClick={() => pickTemplate(x)} aria-pressed={doc.template.id === x.id} className="text-left flex flex-col gap-1">
                          <strong className="text-sm text-slate-900">{x.name}</strong>
                          <span className="text-xs text-slate-600">{x.description}</span>
                        </button>
                        {mine && <button type="button" onClick={() => removeMine(x.id)} className="self-start text-xs text-rose-700 underline">Xóa mẫu này</button>}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className={`${cardCls} flex flex-col gap-3`}>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="flex-1 text-lg font-bold text-slate-900">Chỉnh mẫu</h2>
                  <button type="button" onClick={saveAsMine} className={btnCls}><Save className="w-4 h-4" /> Lưu thành mẫu của tôi</button>
                </div>
                <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
                  <Field label="Kiểu đầu đề">
                    <select value={t.header} onChange={(e) => tpl({ header: e.target.value as ExamTemplate['header'] })} className={inputCls}>
                      <option value="hai-cot">Hai cột (trường | tên kỳ thi)</option>
                      <option value="mot-cot">Một cột, căn giữa</option>
                    </select>
                  </Field>
                  <Field label="Cỡ chữ">
                    <select value={t.fontSize} onChange={(e) => tpl({ fontSize: Number(e.target.value) })} className={inputCls}>{[11, 12, 13, 14].map((s) => <option key={s} value={s}>{s} pt</option>)}</select>
                  </Field>
                  <Field label="Lề trang">
                    <select value={t.marginCm} onChange={(e) => tpl({ marginCm: Number(e.target.value) })} className={inputCls}>{[1.5, 2, 2.5].map((s) => <option key={s} value={s}>{String(s).replace('.', ',')} cm</option>)}</select>
                  </Field>
                  <Field label="Giãn dòng">
                    <select value={t.lineSpacing} onChange={(e) => tpl({ lineSpacing: Number(e.target.value) })} className={inputCls}>{[1.05, 1.15, 1.3].map((s) => <option key={s} value={s}>{String(s).replace('.', ',')}</option>)}</select>
                  </Field>
                  <Field label="Xếp phương án trắc nghiệm">
                    <select value={t.optionColumns} onChange={(e) => tpl({ optionColumns: Number(e.target.value) as ExamTemplate['optionColumns'] })} className={inputCls}>
                      <option value={0}>Tự chọn theo độ dài</option><option value={1}>Mỗi phương án một dòng</option><option value={2}>Hai cột</option><option value={4}>Bốn cột (một hàng)</option>
                    </select>
                  </Field>
                  <Field label="Chân trang"><input value={t.footerText} onChange={(e) => tpl({ footerText: e.target.value })} placeholder="Ví dụ: Đề kiểm tra Toán 8" className={inputCls} /></Field>
                </div>
                <div className="grid gap-x-4 grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
                  <Toggle label="Dòng họ tên, lớp, số báo danh" checked={t.showStudentLine} onChange={(v) => tpl({ showStudentLine: v })} />
                  <Toggle label="In mã đề" checked={t.showCode} onChange={(v) => tpl({ showCode: v })} />
                  <Toggle label="Ghi điểm từng phần và từng câu tự luận" checked={t.showPointsInSection} onChange={(v) => tpl({ showPointsInSection: v })} />
                  <Toggle label="Dòng HẾT và lưu ý cuối đề" checked={t.showEndNote} onChange={(v) => tpl({ showEndNote: v })} />
                  <Toggle label="Số trang ở chân trang" checked={t.showPageNumber} onChange={(v) => tpl({ showPageNumber: v })} />
                  <Toggle label="Kèm đáp án và hướng dẫn chấm" checked={t.includeKey} onChange={(v) => tpl({ includeKey: v })} />
                  <Toggle label="Kèm ma trận đề" checked={t.includeMatrix} onChange={(v) => tpl({ includeMatrix: v })} />
                  <Toggle label="Kèm bản đặc tả" checked={t.includeSpec} onChange={(v) => tpl({ includeSpec: v })} />
                </div>
                <details className="rounded-xl border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-800 min-h-8 flex items-center">Tên phần và lời dẫn từng phần</summary>
                  <p className="text-xs text-slate-500 my-2">Dùng {'{roman}'} cho số La Mã, {'{from}'} và {'{to}'} cho số câu đầu và cuối, {'{n}'} số câu, {'{points}'} điểm của phần, {'{perQuestion}'} điểm mỗi câu.</p>
                  <div className="flex flex-col gap-2">
                    {QTYPES.map((q) => (
                      <div key={q.id} className="grid gap-2 md:grid-cols-2">
                        <Field label={`Tên phần ${q.short.toLowerCase()}`}><input value={t.sectionTitle[q.id]} onChange={(e) => tpl({ sectionTitle: { ...t.sectionTitle, [q.id]: e.target.value } })} className={inputCls} /></Field>
                        <Field label="Lời dẫn"><input value={t.intro[q.id]} onChange={(e) => tpl({ intro: { ...t.intro, [q.id]: e.target.value } })} className={inputCls} /></Field>
                      </div>
                    ))}
                  </div>
                </details>
              </section>

              <section className={`${cardCls} flex flex-col gap-3`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-56">
                    <h2 className="text-lg font-bold text-slate-900">Xuất đề</h2>
                    <p className="text-sm text-slate-600">Tệp gồm đề{t.includeKey ? ', đáp án' : ''}{t.includeMatrix ? ', ma trận' : ''}{t.includeSpec ? ', bản đặc tả' : ''}. Khổ A4, phông Times New Roman.</p>
                  </div>
                  <button type="button" onClick={() => exportAs('docx')} disabled={busy !== null} className={primaryCls}><FileText className="w-4 h-4" /> {busy === 'docx' ? 'Đang tạo…' : 'Tải Word (.docx)'}</button>
                  <button type="button" onClick={() => exportAs('pdf')} disabled={busy !== null} className={primaryCls}><FileDown className="w-4 h-4" /> {busy === 'pdf' ? 'Đang tạo…' : 'Tải PDF'}</button>
                </div>
                {warnings.length > 0 && (
                  <ul role="status" className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-sm text-amber-900 list-disc pl-8">
                    {warnings.map((w) => <li key={w}>{w}</li>)}
                  </ul>
                )}
              </section>

              <section aria-label="Xem trước" className="overflow-x-auto pb-6">
                <div className="min-w-[794px]"><Preview blocks={blocks} template={t} engine={engine} /></div>
              </section>
            </>
          )}

          <div className="flex justify-between gap-3 pb-6">
            <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className={btnCls}>← Bước trước</button>
            <button type="button" disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)} className={primaryCls}>Bước tiếp →</button>
          </div>
        </div>
      </main>

      <input ref={matrixFile} type="file" accept=".xlsx,.csv,.txt,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importMatrix(f); }} />
      <input ref={orientFile} type="file" accept=".docx,.txt,.md" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importOrientation(f); }} />
      <input ref={projectFile} type="file" accept={PROJECT_EXT} className="hidden" onChange={openProject} />

      {toast && (
        <div role="status" className={`fixed left-3 right-3 md:left-auto md:right-4 md:max-w-md bottom-4 z-50 px-4 py-3 rounded-2xl border shadow-xl bg-white text-sm font-semibold ${toast.error ? 'border-rose-300 text-rose-700' : 'border-slate-200 text-slate-800'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default ExamApp;
