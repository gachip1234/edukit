/** Dữ liệu trục thời gian: thêm, sửa, sắp xếp mốc và lịch sử hoàn tác. */
import { parseTime, timeNumber } from './time';

export type Orientation = 'horizontal' | 'vertical';
export type Spacing = 'even' | 'scale';
export type SortMode = 'auto' | 'manual';

export interface TimelineItem {
  id: string; // 'm1', 'm2'...
  time: string; // nhãn thời gian giáo viên gõ
  name: string; // tên sự kiện
  description: string; // '' nếu không có
  period: string; // tên giai đoạn, '' nếu không có
  color: string; // '#rrggbb' chữ thường
}
export type ItemDraft = Omit<TimelineItem, 'id'>;

export interface TimelineDoc {
  title: string;
  items: TimelineItem[]; // đúng thứ tự hiển thị
  sortMode: SortMode;
  orientation: Orientation;
  spacing: Spacing;
}

export const MAX_ITEMS = 40;
export const LIMITS: { title: 120; time: 40; name: 100; description: 240; period: 40 } = {
  title: 120,
  time: 40,
  name: 100,
  description: 240,
  period: 40,
};
export const COLORS: { value: string; label: string }[] = [
  { value: '#2563eb', label: 'Xanh dương' },
  { value: '#dc2626', label: 'Đỏ' },
  { value: '#15803d', label: 'Xanh lá' },
  { value: '#b45309', label: 'Cam đất' },
  { value: '#7c3aed', label: 'Tím' },
  { value: '#0f766e', label: 'Xanh ngọc' },
  { value: '#be185d', label: 'Hồng' },
  { value: '#475569', label: 'Xám' },
];

/** Đổi xuống dòng thành dấu cách rồi bỏ ký tự điều khiển và surrogate lẻ (không cắt, không trim) */
export const stripText = (value: string): string =>
  value
    .replace(/\r\n|[\r\n\u2028\u2029]/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g, '')
    .replace(/\p{Surrogate}/gu, '');

/** Cắt theo ký tự, không xẻ đôi ký tự ngoài BMP */
const cut = (value: string, max: number) => Array.from(value).slice(0, max).join('');

export function cleanText(value: string, max: number): string {
  return cut(stripText(value), max).trim();
}

export function createDoc(): TimelineDoc {
  return { title: '', items: [], sortMode: 'auto', orientation: 'horizontal', spacing: 'even' };
}

export function nextColor(doc: TimelineDoc): string {
  return COLORS[doc.items.length % COLORS.length].value;
}

export function emptyDraft(doc: TimelineDoc): ItemDraft {
  return { time: '', name: '', description: '', period: '', color: nextColor(doc) };
}

export function draftError(draft: ItemDraft): string | null {
  if (!cleanText(draft.time, LIMITS.time)) return 'Hãy nhập thời gian.';
  if (!cleanText(draft.name, LIMITS.name)) return 'Hãy nhập tên sự kiện.';
  return null;
}

const cleanDraft = (draft: ItemDraft, fallbackColor: string): ItemDraft => ({
  time: cleanText(draft.time, LIMITS.time),
  name: cleanText(draft.name, LIMITS.name),
  description: cleanText(draft.description, LIMITS.description),
  period: cleanText(draft.period, LIMITS.period),
  color: /^#[0-9a-f]{6}$/i.test(draft.color) ? draft.color.toLowerCase() : fallbackColor,
});

/** Mã mới lớn hơn các mã đang có */
function newId(items: TimelineItem[]): string {
  const used = new Set(items.map((i) => i.id));
  let n = 1;
  for (const { id } of items) {
    const value = Number(id.slice(1));
    if (Number.isSafeInteger(value) && value < 1e12) n = Math.max(n, value + 1);
  }
  while (used.has(`m${n}`)) n++;
  return `m${n}`;
}

const startNumber = (item: TimelineItem) => {
  const parsed = parseTime(item.time);
  return parsed.ok ? timeNumber(parsed.value.start) : Infinity;
};

export function sortItems(items: TimelineItem[]): TimelineItem[] {
  return items
    .map((item) => ({ item, key: startNumber(item) }))
    .sort((a, b) => (a.key === b.key ? 0 : a.key < b.key ? -1 : 1))
    .map((e) => e.item);
}

const withItems = (doc: TimelineDoc, items: TimelineItem[]): TimelineDoc => ({
  ...doc,
  items: doc.sortMode === 'auto' ? sortItems(items) : items,
});

