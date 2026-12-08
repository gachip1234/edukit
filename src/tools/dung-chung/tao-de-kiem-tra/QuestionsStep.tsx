/** Bước 3: tạo câu hỏi bằng AI, nhập tay và chỉnh sửa từng câu. */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ImagePlus, KeyRound, Plus, RefreshCw, Sparkles, Square, Trash2 } from 'lucide-react';
import { RichText } from './Preview';
import { useMathEngine } from './useMath';
import type { MathEngine } from './math';
import { AiError, generateForRow, readApiKey, regenerateQuestion, saveApiKey } from './ai';
import { LEVELS, QTYPES, emptyQuestion, levelLabel, needs, questionComplete, typeLabel, type ExamDoc, type Level, type QType, type Question } from './model';
import { DEFAULT_FIGURE_WIDTH_CM, FIGURE_EXAMPLE, SCENE_EXAMPLE, SCENE_WIDTH_CM, drawFigure, drawMissing, isScene } from './figure';
import { areaCls, btnCls, cardCls, inputCls, primaryCls } from './ui';

interface Props {
  doc: ExamDoc;
  setDoc: (update: (d: ExamDoc) => ExamDoc) => void;
  notify: (text: string, error?: boolean) => void;
}

const levelTone: Record<Level, string> = { biet: 'bg-emerald-100 text-emerald-800', hieu: 'bg-blue-100 text-blue-800', vd: 'bg-amber-100 text-amber-800' };

