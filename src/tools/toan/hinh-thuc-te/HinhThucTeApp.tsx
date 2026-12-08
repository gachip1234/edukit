import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Copy, Download, FolderOpen, House, ImagePlus, Redo2, Save, Sparkles, Undo2 } from 'lucide-react';
import { subjectHref, toolHref } from '../../../app/router';
import { toolsOf, type ToolId } from '../../registry';
import { readApiKey, saveApiKey } from '../../dung-chung/tao-de-kiem-tra/apiKey';
import { downloadBlob } from '../hinh-khong-gian/exportImage';
import { copyPng, downloadPng, bgHref } from './exportImage';
import { ImageAiError, generateScene, loadImageFile } from './imageAi';
import { type Doc, type Pt, type Ref, type Shape, FONT, INK, RED, buildShapes, glowColor, haloOf, neonDefs, emptyDoc, histReducer, initHist, newId, nextName, removePoint } from './model';
import { parseDoc, serializeDoc } from './projectFile';
import { SCENE_LIST } from './scenes';
import { GRADES, MODELS, MODEL_MAP, lessonsOf, defaultState, detachModel, isModelId, recolor, resetColors, startModel, withModel, type ModelDef, type ModelState } from './models';

type Tool = 'select' | 'point' | 'seg' | 'right' | 'angle' | 'text';
type Sel = Ref | null;
const PALETTE = ['#0f172a', '#dc2626', '#1d4ed8', '#16a34a', '#f59e0b', '#9333ea', '#22d3ee', '#ff2bd6', '#7cff00', '#ffe600', '#ffffff'];
const KIND_NAME: Record<Ref['kind'], string> = { pt: 'điểm', seg: 'đoạn thẳng', right: 'góc vuông', angle: 'cung góc', text: 'chữ ghi chú', fill: 'vùng tô', circle: 'đường tròn' };

const TOOLS: { id: Tool; label: string; hint: string; need: number }[] = [
  { id: 'select', label: 'Chọn / kéo', hint: 'Kéo điểm và chữ để chỉnh vị trí', need: 0 },
  { id: 'point', label: 'Điểm', hint: 'Bấm lên ảnh để đặt điểm', need: 0 },
  { id: 'seg', label: 'Đoạn thẳng', hint: 'Bấm lần lượt 2 điểm để nối', need: 2 },
  { id: 'right', label: 'Góc vuông', hint: 'Bấm 3 điểm: một cạnh, đỉnh góc vuông, cạnh còn lại', need: 3 },
  { id: 'angle', label: 'Cung góc', hint: 'Bấm 3 điểm: một cạnh, đỉnh góc, cạnh còn lại', need: 3 },
  { id: 'text', label: 'Chữ', hint: 'Bấm lên ảnh để thêm nhãn số đo', need: 0 },
];

const iconButton = 'h-11 short:h-9 px-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';
const chip = 'h-9 px-3 rounded-lg border text-xs font-semibold';
const inputCls = 'h-9 px-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 min-w-0';
const AUTOSAVE = 'edukit_hinh_thuc_te';

function loadInitial(): Doc {
  try {
    const t = localStorage.getItem(AUTOSAVE);
    if (t) return parseDoc(t);
  } catch {
    /* dùng bản trống */
  }
  const d = emptyDoc();
  const t = MODELS[0];
  return startModel({ ...d, bg: { kind: 'builtin', id: t.scene } }, t);
}

