import { BASE_H, BASE_W, type Doc, type SceneId, emptyDoc, defaultStyle } from './model';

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
  d.segs = arr(r.segs, 300).flatMap((s) => (isRec(s) && ok(s.a) && ok(s.b) ? [{ id: str(s.id, 40, Math.random().toString(36).slice(2)), a: s.a as string, b: s.b as string, dashed: s.dashed === true, color: col(s.color), label: str(s.label, 40), side: s.side === -1 ? (-1 as const) : (1 as const) }] : []));
  const tri = (s: unknown) => isRec(s) && ok(s.a) && ok(s.v) && ok(s.b);
  d.rights = arr(r.rights, 100).flatMap((s) => (tri(s) ? [{ id: str((s as { id: unknown }).id, 40, Math.random().toString(36).slice(2)), a: (s as { a: string }).a, v: (s as { v: string }).v, b: (s as { b: string }).b }] : []));
  d.angles = arr(r.angles, 100).flatMap((s) => (tri(s) ? [{ id: str((s as { id: unknown }).id, 40, Math.random().toString(36).slice(2)), a: (s as { a: string }).a, v: (s as { v: string }).v, b: (s as { b: string }).b, label: str((s as { label: unknown }).label, 20) }] : []));
  d.texts = arr(r.texts, 100).flatMap((t) => (isRec(t) ? [{ id: str(t.id, 40, Math.random().toString(36).slice(2)), x: num(t.x, -2000, 6000, 0), y: num(t.y, -2000, 6000, 0), text: str(t.text, 80), color: col(t.color) }] : []));
  d.fills = arr(r.fills, 50).flatMap((f) => (isRec(f) && Array.isArray(f.pts) && f.pts.length >= 3 && f.pts.every(ok) ? [{ id: str(f.id, 40, Math.random().toString(36).slice(2)), pts: f.pts.slice(0, 12) as string[], color: col(f.color) ?? '#1d4ed8' }] : []));
  if (isRec(r.style)) d.style = { ...defaultStyle(), lineWidth: num(r.style.lineWidth, 1, 20, 5), labelSize: num(r.style.labelSize, 12, 120, 38), showDots: r.style.showDots !== false };
  return d;
}