export function addItem(doc: TimelineDoc, draft: ItemDraft): TimelineDoc {
  if (doc.items.length >= MAX_ITEMS || draftError(draft)) return doc;
  return withItems(doc, [...doc.items, { id: newId(doc.items), ...cleanDraft(draft, nextColor(doc)) }]);
}

export function updateItem(doc: TimelineDoc, id: string, draft: ItemDraft): TimelineDoc {
  const old = doc.items.find((i) => i.id === id);
  if (!old || draftError(draft)) return doc;
  const next: TimelineItem = { id, ...cleanDraft(draft, old.color) };
  if ((Object.keys(next) as (keyof TimelineItem)[]).every((k) => next[k] === old[k])) return doc;
  return withItems(doc, doc.items.map((i) => (i.id === id ? next : i)));
}

export function removeItem(doc: TimelineDoc, id: string): TimelineDoc {
  const items = doc.items.filter((i) => i.id !== id);
  return items.length === doc.items.length ? doc : { ...doc, items };
}

export function moveItem(doc: TimelineDoc, id: string, step: -1 | 1): TimelineDoc {
  const from = doc.items.findIndex((i) => i.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= doc.items.length) return doc;
  const items = [...doc.items];
  [items[from], items[to]] = [items[to], items[from]];
  return { ...doc, items, sortMode: 'manual' };
}

export function setSortMode(doc: TimelineDoc, mode: SortMode): TimelineDoc {
  return doc.sortMode === mode ? doc : withItems({ ...doc, sortMode: mode }, doc.items);
}

export function setTitle(doc: TimelineDoc, title: string): TimelineDoc {
  const next = cut(stripText(title), LIMITS.title);
  return next === doc.title ? doc : { ...doc, title: next };
}

export function setOrientation(doc: TimelineDoc, orientation: Orientation): TimelineDoc {
  return doc.orientation === orientation ? doc : { ...doc, orientation };
}

export function setSpacing(doc: TimelineDoc, spacing: Spacing): TimelineDoc {
  return doc.spacing === spacing ? doc : { ...doc, spacing };
}

export function applySuggestions(doc: TimelineDoc, drafts: ItemDraft[], mode: 'append' | 'replace', title?: string): TimelineDoc {
  const items = mode === 'replace' ? [] : [...doc.items];
  const before = items.length;
  for (const draft of drafts) {
    if (items.length >= MAX_ITEMS) break;
    if (draftError(draft)) continue;
    items.push({ id: newId(items), ...cleanDraft(draft, COLORS[items.length % COLORS.length].value) });
  }
  // Không có mốc nào dùng được thì giữ nguyên bài đang làm
  if (items.length === before) return doc;
  if (mode === 'append') return withItems(doc, items);
  return withItems({ ...doc, sortMode: 'auto', title: cleanText(title ?? '', LIMITS.title) || doc.title }, items);
}

/* ------------------------------ Lịch sử ------------------------------ */

export interface History {
  past: TimelineDoc[];
  doc: TimelineDoc;
  future: TimelineDoc[];
  lastKey: string | null;
  lastTime: number;
}
export type HistoryAction =
  | { type: 'change'; update: (doc: TimelineDoc) => TimelineDoc; key?: string; time: number }
  | { type: 'undo' }
  | { type: 'redo' };

export function initHistory(doc: TimelineDoc): History {
  return { past: [], doc, future: [], lastKey: null, lastTime: 0 };
}

export function historyReducer(state: History, action: HistoryAction): History {
  if (action.type === 'undo') {
    if (state.past.length === 0) return state;
    return { past: state.past.slice(0, -1), doc: state.past[state.past.length - 1], future: [state.doc, ...state.future], lastKey: null, lastTime: 0 };
  }
  if (action.type === 'redo') {
    if (state.future.length === 0) return state;
    return { past: [...state.past, state.doc], doc: state.future[0], future: state.future.slice(1), lastKey: null, lastTime: 0 };
  }
  const doc = action.update(state.doc);
  if (doc === state.doc) return state;
  // Gõ tiêu đề: gộp các thay đổi liên tiếp cùng loại thành một bước hoàn tác
  const merge = action.key !== undefined && action.key === state.lastKey && action.time - state.lastTime < 800;
  return {
    past: merge ? state.past : [...state.past, state.doc].slice(-100),
    doc,
    future: [],
    lastKey: action.key ?? null,
    lastTime: action.time,
  };
}