const FigureEditor: React.FC<{ q: Question; onChange: (q: Question) => void }> = ({ q, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fig = q.figure;
  if (!fig) {
    return (
      <button type="button" onClick={() => onChange({ ...q, figure: { spec: FIGURE_EXAMPLE, widthCm: DEFAULT_FIGURE_WIDTH_CM } })} className={`${btnCls} self-start`}>
        <ImagePlus className="w-4 h-4" /> Thêm hình hình học / đồ thị / biểu đồ
      </button>
    );
  }
  const draw = async () => {
    setBusy(true);
    setErr('');
    try {
      onChange({ ...q, figure: await drawFigure(fig) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="flex flex-col gap-2 border border-slate-200 rounded-lg p-2.5">
      <legend className="text-xs font-semibold text-slate-600 px-1">{isScene(fig.spec) ? 'Tranh minh họa tình huống thực tế (Gemini vẽ, cần khóa API)' : 'Hình vẽ (nét đen nền trắng, dựng ngay trên trình duyệt)'}</legend>
      <textarea
        value={fig.spec}
        onChange={(e) => onChange({ ...q, figure: { ...fig, spec: e.target.value, png: undefined } })}
        rows={6}
        spellCheck={false}
        className={`${areaCls} font-mono text-xs`}
        aria-label="Mô tả hình dạng JSON"
      />
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" onClick={draw} disabled={busy} className={primaryCls}>
          {busy ? 'Đang vẽ…' : fig.png ? 'Vẽ lại hình' : isScene(fig.spec) ? 'Tạo tranh' : 'Vẽ hình'}
        </button>
        <label className="text-xs font-semibold text-slate-600 w-28">
          Rộng (cm)
          <input type="number" min={2} max={17} step={0.5} value={fig.widthCm} onChange={(e) => onChange({ ...q, figure: { ...fig, widthCm: Math.max(2, Math.min(17, Number(e.target.value) || DEFAULT_FIGURE_WIDTH_CM)) } })} className={`${inputCls} mt-1 font-normal`} />
        </label>
        <button type="button" onClick={() => onChange({ ...q, figure: undefined })} className={`${btnCls} text-rose-700`}>
          <Trash2 className="w-4 h-4" /> Xóa hình
        </button>
      </div>
      {err && <p role="alert" className="text-xs font-semibold text-rose-700">{err}</p>}
      {fig.png ? (
        <img src={fig.png} alt="Hình vẽ của câu hỏi" className="max-h-64 self-start border border-slate-200 bg-white rounded" />
      ) : (
        !busy && <p className="text-xs text-amber-700">Hình chưa được vẽ, bấm "{isScene(fig.spec) ? 'Tạo tranh' : 'Vẽ hình'}". Câu chưa có ảnh sẽ xuất ra không kèm hình.</p>
      )}
    </fieldset>
  );
};

const sceneText = (spec: string) => {
  try {
    const v = JSON.parse(spec) as { scene?: unknown };
    return typeof v.scene === 'string' ? v.scene : '';
  } catch {
    return '';
  }
};

const SceneEditor: React.FC<{ q: Question; onChange: (q: Question) => void }> = ({ q, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const sc = q.scene;
  if (!sc) {
    return (
      <button type="button" onClick={() => onChange({ ...q, scene: { spec: SCENE_EXAMPLE, widthCm: SCENE_WIDTH_CM } })} className={`${btnCls} self-start`}>
        <ImagePlus className="w-4 h-4" /> Thêm tranh tình huống thực tế (AI vẽ)
      </button>
    );
  }
  const draw = async () => {
    setBusy(true);
    setErr('');
    try {
      onChange({ ...q, scene: await drawFigure(sc) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="flex flex-col gap-2 border border-slate-200 rounded-lg p-2.5">
      <legend className="text-xs font-semibold text-slate-600 px-1">Tranh minh họa tình huống thực tế (Gemini vẽ, cần khóa API)</legend>
      <textarea
        value={sceneText(sc.spec)}
        onChange={(e) => onChange({ ...q, scene: { ...sc, spec: JSON.stringify({ scene: e.target.value }), png: undefined } })}
        rows={2}
        className={areaCls}
        aria-label="Mô tả cảnh"
        placeholder="Mô tả cảnh: nhân vật, vật thể, vị trí (không ghi số liệu hay chữ)"
      />
      <div className="flex flex-wrap items-end gap-2">
        <button type="button" onClick={draw} disabled={busy} className={primaryCls}>
          {busy ? 'Đang vẽ…' : sc.png ? 'Tạo lại tranh' : 'Tạo tranh'}
        </button>
        <label className="text-xs font-semibold text-slate-600 w-28">
          Rộng (cm)
          <input type="number" min={3} max={17} step={0.5} value={sc.widthCm} onChange={(e) => onChange({ ...q, scene: { ...sc, widthCm: Math.max(3, Math.min(17, Number(e.target.value) || SCENE_WIDTH_CM)) } })} className={`${inputCls} mt-1 font-normal`} />
        </label>
        <button type="button" onClick={() => onChange({ ...q, scene: undefined })} className={`${btnCls} text-rose-700`}>
          <Trash2 className="w-4 h-4" /> Xóa tranh
        </button>
      </div>
      {err && <p role="alert" className="text-xs font-semibold text-rose-700">{err}</p>}
      {sc.png ? <img src={sc.png} alt="Tranh minh họa của câu hỏi" className="max-h-64 self-start border border-slate-200 bg-white rounded" /> : !busy && <p className="text-xs text-amber-700">Tranh chưa được tạo, bấm "Tạo tranh". Câu chưa có tranh sẽ xuất ra không kèm tranh.</p>}
    </fieldset>
  );
};

const QuestionEditor: React.FC<{ q: Question; busy: boolean; engine: MathEngine | null; onChange: (q: Question) => void; onRemove: () => void; onRegen: () => void }> = ({ q, busy, engine, onChange, onRemove, onRegen }) => {
  const [open, setOpen] = useState(!questionComplete(q));
  const ok = questionComplete(q);
  return (
    <div className={`border rounded-xl ${ok ? 'border-slate-200' : 'border-amber-300'} bg-white`}>
      <div className="flex items-center gap-2 p-2.5">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Thu gọn câu' : 'Mở câu để sửa'} className="flex-1 min-w-0 flex items-center gap-2 text-left">
          <ChevronDown className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${open ? '' : '-rotate-90'}`} />
          <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${levelTone[q.level]}`}>{levelLabel(q.level)}</span>
          <span className="shrink-0 text-[11px] font-semibold text-slate-500">{QTYPES.find((t) => t.id === q.type)!.short}</span>
          <span className="truncate text-sm text-slate-800">{q.stem || <em className="text-slate-400">Chưa có nội dung</em>}</span>
        </button>
        {!ok && <span className="shrink-0 text-[11px] font-semibold text-amber-700">Chưa đủ</span>}
        <button type="button" onClick={onRegen} disabled={busy} title="Tạo lại câu này bằng AI" aria-label="Tạo lại câu này bằng AI" className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40">
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
        </button>
        <button type="button" onClick={onRemove} title="Xóa câu" aria-label="Xóa câu" className="w-9 h-9 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-50">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3 flex flex-col gap-2.5 border-t border-slate-100 pt-3">
          <label className="text-xs font-semibold text-slate-600">
            {q.type === 'ds' ? 'Đoạn dẫn / tình huống' : 'Nội dung câu hỏi'}
            <textarea value={q.stem} onChange={(e) => onChange({ ...q, stem: e.target.value })} rows={3} className={`${areaCls} mt-1 font-normal`} />
          </label>
          <p className="text-xs text-slate-500 -mt-1.5">Công thức viết bằng LaTeX trong dấu $…$, ví dụ $x^2$, $\frac{'{a}{b}'}$, $\sqrt{'{x+1}'}$. Công thức đứng riêng dùng $$…$$. Số thập phân viết $2{'{,}'}5$ trong công thức.</p>
          {(q.stem + q.options.join('') + q.statements.map((s) => s.text).join('') + q.solution).includes('$') && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-black">
              <div className="text-[11px] font-semibold text-slate-500 mb-1">Xem trước</div>
              <RichText text={[q.stem, ...q.options.map((o, i) => `${'ABCD'[i]}. ${o}`), ...q.statements.map((s, i) => `${'abcd'[i]}) ${s.text}`)].filter(Boolean).join('\n')} engine={engine} />
            </div>
          )}
          {q.type === 'tn' && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-xs font-semibold text-slate-600 mb-1">Phương án (chọn vòng tròn ở phương án đúng)</legend>
              {q.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="radio" name={`ans-${q.id}`} checked={q.answer === 'ABCD'[i]} onChange={() => onChange({ ...q, answer: 'ABCD'[i] })} aria-label={`Đáp án đúng là ${'ABCD'[i]}`} className="w-5 h-5" />
                  <span className="w-5 text-sm font-bold text-slate-700">{'ABCD'[i]}</span>
                  <input value={o} onChange={(e) => onChange({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} className={inputCls} aria-label={`Phương án ${'ABCD'[i]}`} />
                </div>
              ))}
            </fieldset>
          )}
          {q.type === 'ds' && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-xs font-semibold text-slate-600 mb-1">Bốn ý a), b), c), d)</legend>
              {q.statements.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-5 text-sm font-bold text-slate-700">{'abcd'[i]})</span>
                  <input value={s.text} onChange={(e) => onChange({ ...q, statements: q.statements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} className={inputCls} aria-label={`Ý ${'abcd'[i]}`} />
                  <button type="button" aria-pressed={s.correct} onClick={() => onChange({ ...q, statements: q.statements.map((x, j) => (j === i ? { ...x, correct: !x.correct } : x)) })} className={`shrink-0 h-10 w-16 rounded-lg text-xs font-bold ${s.correct ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                    {s.correct ? 'Đúng' : 'Sai'}
                  </button>
                </div>
              ))}
            </fieldset>
          )}
          {q.type === 'tln' && (
            <label className="text-xs font-semibold text-slate-600">
              Đáp số
              <input value={q.answer} onChange={(e) => onChange({ ...q, answer: e.target.value })} className={`${inputCls} mt-1 font-normal`} />
            </label>
          )}
          <SceneEditor q={q} onChange={onChange} />
          <FigureEditor q={q} onChange={onChange} />
          <label className="text-xs font-semibold text-slate-600">
            {q.type === 'tl' ? 'Hướng dẫn chấm (ghi điểm từng bước trong ngoặc)' : 'Lời giải ngắn (giáo viên xem)'}
            <textarea value={q.solution} onChange={(e) => onChange({ ...q, solution: e.target.value })} rows={q.type === 'tl' ? 4 : 2} className={`${areaCls} mt-1 font-normal`} />
          </label>
          <label className="text-xs font-semibold text-slate-600 w-32">
            Điểm
            <input type="number" min={0} max={20} step={0.05} value={q.points} onChange={(e) => onChange({ ...q, points: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} className={`${inputCls} mt-1 font-normal`} />
          </label>
        </div>
      )}
    </div>
  );
};

export const QuestionsStep: React.FC<Props> = ({ doc, setDoc, notify }) => {
  const [keyOpen, setKeyOpen] = useState(() => !readApiKey());
  const [key, setKey] = useState(readApiKey);
  const [running, setRunning] = useState<string | null>(null);
  const [regen, setRegen] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  const engine = useMathEngine(doc.questions.some((x) => (x.stem + x.options.join('') + x.statements.map((s) => s.text).join('') + x.solution).includes('$')));
  const all = needs(doc);
  const missing = all.reduce((s, n) => s + Math.max(0, n.need - n.have), 0);
  const total = all.reduce((s, n) => s + n.need, 0);

  const fail = (e: unknown) => notify(e instanceof AiError ? e.message : `Có lỗi: ${(e as Error)?.message ?? e}`, true);

  /** Tạo cho các hàng được chọn, lần lượt từng hàng, câu nào xong được giữ ngay */
  const run = async (rowIds: string[]) => {
    if (running) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    let made = 0;
    let short = 0;
    let failedFigs = 0;
    let lastFigErr = '';
    try {
      for (const rowId of rowIds) {
        if (ctrl.signal.aborted) break;
        const current = docRef.current;
        const row = current.rows.find((r) => r.id === rowId);
        if (!row) continue;
        const wants = needs(current).filter((n) => n.row.id === rowId && n.need > n.have).map((n) => ({ type: n.type, level: n.level, count: n.need - n.have }));
        if (wants.length === 0) continue;
        setRunning(rowId);
        const res = await generateForRow(current, row, wants, ctrl.signal);
        made += res.questions.length;
        short += res.missing;
        if (res.questions.length) setDoc((d) => ({ ...d, questions: [...d.questions, ...res.questions] }));
        const withFig = res.questions.filter((q) => q.figure || q.scene);
        if (withFig.length) {
          const drawn = await drawMissing(withFig, ctrl.signal);
          failedFigs += drawn.failed;
          if (drawn.lastError) lastFigErr = drawn.lastError;
          const byId = new Map(drawn.questions.map((q) => [q.id, q]));
          setDoc((d) => ({ ...d, questions: d.questions.map((q) => byId.get(q.id) ?? q) }));
        }
      }
      const figNote = failedFigs ? ` ${failedFigs} hình chưa vẽ được${lastFigErr ? ` (${lastFigErr})` : ''}, mở câu đó và bấm "Vẽ hình".` : '';
      if (!ctrl.signal.aborted) notify((short > 0 ? `Đã tạo ${made} câu, còn thiếu ${short} câu. Bấm tạo lại để bổ sung.` : `Đã tạo ${made} câu. Hãy đọc lại và sửa nếu cần.`) + figNote, short > 0 || failedFigs > 0);
    } catch (e) {
      if (made) notify(`Đã tạo ${made} câu trước khi dừng.`);
      fail(e);
    } finally {
      setRunning(null);
      abort.current = null;
    }
  };

  const addManual = (rowId: string, type: QType, level: Level) => setDoc((d) => ({ ...d, questions: [...d.questions, emptyQuestion(rowId, type, level, d.config.points[type])] }));

  const redo = async (q: Question) => {
    setRegen(q.id);
    try {
      let fresh = await regenerateQuestion(docRef.current, q);
      fresh = (await drawMissing([fresh])).questions[0];
      setDoc((d) => ({ ...d, questions: d.questions.map((x) => (x.id === q.id ? fresh : x)) }));
    } catch (e) {
      fail(e);
    } finally {
      setRegen(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className={`${cardCls} flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-56">
            <h2 className="text-lg font-bold text-slate-900">Câu hỏi</h2>
            <p className="text-sm text-slate-600">
              Đã có {all.reduce((s, n) => s + Math.min(n.have, n.need), 0)}/{total} câu theo ma trận.
              {missing > 0 ? ` Còn thiếu ${missing} câu.` : total > 0 ? ' Đã đủ câu.' : ' Hãy nhập ma trận ở bước trước.'}
            </p>
          </div>
          <button type="button" onClick={() => setKeyOpen(!keyOpen)} className={btnCls} aria-expanded={keyOpen} title="Gemini API Key (dùng chung với công cụ Hình học phẳng)">
            <KeyRound className="w-4 h-4" />
            <span className={`w-2 h-2 rounded-full ${readApiKey() ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            API Key
          </button>
          {running ? (
            <button type="button" onClick={() => abort.current?.abort()} className={`${btnCls} border-rose-300 text-rose-700`}>
              <Square className="w-4 h-4" /> Dừng
            </button>
          ) : (
            <button type="button" disabled={missing === 0} onClick={() => run(doc.rows.map((r) => r.id))} className={primaryCls}>
              <Sparkles className="w-4 h-4" /> Tạo {missing} câu còn thiếu
            </button>
          )}
        </div>
        {keyOpen && (
          <div className="flex flex-wrap gap-2 items-center">
            <input
              type="password"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                saveApiKey(e.target.value);
              }}
              placeholder="Dán Gemini API Key (lấy tại aistudio.google.com)"
              className={`${inputCls} flex-1 min-w-56`}
              aria-label="Gemini API Key"
              autoComplete="off"
            />
            <p className="text-xs text-slate-500 basis-full">Khóa chỉ lưu trong trình duyệt này. Nội dung ma trận được gửi tới Google Gemini để sinh câu hỏi; câu do AI viết cần giáo viên đọc lại trước khi dùng.</p>
          </div>
        )}
        {running && <p role="status" className="text-sm font-semibold text-blue-700">Đang tạo câu cho: {doc.rows.find((r) => r.id === running)?.unit || doc.rows.find((r) => r.id === running)?.topic || 'hàng đang chạy'}…</p>}
      </section>

      {doc.rows.map((row, ri) => {
        const rowNeeds = all.filter((n) => n.row.id === row.id);
        const qs = doc.questions.filter((q) => q.rowId === row.id);
        if (rowNeeds.length === 0 && qs.length === 0) return null;
        const rowMissing = rowNeeds.reduce((s, n) => s + Math.max(0, n.need - n.have), 0);
        return (
          <section key={row.id} className={`${cardCls} flex flex-col gap-3`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex-1 min-w-56">
                <div className="text-xs font-semibold text-slate-500">Hàng {ri + 1}</div>
                <h3 className="font-bold text-slate-900">{row.topic || 'Chưa đặt chủ đề'}{row.unit && row.unit !== row.topic ? ` – ${row.unit}` : ''}</h3>
                {row.spec && <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{row.spec}</p>}
              </div>
              <button type="button" disabled={!!running || rowMissing === 0} onClick={() => run([row.id])} className={btnCls}>
                <Sparkles className="w-4 h-4" /> Tạo {rowMissing || ''} câu
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rowNeeds.map((n) => (
                <button key={`${n.type}${n.level}`} type="button" onClick={() => addManual(row.id, n.type, n.level)} title={`Thêm tay một câu ${typeLabel(n.type).toLowerCase()} mức ${levelLabel(n.level)}`} className={`h-8 px-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${n.have >= n.need ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                  {QTYPES.find((t) => t.id === n.type)!.short} · {levelLabel(n.level)}: {n.have}/{n.need}
                  <Plus className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              {qs.map((q) => (
                <QuestionEditor
                  key={q.id}
                  q={q}
                  busy={regen === q.id}
                  engine={engine}
                  onChange={(next) => setDoc((d) => ({ ...d, questions: d.questions.map((x) => (x.id === q.id ? next : x)) }))}
                  onRemove={() => setDoc((d) => ({ ...d, questions: d.questions.filter((x) => x.id !== q.id) }))}
                  onRegen={() => redo(q)}
                />
              ))}
            </div>
          </section>
        );
      })}
      {all.length === 0 && (
        <p className={`${cardCls} text-sm text-slate-600`}>
          Ma trận chưa có ô nào có số câu. Quay lại bước Ma trận, nhập số câu cho từng loại và mức độ. Các mức: {LEVELS.map((l) => l.label).join(', ')}.
        </p>
      )}
    </div>
  );
};
