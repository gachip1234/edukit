/**
 * Danh sách mô hình theo lớp và bài (SGK Toán Kết nối tri thức) cùng các hàm dựng/gỡ liên kết mô hình.
 */
import type { Doc } from './model';
import { type ModelDef, type ModelState } from './modelCore';
import { DEFS_1 } from './modelDefs1';
import { DEFS_2 } from './modelDefs2';
import { DEFS_3 } from './modelDefs3';

export type { ModelDef, ModelState };
export const MODELS: ModelDef[] = [...DEFS_1, ...DEFS_2, ...DEFS_3].sort((a, b) => a.grade - b.grade);
export const GRADES = [6, 7, 8, 9] as const;

/** Các bài của một lớp theo thứ tự xuất hiện, mỗi bài kèm các mô hình */
export function lessonsOf(grade: number): { lesson: string; models: ModelDef[] }[] {
  const out: { lesson: string; models: ModelDef[] }[] = [];
  for (const m of MODELS.filter((x) => x.grade === grade)) {
    const f = out.find((x) => x.lesson === m.lesson);
    if (f) f.models.push(m);
    else out.push({ lesson: m.lesson, models: [m] });
  }
  return out;
}

export const MODEL_MAP: Record<string, ModelDef> = Object.fromEntries(MODELS.map((m) => [m.id, m]));

export const defaultState = (m: ModelDef): ModelState => ({
  id: m.id,
  values: { ...Object.fromEntries(m.params.map((p) => [p.id, p.def])), ...Object.fromEntries(m.choices.map((c) => [c.id, c.def])) },
  labels: Object.fromEntries(m.labels.map((x) => [x.id, x.def])),
});

const isModelId = (id: string) => id.startsWith('m_');

/** Dựng lại phần hình của mô hình; giữ nguyên những gì người dùng tự thêm (id không bắt đầu bằng m_) */
export function withModel(d: Doc, m: ModelState): Doc {
  const g = MODEL_MAP[m.id].build(m.values, m.labels, d.w, d.h);
  const keep = <T extends { id: string }>(a: T[]) => a.filter((x) => !isModelId(x.id));
  return { ...d, model: m, pts: [...g.pts, ...keep(d.pts)], segs: [...g.segs, ...keep(d.segs)], rights: [...g.rights, ...keep(d.rights)], angles: [...g.angles, ...keep(d.angles)], texts: [...g.texts, ...keep(d.texts)], fills: [...g.fills, ...keep(d.fills)], circles: [...g.circles, ...keep(d.circles)] };
}

/** Bỏ mọi hình của mô hình cũ (và phần người dùng thêm), dựng mô hình mới */
export function startModel(d: Doc, m: ModelDef, keepBg = true): Doc {
  const base: Doc = { ...d, pts: [], segs: [], rights: [], angles: [], texts: [], fills: [], circles: [], model: undefined };
  const out = withModel(keepBg ? base : { ...base, w: 1200, h: 800 }, defaultState(m));
  return out;
}

/** Gỡ liên kết với mô hình: hình giữ nguyên nhưng chỉnh tay từng điểm được */
export function detachModel(d: Doc): Doc {
  const re = (s: string) => (isModelId(s) ? `f${s.slice(1)}` : s);
  return {
    ...d,
    model: undefined,
    pts: d.pts.map((p) => ({ ...p, id: re(p.id) })),
    segs: d.segs.map((s) => ({ ...s, id: re(s.id), a: re(s.a), b: re(s.b) })),
    rights: d.rights.map((r) => ({ ...r, id: re(r.id), a: re(r.a), v: re(r.v), b: re(r.b) })),
    angles: d.angles.map((g) => ({ ...g, id: re(g.id), a: re(g.a), v: re(g.v), b: re(g.b) })),
    texts: d.texts.map((t) => ({ ...t, id: re(t.id) })),
    fills: d.fills.map((f) => ({ ...f, id: re(f.id), pts: f.pts.map(re) })),
    circles: d.circles.map((c) => ({ ...c, id: re(c.id), c: re(c.c), p: re(c.p) })),
  };
}

export { isModelId };
