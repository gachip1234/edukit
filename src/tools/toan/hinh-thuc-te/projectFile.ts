import { BASE_H, BASE_W, type Doc, type SceneId, emptyDoc, defaultStyle } from './model';
import { MODEL_MAP, withModel, type ModelState } from './models';

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const SCENES: SceneId[] = ['cay-bong', 'toa-nha', 'song', 'thang', 'trong'];
const COLOR = /^#[0-9a-fA-F]{6}$/;

export function serializeDoc(d: Doc): string {
  return JSON.stringify({ appName: 'EduKit Hinh thuc te', version: 1, doc: d });
}

export function parseDoc(text: string): Doc {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Tệp không đúng định dạng của EduKit.');
  }
  if (!isRec(raw) || raw.appName !== 'EduKit Hinh thuc te' || !isRec(raw.doc)) throw new Error('Đây không phải tệp của công cụ Hình thực tế.');
  const r = raw.doc;
  const d = emptyDoc();
  d.w = num(r.w, 200, 4000, BASE_W);
  d.h = num(r.h, 200, 4000, BASE_H);
  if (isRec(r.bg) && r.bg.kind === 'image' && typeof r.bg.src === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(r.bg.src) && r.bg.src.length < 25_000_000) d.bg = { kind: 'image', src: r.bg.src };
  else if (isRec(r.bg) && SCENES.includes(r.bg.id as SceneId)) d.bg = { kind: 'builtin', id: r.bg.id as SceneId };
  const ids = new Set<string>();
  d.pts = arr(r.pts, 200).flatMap((p) => {
    if (!isRec(p) || typeof p.id !== 'string' || ids.has(p.id)) return [];
    ids.add(p.id);
    return [{ id: str(p.id, 40), name: str(p.name, 12), x: num(p.x, -2000, 6000, 0), y: num(p.y, -2000, 6000, 0), hide: p.hide === true }];
  });
  const ok = (v: unknown) => typeof v === 'string' && ids.has(v);
  const col = (v: unknown) => (typeof v === 'string' && COLOR.test(v) ? v : undefined);
  d.segs = arr(r.segs, 300).flatMap((s) => (isRec(s) && ok(s.a) && ok(s.b) ? [{ id: str(s.id, 40, Math.random().toString(36).slice(2)), a: s.a as string, b: s.b as string, dashed: s.dashed === true, color: col(s.color), label: str(s.label, 40), side: s.side === -1 ? (-1 as const) : (1 as const), t: typeof s.t === 'number' ? num(s.t, 0, 1, 0.5) : undefined }] : []));
  const tri = (s: unknown) => isRec(s) && ok(s.a) && ok(s.v) && ok(s.b);
  d.rights = arr(r.rights, 100).flatMap((s) => (tri(s) ? [{ id: str((s as { id: unknown }).id, 40, Math.random().toString(36).slice(2)), a: (s as { a: string }).a, v: (s as { v: string }).v, b: (s as { b: string }).b, color: col((s as { color: unknown }).color) }] : []));
  d.angles = arr(r.angles, 100).flatMap((s) => (tri(s) ? [{ id: str((s as { id: unknown }).id, 40, Math.random().toString(36).slice(2)), a: (s as { a: string }).a, v: (s as { v: string }).v, b: (s as { b: string }).b, label: str((s as { label: unknown }).label, 20), color: col((s as { color: unknown }).color) }] : []));
  d.texts = arr(r.texts, 100).flatMap((t) => (isRec(t) ? [{ id: str(t.id, 40, Math.random().toString(36).slice(2)), x: num(t.x, -2000, 6000, 0), y: num(t.y, -2000, 6000, 0), text: str(t.text, 80), color: col(t.color) }] : []));
  d.fills = arr(r.fills, 50).flatMap((f) => (isRec(f) && Array.isArray(f.pts) && f.pts.length >= 3 && f.pts.every(ok) ? [{ id: str(f.id, 40, Math.random().toString(36).slice(2)), pts: f.pts.slice(0, 12) as string[], color: col(f.color) ?? '#1d4ed8' }] : []));
  d.circles = arr(r.circles, 50).flatMap((c) => (isRec(c) && ok(c.c) && ok(c.p) ? [{ id: str(c.id, 40, Math.random().toString(36).slice(2)), c: c.c as string, p: c.p as string, k: typeof c.k === 'number' ? num(c.k, 0.05, 20, 1) : undefined, half: c.half === 'top' || c.half === 'bottom' ? c.half : undefined, dashed: c.dashed === true, color: col(c.color) }] : []));
  if (isRec(r.style)) d.style = { ...defaultStyle(), lineWidth: num(r.style.lineWidth, 1, 20, 5), labelSize: num(r.style.labelSize, 12, 120, 38), showDots: r.style.showDots !== false, ink: col(r.style.ink) ?? defaultStyle().ink, neon: r.style.neon === true, dim: num(r.style.dim, 0, 0.85, 0) };
  // Mô hình tham số: kiểm tra giá trị rồi dựng lại phần hình của mô hình từ các thanh trượt
  if (isRec(r.model) && typeof r.model.id === 'string' && MODEL_MAP[r.model.id]) {
    const def = MODEL_MAP[r.model.id];
    const rv = isRec(r.model.values) ? r.model.values : {};
    const rl = isRec(r.model.labels) ? r.model.labels : {};
    const st: ModelState = { id: def.id, values: {}, labels: {} };
    for (const p of def.params) st.values[p.id] = num(rv[p.id], p.min, p.max, p.def);
    for (const c of def.choices) st.values[c.id] = c.options.some((o) => o.v === rv[c.id]) ? (rv[c.id] as number) : c.def;
    for (const l of def.labels) st.labels[l.id] = str(rl[l.id], 40, l.def);
    const rc = isRec(r.model.colors) ? r.model.colors : {};
    st.colors = Object.fromEntries(Object.entries(rc).slice(0, 200).flatMap(([k, v]) => (k.startsWith('m_') && k.length <= 60 && col(v) ? [[k, v as string]] : [])));
    return withModel(d, st);
  }
  return d;
}