const HinhThucTeApp: React.FC = () => {
  const [hist, dispatch] = useReducer(histReducer, undefined, () => initHist(loadInitial()));
  const doc = hist.doc;
  const [tool, setTool] = useState<Tool>('select');
  const [pending, setPending] = useState<string[]>([]);
  const [sel, setSel] = useState<Sel>(null);
  const [scenePrompt, setScenePrompt] = useState(() => (doc.model ? MODEL_MAP[doc.model.id].prompt : MODELS[0].prompt));
  const [grade, setGrade] = useState<number>(() => (doc.model ? MODEL_MAP[doc.model.id].grade : 8));
  const sliding = useRef(false);
  const mdef = doc.model ? MODEL_MAP[doc.model.id] : null;
  const [apiKey, setApiKey] = useState(readApiKey);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ kind: 'pt' | 'text'; id: string; moved: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const notify = useCallback((text: string, bad = false) => setToast({ text, bad }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Tự lưu bản đang làm (ảnh nền nặng quá hạn mức trình duyệt thì bỏ qua)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE, serializeDoc(doc));
      } catch {
        /* hết chỗ lưu: bỏ qua */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [doc]);

  const set = (fn: (d: Doc) => Doc) => dispatch({ type: 'set', doc: fn(doc) });
  // Chọn màu liên tục: gom một loạt thay đổi gần nhau thành một bước hoàn tác
  const burst = useRef(0);
  const liveEdit = (fn: (d: Doc) => Doc) => {
    const t = Date.now();
    if (t - burst.current > 700) dispatch({ type: 'begin' });
    burst.current = t;
    dispatch({ type: 'live', fn });
  };

  const clearTransient = useCallback(() => {
    setPending([]);
    setSel(null);
  }, []);

  // Phím tắt: hoàn tác, làm lại, xóa, thoát công cụ
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
      } else if (e.key === 'Escape') {
        setTool('select');
        setPending([]);
        setSel(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault();
        removeSel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, doc]);

  const removeSel = () => {
    if (!sel) return;
    if (sel.kind === 'pt') set((d) => removePoint(d, sel.id));
    else if (sel.kind === 'seg') set((d) => ({ ...d, segs: d.segs.filter((x) => x.id !== sel.id) }));
    else if (sel.kind === 'right') set((d) => ({ ...d, rights: d.rights.filter((x) => x.id !== sel.id) }));
    else if (sel.kind === 'angle') set((d) => ({ ...d, angles: d.angles.filter((x) => x.id !== sel.id) }));
    else if (sel.kind === 'fill') set((d) => ({ ...d, fills: d.fills.filter((x) => x.id !== sel.id) }));
    else if (sel.kind === 'circle') set((d) => ({ ...d, circles: d.circles.filter((x) => x.id !== sel.id) }));
    else set((d) => ({ ...d, texts: d.texts.filter((x) => x.id !== sel.id) }));
    setSel(null);
  };

  // ---------- Tọa độ & thao tác trên ảnh ----------
  const toSvg = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: Math.max(0, Math.min(doc.w, p.x)), y: Math.max(0, Math.min(doc.h, p.y)) };
  };

  const onBgDown = (e: React.PointerEvent) => {
    const { x, y } = toSvg(e);
    if (tool === 'point') {
      const id = newId('p');
      set((d) => ({ ...d, pts: [...d.pts, { id, name: nextName(d.pts), x, y }] }));
      setSel({ kind: 'pt', id });
    } else if (tool === 'text') {
      const id = newId('t');
      set((d) => ({ ...d, texts: [...d.texts, { id, x, y, text: '? m' }] }));
      setSel({ kind: 'text', id });
      setTool('select');
    } else {
      setSel(null);
      setPending([]);
    }
  };

  const onPointDown = (e: React.PointerEvent, p: Pt) => {
    e.stopPropagation();
    if (tool === 'select' || tool === 'point' || tool === 'text') {
      setSel({ kind: 'pt', id: p.id });
      if (isModelId(p.id)) return; // điểm của mô hình chỉ chỉnh bằng thanh trượt
      dispatch({ type: 'begin' });
      drag.current = { kind: 'pt', id: p.id, moved: false };
      svgRef.current?.setPointerCapture(e.pointerId);
      return;
    }
    const need = TOOLS.find((t) => t.id === tool)!.need;
    const next = [...pending, p.id];
    if (next.length < need) {
      setPending(next);
      return;
    }
    setPending([]);
    if (tool === 'seg') {
      if (next[0] === next[1]) return;
      set((d) => (d.segs.some((s) => (s.a === next[0] && s.b === next[1]) || (s.a === next[1] && s.b === next[0])) ? d : { ...d, segs: [...d.segs, { id: newId('s'), a: next[0], b: next[1] }] }));
    } else if (tool === 'right') {
      set((d) => ({ ...d, rights: [...d.rights, { id: newId('r'), a: next[0], v: next[1], b: next[2] }] }));
    } else if (tool === 'angle') {
      set((d) => ({ ...d, angles: [...d.angles, { id: newId('g'), a: next[0], v: next[1], b: next[2], label: 'α' }] }));
    }
  };

  const onTextDown = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    setSel({ kind: 'text', id });
    if (isModelId(id)) return;
    dispatch({ type: 'begin' });
    drag.current = { kind: 'text', id, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const dr = drag.current;
    if (!dr) return;
    const { x, y } = toSvg(e);
    dr.moved = true;
    if (dr.kind === 'pt') dispatch({ type: 'live', fn: (d) => ({ ...d, pts: d.pts.map((p) => (p.id === dr.id ? { ...p, x, y } : p)) }) });
    else dispatch({ type: 'live', fn: (d) => ({ ...d, texts: d.texts.map((t) => (t.id === dr.id ? { ...t, x, y } : t)) }) });
  };

  const onUp = () => {
    const dr = drag.current;
    drag.current = null;
    if (dr && !dr.moved) dispatch({ type: 'cancel' });
  };

  // ---------- Nền, mẫu, AI ----------
  const pickScene = (id: (typeof SCENE_LIST)[number]['id']) => {
    set((d) => refit({ ...d, bg: { kind: 'builtin', id }, w: 1200, h: 800 }));
  };

  const refit = (d: Doc) => (d.model ? withModel(d, d.model) : d);

  const pickModel = (t: ModelDef) => {
    setGrade(t.grade);
    setScenePrompt(t.prompt);
    clearTransient();
    setTool('select');
    set((d) => {
      const builtin = d.bg.kind === 'builtin';
      return startModel({ ...d, bg: builtin ? { kind: 'builtin', id: t.scene } : d.bg, w: builtin ? 1200 : d.w, h: builtin ? 800 : d.h }, t);
    });
  };

  const setModel = (fn: (m: ModelState) => ModelState) => {
    const apply = (d: Doc) => (d.model ? withModel(d, fn(d.model)) : d);
    if (sliding.current) dispatch({ type: 'live', fn: apply });
    else set(apply);
  };
  const startSlide = () => {
    if (sliding.current) return;
    sliding.current = true;
    dispatch({ type: 'begin' });
  };
  const endSlide = () => {
    sliding.current = false;
  };

  const onUpload = async (f: File | undefined) => {
    if (!f) return;
    try {
      const { src, w, h } = await loadImageFile(f);
      set((d) => refit({ ...d, bg: { kind: 'image', src }, w, h }));
      notify('Đã đặt ảnh làm nền. Dùng các thanh trượt để chỉnh mô hình cho khớp với vật trong ảnh.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };

  const makeAi = async () => {
    if (!scenePrompt.trim()) return notify('Hãy mô tả cảnh cần tạo.', true);
    saveApiKey(apiKey);
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    try {
      const { src, w, h } = await generateScene(scenePrompt, ctrl.signal);
      set((d) => refit({ ...d, bg: { kind: 'image', src }, w, h, pts: d.pts.map((p) => ({ ...p, x: (p.x / d.w) * w, y: (p.y / d.h) * h })), texts: d.texts.map((t) => ({ ...t, x: (t.x / d.w) * w, y: (t.y / d.h) * h })) }));
      notify('Đã tạo ảnh. Dùng các thanh trượt ở mục 3 để chỉnh mô hình cho khớp với vật trong ảnh.');
    } catch (e) {
      if (!ctrl.signal.aborted) notify(e instanceof ImageAiError ? e.message : 'Không tạo được ảnh, thử lại sau.', true);
    } finally {
      setBusy(false);
    }
  };

  // ---------- Tệp và xuất ----------
  const handleSave = () => {
    downloadBlob(new Blob([serializeDoc(doc)], { type: 'application/json' }), `hinh-thuc-te-${Date.now()}.edukithinh`);
  };
  const handleOpen = async (f: File | undefined) => {
    if (!f) return;
    try {
      dispatch({ type: 'reset', doc: parseDoc(await f.text()) });
      clearTransient();
      notify('Đã mở tệp.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  const handleDownload = async () => {
    try {
      await downloadPng(doc);
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  const handleCopy = async () => {
    try {
      notify((await copyPng(doc)) === 'copied' ? 'Đã sao chép ảnh, dán vào Word hoặc PowerPoint.' : 'Trình duyệt không cho sao chép, ảnh đã được tải về.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };

  const shapes = buildShapes(doc);
  const ptById = new Map(doc.pts.map((p) => [p.id, p]));
  const toolInfo = TOOLS.find((t) => t.id === tool)!;
  const selected = (k: NonNullable<Sel>['kind'], id: string) => sel?.kind === k && sel.id === id;
  const pname = (id: string) => ptById.get(id)?.name ?? '?';
  const R = doc.style.lineWidth * 1.15;
  const halo = haloOf(doc.style);
  const draw = (x: Shape, key: string, color?: string, wm = 1) => {
    const c = color ?? x.color;
    switch (x.k) {
      case 'fill': return <path key={key} d={x.d} fill={c} fillOpacity={color ? 0.4 : doc.style.neon ? 0.3 : 0.22} />;
      case 'line': return <line key={key} x1={x.x1} y1={x.y1} x2={x.x2} y2={x.y2} stroke={c} strokeWidth={x.w * wm} strokeLinecap="round" strokeDasharray={x.dashed ? `${x.w * 3} ${x.w * 2.4}` : undefined} />;
      case 'path': return <path key={key} d={x.d} fill="none" stroke={c} strokeWidth={x.w * wm} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={x.dashed ? `${x.w * 3} ${x.w * 2.4}` : undefined} />;
      case 'dot': return <circle key={key} cx={x.x} cy={x.y} r={x.r * wm} fill={c} stroke={halo} strokeWidth={2} />;
      case 'text': return <text key={key} x={x.x} y={x.y} textAnchor="middle" fontFamily={FONT} fontSize={x.size} fontWeight={700} fontStyle={x.italic ? 'italic' : 'normal'} fill={c} stroke={halo} strokeWidth={x.size / 5} paintOrder="stroke" strokeLinejoin="round" style={{ pointerEvents: 'none' }}>{x.text}</text>;
    }
  };
  const curColor = (): string | undefined => {
    if (!sel) return undefined;
    if (sel.kind === 'seg') return doc.segs.find((x) => x.id === sel.id)?.color ?? doc.style.ink;
    if (sel.kind === 'circle') return doc.circles.find((x) => x.id === sel.id)?.color ?? doc.style.ink;
    if (sel.kind === 'right') return doc.rights.find((x) => x.id === sel.id)?.color ?? doc.style.ink;
    if (sel.kind === 'angle') return doc.angles.find((x) => x.id === sel.id)?.color ?? doc.style.ink;
    if (sel.kind === 'text') return doc.texts.find((x) => x.id === sel.id)?.color ?? doc.style.ink;
    if (sel.kind === 'fill') return doc.fills.find((x) => x.id === sel.id)?.color;
    return undefined;
  };
  const selColor = curColor();
  const toggleNeon = () => set((d) => (d.style.neon
    ? { ...d, style: { ...d.style, neon: false, dim: 0, ink: d.style.ink === '#22d3ee' ? INK : d.style.ink } }
    : { ...d, style: { ...d.style, neon: true, dim: 0.55, ink: d.style.ink === INK ? '#22d3ee' : d.style.ink } }));

  return (
    <div className="flex flex-col w-full overflow-hidden bg-white" style={{ height: 'var(--app-h, 100%)' }}>
      <header className="shrink-0 h-14 short:h-12 px-2 md:px-4 flex items-center gap-1.5 md:gap-2 border-b border-slate-200 bg-white">
        <a href={subjectHref('toan')} title="Về danh sách công cụ môn Toán" aria-label="Về danh sách công cụ môn Toán" className="w-10 h-10 short:w-8 short:h-8 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center">
          <House className="w-5 h-5" />
        </a>
        <a href={subjectHref('toan')} className="hidden md:inline text-sm text-blue-700 px-1">
          Toán học /
        </a>
        <select value="hinh-thuc-te" onChange={(e) => (window.location.hash = toolHref(e.target.value as ToolId))} aria-label="Chuyển công cụ" className="min-w-0 h-11 short:h-9 px-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900">
          {toolsOf('toan').map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        <button type="button" onClick={() => dispatch({ type: 'undo' })} disabled={!hist.past.length} title="Hoàn tác (Ctrl+Z)" aria-label="Hoàn tác" className={iconButton}>
          <Undo2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => dispatch({ type: 'redo' })} disabled={!hist.future.length} title="Làm lại (Ctrl+Y)" aria-label="Làm lại" className={iconButton}>
          <Redo2 className="w-4 h-4" />
        </button>
        <input ref={fileRef} type="file" accept=".edukithinh,application/json" className="hidden" onChange={(e) => { void handleOpen(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" onClick={() => fileRef.current?.click()} title="Mở tệp (.edukithinh)" aria-label="Mở tệp" className={iconButton}>
          <FolderOpen className="w-4 h-4" />
          <span className="hidden lg:inline">Mở</span>
        </button>
        <button type="button" onClick={handleSave} title="Lưu tệp (.edukithinh)" aria-label="Lưu tệp" className={iconButton}>
          <Save className="w-4 h-4" />
          <span className="hidden lg:inline">Lưu</span>
        </button>
        <button type="button" onClick={handleDownload} title="Tải ảnh PNG về máy" aria-label="Tải ảnh PNG" className={`${iconButton} hidden sm:flex`}>
          <Download className="w-4 h-4" />
        </button>
        <button type="button" onClick={handleCopy} title="Sao chép ảnh để dán vào Word, PowerPoint" aria-label="Sao chép ảnh" className="h-11 short:h-9 px-3 md:px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2">
          <Copy className="w-4 h-4" />
          <span className="hidden md:inline">Sao chép ảnh</span>
        </button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <section aria-label="Bảng vẽ" className="flex-1 min-h-[45%] md:min-h-0 min-w-0 flex flex-col bg-slate-100">
          <div className="shrink-0 flex flex-wrap items-center gap-1.5 p-2 bg-white border-b border-slate-200">
            {TOOLS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tool === t.id} title={t.hint} onClick={() => { setTool(t.id); setPending([]); }} className={`${chip} ${tool === t.id ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                {t.label}
              </button>
            ))}
            {sel && (
              <button type="button" onClick={removeSel} className={`${chip} border-rose-300 text-rose-700 bg-white`}>
                Xóa mục chọn
              </button>
            )}
          </div>
          <div className="shrink-0 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 border-b border-blue-100" role="status">
            {toolInfo.hint}
            {pending.length > 0 && ` (đã chọn ${pending.map(pname).join(', ')})`}
          </div>
          <div className="flex-1 min-h-0 p-2">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${doc.w} ${doc.h}`}
              width="100%"
              height="100%"
              role="img"
              aria-label="Ảnh nền và mô hình toán học vẽ chồng lên"
              className="block touch-none select-none"
              style={{ cursor: tool === 'select' ? 'default' : 'crosshair' }}
              onPointerDown={onBgDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <image href={bgHref(doc)} x={0} y={0} width={doc.w} height={doc.h} preserveAspectRatio="none" />
              <defs dangerouslySetInnerHTML={{ __html: neonDefs(doc.w, doc.h) }} />
              <style>{'.ht-pulse{animation:htp 1.1s ease-in-out infinite}@keyframes htp{0%,100%{opacity:1}50%{opacity:.55}}@media (prefers-reduced-motion:reduce){.ht-pulse{animation:none}}'}</style>
              {doc.style.dim > 0 && <rect x={0} y={0} width={doc.w} height={doc.h} fill="#020617" fillOpacity={doc.style.dim} style={{ pointerEvents: 'none' }} />}
              {shapes.filter((x) => x.k === 'fill').map((x, i) => draw(x, `f${i}`))}
              <g filter={doc.style.neon ? 'url(#ht-neon)' : undefined}>{shapes.filter((x) => x.k === 'line' || x.k === 'path' || x.k === 'dot').map((x, i) => draw(x, `s${i}`))}</g>
              {shapes.filter((x) => x.k === 'text').map((x, i) => draw(x, `t${i}`))}
              {sel && (
                <g className="ht-pulse" style={{ pointerEvents: 'none' }}>
                  <g filter="url(#ht-sel)">{shapes.filter((x) => x.ref && x.ref.kind === sel.kind && x.ref.id === sel.id && x.k !== 'text').map((x, i) => draw(x, `g${i}`, glowColor(x.color), 2))}</g>
                  <g>{shapes.filter((x) => x.ref && x.ref.kind === sel.kind && x.ref.id === sel.id && x.k !== 'text' && x.k !== 'fill').map((x, i) => draw(x, `c${i}`, '#ffffff', 0.4))}</g>
                </g>
              )}
              {tool === 'select' && shapes.filter((x) => x.ref && x.ref.kind !== 'pt' && x.ref.kind !== 'text' && x.k !== 'text' && x.k !== 'dot').map((x, i) => {
                const pick = (e: React.PointerEvent) => { e.stopPropagation(); setSel(x.ref!); };
                if (x.k === 'fill') return <path key={`h${i}`} d={x.d} fill="transparent" onPointerDown={pick} style={{ cursor: 'pointer' }} />;
                const wide = Math.max(26, doc.style.lineWidth * 5);
                if (x.k === 'line') return <line key={`h${i}`} x1={x.x1} y1={x.y1} x2={x.x2} y2={x.y2} stroke="transparent" strokeWidth={wide} strokeLinecap="round" pointerEvents="stroke" onPointerDown={pick} style={{ cursor: 'pointer' }} />;
                return <path key={`h${i}`} d={x.k === 'path' ? x.d : ''} fill="none" stroke="transparent" strokeWidth={wide} pointerEvents="stroke" onPointerDown={pick} style={{ cursor: 'pointer' }} />;
              })}
              {doc.texts.map((t) => (
                <circle key={t.id} cx={t.x} cy={t.y - doc.style.labelSize * 0.3} r={doc.style.labelSize * 0.9} fill={selected('text', t.id) ? '#2563eb' : 'transparent'} fillOpacity={0.18} stroke={selected('text', t.id) ? '#2563eb' : 'none'} strokeDasharray="6 5" strokeWidth={2} onPointerDown={(e) => onTextDown(e, t.id)} style={{ cursor: 'move' }} />
              ))}
              {doc.pts.map((p) => (
                <g key={p.id} onPointerDown={(e) => onPointDown(e, p)} style={{ cursor: tool === 'select' ? 'move' : 'pointer' }}>
                  <circle cx={p.x} cy={p.y} r={Math.max(24, R * 3.5)} fill="transparent" />
                  {(selected('pt', p.id) || pending.includes(p.id)) && <circle cx={p.x} cy={p.y} r={R * 2.6} fill="none" stroke="#2563eb" strokeWidth={3} strokeDasharray="6 5" />}
                </g>
              ))}
            </svg>
          </div>
        </section>

        <aside aria-label="Bảng điều khiển" className="md:w-[360px] shrink-0 min-h-0 overflow-y-auto border-t md:border-t-0 md:border-l border-slate-200 bg-white p-3 flex flex-col gap-4 max-h-[55%] md:max-h-none">
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-slate-900">1. Ảnh nền</h2>
            <div className="flex flex-wrap gap-1.5">
              {SCENE_LIST.map((s) => (
                <button key={s.id} type="button" aria-pressed={doc.bg.kind === 'builtin' && doc.bg.id === s.id} onClick={() => pickScene(s.id)} className={`${chip} ${doc.bg.kind === 'builtin' && doc.bg.id === s.id ? 'bg-blue-50 border-blue-500 text-blue-800' : 'bg-white border-slate-300 text-slate-700'}`}>
                  {s.name}
                </button>
              ))}
            </div>
            <input ref={imgRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { void onUpload(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" onClick={() => imgRef.current?.click()} className={`${iconButton} self-start`}>
              <ImagePlus className="w-4 h-4" /> Tải ảnh thật lên
            </button>
            <label className="text-xs font-semibold text-slate-600">
              Mô tả cảnh để AI tạo ảnh
              <textarea value={scenePrompt} onChange={(e) => setScenePrompt(e.target.value)} rows={4} className={`${inputCls} mt-1 h-auto w-full py-1.5 font-normal`} />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Khóa API Gemini (chỉ lưu trong trình duyệt này)
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" className={`${inputCls} mt-1 w-full font-normal`} />
            </label>
            <button type="button" onClick={makeAi} disabled={busy} className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60">
              <Sparkles className="w-4 h-4" /> {busy ? 'Đang tạo ảnh…' : 'Tạo ảnh bằng AI'}
            </button>
            <p className="text-xs text-slate-500">Ảnh AI chỉ để minh họa, tỉ lệ không chính xác. Kéo các điểm cho khớp với vật trong ảnh. Mô hình tạo ảnh của Gemini có thể cần khóa đã bật thanh toán.</p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-slate-900">2. Chọn lớp, bài và mô hình hình học</h2>
            <div className="flex gap-1.5" role="group" aria-label="Chọn lớp">
              {GRADES.map((g) => (
                <button key={g} type="button" aria-pressed={grade === g} onClick={() => setGrade(g)} className={`${chip} flex-1 ${grade === g ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                  Lớp {g}
                </button>
              ))}
            </div>
            <label className="text-xs font-semibold text-slate-600">
              Bài học (SGK Toán Kết nối tri thức)
              <select value={mdef && mdef.grade === grade ? mdef.lesson : ''} onChange={(e) => { const f = lessonsOf(grade).find((x) => x.lesson === e.target.value); if (f) pickModel(f.models[0]); }} className={`${inputCls} mt-1 w-full font-normal`}>
                {!(mdef && mdef.grade === grade) && <option value="">Chọn bài học…</option>}
                {lessonsOf(grade).map((x) => <option key={x.lesson} value={x.lesson}>{x.lesson}</option>)}
              </select>
            </label>
            {mdef && mdef.grade === grade && (
              <div className="flex flex-col gap-1.5">
                {lessonsOf(grade).find((x) => x.lesson === mdef.lesson)!.models.map((t) => (
                  <button key={t.id} type="button" aria-pressed={mdef.id === t.id} onClick={() => pickModel(t)} className={`text-left px-3 py-2 rounded-lg border text-sm font-semibold ${mdef.id === t.id ? 'bg-blue-50 border-blue-500 text-blue-900' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'}`}>
                    {t.name}
                  </button>
                ))}
              </div>
            )}
            {mdef && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-sm text-slate-800 flex flex-col gap-1.5">
                <p><b>Đề gợi ý:</b> {mdef.problem}</p>
                <p><b>Lời giải:</b> {mdef.solution}</p>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-slate-900">3. Chỉnh mô hình cho khớp ảnh</h2>
            {doc.model && mdef ? (
              <div className="flex flex-col gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-2.5">
                {[...new Set(mdef.params.map((x) => x.group))].map((g) => (
                  <div key={g} className="flex flex-col gap-1.5">
                    <h3 className="text-xs font-bold text-blue-900">{g}</h3>
                    {mdef.params.filter((x) => x.group === g).map((x) => {
                      const val = doc.model!.values[x.id];
                      return (
                        <label key={x.id} className="text-xs font-semibold text-slate-700 flex flex-col gap-0.5">
                          <span className="flex justify-between gap-2"><span>{x.label}</span><span className="tabular-nums text-blue-800">{Math.round(val * 10) / 10}{x.unit}</span></span>
                          <input type="range" min={x.min} max={x.max} step={x.step} value={val} aria-label={x.label} onPointerDown={startSlide} onPointerUp={endSlide} onBlur={endSlide} onChange={(e) => setModel((m) => ({ ...m, values: { ...m.values, [x.id]: Number(e.target.value) } }))} className="w-full h-6" />
                        </label>
                      );
                    })}
                  </div>
                ))}
                {mdef.choices.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <span>{c.label}</span>
                    {c.options.map((o) => (
                      <button key={o.v} type="button" aria-pressed={doc.model!.values[c.id] === o.v} onClick={() => setModel((m) => ({ ...m, values: { ...m.values, [c.id]: o.v } }))} className={`${chip} ${doc.model!.values[c.id] === o.v ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{o.label}</button>
                    ))}
                  </div>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  {mdef.labels.map((l) => (
                    <label key={l.id} className="text-xs font-semibold text-slate-700">
                      {l.label}
                      <input value={doc.model!.labels[l.id] ?? ''} maxLength={40} onChange={(e) => setModel((m) => ({ ...m, labels: { ...m.labels, [l.id]: e.target.value } }))} className={`${inputCls} mt-0.5 w-full font-normal`} />
                    </label>
                  ))}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" onClick={() => set((d) => (d.model ? withModel(d, defaultState(MODEL_MAP[d.model.id])) : d))} className={iconButton}>Về mặc định</button>
                  <button type="button" onClick={() => set(detachModel)} className={iconButton} title="Giữ nguyên hình, sau đó kéo từng điểm bằng tay">Chỉnh tay từng điểm</button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Đang chỉnh tay. Chọn một mô hình ở mục 2 để dùng thanh trượt.</p>
            )}
            <div className="flex flex-col gap-2 rounded-lg border border-fuchsia-200 bg-fuchsia-50/50 p-2.5">
              <h3 className="text-xs font-bold text-fuchsia-900">Màu sắc và hiệu ứng neon</h3>
              <div className="flex items-center gap-2 flex-wrap">
                <button type="button" aria-pressed={doc.style.neon} onClick={toggleNeon} className={`${chip} ${doc.style.neon ? 'bg-fuchsia-600 border-fuchsia-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>Hiệu ứng neon</button>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 flex-1 min-w-[150px]">
                  Độ tối nền
                  <input type="range" min={0} max={85} value={Math.round(doc.style.dim * 100)} aria-label="Độ tối của ảnh nền" onChange={(e) => liveEdit((d) => ({ ...d, style: { ...d.style, dim: Number(e.target.value) / 100 } }))} className="flex-1 h-6" />
                </label>
              </div>
              <ColorRow label="Màu nét chung" value={doc.style.ink} onPick={(c) => liveEdit((d) => ({ ...d, style: { ...d.style, ink: c } }))} />
              {sel && sel.kind !== 'pt' && selColor ? (
                <ColorRow label={`Màu của ${KIND_NAME[sel.kind]} đang chọn`} value={selColor} onPick={(c) => liveEdit((d) => recolor(d, sel, c))} onReset={() => set((d) => recolor(d, sel, undefined))} />
              ) : (
                <p className="text-xs text-slate-600">Bấm lên một nét, đường tròn hay vùng tô trên hình (hoặc chọn trong danh sách bên dưới) để đổi màu riêng. Đối tượng được chọn sẽ sáng neon.</p>
              )}
              <button type="button" onClick={() => set(resetColors)} className={`${iconButton} self-start`}>Về màu gốc</button>
            </div>
            <h3 className="text-xs font-bold text-slate-600 mt-1">Nét vẽ</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-slate-600">
                Độ dày nét
                <input type="range" min={2} max={14} value={doc.style.lineWidth} onChange={(e) => dispatch({ type: 'live', fn: (d) => ({ ...d, style: { ...d.style, lineWidth: Number(e.target.value) } }) })} className="w-full" />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Cỡ chữ
                <input type="range" min={20} max={80} value={doc.style.labelSize} onChange={(e) => dispatch({ type: 'live', fn: (d) => ({ ...d, style: { ...d.style, labelSize: Number(e.target.value) } }) })} className="w-full" />
              </label>
            </div>

            <List title="Điểm (tên, ẩn tên)" empty="Chưa có điểm. Chọn công cụ Điểm rồi bấm lên ảnh.">
              {doc.pts.map((p) => (
                <Row key={p.id} on={selected('pt', p.id)} onSelect={() => setSel({ kind: 'pt', id: p.id })} onDelete={() => { set((d) => removePoint(d, p.id)); setSel(null); }}>
                  <input value={p.name} maxLength={12} aria-label="Tên điểm" onChange={(e) => set((d) => ({ ...d, pts: d.pts.map((q) => (q.id === p.id ? { ...q, name: e.target.value } : q)) }))} className={`${inputCls} w-16`} />
                  <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={!!p.hide} onChange={(e) => set((d) => ({ ...d, pts: d.pts.map((q) => (q.id === p.id ? { ...q, hide: e.target.checked } : q)) }))} /> ẩn tên</label>
                </Row>
              ))}
            </List>
            <List title="Đoạn thẳng và số đo" empty="Chưa có đoạn thẳng.">
              {doc.segs.map((s) => (
                <Row key={s.id} on={selected('seg', s.id)} onSelect={() => setSel({ kind: 'seg', id: s.id })} onDelete={() => { set((d) => ({ ...d, segs: d.segs.filter((x) => x.id !== s.id) })); setSel(null); }}>
                  <span className="text-xs font-bold w-9 shrink-0">{pname(s.a)}{pname(s.b)}</span>
                  <input value={s.label ?? ''} placeholder="số đo" aria-label="Số đo của đoạn" onChange={(e) => set((d) => ({ ...d, segs: d.segs.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)) }))} className={`${inputCls} w-20`} />
                  <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={!!s.dashed} onChange={(e) => set((d) => ({ ...d, segs: d.segs.map((x) => (x.id === s.id ? { ...x, dashed: e.target.checked } : x)) }))} /> đứt</label>
                  <label className="text-xs flex items-center gap-1" title="Tô đỏ đại lượng cần tìm"><input type="checkbox" checked={s.color === RED} onChange={(e) => set((d) => ({ ...d, segs: d.segs.map((x) => (x.id === s.id ? { ...x, color: e.target.checked ? RED : undefined } : x)) }))} /> đỏ</label>
                  <button type="button" title="Đổi bên đặt số đo" aria-label="Đổi bên đặt số đo" onClick={() => set((d) => ({ ...d, segs: d.segs.map((x) => (x.id === s.id ? { ...x, side: x.side === -1 ? 1 : -1 } : x)) }))} className="text-xs px-1.5 h-7 rounded border border-slate-300">⇅</button>
                </Row>
              ))}
            </List>
            <List title="Góc" empty="Chưa có góc.">
              {doc.rights.map((r) => (
                <Row key={r.id} on={selected('right', r.id)} onSelect={() => setSel({ kind: 'right', id: r.id })} onDelete={() => { set((d) => ({ ...d, rights: d.rights.filter((x) => x.id !== r.id) })); setSel(null); }}>
                  <span className="text-xs">Góc vuông tại {pname(r.v)}</span>
                </Row>
              ))}
              {doc.angles.map((g) => (
                <Row key={g.id} on={selected('angle', g.id)} onSelect={() => setSel({ kind: 'angle', id: g.id })} onDelete={() => { set((d) => ({ ...d, angles: d.angles.filter((x) => x.id !== g.id) })); setSel(null); }}>
                  <span className="text-xs shrink-0">Góc {pname(g.v)}</span>
                  <input value={g.label} maxLength={20} aria-label="Số đo góc" onChange={(e) => set((d) => ({ ...d, angles: d.angles.map((x) => (x.id === g.id ? { ...x, label: e.target.value } : x)) }))} className={`${inputCls} w-20`} />
                </Row>
              ))}
            </List>
            <List title="Chữ ghi chú" empty="Chưa có chữ ghi chú.">
              {doc.texts.map((t) => (
                <Row key={t.id} on={selected('text', t.id)} onSelect={() => setSel({ kind: 'text', id: t.id })} onDelete={() => { set((d) => ({ ...d, texts: d.texts.filter((x) => x.id !== t.id) })); setSel(null); }}>
                  <input value={t.text} maxLength={80} aria-label="Nội dung chữ" onChange={(e) => set((d) => ({ ...d, texts: d.texts.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)) }))} className={`${inputCls} flex-1`} />
                  <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={t.color === RED} onChange={(e) => set((d) => ({ ...d, texts: d.texts.map((x) => (x.id === t.id ? { ...x, color: e.target.checked ? RED : undefined } : x)) }))} /> đỏ</label>
                </Row>
              ))}
            </List>
            {doc.circles.length > 0 && (
              <List title="Đường tròn" empty="">
                {doc.circles.map((c) => (
                  <Row key={c.id} on={selected('circle', c.id)} onSelect={() => setSel({ kind: 'circle', id: c.id })} onDelete={() => { set((d) => ({ ...d, circles: d.circles.filter((x) => x.id !== c.id) })); setSel(null); }}>
                    <span className="text-xs">Đường tròn tâm {pname(c.c)}</span>
                  </Row>
                ))}
              </List>
            )}
            {doc.fills.length > 0 && (
              <List title="Vùng tô màu" empty="">
                {doc.fills.map((f) => (
                  <Row key={f.id} on={selected('fill', f.id)} onSelect={() => setSel({ kind: 'fill', id: f.id })} onDelete={() => { set((d) => ({ ...d, fills: d.fills.filter((x) => x.id !== f.id) })); setSel(null); }}>
                    <span className="text-xs">Tô {f.pts.map(pname).join('')}</span>
                  </Row>
                ))}
              </List>
            )}
          </section>
        </aside>
      </div>

      {toast && (
        <div role="status" className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg ${toast.bad ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
};

const ColorRow: React.FC<{ label: string; value: string; onPick: (c: string) => void; onReset?: () => void }> = ({ label, value, onPick, onReset }) => (
  <div className="flex flex-col gap-1">
    <span className="text-xs font-semibold text-slate-700">{label}</span>
    <div className="flex items-center gap-1 flex-wrap">
      {PALETTE.map((c) => (
        <button key={c} type="button" aria-label={`Màu ${c}`} aria-pressed={value.toLowerCase() === c} onClick={() => onPick(c)} style={{ background: c }} className={`w-7 h-7 rounded-full border-2 ${value.toLowerCase() === c ? 'border-slate-900 ring-2 ring-blue-400' : 'border-slate-300'}`} />
      ))}
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} aria-label={`${label}: chọn màu khác`} onChange={(e) => onPick(e.target.value)} className="w-9 h-8 p-0 border border-slate-300 rounded-lg bg-white" />
      {onReset && <button type="button" onClick={onReset} className="text-xs px-2 h-8 rounded-lg border border-slate-300 bg-white">Màu gốc</button>}
    </div>
  </div>
);

const List: React.FC<{ title: string; empty: string; children: React.ReactNode }> = ({ title, empty, children }) => {
  const kids = React.Children.toArray(children);
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-bold text-slate-600">{title}</h3>
      {kids.length > 0 ? kids : <p className="text-xs text-slate-500">{empty}</p>}
    </div>
  );
};

const Row: React.FC<{ on: boolean; onSelect: () => void; onDelete: () => void; children: React.ReactNode }> = ({ on, onSelect, onDelete, children }) => (
  <div onFocusCapture={onSelect} className={`flex items-center gap-1.5 flex-wrap rounded-lg border px-2 py-1.5 ${on ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white'}`}>
    {children}
    <button type="button" onClick={onDelete} aria-label="Xóa" title="Xóa" className="ml-auto text-xs px-2 h-7 rounded border border-rose-200 text-rose-700 bg-white">Xóa</button>
  </div>
);

export default HinhThucTeApp;
